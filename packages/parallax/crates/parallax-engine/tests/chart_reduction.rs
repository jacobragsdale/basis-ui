//! Charts reduced to the screen, checked against the full data.

#![allow(missing_docs)]

use std::sync::Arc;

use arrow_array::{ArrayRef, Float64Array, RecordBatch};
use arrow_schema::{DataType, Field, Schema};
use parallax_engine::chart::{
    ChartConfig, ChartData, ChartKind, ChartRequest, ChartView, Point, PointColumns, XAxis,
};
use parallax_engine::{Table, TableOptions};
use proptest::prelude::*;

fn table(x: &[f64], y: &[Option<f64>]) -> Table {
    let batch = RecordBatch::try_new(
        Arc::new(Schema::new(vec![
            Field::new("x", DataType::Float64, false),
            Field::new("y", DataType::Float64, true),
        ])),
        vec![
            Arc::new(Float64Array::from(x.to_vec())) as ArrayRef,
            Arc::new(Float64Array::from(y.to_vec())) as ArrayRef,
        ],
    )
    .unwrap();
    let mut table = Table::new(&batch.schema(), TableOptions::default()).unwrap();
    table.load(&[batch]).unwrap();
    table
}

fn line(axis: XAxis) -> ChartConfig {
    ChartConfig {
        kind: ChartKind::Line,
        x: "x".into(),
        y: vec!["y".into()],
        series: None,
        filters: Vec::new(),
        axis,
        compare: false,
        events: None,
        points: PointColumns::default(),
        orders: std::collections::BTreeMap::new(),
        zone: None,
    }
}

/// The engine's pixel column of `x`, as the renderer computes it.
fn column(x: f64, from: f64, to: f64, width: u32) -> i64 {
    if x < from {
        return -1;
    }
    if x > to {
        return i64::from(width);
    }
    (((x - from) / (to - from) * f64::from(width)).floor() as i64).min(i64::from(width) - 1)
}

/// The lowest and highest y a polyline reaches in each pixel column: its points
/// there, and where its segments cross the column's edges. A NaN y breaks the
/// line.
fn coverage(points: &[(f64, f64)], from: f64, to: f64, width: u32) -> Vec<Option<(f64, f64)>> {
    let mut out: Vec<Option<(f64, f64)>> = vec![None; width as usize];
    let mut reach = |c: i64, y: f64| {
        if c >= 0 && c < i64::from(width) {
            let slot = &mut out[c as usize];
            *slot = Some(slot.map_or((y, y), |(lo, hi)| (lo.min(y), hi.max(y))));
        }
    };
    for &(x, y) in points {
        if !y.is_nan() {
            reach(column(x, from, to, width), y);
        }
    }
    for pair in points.windows(2) {
        let ((ax, ay), (bx, by)) = (pair[0], pair[1]);
        if ay.is_nan() || by.is_nan() {
            continue;
        }
        let (ca, cb) = (column(ax, from, to, width), column(bx, from, to, width));
        for k in ca + 1..=cb {
            let edge = from + (to - from) * k as f64 / f64::from(width);
            let y = if bx == ax {
                ay
            } else {
                ay + (by - ay) * ((edge - ax) / (bx - ax))
            };
            reach(k - 1, y);
            reach(k, y);
        }
    }
    out
}

/// Three runs of four points at most, less the two the middle one leaves out,
/// and a break before each.
const POINTS_PER_COLUMN: usize = 13;

/// Where a line breaks: the pixel columns of the values either side of each gap,
/// once for all the gaps within one column.
fn broken(
    points: &[(f64, f64)],
    from: f64,
    to: f64,
    width: u32,
) -> Vec<(Option<i64>, Option<i64>)> {
    let at = |p: Option<&(f64, f64)>| p.map(|p| column(p.0, from, to, width));
    let mut out: Vec<_> = (0..points.len())
        .filter(|&i| points[i].1.is_nan())
        .map(|i| {
            (
                i.checked_sub(1).and_then(|b| at(points.get(b))),
                at(points.get(i + 1)),
            )
        })
        .collect();
    out.dedup();
    out
}

fn reduced(view: &ChartView, table: &Table, request: &ChartRequest) -> Vec<Point> {
    match view.reduce(table, request).data {
        ChartData::Series(mut series) => series.remove(0).1,
        other => panic!("not a series: {other:?}"),
    }
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(400))]

    #[test]
    fn m4_lines_cover_the_same_pixels_as_every_point(
        rows in prop::sample::select(vec![0.3, 0.5, 0.9]).prop_flat_map(|present| {
            prop::collection::vec((0u16..300, prop::option::weighted(present, -1_000.0f64..1_000.0)), 1..400)
        }),
        width in 1u32..120,
        window in prop::option::of((0u16..300, 1u16..300)),
    ) {
        let x: Vec<f64> = rows.iter().map(|r| f64::from(r.0) / 3.0).collect();
        let y: Vec<Option<f64>> = rows.iter().map(|r| r.1).collect();
        let t = table(&x, &y);
        let view = ChartView::new(&t, line(XAxis::Value)).unwrap();
        let request = ChartRequest {
            x: window.map(|(a, span)| (f64::from(a) / 3.0, f64::from(a + span) / 3.0)),
            y: None,
            width,
            height: 100,
        };
        let (from, to) = view.reduce(&t, &request).x;
        // Every point in series order, by x and then insertion, with the nearest
        // point on each side of the range.
        let mut all: Vec<(f64, f64)> = x.iter().zip(&y).map(|(&x, y)| (x, y.unwrap_or(f64::NAN))).collect();
        all.sort_by(|a, b| a.0.total_cmp(&b.0));
        let start = all.partition_point(|p| p.0 < from).saturating_sub(1);
        let end = (all.partition_point(|p| p.0 <= to) + 1).min(all.len());
        // Missing values in a row make one break, as the reduction does.
        let mut full: Vec<(f64, f64)> = Vec::new();
        for &p in &all[start..end] {
            if !(p.1.is_nan() && full.last().is_some_and(|q: &(f64, f64)| q.1.is_nan())) {
                full.push(p);
            }
        }
        let kept: Vec<(f64, f64)> = reduced(&view, &t, &request).iter().map(|p| (p.x, p.y)).collect();
        prop_assert!(kept.len() <= full.len());
        prop_assert!(kept.len() <= POINTS_PER_COLUMN * (width as usize + 2) + 1);
        prop_assert_eq!(coverage(&kept, from, to, width), coverage(&full, from, to, width));
        prop_assert_eq!(broken(&kept, from, to, width), broken(&full, from, to, width));
    }

    #[test]
    fn every_value_lands_in_the_bin_its_edges_name(
        values in prop::collection::vec(-1e6f64..1e6, 1..500),
        width in 8u32..400,
    ) {
        let t = table(&values, &vec![None; values.len()]);
        let config = ChartConfig { kind: ChartKind::Histogram, y: Vec::new(), ..line(XAxis::Value) };
        let view = ChartView::new(&t, config).unwrap();
        let ChartData::Histogram { edges, counts } = view.reduce(&t, &ChartRequest { x: None, y: None, width, height: 100 }).data else {
            panic!("not a histogram")
        };
        let counts = &counts[0].1;
        prop_assert_eq!(edges.len(), counts.len() + 1);
        prop_assert!(edges.windows(2).all(|e| e[0] <= e[1]));
        prop_assert_eq!(counts.iter().sum::<u64>(), values.len() as u64);
        let last = counts.len() - 1;
        for (bin, &count) in counts.iter().enumerate() {
            let inside = values.iter().filter(|&&v| {
                v >= edges[bin] && (v < edges[bin + 1] || (bin == last && v <= edges[bin + 1]))
            });
            // A value on an inner edge belongs to the bin above it.
            let expected = inside.filter(|&&v| bin == last || v < edges[bin + 1]).count() as u64;
            prop_assert_eq!(count, expected, "bin {}", bin);
        }
    }
}

#[test]
fn a_histogram_of_a_range_without_a_finite_span_has_no_bins() {
    let values: Vec<f64> = (0..200).map(|i| f64::from(i) - 50.0).collect();
    let t = table(&values, &vec![None; values.len()]);
    let config = ChartConfig {
        kind: ChartKind::Histogram,
        y: Vec::new(),
        ..line(XAxis::Value)
    };
    let view = ChartView::new(&t, config).unwrap();
    for x in [
        (f64::NEG_INFINITY, 10.0),
        (-10.0, f64::INFINITY),
        (f64::NEG_INFINITY, f64::INFINITY),
        (-f64::MAX, f64::MAX),
        (f64::NAN, 10.0),
    ] {
        let request = ChartRequest {
            x: Some(x),
            y: None,
            width: 400,
            height: 100,
        };
        let ChartData::Histogram { edges, counts } = view.reduce(&t, &request).data else {
            panic!("not a histogram")
        };
        assert!(edges.is_empty(), "{x:?}: {edges:?}");
        assert_eq!(counts.len(), 1, "{x:?}");
        assert!(counts[0].1.is_empty(), "{x:?}: {:?}", counts[0].1);
    }
    // A finite range still counts its values.
    let request = ChartRequest {
        x: Some((-50.0, 149.0)),
        y: None,
        width: 400,
        height: 100,
    };
    let ChartData::Histogram { counts, .. } = view.reduce(&t, &request).data else {
        panic!("not a histogram")
    };
    assert_eq!(counts[0].1.iter().sum::<u64>(), 200);
}

#[test]
fn a_spike_survives_any_width() {
    let mut y: Vec<Option<f64>> = (0..10_000).map(|i| Some(f64::from(i % 7))).collect();
    y[6_543] = Some(1e6);
    y[2_000] = None;
    let x: Vec<f64> = (0..10_000).map(f64::from).collect();
    let t = table(&x, &y);
    let view = ChartView::new(&t, line(XAxis::Value)).unwrap();
    for width in [1, 7, 300, 2_000] {
        let points = reduced(
            &view,
            &t,
            &ChartRequest {
                x: None,
                y: None,
                width,
                height: 100,
            },
        );
        // Four points per column and per edge, plus the gap's break and the run
        // it starts in a column already holding four.
        assert!(
            points.len() <= 4 * (width as usize + 2) + 5,
            "{width}: {}",
            points.len()
        );
        assert!(points.iter().any(|p| p.y == 1e6), "{width}");
        assert!(
            points.iter().any(|p| p.y.is_nan() && p.slot.is_none()),
            "the gap at 2,000 stays"
        );
    }
}

#[test]
fn a_line_missing_every_other_value_stays_within_the_width() {
    let rows = 100_000;
    let x: Vec<f64> = (0..rows).map(f64::from).collect();
    let y: Vec<Option<f64>> = (0..rows)
        .map(|i| (i % 2 == 0).then(|| f64::from(i % 14)))
        .collect();
    let t = table(&x, &y);
    let view = ChartView::new(&t, line(XAxis::Value)).unwrap();
    for width in [1, 200, 2_000] {
        let request = ChartRequest {
            x: None,
            y: None,
            width,
            height: 100,
        };
        let points = reduced(&view, &t, &request);
        assert!(
            points.len() <= POINTS_PER_COLUMN * width as usize + 1,
            "{width}: {}",
            points.len()
        );
        // Every pixel column still shows its gaps, and the lone points at
        // either end.
        assert!(points.iter().filter(|p| p.y.is_nan()).count() >= width as usize);
        assert_eq!(points[0].slot, Some(0));
        assert!(points[1].y.is_nan());
    }
}
