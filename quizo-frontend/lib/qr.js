/**
 * Lightweight Pure-JS QR Code Generator (Version 2 & 3, Byte Mode, EC Level L)
 * Produces a valid, scannable 2D QR module matrix for short join URLs & codes
 * with zero external dependencies.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(function initGalois() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecCount) {
  let poly = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return Array.from(res.slice(data.length));
}

// Version specs for EC Level L: [size, dataCodewords, ecCodewords, alignmentCenter]
const VERSION_SPECS = [
  { version: 2, size: 25, dataCw: 34, ecCw: 10, align: [6, 18] },
  { version: 3, size: 29, dataCw: 55, ecCw: 15, align: [6, 22] },
  { version: 4, size: 33, dataCw: 80, ecCw: 20, align: [6, 26] },
];

export function generateQrMatrix(text) {
  const bytes = new TextEncoder().encode(text);
  const spec =
    VERSION_SPECS.find((s) => bytes.length + 2 <= s.dataCw) ||
    VERSION_SPECS[VERSION_SPECS.length - 1];

  const maxBytes = spec.dataCw - 2;
  const payload = bytes.slice(0, maxBytes);

  // Build bit stream: Mode 0100 (byte), 8-bit length, payload, terminator, pad
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);
  pushBits(0, Math.min(4, spec.dataCw * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    dataCw.push(byte);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCw.length < spec.dataCw) {
    dataCw.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  const ecCw = rsEncode(dataCw, spec.ecCw);
  const allCw = [...dataCw, ...ecCw];
  const allBits = [];
  for (const cw of allCw) {
    for (let i = 7; i >= 0; i--) allBits.push((cw >> i) & 1);
  }

  const n = spec.size;
  const grid = Array.from({ length: n }, () => new Array(n).fill(null));
  const reserved = Array.from({ length: n }, () => new Array(n).fill(false));

  const setModule = (r, c, val, lock = true) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    grid[r][c] = val ? 1 : 0;
    if (lock) reserved[r][c] = true;
  };

  // Finder patterns + separators
  const placeFinder = (row, col) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inBounds = row + r >= 0 && row + r < n && col + c >= 0 && col + c < n;
        if (!inBounds) continue;
        const isBorder = r === -1 || r === 7 || c === -1 || c === 7;
        const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
        const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setModule(row + r, col + c, !isBorder && (isOuter || isInner));
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // Alignment pattern
  const ar = spec.align[1];
  const ac = spec.align[1];
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const dark = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
      setModule(ar + r, ac + c, dark);
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    if (!reserved[6][i]) setModule(6, i, i % 2 === 0);
    if (!reserved[i][6]) setModule(i, 6, i % 2 === 0);
  }

  // Dark module & reserve format info areas
  setModule(4 * spec.version + 9, 8, true);
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) reserved[8][i] = true;
    if (!reserved[i][8]) reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 1 - i] = true;
    reserved[n - 1 - i][8] = true;
  }

  // Place data bits in zig-zag order
  let bitIdx = 0;
  let dir = -1;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const row = dir === -1 ? n - 1 - step : step;
      for (const offset of [0, -1]) {
        const c = col + offset;
        if (!reserved[row][c]) {
          const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
          // Apply mask 0: (row + col) % 2 === 0
          const masked = (row + c) % 2 === 0 ? bit ^ 1 : bit;
          grid[row][c] = masked;
        }
      }
    }
    dir *= -1;
  }

  // Format info for EC Level L (01) + Mask 0 (000) -> 15-bit BCH: 111011111000100
  const formatBits = "111011111000100".split("").map(Number);
  const fmtCoordsA = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const fmtCoordsB = [
    [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
    [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1],
  ];
  for (let i = 0; i < 15; i++) {
    grid[fmtCoordsA[i][0]][fmtCoordsA[i][1]] = formatBits[i];
    grid[fmtCoordsB[i][0]][fmtCoordsB[i][1]] = formatBits[i];
  }

  return grid;
}
