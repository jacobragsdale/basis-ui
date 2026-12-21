//! CSV export of parallax views.
//!
//! Runs the layout through the same engine and formatter as the screen, a step of
//! rows at a time, with a UTF-8 BOM and formula-injection protection.

use arrow_array::cast::AsArray;
use arrow_array::types::{Date32Type, Decimal128Type, Float64Type, Int64Type};
use arrow_array::{Array, ArrayRef, Int32Array, RecordBatch, StringArray, UInt8Array};
use arrow_schema::DataType;
use parallax_engine::format::{Formatter, exact_decimal};
use parallax_engine::view::{flag, meta, role};
use parallax_engine::{ConfigError, Scalar, Table, View};
use parallax_protocol::layout::{Layout, LayoutError};

/// The cells one step writes: few enough that whoever steps it answers a scroll
/// in between without a visible wait.
const STEP_CELLS: usize = 50_000;

/// Rows one step writes for a view this wide.
fn step_rows(columns: usize) -> usize {
    (STEP_CELLS / columns.max(1)).max(100)
}

/// An export that cannot be made.
#[derive(Debug, thiserror::Error)]
pub enum ExportError {
    /// The layout does not fit the table.
    #[error(transparent)]
    Layout(#[from] LayoutError),
    /// The view cannot be built.
    #[error(transparent)]
    Config(#[from] ConfigError),
    /// The table load does not match what the screen shows.
    #[error(
        "the table reloaded since the view was drawn (shown load {shown}, current {current}); refresh before exporting"
    )]
    Stale {
        /// Load version shown on screen.
        shown: u64,
        /// Current load version in the engine.
        current: u64,
    },
    /// The table reloaded partway through exporting.
    #[error("the table reloaded while exporting; try again")]
    Reloaded,
}

struct Column<'a> {
    title: String,
    values: &'a ArrayRef,
    totals: Option<&'a ArrayRef>,
    flags: Option<&'a UInt8Array>,
    text: &'a StringArray,
    copy: Option<&'a StringArray>,
}

impl Column<'_> {
    fn values_at(&self, i: usize) -> (&ArrayRef, bool) {
        match self.totals {
            Some(t) if t.is_valid(i) => (t, true),
            _ => (self.values, false),
        }
    }
}

struct Tree<'a> {
    depth: &'a Int32Array,
    kind: &'a StringArray,
    label: &'a StringArray,
}

struct Frame<'a> {
    tree: Tree<'a>,
    groups: Vec<&'a ArrayRef>,
    columns: Vec<Column<'a>>,
}

fn role_of(batch: &RecordBatch, i: usize) -> &str {
    batch
        .schema_ref()
        .field(i)
        .metadata()
        .get(meta::ROLE)
        .map_or("", String::as_str)
}

fn index_of(batch: &RecordBatch, i: usize, key: &str) -> Option<usize> {
    batch
        .schema_ref()
        .field(i)
        .metadata()
        .get(key)?
        .parse()
        .ok()
}

impl<'a> Frame<'a> {
    fn read(batch: &'a RecordBatch) -> Self {
        let schema = batch.schema_ref();
        let by_role = |r: &str| {
            let i = (0..schema.fields().len()).find(|&i| role_of(batch, i) == r);
            batch.column(i.expect("a pivot's frame has its tree's columns"))
        };
        let tree = Tree {
            depth: by_role(role::DEPTH).as_primitive(),
            kind: by_role(role::KIND).as_string(),
            label: by_role(role::LABEL).as_string(),
        };
        let mut groups: Vec<(usize, &ArrayRef)> = (0..schema.fields().len())
            .filter(|&i| role_of(batch, i) == role::GROUP)
            .map(|i| {
                (
                    index_of(batch, i, meta::LEVEL).unwrap_or(0),
                    batch.column(i),
                )
            })
            .collect();
        groups.sort_by_key(|(level, _)| *level);
        let part = |r: &str, index: usize| {
            (0..schema.fields().len())
                .find(|&i| role_of(batch, i) == r && index_of(batch, i, meta::INDEX) == Some(index))
        };
        let columns = (0..schema.fields().len())
            .filter(|&i| role_of(batch, i) == role::VALUE)
            .filter_map(|i| {
                let index = index_of(batch, i, meta::INDEX)?;
                let field = schema.field(i);
                Some(Column {
                    title: field
                        .metadata()
                        .get(meta::TITLE)
                        .cloned()
                        .unwrap_or_else(|| field.name().clone()),
                    values: batch.column(i),
                    totals: part(role::TOTAL, index).map(|t| batch.column(t)),
                    flags: part(role::FLAG, index).map(|f| batch.column(f).as_primitive()),
                    // Text shown as it is comes as its values alone.
                    text: match part(role::TEXT, index) {
                        Some(t) => batch.column(t).as_string(),
                        None => batch.column(i).as_string_opt()?,
                    },
                    copy: part(role::COPY, index).map(|c| batch.column(c).as_string()),
                })
            })
            .collect();
        Self {
            tree,
            groups: groups.into_iter().map(|(_, g)| g).collect(),
            columns,
        }
    }
}

/// Builds the export's view: the layout's.
fn view_of(table: &Table, layout: &Layout) -> Result<View, ExportError> {
    let resolved = layout.resolve(table)?;
    let mut view = View::new(table, resolved.config)?;
    for (path, expanded) in resolved.expanded {
        view.set_expanded(path, expanded);
    }
    Ok(view)
}

/// The first of `views` that shows what an export of `layout` builds over
/// `table`: the layout's configuration and groups opened by hand, at the
/// table's load. An export handed it reads it rather than building another,
/// which for a pivot of a million rows takes a fifth of a second and tens of
/// megabytes; a view a session keeps caught up with its table equals one
/// built on it.
fn matching_view<'v>(
    views: impl IntoIterator<Item = &'v mut View>,
    table: &Table,
    layout: &Layout,
) -> Option<&'v mut View> {
    let resolved = layout.resolve(table).ok()?;
    if resolved.chart.is_some() {
        return None;
    }
    // Groups opened by hand, as setting each in turn on a new view keeps them.
    let mut expanded: Vec<(Vec<Scalar>, bool)> = Vec::new();
    for (path, open) in resolved.expanded {
        expanded.retain(|(p, _)| *p != path);
        expanded.push((path, open));
    }
    views.into_iter().find(|view| {
        view.load_version() == table.load_version()
            && view.config() == &resolved.config
            && view.expanded() == expanded.as_slice()
    })
}

/// Text that spreadsheets would run as a formula: it starts with `=`, `+`, `-`,
/// `@`, a tab or a carriage return.
fn formula_like(text: &str) -> bool {
    text.starts_with(['=', '+', '-', '@', '\t', '\r'])
}

fn exact_text(column: &Column<'_>, i: usize) -> String {
    let flagged = column.flags.is_some_and(|f| f.value(i) != flag::OK);
    if flagged {
        return column.text.value(i).to_owned();
    }
    let (values, _) = column.values_at(i);
    if values.is_null(i) {
        return String::new();
    }
    match values.data_type() {
        DataType::Float64 => {
            let v = values.as_primitive::<Float64Type>().value(i);
            if v.is_finite() {
                format!("{v:?}")
            } else {
                column.text.value(i).to_owned()
            }
        }
        DataType::Int64 => values.as_primitive::<Int64Type>().value(i).to_string(),
        DataType::Decimal128(_, scale) => exact_decimal(
            values.as_primitive::<Decimal128Type>().value(i),
            i32::from(*scale),
        ),
        DataType::Timestamp(..) => column.copy.map_or_else(
            || column.text.value(i).to_owned(),
            |c| c.value(i).to_owned(),
        ),
        DataType::Utf8 => values.as_string::<i32>().value(i).to_owned(),
        _ => column.text.value(i).to_owned(),
    }
}

fn key_texts(array: &ArrayRef, formatter: &Formatter) -> Vec<String> {
    match array.data_type() {
        DataType::Float64 => {
            let a = array.as_primitive::<Float64Type>();
            (0..a.len())
                .map(|i| {
                    if a.is_null(i) {
                        String::new()
                    } else {
                        format!("{:?}", a.value(i))
                    }
                })
                .collect()
        }
        DataType::Int64 => {
            let a = array.as_primitive::<Int64Type>();
            (0..a.len())
                .map(|i| {
                    if a.is_null(i) {
                        String::new()
                    } else {
                        a.value(i).to_string()
                    }
                })
                .collect()
        }
        DataType::Decimal128(_, scale) => {
            let a = array.as_primitive::<Decimal128Type>();
            (0..a.len())
                .map(|i| {
                    if a.is_null(i) {
                        String::new()
                    } else {
                        exact_decimal(a.value(i), i32::from(*scale))
                    }
                })
                .collect()
        }
        DataType::Timestamp(..) => formatter.timestamps_full(array),
        _ => formatter.texts(array),
    }
}

fn csv_text(text: &str) -> String {
    if formula_like(text) {
        format!("'{text}")
    } else {
        text.to_owned()
    }
}

/// Adds a line of `fields` to a CSV.
fn push_line(out: &mut String, fields: impl Iterator<Item = String>) {
    for (i, field) in fields.enumerate() {
        if i > 0 {
            out.push(',');
        }
        push_field(out, &field);
    }
    out.push('\n');
}

/// Adds `text` to a CSV line, quoted only when it holds a comma, a quote or a line
/// break.
fn push_field(line: &mut String, text: &str) {
    if text.contains([',', '"', '\n', '\r']) {
        line.push('"');
        line.push_str(&text.replace('"', "\"\""));
        line.push('"');
    } else {
        line.push_str(text);
    }
}

/// Adds row `i` of a flat view's column `values` to a CSV line as a frame's
/// exact text of it writes it: every digit of a number, full timestamps, text
/// as it is, guarded against running as a formula, and the display text of
/// what else is not a finite number. A flat view's cells carry no flags.
fn push_flat_cell(line: &mut String, values: &ArrayRef, i: usize, formatter: &Formatter) {
    use std::fmt::Write as _;
    if values.is_null(i) {
        return;
    }
    // Writing into a String cannot fail.
    let _ = match values.data_type() {
        DataType::Float64 => {
            let v = values.as_primitive::<Float64Type>().value(i);
            if v.is_finite() {
                write!(line, "{v:?}")
            } else {
                push_field(line, &formatter.float(v));
                Ok(())
            }
        }
        DataType::Int64 => write!(line, "{}", values.as_primitive::<Int64Type>().value(i)),
        DataType::Decimal128(_, scale) => {
            let v = values.as_primitive::<Decimal128Type>().value(i);
            push_field(line, &exact_decimal(v, i32::from(*scale)));
            Ok(())
        }
        DataType::Timestamp(_, zone) => {
            let v = values
                .as_primitive::<arrow_array::types::TimestampMicrosecondType>()
                .value(i);
            push_field(line, &formatter.timestamp_full(v, zone.is_some()));
            Ok(())
        }
        DataType::Utf8 => {
            let text = values.as_string::<i32>().value(i);
            if formula_like(text) {
                push_field(line, &csv_text(text));
            } else {
                push_field(line, text);
            }
            Ok(())
        }
        DataType::Boolean => {
            push_field(line, Formatter::boolean(values.as_boolean().value(i)));
            Ok(())
        }
        DataType::Date32 => {
            push_field(
                line,
                &formatter.date(values.as_primitive::<Date32Type>().value(i)),
            );
            Ok(())
        }
        _ => {
            push_field(line, &formatter.texts(&values.slice(i, 1))[0]);
            Ok(())
        }
    };
}

/// Writes the rows of a flat view from `start` on, as many as a step takes, after
/// the header if they are the first: from the table, each column's values
/// gathered for the step, and each cell written as a frame would have it,
/// without a frame's display text for every cell. Returns where the next step
/// starts, if rows are left.
fn flat_step(table: &Table, view: &View, start: usize, out: &mut String) -> Option<usize> {
    let (all, columns) = view.flat_rows(table).expect("a flat view");
    if start == 0 {
        push_line(out, columns.iter().map(|c| csv_text(&c.title)));
    }
    let end = (start + step_rows(columns.len())).min(all.len());
    let slots: Vec<usize> = all[start..end].iter().map(|&s| s as usize).collect();
    let arrays: Vec<ArrayRef> = columns
        .iter()
        .map(|c| table.column(c.column).to_arrow(&slots))
        .collect();
    for i in 0..slots.len() {
        for (c, (values, column)) in arrays.iter().zip(&columns).enumerate() {
            if c > 0 {
                out.push(',');
            }
            push_flat_cell(out, values, i, column.formatter);
        }
        out.push('\n');
    }
    (end < all.len()).then_some(end)
}

/// Writes the rows of a grouped view as [`flat_step`] does a flat one's.
fn grouped_step(
    table: &Table,
    layout: &Layout,
    view: &mut View,
    start: usize,
    out: &mut String,
) -> Option<usize> {
    let rows = view.num_rows(table);
    let columns = view.num_columns(table);
    let end = start + step_rows(columns);
    let frame = view.window(table, start..end, 0..columns);
    let read = Frame::read(&frame.batch);
    if start == 0 {
        let keys = layout
            .group_by
            .iter()
            .map(|g| csv_text(layout.titles.get(g).unwrap_or(g)));
        let values = read.columns.iter().map(|c| csv_text(&c.title));
        push_line(
            out,
            std::iter::once("level".to_owned())
                .chain(keys)
                .chain(values),
        );
    }
    let keys: Vec<Vec<String>> = read
        .groups
        .iter()
        .zip(&layout.group_by)
        .map(|(group, column)| {
            let formatter = view.column_formatter(table, column);
            let texts = key_texts(group, formatter.unwrap_or(&Formatter::default()));
            if matches!(group.data_type(), DataType::Utf8) {
                texts.iter().map(|t| csv_text(t)).collect()
            } else {
                texts
            }
        })
        .collect();
    for i in 0..frame.batch.num_rows() {
        let tree = &read.tree;
        let depth = usize::try_from(tree.depth.value(i)).unwrap_or(0);
        let keys = keys.iter().enumerate().map(|(level, texts)| {
            if level >= depth {
                String::new()
            } else if tree.kind.value(i) == "other" && level + 1 == depth {
                tree.label.value(i).to_owned()
            } else {
                texts[i].clone()
            }
        });
        let values = read.columns.iter().map(|c| {
            let text = exact_text(c, i);
            if matches!(c.values.data_type(), DataType::Utf8) {
                csv_text(&text)
            } else {
                text
            }
        });
        push_line(
            out,
            std::iter::once(depth.to_string()).chain(keys).chain(values),
        );
    }
    (end < rows).then_some(end)
}

/// A layout's view of a table as CSV, with every digit, written a step of rows at
/// a time so that its caller can answer others in between. A pivot writes a
/// `level` column (0 for the grand total) and one column per group level, then the
/// values. The file starts with a UTF-8 byte-order mark, which tells Excel the
/// encoding; without it Excel reads non-ASCII text in the system code page. Text
/// that would run as a formula in a spreadsheet is written with a leading
/// apostrophe.
pub struct CsvExport {
    layout: Layout,
    /// The load every step reads: rows of two loads are never mixed.
    load_version: u64,
    /// The view built for the export, once a step found no open one to read.
    built: Option<View>,
    /// The first row of the next step, or `None` once every row is written.
    next: Option<usize>,
}

impl CsvExport {
    /// An export of `layout` over `table`, whose load must be `load_version`, the
    /// one the screen shows, if it is given.
    ///
    /// # Errors
    ///
    /// Returns [`ExportError::Stale`] for another load.
    pub fn new(
        table: &Table,
        layout: Layout,
        load_version: Option<u64>,
    ) -> Result<Self, ExportError> {
        let current = table.load_version();
        match load_version {
            Some(shown) if shown != current => Err(ExportError::Stale { shown, current }),
            _ => Ok(Self {
                layout,
                load_version: current,
                built: None,
                next: Some(0),
            }),
        }
    }

    /// Writes the next rows, or returns `None` once every row is written. The step
    /// reads the one of the `open` views that shows the layout, which shows as it
    /// did before afterwards, or else builds a view, which later steps read.
    ///
    /// # Errors
    ///
    /// Returns an error if the layout does not fit the table, or the table has
    /// reloaded since the export began.
    pub fn step<'v>(
        &mut self,
        table: &Table,
        open: impl IntoIterator<Item = &'v mut View>,
    ) -> Result<Option<String>, ExportError> {
        let Some(start) = self.next else {
            return Ok(None);
        };
        if table.load_version() != self.load_version {
            return Err(ExportError::Reloaded);
        }
        let mut opened = match self.built {
            Some(_) => None,
            None => matching_view(open, table, &self.layout),
        };
        let view = match (&mut opened, &mut self.built) {
            (Some(view), _) => &mut **view,
            (None, Some(view)) => view,
            (None, built) => built.insert(view_of(table, &self.layout)?),
        };
        let mut out = String::new();
        if start == 0 {
            out.push('\u{feff}');
        }
        self.next = if view.is_grouped() {
            view.show_all(true);
            grouped_step(table, &self.layout, view, start, &mut out)
        } else {
            flat_step(table, view, start, &mut out)
        };
        if let Some(view) = opened {
            view.show_all(false);
        }
        Ok(Some(out))
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use arrow_array::Int64Array;
    use arrow_schema::{Field, Schema};
    use parallax_engine::TableOptions;

    use super::*;

    #[test]
    fn an_export_builds_a_view_only_when_no_open_one_shows_its_layout() {
        let schema = Arc::new(Schema::new(vec![Field::new("a", DataType::Int64, false)]));
        let rows = RecordBatch::try_new(
            Arc::clone(&schema),
            vec![Arc::new(Int64Array::from(vec![2, 1, 2]))],
        )
        .unwrap();
        let mut table = Table::new(&schema, TableOptions::default()).unwrap();
        table.load(&[rows]).unwrap();
        let layout = |group_by: &str| {
            Layout::from_json(&format!(
                r#"{{"group_by":["a"],"measures":[{{"aggregate":"count_all"}}]{group_by}}}"#
            ))
            .unwrap()
        };
        let mut open = view_of(&table, &layout("")).unwrap();
        for (extra, builds) in [("", false), (r#","expand_depth":1"#, true)] {
            let mut export = CsvExport::new(&table, layout(extra), None).unwrap();
            let file = export.step(&table, [&mut open]).unwrap().unwrap();
            assert_eq!(file, "\u{feff}level,a,count(*)\n0,,3\n1,1,1\n1,2,2\n");
            assert_eq!(export.built.is_some(), builds);
            assert_eq!(export.step(&table, [&mut open]).unwrap(), None);
        }
    }
}
