/*
 * pixel-art.js: 餘山 in pixels (art-bible v3.0 section 0, world-map.md 5), P1 to P3: the pixel pen, the
 * Swordsman (man and woman, every action), 招搖山's and 迷穀林's beasts, the ink drop and the chest, both
 * places' ground and the town (plaza, gate, library); P4's first part (what a run shows): the Swordsman's
 * effects and the field's, and the small pictures a run shows (16 and 24 art pixels).
 * Only with ?art=pixel in the address (owner tries it there first): WorldArt.draw, ground, townFloor,
 * townWall, icon, iconURL, warmIcons and the run's effects (WorldArt's, JobArt's and StageArt's) then
 * draw in pixels; everything else (the other jobs' effects, the other small pictures, the map, the
 * results, the book: P4's second part) stays art style M until it is redrawn. Without it nothing changes.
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
 *   PixelArt.frame(g, x, y, w, region)  a region's frame, 11 art pixels tall (Greece, 'west': the key on 赭)
 *   PixelArt.TWIN                勒拿's beasts (block G1, drawn but not in the game yet) and the 招搖山 beast whose
 *                                moves, frames and size each one takes; 九頭蛇 takes o.heads (3, 5, 7 or 9)
 *   PixelArt.iconPic(code, px), icon, iconURL, ICONS   the small pictures drawn so far (a canvas px device px square)
 *   PixelArt.fx, stageFx         the run's effects (WorldArt's and JobArt's arguments; StageArt's)
 *   PixelArt.made(reset)         how many pictures were painted, the first 400 keys (to count what a run paints live)
 *   PixelArt.clash()             icon material names refused because a beast or a person had them (should be none)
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
    shoe: R.shoe, shoe2: R.shoe, blade: R.steel, guard: R.ochre, hilt: R.brown, bag: R.brown, beltF: R.per,
    // gear (items.js looks): 桂木 and 棪木 blades, the 祝餘 grass cloak, 迷穀 barkcloth, the gold-and-jade circlet, the red-gold crown
    cassia: [C('ochre', 'cream', 0.3), C('brown', 'ochre', 0.45), C('brown'), C('brown', 'key', 0.4)],
    apple: [C('per', 'cream', 0.4), C('per', 'brown', 0.45), C('per', 'key', 0.35), C('per', 'key', 0.6)],
    cape: R.seaweed,
    vest: [C('brown', 'cream', 0.6), C('brown', 'cream', 0.35), C('brown'), C('brown', 'key', 0.55)],
    gold: R.ochre, gold2: R.ochre, jade: R.green, rgold: along('ochre', 'per', [0, 0.35, 0.7, 1]), rgold2: along('ochre', 'per', [0, 0.35, 0.7, 1]),
    // 勒拿's (items.js): planewood, pale, of the plane tree over its spring; the beet-leaf corslet, a leaf's green and its red ribs; the snail-shell helm
    plane: [C('ochre', 'cream', 0.7), C('ochre', 'cream', 0.4), C('ochre', 'brown', 0.35), C('brown', 'key', 0.35)],
    beet: [C('green', 'cream', 0.45), C('green', 'cream', 0.2), C('green', 'key', 0.1), C('green', 'key', 0.45)], beetrib: R.per,
    snail: [C('ochre', 'cream', 0.55), C('ochre', 'cream', 0.25), C('ochre', 'brown', 0.45), C('brown', 'key', 0.35)],
    snail2: [C('ochre', 'cream', 0.55), C('ochre', 'cream', 0.25), C('ochre', 'brown', 0.45), C('brown', 'key', 0.35)],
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
  // the Archer (block 5): green for his blue and her cream, his belt and the quiver's strap brown, her sash and tie ochre; the quiver, the bow's wood, the feathers
  Object.assign(MAT, { coatG: R.green, sleeveG: R.green, sleeveG2: R.green, coatGF: R.green, sleeveGF: R.green, sleeveGF2: R.green, beltG: R.brown, strapG: R.brown, beltGF: R.ochre, bandG: R.ochre, quiver: R.brown, quiver2: R.brown, bowW: R.brown, fletch: R.cream });
  for (const m of ['beltG', 'strapG', 'beltGF', 'bandG', 'fletch']) FLAT.add(m);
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
  // u: art pixels a unit, U unless given (the small pictures draw one drawing at 1 and at 1.5: on 16 and 24 art pixels)
  function Sprite(w, h, ox, oy, u) { this.u = u || U; this.w = Math.ceil(w * this.u); this.h = Math.ceil(h * this.u); this.ox = ox || 0; this.oy = oy || 0; this.n = 0; const N = this.w * this.h; this.m = new Array(N).fill(null); this.o = new Int32Array(N); this.ln = new Uint8Array(N); this.fx = new Array(N).fill(null); }
  const SP = Sprite.prototype;
  /** The middle of an art pixel, in units of the drawing. */
  SP.bx = function (x) { return (x + 0.5) / this.u - this.ox; };
  SP.by = function (y) { return (y + 0.5) / this.u - this.oy; };
  /** The art pixel that holds the point (x, y) of the drawing. */
  SP.cx = function (x) { return Math.floor((x + this.ox) * this.u); };
  SP.cy = function (y) { return Math.floor((y + this.oy) * this.u); };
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
    const r = (w || 0.5) / this.u;
    return this.tint(m, (x, y) => segD(x, y, x0, y0, x1, y1) <= r, k);
  };
  /** The lowest art pixel of a material's legs (below y): a hoof or a sole, a step darker. */
  SP.soles = function (m, below, k) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const i = y * this.w + x; if (this.m[i] === m && this.by(y) > below && (y === this.h - 1 || this.m[i + this.w] !== m)) this.fx[i] = MAT[m][k]; }
    return this;
  };
  /** The same drawing facing the other way, before it is lit: the light stays at the upper left. */
  SP.mirror = function () {
    const s = Object.create(SP); Object.assign(s, { u: this.u, w: this.w, h: this.h, ox: 0, oy: 0, n: this.n, m: new Array(this.w * this.h), o: new Int32Array(this.w * this.h), ln: new Uint8Array(this.w * this.h), fx: new Array(this.w * this.h) });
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
  // gear (items.js looks, world-art.js GEAR): a weapon's wood is its blade's material; small flat metal is lit, never checkered
  const BLADE = { cassia: 'cassia', apple: 'apple', plane: 'plane' };
  for (const m of ['gold', 'jade', 'rgold']) FLAT.add(m);
  MAT.cape2 = MAT.cape;   // the cloak over the shoulders, a line where it meets the part down the back
  function backParts(s, Q, gear) {
    if (gear.body === 'grasscloak') {   // 祝餘 grass down the back, the blades of it in its weave, a few of its 青華 (blue flowers)
      s.poly([[Q.tx - 3, Q.chest - 1], [Q.tx + 2, Q.chest - 1], [Q.tx + 1, 28], [Q.tx - 4, 29.5], [Q.tx - 8, 28], [Q.tx - 6, 20]], 'cape').tint('cape', (x, y, px, py) => (px + 2 * py) % 7 === 0, 3);
      for (const [bx, by] of [[Q.tx - 5.5, 23], [Q.tx - 2.5, 26.5], [Q.tx - 6.5, 27]]) s.dot(s.cx(bx), s.cy(by), MAT.coat[1]);
    }
    if (Q.bow && !Q.f && !gear.head) featherParts(s, Q);   // the Archer: a feather in his hair
    if (Q.head) { /* the head alone: no basket, no bag */ }
    else if (Q.bow) quiverParts(s, Q);   // the Archer: a quiver for his basket and her bag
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
    if (!P.draw) s.rect(t - 4.5 - sw, c + 1, 2, 4, Q.f ? 'sleeveF2' : 'sleeve2').ell(t - 3.5 - sw, c + 5.5, 1.2, 1.2, Q.SK2);   // far arm, behind (the Archer drawing: out front)
    if (!Q.f) {
      s.poly([[t - 3.5, c - 0.5], [t + 3.5, c - 0.5], [t + 4.5, Q.hem], [t - 4, Q.hem]], 'coat');
      s.crease('coat', t - 1.6, c + 6.8, t - 2.4, Q.hem - 0.3, 2).crease('coat', t + 2.6, c + 7, t + 3.4, Q.hem - 0.3, 2);   // folds from the belt down
      if (gear.body === 'barkcloth') s.poly([[t - 3, c], [t + 3, c], [t + 3.8, Q.hem - 1.5], [t - 3.5, Q.hem - 1.5]], 'vest').tint('vest', (x, y, px, py) => py % 3 === 0 && (px + py) % 7 !== 0, 3);   // its black grain
      if (gear.body === 'beetleaf') s.poly([[t - 3, c], [t + 3, c], [t + 3.8, Q.hem - 1.5], [t - 3.5, Q.hem - 1.5]], 'beet').line(t + 0.4, c + 0.5, t + 0.4, Q.hem - 2, 'beetrib', { line: false });   // a leaf, its red midrib
      s.line(t - 2, c, t + 3, c + 5, 'strap');
      s.rect(t - 3.5, c + 5, 8, 1.5, 'belt').rect(t + 1, c + 5, 3, 2.5, 'pouch');
      s.dot(s.cx(t - 0.6), s.cy(c + 5.5), MAT.belt[0]).crease('pouch', t + 1.2, c + 6, t + 3.8, c + 6, 3, 0.4);   // the buckle, the pouch's flap
    } else {
      s.poly([[t - 3, c - 0.5], [t + 3, c - 0.5], [t + 5, Q.hem], [t - 5, Q.hem]], 'coatF');
      for (const [a, b] of [[-1.8, -3], [0.4, 0.6], [2.4, 3.6]]) s.crease('coatF', t + a, c + 6, t + b, Q.hem - 0.3, 2);   // pleats below the sash
      if (gear.body === 'barkcloth') s.poly([[t - 2.5, c], [t + 2.5, c], [t + 3.5, Q.hem - 3], [t - 3.5, Q.hem - 3]], 'vest').tint('vest', (x, y, px, py) => py % 3 === 0 && (px + py) % 7 !== 0, 3);
      if (gear.body === 'beetleaf') s.poly([[t - 2.5, c], [t + 2.5, c], [t + 3.5, Q.hem - 3], [t - 3.5, Q.hem - 3]], 'beet').line(t + 0.4, c + 0.5, t + 0.4, Q.hem - 3.5, 'beetrib', { line: false });
      s.rect(t - 3.5, c + 4, 7.5, 1.5, 'beltF').line(t - 2.8, c + 5.4, t - 3.4, c + 7.4, 'beltF').line(t - 2.2, c + 5.4, t - 2, c + 7.2, 'beltF');   // the sash and its two ends
      s.line(t - 2, c, t + 3, c + 5, 'hilt', { line: false });
      if (!Q.bow) s.rect(t + 2.5, c + 5, 3, 3.5, 'bag').crease('bag', t + 2.6, c + 6, t + 5.4, c + 6, 3, 0.4);   // her bag (the Archer: only the quiver's strap)
    }
    s.cells(s.cx(t + 0.5) - 2, s.cy(c - 1), ['w..w', '.ww.'], { w: W });     // the collar
    if (gear.body === 'grasscloak') s.rect(t - 3.5, c - 1, 7, 1.5, 'cape2');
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
    if (!Q.f && !gear.head && !Q.bow) s.rect(x - 3.5, y - 2.5, 8, 1, 'band').line(x - 3.6, y - 2.4, x - 5.8, y - 1.4, 'band').line(x - 3.6, y - 1.8, x - 5.2, y + 0.6, 'band');   // the headband and its two tails
    if (Q.f && st === 'tail' && !gear.head) s.ell(x + 2.6, y - 3.6, 1.1, 0.8, 'band');   // her hair tie
    if (gear.head === 'goldjade') s.poly([[x - 0.5, y - 3], [x + 1.5, y - 3], [x + 0.5, y - 5.5]], 'gold2').rect(x - 3.5, y - 3, 8, 1.5, 'gold').ell(x + 0.5, y - 2.3, 1.1, 1.1, 'jade');   // 金玉: a circlet, a peak, a jade
    if (gear.head === 'redgold') { for (const [a, h] of [[-2.5, 1.5], [0.5, 2.5], [3.5, 1.5]]) s.poly([[x + a - 1, y - 3], [x + a + 1, y - 3], [x + a, y - 3 - h]], 'rgold2'); s.rect(x - 3.5, y - 3, 8, 1.5, 'rgold'); }   // 赤金: three points on a band
    if (gear.head === 'snailshell') {   // 蝸殼: a shell's dome over the crown, its whorl at the side, its lip over the brow
      s.fill((px, py) => ((px - x - 0.5) / 4.6) ** 2 + ((py - y + 2.2) / 3.6) ** 2 <= 1 && py < y - 1.6, 'snail').rect(x - 4, y - 2.6, 9, 1.2, 'snail2');
      s.tint('snail', (px, py) => { const r = Math.hypot(px - x - 1.6, py - y + 3.4), a = (Math.atan2(py - y + 3.4, px - x - 1.6) + TAU) % TAU; return [0, 1].some((k) => Math.abs(r - 0.5 - 0.42 * (a + k * TAU) / 2) < 0.32); }, 3);
    }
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
  /** The Swordsman in one frame (anim, f; legs from the running frame step under a cut or a hit); job 'lookout': the Archer. */
  function person(o, anim, f, step, job) {
    const s = new Sprite(48, 40, 11, 7), P = pose(anim, f, step), gear = o.gear || {}, Q = lookOf(o), bow = job === 'lookout';
    if (bow) shootPose(P, anim, f);
    const top = Q.f ? 6 : 5;
    Object.assign(Q, { bow: bow, head: !!o.head, top: top + P.bob, tx: 13.5 + P.lean, hx: 13 + P.lean, hy: top + 4.5 + P.bob, chest: (Q.f ? 15 : 14) + P.bob, hem: Q.f ? 26 : 22.5 });
    if (o.head) {
      backParts(s, Q, {}); headParts(s, Q, { face: 'n' }, {});
      if (bow) recloth(s);
      return { s: s, fx: Q.hx + 0.5 + 11, fy: Q.hy - 1 + 7 };
    }
    if (bow) return archer(s, Q, P, gear, o, anim, f);
    const G2 = grip(Q, P), bl = BLADE[gear.hand] || 'blade', arm = !o.unarmed;
    backParts(s, Q, gear);
    if (arm && G2.behind) swordParts(s, G2, bl);
    legParts(s, Q, P); bodyParts(s, Q, P, gear); headParts(s, Q, P, gear);
    const sl = Q.f ? 'sleeveF' : 'sleeve';
    s.seg(Q.tx + 2.5, Q.chest + 0.5, G2.H[0], G2.H[1], 1.1, sl).crease(sl, Q.tx + 2.4, Q.chest + 1.4, (Q.tx + 2.5 + G2.H[0]) / 2 + 0.3, (Q.chest + 0.5 + G2.H[1]) / 2 + 0.7, 2, 0.4);
    if (arm && !G2.behind) swordParts(s, G2, bl);
    s.ell(G2.H[0], G2.H[1], 1.3, 1.3, Q.SK);
    return { s: s, fx: 13.5 + 11, fy: 31 + 7, sh: [7, 2.2], flash: P.flash };
  }

  // ---------------------------------------------------------------- the Archer (block 5): the Swordsman's body in her own clothes, quiver and bow
  // As world-art.js draws her: green where he is blue and she cream, a quiver on the back for his basket and
  // her bag, no headband (a feather in his hair, an ochre tie in hers), the longbow in the near hand held
  // slanting out from the body, never across the face. Her shot ('attack'): the bow comes up, the far hand
  // draws to the chest (below the chin), looses on frame 3, the bow comes down.
  const STILL_BOW = { idle: 0, walk: 2, attack: 3, hurt: 1 };
  // per frame [how far out in front the bow hand is, how far the string is drawn 0..1, an arrow on it, lean]
  const SHOOT = [[3.5, 0.15, 1, 0], [5, 0.55, 1, 0], [6, 1, 1, 0], [6, 0, 0, 1], [5, 0, 0, 1], [3.5, 0, 0, 0]];
  const BOW = { cassiaBow: 'cassia', appleBow: 'apple', planeBow: 'plane' };
  const BOW_CLOTH = { coat: 'coatG', sleeve: 'sleeveG', sleeve2: 'sleeveG2', coatF: 'coatGF', sleeveF: 'sleeveGF', sleeveF2: 'sleeveGF2', belt: 'beltG', strap: 'strapG', beltF: 'beltGF', band: 'bandG' };
  /** The shot's frame on the pose: the far hand out front while it nocks and draws (frames 0 to 3). */
  function shootPose(P, anim, f) {
    if (anim !== 'attack') return;
    P.shot = SHOOT[f]; P.lean = SHOOT[f][3]; P.draw = f <= 3;
  }
  /** The Archer's colours on what was drawn in the Swordsman's: each part's folds and lights move with it. */
  function recloth(s) {
    for (let i = 0; i < s.m.length; i++) {
      const m = s.m[i], to = BOW_CLOTH[m]; if (!to) continue;
      s.m[i] = to;
      if (s.fx[i]) { const k = MAT[m].indexOf(s.fx[i]); if (k >= 0) s.fx[i] = MAT[to][k]; }
    }
    return s;
  }
  /** The quiver: a brown tube slanting to the far hip, a darker rim, two bands, three feathers over its mouth. */
  function quiverParts(s, Q) {
    const x = Q.tx, y = Q.top;
    for (const [a, b] of [[-8.2, 2.2], [-6.9, 1.2], [-5.7, 2.4]]) s.poly([[x + a - 0.9, y + b + 2.8], [x + a, y + b], [x + a + 0.9, y + b + 2.8]], 'fletch');
    s.poly([[x - 8.6, y + 5], [x - 5.6, y + 4.6], [x - 4.2, y + 17], [x - 6.8, y + 17.4]], 'quiver');
    s.rect(x - 8.9, y + 4, 3.6, 1.4, 'quiver2');
    s.crease('quiver', x - 8, y + 9, x - 5.2, y + 8.7, 3, 0.4).crease('quiver', x - 7.4, y + 14, x - 4.6, y + 13.7, 3, 0.4);
  }
  /** His feather: stuck in his hair behind the crown, leaning back, its quill a step darker. */
  function featherParts(s, Q) {
    const x = Q.hx, y = Q.hy;
    s.poly([[x - 2, y - 2.4], [x - 5, y - 4], [x - 7.2, y - 8.6], [x - 4, y - 6.8], [x - 2.4, y - 4.6]], 'fletch');
    s.crease('fletch', x - 2.8, y - 3.2, x - 6.2, y - 7.6, 2, 0.4);
  }
  /** The Archer in one frame: the body, legs and head in her clothes, then the bow in the near hand and the far hand on the string. */
  function archer(s, Q, P, gear, o, anim, f) {
    backParts(s, Q, gear); legParts(s, Q, P); bodyParts(s, Q, P, gear); headParts(s, Q, P, gear);
    const sl = Q.f ? 'sleeveF' : 'sleeve', K3 = P.shot, S0 = [Q.tx + 2.5, Q.chest + 0.5];
    // the bow hand H; a: the bow's lean (its top forward); pull, nock: the string drawn, an arrow on it
    let H, a, pull = 0, nock = 0, D = null;
    if (K3) { H = [S0[0] + K3[0], S0[1] - 0.5 + Math.max(0, f - 3) * 1.5]; a = 0.25; pull = K3[1]; nock = K3[2]; }
    else { const b = P.b * D2R; H = [Q.tx + 2 + Math.cos(b) * 5, Q.chest + 1 + Math.sin(b) * 5]; a = anim === 'hurt' ? 0.6 : anim === 'walk' ? 0.45 : 0.4; }
    const u = [Math.sin(a), -Math.cos(a)], fw = [Math.cos(a), Math.sin(a)], L = 7.5, bend = 1 + pull * 1.9;
    const at = (t) => [H[0] + u[0] * t * L - fw[0] * bend * t * t, H[1] + u[1] * t * L - fw[1] * bend * t * t];
    if (P.draw) {
      D = pull > 0 ? [H[0] - 2 - pull * 5, Q.chest + 2] : [Q.tx + 0.5, Q.chest + 1.8];
      s.seg(Q.tx - 1.5, Q.chest + 2, D[0], D[1], 1, sl + '2');
    }
    if (!o.unarmed) {
      const T1 = at(1), T2 = at(-1), pts = [];
      for (let i = -6; i <= 6; i++) pts.push(at(i / 6));
      if (D && pull > 0) { bare(s, T1[0], T1[1], D[0], D[1], K); bare(s, D[0], D[1], T2[0], T2[1], K); } else bare(s, T1[0], T1[1], T2[0], T2[1], K);
      if (D && pull > 0 && nock) {
        const l = Math.hypot(H[0] - D[0], H[1] - D[1]) || 1, d = [(H[0] - D[0]) / l, (H[1] - D[1]) / l], tip = [H[0] + d[0] * 2.4, H[1] + d[1] * 2.4];
        bare(s, D[0], D[1], tip[0], tip[1], MAT.hilt[1]);
        s.poly([[tip[0] + d[0] * 1.6, tip[1] + d[1] * 1.6], [tip[0] - d[1] * 0.9, tip[1] + d[0] * 0.9], [tip[0] + d[1] * 0.9, tip[1] - d[0] * 0.9]], 'blade');
      }
      chain(s, pts, 0.55, BOW[gear.hand] || 'bowW');
    }
    if (D) s.ell(D[0], D[1], 1.2, 1.2, Q.SK2);
    s.seg(S0[0], S0[1], H[0], H[1], 1.1, sl).crease(sl, S0[0] - 0.1, S0[1] + 0.9, (S0[0] + H[0]) / 2 + 0.3, (S0[1] + H[1]) / 2 + 0.7, 2, 0.4);
    s.ell(H[0], H[1], 1.3, 1.3, Q.SK);
    recloth(s);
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

  // ---------------------------------------------------------------- 勒拿 Lerna: Greece's first place (block G1's art)
  // world-map.md 4. Six beasts whose moves are 招搖山's one for one: each takes its twin's frames and size
  // (TWIN), so G1's play only swaps the codes. The plane tree at the spring of Amymone, the spring ringed
  // with stones carved with the Greek key, the marsh's ground (puddles, reeds) and the Greek frame (5.5).
  // Not drawn yet: the crowd that closes in round you (招搖山 has its snakes; Lerna's waits for midnight#1).
  const TWIN = { crumbsnatcher: 'whiteear', naphare: 'spurpig', puffjaw: 'oxfin', sidestep: 'woodsplit', karkinos: 'backeye', hydra: 'floodmoan' };
  // <palette-checked>
  // 九頭蛇's teal is green mixed with blue 45% (world-map.md 5.3); its light leans to green, its shade to
  // blue, so each step stays two inks. 赭, the Greek frame's ground, is brown mixed with persimmon 35%.
  const TEAL = [C('green', 'cream', 0.35), C('green', 'blue', 0.45), C('blue', 'key', 0.2), C('blue', 'key', 0.5)];
  const WATER = [C('blue', 'cream', 0.55), C('blue', 'cream', 0.3), C('blue'), C('blue', 'key', 0.3)];
  // the mouse a little darker than the gray ink and the crab than the pink, so they stand out of the grass
  const MOUSE = [C('gray', 'cream', 0.3), C('gray', 'key', 0.15), C('gray', 'key', 0.35), C('gray', 'key', 0.55)];
  const CRAB = [C('pink', 'cream', 0.4), C('pink', 'key', 0.1), C('pink', 'key', 0.28), C('pink', 'key', 0.5)];
  const PBARK = [C('gray', 'cream', 0.4), C('gray', 'green', 0.3), C('gray', 'key', 0.25), C('gray', 'key', 0.5)];
  Object.assign(MAT, {
    mouse: MOUSE, mouse2: MOUSE, mear: MOUSE, mear2: MOUSE, mfoot: R.pink, mpaw: R.pink, mbelly: R.cream, crumb: R.ochre,
    hare: R.brown, hare2: R.brown, hear: R.brown, hear2: R.brown, puff: R.cream, hbelly: R.cream, hmuzzle: R.cream,
    frog: R.seaweed, frog2: R.seaweed, throat: R.cream, feye: R.ochre, feye2: R.ochre,
    crab: CRAB, crab2: CRAB, claw: CRAB, claw2: CRAB, kleg: CRAB, kleg2: CRAB,
    hyd: TEAL, hyd2: TEAL, hn0: TEAL, hn1: TEAL, hn2: TEAL, hh0: TEAL, hh1: TEAL, hh2: TEAL, hydbelly: R.cream, hcrown: R.ochre, water: WATER, water2: WATER,
    pbark: PBARK, pbark2: PBARK, seed: R.brown, rock2: R.gray,
  });
  const BARK_PALE = C('cream', 'gray', 0.25), BARK_BROWN = C('brown', 'gray', 0.35), GOLD = [C('ochre', 'cream', 0.5), C('ochre')], FRAME_WEST = C('brown', 'per', 0.35), FRAME_EAST = C('green');
  // </palette-checked>
  for (const m of ['hh0', 'hh1', 'hh2', 'mbelly', 'hmuzzle', 'throat', 'feye', 'feye2', 'mpaw', 'hcrown']) FLAT.add(m);   // faces stay clean
  THIN.add('water').add('water2');   // the water round 九頭蛇 has no ink ring: it is water, not a thing
  /** How many heads 九頭蛇 has grown: 3, 5, 7 or 9 (o.heads; two more each time it comes up). */
  const hydraHeads = (o) => { const n = (o && o.heads) | 0; return n >= 9 ? 9 : n >= 7 ? 7 : n >= 5 ? 5 : 3; };
  /** The Greek key (回紋): a square spiral rising off a base line, one every 8 art pixels, 7 rows. */
  function keyRows(w) {
    const rows = Array.from({ length: 7 }, () => Array(w).fill('.'));
    const seg = (x0, y0, x1, y1) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) if (x >= 0 && x < w) rows[y][x] = 'k'; };
    for (let o = 0; o < w; o += 8) { seg(o, 6, o + 8, 6); seg(o, 6, o, 0); seg(o, 0, o + 6, 0); seg(o + 6, 0, o + 6, 4); seg(o + 6, 4, o + 2, 4); seg(o + 2, 4, o + 2, 2); seg(o + 2, 2, o + 4, 2); }
    return rows.map((r) => r.join(''));
  }
  /** A crab front on (橫行蟹 at k 1; the great crab Karkinos at 1.6, barnacled, gold-tipped): claws up, eyes on stalks. */
  function crab(f, k) {
    const s = new Sprite(24 * k, 16 * k, 0, k), q = (v) => v * k, cx = 12, open = f % 4 < 2;
    // three short legs a side, each bent at the knee; one pair lifted at a time, so it scuttles
    for (let i = 0; i < 3; i++) for (const sd of [-1, 1]) {
      const up = lift(f, i + (sd > 0 ? 1 : 0)) * 0.8, bx = cx + sd * (5.2 - i * 0.6), by = 9.2 + i * 0.9, fx = cx + sd * (10.2 - i * 1.9), fy = 13.6 - up * 0.6;
      const kx = (bx + fx) / 2 + sd * 0.6, ky = Math.min(by, fy) - 0.8 - up, m = sd < 0 ? 'kleg2' : 'kleg';
      s.seg(q(bx), q(by), q(kx), q(ky), q(0.62), m).seg(q(kx), q(ky), q(fx), q(fy), q(0.55), m);
    }
    s.soles('kleg', q(12.6), 3).soles('kleg2', q(12.6), 3);
    s.ell(q(cx), q(8.8), q(6), q(3.7), 'crab');
    if (k > 1.2) for (const [x, y] of [[9.4, 6.8], [13.4, 6.4], [15.4, 7.8], [11.4, 8.2]]) s.at(q(x), q(y), ['.l.', 'lgl'], { l: MAT.cream[1], g: MAT.rock[2] });   // barnacles
    for (const sd of [-1, 1]) {
      const m = sd < 0 ? 'claw2' : 'claw', px = cx + sd * 7.2;
      s.seg(q(cx + sd * 4.2), q(6.8), q(cx + sd * 6.6), q(4.2), q(0.7), m);
      s.ell(q(px), q(2.6), q(2.3), q(2), m);
      if (open) s.poly([[q(px + sd * 0.2), q(2.8)], [q(px - 1), q(-0.2)], [q(px + 1.2), q(-0.2)]], null);   // the pincer open
      else s.crease(m, q(px), q(2.4), q(px), q(0.8), 3);
      if (k > 1.2) s.tint(m, (x, y) => y < q(1.6), GOLD[1]).tint(m, (x, y, ax, ay) => y < q(1.6) && (ax + ay) % 3 === 0, GOLD[0]);
    }
    for (const sd of [-1, 1]) s.seg(q(cx + sd * 1.6), q(5.4), q(cx + sd * 1.8), q(3.4), Math.max(0.4, q(0.36)), 'crab2');   // eyes on stalks
    const E = k > 1.2 ? ['wkk', 'kkk', 'kkk'] : EYE2, ey = s.cy(q(2.6)) - (k > 1.2 ? 1 : 0);
    s.cells(s.cx(q(cx - 1.8)) - (E[0].length >> 1), ey, E, EK).cells(s.cx(q(cx + 1.8)) - (E[0].length >> 1), ey, E, EK);
    s.at(q(cx), q(10), k > 1.2 ? ['k..k', '.kk.'] : ['k.k', '.k.'], { k: MAT.crab[3] });   // a small smile
    return { s: s, fx: q(cx), fy: q(15), sh: [q(8), q(2)] };
  }
  Object.assign(BEAST, {
    /** 搶屑鼠 Crumbsnatcher (狌狌's moves: a crowd closing in, waddling): a round gray mouse up on its hind legs, pink ears, hugging a crumb */
    crumbsnatcher(f) {
      const s = new Sprite(18, 17, 0, 1), up = f % 4 === 1 || f % 4 === 2 ? 1 : 0;
      s.rect(6.2, 12.5 - up, 2.2, 2.5 + up - lift(f, 0), 'mfoot').rect(9.6, 12.5 - up, 2.2, 2.5 + up - lift(f, 1), 'mfoot').soles('mfoot', 13.5, 3);
      s.oy = 1 - up;
      const tip = f < 4 ? 0 : 1;
      s.line(4.6, 12.4, 2, 11.8, 'tail', { line: false }).line(2, 11.8, 0.8, 9.6 - tip, 'tail', { line: false }).line(0.8, 9.6 - tip, 1.8, 8 - tip, 'tail', { line: false }).tint('tail', () => true, MAT.mfoot[2]);
      s.ell(6.4, 3.6, 2.4, 2.3, 'mear2').ell(6.5, 3.8, 1.2, 1.2, 'inner', { line: false });
      s.ell(8.6, 10.6, 4.6, 4, 'mouse');
      s.ell(9.8, 11.6, 2.6, 2.6, 'mbelly', { line: false }).tint('mbelly', (x, y, px, py) => y > 12.4 && (px + py) % 2 === 0, MAT.mouse[0]);
      s.crease('mouse', 5, 8.8, 5.6, 9.8, 2).crease('mouse', 6.2, 8.2, 6.8, 9.2, 2);   // 毛 on its back
      s.ell(9.8, 6.4, 3.9, 3.4, 'mouse2').ell(13, 7.2, 1.9, 1.5, 'mouse2');
      s.ell(10.6, 2.8, 2.5, 2.4, 'mear').ell(10.7, 3, 1.3, 1.3, 'inner', { line: false });
      const ey = s.cy(5.6), ex = s.cx(11.4);
      s.cells(ex, ey, EYE2, EK).dot(ex - 1, ey + 2, PINK).dot(s.cx(14.6), s.cy(7), PINK).dot(s.cx(13.4), s.cy(8.2), MAT.mouse[3]);
      s.ell(12.4, 11.2, 2.1, 1.8, 'crumb').tint('crumb', (x, y, px, py) => (px * 2 + py) % 5 === 0, 0);   // the crumb it hugs
      s.ell(11.2, 10, 0.9, 0.8, 'mpaw').ell(13.4, 12.2, 0.9, 0.8, 'mpaw');
      return { s: s, fx: 9, fy: 16, sh: [6, 2] };
    },
    /** 打盹兔 Napping Hare (狸力's moves: it runs when hit): brown, black ear tips, a white scut; it hops slowly, eyes half shut */
    naphare(f) {
      const s = new Sprite(22, 18, 0, 1), hop = [0, 0, 1, 2, 2, 1, 0, 0][f];
      s.oy = 1 - hop;
      s.ell(2.8, 10.2, 1.9, 1.8, 'puff');
      s.poly([[12, 6.5], [11.2, 0.6], [12.8, 0.4], [13.8, 6]], 'hear').tint('hear', (x, y) => y < 2, K);
      if (hop) s.seg(6, 13, 2.4, 15.2, 1, 'hare2');   // the hind foot thrown back
      else s.ell(6.4, 12.4, 3.4, 2.6, 'hare2').rect(3, 14.4, 5.6, 1.6, 'hare2');
      s.ell(9.6, 10.6, 5.8, 4.2, 'hare');
      s.ell(10.8, 13.2, 3.8, 1.5, 'hbelly', { line: false });
      s.crease('hare', 6, 8.2, 6.8, 9.4, 2).crease('hare', 7.4, 7.6, 8.2, 8.8, 2);   // 毛
      if (hop) s.seg(13.6, 12.4, 15.6, 14.6 - hop * 0.5, 0.8, 'hare2');
      else s.rect(13, 12.6, 1.6, 3.4, 'hare2');
      s.soles('hare2', 14.6, 3);
      s.ell(15, 7.6, 3.4, 3, 'hare2').ell(17.6, 8.8, 1.3, 1.1, 'hmuzzle');
      s.poly([[14, 5.8], [14.6, 0.2], [16.4, 0.8], [15.8, 6.2]], 'hear2').tint('hear2', (x, y) => y < 1.8, K).crease('hear2', 15.2, 1.8, 15.2, 5, MAT.inner[1], 0.4);
      const ex = s.cx(15.8) - 1, ey = s.cy(6.8);
      s.cells(ex, ey, ['dd', 'kk'], { d: MAT.hare[3], k: K }).dot(ex - 1, ey + 2, PINK).dot(s.cx(18.8), s.cy(8.4), PINK);   // half-shut eyes: it naps
      return { s: s, fx: 9.5, fy: 16, sh: [7, 2] };
    },
    /** 鼓腮蛙 Puffjaw (鯥's moves: a leap straight at you): a dark green frog, a white jaw that puffs, yellow eyes */
    puffjaw(f) {
      const s = new Sprite(21, 15), puff = f % 4 < 2 ? 1 : 0, sit = f % 4 === 3 ? 0.5 : 0;
      s.ell(5.2, 10.8 + sit, 3.6, 2.4, 'frog2').rect(1.4, 12.6, 5.6, 1.4, 'frog2');
      s.ell(10, 8.8 + sit, 6.4, 4.4, 'frog').tint('frog', (x, y, px, py) => y < 10 && (px * 3 + py * 5) % 13 === 0, 3);   // spots
      s.rect(12.4, 11, 1.8, 3, 'frog2').soles('frog2', 12.8, 3);
      s.ell(14.6 + puff * 0.4, 10.6 + sit, 2.6 + puff, 2 + puff * 0.8, 'throat');
      s.ell(10.6, 4.8 + sit, 2.1, 2, 'feye').ell(14.6, 5.2 + sit, 2.1, 2, 'feye2');
      s.at(10.6, 4.4 + sit, EYE2, EK).at(14.6, 4.8 + sit, EYE2, EK);
      s.crease('frog', 12.8, 8.2 + sit, 16.2, 8.8 + sit, 3, 0.4).dot(s.cx(12.4), s.cy(9.4 + sit), PINK);   // its mouth, a blush
      return { s: s, fx: 10, fy: 14, sh: [7, 2] };
    },
    /** 橫行蟹 Sidestep Crab (旋龜's moves: zigzag, can't be pushed) */
    sidestep(f) { return crab(f, 1); },
    /** 大蟹 Karkinos (猼訑's moves; the elite): the same crab, bigger, barnacles on its shell, its claws gold-tipped */
    karkinos(f) { return crab(f, 1.6); },
    /**
     * 九頭蛇 Hydra (長右's moves; the boss), sitting in its water: heads front on with bean eyes on necks in a
     * fan; the middle head, the one that does not die, bigger and crowned in gold. o.heads: 3, 5, 7 or 9.
     */
    hydra(f, o) {
      const n = hydraHeads(o), W0 = { 3: 52, 5: 60, 7: 68, 9: 76 }[n], s = new Sprite(W0, 60), cx = W0 / 2, wy = 53, wl = 51.5, RX = 19, RY = 4.6;
      const pool = (x, y) => ((x - cx) / RX) ** 2 + ((y - wy) / RY) ** 2 <= 1;
      s.fill(pool, 'water', { line: false });
      // the tail's tip curling up out of the water on the right
      s.seg(cx + 9, 52, cx + 13.5, 50.5, 1.4, 'hyd2').seg(cx + 13.5, 50.5, cx + 15.6, 48, 1.1, 'hyd2').seg(cx + 15.6, 48, cx + 15, 46.2, 0.8, 'hyd2');
      s.ell(cx, 46.5, 13, 7, 'hyd').tint('hyd', (x, y, px, py) => { if (y > 45) return false; const u = (px + (Math.floor(py / 2) % 2) * 3) % 6, v = py % 2; return (v === 0 && (u === 0 || u === 4)) || (v === 1 && u >= 1 && u <= 3); }, 2);   // 鱗
      s.ell(cx, 48.5, 7.5, 4, 'hydbelly', { line: false }).tint('hydbelly', (x, y, px, py) => py % 3 === 0, 2);
      // the heads round the middle one: k a side, inner ones higher (behind), outer ones lower
      const SIDE = { 3: [[13, 24]], 5: [[10, 19], [19, 29]], 7: [[9, 17], [17, 23], [24, 32]], 9: [[8, 16], [15, 20], [22, 26], [29, 33]] }[n], kk = SIDE.length;
      const heads = [];
      SIDE.forEach(([dx, hy], i) => { for (const sd of [-1, 1]) heads.push({ i: heads.length, x: cx + sd * dx, y: hy, bx: cx + sd * (1.5 + (i + 1) * (8.5 / kk)), by: 43, r: 1.5, mid: false }); });
      heads.sort((a, b) => a.y - b.y);
      heads.push({ i: heads.length, x: cx, y: 15, bx: cx, by: 41, r: 1.9, mid: true });
      for (const h of heads) {
        const sw = h.mid ? 0 : Math.sin((f / 8) * TAU + h.i * 1.9) * 0.9, hx = h.x + sw, hy = h.y + (h.mid ? [0, 0, 1, 1, 1, 1, 0, 0][f] : 0);
        const P = h.mid ? [[cx, h.by], [cx - 1.6, 33], [cx + 1.6, 24], [hx, hy + 2]] : [[h.bx, h.by], [h.bx + (hx - h.bx) * 0.55, h.by - 3], [hx, hy + (h.by - hy) * 0.55], [hx, hy + 1.5]];
        const pts = [];
        for (let j = 0; j <= 10; j++) { const t = j / 10, u = 1 - t; pts.push([0, 1].map((a) => u * u * u * P[0][a] + 3 * u * u * t * P[1][a] + 3 * u * t * t * P[2][a] + t * t * t * P[3][a])); }
        // a snake's neck, a little thicker where it leaves the body
        s.fill((x, y) => { for (let j = 0; j < 10; j++) if (segD(x, y, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= h.r * (1.2 - 0.25 * j / 10)) return true; return false; }, 'hn' + (h.i % 3));
        const hm = h.mid ? 'hh2' : 'hh' + (h.i % 2), ex = s.cx(hx + 0.3), ey = s.cy(hy) - 1;
        s.ell(hx + 0.3, hy, h.mid ? 4.4 : 3.4, h.mid ? 3.7 : 2.9, hm);
        if (h.mid) {
          s.cells(ex - 4, ey, EYE2, EK).cells(ex + 2, ey, EYE2, EK).dot(ex - 5, ey + 3, PINK).dot(ex + 4, ey + 3, PINK).cells(ex - 1, ey + 3, ['mm'], { m: MAT.hh2[3] });
          // the gold crown of the head that does not die
          s.rect(hx - 3.2, hy - 4.6, 7, 1.4, 'hcrown').poly([[hx - 3.2, hy - 4.4], [hx - 3, hy - 7], [hx - 1.4, hy - 4.4]], 'hcrown').poly([[hx - 1.2, hy - 4.4], [hx + 0.3, hy - 8], [hx + 1.8, hy - 4.4]], 'hcrown').poly([[hx + 2, hy - 4.4], [hx + 3.6, hy - 7], [hx + 3.8, hy - 4.4]], 'hcrown');
          s.dot(s.cx(hx + 0.3), s.cy(hy - 5.6), W).dot(s.cx(hx - 2.4), s.cy(hy - 3.8), GOLD[0]);
        } else {
          s.cells(ex - 3, ey, EYE2, EK).cells(ex + 1, ey, EYE2, EK);
          // the heads moan in turn: a small round mouth, no teeth
          if ((f + h.i) % 4 === 0) s.cells(ex - 1, ey + 3, ['.k.', 'kik', '.k.'], { k: K, i: MAT.inner[2] });
          else s.dot(ex, ey + 3, MAT[hm][3]);
        }
      }
      // the near half of the water, over its body: a light line where the water meets it, a ripple round it
      s.fill((x, y) => pool(x, y) && y >= wl, 'water2', { line: false });
      s.tint('water2', (x, y, px, py) => py === s.cy(wl) && Math.abs(x - cx) < 15, W).tint('water2', (x, y) => { const e = ((x - cx) / (RX * 0.82)) ** 2 + ((y - wy) / (RY * 0.82)) ** 2; return e <= 1 && e > 0.8 && y > wy; }, 0);
      return { s: s, fx: cx, fy: wy };
    },
    /** 懸鈴木 the plane tree at the spring of Amymone (保薩尼亞斯 2.37.4): bark in pale and brown patches, seed balls hanging */
    planetree() {
      const s = new Sprite(34, 46);
      s.seg(16.4, 29, 9.5, 19, 1, 'pbark2').seg(17.6, 28, 25, 18.5, 1, 'pbark2').seg(17, 28, 17.2, 17, 1.1, 'pbark2');
      s.poly([[13.2, 45], [14.6, 40], [15, 26], [19, 26], [19.4, 40], [20.8, 45]], 'pbark');
      s.poly([[10.4, 45], [14.6, 41], [15.2, 45]], 'pbark2').poly([[23.6, 45], [19.4, 41], [18.8, 45]], 'pbark2');
      for (const m of ['pbark', 'pbark2']) s.tint(m, (x, y, px, py) => hash(px >> 1, py >> 1, 71) > 0.62, BARK_PALE).tint(m, (x, y, px, py) => hash(px >> 1, py >> 1, 72) > 0.84, BARK_BROWN);   // the bark peels in patches
      s.ell(17, 15, 15.5, 9.5, 'leaf').ell(9, 10.5, 8, 6.5, 'leaf2').ell(25, 10, 8, 6.5, 'leaf3').ell(17, 6.2, 8.5, 5.5, 'leaf2');
      const leaves = (m, k, seed, p) => s.tint(m, (x, y, px, py) => hash(px >> 1, py >> 1, seed) < p && hash(px, py, seed + 1) < 0.75, k);
      leaves('leaf', 2, 81, 0.18); leaves('leaf2', 0, 83, 0.14); leaves('leaf3', 2, 85, 0.16); leaves('leaf', 0, 87, 0.08);
      const B = { l: MAT.seed[0], b: MAT.seed[1], d: MAT.seed[2] };
      for (const [x, len] of [[6, 2], [12.5, 4], [21.5, 3], [27.5, 2]]) {
        const px = s.cx(x), py = s.cy(15 + 9.5 * Math.sqrt(1 - ((x - 17) / 15.5) ** 2)) - 1;   // from the crown's lower edge
        for (let j = 0; j < len; j++) s.dot(px, py + j, MAT.seed[3], true);
        s.cells(px - 1, py + len, ['lb.', 'bbd', '.d.'], B);   // a seed ball on its stalk
      }
      return { s: s, fx: 17, fy: 45, sh: [11, 2.6] };
    },
    /** 泉 the spring of Amymone: a ring of cut stones round the water, the Greek key carved round their face (world-map.md 5.5) */
    spring() {
      const s = new Sprite(62, 28), cx = 31, cy = 11, RX = 30, RY = 9.7, FH = 6, IX = 25, IY = 6.6;
      const yb = (x) => { const e = 1 - ((x - cx) / RX) ** 2; return e < 0 ? null : cy + RY * Math.sqrt(e); };
      s.fill((x, y) => { const b = yb(x); return b != null && y > b - 1 && y <= b + FH; }, 'rock');
      s.ell(cx, cy, RX, RY, 'rockTop');
      s.ell(cx, cy, IX, IY, 'rock2');   // the inner wall, seen on the far side
      s.fill((x, y) => ((x - cx) / IX) ** 2 + ((y - cy) / IY) ** 2 <= 1 && ((x - cx) / (IX - 0.4)) ** 2 + ((y - cy - 1.4) / (IY - 0.4)) ** 2 <= 1, 'water');
      s.tint('water', (x, y) => { const e = ((x - cx) / (IX * 0.55)) ** 2 + ((y - cy - 1.4) / (IY * 0.55)) ** 2; return e <= 1 && e > 0.78; }, 0);   // a ring where the spring wells up
      s.at(cx, cy + 0.6, ['.w.', 'w.w', '.w.'], { w: W });
      // the stones: joints across the rim and down the face
      for (let j = 0; j < 16; j++) {
        const a = (j + 0.5) * (TAU / 16), c = Math.cos(a), sn = Math.sin(a);
        s.crease('rockTop', cx + IX * c, cy + IY * sn, cx + RX * c, cy + RY * sn, 2);
        if (sn > 0.15) s.crease('rock', cx + RX * c, cy + RY * sn + 0.6, cx + RX * c, cy + RY * sn + FH, 2);
      }
      // the Greek key, carved in the face's deepest step, following its curve
      const K7 = keyRows(s.w);
      for (let px = 0; px < s.w; px++) {
        let top = -1;
        for (let py = 0; py < s.h; py++) if (s.m[py * s.w + px] === 'rock') { top = py; break; }
        if (top < 0) continue;
        for (let j = 0; j < 7; j++) { const py = top + 1 + j, i = py * s.w + px; if (K7[j][px] === 'k' && s.m[i] === 'rock') s.dot(px, py, MAT.rock[3]); }
      }
      return { s: s, fx: cx, fy: cy + RY + FH + 1 };
    },
  });
  /** 如意雲頭: two curls held in one rounded heart, one every 10 art pixels, 7 rows (art-bible 0.5; never a face: no eyes, no mouth). */
  const RUYI = ['.kk...kk..', 'k..k.k..k.', 'k.kk.kk.k.', 'k.k...k.k.', '.k.....k..', '..k...k...', '...kkk....'];
  /**
   * A region's frame (world-map.md 5.5): a band 11 art pixels tall, two ink rules round its pattern on its
   * colour, drawn on g at (x, y), w long, one canvas pixel an art pixel. Greece ('west'): the key on 赭;
   * 山海經 ('east'): 如意雲頭 on green, like bronze.
   */
  function frame(g, x, y, w, region) {
    if (region !== 'west' && region !== 'east') return false;
    g.fillStyle = K; g.fillRect(x, y, w, 1); g.fillRect(x, y + 10, w, 1);
    g.fillStyle = region === 'west' ? FRAME_WEST : FRAME_EAST; g.fillRect(x, y + 1, w, 9);
    const rows = region === 'west' ? keyRows(w + 8).map((r) => r.slice(3)) : RUYI.map((r) => { let o = ''; for (let i = 0; i < w; i++) o += r[(i + 5) % 10]; return o; });
    g.fillStyle = K;
    rows.forEach((r, j) => { for (let i = 0; i < w; i++) if (r[i] === 'k') g.fillRect(x + i, y + 2 + j, 1, 1); });
    return true;
  }

  // game px from the point a thing stands on (the middle of its body) down to its feet, at its own size
  const FEET = { swordsman: 32.6, lookout: 32.6, whiteear: 20, spurpig: 17, oxfin: 16, woodsplit: 12, backeye: 34, floodmoan: 60, threehead: 16, chick: 10, gibbon: 20, gibbonup: 26, clearmind: 16, onehorn: 22, songstripe: 38, foal: 12, oldglow: 64, crate: 18, light: 6, gate: 0, library: 0 };
  Object.assign(FEET, { crumbsnatcher: 17, naphare: 16, puffjaw: 15, sidestep: 14, karkinos: 23, hydra: 60, planetree: 0, spring: 0 });   // 勒拿
  const CODES = Object.keys(FEET);
  // the people: drawn by person() from a look and gear (the Swordsman, the Archer); their own still frames
  const PEOPLE = { swordsman: STILL, lookout: STILL_BOW };

  // ---------------------------------------------------------------- frames and the picture cache
  // kept by size, not by count: a phone keeps at most CACHE_BYTES of small pictures, the oldest used go first
  const cache = new Map(), CACHE_BYTES = 24 * 1024 * 1024, made = { n: 0, keys: [] };   // made: pictures painted (PixelArt.made)
  let cacheBytes = 0;
  const bytesOf = (c) => c.width * c.height * 4;
  function frameOf(code, o) {
    let anim = null, A;
    if (PEOPLE[code]) { const ST = PEOPLE[code]; anim = ST[o.anim] != null ? o.anim : 'idle'; A = WA.frames(code, anim); A.still = ST[anim]; }
    else { A = WA.frames(code) || WA.frames(TWIN[code]) || { frames: 1, fps: 1, loop: true }; A.still = code === 'crate' ? 6 : 0; }
    if (code === 'hydra') anim = 'heads' + hydraHeads(o);   // in the picture's key: each count of heads is its own picture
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
    const step = PEOPLE[code] && o.step != null && !o.still && fr.anim !== 'idle' && fr.anim !== 'walk' ? ((o.step | 0) % 8 + 8) % 8 : null;
    const L = o.look || {}, Gr = o.gear || {};
    const key = code + '|' + (fr.anim || '') + '|' + fr.f + '|' + (step == null ? '' : step) + '|' + (PEOPLE[code] ? [L.sex, L.face, L.hair, L.hairColor, L.skin, Gr.hand, Gr.body, Gr.head, o.head ? 1 : 0, o.unarmed ? 1 : 0].join(',') : code === 'light' ? (o.tier | 0) : '') + (left ? '|L' : '') + (o.flash ? '|f' : '');
    let c = cache.get(key);
    if (c) { cache.delete(key); cache.set(key, c); return c; }
    made.n++; if (made.keys.length < 400) made.keys.push(key);
    const b = PEOPLE[code] ? person(o, fr.anim, fr.f, step, code) : BEAST[code](fr.f, o);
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
    const base = WA.SIZE[code] || WA.SIZE[TWIN[code]] || 100, sc = (o.size || base) / base, t = ctx.getTransform(), u = (o.size || base) / 100;
    if (o.head && PEOPLE[code]) {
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
  // <palette-checked>
  // 勒拿's marsh: the same grass; puddles (paper and blue) with a wet bank, trodden mud round them, reeds
  Object.assign(GC, { puddle: C('paper', 'blue', 0.62), puddleL: C('blue', 'cream', 0.5), mud: C('paper', 'brown', 0.36), mudD: C('paper', 'brown', 0.5), reed: C('brown', 'key', 0.35) });
  // </palette-checked>
  const GRGB = {};
  for (const k in GC) GRGB[k] = rgbOf(GC[k]);
  /** Art pixels placed by hand on a ground picture, the bottom middle at (x, y). */
  const bitAt = (g, x, y, rows) => rows.forEach((row, dy) => { for (let dx = 0; dx < row.length; dx++) { const col = row[dx]; if (col === '.') continue; g.fillStyle = BKEY[col]; g.fillRect(x + dx - (row.length >> 1), y + dy - rows.length + 1, 1, 1); } });
  const BKEY = { w: GC.wave, b: GC.blade, t: GC.tip, l: GC.pebbleL, p: GC.pebble, q: GC.pebbleD, g: GC.leafG, r: GC.leafB, c: GC.petal, s: GC.sandD };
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
  Object.assign(BKEY, { m: GC.reed });
  /** 勒拿's marsh (world-map.md 4.2): grass, puddles with a wet bank and a light lip, mud trodden round them, reeds by the water */
  PLACE.lerna = {
    at(X, Y, x, y) {
      const v = vnoise(X / 15, Y / 15, 71) * 0.7 + vnoise(X / 6, Y / 6, 72) * 0.3, n = vnoise(X / 5, Y / 5, 79), ch = (x + y) & 1;
      if (v < 0.26) {
        if (v > 0.247) return 'edge';                                    // the wet bank
        if (v > 0.236) return ch ? 'puddleL' : 'puddle';                 // the lip
        return hash(x, y, 73) < 0.012 ? 'wave' : 'puddle';
      }
      if (v < 0.32) return n > 0.78 || (n > 0.75 && ch) || hash(x, y, 74) < 0.04 ? 'mudD' : 'mud';
      if (v < 0.33) return ch ? 'grass' : 'mud';
      return n > 0.8 || (n > 0.77 && ch) ? 'grassL' : n < 0.12 || (n < 0.15 && ch) ? 'grassD' : 'grass';
    },
    bit(g, kind, x, y, r) {
      if (kind === 'puddle') { if (r < 0.35) bitAt(g, x, y, ['.ww.', 'w..w']); return; }   // 水: a ripple
      if (kind === 'mud' || kind === 'edge') { if (r < 0.7) bitAt(g, x, y, r < 0.35 ? ['.m...m.', '.m.m.m.', '.b.m.b.', '.b.b.b.', 'tb.b.bt', '.b.b.b.', '..bbb..'] : ['.m..', '.m.m', '.b.m', 'tb.b', '.bb.']); return; }   // reeds, their brown heads
      if (kind === 'grass' && r < 0.35) bitAt(g, x, y, ['..t..', 't.b.t', '.bbb.']);
      else if (r > 0.92) bitAt(g, x, y, PEBBLE);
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
  function ground(ctx, x0, y0, w, h, o) { layGround(ctx, o && (o.place === 'wayglow' || o.place === 'lerna') ? o.place : 'beckon', x0, y0, w, h); }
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

  // ---------------------------------------------------------------- small pictures (P4 first part: what a run shows; art-bible 0.9)
  // Each is one drawing in a box of 16 x 16 units, kept 1 unit off its edges (the ink outline goes round it,
  // inside the box): drawn with a unit of 1.5 art pixels it is the 24 art-pixel picture, with 1 the 16 one
  // (sm: the small one, where a detail of one art pixel would be lost). A small picture s CSS px square at
  // res device px per CSS px takes the grid that fills it best with whole screen pixels (iconGrid), so it is
  // as sharp as everything else. Codes without a pixel drawing yet stay art style M (the second part of P4).
  // <palette-checked>
  // their own materials, flat (q.<ink>; q2: the same ink laid over q, a deep line between them; i.: the rest). A name
  // already taken is refused and kept in clash (12/12: an icon's 'water' had repainted 九頭蛇's pool and the spring)
  // clash: a name a beast or a person had first; owned: what each name was given, so one taken over later shows too (PixelArt.clash)
  const clash = [], owned = new Map(), own = (k, r) => { if (MAT[k]) clash.push(k); else { MAT[k] = r; FLAT.add(k); owned.set(k, r); } };
  for (const k in IK) { own('q.' + k, R[k]); own('q2.' + k, R[k]); }
  own('i.dirt', [C('paper', 'ochre', 0.25), C('paper', 'ochre', 0.5), C('ochre'), C('ochre', 'key', 0.3)]);
  own('i.iron', [C('gray', 'cream', 0.35), C('gray', 'key', 0.2), C('gray', 'key', 0.4), C('gray', 'key', 0.6)]);
  own('i.sky', [C('blue', 'cream', 0.7), C('blue', 'cream', 0.45), C('blue'), C('blue', 'key', 0.3)]);
  own('i.print', R.dark); own('i.water', [C('blue', 'cream', 0.45), C('blue'), C('blue', 'key', 0.22), C('blue', 'key', 0.5)]);
  const BLUEL = C('blue', 'cream', 0.55), GRAYD = C('gray', 'key', 0.35), BLUED = C('blue', 'key', 0.35);
  // </palette-checked>
  /** A line of bare art pixels (no outline round it) between two points of the drawing. */
  function bare(s, x0, y0, x1, y1, col) {
    let a = s.cx(x0), b = s.cy(y0); const c = s.cx(x1), d = s.cy(y1), dx = Math.abs(c - a), dy = -Math.abs(d - b), sx = a < c ? 1 : -1, sy = b < d ? 1 : -1; let e = dx + dy;
    for (;;) { s.dot(a, b, col, true); if (a === c && b === d) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; a += sx; } if (e2 <= dx) { e += dx; b += sy; } }
    return s;
  }
  /** A polyline of bare art pixels. */
  const bares = (s, P, col) => { for (let i = 1; i < P.length; i++) bare(s, P[i - 1][0], P[i - 1][1], P[i][0], P[i][1], col); return s; };
  /** Points along a circle's arc (units). */
  const arcPts = (cx, cy, r, a0, a1, n) => { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; };
  /** A chain of round strokes through the points (a thick line with an outline). */
  const chain = (s, P, r, m, opt) => { for (let i = 1; i < P.length; i++) s.seg(P[i - 1][0], P[i - 1][1], P[i][0], P[i][1], r, m, opt); return s; };
  /** A star of n points round (cx, cy): R out, r in, turned rot. */
  const starPts = (cx, cy, R, r, n, rot) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU - Math.PI / 2, q = i % 2 ? r : R; p.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q]); } return p; };
  /** A heart (units): its middle (cx, cy), f units a step of the curve (about 2.3 f across and tall). */
  const heartAt = (cx, cy, f) => (x, y) => { const X = (x - cx) / f, Y = -(y - cy) / f + 0.12; return (X * X + Y * Y - 1) ** 3 - X * X * Y * Y * Y <= 0; };
  /** A sword lying from (x0, y0) (the pommel) to (x1, y1) (the point): grip, guard and blade (bm: the blade's material, steel unless given). */
  function swordAt(s, x0, y0, x1, y1, sm, bm) {
    const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, at = (d) => [x0 + ux * d, y0 + uy * d], g = at(L * 0.3), h = at(L * 0.12), B = bm || 'blade';
    s.seg(at(L * 0.33)[0], at(L * 0.33)[1], at(L - 1)[0], at(L - 1)[1], sm ? 0.75 : 0.95, B);
    s.poly([[at(L - 1.6)[0] - uy * 0.95, at(L - 1.6)[1] + ux * 0.95], [x1, y1], [at(L - 1.6)[0] + uy * 0.95, at(L - 1.6)[1] - ux * 0.95]], B);
    s.seg(h[0], h[1], g[0], g[1], 0.7, 'hilt');
    s.seg(g[0] - uy * 2.2, g[1] + ux * 2.2, g[0] + uy * 2.2, g[1] - ux * 2.2, 0.7, 'guard');
    s.ell(x0 + ux * 0.6, y0 + uy * 0.6, 0.95, 0.95, 'brass');
    if (!sm) s.crease(B, at(L * 0.4)[0] - uy * 0.25, at(L * 0.4)[1] + ux * 0.25, at(L - 2.5)[0] - uy * 0.25, at(L - 2.5)[1] + ux * 0.25, 0, 0.4);   // the edge catching the light
    return s;
  }
  /** A crescent bulging toward the angle a: the circle (cx, cy, r) with the same circle moved back by w cut out of it. */
  const crescent = (cx, cy, r, w, a) => (x, y) => ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) && ((x - cx + Math.cos(a) * w) ** 2 + (y - cy + Math.sin(a) * w) ** 2 > r * r);
  const ICONP = {
    /** 斬 the Swordsman's cut: his sword, point up and to the right, a crescent swept behind it */
    slash(s, sm) {
      s.fill(crescent(9.5, 7.5, 5.8, 2.2, -Math.PI / 4), 'q.cream');
      s.tint('q.cream', (x, y) => (x - 9.5 + 1.6) ** 2 + (y - 7.5 - 1.6) ** 2 < 4.7 ** 2, BLUEL);
      return swordAt(s, 2.4, 13.6, 13.4, 2.6, sm);
    },
    /** 劍氣 Sword Wave: a crescent flying up and to the right, two speed lines behind it */
    wave(s, sm) {
      bare(s, 1.6, 8.6, 4.4, 5.8, K); bare(s, 5.4, 14.4, 8.2, 11.6, K); if (!sm) bare(s, 2.2, 12.4, 3.6, 11, K);
      s.fill(crescent(7.4, 8.6, 6.3, 2.6, -Math.PI / 4), 'slash');
      return s.tint('slash', (x, y) => (x - 7.4 + 2) ** 2 + (y - 8.6 - 2) ** 2 < 6 ** 2, BLUEL);
    },
    /** 地裂 Ground Slam: the ground split by a crack, stones jumping out of it */
    slam(s, sm) {
      s.ell(8, 12, 6.8, 2.7, 'i.dirt');
      bares(s, [[1.8, 12.2], [4, 11.2], [6, 13], [8.2, 11.4], [10.2, 13], [12.4, 11.4], [14.2, 12.2]], K);
      s.ell(4, 6.6, 1.7, 1.4, 'rock').ell(8.6, 3.4, 2, 1.7, 'rock').ell(12.4, 6.4, 1.5, 1.3, 'rock');
      if (!sm) { bare(s, 4.4, 9, 4.2, 8.4, K); bare(s, 8.6, 6.4, 8.6, 5.6, K); bare(s, 12, 8.8, 12.2, 8.2, K); }   // where they jumped from
      return s;
    },
    /** 戰鼓 War Drum: a drum on its legs, his blue pennant behind it, its beat going out to the right */
    cry(s, sm) {
      s.seg(3.2, 13.6, 2.8, 1.8, 0.45, 'hilt').poly([[3, 1.6], [8, 2.4], [6, 3.8], [8, 5.2], [3, 5]], 'q.blue');
      for (const lx of [5.4, 8, 10.6]) s.seg(lx, 12, lx + (lx - 8) * 0.15, 14.2, 0.5, 'hilt');
      s.poly([[4.2, 6.6], [11.8, 6.6], [12.6, 9.4], [11.6, 12.8], [4.4, 12.8], [3.4, 9.4]], 'wood');
      s.tint('wood', (x, y) => Math.abs(y - 8.2) < 0.4 || Math.abs(y - 11.6) < 0.4, OCH);
      s.ell(8, 6.6, 4, 1.4, 'q.cream');
      for (const r of sm ? [6.4] : [6.2, 7.4]) bares(s, arcPts(8, 9, r, -0.75, 0.75, 8).filter((p) => p[0] > 12.6), K);
      return s;
    },
    /** 旋風斬 Whirlwind: one sweep turning in on itself, blue, round a cream middle */
    'slot.whirl'(s, sm) {
      const p = []; for (let i = 0; i <= 30; i++) { const k = i / 30, a = -Math.PI / 2 + k * TAU * 1.45, r = 1.6 + 5 * k; p.push([8 + Math.cos(a) * r, 8 + Math.sin(a) * r]); }
      chain(s, p, sm ? 0.6 : 0.75, 'i.sky');
      return s.ell(8, 8, 1.3, 1.3, 'q.cream');
    },
    /** 魚湯 fish stew: a bowl, a tail sticking out, steam */
    stew(s, sm) {
      s.seg(5, 5.4, 4.2, 3.6, 0.45, 'q.cream').seg(4.2, 3.6, 5, 1.6, 0.45, 'q.cream');
      if (!sm) s.seg(8, 5, 7.4, 3.4, 0.45, 'q2.cream').seg(7.4, 3.4, 8, 1.8, 0.45, 'q2.cream');
      s.poly([[10, 7], [10.8, 4.4], [9.6, 2.4], [11.6, 3.4], [13.4, 2.2], [12.6, 4.4], [11.8, 7.2]], 'q.gray');
      s.fill((x, y) => y >= 7.2 && ((x - 8) / 6.6) ** 2 + ((y - 7.2) / 5.4) ** 2 <= 1, 'q2.cream').ell(8, 7.2, 6.6, 1.8, 'q2.cream').ell(8, 7.3, 5.4, 1.1, 'q.ochre');
      s.tint('q2.cream', (x, y) => y > 9 && Math.abs(y - (10.6 + ((x - 8) / 6.6) ** 2 * -0.8)) < 0.45, MAT['q.blue'][2]);
      return s.ell(8, 13.2, 2.4, 0.8, 'q.cream');
    },
    /** 順風 tailwind: gusts curling at their ends */
    tailwind(s, sm) {
      const gust = (y, x0, x1, up, r) => { chain(s, [[x0, y], [x1, y]], 0.55, 'i.sky'); chain(s, arcPts(x1, y + (up ? -r : r), r, up ? Math.PI / 2 : -Math.PI / 2, up ? -Math.PI * 0.9 : Math.PI * 0.9, 8), 0.55, 'i.sky'); };
      gust(5.2, 1.6, 9, true, 1.6); gust(8.6, 3.6, 11.6, false, 1.6); if (!sm) gust(11.8, 1.6, 6.8, false, 1.2); else chain(s, [[1.6, 12.2], [7, 12.2]], 0.55, 'i.sky');
      return s;
    },
    /** 勇氣 courage: an arm flexing, a striped sleeve */
    courage(s, sm) {
      if (!sm) for (const [a, b, c, d] of [[3.4, 5.4, 2.6, 3.8], [5.6, 4.6, 5.6, 3], [7.8, 5.4, 8.6, 3.8]]) bare(s, a, b, c, d, K);
      s.seg(2.6, 11.6, 8.6, 11.4, 1.7, 'skin.tan').ell(6.2, 9.8, 2.8, 2.1, 'skin.tan');
      s.seg(9, 11.2, 11, 5.8, 1.5, 'skin2.tan').ell(11.6, 4.6, 2, 1.8, 'skin2.tan');
      s.rect(1, 9, 2.6, 5, 'q.cream');
      return s.tint('q.cream', (x, y) => Math.abs(y - 10.4) < 0.45 || Math.abs(y - 12.6) < 0.45, MAT['q.blue'][2]);
    },
    /** 磁石 lodestone: a horseshoe magnet pulling two glimmers */
    lodestone(s, sm) {
      const inU = (x, y) => { const d = Math.hypot(x - 8, y - 9); return (y >= 9 && d <= 5.6 && d >= 2.6) || (y < 9 && y >= 4.6 && ((x >= 2.4 && x <= 5.4) || (x >= 10.6 && x <= 13.6))); };
      s.fill(inU, 'i.iron');
      s.rect(2.4, 4.6, 3, 1.8, 'q.per').rect(10.6, 4.6, 3, 1.8, 'q.cream');
      for (const [x, y] of sm ? [[5.2, 2], [11, 2]] : [[5, 2.2], [11.2, 1.8]]) s.at(x, y, ['.o.', 'owo', '.o.'], { o: OCH, w: W }, true);
      return s;
    },
    /** 祝餘 heal: a bunch of leaves, three small blue flowers */
    heal(s, sm) {
      for (let k = 0; k < 5; k++) { const x0 = 6.6 + k * 0.7, x1 = 3 + k * 2.5, top = 5.4 + (k % 2) * 1.6; s.poly([[x0 - 0.5, 14.4], [x0 + 0.5, 14.4], [x1 + 0.6, top + 1.6], [x1, top], [x1 - 0.6, top + 1.6]], k % 2 ? 'leaf2' : 'leaf'); }
      for (const [x, y] of [[4, 4.6], [8.2, 3], [12, 4.8]]) { s.ell(x, y, 1.6, 1.5, 'q.blue'); s.at(x, y - 0.4, ['o'], { o: OCH }); }
      return s;
    },
    /** 迷穀花 vacuum: the 迷穀's flower, four petals, light between them, a leaf and its stem */
    vacuum(s, sm) {
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; bare(s, 8 + Math.cos(a) * 4.6, 6.4 + Math.sin(a) * 4.6, 8 + Math.cos(a) * 6.6, 6.4 + Math.sin(a) * 6.6, OCH); }
      s.seg(8, 9, 7, 14.6, 0.45, 'hilt').poly([[8.2, 10.6], [12.6, 12], [13.6, 14.4], [10.4, 13.8]], 'leaf');
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; s.ell(8 + Math.cos(a) * 2.1, 6.4 + Math.sin(a) * 2.1, 1.9, 1.9, i % 2 ? 'q2.cream' : 'q.cream'); }
      return s.ell(8, 6.4, 1.1, 1.1, 'q.ochre');
    },
    /** 一陣大水 the flood: a wave rearing up and curling over */
    bomb(s, sm) {
      const P = (q) => q.map(([x, y]) => [8 + x * 0.15, 8 + y * 0.15]);
      s.poly(P([[-44, 36], [-40, 6], [-26, -22], [-4, -38], [20, -38], [36, -26], [38, -10], [26, -6], [18, -16], [6, -14], [-2, 2], [4, 20], [24, 30], [44, 36]]), 'i.water');
      bares(s, P([[-30, 12], [-20, -12], [-2, -28], [20, -28]]), W);
      if (!sm) { s.at(4.2, 12, ['.kk.', 'k..k'], EK); s.at(10.6, 13, ['.kk.', 'k..k'], EK); }
      return s;
    },
    /** 金玉 legend: a gold ingot and a jade disc */
    legend(s, sm) {
      s.fill((x, y) => { const d = Math.hypot(x - 10.2, y - 6); return d <= 4.6 && d > (sm ? 1.3 : 1.5); }, 'q.green');
      if (!sm) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.at(10.2 + Math.cos(a) * 3, 6 + Math.sin(a) * 3, ['d'], { d: MAT['q.green'][2] }); }
      s.poly([[1, 10.6], [2.6, 9.6], [4.8, 10.6], [7, 9.6], [8.6, 10.6], [7.4, 14.2], [2.4, 14.2]], 'q.ochre').ell(4.8, 10.2, 1.7, 0.9, 'q2.ochre');
      return bare(s, 2.6, 12.2, 3.8, 11.6, W);
    },
    /** 力 power, damage on a card: a hit bursting */
    'slot.power'(s, sm) { return s.poly(starPts(8, 8, 6.6, 3.6, 9, 0.12), 'q.per').poly(starPts(8, 8, 3.6, 1.9, 7, 0.45), 'q.ochre'); },
    /** 大 size: a ring, arrows pushing out both ways */
    'slot.area'(s, sm) {
      s.fill((x, y) => { const d = Math.hypot(x - 8, y - 8); return d <= 3.3 && d >= 1.6; }, 'q.cream');
      for (const d of [1, -1]) s.poly([[8 + d * 6.6, 8], [8 + d * 4.4, 5.6], [8 + d * 4.4, 7.1], [8 + d * 3.6, 7.1], [8 + d * 3.6, 8.9], [8 + d * 4.4, 8.9], [8 + d * 4.4, 10.4]], 'q.ochre');
      return s;
    },
    /** 時 time: a pocket watch */
    'stat.cd'(s, sm) {
      s.ell(8, 3, 1.3, 1.1, 'q.ochre').rect(7.2, 3.4, 1.6, 1.6, 'q2.ochre');
      s.ell(8, 9.2, 5.6, 5.6, 'q.ochre').ell(8, 9.2, 4.1, 4.1, 'q.cream');
      const c = s.cx(8), r = s.cy(9.2);
      if (sm) { bare(s, 8, 9.2, 8, 6.6, K); bare(s, 8, 9.2, 9.8, 8.2, K); }
      else { bare(s, 8, 9.2, 8, 6, K); bare(s, 8, 9.2, 10.2, 8, K); for (const [dx, dy] of [[0, -5], [5, 0], [0, 5], [-5, 0]]) s.dot(c + dx, r + dy, K); }
      return s;
    },
    /** ♥ health: a persimmon heart, a glint at its top left */
    'hud.heart'(s, sm) { s.fill(heartAt(8, 8.3, 5.6), 'q.per'); return s.at(4.8, 4.6, sm ? ['w'] : ['.w', 'w.'], EK); },
    /** 穿 through: an arrow passing clean through a beast of the sea */
    'stat.pierce'(s, sm) {
      s.seg(1.8, 12.4, 13, 4.6, 0.5, 'wood');
      s.ell(7.4, 8.8, 3.8, 3.4, 'i.print');
      for (const ex of [6, 8.8]) s.at(ex, 7.4, sm ? ['w'] : ['w', 'k'], EK);
      s.poly([[14.8, 3.4], [11.4, 3.8], [13, 6.4]], 'blade').poly([[1.2, 12.8], [1, 10.8], [2.6, 11.6], [3, 13.6]], 'q.cream');
      return s;
    },
    /** ⏸ pause: a round button with two bars */
    'hud.pause'(s, sm) { return s.ell(8, 8, 6.6, 6.6, 'q.cream').rect(5.4, 4.8, 1.8, 6.4, 'q.key', { line: false }).rect(8.8, 4.8, 1.8, 6.4, 'q.key', { line: false }); },
    /** ⏱ time left: a sun with eight short rays */
    'hud.sun'(s, sm) {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; bare(s, 8 + Math.cos(a) * 5, 8 + Math.sin(a) * 5, 8 + Math.cos(a) * 6.8, 8 + Math.sin(a) * 6.8, K); }
      return s.ell(8, 8, 3.6, 3.6, 'q.ochre');
    },
    /** 💀 beaten: a paw print */
    'hud.paw'(s, sm) {
      s.ell(8, 10.4, 3.6, 3, 'q.hair');
      for (const [dx, dy] of [[-4.6, -2.4], [-1.8, -5.2], [1.8, -5.2], [4.6, -2.4]]) s.ell(8 + dx, 8.6 + dy, 1.3, 1.6, 'q.hair');
      return s;
    },
    /** the small book of a run, the ink drops fly into */
    'hud.book'(s, sm) {
      s.poly([[1.4, 5.6], [14.6, 5.6], [14.6, 12.6], [8, 13.6], [1.4, 12.6]], 'q.blue');
      s.poly([[8, 4.4], [4.4, 3.6], [1.6, 4.4], [1.6, 11.6], [4.4, 10.8], [8, 11.8]], 'q.cream').poly([[8, 4.4], [11.6, 3.6], [14.4, 4.4], [14.4, 11.6], [11.6, 10.8], [8, 11.8]], 'q2.cream');
      if (!sm) for (const y of [6.4, 8.4]) { bare(s, 2.8, y, 6.6, y + 0.4, GRAYD); bare(s, 9.4, y + 0.4, 13.2, y, GRAYD); }
      return s;
    },
    /** 🎲 draw again: a die */
    'hud.die'(s, sm) {
      s.poly([[1.6, 5], [8, 2.2], [14.4, 5], [8, 7.8]], 'q.cream').poly([[1.6, 5], [8, 7.8], [8, 14.4], [1.6, 11.6]], 'q2.cream').poly([[8, 7.8], [14.4, 5], [14.4, 11.6], [8, 14.4]], 'q.gray');
      s.at(8, 4.4, ['k'], EK); for (const [x, y] of [[3.4, 8.4], [6, 11.4]]) s.at(x, y, ['k'], EK); for (const [x, y] of [[10, 8.6], [12.6, 10], [10.2, 12]]) s.at(x, y, ['k'], EK);
      return s;
    },
    /** 🚫 leave it out: a card crossed out */
    'hud.nope'(s, sm) { s.rect(3.4, 1.6, 9.2, 12.8, 'q.cream'); bare(s, 2.4, 3, 13.6, 13, K); bare(s, 13.6, 3, 2.4, 13, K); if (!sm) { bare(s, 2.8, 3, 13.8, 13, K); bare(s, 13.2, 3, 2.2, 13, K); } return s; },
    /** 📌 keep it first: a bamboo pin stuck in a card */
    'hud.pin'(s, sm) { s.rect(2.4, 3.4, 9.2, 11.2, 'q.cream'); s.seg(6.6, 10, 12.6, 3, 0.55, 'hilt'); return s.ell(12.8, 2.8, 1.4, 1.4, 'q.ochre'); },
    /** an ink drop (the level-up's title): a drop with a glint */
    light(s, sm) {
      s.ell(8, 10, 4.4, 4.4, 'ink').poly([[8, 1.4], [4.2, 8.4], [11.8, 8.4]], 'ink');
      return s.at(6.4, 8.4, sm ? ['w'] : ['w.', 'ww'], EK);
    },
    /** the chest an elite leaves (the chest's title) */
    crate(s, sm) {
      s.rect(1.6, 6.8, 12.8, 7.4, 'wood').rect(1.6, 3, 12.8, 3.8, 'wood2');
      if (!sm) s.tint('wood', (x, y, px, py) => py % 3 === 0, 2).tint('wood2', (x, y, px, py) => py % 3 === 1, 2);
      s.rect(3.6, 3, 1.6, 11.2, 'brass', { line: false }).rect(10.8, 3, 1.6, 11.2, 'brass', { line: false });
      s.rect(6.8, 6, 2.4, 3, 'brass2').at(8, 7, ['k'], EK);
      return s.at(12.4, 3.6, ['w.', '.w'], EK, true);
    },
    /** the sack an elite or the boss leaves: a cloth sack tied at its neck */
    sack(s, sm) {
      s.poly([[6.6, 5.6], [5, 3], [6.4, 3.4], [7.4, 2], [8.4, 3.2], [9.6, 2], [10.4, 3.4], [11.4, 3], [9.6, 5.6]], 'q2.ochre');
      s.fill((x, y) => y >= 5 && ((x - 8) / 6.2) ** 2 + ((y - 10.4) / 4.6) ** 2 <= 1 && (y > 7 || Math.abs(x - 8) < 1.8 + (y - 5) * 1.6), 'q.ochre');
      s.rect(6.2, 5.2, 3.6, 1, 'q.brown', { line: false });
      if (!sm) s.crease('q.ochre', 5, 9, 4.4, 12.4, 2, 0.4).crease('q.ochre', 11, 9, 11.6, 12.4, 2, 0.4);
      return s;
    },
  };
  // ---------------------------------------------------------------- small pictures, P4's second part: the page's others
  // The menus and the bag (the 包袱 button, ⚙️ and its rows, 存檔's slips, 🔒, the bag's empty slots), the pieces of
  // gear, the jobs and their first attacks, the book (each beast's charm, the four rarity frames, the page's seal).
  // A charm sits in its frame unscaled (style.css .art-pixel): drawn in the frame's middle, a ring at its top.
  // <palette-checked>
  own('i.ghost', [C('gray', 'blue', 0.3), C('gray', 'blue', 0.55), C('blue', 'key', 0.25), C('blue', 'key', 0.45)]);   // an empty slot's outline
  own('i.fur', [C('cream'), C('cream', 'gray', 0.3), C('gray'), C('gray', 'key', 0.4)]);   // white fur, a horn
  const HAIRD = C('hair');
  // </palette-checked>
  /** A charm's ring at its top, where it hangs from. */
  const pend = (s, sm) => s.at(8, sm ? 1.6 : 1.2, sm ? ['.o.', 'o.o'] : ['.oo.', 'o..o', 'o..o'], { o: MAT.brass[3] }, true);
  /** A round-cornered box (x0, y0)..(x1, y1), corners r. */
  const rbox = (x0, y0, x1, y1, r) => (x, y) => { const cx = Math.max(x0 + r, Math.min(x1 - r, x)), cy = Math.max(y0 + r, Math.min(y1 - r, y)); return Math.hypot(x - cx, y - cy) <= r; };
  /** An octagon round the middle, h units out, its corners cut at k. */
  const oct = (h, k) => (x, y) => { const dx = Math.abs(x - 8), dy = Math.abs(y - 8); return dx <= h && dy <= h && dx + dy <= h * k; };
  /** 竹簡 bamboo slips tied with two cords, n of them from x0 (存檔, 匯出, 匯入). */
  function slips(s, x0, n) {
    for (let i = 0; i < n; i++) s.rect(x0 + i * 2.2, 2.4, 2, 11.4, i % 2 ? 'q2.ochre' : 'q.ochre');
    for (const y of [5, 11]) bare(s, x0 - 0.3, y, x0 + n * 2.2 - 0.3, y, MAT['q.brown'][3]);
    return s;
  }
  /** The gong on its stand (the sound's row). */
  function gong(s) {
    s.seg(2.6, 3.2, 2.6, 14.6, 0.65, 'wood').seg(13.4, 3.2, 13.4, 14.6, 0.65, 'wood').seg(1.4, 2.8, 14.6, 2.8, 0.75, 'wood2');
    bare(s, 8, 3.6, 8, 4.4, K);
    return s.ell(8, 9.4, 4.6, 4.6, 'q.ochre').ell(8, 9.4, 2.1, 2.1, 'q2.ochre');
  }
  /** A padlock, its shackle shut or lifted open. */
  function padlock(s, sm, open) {
    const cy = open ? 4.4 : 6.2;
    s.fill((x, y) => { const r = Math.hypot(x - 8, y - cy); return (y <= cy && r <= 4.3 && r >= 2.5) || (y > cy && y < 8.4 && ((x >= 3.7 && x <= 5.5) || (!open && x >= 10.5 && x <= 12.3))); }, 'i.iron');
    s.rect(2.4, 7.8, 11.2, 7, 'q.ochre');
    return s.at(8, 9.6, sm ? ['k', 'k'] : ['.k.', 'kkk', '.k.', '.k.'], EK);
  }
  /** A job's badge: an ochre ring round cream, its tool drawn in it by draw. */
  const badge = (s, draw) => { s.ell(8, 8, 7, 7, 'q.ochre').ell(8, 8, 5.5, 5.5, 'i.sky'); draw(); return s; };
  /** A bow from its lower to its upper tip, bent toward the upper left, its string straight (m: its wood). */
  function bowAt(s, sm, m, x0, y0, x1, y1) {
    const cx = x1, cy = y0, r = Math.hypot(x1 - x0, 0);
    chain(s, arcPts(cx, cy, r, -Math.PI, -Math.PI / 2, 12), sm ? 0.75 : 0.9, m);
    const g = [cx - r * Math.SQRT1_2, cy - r * Math.SQRT1_2];
    s.ell(g[0], g[1], 1.1, 1.1, 'q.brown');   // the grip's wrap
    return bare(s, x0, y0 - 0.2, x1 + 0.2, y1, MAT['q.cream'][2]);
  }
  /** A staff from the lower left; top: 'ring' (a brass ring) or 'lamp' (a crook and a lantern hanging off it). */
  function staffAt(s, sm, m, top) {
    s.seg(3, 14.2, 11.2, 4.8, sm ? 0.7 : 0.85, m);
    if (top === 'ring') s.fill((x, y) => { const r = Math.hypot(x - 12.3, y - 3.5); return r <= 2.4 && r >= 1.1; }, 'brass');
    else { s.seg(11.2, 4.8, 13.6, 3.6, 0.6, m); bare(s, 13.6, 3.8, 13.6, 5.2, K); s.rect(12.2, 5.4, 2.8, 3.4, 'q.ochre'); s.at(13.6, 6.4, ['w'], EK); }
    return s;
  }
  /** A lantern hanging from its loop, light in it (the lamplighter's). */
  const lantern = (s, x, y, sm) => { bare(s, x, y - 3.4, x, y - 2.4, K); s.rect(x - 2.2, y - 2.2, 4.4, 1.2, 'q.brown').rect(x - 2, y - 1, 4, 4.8, 'q.ochre').rect(x - 2.2, y + 3.8, 4.4, 1.2, 'q.brown'); return s.at(x, y + 0.6, sm ? ['w'] : ['w', 'o'], { w: W, o: PERL }); };
  /** A five-point star with a glint (the stargazer's). */
  const star5 = (s, x, y, R, sm) => { s.poly(starPts(x, y, R, R * 0.45, 5, 0), 'q.ochre'); return s.at(x - R * 0.25, y - R * 0.2, sm ? ['w'] : ['w.', '.w'], EK); };
  /** An open fan, its ribs from the rivet (the dancer's). */
  function fanAt(s, sm, x, y, R) {
    s.fill((px, py) => { const dx = px - x, dy = py - y, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx); return r <= R && r >= R * 0.3 && a <= -0.35 && a >= -Math.PI + 0.35; }, 'q.pink');
    if (!sm) for (let i = 1; i < 6; i++) { const a = -Math.PI + 0.35 + ((Math.PI - 0.7) * i) / 6; bare(s, x + Math.cos(a) * R * 0.32, y + Math.sin(a) * R * 0.32, x + Math.cos(a) * R * 0.95, y + Math.sin(a) * R * 0.95, MAT['q.pink'][3]); }
    return s.seg(x, y, x, y + 3, 0.6, 'hilt').ell(x, y, 0.9, 0.9, 'brass');
  }
  Object.assign(ICONP, {
    /** 包袱 the bag: a blue cloth bundle knotted at the top, a print of dots */
    'hud.bundle'(s, sm) {
      s.poly([[6.4, 6.6], [3, 2.4], [6.8, 3.6], [8, 5.4]], 'q2.blue').poly([[9.6, 6.6], [13, 2.4], [9.2, 3.6], [8, 5.4]], 'q2.blue');
      s.ell(8, 10.2, 6.6, 4.6, 'q.blue').ell(8, 6.2, 1.7, 1.4, 'q2.blue');
      if (!sm) for (const [x, y] of [[5, 10], [9.4, 12.2], [11, 8.8], [6.8, 13]]) s.at(x, y, ['l'], { l: MAT['q.blue'][0] });
      return s;
    },
    /** 種子 a seed */
    'hud.seed'(s, sm) { s.poly([[8, 1.6], [13.4, 8], [8, 14.4], [2.6, 8]], 'q.ochre'); return s.crease('q.ochre', 7.6, 3.4, 4.6, 7.4, 0, 0.45); },
    /** ⚙️ settings: an iron cog */
    'hud.gear'(s, sm) { return s.fill((x, y) => { const dx = x - 8, dy = y - 8, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), tooth = ((((a / TAU) * 8 + 0.25) % 1) + 1) % 1 < 0.5; return r <= (tooth ? 6.8 : 5.3) && r >= (sm ? 1.6 : 2.1); }, 'i.iron'); },
    /** the map: a sheet folded in three, a mountain, the sea, a way of dots */
    'hud.map'(s, sm) {
      s.poly([[1.4, 3.4], [5.8, 2], [10.2, 3.4], [14.6, 2], [14.6, 12.6], [10.2, 14], [5.8, 12.6], [1.4, 14]], 'q.cream');
      s.tint('q.cream', (x) => x > 5.8 && x < 10.2, MAT['q.cream'][2]);   // the middle third, folded away from the light
      s.ell(4, 6.2, 1.8, 1.5, 'q.blue').poly([[7, 11.2], [10, 5.2], [13, 11.2]], 'q.green');
      if (!sm) for (const [x, y] of [[3.6, 9.4], [4.6, 10.8], [6, 11.8]]) s.at(x, y, ['k'], EK);
      return s;
    },
    /** 回城 home: a thatched house, its door */
    'hud.home'(s, sm) {
      s.rect(3, 7.4, 10, 6.8, 'q.cream').rect(6.8, 9.8, 2.6, 4.4, 'q.key', { line: false });
      if (!sm) s.rect(10.4, 9.2, 1.6, 1.6, 'q.blue', { line: false });
      s.poly([[1, 8.2], [8, 2], [15, 8.2]], 'q.ochre');
      if (!sm) s.tint('q.ochre', (x, y, px) => px % 2 === 0 && y > 5, 2);   // the thatch
      return s;
    },
    /** 鑼 the sound: the gong on its stand */
    'hud.gong'(s, sm) { return gong(s); },
    /** 靜音 quiet: the gong struck through */
    'hud.mute'(s, sm) { gong(s); for (const d of sm ? [0] : [0, 0.6]) bare(s, 1.6 + d, 14.4, 14.4 + d, 1.6, K); return s; },
    /** 語言 language: two speech bubbles, dots in one and strokes in the other */
    'hud.lang'(s, sm) {
      s.poly([[1.4, 2], [10, 2], [10, 8.6], [5, 8.6], [3, 10.8], [3.2, 8.6], [1.4, 8.6]], 'q.cream');
      s.poly([[6, 6.4], [14.6, 6.4], [14.6, 13], [12.8, 13], [13, 15], [11, 13], [6, 13]], 'q.blue');
      for (const x of [3.6, 5.6, 7.6]) s.at(x, 4.6, ['k'], EK);
      bare(s, 8, 9.2, 12.8, 9.2, K); if (!sm) bare(s, 8, 11, 11.4, 11, K);
      return s;
    },
    /** 存檔 save: bamboo slips tied up */
    'hud.save'(s, sm) { return slips(s, 2.6, 5); },
    /** 匯出 out: slips, an arrow going down out of them */
    'hud.export'(s, sm) { slips(s, 1.2, 4); return s.poly([[11.6, 2.4], [13.2, 2.4], [13.2, 9.4], [15, 9.4], [12.4, 13.8], [9.8, 9.4], [11.6, 9.4]], 'q.blue'); },
    /** 匯入 in: slips, an arrow going up into them */
    'hud.import'(s, sm) { slips(s, 1.2, 4); return s.poly([[11.6, 13.8], [13.2, 13.8], [13.2, 6.8], [15, 6.8], [12.4, 2.4], [9.8, 6.8], [11.6, 6.8]], 'q.blue'); },
    /** 複製 copy: two sheets, one over the other */
    'hud.copy'(s, sm) {
      s.rect(1.6, 1.6, 8.6, 10.4, 'q.cream').rect(5.8, 4.6, 8.6, 10.4, 'q2.cream');
      for (const y of sm ? [8, 10.6] : [7.8, 9.8, 11.8]) bare(s, 7.6, y, 12.6, y, GRAYD);
      return s;
    },
    'hud.lock'(s, sm) { return padlock(s, sm, false); },
    'hud.unlock'(s, sm) { return padlock(s, sm, true); },
    /** 刪除 delete: a woven bamboo basket for what is thrown away */
    'hud.delete'(s, sm) {
      s.poly([[2.6, 5.2], [13.4, 5.2], [12, 14.6], [4, 14.6]], 'q.ochre');
      s.tint('q.ochre', (x, y, px, py) => (sm ? px % 3 === 0 : px % 3 === 0 || py % 3 === 0), 2);   // the weave
      return s.rect(1.6, 2.8, 12.8, 2.2, 'q2.ochre');   // its rim
    },
    /** 戰績 the record: counting rods, three standing and two lying */
    'hud.rods'(s, sm) {
      for (const x of [2.2, 4.8, 7.4]) s.rect(x, 2, 1.6, 12, 'wood');
      for (const y of [5.6, 9.2]) s.rect(9.6, y, 5.2, 1.6, 'wood2');
      return s;
    },
    /** 點 tap: a finger pointing up */
    'hud.tap'(s, sm) {
      s.seg(7.4, 2.4, 7.4, 9, 1.5, 'skin.tan');
      s.poly([[4.4, 8], [12.6, 8], [12.4, 12.4], [10.6, 14.6], [6, 14.6], [4.4, 12]], 'skin2.tan');
      if (!sm) for (const x of [9.4, 11]) bare(s, x, 9.6, x, 10.6, MAT['skin.tan'][3]);
      return s;
    },
    /** 快捷鍵 keys: a keyboard, two rows of keys and the space bar */
    'hud.keys'(s, sm) {
      s.rect(1, 4.4, 14, 8, 'q.cream');
      const k2 = MAT['q.gray'][2];
      for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) s.at(3.2 + c * 2.4, 6 + r * 2.4, sm ? ['g'] : ['gg'], { g: k2 });
      return bare(s, 4.6, 10.8, 11.4, 10.8, k2);
    },
    /** 小盾 a charm's small shield: blue, a cream band down its middle */
    'hud.shield'(s, sm) {
      const sh = (x, y) => y >= 2 && x >= 2.6 && x <= 13.4 && (y <= 8 || ((x - 8) / 5.4) ** 2 + ((y - 8) / 6.8) ** 2 <= 1);
      return s.fill(sh, 'q.blue').fill((x, y) => sh(x, y) && Math.abs(x - 8) < 1.6, 'q.cream', { line: false });
    },
    /** 快 speed (a skill's slot): the watch, speed lines behind it */
    'slot.speed'(s, sm) {
      for (const y of sm ? [7, 10] : [6.4, 8.6, 10.8]) bare(s, 1.4, y, 3.8, y, K);
      s.ell(10, 2.8, 1.2, 1, 'q.ochre').rect(9.3, 3.2, 1.4, 1.4, 'q2.ochre');
      s.ell(10, 9.2, 5, 5, 'q.ochre').ell(10, 9.2, 3.6, 3.6, 'q.cream');
      bare(s, 10, 9.2, 10, 6.6, K); return bare(s, 10, 9.2, 11.8, 8.2, K);
    },
    /** 血 more health (a skill's slot): the heart, a cream rise in it */
    'slot.hp'(s, sm) { s.fill(heartAt(8, 8.6, 5.6), 'q.per'); return s.poly([[8, 5.4], [10.8, 10.6], [5.2, 10.6]], 'q.cream'); },
    /** 步 moving (a skill's slot, and a charm's speed): a boot, speed lines behind it */
    'slot.move'(s, sm) {
      for (const y of sm ? [5, 8] : [4.6, 7, 9.4]) bare(s, 1.2, y, 4.2, y, K);
      s.poly([[6.4, 1.8], [11.6, 1.8], [11.4, 9.6], [14.6, 11.4], [14.6, 14.2], [6, 14.2]], 'q.brown');
      s.rect(6, 12.8, 8.6, 1.4, 'q2.brown');
      return s.crease('q.brown', 6.6, 3.6, 11.4, 3.6, 2, 0.45);
    },
    /** the bag's empty slots: a hat, a coat, a sword (the Archer's: a bow) as outlines */
    'part.head'(s, sm) { return s.fill(rbox(4, 4.4, 12, 11.6, 2.6), 'i.ghost').ell(8, 11.4, 7, 2.1, 'i.ghost'); },
    'part.body'(s, sm) { return s.poly([[5.4, 2.4], [10.6, 2.4], [14.6, 5.6], [12.8, 8.6], [11.4, 7.6], [11.4, 14.2], [4.6, 14.2], [4.6, 7.6], [3.2, 8.6], [1.4, 5.6]], 'i.ghost'); },
    'part.hand'(s, sm) { s.seg(5, 11, 13.2, 2.8, 1.2, 'i.ghost').seg(2.6, 9.6, 6.4, 13.4, 0.9, 'i.ghost'); return s.seg(2.6, 13.4, 4.8, 11.2, 0.9, 'i.ghost'); },
    'part.bow'(s, sm) { chain(s, arcPts(13.6, 13.6, 11.2, -Math.PI, -Math.PI / 2, 12), 1.1, 'i.ghost'); return s.seg(2.4, 13.6, 13.6, 2.4, 0.45, 'i.ghost'); },
    /** 桂木劍 and 棪木劍: the two mountains' wooden swords */
    'piece.cassia'(s, sm) { return swordAt(s, 2.4, 13.6, 13.4, 2.6, sm, 'cassia'); },
    'piece.apple'(s, sm) { return swordAt(s, 2.4, 13.6, 13.4, 2.6, sm, 'apple'); },
    /** 祝餘草蓑 the grass cloak: tied at the neck, its hem a fringe of grass */
    'piece.grasscloak'(s, sm) {
      s.poly([[5.6, 2], [10.4, 2], [12.4, 5], [14.2, 14], [1.8, 14], [3.6, 5]], 'cape');
      s.fill((x, y) => y > 12.8 && Math.floor(x * (sm ? 1 : 1.5)) % 2 === 0, null).crease('cape', 8, 3, 8, 14, 3, 0.4);
      if (!sm) s.tint('cape', (x, y, px, py) => (px * 2 + py) % 5 === 0 && y > 4, 2);
      return s.rect(6, 1.4, 4, 1.6, 'q.ochre');
    },
    /** 迷穀皮衣 the barkcloth coat: a collar, toggles down its front */
    'piece.barkcloth'(s, sm) {
      s.poly([[5.4, 2], [10.6, 2], [14.4, 5], [12.6, 8], [11.6, 7.2], [11.6, 14.2], [4.4, 14.2], [4.4, 7.2], [3.4, 8], [1.6, 5]], 'vest');
      s.crease('vest', 8, 3, 8, 14, 2, 0.45).poly([[5.4, 2], [8, 5.4], [10.6, 2]], 'q2.brown');
      for (const y of sm ? [7, 10.6] : [6.6, 9, 11.4]) s.at(8.8, y, ['o'], { o: OCH });
      return s;
    },
    /** 金玉環 the gold circlet, its jade */
    'piece.goldjade'(s, sm) { chain(s, arcPts(8, 15, 8.6, -Math.PI * 0.86, -Math.PI * 0.14, 12), sm ? 0.8 : 0.95, 'gold'); return s.ell(12.1, 8.4, 1.7, 1.7, 'jade'); },
    /** 赤金冠 the red-gold crown: three points over its band */
    'piece.redgold'(s, sm) {
      for (const [x, h] of [[4.4, 4.6], [8, 2], [11.6, 4.6]]) s.poly([[x - 2, 10], [x, h], [x + 2, 10]], 'rgold2');
      return chain(s, arcPts(8, 18, 9, -Math.PI * 0.78, -Math.PI * 0.22, 10), sm ? 0.8 : 1, 'rgold');
    },
    /** the other jobs' weapons (they drop for those jobs only): bows, staffs, the lamplighter's crook */
    'piece.cassiaBow'(s, sm) { return bowAt(s, sm, 'cassia', 2.4, 13.6, 13.6, 2.4); },
    'piece.appleBow'(s, sm) { return bowAt(s, sm, 'apple', 2.4, 13.6, 13.6, 2.4); },
    'piece.cassiaStaff'(s, sm) { return staffAt(s, sm, 'cassia', 'ring'); },
    'piece.appleStaff'(s, sm) { return staffAt(s, sm, 'apple', 'ring'); },
    'piece.cassiaLamp'(s, sm) { return staffAt(s, sm, 'cassia', 'lamp'); },
    'piece.appleLamp'(s, sm) { return staffAt(s, sm, 'apple', 'lamp'); },
    /** 勒拿's: the planewood sword, bow, staff and crook; the beet-leaf corslet; the snail-shell helm */
    'piece.plane'(s, sm) { return swordAt(s, 2.4, 13.6, 13.4, 2.6, sm, 'plane'); },
    'piece.planeBow'(s, sm) { return bowAt(s, sm, 'plane', 2.4, 13.6, 13.6, 2.4); },
    'piece.planeStaff'(s, sm) { return staffAt(s, sm, 'plane', 'ring'); },
    'piece.planeLamp'(s, sm) { return staffAt(s, sm, 'plane', 'lamp'); },
    'piece.beetleaf'(s, sm) {
      s.poly([[5.4, 2], [10.6, 2], [13.8, 4.8], [12.4, 14.2], [3.6, 14.2], [2.2, 4.8]], 'beet');
      s.seg(8, 2.6, 8, 13.6, sm ? 0.7 : 0.55, 'beetrib');
      if (!sm) for (const y of [5.8, 8.8, 11.8]) { bare(s, 8, y, 4.8, y - 1.8, MAT.beetrib[2]); bare(s, 8, y, 11.2, y - 1.8, MAT.beetrib[2]); }   // its red veins
      return s;
    },
    'piece.snailshell'(s, sm) {
      s.fill((x, y) => ((x - 8) / 6.4) ** 2 + ((y - 10) / 6.4) ** 2 <= 1 && y < 12, 'snail').rect(1.6, 11.4, 12.8, 2, 'snail2');
      return s.tint('snail', (x, y) => { const r = Math.hypot(x - 9.4, y - 7), a = (Math.atan2(y - 7, x - 9.4) + TAU) % TAU; return [0, 1, 2].some((k) => Math.abs(r - 0.6 - (sm ? 0.62 : 0.5) * (a + k * TAU) / 2) < (sm ? 0.45 : 0.36)); }, 3);   // its whorl
    },
    /** the jobs: each one's tool in a badge */
    swordsman(s, sm) { return badge(s, () => swordAt(s, 8, 13, 8, 3, sm)); },
    lookout(s, sm) { return badge(s, () => bowAt(s, sm, 'wood', 4, 12, 12, 4)); },
    stargazer(s, sm) { return badge(s, () => star5(s, 8, 8.4, 4.4, sm)); },
    lamplighter(s, sm) { return badge(s, () => lantern(s, 8, 7.4, sm)); },
    dancer(s, sm) { return badge(s, () => fanAt(s, sm, 8, 11, 5.2)); },
    /** their first attacks: an arrow in flight, a falling star, the lamp's light */
    arrow(s, sm) {
      s.seg(2.4, 13.6, 12.4, 3.6, 0.55, 'wood');
      s.poly([[14.6, 1.4], [10.4, 2.4], [13.6, 5.6]], 'blade');
      return s.poly([[1.2, 12.4], [3.6, 12.6], [3.4, 15], [1.4, 14.8]], 'q.cream').poly([[3.4, 10.2], [5.8, 10.4], [5.6, 12.6]], 'q2.cream');
    },
    star(s, sm) { if (!sm) for (const [a, b, c, d] of [[2, 14, 5, 11], [4.6, 14.6, 6.6, 12.6]]) bare(s, a, b, c, d, OCH); return star5(s, 9.4, 7, 5.6, sm); },
    lamp(s, sm) { for (const [a, b, c, d] of [[2, 8.6, 3.6, 8.6], [12.4, 8.6, 14, 8.6], [3, 4.4, 4.2, 5.4], [13, 4.4, 11.8, 5.4]]) bare(s, a, b, c, d, OCH); return lantern(s, 8, 6.4, sm); },
    /** the book's charms: what each beast leaves, hanging from a ring */
    'charm.whiteear'(s, sm) {
      pend(s, sm); s.rect(6.4, 3.6, 3.2, 1.6, 'q.ochre');
      s.poly([[6.6, 5], [9.4, 5], [12.4, 12.6], [10.4, 14.4], [8, 12.8], [5.6, 14.4], [3.6, 12.6]], 'i.fur');
      if (!sm) for (const [a, b, c, d] of [[8, 6.6, 8, 12], [6.8, 7.4, 5.4, 11.8], [9.2, 7.4, 10.6, 11.8]]) s.crease('i.fur', a, b, c, d, 2, 0.4);
      return s;
    },
    'charm.spurpig'(s, sm) {
      pend(s, sm); s.rect(6.2, 3.6, 3.6, 1.8, 'q.pink');
      s.poly([[6.2, 5.4], [9.8, 5.4], [10.2, 9], [8.8, 12.4], [6.4, 14.6], [6.8, 11], [6, 8]], 'q.cream');
      return sm ? s : s.crease('q.cream', 9, 6.4, 8.4, 11, 2, 0.4);
    },
    'charm.oxfin'(s, sm) {
      pend(s, sm); s.ell(8, 9.2, 3, 5.2, 'q.blue');
      bare(s, 8, 4.6, 8, 14.6, MAT['q.blue'][3]);
      if (!sm) for (const y of [7.4, 9.8, 12.2]) { bare(s, 7.6, y, 6, y - 1.2, MAT['q.blue'][2]); bare(s, 8.4, y, 10, y - 1.2, MAT['q.blue'][2]); }
      return s;
    },
    'charm.woodsplit'(s, sm) {
      pend(s, sm);
      const hex = (r) => Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * TAU + Math.PI / 6; return [8 + Math.cos(a) * r, 9.4 + Math.sin(a) * r]; });
      return s.poly(hex(5), 'q.green').poly(hex(2.5), 'q2.green');
    },
    'charm.backeye'(s, sm) { pend(s, sm); s.ell(8, 9.4, 4.8, 4.8, 'i.fur').ell(8, 9.4, 2.5, 1.7, 'q.ochre'); return s.at(8, 8.8, sm ? ['k'] : ['kk', 'kk'], EK); },
    'charm.floodmoan'(s, sm) {
      pend(s, sm); s.rect(6.4, 3.6, 3.2, 1.6, 'q.ochre');
      s.poly([[6.6, 5], [9.4, 5], [11.6, 12.4], [8, 14.4], [4.4, 12.4]], 'q.lilac');
      for (const [x, y] of [[4.4, 7.6], [11.6, 7.6], [4.6, 10.6], [11.4, 10.6]]) s.ell(x, y, 1.5, 1.4, 'q.pink');   // its four ears
      return sm ? s : s.crease('q.lilac', 8, 6.4, 8, 12.4, 2, 0.4);
    },
    'charm.threehead'(s, sm) {
      pend(s, sm);
      for (const [a, m] of [[-0.5, 'q.ochre'], [0.5, 'q2.ochre'], [0, 'q.ochre']]) { const x1 = 8 + Math.sin(a) * 8.4, y1 = 5.6 + Math.cos(a) * 8.4; s.seg(8 + Math.sin(a) * 2.6, 5.6 + Math.cos(a) * 2.6, x1, y1, 1.05, m); bare(s, 8, 5.6, x1, y1, MAT['q.brown'][3]); }
      if (!sm) for (const m of ['q.ochre', 'q2.ochre']) s.tint(m, (x, y, px, py) => py % 3 === 0 && y > 8, 3);   // three feathers, barred
      return s.rect(6.6, 3.6, 2.8, 1.8, 'q.brown');
    },
    'charm.gibbon'(s, sm) {
      pend(s, sm); s.rect(6.6, 3.6, 2.8, 1.6, 'q.gray');
      const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14; P.push([8 + Math.sin(t * Math.PI * 1.6) * 2.6 * (1 - t * 0.3), 5.6 + t * 8.8]); }
      return chain(s, P, sm ? 0.9 : 1.15, 'i.fur');
    },
    'charm.clearmind'(s, sm) {
      pend(s, sm); s.ell(8, 9.6, 3.4, 4.8, 'q.gray');
      s.tint('q.gray', (x) => x > 8.6, MAT['q.lilac'][0]);   // its sheen
      return bare(s, 8, 5, 8, 14.6, MAT['q.gray'][3]);
    },
    'charm.onehorn'(s, sm) {
      pend(s, sm); s.poly([[4.6, 4.6], [11.4, 4.6], [8.6, 14.6], [7.6, 14.6]], 'i.fur');
      return s.tint('i.fur', (x, y, px, py) => (py * 2 - px + 40) % (sm ? 3 : 4) === 0, 2);   // the ridges winding round it
    },
    'charm.songstripe'(s, sm) {
      pend(s, sm); s.rect(6.6, 3.6, 2.8, 1.8, 'q.per');
      s.poly([[6.4, 5.4], [9.6, 5.4], [11.6, 14.4], [4.4, 14.4]], 'q.ochre');
      s.tint('q.ochre', (x, y, px, py) => Math.floor(py / (sm ? 2 : 3)) % 2 === 1 && y > 6.4, HAIRD);
      return s.fill((x, y) => y > 13.2 && Math.floor(x * (sm ? 1 : 1.5)) % 2 === 0, null);
    },
    'charm.oldglow'(s, sm) {
      pend(s, sm); s.ell(8, 9.6, 4.2, 5, 'q.green');
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; s.ell(8 + Math.cos(a) * 1.5, 9.6 + Math.sin(a) * 1.5, 1.4, 1.4, i % 2 ? 'q2.cream' : 'q.cream'); }
      return s.ell(8, 9.6, 0.8, 0.8, 'q.ochre');
    },
    /** 勒拿's beasts' charms: a tuft of the mouse's gray fur, a crumb caught in it; the hare's long pale tuft; the frog's webbed foot;
     * a plate of the crab's shell, its bumps; the big crab's claw, open; one of the hydra's scales, water curling under it */
    'charm.crumbsnatcher'(s, sm) {
      pend(s, sm); s.rect(5.8, 3.6, 4.4, 1.8, 'q.cream');
      s.poly([[6, 5.4], [10, 5.4], [12.4, 10.4], [10.8, 14.4], [8, 12.6], [5.2, 14.4], [3.6, 10.4]], 'q.gray');
      if (!sm) for (const [a, b, c, d] of [[8, 6.8, 8, 12], [6.8, 7.4, 5.4, 11.8], [9.2, 7.4, 10.6, 11.8]]) s.crease('q.gray', a, b, c, d, 2, 0.4);
      return s.ell(10.6, 12.8, 1.4, 1.2, 'q.ochre');
    },
    'charm.naphare'(s, sm) {
      pend(s, sm); s.rect(6.2, 3.6, 3.6, 1.8, 'q.brown');
      s.poly([[6.2, 5.4], [9.8, 5.4], [11.2, 9.4], [10, 12.8], [8.2, 15], [7.2, 12.2], [5.4, 8.8]], 'q.cream');
      return sm ? s : s.crease('q.cream', 8.4, 6.6, 8.6, 12.6, 2, 0.4);
    },
    'charm.puffjaw'(s, sm) {
      pend(s, sm); s.rect(6.4, 3.6, 3.2, 1.6, 'q.blue');
      s.poly([[7, 5.2], [9, 5.2], [9.4, 8.2], [13.6, 12.4], [12.8, 13.8], [10.4, 12.6], [8, 14.4], [5.6, 12.6], [3.2, 13.8], [2.4, 12.4], [6.6, 8.2]], 'q.green');
      if (!sm) for (const x of [4.4, 8, 11.6]) bare(s, 8, 8.4, x, 12.6, MAT['q.green'][3]);   // the toes' bones
      for (const [x, y] of [[3, 13], [8, 13.8], [13, 13]]) s.at(x, y, ['w'], EK);   // their tips
      return s;
    },
    'charm.sidestep'(s, sm) {
      pend(s, sm);
      s.poly([[1.8, 9.8], [3.4, 6.6], [6.4, 5.2], [9.6, 5.2], [12.6, 6.6], [14.2, 9.8], [12.4, 12.8], [8, 13.8], [3.6, 12.8]], 'q.per');
      if (!sm) bare(s, 4.6, 11.2, 11.4, 11.2, MAT['q.per'][3]);
      for (const x of sm ? [5.4, 10.6] : [4.6, 6.9, 9.1, 11.4]) s.at(x, 8.8, ['k'], EK);   // its bumps
      return s.at(8, 6.4, ['w'], EK);   // the hole for the cord
    },
    'charm.karkinos'(s, sm) {
      pend(s, sm); s.rect(6.4, 3.6, 3.2, 1.6, 'q.ochre');
      s.ell(7, 9.4, 3.4, 3.6, 'q.per');   // the palm
      s.poly([[8.6, 6.6], [12, 7.8], [14.4, 10.6], [13.6, 11.4], [11, 9.8], [9.4, 9.6]], 'q.per');   // the finger that moves
      s.poly([[9.4, 11], [11.8, 12.2], [13, 14.2], [12, 14.6], [9.6, 13.4], [7.6, 12.6]], 'q.per');   // the fixed one, the gap open between them
      for (const [x, y] of [[14, 10.8], [12.6, 14.2]]) s.at(x, y, ['w'], EK);   // their cream tips
      return sm ? s : s.crease('q.per', 4.6, 8, 6.6, 6.6, 2, 0.4);
    },
    'charm.hydra'(s, sm) {
      pend(s, sm);
      s.poly([[8, 4.6], [12, 6.2], [12.6, 9.6], [10.8, 12.4], [8, 13.2], [5.2, 12.4], [3.4, 9.6], [4, 6.2]], 'q.green');
      if (!sm) for (const [x, y] of [[5.6, 7.4], [8, 7.4], [10.4, 7.4], [6.8, 9.8], [9.2, 9.8]]) { bare(s, x - 1.1, y, x, y + 0.8, MAT['q.green'][3]); bare(s, x, y + 0.8, x + 1.1, y, MAT['q.green'][3]); }   // rows of small scales on it, overlapping
      const wv = MAT['q.blue'][2];
      for (const x of [2.4, 8.4]) { bare(s, x, 15, x + 2.4, 14.2, wv); bare(s, x + 2.4, 14.2, x + 4.8, 15, wv); }   // the marsh water
      return s;
    },
    /** the four rarities' frames (a charm sits inside): gray round-cornered, blue and lilac cut corners, gold with jewels at its corners */
    'frame.1'(s, sm) { return s.fill(rbox(1, 1, 15, 15, 2.6), 'q.gray').fill(rbox(2.7, 2.7, 13.3, 13.3, 1.4), 'q.cream'); },
    'frame.2'(s, sm) { return s.fill(oct(7, 1.45), 'q.blue').fill(oct(5.3, 1.45), 'q.cream'); },
    'frame.3'(s, sm) {
      s.fill(oct(7, 1.45), 'q.lilac').fill(oct(5.3, 1.45), 'q.cream');
      return sm ? s : s.tint('q.lilac', (x, y) => { const dx = Math.abs(x - 8), dy = Math.abs(y - 8); return Math.abs(Math.max(dx, dy, (dx + dy) / 1.45) - 6.15) < 0.35; }, 3);
    },
    'frame.4'(s, sm) {
      s.fill(rbox(1.8, 1.8, 14.2, 14.2, 0.8), 'q.ochre').fill(rbox(3.3, 3.3, 12.7, 12.7, 0.5), 'q.cream');
      for (const [x, y] of [[2.2, 2.2], [13.8, 2.2], [2.2, 13.8], [13.8, 13.8]]) s.poly([[x, y - 1.6], [x + 1.6, y], [x, y + 1.6], [x - 1.6, y]], 'q2.ochre');
      return sm ? s : s.at(3.4, 1.6, ['w'], EK).at(12.4, 14, ['w'], EK);
    },
    /** 集滿 the page's seal: a persimmon stamp, three peaks cut in it */
    'book.seal'(s, sm) {
      s.rect(1.6, 1.6, 12.8, 12.8, 'q.per');
      if (!sm) s.tint('q.per', (x, y) => { const v = Math.max(Math.abs(x - 8), Math.abs(y - 8)); return v > 5.2 && v < 5.8; }, W);   // a cut rim
      return s.poly([[3.6, 12], [6.4, 5.6], [8, 8.4], [9.8, 4.4], [12.4, 12]], 'q.cream', { line: false });
    },
    /** 城門 the town's gate (the record's runs): thatched, its sign, two posts */
    gate(s, sm) {
      s.rect(3, 5.2, 1.8, 9.4, 'post').rect(11.2, 5.2, 1.8, 9.4, 'post2').rect(2.2, 8, 11.6, 1.5, 'wood2');
      s.poly([[0.8, 5.6], [2.6, 2.2], [13.4, 2.2], [15.2, 5.6]], 'thatch');
      if (!sm) s.tint('thatch', (x, y, px) => px % 2 === 0, 2);
      return s.rect(6.4, 5.2, 3.2, 1.8, 'sign');
    },
    /** 書頁 a page of the book (a won place, the end's head): the page and the region's band over it; the boss is laid on in iconPic */
    page(s, sm) {
      s.rect(2, 1, 12, 14, 'q.cream');
      s.rect(2, 1, 12, sm ? 2 : 2.4, 'q.green');
      return s.tint('q.cream', (x, y, px, py) => py === s.cy(13.4) && x > 4 && x < 12, GRAYD);
    },
  });
  /** An arrow from its nock (x0, y0) to its point (x1, y1): shaft, iron head, cream feathers. */
  function arrowIco(s, sm, x0, y0, x1, y1) {
    const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, at = (d, w) => [x0 + ux * d - uy * w, y0 + uy * d + ux * w], hd = sm ? 2.6 : 3.2, e = at(L - hd + 0.6, 0);
    s.seg(x0, y0, e[0], e[1], sm ? 0.45 : 0.5, 'wood');
    s.poly([[x1, y1], at(L - hd, -1.5), at(L - hd + 0.7, 0), at(L - hd, 1.5)], 'blade');
    return s.poly([at(0, 0), at(-0.4, -1.4), at(2.4, -1.3), at(2.6, 0)], 'q.cream').poly([at(0, 0), at(-0.4, 1.4), at(2.4, 1.3), at(2.6, 0)], 'q2.cream');
  }
  // the Archer's (block 5), as job-art.js draws them
  Object.assign(ICONP, {
    /** 箭雨 Arrow Rain: arrows dropping into a pale blue patch */
    rain(s, sm) {
      s.ell(8, 12.4, 6.6, 2.6, 'i.sky');
      if (!sm) arrowIco(s, sm, 1.6, 2.4, 4.6, 11.4);
      arrowIco(s, sm, 5.4, 1.2, 8.6, 11.6);
      return arrowIco(s, sm, 10, 2.6, 12.8, 11);
    },
    /** 蒺藜 Caltrops: iron points strewn on ochre sand */
    caltrop(s, sm) {
      s.ell(8, 11.2, 6.9, 3.6, 'i.dirt');
      for (const [x, y, r, t] of sm ? [[5, 8.6, 3.4, 0.3], [11, 11.2, 3.4, 0.1]] : [[4.4, 8.2, 3.1, 0.3], [11.2, 7.4, 2.9, 0.1], [8, 12.2, 3.1, 0.55]]) { s.poly(starPts(x, y, r, r * 0.32, 4, t), 'i.iron'); s.at(x, y - 0.3, ['k'], EK); }
      return s;
    },
    /** 疾風 Gale: three strokes of wind curling up at their ends, a leaf blown along */
    gale(s, sm) {
      for (const [y, x1, r] of sm ? [[5, 10, 2.4], [11.4, 12, 2.4]] : [[4.6, 9.4, 2.2], [9, 12.2, 2.2], [13, 7.6, 1.8]]) chain(s, [[1.6, y]].concat(arcPts(x1, y - r, r, Math.PI / 2, -Math.PI * 0.85, 8)), sm ? 0.6 : 0.7, 'q.blue');
      return s.poly([[11.6, 13.6], [14.6, 11.8], [14.2, 14.6], [12, 15]], 'leaf');
    },
    /** her own move (多重): three arrows fanned out from one nock */
    'slot.multi'(s, sm) {
      arrowIco(s, sm, 2.6, 12.4, 7.6, 1.6);
      if (!sm) arrowIco(s, sm, 3.4, 14, 14.4, 8.6);
      return arrowIco(s, sm, 2.6, 13.4, 12.4, 3.6);
    },
  });
  // the same picture, the same thing (world-art.js's table): the slots and a card's numbers share them
  Object.assign(ICONP, { heal30: ICONP.heal, 'slot.pickup': ICONP.lodestone, 'stat.dmg': ICONP['slot.power'], 'stat.arc': ICONP['slot.area'], 'stat.blast': ICONP['slot.area'],
    'stat.radius': ICONP['slot.area'], 'stat.heal': ICONP['hud.heart'], 'stat.stop': ICONP['hud.pause'], 'stat.dur': ICONP['hud.sun'], 'hud.whirl': ICONP['slot.whirl'] });
  const ICON_CODES = Object.keys(ICONP);
  // the boss's bar (its head): the beast's own picture round its head, [x, y, side] in art px of frame 0 facing right:
  // the square must show side across; a bigger square shows more round it at the same whole screen pixels
  const HEAD = { floodmoan: [41, 26, 54], oldglow: [51, 62, 56], hydra: [40, 30, 44] };
  // the other beasts as stickers (the map's card, the book's cells, the end's rows): the whole beast (frame 0, no
  // shadow) at a whole number of screen pixels where it fits; where it does not, round its head as HEAD does
  // (BHEAD: [x, y, side] in art px of that picture); smaller than the head, shrunk soft
  const ICON_BEAST = new Set(['whiteear', 'spurpig', 'oxfin', 'woodsplit', 'backeye', 'threehead', 'chick', 'gibbon', 'gibbonup', 'clearmind', 'onehorn', 'songstripe', 'foal',
    'crumbsnatcher', 'naphare', 'puffjaw', 'sidestep', 'karkinos']);
  const BHEAD = { whiteear: [16, 11, 16], spurpig: [26, 11, 14], oxfin: [27, 10, 14], woodsplit: [31, 8, 12], backeye: [44, 13, 16], threehead: [26, 10, 18], chick: [10, 8, 14],
    gibbon: [14, 8, 14], gibbonup: [16, 14, 22], clearmind: [27, 10, 14], onehorn: [35, 11, 16], songstripe: [47, 9, 18], foal: [16, 8, 14],
    crumbsnatcher: [15, 9, 16], naphare: [24, 10, 16], puffjaw: [22, 12, 16], sidestep: [19, 13, 26], karkinos: [29, 18, 32] };
  const hasPic = (code) => !!(ICONP[code] || HEAD[code] || ICON_BEAST.has(code));
  const beastArt = new Map();
  /** A beast alone: frame 0 facing right, no shadow, and the box round what is drawn. */
  function beastAlone(code) {
    let r = beastArt.get(code);
    if (r) return r;
    const b = BEAST[code](0, {}), c = render(b.s, b.fx * U, b.fy * U, null, 0), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = c.width - 1; y1 = c.height - 1; }
    r = { c: c, x0: x0, y0: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    beastArt.set(code, r);
    return r;
  }
  /** Part of a picture round (hx, hy), at least m art px square, into px device px: the most whole screen pixels it fits at (more round it in a bigger square), soft below one. */
  function cropInto(g, p, hx, hy, m, px) {
    const n = Math.floor(px / m);
    if (n >= 1) { const side = Math.floor(px / n), o = Math.floor((px - side * n) / 2); g.drawImage(p, Math.round(hx - side / 2), Math.round(hy - side / 2), side, side, o, o, side * n, side * n); }
    else { g.imageSmoothingEnabled = true; g.drawImage(p, hx - m / 2, hy - m / 2, m, m, 0, 0, px, px); }   // smaller than the head: a soft shrink (a 17 px row at one device px a CSS px)
  }
  const iconArt = new Map();
  /** One small picture on its grid: cells art pixels square, the outline inside. */
  function iconCanvas(code, cells) {
    const key = code + '|' + cells;
    let c = iconArt.get(key);
    if (c) return c;
    c = canvasOf(cells, cells);
    const s = new Sprite(16, 16, 0, 0, cells / 16);
    ICONP[code](s, cells === 16);
    c.getContext('2d').drawImage(render(s, 0, 0, null, 0), -1, -1);
    iconArt.set(key, c);
    return c;
  }
  /** Which grid a picture px device pixels square takes, and how many screen pixels an art pixel: the 24 grid from 48 px up, else the 16 (the 24 at one pixel where the 16 would only fit once). */
  function iconGrid(px) {
    if (px >= 48) return [24, Math.floor(px / 24)];
    const n = Math.floor(px / 16);
    return n >= 2 || px < 24 ? [16, Math.max(1, n)] : [24, 1];
  }
  const iconPics = new Map();
  /** The small picture of a code px device pixels square (a canvas), or null when it has no pixel drawing. */
  function iconPic(code, px) {
    if (!hasPic(code)) return null;
    const key = code + '|' + px;
    let c = iconPics.get(key);
    if (c) return c;
    c = canvasOf(px, px);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    if (HEAD[code]) {
      const [hx, hy, m] = HEAD[code];
      cropInto(g, sprite(code, { frame: 0 }), hx + 1, hy + 1, m, px);
    } else if (ICON_BEAST.has(code)) {
      const r = beastAlone(code), n = Math.floor(px / Math.max(r.w, r.h)), hd = BHEAD[code];
      if (n >= 1) g.drawImage(r.c, r.x0, r.y0, r.w, r.h, Math.floor((px - r.w * n) / 2), Math.floor((px - r.h * n) / 2), r.w * n, r.h * n);
      else if (hd) cropInto(g, r.c, hd[0], hd[1], hd[2], px);
      else { const k = px / Math.max(r.w, r.h); g.imageSmoothingEnabled = true; g.drawImage(r.c, r.x0, r.y0, r.w, r.h, (px - r.w * k) / 2, (px - r.h * k) / 2, r.w * k, r.h * k); }
    } else {
      // a charm always sits in a frame or a hole: on the 24 grid it is the 16 one at the same art pixel, inside the frame's ring
      let [cells, n] = iconGrid(px);
      if (cells === 24 && code.startsWith('charm.')) cells = 16;
      const a = iconCanvas(code, cells), d = Math.min(px, cells * n), o = Math.floor((px - d) / 2);
      g.drawImage(a, o, o, d, d);
      // the page of the book: 長右, the first place's boss, laid in it below the band (as the woodcut page has him)
      if (code === 'page') { const q = Math.round((d * 10) / 16), w = canvasOf(q, q), wg = w.getContext('2d'); wg.imageSmoothingEnabled = false; cropInto(wg, sprite('floodmoan', { frame: 0 }), HEAD.floodmoan[0] + 1, HEAD.floodmoan[1] + 1, HEAD.floodmoan[2], q); g.drawImage(w, Math.round(o + (d - q) / 2), Math.round(o + (d * 3.6) / 16)); }
    }
    iconPics.set(key, c);
    return c;
  }
  const iconUrls = new Map();
  const pageRes = () => (typeof root.devicePixelRatio === 'number' ? Math.min(3, Math.max(1, root.devicePixelRatio)) : 1);
  /** WorldArt.iconURL's: the same picture as an image address (size CSS px, res device px per CSS px: the screen's, up to 3, so the page shows it pixel for pixel). */
  function iconURL(code, size, res) {
    if (!hasPic(code)) { wood.add('icon:' + code); return M.iconURL.call(WA, code, size, res); }
    const px = Math.max(8, Math.round(size * (res || pageRes()))), key = code + '|' + px;
    let url = iconUrls.get(key);
    if (url == null) { url = iconPic(code, px).toDataURL('image/png'); iconUrls.set(key, url); }
    return url;
  }
  /** WorldArt.icon's: a small picture centred on (x, y), size units across, on whole screen pixels of the current transform. */
  function icon(ctx, code, x, y, size) {
    if (!hasPic(code)) { wood.add('icon:' + code); return M.icon.call(WA, ctx, code, x, y, size); }
    const s = size || 24, t = ctx.getTransform(), px = Math.max(8, Math.round(s * resOf(t))), c = iconPic(code, px);
    const dx = Math.round(t.a * x + t.c * y + t.e - px / 2), dy = Math.round(t.b * x + t.d * y + t.f - px / 2);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.drawImage(c, dx, dy); ctx.restore();
    return true;
  }
  const iconQueue = [];
  /**
   * WorldArt.warmIcons's: the page's small pictures made ahead (pairs [code, size]); call again until true. The
   * game leaves JobArt's out (it draws its own when asked): the Swordsman's other attacks show where his first
   * one does, so they are made at its sizes too.
   */
  function warmIcons(pairs, ms) {
    if (pairs) {
      iconQueue.length = 0;
      for (const p of pairs) { iconQueue.push(p); if (p[0] === 'slash') for (const c of ['wave', 'slam', 'cry']) iconQueue.push([c, p[1]]); }
    }
    const end = now() + (ms == null ? 1e9 : ms);
    while (iconQueue.length && now() < end) { const p = iconQueue.shift(); iconURL(p[0], p[1]); }
    return iconQueue.length === 0;
  }

  // ---------------------------------------------------------------- effects in a run (P4 first part)
  // The calls are WorldArt.fx's, JobArt.fx's (the Swordsman's) and StageArt.fx's, with the same arguments.
  // An effect is painted art pixel by art pixel where it is, every frame, on the grid of the place it
  // stands (whole screen pixels from its own point, n screen pixels an art pixel, as the beasts): a row of
  // one colour is one rectangle, nothing is kept. The few that are things (長右's drop, 白猿's fruit, the
  // drum, a leaf of 祝餘) are small pictures like the beasts, painted ahead in the town.
  // What hurts you is persimmon with points or turning dashes (art-bible 0.3); a wash under something is
  // its ink seen through (as the shadow); a thing going away breaks up pixel by pixel (BAYER) instead of fading.
  // <palette-checked>
  const FXC = { cream: W, blueL: BLUEL, blue: C('blue'), blueD: BLUED, per: PER, ochre: OCH, key: K, gray: C('gray'), grayL: C('gray', 'cream', 0.45), lilac: C('lilac') };
  // </palette-checked>
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  /** Whether the art pixel (i, j) stays when a thing is only q there (0..1): an ordered dither. */
  const keeps = (i, j, q) => q >= 1 || BAYER[((j & 3) << 2) | (i & 3)] < q * 16;
  /** The art grid at a world point: n screen pixels an art pixel, k game px an art pixel, (ox, oy) the point's screen pixel. */
  function gridAt(ctx, x, y) {
    const t = ctx.getTransform(), res = resOf(t), n = Math.max(1, Math.round(G * res));
    return { n: n, k: n / res, ox: Math.round(t.a * x + t.c * y + t.e), oy: Math.round(t.b * x + t.d * y + t.f), W: ctx.canvas ? ctx.canvas.width : 1e9, H: ctx.canvas ? ctx.canvas.height : 1e9 };
  }
  const off = (q, rx, ry) => q.ox + rx * q.n < 0 || q.oy + ry * q.n < 0 || q.ox - rx * q.n > q.W || q.oy - ry * q.n > q.H;
  /** Fill runs [i, j, length] of art pixels (from the grid's point), colour by colour, on whole screen pixels. */
  function fillRuns(ctx, q, by) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const [c, L] of by) { if (!L.length) continue; ctx.fillStyle = c; for (let p = 0; p < L.length; p += 3) ctx.fillRect(q.ox + L[p] * q.n, q.oy + L[p + 1] * q.n, L[p + 2] * q.n, q.n); }
    ctx.restore();
  }
  let fxA = [];
  const OUTL = 1;
  /**
   * Paint round the grid point, out to rx, ry art pixels: draw(P) sets art pixels through P (set, test, disc,
   * seg, poly: i, j in art pixels from the point, y down); line: one ink pixel round what it set; fade
   * (0..1): what is left of it, outline and all, as it breaks up (BAYER).
   */
  function paintPx(ctx, q, rx, ry, draw, line, fade) {
    rx = Math.ceil(rx) + 1; ry = Math.ceil(ry) + 1;
    if (off(q, rx, ry)) return;
    const w = 2 * rx + 1, h = 2 * ry + 1, N = w * h;
    if (fxA.length < N) fxA = new Array(N).fill(null);   // kept clear between calls: each call clears what it touched
    const a = fxA;
    // only what is on the canvas, and only where something was set (lo..hi: the touched box, art pixels from the point)
    const ci0 = Math.max(-rx, Math.floor(-q.ox / q.n) - 2), ci1 = Math.min(rx, Math.ceil((q.W - q.ox) / q.n) + 1), cj0 = Math.max(-ry, Math.floor(-q.oy / q.n) - 2), cj1 = Math.min(ry, Math.ceil((q.H - q.oy) / q.n) + 1);
    let lo = 1e9, hi = -1e9, top = 1e9, bot = -1e9;
    const touch = (i, j) => { if (i < lo) lo = i; if (i > hi) hi = i; if (j < top) top = j; if (j > bot) bot = j; };
    const set = (i, j, c) => { if (i >= ci0 && j >= cj0 && i <= ci1 && j <= cj1) { a[(j + ry) * w + i + rx] = c; touch(i, j); } };
    const box = (x0, y0, x1, y1, f) => {
      const i0 = Math.max(ci0, Math.floor(x0)), i1 = Math.min(ci1, Math.ceil(x1)), j0 = Math.max(cj0, Math.floor(y0)), j1 = Math.min(cj1, Math.ceil(y1));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = f(i + 0.5, j + 0.5, i, j); if (c) { a[(j + ry) * w + i + rx] = c === -1 ? null : c; touch(i, j); } }
    };
    const P = {
      set: set,
      /** f(x, y, i, j) at each art pixel's middle in the box: a colour, or -1 to clear it */
      test: (f, x0, y0, x1, y1) => box(x0 == null ? -rx : x0, y0 == null ? -ry : y0, x1 == null ? rx : x1, y1 == null ? ry : y1, f),
      disc: (cx, cy, r, c, ry2) => { const r2 = ry2 || r; box(cx - r - 1, cy - r2 - 1, cx + r, cy + r2, (x, y) => (((x - cx) / r) ** 2 + ((y - cy) / r2) ** 2 <= 1 ? c : null)); },
      seg: (x0, y0, x1, y1, r, c) => box(Math.min(x0, x1) - r - 1, Math.min(y0, y1) - r - 1, Math.max(x0, x1) + r, Math.max(y0, y1) + r, (x, y) => (segD(x, y, x0, y0, x1, y1) <= r ? c : null)),
      poly: (Q, c) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of Q) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } box(x0 - 1, y0 - 1, x1, y1, (x, y) => (inPoly(Q, x, y) ? c : null)); },
    };
    draw(P);
    if (hi < lo) return;
    // the outline can stand one pixel outside what was set
    const I0 = Math.max(-rx, lo - 1) + rx, I1 = Math.min(rx, hi + 1) + rx, J0 = Math.max(-ry, top - 1) + ry, J1 = Math.min(ry, bot + 1) + ry;
    if (line) for (let j = J0; j <= J1; j++) for (let i = I0; i <= I1; i++) {
      const p = j * w + i; if (a[p]) continue;
      if ((i > 0 && typeof a[p - 1] === 'string') || (i < w - 1 && typeof a[p + 1] === 'string') || (j > 0 && typeof a[p - w] === 'string') || (j < h - 1 && typeof a[p + w] === 'string')) a[p] = OUTL;
    }
    if (fade != null && fade < 1) for (let j = J0; j <= J1; j++) for (let i = I0; i <= I1; i++) if (!keeps(i - rx, j - ry, fade)) a[j * w + i] = null;
    const by = new Map();
    for (let j = J0; j <= J1; j++) for (let i = I0; i <= I1;) {
      let c = a[j * w + i]; if (!c) { i++; continue; }
      let e = i + 1; while (e <= I1 && a[j * w + e] === c) e++;
      if (c === OUTL) c = LINE;
      let L = by.get(c); if (!L) by.set(c, (L = []));
      L.push(i - rx, j - ry, e - i); i = e;
    }
    for (let j = J0; j <= J1; j++) a.fill(null, j * w + I0, j * w + I1 + 1);
    fillRuns(ctx, q, by);
  }
  /** Single art pixels (i, j, colour) from the grid point, no outline: thin rings, dashes, marks. */
  function dotsPx(ctx, q, list) {
    const by = new Map();
    for (let p = 0; p < list.length; p += 3) { const c = list[p + 2]; let L = by.get(c); if (!L) by.set(c, (L = [])); L.push(list[p], list[p + 1], 1); }
    fillRuns(ctx, q, by);
  }
  /** The art pixels of an ellipse's edge, th thick (rx, ry, th in art pixels): each(i, j, angle) for every one. */
  function ringPx(rx, ry, th, each) {
    const ri = Math.max(0.01, rx - th), rj = Math.max(0.01, ry - th * (ry / rx));
    for (let j = -Math.ceil(ry) - 1; j <= Math.ceil(ry); j++) {
      const y = j + 0.5, o = 1 - (y / ry) ** 2; if (o < 0) continue;
      const xo = rx * Math.sqrt(o), ii = 1 - (y / rj) ** 2, xi = ii > 0 ? ri * Math.sqrt(ii) : -1;
      for (const s of [-1, 1]) for (let i = Math.floor(s < 0 ? -xo - 1 : Math.max(0, xi) - 1); i <= Math.ceil(s < 0 ? Math.min(0, -xi) : xo); i++) {
        const x = i + 0.5; if ((s < 0) !== (x < 0)) continue;
        if ((x / rx) ** 2 + (y / ry) ** 2 <= 1 && (x / ri) ** 2 + (y / rj) ** 2 > 1) each(i, j, Math.atan2(y / ry, x / rx));
      }
    }
  }
  /** Rows of a filled ellipse as runs, one colour, seen through at a. */
  function washEll(ctx, q, rx, ry, col, a) {
    if (a <= 0 || off(q, rx + 1, ry + 1)) return;
    const L = [];
    for (let j = -Math.ceil(ry); j < Math.ceil(ry); j++) { const o = 1 - ((j + 0.5) / ry) ** 2; if (o <= 0) continue; const hw = rx * Math.sqrt(o), i0 = Math.round(-hw), i1 = Math.round(hw); if (i1 > i0) L.push(i0, j, i1 - i0); }
    ctx.save(); ctx.globalAlpha *= a; fillRuns(ctx, q, new Map([[col, L]])); ctx.restore();
  }
  /** Rows of a band from the grid point along (ux, uy): from u0 to u1 along it, half width hw across (art pixels), one colour seen through at a. */
  function washBand(ctx, q, ux, uy, u0, u1, hw, col, a) {
    if (a <= 0) return;
    const C4 = [[u0, -hw], [u1, -hw], [u1, hw], [u0, hw]].map(([u, v]) => [ux * u - uy * v, uy * u + ux * v]);
    let y0 = 1e9, y1 = -1e9; for (const p of C4) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    y0 = Math.max(y0, (-q.oy) / q.n - 1); y1 = Math.min(y1, (q.H - q.oy) / q.n + 1);
    const L = [], xs = [];
    for (let j = Math.floor(y0); j < Math.ceil(y1); j++) {
      const y = j + 0.5; xs.length = 0;
      for (let e = 0; e < 4; e++) { const A = C4[e], B = C4[(e + 1) % 4]; if ((A[1] > y) !== (B[1] > y)) xs.push(A[0] + ((B[0] - A[0]) * (y - A[1])) / (B[1] - A[1])); }
      if (xs.length < 2) continue;
      const i0 = Math.round(Math.min(xs[0], xs[1])), i1 = Math.round(Math.max(xs[0], xs[1]));
      if (i1 > i0) L.push(i0, j, i1 - i0);
    }
    ctx.save(); ctx.globalAlpha *= a; fillRuns(ctx, q, new Map([[col, L]])); ctx.restore();
  }
  /** 水: a curl of water (4 art pixels), its left at (i, j). */
  const curlAt = (list, i, j, c) => { for (const [di, dj] of [[1, 0], [2, 0], [0, 1], [3, 1], [3, 2]]) list.push(i + di, j + dj, c); };
  /** Persimmon teeth pointing out of an ellipse's edge (art pixels), n of them turned by turn: what hurts you. */
  function teethPx(ctx, q, rx, ry, n, turn, len) {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU + turn, nx = Math.cos(a), ny = Math.sin(a) * (ry / rx), L = Math.hypot(nx, ny);
      toothPx(ctx, q, Math.cos(a) * rx, Math.sin(a) * ry, nx / L, ny / L, len, 2.2);
    }
  }
  /** One persimmon tooth standing on the art point (cx, cy) of the grid, pointing (ux, uy), len long, half wide: painted on its own small patch. */
  function toothPx(ctx, q, cx, cy, ux, uy, len, half) {
    const i = Math.round(cx), j = Math.round(cy), fx = cx - i, fy = cy - j, q2 = Object.assign({}, q, { ox: q.ox + i * q.n, oy: q.oy + j * q.n });
    paintPx(ctx, q2, len + 2, len + 2, (P) => P.poly([[fx + ux * len, fy + uy * len], [fx - uy * half, fy + ux * half], [fx + uy * half, fy - ux * half]], FXC.per), true);
  }
  /** A ring that hurts: n ink dashes turning with t round the edge, and persimmon teeth pointing out (StageArt's dangerRing). */
  function dangerPx(ctx, q, rx, ry, t, teeth, turnK) {
    const n = 24, turn = (t * (turnK || 0.5)) % (TAU / n), list = [];
    ringPx(rx, ry, 1.2, (i, j, a) => { const u = ((((a - turn) / TAU) * n) % 1 + 1) % 1; if (u < 0.55) list.push(i, j, FXC.key); });
    dotsPx(ctx, q, list);
    teethPx(ctx, q, rx, ry, teeth || 10, -turn, 4.5);
  }

  const FX = {
    /** The Swordsman's cut: a crescent swept round him with notches in its edge, thick where the sword is, breaking up as it goes */
    slash(ctx, x, y, angle, radius, k, arc, dir) {
      const span = arc || Math.PI, d = dir < 0 ? -1 : 1, f = Math.min(5, Math.floor(k * 6)), kk = (f + 0.5) / 6;
      const sweep = Math.min(1, kk * 2.2), fade = 1 - Math.max(0, (kk - 0.45) / 0.55);
      if (fade <= 0) return;
      const q = gridAt(ctx, x, y), r1 = (radius * 0.84 + Math.max(6, radius * 0.3) / 2) / q.k, T = Math.max(6, radius * 0.3) / q.k + 1, a0 = angle - (d * span) / 2, sw = span * sweep;
      // the swept band's own box (sampled along the sweep), not the whole circle round him
      let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
      for (let i = 0; i <= 16; i++) { const b = a0 + (d * sw * i) / 16; for (const r of [r1, r1 - T]) { const px = Math.cos(b) * r, py = Math.sin(b) * r; if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py; } }
      const pad = 1 + (r1 * sw) / 16 * 0.15;
      paintPx(ctx, q, r1 + 1, r1 + 1, (P) => P.test((px, py, i, j) => {
        const r = Math.hypot(px, py); if (r > r1 || r < r1 - T) return null;
        let rel = (d * (Math.atan2(py, px) - a0)) % TAU; if (rel < 0) rel += TAU; if (rel > sw) return null;
        const u = rel / sw, inner = r1 - T * (0.3 + 0.7 * Math.min(1, u * 1.4));
        if (r < inner) return null;
        if (r > r1 - 1 && Math.floor(rel * r1 / 3) % 4 === 3) return null;   // a notch in its back edge
        return r < inner + 1.2 ? FXC.blueL : FXC.cream;
      }, bx0 - pad, by0 - pad, bx1 + pad, by1 + pad), true, fade);
    },
    /** Sword Wave: a crescent as wide as it cuts (half its half width), flying; fainter ones behind once it is off */
    wave(ctx, x, y, angle, trail, half) {
      const q = gridAt(ctx, x, y), R = (half || 15) / q.k, gap = R * 0.5, ghosts = trail > (half || 15) * 1.2 ? 2 : trail > (half || 15) * 0.6 ? 1 : 0;
      const ca = Math.cos(angle), sa = Math.sin(angle), cx = -0.7 * R, Rr = 1.05 * R, wd = Math.max(4 / q.k, 0.5 * R);
      const ext = Rr + 0.7 * R + ghosts * gap + 2;
      for (let g = ghosts; g >= 0; g--) {
        // the crescent's own box: along the way it flies from its inner edge's ends to its front, across as wide as it is
        const a0 = cx - g * gap + (Rr - wd) * 0.45, a1 = cx - g * gap + Rr, v = Rr * 0.9, C4 = [[a0, -v], [a1, -v], [a1, v], [a0, v]].map(([u, w]) => [ca * u - sa * w, sa * u + ca * w]);
        const bx0 = Math.min(...C4.map((p) => p[0])) - 1, bx1 = Math.max(...C4.map((p) => p[0])) + 1, by0 = Math.min(...C4.map((p) => p[1])) - 1, by1 = Math.max(...C4.map((p) => p[1])) + 1;
        paintPx(ctx, q, ext, ext, (P) => P.test((px, py, i, j) => {
          const u = ca * px + sa * py + g * gap - cx, v = -sa * px + ca * py, r = Math.hypot(u, v), th = Math.atan2(v, u);
          if (Math.abs(th) > 1.1 || r > Rr) return null;
          const w = wd * (1 - 0.75 * (th / 1.1) ** 2);
          if (r < Rr - w || (g && !keeps(i, j, 0.45 / g))) return null;
          if (!g && r > Rr - 1 && Math.floor((th + 2) * Rr / 3) % 3 === 2) return null;   // notches
          return r < Rr - w + 1.2 ? FXC.blueL : FXC.cream;
        }, bx0, by0, bx1, by1), !g);
      }
    },
    /** Whirlwind: a pale blue wash as wide as it cuts, a blue sweep turning in on itself behind the sword's tip, three curls of wind thrown off */
    whirl(ctx, x, y, r, k, dir) {
      const d = dir < 0 ? -1 : 1, fade = 1 - Math.max(0, (k - 0.7) / 0.3);
      if (fade <= 0) return;
      const q = gridAt(ctx, x, y), R = r / q.k, turn = Math.max(-0.5, 9 * Math.min(k, 0.95) - 1) * (Math.PI / 2);
      const head = d > 0 ? turn : Math.PI - turn, span = Math.min(1.7 * Math.PI, 0.6 + turn * 0.55);
      washEll(ctx, q, R, R, FXC.blue, 0.16 * fade);
      paintPx(ctx, q, R * 1.12 + 2, R * 1.12 + 2, (P) => {
        // the sweep: a blue band from the tip back round, narrowing inward
        for (let s = 0; s <= 1; s += 1 / Math.max(24, R * span * 0.6)) {
          const a = head - d * s * span, rr = R * (0.9 - 0.5 * s), cx = Math.cos(a) * rr, cy = Math.sin(a) * rr, w = Math.max(1, R * 0.05 * (1 - 0.5 * s));
          P.disc(cx, cy, w, s < 0.06 ? FXC.cream : FXC.blue);
        }
        // the sword's own crescent at the tip, a quarter turn back
        const a0 = head - d * Math.min(span, Math.PI * 0.6), rO = R * 0.95, T = Math.max(3, R * 0.16);
        P.test((px, py, i, j) => {
          const rr = Math.hypot(px, py); if (rr > rO || rr < rO - T) return null;
          let rel = (d * (Math.atan2(py, px) - a0)) % TAU; if (rel < 0) rel += TAU; const sw = Math.min(span, Math.PI * 0.6); if (rel > sw) return null;
          if (rr < rO - T * (0.3 + 0.7 * rel / sw)) return null;
          return rr < rO - T * (0.3 + 0.7 * rel / sw) + 1.2 ? FXC.blueL : FXC.cream;
        }, -rO - 1, -rO - 1, rO + 1, rO + 1);
      }, true, fade);
      const curls = [];
      for (let i = 0; i < 3; i++) {
        const a = head - d * (0.5 + (i * TAU) / 3);
        for (let j = 0; j <= 14; j++) { const b = a - d * j * 0.04, rr = R * (1.06 + 0.012 * j), ci = Math.round(Math.cos(b) * rr), cj = Math.round(Math.sin(b) * rr); if (keeps(ci, cj, fade * (1 - j / 18))) curls.push(ci, cj, FXC.blueD); }
      }
      dotsPx(ctx, q, curls);
    },
    /** Ground Slam: a crack running from (x, y) along angle for len over a band of shaken ground w wide; stones jump out as it opens, then it breaks up */
    slam(ctx, x, y, angle, len, w, k, seed) {
      const rnd = (i) => hash(i, (seed || 0) * 1000 | 0, 77), open = Math.min(1, k / 0.18), fade = 1 - Math.max(0, (k - 0.55) / 0.45);
      if (fade <= 0) return;
      const q = gridAt(ctx, x, y), L = (len * open) / q.k, Ln = len / q.k, Wd = w / q.k, ca = Math.cos(angle), sa = Math.sin(angle);
      const n = Math.max(3, Math.round(len / 22)), pts = [[0, 0]];
      for (let i = 1; i <= n; i++) pts.push([(Ln * i) / n, i === n ? 0 : (rnd(i) - 0.5) * Wd * 0.35]);
      washBand(ctx, q, ca, sa, 0, L, Wd / 2, FXC.ochre, 0.22 * fade);
      const toXY = (u, v) => [ca * u - sa * v, sa * u + ca * v];
      paintPx(ctx, q, Ln + 2, Ln + 2, (P) => {
        for (let i = 1; i <= n; i++) {
          const A = pts[i - 1], B = pts[i]; if (A[0] > L) break;
          const t = Math.min(1, (L - A[0]) / (B[0] - A[0])), E = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], p = toXY(A[0], A[1]), e = toXY(E[0], E[1]);
          P.test((px, py, ii, jj) => (segD(px, py, p[0], p[1], e[0], e[1]) <= 1.05 && keeps(ii, jj, fade) ? FXC.key : null), Math.min(p[0], e[0]) - 2, Math.min(p[1], e[1]) - 2, Math.max(p[0], e[0]) + 2, Math.max(p[1], e[1]) + 2);
        }
        for (const b of [2, n - 2]) {
          if (b < 1 || b >= n || pts[b][0] > L) continue;
          const s = rnd(b + 40) > 0.5 ? 1 : -1, p0 = toXY(pts[b][0], pts[b][1]), p1 = toXY(pts[b][0] + 10 / q.k, pts[b][1] + s * Wd * 0.3), p2 = toXY(pts[b][0] + 16 / q.k, pts[b][1] + s * Wd * 0.42);
          P.seg(p0[0], p0[1], p1[0], p1[1], 0.5, FXC.key); P.seg(p1[0], p1[1], p2[0], p2[1], 0.5, FXC.key);
        }
      }, false);
      // stones jumping out of it, rising and falling as the crack reaches them
      paintPx(ctx, q, Ln + 4, Ln + 12, (P) => {
        for (let i = 1; i < n; i += 2) {
          const tt = (k - 0.18 * (pts[i][0] / Ln)) / 0.35; if (tt <= 0 || tt >= 1) continue;
          const s = (3 + rnd(i + 80) * 2.5) / q.k, up = (Math.sin(tt * Math.PI) * 16) / q.k, p = toXY(pts[i][0], pts[i][1]);
          P.disc(p[0], p[1] - up, s, FXC.gray, s * 0.8); P.disc(p[0] - s * 0.35, p[1] - up - s * 0.3, s * 0.4, FXC.grayL);
        }
      }, true);
    },
    /** War Drum: the drum standing where it went in (k 0..1 over the time it sounds: it drops in, it goes), its beat going out on the ground (beat 0..1 since the last one) */
    cry(ctx, x, y, k, beat, t) {
      const fade = Math.min(1, (1 - k) * 6), drop = Math.max(0, 1 - k * 14) * 18, give = Math.max(0, 1 - beat * 5);
      if (fade <= 0) return;
      const q = gridAt(ctx, x, y);
      if (beat < 1) for (let i = 0; i < 2; i++) {
        const R = 18 + (80 - 18) * Math.min(1, beat * 1.6 - i * 0.25); if (R <= 18) continue;
        const a = fade * (1 - beat) * (i ? 0.5 : 0.9), list = [];
        ringPx(R / q.k, (R * 0.42) / q.k, i ? 1 : 1.6, (ii, jj) => list.push(ii, jj, FXC.key));
        ctx.save(); ctx.globalAlpha *= a; dotsPx(ctx, q, list); ctx.restore();
      }
      washEll(ctx, gridAt(ctx, x + 1, y), 17 / q.k, 5 / q.k, FXC.key, 0.24 * fade);
      const c = fxPic('drum', [Math.floor(((t || 0) * 5 / TAU) * 4) & 3, give > 0.6 ? 2 : give > 0.2 ? 1 : 0], drumPic);
      ctx.save(); ctx.globalAlpha *= fade; blitAt(ctx, c, gridAt(ctx, x, y - drop).ox, gridAt(ctx, x, y - drop).oy, q.n); ctx.restore();
    },
    /** The drum's call going out as far as it reaches (r): a ring of ink dashes widening and going (k 0..1) */
    call(ctx, x, y, r, k) {
      const q = gridAt(ctx, x, y), R = (r * (0.25 + 0.75 * (1 - (1 - k) * (1 - k)))) / q.k, n = Math.max(16, Math.min(64, Math.round((TAU * R * q.k) / 22))), list = [];
      if (off(q, R + 2, R + 2)) return;
      ringPx(R, R, 1.6, (i, j, a) => { if ((((a / TAU) * n) % 1 + 1) % 1 < 0.55) list.push(i, j, FXC.key); });
      ctx.save(); ctx.globalAlpha *= 1 - k * k; dotsPx(ctx, q, list); ctx.restore();
    },
    /** A beast the drum called: an ink note bobbing over its head (a: how much shows; t bobs it) */
    called(ctx, x, y, a, t) {
      const q = gridAt(ctx, x, y + Math.sin((t || 0) * 6 + x * 0.05) * 2), list = [];
      ['..kk.', '..k.k', '..k..', 'kkk..', 'kkk..'].forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'k') list.push(i - 2, j - 3, FXC.key); });
      ctx.save(); ctx.globalAlpha *= a; dotsPx(ctx, q, list); ctx.restore();
    },
    /** A beast a crack stopped: three ochre sparks going round over its head */
    daze(ctx, x, y, a, t) {
      const list = [], q = gridAt(ctx, x, y);
      for (let i = 0; i < 3; i++) {
        const b = (t || 0) * 6 + (i / 3) * TAU, ci = Math.round((Math.cos(b) * 13) / q.k), cj = Math.round((Math.sin(b) * 4) / q.k), big = Math.sin(b) > 0.3;
        (big ? ['..k..', '.kok.', 'kowok', '.kok.', '..k..'] : ['.k.', 'kwk', '.k.']).forEach((row, j, rows) => { for (let ii = 0; ii < row.length; ii++) { const ch = row[ii]; if (ch !== '.') list.push(ci + ii - (row.length >> 1), cj + j - (rows.length >> 1), ch === 'k' ? FXC.key : ch === 'o' ? FXC.ochre : FXC.cream); } });
      }
      ctx.save(); ctx.globalAlpha *= a; dotsPx(ctx, q, list); ctx.restore();
    },
    /** A shot cut in the air by a crescent: a quick cross of ink and a cream spark, growing and gone (k 0..1) */
    cut(ctx, x, y, k) {
      const q = gridAt(ctx, x, y), s = (7 + 7 * Math.min(1, k * 2.5)) / q.k;
      ctx.save(); ctx.globalAlpha *= 1 - k * k;
      paintPx(ctx, q, s + 1, s + 1, (P) => { P.seg(-s, -s, s, s, 0.6, FXC.key); P.seg(s, -s, -s, s, 0.6, FXC.key); }, false);
      paintPx(ctx, q, s, s, (P) => P.poly(starPts(0, 0, s * 0.7, s * 0.22, 4, 0), FXC.cream), true);
      ctx.restore();
    },
    /** 長右's shot: a drop of its water flying along angle a, persimmon points in front (it hurts) */
    shot(ctx, x, y, a, r) { const q = gridAt(ctx, x, y); blitAt(ctx, fxPic('shot', [Math.round(r || 9), dir16(a)], shotPic), q.ox, q.oy, q.n); },
    /** 白猿's fruit: a persimmon fruit with its stem and leaf, tumbling along angle a, ink lines behind it */
    fruit(ctx, x, y, a, r) { const q = gridAt(ctx, x, y); blitAt(ctx, fxPic('fruit', [Math.round(r || 7), dir16(a)], fruitPic), q.ox, q.oy, q.n); },
    /** 長右's flood round its feet: a flat oval of water with curls in it, its edge (which hurts) a ring of turning ink dashes and persimmon teeth */
    flood(ctx, x, y, rx, t) {
      const q = gridAt(ctx, x, y), RX = rx / q.k, RY = (rx * 0.34) / q.k, tt = t || 0;
      if (off(q, RX + 6, RY + 6)) return;
      washEll(ctx, q, RX, RY, FXC.blue, 0.5);
      const list = [];
      for (let i = 0; i < 9; i++) { const a = hash(i, 162, 5) * TAU + tt * 0.15, dd = 0.3 + hash(i, 163, 5) * 0.5; curlAt(list, Math.round(Math.cos(a) * RX * dd) - 2, Math.round(Math.sin(a) * RY * dd), FXC.blueD); }
      dotsPx(ctx, q, list);
      const n = 26, turn = (tt * 0.12) % (TAU / n), edge = [];
      ringPx(RX, RY, 1.1, (i, j, a) => { if ((((a - turn) / TAU * n) % 1 + 1) % 1 < 0.55) edge.push(i, j, FXC.key); });
      dotsPx(ctx, q, edge);
      teethPx(ctx, q, RX, RY, 12, turn, 5);
    },
    /** A beaten beast going back into ink: drops of ink flying out and shrinking, a pale ring spreading (k 0..1) */
    puff(ctx, x, y, r, k) {
      const q = gridAt(ctx, x, y), R = (r * (0.4 + k * 0.9)) / q.k, ring = [], drops = [];
      ringPx(R, R * 0.45, 1, (i, j) => { if ((i + j) & 1) ring.push(i, j, FXC.key); });
      ctx.save(); ctx.globalAlpha *= (1 - k) * 0.6; dotsPx(ctx, q, ring); ctx.restore();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + i * 1.3, dd = (r * (0.25 + k * 1.1) * (0.7 + (i % 3) * 0.2)) / q.k, s = (1 - k) * (1.6 + (i % 3) * 0.9) / q.k;
        const ci = Math.round(Math.cos(a) * dd), cj = Math.round(Math.sin(a) * dd * 0.55 - (Math.sin(k * Math.PI) * 6) / q.k);
        drops.push(ci, cj, FXC.key); if (s > 0.6) drops.push(ci + 1, cj, FXC.key, ci, cj + 1, FXC.key, ci + 1, cj + 1, FXC.key);
      }
      ctx.save(); ctx.globalAlpha *= 1 - k * k; dotsPx(ctx, q, drops); ctx.restore();
    },
    /** Healing: three small leaves of 祝餘 rising and going (k 0..1) */
    heal(ctx, x, y, k) {
      ctx.save(); ctx.globalAlpha *= 1 - k;
      [[-12, -6], [10, -14], [2, -26]].forEach(([dx, dy], i) => { const q = gridAt(ctx, x + dx, y + dy - k * 22); blitAt(ctx, fxPic('leaf', [i], leafPic), q.ox, q.oy, q.n); });
      ctx.restore();
    },
    /** Water bursting out (a chest's flood): a wash of blue and a cream ring spreading, curls thrown round it (k 0..1) */
    boom(ctx, x, y, r, k) {
      const q = gridAt(ctx, x, y), R = (r * (0.4 + 0.6 * k)) / q.k;
      ctx.save(); ctx.globalAlpha *= 1 - k;
      washEll(ctx, q, R, R, FXC.blue, 0.35);
      const list = [];
      ringPx(R, R, 2, (i, j) => list.push(i, j, FXC.cream));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; curlAt(list, Math.round(Math.cos(a) * R * 0.78) - 2, Math.round(Math.sin(a) * R * 0.78), FXC.blueD); }
      dotsPx(ctx, q, list);
      ctx.restore();
    },
  };
  const FX_STAGE = {
    /** Where something thrown will land: a wash filling in until it lands (k 0..1), a ring that hurts round it */
    mark(ctx, x, y, r, k, t) {
      const q = gridAt(ctx, x, y), R = r / q.k;
      washEll(ctx, q, R, R, FXC.per, 0.18); washEll(ctx, q, R * Math.min(1, Math.max(0, k)), R * Math.min(1, Math.max(0, k)), FXC.per, 0.3);
      dangerPx(ctx, q, R, R, t, 10);
    },
    /** Where 長右 will come up: the water rising inside, curls of it moving, a ring that hurts round it (k 0..1) */
    ripple(ctx, x, y, r, k, t) {
      const q = gridAt(ctx, x, y), R = r / q.k, list = [];
      washEll(ctx, q, R, R, FXC.blue, 0.18); washEll(ctx, q, R * Math.min(1, Math.max(0, k)), R * Math.min(1, Math.max(0, k)), FXC.blue, 0.3);
      for (let i = 0; i < 3; i++) { const u = ((t * 0.9 + i / 3) % 1 + 1) % 1; if (u < 0.85) curlAt(list, Math.round(-R * 0.5 * u) - 2, Math.round((i - 1) * R * 0.14), FXC.blueD); }
      dotsPx(ctx, q, list);
      dangerPx(ctx, q, R, R, t, 12);
    },
    /** 長右 moving under the water: rings spreading round the tips of its four ears */
    mound(ctx, x, y, r, t) {
      const q = gridAt(ctx, x, y), R = r / q.k;
      for (let i = 0; i < 2; i++) {
        const u = ((t * 1.2 + i / 2) % 1 + 1) % 1, list = [];
        ringPx(R * (0.5 + 0.6 * u), R * (0.2 + 0.25 * u), 1, (ii, jj) => list.push(ii, jj, FXC.key));
        ctx.save(); ctx.globalAlpha *= 1 - u; dotsPx(ctx, q, list); ctx.restore();
      }
      washEll(ctx, q, R * 0.5, R * 0.2, FXC.blue, 0.45);
      paintPx(ctx, q, R * 0.3, R * 0.2, (P) => {
        for (const [ex, s] of [[-0.2, 1], [-0.07, 0.8], [0.07, 0.8], [0.2, 1]]) {
          const bob = Math.sin(t * 4 + ex * 9) * R * 0.02, cx = ex * R, cy = -R * 0.06 + bob, rx = Math.max(1.2, R * 0.06 * s), ry = Math.max(1.5, R * 0.08 * s);
          P.test((px, py) => (py <= cy && ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1 ? (px < cx - rx * 0.3 ? FXC.cream : FXC.lilac) : null), cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + 1);
        }
      }, true);
    },
    /** The line a charge will run along (狸力): persimmon dashes moving out, an ink-edged point at the end (k 0..1 aiming) */
    aim(ctx, x, y, ux, uy, len, k, t) {
      const q = gridAt(ctx, x, y), L = len / q.k, D = 18 / q.k, o = ((t * 60) % 18) / q.k;
      ctx.save(); ctx.globalAlpha *= 0.4 + 0.6 * Math.min(1, Math.max(0, k));
      paintPx(ctx, q, L + 8, L + 8, (P) => {
        for (let d = o; d < L - 8 / q.k; d += D) { const e = Math.min(L - 8 / q.k, d + D * 0.55); P.seg(ux * d, uy * d, ux * e, uy * e, 0.9, FXC.per); }
        const x1 = ux * L, y1 = uy * L, px = -uy, py = ux, h = 13 / q.k, s = 8 / q.k;
        P.poly([[x1 + ux * h, y1 + uy * h], [x1 + px * s, y1 + py * s], [x1 - px * s, y1 - py * s]], FXC.per);
      }, true);
      ctx.restore();
    },
    /** A flower of 迷穀老樹 about to shine: a cross of two bands w wide through it filling with persimmon (k 0..1), ink dashes running out along their edges, teeth near the flower, the flower glowing */
    ray(ctx, x, y, a, len, w, k, t) {
      const q = gridAt(ctx, x, y), Q = Math.min(1, Math.max(0, k)), hw = w / 2 / q.k, L = len / q.k, D = 24 / q.k, sh = ((t * 60) % 24) / q.k;
      for (let arm = 0; arm < 2; arm++) {
        const b = a + arm * (Math.PI / 2), ux = Math.cos(b), uy = Math.sin(b);
        washBand(ctx, q, ux, uy, -L, L, hw, FXC.per, 0.14); washBand(ctx, q, ux, uy, -L, L, hw * Q, FXC.per, 0.3);
        const list = [];
        for (const s of [-1, 1]) for (const dd of [-1, 1]) for (let u = hw; u < L; u += 1) { if ((((u - sh) / D) % 1 + 1) % 1 > 0.55) continue; const px = dd * u, py = s * hw; list.push(Math.round(ux * px - uy * py), Math.round(uy * px + ux * py), FXC.key); }
        dotsPx(ctx, q, list);
        const o = ((t * 60) % 70) / q.k;
        for (let u = hw + 20 / q.k + o; u < Math.min(L, 300 / q.k); u += 70 / q.k) for (const dd of [-1, 1]) for (const s of [-1, 1]) toothPx(ctx, q, ux * dd * u - uy * s * hw, uy * dd * u + ux * s * hw, -uy * s, ux * s, 9 / q.k, 2.5);
      }
      const R = (14 + 12 * Q) / q.k;
      washEll(ctx, q, R, R, FXC.ochre, 0.45); washEll(ctx, q, R * 0.5, R * 0.5, FXC.cream, 0.8);
      paintPx(ctx, q, R, R, (P) => { const S = (8 + 10 * Q) / q.k; P.poly(starPts(0, 0, S, S * 0.3, 4, a), FXC.cream); }, true);
    },
    /** The light going out along the cross (k 0..1 after it shines): a cream band edged in ochre, going */
    rayBurst(ctx, x, y, a, len, w, k) {
      const q = gridAt(ctx, x, y), Q = Math.min(1, Math.max(0, k)), hw = (w / 2) * (1 + 0.4 * Q) / q.k, L = len / q.k;
      for (let arm = 0; arm < 2; arm++) {
        const b = a + arm * (Math.PI / 2), ux = Math.cos(b), uy = Math.sin(b);
        washBand(ctx, q, ux, uy, -L, L, hw, FXC.ochre, 0.55 * (1 - Q)); washBand(ctx, q, ux, uy, -L, L, hw * 0.5, FXC.cream, 0.9 * (1 - Q));
      }
    },
  };
  // small pictures of the effects that are things: painted like the beasts (lit, an outline), kept, painted ahead
  /** Which of 16 ways an angle points. */
  const dir16 = (a) => ((Math.round(((a || 0) / TAU) * 16) % 16) + 16) % 16;
  /** 長右's drop of water (R its radius, game px) pointing one of 16 ways: a drop, a glint, two droplets behind, three persimmon points in front. */
  function shotPic(R, d) {
    const r = R / 3, a = (d / 16) * TAU, ca = Math.cos(a), sa = Math.sin(a), S = 2 * 2.6 * r + 2, s = new Sprite(S, S), c = S / 2;
    const L = (x, y) => [ca * (x - c) + sa * (y - c), -sa * (x - c) + ca * (y - c)];
    for (const [dx, dy, k] of [[-2.3, -0.4, 0.3], [-2.9, 0.3, 0.22]]) s.fill((x, y) => { const [u, v] = L(x, y); return (u - r * dx) ** 2 + (v - r * dy) ** 2 <= (r * k) ** 2; }, 'i.water');
    s.fill((x, y) => { const [u, v] = L(x, y); return (u - 0.2 * r) ** 2 + v * v <= r * r || (u < 0.2 * r && u > -1.6 * r && Math.abs(v) <= (r * (u + 1.6 * r)) / (1.8 * r)); }, 'i.water');
    for (const b of [-0.7, 0, 0.7]) { const bx = r * 1.15 * Math.cos(b) + r * 0.2, by = r * 0.95 * Math.sin(b), cb = Math.cos(b), sb = Math.sin(b), P3 = [[bx + cb * r * 0.8, by + sb * r * 0.8], [bx - sb * r * 0.38, by + cb * r * 0.38], [bx + sb * r * 0.38, by - cb * r * 0.38]]; s.poly(P3.map(([u, v]) => [c + ca * u - sa * v, c + sa * u + ca * v]), 'q.per'); }
    s.at(c - 0.2 * r, c - 0.35 * r, ['w'], EK);
    return { s: s, fx: c, fy: c };
  }
  /** 白猿's fruit (R its radius): a round persimmon fruit, stem and leaf, three ink lines behind it, one of 16 ways. */
  function fruitPic(R, d) {
    const r = R / 3, a = (d / 16) * TAU, ca = Math.cos(a), sa = Math.sin(a), S = 2 * 2.8 * r + 2, s = new Sprite(S, S), c = S / 2;
    const at = (u, v) => [c + ca * u - sa * v, c + sa * u + ca * v];
    for (let k = 0; k < 3; k++) { const p = at(-r * 1.5, (k - 1) * r * 0.55), e = at(-r * 2.5, (k - 1) * r * 0.75); bare(s, p[0], p[1], e[0], e[1], K); }
    s.ell(c, c, r, r * 0.95, 'q.per');
    const st = at(r * 0.1, -r * 0.85), st2 = at(r * 0.3, -r * 1.3), lf = [at(r * 0.3, -r * 1.2), at(r * 1.1, -r * 1.6), at(r * 1.3, -r * 1.05), at(r * 0.6, -r * 0.95)];
    s.seg(st[0], st[1], st2[0], st2[1], 0.35, 'hilt').poly(lf, 'leaf');
    s.at(c - 0.4 * r, c - 0.4 * r, ['w'], EK);
    return { s: s, fx: c, fy: c };
  }
  /** a leaf of 祝餘, one of three (each its own turn and size) */
  function leafPic(i) {
    const [a, k] = [[-0.5, 1], [0.4, 0.8], [-0.1, 0.9]][i], s = new Sprite(10, 10), c = 5, L = 3.6 * k, w = 1.6 * k, ca = Math.cos(a), sa = Math.sin(a);
    s.poly([[c - sa * L, c - ca * L], [c + ca * w, c + sa * w], [c + sa * L * 0.8, c + ca * L * 0.8], [c - ca * w, c - sa * w]], 'leaf');
    return { s: s, fx: c, fy: c };
  }
  /** the War Drum (its feet at the picture's foot): its pole and blue pennant (wave 0..3), three legs, the body, two ochre bands, its cream head studded (give 0..2: pressed by the beat) */
  function drumPic(wave, give) {
    const s = new Sprite(14, 22), x0 = 7, y0 = 21, w = [0, 0.7, 0, -0.7][wave], g = give * 0.4;
    s.seg(x0 - 4.3, y0 - 2, x0 - 5, y0 - 19.4, 0.5, 'hilt');
    s.poly([[x0 - 5, y0 - 19], [x0 + 1, y0 - 17.7 + w], [x0 - 1, y0 - 15.7 + w * 0.6], [x0 + 2.3, y0 - 13.3 + w], [x0 - 4.7, y0 - 14]], 'q.blue');
    for (const lx of [-3.3, 0, 3.3]) s.seg(x0 + lx * 0.8, y0 - 3.3, x0 + lx * 1.1, y0 - 0.2, 0.5, 'hilt');
    const top = y0 - 10.7 + g;
    s.poly([[x0 - 5, top], [x0 + 5, top], [x0 + 5.7, top + 3.3], [x0 + 4.7, y0 - 3], [x0 - 4.7, y0 - 3], [x0 - 5.7, top + 3.3]], 'wood');
    s.tint('wood', (x, y) => Math.abs(y - (top + 1.7)) < 0.4 || Math.abs(y - (y0 - 4.7)) < 0.4, OCH);
    s.ell(x0, top, 5, Math.max(1, 2 - g * 0.6), 'q.cream');
    for (let i = 0; i < 6; i++) { const b = (i / 6) * TAU; s.at(x0 + Math.cos(b) * 4.1, top + Math.sin(b) * 1.4 - 0.3, ['o'], { o: OCH }); }
    return { s: s, fx: x0, fy: y0 };
  }
  // ---- the Archer's (block 5), as job-art.js draws them: what she strews hurts the monsters, not you, so it is iron grey, ink and blue
  /** An arrow along one of 16 ways (d), len units long: its shaft, iron head and cream feathers; (fx, fy) its middle. */
  function arrowPic(len, d) {
    const a = (d / 16) * TAU, ca = Math.cos(a), sa = Math.sin(a), S = len + 4, s = new Sprite(S, S), c = S / 2, h = len / 2;
    const at = (u, v) => [c + ca * u - sa * v, c + sa * u + ca * v], b = at(-h + 0.6, 0), e = at(h - 1.6, 0);
    s.seg(b[0], b[1], e[0], e[1], 0.4, 'bowW');
    s.poly([at(h, 0), at(h - 2, -1), at(h - 1.5, 0), at(h - 2, 1)], 'blade');
    s.poly([at(-h + 2.4, 0), at(-h, -1.2), at(-h + 0.8, 0)], 'fletch').poly([at(-h + 2.4, 0), at(-h, 1.2), at(-h + 0.8, 0)], 'fletch');
    return { s: s, fx: c, fy: c };
  }
  /** An arrow of the rain stuck in the ground, its head in it (v: a little turned): the shaft and feathers from where it went in (fx, fy). */
  function stuckPic(v) {
    const a = Math.PI * 0.4 + (v - 1) * 0.15, ca = Math.cos(a), sa = Math.sin(a), s = new Sprite(8, 8), c = [3, 6.5];
    const at = (u, w) => [c[0] + ca * u - sa * w, c[1] + sa * u + ca * w], e = at(-4.6, 0);
    s.seg(c[0], c[1], e[0], e[1], 0.4, 'bowW');
    s.poly([at(-3.2, 0), at(-5, -1.1), at(-4.4, 0)], 'fletch').poly([at(-3.2, 0), at(-5, 1.1), at(-4.4, 0)], 'fletch');
    return { s: s, fx: c[0], fy: c[1] };
  }
  /** A caltrop (蒺藜): four iron points round an ink middle, turned v of four ways. */
  function caltropPic(v) {
    const s = new Sprite(7, 7), c = 3.5;
    s.poly(starPts(c, c, 2.8, 0.9, 4, (v / 4) * (Math.PI / 2) + 0.3), 'i.iron');
    s.at(c, c - 0.2, ['k'], EK);
    return { s: s, fx: c, fy: c };
  }
  Object.assign(FX, {
    /** Lookout's arrow in flight along angle, a dashed cream line behind it as long as trail */
    arrow(ctx, x, y, angle, trail) {
      const q = gridAt(ctx, x, y);
      if (trail) {
        const n = Math.round(trail / q.k), ca = Math.cos(angle), sa = Math.sin(angle), list = [];
        for (let i = 4; i < n; i++) if ((i >> 1) % 2 === 0) list.push(Math.round(-ca * i), Math.round(-sa * i), FXC.cream);
        ctx.save(); ctx.globalAlpha *= 0.55; dotsPx(ctx, q, list); ctx.restore();
      }
      blitAt(ctx, fxPic('arrow', [8, dir16(angle)], arrowPic), q.ox, q.oy, q.n);
    },
    /** Arrow Rain on the ground: a pale blue wash in a turning ring of blue dashes, arrows stuck in it, more as it goes on (k 0..1 over its life) */
    rainGround(ctx, x, y, r, k, seed) {
      const rnd = (i) => hash(i, (seed || 0) * 1000 | 0, 31), fade = Math.min(1, k * 10, (1 - k) * 6);
      if (fade <= 0) return;
      const q = gridAt(ctx, x, y), RX = r / q.k, RY = (r * 0.8) / q.k;
      if (off(q, RX + 4, RY + 8)) return;
      ctx.save(); ctx.globalAlpha *= fade;
      washEll(ctx, q, RX, RY, FXC.blue, 0.16);
      const n = Math.max(12, Math.min(28, Math.round(r / 6))), turn = k * 0.6, list = [];
      ringPx(RX, RY, 1, (i, j, a) => { if ((((a - turn) / TAU) * n % 1 + 1) % 1 < 0.5) list.push(i, j, FXC.blueD); });
      dotsPx(ctx, q, list);
      for (let i = 0, m = Math.min(7, Math.floor(1 + k * 9)); i < m; i++) {
        const a = rnd(i) * TAU, d = Math.sqrt(rnd(i + 20)) * r * 0.8, g = gridAt(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8);
        blitAt(ctx, fxPic('stuck', [i % 3], stuckPic), g.ox, g.oy, g.n);
      }
      ctx.restore();
    },
    /** Arrow Rain in the air: five arrows dropping into the ring, each on its own beat (t: the run's clock; 0 holds them) */
    rain(ctx, x, y, r, k, t, seed) {
      const rnd = (i) => hash(i, (seed || 0) * 1000 | 0, 41), fade = Math.min(1, (1 - k) * 6), d16 = dir16(Math.PI * 0.4);
      if (fade <= 0) return;
      for (let i = 0; i < 5; i++) {
        const ph = ((t || 0) * 2.2 + rnd(i + 40)) % 1, a = rnd(i + 60) * TAU, d = Math.sqrt(rnd(i + 80)) * r * 0.75, h = (1 - ph) * 120;
        const g = gridAt(ctx, x + Math.cos(a) * d - h * 0.35 - 4, y + Math.sin(a) * d * 0.8 - h - 11);
        ctx.save(); ctx.globalAlpha *= fade * Math.min(1, ph * 5);
        blitAt(ctx, fxPic('arrow', [8, d16], arrowPic), g.ox, g.oy, g.n);
        ctx.restore();
      }
    },
    /** Caltrops: iron points on a patch of ochre sand as wide as it trips, scattered out from the middle, fading at the end (k 0..1) */
    caltrop(ctx, x, y, r, k, seed) {
      const rnd = (i) => hash(i, (seed || 0) * 1000 | 0, 37), out = Math.min(1, k / 0.06), fade = Math.min(1, (1 - k) * 5);
      if (fade <= 0) return;
      const q = gridAt(ctx, x, y), n = Math.max(3, Math.min(7, Math.round(r / 11)));
      if (off(q, r / q.k + 4, r / q.k + 4)) return;
      ctx.save(); ctx.globalAlpha *= fade;
      washEll(ctx, q, (r * out) / q.k, (r * 0.8 * out) / q.k, FXC.ochre, 0.2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rnd(i) * 0.8, d = (0.25 + 0.65 * rnd(i + 10)) * r * out, g = gridAt(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8);
        blitAt(ctx, fxPic('caltrop', [Math.floor(rnd(i + 50) * 4)], caltropPic), g.ox, g.oy, g.n);
      }
      ctx.restore();
    },
    /** Gale: six blue curls of wind blowing out from you to where it pushes (r), widening and gone (k 0..1) */
    gale(ctx, x, y, r, k) {
      const q = gridAt(ctx, x, y), R = (r * (0.35 + 0.65 * Math.min(1, k * 1.6))) / q.k, rot = k * 1.4;
      if (off(q, R + 4, R + 4)) return;
      ctx.save(); ctx.globalAlpha *= 1 - k * k;
      paintPx(ctx, q, R + 3, R + 3, (P) => {
        for (let i = 0; i < 6; i++) {
          const a0 = rot + (i / 6) * TAU, hook = Math.min(4.5, R * 0.1 + 1), a1 = a0 + 0.6, cx = Math.cos(a1) * (R - hook), cy = Math.sin(a1) * (R - hook), pts = [];
          for (let j = 0; j <= 6; j++) { const b = a0 + j * 0.1; pts.push([Math.cos(b) * R, Math.sin(b) * R]); }
          for (let j = 1; j <= 6; j++) { const b = a1 + (j / 6) * Math.PI * 1.3; pts.push([cx + Math.cos(b) * hook, cy + Math.sin(b) * hook]); }
          for (let j = 1; j < pts.length; j++) P.seg(pts[j - 1][0], pts[j - 1][1], pts[j][0], pts[j][1], 0.9, FXC.blue);
        }
      }, true);
      ctx.restore();
    },
  });
  /** A kept effect picture: name and its numbers make the key; build(...nums) gives { s, fx, fy } in units. */
  function fxPic(name, nums, build) {
    const key = 'fx|' + name + '|' + nums.join(',');
    let c = cache.get(key);
    if (c) { cache.delete(key); cache.set(key, c); return c; }
    made.n++; if (made.keys.length < 400) made.keys.push(key);
    const b = build.apply(null, nums);
    c = render(b.s, b.fx * U, b.fy * U, null, 0);
    cache.set(key, c); cacheBytes += bytesOf(c);
    while (cacheBytes > CACHE_BYTES && cache.size > 1) { const k0 = cache.keys().next().value; cacheBytes -= bytesOf(cache.get(k0)); cache.delete(k0); }
    return c;
  }
  /** Every kept effect picture a run of the Swordsman can show (painted ahead in the town). */
  function fxWarm() {
    const q = [];
    for (let d = 0; d < 16; d++) { q.push(['shot', [9, d], shotPic]); q.push(['fruit', [7, d], fruitPic]); }
    for (let w = 0; w < 4; w++) for (let g = 0; g < 3; g++) q.push(['drum', [w, g], drumPic]);
    for (let i = 0; i < 3; i++) q.push(['leaf', [i], leafPic]);
    for (let d = 0; d < 16; d++) q.push(['arrow', [8, d], arrowPic]);   // the Archer's
    for (let i = 0; i < 4; i++) { q.push(['caltrop', [i], caltropPic]); if (i < 3) q.push(['stuck', [i], stuckPic]); }
    return q;
  }

  // ---------------------------------------------------------------- the map: a page of the book (StageArt.map's calls)
  // One grid for the page, the run's own (the effects': an art pixel 2 CSS px), every part on whole art
  // pixels from the canvas's corner. The places, the town and the milestone are small pictures lit like the
  // beasts, drawn to the map's size (s) and kept; a place you can go to but never went is its picture's
  // outline, faint, with a question mark. The lights are washes in steps (a pixel light does not blur); with
  // reduced motion, an ochre ring edged in ink. The page has its region's band top and bottom (art-bible 0.5).
  // <palette-checked>
  own('m.hill', R.green); own('m.hill2', R.green); own('m.sea', R.blue); own('m.trunk', R.brown); own('m.crown', R.green); own('m.crown2', R.green); own('m.crown3', R.green);
  own('m.ground', [C('ochre', 'paper', 0.6), C('ochre', 'paper', 0.3), C('ochre'), C('ochre', 'key', 0.3)]);
  own('m.wall', R.gray); own('m.gate', R.brown); own('m.roof', R.ochre); own('m.door', R.ink); own('m.house', R.cream);
  own('m.roofB', R.blue); own('m.roofG', R.green); own('m.roofN', R.brown); own('m.stone', R.gray); own('m.ptrunk', R.cream); own('m.reed', R.brown);
  const MPC = { paper: C('paper'), fold: C('paper', 'key', 0.18), rule: C('paper', 'key', 0.5), faint: C('paper', 'key', 0.45), query: C('paper', 'key', 0.7), dim: C('paper', 'key', 0.35), blade: C('green', 'key', 0.3) };
  // </palette-checked>
  for (const k of ['m.hill', 'm.hill2', 'm.crown', 'm.crown2', 'm.crown3', 'm.wall']) FLAT.delete(k);   // big parts get the checkered shade
  const CURL = ['.ww.', 'w..w', '...w'], TUFT = ['..g..', 'g.g.g', '.ggg.'], BLOOM = ['.c.', 'coc', '.c.'];
  const QMARK = [[-0.3, -0.35], [-0.22, -0.62], [0.05, -0.72], [0.3, -0.55], [0.24, -0.3], [0, -0.12], [0, 0.1]];
  /** The page's grid at a point: gridAt's, the point moved onto whole art pixels from the canvas's corner. */
  function pageAt(ctx, x, y) { const q = gridAt(ctx, x, y); q.ox = Math.round(q.ox / q.n) * q.n; q.oy = Math.round(q.oy / q.n) * q.n; return q; }
  const pics = new Map();
  /** A map picture kept by its key (a few dozen at most: the sizes one screen has seen). */
  function kept(key, make) { let c = pics.get(key); if (!c) { if (pics.size > 48) pics.clear(); c = make(); pics.set(key, c); } return c; }
  /** Art pixels a unit for a part s across (a unit is s / 40, as the map's own numbers are shares of s). */
  const unitOf = (s, q) => Math.max(0.25, Math.round((s / 40 / q.k) * 20) / 20);
  /** Light a map picture: its feet at the drawing's (0, 0), on a whole art pixel. */
  const lit = (s, sh) => render(s, Math.round(s.ox * s.u), Math.round(s.oy * s.u), sh);
  const interior = (s, px, py) => { const m = s.m[py * s.w + px]; return px > 0 && py > 0 && px < s.w - 1 && py < s.h - 1 && s.m[py * s.w + px - 1] === m && s.m[py * s.w + px + 1] === m && s.m[(py - 1) * s.w + px] === m && s.m[(py + 1) * s.w + px] === m; };
  /** 招搖山: three peaks, the sunlit face of each a step lighter, the West Sea at their foot (sea). */
  function hillPic(u, sea) {
    const s = new Sprite(54, 38, 27, 24, u);
    if (sea) {
      s.fill((x, y) => ((x + 17) / 9.5) ** 2 + ((y - 6.2 - 0.5 * Math.sin(x * 0.9)) / 4.2) ** 2 <= 1, 'm.sea');   // the sea's edge at their foot, waves along its top
      for (const [wx, wy] of [[-22.4, 4.4], [-16.4, 6.6]]) s.cells(s.cx(wx), s.cy(wy), CURL, { w: W }, true);
    }
    for (const [px, py, hw, h, m] of [[1.6, 6.4, 12, 22.4, 'm.hill2'], [-12, 8, 10.4, 16.8, 'm.hill'], [12, 8, 8.8, 14.4, 'm.hill']]) {
      const Q = [[px - hw, py], [px - hw * 0.3, py - h * 0.75], [px, py - h], [px + hw * 0.45, py - h * 0.6], [px + hw, py]];
      s.poly(Q, m);
      const ridge = (y) => px - hw * 0.12 * ((y - (py - h)) / h);
      s.tint(m, (x, y, ix, iy) => x < ridge(y) && inPoly(Q, x, y) && interior(s, ix, iy), 0);
      s.crease(m, px, py - h, px - hw * 0.1, py - h * 0.4, 3);
    }
    for (const [tx, ty] of [[-4.8, 6.8], [6.4, 7.2], [16.8, 6]]) s.cells(s.cx(tx) - 2, s.cy(ty), TUFT, { g: MPC.blade }, true);
    return lit(s);
  }
  /** 迷穀林: three round trees, the middle one in flower. */
  function woodPic(u) {
    const s = new Sprite(46, 40, 23, 30, u);
    for (const [tx, ty, r, m] of [[-12, 8, 6.8, 'm.crown'], [12, 8, 6.4, 'm.crown2'], [0.8, 6.4, 9.2, 'm.crown3']]) {
      s.rect(tx - 1.2, ty - r * 0.9, 2.4, r * 0.9, 'm.trunk');
      const cy = ty - r * 1.5, rr = (x, y) => r * (1 + 0.09 * Math.sin(Math.atan2(y - cy, x - tx) * 5 + tx));
      s.fill((x, y) => { const k = rr(x, y); return ((x - tx) / k) ** 2 + ((y - cy) / (k * 0.82)) ** 2 <= 1; }, m);
      s.tint(m, (x, y, ix, iy) => ((x - tx + r * 0.38) / (r * 0.4)) ** 2 + ((y - cy + r * 0.3) / (r * 0.3)) ** 2 <= 1 && interior(s, ix, iy), 0);
    }
    for (const [fx, fy] of [[-2.4, -12.8], [3.6, -14.6], [0.8, -8.8]]) s.cells(s.cx(fx) - 1, s.cy(fy) - 1, BLOOM, { c: W, o: OCH });
    for (const [gx, gy] of [[-4.8, 7.6], [7.2, 8]]) s.cells(s.cx(gx) - 2, s.cy(gy), TUFT, { g: MPC.blade }, true);
    return lit(s);
  }
  /** 勒拿: the spring of Amymone ringed with cut stones, reeds at its edge, the plane tree it grew under behind it (保薩尼亞斯 2.37.4). */
  function springPic(u) {
    const s = new Sprite(52, 38, 26, 26, u);
    s.rect(10.8, -6.8, 2.8, 9.2, 'm.ptrunk');   // the plane's pale trunk
    const tx = 12.2, cy = -11.2, r = 7.6;
    s.fill((x, y) => { const k = r * (1 + 0.08 * Math.sin(Math.atan2(y - cy, x - tx) * 5)); return ((x - tx) / k) ** 2 + ((y - cy) / (k * 0.8)) ** 2 <= 1; }, 'm.crown');
    s.tint('m.crown', (x, y, ix, iy) => ((x - tx + r * 0.38) / (r * 0.4)) ** 2 + ((y - cy + r * 0.3) / (r * 0.3)) ** 2 <= 1 && interior(s, ix, iy), 0);
    for (const bx of [7.2, 16.8]) s.cells(s.cx(bx), s.cy(-5.6), ['k', 'b'], { k: K, b: MAT['m.reed'][1] });   // two of its round seed balls hanging
    s.fill((x, y) => ((x + 2.4) / 15.2) ** 2 + ((y - 4) / 5.2) ** 2 <= 1, 'm.sea');   // the water
    for (const [wx, wy] of [[-9.6, 2.4], [2.4, 3.6]]) s.cells(s.cx(wx), s.cy(wy), CURL, { w: W }, true);
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.05 + (0.9 * i) / 8); s.ell(-2.4 + Math.cos(a) * 15.4, 4 + Math.sin(a) * 5.6, 1.9, 1.2, 'm.stone'); }   // the cut stones round its front
    for (const [rx, ry, h] of [[-16.8, 1.2, 8], [-14.4, 0.4, 10.4], [-12, 1.6, 7.2]]) { bare(s, rx, ry, rx + 0.4, ry - h, MPC.blade); s.ell(rx + 0.4, ry - h + 1.2, 0.7, 1.5, 'm.reed'); }   // reeds, their brown heads
    return lit(s);
  }
  /** The town: a walled square of houses seen from above, the gate in the top wall. */
  function townPic(u) {
    const s = new Sprite(46, 42, 23, 28, u), R = 20, H = 12.4, gw = 5.2, gy = -H;
    for (let x = -R; x < R - 0.5; x += 3) s.rect(x, -H - 1.4, 1.6, 1.6, 'm.wall');   // the battlements
    s.rect(-R, -H, 2 * R, 2 * H, 'm.wall').rect(-R + 2, -H + 2, 2 * R - 4, 2 * H - 4, 'm.ground');
    const cw = (2 * R - 4) / 3, ch = (2 * H - 4) / 3, roofs = ['m.roofB', 'm.roofG', 'm.roofN'];
    s.tint('m.ground', (x, y) => Math.abs(Math.abs(x) - cw / 2) < 0.5 || Math.abs(Math.abs(y) - ch / 2) < 0.5, 0);   // the streets
    let n = 0;
    for (const cy of [-1, 0, 1]) for (const cx of [-1, 0, 1]) {
      if (!cx && !cy) continue;   // the square in the middle, its well
      const hx = cx * cw, hy = cy * ch;
      s.rect(hx - 3.6, hy - 1, 7.2, 2.6, 'm.house').rect(hx - 4, hy - 3.2, 8, 2.4, roofs[n++ % 3]);
      s.crease('m.house', hx + 0.4, hy + 0.2, hx + 0.4, hy + 1.4, 3);   // a door
    }
    s.ell(0, 0, 1.8, 1.2, 'm.wall').ell(0, 0, 0.9, 0.6, 'm.door');
    s.rect(-gw, gy - 6, 2 * gw, 7.6, 'm.gate').poly([[-gw * 1.5, gy - 5.6], [gw * 1.5, gy - 5.6], [gw * 1.1, gy - 9.2], [-gw * 1.1, gy - 9.2]], 'm.roof').rect(-gw * 0.5, gy - 3.2, gw, 4.8, 'm.door');
    return lit(s);
  }
  /** A milestone (里程石): a gray stone with three lines cut in it. */
  function stonePic(u) {
    const s = new Sprite(8, 12, 4, 10.5, u), h = 8.8, w = 3.2;
    s.poly([[-w, 0], [-w * 0.9, -h * 0.9], [0, -h], [w * 0.9, -h * 0.9], [w, 0]], 'm.stone');
    for (let i = 0; i < 3; i++) s.crease('m.stone', -w * 0.3, -h * (0.75 - i * 0.2), w * 0.3, -h * (0.75 - i * 0.2), 3);
    return lit(s, [w * 1.4 * u, w * 0.45 * u]);
  }
  /** Only the outline of a lit picture, in one colour: a place not written yet. */
  function outlineOf(c, col) {
    const w = c.width, h = c.height, e = canvasOf(w, h), g = e.getContext('2d'), d = c.getContext('2d').getImageData(0, 0, w, h).data;
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] === 255;
    g.fillStyle = col;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid(x, y) && !(solid(x - 1, y) && solid(x + 1, y) && solid(x, y - 1) && solid(x, y + 1))) g.fillRect(x, y, 1, 1);
    e.fx = c.fx; e.fy = c.fy;
    return e;
  }
  /** A question mark sz tall at (x, y): a hook and a dot, no font. */
  function queryPx(ctx, x, y, sz, col) {
    const q = pageAt(ctx, x, y), k = sz / q.k, r = Math.max(0.8, (sz * 0.06) / q.k);
    paintPx(ctx, q, k * 0.4 + r + 1, k * 0.8 + r, (P) => {
      for (let i = 0; i + 1 < QMARK.length; i++) P.seg(QMARK[i][0] * k, QMARK[i][1] * k, QMARK[i + 1][0] * k, QMARK[i + 1][1] * k, r, col);
      P.disc(0, 0.36 * k, Math.max(1, 0.09 * k), col);
    }, false);
  }
  /** An ellipse's edge as runs of art pixels (rx, ry outside, th thick): two runs a row where it is hollow. */
  function ringRuns(rx, ry, th) {
    const L = [], ix = rx - th, iy = ry - th;
    for (let j = -Math.ceil(ry); j < Math.ceil(ry); j++) {
      const y = j + 0.5, o = 1 - (y / ry) ** 2; if (o <= 0) continue;
      const xo = Math.round(rx * Math.sqrt(o)), ii = ix > 0 && iy > 0 ? 1 - (y / iy) ** 2 : -1, xi = ii > 0 ? Math.round(ix * Math.sqrt(ii)) : 0;
      if (xi > 0 && xo > xi) L.push(-xo, j, xo - xi, xi, j, xo - xi);
      else if (xi <= 0 && xo > 0) L.push(-xo, j, 2 * xo);
    }
    return L;
  }
  function washRuns(ctx, q, L, col, a) { if (a <= 0) return; ctx.save(); ctx.globalAlpha *= Math.min(1, a); fillRuns(ctx, q, new Map([[col, L]])); ctx.restore(); }
  const step6 = (k) => Math.round(Math.max(0, Math.min(1, k)) * 6) / 6;   // a light brightens in six steps
  const MAP_PX = {
    /** The page: paper, the region's band top and bottom, a rule down each side and the fold down the middle. */
    paper(ctx, w, h, region) {
      const t = ctx.getTransform(), n = Math.max(1, Math.round(G * resOf(t))), W0 = Math.round(w * t.a), H0 = Math.round(h * t.d), aw = Math.ceil(W0 / n);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = MPC.paper; ctx.fillRect(0, 0, W0, H0);
      const band = bandPic(region || 'east', aw);
      let top = 0, bot = H0;
      if (band) { ctx.drawImage(band, 0, 0, aw * n, 11 * n); ctx.drawImage(band, 0, H0 - 11 * n, aw * n, 11 * n); top = 11 * n; bot = H0 - 11 * n; }
      ctx.fillStyle = MPC.rule; ctx.fillRect(3 * n, top, n, bot - top); ctx.fillRect(Math.floor(W0 / n - 4) * n, top, n, bot - top);
      ctx.fillStyle = MPC.fold; const fx = Math.round(W0 / 2 / n) * n;
      for (let y = top + 2 * n; y < bot - 2 * n; y += 4 * n) ctx.fillRect(fx, y, n, 2 * n);
      ctx.restore();
    },
    /** The town, s across; where its gate is (as art style M's). */
    town(ctx, x, y, s) {
      const q = pageAt(ctx, x, y), u = unitOf(s, q);
      blitAt(ctx, kept('town|' + u, () => townPic(u)), q.ox, q.oy, q.n);
      return { gateX: x, gateY: y - s * 0.36 };
    },
    /** A place: 'lit' (written into the book) its picture; else its outline, faint, and a question mark. */
    place(ctx, id, x, y, s, look) {
      const q = pageAt(ctx, x, y), u = unitOf(s, q), key = (id === 'wayglow' ? 'wood' : id === 'beckon' ? 'sea' : id === 'lerna' ? 'spring' : 'hill') + '|' + u;
      const c = kept(key, () => (id === 'wayglow' ? woodPic(u) : id === 'lerna' ? springPic(u) : hillPic(u, id === 'beckon')));
      if (look === 'lit') { blitAt(ctx, c, q.ox, q.oy, q.n); return; }
      blitAt(ctx, kept(key + '|faint', () => outlineOf(c, MPC.faint)), q.ox, q.oy, q.n);
      queryPx(ctx, x + s * 0.02, y - s * 0.12, s * 0.3, MPC.query);
    },
    /** A place nobody can reach yet: blank paper; pressed (dx), a faint question mark shakes there. */
    outline(ctx, x, y, s, dx) { if (dx) queryPx(ctx, x + dx, y, s * 0.3, MPC.dim); },
    /** By a place written into the book: its milestone. */
    fire(ctx, x, y, s, isLit) {
      if (!isLit) return;
      const q = pageAt(ctx, x, y), u = unitOf(s, q);
      blitAt(ctx, kept('stone|' + u, () => stonePic(u)), q.ox, q.oy, q.n);
    },
    /** The way from the town's gate to the chosen place: ink dashes walking along it (t; 0 holds them). */
    path(ctx, x0, y0, x1, y1, s, t) {
      const q = pageAt(ctx, x0, y0), T = ctx.getTransform(), mx = (x0 + x1) / 2 + (y1 - y0) * 0.12, my = (y0 + y1) / 2 - (x1 - x0) * 0.12;
      const n = Math.max(6, Math.round(Math.hypot(x1 - x0, y1 - y0) / Math.max(10, s / 9))), off = (((t * 0.6) % 1) + 1) % 1;
      const th = Math.max(1, Math.round(Math.max(1.8, s / 50) / q.k)), steps = Math.ceil((Math.hypot(x1 - x0, y1 - y0) * 1.3) / q.k) * 2, seen = new Set(), list = [];
      for (let i = 0; i <= steps; i++) {
        const v = i / steps, ph = (((v * n - off) % 1) + 1) % 1;
        if (ph >= 0.5) continue;
        const px = (1 - v) * (1 - v) * x0 + 2 * (1 - v) * v * mx + v * v * x1, py = (1 - v) * (1 - v) * y0 + 2 * (1 - v) * v * my + v * v * y1;
        const ii = Math.floor((T.a * px + T.c * py + T.e - q.ox) / q.n - th / 2 + 0.5), jj = Math.floor((T.b * px + T.d * py + T.f - q.oy) / q.n - th / 2 + 0.5);
        for (let a = 0; a < th; a++) for (let b = 0; b < th; b++) { const key = (ii + a) * 65536 + jj + b; if (!seen.has(key)) { seen.add(key); list.push(ii + a, jj + b, K); } }
      }
      dotsPx(ctx, q, list);
    },
    /** Light behind a place you can go to: ochre round cream, brighter and a little wider as k goes from 0 to 1. */
    glow(ctx, x, y, s, k) {
      const q = pageAt(ctx, x, y), kk = step6(k), r = (s * (0.6 + 0.1 * kk)) / q.k;
      washRuns(ctx, q, ringRuns(r, r, r), OCH, 0.5 * (0.18 + 0.22 * kk));
      washRuns(ctx, q, ringRuns(r * 0.6, r * 0.6, r), OCH, 0.18 + 0.22 * kk);
      washRuns(ctx, q, ringRuns(r * 0.3, r * 0.3, r), W, 0.5 + 0.4 * kk);
    },
    /** A band of light round a place you can go to: ochre, brighter and a little wider as k goes from 0 to 1. */
    halo(ctx, x, y, s, k) {
      const q = pageAt(ctx, x, y), kk = step6(k), r = (s * (0.54 + 0.12 * kk)) / q.k, w = (s * 0.14) / q.k, a = 0.1 + 0.6 * kk;
      washRuns(ctx, q, ringRuns(r + w * 0.75, r + w * 0.75, w * 1.5), OCH, a * 0.45);
      washRuns(ctx, q, ringRuns(r + w * 0.33, r + w * 0.33, w * 0.66), OCH, a * 0.7);
    },
    /** With reduced motion, a place you can go to is framed instead: an ochre band edged in ink. */
    frame(ctx, x, y, s) {
      const q = pageAt(ctx, x, y), rx = (s * 0.6) / q.k, ry = (s * 0.5) / q.k;
      washRuns(ctx, q, ringRuns(rx + 1.5, ry + 1.5, 3), K, 1);
      washRuns(ctx, q, ringRuns(rx + 0.5, ry + 0.5, 1), OCH, 1);
    },
    /** The chosen place: a slowly turning ring of blue dashes on a cream edge. */
    ring(ctx, x, y, r, t) {
      const q = pageAt(ctx, x, y), R0 = r / q.k + 1, n = 14, turn = t * 0.5, list = [], B = MAT['q.blue'][1];
      ringPx(R0, R0, 2, (i, j, a) => { const v = ((((a - turn) / TAU) * n) % 1 + 1) % 1; list.push(i, j, v < 0.6 ? B : W); });
      dotsPx(ctx, q, list);
    },
  };
  const bands = new Map();
  /** A region's band w art pixels long, as a picture (kept); null for a region with no band yet. */
  function bandPic(region, w) {
    const key = region + '|' + w;
    if (bands.has(key)) return bands.get(key);
    let c = canvasOf(w, 11);
    if (!frame(c.getContext('2d'), 0, 0, w, region)) c = null;
    if (bands.size > 16) bands.clear();
    bands.set(key, c);
    return c;
  }
  // <palette-checked>
  const HOLE_IN = C('paper', 'key', 0.12);
  // </palette-checked>
  /**
   * A piece's hole (plan.md 2.9, never colour alone), N art pixels across: empty, a ring of ink dashes
   * round a sunk middle; full, a whole ink ring round cream (the charm's picture goes over it). An address.
   */
  function holeURL(N, full) {
    const c = canvasOf(N, N), g = c.getContext('2d'), r = N / 2, n = N < 12 ? 8 : 12;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x + 0.5 - r, dy = y + 0.5 - r, d = Math.hypot(dx, dy);
      if (d > r) continue;
      let col = full ? W : HOLE_IN;
      if (d > r - 1.1) col = full || Math.floor(((Math.atan2(dy, dx) / TAU + 1) % 1) * n * 2) % 2 === 0 ? K : null;
      if (!col) continue;
      g.fillStyle = col; g.fillRect(x, y, 1, 1);
    }
    return c.toDataURL('image/png');
  }
  /** The band for a page of the book (CSS): 40 art pixels (both patterns repeat in it), as an address. */
  const bandURL = (region) => { const c = bandPic(region, 40); return c ? c.toDataURL('image/png') : ''; };

  // ---------------------------------------------------------------- the run's own marks (game.js: what it drew with arcs)
  // On the run's grid like the effects: a chest's ring, the ring under an elite (ochre) or a boss (lilac), the
  // elite's warm light, the reach you pick things up in, the light of a heal, the small shield round you, the
  // badge that points at a chest or the boss off the screen, the stick under your thumb. No blur: rings are
  // whole art pixels, lights are washes in steps.
  // <palette-checked>
  const MKC = { chest: OCH, elite: OCH, boss: MAT['q.lilac'][2], glow: OCH, reach: W, heal: W, shield: K, shieldIn: W, badge: W, stick: W, knob: C('blue') };
  // </palette-checked>
  /** A ring of dashes r game px round the grid point, th art pixels thick: n dashes, each `on` of its share. */
  function dashRing(ctx, q, r, th, n, on, col, turn) {
    const R = Math.max(1, Math.round(r / q.k)), list = [];
    ringPx(R, R, th, (i, j, a) => { const v = ((((a - (turn || 0)) / TAU) * n) % 1 + 1) % 1; if (v < on) list.push(i, j, col); });
    dotsPx(ctx, q, list);
  }
  const MARKS = {
    /** A chest: an ochre ring of dashes that swells and shrinks a little (r game px). */
    chest(ctx, x, y, r) { const q = gridAt(ctx, x, y); dashRing(ctx, q, r, 1, Math.max(8, Math.round((TAU * r) / 11)), 6 / 11, MKC.chest); },
    /** The ring under an elite (ochre, dashes 8 on 6) or a boss (lilac, 14 on 8, thicker). */
    big(ctx, x, y, r, boss) {
      const q = gridAt(ctx, x, y), per = boss ? 22 : 14;
      dashRing(ctx, q, r, boss ? 2 : 1.5, Math.max(8, Math.round((TAU * r) / per)), (boss ? 14 : 8) / per, boss ? MKC.boss : MKC.elite);
    },
    /** An elite's warm light on the ground under it, out to R game px: two steps of ochre seen through. */
    glow(ctx, x, y, R) { const q = gridAt(ctx, x, y), r = R / q.k; washEll(ctx, q, r, r, MKC.glow, 0.13); washEll(ctx, q, r * 0.6, r * 0.6, MKC.glow, 0.15); },
    /** The reach you pick things up in: a dotted cream ring, barely there. */
    reach(ctx, x, y, r) { const q = gridAt(ctx, x, y); ctx.save(); ctx.globalAlpha *= 0.12; dashRing(ctx, q, r, 1, Math.max(8, Math.round((TAU * r) / 12)), 1 / 3, MKC.reach); ctx.restore(); },
    /** A heal's light round you (a: how much is left, 0..1): cream in three steps. */
    heal(ctx, x, y, R, a) { const q = gridAt(ctx, x, y), r = R / q.k; for (const k of [1, 0.66, 0.33]) washEll(ctx, q, r * k, r * k, MKC.heal, a * 0.33); },
    /** The small shield: an ink ring th art pixels thick (thinner as it is used up) and a cream line inside it; a: the ink's strength. */
    shield(ctx, x, y, r, th, a) {
      const q = gridAt(ctx, x, y), R = Math.max(2, Math.round(r / q.k)), ink = [], cream = [];
      ringPx(R, R, th, (i, j) => ink.push(i, j, MKC.shield));
      ringPx(R - th, R - th, 1, (i, j) => cream.push(i, j, MKC.shieldIn));
      ctx.save(); ctx.globalAlpha *= a; dotsPx(ctx, q, ink); ctx.globalAlpha = 0.7; dotsPx(ctx, q, cream); ctx.restore();
    },
    /** The badge at the screen's edge pointing (a) at a chest (ochre) or the boss (persimmon: it hurts): a cream disc, a point. */
    pointer(ctx, x, y, a, r, tip, boss) {
      const q = gridAt(ctx, x, y), R = r / q.k, T = (r + tip) / q.k, c = Math.cos(a), s = Math.sin(a), w = R * 0.62, col = boss ? PER : OCH;
      paintPx(ctx, q, T + 2, T + 2, (P) => {
        P.poly([[c * T, s * T], [c * R * 0.5 - s * w, s * R * 0.5 + c * w], [c * R * 0.5 + s * w, s * R * 0.5 - c * w]], col);
        P.disc(0, 0, R, boss ? col : K);
        P.disc(0, 0, R - (boss ? 1.6 : 1), MKC.badge);
      }, true);
    },
    /** The stick under your thumb: a faint cream ring and its knob (blue) where you hold it. */
    stick(ctx, x0, y0, R, kx, ky, kr) {
      const q = gridAt(ctx, x0, y0), r = R / q.k;
      washRuns(ctx, q, ringRuns(r, r, r), MKC.stick, 0.06);
      washRuns(ctx, q, ringRuns(r, r, 1), MKC.stick, 0.28);
      const k = gridAt(ctx, kx, ky), rk = kr / k.k;
      washRuns(ctx, k, ringRuns(rk, rk, rk), MKC.knob, 0.5);
    },
  };

  // ---------------------------------------------------------------- switching the game's art over
  // what was still handed to art style M while the pixel art is on (PixelArt.wood): pictures, things drawn, things painted
  // ahead. The other jobs' effects are not recorded: they stay M's until those jobs can be played
  const wood = new Set();
  const M = { draw: WA.draw, ground: WA.ground, townFloor: WA.townFloor, townWall: WA.townWall, warm: WA.warm, icon: WA.icon, iconURL: WA.iconURL, warmIcons: WA.warmIcons };
  const JA = root.JobArt, SA = root.StageArt, MJ = JA ? { iconURL: JA.iconURL } : null;
  // the effects that are WorldArt's, the Swordsman's (JobArt's) and the field's (StageArt's); the other jobs' stay art style M
  const WORLD_FX = ['slash', 'puff', 'heal', 'boom', 'flood', 'shot', 'fruit', 'arrow'], JOB_FX = ['wave', 'slam', 'whirl', 'cry', 'call', 'called', 'daze', 'cut', 'rain', 'rainGround', 'caltrop', 'gale'];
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
          if (PEOPLE[code]) {
            for (const anim in PEOPLE[code]) for (let f = 0; f < WA.frames(code, anim).frames; f++) {
              queue.push([code, { anim: anim, frame: f, facing: facing, look: look, gear: gear }]);
              // a cut, a hurt or a whirl while running has the running legs under it: each step its own picture
              if (anim !== 'idle' && anim !== 'walk') for (let st = 0; st < 8; st++) legs.push([code, { anim: anim, frame: f, step: st, facing: facing, look: look, gear: gear }]);
            }
          }
          else if (code === 'light') { for (let tier = 0; tier < 3; tier++) for (let f = 0; f < 8; f++) queue.push([code, { tier: tier, frame: f }]); }
          else if (code === 'hydra') { for (const heads of [3, 5, 7, 9]) for (let f = 0; f < 8; f++) { queue.push([code, { heads: heads, frame: f, facing: facing }]); legs.push([code, { heads: heads, frame: f, facing: facing, flash: true }]); } }   // it grows two heads each time it comes up
          else {
            for (let f = 0; f < 8; f++) queue.push([code, { frame: f, facing: facing }]);
            // a beast hit shows cream over it for a moment: those frames too (12/12: all of the 200 s run's live paints)
            if (code !== 'crate' && code !== 'gate' && code !== 'library') for (let f = 0; f < 8; f++) legs.push([code, { frame: f, facing: facing, flash: true }]);
          }
        }
      }
      for (let cy = -3; cy < 3; cy++) for (let cx = -4; cx < 4; cx++) queue.push(['@', codes.includes('hydra') ? 'lerna' : place, cx, cy]);
      for (const q of fxWarm()) queue.push(['#'].concat(q));   // the effects that are things
      queue = queue.concat(legs);   // last: a run starts walking, the fight comes a few seconds later
      const rest = codes.filter((c) => FEET[c] == null);
      for (const c of rest) wood.add('warm:' + c);
      mDone = rest.length ? M.warm.call(WA, rest, 0, o) : true;
    }
    while (queue.length && now() < end) { const q = queue.shift(); if (q[0] === '@') chunk(q[1], q[2], q[3]); else if (q[0] === '#') fxPic(q[1], q[2], q[3]); else sprite(q[0], q[1]); }
    if (!queue.length && mDone !== true) mDone = M.warm.call(WA, null, Math.max(0, end - now()));
    return !queue.length && mDone === true;
  }
  function install() {
    WA.draw = function (ctx, code, x, y, o) { if (FEET[code] != null) return draw(ctx, code, x, y, o); wood.add('draw:' + code); return M.draw.call(WA, ctx, code, x, y, o); };
    WA.ground = ground; WA.townFloor = townFloor; WA.townWall = townWall; WA.warm = warm;
    WA.icon = icon; WA.iconURL = iconURL; WA.warmIcons = warmIcons;
    for (const k of WORLD_FX) WA.fx[k] = FX[k];
    if (JA) { JA.iconURL = (code, px, res) => { if (ICONP[code]) return iconURL(code, px, res); wood.add('job:' + code); return MJ.iconURL.call(JA, code, px, res); }; for (const k of JOB_FX) JA.fx[k] = FX[k]; }
    if (SA) { Object.assign(SA.fx, FX_STAGE); if (SA.map) Object.assign(SA.map, MAP_PX); }
    // the pages (style.css .art-pixel): the bands of the book's pages, the end page and the map's card, the gear's empty holes
    const de = root.document && root.document.documentElement;
    if (de && de.classList) {
      de.classList.add('art-pixel');
      for (const r of ['east', 'west']) de.style.setProperty('--band-' + r, 'url("' + bandURL(r) + '")');
      for (const [k, N, full] of [['hole', 9, false], ['hole-full', 9, true], ['hole-big', 18, false], ['hole-big-full', 18, true]]) de.style.setProperty('--pic-' + k, 'url("' + holeURL(N, full) + '")');
    }
    api.on = true;
  }
  let asked = false;
  try { asked = new URLSearchParams(root.location.search).get('art') === 'pixel'; } catch (e) { asked = false; }

  const api = { on: false, GRID: G, CODES: CODES, FEET: FEET, TWIN: TWIN, draw: draw, ground: ground, townFloor: townFloor, townWall: townWall, frame: frame, sprite: sprite, flowerSpots: flowerSpots,
    icon: icon, iconPic: iconPic, iconURL: iconURL, ICONS: ICON_CODES.concat(Object.keys(HEAD), [...ICON_BEAST]), fx: FX, stageFx: FX_STAGE, mapArt: MAP_PX, marks: MARKS, bandURL: bandURL, wood: () => [...wood], clash: () => clash.concat([...owned].filter(([k, r]) => MAT[k] !== r).map(([k]) => k + ' (taken over later)')),
    colours: () => [...used].concat(NAMES.map((k) => GC[k])), stray: () => [...stray], cacheBytes: () => cacheBytes, install: install,
    /** How many pictures were painted (each one the first time it is drawn) and the first 400 of their keys; reset: start counting again. */
    made: (reset) => { const r = { n: made.n, keys: made.keys.slice() }; if (reset) { made.n = 0; made.keys.length = 0; } return r; } };
  root.PixelArt = api;
  if (asked) install();
})(typeof globalThis !== 'undefined' ? globalThis : this);
