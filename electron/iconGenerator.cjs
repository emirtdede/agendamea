'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const APP_USER_MODEL_ID = 'dev.vellium.agendamea';
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaToPng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });

  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function parseHexColor(hex, fallback = [24, 24, 27]) {
  if (typeof hex !== 'string') return fallback;
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function sdRoundedBox(px, py, cx, cy, hx, hy, r) {
  const dx = Math.abs(px - cx) - (hx - r);
  const dy = Math.abs(py - cy) - (hy - r);
  const ox = Math.max(dx, 0);
  const oy = Math.max(dy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0) - r;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0) return Math.hypot(wx, wy);
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

const MARK_SCALE = 0.78;
const MARK_OFFSET = (512 * (1 - MARK_SCALE)) / 2;
function mapPt(x, y) {
  return [(x - 4) * MARK_SCALE + MARK_OFFSET, (y + 3) * MARK_SCALE + MARK_OFFSET];
}

const STROKE_SEGMENTS = [
  [...mapPt(144, 378), ...mapPt(252, 128)],
  [...mapPt(252, 128), ...mapPt(294, 224)],
  [...mapPt(332, 312), ...mapPt(360, 378)],
  [...mapPt(202, 288), ...mapPt(252, 336)],
  [...mapPt(252, 336), ...mapPt(376, 198)],
];
const STROKE_HALF_WIDTH = (44 * MARK_SCALE) / 2;

function sampleGradientRgb(stopsRgb, t) {
  const clamped = Math.max(0, Math.min(1, t));
  if (stopsRgb.length === 1) return stopsRgb[0];
  const scaled = clamped * (stopsRgb.length - 1);
  const idx = Math.min(stopsRgb.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  const a = stopsRgb[idx];
  const b = stopsRgb[idx + 1];
  return [
    a[0] + (b[0] - a[0]) * localT,
    a[1] + (b[1] - a[1]) * localT,
    a[2] + (b[2] - a[2]) * localT,
  ];
}

function renderAgendameaPng(size, bgHex, fgHex, gradient = null) {
  const [bgR, bgG, bgB] = parseHexColor(bgHex, [24, 24, 27]);
  const [fgR, fgG, fgB] = parseHexColor(fgHex, [255, 255, 255]);
  const gradStops =
    gradient && Array.isArray(gradient.stops) && gradient.stops.length >= 2
      ? gradient.stops.map((s) => parseHexColor(s, [bgR, bgG, bgB]))
      : null;
  const gradAngleRad = gradStops ? (((Number(gradient.angle) || 135) - 90) * Math.PI) / 180 : 0;
  const gradCos = Math.cos(gradAngleRad);
  const gradSin = Math.sin(gradAngleRad);

  const isLightBg = 0.2126 * bgR + 0.7152 * bgG + 0.0722 * bgB > 170;
  const borderR = isLightBg ? 200 : 255;
  const borderG = isLightBg ? 202 : 255;
  const borderB = isLightBg ? 208 : 255;
  const borderAlpha = isLightBg ? 0.55 : 0.14;

  const rgba = Buffer.alloc(size * size * 4);
  const subSamples = size <= 48 ? 4 : 3;
  const invSub = 1 / subSamples;
  const invTotal = 1 / (subSamples * subSamples);
  const scaleTo512 = 512 / size;
  const halfExtent = 244;
  const cornerRadius = 108;
  const strokeHalf = size <= 24 ? STROKE_HALF_WIDTH * 1.18 : STROKE_HALF_WIDTH;
  const borderWidth = size <= 32 ? 18 : 10;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let sy = 0; sy < subSamples; sy += 1) {
        const py = (y + (sy + 0.5) * invSub) * scaleTo512;
        for (let sx = 0; sx < subSamples; sx += 1) {
          const px = (x + (sx + 0.5) * invSub) * scaleTo512;
          const dBox = sdRoundedBox(px, py, 256, 256, halfExtent, halfExtent, cornerRadius);
          if (dBox > 0) continue;

          let sr = bgR;
          let sg = bgG;
          let sb = bgB;
          if (gradStops) {
            const nx = (px - 256) / 512;
            const ny = (py - 256) / 512;
            const proj = 0.5 + nx * gradCos + ny * gradSin;
            const rgb = sampleGradientRgb(gradStops, proj);
            sr = rgb[0];
            sg = rgb[1];
            sb = rgb[2];
          }

          if (dBox > -borderWidth) {
            sr = sr * (1 - borderAlpha) + borderR * borderAlpha;
            sg = sg * (1 - borderAlpha) + borderG * borderAlpha;
            sb = sb * (1 - borderAlpha) + borderB * borderAlpha;
          }

          let minSeg = Infinity;
          for (let i = 0; i < STROKE_SEGMENTS.length; i += 1) {
            const seg = STROKE_SEGMENTS[i];
            const d = distToSegment(px, py, seg[0], seg[1], seg[2], seg[3]);
            if (d < minSeg) minSeg = d;
          }
          if (minSeg <= strokeHalf) {
            sr = fgR;
            sg = fgG;
            sb = fgB;
          }

          accR += sr;
          accG += sg;
          accB += sb;
          accA += 1;
        }
      }

      const idx = (y * size + x) * 4;
      if (accA > 0) {
        rgba[idx] = Math.round(accR / accA);
        rgba[idx + 1] = Math.round(accG / accA);
        rgba[idx + 2] = Math.round(accB / accA);
        rgba[idx + 3] = Math.round(accA * invTotal * 255);
      }
    }
  }

  return encodeRgbaToPng(size, size, rgba);
}

function buildMultiSizeIcoBuffer(bgHex, fgHex, gradient = null) {
  const frames = ICO_SIZES.map((size) => ({
    size,
    png: renderAgendameaPng(size, bgHex, fgHex, gradient),
  }));

  const headerSize = 6 + frames.length * 16;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);

  let offset = headerSize;
  frames.forEach((frame, idx) => {
    const entryOffset = 6 + idx * 16;
    header[entryOffset] = frame.size >= 256 ? 0 : frame.size;
    header[entryOffset + 1] = frame.size >= 256 ? 0 : frame.size;
    header[entryOffset + 2] = 0;
    header[entryOffset + 3] = 0;
    header.writeUInt16LE(1, entryOffset + 4);
    header.writeUInt16LE(32, entryOffset + 6);
    header.writeUInt32LE(frame.png.length, entryOffset + 8);
    header.writeUInt32LE(offset, entryOffset + 12);
    offset += frame.png.length;
  });

  return {
    icoBuffer: Buffer.concat([header, ...frames.map((f) => f.png)]),
    trayPngBuffer: frames.find((f) => f.size === 32).png,
    windowPngBuffer: frames.find((f) => f.size === 64).png,
    notifPngBuffer: frames.find((f) => f.size === 256).png,
  };
}

function ensureDynamicIconFiles(userDataDir, bgHex, fgHex, gradient = null) {
  const normBg =
    typeof bgHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(bgHex.trim())
      ? bgHex.trim().toLowerCase()
      : '#000000';
  const normFg =
    typeof fgHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(fgHex.trim())
      ? fgHex.trim().toLowerCase()
      : '#ffffff';
  const normGrad =
    gradient && Array.isArray(gradient.stops) && gradient.stops.length >= 2
      ? {
          stops: gradient.stops
            .map((s) => (typeof s === 'string' ? s.trim().toLowerCase() : ''))
            .filter((s) => /^#[0-9a-fA-F]{6}$/.test(s))
            .slice(0, 6),
          angle: Number(gradient.angle) || 135,
        }
      : null;
  const gradSig =
    normGrad && normGrad.stops.length >= 2 ? `${normGrad.angle}:${normGrad.stops.join(',')}` : '';

  const hash = crypto
    .createHash('sha1')
    .update(`${normBg}:${normFg}:${gradSig}:v2`)
    .digest('hex')
    .slice(0, 12);

  const iconsDir = path.join(userDataDir, 'icons');
  fs.mkdirSync(iconsDir, { recursive: true });

  const icoPath = path.join(iconsDir, `agendamea-${hash}.ico`);
  const trayPngPath = path.join(iconsDir, `agendamea-${hash}-32.png`);
  const notifPngPath = path.join(iconsDir, `agendamea-${hash}-256.png`);
  const metaPath = path.join(userDataDir, 'active-icon.json');

  const filesExist =
    fs.existsSync(icoPath) && fs.existsSync(trayPngPath) && fs.existsSync(notifPngPath);

  if (filesExist) {
    try {
      if (fs.existsSync(metaPath)) {
        const existing = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (
          existing &&
          existing.bg === normBg &&
          existing.fg === normFg &&
          (existing.gradSig || '') === gradSig &&
          existing.icoPath === icoPath
        ) {
          return { bg: normBg, fg: normFg, icoPath, trayPngPath, notifPngPath };
        }
      }
    } catch {
      // Fall through to rewrite active-icon.json
    }
  }

  let regenerated = false;
  if (!filesExist) {
    regenerated = true;
    const { icoBuffer, trayPngBuffer, notifPngBuffer } = buildMultiSizeIcoBuffer(
      normBg,
      normFg,
      normGrad && normGrad.stops.length >= 2 ? normGrad : null,
    );
    const tmpIco = `${icoPath}.tmp`;
    const tmpPng = `${trayPngPath}.tmp`;
    const tmpNotifPng = `${notifPngPath}.tmp`;
    fs.writeFileSync(tmpIco, icoBuffer);
    fs.renameSync(tmpIco, icoPath);
    fs.writeFileSync(tmpPng, trayPngBuffer);
    fs.renameSync(tmpPng, trayPngPath);
    fs.writeFileSync(tmpNotifPng, notifPngBuffer);
    fs.renameSync(tmpNotifPng, notifPngPath);
  }

  try {
    fs.writeFileSync(
      metaPath,
      JSON.stringify(
        { bg: normBg, fg: normFg, gradSig, icoPath, trayPngPath, notifPngPath },
        null,
        2,
      ),
      'utf8',
    );
  } catch {
    // Ignore metadata write failure
  }

  if (regenerated) {
    try {
      const keep = new Set([
        path.basename(icoPath),
        path.basename(trayPngPath),
        path.basename(notifPngPath),
      ]);
      for (const file of fs.readdirSync(iconsDir)) {
        if (file.startsWith('agendamea-') && !keep.has(file)) {
          try {
            fs.rmSync(path.join(iconsDir, file), { force: true });
          } catch {
            // Ignore locked icon file
          }
        }
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  return { bg: normBg, fg: normFg, icoPath, trayPngPath, notifPngPath };
}

function readSavedActiveIcon(userDataDir) {
  try {
    const metaPath = path.join(userDataDir, 'active-icon.json');
    if (!fs.existsSync(metaPath)) return null;
    const data = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    if (data && typeof data.icoPath === 'string' && fs.existsSync(data.icoPath)) {
      return data;
    }
  } catch {
    // Ignore unreadable cache
  }
  return null;
}

module.exports = {
  APP_USER_MODEL_ID,
  renderAgendameaPng,
  buildMultiSizeIcoBuffer,
  ensureDynamicIconFiles,
  readSavedActiveIcon,
};
