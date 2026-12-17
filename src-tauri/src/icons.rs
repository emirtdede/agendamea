use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use flate2::Compression;
use flate2::write::ZlibEncoder;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::error::AppResult;
use crate::models::GradientSpec;

const ICO_SIZES: &[u32] = &[16, 24, 32, 48, 64, 128, 256];
const ICON_EMBLEM_VERSION: &str = "v3";

/// Canonical Agendamea vector emblem polygons normalized into a 512x512 coordinate space
/// (derived directly from vellium-tasks.svg with optical centering).
const EMBLEM_POLYGONS: &[&[(f64, f64)]] = &[
    &[
        (427.45, 82.00),
        (417.61, 84.04),
        (405.05, 87.43),
        (391.80, 91.85),
        (369.74, 101.01),
        (350.72, 110.86),
        (327.98, 125.12),
        (306.59, 141.08),
        (292.33, 153.30),
        (279.43, 165.52),
        (269.58, 175.71),
        (258.38, 188.27),
        (248.87, 199.81),
        (238.35, 213.73),
        (234.61, 217.13),
        (229.18, 219.84),
        (226.46, 220.52),
        (218.31, 220.18),
        (209.15, 217.47),
        (202.02, 214.41),
        (191.15, 208.64),
        (178.59, 200.83),
        (167.05, 193.02),
        (152.79, 182.16),
        (153.47, 181.82),
        (161.28, 186.91),
        (180.63, 197.77),
        (202.02, 207.62),
        (209.83, 210.34),
        (216.96, 212.03),
        (223.75, 212.37),
        (228.16, 211.01),
        (227.82, 210.00),
        (218.99, 198.11),
        (208.13, 184.87),
        (202.02, 179.44),
        (197.26, 176.38),
        (192.51, 174.01),
        (187.76, 172.31),
        (177.57, 170.27),
        (135.13, 170.27),
        (146.34, 181.14),
        (154.15, 189.63),
        (164.67, 202.19),
        (176.55, 218.14),
        (186.74, 233.42),
        (195.57, 248.36),
        (204.73, 265.68),
        (212.20, 282.31),
        (223.41, 288.42),
        (229.52, 274.50),
        (237.67, 258.21),
        (248.87, 238.52),
        (266.52, 211.69),
        (283.50, 189.63),
        (298.44, 172.65),
        (309.30, 161.45),
        (321.87, 149.56),
        (341.22, 133.27),
        (355.48, 122.74),
        (356.16, 123.08),
        (339.86, 137.00),
        (318.81, 157.71),
        (300.82, 178.08),
        (285.54, 197.77),
        (269.24, 221.54),
        (254.98, 245.31),
        (242.08, 270.09),
        (236.31, 282.65),
        (232.23, 292.84),
        (269.92, 273.15),
        (277.39, 255.83),
        (284.52, 241.57),
        (291.65, 228.33),
        (301.83, 211.01),
        (318.81, 185.55),
        (337.14, 161.79),
        (348.01, 149.22),
        (358.19, 138.36),
        (368.38, 128.17),
        (381.62, 115.95),
        (401.65, 99.65),
        (415.23, 89.81),
    ],
    &[
        (376.87, 355.99),
        (373.47, 353.95),
        (344.27, 339.35),
        (343.59, 339.35),
        (334.77, 344.10),
        (334.09, 347.50),
        (332.73, 350.55),
        (329.00, 354.29),
        (223.75, 410.65),
        (215.94, 413.02),
        (209.15, 413.70),
        (239.02, 430.00),
        (240.04, 430.00),
    ],
    &[
        (376.87, 272.13),
        (334.43, 251.42),
        (335.45, 254.81),
        (335.45, 259.23),
        (334.77, 261.94),
        (331.71, 267.03),
        (327.64, 270.77),
        (262.11, 305.06),
        (249.89, 311.85),
        (242.76, 315.24),
        (224.76, 325.09),
        (216.62, 327.81),
        (209.15, 328.83),
        (239.70, 344.78),
    ],
    &[
        (376.87, 313.89),
        (359.55, 305.06),
        (358.19, 304.72),
        (357.51, 304.04),
        (355.48, 303.36),
        (354.80, 302.68),
        (354.12, 302.68),
        (344.27, 297.59),
        (343.25, 297.59),
        (334.77, 302.00),
        (334.09, 302.68),
        (334.09, 305.40),
        (333.07, 307.78),
        (329.33, 311.85),
        (327.30, 313.21),
        (315.08, 319.32),
        (309.98, 322.37),
        (298.44, 328.15),
        (288.93, 333.58),
        (277.39, 339.35),
        (224.09, 367.87),
        (215.26, 370.59),
        (209.15, 371.26),
        (239.02, 387.22),
        (240.04, 387.22),
    ],
    &[
        (102.20, 272.13),
        (102.20, 272.47),
        (130.72, 287.07),
        (190.81, 318.98),
        (196.59, 321.02),
        (201.68, 322.04),
        (210.84, 322.04),
        (214.92, 321.36),
        (222.05, 318.98),
        (232.57, 313.55),
        (232.57, 313.21),
        (151.43, 270.77),
        (147.02, 266.69),
        (144.64, 262.96),
        (143.62, 259.56),
        (143.62, 254.81),
        (144.64, 251.42),
    ],
    &[
        (102.20, 355.99),
        (151.09, 382.13),
        (187.42, 402.16),
        (195.23, 405.56),
        (199.30, 406.57),
        (205.07, 406.91),
        (205.41, 407.25),
        (213.90, 406.57),
        (221.71, 404.20),
        (232.57, 398.43),
        (151.09, 354.97),
        (148.37, 352.93),
        (146.34, 350.55),
        (144.98, 347.50),
        (144.30, 344.10),
        (135.13, 339.35),
        (104.92, 354.29),
    ],
    &[
        (102.20, 313.89),
        (169.08, 349.88),
        (179.95, 355.31),
        (188.10, 360.06),
        (195.23, 363.12),
        (201.34, 364.47),
        (213.22, 364.13),
        (221.37, 361.76),
        (232.57, 355.99),
        (151.77, 313.21),
        (149.73, 311.85),
        (146.00, 307.78),
        (144.98, 305.40),
        (144.64, 302.34),
        (135.47, 297.59),
        (122.23, 303.70),
    ],
    &[
        (299.46, 234.78),
        (295.04, 242.59),
        (288.93, 254.81),
        (288.93, 255.49),
        (316.43, 269.07),
        (317.11, 269.07),
        (323.90, 265.34),
        (327.30, 261.94),
        (328.66, 258.55),
        (328.32, 253.79),
        (326.28, 250.06),
        (323.22, 247.00),
        (320.17, 244.97),
    ],
    &[
        (176.89, 236.48),
        (176.21, 236.48),
        (158.90, 244.97),
        (153.47, 249.04),
        (151.77, 251.42),
        (150.41, 254.81),
        (150.41, 258.89),
        (151.77, 261.94),
        (155.16, 265.34),
        (157.88, 267.03),
        (162.63, 269.07),
        (188.78, 256.17),
        (181.65, 243.61),
    ],
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedActiveIconMeta {
    pub bg: String,
    pub fg: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub border: Option<String>,
    pub gradient: Option<GradientSpec>,
    pub hash: String,
    pub ico_path: String,
    pub tray_png_path: String,
    pub notif_png_path: String,
}

pub struct GeneratedIcons {
    pub hash: String,
    pub changed: bool,
    pub ico_path: PathBuf,
    pub tray_png_path: PathBuf,
    pub notif_png_path: PathBuf,
    pub window_rgba: Vec<u8>,
    pub window_size: u32,
    pub tray_rgba: Vec<u8>,
    pub tray_size: u32,
}

struct BoundedPolygon {
    min_x: f64,
    max_x: f64,
    min_y: f64,
    max_y: f64,
    pts: &'static [(f64, f64)],
}

fn bounded_emblem_polygons() -> &'static [BoundedPolygon] {
    static CACHE: std::sync::OnceLock<Vec<BoundedPolygon>> = std::sync::OnceLock::new();
    CACHE
        .get_or_init(|| {
            EMBLEM_POLYGONS
                .iter()
                .map(|&pts| {
                    let mut min_x = f64::INFINITY;
                    let mut max_x = f64::NEG_INFINITY;
                    let mut min_y = f64::INFINITY;
                    let mut max_y = f64::NEG_INFINITY;
                    for &(x, y) in pts {
                        min_x = min_x.min(x);
                        max_x = max_x.max(x);
                        min_y = min_y.min(y);
                        max_y = max_y.max(y);
                    }
                    BoundedPolygon {
                        min_x,
                        max_x,
                        min_y,
                        max_y,
                        pts,
                    }
                })
                .collect()
        })
        .as_slice()
}

fn point_in_polygon(px: f64, py: f64, pts: &[(f64, f64)]) -> bool {
    let mut inside = false;
    let n = pts.len();
    if n < 3 {
        return false;
    }
    let mut j = n - 1;
    for i in 0..n {
        let (xi, yi) = pts[i];
        let (xj, yj) = pts[j];
        let intersects = ((yi > py) != (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi);
        if intersects {
            inside = !inside;
        }
        j = i;
    }
    inside
}

fn point_in_emblem(px: f64, py: f64, polys: &[BoundedPolygon]) -> bool {
    for poly in polys {
        if px >= poly.min_x
            && px <= poly.max_x
            && py >= poly.min_y
            && py <= poly.max_y
            && point_in_polygon(px, py, poly.pts)
        {
            return true;
        }
    }
    false
}

fn parse_hex_rgb(hex: &str, fallback: [f64; 3]) -> [f64; 3] {
    let clean = hex.trim().trim_start_matches('#');
    if clean.len() != 6 || !clean.bytes().all(|b| b.is_ascii_hexdigit()) {
        return fallback;
    }
    let r = u8::from_str_radix(&clean[0..2], 16).unwrap_or(24) as f64;
    let g = u8::from_str_radix(&clean[2..4], 16).unwrap_or(24) as f64;
    let b = u8::from_str_radix(&clean[4..6], 16).unwrap_or(27) as f64;
    [r, g, b]
}

fn sd_rounded_box(px: f64, py: f64, cx: f64, cy: f64, hx: f64, hy: f64, r: f64) -> f64 {
    let dx = (px - cx).abs() - (hx - r);
    let dy = (py - cy).abs() - (hy - r);
    let ox = dx.max(0.0);
    let oy = dy.max(0.0);
    ox.hypot(oy) + dx.max(dy).min(0.0) - r
}

fn sample_gradient(stops: &[[f64; 3]], t: f64) -> [f64; 3] {
    let clamped = t.clamp(0.0, 1.0);
    if stops.len() <= 1 {
        return stops.first().copied().unwrap_or([24.0, 24.0, 27.0]);
    }
    let scaled = clamped * (stops.len() - 1) as f64;
    let idx = (scaled.floor() as usize).min(stops.len() - 2);
    let local_t = scaled - idx as f64;
    let a = stops[idx];
    let b = stops[idx + 1];
    [
        a[0] + (b[0] - a[0]) * local_t,
        a[1] + (b[1] - a[1]) * local_t,
        a[2] + (b[2] - a[2]) * local_t,
    ]
}

fn resolve_gradient_stops(gradient: Option<&GradientSpec>) -> Option<Vec<String>> {
    let g = gradient?;
    if let Some(ref stops) = g.stops
        && stops.len() >= 2
    {
        return Some(stops.iter().take(6).cloned().collect());
    }
    let from = g.from.trim();
    let to = g.to.trim();
    if !from.is_empty() && !to.is_empty() {
        return Some(vec![from.to_string(), to.to_string()]);
    }
    None
}

fn resolve_border_rgba(bg: [f64; 3], explicit_border: Option<&str>) -> Option<[f64; 4]> {
    if let Some(raw) = explicit_border {
        let trimmed = raw.trim();
        if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("transparent") {
            return None;
        }
        let clean = trimmed.trim_start_matches('#');
        if clean.len() == 6 && clean.bytes().all(|b| b.is_ascii_hexdigit()) {
            let rgb = parse_hex_rgb(trimmed, [63.0, 63.0, 70.0]);
            return Some([rgb[0], rgb[1], rgb[2], 1.0]);
        }
    }
    // Mirror React computeIconBorderColor: dark icons get #3f3f46, very light get #d4d4d8, mid-tones none
    let lum = {
        let to_lin = |v: f64| {
            let s = v / 255.0;
            if s <= 0.03928 {
                s / 12.92
            } else {
                ((s + 0.055) / 1.055).powf(2.4)
            }
        };
        0.2126 * to_lin(bg[0]) + 0.7152 * to_lin(bg[1]) + 0.0722 * to_lin(bg[2])
    };
    if lum < 0.06 {
        Some([63.0, 63.0, 70.0, 1.0])
    } else if lum > 0.72 {
        Some([212.0, 212.0, 216.0, 1.0])
    } else {
        None
    }
}

pub fn render_agendamea_rgba(
    size: u32,
    bg_hex: &str,
    fg_hex: &str,
    gradient: Option<&GradientSpec>,
    border_hex: Option<&str>,
) -> Vec<u8> {
    let bg = parse_hex_rgb(bg_hex, [24.0, 24.0, 27.0]);
    let fg = parse_hex_rgb(fg_hex, [255.0, 255.0, 255.0]);

    let grad_stops: Option<Vec<[f64; 3]>> = resolve_gradient_stops(gradient)
        .map(|stops| stops.iter().map(|s| parse_hex_rgb(s, bg)).collect());
    let angle_deg = gradient.and_then(|g| g.angle).unwrap_or(135) as f64;
    let grad_rad = (angle_deg - 90.0).to_radians();
    let grad_cos = grad_rad.cos();
    let grad_sin = grad_rad.sin();
    let grad_extent = (grad_cos.abs() + grad_sin.abs()).max(1e-6);

    let border_rgba = resolve_border_rgba(bg, border_hex);

    let emblem_polys = bounded_emblem_polygons();
    let sub_samples: u32 = if size <= 48 { 4 } else { 3 };
    let inv_sub = 1.0 / f64::from(sub_samples);
    let inv_total = 1.0 / f64::from(sub_samples * sub_samples);
    let scale_to_512 = 512.0 / f64::from(size);
    let half_extent = 244.0;
    let corner_radius = 108.0;
    let border_width = if size <= 32 { 18.0 } else { 14.0 };

    let mut rgba = vec![0u8; (size * size * 4) as usize];

    for y in 0..size {
        for x in 0..size {
            let mut acc_r = 0.0;
            let mut acc_g = 0.0;
            let mut acc_b = 0.0;
            let mut acc_a = 0.0;

            for sy in 0..sub_samples {
                let py = (f64::from(y) + (f64::from(sy) + 0.5) * inv_sub) * scale_to_512;
                for sx in 0..sub_samples {
                    let px = (f64::from(x) + (f64::from(sx) + 0.5) * inv_sub) * scale_to_512;
                    let d_box = sd_rounded_box(
                        px,
                        py,
                        256.0,
                        256.0,
                        half_extent,
                        half_extent,
                        corner_radius,
                    );
                    if d_box > 0.0 {
                        continue;
                    }

                    let (r, g, b) = if point_in_emblem(px, py, emblem_polys) {
                        (fg[0], fg[1], fg[2])
                    } else {
                        let base = if let Some(ref stops) = grad_stops {
                            let nx = (px - 256.0) / 512.0;
                            let ny = (py - 256.0) / 512.0;
                            let proj = (nx * grad_cos + ny * grad_sin) / grad_extent + 0.5;
                            sample_gradient(stops, proj)
                        } else {
                            bg
                        };
                        if let Some([br, bg_c, bb, ba]) = border_rgba
                            && d_box > -border_width
                        {
                            (
                                base[0] * (1.0 - ba) + br * ba,
                                base[1] * (1.0 - ba) + bg_c * ba,
                                base[2] * (1.0 - ba) + bb * ba,
                            )
                        } else {
                            (base[0], base[1], base[2])
                        }
                    };

                    acc_r += r;
                    acc_g += g;
                    acc_b += b;
                    acc_a += 1.0;
                }
            }

            let idx = ((y * size + x) * 4) as usize;
            if acc_a > 0.0 {
                rgba[idx] = (acc_r / acc_a).round().clamp(0.0, 255.0) as u8;
                rgba[idx + 1] = (acc_g / acc_a).round().clamp(0.0, 255.0) as u8;
                rgba[idx + 2] = (acc_b / acc_a).round().clamp(0.0, 255.0) as u8;
                rgba[idx + 3] = (acc_a * inv_total * 255.0).round().clamp(0.0, 255.0) as u8;
            }
        }
    }
    rgba
}

fn make_png_chunk(chunk_type: &[u8; 4], data: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(12 + data.len());
    out.extend_from_slice(&(data.len() as u32).to_be_bytes());
    out.extend_from_slice(chunk_type);
    out.extend_from_slice(data);
    let mut hasher = crc32fast::Hasher::new();
    hasher.update(chunk_type);
    hasher.update(data);
    out.extend_from_slice(&hasher.finalize().to_be_bytes());
    out
}

pub fn encode_rgba_to_png(width: u32, height: u32, rgba: &[u8]) -> AppResult<Vec<u8>> {
    let mut ihdr = Vec::with_capacity(13);
    ihdr.extend_from_slice(&width.to_be_bytes());
    ihdr.extend_from_slice(&height.to_be_bytes());
    ihdr.push(8); // bit depth
    ihdr.push(6); // RGBA
    ihdr.push(0); // compression
    ihdr.push(0); // filter
    ihdr.push(0); // interlace

    let stride = (width * 4) as usize;
    let mut raw = Vec::with_capacity((stride + 1) * height as usize);
    for y in 0..height as usize {
        raw.push(0u8);
        raw.extend_from_slice(&rgba[y * stride..(y + 1) * stride]);
    }
    let mut encoder = ZlibEncoder::new(Vec::new(), Compression::default());
    encoder.write_all(&raw)?;
    let compressed = encoder.finish()?;

    let mut png = Vec::with_capacity(64 + compressed.len());
    png.extend_from_slice(&[137, 80, 78, 71, 13, 10, 26, 10]);
    png.extend_from_slice(&make_png_chunk(b"IHDR", &ihdr));
    png.extend_from_slice(&make_png_chunk(b"IDAT", &compressed));
    png.extend_from_slice(&make_png_chunk(b"IEND", &[]));
    Ok(png)
}

fn build_multi_res_ico(entries: &[(u32, Vec<u8>)]) -> Vec<u8> {
    let count = entries.len() as u16;
    let header_size = 6usize + 16 * entries.len();
    let total_data: usize = entries.iter().map(|(_, p)| p.len()).sum();
    let mut ico = Vec::with_capacity(header_size + total_data);

    ico.extend_from_slice(&0u16.to_le_bytes()); // reserved
    ico.extend_from_slice(&1u16.to_le_bytes()); // type = ICO
    ico.extend_from_slice(&count.to_le_bytes());

    let mut offset = header_size as u32;
    for (size, png) in entries {
        let dim = if *size >= 256 { 0u8 } else { *size as u8 };
        ico.push(dim);
        ico.push(dim);
        ico.push(0); // palette
        ico.push(0); // reserved
        ico.extend_from_slice(&1u16.to_le_bytes()); // planes
        ico.extend_from_slice(&32u16.to_le_bytes()); // bpp
        ico.extend_from_slice(&(png.len() as u32).to_le_bytes());
        ico.extend_from_slice(&offset.to_le_bytes());
        offset += png.len() as u32;
    }
    for (_, png) in entries {
        ico.extend_from_slice(png);
    }
    ico
}

pub fn read_saved_active_icon(user_data_dir: &Path) -> Option<SavedActiveIconMeta> {
    let meta_path = user_data_dir.join("dynamic-icons").join("active-icon.json");
    let raw = fs::read_to_string(meta_path).ok()?;
    let meta: SavedActiveIconMeta = serde_json::from_str(&raw).ok()?;
    let expected_hash = compute_icon_hash(
        &meta.bg,
        &meta.fg,
        meta.border.as_deref(),
        meta.gradient.as_ref(),
    );
    if meta.hash == expected_hash
        && Path::new(&meta.ico_path).exists()
        && Path::new(&meta.tray_png_path).exists()
        && Path::new(&meta.notif_png_path).exists()
    {
        return Some(meta);
    }
    // Auto-migrate stale emblem/hash cache seamlessly on first launch after a logo upgrade
    let regenerated = ensure_dynamic_icon_files(
        user_data_dir,
        &meta.bg,
        &meta.fg,
        meta.border.as_deref(),
        meta.gradient.as_ref(),
    )
    .ok()?;
    Some(SavedActiveIconMeta {
        bg: meta.bg,
        fg: meta.fg,
        border: meta.border,
        gradient: meta.gradient,
        hash: regenerated.hash,
        ico_path: regenerated.ico_path.to_string_lossy().to_string(),
        tray_png_path: regenerated.tray_png_path.to_string_lossy().to_string(),
        notif_png_path: regenerated.notif_png_path.to_string_lossy().to_string(),
    })
}

pub fn compute_icon_hash(
    bg_hex: &str,
    fg_hex: &str,
    border_hex: Option<&str>,
    gradient: Option<&GradientSpec>,
) -> String {
    let grad_sig = gradient
        .map(|g| {
            let stops = resolve_gradient_stops(Some(g))
                .unwrap_or_default()
                .join(",");
            format!("{}:{stops}", g.angle.unwrap_or(135))
        })
        .unwrap_or_default();
    let border_sig = border_hex.unwrap_or("").trim().to_ascii_lowercase();
    let mut hasher = Sha256::new();
    hasher.update(
        format!("{ICON_EMBLEM_VERSION}|{bg_hex}|{fg_hex}|{border_sig}|{grad_sig}").as_bytes(),
    );
    hex::encode(&hasher.finalize()[..8])
}

pub fn icon_ico_path_for_hash(user_data_dir: &Path, hash: &str) -> PathBuf {
    user_data_dir
        .join("dynamic-icons")
        .join(format!("vellium-tasks-{hash}.ico"))
}

pub fn ensure_dynamic_icon_files(
    user_data_dir: &Path,
    bg_hex: &str,
    fg_hex: &str,
    border_hex: Option<&str>,
    gradient: Option<&GradientSpec>,
) -> AppResult<GeneratedIcons> {
    let icons_dir = user_data_dir.join("dynamic-icons");
    fs::create_dir_all(&icons_dir)?;

    let hash = compute_icon_hash(bg_hex, fg_hex, border_hex, gradient);

    let ico_path = icons_dir.join(format!("vellium-tasks-{hash}.ico"));
    let tray_png_path = icons_dir.join(format!("tray-{hash}.png"));
    let notif_png_path = icons_dir.join(format!("notif-{hash}.png"));

    let tray_rgba = render_agendamea_rgba(32, bg_hex, fg_hex, gradient, border_hex);
    let window_rgba = render_agendamea_rgba(64, bg_hex, fg_hex, gradient, border_hex);

    let mut changed = false;
    if !ico_path.exists() || !tray_png_path.exists() || !notif_png_path.exists() {
        changed = true;
        let mut ico_entries = Vec::with_capacity(ICO_SIZES.len());
        let mut tray_png = Vec::new();
        let mut notif_png = Vec::new();

        for &sz in ICO_SIZES {
            let rgba = if sz == 32 {
                tray_rgba.clone()
            } else if sz == 64 {
                window_rgba.clone()
            } else {
                render_agendamea_rgba(sz, bg_hex, fg_hex, gradient, border_hex)
            };
            let png = encode_rgba_to_png(sz, sz, &rgba)?;
            if sz == 32 {
                tray_png = png.clone();
            }
            if sz == 256 {
                notif_png = png.clone();
            }
            ico_entries.push((sz, png));
        }

        let ico_bytes = build_multi_res_ico(&ico_entries);
        crate::fs_util::atomic_write_bytes(&ico_path, &ico_bytes)?;
        crate::fs_util::atomic_write_bytes(&tray_png_path, &tray_png)?;
        crate::fs_util::atomic_write_bytes(&notif_png_path, &notif_png)?;

        // Prune older icon variants (keep current hash only)
        if let Ok(entries) = fs::read_dir(&icons_dir) {
            for entry in entries.flatten() {
                let name = entry.file_name().to_string_lossy().to_string();
                if name == "active-icon.json" || name.contains(&hash) {
                    continue;
                }
                let _ = fs::remove_file(entry.path());
            }
        }
    }

    let meta = SavedActiveIconMeta {
        bg: bg_hex.to_string(),
        fg: fg_hex.to_string(),
        border: border_hex.map(ToString::to_string),
        gradient: gradient.cloned(),
        hash: hash.clone(),
        ico_path: ico_path.to_string_lossy().to_string(),
        tray_png_path: tray_png_path.to_string_lossy().to_string(),
        notif_png_path: notif_png_path.to_string_lossy().to_string(),
    };
    let meta_json = serde_json::to_string_pretty(&meta).unwrap_or_default();
    let meta_path = icons_dir.join("active-icon.json");
    if fs::read_to_string(&meta_path).ok().as_deref() != Some(meta_json.as_str()) {
        changed = true;
        let _ = crate::fs_util::atomic_write_str(&meta_path, &meta_json);
    }

    Ok(GeneratedIcons {
        hash,
        changed,
        ico_path,
        tray_png_path,
        notif_png_path,
        window_rgba,
        window_size: 64,
        tray_rgba,
        tray_size: 32,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn generates_valid_png_and_multi_res_ico_in_pure_rust() {
        let dir = tempdir().unwrap();
        let grad = GradientSpec {
            from: "#3b82f6".to_string(),
            to: "#14b8a6".to_string(),
            stops: Some(vec!["#3b82f6".to_string(), "#14b8a6".to_string()]),
            angle: Some(135),
        };
        let out = ensure_dynamic_icon_files(
            dir.path(),
            "#3b82f6",
            "#ffffff",
            Some("transparent"),
            Some(&grad),
        )
        .unwrap();
        assert!(out.ico_path.exists());
        assert!(out.tray_png_path.exists());
        assert!(out.notif_png_path.exists());
        assert_eq!(out.tray_rgba.len(), (32 * 32 * 4) as usize);
        assert_eq!(out.window_rgba.len(), (64 * 64 * 4) as usize);

        let ico = fs::read(&out.ico_path).unwrap();
        assert_eq!(&ico[0..4], &[0, 0, 1, 0]); // Valid ICO header
        assert_eq!(u16::from_le_bytes([ico[4], ico[5]]), ICO_SIZES.len() as u16);

        let saved = read_saved_active_icon(dir.path()).unwrap();
        assert_eq!(saved.bg, "#3b82f6");
        assert!(out.changed);

        // Verify the rendered 64x64 emblem paints crisp foreground pixels (non-empty glyph)
        let fg_pixels = out
            .window_rgba
            .as_chunks::<4>()
            .0
            .iter()
            .filter(|px| px[3] > 200 && px[0] > 235 && px[1] > 235 && px[2] > 235)
            .count();
        assert!(
            fg_pixels > 250,
            "Expected crisp white emblem pixels inside 64x64 icon, got {fg_pixels}"
        );

        // Second identical invocation must be a zero-disk-write no-op
        let out2 = ensure_dynamic_icon_files(
            dir.path(),
            "#3b82f6",
            "#ffffff",
            Some("transparent"),
            Some(&grad),
        )
        .unwrap();
        assert!(!out2.changed);
        assert_eq!(out2.hash, out.hash);

        // Stale pre-upgrade active-icon.json must auto-migrate to the current emblem hash on read
        let stale_ico = dir
            .path()
            .join("dynamic-icons")
            .join("agendamea-deadbeef00000000.ico");
        fs::write(&stale_ico, b"stale").unwrap();
        let stale_meta = SavedActiveIconMeta {
            bg: "#3b82f6".to_string(),
            fg: "#ffffff".to_string(),
            border: Some("transparent".to_string()),
            gradient: Some(grad.clone()),
            hash: "deadbeef00000000".to_string(),
            ico_path: stale_ico.to_string_lossy().to_string(),
            tray_png_path: stale_ico.to_string_lossy().to_string(),
            notif_png_path: stale_ico.to_string_lossy().to_string(),
        };
        fs::write(
            dir.path().join("dynamic-icons").join("active-icon.json"),
            serde_json::to_string_pretty(&stale_meta).unwrap(),
        )
        .unwrap();
        let migrated = read_saved_active_icon(dir.path()).unwrap();
        assert_eq!(migrated.hash, out.hash);
        assert!(Path::new(&migrated.ico_path).exists());
    }

    #[test]
    fn icon_border_parity_respects_transparent_and_explicit_hex() {
        let dir = tempdir().unwrap();
        let no_border =
            ensure_dynamic_icon_files(dir.path(), "#2563eb", "#ffffff", Some("transparent"), None)
                .unwrap();
        let explicit_border =
            ensure_dynamic_icon_files(dir.path(), "#2563eb", "#ffffff", Some("#ffffff"), None)
                .unwrap();
        assert_ne!(no_border.hash, explicit_border.hash);

        // Edge pixel dead-center inside rounded box border band (y=2 in 64x64 -> py=16..24, box top=12, border_width=14 -> 12..26)
        let edge_idx = ((2 * 64 + 32) * 4) as usize;
        // Transparent border keeps vivid blue (#2563eb -> r=37, g=99, b=235)
        assert!(
            no_border.window_rgba[edge_idx] < 60 && no_border.window_rgba[edge_idx + 2] > 210,
            "Mid-tone transparent border icon must not paint a white halo"
        );
        // Explicit white border paints bright edge
        assert!(
            explicit_border.window_rgba[edge_idx] > 220
                && explicit_border.window_rgba[edge_idx + 1] > 220,
            "Explicit white border must paint visible border band"
        );

        // None border on vivid blue matches transparent (no halo)
        let auto_mid = render_agendamea_rgba(64, "#2563eb", "#ffffff", None, None);
        assert_eq!(
            auto_mid[edge_idx..edge_idx + 4],
            no_border.window_rgba[edge_idx..edge_idx + 4]
        );

        // None border on pure black adds subtle zinc outline (#3f3f46 -> r=63)
        let auto_dark = render_agendamea_rgba(64, "#000000", "#ffffff", None, None);
        assert!(
            auto_dark[edge_idx] >= 55 && auto_dark[edge_idx] <= 75,
            "Near-black icon with None border must get subtle #3f3f46 outline"
        );
    }
}
