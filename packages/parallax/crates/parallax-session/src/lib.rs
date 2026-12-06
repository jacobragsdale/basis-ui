//! Runs the parallax protocol over the engine, independent of transport.
//!
//! A [`Session`] belongs to one connection: the browser worker that hosts the
//! WebAssembly engine, or a test. It turns client messages into server messages,
//! as the protocol names the engine's side. Tables come from a [`Catalog`] and are
//! shared between sessions.
//!
//! A table can reload at any moment, and a reload reuses freed row slots. Before a
//! view answers anything, it first applies the change sets it missed, under the same
//! read lock that the answer is computed under. A frame therefore always describes
//! the table as it is, and carries that load's version.
//!
//! The session never reads a clock. Times on tables are supplied by whoever loads
//! them, which keeps the code identical natively and in WebAssembly.

use std::collections::{BTreeMap, VecDeque};
use std::ops::Range;
use std::sync::{Arc, Mutex, PoisonError, RwLock, RwLockReadGuard, Weak};

use arrow_array::RecordBatch;
use arrow_schema::Schema;
use parallax_engine::chart::{ChartRequest, ChartView};
use parallax_engine::view::{meta, role};
use parallax_engine::{ChangeSet, LoadError, LoadReport, Staging, Table, TableOptions, View};
use parallax_protocol::PROTOCOL_VERSION;
use parallax_protocol::ipc::{encode_batch, encode_schema};
use parallax_protocol::layout::{
    AggregateName, FilterOpName, Layout, LayoutExpanded, LayoutFilter, LayoutMeasure,
    ResolvedLayout, ShowAsName,
};
use parallax_protocol::v1::{
    ClientMessage, ColumnCount, DatasetInfo, DistinctValues, DistinctValuesResult,
    Error as ErrorMessage, Frame, GridWindow, ServerMessage, TableStatus, ViewOpened, Welcome,
    client_message, server_message,
};
use prost::Message;

mod chart;
mod load;
#[cfg(feature = "testing")]
pub mod testing;

pub use load::{LOAD_METADATA, LoadStatus};

/// The most change sets one view keeps while it is behind; one more and it is
/// rebuilt instead. A change set applies only against the table it made, so a
/// view applies one and rebuilds after more (see [`OpenView::catch_up`]).
const HISTORY: usize = 1;

/// The change sets one open view has yet to apply. The table adds each load's to
/// every open view's, and the view takes them when it catches up, so a change set
/// lives only while some view still needs it. A view behind by more change sets
/// than [`HISTORY`], or by more old rows than the table has slots, keeps none and
/// is rebuilt instead.
#[derive(Debug, Default)]
struct Missed {
    changes: VecDeque<Arc<ChangeSet>>,
    /// The old rows the changes hold.
    rows: usize,
    /// Whether changes were dropped since the view last caught up.
    dropped: bool,
}

impl Missed {
    fn push(&mut self, change: &Arc<ChangeSet>, slots: usize) {
        if self.dropped {
            return;
        }
        self.rows += change.removed.len();
        self.changes.push_back(Arc::clone(change));
        if self.changes.len() > HISTORY || self.rows > slots {
            *self = Self {
                dropped: true,
                ..Self::default()
            };
        }
    }

    fn take(&mut self) -> VecDeque<Arc<ChangeSet>> {
        std::mem::take(self).changes
    }
}

/// An open view's [`Missed`], which the table reaches while the view is open.
type Inbox = Arc<Mutex<Missed>>;

/// A table and what the views need to know about its loads.
#[derive(Debug)]
pub struct TableState {
    /// The table.
    pub table: Table,
    /// The open views' inboxes. A view registers under the read lock, so the list
    /// has a lock of its own; a closed view's entry is dropped at the next load.
    views: Mutex<Vec<Weak<Mutex<Missed>>>>,
    loaded_at_micros: i64,
    source_as_of_micros: i64,
    nans_to_null: Vec<(String, usize)>,
    refresh_error: Option<(String, i64)>,
}

/// A table shared between sessions.
pub type SharedTable = Arc<RwLock<TableState>>;

impl TableState {
    /// When the source was read for the current load, in microseconds since the
    /// Unix epoch.
    #[must_use]
    pub fn source_as_of_micros(&self) -> i64 {
        self.source_as_of_micros
    }

    /// Wraps a table that already holds its first load.
    #[must_use]
    pub fn new(table: Table, loaded_at_micros: i64, source_as_of_micros: i64) -> Self {
        Self {
            table,
            views: Mutex::new(Vec::new()),
            loaded_at_micros,
            source_as_of_micros,
            nans_to_null: Vec::new(),
            refresh_error: None,
        }
    }

    /// Creates a table from a first load. The schema comes from the source, so an
    /// empty result still opens as an empty table.
    ///
    /// # Errors
    ///
    /// Returns the load error if the table refuses the rows.
    pub fn from_batches(
        schema: &Schema,
        batches: &[RecordBatch],
        options: TableOptions,
        now_micros: i64,
        source_as_of_micros: i64,
    ) -> Result<Self, LoadError> {
        let table = Table::new(schema, options)?;
        let staging = table.staging(batches.iter().map(RecordBatch::num_rows).sum());
        let staging = batches.iter().try_fold(staging, |mut staging, batch| {
            staging.push(batch).map(|()| staging)
        })?;
        Self::from_staging(table, staging, now_micros, source_as_of_micros)
    }

    /// Creates a table from a first load staged a batch at a time; `table` is the
    /// empty table that started `staging`.
    ///
    /// # Errors
    ///
    /// Returns the load error if the table refuses the rows.
    pub fn from_staging(
        mut table: Table,
        staging: Staging,
        now_micros: i64,
        source_as_of_micros: i64,
    ) -> Result<Self, LoadError> {
        let (report, _) = table.load_staged(staging)?;
        let mut state = Self::new(table, now_micros, source_as_of_micros);
        state.nans_to_null = report.nans_to_null;
        Ok(state)
    }

    /// Replaces the table's contents. A refused load keeps the previous contents and
    /// records the error, so views keep showing the last good data.
    ///
    /// # Errors
    ///
    /// Returns the load error after recording it.
    pub fn reload(
        &mut self,
        batches: &[RecordBatch],
        now_micros: i64,
        source_as_of_micros: i64,
    ) -> Result<LoadReport, LoadError> {
        let staging = self
            .table
            .staging(batches.iter().map(RecordBatch::num_rows).sum());
        let staged = batches.iter().try_fold(staging, |mut staging, batch| {
            staging.push(batch).map(|()| staging)
        });
        match staged {
            Ok(staging) => self.reload_staged(staging, now_micros, source_as_of_micros),
            Err(error) => {
                self.refused(&error, now_micros);
                Err(error)
            }
        }
    }

    /// Replaces the table's contents with a load staged a batch at a time, as
    /// [`TableState::reload`] does. The load is checked whole before the table
    /// changes.
    ///
    /// # Errors
    ///
    /// Returns the load error after recording it.
    pub fn reload_staged(
        &mut self,
        staging: Staging,
        now_micros: i64,
        source_as_of_micros: i64,
    ) -> Result<LoadReport, LoadError> {
        match self.table.load_staged(staging) {
            Ok((report, change)) => {
                self.hand_out(change);
                self.loaded_at_micros = now_micros;
                self.source_as_of_micros = source_as_of_micros;
                self.nans_to_null.clone_from(&report.nans_to_null);
                self.refresh_error = None;
                Ok(report)
            }
            Err(error) => {
                self.refused(&error, now_micros);
                Err(error)
            }
        }
    }

    /// Adds a record batch to a first load that the table's views see as it
    /// arrives, as [`Table::extend`] does: its rows reach the views at the next
    /// [`TableState::publish`]. The state starts empty, from [`TableState::new`]
    /// with a table that holds no load.
    ///
    /// # Errors
    ///
    /// Returns the load error; the table is then dropped.
    pub fn extend(&mut self, batch: &RecordBatch) -> Result<(), LoadError> {
        self.table.extend(batch)
    }

    /// Hands the rows extended since the last publish to the table's views, as
    /// one load each catches up with at its next refresh. Returns `false` if there
    /// were none.
    pub fn publish(&mut self) -> bool {
        let Some(change) = self.table.publish() else {
            return false;
        };
        self.hand_out(change);
        self.nans_to_null = self.table.grown_nans();
        true
    }

    /// Ends a first load that grew the table, publishing its last rows.
    pub fn finish_growth(&mut self) {
        self.publish();
        self.table.finish_growth();
    }

    /// Hands a load's change set to every open view, dropping closed views.
    fn hand_out(&mut self, change: ChangeSet) {
        let change = Arc::new(change);
        let slots = self.table.num_slots();
        self.views
            .get_mut()
            .unwrap_or_else(PoisonError::into_inner)
            .retain(|view| {
                view.upgrade().is_some_and(|inbox| {
                    lock(&inbox).push(&change, slots);
                    true
                })
            });
    }

    /// Records a refused reload, which the table's views show beside the last
    /// good data, until a load succeeds.
    pub fn refused(&mut self, error: &LoadError, now_micros: i64) {
        self.failed(error.to_string(), now_micros);
    }

    /// Records a load that failed for `reason`, such as a first load given up
    /// part way, whose views show the rows it published beside the reason.
    pub fn failed(&mut self, reason: String, now_micros: i64) {
        self.refresh_error = Some((reason, now_micros));
    }

    /// How many old row images the table holds for views that have not yet caught
    /// up with its loads.
    #[must_use]
    pub fn held_rows(&self) -> usize {
        let mut held = BTreeMap::new();
        for inbox in lock(&self.views).iter().filter_map(Weak::upgrade) {
            for change in &lock(&inbox).changes {
                held.insert(change.load_version, change.removed.len());
            }
        }
        held.values().sum()
    }

    /// Registers an open view, which from now on is handed every load's change set
    /// until it is dropped.
    fn watch(&self) -> Inbox {
        let inbox = Inbox::default();
        lock(&self.views).push(Arc::downgrade(&inbox));
        inbox
    }

    fn status(&self, view_id: u32) -> TableStatus {
        TableStatus {
            view_id,
            load_version: self.table.load_version(),
            rows: self.table.num_rows() as u64,
            loaded_at_micros: self.loaded_at_micros,
            refresh_error: self
                .refresh_error
                .as_ref()
                .map(|(m, _)| m.clone())
                .unwrap_or_default(),
            refresh_failed_at_micros: self.refresh_error.as_ref().map_or(0, |(_, t)| *t),
            nans_to_null: self
                .nans_to_null
                .iter()
                .map(|(column, count)| ColumnCount {
                    column: column.clone(),
                    count: *count as u64,
                })
                .collect(),
        }
    }
}

/// Locks a list of inboxes or one inbox. Neither is left half-changed by a panic,
/// so a poisoned lock is taken as it is.
fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Reads a shared table. A lock poisoned by a panic during a reload means the table
/// may be half-updated, so it is refused rather than shown.
///
/// # Errors
///
/// Returns a message if the lock is poisoned.
pub fn read_table(table: &SharedTable) -> Result<RwLockReadGuard<'_, TableState>, String> {
    table
        .read()
        .map_err(|_| "the table is unavailable after an internal error".to_owned())
}

/// Where sessions find tables.
pub trait Catalog: Send + Sync {
    /// The datasets a client may open.
    fn datasets(&self) -> Vec<DatasetInfo>;

    /// Returns the table for a dataset and its parameters.
    ///
    /// # Errors
    ///
    /// Returns a message for unknown datasets or parameters.
    fn open(
        &self,
        dataset: &str,
        parameters: &BTreeMap<String, String>,
    ) -> Result<SharedTable, String>;
}

/// A table's key in a [`MemoryCatalog`]: the dataset and its parameters.
type MemoryKey = (String, BTreeMap<String, String>);

/// A catalog of tables held in memory, keyed by dataset name and parameters. The
/// WebAssembly worker and the tests use it.
#[derive(Default)]
pub struct MemoryCatalog {
    tables: RwLock<BTreeMap<MemoryKey, SharedTable>>,
}

impl MemoryCatalog {
    /// Returns an empty catalog.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Adds or replaces a dataset without parameters.
    pub fn insert(&self, name: &str, table: SharedTable) {
        self.insert_with_parameters(name, BTreeMap::new(), table);
    }

    /// Adds or replaces a dataset's table for one set of parameters.
    pub fn insert_with_parameters(
        &self,
        name: &str,
        parameters: BTreeMap<String, String>,
        table: SharedTable,
    ) {
        self.tables
            .write()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .insert((name.to_owned(), parameters), table);
    }

    /// Removes a dataset without parameters, such as one whose first load
    /// failed part of the way through; views already open on it keep it until
    /// they close.
    pub fn remove(&self, name: &str) -> Option<SharedTable> {
        self.tables
            .write()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .remove(&(name.to_owned(), BTreeMap::new()))
    }

    /// About how many bytes of the heap the catalog's tables hold, as
    /// [`Table::heap_bytes`] counts them.
    #[must_use]
    pub fn held_bytes(&self) -> usize {
        self.tables
            .read()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .values()
            .filter_map(|table| read_table(table).ok().map(|t| t.table.heap_bytes()))
            .sum()
    }

    /// Returns a dataset's table without parameters.
    #[must_use]
    pub fn get(&self, name: &str) -> Option<SharedTable> {
        self.get_with_parameters(name, &BTreeMap::new())
    }

    /// Returns a dataset's table for one set of parameters.
    #[must_use]
    pub fn get_with_parameters(
        &self,
        name: &str,
        parameters: &BTreeMap<String, String>,
    ) -> Option<SharedTable> {
        self.tables
            .read()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .get(&(name.to_owned(), parameters.clone()))
            .cloned()
    }
}

impl Catalog for MemoryCatalog {
    fn datasets(&self) -> Vec<DatasetInfo> {
        let tables = self
            .tables
            .read()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let mut datasets: BTreeMap<&str, std::collections::BTreeSet<&str>> = BTreeMap::new();
        for (name, parameters) in tables.keys() {
            datasets
                .entry(name)
                .or_default()
                .extend(parameters.keys().map(String::as_str));
        }
        datasets
            .into_iter()
            .map(|(name, parameters)| DatasetInfo {
                name: name.to_owned(),
                parameters: parameters.into_iter().map(str::to_owned).collect(),
            })
            .collect()
    }

    fn open(
        &self,
        dataset: &str,
        parameters: &BTreeMap<String, String>,
    ) -> Result<SharedTable, String> {
        self.get_with_parameters(dataset, parameters)
            .ok_or_else(|| {
                let known = self
                    .tables
                    .read()
                    .unwrap_or_else(std::sync::PoisonError::into_inner)
                    .keys()
                    .any(|(name, _)| name == dataset);
                if known {
                    format!("{dataset} is not loaded for these parameters")
                } else {
                    format!("unknown dataset {dataset}")
                }
            })
    }
}

#[derive(Clone, Copy, Debug, Default)]
struct Viewport {
    first_row: u64,
    row_count: u64,
    first_column: u32,
    column_count: u32,
}

impl From<GridWindow> for Viewport {
    fn from(window: GridWindow) -> Self {
        Self {
            first_row: window.first_row,
            row_count: window.row_count,
            first_column: window.first_column,
            column_count: window.column_count,
        }
    }
}

/// The window a frame answers.
#[derive(Clone, Copy, Debug)]
enum Asked {
    /// The view's viewport. One that begins at or past the view's last row starts
    /// again at row 0, so that a grid whose rows shrank below where it was scrolled
    /// is answered with rows to draw, not an empty window.
    Viewport,
    /// One window of at most this many cells, which leaves the viewport alone.
    Once(Viewport, u64),
}

/// Converts a client's start and count to an index range, saturating instead of
/// overflowing and clamping to the platform's index size.
fn index_range(start: u64, count: u64) -> Range<usize> {
    let end = start.saturating_add(count);
    let clamp = |v: u64| usize::try_from(v).unwrap_or(usize::MAX);
    clamp(start)..clamp(end)
}

struct OpenView {
    table: SharedTable,
    /// The dataset and parameters the view was opened with; layouts sent later
    /// may not name others.
    dataset: String,
    parameters: BTreeMap<String, String>,
    layout: Layout,
    view: Computed,
    /// The change sets the view has yet to apply.
    missed: Inbox,
    config_version: u64,
    viewport: Option<Viewport>,
    status_version: u64,
    status_error: Option<String>,
    /// The load version a rebuild last failed at, so the error is reported once.
    broken_at: Option<u64>,
    /// What the last frame that carried totals and domains was of, and whether
    /// it had each: a frame of the same says so rather than sending them again.
    sent_parts: Option<SentParts>,
}

/// The totals and domains a view's last frame carried: those of its load,
/// configuration version and the columns asked for.
#[derive(Clone, Debug, PartialEq, Eq)]
struct SentParts {
    load_version: u64,
    config_version: u64,
    columns: Range<usize>,
    totals: bool,
    domains: bool,
}

/// Why a chart refuses a viewport, or a window sent with an update.
const CHART_HAS_NO_VIEWPORT: &str = "this view is a chart; ask for its chart window instead";

/// The most cells one [`FetchWindow`](parallax_protocol::v1::FetchWindow), or a
/// view's viewport, may ask for.
pub const MAX_FETCH_CELLS: u64 = 1_000_000;

/// The most values a column's distinct-values list holds, whatever it asks
/// for; it says the list was cut short past them.
pub const MAX_DISTINCT_VALUES: usize = 100_000;

/// The widest and tallest plot a [`SetChartWindow`](parallax_protocol::v1::SetChartWindow)
/// may ask for, which bounds a reduction's size.
pub const MAX_CHART_PIXELS: u32 = 16_384;

/// Refuses a layout that names a dataset or parameters other than the view's.
fn same_source(
    layout: &Layout,
    dataset: &str,
    parameters: &BTreeMap<String, String>,
) -> Result<(), String> {
    if !layout.dataset.is_empty() && layout.dataset != dataset {
        return Err(format!(
            "the layout is for dataset {}, but the view reads {dataset}",
            layout.dataset
        ));
    }
    if !layout.parameters.is_empty() && &layout.parameters != parameters {
        return Err("the layout's parameters differ from the view's".to_owned());
    }
    Ok(())
}

/// What a view computes: a grid or pivot, which bar charts and heatmaps draw
/// too, or a chart the engine reduces.
enum Computed {
    Grid(Box<View>),
    Chart(Box<chart::ChartState>),
}

impl Computed {
    fn load_version(&self) -> u64 {
        match self {
            Self::Grid(view) => view.load_version(),
            Self::Chart(chart) => chart.view.load_version(),
        }
    }

    /// The grid, for messages only grids answer.
    fn grid(&mut self) -> Result<&mut View, String> {
        match self {
            Self::Grid(view) => Ok(view),
            Self::Chart(_) => Err(CHART_HAS_NO_VIEWPORT.to_owned()),
        }
    }
}

/// Builds a view from a resolved layout: its chart if the engine reduces it,
/// otherwise its grid with the expanded groups applied.
fn build_view(
    table: &Table,
    layout: &Layout,
    resolved: ResolvedLayout,
) -> Result<Computed, String> {
    if let (Some(config), Some(chart)) = (resolved.chart, &layout.chart) {
        let view = ChartView::new(table, config).map_err(|e| e.to_string())?;
        return Ok(Computed::Chart(Box::new(chart::ChartState {
            view,
            layout: chart.clone(),
            formats: resolved.config.formats,
            titles: resolved.config.titles,
            anchors: resolved.anchors,
            window: None,
        })));
    }
    let mut view = View::new(table, resolved.config).map_err(|e| e.to_string())?;
    for (path, expanded) in resolved.expanded {
        view.set_expanded(path, expanded);
    }
    Ok(Computed::Grid(Box::new(view)))
}

impl OpenView {
    /// Applies the change set the view missed, or rebuilds it if it missed more
    /// than one, or was handed too many to keep. Returns `true` if the view
    /// changed.
    ///
    /// A change set applies against the table it made: [`View::apply`] adds its
    /// rows with their values now, so the second of two missed sets would add a
    /// row the first changed at its newest value, and again when the second is
    /// applied, a wrong sum in a pivot.
    fn catch_up(&mut self, state: &TableState) -> Result<bool, String> {
        // Taken under the table's read lock, so no load adds to them meanwhile.
        let missed = lock(&self.missed).take();
        let current = state.table.load_version();
        let behind = self.view.load_version();
        if behind >= current {
            return Ok(false);
        }
        // A chart keeps no diffs: it is built again from its layout, keeping the
        // window it was asked for.
        if let Computed::Chart(chart) = &self.view {
            let window = chart.window;
            let resolved = self
                .layout
                .resolve(&state.table)
                .map_err(|e| e.to_string())?;
            self.view = build_view(&state.table, &self.layout, resolved)?;
            if let Computed::Chart(chart) = &mut self.view {
                chart.window = window;
            }
            return Ok(true);
        }
        let missing: Vec<&Arc<ChangeSet>> =
            missed.iter().filter(|c| c.load_version > behind).collect();
        if let [change] = missing[..]
            && change.load_version == behind + 1
            && change.load_version == current
        {
            let view = self.view.grid()?;
            view.apply(&state.table, change);
            // A view that the load grew past its memory or its columns is built
            // again, which refuses it with the reason.
            if !view.over_limits() {
                return Ok(true);
            }
        }
        let resolved = self
            .layout
            .resolve(&state.table)
            .map_err(|e| e.to_string())?;
        self.view = build_view(&state.table, &self.layout, resolved)?;
        Ok(true)
    }
}

/// The protocol state of one connection.
pub struct Session {
    catalog: Arc<dyn Catalog>,
    views: BTreeMap<u32, OpenView>,
    /// Why each view the engine refused to open was refused, until it is
    /// closed: a later request for it is answered with the reason.
    refused: BTreeMap<u32, String>,
}

fn error(request_id: u64, view_id: u32, message: impl Into<String>) -> ServerMessage {
    ServerMessage {
        request_id,
        body: Some(server_message::Body::Error(ErrorMessage {
            view_id,
            message: message.into(),
        })),
    }
}

fn reply(request_id: u64, body: server_message::Body) -> ServerMessage {
    ServerMessage {
        request_id,
        body: Some(body),
    }
}

impl Session {
    /// Starts a session over `catalog`.
    #[must_use]
    pub fn new(catalog: Arc<dyn Catalog>) -> Self {
        Self {
            catalog,
            views: BTreeMap::new(),
            refused: BTreeMap::new(),
        }
    }

    /// About how many bytes of the heap the open views hold besides their
    /// tables, as [`View::heap_bytes`] and [`ChartView::heap_bytes`] count them:
    /// a pivot's tree and cells, a grid's rows that pass, a chart's rows in x
    /// order.
    #[must_use]
    pub fn views_heap_bytes(&self) -> usize {
        self.views
            .values()
            .map(|open| match &open.view {
                Computed::Grid(view) => view.heap_bytes(),
                Computed::Chart(chart) => chart.view.heap_bytes(),
            })
            .sum()
    }

    /// The grids and pivots open on `table`, for an export to read one that
    /// shows what it would build rather than build another. A view behind its
    /// table is among them; an export checks the load it shows.
    pub fn grids_on<'s>(
        &'s mut self,
        table: &SharedTable,
    ) -> impl Iterator<Item = &'s mut View> + use<'s> {
        let table = Arc::clone(table);
        self.views
            .values_mut()
            .filter(move |open| Arc::ptr_eq(&open.table, &table))
            .filter_map(|open| match &mut open.view {
                Computed::Grid(view) => Some(view.as_mut()),
                Computed::Chart(_) => None,
            })
    }

    /// The number of open views.
    #[must_use]
    pub fn open_views(&self) -> usize {
        self.views.len()
    }

    /// Decodes a protobuf client message, handles it and encodes the replies.
    #[must_use]
    pub fn handle_bytes(&mut self, bytes: &[u8]) -> Vec<Vec<u8>> {
        let replies = match ClientMessage::decode(bytes) {
            Ok(message) => self.handle(message),
            Err(e) => vec![error(0, 0, format!("undecodable message: {e}"))],
        };
        replies.iter().map(Message::encode_to_vec).collect()
    }

    /// Handles one client message.
    pub fn handle(&mut self, message: ClientMessage) -> Vec<ServerMessage> {
        let id = message.request_id;
        let Some(body) = message.body else {
            return vec![error(id, 0, "empty message")];
        };
        let view_id = match &body {
            client_message::Body::Hello(_) => 0,
            client_message::Body::OpenView(m) => m.view_id,
            client_message::Body::UpdateView(m) => m.view_id,
            client_message::Body::SetViewport(m) => m.view_id,
            client_message::Body::SetExpanded(m) => m.view_id,
            client_message::Body::CloseView(m) => m.view_id,
            client_message::Body::DrillThrough(m) => m.view_id,
            client_message::Body::DistinctValues(m) => m.view_id,
            client_message::Body::FetchWindow(m) => m.view_id,
            client_message::Body::SetChartWindow(m) => m.view_id,
            client_message::Body::MeasureChart(m) => m.view_id,
        };
        match self.dispatch(id, body) {
            Ok(messages) => messages,
            Err(message) => vec![error(id, view_id, message)],
        }
    }

    fn dispatch(
        &mut self,
        id: u64,
        body: client_message::Body,
    ) -> Result<Vec<ServerMessage>, String> {
        Ok(match body {
            client_message::Body::Hello(_) => vec![reply(
                id,
                server_message::Body::Welcome(Welcome {
                    protocol_version: PROTOCOL_VERSION,
                    datasets: self.catalog.datasets(),
                }),
            )],
            client_message::Body::OpenView(open) => {
                let view_id = open.view_id;
                let opened = self.open(id, open);
                match &opened {
                    Ok(_) => self.refused.remove(&view_id),
                    Err(reason) => self.refused.insert(view_id, reason.clone()),
                };
                opened?
            }
            client_message::Body::UpdateView(update) => {
                let open = self.view_mut(update.view_id)?;
                let layout = Layout::from_json(&update.layout_json).map_err(|e| e.to_string())?;
                same_source(&layout, &open.dataset, &open.parameters)?;
                let table = Arc::clone(&open.table);
                {
                    let state = read_table(&table)?;
                    // A view that cannot catch up, because its old layout no longer
                    // fits the table, is rebuilt from the new layout instead, so a
                    // corrected layout repairs it.
                    let current = open.catch_up(&state).is_ok();
                    let resolved = layout.resolve(&state.table).map_err(|e| e.to_string())?;
                    // Display-only changes, such as formats, widths or expanded
                    // groups, and a new order, filter by value, ranking or depth of
                    // a pivot's groups keep the computed view; anything else
                    // rebuilds it.
                    let grid = match &mut open.view {
                        Computed::Grid(view) if resolved.chart.is_none() => Some(view),
                        _ => None,
                    };
                    let kept = match grid {
                        Some(view) => {
                            current
                                && view
                                    .reformat(&state.table, &resolved.config)
                                    .map_err(|e| e.to_string())?
                        }
                        None => false,
                    };
                    if kept {
                        open.view.grid()?.reset_expanded(resolved.expanded);
                    } else if let (Computed::Chart(chart), Some(config), Some(new)) =
                        (&mut open.view, &resolved.chart, &layout.chart)
                        && current
                        && chart.view.config() == config
                    {
                        // Only how the chart is drawn changed, such as hidden series,
                        // scales, formats or drawings: the reduction stays.
                        chart.layout = new.clone();
                        chart.formats = resolved.config.formats;
                        chart.titles = resolved.config.titles;
                        chart.anchors = resolved.anchors;
                    } else {
                        // A chart rebuilds and keeps the window it was asked for.
                        let window = match &open.view {
                            Computed::Chart(chart) => chart.window,
                            Computed::Grid(_) => None,
                        };
                        open.view = build_view(&state.table, &layout, resolved)?;
                        if let Computed::Chart(chart) = &mut open.view {
                            chart.window = window;
                        }
                    }
                }
                open.layout = layout;
                open.config_version = update.config_version;
                open.broken_at = None;
                // A grid's update may carry the window to answer with, which saves
                // asking again. A chart has no viewport, and refuses a window as it
                // refuses a viewport, so an update with one is always answered.
                let refused = match (&open.view, update.viewport) {
                    (Computed::Chart(_), window) => {
                        open.viewport = None;
                        window.map(|_| error(id, update.view_id, CHART_HAS_NO_VIEWPORT))
                    }
                    (Computed::Grid(_), window) => {
                        if let Some(window) = window {
                            open.viewport = Some(window.into());
                        }
                        None
                    }
                };
                self.frame(id, update.view_id, false)
                    .into_iter()
                    .chain(self.chart_frame(id, update.view_id, false))
                    .chain(refused)
                    .collect()
            }
            client_message::Body::SetViewport(v) => {
                let viewport = Viewport {
                    first_row: v.first_row,
                    row_count: v.row_count,
                    first_column: v.first_column,
                    column_count: v.column_count,
                };
                let open = self.view_mut(v.view_id)?;
                open.view.grid()?;
                open.viewport = Some(viewport);
                self.frame(id, v.view_id, false).into_iter().collect()
            }
            client_message::Body::FetchWindow(f) => {
                let viewport = Viewport {
                    first_row: f.first_row,
                    row_count: f.row_count,
                    first_column: f.first_column,
                    column_count: f.column_count,
                };
                self.window_frame(id, f.view_id, Asked::Once(viewport, MAX_FETCH_CELLS), false)
                    .into_iter()
                    .collect()
            }
            client_message::Body::SetExpanded(e) => {
                let path: Vec<serde_json::Value> =
                    serde_json::from_str(&e.path_json).map_err(|err| err.to_string())?;
                let open = self.view_mut(e.view_id)?;
                let table = Arc::clone(&open.table);
                let state = read_table(&table)?;
                open.catch_up(&state)?;
                let probe = Layout {
                    group_by: open.layout.group_by.clone(),
                    expanded: vec![LayoutExpanded {
                        path: path.clone(),
                        expanded: e.expanded,
                    }],
                    ..Layout::default()
                };
                let resolved = probe.resolve(&state.table).map_err(|err| err.to_string())?;
                drop(state);
                let view = open.view.grid()?;
                for (scalars, flag) in resolved.expanded {
                    view.set_expanded(scalars, flag);
                }
                open.layout.expanded.retain(|x| x.path != path);
                open.layout.expanded.push(LayoutExpanded {
                    path,
                    expanded: e.expanded,
                });
                self.frame(id, e.view_id, false).into_iter().collect()
            }
            client_message::Body::CloseView(c) => {
                self.views.remove(&c.view_id);
                self.refused.remove(&c.view_id);
                Vec::new()
            }
            client_message::Body::DrillThrough(d) => {
                let open = self.view_mut(d.view_id)?;
                let table = Arc::clone(&open.table);
                let layout = {
                    let state = read_table(&table)?;
                    open.catch_up(&state)?;
                    let config = open
                        .view
                        .grid()?
                        .drill_through(&state.table, usize::try_from(d.row).unwrap_or(usize::MAX))
                        .ok_or_else(|| "that row has no single group to drill into".to_owned())?;
                    Layout::from_flat_config(&config, &state.table)
                };
                let (dataset, parameters) = (open.dataset.clone(), open.parameters.clone());
                self.open_view(id, d.new_view_id, table, &dataset, parameters, layout)?
            }
            client_message::Body::SetChartWindow(w) => {
                let open = self.view_mut(w.view_id)?;
                let Computed::Chart(chart) = &mut open.view else {
                    return Err("this view is a grid; ask for its viewport instead".to_owned());
                };
                let range = |a: Option<f64>, b: Option<f64>| {
                    a.zip(b)
                        .filter(|(a, b)| a.is_finite() && b.is_finite() && b > a)
                };
                chart.window = Some(ChartRequest {
                    x: range(w.x_from, w.x_to),
                    y: range(w.y_from, w.y_to),
                    width: w.width.clamp(1, MAX_CHART_PIXELS),
                    height: w.height.clamp(1, MAX_CHART_PIXELS),
                });
                self.chart_frame(id, w.view_id, false).into_iter().collect()
            }
            client_message::Body::DistinctValues(request) => vec![reply(
                id,
                server_message::Body::DistinctValues(self.distinct_values(&request)?),
            )],
            client_message::Body::MeasureChart(request) => {
                let open = self.view_mut(request.view_id)?;
                let table = Arc::clone(&open.table);
                let state = read_table(&table)?;
                open.catch_up(&state)?;
                let Computed::Chart(chart) = &open.view else {
                    return Err("this view is a grid, which has nothing to measure".to_owned());
                };
                let mut measured = chart::measure(&state.table, chart, &request);
                measured.view_id = request.view_id;
                vec![reply(id, server_message::Body::ChartMeasure(measured))]
            }
        })
    }

    /// Opens the view `open` asks for.
    fn open(
        &mut self,
        id: u64,
        open: parallax_protocol::v1::OpenView,
    ) -> Result<Vec<ServerMessage>, String> {
        let parameters: BTreeMap<String, String> = open.parameters.into_iter().collect();
        let layout = Layout::from_json(&open.layout_json).map_err(|e| e.to_string())?;
        same_source(&layout, &open.dataset, &parameters)?;
        let table = self.catalog.open(&open.dataset, &parameters)?;
        self.open_view(id, open.view_id, table, &open.dataset, parameters, layout)
    }

    /// Why there is no view `view_id`: the reason it was refused, if it was.
    fn missing(&self, view_id: u32) -> String {
        self.refused
            .get(&view_id)
            .cloned()
            .unwrap_or_else(|| format!("no view {view_id}"))
    }

    fn view_mut(&mut self, view_id: u32) -> Result<&mut OpenView, String> {
        let missing = self.missing(view_id);
        self.views.get_mut(&view_id).ok_or(missing)
    }

    fn open_view(
        &mut self,
        request_id: u64,
        view_id: u32,
        table: SharedTable,
        dataset: &str,
        parameters: BTreeMap<String, String>,
        layout: Layout,
    ) -> Result<Vec<ServerMessage>, String> {
        let (view, schema, status, missed) = {
            let state = read_table(&table)?;
            let resolved = layout.resolve(&state.table).map_err(|e| e.to_string())?;
            let view = build_view(&state.table, &layout, resolved)?;
            let schema = encode_schema(state.table.schema()).map_err(|e| e.to_string())?;
            (view, schema, state.status(view_id), state.watch())
        };
        let layout_json = layout.to_json();
        let status_version = status.load_version;
        let status_error = (!status.refresh_error.is_empty()).then(|| status.refresh_error.clone());
        self.views.insert(
            view_id,
            OpenView {
                table,
                dataset: dataset.to_owned(),
                parameters,
                layout,
                view,
                missed,
                config_version: 0,
                viewport: None,
                status_version,
                status_error,
                broken_at: None,
                sent_parts: None,
            },
        );
        Ok(vec![reply(
            request_id,
            server_message::Body::ViewOpened(ViewOpened {
                view_id,
                table_schema: schema,
                status: Some(status),
                layout_json,
            }),
        )])
    }

    /// Builds the frame for a view's current viewport, if it has one.
    fn frame(&mut self, request_id: u64, view_id: u32, pushed: bool) -> Option<ServerMessage> {
        self.views.get(&view_id)?.viewport?;
        self.window_frame(request_id, view_id, Asked::Viewport, pushed)
    }

    /// Builds the chart frame for a chart's window, if it was asked for one. The
    /// chart first catches up with its table, under the lock it is reduced under.
    fn chart_frame(
        &mut self,
        request_id: u64,
        view_id: u32,
        pushed: bool,
    ) -> Option<ServerMessage> {
        let open = self.views.get_mut(&view_id)?;
        let table = Arc::clone(&open.table);
        let state = match read_table(&table) {
            Ok(state) => state,
            Err(message) => return Some(error(request_id, view_id, message)),
        };
        if let Err(message) = open.catch_up(&state) {
            return Some(error(request_id, view_id, message));
        }
        let Computed::Chart(chart_state) = &open.view else {
            return None;
        };
        chart_state.window?;
        let mut frame = match chart::chart_frame(&state.table, chart_state) {
            Ok(frame) => frame,
            Err(message) => return Some(error(request_id, view_id, message)),
        };
        frame.view_id = view_id;
        frame.config_version = open.config_version;
        frame.load_version = chart_state.view.load_version();
        frame.source_as_of_micros = state.source_as_of_micros;
        frame.pushed = pushed;
        Some(reply(request_id, server_message::Body::ChartFrame(frame)))
    }

    /// Builds the frame for the window `asked` names. The view first catches up
    /// with its table, under the same lock the window is read under.
    fn window_frame(
        &mut self,
        request_id: u64,
        view_id: u32,
        asked: Asked,
        pushed: bool,
    ) -> Option<ServerMessage> {
        let Some(open) = self.views.get_mut(&view_id) else {
            return Some(error(request_id, view_id, self.missing(view_id)));
        };
        let table = Arc::clone(&open.table);
        let state = match read_table(&table) {
            Ok(state) => state,
            Err(message) => return Some(error(request_id, view_id, message)),
        };
        if let Err(message) = open.catch_up(&state) {
            return Some(error(request_id, view_id, message));
        }
        let view = match open.view.grid() {
            Ok(view) => view,
            Err(message) => return Some(error(request_id, view_id, message)),
        };
        let viewport = match asked {
            Asked::Viewport => {
                let mut viewport = open.viewport?;
                let total_rows = view.num_rows(&state.table) as u64;
                if viewport.first_row > 0 && viewport.first_row >= total_rows {
                    viewport.first_row = 0;
                    open.viewport = Some(viewport);
                }
                viewport
            }
            Asked::Once(viewport, _) => viewport,
        };
        let rows = index_range(viewport.first_row, viewport.row_count);
        let columns = index_range(
            u64::from(viewport.first_column),
            u64::from(viewport.column_count),
        );
        // A viewport the view keeps is capped as a fetch is: either formats every
        // cell it covers on every change.
        let max = match asked {
            Asked::Once(_, max) => max,
            Asked::Viewport => MAX_FETCH_CELLS,
        };
        {
            let total_rows = view.num_rows(&state.table);
            let total_columns = view.num_columns(&state.table);
            let height = rows.end.min(total_rows).saturating_sub(rows.start) as u64;
            let width = columns.end.min(total_columns).saturating_sub(columns.start) as u64;
            if height.saturating_mul(width) > max {
                return Some(error(
                    request_id,
                    view_id,
                    format!(
                        "a window of {height} rows by {width} columns is more than the {max} cells one request may fetch"
                    ),
                ));
            }
        }
        let window = view.window(&state.table, rows, columns.clone());
        let batch = match encode_batch(&window.batch) {
            Ok(bytes) => bytes,
            Err(e) => return Some(error(request_id, view_id, e.to_string())),
        };
        // Totals and domains change only with the rows that pass, the layout and
        // the columns, so a frame of the same as the last that carried them,
        // such as a scroll down the rows, says so rather than sending them.
        let sent = open.sent_parts.as_ref().filter(|sent| {
            sent.load_version == window.load_version
                && sent.config_version == open.config_version
                && sent.columns == columns
        });
        let (totals, domains, same_totals, same_domains) = match sent {
            Some(sent) => (Vec::new(), Vec::new(), sent.totals, sent.domains),
            None => {
                let totals = match view
                    .totals_window(&state.table, columns.clone())
                    .map(|t| encode_batch(&t))
                    .transpose()
                {
                    Ok(bytes) => bytes.unwrap_or_default(),
                    Err(e) => return Some(error(request_id, view_id, e.to_string())),
                };
                let domains = match view
                    .domains_window(&state.table, columns.clone())
                    .map(|d| encode_batch(&d))
                    .transpose()
                {
                    Ok(bytes) => bytes.unwrap_or_default(),
                    Err(e) => return Some(error(request_id, view_id, e.to_string())),
                };
                open.sent_parts = Some(SentParts {
                    load_version: window.load_version,
                    config_version: open.config_version,
                    columns,
                    totals: !totals.is_empty(),
                    domains: !domains.is_empty(),
                });
                (totals, domains, false, false)
            }
        };
        Some(reply(
            request_id,
            server_message::Body::Frame(Frame {
                view_id,
                config_version: open.config_version,
                load_version: window.load_version,
                first_row: viewport.first_row,
                first_column: viewport.first_column,
                total_rows: window.total_rows as u64,
                total_columns: window.total_columns as u32,
                batch,
                source_as_of_micros: state.source_as_of_micros,
                pushed,
                totals,
                domains,
                same_totals,
                same_domains,
            }),
        ))
    }

    /// Brings every view up to date with its table and pushes frames for the views
    /// that changed, along with a status message when a load happened or failed.
    pub fn refresh(&mut self) -> Vec<ServerMessage> {
        let mut out = Vec::new();
        let ids: Vec<u32> = self.views.keys().copied().collect();
        for id in ids {
            let open = self.views.get_mut(&id).expect("listed view");
            let table = Arc::clone(&open.table);
            let state = match read_table(&table) {
                Ok(state) => state,
                Err(message) => {
                    out.push(error(0, id, message));
                    continue;
                }
            };
            let current = state.table.load_version();
            let changed = match open.catch_up(&state) {
                Ok(changed) => changed,
                Err(message) => {
                    // Report a failed rebuild once per load, not on every refresh.
                    if open.broken_at != Some(current) {
                        open.broken_at = Some(current);
                        out.push(error(0, id, message));
                    }
                    false
                }
            };
            let error_now = state.refresh_error.as_ref().map(|(m, _)| m.clone());
            if open.status_version != current || open.status_error != error_now {
                open.status_version = current;
                open.status_error = error_now;
                out.push(reply(
                    0,
                    server_message::Body::TableStatus(state.status(id)),
                ));
            }
            drop(state);
            if changed {
                let chart = matches!(
                    self.views.get(&id).map(|o| &o.view),
                    Some(Computed::Chart(_))
                );
                if chart {
                    out.extend(self.chart_frame(0, id, true));
                } else {
                    out.extend(self.frame(0, id, true));
                }
            }
        }
        out
    }

    fn distinct_values(
        &mut self,
        request: &DistinctValues,
    ) -> Result<DistinctValuesResult, String> {
        let open = self
            .views
            .get(&request.view_id)
            .ok_or_else(|| self.missing(request.view_id))?;
        let state = read_table(&open.table)?;
        // Other columns' filters apply, as in a spreadsheet's filter list, and so
        // does the view's search; the column's own filter does not, so its other
        // values stay choosable.
        let mut filters: Vec<LayoutFilter> = open
            .layout
            .filters
            .iter()
            .filter(|f| f.column != request.column || !f.columns.is_empty())
            .cloned()
            .collect();
        filters.extend(
            open.layout
                .search_filter(&state.table)
                .map_err(|e| e.to_string())?,
        );
        if !request.search.is_empty() {
            filters.push(LayoutFilter {
                column: request.column.clone(),
                columns: Vec::new(),
                op: FilterOpName::Contains,
                value: Some(serde_json::Value::String(request.search.clone())),
                values: Vec::new(),
            });
        }
        let layout = Layout {
            filters,
            group_by: vec![request.column.clone()],
            measures: vec![LayoutMeasure {
                column: None,
                aggregate: AggregateName::CountAll,
                percentile: None,
                weight: None,
                unit_column: None,
                show_as: ShowAsName::Value,
                format: None,
            }],
            // The values show as they do in the view, in the column's order.
            formats: open
                .layout
                .formats
                .get(&request.column)
                .map(|f| (request.column.clone(), f.clone()))
                .into_iter()
                .collect(),
            orders: open
                .layout
                .orders
                .iter()
                .filter(|(column, _)| **column == request.column)
                .map(|(column, order)| (column.clone(), order.clone()))
                .collect(),
            ..Layout::default()
        };
        let resolved = layout.resolve(&state.table).map_err(|e| e.to_string())?;
        let mut view = View::new(&state.table, resolved.config).map_err(|e| e.to_string())?;
        let total = view.num_rows(&state.table).saturating_sub(1);
        let limit = if request.limit == 0 {
            1_000
        } else {
            (request.limit as usize).min(MAX_DISTINCT_VALUES)
        };
        let window = view.window(&state.table, 1..limit.saturating_add(1), 0..1);
        // Each by its role, since a source column may be named as the window's
        // own columns are, such as `__label` or `count(*)`.
        let column = |wanted: &str| {
            let schema = window.batch.schema();
            schema
                .fields()
                .iter()
                .position(|f| f.metadata().get(meta::ROLE).map(String::as_str) == Some(wanted))
                .map(|i| Arc::clone(window.batch.column(i)))
                .ok_or_else(|| format!("the distinct-values window has no {wanted} column"))
        };
        // Fixed names, so no source column name can collide with them.
        let out = RecordBatch::try_from_iter([
            ("value", column(role::GROUP)?),
            ("text", column(role::LABEL)?),
            ("count", column(role::VALUE)?),
        ])
        .map_err(|e| e.to_string())?;
        Ok(DistinctValuesResult {
            view_id: request.view_id,
            column: request.column.clone(),
            values: encode_batch(&out).map_err(|e| e.to_string())?,
            truncated: total > limit,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn client_ranges_saturate() {
        assert_eq!(index_range(5, 10), 5..15);
        assert_eq!(index_range(1, u64::MAX), 1..usize::MAX);
        assert_eq!(index_range(u64::MAX, 1), usize::MAX..usize::MAX);
    }
}
