//! 100% Pure-Rust Adaptive Category Classifier.
//!
//! Layer 0: Exact user category name mention (e.g. `"tecton"` -> `tecton`).
//! Layer 1: Live SQLite Multinomial Naive Bayes + character 3-grams learned directly
//!          from the user's own categorized tasks (zero cloud, zero LLM, `< 0.5 ms`).
//! Layer 2: Multilingual domain seed lexicon mapping the user's existing categories
//!          (Work, School, Shopping, Health, Finance, Home, Personal, Fitness, Travel).
//!
//! Strict anti-noise gate: returns `None` unless confidence >= threshold AND margin
//! between top-1 and top-2 >= 0.25. Never forces or guesses blindly.

use std::collections::{HashMap, HashSet};

use crate::models::{Category, Todo};

use super::normalize::{extract_classifier_features, fold_text};

#[derive(Debug, Clone)]
pub struct CategorySuggestion {
    pub category_id: String,
    pub category_name: String,
    pub score: f32,
    pub source: &'static str,
}

struct DomainDef {
    /// Category name patterns that identify a user category as belonging to this domain.
    category_names: &'static [&'static str],
    /// Task stems/words (folded) that strongly indicate this domain across global languages.
    seeds: &'static [&'static str],
}

const DOMAINS: &[DomainDef] = &[
    DomainDef {
        category_names: &[
            "is",
            "work",
            "proje",
            "project",
            "office",
            "ofis",
            "kariyer",
            "career",
            "arbeit",
            "beruf",
            "travail",
            "trabajo",
            "lavoro",
            "trabalho",
            "werk",
            "praca",
            "работа",
            "робота",
            "仕事",
            "업무",
            "工作",
            "العمل",
            "کار",
            "عمل",
            "sirket",
            "company",
            "client",
            "musteri",
        ],
        seeds: &[
            "toplanti",
            "meeting",
            "sunum",
            "presentation",
            "rapor",
            "report",
            "musteri",
            "client",
            "proje",
            "project",
            "deadline",
            "sprint",
            "deploy",
            "release",
            "commit",
            "review",
            "mail",
            "eposta",
            "email",
            "slack",
            "teams",
            "zoom",
            "ofis",
            "office",
            "mudur",
            "manager",
            "ekip",
            "team",
            "sozlesme",
            "contract",
            "teklif",
            "proposal",
            "kod",
            "bug",
            "pr",
            "dokuman",
            "standup",
            "roadmap",
            "besprechung",
            "reunion",
            "проект",
            "отчет",
            "会議",
            "회의",
            "会议",
            "اجتماع",
        ],
    },
    DomainDef {
        category_names: &[
            "okul",
            "school",
            "ders",
            "study",
            "egitim",
            "education",
            "universite",
            "university",
            "uni",
            "sinav",
            "exam",
            "odev",
            "schule",
            "studium",
            "ecole",
            "etudes",
            "escuela",
            "estudios",
            "scuola",
            "escola",
            "szkola",
            "школа",
            "учеба",
            "学校",
            "학교",
            "学习",
            "مدرسه",
            "الدراسه",
            "akademi",
            "kurs",
            "course",
        ],
        seeds: &[
            "okul",
            "school",
            "ders",
            "class",
            "lesson",
            "lecture",
            "odev",
            "homework",
            "assignment",
            "sinav",
            "exam",
            "test",
            "vize",
            "final",
            "quiz",
            "tez",
            "thesis",
            "makale",
            "essay",
            "hoca",
            "profesor",
            "teacher",
            "ogretmen",
            "kutuphane",
            "library",
            "universite",
            "campus",
            "kampus",
            "notlar",
            "study",
            "calis",
            "matematik",
            "fizik",
            "kimya",
            "tarih",
            "biyoloji",
            "ingilizce",
            "kurs",
            "egitim",
            "hausaufgabe",
            "prufung",
            "экзамен",
            "урок",
            "宿題",
            "試験",
            "시험",
            "과제",
            "作业",
            "考试",
            "امتحان",
            "واجب",
        ],
    },
    DomainDef {
        category_names: &[
            "alisveris",
            "shopping",
            "market",
            "grocery",
            "groceries",
            "bakkal",
            "siparis",
            "buy",
            "einkauf",
            "einkaufen",
            "courses",
            "achats",
            "compras",
            "spesa",
            "boodschappen",
            "zakupy",
            "покупки",
            "магазин",
            "買い物",
            "쇼핑",
            "购物",
            "تسوق",
        ],
        seeds: &[
            "market",
            "supermarket",
            "alisveris",
            "shopping",
            "grocery",
            "satin",
            "buy",
            "al",
            "sut",
            "ekmek",
            "yumurta",
            "peynir",
            "meyve",
            "sebze",
            "domates",
            "elma",
            "et",
            "tavuk",
            "su",
            "kahve",
            "cay",
            "deterjan",
            "sampuan",
            "sabun",
            "kargo",
            "siparis",
            "order",
            "amazon",
            "trendyol",
            "hepsiburada",
            "migros",
            "bim",
            "a101",
            "milk",
            "bread",
            "eggs",
            "cheese",
            "apples",
            "coffee",
            "soap",
            "einkaufen",
            "купить",
            "продукты",
            "買う",
            "구매",
            "买",
            "شراء",
        ],
    },
    DomainDef {
        category_names: &[
            "saglik",
            "health",
            "hastane",
            "hospital",
            "doktor",
            "doctor",
            "medical",
            "tip",
            "gesundheit",
            "sante",
            "salud",
            "salute",
            "saude",
            "gezondheid",
            "zdrowie",
            "здоровье",
            "健康",
            "건강",
            "الصحه",
            "سلامت",
        ],
        seeds: &[
            "doktor",
            "doctor",
            "disci",
            "dentist",
            "hastane",
            "hospital",
            "klinik",
            "clinic",
            "randevu",
            "appointment",
            "eczane",
            "pharmacy",
            "ilac",
            "medicine",
            "recete",
            "prescription",
            "vitamin",
            "tahlil",
            "kan",
            "checkup",
            "muayene",
            "asi",
            "vaccine",
            "terapi",
            "therapy",
            "goz",
            "fiziktedavi",
            "arzt",
            "zahnarzt",
            "medecin",
            "medico",
            "врач",
            "аптека",
            "病院",
            "병원",
            "医院",
            "طبيب",
        ],
    },
    DomainDef {
        category_names: &[
            "finans",
            "finance",
            "para",
            "money",
            "banka",
            "bank",
            "butce",
            "budget",
            "fatura",
            "bills",
            "odemeler",
            "payments",
            "finanzen",
            "finanzas",
            "financas",
            "финансы",
            "家計",
            "재무",
            "财务",
            "الماليه",
        ],
        seeds: &[
            "fatura",
            "bill",
            "invoice",
            "elektrik",
            "dogalgaz",
            "internet",
            "kira",
            "rent",
            "banka",
            "bank",
            "kredi",
            "credit",
            "kart",
            "card",
            "vergi",
            "tax",
            "maas",
            "salary",
            "odeme",
            "payment",
            "ode",
            "pay",
            "havale",
            "eft",
            "butce",
            "budget",
            "sigorta",
            "insurance",
            "muhasebe",
            "accounting",
            "yatirim",
            "invest",
            "borsa",
            "taksit",
            "borc",
            "rechnung",
            "steuer",
            "счет",
            "налог",
            "支払い",
            "결제",
            "账单",
            "فاتوره",
        ],
    },
    DomainDef {
        category_names: &[
            "ev",
            "home",
            "house",
            "aile",
            "family",
            "temizlik",
            "chores",
            "zuhause",
            "haushalt",
            "maison",
            "casa",
            "huis",
            "dom",
            "дом",
            "семья",
            "家",
            "집",
            "家庭",
            "المنزل",
        ],
        seeds: &[
            "temizlik",
            "clean",
            "cleaning",
            "camasir",
            "laundry",
            "bulasik",
            "dishes",
            "utule",
            "supur",
            "cop",
            "trash",
            "tamir",
            "repair",
            "fix",
            "tesisat",
            "boya",
            "bahce",
            "garden",
            "cicek",
            "sula",
            "mutfak",
            "kitchen",
            "banyo",
            "mobilya",
            "yemek",
            "cook",
            "dinner",
            "aile",
            "family",
            "anne",
            "baba",
            "putzen",
            "уборка",
            "掃除",
            "청소",
            "打扫",
            "تنظيف",
        ],
    },
    DomainDef {
        category_names: &[
            "spor",
            "sport",
            "sports",
            "fitness",
            "gym",
            "antrenman",
            "workout",
            "egzersiz",
            "training",
            "спорт",
            "運動",
            "운동",
            "运动",
            "رياضه",
        ],
        seeds: &[
            "spor",
            "gym",
            "fitness",
            "kosu",
            "run",
            "running",
            "yuruyus",
            "walk",
            "yuzme",
            "swim",
            "yoga",
            "pilates",
            "antrenman",
            "workout",
            "cardio",
            "bisiklet",
            "cycling",
            "futbol",
            "basketbol",
            "tenis",
            "agirlik",
            "egzersiz",
            "exercise",
            "protein",
            "тренировка",
            "ジム",
            "헬스",
            "健身",
            "تمرين",
        ],
    },
    DomainDef {
        category_names: &[
            "seyahat",
            "travel",
            "tatil",
            "vacation",
            "trip",
            "gezi",
            "ucus",
            "reisen",
            "voyage",
            "viaje",
            "viaggio",
            "viagem",
            "podroze",
            "путешествия",
            "旅行",
            "여행",
            "旅游",
            "سفر",
        ],
        seeds: &[
            "ucus",
            "flight",
            "ucak",
            "bilet",
            "ticket",
            "otel",
            "hotel",
            "pasaport",
            "passport",
            "vize",
            "visa",
            "bavul",
            "luggage",
            "havalimani",
            "airport",
            "tren",
            "train",
            "otobus",
            "tatil",
            "vacation",
            "holiday",
            "rezervasyon",
            "booking",
            "checkin",
            "seyahat",
            "travel",
            "flug",
            "полет",
            "フライト",
            "항공",
            "航班",
            "رحله",
        ],
    },
    DomainDef {
        category_names: &[
            "kisisel",
            "personal",
            "ozel",
            "private",
            "gunluk",
            "daily",
            "life",
            "yasam",
            "personlich",
            "personnel",
            "personale",
            "pessoal",
            "osobiste",
            "личное",
            "個人",
            "개인",
            "个人",
            "شخصي",
        ],
        seeds: &[
            "kitap",
            "book",
            "oku",
            "read",
            "film",
            "movie",
            "dizi",
            "muzik",
            "hobi",
            "hobby",
            "gunluk",
            "journal",
            "hediye",
            "gift",
            "dogumgunu",
            "birthday",
            "berber",
            "kuafor",
            "haircut",
            "arkadas",
            "friend",
            "bulusma",
            "kahvalti",
        ],
    },
];

/// Classifies a task input against the user's active categories using Layer 0 (exact match),
/// Layer 1 (live SQLite Naive Bayes + char 3-grams), and Layer 2 (multilingual domain lexicon).
pub fn suggest_category(
    input: &str,
    tags: &[String],
    categories: &[Category],
    history_todos: &[Todo],
) -> Option<CategorySuggestion> {
    let active_cats: Vec<&Category> = categories
        .iter()
        .filter(|c| c.deleted_at.is_none())
        .collect();
    if active_cats.is_empty() {
        return None;
    }

    let trimmed = input.trim();
    if trimmed.chars().count() < 2 && tags.is_empty() {
        return None;
    }

    let folded_input = fold_text(trimmed);
    let input_words: HashSet<String> = folded_input
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| w.chars().count() >= 2)
        .map(str::to_string)
        .chain(tags.iter().map(|t| fold_text(t)))
        .collect();

    if input_words.is_empty() {
        return None;
    }

    // -------------------------------------------------------------------------
    // Layer 0: Exact category name mention (e.g. `"tecton sunumu"` -> `tecton`)
    // -------------------------------------------------------------------------
    let mut exact_matches: Vec<&Category> = Vec::new();
    for cat in &active_cats {
        let cat_folded = fold_text(cat.name.trim());
        if cat_folded.chars().count() < 2 {
            continue;
        }
        // Match full category name as word/tag or exact prefix (`tecton'a`, `okulda`)
        let matched = input_words.iter().any(|w| {
            w == &cat_folded
                || (cat_folded.chars().count() >= 3
                    && w.starts_with(&cat_folded)
                    && w.chars().count() <= cat_folded.chars().count() + 4)
        }) || (cat_folded.contains(' ') && folded_input.contains(&cat_folded));

        if matched {
            exact_matches.push(*cat);
        }
    }
    if exact_matches.len() == 1 {
        let cat = exact_matches[0];
        return Some(CategorySuggestion {
            category_id: cat.id.clone(),
            category_name: cat.name.clone(),
            score: 0.96,
            source: "exact",
        });
    }

    // -------------------------------------------------------------------------
    // Layer 1: Live SQLite Multinomial Naive Bayes + char 3-grams
    // -------------------------------------------------------------------------
    let nb_suggestion = classify_with_naive_bayes(trimmed, tags, &active_cats, history_todos);
    if let Some(ref s) = nb_suggestion
        && s.score >= 0.62
    {
        return nb_suggestion;
    }

    // -------------------------------------------------------------------------
    // Layer 2: Multilingual Domain Seed Lexicon mapped onto user's categories
    // -------------------------------------------------------------------------
    let lex_suggestion = classify_with_domain_lexicon(&input_words, &active_cats);
    match (nb_suggestion, lex_suggestion) {
        (Some(nb), Some(lex)) => {
            if nb.category_id == lex.category_id {
                Some(CategorySuggestion {
                    category_id: nb.category_id,
                    category_name: nb.category_name,
                    score: (nb.score.max(lex.score) + 0.12).min(0.95),
                    source: "history",
                })
            } else if lex.score > nb.score {
                Some(lex)
            } else {
                Some(nb)
            }
        }
        (Some(nb), None) => Some(nb),
        (None, Some(lex)) => Some(lex),
        (None, None) => None,
    }
}

fn classify_with_naive_bayes(
    input: &str,
    tags: &[String],
    active_cats: &[&Category],
    history_todos: &[Todo],
) -> Option<CategorySuggestion> {
    let active_ids: HashSet<&str> = active_cats.iter().map(|c| c.id.as_str()).collect();
    let mut doc_counts: HashMap<&str, usize> = HashMap::new();
    let mut feat_counts: HashMap<&str, HashMap<String, f64>> = HashMap::new();
    let mut cat_total_weight: HashMap<&str, f64> = HashMap::new();
    let mut vocab: HashSet<String> = HashSet::new();

    for todo in history_todos {
        if todo.deleted_at.is_some() {
            continue;
        }
        let Some(cat_id) = todo.category_id.as_deref() else {
            continue;
        };
        if !active_ids.contains(cat_id) {
            continue;
        }
        *doc_counts.entry(cat_id).or_insert(0) += 1;
        let map = feat_counts.entry(cat_id).or_default();
        let total = cat_total_weight.entry(cat_id).or_insert(0.0);

        for feat in extract_classifier_features(&todo.title) {
            let w = if feat.starts_with("w:") { 2.0 } else { 0.6 };
            *map.entry(feat.clone()).or_insert(0.0) += w;
            *total += w;
            vocab.insert(feat);
        }
        for tag in &todo.tags {
            let feat = format!("w:{}", fold_text(tag));
            *map.entry(feat.clone()).or_insert(0.0) += 2.5;
            *total += 2.5;
            vocab.insert(feat);
        }
        if !todo.notes.trim().is_empty() {
            // Limit notes features to first 160 chars to keep signal crisp
            let snippet: String = todo.notes.chars().take(160).collect();
            for feat in extract_classifier_features(&snippet) {
                let w = if feat.starts_with("w:") { 0.5 } else { 0.15 };
                *map.entry(feat.clone()).or_insert(0.0) += w;
                *total += w;
                vocab.insert(feat);
            }
        }
    }

    // Need at least 2 total categorized examples across history to avoid over-fitting a single task
    let total_docs: usize = doc_counts.values().sum();
    if total_docs < 2 || vocab.is_empty() {
        return None;
    }

    let mut query_features = extract_classifier_features(input);
    for tag in tags {
        query_features.push(format!("w:{}", fold_text(tag)));
    }
    if query_features.is_empty() {
        return None;
    }

    // Require at least one feature overlap with the learned vocabulary (zero hallucination on unseen words!)
    let matched_vocab_features: Vec<&String> = query_features
        .iter()
        .filter(|f| vocab.contains(*f))
        .collect();
    if matched_vocab_features.is_empty() {
        return None;
    }
    // Require at least one full word hit OR >= 3 character 3-gram hits
    let word_hits = matched_vocab_features
        .iter()
        .filter(|f| f.starts_with("w:"))
        .count();
    let gram_hits = matched_vocab_features.len() - word_hits;
    if word_hits == 0 && gram_hits < 3 {
        return None;
    }

    let alpha = 0.5_f64;
    let vocab_size = vocab.len() as f64;
    let mut scored: Vec<(&Category, f64, usize)> = Vec::new();

    for &cat in active_cats {
        let Some(&docs) = doc_counts.get(cat.id.as_str()) else {
            continue;
        };
        if docs == 0 {
            continue;
        }
        let map = feat_counts.get(cat.id.as_str());
        let denom = cat_total_weight
            .get(cat.id.as_str())
            .copied()
            .unwrap_or(0.0)
            + alpha * vocab_size;
        // Mild log-prior so a large category cannot drown out a specific small category
        let mut log_prob =
            ((docs as f64 + 1.0) / (total_docs as f64 + active_cats.len() as f64)).ln() * 0.35;
        let mut direct_hits = 0usize;

        for feat in &matched_vocab_features {
            let count = map
                .and_then(|m| m.get(feat.as_str()))
                .copied()
                .unwrap_or(0.0);
            if count > 0.0 {
                direct_hits += 1;
            }
            let weight = if feat.starts_with("w:") { 1.4 } else { 0.45 };
            log_prob += weight * ((count + alpha) / denom).ln();
        }
        scored.push((cat, log_prob, direct_hits));
    }

    if scored.is_empty() {
        return None;
    }

    // Softmax normalization across trained categories
    let max_lp = scored
        .iter()
        .map(|(_, lp, _)| *lp)
        .fold(f64::NEG_INFINITY, f64::max);
    let mut probs: Vec<(&Category, f64, usize)> = scored
        .into_iter()
        .map(|(cat, lp, hits)| (cat, (lp - max_lp).exp(), hits))
        .collect();
    let sum_exp: f64 = probs.iter().map(|(_, e, _)| *e).sum();
    if sum_exp <= 0.0 {
        return None;
    }
    for item in &mut probs {
        item.1 /= sum_exp;
    }
    probs.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

    let (best_cat, best_prob, best_hits) = probs[0];
    if best_hits == 0 {
        return None;
    }

    // If only 1 category has training data, require strong direct overlap (>= 1 full word hit or >= 4 grams)
    if probs.len() == 1 {
        let map = feat_counts.get(best_cat.id.as_str())?;
        let best_word_hits = matched_vocab_features
            .iter()
            .filter(|f| f.starts_with("w:") && map.contains_key(f.as_str()))
            .count();
        if best_word_hits == 0 && best_hits < 4 {
            return None;
        }
        let single_score =
            (0.58 + (best_word_hits as f32) * 0.14 + (best_hits as f32) * 0.03).min(0.92);
        return Some(CategorySuggestion {
            category_id: best_cat.id.clone(),
            category_name: best_cat.name.clone(),
            score: single_score,
            source: "history",
        });
    }

    let second_prob = probs[1].1;
    let margin = best_prob - second_prob;
    if best_prob >= 0.55 && margin >= 0.25 {
        Some(CategorySuggestion {
            category_id: best_cat.id.clone(),
            category_name: best_cat.name.clone(),
            score: (best_prob as f32).clamp(0.0, 0.95),
            source: "history",
        })
    } else {
        None
    }
}

fn classify_with_domain_lexicon(
    input_words: &HashSet<String>,
    active_cats: &[&Category],
) -> Option<CategorySuggestion> {
    // Map each active user category to matching DomainKind(s) based on the category's name
    let mut cat_domains: Vec<(&Category, Vec<&DomainDef>)> = Vec::new();
    for &cat in active_cats {
        let name_folded = fold_text(cat.name.trim());
        let name_words: Vec<&str> = name_folded
            .split(|c: char| !c.is_alphanumeric())
            .filter(|w| !w.is_empty())
            .collect();
        let matched_defs: Vec<&DomainDef> = DOMAINS
            .iter()
            .filter(|d| {
                d.category_names
                    .iter()
                    .any(|cn| name_folded == *cn || name_words.iter().any(|nw| nw == cn))
            })
            .collect();
        if !matched_defs.is_empty() {
            cat_domains.push((cat, matched_defs));
        }
    }

    if cat_domains.is_empty() {
        return None;
    }

    let mut raw_scores: Vec<(&Category, f32)> = Vec::new();
    for (cat, defs) in &cat_domains {
        let mut score = 0.0_f32;
        for def in defs {
            for word in input_words {
                for &seed in def.seeds {
                    if word == seed {
                        score += 1.0;
                    } else if seed.chars().count() >= 4
                        && word.starts_with(seed)
                        && word.chars().count() <= seed.chars().count() + 6
                    {
                        score += 0.78;
                    }
                }
            }
        }
        if score > 0.0 {
            raw_scores.push((*cat, score));
        }
    }

    if raw_scores.is_empty() {
        return None;
    }

    raw_scores.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
    let (best_cat, best_raw) = raw_scores[0];
    let second_raw = raw_scores.get(1).map(|x| x.1).unwrap_or(0.0);

    let total_raw: f32 = raw_scores.iter().map(|x| x.1).sum();
    let norm_best = if raw_scores.len() == 1 {
        (0.56 + best_raw * 0.18).min(0.90)
    } else {
        best_raw / total_raw
    };
    let norm_second = if raw_scores.len() == 1 {
        0.0
    } else {
        second_raw / total_raw
    };

    if best_raw >= 0.75 && norm_best >= 0.55 && (norm_best - norm_second) >= 0.25 {
        Some(CategorySuggestion {
            category_id: best_cat.id.clone(),
            category_name: best_cat.name.clone(),
            score: norm_best,
            source: "lexicon",
        })
    } else {
        None
    }
}
