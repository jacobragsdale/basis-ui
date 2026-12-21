//! A flat view whose sort alone changes keeps which rows pass, its totals and
//! its domains, and orders the rows again: `reformat` takes the change, and the
//! view then shows what one built from scratch would, its totals and domains
//! included, over columns of every type with a filter and a search applied.

mod common;

use std::collections::BTreeMap;
use std::sync::Arc;

use arrow_array::{Array, ArrayRef, BooleanArray, RecordBatch, TimestampMicrosecondArray};
use arrow_schema::{DataType, Field, Schema};
use common::{engine_table, positions};
use parallax_engine::view::Sort;
use parallax_engine::{
    Aggregate, Filter, FilterOp, Measure, Order, Scalar, Table, View, ViewConfig,
};

/// Positions, hostile values and nulls included, with columns of booleans and of
/// instants, a third and a fifth of them null, so that every type the engine
/// holds is there.
fn table() -> Table {
    let batch = positions(3_000, 150, true, 7);
    let flags: BooleanArray = (0..batch.num_rows())
        .map(|i| (i % 3 != 0).then_some(i % 7 < 3))
        .collect();
    let updated: TimestampMicrosecondArray = (0..batch.num_rows() as i64)
        .map(|i| (i % 5 != 0).then_some(1_780_000_000_000_000 + i * 7_919 % 1_000 * 60_000_000))
        .collect();
    let updated = updated.with_timezone("UTC");
    let mut fields: Vec<Field> = batch
        .schema()
        .fields()
        .iter()
        .map(|f| f.as_ref().clone())
        .collect();
    fields.push(Field::new("flagged", DataType::Boolean, true));
    fields.push(Field::new(
        "last_updated",
        updated.data_type().clone(),
        true,
    ));
    let mut columns: Vec<ArrayRef> = batch.columns().to_vec();
    columns.push(Arc::new(flags));
    columns.push(Arc::new(updated));
    engine_table(&RecordBatch::try_new(Arc::new(Schema::new(fields)), columns).unwrap())
}

/// A column of each type: integer, double, decimal, text, date, timestamp and
/// boolean.
const TYPED: [&str; 7] = [
    "position_id",
    "beta",
    "market_value_usd",
    "credit_rating",
    "as_of_date",
    "last_updated",
    "flagged",
];

fn sort(column: &str, descending: bool) -> Sort {
    Sort {
        column: column.into(),
        descending,
    }
}

/// Filtered by a value and searched across columns, with totals and the
/// domains of a column of each type.
fn base() -> ViewConfig {
    ViewConfig {
        filters: vec![
            Filter::new("beta", FilterOp::Gt(Scalar::Float64(-0.5))),
            Filter::new("ticker", FilterOp::Contains("a".into())).or_in(&["industry", "sector"]),
        ],
        totals: vec![
            Measure::new(Aggregate::Sum, "market_value_usd"),
            Measure::new(Aggregate::Max, "beta"),
            Measure::new(Aggregate::Count, "credit_rating"),
        ],
        domains: TYPED.map(String::from).to_vec(),
        ..ViewConfig::default()
    }
}

/// Each column of every type sorted both ways, then by two columns, and by a
/// text column under an order of its own.
fn sorts() -> Vec<ViewConfig> {
    let mut out = Vec::new();
    for column in TYPED {
        for descending in [false, true] {
            out.push(ViewConfig {
                sort: vec![sort(column, descending)],
                ..base()
            });
        }
    }
    out.push(ViewConfig {
        sort: vec![sort("sector", true), sort("beta", false)],
        ..base()
    });
    out.push(ViewConfig {
        sort: vec![sort("credit_rating", false), sort("last_updated", true)],
        orders: BTreeMap::from([("credit_rating".into(), Order::Rating)]),
        ..base()
    });
    out.push(base());
    out
}

/// Every row and column a screen would show, with the totals and domains rows.
fn shown(
    view: &mut View,
    table: &Table,
) -> (RecordBatch, Option<RecordBatch>, Option<RecordBatch>) {
    let rows = view.num_rows(table);
    let columns = view.num_columns(table);
    (
        view.window(table, 0..rows, 0..columns).batch,
        view.totals_window(table, 0..columns),
        view.domains_window(table, 0..columns),
    )
}

#[test]
fn a_new_sort_keeps_the_rows_totals_and_domains_and_equals_a_rebuild() {
    let table = table();
    let mut view = View::new(&table, base()).unwrap();
    let (_, totals, domains) = shown(&mut view, &table);
    assert!(totals.is_some() && domains.is_some());
    let filtered = view.num_rows(&table);
    assert!(
        filtered > 100 && filtered < table.num_rows(),
        "the filters keep some rows: {filtered}"
    );
    for config in sorts() {
        assert!(view.reformat(&table, &config).unwrap(), "{:?}", config.sort);
        let mut fresh = View::new(&table, config.clone()).unwrap();
        let kept = shown(&mut view, &table);
        assert!(kept == shown(&mut fresh, &table), "{:?}", config.sort);
        let (rows, kept_totals, kept_domains) = kept;
        assert_eq!(rows.num_rows(), filtered);
        assert_eq!(kept_totals, totals);
        assert_eq!(kept_domains, domains);
    }
}

#[test]
fn a_new_sort_with_new_columns_totals_and_domains_equals_a_rebuild() {
    let table = table();
    let mut view = View::new(&table, base()).unwrap();
    let config = ViewConfig {
        columns: vec!["ticker".into(), "beta".into(), "flagged".into()],
        sort: vec![sort("flagged", true), sort("ticker", false)],
        totals: vec![Measure::new(Aggregate::Min, "beta")],
        domains: vec!["beta".into(), "ticker".into()],
        ..base()
    };
    assert!(view.reformat(&table, &config).unwrap());
    let mut fresh = View::new(&table, config).unwrap();
    assert_eq!(shown(&mut view, &table), shown(&mut fresh, &table));
}

#[test]
fn a_sort_that_cannot_compile_is_refused_and_changes_nothing() {
    let table = table();
    let mut view = View::new(&table, base()).unwrap();
    let before = shown(&mut view, &table);
    for bad in [
        ViewConfig {
            sort: vec![sort("no_such_column", false)],
            ..base()
        },
        ViewConfig {
            sort: vec![sort("ticker", false)],
            orders: BTreeMap::from([("ticker".into(), Order::By("no_such_column".into()))]),
            ..base()
        },
        ViewConfig {
            sort: vec![sort("ticker", false)],
            domains: vec!["no_such_column".into()],
            ..base()
        },
    ] {
        assert!(view.reformat(&table, &bad).is_err(), "{:?}", bad.sort);
        assert_eq!(view.config(), &base());
        assert_eq!(shown(&mut view, &table), before);
    }
}

#[test]
fn a_new_filter_with_a_new_sort_is_left_to_a_rebuild() {
    let table = table();
    let mut view = View::new(&table, base()).unwrap();
    let mut config = ViewConfig {
        sort: vec![sort("beta", true)],
        ..base()
    };
    config.filters.pop();
    assert!(!view.reformat(&table, &config).unwrap());
    assert_eq!(view.config(), &base());
}
