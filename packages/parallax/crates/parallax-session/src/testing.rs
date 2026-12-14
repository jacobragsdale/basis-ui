//! A fixed protocol conversation, replayed by the native and WebAssembly test suites.
//! Both must produce the same bytes.

use std::sync::{Arc, RwLock};

use arrow_array::{
    Date32Array, Decimal128Array, Float64Array, Int64Array, RecordBatch, StringArray,
};
use arrow_schema::{DataType, Field, Schema};
use parallax_engine::{Table, TableOptions};
use parallax_protocol::v1::{
    ClientMessage, CloseView, DistinctValues, DrillThrough, GridWindow, Hello, OpenView,
    SetChartWindow, SetExpanded, SetViewport, UpdateView, client_message,
};
use prost::Message;

use crate::{MemoryCatalog, Session, TableState};

/// Deterministic synthetic positions batch for native and WebAssembly session tests.
///
/// # Panics
///
/// Panics if constructing the Arrow batch fails.
#[must_use]
pub fn sample_positions(rows: u64, seed: u64) -> RecordBatch {
    let n = usize::try_from(rows).expect("rows fit in usize");
    let funds = ["Atlas Global Macro", "Beta", "Gamma", "Delta"];
    let strategies = ["Core", "Macro", "Credit", "RV"];
    let sectors = ["Rates", "Credit", "MBS", "Muni", "Corp"];
    let regions = ["US", "EMEA", "APAC"];
    let currencies = ["USD", "EUR", "GBP", "JPY"];
    let ratings = ["AAA", "AA+", "AA", "A", "BBB", "BB"];
    let pms = ["Alice", "Bob", "Carol", "Dave"];
    let books = ["Rates-1", "Credit-2", "Macro-3"];
    let sides = ["Long", "Short"];
    let classes = ["Bond", "Equity", "Swap"];
    let mut state = seed.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1);
    let mut next = || {
        state = state
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        state
    };
    let mut ids = Vec::with_capacity(n);
    let mut date = Vec::with_capacity(n);
    let mut fund = Vec::with_capacity(n);
    let mut strategy = Vec::with_capacity(n);
    let mut sector = Vec::with_capacity(n);
    let mut region = Vec::with_capacity(n);
    let mut currency = Vec::with_capacity(n);
    let mut credit_rating = Vec::with_capacity(n);
    let mut portfolio_manager = Vec::with_capacity(n);
    let mut book = Vec::with_capacity(n);
    let mut ticker = Vec::with_capacity(n);
    let mut long_short = Vec::with_capacity(n);
    let mut asset_class = Vec::with_capacity(n);
    let mut mv = Vec::with_capacity(n);
    let mut daily_pnl = Vec::with_capacity(n);
    let mut unreal_pnl = Vec::with_capacity(n);
    let mut notional = Vec::with_capacity(n);
    let mut beta = Vec::with_capacity(n);
    let mut delta = Vec::with_capacity(n);
    let mut duration = Vec::with_capacity(n);
    for i in 0..n {
        let r = next();
        ids.push(i64::try_from(i + 1).expect("id"));
        date.push(20_000 + i32::try_from(i % 60).expect("day"));
        let pick = |v: u64, len: usize| (v % (len as u64)) as usize;
        fund.push(Some(funds[pick(r, funds.len())]));
        strategy.push(Some(strategies[pick(r >> 4, strategies.len())]));
        sector.push(if i % 17 == 0 {
            None
        } else {
            Some(sectors[pick(r >> 8, sectors.len())])
        });
        region.push(Some(regions[pick(r >> 12, regions.len())]));
        currency.push(Some(currencies[pick(r >> 16, currencies.len())]));
        credit_rating.push(if i % 13 == 0 {
            None
        } else {
            Some(ratings[pick(r >> 20, ratings.len())])
        });
        portfolio_manager.push(Some(pms[pick(r >> 24, pms.len())]));
        book.push(Some(books[pick(r >> 28, books.len())]));
        ticker.push(format!("BOND{:03}", (r >> 16) % 200));
        long_short.push(sides[pick(r >> 24, sides.len())]);
        asset_class.push(classes[pick(r >> 32, classes.len())]);
        let sign = if (r >> 40) & 1 == 0 { 1_i128 } else { -1_i128 };
        let mv_val = sign * i128::from(((r >> 12) % 50_000_000) + 100);
        mv.push(if i % 29 == 0 { None } else { Some(mv_val) });
        daily_pnl.push(Some(sign * i128::from((r >> 18) % 2_500_000)));
        unreal_pnl.push(Some(sign * i128::from((r >> 22) % 9_000_000)));
        notional.push(Some(mv_val.abs()));
        beta.push(if i % 19 == 0 {
            None
        } else {
            Some((((r >> 20) % 250) as f64 - 50.0) / 100.0)
        });
        delta.push(Some((((r >> 26) % 200) as f64 - 100.0) / 100.0));
        duration.push(Some((((r >> 28) % 120) as f64) / 10.0));
    }
    let schema = Arc::new(Schema::new(vec![
        Field::new("position_id", DataType::Int64, false),
        Field::new("as_of_date", DataType::Date32, false),
        Field::new("fund", DataType::Utf8, true),
        Field::new("strategy", DataType::Utf8, true),
        Field::new("sector", DataType::Utf8, true),
        Field::new("region", DataType::Utf8, true),
        Field::new("currency", DataType::Utf8, true),
        Field::new("credit_rating", DataType::Utf8, true),
        Field::new("portfolio_manager", DataType::Utf8, true),
        Field::new("book", DataType::Utf8, true),
        Field::new("ticker", DataType::Utf8, false),
        Field::new("long_short", DataType::Utf8, false),
        Field::new("asset_class", DataType::Utf8, false),
        Field::new("market_value_usd", DataType::Decimal128(18, 2), true),
        Field::new("daily_pnl_usd", DataType::Decimal128(18, 2), true),
        Field::new("unrealized_pnl_usd", DataType::Decimal128(18, 2), true),
        Field::new("notional_usd", DataType::Decimal128(18, 2), true),
        Field::new("beta", DataType::Float64, true),
        Field::new("delta", DataType::Float64, true),
        Field::new("duration", DataType::Float64, true),
    ]));
    RecordBatch::try_new(
        schema,
        vec![
            Arc::new(Int64Array::from(ids)),
            Arc::new(Date32Array::from(date)),
            Arc::new(StringArray::from(fund)),
            Arc::new(StringArray::from(strategy)),
            Arc::new(StringArray::from(sector)),
            Arc::new(StringArray::from(region)),
            Arc::new(StringArray::from(currency)),
            Arc::new(StringArray::from(credit_rating)),
            Arc::new(StringArray::from(portfolio_manager)),
            Arc::new(StringArray::from(book)),
            Arc::new(StringArray::from(ticker)),
            Arc::new(StringArray::from(long_short)),
            Arc::new(StringArray::from(asset_class)),
            Arc::new(
                Decimal128Array::from(mv)
                    .with_precision_and_scale(18, 2)
                    .expect("decimal"),
            ),
            Arc::new(
                Decimal128Array::from(daily_pnl)
                    .with_precision_and_scale(18, 2)
                    .expect("decimal"),
            ),
            Arc::new(
                Decimal128Array::from(unreal_pnl)
                    .with_precision_and_scale(18, 2)
                    .expect("decimal"),
            ),
            Arc::new(
                Decimal128Array::from(notional)
                    .with_precision_and_scale(18, 2)
                    .expect("decimal"),
            ),
            Arc::new(Float64Array::from(beta)),
            Arc::new(Float64Array::from(delta)),
            Arc::new(Float64Array::from(duration)),
        ],
    )
    .expect("valid sample batch")
}

fn positions(rows: u64, seed: u64) -> arrow_array::RecordBatch {
    sample_positions(rows, seed)
}

fn send(session: &mut Session, out: &mut Vec<Vec<u8>>, bytes: Vec<u8>) {
    out.extend(session.handle_bytes(&bytes));
}

fn message(request_id: u64, body: client_message::Body) -> Vec<u8> {
    ClientMessage {
        request_id,
        body: Some(body),
    }
    .encode_to_vec()
}

const PIVOT: &str = r#"{"version":1,"group_by":["fund","sector"],"split_by":["long_short"],
"measures":[{"column":"market_value_usd","aggregate":"sum"},
{"column":"beta","aggregate":"mean"},{"aggregate":"count_all"},
{"column":"market_value_usd","aggregate":"sum","show_as":"percent_of_grand_total"}],
"filters":[{"column":"asset_class","op":"in","values":["Equity","Bond"]}],
"formats":{"market_value_usd":{"abbreviate":"millions","negative":"parentheses"},"beta":{"decimals":3}}}"#;

const RESORTED: &str = r#"{"version":1,"group_by":["fund","sector"],"split_by":["long_short"],
"measures":[{"column":"market_value_usd","aggregate":"sum"},
{"column":"beta","aggregate":"mean"},{"aggregate":"count_all"}],
"group_sort":{"by":{"measure":0},"descending":true},"expand_depth":1,
"filters":[{"column":"asset_class","op":"in","values":["Equity","Bond"]}],
"formats":{"market_value_usd":{"decimals":0},"as_of_date":{}}}"#;

const FLAT: &str = r#"{"version":1,"columns":["position_id","ticker","market_value_usd"]}"#;

const DETAIL: &str = r#"{"version":2,"group_by":["fund"],"detail":true,"expand_depth":1,
"columns":["position_id","ticker","market_value_usd"],"pinned":["market_value_usd"],"search":"a",
"sort":[{"column":"market_value_usd","descending":true}],"titles":{"ticker":"Ticker"},
"totals":[{"column":"market_value_usd","aggregate":"sum"},{"column":"ticker","aggregate":"distinct_count"}],
"formats":{"market_value_usd":{"abbreviate":"millions"}}}"#;

const FILTERED: &str = r#"{"version":1,"columns":["position_id","ticker","market_value_usd"],
"filters":[{"column":"asset_class","op":"in","values":["Bond"]}]}"#;

/// Runs the conversation and returns every reply, encoded, in order.
///
/// # Panics
///
/// Panics if the generated data cannot be loaded, which would be a bug.
#[must_use]
pub fn transcript() -> Vec<Vec<u8>> {
    let first = positions(2_000, 7);
    let mut table = Table::new(
        &first.schema(),
        TableOptions {
            primary_key: Some("position_id".into()),
            ..TableOptions::default()
        },
    )
    .expect("schema");
    table.load(&[first]).expect("load");
    let shared = Arc::new(RwLock::new(TableState::new(table, 1_000, 900)));
    let catalog = Arc::new(MemoryCatalog::new());
    catalog.insert("positions", Arc::clone(&shared));
    let mut session = Session::new(catalog);
    let mut out = Vec::new();
    use client_message::Body as B;
    send(
        &mut session,
        &mut out,
        message(
            1,
            B::Hello(Hello {
                protocol_version: 1,
            }),
        ),
    );
    send(
        &mut session,
        &mut out,
        message(
            2,
            B::OpenView(OpenView {
                view_id: 1,
                dataset: "positions".into(),
                parameters: Default::default(),
                layout_json: PIVOT.into(),
            }),
        ),
    );
    send(
        &mut session,
        &mut out,
        message(
            3,
            B::SetViewport(SetViewport {
                view_id: 1,
                first_row: 0,
                row_count: 50,
                first_column: 0,
                column_count: 12,
            }),
        ),
    );
    let fund = shared
        .read()
        .expect("lock")
        .table
        .column(
            shared
                .read()
                .expect("lock")
                .table
                .column_index("fund")
                .expect("fund"),
        )
        .scalar(0);
    let parallax_engine::Scalar::Utf8(fund) = fund else {
        panic!("fund is text")
    };
    send(
        &mut session,
        &mut out,
        message(
            4,
            B::SetExpanded(SetExpanded {
                view_id: 1,
                path_json: serde_json::json!([fund]).to_string(),
                expanded: true,
            }),
        ),
    );
    send(
        &mut session,
        &mut out,
        message(
            5,
            B::UpdateView(UpdateView {
                view_id: 1,
                layout_json: RESORTED.into(),
                config_version: 2,
                viewport: None,
            }),
        ),
    );
    send(
        &mut session,
        &mut out,
        message(
            6,
            B::DistinctValues(DistinctValues {
                view_id: 1,
                column: "ticker".into(),
                search: "a".into(),
                limit: 25,
            }),
        ),
    );
    send(
        &mut session,
        &mut out,
        message(
            7,
            B::DrillThrough(DrillThrough {
                view_id: 1,
                row: 3,
                new_view_id: 2,
            }),
        ),
    );
    send(
        &mut session,
        &mut out,
        message(
            8,
            B::SetViewport(SetViewport {
                view_id: 2,
                first_row: 0,
                row_count: 20,
                first_column: 0,
                column_count: 40,
            }),
        ),
    );
    // A reload: different rows, applied to the open views as a diff.
    let second = positions(2_000, 8);
    shared
        .write()
        .expect("lock")
        .reload(&[second], 2_000, 1_900)
        .expect("reload");
    out.extend(session.refresh().iter().map(Message::encode_to_vec));
    send(
        &mut session,
        &mut out,
        message(9, B::CloseView(CloseView { view_id: 2 })),
    );
    // An invalid layout is answered with an error, not a panic.
    send(
        &mut session,
        &mut out,
        message(
            10,
            B::UpdateView(UpdateView {
                view_id: 1,
                layout_json: r#"{"version":1,"group_by":["no_such_column"]}"#.into(),
                config_version: 3,
                viewport: None,
            }),
        ),
    );
    // Charts the engine reduces: a histogram split into series, and a scatter of
    // dots, which 2,000 positions are, with their sizes, ids, tooltips and fit.
    let charts = [
        (
            3,
            r#"{"chart":{"kind":"histogram","x":"beta","series":"long_short"},
            "formats":{"beta":{"decimals":2}}}"#,
            400,
            100,
        ),
        (
            4,
            r#"{"chart":{"kind":"scatter","x":"market_value_usd","y":["beta"],
            "series":"long_short","size":"notional_usd","id":"position_id",
            "tooltip":["ticker","fund"],"fit":"delta"}}"#,
            200,
            100,
        ),
    ];
    for (i, (view_id, layout, width, height)) in charts.into_iter().enumerate() {
        let request = 11 + 2 * i as u64;
        send(
            &mut session,
            &mut out,
            message(
                request,
                B::OpenView(OpenView {
                    view_id,
                    dataset: "positions".into(),
                    parameters: Default::default(),
                    layout_json: layout.into(),
                }),
            ),
        );
        send(
            &mut session,
            &mut out,
            message(
                request + 1,
                B::SetChartWindow(SetChartWindow {
                    view_id,
                    width,
                    height,
                    ..SetChartWindow::default()
                }),
            ),
        );
    }
    // A chart has no rows to show in a viewport.
    send(
        &mut session,
        &mut out,
        message(
            15,
            B::SetViewport(SetViewport {
                view_id: 3,
                first_row: 0,
                row_count: 10,
                first_column: 0,
                column_count: 5,
            }),
        ),
    );
    // A flat grid scrolled near its end, then filtered to fewer rows than that:
    // the update carries its window, and is answered from the top.
    send(
        &mut session,
        &mut out,
        message(
            16,
            B::OpenView(OpenView {
                view_id: 5,
                dataset: "positions".into(),
                parameters: Default::default(),
                layout_json: FLAT.into(),
            }),
        ),
    );
    send(
        &mut session,
        &mut out,
        message(
            17,
            B::SetViewport(SetViewport {
                view_id: 5,
                first_row: 1_900,
                row_count: 50,
                first_column: 0,
                column_count: 3,
            }),
        ),
    );
    for (request, layout, first_row) in [(18, FILTERED, 1_800), (19, FLAT, 10)] {
        send(
            &mut session,
            &mut out,
            message(
                request,
                B::UpdateView(UpdateView {
                    view_id: 5,
                    layout_json: layout.into(),
                    config_version: request,
                    viewport: Some(GridWindow {
                        first_row,
                        row_count: 60,
                        first_column: 0,
                        column_count: 3,
                    }),
                }),
            ),
        );
    }
    // A grid grouped with its rows, searched, pinned, titled and totalled.
    send(
        &mut session,
        &mut out,
        message(
            20,
            B::OpenView(OpenView {
                view_id: 6,
                dataset: "positions".into(),
                parameters: Default::default(),
                layout_json: DETAIL.into(),
            }),
        ),
    );
    send(
        &mut session,
        &mut out,
        message(
            21,
            B::SetViewport(SetViewport {
                view_id: 6,
                first_row: 0,
                row_count: 40,
                first_column: 0,
                column_count: 3,
            }),
        ),
    );
    out
}

/// FNV-1a over a list of messages, for comparing transcripts.
#[must_use]
pub fn fingerprint(messages: &[Vec<u8>]) -> u64 {
    let mut hash = 0xcbf2_9ce4_8422_2325u64;
    for m in messages {
        for &b in (m.len() as u64).to_le_bytes().iter().chain(m) {
            hash ^= u64::from(b);
            hash = hash.wrapping_mul(0x0100_0000_01b3);
        }
    }
    hash
}
