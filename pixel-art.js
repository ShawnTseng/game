/*
 * pixel-art.js: 餘山 in pixels (art-bible v3.0 section 0, world-map.md 5), first part (P1 to P3):
 * the pixel pen, the Swordsman (man and woman, every action), 招搖山's and 迷穀林's beasts, the ink drop
 * and the chest, both places' ground and the town (plaza, gate, library).
 * Only with ?art=pixel in the address (owner tries it there first): WorldArt.draw, ground, townFloor
 * and townWall then draw these in pixels; everything else (effects, small pictures, the map, the
 * results, the book: P4) stays art style M until it is redrawn. Without it nothing changes.
 *
 * The pen: every picture is drawn on a small grid (one art pixel = 2 game px at a thing's own size; 12/11
 * the owner chose this over the first 3 for more detail), lit from the upper left, one ink outline round it,
 * and enlarged by a WHOLE number of screen pixels (n = round(2 * size scale * device px per game px)),
 * placed on whole screen pixels, so every pixel is square and sharp on any screen.
 * Shapes are measured in units of 3 game px (the 12/10 sample's numbers), so a unit is 1.5 art pixels;
 * what is placed pixel by pixel (faces, fringes, folds, wraps, grain, marks, waves, grass) is placed on
 * the art grid itself. Colours: the 13 inks, each in four steps (light: toward cream 45%, base, shade:
 * toward 墨 22%, deep: toward 墨 50%); every colour is one ink mixed with ONE other (test-palette.mjs
 * checks PixelArt.colours(), and that nothing drawn uses a colour outside them: PixelArt.stray()).
 * A person is a pose and parts drawn from it, so a piece of gear is drawn once and lands right in every frame.
 *
 *   PixelArt.on                  whether the address asked for pixels (and the art was switched)
 *   PixelArt.draw(ctx, code, x, y, o), ground, townFloor, townWall: as WorldArt's (same arguments)
 *   PixelArt.sprite(code, o)     the small picture itself (a canvas at art size; fx, fy its foot)
 *   PixelArt.colours()           every colour the pen has used so far
 *   PixelArt.stray()             colours written to a picture that the pen never mixed (should be none)
 */
(function (root) {
  'use strict';
  const WA = root.WorldArt;
  if (!WA) return;

  // <palette-checked>
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  const IK = WA.PALETTE.inks;
  const rgbOf = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const hexOf = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const used = new Set(), stray = new Set();
  /** Ink a, or ink a mixed toward ink b by t: never more than two inks in one colour. */
  function C(a, b, t) {
    const col = b && t ? hexOf(rgbOf(IK[a]).map((v, i) => v + (rgbOf(IK[b])[i] - v) * t)) : IK[a];
    used.add(col);
    return col;
  }
  /** Four steps of one ink: light, base, shade, deep. */
  const ramp = (a, l, s, d) => [C(a, 'cream', l == null ? 0.45 : l), C(a), C(a, 'key', s == null ? 0.22 : s), C(a, 'key', d == null ? 0.5 : d)];
  /** Four steps along the line between two inks (a derived colour stays two inks). */
  const along = (a, b, ts) => ts.map((t) => C(a, b, t));
  const R = {};
  for (const k in IK) R[k] = ramp(k);
  R.key = [C('key', 'cream', 0.3), C('key'), C('key'), C('key')];
  R.hair = ramp('hair', 0.25, 0.3, 0.5);
  R.shoe = [C('hair', 'key', 0.1), C('hair', 'key', 0.4), C('key'), C('key')];
  R.steel = [C('cream'), C('gray', 'cream', 0.5), C('gray'), C('gray', 'key', 0.45)];
  R.glass = [C('cream'), C('blue', 'cream', 0.55), C('blue'), C('blue', 'key', 0.45)];
  R.ink = [C('key', 'cream', 0.35), C('key'), C('key'), C('key')];
  R.seaweed = [C('green', 'cream', 0.2), C('green', 'key', 0.15), C('green', 'key', 0.3), C('green', 'key', 0.55)];
  R.snout = along('pink', 'cream', [0.6, 0.35, 0, 0]); R.snout[3] = C('pink', 'key', 0.3);
  R.rockTop = [C('cream'), C('gray', 'cream', 0.3), C('gray'), C('gray', 'key', 0.3)];
  R.ape2 = along('cream', 'gray', [0.15, 0.35, 0.6, 0.85]);
  R.dove = ramp('gray', 0.35, 0.22, 0.45);
  R.wingD = along('gray', 'key', [0.05, 0.18, 0.35, 0.55]);
  R.dark = along('blue', 'key', [0.3, 0.5, 0.65, 0.8]);       // 兕: 蒼黑, a blue-black
  R.mossy = along('green', 'key', [0, 0.2, 0.35, 0.55]);
  const SKIN = { fair: [C('skin', 'cream', 0.8), C('skin', 'cream', 0.55), C('skin'), C('skin', 'key', 0.3)], tan: ramp('skin'), deep: [C('brown', 'skin', 0.95), C('brown', 'skin', 0.7), C('brown', 'skin', 0.3), C('brown', 'key', 0.3)] };
  const HAIR = { chestnut: 'hair', sun: 'ochre', mint: 'green', berry: 'pink', plum: 'lilac', silver: 'gray' };
  // materials: name -> ramp (two names on one ramp draw a line where one part lies over the other)
  const MAT = {
    coat: R.blue, sleeve: R.blue, sleeve2: R.blue, cream: R.cream, strap: R.cream, coatF: R.cream, sleeveF: R.cream, sleeveF2: R.cream,
    wrap: R.cream, wrap2: R.cream, band: R.per, belt: R.ochre, pouch: R.ochre, basket: R.ochre, pants: R.hair, pants2: R.hair, pantsF: R.brown, pantsF2: R.brown,
    shoe: R.shoe, shoe2: R.shoe, blade: R.steel, glass: R.glass, guard: R.ochre, hilt: R.brown, bag: R.brown, beltF: R.per,
    hat: R.ochre, hat2: R.ochre, finA: R.pink, finB: R.cream, vest: R.cream, cape: R.seaweed, cape2: R.seaweed, leafhat: R.green, leafhat2: R.green,
    fur: R.brown, fur2: R.brown, ear: R.cream, ear2: R.cream, face: R.cream, tail: R.brown,
    pig: R.pink, pig2: R.pink, snout: R.snout, spur: R.cream,
    ox: R.blue, ox2: R.blue, wing: R.cream, horn: R.cream, horn2: R.cream, muzzle: R.cream, fin: R.cream,
    shell: R.green, shellRim: R.green, thead: R.ochre, beak: R.per, tleg: R.green,
    wool: R.cream, sheep: R.gray, sheep2: R.gray, sleg: R.gray, sleg2: R.gray, eyeR: R.ochre, tailA: R.pink, tailB: R.cream,
    lil: R.lilac, lil2: R.lilac, lil3: R.lilac, inner: R.pink, belly: R.cream, bface: R.cream,
    wood: R.brown, wood2: R.brown, brass: R.ochre, brass2: R.ochre, rope: R.ochre,
    leaf: R.green, leaf2: R.green, leaf3: R.green, bark: R.brown, bark2: R.brown, rock: R.gray, rockTop: R.rockTop,
    ink: R.ink, slash: R.cream, thatch: R.ochre, thatch2: R.ochre, post: R.brown, post2: R.brown, sign: R.cream, book: R.cream, book2: R.blue, book3: R.per, book4: R.green,
    hen: R.cream, hen2: R.cream, hhead: R.cream, hwing: R.ochre, hleg: R.ochre, htail: R.brown, chick: R.ochre, chick2: R.ochre, cleg: R.brown,
    ape: R.cream, ape2: R.ape2, apeface: R.gray, apehand: R.gray, fruit: R.per,
    dove: R.dove, dove2: R.dove, sheen: R.lilac, wingD: R.wingD, dbeak: R.ochre,
    bull: R.dark, bull2: R.dark, bullM: along('blue', 'key', [0.15, 0.3, 0.45, 0.6]),
    horse: R.ochre, horse2: R.ochre, hwhite: R.cream, hwhite2: R.cream, rtail: R.per, mane: R.brown, hleg2: R.ochre,
    crown: R.green, crown2: R.mossy, crown3: R.green, root: R.brown, root2: R.brown,
  };
  for (const k in SKIN) { MAT['skin.' + k] = SKIN[k]; MAT['skin2.' + k] = SKIN[k]; }
  for (const k in HAIR) { const r = k === 'chestnut' ? R.hair : ramp(HAIR[k], 0.3, 0.25, 0.5); MAT['hair.' + k] = r; MAT['hair2.' + k] = r; }
  const THIN = new Set(['tail', '~']);   // '~': a mark placed by hand outside the body (a bark, a note): no outline
  // skin, faces and small flat things: lit one pixel each side, never checkered (a face stays clean)
  const FLAT = new Set(['face', 'bface', 'ear', 'ear2', 'inner', 'snout', 'sign', 'horn', 'horn2', 'muzzle', 'bullM', 'apeface', 'hhead', 'hwhite', 'hwhite2', 'spur', 'strap', 'band', 'beltF', 'belt', 'guard', 'rope', 'eyeR', 'ink']);
  const LINE = C('key'), K = C('key'), W = C('cream'), PINK = C('pink'), PINKL = C('pink', 'cream', 0.35), OCH = C('ochre'), PER = C('per'), PERL = C('per', 'cream', 0.45);
  const SHADOW_A = 61; // 墨 at 24%
  // </palette-checked>

  const G = 2, U = 1.5;   // game px an art pixel; art pixels a unit (3 game px)
  const canvasOf = (w, h) => { const c = root.document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
  function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + (s || 0) * 982451653) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vnoise(x, y, s) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }

  // ---------------------------------------------------------------- a sprite: shapes in units on the art grid
  // w, h in units; ox, oy: where (0, 0) of the drawing sits, in units (so a figure can be moved a little)
  function Sprite(w, h, ox, oy) { this.w = Math.ceil(w * U); this.h = Math.ceil(h * U); this.ox = ox || 0; this.oy = oy || 0; this.n = 0; const N = this.w * this.h; this.m = new Array(N).fill(null); this.o = new Int32Array(N); this.ln = new Uint8Array(N); this.fx = new Array(N).fill(null); }
  const SP = Sprite.prototype;
  /** The middle of an art pixel, in units of the drawing. */
  SP.bx = function (x) { return (x + 0.5) / U - this.ox; };
  SP.by = function (y) { return (y + 0.5) / U - this.oy; };
  /** The art pixel that holds the point (x, y) of the drawing. */
  SP.cx = function (x) { return Math.floor((x + this.ox) * U); };
  SP.cy = function (y) { return Math.floor((y + this.oy) * U); };
  SP.fill = function (test, m, opt) {
    const line = !(opt && opt.line === false); this.n++;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (!test(this.bx(x), this.by(y))) continue;
      const i = y * this.w + x;
      if (m === null) { this.m[i] = null; this.fx[i] = null; continue; }
      this.m[i] = m; this.o[i] = this.n; this.ln[i] = line ? 1 : 0; this.fx[i] = null;
    }
    return this;
  };
  SP.ell = function (cx, cy, rx, ry, m, opt) { return this.fill((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, m, opt); };
  SP.rect = function (x0, y0, w, h, m, opt) { return this.fill((x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h, m, opt); };
  const inPoly = (Q, x, y) => { let inside = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const a = Q[i], b = Q[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside; } return inside; };
  SP.poly = function (Q, m, opt) { return this.fill((x, y) => inPoly(Q, x, y), m, opt); };
  const segD = (x, y, x0, y0, x1, y1) => { const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L)), ex = x - x0 - dx * t, ey = y - y0 - dy * t; return Math.sqrt(ex * ex + ey * ey); };
  /** A round-ended stroke from (x0, y0) to (x1, y1), r its half width: limbs, tails, blades. */
  SP.seg = function (x0, y0, x1, y1, r, m, opt) { return this.fill((x, y) => segD(x, y, x0, y0, x1, y1) <= r, m, opt); };
  SP.set = function (x, y, m, line) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = y * this.w + x; this.m[i] = m; this.o[i] = this.n; this.ln[i] = line ? 1 : 0; this.fx[i] = null; };
  /** A line one art pixel wide. */
  SP.line = function (x0, y0, x1, y1, m, opt) {
    this.n++; const line = !(opt && opt.line === false);
    x0 = this.cx(x0); y0 = this.cy(y0); x1 = this.cx(x1); y1 = this.cy(y1);
    let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0); const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (;;) {
      this.set(x0, y0, m, line);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; }
    }
    return this;
  };
  /** A colour on one art pixel (art-pixel coordinates), over whatever is there. */
  SP.dot = function (x, y, col, bare) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this; const i = y * this.w + x; this.fx[i] = col; if (!this.m[i]) this.m[i] = bare ? '~' : '_'; return this; };
  /** Art pixels placed by hand: rows of characters from the art pixel (x0, y0); key maps a character to a colour ('.' leaves it). */
  SP.cells = function (x0, y0, rows, key, bare) { rows.forEach((row, dy) => { for (let dx = 0; dx < row.length; dx++) { const ch = row[dx]; if (ch !== '.' && ch !== ' ') this.dot(x0 + dx, y0 + dy, key[ch], bare); } }); return this; };
  /** The same, centred on the point x of the drawing, from y down (units); bare: no outline round it. */
  SP.at = function (x, y, rows, key, bare) { return this.cells(this.cx(x) - (rows[0].length >> 1), this.cy(y), rows, key, bare); };
  /** Recolour one material where test(x, y, px, py) holds (x, y the art pixel's middle in units; px, py the art pixel) with a step (0 light .. 3 deep) or a colour. */
  SP.tint = function (m, test, k) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const i = y * this.w + x; if (this.m[i] === m && test(this.bx(x), this.by(y), x, y)) this.fx[i] = typeof k === 'number' ? MAT[m][k] : k; }
    return this;
  };
  /** A fold, crease or grain line one art pixel wide across a material. */
  SP.crease = function (m, x0, y0, x1, y1, k, w) {
    const r = (w || 0.5) / U;
    return this.tint(m, (x, y) => segD(x, y, x0, y0, x1, y1) <= r, k);
  };
  /** The lowest art pixel of a material's legs (below y): a hoof or a sole, a step darker. */
  SP.soles = function (m, below, k) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const i = y * this.w + x; if (this.m[i] === m && this.by(y) > below && (y === this.h - 1 || this.m[i + this.w] !== m)) this.fx[i] = MAT[m][k]; }
    return this;
  };
  /** The same drawing facing the other way, before it is lit: the light stays at the upper left. */
  SP.mirror = function () {
    const s = Object.create(SP); Object.assign(s, { w: this.w, h: this.h, ox: 0, oy: 0, n: this.n, m: new Array(this.w * this.h), o: new Int32Array(this.w * this.h), ln: new Uint8Array(this.w * this.h), fx: new Array(this.w * this.h) });
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const i = y * this.w + x, j = y * this.w + (this.w - 1 - x); s.m[j] = this.m[i]; s.o[j] = this.o[i]; s.ln[j] = this.ln[i]; s.fx[j] = this.fx[i]; }
    return s;
  };
  /**
   * Light it: the upper-left edge a step lighter; the lower-right edge a step darker with a checkered pixel
   * into the base, and a checkered band in big parts; a deep line where a part lies over an earlier one;
   * one ink outline round it all; the shadow (墨 24%) under the foot. fx, fy: the foot in art pixels; sh:
   * the shadow's radii in art pixels; flash: cream over it at that strength (a hit).
   */
  function render(s, fx, fy, sh, flash) {
    const { w, h } = s, c = canvasOf(w + 2, h + 2), g = c.getContext('2d'), img = g.createImageData(w + 2, h + 2), d = img.data;
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? null : s.m[y * w + x]);
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      const m = at(x, y); let col = null;
      if (m) {
        const i = y * w + x;
        if (s.fx[i]) col = s.fx[i];
        else if (m !== '_' && m !== '~') {
          const same = (dx, dy) => at(x + dx, y + dy) === m, flat = FLAT.has(m) || m.startsWith('skin'), ch = (x + y) & 1;
          let k = 1;
          if (!same(1, 0) || !same(0, 1)) k = 2;
          else if (!same(-1, 0) || !same(0, -1)) k = 0;
          else if (!flat && ch && (!same(2, 0) || !same(0, 2))) k = 2;
          else if (!flat && ch && ((x >> 1) + y) % 2 === 0 && !same(3, 3) && same(-3, -3)) k = 2;
          if (s.ln[i]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(x + dx, y + dy); if (q && q !== m && q !== '_' && q !== '~' && s.o[(y + dy) * w + x + dx] < s.o[i]) { k = 3; break; } }
          col = MAT[m][k];
        }
      } else {
        for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const q = at(x + dx, y + dy); if (q && !THIN.has(q)) { col = LINE; break; } }
      }
      if (!col) continue;
      if (!used.has(col)) stray.add(col);
      const j = ((y + 1) * (w + 2) + x + 1) * 4, rgb = rgbOf(col);
      d[j] = rgb[0]; d[j + 1] = rgb[1]; d[j + 2] = rgb[2]; d[j + 3] = 255;
    }
    if (flash) { const cr = rgbOf(IK.cream); for (let j = 0; j < d.length; j += 4) if (d[j + 3]) for (let q = 0; q < 3; q++) d[j + q] += (cr[q] - d[j + q]) * flash; }
    c.fx = fx + 1; c.fy = fy + 1;
    if (sh && sh[0]) {
      const cx = c.fx + U, cy = c.fy - 0.5 * U, kr = rgbOf(IK.key);
      for (let y = Math.floor(cy - sh[1]); y <= cy + sh[1]; y++) for (let x = Math.floor(cx - sh[0]); x <= cx + sh[0]; x++) {
        if (x < 0 || y < 0 || x >= w + 2 || y >= h + 2 || ((x + 0.5 - cx) / sh[0]) ** 2 + ((y + 0.5 - cy) / sh[1]) ** 2 > 1) continue;
        const j = (y * (w + 2) + x) * 4; if (d[j + 3]) continue;
        d[j] = kr[0]; d[j + 1] = kr[1]; d[j + 2] = kr[2]; d[j + 3] = SHADOW_A;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  // ---------------------------------------------------------------- the Swordsman: a pose and parts drawn from it
  // Drawn in a 48 x 40 unit sprite; the figure's own numbers have their (0, 0) at (11, 7) and the feet on
  // row 30 (the 12/10 sample's), facing right. About 40 art pixels tall: 4.5 heads.
  const STYLE = { m: { short: 'short', ponytail: 'curls', bob: 'swept' }, f: { short: 'bob', ponytail: 'tail', bob: 'long' } };
  const STILL = { idle: 0, walk: 2, attack: 3, back: 3, hurt: 1, whirl: 1 };
  // the forehand cut and the backhand: per frame [arm angle, sword angle, lean]; frame 3 hits (art-bible 5)
  const SWING = {
    attack: [[-60, -135, -1], [-45, -95, 0], [-20, -45, 0], [0, 0, 1], [25, 35, 1], [45, 60, 0]],
    back: [[70, 160, -1], [60, 125, -1], [35, 60, 0], [0, -5, 1], [-25, -40, 1], [-40, -65, 0]],
  };
  function walkLegs(P, f) {
    const p = (f / 8) * TAU, sn = Math.sin(p), cs = Math.cos(p);
    P.n = [0.5 + 3 * sn, cs > 0.5 ? 1 : 0]; P.fa = [0.5 - 3 * sn, cs < -0.5 ? 1 : 0]; P.bob = Math.abs(sn) > 0.9 ? 1 : 0;
  }
  /** Where things are in a frame: bob, lean, the feet [x from the hips, lift], the arm and sword angles. */
  function pose(anim, f, step) {
    const P = { bob: 0, lean: 0, n: [-1, 0], fa: [2.75, 0], b: 55, a: -66, face: 'n', flash: 0, whirl: null, swing: 0 };
    if (anim === 'idle') { P.bob = [0, 0, 0, 1, 1, 1, 0, 0][f]; if (f === 6) P.face = 'blink'; }
    else if (anim === 'walk') { walkLegs(P, f); P.lean = 1; P.b = 50; P.a = -60; P.swing = Math.round(Math.sin((f / 8) * TAU)); }
    else if (SWING[anim]) { const k = SWING[anim][f]; P.b = k[0]; P.a = k[1]; P.lean = k[2]; P.n = [2, 0]; P.fa = [-1.75, 0]; }
    else if (anim === 'hurt') { P.lean = [-1, -1, -1, 0][f]; P.bob = [0, 1, 1, 0][f]; P.face = f < 3 ? 'hurt' : 'n'; P.flash = [0.55, 0.3, 0, 0][f]; P.b = 65; P.a = -50; }
    else if (anim === 'whirl') { P.whirl = f * 67.5 * D2R; P.n = [2.5, 0]; P.fa = [-2, 0]; }
    if (step != null && anim !== 'idle' && anim !== 'walk') { const b = P.bob; walkLegs(P, step); P.bob = Math.max(b, P.bob); }
    return P;
  }
  function backParts(s, Q, gear) {
    if (gear.body === 'seaweed') s.poly([[Q.tx - 3, Q.chest - 1], [Q.tx + 2, Q.chest - 1], [Q.tx + 1, 28], [Q.tx - 4, 29.5], [Q.tx - 8, 28], [Q.tx - 6, 20]], 'cape').tint('cape', (x, y, px, py) => (px + 2 * py) % 7 === 0, 3);
    if (Q.head) { /* the head alone: no basket, no bag */ }
    else if (!Q.f) s.rect(Q.tx - 9, Q.top + 6, 5, 10, 'basket').tint('basket', (x, y, px, py) => (px + py) % 3 === 0, 2).rect(Q.tx - 9.5, Q.top + 5, 6, 1.5, 'hilt');   // a woven basket
    if (Q.style === 'tail') {
      s.poly([[Q.hx - 3, Q.hy - 3], [Q.hx - 1, Q.hy - 2], [Q.hx - 4, Q.hy + 7], [Q.hx - 7, Q.hy + 9], [Q.hx - 6, Q.hy + 3]], Q.H2);
      s.crease(Q.H2, Q.hx - 2.5, Q.hy - 1.5, Q.hx - 5.5, Q.hy + 7.5, 2).crease(Q.H2, Q.hx - 4.5, Q.hy + 0.5, Q.hx - 6.2, Q.hy + 5, 2).crease(Q.H2, Q.hx - 2.2, Q.hy - 2.2, Q.hx - 3.4, Q.hy + 2.5, 0);
    }
    if (Q.style === 'long') {
      s.poly([[Q.hx - 4, Q.hy - 2], [Q.hx + 4.5, Q.hy - 2], [Q.hx + 3.5, Q.hy + 12], [Q.hx - 4.5, Q.hy + 12]], Q.H2);
      for (const a of [-3, -1, 2.5]) s.crease(Q.H2, Q.hx + a, Q.hy + 3, Q.hx + a - 0.4, Q.hy + 11.5, 2);
    }
  }
  function legParts(s, Q, P) {
    const y0 = Q.f ? 25 : 22, t = 13.5, fx = t + P.fa[0], fl = P.fa[1], nx = t + P.n[0], nl = P.n[1], pn = Q.f ? 'pantsF' : 'pants';
    const wraps = (m) => s.tint(m, (x, y, px, py) => (px + py) % 3 === 0, 2);   // cloth wound round the shin
    s.rect(fx - 1.25, y0, 2.5, 27.5 - y0 - fl, pn + '2').rect(fx - 1.25, Math.max(y0, 24 - fl), 2.5, 3.5, 'wrap2'); wraps('wrap2');
    s.rect(fx - 1.75, 27.5 - fl, 3.5, 2, 'shoe2');
    s.rect(nx - 1.5, y0, 3, 29 - y0 - nl, pn).rect(nx - 1.5, Math.max(y0, 25 - nl), 3, 4, 'wrap'); wraps('wrap');
    s.rect(nx - 2, 29 - nl, 5, 2, 'shoe');
    s.crease('shoe', nx + 1.6, 29.4 - nl, nx + 2.6, 29.4 - nl, 0).soles('shoe', 29.5 - nl, 3);   // a lit toe, a sole
  }
  function bodyParts(s, Q, P, gear) {
    const t = Q.tx, c = Q.chest, sw = P.swing;
    s.rect(t - 4.5 - sw, c + 1, 2, 4, Q.f ? 'sleeveF2' : 'sleeve2').ell(t - 3.5 - sw, c + 5.5, 1.2, 1.2, Q.SK2);   // far arm, behind
    if (!Q.f) {
      s.poly([[t - 3.5, c - 0.5], [t + 3.5, c - 0.5], [t + 4.5, Q.hem], [t - 4, Q.hem]], 'coat');
      s.crease('coat', t - 1.6, c + 6.8, t - 2.4, Q.hem - 0.3, 2).crease('coat', t + 2.6, c + 7, t + 3.4, Q.hem - 0.3, 2);   // folds from the belt down
      if (gear.body === 'stripe') s.poly([[t - 3, c], [t + 3, c], [t + 3.8, Q.hem - 1.5], [t - 3.5, Q.hem - 1.5]], 'vest').tint('vest', (x, y, px, py) => py % 3 === 0, MAT.coat[2]);
      s.line(t - 2, c, t + 3, c + 5, 'strap');
      s.rect(t - 3.5, c + 5, 8, 1.5, 'belt').rect(t + 1, c + 5, 3, 2.5, 'pouch');
      s.dot(s.cx(t - 0.6), s.cy(c + 5.5), MAT.belt[0]).crease('pouch', t + 1.2, c + 6, t + 3.8, c + 6, 3, 0.4);   // the buckle, the pouch's flap
    } else {
      s.poly([[t - 3, c - 0.5], [t + 3, c - 0.5], [t + 5, Q.hem], [t - 5, Q.hem]], 'coatF');
      for (const [a, b] of [[-1.8, -3], [0.4, 0.6], [2.4, 3.6]]) s.crease('coatF', t + a, c + 6, t + b, Q.hem - 0.3, 2);   // pleats below the sash
      if (gear.body === 'stripe') s.poly([[t - 2.5, c], [t + 2.5, c], [t + 3.5, Q.hem - 3], [t - 3.5, Q.hem - 3]], 'vest').tint('vest', (x, y, px, py) => py % 3 === 0, MAT.coat[1]);
      s.rect(t - 3.5, c + 4, 7.5, 1.5, 'beltF').line(t - 2.8, c + 5.4, t - 3.4, c + 7.4, 'beltF').line(t - 2.2, c + 5.4, t - 2, c + 7.2, 'beltF');   // the sash and its two ends
      s.line(t - 2, c, t + 3, c + 5, 'hilt', { line: false }).rect(t + 2.5, c + 5, 3, 3.5, 'bag').crease('bag', t + 2.6, c + 6, t + 5.4, c + 6, 3, 0.4);
    }
    s.cells(s.cx(t + 0.5) - 2, s.cy(c - 1), ['w..w', '.ww.'], { w: W });     // the collar
    if (gear.body === 'seaweed') s.rect(t - 3.5, c - 1, 7, 1.5, 'cape2');
  }
  // the face, front on and the same both sides (art-bible 0.7): two eyes that catch the light, a blush,
  // a small mouth; her lashes at the outer corners
  const EYE = {
    n: [['wk', 'kk'], ['wk', 'kk']], blink: [['..', 'kk'], ['..', 'kk']], hurt: [['k.', '.k'], ['.k', 'k.']],
    sharp: [['...', 'wkk'], ['...', 'kkw']],
  };
  function headParts(s, Q, P, gear) {
    const x = Q.hx, y = Q.hy, H1 = Q.H1, st = Q.style;
    if (!Q.head) s.rect(x - 1, y + 3, 2, 2, Q.SK, { line: false });
    s.ell(x + 0.5, y, 3.8, 3.6, Q.SK);
    s.fill((px, py) => ((px - x - 0.5) / 4.3) ** 2 + ((py - y + 0.9) / 3.6) ** 2 <= 1 && py < y - 0.6, H1);
    if (st === 'bob' || st === 'tail' || st === 'long') s.rect(x - 3.5, y - 1, 1.5, 4.5, H1).rect(x + 3, y - 1, 1.5, 4.5, H1);
    else s.rect(x - 3.5, y - 1, 1, 1.5, H1).rect(x + 3.5, y - 1, 1, 1.5, H1);
    if (st === 'curls') for (const [cx, cy] of [[x - 2.5, y - 3.6], [x + 0.5, y - 4.4], [x + 3.5, y - 3.6]]) s.ell(cx, cy, 1.7, 1.4, H1);
    if (st === 'swept') s.poly([[x - 3, y - 2.6], [x + 4.8, y - 3], [x + 4.6, y - 0.4], [x + 1.5, y - 1.6]], H1);
    // the fringe: points over the brow (hers swept to both sides); two strands; a lit band on the crown
    if (Q.f) s.poly([[x - 3.6, y - 1.4], [x + 1.6, y - 1.6], [x - 2.6, y + 0.9]], H1).poly([[x + 4.4, y - 1.4], [x + 1.8, y - 1.6], [x + 3.8, y + 0.7]], H1);
    else if (st !== 'swept') for (const a of [-2.3, -0.2, 1.9]) s.poly([[x + a - 1.3, y - 1.2], [x + a + 1.1, y - 1.2], [x + a + 0.1, y + 0.5]], H1);
    s.crease(H1, x - 1.2, y - 3.2, x - 2, y - 1, 2).crease(H1, x + 1.8, y - 3.6, x + 2.6, y - 1.2, 2);
    s.tint(H1, (px, py) => { const e = ((px - x + 0.6) / 3.1) ** 2 + ((py - y + 3.1) / 1.3) ** 2; return e <= 1 && e > 0.45 && px < x + 1.6 && py < y - 2.2; }, 0);
    // eyes: centred half a unit toward where it faces
    const ex = (x + 0.5 + s.ox) * U, ey = s.cy(y + 0.2), L = Math.round(ex - 3), Rr = Math.round(ex + 1);
    const E = P.face === 'blink' || P.face === 'hurt' ? EYE[P.face] : Q.face === 'sharp' ? EYE.sharp : EYE.n, wide = E[0][0].length > 2 ? 1 : 0;
    s.cells(L - wide, ey, E[0], { k: K, w: W }).cells(Rr, ey, E[1], { k: K, w: W });
    if (Q.f && E === EYE.n) s.dot(L - 1, ey, K).dot(Rr + 2, ey, K);   // her lashes
    const by = ey + 2;
    s.dot(L - 1, by, PINK).dot(Rr + 2, by, PINK);
    s.cells(Math.round(ex), by, [Q.face === 'smile' && P.face !== 'hurt' ? 'mm' : 'm'], { m: MAT.band[2] });
    if (!Q.head) for (let px = s.cx(x - 1); px < s.cx(x + 1); px++) { const py = s.cy(y + 3.62), i = py * s.w + px; if (s.m[i] === Q.SK) s.dot(px, py, MAT[Q.SK][2]); }   // the chin's shadow
    if (Q.head) return;
    if (!Q.f && !gear.head) s.rect(x - 3.5, y - 2.5, 8, 1, 'band').line(x - 3.6, y - 2.4, x - 5.8, y - 1.4, 'band').line(x - 3.6, y - 1.8, x - 5.2, y + 0.6, 'band');   // the headband and its two tails
    if (Q.f && st === 'tail' && !gear.head) s.ell(x + 2.6, y - 3.6, 1.1, 0.8, 'band');   // her hair tie
    if (gear.head === 'straw') s.ell(x + 0.5, y - 2.5, 6, 1.5, 'hat').poly([[x - 2.5, y - 2.5], [x + 3.5, y - 2.5], [x + 1.5, y - 6.5], [x - 0.5, y - 6.5]], 'hat2').tint('hat2', (px, py) => py > y - 4.6 && py < y - 3.9, 2).tint('hat', (px, py, ax) => ax % 3 === 0, 2);
    if (gear.head === 'treehat') s.ell(x + 0.5, y - 2.5, 5.5, 1.5, 'leafhat').ell(x + 0.5, y - 4.5, 3.5, 2.5, 'leafhat2').crease('leafhat2', x + 0.5, y - 6.6, x + 0.5, y - 2.6, 2).at(x - 0.5, y - 6, ['o.', 'oo'], { o: OCH }).at(x + 2.6, y - 5.8, ['.o', 'oo'], { o: OCH });
    if (gear.head === 'fincrest') { const o = [x - 1, y - 3]; s.poly([o, [x - 6, y - 7], [x - 4, y - 9], [x - 1.5, y - 4]], 'finA').poly([o, [x - 3, y - 9.5], [x, y - 9.5], [x, y - 4]], 'finB').poly([o, [x + 1, y - 9], [x + 3.5, y - 7], [x + 1, y - 3.5]], 'finA'); s.crease('finA', x - 1.6, y - 3.6, x - 4.6, y - 7.6, 2).crease('finA', x + 0.4, y - 3.8, x + 2, y - 7.6, 2).crease('finB', x - 1, y - 3.6, x - 1.5, y - 9, 2); }
  }
  /** The sword hand and the sword: where the hand is, which way the blade points. */
  function grip(Q, P) {
    if (P.whirl != null) { const th = P.whirl, d = [Math.cos(th), Math.sin(th) * 0.5]; return { H: [Q.tx + 0.5 + d[0] * 4.5, Q.chest + 3 + d[1] * 4.5], d: d, behind: Math.sin(th) < -0.05 }; }
    const b = P.b * D2R, a = P.a * D2R;
    return { H: [Q.tx + 2 + Math.cos(b) * 5, Q.chest + 1 + Math.sin(b) * 5], d: [Math.cos(a), Math.sin(a)], behind: Math.cos(a) < -0.5 };
  }
  function swordParts(s, G2, bl) {
    const [hx, hy] = G2.H, d = G2.d, L = 10;
    s.seg(hx - d[0] * 2.2, hy - d[1] * 2.2, hx, hy, 0.6, 'hilt');
    s.seg(hx + d[0] * 1.2, hy + d[1] * 1.2, hx + d[0] * L, hy + d[1] * L, 0.85, bl);
    s.crease(bl, hx + d[0] * 1.6, hy + d[1] * 1.6, hx + d[0] * (L - 1), hy + d[1] * (L - 1), 2, 0.45);   // the fuller down the middle
    s.seg(hx + d[0] - d[1] * 1.6, hy + d[1] + d[0] * 1.6, hx + d[0] + d[1] * 1.6, hy + d[1] - d[0] * 1.6, 0.55, 'guard');
    s.dot(s.cx(hx + d[0] * (L + 0.2)), s.cy(hy + d[1] * (L + 0.2)), W);   // the tip catches the light
  }
  function lookOf(o) {
    const L = Object.assign({ sex: 'm', face: 'round', hair: 'short', hairColor: 'chestnut', skin: 'tan' }, o.look || {});
    const f = L.sex === 'f', hc = HAIR[L.hairColor] ? L.hairColor : 'chestnut', sk = SKIN[L.skin] ? L.skin : 'tan';
    return { f: f, style: STYLE[f ? 'f' : 'm'][L.hair] || (f ? 'tail' : 'short'), face: L.face, H1: 'hair.' + hc, H2: 'hair2.' + hc, SK: 'skin.' + sk, SK2: 'skin2.' + sk };
  }
  /** The Swordsman in one frame (anim, f; legs from the running frame step under a cut or a hit). */
  function person(o, anim, f, step) {
    const s = new Sprite(48, 40, 11, 7), P = pose(anim, f, step), gear = o.gear || {}, Q = lookOf(o);
    const top = Q.f ? 6 : 5;
    Object.assign(Q, { head: !!o.head, top: top + P.bob, tx: 13.5 + P.lean, hx: 13 + P.lean, hy: top + 4.5 + P.bob, chest: (Q.f ? 15 : 14) + P.bob, hem: Q.f ? 26 : 22.5 });
    if (o.head) {
      backParts(s, Q, {}); headParts(s, Q, { face: 'n' }, {});
      return { s: s, fx: Q.hx + 0.5 + 11, fy: Q.hy - 1 + 7 };
    }
    const G2 = grip(Q, P), bl = gear.hand === 'seaglass' ? 'glass' : 'blade', arm = !o.unarmed;
    backParts(s, Q, gear);
    if (arm && G2.behind) swordParts(s, G2, bl);
    legParts(s, Q, P); bodyParts(s, Q, P, gear); headParts(s, Q, P, gear);
    const sl = Q.f ? 'sleeveF' : 'sleeve';
    s.seg(Q.tx + 2.5, Q.chest + 0.5, G2.H[0], G2.H[1], 1.1, sl).crease(sl, Q.tx + 2.4, Q.chest + 1.4, (Q.tx + 2.5 + G2.H[0]) / 2 + 0.3, (Q.chest + 0.5 + G2.H[1]) / 2 + 0.7, 2, 0.4);
    if (arm && !G2.behind) swordParts(s, G2, bl);
    s.ell(G2.H[0], G2.H[1], 1.3, 1.3, Q.SK);
    return { s: s, fx: 13.5 + 11, fy: 31 + 7, sh: [7, 2.2], flash: P.flash };
  }

  // ---------------------------------------------------------------- the beasts (facing right; f the frame 0..7)
  // lift(f, i): leg i up a unit on alternate pairs of frames, so a crowd's legs move
  const lift = (f, i, every) => ((f + i * 2) % (every || 4) < 2 ? 1 : 0);
  // an eye that catches the light from the upper left; a small one; the key for both
  const EYE2 = ['wk', 'kk'], EYE1 = ['k', 'k'], EK = { k: K, w: W };
  const BEAST = {
    /** 狌狌 Whiteear: a round brown monkey with big white ears (pink inside), a pale belly, waddling */
    whiteear(f) {
      const s = new Sprite(20, 18, 0, 1), up = f % 4 === 1 || f % 4 === 2 ? 1 : 0;
      s.rect(6, 12 - up, 2, 4 + up - lift(f, 0), 'fur2').rect(10, 12 - up, 2, 4 + up - lift(f, 1), 'fur2');
      s.oy = 1 - up;
      const tip = f < 4 ? 2 : 3;
      s.line(4, 11, tip, 8, 'tail', { line: false }).line(tip, 8, tip + 1, 6, 'tail', { line: false }).ell(tip + 1, 5.6, 1.1, 0.9, 'tail', { line: false });
      s.tint('tail', () => true, K);
      s.ell(8.5, 11.5, 4.6, 3.8, 'fur');
      s.ell(9.6, 12.6, 2.4, 2, 'face', { line: false }).tint('face', (x, y, px, py) => y > 12.2 && (px + py) % 2 === 0, MAT.fur[0]);
      s.crease('fur', 5.4, 9.6, 6.2, 10.6, 3).crease('fur', 6.6, 9.2, 7.4, 10.2, 3);   // 毛 on its back
      s.ell(4.7, 6.8, 2.7, 2.6, 'ear').ell(15.3, 6.8, 2.7, 2.6, 'ear2');
      s.ell(4.9, 7, 1.4, 1.4, 'inner', { line: false }).ell(15.1, 7, 1.4, 1.4, 'inner', { line: false });
      s.ell(10, 6.8, 4.3, 3.9, 'fur2');
      s.ell(10, 7.8, 2.7, 2.2, 'face', { line: false });
      const ey = s.cy(6.2), l = s.cx(9.5) - 1, r = s.cx(11.5);
      s.cells(l, ey, EYE2, EK).cells(r, ey, EYE2, EK).dot(l - 1, ey + 2, PINK).dot(r + 2, ey + 2, PINK).dot(Math.round((s.cx(9.5) + r) / 2), ey + 2, MAT.band[2]);
      s.line(9.4, 3.4, 8.8, 2, 'fur2').line(10.6, 3.2, 10.8, 1.7, 'fur2');   // tufts on its crown
      s.soles('fur2', 14.5, 3);
      return { s: s, fx: 9.5, fy: 17, sh: [6, 2] };
    },
    /** 狸力 Spurpig: a pink pig with a spur on its heel and a curl of a tail, barking */
    spurpig(f) {
      const s = new Sprite(21, 15, 0, 1), bob = f % 4 < 2 ? 0 : 1;
      s.rect(4, 10, 2, 3 - lift(f, 0), 'pig2').rect(12, 10, 2, 3 - lift(f, 1), 'pig2');
      s.oy = 1 + bob;
      s.line(2.8, 6.6, 1.6, 5.6, 'pig2').line(1.6, 5.6, 1.8, 4.4, 'pig2').line(1.8, 4.4, 2.8, 4.6, 'pig2');
      s.ell(9, 7.5, 6.5, 4.2, 'pig');
      s.poly([[9, 5], [10.5, 0.5], [12, 4]], 'pig2').poly([[12, 4.5], [14, 0.5], [14.5, 5]], 'pig2');
      s.tint('pig2', (x, y) => y < 4 && y > 1.6 && ((x > 10 && x < 11.3) || (x > 13.2 && x < 14.1)), 2);   // inside the ears
      s.oy = 1;
      s.rect(7, 10, 2, 3 - lift(f, 1), 'pig').rect(14, 10, 2, 3 - lift(f, 0), 'pig');
      s.oy = 1 + bob;
      s.ell(16.5, 7.5, 2, 1.7, 'snout');
      s.poly([[2, 11], [4.5, 10], [4.5, 11.5]], 'spur');
      s.cells(s.cx(14.5) - 1, s.cy(6), EYE2, EK).dot(s.cx(16.3), s.cy(7.4), MAT.pig[3]).dot(s.cx(17.6), s.cy(7.4), MAT.pig[3]).dot(s.cx(13.2), s.cy(8.6), PINKL);
      s.soles('pig', 11.8, 3).soles('pig2', 11.8, 3);
      if (f === 2 || f === 3) s.at(19.5, 3.6, ['k.', '.k', '.k', 'k.'], EK, true);   // a bark
      return { s: s, fx: 9, fy: 14, sh: [7, 2] };
    },
    /** 鯥 Oxfin: a blue ox with scales, a wing on its back, a snake's tail ending in a fin */
    oxfin(f) {
      const s = new Sprite(23, 15), wing = f % 4 < 2, sway = f < 4 ? 0 : 1;
      s.line(3, 8, 1, 5, 'ox2').line(1, 5, 2 - sway, 3, 'ox2').poly([[1 - sway, 3], [0, 0.5], [4 - sway, 1.5]], 'fin').crease('fin', 1 - sway, 2.8, 1.4 - sway, 1, 2);
      s.rect(5, 10, 2, 3.5 - lift(f, 0), 'ox2').rect(13, 10, 2, 3.5 - lift(f, 1), 'ox2');
      s.ell(9.5, 8, 6, 3.6, 'ox');
      s.tint('ox', (x, y, px, py) => { if (y < 7.4) return false; const u = (px + (Math.floor(py / 2) % 2) * 3) % 6, v = py % 2; return (v === 0 && (u === 0 || u === 4)) || (v === 1 && u >= 1 && u <= 3); }, 2);   // 鱗: small bowls
      s.rect(8, 10.5, 2, 3 - lift(f, 1), 'ox').rect(15, 10, 2, 3 - lift(f, 0), 'ox');
      s.poly(wing ? [[7, 6], [12.5, 1.5], [12, 6.5]] : [[7, 6], [13, 4], [12, 7]], 'wing').crease('wing', 9.5, 6, 11.5, 2.5, 2).crease('wing', 11, 6.5, 12.3, 3.5, 2);
      s.ell(17.5, 6.5, 3.2, 2.8, 'ox2');
      s.poly([[16, 4], [15, 0.5], [17.5, 3.5]], 'horn').poly([[19, 3.5], [21, 0.5], [20.5, 4]], 'horn2');
      s.ell(20, 7.8, 1.6, 1.3, 'muzzle').dot(s.cx(21), s.cy(7.6), MAT.muzzle[3]);
      s.at(16.5, 5, EYE2, EK).at(18.8, 5, EYE2, EK);
      s.soles('ox', 12, 3).soles('ox2', 12, 3);
      return { s: s, fx: 10, fy: 14, sh: [8, 2.2] };
    },
    /** 旋龜 Woodsplit Turtle: a green shell, a yellow bird's head, a snake's tail */
    woodsplit(f) {
      const s = new Sprite(24, 11), nod = f % 4 < 2 ? 0 : 1;
      s.line(3, 7, 0, 8 - (f < 4 ? 0 : 1), 'tail', { line: false }).tint('tail', () => true, K);
      s.rect(5, 7, 2, 3 - lift(f, 0), 'tleg').rect(9, 7.5, 2, 2.5 - lift(f, 1), 'tleg').rect(13, 7.5, 2, 2.5 - lift(f, 0), 'tleg').rect(16, 7, 2, 3 - lift(f, 1), 'tleg');
      s.soles('tleg', 8.5, 3);
      s.fill((x, y) => ((x - 11) / 7.5) ** 2 + ((y - 7) / 6) ** 2 <= 1 && y < 8, 'shell');
      s.rect(3.5, 6.5, 15, 1.5, 'shellRim');
      s.crease('shell', 6.6, 4.4, 15.4, 4.4, 3).crease('shell', 8.4, 2.4, 8.4, 6.6, 3).crease('shell', 14.6, 2.4, 14.6, 6.6, 3).crease('shell', 11.5, 4.4, 11.5, 6.6, 3);   // the plates
      s.ell(20, 4.5 + nod, 2.4, 2, 'thead').poly([[21.5, 4.5 + nod], [24, 5.2 + nod], [21.5, 6 + nod]], 'beak');
      s.at(20.2, 3.6 + nod, EYE1, EK);
      return { s: s, fx: 11, fy: 10, sh: [9, 2.2] };
    },
    /** 猼訑 Backeye (the elite): a sheep with nine tails, four ears and its eyes on its back */
    backeye(f) {
      const s = new Sprite(33, 22), bob = f % 4 < 2 ? 0 : 1, sw = Math.sin((f / 8) * TAU) * 0.1;
      const o = [9, 10];
      s.rect(11, 14, 2, 6 - lift(f, 0), 'sleg2').rect(21, 14, 2, 6 - lift(f, 1), 'sleg2');
      s.oy = bob;
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.58 + (i / 6) * 0.86) + sw, cx = o[0] + Math.cos(a) * 5.2, cy = o[1] - Math.sin(a) * 4.6, c = Math.cos(a), sn = -Math.sin(a);
        s.fill((x, y) => { const u = (x - cx) * c + (y - cy) * sn, v = -(x - cx) * sn + (y - cy) * c; return (u / 4.8) ** 2 + (v / 1.7) ** 2 <= 1; }, i % 2 ? 'tailB' : 'tailA');
      }
      s.ell(16.5, 10, 8.5, 5.5, 'wool').tint('wool', (x, y, px, py) => (px * 3 + py * 5) % 11 === 0 && y > 7, 2);   // curls in the wool
      s.oy = 0;
      s.rect(14, 14.5, 2, 6 - lift(f, 1), 'sleg').rect(24, 14, 2, 6 - lift(f, 0), 'sleg');
      s.soles('sleg', 18, 3).soles('sleg2', 18, 3);
      s.oy = bob;
      for (const [x, y] of [[12, 5.5], [16.5, 4.6], [21, 5.5]]) s.ell(x, y, 1.6, 1.4, 'eyeR').at(x, y - 0.4, ['kk'], EK).at(x - 0.6, y - 0.9, ['w'], EK);
      s.ell(24.8, 6.5, 1.5, 1.2, 'sheep2').ell(30.4, 6.5, 1.5, 1.2, 'sheep2');
      s.ell(27.5, 9, 3.6, 3.2, 'sheep');
      s.ell(23.8, 10.2, 1.4, 1.2, 'sheep2').ell(31.2, 10.2, 1.4, 1.2, 'sheep2');
      s.at(26.4, 7.8, EYE2, EK).at(29.4, 7.8, EYE2, EK).at(28, 10.4, ['ppp'], { p: PINK });
      return { s: s, fx: 17, fy: 20, sh: [12, 3] };
    },
    /** 長右 Floodmoan (the boss): a lilac ape with four ears, moaning, its hands on the ground */
    floodmoan(f) {
      const s = new Sprite(52, 60), bob = [0, 0, 1, 1, 1, 1, 0, 0][f], wide = f % 4 < 2;
      s.rect(17, 50, 6, 8, 'lil2').rect(29, 50, 6, 8, 'lil2');
      s.oy = bob;
      s.line(10, 44, 4, 38, 'lil3').line(4, 38, 5, 31, 'lil3').line(5, 31, 9 + (f < 4 ? 0 : 1), 29, 'lil3').line(11, 44, 5, 38, 'lil3').line(10.6, 44.6, 4.6, 38.6, 'lil3');
      s.ell(26, 41, 13, 12, 'lil');
      s.ell(26, 42, 6, 7.5, 'belly', { line: false }).tint('belly', (x, y, px, py) => (px + py) % 2 === 0 && y > 47, MAT.lil[0]);
      s.crease('lil', 16, 34, 15, 38, 2).crease('lil', 36, 34, 37, 38, 2).crease('lil', 15, 43, 16.4, 46, 2);   // 毛
      s.oy = 0;
      s.poly([[13, 31 + bob], [18, 32 + bob], [16, 52], [10, 57], [8, 54]], 'lil2').poly([[39, 31 + bob], [34, 32 + bob], [36, 52], [42, 57], [44, 54]], 'lil2');
      s.ell(9.5, 56.5, 3, 2, 'lil3').ell(42.5, 56.5, 3, 2, 'lil3');
      for (const x of [8, 9.5, 11]) s.crease('lil3', x, 56, x, 58.4, 3);   // fingers
      for (const x of [41, 42.5, 44]) s.crease('lil3', x, 56, x, 58.4, 3);
      s.soles('lil2', 55, 3);
      s.oy = bob;
      for (const [x, y] of [[13, 12], [13, 22], [39, 12], [39, 22]]) s.ell(x, y, 4, 3.6, 'lil3').ell(x + (x < 26 ? -0.5 : 0.5), y, 2.2, 2, 'inner', { line: false });
      s.ell(26, 17, 12, 11.5, 'lil2');
      s.ell(26, 19.5, 8, 7.5, 'bface');
      s.line(21.2, 14.4, 23.4, 15.8, 'lil3').line(30.8, 14.4, 28.6, 15.8, 'lil3');   // worried brows
      s.tint('lil3', (x, y) => y > 13.5 && y < 16.5 && x > 20 && x < 32, K);
      s.at(23, 17.2, ['wkk', 'kkk', 'kkk'], EK).at(29, 17.2, ['wkk', 'kkk', 'kkk'], EK);
      s.at(22, 20.2, ['ppp'], { p: PINK }).at(30, 20.2, ['ppp'], { p: PINK }).at(26, 20, ['n.n'], { n: MAT.lil[3] });
      const mi = MAT.inner[2];
      s.at(26, 21.6, wide ? ['.kkkk.', 'kiiiik', 'kiiiik', 'kiiiik', '.kkkk.'] : ['.kk.', 'kiik', '.kk.'], { k: K, i: mi });   // it moans (吟): the mouth opens and closes
      s.line(24.5, 5.8, 24, 3.8, 'lil2').line(26.5, 5.6, 26.5, 3.4, 'lil2').line(28.5, 5.8, 29, 3.8, 'lil2');
      return { s: s, fx: 26, fy: 58, sh: [20, 5] };
    },

    // 迷穀林 Wayglow Wood
    /** 三首雞 Threehead: a round white hen with three heads (each its comb, beak and eye), six feet, three wings */
    threehead(f) {
      const s = new Sprite(24, 19), peck = Math.floor((f * 3) / 8);
      for (let i = 0; i < 6; i++) { const x = 6 + i * 1.8; s.rect(x, 14, 1 / U, 4 - lift(f, i % 2), 'hleg'); }
      s.poly([[5, 9], [1, 4], [2.5, 8], [0.5, 7], [2, 11], [5, 12]], 'htail').crease('htail', 4.4, 10, 1.6, 5.4, 3);
      s.ell(10, 11, 6.5, 4.5, 'hen');
      s.poly([[9, 9], [3, 8.5], [4, 12], [9.5, 12.5]], 'hwing').tint('hwing', (x, y, px, py) => (px + py) % 4 === 0, 2);   // 羽
      s.poly([[11, 10.5], [5, 11], [7, 14], [12, 13]], 'hen2').tint('hen2', (x, y) => y > 11.9 && y < 12.6, 2);
      for (let i = 0; i < 3; i++) {
        const hx = 13.6 + i * 2.9, hy = 4.4 + i * 1.6 + (peck === i ? 1 : 0);
        s.seg(12, 9, hx - 0.5, hy + 1.5, 1, 'hen2');
        s.ell(hx, hy, 2, 1.9, 'hhead');
        s.at(hx - 0.3, hy - 3, ['c.c', 'ccc'], { c: PER }).at(hx + 2.4, hy - 0.4, ['bb', 'b.'], { b: OCH }).at(hx + 0.4, hy - 1.2, EYE1, EK);
      }
      return { s: s, fx: 10, fy: 18, sh: [7, 2] };
    },
    /** 小雞 a chick out of a fallen Threehead: round and ochre, it hops after you */
    chick(f) {
      const s = new Sprite(11, 10, 0, 1), up = f % 4 < 2 ? 0 : 1;
      s.rect(3, 7, 1, 2, 'cleg').rect(6, 7, 1, 2, 'cleg');
      s.oy = 1 - up;
      s.ell(4.5, 4.5, 3.6, 3.1, 'chick').poly([[3.5, 4], [0.5, 3 - up], [1.5, 6]], 'chick2');
      s.at(8.6, 4, ['bb'], { b: PER }).at(6.4, 2.8, EYE1, EK);
      return { s: s, fx: 5, fy: 9, sh: [4, 1.5] };
    },
    /** 白猿 White Gibbon: a white ape with long arms and a gray face; it swings its arms as it walks */
    gibbon(f) {
      const s = new Sprite(16, 20), sw = Math.sin((f / 8) * TAU) * 2;
      s.seg(6, 9, 5 - sw, 15.5, 0.9, 'ape2').ell(5 - sw, 16, 1, 1, 'apehand');
      s.rect(5, 15, 2, 4 - lift(f, 0), 'ape2').rect(8, 15, 2, 4 - lift(f, 1), 'ape');
      s.ell(7.5, 11, 3.6, 4.6, 'ape').crease('ape', 5.2, 9, 5.8, 11, 2).crease('ape', 6.4, 13.4, 7, 15, 2);   // 毛
      s.ell(8.5, 4.5, 3.3, 3.1, 'ape');
      s.ell(9.6, 5.2, 2.1, 1.8, 'apeface').at(9.1, 4.2, EYE1, EK).at(10.9, 4.2, EYE1, EK).dot(s.cx(10.2), s.cy(6.2), MAT.apeface[3]);
      s.seg(9, 9, 9.5 + sw, 15.5, 1, 'ape').ell(9.5 + sw, 16, 1.1, 1.1, 'apehand');
      s.soles('ape', 17.5, 3).soles('ape2', 17.5, 3);
      return { s: s, fx: 8, fy: 19, sh: [5, 1.6] };
    },
    /** 白猿 up its tree: sits in the fork and throws fruit (frames 0 to 5 swaying, 6 the arm back, 7 thrown) */
    gibbonup(f) {
      const s = new Sprite(20, 23), sway = f < 6 ? [0, 0, 1, 1, 0, 0][f] : 0, fruit = ['lo', 'oo'], FK = { o: PER, l: PERL };
      s.poly([[7.5, 22], [8, 14], [7.5, 9], [11.5, 9], [11, 14], [12, 22]], 'bark').crease('bark', 10.4, 10, 10.8, 21.5, 3).crease('bark', 8.8, 15, 8.6, 20, 3);
      s.seg(9, 10, 3, 6, 0.8, 'bark2').seg(10, 10, 16, 6, 0.8, 'bark2');
      s.ell(9.5, 5, 9, 4.6, 'leaf').tint('leaf', (x, y, px, py) => hash(px >> 1, py >> 1, 61) < 0.2 && hash(px, py, 62) < 0.75, 2).tint('leaf', (x, y, px, py) => y < 5 && hash(px >> 1, py >> 1, 63) < 0.12, 0);
      for (const [x, y] of [[3, 4], [14, 3], [8, 2]]) s.at(x + 0.5, y, fruit, FK);
      const gx = 9.5 + sway;
      s.seg(gx - 1, 15, gx - 3, 18, 0.8, 'ape2');
      s.ell(gx, 13.5, 2.6, 3, 'ape');
      s.ell(gx + 0.4, 9.6, 2.3, 2.1, 'ape').ell(gx + 1.2, 10, 1.4, 1.2, 'apeface').at(gx + 0.8, 9.2, ['k.k'], EK);
      if (f < 6) { s.seg(gx + 1, 12, gx + 3.5, 13.5, 0.8, 'ape'); s.at(gx + 3.6, 12.6, fruit, FK); }
      else if (f === 6) { s.seg(gx + 1, 12, gx - 2.5, 8, 0.8, 'ape'); s.ell(gx - 3, 7, 1.4, 1.4, 'fruit'); }
      else s.seg(gx + 1, 12, gx + 5.5, 10, 0.8, 'ape');
      return { s: s, fx: 9.5, fy: 22, sh: [6, 1.8] };
    },
    /** 灌灌 Clearmind Dove: a gray dove, a lilac neck, flying low (0 to 5 flapping, 6 the shout, 7 the swoop) */
    clearmind(f) {
      const s = new Sprite(25, 17), dive = f === 7, low = dive ? 1 : 0;
      s.poly([[5, 8 + low], [0.5, 6 + low], [0.5, 10 + low], [5, 10.5 + low]], 'dove2').crease('dove2', 4.6, 8.4 + low, 1, 7.4 + low, 2).crease('dove2', 4.6, 9.6 + low, 1, 9.6 + low, 2);
      s.ell(10, 9 + low, 5.5, 3.5, 'dove');
      s.tint('dove', (x, y) => x > 12 && y < 9 + low, MAT.sheen[1]).tint('dove', (x, y, px, py) => x > 12.5 && y < 8.4 + low && (px + py) % 3 === 0, MAT.sheen[0]);
      s.ell(15.5, 6 + low * 2, 2.6, 2.4, 'dove2');
      if (f === 6) { s.at(18.4, 4, ['bbb', '...', 'bb.'], { b: OCH }); s.at(21.4, 1.6, ['k.', '.k', '.k', '.k', '.k', 'k.'], EK, true).at(23.6, 0.6, ['k.', '.k', '.k', '.k', '.k', '.k', '.k', 'k.'], EK, true); }
      else s.at(18.6, 5.8 + low * 2, ['bbb', 'bb.'], { b: OCH });
      s.at(16.2, 4.8 + low * 2, EYE1, EK);
      const tip = [2, 5, 8, 5, 2, 5][f % 6];
      s.poly(dive ? [[9, 8 + low], [2, 5], [4, 9 + low]] : f === 6 ? [[8, 8], [5, 4], [12, 8]] : [[8, 8], [9 + (tip > 6 ? 2 : 0), tip], [13, 8]], 'wingD');
      s.tint('wingD', (x, y, px, py) => (px + py) % 3 === 0, 3);   // 羽
      return { s: s, fx: 11, fy: 16, sh: [6, 1.8] };
    },
    /** 兕 Onehorn: a heavy blue-black ox with one ringed horn on its nose; it plods */
    onehorn(f) {
      const s = new Sprite(27, 20), plod = (i) => ((f + i * 4) % 8 < 2 ? 1 : 0);
      s.line(3, 8, 1, 13, 'bull2', { line: false }).ell(1.2, 13.8, 1.1, 1, 'tail', { line: false }).tint('tail', () => true, K);
      s.rect(6, 14, 2.5, 5 - plod(0), 'bull2').rect(15, 14, 2.5, 5 - plod(1), 'bull2');
      s.ell(12, 10.5, 8.5, 5, 'bull').crease('bull', 16.4, 7, 17, 10.6, 3).crease('bull', 17.6, 7.4, 18.2, 10.2, 3);   // the folds of a heavy neck
      s.rect(9, 14, 2.5, 5 - plod(2), 'bull').rect(18, 14, 2.5, 5 - plod(3), 'bull');
      s.ell(21, 8.5, 3.6, 3.3, 'bull2');
      s.ell(23.5, 10.3, 1.8, 1.5, 'bullM').dot(s.cx(24.6), s.cy(10), MAT.bullM[3]);
      s.poly([[22.5, 7], [23.5, 1.5], [25, 7]], 'horn').tint('horn', (x, y, px, py) => py % 2 === 0 && y > 3.2, 2);
      s.cells(s.cx(20.2), s.cy(7), ['ww', 'wk'], EK);   // a dark beast's eye is cream
      s.soles('bull', 17.5, 3).soles('bull2', 17.5, 3);
      return { s: s, fx: 13, fy: 19, sh: [10, 2.4] };
    },
    /** 鹿蜀 Songstripe (the elite): a horse with a white head, tiger stripes and a persimmon tail, singing */
    songstripe(f) {
      const s = new Sprite(38, 27), run = f < 6, up = run ? 0 : 1, p = (f / 6) * TAU;
      const leg = (x, i, m) => { const sw = run ? Math.round(Math.sin(p + i * 1.6) * 2.5) : 0; s.seg(x, 16, x + sw, 24 - (run ? lift(f, i) : 0), 1, m); };
      s.poly([[8, 10], [2, 8], [1, 12], [3, 16], [8, 13]], 'rtail').crease('rtail', 7, 11, 2.4, 9.6, 2).crease('rtail', 7, 12.4, 2.6, 13.6, 2);
      leg(10, 0, 'hleg2'); leg(24, 1, 'hleg2');
      s.ell(17, 13, 10, 5, 'horse').tint('horse', (x, y, px, py) => (px + Math.floor(py / 3)) % 7 === 0 && y < 16 && x > 9.5 && x < 25, 3);
      leg(12, 2, 'horse2'); leg(26, 3, 'horse2');
      s.soles('hleg2', 22, 3).soles('horse2', 22, 3);
      s.poly([[24, 10], [28, 4 - up], [31, 5 - up], [28, 12]], 'horse2').seg(25, 9, 28.5, 3.5 - up, 0.7, 'mane');
      s.ell(31, 5 - up, 3.2, 2.6, 'hwhite').ell(33.5, 6.2 - up, 1.7, 1.3, 'hwhite2').dot(s.cx(34.6), s.cy(6 - up), MAT.hwhite[3]);
      s.poly([[29, 2.5 - up], [29.5, 0], [30.8, 2.5 - up]], 'hwhite2');
      s.at(31.4, 3.8 - up, EYE1, EK);
      const ny = run ? [3, 2, 1, 0, 2, 1][f] : 0;
      s.at(35.6, ny, run ? ['..k', '..k', '..k', '.kk', 'kk.'] : ['..kk', '..k.', '..k.', '.kk.', 'kk..'], EK, true);   // a note of its song
      return { s: s, fx: 18, fy: 25, sh: [12, 2.6] };
    },
    /** 小馬 a foal out of a fallen Songstripe: small, ochre with two stripes, a white head; it trots after you */
    foal(f) {
      const s = new Sprite(14, 12), p = (f / 8) * TAU;
      const leg = (x, i) => s.seg(x, 8, x + Math.round(Math.sin(p + i * 1.6)), 10.5 - lift(f, i), 0.6, i % 2 ? 'horse' : 'hleg2');
      s.seg(2.5, 6, 1, 8, 0.8, 'rtail');
      leg(4, 0); leg(8, 1);
      s.ell(6, 6.5, 4, 2.6, 'horse').crease('horse', 5.4, 4.4, 5.2, 8, 3).crease('horse', 7.4, 4.2, 7.2, 8, 3);
      leg(5, 2); leg(9, 3);
      s.seg(8.5, 5.5, 10, 3.5, 0.9, 'horse2').ell(10.6, 3.2, 1.9, 1.6, 'hwhite').at(11.2, 2.4, EYE1, EK);
      return { s: s, fx: 6.5, fy: 11, sh: [5, 1.5] };
    },
    /** 迷穀老樹 Old Wayglow (the boss): an old mulberry with black grain, roots gripping the ground, a sleepy
     *  face in its trunk and seven flowers round its crown, where the game lights them (WorldArt.wayglowSpot) */
    oldglow(f) {
      const s = new Sprite(64, 72), sway = [0, 0, 1, 1, 0, 0, -1, -1][f], fx = 32, fy = 70;
      s.poly([[17, 70], [27, 60], [28, 70]], 'root').poly([[47, 70], [37, 60], [36, 70]], 'root2').poly([[24, 70], [30, 62], [31, 70]], 'root');
      s.poly([[26, 70], [27, 52], [25, 44], [39, 44], [37, 52], [38, 70]], 'bark').tint('bark', (x, y, px, py) => (px + (py >> 2)) % 5 === 0, K);
      s.ell(32 + sway, 32, 27, 19, 'crown').ell(19 + sway, 20, 13, 9, 'crown2').ell(45 + sway, 20, 13, 9, 'crown2').ell(32 + sway, 12, 15, 8, 'crown3');
      const leaves = (m, k, seed, p) => s.tint(m, (x, y, px, py) => hash(px >> 1, py >> 1, seed) < p && hash(px, py, seed + 1) < 0.75, k);   // clumps of leaves
      leaves('crown', 2, 51, 0.16); leaves('crown2', 3, 53, 0.14); leaves('crown3', 0, 55, 0.14); leaves('crown', 0, 57, 0.06);
      s.rect(29, 52, 6, 7, 'bark', { line: false }).at(32, 54, ['k..k.k..k', '.kk...kk.', '.........', '...kkk...'], EK);   // asleep
      for (const [x, y] of flowerSpots()) s.cells(x - 3, y - 3, ['...y...', '.w...w.', '..wyw..', 'y.yoy.y', '..wyw..', '.w...w.', '...y...'], { y: OCH, w: W, o: PER });
      return { s: s, fx: fx, fy: fy, sh: [24, 4] };
    },
    /** the chest an elite leaves */
    crate(f) {
      const s = new Sprite(14, 11);
      s.rect(1, 4, 12, 7, 'wood').rect(1, 1, 12, 3.5, 'wood2');
      s.tint('wood', (x, y, px, py) => py % 3 === 0 && hash(px >> 2, py, 7) < 0.6, 2).tint('wood2', (x, y, px, py) => py % 3 === 1 && hash(px >> 2, py, 8) < 0.5, 2);
      s.rect(3, 1, 1.5, 10, 'brass', { line: false }).rect(9.5, 1, 1.5, 10, 'brass', { line: false });
      s.rect(6, 4, 2, 3, 'brass2').at(7, 5, EYE1, EK).at(f % 4 < 2 ? 11.4 : 2.4, 1.2, ['w.', '.w'], EK);
      return { s: s, fx: 7, fy: 11, sh: [7, 2] };
    },
    /** an ink drop (experience): tier 0 to 2, a drop with a glint */
    light(f, o) {
      const t = Math.max(0, Math.min(2, (o && o.tier) | 0)), w = [3, 5, 5][t], h = [4, 5, 7][t], r = w / 2;
      const s = new Sprite(w, h);
      s.ell(r, h - r, r, r, 'ink').poly([[r, 0], [r - w * 0.36, h - r - 0.2], [r + w * 0.36, h - r - 0.2]], 'ink');
      const gx = s.cx(r - 0.7), gy = s.cy(h - r - 0.4);
      s.dot(gx, gy, f % 4 < 2 ? MAT.ink[0] : W); if (t) s.dot(gx, gy + 1, W);
      return { s: s, fx: r, fy: h, sh: [2, 1] };
    },
    /** the town's gate (the way out): thatched roof, two posts on stones tied to a beam, a blank sign */
    gate() {
      const s = new Sprite(54, 42);
      s.rect(9, 12, 4, 26, 'post').rect(41, 12, 4, 26, 'post2');
      for (const [m, x0, ky] of [['post', 9, 27], ['post2', 41, 31]]) s.tint(m, (x, y, px, py) => px % 3 === 1 && hash(px, py >> 2, 5) < 0.55, 2).at(x0 + 2, ky, ['dd', 'dd'], { d: MAT[m][3] });   // grain and a knot
      s.rect(7.5, 37, 7, 4, 'rock').rect(39.5, 37, 7, 4, 'rock').crease('rock', 10, 37.4, 11, 39.4, 3).crease('rock', 43.5, 38, 42.6, 40.4, 3);
      s.rect(5, 18, 44, 3, 'wood').tint('wood', (x, y, px, py) => (py - s.cy(18)) % 2 === 1 && hash(px >> 2, py, 7) < 0.6, 2);
      s.rect(8.6, 17.6, 4.8, 0.7, 'rope').rect(40.6, 17.6, 4.8, 0.7, 'rope').rect(8.6, 20.8, 4.8, 0.7, 'rope').rect(40.6, 20.8, 4.8, 0.7, 'rope');   // ropes tie the beam
      s.poly([[4, 12], [50, 12], [53, 8], [1, 8]], 'thatch').poly([[1, 8], [53, 8], [49, 2], [5, 2]], 'thatch2');
      thatch(s, 'thatch', 0); thatch(s, 'thatch2', 1);
      const yb = s.cy(12); for (let px = s.cx(4); px < s.cx(50); px++) if (hash(px, 1, 3) < 0.45) s.set(px, yb, 'thatch', true);   // a ragged edge
      s.rect(5, 1, 44, 1.5, 'hair.chestnut');
      for (let x = 8; x < 48; x += 6) s.rect(x, 0.9, 0.9, 1.8, 'rope', { line: false });
      s.rect(22, 13, 10, 4, 'sign');
      const y0 = s.cy(13), y1 = s.cy(17) - 1, x0 = s.cx(22), x1 = s.cx(32) - 1;
      for (const [x, y] of [[x0 + 1, y0 + 1], [x1 - 1, y0 + 1], [x0 + 1, y1 - 1], [x1 - 1, y1 - 1]]) s.dot(x, y, MAT.sign[3]);   // nails
      s.crease('sign', 23.5, 15, 30.5, 15, 2, 0.4);
      return { s: s, fx: 27, fy: 41 };
    },
    /** 抄書館 the library: a thatched stall of shelves, the open book on its stand in front */
    library() {
      const s = new Sprite(68, 54);
      s.rect(4, 14, 60, 34, 'wood2');
      s.rect(4, 14, 3.5, 35, 'post').rect(60.5, 14, 3.5, 35, 'post2');
      s.tint('post', (x, y, px, py) => px % 3 === 1 && hash(px, py >> 2, 5) < 0.5, 2).tint('post2', (x, y, px, py) => px % 3 === 1 && hash(px, py >> 2, 6) < 0.5, 2);
      const cols = ['book', 'book2', 'book3', 'book4', 'book', 'book2'];
      for (const y0 of [17, 25]) { s.rect(8, y0 + 6, 52, 1, 'wood', { line: false }); for (let x = 9, i = 0; x < 58; x += 2.5, i++) s.rect(x, y0 + (i % 3 === 0 ? 1 : 0), 2, 6 - (i % 3 === 0 ? 1 : 0), cols[(i * 7 + y0) % 6]); }
      for (const b of ['book', 'book2', 'book3', 'book4']) s.tint(b, (x, y) => (y > 18.6 && y < 19.3) || (y > 26.6 && y < 27.3), 2);   // a band on each spine
      s.rect(8, 33, 52, 14, 'wood').tint('wood', (x, y, px, py) => (py - s.cy(33)) % 6 === 5, 2);
      s.rect(31, 33, 4, 12, 'post').poly([[25, 28], [41, 28], [43, 33], [23, 33]], 'sign').line(33, 28, 33, 32, 'hair.chestnut', { line: false });
      s.tint('sign', (x, y, px, py) => y > 29 && y < 32.5 && (py % 2 === 0) && Math.abs(x - 33) > 1.2 && Math.abs(x - 33) < 7, 2);   // lines of writing on the open book
      s.poly([[0, 14], [68, 14], [63, 2], [5, 2]], 'thatch'); thatch(s, 'thatch', 0);
      s.rect(4, 1, 60, 1.5, 'hair.chestnut');
      s.rect(28, 7, 12, 5, 'sign');
      s.rect(3, 47, 62, 3, 'rock').crease('rock', 12, 47.4, 13, 49.4, 3).crease('rock', 50, 47.6, 49.2, 49.6, 3);
      return { s: s, fx: 34, fy: 50 };
    },
  };
  /** Straws: dark lines, a lit one beside, every 3 art pixels (shifted by o). */
  function thatch(s, m, o) { return s.tint(m, (x, y, px, py) => (px + o) % 3 === 0 || ((px + o) % 3 === 1 && hash(px, py, 9) < 0.3), 2).tint(m, (x, y, px, py) => (px + o) % 3 === 2 && hash(px, py, 8) < 0.35, 0); }
  /** 迷穀老樹's seven flowers in its sprite, in art pixels (the game lights them at WorldArt.wayglowSpot, 64 game px above its feet). */
  function flowerSpots() {
    const out = [];
    for (let i = 0; i < 7; i++) { const p = WA.wayglowSpot(i); out.push([Math.round(32 * U + p[0] / G), Math.round(70 * U - 64 / G + p[1] / G)]); }
    return out;
  }

  // game px from the point a thing stands on (the middle of its body) down to its feet, at its own size
  const FEET = { swordsman: 32.6, whiteear: 20, spurpig: 17, oxfin: 16, woodsplit: 12, backeye: 34, floodmoan: 60, threehead: 16, chick: 10, gibbon: 20, gibbonup: 26, clearmind: 16, onehorn: 22, songstripe: 38, foal: 12, oldglow: 64, crate: 18, light: 6, gate: 0, library: 0 };
  const CODES = Object.keys(FEET);

  // ---------------------------------------------------------------- frames and the picture cache
  // kept by size, not by count: a phone keeps at most CACHE_BYTES of small pictures, the oldest used go first
  const cache = new Map(), CACHE_BYTES = 24 * 1024 * 1024;
  let cacheBytes = 0;
  const bytesOf = (c) => c.width * c.height * 4;
  function frameOf(code, o) {
    let anim = null, A;
    if (code === 'swordsman') { anim = STILL[o.anim] != null ? o.anim : 'idle'; A = WA.frames(code, anim); A.still = STILL[anim]; }
    else { A = WA.frames(code) || { frames: 1, fps: 1, loop: true }; A.still = code === 'crate' ? 6 : 0; }
    const n = A.frames, m = (v) => ((v % n) + n) % n;
    let f;
    if (o.frame != null) f = m(o.frame | 0);
    else if (o.still) f = A.still;
    else if (A.loop) f = m(Math.floor((o.t || 0) * A.fps + (o.phase || 0) * n));
    else f = Math.max(0, Math.min(n - 1, Math.floor((o.at || 0) * A.fps)));
    return { anim: anim, f: f };
  }
  /** The small picture of a code in o's frame (a canvas at art size; fx, fy where its feet are). */
  function sprite(code, o) {
    o = o || {};
    const fr = frameOf(code, o), left = (o.facing || 1) < 0 && code !== 'gate' && code !== 'library';
    const step = code === 'swordsman' && o.step != null && !o.still && fr.anim !== 'idle' && fr.anim !== 'walk' ? ((o.step | 0) % 8 + 8) % 8 : null;
    const L = o.look || {}, Gr = o.gear || {};
    const key = code + '|' + (fr.anim || '') + '|' + fr.f + '|' + (step == null ? '' : step) + '|' + (code === 'swordsman' ? [L.sex, L.face, L.hair, L.hairColor, L.skin, Gr.hand, Gr.body, Gr.head, o.head ? 1 : 0, o.unarmed ? 1 : 0].join(',') : code === 'light' ? (o.tier | 0) : '') + (left ? '|L' : '') + (o.flash ? '|f' : '');
    let c = cache.get(key);
    if (c) { cache.delete(key); cache.set(key, c); return c; }
    const b = code === 'swordsman' ? person(o, fr.anim, fr.f, step) : BEAST[code](fr.f, o);
    const s = left ? b.s.mirror() : b.s, fx = left ? b.s.w - b.fx * U : b.fx * U;
    c = render(s, fx, b.fy * U, o.head || !b.sh ? null : [b.sh[0] * U, b.sh[1] * U], Math.max(o.flash ? 0.8 : 0, b.flash || 0));
    cache.set(key, c); cacheBytes += bytesOf(c);
    while (cacheBytes > CACHE_BYTES && cache.size > 1) { const k0 = cache.keys().next().value; cacheBytes -= bytesOf(cache.get(k0)); cache.delete(k0); }
    return c;
  }

  // ---------------------------------------------------------------- drawing on the game's canvas
  /** Screen pixels an art pixel takes for a thing scaled sc, on a canvas whose transform is t. */
  const resOf = (t) => Math.hypot(t.a, t.b) || 1;
  const stepOf = (sc, t) => Math.max(1, Math.round(G * sc * resOf(t)));
  let ME = null;
  /** Your own mark: two rings and four points under your feet (art-bible 0.8: you are found first). */
  function meMark() {
    if (ME) return ME;
    const rx = 13.5, ry = rx * 0.38, w = Math.ceil(2 * rx) + 18, h = Math.ceil(2 * ry) + 18, c = canvasOf(w, h), g = c.getContext('2d'), cx = w / 2, cy = h / 2;
    const ring = (r, q, th, col) => { g.fillStyle = col; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const e = ((x + 0.5 - cx) / r) ** 2 + ((y + 0.5 - cy) / q) ** 2; if (e <= 1 && ((x + 0.5 - cx) / (r - th)) ** 2 + ((y + 0.5 - cy) / (q - th * 0.8)) ** 2 > 1) g.fillRect(x, y, 1, 1); } };
    ring(rx + 1.5, ry + 1.5, 1.3, LINE); ring(rx + 0.4, ry + 0.4, 1.6, W); ring(rx - 1.1, ry - 1.1, 1.3, LINE);
    const pt = (px, py, rows) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') { g.fillStyle = r[i] === 'k' ? LINE : PER; g.fillRect(px + i, py + j, 1, 1); } });
    const X = Math.round(cx), Y = Math.round(cy), Rx = Math.round(rx), Ry = Math.round(ry);
    pt(X - Rx - 8, Y - 2, ['kk...', 'kook.', 'koook', 'kook.', 'kk...']); pt(X + Rx + 3, Y - 2, ['...kk', '.kook', 'koook', '.kook', '...kk']);
    pt(X - 2, Y - Ry - 7, ['kkkkk', 'koook', '.kok.', '..k..']); pt(X - 2, Y + Ry + 3, ['..k..', '.kok.', 'koook', 'kkkkk']);
    c.fx = cx; c.fy = cy; ME = c;
    return c;
  }
  function blitAt(ctx, c, dx, dy, n) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, Math.round(dx - c.fx * n), Math.round(dy - c.fy * n), c.width * n, c.height * n);
    ctx.restore();
  }
  /** Draw a thing standing at (x, y): WorldArt.draw's arguments. */
  function draw(ctx, code, x, y, o) {
    o = o || {};
    const base = WA.SIZE[code] || 100, sc = (o.size || base) / base, t = ctx.getTransform(), u = (o.size || base) / 100;
    if (o.head && code === 'swordsman') {
      const c = sprite(code, o), n = Math.max(1, Math.round((4.2 / U) * sc * resOf(t))), px = x - u, py = y - 25.5 * u;
      blitAt(ctx, c, t.a * px + t.c * py + t.e, t.b * px + t.d * py + t.f, n);
      return true;
    }
    const n = stepOf(sc, t), fy = y + FEET[code] * sc;
    const dx = t.a * x + t.c * fy + t.e, dy = t.b * x + t.d * fy + t.f;
    if (o.me) blitAt(ctx, meMark(), dx, dy, n);
    blitAt(ctx, sprite(code, o), dx, dy, n);
    return true;
  }

  // ---------------------------------------------------------------- the ground: one colour per art pixel
  // <palette-checked>
  // the ground's colours: grass is green over paper at 55% (art-bible 0.4), sand ochre at 30%; their
  // lighter and darker steps stay on the same two inks' line
  const GC = {
    grass: C('paper', 'green', 0.55), grassL: C('paper', 'green', 0.42), grassD: C('paper', 'green', 0.68), blade: C('green', 'key', 0.3), tip: C('green', 'cream', 0.25),
    sand: C('paper', 'ochre', 0.3), sandD: C('paper', 'ochre', 0.45), edge: C('green', 'key', 0.12),
    sea: C('paper', 'blue', 0.75), seaD: C('blue', 'key', 0.12), wave: C('cream'), shore: C('blue', 'cream', 0.4),
    litter: C('paper', 'brown', 0.32), litterD: C('paper', 'brown', 0.45), moss: C('paper', 'green', 0.7), mossL: C('paper', 'green', 0.58),
    leafG: C('green', 'key', 0.2), leafB: C('brown', 'key', 0.15), petal: C('cream'),
    stone: C('gray', 'paper', 0.4), stoneD: C('gray', 'key', 0.2), stoneL: C('gray', 'paper', 0.75), pebble: C('gray'), pebbleD: C('gray', 'key', 0.25), pebbleL: C('gray', 'cream', 0.45),
    rowStone: C('gray'), rowStoneD: C('gray', 'key', 0.3), rowStoneL: C('gray', 'cream', 0.35),
  };
  // </palette-checked>
  const GRGB = {};
  for (const k in GC) GRGB[k] = rgbOf(GC[k]);
  /** Art pixels placed by hand on a ground picture, the bottom middle at (x, y). */
  const bitAt = (g, x, y, rows) => rows.forEach((row, dy) => { for (let dx = 0; dx < row.length; dx++) { const col = row[dx]; if (col === '.') continue; g.fillStyle = BKEY[col]; g.fillRect(x + dx - (row.length >> 1), y + dy - rows.length + 1, 1, 1); } });
  const BKEY = { w: GC.wave, d: GC.seaD, b: GC.blade, t: GC.tip, l: GC.pebbleL, p: GC.pebble, q: GC.pebbleD, g: GC.leafG, r: GC.leafB, c: GC.petal, s: GC.sandD };
  const PEBBLE = ['.lp', 'lpq', '.qq'];
  // at(X, Y, x, y): what lies at (X, Y) units, (x, y) its art pixel (for checkered steps at the edges)
  const PLACE = {
    /** 招搖山 over the West Sea: grass, sandy patches, the sea's edge with foam on its lip and waves */
    beckon: {
      at(X, Y, x, y) {
        const v = vnoise(X / 34, Y / 34, 3) * 0.7 + vnoise(X / 10, Y / 10, 4) * 0.3, n = vnoise(X / 5, Y / 5, 9), ch = (x + y) & 1;
        if (v < 0.2) {
          if (v > 0.193) return hash(x >> 1, y, 31) < 0.7 ? 'wave' : 'shore';   // foam on the lip
          if (v > 0.185) return 'shore';
          if (v > 0.172) return ch ? 'shore' : 'sea';                            // the shallows
          return hash(x, y, 33) < 0.012 ? 'wave' : hash(x, y, 34) < 0.03 ? 'seaD' : 'sea';
        }
        if (v < 0.27) return n > 0.8 || (n > 0.77 && ch) || hash(x, y, 35) < 0.04 ? 'sandD' : 'sand';
        if (v < 0.285) return v > 0.28 && ch ? 'grass' : 'edge';
        return n > 0.8 || (n > 0.77 && ch) ? 'grassL' : n < 0.12 || (n < 0.15 && ch) ? 'grassD' : 'grass';
      },
      bit(g, kind, x, y, r) {
        if (kind === 'sea') { if (r < 0.35) bitAt(g, x, y, ['..ww.', '.w..w', 'w....']); return; }   // 水: a wave curling
        if (kind === 'grass' && r < 0.4) bitAt(g, x, y, ['..t..', 't.b.t', '.bbb.']);   // 草: blades from one root
        else if (r > 0.9) bitAt(g, x, y, PEBBLE);
      },
    },
    /** 迷穀林's forest floor: leaf litter and moss, fallen leaves */
    wayglow: {
      at(X, Y, x, y) {
        const v = vnoise(X / 26, Y / 26, 13) * 0.75 + vnoise(X / 8, Y / 8, 14) * 0.25, n = vnoise(X / 4, Y / 4, 19), ch = (x + y) & 1;
        if (v < 0.5 && !(v > 0.49 && ch)) return n > 0.78 || (n > 0.75 && ch) ? 'litterD' : 'litter';
        return n > 0.8 || (n > 0.77 && ch) ? 'mossL' : 'moss';
      },
      bit(g, kind, x, y, r) {
        if (r < 0.3) bitAt(g, x, y, kind === 'moss' ? ['..g', 'gg.', 'g..'] : ['..r', 'rr.', 'r..']);   // a fallen leaf
        else if (r > 0.93) bitAt(g, x, y, ['.c.', 'c.c', '.c.']);
        else if (r > 0.86) bitAt(g, x, y, PEBBLE);
      },
    },
    /** the town's plaza: trodden earth, flat stones, pebbles */
    plaza: {
      at(X, Y, x, y) { const n = vnoise(X / 5, Y / 5, 29); return n > 0.82 || (n > 0.79 && (x + y) & 1) || hash(x, y, 36) < 0.03 ? 'sandD' : 'sand'; },
      bit(g, kind, x, y, r) {
        if (r < 0.12) { ellPx(g, x + 0.75, y + 2.25, 6, 3, GC.stoneD); ellPx(g, x, y + 1.5, 5.25, 2.4, GC.stone); ellPx(g, x - 1.2, y + 0.8, 2.4, 0.9, GC.stoneL); }
        else if (r < 0.4) bitAt(g, x, y, ['sss']);
      },
    },
  };
  const NAMES = Object.keys(GC);
  function ellPx(g, cx, cy, rx, ry, col) {
    g.fillStyle = col;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) g.fillRect(x, y, 1, 1);
  }
  const CH = 64, chunks = new Map(), CELL = 9;   // CELL: units between small things
  /** What a place has at the art pixel (x, y). */
  const placeAt = (P, x, y) => P.at((x + 0.5) / U, (y + 0.5) / U, x, y);
  /** A 64 x 64 art-pixel piece of a place's ground (painted once, kept). */
  function chunk(place, cx, cy) {
    const key = place + '|' + cx + ',' + cy;
    let c = chunks.get(key);
    if (c) return c;
    const P = PLACE[place] || PLACE.beckon, X0 = cx * CH, Y0 = cy * CH;
    c = canvasOf(CH, CH);
    const g = c.getContext('2d'), img = g.createImageData(CH, CH), d = img.data;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CH; x++) { const col = GRGB[placeAt(P, X0 + x, Y0 + y)], i = (y * CH + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; }
    g.putImageData(img, 0, 0);
    // one small thing at most per 9 x 9 units, the same every time
    for (let j = Math.floor(Y0 / U / CELL) - 1; j <= Math.floor((Y0 + CH) / U / CELL) + 1; j++) for (let i = Math.floor(X0 / U / CELL) - 1; i <= Math.floor((X0 + CH) / U / CELL) + 1; i++) {
      const x = Math.round((i * CELL + Math.floor(hash(i, j, 22) * 7)) * U), y = Math.round((j * CELL + Math.floor(hash(i, j, 23) * 7)) * U), k = placeAt(P, x, y);
      P.bit(g, k.replace(/[LD]$/, ''), x - X0, y - Y0, hash(i, j, 21));
    }
    chunks.set(key, c);
    if (chunks.size > 600) chunks.delete(chunks.keys().next().value);
    return c;
  }
  let view = null;
  /** Lay a place's ground over the world rectangle (x0, y0, w, h), on the art grid of the current transform. */
  function layGround(ctx, place, x0, y0, w, h) {
    const t = ctx.getTransform(), res = resOf(t), n = Math.max(1, Math.round(G * res)), k = n / res;
    const AX0 = Math.floor(x0 / k) - 1, AY0 = Math.floor(y0 / k) - 1, AW = Math.ceil((x0 + w) / k) - AX0 + 2, AH = Math.ceil((y0 + h) / k) - AY0 + 2;
    if (!view || view.width < AW || view.height < AH) view = canvasOf(Math.max(AW, view ? view.width : 0), Math.max(AH, view ? view.height : 0));
    const g = view.getContext('2d');
    for (let cy = Math.floor(AY0 / CH); cy * CH < AY0 + AH; cy++) for (let cx = Math.floor(AX0 / CH); cx * CH < AX0 + AW; cx++) g.drawImage(chunk(place, cx, cy), cx * CH - AX0, cy * CH - AY0);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
    const sx = Math.round(t.e) + AX0 * n, sy = Math.round(t.f) + AY0 * n;
    ctx.drawImage(view, 0, 0, AW, AH, sx, sy, AW * n, AH * n);
    ctx.restore();
  }
  function ground(ctx, x0, y0, w, h, o) { layGround(ctx, o && o.place === 'wayglow' ? 'wayglow' : 'beckon', x0, y0, w, h); }
  function townFloor(ctx, x0, y0, w, h) { layGround(ctx, 'plaza', x0, y0, w, h); }
  let wallPic = null;
  /** Along the top of the plaza, from top down to its foot: the meadow, the way out through the gate, a row of stones. */
  function townWall(ctx, x0, x1, top, foot, gateX) {
    const t = ctx.getTransform(), res = resOf(t), n = Math.max(1, Math.round(G * res)), k = n / res;
    const AX0 = Math.floor(x0 / k), AY0 = Math.floor(top / k), AW = Math.ceil(x1 / k) - AX0 + 1, AH = Math.ceil(foot / k) - AY0 + 1;
    const key = [AX0, AY0, AW, AH, Math.round(gateX / k)].join(',');
    if (!wallPic || wallPic.key !== key) {
      const c = canvasOf(AW, AH), g = c.getContext('2d'), img = g.createImageData(AW, AH), d = img.data, gx = Math.round(gateX / k) - AX0, F = AH - 1;
      const rw = (34 * 0.92 * 0.8) / G, gap = ((34 + 58) / 2) * 0.92 / G + 3 * U;
      for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
        const X = AX0 + x, Y = AY0 + y, half = rw * (0.35 + 0.65 * (y / AH)), path = Math.abs(x - gx) < half;
        const meadow = placeAt(PLACE.beckon, X, Y), nm = path ? PLACE.plaza.at((X + 0.5) / U, (Y + 0.5) / U, X, Y) : meadow.startsWith('grass') ? meadow : 'grass';
        const col = GRGB[nm], i = (y * AW + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      const cs = CELL * U;
      for (let i = Math.floor(AX0 / cs); i * cs < AX0 + AW; i++) for (let j = 0; j < 3; j++) {
        const x = Math.round(i * cs + hash(i, j, 41) * 7 * U) - AX0, y = Math.round(3 * U) + Math.floor(hash(i, j, 42) * Math.max(1, AH - 15));
        if (Math.abs(x - gx) > rw + 3 && hash(i, j, 43) < 0.5) PLACE.beckon.bit(g, 'grass', x, y, 0.1);
      }
      for (let x = 0; x < AW; x += 9) { if (Math.abs(x + 4.5 - gx) < gap) continue; ellPx(g, x + 4.5, F, 4.5, 2.7, GC.rowStoneD); ellPx(g, x + 3.9, F - 0.9, 3.6, 1.95, GC.rowStone); ellPx(g, x + 3, F - 1.6, 1.6, 0.7, GC.rowStoneL); }
      c.key = key; wallPic = c;
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(wallPic, Math.round(t.e) + AX0 * n, Math.round(t.f) + AY0 * n, AW * n, AH * n);
    ctx.restore();
  }

  // ---------------------------------------------------------------- switching the game's art over
  const M = { draw: WA.draw, ground: WA.ground, townFloor: WA.townFloor, townWall: WA.townWall, warm: WA.warm };
  let queue = [], mDone = true;
  /** Paint ahead (in the town): every frame of the codes, both ways, and the ground round the start; the rest to M's warm. */
  function warm(codes, ms, o) {
    const end = now() + (ms == null ? 1e9 : ms);
    if (codes) {
      queue = [];
      const look = o && o.look, gear = o && o.gear, place = codes.includes('threehead') || codes.includes('oldglow') ? 'wayglow' : 'beckon', legs = [];
      for (const code of codes) {
        if (FEET[code] == null) continue;
        for (const facing of [1, -1]) {
          if (code === 'swordsman') {
            for (const anim in STILL) for (let f = 0; f < WA.frames(code, anim).frames; f++) {
              queue.push([code, { anim: anim, frame: f, facing: facing, look: look, gear: gear }]);
              // a cut, a hurt or a whirl while running has the running legs under it: each step its own picture
              if (anim !== 'idle' && anim !== 'walk') for (let st = 0; st < 8; st++) legs.push([code, { anim: anim, frame: f, step: st, facing: facing, look: look, gear: gear }]);
            }
          }
          else if (code === 'light') { for (let tier = 0; tier < 3; tier++) for (let f = 0; f < 8; f++) queue.push([code, { tier: tier, frame: f }]); }
          else for (let f = 0; f < 8; f++) queue.push([code, { frame: f, facing: facing }]);
        }
      }
      for (let cy = -3; cy < 3; cy++) for (let cx = -4; cx < 4; cx++) queue.push(['@', place, cx, cy]);
      queue = queue.concat(legs);   // last: a run starts walking, the fight comes a few seconds later
      const rest = codes.filter((c) => FEET[c] == null);
      mDone = rest.length ? M.warm.call(WA, rest, 0, o) : true;
    }
    while (queue.length && now() < end) { const q = queue.shift(); if (q[0] === '@') chunk(q[1], q[2], q[3]); else sprite(q[0], q[1]); }
    if (!queue.length && mDone !== true) mDone = M.warm.call(WA, null, Math.max(0, end - now()));
    return !queue.length && mDone === true;
  }
  function install() {
    WA.draw = function (ctx, code, x, y, o) { return FEET[code] != null ? draw(ctx, code, x, y, o) : M.draw.call(WA, ctx, code, x, y, o); };
    WA.ground = ground; WA.townFloor = townFloor; WA.townWall = townWall; WA.warm = warm;
    api.on = true;
  }
  let asked = false;
  try { asked = new URLSearchParams(root.location.search).get('art') === 'pixel'; } catch (e) { asked = false; }

  const api = { on: false, GRID: G, CODES: CODES, FEET: FEET, draw: draw, ground: ground, townFloor: townFloor, townWall: townWall, sprite: sprite, flowerSpots: flowerSpots,
    colours: () => [...used].concat(NAMES.map((k) => GC[k])), stray: () => [...stray], cacheBytes: () => cacheBytes, install: install };
  root.PixelArt = api;
  if (asked) install();
})(typeof globalThis !== 'undefined' ? globalThis : this);
