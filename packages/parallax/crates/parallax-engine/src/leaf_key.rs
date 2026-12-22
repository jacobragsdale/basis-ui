//! A row's leaf key packed into one integer.
//!
//! A pivot aggregates each row into the cell of its leaf key: its values in the
//! group and split columns. Built as a boxed slice of [`Key`]s, that key is
//! allocated, hashed key by key and compared slice by slice for every row. When
//! every leaf column is text, boolean, a date or an integer, its values are small
//! numbers or lie in a range, so the whole key packs into one `u64` in mixed
//! radix: each column a digit, 0 for null, then one more than a text value's
//! dictionary code, than false as 0 and true as 1, or than how far a date or an
//! integer is above the column's least. Rows then hash and compare one integer,
//! and the slice is built once for each cell. The first column is the most
//! significant digit, and each digit orders its values as [`crate::view`]'s
//! arrangement does, so packed keys sort as their slices do.

use crate::bitmap::Bitmap;
use crate::codes::TextCodes;
use crate::column::Values;
use crate::table::Table;
use crate::types::Key;

/// One leaf column's digit: its values, and how many digits they can take.
struct Digit<'a> {
    values: Digits<'a>,
    valid: &'a Bitmap,
    radix: u64,
}

/// Where a digit's values are, with the least of those it counts from.
enum Digits<'a> {
    Byte(&'a [u8]),
    Short(&'a [u16]),
    Word(&'a [u32]),
    Bool(&'a [bool]),
    Date(&'a [i32], i32),
    Int(&'a [i64], i64),
}

impl<'a> Digit<'a> {
    /// The digit of `values`, or `None` for a type that takes none, or integers
    /// too far apart for a `u64`.
    fn new(values: &'a Values, valid: &'a Bitmap) -> Option<Self> {
        // A null's or a freed slot's value may widen the range, never narrow it.
        let (values, most) = match values {
            Values::Utf8 { codes, dictionary } => {
                let codes = match codes {
                    TextCodes::Byte(codes) => Digits::Byte(codes),
                    TextCodes::Short(codes) => Digits::Short(codes),
                    TextCodes::Word(codes) => Digits::Word(codes),
                };
                (codes, u64::try_from(dictionary.len()).ok()?)
            }
            Values::Boolean(values) => (Digits::Bool(values), 2),
            Values::Date32(values) => {
                let least = values.iter().min().copied().unwrap_or(0);
                let greatest = values.iter().max().copied().unwrap_or(0);
                let most = u64::from(greatest.abs_diff(least)) + 1;
                (Digits::Date(values, least), most)
            }
            Values::Int64(values) => {
                let least = values.iter().min().copied().unwrap_or(0);
                let greatest = values.iter().max().copied().unwrap_or(0);
                let most = greatest.abs_diff(least).checked_add(1)?;
                (Digits::Int(values, least), most)
            }
            _ => return None,
        };
        Some(Self {
            values,
            valid,
            radix: most.checked_add(1)?,
        })
    }

    #[inline]
    fn of(&self, slot: usize) -> u64 {
        if !self.valid.get(slot) {
            return 0;
        }
        1 + match self.values {
            Digits::Byte(codes) => u64::from(codes[slot]),
            Digits::Short(codes) => u64::from(codes[slot]),
            Digits::Word(codes) => u64::from(codes[slot]),
            Digits::Bool(values) => u64::from(values[slot]),
            Digits::Date(values, least) => u64::from(values[slot].abs_diff(least)),
            Digits::Int(values, least) => values[slot].abs_diff(least),
        }
    }

    fn key(&self, digit: u64) -> Key {
        let Some(above) = digit.checked_sub(1) else {
            return Key::Null;
        };
        // A digit came from a value of the column, so it converts back.
        match self.values {
            Digits::Byte(_) | Digits::Short(_) | Digits::Word(_) => Key::Str(above as u32),
            Digits::Bool(_) => Key::Bool(above == 1),
            Digits::Date(_, least) => Key::Date(least.wrapping_add_unsigned(above as u32)),
            Digits::Int(_, least) => Key::Int(least.wrapping_add_unsigned(above)),
        }
    }
}

/// Packs and unpacks the leaf keys of a table's rows over some columns.
pub(crate) struct LeafKeyer<'a> {
    digits: Vec<Digit<'a>>,
}

impl<'a> LeafKeyer<'a> {
    /// A keyer for `columns` of `table`, or `None` if a column is of another
    /// type, or their values together are too many for a `u64`.
    pub(crate) fn new(table: &'a Table, columns: &[usize]) -> Option<Self> {
        let mut digits = Vec::with_capacity(columns.len());
        let mut span: u64 = 1;
        for &c in columns {
            let column = table.column(c);
            let digit = Digit::new(&column.values, &column.valid)?;
            span = span.checked_mul(digit.radix)?;
            digits.push(digit);
        }
        Some(Self { digits })
    }

    /// The packed key of `slot`.
    #[inline]
    pub(crate) fn pack(&self, slot: usize) -> u64 {
        self.digits
            .iter()
            .fold(0, |packed, digit| packed * digit.radix + digit.of(slot))
    }

    /// The keys a packed key stands for, column by column.
    #[cfg(test)]
    pub(crate) fn unpack(&self, packed: u64) -> Box<[Key]> {
        let mut keys = Vec::new();
        self.unpack_into(packed, &mut keys);
        keys.into_boxed_slice()
    }

    /// Writes the keys a packed key stands for into `keys`, column by column,
    /// reusing its room.
    pub(crate) fn unpack_into(&self, mut packed: u64, keys: &mut Vec<Key>) {
        keys.clear();
        keys.resize(self.digits.len(), Key::Null);
        for (key, digit) in keys.iter_mut().zip(&self.digits).rev() {
            *key = digit.key(packed % digit.radix);
            packed /= digit.radix;
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use arrow_array::{
        ArrayRef, BooleanArray, Date32Array, Float64Array, Int64Array, RecordBatch, StringArray,
    };
    use arrow_schema::{DataType, Field, Schema};

    use super::*;
    use crate::table::TableOptions;
    use crate::view::arrangement;

    fn table() -> Table {
        let schema = Arc::new(Schema::new(vec![
            Field::new("fund", DataType::Utf8, true),
            Field::new("long", DataType::Boolean, true),
            Field::new("ticker", DataType::Utf8, true),
            Field::new("n", DataType::Int64, true),
            Field::new("maturity", DataType::Date32, true),
            Field::new("id", DataType::Int64, true),
            Field::new("price", DataType::Float64, true),
        ]));
        let funds = [
            Some("b"),
            None,
            Some("a"),
            Some("b"),
            Some(""),
            Some("a"),
            None,
            Some("c"),
        ];
        let longs = [
            Some(true),
            Some(false),
            None,
            Some(true),
            Some(false),
            None,
            Some(true),
            Some(false),
        ];
        let tickers = [
            Some("X"),
            Some("Y"),
            Some("X"),
            None,
            Some("Z"),
            Some("Y"),
            Some("X"),
            Some("Z"),
        ];
        let columns: Vec<ArrayRef> = vec![
            Arc::new(StringArray::from(funds.to_vec())),
            Arc::new(BooleanArray::from(longs.to_vec())),
            Arc::new(StringArray::from(tickers.to_vec())),
            Arc::new(Int64Array::from(vec![
                Some(-3),
                Some(7),
                None,
                Some(0),
                Some(7),
                Some(-3),
                Some(2),
                None,
            ])),
            Arc::new(Date32Array::from(vec![
                Some(20_000),
                Some(-1),
                Some(31_000),
                None,
                Some(20_000),
                Some(0),
                None,
                Some(20_001),
            ])),
            Arc::new(Int64Array::from(vec![
                Some(i64::MIN),
                Some(i64::MAX),
                None,
                Some(0),
                Some(1),
                Some(2),
                Some(3),
                Some(4),
            ])),
            Arc::new(Float64Array::from(vec![Some(1.0); 8])),
        ];
        let batch = RecordBatch::try_new(schema.clone(), columns).expect("a batch");
        let mut table = Table::new(&schema, TableOptions::default()).expect("a table");
        table.load(&[batch]).expect("a load");
        table
    }

    /// The keys of `slot` over `columns`, as a pivot builds them.
    fn keys(table: &Table, columns: &[usize], slot: usize) -> Vec<Key> {
        columns.iter().map(|&c| table.column(c).key(slot)).collect()
    }

    #[test]
    fn packs_keys_and_unpacks_them_to_the_same_keys() {
        let table = table();
        let columns = [3, 0, 4, 1, 2];
        let keyer = LeafKeyer::new(&table, &columns).expect("they pack");
        for slot in table.live_slots() {
            assert_eq!(
                &*keyer.unpack(keyer.pack(slot)),
                keys(&table, &columns, slot)
            );
        }
    }

    #[test]
    fn packed_keys_sort_as_the_keys_do_column_by_column() {
        let table = table();
        let columns = [3, 0, 4, 1, 2];
        let keyer = LeafKeyer::new(&table, &columns).expect("they pack");
        let slots: Vec<usize> = table.live_slots().collect();
        for &a in &slots {
            for &b in &slots {
                let arranged = |slot| {
                    keys(&table, &columns, slot)
                        .iter()
                        .map(arrangement)
                        .collect::<Vec<_>>()
                };
                assert_eq!(
                    keyer.pack(a).cmp(&keyer.pack(b)),
                    arranged(a).cmp(&arranged(b)),
                    "slots {a} and {b}",
                );
            }
        }
    }

    #[test]
    fn packs_no_other_type_and_no_integers_too_far_apart() {
        let table = table();
        assert!(LeafKeyer::new(&table, &[0, 6]).is_none());
        assert!(LeafKeyer::new(&table, &[5]).is_none());
        assert!(LeafKeyer::new(&table, &[0, 5]).is_none());
    }
}
