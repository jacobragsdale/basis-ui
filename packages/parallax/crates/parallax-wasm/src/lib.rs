//! The parallax engine for the browser.
//!
//! A [`Worker`] hosts tables and one protocol session inside a Web Worker. The
//! page sends it protobuf messages and gets the replies a native session gives,
//! byte for byte, which the transcript test checks. The worker never reads a
//! clock; callers pass times in.
//!
//! An app loads its own Arrow bytes within the row limit its caller passes, a
//! piece at a time as they arrive, with [`Worker::begin_load`] and the calls after
//! it, so that a first load's views show its rows batch by batch. Views export as
//! CSV with [`Worker::begin_csv`] and [`Worker::step_csv`], which read the table the
//! worker already holds a step of rows at a time, so that the worker answers the
//! page in between.

use std::collections::BTreeMap;
use std::sync::{Arc, RwLock};

use parallax_engine::Staging;
use parallax_engine::{Table, TableOptions};
use parallax_export::CsvExport;
use parallax_protocol::ipc::{Pieces, Step, StreamBatches, StreamSource, stream_rows_of};
use parallax_protocol::layout::Layout;
use parallax_session::{
    Catalog, LoadStatus, MemoryCatalog, Session, SharedTable, TableState, read_table,
};
use wasm_bindgen::prelude::*;

/// The most rows one step of a load reads: a record batch is read a slice at
/// a time, so that a first load shows its first rows, and the worker answers
/// the page between steps, without waiting for the whole of a large batch.
pub const SLICE_ROWS: usize = 16_384;

/// How many times over a first load's rows grow between the publishes that
/// hand them to its views: each publish rebuilds every view and redraws it on
/// the page, which on a slow desktop costs more than reading the rows, so a
/// load of 1,000,000 rows publishes at 16,384, 65,536 and 262,144 rows, then at
/// its end.
pub const PUBLISH_GROWTH: u64 = 4;

/// The source time of a table whose source gave none, as frames carry it.
const NO_SOURCE_TIME: i64 = 0;

/// How a load of an app's Arrow bytes is keyed, stamped and limited.
#[derive(Clone, Debug)]
pub struct Load {
    /// The primary key column of a new table, so that reloads apply as diffs. A
    /// reload keeps the table's key.
    pub primary_key: Option<String>,
    /// When the app received the bytes, in microseconds since the Unix epoch.
    pub now_micros: i64,
    /// When the source was read, if the app says so outside the stream; it
    /// overrides the stream's own status. Without either the table has no
    /// source time, 0, rather than the time the bytes arrived, which would make
    /// data days old read as current.
    pub source_as_of_micros: Option<i64>,
    /// The most rows the table may hold; a stream of more is refused before it is
    /// decoded.
    pub max_rows: u64,
}

/// Where a load stands after a step, as the page reports it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Progress {
    /// The rows read so far.
    pub rows: u64,
    /// The rows the stream holds: counted from its headers when it was whole
    /// before any of it was read, or else estimated from the bytes the page
    /// expects and the rows those read so far hold; `None` when neither is known.
    pub expected_rows: Option<u64>,
    /// Whether `expected_rows` is an estimate.
    pub estimated: bool,
    /// Whether the rows read so far show in the table's views: a first load's
    /// do, published batch by batch; a reload's views keep the table before it
    /// until it ends and applies whole.
    pub shown: bool,
    /// Whether this step published rows to the views, which the next refresh
    /// brings them.
    pub published: bool,
    /// Whether the next message has not all arrived, so the step read nothing.
    pub waiting: bool,
    /// Whether the stream has ended: finish the load.
    pub ended: bool,
    /// How far into the stream the load has read. It has let go of every piece
    /// that ends by here, whose memory the page may read the next one into.
    pub read_bytes: u64,
}

impl Progress {
    /// The progress as a JavaScript object of the same fields, in camel case;
    /// `expectedRows` is null when unknown.
    fn to_js(self) -> JsValue {
        let object = js_sys::Object::new();
        let set = |key: &str, value: JsValue| {
            js_sys::Reflect::set(&object, &JsValue::from_str(key), &value)
                .expect("a plain object takes any field");
        };
        set("rows", JsValue::from_f64(self.rows as f64));
        set(
            "expectedRows",
            self.expected_rows
                .map_or(JsValue::NULL, |rows| JsValue::from_f64(rows as f64)),
        );
        set("estimated", JsValue::from_bool(self.estimated));
        set("shown", JsValue::from_bool(self.shown));
        set("published", JsValue::from_bool(self.published));
        set("waiting", JsValue::from_bool(self.waiting));
        set("ended", JsValue::from_bool(self.ended));
        set("readBytes", JsValue::from_f64(self.read_bytes as f64));
        object.into()
    }
}

/// A stream's pieces, as the page hands them over.
type Arriving = Pieces<Box<dyn StreamSource>>;

/// Where a load's rows go.
enum Target {
    /// A first load before its first record batch: the table is made from the
    /// stream's schema when the batch comes.
    First,
    /// A first load, which the table's views see as it arrives: the table is in
    /// the catalog, holding `shown` rows the views have been handed.
    Growing { state: SharedTable, shown: u64 },
    /// A reload of a table, compared with it as it arrives and applied once the
    /// stream ends: until then its views keep the table as it was.
    Reload {
        existing: SharedTable,
        staging: Option<Box<Staging>>,
    },
}

/// A load under way.
struct Loading {
    batches: StreamBatches<Arriving>,
    load: Load,
    /// The stream's length, if the page knows it before it all arrives, as a
    /// response's `Content-Length` says.
    expected_bytes: Option<u64>,
    /// The rows, counted from the headers when the stream was whole before any
    /// of it was read.
    counted: Option<u64>,
    /// Whether a step has read the stream yet.
    started: bool,
    /// The rows staged or published.
    rows: u64,
    /// The rest of the record batch being read, from the row a step reaches next.
    pending: Option<(arrow_array::RecordBatch, usize)>,
    /// The rows a first load's table has room for: reserved once from the rows
    /// expected, and again only if the rows outgrow it, by half again at least,
    /// since each time copies every column.
    room: usize,
    /// The load's status from the schema's metadata, and its source time, once
    /// the schema is read.
    status: Option<(LoadStatus, i64)>,
    target: Target,
}

impl Loading {
    /// The rows the stream holds, counted or estimated, and whether estimated.
    /// An estimate scales the rows of the batches read so far, the rest of the
    /// batch being sliced included, by the bytes the page expects over the bytes
    /// those batches took, and is never more than the load's row limit: a
    /// stream of more is refused, and a page's byte count may be anything.
    fn expected(&self) -> (Option<u64>, bool) {
        if let Some(rows) = self.counted {
            return (Some(rows), false);
        }
        let read = self.batches.position();
        let rows = self.announced();
        match self.expected_bytes {
            Some(bytes) if rows > 0 && read > 0 => {
                let estimate = (rows as f64 * bytes as f64 / read as f64).round();
                let most = self.load.max_rows.max(rows);
                let estimate = if estimate.is_finite() {
                    (estimate as u64).clamp(rows, most)
                } else {
                    most
                };
                (Some(estimate), true)
            }
            _ => (None, false),
        }
    }

    /// The rows to make room for, and whether estimated: those expected, unless
    /// the estimate rests on under a two-hundredth of them. A small first batch,
    /// which brings its rows to the screen sooner, may carry whole dictionaries,
    /// and so far fewer rows for its bytes than those after it.
    fn awaited(&self) -> (Option<u64>, bool) {
        match self.expected() {
            (Some(rows), true) if self.announced() < rows / 200 => (None, false),
            expected => expected,
        }
    }

    /// Whether the batches read since say the stream holds more rows than there
    /// is room for, while at most an eighth of them are in the table: copying its
    /// columns now costs little, and once they are full it doubles them.
    fn short_of_room(&self) -> bool {
        let awaited = self.awaited().0.unwrap_or(0);
        with_margin(awaited) > self.room as u64 / 100 * 101 && self.rows <= awaited / 8
    }

    /// The rows the headers of the batches read so far announce: those staged
    /// or published, and the rest of the batch being read a slice at a time.
    fn announced(&self) -> u64 {
        self.batches.rows().max(self.rows)
    }

    fn progress(&self, published: bool, waiting: bool, ended: bool) -> Progress {
        let (expected_rows, estimated) = self.expected();
        Progress {
            rows: self.rows,
            expected_rows,
            estimated,
            shown: matches!(self.target, Target::Growing { .. }),
            published,
            waiting,
            ended,
            read_bytes: self.batches.position() as u64,
        }
    }
}

/// What the last panic said, where it was, until the page takes it.
static PANIC: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);

/// Records each panic's message and location in [`PANIC`], for [`take_panic`],
/// then reports it as before. In the browser a panic aborts, which traps as
/// `unreachable`, the same as running out of memory does; the message tells
/// them apart.
fn record_panics() {
    static HOOK: std::sync::Once = std::sync::Once::new();
    HOOK.call_once(|| {
        let report = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |info| {
            let message = info.payload_as_str().unwrap_or("a panic with no message");
            let place = info.location().map_or_else(String::new, |l| {
                format!(" at {}:{}:{}", l.file(), l.line(), l.column())
            });
            *PANIC
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner) =
                Some(format!("panicked{place}: {message}"));
            report(info);
        }));
    });
}

/// What the engine's last panic said and where, once: after a trap, the page
/// asks it to tell a fault in the engine from running out of memory, which
/// aborts without one. It reads no worker, so it answers after a trap has
/// left the worker borrowed.
#[wasm_bindgen(js_name = takePanic)]
#[must_use]
pub fn take_panic() -> Option<String> {
    PANIC
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .take()
}

/// An export under way, and the table it reads, which it keeps if the page unloads
/// the dataset.
struct Exporting {
    table: SharedTable,
    csv: CsvExport,
}

/// Tables and a protocol session, for one page.
#[wasm_bindgen]
pub struct Worker {
    catalog: Arc<MemoryCatalog>,
    session: Session,
    /// The loads under way, by dataset.
    loads: BTreeMap<String, Loading>,
    /// The exports under way, by the page's ids.
    exports: BTreeMap<u32, Exporting>,
}

#[wasm_bindgen]
impl Worker {
    /// Creates a worker with no tables.
    #[wasm_bindgen(constructor)]
    #[must_use]
    pub fn new() -> Self {
        record_panics();
        let catalog = Arc::new(MemoryCatalog::new());
        let session = Session::new(Arc::clone(&catalog) as Arc<dyn Catalog>);
        Self {
            catalog,
            session,
            loads: BTreeMap::new(),
            exports: BTreeMap::new(),
        }
    }

    /// Starts loading or reloading dataset `name` from a stream whose bytes
    /// follow with [`Worker::add_load_bytes`], as [`Worker::begin`] does.
    /// `expected_bytes` is the stream's length, if the page knows it.
    ///
    /// # Errors
    ///
    /// Returns the reason the load cannot start.
    #[wasm_bindgen(js_name = beginLoad)]
    pub fn begin_load(
        &mut self,
        name: &str,
        primary_key: Option<String>,
        now_micros: f64,
        source_as_of_micros: Option<f64>,
        max_rows: u32,
        expected_bytes: Option<f64>,
    ) -> Result<(), JsError> {
        self.begin(
            name,
            load_of(primary_key, now_micros, source_as_of_micros, max_rows),
            expected_bytes.map(|b| b as u64),
        )
        .map_err(|e| JsError::new(&e))
    }

    /// Adds the next piece of a load's stream, which stays in the page's memory
    /// until a step reads past it.
    ///
    /// # Errors
    ///
    /// Returns an error if no load of `name` is under way, or its stream has
    /// ended.
    #[wasm_bindgen(js_name = addLoadBytes)]
    pub fn add_load_bytes(
        &mut self,
        name: &str,
        piece: &js_sys::Uint8Array,
    ) -> Result<(), JsError> {
        self.add_bytes(name, Box::new(JsBytes(piece.clone())))
            .map_err(|e| JsError::new(&e))
    }

    /// Says that every piece of a load's stream has come.
    ///
    /// # Errors
    ///
    /// Returns an error if no load of `name` is under way.
    #[wasm_bindgen(js_name = endLoadBytes)]
    pub fn end_load_bytes(&mut self, name: &str) -> Result<(), JsError> {
        self.end_bytes(name).map_err(|e| JsError::new(&e))
    }

    /// Reads the next record batch of a load, as [`Worker::step`] does, and
    /// returns where the load stands, as an object of [`Progress`]'s fields.
    ///
    /// # Errors
    ///
    /// Returns the reason the load is refused; it is then over.
    #[wasm_bindgen(js_name = stepLoad)]
    pub fn step_load(&mut self, name: &str) -> Result<JsValue, JsError> {
        self.step(name)
            .map(Progress::to_js)
            .map_err(|e| JsError::new(&e))
    }

    /// Ends a load whose stream has ended, as [`Worker::finish`] does, and
    /// returns the table's rows.
    ///
    /// # Errors
    ///
    /// Returns the reason the load is refused; it is then over.
    #[wasm_bindgen(js_name = finishLoad)]
    pub fn finish_load(&mut self, name: &str) -> Result<u64, JsError> {
        self.finish(name).map_err(|e| JsError::new(&e))
    }

    /// Drops dataset `name`, as [`Worker::unload`] does, and returns whether
    /// it was held.
    #[wasm_bindgen(js_name = unloadTable)]
    pub fn unload_table(&mut self, name: &str) -> bool {
        self.unload(name)
    }

    /// About how many bytes the tables held and the views open on them take,
    /// as [`Worker::held_bytes`] counts them.
    #[wasm_bindgen(js_name = heldBytes)]
    #[must_use]
    pub fn held_bytes_js(&self) -> f64 {
        self.held_bytes() as f64
    }

    /// Gives up a load, as [`Worker::abandon`] does.
    #[wasm_bindgen(js_name = abandonLoad)]
    pub fn abandon_load(&mut self, name: &str) {
        self.abandon(name);
    }

    /// Starts a CSV export, as [`Worker::start_csv`] does.
    ///
    /// # Errors
    ///
    /// Returns the reason the export cannot be made.
    #[wasm_bindgen(js_name = beginCsv)]
    pub fn begin_csv(
        &mut self,
        id: u32,
        layout_json: &str,
        load_version: Option<f64>,
    ) -> Result<(), JsError> {
        self.start_csv(id, layout_json, load_version.map(|v| v as u64))
            .map_err(|e| JsError::new(&e))
    }

    /// The next bytes of an export's file, as [`Worker::next_csv`] writes them, or
    /// undefined once it has them all.
    ///
    /// # Errors
    ///
    /// Returns the reason the export cannot go on; it is then over.
    #[wasm_bindgen(js_name = stepCsv)]
    pub fn step_csv(&mut self, id: u32) -> Result<Option<js_sys::Uint8Array>, JsError> {
        self.next_csv(id)
            .map(|rows| rows.map(|r| js_sys::Uint8Array::from(r.as_bytes())))
            .map_err(|e| JsError::new(&e))
    }

    /// Handles one encoded client message and returns the encoded replies.
    #[must_use]
    pub fn handle(&mut self, message: &[u8]) -> js_sys::Array {
        to_array(self.session.handle_bytes(message))
    }

    /// Brings open views up to date with reloaded tables and returns the pushed
    /// messages.
    #[must_use]
    pub fn refresh(&mut self) -> js_sys::Array {
        use prost::Message;
        to_array(
            self.session
                .refresh()
                .iter()
                .map(Message::encode_to_vec)
                .collect(),
        )
    }
}

impl Worker {
    /// Loads or reloads dataset `name` from an app's Arrow IPC stream, all of it
    /// at once, and returns the table's rows: [`Worker::begin`], the whole stream
    /// as one piece, and a step at a time to its end.
    ///
    /// # Errors
    ///
    /// Returns the reason the load is refused, as [`Worker::step`] and
    /// [`Worker::finish`] do. A refused reload keeps the table as it was.
    pub fn load<S: StreamSource + 'static>(
        &mut self,
        name: &str,
        arrow_ipc: S,
        load: &Load,
    ) -> Result<u64, String> {
        self.begin(name, load.clone(), None)?;
        self.add_bytes(name, Box::new(arrow_ipc))?;
        self.end_bytes(name)?;
        while !self.step(name)?.ended {}
        self.finish(name)
    }

    /// Starts loading or reloading dataset `name` from a stream whose pieces
    /// follow, with [`Worker::add_bytes`] as they arrive and [`Worker::end_bytes`]
    /// once they all have; [`Worker::step`] reads them a record batch at a time,
    /// and [`Worker::finish`] ends the load.
    ///
    /// A first load shows as it arrives: its table joins the catalog with its
    /// first batch, and each step that publishes hands the rows read so far to
    /// its views, which the next [`Worker::refresh`] brings up to date. A reload
    /// of an existing dataset is staged whole and checked before it changes the
    /// table, so its views keep the table as it was until the load finishes, and
    /// a refused reload leaves it so. `expected_bytes` is the stream's length, if
    /// the page knows it, from which the rows expected are estimated.
    ///
    /// # Errors
    ///
    /// Returns an error if a load of `name` is already under way.
    pub fn begin(
        &mut self,
        name: &str,
        load: Load,
        expected_bytes: Option<u64>,
    ) -> Result<(), String> {
        if self.loads.contains_key(name) {
            return Err(format!(
                "{name} is already loading; wait for that load to end"
            ));
        }
        let target = match self.catalog.get(name) {
            Some(existing) => Target::Reload {
                existing,
                staging: None,
            },
            None => Target::First,
        };
        let max_rows = load.max_rows;
        self.loads.insert(
            name.to_owned(),
            Loading {
                batches: StreamBatches::open(Pieces::new()).with_row_limit(max_rows),
                load,
                expected_bytes,
                counted: None,
                started: false,
                rows: 0,
                pending: None,
                room: 0,
                status: None,
                target,
            },
        );
        Ok(())
    }

    /// Adds the next piece of a load's stream.
    ///
    /// # Errors
    ///
    /// Returns an error if no load of `name` is under way, or its stream has
    /// ended.
    pub fn add_bytes(&mut self, name: &str, piece: Box<dyn StreamSource>) -> Result<(), String> {
        let source = self.loading(name)?.batches.source_mut();
        if source.is_whole() {
            return Err(format!("{name}'s stream has ended; it takes no more bytes"));
        }
        source.push(piece);
        Ok(())
    }

    /// Says that every piece of a load's stream has come.
    ///
    /// # Errors
    ///
    /// Returns an error if no load of `name` is under way.
    pub fn end_bytes(&mut self, name: &str) -> Result<(), String> {
        self.loading(name)?.batches.source_mut().end();
        Ok(())
    }

    /// Reads the next record batch of a load, if it has all arrived, and returns
    /// where the load stands.
    ///
    /// The first step of a stream that is whole counts its rows from the
    /// headers, and a stream of more than the load's `max_rows` is refused before
    /// any of it is decoded; a stream still arriving is refused at the first
    /// batch whose header takes it past them, before that batch is copied. Each
    /// batch is copied out of the page's pieces, decoded in place and added to
    /// the table or the reload's staging, then freed, as are the pieces read
    /// past; a step reads at most [`SLICE_ROWS`] rows of a batch, and the next
    /// step the rest. A first load publishes its first slice at once, then each
    /// time its rows have grown [`PUBLISH_GROWTH`] times over since, so its views
    /// rebuild a few times rather than once for each batch.
    ///
    /// # Errors
    ///
    /// Returns the reason the load is refused: too many rows, an invalid stream
    /// or status, or rows the table refuses. The load is then over: a first
    /// load's table leaves the catalog, and a refused reload keeps the table as it
    /// was, its views shown the failure.
    pub fn step(&mut self, name: &str) -> Result<Progress, String> {
        let stepped = self.step_once(name);
        if let Err(reason) = &stepped {
            self.give_up(name, reason);
        }
        stepped
    }

    /// Ends a load whose stream has ended, and returns the table's rows. A first
    /// load publishes its last rows and counts the NaNs its status says the API
    /// blanked; a reload applies whole, as a diff for a keyed table, to its views
    /// at the next [`Worker::refresh`].
    ///
    /// # Errors
    ///
    /// Returns the reason the load is refused, such as keys a reload repeats; the
    /// load is then over, as a refused step's is.
    pub fn finish(&mut self, name: &str) -> Result<u64, String> {
        let finished = self.finish_once(name).map_err(|e| format!("{name}: {e}"));
        if let Err(reason) = &finished {
            self.give_up(name, reason);
        }
        finished
    }

    /// Gives up a load, as when its stream failed on its way to the page: a first
    /// load's table leaves the catalog, and a reload's table stays as it was.
    /// Views already open on a first load's rows say it failed.
    pub fn abandon(&mut self, name: &str) {
        self.give_up(
            name,
            &format!("{name}'s load was given up before its stream ended"),
        );
    }

    /// Gives up a load for `reason`, as [`Worker::abandon`] does.
    fn give_up(&mut self, name: &str, reason: &str) {
        let Some(loading) = self.loads.remove(name) else {
            return;
        };
        match loading.target {
            Target::Reload { .. } => {}
            Target::First => {
                self.catalog.remove(name);
            }
            Target::Growing { state, .. } => {
                // Views open on the rows published so far keep the table until
                // they close: they show it failed rather than those rows alone.
                if let Ok(mut state) = state.write() {
                    state.failed(reason.to_owned(), loading.load.now_micros);
                }
                self.catalog.remove(name);
            }
        }
    }

    /// Drops dataset `name`, giving up any load of it under way, and returns
    /// whether it was held. Views open on it keep its table until they close,
    /// and the memory then goes back to the engine's allocator; WebAssembly's
    /// memory itself never shrinks.
    pub fn unload(&mut self, name: &str) -> bool {
        let loading = self.loads.remove(name).is_some();
        self.catalog.remove(name).is_some() || loading
    }

    /// About how many bytes the tables held take, with what the views open on
    /// them hold besides, such as a pivot's tree.
    #[must_use]
    pub fn held_bytes(&self) -> usize {
        self.catalog.held_bytes() + self.session.views_heap_bytes()
    }

    fn loading(&mut self, name: &str) -> Result<&mut Loading, String> {
        self.loads
            .get_mut(name)
            .ok_or_else(|| format!("{name} has no load under way"))
    }

    fn step_once(&mut self, name: &str) -> Result<Progress, String> {
        let loading = self.loading(name)?;
        let most = loading.load.max_rows;
        let fix = "a table in the browser holds; have its API filter or aggregate the data to fit";
        let too_many = |rows: Option<u64>| match rows {
            Some(rows) => format!("{name} has {rows} rows, more than the {most} {fix}"),
            None => format!("{name} has more than the {most} rows {fix}"),
        };
        if !loading.started && loading.batches.source().is_whole() {
            let rows =
                stream_rows_of(loading.batches.source()).map_err(|e| format!("{name}: {e}"))?;
            if rows > most {
                return Err(too_many(Some(rows)));
            }
            loading.counted = Some(rows);
        }
        loading.started = true;
        let (batch, at) = match loading.pending.take() {
            Some(pending) => pending,
            None => {
                let step = match loading.batches.step() {
                    Ok(step) => step,
                    Err(_) if loading.batches.past_limit() => return Err(too_many(None)),
                    Err(error) => return Err(format!("{name}: {error}")),
                };
                let reached = loading.batches.position();
                loading.batches.source_mut().release(reached);
                match step {
                    Step::Waiting => return Ok(loading.progress(false, true, false)),
                    Step::End => return Ok(loading.progress(false, false, true)),
                    Step::Batch(batch) => (batch, 0),
                }
            }
        };
        // A slice of the batch, with the rest kept for the next steps: zero-copy.
        let length = (batch.num_rows() - at).min(SLICE_ROWS);
        let slice = batch.slice(at, length);
        if at + length < batch.num_rows() {
            loading.pending = Some((batch, at + length));
        }
        let published = self
            .take_batch(name, &slice)
            .map_err(|e| format!("{name}: {e}"))?;
        Ok(self.loading(name)?.progress(published, false, false))
    }

    /// Adds a record batch to its load, and returns whether it published rows.
    fn take_batch(&mut self, name: &str, batch: &arrow_array::RecordBatch) -> Result<bool, String> {
        let catalog = Arc::clone(&self.catalog);
        let loading = self.loads.get_mut(name).expect("a load under way");
        let schema = loading
            .batches
            .schema()
            .expect("a batch comes after the schema");
        if loading.status.is_none() {
            loading.status = Some(status_of(&schema, &loading.load)?);
        }
        let as_of = loading.status.as_ref().map_or(NO_SOURCE_TIME, |(_, t)| *t);
        let now = loading.load.now_micros;
        loading.rows += batch.num_rows() as u64;
        let rows = loading.rows;
        let needed = usize::try_from(rows).unwrap_or(usize::MAX);
        if needed > loading.room || loading.short_of_room() {
            loading.room = room_for(
                loading.announced(),
                loading.awaited(),
                loading.room,
                loading.load.max_rows,
            );
        }
        let room = loading.room;
        let locked = || "the table is unavailable after an internal error".to_owned();
        match &mut loading.target {
            Target::First => {
                let options = TableOptions {
                    primary_key: loading.load.primary_key.clone(),
                };
                let mut table = Table::new(&schema, options).map_err(|e| e.to_string())?;
                table.reserve(room);
                let mut state = TableState::new(table, now, as_of);
                state.extend(batch).map_err(|e| e.to_string())?;
                state.publish();
                let state = Arc::new(RwLock::new(state));
                catalog.insert(name, Arc::clone(&state));
                loading.target = Target::Growing { state, shown: rows };
                Ok(true)
            }
            Target::Growing { state, shown } => {
                let mut state = state.write().map_err(|_| locked())?;
                state.table.reserve(room);
                state.extend(batch).map_err(|e| e.to_string())?;
                // Each time the rows have grown fourfold, so views rebuild, and the
                // page draws them, a few times rather than for each batch.
                let due = rows >= shown.saturating_mul(PUBLISH_GROWTH);
                if due {
                    state.publish();
                    *shown = rows;
                }
                Ok(due)
            }
            Target::Reload { existing, staging } => {
                let mut state = existing.write().map_err(|_| locked())?;
                let staging = staging.get_or_insert_with(|| Box::new(state.table.staging()));
                // Rows the table refuses are a failed refresh, which its views
                // show; a broken stream never reached the table.
                state
                    .stage(staging, batch, now)
                    .map_err(|e| e.to_string())?;
                Ok(false)
            }
        }
    }

    fn finish_once(&mut self, name: &str) -> Result<u64, String> {
        let loading = self.loading(name)?;
        if !matches!(
            loading.batches.step().map_err(|e| e.to_string())?,
            Step::End
        ) {
            return Err("the load was finished before its stream ended".to_owned());
        }
        let loading = self.loads.remove(name).expect("a load under way");
        let schema = loading
            .batches
            .schema()
            .ok_or_else(|| "the stream has no schema".to_owned())?;
        let (status, as_of) = match loading.status {
            Some(status) => status,
            None => status_of(&schema, &loading.load)?,
        };
        let now = loading.load.now_micros;
        let locked = || "the table is unavailable after an internal error".to_owned();
        match loading.target {
            Target::First => {
                // A stream with no rows: an empty table of its schema.
                let options = TableOptions {
                    primary_key: loading.load.primary_key.clone(),
                };
                let mut state = TableState::from_batches(&schema, &[], options, now, as_of)
                    .map_err(|e| e.to_string())?;
                state.count_upstream_nans(&status.nans_to_null);
                let rows = state.table.num_rows() as u64;
                self.catalog.insert(name, Arc::new(RwLock::new(state)));
                Ok(rows)
            }
            Target::Growing { state, .. } => {
                let mut state = state.write().map_err(|_| locked())?;
                state.finish_growth();
                state.count_upstream_nans(&status.nans_to_null);
                Ok(state.table.num_rows() as u64)
            }
            Target::Reload { existing, staging } => {
                let mut state = existing.write().map_err(|_| locked())?;
                let staging = staging.map_or_else(|| state.table.staging(), |staged| *staged);
                let report = state
                    .reload_staged(staging, now, as_of)
                    .map_err(|e| e.to_string())?;
                state.count_upstream_nans(&status.nans_to_null);
                Ok(report.rows as u64)
            }
        }
    }

    /// Starts export `id` of the layout's view as CSV, at the load the screen shows
    /// if `load_version` gives it; [`Worker::next_csv`] writes it.
    ///
    /// # Errors
    ///
    /// Returns the reason the export cannot be made.
    pub fn start_csv(
        &mut self,
        id: u32,
        layout_json: &str,
        load_version: Option<u64>,
    ) -> Result<(), String> {
        let layout = Layout::from_json(layout_json).map_err(|e| e.to_string())?;
        // A first load's rows so far are not the table: a file has no status bar
        // to say more are coming.
        if self
            .loads
            .get(&layout.dataset)
            .is_some_and(|l| !matches!(l.target, Target::Reload { .. }))
        {
            return Err(format!(
                "{} is still loading; export it once it has loaded",
                layout.dataset
            ));
        }
        let table = self.catalog.open(&layout.dataset, &layout.parameters)?;
        let csv = CsvExport::new(&read_table(&table)?.table, layout, load_version)
            .map_err(|e| e.to_string())?;
        self.exports.insert(id, Exporting { table, csv });
        Ok(())
    }

    /// The next rows of export `id`, or `None` once it has written them all and is
    /// over. It reads the page's own view of the layout while one is open, rather
    /// than build another.
    ///
    /// # Errors
    ///
    /// Returns the reason the export cannot go on, such as a reload since it
    /// started; it is then over.
    pub fn next_csv(&mut self, id: u32) -> Result<Option<String>, String> {
        let Some(mut export) = self.exports.remove(&id) else {
            return Ok(None);
        };
        let rows = export
            .csv
            .step(
                &read_table(&export.table)?.table,
                self.session.grids_on(&export.table),
            )
            .map_err(|e| e.to_string())?;
        if rows.is_some() {
            self.exports.insert(id, export);
        }
        Ok(rows)
    }

    /// Handles one encoded client message and returns the encoded replies, as
    /// [`Worker::handle`] does for JavaScript.
    #[must_use]
    pub fn handle_bytes(&mut self, message: &[u8]) -> Vec<Vec<u8>> {
        self.session.handle_bytes(message)
    }
}

impl Default for Worker {
    fn default() -> Self {
        Self::new()
    }
}

/// How much an estimate of a stream's rows is raised before the table makes
/// room for them, in hundredths: the bytes read so far include the schema, so
/// the estimate falls a little short, and room that falls short at the last
/// batch doubles every column.
const ESTIMATE_MARGIN_PERCENT: u64 = 3;

/// An estimate of a stream's rows with its margin.
fn with_margin(estimate: u64) -> u64 {
    estimate.saturating_add(estimate.saturating_mul(ESTIMATE_MARGIN_PERCENT) / 100)
}

/// The rows a load that has room for `room` makes room for once the batches it
/// has read announce `announced`: those counted, or those estimated with a
/// margin, and never fewer than announced. Room that is outgrown grows by half
/// again at least, as a vector grows, so a stream that says nothing of its
/// length, as a gzipped or chunked response does not, copies its columns a few
/// times rather than once a batch; or by an eighth where an estimate fell short,
/// as it does by little. The table gives back what it did not use once the load
/// ends, but the memory it took to copy into stays the page's.
fn room_for(
    announced: u64,
    (expected, estimated): (Option<u64>, bool),
    room: usize,
    max_rows: u64,
) -> usize {
    let expected = match expected {
        Some(rows) if estimated => with_margin(rows),
        Some(rows) => rows,
        None => announced,
    };
    // Never room for more rows than the load may hold, whatever the stream
    // announces or the page expects: a stream of more is refused.
    let most = usize::try_from(max_rows.max(announced)).unwrap_or(usize::MAX);
    let wanted = usize::try_from(expected.max(announced))
        .unwrap_or(usize::MAX)
        .min(most);
    if wanted <= room {
        return room;
    }
    let more = if estimated { room / 8 } else { room / 2 };
    wanted.max(room.saturating_add(more).min(most))
}

/// A load's status from its stream's schema, and its source time: the time the
/// page passes, or else the stream's, or else none.
fn status_of(schema: &arrow_schema::Schema, load: &Load) -> Result<(LoadStatus, i64), String> {
    let status = LoadStatus::from_schema(schema).map_err(|e| e.to_string())?;
    let as_of = load
        .source_as_of_micros
        .or(status.source_as_of_micros)
        .unwrap_or(NO_SOURCE_TIME);
    Ok((status, as_of))
}

/// A load's options, from the page's arguments.
fn load_of(
    primary_key: Option<String>,
    now_micros: f64,
    source_as_of_micros: Option<f64>,
    max_rows: u32,
) -> Load {
    Load {
        primary_key,
        now_micros: now_micros as i64,
        source_as_of_micros: source_as_of_micros.map(|m| m as i64),
        max_rows: u64::from(max_rows),
    }
}

/// Bytes the page holds, read from WebAssembly a piece at a time.
struct JsBytes(js_sys::Uint8Array);

impl StreamSource for JsBytes {
    fn len(&self) -> usize {
        self.0.length() as usize
    }

    fn read(&self, at: usize, out: &mut [u8]) {
        let end = at + out.len();
        self.0.subarray(at as u32, end as u32).copy_to(out);
    }
}

fn to_array(messages: Vec<Vec<u8>>) -> js_sys::Array {
    messages
        .into_iter()
        .map(|m| JsValue::from(js_sys::Uint8Array::from(m.as_slice())))
        .collect()
}

#[cfg(all(test, not(target_arch = "wasm32")))]
mod tests {
    use std::collections::HashMap;

    use arrow_array::{Float64Array, Int64Array, RecordBatch, StringArray};
    use arrow_schema::{DataType, Field, Schema};
    use parallax_protocol::v1::{
        ClientMessage, CloseView, OpenView, ServerMessage, SetViewport, TableStatus, UpdateView,
        client_message, server_message::Body,
    };
    use parallax_session::LOAD_METADATA;
    use prost::Message;

    use super::*;

    /// An app's stream of `rows` rows in batches of at most 1,000, with `status`
    /// in its schema metadata; every seventh price is NaN.
    fn stream(rows: i64, status: Option<&str>) -> Vec<u8> {
        stream_in(rows, 1_000, status)
    }

    /// [`stream`]'s rows in batches of at most `batch_rows`, and every eleventh
    /// ticker null.
    fn stream_in(rows: i64, batch_rows: i64, status: Option<&str>) -> Vec<u8> {
        let fields = vec![
            Field::new("id", DataType::Int64, false),
            Field::new("ticker", DataType::Utf8, true),
            Field::new("price", DataType::Float64, true),
        ];
        let metadata: HashMap<String, String> = status
            .map(|s| [(LOAD_METADATA.to_owned(), s.to_owned())].into())
            .unwrap_or_default();
        let schema = Arc::new(Schema::new_with_metadata(fields, metadata));
        let mut out = Vec::new();
        let mut writer = arrow_ipc::writer::StreamWriter::try_new(&mut out, &schema).unwrap();
        for start in (0..rows).step_by(batch_rows as usize) {
            let ids: Vec<i64> = (start..(start + batch_rows).min(rows)).collect();
            let batch = RecordBatch::try_new(
                Arc::clone(&schema),
                vec![
                    Arc::new(Int64Array::from(ids.clone())),
                    Arc::new(StringArray::from_iter(
                        ids.iter()
                            .map(|i| (i % 11 != 3).then(|| format!("T{}", i % 13))),
                    )),
                    Arc::new(Float64Array::from_iter_values(
                        ids.iter()
                            .map(|&i| if i % 7 == 0 { f64::NAN } else { i as f64 / 4.0 }),
                    )),
                ],
            )
            .unwrap();
            writer.write(&batch).unwrap();
        }
        writer.finish().unwrap();
        drop(writer);
        out
    }

    /// `bytes` with every record batch's body overwritten with 0xFF, its headers
    /// left as they were.
    fn garbled(mut bytes: Vec<u8>) -> Vec<u8> {
        let mut at = 0;
        while at + 8 <= bytes.len() {
            let size = u32::from_le_bytes(bytes[at + 4..at + 8].try_into().unwrap()) as usize;
            if size == 0 {
                break;
            }
            let header = at + 8..at + 8 + size;
            let message = arrow_ipc::root_as_message(&bytes[header.clone()]).unwrap();
            let body = usize::try_from(message.bodyLength()).unwrap();
            let batch = message.header_as_record_batch().is_some();
            if batch {
                bytes[header.end..header.end + body].fill(0xFF);
            }
            at = header.end + body;
        }
        bytes
    }

    fn load(max_rows: u64) -> Load {
        Load {
            primary_key: None,
            now_micros: 5_000,
            source_as_of_micros: None,
            max_rows,
        }
    }

    fn send(worker: &mut Worker, request_id: u64, body: client_message::Body) -> Vec<Body> {
        let bytes = ClientMessage {
            request_id,
            body: Some(body),
        }
        .encode_to_vec();
        worker
            .handle_bytes(&bytes)
            .iter()
            .map(|reply| {
                ServerMessage::decode(reply.as_slice())
                    .unwrap()
                    .body
                    .unwrap()
            })
            .collect()
    }

    /// Opens a flat view of `dataset` and returns its status and first frame's
    /// source time.
    fn open(worker: &mut Worker, view_id: u32, dataset: &str) -> (TableStatus, i64) {
        let mut replies = send(
            worker,
            u64::from(view_id) * 2,
            client_message::Body::OpenView(OpenView {
                view_id,
                dataset: dataset.into(),
                parameters: HashMap::new(),
                layout_json: r#"{"version":1}"#.into(),
            }),
        );
        replies.extend(send(
            worker,
            u64::from(view_id) * 2 + 1,
            client_message::Body::SetViewport(SetViewport {
                view_id,
                first_row: 0,
                row_count: 10,
                first_column: 0,
                column_count: 3,
            }),
        ));
        let status = replies
            .iter()
            .find_map(|r| match r {
                Body::ViewOpened(o) => o.status.clone(),
                _ => None,
            })
            .unwrap_or_else(|| panic!("{replies:?}"));
        let as_of = replies
            .iter()
            .find_map(|r| match r {
                Body::Frame(f) => Some(f.source_as_of_micros),
                _ => None,
            })
            .unwrap_or_else(|| panic!("{replies:?}"));
        (status, as_of)
    }

    #[test]
    fn an_unloaded_table_leaves_the_catalog_and_its_bytes_with_it() {
        let mut worker = Worker::new();
        assert_eq!(worker.held_bytes(), 0);
        worker
            .load("small", stream(1_000, None), &load(10_000))
            .unwrap();
        let small = worker.held_bytes();
        worker
            .load("large", stream(9_000, None), &load(10_000))
            .unwrap();
        let both = worker.held_bytes();
        // Three columns of 9,000 rows: at least 8 + 1 + 8 bytes each.
        assert!(both - small >= 9_000 * 17, "{small} then {both}");
        assert!(worker.unload("large"));
        assert_eq!(worker.held_bytes(), small);
        assert!(!worker.unload("large"), "it is gone");
        assert!(worker.catalog.get("large").is_none());
        // A load under way is given up with its table.
        worker.begin("arriving", load(10_000), None).unwrap();
        worker
            .add_bytes("arriving", Box::new(stream(500, None)))
            .unwrap();
        worker.step("arriving").unwrap();
        assert!(worker.unload("arriving"));
        assert!(worker.add_bytes("arriving", Box::new(Vec::new())).is_err());
        assert!(worker.unload("small"));
        assert_eq!(worker.held_bytes(), 0);
    }

    #[test]
    fn the_bytes_held_grow_as_a_pivot_opens_and_fall_as_it_closes() {
        let mut worker = Worker::new();
        worker
            .load("trades", stream(20_000, None), &load(100_000))
            .unwrap();
        let tables = worker.held_bytes();
        let layout = r#"{"version":1,"group_by":["id"],"measures":[{"aggregate":"sum","column":"price"},{"aggregate":"distinct_count","column":"ticker"}],"expand_depth":1}"#;
        let opened = send(
            &mut worker,
            1,
            client_message::Body::OpenView(OpenView {
                view_id: 1,
                dataset: "trades".into(),
                parameters: HashMap::new(),
                layout_json: layout.into(),
            }),
        );
        assert!(
            opened.iter().any(|b| matches!(b, Body::ViewOpened(_))),
            "{opened:?}"
        );
        let pivot = worker.held_bytes();
        // 20,000 groups, each a node with its cells and a set of its tickers.
        assert!(pivot - tables >= 20_000 * 100, "{tables} then {pivot}");
        send(
            &mut worker,
            2,
            client_message::Body::CloseView(CloseView { view_id: 1 }),
        );
        assert_eq!(worker.held_bytes(), tables);
    }

    #[test]
    fn an_export_of_an_open_pivots_layout_reads_that_pivot() {
        let layout = r#"{"version":1,"dataset":"trades","group_by":["ticker"],"measures":[{"aggregate":"sum","column":"price"}],"expanded":[{"path":["T3"],"expanded":true}]}"#;
        let mut fresh = Worker::new();
        fresh
            .load("trades", stream(5_000, None), &load(100_000))
            .unwrap();
        let built = csv(&mut fresh, layout, None).unwrap();
        let mut worker = Worker::new();
        worker
            .load("trades", stream(5_000, None), &load(100_000))
            .unwrap();
        send(
            &mut worker,
            1,
            client_message::Body::OpenView(OpenView {
                view_id: 1,
                dataset: "trades".into(),
                parameters: HashMap::new(),
                layout_json: layout.into(),
            }),
        );
        let viewport = |worker: &mut Worker, id| {
            send(
                worker,
                id,
                client_message::Body::SetViewport(SetViewport {
                    view_id: 1,
                    first_row: 0,
                    row_count: 50,
                    first_column: 0,
                    column_count: 5,
                }),
            )
        };
        let before = viewport(&mut worker, 2);
        assert!(csv(&mut worker, layout, None).unwrap() == built);
        // The pivot shows as it did, its groups as they were opened.
        assert_eq!(viewport(&mut worker, 3), before);
    }

    #[test]
    fn a_load_is_refused_past_the_row_limit_before_it_is_decoded() {
        let mut worker = Worker::new();
        assert_eq!(
            worker.load("at", stream(2_500, None), &load(2_500)),
            Ok(2_500)
        );
        let error = worker
            .load("past", stream(2_501, None), &load(2_500))
            .unwrap_err();
        assert_eq!(
            error,
            "past has 2501 rows, more than the 2500 a table in the browser holds; have its API filter or aggregate the data to fit"
        );
        // A stream counted whole is refused by its headers alone: its bodies
        // here are garbage, which decoding would refuse for another reason.
        assert_eq!(
            worker.load("garbled", garbled(stream(3_000, None)), &load(2_500)),
            Err("garbled has 3000 rows, more than the 2500 a table in the browser holds; have its API filter or aggregate the data to fit".to_owned())
        );
        assert!(
            worker
                .load("garbled", garbled(stream(2_000, None)), &load(2_500))
                .unwrap_err()
                .starts_with("garbled: "),
            "within the limit, the same garbage is read, and refused"
        );
        assert!(
            worker
                .load("garbage", b"not arrow".to_vec(), &load(10))
                .unwrap_err()
                .starts_with("garbage: ")
        );
    }

    /// A stream of one row whose decimal column's schema says `precision` and
    /// `scale`, which Arrow itself would refuse to build.
    fn decimal_stream(precision: u8, scale: i8) -> Vec<u8> {
        let data_type = DataType::Decimal128(precision, scale);
        let schema = Arc::new(Schema::new(vec![Field::new(
            "amount",
            data_type.clone(),
            true,
        )]));
        let amounts =
            arrow_array::Decimal128Array::from(vec![Some(12_345)]).with_data_type(data_type);
        let batch = RecordBatch::try_new(Arc::clone(&schema), vec![Arc::new(amounts)]).unwrap();
        let mut out = Vec::new();
        let mut writer = arrow_ipc::writer::StreamWriter::try_new(&mut out, &schema).unwrap();
        writer.write(&batch).unwrap();
        writer.finish().unwrap();
        drop(writer);
        out
    }

    #[test]
    fn a_decimal_arrow_does_not_allow_is_refused_rather_than_trapping() {
        let mut worker = Worker::new();
        for (precision, scale) in [(0, 0), (39, 2), (10, 12)] {
            let error = worker
                .load("amounts", decimal_stream(precision, scale), &load(10))
                .unwrap_err();
            assert_eq!(
                error,
                format!(
                    "amounts: column amount has unsupported type Decimal128({precision}, {scale})"
                )
            );
            assert!(worker.catalog.get("amounts").is_none());
        }
        assert_eq!(
            worker.load("amounts", decimal_stream(10, 2), &load(10)),
            Ok(1)
        );
    }

    #[test]
    fn the_status_comes_from_the_streams_metadata_unless_the_app_passes_it() {
        let mut worker = Worker::new();
        let status = r#"{"source_as_of_micros": 1200, "nans_to_null": [["price", 5]]}"#;
        worker
            .load("app", stream(70, Some(status)), &load(100))
            .unwrap();
        let (opened, as_of) = open(&mut worker, 1, "app");
        assert_eq!(as_of, 1_200);
        assert_eq!(opened.loaded_at_micros, 5_000);
        // Ten NaNs in the stream, every seventh of 70 rows, and five the API blanked.
        let nans: Vec<(String, u64)> = opened
            .nans_to_null
            .iter()
            .map(|c| (c.column.clone(), c.count))
            .collect();
        assert_eq!(nans, vec![("price".to_owned(), 15)]);
        // Without a status the table has no source time, never the time the app
        // received the bytes, and a time the app passes wins over the stream's.
        worker.load("plain", stream(10, None), &load(100)).unwrap();
        assert_eq!(open(&mut worker, 2, "plain").1, 0);
        let passed = Load {
            source_as_of_micros: Some(900),
            ..load(100)
        };
        worker
            .load("passed", stream(10, Some(status)), &passed)
            .unwrap();
        assert_eq!(open(&mut worker, 3, "passed").1, 900);
        // A malformed status refuses the load, naming the dataset.
        let bad = stream(10, Some(r#"{"nans_to_null": [["volume", 1]]}"#));
        assert_eq!(
            worker.load("bad", bad, &load(100)).unwrap_err(),
            "bad: the load status counts NaNs in volume, which the data does not have"
        );
    }

    #[test]
    fn a_second_load_reloads_the_table_for_its_open_views() {
        let mut worker = Worker::new();
        worker.load("app", stream(50, None), &load(100)).unwrap();
        let (first, _) = open(&mut worker, 1, "app");
        assert_eq!(first.rows, 50);
        let status = r#"{"source_as_of_micros": 7000}"#;
        assert_eq!(
            worker.load("app", stream(80, Some(status)), &load(100)),
            Ok(80)
        );
        let pushed: Vec<Body> = worker
            .session
            .refresh()
            .into_iter()
            .filter_map(|m| m.body)
            .collect();
        assert!(
            pushed
                .iter()
                .any(|b| matches!(b, Body::Frame(f) if f.total_rows == 80 && f.source_as_of_micros == 7_000)),
            "{pushed:?}"
        );
        // A reload past the limit leaves the table as it was.
        assert!(worker.load("app", stream(101, None), &load(100)).is_err());
        assert_eq!(open(&mut worker, 2, "app").0.rows, 80);
    }

    /// The total rows of each frame a refresh pushes.
    fn refreshed_rows(worker: &mut Worker) -> Vec<u64> {
        worker
            .session
            .refresh()
            .into_iter()
            .filter_map(|m| match m.body {
                Some(Body::Frame(f)) => Some(f.total_rows),
                _ => None,
            })
            .collect()
    }

    /// Steps a load until it waits or ends, and returns the progress of each
    /// step that read a batch.
    fn step_all(worker: &mut Worker, name: &str) -> Vec<Progress> {
        let mut read = Vec::new();
        loop {
            let progress = worker.step(name).unwrap();
            if progress.waiting || progress.ended {
                return read;
            }
            read.push(progress);
        }
    }

    #[test]
    fn a_first_load_shows_its_rows_as_they_arrive() {
        let bytes = stream(10_000, None);
        let mut worker = Worker::new();
        let keyed = Load {
            primary_key: Some("id".into()),
            ..load(20_000)
        };
        worker
            .begin("app", keyed, Some(bytes.len() as u64))
            .unwrap();
        let mut pieces = bytes.chunks(4_096);
        // Nothing shows before the first batch has all come.
        worker
            .add_bytes("app", Box::new(pieces.next().unwrap().to_vec()))
            .unwrap();
        assert!(step_all(&mut worker, "app").is_empty());
        assert!(worker.catalog.get("app").is_none());
        let mut shown = Vec::new();
        let mut opened = false;
        for piece in pieces {
            worker.add_bytes("app", Box::new(piece.to_vec())).unwrap();
            for progress in step_all(&mut worker, "app") {
                assert!(progress.shown && progress.estimated, "{progress:?}");
                // The estimate comes from the bytes: every batch is the same size.
                let expected = progress.expected_rows.unwrap();
                assert!((9_800..=10_200).contains(&expected), "{progress:?}");
                if !progress.published {
                    continue;
                }
                if opened {
                    shown.extend(refreshed_rows(&mut worker));
                } else {
                    // A view opens on the rows so far.
                    let (status, _) = open(&mut worker, 1, "app");
                    shown.push(status.rows);
                    opened = true;
                }
            }
        }
        // A file of the rows so far would read as the whole table.
        let layout = r#"{"version":1,"dataset":"app"}"#;
        let refused = csv(&mut worker, layout, None).unwrap_err();
        assert_eq!(
            refused,
            "app is still loading; export it once it has loaded"
        );
        worker.end_bytes("app").unwrap();
        assert!(worker.step("app").unwrap().ended);
        assert_eq!(worker.finish("app"), Ok(10_000));
        shown.extend(refreshed_rows(&mut worker));
        // Published at the first batch, then each time the rows grew fourfold, and at the end.
        assert_eq!(shown, vec![1_000, 4_000, 10_000]);
        assert!(csv(&mut worker, layout, None).is_ok());
        // A reload by key applies as a diff to the table the load grew.
        assert_eq!(
            worker.load("app", stream(10_000, None), &load(20_000)),
            Ok(10_000)
        );
    }

    #[test]
    fn a_large_batch_is_read_a_slice_at_a_time_into_the_same_table() {
        let rows = SLICE_ROWS as i64 * 2 + 500;
        let mut sliced = Worker::new();
        sliced.begin("app", load(100_000), None).unwrap();
        sliced
            .add_bytes("app", Box::new(stream_in(rows, rows, None)))
            .unwrap();
        sliced.end_bytes("app").unwrap();
        let read: Vec<(u64, bool)> = step_all(&mut sliced, "app")
            .iter()
            .map(|p| (p.rows, p.published))
            .collect();
        let slice = SLICE_ROWS as u64;
        assert_eq!(
            read,
            vec![(slice, true), (slice * 2, false), (rows as u64, false)]
        );
        assert_eq!(sliced.finish("app"), Ok(rows as u64));
        // The same rows in small batches, which no step slices, export the same.
        let mut whole = Worker::new();
        whole
            .load("app", stream_in(rows, 1_000, None), &load(100_000))
            .unwrap();
        let layout = r#"{"version":1,"dataset":"app"}"#;
        assert_eq!(
            csv(&mut sliced, layout, None),
            csv(&mut whole, layout, None)
        );
    }

    /// A stream of `rows` ids and a dictionary-encoded comment that is null in
    /// every row, as `dictionary_encode()` of an empty column sends it.
    fn null_comments(rows: i64) -> Vec<u8> {
        use arrow_array::{DictionaryArray, Int32Array, types::Int32Type};
        let comment = DataType::Dictionary(Box::new(DataType::Int32), Box::new(DataType::Utf8));
        let schema = Arc::new(Schema::new(vec![
            Field::new("id", DataType::Int64, false),
            Field::new("comment", comment, true),
        ]));
        let keys = Int32Array::from(vec![None; rows as usize]);
        let values = Arc::new(StringArray::from(Vec::<&str>::new()));
        let comments = DictionaryArray::<Int32Type>::try_new(keys, values).unwrap();
        let batch = RecordBatch::try_new(
            Arc::clone(&schema),
            vec![
                Arc::new(Int64Array::from_iter_values(0..rows)),
                Arc::new(comments),
            ],
        )
        .unwrap();
        let mut out = Vec::new();
        let mut writer = arrow_ipc::writer::StreamWriter::try_new(&mut out, &schema).unwrap();
        writer.write(&batch).unwrap();
        writer.finish().unwrap();
        drop(writer);
        out
    }

    /// A stream of `rows` ids in batches of at most `batch_rows`: one column of
    /// eight bytes a row, so that the table's bytes follow its room.
    fn ids_in(rows: i64, batch_rows: i64) -> Vec<u8> {
        let schema = Arc::new(Schema::new(vec![Field::new("id", DataType::Int64, false)]));
        let mut out = Vec::new();
        let mut writer = arrow_ipc::writer::StreamWriter::try_new(&mut out, &schema).unwrap();
        for start in (0..rows).step_by(batch_rows as usize) {
            let ids = Int64Array::from_iter_values(start..(start + batch_rows).min(rows));
            writer
                .write(&RecordBatch::try_new(Arc::clone(&schema), vec![Arc::new(ids)]).unwrap())
                .unwrap();
        }
        writer.finish().unwrap();
        drop(writer);
        out
    }

    /// Loads `bytes` as a stream still arriving, so that its rows are not
    /// counted first, with `expected_bytes` as a response's length says, and
    /// returns how many times the table made room for more rows, and the rows
    /// it has room for once loaded.
    fn reallocations(bytes: Vec<u8>, expected_bytes: Option<u64>) -> (usize, usize) {
        let mut worker = Worker::new();
        worker
            .begin("app", load(10_000_000), expected_bytes)
            .unwrap();
        worker.add_bytes("app", Box::new(bytes)).unwrap();
        let mut held = 0;
        let mut grew = 0;
        loop {
            let progress = worker.step("app").unwrap();
            // Between reservations the table's bytes grow by a bit or two a row,
            // of its validity and its live rows, whose bitmap doubles at a
            // publish, by 32 KB at most here; a reservation grows them by 8
            // bytes a row of room, by 64 KB at least.
            let now = worker.held_bytes();
            if now > held + 49_152 {
                grew += 1;
            }
            held = now;
            if progress.waiting || progress.ended {
                break;
            }
        }
        worker.end_bytes("app").unwrap();
        while !worker.step("app").unwrap().ended {}
        let rows = worker.finish("app").unwrap();
        let shared = worker.catalog.get("app").unwrap();
        let room = read_table(&shared).unwrap().table.heap_bytes() / 8;
        assert!(room >= rows as usize);
        (grew, room)
    }

    #[test]
    fn a_stream_with_no_length_grows_its_columns_a_few_times() {
        let rows = 300_000;
        // One batch: the batch's header says how many rows follow, with or
        // without the stream's length.
        let one = ids_in(rows, rows);
        let length = Some(one.len() as u64);
        assert_eq!(reallocations(one.clone(), None).0, 1);
        assert_eq!(reallocations(one, length).0, 1);
        // Many batches and no length, as a gzipped or chunked response comes:
        // the room grows by half again each time it is outgrown, so about ten
        // times from the first batch to 300,000 rows, and once loaded the
        // table gives back what it did not use.
        let (grew, room) = reallocations(ids_in(rows, 1_000), None);
        assert!(grew <= 15, "{grew} reallocations");
        assert!(room < rows as usize * 11 / 10, "room for {room} rows");
        // With the length, the estimate makes room once, or twice when it
        // falls short.
        let many = ids_in(rows, 1_000);
        let length = Some(many.len() as u64);
        assert!(reallocations(many, length).0 <= 2);
    }

    #[test]
    fn a_small_first_batch_of_few_rows_for_its_bytes_makes_room_again_early() {
        // A hundred rows of long text, then rows of short: the first batch says the
        // stream holds about a tenth of its rows.
        let schema = Arc::new(Schema::new(vec![Field::new("id", DataType::Utf8, false)]));
        let mut bytes = Vec::new();
        let mut writer = arrow_ipc::writer::StreamWriter::try_new(&mut bytes, &schema).unwrap();
        for batch in 0..100 {
            let (rows, text) = if batch == 0 {
                (100, "x".repeat(200))
            } else {
                (3_000, "x".repeat(16))
            };
            let ids = StringArray::from_iter_values((0..rows).map(|_| &text));
            writer
                .write(&RecordBatch::try_new(Arc::clone(&schema), vec![Arc::new(ids)]).unwrap())
                .unwrap();
        }
        writer.finish().unwrap();
        drop(writer);
        let mut worker = Worker::new();
        let length = bytes.len() as u64;
        worker.begin("app", load(10_000_000), Some(length)).unwrap();
        worker.add_bytes("app", Box::new(bytes)).unwrap();
        let mut rooms = vec![0];
        while !worker.step("app").unwrap().ended {
            let loading = worker.loading("app").unwrap();
            if rooms.last() != Some(&loading.room) {
                assert!(loading.rows <= 297_100 / 8, "at {} rows", loading.rows);
                rooms.push(loading.room);
            }
        }
        assert!(rooms.len() <= 5, "{rooms:?}");
        assert!(rooms.last() >= Some(&297_100), "{rooms:?}");
    }

    #[test]
    fn a_panic_is_kept_with_its_place_for_the_page() {
        let _worker = Worker::new();
        let line = line!() + 1;
        let caught = std::panic::catch_unwind(|| panic!("a fault in the engine"));
        assert!(caught.is_err());
        let said = take_panic().unwrap();
        assert_eq!(
            said,
            format!("panicked at {}:{line}:50: a fault in the engine", file!())
        );
        assert_eq!(take_panic(), None, "taken once");
    }

    #[test]
    fn bytes_after_the_stream_ended_are_refused() {
        let mut worker = Worker::new();
        worker.begin("app", load(100), None).unwrap();
        worker.add_bytes("app", Box::new(stream(10, None))).unwrap();
        worker.end_bytes("app").unwrap();
        assert_eq!(
            worker.add_bytes("app", Box::new(stream(10, None))),
            Err("app's stream has ended; it takes no more bytes".to_owned())
        );
        // The load goes on as it was.
        while !worker.step("app").unwrap().ended {}
        assert_eq!(worker.finish("app"), Ok(10));
    }

    #[test]
    fn a_dictionary_column_of_nulls_loads_and_reloads() {
        let mut worker = Worker::new();
        assert_eq!(worker.load("app", null_comments(4), &load(100)), Ok(4));
        assert_eq!(open(&mut worker, 1, "app").0.rows, 4);
        assert_eq!(worker.load("app", null_comments(2), &load(100)), Ok(2));
        assert_eq!(
            csv(&mut worker, r#"{"version":1,"dataset":"app"}"#, None).unwrap(),
            "\u{feff}ID,Comment\n0,\n1,\n"
        );
    }

    #[test]
    fn a_whole_stream_is_counted_before_it_is_read_and_one_arriving_as_it_comes() {
        let mut worker = Worker::new();
        worker.begin("whole", load(5_000), None).unwrap();
        worker
            .add_bytes("whole", Box::new(stream(3_000, None)))
            .unwrap();
        worker.end_bytes("whole").unwrap();
        let first = worker.step("whole").unwrap();
        assert_eq!(
            (first.rows, first.expected_rows, first.estimated),
            (1_000, Some(3_000), false)
        );
        // A stream arriving is refused at the batch that takes it past the limit,
        // before that batch is read, and its table leaves the catalog.
        let bytes = stream(3_000, None);
        worker.begin("arriving", load(2_500), None).unwrap();
        let (first, rest) = bytes.split_at(bytes.len() - 108);
        worker
            .add_bytes("arriving", Box::new(first.to_vec()))
            .unwrap();
        assert_eq!(step_all(&mut worker, "arriving").len(), 2);
        assert!(worker.catalog.get("arriving").is_some());
        worker
            .add_bytes("arriving", Box::new(rest.to_vec()))
            .unwrap();
        assert_eq!(
            worker.step("arriving").unwrap_err(),
            "arriving has more than the 2500 rows a table in the browser holds; have its API filter or aggregate the data to fit"
        );
        assert!(worker.catalog.get("arriving").is_none());
        assert!(worker.step("arriving").is_err());
        // The same stream whole is refused by its count, before any of it is read.
        worker.begin("counted", load(2_500), None).unwrap();
        worker.add_bytes("counted", Box::new(bytes)).unwrap();
        worker.end_bytes("counted").unwrap();
        assert!(
            worker
                .step("counted")
                .unwrap_err()
                .starts_with("counted has 3000 rows")
        );
        assert!(worker.catalog.get("counted").is_none());
    }

    #[test]
    fn a_first_load_refused_part_way_leaves_no_table_behind() {
        let mut worker = Worker::new();
        let keyed = Load {
            primary_key: Some("id".into()),
            ..load(20_000)
        };
        // Ids 0 to 1,999, then 0 to 999 again.
        let mut bytes = stream(2_000, None);
        bytes.truncate(bytes.len() - 8);
        let again = stream(1_000, None);
        worker.begin("app", keyed.clone(), None).unwrap();
        worker.add_bytes("app", Box::new(bytes)).unwrap();
        assert_eq!(step_all(&mut worker, "app").len(), 2);
        // The second batch is read, and waits for the next publish.
        assert_eq!(open(&mut worker, 1, "app").0.rows, 1_000);
        // The second stream's schema message is not a batch: skip it.
        let schema_end = again.len() - stream_rows_body(&again);
        worker
            .add_bytes("app", Box::new(again[schema_end..].to_vec()))
            .unwrap();
        let error = worker.step("app").unwrap_err();
        assert!(
            error.starts_with("app: column id has 1000 duplicate primary keys"),
            "{error}"
        );
        assert!(worker.catalog.get("app").is_none());
        // A page that gives up a load leaves no table either, and loads again.
        worker.begin("app", keyed.clone(), None).unwrap();
        worker
            .add_bytes("app", Box::new(stream(2_000, None)))
            .unwrap();
        assert!(!step_all(&mut worker, "app").is_empty());
        worker.abandon("app");
        assert!(worker.catalog.get("app").is_none());
        assert_eq!(worker.load("app", stream(500, None), &keyed), Ok(500));
    }

    #[test]
    fn a_first_load_given_up_part_way_tells_its_open_views() {
        let mut worker = Worker::new();
        let mut bytes = stream(2_000, None);
        bytes.truncate(bytes.len() - 8);
        worker.begin("app", load(20_000), None).unwrap();
        worker.add_bytes("app", Box::new(bytes)).unwrap();
        assert_eq!(step_all(&mut worker, "app").len(), 2);
        let (status, _) = open(&mut worker, 1, "app");
        assert!(status.refresh_error.is_empty());
        worker.abandon("app");
        assert!(worker.catalog.get("app").is_none());
        let errors: Vec<String> = worker
            .session
            .refresh()
            .into_iter()
            .filter_map(|m| match m.body {
                Some(Body::TableStatus(s)) => Some(s.refresh_error),
                _ => None,
            })
            .collect();
        assert_eq!(
            errors,
            ["app's load was given up before its stream ended".to_owned()]
        );
    }

    #[test]
    fn room_for_a_load_is_never_more_than_its_row_limit() {
        // An estimate or a count past every limit, with and without the margin.
        for estimated in [true, false] {
            assert_eq!(room_for(10, (Some(u64::MAX), estimated), 0, 1_000), 1_000);
        }
        // Rows outgrowing their room grow it by half, up to the limit.
        assert_eq!(room_for(900, (None, false), 800, 1_000), 1_000);
        assert_eq!(room_for(900, (None, false), 400, 1_000), 900);
        assert_eq!(room_for(10, (None, false), 0, 1_000), 10);
        // Or by an eighth, where an estimate fell a little short.
        assert_eq!(room_for(805, (Some(805), true), 800, 1_000), 900);
    }

    #[test]
    fn a_page_that_expects_more_bytes_than_memory_holds_estimates_no_more_than_the_limit() {
        let mut worker = Worker::new();
        let bytes = stream(10, None);
        worker.begin("app", load(1_000), Some(u64::MAX)).unwrap();
        // Not whole: the rows are estimated from the bytes, not counted.
        worker.add_bytes("app", Box::new(bytes)).unwrap();
        let progress = worker.step("app").unwrap();
        assert_eq!(
            (progress.expected_rows, progress.estimated),
            (Some(1_000), true)
        );
    }

    /// The bytes of a stream after its schema message.
    fn stream_rows_body(bytes: &[u8]) -> usize {
        let schema_only = stream(0, None);
        // The schema message, without the end-of-stream marker.
        bytes.len() - (schema_only.len() - 8)
    }

    #[test]
    fn a_reload_shows_nothing_until_it_has_all_arrived_and_been_checked() {
        let mut worker = Worker::new();
        let keyed = Load {
            primary_key: Some("id".into()),
            ..load(20_000)
        };
        worker.load("app", stream(50, None), &keyed).unwrap();
        assert_eq!(open(&mut worker, 1, "app").0.rows, 50);
        let bytes = stream(3_000, None);
        worker
            .begin("app", keyed.clone(), Some(bytes.len() as u64))
            .unwrap();
        worker.add_bytes("app", Box::new(bytes)).unwrap();
        let read = step_all(&mut worker, "app");
        assert_eq!(read.len(), 3);
        assert!(read.iter().all(|p| !p.shown && !p.published), "{read:?}");
        // The views still show the table as it was, and it exports.
        assert!(refreshed_rows(&mut worker).is_empty());
        let layout = r#"{"version":1,"dataset":"app"}"#;
        assert!(csv(&mut worker, layout, None).is_ok());
        worker.end_bytes("app").unwrap();
        assert!(worker.step("app").unwrap().ended);
        assert_eq!(worker.finish("app"), Ok(3_000));
        assert_eq!(refreshed_rows(&mut worker), vec![3_000]);
        // A reload whose last batch repeats a key is refused whole, and the views
        // keep the table as it was.
        let mut repeated = stream(2_000, None);
        repeated.truncate(repeated.len() - 8);
        let again = stream(1_000, None);
        repeated.extend_from_slice(&again[again.len() - stream_rows_body(&again)..]);
        assert!(
            worker
                .load("app", repeated, &keyed)
                .unwrap_err()
                .contains("duplicate primary keys")
        );
        assert!(refreshed_rows(&mut worker).is_empty());
        assert_eq!(open(&mut worker, 2, "app").0.rows, 3_000);
    }

    /// A worker with 60,000 rows of trades, whose export takes a few steps.
    fn trades() -> Worker {
        let mut worker = Worker::new();
        worker
            .load("trades", stream(60_000, None), &load(100_000))
            .unwrap();
        worker
    }

    #[test]
    fn the_page_scrolls_and_sorts_between_an_exports_steps() {
        let flat = r#"{"version":1,"dataset":"trades"}"#;
        let pivot = r#"{"version":1,"dataset":"trades","group_by":["id"],"measures":[{"aggregate":"sum","column":"price"}]}"#;
        for layout in [flat, pivot] {
            let whole = csv(&mut trades(), layout, None).unwrap();
            let mut worker = trades();
            send(
                &mut worker,
                1,
                client_message::Body::OpenView(OpenView {
                    view_id: 1,
                    dataset: "trades".into(),
                    parameters: HashMap::new(),
                    layout_json: layout.into(),
                }),
            );
            let scroll = |worker: &mut Worker, first_row| {
                send(
                    worker,
                    2,
                    client_message::Body::SetViewport(SetViewport {
                        view_id: 1,
                        first_row,
                        row_count: 50,
                        first_column: 0,
                        column_count: 5,
                    }),
                )
            };
            let before = scroll(&mut worker, 40);
            worker.start_csv(1, layout, None).unwrap();
            // Another export runs beside it.
            worker.start_csv(2, layout, None).unwrap();
            let mut file = worker.next_csv(1).unwrap().unwrap();
            assert!(file.len() < whole.len(), "{layout}: one step wrote it all");
            assert_eq!(scroll(&mut worker, 40), before, "{layout}");
            // The view no longer shows what the export writes.
            let sorted = layout.replace(
                "\"version\":1",
                r#""version":1,"sort":[{"column":"price","descending":true}],"group_sort":{"by":"key","descending":true}"#,
            );
            send(
                &mut worker,
                3,
                client_message::Body::UpdateView(UpdateView {
                    view_id: 1,
                    layout_json: sorted,
                    ..UpdateView::default()
                }),
            );
            assert_ne!(scroll(&mut worker, 40), before, "{layout}");
            file += &rest_of_csv(&mut worker, 1).unwrap();
            assert!(file == whole, "{layout}");
            assert!(rest_of_csv(&mut worker, 2).unwrap() == whole, "{layout}");
        }
    }

    #[test]
    fn an_export_never_mixes_two_loads() {
        let layout = r#"{"version":1,"dataset":"trades"}"#;
        let mut worker = trades();
        worker.start_csv(1, layout, None).unwrap();
        worker.next_csv(1).unwrap().unwrap();
        worker
            .load("trades", stream(60_000, None), &load(100_000))
            .unwrap();
        assert_eq!(
            worker.next_csv(1).unwrap_err(),
            "the table reloaded while exporting; try again"
        );
        // It is over, and the next one reads the new load.
        assert_eq!(worker.next_csv(1), Ok(None));
        let whole = csv(&mut worker, layout, None).unwrap();
        // A table unloaded while it is exported is written to its end.
        worker.start_csv(1, layout, None).unwrap();
        let first = worker.next_csv(1).unwrap().unwrap();
        worker.unload("trades");
        assert!(first + &rest_of_csv(&mut worker, 1).unwrap() == whole);
    }

    /// The whole of an export's file.
    fn csv(worker: &mut Worker, layout: &str, load_version: Option<u64>) -> Result<String, String> {
        worker.start_csv(1, layout, load_version)?;
        rest_of_csv(worker, 1)
    }

    /// What is left of export `id`'s file.
    fn rest_of_csv(worker: &mut Worker, id: u32) -> Result<String, String> {
        let mut file = String::new();
        while let Some(rows) = worker.next_csv(id)? {
            file += &rows;
        }
        Ok(file)
    }

    #[test]
    fn exports_read_the_loaded_table() {
        let mut worker = Worker::new();
        worker
            .load("app", stream(3_000, None), &load(10_000))
            .unwrap();
        let layout = r#"{"version":1,"dataset":"app"}"#;
        let whole = csv(&mut worker, layout, None).unwrap();
        assert!(whole.starts_with("\u{feff}ID,Ticker,Price\n"));
        assert_eq!(whole.lines().count(), 3_001);
        let shown = read_table(&worker.catalog.get("app").unwrap())
            .unwrap()
            .table
            .load_version();
        assert_eq!(shown, 2);
        let stale = csv(&mut worker, layout, Some(shown - 1)).unwrap_err();
        assert!(
            stale.contains("reloaded since the view was drawn"),
            "{stale}"
        );
        assert!(
            csv(&mut worker, r#"{"version":1,"dataset":"nope"}"#, None)
                .unwrap_err()
                .contains("unknown dataset nope")
        );
    }
}
