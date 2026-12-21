//! CSV exports read back as text.

#![allow(missing_docs)]

use std::sync::Arc;

use arrow_array::{ArrayRef, Decimal128Array, Float64Array, RecordBatch, StringArray};
use arrow_schema::{DataType, Field, Schema};
use parallax_engine::{Table, TableOptions};
use parallax_export::{ExportSource, write_csv};
use parallax_protocol::layout::Layout;

fn table(columns: Vec<(Field, ArrayRef)>) -> Table {
    let (fields, arrays): (Vec<Field>, Vec<ArrayRef>) = columns.into_iter().unzip();
    let batch = RecordBatch::try_new(Arc::new(Schema::new(fields)), arrays).unwrap();
    let mut table = Table::new(&batch.schema(), TableOptions::default()).unwrap();
    table.load(&[batch]).unwrap();
    table
}

fn texts(name: &str, values: &[&str]) -> (Field, ArrayRef) {
    let array = Arc::new(StringArray::from(values.to_vec()));
    (Field::new(name, DataType::Utf8, false), array)
}

fn floats(name: &str, values: &[f64]) -> (Field, ArrayRef) {
    let array = Arc::new(Float64Array::from(values.to_vec()));
    (Field::new(name, DataType::Float64, false), array)
}

/// The file's lines, after the byte-order mark Excel reads its encoding from.
fn lines(table: &Table, layout: &Layout) -> Vec<String> {
    let source = ExportSource {
        dataset: String::new(),
        as_of: String::new(),
        load_version: None,
    };
    let mut out = Vec::new();
    write_csv(table, layout, &source, &mut out).unwrap();
    let text = String::from_utf8(out).unwrap();
    let text = text.strip_prefix('\u{feff}').expect("a byte-order mark");
    text.lines().map(str::to_owned).collect()
}

#[test]
fn every_digit_is_written() {
    let notional = Decimal128Array::from(vec![12_345_678_901_234_567_890_i128, -5])
        .with_precision_and_scale(38, 2)
        .unwrap();
    let table = table(vec![
        (
            Field::new("notional", DataType::Decimal128(38, 2), false),
            Arc::new(notional),
        ),
        floats("rate", &[0.1 + 0.2, 1e300]),
    ]);
    assert_eq!(
        lines(&table, &Layout::default()),
        [
            "Notional,Rate",
            "123456789012345678.90,0.30000000000000004",
            "-0.05,1e300",
        ]
    );
}

#[test]
fn text_a_spreadsheet_would_run_is_guarded_and_a_negative_number_is_not() {
    let table = table(vec![
        texts("note", &["=1+1", "@sum", "+1", "-1", "plain"]),
        floats("pnl", &[-5.0, 2.0, 0.0, 1.0, 3.0]),
    ]);
    assert_eq!(
        lines(&table, &Layout::default())[1..],
        ["'=1+1,-5.0", "'@sum,2.0", "'+1,0.0", "'-1,1.0", "plain,3.0"]
    );
}

#[test]
fn a_comma_and_a_quote_stay_in_their_field() {
    let table = table(vec![texts("issuer", &["Acme, Inc", "The \"A\" notes"])]);
    assert_eq!(
        lines(&table, &Layout::default())[1..],
        ["\"Acme, Inc\"", "\"The \"\"A\"\" notes\""]
    );
}

#[test]
fn a_pivot_names_each_level_under_its_own_column() {
    let table = table(vec![
        texts("fund", &["A", "A", "B"]),
        texts("strategy", &["Carry", "Curve", "Carry"]),
        floats("mv", &[1.5, 2.0, 4.0]),
    ]);
    let layout = Layout::from_json(
        r#"{"group_by":["fund","strategy"],"measures":[{"aggregate":"count_all"},{"aggregate":"sum","column":"mv"}]}"#,
    )
    .unwrap();
    assert_eq!(
        lines(&table, &layout),
        [
            "level,fund,strategy,count(*),sum(mv)",
            "0,,,3,7.5",
            "1,A,,2,3.5",
            "2,A,Carry,1,1.5",
            "2,A,Curve,1,2.0",
            "1,B,,1,4.0",
            "2,B,Carry,1,4.0",
        ]
    );
}
