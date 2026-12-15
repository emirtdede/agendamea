import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'installer', 'Agendamea.Setup');
const TAURI_ICONS_DIR = path.join(ROOT, 'src-tauri', 'icons');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TAURI_ICONS_DIR, { recursive: true });

function monogramPaths(strokeColor = '#ffffff', accentColor = '#ffffff') {
  return `
    <g transform="translate(-4 3)" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M 144 378 L 252 128 L 294 224" stroke="${strokeColor}" stroke-width="40" />
      <path d="M 332 312 L 360 378" stroke="${strokeColor}" stroke-width="40" />
      <path d="M 202 288 L 252 336 L 376 198" stroke="${accentColor}" stroke-width="40" />
    </g>
  `;
}

function encodeIco(frames) {
  const count = frames.length;
  const headerSize = 6 + count * 16;
  const header = Buffer.alloc(headerSize);

  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  let offset = headerSize;
  for (let i = 0; i < count; i++) {
    const { size, buffer } = frames[i];
    const entryOffset = 6 + i * 16;
    header.writeUInt8(size >= 256 ? 0 : size, entryOffset + 0);
    header.writeUInt8(size >= 256 ? 0 : size, entryOffset + 1);
    header.writeUInt8(0, entryOffset + 2);
    header.writeUInt8(0, entryOffset + 3);
    header.writeUInt16LE(1, entryOffset + 4);
    header.writeUInt16LE(32, entryOffset + 6);
    header.writeUInt32LE(buffer.length, entryOffset + 8);
    header.writeUInt32LE(offset, entryOffset + 12);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...frames.map((f) => f.buffer)]);
}

async function renderIco(svgString) {
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const frames = [];
  for (const size of sizes) {
    const buffer = await sharp(Buffer.from(svgString), { density: 288 })
      .resize(size, size, {
        fit: 'contain',
        kernel: sharp.kernel.lanczos3,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png({ compressionLevel: 9, palette: false })
      .toBuffer();
    frames.push({ size, buffer });
  }
  return encodeIco(frames);
}

const installerIconSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="inst-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1e1e24" />
      <stop offset="100%" stop-color="#09090b" />
    </linearGradient>
    <linearGradient id="inst-edge" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.2" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.04" />
    </linearGradient>
  </defs>
  <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#inst-bg)" />
  <rect x="20" y="20" width="472" height="472" rx="108" fill="none" stroke="url(#inst-edge)" stroke-width="4" />
  ${monogramPaths('#ffffff', '#ffffff')}
</svg>
`;

async function main() {
  const ico = await renderIco(installerIconSvg);
  fs.writeFileSync(path.join(OUT_DIR, 'installer.ico'), ico);
  fs.writeFileSync(path.join(TAURI_ICONS_DIR, 'icon.ico'), ico);
  console.log(
    'Generated Windows 11 WPF setup icon in installer/Agendamea.Setup/installer.ico and src-tauri/icons/icon.ico.',
  );
}

main().catch((err) => {
  console.error('Installer asset generation failed:', err);
  process.exit(1);
});
