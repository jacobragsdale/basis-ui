//! Charts, reduced to the screen before they leave the engine.
//!
//! A [`ChartView`] reads a table through a layout's filters, like any view, and
//! answers a request for an x range at a pixel size with no more than the screen
//! can show:
//!
//! - [`ChartKind::Line`] and [`ChartKind::Area`] series keep, in each pixel
//!   column, the first, lowest, highest and last point (M4). The line through
//!   them covers exactly the same pixels as the line through every point, so
//!   spikes never vanish, and a chart 2,000 pixels wide needs at most 8,000
//!   points per series however long the series is, and 26,000 however many of
//!   its values are missing.
//! - [`ChartKind::Scatter`] sends each row in the range shown as a dot while
//!   there are at most [`MAX_POINTS`] of them, and becomes a density past that:
//!   counts in cells of a few pixels. A fit column, a curve the API fitted, is
//!   reduced like a line in either form.
//! - [`ChartKind::Histogram`] counts values in bins with stated edges.
//!
//! Bar charts, waterfalls, pies and categorical heatmaps are grouped views,
//! which already arrive aggregated.
//!
//! The x axis is either the x values themselves or tenors (`3M` to `30Y`). Each
//! reduced value carries the slot of the row it came from, so callers can show
//! its exact value, and the x axis's ticks come with their labels.

use std::collections::BTreeMap;
use std::ops::{Range, RangeInclusive};

use jiff::civil::{Date, DateTime, Time};
use jiff::tz::TimeZone;
use serde::{Deserialize, Serialize};

use crate::column::Column;
use crate::error::ConfigError;
use crate::filter::{CompiledFilter, Filter};
use crate::format::{Format, Formatter};
use crate::order::{Order, Orders, tenor_years};
use crate::table::Table;
use crate::types::{ColumnType, Key, Scalar};

/// What a chart draws.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ChartKind {
    /// Lines through each series.
    Line,
    /// Lines through each series, filled down to zero.
    Area,
    /// Points: each row as a dot up to [`MAX_POINTS`] in the range shown, and a
    /// density past that.
    Scatter,
    /// Counts of the x values in bins.
    Histogram,
}

/// How x values are placed along the axis.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum XAxis {
    /// By value: an instant, a date or a number.
    #[default]
    Value,
    /// By tenor: text such as `3M` and `10Y`, or a number of years.
    Tenor(TenorSpacing),
}

/// How a tenor axis spaces tenors.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TenorSpacing {
    /// The standard tenors of [`TENOR_KNOTS`] one step apart, and a tenor
    /// between two of them placed between them by length.
    #[default]
    Even,
    /// By length in years.
    Length,
}

/// The tenors a tenor axis is labelled with, in years and as written: an even
/// axis puts each one step from the next.
pub const TENOR_KNOTS: [(f64, &str); 14] = [
    (0.0, "0"),
    (1.0 / 12.0, "1M"),
    (0.25, "3M"),
    (0.5, "6M"),
    (1.0, "1Y"),
    (2.0, "2Y"),
    (3.0, "3Y"),
    (5.0, "5Y"),
    (7.0, "7Y"),
    (10.0, "10Y"),
    (20.0, "20Y"),
    (30.0, "30Y"),
    (50.0, "50Y"),
    (100.0, "100Y"),
];

/// The fewest pixels between a tenor axis's labels.
pub const TENOR_TICK_GAP: f64 = 36.0;

/// A tenor's place on an axis spaced `spacing`, from its length in years.
#[must_use]
pub fn tenor_position(years: f64, spacing: TenorSpacing) -> f64 {
    match spacing {
        TenorSpacing::Length => years,
        TenorSpacing::Even => {
            // The segment between the knots either side; past the last, the last
            // segment carries on.
            let after = TENOR_KNOTS
                .iter()
                .position(|k| k.0 >= years)
                .unwrap_or(TENOR_KNOTS.len() - 1)
                .max(1);
            let (low, high) = (TENOR_KNOTS[after - 1].0, TENOR_KNOTS[after].0);
            (after - 1) as f64 + (years - low) / (high - low)
        }
    }
}

/// The columns a scatter plot draws its dots with, beside its x and y.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct PointColumns {
    /// A numeric column whose magnitude sets each dot's area, such as DV01.
    pub size: Option<String>,
    /// The column naming each dot, such as a bond's CUSIP.
    pub id: Option<String>,
    /// More columns a dot's tooltip lists.
    pub tooltip: Vec<String>,
    /// A numeric column holding a fitted curve's value at each row's x, drawn
    /// as a line through each series.
    pub fit: Option<String>,
}

impl PointColumns {
    /// Whether any is set.
    #[must_use]
    pub fn any(&self) -> bool {
        self.size.is_some() || self.id.is_some() || !self.tooltip.is_empty() || self.fit.is_some()
    }
}

/// What a chart shows.
#[derive(Clone, Debug, PartialEq)]
pub struct ChartConfig {
    /// What it draws.
    pub kind: ChartKind,
    /// The x column: an instant, a date, a tenor or a number. A histogram bins it.
    pub x: String,
    /// The plotted columns of line, area and scatter charts; a scatter plot uses
    /// the first.
    pub y: Vec<String>,
    /// A column whose values split every plotted column into series, such as the
    /// ticker.
    pub series: Option<String>,
    /// Row filters.
    pub filters: Vec<Filter>,
    /// How x values are placed.
    pub axis: XAxis,
    /// Each series as its percentage change from its first value in the range
    /// shown, so that series of different prices can be compared.
    pub compare: bool,
    /// A column whose non-null values mark rows as events, such as earnings.
    pub events: Option<String>,
    /// A scatter's size, id, tooltip and fit columns.
    pub points: PointColumns,
    /// Orders of text columns, which the series follow.
    pub orders: BTreeMap<String, Order>,
    /// The zone an axis of instants is labelled in, as the x column's format
    /// names it for cells and tooltips; New York when it names none.
    pub zone: Option<String>,
}

/// The part of a chart to reduce, and the pixels it fills.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ChartRequest {
    /// The x range in axis positions, or the whole data when absent.
    pub x: Option<(f64, f64)>,
    /// The y range of a density, or the whole data when absent.
    pub y: Option<(f64, f64)>,
    /// The plot's width in pixels.
    pub width: u32,
    /// The plot's height in pixels.
    pub height: u32,
}

/// Pixels per density cell side.
pub const DENSITY_CELL: u32 = 4;
/// The most rows a scatter plot sends as dots, in the range shown; past this it
/// becomes a density.
pub const MAX_POINTS: usize = 5_000;
/// Pixels per histogram bin.
pub const BIN_WIDTH: u32 = 8;
/// Pixels between x-axis ticks, roughly.
pub const TICK_SPACING: u32 = 100;

/// A series of a chart: one plotted column, for one value of the series column.
#[derive(Clone, Debug, PartialEq)]
pub struct Series {
    /// The plotted column, by index in [`ChartConfig::y`].
    pub y: usize,
    /// The series column's value, or `None` without a series column.
    pub key: Option<Scalar>,
}

/// A point that survived reduction, or a break in the line where values are
/// missing.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Point {
    /// The x position on the axis.
    pub x: f64,
    /// The y value, or NaN at a break.
    pub y: f64,
    /// The row it came from, or `None` at a break.
    pub slot: Option<usize>,
}

/// A row of a scatter plot, drawn as a dot.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Dot {
    /// The x position on the axis.
    pub x: f64,
    /// The y value.
    pub y: f64,
    /// The row.
    pub slot: usize,
    /// The size column's magnitude as a share of its largest in the whole
    /// chart, in `0..=1`, or `None` without a size column or a value. A dot's
    /// area follows it, so zooming keeps a dot's size.
    pub size: Option<f64>,
}

/// A tick step for time axes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Interval {
    Minutes(u32),
    /// Hours of the clock, counted from local midnight.
    Hours(i8),
    Day,
    Week,
    Month,
    Quarter,
    Year,
    Years(u16),
}

/// A tick on the x axis.
#[derive(Clone, Debug, PartialEq)]
pub struct Tick {
    /// Its axis position.
    pub x: f64,
    /// Its label.
    pub label: String,
}

/// A reduced chart.
#[derive(Clone, Debug, PartialEq)]
pub enum ChartData {
    /// Line and area series.
    Series(Vec<(Series, Vec<Point>)>),
    /// A scatter's rows in the range shown, as dots, per series in the series'
    /// order and each in x order.
    Points {
        /// The y range the dots span.
        y: (f64, f64),
        /// Each series' key, or `None` without a series column, and its dots.
        series: Vec<(Option<Scalar>, Vec<Dot>)>,
    },
    /// A density of points: `counts[row * columns + column]`, with row 0 at the
    /// bottom.
    Density {
        /// The x range the cells span.
        x: (f64, f64),
        /// The y range the cells span.
        y: (f64, f64),
        /// Cells across.
        columns: u32,
        /// Cells up.
        rows: u32,
        /// Points per cell.
        counts: Vec<u32>,
    },
    /// Bin edges and the counts in each bin, per series. The last bin includes
    /// its upper edge.
    Histogram {
        /// `bins + 1` edges, ascending.
        edges: Vec<f64>,
        /// Counts per series, one per bin.
        counts: Vec<(Option<Scalar>, Vec<u64>)>,
    },
}

/// The change from `base` to `value` as a percentage of the base's size, so that
/// a loss growing from -100 to -200 reads as a fall of 100 %, not a rise.
#[must_use]
pub fn percent_change(base: f64, value: f64) -> f64 {
    (value - base) / base.abs() * 100.0
}

/// The most events a reduced chart carries; more are thinned evenly.
pub const MAX_EVENTS: usize = 500;

/// A row an events column marks.
#[derive(Clone, Debug, PartialEq)]
pub struct EventPoint {
    /// Its axis position.
    pub x: f64,
    /// The row.
    pub slot: usize,
    /// The series column's value, or `None` without a series column.
    pub key: Option<Scalar>,
}

/// A reduced chart and its x axis.
#[derive(Clone, Debug, PartialEq)]
pub struct Reduced {
    /// The data.
    pub data: ChartData,
    /// The x range shown, in axis positions.
    pub x: (f64, f64),
    /// The data's whole x range, in axis positions, which zooming and panning
    /// stay within: the range shown when the request names none.
    pub extent: (f64, f64),
    /// The x axis's ticks.
    pub ticks: Vec<Tick>,
    /// The rows the events column marks in the range shown, in x order, at most
    /// [`MAX_EVENTS`] of them.
    pub events: Vec<EventPoint>,
    /// How many rows it marks in the range shown, all told.
    pub events_total: usize,
    /// A scatter's fit line per series, reduced with M4, in the series' order;
    /// empty without a fit column.
    pub fits: Vec<(Option<Scalar>, Vec<Point>)>,
}

/// How the x column's values become axis positions.
#[derive(Clone, Debug)]
enum Placement {
    /// Numbers as they are; a decimal's unscaled value over `10^scale`.
    Number { scale: Option<i8> },
    /// Days since the epoch.
    Date,
    /// Microseconds since the epoch, read in the zone ticks are labelled in: UTC
    /// for a wall-clock time, which is held as if it were UTC.
    Instant(TimeZone),
    /// Tenors, from a number of years or text such as `3M`: each dictionary
    /// code's place, NaN for text that is not a tenor, refreshed as loads add
    /// strings.
    Tenor {
        spacing: TenorSpacing,
        scale: Option<i8>,
        text: bool,
        places: Vec<f64>,
    },
}

impl Placement {
    fn new(ty: &ColumnType, config: &ChartConfig) -> Result<Self, ConfigError> {
        let (axis, column) = (config.axis, config.x.as_str());
        let wrong = || ConfigError::ChartColumn {
            role: match axis {
                XAxis::Value => "x axis".into(),
                XAxis::Tenor(_) => "tenor x axis, which takes text such as 3M or years".into(),
            },
            column: column.to_owned(),
            data_type: ty.to_arrow().to_string(),
        };
        Ok(match (ty, axis) {
            (ColumnType::Int64 | ColumnType::Float64, XAxis::Value) => Self::Number { scale: None },
            (ColumnType::Decimal { scale, .. }, XAxis::Value) => Self::Number {
                scale: Some(*scale),
            },
            (ColumnType::Date32, XAxis::Value) => Self::Date,
            (ColumnType::Timestamp { timezone: None }, XAxis::Value) => {
                Self::Instant(TimeZone::UTC)
            }
            (ColumnType::Timestamp { timezone: Some(_) }, XAxis::Value) => {
                let format = Format {
                    zone: config.zone.clone(),
                    ..Format::default()
                };
                let formatter = Formatter::new(&format).map_err(|e| ConfigError::Format {
                    column: column.to_owned(),
                    reason: e.to_string(),
                })?;
                Self::Instant(formatter.zone().clone())
            }
            (ColumnType::Utf8, XAxis::Tenor(spacing)) => Self::Tenor {
                spacing,
                scale: None,
                text: true,
                places: Vec::new(),
            },
            (ColumnType::Int64 | ColumnType::Float64, XAxis::Tenor(spacing)) => Self::Tenor {
                spacing,
                scale: None,
                text: false,
                places: Vec::new(),
            },
            (ColumnType::Decimal { scale, .. }, XAxis::Tenor(spacing)) => Self::Tenor {
                spacing,
                scale: Some(*scale),
                text: false,
                places: Vec::new(),
            },
            _ => return Err(wrong()),
        })
    }

    /// A text tenor axis's places for every string of the column, after a load.
    fn refresh(&mut self, column: &Column) {
        if let Self::Tenor {
            spacing,
            text: true,
            places,
            ..
        } = self
            && let Some(dictionary) = column.dictionary()
        {
            *places = (0..dictionary.len() as u32)
                .map(|code| {
                    tenor_years(dictionary.get(code))
                        .map_or(f64::NAN, |years| tenor_position(years, *spacing))
                })
                .collect();
        }
    }

    /// The axis position of a key of the x column, or `None` for a null or NaN,
    /// or a date or instant outside [`CHART_DAYS`], which the grid shows as out
    /// of range and a chart leaves out as it does a null.
    fn position(&self, key: Key) -> Option<f64> {
        let position = match (self, key) {
            (_, Key::Null) => return None,
            (_, Key::Date(d)) if !CHART_DAYS.contains(&d) => return None,
            (_, Key::Ts(t)) if !CHART_DAYS.contains(&utc_day(t)) => return None,
            (Self::Number { scale }, Key::Int(_) | Key::Float(_) | Key::Decimal(_)) => {
                crate::aggregate::key_to_f64(key, scale.unwrap_or(0))
            }
            (Self::Date, Key::Date(d)) => f64::from(d),
            (Self::Instant(_), Key::Ts(t)) => t as f64,
            (Self::Tenor { places, .. }, Key::Str(code)) => {
                places.get(code as usize).copied().unwrap_or(f64::NAN)
            }
            (Self::Tenor { spacing, scale, .. }, Key::Int(_) | Key::Float(_) | Key::Decimal(_)) => {
                tenor_position(
                    crate::aggregate::key_to_f64(key, scale.unwrap_or(0)),
                    *spacing,
                )
            }
            _ => return None,
        };
        position.is_finite().then_some(position)
    }
}

/// The days a chart places a date or instant on, years 1232 to 4707: inside
/// jiff's range with room to spare, so that a tick around any of them is a
/// date jiff can hold.
const CHART_DAYS: RangeInclusive<i32> = -269_550..=1_000_000;

fn epoch_days(date: Date) -> i32 {
    date.since(jiff::civil::date(1970, 1, 1))
        .expect("date within chart range")
        .get_days()
}

fn from_epoch_days(days: i32) -> Date {
    const MIN_DAYS: i32 = -4_371_587;
    const MAX_DAYS: i32 = 2_932_896;
    if days <= MIN_DAYS {
        return Date::MIN;
    }
    if days >= MAX_DAYS {
        return Date::MAX;
    }
    jiff::civil::date(1970, 1, 1)
        .checked_add(jiff::Span::new().days(i64::from(days)))
        .unwrap_or(if days < 0 { Date::MIN } else { Date::MAX })
}

/// The UTC day an instant falls on, in days since the epoch.
fn utc_day(micros: i64) -> i32 {
    i32::try_from(micros.div_euclid(86_400_000_000)).unwrap_or(i32::MAX)
}

/// A numeric column's value at `slot` as a double, a decimal correctly rounded,
/// or `None` for a null, a NaN or a column that is not numeric.
#[must_use]
pub fn number(column: &Column, slot: usize) -> Option<f64> {
    y_value(column, slot)
}

/// The y value of a slot as a double, or `None` for a null or NaN.
fn y_value(column: &Column, slot: usize) -> Option<f64> {
    let scale = match column.column_type() {
        ColumnType::Decimal { scale, .. } => *scale,
        _ => 0,
    };
    let value = crate::aggregate::key_to_f64(column.key(slot), scale);
    value.is_finite().then_some(value)
}

/// An x key's own value, which orders rows that share an axis position.
fn x_order(key: Key) -> i128 {
    match key {
        Key::Int(v) | Key::Ts(v) => i128::from(v),
        Key::Date(d) => i128::from(d),
        Key::Decimal(v) => v,
        Key::Float(bits) => i128::from(bits),
        _ => 0,
    }
}

/// Checks that compare mode and events are used on line or area charts.
fn check_compare_and_events(config: &ChartConfig) -> Result<(), ConfigError> {
    let lines = matches!(config.kind, ChartKind::Line | ChartKind::Area);
    if config.compare && !lines {
        return Err(ConfigError::Chart(
            "compare mode puts series on a line or area chart as percentage changes".into(),
        ));
    }
    if config.events.is_some() && !lines {
        return Err(ConfigError::Chart(
            "events mark line and area charts".into(),
        ));
    }
    Ok(())
}

fn numeric(ty: &ColumnType) -> bool {
    matches!(
        ty,
        ColumnType::Int64 | ColumnType::Float64 | ColumnType::Decimal { .. }
    )
}

/// Rows of one series in x order: their x positions and slots.
#[derive(Clone, Debug, Default)]
struct Ordered {
    x: Vec<f64>,
    slots: Vec<usize>,
}

impl Ordered {
    /// The rows whose x position lies in `from..=to`, plus the nearest row on
    /// each side, so that lines run to the plot's edges.
    fn around(&self, from: f64, to: f64) -> Range<usize> {
        let start = self.x.partition_point(|&x| x < from);
        let end = self.x.partition_point(|&x| x <= to);
        start.saturating_sub(1)..(end + 1).min(self.x.len())
    }

    fn within(&self, from: f64, to: f64) -> Range<usize> {
        self.x.partition_point(|&x| x < from)..self.x.partition_point(|&x| x <= to)
    }
}

/// A chart of a table.
#[derive(Clone, Debug)]
pub struct ChartView {
    config: ChartConfig,
    filters: Vec<CompiledFilter>,
    x: usize,
    placement: Placement,
    y: Vec<usize>,
    series: Option<usize>,
    events: Option<usize>,
    /// A scatter's size and fit columns.
    size: Option<usize>,
    fit: Option<usize>,
    /// The size column's largest magnitude among the chart's rows, which a
    /// dot's size is a share of.
    size_max: f64,
    /// The orders of text columns, which the series follow.
    orders: Orders,
    /// Rows by series key, each in x order.
    rows: Vec<(Option<Key>, Ordered)>,
    load_version: u64,
}

impl ChartView {
    /// Opens a chart of `table`.
    ///
    /// # Errors
    ///
    /// Returns an error if the configuration names unknown columns, or columns of
    /// the wrong type for the chart.
    pub fn new(table: &Table, config: ChartConfig) -> Result<Self, ConfigError> {
        check_compare_and_events(&config)?;
        let index = |name: &str| {
            table
                .column_index(name)
                .ok_or_else(|| ConfigError::UnknownColumn(name.to_owned()))
        };
        let numeric_column = |name: &str, role: &str| -> Result<usize, ConfigError> {
            let i = index(name)?;
            let ty = table.column(i).column_type();
            if numeric(ty) {
                Ok(i)
            } else {
                Err(ConfigError::ChartColumn {
                    role: role.to_owned(),
                    column: name.to_owned(),
                    data_type: ty.to_arrow().to_string(),
                })
            }
        };
        let filters = config
            .filters
            .iter()
            .map(|f| CompiledFilter::compile(table, f))
            .collect::<Result<Vec<_>, _>>()?;
        let x = index(&config.x)?;
        let placement = Placement::new(table.column(x).column_type(), &config)?;
        let y = config
            .y
            .iter()
            .map(|c| numeric_column(c, "y axis"))
            .collect::<Result<Vec<_>, _>>()?;
        let needs_y = matches!(
            config.kind,
            ChartKind::Line | ChartKind::Area | ChartKind::Scatter
        );
        if needs_y && y.is_empty() {
            return Err(ConfigError::MissingChartColumns("y".into()));
        }
        if config.kind == ChartKind::Histogram && !matches!(placement, Placement::Number { .. }) {
            return Err(ConfigError::ChartColumn {
                role: "binned column of a histogram".into(),
                column: config.x.clone(),
                data_type: table.column(x).column_type().to_arrow().to_string(),
            });
        }
        let series = config.series.as_deref().map(index).transpose()?;
        let events = config.events.as_deref().map(index).transpose()?;
        let points = &config.points;
        if points.any() && config.kind != ChartKind::Scatter {
            return Err(ConfigError::Chart(
                "size, id, tooltip and fit draw a scatter plot's dots, which other kinds have none of".into(),
            ));
        }
        let size = points
            .size
            .as_deref()
            .map(|c| numeric_column(c, "size of a scatter's dots"))
            .transpose()?;
        let fit = points
            .fit
            .as_deref()
            .map(|c| numeric_column(c, "fitted curve of a scatter"))
            .transpose()?;
        for column in points.id.iter().chain(&points.tooltip) {
            index(column)?;
        }
        let orders = Orders::compile(table, &config.orders)?;
        let mut view = Self {
            config,
            filters,
            x,
            placement,
            y,
            series,
            events,
            size,
            fit,
            size_max: 0.0,
            orders,
            rows: Vec::new(),
            load_version: table.load_version(),
        };
        view.rebuild(table);
        Ok(view)
    }

    /// The configuration.
    #[must_use]
    pub fn config(&self) -> &ChartConfig {
        &self.config
    }

    /// About how many bytes of the heap the chart holds besides its table: each
    /// series' rows in x order.
    #[must_use]
    pub fn heap_bytes(&self) -> usize {
        self.rows
            .iter()
            .map(|(_, o)| o.x.capacity() * 8 + o.slots.capacity() * size_of::<usize>())
            .sum()
    }

    /// The table load this chart reflects.
    #[must_use]
    pub fn load_version(&self) -> u64 {
        self.load_version
    }

    /// Says that the chart reflects load `load_version`, which left every row as
    /// it was.
    pub fn set_load_version(&mut self, load_version: u64) {
        self.load_version = load_version;
    }

    /// Recomputes the chart's rows from the table.
    pub fn rebuild(&mut self, table: &Table) {
        self.load_version = table.load_version();
        self.orders.refresh(table);
        self.placement.refresh(table.column(self.x));
        for filter in &mut self.filters {
            filter.prepare(table, true);
        }
        let x = table.column(self.x);
        // Each row's position, its own x value, insertion number and slot.
        type Placed = (f64, i128, u64, usize);
        let mut by_key: rustc_hash::FxHashMap<Option<Key>, Vec<Placed>> =
            rustc_hash::FxHashMap::default();
        // The filters' words, from the table's cache where a view tested them.
        let mask = crate::view::mask(table, &self.filters);
        if self.series.is_none() {
            let rows = mask
                .as_ref()
                .map_or_else(|| table.num_rows(), crate::bitmap::Bitmap::count_ones);
            by_key.insert(None, Vec::with_capacity(rows));
        }
        for slot in table.live_slots() {
            if mask.as_ref().is_some_and(|m| !m.get(slot)) {
                continue;
            }
            let x_key = x.key(slot);
            let Some(position) = self.placement.position(x_key) else {
                continue;
            };
            let key = self.series.map(|s| table.column(s).key(slot));
            by_key
                .entry(key)
                .or_default()
                .push((position, x_order(x_key), table.seq(slot), slot));
        }
        let mut rows: Vec<(Option<Key>, Ordered)> = by_key
            .into_iter()
            .filter(|(_, points)| !points.is_empty())
            .map(|(key, mut points)| {
                // By position, then by the value itself, then by insertion,
                // which each row has its own of: rows loaded in x order, as
                // prices and trades mostly are, are left as they are.
                let order = |a: &Placed, b: &Placed| {
                    a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)).then(a.2.cmp(&b.2))
                };
                if !points.is_sorted_by(|a, b| order(a, b).is_le()) {
                    points.sort_unstable_by(order);
                }
                let ordered = Ordered {
                    x: points.iter().map(|p| p.0).collect(),
                    slots: points.iter().map(|p| p.3).collect(),
                };
                (key, ordered)
            })
            .collect();
        // Series in the order of their keys, the column's own if it has one,
        // nulls last.
        if let Some(s) = self.series {
            let orders = &self.orders;
            rows.sort_by(|a, b| match (a.0, b.0) {
                (Some(x), Some(y)) => orders.cmp(table, s, x, y),
                _ => std::cmp::Ordering::Equal,
            });
        }
        self.rows = rows;
        self.size_max = self.size.map_or(0.0, |s| {
            let column = table.column(s);
            self.rows
                .iter()
                .flat_map(|(_, o)| &o.slots)
                .filter_map(|&slot| y_value(column, slot))
                .fold(0.0, |most: f64, v| most.max(v.abs()))
        });
    }

    /// The axis position of a value of the x column, or `None` for a value of
    /// another type, a null or a NaN.
    #[must_use]
    pub fn position(&self, value: &Scalar) -> Option<f64> {
        let key = match *value {
            Scalar::Int64(v) => Key::Int(v),
            Scalar::Float64(v) => Key::float(v),
            Scalar::Decimal(v) => Key::Decimal(v),
            Scalar::Date32(d) => Key::Date(d),
            Scalar::Timestamp(t) => Key::Ts(t),
            Scalar::Utf8(ref text) => {
                // A tenor written as text, on a tenor axis of text.
                return match self.placement {
                    Placement::Tenor {
                        spacing,
                        text: true,
                        ..
                    } => tenor_years(text).map(|years| tenor_position(years, spacing)),
                    _ => None,
                };
            }
            _ => return None,
        };
        self.placement.position(key)
    }

    /// The x range of the data, in axis positions, or `None` without rows.
    #[must_use]
    pub fn x_extent(&self) -> Option<(f64, f64)> {
        let first = self.rows.iter().filter_map(|(_, o)| o.x.first()).copied();
        let last = self.rows.iter().filter_map(|(_, o)| o.x.last()).copied();
        Some((first.reduce(f64::min)?, last.reduce(f64::max)?))
    }

    fn scalar(&self, table: &Table, key: Option<Key>) -> Option<Scalar> {
        let (s, key) = (self.series?, key?);
        Some(table.column(s).key_to_scalar(key))
    }

    /// Reduces the chart for `request`.
    #[must_use]
    pub fn reduce(&self, table: &Table, request: &ChartRequest) -> Reduced {
        let width = request.width.max(1);
        // A single x value is shown half a unit either side, or a millionth of
        // its size either side where half a unit is below a double's precision.
        let widen = |(from, to): (f64, f64)| {
            if to > from {
                return (from, to);
            }
            let half = if from - 0.5 < from + 0.5 || !from.is_finite() {
                0.5
            } else {
                from.abs() * 1e-6
            };
            (from - half, from + half)
        };
        let extent = widen(self.x_extent().unwrap_or((0.0, 1.0)));
        let (from, to) = widen(request.x.unwrap_or(extent));
        let data = match self.config.kind {
            ChartKind::Line | ChartKind::Area => {
                ChartData::Series(self.series_m4(table, from, to, width))
            }
            ChartKind::Scatter => self.scatter(table, from, to, request),
            ChartKind::Histogram => self.histogram(table, from, to, request),
        };
        let ticks = self.ticks(from, to, width);
        let (events, events_total) = self.reduce_events(table, from, to);
        let fits = self.fit.map_or_else(Vec::new, |f| {
            let column = table.column(f);
            self.rows
                .iter()
                .map(|(key, ordered)| {
                    let points = ordered.around(from, to).map(|r| {
                        let slot = ordered.slots[r];
                        (ordered.x[r], y_value(column, slot), slot)
                    });
                    (self.scalar(table, *key), m4(points, from, to, width))
                })
                .collect()
        });
        Reduced {
            data,
            x: (from, to),
            extent,
            ticks,
            events,
            events_total,
            fits,
        }
    }

    /// The rows the events column marks in `from..=to`: all of them up to
    /// [`MAX_EVENTS`], else that many evenly chosen; and how many there are.
    fn reduce_events(&self, table: &Table, from: f64, to: f64) -> (Vec<EventPoint>, usize) {
        let Some(column) = self.events.map(|e| table.column(e)) else {
            return (Vec::new(), 0);
        };
        let mut all: Vec<EventPoint> = self
            .rows
            .iter()
            .flat_map(|(key, o)| {
                o.within(from, to)
                    .filter(|&r| column.is_valid(o.slots[r]))
                    .map(move |r| (key, o.x[r], o.slots[r]))
            })
            .map(|(key, x, slot)| EventPoint {
                x,
                slot,
                key: self.scalar(table, *key),
            })
            .collect();
        all.sort_by(|a, b| a.x.total_cmp(&b.x));
        let total = all.len();
        if total <= MAX_EVENTS {
            return (all, total);
        }
        let kept = (0..MAX_EVENTS)
            .map(|i| all[i * (total - 1) / (MAX_EVENTS - 1)].clone())
            .collect();
        (kept, total)
    }

    fn series_m4(
        &self,
        table: &Table,
        from: f64,
        to: f64,
        width: u32,
    ) -> Vec<(Series, Vec<Point>)> {
        let mut out = Vec::new();
        for (key, ordered) in &self.rows {
            let range = ordered.around(from, to);
            for (i, &y) in self.y.iter().enumerate() {
                let column = table.column(y);
                // The base: the series' first value in the range shown, or, with no
                // row inside it, the value where its line enters the range.
                let base = if self.config.compare {
                    ordered
                        .within(from, to)
                        .chain(range.clone())
                        .find_map(|r| y_value(column, ordered.slots[r]))
                } else {
                    None
                };
                let value = |slot: usize| {
                    let v = y_value(column, slot)?;
                    if !self.config.compare {
                        return Some(v);
                    }
                    let b = base.filter(|b| *b != 0.0)?;
                    Some(percent_change(b, v))
                };
                let points = range.clone().map(|r| {
                    let slot = ordered.slots[r];
                    (ordered.x[r], value(slot), slot)
                });
                out.push((
                    Series {
                        y: i,
                        key: self.scalar(table, *key),
                    },
                    m4(points, from, to, width),
                ));
            }
        }
        out
    }

    /// A scatter's rows in `from..=to` as dots, if there are at most
    /// [`MAX_POINTS`] of them inside the y range, or else their density.
    fn scatter(&self, table: &Table, from: f64, to: f64, request: &ChartRequest) -> ChartData {
        let y_column = table.column(self.y[0]);
        // Each series' rows in the range, by place in the series, with a y value.
        let shown: Vec<Vec<(usize, f64)>> = self
            .rows
            .iter()
            .map(|(_, o)| {
                o.within(from, to)
                    .filter_map(|r| Some((r, y_value(y_column, o.slots[r])?)))
                    .collect()
            })
            .collect();
        // The y range holds the fit line where it crosses the range, too.
        let fit_values = self.fit.map(|f| table.column(f)).into_iter().flat_map(|c| {
            self.rows.iter().flat_map(move |(_, o)| {
                o.within(from, to)
                    .filter_map(move |r| y_value(c, o.slots[r]))
            })
        });
        let (bottom, top) = request
            .y
            .or_else(|| {
                let values = shown.iter().flatten().map(|p| p.1).chain(fit_values);
                values.fold(None, |range: Option<(f64, f64)>, v| {
                    Some(range.map_or((v, v), |(low, high)| (low.min(v), high.max(v))))
                })
            })
            .unwrap_or((0.0, 1.0));
        let (bottom, top) = if top > bottom {
            (bottom, top)
        } else {
            (bottom - 0.5, bottom + 0.5)
        };
        let inside = |y: f64| y >= bottom && y <= top;
        let count: usize = shown
            .iter()
            .map(|rows| rows.iter().filter(|p| inside(p.1)).count())
            .sum();
        if count > MAX_POINTS {
            let points = self
                .rows
                .iter()
                .zip(&shown)
                .flat_map(|((_, o), rows)| rows.iter().map(|&(r, y)| (o.x[r], y)));
            return density(points, (from, to), (bottom, top), request);
        }
        let size = self.size.map(|s| table.column(s));
        let share = |slot: usize| {
            let v = y_value(size?, slot)?.abs();
            Some(if self.size_max > 0.0 {
                (v / self.size_max).min(1.0)
            } else {
                0.0
            })
        };
        let series = self
            .rows
            .iter()
            .zip(&shown)
            .map(|((key, o), rows)| {
                let dots = rows
                    .iter()
                    .filter(|p| inside(p.1))
                    .map(|&(r, y)| Dot {
                        x: o.x[r],
                        y,
                        slot: o.slots[r],
                        size: share(o.slots[r]),
                    })
                    .collect();
                (self.scalar(table, *key), dots)
            })
            .collect();
        ChartData::Points {
            y: (bottom, top),
            series,
        }
    }

    fn histogram(&self, table: &Table, from: f64, to: f64, request: &ChartRequest) -> ChartData {
        // A range whose span is not a finite double has no edges to place
        // values between, as it has no ticks: it has no bins.
        if !(to - from).is_finite() {
            let counts = self
                .rows
                .iter()
                .map(|(key, _)| (self.scalar(table, *key), Vec::new()))
                .collect();
            return ChartData::Histogram {
                edges: Vec::new(),
                counts,
            };
        }
        let bins = (request.width / BIN_WIDTH).max(1);
        // Edges are computed once and every value is placed by comparing with
        // them, so a value on an edge lands in the bin the edge's label opens.
        let mut edges: Vec<f64> = (0..=bins)
            .map(|i| from + (to - from) * f64::from(i) / f64::from(bins))
            .collect();
        if let Some(last) = edges.last_mut() {
            *last = to;
        }
        let counts = self
            .rows
            .iter()
            .map(|(key, o)| {
                let x = &o.x[o.within(from, to)];
                (
                    self.scalar(table, *key),
                    bin_counts(x, &edges, bins as usize),
                )
            })
            .collect();
        ChartData::Histogram { edges, counts }
    }

    /// Ticks for the x axis between `from` and `to`, about [`TICK_SPACING`]
    /// pixels apart, instants labelled in New York time.
    fn ticks(&self, from: f64, to: f64, width: u32) -> Vec<Tick> {
        let wanted = (f64::from(width) / f64::from(TICK_SPACING)).max(1.0);
        match &self.placement {
            Placement::Number { .. } => {
                let (values, step) = nice_ticks(from, to, wanted);
                let labels = number_labels(&values, step);
                values
                    .into_iter()
                    .zip(labels)
                    .map(|(x, label)| Tick { x, label })
                    .collect()
            }
            Placement::Tenor { spacing, .. } => tenor_ticks(*spacing, (from, to), width),
            placement => time_ticks(placement, from, to, wanted),
        }
    }
}

/// The density of `points` in cells of [`DENSITY_CELL`] pixels over the plot,
/// leaving out those outside the y range.
fn density(
    points: impl Iterator<Item = (f64, f64)>,
    (from, to): (f64, f64),
    (bottom, top): (f64, f64),
    request: &ChartRequest,
) -> ChartData {
    let columns = (request.width / DENSITY_CELL).max(1);
    let rows = (request.height / DENSITY_CELL).max(1);
    let mut counts = vec![0u32; (columns * rows) as usize];
    for (x, y) in points {
        if y < bottom || y > top {
            continue;
        }
        let c = cell(x, from, to, columns);
        let r = cell(y, bottom, top, rows);
        counts[(r * columns + c) as usize] += 1;
    }
    ChartData::Density {
        x: (from, to),
        y: (bottom, top),
        columns,
        rows,
        counts,
    }
}

/// The standard tenors in `from..=to` on a tenor axis, labelled as written, as
/// many as fit [`TENOR_TICK_GAP`] apart, the longest kept first.
fn tenor_ticks(spacing: TenorSpacing, (from, to): (f64, f64), width: u32) -> Vec<Tick> {
    let per_pixel = (to - from) / f64::from(width.max(1));
    let mut kept: Vec<Tick> = Vec::new();
    for &(years, label) in TENOR_KNOTS.iter().rev() {
        let x = tenor_position(years, spacing);
        let clear = kept
            .iter()
            .all(|t| (t.x - x).abs() / per_pixel >= TENOR_TICK_GAP);
        if years > 0.0 && x >= from && x <= to && clear {
            kept.push(Tick {
                x,
                label: label.to_owned(),
            });
        }
    }
    kept.reverse();
    kept
}

/// The cell of `value` among `cells` equal cells spanning `from..=to`.
fn cell(value: f64, from: f64, to: f64, cells: u32) -> u32 {
    let at = ((value - from) / (to - from) * f64::from(cells)).floor();
    (at.max(0.0) as u32).min(cells - 1)
}

/// The pixel column of `x`: `-1` before the plot and `width` after it.
fn column(x: f64, from: f64, to: f64, width: u32) -> i64 {
    if x < from {
        return -1;
    }
    if x > to {
        return i64::from(width);
    }
    let at = ((x - from) / (to - from) * f64::from(width)).floor() as i64;
    at.min(i64::from(width) - 1)
}

/// A point and its place in the series.
type Placed = (usize, Point);

/// A run of values with none missing between them, in one pixel column.
struct Run {
    column: i64,
    /// The x of the missing value before it, if any.
    gap: Option<f64>,
    first: Placed,
    low: Placed,
    high: Placed,
    last: Placed,
}

impl Run {
    /// Takes in the run after it, of the same column, as the span the two
    /// cover: the gap between them is narrower than a pixel.
    fn cover(&mut self, next: &Self) {
        if next.low.1.y < self.low.1.y {
            self.low = next.low;
        }
        if next.high.1.y > self.high.1.y {
            self.high = next.high;
        }
        (self.first, self.last) = (self.low, self.high);
    }

    /// Writes the break before the run, then its points in series order, the
    /// same point once.
    fn write(self, out: &mut Vec<Point>) {
        out.extend(self.gap.map(break_at));
        let mut kept = [self.first, self.low, self.high, self.last];
        kept.sort_by_key(|p| p.0);
        let mut previous = None;
        for (place, point) in kept {
            if previous != Some(place) {
                out.push(point);
                previous = Some(place);
            }
        }
    }
}

fn break_at(x: f64) -> Point {
    Point {
        x,
        y: f64::NAN,
        slot: None,
    }
}

/// M4: per pixel column, the first, lowest, highest and last point of each run
/// of values, in the order given, with a break wherever values are missing.
/// Between a column's first run and its last, which join the columns beside it,
/// any more become one run of their lowest and highest points: so a column
/// keeps at most three runs and three breaks, 13 points, however often values
/// are missing. `points` must be in series order: by x, then insertion.
fn m4(
    points: impl Iterator<Item = (f64, Option<f64>, usize)>,
    from: f64,
    to: f64,
    width: u32,
) -> Vec<Point> {
    let mut out = Vec::new();
    // The runs of the column under way, three at most.
    let mut runs: Vec<Run> = Vec::with_capacity(3);
    let mut gap = None;
    for (place, (x, y, slot)) in points.enumerate() {
        let Some(y) = y else {
            gap = gap.or(Some(x));
            continue;
        };
        let point = Point {
            x,
            y,
            slot: Some(slot),
        };
        let point = (place, point);
        let c = column(x, from, to, width);
        if runs.first().is_some_and(|r| r.column != c) {
            runs.drain(..).for_each(|run| run.write(&mut out));
        }
        match runs.last_mut() {
            Some(run) if gap.is_none() => {
                if y < run.low.1.y {
                    run.low = point;
                }
                if y > run.high.1.y {
                    run.high = point;
                }
                run.last = point;
            }
            _ => {
                if let [_, middle, last] = &mut runs[..] {
                    middle.cover(last);
                    runs.pop();
                }
                runs.push(Run {
                    column: c,
                    gap: gap.take(),
                    first: point,
                    low: point,
                    high: point,
                    last: point,
                });
            }
        }
    }
    runs.into_iter().for_each(|run| run.write(&mut out));
    out.extend(gap.map(break_at));
    out
}

/// The counts of a histogram's bins of the sorted values `x`: a value's bin is
/// the last whose lower edge is at or below it, the first and last bins taking
/// those beyond them. Each inner edge is searched for once among the values,
/// rather than each value among the edges.
fn bin_counts(x: &[f64], edges: &[f64], bins: usize) -> Vec<u64> {
    let mut counts = Vec::with_capacity(bins);
    let mut below = 0;
    for &edge in &edges[1..bins] {
        let at = x.partition_point(|&x| x < edge);
        counts.push((at - below) as u64);
        below = at;
    }
    counts.push((x.len() - below) as u64);
    counts
}

/// The start of the tick step holding an x key: microseconds for instants, days
/// for dates, which have no zone.
fn bucket_start(key: Key, interval: Interval, zone: Option<&TimeZone>) -> Option<i64> {
    match (key, zone) {
        (Key::Date(d), None) => {
            let start = truncate(DateTime::from(from_epoch_days(d)), interval);
            Some(i64::from(epoch_days(start.date())))
        }
        (Key::Ts(t), Some(zone)) => {
            let Interval::Minutes(m) = interval else {
                return instant(truncate(civil(t, zone)?, interval), zone);
            };
            let offset = zone.to_offset(jiff::Timestamp::from_microsecond(t).ok()?);
            let offset = i64::from(offset.seconds()) * 1_000_000;
            let step = i64::from(m) * 60_000_000;
            let local = t + offset;
            Some(local - local.rem_euclid(step) - offset)
        }
        _ => None,
    }
}

/// The time an instant reads on a clock in `zone`.
fn civil(micros: i64, zone: &TimeZone) -> Option<DateTime> {
    let instant = jiff::Timestamp::from_microsecond(micros).ok()?;
    Some(zone.to_datetime(instant))
}

/// The instant a clock in `zone` reads `time`: the first of two, and just after
/// a time the clocks skip.
fn instant(time: DateTime, zone: &TimeZone) -> Option<i64> {
    let zoned = time.to_zoned(zone.clone()).ok()?;
    Some(zoned.timestamp().as_microsecond())
}

/// The start of the step holding `time`, for steps read off a clock or a
/// calendar.
fn truncate(time: DateTime, interval: Interval) -> DateTime {
    let day = time.date();
    let start = match interval {
        Interval::Hours(n) => return day.at(time.hour() - time.hour() % n, 0, 0, 0),
        Interval::Minutes(_) | Interval::Day => day,
        Interval::Week => day
            .checked_sub(jiff::Span::new().days(i64::from(day.weekday().to_monday_zero_offset())))
            .unwrap_or(day),
        Interval::Month => day.first_of_month(),
        Interval::Quarter => {
            let month = (day.month() - 1) / 3 * 3 + 1;
            jiff::civil::date(day.year(), month, 1)
        }
        Interval::Year => day.first_of_year(),
        Interval::Years(n) => {
            let n = i16::try_from(n.max(1)).unwrap_or(i16::MAX);
            Date::new(day.year() - day.year().rem_euclid(n), 1, 1)
                .unwrap_or_else(|_| day.first_of_year())
        }
    };
    start.into()
}

/// The start of the step after the one starting at `start`.
fn advance(start: i64, interval: Interval, zone: Option<&TimeZone>) -> i64 {
    let span = match interval {
        Interval::Minutes(m) => return start + i64::from(m) * 60_000_000,
        Interval::Hours(n) => jiff::Span::new().hours(n),
        Interval::Day => jiff::Span::new().days(1),
        Interval::Week => jiff::Span::new().weeks(1),
        Interval::Month => jiff::Span::new().months(1),
        Interval::Quarter => jiff::Span::new().months(3),
        Interval::Year => jiff::Span::new().years(1),
        Interval::Years(n) => jiff::Span::new().years(i64::from(n)),
    };
    // A step whose start the clocks skip starts late, so the next is counted
    // from where it would have started.
    let after = |time: DateTime| truncate(time, interval).checked_add(span).ok();
    let next = match zone {
        Some(zone) => civil(start, zone)
            .and_then(after)
            .and_then(|time| instant(time, zone)),
        None => i32::try_from(start)
            .ok()
            .and_then(|day| after(from_epoch_days(day).into()))
            .map(|time| i64::from(epoch_days(time.date()))),
    };
    next.unwrap_or(start)
}

/// Round numbers between `from` and `to`, about `wanted` of them: steps of 1, 2
/// or 5 times a power of ten.
fn nice_ticks(from: f64, to: f64, wanted: f64) -> (Vec<f64>, f64) {
    let raw = (to - from) / wanted;
    if !(raw.is_finite() && raw > 0.0) {
        return (Vec::new(), 1.0);
    }
    let power = 10f64.powf(raw.log10().floor());
    let step = [1.0, 2.0, 5.0, 10.0]
        .into_iter()
        .map(|m| m * power)
        .find(|&s| s >= raw)
        .unwrap_or(10.0 * power);
    // A span of subnormals has no power of ten to step by, and one near the
    // largest double steps past it: neither has round numbers to mark.
    if !(step.is_finite() && step > 0.0) {
        return (Vec::new(), 1.0);
    }
    let (first, last) = ((from / step).ceil(), (to / step).floor());
    // About `wanted` ticks, or a few more where the step rounded down; more
    // means a range wider than the doubles can step through.
    let most = wanted.ceil() + 2.0;
    if !(first.is_finite() && last.is_finite()) || last - first > most {
        return (Vec::new(), step);
    }
    let (first, last) = (first as i64, last as i64);
    let ticks = (first..=last)
        .map(|i| i as f64 * step)
        .filter(|x| x.is_finite())
        .collect();
    (ticks, step)
}

/// Labels for round tick values, one style per axis: in full with thousands
/// separators while the axis stays under 10,000, compact (K, M, B, T) once it
/// reaches it, with as many decimals as the step needs.
fn number_labels(values: &[f64], step: f64) -> Vec<String> {
    let largest = values.iter().fold(0.0f64, |m, v| m.max(v.abs()));
    let (divisor, suffix) = if largest >= 1e4 {
        [(1e12, "T"), (1e9, "B"), (1e6, "M"), (1e3, "K")]
            .into_iter()
            .find(|(d, _)| largest >= *d)
            .unwrap_or((1.0, ""))
    } else {
        (1.0, "")
    };
    let scaled = step / divisor;
    // Ticks are multiples of the step, so the step's own decimals show each exactly.
    let mut decimals = 0usize;
    while decimals < 12 {
        let shifted = scaled * 10f64.powi(decimals as i32);
        if (shifted.round() - shifted).abs() <= 1e-9 * shifted.abs().max(1.0) {
            break;
        }
        decimals += 1;
    }
    values
        .iter()
        .map(|&v| {
            if v == 0.0 {
                return "0".to_owned();
            }
            let text = format!("{:.decimals$}", v / divisor);
            let (whole, fraction) = text
                .split_once('.')
                .map_or((text.as_str(), ""), |(w, f)| (w, f));
            let (sign, digits) = whole.strip_prefix('-').map_or(("", whole), |d| ("-", d));
            let mut grouped = String::new();
            for (i, ch) in digits.chars().enumerate() {
                if i > 0 && (digits.len() - i) % 3 == 0 {
                    grouped.push(',');
                }
                grouped.push(ch);
            }
            let fraction = if fraction.is_empty() {
                String::new()
            } else {
                format!(".{fraction}")
            };
            format!("{sign}{grouped}{fraction}{suffix}")
        })
        .collect()
}

/// The label of a tick at the civil time `at`: a step under a day reads the
/// clock, but the day at midnight, so that a chart of several days names each.
fn time_label(at: DateTime, step: Interval) -> String {
    let format = match step {
        Interval::Minutes(_) | Interval::Hours(_) if at.time() != Time::midnight() => "%H:%M",
        Interval::Minutes(_) | Interval::Hours(_) | Interval::Day | Interval::Week => "%b %-d",
        Interval::Month | Interval::Quarter => "%b %Y",
        Interval::Year | Interval::Years(_) => "%Y",
    };
    at.strftime(format).to_string()
}

/// The steps of a time axis, shortest first, with about how many minutes each
/// lasts.
const STEPS: [(Interval, f64); 21] = [
    (Interval::Minutes(1), 1.0),
    (Interval::Minutes(5), 5.0),
    (Interval::Minutes(15), 15.0),
    (Interval::Minutes(30), 30.0),
    (Interval::Minutes(60), 60.0),
    (Interval::Hours(2), 120.0),
    (Interval::Hours(3), 180.0),
    (Interval::Hours(4), 240.0),
    (Interval::Hours(6), 360.0),
    (Interval::Hours(12), 720.0),
    (Interval::Day, DAY),
    (Interval::Week, DAY * 7.0),
    (Interval::Month, DAY * 30.44),
    (Interval::Quarter, DAY * 30.44 * 3.0),
    (Interval::Year, DAY * 365.25),
    (Interval::Years(2), DAY * 365.25 * 2.0),
    (Interval::Years(5), DAY * 365.25 * 5.0),
    (Interval::Years(10), DAY * 365.25 * 10.0),
    (Interval::Years(20), DAY * 365.25 * 20.0),
    (Interval::Years(50), DAY * 365.25 * 50.0),
    (Interval::Years(100), DAY * 365.25 * 100.0),
];

/// Minutes in a day.
const DAY: f64 = 1_440.0;

/// Ticks on a date or instant axis, about `wanted` of them, at the starts of a
/// step of the clock or the calendar: the shortest that gives no more, or where
/// none of its starts is in the range, the longest that has one there.
fn time_ticks(placement: &Placement, from: f64, to: f64, wanted: f64) -> Vec<Tick> {
    let (zone, minutes) = match placement {
        Placement::Instant(zone) => (Some(zone), (to - from) / 60_000_000.0),
        Placement::Date => (None, (to - from) * DAY),
        Placement::Number { .. } | Placement::Tenor { .. } => return Vec::new(),
    };
    let steps = if zone.is_some() {
        &STEPS[..]
    } else {
        &STEPS[STEPS.partition_point(|s| s.1 < DAY)..]
    };
    let fits = steps.partition_point(|s| minutes / s.1 > wanted);
    steps[..(fits + 1).min(steps.len())]
        .iter()
        .rev()
        .map(|&(step, _)| step_ticks(placement, zone, (from, to), step))
        .find(|ticks| !ticks.is_empty())
        .unwrap_or_default()
}

/// The starts of `step` in `from..=to`, on an instant axis read in `zone` or on
/// a date axis.
fn step_ticks(
    placement: &Placement,
    zone: Option<&TimeZone>,
    (from, to): (f64, f64),
    step: Interval,
) -> Vec<Tick> {
    let key = |value: i64| match zone {
        Some(_) => Key::Ts(value),
        None => Key::Date(i32::try_from(value).unwrap_or(0)),
    };
    let time = |value: i64| match zone {
        Some(zone) => civil(value, zone),
        None => Some(from_epoch_days(i32::try_from(value).unwrap_or(0)).into()),
    };
    let (start, end) = (from as i64, to as i64);
    let mut ticks = Vec::new();
    let Some(mut at) = bucket_start(key(start), step, zone) else {
        return ticks;
    };
    let mut guard = 0;
    while at <= end && guard < 1_000 {
        guard += 1;
        // An hour the clocks skip has no tick: its step starts off the marks.
        if let Some(x) = placement.position(key(at))
            && x >= from
            && x <= to
            && ticks.last().is_none_or(|t: &Tick| t.x < x)
            && let Some(time) = time(at)
            && (!matches!(step, Interval::Hours(_)) || truncate(time, step) == time)
        {
            ticks.push(Tick {
                x,
                label: time_label(time, step),
            });
        }
        let next = advance(at, step, zone);
        if next <= at {
            break;
        }
        at = next;
    }
    ticks
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A small generator of pseudo-random numbers, for tests that need many cases.
    struct Xorshift(u64);

    impl Xorshift {
        fn next(&mut self, below: u64) -> u64 {
            self.0 ^= self.0 << 13;
            self.0 ^= self.0 >> 7;
            self.0 ^= self.0 << 17;
            self.0 % below
        }
    }

    /// Sorted values on a grid of quarters, so that many equal one another and
    /// the edges.
    fn values(random: &mut Xorshift, len: usize) -> Vec<f64> {
        let mut x: Vec<f64> = (0..len)
            .map(|_| random.next(97) as f64 / 4.0 - 2.0)
            .collect();
        x.sort_by(f64::total_cmp);
        x
    }

    #[test]
    fn bins_count_as_searching_the_edges_for_each_value_does() {
        let mut random = Xorshift(0x9e37_79b9_7f4a_7c15);
        for case in 0..2_000 {
            let len = random.next(60) as usize;
            let x = values(&mut random, len);
            let bins = 1 + random.next(12) as usize;
            // Edges on the same grid, some beyond every value.
            let first = random.next(40) as f64 / 4.0 - 4.0;
            let width = (1 + random.next(12)) as f64 / 4.0;
            let edges: Vec<f64> = (0..=bins).map(|i| first + i as f64 * width).collect();
            let mut each = vec![0u64; bins];
            for &v in &x {
                let bin = edges.partition_point(|&e| e <= v).saturating_sub(1);
                each[bin.min(bins - 1)] += 1;
            }
            assert_eq!(bin_counts(&x, &edges, bins), each, "case {case}");
        }
    }
}
