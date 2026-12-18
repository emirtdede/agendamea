//! Compact 73-language deterministic lexicon for natural-language dates, times,
//! weekdays, months, relative offsets, priority/importance markers, and currency/unit guards.

use time::Weekday;

use super::normalize::strip_turkish_temporal_suffix;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RelativeDayKind {
    Today,
    Tomorrow,
    DayAfterTomorrow,
    NextWeek,
    Weekend,
    NextMonth,
    Tonight,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TimePeriodKind {
    Morning,
    Noon,
    Afternoon,
    Evening,
    Night,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OffsetUnit {
    Day,
    Week,
    Month,
    Hour,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PrioritySignal {
    HighImportant,
    ImportantOnly,
    Low,
}

/// Maps a single folded token (with optional Turkish suffix stripped) to a relative day keyword.
pub fn match_relative_day_single(folded: &str) -> Option<RelativeDayKind> {
    let check = |s: &str| -> Option<RelativeDayKind> {
        match s {
            // Today (73 languages coverage)
            "bugun" | "today" | "heute" | "aujourd" | "aujourd'hui" | "hoy" | "oggi" | "hoje"
            | "vandaag" | "dzis" | "dzisiaj" | "сегодня" | "сьогодні" | "dnes" | "ma" | "azi"
            | "astazi" | "днес" | "σημερα" | "idag" | "tanaan" | "tana" | "sodien" | "siandien"
            | "danas" | "danes" | "денес" | "sot" | "бугун" | "bugungi" | "бугин" | "დღეს"
            | "այսօր" | "اليوم" | "امروز" | "היום" | "आज" | "আজ" | "ਅੱਜ" | "آج"
            | "இன்று" | "ఈరోజు" | "आजचा" | "આજે" | "ಇಂದು" | "ഇന്ന്" | "අද" | "hariini"
            | "homnay" | "วันนี้" | "ngayon" | "今天" | "今日" | "오늘" | "leo" | "ዛሬ"
            | "vandag" | "avui" | "gaur" | "hoxe" | "heddiw" => Some(RelativeDayKind::Today),

            // Tomorrow (73 languages coverage)
            "yarin" | "tomorrow" | "tmrw" | "tmr" | "morgen" | "demain" | "manana" | "domani"
            | "amanha" | "jutro" | "завтра" | "zitra" | "zajtra" | "holnap" | "maine" | "утре"
            | "αυριο" | "imorgon" | "huomenna" | "homme" | "rit" | "rytoj" | "sutra" | "jutri"
            | "neser" | "sabah" /* az tomorrow; TR handled by context if followed by time */ => {
                if s == "sabah" {
                    None
                } else {
                    Some(RelativeDayKind::Tomorrow)
                }
            }
            "ертен" | "ertaga" | "эртен" | "ertir" | "ხვალ" | "վաղը" | "غدا" | "فردا"
            | "מחר" | "कल" | "আগামীকাল" | "ਕੱਲ" | "کل" | "நாளை" | "రేపు" | "उद्या"
            | "આવતીકાલે" | "ನಾಳೆ" | "നാളെ" | "හෙට" | "भोलि" | "besok" | "esok" | "ngaymai"
            | "พรุ่งนี้" | "bukas" | "明天" | "明日" | "내일" | "kesho" | "ነገ" | "more"
            | "dema" | "bihar" | "mana" | "yfory" => Some(RelativeDayKind::Tomorrow),

            // Day after tomorrow
            "overmorrow" | "ubermorgen" | "uebermorgen" | "dopodomani" | "overmorgen"
            | "pojutrze" | "послезавтра" | "післязавтра" | "pozitri" | "pozajtra" | "holnaputan"
            | "poimaine" | "вдругиден" | "ylihuomenna" | "prekosutra" | "后天" | "後天"
            | "明後日" | "모레" | "lusa" | "มะรืนนี้" => Some(RelativeDayKind::DayAfterTomorrow),

            // Tonight
            "tonight" | "buaksam" | "heuteabend" | "cesoir" | "estanoche" | "stasera" | "今晚"
            | "今夜" | "오늘밤" => Some(RelativeDayKind::Tonight),

            // Next week single-word forms
            "haftaya" | "gelecekhafta" | "nextweek" | "下周" | "下週" | "来週" | "다음주" => {
                Some(RelativeDayKind::NextWeek)
            }

            // Weekend single-word forms
            "weekend" | "wochenende" | "выходные" | "周末" | "週末" | "주말" => {
                Some(RelativeDayKind::Weekend)
            }

            _ => None,
        }
    };

    check(folded).or_else(|| {
        let stem = strip_turkish_temporal_suffix(folded);
        if stem != folded { check(stem) } else { None }
    })
}

/// Matches two-word relative date expressions (e.g. `gelecek hafta`, `next week`, `obur gun`).
pub fn match_relative_day_pair(w1: &str, w2: &str) -> Option<RelativeDayKind> {
    let w2_stem = strip_turkish_temporal_suffix(w2);
    match (w1, w2) {
        ("obur", "gun")
        | ("ertesi", "gun")
        | ("pasado", "manana")
        | ("apres", "demain")
        | ("depois", "amanha")
        | ("بعد", "غدا")
        | ("بعد", "غد") => return Some(RelativeDayKind::DayAfterTomorrow),
        ("bu", "aksam")
        | ("bu", "aksama")
        | ("bu", "gece")
        | ("this", "evening")
        | ("ce", "soir")
        | ("esta", "noche")
        | ("heute", "abend") => {
            return Some(RelativeDayKind::Tonight);
        }
        ("hafta", "sonu")
        | ("bu", "haftasonu")
        | ("this", "weekend")
        | ("fin", "semana")
        | ("week", "end")
        | ("akhir", "pekan") => return Some(RelativeDayKind::Weekend),
        _ => {}
    }

    if is_next_modifier(w1) {
        if is_week_unit(w2) || is_week_unit(w2_stem) {
            return Some(RelativeDayKind::NextWeek);
        }
        if is_month_unit(w2) || is_month_unit(w2_stem) {
            return Some(RelativeDayKind::NextMonth);
        }
        if w2 == "weekend" || w2 == "haftasonu" || w2 == "wochenende" {
            return Some(RelativeDayKind::Weekend);
        }
    }

    if (w1 == "i" && w2 == "dag") || (w1 == "hari" && w2 == "ini") || (w1 == "hom" && w2 == "nay") {
        return Some(RelativeDayKind::Today);
    }
    if (w1 == "i" && w2 == "morgon")
        || (w1 == "i" && w2 == "morgen")
        || (w1 == "ngay" && w2 == "mai")
    {
        return Some(RelativeDayKind::Tomorrow);
    }

    None
}

/// Matches "next / upcoming" modifiers before a weekday or unit (e.g. `gelecek pazartesi`, `next monday`).
pub fn is_next_modifier(folded: &str) -> bool {
    matches!(
        folded,
        "gelecek"
            | "onumuzdeki"
            | "haftaya"
            | "sonraki"
            | "next"
            | "upcoming"
            | "nachste"
            | "nachsten"
            | "nachster"
            | "nachstes"
            | "kommende"
            | "kommenden"
            | "prochain"
            | "prochaine"
            | "proximo"
            | "proxima"
            | "prossimo"
            | "prossima"
            | "volgende"
            | "nastepny"
            | "nastepna"
            | "przyszly"
            | "следующии"
            | "следующую"
            | "следующее"
            | "наступнии"
            | "pristi"
            | "buduci"
            | "kovetkezo"
            | "urmatorul"
            | "nasta"
            | "naeste"
            | "neste"
            | "ensi"
            | "sljedeci"
            | "sledeci"
            | "gelen"
            | "kelasi"
            | "depan"
            | "berikutnya"
            | "sau"
            | "القادم"
            | "المقبل"
            | "الجاي"
            | "آینده"
            | "הבא"
            | "अगले"
            | "अगला"
            | "来週"
            | "下周"
            | "下週"
            | "다음"
    )
}

/// Matches "this" modifiers before a weekday (e.g. `bu cuma`, `this friday`).
pub fn is_this_modifier(folded: &str) -> bool {
    matches!(
        folded,
        "bu" | "this"
            | "diesen"
            | "diese"
            | "dieser"
            | "ce"
            | "cette"
            | "este"
            | "esta"
            | "questo"
            | "deze"
            | "ten"
            | "в этот"
            | "этот"
            | "эту"
            | "denna"
            | "tama"
            | "今週"
            | "本周"
            | "이번"
    )
}

/// Maps folded weekday names & standard abbreviations across global languages to `time::Weekday`.
pub fn match_weekday(folded: &str) -> Option<Weekday> {
    let check = |s: &str| -> Option<Weekday> {
        match s {
            // Monday
            "pazartesi"
            | "pzt"
            | "monday"
            | "mon"
            | "montag"
            | "lundi"
            | "lunes"
            | "lunedi"
            | "segunda"
            | "maandag"
            | "poniedzialek"
            | "понедельник"
            | "понеділок"
            | "pondeli"
            | "pondelok"
            | "hetfo"
            | "luni"
            | "понеделник"
            | "δευτερα"
            | "mandag"
            | "maanantai"
            | "esmaspaev"
            | "pirmdiena"
            | "pirmadienis"
            | "ponedjeljak"
            | "ponedeljek"
            | "понеделникъ"
            | "hene"
            | "bazarertesi"
            | "дуисенбі"
            | "dushanba"
            | "senin"
            | "isnin"
            | "จันทร์"
            | "lunes_tl"
            | "الاثنين"
            | "دوشنبه"
            | "सोमवार"
            | "周一"
            | "星期一"
            | "週一"
            | "月曜日"
            | "月曜"
            | "월요일"
            | "jumatatu"
            | "dilluns"
            | "astelehena"
            | "llun" => Some(Weekday::Monday),

            // Tuesday
            "sali"
            | "sal"
            | "tuesday"
            | "tue"
            | "tues"
            | "dienstag"
            | "mardi"
            | "martes"
            | "martedi"
            | "terca"
            | "dinsdag"
            | "wtorek"
            | "вторник"
            | "вівторок"
            | "utery"
            | "utorok"
            | "kedd"
            | "marti"
            | "τριτη"
            | "tisdag"
            | "tirsdag"
            | "tiistai"
            | "teisipaev"
            | "otrdiena"
            | "antradienis"
            | "utorak"
            | "torek"
            | "marte"
            | "cersenbeaxsami"
            | "сеисенбі"
            | "seshanba"
            | "selasa"
            | "อังคาร"
            | "الثلاثاء"
            | "سه‌شنبه"
            | "मंगलवार"
            | "周二"
            | "星期二"
            | "週二"
            | "火曜日"
            | "火曜"
            | "화요일"
            | "jumanne"
            | "dimarts"
            | "asteartea"
            | "mawrth" => Some(Weekday::Tuesday),

            // Wednesday
            "carsamba" | "car" | "wednesday" | "wed" | "mittwoch" | "mercredi" | "miercoles"
            | "mercoledi" | "quarta" | "woensdag" | "sroda" | "среда" | "середа" | "streda"
            | "szerda" | "miercuri" | "сряда" | "τεταρτη" | "onsdag" | "keskiviikko"
            | "kolmapaev" | "tresdiena" | "treciadienis" | "srijeda" | "sreda" | "merkure"
            | "cersenbe" | "сарсенбі" | "chorshanba" | "rabu" | "พุธ" | "الاربعاء" | "چهارشنبه"
            | "बुधवार" | "周三" | "星期三" | "週三" | "水曜日" | "水曜" | "수요일" | "jumatano"
            | "dimecres" | "asteazkena" | "mercher" => Some(Weekday::Wednesday),

            // Thursday
            "persembe"
            | "per"
            | "thursday"
            | "thu"
            | "thur"
            | "thurs"
            | "donnerstag"
            | "jeudi"
            | "jueves"
            | "giovedi"
            | "quinta"
            | "donderdag"
            | "czwartek"
            | "четверг"
            | "четвер"
            | "ctvrtek"
            | "stvrtok"
            | "csutortok"
            | "joi"
            | "четвъртък"
            | "πεμπτη"
            | "torsdag"
            | "torstai"
            | "neljapaev"
            | "ceturtdiena"
            | "ketvirtadienis"
            | "cetvrtak"
            | "cetrtek"
            | "enjte"
            | "cumeaxsami"
            | "беисенбі"
            | "payshanba"
            | "kamis"
            | "khamis"
            | "พฤหัสบดี"
            | "الخميس"
            | "پنج‌شنبه"
            | "गुरुवार"
            | "周四"
            | "星期四"
            | "週四"
            | "木曜日"
            | "木曜"
            | "목요일"
            | "alhamisi"
            | "dijous"
            | "osteguna"
            | "iau" => Some(Weekday::Thursday),

            // Friday
            "cuma"
            | "cum"
            | "friday"
            | "fri"
            | "freitag"
            | "vendredi"
            | "viernes"
            | "venerdi"
            | "sexta"
            | "vrijdag"
            | "piatek"
            | "пятница"
            | "пятницу"
            | "п'ятниця"
            | "patek"
            | "piatok"
            | "pentek"
            | "vineri"
            | "петък"
            | "παρασκευη"
            | "fredag"
            | "perjantai"
            | "reede"
            | "piektdiena"
            | "penktadienis"
            | "petak"
            | "petek"
            | "premte"
            | "cume"
            | "жума"
            | "juma"
            | "jumat"
            | "jumaat"
            | "ศุกร์"
            | "الجمعه"
            | "جمعه"
            | "शुक्रवार"
            | "周五"
            | "星期五"
            | "週五"
            | "金曜日"
            | "金曜"
            | "금요일"
            | "ijumaa"
            | "divendres"
            | "ostirala"
            | "gwener" => Some(Weekday::Friday),

            // Saturday
            "cumartesi" | "cmt" | "saturday" | "sat" | "samstag" | "sonnabend" | "samedi"
            | "sabado" | "sabato" | "zaterdag" | "sobota" | "суббота" | "субботу" | "субота"
            | "szombat" | "sambata" | "събота" | "σαββατο" | "lordag" | "lauantai" | "laupaev"
            | "sestdiena" | "sestadienis" | "subota" | "shtune" | "senbe" | "сенбі" | "shanba"
            | "sabtu" | "เสาร์" | "السبت" | "شنبه" | "शनिवार" | "周六" | "星期六" | "週六"
            | "土曜日" | "土曜" | "토요일" | "jumamosi" | "dissabte" | "larunbata" | "sadwrn" => {
                Some(Weekday::Saturday)
            }

            // Sunday
            "pazar"
            | "paz"
            | "sunday"
            | "sun"
            | "sonntag"
            | "dimanche"
            | "domingo"
            | "domenica"
            | "zondag"
            | "niedziela"
            | "воскресенье"
            | "неділя"
            | "nedele"
            | "nedela"
            | "vasarnap"
            | "duminica"
            | "неделя"
            | "κυριακη"
            | "sondag"
            | "sunnuntai"
            | "puhapaev"
            | "svetdiena"
            | "sekmadienis"
            | "nedjelja"
            | "nedelja"
            | "diel"
            | "жексенбі"
            | "yakshanba"
            | "minggu"
            | "ahad"
            | "อาทิตย์"
            | "الاحد"
            | "یکشنبه"
            | "रविवार"
            | "周日"
            | "星期日"
            | "星期天"
            | "週日"
            | "日曜日"
            | "日曜"
            | "일요일"
            | "jumapili"
            | "diumenge"
            | "igandea"
            | "sul" => Some(Weekday::Sunday),

            _ => None,
        }
    };

    check(folded).or_else(|| {
        let stem = strip_turkish_temporal_suffix(folded);
        if stem != folded { check(stem) } else { None }
    })
}

/// Maps folded month names across major languages to 1..=12.
pub fn match_month(folded: &str) -> Option<u8> {
    let check =
        |s: &str| -> Option<u8> {
            match s {
                "ocak" | "oca" | "january" | "jan" | "januar" | "janvier" | "enero" | "gennaio"
                | "janeiro" | "januari" | "styczen" | "январь" | "января" | "січень" | "leden"
                | "januaris" | "يناير" | "1月" | "1월" => Some(1),
                "subat" | "sub" | "february" | "feb" | "februar" | "fevrier" | "febrero"
                | "febbraio" | "fevereiro" | "februari" | "luty" | "февраль" | "февраля"
                | "лютий" | "unor" | "فبراير" | "2月" | "2월" => Some(2),
                "mart" | "mar" | "march" | "marz" | "mars" | "marzo" | "marco" | "maart"
                | "marzec" | "март" | "марта" | "березень" | "brezen" | "مارس" | "3月" | "3월" => {
                    Some(3)
                }
                "nisan" | "nis" | "april" | "apr" | "avril" | "abril" | "aprile" | "kwiecien"
                | "апрель" | "апреля" | "квітень" | "duben" | "أبريل" | "ابريل" | "4月" | "4월" => {
                    Some(4)
                }
                "mayis" | "may" | "mai" | "mayo" | "maggio" | "maio" | "mei" | "maj" | "май"
                | "мая" | "травень" | "kveten" | "مايو" | "5月" | "5월" => Some(5),
                "haziran" | "haz" | "june" | "jun" | "juni" | "juin" | "junio" | "giugno"
                | "junho" | "czerwiec" | "июнь" | "июня" | "червень" | "cerven" | "يونيو"
                | "6月" | "6월" => Some(6),
                "temmuz" | "tem" | "july" | "jul" | "juli" | "juillet" | "julio" | "luglio"
                | "julho" | "lipiec" | "июль" | "июля" | "липень" | "cervenec" | "يوليو"
                | "7月" | "7월" => Some(7),
                "agustos" | "agu" | "august" | "aug" | "aout" | "agosto" | "augustus"
                | "sierpien" | "август" | "августа" | "серпень" | "srpen" | "اغسطس" | "8月"
                | "8월" => Some(8),
                "eylul" | "eyl" | "september" | "sep" | "sept" | "septembre" | "septiembre"
                | "settembre" | "setembro" | "wrzesien" | "сентябрь" | "сентября" | "вересень"
                | "zari" | "سبتمبر" | "9月" | "9월" => Some(9),
                "ekim" | "eki" | "october" | "oct" | "oktober" | "octobre" | "octubre"
                | "ottobre" | "outubro" | "pazdziernik" | "октябрь" | "октября" | "жовтень"
                | "rijen" | "اكتوبر" | "10月" | "10월" => Some(10),
                "kasim" | "kas" | "november" | "nov" | "novembre" | "noviembre" | "novembro"
                | "listopad" | "ноябрь" | "ноября" | "листопад" | "نوفمبر" | "11月" | "11월" => {
                    Some(11)
                }
                "aralik" | "ara" | "december" | "dec" | "dezember" | "decembre" | "diciembre"
                | "dicembre" | "dezembro" | "grudzien" | "декабрь" | "декабря" | "грудень"
                | "prosinec" | "ديسمبر" | "12月" | "12월" => Some(12),
                _ => None,
            }
        };

    check(folded).or_else(|| {
        let stem = strip_turkish_temporal_suffix(folded);
        if stem != folded { check(stem) } else { None }
    })
}

pub fn match_offset_unit(folded: &str) -> Option<OffsetUnit> {
    if is_day_unit(folded) {
        Some(OffsetUnit::Day)
    } else if is_week_unit(folded) {
        Some(OffsetUnit::Week)
    } else if is_month_unit(folded) {
        Some(OffsetUnit::Month)
    } else if is_hour_unit(folded) {
        Some(OffsetUnit::Hour)
    } else {
        None
    }
}

pub fn is_day_unit(s: &str) -> bool {
    matches!(
        s,
        "gun"
            | "gunu"
            | "day"
            | "days"
            | "tag"
            | "tage"
            | "tagen"
            | "jour"
            | "jours"
            | "dia"
            | "dias"
            | "giorno"
            | "giorni"
            | "dag"
            | "dagen"
            | "dagar"
            | "dzien"
            | "dni"
            | "день"
            | "дня"
            | "дней"
            | "днів"
            | "den"
            | "dny"
            | "nap"
            | "zi"
            | "zile"
            | "hari"
            | "ngay"
            | "يوم"
            | "ايام"
            | "दिन"
            | "天"
            | "日"
            | "일"
    )
}

pub fn is_week_unit(s: &str) -> bool {
    matches!(
        s,
        "hafta"
            | "week"
            | "weeks"
            | "woche"
            | "wochen"
            | "semaine"
            | "semaines"
            | "semana"
            | "semanas"
            | "settimana"
            | "settimane"
            | "weken"
            | "tydzien"
            | "tygodnie"
            | "неделя"
            | "недели"
            | "недель"
            | "неделю"
            | "тиждень"
            | "tyden"
            | "het"
            | "vecka"
            | "uge"
            | "viikko"
            | "minggu"
            | "tuan"
            | "اسبوع"
            | "اسابيع"
            | "सप्ताह"
            | "周"
            | "週"
            | "週間"
            | "주"
    )
}

pub fn is_month_unit(s: &str) -> bool {
    matches!(
        s,
        "ay" | "month"
            | "months"
            | "monat"
            | "monate"
            | "monaten"
            | "mois"
            | "mes"
            | "meses"
            | "mese"
            | "mesi"
            | "maand"
            | "maanden"
            | "miesiac"
            | "miesiace"
            | "месяц"
            | "месяца"
            | "месяцев"
            | "місяць"
            | "mesic"
            | "honap"
            | "bulan"
            | "thang"
            | "شهر"
            | "اشهر"
            | "महीना"
            | "个月"
            | "か月"
            | "개월"
    )
}

pub fn is_hour_unit(s: &str) -> bool {
    matches!(
        s,
        "saat"
            | "hour"
            | "hours"
            | "hr"
            | "hrs"
            | "stunde"
            | "stunden"
            | "heure"
            | "heures"
            | "hora"
            | "horas"
            | "ora"
            | "ore"
            | "uur"
            | "godzina"
            | "godziny"
            | "час"
            | "часа"
            | "часов"
            | "ساعه"
            | "ساعات"
            | "घंटे"
            | "小时"
            | "時間"
            | "시간"
    )
}

pub fn is_offset_after_word(s: &str) -> bool {
    matches!(
        s,
        "sonra"
            | "icinde"
            | "later"
            | "from"
            | "after"
            | "spater"
            | "tard"
            | "despues"
            | "dopo"
            | "depois"
            | "pozniej"
            | "спустя"
            | "lagi"
            | "nua"
            | "बाद"
            | "后"
            | "後"
            | "후"
    )
}

pub fn is_offset_in_word(s: &str) -> bool {
    matches!(
        s,
        "in" | "dans"
            | "en"
            | "tra"
            | "fra"
            | "em"
            | "over"
            | "za"
            | "через"
            | "om"
            | "dalam"
            | "sau"
            | "خلال"
            | "بعد"
    )
}

pub fn is_clock_trigger(folded: &str) -> bool {
    matches!(
        folded,
        "saat"
            | "at"
            | "um"
            | "a"
            | "alle"
            | "as"
            | "в"
            | "о"
            | "kl"
            | "klockan"
            | "klo"
            | "pukul"
            | "jam"
            | "luc"
            | "الساعه"
    )
}

pub fn is_half_past_word(folded: &str) -> bool {
    let stem = strip_turkish_temporal_suffix(folded);
    matches!(
        folded,
        "bucuk" | "bucukta" | "half" | "halb" | "demie" | "media" | "meia" | "半" | "반"
    ) || stem == "bucuk"
}

pub fn is_quarter_past_word(folded: &str) -> bool {
    let stem = strip_turkish_temporal_suffix(folded);
    matches!(folded, "ceyrek" | "ceyrege" | "quarter" | "viertel") || stem == "ceyrek"
}

pub fn match_time_period(folded: &str) -> Option<TimePeriodKind> {
    let check = |s: &str| -> Option<TimePeriodKind> {
        match s {
            "sabah" | "sabahin" | "morning" | "am" | "morgens" | "matin" | "mattina" | "manha"
            | "утром" | "утра" | "rano" | "pagi" | "sang" | "صباحا" | "朝" | "午前" | "上午"
            | "早上" | "아침" | "오전" => Some(TimePeriodKind::Morning),
            "ogle" | "oglen" | "ogleyin" | "noon" | "midday" | "mittag" | "midi" | "mediodia"
            | "mezzogiorno" | "днем" | "正午" | "中午" | "정오" => {
                Some(TimePeriodKind::Noon)
            }
            "ikindi" | "afternoon" | "pm" | "nachmittag" | "nachmittags" | "tarde"
            | "pomeriggio" | "sore" | "siang" | "chieu" | "午後" | "下午" | "오후" => {
                Some(TimePeriodKind::Afternoon)
            }
            "aksam" | "aksamin" | "aksamustu" | "evening" | "abend" | "abends" | "soir"
            | "soiree" | "sera" | "вечером" | "вечера" | "wieczorem" | "toi" | "مساء" | "夕方"
            | "晚上" | "저녁" => Some(TimePeriodKind::Evening),
            "gece" | "gecesi" | "geceyarisi" | "night" | "midnight" | "nachts" | "nacht"
            | "nuit" | "noche" | "notte" | "noite" | "ночью" | "ночи" | "malam" | "dem" | "ليلا"
            | "夜" | "深夜" | "밤" => Some(TimePeriodKind::Night),
            _ => None,
        }
    };
    check(folded).or_else(|| {
        let stem = strip_turkish_temporal_suffix(folded);
        if stem != folded { check(stem) } else { None }
    })
}

/// Returns true if a following token is a physical measurement or currency unit,
/// preventing `"1.50 TL"` or `"2.30 kg"` from being misparsed as a clock time.
pub fn is_measurement_or_currency_unit(folded: &str) -> bool {
    matches!(
        folded,
        "tl" | "try"
            | "lira"
            | "kurus"
            | "usd"
            | "eur"
            | "euro"
            | "gbp"
            | "dolar"
            | "dollar"
            | "dollars"
            | "pound"
            | "pounds"
            | "yen"
            | "kg"
            | "kilo"
            | "kilogram"
            | "g"
            | "gr"
            | "gram"
            | "mg"
            | "l"
            | "lt"
            | "litre"
            | "liter"
            | "liters"
            | "ml"
            | "cm"
            | "mm"
            | "km"
            | "m"
            | "metre"
            | "meter"
            | "inch"
            | "ft"
            | "lb"
            | "oz"
            | "kb"
            | "mb"
            | "gb"
            | "tb"
            | "px"
            | "em"
            | "rem"
            | "hz"
            | "ghz"
            | "mhz"
            | "watt"
            | "kw"
            | "kwh"
            | "adet"
            | "paket"
            | "kutu"
            | "tane"
            | "sise"
    )
}

/// Matches standalone single-word priority/importance markers.
/// Returns `(PrioritySignal, should_strip_from_title)`.
pub fn match_priority_single(folded: &str) -> Option<(PrioritySignal, bool)> {
    match folded {
        // Explicit shorthand tokens -> always strip cleanly from title
        "!1" | "p1" | "!!!" | "!!" | "asap" => Some((PrioritySignal::HighImportant, true)),
        "!3" | "p3" => Some((PrioritySignal::Low, true)),

        // Urgent / critical standalone words -> high + important, strip if standalone marker
        "acil" | "acilen" | "urgent" | "urgente" | "dringend" | "срочно" | "терміново"
        | "pilne" | "sürgos" | "عاجل" | "緊急" | "긴급" | "紧急" | "緊急事態" | "kritik"
        | "critical" => Some((PrioritySignal::HighImportant, true)),

        // Important-only adjective words -> keep in natural sentence, mark important=true
        "onemli" | "important" | "wichtig" | "importante" | "важно" | "важное" | "важливо"
        | "wazne" | "fontos" | "مهم" | "重要" | "중요" | "penting" | "quan trong" => {
            Some((PrioritySignal::ImportantOnly, false))
        }

        _ => None,
    }
}

/// Matches two-word priority/importance phrases (e.g. `cok onemli`, `very important`, `yuksek oncelik`, `dusuk oncelik`).
/// Returns `(PrioritySignal, should_strip_from_title)`.
pub fn match_priority_pair(w1: &str, w2: &str) -> Option<(PrioritySignal, bool)> {
    match (w1, w2) {
        // Intensified importance -> High priority + Important star (keep natural adjective in sentence!)
        ("cok", "onemli")
        | ("son", "derece")
        | ("very", "important")
        | ("super", "important")
        | ("really", "important")
        | ("sehr", "wichtig")
        | ("tres", "important")
        | ("muy", "importante")
        | ("molto", "importante")
        | ("muito", "importante")
        | ("очень", "важно")
        | ("bardzo", "wazne")
        | ("مهم", "جدا")
        | ("매우", "중요")
        | ("sangat", "penting") => Some((PrioritySignal::HighImportant, false)),

        // Explicit priority metadata phrases -> strip cleanly from title
        ("yuksek", "oncelik")
        | ("yuksek", "oncelikli")
        | ("high", "priority")
        | ("top", "priority")
        | ("hohe", "prioritat")
        | ("haute", "priorite")
        | ("alta", "prioridad")
        | ("alta", "priorita")
        | ("высокии", "приоритет")
        | ("wysoki", "priorytet") => Some((PrioritySignal::HighImportant, true)),

        ("dusuk", "oncelik")
        | ("dusuk", "oncelikli")
        | ("low", "priority")
        | ("acelesi", "yok")
        | ("no", "rush")
        | ("niedrige", "prioritat")
        | ("basse", "priorite")
        | ("baja", "prioridad")
        | ("bassa", "priorita")
        | ("низкии", "приоритет")
        | ("niski", "priorytet") => Some((PrioritySignal::Low, true)),

        _ => None,
    }
}
