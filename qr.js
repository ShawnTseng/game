/*
 * qr.js: a QR code (ISO/IEC 18004) for one short line of text, written here rather than downloaded.
 * Byte mode, error correction M (a code still reads with about 15% of it smudged), versions 1 to 10
 * (up to 213 bytes; the game's link is about 83), the mask that scores lowest by the standard's
 * four penalty rules. QR.make(text) gives { size, dark(x, y) }; QR.path(text) the dark modules as one
 * SVG path, 4 modules of quiet margin included, for an <svg viewBox="0 0 n n">.
 *
 * The layout follows the standard step by step: the finder, timing and alignment patterns, the
 * format bits (BCH, masked with 0x5412) and, from version 7, the version bits; the data as
 * 0100 + its length + its bytes, padded with 0xEC 0x11; Reed-Solomon (GF(256), 0x11D) per block,
 * the blocks interleaved, then placed two columns at a time upward and downward from the bottom
 * right. test-cloud.mjs reads a code back module by module and checks every block's Reed-Solomon
 * remainder; ship/cloud-check.mjs has Chrome's own reader (BarcodeDetector) read the one on screen.
 *
 * Browser: plain <script> before game.js; sets globalThis.QR. Node: import it.
 */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module && module.exports;
  const api = factory();
  if (node) module.exports = api;
  if (root) root.QR = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Error correction M, versions 1 to 10: codewords of correction per block, and blocks.
  const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const MAX_V = 10;
  const FORMAT_M = 0; // M's two bits in the format information (L 1, M 0, Q 3, H 2)

  /** Modules for data and correction (everything but the fixed patterns and the format and version bits). */
  function rawModules(v) {
    let n = (16 * v + 128) * v + 64;
    if (v >= 2) {
      const a = Math.floor(v / 7) + 2;
      n -= (25 * a - 10) * a - 55;
      if (v >= 7) n -= 36;
    }
    return n;
  }
  function dataCodewords(v) {
    return Math.floor(rawModules(v) / 8) - ECC[v] * BLOCKS[v];
  }
  /** The most bytes version v holds at M. */
  function capacity(v) {
    return Math.floor((dataCodewords(v) * 8 - 4 - (v < 10 ? 8 : 16)) / 8);
  }
  function alignAt(v) {
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2, size = v * 4 + 17;
    const step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
    const out = [6];
    for (let p = size - 7; out.length < n; p -= step) out.splice(1, 0, p);
    return out;
  }

  // ---------------------------------------------------------------- Reed-Solomon over GF(256)

  function mul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z;
  }
  function divisor(degree) {
    const out = new Array(degree).fill(0);
    out[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < out.length; j++) {
        out[j] = mul(out[j], root);
        if (j + 1 < out.length) out[j] ^= out[j + 1];
      }
      root = mul(root, 0x02);
    }
    return out;
  }
  function remainder(data, div) {
    const out = div.map(() => 0);
    for (const b of data) {
      const f = b ^ out.shift();
      out.push(0);
      div.forEach((c, i) => { out[i] ^= mul(c, f); });
    }
    return out;
  }

  // ---------------------------------------------------------------- the code

  function utf8(s) {
    return Array.from(new TextEncoder().encode(String(s)));
  }

  /** The data codewords for text at version v (mode, length, bytes, terminator, padding). */
  function codewords(bytes, v) {
    const bits = [];
    const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4);
    put(bytes.length, v < 10 ? 8 : 16);
    for (const b of bytes) put(b, 8);
    const cap = dataCodewords(v) * 8;
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
    const out = [];
    for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
    return out;
  }

  /** Data and correction interleaved, in the order they are placed. */
  function interleaved(data, v) {
    const nb = BLOCKS[v], ecLen = ECC[v], raw = Math.floor(rawModules(v) / 8);
    const short = nb - (raw % nb), shortLen = Math.floor(raw / nb);
    const div = divisor(ecLen), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const dat = data.slice(k, k + shortLen - ecLen + (i < short ? 0 : 1));
      k += dat.length;
      const ecc = remainder(dat, div);
      if (i < short) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    const out = [];
    for (let i = 0; i < blocks[0].length; i++) {
      blocks.forEach((b, j) => { if (i !== shortLen - ecLen || j >= short) out.push(b[i]); });
    }
    return out;
  }

  const MASKS = [
    (x, y) => (x + y) % 2 === 0,
    (x, y) => y % 2 === 0,
    (x) => x % 3 === 0,
    (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
  ];

  function grid(v) {
    const size = v * 4 + 17;
    const dark = [], fixed = [];
    for (let y = 0; y < size; y++) { dark.push(new Array(size).fill(false)); fixed.push(new Array(size).fill(false)); }
    const set = (x, y, d) => { dark[y][x] = d; fixed[y][x] = true; };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
      }
    }
    const al = alignAt(v), last = al.length - 1;
    al.forEach((ax, i) => al.forEach((ay, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    format(set, size, 0); // reserve the format areas (written for real after the mask is chosen)
    if (v >= 7) {
      let rem = v;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bits = (v << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const d = ((bits >>> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3);
        set(a, b, d);
        set(b, a, d);
      }
    }
    return { size: size, dark: dark, fixed: fixed, set: set };
  }

  /** The 15 format bits for mask m at M. */
  function formatBits(m) {
    const data = (FORMAT_M << 3) | m;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }
  function format(set, size, m) {
    const bits = formatBits(m), bit = (i) => ((bits >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true); // the one module that is always dark
  }

  /** Every module the data fills, in the order the standard places them (two columns at a time, up then down). */
  function order(size, fixed) {
    const out = [];
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
          if (!fixed[y][x]) out.push([x, y]);
        }
      }
    }
    return out;
  }

  function penalty(dark, size) {
    let score = 0;
    const lines = (get) => {
      for (let a = 0; a < size; a++) {
        let color = false, run = 0;
        const hist = [0, 0, 0, 0, 0, 0, 0];
        const add = (len) => { if (hist[0] === 0) len += size; hist.pop(); hist.unshift(len); };
        const finders = () => {
          const n = hist[1];
          const core = n > 0 && hist[2] === n && hist[3] === n * 3 && hist[4] === n && hist[5] === n;
          return (core && hist[0] >= n * 4 && hist[6] >= n ? 1 : 0) + (core && hist[6] >= n * 4 && hist[0] >= n ? 1 : 0);
        };
        for (let b = 0; b < size; b++) {
          if (get(a, b) === color) {
            run++;
            if (run === 5) score += 3;
            else if (run > 5) score++;
          } else {
            add(run);
            if (!color) score += finders() * 40;
            color = get(a, b);
            run = 1;
          }
        }
        if (color) { add(run); run = 0; }
        add(run + size);
        score += finders() * 40;
      }
    };
    lines((a, b) => dark[a][b]);
    lines((a, b) => dark[b][a]);
    let n = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (dark[y][x]) n++;
      if (x < size - 1 && y < size - 1) {
        const c = dark[y][x];
        if (c === dark[y][x + 1] && c === dark[y + 1][x] && c === dark[y + 1][x + 1]) score += 3;
      }
    }
    const total = size * size;
    score += (Math.ceil(Math.abs(n * 20 - total * 10) / total) - 1) * 10;
    return score;
  }

  /** The code for text: { version, mask, size, dark(x, y) }. Throws when the text is longer than version 10 holds (213 bytes). */
  function make(text) {
    const bytes = utf8(text);
    let v = 1;
    while (v <= MAX_V && capacity(v) < bytes.length) v++;
    if (v > MAX_V) throw new Error('qr: too long for version 10');
    const all = interleaved(codewords(bytes, v), v);
    const g = grid(v), cells = order(g.size, g.fixed);
    let best = null;
    for (let m = 0; m < 8; m++) {
      const dark = g.dark.map((row) => row.slice());
      cells.forEach(([x, y], i) => {
        const bit = i < all.length * 8 ? ((all[i >>> 3] >>> (7 - (i & 7))) & 1) === 1 : false;
        dark[y][x] = bit !== MASKS[m](x, y);
      });
      format((x, y, d) => { dark[y][x] = d; }, g.size, m);
      const p = penalty(dark, g.size);
      if (!best || p < best.p) best = { p: p, m: m, dark: dark };
    }
    return { version: v, mask: best.m, size: g.size, dark: (x, y) => best.dark[y][x], rows: best.dark };
  }

  /** The dark modules as one SVG path, 4 modules of quiet margin around: { d, n } for viewBox 0 0 n n. */
  function path(text) {
    const q = make(text), m = 4;
    let d = '';
    for (let y = 0; y < q.size; y++) {
      for (let x = 0; x < q.size; x++) {
        if (!q.rows[y][x]) continue;
        let w = 1;
        while (x + w < q.size && q.rows[y][x + w]) w++;
        d += 'M' + (x + m) + ' ' + (y + m) + 'h' + w + 'v1h-' + w + 'z';
        x += w - 1;
      }
    }
    return { d: d, n: q.size + 2 * m, version: q.version };
  }

  return {
    make: make, path: path, capacity: capacity, MAX_V: MAX_V,
    // for test-cloud.mjs's reader
    _: { order: order, grid: grid, formatBits: formatBits, MASKS: MASKS, ECC: ECC, BLOCKS: BLOCKS, rawModules: rawModules, dataCodewords: dataCodewords, divisor: divisor, remainder: remainder, mul: mul },
  };
});
