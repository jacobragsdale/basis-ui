//! CSV export of parallax views.
//!
//! Runs the layout through the same engine and formatter as the screen, streaming
//! rows in chunks with a UTF-8 BOM and formula-injection protection.

use std::io::Write;

use arrow_array::cast::AsArray;
use arrow_array::types::{Decimal128Type, Float64Type, Int64Type};
use arrow_array::{Array, ArrayRef, Int32Array, RecordBatch, StringArray, UInt8Array};
use arrow_schema::DataType;
use parallax_engine::format::{Formatter, exact_decimal};
use parallax_engine::view::{flag, meta, role};
use parallax_engine::{ConfigError, Table, View};
use parallax_protocol::layout::{Layout, LayoutError};

const CHUNK_CELLS: usize = 200_000;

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
                    text: batch.column(part(role::TEXT, index)?).as_string(),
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

fn view_of(table: &Table, layout: &Layout) -> Result<View, ExportError> {
    let resolved = layout.resolve(table)?;
    let mut view = View::new(table, resolved.config)?;
    for (path, expanded) in resolved.expanded {
        view.set_expanded(path, expanded);
    }
    view.show_all(true);
    Ok(view)
}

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

/// Writes the layout's view of a table as CSV with a UTF-8 BOM and formula-injection protection.
///
/// # Errors
///
/// Returns an error if the layout does not fit the table, the table reloads partway, or writing fails.
pub fn write_csv<T: ReadTable + ?Sized, W: Write>(
    tables: &T,
    layout: &Layout,
    source: &ExportSource,
    mut out: W,
) -> Result<ExportSummary, ExportError> {
    let first = tables.read().map_err(ExportError::Read)?;
    let version = check_load(&first, source)?;
    let mut view = view_of(&first, layout)?;
    let rows = view.num_rows(&first);
    let columns = view.num_columns(&first);
    let grouped = view.is_grouped();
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn csv_fields_are_quoted_only_when_needed() {
        assert_eq!(csv_field("Atlas"), "Atlas");
        assert_eq!(csv_field("Cedar, Inc."), "\"Cedar, Inc.\"");
        assert_eq!(csv_field("say \"hi\""), "\"say \"\"hi\"\"\"");
    }

    #[test]
    fn text_that_looks_like_a_formula_stays_text() {
        assert_eq!(csv_text("=HYPERLINK(\"x\")"), "'=HYPERLINK(\"x\")");
        assert_eq!(csv_text("+1"), "'+1");
        assert_eq!(csv_text("-5 bps"), "'-5 bps");
        assert_eq!(csv_text("@SUM(A1)"), "'@SUM(A1)");
        assert_eq!(csv_text("Atlas"), "Atlas");
    }
}
