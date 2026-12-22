//! Views: filtered, grouped, pivoted and sorted results of a table, returned as Arrow
//! windows.
//!
//! A grouped view keeps a tree of nodes. The root is the grand total, each level
//! below it groups by one more column, and every node's state is fed directly by base
//! rows, so no total is ever computed from other totals. Column pivots keep one cell
//! per node and column key next to the node's own total.

use std::cell::RefCell;
use std::cmp::Ordering;
use std::collections::{BTreeMap, HashMap};
use std::ops::Range;
use std::sync::Arc;

use arrow_array::{
    ArrayRef, BooleanArray, Date32Array, Decimal128Array, Float64Array, Int32Array, Int64Array,
    RecordBatch, RecordBatchOptions, StringArray, TimestampMicrosecondArray, UInt8Array,
};
use arrow_buffer::i256;
use arrow_schema::{DataType, Field, Schema};
use rustc_hash::FxHashMap;
use serde::{Deserialize, Serialize};

use crate::aggregate::{
    Aggregate, CompiledMeasure, Input, KeyValue, Measure, MeasureValue, ShowAs, State, Tally,
    finish, percentile, pow10,
};
use crate::bignum::ratio_to_f64;
use crate::bitmap::Bitmap;
use crate::column::{Column, Decimals, Values};
use crate::error::ConfigError;
use crate::filter::{CompiledFilter, Filter};
use crate::format::{self, Format, Formatter};
use crate::leaf_key::LeafKeyer;
use crate::order::{Order, Orders};
use crate::sort::Sorted;
use crate::table::{ChangeSet, RemovedRows, Table};
use crate::types::{ColumnType, Key, Scalar};

/// A sort on one column of a flat view.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, expecting = "struct LayoutSort")]
pub struct Sort {
    /// The column.
    pub column: String,
    /// Largest first. Nulls sort last either way.
    #[serde(default)]
    pub descending: bool,
}

/// What orders the children of each group.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GroupOrder {
    /// The group's own value.
    #[default]
    Key,
    /// The value of a measure, by index.
    Measure(usize),
}

/// How groups are ordered among their siblings.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields, expecting = "struct LayoutGroupSort")]
pub struct GroupSort {
    /// What to order by.
    pub by: GroupOrder,
    /// Largest first. Nulls sort last either way.
    pub descending: bool,
}

/// A comparison for aggregate filters.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Comparison {
    /// Greater than.
    Gt,
    /// Greater than or equal.
    Ge,
    /// Less than.
    Lt,
    /// Less than or equal.
    Le,
    /// Equal.
    Eq,
    /// Not equal.
    Ne,
}

/// An aggregate filter: groups whose measure fails it are hidden. Totals still
/// include their rows.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, expecting = "struct LayoutHaving")]
pub struct Having {
    /// The measure tested, by index.
    pub measure: usize,
    /// The comparison.
    pub op: Comparison,
    /// The value compared with.
    pub value: f64,
}

/// Keep the `n` largest or smallest groups among each set of siblings.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields, expecting = "struct LayoutTopN")]
pub struct TopN {
    /// How many groups to keep.
    pub n: usize,
    /// The measure ranked, by index.
    pub measure: usize,
    /// Keep the largest values rather than the smallest.
    #[serde(default = "yes")]
    pub largest: bool,
    /// Show the rest as one "Other" row, aggregated from their base rows.
    #[serde(default = "yes")]
    pub other: bool,
}

fn yes() -> bool {
    true
}

/// What a view computes.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct ViewConfig {
    /// Columns of a flat view, in order. Empty means every column.
    pub columns: Vec<String>,
    /// Row pivots, outermost first. Empty, with no measures, makes a flat view.
    pub group_by: Vec<String>,
    /// Column pivots.
    pub split_by: Vec<String>,
    /// Measures of a grouped view.
    pub measures: Vec<Measure>,
    /// Row filters.
    pub filters: Vec<Filter>,
    /// Sorts of a flat view.
    pub sort: Vec<Sort>,
    /// Ordering of groups.
    pub group_sort: GroupSort,
    /// Aggregate filters.
    pub having: Vec<Having>,
    /// Top-N per set of siblings.
    pub top_n: Option<TopN>,
    /// Levels expanded by default: 0 shows the grand total and the first level, 1
    /// also shows the second level, and so on.
    pub expand_depth: usize,
    /// Display formats by source column. A measure without its own format takes its
    /// column's, except counts and variances.
    pub formats: BTreeMap<String, Format>,
    /// Header text of a flat view's columns, by source column, and of a grouped
    /// view's measures, by their label, such as `sum(par)`; one without a title
    /// shows its name. Changing it recomputes nothing.
    pub titles: BTreeMap<String, String>,
    /// Totals of a flat view's columns, over the rows that pass the filters: at
    /// most one per column, each a measure of its column shown as its value. They
    /// are computed as a pivot's grand total is, so the digits agree. A pivot
    /// ignores them, since its grand total is a row of its own; a detail view also
    /// shows them on each group row.
    pub totals: Vec<Measure>,
    /// Columns of a flat view whose least and greatest values over the rows that
    /// pass the filters each frame carries, for cells drawn by their value, such
    /// as data bars and heat. A detail view and a pivot carry none.
    pub domains: Vec<String>,
    /// Shows the rows under each innermost group, in the order `sort` gives, with
    /// the data columns of `columns`: a grid grouped by `group_by` rather than a
    /// pivot. Its group rows carry a count of their rows and the totals. It takes
    /// no measures, column pivots, aggregate filters or top-N, and sorts groups by
    /// their keys. The grand total is not a row.
    pub detail: bool,
    /// Orders of text columns other than the engine's text order, such as
    /// tenors by length: groups at every level, column pivots and sorts follow
    /// them. Filters still compare text.
    pub orders: BTreeMap<String, Order>,
}

impl ViewConfig {
    fn is_grouped(&self) -> bool {
        !self.group_by.is_empty() || !self.split_by.is_empty() || !self.measures.is_empty()
    }
}

/// A computed value of a grouped view, for callers and tests.
#[derive(Clone, Debug, PartialEq)]
pub enum CellValue {
    /// No value.
    Null,
    /// A count.
    Count(i64),
    /// A double.
    Float(f64),
    /// An unscaled decimal at the measure's scale.
    Decimal(i128),
    /// A source-column value, from minimum, maximum, first or last.
    Value(Scalar),
    /// The exact result exceeds 38 digits.
    Overflow,
    /// The group mixes units.
    Mixed,
    /// The result is undefined, such as a percentage of zero.
    Undefined,
}

/// One node of a grouped view and its values.
#[derive(Clone, Debug, PartialEq)]
pub struct GroupCell {
    /// The group values from the outermost level down; empty for the grand total.
    pub path: Vec<Scalar>,
    /// The column-pivot values, or `None` for the row total.
    pub split: Option<Vec<Scalar>>,
    /// Rows that passed the filters.
    pub rows: i64,
    /// One value per measure.
    pub values: Vec<CellValue>,
}

/// A window of a view, ready to send.
#[derive(Clone, Debug)]
pub struct Frame {
    /// The rows and columns asked for.
    pub batch: RecordBatch,
    /// Visible rows in the whole view.
    pub total_rows: usize,
    /// Data columns in the whole view.
    pub total_columns: usize,
    /// The view configuration's version.
    pub config_version: u64,
    /// The table load the frame reflects.
    pub load_version: u64,
}

/// Field metadata on frames. Every field carries a role, so a client finds each
/// column by role and index rather than by name: names are for people and can
/// repeat, for instance when two measures are the same.
pub mod meta {
    /// The field's role: one of the constants in [`role`](super::role).
    pub const ROLE: &str = "parallax.role";
    /// For data-column roles, the column's position within the frame.
    pub const INDEX: &str = "parallax.index";
    /// For group keys, the level, from 0 for the outermost.
    pub const LEVEL: &str = "parallax.level";
    /// For values, the header text, which names the display zone of instants.
    pub const TITLE: &str = "parallax.title";
    /// For values of grouped views, the position of the measure in the layout.
    pub const MEASURE: &str = "parallax.measure";
    /// For values under column pivots, the pivot values as a JSON array.
    pub const SPLIT: &str = "parallax.split";
}

/// The roles a frame field can have.
pub mod role {
    /// A flat view row's insertion sequence.
    pub const SEQ: &str = "seq";
    /// A grouped row's depth.
    pub const DEPTH: &str = "depth";
    /// A grouped row's kind: total, group, leaf or other.
    pub const KIND: &str = "kind";
    /// Whether a grouped row is expanded, null for rows that cannot expand.
    pub const EXPANDED: &str = "expanded";
    /// A grouped row's display label.
    pub const LABEL: &str = "label";
    /// A group key at one level.
    pub const GROUP: &str = "group";
    /// A data column's values.
    pub const VALUE: &str = "value";
    /// A data column's cell flags.
    pub const FLAG: &str = "flag";
    /// A data column's display text. A text column without flags has none:
    /// its values, a null shown as nothing, are its text.
    pub const TEXT: &str = "text";
    /// A data column's text for copying, with every digit, for timestamps.
    pub const COPY: &str = "copy";
    /// A detail view's group row's count of rows, null for the rows themselves.
    pub const ROWS: &str = "rows";
    /// A data column's totals on a detail view's group rows, in the total's type,
    /// null on the rows themselves. The column's text and flags are the total's on
    /// group rows.
    pub const TOTAL: &str = "total";
}

/// The kinds of grouped rows, as `__kind` holds them.
pub mod kind {
    /// The grand total of a pivot.
    pub const TOTAL: &str = "total";
    /// A group with groups or rows under it.
    pub const GROUP: &str = "group";
    /// An innermost group of a pivot, which expands no further.
    pub const LEAF: &str = "leaf";
    /// The groups a top-N leaves out, as one row.
    pub const OTHER: &str = "other";
    /// A row of the table, under its innermost group in a detail view.
    pub const ROW: &str = "row";
}

/// Cell flags carried next to each value column.
pub mod flag {
    /// The value is valid.
    pub const OK: u8 = 0;
    /// The exact result exceeds 38 decimal digits.
    pub const OVERFLOW: u8 = 1;
    /// The group mixes units.
    pub const MIXED: u8 = 2;
    /// The value is undefined.
    pub const UNDEFINED: u8 = 3;
}

/// Where a row is read from: the table, or the old images in a change set.
#[derive(Clone, Copy)]
enum Source<'a> {
    Table(&'a Table),
    Removed(&'a Table, &'a RemovedRows),
}

impl<'a> Source<'a> {
    fn column(&self, c: usize) -> &'a Column {
        match self {
            Self::Table(t) => t.column(c),
            Self::Removed(_, r) => &r.columns[c],
        }
    }

    /// The key of `row` in the table's dictionary domain.
    fn key(&self, c: usize, row: usize) -> Key {
        match self {
            Self::Table(t) => t.column(c).key(row),
            Self::Removed(t, r) => {
                let key = r.columns[c].key(row);
                match r.columns[c].text(key) {
                    Some(text) => Key::Str(
                        t.column(c)
                            .dictionary()
                            .and_then(|d| d.code(text))
                            .expect("removed text was interned in the table"),
                    ),
                    None => key,
                }
            }
        }
    }

    fn seq(&self, row: usize) -> u64 {
        match self {
            Self::Table(t) => t.seq(row),
            Self::Removed(_, r) => r.seq[row],
        }
    }
}

#[derive(Clone, Debug, Default)]
struct Cell {
    rows: i64,
    states: Vec<State>,
    /// The rows of each unit, by measure, or empty when no measure has a unit
    /// column, so that a cell of a pivot of some 150,000 leaves allocates once.
    units: Vec<Option<FxHashMap<Key, u32>>>,
}

impl Cell {
    fn new(measures: &[CompiledMeasure], leaf: bool) -> Self {
        Self {
            rows: 0,
            states: measures.iter().map(|m| m.empty(leaf)).collect(),
            units: if measures.iter().any(|m| m.unit.is_some()) {
                measures
                    .iter()
                    .map(|m| m.unit.map(|_| FxHashMap::default()))
                    .collect()
            } else {
                Vec::new()
            },
        }
    }

    fn apply(&mut self, measures: &[CompiledMeasure], inputs: &[Input], sign: i64) {
        self.rows += sign;
        for (i, m) in measures.iter().enumerate() {
            self.states[i].apply(m, &inputs[i], sign);
            if let (Some(Some(units)), Some(unit)) = (self.units.get_mut(i), inputs[i].unit)
                && (inputs[i].key != Key::Null || m.aggregate == Aggregate::CountAll)
            {
                let entry = units.entry(unit).or_insert(0);
                if sign > 0 {
                    *entry += 1;
                } else {
                    *entry -= 1;
                    if *entry == 0 {
                        units.remove(&unit);
                    }
                }
            }
        }
    }

    /// About how many bytes of the heap the cell holds: its states and what
    /// they keep, and its units' rows.
    fn heap_bytes(&self) -> usize {
        use std::mem::size_of;
        let states = self.states.capacity() * size_of::<State>()
            + self.states.iter().map(State::heap_bytes).sum::<usize>();
        let units = self.units.capacity() * size_of::<Option<FxHashMap<Key, u32>>>()
            + self
                .units
                .iter()
                .flatten()
                .map(|u| u.capacity() * (size_of::<(Key, u32)>() + 1))
                .sum::<usize>();
        states + units
    }

    /// Merges only measure `m` of `other`, and its rows.
    fn merge_measure(&mut self, other: &Self, m: usize) {
        self.rows += other.rows;
        self.states[m].merge(&other.states[m]);
        if let (Some(Some(a)), Some(Some(b))) = (self.units.get_mut(m), other.units.get(m)) {
            for (&k, &c) in b {
                *a.entry(k).or_insert(0) += c;
            }
        }
    }

    fn merge(&mut self, other: &Self) {
        self.rows += other.rows;
        for (a, b) in self.states.iter_mut().zip(&other.states) {
            a.merge(b);
        }
        for (a, b) in self.units.iter_mut().zip(&other.units) {
            if let (Some(a), Some(b)) = (a, b) {
                for (&k, &c) in b {
                    *a.entry(k).or_insert(0) += c;
                }
            }
        }
    }
}

const NO_PARENT: u32 = u32::MAX;
const ROW_TOTAL: u32 = u32::MAX;

#[derive(Clone, Debug)]
struct Node {
    key: Key,
    depth: u32,
    parent: u32,
    children: FxHashMap<Key, u32>,
    total: Cell,
    split: Splits,
}

impl Node {
    /// About how many bytes of the heap the node holds besides itself: its
    /// children's index and its cells.
    fn heap_bytes(&self) -> usize {
        use std::mem::size_of;
        self.children.capacity() * (size_of::<(Key, u32)>() + 1)
            + self.total.heap_bytes()
            + self.split.0.capacity() * size_of::<(u32, Cell)>()
            + self
                .split
                .0
                .iter()
                .map(|(_, c)| c.heap_bytes())
                .sum::<usize>()
    }
}

/// A node's cells by column-pivot key, sorted by the key's id: a pivot has a few
/// such keys, so a short vector beats a hash map, which each of some 150,000
/// leaves would allocate.
#[derive(Clone, Debug, Default)]
struct Splits(Vec<(u32, Cell)>);

impl Splits {
    fn get(&self, split: u32) -> Option<&Cell> {
        let i = self.0.binary_search_by_key(&split, |e| e.0).ok()?;
        Some(&self.0[i].1)
    }

    /// The cell of `split`, made by `new` if there is none.
    fn entry(&mut self, split: u32, new: impl FnOnce() -> Cell) -> &mut Cell {
        let i = match self.0.binary_search_by_key(&split, |e| e.0) {
            Ok(i) => i,
            Err(i) => {
                self.0.insert(i, (split, new()));
                i
            }
        };
        &mut self.0[i].1
    }

    /// Sets the cell of `split`. A leaf's cells mostly arrive in the order of
    /// their ids, so this mostly appends.
    fn put(&mut self, split: u32, cell: Cell) {
        match self.0.last() {
            Some(&(last, _)) if last >= split => *self.entry(split, || Cell::new(&[], true)) = cell,
            _ => self.0.push((split, cell)),
        }
    }

    fn remove(&mut self, split: u32) {
        if let Ok(i) = self.0.binary_search_by_key(&split, |e| e.0) {
            self.0.remove(i);
        }
    }

    /// The cells in the order of their keys' ids.
    fn iter(&self) -> impl Iterator<Item = (u32, &Cell)> {
        self.0.iter().map(|(s, c)| (*s, c))
    }
}

#[derive(Clone, Debug)]
enum Visible {
    Node(u32),
    Other {
        parent: u32,
        members: Vec<u32>,
    },
    /// The rows of a detail view's innermost group: `count` rows.
    Rows {
        leaf: u32,
        count: usize,
    },
}

/// The visible rows of a grouped view: entries that each stand for one row, or
/// for the run of a detail group's rows, with where each ends, so that a view of
/// millions of rows keeps one entry per group and finds a row by binary search.
#[derive(Clone, Debug, Default)]
struct Shown {
    entries: Vec<Visible>,
    /// The row after each entry's last.
    ends: Vec<usize>,
}

/// One visible row of a grouped view.
#[derive(Clone, Debug)]
enum Row {
    Node(u32),
    Other {
        parent: u32,
        members: Vec<u32>,
    },
    /// Row `index`, in display order, of the detail group `leaf`.
    Detail {
        leaf: u32,
        index: usize,
    },
}

impl Shown {
    fn push(&mut self, entry: Visible) {
        let count = match &entry {
            Visible::Rows { count, .. } => *count,
            Visible::Node(_) | Visible::Other { .. } => 1,
        };
        self.ends.push(self.len() + count);
        self.entries.push(entry);
    }

    fn len(&self) -> usize {
        self.ends.last().copied().unwrap_or(0)
    }

    /// The visible rows in `rows`, clamped to the view.
    fn rows(&self, rows: Range<usize>) -> Vec<Row> {
        let end = rows.end.min(self.len());
        let mut row = rows.start.min(end);
        let mut out = Vec::with_capacity(end - row);
        let mut i = self.ends.partition_point(|&e| e <= row);
        while row < end {
            match &self.entries[i] {
                Visible::Node(id) => {
                    out.push(Row::Node(*id));
                    row += 1;
                }
                Visible::Other { parent, members } => {
                    out.push(Row::Other {
                        parent: *parent,
                        members: members.clone(),
                    });
                    row += 1;
                }
                Visible::Rows { leaf, .. } => {
                    let first = if i == 0 { 0 } else { self.ends[i - 1] };
                    let stop = self.ends[i].min(end);
                    out.extend((row..stop).map(|r| Row::Detail {
                        leaf: *leaf,
                        index: r - first,
                    }));
                    row = stop;
                }
            }
            i += 1;
        }
        out
    }

    fn get(&self, row: usize) -> Option<Row> {
        self.rows(row..row.saturating_add(1)).pop()
    }
}

/// What a detail view adds to a grouped one: its rows, by innermost group.
#[derive(Clone, Debug)]
struct Detail {
    /// The table columns shown, in order.
    columns: Vec<usize>,
    /// The order of each group's rows.
    sort: Vec<(usize, bool)>,
    /// The rows that pass, by innermost group, gathered the first time any rows
    /// show and dropped whenever the rows change. Each group's rows are sorted the
    /// first time they show.
    buckets: Option<FxHashMap<u32, Bucket>>,
}

#[derive(Clone, Debug)]
struct Bucket {
    slots: Vec<u32>,
    sorted: bool,
}

/// A node's children that show, in their order, and those a top-N puts in its
/// "Other" row.
type SiblingOrder = (Vec<u32>, Vec<u32>);

/// What orders, filters and ranks each set of siblings: the parts of a view's
/// configuration that decide which groups show and in what order.
#[derive(Clone, Debug, Default, PartialEq)]
struct Siblings {
    sort: GroupSort,
    having: Vec<Having>,
    top_n: Option<TopN>,
}

impl Siblings {
    fn of(config: &ViewConfig) -> Self {
        Self {
            sort: config.group_sort,
            having: config.having.clone(),
            top_n: config.top_n,
        }
    }
}

/// Where [`Grouped::place_leaf`] is in the tree: the path to the last leaf's
/// node, and that leaf's group keys.
struct Placing {
    path: Vec<u32>,
    previous: Vec<Key>,
    first: bool,
}

#[derive(Clone, Debug)]
struct Grouped {
    measures: Vec<CompiledMeasure>,
    group_columns: Vec<usize>,
    split_columns: Vec<usize>,
    nodes: Vec<Option<Node>>,
    free: Vec<u32>,
    split_ids: FxHashMap<Box<[Key]>, u32>,
    split_keys: Vec<Box<[Key]>>,
    split_rows: Vec<i64>,
    expanded: Vec<(Vec<Scalar>, bool)>,
    /// Shows every group whatever its expanded state, for exports. Frames still
    /// report each group's own state.
    show_all: bool,
    visible: Option<Shown>,
    columns: Option<Vec<(u32, usize)>>,
    /// Set for a detail view.
    detail: Option<Box<Detail>>,
    /// Values of lazy measures above the leaves, and of counted ones at them, by
    /// (node, split, measure). Cleared whenever the view changes.
    lazy_values: RefCell<FxHashMap<(u32, u32, usize), MeasureValue>>,
    /// Running totals by (node, split, measure), worked out for a whole set of
    /// siblings at once; a group of a top-N's "Other" holds the Other row's.
    /// Cleared whenever the view changes.
    running: RefCell<FxHashMap<(u32, u32, usize), MeasureValue>>,
    /// How each set of siblings is ordered, filtered and ranked.
    siblings: Siblings,
    /// Each node's children in their order, and those a top-N puts in its Other
    /// row, worked out the first time the node opens. Cleared whenever the view
    /// changes or its siblings are ordered anew, and kept when a group opens or
    /// closes.
    child_orders: RefCell<FxHashMap<u32, Arc<SiblingOrder>>>,
    /// The groups opened or closed by hand, by node, from `expanded`'s paths:
    /// worked out with the visible rows.
    opened: FxHashMap<u32, bool>,
    scratch_inputs: Vec<Input>,
    scratch_keys: Vec<Key>,
    scratch_path: Vec<u32>,
    /// The orders of its text columns, which its groups and column pivots
    /// follow.
    orders: Orders,
}

#[derive(Clone, Debug)]
struct Flat {
    columns: Vec<usize>,
    sort: Vec<(usize, bool)>,
    /// The orders of its text columns, which its sort follows.
    orders: Orders,
    order: FlatOrder,
    /// The totals, as a grouped view with no levels, whose root is its one leaf.
    totals: Option<Box<Grouped>>,
    /// The domains: the least and then the greatest value of each column of
    /// `ViewConfig::domains`.
    domains: Option<Domains>,
}

impl Flat {
    /// The rows that pass `mask`, every live row without one, in the view's
    /// sort: the table's kept order, walked for the rows that pass.
    fn ordered(&self, table: &Table, mask: Option<&Bitmap>) -> FlatOrder {
        let sorted = { crate::sort::sorted(table, &self.sort, &self.orders) };
        match mask {
            None => FlatOrder::All(sorted),
            Some(mask) => FlatOrder::Passing(walk(&sorted.slots, mask)),
        }
    }
}

/// Works out a flat view's `totals` over its rows `slots`, which `passes`
/// accepts. A lazy total is found from the rows, and only its value kept.
fn find_totals(
    totals: &mut Grouped,
    table: &Table,
    passes: &(dyn Fn(usize) -> bool + Sync),
    slots: &[u32],
) {
    let built = totals.build(table, passes, slots.len(), Limits::NONE);
    debug_assert!(built.is_ok(), "totals have one leaf and no limits");
    totals.invalidate();
    for (m, measure) in totals.measures.iter().enumerate() {
        if measure.kept_nowhere() {
            let value = if totals.mixes_units(&totals.node(0).total, m) {
                MeasureValue::Mixed
            } else {
                lazy_total(table, measure, slots)
            };
            totals
                .lazy_values
                .borrow_mut()
                .insert((0, ROW_TOTAL, m), value);
        }
    }
}

/// A lazy measure's value over the rows `slots`.
fn lazy_total(table: &Table, measure: &CompiledMeasure, slots: &[u32]) -> MeasureValue {
    let column = table.column(measure.column.expect("a total names its column"));
    let key = |slot: u32| column.key(slot as usize);
    let seq = |slot: &u32| table.seq(*slot as usize);
    let present = || {
        slots
            .iter()
            .copied()
            .filter(|&slot| column.is_valid(slot as usize))
    };
    let found = match measure.aggregate {
        Aggregate::Min => extremes(column, slots)[0],
        Aggregate::Max => extremes(column, slots)[1],
        Aggregate::First => present().min_by_key(seq).map(key),
        Aggregate::Last => present().max_by_key(seq).map(key),
        _ => {
            let mut rows: Vec<u32> = present().collect();
            let (_, distinct) = crate::sort::sort_column(column, None, &mut rows);
            return if measure.aggregate == Aggregate::DistinctCount {
                MeasureValue::Count(i64::from(distinct))
            } else {
                percentile(measure, rows.len() as u64, |rank| key(rows[rank as usize]))
            };
        }
    };
    found.map_or(MeasureValue::Null, |k| MeasureValue::Key(KeyValue(k)))
}

/// A flat view's domains: for each column of `ViewConfig::domains`, its least
/// and greatest value over the rows that pass the filters, found in one pass
/// over those rows each time the view rebuilds, as a flat view does on every
/// change but a new sort, so that only the two values are kept, where a count
/// of every distinct value was kept for each.
#[derive(Clone, Debug)]
struct Domains {
    /// Per column: its minimum as a measure, which types the values, and the
    /// least and greatest value.
    columns: Vec<(CompiledMeasure, [CellValue; 2])>,
}

impl Domains {
    /// Finds each column's least and greatest value among `slots`.
    fn find(&mut self, table: &Table, slots: &[u32]) {
        for (measure, values) in &mut self.columns {
            let column = table.column(measure.column.expect("a domain names its column"));
            *values = extremes(column, slots).map(|key| {
                let value = key.map_or(MeasureValue::Null, |k| MeasureValue::Key(KeyValue(k)));
                to_cell(table, measure, value)
            });
        }
    }
}

/// The least and the greatest key among `slots` of `column`, nulls skipped, in
/// the order [`Column::cmp_keys`] gives, the first of equal keys kept: each
/// type's values are read from their own slice, so that no row is matched on
/// the column's type.
fn extremes(column: &Column, slots: &[u32]) -> [Option<Key>; 2] {
    let valid = column.valid.words();
    let found = |lo: Option<Key>, hi: Option<Key>| [lo, hi];
    match &column.values {
        Values::Boolean(v) => {
            let (lo, hi) = least_greatest(slots, valid, |s| v[s], |a: bool, b| !a & b);
            found(lo.map(Key::Bool), hi.map(Key::Bool))
        }
        Values::Int64(v) => {
            let (lo, hi) = least_greatest(slots, valid, |s| v[s], |a, b| a < b);
            found(lo.map(Key::Int), hi.map(Key::Int))
        }
        Values::Float64(v) => {
            // A key holds zero without its sign.
            let read = |s: usize| if v[s] == 0.0 { 0.0 } else { v[s] };
            let (lo, hi) = least_greatest(slots, valid, read, |a: f64, b| a.total_cmp(&b).is_lt());
            found(lo.map(Key::float), hi.map(Key::float))
        }
        Values::Decimal(Decimals::Narrow(v)) => {
            let (lo, hi) = least_greatest(slots, valid, |s| v[s], |a, b| a < b);
            let key = |d: i64| Key::Decimal(i128::from(d));
            found(lo.map(key), hi.map(key))
        }
        Values::Decimal(Decimals::Wide(v)) => {
            let (lo, hi) = least_greatest(slots, valid, |s| v[s], |a, b| a < b);
            found(lo.map(Key::Decimal), hi.map(Key::Decimal))
        }
        Values::Utf8 { codes, dictionary } => {
            let read = |s: usize| (dictionary.rank(codes[s]), codes[s]);
            let (lo, hi) = least_greatest(slots, valid, read, |a, b| a.0 < b.0);
            found(lo.map(|(_, c)| Key::Str(c)), hi.map(|(_, c)| Key::Str(c)))
        }
        Values::Date32(v) => {
            let (lo, hi) = least_greatest(slots, valid, |s| v[s], |a, b| a < b);
            found(lo.map(Key::Date), hi.map(Key::Date))
        }
        Values::Timestamp(v) => {
            let (lo, hi) = least_greatest(slots, valid, |s| v[s], |a, b| a < b);
            found(lo.map(Key::Ts), hi.map(Key::Ts))
        }
    }
}

/// The least and the greatest of the values `read` gives for the slots of
/// `slots` whose bit in `valid` is set, by `less`, the first of equals kept.
#[inline]
fn least_greatest<T: Copy>(
    slots: &[u32],
    valid: &[u64],
    read: impl Fn(usize) -> T,
    less: impl Fn(T, T) -> bool,
) -> (Option<T>, Option<T>) {
    let mut found: Option<(T, T)> = None;
    for &slot in slots {
        let slot = slot as usize;
        if valid[slot / 64] >> (slot % 64) & 1 == 0 {
            continue;
        }
        let value = read(slot);
        match &mut found {
            None => found = Some((value, value)),
            Some((least, greatest)) => {
                if less(value, *least) {
                    *least = value;
                }
                if less(*greatest, value) {
                    *greatest = value;
                }
            }
        }
    }
    found.map_or((None, None), |(least, greatest)| {
        (Some(least), Some(greatest))
    })
}

/// A flat view's rows, in order: the table's kept order of every live row
/// when no filter applies, or the rows that pass, walked from it.
#[derive(Clone, Debug)]
enum FlatOrder {
    All(Arc<Sorted>),
    Passing(Vec<u32>),
}

impl FlatOrder {
    fn slots(&self) -> &[u32] {
        match self {
            Self::All(sorted) => &sorted.slots,
            Self::Passing(slots) => slots,
        }
    }
}

#[derive(Clone, Debug)]
enum Kind {
    Flat(Flat),
    Grouped(Box<Grouped>),
}

/// A view of a table.
#[derive(Clone, Debug)]
pub struct View {
    config: ViewConfig,
    filters: Vec<CompiledFilter>,
    formatters: Formatters,
    kind: Kind,
    config_version: u64,
    load_version: u64,
}

/// The checked formats of a view: one per table column, one per measure and one
/// per total.
#[derive(Clone, Debug)]
struct Formatters {
    columns: Vec<Formatter>,
    measures: Vec<Formatter>,
    totals: Vec<Formatter>,
}

impl Formatters {
    fn new(table: &Table, config: &ViewConfig) -> Result<Self, ConfigError> {
        let compile = |column: &str, format: &Format| {
            Formatter::new(format).map_err(|e| ConfigError::Format {
                column: column.to_owned(),
                reason: e.to_string(),
            })
        };
        let mut by_index: HashMap<usize, Formatter> = HashMap::new();
        for (name, format) in &config.formats {
            by_index.insert(column_index(table, name)?, compile(name, format)?);
        }
        let default = Formatter::default();
        let columns = (0..table.schema().fields().len())
            .map(|c| by_index.remove(&c).unwrap_or_else(|| default.clone()))
            .collect();
        let of = |measures: &[Measure]| {
            measures
                .iter()
                .map(|m| {
                    let format =
                        measure_format(m, m.column.as_ref().and_then(|c| config.formats.get(c)));
                    compile(&m.label(), &format)
                })
                .collect::<Result<Vec<_>, _>>()
        };
        Ok(Self {
            columns,
            measures: of(&config.measures)?,
            totals: of(&config.totals)?,
        })
    }
}

/// A configuration without what only changes how its rows are shown, for
/// comparing what is computed: formats, titles and totals, and which columns a
/// flat view shows and in what order, which picks columns but not rows. A grouped
/// view's rows don't depend on its columns either.
fn without_display(config: &ViewConfig) -> ViewConfig {
    let mut stripped = config.clone();
    stripped.formats.clear();
    stripped.titles.clear();
    stripped.columns.clear();
    stripped.totals.clear();
    stripped.domains.clear();
    for m in &mut stripped.measures {
        m.format = None;
        m.title = None;
    }
    stripped
}

/// Totals without their formats, for telling whether they must be computed again.
fn totals_computed(config: &ViewConfig) -> Vec<Measure> {
    let mut totals = config.totals.clone();
    for m in &mut totals {
        m.format = None;
        m.title = None;
    }
    totals
}

/// The format a measure shows with: its own, else a percentage for shares, the
/// type's default for counts and variances, and otherwise its column's format.
fn measure_format(measure: &Measure, column: Option<&Format>) -> Format {
    if let Some(f) = &measure.format {
        return f.clone();
    }
    if measure.show_as.is_share() {
        return Format {
            percent: true,
            ..Format::default()
        };
    }
    match measure.aggregate {
        Aggregate::Count | Aggregate::CountAll | Aggregate::DistinctCount | Aggregate::Variance => {
            Format {
                zone: column.and_then(|c| c.zone.clone()),
                ..Format::default()
            }
        }
        _ => column.cloned().unwrap_or_default(),
    }
}

/// Column-pivot keys no row has that a grouped view keeps before it forgets
/// them, while they do not outnumber the keys that rows have.
const SPLITS_KEPT_DEAD: usize = 64;

/// A grouped view whose measures add up in flat arrays builds again rather than
/// apply a change of at least [`REBUILD_ROWS`] rows, and one in this many of the
/// table's.
const REBUILD_SHARE: usize = 3;

/// The fewest rows a change holds that a view builds again for: applying fewer
/// takes a few milliseconds either way.
const REBUILD_ROWS: usize = 8_192;

/// The most data columns a column pivot may produce.
pub const MAX_COLUMNS: usize = 10_000;

/// The most memory a grouped view's leaves' totals may take, about: 256 MB,
/// some 250,000 groups of three float sums or 2,500,000 of a count.
pub const MAX_GROUP_BYTES: usize = 256 << 20;

fn column_index(table: &Table, name: &str) -> Result<usize, ConfigError> {
    table
        .column_index(name)
        .ok_or_else(|| ConfigError::UnknownColumn(name.to_owned()))
}

fn compile_measure(table: &Table, m: &Measure) -> Result<CompiledMeasure, ConfigError> {
    let column = m
        .column
        .as_deref()
        .map(|c| column_index(table, c))
        .transpose()?;
    let column_type = column.map(|c| table.column(c).column_type().clone());
    if m.aggregate != Aggregate::CountAll && column.is_none() {
        return Err(ConfigError::UnknownColumn("(none)".into()));
    }
    if m.aggregate.needs_numeric() && !column_type.as_ref().is_some_and(ColumnType::is_numeric) {
        return Err(ConfigError::AggregateType {
            aggregate: m.aggregate.name(),
            column: m.column.clone().unwrap_or_default(),
            data_type: format!("{column_type:?}"),
        });
    }
    if let Aggregate::Percentile(p) = m.aggregate
        && !(0.0..=1.0).contains(&p)
    {
        return Err(ConfigError::Percentile(p.to_string()));
    }
    if m.show_as == ShowAs::RunningTotal && !m.aggregate.adds() {
        return Err(ConfigError::RunningTotal {
            measure: m.label(),
            reason: "only sums and counts add up, so only they run".into(),
        });
    }
    let weight = m
        .weight
        .as_deref()
        .map(|c| column_index(table, c))
        .transpose()?;
    let weight_type = weight.map(|c| table.column(c).column_type().clone());
    if m.aggregate == Aggregate::WeightedMean
        && !weight_type.as_ref().is_some_and(ColumnType::is_numeric)
    {
        return Err(ConfigError::AggregateType {
            aggregate: "wmean weight".into(),
            column: m.weight.clone().unwrap_or_default(),
            data_type: format!("{weight_type:?}"),
        });
    }
    let unit = m
        .unit_column
        .as_deref()
        .map(|c| column_index(table, c))
        .transpose()?;
    Ok(CompiledMeasure {
        aggregate: m.aggregate.clone(),
        column,
        column_type,
        weight,
        weight_type,
        unit,
        show_as: m.show_as,
        total: false,
    })
}

/// The table columns a flat view shows, in order.
fn flat_columns(table: &Table, config: &ViewConfig) -> Result<Vec<usize>, ConfigError> {
    if config.columns.is_empty() {
        Ok((0..table.schema().fields().len()).collect())
    } else {
        config
            .columns
            .iter()
            .map(|c| column_index(table, c))
            .collect()
    }
}

/// The columns a flat view, or a detail view's groups, sort their rows by, with
/// whether each is descending.
fn flat_sort(table: &Table, config: &ViewConfig) -> Result<Vec<(usize, bool)>, ConfigError> {
    config
        .sort
        .iter()
        .map(|s| Ok((column_index(table, &s.column)?, s.descending)))
        .collect()
}

/// Refuses what a detail view cannot show.
fn check_detail(config: &ViewConfig) -> Result<(), ConfigError> {
    let refuse = |reason: &str| Err(ConfigError::Detail(reason.to_owned()));
    if config.group_by.is_empty() {
        return refuse("needs a column to group by");
    }
    if !config.split_by.is_empty() {
        return refuse("cannot also pivot columns");
    }
    if !config.measures.is_empty() {
        return refuse("shows totals of its columns, not measures");
    }
    if !config.having.is_empty() {
        return refuse("cannot filter its groups by a value");
    }
    if config.top_n.is_some() {
        return refuse("cannot keep only its top groups");
    }
    if config.group_sort.by != GroupOrder::Key {
        return refuse("sorts its groups by their values, not by a measure");
    }
    Ok(())
}

/// Checks and compiles a flat view's totals, which are not computed yet.
fn compile_totals(table: &Table, config: &ViewConfig) -> Result<Option<Box<Grouped>>, ConfigError> {
    if config.totals.is_empty() {
        return Ok(None);
    }
    let mut measures = total_measures(table, config)?;
    for measure in &mut measures {
        measure.total = true;
    }
    Ok(Some(Box::new(Grouped::new(
        measures,
        Vec::new(),
        Vec::new(),
    ))))
}

/// Compiles a flat view's domains: the least and the greatest value of each
/// column, which are not found yet.
fn compile_domains(table: &Table, config: &ViewConfig) -> Result<Option<Domains>, ConfigError> {
    if config.domains.is_empty() || config.is_grouped() {
        return Ok(None);
    }
    let columns = config
        .domains
        .iter()
        .map(|column| {
            let measure = compile_measure(table, &Measure::new(Aggregate::Min, column))?;
            Ok((measure, [CellValue::Null, CellValue::Null]))
        })
        .collect::<Result<_, ConfigError>>()?;
    Ok(Some(Domains { columns }))
}

/// Checks and compiles a view's totals: at most one per column, each of its
/// column and shown as its value.
fn total_measures(table: &Table, config: &ViewConfig) -> Result<Vec<CompiledMeasure>, ConfigError> {
    let mut seen = rustc_hash::FxHashSet::default();
    let mut measures = Vec::with_capacity(config.totals.len());
    for m in &config.totals {
        let refuse = |reason: &str| ConfigError::Total {
            column: m.column.clone().unwrap_or_else(|| m.label()),
            reason: reason.to_owned(),
        };
        let Some(column) = &m.column else {
            return Err(refuse(
                "a total belongs to a column; count the column's values instead",
            ));
        };
        if m.show_as != ShowAs::Value {
            return Err(refuse(
                "a total shows its value, not a share or a running total",
            ));
        }
        if !seen.insert(column.as_str()) {
            return Err(refuse("a column has at most one total"));
        }
        measures.push(compile_measure(table, m)?);
    }
    Ok(measures)
}

/// Refuses ordering, filtering or ranking groups by a running total, which
/// depends on their order and on which of them show.
/// Checks that the measures a grouped view's siblings are sorted, filtered and
/// ranked by exist among its `measures`, and can be.
fn check_siblings(config: &ViewConfig, measures: usize) -> Result<(), ConfigError> {
    let check = |i: usize| {
        if i < measures {
            Ok(())
        } else {
            Err(ConfigError::UnknownMeasure(i))
        }
    };
    if let GroupOrder::Measure(i) = config.group_sort.by {
        check(i)?;
    }
    for h in &config.having {
        check(h.measure)?;
    }
    if let Some(t) = &config.top_n {
        check(t.measure)?;
    }
    check_running(config)
}

/// A configuration without how its groups are ordered, filtered, ranked and
/// opened, which a grouped view changes without building its tree again.
fn without_order(config: &ViewConfig) -> ViewConfig {
    ViewConfig {
        group_sort: GroupSort::default(),
        having: Vec::new(),
        top_n: None,
        expand_depth: 0,
        ..config.clone()
    }
}

/// A configuration without how a flat view sorts its rows, which it changes
/// without finding which rows pass, or their totals and domains, again: the
/// text orders a flat view follows order only its sort.
fn without_sort(config: &ViewConfig) -> ViewConfig {
    ViewConfig {
        sort: Vec::new(),
        orders: BTreeMap::new(),
        ..config.clone()
    }
}

fn check_running(config: &ViewConfig) -> Result<(), ConfigError> {
    let running = |i: usize| {
        config
            .measures
            .get(i)
            .filter(|m| m.show_as == ShowAs::RunningTotal)
    };
    let refuse = |m: &Measure, reason: &str| {
        Err(ConfigError::RunningTotal {
            measure: m.label(),
            reason: reason.to_owned(),
        })
    };
    if let GroupOrder::Measure(i) = config.group_sort.by
        && let Some(m) = running(i)
    {
        return refuse(
            m,
            "groups cannot be sorted by it, since it follows their order",
        );
    }
    if let Some(m) = config.having.iter().find_map(|h| running(h.measure)) {
        return refuse(
            m,
            "groups cannot be filtered by it, since it depends on which of them show",
        );
    }
    if let Some(m) = config.top_n.and_then(|t| running(t.measure)) {
        return refuse(
            m,
            "groups cannot be ranked by it, since it depends on which of them show",
        );
    }
    Ok(())
}

impl View {
    /// Builds a view of `table`.
    ///
    /// # Errors
    ///
    /// Returns an error if the configuration names unknown columns, applies an
    /// aggregate to the wrong type, or refers to a measure that does not exist.
    pub fn new(table: &Table, config: ViewConfig) -> Result<Self, ConfigError> {
        let filters = config
            .filters
            .iter()
            .map(|f| CompiledFilter::compile(table, f))
            .collect::<Result<Vec<_>, _>>()?;
        let formatters = Formatters::new(table, &config)?;
        if config.detail {
            check_detail(&config)?;
        }
        let kind = if config.is_grouped() {
            // A detail view's group rows carry its totals, so those are its measures.
            let measures = if config.detail {
                total_measures(table, &config)?
            } else {
                config
                    .measures
                    .iter()
                    .map(|m| compile_measure(table, m))
                    .collect::<Result<Vec<_>, _>>()?
            };
            check_siblings(&config, measures.len())?;
            let mut grouped = Grouped::new(
                measures,
                config
                    .group_by
                    .iter()
                    .map(|c| column_index(table, c))
                    .collect::<Result<_, _>>()?,
                config
                    .split_by
                    .iter()
                    .map(|c| column_index(table, c))
                    .collect::<Result<_, _>>()?,
            );
            if config.detail {
                grouped.detail = Some(Box::new(Detail {
                    columns: flat_columns(table, &config)?,
                    sort: flat_sort(table, &config)?,
                    buckets: None,
                }));
            }
            grouped.orders = Orders::compile(table, &config.orders)?;
            grouped.siblings = Siblings::of(&config);
            Kind::Grouped(Box::new(grouped))
        } else {
            let sort = flat_sort(table, &config)?;
            Kind::Flat(Flat {
                columns: flat_columns(table, &config)?,
                sort,
                orders: Orders::compile(table, &config.orders)?,
                order: FlatOrder::Passing(Vec::new()),
                totals: compile_totals(table, &config)?,
                domains: compile_domains(table, &config)?,
            })
        };
        let mut view = Self {
            config,
            filters,
            formatters,
            kind,
            config_version: 1,
            load_version: table.load_version(),
        };
        view.check_measure_columns()?;
        view.build(table, true)?;
        Ok(view)
    }

    /// About how many bytes of the heap the view holds besides its table: a
    /// flat view's rows that pass and its totals, a grouped view's tree and its
    /// cells, the rows it shows, and a detail view's rows by group. The orders
    /// and filters' bits the table keeps for it are the table's
    /// ([`Table::heap_bytes`]), as is a flat view's order of every row.
    #[must_use]
    pub fn heap_bytes(&self) -> usize {
        match &self.kind {
            Kind::Flat(flat) => {
                let order = match &flat.order {
                    FlatOrder::All(_) => 0,
                    FlatOrder::Passing(slots) => slots.capacity() * 4,
                };
                order + flat.totals.as_deref().map_or(0, Grouped::heap_bytes)
            }
            Kind::Grouped(g) => g.heap_bytes(),
        }
    }

    /// Whether loads applied to a grouped view have grown its leaves' totals
    /// past [`MAX_GROUP_BYTES`], or its column pivots past [`MAX_COLUMNS`], so
    /// that it should be built again, which then refuses it.
    #[must_use]
    pub fn over_limits(&self) -> bool {
        let Kind::Grouped(g) = &self.kind else {
            return false;
        };
        let keys = g.split_rows.iter().filter(|&&rows| rows > 0).count();
        g.nodes.len().saturating_mul(g.per_leaf()) > MAX_GROUP_BYTES
            || (keys + 1).saturating_mul(g.measures.len().max(1)) > MAX_COLUMNS
    }

    /// Refuses a grouped view of more measures than [`MAX_COLUMNS`]: its row
    /// total alone takes a column for each.
    fn check_measure_columns(&self) -> Result<(), ConfigError> {
        match &self.kind {
            Kind::Grouped(g) if g.measures.len() > MAX_COLUMNS => {
                Err(ConfigError::TooManyColumns(g.measures.len(), MAX_COLUMNS))
            }
            _ => Ok(()),
        }
    }

    /// The configuration.
    #[must_use]
    pub fn config(&self) -> &ViewConfig {
        &self.config
    }

    /// Switches to `config` without computing the rows again, if it differs from
    /// the current configuration only in how they are shown: formats, titles,
    /// totals, and which columns a flat view shows in what order; for a flat
    /// view, how its rows are sorted, which orders the rows that pass again and
    /// keeps its totals and domains; and for a grouped view, how its groups are
    /// sorted, filtered by a value, ranked and opened, which reorders the groups
    /// it holds. Totals that changed are computed over the same rows. Returns
    /// `false`, changing nothing, when it differs in anything else.
    ///
    /// # Errors
    ///
    /// Returns an error if a new format, column, total, domain, sort or order is
    /// invalid; the view is then unchanged.
    pub fn reformat(&mut self, table: &Table, config: &ViewConfig) -> Result<bool, ConfigError> {
        let (old, new) = (without_display(&self.config), without_display(config));
        let reorder = old != new;
        let resort = reorder && !self.is_grouped() && without_sort(&old) == without_sort(&new);
        if reorder && !resort && !(self.is_grouped() && without_order(&old) == without_order(&new))
        {
            return Ok(false);
        }
        let formatters = Formatters::new(table, config)?;
        if let Kind::Grouped(g) = &self.kind
            && reorder
        {
            if g.detail.is_some() {
                check_detail(config)?;
            }
            check_siblings(config, g.measures.len())?;
        }
        if let Kind::Grouped(g) = &mut self.kind
            && let Some(detail) = &mut g.detail
        {
            // A detail view's totals are its groups' measures.
            if totals_computed(&self.config) != totals_computed(config) {
                return Ok(false);
            }
            detail.columns = flat_columns(table, config)?;
        }
        if !self.is_grouped() {
            self.reformat_flat(table, config, resort)?;
        }
        if let Kind::Grouped(g) = &mut self.kind
            && reorder
        {
            let siblings = Siblings::of(config);
            if g.siblings == siblings {
                // Only the depth that opens changed: the order of each set of
                // siblings holds.
                g.visible = None;
            } else {
                g.siblings = siblings;
                g.reordered();
            }
        }
        self.formatters = formatters;
        self.config = config.clone();
        Ok(true)
    }

    /// Takes a flat view to `config`, which differs from its own only in how
    /// its rows are shown, or with `resort`, also in how they are sorted. Every
    /// part that can fail is compiled before any is kept, so that an error
    /// leaves the view unchanged.
    fn reformat_flat(
        &mut self,
        table: &Table,
        config: &ViewConfig,
        resort: bool,
    ) -> Result<(), ConfigError> {
        let columns = flat_columns(table, config)?;
        let totals = if totals_computed(&self.config) == totals_computed(config) {
            None
        } else {
            Some(compile_totals(table, config)?)
        };
        let domains = if self.config.domains == config.domains {
            None
        } else {
            Some(compile_domains(table, config)?)
        };
        let sort = if resort {
            Some((
                flat_sort(table, config)?,
                Orders::compile(table, &config.orders)?,
            ))
        } else {
            None
        };
        let mask = if totals.is_some() || sort.is_some() {
            for filter in &mut self.filters {
                filter.prepare(table, false);
            }
            mask(table, &self.filters)
        } else {
            None
        };
        let Kind::Flat(flat) = &mut self.kind else {
            unreachable!("a flat view")
        };
        flat.columns = columns;
        if let Some((sort, orders)) = sort {
            // The same rows pass, so the totals and domains hold: only their
            // order is new.
            flat.sort = sort;
            flat.orders = orders;
            flat.order = flat.ordered(table, mask.as_ref());
        }
        if let Some(mut totals) = totals {
            if let Some(totals) = &mut totals {
                let passes = |slot: usize| mask.as_ref().is_none_or(|m| m.get(slot));
                find_totals(totals, table, &passes, flat.order.slots());
            }
            flat.totals = totals;
        }
        if let Some(mut domains) = domains {
            if let Some(domains) = &mut domains {
                domains.find(table, flat.order.slots());
            }
            flat.domains = domains;
        }
        Ok(())
    }

    /// The grand totals of a flat or detail view, one per configured total, in
    /// order. Empty for a pivot, which ignores totals.
    pub fn totals(&mut self, table: &Table) -> Vec<CellValue> {
        let Some((grouped, _)) = self.totals_source() else {
            return Vec::new();
        };
        (0..grouped.measures.len())
            .map(|m| grouped.cell_value(table, 0, ROW_TOTAL, m))
            .collect()
    }

    /// The grouped view a flat or detail view's grand totals are the root of, and
    /// the table columns it shows.
    fn totals_source(&self) -> Option<(&Grouped, &[usize])> {
        match &self.kind {
            Kind::Flat(flat) => Some((flat.totals.as_deref()?, &flat.columns)),
            Kind::Grouped(g) if !self.config.totals.is_empty() => {
                Some((g, &g.detail.as_deref()?.columns))
            }
            Kind::Grouped(_) => None,
        }
    }

    /// The totals row of a flat or detail view's data columns `columns`: one row
    /// with a data column for each column in the window, as [`View::window`] gives
    /// them. A column with a total holds its value, flag and text, formatted as a
    /// pivot's grand total is; a column without one holds null and empty text.
    /// `None` for a view without totals.
    pub fn totals_window(&mut self, table: &Table, columns: Range<usize>) -> Option<RecordBatch> {
        let (grouped, shown) = self.totals_source()?;
        let cols = within(&columns, shown.len());
        let mut out = FrameBuilder::default();
        for (index, &c) in shown[cols].iter().enumerate() {
            let field = table.schema().field(c);
            let title = column_title(&self.config, field.name());
            match total_of(&self.config, field.name()) {
                Some(m) => {
                    let measure = grouped.measures[m].clone();
                    let value = grouped.shown(table, &[0], ROW_TOTAL, m);
                    let (array, data_type) =
                        values_to_arrow(table, &measure, std::slice::from_ref(&value));
                    out.data_column(
                        index,
                        &Field::new(field.name(), data_type, true),
                        title,
                        array,
                        Some(vec![value_flag(&value)]),
                        &self.formatters.totals[m],
                        None,
                        None,
                    );
                }
                None => out.data_column(
                    index,
                    &Field::new(field.name(), field.data_type().clone(), true),
                    title,
                    arrow_array::new_null_array(field.data_type(), 1),
                    None,
                    &self.formatters.columns[c],
                    None,
                    None,
                ),
            }
        }
        Some(out.finish_rows(1))
    }

    /// The domains of a flat view's data columns `columns`: two rows, the least
    /// and then the greatest value over the rows that pass the filters, with a
    /// data column for each column in the window, as [`View::window`] gives them.
    /// A column without a domain holds nulls. `None` for a view without domains.
    pub fn domains_window(&mut self, table: &Table, columns: Range<usize>) -> Option<RecordBatch> {
        let Kind::Flat(flat) = &self.kind else {
            return None;
        };
        let domains = flat.domains.as_ref()?;
        let shown = &flat.columns;
        let cols = within(&columns, shown.len());
        let mut out = FrameBuilder::default();
        for (index, &c) in shown[cols].iter().enumerate() {
            let field = table.schema().field(c);
            let title = column_title(&self.config, field.name());
            let formatter = &self.formatters.columns[c];
            match self.config.domains.iter().position(|d| d == field.name()) {
                Some(d) => {
                    let (measure, values) = &domains.columns[d];
                    let (array, data_type) = values_to_arrow(table, measure, values);
                    let flags = values.iter().map(value_flag).collect();
                    let field = Field::new(field.name(), data_type, true);
                    out.data_column(
                        index,
                        &field,
                        title,
                        array,
                        Some(flags),
                        formatter,
                        None,
                        None,
                    );
                }
                None => out.data_column(
                    index,
                    &Field::new(field.name(), field.data_type().clone(), true),
                    title,
                    arrow_array::new_null_array(field.data_type(), 2),
                    None,
                    formatter,
                    None,
                    None,
                ),
            }
        }
        Some(out.finish_rows(2))
    }

    /// The configuration version, which every frame carries.
    #[must_use]
    pub fn config_version(&self) -> u64 {
        self.config_version
    }

    /// The table load this view reflects.
    #[must_use]
    pub fn load_version(&self) -> u64 {
        self.load_version
    }

    /// Whether `row` of `source` passes every filter. The table's rows are tested
    /// by their text's dictionary code; removed rows, on their text.
    fn passes(&self, source: Source<'_>, row: usize) -> bool {
        match source {
            Source::Table(table) => self.filters.iter().all(|f| f.passes_table(table, row)),
            Source::Removed(..) => self
                .filters
                .iter()
                .all(|f| f.passes(|c| source.column(c), row)),
        }
    }

    /// Recomputes the view from the table.
    pub fn rebuild(&mut self, table: &Table) {
        for filter in &mut self.filters {
            filter.prepare(table, true);
        }
        let built = self.build(table, false);
        debug_assert!(built.is_ok(), "a view rebuilt has no limits to pass");
    }

    /// Computes the view from the table, its filters prepared for it, as
    /// compiling them prepares them. A view `opening` has its orders compiled
    /// for the table already, and a grouped one is refused, with its tree left
    /// unfinished, as soon as it holds more leaves than [`MAX_GROUP_BYTES`]
    /// allows or more column-pivot keys than [`MAX_COLUMNS`]: before any is
    /// built, a grouping of a million rows by a near-unique column, such as a
    /// trade id, with float sums would take more than a gigabyte, and past the
    /// engine's 4 GB it traps. A view rebuilt after a load is not refused here:
    /// the session asks [`View::over_limits`].
    fn build(&mut self, table: &Table, opening: bool) -> Result<(), ConfigError> {
        self.load_version = table.load_version();
        let mask = { mask(table, &self.filters) };
        let passes = |slot: usize| mask.as_ref().is_none_or(|m| m.get(slot));
        let rows = mask
            .as_ref()
            .map_or_else(|| table.num_rows(), Bitmap::count_ones);
        match &mut self.kind {
            Kind::Flat(flat) => {
                if !opening {
                    flat.orders.refresh(table);
                }
                flat.order = flat.ordered(table, mask.as_ref());
                if let Some(totals) = &mut flat.totals {
                    find_totals(totals, table, &passes, flat.order.slots());
                }
                if let Some(domains) = &mut flat.domains {
                    domains.find(table, flat.order.slots());
                }
            }
            Kind::Grouped(g) => {
                if !opening {
                    g.orders.refresh(table);
                }
                let limits = if opening { g.limits() } else { Limits::NONE };
                let built = g.build(table, &passes, rows, limits);
                g.invalidate();
                match built {
                    Ok(()) => {}
                    // A view of too many column keys is refused as such even
                    // when its leaves passed their limit first, as it was when
                    // the keys were counted first.
                    Err(Exceeded::Leaves)
                        if !g.split_columns.is_empty() && g.splits_exceed(table, &passes) =>
                    {
                        return Err(g.too_many_columns());
                    }
                    Err(Exceeded::Leaves) => return Err(g.too_many_groups()),
                    Err(Exceeded::Splits) => return Err(g.too_many_columns()),
                }
            }
        }
        Ok(())
    }

    /// Applies a table change so that the view equals one rebuilt on the new table.
    pub fn apply(&mut self, table: &Table, change: &ChangeSet) {
        self.load_version = change.load_version;
        // A change that recoded the table's text leaves the codes a grouped
        // view keys its nodes by meaning nothing, so it rebuilds.
        let rebuilds = match &self.kind {
            Kind::Flat(_) => true,
            Kind::Grouped(g) => change.recoded || g.rebuilds_sooner(table, change),
        };
        if rebuilds {
            self.rebuild(table);
            return;
        }
        for filter in &mut self.filters {
            filter.prepare(table, false);
        }
        let removed = Source::Removed(table, &change.removed);
        let current = Source::Table(table);
        let pass_removed: Vec<usize> = (0..change.removed.len())
            .filter(|&r| self.passes(removed, r))
            .collect();
        let pass_added: Vec<usize> = change
            .added
            .iter()
            .copied()
            .filter(|&s| self.passes(current, s))
            .collect();
        let Kind::Grouped(g) = &mut self.kind else {
            unreachable!()
        };
        for r in pass_removed {
            g.apply_row(removed, r, -1);
        }
        for s in pass_added {
            g.apply_row(current, s, 1);
        }
        g.compact_splits();
        g.orders.refresh(table);
        g.invalidate();
    }

    /// Expands or collapses the group at `path`. The setting is kept by value, so it
    /// survives refreshes and re-sorts.
    pub fn set_expanded(&mut self, path: Vec<Scalar>, expanded: bool) {
        if let Kind::Grouped(g) = &mut self.kind {
            g.expanded.retain(|(p, _)| *p != path);
            g.expanded.push((path, expanded));
            g.visible = None;
        }
    }

    /// Replaces every group opened or closed by hand with `expanded`, in order,
    /// as setting each on a view just built would.
    pub fn reset_expanded(&mut self, expanded: Vec<(Vec<Scalar>, bool)>) {
        if let Kind::Grouped(g) = &mut self.kind {
            g.expanded.clear();
            g.visible = None;
        }
        for (path, open) in expanded {
            self.set_expanded(path, open);
        }
    }

    /// The groups opened or closed by hand, by path, in the order they were
    /// last set: empty for a flat view.
    #[must_use]
    pub fn expanded(&self) -> &[(Vec<Scalar>, bool)] {
        match &self.kind {
            Kind::Grouped(g) => &g.expanded,
            Kind::Flat(_) => &[],
        }
    }

    /// The number of visible rows.
    pub fn num_rows(&mut self, table: &Table) -> usize {
        match &mut self.kind {
            Kind::Flat(flat) => flat.order.slots().len(),
            Kind::Grouped(g) => g.visible(table, &self.config).len(),
        }
    }

    /// The number of data columns.
    pub fn num_columns(&mut self, table: &Table) -> usize {
        match &mut self.kind {
            Kind::Flat(flat) => flat.columns.len(),
            Kind::Grouped(g) => match &g.detail {
                Some(detail) => detail.columns.len(),
                None => g.data_columns(table).len(),
            },
        }
    }

    /// Returns rows `rows` and data columns `columns` of the view.
    pub fn window(&mut self, table: &Table, rows: Range<usize>, columns: Range<usize>) -> Frame {
        let (batch, total_rows, total_columns) = match &mut self.kind {
            Kind::Flat(flat) => {
                flat_window(table, &self.config, &self.formatters, flat, rows, columns)
            }
            Kind::Grouped(g) if g.detail.is_some() => g.detail_window(
                table,
                &self.config,
                &self.formatters,
                &self.filters,
                rows,
                columns,
            ),
            Kind::Grouped(g) => g.window(table, &self.config, &self.formatters, rows, columns),
        };
        Frame {
            batch,
            total_rows,
            total_columns,
            config_version: self.config_version,
            load_version: self.load_version,
        }
    }

    /// A flat view's rows, as the table's slots in the view's order, and its
    /// data columns, for an export that reads each row from the table rather
    /// than through frames; `None` for a grouped view. A frame of the same rows
    /// holds the same values, under the same titles, formatted by the same
    /// formatters.
    #[must_use]
    pub fn flat_rows(&self, table: &Table) -> Option<(&[u32], Vec<FlatColumn<'_>>)> {
        let Kind::Flat(flat) = &self.kind else {
            return None;
        };
        let columns = flat
            .columns
            .iter()
            .map(|&column| {
                let formatter = &self.formatters.columns[column];
                let name = table.schema().field(column).name();
                let zoned = matches!(
                    table.column(column).column_type(),
                    ColumnType::Timestamp { timezone: Some(_) }
                );
                FlatColumn {
                    column,
                    title: frame_title(column_title(&self.config, name), zoned, formatter),
                    formatter,
                }
            })
            .collect();
        Some((flat.order.slots(), columns))
    }

    /// Whether the view groups rows, as a pivot does, rather than listing them.
    #[must_use]
    pub fn is_grouped(&self) -> bool {
        matches!(self.kind, Kind::Grouped(_))
    }

    /// The formatter of source column `name`, as frames use it.
    #[must_use]
    pub fn column_formatter(&self, table: &Table, name: &str) -> Option<&Formatter> {
        table
            .column_index(name)
            .and_then(|c| self.formatters.columns.get(c))
    }

    /// Shows every group of a grouped view, whatever its expanded state, or goes
    /// back to showing only expanded ones. Frames still report each group's own
    /// state in `__expanded`, so an export can collapse the outline to match the
    /// screen. Does nothing for a flat view.
    pub fn show_all(&mut self, all: bool) {
        if let Kind::Grouped(g) = &mut self.kind
            && g.show_all != all
        {
            g.show_all = all;
            g.visible = None;
        }
    }

    /// Returns the group values of visible row `row` of a grouped view, from the
    /// outermost level down: empty for the grand total, `None` for an Other row, a
    /// row out of range, or a flat view.
    pub fn row_path(&mut self, table: &Table, row: usize) -> Option<Vec<Scalar>> {
        let Kind::Grouped(g) = &mut self.kind else {
            return None;
        };
        match g.visible(table, &self.config).get(row)? {
            Row::Node(id) | Row::Detail { leaf: id, .. } => Some(g.path(table, id)),
            Row::Other { .. } => None,
        }
    }

    /// Returns a flat view configuration of the base rows under visible row `row`:
    /// the view's filters plus one equality filter per group level.
    pub fn drill_through(&mut self, table: &Table, row: usize) -> Option<ViewConfig> {
        let path = self.row_path(table, row)?;
        let mut filters = self.config.filters.clone();
        for (column, value) in self.config.group_by.iter().zip(path) {
            let op = match value {
                Scalar::Null => crate::filter::FilterOp::IsNull,
                value => crate::filter::FilterOp::Eq(value),
            };
            filters.push(Filter::new(column, op));
        }
        Some(ViewConfig {
            filters,
            formats: self.config.formats.clone(),
            ..ViewConfig::default()
        })
    }

    /// Returns every node of a grouped view with its values, including collapsed and
    /// hidden ones, for checks and exports. Empty for a flat view.
    pub fn cells(&mut self, table: &Table) -> Vec<GroupCell> {
        let Kind::Grouped(g) = &mut self.kind else {
            return Vec::new();
        };
        let mut out = Vec::new();
        for id in 0..g.nodes.len() as u32 {
            let Some(node) = &g.nodes[id as usize] else {
                continue;
            };
            let path = g.path(table, id);
            let rows = node.total.rows;
            let mut splits: Vec<(u32, i64)> = node.split.iter().map(|(s, c)| (s, c.rows)).collect();
            splits.sort_unstable();
            out.push(GroupCell {
                path: path.clone(),
                split: None,
                rows,
                values: (0..g.measures.len())
                    .map(|m| g.cell_value(table, id, ROW_TOTAL, m))
                    .collect(),
            });
            for (s, rows) in splits {
                out.push(GroupCell {
                    path: path.clone(),
                    split: Some(g.split_scalars(table, s)),
                    rows,
                    values: (0..g.measures.len())
                        .map(|m| g.cell_value(table, id, s, m))
                        .collect(),
                });
            }
        }
        out
    }
}

/// Orders two table rows by `sort`, in each column's order, nulls last whichever
/// the direction, then by the table's key, or failing that by insertion. A flat
/// view sorts on keys instead, in the same order (`sort.rs`); this sorts a
/// detail view's groups, each the first time it shows.
pub(crate) fn compare_slots(
    table: &Table,
    (sort, orders): (&[(usize, bool)], &Orders),
    a: usize,
    b: usize,
) -> Ordering {
    for &(c, descending) in sort {
        let column = table.column(c);
        let (ka, kb) = (column.key(a), column.key(b));
        let ordering = match (ka, kb) {
            (Key::Null, Key::Null) => Ordering::Equal,
            (Key::Null, _) => Ordering::Greater,
            (_, Key::Null) => Ordering::Less,
            _ if descending => orders.cmp(table, c, kb, ka),
            _ => orders.cmp(table, c, ka, kb),
        };
        if ordering != Ordering::Equal {
            return ordering;
        }
    }
    match table.key_column() {
        Some(k) => table
            .column(k)
            .cmp_keys(table.column(k).key(a), table.column(k).key(b)),
        None => table.seq(a).cmp(&table.seq(b)),
    }
}

fn flat_window(
    table: &Table,
    config: &ViewConfig,
    formatters: &Formatters,
    flat: &Flat,
    rows: Range<usize>,
    columns: Range<usize>,
) -> (RecordBatch, usize, usize) {
    let order = flat.order.slots();
    let start = rows.start.min(order.len());
    let end = rows.end.min(order.len()).max(start);
    let slots: Vec<usize> = order[start..end].iter().map(|&s| s as usize).collect();
    let slots = slots.as_slice();
    let cols = within(&columns, flat.columns.len());
    let mut out = FrameBuilder::default();
    out.push(
        role_field("__seq", DataType::Int64, false, role::SEQ, &[]),
        Arc::new(Int64Array::from_iter_values(
            slots.iter().map(|&s| table.seq(s) as i64),
        )),
    );
    for (index, &c) in flat.columns[cols].iter().enumerate() {
        let field = table.schema().field(c);
        let formatter = &formatters.columns[c];
        out.data_column(
            index,
            field,
            column_title(config, field.name()),
            table.column(c).to_arrow(slots),
            None,
            formatter,
            None,
            None,
        );
    }
    (out.finish(), order.len(), flat.columns.len())
}

/// One data column of a flat view, as [`View::flat_rows`] gives it.
#[derive(Debug)]
pub struct FlatColumn<'v> {
    /// The table column's index.
    pub column: usize,
    /// The header text, as a frame titles the column.
    pub title: String,
    /// The formatter of the column's display text in a frame.
    pub formatter: &'v Formatter,
}

/// A data column's header text: a UTC instant is shown in its zone, which the
/// header names in place of UTC.
fn frame_title(title: String, zoned: bool, formatter: &Formatter) -> String {
    if !zoned {
        return title;
    }
    let title = title.strip_suffix(" (UTC)").unwrap_or(&title);
    format!("{title} ({})", crate::titles::place(formatter.zone_name()))
}

/// A field with a role and other frame metadata.
fn role_field(
    name: &str,
    data_type: DataType,
    nullable: bool,
    role: &str,
    extra: &[(&str, String)],
) -> Field {
    let mut metadata = HashMap::from([(meta::ROLE.to_owned(), role.to_owned())]);
    for (k, v) in extra {
        metadata.insert((*k).to_owned(), v.clone());
    }
    Field::new(name, data_type, nullable).with_metadata(metadata)
}

/// A detail view's totals of one data column on the rows of a window.
struct GroupTotals<'a> {
    /// One per row, null on the rows that are not groups.
    values: ArrayRef,
    flags: Vec<u8>,
    formatter: &'a Formatter,
    /// Which rows are groups.
    groups: &'a [bool],
}

/// Collects a frame's fields and arrays.
#[derive(Default)]
struct FrameBuilder {
    fields: Vec<Field>,
    arrays: Vec<ArrayRef>,
}

impl FrameBuilder {
    fn push(&mut self, field: Field, array: ArrayRef) {
        self.fields.push(field);
        self.arrays.push(array);
    }

    /// Adds a data column: its values, its flags if it has any, its display text,
    /// and for timestamps its full-precision text. Text without flags is shown as
    /// it is, a null as nothing, so a text column without flags carries no
    /// display text of its own: its values are its text. `source` is the table
    /// field of a flat view's column, whose nullability and metadata the values
    /// keep, or a new field for a measure, whose position `measure` is.
    #[allow(clippy::too_many_arguments)]
    fn data_column(
        &mut self,
        index: usize,
        source: &Field,
        title: String,
        values: ArrayRef,
        flags: Option<Vec<u8>>,
        formatter: &Formatter,
        measure: Option<usize>,
        split: Option<String>,
    ) {
        let name = source.name().as_str();
        let data_type = values.data_type().clone();
        let zoned = matches!(data_type, DataType::Timestamp(_, Some(_)));
        let title = frame_title(title, zoned, formatter);
        let at = [(meta::INDEX, index.to_string())];
        let shown_as_is = flags.is_none() && data_type == DataType::Utf8;
        let text = (!shown_as_is).then(|| {
            let mut text = formatter.texts(&values);
            for (t, &f) in text.iter_mut().zip(flags.iter().flatten()) {
                match f {
                    flag::OVERFLOW => format::OVERFLOW_TEXT.clone_into(t),
                    flag::MIXED => format::MIXED_TEXT.clone_into(t),
                    flag::UNDEFINED => format::UNDEFINED_TEXT.clone_into(t),
                    _ => {}
                }
            }
            text
        });
        let copy = matches!(data_type, DataType::Timestamp(..))
            .then(|| formatter.timestamps_full(&values));
        let mut metadata = source.metadata().clone();
        metadata.insert(meta::ROLE.to_owned(), role::VALUE.to_owned());
        metadata.insert(meta::INDEX.to_owned(), index.to_string());
        metadata.insert(meta::TITLE.to_owned(), title);
        if let Some(m) = measure {
            metadata.insert(meta::MEASURE.to_owned(), m.to_string());
        }
        if let Some(split) = split {
            metadata.insert(meta::SPLIT.to_owned(), split);
        }
        self.push(
            Field::new(name, data_type, source.is_nullable()).with_metadata(metadata),
            values,
        );
        if let Some(flags) = flags {
            self.push(
                role_field(
                    &format!("{name}#flag"),
                    DataType::UInt8,
                    false,
                    role::FLAG,
                    &at,
                ),
                Arc::new(UInt8Array::from(flags)),
            );
        }
        if let Some(text) = text {
            self.push(
                role_field(
                    &format!("{name}#text"),
                    DataType::Utf8,
                    false,
                    role::TEXT,
                    &at,
                ),
                Arc::new(StringArray::from(text)),
            );
        }
        if let Some(copy) = copy {
            self.push(
                role_field(
                    &format!("{name}#copy"),
                    DataType::Utf8,
                    false,
                    role::COPY,
                    &at,
                ),
                Arc::new(StringArray::from(copy)),
            );
        }
    }

    /// Adds a detail view's data column with totals on its group rows: the rows'
    /// values, then the groups' totals in a field of their own, and flags, text and
    /// copy text that are the total's on group rows and the value's on the rows.
    fn detail_column(
        &mut self,
        index: usize,
        source: &Field,
        title: String,
        values: ArrayRef,
        formatter: &Formatter,
        totals: &GroupTotals<'_>,
    ) {
        let name = source.name().as_str();
        let at = [(meta::INDEX, index.to_string())];
        let title = match source.data_type() {
            DataType::Timestamp(_, Some(_)) => {
                // A UTC instant is shown in its zone, which the header names in place of UTC.
                let title = title.strip_suffix(" (UTC)").unwrap_or(&title);
                format!("{title} ({})", crate::titles::place(formatter.zone_name()))
            }
            _ => title,
        };
        let rows_text = formatter.texts(&values);
        let mut totals_text = totals.formatter.texts(&totals.values);
        for (t, &f) in totals_text.iter_mut().zip(&totals.flags) {
            match f {
                flag::OVERFLOW => format::OVERFLOW_TEXT.clone_into(t),
                flag::MIXED => format::MIXED_TEXT.clone_into(t),
                flag::UNDEFINED => format::UNDEFINED_TEXT.clone_into(t),
                _ => {}
            }
        }
        let pick = |rows: Vec<String>, groups: Vec<String>| -> Vec<String> {
            rows.into_iter()
                .zip(groups)
                .zip(totals.groups)
                .map(|((r, g), &group)| if group { g } else { r })
                .collect()
        };
        let copy = matches!(source.data_type(), DataType::Timestamp(..)).then(|| {
            let groups = if matches!(totals.values.data_type(), DataType::Timestamp(..)) {
                totals.formatter.timestamps_full(&totals.values)
            } else {
                totals_text.clone()
            };
            pick(formatter.timestamps_full(&values), groups)
        });
        let text = pick(rows_text, totals_text);
        let flags: Vec<u8> = totals
            .flags
            .iter()
            .zip(totals.groups)
            .map(|(&f, &group)| if group { f } else { flag::OK })
            .collect();
        let mut metadata = source.metadata().clone();
        metadata.insert(meta::ROLE.to_owned(), role::VALUE.to_owned());
        metadata.insert(meta::INDEX.to_owned(), index.to_string());
        metadata.insert(meta::TITLE.to_owned(), title);
        self.push(
            Field::new(name, values.data_type().clone(), true).with_metadata(metadata),
            values,
        );
        self.push(
            role_field(
                &format!("{name}#total"),
                totals.values.data_type().clone(),
                true,
                role::TOTAL,
                &at,
            ),
            Arc::clone(&totals.values),
        );
        self.push(
            role_field(
                &format!("{name}#flag"),
                DataType::UInt8,
                false,
                role::FLAG,
                &at,
            ),
            Arc::new(UInt8Array::from(flags)),
        );
        self.push(
            role_field(
                &format!("{name}#text"),
                DataType::Utf8,
                false,
                role::TEXT,
                &at,
            ),
            Arc::new(StringArray::from(text)),
        );
        if let Some(copy) = copy {
            self.push(
                role_field(
                    &format!("{name}#copy"),
                    DataType::Utf8,
                    false,
                    role::COPY,
                    &at,
                ),
                Arc::new(StringArray::from(copy)),
            );
        }
    }

    /// The window: its row count comes from its columns, of which there is
    /// always one, `__seq` or `__depth`.
    fn finish(self) -> RecordBatch {
        RecordBatch::try_new(Arc::new(Schema::new(self.fields)), self.arrays)
            .expect("consistent window")
    }

    /// A batch of `rows` rows, which may have no columns: a totals row or the
    /// domains of a window past the last column.
    fn finish_rows(self, rows: usize) -> RecordBatch {
        let options = RecordBatchOptions::new().with_row_count(Some(rows));
        RecordBatch::try_new_with_options(Arc::new(Schema::new(self.fields)), self.arrays, &options)
            .expect("consistent window")
    }
}

/// The part of `range` that lies within `0..len`, empty when it lies past the
/// end or ends before it starts.
fn within(range: &Range<usize>, len: usize) -> Range<usize> {
    let start = range.start.min(len);
    start..range.end.clamp(start, len)
}

fn to_f64(value: &MeasureValue, scale: i8) -> Option<f64> {
    match value {
        MeasureValue::Count(c) => Some(*c as f64),
        MeasureValue::Float(f) => Some(*f),
        MeasureValue::Decimal(d) => Some(ratio_to_f64(*d, &[pow10(scale)])),
        MeasureValue::Key(k) => match k.0 {
            Key::Int(i) => Some(i as f64),
            Key::Float(bits) => Some(f64::from_bits(bits)),
            Key::Decimal(d) => Some(ratio_to_f64(d, &[pow10(scale)])),
            _ => None,
        },
        _ => None,
    }
}

/// The inputs one row gives each measure.
fn fill_inputs(measures: &[CompiledMeasure], source: Source<'_>, row: usize, out: &mut Vec<Input>) {
    let seq = source.seq(row);
    out.clear();
    out.extend(
        measures
            .iter()
            .map(|m| {
                let (key, float, exact) = match m.column {
                    Some(c) => {
                        let column = source.column(c);
                        (source.key(c, row), column.f64(row), column.exact(row))
                    }
                    None => (Key::Null, None, None),
                };
                let (weight_float, weight_exact) = match m.weight {
                    Some(w) => {
                        let column = source.column(w);
                        (column.f64(row), column.exact(row))
                    }
                    None => (None, None),
                };
                Input {
                    key,
                    float,
                    exact: if matches!(m.column_type, Some(ColumnType::Float64)) {
                        None
                    } else {
                        exact
                    },
                    weight_float: if matches!(m.weight_type, Some(ColumnType::Float64)) {
                        weight_float
                    } else {
                        None
                    },
                    weight_exact: if matches!(m.weight_type, Some(ColumnType::Float64)) {
                        None
                    } else {
                        weight_exact
                    },
                    unit: m.unit.map(|u| source.key(u, row)),
                    seq,
                }
            })
            .map(|mut input| {
                if input.exact.is_some() {
                    input.float = None;
                }
                input
            }),
    );
}

#[cfg(not(target_arch = "wasm32"))]
/// Rows per task when a grouped view builds in parallel.
const BUILD_CHUNK: usize = 1 << 16;
#[cfg(not(target_arch = "wasm32"))]
/// Hash partitions of the leaf keys; each is aggregated by one task.
const PARTITIONS: usize = 64;
#[cfg(not(target_arch = "wasm32"))]
/// Distinct leaf keys, in a sample of the first rows, up to which every task
/// aggregates its own rows into its own cells and the tasks' cells are merged.
/// With few keys that is cheap and keeps every thread busy however unevenly the
/// rows spread over the keys; with many, partitioning by key builds each cell
/// once.
const FEW_LEAVES: usize = 4_096;

/// The live slots of `table` that pass every filter in `filters`, a bit for
/// each slot: the filters' words ANDed with the live slots'. `None` when there
/// is no filter. The filters' answers for the dictionaries' codes must have
/// been prepared for `table`.
pub(crate) fn mask(table: &Table, filters: &[CompiledFilter]) -> Option<Bitmap> {
    if filters.is_empty() {
        return None;
    }
    let mut words = table.live_words().to_vec();
    for filter in filters {
        for (word, &other) in words.iter_mut().zip(filter.words(table).iter()) {
            *word &= other;
        }
    }
    Some(Bitmap::from_words(words, table.num_slots()))
}

/// The slots of `order` that `mask` holds, in its order. Each slot is written
/// and kept by moving past it only if it passes, so that no branch depends on
/// whether a row passes.
fn walk(order: &[u32], mask: &Bitmap) -> Vec<u32> {
    let words = mask.words();
    let mut passing = vec![0; mask.count_ones() + 1];
    let mut kept = 0;
    for &slot in order {
        passing[kept] = slot;
        kept += (words[slot as usize / 64] >> (slot % 64) & 1) as usize;
    }
    passing.truncate(kept);
    passing
}

/// Maps items to results in parallel where threads exist, keeping their order.
#[cfg(not(target_arch = "wasm32"))]
fn map_ordered<T: Send, R: Send>(items: Vec<T>, f: impl Fn(T) -> R + Sync + Send) -> Vec<R> {
    use rayon::iter::{IntoParallelIterator, ParallelIterator};
    items.into_par_iter().map(f).collect()
}

/// The partition of a leaf key. The hash is mixed again so that the partition
/// does not follow the bits the hash map uses for its buckets.
#[cfg(not(target_arch = "wasm32"))]
fn partition(keys: &[Key]) -> usize {
    const _: () = assert!(PARTITIONS == 1 << 6, "partition keeps 6 bits");
    use std::hash::{Hash, Hasher};
    let mut hasher = rustc_hash::FxHasher::default();
    keys.hash(&mut hasher);
    (hasher.finish().wrapping_mul(0x9E37_79B9_7F4A_7C15) >> 58) as usize
}

/// A total order on keys of one column, for grouping equal keys together. It is
/// not the display order.
pub(crate) fn arrangement(key: &Key) -> (u8, i128) {
    match *key {
        Key::Null => (0, 0),
        Key::Bool(b) => (1, i128::from(b)),
        Key::Int(v) | Key::Ts(v) => (2, i128::from(v)),
        Key::Float(bits) => (3, i128::from(bits)),
        Key::Decimal(v) => (4, v),
        Key::Str(code) => (5, i128::from(code)),
        Key::Date(d) => (6, i128::from(d)),
    }
}

type LeafMap = FxHashMap<Box<[Key]>, Cell>;

/// What a grouped view built more of than its limits allow: leaves past
/// [`MAX_GROUP_BYTES`], or column-pivot keys past [`MAX_COLUMNS`].
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Exceeded {
    Leaves,
    Splits,
}

/// The most leaves and column-pivot keys a grouped view builds.
#[derive(Clone, Copy, Debug)]
struct Limits {
    leaves: usize,
    splits: usize,
}

impl Limits {
    /// No limit: a view rebuilt after a load, which the session checks with
    /// [`View::over_limits`].
    const NONE: Self = Self {
        leaves: usize::MAX,
        splits: usize::MAX,
    };
}

/// What aggregating rows into leaf cells needs.
struct Leaves<'a, 't> {
    measures: &'a [CompiledMeasure],
    columns: &'a [usize],
    table: &'t Table,
    passes: &'a (dyn Fn(usize) -> bool + Sync),
    /// About how many rows pass, which the rows' cells reserve room for.
    rows: usize,
    /// The most cells it builds before it stops.
    limit: usize,
}

impl Leaves<'_, '_> {
    fn keys(&self, slot: usize, keys: &mut Vec<Key>) {
        keys.clear();
        keys.extend(self.columns.iter().map(|&c| self.table.column(c).key(slot)));
    }

    /// Adds the rows at `slots` that pass the filters into `cells`, stopping
    /// with `false` once the cells pass the limit.
    fn aggregate(&self, slots: impl Iterator<Item = usize>, cells: &mut LeafMap) -> bool {
        let source = Source::Table(self.table);
        let mut keys = Vec::with_capacity(self.columns.len());
        let mut inputs = Vec::with_capacity(self.measures.len());
        for slot in slots {
            if !(self.passes)(slot) {
                continue;
            }
            self.keys(slot, &mut keys);
            fill_inputs(self.measures, source, slot, &mut inputs);
            if let Some(cell) = cells.get_mut(keys.as_slice()) {
                cell.apply(self.measures, &inputs, 1);
            } else {
                if cells.len() >= self.limit {
                    return false;
                }
                let mut cell = Cell::new(self.measures, true);
                cell.apply(self.measures, &inputs, 1);
                cells.insert(keys.as_slice().into(), cell);
            }
        }
        true
    }

    /// The cells of the rows that pass the filters, each with its packed key,
    /// finding each row's cell by that key, unordered; `None` once they pass
    /// the limit.
    fn packed(&self, keyer: &LeafKeyer<'_>) -> Option<(Vec<u64>, Vec<Cell>)> {
        if let Some(tallies) = self
            .measures
            .iter()
            .map(CompiledMeasure::flat)
            .collect::<Option<Vec<Tally>>>()
        {
            return self.tallied(keyer, &tallies);
        }
        let source = Source::Table(self.table);
        let mut inputs = Vec::with_capacity(self.measures.len());
        let mut index: FxHashMap<u64, u32> = FxHashMap::default();
        let mut packed = Vec::new();
        let mut found: Vec<Cell> = Vec::new();
        for slot in self.table.live_slots() {
            if !(self.passes)(slot) {
                continue;
            }
            let key = keyer.pack(slot);
            fill_inputs(self.measures, source, slot, &mut inputs);
            let at = match index.get(&key) {
                Some(&at) => at,
                None => {
                    if packed.len() >= self.limit {
                        return None;
                    }
                    packed.push(key);
                    found.push(Cell::new(self.measures, true));
                    // A table's slots, and so its cells, stay below 2^32.
                    let at = (found.len() - 1) as u32;
                    index.insert(key, at);
                    at
                }
            };
            found[at as usize].apply(self.measures, &inputs, 1);
        }
        Some((packed, found))
    }

    /// As [`Leaves::packed`], for measures that each add up in flat arrays: the
    /// rows are given their cells first, then each measure adds its column into an
    /// array indexed by cell in a loop of its own, so that a row touches a few
    /// small arrays, not a cell's states on the heap.
    fn tallied(&self, keyer: &LeafKeyer<'_>, tallies: &[Tally]) -> Option<(Vec<u64>, Vec<Cell>)> {
        let mut index: FxHashMap<u64, u32> = FxHashMap::default();
        let mut packed = Vec::new();
        let mut rows: Vec<(u32, u32)> = Vec::with_capacity(self.rows);
        for slot in self.table.live_slots() {
            if !(self.passes)(slot) {
                continue;
            }
            let key = keyer.pack(slot);
            let at = match index.get(&key) {
                Some(&at) => at,
                None => {
                    if packed.len() >= self.limit {
                        return None;
                    }
                    packed.push(key);
                    // A table's slots, and so its cells, stay below 2^32.
                    let at = (packed.len() - 1) as u32;
                    index.insert(key, at);
                    at
                }
            };
            rows.push((slot as u32, at));
        }
        drop(index);
        let mut counts = vec![0i64; packed.len()];
        for &(_, at) in &rows {
            counts[at as usize] += 1;
        }
        let mut states: Vec<std::vec::IntoIter<State>> = tallies
            .iter()
            .map(|tally| tally_states(self.table, *tally, &rows, &counts).into_iter())
            .collect();
        drop(rows);
        let cells = counts
            .into_iter()
            .map(|rows| {
                let mut cell = Cell::new(self.measures, true);
                cell.rows = rows;
                for (state, column) in cell.states.iter_mut().zip(&mut states) {
                    if let Some(next) = column.next() {
                        *state = next;
                    }
                }
                cell
            })
            .collect();
        Some((packed, cells))
    }

    /// Whether the first rows hold at most [`FEW_LEAVES`] distinct keys.
    #[cfg(not(target_arch = "wasm32"))]
    fn few(&self) -> bool {
        let mut seen = rustc_hash::FxHashSet::default();
        let mut keys = Vec::with_capacity(self.columns.len());
        for slot in self.table.live_slots_in(0..BUILD_CHUNK) {
            if (self.passes)(slot) {
                self.keys(slot, &mut keys);
                if seen.insert(keys.clone()) && seen.len() > FEW_LEAVES {
                    return false;
                }
            }
        }
        true
    }

    /// Every task aggregates its own chunks; the cells are merged pairwise.
    /// `None` once a task's cells pass the limit.
    #[cfg(not(target_arch = "wasm32"))]
    fn merged(&self, chunks: Vec<Range<usize>>) -> Option<LeafMap> {
        use rayon::iter::{IntoParallelIterator, ParallelIterator};
        chunks
            .into_par_iter()
            .map(|range| {
                let mut cells = LeafMap::default();
                self.aggregate(self.table.live_slots_in(range), &mut cells)
                    .then_some(cells)
            })
            .reduce_with(|a, b| {
                let (mut a, b) = (a?, b?);
                for (keys, cell) in b {
                    match a.get_mut(&keys) {
                        Some(into) => into.merge(&cell),
                        None => {
                            a.insert(keys, cell);
                        }
                    }
                }
                Some(a)
            })
            .unwrap_or_else(|| Some(LeafMap::default()))
    }

    /// Rows are sorted into partitions by key, and each partition is aggregated
    /// by one task, so every cell is built once. `None` once a partition's
    /// cells pass the limit.
    #[cfg(not(target_arch = "wasm32"))]
    fn partitioned(&self, chunks: Vec<Range<usize>>) -> Option<Vec<LeafMap>> {
        let sorted: Vec<Vec<Vec<u32>>> = map_ordered(chunks, |range| {
            let mut parts = vec![Vec::new(); PARTITIONS];
            let mut keys = Vec::with_capacity(self.columns.len());
            for slot in self.table.live_slots_in(range) {
                if (self.passes)(slot) {
                    self.keys(slot, &mut keys);
                    // The caller keeps slots below 2^32.
                    parts[partition(&keys)].push(slot as u32);
                }
            }
            parts
        });
        map_ordered((0..PARTITIONS).collect(), |p| {
            let mut cells = LeafMap::default();
            let slots = sorted
                .iter()
                .flat_map(|chunk| chunk[p].iter().map(|&s| s as usize));
            // Every slot here passed the filters already; checking again is cheap.
            self.aggregate(slots, &mut cells).then_some(cells)
        })
        .into_iter()
        .collect()
    }
}

/// One measure's state in each cell, from the cell of each row, `rows`, as
/// (slot, cell), and each cell's count of rows, `counts`: what applying each
/// row's input to the cell's state in turn gives.
fn tally_states(table: &Table, tally: Tally, rows: &[(u32, u32)], counts: &[i64]) -> Vec<State> {
    match tally {
        Tally::Nothing => vec![State::Lazy; counts.len()],
        Tally::Count { of: None } => counts.iter().map(|&c| State::Count(c)).collect(),
        Tally::Count { of: Some(c) } => {
            let valid = &table.column(c).valid;
            let mut present = vec![0i64; counts.len()];
            for &(slot, at) in rows {
                present[at as usize] += i64::from(valid.get(slot as usize));
            }
            present.into_iter().map(State::Count).collect()
        }
        Tally::Exact { of } => {
            let column = table.column(of);
            let mut ns = vec![0i64; counts.len()];
            // Fewer than 2^32 values of 64 bits each sum within 96 bits, so
            // an i128 holds the sum of every row of a word-wide column.
            let narrow = |values: &[i64], ns: &mut [i64]| {
                let mut sums = vec![0i128; counts.len()];
                for &(slot, at) in rows {
                    if column.valid.get(slot as usize) {
                        sums[at as usize] += i128::from(values[slot as usize]);
                        ns[at as usize] += 1;
                    }
                }
                sums
            };
            match &column.values {
                Values::Int64(values) | Values::Decimal(Decimals::Narrow(values)) => {
                    let sums = narrow(values, &mut ns);
                    sums.into_iter()
                        .zip(ns)
                        .map(|(sum, n)| State::exact_narrow(sum, n))
                        .collect()
                }
                Values::Decimal(Decimals::Wide(values)) => {
                    let mut sums = vec![i256::ZERO; counts.len()];
                    for &(slot, at) in rows {
                        if column.valid.get(slot as usize) {
                            let at = at as usize;
                            sums[at] =
                                sums[at].wrapping_add(i256::from_i128(values[slot as usize]));
                            ns[at] += 1;
                        }
                    }
                    sums.into_iter()
                        .zip(ns)
                        .map(|(sum, n)| State::exact(sum, n))
                        .collect()
                }
                _ => unreachable!("an exact sum's column is an integer or a decimal"),
            }
        }
    }
}

/// The leaf cells a grouped view builds its tree from.
enum LeafCells<'a> {
    /// Each cell with its packed key, and the order of the cells that sorts
    /// their keys.
    Packed {
        keyer: LeafKeyer<'a>,
        packed: Vec<u64>,
        cells: Vec<Cell>,
        order: Vec<u32>,
    },
    /// Each cell with its keys, sorted by them.
    Boxed(Vec<(Box<[Key]>, Cell)>),
}

/// One cell for every distinct key over `columns` among the rows `leaves`
/// accepts, with the keys, sorted by [`arrangement`] key by key; or
/// [`Exceeded::Leaves`] once there are more than its limit.
fn leaf_cells<'t>(leaves: &Leaves<'_, 't>) -> Result<LeafCells<'t>, Exceeded> {
    let (columns, table) = (leaves.columns, leaves.table);
    if let Some(keyer) = LeafKeyer::new(table, columns) {
        // One pass finds every cell by its packed key, which sorts as the keys do.
        let (packed, cells) = leaves.packed(&keyer).ok_or(Exceeded::Leaves)?;
        let mut order: Vec<u32> = (0..packed.len() as u32).collect();
        order.sort_unstable_by_key(|&i| packed[i as usize]);
        return Ok(LeafCells::Packed {
            keyer,
            packed,
            cells,
            order,
        });
    }
    // WebAssembly runs on one thread, so one pass over the rows does it.
    #[cfg(target_arch = "wasm32")]
    let maps = {
        let mut cells = LeafMap::default();
        if !leaves.aggregate(table.live_slots(), &mut cells) {
            return Err(Exceeded::Leaves);
        }
        vec![cells]
    };
    #[cfg(not(target_arch = "wasm32"))]
    let maps = {
        let slots = table.num_slots();
        let chunks: Vec<Range<usize>> = (0..slots)
            .step_by(BUILD_CHUNK)
            .map(|start| start..(start + BUILD_CHUNK).min(slots))
            .collect();
        if u32::try_from(slots).is_err() || leaves.few() {
            vec![leaves.merged(chunks).ok_or(Exceeded::Leaves)?]
        } else {
            leaves.partitioned(chunks).ok_or(Exceeded::Leaves)?
        }
    };
    if maps.iter().map(LeafMap::len).sum::<usize>() > leaves.limit {
        return Err(Exceeded::Leaves);
    }
    let mut cells: Vec<(Box<[Key]>, Cell)> = maps.into_iter().flatten().collect();
    let order = |a: &(Box<[Key]>, Cell), b: &(Box<[Key]>, Cell)| {
        a.0.iter().map(arrangement).cmp(b.0.iter().map(arrangement))
    };
    #[cfg(not(target_arch = "wasm32"))]
    {
        use rayon::slice::ParallelSliceMut;
        cells.par_sort_unstable_by(order);
    }
    #[cfg(target_arch = "wasm32")]
    cells.sort_unstable_by(order);
    Ok(LeafCells::Boxed(cells))
}

impl Grouped {
    fn new(
        measures: Vec<CompiledMeasure>,
        group_columns: Vec<usize>,
        split_columns: Vec<usize>,
    ) -> Self {
        Self {
            measures,
            group_columns,
            split_columns,
            nodes: Vec::new(),
            free: Vec::new(),
            split_ids: FxHashMap::default(),
            split_keys: Vec::new(),
            split_rows: Vec::new(),
            expanded: Vec::new(),
            show_all: false,
            visible: None,
            columns: None,
            detail: None,
            lazy_values: RefCell::default(),
            running: RefCell::default(),
            siblings: Siblings::default(),
            child_orders: RefCell::default(),
            opened: FxHashMap::default(),
            scratch_inputs: Vec::new(),
            scratch_keys: Vec::new(),
            scratch_path: Vec::new(),
            orders: Orders::default(),
        }
    }

    /// About how many bytes of the heap the tree holds: its nodes and their
    /// cells, its column-pivot keys, the rows it shows, a detail view's rows by
    /// group, and the values and orders it has worked out.
    fn heap_bytes(&self) -> usize {
        use std::mem::size_of;
        let nodes = self.nodes.capacity() * size_of::<Option<Node>>()
            + self
                .nodes
                .iter()
                .flatten()
                .map(Node::heap_bytes)
                .sum::<usize>()
            + self.free.capacity() * 4;
        let keys: usize = self.split_keys.iter().map(|k| k.len()).sum();
        let splits = 2 * keys * size_of::<Key>()
            + self.split_ids.capacity() * (size_of::<(Box<[Key]>, u32)>() + 1)
            + self.split_keys.capacity() * size_of::<Box<[Key]>>()
            + self.split_rows.capacity() * 8;
        let shown = self.visible.as_ref().map_or(0, |v| {
            v.entries.capacity() * size_of::<Visible>() + v.ends.capacity() * 8
        });
        let detail = self
            .detail
            .as_ref()
            .and_then(|d| d.buckets.as_ref())
            .map_or(0, |buckets| {
                buckets.capacity() * (size_of::<(u32, Bucket)>() + 1)
                    + buckets
                        .values()
                        .map(|b| b.slots.capacity() * 4)
                        .sum::<usize>()
            });
        let entry = size_of::<((u32, u32, usize), MeasureValue)>() + 1;
        let worked = (self.lazy_values.borrow().capacity() + self.running.borrow().capacity())
            * entry
            + self
                .child_orders
                .borrow()
                .values()
                .map(|order| (order.0.capacity() + order.1.capacity()) * 4)
                .sum::<usize>();
        nodes + splits + shown + detail + worked
    }

    fn levels(&self) -> usize {
        self.group_columns.len()
    }

    fn alloc(&mut self, key: Key, depth: u32, parent: u32) -> u32 {
        let leaf = depth as usize == self.levels();
        let node = Node {
            key,
            depth,
            parent,
            children: FxHashMap::default(),
            total: Cell::new(&self.measures, leaf),
            split: Splits::default(),
        };
        match self.free.pop() {
            Some(id) => {
                self.nodes[id as usize] = Some(node);
                id
            }
            None => {
                self.nodes.push(Some(node));
                (self.nodes.len() - 1) as u32
            }
        }
    }

    fn node(&self, id: u32) -> &Node {
        self.nodes[id as usize].as_ref().expect("live node")
    }

    fn node_mut(&mut self, id: u32) -> &mut Node {
        self.nodes[id as usize].as_mut().expect("live node")
    }

    fn invalidate(&mut self) {
        self.reordered();
        self.columns = None;
        self.lazy_values.get_mut().clear();
        if let Some(detail) = &mut self.detail {
            detail.buckets = None;
        }
    }

    /// Forgets what follows the order of each set of siblings, which changed:
    /// the rows that show, their running totals and each node's child order.
    fn reordered(&mut self) {
        self.visible = None;
        self.running.get_mut().clear();
        self.child_orders.get_mut().clear();
    }

    /// Forgets the column-pivot keys no row has any more, once they outnumber
    /// those that some row has, so that loads which bring new keys, such as each
    /// day's date, do not keep every key they ever brought. The keys left are
    /// numbered again in the order they were, and every cell follows them.
    fn compact_splits(&mut self) {
        let live = self.split_rows.iter().filter(|&&rows| rows != 0).count();
        let dead = self.split_rows.len() - live;
        if dead <= live.max(SPLITS_KEPT_DEAD) {
            return;
        }
        let mut renumbered = vec![u32::MAX; self.split_rows.len()];
        let mut next = 0;
        for (number, &rows) in renumbered.iter_mut().zip(&self.split_rows) {
            if rows != 0 {
                *number = next;
                next += 1;
            }
        }
        // A cell of a key no row has holds no rows, and was removed with its
        // last row.
        for node in self.nodes.iter_mut().flatten() {
            node.split.0.retain_mut(|(id, _)| {
                *id = renumbered[*id as usize];
                *id != u32::MAX
            });
        }
        let keys = std::mem::take(&mut self.split_keys);
        let rows = std::mem::take(&mut self.split_rows);
        self.split_ids.clear();
        for (keys, rows) in keys.into_iter().zip(rows).filter(|(_, rows)| *rows != 0) {
            self.split_ids
                .insert(keys.clone(), self.split_keys.len() as u32);
            self.split_keys.push(keys);
            self.split_rows.push(rows);
        }
        self.split_ids.shrink_to_fit();
    }

    /// The id of a column-pivot key, assigned on first sight.
    fn split_id(&mut self, keys: &[Key]) -> u32 {
        if let Some(&id) = self.split_ids.get(keys) {
            return id;
        }
        let id = self.split_keys.len() as u32;
        let boxed: Box<[Key]> = keys.into();
        self.split_ids.insert(boxed.clone(), id);
        self.split_keys.push(boxed);
        self.split_rows.push(0);
        id
    }

    /// The leaf child of `node` with `key`, whose total is `cell`: created with
    /// it, so that no empty cell is made only to be replaced, or if it exists,
    /// given it.
    fn leaf_child(&mut self, node: u32, key: Key, cell: Cell) -> u32 {
        if let Some(&child) = self.node(node).children.get(&key) {
            self.node_mut(child).total = cell;
            return child;
        }
        let depth = self.node(node).depth + 1;
        let leaf = Node {
            key,
            depth,
            parent: node,
            children: FxHashMap::default(),
            total: cell,
            split: Splits::default(),
        };
        let child = match self.free.pop() {
            Some(id) => {
                self.nodes[id as usize] = Some(leaf);
                id
            }
            None => {
                self.nodes.push(Some(leaf));
                (self.nodes.len() - 1) as u32
            }
        };
        self.node_mut(node).children.insert(key, child);
        child
    }

    /// The child of `node` with `key`, created if there is none.
    fn child(&mut self, node: u32, key: Key) -> u32 {
        if let Some(&child) = self.node(node).children.get(&key) {
            return child;
        }
        let depth = self.node(node).depth + 1;
        let child = self.alloc(key, depth, node);
        self.node_mut(node).children.insert(key, child);
        child
    }

    /// Bytes a leaf takes, about: its node and its measures' states.
    fn per_leaf(&self) -> usize {
        64 + self
            .measures
            .iter()
            .map(CompiledMeasure::leaf_bytes)
            .sum::<usize>()
    }

    /// The most leaves and column-pivot keys the view may build.
    fn limits(&self) -> Limits {
        Limits {
            leaves: MAX_GROUP_BYTES / self.per_leaf(),
            splits: if self.split_columns.is_empty() {
                usize::MAX
            } else {
                // The row total takes a key's columns too.
                (MAX_COLUMNS / self.measures.len().max(1)).saturating_sub(1)
            },
        }
    }

    /// The error for more leaves than [`Grouped::limits`] allows.
    fn too_many_groups(&self) -> ConfigError {
        let per_leaf = self.per_leaf();
        let limit = MAX_GROUP_BYTES / per_leaf;
        ConfigError::TooManyGroups {
            groups: limit,
            megabytes: (limit * per_leaf) >> 20,
            limit_megabytes: MAX_GROUP_BYTES >> 20,
        }
    }

    /// The error for more column-pivot keys than [`Grouped::limits`] allows,
    /// counted to one past the limit.
    fn too_many_columns(&self) -> ConfigError {
        let per_key = self.measures.len().max(1);
        let limit = (MAX_COLUMNS / per_key).saturating_sub(1);
        ConfigError::TooManyColumns((limit + 2) * per_key, MAX_COLUMNS)
    }

    /// Whether the rows `passes` accepts hold more column-pivot keys than the
    /// limit, counting them only as far as that.
    fn splits_exceed(&self, table: &Table, passes: &dyn Fn(usize) -> bool) -> bool {
        let limit = self.limits().splits;
        let mut seen: rustc_hash::FxHashSet<Box<[Key]>> = rustc_hash::FxHashSet::default();
        let mut keys = Vec::with_capacity(self.split_columns.len());
        for slot in table.live_slots() {
            if !passes(slot) {
                continue;
            }
            keys.clear();
            keys.extend(
                self.split_columns
                    .iter()
                    .map(|&c| table.column(c).key(slot)),
            );
            if !seen.contains(keys.as_slice()) {
                seen.insert(keys.as_slice().into());
                if seen.len() > limit {
                    return true;
                }
            }
        }
        false
    }

    /// Builds the tree from the rows of `table` that `passes` accepts.
    ///
    /// Rows go into one cell per leaf group and column-pivot key, built in
    /// parallel over hash partitions of those keys so that each cell has one
    /// owner. Each node then merges once into its parent, children first. Every
    /// state merges exactly, so the tree equals the one adding the rows one by
    /// one, in any order, would give. It stops as soon as it holds more leaves
    /// or column-pivot keys than `limits` allows, leaving the tree unfinished.
    /// `rows` is about how many rows pass.
    fn build(
        &mut self,
        table: &Table,
        passes: &(dyn Fn(usize) -> bool + Sync),
        rows: usize,
        limits: Limits,
    ) -> Result<(), Exceeded> {
        self.nodes.clear();
        self.free.clear();
        self.split_ids.clear();
        self.split_ids.shrink_to_fit();
        self.split_keys.clear();
        self.split_keys.shrink_to_fit();
        self.split_rows.clear();
        self.alloc(Key::Null, 0, NO_PARENT);
        let columns = self.leaf_columns();
        let leaves = Leaves {
            measures: &self.measures,
            columns: &columns,
            table,
            passes,
            rows,
            limit: limits.leaves,
        };
        let leaves = leaf_cells(&leaves)?;
        // Sorted by their keys, leaves sharing a path come together, so only the
        // levels that change from one leaf to the next need looking up.
        let mut placing = Placing {
            path: vec![0],
            previous: Vec::with_capacity(self.levels()),
            first: true,
        };
        match leaves {
            LeafCells::Packed {
                keyer,
                packed,
                mut cells,
                order,
            } => {
                let mut keys = Vec::with_capacity(columns.len());
                for i in order {
                    keyer.unpack_into(packed[i as usize], &mut keys);
                    let cell = std::mem::take(&mut cells[i as usize]);
                    self.place_leaf(&keys, cell, &mut placing, limits)?;
                }
            }
            LeafCells::Boxed(cells) => {
                for (keys, cell) in cells {
                    self.place_leaf(&keys, cell, &mut placing, limits)?;
                }
            }
        }
        // A child is always allocated after its parent, so going down the ids
        // reaches every child before its parent.
        let measures = &self.measures;
        let nodes = &mut self.nodes;
        for id in (1..nodes.len()).rev() {
            let (before, from) = nodes.split_at_mut(id);
            let child = from[0].as_ref().expect("live node");
            let parent = before[child.parent as usize].as_mut().expect("live node");
            parent.total.merge(&child.total);
            for (s, cell) in child.split.iter() {
                parent
                    .split
                    .entry(s, || Cell::new(measures, false))
                    .merge(cell);
            }
        }
        Ok(())
    }

    /// Whether building the tree again takes less time than applying `change`,
    /// as it does for most of a first load, whose last rows are most of the
    /// table. A build reads each row once, into flat arrays, where a change adds
    /// each of its rows to a cell at every level: by the harness, a third of the
    /// rows cost as much to apply as all of them to build. That holds only while
    /// every measure adds up in flat arrays and the keys pack into an integer; any
    /// other build is no faster than applying its rows, so the change is applied.
    fn rebuilds_sooner(&self, table: &Table, change: &ChangeSet) -> bool {
        let changed = change.removed.len() + change.added.len();
        changed >= REBUILD_ROWS
            && changed * REBUILD_SHARE >= table.num_rows()
            && self.measures.iter().all(|m| m.flat().is_some())
            && LeafKeyer::new(table, &self.leaf_columns()).is_some()
    }

    /// The columns whose values a leaf cell stands for: the groups', then the
    /// column pivot's.
    fn leaf_columns(&self) -> Vec<usize> {
        let columns = self.group_columns.iter().chain(&self.split_columns);
        columns.copied().collect()
    }

    /// Puts one leaf's cell into the tree: `keys` are its group keys, then its
    /// column-pivot keys. Leaves come sorted by their keys.
    fn place_leaf(
        &mut self,
        keys: &[Key],
        cell: Cell,
        placing: &mut Placing,
        limits: Limits,
    ) -> Result<(), Exceeded> {
        let levels = self.levels();
        let (group, split) = keys.split_at(levels);
        let shared = if placing.first {
            0
        } else {
            placing
                .previous
                .iter()
                .zip(group)
                .take_while(|(a, b)| a == b)
                .count()
        };
        let path = &mut placing.path;
        path.truncate(shared + 1);
        let pivoted = !self.split_columns.is_empty();
        let mut cell = Some(cell);
        for (level, &key) in group.iter().enumerate().skip(path.len() - 1) {
            let parent = *path.last().expect("the root");
            // Without a column pivot, each leaf group has exactly one cell,
            // which becomes its node's total.
            let child = match cell.take_if(|_| !pivoted && level + 1 == levels) {
                Some(leaf) => self.leaf_child(parent, key, leaf),
                None => self.child(parent, key),
            };
            path.push(child);
        }
        let node = *path.last().expect("the root");
        if let Some(cell) = cell {
            if pivoted {
                let s = self.split_id(split);
                if self.split_keys.len() > limits.splits {
                    return Err(Exceeded::Splits);
                }
                self.split_rows[s as usize] += cell.rows;
                let leaf = self.node_mut(node);
                leaf.total.merge(&cell);
                leaf.split.put(s, cell);
            } else {
                // A view with no levels: the root is its one leaf.
                self.node_mut(node).total = cell;
            }
        }
        placing.previous.clear();
        placing.previous.extend_from_slice(group);
        placing.first = false;
        Ok(())
    }

    fn apply_row(&mut self, source: Source<'_>, row: usize, sign: i64) {
        let mut inputs = std::mem::take(&mut self.scratch_inputs);
        fill_inputs(&self.measures, source, row, &mut inputs);
        let split = if self.split_columns.is_empty() {
            None
        } else {
            let mut keys = std::mem::take(&mut self.scratch_keys);
            keys.clear();
            keys.extend(self.split_columns.iter().map(|&c| source.key(c, row)));
            let id = self.split_id(&keys);
            self.scratch_keys = keys;
            self.split_rows[id as usize] += sign;
            Some(id)
        };
        let levels = self.levels();
        let mut path = std::mem::take(&mut self.scratch_path);
        path.clear();
        let mut node = 0u32;
        path.push(node);
        for level in 0..levels {
            node = self.child(node, source.key(self.group_columns[level], row));
            path.push(node);
        }
        for &id in &path {
            let leaf = self.node(id).depth as usize == levels;
            let measures = std::mem::take(&mut self.measures);
            let n = self.node_mut(id);
            n.total.apply(&measures, &inputs, sign);
            if let Some(s) = split {
                let cell = n.split.entry(s, || Cell::new(&measures, leaf));
                cell.apply(&measures, &inputs, sign);
                if cell.rows == 0 {
                    n.split.remove(s);
                }
            }
            self.measures = measures;
        }
        if sign < 0 {
            for &id in path.iter().skip(1).rev() {
                if self.node(id).total.rows == 0 {
                    let (parent, key) = (self.node(id).parent, self.node(id).key);
                    self.node_mut(parent).children.remove(&key);
                    self.nodes[id as usize] = None;
                    self.free.push(id);
                }
            }
        }
        self.scratch_path = path;
        self.scratch_inputs = inputs;
    }

    fn path(&self, table: &Table, id: u32) -> Vec<Scalar> {
        let mut keys = Vec::new();
        let mut node = id;
        while self.node(node).parent != NO_PARENT {
            keys.push((self.node(node).depth, self.node(node).key));
            node = self.node(node).parent;
        }
        keys.reverse();
        keys.into_iter()
            .map(|(depth, key)| {
                table
                    .column(self.group_columns[depth as usize - 1])
                    .key_to_scalar(key)
            })
            .collect()
    }

    fn split_scalars(&self, table: &Table, split: u32) -> Vec<Scalar> {
        self.split_keys[split as usize]
            .iter()
            .zip(&self.split_columns)
            .map(|(&k, &c)| table.column(c).key_to_scalar(k))
            .collect()
    }

    fn cell(&self, id: u32, split: u32) -> Option<&Cell> {
        let node = self.node(id);
        if split == ROW_TOTAL {
            Some(&node.total)
        } else {
            node.split.get(split)
        }
    }

    /// Merges the leaf cells under `ids` into one leaf-level cell.
    fn merged_leaves(&self, ids: &[u32], split: u32) -> Cell {
        let mut out = Cell::new(&self.measures, true);
        let mut stack: Vec<u32> = ids.to_vec();
        while let Some(id) = stack.pop() {
            let node = self.node(id);
            if node.depth as usize == self.levels() {
                if let Some(cell) = self.cell(id, split) {
                    out.merge(cell);
                }
            } else {
                stack.extend(node.children.values().copied());
            }
        }
        out
    }

    /// Whether measure `m` would combine values of `cell` in different units.
    fn mixes_units(&self, cell: &Cell, m: usize) -> bool {
        cell.units
            .get(m)
            .is_some_and(|units| units.as_ref().is_some_and(|units| units.len() > 1))
            && !matches!(
                self.measures[m].aggregate,
                Aggregate::Count | Aggregate::CountAll | Aggregate::DistinctCount
            )
    }

    fn measure_value(
        &self,
        table: &Table,
        cell: &Cell,
        lazy: Option<&Cell>,
        m: usize,
    ) -> MeasureValue {
        let measure = &self.measures[m];
        if self.mixes_units(cell, m) {
            return MeasureValue::Mixed;
        }
        let column = measure.column.map(|c| table.column(c));
        let cmp = |a: Key, b: Key| column.expect("lazy measures have a column").cmp_keys(a, b);
        let state = match (&cell.states[m], lazy) {
            (State::Lazy, Some(merged)) => &merged.states[m],
            (state, _) => state,
        };
        finish(measure, state, &cmp)
    }

    fn empty_value(&self, m: usize) -> MeasureValue {
        match self.measures[m].aggregate {
            Aggregate::Count | Aggregate::CountAll | Aggregate::DistinctCount => {
                MeasureValue::Count(0)
            }
            _ => MeasureValue::Null,
        }
    }

    fn raw_value(&self, table: &Table, ids: &[u32], split: u32, m: usize) -> MeasureValue {
        if let [id] = ids {
            let Some(cell) = self.cell(*id, split) else {
                return self.empty_value(m);
            };
            if cell.rows == 0 {
                return self.empty_value(m);
            }
            // A count of every distinct value, which a minimum, maximum, median
            // or distinct count keeps at a leaf, is read whole to find its
            // value, so the value is kept until the view changes, as a node
            // above the leaves keeps the value it merges them for, and a flat
            // view's totals the value found for them.
            let counted = matches!(cell.states[m], State::Values(_));
            if !counted && !matches!(cell.states[m], State::Lazy) {
                return self.measure_value(table, cell, None, m);
            }
            if let Some(value) = self.lazy_values.borrow().get(&(*id, split, m)) {
                return value.clone();
            }
            let value = if counted {
                self.measure_value(table, cell, None, m)
            } else {
                let merged = self.merged_leaves(ids, split);
                self.measure_value(table, cell, Some(&merged), m)
            };
            self.lazy_values
                .borrow_mut()
                .insert((*id, split, m), value.clone());
            return value;
        }
        // An Other row: merge the cells of every member.
        let mut combined: Option<Cell> = None;
        for &id in ids {
            if let Some(c) = self.cell(id, split) {
                match &mut combined {
                    Some(acc) => acc.merge(c),
                    None => combined = Some(c.clone()),
                }
            }
        }
        let Some(cell) = combined else {
            return self.empty_value(m);
        };
        if cell.rows == 0 {
            return self.empty_value(m);
        }
        let lazy = matches!(cell.states[m], State::Lazy).then(|| self.merged_leaves(ids, split));
        self.measure_value(table, &cell, lazy.as_ref(), m)
    }

    fn shown(&self, table: &Table, ids: &[u32], split: u32, m: usize) -> CellValue {
        let measure = &self.measures[m];
        let value = self.raw_value(table, ids, split, m);
        let base = match measure.show_as {
            ShowAs::Value => return to_cell(table, measure, value),
            ShowAs::RunningTotal => {
                let running = self.running_total(table, ids[0], split, m);
                return to_cell(table, measure, running);
            }
            ShowAs::PercentOfGrandTotal => self.raw_value(table, &[0], ROW_TOTAL, m),
            ShowAs::PercentOfColumnTotal => self.raw_value(table, &[0], split, m),
            ShowAs::PercentOfRowTotal => self.raw_value(table, ids, ROW_TOTAL, m),
            ShowAs::PercentOfParent => {
                let parent = self.node(ids[0]).parent;
                if parent == NO_PARENT {
                    value.clone()
                } else {
                    self.raw_value(table, &[parent], split, m)
                }
            }
        };
        match (&value, &base) {
            (MeasureValue::Mixed, _) | (_, MeasureValue::Mixed) => CellValue::Mixed,
            (MeasureValue::Overflow, _) | (_, MeasureValue::Overflow) => CellValue::Overflow,
            (MeasureValue::Null, _) => CellValue::Null,
            _ => match (
                to_f64(&value, measure.scale()),
                to_f64(&base, measure.scale()),
            ) {
                (Some(v), Some(b)) if b != 0.0 && b.is_finite() => CellValue::Float(v / b),
                (Some(_), _) => CellValue::Undefined,
                _ => CellValue::Null,
            },
        }
    }

    /// The running total of measure `m` at `id` in column `split`: the exact sum
    /// of its value and those of the siblings before it, in their order, merged
    /// from their cells, so a run that mixes units shows as mixed. A top-N's
    /// "Other" row ends its siblings' run, and its groups each hold its total.
    /// The grand total runs alone; a group that does not show has none.
    fn running_total(&self, table: &Table, id: u32, split: u32, m: usize) -> MeasureValue {
        let parent = self.node(id).parent;
        if parent == NO_PARENT {
            return self.raw_value(table, &[id], split, m);
        }
        if let Some(value) = self.running.borrow().get(&(id, split, m)) {
            return value.clone();
        }
        let order = self.ordered_children(table, parent);
        let (children, rest) = (&order.0, &order.1);
        let mut run = Cell::new(&self.measures, false);
        let mut values = Vec::with_capacity(children.len() + rest.len());
        let add = |run: &mut Cell, child: u32| {
            if let Some(cell) = self.cell(child, split) {
                run.merge_measure(cell, m);
            }
        };
        for &child in children {
            add(&mut run, child);
            values.push((child, self.run_value(table, &run, m)));
        }
        if !rest.is_empty() {
            for &child in rest {
                add(&mut run, child);
            }
            let other = self.run_value(table, &run, m);
            values.extend(rest.iter().map(|&child| (child, other.clone())));
        }
        let mut running = self.running.borrow_mut();
        running.extend(values.into_iter().map(|(child, v)| ((child, split, m), v)));
        running
            .get(&(id, split, m))
            .cloned()
            .unwrap_or(MeasureValue::Null)
    }

    /// The value of measure `m` of a run of siblings' merged cells.
    fn run_value(&self, table: &Table, run: &Cell, m: usize) -> MeasureValue {
        if run.rows == 0 {
            self.empty_value(m)
        } else {
            self.measure_value(table, run, None, m)
        }
    }

    fn cell_value(&self, table: &Table, id: u32, split: u32, m: usize) -> CellValue {
        self.shown(table, &[id], split, m)
    }

    fn numeric(&self, table: &Table, ids: &[u32], m: usize) -> Option<f64> {
        match self.shown(table, ids, ROW_TOTAL, m) {
            CellValue::Count(c) => Some(c as f64),
            CellValue::Float(f) if !f.is_nan() => Some(f),
            CellValue::Decimal(d) => Some(ratio_to_f64(d, &[pow10(self.measures[m].scale())])),
            CellValue::Value(Scalar::Int64(i)) => Some(i as f64),
            CellValue::Value(Scalar::Float64(f)) => Some(f),
            CellValue::Value(Scalar::Decimal(d)) => {
                Some(ratio_to_f64(d, &[pow10(self.measures[m].scale())]))
            }
            _ => None,
        }
    }

    fn is_expanded(&self, id: u32, config: &ViewConfig) -> bool {
        let node = self.node(id);
        if node.parent == NO_PARENT {
            return true;
        }
        if node.depth as usize == self.levels() && self.detail.is_none() {
            return false;
        }
        if let Some(&opened) = self.opened.get(&id) {
            return opened;
        }
        (node.depth as usize) <= config.expand_depth
    }

    /// The node at `path`, from the outermost level down, if there is one.
    fn node_at(&self, table: &Table, path: &[Scalar]) -> Option<u32> {
        if path.len() > self.levels() {
            return None;
        }
        path.iter()
            .zip(&self.group_columns)
            .try_fold(0, |node, (scalar, &column)| {
                let key = table.column(column).scalar_to_key(scalar)?;
                self.node(node).children.get(&key).copied()
            })
    }

    /// The groups opened or closed by hand, by node; the last setting of a path
    /// holds.
    fn resolve_opened(&mut self, table: &Table) {
        let mut opened = std::mem::take(&mut self.opened);
        opened.clear();
        for (path, expanded) in &self.expanded {
            if let Some(id) = self.node_at(table, path) {
                opened.insert(id, *expanded);
            }
        }
        self.opened = opened;
    }

    /// The children of `id` in their order, worked out once until the view or
    /// its siblings' order changes.
    fn ordered_children(&self, table: &Table, id: u32) -> Arc<SiblingOrder> {
        if let Some(order) = self.child_orders.borrow().get(&id) {
            return Arc::clone(order);
        }
        let order = Arc::new(self.children_in_order(table, id));
        self.child_orders
            .borrow_mut()
            .insert(id, Arc::clone(&order));
        order
    }

    /// The children of `id` that show, in their order, and those a top-N puts in
    /// its "Other" row.
    fn children_in_order(&self, table: &Table, id: u32) -> SiblingOrder {
        let config = &self.siblings;
        let node = self.node(id);
        let level = node.depth as usize;
        let column = self.group_columns[level];
        let mut children: Vec<u32> = node.children.values().copied().collect();
        let mut keyed: Vec<(u32, Option<f64>)> = children.iter().map(|&c| (c, None)).collect();
        if let GroupOrder::Measure(m) = config.sort.by {
            for entry in &mut keyed {
                entry.1 = self.numeric(table, &[entry.0], m);
            }
        }
        let by_key = |a: u32, b: u32| {
            self.orders
                .cmp(table, column, self.node(a).key, self.node(b).key)
        };
        keyed.sort_by(|a, b| {
            let primary = match config.sort.by {
                GroupOrder::Key => {
                    let o = by_key(a.0, b.0);
                    match (self.node(a.0).key, self.node(b.0).key) {
                        (Key::Null, _) | (_, Key::Null) => o,
                        _ if config.sort.descending => o.reverse(),
                        _ => o,
                    }
                }
                GroupOrder::Measure(_) => match (a.1, b.1) {
                    (None, None) => Ordering::Equal,
                    (None, _) => Ordering::Greater,
                    (_, None) => Ordering::Less,
                    (Some(x), Some(y)) if config.sort.descending => y.total_cmp(&x),
                    (Some(x), Some(y)) => x.total_cmp(&y),
                },
            };
            primary.then_with(|| by_key(a.0, b.0))
        });
        children = keyed.into_iter().map(|(c, _)| c).collect();
        children.retain(|&c| {
            config.having.iter().all(|h| {
                self.numeric(table, &[c], h.measure)
                    .is_some_and(|v| match h.op {
                        Comparison::Gt => v > h.value,
                        Comparison::Ge => v >= h.value,
                        Comparison::Lt => v < h.value,
                        Comparison::Le => v <= h.value,
                        Comparison::Eq => v == h.value,
                        Comparison::Ne => v != h.value,
                    })
            })
        });
        let mut rest = Vec::new();
        if let Some(top) = config.top_n
            && children.len() > top.n
        {
            let mut ranked: Vec<(u32, Option<f64>)> = children
                .iter()
                .map(|&c| (c, self.numeric(table, &[c], top.measure)))
                .collect();
            ranked.sort_by(|a, b| match (a.1, b.1) {
                (None, None) => by_key(a.0, b.0),
                (None, _) => Ordering::Greater,
                (_, None) => Ordering::Less,
                (Some(x), Some(y)) => {
                    let o = if top.largest {
                        y.total_cmp(&x)
                    } else {
                        x.total_cmp(&y)
                    };
                    o.then_with(|| by_key(a.0, b.0))
                }
            });
            let keep: rustc_hash::FxHashSet<u32> = ranked.iter().take(top.n).map(|e| e.0).collect();
            rest = children
                .iter()
                .copied()
                .filter(|c| !keep.contains(c))
                .collect();
            children.retain(|c| keep.contains(c));
            if !top.other {
                rest.clear();
            }
        }
        (children, rest)
    }

    fn visible(&mut self, table: &Table, config: &ViewConfig) -> &Shown {
        if self.visible.is_none() {
            self.resolve_opened(table);
            // A pivot shows its grand total first; a detail view's is its footer.
            let mut out = Shown::default();
            if self.detail.is_none() {
                out.push(Visible::Node(0));
            }
            // Depth-first, children in display order.
            fn walk(g: &Grouped, table: &Table, config: &ViewConfig, id: u32, out: &mut Shown) {
                let shown = g.show_all || g.is_expanded(id, config);
                if g.node(id).depth as usize == g.levels() {
                    if g.detail.is_some() && shown {
                        out.push(Visible::Rows {
                            leaf: id,
                            count: usize::try_from(g.node(id).total.rows).unwrap_or(0),
                        });
                    }
                    return;
                }
                if !shown {
                    return;
                }
                let order = g.ordered_children(table, id);
                for &c in &order.0 {
                    out.push(Visible::Node(c));
                    walk(g, table, config, c, out);
                }
                if !order.1.is_empty() {
                    out.push(Visible::Other {
                        parent: id,
                        members: order.1.clone(),
                    });
                }
            }
            walk(self, table, config, 0, &mut out);
            self.visible = Some(out);
        }
        self.visible.as_ref().expect("computed")
    }

    fn data_columns(&mut self, table: &Table) -> &[(u32, usize)] {
        if self.columns.is_none() {
            let mut splits: Vec<u32> = (0..self.split_keys.len() as u32)
                .filter(|&s| self.split_rows[s as usize] > 0)
                .collect();
            splits.sort_by(|&a, &b| {
                for (i, &c) in self.split_columns.iter().enumerate() {
                    let o = self.orders.cmp(
                        table,
                        c,
                        self.split_keys[a as usize][i],
                        self.split_keys[b as usize][i],
                    );
                    if o != Ordering::Equal {
                        return o;
                    }
                }
                Ordering::Equal
            });
            let m = self.measures.len();
            // Changes after the view opened can add column keys; keep within the
            // limit until the view is built again, which then refuses them
            // (see `View::over_limits`).
            splits.truncate((MAX_COLUMNS / m.max(1)).saturating_sub(1));
            let mut columns: Vec<(u32, usize)> = splits
                .iter()
                .flat_map(|&s| (0..m).map(move |i| (s, i)))
                .collect();
            columns.extend((0..m).map(|i| (ROW_TOTAL, i)));
            self.columns = Some(columns);
        }
        self.columns.as_deref().expect("computed")
    }

    fn window(
        &mut self,
        table: &Table,
        config: &ViewConfig,
        formatters: &Formatters,
        rows: Range<usize>,
        columns: Range<usize>,
    ) -> (RecordBatch, usize, usize) {
        let total_rows = self.visible(table, config).len();
        let shown: Vec<Row> = self.visible(table, config).rows(rows);
        let total_columns = self.data_columns(table).len();
        let cols = within(&columns, total_columns);
        let data_columns: Vec<(u32, usize)> = self.data_columns(table)[cols].to_vec();
        let levels = self.levels();

        let mut out = FrameBuilder::default();
        let ids_of = |v: &Row| -> Vec<u32> {
            match v {
                Row::Node(id) | Row::Detail { leaf: id, .. } => vec![*id],
                Row::Other { members, .. } => members.clone(),
            }
        };
        let depth_of = |v: &Row| match v {
            Row::Node(id) => self.node(*id).depth as i32,
            Row::Other { parent, .. } | Row::Detail { leaf: parent, .. } => {
                self.node(*parent).depth as i32 + 1
            }
        };
        out.push(
            role_field("__depth", DataType::Int32, false, role::DEPTH, &[]),
            Arc::new(Int32Array::from_iter_values(shown.iter().map(depth_of))),
        );
        out.push(
            role_field("__kind", DataType::Utf8, false, role::KIND, &[]),
            Arc::new(StringArray::from_iter_values(shown.iter().map(
                |v| match v {
                    Row::Other { .. } => kind::OTHER,
                    Row::Node(0) => kind::TOTAL,
                    Row::Node(id) if self.node(*id).depth as usize == levels => kind::LEAF,
                    Row::Node(_) => kind::GROUP,
                    Row::Detail { .. } => kind::ROW,
                },
            ))),
        );
        out.push(
            role_field("__expanded", DataType::Boolean, true, role::EXPANDED, &[]),
            Arc::new(
                shown
                    .iter()
                    .map(|v| match v {
                        Row::Node(id) if *id != 0 && (self.node(*id).depth as usize) < levels => {
                            Some(self.is_expanded(*id, config))
                        }
                        _ => None,
                    })
                    .collect::<BooleanArray>(),
            ),
        );
        out.push(
            role_field("__label", DataType::Utf8, false, role::LABEL, &[]),
            Arc::new(StringArray::from_iter_values(shown.iter().map(
                |v| match v {
                    Row::Other { .. } => "Other".to_owned(),
                    Row::Detail { .. } => String::new(),
                    Row::Node(0) => "Total".to_owned(),
                    Row::Node(id) => {
                        let node = self.node(*id);
                        let c = self.group_columns[node.depth as usize - 1];
                        display_label(
                            table,
                            formatters,
                            c,
                            &table.column(c).key_to_scalar(node.key),
                        )
                    }
                },
            ))),
        );
        for (level, &c) in self.group_columns.iter().enumerate() {
            let column = table.column(c);
            let keys: Vec<Key> = shown
                .iter()
                .map(|v| {
                    let id = match v {
                        Row::Node(id) | Row::Detail { leaf: id, .. } => *id,
                        Row::Other { parent, .. } => *parent,
                    };
                    let mut node = id;
                    while node != NO_PARENT && self.node(node).depth as usize > level + 1 {
                        node = self.node(node).parent;
                    }
                    if node != NO_PARENT && self.node(node).depth as usize == level + 1 {
                        self.node(node).key
                    } else {
                        Key::Null
                    }
                })
                .collect();
            out.push(
                role_field(
                    table.schema().field(c).name(),
                    column.column_type().to_arrow(),
                    true,
                    role::GROUP,
                    &[(meta::LEVEL, level.to_string())],
                ),
                keys_to_arrow(column, &keys),
            );
        }
        for (index, &(split, m)) in data_columns.iter().enumerate() {
            let measure = self.measures[m].clone();
            let values: Vec<CellValue> = shown
                .iter()
                .map(|v| self.shown(table, &ids_of(v), split, m))
                .collect();
            let label = config.measures[m].label();
            let header = config.measures[m]
                .title
                .clone()
                .unwrap_or_else(|| label.clone());
            let (name, title, split_json) = match split {
                ROW_TOTAL if self.split_columns.is_empty() => (label, header, None),
                ROW_TOTAL => (
                    format!("Total | {label}"),
                    format!("Total | {header}"),
                    None,
                ),
                s => {
                    let scalars = self.split_scalars(table, s);
                    let mut name = String::new();
                    let mut title = String::new();
                    let json: Vec<String> = self
                        .split_columns
                        .iter()
                        .zip(&scalars)
                        .map(|(&c, v)| format::scalar_json(table.column(c).column_type(), v))
                        .collect();
                    for (&c, value) in self.split_columns.iter().zip(&scalars) {
                        let ty = table.column(c).column_type();
                        match value {
                            Scalar::Null => name.push_str("null"),
                            v => name.push_str(&quoted(&format::canonical(ty, v))),
                        }
                        name.push_str(" | ");
                        title.push_str(&display_label(table, formatters, c, value));
                        title.push_str(" | ");
                    }
                    name.push_str(&label);
                    title.push_str(&header);
                    (name, title, Some(format!("[{}]", json.join(","))))
                }
            };
            let (array, data_type) = values_to_arrow(table, &measure, &values);
            let flags = values.iter().map(value_flag).collect();
            out.data_column(
                index,
                &Field::new(name, data_type, true),
                title,
                array,
                Some(flags),
                &formatters.measures[m],
                Some(m),
                split_json,
            );
        }
        (out.finish(), total_rows, total_columns)
    }
}

impl Grouped {
    /// Gathers a detail view's rows by innermost group, if they are not gathered.
    fn gather(&mut self, table: &Table, filters: &[CompiledFilter]) {
        let Some(detail) = &self.detail else {
            return;
        };
        if detail.buckets.is_some() {
            return;
        }
        let mut buckets: FxHashMap<u32, Bucket> = FxHashMap::default();
        let mask = mask(table, filters);
        for slot in table.live_slots() {
            if mask.as_ref().is_some_and(|m| !m.get(slot)) {
                continue;
            }
            let mut node = 0;
            for &c in &self.group_columns {
                node = self.node(node).children[&table.column(c).key(slot)];
            }
            buckets
                .entry(node)
                .or_insert_with(|| Bucket {
                    slots: Vec::new(),
                    sorted: false,
                })
                .slots
                .push(u32::try_from(slot).expect("fewer than 2^32 slots"));
        }
        if let Some(detail) = &mut self.detail {
            detail.buckets = Some(buckets);
        }
    }

    /// The slots of a detail view's rows, sorting each group the first time its
    /// rows show; `None` for group rows.
    fn detail_slots(&mut self, table: &Table, shown: &[Row]) -> Vec<Option<usize>> {
        let Some(detail) = &mut self.detail else {
            return vec![None; shown.len()];
        };
        let Some(buckets) = &mut detail.buckets else {
            return vec![None; shown.len()];
        };
        let by = (detail.sort.as_slice(), &self.orders);
        shown
            .iter()
            .map(|row| {
                let Row::Detail { leaf, index } = row else {
                    return None;
                };
                let bucket = buckets.get_mut(leaf)?;
                if !bucket.sorted {
                    bucket.slots.sort_unstable_by(|&a, &b| {
                        compare_slots(table, by, a as usize, b as usize)
                    });
                    bucket.sorted = true;
                }
                bucket.slots.get(*index).map(|&s| s as usize)
            })
            .collect()
    }

    /// The window of a detail view: group rows with their counts, and under each
    /// innermost group its rows, with the detail columns.
    fn detail_window(
        &mut self,
        table: &Table,
        config: &ViewConfig,
        formatters: &Formatters,
        filters: &[CompiledFilter],
        rows: Range<usize>,
        columns: Range<usize>,
    ) -> (RecordBatch, usize, usize) {
        let total_rows = self.visible(table, config).len();
        let shown = self.visible(table, config).rows(rows);
        if shown.iter().any(|r| matches!(r, Row::Detail { .. })) {
            self.gather(table, filters);
        }
        let slots = self.detail_slots(table, &shown);
        let detail_columns = self.detail.as_ref().map_or(&[][..], |d| &d.columns[..]);
        let total_columns = detail_columns.len();
        let cols = within(&columns, total_columns);
        let levels = self.levels();
        let node_of = |row: &Row| match row {
            Row::Node(id) | Row::Detail { leaf: id, .. } => *id,
            Row::Other { parent, .. } => *parent,
        };
        let mut out = FrameBuilder::default();
        out.push(
            role_field("__depth", DataType::Int32, false, role::DEPTH, &[]),
            Arc::new(Int32Array::from_iter_values(shown.iter().map(
                |r| match r {
                    Row::Detail { .. } => levels as i32 + 1,
                    r => self.node(node_of(r)).depth as i32,
                },
            ))),
        );
        out.push(
            role_field("__kind", DataType::Utf8, false, role::KIND, &[]),
            Arc::new(StringArray::from_iter_values(shown.iter().map(
                |r| match r {
                    Row::Detail { .. } => kind::ROW,
                    _ => kind::GROUP,
                },
            ))),
        );
        out.push(
            role_field("__expanded", DataType::Boolean, true, role::EXPANDED, &[]),
            Arc::new(
                shown
                    .iter()
                    .map(|r| match r {
                        Row::Node(id) => Some(self.is_expanded(*id, config)),
                        _ => None,
                    })
                    .collect::<BooleanArray>(),
            ),
        );
        out.push(
            role_field("__label", DataType::Utf8, false, role::LABEL, &[]),
            Arc::new(StringArray::from_iter_values(shown.iter().map(
                |r| match r {
                    Row::Node(id) => {
                        let node = self.node(*id);
                        let c = self.group_columns[node.depth as usize - 1];
                        display_label(
                            table,
                            formatters,
                            c,
                            &table.column(c).key_to_scalar(node.key),
                        )
                    }
                    _ => String::new(),
                },
            ))),
        );
        for (level, &c) in self.group_columns.iter().enumerate() {
            let column = table.column(c);
            let keys: Vec<Key> = shown
                .iter()
                .map(|r| {
                    let mut node = node_of(r);
                    while self.node(node).depth as usize > level + 1 {
                        node = self.node(node).parent;
                    }
                    if self.node(node).depth as usize == level + 1 {
                        self.node(node).key
                    } else {
                        Key::Null
                    }
                })
                .collect();
            out.push(
                role_field(
                    table.schema().field(c).name(),
                    column.column_type().to_arrow(),
                    true,
                    role::GROUP,
                    &[(meta::LEVEL, level.to_string())],
                ),
                keys_to_arrow(column, &keys),
            );
        }
        out.push(
            role_field("__seq", DataType::Int64, true, role::SEQ, &[]),
            Arc::new(
                slots
                    .iter()
                    .map(|s| s.map(|s| table.seq(s) as i64))
                    .collect::<Int64Array>(),
            ),
        );
        out.push(
            role_field("__rows", DataType::Int64, true, role::ROWS, &[]),
            Arc::new(
                shown
                    .iter()
                    .map(|r| match r {
                        Row::Node(id) => Some(self.node(*id).total.rows),
                        _ => None,
                    })
                    .collect::<Int64Array>(),
            ),
        );
        let groups: Vec<bool> = shown.iter().map(|r| matches!(r, Row::Node(_))).collect();
        for (index, &c) in detail_columns[cols].iter().enumerate() {
            let field = table.schema().field(c);
            // Group rows hold no values of their own, so every column may be null.
            let nullable = Field::new(field.name(), field.data_type().clone(), true)
                .with_metadata(field.metadata().clone());
            let values = table.column(c).to_arrow_or_null(&slots);
            let title = column_title(config, field.name());
            let Some(m) = total_of(config, field.name()) else {
                out.data_column(
                    index,
                    &nullable,
                    title,
                    values,
                    None,
                    &formatters.columns[c],
                    None,
                    None,
                );
                continue;
            };
            let totals: Vec<CellValue> = shown
                .iter()
                .map(|r| match r {
                    Row::Node(id) => self.shown(table, &[*id], ROW_TOTAL, m),
                    _ => CellValue::Null,
                })
                .collect();
            let (total_values, _) = values_to_arrow(table, &self.measures[m], &totals);
            out.detail_column(
                index,
                &nullable,
                title,
                values,
                &formatters.columns[c],
                &GroupTotals {
                    values: total_values,
                    flags: totals.iter().map(value_flag).collect(),
                    formatter: &formatters.totals[m],
                    groups: &groups,
                },
            );
        }
        (out.finish(), total_rows, total_columns)
    }
}

/// The cell flag a computed value carries.
fn value_flag(value: &CellValue) -> u8 {
    match value {
        CellValue::Overflow => flag::OVERFLOW,
        CellValue::Mixed => flag::MIXED,
        CellValue::Undefined => flag::UNDEFINED,
        CellValue::Float(f) if f.is_nan() => flag::UNDEFINED,
        _ => flag::OK,
    }
}

/// The position of the total of column `name` among a view's totals.
fn total_of(config: &ViewConfig, name: &str) -> Option<usize> {
    config
        .totals
        .iter()
        .position(|m| m.column.as_deref() == Some(name))
}

/// The header text of a flat or detail view's data column: its title, else its
/// name made readable.
fn column_title(config: &ViewConfig, name: &str) -> String {
    config
        .titles
        .get(name)
        .cloned()
        .unwrap_or_else(|| crate::titles::readable(name))
}

/// A group value as a row label or column-pivot header: `(blank)` for null, and
/// otherwise the value in its column's format.
fn display_label(table: &Table, formatters: &Formatters, column: usize, value: &Scalar) -> String {
    match value {
        Scalar::Null => "(blank)".to_owned(),
        v => formatters.columns[column].scalar(table.column(column).column_type(), v),
    }
}

/// Quotes text as a JSON string does, so that column-pivot names built from values
/// never collide with each other or with the fixed `Total` names.
fn quoted(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 2);
    out.push('"');
    for c in text.chars() {
        match c {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn to_cell(table: &Table, measure: &CompiledMeasure, value: MeasureValue) -> CellValue {
    match value {
        MeasureValue::Null => CellValue::Null,
        MeasureValue::Count(c) => CellValue::Count(c),
        MeasureValue::Float(f) if f.is_nan() => CellValue::Undefined,
        MeasureValue::Float(f) => CellValue::Float(f),
        MeasureValue::Decimal(d) => CellValue::Decimal(d),
        MeasureValue::Key(k) => CellValue::Value(
            table
                .column(measure.column.expect("key results have a column"))
                .key_to_scalar(k.0),
        ),
        MeasureValue::Overflow => CellValue::Overflow,
        MeasureValue::Mixed => CellValue::Mixed,
    }
}

fn keys_to_arrow(column: &Column, keys: &[Key]) -> ArrayRef {
    let scalars: Vec<Scalar> = keys.iter().map(|&k| column.key_to_scalar(k)).collect();
    scalars_to_arrow(column.column_type(), &scalars)
}

fn scalars_to_arrow(ty: &ColumnType, scalars: &[Scalar]) -> ArrayRef {
    match ty {
        ColumnType::Boolean => Arc::new(
            scalars
                .iter()
                .map(|s| {
                    if let Scalar::Boolean(b) = s {
                        Some(*b)
                    } else {
                        None
                    }
                })
                .collect::<BooleanArray>(),
        ),
        ColumnType::Int64 => Arc::new(
            scalars
                .iter()
                .map(|s| {
                    if let Scalar::Int64(i) = s {
                        Some(*i)
                    } else {
                        None
                    }
                })
                .collect::<Int64Array>(),
        ),
        ColumnType::Float64 => Arc::new(
            scalars
                .iter()
                .map(|s| {
                    if let Scalar::Float64(f) = s {
                        Some(*f)
                    } else {
                        None
                    }
                })
                .collect::<Float64Array>(),
        ),
        ColumnType::Decimal { precision, scale } => Arc::new(
            scalars
                .iter()
                .map(|s| {
                    if let Scalar::Decimal(d) = s {
                        Some(*d)
                    } else {
                        None
                    }
                })
                .collect::<Decimal128Array>()
                .with_precision_and_scale(*precision, *scale)
                .expect("valid decimal"),
        ),
        ColumnType::Utf8 => Arc::new(
            scalars
                .iter()
                .map(|s| {
                    if let Scalar::Utf8(t) = s {
                        Some(t.as_str())
                    } else {
                        None
                    }
                })
                .collect::<StringArray>(),
        ),
        ColumnType::Date32 => Arc::new(
            scalars
                .iter()
                .map(|s| {
                    if let Scalar::Date32(d) = s {
                        Some(*d)
                    } else {
                        None
                    }
                })
                .collect::<Date32Array>(),
        ),
        ColumnType::Timestamp { timezone } => Arc::new(
            scalars
                .iter()
                .map(|s| {
                    if let Scalar::Timestamp(t) = s {
                        Some(*t)
                    } else {
                        None
                    }
                })
                .collect::<TimestampMicrosecondArray>()
                .with_timezone_opt(timezone.clone()),
        ),
    }
}

/// Converts measure values to an Arrow array of the measure's output type.
fn values_to_arrow(
    table: &Table,
    measure: &CompiledMeasure,
    values: &[CellValue],
) -> (ArrayRef, DataType) {
    let percent = measure.show_as.is_share();
    let floats = |values: &[CellValue]| -> ArrayRef {
        Arc::new(
            values
                .iter()
                .map(|v| match v {
                    CellValue::Float(f) if !f.is_nan() => Some(*f),
                    _ => None,
                })
                .collect::<Float64Array>(),
        )
    };
    if percent {
        return (floats(values), DataType::Float64);
    }
    match &measure.aggregate {
        Aggregate::Count | Aggregate::CountAll | Aggregate::DistinctCount => (
            Arc::new(
                values
                    .iter()
                    .map(|v| {
                        if let CellValue::Count(c) = v {
                            Some(*c)
                        } else {
                            None
                        }
                    })
                    .collect::<Int64Array>(),
            ),
            DataType::Int64,
        ),
        Aggregate::Sum if !matches!(measure.column_type, Some(ColumnType::Float64)) => {
            let scale = measure.scale();
            let array = values
                .iter()
                .map(|v| {
                    if let CellValue::Decimal(d) = v {
                        Some(*d)
                    } else {
                        None
                    }
                })
                .collect::<Decimal128Array>()
                .with_precision_and_scale(38, scale)
                .expect("valid decimal");
            (Arc::new(array), DataType::Decimal128(38, scale))
        }
        Aggregate::Min | Aggregate::Max | Aggregate::First | Aggregate::Last => {
            let ty = measure.column_type.clone().expect("source column");
            let scalars: Vec<Scalar> = values
                .iter()
                .map(|v| {
                    if let CellValue::Value(s) = v {
                        s.clone()
                    } else {
                        Scalar::Null
                    }
                })
                .collect();
            let _ = table;
            (scalars_to_arrow(&ty, &scalars), ty.to_arrow())
        }
        _ => (floats(values), DataType::Float64),
    }
}

#[cfg(test)]
mod tests {
    use arrow_array::{ArrayRef, Float64Array, Int64Array, RecordBatch, StringArray};
    use arrow_schema::{DataType, Field, Schema};

    use super::*;
    use crate::table::TableOptions;

    /// Ten positions keyed by id, each on the day `load` names, with a price.
    fn day(load: usize) -> RecordBatch {
        let schema = Arc::new(Schema::new(vec![
            Field::new("id", DataType::Int64, false),
            Field::new("day", DataType::Utf8, false),
            Field::new("price", DataType::Float64, true),
        ]));
        RecordBatch::try_new(
            schema,
            vec![
                Arc::new(Int64Array::from_iter_values(0..10)) as ArrayRef,
                Arc::new(StringArray::from_iter_values(
                    (0..10).map(|i| format!("D{}", load + i % 2)),
                )),
                Arc::new(Float64Array::from_iter_values((0..10).map(f64::from))),
            ],
        )
        .unwrap()
    }

    /// The least and greatest key as every row's key, matched on its type, finds
    /// them: what [`extremes`] reads from each type's slice instead.
    fn extremes_by_key(column: &Column, slots: &[u32]) -> [Option<Key>; 2] {
        let mut least: Option<Key> = None;
        let mut greatest: Option<Key> = None;
        for &slot in slots {
            let key = column.key(slot as usize);
            if key == Key::Null {
                continue;
            }
            if least.is_none_or(|l| column.cmp_keys(key, l) == Ordering::Less) {
                least = Some(key);
            }
            if greatest.is_none_or(|g| column.cmp_keys(key, g) == Ordering::Greater) {
                greatest = Some(key);
            }
        }
        [least, greatest]
    }

    #[test]
    fn extremes_read_from_each_types_values_equal_those_found_by_key() {
        use arrow_array::{BooleanArray, Date32Array, Decimal128Array, TimestampMicrosecondArray};
        let n = 500_usize;
        let at = |i: usize| (i * 7_919 + 13) % 1_009;
        let null = |i: usize| at(i) % 5 == 0;
        let wide = i128::from(i64::MAX) * 4;
        let columns: Vec<(&str, ArrayRef)> = vec![
            (
                "bool",
                Arc::new(BooleanArray::from_iter(
                    (0..n).map(|i| (!null(i)).then_some(at(i) % 2 == 0)),
                )),
            ),
            (
                "int",
                Arc::new(Int64Array::from_iter(
                    (0..n).map(|i| (!null(i)).then_some(at(i) as i64 - 500)),
                )),
            ),
            (
                "float",
                Arc::new(Float64Array::from_iter((0..n).map(|i| {
                    (!null(i)).then_some(match at(i) % 4 {
                        0 => -0.0,
                        1 => 0.0,
                        _ => (at(i) as f64 - 500.0) / 3.0,
                    })
                }))),
            ),
            (
                "narrow",
                Arc::new(
                    Decimal128Array::from_iter(
                        (0..n).map(|i| (!null(i)).then_some(at(i) as i128 - 300)),
                    )
                    .with_precision_and_scale(18, 2)
                    .unwrap(),
                ),
            ),
            (
                "wide",
                Arc::new(
                    Decimal128Array::from_iter(
                        (0..n).map(|i| (!null(i)).then_some(wide - at(i) as i128 * wide / 500)),
                    )
                    .with_precision_and_scale(38, 2)
                    .unwrap(),
                ),
            ),
            (
                "text",
                Arc::new(StringArray::from_iter((0..n).map(|i| {
                    (!null(i)).then(|| ["b", "A", "a", "é", "", "Z"][at(i) % 6].to_owned())
                }))),
            ),
            (
                "date",
                Arc::new(Date32Array::from_iter(
                    (0..n).map(|i| (!null(i)).then_some(at(i) as i32 - 400)),
                )),
            ),
            (
                "time",
                Arc::new(TimestampMicrosecondArray::from_iter(
                    (0..n).map(|i| (!null(i)).then_some(at(i) as i64 * 1_000_003)),
                )),
            ),
        ];
        let schema = Arc::new(Schema::new(
            columns
                .iter()
                .map(|(name, a)| Field::new(*name, a.data_type().clone(), true))
                .collect::<Vec<_>>(),
        ));
        let batch =
            RecordBatch::try_new(schema, columns.into_iter().map(|(_, a)| a).collect()).unwrap();
        let mut table = Table::new(&batch.schema(), TableOptions::default()).unwrap();
        table.load(&[batch]).unwrap();
        let every: Vec<u32> = (0..n as u32).collect();
        let some: Vec<u32> = every.iter().copied().filter(|s| s % 3 == 1).collect();
        let nulls: Vec<u32> = every
            .iter()
            .copied()
            .filter(|&s| null(s as usize))
            .collect();
        for c in 0..table.schema().fields().len() {
            let column = table.column(c);
            for slots in [&every[..], &some[..], &nulls[..], &[]] {
                let found = extremes(column, slots);
                assert_eq!(found, extremes_by_key(column, slots), "column {c}");
                if slots.len() > nulls.len() {
                    assert!(found[0].is_some(), "column {c}");
                }
            }
        }
    }

    #[test]
    fn a_tables_bytes_count_the_orders_and_filters_it_keeps_for_views() {
        let mut table = Table::new(&day(0).schema(), TableOptions::default()).unwrap();
        table.load(&[day(0)]).unwrap();
        let bare = table.heap_bytes();
        let config = ViewConfig {
            sort: vec![Sort {
                column: "price".into(),
                descending: true,
            }],
            filters: vec![Filter::new(
                "price",
                crate::FilterOp::Gt(Scalar::Float64(2.0)),
            )],
            ..ViewConfig::default()
        };
        View::new(&table, config).unwrap();
        // Ten slots sorted, of four bytes each, and a word of the filter's bits.
        assert!(
            table.heap_bytes() >= bare + 10 * 4 + 8,
            "{}",
            table.heap_bytes()
        );
        // A load forgets them.
        table.load(&[day(1)]).unwrap();
        assert_eq!(table.heap_bytes(), bare);
    }

    #[test]
    fn column_keys_no_row_has_are_forgotten_as_loads_bring_new_ones() {
        let mut table = Table::new(
            &day(0).schema(),
            TableOptions {
                primary_key: Some("id".into()),
                ..TableOptions::default()
            },
        )
        .unwrap();
        table.load(&[day(0)]).unwrap();
        let config = ViewConfig {
            split_by: vec!["day".into()],
            measures: vec![Measure::new(Aggregate::Sum, "price")],
            ..ViewConfig::default()
        };
        let mut view = View::new(&table, config.clone()).unwrap();
        for load in 1..400 {
            let (_, change) = table.load(&[day(load)]).unwrap();
            view.apply(&table, &change);
            let Kind::Grouped(g) = &view.kind else {
                unreachable!()
            };
            assert!(
                g.split_keys.len() <= 2 + 2 * SPLITS_KEPT_DEAD,
                "load {load}"
            );
            assert_eq!(g.split_ids.len(), g.split_keys.len());
            if load % 97 == 0 {
                let mut fresh = View::new(&table, config.clone()).unwrap();
                // Cells come in the order of their keys' ids, which differ.
                let sorted = |v: &mut View| {
                    let mut cells = v.cells(&table);
                    cells.sort_by_key(|c| format!("{:?}", (&c.path, &c.split)));
                    cells
                };
                assert_eq!(sorted(&mut view), sorted(&mut fresh), "load {load}");
                let columns = view.num_columns(&table);
                assert_eq!(columns, fresh.num_columns(&table));
                let frame = |v: &mut View| v.window(&table, 0..1, 0..columns).batch;
                assert_eq!(frame(&mut view), frame(&mut fresh), "load {load}");
            }
        }
    }
}
