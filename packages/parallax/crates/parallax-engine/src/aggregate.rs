//! Measures and the state that accumulates them.
//!
//! Every state is exact and supports removal, so a view updated by changes holds the
//! same state as a view built from scratch. Sums, counts, means, variances and
//! weighted means are kept at every node of a pivot. Minimum, maximum, median,
//! percentiles, distinct counts, first and last are kept at the leaves only and merged
//! upward when a value is needed.

use std::collections::BTreeMap;

use arrow_buffer::i256;
use rustc_hash::FxHashMap;
use serde::{Deserialize, Serialize};

use crate::bignum::{BigUint, big_ratio_to_f64, ratio_to_f64};
use crate::exact::ExactSum;
use crate::format::Format;
use crate::types::{ColumnType, Key};

/// How a measure combines the values of a group.
#[derive(Clone, Debug, PartialEq)]
pub enum Aggregate {
    /// Rows with a non-null value.
    Count,
    /// All rows, whatever the column holds.
    CountAll,
    /// The exact sum.
    Sum,
    /// The exact sum divided by the count, rounded once.
    Mean,
    /// The sum of value × weight divided by the sum of weights.
    WeightedMean,
    /// The smallest value.
    Min,
    /// The largest value.
    Max,
    /// The non-null value of the earliest inserted row.
    First,
    /// The non-null value of the latest inserted row.
    Last,
    /// The number of distinct non-null values.
    DistinctCount,
    /// The sample variance, dividing by n - 1.
    Variance,
    /// The sample standard deviation.
    StdDev,
    /// The median, interpolated as for `Percentile(0.5)`.
    Median,
    /// A percentile in `[0, 1]`, interpolated linearly between ranks like Excel's
    /// `PERCENTILE.INC` and DuckDB's `quantile_cont`.
    Percentile(f64),
}

impl Aggregate {
    /// The name used in column labels.
    #[must_use]
    pub fn name(&self) -> String {
        match self {
            Self::Count | Self::CountAll => "count".into(),
            Self::Sum => "sum".into(),
            Self::Mean => "mean".into(),
            Self::WeightedMean => "wmean".into(),
            Self::Min => "min".into(),
            Self::Max => "max".into(),
            Self::First => "first".into(),
            Self::Last => "last".into(),
            Self::DistinctCount => "distinct".into(),
            Self::Variance => "var".into(),
            Self::StdDev => "stddev".into(),
            Self::Median => "median".into(),
            Self::Percentile(p) => format!("p{}", p * 100.0),
        }
    }

    /// Returns `true` for aggregates kept only at leaves.
    pub(crate) fn is_lazy(&self) -> bool {
        matches!(
            self,
            Self::Min
                | Self::Max
                | Self::First
                | Self::Last
                | Self::DistinctCount
                | Self::Median
                | Self::Percentile(_)
        )
    }

    /// Returns `true` for aggregates whose groups' values add up to their
    /// parent's: sums and counts, which alone take a running total.
    pub(crate) fn adds(&self) -> bool {
        matches!(self, Self::Sum | Self::Count | Self::CountAll)
    }

    pub(crate) fn needs_numeric(&self) -> bool {
        matches!(
            self,
            Self::Sum
                | Self::Mean
                | Self::WeightedMean
                | Self::Variance
                | Self::StdDev
                | Self::Median
                | Self::Percentile(_)
        )
    }
}

/// How a measure's value is shown.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ShowAs {
    /// The value itself.
    #[default]
    Value,
    /// The value as a fraction of the grand total.
    PercentOfGrandTotal,
    /// The value as a fraction of its column's total: the grand total for the same
    /// column-pivot key.
    PercentOfColumnTotal,
    /// The value as a fraction of its row's total across column-pivot keys.
    PercentOfRowTotal,
    /// The value as a fraction of the parent row's value in the same column.
    PercentOfParent,
    /// Excel's "Running Total In": the exact sum of the group's value and those
    /// of the siblings before it, in their order, in the same column. Only sums
    /// and counts add, so only they take it.
    RunningTotal,
}

impl ShowAs {
    /// Whether the value shown is a share of another, written as a percentage.
    #[must_use]
    pub fn is_share(self) -> bool {
        !matches!(self, Self::Value | Self::RunningTotal)
    }
}

/// One measure of a grouped view.
#[derive(Clone, Debug, PartialEq)]
pub struct Measure {
    /// The column aggregated. `None` only for [`Aggregate::CountAll`].
    pub column: Option<String>,
    /// How values combine.
    pub aggregate: Aggregate,
    /// The weight column, for [`Aggregate::WeightedMean`].
    pub weight: Option<String>,
    /// A column naming each row's unit, such as `currency`. A group mixing units
    /// shows as mixed instead of combining them.
    pub unit_column: Option<String>,
    /// How the value is shown.
    pub show_as: ShowAs,
    /// The display format; `None` derives one from the column's.
    pub format: Option<Format>,
    /// The header text of a grouped view's columns; `None` shows the label.
    pub title: Option<String>,
}

impl Measure {
    /// A measure of `aggregate` over `column`.
    #[must_use]
    pub fn new(aggregate: Aggregate, column: &str) -> Self {
        Self {
            column: Some(column.to_owned()),
            aggregate,
            weight: None,
            unit_column: None,
            show_as: ShowAs::Value,
            format: None,
            title: None,
        }
    }

    /// A row count.
    #[must_use]
    pub fn count_all() -> Self {
        Self {
            column: None,
            aggregate: Aggregate::CountAll,
            weight: None,
            unit_column: None,
            show_as: ShowAs::Value,
            format: None,
            title: None,
        }
    }

    /// A weighted mean of `column` by `weight`.
    #[must_use]
    pub fn weighted_mean(column: &str, weight: &str) -> Self {
        Self {
            weight: Some(weight.to_owned()),
            ..Self::new(Aggregate::WeightedMean, column)
        }
    }

    /// Sets the unit column.
    #[must_use]
    pub fn with_unit_column(mut self, column: &str) -> Self {
        self.unit_column = Some(column.to_owned());
        self
    }

    /// Sets how the value is shown.
    #[must_use]
    pub fn show_as(mut self, show_as: ShowAs) -> Self {
        self.show_as = show_as;
        self
    }

    /// Sets the header text.
    #[must_use]
    pub fn with_title(mut self, title: &str) -> Self {
        self.title = Some(title.to_owned());
        self
    }

    /// The column label, such as `sum(market_value_usd)`.
    #[must_use]
    pub fn label(&self) -> String {
        let base = match (&self.aggregate, &self.column, &self.weight) {
            (Aggregate::CountAll, _, _) | (_, None, _) => "count(*)".to_owned(),
            (Aggregate::WeightedMean, Some(c), Some(w)) => format!("wmean({c} by {w})"),
            (a, Some(c), _) => format!("{}({c})", a.name()),
        };
        match self.show_as {
            ShowAs::Value => base,
            ShowAs::PercentOfGrandTotal => format!("{base} % of total"),
            ShowAs::PercentOfColumnTotal => format!("{base} % of column"),
            ShowAs::PercentOfRowTotal => format!("{base} % of row"),
            ShowAs::PercentOfParent => format!("{base} % of parent"),
            ShowAs::RunningTotal => format!("{base} running total"),
        }
    }
}

/// A row's input to one measure.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Input {
    /// The value as a key, for lazy measures and null checks.
    pub key: Key,
    /// The value as a double, for floating-point columns.
    pub float: Option<f64>,
    /// The unscaled value, for integer and decimal columns.
    pub exact: Option<i128>,
    /// The weight, as a double and as an unscaled value.
    pub weight_float: Option<f64>,
    pub weight_exact: Option<i128>,
    /// The row's unit, if the measure has a unit column.
    pub unit: Option<Key>,
    /// The row's insertion sequence number.
    pub seq: u64,
}

/// Accumulated state for one measure in one cell.
#[derive(Clone, Debug)]
pub(crate) enum State {
    Count(i64),
    // Exact accumulators are hundreds of bytes and a pivot holds a state per cell
    // and measure, so they are boxed: every state is as large as the largest
    // variant, which would otherwise make a count as large as two accumulators.
    Float {
        sum: Box<ExactSum>,
        /// The exact sum of squares, kept only for variances.
        squares: Option<Box<ExactSum>>,
        n: i64,
    },
    // An exact sum keeps its first 128 bits in the state, which is where the
    // sum of a pivot's integers and decimals nearly always stays, and boxes the
    // rest: what passes 128 bits, and a variance's squares.
    Exact {
        sum: Sum128,
        n: i64,
        wide: Option<Box<ExactWide>>,
    },
    WeightedFloat {
        weighted: Box<ExactSum>,
        weights: Box<ExactSum>,
        n: i64,
    },
    WeightedExact(Box<WeightedExact>),
    Values(FxHashMap<Key, u32>),
    Sequence(BTreeMap<u64, Key>),
    /// A lazy measure at a node above the leaves, or a flat view's total.
    Lazy,
}

/// An `i128` held in two words, so that a state holding one is aligned to
/// eight bytes, not sixteen, and stays [`STATE_BYTES`] long.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) struct Sum128 {
    low: u64,
    high: i64,
}

impl Sum128 {
    pub(crate) const fn new(value: i128) -> Self {
        Self {
            low: value as u64,
            high: (value >> 64) as i64,
        }
    }

    pub(crate) const fn get(self) -> i128 {
        (self.high as i128) << 64 | self.low as i128
    }
}

/// What an exact sum keeps on the heap: the part of the sum that passed 128
/// bits, and for variances, the squares.
#[derive(Clone, Debug, Default)]
pub(crate) struct ExactWide {
    /// Added to the state's 128 bits, this is the sum.
    spill: i256,
    squares: i256,
    /// Values too large to square without risk of overflow, for variances.
    huge: i64,
}

/// An exact weighted mean's accumulators.
#[derive(Clone, Debug, Default)]
pub(crate) struct WeightedExact {
    weighted: i256,
    weights: i256,
    n: i64,
    /// Rows whose value or weight is too large to multiply without overflow.
    huge: i64,
}

/// Adds `x`, or with `sign` below zero takes it away, from an exact sum: in its
/// 128 bits while the result fits, else into the part that passed them.
fn add_exact(sum: &mut Sum128, wide: &mut Option<Box<ExactWide>>, x: i128, sign: i64) {
    let held = sum.get();
    let next = if sign > 0 {
        held.checked_add(x)
    } else {
        held.checked_sub(x)
    };
    match next {
        Some(v) => *sum = Sum128::new(v),
        None => {
            let w = wide.get_or_insert_with(Box::default);
            let x = i256::from_i128(x);
            let x = if sign > 0 { x } else { x.wrapping_neg() };
            w.spill = w.spill.wrapping_add(i256::from_i128(held)).wrapping_add(x);
            *sum = Sum128::default();
        }
    }
}

impl State {
    /// About how many bytes of the heap the state holds besides itself: its
    /// boxed accumulators, and the values or rows it keeps.
    pub(crate) fn heap_bytes(&self) -> usize {
        use std::mem::size_of;
        let sum = size_of::<ExactSum>();
        match self {
            Self::Count(_) | Self::Lazy => 0,
            Self::Float { squares, .. } => sum + squares.as_ref().map_or(0, |_| sum),
            Self::Exact { wide, .. } => wide.as_ref().map_or(0, |_| size_of::<ExactWide>()),
            Self::WeightedFloat { .. } => 2 * sum,
            Self::WeightedExact(_) => size_of::<WeightedExact>(),
            // A hash table's entry and its control byte; a B-tree's entry and
            // about half again for its nodes.
            Self::Values(values) => values.capacity() * (size_of::<(Key, u32)>() + 1),
            Self::Sequence(rows) => rows.len() * size_of::<(u64, Key)>() * 3 / 2,
        }
    }
}

impl State {
    /// An exact sum's state of `n` values summing to `sum`.
    pub(crate) fn exact(sum: i256, n: i64) -> Self {
        let (sum, wide) = match sum.to_i128() {
            Some(v) => (Sum128::new(v), None),
            None => (
                Sum128::default(),
                Some(Box::new(ExactWide {
                    spill: sum,
                    ..ExactWide::default()
                })),
            ),
        };
        Self::Exact { sum, n, wide }
    }

    /// An exact sum's state of `n` values summing to `sum`, which fits 128 bits.
    pub(crate) fn exact_narrow(sum: i128, n: i64) -> Self {
        Self::Exact {
            sum: Sum128::new(sum),
            n,
            wide: None,
        }
    }
}

/// An exact sum's total, its squares and its values too large to square.
fn exact_parts(sum: Sum128, wide: Option<&ExactWide>) -> (i256, i256, i64) {
    let held = i256::from_i128(sum.get());
    match wide {
        Some(w) => (held.wrapping_add(w.spill), w.squares, w.huge),
        None => (held, i256::ZERO, 0),
    }
}

/// The value a measure produces, before formatting.
#[derive(Clone, Debug, PartialEq)]
pub enum MeasureValue {
    /// No value: no rows, or only nulls.
    Null,
    /// An integer count.
    Count(i64),
    /// A double.
    Float(f64),
    /// An unscaled decimal at the measure's output scale.
    Decimal(i128),
    /// A key of the source column, for minimum, maximum, first and last.
    Key(KeyValue),
    /// The exact result does not fit 38 decimal digits.
    Overflow,
    /// The group mixes units.
    Mixed,
}

/// A source-column value carried out of the engine.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct KeyValue(pub(crate) Key);

/// What a compiled measure reads from each row.
#[derive(Clone, Debug)]
pub(crate) struct CompiledMeasure {
    pub aggregate: Aggregate,
    pub column: Option<usize>,
    pub column_type: Option<ColumnType>,
    pub weight: Option<usize>,
    pub weight_type: Option<ColumnType>,
    pub unit: Option<usize>,
    pub show_as: ShowAs,
    /// A flat view's total, found again from the view's rows on every change:
    /// a lazy one's cell keeps none of their values.
    pub total: bool,
}

/// How a measure adds rows up in flat arrays, one entry per cell, when it needs
/// no more than a count or an exact sum of each cell's rows.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Tally {
    /// Every row, or with `of` its column's non-null values.
    Count { of: Option<usize> },
    /// The exact sum, and the count, of an integer or decimal column's values.
    Exact { of: usize },
    /// Nothing: a flat view's lazy total.
    Nothing,
}

impl CompiledMeasure {
    /// How the measure adds up in flat arrays, or `None` if it needs a cell's
    /// own state row by row: a float's exact sum, a weight, a unit, a variance,
    /// or values kept for later.
    pub(crate) fn flat(&self) -> Option<Tally> {
        if self.unit.is_some() || self.weight.is_some() {
            return None;
        }
        match self.aggregate {
            Aggregate::CountAll => Some(Tally::Count { of: None }),
            Aggregate::Count => Some(Tally::Count { of: self.column }),
            Aggregate::Sum | Aggregate::Mean if self.exact_input() => {
                self.column.map(|of| Tally::Exact { of })
            }
            _ if self.kept_nowhere() => Some(Tally::Nothing),
            _ => None,
        }
    }

    /// Whether no cell keeps the values the measure needs.
    pub(crate) fn kept_nowhere(&self) -> bool {
        self.total && self.aggregate.is_lazy()
    }

    fn exact_input(&self) -> bool {
        matches!(
            self.column_type,
            Some(ColumnType::Int64 | ColumnType::Decimal { .. })
        )
    }

    fn exact_weight(&self) -> bool {
        matches!(
            self.weight_type,
            Some(ColumnType::Int64 | ColumnType::Decimal { .. })
        )
    }

    pub fn scale(&self) -> i8 {
        match self.column_type {
            Some(ColumnType::Decimal { scale, .. }) => scale,
            _ => 0,
        }
    }

    fn weight_scale(&self) -> i8 {
        match self.weight_type {
            Some(ColumnType::Decimal { scale, .. }) => scale,
            _ => 0,
        }
    }

    /// About how many bytes this measure's state takes in one cell at a leaf:
    /// the state itself, and the exact accumulators a float sum, mean or
    /// variance boxes, or the least a count of values allocates.
    pub(crate) fn leaf_bytes(&self) -> usize {
        let exact = std::mem::size_of::<ExactSum>();
        std::mem::size_of::<State>()
            + match self.empty(true) {
                State::Float { squares, .. } => exact * (1 + usize::from(squares.is_some())),
                State::WeightedFloat { .. } => 2 * exact,
                State::Exact { .. }
                    if matches!(self.aggregate, Aggregate::Variance | Aggregate::StdDev) =>
                {
                    std::mem::size_of::<ExactWide>()
                }
                State::WeightedExact(_) => std::mem::size_of::<WeightedExact>(),
                State::Values(_) | State::Sequence(_) => 64,
                _ => 0,
            }
    }

    /// Returns an empty state for a cell at a leaf (`leaf`) or above.
    pub fn empty(&self, leaf: bool) -> State {
        match &self.aggregate {
            Aggregate::Count | Aggregate::CountAll => State::Count(0),
            Aggregate::Sum | Aggregate::Mean | Aggregate::Variance | Aggregate::StdDev => {
                if self.exact_input() {
                    State::exact_narrow(0, 0)
                } else {
                    State::Float {
                        sum: Box::new(ExactSum::new()),
                        squares: matches!(self.aggregate, Aggregate::Variance | Aggregate::StdDev)
                            .then(|| Box::new(ExactSum::new())),
                        n: 0,
                    }
                }
            }
            Aggregate::WeightedMean => {
                if self.exact_input() && self.exact_weight() {
                    State::WeightedExact(Box::default())
                } else {
                    State::WeightedFloat {
                        weighted: Box::new(ExactSum::new()),
                        weights: Box::new(ExactSum::new()),
                        n: 0,
                    }
                }
            }
            a if a.is_lazy() && (!leaf || self.total) => State::Lazy,
            Aggregate::First | Aggregate::Last => State::Sequence(BTreeMap::new()),
            _ => State::Values(FxHashMap::default()),
        }
    }
}

/// Adds the exact square of `x` to `sum`, using an error-free product.
fn add_square(sum: &mut ExactSum, x: f64, sign: i64) {
    let hi = x * x;
    let lo = libm::fma(x, x, -hi);
    if sign > 0 {
        sum.add(hi);
        sum.add(lo);
    } else {
        sum.remove(hi);
        sum.remove(lo);
    }
}

/// Adds the exact product `x * w` to `sum`.
fn add_product(sum: &mut ExactSum, x: f64, w: f64, sign: i64) {
    let hi = x * w;
    // A product past the double range is that infinity, with no rounding error
    // to add: fma's would be the opposite infinity or NaN, and make the sum NaN.
    let lo = if hi.is_finite() {
        libm::fma(x, w, -hi)
    } else {
        0.0
    };
    if sign > 0 {
        sum.add(hi);
        sum.add(lo);
    } else {
        sum.remove(hi);
        sum.remove(lo);
    }
}

fn count_key<K: std::hash::Hash + Eq + Copy>(map: &mut FxHashMap<K, u32>, key: K, sign: i64) {
    if sign > 0 {
        *map.entry(key).or_insert(0) += 1;
    } else if let Some(count) = map.get_mut(&key) {
        *count -= 1;
        if *count == 0 {
            map.remove(&key);
        }
    }
}

impl State {
    /// Adds (`sign` = 1) or removes (`sign` = -1) one row's input.
    pub fn apply(&mut self, measure: &CompiledMeasure, input: &Input, sign: i64) {
        let present = input.key != Key::Null;
        match self {
            Self::Count(c) => {
                if measure.aggregate == Aggregate::CountAll || present {
                    *c += sign;
                }
            }
            Self::Float { sum, squares, n } => {
                if let Some(x) = input.float {
                    if sign > 0 {
                        sum.add(x);
                    } else {
                        sum.remove(x);
                    }
                    if let Some(squares) = squares.as_deref_mut()
                        && x.is_finite()
                    {
                        add_square(squares, x, sign);
                    }
                    *n += sign;
                }
            }
            Self::Exact { sum, n, wide } => {
                if let Some(x) = input.exact {
                    add_exact(sum, wide, x, sign);
                    if matches!(measure.aggregate, Aggregate::Variance | Aggregate::StdDev) {
                        let w = wide.get_or_insert_with(Box::default);
                        // Below 2^100, at most 2^54 squares fit an i256 exactly.
                        if x.unsigned_abs() > HUGE {
                            w.huge += sign;
                        } else {
                            let x = i256::from_i128(x);
                            let square = x.wrapping_mul(x);
                            w.squares = if sign > 0 {
                                w.squares.wrapping_add(square)
                            } else {
                                w.squares.wrapping_sub(square)
                            };
                        }
                    }
                    *n += sign;
                }
            }
            Self::WeightedFloat {
                weighted,
                weights,
                n,
            } => {
                let x = input.float.or(input
                    .exact
                    .map(|e| ratio_to_f64(e, &[pow10(measure.scale())])));
                let w = input.weight_float.or(input
                    .weight_exact
                    .map(|e| ratio_to_f64(e, &[pow10(measure.weight_scale())])));
                if let (Some(x), Some(w)) = (x, w) {
                    add_product(weighted, x, w, sign);
                    if sign > 0 {
                        weights.add(w);
                    } else {
                        weights.remove(w);
                    }
                    *n += sign;
                }
            }
            Self::WeightedExact(state) => {
                let WeightedExact {
                    weighted,
                    weights,
                    n,
                    huge,
                } = &mut **state;
                if let (Some(x), Some(w)) = (input.exact, input.weight_exact) {
                    if x.unsigned_abs() > HUGE || w.unsigned_abs() > HUGE {
                        *huge += sign;
                    } else {
                        let product = i256::from_i128(x).wrapping_mul(i256::from_i128(w));
                        let w = i256::from_i128(w);
                        if sign > 0 {
                            *weighted = weighted.wrapping_add(product);
                            *weights = weights.wrapping_add(w);
                        } else {
                            *weighted = weighted.wrapping_sub(product);
                            *weights = weights.wrapping_sub(w);
                        }
                    }
                    *n += sign;
                }
            }
            Self::Values(map) => {
                if present {
                    count_key(map, input.key, sign);
                }
            }
            Self::Sequence(map) => {
                if present {
                    if sign > 0 {
                        map.insert(input.seq, input.key);
                    } else {
                        map.remove(&input.seq);
                    }
                }
            }
            Self::Lazy => {}
        }
    }

    /// Merges `other` into `self`. Lazy states merge only at leaves.
    pub fn merge(&mut self, other: &Self) {
        match (self, other) {
            (Self::Count(a), Self::Count(b)) => *a += b,
            (
                Self::Float { sum, squares, n },
                Self::Float {
                    sum: s2,
                    squares: q2,
                    n: n2,
                },
            ) => {
                sum.merge(s2);
                match (squares.as_deref_mut(), q2.as_deref()) {
                    (Some(a), Some(b)) => a.merge(b),
                    (None, None) => {}
                    _ => unreachable!("states of one measure keep squares alike"),
                }
                *n += n2;
            }
            (
                Self::Exact { sum, n, wide },
                Self::Exact {
                    sum: s2,
                    n: n2,
                    wide: w2,
                },
            ) => {
                add_exact(sum, wide, s2.get(), 1);
                if let Some(w2) = w2 {
                    let w = wide.get_or_insert_with(Box::default);
                    w.spill = w.spill.wrapping_add(w2.spill);
                    w.squares = w.squares.wrapping_add(w2.squares);
                    w.huge += w2.huge;
                }
                *n += n2;
            }
            (
                Self::WeightedFloat {
                    weighted,
                    weights,
                    n,
                },
                Self::WeightedFloat {
                    weighted: x2,
                    weights: w2,
                    n: n2,
                },
            ) => {
                weighted.merge(x2);
                weights.merge(w2);
                *n += n2;
            }
            (Self::WeightedExact(a), Self::WeightedExact(b)) => {
                a.weighted = a.weighted.wrapping_add(b.weighted);
                a.weights = a.weights.wrapping_add(b.weights);
                a.n += b.n;
                a.huge += b.huge;
            }
            (Self::Values(a), Self::Values(b)) => {
                for (&k, &c) in b {
                    *a.entry(k).or_insert(0) += c;
                }
            }
            (Self::Sequence(a), Self::Sequence(b)) => {
                a.extend(b.iter().map(|(&s, &k)| (s, k)));
            }
            (Self::Lazy, _) | (_, Self::Lazy) => {}
            _ => unreachable!("states of one measure share a kind"),
        }
    }
}

/// The most bytes a state takes in place: a pivot holds one per cell and
/// measure, so what is seldom needed, or large, is boxed.
pub(crate) const STATE_BYTES: usize = 40;

const _: () = assert!(std::mem::size_of::<State>() <= STATE_BYTES);

/// Returns `10^scale` for a non-negative decimal scale. Negative scales are
/// normalized to zero on load.
pub(crate) fn pow10(scale: i8) -> u128 {
    debug_assert!(scale >= 0, "negative scales are normalized on load");
    10u128.pow(u32::from(scale.unsigned_abs()))
}

/// Unscaled values above this are too large to square or multiply exactly in an
/// i256 accumulator across 2^54 rows.
const HUGE: u128 = 1 << 100;

/// The largest unscaled value of a 38-digit decimal.
pub(crate) const MAX_DECIMAL_38: i128 = 99_999_999_999_999_999_999_999_999_999_999_999_999;

/// Whether an unscaled value fits a 38-digit decimal. `i128::MIN` does not,
/// and has no `i128` absolute value, so the test takes the unsigned one.
pub(crate) const fn fits_decimal_38(value: i128) -> bool {
    value.unsigned_abs() <= MAX_DECIMAL_38.unsigned_abs()
}

/// Splits an i256 into a sign and a magnitude.
fn i256_parts(value: i256) -> (bool, BigUint) {
    let negative = value < i256::ZERO;
    let magnitude = if negative {
        value.wrapping_neg()
    } else {
        value
    };
    let (low, high) = magnitude.to_parts();
    let high = high as u128;
    (
        negative,
        BigUint(vec![
            low as u64,
            (low >> 64) as u64,
            high as u64,
            (high >> 64) as u64,
        ]),
    )
}

fn i256_to_f64(value: i256, divisors: &[u128]) -> f64 {
    let (negative, magnitude) = i256_parts(value);
    big_ratio_to_f64(negative, magnitude, divisors)
}

/// Computes a measure's value from its state. `values` supplies the merged leaf
/// state for lazy measures above the leaves; `cmp` orders source-column keys.
pub(crate) fn finish(
    measure: &CompiledMeasure,
    state: &State,
    cmp: &dyn Fn(Key, Key) -> std::cmp::Ordering,
) -> MeasureValue {
    let scale = measure.scale();
    match state {
        State::Count(c) => MeasureValue::Count(*c),
        State::Float { sum, squares, n } => {
            if *n == 0 {
                return MeasureValue::Null;
            }
            match measure.aggregate {
                Aggregate::Sum => MeasureValue::Float(sum.value()),
                Aggregate::Mean => MeasureValue::Float(sum.mean(*n as u64)),
                Aggregate::Variance | Aggregate::StdDev => {
                    if *n < 2 {
                        return MeasureValue::Null;
                    }
                    if !sum.is_finite() {
                        return MeasureValue::Float(f64::NAN);
                    }
                    let Some(squares) = squares.as_deref() else {
                        unreachable!("variances keep their squares")
                    };
                    // A square beyond the double range cannot be held exactly.
                    if !squares.is_finite() {
                        return MeasureValue::Overflow;
                    }
                    let var = exact_float_variance(sum, squares, *n as u64);
                    if measure.aggregate == Aggregate::Variance {
                        MeasureValue::Float(var)
                    } else {
                        MeasureValue::Float(libm::sqrt(var))
                    }
                }
                _ => unreachable!("float state for {:?}", measure.aggregate),
            }
        }
        State::Exact { sum, n, wide } => {
            if *n == 0 {
                return MeasureValue::Null;
            }
            let (sum, squares, huge) = exact_parts(*sum, wide.as_deref());
            match measure.aggregate {
                Aggregate::Sum => match sum.to_i128() {
                    Some(v) if fits_decimal_38(v) => MeasureValue::Decimal(v),
                    _ => MeasureValue::Overflow,
                },
                Aggregate::Mean => {
                    MeasureValue::Float(i256_to_f64(sum, &[*n as u128, pow10(scale)]))
                }
                Aggregate::Variance | Aggregate::StdDev => {
                    if *n < 2 {
                        return MeasureValue::Null;
                    }
                    if huge > 0 {
                        return MeasureValue::Overflow;
                    }
                    // (n * sum(x^2) - sum(x)^2) / (n (n - 1)), exactly, then rounded once.
                    let (_, s) = i256_parts(sum);
                    let (_, q) = i256_parts(squares);
                    let nq = q.mul(&BigUint::from_u128(*n as u128));
                    let var = match nq.checked_sub(&s.mul(&s)) {
                        Some(numerator) => big_ratio_to_f64(
                            false,
                            numerator,
                            &[*n as u128 * (*n as u128 - 1), pow10(scale), pow10(scale)],
                        ),
                        None => 0.0,
                    };
                    if measure.aggregate == Aggregate::Variance {
                        MeasureValue::Float(var)
                    } else {
                        MeasureValue::Float(libm::sqrt(var))
                    }
                }
                _ => unreachable!("exact state for {:?}", measure.aggregate),
            }
        }
        State::WeightedFloat {
            weighted,
            weights,
            n,
        } => {
            if *n == 0 {
                return MeasureValue::Null;
            }
            let w = weights.value();
            if w == 0.0 {
                return MeasureValue::Null;
            }
            MeasureValue::Float(weighted.value() / w)
        }
        State::WeightedExact(state) => {
            let WeightedExact {
                weighted,
                weights,
                n,
                huge,
            } = &**state;
            if *huge > 0 {
                return MeasureValue::Overflow;
            }
            if *n == 0 || *weights == i256::ZERO {
                return MeasureValue::Null;
            }
            // value = (sum(x w) / 10^(sx + sw)) / (sum(w) / 10^sw) = sum(x w) / (sum(w) 10^sx)
            let (weights_negative, weight_magnitude) = i256_parts(*weights);
            let (weighted_negative, weighted_magnitude) = i256_parts(*weighted);
            let negative = weights_negative != weighted_negative;
            match i256_to_u128_or_zero(&weight_magnitude) {
                w if w > 0 => MeasureValue::Float(big_ratio_to_f64(
                    negative,
                    weighted_magnitude,
                    &[w, pow10(scale)],
                )),
                _ => MeasureValue::Float(
                    i256_to_f64(*weighted, &[pow10(scale)]) / i256_to_f64(*weights, &[1]),
                ),
            }
        }
        State::Values(map) => finish_values(measure, map, cmp),
        State::Sequence(map) => {
            let entry = match measure.aggregate {
                Aggregate::First => map.iter().next(),
                _ => map.iter().next_back(),
            };
            entry.map_or(MeasureValue::Null, |(_, &k)| MeasureValue::Key(KeyValue(k)))
        }
        State::Lazy => unreachable!("lazy states are finished from merged leaves"),
    }
}

/// The sample variance from exact sums of values and of squares, rounded once:
/// (n * sum(x^2) - sum(x)^2) / (n (n - 1)), computed with big integers. The sum is in
/// units of 2^-1074, so its square is in units of 2^-2148, and the sum of squares is
/// scaled to match.
fn exact_float_variance(sum: &ExactSum, squares: &ExactSum, n: u64) -> f64 {
    let (_, a) = sum.signed_magnitude();
    let (negative_squares, b) = squares.signed_magnitude();
    if negative_squares {
        return 0.0;
    }
    let nb = b.mul(&BigUint::from_u128(u128::from(n))).shl(1074);
    match nb.checked_sub(&a.mul(&a)) {
        Some(numerator) => {
            let (q, sticky) = numerator.div_rem_u128(u128::from(n) * u128::from(n - 1));
            q.to_f64(-2148, sticky, false)
        }
        // Underflow in the tiniest squares can leave the exact identity a hair short.
        None => 0.0,
    }
}

/// Returns the magnitude if it fits a u128, or zero.
fn i256_to_u128_or_zero(value: &BigUint) -> u128 {
    if value.bits() > 128 {
        0
    } else {
        u128::from(value.0[0]) | u128::from(value.0[1]) << 64
    }
}

/// A numeric key as a double, a decimal correctly rounded; NaN for other keys.
pub(crate) fn key_to_f64(key: Key, scale: i8) -> f64 {
    match key {
        Key::Float(bits) => f64::from_bits(bits),
        Key::Int(i) => i as f64,
        Key::Decimal(d) => ratio_to_f64(d, &[pow10(scale)]),
        _ => f64::NAN,
    }
}

fn finish_values(
    measure: &CompiledMeasure,
    map: &FxHashMap<Key, u32>,
    cmp: &dyn Fn(Key, Key) -> std::cmp::Ordering,
) -> MeasureValue {
    if map.is_empty() {
        return if measure.aggregate == Aggregate::DistinctCount {
            MeasureValue::Count(0)
        } else {
            MeasureValue::Null
        };
    }
    match measure.aggregate {
        Aggregate::DistinctCount => MeasureValue::Count(map.len() as i64),
        Aggregate::Min => {
            let k = map
                .keys()
                .copied()
                .min_by(|&a, &b| cmp(a, b))
                .expect("non-empty");
            MeasureValue::Key(KeyValue(k))
        }
        Aggregate::Max => {
            let k = map
                .keys()
                .copied()
                .max_by(|&a, &b| cmp(a, b))
                .expect("non-empty");
            MeasureValue::Key(KeyValue(k))
        }
        Aggregate::Median | Aggregate::Percentile(_) => {
            let mut keys: Vec<(Key, u32)> = map.iter().map(|(&k, &c)| (k, c)).collect();
            keys.sort_by(|a, b| cmp(a.0, b.0));
            let n: u64 = keys.iter().map(|(_, c)| u64::from(*c)).sum();
            percentile(measure, n, |rank| {
                let mut seen = 0u64;
                for &(k, c) in &keys {
                    seen += u64::from(c);
                    if rank < seen {
                        return k;
                    }
                }
                keys.last().expect("non-empty").0
            })
        }
        _ => unreachable!("values state for {:?}", measure.aggregate),
    }
}

/// A median's or a percentile's value among `n` values, of which `at` gives the
/// key at a rank in ascending order.
pub(crate) fn percentile(
    measure: &CompiledMeasure,
    n: u64,
    at: impl Fn(u64) -> Key,
) -> MeasureValue {
    let Some(last) = n.checked_sub(1) else {
        return MeasureValue::Null;
    };
    let position = match measure.aggregate {
        Aggregate::Percentile(p) => last as f64 * p,
        _ => last as f64 * 0.5,
    };
    let lo = position.floor();
    let value = |rank: f64| key_to_f64(at(rank as u64), measure.scale());
    let (lo_value, hi_value) = (value(lo), value(position.ceil()));
    let fraction = position - lo;
    // Interpolating between equal neighbours, infinities included, must
    // give that value rather than inf - inf = NaN.
    MeasureValue::Float(if fraction == 0.0 || lo_value == hi_value {
        lo_value
    } else if (hi_value - lo_value).is_finite() {
        lo_value + fraction * (hi_value - lo_value)
    } else {
        // Neighbours further apart than the largest double: weigh each
        // rather than take their difference, which is infinite.
        lo_value * (1.0 - fraction) + hi_value * fraction
    })
}
