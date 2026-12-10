import React, { useMemo } from 'react';

// Minimal, zero-dependency ISO/IEC 18004 QR Code SVG renderer (Versions 1–5,
// Byte mode, Error Correction Level L, single RS block, Mask 0).
// Supports room invite URLs up to 106 UTF-8 bytes and renders in crisp currentColor.

const VERSIONS = [
  { v: 1, size: 21, dataBytes: 19, ecBytes: 7, align: [] },
  { v: 2, size: 25, dataBytes: 34, ecBytes: 10, align: [6, 18] },
  { v: 3, size: 29, dataBytes: 55, ecBytes: 15, align: [6, 22] },
  { v: 4, size: 33, dataBytes: 80, ecBytes: 20, align: [6, 26] },
  { v: 5, size: 37, dataBytes: 108, ecBytes: 26, align: [6, 30] },
];

// Precomputed GF(256) exp/log tables with primitive polynomial 0x11d.
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecBytes) {
  const gen = rsGenerator(ecBytes);
  const rem = new Uint8Array(ecBytes);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecBytes - 1] = 0;
    for (let j = 0; j < ecBytes; j++) {
      rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

function encodeQrMatrix(text) {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSIONS.find((s) => bytes.length <= s.dataBytes - 2);
  if (!spec) return null;

  // 1. Build bit stream: Mode 0100 (Byte) + 8-bit length + payload + terminator + padding.
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  pushBits(0, Math.min(4, spec.dataBytes * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(spec.dataBytes);
  for (let i = 0; i < bits.length / 8; i++) {
    let val = 0;
    for (let b = 0; b < 8; b++) val = (val << 1) | bits[i * 8 + b];
    data[i] = val;
  }
  const padBytes = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < spec.dataBytes; i++, p++) {
    data[i] = padBytes[p & 1];
  }

  const ec = rsRemainder(data, spec.ecBytes);
  const codewords = new Uint8Array(spec.dataBytes + spec.ecBytes);
  codewords.set(data, 0);
  codewords.set(ec, spec.dataBytes);

  // 2. Allocate module matrix (0 = light, 1 = dark) & reserved function-module mask.
  const n = spec.size;
  const mod = Array.from({ length: n }, () => new Uint8Array(n));
  const reserved = Array.from({ length: n }, () => new Uint8Array(n));

  const setFn = (r, c, dark) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    mod[r][c] = dark ? 1 : 0;
    reserved[r][c] = 1;
  };

  // Finder patterns + separators.
  const placeFinder = (row, col) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFn(r, c, inOuter && (onBorder || inCenter));
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // Timing patterns.
  for (let i = 8; i < n - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Alignment patterns (V2..V5).
  for (const r of spec.align) {
    for (const c of spec.align) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFn(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Format info (EC-L = 01, Mask 0 = 000 -> 15-bit format word 0x77C4).
  const FORMAT_BITS = 0x77c4;
  for (let i = 0; i < 15; i++) {
    const bit = (FORMAT_BITS >>> (14 - i)) & 1;
    // Top-left horizontal & vertical copies
    if (i < 6) setFn(8, i, bit);
    else if (i < 8) setFn(8, i + 1, bit);
    else setFn(8, n - 15 + i, bit);

    if (i < 8) setFn(n - 1 - i, 8, bit);
    else if (i < 9) setFn(15 - i, 8, bit);
    else setFn(14 - i, 8, bit);
  }
  // Dark module.
  setFn(4 * spec.v + 9, 8, 1);

  // 3. Place data + EC bits in standard upward/downward 2-column zigzag with Mask 0.
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--; // skip vertical timing column
    for (let step = 0; step < n; step++) {
      const row = upward ? n - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (reserved[row][c]) continue;
        const bit =
          bitIdx < totalBits
            ? (codewords[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1
            : 0;
        bitIdx++;
        const mask = (row + c) % 2 === 0 ? 1 : 0;
        mod[row][c] = bit ^ mask;
      }
    }
    upward = !upward;
  }

  return mod;
}

export default function QrCode({ value, size = 112, label = 'Room invite QR code' }) {
  const matrix = useMemo(() => encodeQrMatrix(value), [value]);
  if (!matrix) return null;

  const n = matrix.length;
  const quiet = 2;
  const viewSize = n + quiet * 2;

  const rects = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        rects.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className="rounded-xl bg-[#FFFFFF] p-1 text-stone-900 dark:bg-stone-100 dark:text-stone-900"
    >
      <path d={rects.join('')} fill="currentColor" />
    </svg>
  );
}
