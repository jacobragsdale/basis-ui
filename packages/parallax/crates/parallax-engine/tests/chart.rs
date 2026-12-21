//! Chart reduction: line/area M4 reduction, compare mode, histogram binning,
//! events thinning and ticks.

#![allow(missing_docs)]

use std::collections::BTreeMap;
use std::sync::Arc;

use arrow_array::{ArrayRef, Float64Array, RecordBatch, StringArray, TimestampMicrosecondArray};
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
        zone: None,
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

/// A chart's axis labels over `from` to `to`, a time each as New York's clocks
/// read it with the offset after the second, on a plot `width` pixels wide.
fn time_labels(from: &str, to: &str, width: u32) -> Vec<String> {
    let micros = |text: &str| {
        let zoned: jiff::Zoned = format!("{text}[America/New_York]").parse().unwrap();
        zoned.timestamp().as_microsecond()
    };
    labels(vec![micros(from), micros(to)], Some("UTC"), width)
}

/// The axis labels of a chart of rows at the `times`, in microseconds.
fn labels(times: Vec<i64>, zone: Option<&str>, width: u32) -> Vec<String> {
    labels_in(times, zone, width, None)
}

/// The same, of an x column whose format names the zone `shown`.
fn labels_in(times: Vec<i64>, zone: Option<&str>, width: u32, shown: Option<&str>) -> Vec<String> {
    let y = Float64Array::from(vec![1.0; times.len()]);
    let x = TimestampMicrosecondArray::from(times).with_timezone_opt(zone);
    let batch = RecordBatch::try_from_iter([
        ("x", Arc::new(x) as ArrayRef),
        ("y", Arc::new(y) as ArrayRef),
    ])
    .unwrap();
    let mut table = Table::new(&batch.schema(), TableOptions::default()).unwrap();
    table.load(&[batch]).unwrap();
    let config = ChartConfig {
        zone: shown.map(str::to_owned),
        ..line_config()
    };
    let view = ChartView::new(&table, config).unwrap();
    let request = ChartRequest {
        x: None,
        y: None,
        width,
        height: 100,
    };
    let ticks = view.reduce(&table, &request).ticks;
    assert!(ticks.is_sorted_by(|a, b| a.x < b.x));
    ticks.into_iter().map(|t| t.label).collect()
}

#[test]
fn a_trading_day_is_labelled_at_every_width() {
    let day = |width| time_labels("2026-11-03T08:00", "2026-11-03T17:30", width);
    assert_eq!(day(100), ["12:00"]);
    assert_eq!(day(200), ["12:00"]);
    assert_eq!(day(300), ["08:00", "12:00", "16:00"]);
    assert_eq!(day(400), ["09:00", "12:00", "15:00"]);
    assert_eq!(day(600), ["08:00", "10:00", "12:00", "14:00", "16:00"]);
    assert_eq!(day(1_000).len(), 10, "every hour");

    let session = |width| time_labels("2026-11-03T09:30", "2026-11-03T16:00", width);
    assert_eq!(session(100), ["12:00"]);
    assert_eq!(session(200), ["12:00", "16:00"]);
    assert_eq!(session(300), ["12:00", "15:00"]);
    assert_eq!(session(400), ["10:00", "12:00", "14:00", "16:00"]);
    assert_eq!(session(800).len(), 7, "every hour");
    assert_eq!(session(1_400).len(), 14, "every half hour");
}

#[test]
fn a_whole_day_and_three_are_labelled_from_midnight() {
    let day = |width| time_labels("2026-11-03T00:00", "2026-11-04T00:00", width);
    assert_eq!(day(200), ["Nov 3", "12:00", "Nov 4"]);
    assert_eq!(day(400), ["Nov 3", "06:00", "12:00", "18:00", "Nov 4"]);
    assert_eq!(day(600)[..3], ["Nov 3", "04:00", "08:00"]);
    assert_eq!(day(800)[..3], ["Nov 3", "03:00", "06:00"]);
    assert_eq!(day(1_200)[..3], ["Nov 3", "02:00", "04:00"]);

    let days = |width| time_labels("2026-11-03T09:00", "2026-11-06T09:00", width);
    assert_eq!(days(300), ["Nov 4", "Nov 5", "Nov 6"]);
    assert_eq!(
        days(600),
        ["12:00", "Nov 4", "12:00", "Nov 5", "12:00", "Nov 6"]
    );
    assert_eq!(days(1_200)[..4], ["12:00", "18:00", "Nov 4", "06:00"]);
}

#[test]
fn hour_steps_read_the_clock_on_the_days_it_changes() {
    // 02:00 to 03:00 does not happen on March 8, 2026.
    let spring = |width| time_labels("2026-03-08T00:00", "2026-03-09T00:00", width);
    assert_eq!(spring(400), ["Mar 8", "06:00", "12:00", "18:00", "Mar 9"]);
    assert_eq!(spring(600)[..3], ["Mar 8", "04:00", "08:00"]);
    assert_eq!(spring(800)[..3], ["Mar 8", "03:00", "06:00"]);
    assert_eq!(spring(1_200)[..3], ["Mar 8", "04:00", "06:00"]);
    // 01:00 to 02:00 happens twice on November 1, 2026.
    let autumn = |width| time_labels("2026-11-01T00:00", "2026-11-02T00:00", width);
    assert_eq!(autumn(500), ["Nov 1", "06:00", "12:00", "18:00", "Nov 2"]);
    assert_eq!(autumn(1_300)[..3], ["Nov 1", "02:00", "04:00"]);
    let hours = time_labels("2026-11-01T00:00", "2026-11-01T04:00", 500);
    assert_eq!(
        hours,
        ["Nov 1", "01:00", "01:00", "02:00", "03:00", "04:00"]
    );
    // Three days either side of a change keep to the clock.
    let days = time_labels("2026-10-31T00:00", "2026-11-03T00:00", 700);
    assert_eq!(days[2..], ["Nov 1", "12:00", "Nov 2", "12:00", "Nov 3"]);
}

#[test]
fn an_axis_of_instants_reads_in_the_zone_its_columns_format_names() {
    // 12:00 to 18:00 in London on November 3, 2026, 07:00 to 13:00 in New York.
    let noon = 1_793_707_200_000_000;
    let times = vec![noon, noon + 6 * 3_600_000_000];
    let read = |zone: Option<&str>| labels_in(times.clone(), Some("UTC"), 300, zone);
    assert_eq!(
        read(Some("Europe/London")),
        ["12:00", "14:00", "16:00", "18:00"]
    );
    assert_eq!(read(None), ["08:00", "10:00", "12:00"]);
}

#[test]
fn a_wall_clock_axis_reads_as_its_values_do() {
    // 09:30 and 16:00 on November 3, 2026, with no zone.
    let open = 1_793_698_200_000_000;
    let times = vec![open, open + 6 * 3_600_000_000 + 1_800_000_000];
    assert_eq!(
        labels(times, None, 400),
        ["10:00", "12:00", "14:00", "16:00"]
    );
}
