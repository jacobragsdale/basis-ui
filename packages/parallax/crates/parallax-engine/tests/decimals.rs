//! Decimals are held in a word each while every value fits, and widen when one
//! does not: what a view computes is the same either way.

use std::sync::Arc;

use arrow_array::cast::AsArray;
use arrow_array::types::Decimal128Type;
use arrow_array::{Array, ArrayRef, Decimal128Array, Int64Array, RecordBatch};
use arrow_schema::{DataType, Field, Schema};
use parallax_engine::view::Sort;
use parallax_engine::{
    Aggregate, Filter, FilterOp, Measure, Scalar, Table, TableOptions, View, ViewConfig,
};

fn batch(values: &[Option<i128>]) -> RecordBatch {
    batch_from(0, values)
}

/// `values`, keyed from `first` on.
fn batch_from(first: i64, values: &[Option<i128>]) -> RecordBatch {
    let schema = Arc::new(Schema::new(vec![
        Field::new("id", DataType::Int64, false),
        Field::new("amount", DataType::Decimal128(38, 2), true),
    ]));
    let ids: Vec<i64> = (first..first + values.len() as i64).collect();
    let amounts = Decimal128Array::from(values.to_vec())
        .with_precision_and_scale(38, 2)
        .unwrap();
    let columns: Vec<ArrayRef> = vec![Arc::new(Int64Array::from(ids)), Arc::new(amounts)];
    RecordBatch::try_new(schema, columns).unwrap()
}

fn table(values: &[Option<i128>]) -> Table {
    let b = batch(values);
    let mut t = Table::new(
        &b.schema(),
        TableOptions {
            primary_key: Some("id".into()),
            ..TableOptions::default()
        },
    )
    .unwrap();
    t.load(&[b]).unwrap();
    t
}

/// The amounts of a flat view's rows, in its order.
fn amounts(table: &Table, config: ViewConfig) -> Vec<Option<i128>> {
    let mut view = View::new(table, config).unwrap();
    let rows = view.num_rows(table);
    let batch = view.window(table, 0..rows, 0..2).batch;
    let column = batch.column_by_name("amount").unwrap();
    let column = column.as_primitive::<Decimal128Type>();
    (0..rows)
        .map(|i| column.is_valid(i).then(|| column.value(i)))
        .collect()
}

fn sorted() -> ViewConfig {
    ViewConfig {
        sort: vec![Sort {
            column: "amount".into(),
            descending: false,
        }],
        ..ViewConfig::default()
    }
}

fn filtered(op: FilterOp) -> ViewConfig {
    ViewConfig {
        filters: vec![Filter::new("amount", op)],
        ..sorted()
    }
}

const HUGE: i128 = i64::MAX as i128 * 1_000;

#[test]
fn values_that_fit_a_word_sort_filter_and_sum_as_wide_ones_do() {
    let narrow = table(&[Some(500), None, Some(-7), Some(i64::MAX as i128), Some(0)]);
    assert_eq!(
        amounts(&narrow, sorted()),
        [Some(-7), Some(0), Some(500), Some(i64::MAX as i128), None]
    );
    // A key no word holds lies past every value.
    assert_eq!(
        amounts(&narrow, filtered(FilterOp::Lt(Scalar::Decimal(HUGE)))),
        [Some(-7), Some(0), Some(500), Some(i64::MAX as i128)]
    );
    assert!(amounts(&narrow, filtered(FilterOp::Gt(Scalar::Decimal(HUGE)))).is_empty());
    assert_eq!(
        amounts(&narrow, filtered(FilterOp::Gt(Scalar::Decimal(-HUGE)))).len(),
        4
    );
    assert!(amounts(&narrow, filtered(FilterOp::Eq(Scalar::Decimal(HUGE)))).is_empty());
    assert_eq!(
        amounts(
            &narrow,
            filtered(FilterOp::In(vec![
                Scalar::Decimal(500),
                Scalar::Decimal(HUGE)
            ]))
        ),
        [Some(500)]
    );
}

#[test]
fn a_value_past_a_word_widens_the_column_in_place() {
    let mut t = table(&[Some(500), Some(-7)]);
    // An update by key past a word, then a new row.
    t.upsert(&[batch(&[Some(500), Some(HUGE)])]).unwrap();
    assert_eq!(amounts(&t, sorted()), [Some(500), Some(HUGE)]);
    let mut grand = View::new(
        &t,
        ViewConfig {
            measures: vec![Measure::new(Aggregate::Sum, "amount")],
            ..ViewConfig::default()
        },
    )
    .unwrap();
    assert_eq!(
        grand.cells(&t)[0].values,
        [parallax_engine::CellValue::Decimal(HUGE + 500)]
    );
    // A load whose first batch fits and whose next does not.
    let mut mixed = table(&[]);
    mixed
        .load(&[
            batch(&[Some(1), Some(2)]),
            batch_from(2, &[Some(3), Some(-HUGE)]),
        ])
        .unwrap();
    assert_eq!(
        amounts(&mixed, sorted()),
        [Some(-HUGE), Some(1), Some(2), Some(3)]
    );
}

#[test]
fn a_sum_that_reaches_the_least_128_bit_value_overflows_rather_than_trapping() {
    // Each half is a 38-digit decimal; their total is i128::MIN, past 38 digits,
    // and has no i128 absolute value.
    let half = i128::MIN / 2;
    let batch = RecordBatch::try_new(
        Arc::new(Schema::new(vec![
            Field::new("id", DataType::Int64, false),
            Field::new("amount", DataType::Decimal128(38, 0), true),
        ])),
        vec![
            Arc::new(Int64Array::from(vec![0, 1])),
            Arc::new(
                Decimal128Array::from(vec![Some(half), Some(half)])
                    .with_precision_and_scale(38, 0)
                    .unwrap(),
            ),
        ],
    )
    .unwrap();
    let mut t = Table::new(&batch.schema(), TableOptions::default()).unwrap();
    t.load(&[batch]).unwrap();
    let mut grand = View::new(
        &t,
        ViewConfig {
            measures: vec![Measure::new(Aggregate::Sum, "amount")],
            ..ViewConfig::default()
        },
    )
    .unwrap();
    assert_eq!(
        grand.cells(&t)[0].values,
        [parallax_engine::CellValue::Overflow]
    );
}

/// Rows keyed by id, in two groups, of `amounts` at scale 0.
fn grouped_batch(amounts: &[i128]) -> RecordBatch {
    let schema = Arc::new(Schema::new(vec![
        Field::new("id", DataType::Int64, false),
        Field::new("side", DataType::Utf8, false),
        Field::new("amount", DataType::Decimal128(38, 0), true),
    ]));
    let ids: Vec<i64> = (0..amounts.len() as i64).collect();
    let sides: Vec<&str> = (0..amounts.len())
        .map(|i| if i % 2 == 0 { "buy" } else { "sell" })
        .collect();
    let columns: Vec<ArrayRef> = vec![
        Arc::new(Int64Array::from(ids)),
        Arc::new(arrow_array::StringArray::from(sides)),
        Arc::new(
            Decimal128Array::from(amounts.iter().map(|&a| Some(a)).collect::<Vec<_>>())
                .with_precision_and_scale(38, 0)
                .unwrap(),
        ),
    ];
    RecordBatch::try_new(schema, columns).unwrap()
}

#[test]
fn sums_past_128_bits_are_exact_tallied_or_added_row_by_row_and_as_rows_leave() {
    let e37 = 10i128.pow(37);
    // 40 rows of 10^37 and 3 × 10^37 sum to 8 × 10^38, past i128 and 38 digits.
    let many: Vec<i128> = (0..40)
        .map(|i| if i % 4 < 2 { e37 } else { 3 * e37 })
        .collect();
    let mut t = Table::new(
        &grouped_batch(&many).schema(),
        TableOptions {
            primary_key: Some("id".into()),
            ..TableOptions::default()
        },
    )
    .unwrap();
    t.load(&[grouped_batch(&many)]).unwrap();
    let pivot = |measures: Vec<Measure>| ViewConfig {
        group_by: vec!["side".into()],
        measures,
        ..ViewConfig::default()
    };
    // A sum and a mean add up in flat arrays; a minimum beside them makes each
    // row add into its cell's states instead.
    let tallied = pivot(vec![
        Measure::new(Aggregate::Sum, "amount"),
        Measure::new(Aggregate::Mean, "amount"),
    ]);
    let row_by_row = pivot(vec![
        Measure::new(Aggregate::Sum, "amount"),
        Measure::new(Aggregate::Mean, "amount"),
        Measure::new(Aggregate::Min, "amount"),
        Measure::new(Aggregate::Variance, "amount"),
    ]);
    let values = |view: &mut View, t: &Table| -> Vec<Vec<parallax_engine::CellValue>> {
        view.cells(t)
            .into_iter()
            .map(|c| c.values[..2].to_vec())
            .collect()
    };
    let mut a = View::new(&t, tallied.clone()).unwrap();
    let mut b = View::new(&t, row_by_row.clone()).unwrap();
    use parallax_engine::CellValue::{Decimal, Float, Overflow};
    let expected = vec![Overflow, Float(2e37)];
    assert_eq!(values(&mut a, &t), vec![expected.clone(); 3]);
    assert_eq!(values(&mut b, &t), vec![expected; 3]);
    // A reload keeps five rows: the sums come back within 38 digits through
    // the rows removed from them.
    let few = &many[..5];
    let (_, change) = t.load(&[grouped_batch(few)]).unwrap();
    a.apply(&t, &change);
    b.apply(&t, &change);
    let fresh = values(&mut View::new(&t, tallied).unwrap(), &t);
    assert_eq!(values(&mut a, &t), fresh);
    assert_eq!(values(&mut b, &t), fresh);
    assert_eq!(values(&mut View::new(&t, row_by_row).unwrap(), &t), fresh);
    // The grand total, then buy and sell: 10^37 + 3 × 10^37 + 10^37, and
    // 10^37 + 3 × 10^37.
    assert_eq!(fresh[0], vec![Decimal(9 * e37), Float(1.8e37)]);
    assert_eq!(fresh[1][0], Decimal(5 * e37));
    assert_eq!(fresh[2], vec![Decimal(4 * e37), Float(2e37)]);
}
