//! Chart reduction: line/area M4 reduction, compare mode, histogram binning,
//! events thinning and ticks.

#![allow(missing_docs)]

use std::collections::BTreeMap;
use std::sync::Arc;

use arrow_array::{ArrayRef, Float64Array, RecordBatch, StringArray};
use arrow_schema::{DataType, Field, Schema};
use parallax_engine::chart::{
    ChartConfig, ChartData, ChartKind, ChartRequest, ChartView, MAX_EVENTS, PointColumns, XAxis,
};
use parallax_engine::{Table, TableOptions};

fn series_table(n: usize) -> Table {
    let x: Vec<f64> = (0..n).map(|i| i as f64).collect();
    let y: Vec<Option<f64>> = (0..n)
        .map(|i| (i != n / 2).then_some(100.0 + ((i % 17) as f64) - 8.0))
        .collect();
    let ev: Vec<Option<String>> = (0..n)
        .map(|i| (i % 5 == 0).then(|| format!("E{i}")))
        .collect();
    let batch = RecordBatch::try_new(
        Arc::new(Schema::new(vec![
            Field::new("x", DataType::Float64, false),
            Field::new("y", DataType::Float64, true),
            Field::new("ev", DataType::Utf8, true),
        ])),
        vec![
            Arc::new(Float64Array::from(x)) as ArrayRef,
            Arc::new(Float64Array::from(y)) as ArrayRef,
            Arc::new(StringArray::from(ev)) as ArrayRef,
        ],
    )
    .unwrap();
    let mut t = Table::new(&batch.schema(), TableOptions::default()).unwrap();
    t.load(&[batch]).unwrap();
    t
}

fn line_config() -> ChartConfig {
    ChartConfig {
        kind: ChartKind::Line,
        x: "x".into(),
        y: vec!["y".into()],
        series: None,
        filters: Vec::new(),
        axis: XAxis::Value,
        compare: false,
        events: None,
        points: PointColumns::default(),
        orders: BTreeMap::new(),
    }
}

#[test]
fn line_m4_bounds_points_and_keeps_null_breaks() {
    let t = series_table(10_000);
    let view = ChartView::new(&t, line_config()).unwrap();
    let reduced = view.reduce(
        &t,
        &ChartRequest {
            x: None,
            y: None,
            width: 200,
            height: 100,
        },
    );
    let ChartData::Series(series) = reduced.data else {
        panic!("expected series");
    };
    assert_eq!(series.len(), 1);
    let points = &series[0].1;
    // At most 4 points per pixel column + edge/break points.
    assert!(points.len() <= 200 * 4 + 16, "got {}", points.len());
    assert!(points.iter().any(|p| p.y.is_nan()), "null break preserved");
    assert!(!reduced.ticks.is_empty());
}

#[test]
fn compare_mode_rebases_series_to_percent_change() {
    let t = series_table(20);
    let view = ChartView::new(
        &t,
        ChartConfig {
            compare: true,
            ..line_config()
        },
    )
    .unwrap();
    let reduced = view.reduce(
        &t,
        &ChartRequest {
            x: None,
            y: None,
            width: 400,
            height: 200,
        },
    );
    let ChartData::Series(series) = reduced.data else {
        panic!("expected series");
    };
    let first = series[0].1.first().unwrap();
    assert!((first.y - 0.0).abs() < 1e-9);
}

#[test]
fn histogram_counts_all_rows_and_events_thin_to_cap() {
    let t = series_table(4_000);
    let hist = ChartView::new(
        &t,
        ChartConfig {
            kind: ChartKind::Histogram,
            y: Vec::new(),
            ..line_config()
        },
    )
    .unwrap();
    let reduced = hist.reduce(
        &t,
        &ChartRequest {
            x: None,
            y: None,
            width: 160,
            height: 100,
        },
    );
    let ChartData::Histogram { edges, counts } = reduced.data else {
        panic!("expected histogram");
    };
    assert_eq!(edges.len(), counts[0].1.len() + 1);
    assert_eq!(counts[0].1.iter().sum::<u64>(), 4_000);

    let ev = ChartView::new(
        &t,
        ChartConfig {
            events: Some("ev".into()),
            ..line_config()
        },
    )
    .unwrap();
    let reduced = ev.reduce(
        &t,
        &ChartRequest {
            x: None,
            y: None,
            width: 400,
            height: 200,
        },
    );
    assert_eq!(reduced.events_total, 800);
    assert_eq!(reduced.events.len(), MAX_EVENTS);
}
