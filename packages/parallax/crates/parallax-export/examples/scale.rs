//! Times the engine's work at a million rows, natively on one thread, as the
//! browser's worker does it in WebAssembly: a load as the worker grows a table,
//! the demo's reference pivot, chart reductions (candles, a histogram and a
//! scatter dense enough to draw as a density, each opened, then panned and
//! zoomed), a filtered flat view with totals and domains sorted anew, a CSV
//! export of every row, an Excel export of about a million cells, and a reload
//! that replaces every row of a table without a key.
//!
//! Each argument is an Arrow IPC stream, such as one the scale harness writes
//! (`vp run @basis/parallax#bench -- --sizes 1000000 --modes plain`), or a
//! number of positions to generate here:
//!
//! ```sh
//! CARGO_BUILD_JOBS=1 cargo run --release -p parallax-export --example scale \
//!   --features parallax-engine/profile -- \
//!   tests/perf/data/positions-1000000.arrows tests/perf/data/trades-1000000.arrows
//! ```
//!
//! What a stream has decides what runs: the pivot and the exports need the
//! positions' columns, the charts the trades'. `--step pivot`, `flat`, `csv`,
//! `pivot-csv`, `xlsx`, `charts` or `reload`, repeated, runs only those. Without `--features
//! parallax-engine/profile` it prints the totals alone. Memory is this
//! process's resident set from Linux's `/proc`: a step's peak is measured from
//! the resident set as it starts, so it is what the step added; memory freed
//! before stays resident, so a step's peak is right only for the first step
//! of a process, and the figures to quote come from one step a process.

use std::time::Instant;

use parallax_datagen::Dataset;
use parallax_datagen::positions::{Positions, PositionsOptions};
use parallax_engine::chart::{
    ChartConfig, ChartKind, ChartRequest, ChartView, OhlcColumns, PointColumns, XAxis,
};
use parallax_engine::view::Sort;
use parallax_engine::{
    Aggregate, Filter, FilterOp, Measure, Table, TableOptions, View, ViewConfig,
};
use parallax_export::{ExportSource, matching_view, write_csv, write_csv_with_view, write_xlsx};
use parallax_protocol::layout::{FilterOpName, Layout, LayoutFilter};

/// A stream to load: its name, for the report, and its bytes.
struct Input {
    name: String,
    bytes: Vec<u8>,
}

/// Prints each phase timed since the last call, with its share of `total`.
fn report(what: &str, total: f64, memory: Option<f64>) {
    match memory {
        Some(mb) => println!("{what}: {total:.3} s, peak +{mb:.0} MB"),
        None => println!("{what}: {total:.3} s"),
    }
    let phases = parallax_engine::profile::take();
    let share = |seconds: f64| 100.0 * seconds / total.max(f64::EPSILON);
    for (phase, seconds) in &phases {
        println!("  {phase:<24} {seconds:>8.3} s {:>5.1}%", share(*seconds));
    }
}

/// A field of `/proc/self/status`, in MB.
fn status_mb(name: &str) -> Option<f64> {
    let status = std::fs::read_to_string("/proc/self/status").ok()?;
    let line = status.lines().find(|line| line.starts_with(name))?;
    let kb: f64 = line[name.len()..]
        .trim()
        .trim_end_matches(" kB")
        .parse()
        .ok()?;
    Some(kb * 1024.0 / 1e6)
}

/// Starts the resident set's peak again from what it is now, as Linux allows
/// by writing 5 to `/proc/self/clear_refs`, and returns it.
fn reset_peak() -> Option<f64> {
    std::fs::write("/proc/self/clear_refs", "5").ok()?;
    status_mb("VmRSS:")
}

/// Times `work`, returning its result, its seconds and how far the resident
/// set's peak rose above where it stood.
fn timed<T>(work: impl FnOnce() -> T) -> (T, f64, Option<f64>) {
    let before = reset_peak();
    let started = Instant::now();
    let result = work();
    let seconds = started.elapsed().as_secs_f64();
    let peak = before.zip(status_mb("VmHWM:")).map(|(b, p)| p - b);
    (result, seconds, peak)
}

fn generated(rows: u64) -> Input {
    let dataset = Positions::new(PositionsOptions {
        rows,
        ..PositionsOptions::default()
    })
    .expect("positions");
    let schema = dataset.schema();
    let mut bytes = Vec::new();
    {
        let mut writer =
            arrow_ipc::writer::StreamWriter::try_new(&mut bytes, &schema).expect("a stream");
        for range in parallax_datagen::batch_ranges(rows, 65_536) {
            writer.write(&dataset.batch(range)).expect("a batch");
        }
        writer.finish().expect("the stream's end");
    }
    Input {
        name: format!("{rows} generated positions"),
        bytes,
    }
}

fn input(arg: &str) -> Input {
    match arg.parse::<u64>() {
        Ok(rows) => generated(rows),
        Err(_) => Input {
            name: arg.to_owned(),
            bytes: std::fs::read(arg).unwrap_or_else(|e| panic!("{arg}: {e}")),
        },
    }
}

/// Loads a stream as the worker's first load does: grown a message at a time,
/// published each time its rows grow fourfold.
fn grow(bytes: &[u8], key: Option<&str>) -> Table {
    let rows = parallax_protocol::ipc::stream_rows(bytes).expect("a stream");
    let batches = parallax_protocol::ipc::StreamBatches::new(bytes).expect("a stream");
    let schema = batches.schema().expect("a schema");
    let mut table = Table::new(
        &schema,
        TableOptions {
            primary_key: key.map(str::to_owned),
            ..TableOptions::default()
        },
    )
    .expect("a table");
    table.reserve(usize::try_from(rows).expect("rows"));
    let (mut read, mut shown) = (0, 0);
    for batch in batches {
        let batch = batch.expect("a batch");
        read += batch.num_rows();
        table.extend(&batch).expect("a batch");
        if read >= shown * 4 {
            table.publish();
            shown = read;
        }
    }
    table.publish();
    table.finish_growth();
    table
}

/// Reloads a stream into `table` as the worker reloads one: staged a message at
/// a time, then applied whole.
fn reload(table: &mut Table, bytes: &[u8]) {
    let rows = parallax_protocol::ipc::stream_rows(bytes).expect("a stream");
    let batches = parallax_protocol::ipc::StreamBatches::new(bytes).expect("a stream");
    let mut staging = table.staging(usize::try_from(rows).expect("rows"));
    for batch in batches {
        staging.push(&batch.expect("a batch")).expect("a batch");
    }
    table.load_staged(staging).expect("a reload");
}

fn key_of(table: &Table) -> Option<&'static str> {
    ["trade_id", "position_id"]
        .into_iter()
        .find(|name| table.column_index(name).is_some())
}

/// The demo's reference pivot: fund, strategy, sector and ticker by asset
/// class, three levels open.
fn reference_pivot() -> ViewConfig {
    ViewConfig {
        group_by: ["fund", "strategy", "sector", "ticker"]
            .map(String::from)
            .to_vec(),
        split_by: vec!["asset_class".into()],
        measures: vec![
            Measure::new(Aggregate::Sum, "market_value_usd"),
            Measure::new(Aggregate::Sum, "daily_pnl_usd"),
            Measure::count_all(),
        ],
        expand_depth: 3,
        ..ViewConfig::default()
    }
}

/// The reference pivot without its column pivot, so each leaf has one cell.
fn row_pivot() -> ViewConfig {
    ViewConfig {
        split_by: Vec::new(),
        ..reference_pivot()
    }
}

fn pivots(table: &Table) {
    for (what, config) in [
        ("reference pivot", reference_pivot()),
        ("reference pivot without its column pivot", row_pivot()),
    ] {
        let ((rows, held), seconds, peak) = timed(|| {
            let mut view = View::new(table, config).expect("a view");
            let rows = view.num_rows(table);
            view.window(table, 0..60, 0..15);
            (rows, view.heap_bytes())
        });
        report(
            &format!(
                "{what}: build and first window ({rows} rows, {:.0} MB held)",
                held as f64 / 1e6
            ),
            seconds,
            peak,
        );
    }
}

/// A grid of the positions as a desk filters it, with a total and the domains
/// of two columns drawn as data bars, sorted by `column`.
fn flat_grid(column: &str, descending: bool) -> ViewConfig {
    ViewConfig {
        filters: vec![Filter::new("beta", FilterOp::IsNotNull)],
        sort: vec![Sort {
            column: column.into(),
            descending,
        }],
        totals: vec![
            Measure::new(Aggregate::Sum, "market_value_usd"),
            Measure::new(Aggregate::Sum, "daily_pnl_usd"),
        ],
        domains: vec!["market_value_usd".into(), "beta".into()],
        ..ViewConfig::default()
    }
}

/// Opens the flat grid, then sorts it by other columns, each sorted once
/// before so that the table keeps its order, as a desk sorting back and forth
/// does: built again, as every sort was, and reordered in place.
fn flat(table: &Table) {
    let (mut view, seconds, peak) =
        timed(|| View::new(table, flat_grid("market_value_usd", true)).expect("a view"));
    report("flat grid with totals and domains: open", seconds, peak);
    let sorts = [
        ("ticker", false),
        ("beta", true),
        ("market_value_usd", false),
        ("as_of_date", true),
        ("market_value_usd", true),
    ];
    for &(column, descending) in &sorts {
        std::hint::black_box(View::new(table, flat_grid(column, descending)).expect("a view"));
    }
    parallax_engine::profile::take();
    let (_, seconds, _) = timed(|| {
        for &(column, descending) in &sorts {
            let mut built = View::new(table, flat_grid(column, descending)).expect("a view");
            std::hint::black_box(built.window(table, 0..60, 0..15));
        }
    });
    report("flat grid: five sorts, each built again", seconds, None);
    let (_, seconds, _) = timed(|| {
        for &(column, descending) in &sorts {
            assert!(
                view.reformat(table, &flat_grid(column, descending))
                    .expect("a sort")
            );
            std::hint::black_box(view.window(table, 0..60, 0..15));
        }
    });
    report("flat grid: five sorts, each reordered", seconds, None);
}

/// The reference pivot's CSV, its view built for the export as every export's
/// was, and read from a view open on the screen.
fn pivot_csv(table: &Table) {
    let layout = Layout::from_json(
        r#"{"group_by":["fund","strategy","sector","ticker"],"split_by":["asset_class"],
            "measures":[{"aggregate":"sum","column":"market_value_usd"},
                        {"aggregate":"sum","column":"daily_pnl_usd"},{"aggregate":"count_all"}],
            "expand_depth":3}"#,
    )
    .expect("a layout");
    let source = ExportSource::default();
    let (bytes, seconds, peak) = timed(|| {
        let mut counted = Counted(&mut std::io::sink(), 0);
        write_csv(table, &layout, &source, &mut counted).expect("a CSV");
        counted.1
    });
    report(
        &format!(
            "CSV export of the reference pivot ({:.0} MB), its view built",
            bytes as f64 / 1e6
        ),
        seconds,
        peak,
    );
    let config = layout.resolve(table).expect("a layout").config;
    let mut open = View::new(table, config).expect("a view");
    parallax_engine::profile::take();
    let (_, seconds, peak) = timed(|| {
        let view = matching_view([&mut open], table, &layout).expect("the open view");
        let mut counted = Counted(&mut std::io::sink(), 0);
        write_csv_with_view(table, &layout, &source, view, &mut counted).expect("a CSV");
    });
    report(
        "CSV export of the reference pivot, its open view read",
        seconds,
        peak,
    );
}

fn chart(kind: ChartKind, x: &str) -> ChartConfig {
    ChartConfig {
        kind,
        x: x.into(),
        y: Vec::new(),
        series: None,
        ohlc: None,
        filters: Vec::new(),
        axis: XAxis::Value,
        indicators: Vec::new(),
        volume: None,
        compare: false,
        events: None,
        points: PointColumns::default(),
        orders: std::collections::BTreeMap::new(),
        market: parallax_engine::calendar::Market::default(),
        session: None,
    }
}

/// Opens a chart, then reduces it over its whole range and as a pan and zoom
/// would: ten steps across its tenth, and five zooms in.
fn reduce(table: &Table, what: &str, config: ChartConfig) {
    let (view, seconds, peak) = timed(|| ChartView::new(table, config).expect("a chart"));
    report(&format!("{what}: open"), seconds, peak);
    let (from, to) = view.x_extent().expect("rows");
    let request = |x: Option<(f64, f64)>| ChartRequest {
        x,
        y: None,
        width: 1_200,
        height: 600,
    };
    let (_, seconds, _) = timed(|| view.reduce(table, &request(None)));
    report(&format!("{what}: reduce the whole range"), seconds, None);
    // The values of a quantity or a price crowd its low end, so the pans and
    // zooms start there.
    let span = to - from;
    let (_, seconds, _) = timed(|| {
        for step in 0..10 {
            let start = from + span * f64::from(step) * 0.01;
            std::hint::black_box(view.reduce(table, &request(Some((start, start + span / 10.0)))));
        }
    });
    report(&format!("{what}: ten pans of a tenth"), seconds, None);
    let (_, seconds, _) = timed(|| {
        for zoom in 1..=5 {
            let end = from + span / f64::from(1 << zoom);
            std::hint::black_box(view.reduce(table, &request(Some((from, end)))));
        }
    });
    report(&format!("{what}: five zooms in"), seconds, None);
}

fn charts(table: &Table) {
    let price = "price_local";
    let ohlc = OhlcColumns {
        open: price.into(),
        high: price.into(),
        low: price.into(),
        close: price.into(),
    };
    reduce(
        table,
        "candles of trade_time_utc",
        ChartConfig {
            ohlc: Some(ohlc.clone()),
            ..chart(ChartKind::Candlestick, "trade_time_utc")
        },
    );
    reduce(
        table,
        "candles of trade_date",
        ChartConfig {
            ohlc: Some(ohlc),
            ..chart(ChartKind::Candlestick, "trade_date")
        },
    );
    reduce(
        table,
        "histogram of price_local",
        chart(ChartKind::Histogram, price),
    );
    reduce(
        table,
        "scatter of quantity by price_local",
        ChartConfig {
            y: vec![price.into()],
            ..chart(ChartKind::Scatter, "quantity")
        },
    );
}

fn csv(table: &Table) {
    let source = ExportSource::default();
    let (bytes, seconds, peak) = timed(|| {
        let mut out = std::io::sink();
        let mut counted = Counted(&mut out, 0);
        write_csv(table, &Layout::default(), &source, &mut counted).expect("a CSV");
        counted.1
    });
    report(
        &format!("CSV export of every row ({:.0} MB)", bytes as f64 / 1e6),
        seconds,
        peak,
    );
}

fn xlsx(table: &Table) {
    let source = ExportSource::default();
    // About a million cells: the rows below an id of 25,000, of 40 columns.
    let layout = Layout {
        filters: vec![LayoutFilter {
            column: key_of(table).unwrap_or("position_id").into(),
            op: FilterOpName::Lt,
            value: Some(serde_json::json!(25_000)),
            values: Vec::new(),
            columns: Vec::new(),
        }],
        ..Layout::default()
    };
    let (summary, seconds, peak) = timed(|| {
        let mut out = std::io::Cursor::new(Vec::new());
        write_xlsx(table, &layout, &source, None, &mut out).expect("a workbook")
    });
    report(
        &format!(
            "Excel export of {} rows × {} columns",
            summary.rows, summary.columns
        ),
        seconds,
        peak,
    );
}

/// A writer that counts what passes through it.
struct Counted<'a, W>(&'a mut W, usize);

impl<W: std::io::Write> std::io::Write for Counted<'_, W> {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        let n = self.0.write(buf)?;
        self.1 += n;
        Ok(n)
    }

    fn flush(&mut self) -> std::io::Result<()> {
        self.0.flush()
    }
}

fn main() {
    rayon::ThreadPoolBuilder::new()
        .num_threads(1)
        .build_global()
        .expect("a thread pool");
    let mut args: Vec<String> = std::env::args().skip(1).collect();
    let mut steps = Vec::new();
    while let Some(at) = args.iter().position(|arg| arg == "--step") {
        steps.push(args.get(at + 1).expect("--step takes a name").clone());
        args.drain(at..at + 2);
    }
    let runs = |step: &str| steps.is_empty() || steps.iter().any(|s| s == step);
    if args.is_empty() {
        args.push("1000000".into());
    }
    for arg in &args {
        let input = input(arg);
        let schema = parallax_protocol::ipc::StreamBatches::new(&input.bytes[..])
            .expect("a stream")
            .schema()
            .expect("a schema");
        let key = ["trade_id", "position_id"]
            .into_iter()
            .find(|name| schema.index_of(name).is_ok());
        let (table, seconds, peak) = timed(|| grow(&input.bytes, key));
        report(
            &format!(
                "load {} ({:.0} MB of Arrow, {} rows)",
                input.name,
                input.bytes.len() as f64 / 1e6,
                table.num_rows()
            ),
            seconds,
            peak,
        );
        if table.column_index("market_value_usd").is_some() {
            if runs("pivot") {
                pivots(&table);
            }
            if runs("flat") {
                flat(&table);
            }
            if runs("csv") {
                csv(&table);
            }
            if runs("pivot-csv") {
                pivot_csv(&table);
            }
            if runs("xlsx") {
                xlsx(&table);
            }
        }
        if table.column_index("trade_time_utc").is_some() && runs("charts") {
            charts(&table);
        }
        drop(table);
        if runs("reload") {
            let mut unkeyed = grow(&input.bytes, None);
            let (_, seconds, peak) = timed(|| reload(&mut unkeyed, &input.bytes));
            report("reload of every row, no key", seconds, peak);
        }
        println!();
    }
}
