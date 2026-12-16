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
const MARK_SCALE: f64 = 0.78;
const MARK_OFFSET: f64 = (512.0 * (1.0 - MARK_SCALE)) / 2.0;
const STROKE_HALF_WIDTH: f64 = (44.0 * MARK_SCALE) / 2.0;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedActiveIconMeta {
    pub bg: String,
    pub fg: String,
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

fn map_pt(x: f64, y: f64) -> (f64, f64) {
    (
        (x - 4.0) * MARK_SCALE + MARK_OFFSET,
        (y + 3.0) * MARK_SCALE + MARK_OFFSET,
    )
}

fn stroke_segments() -> [(f64, f64, f64, f64); 5] {
    let (a0, a1) = map_pt(144.0, 378.0);
    let (b0, b1) = map_pt(252.0, 128.0);
    let (c0, c1) = map_pt(294.0, 224.0);
    let (d0, d1) = map_pt(332.0, 312.0);
    let (e0, e1) = map_pt(360.0, 378.0);
    let (f0, f1) = map_pt(202.0, 288.0);
    let (g0, g1) = map_pt(252.0, 336.0);
    let (h0, h1) = map_pt(376.0, 198.0);
    [
        (a0, a1, b0, b1),
        (b0, b1, c0, c1),
        (d0, d1, e0, e1),
        (f0, f1, g0, g1),
        (g0, g1, h0, h1),
    ]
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

fn dist_to_segment(px: f64, py: f64, ax: f64, ay: f64, bx: f64, by: f64) -> f64 {
    let vx = bx - ax;
    let vy = by - ay;
    let wx = px - ax;
    let wy = py - ay;
    let len_sq = vx * vx + vy * vy;
    if len_sq <= 0.0 {
        return wx.hypot(wy);
    }
    let t = ((wx * vx + wy * vy) / len_sq).clamp(0.0, 1.0);
    (px - (ax + t * vx)).hypot(py - (ay + t * vy))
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

pub fn render_agendamea_rgba(
    size: u32,
    bg_hex: &str,
    fg_hex: &str,
    gradient: Option<&GradientSpec>,
) -> Vec<u8> {
    let bg = parse_hex_rgb(bg_hex, [24.0, 24.0, 27.0]);
    let fg = parse_hex_rgb(fg_hex, [255.0, 255.0, 255.0]);

    let grad_stops: Option<Vec<[f64; 3]>> = gradient.and_then(|g| {
        let stops = g.stops.as_ref()?;
        if stops.len() < 2 {
            return None;
        }
        Some(stops.iter().map(|s| parse_hex_rgb(s, bg)).collect())
    });
    let angle_deg = gradient.and_then(|g| g.angle).unwrap_or(135) as f64;
    let grad_rad = (angle_deg - 90.0).to_radians();
    let grad_cos = grad_rad.cos();
    let grad_sin = grad_rad.sin();

    let is_light_bg = 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] > 170.0;
    let (border_r, border_g, border_b, border_alpha) = if is_light_bg {
        (200.0, 202.0, 208.0, 0.55)
    } else {
        (255.0, 255.0, 255.0, 0.14)
    };

    let segments = stroke_segments();
    let sub_samples: u32 = if size <= 48 { 4 } else { 3 };
    let inv_sub = 1.0 / f64::from(sub_samples);
    let inv_total = 1.0 / f64::from(sub_samples * sub_samples);
    let scale_to_512 = 512.0 / f64::from(size);
    let half_extent = 244.0;
    let corner_radius = 108.0;
    let stroke_half = if size <= 24 {
        STROKE_HALF_WIDTH * 1.18
    } else {
        STROKE_HALF_WIDTH
    };
    let border_width = if size <= 32 { 18.0 } else { 10.0 };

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

                    let mut min_seg = f64::INFINITY;
                    for &(ax, ay, bx, by) in &segments {
                        let d = dist_to_segment(px, py, ax, ay, bx, by);
                        if d < min_seg {
                            min_seg = d;
                        }
                    }

                    let (r, g, b) = if min_seg <= stroke_half {
                        (fg[0], fg[1], fg[2])
                    } else {
                        let base = if let Some(ref stops) = grad_stops {
                            let nx = (px - 256.0) / 512.0;
                            let ny = (py - 256.0) / 512.0;
                            let proj = nx * grad_cos + ny * grad_sin + 0.5;
                            sample_gradient(stops, proj)
                        } else {
                            bg
                        };
                        if d_box > -border_width {
                            (
                                base[0] * (1.0 - border_alpha) + border_r * border_alpha,
                                base[1] * (1.0 - border_alpha) + border_g * border_alpha,
                                base[2] * (1.0 - border_alpha) + border_b * border_alpha,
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
    if Path::new(&meta.ico_path).exists() {
        Some(meta)
    } else {
        None
    }
}

pub fn compute_icon_hash(bg_hex: &str, fg_hex: &str, gradient: Option<&GradientSpec>) -> String {
    let grad_sig = gradient
        .map(|g| {
            let stops = g.stops.as_deref().unwrap_or(&[]).join(",");
            format!("{}:{stops}", g.angle.unwrap_or(135))
        })
        .unwrap_or_default();
    let mut hasher = Sha256::new();
    hasher.update(format!("{bg_hex}|{fg_hex}|{grad_sig}").as_bytes());
    hex::encode(&hasher.finalize()[..8])
}

pub fn icon_ico_path_for_hash(user_data_dir: &Path, hash: &str) -> PathBuf {
    user_data_dir
        .join("dynamic-icons")
        .join(format!("agendamea-{hash}.ico"))
}

pub fn ensure_dynamic_icon_files(
    user_data_dir: &Path,
    bg_hex: &str,
    fg_hex: &str,
    gradient: Option<&GradientSpec>,
) -> AppResult<GeneratedIcons> {
    let icons_dir = user_data_dir.join("dynamic-icons");
    fs::create_dir_all(&icons_dir)?;

    let hash = compute_icon_hash(bg_hex, fg_hex, gradient);

    let ico_path = icons_dir.join(format!("agendamea-{hash}.ico"));
    let tray_png_path = icons_dir.join(format!("tray-{hash}.png"));
    let notif_png_path = icons_dir.join(format!("notif-{hash}.png"));

    let tray_rgba = render_agendamea_rgba(32, bg_hex, fg_hex, gradient);
    let window_rgba = render_agendamea_rgba(64, bg_hex, fg_hex, gradient);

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
                render_agendamea_rgba(sz, bg_hex, fg_hex, gradient)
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
        fs::write(&ico_path, ico_bytes)?;
        fs::write(&tray_png_path, tray_png)?;
        fs::write(&notif_png_path, notif_png)?;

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
        let _ = fs::write(&meta_path, meta_json);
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
        let out = ensure_dynamic_icon_files(dir.path(), "#3b82f6", "#ffffff", Some(&grad)).unwrap();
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

        // Second identical invocation must be a zero-disk-write no-op
        let out2 =
            ensure_dynamic_icon_files(dir.path(), "#3b82f6", "#ffffff", Some(&grad)).unwrap();
        assert!(!out2.changed);
        assert_eq!(out2.hash, out.hash);
    }
}
