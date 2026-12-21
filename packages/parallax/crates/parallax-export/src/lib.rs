//! CSV export of parallax views.
//!
//! Runs the layout through the same engine and formatter as the screen, streaming
//! rows in chunks with a UTF-8 BOM and formula-injection protection.

use std::io::Write;

use arrow_array::cast::AsArray;
use arrow_array::types::{Date32Type, Decimal128Type, Float64Type, Int64Type};
use arrow_array::{Array, ArrayRef, Int32Array, RecordBatch, StringArray, UInt8Array};
use arrow_schema::DataType;
use parallax_engine::format::{Formatter, exact_decimal};
use parallax_engine::view::{flag, meta, role};
use parallax_engine::{ConfigError, Scalar, Table, View};
use parallax_protocol::layout::{Layout, LayoutError};

const CHUNK_CELLS: usize = 200_000;

/// Rows read at a time for a view this wide.
fn chunk_rows(columns: usize) -> usize {
    (CHUNK_CELLS / columns.max(1)).max(100)
}

/// Access to a table that other threads may reload.
pub trait ReadTable {
    /// The guard of one read.
    type Guard<'a>: std::ops::Deref<Target = Table>
    where
        Self: 'a;

    /// Locks the table for reading.
    ///
    /// # Errors
    ///
    /// Returns a message if the table cannot be read.
    fn read(&self) -> Result<Self::Guard<'_>, String>;
}

impl ReadTable for Table {
    type Guard<'a> = &'a Table;

    fn read(&self) -> Result<&Table, String> {
        Ok(self)
    }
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
    /// The table could not be locked.
    #[error("{0}")]
    Read(String),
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
    /// Writing failed.
    #[error(transparent)]
    Io(#[from] std::io::Error),
}

/// What the exported file holds.
#[derive(Debug, Default)]
pub struct ExportSummary {
    /// Data rows written.
    pub rows: usize,
    /// Data columns written.
    pub columns: usize,
    /// Notes recorded during export.
    pub notes: Vec<String>,
}

/// Metadata identifying the dataset and load version being exported.
pub struct ExportSource {
    /// The dataset's name.
    pub dataset: String,
    /// When the source was read, as text.
    pub as_of: String,
    /// Expected table load version, or `None` for latest.
    pub load_version: Option<u64>,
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
    tree: Option<Tree<'a>>,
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
        let by_role = |r: &str| (0..schema.fields().len()).find(|&i| role_of(batch, i) == r);
        let tree = match (
            by_role(role::DEPTH),
            by_role(role::KIND),
            by_role(role::LABEL),
        ) {
            (Some(d), Some(k), Some(l)) => Some(Tree {
                depth: batch.column(d).as_primitive(),
                kind: batch.column(k).as_string(),
                label: batch.column(l).as_string(),
            }),
            _ => None,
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

/// The view an export reads, showing every group while it does: one open
/// already, such as a session's, which shows as before once the export ends,
/// or one built for the export.
struct ShowingAll<'v>(&'v mut View);

impl<'v> ShowingAll<'v> {
    /// Shows every group of `open`, or of a view of `layout` built into
    /// `built` when there is none.
    fn new(
        open: Option<&'v mut View>,
        built: &'v mut Option<View>,
        table: &Table,
        layout: &Layout,
    ) -> Result<Self, ExportError> {
        let view = match open {
            Some(view) => view,
            None => built.insert(view_of(table, layout)?),
        };
        view.show_all(true);
        Ok(Self(view))
    }
}

impl std::ops::Deref for ShowingAll<'_> {
    type Target = View;

    fn deref(&self) -> &View {
        self.0
    }
}

impl std::ops::DerefMut for ShowingAll<'_> {
    fn deref_mut(&mut self) -> &mut View {
        self.0
    }
}

impl Drop for ShowingAll<'_> {
    fn drop(&mut self) {
        self.0.show_all(false);
    }
}

/// The first of `views` that shows what an export of `layout` builds over
/// `table`: the layout's configuration and groups opened by hand, at the
/// table's load. An export handed it reads it rather than building another,
/// which for a pivot of a million rows takes a fifth of a second and tens of
/// megabytes; a view a session keeps caught up with its table equals one
/// built on it.
pub fn matching_view<'v>(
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

/// The table's load version, refusing one other than the load the screen shows.
fn check_load(table: &Table, source: &ExportSource) -> Result<u64, ExportError> {
    let current = table.load_version();
    match source.load_version {
        Some(shown) if shown != current => Err(ExportError::Stale { shown, current }),
        _ => Ok(current),
    }
}

fn read_at<T: ReadTable + ?Sized>(source: &T, version: u64) -> Result<T::Guard<'_>, ExportError> {
    let guard = source.read().map_err(ExportError::Read)?;
    if guard.load_version() == version {
        Ok(guard)
    } else {
        Err(ExportError::Reloaded)
    }
}

/// Text that spreadsheets would run as a formula: it starts with `=`, `+`, `-`,
/// `@`, a tab or a carriage return.
fn formula_like(text: &str) -> bool {
    text.starts_with(['=', '+', '-', '@', '\t', '\r'])
}

fn csv_field(text: &str) -> String {
    if text.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", text.replace('"', "\"\""))
    } else {
        text.to_owned()
    }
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

/// Adds `text` to a CSV line as [`csv_field`] writes it, quoted only when it
/// holds a comma, a quote or a line break.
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

/// Writes a flat view's CSV from the table: its rows a chunk at a time, each
/// column's values gathered for the chunk, and each cell written as a frame of
/// the chunk would have it, without a frame's display text for every cell.
fn write_flat_csv<T: ReadTable + ?Sized, W: Write>(
    tables: &T,
    version: u64,
    view: &View,
    out: &mut W,
) -> Result<(), ExportError> {
    let first = read_at(tables, version)?;
    let (all, columns) = view.flat_rows(&first).expect("a flat view");
    let rows = all.len();
    out.write_all("\u{feff}".as_bytes())?;
    let mut line = String::new();
    for (i, column) in columns.iter().enumerate() {
        if i > 0 {
            line.push(',');
        }
        push_field(&mut line, &csv_text(&column.title));
    }
    line.push('\n');
    out.write_all(line.as_bytes())?;
    drop(first);
    let chunk = chunk_rows(columns.len());
    for start in (0..rows).step_by(chunk) {
        let table = read_at(tables, version)?;
        let (all, _) = view.flat_rows(&table).expect("a flat view");
        let slots: Vec<usize> = all[start..(start + chunk).min(rows)]
            .iter()
            .map(|&s| s as usize)
            .collect();
        let arrays: Vec<ArrayRef> = columns
            .iter()
            .map(|c| table.column(c.column).to_arrow(&slots))
            .collect();
        drop(table);
        // A line at a time, as a writer that hands on chunks of a size expects.
        for i in 0..slots.len() {
            line.clear();
            for (c, (values, column)) in arrays.iter().zip(&columns).enumerate() {
                if c > 0 {
                    line.push(',');
                }
                push_flat_cell(&mut line, values, i, column.formatter);
            }
            line.push('\n');
            out.write_all(line.as_bytes())?;
        }
    }
    out.flush()?;
    Ok(())
}

/// Writes the layout's view of a table as CSV, with every digit. A pivot writes
/// a `level` column (0 for the grand total) and one column per group level, then
/// the values. The file starts with a UTF-8 byte-order mark, which tells Excel
/// the encoding; without it Excel reads non-ASCII text in the system code page.
/// Text that would run as a formula in a spreadsheet is written with a leading
/// apostrophe.
///
/// # Errors
///
/// Returns an error if the layout does not fit the table, the table reloads partway, or writing fails.
pub fn write_csv<T: ReadTable + ?Sized, W: Write>(
    tables: &T,
    layout: &Layout,
    source: &ExportSource,
    out: W,
) -> Result<ExportSummary, ExportError> {
    write_csv_with(tables, layout, source, out, (None, true))
}

/// Writes the CSV as [`write_csv`] does, reading `view` rather than building a
/// view of the layout: one that [`matching_view`] found for it. The view shows
/// every group while the export reads it, and as before after.
///
/// # Errors
///
/// As [`write_csv`].
pub fn write_csv_with_view<T: ReadTable + ?Sized, W: Write>(
    tables: &T,
    layout: &Layout,
    source: &ExportSource,
    view: &mut View,
    out: W,
) -> Result<ExportSummary, ExportError> {
    write_csv_with(tables, layout, source, out, (Some(view), true))
}

/// Writes the CSV as [`write_csv`] does, but a flat view's through frames too,
/// as every view's was written before flat views were read from the table: for
/// tests that the two write the same bytes.
///
/// # Errors
///
/// As [`write_csv`].
#[doc(hidden)]
pub fn write_csv_through_frames<T: ReadTable + ?Sized, W: Write>(
    tables: &T,
    layout: &Layout,
    source: &ExportSource,
    out: W,
) -> Result<ExportSummary, ExportError> {
    write_csv_with(tables, layout, source, out, (None, false))
}

fn write_csv_with<T: ReadTable + ?Sized, W: Write>(
    tables: &T,
    layout: &Layout,
    source: &ExportSource,
    mut out: W,
    (open, flat_from_table): (Option<&mut View>, bool),
) -> Result<ExportSummary, ExportError> {
    let first = tables.read().map_err(ExportError::Read)?;
    let version = check_load(&first, source)?;
    let mut built = None;
    let mut view = ShowingAll::new(open, &mut built, &first, layout)?;
    let rows = view.num_rows(&first);
    let columns = view.num_columns(&first);
    let grouped = view.is_grouped();
    if flat_from_table && !grouped {
        drop(first);
        write_flat_csv(tables, version, &view, &mut out)?;
        return Ok(ExportSummary {
            rows,
            columns,
            notes: Vec::new(),
        });
    }
    let key_formatters: Vec<Formatter> = layout
        .group_by
        .iter()
        .map(|g| {
            view.column_formatter(&first, g)
                .cloned()
                .unwrap_or_default()
        })
        .collect();
    drop(first);
    out.write_all("\u{feff}".as_bytes())?;
    let mut line = String::new();
    let chunk = chunk_rows(columns);
    for start in (0..rows.max(1)).step_by(chunk) {
        let table = read_at(tables, version)?;
        let frame = view.window(&table, start..start + chunk, 0..columns);
        drop(table);
        let read = Frame::read(&frame.batch);
        if start == 0 {
            let mut titles: Vec<String> = Vec::new();
            if grouped {
                titles.push("level".to_owned());
                titles.extend(
                    layout
                        .group_by
                        .iter()
                        .map(|g| layout.titles.get(g).unwrap_or(g).clone()),
                );
            }
            titles.extend(read.columns.iter().map(|c| c.title.clone()));
            writeln!(
                out,
                "{}",
                titles
                    .iter()
                    .map(|t| csv_field(&csv_text(t)))
                    .collect::<Vec<_>>()
                    .join(",")
            )?;
        }
        let keys: Vec<Vec<String>> = read
            .groups
            .iter()
            .zip(&key_formatters)
            .map(|(group, formatter)| {
                let texts = key_texts(group, formatter);
                if matches!(group.data_type(), DataType::Utf8) {
                    texts.iter().map(|t| csv_text(t)).collect()
                } else {
                    texts
                }
            })
            .collect();
        #[allow(clippy::needless_range_loop)]
        for i in 0..frame.batch.num_rows() {
            line.clear();
            let mut fields: Vec<String> =
                Vec::with_capacity(read.columns.len() + read.groups.len() + 1);
            if let Some(tree) = &read.tree {
                let depth = usize::try_from(tree.depth.value(i)).unwrap_or(0);
                fields.push(depth.to_string());
                for (level, texts) in keys.iter().enumerate() {
                    fields.push(if level >= depth {
                        String::new()
                    } else if tree.kind.value(i) == "other" && level + 1 == depth {
                        tree.label.value(i).to_owned()
                    } else {
                        texts[i].clone()
                    });
                }
            }
            fields.extend(read.columns.iter().map(|c| {
                let text = exact_text(c, i);
                if matches!(c.values.data_type(), DataType::Utf8) {
                    csv_text(&text)
                } else {
                    text
                }
            }));
            line.push_str(
                &fields
                    .iter()
                    .map(|f| csv_field(f))
                    .collect::<Vec<_>>()
                    .join(","),
            );
            writeln!(out, "{line}")?;
        }
    }
    out.flush()?;
    Ok(ExportSummary {
        rows,
        columns,
        notes: Vec::new(),
    })
}
