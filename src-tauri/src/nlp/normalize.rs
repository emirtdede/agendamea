//! Unicode-aware text normalization, Turkish/multilingual diacritic folding,
//! suffix stripping, and linear O(N) span-preserving tokenization.

#[derive(Debug, Clone)]
pub struct Token {
    /// Original slice from the input string (trimmed of outer sentence punctuation).
    pub raw: String,
    /// Lowercased and diacritic-folded version used for lexicon matching.
    pub folded: String,
    /// Exact UTF-8 byte start offset in the original input string.
    pub start_byte: usize,
    /// Exact UTF-8 byte end offset (exclusive) in the original input string.
    pub end_byte: usize,
}

/// Folds Unicode characters into a compact lowercase search form.
/// Handles Turkish `İ/I/ı`, Latin diacritics, Cyrillic `ё/й`, and Arabic alef/teh/harakat.
pub fn fold_text(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            // Turkish special casing & diacritics
            'İ' | 'I' | 'ı' | 'i' | 'í' | 'ì' | 'î' | 'ï' | 'ĩ' | 'ī' | 'į' | 'Í' | 'Ì' | 'Î'
            | 'Ï' => out.push('i'),
            'ç' | 'Ç' | 'ć' | 'Ć' | 'č' | 'Č' | 'ĉ' | 'ċ' => out.push('c'),
            'ğ' | 'Ğ' | 'ĝ' | 'ġ' | 'ģ' => out.push('g'),
            'ö' | 'Ö' | 'ó' | 'ò' | 'ô' | 'õ' | 'ø' | 'ō' | 'ő' | 'Ó' | 'Ò' | 'Ô' | 'Õ' | 'Ø' => {
                out.push('o')
            }
            'ş' | 'Ş' | 'ś' | 'Ś' | 'š' | 'Š' | 'ș' | 'Ș' | 'ŝ' => out.push('s'),
            'ü' | 'Ü' | 'ú' | 'ù' | 'û' | 'ũ' | 'ū' | 'ů' | 'ű' | 'ų' | 'Ú' | 'Ù' | 'Û' => {
                out.push('u')
            }
            'á' | 'à' | 'â' | 'ä' | 'ã' | 'å' | 'ā' | 'ă' | 'ą' | 'Á' | 'À' | 'Â' | 'Ä' | 'Ã'
            | 'Å' | 'Ă' => out.push('a'),
            'é' | 'è' | 'ê' | 'ë' | 'ē' | 'ĕ' | 'ė' | 'ę' | 'ě' | 'É' | 'È' | 'Ê' | 'Ë' | 'Ě' => {
                out.push('e')
            }
            'ñ' | 'Ñ' | 'ń' | 'Ń' | 'ň' | 'Ň' | 'ņ' => out.push('n'),
            'ý' | 'ÿ' | 'Ý' | 'Ÿ' => out.push('y'),
            'ž' | 'Ž' | 'ź' | 'Ź' | 'ż' | 'Ż' => out.push('z'),
            'ř' | 'Ř' | 'ŕ' | 'ŗ' => out.push('r'),
            'ł' | 'Ł' | 'ľ' | 'ĺ' | 'ļ' => out.push('l'),
            'đ' | 'Đ' | 'ď' | 'Ď' => out.push('d'),
            'ť' | 'Ť' | 'ț' | 'Ț' | 'ţ' => out.push('t'),
            'ß' => out.push_str("ss"),
            // Cyrillic normalization
            'Ё' | 'ё' => out.push('е'),
            'Й' | 'й' => out.push('и'),
            // Arabic alef / teh marbuta / alef maksura normalization
            'أ' | 'إ' | 'آ' | 'ٱ' => out.push('ا'),
            'ة' => out.push('ه'),
            'ى' => out.push('ي'),
            // Strip Arabic tashkeel / harakat diacritics & combining marks
            '\u{064B}'..='\u{065F}' | '\u{0670}' | '\u{0300}'..='\u{036F}' => {}
            other => {
                for lc in other.to_lowercase() {
                    if !matches!(lc, '\u{0300}'..='\u{036F}') {
                        out.push(lc);
                    }
                }
            }
        }
    }
    out
}

/// Strips a Turkish/universal apostrophe suffix (e.g. `1.30'da` -> `1.30`, `Pazartesi’ye` -> `Pazartesi`).
/// Returns `(stem, had_locative_or_dative_time_suffix)`.
pub fn split_apostrophe_suffix(s: &str) -> (&str, bool) {
    for sep in ['\'', '\u{2019}', '\u{2018}', '`'] {
        if let Some(idx) = s.find(sep) {
            let stem = &s[..idx];
            let suffix = fold_text(&s[idx + sep.len_utf8()..]);
            let is_time_suffix = matches!(
                suffix.as_str(),
                "da" | "de"
                    | "ta"
                    | "te"
                    | "daki"
                    | "deki"
                    | "taki"
                    | "teki"
                    | "dan"
                    | "den"
                    | "tan"
                    | "ten"
                    | "a"
                    | "e"
                    | "ya"
                    | "ye"
                    | "in"
                    | "un"
                    | "nin"
                    | "nun"
            );
            if !stem.is_empty() && (is_time_suffix || suffix.len() <= 4) {
                return (stem, is_time_suffix);
            }
        }
    }
    (s, false)
}

/// Strips common Turkish agglutinative date/time suffixes when matching folded stems
/// (e.g. `yarinki` -> `yarin`, `pazartesiye` -> `pazartesi`, `bucukta` -> `bucuk`).
pub fn strip_turkish_temporal_suffix(folded: &str) -> &str {
    const SUFFIXES: &[&str] = &[
        "daki", "deki", "taki", "teki", "dan", "den", "tan", "ten", "nin", "nun", "kin", "ki",
        "ku", "da", "de", "ta", "te", "ya", "ye", "na", "ne", "in", "un", "a", "e",
    ];
    for suf in SUFFIXES {
        if let Some(stem) = folded.strip_suffix(suf)
            && stem.chars().count() >= 3
        {
            return stem;
        }
    }
    folded
}

/// Returns true if a character is outer sentence punctuation that should be trimmed from token edges
/// while keeping internal `.`, `:`, `/`, `-`, `#`, `!`, and `'`.
fn is_outer_punct(ch: char) -> bool {
    matches!(
        ch,
        ',' | ';'
            | '?'
            | '('
            | ')'
            | '['
            | ']'
            | '{'
            | '}'
            | '"'
            | '«'
            | '»'
            | '“'
            | '”'
            | '。'
            | '，'
            | '、'
            | '；'
            | '？'
            | '！'
            | '（'
            | '）'
    )
}

/// Tokenizes raw input in linear O(N) time while preserving exact UTF-8 byte spans.
pub fn tokenize(input: &str) -> Vec<Token> {
    let mut tokens = Vec::new();
    let bytes = input.as_bytes();
    let mut i = 0;

    while i < bytes.len() {
        // Skip whitespace
        let rest = &input[i..];
        let mut chars = rest.char_indices();
        let Some((_, first_ch)) = chars.next() else {
            break;
        };
        if first_ch.is_whitespace() {
            i += first_ch.len_utf8();
            continue;
        }

        // Advance until next whitespace
        let mut end = input.len();
        for (rel_idx, ch) in rest.char_indices() {
            if ch.is_whitespace() {
                end = i + rel_idx;
                break;
            }
        }

        let mut start = i;
        let mut tok_end = end;

        // Trim leading outer punctuation (keep `#` and `!` so `#tag` and `!1` stay intact)
        while start < tok_end {
            let ch = input[start..tok_end].chars().next().unwrap();
            if is_outer_punct(ch) || ch == '.' || ch == ':' {
                start += ch.len_utf8();
            } else {
                break;
            }
        }

        // Trim trailing outer punctuation (and trailing `.`, `:`, or `!` unless token is `!!!` / `!1`)
        while tok_end > start {
            let ch = input[start..tok_end].chars().next_back().unwrap();
            let slice = &input[start..tok_end];
            let keep_excl = ch == '!' && (slice.chars().all(|c| c == '!') || slice == "!1");
            if is_outer_punct(ch) || ch == '.' || ch == ':' || (ch == '!' && !keep_excl) {
                tok_end -= ch.len_utf8();
            } else {
                break;
            }
        }

        if start < tok_end {
            let raw = input[start..tok_end].to_string();
            let folded = fold_text(&raw);
            tokens.push(Token {
                raw,
                folded,
                start_byte: start,
                end_byte: tok_end,
            });
        }

        i = end;
    }

    tokens
}

/// Extracts word tokens + overlapping character 3-grams for Naive Bayes classification.
/// Handles agglutinative languages (Turkish, Finnish, Hungarian, German) without external stemmers.
pub fn extract_classifier_features(input: &str) -> Vec<String> {
    let folded = fold_text(input);
    let mut features = Vec::new();

    for part in folded.split(|c: char| !c.is_alphanumeric()) {
        let len = part.chars().count();
        if len < 2 || part.chars().all(|c| c.is_ascii_digit()) {
            continue;
        }
        if is_common_stopword(part) {
            continue;
        }
        features.push(format!("w:{part}"));

        // Add character 3-grams for words >= 4 chars (capped to avoid feature explosion on long strings)
        if (4..=28).contains(&len) {
            let chars: Vec<char> = part.chars().collect();
            for win in chars.windows(3) {
                let mut g = String::with_capacity(6);
                g.push_str("g:");
                for &c in win {
                    g.push(c);
                }
                features.push(g);
            }
        }
    }

    features
}

fn is_common_stopword(w: &str) -> bool {
    matches!(
        w,
        "ve" | "veya"
            | "bir"
            | "bu"
            | "su"
            | "da"
            | "de"
            | "ki"
            | "mi"
            | "mu"
            | "icin"
            | "ile"
            | "var"
            | "yok"
            | "cok"
            | "daha"
            | "en"
            | "the"
            | "and"
            | "for"
            | "with"
            | "that"
            | "this"
            | "from"
            | "into"
            | "have"
            | "has"
            | "are"
            | "was"
            | "will"
            | "to"
            | "of"
            | "in"
            | "on"
            | "at"
            | "by"
            | "an"
            | "is"
            | "it"
            | "be"
            | "or"
            | "as"
            | "der"
            | "die"
            | "das"
            | "und"
            | "fur"
            | "mit"
            | "ein"
            | "eine"
            | "les"
            | "des"
            | "pour"
            | "avec"
            | "une"
            | "los"
            | "las"
            | "para"
            | "con"
            | "una"
            | "del"
    )
}
