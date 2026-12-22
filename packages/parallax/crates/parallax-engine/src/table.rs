//! Tables: columns addressed by stable slots, loaded and updated as diffs.

use std::hash::BuildHasher;
use std::ops::Range;
use std::sync::Arc;

use arrow_array::RecordBatch;
use arrow_schema::{Field, Schema, SchemaRef};
use hashbrown::HashTable;
use hashbrown::hash_table::Entry;
use rustc_hash::{FxBuildHasher, FxHashSet};

use crate::bitmap::Bitmap;
use crate::column::{Column, Matched, NEW};
use crate::dictionary::staged_text;
use crate::error::LoadError;
use crate::filter::FilterCache;
use crate::sort::SortCache;
use crate::types::{ColumnType, Key, Scalar};

/// How a table is keyed.
#[derive(Clone, Debug, Default)]
pub struct TableOptions {
    /// The primary key column, if any, whose values no two rows of a load may
    /// share. A load into a keyed table updates, inserts and deletes rows by
    /// their keys, and into one without a key by their places in the load.
    pub primary_key: Option<String>,
}

/// The old images of the rows a load changes at which its views build themselves
/// again whatever they show: a quarter of the table's rows, `1 / REPLACED_SHARE`,
/// if they are more than [`REPLACED_ROWS`]. Applying each of the old rows and the
/// new to a view then takes about as long, and the images would hold a quarter of
/// the table's memory again.
const REPLACED_SHARE: usize = 4;
const REPLACED_ROWS: usize = 8_192;

/// The old images of rows that a change removed or overwrote, in the table's schema.
#[derive(Clone, Debug, Default)]
pub struct RemovedRows {
    /// One column per table column, one row per removed or overwritten row. Text
    /// is codes of the table's own dictionaries, which these do not hold.
    pub(crate) columns: Vec<Column>,
    /// Each row's insertion sequence number.
    pub seq: Vec<u64>,
}

impl RemovedRows {
    /// The number of rows.
    #[must_use]
    pub fn len(&self) -> usize {
        self.seq.len()
    }

    /// Returns `true` if no row was removed.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.seq.is_empty()
    }
}

/// What a load or update changed. Views apply it to stay current: they remove the
/// old images and add the current values of `added`.
#[derive(Clone, Debug)]
pub struct ChangeSet {
    /// The table's load version after the change.
    pub load_version: u64,
    /// Old images of deleted rows and of the previous values of updated rows.
    pub removed: RemovedRows,
    /// Slots holding inserted rows and the new values of updated rows.
    pub added: Vec<usize>,
    /// Whether views build themselves again rather than apply the change, which
    /// then lists no rows: the load changed too many to keep the old images of,
    /// or recoded the table's text, dropping strings no row uses any more.
    pub rebuild: bool,
}

impl ChangeSet {
    /// Whether the load left every row as it was.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        !self.rebuild && self.removed.is_empty() && self.added.is_empty()
    }
}

/// A summary of a load, for the view's info panel.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct LoadReport {
    /// Rows in the load.
    pub rows: usize,
    /// Rows whose key was new. Without a key, a row's place in the load is its
    /// key here.
    pub inserted: usize,
    /// Rows whose key existed with different values.
    pub updated: usize,
    /// Rows whose key existed with the same values.
    pub unchanged: usize,
    /// Rows deleted because their key was not in the load.
    pub deleted: usize,
    /// Per column, how many NaNs became nulls.
    pub nans_to_null: Vec<(String, usize)>,
    /// The table's load version after the load.
    pub load_version: u64,
}

/// The slots of a table's rows by their keys. It holds the slots alone and reads
/// each key from its column, so an entry costs about ten bytes.
#[derive(Clone, Debug, Default)]
struct KeyIndex(HashTable<u32>);

impl KeyIndex {
    fn of(keys: &Column, live: &Bitmap) -> Self {
        let mut index = Self(HashTable::with_capacity(live.count_ones()));
        for slot in live.ones() {
            index.insert(keys, slot);
        }
        index
    }

    fn hash(key: Key) -> u64 {
        FxBuildHasher.hash_one(key)
    }

    /// The slot of `key`, if `keys` has it.
    fn find(&self, keys: &Column, key: Key) -> Option<usize> {
        self.0
            .find(Self::hash(key), |&slot| keys.key(slot as usize) == key)
            .map(|&slot| slot as usize)
    }

    /// Adds `slot` by its key, unless another slot has the same key, and returns
    /// whether it did.
    fn insert(&mut self, keys: &Column, slot: usize) -> bool {
        let key = keys.key(slot);
        let entry = self.0.entry(
            Self::hash(key),
            |&other| keys.key(other as usize) == key,
            |&other| Self::hash(keys.key(other as usize)),
        );
        match entry {
            Entry::Occupied(_) => false,
            Entry::Vacant(place) => {
                place.insert(narrow(slot));
                true
            }
        }
    }

    /// Removes `slot`, whose key `keys` still holds.
    fn remove(&mut self, keys: &Column, slot: usize) {
        let hash = Self::hash(keys.key(slot));
        if let Ok(entry) = self.0.find_entry(hash, |&other| other as usize == slot) {
            entry.remove();
        }
    }

    fn heap_bytes(&self) -> usize {
        // An entry is a slot and a control byte.
        (4 + 1) * self.0.capacity()
    }
}

/// A slot as the engine keeps lists of them.
fn narrow(slot: usize) -> u32 {
    u32::try_from(slot)
        .ok()
        .filter(|&slot| slot != NEW)
        .expect("fewer than 2^32 slots")
}

/// Keys repeated in a load, counted, with the first few shown.
#[derive(Clone, Debug, Default)]
struct Repeats {
    count: usize,
    examples: Vec<String>,
}

impl Repeats {
    fn add(&mut self, example: impl FnOnce() -> Scalar) {
        self.count += 1;
        if self.examples.len() < 5 {
            self.examples.push(format!("{:?}", example()));
        }
    }

    /// Refuses the load if any key repeated.
    fn check(self, column: &str) -> Result<(), LoadError> {
        if self.count == 0 {
            return Ok(());
        }
        Err(LoadError::DuplicateKeys {
            column: column.to_owned(),
            count: self.count,
            examples: self.examples,
        })
    }
}

/// Some rows of a batch, for some of the table's columns.
#[derive(Debug)]
struct Patch {
    /// The slots of rows the table has; empty for new rows, which have none yet.
    slots: Vec<u32>,
    rows: usize,
    /// Each column's values by its index, a value for each row.
    columns: Vec<(usize, Column)>,
}

impl Patch {
    fn heap_bytes(&self) -> usize {
        let columns = self.columns.iter().map(|(_, c)| c.heap_bytes());
        4 * self.slots.capacity() + columns.sum::<usize>()
    }
}

/// What a load will change in a table, found a record batch at a time.
///
/// [`Table::staging`] starts one, [`Table::stage`] compares each batch with the
/// table as it arrives, so that the batch can be dropped once it returns, and
/// [`Table::load_staged`] applies the whole load. The table is not touched until
/// then, so a refused batch leaves it as it was. A staging keeps only what
/// differs: of each batch, the rows that changed, in the columns that did, and
/// the rows the table does not have.
#[derive(Debug)]
pub struct Staging {
    schema: SchemaRef,
    /// The table's load version, which the rows are compared with.
    load_version: u64,
    /// The batch being compared, in the engine's columns, whose room the next
    /// batch uses again. Their dictionaries hold, from every batch, the strings
    /// the table has never held: see [`crate::dictionary::Codes`].
    batch: Vec<Column>,
    /// The rows of the batches before.
    rows: usize,
    /// The table's slots whose rows the load has.
    seen: Bitmap,
    /// The slot after the last row's, where the next row is looked for first: a
    /// source that is asked again mostly sends its rows in the same order.
    next: usize,
    /// The table's index, if it had none and a row was not where it was looked
    /// for first. The table takes it if the load is applied.
    index: Option<KeyIndex>,
    /// The keys the table does not have, and their index.
    new_keys: Option<(Column, KeyIndex)>,
    repeats: Repeats,
    updates: Vec<Patch>,
    inserts: Vec<Patch>,
    /// Per column, how many NaNs became nulls.
    nans: Vec<usize>,
    /// Whether a batch was refused part of the way through.
    refused: bool,
}

impl Staging {
    /// About how many bytes of the heap the staging holds.
    #[must_use]
    pub fn heap_bytes(&self) -> usize {
        let batch: usize = self.batch.iter().map(Column::heap_bytes).sum();
        let patches = self.updates.iter().chain(&self.inserts);
        let new_keys = self.new_keys.iter();
        batch
            + patches.map(Patch::heap_bytes).sum::<usize>()
            + self.index.as_ref().map_or(0, KeyIndex::heap_bytes)
            + new_keys
                .map(|(keys, index)| keys.heap_bytes() + index.heap_bytes())
                .sum::<usize>()
            + self.seen.len() / 8
    }

    /// The rows staged so far.
    #[must_use]
    pub fn rows(&self) -> usize {
        self.rows
    }
}

/// A batch's arrays in the order of `schema`'s columns, which the batch must
/// have exactly, in any order.
fn arrays_of<'b>(
    schema: &Schema,
    batch: &'b RecordBatch,
) -> Result<Vec<&'b arrow_array::ArrayRef>, LoadError> {
    let batch_schema = batch.schema();
    for field in batch_schema.fields() {
        if schema.index_of(field.name()).is_err() {
            return Err(LoadError::UnexpectedColumn {
                column: field.name().clone(),
            });
        }
    }
    distinct_names(&batch_schema)?;
    schema
        .fields()
        .iter()
        .map(|field| {
            batch
                .column_by_name(field.name())
                .ok_or_else(|| LoadError::MissingColumn {
                    column: field.name().clone(),
                })
        })
        .collect()
}

/// Refuses a schema that names a column twice: a load reads each column by its
/// name, so the second would show the first's values.
fn distinct_names(schema: &Schema) -> Result<(), LoadError> {
    let mut seen = FxHashSet::default();
    for field in schema.fields() {
        if !seen.insert(field.name().as_str()) {
            return Err(LoadError::DuplicateColumn {
                column: field.name().clone(),
            });
        }
    }
    Ok(())
}

/// A first load that the table shows as it arrives, a batch at a time: what
/// [`Table::extend`] has learned of its keys and counted of its NaNs.
#[derive(Clone, Debug)]
struct Growth {
    /// Whether each key so far came after the one before, so that none can
    /// repeat and no index is needed yet.
    rising: bool,
    /// The last key, while they rise.
    last: Key,
    /// Per column, how many NaNs became nulls.
    nans: Vec<usize>,
    /// Whether a batch was refused part of the way through its columns, which
    /// leaves them of different lengths.
    refused: bool,
}

/// Returns `true` if `b` comes strictly after `a` in a total order of one
/// column's keys, so that keys that only ever rise are all distinct. A text
/// key's codes follow the order rows first use their text, so they rise only
/// while every row's text is new.
fn rises(a: Key, b: Key) -> bool {
    match (a, b) {
        (Key::Bool(a), Key::Bool(b)) => !a & b,
        (Key::Int(a), Key::Int(b)) | (Key::Ts(a), Key::Ts(b)) => a < b,
        (Key::Float(a), Key::Float(b)) => a < b,
        (Key::Decimal(a), Key::Decimal(b)) => a < b,
        (Key::Str(a), Key::Str(b)) => a < b,
        (Key::Date(a), Key::Date(b)) => a < b,
        _ => false,
    }
}

/// A table.
#[derive(Clone, Debug)]
pub struct Table {
    schema: SchemaRef,
    columns: Vec<Column>,
    live: Bitmap,
    /// Each slot's insertion sequence number, or `None` while each is its slot, as
    /// a first load leaves them and one of the same rows keeps them.
    seq: Option<Vec<u64>>,
    /// The slots below the last live one that are not live.
    free: Vec<u32>,
    key_column: Option<usize>,
    /// The live slots by their keys, once a load has had to look a key up: a
    /// first load whose keys only rise does not, nor does one that sends the
    /// rows of the load before in their order.
    index: Option<KeyIndex>,
    next_seq: u64,
    load_version: u64,
    /// The first load, while it grows the table a batch at a time.
    growth: Option<Growth>,
    /// The orders flat views sorted the current rows in.
    sorts: SortCache,
    /// The rows that passed the filters views tested last.
    filters: FilterCache,
}

impl Table {
    /// Creates an empty table.
    ///
    /// # Errors
    ///
    /// Returns an error if a column type is unsupported, two columns have the
    /// same name, or the primary key is not a column.
    pub fn new(schema: &Schema, options: TableOptions) -> Result<Self, LoadError> {
        distinct_names(schema)?;
        let mut fields = Vec::with_capacity(schema.fields().len());
        let mut columns = Vec::with_capacity(schema.fields().len());
        for field in schema.fields() {
            let ty = ColumnType::from_arrow(field.data_type()).ok_or_else(|| {
                LoadError::UnsupportedType {
                    column: field.name().clone(),
                    data_type: field.data_type().clone(),
                }
            })?;
            // The field's metadata stays, such as the display format an API declares.
            fields.push(
                Field::new(field.name(), ty.to_arrow(), true)
                    .with_metadata(field.metadata().clone()),
            );
            columns.push(Column::new(ty));
        }
        let key_column = match &options.primary_key {
            Some(name) => Some(
                schema
                    .index_of(name)
                    .map_err(|_| LoadError::UnknownKeyColumn(name.clone()))?,
            ),
            None => None,
        };
        Ok(Self {
            schema: Arc::new(Schema::new(fields)),
            columns,
            live: Bitmap::new(),
            seq: None,
            free: Vec::new(),
            key_column,
            index: None,
            next_seq: 0,
            load_version: 0,
            growth: None,
            sorts: SortCache::default(),
            filters: FilterCache::default(),
        })
    }

    /// The table's schema, with every column nullable.
    #[must_use]
    pub fn schema(&self) -> &SchemaRef {
        &self.schema
    }

    /// The number of live rows.
    #[must_use]
    pub fn num_rows(&self) -> usize {
        self.live.count_ones()
    }

    /// About how many bytes of the heap the table holds: its columns, their
    /// dictionaries, its key's index, and the sorted orders and filters' bits it
    /// keeps for its views. What the views hold besides is not counted.
    #[must_use]
    pub fn heap_bytes(&self) -> usize {
        let columns: usize = self.columns.iter().map(Column::heap_bytes).sum();
        let index = self.index.as_ref().map_or(0, KeyIndex::heap_bytes);
        let caches = self.sorts.heap_bytes() + self.filters.heap_bytes();
        columns
            + index
            + caches
            + 8 * self.seq.as_ref().map_or(0, Vec::capacity)
            + 4 * self.free.capacity()
            + self.num_slots() / 8
    }

    /// The number of slots, live or free.
    #[must_use]
    pub fn num_slots(&self) -> usize {
        self.live.len()
    }

    /// Increments with every load or update, starting from zero for an empty table.
    #[must_use]
    pub fn load_version(&self) -> u64 {
        self.load_version
    }

    /// Returns the index of the named column.
    #[must_use]
    pub fn column_index(&self, name: &str) -> Option<usize> {
        self.schema.index_of(name).ok()
    }

    /// Returns a column by index.
    #[must_use]
    pub fn column(&self, index: usize) -> &Column {
        &self.columns[index]
    }

    /// The primary key column, if the table has one.
    #[must_use]
    pub fn key_column(&self) -> Option<usize> {
        self.key_column
    }

    /// Iterates over live slots in slot order.
    pub fn live_slots(&self) -> impl Iterator<Item = usize> + '_ {
        self.live.ones()
    }

    /// Iterates over live slots within `range`, in order.
    pub fn live_slots_in(&self, range: Range<usize>) -> impl Iterator<Item = usize> + '_ {
        self.live.ones_in(range)
    }

    /// The orders flat views sorted the current rows in.
    pub(crate) fn sorts(&self) -> &SortCache {
        &self.sorts
    }

    /// The rows that passed the filters views tested last.
    pub(crate) fn filters(&self) -> &FilterCache {
        &self.filters
    }

    /// Which slots are live, a bit for each, 64 to a word.
    pub(crate) fn live_words(&self) -> &[u64] {
        self.live.words()
    }

    /// Returns the insertion sequence number of `slot`. Rows that are updated keep
    /// their number; inserted rows get the next one.
    #[must_use]
    pub fn seq(&self, slot: usize) -> u64 {
        self.seq.as_ref().map_or(slot as u64, |seq| seq[slot])
    }

    /// Gives `slots`, in ascending order and of which any past the last are new,
    /// the next sequence numbers.
    fn number(&mut self, slots: &[u32]) {
        let first = self.next_seq;
        self.next_seq += slots.len() as u64;
        let (Some(&low), Some(&high)) = (slots.first(), slots.last()) else {
            return;
        };
        if self.seq.is_none() && u64::from(low) == first && u64::from(high) + 1 == self.next_seq {
            return;
        }
        let held = self.live.len() as u64;
        let seq = self.seq.get_or_insert_with(|| (0..held).collect());
        seq.resize(seq.len().max(high as usize + 1), 0);
        for (&slot, number) in slots.iter().zip(first..) {
            seq[slot as usize] = number;
        }
    }

    /// Replaces the table's contents with `batches`.
    ///
    /// The load is a diff: rows with new keys are inserted, rows whose values
    /// changed are updated in place, and rows whose keys are missing are deleted.
    /// In a table without a key a row's place in the load is its key. The whole
    /// load is validated before anything changes, so a refused load leaves the
    /// table as it was.
    ///
    /// # Errors
    ///
    /// Returns an error if the schema differs, a key is null or repeated, or a value
    /// cannot be represented without loss.
    pub fn load(&mut self, batches: &[RecordBatch]) -> Result<(LoadReport, ChangeSet), LoadError> {
        let mut staging = self.staging();
        for batch in batches {
            self.stage(&mut staging, batch)?;
        }
        self.load_staged(staging)
    }

    /// Starts staging a load.
    #[must_use]
    pub fn staging(&self) -> Staging {
        let empty = |column: &Column| Column::new(column.ty.clone());
        Staging {
            schema: Arc::clone(&self.schema),
            load_version: self.load_version,
            batch: self.columns.iter().map(Column::staging).collect(),
            rows: 0,
            seen: Bitmap::zeros(self.live.len()),
            next: 0,
            index: None,
            new_keys: self
                .key_column
                .map(|k| (empty(&self.columns[k]), KeyIndex::default())),
            repeats: Repeats::default(),
            updates: Vec::new(),
            inserts: Vec::new(),
            nans: vec![0; self.columns.len()],
            refused: false,
        }
    }

    /// Compares a record batch with the table and keeps in `staging` what it
    /// changes.
    ///
    /// # Errors
    ///
    /// Returns an error if the batch's columns differ from the table's, a key is
    /// null, or a value cannot be represented without loss. The staging then
    /// takes no more batches and cannot be applied: drop it.
    ///
    /// # Panics
    ///
    /// Panics if `staging` was started by another table or before the table's
    /// last load, or refused a batch.
    pub fn stage(&self, staging: &mut Staging, batch: &RecordBatch) -> Result<(), LoadError> {
        self.check_staging(staging);
        let staged = self.stage_rows(staging, batch);
        staging.refused = staged.is_err();
        staged
    }

    fn check_staging(&self, staging: &Staging) {
        assert!(
            Arc::ptr_eq(&staging.schema, &self.schema) && staging.load_version == self.load_version,
            "a staged load applies to the table that started it, before its next load"
        );
        assert!(
            !staging.refused,
            "a staging that refused a batch is dropped"
        );
        assert!(
            self.growth.is_none(),
            "a first load that grows the table finishes before the next load"
        );
    }

    fn stage_rows(&self, staging: &mut Staging, batch: &RecordBatch) -> Result<(), LoadError> {
        for (c, array) in arrays_of(&self.schema, batch)?.into_iter().enumerate() {
            let staged = &mut staging.batch[c];
            staged.clear_rows();
            let name = self.schema.field(c).name();
            staging.nans[c] += staged.stage_from_arrow(name, array.as_ref(), &self.columns[c])?;
        }
        let count = batch.num_rows();
        let (matched, new) = match self.key_column {
            Some(k) => self.match_keys(k, staging, count)?,
            None => {
                // The live rows of a table without a key are always its first
                // slots, in the order of its last load.
                let first = staging.rows.min(self.num_rows());
                let had = count.min(self.num_rows() - first);
                staging.seen.set_ones(first, had);
                let new = (narrow(had)..narrow(count)).collect();
                (Matched::Run { first, count: had }, new)
            }
        };
        staging.rows += count;

        let mut changed = Bitmap::zeros(count);
        let differs: Vec<usize> = (0..self.columns.len())
            .filter(|&c| self.columns[c].mark_changes(&matched, &staging.batch[c], &mut changed))
            .collect();
        let gather = |columns: &mut dyn Iterator<Item = usize>, rows: &[u32]| {
            columns
                .map(|c| (c, staging.batch[c].gather(rows)))
                .collect()
        };
        if !differs.is_empty() {
            let rows: Vec<u32> = changed.ones().map(|row| row as u32).collect();
            staging.updates.push(Patch {
                slots: rows.iter().map(|&row| matched.slot(row)).collect(),
                rows: rows.len(),
                columns: gather(&mut differs.into_iter(), &rows),
            });
        }
        if !new.is_empty() {
            staging.inserts.push(Patch {
                slots: Vec::new(),
                rows: new.len(),
                columns: gather(&mut (0..self.columns.len()), &new),
            });
        }
        Ok(())
    }

    /// Finds the slots of the batch's `count` rows by their keys, in column `k`,
    /// and the rows whose keys the table does not have.
    fn match_keys(
        &self,
        k: usize,
        staging: &mut Staging,
        count: usize,
    ) -> Result<(Matched, Vec<u32>), LoadError> {
        let (mine, keys) = (&self.columns[k], &staging.batch[k]);
        let slots = self.live.len();
        let mut next = staging.next;
        // The rows of the load before, in their order: nothing to look up.
        let run = Matched::Run { first: next, count };
        if self.live.count_in(next, count) == count
            && staging.seen.count_in(next, count) == 0
            && !mine.mark_changes(&run, keys, &mut Bitmap::zeros(count))
        {
            staging.seen.set_ones(next, count);
            staging.next += count;
            return Ok((run, Vec::new()));
        }
        let scalar = |key| match key {
            Key::Str(code) => {
                let own = keys.dictionary().expect("a text column");
                Scalar::Utf8(staged_text(mine.dictionary(), own, code).to_owned())
            }
            other => keys.key_to_scalar(other),
        };
        let mut found = Vec::with_capacity(count);
        let mut new = Vec::new();
        for row in 0..count {
            let key = keys.key(row);
            if key == Key::Null {
                return Err(self.null_key(k, staging.rows + row));
            }
            while next < slots && !self.live.get(next) {
                next += 1;
            }
            let slot = if next < slots && mine.key(next) == key {
                Some(next)
            } else if slots == 0 {
                None
            } else {
                let index = match &self.index {
                    Some(index) => index,
                    None => staging
                        .index
                        .get_or_insert_with(|| KeyIndex::of(mine, &self.live)),
                };
                index.find(mine, key)
            };
            match slot {
                Some(slot) => {
                    if staging.seen.get(slot) {
                        staging.repeats.add(|| scalar(key));
                    }
                    staging.seen.set(slot, true);
                    next = slot + 1;
                    found.push(narrow(slot));
                }
                None => {
                    found.push(NEW);
                    new.push(narrow(row));
                }
            }
        }
        staging.next = next;
        if let Some((new_keys, index)) = &mut staging.new_keys
            && !new.is_empty()
        {
            let first = new_keys.len();
            new_keys.append(&keys.gather(&new));
            for at in first..new_keys.len() {
                if !index.insert(new_keys, at) {
                    staging.repeats.add(|| scalar(new_keys.key(at)));
                }
            }
        }
        Ok((Matched::Each(found), new))
    }

    fn null_key(&self, k: usize, row: usize) -> LoadError {
        LoadError::NullKey {
            column: self.schema.field(k).name().clone(),
            row,
        }
    }

    /// Applies a staged load as [`Table::load`] does.
    ///
    /// # Errors
    ///
    /// Returns an error if a key is repeated.
    ///
    /// # Panics
    ///
    /// Panics if `staging` was started by another table or before the table's
    /// last load, or refused a batch.
    pub fn load_staged(&mut self, staging: Staging) -> Result<(LoadReport, ChangeSet), LoadError> {
        self.check_staging(&staging);
        if let Some(k) = self.key_column {
            staging.repeats.check(self.schema.field(k).name())?;
        }

        // From here on nothing can fail.
        self.sorts.clear();
        self.filters.clear();
        self.load_version += 1;
        if staging.index.is_some() {
            self.index = staging.index;
        }
        for (column, staged) in self.columns.iter_mut().zip(&staging.batch) {
            if let Some(strings) = staged.dictionary() {
                column.intern_all(strings);
            }
        }
        let deleted: Vec<u32> = self
            .live
            .ones()
            .filter(|&slot| !staging.seen.get(slot))
            .map(narrow)
            .collect();
        let rows_of = |patches: &[Patch]| patches.iter().map(|p| p.rows).sum::<usize>();
        let mut report = LoadReport {
            rows: staging.rows,
            inserted: rows_of(&staging.inserts),
            updated: rows_of(&staging.updates),
            unchanged: 0,
            deleted: deleted.len(),
            nans_to_null: nans_by_name(&self.schema, &staging.nans),
            load_version: self.load_version,
        };
        report.unchanged = report.rows - report.inserted - report.updated;

        let replaced = report.updated + report.deleted;
        let mut rebuild = replaced > REPLACED_ROWS && replaced * REPLACED_SHARE > self.num_rows();
        let mut removed = RemovedRows::default();
        let mut added = Vec::new();
        if !rebuild {
            let updated = staging.updates.iter().flat_map(|patch| &patch.slots);
            added.extend(updated.clone().map(|&slot| slot as usize));
            let slots: Vec<u32> = updated.chain(&deleted).copied().collect();
            if !slots.is_empty() {
                removed.columns = self.columns.iter().map(|c| c.gather(&slots)).collect();
                removed.seq = slots.iter().map(|&s| self.seq(s as usize)).collect();
            }
        }
        // Each patch is freed once it is put, as the columns may grow after.
        for patch in staging.updates {
            for (c, values) in &patch.columns {
                self.columns[*c].put(patch.slots.iter().copied(), values);
            }
        }
        for &slot in &deleted {
            self.live.set(slot as usize, false);
            if let (Some(k), Some(index)) = (self.key_column, &mut self.index) {
                index.remove(&self.columns[k], slot as usize);
            }
        }
        self.free.extend(deleted);
        self.insert(
            staging.inserts,
            report.inserted,
            (!rebuild).then_some(&mut added),
        );
        self.trim();

        // A text column whose strings the live rows mostly no longer use, as a
        // reload of quote ids or timestamps sent as text leaves it, is recoded
        // with only the strings they use, so a dictionary holds at most about
        // twice the strings of its rows, whatever the loads before.
        for (c, column) in self.columns.iter_mut().enumerate() {
            if column.compact_text(&self.live) {
                rebuild = true;
                if self.key_column == Some(c) {
                    self.index = None;
                }
            }
            column.refresh_ranks();
        }
        if rebuild {
            removed = RemovedRows::default();
            added = Vec::new();
        }
        Ok((
            report,
            ChangeSet {
                load_version: self.load_version,
                removed,
                added,
                rebuild,
            },
        ))
    }

    /// Puts `count` new rows into the free slots, the lowest first, then into new
    /// ones past the last, and adds their slots to `added`.
    fn insert(&mut self, patches: Vec<Patch>, count: usize, added: Option<&mut Vec<usize>>) {
        if count == 0 {
            return;
        }
        self.free.sort_unstable();
        let old = self.live.len();
        let reused = count.min(self.free.len());
        let slots = old + count - reused;
        let taken: Vec<u32> = self
            .free
            .drain(..reused)
            .chain(narrow(old)..narrow(slots))
            .collect();
        if slots > old {
            for column in &mut self.columns {
                column.resize(slots);
            }
        }
        self.number(&taken);
        self.live.resize(slots);
        let mut from = 0;
        for patch in patches {
            let into = &taken[from..from + patch.rows];
            from += patch.rows;
            for (c, values) in &patch.columns {
                self.columns[*c].put(into.iter().copied(), values);
            }
        }
        for &slot in &taken {
            let slot = slot as usize;
            self.live.set(slot, true);
            if let (Some(k), Some(index)) = (self.key_column, &mut self.index) {
                index.insert(&self.columns[k], slot);
            }
        }
        if let Some(added) = added {
            added.extend(taken.iter().map(|&slot| slot as usize));
        }
    }

    /// Drops the slots past the last live one, so a table whose loads shrink
    /// gives their room back.
    fn trim(&mut self) {
        let mut slots = self.live.len();
        while slots > 0 && !self.live.get(slots - 1) {
            slots -= 1;
        }
        if slots == self.live.len() {
            return;
        }
        self.free.retain(|&slot| (slot as usize) < slots);
        self.live.resize(slots);
        if let Some(seq) = &mut self.seq {
            seq.truncate(slots);
        }
        for column in &mut self.columns {
            column.resize(slots);
        }
    }

    /// Makes room in each column for `rows` rows in all, those it holds
    /// included, as a first load that grows the table does once it knows, or can
    /// estimate, its size. A column that has room already is left as it is.
    pub fn reserve(&mut self, rows: usize) {
        for column in &mut self.columns {
            column.reserve(rows.saturating_sub(column.len()));
        }
    }

    /// Adds a record batch to a first load that the table shows as it arrives.
    ///
    /// The rows go straight into the table's columns, copied once, and are
    /// checked as they come: a null key, or a key that repeats one before it, is
    /// refused. While the keys only rise, as ids issued in order do, none can
    /// repeat, so no index is built until they stop rising, or until the next
    /// load needs one. The rows are not live until [`Table::publish`], so views
    /// see a batch only once it is published, all of it at once.
    ///
    /// # Errors
    ///
    /// Returns the errors [`Table::load`] does. The first load is then broken:
    /// the table refuses every batch and publish, and is dropped.
    ///
    /// # Panics
    ///
    /// Panics if the table holds a load that did not grow it this way, or
    /// refused a batch before.
    pub fn extend(&mut self, batch: &RecordBatch) -> Result<(), LoadError> {
        if self.growth.is_none() {
            assert!(
                self.load_version == 0 && self.columns.first().is_none_or(Column::is_empty),
                "only a first load grows a table"
            );
            self.growth = Some(Growth {
                rising: true,
                last: Key::Null,
                nans: vec![0; self.columns.len()],
                refused: false,
            });
        }
        let growth = self.growth.as_ref().expect("a growing table");
        assert!(!growth.refused, "a table that refused a batch is dropped");
        self.sorts.clear();
        self.filters.clear();
        let start = self.columns.first().map_or(0, Column::len);
        let extended = self.extend_columns(batch, start);
        if let Some(growth) = &mut self.growth {
            growth.refused = extended.is_err();
        }
        extended
    }

    fn extend_columns(&mut self, batch: &RecordBatch, start: usize) -> Result<(), LoadError> {
        let growth = self.growth.as_mut().expect("a growing table");
        for (i, array) in arrays_of(&self.schema, batch)?.into_iter().enumerate() {
            let name = self.schema.field(i).name();
            growth.nans[i] += self.columns[i].extend_from_arrow(name, array.as_ref())?;
        }
        // Ranks of the codes the published rows use stay as they were, so views
        // that read the table before the next publish sort as they did.
        for column in &mut self.columns {
            column.refresh_ranks();
        }
        self.check_grown_keys(start)
    }

    /// Checks the keys of the rows from `start` on, which a growing load added.
    fn check_grown_keys(&mut self, start: usize) -> Result<(), LoadError> {
        let Some(k) = self.key_column else {
            return Ok(());
        };
        let Self {
            columns,
            index,
            growth,
            schema,
            ..
        } = self;
        let growth = growth.as_mut().expect("a growing table");
        let column = &columns[k];
        let end = column.len();
        let name = schema.field(k).name();
        let null = |row| LoadError::NullKey {
            column: name.clone(),
            row,
        };
        let mut row = start;
        if growth.rising {
            while row < end {
                let key = column.key(row);
                if key == Key::Null {
                    return Err(null(row));
                }
                if row > 0 && !rises(growth.last, key) {
                    break;
                }
                growth.last = key;
                row += 1;
            }
            if row == end {
                return Ok(());
            }
            // The keys stopped rising: index the rows before, which cannot repeat,
            // and check the rest against them.
            growth.rising = false;
            let mut before = Bitmap::new();
            before.extend_ones(row);
            *index = Some(KeyIndex::of(column, &before));
        }
        let index = index.as_mut().expect("keys that do not rise are indexed");
        let mut repeats = Repeats::default();
        for row in row..end {
            if column.key(row) == Key::Null {
                return Err(null(row));
            }
            if !index.insert(column, row) {
                repeats.add(|| column.scalar(row));
            }
        }
        repeats.check(name)
    }

    /// Makes the rows [`Table::extend`] added since the last publish live, as the
    /// table's next load, and returns what changed: those rows, added. A first
    /// publish makes the table's first load even with no rows. Returns `None` if
    /// the table is not growing, or nothing was added since.
    ///
    /// # Panics
    ///
    /// Panics if the growing load refused a batch.
    pub fn publish(&mut self) -> Option<ChangeSet> {
        let growth = self.growth.as_ref()?;
        assert!(!growth.refused, "a table that refused a batch is dropped");
        let rows = self.columns.first().map_or(0, Column::len);
        let before = self.live.len();
        if rows == before && self.load_version > 0 {
            return None;
        }
        self.sorts.clear();
        self.filters.clear();
        self.live.extend_ones(rows - before);
        // A growing table starts empty, so each row's number is its slot.
        self.next_seq = rows as u64;
        self.load_version += 1;
        Some(ChangeSet {
            load_version: self.load_version,
            removed: RemovedRows::default(),
            added: (before..rows).collect(),
            rebuild: false,
        })
    }

    /// Per column, how many NaNs a growing load has turned to nulls so far.
    #[must_use]
    pub fn grown_nans(&self) -> Vec<(String, usize)> {
        self.growth
            .as_ref()
            .map_or_else(Vec::new, |growth| nans_by_name(&self.schema, &growth.nans))
    }

    /// Ends a first load that grew the table, once its last rows are published:
    /// later loads apply as diffs.
    ///
    /// # Panics
    ///
    /// Panics if rows are left unpublished.
    pub fn finish_growth(&mut self) {
        let rows = self.columns.first().map_or(0, Column::len);
        assert_eq!(
            rows,
            self.live.len(),
            "a growing load's last rows are published first"
        );
        self.growth = None;
        // Room made for rows that never came goes back to the allocator, which
        // shrinks each vector where it lies.
        for column in &mut self.columns {
            column.shrink_to_fit();
        }
    }
}

/// The columns whose NaNs became nulls, by name, with how many did.
fn nans_by_name(schema: &Schema, nans: &[usize]) -> Vec<(String, usize)> {
    let fields = schema.fields().iter().zip(nans);
    fields
        .filter(|(_, n)| **n > 0)
        .map(|(field, n)| (field.name().clone(), *n))
        .collect()
}

#[cfg(test)]
mod tests {
    use arrow_array::{ArrayRef, Int64Array, StringArray};
    use arrow_schema::DataType;
    use proptest::prelude::*;

    use super::*;
    use crate::types::Scalar;

    fn schema() -> Arc<Schema> {
        Arc::new(Schema::new(vec![
            Field::new("id", DataType::Int64, true),
            Field::new("name", DataType::Utf8, true),
        ]))
    }

    fn batch(ids: &[Option<i64>], names: &[Option<&str>]) -> RecordBatch {
        let columns: Vec<ArrayRef> = vec![
            Arc::new(Int64Array::from(ids.to_vec())),
            Arc::new(StringArray::from(names.to_vec())),
        ];
        RecordBatch::try_new(schema(), columns).unwrap()
    }

    fn keyed() -> Table {
        Table::new(
            &schema(),
            TableOptions {
                primary_key: Some("id".into()),
            },
        )
        .unwrap()
    }

    /// Each live slot's values, in slot order, with its sequence number.
    fn rows(table: &Table) -> Vec<(usize, u64, Scalar, Scalar)> {
        table
            .live_slots()
            .map(|slot| {
                (
                    slot,
                    table.seq(slot),
                    table.column(0).scalar(slot),
                    table.column(1).scalar(slot),
                )
            })
            .collect()
    }

    #[test]
    fn a_reload_without_a_key_is_a_diff_by_the_places_of_its_rows() {
        let mut table = Table::new(&schema(), TableOptions::default()).unwrap();
        table
            .load(&[batch(
                &[Some(1), Some(2), Some(3)],
                &[Some("a"), None, Some("b")],
            )])
            .unwrap();
        // The second row changes, across batches, and one follows the last.
        let (report, change) = table
            .load(&[
                batch(&[Some(1)], &[Some("a")]),
                batch(
                    &[Some(2), Some(3), Some(4)],
                    &[Some("c"), Some("b"), Some("a")],
                ),
            ])
            .unwrap();
        assert_eq!(
            report,
            LoadReport {
                rows: 4,
                inserted: 1,
                updated: 1,
                unchanged: 2,
                load_version: 2,
                ..LoadReport::default()
            }
        );
        assert_eq!((change.added, change.rebuild), (vec![1, 3], false));
        assert_eq!((change.removed.len(), change.removed.seq), (1, vec![1]));
        let text = |t: &str| Scalar::Utf8(t.into());
        assert_eq!(
            rows(&table),
            vec![
                (0, 0, Scalar::Int64(1), text("a")),
                (1, 1, Scalar::Int64(2), text("c")),
                (2, 2, Scalar::Int64(3), text("b")),
                (3, 3, Scalar::Int64(4), text("a")),
            ]
        );
        // Fewer rows leave no slots behind, and more follow them in order.
        let (report, _) = table.load(&[batch(&[Some(1)], &[Some("a")])]).unwrap();
        assert_eq!((report.unchanged, report.deleted), (1, 3));
        assert_eq!((table.num_slots(), table.free.len()), (1, 0));
        table
            .load(&[batch(&[Some(1), Some(9)], &[Some("a"), Some("z")])])
            .unwrap();
        assert_eq!(rows(&table)[1], (1, 4, Scalar::Int64(9), text("z")));
    }

    /// `count` rows whose ids and names are both distinct, from id `first`.
    fn many(first: i64, count: i64, name: &str) -> RecordBatch {
        let ids: Vec<Option<i64>> = (first..first + count).map(Some).collect();
        let names: Vec<String> = ids.iter().map(|i| format!("{name} {i:?}")).collect();
        let names: Vec<Option<&str>> = names.iter().map(|n| Some(n.as_str())).collect();
        batch(&ids, &names)
    }

    #[test]
    fn a_reload_holds_only_what_it_changes() {
        for key in [Some("id".to_owned()), None] {
            let mut table = Table::new(&schema(), TableOptions { primary_key: key }).unwrap();
            let loaded = many(0, 100_000, "row");
            table.load(std::slice::from_ref(&loaded)).unwrap();
            let held = table.heap_bytes();
            let slices = |of: &RecordBatch| -> Vec<RecordBatch> {
                (0..of.num_rows())
                    .step_by(1_000)
                    .map(|at| of.slice(at, 1_000.min(of.num_rows() - at)))
                    .collect()
            };
            // The same rows again: a batch's room, and a bit for each slot.
            let mut staging = table.staging();
            for slice in slices(&loaded) {
                table.stage(&mut staging, &slice).unwrap();
            }
            assert_eq!(staging.rows(), 100_000);
            assert!(staging.heap_bytes() < 40_000, "{}", staging.heap_bytes());
            let (report, change) = table.load_staged(staging).unwrap();
            assert_eq!(report.unchanged, 100_000);
            assert!(change.is_empty() && table.index.is_none());
            assert_eq!(table.heap_bytes(), held);
            // One batch's names change, and one row follows the last.
            let mut updated = slices(&loaded);
            updated[50] = batch(
                &(50_000..51_000).map(Some).collect::<Vec<_>>(),
                &[Some("new"); 1_000],
            );
            updated.push(many(100_000, 1, "row"));
            let (report, change) = table.load(&updated).unwrap();
            assert_eq!((report.updated, report.inserted), (1_000, 1));
            assert_eq!((change.removed.len(), change.added.len()), (1_000, 1_001));
            // The table has room for a few more rows, not for as many again.
            assert!(table.heap_bytes() < held * 5 / 4);
        }
    }

    #[test]
    fn a_reload_that_changes_a_quarter_of_the_rows_keeps_no_old_images() {
        let mut table = keyed();
        table.load(&[many(0, 40_000, "row")]).unwrap();
        let mixed = |changed: i64| {
            [
                many(0, changed, "new"),
                many(changed, 40_000 - changed, "row"),
            ]
        };
        let (_, change) = table.load(&mixed(10_000)).unwrap();
        assert_eq!((change.removed.len(), change.rebuild), (10_000, false));
        table.load(&[many(0, 40_000, "row")]).unwrap();
        let (report, change) = table.load(&mixed(10_001)).unwrap();
        assert_eq!(report.updated, 10_001);
        assert!(change.rebuild && change.removed.is_empty() && change.added.is_empty());
        assert!(!change.is_empty());
    }

    /// A table's rows, as a test states them: an id and a name.
    type Row = (i64, Option<u8>);

    fn table_rows() -> impl Strategy<Value = Vec<Row>> {
        prop::collection::vec((0..200i64, prop::option::of(0..30u8)), 0..150).prop_map(|rows| {
            let mut ids = FxHashSet::default();
            rows.into_iter().filter(|(id, _)| ids.insert(*id)).collect()
        })
    }

    fn batches_of(rows: &[Row], size: usize) -> Vec<RecordBatch> {
        rows.chunks(size)
            .map(|rows| {
                let ids: Vec<Option<i64>> = rows.iter().map(|r| Some(r.0)).collect();
                let names: Vec<Option<String>> =
                    rows.iter().map(|r| r.1.map(|n| format!("n{n}"))).collect();
                let names: Vec<Option<&str>> = names.iter().map(Option::as_deref).collect();
                batch(&ids, &names)
            })
            .collect()
    }

    fn row_of(id: Scalar, name: Scalar) -> (Scalar, Scalar) {
        (id, name)
    }

    fn sorted_rows(mut rows: Vec<(Scalar, Scalar)>) -> Vec<String> {
        rows.sort_by_key(|row| format!("{row:?}"));
        rows.iter().map(|row| format!("{row:?}")).collect()
    }

    proptest! {
        #![proptest_config(ProptestConfig::with_cases(400))]

        /// Loads of any rows after any others leave the table holding the last's,
        /// and each change turns the rows before it into the rows after.
        #[test]
        fn a_reload_leaves_the_rows_it_sent_and_its_change_says_how(
            key in prop_oneof![Just(None), Just(Some("id")), Just(Some("name"))],
            loads in prop::collection::vec((table_rows(), any::<prop::sample::Index>()), 1..6),
            alike in any::<bool>(),
            size in 1..150usize,
        ) {
            let options = TableOptions { primary_key: key.map(str::to_owned) };
            let mut table = Table::new(&schema(), options).unwrap();
            let mut last: Vec<Row> = Vec::new();
            for (sent, at) in loads {
                // Alike loads send the rows of the last in its order, but for a few
                // cut from it and a few new at its end.
                let mut sent = if alike && !last.is_empty() {
                    let cut = at.index(last.len());
                    let mut next = last.clone();
                    next.drain(cut..(cut + 3).min(next.len()));
                    let old: FxHashSet<i64> = last.iter().map(|r| r.0).collect();
                    next.extend(sent.into_iter().filter(|r| !old.contains(&r.0)).take(5));
                    next
                } else {
                    sent
                };
                if key == Some("name") {
                    let mut names = FxHashSet::default();
                    sent.retain(|r| r.1.is_some_and(|n| names.insert(n)));
                }
                let image = |table: &Table, slot: usize| {
                    row_of(table.column(0).scalar(slot), table.column(1).scalar(slot))
                };
                let before: Vec<_> = table.live_slots().map(|s| image(&table, s)).collect();
                let (report, change) = table.load(&batches_of(&sent, size)).unwrap();
                let now: Vec<_> = table.live_slots().map(|s| image(&table, s)).collect();
                let expected: Vec<_> = sent
                    .iter()
                    .map(|&(id, name)| {
                        let name = name.map_or(Scalar::Null, |n| Scalar::Utf8(format!("n{n}")));
                        row_of(Scalar::Int64(id), name)
                    })
                    .collect();
                if key.is_none() {
                    prop_assert_eq!(&now, &expected, "in the order they were sent");
                    prop_assert_eq!(table.num_slots(), sent.len());
                }
                prop_assert_eq!(sorted_rows(now.clone()), sorted_rows(expected));
                prop_assert_eq!(report.rows, sent.len());
                prop_assert_eq!(
                    before.len() + report.inserted,
                    sent.len() + report.deleted
                );
                // The change: the rows before, less those removed, and those added.
                let mut left = before;
                for row in 0..change.removed.len() {
                    let id = change.removed.columns[0].scalar(row);
                    let name = change.removed.columns[1].key(row);
                    let gone = row_of(id, table.column(1).key_to_scalar(name));
                    let place = left.iter().position(|r| *r == gone);
                    prop_assert!(place.is_some(), "{gone:?} was a row before");
                    left.remove(place.unwrap());
                }
                left.extend(change.added.iter().map(|&s| image(&table, s)));
                prop_assert_eq!(sorted_rows(left), sorted_rows(now));
                // What the next load relies on.
                let seqs: FxHashSet<u64> = table.live_slots().map(|s| table.seq(s)).collect();
                prop_assert_eq!(seqs.len(), sent.len());
                prop_assert_eq!(table.free.len(), table.num_slots() - table.num_rows());
                if let (Some(k), Some(index)) = (table.key_column, &table.index) {
                    prop_assert_eq!(index.0.len(), sent.len());
                    for slot in table.live_slots() {
                        let keys = table.column(k);
                        prop_assert_eq!(index.find(keys, keys.key(slot)), Some(slot));
                    }
                }
                last = sent;
            }
        }
    }

    #[test]
    fn a_first_load_fills_slots_in_row_order() {
        let mut table = keyed();
        let batches = [
            batch(&[Some(3), Some(1)], &[Some("c"), None]),
            batch(&[], &[]),
            batch(&[Some(2)], &[Some("a")]),
        ];
        let (report, change) = table.load(&batches).unwrap();
        assert_eq!(
            (report.rows, report.inserted, report.load_version),
            (3, 3, 1)
        );
        assert_eq!(change.added, vec![0, 1, 2]);
        assert!(change.removed.is_empty());
        let text = |t: &str| Scalar::Utf8(t.into());
        assert_eq!(
            rows(&table),
            vec![
                (0, 0, Scalar::Int64(3), text("c")),
                (1, 1, Scalar::Int64(1), Scalar::Null),
                (2, 2, Scalar::Int64(2), text("a")),
            ]
        );
        // The same rows again change nothing.
        let (report, change) = table.load(&batches).unwrap();
        assert_eq!(
            (report.unchanged, report.inserted, report.deleted),
            (3, 0, 0)
        );
        assert!(change.added.is_empty());
        // A new row takes the next slot and number, and a deleted row's slot the
        // next new one.
        let more = batch(&[Some(9)], &[Some("z")]);
        let (report, _) = table
            .load(&[batches[0].clone(), batches[2].clone(), more.clone()])
            .unwrap();
        assert_eq!(report.inserted, 1);
        assert_eq!(rows(&table)[3], (3, 3, Scalar::Int64(9), text("z")));
        let other = batch(&[Some(5)], &[Some("y")]);
        table.load(&[batches[0].clone(), other, more]).unwrap();
        assert_eq!(rows(&table)[2], (2, 4, Scalar::Int64(5), text("y")));
    }

    #[test]
    fn keys_are_indexed_by_the_first_load_that_looks_one_up() {
        let mut table = keyed();
        table
            .extend(&batch(
                &[Some(1), Some(5), Some(9)],
                &[Some("a"), Some("a"), None],
            ))
            .unwrap();
        table.publish();
        table.finish_growth();
        assert!(table.index.is_none(), "keys that rise repeat none");
        // The rows in the order of the last load are found without one.
        let same = batch(&[Some(1), Some(5), Some(9)], &[Some("a"), Some("b"), None]);
        let (report, _) = table.load(&[same]).unwrap();
        assert_eq!((report.unchanged, report.updated), (2, 1));
        assert!(table.index.is_none());
        // One that is not where the last load had it is looked up.
        let fewer = batch(
            &[Some(9), Some(1), Some(100)],
            &[None, Some("a"), Some("z")],
        );
        let (report, change) = table.load(&[fewer]).unwrap();
        assert_eq!(
            (report.unchanged, report.inserted, report.deleted),
            (2, 1, 1)
        );
        assert_eq!(change.added, vec![1], "the deleted row's slot");
        assert_eq!(table.index.as_ref().unwrap().0.len(), 3);
    }

    /// Grows `table` by `batches`, publishing after the batches at `publish_after`
    /// and at the end, and returns each change's added slots.
    fn grow(
        table: &mut Table,
        batches: &[RecordBatch],
        publish_after: &[usize],
    ) -> Vec<Vec<usize>> {
        let mut added = Vec::new();
        for (i, batch) in batches.iter().enumerate() {
            table.extend(batch).unwrap();
            if publish_after.contains(&i) {
                added.extend(table.publish().map(|c| c.added));
            }
        }
        added.extend(table.publish().map(|c| c.added));
        table.finish_growth();
        added
    }

    #[test]
    fn a_first_load_that_grows_a_batch_at_a_time_ends_as_one_loaded_whole() {
        let batches = [
            batch(&[Some(3), Some(1)], &[Some("c"), None]),
            batch(&[], &[]),
            batch(&[Some(2), Some(7)], &[Some("a"), Some("B")]),
            batch(&[Some(8)], &[Some("b")]),
        ];
        let mut whole = keyed();
        whole.load(&batches).unwrap();
        let mut grown = keyed();
        grown.reserve(5);
        assert_eq!(
            grow(&mut grown, &batches, &[0, 1]),
            vec![vec![0, 1], vec![2, 3, 4]]
        );
        assert_eq!(rows(&grown), rows(&whole));
        assert_eq!(grown.load_version(), 2);
        // The keys do not rise, so they were indexed as they came.
        assert!(grown.index.is_some());
        let (report, _) = grown.load(&batches).unwrap();
        assert_eq!((report.unchanged, report.inserted), (5, 0));
        // Text sorts by ranks refreshed as each batch came.
        let names = grown.column(1);
        let mut by_name: Vec<usize> = grown.live_slots().collect();
        by_name.sort_by(|&a, &b| names.cmp_keys(names.key(a), names.key(b)));
        let text: Vec<Scalar> = by_name.iter().map(|&s| names.scalar(s)).collect();
        let t = |x: &str| Scalar::Utf8(x.into());
        assert_eq!(text, vec![t("a"), t("B"), t("b"), t("c"), Scalar::Null]);
    }

    #[test]
    fn rows_a_growing_load_adds_are_not_live_until_published() {
        let mut table = keyed();
        table
            .extend(&batch(&[Some(1), Some(2)], &[Some("a"), Some("b")]))
            .unwrap();
        assert_eq!((table.num_rows(), table.load_version()), (0, 0));
        let change = table.publish().unwrap();
        assert_eq!((change.added, change.load_version), (vec![0, 1], 1));
        assert!(table.publish().is_none());
        table.extend(&batch(&[Some(3)], &[Some("z")])).unwrap();
        assert_eq!(table.num_rows(), 2);
        assert_eq!(table.publish().unwrap().added, vec![2]);
        assert_eq!(table.num_rows(), 3);
        // Ids that only rise across batches build no index.
        assert!(table.index.is_none());
        table.finish_growth();
        let (report, _) = table
            .load(&[batch(&[Some(2), Some(4)], &[Some("b"), Some("d")])])
            .unwrap();
        assert_eq!(
            (report.unchanged, report.inserted, report.deleted),
            (1, 1, 2)
        );
        // An empty first load publishes the table's first load.
        let mut empty = keyed();
        assert!(empty.publish().is_none());
        empty.extend(&batch(&[], &[])).unwrap();
        assert_eq!(empty.publish().map(|c| c.load_version), Some(1));
    }

    #[test]
    fn a_growing_load_refuses_a_key_that_repeats_one_from_an_earlier_batch() {
        let mut table = keyed();
        table
            .extend(&batch(&[Some(1), Some(5)], &[None, None]))
            .unwrap();
        table.publish();
        // Rising until 3, then indexed, and 5 repeats.
        let error = table
            .extend(&batch(&[Some(9), Some(3), Some(5), Some(5)], &[None; 4]))
            .unwrap_err();
        assert_eq!(
            error,
            LoadError::DuplicateKeys {
                column: "id".into(),
                count: 2,
                examples: vec!["Int64(5)".into(), "Int64(5)".into()],
            }
        );
        let mut nulls = keyed();
        nulls.extend(&batch(&[Some(1)], &[None])).unwrap();
        let error = nulls
            .extend(&batch(&[Some(2), None], &[None, None]))
            .unwrap_err();
        assert_eq!(
            error,
            LoadError::NullKey {
                column: "id".into(),
                row: 2
            }
        );
        // Text keys rise while each row's text is new.
        let mut text = Table::new(
            &schema(),
            TableOptions {
                primary_key: Some("name".into()),
            },
        )
        .unwrap();
        text.extend(&batch(&[None, None], &[Some("b"), Some("a")]))
            .unwrap();
        let error = text.extend(&batch(&[None], &[Some("b")])).unwrap_err();
        assert!(
            matches!(error, LoadError::DuplicateKeys { count: 1, .. }),
            "{error:?}"
        );
    }

    #[test]
    #[should_panic(expected = "a table that refused a batch is dropped")]
    fn a_growing_load_that_refused_a_batch_takes_no_more() {
        let mut table = keyed();
        let _ = table.extend(&batch(&[None], &[None]));
        let _ = table.extend(&batch(&[Some(1)], &[None]));
    }

    #[test]
    fn an_empty_first_load_leaves_an_empty_table_that_loads_later() {
        let mut table = keyed();
        let (report, change) = table.load(&[]).unwrap();
        assert_eq!(
            (report.rows, table.num_rows(), change.load_version),
            (0, 0, 1)
        );
        table.load(&[batch(&[], &[])]).unwrap();
        table.load(&[batch(&[Some(1)], &[Some("a")])]).unwrap();
        assert_eq!(table.num_rows(), 1);
        assert_eq!(table.load_version(), 3);
    }

    #[test]
    fn a_first_load_with_a_null_or_repeated_key_is_refused_and_leaves_the_table_empty() {
        let mut table = keyed();
        let null = table
            .load(&[batch(&[Some(1)], &[None]), batch(&[None], &[None])])
            .unwrap_err();
        assert_eq!(
            null,
            LoadError::NullKey {
                column: "id".into(),
                row: 1
            }
        );
        let repeated = table
            .load(&[
                batch(&[Some(1), Some(2)], &[None, None]),
                batch(&[Some(2), Some(1), Some(2)], &[None, None, None]),
            ])
            .unwrap_err();
        assert_eq!(
            repeated.to_string(),
            "column id has 3 duplicate primary keys, for example [\"Int64(2)\", \"Int64(1)\", \"Int64(2)\"]"
        );
        assert_eq!((table.num_slots(), table.load_version()), (0, 0));
    }

    #[test]
    fn a_keyed_reload_refused_in_its_last_batch_keeps_the_old_table() {
        let mut table = keyed();
        table
            .load(&[batch(&[Some(1), Some(2)], &[Some("a"), Some("b")])])
            .unwrap();
        let before = rows(&table);
        // The second batch repeats a key of the first.
        let repeated = [
            batch(&[Some(5), Some(2)], &[Some("x"), Some("y")]),
            batch(&[Some(5)], &[Some("z")]),
        ];
        assert!(matches!(
            table.load(&repeated),
            Err(LoadError::DuplicateKeys { count: 1, .. })
        ));
        // The second batch's column has another type.
        let other = Arc::new(Schema::new(vec![
            Field::new("id", DataType::Utf8, true),
            Field::new("name", DataType::Utf8, true),
        ]));
        let retyped = RecordBatch::try_new(
            other,
            vec![
                Arc::new(StringArray::from(vec!["7"])),
                Arc::new(StringArray::from(vec!["q"])),
            ],
        )
        .unwrap();
        let mut staging = table.staging();
        table
            .stage(
                &mut staging,
                &batch(&[Some(1), Some(3)], &[Some("c"), None]),
            )
            .unwrap();
        assert!(matches!(
            table.stage(&mut staging, &retyped),
            Err(LoadError::TypeChanged { .. })
        ));
        let applied = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let _ = table.clone().load_staged(staging);
        }));
        assert!(applied.is_err(), "a refused staging cannot be applied");
        assert_eq!(rows(&table), before);
        assert_eq!(table.load_version(), 1);
        assert_eq!(table.column(1).dictionary().unwrap().len(), 2);
    }

    #[test]
    #[should_panic(expected = "a staged load applies to the table that started it")]
    fn a_staging_belongs_to_its_table() {
        let staging = keyed().staging();
        let _ = keyed().load_staged(staging);
    }

    #[test]
    #[should_panic(expected = "before its next load")]
    fn a_staging_is_applied_before_the_tables_next_load() {
        let mut table = keyed();
        let staging = table.staging();
        table.load(&[]).unwrap();
        let _ = table.load_staged(staging);
    }
}
