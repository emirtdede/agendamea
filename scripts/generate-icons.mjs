import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const ICONS_DIR = path.join(PUBLIC_DIR, 'icons');
const WINDOWS_DIR = path.join(ICONS_DIR, 'windows');
const APPX_DIR = path.join(ROOT, 'assets', 'store', 'appx');
const LOGOS_DIR = path.join(PUBLIC_DIR, 'logos');

for (const dir of [PUBLIC_DIR, ICONS_DIR, WINDOWS_DIR, APPX_DIR, LOGOS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeStoreAsset(fileName, buffer) {
  fs.writeFileSync(path.join(WINDOWS_DIR, fileName), buffer);
  fs.writeFileSync(path.join(APPX_DIR, fileName), buffer);
}

const EMBLEM_PATHS_512 = [
  'M427.45 82 L417.61 84.04 L405.05 87.43 L391.8 91.85 L369.74 101.01 L350.72 110.86 L327.98 125.12 L306.59 141.08 L292.33 153.3 L279.43 165.52 L269.58 175.71 L258.38 188.27 L248.87 199.81 L238.35 213.73 L234.61 217.13 L229.18 219.84 L226.46 220.52 L218.31 220.18 L209.15 217.47 L202.02 214.41 L191.15 208.64 L178.59 200.83 L167.05 193.02 L152.79 182.16 L153.47 181.82 L161.28 186.91 L180.63 197.77 L202.02 207.62 L209.83 210.34 L216.96 212.03 L223.75 212.37 L228.16 211.01 L227.82 210 L218.99 198.11 L208.13 184.87 L202.02 179.44 L197.26 176.38 L192.51 174.01 L187.76 172.31 L177.57 170.27 L135.13 170.27 L146.34 181.14 L154.15 189.63 L164.67 202.19 L176.55 218.14 L186.74 233.42 L195.57 248.36 L204.73 265.68 L212.2 282.31 L223.41 288.42 L229.52 274.5 L237.67 258.21 L248.87 238.52 L266.52 211.69 L283.5 189.63 L298.44 172.65 L309.3 161.45 L321.87 149.56 L341.22 133.27 L355.48 122.74 L356.16 123.08 L339.86 137 L318.81 157.71 L300.82 178.08 L285.54 197.77 L269.24 221.54 L254.98 245.31 L242.08 270.09 L236.31 282.65 L232.23 292.84 L269.92 273.15 L277.39 255.83 L284.52 241.57 L291.65 228.33 L301.83 211.01 L318.81 185.55 L337.14 161.79 L348.01 149.22 L358.19 138.36 L368.38 128.17 L381.62 115.95 L401.65 99.65 L415.23 89.81 Z',
  'M376.87 355.99 L373.47 353.95 L344.27 339.35 L343.59 339.35 L334.77 344.1 L334.09 347.5 L332.73 350.55 L329 354.29 L223.75 410.65 L215.94 413.02 L209.15 413.7 L239.02 430 L240.04 430 Z',
  'M376.87 272.13 L334.43 251.42 L335.45 254.81 L335.45 259.23 L334.77 261.94 L331.71 267.03 L327.64 270.77 L262.11 305.06 L249.89 311.85 L242.76 315.24 L224.76 325.09 L216.62 327.81 L209.15 328.83 L239.7 344.78 Z',
  'M376.87 313.89 L359.55 305.06 L358.19 304.72 L357.51 304.04 L355.48 303.36 L354.8 302.68 L354.12 302.68 L344.27 297.59 L343.25 297.59 L334.77 302 L334.09 302.68 L334.09 305.4 L333.07 307.78 L329.33 311.85 L327.3 313.21 L315.08 319.32 L309.98 322.37 L298.44 328.15 L288.93 333.58 L277.39 339.35 L224.09 367.87 L215.26 370.59 L209.15 371.26 L239.02 387.22 L240.04 387.22 Z',
  'M102.2 272.13 L102.2 272.47 L130.72 287.07 L190.81 318.98 L196.59 321.02 L201.68 322.04 L210.84 322.04 L214.92 321.36 L222.05 318.98 L232.57 313.55 L232.57 313.21 L151.43 270.77 L147.02 266.69 L144.64 262.96 L143.62 259.56 L143.62 254.81 L144.64 251.42 Z',
  'M102.2 355.99 L151.09 382.13 L187.42 402.16 L195.23 405.56 L199.3 406.57 L205.07 406.91 L205.41 407.25 L213.9 406.57 L221.71 404.2 L232.57 398.43 L151.09 354.97 L148.37 352.93 L146.34 350.55 L144.98 347.5 L144.3 344.1 L135.13 339.35 L104.92 354.29 Z',
  'M102.2 313.89 L169.08 349.88 L179.95 355.31 L188.1 360.06 L195.23 363.12 L201.34 364.47 L213.22 364.13 L221.37 361.76 L232.57 355.99 L151.77 313.21 L149.73 311.85 L146 307.78 L144.98 305.4 L144.64 302.34 L135.47 297.59 L122.23 303.7 Z',
  'M299.46 234.78 L295.04 242.59 L288.93 254.81 L288.93 255.49 L316.43 269.07 L317.11 269.07 L323.9 265.34 L327.3 261.94 L328.66 258.55 L328.32 253.79 L326.28 250.06 L323.22 247 L320.17 244.97 Z',
  'M176.89 236.48 L176.21 236.48 L158.9 244.97 L153.47 249.04 L151.77 251.42 L150.41 254.81 L150.41 258.89 L151.77 261.94 L155.16 265.34 L157.88 267.03 L162.63 269.07 L188.78 256.17 L181.65 243.61 Z',
];

/**
 * Master Vellium Tasks vector emblem paths inside a 512x512 coordinate space (optically centered).
 */
function monogramPaths(fillColor = '#ffffff') {
  return `
    <g fill="${fillColor}">
      ${EMBLEM_PATHS_512.map((d) => `<path d="${d}" />`).join('\n      ')}
    </g>
  `;
}

/** Standard rounded squircle app icon (transparent outer corners, crisp dark tile) */
const masterIconSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="ag-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1e1e24" />
      <stop offset="100%" stop-color="#09090b" />
    </linearGradient>
    <linearGradient id="ag-edge" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.2" />
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.04" />
    </linearGradient>
  </defs>
  <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#ag-bg)" />
  <rect x="20" y="20" width="472" height="472" rx="108" fill="none" stroke="url(#ag-edge)" stroke-width="4" />
  ${monogramPaths('#ffffff', '#ffffff')}
</svg>
`;

/** Full-bleed maskable / tile icon (15% safe zone padding on all sides for Android & Windows tiles) */
const maskableIconSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="ag-mask-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1e1e24" />
      <stop offset="100%" stop-color="#09090b" />
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="512" height="512" fill="url(#ag-mask-bg)" />
  <g transform="translate(256 256) scale(0.72) translate(-256 -256)">
    ${monogramPaths('#ffffff', '#ffffff')}
  </g>
</svg>
`;

/** Microsoft Store AppX LockScreen BadgeLogo (monochrome white on transparent) */
const badgeLogoSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <g transform="translate(256 256) scale(1.24) translate(-256 -256)">
    ${monogramPaths('#ffffff')}
  </g>
</svg>
`;

/** README canonical solid black squircle logo (no white outer stroke per Vellium brand rules) */
const readmeLogoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="108" height="108" fill="none">
  <rect x="4" y="4" width="56" height="56" rx="14" fill="#000000" />
  <g transform="translate(1.792 1.792) scale(0.118)" fill="#ffffff">
    ${EMBLEM_PATHS_512.map((d) => `<path d="${d}" />`).join('\n    ')}
  </g>
</svg>
`;

/** Standalone light & dark marks for UI / docs */
const markLightSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect x="16" y="16" width="480" height="480" rx="112" fill="#09090b" />
  ${monogramPaths('#ffffff', '#ffffff')}
</svg>
`;

const markDarkSvg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect x="16" y="16" width="480" height="480" rx="112" fill="#111114" stroke="#ffffff" stroke-opacity="0.18" stroke-width="6" />
  ${monogramPaths('#fafafa', '#fafafa')}
</svg>
`;

/** Horizontal brand lockups (Light & Dark themes - default dark obsidian emblem) */
function horizontalLogoSvg(mode) {
  const isDark = mode === 'dark';
  const tileFill = isDark ? '#111114' : '#09090b';
  const tileStroke = isDark ? ' stroke="#ffffff" stroke-opacity="0.18" stroke-width="8"' : '';
  const glyphStroke = '#ffffff';
  const textFill = isDark ? '#fafafa' : '#09090b';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 160" width="640" height="160">
  <g transform="translate(20 20) scale(0.234375)">
    <rect x="16" y="16" width="480" height="480" rx="112" fill="${tileFill}"${tileStroke} />
    ${monogramPaths(glyphStroke, glyphStroke)}
  </g>
  <text
    x="164"
    y="101"
    fill="${textFill}"
    font-family="'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif"
    font-size="60"
    font-weight="700"
    letter-spacing="-1.6"
  >Vellium Tasks</text>
</svg>
`;
}

/** Wide Windows Tile & Splash Screen SVG generator */
function wideTileSvg(width, height, withWordmark = true) {
  const iconSize = Math.round(height * 0.44);
  const iconScale = iconSize / 512;
  if (!withWordmark) {
    const x = Math.round((width - iconSize) / 2);
    const y = Math.round((height - iconSize) / 2);
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="w-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#18181b" />
      <stop offset="100%" stop-color="#09090b" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#w-bg)" />
  <g transform="translate(${x} ${y}) scale(${iconScale})">
    ${monogramPaths('#ffffff', '#ffffff')}
  </g>
</svg>
`;
  }

  const fontSize = Math.round(height * 0.16);
  const gap = Math.round(height * 0.075);
  const approxTextWidth = Math.round(fontSize * 6.55);
  const totalContentWidth = iconSize + gap + approxTextWidth;
  const startX = Math.max(Math.round(width * 0.06), Math.round((width - totalContentWidth) / 2));
  const iconY = Math.round((height - iconSize) / 2);
  const textX = startX + iconSize + gap;
  const textY = Math.round(height / 2 + fontSize * 0.34);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="w-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#18181b" />
      <stop offset="100%" stop-color="#09090b" />
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#w-bg)" />
  <g transform="translate(${startX} ${iconY}) scale(${iconScale})">
    <rect x="16" y="16" width="480" height="480" rx="112" fill="#27272a" stroke="#ffffff" stroke-opacity="0.14" stroke-width="6" />
    ${monogramPaths('#ffffff', '#ffffff')}
  </g>
  <text
    x="${textX}"
    y="${textY}"
    fill="#fafafa"
    font-family="'Segoe UI', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
    font-size="${fontSize}"
    font-weight="700"
    letter-spacing="${(-fontSize * 0.025).toFixed(1)}"
  >Vellium Tasks</text>
</svg>
`;
}

/**
 * Encodes multiple PNG buffers into a single valid Windows multi-resolution .ico file.
 * Supports modern Windows Vista/7/10/11 PNG-compressed ICO frames up to 256x256.
 */
function encodeIco(frames) {
  const count = frames.length;
  const headerSize = 6 + count * 16;
  const header = Buffer.alloc(headerSize);

  // ICONDIR
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type 1 = ICO
  header.writeUInt16LE(count, 4);

  let offset = headerSize;
  for (let i = 0; i < count; i++) {
    const { size, buffer } = frames[i];
    const entryOffset = 6 + i * 16;
    header.writeUInt8(size >= 256 ? 0 : size, entryOffset + 0); // Width (0 means 256)
    header.writeUInt8(size >= 256 ? 0 : size, entryOffset + 1); // Height (0 means 256)
    header.writeUInt8(0, entryOffset + 2); // Color palette
    header.writeUInt8(0, entryOffset + 3); // Reserved
    header.writeUInt16LE(1, entryOffset + 4); // Color planes
    header.writeUInt16LE(32, entryOffset + 6); // Bits per pixel
    header.writeUInt32LE(buffer.length, entryOffset + 8); // Image size
    header.writeUInt32LE(offset, entryOffset + 12); // Image offset
    offset += buffer.length;
  }

  return Buffer.concat([header, ...frames.map((f) => f.buffer)]);
}

async function renderPng(svgString, width, height = width, nativeWidth = 512) {
  // 2x supersampling relative to the SVG's own coordinate width, capped safely
  const targetScale = Math.max(width / nativeWidth, 1);
  const density = Math.min(288, Math.max(72, Math.ceil(targetScale * 144)));
  return sharp(Buffer.from(svgString), { density })
    .resize(width, height, {
      fit: 'contain',
      kernel: sharp.kernel.lanczos3,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9, palette: false })
    .toBuffer();
}

async function main() {
  // 1. Write vector SVG brand assets
  fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.svg'), masterIconSvg, 'utf8');
  fs.writeFileSync(path.join(ROOT, 'assets', 'vellium-tasks-logo.svg'), readmeLogoSvg, 'utf8');
  fs.writeFileSync(path.join(LOGOS_DIR, 'vellium-tasks-mark-light.svg'), markLightSvg, 'utf8');
  fs.writeFileSync(path.join(LOGOS_DIR, 'vellium-tasks-mark-dark.svg'), markDarkSvg, 'utf8');
  fs.writeFileSync(
    path.join(LOGOS_DIR, 'vellium-tasks-logo-light.svg'),
    horizontalLogoSvg('light'),
    'utf8',
  );
  fs.writeFileSync(
    path.join(LOGOS_DIR, 'vellium-tasks-logo-dark.svg'),
    horizontalLogoSvg('dark'),
    'utf8',
  );

  // High-res PNG logos
  fs.writeFileSync(
    path.join(LOGOS_DIR, 'vellium-tasks-logo-light.png'),
    await sharp(Buffer.from(horizontalLogoSvg('light')), { density: 288 })
      .resize(1280, 320)
      .png({ compressionLevel: 9 })
      .toBuffer(),
  );
  fs.writeFileSync(
    path.join(LOGOS_DIR, 'vellium-tasks-logo-dark.png'),
    await sharp(Buffer.from(horizontalLogoSvg('dark')), { density: 288 })
      .resize(1280, 320)
      .png({ compressionLevel: 9 })
      .toBuffer(),
  );

  // 2. Multi-resolution Windows ICO (16, 24, 32, 48, 64, 128, 256)
  const icoSizes = [16, 24, 32, 48, 64, 128, 256];
  const icoFrames = [];
  for (const size of icoSizes) {
    const buffer = await renderPng(masterIconSvg, size);
    icoFrames.push({ size, buffer });
  }
  const icoBuffer = encodeIco(icoFrames);
  fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.ico'), icoBuffer);
  fs.writeFileSync(path.join(ICONS_DIR, 'vellium-tasks.ico'), icoBuffer);

  // 3. Standard Favicon & Web Icon PNGs
  for (const size of [16, 32, 48, 64, 96, 128, 256, 512, 1024]) {
    const png = await renderPng(masterIconSvg, size);
    if (size <= 256) {
      fs.writeFileSync(path.join(ICONS_DIR, `favicon-${size}x${size}.png`), png);
    } else {
      fs.writeFileSync(path.join(ICONS_DIR, `icon-${size}x${size}.png`), png);
    }
  }

  // 4. Complete Windows 10/11 & Microsoft Store (MSIX / UWP) Asset Pack
  const windowsSquarePacks = [
    [
      'SmallTile',
      [
        ['scale-100', 71],
        ['scale-125', 89],
        ['scale-150', 107],
        ['scale-200', 142],
        ['scale-400', 284],
      ],
    ],
    [
      'Square150x150Logo',
      [
        ['scale-100', 150],
        ['scale-125', 188],
        ['scale-150', 225],
        ['scale-200', 300],
        ['scale-400', 600],
      ],
    ],
    [
      'LargeTile',
      [
        ['scale-100', 310],
        ['scale-125', 388],
        ['scale-150', 465],
        ['scale-200', 620],
        ['scale-400', 1240],
      ],
    ],
    [
      'Square44x44Logo',
      [
        ['scale-100', 44],
        ['scale-125', 55],
        ['scale-150', 66],
        ['scale-200', 88],
        ['scale-400', 176],
      ],
    ],
    [
      'StoreLogo',
      [
        ['scale-100', 50],
        ['scale-125', 63],
        ['scale-150', 75],
        ['scale-200', 100],
        ['scale-400', 200],
      ],
    ],
    [
      'BadgeLogo',
      [
        ['scale-100', 24],
        ['scale-125', 30],
        ['scale-150', 36],
        ['scale-200', 48],
        ['scale-400', 96],
      ],
    ],
  ];

  for (const [prefix, scales] of windowsSquarePacks) {
    const svg =
      prefix === 'BadgeLogo'
        ? badgeLogoSvg
        : prefix === 'Square44x44Logo'
          ? masterIconSvg
          : maskableIconSvg;
    for (const [scaleName, size] of scales) {
      const buf = await renderPng(svg, size);
      writeStoreAsset(`${prefix}.${scaleName}.png`, buf);
      if (scaleName === 'scale-100') {
        // Unqualified base asset ensures MSIX manifest references resolve cleanly across all DPI scales
        writeStoreAsset(`${prefix}.png`, buf);
      }
    }
  }

  // Windows Taskbar / AppList targetsize icons (unplated crisp icons)
  for (const targetSize of [16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256]) {
    const buf = await renderPng(masterIconSvg, targetSize);
    writeStoreAsset(`Square44x44Logo.targetsize-${targetSize}.png`, buf);
    writeStoreAsset(`Square44x44Logo.altform-unplated_targetsize-${targetSize}.png`, buf);
  }

  // Windows Wide310x150Logo & SplashScreen
  const windowsWidePacks = [
    [
      'Wide310x150Logo',
      [
        ['scale-100', 310, 150],
        ['scale-125', 388, 188],
        ['scale-150', 465, 225],
        ['scale-200', 620, 300],
        ['scale-400', 1240, 600],
      ],
    ],
    [
      'SplashScreen',
      [
        ['scale-100', 620, 300],
        ['scale-125', 775, 375],
        ['scale-150', 930, 450],
        ['scale-200', 1240, 600],
        ['scale-400', 2480, 1200],
      ],
    ],
  ];

  for (const [prefix, dims] of windowsWidePacks) {
    for (const [scaleName, w, h] of dims) {
      const buf = await renderPng(wideTileSvg(w, h, true), w, h, w);
      writeStoreAsset(`${prefix}.${scaleName}.png`, buf);
      if (scaleName === 'scale-100') {
        writeStoreAsset(`${prefix}.png`, buf);
      }
    }
  }

  console.log(
    'Generated complete Vellium Tasks icon, logo, favicon.ico, and Windows/Microsoft Store asset suite.',
  );
}

main().catch((err) => {
  console.error('Icon generation failed:', err);
  process.exit(1);
});
