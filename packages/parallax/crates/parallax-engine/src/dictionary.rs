//! String dictionaries with a deterministic sort order.
//!
//! Text sorts case-insensitively, with byte order breaking ties, and with no locale
//! involved: the order is the same on every machine. Each code has a rank in that
//! order, so sorting and grouping compare integers.

use std::cmp::Ordering;
use std::hash::BuildHasher;

use hashbrown::HashTable;
use rustc_hash::FxBuildHasher;

/// Interned strings for one column.
///
/// The strings lie end to end in one buffer, and again in lower case in
/// another, each found by where it ends, so a string costs its bytes and a
/// word or two, not a box of its own for each copy. A string whose lower case
/// is itself is not held twice. The lookup holds only codes, compared by the
/// strings they name.
#[derive(Clone, Debug, Default)]
pub struct Dictionary {
    /// Every string, end to end.
    text: String,
    /// Where each string ends in `text`.
    ends: Vec<usize>,
    /// Each string in lower case that differs from it, end to end.
    folded: String,
    /// Where each string's lower case ends in `folded`: where the one before
    /// ends, for a string that is its own lower case.
    folded_ends: Vec<usize>,
    /// The codes, by their strings' hashes, each with where its string lies,
    /// so that a probe compares bytes without reading `ends`.
    lookup: HashTable<Entry>,
    /// The codes ranked so far, in text order.
    sorted: Vec<u32>,
    ranks: Vec<u32>,
    ranks_stale: bool,
}

/// A string's code in the lookup, and where the string lies in the text.
#[derive(Clone, Copy, Debug)]
struct Entry {
    start: usize,
    len: u32,
    code: u32,
}

impl Entry {
    fn end(&self) -> usize {
        self.start + self.len as usize
    }

    fn of<'t>(&self, text: &'t str) -> &'t str {
        &text[self.start..self.end()]
    }
}

/// Compares two strings in the engine's text order.
#[must_use]
pub fn collate(a: &str, b: &str) -> Ordering {
    let fold = |s: &str| s.to_lowercase();
    fold(a).cmp(&fold(b)).then_with(|| a.cmp(b))
}

/// The string `code` names, of strings lying end to end in `text`.
fn slice<'t>(text: &'t str, ends: &[usize], code: u32) -> &'t str {
    let code = code as usize;
    let start = code.checked_sub(1).map_or(0, |before| ends[before]);
    &text[start..ends[code]]
}

fn hash(value: &str) -> u64 {
    FxBuildHasher.hash_one(value)
}

impl Dictionary {
    /// Returns an empty dictionary.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// About how many bytes of the heap the dictionary holds.
    #[must_use]
    pub fn heap_bytes(&self) -> usize {
        use std::mem::size_of;
        // An entry of the lookup is an entry and a control byte.
        let text = self.text.capacity() + self.folded.capacity();
        let ends = size_of::<usize>() * (self.ends.capacity() + self.folded_ends.capacity());
        text + ends
            + (size_of::<Entry>() + 1) * self.lookup.capacity()
            + 4 * (self.sorted.capacity() + self.ranks.capacity())
    }

    /// Gives back room made for strings that never came.
    pub(crate) fn shrink_to_fit(&mut self) {
        self.text.shrink_to_fit();
        self.ends.shrink_to_fit();
        self.folded.shrink_to_fit();
        self.folded_ends.shrink_to_fit();
        let Self { text, lookup, .. } = self;
        lookup.shrink_to_fit(|entry| hash(entry.of(text)));
    }

    /// Returns the number of distinct strings.
    #[must_use]
    pub fn len(&self) -> usize {
        self.ends.len()
    }

    /// Returns `true` if no string has been interned.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.ends.is_empty()
    }

    /// Returns the code for `value`, interning it if needed.
    ///
    /// # Panics
    ///
    /// Panics if more than `u32::MAX` distinct strings are interned, or one
    /// string is 4 GiB or longer.
    pub fn intern(&mut self, value: &str) -> u32 {
        let hashed = hash(value);
        if let Some(entry) = self.find(hashed, value) {
            return entry.code;
        }
        let code = u32::try_from(self.ends.len()).expect("fewer than 2^32 distinct strings");
        let start = self.text.len();
        self.text.push_str(value);
        self.ends.push(self.text.len());
        // A string with no upper case letters is its own lower case.
        let lower = value.to_lowercase();
        if lower != value {
            self.folded.push_str(&lower);
        }
        self.folded_ends.push(self.folded.len());
        let entry = Entry {
            start,
            len: u32::try_from(value.len()).expect("a string shorter than 4 GiB"),
            code,
        };
        let Self { text, lookup, .. } = self;
        lookup.insert_unique(hashed, entry, |entry| hash(entry.of(text)));
        self.ranks_stale = true;
        code
    }

    /// The entry of `value`, whose hash is `hashed`, compared byte for byte: a
    /// string's bytes need no check that it starts and ends on characters.
    fn find(&self, hashed: u64, value: &str) -> Option<&Entry> {
        let text = self.text.as_bytes();
        let value = value.as_bytes();
        self.lookup.find(hashed, |entry| {
            entry.len as usize == value.len() && text.get(entry.start..entry.end()) == Some(value)
        })
    }

    /// Returns the code for `value` without interning it.
    #[must_use]
    pub fn code(&self, value: &str) -> Option<u32> {
        self.find(hash(value), value).map(|entry| entry.code)
    }

    /// Returns the string for `code`.
    ///
    /// # Panics
    ///
    /// Panics if no string has `code`.
    #[must_use]
    pub fn get(&self, code: u32) -> &str {
        slice(&self.text, &self.ends, code)
    }

    /// Returns the string for `code` in lower case, as text order and text
    /// matching compare it.
    ///
    /// # Panics
    ///
    /// Panics if no string has `code`.
    #[must_use]
    pub fn folded(&self, code: u32) -> &str {
        let folded = slice(&self.folded, &self.folded_ends, code);
        // Only the empty string is held as an empty lower case, which a
        // string that is its own lower case is held as too.
        if folded.is_empty() {
            self.get(code)
        } else {
            folded
        }
    }

    /// Recomputes ranks after new strings were interned. Only the new strings
    /// are sorted, then merged into the order of those ranked before, so a load
    /// that arrives a batch at a time ranks each string once.
    pub fn refresh_ranks(&mut self) {
        if !self.ranks_stale && self.ranks.len() == self.len() {
            return;
        }
        let order = |a: u32, b: u32| {
            self.folded(a)
                .cmp(self.folded(b))
                .then_with(|| self.get(a).cmp(self.get(b)))
        };
        let mut new: Vec<u32> = (self.sorted.len() as u32..self.len() as u32).collect();
        new.sort_unstable_by(|&a, &b| order(a, b));
        let mut sorted = Vec::with_capacity(self.len());
        let (mut old, mut new) = (self.sorted.iter().peekable(), new.into_iter().peekable());
        while let (Some(&&a), Some(&b)) = (old.peek(), new.peek()) {
            if order(a, b) == Ordering::Greater {
                sorted.push(b);
                new.next();
            } else {
                sorted.push(a);
                old.next();
            }
        }
        sorted.extend(old.copied());
        sorted.extend(new);
        self.ranks = vec![0; self.len()];
        for (rank, &code) in sorted.iter().enumerate() {
            self.ranks[code as usize] = rank as u32;
        }
        self.sorted = sorted;
        self.ranks_stale = false;
    }

    /// Returns the position of `code` in text order.
    ///
    /// # Panics
    ///
    /// Panics if ranks are stale; call [`Dictionary::refresh_ranks`] after interning.
    #[must_use]
    pub fn rank(&self, code: u32) -> u32 {
        assert!(!self.ranks_stale, "dictionary ranks are stale");
        self.ranks[code as usize]
    }
}

#[cfg(test)]
mod tests {
    use rustc_hash::FxHashMap;

    use super::*;

    #[test]
    fn ranks_follow_case_insensitive_order_with_byte_tie_breaks() {
        let mut d = Dictionary::new();
        let words = [
            "beta",
            "Alpha",
            "alpha",
            "ALPHA",
            "Gamma",
            "",
            "e\u{301}cole",
            "\u{e9}cole",
        ];
        let codes: Vec<u32> = words.iter().map(|w| d.intern(w)).collect();
        d.refresh_ranks();
        let mut sorted: Vec<&str> = words.to_vec();
        sorted.sort_by(|a, b| collate(a, b));
        let mut by_rank: Vec<(u32, &str)> = codes.iter().map(|&c| (d.rank(c), d.get(c))).collect();
        by_rank.sort_unstable();
        let ranked: Vec<&str> = by_rank.into_iter().map(|(_, s)| s).collect();
        assert_eq!(ranked, sorted);
        assert_eq!(&sorted[..4], &["", "ALPHA", "Alpha", "alpha"]);
    }

    #[test]
    fn ranks_refreshed_as_strings_arrive_match_ranks_refreshed_once() {
        let words: Vec<String> = (0..500)
            .map(|i| format!("{}{}", ["b", "A", "a", "C", ""][i % 5], (i * 7919) % 211))
            .collect();
        let mut once = Dictionary::new();
        let mut arriving = Dictionary::new();
        for (i, word) in words.iter().enumerate() {
            once.intern(word);
            arriving.intern(word);
            if i % 37 == 0 {
                arriving.refresh_ranks();
            }
        }
        once.refresh_ranks();
        arriving.refresh_ranks();
        let ranks = |d: &Dictionary| (0..d.len() as u32).map(|c| d.rank(c)).collect::<Vec<_>>();
        assert_eq!(ranks(&arriving), ranks(&once));
    }

    #[test]
    fn strings_held_end_to_end_read_back_as_boxed_ones_did() {
        // As the dictionary held them before: a box for each string and its
        // lower case, and a map from string to code.
        let mut boxed: Vec<(Box<str>, Box<str>)> = Vec::new();
        let mut lookup: FxHashMap<Box<str>, u32> = FxHashMap::default();
        let mut d = Dictionary::new();
        let pieces = [
            "", "a", "A", "ΣΑΣ", "σας", "é", "E\u{301}", "İ", "ß", "ẞ", "Desk 7", "x\0y", "😀",
        ];
        let mut seed = 0x9e37_79b9_7f4a_7c15_u64;
        let mut next = |below: usize| {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            (seed % below as u64) as usize
        };
        for _ in 0..5_000 {
            let value: String = (0..next(4)).map(|_| pieces[next(pieces.len())]).collect();
            let expected = *lookup.entry(value.as_str().into()).or_insert_with(|| {
                boxed.push((value.as_str().into(), value.to_lowercase().into()));
                boxed.len() as u32 - 1
            });
            assert_eq!(d.intern(&value), expected);
            assert_eq!(d.code(&value), Some(expected));
        }
        assert_eq!(d.len(), boxed.len());
        for (code, (value, folded)) in boxed.iter().enumerate() {
            assert_eq!(d.get(code as u32), &**value);
            assert_eq!(d.folded(code as u32), &**folded);
        }
        assert_eq!(d.code("never interned"), None);
        d.shrink_to_fit();
        assert_eq!(d.code(&boxed[7].0), Some(7));
        d.refresh_ranks();
        let mut by_rank: Vec<u32> = (0..d.len() as u32).collect();
        by_rank.sort_by_key(|&c| d.rank(c));
        let mut sorted: Vec<u32> = (0..d.len() as u32).collect();
        sorted.sort_by(|&a, &b| {
            let ((va, fa), (vb, fb)) = (&boxed[a as usize], &boxed[b as usize]);
            fa.cmp(fb).then_with(|| va.cmp(vb))
        });
        assert_eq!(by_rank, sorted);
    }

    #[test]
    fn interning_is_idempotent_and_distinguishes_lookalikes() {
        let mut d = Dictionary::new();
        let a = d.intern("e\u{301}cole");
        let b = d.intern("\u{e9}cole");
        assert_ne!(
            a, b,
            "combining and precomposed forms are different strings"
        );
        assert_eq!(d.intern("e\u{301}cole"), a);
        assert_eq!(d.code("NULL"), None);
        assert_eq!(d.len(), 2);
    }
}
