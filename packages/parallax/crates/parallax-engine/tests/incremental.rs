//! Views updated by change sets must equal views rebuilt from scratch.

mod common;

use std::collections::HashMap;
use std::sync::Arc;

use arrow_array::cast::AsArray;
use arrow_array::types::{Decimal128Type, Float64Type, Int64Type};
use arrow_array::{Array, ArrayRef, Decimal128Array, Float64Array, RecordBatch, StringArray};
use common::{Picker, positions};
use parallax_engine::{
    Aggregate, CellValue, Filter, FilterOp, GroupCell, Measure, Scalar, ShowAs, Table,
    TableOptions, View, ViewConfig,
};

fn table_from(batch: &RecordBatch) -> Table {
    Table::new(
        &batch.schema(),
        TableOptions {
            primary_key: Some("position_id".into()),
            ..TableOptions::default()
        },
    )
    .unwrap()
}

type Snapshot = HashMap<String, (i64, Vec<CellValue>)>;

fn snapshot(cells: Vec<GroupCell>) -> Snapshot {
    cells
        .into_iter()
        .map(|c| (format!("{:?}", (&c.path, &c.split)), (c.rows, c.values)))
        .collect()
}

/// Mutates a batch: some rows change values, some keys disappear, new keys appear.
fn mutate(batch: &RecordBatch, picker: &mut Picker, next_id: &mut i64) -> RecordBatch {
    let n = batch.num_rows();
    let keep: Vec<usize> = (0..n).filter(|_| !picker.chance(8)).collect();
    let extra: Vec<usize> = (0..n / 20).map(|_| picker.below(n)).collect();
    let rows: Vec<usize> = keep.iter().chain(&extra).copied().collect();
    let schema = batch.schema();
    let mut columns: Vec<ArrayRef> = Vec::new();
    for (c, field) in schema.fields().iter().enumerate() {
        let array = batch.column(c);
        let column: ArrayRef = match field.name().as_str() {
            "position_id" => {
                let ids = array.as_primitive::<Int64Type>();
                let mut out = Vec::with_capacity(rows.len());
                for (i, &r) in rows.iter().enumerate() {
                    if i < keep.len() {
                        out.push(ids.value(r));
                    } else {
                        *next_id += 1;
                        out.push(*next_id);
                    }
                }
                Arc::new(arrow_array::Int64Array::from(out))
            }
            "market_value_usd" | "daily_pnl_usd" => {
                let a = array.as_primitive::<Decimal128Type>();
                let values: Decimal128Array = rows
                    .iter()
                    .map(|&r| {
                        let v = a.value(r);
                        Some(if picker.chance(15) {
                            v + picker.below(1_000_000) as i128 - 500_000
                        } else {
                            v
                        })
                    })
                    .collect();
                Arc::new(values.with_data_type(field.data_type().clone()))
            }
            "beta" | "weight_in_fund" => {
                let a = array.as_primitive::<Float64Type>();
                let values: Float64Array = rows
                    .iter()
                    .map(|&r| {
                        if picker.chance(10) {
                            None
                        } else if picker.chance(15) {
                            Some(a.value(r) * 1.5 + 1e-9)
                        } else {
                            a.is_valid(r).then(|| a.value(r))
                        }
                    })
                    .collect();
                Arc::new(values)
            }
            "sector" => {
                let a = array.as_string::<i32>();
                let values: StringArray = rows
                    .iter()
                    .map(|&r| {
                        if picker.chance(5) {
                            Some(
                                picker
                                    .pick(&["Energy", "Utilities", "New Sector", "énergie"])
                                    .to_string(),
                            )
                        } else {
                            a.is_valid(r).then(|| a.value(r).to_owned())
                        }
                    })
                    .collect();
                Arc::new(values)
            }
            _ => arrow_select_take(array, &rows),
        };
        columns.push(column);
    }
    RecordBatch::try_new(schema, columns).unwrap()
}

fn arrow_select_take(array: &ArrayRef, rows: &[usize]) -> ArrayRef {
    let indices = arrow_array::UInt32Array::from_iter_values(rows.iter().map(|&r| r as u32));
    arrow_select::take::take(array.as_ref(), &indices, None).unwrap()
}

fn configs() -> Vec<ViewConfig> {
    let measures = vec![
        Measure::count_all(),
        Measure::new(Aggregate::Sum, "market_value_usd"),
        Measure::new(Aggregate::Sum, "beta"),
        Measure::new(Aggregate::Mean, "weight_in_fund"),
        Measure::new(Aggregate::Variance, "daily_pnl_usd"),
        Measure::new(Aggregate::StdDev, "beta"),
        Measure::new(Aggregate::Min, "market_value_usd"),
        Measure::new(Aggregate::Max, "beta"),
        Measure::new(Aggregate::Median, "daily_pnl_usd"),
        Measure::new(Aggregate::DistinctCount, "ticker"),
        Measure::new(Aggregate::First, "sector"),
        Measure::new(Aggregate::Last, "beta"),
        Measure::weighted_mean("beta", "market_value_usd"),
        Measure::new(Aggregate::Sum, "market_value_local").with_unit_column("currency"),
    ];
    vec![
        ViewConfig {
            measures: measures.clone(),
            ..ViewConfig::default()
        },
        ViewConfig {
            group_by: vec!["sector".into(), "fund".into()],
            measures: measures.clone(),
            ..ViewConfig::default()
        },
        ViewConfig {
            group_by: vec!["fund".into(), "strategy".into(), "ticker".into()],
            split_by: vec!["asset_class".into()],
            measures: measures.clone(),
            ..ViewConfig::default()
        },
        ViewConfig {
            group_by: vec!["sector".into()],
            split_by: vec!["long_short".into()],
            measures: measures.clone(),
            filters: vec![Filter::new("beta", FilterOp::IsNotNull)],
            ..ViewConfig::default()
        },
        // Text filters on a column whose reloads bring new strings, which the
        // filters' answers per dictionary code must take in, and which removed
        // rows carry in dictionaries of their own.
        ViewConfig {
            group_by: vec!["sector".into(), "fund".into()],
            measures: measures.clone(),
            filters: vec![
                Filter::new("sector", FilterOp::Contains("ER".into())).or_in(&["fund"]),
                Filter::new("sector", FilterOp::NotContains("util".into())),
            ],
            ..ViewConfig::default()
        },
        ViewConfig {
            group_by: vec!["fund".into()],
            measures: measures.clone(),
            filters: vec![Filter::new(
                "sector",
                FilterOp::In(vec![
                    Scalar::Utf8("New Sector".into()),
                    Scalar::Utf8("énergie".into()),
                    Scalar::Null,
                ]),
            )],
            ..ViewConfig::default()
        },
        ViewConfig {
            group_by: vec!["sector".into()],
            measures,
            filters: vec![
                Filter::new("sector", FilterOp::Gt(Scalar::Utf8("energy".into()))),
                Filter::new("sector", FilterOp::EndsWith("R".into())).or_in(&["ticker"]),
            ],
            ..ViewConfig::default()
        },
        // Running totals among siblings, sorted by another measure, with a
        // top-N's Other ending each run, down a column pivot too.
        ViewConfig {
            group_by: vec!["sector".into(), "fund".into()],
            split_by: vec!["long_short".into()],
            measures: vec![
                Measure::new(Aggregate::Sum, "market_value_usd"),
                Measure::new(Aggregate::Sum, "market_value_usd").show_as(ShowAs::RunningTotal),
                Measure::new(Aggregate::Sum, "beta").show_as(ShowAs::RunningTotal),
                Measure::new(Aggregate::Count, "beta").show_as(ShowAs::RunningTotal),
                Measure::count_all().show_as(ShowAs::RunningTotal),
                Measure::new(Aggregate::Sum, "market_value_local")
                    .with_unit_column("currency")
                    .show_as(ShowAs::RunningTotal),
            ],
            group_sort: parallax_engine::view::GroupSort {
                by: parallax_engine::view::GroupOrder::Measure(0),
                descending: true,
            },
            top_n: Some(parallax_engine::view::TopN {
                n: 4,
                measure: 0,
                largest: true,
                other: true,
            }),
            expand_depth: 1,
            ..ViewConfig::default()
        },
        // Grids grouped with their rows, all shown or only the outer groups.
        ViewConfig {
            group_by: vec!["sector".into(), "fund".into()],
            columns: vec![
                "position_id".into(),
                "ticker".into(),
                "market_value_usd".into(),
            ],
            sort: vec![parallax_engine::view::Sort {
                column: "market_value_usd".into(),
                descending: true,
            }],
            filters: vec![Filter::new("sector", FilterOp::NotContains("util".into()))],
            totals: vec![
                Measure::new(Aggregate::Sum, "market_value_usd"),
                Measure::new(Aggregate::DistinctCount, "ticker"),
            ],
            detail: true,
            expand_depth: 2,
            ..ViewConfig::default()
        },
        ViewConfig {
            group_by: vec!["fund".into()],
            detail: true,
            ..ViewConfig::default()
        },
    ]
}

#[test]
fn applied_changes_equal_a_rebuild() {
    for (seed, hostile) in [(11, false), (12, true)] {
        let mut batch = positions(3_000, 200, hostile, seed);
        let mut table = table_from(&batch);
        table.load(std::slice::from_ref(&batch)).unwrap();
        let mut views: Vec<View> = configs()
            .into_iter()
            .map(|c| View::new(&table, c).unwrap())
            .collect();
        let mut picker = Picker::new(seed);
        let mut next_id = 10_000_000;
        for round in 0..12 {
            batch = mutate(&batch, &mut picker, &mut next_id);
            let (report, change) = if picker.chance(30) {
                table.upsert(std::slice::from_ref(&batch)).unwrap()
            } else {
                table.load(std::slice::from_ref(&batch)).unwrap()
            };
            assert!(
                report.updated + report.inserted + report.deleted > 0,
                "round {round} changed nothing"
            );
            for (i, view) in views.iter_mut().enumerate() {
                view.apply(&table, &change);
                let mut fresh = View::new(&table, view.config().clone()).unwrap();
                // What a screen would show, every row and column of it.
                let rows = fresh.num_rows(&table);
                let columns = fresh.num_columns(&table);
                assert_eq!(
                    view.num_rows(&table),
                    rows,
                    "seed {seed} round {round} view {i}: rows"
                );
                assert_eq!(
                    view.window(&table, 0..rows, 0..columns).batch,
                    fresh.window(&table, 0..rows, 0..columns).batch,
                    "seed {seed} round {round} view {i}: window"
                );
                let applied = snapshot(view.cells(&table));
                let rebuilt = snapshot(fresh.cells(&table));
                assert_eq!(
                    applied.len(),
                    rebuilt.len(),
                    "seed {seed} round {round} view {i}: node count"
                );
                for (key, value) in &rebuilt {
                    assert_eq!(
                        applied.get(key),
                        Some(value),
                        "seed {seed} round {round} view {i} at {key:?}"
                    );
                }
                assert_eq!(view.load_version(), table.load_version());
            }
        }
    }
}

/// A first load's last rows are most of its table, which a view may build itself
/// again for rather than add one at a time: whichever each does, it shows what
/// one opened once the load ended does.
#[test]
fn a_view_open_while_a_first_load_grows_equals_one_opened_at_its_end() {
    let batch = positions(30_000, 200, true, 21);
    let mut table = table_from(&batch);
    let mut views: Vec<View> = Vec::new();
    for (from, to) in [
        (0, 2_000),
        (2_000, 12_000),
        (12_000, 14_000),
        (14_000, 30_000),
    ] {
        table.extend(&batch.slice(from, to - from)).unwrap();
        let change = table.publish().unwrap();
        if views.is_empty() {
            let open = |c| View::new(&table, c).unwrap();
            // Two more whose measures all add up in flat arrays, as most pivots'
            // do, the second grouped by a column whose keys do not pack.
            let sums = |by: &[&str], split: &[&str]| ViewConfig {
                group_by: by.iter().map(|c| (*c).to_owned()).collect(),
                split_by: split.iter().map(|c| (*c).to_owned()).collect(),
                measures: vec![
                    Measure::count_all(),
                    Measure::new(Aggregate::Sum, "market_value_usd"),
                ],
                expand_depth: 1,
                ..ViewConfig::default()
            };
            views = configs().into_iter().map(open).collect();
            views.push(open(sums(&["sector", "fund"], &["long_short"])));
            views.push(open(sums(&["fund", "beta"], &[])));
            continue;
        }
        for (i, view) in views.iter_mut().enumerate() {
            view.apply(&table, &change);
            let mut fresh = View::new(&table, view.config().clone()).unwrap();
            let rows = fresh.num_rows(&table);
            let columns = fresh.num_columns(&table);
            assert_eq!(view.num_rows(&table), rows, "view {i} at {to}: rows");
            assert_eq!(
                view.window(&table, 0..rows, 0..columns).batch,
                fresh.window(&table, 0..rows, 0..columns).batch,
                "view {i} at {to}: window"
            );
            assert_eq!(
                snapshot(view.cells(&table)),
                snapshot(fresh.cells(&table)),
                "view {i} at {to}: cells"
            );
        }
    }
}

/// A flat view finds a lazy total from its rows, where a pivot of no groups
/// keeps every value and takes each change to them: both must say the same.
#[test]
fn flat_totals_equal_the_grand_totals_a_pivot_keeps_up() {
    let aggregates = [
        Aggregate::Min,
        Aggregate::Max,
        Aggregate::Median,
        Aggregate::Percentile(0.95),
        Aggregate::DistinctCount,
        Aggregate::First,
        Aggregate::Last,
    ];
    let mut batch = positions(2_000, 200, true, 21);
    let mut table = table_from(&batch);
    table.load(std::slice::from_ref(&batch)).unwrap();
    let mut pairs: Vec<(View, View)> = Vec::new();
    for aggregate in aggregates {
        let mut measures: Vec<Measure> = ["market_value_usd", "beta", "position_id"]
            .into_iter()
            .map(|column| Measure::new(aggregate.clone(), column))
            .collect();
        if !matches!(aggregate, Aggregate::Median | Aggregate::Percentile(_)) {
            measures.extend(["sector", "as_of_date"].map(|c| Measure::new(aggregate.clone(), c)));
        }
        measures.push(
            Measure::new(aggregate.clone(), "market_value_local").with_unit_column("currency"),
        );
        // A sum beside them takes the path that reads each row's inputs.
        measures.push(Measure::new(Aggregate::Sum, "weight_in_fund"));
        for filters in [
            Vec::new(),
            vec![Filter::new("sector", FilterOp::Contains("er".into()))],
            vec![Filter::new(
                "currency",
                FilterOp::Eq(Scalar::Utf8("EUR".into())),
            )],
            vec![Filter::new(
                "sector",
                FilterOp::Eq(Scalar::Utf8("none".into())),
            )],
        ] {
            let view = |config| View::new(&table, config).unwrap();
            let flat = view(ViewConfig {
                totals: measures.clone(),
                filters: filters.clone(),
                ..ViewConfig::default()
            });
            let pivot = view(ViewConfig {
                measures: measures.clone(),
                filters,
                ..ViewConfig::default()
            });
            pairs.push((flat, pivot));
        }
    }
    let mut picker = Picker::new(21);
    let mut next_id = 10_000_000;
    for round in 0..6 {
        for (flat, pivot) in &mut pairs {
            assert_eq!(
                flat.totals(&table),
                pivot.cells(&table)[0].values,
                "round {round}: {:?}",
                flat.config()
            );
        }
        batch = mutate(&batch, &mut picker, &mut next_id);
        let (_, change) = table.load(std::slice::from_ref(&batch)).unwrap();
        for (flat, pivot) in &mut pairs {
            flat.apply(&table, &change);
            pivot.apply(&table, &change);
        }
    }
}

#[test]
fn a_refused_load_leaves_the_table_and_views_unchanged() {
    let batch = positions(500, 100, false, 13);
    let mut table = table_from(&batch);
    table.load(std::slice::from_ref(&batch)).unwrap();
    let mut view = View::new(
        &table,
        ViewConfig {
            group_by: vec!["fund".into()],
            measures: vec![Measure::new(Aggregate::Sum, "market_value_usd")],
            ..ViewConfig::default()
        },
    )
    .unwrap();
    let before = snapshot(view.cells(&table));
    let version = table.load_version();
    // A duplicate key anywhere refuses the whole load.
    let mut ids: Vec<i64> = batch
        .column(0)
        .as_primitive::<Int64Type>()
        .values()
        .to_vec();
    ids[400] = ids[3];
    let mut columns = batch.columns().to_vec();
    columns[0] = Arc::new(arrow_array::Int64Array::from(ids));
    let bad = RecordBatch::try_new(batch.schema(), columns).unwrap();
    assert!(table.load(&[bad]).is_err());
    assert_eq!(table.load_version(), version);
    assert_eq!(table.num_rows(), 500);
    let mut fresh = View::new(&table, view.config().clone()).unwrap();
    assert_eq!(snapshot(fresh.cells(&table)), before);
    assert_eq!(snapshot(view.cells(&table)), before);
}
