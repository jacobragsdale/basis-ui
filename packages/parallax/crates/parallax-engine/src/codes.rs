//! A text column's dictionary codes, in the narrowest integers that hold them.
//!
//! Most text columns hold a few names over and over: a fund, a currency, a
//! rating. A byte codes 256 strings, so such a column takes a quarter of the
//! memory that words would, and a scan of it reads a quarter of the bytes.

/// The code of each slot. It widens as its column's dictionary grows, and holds
/// 0 for a null.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum TextCodes {
    Byte(Vec<u8>),
    Short(Vec<u16>),
    Word(Vec<u32>),
}

/// Runs `$body` with `$codes` the vector of codes, whatever their width, which
/// `$body` may name as the type `Code`.
macro_rules! each_width {
    ($value:expr, $codes:ident => $body:expr) => {
        match $value {
            $crate::codes::TextCodes::Byte($codes) => {
                #[allow(dead_code)]
                type Code = u8;
                $body
            }
            $crate::codes::TextCodes::Short($codes) => {
                #[allow(dead_code)]
                type Code = u16;
                $body
            }
            $crate::codes::TextCodes::Word($codes) => {
                #[allow(dead_code)]
                type Code = u32;
                $body
            }
        }
    };
}
pub(crate) use each_width;

impl TextCodes {
    /// No codes, held in bytes.
    pub(crate) const fn new() -> Self {
        Self::Byte(Vec::new())
    }

    /// No codes, held in words, which any code fits.
    pub(crate) const fn words() -> Self {
        Self::Word(Vec::new())
    }

    /// The codes `codes` gives, of a dictionary of `strings`.
    pub(crate) fn of(strings: usize, codes: impl Iterator<Item = u32>) -> Self {
        let mut all = Self::new();
        all.fit(strings);
        each_width!(&mut all, all => all.extend(codes.map(|code| code as Code)));
        all
    }

    /// Widens the codes, if need be, to hold those of a dictionary of `strings`,
    /// keeping the room made for more.
    pub(crate) fn fit(&mut self, strings: usize) {
        fn wider<A: Copy, B: From<A>>(codes: &Vec<A>) -> Vec<B> {
            let mut wider = Vec::with_capacity(codes.capacity());
            wider.extend(codes.iter().map(|&code| B::from(code)));
            wider
        }
        *self = match self {
            Self::Byte(codes) if strings > 1 << 16 => Self::Word(wider(codes)),
            Self::Byte(codes) if strings > 1 << 8 => Self::Short(wider(codes)),
            Self::Short(codes) if strings > 1 << 16 => Self::Word(wider(codes)),
            _ => return,
        };
    }

    /// Appends `codes`, of a dictionary of `strings`.
    pub(crate) fn extend(&mut self, codes: &[u32], strings: usize) {
        self.fit(strings);
        each_width!(self, all => all.extend(codes.iter().map(|&code| code as Code)));
    }

    #[inline]
    pub(crate) fn get(&self, slot: usize) -> u32 {
        each_width!(self, codes => word(codes[slot]))
    }

    /// Puts each of `codes` into the slot `slots` gives.
    pub(crate) fn put(&mut self, slots: impl Iterator<Item = u32>, codes: &Self) {
        let most = each_width!(codes, codes => codes.iter().max().map_or(0, |&code| word(code)));
        self.fit(most as usize + 1);
        each_width!(self, all => {
            for (row, slot) in slots.enumerate() {
                all[slot as usize] = codes.get(row) as Code;
            }
        });
    }

    pub(crate) fn heap_bytes(&self) -> usize {
        fn bytes<T>(codes: &Vec<T>) -> usize {
            codes.capacity() * size_of::<T>()
        }
        each_width!(self, codes => bytes(codes))
    }
}

/// A code of any width as a word.
#[inline]
pub(crate) fn word(code: impl Into<u32>) -> u32 {
    code.into()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn codes_widen_as_their_dictionary_grows_and_stay_what_they_were() {
        let mut codes = TextCodes::new();
        let mut expected: Vec<u32> = Vec::new();
        for (strings, width) in [(1, 1), (256, 1), (257, 2), (65_536, 2), (65_537, 4)] {
            let more = [0, strings as u32 / 2, strings as u32 - 1];
            codes.extend(&more, strings);
            expected.extend(more);
            let found: Vec<u32> = (0..expected.len()).map(|i| codes.get(i)).collect();
            assert_eq!(found, expected);
            let bytes = match codes {
                TextCodes::Byte(_) => 1,
                TextCodes::Short(_) => 2,
                TextCodes::Word(_) => 4,
            };
            assert_eq!(bytes, width, "{strings} strings");
            assert_eq!(codes, TextCodes::of(strings, expected.iter().copied()));
        }
    }

    #[test]
    fn codes_put_into_narrower_ones_widen_them_only_if_they_must() {
        let mut codes = TextCodes::of(3, [0, 1, 2, 1].into_iter());
        codes.put([3, 0].into_iter(), &TextCodes::Word(vec![255, 7]));
        assert_eq!(codes, TextCodes::Byte(vec![7, 1, 2, 255]));
        codes.put([1].into_iter(), &TextCodes::Word(vec![256]));
        assert_eq!(codes, TextCodes::Short(vec![7, 256, 2, 255]));
        codes.put([2].into_iter(), &TextCodes::Word(vec![65_536]));
        assert_eq!(codes, TextCodes::Word(vec![7, 256, 65_536, 255]));
    }
}
