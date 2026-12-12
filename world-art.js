/*
 * world-art.js: the new world's pictures, all drawn by code (owner, 12/6: "可以，開始換").
 * Block 1 (招搖山) is in art style M (art-bible.md): one pen for everything, its inks and line
 * widths in PALETTE, the regions marked <palette-checked> held to them by test-palette.mjs;
 * WorldArt.pen lends that pen to stage-art.js and job-art.js.
 *
 *   jobs      swordsman (the Swordsman, man and woman, in the pen; handed), lookout (the Archer on the
 *             same body, in the pen; handed); stargazer lamplighter dancer: seen from above at a
 *             slant, picture-book people about 4 heads tall
 *   monsters  招搖山's beasts in the pen (block1.md): whiteear = 狌狌, spurpig = 狸力, oxfin = 鯥,
 *             woodsplit = 旋龜, backeye = 猼訑 (elite), floodmoan = 長右 (boss); their small pictures are
 *             their heads
 *   pickups   light (an ink drop; tier 0 to 2), crate (a chest, from an elite)
 *   town      gate (the way out: posts, beams, a thatched roof)
 *   results   page (this mountain's page in the book, 長右 on it)
 *   ground    招搖山 over the West Sea, always day: WorldArt.ground; the town's plaza: townFloor,
 *             townWall
 *   effects   WorldArt.fx: the jobs' attacks, the boss's shot and flood, the chest's outcomes
 *   small     every attack, boost, crate prize, skill slot, card number and job, each piece of gear
 *             by itself and the slots' grey outlines, the sack an elite or the boss leaves, the
 *             interface's own (hud.*: the heart, the sun, the gear, the bundle, the small book...)
 *             (WorldArt.ICONS), and the world codes, as stickers 14 to 46 CSS px square: WorldArt.icon, iconURL
 *
 * Use (world units = CSS px at zoom 1; codes are the game's):
 *   WorldArt.setRes(r)                  device pixels per world unit (dpr * zoom), when it changes
 *   WorldArt.draw(ctx, code, x, y, o)   the thing standing at (x, y), the same point the old emoji
 *                                       sprites were centred on; o is optional:
 *     size   box in world units (default WorldArt.SIZE[code])
 *     t      seconds, for looping motion; phase 0..1 to keep a crowd out of step
 *     facing 1 right (default) or -1 left; legFacing: the legs' own way (the Archer shooting back as
 *            she runs turns only her upper half)
 *     anim   jobs: 'idle' 'walk' 'attack' 'hurt'; at = seconds since attack or hurt began
 *     flash  white hit flash          tier  light: 0 small, 1, 2 big
 *     look   jobs: { sex, face, hair, hairColor, skin } (char.js names; sex m or f, else the job's own)
 *     gear   jobs: { hand, body, head }, the look of each piece it has on (items.js BASES), or null
 *     head   jobs: true = the head alone, bare (the character maker's look choices)
 *     unarmed jobs: without the weapon
 *     (elder, nod and lines: the old opening's, still read by the other jobs' old painters; nothing
 *     passes them now, and they go when those jobs are redrawn in the pen)
 *     still  reduced motion: the clearest frame, no movement
 *     frame  a fixed frame number (sheets and tests)
 *   WorldArt.ground(ctx, x0, y0, w, h, o)  a run's ground under a world rectangle (the view): 招搖山's,
 *                                       or 迷穀林's forest floor with o.place 'wayglow'
 *   o.me = true                         two rings and four points under your own character
 *   WorldArt.reset()                    drop cached pictures
 *   WorldArt.warm(codes, ms)            paint every frame ahead (in the lobby); call again until true
 *   WorldArt.tick(ms)                   start of each screen frame: paint at most ms of new pictures,
 *                                       the rest show their resting frame until there is time
 *   WorldArt.fx.shot(ctx, x, y, a, r)   the boss's shot at (x, y) going at angle a, r its radius
 *   WorldArt.fx.fruit(ctx, x, y, a, r)  白猿's thrown fruit, the same way
 *   WorldArt.fx.flood(ctx, x, y, rx, t) the water 長右 calls up round its feet (a look; under it)
 *   WorldArt.fx.slash puff heal boom    the Swordsman's cut and the chest's outcomes (see each)
 *   WorldArt.townFloor(ctx, x0, y0, w, h) the plaza's trodden earth under a world rectangle
 *   WorldArt.townWall(ctx, x0, x1, top, foot, gateX, t) along the top of the plaza, from top down to
 *                                       its edge: the meadow, the way out through the gate, a row of
 *                                       stones (the gate itself is drawn after, as 'gate' at (gateX, foot))
 *   WorldArt.icon(ctx, code, x, y, s)   a small picture centred on (x, y), s world units square
 *   WorldArt.iconURL(code, s, res)      the same as an image address for the page (img src); res is
 *                                       device px per CSS px, default min(2, devicePixelRatio)
 *   WorldArt.warmIcons(pairs, ms)       make image addresses for [code, s] pairs ahead (in the lobby);
 *                                       call again until true
 * Every frame of a picture is drawn once at the current resolution and kept (64 MB, least
 * recently used dropped first), so a crowd costs one image copy each. Plain script, no DOM text.
 */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2, D = Math.PI / 180;
  const INK = '#2a1a10';                       // storybook ink: people and things
  const PRINT = '#1b2131', PRINT2 = '#3a5677';  // printer's ink and its second plate (the pierce icon's monster, the blank's edge)
  const CUT = '#ece4d0';                       // pale cut lines in that ink
  const DANGER = '#f08a2b';                    // elite and boss eyes (orange = look out)

  // ---------------------------------------------------------------- small helpers

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function rng(seed) {
    let s = (seed >>> 0) % 2147483647 || 1;
    return function () { s = (s * 16807) % 2147483647; return s / 2147483647; };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mod(a, n) { return ((a % n) + n) % n; }
  function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function circle(q, x, y, r) { q.moveTo(x + r, y); q.arc(x, y, r, 0, TAU); }
  function ell(q, x, y, rx, ry, a) { q.moveTo(x + Math.cos(a || 0) * rx, y + Math.sin(a || 0) * rx); q.ellipse(x, y, rx, ry, a || 0, 0, TAU); }
  function rot(p, a) { const c = Math.cos(a), s = Math.sin(a); return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }; }
  function on(o, dx, dy, a) { const r = rot({ x: dx, y: dy }, a); return { x: o.x + r.x, y: o.y + r.y }; }
  /** Paths drawn in a local frame: origin o, turned by a. */
  function local(o, a, fn) { return function (q) { q.save(); q.translate(o.x, o.y); q.rotate(a); fn(q); q.restore(); }; }

  /** Two-bone reach: the middle joint between a and b with bone lengths l1, l2; bend picks the side. */
  function reach(a, b, l1, l2, bend) {
    let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
    const max = (l1 + l2) * 0.999;
    if (d > max) { b = { x: a.x + (dx / d) * max, y: a.y + (dy / d) * max }; dx = b.x - a.x; dy = b.y - a.y; d = max; }
    const ca = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const ang = Math.atan2(dy, dx) + bend * Math.acos(ca);
    return { j: { x: a.x + Math.cos(ang) * l1, y: a.y + Math.sin(ang) * l1 }, b: b };
  }

  /** A smooth tube through points with a radius at each, round at both ends. */
  function tube(q, pts, rs) {
    const n = pts.length, L = [], R = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b.x - a.x, dy = b.y - a.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      L.push({ x: pts[i].x + dy * rs[i], y: pts[i].y - dx * rs[i] });
      R.push({ x: pts[i].x - dy * rs[i], y: pts[i].y + dx * rs[i] });
    }
    const cap = function (c, from, to, r) {
      const a0 = Math.atan2(from.y - c.y, from.x - c.x), a1 = Math.atan2(to.y - c.y, to.x - c.x);
      return [a0, a1, r];
    };
    q.moveTo(L[0].x, L[0].y);
    smooth(q, L);
    let e = cap(pts[n - 1], L[n - 1], R[n - 1], rs[n - 1]);
    q.arc(pts[n - 1].x, pts[n - 1].y, e[2], e[0], e[1], false);
    const RR = R.slice().reverse();
    smooth(q, RR);
    e = cap(pts[0], R[0], L[0], rs[0]);
    q.arc(pts[0].x, pts[0].y, e[2], e[0], e[1], false);
    q.closePath();
  }
  /** Through the points with soft corners (the path is already at the first point). */
  function smooth(q, P) {
    if (P.length < 3) { for (let i = 1; i < P.length; i++) q.lineTo(P[i].x, P[i].y); return; }
    for (let i = 1; i < P.length - 1; i++) q.quadraticCurveTo(P[i].x, P[i].y, (P[i].x + P[i + 1].x) / 2, (P[i].y + P[i + 1].y) / 2);
    q.lineTo(P[P.length - 1].x, P[P.length - 1].y);
  }

  function star4(q, x, y, r, w) {
    q.moveTo(x, y - r); q.lineTo(x + w, y - w); q.lineTo(x + r, y); q.lineTo(x + w, y + w);
    q.lineTo(x, y + r); q.lineTo(x - w, y + w); q.lineTo(x - r, y); q.lineTo(x - w, y - w); q.closePath();
  }
  function star5(q, x, y, r, ri, a) {
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? ri : r, b = (a || 0) - Math.PI / 2 + (i * Math.PI) / 5;
      const px = x + Math.cos(b) * rr, py = y + Math.sin(b) * rr;
      if (i) q.lineTo(px, py); else q.moveTo(px, py);
    }
    q.closePath();
  }

  // ================================================================ the pen (餘山: art-bible 0, M)
  // <palette-checked>
  // One pen for everything of the new world: a woodcut line and pale colour, a row of hatching on the
  // side away from the light (the light comes from the top left), the outlines of people and beasts
  // thicker. Widths are game px (CSS px at zoom 1) whatever the size of the thing. Colours come only
  // from PALETTE, or one of its inks over another at some alpha: test-palette.mjs blocks any other
  // colour written here, and art/tools/palette-check.mjs any other colour painted.
  const PALETTE = {
    inks: {
      key: '#26283a',   // 墨: every line
      paper: '#f5edd8', // 紙
      cream: '#fbf6ea', // 米白: the woman's coat, leg wraps, foam, panels, a blade
      ochre: '#e2b45e', // 黃: sand (at 30%), ink drops, flowers, the turtle's head, brass
      per: '#ea8a58',   // 柿: headband, sash, what hurts (always with spikes or dashes)
      pink: '#efb8a8',  // 粉: inside ears, blush, the spur pig
      green: '#9cc3a4', // 綠: grass (at 55%), leaves, the turtle's shell
      blue: '#86acd0',  // 藍: water, the man's coat, the ox fish
      lilac: '#c9b6d8', // 紫: the boss
      brown: '#c59a6e', // 棕: wood, bark, the whiteear's fur, the woman's trousers
      gray: '#bdb8b0',  // 灰: stones
      skin: '#efc29c',  // 膚
      hair: '#5a4e5e',  // 髮
    },
    // line widths (game px) by what is drawn
    px: { char: 2.0, mob: 2.0, boss: 2.3, ground: 1.4, ui: 1.8, detail: 0.9 },
    hatch: { gap: 3.2, w: 0.6, a: 0.55 },
  };
  const IK = PALETTE.inks;
  /** An ink at some alpha. */
  const inkA = (k, a) => (askInk(k, true), rgba(IK[k] || k, a));
  /** Ink a laid over ink b at alpha t, as one colour (on the line between the two). */
  function mixInk(a, b, t) {
    askInk(a, true); askInk(b, true);
    const A = parseInt((IK[a] || a).slice(1), 16), B = parseInt((IK[b] || b).slice(1), 16), m = (s) => Math.round(((B >> s) & 255) + (((A >> s) & 255) - ((B >> s) & 255)) * t);
    return 'rgb(' + m(16) + ',' + m(8) + ',' + m(0) + ')';
  }

  // test-palette.mjs only (pen.checkInks): told of every colour the pen is handed that is not an
  // ink, a see-through ink or two inks mixed. The game never sets it, so a slip never breaks a picture.
  let badInk = null;
  const INK_RGB = Object.values(PALETTE.inks).map((h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; });
  /** Whether (r, g, b) lies on the line between two inks (one over the other at some alpha). */
  function onInkLine(r, gr, b) {
    for (const A of INK_RGB) for (const B of INK_RGB) {
      const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = dx * dx + dy * dy + dz * dz;
      const t = L ? clamp(((r - A[0]) * dx + (gr - A[1]) * dy + (b - A[2]) * dz) / L, 0, 1) : 0;
      if (Math.hypot(r - A[0] - dx * t, gr - A[1] - dy * t, b - A[2] - dz * t) <= 1.5) return true;
    }
    return false;
  }
  function askInk(c, nameOnly) {
    if (!badInk) return;
    if (typeof c === 'string' && (IK[c] || Object.values(IK).includes(c.toLowerCase()))) return;
    const m = !nameOnly && typeof c === 'string' && /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(c);
    if (m && onInkLine(+m[1], +m[2], +m[3])) return;
    badInk(String(c));
  }

  // the pen paints at this resolution: device px per game px (a picture's res, or the screen's)
  let penRes = 1, penW = PALETTE.px.mob;
  function withPen(res, cls, fn) {
    const r0 = penRes, w0 = penW;
    penRes = res; penW = PALETTE.px[cls] || penW;
    try { return fn(); } finally { penRes = r0; penW = w0; }
  }
  /** Device px per local unit on g now. */
  function unitPx(g) { const t = g.getTransform(); return Math.sqrt(Math.abs(t.a * t.d - t.b * t.c)) || 1; }
  /** Game px as local units on g now. */
  const U = (g, px) => (px * penRes) / unitPx(g);
  /** -1 when g is mirrored (a figure facing left), so light and shadows stay put on the screen. */
  const side = (g) => (g.getTransform().a < 0 ? -1 : 1);
  function toLocal(g, dx, dy) { const t = g.getTransform(), det = t.a * t.d - t.b * t.c || 1; return [(t.d * dx - t.c * dy) / det, (-t.b * dx + t.a * dy) / det]; }

  function hash(i, seed) {
    let h = Math.imul(i | 0, 374761393) ^ Math.imul((seed | 0) + 1013, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967295;
  }
  function noise(x, seed) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, seed) * (1 - u) + hash(i + 1, seed) * u; }
  function noise2(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const h = (a, b) => hash(a * 7919 + b * 104729, seed);
    return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
  }
  function bbox(pts) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of pts) { if (p[0] < a) a = p[0]; if (p[1] < b) b = p[1]; if (p[0] > c) c = p[0]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; }
  function trace(g, pts, closed) { g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); if (closed) g.closePath(); }
  /** Points along a polyline every step. */
  function resample(pts, closed, step) {
    const P = closed ? pts.concat([pts[0]]) : pts, out = [P[0]];
    let carry = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let t = step - carry;
      while (t <= L) { out.push([a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L]); t += step; }
      carry = L - (t - step);
    }
    const last = P[P.length - 1], q = out[out.length - 1];
    if (Math.hypot(last[0] - q[0], last[1] - q[1]) > step * 0.3) out.push(last);
    return out;
  }
  function normals(pts) {
    const n = pts.length, N = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      N.push([-dy / l, dx / l]);
    }
    return N;
  }
  /** The pen's line: a stroke of changing width, thin where it starts and ends, a little uneven. */
  function penLine(g, pts, px, sd, col, wob) {
    if (!pts || pts.length < 2) return;
    if (col) askInk(col);
    let p = resample(pts, false, Math.max(U(g, 1.4), 1e-3));
    if (p.length < 2) p = pts;
    const amp = U(g, wob == null ? 0.22 : wob), wave = U(g, 13), N = normals(p);
    if (amp > 0) {
      let s = 0;
      p = p.map((q, i) => { if (i) s += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]); const d = (noise(s / wave, sd) * 2 - 1) * amp; return [q[0] + N[i][0] * d, q[1] + N[i][1] * d]; });
    }
    const w = U(g, px), n = p.length, M = normals(p), L = [], R = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), h = (w * (0.35 + 0.65 * Math.sin(Math.PI * t)) * (0.85 + 0.3 * noise(i * 0.15, sd)) + w * 0.08) / 2;
      L.push([p[i][0] + M[i][0] * h, p[i][1] + M[i][1] * h]); R.push([p[i][0] - M[i][0] * h, p[i][1] - M[i][1] * h]);
    }
    g.beginPath(); g.moveTo(L[0][0], L[0][1]);
    for (let i = 1; i < n; i++) g.lineTo(L[i][0], L[i][1]);
    for (let i = n - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]);
    g.closePath(); g.fillStyle = col || IK.key; g.fill();
  }
  /** A closed outline drawn as one stroke that runs a little past its start, so the pen's ends show. */
  function penLoop(g, pts, px, sd, col) { penLine(g, pts.concat([pts[0], pts[1]]), px, sd, col); }
  /** Hatching on the side away from the light: lines like / at a fixed gap on the screen. */
  function hatchSide(g, pts, k) {
    const b = bbox(pts), up = unitPx(g);
    if (Math.min(b[2] - b[0], b[3] - b[1]) * up < 6 * penRes) return;
    g.save(); g.beginPath(); trace(g, pts, true); g.clip();
    const D = Math.min(b[2] - b[0], b[3] - b[1]) * (k || 0.32) * up, v = toLocal(g, -0.55 * D, -0.85 * D);
    g.beginPath(); trace(g, pts, true); g.save(); g.translate(v[0], v[1]); trace(g, pts, true); g.restore(); g.clip('evenodd');
    const t = g.getTransform(), cs = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map((c) => [t.a * c[0] + t.c * c[1] + t.e, t.b * c[0] + t.d * c[1] + t.f]);
    const bb = bbox(cs), sp = PALETTE.hatch.gap * penRes, hh = bb[3] - bb[1];
    g.setTransform(1, 0, 0, 1, 0, 0); g.strokeStyle = inkA('key', PALETTE.hatch.a); g.lineWidth = PALETTE.hatch.w * penRes; g.beginPath();
    for (let x = Math.floor((bb[0] - hh) / sp) * sp; x < bb[2]; x += sp) { g.moveTo(x, bb[3]); g.lineTo(x + hh, bb[1]); }
    g.stroke();
    g.restore();
  }
  /** A shape: its colour, the hatching, the outline. o: { line: px (0 none), flat: no hatching, sd, hk: hatch depth } */
  function shp(g, pts, col, o) {
    o = o || NONE; askInk(col);
    g.beginPath(); trace(g, pts, true); g.fillStyle = IK[col] || col; g.fill();
    if (!o.flat) hatchSide(g, pts, o.hk);
    if (o.line !== 0) penLoop(g, pts, o.line || penW, o.sd || 5);
  }
  /** Catmull-Rom through control points, n samples a segment. */
  function spline(pts, closed, n) {
    const out = [], N = pts.length, get = (i) => (closed ? pts[(i + N) % N] : pts[Math.max(0, Math.min(N - 1, i))]);
    const segs = closed ? N : N - 1; n = n || 6;
    for (let i = 0; i < segs; i++) {
      const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    if (!closed) out.push(pts[N - 1]);
    return out;
  }
  const S2 = (p) => spline(p, true, 5);
  /** The outline round a bent bone (shoulder, elbow, wrist): w0 wide at the start to w1 at the end, round ends. */
  function bone(pts, w0, w1) {
    const b = spline(pts, false, 5), n = b.length, L = [], R = [];
    for (let i = 0; i < n; i++) {
      const a = b[Math.max(0, i - 1)], c = b[Math.min(n - 1, i + 1)], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1, w = (w0 + ((w1 - w0) * i) / (n - 1)) / 2;
      L.push([b[i][0] - (dy / l) * w, b[i][1] + (dx / l) * w]); R.push([b[i][0] + (dy / l) * w, b[i][1] - (dx / l) * w]);
    }
    const cap = (p, c, w) => { const a0 = Math.atan2(p[1] - c[1], p[0] - c[0]), out = []; for (let k = 1; k < 6; k++) { const a = a0 - (k / 6) * Math.PI; out.push([c[0] + Math.cos(a) * w, c[1] + Math.sin(a) * w]); } return out; };
    return L.concat(cap(L[n - 1], b[n - 1], w1 / 2), R.reverse(), cap(R[R.length - 1], b[0], w0 / 2));
  }
  /** Points round an ellipse. */
  function oval(x, y, rx, ry, n, a0, a1) { const p = []; n = n || 24; a0 = a0 || 0; a1 = a1 == null ? TAU : a1; for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / n; p.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]); } return p; }
  /** A lumpy closed blob. */
  function lump(cx, cy, rx, ry, seed, wob, n) {
    const pts = []; n = n || 32;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = 1 + (noise((i / n) * 6, seed) - 0.5) * (wob == null ? 0.3 : wob); pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]); }
    return pts;
  }
  function inkDot(g, x, y, r, col) { if (col) askInk(col); g.fillStyle = col || IK.key; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  /** Bean eyes: ink with a glint toward the light (top left on the screen). */
  function beanEye(g, x, y, rx, ry) {
    g.fillStyle = IK.key; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
    inkDot(g, x - side(g) * rx * 0.32, y - ry * 0.34, Math.min(rx, ry) * 0.36, IK.cream);
  }
  function blush(g, x, y, rx) { g.fillStyle = inkA('per', 0.3); g.beginPath(); g.ellipse(x, y, rx, rx * 0.55, 0, 0, TAU); g.fill(); }
  /** The shadow on the ground under something: a flat ellipse, a little to the lower right on the screen. */
  function footShadow(g, x, y, rx, ry, a) {
    g.fillStyle = inkA('key', a || 0.2); g.beginPath(); g.ellipse(x + side(g) * rx * 0.16, y + ry * 0.15, rx, ry, 0, 0, TAU); g.fill();
  }

  // the five marks (art-bible 0.6), all in the detail line
  const MK = {
    /** fur: n short ticks side by side, leaning along ang */
    fur(g, x, y, ang, len, n, sd, col) {
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * len * 0.45, x0 = x + nx * o, y0 = y + ny * o;
        penLine(g, [[x0, y0], [x0 + Math.cos(ang) * len * 0.55 + nx * len * 0.1, y0 + Math.sin(ang) * len * 0.55 + ny * len * 0.1], [x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len]], PALETTE.px.detail, sd + i, col, 0);
      }
    },
    /** scale: a small cup */
    scale(g, x, y, r, sd, col) { const p = []; for (let k = 0; k <= 6; k++) { const a = Math.PI * (0.12 + (0.76 * k) / 6); p.push([x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8]); } penLine(g, p, PALETTE.px.detail, sd, col, 0); },
    /** feather: a chevron pointing along ang */
    feather(g, x, y, ang, len, sd, col) { const a1 = ang + Math.PI - 0.55, a2 = ang + Math.PI + 0.55; penLine(g, [[x + Math.cos(a1) * len, y + Math.sin(a1) * len], [x, y], [x + Math.cos(a2) * len, y + Math.sin(a2) * len]], PALETTE.px.detail, sd, col, 0); },
    /** grass: three blades from one root */
    grass(g, x, y, h, sd, col, px) {
      const w = px || PALETTE.px.detail * 1.15;
      penLine(g, [[x - h * 0.05, y], [x - h * 0.22, y - h * 0.5], [x - h * 0.46, y - h * 0.82]], w, sd, col, 0);
      penLine(g, [[x, y], [x + h * 0.04, y - h * 0.6], [x - h * 0.02, y - h * 1.05]], w, sd + 1, col, 0);
      penLine(g, [[x + h * 0.05, y], [x + h * 0.25, y - h * 0.45], [x + h * 0.5, y - h * 0.7]], w, sd + 2, col, 0);
    },
    /** water: a crest that curls over at the end */
    water(g, x, y, len, sd, col, px) {
      const p = []; for (let k = 0; k <= 10; k++) { const t = k / 10; p.push([x + t * len * 0.8, y - Math.sin(t * Math.PI * 0.9) * len * 0.22]); }
      const cx = x + len * 0.8, cy = y - len * 0.13; for (let k = 1; k <= 7; k++) { const a = -Math.PI * 0.1 + (k / 7) * Math.PI * 1.25, r = len * 0.13 * (1 - k / 12); p.push([cx + Math.sin(a) * r, cy - Math.cos(a) * r + len * 0.1]); }
      penLine(g, p, px || PALETTE.px.detail, sd, col, 0);
    },
  };
  /** Dry brush (飛白): a wide stroke along an arc that breaks into white threads where the brush runs dry.
   *  Centre (x, y), radius r, from angle a0 to a1; w its width (game px); k 0..1 how far the brush has gone. */
  function dryBrush(g, x, y, r, a0, a1, w, k, alpha, sd, col) {
    const len = Math.abs(a1 - a0) * r, n = clamp(Math.ceil(len / U(g, 3)), 6, 90), W = U(g, w), hairs = 7, end = a0 + (a1 - a0) * clamp(k, 0, 1);
    if (col) askInk(col);
    g.save(); g.strokeStyle = col || IK.key; g.lineCap = 'round';
    for (let h = 0; h < hairs; h++) {
      const off = (h / (hairs - 1) - 0.5) * W, dry = 0.3 + 0.6 * hash(h, sd);
      g.globalAlpha = alpha * (0.6 + 0.4 * hash(h + 9, sd));
      for (const [t0, t1, th] of [[0, 0.45, 1], [0.45, 0.75, 0.7], [0.75, 1, 0.4]]) {
        g.lineWidth = (W / hairs) * 1.25 * th; g.beginPath();
        let pen = false;
        for (let i = Math.floor(t0 * n); i <= Math.ceil(t1 * n); i++) {
          const t = i / n, wet = t < dry || noise(t * 7 + h * 3.1, sd) > 0.5, a = a0 + (end - a0) * t, rr = r + off * (1 - 0.3 * t);
          const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
          if (!wet) { pen = false; continue; }
          if (pen) g.lineTo(px, py); else { g.moveTo(px, py); pen = true; }
        }
        g.stroke();
      }
    }
    g.restore();
  }
  /** You, in a crowd (art-bible 0.8): two rings on the ground under your feet and four points round
   *  them, in ink with a cream edge, so it reads by shape on any ground. Kept as a picture. */
  function meRing(ctx, x, y, rx) {
    const key = 'me|' + rx.toFixed(1) + '|' + curRes.toFixed(3), box = { x0: -rx * 1.3, y0: -rx * 0.6, x1: rx * 1.3, y1: rx * 0.6 };
    const pic = picture(key, box, 1, curRes, (g) => withPen(curRes, 'ui', () => {
      const ring = (k) => oval(0, 0, rx * k, rx * k * 0.34, 44).concat([[rx * k, 0]]);
      penLine(g, ring(1), PALETTE.px.ui * 1.6, 7, IK.cream, 0);
      penLine(g, ring(1), PALETTE.px.detail * 1.3, 8, null, 0);
      penLine(g, ring(0.8), PALETTE.px.detail * 1.2, 9, null, 0);
      for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const ox = Math.cos(a) * rx, oy = Math.sin(a) * rx * 0.34, nx = Math.sin(a), ny = -Math.cos(a);
        shp(g, [[ox * 1.18, oy * 1.18], [ox * 0.98 + nx * 3.2, oy * 0.98 + ny * 1.3], [ox * 0.98 - nx * 3.2, oy * 0.98 - ny * 1.3]], 'cream', { flat: true, line: PALETTE.px.detail * 1.2, sd: 11 + a });
      }
    }));
    ctx.drawImage(pic.c, x + pic.x0, y + pic.y0, pic.w, pic.h);
  }
  // </palette-checked>

  // ---------------------------------------------------------------- textures

  let paperTile = null;
  function paperGrain(g) {
    if (!paperTile) {
      paperTile = makeCanvas(128, 128);
      const q = paperTile.getContext('2d'), r = rng(9001);
      for (let i = 0; i < 2200; i++) {
        q.fillStyle = r() < 0.62 ? 'rgba(80,48,22,' + (0.1 + r() * 0.3).toFixed(2) + ')' : 'rgba(255,250,236,' + (0.2 + r() * 0.4).toFixed(2) + ')';
        q.fillRect(Math.floor(r() * 128), Math.floor(r() * 128), 1, 1);
      }
    }
    return g.createPattern(paperTile, 'repeat');
  }
  // ---------------------------------------------------------------- two ways to paint

  /** Watercolour: the shade colour, the base on top shifted toward the light (upper right), pigment at the rim. */
  function wash(g, path, col, S) {
    g.beginPath(); path(g); g.fillStyle = col[1]; g.fill();
    g.save();
    g.beginPath(); path(g); g.clip();
    g.save(); g.translate(S.sh, -S.sh * 0.8); g.beginPath(); path(g); g.fillStyle = col[0]; g.fill(); g.restore();
    g.lineWidth = S.il * 2.2; g.strokeStyle = rgba(col[1], 0.5); g.beginPath(); path(g); g.stroke();
    g.restore();
  }

  /**
   * Storybook: parts [{ path, col, fill, light, detail, ink, heavy, raw }] back to front. One heavy
   * outline around all of them (heavier on the shadow side), then each part washed and lined.
   * S.ink (a paper colour): lines only, every part filled with that paper (the opening's ink drawing).
   */
  function figure(g, list, S) {
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = INK;
    for (const o of [[0, 0], [-0.3 * S.lw, 0.42 * S.lw]]) {
      g.save(); g.translate(o[0], o[1]); g.lineWidth = S.lw * 2;
      for (const p of list) if (p.path && p.ink !== false && p.heavy !== false) { g.beginPath(); p.path(g); g.stroke(); }
      g.restore();
    }
    for (const p of list) {
      if (p.raw) { if (!S.ink) { g.save(); p.raw(g); g.restore(); } continue; }
      if (S.ink) { if (p.col || p.fill) { g.beginPath(); p.path(g); g.fillStyle = S.ink; g.fill(); } }
      else if (p.col) wash(g, p.path, p.col, S);
      else if (p.fill) { g.beginPath(); p.path(g); g.fillStyle = p.fill; g.fill(); }
      if (p.light && !S.ink) { g.save(); g.beginPath(); p.path(g); g.clip(); p.light(g); g.restore(); }
      if (p.ink !== false) { g.lineWidth = S.il; g.strokeStyle = INK; g.beginPath(); p.path(g); g.stroke(); }
      if (p.detail) { g.save(); g.lineWidth = S.il; g.strokeStyle = INK; g.fillStyle = INK; p.detail(g); g.restore(); }
    }
  }

  function groundShadow(g, x, y, rx, ry, a) {
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = 'rgba(14,18,28,' + (a || 0.3) + ')'; g.fill();
  }

  // ---------------------------------------------------------------- the picture cache

  const cache = new Map();
  let cacheBytes = 0;
  let CACHE_MAX = 64 * 1024 * 1024;
  let curRes = 1;

  function reset() { cache.clear(); cacheBytes = 0; landCells.clear(); plazaTiles.clear(); floorKey = ''; }
  function setRes(r) { curRes = r > 0 ? r : 1; }

  /** Line weights in design units, so on screen they stay about the same width at any size. */
  function styleFor(u) {
    return {
      u: u,
      lw: clamp(1.6 / u, 0.6, 7),    // the heavy outline: about 1.6 CSS px
      il: clamp(0.85 / u, 0.35, 3.5), // inner lines
      sh: clamp(1.4 / u, 0.5, 5),     // how far the light moves the wash
      cut: clamp(0.8 / u, 0.3, 3),    // cut lines in prints
      off: clamp(1.0 / u, 0.35, 3),   // second plate off register
    };
  }

  function picture(key, box, u, res, paint) {
    let p = cache.get(key);
    if (p) { cache.delete(key); cache.set(key, p); return p; }
    const k = u * res;
    const w = Math.max(1, Math.ceil((box.x1 - box.x0) * k)), h = Math.max(1, Math.ceil((box.y1 - box.y0) * k));
    const c = makeCanvas(w, h), g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, -box.x0 * k, -box.y0 * k);
    paint(g);
    p = { c: c, x0: box.x0 * u, y0: box.y0 * u, w: w / res, h: h / res };
    cache.set(key, p);
    cacheBytes += w * h * 4;
    while (cacheBytes > CACHE_MAX && cache.size > 1) {
      const first = cache.keys().next().value, v = cache.get(first);
      cache.delete(first); cacheBytes -= v.c.width * v.c.height * 4;
    }
    return p;
  }

  function finish(g, texture, alpha, flash, flashInk) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    if (texture) { g.globalAlpha = alpha; g.fillStyle = texture(g); g.fillRect(0, 0, g.canvas.width, g.canvas.height); }
    if (flash) { g.globalAlpha = flash; g.fillStyle = flashInk || '#ffffff'; g.fillRect(0, 0, g.canvas.width, g.canvas.height); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  // ================================================================ people (the four jobs)

  const SKINS = {
    fair: ['#ffe2cb', '#efb894', '#fff4e8'],
    tan: ['#efbc8a', '#cf8f5a', '#fad6ad'],
    deep: ['#b5784c', '#8a5333', '#d4996a'],
  };
  const HAIRS = {
    chestnut: ['#95532d', '#60311a', '#d79560'],
    sun: ['#f5c64f', '#c98b1f', '#fff1aa'],
    mint: ['#39b9a9', '#1e7e75', '#93e8dc'],
    berry: ['#e05a80', '#a13455', '#f9a7bd'],
    plum: ['#8b5bd8', '#5b37a0', '#c6a6f5'],
    silver: ['#dfe3ee', '#a3abc2', '#ffffff'],
  };
  const BRASS = ['#d6ad55', '#a47a26', '#f3dc98'];
  const STEEL = ['#c4cdd7', '#8592a0', '#eff4f8'];
  const WOOD = ['#a0703f', '#6c4625', '#cb9965'];
  const DARKWOOD = ['#6e4a2e', '#46301d', '#966844'];
  const LEATHER = ['#7c4b2a', '#512f19', '#a9724b'];
  const WHITE = ['#f6f2e8', '#cdc4b0', '#ffffff'];
  const PAPER = ['#efe3c4', '#cdb98d', '#fffaf0'];
  const GLASS = ['#ffe39a', '#f0b44a', '#fffbe6'];
  const DANCE = ['#ea6d4f', '#b4452f', '#ffb7a0']; // the dancer's persimmon

  const JOBS = {
    swordsman: {
      look: { sex: 'm', face: 'round', hair: 'short', hairColor: 'chestnut', skin: 'tan' },
      top: ['#7f9f57', '#56763a', '#b3cf86'], vest: LEATHER, neck: ['#d0663a', '#9c4424', '#f09a72'],
      legs: ['#a08a62', '#74613f', '#c9b58c'], boots: ['#6b4226', '#45291a', '#94603c'], rest: 28,
      hand: { x: 13.5, y: 11 },
    },
    lookout: {
      look: { sex: 'f', face: 'sharp', hair: 'ponytail', hairColor: 'sun', skin: 'fair' },
      top: WHITE, stripe: '#2f4f86', vest: ['#33507f', '#20365c', '#5f7fb3'], cap: ['#e0ad3e', '#a97b1d', '#f5d58a'],
      legs: ['#4c4f5c', '#32343f', '#727687'], boots: ['#5a3a24', '#3a2416', '#84593a'], rest: 25,
      hand: { x: 19, y: 9 }, front: true,
    },
    stargazer: {
      look: { sex: 'f', face: 'smile', hair: 'bob', hairColor: 'silver', skin: 'fair' },
      top: ['#6e4a9a', '#4a2f6c', '#9c79c8'], trim: ['#e0b84e', '#a9832a', '#f7e08e'],
      legs: ['#4a3d5c', '#2f263c', '#6c5c82'], boots: ['#4a3426', '#2e2018', '#6e5040'], rest: 8,
      hand: { x: 16.5, y: 9 },
    },
    lamplighter: {
      look: { sex: 'm', face: 'round', hair: 'ponytail', hairColor: 'mint', skin: 'deep' }, // curls on a man (the review page's priest)
      top: ['#40505f', '#283440', '#677b8e'], neck: ['#f0a33a', '#b8741a', '#ffd08a'], cap: ['#3b3b42', '#24242a', '#61616b'],
      legs: ['#4a4036', '#2f2821', '#6e6152'], boots: ['#3e2a1c', '#281a10', '#5e4230'], rest: 16,
      hand: { x: 13.5, y: 11 },
    },
    // the fifth job (jobs.md 14, Shawn 12/6 evening: 「弄一個新角色 舞蹈家」): the open fan held out at the chest
    dancer: {
      look: { sex: 'f', face: 'round', hair: 'ponytail', hairColor: 'chestnut', skin: 'tan' },
      rest: 34, hand: { x: 16, y: 8 },
    },
  };

  // The masters (jobs.md), for the opening: the same clothes, older. Their hair colours stay
  // out of HAIRS, so the character maker never offers them.
  const OLD_GREY = ['#cdc9c2', '#948e85', '#f1eee8'];
  const OLD_WHITE = ['#eef0f3', '#b3b9c6', '#ffffff'];
  const ELDERS = {
    swordsman: { look: { sex: 'm', face: 'round', hair: 'short', skin: 'tan' }, hair: OLD_GREY, beard: 'full', tache: true },
    lookout: { look: { sex: 'm', face: 'sharp', hair: 'ponytail', skin: 'tan' }, hair: OLD_WHITE, beard: 'short' },
    stargazer: { look: { sex: 'f', face: 'smile', hair: 'bun', skin: 'fair' }, hair: OLD_WHITE },
    lamplighter: { look: { sex: 'm', face: 'round', hair: 'short', skin: 'deep' }, hair: OLD_WHITE, tache: true },
    dancer: { look: { sex: 'f', face: 'sharp', hair: 'bun', skin: 'deep' }, hair: OLD_GREY },
  };

  // Gear on a character (items.js BASES look): a set a place, from what its mountain has plenty of in
  // the old book. A weapon recolours the job's own weapon in the place's wood (招搖山's cassia, 迷穀林's
  // applewood, a deeper red); clothes recolour the top: 祝餘 grass woven into a cloak that also hangs
  // down the back, or 迷穀 bark beaten into cloth, its black grain across it (其狀如榖而黑理); a hat
  // sits on the hair and takes the job's own cap off: a gold circlet with a jade at the front, or a
  // crown of red gold with three points. 勒拿 (Lerna): the plane tree over its spring (Pausanias 2.37.4)
  // for the wood, and the frogs' own war gear in the Batrachomyomachia: beet leaves for a corslet,
  // snail shells for a helm (lines 162, 165), the leaf pale green with its red ribs across it.
  const CASSIA = ['#c98a4e', '#8f5a2b', '#e8b47e'];
  const PLANE = ['#d8c08c', '#a08850', '#f0e0b6'];
  const SNAIL = ['#dcb983', '#a07c4a', '#f3dfb8'];
  const APPLEWOOD = ['#b0533f', '#73301f', '#d9856c'];
  const BARK = ['#cdb48e', '#977d58', '#e8d8b8'];
  const GEAR = {
    cassia: { blade: CASSIA }, cassiaBow: { bow: CASSIA }, cassiaStaff: { staff: CASSIA }, cassiaLamp: { pole: CASSIA },
    apple: { blade: APPLEWOOD }, appleBow: { bow: APPLEWOOD }, appleStaff: { staff: APPLEWOOD }, appleLamp: { pole: APPLEWOOD },
    grasscloak: { top: ['#8fbf6e', '#5f8f45', '#bfe09f'], vest: ['#5f9a4a', '#3d6a2f', '#8fc47a'], cape: ['#76ad58', '#4b7d37', '#a6d488'] },
    barkcloth: { top: BARK, stripe: '#3d3227', vest: ['#a88a62', '#715a3c', '#cdb48e'],
      byJob: { lookout: { vest: ['#e0cfb0', '#ab9775', '#f3e9d6'] } } }, // the lookout is striped already: a pale vest shows the change
    goldjade: { hat: 'goldjade' },
    redgold: { hat: 'redgold' },
    plane: { blade: PLANE }, planeBow: { bow: PLANE }, planeStaff: { staff: PLANE }, planeLamp: { pole: PLANE },
    beetleaf: { top: ['#9cc77a', '#6a9550', '#c4e3a6'], stripe: '#a8434f', vest: ['#7fa860', '#557a3e', '#a9d08a'] },
    snailshell: { hat: 'snailshell' },
  };
  /** A whorl as points: from radius r0 out to r1 over the given turns (y squashed by sy). */
  function whorl(cx, cy, r0, r1, turns, sy) {
    const pts = [], n = Math.round(turns * 18);
    for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * TAU, r = r0 + (r1 - r0) * t; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy]); }
    return pts;
  }
  const GOLD = ['#e2b45e', '#a97b2c', '#f6dc9c'];
  const JADE = ['#8cc7a2', '#4f8f6a', '#c6ead2'];
  const RED_GOLD = ['#e08f5a', '#a2562c', '#f4c29a'];
  /** The looks a character has on, as GEAR entries: { hand, body, head } (each null when bare). */
  function gearOf(o) {
    const g = (o && o.gear) || {};
    return { hand: GEAR[g.hand] || null, body: GEAR[g.body] || null, head: GEAR[g.head] || null };
  }
  function gearKey(o) {
    const g = o && o.gear;
    return g ? '.g' + (g.hand || '') + '.' + (g.body || '') + '.' + (g.head || '') : '';
  }

  /** A hat in the head's frame (the head a circle of 19 round 0,0, the face toward +x, the hair's top near -23). */
  function hatParts(list, Hd, kind) {
    // the band round the head both hats share
    const band = (col) => list.push({ path: Hd((q) => { q.moveTo(-19.6, -3.6); q.quadraticCurveTo(-1, -17.6, 19.8, -8.6); q.lineTo(19.6, -4); q.quadraticCurveTo(-1, -12.6, -19.8, 1); q.closePath(); }), col: col });
    if (kind === 'goldjade') {
      // 金玉: a gold circlet, a low peak at the front and a round jade under it
      list.push({ path: Hd((q) => { q.moveTo(8.6, -11.2); q.quadraticCurveTo(12, -17.4, 13.6, -21.4); q.quadraticCurveTo(15.6, -16.6, 19.4, -10.2); q.closePath(); }), col: GOLD });
      band(GOLD);
      list.push({ path: Hd((q) => circle(q, 14, -9.6, 3.4)), col: JADE,
        detail: Hd((q) => { q.globalAlpha = 0.5; q.beginPath(); circle(q, 14, -9.6, 1.3); q.stroke(); q.globalAlpha = 1; }) });
    } else if (kind === 'redgold') {
      // 赤金: three points of red gold along the top, on its band, a bead at the front
      for (const f of [[-12.6, -20.6, 9], [-3.6, -23.6, 12], [6.4, -22.4, 10]]) {
        list.push({ path: Hd((q) => { q.moveTo(f[0] - 4.4, f[1] + 3); q.lineTo(f[0] + 0.2, f[1] - f[2]); q.lineTo(f[0] + 4.6, f[1] + 2); q.closePath(); }), col: RED_GOLD,
          detail: Hd((q) => { q.globalAlpha = 0.45; q.beginPath(); q.moveTo(f[0] + 0.2, f[1] - f[2] + 2.4); q.lineTo(f[0] + 0.2, f[1] + 1.4); q.stroke(); q.globalAlpha = 1; }) });
      }
      band(RED_GOLD);
      list.push({ path: Hd((q) => circle(q, 14.6, -8.6, 1.8)), col: GOLD });
    } else if (kind === 'snailshell') {
      // 蝸殼: a snail's shell over the crown, its whorl at the side, its lip over the brow
      const W = whorl(-3, -14.6, 1.2, 9.2, 2.2, 0.86);
      list.push({ path: Hd((q) => { q.moveTo(-20.2, -2.4); q.bezierCurveTo(-21.6, -20.6, -8.6, -28.6, 2.4, -27.4); q.bezierCurveTo(14.6, -26, 21.6, -17.6, 20.6, -7.4); q.quadraticCurveTo(0, -12.2, -20.2, -2.4); q.closePath(); }), col: SNAIL,
        detail: Hd((q) => { q.globalAlpha = 0.55; q.beginPath(); q.moveTo(W[0][0], W[0][1]); for (const p of W) q.lineTo(p[0], p[1]); q.stroke(); q.globalAlpha = 1; }) });
      band(SNAIL);
    }
  }

  /** The grass cloak down the back, in the body frame: from the shoulders to below the hips, a ragged hem. */
  function capePart(T, col) {
    return { path: T((q) => {
      q.moveTo(-9.6, -18.4); q.quadraticCurveTo(-15.6, -6, -15.4, 13.4);
      for (const p of [[-12.4, 9.6], [-9.6, 15.6], [-6.4, 10.4], [-3, 16.2], [0.4, 10.8], [3.6, 15], [6.6, 9.4]]) q.lineTo(p[0], p[1]);
      q.quadraticCurveTo(7.6, -6, 6.4, -18.4); q.closePath();
    }), col: col, detail: T((q) => { q.globalAlpha = 0.45; q.beginPath(); q.moveTo(-11, -8); q.quadraticCurveTo(-12, 2, -10.4, 10.4); q.moveTo(-4.6, -9); q.quadraticCurveTo(-5.2, 3, -3.4, 12.6); q.stroke(); q.globalAlpha = 1; }) };
  }

  /** Stripes across the top (the black grain of 迷穀皮衣), clipped to the body. */
  function stripesPart(T, hem, flare, colour) {
    const shape = bodyPath(hem, flare);
    return { raw: T((q) => {
      q.save(); q.beginPath(); shape(q); q.clip(); q.fillStyle = colour;
      for (let y = -15; y < hem; y += 4.6) { q.beginPath(); q.moveTo(-14, y); q.quadraticCurveTo(0, y + 1.4, 14, y - 0.4); q.lineTo(14, y + 1.8); q.quadraticCurveTo(0, y + 3.6, -14, y + 2.2); q.closePath(); q.fill(); }
      q.restore();
    }) };
  }
  const TOP_SHAPE = { swordsman: [4.6, 0.6], lookout: [3.2, 0.3], stargazer: [14.2, 3.4], lamplighter: [9.8, 2.4] };

  const JOB_ANIMS = {
    idle: { frames: 8, fps: 5, loop: true, still: 0 },
    walk: { frames: 8, fps: 10, loop: true, still: 2 },
    attack: { frames: 6, fps: 14, loop: false, still: 3, hit: 3 },
    hurt: { frames: 4, fps: 10, loop: false, still: 1 },
  };

  // attack keys per frame: [bob, lean, far hand x, y, weapon angle, near hand x, y, face, glow, in front, pull]
  const ATTACK = {
    swordsman: [
      [0.3, 0, 14, 5, 6, -13, 8, 'focus', 0, false, 0],
      [0.7, -4, 18.5, -3, 30, -12.5, 6.5, 'focus', 0, false, 0],
      [0.2, 6, 21, 3.5, 82, -13.5, 9, 'focus', 0, true, 0],
      [-0.5, 10, 19.5, 11, 118, -14, 10, 'focus', 0, true, 0],
      [-0.2, 8, 17.5, 14.5, 145, -14, 11, 'normal', 0, true, 0],
      [0, 4, 15, 12, 70, -13.5, 11.5, 'normal', 0, false, 0],
    ],
    lookout: [
      [0.2, 2, 20.5, 6.5, 30, 9, 6, 'focus', 0, true, 0.15],
      [0.4, 1, 22, 5.5, 33, 5.5, 4, 'focus', 0, true, 0.55],
      [0.4, 0, 23, 5, 35, 2, 3, 'focus', 0, true, 1],
      [0, 3, 23, 5, 35, -2.5, 1, 'focus', 0, true, 0],
      [0, 3, 21.5, 7, 30, -7, 5, 'normal', 0, true, 0],
      [0, 3, 20, 8.5, 27, -11.5, 10, 'normal', 0, true, 0],
    ],
    stargazer: [
      [0.2, 1, 15.5, 6, 2, -13, 7, 'focus', 0.75, false, 0],
      [0.6, -1, 17, -1, 0, -15, 1, 'focus', 0.95, false, 0],
      [0.4, 3, 19, -3, 14, -15.5, 0, 'focus', 1.1, false, 0],
      [0, 6, 21, 0, 28, -14.5, 3, 'focus', 1.4, true, 0],
      [0, 4, 18, 4, 16, -14, 7, 'normal', 1, false, 0],
      [0, 3, 16.5, 8, 10, -13.5, 10, 'normal', 0.75, false, 0],
    ],
    lamplighter: [
      [0.2, 2, 14, 6, 12, -10, 6, 'focus', 0.8, false, 0],
      [0.5, 0, 15, 0, 6, -9, 3, 'focus', 1, false, 0],
      [0.5, -1, 15.5, -3.5, 2, -8.5, 2, 'focus', 1.35, false, 0],
      [0.3, -1, 15.5, -3.5, 2, -8.5, 2, 'focus', 1.7, false, 0],
      [0, 1, 15, 2, 8, -10, 6, 'normal', 1.15, false, 0],
      [0, 3, 14, 8, 13, -12, 10, 'normal', 0.85, false, 0],
    ],
    // the fan up over the shoulder, then swept forward and down in front; the other arm opens out
    dancer: [
      [0.3, -2, 14, 3, -6, -15, 6, 'focus', 0, false, 0],
      [0.8, -5, 13, -3, -36, -16.5, 2, 'focus', 0, false, 0],
      [0.2, 4, 20, -1, 30, -16, 5, 'focus', 0, true, 0],
      [-0.4, 9, 22.5, 5, 85, -15, 8, 'focus', 0, true, 0],
      [-0.2, 6, 20, 9, 115, -15, 9, 'normal', 0, true, 0],
      [0, 3, 17, 8.5, 60, -15.5, 8, 'normal', 0, false, 0],
    ],
  };

  function jobPose(job, anim, f) {
    const J = JOBS[job];
    const P = {
      x: 0, bob: 0, lean: 3, tilt: 0, nf: { x: -5, lift: 0 }, ff: { x: 5.5, lift: 0 },
      nh: { x: -13.5, y: 12 }, fh: { x: J.hand.x, y: J.hand.y }, wa: J.rest, face: 'normal', hair: 0,
      glow: 0.55, front: !!J.front, pull: 0, flash: 0, star: false, sweat: false,
    };
    const n = JOB_ANIMS[anim].frames, p = (f / n) * TAU, s = Math.sin(p), c = Math.cos(p);
    if (anim === 'idle') {
      P.bob = s * 0.6; P.nh.y += s * 0.5; P.fh.y += s * 0.4; P.tilt = s * 1.4; P.wa += s * 1.2; P.hair = s * 1.2;
      if (f === 6) P.face = 'blink';
      P.glow = 0.5 + 0.08 * s;
      if (job === 'dancer') { P.x = s * 0.5; P.tilt = s * 2.2; P.wa += s * 5; P.nh = { x: -15.5, y: 9 + s * 0.5 }; }
    } else if (anim === 'walk') {
      P.lean = 6;
      P.nf = { x: -5 + 4.6 * s, lift: 3.2 * Math.max(0, c) };
      P.ff = { x: 5.5 - 4.6 * s, lift: 3.2 * Math.max(0, -c) };
      P.bob = 0.7 - 1.7 * Math.abs(c);
      P.nh.x -= 3.6 * s; P.nh.y += 0.5 * Math.abs(s);
      P.fh.x += 1.5 * s;
      P.wa += 3 * s; P.hair = -2.6 - 1.2 * Math.cos(p * 2); P.tilt = -1.5;
      if (job === 'dancer') { P.nf.lift *= 1.35; P.ff.lift *= 1.35; P.nh = { x: -16.5 - 1.5 * s, y: 6.5 + 0.6 * Math.abs(s) }; P.wa += 3 * s; }
    } else if (anim === 'attack') {
      const K = ATTACK[job][f];
      P.bob = K[0]; P.lean = K[1]; P.fh = { x: K[2], y: K[3] }; P.wa = K[4]; P.nh = { x: K[5], y: K[6] };
      P.face = K[7]; if (K[8]) P.glow = K[8]; P.front = K[9]; P.pull = K[10];
      P.hair = [-0.5, -1, 1.5, 2.5, 1.5, 0.5][f];
      P.star = job === 'stargazer' && f === 3;
    } else if (anim === 'hurt') {
      const K = [[-2.8, -10, 0.55], [-1.9, -7, 0.25], [-0.9, -3.5, 0], [0, -0.5, 0]][f];
      P.x = K[0]; P.lean = K[1]; P.flash = K[2];
      P.face = f < 3 ? 'hurt' : 'normal';
      P.nh = { x: -14.5, y: 8 }; P.fh = { x: J.hand.x - 0.5, y: J.hand.y - 3 }; P.wa = J.rest - 12;
      P.hair = [3, 2, 1, 0][f]; P.star = f === 0; P.sweat = f === 1 || f === 2;
    }
    return P;
  }

  function jobJoints(P) {
    const L = P.lean * D;
    const H = { x: P.x, y: 14.5 + P.bob };
    const N = on(H, 0, -18, L);
    const Sn = on(N, -9.2, 2.6, L), Sf = on(N, 8.4, 2.2, L);
    const ha = L * 0.6 + P.tilt * D;
    const head = on(N, 1.6, -17.6, ha);
    const Hn = { x: H.x - 4.2, y: H.y + 1 }, Hf = { x: H.x + 4.6, y: H.y + 0.6 };
    const Fn = { x: P.x * 0.4 + P.nf.x, y: 29.6 - P.nf.lift }, Ff = { x: P.x * 0.4 + P.ff.x, y: 28.9 - P.ff.lift };
    const kn = reach(Hn, Fn, 7.4, 7.4, -1), kf = reach(Hf, Ff, 7.4, 7.4, -1);
    const nh = { x: P.x + P.nh.x, y: P.nh.y + P.bob }, fh = { x: P.x + P.fh.x, y: P.fh.y + P.bob };
    const en = reach(Sn, nh, 7.6, 7.2, 1), ef = reach(Sf, fh, 7.6, 7.2, 1);
    return {
      L: L, H: H, N: N, Sn: Sn, Sf: Sf, head: head, ha: ha, Hn: Hn, Hf: Hf,
      Kn: kn.j, Fn: kn.b, Kf: kf.j, Ff: kf.b, En: en.j, nh: en.b, Ef: ef.j, fh: ef.b,
    };
  }

  // -------- the parts

  function bootPart(F, col) {
    return { path: (q) => { q.moveTo(F.x - 3.6, F.y - 1.2); q.quadraticCurveTo(F.x - 3.8, F.y + 1.9, F.x - 0.4, F.y + 1.9); q.lineTo(F.x + 3.6, F.y + 1.7); q.quadraticCurveTo(F.x + 5.6, F.y + 1.2, F.x + 4.6, F.y - 0.8); q.quadraticCurveTo(F.x + 2.6, F.y - 2.4, F.x + 0.4, F.y - 3.4); q.quadraticCurveTo(F.x - 3, F.y - 3.4, F.x - 3.6, F.y - 1.2); q.closePath(); }, col: col };
  }
  function legParts(list, J, Q, robe) {
    for (const side of [['Hf', 'Kf', 'Ff'], ['Hn', 'Kn', 'Fn']]) {
      const Hp = Q[side[0]], K = Q[side[1]], F = Q[side[2]];
      if (!robe) list.push({ path: (q) => tube(q, [Hp, K, { x: F.x, y: F.y - 1.6 }], [3.5, 3.1, 2.7]), col: J.legs });
      list.push(bootPart(F, J.boots));
    }
  }

  /** The body's outline, in the body frame (hips at 0, up is -y): shoulders down to a hem. */
  function bodyPath(hem, flare) {
    return function (q) {
      q.moveTo(-8.6, -17.6);
      q.quadraticCurveTo(-11.7, -14.4, -11.2, -8);
      q.quadraticCurveTo(-11 - flare, -1, -10.6 - flare, hem);
      q.quadraticCurveTo(0, hem + 1.8, 10.2 + flare * 0.8, hem - 0.4);
      q.quadraticCurveTo(10.6 + flare * 0.5, -1, 10.4, -8);
      q.quadraticCurveTo(10.2, -14.8, 7.6, -17.4);
      q.quadraticCurveTo(-0.5, -20.4, -8.6, -17.6);
      q.closePath();
    };
  }

  function torsoParts(list, job, J, P, Q) {
    const T = (fn) => local(Q.H, Q.L, fn);
    if (job === 'swordsman') {
      list.push({ path: T(bodyPath(4.6, 0.6)), col: J.top });
      list.push({ path: T((q) => { q.moveTo(-8.6, -17.6); q.quadraticCurveTo(-3.6, -18.8, -1, -15.8); q.lineTo(0.4, 4.8); q.quadraticCurveTo(-5.4, 5.6, -10.9, 4.8); q.quadraticCurveTo(-11.3, -1, -11.2, -8); q.quadraticCurveTo(-11.6, -14.4, -8.6, -17.6); q.closePath(); }), col: J.vest });
      list.push({ path: T((q) => { q.moveTo(7.6, -17.4); q.quadraticCurveTo(5.6, -18.2, 4.6, -15.6); q.lineTo(4.1, 4.4); q.quadraticCurveTo(7.6, 4.6, 10.6, 4); q.quadraticCurveTo(10.8, -1, 10.4, -8); q.quadraticCurveTo(10.2, -14.8, 7.6, -17.4); q.closePath(); }), col: J.vest });
      list.push({ path: T((q) => { q.moveTo(-11.1, -1.6); q.quadraticCurveTo(0, 0, 10.6, -2); q.lineTo(10.7, 1.4); q.quadraticCurveTo(0, 3.4, -11.1, 1.8); q.closePath(); }), col: DARKWOOD });
      list.push({ path: T((q) => q.rect(1.2, -2, 3.6, 3.8)), col: BRASS });
      list.push({ path: T((q) => { q.moveTo(-3.6, -17.2); q.quadraticCurveTo(1.6, -15.6, 7, -17.6); q.lineTo(3.4, -10.4); q.closePath(); }), col: J.neck, detail: T((q) => { q.beginPath(); circle(q, 2.2, -16.2, 1.4); q.stroke(); }) });
    } else if (job === 'lookout') {
      const shirt = bodyPath(3.2, 0.3);
      list.push({ path: T(shirt), col: J.top, detail: T((q) => {
        q.save(); q.beginPath(); shirt(q); q.clip(); q.fillStyle = J.stripe;
        for (const y of [-14.2, -9.4, -4.6, 0.2]) { q.beginPath(); q.moveTo(-13, y); q.quadraticCurveTo(0, y + 1.5, 13, y - 0.4); q.lineTo(13, y + 2); q.quadraticCurveTo(0, y + 3.9, -13, y + 2.4); q.closePath(); q.fill(); }
        q.restore();
      }) });
      list.push({ path: T((q) => { q.moveTo(-8.6, -17.6); q.quadraticCurveTo(-3.6, -18.8, -1.4, -15.6); q.lineTo(-0.6, -2.6); q.quadraticCurveTo(-5.8, -1.6, -11.2, -2.4); q.quadraticCurveTo(-11.5, -8, -11.2, -8); q.quadraticCurveTo(-11.6, -14.4, -8.6, -17.6); q.closePath(); }), col: J.vest });
      list.push({ path: T((q) => { q.moveTo(7.6, -17.4); q.quadraticCurveTo(5.8, -18.2, 4.9, -15.4); q.lineTo(4.4, -2.8); q.quadraticCurveTo(7.6, -2.6, 10.5, -3.2); q.quadraticCurveTo(10.6, -8, 10.4, -8); q.quadraticCurveTo(10.2, -14.8, 7.6, -17.4); q.closePath(); }), col: J.vest });
      // the quiver strap across the chest
      list.push({ path: T((q) => { q.moveTo(-7.6, -17.8); q.lineTo(-4.8, -18.4); q.lineTo(10.4, -1.4); q.lineTo(9.8, 1.6); q.closePath(); }), col: LEATHER });
      list.push({ path: T((q) => { q.moveTo(-10.9, 0.6); q.quadraticCurveTo(0, 2.2, 10.4, 0.2); q.lineTo(10.4, 3); q.quadraticCurveTo(0, 5, -10.8, 3.4); q.closePath(); }), col: DARKWOOD });
    } else if (job === 'stargazer') {
      const robe = bodyPath(14.2, 3.4);
      list.push({ path: T(robe), col: J.top, detail: T((q) => {
        q.fillStyle = J.trim[0];
        for (const s of [[-6.4, -9.6, 1.5], [6.2, 6.4, 1.3], [-5, 9.2, 1.2], [7, -7.4, 1.1]]) { q.beginPath(); star4(q, s[0], s[1], s[2] * 1.4, s[2] * 0.35); q.fill(); }
      }) });
      list.push({ path: T((q) => { q.moveTo(1.4, -17.6); q.quadraticCurveTo(2.8, -2, 3.2, 15.6); q.lineTo(5.6, 15.4); q.quadraticCurveTo(5, -2, 3.8, -17.8); q.closePath(); }), col: J.trim });
      list.push({ path: T((q) => { q.moveTo(-13.9, 12.8); q.quadraticCurveTo(0, 15.4, 12.9, 12.6); q.lineTo(12.9, 13.8); q.quadraticCurveTo(0, 16.7, -14, 14.2); q.closePath(); }), col: J.trim });
      list.push({ path: T((q) => { q.moveTo(-11.2, -2.2); q.quadraticCurveTo(0, -0.6, 10.6, -2.6); q.lineTo(10.7, 0.6); q.quadraticCurveTo(0, 2.6, -11.2, 1.2); q.closePath(); }), col: J.trim });
      list.push({ path: T((q) => { q.moveTo(-6.4, 0.6); q.quadraticCurveTo(-7.6, 4, -8.8, 8.6); q.lineTo(-6.2, 8.2); q.quadraticCurveTo(-5.4, 4.6, -4.2, 1.2); q.closePath(); }), col: J.trim });
    } else if (job === 'lamplighter') {
      const coat = bodyPath(9.8, 2.4);
      list.push({ path: T(coat), col: J.top, detail: T((q) => {
        q.beginPath(); q.moveTo(2.6, -14.4); q.quadraticCurveTo(3.2, -2, 3.6, 10.2); q.stroke();
        q.beginPath(); q.moveTo(-8.6, 3.4); q.lineTo(-4.4, 3.8); q.moveTo(6.4, 3.6); q.lineTo(9.6, 3.2); q.stroke();
      }) });
      for (const b of [[0.2, -9.6], [0.4, -4.6], [0.6, 0.4], [5.6, -9.8], [5.8, -4.8], [6, 0.2]]) list.push({ path: T((q) => circle(q, b[0], b[1], 0.95)), col: BRASS, heavy: false });
      // the scarf round the neck and its end over the near shoulder
      list.push({ path: T((q) => { q.moveTo(-6.4, -14.8); q.quadraticCurveTo(-9.4, -9, -8.4, -3); q.lineTo(-4.8, -3.4); q.quadraticCurveTo(-5.6, -9, -3, -14.4); q.closePath(); }), col: J.neck, detail: T((q) => { q.beginPath(); q.moveTo(-8.2, -4.4); q.lineTo(-5, -4.8); q.stroke(); }) });
      list.push({ path: T((q) => { q.moveTo(-8.4, -18.4); q.quadraticCurveTo(0, -21.2, 8.4, -18); q.lineTo(8, -14.2); q.quadraticCurveTo(0, -16.4, -8, -14.6); q.closePath(); }), col: J.neck });
    }
  }

  /** Things on the back, behind everything: the quiver, the hood, long hair. */
  function backParts(list, job, J, P, Q, look, hair) {
    const T = (fn) => local(Q.H, Q.L, fn);
    if (job === 'lookout') {
      const quiver = T((q) => { q.save(); q.translate(-9.4, -19); q.rotate(-0.42); q.moveTo(-3, -12); q.lineTo(3, -12); q.lineTo(3.4, 9); q.quadraticCurveTo(0, 10.6, -3.4, 9); q.closePath(); q.restore(); });
      const feathers = T((q) => { q.save(); q.translate(-9.4, -19); q.rotate(-0.42); for (const x of [-1.8, 0.4, 2.4]) { q.moveTo(x - 1, -12); q.quadraticCurveTo(x - 1.6, -17.6, x, -18.6); q.quadraticCurveTo(x + 1.4, -16.8, x + 1, -12); q.closePath(); } q.restore(); });
      list.push({ path: feathers, col: WHITE });
      list.push({ path: quiver, col: LEATHER, detail: T((q) => { q.save(); q.translate(-9.4, -19); q.rotate(-0.42); q.beginPath(); q.moveTo(-3, -9.5); q.lineTo(3, -9.5); q.moveTo(-3.2, 5); q.lineTo(3.3, 5); q.stroke(); q.restore(); }) });
    }
    const Hd = (fn) => local(Q.head, Q.ha, fn);
    if (look.hair === 'ponytail') {
      const sw = P.hair;
      list.push({ path: Hd((q) => tube(q, [{ x: -16.4, y: -12.6 }, { x: -22.4 + sw * 0.4, y: -7 }, { x: -25 + sw, y: 3 }, { x: -23 + sw * 1.4, y: 12.6 }], [3.3, 4.4, 3.8, 1.2])), col: hair, detail: Hd((q) => { q.beginPath(); q.moveTo(-22 + sw * 0.4, -5); q.quadraticCurveTo(-24 + sw, 3, -22.6 + sw * 1.2, 9.6); q.stroke(); }) });
    } else if (look.hair === 'bob') {
      list.push({ path: Hd((q) => { q.moveTo(-19.6, -8); q.quadraticCurveTo(-24.4, 5, -21, 14.8); q.quadraticCurveTo(-18.6, 17.6, -15.4, 15.2); q.quadraticCurveTo(-14.6, 18.2, -11.2, 16.4); q.lineTo(-8, 13); q.lineTo(15, 13); q.quadraticCurveTo(21, 4, 20, -8); q.closePath(); }), col: hair });
    } else if (look.hair === 'bun') {
      // the stargazer's master: silver hair up in a bun with a brass pin through it
      list.push({ path: Hd((q) => circle(q, -12.6, -18.6, 7.4)), col: hair, detail: Hd((q) => { q.beginPath(); q.arc(-12.6, -18.6, 4.2, Math.PI * 1.05, Math.PI * 1.75); q.stroke(); }) });
      list.push({ path: Hd((q) => { q.save(); q.translate(-12.6, -18.6); q.rotate(-0.5); q.rect(-11, -0.9, 22, 1.8); q.restore(); }), col: BRASS, heavy: false });
    }
  }

  function hairCap(q) {
    q.moveTo(-19.6, 6);
    q.bezierCurveTo(-23.6, -9, -14, -24.6, 1, -23.4);
    q.bezierCurveTo(14.6, -22.6, 22.6, -11.6, 20.6, 0.4);
    q.quadraticCurveTo(18.8, -3.4, 16.4, -6);
    q.quadraticCurveTo(16, -2.4, 13.6, -0.4);
    q.quadraticCurveTo(12.6, -5.2, 9.8, -7.4);
    q.quadraticCurveTo(9.2, -3.2, 6.6, -1.4);
    q.quadraticCurveTo(4.8, -6.2, 1.8, -7.8);
    q.quadraticCurveTo(0.8, -3.6, -2.2, -1.8);
    q.quadraticCurveTo(-4.4, -6.4, -8.4, -7);
    q.quadraticCurveTo(-10.8, -3.2, -12.8, -0.6);
    q.quadraticCurveTo(-13.8, 3, -13.6, 7.6);
    q.quadraticCurveTo(-16.6, 1.8, -19.6, 6);
    q.closePath();
  }

  // the masters' beards and moustache, in the head's frame (the face toward +x, the mouth at 3..7, 12)
  function beardFull(q) { q.moveTo(-13.2, 6.6); q.quadraticCurveTo(-11.6, 20, 1.6, 26.4); q.quadraticCurveTo(14.6, 22.6, 18.2, 8.8); q.quadraticCurveTo(13, 14.2, 7.8, 14.4); q.quadraticCurveTo(5.2, 16.4, 2.6, 14.4); q.quadraticCurveTo(-4.6, 14.6, -13.2, 6.6); q.closePath(); }
  function beardShort(q) { q.moveTo(-11.6, 9.6); q.quadraticCurveTo(-8.4, 19.4, 2.4, 21.6); q.quadraticCurveTo(13, 19.6, 16.6, 10.6); q.quadraticCurveTo(12.4, 14.6, 7.8, 14.6); q.quadraticCurveTo(5.2, 16.4, 2.6, 14.6); q.quadraticCurveTo(-4.4, 15, -11.6, 9.6); q.closePath(); }
  function beardLines(q) { q.globalAlpha = 0.55; q.beginPath(); q.moveTo(-6.4, 15.4); q.quadraticCurveTo(-4.4, 18.6, -1.4, 20.6); q.moveTo(4.6, 17.4); q.quadraticCurveTo(5.2, 19.2, 4.4, 20.8); q.moveTo(11, 15.8); q.quadraticCurveTo(11.2, 17.8, 9.8, 19.4); q.stroke(); q.globalAlpha = 1; }
  function tache(q) { q.moveTo(5.6, 9.4); q.quadraticCurveTo(1, 8.4, -1.8, 13.2); q.quadraticCurveTo(2, 12, 5.4, 11.6); q.quadraticCurveTo(8.8, 12, 12.4, 13.6); q.quadraticCurveTo(10.4, 8.4, 5.6, 9.4); q.closePath(); }
  function brows(q) {
    q.moveTo(-5, -0.4); q.quadraticCurveTo(-1.2, -4.4, 3.4, -2.6); q.quadraticCurveTo(-0.6, -1.6, -5, -0.4); q.closePath();
    q.moveTo(6.6, -2.4); q.quadraticCurveTo(10.6, -4.2, 13.8, -1.2); q.quadraticCurveTo(10.4, -2.2, 6.6, -2.4); q.closePath();
  }

  function headParts(list, job, J, P, Q, look, skin, hair, E, hat) {
    const Hd = (fn) => local(Q.head, Q.ha, fn);
    const kind = look.face, expr = P.face;
    list.push({ path: Hd((q) => circle(q, 0, 0, 19)), col: skin, detail: Hd(faceDetail(kind, expr)) });
    list.push({ path: Hd((q) => ell(q, -16.6, 4.6, 2.6, 3.6, 0)), col: skin, detail: Hd((q) => { q.beginPath(); q.arc(-16.4, 4.8, 1.4, Math.PI * 0.6, Math.PI * 1.5); q.stroke(); }) });
    list.push({ path: Hd(hairCap), col: hair, light: Hd((q) => { q.strokeStyle = rgba(hair[2], 0.9); q.lineWidth = 1.6; q.beginPath(); q.arc(2, -8, 13, -Math.PI * 0.72, -Math.PI * 0.42); q.stroke(); }),
      detail: Hd((q) => { q.beginPath(); q.moveTo(-1, -22.6); q.quadraticCurveTo(1.4, -15, 1.8, -8.4); q.stroke(); }) });
    if (look.hair === 'short' && job !== 'lookout' && job !== 'lamplighter' && !hat) {
      list.push({ path: Hd((q) => { q.moveTo(-1.4, -23); q.quadraticCurveTo(-0.6, -28.6, 4.6, -28.4); q.quadraticCurveTo(1.6, -26.6, 2.2, -23.2); q.closePath(); }), col: hair, heavy: true });
    }
    if (look.hair === 'bob') {
      // the lock on the face side curls in toward the chin and ends in two points
      list.push({ path: Hd((q) => { q.moveTo(17.6, -4); q.quadraticCurveTo(22, 5, 18.8, 13.6); q.quadraticCurveTo(17.4, 15.6, 15.4, 14.6); q.quadraticCurveTo(15.6, 16.6, 13.2, 15.4); q.quadraticCurveTo(16.6, 8, 15.4, -1.4); q.closePath(); }), col: hair });
      list.push({ path: Hd((q) => { q.moveTo(-19.4, 4); q.quadraticCurveTo(-21.4, 10.6, -18.2, 15.4); q.quadraticCurveTo(-16.6, 13, -15.4, 15.6); q.quadraticCurveTo(-14.8, 9, -14.4, 3); q.closePath(); }), col: hair });
    }
    if (look.hair === 'ponytail') list.push({ path: Hd((q) => ell(q, -16.6, -12.6, 2.2, 3, -0.5)), col: ['#c85f42', '#8e3d28', '#ec9a7a'] });
    if (hat) {
      hatParts(list, Hd, hat);
    } else if (job === 'lookout') {
      list.push({ path: Hd((q) => { q.moveTo(-20.6, 0.4); q.bezierCurveTo(-23.4, -14.6, -11.4, -27.6, 1, -27.2); q.bezierCurveTo(14.4, -27, 23, -15.4, 20.8, -3.2); q.quadraticCurveTo(0.4, -13.6, -20.6, 0.4); q.closePath(); }), col: J.cap,
        detail: Hd((q) => { q.beginPath(); for (const x of [-12, -6, 0, 6, 12]) { q.moveTo(x * 1.05, -24.6 + Math.abs(x) * 0.12); q.quadraticCurveTo(x * 1.2, -18, x * 1.25, -10.4 + Math.abs(x) * 0.2); } q.globalAlpha = 0.55; q.stroke(); q.globalAlpha = 1; }) });
      list.push({ path: Hd((q) => { q.moveTo(-21.4, 1); q.quadraticCurveTo(0.2, -12.4, 21.2, -2.4); q.lineTo(21, -7.6); q.quadraticCurveTo(0, -17.8, -21.6, -4.2); q.closePath(); }), col: [J.cap[1], '#7c5a14', J.cap[0]] });
    } else if (job === 'lamplighter') {
      // a flat cap: a soft crown that leans forward over a short brim
      list.push({ path: Hd((q) => { q.moveTo(15.2, -6.2); q.quadraticCurveTo(21.6, -7.8, 24.6, -5.2); q.quadraticCurveTo(21.6, -2.6, 15.8, -3.4); q.closePath(); }), col: [J.cap[1], '#18181c', J.cap[0]] });
      list.push({ path: Hd((q) => { q.moveTo(-20.8, -0.8); q.bezierCurveTo(-23.4, -12.8, -10.4, -22.4, 3.4, -22.2); q.bezierCurveTo(15.6, -22, 24.8, -15.4, 22.2, -8.4); q.quadraticCurveTo(19.4, -6.2, 15.6, -6.6); q.quadraticCurveTo(-1, -10.4, -20.8, -0.8); q.closePath(); }), col: J.cap,
        detail: Hd((q) => { q.beginPath(); q.moveTo(-4, -21.6); q.quadraticCurveTo(6, -15, 15.8, -10.6); q.stroke(); q.beginPath(); circle(q, 15.4, -10.8, 1.1); q.fill(); }) });
    } else if (job === 'stargazer') {
      list.push({ path: Hd((q) => star4(q, 12.2, -14.2, 3.6, 1)), col: BRASS });
    }
    if (E) {
      // a master: bushy brows, and the men a beard or a moustache, all in the hair's colour
      list.push({ path: Hd(brows), col: hair, heavy: false });
      if (E.beard) list.push({ path: Hd(E.beard === 'short' ? beardShort : beardFull), col: hair, detail: Hd(beardLines) });
      if (E.tache) list.push({ path: Hd(tache), col: hair, heavy: false });
    }
  }

  // the eyes as seen from slightly to the right: the near eye a little bigger
  const EYES = [[-0.6, 4.4, 2.75, 3.9, -1], [9.6, 4.1, 2.25, 3.6, 1]];
  function roundEye(g, x, y, rx, ry0, expr, k) {
    const ry = expr === 'focus' ? ry0 * 0.72 : ry0, cy = y + (ry0 - ry) * 0.6;
    g.beginPath(); g.ellipse(x, cy, rx, ry, 0, 0, TAU); g.fillStyle = '#3a2417'; g.fill();
    g.beginPath(); g.ellipse(x, cy + ry * 0.38, rx * 0.72, ry * 0.42, 0, 0, TAU); g.fillStyle = 'rgba(150,96,62,0.75)'; g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(x + rx * 0.22, cy - ry * 0.34, rx * 0.44, 0, TAU); g.fill();
    g.beginPath(); g.arc(x - rx * 0.3, cy + ry * 0.4, rx * 0.2, 0, TAU); g.fill();
    g.lineWidth = k * 1.3;
    g.beginPath(); g.ellipse(x, cy, rx + 0.4, ry + 0.3, 0, Math.PI * 1.08, Math.PI * 1.94); g.stroke();
  }
  function sharpEye(g, x, y, rx, ry0, out, expr, k) {
    const ry = (expr === 'focus' ? 0.56 : 0.78) * ry0, cy = y + 0.6;
    g.save();
    g.beginPath(); g.ellipse(x, cy, rx * 1.05, ry, 0, 0, TAU); g.clip();
    g.fillStyle = '#fffaf2'; g.fillRect(x - rx * 2, cy - ry * 2, rx * 4, ry * 4);
    g.beginPath(); g.ellipse(x + rx * 0.1, cy + ry * 0.08, rx * 0.7, ry * 1.05, 0, 0, TAU); g.fillStyle = '#3a2417'; g.fill();
    g.beginPath(); g.ellipse(x + rx * 0.1, cy + ry * 0.5, rx * 0.5, ry * 0.45, 0, 0, TAU); g.fillStyle = 'rgba(150,96,62,0.75)'; g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x + rx * 0.3, cy - ry * 0.3, rx * 0.26, 0, TAU); g.fill();
    g.restore();
    g.lineWidth = k * 1.6;
    g.beginPath();
    g.moveTo(x - out * rx * 1.05, cy + ry * 0.2);
    g.quadraticCurveTo(x - out * rx * 0.2, cy - ry * 1.5, x + out * rx * 1.0, cy - ry * 0.35);
    g.lineTo(x + out * rx * 1.45, cy - ry * 0.75);
    g.stroke();
  }
  function faceDetail(kind, expr) {
    return function (g) {
      const k = g.lineWidth;
      g.fillStyle = 'rgba(244,128,120,0.4)';
      g.beginPath(); g.ellipse(-6.8, 10.2, 3, 1.7, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(14.6, 9.6, 2.3, 1.5, 0, 0, TAU); g.fill();
      g.strokeStyle = INK; g.fillStyle = INK; g.lineCap = 'round';
      if (expr === 'hurt') {
        g.lineWidth = k * 1.5;
        g.beginPath(); g.moveTo(-2.8, 2.2); g.lineTo(0.8, 4.4); g.lineTo(-2.8, 6.6); g.stroke();
        g.beginPath(); g.moveTo(11.4, 2); g.lineTo(8.2, 4.2); g.lineTo(11.4, 6.4); g.stroke();
      } else if (expr === 'blink' || kind === 'smile') {
        g.lineWidth = k * (kind === 'smile' ? 1.5 : 1.3);
        for (const e of EYES) {
          g.beginPath();
          if (kind === 'smile' && expr !== 'blink') g.ellipse(e[0], e[1] + 1.6, e[2] * 0.95, e[3] * (expr === 'focus' ? 0.42 : 0.7), 0, Math.PI * 1.08, Math.PI * 1.92);
          else g.arc(e[0], e[1] + 0.6, e[2] * 0.95, Math.PI * 0.12, Math.PI * 0.88);
          g.stroke();
        }
      } else if (kind === 'sharp') {
        for (const e of EYES) sharpEye(g, e[0], e[1], e[2], e[3], e[4], expr, k);
      } else {
        for (const e of EYES) roundEye(g, e[0], e[1], e[2], e[3], expr, k);
      }
      g.lineWidth = k * 1.1;
      g.beginPath();
      if (expr === 'hurt') { g.ellipse(5.4, 12.6, 1.5, 1.2, 0, 0, TAU); g.fill(); }
      else if (expr === 'focus') { g.moveTo(3.8, 12.2); g.lineTo(6.8, 11.8); g.stroke(); }
      else { g.moveTo(3.4, 11.6); g.quadraticCurveTo(5.2, 13.5, 7, 11.4); g.stroke(); }
    };
  }

  /** The far arm with the weapon in its hand. */
  function weaponParts(list, job, J, P, Q, skin, bare, G) {
    G = G || {};
    const sleeve = job === 'swordsman' ? J.top : job === 'lookout' ? J.top : J.top;
    const fh = Q.fh, wa = P.wa * D;
    const W = (fn) => local(fh, wa, fn);
    if (job === 'stargazer') list.push(sleevePart(Q.Sf, Q.Ef, fh, sleeve, true, J.trim));
    else list.push(sleevePart(Q.Sf, Q.Ef, fh, sleeve, false, null, job === 'lookout' ? J.stripe : null));
    if (bare) { list.push({ path: (q) => circle(q, fh.x, fh.y, 2.6), col: skin }); return; }
    if (job === 'swordsman') {
      list.push({ path: W((q) => { q.moveTo(-3.7, -4.6); q.lineTo(-4.4, -23.6); q.quadraticCurveTo(-4.2, -29.6, 1.2, -31.8); q.lineTo(4.4, -27.2); q.lineTo(3.9, -4.6); q.closePath(); }), col: G.blade || STEEL,
        light: W((q) => { q.strokeStyle = 'rgba(255,255,255,0.85)'; q.lineWidth = 1.2; q.beginPath(); q.moveTo(2.6, -6); q.lineTo(2.9, -26.4); q.stroke(); }),
        detail: W((q) => { q.globalAlpha = 0.5; q.beginPath(); q.moveTo(-0.4, -7); q.lineTo(-0.6, -23); q.stroke(); q.globalAlpha = 1; }) });
      list.push({ path: W((q) => q.rect(-1.3, -3.4, 2.6, 7.6)), col: LEATHER });
      list.push({ path: W((q) => { q.moveTo(-5.8, -5.6); q.quadraticCurveTo(0, -3.6, 5.8, -5.6); q.lineTo(5.6, -3); q.quadraticCurveTo(0, -1.6, -5.6, -3); q.closePath(); }), col: BRASS });
      list.push({ path: W((q) => circle(q, 0, 5.4, 1.8)), col: BRASS });
    } else if (job === 'lookout') {
      // the bow: its back toward where you face, the string on your side
      const top = { x: -2.2, y: -27 }, bot = { x: -2.2, y: 24.6 };
      const bow = W((q) => {
        q.moveTo(top.x - 0.6, top.y); q.quadraticCurveTo(7.8, -14, 3.4, -2.8); q.lineTo(3.4, 2.8); q.quadraticCurveTo(7.8, 13.4, bot.x - 0.6, bot.y);
        q.lineTo(bot.x + 1.2, bot.y - 0.4); q.quadraticCurveTo(5.4, 12.6, 1.2, 2.8); q.lineTo(1.2, -2.8); q.quadraticCurveTo(5.4, -13.4, top.x + 1.2, top.y + 0.4); q.closePath();
      });
      const T0 = on(fh, top.x, top.y, wa), B0 = on(fh, bot.x, bot.y, wa);
      const nock = P.pull > 0 ? { x: Q.nh.x + 0.6, y: Q.nh.y - 0.4 } : { x: (T0.x + B0.x) / 2, y: (T0.y + B0.y) / 2 };
      list.push({ raw: (q) => { q.strokeStyle = rgba(INK, 0.9); q.lineWidth = 0.6; q.beginPath(); q.moveTo(T0.x, T0.y); q.lineTo(nock.x, nock.y); q.lineTo(B0.x, B0.y); q.stroke(); } });
      if (P.pull > 0) {
        const ax = fh.x - nock.x, ay = fh.y - nock.y, al = Math.hypot(ax, ay) || 1;
        const tip = { x: fh.x + (ax / al) * 8, y: fh.y + (ay / al) * 8 };
        list.push({ raw: (q) => {
          q.strokeStyle = WOOD[1]; q.lineWidth = 1.1; q.beginPath(); q.moveTo(nock.x, nock.y); q.lineTo(tip.x, tip.y); q.stroke();
          const a = Math.atan2(tip.y - nock.y, tip.x - nock.x);
          q.save(); q.translate(tip.x, tip.y); q.rotate(a);
          q.beginPath(); q.moveTo(2.6, 0); q.lineTo(-1.2, -1.6); q.lineTo(-1.2, 1.6); q.closePath(); q.fillStyle = STEEL[1]; q.fill();
          q.restore();
          q.save(); q.translate(nock.x, nock.y); q.rotate(a);
          q.beginPath(); q.moveTo(0, 0); q.lineTo(-2.2, -1.8); q.lineTo(3.4, -1.6); q.closePath(); q.moveTo(0, 0); q.lineTo(-2.2, 1.8); q.lineTo(3.4, 1.6); q.closePath(); q.fillStyle = WHITE[0]; q.fill();
          q.restore();
        } });
      }
      list.push({ path: bow, col: G.bow || WOOD });
      if (G.grip) list.push({ path: W((q) => { q.moveTo(2, 2.2); q.quadraticCurveTo(4.6, 6.4, 3, 11.4); q.lineTo(5.4, 10.2); q.quadraticCurveTo(6.6, 5.8, 3.6, 1.8); q.closePath(); }), col: G.grip, heavy: false });
      list.push({ path: W((q) => q.rect(0.9, -2.8, 2.8, 5.6)), col: G.grip || LEATHER, heavy: false });
    } else if (job === 'stargazer') {
      const A = on(fh, 0, -53, wa);
      if (G.branch) list.push({ path: W((q) => {
        q.moveTo(0.4, -40.4); q.quadraticCurveTo(5, -42.6, 5.8, -47.4); q.lineTo(3.6, -47.6); q.quadraticCurveTo(3.2, -44.4, -0.4, -42.6); q.closePath();
        q.moveTo(0.4, 9.2); q.quadraticCurveTo(5.2, 7, 6, 2.2); q.lineTo(3.8, 2); q.quadraticCurveTo(3.4, 5.2, -0.4, 7); q.closePath();
      }), col: G.branch });
      list.push({ path: W((q) => q.rect(-1.25, -46, 2.5, 62)), col: G.staff || WOOD });
      list.push({ raw: (q) => {
        const r = 11 + 9 * P.glow, gl = q.createRadialGradient(A.x, A.y, 1, A.x, A.y, r);
        gl.addColorStop(0, 'rgba(255,240,190,' + (0.55 * Math.min(1, P.glow)).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,230,160,0)');
        q.fillStyle = gl; q.beginPath(); circle(q, A.x, A.y, r); q.fill();
      } });
      const ring = (q) => { circle(q, A.x, A.y, 7.6); q.moveTo(A.x + 5.4, A.y); q.arc(A.x, A.y, 5.4, 0, TAU, true); };
      list.push({ path: (q) => circle(q, A.x, A.y - 9.2, 2), col: BRASS });
      list.push({ path: ring, col: BRASS, detail: (q) => {
        q.beginPath(); q.moveTo(A.x - 5.2, A.y); q.lineTo(A.x + 5.2, A.y); q.moveTo(A.x, A.y - 5.2); q.lineTo(A.x, A.y + 5.2); q.stroke();
        q.save(); q.translate(A.x, A.y); q.rotate(0.55); q.lineWidth *= 1.8; q.beginPath(); q.moveTo(-6.4, 0); q.lineTo(6.4, 0); q.stroke(); q.restore();
        q.beginPath(); star4(q, A.x, A.y, 2.8 + P.glow * 1.4, 0.8); q.fillStyle = '#fffbe6'; q.fill(); q.stroke();
      } });
    } else if (job === 'lamplighter') {
      const hook = on(fh, 6.8, -46.2, wa);
      const lamp = { x: hook.x, y: hook.y + 9.6 };
      list.push({ path: W((q) => q.rect(-1.15, -50, 2.3, 66)), col: G.pole || DARKWOOD });
      list.push({ path: W((q) => { q.moveTo(-1.1, -49); q.arc(3.4, -49.6, 4.5, Math.PI, 0, false); q.lineTo(7.9, -46.4); q.lineTo(5.7, -46.4); q.arc(3.4, -49.6, 2.3, 0, Math.PI, true); q.closePath(); }), col: BRASS });
      list.push({ raw: (q) => {
        const r = 13 + 11 * P.glow, gl = q.createRadialGradient(lamp.x, lamp.y, 1, lamp.x, lamp.y, r);
        gl.addColorStop(0, 'rgba(255,226,140,' + (0.6 * Math.min(1, P.glow)).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,214,110,0)');
        q.fillStyle = gl; q.beginPath(); circle(q, lamp.x, lamp.y, r); q.fill();
        q.strokeStyle = INK; q.lineWidth = 0.7; q.beginPath(); q.moveTo(hook.x, hook.y); q.lineTo(lamp.x, lamp.y - 5.4); q.stroke();
      } });
      list.push({ path: (q) => { q.moveTo(lamp.x - 3.6, lamp.y - 3.4); q.lineTo(lamp.x + 3.6, lamp.y - 3.4); q.lineTo(lamp.x + 3.1, lamp.y + 4.4); q.lineTo(lamp.x - 3.1, lamp.y + 4.4); q.closePath(); }, col: G.glass || GLASS,
        detail: (q) => { q.beginPath(); q.moveTo(lamp.x, lamp.y - 3.4); q.lineTo(lamp.x, lamp.y + 4.4); q.stroke(); } });
      list.push({ path: (q) => { q.moveTo(lamp.x - 4.4, lamp.y - 3.2); q.lineTo(lamp.x, lamp.y - 6.6); q.lineTo(lamp.x + 4.4, lamp.y - 3.2); q.closePath(); }, col: BRASS });
      list.push({ path: (q) => q.rect(lamp.x - 3.8, lamp.y + 4.2, 7.6, 1.8), col: BRASS });
    }
    list.push({ path: (q) => circle(q, fh.x, fh.y, 2.6), col: skin });
  }

  function sleevePart(S0, E, H, col, wide, trim, stripe) {
    const end = { x: H.x - (H.x - E.x) * 0.16, y: H.y - (H.y - E.y) * 0.16 };
    return {
      path: (q) => tube(q, [S0, E, end], wide ? [3.2, 3.1, 4.4] : [3.2, 2.9, 2.6]), col: col,
      detail: (trim || stripe) ? (q) => {
        if (trim) {
          const a = Math.atan2(end.y - E.y, end.x - E.x) + Math.PI / 2;
          q.save(); q.strokeStyle = trim[0]; q.lineWidth = 1.6; q.beginPath();
          q.moveTo(end.x + Math.cos(a) * 4.2 - (end.x - E.x) * 0.12, end.y + Math.sin(a) * 4.2 - (end.y - E.y) * 0.12);
          q.lineTo(end.x - Math.cos(a) * 4.2 - (end.x - E.x) * 0.12, end.y - Math.sin(a) * 4.2 - (end.y - E.y) * 0.12); q.stroke(); q.restore();
        }
        if (stripe) {
          q.save(); q.strokeStyle = stripe; q.lineWidth = 1.5; q.beginPath();
          for (const t of [0.3, 0.62]) { const p = { x: S0.x + (E.x - S0.x) * t * 1.6, y: S0.y + (E.y - S0.y) * t * 1.6 }; q.moveTo(p.x - 2.6, p.y - 0.6); q.lineTo(p.x + 2.6, p.y + 0.4); }
          q.stroke(); q.restore();
        }
      } : null,
    };
  }

  // the old swordsman's shield (jobs.md): every scratch a dark cut with a bright edge
  const SCRATCHES = [[-7.6, -5.4, -1.8, -9.6], [-9.2, 1.6, -3, -3.2], [1.8, 5.6, 8.4, -1.6], [-4.6, 7.6, 3.4, 9.8], [4.6, -8.8, 8.8, -4.4], [-8.2, 5.4, -5.4, 9.2], [-2.6, -1, 5.6, 2.6], [3.2, -3.6, 7.4, 1]];
  function scratches(q, c) {
    q.strokeStyle = rgba(INK, 0.75); q.beginPath();
    for (const s of SCRATCHES) { q.moveTo(c.x + s[0], c.y + s[1]); q.lineTo(c.x + s[2], c.y + s[3]); }
    q.stroke();
    q.strokeStyle = 'rgba(255,248,226,0.7)'; q.lineWidth *= 0.7; q.beginPath();
    for (const s of SCRATCHES) { q.moveTo(c.x + s[0] + 0.5, c.y + s[1] + 0.5); q.lineTo(c.x + s[2] + 0.5, c.y + s[3] + 0.5); }
    q.stroke();
  }

  function nearArmParts(list, job, J, P, Q, skin, elder) {
    if (job === 'stargazer') list.push(sleevePart(Q.Sn, Q.En, Q.nh, J.top, true, J.trim));
    else list.push(sleevePart(Q.Sn, Q.En, Q.nh, J.top, false, null, job === 'lookout' ? J.stripe : null));
    list.push({ path: (q) => circle(q, Q.nh.x, Q.nh.y, 2.6), col: skin });
    if (job === 'swordsman') {
      // the round shield with a compass on it, north up
      const c = { x: Q.nh.x - 0.4, y: Q.nh.y - 3 };
      list.push({ path: (q) => ell(q, c.x, c.y, 10.6, 11.6, 0), col: BRASS });
      list.push({ path: (q) => ell(q, c.x + 0.3, c.y - 0.2, 8.2, 9.2, 0), col: PAPER, detail: (q) => {
        q.beginPath(); star4(q, c.x + 0.3, c.y - 0.2, 7, 1.9); q.stroke();
        q.beginPath(); q.moveTo(c.x + 0.3, c.y - 7.2); q.lineTo(c.x + 2.2, c.y - 2.1); q.lineTo(c.x + 0.3, c.y - 0.2); q.lineTo(c.x - 1.6, c.y - 2.1); q.closePath(); q.fillStyle = JOBS.swordsman.neck[0]; q.fill(); q.stroke();
        q.beginPath(); q.moveTo(c.x + 0.3, c.y + 6.8); q.lineTo(c.x + 2.2, c.y + 1.7); q.lineTo(c.x + 0.3, c.y - 0.2); q.lineTo(c.x - 1.6, c.y + 1.7); q.closePath(); q.fillStyle = INK; q.fill();
        q.beginPath(); circle(q, c.x + 0.3, c.y - 0.2, 1.1); q.fillStyle = BRASS[0]; q.fill(); q.stroke();
      } });
      if (elder) list.push({ path: (q) => ell(q, c.x, c.y, 10.6, 11.6, 0), ink: false, heavy: false, detail: (q) => scratches(q, c) });
    }
  }

  // No longer drawn since 12/6 (the picture-book people below draw the jobs); its parts still draw
  // the bag's pieces alone, so this section goes when those are redrawn in the new style.
  function paintJob(job) {
    return function (g, S, anim, f, o) {
      const J = JOBS[job], E = o.elder ? ELDERS[job] : null;
      const look = Object.assign({}, J.look, E ? E.look : o.look || {});
      const P = jobPose(job, anim, f);
      if (E) P.lean += 3; // a master stoops a little
      const nod = clamp(o.nod | 0, 0, 2);
      if (nod) { P.tilt += nod * 7; P.lean += nod; if (nod === 2) P.face = 'blink'; }
      const Q = jobJoints(P);
      const skin = SKINS[look.skin] || SKINS.tan, hair = E ? E.hair : HAIRS[look.hairColor] || HAIRS.chestnut;
      if (o.lines) S = Object.assign({}, S, { ink: PAPER[0] });
      if (o.head) {
        // the head alone and bare (no hat, nothing carried), so a look reads the same on every job
        const bare = [];
        backParts(bare, '', J, P, Q, look, hair);
        headParts(bare, '', J, P, Q, look, skin, hair);
        figure(g, bare, S);
        return 0;
      }
      if (!o.lines) groundShadow(g, P.x * 0.4 + 0.4, 30.2, 16.5, 4.6, 0.32);
      const G = E ? gearOf(null) : gearOf(o);
      const GB = G.body && G.body.byJob && G.body.byJob[job] ? Object.assign({}, G.body, G.body.byJob[job]) : G.body;
      const Jg = GB ? Object.assign({}, J, { top: GB.top, vest: GB.vest || J.vest, stripe: job === 'lookout' && GB.stripe ? GB.stripe : J.stripe }) : J;
      const T = (fn) => local(Q.H, Q.L, fn);
      const list = [];
      if (G.body && G.body.cape) list.push(capePart(T, G.body.cape));
      backParts(list, job, Jg, P, Q, look, hair);
      if (!P.front) weaponParts(list, job, Jg, P, Q, skin, o.unarmed, G.hand);
      legParts(list, Jg, Q, job === 'stargazer');
      const top = list.length;
      torsoParts(list, job, Jg, P, Q);
      if (G.body && G.body.stripe && job !== 'lookout') list.splice(top + 1, 0, stripesPart(T, TOP_SHAPE[job][0], TOP_SHAPE[job][1], G.body.stripe));
      headParts(list, job, Jg, P, Q, look, skin, hair, E, G.head && G.head.hat);
      nearArmParts(list, job, Jg, P, Q, skin, !!E);
      if (P.front) weaponParts(list, job, Jg, P, Q, skin, o.unarmed, G.hand);
      figure(g, list, S);
      if (P.star) {
        const s = job === 'stargazer' && anim === 'attack' ? on(Q.fh, 0, -53, P.wa * D) : { x: Q.head.x - 16, y: Q.head.y - 18 };
        g.beginPath(); star4(g, s.x + (anim === 'attack' ? 0 : 0), s.y, 6, 1.4); g.fillStyle = '#fff6c8'; g.fill(); g.lineWidth = S.il; g.strokeStyle = INK; g.stroke();
      }
      if (P.sweat) {
        const s = { x: Q.head.x + 19, y: Q.head.y - 8 };
        g.beginPath(); g.moveTo(s.x, s.y - 3.4); g.quadraticCurveTo(s.x + 2.6, s.y + 0.6, s.x, s.y + 1.6); g.quadraticCurveTo(s.x - 2.6, s.y + 0.6, s.x, s.y - 3.4); g.closePath();
        g.fillStyle = '#bfe2f6'; g.fill(); g.lineWidth = S.il; g.strokeStyle = INK; g.stroke();
      }
      return P.flash;
    };
  }

  // ================================================================ people, picture book (12/6)

  // Shawn 12/6 picked the picture-book style (art/style-samples, BookSample) and people about 4
  // heads tall, men and women (art/review/2026-12-06-cast): they look like people who could go
  // adventuring, and the face still reads at the game's size. A figure is built from a few body
  // measures in its own units (feet at 0, 38 tall, facing right at three quarters) and set so its
  // feet and height match the figures before (soles near +31 below the point it stands on). The
  // poses are jobPose's, carried over to the longer arms and legs. The parts above still draw the
  // bag's pieces alone.
  const Book = (function () {
    const LINE = '#4a2e1f', EINK = '#2a1a14';
    const lerp = (a, b, t) => a + (b - a) * t;
    // light, base, shade
    const C = {
      skin: ['#fff0dd', '#ffd8b4', '#f0a983'], skinM: ['#ffe6c8', '#eab88e', '#c98a60'], skinD: ['#e0a676', '#b5784c', '#8a5333'],
      tunic: ['#8cc6ff', '#4b92e3', '#2f64b0'], leather: ['#e6ac70', '#b77641', '#88512a'], pants: ['#f3e7cb', '#d2bd93', '#a68e66'],
      boot: ['#a87650', '#7a4d2e', '#55341d'], steel: ['#ffffff', '#dbe5f0', '#a3b3c5'], gold: ['#fff4ae', '#f7c843', '#c98f1d'],
      shield: ['#ffbe8f', '#ea7448', '#b94c2b'], robe: ['#e2b2f0', '#a764c6', '#7a3f98'], wood: ['#dba56c', '#a96f3e', '#7b4b26'],
      crystal: ['#f0fffe', '#8ae9e3', '#38b6c6'], glass: ['#fffbe0', '#ffe680', '#f5b942'], iron: ['#a3a8be', '#62677c', '#43475c'],
      cape: ['#c4ec9f', '#6cbf5f', '#468f45'], legA: ['#8a6a55', '#5e4434', '#3f2c21'], stole: ['#ffe0a0', '#f3b04a', '#c9811f'],
      cream: ['#fffcf3', '#f4e8cf', '#d8c5a2'], star: ['#fffbe6', '#fff2b0', '#e8c25a'],
      dance: ['#ffb7a0', '#ea6d4f', '#b4452f'], shawl: ['#f4fcff', '#c4e7f5', '#88c1de'], slipper: ['#f19478', '#c45a40', '#8c3a27'], fan: ['#fffaf0', '#f6e9cf', '#d9c49e'],
      shawlBack: ['#c4e7f5', '#8fc5df', '#5f9cbc'],
    };
    const bk = (c) => [c[2], c[0], c[1]]; // this file's [base, shade, light] as the book's [light, base, shade]
    const SKIN = { fair: C.skin, tan: C.skinM, deep: C.skinD };
    const HAIR = {
      chestnut: ['#d08a4c', '#9c5a2b', '#6d3818'], sun: ['#fff7c2', '#f8d460', '#d9a032'], mint: ['#93e8dc', '#39b9a9', '#1e7e75'],
      berry: ['#f9a7bd', '#e05a80', '#a13455'], plum: ['#c6a6f5', '#8b5bd8', '#5b37a0'], silver: ['#ffffff', '#dde1ea', '#a8afc2'],
    };
    // the eyes take a colour that goes with the hair (no choice of their own)
    const EYE = {
      chestnut: ['#3a2416', '#8a5a2e'], sun: ['#1d5878', '#49b3d8'], mint: ['#2f4a2a', '#6aa45c'],
      berry: ['#5a3418', '#b07a42'], plum: ['#3e2a6e', '#8a6ad0'], silver: ['#2a3a5a', '#6a88b8'],
    };
    const HAT = { gold: bk(GOLD), jade: bk(JADE), redgold: bk(RED_GOLD), snail: bk(SNAIL) };

    // ---------------------------------------------------------------- shapes and paint
    const E = (cx, cy, rx, ry, r) => (g) => { const a = r || 0; g.moveTo(cx + rx * Math.cos(a), cy + rx * Math.sin(a)); g.ellipse(cx, cy, rx, ry, a, 0, TAU); };
    const P = (pts) => (g) => { g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };
    const RR = (x, y, w, h, r) => (g) => {
      g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
    };
    /** A smooth closed curve through the points. */
    const SM = (pts) => (g) => {
      const n = pts.length, k = 1 / 6;
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < n; i++) {
        const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
        g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k, p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k, p2[0], p2[1]);
      }
      g.closePath();
    };
    /** A path: a start, then [cx, cy, x, y] curved steps or [x, y] straight ones. */
    const Q = (start, steps) => (g) => {
      g.moveTo(start[0], start[1]);
      for (const s of steps) if (s.length === 4) g.quadraticCurveTo(s[0], s[1], s[2], s[3]); else g.lineTo(s[0], s[1]);
      g.closePath();
    };
    /** A band along points, with its own half-width at each (a ponytail, a bow's limb). */
    function band(pts, radii) {
      const n = pts.length, L = [], Rt = [];
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, r = radii[i];
        L.push([p[0] - (b[1] - a[1]) / d * r, p[1] + (b[0] - a[0]) / d * r]); Rt.push([p[0] + (b[1] - a[1]) / d * r, p[1] - (b[0] - a[0]) / d * r]);
      });
      return SM(L.concat(Rt.reverse()));
    }
    const taper = (pts, r0, r1) => band(pts, pts.map((p, i) => r0 + (r1 - r0) * i / (pts.length - 1)));
    const STAR = (x, y, r0, r1) => (g) => {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, rr = i & 1 ? r1 : r0;
        if (i) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      g.closePath();
    };
    const rotP = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];

    // lineK: outlines a little thinner on big pictures; ink: the opening's line drawing on this paper
    let lineK = 1, ink = null;
    /** One part: the line (its outer half shows), then the colour with a light edge up-left and a shade down-right
     *  (dir [0, 1]: lit from straight above, the shade along the bottom, for what faces us: the face, the hair). */
    function part(g, shape, col, o) {
      o = o || {};
      const c = typeof col === 'string' ? C[col] : col;
      const hl = o.hl == null ? 0.55 : o.hl, sh = o.sh == null ? 1.1 : o.sh, lw = (o.lw == null ? 0.55 : o.lw) * lineK;
      const dx = o.dir ? o.dir[0] : 1, dy = o.dir ? o.dir[1] : 1;
      g.lineJoin = 'round'; g.lineCap = 'round';
      if (ink) { g.beginPath(); shape(g); g.fillStyle = ink; g.fill(); g.lineWidth = lw * 1.3; g.strokeStyle = LINE; g.stroke(); return; }
      if (lw) { g.beginPath(); shape(g); g.lineWidth = lw * 2; g.strokeStyle = o.line || LINE; g.stroke(); }
      g.save();
      g.beginPath(); shape(g); g.clip();
      g.fillStyle = c[2]; g.fillRect(-500, -500, 1000, 1000);
      g.save();
      g.beginPath(); g.translate(-sh * dx, -sh * dy); shape(g); g.translate(sh * dx, sh * dy); g.fillStyle = c[0]; g.fill(); g.clip();
      g.beginPath(); g.translate(hl * dx, hl * dy); shape(g); g.translate(-hl * dx, -hl * dy); g.fillStyle = c[1]; g.fill();
      g.restore();
      if (o.inside) o.inside(g);
      g.restore();
    }
    function line(g, pts, col, w, curve) {
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      if (curve) g.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
      else for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
    }
    const stroke = (g, pts, col, w, curve) => line(g, pts, ink ? LINE : col, w * lineK, curve);
    /** An arm or a leg: the line, the colour, a thin light edge. */
    function limb(g, pts, col, w) {
      const c = typeof col === 'string' ? C[col] : col;
      line(g, pts, LINE, w + 1.1 * lineK);
      line(g, pts, ink || c[1], w);
      if (!ink) { g.save(); g.translate(-w * 0.18, -w * 0.18); line(g, pts, c[0], w * 0.3); g.restore(); }
    }
    function dot(g, x, y, r, col) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = col; g.fill(); }
    function oval(g, x, y, rx, ry, col) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = col; g.fill(); }
    function glowAt(g, x, y, r, rgb, a) {
      if (ink) return;
      const gl = g.createRadialGradient(x, y, 0.4, x, y, r);
      gl.addColorStop(0, 'rgba(' + rgb + ',' + a.toFixed(3) + ')'); gl.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = gl; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    function shadow(g, x, y, w) {
      // on the ground: twice as wide as deep, thrown a little to the right
      g.save(); g.translate(x + w * 0.12, y); g.scale(1, 0.44);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
      gr.addColorStop(0, 'rgba(50,36,90,0.42)'); gr.addColorStop(0.7, 'rgba(50,36,90,0.24)'); gr.addColorStop(1, 'rgba(50,36,90,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, w / 2, 0, TAU); g.fill();
      g.restore();
    }

    // ---------------------------------------------------------------- the body's measures
    const HEADS = 4, TALL = 38; // Shawn 12/6: about 4 heads; the one number to change
    const RIGS = {};
    function rig(sex) {
      if (RIGS[sex]) return RIGS[sex];
      const h = TALL / HEADS, f = clamp((HEADS - 3) / 2.5, 0, 1), fem = sex === 'f';
      const top = -TALL, chin = top + h, sh = chin + h * lerp(0.12, 0.32, f), cr = -TALL * (0.3 + 0.14 * Math.pow(f, 0.7));
      const sw = lerp(8.8, 10.2, f) * (fem ? 0.87 : 1);
      const R = {
        f: f, fem: fem, h: h, top: top, chin: chin, sh: sh, cr: cr, sw: sw, waist: sh + (cr - sh) * 0.58, hip: sw * (fem ? 0.98 : 0.88),
        arm: lerp(2.6, 2, f) * (fem ? 0.92 : 1), leg: lerp(3.2, 2.5, f) * (fem ? 0.93 : 1), hw: h * lerp(1.04, 0.8, f),
        hx: h * 0.06, hy: top + h / 2, boot: lerp(4.2, 4.8, f),
      };
      R.wrist = sh + (cr - sh) * lerp(0.8, 1.02, f);
      R.nearS = [-sw / 2 + R.arm * 0.45, sh + R.arm * 0.45];
      R.farS = [sw * 0.44 - R.arm * 0.3, sh + R.arm * 0.45];
      const arm = R.wrist - R.nearS[1] + 0.8;
      R.ua = arm * 0.53; R.fa = arm * 0.5;           // upper arm and forearm: a little bent when the hand hangs
      R.hipN = -R.hip * 0.24; R.hipF = R.hip * 0.22;
      R.legTop = cr - 0.4; R.ankle = -R.boot + 0.6;
      R.thigh = (R.ankle - R.legTop) * 0.52; R.shin = (R.ankle - R.legTop) * 0.5;
      return (RIGS[sex] = R);
    }
    /** Head units to the figure's: u across (-1 the back of the head, 1 the face side), v down (-1 the top, 1 the chin). */
    const at = (R, u, v) => [R.hx + u * R.hw / 2, R.hy + v * R.h / 2];
    const map = (R, pts) => pts.map((p) => at(R, p[0], p[1]));
    const mix = (A, B, t) => A.map((p, i) => [lerp(p[0], B[i][0], t), lerp(p[1], B[i][1], t)]);

    // the poses (jobPose's units: hands round shoulders at -9.2 and 8.4, an arm 14.8 long, feet at -5
    // and 5.5) carried over to these shoulders, arms and hips
    const ARMK = 0.7, LEGK = 0.6;
    const WA0 = { swordsman: 12, lookout: 25, stargazer: 6, lamplighter: 10, dancer: 0 }; // the weapons stand straighter
    function pose(job, anim, fr, R) {
      const O = jobPose(job, anim, fr);
      return {
        x: O.x * 0.5, bob: O.bob * 0.5, lean: O.lean, tilt: O.tilt, face: O.face, hair: O.hair * 0.5, glow: O.glow, front: O.front,
        pull: O.pull, flash: O.flash, star: O.star, sweat: O.sweat, wa: O.wa - WA0[job],
        nf: [R.hipN + (O.nf.x + 5) * LEGK, O.nf.lift * 0.55], ff: [R.hipF + (O.ff.x - 5.5) * LEGK, O.ff.lift * 0.55],
        nh: [R.nearS[0] + (O.nh.x + 9.2) * ARMK, R.nearS[1] + (O.nh.y + 0.9) * ARMK],
        fh: [R.farS[0] + (O.fh.x - 8.4) * ARMK, R.farS[1] + (O.fh.y + 1.3) * ARMK],
      };
    }
    function joints(R, P) {
      const L = P.lean * D, hip0 = [0, R.cr], hip = [P.x, R.cr + P.bob], c = Math.cos(L), s = Math.sin(L);
      const T = (p) => { const x = p[0] - hip0[0], y = p[1] - hip0[1]; return [hip[0] + x * c - y * s, hip[1] + x * s + y * c]; };
      const pt = (p) => ({ x: p[0], y: p[1] }), ar = (p) => [p.x, p.y];
      const Sn = T(R.nearS), Sf = T(R.farS);
      const en = reach(pt(Sn), pt([P.nh[0] + P.x, P.nh[1] + P.bob]), R.ua, R.fa, 1);
      const ef = reach(pt(Sf), pt([P.fh[0] + P.x, P.fh[1] + P.bob]), R.ua, R.fa, 1);
      const HjN = [P.x * 0.8 + R.hipN, R.legTop + P.bob], HjF = [P.x * 0.8 + R.hipF, R.legTop + P.bob - 0.3];
      const kn = reach(pt(HjN), pt([P.x * 0.4 + P.nf[0], R.ankle - P.nf[1]]), R.thigh, R.shin, -1);
      const kf = reach(pt(HjF), pt([P.x * 0.4 + P.ff[0], R.ankle - 0.6 - P.ff[1]]), R.thigh, R.shin, -1);
      return {
        L: L, hip0: hip0, hip: hip, T: T, ha: L * 0.6 + P.tilt * D, Sn: Sn, Sf: Sf, En: ar(en.j), nh: ar(en.b), Ef: ar(ef.j), fh: ar(ef.b),
        HjN: HjN, Kn: ar(kn.j), An: ar(kn.b), HjF: HjF, Kf: ar(kf.j), Af: ar(kf.b),
      };
    }
    function inTorso(g, J2, fn) { g.save(); g.translate(J2.hip[0], J2.hip[1]); g.rotate(J2.L); g.translate(-J2.hip0[0], -J2.hip0[1]); fn(); g.restore(); }
    function inHead(g, J2, R, fn) { inTorso(g, J2, () => { g.translate(R.hx, R.sh); g.rotate(J2.ha - J2.L); g.translate(-R.hx, -R.sh); fn(); }); }

    // ---------------------------------------------------------------- the head
    // Seen from the front (12/6 evening, Shawn: 「為什麼人物的臉長得這麼畸形」: the face was turned a little
    // to the right while the hair faced us): both halves alike, a round chin. The body stays a little turned.
    const FACE_CUTE = [[0, -1], [0.6, -0.88], [0.92, -0.45], [1, 0.05], [0.92, 0.45], [0.68, 0.78], [0.34, 0.96], [0, 1],
      [-0.34, 0.96], [-0.68, 0.78], [-0.92, 0.45], [-1, 0.05], [-0.92, -0.45], [-0.6, -0.88]];
    const FACE_REAL = [[0, -1], [0.58, -0.86], [0.88, -0.4], [0.94, 0.05], [0.86, 0.44], [0.62, 0.78], [0.3, 0.98], [0, 1.03],
      [-0.3, 0.98], [-0.62, 0.78], [-0.86, 0.44], [-0.94, 0.05], [-0.88, -0.4], [-0.58, -0.86]];
    const mirror = (pts) => pts.concat(pts.slice(0, -1).reverse().map((p) => [-p[0], p[1]])); // the left half from the right
    // the hair's cap: over the top from ear to ear (CAP_OUT), then the hairline from the right ear to the
    // left (CAP_IN): short sideburns over the top of the ears, a soft fringe of three scallops
    const CAP_OUT = [[-1.12, 0.06], [-1.18, -0.3], [-1.02, -0.8], [-0.56, -1.17], [0, -1.25], [0.56, -1.17], [1.02, -0.8], [1.18, -0.3], [1.12, 0.06]];
    const CAP_IN = [[0.94, 0.08], [0.9, -0.2], [0.76, -0.4], [0.52, -0.3], [0.27, -0.44], [0, -0.32], [-0.27, -0.44], [-0.52, -0.3], [-0.76, -0.4], [-0.9, -0.2], [-0.94, 0.08]];
    const CAP = CAP_OUT.concat(CAP_IN);
    // a master's short hair: a little tuft on top
    const SHORT = [[-1.12, 0.06], [-1.2, -0.3], [-1.04, -0.82], [-0.6, -1.2], [-0.26, -1.3], [0.04, -1.38], [0.24, -1.27], [0.6, -1.2], [1.04, -0.82], [1.2, -0.3], [1.12, 0.06]].concat(CAP_IN);
    // swept: the fringe falls from the left down to the right brow
    const SWEPT = CAP_OUT.concat([[0.94, 0.08], [0.96, -0.12], [0.74, -0.1], [0.42, -0.18], [0.08, -0.34], [-0.3, -0.46], [-0.62, -0.42], [-0.86, -0.2], [-0.94, 0.08]]);
    // a bob in one piece with its fringe, round the face down to the chin (the sides hug the head; before 12/6 evening
    // they were locks of their own and read as earmuffs)
    const BOB = mirror([[0, -1.27], [0.56, -1.19], [1.02, -0.82], [1.18, -0.32], [1.22, 0.2], [1.2, 0.72], [1.06, 1.02], [0.9, 1.0], [0.82, 0.62],
      [0.86, 0.2], [0.82, -0.18], [0.64, -0.36], [0.4, -0.26], [0.2, -0.42], [0, -0.3]]).slice(0, -1);
    /** Long hair in front: the bob's cap with its sides down over the shoulders to v (head units, about 2.1). */
    const longFront = (v) => mirror([[0, -1.27], [0.56, -1.19], [1.02, -0.82], [1.2, -0.3], [1.24, 0.6], [1.2, (1.5 + v) / 2], [1.0, v + 0.05], [0.86, v - 0.1],
      [0.84, (1.2 + v) / 2 - 0.3], [0.86, 0.5], [0.84, -0.1], [0.66, -0.36], [0.42, -0.24], [0.2, -0.42], [0, -0.3]]).slice(0, -1);

    // the three hair choices, drawn for each sex as on the review page (Shawn 12/6: he must be able
    // to pick a man or a woman, and see it): men spiky, curly or swept; women a bob, a ponytail or long
    // hair. The masters keep their own.
    const STYLE = { m: { short: 'spiky', ponytail: 'curls', bob: 'swept' }, f: { short: 'bob', ponytail: 'ponytail', bob: 'long' } };
    const CURLS = [[-1.0, -0.08, 0.29], [-0.92, -0.6, 0.34], [-0.52, -1.0, 0.36], [0, -1.12, 0.37], [0.52, -1.0, 0.36], [0.92, -0.6, 0.34], [1.0, -0.08, 0.29],
      [-0.6, -0.42, 0.27], [0, -0.5, 0.28], [0.6, -0.42, 0.27]];
    const CURL_BASE = CAP_OUT.concat([[0.94, 0.08], [0.84, -0.3], [0.5, -0.5], [0, -0.56], [-0.5, -0.5], [-0.84, -0.3], [-0.94, 0.08]]);

    function hairBack(g, R, L, sway) {
      const col = L.hair;
      if (L.style === 'ponytail') {
        const c = at(R, -0.32, -1.06), k = lerp(1, 0.72, R.f), s = sway || 0;
        part(g, band([[c[0], c[1]], [c[0] - 3.6 * k, c[1] + 1 * k], [c[0] - 6.4 * k + s * 0.3, c[1] + 4.4 * k], [c[0] - 7.2 * k + s * 0.6, c[1] + 9 * k],
          [c[0] - 6.2 * k + s, c[1] + 13.2 * k], [c[0] - 4.6 * k + s * 1.3, c[1] + 15 * k]], [1.3, 2, 2.4, 2.2, 1.4, 0.4].map((r) => r * k)), col, { sh: 0.9 });
      } else if (L.style === 'long') {
        const end = R.sh + (R.cr - R.sh) * 0.5 + (sway || 0) * 0.2, l = at(R, -1.16, 0)[0], r = at(R, 1.16, 0)[0];
        part(g, SM([[R.hx, R.top - 0.6], [r, R.hy - R.h * 0.1], [r + 0.2, R.chin], [r - 0.4, end - 1.2], [r - 2.2, end], [R.hx, end + 0.6],
          [l + 2.2, end], [l + 0.4, end - 1.2], [l - 0.2, R.chin], [l, R.hy - R.h * 0.1]]), col, { sh: 1.1, dir: [0, 1] });
      } else if (L.style === 'bob') {
        // the back of the bob, behind the head and the neck, down to the chin
        part(g, SM(map(R, mirror([[0, -1.24], [0.96, -0.86], [1.2, -0.1], [1.24, 0.7], [1.04, 1.06], [0.5, 1.1], [0, 1.06]]).slice(0, -1))), col, { sh: 0.8, dir: [0, 1] });
      } else if (L.style === 'bun') {
        // the stargazer's master: the hair up in a bun with a brass pin through it
        const b = at(R, -0.62, -0.92), r = Math.max(1.9, R.h * 0.2);
        part(g, E(b[0], b[1], r, r * 0.92), col, { sh: 0.7, inside: (h) => stroke(h, [[b[0] - r * 0.6, b[1] + r * 0.1], [b[0], b[1] - r * 0.5], [b[0] + r * 0.6, b[1]]], col[0], 0.4, true) });
        limb(g, [[b[0] - r * 1.5, b[1] + r * 0.7], [b[0] + r * 1.4, b[1] - r * 0.6]], 'gold', 0.42);
      }
    }

    function hairFront(g, R, L, hat) {
      const col = L.hair;
      if (L.style === 'curls') {
        part(g, SM(map(R, CURL_BASE)), col, { sh: 0.6, lw: 0, dir: [0, 1] }); // under the curls, so no skin shows between them
        for (const c of CURLS) { const p = at(R, c[0], c[1]), r = c[2] * R.hw / 2; part(g, E(p[0], p[1], r, r * 0.92), col, { sh: 0.6, hl: 0.4, lw: 0.45 }); }
        return;
      }
      let cap = CAP;
      if (L.style === 'spiky' && !hat) {
        // spikes round the top, each leaning out from the middle
        cap = [];
        for (let i = 0; i <= 12; i++) {
          const a = Math.PI * (1.08 + 0.84 * i / 12) + (i & 1 ? (i < 6 ? -0.1 : 0.1) : 0), r = i & 1 ? 1.42 : 1.12;
          cap.push([Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02 - 0.08]);
        }
        cap = cap.concat([CAP_OUT[CAP_OUT.length - 1]], CAP_IN, [CAP_OUT[0]]);
      } else if (L.style === 'short' && !hat) cap = SHORT;
      else if (L.style === 'swept') cap = SWEPT;
      else if (L.style === 'bob') cap = BOB;
      else if (L.style === 'long') cap = longFront((Math.min(R.sh + 3.4, R.chin + 7) - R.hy) / (R.h / 2));
      part(g, SM(map(R, cap)), col, { sh: lerp(0.9, 0.6, R.f), dir: [0, 1] });
      if (L.style === 'ponytail' && !hat) {
        // where the tail is tied: a ribbon on a woman, a leather cord on the old archer
        const c = at(R, -0.32, -1.06), k = lerp(1, 0.66, R.f);
        if (R.fem) {
          part(g, E(c[0] - 1.2 * k, c[1] - 0.2, 1.2 * k, 0.75 * k, -0.5), 'shield', { sh: 0.4, lw: 0.4 });
          part(g, E(c[0] + 1 * k, c[1] - 0.3, 1.2 * k, 0.75 * k, 0.5), 'shield', { sh: 0.4, lw: 0.4 });
          part(g, E(c[0], c[1] - 0.1, 0.55 * k, 0.55 * k), 'shield', { sh: 0.3, lw: 0.35 });
        } else part(g, E(c[0] - 0.9 * k, c[1] + 0.1, 0.6 * k, 1 * k, 0.5), 'leather', { sh: 0.3, lw: 0.35 });
      }
    }

    function features(g, R, L, expr, elder) {
      const f = R.f;
      const ey = R.h * lerp(0.115, 0.064, f), ex = ey * lerp(0.74, 1.12, f), vy = lerp(0.42, 0.12, f);
      // the two eyes alike and level, either side of the middle (s: -1 the left one, 1 the right one)
      const eyes = [at(R, -0.4, vy).concat([ex, ey, -1]), at(R, 0.4, vy).concat([ex, ey, 1])];
      // brows: level and soft (friendly), the outer end a little lower; a little heavier on the men; a master's bushy, in the hair's colour
      for (const e of eyes) {
        const x = e[0], y = e[1], rx = e[2], ry = e[3], s = e[4], by = y - ry * lerp(1.7, 2.3, f), w = rx * 1.25;
        if (elder) stroke(g, [[x - s * w * 1.15, by + 0.15], [x, by - 0.55], [x + s * w * 1.15, by + 0.25]], L.hair[2], 1.0, true);
        else stroke(g, [[x - s * w, by + 0.1], [x, by - lerp(0.35, 0.25, f)], [x + s * w, by + 0.15]], R.fem ? '#4a2c1c' : '#3a2214', R.fem ? 0.45 : lerp(0.75, 0.55, f), true);
      }
      for (const e of eyes) {
        const x = e[0], y = e[1], rx = e[2], ry0 = e[3], s = e[4];
        if (expr === 'hurt') {
          const w = rx * 1.05, h = ry0 * 0.85, d = s < 0 ? 1 : -1; // > on the near eye, < on the far one
          stroke(g, [[x - d * w, y - h], [x + d * w * 0.8, y], [x - d * w, y + h]], EINK, 0.5);
        } else if (expr === 'blink') {
          stroke(g, [[x - rx * 1.05, y - ry0 * 0.05], [x, y + ry0 * 0.75], [x + rx * 1.05, y - ry0 * 0.05]], EINK, 0.45, true);
        } else if (L.face === 'smile') {
          const up = expr === 'focus' ? 0.45 : 0.9;
          stroke(g, [[x - rx * 1.05, y + ry0 * 0.35], [x, y - ry0 * up], [x + rx * 1.05, y + ry0 * 0.35]], EINK, 0.5, true);
        } else {
          const sharp = L.face === 'sharp';
          const ry = ry0 * (expr === 'focus' ? 0.7 : 1) * (sharp ? 0.78 : 1), rw = rx * (sharp ? 1.1 : 1), ix = x, iw = sharp ? rw * 0.74 : rw;
          if (ink) { oval(g, ix, y, iw, ry, EINK); continue; }
          if (sharp) oval(g, x, y, rw * 1.05, ry * 1.02, '#fffaf2'); // the white shows round a sharp eye
          oval(g, ix, y, iw, ry, EINK);
          const ir = g.createLinearGradient(0, y - ry, 0, y + ry);
          ir.addColorStop(0, L.eye[0]); ir.addColorStop(1, L.eye[1]);
          oval(g, ix + iw * 0.08, y + ry * 0.18, iw * 0.74, ry * 0.76, ir);
          dot(g, ix - iw * 0.3, y - ry * 0.38, Math.max(0.16, iw * 0.36), '#ffffff');
          if (f < 0.7) dot(g, ix + iw * 0.38, y + ry * 0.42, Math.max(0.1, iw * 0.16), '#ffffff');
          // the upper lid, from the inner corner to the outer: a firmer line; a flick of lash on the women, a lifted
          // end on a sharp eye, both at the outer corner
          const ox = x + s * rw * 1.15;
          g.beginPath(); g.moveTo(x - s * rw * 1.1, y - ry * 0.35); g.quadraticCurveTo(x, y - ry * 1.35, ox, y - ry * 0.4);
          if (R.fem || sharp) g.lineTo(ox + s * (rw * 0.5 + 0.25), y - ry * (sharp ? 1.05 : 0.8));
          g.strokeStyle = EINK; g.lineWidth = lerp(0.5, 0.36, f) * lineK; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
        }
      }
      // the nose: a small soft curve in the middle; the mouth under it; a blush on both cheeks
      const n = at(R, 0, lerp(0.6, 0.5, f));
      stroke(g, [[n[0] - 0.3, n[1] - 0.05], [n[0], n[1] + 0.22], [n[0] + 0.3, n[1] - 0.05]], L.skin[2], lerp(0.36, 0.32, f), true);
      const m = at(R, 0, lerp(0.8, 0.68, f)), mx = m[0], my = m[1], mw = lerp(1.25, 0.9, f);
      if (expr === 'hurt') oval(g, mx, my + 0.15, mw * 0.42, mw * 0.36, ink ? LINE : '#7a3428');
      else if (expr === 'focus') stroke(g, [[mx - mw * 0.8, my], [mx + mw * 0.8, my]], '#7a3a2a', 0.4);
      else if (!R.fem && !elder && !ink) {
        g.beginPath(); g.moveTo(mx - mw, my - 0.1); g.quadraticCurveTo(mx, my - 0.3, mx + mw, my - 0.1); g.quadraticCurveTo(mx, my + mw * 1.1, mx - mw, my - 0.1); g.closePath();
        g.fillStyle = '#7a3428'; g.fill(); oval(g, mx, my + mw * 0.45, mw * 0.45, mw * 0.2, '#e08a7a');
      } else stroke(g, [[mx - mw, my - 0.1], [mx, my + mw * 0.35], [mx + mw, my - 0.1]], R.fem ? '#b04a5a' : '#7a3a2a', 0.4, true);
      const a = lerp(0.42, 0.14, f);
      if (!ink && a > 0.05) for (const s of [-1, 1]) { const b = at(R, s * 0.56, lerp(0.66, 0.5, f) + 0.04); oval(g, b[0], b[1], R.hw * 0.1, R.hw * 0.05, 'rgba(240,120,110,' + a.toFixed(2) + ')'); }
    }

    /** A master's beard and moustache, in the hair's colour. */
    function beard(g, R, L, EL) {
      if (EL.beard === 'full') {
        part(g, SM(map(R, mirror([[0, 1.48], [0.4, 1.36], [0.8, 0.92], [0.92, 0.3], [0.62, 0.6], [0.3, 0.66], [0, 0.62]]).slice(0, -1))), L.hair, {
          sh: 0.6, dir: [0, 1], inside: (h) => { for (const u of [-0.4, 0, 0.4]) { const a = at(R, u, 0.92), b = at(R, u * 1.1, 1.26); line(h, [a, b], 'rgba(60,50,40,0.35)', 0.3); } } });
      } else if (EL.beard === 'short') {
        part(g, SM(map(R, mirror([[0, 1.24], [0.26, 1.2], [0.6, 1.0], [0.86, 0.5], [0.6, 0.8], [0.3, 0.9], [0, 0.92]]).slice(0, -1))), L.hair, { sh: 0.5, dir: [0, 1] });
      }
      if (EL.tache) part(g, SM(map(R, mirror([[0, 0.62], [0.3, 0.56], [0.62, 0.66], [0.5, 0.77], [0.2, 0.72], [0, 0.76]]).slice(0, -1))), L.hair, { sh: 0.3, lw: 0.4, dir: [0, 1] });
    }

    function mageHat(g, R, col) {
      const b = at(R, 0.02, -0.52), bx = b[0], by = b[1], rx = R.hw * 0.8 + lerp(1.8, 1.1, R.f), ch = R.h * 0.55 + lerp(3.4, 2.4, R.f);
      part(g, Q([bx - rx * 0.52, by - 0.2], [[bx - rx * 0.36, by - ch * 0.55, bx - rx * 0.1, by - ch * 0.78], [bx + rx * 0.3, by - ch * 1.02, bx + rx * 0.82, by - ch * 1.12],
        [bx + rx * 0.4, by - ch * 0.84, bx + rx * 0.32, by - ch * 0.5], [bx + rx * 0.42, by - ch * 0.2, bx + rx * 0.5, by - 0.2]]), col, { sh: 0.9 });
      part(g, P([[bx - rx * 0.5, by - ch * 0.22], [bx + rx * 0.46, by - ch * 0.24], [bx + rx * 0.5, by - 0.4], [bx - rx * 0.52, by - 0.4]]), 'gold', { sh: 0.4, lw: 0.4 });
      part(g, E(bx, by, rx, rx * 0.22), col, { sh: 0.8 });
      const sr = Math.max(0.9, rx * 0.12);
      if (!ink) { g.beginPath(); STAR(bx + rx * 0.18, by - ch * 0.5, sr, sr * 0.42)(g); g.fillStyle = '#fff4ae'; g.fill(); }
    }

    /** A hat from the bag (GEAR's head pieces), over the hair; it takes the mage's own hat off. */
    function gearHat(g, R, kind) {
      const A = (u, v) => at(R, u, v);
      const band = (col) => part(g, SM(map(R, [[-1.04, -0.36], [-0.45, -0.9], [0.45, -0.9], [1.04, -0.36], [1.02, -0.14], [0.45, -0.66], [-0.45, -0.66], [-1.02, -0.14]])), col, { sh: 0.4, lw: 0.45 });
      if (kind === 'goldjade') {
        // 金玉: a gold circlet over the hair, a low peak in the middle and a round jade under it
        const b = A(0, -0.84), ht = R.h * 0.3;
        part(g, P([[b[0] - 1.6, b[1] + 0.5], [b[0], b[1] - ht], [b[0] + 1.6, b[1] + 0.5]]), HAT.gold, { sh: 0.4, lw: 0.4 });
        band(HAT.gold);
        const j = A(0, -0.78);
        part(g, E(j[0], j[1], 1.05, 1.05), HAT.jade, { sh: 0.3, lw: 0.35, inside: (h) => { h.globalAlpha = 0.5; h.beginPath(); h.ellipse(j[0], j[1], 0.4, 0.4, 0, 0, TAU); h.strokeStyle = HAT.jade[2]; h.lineWidth = 0.25; h.stroke(); h.globalAlpha = 1; } });
      } else if (kind === 'redgold') {
        // 赤金: three points of red gold along the top, on its band, a gold bead at the front
        for (const fn of [[-0.5, -0.94, 1.0], [0.02, -1.06, 1.3], [0.52, -0.96, 1.1]]) {
          const b = A(fn[0], fn[1]), ht = fn[2] * R.h * 0.34;
          part(g, P([[b[0] - 1.2, b[1] + 0.7], [b[0], b[1] - ht], [b[0] + 1.2, b[1] + 0.6]]), HAT.redgold, {
            sh: 0.4, lw: 0.4, inside: (h) => line(h, [[b[0], b[1] + 0.3], [b[0], b[1] - ht * 0.6]], 'rgba(90,40,20,0.35)', 0.25) });
        }
        band(HAT.redgold);
        const bd = A(0.8, -0.5);
        part(g, E(bd[0], bd[1], 0.6, 0.6), HAT.gold, { sh: 0.2, lw: 0.3 });
      } else if (kind === 'snailshell') {
        // 蝸殼: a snail's shell over the crown, its whorl at the side, on its band
        const c = A(-0.08, -0.98), rx = R.hw / 2, ry = R.h / 2;
        part(g, SM(map(R, [[-1.1, -0.3], [-1.04, -0.86], [-0.66, -1.26], [0, -1.42], [0.62, -1.3], [1.04, -0.9], [1.12, -0.34], [0.5, -0.6], [-0.5, -0.6]])), HAT.snail, {
          sh: 0.5, lw: 0.45, inside: (h) => line(h, whorl(c[0], c[1], rx * 0.04, rx * 0.36, 2.2, ry / rx * 0.9), 'rgba(90,60,30,0.5)', 0.3) });
        band(HAT.snail);
      }
    }

    function head(g, R, L, job, o) {
      // the ears first, so the face covers their inner half; then the face, lit from above (no shade on one cheek)
      for (const s of [-1, 1]) { const e = at(R, s * 0.99, 0.2); part(g, E(e[0], e[1], R.h * 0.085, R.h * 0.12), L.skin, { sh: 0.3, lw: 0.4, dir: [0, 1] }); }
      part(g, SM(map(R, mix(FACE_CUTE, FACE_REAL, R.f))), L.skin, { sh: lerp(0.7, 0.5, R.f), hl: 0.45, dir: [0, 1] });
      const mage = !o.hat && job === 'stargazer' && !o.bare && !o.elder;
      hairFront(g, R, L, o.hat || mage);
      if (o.hat) gearHat(g, R, o.hat);
      else if (mage) mageHat(g, R, o.hatCol || 'robe');
      features(g, R, L, o.expr || 'normal', !!o.elder);
      if (o.elder) beard(g, R, L, o.elder);
    }
    function neck(g, R, L) {
      // as wide as about two fifths of the face, in the chin's shadow at the top (before 12/6 evening it was a thin stalk)
      const nw = lerp(0.38, 0.42, R.f) * R.hw, top = R.chin - R.h * 0.2;
      part(g, RR(R.hx - nw / 2, top, nw, R.sh - top + 0.6, 0.6), L.skin, { sh: 0.3, lw: 0.4, dir: [0, 1], inside: (h) => {
        if (ink) return;
        h.globalAlpha = 0.6; oval(h, R.hx, R.chin + 0.05, nw * 0.62, R.h * 0.1, L.skin[2]); h.globalAlpha = 1;
      } });
    }

    // ---------------------------------------------------------------- clothes
    /** The colours a job wears; clothes from the bag (GEAR's body pieces) recolour the top and the vest. */
    const OUTFIT = {
      swordsman: { top: 'tunic', vest: 'leather', legs: 'pants' },
      lookout: { top: 'pants', vest: 'cape', legs: 'legA' },
      stargazer: { top: 'robe', vest: 'gold', legs: null },
      lamplighter: { top: 'cream', vest: 'stole', legs: null },
      dancer: { top: 'dance', vest: 'gold', legs: 'cream', puff: true },
    };
    // (GEAR's byJob was for the old lookout, who was striped already; this one is not)
    function outfit(job, Gb) {
      const O = OUTFIT[job], W = { top: C[O.top], vest: C[O.vest], legs: O.legs && C[O.legs], stripe: null, cape: null, puff: !!O.puff };
      if (Gb) { W.top = bk(Gb.top); if (Gb.vest) W.vest = bk(Gb.vest); W.stripe = Gb.stripe || null; W.cape = Gb.cape ? bk(Gb.cape) : null; }
      return W;
    }
    function stripes(R, col) {
      return (h) => {
        h.fillStyle = col;
        for (let y = R.sh + 1.4; y < 0; y += 2.4) {
          h.beginPath(); h.moveTo(-14, y); h.quadraticCurveTo(0, y + 0.7, 14, y - 0.2); h.lineTo(14, y + 0.9); h.quadraticCurveTo(0, y + 1.8, -14, y + 1.1); h.closePath(); h.fill();
        }
      };
    }
    function tunicShape(R) {
      const sw = R.sw, sh = R.sh, ww = sw * (R.fem ? 0.74 : 0.84), hem = R.hip * 1.14, hy = R.cr + lerp(1.3, 2.4, R.f);
      return SM([[-sw / 2, sh + 1.3], [-sw * 0.3, sh + 0.1], [sw * 0.26, sh + 0.1], [sw * 0.45, sh + 1.2], [ww * 0.46, R.waist], [hem * 0.52, hy], [0.2, hy + 0.9], [-hem * 0.56, hy], [-ww * 0.52, R.waist]]);
    }
    function robe(g, R, col, hemCol, stripe) {
      const sw = R.sw, sh = R.sh, hip = R.hip, fl = lerp(3.4, 2.6, R.f);
      part(g, SM([[-sw / 2, sh + 1.3], [-sw * 0.3, sh + 0.1], [sw * 0.26, sh + 0.1], [sw * 0.45, sh + 1.2], [hip * 0.5, R.cr], [hip * 0.5 + fl, -2], [0, -1], [-hip * 0.52 - fl, -2], [-hip * 0.56, R.cr]]), col, {
        inside: (h) => {
          if (stripe) stripes(R, stripe)(h);
          h.beginPath(); h.moveTo(-hip - fl, -3.2); h.quadraticCurveTo(0, -1.8, hip + fl, -3.2); h.strokeStyle = hemCol; h.lineWidth = 1; h.stroke();
        } });
    }
    function belt(g, R, col, buckle) {
      const w = R.sw * (R.fem ? 0.78 : 0.88);
      part(g, RR(-w * 0.56, R.waist - 0.8, w * 1.06, 1.6, 0.6), col, { sh: 0.5, lw: 0.45 });
      if (buckle) part(g, RR(w * 0.06, R.waist - 1.1, 2, 2.2, 0.5), 'gold', { sh: 0.5, lw: 0.4 });
    }
    function capelet(g, R, col) {
      const sw = R.sw, sh = R.sh, d = (R.cr - sh) * lerp(0.42, 0.3, R.f), o = lerp(1.4, 0.9, R.f);
      part(g, SM([[-sw / 2 - 0.3, sh + 0.1], [sw * 0.48, sh + 0.1], [sw * 0.48 + o, sh + d * 0.5], [sw * 0.4, sh + d], [0.4, sh + d + 0.6], [-sw / 2 + 0.2, sh + d], [-sw / 2 - o, sh + d * 0.5]]), col, {
        inside: (h) => line(h, [[-sw / 2, sh + d - 0.6], [0.4, sh + d + 0.2], [sw * 0.42, sh + d - 0.6]], 'rgba(0,0,0,0.16)', 0.35, true) });
      part(g, E(sw * 0.3, sh + 0.6, lerp(0.95, 0.7, R.f), lerp(0.95, 0.7, R.f)), 'gold', { sh: 0.4, lw: 0.4 });
    }
    /** The cape from the bag: from the shoulders down the back, a ragged hem. */
    function cape(g, R, col) {
      const sw = R.sw, sh = R.sh, y1 = R.cr + 5.5, pts = [[-sw * 0.46, sh + 0.4], [-sw * 0.64, R.waist], [-sw * 0.74, y1 - 0.8]];
      for (const p of [[-sw * 0.52, y1 + 0.9], [-sw * 0.3, y1 - 0.4], [-sw * 0.08, y1 + 0.9], [sw * 0.14, y1 - 0.3], [sw * 0.34, y1 + 0.6]]) pts.push(p);
      pts.push([sw * 0.42, R.waist], [sw * 0.32, sh + 0.4]);
      part(g, P(pts), col, { sh: 0.8 });
    }
    /** The archer's quiver on the hip at the back, slanted, the flights out of the top. */
    function quiver(g, R) {
      const qx = -R.sw / 2 - 1.2, qy = R.waist - 1.6;
      for (const f of [[-1.6, -0.6, -0.35], [0.3, -1.2, -0.15]]) part(g, E(qx + f[0], qy + f[1], 0.95, 2, f[2]), 'shield', { sh: 0.5, lw: 0.4 });
      part(g, P([[qx - 2.4, qy + 1.4], [qx + 1.6, qy + 0.4], [qx + 3.2, R.cr + 4.6], [qx - 0.2, R.cr + 5.4]]), 'leather', { inside: (h) => line(h, [[qx - 2.4, qy + 2.6], [qx + 1.8, qy + 1.6]], C.leather[0], 0.6) });
    }
    /** Everything on the trunk, in the trunk's own frame (it leans round the hips). */
    function body(g, job, R, W, L, sway) {
      neck(g, R, L);
      const sw = R.sw, sh = R.sh;
      if (job === 'swordsman') {
        part(g, tunicShape(R), W.top, { inside: W.stripe ? stripes(R, W.stripe) : null });
        part(g, RR(-sw * 0.28, sh + 0.8, sw * 0.74, (R.waist - sh) * 0.72, 1.4), W.vest, { inside: (h) => { dot(h, -sw * 0.14, sh + 2, 0.4, C.gold[1]); dot(h, sw * 0.32, sh + 2, 0.4, C.gold[1]); } });
        belt(g, R, 'leather', true);
        part(g, E(R.farS[0] + 0.6, sh + 0.6, 2.2 * lerp(1, 0.8, R.f), 1.7 * lerp(1, 0.8, R.f)), W.vest, { sh: 0.6 });
      } else if (job === 'lookout') {
        part(g, tunicShape(R), W.top, { inside: W.stripe ? stripes(R, W.stripe) : null });
        belt(g, R, 'leather', true);
        part(g, E(R.hx - R.hw * 0.42, sh - 0.2, R.hw * 0.24 + 1.5, 1.7 + R.h * 0.04), W.vest, { sh: 0.6 }); // the hood folded behind the neck
        capelet(g, R, W.vest);
      } else if (job === 'stargazer') {
        robe(g, R, W.top, C.gold[1], W.stripe);
        part(g, P([[-sw * 0.4, R.waist - 0.7], [sw * 0.42, R.waist - 0.7], [sw * 0.44, R.waist + 0.8], [-sw * 0.42, R.waist + 0.8]]), W.vest, { sh: 0.5, lw: 0.4 });
        part(g, P([[R.hx - 1.6, sh + 0.1], [R.hx + 2.4, sh + 0.1], [R.hx + 0.4, sh + 2.6]]), L.skin, { sh: 0.4, lw: 0.4 });
        part(g, E(R.hx + 0.4, sh + 3, 0.85, 0.95), 'crystal', { sh: 0.4, lw: 0.4 });
      } else if (job === 'dancer') {
        // a short top wrapped over at the front, its cream collar crossing from the neck to the far hip; a wide
        // sash at the waist, its bow at the far hip and two tails that swing (the shawl and the fan go with the arms)
        part(g, tunicShape(R), W.top, { inside: W.stripe ? stripes(R, W.stripe) : null });
        part(g, taper([[R.hx - 2, sh + 0.2], [R.hx + 0.4, sh + 2.8], [sw * 0.2, R.waist - 2.2], [sw * 0.38, R.waist - 0.3]], 0.8, 0.6), 'cream', { sh: 0.3, lw: 0.4 });
        const w = sw * (R.fem ? 0.8 : 0.9), s = sway || 0, bx = w * 0.34, by = R.waist + 0.1;
        part(g, RR(-w * 0.56, R.waist - 1.3, w * 1.08, 2.6, 0.9), W.vest, { sh: 0.6, lw: 0.45 });
        for (const t of [[-0.6, 7.6, 0.75], [0.7, 6.4, 0.65]]) {
          part(g, taper([[bx + t[0] * 0.4, by + 0.6], [bx + t[0] + s * 0.15, by + t[1] * 0.5], [bx + t[0] * 1.6 + s * 0.35, by + t[1]]], t[2], 0.4), W.vest, { sh: 0.4, lw: 0.4 });
        }
        part(g, E(bx - 1.1, by - 0.1, 1.3, 0.9, -0.3), W.vest, { sh: 0.4, lw: 0.4 });
        part(g, E(bx + 1.2, by - 0.1, 1.3, 0.9, 0.3), W.vest, { sh: 0.4, lw: 0.4 });
        part(g, E(bx, by, 0.7, 0.75), W.vest, { sh: 0.3, lw: 0.4 });
      } else {
        robe(g, R, W.top, W.vest[1], W.stripe);
        const knee = R.cr + lerp(1.6, 2.6, R.f);
        part(g, P([[-sw * 0.42, R.waist - 0.7], [sw * 0.44, R.waist - 0.7], [sw * 0.46, R.waist + 0.7], [-sw * 0.44, R.waist + 0.7]]), 'pants', { sh: 0.5, lw: 0.4 });
        limb(g, [[sw * 0.2, R.waist + 0.6], [sw * 0.24, R.waist + 3.4]], 'pants', 0.55);
        limb(g, [[sw * 0.28, R.waist + 0.6], [sw * 0.36, R.waist + 3]], 'pants', 0.55);
        for (const x of [[-sw * 0.28, -sw * 0.1], [sw * 0.18, sw * 0.34]]) {
          part(g, P([[x[0], sh + 0.6], [x[1], sh + 0.6], [x[1] + 0.2, knee], [x[0] + 0.2, knee]]), W.vest, { sh: 0.6, inside: (h) => { h.fillStyle = C.gold[1]; h.fillRect(x[0] - 0.4, knee - 1.5, x[1] - x[0] + 1, 1.5); } });
        }
        part(g, E(R.hx + 0.6, sh + 3.2, 1.05, 1.05), 'gold', { sh: 0.4, lw: 0.35, inside: (h) => dot(h, R.hx + 0.35, sh + 2.95, 0.4, '#ffffff') });
      }
    }

    function boot(g, R, lx, y0, cuff) {
      const w = R.leg * 0.62, toe = 1.5 + R.leg * 0.3, b = R.boot;
      part(g, Q([lx - w, -b + y0], [[lx + w, -b + y0], [lx + w + toe * 0.6, -b * 0.45 + y0, lx + w + toe, -0.6 + y0], [lx - w - 0.2, -0.6 + y0], [lx - w - 0.3, -b * 0.4 + y0, lx - w, -b + y0]]), 'boot', { sh: 0.7 });
      if (cuff) part(g, RR(lx - w - 0.2, -b - 0.5 + y0, w * 2 + 0.6, 1.4, 0.5), 'leather', { sh: 0.4, lw: 0.4 });
    }
    /** The dancer's soft shoe: low, the toe a little pointed. */
    function slipper(g, R, lx, y0) {
      const w = R.leg * 0.52, toe = 1.4 + R.leg * 0.3, h = 1.9;
      part(g, Q([lx - w, -h + y0], [[lx + w * 0.5, -h - 0.1 + y0], [lx + w + toe * 0.6, -h * 0.5 + y0, lx + w + toe, -1 + y0], [lx + w + toe * 0.3, -0.25 + y0],
        [lx - w - 0.1, -0.25 + y0], [lx - w - 0.4, -h * 0.5 + y0, lx - w, -h + y0]]), 'slipper', { sh: 0.5 });
    }
    /** The far leg, then the near one; under a robe only the boots' toes show. */
    function legs(g, R, J2, W) {
      for (const s of [[J2.HjF, J2.Kf, J2.Af], [J2.HjN, J2.Kn, J2.An]]) {
        const A = s[2], y0 = A[1] - R.ankle;
        if (!W.legs) { part(g, E(A[0] + 0.8, -0.9 + y0, 2.1, 1.1), 'boot', { sh: 0.5, lw: 0.45 }); continue; }
        if (W.puff) {
          // loose trousers, widest round the knee and gathered at the ankle with a gold band; soft shoes
          const H = s[0], Kn = s[1], r = R.leg / 2, m1 = [lerp(H[0], Kn[0], 0.5), lerp(H[1], Kn[1], 0.5)], m2 = [lerp(Kn[0], A[0], 0.5), lerp(Kn[1], A[1], 0.5)];
          part(g, band([H, m1, Kn, m2, A, [A[0] + 0.3, y0 - 2.4]], [r * 1.15, r * 1.35, r * 1.5, r * 1.45, r * 1.2, r * 0.75]), W.legs, { sh: 0.7 });
          part(g, RR(A[0] + 0.3 - r * 0.85, y0 - 2.9, r * 1.7, 1, 0.45), 'gold', { sh: 0.3, lw: 0.35 });
          slipper(g, R, A[0] + 0.3, y0);
          continue;
        }
        limb(g, [s[0], s[1], A], W.legs, R.leg);
        boot(g, R, A[0], y0, true);
      }
    }

    // ---------------------------------------------------------------- arms and what they hold
    function hand(g, R, L, p) { part(g, E(p[0], p[1] + 0.3, R.arm * 0.6, R.arm * 0.56), L.skin, { sh: 0.5 }); }
    /** A wide sleeve from the shoulder to the hand, opening at the hand. */
    function bell(g, R, s, h, col) {
      const dx = h[0] - s[0], dy = h[1] - s[1], len = Math.hypot(dx, dy) || 1, w0 = R.arm * 0.62, w1 = R.arm * 1.15;
      g.save(); g.translate(s[0], s[1]); g.rotate(Math.atan2(dy, dx) - Math.PI / 2);
      part(g, Q([-w0, 0], [[-w0 * 1.1, len * 0.5, -w1, len + 0.2], [0, len + w1 * 0.55, w1, len + 0.2], [w0 * 1.1, len * 0.5, w0, 0], [0, -w0 * 0.8, -w0, 0]]), col, { sh: 0.9 });
      g.restore();
    }
    /** The dancer's arm: bare below a short puffed sleeve. */
    function bareArm(g, R, s, e, h, col, L) {
      limb(g, [s, e, h], L.skin, R.arm * 0.86);
      const m = [lerp(s[0], e[0], 0.6), lerp(s[1], e[1], 0.6)];
      part(g, band([s, m], [R.arm * 0.78, R.arm * 0.7]), col, { sh: 0.5, lw: 0.45 });
    }
    /** The dancer's folding fan, open over the hand: cream paper with a band of colour along the top, pleats,
     *  dark guard sticks and a gold tassel. A fan from the bag recolours the band (Gw.fan). */
    const FAN_R = [1.9, 8.4], FAN_A = [-152 * D, -28 * D];
    function fan(g, Gw) {
      const r0 = FAN_R[0], r1 = FAN_R[1], a0 = FAN_A[0], a1 = FAN_A[1], n = 10, bc = Gw.fan ? bk(Gw.fan) : C.dance;
      const sector = (ra, rb, b0, b1) => (q) => { q.moveTo(Math.cos(b0) * ra, Math.sin(b0) * ra); q.arc(0, 0, rb, b0, b1); q.arc(0, 0, ra, b1, b0, true); q.closePath(); };
      part(g, taper([[0.2, 0.9], [0.6, 2.6], [0.3, 4.2]], 0.32, 0.62), 'gold', { sh: 0.3, lw: 0.35 }); // the tassel
      part(g, sector(r0, r1, a0, a1), 'fan', { sh: 0.5, hl: 0.35, inside: (h) => {
        for (let i = 1; i < n; i += 2) { h.beginPath(); sector(0, r1 + 1, a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n)(h); h.fillStyle = 'rgba(120,80,40,0.1)'; h.fill(); } // the pleats
        h.beginPath(); sector(r1 * 0.68, r1 + 1, a0, a1)(h); h.fillStyle = bc[1]; h.fill();
        h.beginPath(); sector(r1 * 0.68, r1 * 0.76, a0, a1)(h); h.fillStyle = bc[0]; h.fill();
        for (let i = 1; i < n; i++) { const a = a0 + (a1 - a0) * i / n; line(h, [[Math.cos(a) * r0, Math.sin(a) * r0], [Math.cos(a) * r1, Math.sin(a) * r1]], 'rgba(90,55,30,0.45)', 0.2); }
      } });
      for (const a of [a0, a1]) part(g, taper([[0, 0], [Math.cos(a) * r1 * 0.55, Math.sin(a) * r1 * 0.55], [Math.cos(a) * (r1 + 0.3), Math.sin(a) * (r1 + 0.3)]], 0.42, 0.3), 'wood', { sh: 0.3, lw: 0.35 });
      part(g, E(0, 0, 0.75, 0.75), 'gold', { sh: 0.3, lw: 0.35 });
    }
    /** A ribbon of cloth along a smooth path through pts, w at its widest: it turns over every 1/twists of its
     *  length (narrow there, its back a little darker), and its ends taper. */
    function ribbon(g, pts, w, twists, phase) {
      const N = 30, n = pts.length, M = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N * (n - 1), k = Math.min(n - 2, Math.floor(t)), u = t - k;
        const a = pts[Math.max(0, k - 1)], b = pts[k], c = pts[k + 1], d = pts[Math.min(n - 1, k + 2)];
        const cr = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u);
        M.push([cr(0), cr(1)]);
      }
      const ph = phase || 0, half = (i) => { const t = i / N; return w * (0.16 + 0.84 * Math.abs(Math.cos(Math.PI * (t * twists + ph)))) * Math.min(1, 0.3 + t * 5, 0.2 + (1 - t) * 3.5); };
      // cut at each turn (where the cloth is edge-on) and draw the pieces in turn, front and back
      const cuts = [0];
      for (let i = 1; i < N; i++) { const t0 = (i - 1) / N * twists + ph, t1 = i / N * twists + ph; if (Math.floor(t0 + 0.5) !== Math.floor(t1 + 0.5)) cuts.push(i); }
      cuts.push(N);
      for (let k = 0; k + 1 < cuts.length; k++) {
        const seg = M.slice(cuts[k], cuts[k + 1] + 1), rad = seg.map((_, q) => half(cuts[k] + q));
        if (seg.length < 2) continue;
        part(g, band(seg, rad), (k + Math.floor(ph + 0.5)) & 1 ? 'shawlBack' : 'shawl', { sh: 0.35, hl: 0.3, lw: 0.35 });
      }
    }
    /** The dancer's shawl, a light scarf: its middle floats up behind the head ('back', drawn first), each end
     *  hangs from an elbow and trails behind in an S ('far' behind the body, 'near' in front). */
    function shawl(g, R, J2, P2, which) {
      const s = P2.hair || 0, T = J2.T;
      if (which === 'back') {
        ribbon(g, [J2.En, T([-R.sw * 1.18 + s * 0.3, R.sh - 4.6]), T([R.hx - 0.5 + s * 0.4, R.hy - 1.2]), T([R.sw * 1.12 + s * 0.3, R.sh - 4.2]), J2.Ef], 1, 2.2, 0.15);
        return;
      }
      const near = which === 'near', e = near ? J2.En : J2.Ef, k = near ? 1 : 0.85;
      ribbon(g, [e, [e[0] - 1.2 + s * 0.2, e[1] + 4 * k], [e[0] - 0.3 + s * 0.7, e[1] + 8.4 * k], [e[0] - 2.4 + s * 1.3, e[1] + 13 * k]], 1.2, 1.6, near ? 0.3 : 0.6);
    }
    function sword(g, Gw) {
      const BL = 15, blade = Gw.blade ? bk(Gw.blade) : 'steel';
      part(g, P([[-0.9, -1.8], [0.9, -1.8], [0.9, -BL + 2.2], [0, -BL], [-0.9, -BL + 2.2]]), blade, { sh: 0.7, hl: 0.4, inside: (h) => line(h, [[0, -2.8], [0, -BL + 2.2]], 'rgba(255,255,255,0.8)', 0.35) });
      part(g, RR(-3.2, -2.4, 6.4, 1.4, 0.6), 'gold', { sh: 0.5, lw: 0.45 });
      part(g, RR(-0.7, -1.2, 1.4, 3.4, 0.4), 'wood', { sh: 0.4, lw: 0.4 });
      part(g, E(0, 2.6, 0.95, 0.95), 'gold', { sh: 0.4, lw: 0.4 });
    }
    const STAFF = [-26, 12], POLE = [-29, 13];
    function staff(g, Gw, glow) {
      const top = STAFF[0], bot = STAFF[1], wood = Gw.staff ? bk(Gw.staff) : 'wood';
      if (Gw.branch) {
        // two coral twigs, one near the head and one below the hand
        part(g, taper([[0.3, top + 6.4], [2.2, top + 4.8], [2.9, top + 2.6]], 0.5, 0.28), bk(Gw.branch), { sh: 0.3, lw: 0.35 });
        part(g, taper([[0.3, bot - 5], [2.4, bot - 6.6], [3.1, bot - 8.8]], 0.5, 0.28), bk(Gw.branch), { sh: 0.3, lw: 0.35 });
      }
      part(g, RR(-0.6, top, 1.2, bot - top, 0.5), wood, { sh: 0.4, lw: 0.45 });
      glowAt(g, 0, top - 2.6, 4 + 3 * glow, '255,240,160', 0.6 * Math.min(1, glow));
      part(g, Q([-2.3, top], [[-2.1, top + 1.8], [0, top + 2.8, 2.1, top + 1.8], [2.3, top], [0, top + 1.2, -2.3, top]]), 'gold', { sh: 0.4, lw: 0.4 });
      part(g, STAR(0, top - 2.8, 3.6, 1.6), 'glass', { sh: 0.6, hl: 0.4, inside: (k) => dot(k, -0.4, top - 3.3, 0.6, '#ffffff') });
    }
    function pole(g, Gw) {
      const top = POLE[0], bot = POLE[1], wood = Gw.pole ? bk(Gw.pole) : 'wood';
      part(g, RR(-0.6, top, 1.2, bot - top, 0.5), wood, { sh: 0.4, lw: 0.45 });
      // the curl at the top turns forward, so the lantern hangs out away from the face
      part(g, taper([[0, top + 0.4], [0.4, top - 1.8], [2, top - 3], [3.8, top - 2.6], [4.6, top - 1.2]], 0.6, 0.45), wood, { sh: 0.4, hl: 0.3, lw: 0.4 });
    }
    function lantern(g, fh, a, Gw, glow) {
      // it hangs straight down from the curl's end, however the pole leans
      const k = rotP([4.6, POLE[0] - 1.2], a), lx = fh[0] + k[0], hy = fh[1] + k[1], ly = hy + 5;
      stroke(g, [[lx, hy], [lx, ly - 3.8]], '#43475c', 0.35);
      glowAt(g, lx, ly, 3.5 + 2.6 * glow, '255,226,140', 0.6 * Math.min(1, glow));
      part(g, P([[lx - 2, ly - 2.6], [lx + 2, ly - 2.6], [lx + 1.2, ly - 3.8], [lx - 1.2, ly - 3.8]]), 'iron', { sh: 0.4, lw: 0.4 });
      part(g, RR(lx - 2.3, ly - 2.6, 4.6, 5.4, 1), 'iron', { sh: 0.5, lw: 0.45 });
      part(g, RR(lx - 1.5, ly - 2, 3, 4.2, 0.6), Gw.glass ? bk(Gw.glass) : 'glass', { sh: 0.5, hl: 0.3, lw: 0.3, inside: (h) => oval(h, lx, ly + 0.2, 0.7, 1.1, '#ffffff') });
      part(g, RR(lx - 1.6, ly + 2.5, 3.2, 1, 0.4), 'iron', { sh: 0.3, lw: 0.35 });
    }
    /** The longbow in the far hand; while it is drawn, the string goes back to the near hand with an arrow on it. */
    function bow(g, J2, P2, Gw) {
      const fh = J2.fh, a = P2.wa * D;
      const W = (x, y) => { const r = rotP([x, y], a); return [fh[0] + r[0], fh[1] + r[1]]; };
      const A = W(-3.3, -16), K2 = W(4.5, -0.2), B = W(-4.5, 15.8);
      const q = (t) => { const u = 1 - t; return [u * u * A[0] + 2 * u * t * K2[0] + t * t * B[0], u * u * A[1] + 2 * u * t * K2[1] + t * t * B[1]]; };
      const mid = q(0.5), nock = P2.pull > 0 ? [J2.nh[0] + 0.4, J2.nh[1] - 0.2] : null;
      stroke(g, nock ? [A, nock, B] : [A, B], '#5a4838', 0.32);
      if (nock) {
        const dx = mid[0] - nock[0], dy = mid[1] - nock[1], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, tip = [mid[0] + ux * 4.5, mid[1] + uy * 4.5];
        limb(g, [nock, tip], 'wood', 0.45);
        part(g, P([[tip[0] + ux * 1.6, tip[1] + uy * 1.6], [tip[0] - uy * 0.8, tip[1] + ux * 0.8], [tip[0] + uy * 0.8, tip[1] - ux * 0.8]]), 'steel', { sh: 0.3, lw: 0.35 });
        part(g, P([[nock[0], nock[1]], [nock[0] + ux * 2.2 - uy * 1.1, nock[1] + uy * 2.2 + ux * 1.1], [nock[0] + ux * 2.6, nock[1] + uy * 2.6], [nock[0] + ux * 2.2 + uy * 1.1, nock[1] + uy * 2.2 - ux * 1.1]]), 'shield', { sh: 0.3, lw: 0.35 });
      }
      const wood = Gw.bow ? bk(Gw.bow) : 'wood';
      for (const half of [[0, 0.5], [1, 0.5]]) {
        const pts = []; for (let i = 0; i <= 10; i++) pts.push(q(half[0] + (half[1] - half[0]) * i / 10));
        part(g, taper(pts, 0.32, 0.72), wood, { sh: 0.4, hl: 0.3, lw: 0.4 });
      }
      const grip = Gw.grip ? bk(Gw.grip) : 'leather';
      if (Gw.grip) part(g, taper([mid, [mid[0] + 0.7, mid[1] + 2.2], [mid[0] + 0.2, mid[1] + 4.2]], 0.45, 0.22), grip, { sh: 0.3, lw: 0.3 }); // the wrap's loose end
      part(g, E(mid[0], mid[1], 1, 1.7, a), grip, { sh: 0.4, lw: 0.4 });
    }
    /** The far arm with the weapon in its hand (behind the trunk, or in front of it while it strikes). */
    function farArm(g, job, R, J2, P2, L, W, Gw, unarmed) {
      const fh = J2.fh;
      if (job === 'stargazer' || job === 'lamplighter') bell(g, R, J2.Sf, fh, W.top);
      else if (job === 'dancer') bareArm(g, R, J2.Sf, J2.Ef, fh, W.top, L);
      else limb(g, [J2.Sf, J2.Ef, fh], W.top, R.arm);
      if (!unarmed) {
        if (job === 'lookout') bow(g, J2, P2, Gw);
        else {
          g.save(); g.translate(fh[0], fh[1]); g.rotate(P2.wa * D);
          if (job === 'swordsman') sword(g, Gw); else if (job === 'stargazer') staff(g, Gw, P2.glow); else if (job === 'dancer') fan(g, Gw); else pole(g, Gw);
          g.restore();
          if (job === 'lamplighter') lantern(g, fh, P2.wa * D, Gw, P2.glow);
        }
      }
      hand(g, R, L, fh);
    }
    // the old swordsman's shield (jobs.md): every scratch a dark cut with a bright edge
    const SCRATCH = [[-0.7, -0.5, -0.2, -0.85], [-0.85, 0.15, -0.3, -0.3], [0.15, 0.5, 0.75, -0.15], [-0.4, 0.7, 0.3, 0.9], [0.4, -0.8, 0.8, -0.4], [-0.75, 0.5, -0.5, 0.85]];
    function nearArm(g, job, R, J2, L, W, elder) {
      if (job === 'stargazer' || job === 'lamplighter') bell(g, R, J2.Sn, J2.nh, W.top);
      else if (job === 'dancer') bareArm(g, R, J2.Sn, J2.En, J2.nh, W.top, L);
      else limb(g, [J2.Sn, J2.En, J2.nh], W.top, R.arm);
      hand(g, R, L, J2.nh);
      if (job === 'swordsman') {
        // the round shield on the near arm, and the shoulder's pad over the arm
        const cx = J2.nh[0] - 0.4, cy = J2.nh[1] - 1.4, rx = lerp(3.9, 3.5, R.f), ry = lerp(5.5, 5.1, R.f);
        part(g, E(cx, cy, rx, ry), 'steel', { sh: 0.9, inside: (h) => [[0, -ry * 0.82], [rx * 0.8, 0], [0, ry * 0.82], [-rx * 0.8, 0]].forEach((d) => dot(h, cx + d[0], cy + d[1], 0.4, '#ffffff')) });
        part(g, E(cx + 0.4, cy, rx * 0.72, ry * 0.75), 'shield', { lw: 0.4, inside: elder ? (h) => {
          for (const s of SCRATCH) line(h, [[cx + s[0] * rx * 0.7, cy + s[1] * ry * 0.7], [cx + s[2] * rx * 0.7, cy + s[3] * ry * 0.7]], 'rgba(60,30,20,0.75)', 0.35);
          for (const s of SCRATCH) line(h, [[cx + s[0] * rx * 0.7 + 0.2, cy + s[1] * ry * 0.7 + 0.2], [cx + s[2] * rx * 0.7 + 0.2, cy + s[3] * ry * 0.7 + 0.2]], 'rgba(255,240,220,0.6)', 0.22);
        } : null });
        part(g, E(cx + 0.9, cy, rx * 0.3, ry * 0.29), 'gold', { sh: 0.5, lw: 0.4 });
        part(g, E(J2.Sn[0] + 0.4, J2.Sn[1] - 0.36, 2.8 * lerp(1, 0.8, R.f), 1.9 * lerp(1, 0.8, R.f)), W.vest, { sh: 0.7 });
      }
    }

    // ---------------------------------------------------------------- one picture
    const FEET = 31.4, K = 1.95;                  // the soles below the point a figure stands on; its scale
    const HEAD_AT = [-1, -25.5], HEAD_K = 3.4, HEAD_C = [0.5, -32.4]; // the bare head fills the box the maker's choices use
    function paint(job) {
      return function (g, St, anim, fr, o) {
        const J = JOBS[job], EL = o.elder ? ELDERS[job] : null;
        const look = Object.assign({}, J.look, EL ? EL.look : o.look || {});
        const R = rig(look.sex === 'f' ? 'f' : 'm');
        const P2 = pose(job, anim, fr, R);
        if (EL) P2.lean += 3; // a master stoops a little
        const nod = clamp(o.nod | 0, 0, 2);
        if (nod) { P2.tilt += nod * 7; P2.lean += nod; if (nod === 2) P2.face = 'blink'; }
        const L = { skin: SKIN[look.skin] || SKIN.tan, hair: EL ? bk(EL.hair) : HAIR[look.hairColor] || HAIR.chestnut,
          eye: (!EL && EYE[look.hairColor]) || EYE.chestnut, style: EL ? look.hair : STYLE[R.fem ? 'f' : 'm'][look.hair] || 'spiky', face: look.face };
        ink = o.lines ? PAPER[0] : null;
        lineK = clamp(0.8 * Math.pow(St.u / 0.76, 0.6) / (0.55 * (o.head ? HEAD_K : K) * St.u), 0.25, 1.6);
        g.save();
        try {
          if (o.head) {
            // the head alone and bare (no hat, nothing carried), so a look reads the same on every job
            g.translate(HEAD_AT[0], HEAD_AT[1]); g.scale(HEAD_K, HEAD_K); g.translate(-HEAD_C[0], -HEAD_C[1]);
            hairBack(g, R, L, 0); neck(g, R, L); head(g, R, L, job, { bare: true });
            return 0;
          }
          g.translate(0, FEET); g.scale(K, K);
          const J2 = joints(R, P2), G = EL ? gearOf(null) : gearOf(o), W = outfit(job, G.body), Gw = G.hand || {};
          if (!ink) shadow(g, P2.x * 0.4, 0, 20);
          const dancer = job === 'dancer';
          if (dancer) shawl(g, R, J2, P2, 'back');
          if (W.cape) inTorso(g, J2, () => cape(g, R, W.cape));
          inHead(g, J2, R, () => hairBack(g, R, L, P2.hair));
          if (job === 'lookout') inTorso(g, J2, () => quiver(g, R));
          if (!P2.front) { if (dancer) shawl(g, R, J2, P2, 'far'); farArm(g, job, R, J2, P2, L, W, Gw, o.unarmed); }
          legs(g, R, J2, W);
          inTorso(g, J2, () => body(g, job, R, W, L, P2.hair));
          inHead(g, J2, R, () => head(g, R, L, job, { expr: P2.face, hat: G.head && G.head.hat, elder: EL, hatCol: W.top }));
          nearArm(g, job, R, J2, L, W, !!EL);
          if (dancer) shawl(g, R, J2, P2, 'near');
          if (P2.front) { if (dancer) shawl(g, R, J2, P2, 'far'); farArm(g, job, R, J2, P2, L, W, Gw, o.unarmed); }
          if (P2.star && !ink) {
            const s = job === 'stargazer' && anim === 'attack' ? (() => { const k = rotP([0, STAFF[0] - 2.8], P2.wa * D); return [J2.fh[0] + k[0], J2.fh[1] + k[1]]; })() : J2.T([R.hx - R.hw * 0.85, R.top + 0.4]);
            part(g, STAR(s[0], s[1], anim === 'attack' ? 4.6 : 2.8, anim === 'attack' ? 1.9 : 1.2), 'star', { sh: 0.3, lw: 0.4 });
          }
          if (P2.sweat && !ink) {
            const s = J2.T([R.hx + R.hw * 0.66, R.hy - R.h * 0.22]);
            part(g, Q([s[0], s[1] - 1.7], [[s[0] + 1.3, s[1] + 0.3, s[0], s[1] + 0.8], [s[0] - 1.3, s[1] + 0.3, s[0], s[1] - 1.7]]), ['#e8f6ff', '#bfe2f6', '#86bfe0'], { sh: 0.2, lw: 0.3 });
          }
          return P2.flash;
        } finally {
          g.restore();
          lineK = 1; ink = null;
        }
      };
    }
    /** Line weight and ink for drawings made outside paint (the monsters): k 1 at the game's size. */
    function use(k, col) { lineK = k; ink = col || null; }
    return { paint: paint, kit: { part, stroke, limb, dot, oval, shadow, E, P, RR, SM, Q, taper, STAR, use, LINE } };
  })();

  // <palette-checked>
  // ---------------------------------------------------------------- people in the pen: the Swordsman
  // About 5.5 heads (art-bible 0.7): at its size a man is 82 game px from the soles to the top of the hair, a
  // woman 77. Told apart by the outline, not the colour: his short hair, the two tails of his headband,
  // wider shoulders and a basket on his back; her ponytail (or her hair), a coat to the knee, the knot
  // of her sash and a bag across her. The face is always straight on and the same both sides; the body
  // turns three-quarters to where it faces. Drawn in figure units (100 = a man's height, soles at 0),
  // the near side on the right: the sword in the near hand, outside the body, never across the face.
  const Inkman = (function () {
    const RIG = {
      m: { k: 1, sh: [12.6, -74], sf: [-10.8, -74.6], hn: [5.6, -48], hf: [-4.6, -48.6], an: [9.6, -5.5], af: [-6.4, -7], wn: [17.4, -52.5], wf: [-15, -49.5], ua: 13.6, fa: 11, th: 23, sn: 20.2, arm: [8.6, 6.4], leg: [9.4, 6.4] },
      f: { k: 0.94, sh: [10.4, -74.4], sf: [-8.8, -74.8], hn: [5, -48], hf: [-4.2, -48.4], an: [8.4, -5.5], af: [-5.8, -7], wn: [15.4, -53], wf: [-12.6, -50], ua: 13.4, fa: 10.6, th: 23, sn: 20.2, arm: [7.2, 5.4], leg: [8.2, 5.6] },
    };
    const HX = 1, HIP = [0.5, -48], NECK = [1, -80];
    // the looks the maker offers, in the pen's inks: skin over or under the next ink, hair any ink
    const SKIN = { fair: mixInk('skin', 'cream', 0.55), tan: IK.skin, deep: mixInk('brown', 'skin', 0.7) };
    const HAIR = { chestnut: IK.hair, sun: IK.ochre, mint: IK.green, berry: IK.pink, plum: IK.lilac, silver: IK.gray };
    // the hair choices per sex (save.js keeps short, ponytail, bob)
    const STYLE = { m: { short: 'short', ponytail: 'curls', bob: 'swept' }, f: { short: 'bob', ponytail: 'tail', bob: 'long' } };
    const WEAR = {
      m: { coat: IK.blue, collar: IK.cream, sash: IK.ochre, legs: IK.hair },
      f: { coat: IK.cream, collar: IK.cream, sash: IK.per, legs: IK.brown },
    };
    // Gear from the bag (items.js looks, GEAR above), in the pen's inks: a weapon's wood is its blade;
    // the clothes take the coat's place (the grass cloak also hangs down the back, the barkcloth
    // carries its black grain); a hat takes the headband's (or her hair tie's) place.
    const BLADE_INK = { cassia: mixInk('brown', 'ochre', 0.35), apple: mixInk('per', 'brown', 0.45), plane: mixInk('ochre', 'cream', 0.5) };
    const COAT_INK = { grasscloak: IK.green, barkcloth: mixInk('brown', 'cream', 0.45), beetleaf: mixInk('green', 'cream', 0.3) };
    const RIB_INK = mixInk('per', 'key', 0.15), SNAIL_INK = mixInk('ochre', 'cream', 0.45), WHORL_INK = mixInk('brown', 'key', 0.2);
    const CLOAK_INK = mixInk('green', 'key', 0.18), GRAIN_INK = mixInk('key', 'brown', 0.25);
    const RED_GOLD_INK = mixInk('ochre', 'per', 0.55);
    // The Archer (block 5) in the same pen and on the same body: green to his blue and her cream, a
    // quiver on the back for his basket and her bag, a longbow in the near hand held slanting out from
    // the body (art-bible 4: never across the face), and no headband: a feather in his hair, an ochre
    // tie in hers. Told from the Swordsman by the bow and the quiver first, then the green.
    const WEAR_BOW = {
      m: { coat: IK.green, collar: IK.cream, sash: IK.brown, legs: IK.hair },
      f: { coat: IK.green, collar: IK.cream, sash: IK.ochre, legs: IK.brown },
    };
    const BOW_INK = { cassiaBow: BLADE_INK.cassia, appleBow: BLADE_INK.apple, planeBow: BLADE_INK.plane };
    const QUIVER_INK = mixInk('brown', 'key', 0.2);

    // How he moves (art-bible 5). Every frame is two halves drawn apart: the legs (legsOf) and the rest
    // (upper), so a cut or a hit can go on over legs that keep running and no foot slides (World.draw
    // lays the upper half on the legs' hips).
    //
    // The cuts. Sword angles: 0 up, 90 forward, 180 down, -90 back, clockwise while he faces right; the
    // game sweeps the brush stroke of a cut the same way round and lands it on frame 3, where the blade
    // points at the middle of the stroke. 'attack', the forehand for a beast in front: cocked back over
    // the near shoulder, over the top, through the front and down. 'back', the backhand for a beast
    // behind (he does not turn round while he runs): cocked high in front, over his head, across his
    // chest to the back and down. The blade passes over the hair and under the chin, never across the
    // face (art-bible 4). A cut back up (the second of a volley) plays the same frames from 3 to 0.
    // Per frame: [bob, lean, sword hand x, y, sword angle, other hand x, y, face, near foot, far foot,
    // sway, elbow: the side the sword arm's elbow bends to [x, y]].
    const SWING = {
      attack: [
        [0.2, -2, 18, -71, -10, -12, -57, 'focus', 0, 0, -0.5, [1, 0]],
        [0.6, -5, 19, -94, -45, -10, -60, 'focus', -1, 0.4, -1, [1, 0]],
        [0.2, 3, 25, -88, 30, -14, -55, 'focus', 3, -1.2, 1, [1, 0]],
        [-0.6, 9, 36, -68, 90, -19, -50, 'focus', 5, -2, 2.5, [1, 0.3]],
        [-0.4, 8, 28, -52, 155, -18, -50, 'normal', 5, -2, 1.5, [1, 0.3]],
        [0, 3, 21, -55, 75, -15, -51, 'normal', 2, -0.8, 0.5, [1, 0]],
      ],
      back: [
        [0.2, 2, 22, -75, 40, -13, -55, 'focus', 0, 0, 0.5, [1, 0.5]],
        [0.6, 4, 20, -95, 25, -11, -57, 'focus', 0, 1, 1, [1, 0]],
        [0.2, -3, 17, -98, -40, -16, -54, 'focus', 0.6, -2, -1, [1, 0]],
        [-0.6, -7, -9, -70, -92, -17, -50, 'focus', 1.4, -5, -2.5, [0.3, 1]],
        [-0.4, -6, -5, -56, -150, -18, -48, 'normal', 1.4, -5, -1.5, [1, 0.4]],
        [0, -2, 10, -56, 160, -15, -50, 'normal', 0.6, -2, -0.5, [1, 0]],
      ],
    };
    // Whirlwind (旋風斬): he spins round once and a half on the spot, the sword held straight out, so
    // its tip goes round him the way the brush does (clockwise on the screen while he faces right):
    // wound up behind, then out to his front (R), toward you (F: the blade short and over his body),
    // to his back (L: the picture turned round), away from you (B: the blade short and behind him)
    // and on. The game plays it once for each Whirlwind, over legs that keep running.
    // Per frame: as SWING, then [turned round, the blade behind the body, how long the blade looks].
    const WHIRL = [
      [1.5, -6, -6, -66, -100, 14, -56, 'focus', 2, -3, -2, [0, 1], 0, 1, 1],
      [0.6, 6, 35, -67, 90, -16, -58, 'focus', 2, -3, 2, [0, -1], 0, 0, 1],
      [0.8, 1, 12, -58, 140, -15, -56, 'focus', 2, -3, 3, [1, 0], 0, 0, 0.65],
      [0.6, 6, 35, -67, 90, -16, -58, 'focus', 2, -3, 3, [0, -1], 1, 0, 1],
      [0.8, 1, -4, -74, -25, -15, -56, 'focus', 2, -3, 3, [1, 0], 1, 1, 0.75],
      [0.6, 6, 35, -67, 90, -16, -58, 'focus', 2, -3, 3, [0, -1], 0, 0, 1],
      [0.8, 1, 12, -58, 140, -15, -56, 'focus', 2, -3, 3, [1, 0], 0, 0, 0.65],
      [0.6, 6, 35, -67, 90, -16, -58, 'focus', 2, -3, 2, [0, -1], 1, 0, 1],
      [0.8, 1, -4, -74, -25, -15, -56, 'normal', 2, -3, 1, [1, 0], 1, 1, 0.75],
    ];
    // The Archer's shot ('attack'; she has no backhand: she turns to the monster, and running she turns
    // only the upper half, the legs running on): the bow comes up in the near hand, the far hand nocks
    // and draws to the chest, looses on frame 3 (where the game lets the arrow go) and lets the bow
    // down. The bow stands out in front at shoulder height, below the face. Per frame: as SWING (the
    // near hand holds the bow at its grip, its angle 0 upright and + its top leaning forward), then
    // [how far the string is drawn 0..1, an arrow on it].
    const SHOOT = [
      [0.3, 2, 27, -66, 14, 22, -67, 'focus', 2, -1, 0, [0, 1], 0.1, 1],
      [0.5, 1, 32, -71, 10, 13, -71, 'focus', 3, -1.5, 0.5, [0, 1], 0.6, 1],
      [0.4, 0, 35, -73, 8, 5, -73, 'focus', 3, -2, 1, [0, 1], 1, 1],
      [0, 3, 35, -73, 8, -3, -75, 'focus', 3, -2, 1.5, [0, 1], 0, 0],
      [0, 3, 31, -69, 12, -6, -69, 'normal', 2.5, -1.5, 1, [0, 1], 0, 0],
      [0, 2, 25, -62, 18, -9, -60, 'normal', 1.5, -1, 0.5, [0, 1], 0, 0],
    ];
    /** The cuts a job's art has: the Swordsman's strokes, the Archer's shot. */
    const strokesOf = (job) => (job === 'lookout' ? { attack: SHOOT } : SWING);
    // Hit: he flinches where he stands, whichever side it came from: ducks, pulls his hands in, then
    // straightens. [bob, lean, tilt, sword hand x, y, sword angle, other hand x, y, flash]
    const HURT = [
      [2.4, 1, 3, 14, -60, 8, -12, -58, 0.55],
      [1.6, 1, 2, 15, -58, 12, -13, -56, 0.25],
      [0.8, 1.5, 1, 16, -55, 18, -14, -52, 0],
      [0, 2, 0, 17, -53, 22, -15, -50, 0],
    ];
    // Running: 200 px a second is about two and a half heights, a run, not a walk. Each foot is down
    // for three of the eight frames, going back STRIDE units a frame under the body, then kicks up
    // behind and swings through; the other foot four frames later, so both are up between steps. The
    // hips sit low (RUN_BOB) so the long step reaches the ground. The game picks the frame from the
    // distance run (World.stride), so a foot on the ground stays put at any speed.
    const STRIDE = 16;
    const GAIT = [[1, 0], [0, 0], [-1, 0], [-1.15, 6.5], [-0.35, 9], [0.45, 7], [1.05, 3.6], [1.2, 1.2]]; // one foot: [x in strides, lift]
    const RUN_BOB = [3, 4.2, 3, 1.8, 3, 4.2, 3, 1.8];
    const REST = 25;
    /** The upper half's pose: everything but the legs (job: whose cuts; the Swordsman's by default). */
    function upper(anim, f, R, job) {
      const P = { x: 0, bob: 0, lean: 2, tilt: 0, wh: R.wn.slice(), oh: R.wf.slice(), wa: REST, face: 'normal', sway: 0, flash: 0, eln: [1, 0], mir: 0, behind: 0, blade: 1, pull: 0, nock: 0, front: 0 };
      const SWING = strokesOf(job);
      if (anim === 'idle') {
        const s = Math.sin((f / 8) * TAU);
        P.bob = 0.7 * s; P.wh[1] += 0.6 * s; P.oh[1] += 0.5 * s; P.tilt = 1.2 * s; P.wa += 1.5 * s; P.sway = s;
        if (f === 6) P.face = 'blink';
      } else if (anim === 'walk') {
        // the arms swing against the legs: the sword arm forward while its own foot is back
        const sN = -GAIT[f][0] / 1.2, sF = -GAIT[(f + 4) % 8][0] / 1.2;
        P.bob = RUN_BOB[f]; P.lean = 8; P.tilt = -1; P.sway = -2 - Math.cos((f / 8) * TAU * 2);
        P.wh = [R.wn[0] - 1 + 4 * sN, R.wn[1] - 4 - 2 * Math.max(0, sN)]; P.wa = REST + 6 * sN;
        P.oh = [R.wf[0] + 2 + 8 * sF, R.wf[1] - 4 - 3 * Math.max(0, sF)];
      } else if (SWING[anim] || anim === 'whirl') {
        const K = (SWING[anim] || WHIRL)[f];
        P.bob = K[0]; P.lean = K[1]; P.wh = [K[2], K[3]]; P.wa = K[4]; P.oh = [K[5], K[6]]; P.face = K[7]; P.sway = K[10]; P.eln = K[11];
        if (anim === 'whirl') { P.mir = K[12]; P.behind = K[13]; P.blade = K[14]; }
        if (job === 'lookout') { P.pull = K[12]; P.nock = K[13]; P.front = 1; } // her drawing hand comes out over the chest
      } else if (anim === 'hurt') {
        const K = HURT[f];
        P.bob = K[0]; P.lean = K[1]; P.tilt = K[2]; P.wh = [K[3], K[4]]; P.wa = K[5]; P.oh = [K[6], K[7]]; P.flash = K[8];
        P.face = f < 3 ? 'hurt' : 'normal'; P.sway = [2, 1.4, 0.8, 0][f];
      }
      if (job === 'lookout' && !SWING[anim]) P.wa -= 13; // the bow hangs straighter than the sword, its foot clear of the legs
      return P;
    }
    /** The legs' pose: the hips' drop and where each ankle goes. */
    function legsOf(anim, f, R, job) {
      const P = { x: 0, bob: 0, an: R.an.slice(), af: R.af.slice(), flash: 0, mir: 0 };
      const SWING = strokesOf(job);
      if (anim === 'walk') {
        const n = GAIT[f], fr = GAIT[(f + 4) % 8];
        P.bob = RUN_BOB[f];
        P.an = [R.hn[0] + 1.5 + n[0] * STRIDE, R.an[1] - n[1]];
        P.af = [R.hf[0] - 1.5 + fr[0] * STRIDE, R.af[1] - fr[1]];
      } else if (SWING[anim] || anim === 'whirl') {
        const K = (SWING[anim] || WHIRL)[f];
        P.bob = K[0]; P.an[0] += K[8]; P.af[0] += K[9];
        if (anim === 'whirl') P.mir = K[12]; // standing, the feet turn with him
      } else if (anim === 'hurt') {
        P.bob = HURT[f][0]; P.flash = HURT[f][8];
      }
      return P;
    }
    /** A joint between a and b that bends toward `out` (a number: +1 the right, -1 the left; or [x, y]). */
    function bend(a, b, l1, l2, out) {
      const A = { x: a[0], y: a[1] }, B = { x: b[0], y: b[1] }, p = reach(A, B, l1, l2, 1), q = reach(A, B, l1, l2, -1);
      const v = typeof out === 'number' ? [out, 0] : out;
      const j = (p.j.x - q.j.x) * v[0] + (p.j.y - q.j.y) * v[1] >= 0 ? p : q;
      return [[j.j.x, j.j.y], [j.b.x, j.b.y]];
    }
    function joints(R, P, G) {
      const L = P.lean * D, c = Math.cos(L), s = Math.sin(L);
      const T = (q) => { const x = q[0] - HIP[0], y = q[1] - HIP[1]; return [HIP[0] + P.x + x * c - y * s, HIP[1] + P.bob + x * s + y * c]; };
      const Sn = T(R.sh), Sf = T(R.sf);
      const an = bend(Sn, [P.wh[0] + P.x, P.wh[1] + P.bob], R.ua, R.fa, P.eln), af = bend(Sf, [P.oh[0] + P.x, P.oh[1] + P.bob], R.ua, R.fa, -1);
      const Hn = [R.hn[0] + G.x, R.hn[1] + G.bob], Hf = [R.hf[0] + G.x, R.hf[1] + G.bob];
      const ln = bend(Hn, G.an, R.th, R.sn, 1), lf = bend(Hf, G.af, R.th, R.sn, 1);
      return { L: L, T: T, Sn: Sn, Sf: Sf, En: an[0], Wn: an[1], Ef: af[0], Wf: af[1], Hn: Hn, Kn: ln[0], An: ln[1], Hf: Hf, Kf: lf[0], Af: lf[1] };
    }
    function inTorso(g, P, J, fn) { g.save(); g.translate(HIP[0] + P.x, HIP[1] + P.bob); g.rotate(J.L); g.translate(-HIP[0], -HIP[1]); fn(); g.restore(); }
    function inHead(g, P, J, fn) { inTorso(g, P, J, () => { g.translate(NECK[0], NECK[1]); g.rotate(P.tilt * D - J.L * 0.4); g.translate(-NECK[0], -NECK[1]); fn(); }); }

    const DT = PALETTE.px.detail;
    function hand(g, W, E, r, skin, sd) {
      const dx = W[0] - E[0], dy = W[1] - E[1], l = Math.hypot(dx, dy) || 1;
      shp(g, oval(W[0] + (dx / l) * 1.4, W[1] + (dy / l) * 1.4, r, r * 0.96, 12), skin, { flat: true, sd: sd });
    }
    function sword(g, W, a, sd, len, wood) {
      g.save(); g.translate(W[0], W[1]); g.rotate(a * D); if (len && len !== 1) g.scale(1, len); // len < 1: pointing at you or away
      // wide enough that the cream shows between its two edge lines at game size; a wooden one shows its grain
      shp(g, [[-2.7, -4], [2.7, -4], [2.5, -30], [0, -36], [-2.5, -30]], wood || 'cream', { sd: sd, hk: 0.45, line: DT * 1.7 });
      if (wood) penLine(g, [[0.4, -6], [-0.3, -18], [0.3, -29]], DT * 0.8, sd + 5, null, 0.3);
      shp(g, S2([[-1.3, 4.6], [1.3, 4.6], [1.3, -3.2], [-1.3, -3.2]]), 'brown', { flat: true, line: DT * 1.4, sd: sd + 2 });
      shp(g, S2([[-5, -2.6], [5, -2.6], [5.4, -4.6], [-5.4, -4.6]]), 'ochre', { flat: true, line: DT * 1.5, sd: sd + 3 });
      shp(g, oval(0, 5.8, 1.7, 1.6, 10), 'ochre', { flat: true, line: DT * 1.3, sd: sd + 4 });
      g.restore();
    }
    /**
     * The Archer's longbow held at its grip in W, its top leaning a degrees forward: two limbs curving
     * back toward her at the tips, a cream wrap at the grip, the string straight between the tips, or
     * drawn back to the drawing hand H with an arrow on it (nock), its head past the bow.
     */
    function longbow(g, W, a, sd, wood, H, nock) {
      const c = Math.cos(a * D), s = Math.sin(a * D), at = (x, y) => [W[0] + x * c - y * s, W[1] + x * s + y * c];
      const L = 28, top = [[-5, -L], [-1.6, -L * 0.78], [1.1, -L * 0.5], [1.5, -L * 0.25], [0.8, 0]];
      const T1 = at(-5, -L), T2 = at(-5, L);
      if (H && nock) {
        const ux = W[0] - H[0], uy = W[1] - H[1], l = Math.hypot(ux, uy) || 1, dx = ux / l, dy = uy / l, tip = [W[0] + dx * 9, W[1] + dy * 9];
        penLine(g, [H, tip], DT * 3, sd + 10, IK.key, 0);
        penLine(g, [H, tip], DT * 1.2, sd + 11, IK.brown, 0);
        shp(g, [[tip[0] + dx * 4.4, tip[1] + dy * 4.4], [tip[0] - dy * 2.2, tip[1] + dx * 2.2], [tip[0] + dx * 0.6, tip[1] + dy * 0.6], [tip[0] + dy * 2.2, tip[1] - dx * 2.2]], 'gray', { flat: true, line: DT * 1.2, sd: sd + 12 });
        shp(g, [[H[0] + dx * 1, H[1] + dy * 1], [H[0] + dx * 5.4 - dy * 2.2, H[1] + dy * 5.4 + dx * 2.2], [H[0] + dx * 4, H[1] + dy * 4], [H[0] + dx * 5.4 + dy * 2.2, H[1] + dy * 5.4 - dx * 2.2]], 'cream', { flat: true, line: DT * 1.1, sd: sd + 13 });
      }
      penLine(g, H ? [T1, H, T2] : [T1, T2], DT * 0.9, sd + 1, null, 0);
      g.save(); g.translate(W[0], W[1]); g.rotate(a * D);
      shp(g, bone(top, 1.8, 3.6), wood || 'brown', { flat: true, line: DT * 1.5, sd: sd + 2 });
      shp(g, bone(top.map(([x, y]) => [x, -y]), 1.8, 3.6), wood || 'brown', { flat: true, line: DT * 1.5, sd: sd + 3 });
      shp(g, S2([[-1.4, -4.4], [3, -4.4], [3, 4.4], [-1.4, 4.4]]), 'cream', { flat: true, line: DT * 1.3, sd: sd + 4 });
      g.restore();
    }
    /** The quiver on the Archer's back (for his basket, her bag): a brown tube slanting to the far hip, three arrows' feathers over its mouth. */
    function quiver(g, sd) {
      for (const [x, y, k] of [[-12.8, -96.4, 0], [-9.8, -98.6, 1], [-6.8, -95.8, 2]]) {
        penLine(g, [[x + 0.8, y + 6], [x, y]], DT * 1.1, sd + 90 + k, null, 0);
        shp(g, S2([[x, y + 1.4], [x - 1.9, y - 1.6], [x, y - 5.2], [x + 1.9, y - 1.6]]), 'cream', { flat: true, line: DT * 1.2, sd: sd + 93 + k });
      }
      shp(g, S2([[-13.4, -90], [-6.2, -91.2], [-11.4, -51.8], [-17.6, -52.4]]), 'brown', { sd: sd + 96 });
      shp(g, oval(-9.8, -90.6, 3.8, 1.5, 14), QUIVER_INK, { flat: true, line: DT * 1.3, sd: sd + 97 });
      for (const t of [0.3, 0.75]) { const y = -90.4 + t * 38.4; penLine(g, [[-13.4 - t * 4.2, y + 0.5], [-6.2 - t * 5.2, y - 0.7]], DT * 1.1, sd + 98 + t * 4, null, 0.2); }
    }
    function leg(g, H, Kn, A, R, wear, s, sd) {
      shp(g, bone([H, Kn, A], R.leg[0], R.leg[1]), wear.legs, { sd: sd });
      const kk = [Kn[0] + (A[0] - Kn[0]) * 0.08, Kn[1] + (A[1] - Kn[1]) * 0.08];
      shp(g, bone([kk, A], R.leg[1] + 1.6, R.leg[1] + 0.6), 'cream', { line: DT * 1.3, sd: sd + 1 });
      for (let i = 1; i < 4; i++) {
        const t = i / 4, cx = kk[0] + (A[0] - kk[0]) * t, cy = kk[1] + (A[1] - kk[1]) * t, w = R.leg[1] / 2 + 0.6;
        penLine(g, [[cx - w, cy + 1.3], [cx + w, cy - 1.3]], DT, sd + 2 + i, null, 0);
      }
      const fx = A[0], fy = A[1] + 5.8; void s;
      shp(g, S2([[fx - 3.6, fy - 5.6], [fx + 2.6, fy - 6.4], [fx + 6.4, fy - 2.6], [fx + 6.6, fy], [fx - 3.8, fy]]), 'hair', { flat: true, sd: sd + 8 });
    }
    function face(g, look, m, expr, skin, sd) {
      const hx = HX;
      if (m) for (const s of [-1, 1]) shp(g, oval(hx + s * 7.6, -88.4, 1.9, 2.7, 12), skin, { flat: true, line: DT * 1.3, sd: sd + 41 + s });
      shp(g, S2([[hx, -98.6], [hx + 6.4, -96], [hx + 7.8, -89.5], [hx + 6.6, -84], [hx + 3.2, -80.9], [hx, -80.3], [hx - 3.2, -80.9], [hx - 6.6, -84], [hx - 7.8, -89.5], [hx - 6.4, -96]]), skin, { flat: true, sd: sd + 44 });
      for (const s of [-1, 1]) {
        const ex = hx + s * 3.1, ey = -88;
        if (expr === 'blink') penLine(g, [[ex - 1.5, ey - 0.2], [ex, ey + 0.8], [ex + 1.5, ey - 0.2]], DT * 1.3, sd + 46 + s, null, 0);
        else if (expr === 'hurt') penLine(g, [[ex - s * 1.4, ey - 1.4], [ex + s * 1, ey], [ex - s * 1.4, ey + 1.4]], DT * 1.3, sd + 46 + s, null, 0);
        else if (look.face === 'smile' && expr !== 'focus') penLine(g, [[ex - 1.5, ey + 0.6], [ex, ey - 1], [ex + 1.5, ey + 0.6]], DT * 1.4, sd + 46 + s, null, 0);
        else {
          const sharp = look.face === 'sharp', ry = (expr === 'focus' ? 1.15 : 1.65) * (sharp ? 0.8 : 1);
          beanEye(g, ex, ey, sharp ? 1.35 : 1.2, ry);
          if (sharp) penLine(g, [[ex - s * 1.6, ey - ry * 0.7], [ex + s * 0.4, ey - ry * 1.1], [ex + s * 2, ey - ry * 0.9]], DT, sd + 48 + s, null, 0);
        }
        const by = expr === 'focus' ? -91.6 : -92.4;
        penLine(g, m ? [[hx + s * 1.5, by + 0.1], [hx + s * 3.2, by - 0.4], [hx + s * 4.9, by]] : [[hx + s * 1.8, by + 0.4], [hx + s * 3.3, by - 0.4], [hx + s * 4.7, by + 0.1]], DT * (m ? 1.5 : 1.1), sd + 50 + s, null, 0);
        blush(g, hx + s * 4.7, -85, 1.7);
      }
      penLine(g, [[hx + 0.1, -86.4], [hx + 0.7, -85.2]], DT, sd + 53, null, 0);
      if (expr === 'hurt') shp(g, oval(hx, -82.9, 1.1, 0.9, 10), 'key', { flat: true, line: 0 });
      else if (expr === 'focus') penLine(g, [[hx - 1.4, -83], [hx + 1.4, -83]], DT * 1.1, sd + 54, null, 0);
      else penLine(g, [[hx - 1.6, -83.2], [hx, -82.5], [hx + 1.6, -83.2]], DT * 1.1, sd + 54, null, 0);
    }
    /** The hair over the head (and a man's headband; bow: the Archer's, none); behind: the long hair. */
    function hairFront(g, style, hair, m, sd, hat, bow) {
      const hx = HX;
      if (m) {
        let cap = [];
        if (style === 'curls') {
          for (let i = 0; i <= 18; i++) { const a = Math.PI + (i / 18) * Math.PI, r = i % 2 ? 9.6 : 8.6; cap.push([hx + Math.cos(a) * r, -90.4 + Math.sin(a) * (r + 1.6)]); }
          cap.push([hx + 7.8, -88.6], [hx + 6.4, -92.6], [hx + 4, -91.2], [hx + 2, -93.4], [hx - 0.4, -91.4], [hx - 2.6, -93.4], [hx - 4.8, -91.6], [hx - 6.8, -92.6], [hx - 7.8, -88.6]);
        } else {
          for (let i = 0; i <= 14; i++) { const a = Math.PI + (i / 14) * Math.PI; cap.push([hx + Math.cos(a) * 8.6, -90.2 + Math.sin(a) * 10.2]); }
          if (style === 'swept') cap.push([hx + 7.7, -88.4], [hx + 7, -90.6], [hx + 5.2, -90.2], [hx + 2.6, -91.4], [hx - 0.6, -92.8], [hx - 3.8, -94], [hx - 6.6, -92.6], [hx - 7.7, -88.4]);
          else cap.push([hx + 7.7, -88.4], [hx + 6.8, -92], [hx + 4.4, -93.4], [hx + 2.8, -91.6], [hx + 0.6, -93.8], [hx - 1.6, -91.8], [hx - 3.8, -93.6], [hx - 6.6, -92], [hx - 7.7, -88.4]);
        }
        shp(g, cap, hair, { flat: true, sd: sd + 52 });
        if (style === 'swept') penLine(g, [[hx - 5, -97.4], [hx - 1, -95.6], [hx + 3.4, -93.6]], DT, sd + 60, null, 0);
        if (style === 'short') MK.fur(g, hx - 2, -98, -Math.PI / 2 - 0.4, 2.2, 2, sd + 61, IK.cream);
        // the headband: per, across the brow, its two tails blowing back (a hat takes its place)
        if (!hat && !bow) shp(g, S2([[hx - 8.4, -95.2], [hx, -97.8], [hx + 8.4, -95.2], [hx + 8.2, -93.2], [hx, -95.6], [hx - 8.2, -93.2]]), 'per', { flat: true, line: DT * 1.4, sd: sd + 53 });
      } else {
        const cap = [[hx - 9.2, -80.6]];
        const wide = style === 'bob' ? 10.4 : 9.1, low = style === 'bob' ? -79.4 : -80.6;
        cap[0] = [hx - wide - 0.1, low];
        for (let i = 0; i <= 14; i++) { const a = Math.PI + (i / 14) * Math.PI; cap.push([hx + Math.cos(a) * wide, -89.4 + Math.sin(a) * 10.9]); }
        cap.push([hx + wide + 0.1, low], [hx + 6.9, low - 0.2], [hx + 7.4, -88], [hx + 6, -92.4], [hx + 3.2, -90.6], [hx + 0.6, -93.2], [hx - 2.4, -90.8], [hx - 5.6, -92.6], [hx - 7.2, -88], [hx - 6.8, low - 0.2]);
        shp(g, cap, hair, { flat: true, sd: sd + 52 });
        if (hat) { /* a hat takes her hair tie's place */ }
        else if (style === 'tail') shp(g, S2([[hx - 8.6, -97.4], [hx - 5.4, -97.8], [hx - 4.8, -94.4], [hx - 8, -94]]), bow ? 'ochre' : 'per', { flat: true, line: DT * 1.3, sd: sd + 53 });
        else shp(g, S2([[hx + 4.4, -97.6], [hx + 7.4, -96], [hx + 6.6, -94.4], [hx + 3.8, -95.6]]), bow ? 'ochre' : 'per', { flat: true, line: DT * 1.3, sd: sd + 53 });
      }
      if (hat) gearHat(g, hat, sd);
    }
    /** A hat from the bag over the brow, where his headband goes: 金玉 a gold circlet with a peak and a jade; 赤金 three points of red gold on a band. */
    function gearHat(g, kind, sd) {
      const hx = HX, band = [[hx - 8.6, -95.2], [hx, -97.9], [hx + 8.6, -95.2], [hx + 8.4, -92.9], [hx, -95.5], [hx - 8.4, -92.9]];
      if (kind === 'goldjade') {
        shp(g, [[hx - 2.4, -96.9], [hx, -102.4], [hx + 2.4, -96.9]], 'ochre', { flat: true, line: DT * 1.3, sd: sd + 62 });
        shp(g, S2(band), 'ochre', { flat: true, line: DT * 1.4, sd: sd + 63 });
        shp(g, oval(hx, -95.6, 2.1, 2, 10), 'green', { flat: true, line: DT * 1.3, sd: sd + 64 });
      } else if (kind === 'redgold') {
        for (const [x, h] of [[-4.8, 5.4], [0, 7.6], [4.8, 5.4]]) shp(g, [[hx + x - 2, -96.6 + Math.abs(x) * 0.25], [hx + x, -97.4 - h], [hx + x + 2, -96.6 + Math.abs(x) * 0.25]], RED_GOLD_INK, { flat: true, line: DT * 1.3, sd: sd + 62 + x });
        shp(g, S2(band), RED_GOLD_INK, { flat: true, line: DT * 1.4, sd: sd + 68 });
        shp(g, oval(hx, -95.4, 1.4, 1.3, 10), 'ochre', { flat: true, line: DT * 1.2, sd: sd + 69 });
      } else if (kind === 'snailshell') {
        // 蝸殼: a snail's shell over the crown, its whorl at the side, its lip over the brow
        shp(g, S2([[hx - 9.4, -91.6], [hx - 9, -97.4], [hx - 5, -102.6], [hx + 0.8, -104.4], [hx + 6.2, -102.4], [hx + 9.2, -97.4], [hx + 9.4, -92.4], [hx + 4.6, -95.2], [hx, -95.8], [hx - 4.6, -94.8]]), SNAIL_INK, { flat: true, line: DT * 1.4, sd: sd + 62 });
        penLine(g, whorl(hx - 0.6, -99.4, 0.4, 4.6, 2.2, 0.9), DT * 1.1, sd + 63, WHORL_INK, 0.2);
        shp(g, S2(band), SNAIL_INK, { flat: true, line: DT * 1.4, sd: sd + 64 });
      }
    }
    function hairBack(g, style, hair, m, P, sd, hat, bow) {
      const hx = HX, w = P.sway;
      if (m && hat) { /* no headband, no tails */ }
      else if (m && bow) {
        // the Archer's feather, stuck in his hair behind the crown and leaning back, cream with an ink quill
        const q = [[hx - 5, -95.6], [hx - 9.6, -102 + w * 0.2], [hx - 14.6 + w * 0.3, -107.6 + w * 0.4]];
        shp(g, S2([[hx - 5.4, -95], [hx - 11.4, -100.4 + w * 0.2], [hx - 15.4 + w * 0.3, -108.4 + w * 0.4], [hx - 12 + w * 0.2, -103.2 + w * 0.2], [hx - 7.6, -98.2]]), 'cream', { flat: true, line: DT * 1.3, sd: sd + 56 });
        penLine(g, q, DT, sd + 57, null, 0);
      } else if (m) {
        // the headband's tails behind the head
        shp(g, S2([[hx - 7.6, -95.4], [hx - 13, -94.6 + w * 0.3], [hx - 18, -91.8 + w], [hx - 16.6, -89.8 + w], [hx - 12, -92 + w * 0.3], [hx - 7.8, -93]]), 'per', { flat: true, line: DT * 1.4, sd: sd + 54 });
        shp(g, S2([[hx - 7.4, -94.6], [hx - 12, -97.6 + w * 0.3], [hx - 15.8, -100.6 + w * 0.8], [hx - 13.8, -101.6 + w * 0.8], [hx - 10.4, -99], [hx - 7, -96.4]]), 'per', { flat: true, line: DT * 1.4, sd: sd + 55 });
      } else if (style === 'tail') {
        const tail = bone([[hx - 5.5, -94.5], [hx - 10.4, -91 + w * 0.2], [hx - 13 + w * 0.4, -83], [hx - 13.4 + w * 0.8, -73], [hx - 11.6 + w, -63]], 6.4, 2);
        shp(g, tail, hair, { flat: true, sd: sd + 1 });
        for (let i = 0; i < 4; i++) MK.feather(g, hx - 11.4 - i * 0.6 + w * 0.2 * i, -88 + i * 6.4, Math.PI * 0.52, 2, sd + 2 + i, inkA('paper', 0.85));
      } else if (style === 'long') {
        shp(g, S2([[hx - 9.6, -92], [hx - 11.4 + w * 0.2, -78], [hx - 11 + w * 0.5, -66], [hx - 6, -63], [hx + 6, -63.4], [hx + 10.8, -66], [hx + 11, -80], [hx + 9.4, -92], [hx, -99]]), hair, { flat: true, sd: sd + 1 });
      }
    }
    function basket(g, sd) {
      shp(g, S2([[-21, -86], [-6, -87], [-4.8, -70], [-6, -55], [-9, -50.5], [-17, -50], [-20.6, -56], [-21.8, -71]]), 'ochre', { sd: sd + 1 });
      for (let i = 1; i < 5; i++) penLine(g, [[-21 + i * 0.1, -86 + i * 7.2], [-12.5, -86.6 + i * 7.2], [-5.2, -87 + i * 7.2]], DT, sd + 2 + i, null, 0.2);
      for (let i = 1; i < 4; i++) penLine(g, [[-20.6 + i * 4, -86], [-20 + i * 3.6, -51]], DT, sd + 7 + i, null, 0.2);
      shp(g, S2([[-22.5, -88.8], [-5, -89.6], [-4.4, -85.6], [-22.5, -85]]), 'brown', { flat: true, sd: sd + 11 });
    }
    /** The grass cloak down his or her back, from the shoulders to below the hips, its hem ragged like cut grass. */
    function cloak(g, m, sd) {
      const y1 = m ? -36 : -27, pts = [[-9.6, -77.6], [-14.4, -62], [-16.2, y1 + 1]];
      for (const [x, d] of [[-12.8, -3], [-9.6, 1], [-6.4, -3.4], [-3.2, 1.2], [0, -3], [3.2, 0.8], [6.4, -3.2]]) pts.push([x, y1 + d]);
      pts.push([9.6, y1 - 1], [11.6, -62], [8, -77.6]);
      shp(g, pts, CLOAK_INK, { sd: sd + 3 });
      for (const x of [-11, -5, 1]) penLine(g, [[x + 1, -70], [x, y1 - 4]], DT, sd + 5 + x, null, 0.2);
    }
    function torso(g, m, wear, skin, sd, gbody, bow) {
      const hx = HX;
      shp(g, bone([[hx + 0.4, -83], [hx + 0.6, -75]], 5.6, 6.4), skin, { flat: true, sd: sd + 27 });
      const body = m ? [[-11.2, -76.4], [-3, -78.6], [6.5, -78.6], [13.8, -76], [14.6, -67.5], [12.6, -58], [11.6, -50], [12.8, -41], [1, -39.6], [-11.6, -41], [-10.8, -50], [-11.6, -60], [-12.6, -69]]
        : [[-9.2, -76.2], [-2, -78.4], [5, -78.4], [11.4, -75.8], [11.6, -67], [9.4, -58.5], [8.2, -54], [10.8, -46], [13.6, -37], [15.4, -31], [1, -29.4], [-12.8, -31], [-11.4, -37], [-8.8, -46], [-7.4, -54], [-8.6, -62], [-10.4, -70]];
      shp(g, S2(body), COAT_INK[gbody] || wear.coat, { sd: sd + 28 });
      if (gbody === 'barkcloth') for (let i = 0; i < 4; i++) { const y = -72 + i * (m ? 7.4 : 9.6); penLine(g, [[-10.4, y + 0.8], [-1, y - 0.4], [11.4, y + 0.6]], DT * 1.2, sd + 80 + i, GRAIN_INK, 0.6); } // 黑理, its black grain
      if (gbody === 'beetleaf') {
        // the beet leaf's red midrib down the front, its ribs off it
        penLine(g, [[0.6, -76], [0.2, -60], [0.8, m ? -42 : -32]], DT * 1.4, sd + 80, RIB_INK, 0.3);
        for (let i = 0; i < 4; i++) { const y = -72 + i * (m ? 7 : 9); for (const s of [-1, 1]) penLine(g, [[0.4, y], [s * 9.6, y - 3.4]], DT * 1.1, sd + 81 + i * 2 + (s > 0 ? 1 : 0), RIB_INK, 0.4); }
      }
      shp(g, [[2.4, -78.2], [6.4, -77.6], [-2, -55.4], [-6, -56.6]], wear.collar, { line: DT * 1.4, flat: true, sd: sd + 29 });
      shp(g, [[-2.6, -78], [0.6, -78.2], [-1, -73.2], [-3.8, -73.6]], wear.collar, { line: DT * 1.4, flat: true, sd: sd + 30 });
      if (m) {
        penLine(g, [[-5.6, -51.5], [-4, -41]], DT, sd + 31, null, 0);
        shp(g, S2([[-11.4, -57.8], [1, -58.6], [12.4, -57.8], [12, -51.4], [1, -50.8], [-11, -51.6]]), wear.sash, { flat: true, sd: sd + 32 });
        shp(g, [[7, -52], [9.6, -52], [10.6, -42.5], [7.8, -43]], wear.sash, { flat: true, sd: sd + 33 });
        // the basket's strap over the near shoulder (the Archer's quiver strap: across the chest from the far shoulder)
        const strap = bow ? [[-7.6, -76.4], [1.5, -66], [11.6, -58.4]] : [[7.6, -78.4], [10.2, -70], [12.2, -63.5]];
        penLine(g, strap, DT * 2.4, sd + 34, IK.brown, 0); penLine(g, strap, DT * 0.8, sd + 35, null, 0);
      } else if (bow) {
        // the Archer: her sash and its knot, the quiver's strap across her (no bag)
        penLine(g, [[-2.2, -52.5], [-3.6, -31]], DT, sd + 31, null, 0); penLine(g, [[5.6, -52.5], [8, -31]], DT, sd + 34, null, 0);
        shp(g, S2([[-7.8, -58.4], [1, -59], [9, -58.4], [8.6, -52.6], [1, -52], [-7.6, -52.8]]), wear.sash, { flat: true, sd: sd + 32 });
        shp(g, S2([[3.6, -53.6], [6, -53.4], [7.8, -40.5], [5, -41]]), wear.sash, { flat: true, sd: sd + 33 });
        shp(g, oval(5.2, -55.6, 2.5, 2.1, 10), wear.sash, { flat: true, sd: sd + 36 });
        penLine(g, [[-7.6, -76.2], [1.5, -66.4], [9.4, -59]], DT * 2.4, sd + 37, IK.brown, 0); penLine(g, [[-7.6, -76.2], [1.5, -66.4], [9.4, -59]], DT * 0.8, sd + 38, null, 0);
      } else {
        penLine(g, [[-2.2, -52.5], [-3.6, -31]], DT, sd + 31, null, 0); penLine(g, [[5.6, -52.5], [8, -31]], DT, sd + 34, null, 0);
        shp(g, S2([[-7.8, -58.4], [1, -59], [9, -58.4], [8.6, -52.6], [1, -52], [-7.6, -52.8]]), wear.sash, { flat: true, sd: sd + 32 });
        shp(g, S2([[3.6, -53.6], [6, -53.4], [7.8, -40.5], [5, -41]]), wear.sash, { flat: true, sd: sd + 33 });
        shp(g, S2([[6.4, -53.4], [8.6, -53.6], [11.4, -43], [8.8, -43]]), wear.sash, { flat: true, sd: sd + 35 });
        shp(g, oval(6.2, -55.6, 2.5, 2.1, 10), wear.sash, { flat: true, sd: sd + 36 });
        penLine(g, [[-7.6, -76.2], [1.5, -64], [10.4, -50.6]], DT * 2.4, sd + 37, IK.brown, 0); penLine(g, [[-7.6, -76.2], [1.5, -64], [10.4, -50.6]], DT * 0.8, sd + 38, null, 0);
        shp(g, S2([[6.6, -51.4], [15.4, -51.8], [16.4, -43.6], [11.6, -41.6], [7, -42.4]]), 'ochre', { sd: sd + 39 });
        penLine(g, [[6.8, -47.6], [16, -48]], DT, sd + 40, null, 0);
      }
    }
    /** The head alone, centred on (0, 0) in head units (about 26 across); bow: the Archer's (a feather, no headband). */
    function bareHead(g, look, sd, bow) {
      const m = look.sex !== 'f', style = STYLE[m ? 'm' : 'f'][look.hair] || (m ? 'short' : 'tail'), hair = HAIR[look.hairColor] || IK.hair, skin = SKIN[look.skin] || IK.skin;
      g.save(); g.translate(-HX, 89.5);
      const P0 = { sway: 0 };
      withCls('char', () => { hairBack(g, style, hair, m, P0, sd, null, bow); face(g, look, m, 'normal', skin, sd); hairFront(g, style, hair, m, sd, null, bow); });
      g.restore();
    }
    function withCls(cls, fn) { const w0 = penW; penW = PALETTE.px[cls]; try { fn(); } finally { penW = w0; } }

    // a figure's soles 34 units below the point it stands on at size 100, its hair's top near -51 (the
    // character maker lays its boxes out by these); KM: units a figure unit
    const FEET = 34, KM = 0.85;
    // layer: 'legs' or 'body' paints only that half (World.draw puts them together); none, both.
    // job: 'lookout' paints the Archer on the same body (her clothes, quiver, bow and shot); else the Swordsman
    function paint(g, S, anim, fr, o, layer, job) {
      const look = Object.assign({ sex: 'm', face: 'round', hair: 'short', hairColor: 'chestnut', skin: 'tan' }, o.look || {});
      const bow = job === 'lookout', m = look.sex !== 'f', R = RIG[m ? 'm' : 'f'], sd = m ? 11 : 31;
      const style = STYLE[m ? 'm' : 'f'][look.hair] || (m ? 'short' : 'tail'), hair = HAIR[look.hairColor] || IK.hair, skin = SKIN[look.skin] || IK.skin, wear = (bow ? WEAR_BOW : WEAR)[m ? 'm' : 'f'];
      const gear = o.gear || {}, hat = (GEAR[gear.head] && GEAR[gear.head].hat) || null;
      if (o.head) {
        // the bare head filling the maker's box: x -27..25, y -51..0 at size 100
        g.save(); g.translate(-1, -25.5); g.scale(2.05, 2.05); bareHead(g, look, sd, bow); g.restore();
        return 0;
      }
      const a = anim || 'idle', P = upper(a, fr, R, job), G = legsOf(a, fr, R, job), J = joints(R, P, G);
      const prev = penW; penW = PALETTE.px.char;
      g.save();
      try {
        g.translate(0, FEET); g.scale(KM * R.k, KM * R.k);
        if (layer !== 'body') {
          // the legs first: far, near (the far arm, drawn with the upper half, hangs over the far thigh)
          g.save(); if (G.mir) g.scale(-1, 1);
          footShadow(g, G.x * 0.4, 0, 16, 4.4);
          leg(g, J.Hf, J.Kf, J.Af, R, wear, 0, sd + 17);
          leg(g, J.Hn, J.Kn, J.An, R, wear, 1, sd + 27);
          g.restore();
        }
        if (layer !== 'legs') {
          if (P.mir) g.scale(-1, 1); // Whirlwind: turned round
          // the near arm and the sword in its hand (behind him while the blade points away)
          const swordArm = () => {
            if (bow) { if (!o.unarmed) longbow(g, J.Wn, P.wa + J.L / D * 0.5, sd + 70, BOW_INK[gear.hand], P.pull > 0 ? J.Wf : null, P.nock); }
            else if (!o.unarmed) sword(g, J.Wn, P.wa + J.L / D * 0.5, sd + 70, P.blade, BLADE_INK[gear.hand]);
            shp(g, bone([J.Sn, J.En, J.Wn], R.arm[0], R.arm[1]), wear.coat, { sd: sd + 58 });
            hand(g, J.Wn, J.En, m ? 3.2 : 2.8, skin, sd + 59);
          };
          // the far arm: behind the body, or (her drawing hand) out over the chest
          const farArm = () => {
            shp(g, bone([J.Sf, J.Ef, J.Wf], R.arm[0], R.arm[1]), wear.coat, { sd: sd + 15 });
            hand(g, J.Wf, J.Ef, m ? 3 : 2.7, skin, sd + 16);
          };
          if (gear.body === 'grasscloak') inTorso(g, P, J, () => cloak(g, m, sd));
          if (bow) inTorso(g, P, J, () => quiver(g, sd));
          else if (m) inTorso(g, P, J, () => basket(g, sd));
          inHead(g, P, J, () => hairBack(g, style, hair, m, P, sd, hat, bow));
          if (P.behind) swordArm();
          if (!P.front) farArm();
          inTorso(g, P, J, () => torso(g, m, wear, skin, sd, gear.body, bow));
          inHead(g, P, J, () => { face(g, look, m, P.face, skin, sd); hairFront(g, style, hair, m, sd, hat, bow); });
          if (P.front) farArm();
          if (!P.behind) swordArm();
        }
      } finally { g.restore(); penW = prev; }
      // the legs flash with a hit too, also when they run under it (o.glow)
      return layer === 'legs' ? Math.max(G.flash, o.glow || 0) : P.flash;
    }
    /** How far a half's hips drop in a frame, in units at size 100 (World.draw lays the upper half on the legs). */
    function hips(anim, f, layer, sex, job) {
      const R = RIG[sex === 'f' ? 'f' : 'm'];
      return (layer === 'legs' ? legsOf(anim, f, R, job) : upper(anim, f, R, job)).bob * KM * R.k;
    }
    /** A hit's flash in a frame (for the legs running under it). */
    function flashOf(anim, f) { return anim === 'hurt' ? HURT[f][8] : 0; }
    // STRIDE: units at size 100 a running frame moves him (a woman's times her k)
    return { paint: paint, bareHead: bareHead, RIG: RIG, hips: hips, flashOf: flashOf, STRIDE: STRIDE * KM };
  })();

  // ---------------------------------------------------------------- the beasts of 招搖山 in the pen
  // Cute and close to real animals (art-bible 0.7): round bodies, bean eyes, no teeth, no blood; each
  // only the one thing the book says of it. Beast units, the feet at (0, 0), facing right; ph 0..1 is
  // the frame in an eight-frame loop. At most two marks a beast.
  /*
   * 迷穀 Old Wayglow's seven flowers: where they sit round its crown, in game px from the point it
   * stands on (the middle of its body). The same numbers as Core.BOSSES.oldglow.rays and Core.glowSpot
   * (r its radius, ring and wide the ring's size, up how far above the point), so the light comes out
   * of the flowers drawn; k game px a beast unit and feet how far the ground is below the point, as the
   * picture is registered (beast('oldglow', ...)). test-palette checks they agree with the core.
   */
  const WAYGLOW = { r: 78, ring: 0.62, wide: 1.3, up: 0.55, n: 7, k: 3.2, feet: 64 };
  function wayglowSpot(i) {
    const W = WAYGLOW, a = -Math.PI / 2 + (i * TAU) / W.n;
    return [Math.cos(a) * W.r * W.ring * W.wide, -W.r * W.up + Math.sin(a) * W.r * W.ring];
  }
  /** A wayglow flower (其華四照): four cream petals round an ochre heart and short ochre rays four ways between them. br 0..1 the rays' breath. */
  function wayFlower(g, x, y, s, sd, br) {
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4, c = Math.cos(a), sn = Math.sin(a), p = [];
      for (let i = 0; i < 10; i++) { const t = (i / 10) * TAU, u = Math.cos(t) * s * 0.6 + s * 0.7, v = Math.sin(t) * s * 0.4; p.push([x + u * c - v * sn, y + u * sn + v * c]); }
      shp(g, p, 'cream', { flat: true, line: PALETTE.px.detail * 1.1, sd: sd + k });
    }
    shp(g, oval(x, y, s * 0.42, s * 0.42, 10), 'ochre', { flat: true, line: PALETTE.px.detail, sd: sd + 4 });
    const L = s * (1.6 + 0.25 * Math.max(0, br || 0));
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; penLine(g, [[x + Math.cos(a) * s * 1.1, y + Math.sin(a) * s * 1.1], [x + Math.cos(a) * L, y + Math.sin(a) * L]], PALETTE.px.detail * 1.2, sd + 5 + k, IK.ochre, 0); }
  }
  const Beast = (function () {
    const DT = () => PALETTE.px.detail;
    function legs(g, xs, top, len, w, col, sd, ph, lift) {
      xs.forEach((x, i) => {
        const up = lift ? Math.max(0, Math.sin((ph + i * 0.5) * TAU)) * lift : 0;
        shp(g, bone([[x, top], [x + 0.3, -up - 0.2]], w, w * 0.9), col, { flat: true, sd: sd + i });
      });
    }
    function eyes(g, pts, r) { for (const [x, y] of pts) beanEye(g, x, y, r || 1.25, (r || 1.25) * 1.15); }

    /** 狌狌 Whiteear: like a macaque with white ears; it waddles upright. */
    function whiteear(g, ph) {
      const w = Math.sin(ph * TAU), a = w * 0.09, hop = Math.abs(Math.cos(ph * TAU)) * 0.8;
      footShadow(g, 0, 0, 11, 2.6);
      g.save(); g.rotate(a); g.translate(0, -hop);
      legs(g, [-4.6, 3.8], -7, 7, 3.4, 'brown', 10, ph, 1.2);
      const tail = []; for (let t = 0; t <= 1; t += 0.1) tail.push([-8 - t * 8.4, -12 - Math.sin(t * 3.4) * 8 + w * t * 1.5]);
      penLine(g, tail, 1.9, 13);
      shp(g, lump(0, -12.4, 9, 8, 11, 0.12, 24), 'brown', { sd: 12 });
      shp(g, lump(4, -24, 8, 7, 14, 0.08, 24), 'brown', { sd: 15 });
      for (const ex of [-4.5, 12.5]) shp(g, lump(ex, -25, 3.7, 3.9, 16 + ex, 0.05, 14), 'cream', { flat: true, line: DT() * 1.5, sd: 17 + ex });
      shp(g, lump(5, -22.5, 5, 4, 18, 0.06, 18), 'cream', { flat: true, line: DT() * 1.2, sd: 19 });
      eyes(g, [[2.6, -24.4], [7.2, -24.4]]);
      penLine(g, [[4, -20.6], [5, -20], [6, -20.6]], DT(), 20, null, 0); blush(g, 9.2, -21.6, 1.7);
      // fur on the back and the crown (one mark)
      for (const [an, n] of [[-2.5, 2], [-2.05, 3], [-1.6, 2]]) MK.fur(g, Math.cos(an) * 7.2, -12.4 + Math.sin(an) * 6.2, an - 0.5, 2.6, n, 300 + n);
      MK.fur(g, 3.2, -30, -1.9, 2.6, 3, 310);
      g.restore();
    }
    /** 狸力 Spurpig: like a piglet with spurs on its legs; it barks like a dog. */
    function spurpig(g, ph) {
      const b = Math.abs(Math.sin(ph * TAU)) * 0.9;
      footShadow(g, 0, 0, 13, 3);
      g.save(); g.translate(0, -b);
      legs(g, [-7, -2, 4, 9], -7, 7 - b, 3.2, 'pink', 20, ph, 1.4);
      for (const x of [-7, 4]) shp(g, [[x - 1.4, -2.2], [x - 5.6, -4.2], [x - 1.4, -5.2]], 'cream', { flat: true, line: DT() * 1.2, sd: 25 + x });
      shp(g, lump(0, -12, 13, 9, 21, 0.1, 26), 'pink', { sd: 22 });
      shp(g, [[3, -20], [7, -27.4], [9, -19]], 'pink', { flat: true, sd: 23 });
      shp(g, [[-3, -20], [-1, -27], [3, -20]], 'pink', { flat: true, sd: 24 });
      shp(g, lump(12.6, -11, 4.2, 3.4, 26, 0.05, 16), 'pink', { flat: true, sd: 27 });
      inkDot(g, 11.7, -11, 0.7); inkDot(g, 13.6, -11, 0.7);
      eyes(g, [[5, -14.6], [9.2, -14.8]]); blush(g, 8, -11.4, 1.8);
      for (let i = 0; i < 4; i++) MK.fur(g, -8 + i * 4, -19 + Math.abs(i - 1.5) * 1.2, -1.75, 2.4, 2, 320 + i);
      // the bark, now and then
      if (ph < 0.25) for (let k = 0; k < 3; k++) penLine(g, [[18 + k * 2.6, -16 + k], [20 + k * 2.6, -18.4 + k]], DT() * 1.2, 28 + k, null, 0);
      g.restore();
    }
    /** 鯥 Oxfin: like an ox, on the hillside, a snake's tail and wings under its ribs: a plump calf with a
     *  scaled back, small feathered wings, two small horns, a short curled tail with a fin. It hops. */
    function oxfin(g, ph) {
      const hop = ph < 0.25 ? 0 : ph < 0.75 ? Math.sin(((ph - 0.25) / 0.5) * Math.PI) : 0, crouch = ph < 0.25 ? Math.sin((ph / 0.25) * Math.PI) : 0;
      const up = hop * 8.6, flap = Math.sin(ph * TAU * 2);
      footShadow(g, 0, 0, 13 * (1 - hop * 0.25), 2.9 * (1 - hop * 0.25));
      g.save(); g.translate(0, -up + crouch * 1.2);
      for (const [x, s] of [[-8, 0], [-3, 1], [5, 2], [10, 3]]) shp(g, bone([[x, -8], [x + hop * 1.6, -1 + hop * 1.2]], 3.4, 3), 'blue', { flat: true, sd: 2100 + s });
      const tw = Math.sin(ph * TAU) * 1.6;
      shp(g, bone([[-11, -13], [-16, -16 + tw * 0.4], [-18, -21.5 + tw], [-15.4, -24 + tw]], 3.6, 2.4), 'blue', { flat: true, sd: 2104 });
      shp(g, S2([[-15.4, -24 + tw], [-19.6, -27.6 + tw], [-15.4, -26.6 + tw], [-13, -29.6 + tw], [-13.2, -24.8 + tw]]), 'cream', { flat: true, sd: 2105 });
      shp(g, S2([[-13, -12], [-6, -19], [5, -19.5], [12, -15], [12, -7.5], [3, -5.4], [-8, -5.6], [-13, -8]]), 'blue', { sd: 2106 });
      for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) MK.scale(g, -8.6 + i * 4.2 + r * 2, -15.2 + r * 3.8, 1.7, 2110 + r * 4 + i);
      const wy = flap * 2.4;
      shp(g, S2([[-2, -13], [-9.5, -21 - wy], [-7.4, -22.8 - wy], [-2.4, -22.6 - wy * 0.6], [2.6, -19]]), 'cream', { sd: 2120 });
      for (const [x, y] of [[-6.4, -20.2], [-3.4, -19.6], [-0.6, -17.6]]) MK.feather(g, x, y - wy * 0.6, Math.PI * 0.85, 1.8, 2121 + x);
      shp(g, oval(15.6, -16, 6.6, 6, 20), 'blue', { sd: 2125 });
      for (const s of [-1, 1]) shp(g, S2([[15.6 + s * 3.4, -21], [15.6 + s * 6.6, -24.4], [15.6 + s * 7.4, -27], [15.6 + s * 5, -24.6], [15.6 + s * 2.2, -22]]), 'cream', { flat: true, line: DT() * 1.2, sd: 2126 + s });
      shp(g, oval(19.6, -13, 3.4, 2.5, 14), 'cream', { flat: true, line: DT() * 1.2, sd: 2128 });
      inkDot(g, 19, -13.2, 0.42); inkDot(g, 20.6, -13.2, 0.42);
      eyes(g, [[13.2, -17.6], [18, -17.6]], 1);
      blush(g, 21, -16.2, 1.5);
      g.restore();
    }
    /** 旋龜 Woodsplit Turtle: a turtle with a bird's head and a snake's tail; it side-steps. */
    function turtle(g, ph) {
      const s = Math.sin(ph * TAU), nod = Math.max(0, Math.sin(ph * TAU * 2)) * 0.9;
      footShadow(g, 0, 0, 16, 3);
      legs(g, [-9, -3, 4, 10], -5, 5, 4, 'green', 40, ph, 1.2);
      for (const x of [-9, -3, 4, 10]) MK.scale(g, x, -3.2, 1.3, 350 + x);
      const tl = []; for (let t = 0; t <= 1; t += 0.1) tl.push([-13 - t * 8, -6 - Math.sin(t * 5 + s) * 2.6]);
      penLine(g, tl, 1.8, 45);
      const sh = []; for (let i = 0; i <= 20; i++) { const a = Math.PI + (i / 20) * Math.PI; sh.push([Math.cos(a) * 15, -5 + Math.sin(a) * 12]); }
      shp(g, sh, 'green', { sd: 46 });
      for (const q of [[[-8, -6], [-5, -12.4], [0, -15], [5, -12.4], [8, -6]], [[0, -15], [0, -6]], [[-12, -9], [-5, -12.4]], [[12, -9], [5, -12.4]]]) penLine(g, q, DT(), 47 + q.length, null, 0);
      penLine(g, [[-15, -5], [15, -5]], DT(), 51, null, 0);
      g.save(); g.translate(0, nod);
      shp(g, bone([[12, -8], [16, -11]], 4.2, 3.4), 'ochre', { flat: true, sd: 52 });
      shp(g, lump(19, -12.4, 5.6, 5, 51, 0.06, 18), 'ochre', { sd: 53 });
      shp(g, [[23.6, -13.4], [28.6, -11.6], [23.6, -10]], 'per', { flat: true, line: DT() * 1.2, sd: 54 });
      MK.feather(g, 16.2, -15.6, 0.4, 2.1, 360); MK.feather(g, 15.4, -12.6, 0.2, 1.8, 361);
      eyes(g, [[20, -13.8]], 1.1); blush(g, 21.4, -10.6, 1.4);
      g.restore();
    }
    /** 猼訑 Backeye (the elite): like a sheep with nine tails and four ears, its eyes on its back, drawn
     *  as eye marks like a butterfly's. It trots, the tails fanned behind. */
    function backeye(g, ph) {
      const b = Math.abs(Math.sin(ph * TAU)) * 0.7, sw = Math.sin(ph * TAU) * 0.06;
      footShadow(g, 0, 0, 18, 4);
      g.save(); g.translate(0, -b);
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.62 + i * 0.07) + sw * (i - 4) * 0.4, tx = -11 + Math.cos(a) * 12.5, ty = -17 + Math.sin(a) * 10.5;
        const tail = lump(tx, ty, 7.4, 2.9, 60 + i, 0.15, 16).map(([x, y]) => [tx + (x - tx) * Math.cos(a) - (y - ty) * Math.sin(a), ty + (x - tx) * Math.sin(a) + (y - ty) * Math.cos(a)]);
        shp(g, tail, i % 2 ? 'cream' : 'pink', { flat: true, line: DT() * 1.4, sd: 70 + i });
      }
      legs(g, [-9, -3, 5, 11], -8, 8 - b, 3.4, 'gray', 80, ph, 1.3);
      shp(g, lump(0, -17, 16, 11, 81, 0.2, 32), 'cream', { sd: 82 });
      // the eyes on its back: round marks like a butterfly's wings, ringed, no lids
      for (let i = 0; i < 3; i++) {
        const ex = -7 + i * 7, ey = -25.4 + Math.abs(i - 1) * 1.6;
        shp(g, oval(ex, ey, 2.8, 2.2, 14), 'ochre', { flat: true, line: DT(), sd: 83 + i });
        shp(g, oval(ex, ey, 1.4, 1.1, 10), 'hair', { flat: true, line: 0 });
        inkDot(g, ex - 0.5, ey - 0.4, 0.4, IK.cream);
      }
      for (const [x, y, a] of [[-12, -16, 2.6], [-6, -11, 2], [8, -11, 1.4]]) MK.fur(g, x, y, a, 2.4, 2, 400 + x);
      shp(g, lump(16, -19, 6.6, 6, 89, 0.06, 20), 'gray', { sd: 90 });
      for (const [ex, ey] of [[10.6, -22], [11.4, -16.6], [21.4, -22], [20.8, -16.6]]) shp(g, lump(ex, ey, 2.4, 1.8, 91 + ex + ey, 0.05, 12), 'gray', { flat: true, line: DT() * 1.3, sd: 95 + ex + ey });
      eyes(g, [[14.2, -19.6], [19, -19.6]], 1.2);
      penLine(g, [[15.6, -15.6], [16.4, -15], [17.2, -15.6]], DT(), 99, null, 0); blush(g, 19.6, -16.4, 1.5);
      g.restore();
    }
    /** 長右 Floodmoan (the boss): like a macaque with four ears; it moans; when it is seen the waters rise.
     *  Knuckles on the ground, a long curling tail, a sad brow and a round moaning mouth. */
    function floodmoan(g, ph) {
      const br = Math.sin(ph * TAU), sw = Math.sin(ph * TAU + 1);
      footShadow(g, 0, 0, 26, 5.6);
      shp(g, bone([[-10, -14], [-20, -16 + sw], [-25, -26 + sw * 1.5], [-21, -33 + sw * 2], [-16, -31 + sw * 2]], 3.4, 2.2), 'lilac', { sd: 2001 });
      for (const s of [-1, 1]) shp(g, S2([[s * 4, -12], [s * 10, -14], [s * 12.5, -6], [s * 11, 0], [s * 4.5, 0], [s * 3.6, -5]]), 'lilac', { sd: 2002 + s });
      g.save(); g.translate(0, br * 0.4);
      shp(g, S2([[0, -36], [10, -33], [14, -22], [11, -10], [0, -7], [-11, -10], [-14, -22], [-10, -33]]), 'lilac', { sd: 2005 });
      shp(g, S2([[0, -29], [6, -26], [7, -17], [0, -12], [-7, -17], [-6, -26]]), 'cream', { flat: true, line: DT(), sd: 2006 });
      g.restore();
      for (const s of [-1, 1]) {
        const lift = s > 0 ? Math.max(0, sw) * 1.4 : Math.max(0, -sw) * 1.4;
        shp(g, bone([[s * 10.5, -31 + br * 0.4], [s * 17, -20], [s * 18.5, -3 - lift]], 6.8, 5.6), 'lilac', { sd: 2008 + s });
        shp(g, S2([[s * 15.4, -2.8 - lift], [s * 21.4, -3.6 - lift], [s * 22.4, 0.2 - lift], [s * 15, 0.4 - lift]]), 'cream', { flat: true, sd: 2010 + s });
      }
      g.save(); g.translate(0, br * 0.6);
      for (const [ex, ey, r] of [[-10.6, -50, 3.4], [10.6, -50, 3.4], [-11.8, -42.4, 3.1], [11.8, -42.4, 3.1]]) {
        shp(g, oval(ex, ey, r, r * 1.08, 14), 'lilac', { flat: true, sd: 2012 + ex + ey });
        shp(g, oval(ex, ey, r * 0.55, r * 0.6, 10), 'pink', { flat: true, line: 0 });
      }
      shp(g, S2([[0, -55.6], [8, -53], [10.6, -45], [8.6, -37.4], [0, -35], [-8.6, -37.4], [-10.6, -45], [-8, -53]]), 'lilac', { sd: 2016 });
      shp(g, S2([[0, -50.2], [3.8, -51.6], [7.2, -48.6], [6.6, -43.6], [4.6, -39.4], [0, -37.6], [-4.6, -39.4], [-6.6, -43.6], [-7.2, -48.6], [-3.8, -51.6]]), 'cream', { flat: true, line: DT() * 1.2, sd: 2017 });
      for (const s of [-1, 1]) {
        beanEye(g, s * 3.3, -46.6, 1.35, 1.7);
        penLine(g, [[s * 1.4, -50.2], [s * 3.4, -49.8], [s * 5.4, -48.6]], DT() * 1.4, 2020 + s, null, 0);
        blush(g, s * 5, -42.6, 1.6);
      }
      inkDot(g, -0.8, -43.4, 0.45); inkDot(g, 0.8, -43.4, 0.45);
      const mo = 1 + 0.25 * Math.max(0, br);
      g.fillStyle = IK.key; g.beginPath(); g.ellipse(0, -40.4, 1.3 * mo, 1.6 * mo, 0, 0, TAU); g.fill();
      for (const [x, y, a] of [[-7, -32, -2.3], [7, -32, -0.8], [0, -54.6, -1.57], [-6, -52.4, -2.1], [6, -52.4, -1.0]]) MK.fur(g, x, y, a, 2.6, 2, 2030 + x + y);
      g.restore();
      for (const s of [-1, 1]) MK.fur(g, s * 18.2, -14, Math.PI / 2 + s * 0.6, 2.4, 2, 2040 + s);
      // the moan: two wavy lines from the mouth, drifting out
      for (let kk = 0; kk < 2; kk++) {
        const w = [], o = ((ph * 2 + kk * 0.5) % 1) * 3;
        for (let t = 0; t <= 1; t += 0.1) w.push([9 + o + t * 9, -38 + kk * 3.5 + Math.sin(t * 9 + ph * TAU) * 0.9]);
        penLine(g, w, DT() * 1.2, 2050 + kk, null, 0);
      }
    }
    // ------------------------------------------------ 迷穀林 Wayglow Wood (block 3)

    /** 三首雞 Threehead (其狀如雞而三首六目、六足三翼): a round white hen with three heads, six eyes, six feet and
     *  three wings. The heads peck in turn, each with its comb, its beak and two eyes. */
    function threehead(g, ph) {
      const b = Math.abs(Math.sin(ph * TAU)) * 0.7;
      footShadow(g, 0, 0, 12, 2.8);
      g.save(); g.translate(0, -b);
      [-6.5, -3.6, -0.7, 2.2, 5.1, 8].forEach((x, i) => {
        const up = Math.max(0, Math.sin((ph + i * 0.5) * TAU)) * 1.6;
        shp(g, bone([[x, -6.5], [x + 0.3, -up - 0.2]], 2.4, 2.2), 'ochre', { flat: true, line: DT() * 1.2, sd: 2200 + i });
      });
      shp(g, S2([[-8, -13], [-16, -23], [-13.6, -15.6], [-18, -18.4], [-14.6, -10.6], [-9, -8]]), 'brown', { flat: true, sd: 2207 });
      shp(g, lump(0, -12, 10.4, 7.6, 2208, 0.1, 26), 'cream', { sd: 2209 });
      // three wings, one over the other along its side
      for (let i = 0; i < 3; i++) {
        const fl = Math.sin(ph * TAU * 2 + i * 1.3) * 1.2, x0 = 2.6 - i * 3.2, y0 = -15.4 + i * 2.4;
        shp(g, S2([[x0, y0], [x0 - 8.4, y0 - 2.2 - fl], [x0 - 11, y0 + 1.6 - fl * 0.5], [x0 - 4, y0 + 3.4]]), i === 1 ? 'ochre' : 'cream', { flat: true, line: DT() * 1.3, sd: 2210 + i });
        MK.feather(g, x0 - 6.4, y0 + 0.6 - fl * 0.6, Math.PI, 1.6, 2214 + i);
      }
      // three heads on three necks, pecking in turn (the one behind first)
      for (const [hx0, hy0, i] of [[7, -28.4, 0], [12, -24.4, 1], [15, -18.6, 2]]) {
        const p = Math.max(0, Math.sin((ph + i / 3) * TAU)), hx = hx0 + p * 1.6, hy = hy0 + p * 2.4;
        shp(g, bone([[4 + i * 1.6, -15.6 + i * 1.8], [hx - 1.6, hy + 2.2]], 3.4, 2.6), 'cream', { flat: true, sd: 2220 + i });
        shp(g, S2([[hx - 2.6, hy - 2.2], [hx - 2.2, hy - 5.4], [hx - 0.8, hy - 3.6], [hx + 0.4, hy - 6], [hx + 1.4, hy - 3.6], [hx + 2.6, hy - 4.8], [hx + 2.4, hy - 2]]), 'per', { flat: true, line: DT() * 1.1, sd: 2223 + i });
        shp(g, lump(hx, hy, 3.7, 3.4, 2226 + i, 0.06, 16), 'cream', { flat: true, sd: 2229 + i });
        shp(g, [[hx + 3, hy - 1], [hx + 6.4, hy + 0.2], [hx + 3, hy + 1.2]], 'ochre', { flat: true, line: DT(), sd: 2232 + i });
        shp(g, oval(hx + 2.4, hy + 2.6, 0.9, 1.3, 8), 'per', { flat: true, line: 0 });
        eyes(g, [[hx - 0.2, hy - 0.8], [hx + 1.8, hy - 0.8]], 0.7);
      }
      g.restore();
    }
    /** 小雞 a chick out of a fallen Threehead: round and ochre, one head; it hops after you. */
    function chick(g, ph) {
      const up = Math.abs(Math.sin(ph * TAU)) * 1.6;
      footShadow(g, 0, 0, 7, 1.8);
      g.save(); g.translate(0, -up);
      for (const [x, i] of [[-2, 0], [2, 1]]) shp(g, bone([[x, -4], [x + 0.3, -Math.max(0, Math.sin((ph + i * 0.5) * TAU)) * 0.8 - 0.2]], 2, 1.8), 'brown', { flat: true, line: DT(), sd: 2240 + i });
      shp(g, lump(0, -8, 6.6, 5.8, 2242, 0.08, 20), 'ochre', { sd: 2243 });
      shp(g, S2([[-1, -8.6], [-6.4, -10.4 - up * 0.6], [-5.4, -6.6], [-1.6, -5.6]]), 'ochre', { flat: true, line: DT() * 1.2, sd: 2244 });
      shp(g, [[5.6, -10], [9, -8.8], [5.6, -7.6]], 'per', { flat: true, line: DT(), sd: 2245 });
      eyes(g, [[3.6, -10.2]], 0.9);
      MK.fur(g, 0.6, -13.6, -1.57, 1.8, 3, 2246);
      blush(g, 4.4, -7.8, 1.1);
      g.restore();
    }
    /** 白猿 White Gibbon (多白猿): a white ape with long arms and a gray face; it swings its arms as it walks. */
    function gibbon(g, ph) {
      const s = Math.sin(ph * TAU), b = Math.abs(Math.cos(ph * TAU)) * 0.8;
      footShadow(g, 0, 0, 11, 2.6);
      g.save(); g.translate(0, -b);
      shp(g, bone([[-1, -22], [-5 - s * 4, -13], [-4 - s * 7, -3]], 3, 2.4), mixInk('cream', 'gray', 0.35), { flat: true, sd: 2250 }); // the arm behind
      legs(g, [-3.6, 3], -9, 9, 3.4, 'cream', 2251, ph, 1.6);
      shp(g, lump(0, -16, 7.6, 9.4, 2253, 0.1, 24), 'cream', { sd: 2254 });
      for (const [x, y, a] of [[-6, -20, -2.4], [-6.6, -13, 2.7], [5, -10, 0.6]]) MK.fur(g, x, y, a, 2.4, 2, 2255 + x + y);
      // the head: white fur round a gray face
      shp(g, lump(3.4, -30, 7, 6.6, 2258, 0.1, 20), 'cream', { sd: 2259 });
      shp(g, S2([[3, -32.6], [8.6, -32.4], [9.6, -27.6], [6.6, -24.6], [2.4, -26.6]]), 'gray', { flat: true, line: DT() * 1.2, sd: 2260 });
      eyes(g, [[5, -30.2], [8, -30.2]], 0.95);
      penLine(g, [[5.6, -26.8], [6.6, -26.2], [7.6, -26.8]], DT(), 2261, null, 0);
      MK.fur(g, 1.4, -36.2, -1.8, 2.2, 3, 2262);
      // the arm in front: long, its hand near the ground
      shp(g, bone([[3, -22], [6 + s * 4, -13], [6 + s * 7, -3.4]], 3.2, 2.6), 'cream', { flat: true, sd: 2263 });
      shp(g, oval(6 + s * 7, -2.6, 2, 1.6, 10), 'gray', { flat: true, line: DT(), sd: 2264 });
      g.restore();
    }
    /** 白猿 up its tree (棪木, whose fruit is like an apple): it sits in the fork and throws fruit. Frames 0 to 5
     *  it sits and sways with a fruit in hand; 6 the arm back with a bigger fruit (the throw comes next);
     *  7 the arm out and the hand empty. */
    function gibbonUp(g, ph) {
      const f = Math.round(ph * 8), sw = f < 6 ? Math.sin((f / 6) * TAU) : 0, wind = f === 6, thrown = f === 7;
      footShadow(g, 0, 0, 15, 3.4);
      shp(g, S2([[-3.4, 0], [-2.6, -10], [-3.4, -18], [3, -18], [2.2, -10], [3.6, 0]]), 'brown', { sd: 2270 });
      penLine(g, [[0.4, -2], [-0.6, -9], [0.6, -15]], DT(), 2271, null, 0);
      for (const s of [-1, 1]) shp(g, bone([[0, -15], [s * 7, -20], [s * 10, -24]], 2.6, 1.6), 'brown', { flat: true, sd: 2272 + s });
      // the crown behind it, with fruit
      g.save(); g.translate(sw * 0.5, 0);
      shp(g, lump(0, -28, 15, 10.4, 2275, 0.22, 26), 'green', { sd: 2276 });
      for (const [x, y] of [[-10, -28], [9, -32], [-4, -35.4], [11.4, -24]]) shp(g, oval(x, y, 2, 2.1, 10), 'per', { flat: true, line: DT(), sd: 2277 + x });
      g.restore();
      // the gibbon in the fork
      g.save(); g.translate(0, -19 + Math.abs(sw) * 0.4); g.rotate(sw * 0.05);
      shp(g, bone([[-3, -6], [-8, -2], [-7, 2]], 2.4, 2), mixInk('cream', 'gray', 0.35), { flat: true, sd: 2290 });
      shp(g, lump(0, -4, 5.6, 6.4, 2280, 0.1, 20), 'cream', { sd: 2281 });
      shp(g, lump(1.6, -13, 5.2, 4.8, 2282, 0.1, 18), 'cream', { sd: 2283 });
      shp(g, S2([[1.4, -14.6], [5.6, -14.4], [6.4, -11], [4.4, -9], [1.2, -10.4]]), 'gray', { flat: true, line: DT() * 1.1, sd: 2284 });
      eyes(g, [[2.6, -12.8], [4.8, -12.8]], 0.75);
      // the throwing arm: back with a fruit, out and empty, or holding the next one
      const hand = wind ? [-6, -15] : thrown ? [10, -8] : [7, -3];
      shp(g, bone([[2, -6], [wind ? -3 : 6, wind ? -12 : -6], hand], 2.6, 2.1), 'cream', { flat: true, sd: 2285 });
      if (!thrown) shp(g, oval(hand[0] + (wind ? -1 : 0.6), hand[1] - 0.6, wind ? 2.8 : 2, wind ? 2.9 : 2.1, 10), 'per', { flat: true, line: DT() * 1.2, sd: 2286 });
      else for (let k = 0; k < 3; k++) penLine(g, [[12 + k * 0.8, -11 + k * 2.4], [15 + k * 0.8, -12 + k * 2.4]], DT(), 2287 + k, null, 0);
      g.restore();
    }
    /** 灌灌 Clearmind Dove (其狀如鳩，其音若呵): a gray dove with a lilac sheen on its neck, flying low. Frames 0 to 5
     *  it flaps; 6 it stops and shouts, its beak wide, the shout going out in rings; 7 it swoops, wings back. */
    function clearmind(g, ph) {
      const f = Math.round(ph * 8), shout = f === 6, dive = f === 7, fl = f < 6 ? Math.sin((f / 6) * TAU) : shout ? 1 : -0.6;
      footShadow(g, 0, 0, 9, 2.2, 0.16);
      g.save(); g.translate(0, dive ? -10 : -15 - Math.max(0, fl) * 1.4);
      if (dive) g.rotate(0.32);
      shp(g, S2([[-6, -1], [-14, -3.6], [-14.6, 1.4], [-6, 2.4]]), 'gray', { flat: true, line: DT() * 1.3, sd: 2300 });
      penLine(g, [[-13.4, -2.6], [-13.8, 0.8]], DT() * 1.2, 2301, null, 0);
      if (!dive) shp(g, S2([[-1, -3], [-7, -10 - fl * 6], [-1.6, -9 - fl * 4], [3, -4]]), mixInk('gray', 'key', 0.82), { flat: true, line: DT() * 1.2, sd: 2302 }); // the wing behind
      shp(g, lump(0, 0, 8.4, 5.6, 2303, 0.08, 22), 'gray', { sd: 2304 });
      shp(g, S2([[3.6, -4.4], [7.4, -3.4], [7.6, 1.6], [4, 1.8]]), 'lilac', { flat: true, line: 0 });
      shp(g, oval(8.6, -5.2, 4, 3.6, 16), 'gray', { sd: 2305 });
      if (shout) {
        shp(g, [[11.6, -6.6], [16.4, -8.6], [12.2, -5.2]], 'ochre', { flat: true, line: DT(), sd: 2306 });
        shp(g, [[11.6, -4.6], [16, -2.2], [12.2, -3.8]], 'ochre', { flat: true, line: DT(), sd: 2307 });
        for (let k = 0; k < 3; k++) penLine(g, oval(14, -5.4, 4 + k * 3, 3.4 + k * 3, 8, -0.7, 0.7), DT() * 1.3, 2308 + k, null, 0);
      } else shp(g, [[12, -5.8], [15, -4.8], [12, -4]], 'ochre', { flat: true, line: DT(), sd: 2306 });
      eyes(g, [[9.8, -6.2]], 0.95);
      // the wing in front, with a dove's two bars; swept back in the swoop, speed lines behind
      if (dive) {
        shp(g, S2([[2, -2], [-10, -5], [-12, -2], [-2, 2]]), 'gray', { flat: true, line: DT() * 1.3, sd: 2312 });
        for (let k = 0; k < 3; k++) penLine(g, [[-16 - k * 2, -6 + k * 3], [-22 - k * 2, -7 + k * 3]], DT(), 2316 + k, null, 0);
      } else {
        shp(g, S2([[1.4, -1.6], [-4.4, -11 - fl * 7], [1.6, -9.6 - fl * 5], [5, -2.4]]), 'gray', { flat: true, line: DT() * 1.3, sd: 2312 });
        for (const k of [0.45, 0.7]) penLine(g, [[1 - k * 4, -3 - k * (8 + fl * 6)], [2.6 - k * 1.4, -3 - k * (6.6 + fl * 4.4)]], DT() * 1.4, 2313 + k * 10, null, 0);
      }
      g.restore();
    }
    /** 兕 Onehorn (其狀如牛，蒼黑，一角): a heavy dark ox with one horn on its nose; it plods, and nothing pushes it. */
    function onehorn(g, ph) {
      const b = Math.abs(Math.sin(ph * TAU)) * 0.5, hide = mixInk('hair', 'gray', 0.55);
      footShadow(g, 0, 0, 18, 3.6, 0.26);
      g.save(); g.translate(0, -b);
      legs(g, [-11, -5.4, 5.6, 11], -9, 9, 5, hide, 2320, ph, 1);
      penLine(g, [[-15.6, -17], [-19.4, -12.4], [-18.6, -8.4]], 1.8, 2324);
      shp(g, S2([[-16, -18], [-9, -25.4], [5, -25.6], [13, -21], [14.4, -11], [6, -7.6], [-8, -7.4], [-16, -10.4]]), hide, { sd: 2325 });
      for (const x of [-6.6, 1.6]) penLine(g, [[x, -24], [x - 1.2, -16], [x + 0.2, -9]], DT() * 1.3, 2326 + x, null, 0); // folds of its hide
      // the head, low and broad, its one horn on the nose
      shp(g, S2([[10, -21], [17, -21.6], [22.6, -16], [23, -10.6], [18, -8.6], [11.6, -11]]), hide, { sd: 2330 });
      shp(g, S2([[19.2, -15], [21.6, -22], [21, -28.4], [23.4, -22.6], [23.6, -15.4]]), 'cream', { flat: true, line: DT() * 1.4, sd: 2331 });
      for (const y of [-18, -21]) penLine(g, [[20.4, y], [23.4, y + 0.4]], DT(), 2332 + y, null, 0);
      shp(g, S2([[12, -21], [10.4, -25.4], [13.8, -23.2]]), hide, { flat: true, line: DT() * 1.3, sd: 2335 });
      eyes(g, [[16.2, -16.6]], 1.05);
      penLine(g, [[14.6, -18.8], [17.6, -18.4]], DT() * 1.6, 2336, null, 0);
      inkDot(g, 22, -11.6, 0.5);
      g.restore();
    }
    /** A note of a song (ink): a filled head, a stem and a flag. */
    function songNote(g, x, y, s, sd) {
      g.fillStyle = IK.key; g.beginPath(); g.ellipse(x, y, s * 1.1, s * 0.8, -0.4, 0, TAU); g.fill();
      penLine(g, [[x + s * 0.95, y - s * 0.2], [x + s, y - s * 3.4]], DT() * 1.2, sd, null, 0);
      penLine(g, [[x + s, y - s * 3.4], [x + s * 2.2, y - s * 2.6], [x + s * 2.4, y - s * 1.8]], DT() * 1.2, sd + 1, null, 0);
    }
    /** 鹿蜀 Songstripe (the elite; 其狀如馬而白首，其文如虎而赤尾，其音如謠): a horse with a white head, a tiger's
     *  stripes and a persimmon tail. Frames 0 to 5 it gallops, singing as it goes (notes off its mouth);
     *  6 and 7 it stands, its head up, and sings. */
    function songstripe(g, ph) {
      const f = Math.round(ph * 8), sing = f >= 6, q = sing ? 0 : (f / 6) * TAU;
      const b = sing ? 0 : Math.abs(Math.sin(q)) * 1.4;
      footShadow(g, 0, 0, 19, 4);
      g.save(); g.translate(0, -b);
      // legs: the back pair and the front pair reach and gather, or stand
      [[-11, 0], [-7, 0.6], [8, 0], [12, 0.6]].forEach(([x, o], i) => {
        const front = i >= 2, s = sing ? 0 : Math.cos(q + o) * (front ? 4.4 : -4), up = sing ? 0 : Math.max(0, Math.sin(q + o) * (front ? -1 : 1)) * 3;
        shp(g, bone([[x * 0.8, -13], [x + s * 0.5, -6 - up * 0.6], [x + s, b - up - 0.4]], 3.2, 2.4), i % 2 ? 'ochre' : mixInk('ochre', 'brown', 0.5), { flat: true, sd: 2340 + i });
        shp(g, oval(x + s, b - up - 0.2, 1.8, 1, 8), 'key', { flat: true, line: 0 });
      });
      const tw = sing ? 0 : Math.sin(q) * 2;
      shp(g, S2([[-14, -19], [-21, -21 + tw], [-27, -16 + tw * 1.4], [-22, -15 + tw], [-25, -10 + tw * 1.6], [-17, -13]]), 'per', { flat: true, sd: 2345 });
      shp(g, S2([[-15, -19], [-8, -23], [6, -23.6], [13, -21], [14, -13], [6, -10.4], [-8, -10.4], [-15, -13]]), 'ochre', { sd: 2346 });
      for (const x of [-10, -5, 0, 5]) penLine(g, [[x, -23], [x + 1.4, -18.4], [x - 0.4, -12]], DT() * 2.2, 2347 + x, IK.hair, 0); // a tiger's stripes
      // neck and the white head, up when it sings
      g.save(); g.translate(11, -20); g.rotate(sing ? -0.38 : 0.04 * Math.sin(q));
      shp(g, bone([[0, 0], [5, -8], [7, -13]], 7, 5), 'ochre', { flat: true, sd: 2352 });
      for (let i = 0; i < 4; i++) MK.fur(g, 1.4 + i * 1.6, -3 - i * 2.8, -2.4, 2.4, 2, 2353 + i); // the mane
      shp(g, S2([[3.6, -14.6], [9, -16], [15, -10.6], [15.6, -7], [12, -6], [6.6, -9]]), 'cream', { sd: 2358 });
      shp(g, S2([[5, -15], [5.4, -19.6], [7.6, -16]]), 'cream', { flat: true, line: DT() * 1.2, sd: 2359 });
      eyes(g, [[8.6, -12.4]], 1.05);
      if (sing) { g.fillStyle = IK.key; g.beginPath(); g.ellipse(14.4, -7.4, 1.2, 1.5, 0, 0, TAU); g.fill(); }
      else inkDot(g, 14.2, -8.4, 0.5);
      g.restore();
      // its song
      if (sing) { songNote(g, 30 + (f - 6) * 1.6, -36 - (f - 6) * 3, 1.8, 2360); songNote(g, 23, -42 - (f - 6) * 2, 1.4, 2362); }
      else songNote(g, 26 + f * 0.8, -32 - f * 1.4, 1.4, 2364);
      g.restore();
    }
    /** 小馬 a foal out of a fallen Songstripe: small, ochre with two stripes, a white head; it trots after you. */
    function foal(g, ph) {
      const b = Math.abs(Math.sin(ph * TAU)) * 0.8;
      footShadow(g, 0, 0, 9, 2.2);
      g.save(); g.translate(0, -b);
      legs(g, [-4.6, -2, 3.4, 6], -6, 6, 1.8, 'ochre', 2370, ph, 1.4);
      shp(g, S2([[-6.6, -9], [-11, -10.6], [-10.4, -7], [-7, -6.4]]), 'per', { flat: true, line: DT() * 1.2, sd: 2375 });
      shp(g, lump(0, -9.4, 7.4, 4.2, 2376, 0.06, 20), 'ochre', { sd: 2377 });
      for (const x of [-3.4, 0.6]) penLine(g, [[x, -13.2], [x + 0.8, -9.6], [x - 0.2, -6.4]], DT() * 1.8, 2378 + x, IK.hair, 0);
      shp(g, bone([[4.6, -11], [7.4, -16]], 3.6, 2.8), 'ochre', { flat: true, sd: 2380 });
      shp(g, S2([[6, -18.4], [9.6, -19], [12.6, -15.6], [12, -13.6], [8.4, -14.4]]), 'cream', { sd: 2381 });
      shp(g, S2([[7, -18.4], [7.2, -21.4], [8.6, -18.8]]), 'cream', { flat: true, line: DT(), sd: 2382 });
      eyes(g, [[9.2, -16.8]], 0.8);
      g.restore();
    }
    /** 迷穀老樹 Old Wayglow (the boss; 其狀如榖而黑理，其華四照): an old paper mulberry with black grain in its
     *  bark, roots gripping the ground, a sleepy face in its trunk and seven flowers round its crown. It never
     *  walks; its crown sways. The flowers sit where Core.glowSpot lights them (WAYGLOW). */
    function oldglow(g, ph) {
      const sw = Math.sin(ph * TAU) * 0.5, br = Math.sin(ph * TAU), W = WAYGLOW;
      footShadow(g, 0, 0, 30, 6, 0.24);
      for (const [x1, y1, s] of [[-30, 2, 0], [-20, 3.6, 1], [20, 3.6, 2], [30, 1.6, 3], [-6, 4.6, 4], [9, 4.4, 5]]) shp(g, bone([[x1 * 0.2, -4], [x1 * 0.6, -1 + y1 * 0.3], [x1, y1]], 5, 1.6), 'brown', { flat: true, sd: 2400 + s });
      shp(g, S2([[-11, 0], [-9, -10], [-8, -20], [-7, -28], [7, -28], [8, -20], [9, -10], [11, 0]]), 'brown', { sd: 2410 });
      // its black grain (黑理), round the face
      for (const [x, y0, y1, s] of [[-7.4, -1, -26, 0], [-5.2, -2, -6, 1], [7.4, -1, -26, 2], [5.2, -2, -6, 3], [-2.4, -18.6, -27, 4], [2.6, -18.6, -27, 5], [0.2, -1, -5.6, 6]]) {
        const w = []; for (let t = 0; t <= 1; t += 0.125) w.push([x + Math.sin(t * 6 + s * 2) * 0.6, y0 + (y1 - y0) * t]);
        penLine(g, w, DT() * 1.6, 2412 + s, null, 0);
      }
      // the face: heavy brows over sleepy eyes, a small round mouth
      for (const s of [-1, 1]) {
        beanEye(g, s * 3, -12.4, 1.3, 1.5);
        penLine(g, [[s * 1.2, -15.4], [s * 3.2, -15.8], [s * 5.2, -14.8]], DT() * 1.8, 2420 + s, null, 0);
        blush(g, s * 4.6, -9.4, 1.5);
      }
      g.fillStyle = IK.key; g.beginPath(); g.ellipse(0, -8.4, 1.1, 1.2 + 0.2 * Math.max(0, br), 0, 0, TAU); g.fill();
      // the crown: the lumps behind first, then the big one in front, leaves, the seven flowers
      g.save(); g.translate(sw, 0);
      for (const [x, y, rx, ry, s] of [[-10, -50, 14, 9, 0], [11, -50, 13, 9, 1], [-18, -30, 13, 10, 2], [18, -30, 13, 10, 3], [0, -37, 26, 18, 4]]) shp(g, lump(x, y, rx, ry, 2425 + s, 0.2, 30), 'green', { sd: 2430 + s });
      for (let i = 0; i < 16; i++) { const a = hash(i, 2436) * TAU, d = 0.35 + hash(i, 2437) * 0.55; MK.feather(g, Math.cos(a) * 25 * d, -37 + Math.sin(a) * 17 * d, -Math.PI / 2 + (hash(i, 2438) - 0.5), 1.5, 2440 + i); }
      for (let i = 0; i < W.n; i++) { const p = wayglowSpot(i); wayFlower(g, p[0] / W.k, (p[1] - W.feet) / W.k, 3.2, 2460 + i * 10, br); }
      g.restore();
    }
    const DRAW = { whiteear: whiteear, spurpig: spurpig, oxfin: oxfin, turtle: turtle, backeye: backeye, floodmoan: floodmoan,
      threehead: threehead, chick: chick, gibbon: gibbon, gibbonUp: gibbonUp, clearmind: clearmind, onehorn: onehorn, songstripe: songstripe, foal: foal, oldglow: oldglow };
    /** Paint one at (0, 0) in beast units, frame ph 0..1, with the line of its class. */
    function draw(g, kind, ph, cls) {
      const w0 = penW; penW = PALETTE.px[cls || 'mob'];
      try { DRAW[kind](g, ph); } finally { penW = w0; }
    }
    return { draw: draw, KINDS: Object.keys(DRAW) };
  })();
  // </palette-checked>

  // <palette-checked>
  // ================================================================ things to pick up (art style M)

  /**
   * 墨滴: what a beaten beast leaves (the old light keeps its code, `light`). A drop of ink standing on
   * its point's opposite end, a cream glint toward the light; tier 1 bigger, tier 2 (an elite's) bigger
   * still with an ochre four-point spark. Dark on the pale ground, so it needs no backing.
   */
  function paintLight(g, ph, tier) {
    const H = [46, 58, 74][tier], R = H * 0.34, bob = Math.sin(ph * TAU) * 2.4, cy = -H * 0.1 - bob;
    footShadow(g, 0, H * 0.45, R * 0.95, R * 0.28, 0.22);
    const drop = [];
    for (let i = 0; i < 36; i++) {
      const t = (i / 36) * TAU, s = Math.sin(t / 2);
      drop.push([R * Math.sin(t) * s * 1.06, cy - R * 1.32 * Math.cos(t) + R * 0.3 * s * s]);
    }
    shp(g, drop, 'key', { flat: true, line: PALETTE.px.detail, sd: 3 + tier });
    penLine(g, oval(-R * 0.08, cy + R * 0.12, R * 0.5, R * 0.62, 10, Math.PI * 1.08, Math.PI * 1.5), PALETTE.px.detail * 1.5, 9, IK.cream, 0);
    inkDot(g, -R * 0.32, cy - R * 0.58, R * 0.1, IK.cream);
    if (tier === 2) spark4(g, R * 1.0, cy - R * 0.9, R * 0.62, 'ochre', 21);
  }
  /** A four-point spark (a glint, a daze): ink-edged. */
  function spark4(g, x, y, s, col, sd) {
    const p = [];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2, r = i % 2 ? s * 0.3 : s; p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
    shp(g, p, col, { flat: true, line: PALETTE.px.detail * 1.2, sd: sd || 7 });
  }

  /** 寶箱: a wooden chest with brass bands and a lock, the lid shut; a glint runs over the lock now and then. */
  function paintCrate(g, ph) {
    footShadow(g, 3, 23, 31, 7, 0.24);
    const fx0 = -24, fx1 = 12, fy0 = -4, fy1 = 22, dx = 14, dy = -9;
    const front = [[fx0, fy0], [fx1, fy0], [fx1, fy1], [fx0, fy1]];
    const sideF = [[fx1, fy0], [fx1 + dx, fy0 + dy], [fx1 + dx, fy1 + dy], [fx1, fy1]];
    shp(g, sideF, mixInk('key', 'brown', 0.18), { sd: 31, hk: 0.6 });
    shp(g, front, 'brown', { sd: 32 });
    // the lid: a rounded top over the front, its far edge back and up
    const lid = [[fx0 - 1.5, fy0], [fx1 + 1.5, fy0], [fx1 + 1.5, fy0 - 7], [fx1 - 2, fy0 - 11.5], [fx0 + 2, fy0 - 11.5], [fx0 - 1.5, fy0 - 7]];
    const lidTop = [[fx0 + 2, fy0 - 11.5], [fx1 - 2, fy0 - 11.5], [fx1 - 2 + dx, fy0 - 11.5 + dy], [fx0 + 2 + dx, fy0 - 11.5 + dy]];
    const lidSide = [[fx1 + 1.5, fy0], [fx1 + 1.5 + dx, fy0 + dy], [fx1 + 1.5 + dx, fy0 - 7 + dy], [fx1 - 2 + dx, fy0 - 11.5 + dy], [fx1 - 2, fy0 - 11.5], [fx1 + 1.5, fy0 - 7]];
    shp(g, lidSide, mixInk('key', 'brown', 0.18), { sd: 33, hk: 0.6 });
    shp(g, lidTop, mixInk('cream', 'brown', 0.25), { flat: true, sd: 34 });
    shp(g, lid, 'brown', { sd: 35 });
    // brass bands down the front and over the lid, the lock in the middle
    for (const bx of [fx0 + 6, fx1 - 6]) {
      shp(g, [[bx - 2.2, fy0 - 11.5], [bx + 2.2, fy0 - 11.5], [bx + 2.2, fy1], [bx - 2.2, fy1]], 'ochre', { flat: true, line: PALETTE.px.detail * 1.1, sd: 36 + bx });
      shp(g, [[bx - 2.2 + 0.3, fy0 - 11.5], [bx + 2.2 + 0.3, fy0 - 11.5], [bx + 2.2 + dx, fy0 - 11.5 + dy], [bx - 2.2 + dx, fy0 - 11.5 + dy]], 'ochre', { flat: true, line: PALETTE.px.detail * 1.1, sd: 40 + bx });
    }
    const lx = (fx0 + fx1) / 2;
    shp(g, [[lx - 4.4, fy0 - 3], [lx + 4.4, fy0 - 3], [lx + 4.4, fy0 + 6], [lx, fy0 + 8.4], [lx - 4.4, fy0 + 6]], 'ochre', { flat: true, line: PALETTE.px.detail * 1.2, sd: 44 });
    inkDot(g, lx, fy0 + 2, 1.1);
    penLine(g, [[lx, fy0 + 2.6], [lx, fy0 + 5.2]], PALETTE.px.detail * 1.3, 45, null, 0);
    // planks
    for (const t of [0.42, 0.72]) penLine(g, [[fx0 + 1, fy0 + (fy1 - fy0) * t], [fx0 + 3.6, fy0 + (fy1 - fy0) * t], [fx1 - 1, fy0 + (fy1 - fy0) * t]], PALETTE.px.detail, 46 + t * 10, null, 0);
    const glint = mod(ph * 1.6, 1);
    if (glint < 0.3) spark4(g, lx + 5.5, fy0 - 3.5, 2.6 + 4 * Math.sin((glint / 0.3) * Math.PI), 'cream', 48);
  }

  // ---------------------------------------------------------------- what a chest gives (small pictures, box -50..50)

  /** Lines for a small picture in game px: its device px per design unit, from S (see iconPic). */
  function penIcon(draw) {
    const fn = function (g, S) { withPen(unitPx(g) / S.u, 'ui', () => draw(g)); };
    fn.pen = true;
    return fn;
  }
  /** 祝餘草 (heal): a leek-like bunch of leaves and three small blue flowers. */
  const iconZhuyu = penIcon((g) => {
    footShadow(g, 2, 40, 30, 6, 0.2);
    for (let k = 0; k < 5; k++) {
      const x0 = -8 + k * 4, x1 = -26 + k * 13, top = -18 - (k % 2) * 8;
      shp(g, [[x0 - 2.4, 40], [x0 + 2.4, 40], [x1 + 2.6, top + 8], [x1, top], [x1 - 2.6, top + 8]], 'green', { flat: true, line: PALETTE.px.detail * 1.4, sd: 50 + k });
    }
    for (const [x, y] of [[-20, -26], [2, -38], [22, -24]]) {
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU - Math.PI / 2; shp(g, oval(x + Math.cos(a) * 5.4, y + Math.sin(a) * 5.4, 4.6, 4.6, 10), 'blue', { flat: true, line: PALETTE.px.detail, sd: 60 + i + x }); }
      inkDot(g, x, y, 2.6, IK.ochre);
    }
  });
  /** 迷穀花一照 (vacuum): the 迷穀's flower, whose light shines all round: four petals, light between them, a leaf with black veins. */
  const iconMigu = penIcon((g) => {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      penLine(g, [[Math.cos(a) * 26, Math.sin(a) * 26 - 6], [Math.cos(a) * 42, Math.sin(a) * 42 - 6]], PALETTE.px.ui, 70 + i, null, 0);
    }
    shp(g, [[2, 6], [30, 24], [36, 40], [14, 36]], 'green', { flat: true, line: PALETTE.px.detail * 1.3, sd: 75 });
    penLine(g, [[6, 10], [20, 26], [32, 38]], PALETTE.px.detail * 1.2, 76, null, 0);
    penLine(g, [[0, 4], [-6, 44]], PALETTE.px.ground, 77, IK.hair, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      shp(g, lump(Math.cos(a) * 12, Math.sin(a) * 12 - 6, 11, 11, 80 + i, 0.12, 14), 'cream', { flat: true, line: PALETTE.px.detail * 1.4, sd: 80 + i });
    }
    shp(g, oval(0, -6, 7, 7, 14), 'ochre', { flat: true, line: PALETTE.px.detail * 1.2, sd: 85 });
  });
  /** 一陣大水 (bomb): a wave rearing up and curling over. */
  const iconFlood = penIcon((g) => {
    const crest = [[-44, 36], [-40, 6], [-26, -22], [-4, -38], [20, -38], [36, -26], [38, -10], [26, -6], [18, -16], [6, -14], [-2, 2], [4, 20], [24, 30], [44, 36]];
    shp(g, spline(crest, true, 4), 'blue', { flat: true, line: PALETTE.px.ui, sd: 90 });
    penLine(g, spline([[-30, 10], [-18, -16], [2, -30], [24, -30]], false, 5), PALETTE.px.detail * 1.6, 91, IK.cream, 0);
    MK.water(g, -28, 28, 22, 92, IK.key, PALETTE.px.detail * 1.2);
    MK.water(g, 8, 34, 18, 93, IK.key, PALETTE.px.detail * 1.2);
  });
  /** 金玉 (+1 level): an ochre gold ingot and a green jade disc. */
  const iconGold = penIcon((g) => {
    const disc = oval(14, -8, 28, 28, 32), hole = oval(14, -8, 9, 9, 16);
    g.beginPath(); trace(g, disc, true); trace(g, hole.slice().reverse(), true); g.fillStyle = IK.green; g.fill('evenodd');
    penLoop(g, disc, PALETTE.px.ui, 100); penLoop(g, hole, PALETTE.px.detail * 1.3, 101);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; MK.scale(g, 14 + Math.cos(a) * 18, -8 + Math.sin(a) * 18 - 2, 3.4, 102 + i); }
    const ingot = [[-44, 14], [-34, 8], [-20, 14], [-6, 8], [4, 14], [-4, 36], [-34, 36]];
    shp(g, ingot, 'ochre', { flat: true, line: PALETTE.px.ui, sd: 110 });
    shp(g, lump(-20, 12, 10, 6, 111, 0.1, 14), 'ochre', { flat: true, line: PALETTE.px.detail * 1.3, sd: 112 });
    penLine(g, [[-36, 22], [-28, 19]], PALETTE.px.detail * 1.5, 113, IK.cream, 0);
  });

  // ---------------------------------------------------------------- effects in a run (world units)

  /** The swordsman's cut: one sweep of dry brush (飛白) round him, thick in the swing, white threads at its
   *  tail; dir 1 sweeps clockwise on the screen, -1 the other way (the way his sword goes, see Inkman). */
  function penSlash(ctx, x, y, angle, radius, k, arc, dir) {
    const span = arc || Math.PI, a0 = angle - (dir < 0 ? -span : span) / 2, a1 = angle + (dir < 0 ? -span : span) / 2;
    const sweep = Math.min(1, k * 2.2), fade = 1 - Math.max(0, (k - 0.45) / 0.55);
    if (fade <= 0) return;
    withPen(curRes, 'ui', () => {
      ctx.save(); ctx.globalAlpha = fade;
      dryBrush(ctx, x, y, radius * 0.84, a0, a1, Math.max(6, radius * 0.3), sweep, 0.85, 17);
      ctx.restore();
    });
  }
  /** A beaten beast going back into ink: drops of ink flying out and shrinking, a pale ring spreading. */
  function penPuff(ctx, x, y, r, k) {
    withPen(curRes, 'ui', () => {
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.5;
      penLine(ctx, oval(x, y, r * (0.4 + k * 0.9), r * (0.4 + k * 0.9) * 0.45, 24).concat([[x + r * (0.4 + k * 0.9), y]]), PALETTE.px.detail * 1.4, 120, IK.key, 0);
      ctx.globalAlpha = 1 - k * k;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + i * 1.3, d = r * (0.25 + k * 1.1) * (0.7 + (i % 3) * 0.2), s = (1 - k) * (1.6 + (i % 3) * 0.9);
        inkDot(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.55 - Math.sin(k * Math.PI) * 6, s, IK.key);
      }
      ctx.restore();
    });
  }
  /** Healing: three small leaves of 祝餘 rising and fading (k 0..1). */
  function penHeal(ctx, x, y, k) {
    withPen(curRes, 'ui', () => {
      ctx.save(); ctx.globalAlpha = 1 - k;
      for (const [dx, dy, s, a] of [[-12, -6, 1, -0.5], [10, -14, 0.8, 0.4], [2, -26, 0.9, -0.1]]) {
        const px = x + dx, py = y + dy - k * 22, c = Math.cos(a), sn = Math.sin(a), L = 7 * s, W = 2.8 * s;
        const leaf = [[px - sn * L, py - c * L], [px + c * W, py + sn * W], [px + sn * L * 0.8, py + c * L * 0.8], [px - c * W, py - sn * W]];
        shp(ctx, S2(leaf), 'green', { flat: true, line: PALETTE.px.detail * 1.2, sd: 130 + dx });
      }
      ctx.restore();
    });
  }
  /** Water bursting out (a chest's flood, a star landing): curls thrown round a pale ring, fading (k 0..1). */
  function penBoom(ctx, x, y, r, k) {
    const R = r * (0.4 + 0.6 * k);
    withPen(curRes, 'ui', () => {
      ctx.save(); ctx.globalAlpha = 1 - k;
      ctx.fillStyle = inkA('blue', 0.35); ctx.beginPath(); ctx.ellipse(x, y, R, R, 0, 0, TAU); ctx.fill();
      penLine(ctx, oval(x, y, R, R, 40).concat([[x + R, y]]), PALETTE.px.ui * 1.4, 140, IK.cream, 0);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; MK.water(ctx, x + Math.cos(a) * R * 0.78 - 8, y + Math.sin(a) * R * 0.78, 16, 141 + i, IK.key, PALETTE.px.detail * 1.3); }
      ctx.restore();
    });
  }
  /** 長右's shot: a drop of the water it calls up, flying along +x; it hurts, so an orange point in front with an ink edge. */
  function paintShot(g, R) {
    const drop = [];
    for (let i = 0; i < 28; i++) { const t = (i / 28) * TAU, s = Math.sin(t / 2); drop.push([-R * 1.5 * Math.cos(t) + R * 0.4 * s * s - R * 0.3, R * Math.sin(t) * s]); }
    for (const [dx, dy, s] of [[-2.3, -0.4, 0.26], [-2.9, 0.3, 0.18]]) shp(g, oval(R * dx, R * dy, R * s, R * s, 10), 'blue', { flat: true, line: PALETTE.px.detail, sd: 150 + dx });
    shp(g, drop, 'blue', { flat: true, line: PALETTE.px.mob, sd: 152 });
    penLine(g, oval(R * 0.2, -R * 0.1, R * 0.55, R * 0.45, 8, -Math.PI * 0.85, -Math.PI * 0.35), PALETTE.px.detail * 1.4, 153, IK.cream, 0);
    for (const a of [-0.7, 0, 0.7]) {
      const c = Math.cos(a), s = Math.sin(a), bx = R * 1.15 * c + R * 0.2, by = R * 0.95 * s;
      shp(g, [[bx + c * R * 0.75, by + s * R * 0.75], [bx - s * R * 0.32, by + c * R * 0.32], [bx + s * R * 0.32, by - c * R * 0.32]], 'per', { flat: true, line: PALETTE.px.detail * 1.2, sd: 154 + a });
    }
  }
  /**
   * 長右's flood (new, block 1): the water rising round it while it is out. A flat oval of shallow
   * water with curls in it; its edge hurts, so a dashed ink edge that turns with t and orange teeth
   * pointing out. Lay it on the ground under the boss: fx.flood(ctx, x, y, rx, t), ry = rx * 0.34.
   */
  function penFlood(ctx, x, y, rx, t) {
    const ry = rx * 0.34;
    withPen(curRes, 'ground', () => {
      const p = lump(x, y, rx, ry, 161, 0.08, 56);
      ctx.beginPath(); trace(ctx, p, true); ctx.fillStyle = inkA('blue', 0.5); ctx.fill();
      for (let i = 0; i < 9; i++) { const a = hash(i, 162) * TAU, d = 0.3 + hash(i, 163) * 0.5; MK.water(ctx, x + Math.cos(a + (t || 0) * 0.15) * rx * d - 8, y + Math.sin(a + (t || 0) * 0.15) * ry * d, 16, 164 + i, IK.key, PALETTE.px.detail * 1.1); }
      const n = 26, turn = ((t || 0) * 0.12) % (TAU / n);
      for (let i = 0; i < n; i++) {
        const b0 = (i / n) * TAU + turn, q = [];
        for (let k = 0; k <= 4; k++) { const a = b0 + ((TAU / n) * 0.55 * k) / 4; q.push([x + Math.cos(a) * rx, y + Math.sin(a) * ry]); }
        penLine(ctx, q, PALETTE.px.ui, 170 + i, IK.key, 0);
      }
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) / 12) * TAU + turn, cx = x + Math.cos(a) * rx, cy = y + Math.sin(a) * ry, nx = Math.cos(a), ny = Math.sin(a) * 0.55;
        shp(ctx, [[cx + nx * 10, cy + ny * 10], [cx - ny * 4.4, cy + nx * 2.2], [cx + ny * 4.4, cy - nx * 2.2]], 'per', { flat: true, line: PALETTE.px.detail * 1.2, sd: 200 + i });
      }
    });
  }
  // </palette-checked>

  // ================================================================ the harbour

  const C = {
    stone: ['#cbbfab', '#9a8d79', '#e7ddcc'], white: ['#f6efdf', '#d6c7a8', '#fffaf0'], wax: ['#a3392a', '#72231a', '#c8604c'],
    bark: ['#8f6844', '#61432a', '#b48b62'], wood: ['#bf925f', '#8a6239', '#dfb98a'], plank: ['#cfa673', '#9c7446', '#ead0a6'],
    sail: ['#f5ecd5', '#d2c19c', '#fffaf0'], slate: ['#7d93a6', '#566b7e', '#aebfcd'], roof: ['#6e8aa0', '#4b6377', '#9ab3c6'],
    paper: ['#faf3e2', '#e3d3ae', '#fffaf0'], sea: ['#8fb0c2', '#6a8ea3', '#b8d0dd'], navy: ['#3f5f8c', '#2a4468', '#6f8fbd'],
  };

  // ================================================================ the town (Fogside)

  // The gate out of town: an old stone arch, older than the town, standing in its wall, a lantern
  // on a bracket and the road running out under it. Units: its foot's middle at 0, 0.
  // GATE.inner is half the opening, GATE.outer the pillars' outside, GATE.spring where the arch
  // starts; the wall's stakes end inside the pillars (townWall).
  const GATE = { inner: 34, outer: 58, spring: -64 };

  // <palette-checked>
  // ================================================================ 招搖山: the run's ground

  /*
   * 招搖山 above the West Sea (block 1, art style M). One smooth value over the world (landAt) says
   * what the ground is at each point: the meadow, sand, or the sea's shallows (far to the west, and
   * in a few hollows). Each kind is one mix of two inks (grass = green at 55% on paper, sand = ochre
   * at 30%, the shallows blue at 75%), so nothing in between gets painted; the edges get a broken ink
   * line, the sea a broken line of foam. Grass, pebbles, stones and the sea's curls are laid per cell
   * of the world from a hash of the cell, so a strip of the floor paints exactly as the whole would.
   * Nothing on the ground stands up (no trees): whatever stands is drawn sorted with the people. No
   * hatching either: it is fixed to the screen, and the floor is painted in strips.
   */
  const LAND = { cell: 16, item: 88, sea: 0.33, sand: 0.42 };
  const LAND_INK = { grass: ['green', 0.55], sand: ['ochre', 0.3], sea: ['blue', 0.75] };
  const LAND_RGB = {};
  for (const k in LAND_INK) {
    const A = parseInt(IK[LAND_INK[k][0]].slice(1), 16), B = parseInt(IK.paper.slice(1), 16), t = LAND_INK[k][1];
    LAND_RGB[k] = [16, 8, 0].map((s) => Math.round(((B >> s) & 255) + (((A >> s) & 255) - ((B >> s) & 255)) * t));
  }
  /** What the ground is at world (x, y): below LAND.sea the shallows, below LAND.sand sand, else grass. */
  function landAt(x, y) {
    const a = noise2(x / 1500, y / 1500, 41), b = noise2(x / 560 + 7.3, y / 560 - 2.1, 42), c = noise2(x / 210, y / 210, 43);
    const west = Math.max(0, (-x - 2600) / 1600), home = 0.12 * Math.max(0, 1 - Math.hypot(x, y) / 1100);
    return a * 0.6 + b * 0.3 + c * 0.1 - west + home;
  }
  const landKind = (v) => (v < LAND.sea ? 'sea' : v < LAND.sand ? 'sand' : 'grass');

  /*
   * 迷穀林 Wayglow Wood (block 3): the same way of painting, a forest floor instead of the shore. Two
   * kinds, no sea: moss (green at 70% on paper) and bare earth under fallen leaves (brown at 32%), one
   * ink line between them; on it grass and leaves on the moss, leaves, twigs and pebbles on the earth.
   * landPlace says which ground the floor is painting (ground's o.place).
   */
  const FOREST = { litter: 0.42 };
  const FOREST_INK = { litter: ['brown', 0.32], moss: ['green', 0.7] };
  for (const k in FOREST_INK) {
    const A = parseInt(IK[FOREST_INK[k][0]].slice(1), 16), B = parseInt(IK.paper.slice(1), 16), t = FOREST_INK[k][1];
    LAND_RGB[k] = [16, 8, 0].map((s) => Math.round(((B >> s) & 255) + (((A >> s) & 255) - ((B >> s) & 255)) * t));
  }
  let landPlace = 'beckon';
  const inWood = () => landPlace === 'wayglow';
  function woodAt(x, y) {
    const a = noise2(x / 1300, y / 1300, 51), b = noise2(x / 480 + 3.1, y / 480 - 5.2, 52), c = noise2(x / 190, y / 190, 53);
    return a * 0.6 + b * 0.3 + c * 0.1 + 0.1 * Math.max(0, 1 - Math.hypot(x, y) / 900);
  }
  const groundAt = (x, y) => (inWood() ? woodAt(x, y) : landAt(x, y));
  /** A fallen leaf: a small pointed oval with its vein, turned by a. */
  function leaf(g, x, y, s, a, ink, sd) {
    const c = Math.cos(a), sn = Math.sin(a), at = (u, v) => [x + u * c - v * sn, y + u * sn + v * c];
    shp(g, S2([at(-s, 0), at(-s * 0.2, -s * 0.5), at(s, 0), at(-s * 0.2, s * 0.5)]), ink, { flat: true, line: PALETTE.px.detail, sd });
    penLine(g, [at(-s * 1.2, 0), at(s * 0.7, 0)], PALETTE.px.detail * 0.8, sd + 1, null, 0);
  }

  /** The values of landAt on the grid of LAND.cell covering world [x0, x1] x [y0, y1], one cell over. */
  function landGrid(x0, y0, x1, y1) {
    const C = LAND.cell, i0 = Math.floor(x0 / C) - 1, j0 = Math.floor(y0 / C) - 1, ni = Math.ceil(x1 / C) + 2 - i0, nj = Math.ceil(y1 / C) + 2 - j0;
    const v = new Float32Array(ni * nj);
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) v[j * ni + i] = groundAt((i0 + i) * C, (j0 + j) * C);
    return { i0, j0, ni, nj, v, at: (i, j) => v[(j - j0) * ni + (i - i0)] };
  }

  /** The ground's colours over the world rectangle, pixel by pixel at res, onto q (whose transform is res). */
  function paintLandFill(q, G, x0, y0, w, h, res) {
    const step = Math.max(1, Math.ceil(Math.sqrt((w * res * h * res) / 4.5e6))), r = res / step;
    const X0 = Math.floor(x0 * r), Y0 = Math.floor(y0 * r), PW = Math.ceil((x0 + w) * r) - X0, PH = Math.ceil((y0 + h) * r) - Y0;
    if (PW < 1 || PH < 1) return;
    const cv = makeCanvas(PW, PH), cg = cv.getContext('2d'), img = cg.createImageData(PW, PH), d = img.data, C = LAND.cell;
    const wood = inWood(), S = wood ? -Infinity : LAND.sea, D = wood ? FOREST.litter : LAND.sand, cols = wood ? [LAND_RGB.litter, LAND_RGB.litter, LAND_RGB.moss] : [LAND_RGB.sea, LAND_RGB.sand, LAND_RGB.grass];
    for (let py = 0; py < PH; py++) {
      const wy = (Y0 + py + 0.5) / r, gj = Math.floor(wy / C), fy = wy / C - gj, row = (gj - G.j0) * G.ni;
      for (let px = 0; px < PW; px++) {
        const wx = (X0 + px + 0.5) / r, gi = Math.floor(wx / C), fx = wx / C - gi, k = row + gi - G.i0;
        const a = G.v[k], b = G.v[k + 1], c = G.v[k + G.ni], e = G.v[k + G.ni + 1];
        const v = (a + (b - a) * fx) * (1 - fy) + (c + (e - c) * fx) * fy, col = cols[v < S ? 0 : v < D ? 1 : 2], o = (py * PW + px) * 4;
        d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
      }
    }
    cg.putImageData(img, 0, 0);
    const sm = q.imageSmoothingEnabled; q.imageSmoothingEnabled = false;
    q.drawImage(cv, X0 / r, Y0 / r, PW / r, PH / r);
    q.imageSmoothingEnabled = sm;
  }

  /** The edges where the ground changes: an ink line broken into thick, thin and none; foam in the sea. */
  function paintLandEdges(q, G, x0, y0, w, h) {
    const C = LAND.cell, i1 = Math.floor((x0 + w) / C), j1 = Math.floor((y0 + h) / C);
    const lines = inWood() ? [[FOREST.litter, 'key', PALETTE.px.ground, PALETTE.px.detail * 0.8, 0]]
      : [[LAND.sand, 'key', PALETTE.px.ground, PALETTE.px.detail * 0.8, 0], [LAND.sea, 'key', PALETTE.px.ground * 1.1, PALETTE.px.detail, 1], [LAND.sea - 0.014, 'cream', PALETTE.px.ground * 1.7, PALETTE.px.ground, 2]];
    for (const [th, ink, thick, thin, sd] of lines) {
      const P = [new Path2D(), new Path2D()];
      for (let j = Math.floor(y0 / C) - 1; j <= j1; j++) for (let i = Math.floor(x0 / C) - 1; i <= i1; i++) {
        const a = G.at(i, j), b = G.at(i + 1, j), c = G.at(i + 1, j + 1), e = G.at(i, j + 1);
        const cut = (p, q2, va, vb) => { const t = (th - va) / (vb - va); return [(p[0] + (q2[0] - p[0]) * t) * C, (p[1] + (q2[1] - p[1]) * t) * C]; };
        const pts = [];
        if ((a < th) !== (b < th)) pts.push(cut([i, j], [i + 1, j], a, b));
        if ((b < th) !== (c < th)) pts.push(cut([i + 1, j], [i + 1, j + 1], b, c));
        if ((c < th) !== (e < th)) pts.push(cut([i + 1, j + 1], [i, j + 1], c, e));
        if ((e < th) !== (a < th)) pts.push(cut([i, j + 1], [i, j], e, a));
        for (let k = 0; k + 1 < pts.length; k += 2) {
          const mx = (pts[k][0] + pts[k + 1][0]) / 2, my = (pts[k][1] + pts[k + 1][1]) / 2, n = noise2(mx / 70, my / 70, 60 + sd);
          if (n < 0.3) continue; // the line breaks off here
          const path = P[n > 0.55 ? 0 : 1];
          path.moveTo(pts[k][0], pts[k][1]); path.lineTo(pts[k + 1][0], pts[k + 1][1]);
        }
      }
      q.lineCap = 'round'; q.lineJoin = 'round'; q.strokeStyle = IK[ink];
      q.lineWidth = U(q, thick); q.stroke(P[0]);
      q.lineWidth = U(q, thin); q.stroke(P[1]);
    }
  }

  // The things lying on the ground in one cell of LAND.item, kept as paths (in world units) per
  // resolution: a strip of the floor only fills them.
  const landCells = new Map();
  /** A stand-in for a canvas that keeps each fill as a path instead of painting it. */
  function recorder(res) {
    let cur = null;
    const out = [], tf = { a: res, b: 0, c: 0, d: res, e: 0, f: 0 };
    return {
      out, fillStyle: IK.key,
      getTransform: () => tf, save() {}, restore() {},
      beginPath() { cur = new Path2D(); },
      moveTo(x, y) { cur.moveTo(x, y); }, lineTo(x, y) { cur.lineTo(x, y); }, closePath() { cur.closePath(); },
      ellipse(x, y, rx, ry, r, a0, a1) { cur.ellipse(x, y, rx, ry, r, a0, a1); }, arc(x, y, r, a0, a1) { cur.arc(x, y, r, a0, a1); },
      fill() { out.push([cur, this.fillStyle]); },
    };
  }
  function pebble(g, x, y, s, sd) {
    shp(g, lump(x, y, 2.8 * s, 1.7 * s, sd, 0.25, 10), 'gray', { flat: true, line: PALETTE.px.detail, sd });
  }
  function stone(g, x, y, r, sd) {
    footShadow(g, x, y - r * 0.05, r * 1.05, r * 0.32, 0.2);
    const sil = lump(x, y - r * 0.46, r, r * 0.6, sd, 0.2, 20).map(([px, py]) => [px, Math.min(py, y)]);
    shp(g, sil, mixInk('key', 'gray', 0.2), { flat: true, line: PALETTE.px.ground, sd });
    shp(g, lump(x - r * 0.12, y - r * 0.66, r * 0.78, r * 0.3, sd + 1, 0.15, 16), 'gray', { flat: true, line: PALETTE.px.detail, sd: sd + 2 });
  }
  function landCell(i, j, res) {
    const key = landPlace + '|' + i + ',' + j + '|' + res.toFixed(3);
    let c = landCells.get(key);
    if (c) return c;
    const g = recorder(res), N = LAND.item, h = (k) => hash(i * 92821 + j * 68917 + k, 77);
    withPen(res, 'ground', () => {
      if (inWood()) {
        for (let k = 0; k < 7; k++) {
          const x = (i + h(k * 5)) * N, y = (j + h(k * 5 + 1)) * N, moss = woodAt(x, y) >= FOREST.litter, roll = h(k * 5 + 2), s = h(k * 5 + 3), sd = (i * 31 + j * 17 + k * 7) & 0xffff;
          if (moss) {
            if (k < 2 || (k < 4 && roll < 0.35)) MK.grass(g, x, y, 7 + s * 5, sd);
            else if (roll < 0.4) leaf(g, x, y, 3 + s * 1.6, s * TAU, s < 0.5 ? 'green' : 'ochre', sd);
            else if (k === 6 && roll > 0.93) stone(g, x, y, 10 + s * 8, sd);
          } else if (roll < 0.55) leaf(g, x, y, 3 + s * 2, roll * 40, ['ochre', 'brown', 'per'][k % 3], sd);
          else if (k < 2) penLine(g, [[x - 6 - s * 4, y], [x, y - 1.6], [x + 6 + s * 4, y + 0.6]], PALETTE.px.detail * 1.3, sd, IK.brown, 0);
          else if (roll < 0.75) pebble(g, x, y, 0.7 + s * 0.6, sd);
        }
        return;
      }
      for (let k = 0; k < 7; k++) {
        const x = (i + h(k * 5)) * N, y = (j + h(k * 5 + 1)) * N, kind = landKind(landAt(x, y)), roll = h(k * 5 + 2), sd = (i * 31 + j * 17 + k * 7) & 0xffff;
        if (kind === 'grass') {
          if (k < 2 || (k < 4 && roll < 0.35)) MK.grass(g, x, y, 7 + h(k * 5 + 3) * 5, sd);
          else if (roll < 0.3) pebble(g, x, y, 0.8 + h(k * 5 + 3) * 0.6, sd);
          else if (k === 6 && roll > 0.93) stone(g, x, y, 11 + h(k * 5 + 3) * 9, sd);
        } else if (kind === 'sand') {
          if (roll < 0.45) pebble(g, x, y, 0.7 + h(k * 5 + 3) * 0.6, sd);
          else if (k === 0) MK.grass(g, x, y, 6 + h(k * 5 + 3) * 3, sd);
        } else if (k < 3 && landAt(x, y) < LAND.sea - 0.03) {
          MK.water(g, x, y, 14 + h(k * 5 + 3) * 8, sd, IK.key, PALETTE.px.detail * 1.1);
        }
      }
    });
    c = g.out;
    landCells.set(key, c);
    if (landCells.size > 3000) landCells.delete(landCells.keys().next().value);
    return c;
  }
  function paintLandItems(q, x0, y0, w, h, res) {
    const N = LAND.item, M = 26; // how far a thing reaches out of its cell
    for (let j = Math.floor((y0 - M) / N); j <= Math.floor((y0 + h + M) / N); j++) {
      for (let i = Math.floor((x0 - M) / N); i <= Math.floor((x0 + w + M) / N); i++) {
        for (const [path, col] of landCell(i, j, res)) { q.fillStyle = col; q.fill(path); }
      }
    }
  }

  /** 招搖山 over the world rectangle (x0, y0, w, h), painted straight onto q at res. */
  function paintGround(q, x0, y0, w, h, res) {
    withPen(res, 'ground', () => {
      const G = landGrid(x0, y0, x0 + w, y0 + h);
      paintLandFill(q, G, x0, y0, w, h, res);
      paintLandEdges(q, G, x0, y0, w, h);
      paintLandItems(q, x0, y0, w, h, res);
    });
  }
  // </palette-checked>

  // A run's floor (the ground and the things lying on it) is kept in one picture the
  // size of the screen that wraps around at its edges. When the view moves, only the strip that came
  // into sight is painted; each frame then copies the picture to the screen pixel for pixel, which
  // costs about what one plain fill does.
  let floorBuf = null, floorKey = '', floorX = 0, floorY = 0, floorOk = false;

  /** Paint the world rectangle [X, X + PW) x [Y, Y + PH) (device pixels) wherever it wraps in the floor. */
  function paintFloor(X, Y, PW, PH, res) {
    const BW = floorBuf.width, BH = floorBuf.height, q = floorBuf.getContext('2d');
    for (let x = X; x < X + PW;) {
      const bx = mod(x, BW), pw = Math.min(X + PW - x, BW - bx);
      for (let y = Y; y < Y + PH;) {
        const by = mod(y, BH), ph = Math.min(Y + PH - y, BH - by);
        q.save();
        q.setTransform(1, 0, 0, 1, 0, 0);
        q.beginPath(); q.rect(bx, by, pw, ph); q.clip();
        q.setTransform(res, 0, 0, res, bx - x, by - y);
        const u = x / res - 1, v = y / res - 1, uw = pw / res + 2, vh = ph / res + 2;
        paintGround(q, u, v, uw, vh, res);
        q.restore();
        y += ph;
      }
      x += pw;
    }
  }

  /**
   * 招搖山 under the world rectangle (x0, y0, w, h), at the current resolution (o.fog is no longer
   * used: it is always day). With a run's camera (the current resolution and whole device pixels)
   * it comes from the floor picture above; any other transform paints it straight.
   */
  function ground(ctx, x0, y0, w, h, o) {
    if (o && o.place === 'lerna' && PX()) { PX().ground(ctx, x0, y0, w, h, o); return; } // Lerna's marsh is pixel-art.js's
    const res = (o && o.res) || curRes;
    landPlace = o && o.place === 'wayglow' ? 'wayglow' : 'beckon';
    const m = ctx.getTransform ? ctx.getTransform() : null;
    if (!m || m.b || m.c || Math.abs(m.a - res) > 1e-9 || Math.abs(m.d - res) > 1e-9 || m.e !== Math.round(m.e) || m.f !== Math.round(m.f)) {
      paintGround(ctx, x0, y0, w, h, res);
      return;
    }
    const BW = Math.ceil(w * res - 1e-6), BH = Math.ceil(h * res - 1e-6), key = landPlace + ' ' + res.toFixed(3) + ' ' + BW + 'x' + BH;
    if (key !== floorKey) {
      if (!floorBuf) { floorBuf = makeCanvas(BW, BH); floorBuf.getContext('2d', { alpha: false }); }
      else { floorBuf.width = BW; floorBuf.height = BH; }
      floorKey = key; floorOk = false;
    }
    const vx = -m.e, vy = -m.f; // the screen's top left in device pixels of the world
    if (!floorOk || Math.abs(vx - floorX) >= BW || Math.abs(vy - floorY) >= BH) {
      paintFloor(vx, vy, BW, BH, res);
      floorOk = true;
    } else {
      // first the columns that came into sight, over the rows still held; then the rows
      if (vx > floorX) paintFloor(floorX + BW, floorY, vx - floorX, BH, res);
      else if (vx < floorX) paintFloor(vx, floorY, floorX - vx, BH, res);
      if (vy > floorY) paintFloor(vx, floorY + BH, BW, vy - floorY, res);
      else if (vy < floorY) paintFloor(vx, vy, BW, floorY - vy, res);
    }
    floorX = vx; floorY = vy;
    const bx = mod(vx, BW), by = mod(vy, BH), w1 = BW - bx, h1 = BH - by;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(floorBuf, bx, by, w1, h1, 0, 0, w1, h1);
    if (bx) ctx.drawImage(floorBuf, 0, by, bx, h1, w1, 0, bx, h1);
    if (by) ctx.drawImage(floorBuf, bx, 0, w1, by, 0, h1, w1, by);
    if (bx && by) ctx.drawImage(floorBuf, 0, 0, bx, by, w1, h1, bx, by);
    ctx.restore();
  }

  // ================================================================ attacks (drawn live, optional)

  const fx = {
    /** Lookout (the Archer's first): an arrow flying at angle, in the pen (fx.arrow below); a dashed cream line behind it as long as trail. */
    arrow: function (ctx, x, y, angle, trail) { arrowFx(ctx, x, y, angle, trail); },
    /** Stargazer: where the star will land. k 0..1 until it lands. */
    mark: function (ctx, x, y, r, k) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.5 * k;
      ctx.setLineDash([7, 6]); ctx.lineDashOffset = -k * 26; ctx.lineWidth = 2.4; ctx.strokeStyle = DANGER;
      ctx.beginPath(); ctx.arc(x, y, r * (1.15 - 0.15 * k), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,214,150,' + (0.12 + 0.18 * k).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.restore();
    },
    /** Stargazer: the star on its way down; k 0..1 until it lands at (x, y). */
    star: function (ctx, x, y, k, size) {
      const s = size || 12, h = (1 - k) * 160, sx = x - h * 0.45, sy = y - h;
      ctx.save();
      const gl = ctx.createLinearGradient(sx, sy, sx - 40, sy - 70);
      gl.addColorStop(0, 'rgba(255,244,200,0.85)'); gl.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.strokeStyle = gl; ctx.lineWidth = s * 0.9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 40, sy - 70); ctx.stroke();
      ctx.beginPath(); star5(ctx, sx, sy, s, s * 0.45, k * 3); ctx.fillStyle = '#fff4c2'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke();
      ctx.restore();
    },
    /** Lamplighter: light pushing out from you; r is how far it has gone, k 0..1 over its life. */
    ring: function (ctx, x, y, r, k) {
      ctx.save();
      const w = 14, a = 1 - k;
      const gl = ctx.createRadialGradient(x, y, Math.max(0, r - w), x, y, r + w * 0.4);
      gl.addColorStop(0, 'rgba(255,222,140,0)'); gl.addColorStop(0.7, 'rgba(255,226,150,' + (0.55 * a).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r + w * 0.4, 0, TAU); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,246,214,' + (0.9 * a).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      ctx.restore();
    },
    // art style M (above): the cut, a beast going back into ink, healing, water bursting, 長右's flood
    slash: penSlash, puff: penPuff, heal: penHeal, boom: penBoom, flood: penFlood,
  };

  // ================================================================ small pictures

  // What stands for an attack, a boost, a prize, a skill or a number on a card, 14 to 46 CSS px
  // across: the same ink and watercolour with fewer parts, and a rim of paper round each one (a
  // sticker), so they stay clear on the game's dark panels and on the sand. Drawn in a box of
  // -50..50; the parts stay inside about -44..44 so the rim fits. Same effect, same picture: the
  // skill slots and a card's numbers share them (power, size, time, health).
  const HEART = ['#ee8566', '#bd5640', '#ffc0a3'];
  const SUN = ['#ffd25e', '#df992b', '#fff2bf'];
  const EMBER = ['#f49a48', '#c8661c', '#ffd09a'];
  const SKY = ['#e6eef5', '#b1c3d2', '#ffffff'];
  const IRON = ['#8a96a3', '#5c6773', '#c1cad3'];
  const SOUP = ['#eaa95a', '#c07a2c', '#f9d18f'];
  const FISH = ['#9fb2c1', '#6f8396', '#d0dce6'];
  const MARK = ['#fff6d6', '#e6d3a6', '#ffffff'];   // the plus, the arrow up: cream
  const RIM = [245, 237, 216];                      // the paper rim: the paper ink (art style M)

  /** A stroke with an ink outline. */
  function inkLine(q, path, w, col, S) {
    q.save(); q.lineCap = 'round'; q.lineJoin = 'round';
    q.beginPath(); path(q); q.strokeStyle = INK; q.lineWidth = w + S.lw * 1.5; q.stroke();
    q.beginPath(); path(q); q.strokeStyle = col; q.lineWidth = w; q.stroke();
    q.restore();
  }
  function heartPath(q, x, y, s) {
    q.moveTo(x, y + s * 0.95);
    q.bezierCurveTo(x - s * 0.35, y + s * 0.6, x - s * 1.05, y + s * 0.15, x - s, y - s * 0.38);
    q.bezierCurveTo(x - s * 0.95, y - s * 0.92, x - s * 0.22, y - s * 1.02, x, y - s * 0.52);
    q.bezierCurveTo(x + s * 0.22, y - s * 1.02, x + s * 0.95, y - s * 0.92, x + s, y - s * 0.38);
    q.bezierCurveTo(x + s * 1.05, y + s * 0.15, x + s * 0.35, y + s * 0.6, x, y + s * 0.95);
    q.closePath();
  }
  function plusPath(q, x, y, a, b) {
    q.moveTo(x - b, y - a); q.lineTo(x + b, y - a); q.lineTo(x + b, y - b); q.lineTo(x + a, y - b); q.lineTo(x + a, y + b); q.lineTo(x + b, y + b);
    q.lineTo(x + b, y + a); q.lineTo(x - b, y + a); q.lineTo(x - b, y + b); q.lineTo(x - a, y + b); q.lineTo(x - a, y - b); q.lineTo(x - b, y - b); q.closePath();
  }
  function upPath(q, x, y, s) { q.moveTo(x, y - s); q.lineTo(x + s * 1.08, y + s * 0.75); q.lineTo(x - s * 1.08, y + s * 0.75); q.closePath(); }
  function burstPath(q, x, y, r, ri, n, a) {
    for (let i = 0; i < n * 2; i++) {
      const b = (a || 0) - Math.PI / 2 + (i * Math.PI) / n, rr = i % 2 ? ri : r * (i % 4 === 0 ? 1 : 0.84);
      if (i) q.lineTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr); else q.moveTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr);
    }
    q.closePath();
  }
  function ringPath(q, x, y, r, ri) { circle(q, x, y, r); q.moveTo(x + ri, y); q.arc(x, y, ri, 0, TAU, true); }
  /** A glimmer with its four points, as it lies on the sand. */
  function sparkle(q, x, y, r, S) {
    q.beginPath(); star4(q, x, y, r * 1.8, r * 0.32); q.fillStyle = '#fff6d6'; q.fill(); q.lineWidth = S.il; q.strokeStyle = 'rgba(110,72,18,0.9)'; q.stroke();
    glimmer(q, x, y, r, S);
  }
  /** A tail of light from (x, y) back to (ex, ey): w wide at the head, fading to nothing. */
  function comet(q, x, y, ex, ey, w, a) {
    const len = Math.hypot(x - ex, y - ey), nx = -(y - ey) / len, ny = (x - ex) / len;
    const gl = q.createLinearGradient(x, y, ex, ey);
    gl.addColorStop(0, 'rgba(255,240,190,' + a + ')'); gl.addColorStop(0.45, 'rgba(255,240,190,' + (a * 0.5).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,240,190,0)');
    const ang = Math.atan2(y - ey, x - ex);   // the way it is going: the round head faces that way
    q.beginPath(); q.moveTo(x + nx * w, y + ny * w); q.lineTo(ex, ey); q.lineTo(x - nx * w, y - ny * w); q.arc(x, y, w, ang - Math.PI / 2, ang + Math.PI / 2, false);
    q.closePath(); q.fillStyle = gl; q.fill();
  }
  /** A glimmer, like the ones monsters leave. */
  function glimmer(q, x, y, r, S) {
    const gl = q.createRadialGradient(x, y, r * 0.3, x, y, r * 2.2);
    gl.addColorStop(0, 'rgba(255,220,120,0.7)'); gl.addColorStop(1, 'rgba(255,210,100,0)');
    q.fillStyle = gl; q.beginPath(); circle(q, x, y, r * 2.2); q.fill();
    q.beginPath(); circle(q, x, y, r); q.fillStyle = '#fffbe9'; q.fill(); q.lineWidth = S.il * 1.3; q.strokeStyle = 'rgba(110,72,18,0.9)'; q.stroke();
  }

  /** Broadsword (the swordsman's): point up and to the right. */
  function iconSlash(g, S) {
    const W = (fn) => local({ x: 2, y: -2 }, -Math.PI / 4, fn);
    figure(g, [
      { path: W((q) => { q.moveTo(-6, -9.5); q.lineTo(32, -9.5); q.lineTo(48, 0); q.lineTo(32, 9.5); q.lineTo(-6, 9.5); q.closePath(); }), col: STEEL,
        light: W((q) => { q.strokeStyle = 'rgba(255,255,255,0.9)'; q.lineWidth = 3.2; q.beginPath(); q.moveTo(-3, -5); q.lineTo(34, -5); q.stroke(); }),
        detail: W((q) => { q.globalAlpha = 0.55; q.beginPath(); q.moveTo(-2, 1.6); q.lineTo(29, 1.6); q.stroke(); q.globalAlpha = 1; }) },
      { path: W((q) => q.rect(-30, -5, 22, 10)), col: LEATHER, detail: W((q) => { q.beginPath(); for (let x = -27; x < -10; x += 5.5) { q.moveTo(x, -5); q.lineTo(x + 3.6, 5); } q.stroke(); }) },
      { path: W((q) => { q.moveTo(-13, -20); q.quadraticCurveTo(-7.5, -21.5, -5.5, -18); q.lineTo(-5.5, 18); q.quadraticCurveTo(-7.5, 21.5, -13, 20); q.closePath(); }), col: BRASS },
      { path: W((q) => circle(q, -35.5, 0, 6.8)), col: BRASS },
    ], S);
  }

  /** Longbow (the lookout's): drawn, the arrow pointing up and to the right; thick parts so it reads at 17 px. */
  function iconArrow(g, S) {
    const W = (fn) => local({ x: -2, y: 2 }, -Math.PI / 4, fn);
    figure(g, [
      { raw: W((q) => { q.strokeStyle = INK; q.lineWidth = S.il * 1.5; q.lineJoin = 'round'; q.beginPath(); q.moveTo(-9, -37); q.lineTo(-33, 0); q.lineTo(-9, 37); q.stroke(); }) },
      { path: W((q) => { q.moveTo(-11, -41); q.bezierCurveTo(8, -40, 21, -19, 21, 0); q.bezierCurveTo(21, 19, 8, 40, -11, 41); q.lineTo(-7, 34); q.bezierCurveTo(3, 32, 9, 16, 9, 0); q.bezierCurveTo(9, -16, 3, -32, -7, -34); q.closePath(); }), col: WOOD },
      { path: W((q) => q.rect(-34, -3.5, 72, 7)), col: [WOOD[2], WOOD[0], '#ecd1a6'] },
      { path: W((q) => { q.moveTo(54, 0); q.lineTo(32, -13); q.lineTo(37, 0); q.lineTo(32, 13); q.closePath(); }), col: STEEL },
      { path: W((q) => { q.moveTo(-21, 0); q.lineTo(-32, -11); q.lineTo(-42, -11); q.lineTo(-33, 0); q.lineTo(-42, 11); q.lineTo(-32, 11); q.closePath(); }), col: WHITE },
    ], S);
  }

  /** Falling star (the stargazer's): one star coming down from the upper left, a tail of light behind it (no ink: light, not a thing). */
  function iconStar(g, S) {
    const x = 11, y = 13, r = 25, ex = -38, ey = -40, w = 10;
    figure(g, [
      { raw: (q) => comet(q, x, y, ex, ey, w, 0.9) },
      { path: (q) => star5(q, x, y, r, r * 0.47, 0.2), col: SUN, light: (q) => { q.fillStyle = 'rgba(255,255,240,0.8)'; q.beginPath(); ell(q, x + 6, y - 8, 6.5, 4.5, -0.5); q.fill(); } },
    ], S);
  }

  /** Lantern (the lamplighter's, as on its pole), lit, its light pushing out round it: ( lantern ). */
  function iconLamp(g, S) {
    const cy = 2, R = 36, A = 0.62;
    const glass = (q) => { q.moveTo(-12, -6); q.lineTo(12, -6); q.lineTo(10.5, 22); q.lineTo(-10.5, 22); q.closePath(); };
    figure(g, [
      { raw: (q) => {
        const gl = q.createRadialGradient(0, cy, 8, 0, cy, 44); gl.addColorStop(0, 'rgba(255,226,140,0.6)'); gl.addColorStop(1, 'rgba(255,214,110,0)');
        q.fillStyle = gl; q.beginPath(); circle(q, 0, cy, 44); q.fill();
        inkLine(q, (p) => p.arc(0, cy, R, Math.PI - A, Math.PI + A), 5, '#ffe7a6', S);
        inkLine(q, (p) => p.arc(0, cy, R, -A, A), 5, '#ffe7a6', S);
      } },
      { path: (q) => ringPath(q, 0, -24, 5.5, 2.5), col: BRASS },
      { path: glass, col: GLASS,
        light: (q) => {
          const gl = q.createRadialGradient(0, 9, 1, 0, 9, 14); gl.addColorStop(0, 'rgba(255,255,240,1)'); gl.addColorStop(1, 'rgba(255,240,180,0)'); q.fillStyle = gl; q.fillRect(-12, -6, 24, 28);
          q.beginPath(); q.moveTo(0, 0); q.bezierCurveTo(4, 5, 6, 9, 5.5, 12); q.arc(0, 12, 5.5, 0, Math.PI, false); q.bezierCurveTo(-6, 9, -4, 5, 0, 0); q.closePath();
          q.fillStyle = EMBER[0]; q.fill(); q.beginPath(); ell(q, 0, 13, 2.4, 3.4, 0); q.fillStyle = '#fff6d0'; q.fill();
        } },
      { path: (q) => { q.moveTo(-14, -5); q.lineTo(0, -19); q.lineTo(14, -5); q.closePath(); }, col: BRASS },
      { path: (q) => q.rect(-13, 21, 26, 7), col: BRASS },
    ], S);
  }

  /** Fish stew: a bowl, a tail sticking out, steam. */
  function iconStew(g, S) {
    const body = (q) => { q.ellipse(0, -2, 40, 11, 0, Math.PI, 0, true); q.bezierCurveTo(40, 24, 22, 35, 0, 35); q.bezierCurveTo(-22, 35, -40, 24, -40, -2); q.closePath(); };
    figure(g, [
      { raw: (q) => {
        inkLine(q, (p) => { p.moveTo(-15, -14); p.bezierCurveTo(-22, -22, -8, -28, -15, -40); }, 4.4, '#faf6eb', S);
        inkLine(q, (p) => { p.moveTo(1, -16); p.bezierCurveTo(-5, -25, 8, -31, 1, -43); }, 4.4, '#faf6eb', S);
      } },
      { path: (q) => ell(q, 0, -2, 40, 11, 0), col: WHITE },
      { path: (q) => ell(q, 0, -1, 34, 8, 0), col: SOUP, heavy: false },
      { path: (q) => { q.moveTo(13, 1); q.quadraticCurveTo(15, -7, 18, -11); q.lineTo(10, -23); q.quadraticCurveTo(19, -19, 21.5, -15); q.quadraticCurveTo(25, -21, 32, -23); q.lineTo(25, -11); q.quadraticCurveTo(23, -5, 21, 2); q.closePath(); }, col: FISH, heavy: false,
        detail: (q) => { q.globalAlpha = 0.5; q.beginPath(); q.moveTo(17, -8); q.lineTo(13, -17); q.moveTo(21, -9); q.lineTo(27, -18); q.stroke(); q.globalAlpha = 1; } },
      { path: body, col: WHITE, detail: (q) => { q.save(); q.beginPath(); body(q); q.clip(); q.strokeStyle = '#4b6a8c'; q.lineWidth = 3.4; q.beginPath(); q.moveTo(-40, 16); q.quadraticCurveTo(0, 26, 40, 16); q.stroke(); q.restore(); } },
      { path: (q) => ell(q, 0, 35, 14, 4.2, 0), col: WHITE, heavy: false },
    ], S);
  }

  /** Tailwind: gusts curling at their ends. */
  function iconTailwind(g, S) {
    figure(g, [{ raw: (q) => {
      inkLine(q, (p) => { p.moveTo(-42, -15); p.lineTo(10, -15); p.arc(10, -25, 10, Math.PI / 2, -Math.PI * 0.85, true); }, 6.4, SKY[0], S);
      inkLine(q, (p) => { p.moveTo(-30, 3); p.lineTo(26, 3); p.arc(26, 13, 10, -Math.PI / 2, Math.PI * 0.85, false); }, 6.4, SKY[0], S);
      inkLine(q, (p) => { p.moveTo(-43, 22); p.lineTo(-2, 22); p.arc(-2, 30, 8, -Math.PI / 2, Math.PI * 0.7, false); }, 5.2, SKY[0], S);
    } }], S);
  }

  /** Courage: an arm flexing, a sailor's sleeve. */
  function iconCourage(g, S) {
    const skin = SKINS.tan, X = 6;
    figure(g, [
      { raw: (q) => {
        for (const [a, b] of [[[-26 + X, -16], [-31 + X, -25]], [[-15 + X, -19], [-15 + X, -29]], [[-4 + X, -16], [1 + X, -25]]]) inkLine(q, (p) => { p.moveTo(a[0], a[1]); p.lineTo(b[0], b[1]); }, 3.6, MARK[0], S);
      } },
      { path: (q) => tube(q, [{ x: -38 + X, y: 18 }, { x: 2 + X, y: 17 }], [11, 10]), col: skin },
      { path: (q) => ell(q, -14 + X, 6, 16, 12, -0.06), col: skin, heavy: false },
      { path: (q) => tube(q, [{ x: 2 + X, y: 17 }, { x: 11 + X, y: -12 }], [10.5, 9]), col: skin },
      { path: (q) => ell(q, 13 + X, -23, 13, 12, 0.2), col: skin, detail: (q) => { q.beginPath(); q.moveTo(3 + X, -27); q.quadraticCurveTo(9 + X, -25, 11 + X, -20); q.moveTo(4 + X, -19); q.quadraticCurveTo(9 + X, -17, 11 + X, -13); q.stroke(); } },
      { path: (q) => { q.moveTo(-46 + X, 2); q.lineTo(-30 + X, 4); q.lineTo(-29 + X, 32); q.lineTo(-46 + X, 33); q.closePath(); }, col: WHITE,
        detail: (q) => { q.save(); q.strokeStyle = '#2f4f86'; q.lineWidth = 3.2; q.beginPath(); q.moveTo(-46 + X, 12); q.lineTo(-29.6 + X, 13); q.moveTo(-46 + X, 23); q.lineTo(-29.4 + X, 23.5); q.stroke(); q.restore(); } },
    ], S);
  }

  /** Lodestone: a horseshoe magnet pulling two glimmers. */
  function iconLodestone(g, S) {
    const cy = 12, R = 31, r = 14, top = -16;
    const U = (q) => { q.moveTo(-R, top); q.lineTo(-R, cy); q.arc(0, cy, R, Math.PI, 0, true); q.lineTo(R, top); q.lineTo(r, top); q.lineTo(r, cy); q.arc(0, cy, r, 0, Math.PI, false); q.lineTo(-r, top); q.closePath(); };
    figure(g, [
      { raw: (q) => {
        inkLine(q, (p) => { p.moveTo(-10, -32); p.lineTo(-13, -43); }, 2.8, MARK[0], S);
        inkLine(q, (p) => { p.moveTo(11, -29); p.lineTo(16, -40); }, 2.8, MARK[0], S);
        glimmer(q, -9, -27, 5.2, S); glimmer(q, 10, -24, 5.2, S);
      } },
      { path: U, col: IRON },
      { path: (q) => q.rect(-R, top, R - r, 12), col: EMBER, heavy: false },
      { path: (q) => q.rect(r, top, R - r, 12), col: WHITE, heavy: false },
    ], S);
  }

  /** Power, and damage on a card: a hit bursting. */
  function iconPower(g, S) {
    figure(g, [
      { path: (q) => burstPath(q, 0, 0, 45, 24, 9, 0.12), col: EMBER },
      { path: (q) => burstPath(q, 0, 0, 22, 12, 7, 0.45), col: MARK },
    ], S);
  }

  /** Size (the swing, the star's burst, the light's ring): a ring, arrows pushing out both ways. */
  function iconArea(g, S) {
    const arrow = (q, d) => { q.moveTo(d * 43, 0); q.lineTo(d * 27, -14); q.lineTo(d * 27, -5.5); q.lineTo(d * 21, -5.5); q.lineTo(d * 21, 5.5); q.lineTo(d * 27, 5.5); q.lineTo(d * 27, 14); q.closePath(); };
    figure(g, [
      { path: (q) => ringPath(q, 0, 0, 18, 9.5), col: PAPER },
      { path: (q) => { arrow(q, 1); arrow(q, -1); }, col: SUN },
    ], S);
  }

  /** Time: a pocket watch. */
  function watchParts(x, y, R) {
    return [
      { path: (q) => q.rect(x - 4.5, y - R - 8, 9, 9), col: BRASS },
      { path: (q) => ringPath(q, x, y - R - 12, 5, 2.4), col: BRASS },
      { path: (q) => circle(q, x, y, R), col: BRASS },
      { path: (q) => circle(q, x, y, R - 7), col: PAPER, detail: (q) => {
        q.beginPath();
        for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a); q.moveTo(x + c * (R - 10), y + s * (R - 10)); q.lineTo(x + c * (R - 14), y + s * (R - 14)); }
        q.stroke();
        q.lineWidth *= 2.2; q.beginPath(); q.moveTo(x, y); q.lineTo(x, y - (R - 13)); q.moveTo(x, y); q.lineTo(x + Math.cos(-Math.PI / 6) * (R - 18), y + Math.sin(-Math.PI / 6) * (R - 18)); q.stroke();
        q.beginPath(); circle(q, x, y, 2.4); q.fill();
      } },
    ];
  }
  function iconTime(g, S) { figure(g, watchParts(0, 9, 32), S); }
  /** Attack speed: the watch, hurrying. */
  function iconSpeed(g, S) {
    figure(g, [{ raw: (q) => {
      inkLine(q, (p) => { p.moveTo(-44, -6); p.lineTo(-26, -6); }, 4.2, MARK[0], S);
      inkLine(q, (p) => { p.moveTo(-47, 8); p.lineTo(-23, 8); }, 4.2, MARK[0], S);
      inkLine(q, (p) => { p.moveTo(-43, 22); p.lineTo(-26, 22); }, 4.2, MARK[0], S);
    } }].concat(watchParts(10, 9, 30)), S);
  }

  /** Health: a heart with the arrow up. */
  function iconHp(g, S) {
    figure(g, [
      { path: (q) => heartPath(q, 0, 3, 40), col: HEART, light: (q) => { q.fillStyle = 'rgba(255,240,228,0.6)'; q.beginPath(); ell(q, 20, -19, 9, 6, -0.6); q.fill(); } },
      { path: (q) => upPath(q, 0, 2, 15), col: MARK },
    ], S);
  }

  /** Running speed: a sailor's boot, hurrying. */
  function iconMove(g, S) {
    const X = -4;
    const boot = (q) => { q.moveTo(-9 + X, -36); q.lineTo(14 + X, -36); q.lineTo(14 + X, 3); q.quadraticCurveTo(24 + X, 5, 35 + X, 9); q.quadraticCurveTo(45 + X, 13, 44 + X, 24); q.lineTo(-11 + X, 24); q.lineTo(-11 + X, 12); q.quadraticCurveTo(-13 + X, 0, -9 + X, -36); q.closePath(); };
    figure(g, [
      { raw: (q) => {
        inkLine(q, (p) => { p.moveTo(-46, -10); p.lineTo(-28, -10); }, 4.2, MARK[0], S);
        inkLine(q, (p) => { p.moveTo(-48, 4); p.lineTo(-24, 4); }, 4.2, MARK[0], S);
        inkLine(q, (p) => { p.moveTo(-45, 18); p.lineTo(-27, 18); }, 4.2, MARK[0], S);
      } },
      { path: boot, col: LEATHER, detail: (q) => { q.beginPath(); for (const y of [-14, -6, 2]) { q.moveTo(8 + X, y); q.lineTo(16 + X, y + 3); } q.stroke(); } },
      { path: (q) => q.rect(-11 + X, -42, 27, 9), col: PAPER },
      { path: (q) => { q.moveTo(-13 + X, 22); q.lineTo(45 + X, 22); q.quadraticCurveTo(47 + X, 30, 40 + X, 31); q.lineTo(-13 + X, 31); q.closePath(); }, col: DARKWOOD },
    ], S);
  }

  /** Through: an arrow passing clean through a monster (one of the sea's, in its printer's ink). */
  function iconPierce(g, S) {
    const W = (fn) => local({ x: 0, y: 1 }, -0.42, fn);
    figure(g, [
      { path: W((q) => q.rect(-34, -3.5, 64, 7)), col: [WOOD[2], WOOD[0], '#ecd1a6'] },
      { raw: (q) => {
        q.beginPath(); ell(q, -1, 3, 21, 18, 0); q.lineWidth = S.lw * 2; q.strokeStyle = INK; q.stroke(); q.fillStyle = PRINT; q.fill();
        q.lineWidth = S.cut; q.strokeStyle = rgba(CUT, 0.7); q.beginPath(); q.arc(-1, 3, 15, Math.PI * 0.15, Math.PI * 0.6); q.stroke();
        for (const ex of [-9, 6]) { q.beginPath(); ell(q, ex, -3, 5.5, 6.5, 0); q.fillStyle = CUT; q.fill(); q.beginPath(); circle(q, ex + 1.6, -2, 2.8); q.fillStyle = PRINT; q.fill(); }
      } },
      { path: W((q) => { q.moveTo(43, 0); q.lineTo(25, -12); q.lineTo(29, 0); q.lineTo(25, 12); q.closePath(); }), col: STEEL },
      { path: W((q) => { q.moveTo(-24, 0); q.lineTo(-31, -9); q.lineTo(-39, -9); q.lineTo(-32, 0); q.lineTo(-39, 9); q.lineTo(-31, 9); q.closePath(); }), col: WHITE },
    ], S);
  }

  // The jobs' signs, for the page (end line, the save, My Stats): what each one carries, not its face,
  // because a character's own look is chosen and the job's face would be someone else's.

  /** A soft light under a sign, drawn before the ink so the outlines stay dark. */
  function underGlow(g, x, y, r, a) {
    const gl = g.createRadialGradient(x, y, r * 0.1, x, y, r);
    gl.addColorStop(0, 'rgba(255,232,160,' + a + ')'); gl.addColorStop(1, 'rgba(255,220,130,0)');
    g.fillStyle = gl; g.beginPath(); circle(g, x, y, r); g.fill();
  }

  /** The Swordsman's sign: the round shield with the compass on it, north up, as it carries it. */
  function iconSwordsman(g, S) {
    const N = JOBS.swordsman.neck, x = 0.6, y = -0.6;
    figure(g, [
      { path: (q) => ell(q, 0, 0, 37, 40, 0), col: BRASS },
      { path: (q) => ell(q, x, y, 28, 31, 0), col: PAPER, detail: (q) => {
        q.beginPath(); star4(q, x, y, 25, 6.6); q.stroke();
        q.beginPath(); q.moveTo(x, y - 26.5); q.lineTo(x + 7.4, y - 7.2); q.lineTo(x, y); q.lineTo(x - 7.4, y - 7.2); q.closePath(); q.fillStyle = N[0]; q.fill(); q.stroke();
        q.beginPath(); q.moveTo(x, y + 26.5); q.lineTo(x + 7.4, y + 7.2); q.lineTo(x, y); q.lineTo(x - 7.4, y + 7.2); q.closePath(); q.fillStyle = INK; q.fill();
        q.beginPath(); circle(q, x, y, 4.2); q.fillStyle = BRASS[0]; q.fill(); q.stroke();
      } },
    ], S);
  }

  /** Lookout's sign: the longbow at rest with an arrow laid on it, string straight (the attack shows it drawn). */
  function iconLookout(g, S) {
    const W = (fn) => local({ x: -4, y: 2 }, -0.3, fn);
    figure(g, [
      { raw: W((q) => inkLine(q, (p) => { p.moveTo(-15, -38); p.lineTo(-15, 38); }, 3.6, '#f3ead6', S)) },
      { path: W((q) => { q.moveTo(-17, -44); q.bezierCurveTo(6, -41, 23, -21, 23, 0); q.bezierCurveTo(23, 21, 6, 41, -17, 44); q.lineTo(-13, 37); q.bezierCurveTo(1, 33, 10, 17, 10, 0); q.bezierCurveTo(10, -17, 1, -33, -13, -37); q.closePath(); }), col: WOOD },
      { path: W((q) => q.rect(-18, -3.5, 50, 7)), col: [WOOD[2], WOOD[0], '#ecd1a6'] },
      { path: W((q) => { q.moveTo(50, 0); q.lineTo(30, -12); q.lineTo(34, 0); q.lineTo(30, 12); q.closePath(); }), col: STEEL },
      { path: W((q) => { q.moveTo(-4, 0); q.lineTo(-13, -10); q.lineTo(-22, -10); q.lineTo(-15, 0); q.lineTo(-22, 10); q.lineTo(-13, 10); q.closePath(); }), col: WHITE },
    ], S);
  }

  /** Stargazer's sign: the head of its staff, the brass astrolabe with a star lit in it, the star's points out past the ring. */
  function iconStargazer(g, S) {
    const o = { x: -5, y: 9 }, a = 0.38, W = (fn) => local(o, a, fn), A = on(o, 0, -27, a);
    underGlow(g, A.x, A.y, 44, 0.9);
    figure(g, [
      { path: W((q) => q.rect(-4.2, -8, 8.4, 46)), col: WOOD },
      { path: W((q) => ringPath(q, 0, -27, 19.5, 13)), col: BRASS },
      { path: (q) => star4(q, A.x, A.y, 31, 7.4), col: MARK,
        light: (q) => { q.fillStyle = 'rgba(255,214,110,0.55)'; q.beginPath(); circle(q, A.x, A.y, 7); q.fill(); } },
    ], S);
  }

  /** Lamplighter's sign: the lantern hanging from the brass crook on top of its long pole, lit (the attack shows its light). */
  function iconLamplighter(g, S) {
    const L = { x: 8, y: 6 }, hx = L.x, hy = -31;
    underGlow(g, L.x, L.y + 2, 36, 0.8);
    figure(g, [
      { path: local({ x: -24, y: 8 }, 0.32, (q) => q.rect(-4, -36, 8, 80)), col: DARKWOOD },
      { path: (q) => { q.moveTo(-19.5, -24); q.quadraticCurveTo(-14, -45, hx, -43); q.quadraticCurveTo(hx + 12, -42, hx + 10, hy + 1); q.lineTo(hx + 3, hy + 1); q.quadraticCurveTo(hx + 4, -36, hx, -36); q.quadraticCurveTo(-9, -38, -12, -22); q.closePath(); }, col: BRASS },
      { path: (q) => ringPath(q, L.x, L.y - 25, 5, 2.4), col: BRASS },
      { path: (q) => { q.moveTo(L.x - 15, L.y - 12); q.lineTo(L.x, L.y - 24); q.lineTo(L.x + 15, L.y - 12); q.closePath(); }, col: BRASS },
      { path: (q) => { q.moveTo(L.x - 13, L.y - 12); q.lineTo(L.x + 13, L.y - 12); q.lineTo(L.x + 11, L.y + 22); q.lineTo(L.x - 11, L.y + 22); q.closePath(); }, col: GLASS,
        light: (q) => {
          const gl = q.createRadialGradient(L.x, L.y + 6, 1, L.x, L.y + 6, 16); gl.addColorStop(0, 'rgba(255,255,240,1)'); gl.addColorStop(1, 'rgba(255,240,180,0)'); q.fillStyle = gl; q.fillRect(L.x - 13, L.y - 12, 26, 34);
          q.beginPath(); q.moveTo(L.x, L.y - 5); q.bezierCurveTo(L.x + 4.6, L.y + 1, L.x + 6.6, L.y + 5.5, L.x + 6, L.y + 9); q.arc(L.x, L.y + 9, 6, 0, Math.PI, false); q.bezierCurveTo(L.x - 6.6, L.y + 5.5, L.x - 4.6, L.y + 1, L.x, L.y - 5); q.closePath();
          q.fillStyle = EMBER[0]; q.fill(); q.beginPath(); ell(q, L.x, L.y + 10, 2.6, 3.8, 0); q.fillStyle = '#fff6d0'; q.fill();
        } },
      { path: (q) => q.rect(L.x - 14, L.y + 21, 28, 7.5), col: BRASS },
    ], S);
  }

  /** Dancer's sign: the folding fan open, a band of persimmon along its top, a gold tassel from the rivet. */
  function iconDancer(g, S) {
    const c = { x: 0, y: 17 }, r0 = 11, r1 = 50, a0 = -152 * D, a1 = -28 * D, n = 10;
    const sector = (ra, rb, b0, b1) => (q) => { q.moveTo(c.x + Math.cos(b0) * ra, c.y + Math.sin(b0) * ra); q.arc(c.x, c.y, rb, b0, b1); q.arc(c.x, c.y, ra, b1, b0, true); q.closePath(); };
    const ray = (a, ra, rb) => (q) => { q.moveTo(c.x + Math.cos(a) * ra, c.y + Math.sin(a) * ra); q.lineTo(c.x + Math.cos(a) * rb, c.y + Math.sin(a) * rb); };
    figure(g, [
      { path: (q) => { q.moveTo(c.x - 2, c.y + 3); q.quadraticCurveTo(c.x - 7, c.y + 14, c.x - 3, c.y + 27); q.lineTo(c.x + 4, c.y + 27); q.quadraticCurveTo(c.x + 2, c.y + 14, c.x + 3, c.y + 3); q.closePath(); }, col: BRASS },
      { path: sector(r0, r1, a0, a1), col: PAPER, detail: (q) => { q.beginPath(); for (let i = 1; i < n; i++) ray(a0 + (a1 - a0) * i / n, r0, r1 * 0.7)(q); q.stroke(); } },
      { path: sector(r1 * 0.7, r1, a0, a1), col: DANCE, detail: (q) => { q.beginPath(); for (let i = 1; i < n; i++) ray(a0 + (a1 - a0) * i / n, r1 * 0.7, r1)(q); q.stroke(); } },
      { path: (q) => { for (const a of [a0, a1]) { const e = { x: c.x + Math.cos(a) * (r1 + 2), y: c.y + Math.sin(a) * (r1 + 2) }, nx = -Math.sin(a) * 2.6, ny = Math.cos(a) * 2.6; q.moveTo(c.x + nx, c.y + ny); q.lineTo(e.x + nx, e.y + ny); q.lineTo(e.x - nx, e.y - ny); q.lineTo(c.x - nx, c.y - ny); q.closePath(); } }, col: DARKWOOD },
      { path: (q) => circle(q, c.x, c.y, 5), col: BRASS },
    ], S);
  }

  /**
   * A sack (items.md 4b): what Backeye and Floodmoan leave, cloth gathered and tied
   * at the neck, the cord's end hanging. One picture for every rarity: its frame, its stars and its
   * glow say how rare it is.
   */
  const SACKCLOTH = ['#cfae7c', '#977649', '#ecd6a8'];
  function iconSack(g, S) {
    const body = (q) => {
      q.moveTo(-12, -13);
      q.bezierCurveTo(-33, -6, -46, 15, -41, 31);
      q.quadraticCurveTo(-37, 44, -21, 44);
      q.lineTo(21, 44);
      q.quadraticCurveTo(37, 44, 41, 31);
      q.bezierCurveTo(46, 15, 33, -6, 12, -13);
      q.closePath();
    };
    const top = (q) => {
      q.moveTo(-10, -15);
      q.lineTo(-22, -37);
      q.quadraticCurveTo(-14, -34, -9, -43);
      q.quadraticCurveTo(-3, -35, 2, -45);
      q.quadraticCurveTo(7, -36, 13, -42);
      q.quadraticCurveTo(16, -34, 23, -36);
      q.lineTo(10, -15);
      q.closePath();
    };
    const tie = (q) => {
      q.moveTo(-15, -21);
      q.quadraticCurveTo(0, -15, 15, -21);
      q.lineTo(16, -13);
      q.quadraticCurveTo(0, -7, -16, -13);
      q.closePath();
    };
    const end = (q) => {
      q.moveTo(12, -12);
      q.bezierCurveTo(19, -5, 15, 5, 21, 12);
      q.lineTo(25, 10);
      q.bezierCurveTo(20, 3, 24, -7, 16, -15);
      q.closePath();
    };
    const folds = (q, lines) => { q.globalAlpha = 0.45; q.beginPath(); lines(q); q.stroke(); q.globalAlpha = 1; };
    figure(g, [
      { path: top, col: SACKCLOTH, detail: (q) => folds(q, (p) => { p.moveTo(-6, -18); p.lineTo(-12, -36); p.moveTo(4, -18); p.lineTo(3, -40); }) },
      { path: body, col: SACKCLOTH,
        light: (q) => { q.fillStyle = 'rgba(255,244,214,0.4)'; q.beginPath(); ell(q, -20, 10, 8, 16, 0.35); q.fill(); },
        detail: (q) => folds(q, (p) => { p.moveTo(-4, -6); p.quadraticCurveTo(-10, 14, -6, 34); p.moveTo(14, -4); p.quadraticCurveTo(22, 12, 18, 30); }) },
      { path: end, col: LEATHER },
      { path: tie, col: LEATHER },
    ], S);
  }

  // ---------------------------------------------------------------- a piece alone (items.md 4a2)

  // The bag shows each piece by itself, so a hat reads as a hat: made from the same parts the
  // figures wear (hatParts, the top, weaponParts) with no one in them. piece.<look> is a piece in
  // its colours; part.head, part.body and part.hand are the slots' grey outlines, for an empty
  // slot and the start of each row of the bag: a hat, a shirt and a sword, the shapes that say
  // hat, clothes and weapon even small (a bow or a staff in outline is only a thin line).
  const WEAPON_KEY = { blade: 'swordsman', bow: 'lookout', staff: 'stargazer', pole: 'lamplighter' };
  // [middle along the weapon from the hand, how much to grow it]: the sword is short, the staff long
  const WEAPON_FIT = { swordsman: [-12.3, 2.15], lookout: [-1.2, 1.7], stargazer: [-24, 1.22], lamplighter: [-19, 1.4] };
  const HAT_FIT = { goldjade: [0, -11, 1.85], redgold: [0, -17.3, 1.85], snailshell: [0, -13.6, 1.85] };
  const PART_GREY = ['#6b7391', '#434a61'];
  /** Lines as thick on the page when the parts are grown k times. */
  function grownStyle(S, k) {
    return Object.assign({}, S, { u: S.u * k, lw: S.lw / k, il: S.il / k, sh: S.sh / k, cut: S.cut / k, off: S.off / k });
  }
  /** A weapon leaning right as its job holds it, with no hand or sleeve: [parts, middle x, y, grow]. */
  function weaponAlone(job, G) {
    const P = { wa: 38, glow: 0, pull: 0 }, z = { x: 0, y: 0 }, list = [];
    weaponParts(list, job, JOBS[job], P, { fh: z, Sf: z, Ef: z, nh: z }, SKINS.tan, false, G);
    list.shift(); // the sleeve before it
    list.pop();   // the hand after it
    const f = WEAPON_FIT[job], c = on(z, 0, f[0], P.wa * D);
    return [list, c.x, c.y, f[1]];
  }
  /** The clothes as a top with short sleeves, the vest panels over it, the cape (when it has one) behind. */
  function clothesAlone(G) {
    const J = Object.assign({}, JOBS.swordsman, G ? { top: G.top, vest: G.vest || JOBS.swordsman.vest } : {});
    const T = (fn) => fn, list = [];
    if (G && G.cape) list.push({ path: (q) => {
      q.moveTo(-9.6, -18.4); q.quadraticCurveTo(-16.6, -4, -16, 13.6);
      for (const p of [[-12.6, 10.4], [-9.6, 15.6], [-6.4, 10.8], [-3.2, 16.2], [0.2, 11], [3.6, 15.8], [6.8, 10.6], [10.2, 15.4], [13.4, 10.6]]) q.lineTo(p[0], p[1]);
      q.lineTo(16, 13.6); q.quadraticCurveTo(16.6, -4, 8.6, -18.4); q.closePath();
    }, col: G.cape });
    list.push(sleevePart({ x: -8.2, y: -15.4 }, { x: -14, y: -8.4 }, { x: -15.8, y: -6 }, J.top, false));
    list.push(sleevePart({ x: 7.4, y: -15.4 }, { x: 13.2, y: -8.4 }, { x: 15, y: -6 }, J.top, false));
    const top = list.length;
    torsoParts(list, 'swordsman', J, null, { H: { x: 0, y: 0 }, L: 0 });
    list.length = top + (G ? 3 : 1); // the top and its vest panels; not the swordsman's own belt and scarf
    if (G && G.stripe) list.splice(top + 1, 0, stripesPart(T, 4.6, 0.6, G.stripe));
    return [list, 0, -2, 2.2];
  }
  function pieceAlone(look) {
    const G = GEAR[look];
    if (G.hat) { const f = HAT_FIT[G.hat], list = []; hatParts(list, (fn) => fn, G.hat); return [list, f[0], f[1], f[2]]; }
    for (const k of Object.keys(WEAPON_KEY)) if (G[k]) return weaponAlone(WEAPON_KEY[k], G);
    return clothesAlone(G);
  }
  function drawAlone(g, S, it, grey) {
    const k = it[3];
    g.save(); g.scale(k, k); g.translate(-it[1], -it[2]);
    if (grey) {
      // one flat shape with its outline: the slot waits for a piece
      const parts = it[0].filter((p) => p.path && (p.col || p.fill));
      g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = (S.lw * 1.6) / k; g.strokeStyle = PART_GREY[1];
      for (const p of parts) { g.beginPath(); p.path(g); g.stroke(); }
      g.fillStyle = PART_GREY[0];
      for (const p of parts) { g.beginPath(); p.path(g); g.fill(); }
    } else {
      figure(g, it[0], grownStyle(S, k));
    }
    g.restore();
  }
  const PIECE_ICONS = {};
  for (const look of Object.keys(GEAR)) PIECE_ICONS['piece.' + look] = (g, S) => drawAlone(g, S, pieceAlone(look), false);
  // a hat with a tall crown and a wide brim
  const HAT_OUTLINE = [{ path: (q) => ell(q, 0, 10, 40, 10, 0), col: PART_GREY },
    { path: (q) => { q.moveTo(-21, 10); q.bezierCurveTo(-23, -14, -16, -27, 0, -27); q.bezierCurveTo(16, -27, 23, -14, 21, 10); q.closePath(); }, col: PART_GREY }];
  PIECE_ICONS['part.head'] = (g, S) => drawAlone(g, S, [HAT_OUTLINE, 0, -6, 1.05], true);
  PIECE_ICONS['part.body'] = (g, S) => drawAlone(g, S, clothesAlone(null), true);
  PIECE_ICONS['part.hand'] = (g, S) => drawAlone(g, S, weaponAlone('swordsman', {}), true);
  PIECE_ICONS['part.bow'] = (g, S) => drawAlone(g, S, weaponAlone('lookout', {}), true); // the Archer's empty hand
  const FLAT = new Set(Object.keys(PIECE_ICONS).filter((k) => k.startsWith('part.'))); // no paper rim: an outline, not a sticker

  // <palette-checked>
  // ---------------------------------------------------------------- the page's small pictures in the pen (art-bible 0.9)
  // What stood as emoji in the words of the page, drawn: hud.* codes (box -50..50). Plain shapes
  // (▶ ✕ ▲ ● ✓ and arrows) stay text. Every one reads at 20 to 28 px by its shape alone.

  const sq = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  function rr(x, y, w, h, r) {
    const p = [], c = [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]];
    for (const [cx, cy, a0] of c) for (let i = 0; i <= 4; i++) { const a = a0 + (i / 4) * (Math.PI / 2); p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return p;
  }
  function heartPts(x, y, s) {
    const p = [];
    for (let i = 0; i < 40; i++) { const t = (i / 40) * TAU; p.push([x + (16 * Math.pow(Math.sin(t), 3) * s) / 36, y - ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * s) / 36 - s * 0.04]); }
    return p;
  }
  const W1 = () => PALETTE.px.ui, W2 = () => PALETTE.px.detail * 1.3;
  /** A small open book (where ink drops fly to; also 抄書 later). */
  function bookPts(g, cx, cy, s, sd) {
    const L = [[cx, cy - s * 0.3], [cx - s * 0.5, cy - s * 0.42], [cx - s * 0.92, cy - s * 0.3], [cx - s * 0.92, cy + s * 0.44], [cx - s * 0.5, cy + s * 0.32], [cx, cy + s * 0.44]];
    const R = L.map(([x, y]) => [2 * cx - x, y]);
    shp(g, [[cx - s * 0.98, cy - s * 0.22], [cx + s * 0.98, cy - s * 0.22], [cx + s * 0.98, cy + s * 0.54], [cx, cy + s * 0.62], [cx - s * 0.98, cy + s * 0.54]], 'blue', { flat: true, line: W1(), sd });
    shp(g, L, 'cream', { flat: true, line: W2(), sd: sd + 1 });
    shp(g, R.slice().reverse(), 'cream', { flat: true, line: W2(), sd: sd + 2 });
    for (const k of [0.25, 0.5]) for (const sx of [-1, 1]) penLine(g, [[cx + sx * s * 0.2, cy - s * 0.14 + k * s * 0.6], [cx + sx * s * 0.75, cy - s * 0.2 + k * s * 0.6]], PALETTE.px.detail, sd + 3 + k * 10 + sx, null, 0);
  }
  const HUD = {
    /** ♥ health: a persimmon heart, a glint at its top left. */
    heart: (g) => { shp(g, heartPts(0, 2, 86), 'per', { flat: true, line: W1(), sd: 300 }); penLine(g, [[-26, -16], [-16, -26]], PALETTE.px.detail * 1.8, 301, IK.cream, 0); },
    /** ⏱ time: a sun with eight short rays. */
    sun: (g) => {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; penLine(g, [[Math.cos(a) * 30, Math.sin(a) * 30], [Math.cos(a) * 44, Math.sin(a) * 44]], W1(), 310 + i, null, 0); }
      shp(g, oval(0, 0, 22, 22, 24), 'ochre', { flat: true, line: W1(), sd: 319 });
    },
    /** 💀 beaten: a paw print. */
    paw: (g) => {
      shp(g, lump(0, 12, 22, 18, 320, 0.1, 16), 'hair', { flat: true, line: W2(), sd: 321 });
      for (const [dx, dy] of [[-28, -10], [-11, -28], [11, -28], [28, -10]]) shp(g, oval(dx, dy, 8, 10, 12), 'hair', { flat: true, line: W2(), sd: 322 + dx });
    },
    /** ⏸ pause: a round button with two bars. */
    pause: (g) => {
      shp(g, oval(0, 0, 42, 42, 32), 'cream', { flat: true, line: W1(), sd: 330 });
      for (const dx of [-11, 11]) shp(g, sq(dx - 5.5, -18, 11, 36), 'key', { flat: true, line: 0 });
    },
    /** 🎒 what you picked up: a cloth bundle tied at the top, two corners sticking up. */
    bundle: (g) => {
      shp(g, lump(0, 10, 36, 28, 340, 0.08, 22), 'blue', { flat: true, line: W1(), sd: 341 });
      shp(g, [[-6, -16], [-26, -38], [-10, -30], [2, -20]], 'blue', { flat: true, line: W2(), sd: 342 });
      shp(g, [[4, -16], [28, -36], [14, -28], [-2, -20]], 'blue', { flat: true, line: W2(), sd: 343 });
      shp(g, oval(0, -17, 7, 6, 10), 'ochre', { flat: true, line: W2(), sd: 344 });
      for (const [a, b] of [[-18, 12], [12, 20], [2, 2]]) MK.feather(g, a, b, -Math.PI / 2, 5, 345 + a);
    },
    /** ✦ experience: a diamond seed, a glint at its top left. */
    seed: (g) => {
      shp(g, [[0, -44], [30, -2], [0, 40], [-30, -2]], 'ochre', { flat: true, line: W1(), sd: 350 });
      penLine(g, [[-14, -18], [-6, -30]], PALETTE.px.detail * 1.8, 351, IK.cream, 0);
    },
    /** ⚙️ settings: a gear. */
    gear: (g) => {
      const p = [];
      for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, tooth = Math.cos(a * 8) > 0.2 ? 42 : 32; p.push([Math.cos(a) * tooth, Math.sin(a) * tooth]); }
      shp(g, p, 'gray', { flat: true, line: W1(), sd: 360 });
      shp(g, oval(0, 0, 12, 12, 16), 'cream', { flat: true, line: W2(), sd: 361 });
    },
    /** 🗺️ map: a torn corner of the map: the sea, a mountain, the way. */
    map: (g) => {
      const edge = [[-40, -34], [36, -40], [42, -8], [34, 4], [40, 20], [30, 38], [-38, 40], [-42, 10], [-36, -4]];
      shp(g, edge, 'paper', { flat: true, line: W1(), sd: 370 });
      shp(g, [[-38, -32], [-6, -35], [-14, -12], [-38, 0]], 'blue', { flat: true, line: W2(), sd: 371 });
      shp(g, [[2, 14], [18, -20], [34, 14]], 'green', { flat: true, line: W2(), sd: 372 });
      for (const [a, b] of [[-30, 32], [-16, 22], [-2, 26], [12, 30]]) penLine(g, [[a, b], [a + 7, b - 2]], PALETTE.px.detail * 1.3, 373 + a, null, 0);
    },
    /** 🏠 back to town: the station's thatched roof over a doorway. */
    home: (g) => {
      shp(g, sq(-26, -2, 52, 38), 'cream', { flat: true, line: W1(), sd: 380 });
      shp(g, sq(-8, 10, 16, 26), 'key', { flat: true, line: 0 });
      shp(g, [[-44, 4], [44, 4], [24, -36], [-24, -36]], 'ochre', { flat: true, line: W1(), sd: 381 });
      for (const x of [-22, -6, 10, 26]) MK.fur(g, x, -14, Math.PI / 2, 9, 2, 382 + x);
    },
    /** 🔊 sound: a small gong on its stand. */
    gong: (g) => {
      penLine(g, [[-34, 42], [-34, -36], [34, -36], [34, 42]], W1(), 390, IK.hair, 0);
      shp(g, oval(0, 4, 26, 26, 28), 'ochre', { flat: true, line: W1(), sd: 391 });
      shp(g, oval(0, 4, 9, 9, 14), mixInk('key', 'ochre', 0.2), { flat: true, line: W2(), sd: 392 });
      for (const y of [-36, -22]) penLine(g, [[-6 + (y + 36) * 0.2, y], [0, y + 8]], PALETTE.px.detail, 393 + y, null, 0);
    },
    /** 🔇 sound off: the gong with a stroke across it. */
    mute: (g) => { HUD.gong(g); penLine(g, [[-40, 40], [40, -40]], PALETTE.px.ui * 1.6, 395, IK.cream, 0); penLine(g, [[-40, 40], [40, -40]], PALETTE.px.ui, 396, null, 0); },
    /** 🌐 language: a small card with 文 and A. */
    lang: (g) => {
      shp(g, rr(-42, -30, 84, 60, 8), 'cream', { flat: true, line: W1(), sd: 400 });
      penLine(g, [[0, -22], [0, 22]], PALETTE.px.detail, 401, null, 0);
      // 文: a dot, a bar, two crossing strokes
      penLine(g, [[-22, -20], [-20, -14]], W2(), 402, null, 0); penLine(g, [[-34, -10], [-8, -10]], W2(), 403, null, 0);
      penLine(g, [[-28, -6], [-12, 20]], W2(), 404, null, 0); penLine(g, [[-14, -6], [-32, 20]], W2(), 405, null, 0);
      // A
      penLine(g, [[8, 20], [21, -18], [34, 20]], W2(), 406, null, 0); penLine(g, [[13, 8], [29, 8]], W2(), 407, null, 0);
    },
    /** 💾 save: a rolled bamboo scroll. */
    save: (g) => {
      for (let i = 0; i < 5; i++) shp(g, rr(-34 + i * 14, -32, 12, 64, 4), 'ochre', { flat: true, line: W2(), sd: 410 + i });
      for (const y of [-18, 18]) penLine(g, [[-38, y], [38, y]], PALETTE.px.detail * 1.6, 416 + y, IK.hair, 0);
    },
    /** ⬇ export: the scroll with an arrow going down. */
    export: (g) => { g.save(); g.translate(-10, 0); g.scale(0.75, 0.75); HUD.save(g); g.restore(); arrowPen(g, 30, -30, 30, 30, 420); },
    /** ⬆ import: the scroll with an arrow coming up. */
    import: (g) => { g.save(); g.translate(-10, 0); g.scale(0.75, 0.75); HUD.save(g); g.restore(); arrowPen(g, 30, 30, 30, -30, 421); },
    /** 📋 copy: two sheets of paper, one over the other. */
    copy: (g) => {
      shp(g, rr(-30, -40, 50, 62, 4), 'paper', { flat: true, line: W1(), sd: 430 });
      shp(g, rr(-16, -22, 50, 62, 4), 'cream', { flat: true, line: W1(), sd: 431 });
      for (const y of [-6, 6, 18]) penLine(g, [[-6, y], [24, y]], PALETTE.px.detail, 432 + y, null, 0);
    },
    /** 🔒 locked: a brass lock, shut. */
    lock: (g) => lockPen(g, false),
    /** 🔓 open: the brass lock, open. */
    unlock: (g) => lockPen(g, true),
    /** 🗑 delete: a sheet of paper crossed out. */
    delete: (g) => {
      shp(g, rr(-28, -40, 56, 80, 4), 'cream', { flat: true, line: W1(), sd: 440 });
      for (const y of [-24, -12]) penLine(g, [[-18, y], [18, y]], PALETTE.px.detail, 441 + y, null, 0);
      penLine(g, [[-20, -4], [20, 32]], PALETTE.px.ui * 1.2, 443, null, 0); penLine(g, [[20, -4], [-20, 32]], PALETTE.px.ui * 1.2, 444, null, 0);
    },
    /** 📊 my record: counting rods, three standing and two lying. */
    rods: (g) => {
      for (const x of [-30, -18, -6]) shp(g, rr(x - 3.5, -38, 7, 76, 3), 'brown', { flat: true, line: W2(), sd: 450 + x });
      for (const y of [-10, 10]) shp(g, rr(6, y - 3.5, 36, 7, 3), 'brown', { flat: true, line: W2(), sd: 455 + y });
    },
    /** 🎲 draw again: a die. */
    die: (g) => {
      shp(g, [[-30, -20], [4, -34], [36, -20], [2, -6]], 'cream', { flat: true, line: W2(), sd: 460 });
      shp(g, [[-30, -20], [2, -6], [2, 36], [-30, 22]], 'cream', { flat: true, line: W2(), sd: 461 });
      shp(g, [[2, -6], [36, -20], [36, 22], [2, 36]], mixInk('key', 'cream', 0.14), { flat: true, line: W2(), sd: 462 });
      inkDot(g, 3, -20, 4); for (const [x, y] of [[-20, -2], [-8, 16]]) inkDot(g, x, y, 3.6); for (const [x, y] of [[12, 2], [26, 10], [12, 20]]) inkDot(g, x, y, 3.4);
    },
    /** 🚫 leave it out: a card crossed out. */
    nope: (g) => {
      shp(g, rr(-26, -38, 52, 76, 6), 'cream', { flat: true, line: W1(), sd: 470 });
      penLine(g, [[-34, -30], [34, 30]], PALETTE.px.ui * 1.3, 471, null, 0); penLine(g, [[34, -30], [-34, 30]], PALETTE.px.ui * 1.3, 472, null, 0);
    },
    /** 📌 keep it first: a bamboo pin stuck in a card. */
    pin: (g) => {
      shp(g, rr(-30, -26, 52, 66, 6), 'cream', { flat: true, line: W1(), sd: 480 });
      penLine(g, [[-6, 12], [30, -36]], PALETTE.px.ui * 2.2, 481, IK.brown, 0);
      penLine(g, [[-6, 12], [30, -36]], PALETTE.px.detail, 482, null, 0);
      shp(g, oval(30, -36, 7, 7, 12), 'ochre', { flat: true, line: W2(), sd: 483 });
    },
    /** 👆 tap here: a finger pointing up. */
    tap: (g) => {
      const f = [[-8, 40], [-8, -30], [-4, -40], [4, -40], [8, -30], [8, -2], [26, 0], [30, 8], [26, 40]];
      shp(g, S2(f), 'skin', { flat: true, line: W1(), sd: 490 });
      for (const x of [8, 18]) penLine(g, [[x, 2], [x, 12]], PALETTE.px.detail, 491 + x, null, 0);
    },
    /** The small book at the top of the run that ink drops fly into. */
    book: (g) => bookPts(g, 0, -4, 46, 500),
    /** ⌨ the keys: a keyboard, three rows of keys and the long one. */
    keys: (g) => {
      shp(g, rr(-46, -26, 92, 54, 7), 'cream', { flat: true, line: W1(), sd: 520 });
      for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) shp(g, rr(-38 + i * 13 + r * 4, -18 + r * 15, 9, 9, 2), 'gray', { flat: true, line: PALETTE.px.detail, sd: 521 + r * 6 + i });
      shp(g, rr(-22, 14, 44, 8, 3), 'gray', { flat: true, line: PALETTE.px.detail, sd: 533 });
    },
    /** 🛡 a charm's small shield (plan.md 2.9): flat at the top, a point at the bottom, a band down it. */
    shield: (g) => {
      const p = [[-34, -40], [34, -40], [34, -4]];
      for (let i = 1; i < 12; i++) { const k = i / 12; p.push([34 * (1 - k) * (1 - 0.35 * k), -4 + 46 * Math.sin((k * Math.PI) / 2)]); }
      p.push([0, 44]);
      for (let i = 11; i > 0; i--) { const k = i / 12; p.push([-34 * (1 - k) * (1 - 0.35 * k), -4 + 46 * Math.sin((k * Math.PI) / 2)]); }
      p.push([-34, -4]);
      shp(g, p, 'blue', { flat: true, line: W1(), sd: 560 });
      shp(g, [[-8, -40], [8, -40], [8, 30], [0, 40], [-8, 30]], 'cream', { flat: true, line: W2(), sd: 561 });
    },
    /** 🌀 旋風斬, the Swordsman's own skill: one sweep turning in on itself, in ink over a blue wash. */
    whirl: (g) => {
      const p = [];
      for (let i = 0; i <= 40; i++) { const k = i / 40, a = -Math.PI / 2 + k * TAU * 1.6, r = 8 + 34 * k; p.push([Math.cos(a) * r, Math.sin(a) * r]); }
      penLine(g, p, PALETTE.px.ui * 3, 540, IK.blue, 0);
      penLine(g, p, PALETTE.px.ui * 1.2, 541, null, 0);
      shp(g, oval(0, 0, 7, 7, 12), 'cream', { flat: true, line: W2(), sd: 542 });
    },
  };
  function arrowPen(g, x0, y0, x1, y1, sd) {
    const a = Math.atan2(y1 - y0, x1 - x0), c = Math.cos(a), s = Math.sin(a);
    penLine(g, [[x0, y0], [x1 - c * 6, y1 - s * 6]], PALETTE.px.ui * 1.3, sd, null, 0);
    shp(g, [[x1 + c * 6, y1 + s * 6], [x1 - c * 10 - s * 11, y1 - s * 10 + c * 11], [x1 - c * 10 + s * 11, y1 - s * 10 - c * 11]], 'key', { flat: true, line: 0 });
  }
  function lockPen(g, open) {
    const shack = oval(0, -12, 18, 22, 20, Math.PI, TAU).concat([[18, -12]]);
    g.save(); if (open) g.translate(14, -10);
    penLine(g, shack.concat([[18, 4]]).map(([x, y]) => [x, y]), PALETTE.px.ui * 2.4, 510, IK.hair, 0);
    g.restore();
    if (!open) penLine(g, [[-18, 4], [-18, -12]], PALETTE.px.ui * 2.4, 511, IK.hair, 0);
    shp(g, rr(-30, -2, 60, 44, 6), 'ochre', { flat: true, line: W1(), sd: 512 });
    inkDot(g, 0, 14, 5); shp(g, [[-3, 16], [3, 16], [4, 30], [-4, 30]], 'key', { flat: true, line: 0 });
  }
  // </palette-checked>

  const ICON = {
    slash: iconSlash, arrow: iconArrow, star: iconStar, lamp: iconLamp,
    stew: iconStew, tailwind: iconTailwind, courage: iconCourage, lodestone: iconLodestone,
    heal: iconZhuyu, heal30: iconZhuyu, vacuum: iconMigu, bomb: iconFlood, legend: iconGold,
    'slot.power': iconPower, 'slot.area': iconArea, 'slot.speed': iconSpeed, 'slot.hp': iconHp, 'slot.move': iconMove, 'slot.pickup': iconLodestone,
    'stat.dmg': iconPower, 'stat.arc': iconArea, 'stat.blast': iconArea, 'stat.radius': iconArea, 'stat.cd': iconTime, 'stat.heal': penIcon(HUD.heart),
    'stat.pierce': iconPierce,
    swordsman: iconSwordsman, lookout: iconLookout, stargazer: iconStargazer, lamplighter: iconLamplighter, sack: iconSack,
  };
  Object.assign(ICON, PIECE_ICONS);
  for (const k in HUD) ICON['hud.' + k] = penIcon(HUD[k]);
  // the Swordsman's own skill and what its cards change, in the same pen: 旋風斬, how long a crack
  // stops them (the pause) and how long the War Drum sounds (the sun: time)
  ICON['slot.whirl'] = penIcon(HUD.whirl);
  ICON['stat.stop'] = ICON['hud.pause'];
  ICON['stat.dur'] = ICON['hud.sun'];
  ICON.dancer = iconDancer; // the fifth job (jobs.md 14, 12/6 evening)
  // World pictures as small pictures: the part that says who it is, fitted to the square.
  const FIT = {
    light: { x0: -30, y0: -30, x1: 30, y1: 30 },
    gate: { x0: -84, y0: -116, x1: 84, y1: 12 },   // the gate, roof to plinths (My Stats: nights you went out)
  };

  /** A rim of paper round everything solid on c (rpx device pixels), behind it. */
  function addRim(c, rpx) {
    const w = c.width, h = c.height, g = c.getContext('2d');
    const src = g.getImageData(0, 0, w, h).data, solid = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) solid[i] = src[i * 4 + 3] > 96 ? 1 : 0;
    const out = g.createImageData(w, h), o = out.data, R = Math.ceil(rpx + 1);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let best = 1e9;
        for (let dy = -R; dy <= R; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= h) continue;
          for (let dx = -R; dx <= R; dx++) {
            const xx = x + dx; if (xx < 0 || xx >= w || !solid[yy * w + xx]) continue;
            const dd = dx * dx + dy * dy; if (dd < best) best = dd;
          }
        }
        const a = clamp(rpx + 0.5 - Math.sqrt(best), 0, 1);
        if (a > 0) { const k = (y * w + x) * 4; o[k] = RIM[0]; o[k + 1] = RIM[1]; o[k + 2] = RIM[2]; o[k + 3] = Math.round(a * 245); }
      }
    }
    const t = makeCanvas(w, h); t.getContext('2d').putImageData(out, 0, 0);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-over'; g.drawImage(t, 0, 0); g.restore();
  }

  /**
   * How much to shrink a small picture so its ink and its paper rim stay inside the square: the
   * outline is about 1.6 CSS px whatever the size, so at 14 to 28 px the parts drawn out to the
   * edge of -44..44 would be cut. draw(q, cx, cy, f) paints it round (cx, cy) shrunk by f; it is
   * painted once on a bigger canvas and measured, then shrunk round the middle only as far as
   * needed (1 = as drawn).
   */
  function iconFit(draw, size, res, rim, ink) {
    const px = Math.max(8, Math.round(size * res)), P = Math.round(px * 1.6), t = makeCanvas(P, P), q = t.getContext('2d');
    draw(q, P / 2, P / 2, 1);
    const d = q.getImageData(0, 0, P, P).data;
    let x0 = P, y0 = P, x1 = -1, y1 = -1;
    for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) if (d[(y * P + x) * 4 + 3] > 96) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return 1;
    const room = (size / 2 - rim - 0.3) * res, sides = [P / 2 - x0, x1 + 1 - P / 2, P / 2 - y0, y1 + 1 - P / 2];
    let f = 1;
    for (const e of sides) if (e > room) f = Math.min(f, (room - ink) / (e - ink));
    return Math.max(0.6, f);
  }

  /** The small picture for a code, size CSS px square, at res device pixels per CSS px. */
  /** Lines for a small picture: the outline never under 1.5 CSS px (art bible 3.5), where styleFor's
   *  clamp would thin it below about 23 px; the picture shrinks to make room instead. */
  function iconStyle(u) { const s = styleFor(u); s.lw = Math.max(s.lw, Math.min(18, 1.5 / u)); return s; }
  function iconPic(code, size, res) {
    const key = 'icon|' + code + '|' + size + '|' + res.toFixed(3);
    let p = cache.get(key);
    if (p) { cache.delete(key); cache.set(key, p); return p; }
    const own = ICON[code], sp = SPEC[code];
    if (!own && !sp) {
      p = borrowed(code) ? borrowedIcon(code, size, res) : null;
      if (p) { cache.set(key, p); cacheBytes += p.c.width * p.c.height * 4; }
      return p;
    }
    const px = Math.max(8, Math.round(size * res)), c = makeCanvas(px, px), g = c.getContext('2d');
    const rim = size < 18 ? 1 : 1.25;
    let draw, u;
    if (own) {
      u = size / 100;
      draw = (q, cx, cy, f) => { const k = u * f * res; q.setTransform(k, 0, 0, k, cx, cy); own(q, iconStyle(u * f)); };
    } else {
      // a world picture: its telling part fitted to the square, in its resting frame
      const b = FIT[code] || sp.box, mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2, A = sp.anims ? sp.anims.idle : sp.loop;
      u = (0.84 * size) / Math.max(b.x1 - b.x0, b.y1 - b.y0);
      draw = (q, cx, cy, f) => {
        const k = u * f * res;
        q.setTransform(k, 0, 0, k, cx - mx * k, cy - my * k);
        if (b.head) { q.save(); q.beginPath(); q.ellipse(mx, my, (b.x1 - b.x0) * 0.56, (b.y1 - b.y0) * 0.56, 0, 0, TAU); q.clip(); } // a head: the rest of it cut off round it
        withPen(res, sp.pen || 'mob', () => sp.paint(q, iconStyle(u * f), sp.anims ? 'idle' : null, A.still || 0, code === 'light' ? { tier: 1 } : NONE)); // lines in CSS px, as on the field
        if (b.head) q.restore();
      };
    }
    draw(g, px / 2, px / 2, iconFit(draw, size, res, rim, 1.45 * iconStyle(u).lw * u * res));
    if (!FLAT.has(code)) { // a slot's grey outline stays flat
      if (own && !own.pen) finish(g, paperGrain, 0.14, 0); else if (!own) finish(g, sp.texture, sp.alpha || 0, 0);
      addRim(c, Math.max(1, rim * res));
    }
    p = { c: c, w: size, h: size };
    cache.set(key, p);
    cacheBytes += px * px * 4;
    return p;
  }

  /** Draw a code's small picture centred on (x, y), size units across, in the current transform. */
  function icon(ctx, code, x, y, size) {
    const s = size || 24, p = iconPic(code, s, curRes);
    if (!p) return false;
    ctx.drawImage(p.c, x - s / 2, y - s / 2, s, s);
    return true;
  }

  const iconUrls = new Map();
  /** The same small picture as an image address for the page (img src): size CSS px, res device px per CSS px. */
  function iconURL(code, size, res) {
    const r = res || (typeof devicePixelRatio !== 'undefined' ? Math.min(2, devicePixelRatio || 1) : 1), key = code + '|' + size + '|' + r;
    let url = iconUrls.get(key);
    if (url == null) {
      const p = iconPic(code, size, r);
      url = p ? p.c.toDataURL('image/png') : '';
      iconUrls.set(key, url);
    }
    return url;
  }

  const iconQueue = [];
  /** Make the page's small pictures ahead (in the lobby): pairs [[code, size], ...]; call again until true. */
  function warmIcons(pairs, ms) {
    if (pairs) { iconQueue.length = 0; for (const p of pairs) iconQueue.push(p); }
    const end = now() + (ms == null ? 1e9 : ms);
    while (iconQueue.length && now() < end) { const p = iconQueue.shift(); iconURL(p[0], p[1]); }
    return iconQueue.length === 0;
  }

  // ---------------------------------------------------------------- the boss's shots

  /** 白猿's fruit (棪, like an apple): a round persimmon fruit with a stem and a leaf, tumbling; it hurts, so ink lines trail behind. */
  function paintFruit(g, R) {
    for (let k = 0; k < 3; k++) penLine(g, [[-R * 1.4, (k - 1) * R * 0.55], [-R * 2.4, (k - 1) * R * 0.7]], PALETTE.px.detail * 1.2, 1010 + k, null, 0);
    shp(g, lump(0, 0, R, R * 0.95, 1013, 0.08, 18), 'per', { flat: true, line: PALETTE.px.mob, sd: 1014 });
    penLine(g, oval(-R * 0.2, -R * 0.2, R * 0.5, R * 0.45, 8, -Math.PI * 0.9, -Math.PI * 0.4), PALETTE.px.detail * 1.4, 1015, IK.cream, 0);
    penLine(g, [[R * 0.1, -R * 0.85], [R * 0.3, -R * 1.35]], PALETTE.px.detail * 1.6, 1016, IK.brown, 0);
    shp(g, S2([[R * 0.3, -R * 1.2], [R * 1.1, -R * 1.6], [R * 1.3, -R * 1.05], [R * 0.6, -R * 0.95]]), 'green', { flat: true, line: PALETTE.px.detail, sd: 1017 });
  }
  /** 白猿's fruit at (x, y), flying at angle a (the trail behind it), r its radius. */
  fx.fruit = function (ctx, x, y, angle, r) {
    const R = r || 7, box = { x0: -R * 2.8, y0: -R * 2, x1: R * 1.6, y1: R * 1.6 };
    const p = picture('fruit|' + R + '|' + curRes.toFixed(3), box, 1, curRes, (g) => withPen(curRes, 'mob', () => paintFruit(g, R)));
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle || 0);
    ctx.drawImage(p.c, p.x0, p.y0, p.w, p.h);
    ctx.restore();
  };
  /** The Archer's arrow in the pen (block 5): a brown shaft edged in ink, an iron head, cream feathers; its tip at +9, its nock at -16. */
  function paintArrow(g) {
    penLine(g, [[-14, 0], [4, 0]], PALETTE.px.mob * 1.5, 1030, IK.key, 0);
    penLine(g, [[-14, 0], [4, 0]], PALETTE.px.mob * 0.7, 1031, IK.brown, 0);
    shp(g, [[9, 0], [2, -3.6], [3.4, 0], [2, 3.6]], 'gray', { flat: true, line: PALETTE.px.detail * 1.2, sd: 1032 });
    shp(g, [[-9.6, 0], [-16, -4], [-13, 0], [-16, 4]], 'cream', { flat: true, line: PALETTE.px.detail * 1.2, sd: 1033 });
  }
  function arrowFx(ctx, x, y, angle, trail) {
    if (trail) {
      ctx.save(); ctx.setLineDash([5, 5]); ctx.lineWidth = 1.6; ctx.strokeStyle = inkA('cream', 0.55);
      ctx.beginPath(); ctx.moveTo(x - Math.cos(angle) * trail, y - Math.sin(angle) * trail); ctx.lineTo(x, y); ctx.stroke(); ctx.restore();
    }
    const p = picture('arrow|' + curRes.toFixed(3), { x0: -19, y0: -7, x1: 12, y1: 7 }, 1, curRes, (g) => withPen(curRes, 'mob', () => paintArrow(g)));
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle || 0);
    ctx.drawImage(p.c, p.x0, p.y0, p.w, p.h);
    ctx.restore();
  }
  fx.shot = function (ctx, x, y, angle, r) {
    const R = r || 9, box = { x0: -R * 2.6, y0: -R * 2.3, x1: R * 2.3, y1: R * 2.3 };
    const p = picture('shot|' + R + '|' + curRes.toFixed(3), box, 1, curRes, (g) => withPen(curRes, 'mob', () => paintShot(g, R)));
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle || 0);
    ctx.drawImage(p.c, p.x0, p.y0, p.w, p.h);
    ctx.restore();
  };

  // ---------------------------------------------------------------- the plaza's floor

  // <palette-checked>
  // ================================================================ the town in the pen (block 1: one plaza, one gate)

  /*
   * The plaza: trodden earth (the sand mix) with flat stones set in it, pebbles and a few tufts,
   * one tile of PLAZA units laid over and over (a plaza is small; nobody walks far enough to see
   * it repeat). Beyond its top edge (townWall): the meadow running up to the screen's top, a low
   * row of stones along the edge, open at the gate, and the way out through the gate. No houses,
   * no fog: always day.
   */
  const PLAZA = 360;
  const plazaTiles = new Map();
  function plazaTile() {
    const rk = curRes.toFixed(3);
    let tile = plazaTiles.get(rk);
    if (tile) return tile;
    const px = Math.max(32, Math.min(2048, Math.round(PLAZA * curRes))), q = makeCanvas(px, px).getContext('2d');
    q.setTransform(px / PLAZA, 0, 0, px / PLAZA, 0, 0);
    q.fillStyle = 'rgb(' + LAND_RGB.sand.join(',') + ')'; q.fillRect(0, 0, PLAZA, PLAZA);
    withPen(px / PLAZA, 'ground', () => {
      const at = (x, y, reach, fn) => { for (const dx of [-PLAZA, 0, PLAZA]) for (const dy of [-PLAZA, 0, PLAZA]) { const X = x + dx, Y = y + dy; if (X < -reach || Y < -reach || X > PLAZA + reach || Y > PLAZA + reach) continue; fn(X, Y); } };
      for (let i = 0; i < 4; i++) {
        const x = hash(i, 601) * PLAZA, y = hash(i, 602) * PLAZA, r = 11 + hash(i, 603) * 7;
        at(x, y, r * 1.3, (X, Y) => shp(q, lump(X, Y, r, r * 0.55, 610 + i, 0.22, 14), mixInk('gray', 'paper', 0.4), { flat: true, line: PALETTE.px.detail * 1.2, sd: 610 + i }));
      }
      for (let i = 0; i < 26; i++) {
        const x = hash(i, 620) * PLAZA, y = hash(i, 621) * PLAZA, k = hash(i, 622);
        at(x, y, 14, (X, Y) => (k < 0.6 ? pebble(q, X, Y, 0.8 + k, 630 + i) : MK.grass(q, X, Y, 6 + k * 4, 630 + i)));
      }
    });
    tile = q.canvas;
    plazaTiles.set(rk, tile);
    if (plazaTiles.size > 4) plazaTiles.delete(plazaTiles.keys().next().value);
    return tile;
  }
  /** The plaza's floor over the world rectangle (x0, y0, w, h). */
  function townFloor(ctx, x0, y0, w, h) {
    const tile = plazaTile(), pat = ctx.createPattern(tile, 'repeat');
    if (pat.setTransform && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().scale(PLAZA / tile.width));
    ctx.fillStyle = pat;
    ctx.fillRect(x0, y0, w, h);
  }
  /** Along the top of the plaza, from top down to its edge (foot): the meadow, the way out through the gate, the row of stones. */
  function townWall(ctx, x0, x1, top, foot, gateX) {
    const w = x1 - x0, u = SPEC.gate.size / 100, gap = ((GATE.inner + GATE.outer) / 2) * u;
    withPen(curRes, 'ground', () => {
      ctx.save();
      ctx.fillStyle = 'rgb(' + LAND_RGB.grass.join(',') + ')'; ctx.fillRect(x0, top, w, foot - top);
      const rw = GATE.inner * u * 0.8, vy = top;
      shp(ctx, [[gateX - rw, foot], [gateX - rw * 0.55, (vy + foot) / 2], [gateX - rw * 0.35, vy], [gateX + rw * 0.35, vy], [gateX + rw * 0.55, (vy + foot) / 2], [gateX + rw, foot]], 'rgb(' + LAND_RGB.sand.join(',') + ')', { flat: true, line: PALETTE.px.detail, sd: 640 });
      for (let x = Math.floor(x0 / 70) * 70; x < x1; x += 70) {
        for (let j = 0; j < 3; j++) {
          const gx = x + hash(j, 650 + x) * 70, gy = top + 14 + hash(j, 660 + x) * Math.max(10, foot - top - 34);
          if (Math.abs(gx - gateX) < rw + 6) continue;
          MK.grass(ctx, gx, gy, 7 + hash(j, 670 + x) * 4, 680 + x + j);
        }
      }
      for (let x = Math.floor(x0 / 26) * 26; x < x1; x += 26) {
        if (Math.abs(x + 13 - gateX) < gap + 10) continue;
        const r = 10 + hash(x, 690) * 4;
        footShadow(ctx, x + 13, foot + 2, r, r * 0.3, 0.18);
        shp(ctx, lump(x + 13, foot - r * 0.4, r, r * 0.62, 691 + x, 0.2, 14).map(([px, py]) => [px, Math.min(py, foot + 1)]), mixInk('key', 'gray', 0.18), { flat: true, line: PALETTE.px.ground, sd: 692 + x });
        shp(ctx, lump(x + 11.5, foot - r * 0.66, r * 0.74, r * 0.28, 693 + x, 0.15, 12), 'gray', { flat: true, line: PALETTE.px.detail, sd: 694 + x });
      }
      ctx.restore();
    });
  }

  /** The gate out of town: two posts, two beams, a thatched roof and a blank plaque; the way out shows through it. */
  function paintGate(g, ph) {
    const I = GATE.inner, O = GATE.outer, Y = GATE.spring;
    footShadow(g, 4, 2, O + 8, 8, 0.22);
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -O + 6 : I + 2, x1 = s < 0 ? -I - 2 : O - 6;
      shp(g, [[x0 - 4, 0], [x1 + 4, 0], [x1 + 4, -9], [x0 - 4, -9]], 'gray', { line: PALETTE.px.ground, sd: 700 + s, hk: 0.5 });
      shp(g, [[x0, -9], [x1, -9], [x1, Y - 26], [x0, Y - 26]], 'brown', { sd: 702 + s, hk: 0.4 });
      for (const y of [-26, -46]) penLine(g, [[x0 + 2, y], [x1 - 2, y + 1.5]], PALETTE.px.detail, 704 + s + y, null, 0);
    }
    shp(g, [[-O - 6, Y - 4], [O + 6, Y - 4], [O + 6, Y + 6], [-O - 6, Y + 6]], 'brown', { sd: 710, hk: 0.5 });
    shp(g, [[-O - 12, Y - 26], [O + 12, Y - 26], [O + 12, Y - 17], [-O - 12, Y - 17]], 'brown', { sd: 711, hk: 0.5 });
    shp(g, [[-16, Y - 17], [16, Y - 17], [16, Y - 4], [-16, Y - 4]], 'cream', { flat: true, line: PALETTE.px.ground, sd: 712 });
    const roof = [[-O - 22, Y - 24], [O + 22, Y - 24], [O + 8, Y - 46], [-O - 8, Y - 46]];
    shp(g, roof, 'ochre', { sd: 713, hk: 0.35 });
    for (let x = -O - 10; x < O + 12; x += 11) MK.fur(g, x, Y - 36, Math.PI / 2 + 0.15, 9, 2, 720 + x);
    shp(g, [[-O - 4, Y - 44], [O + 4, Y - 44], [O + 6, Y - 50], [-O - 6, Y - 50]], 'hair', { flat: true, line: PALETTE.px.ground, sd: 714 });
    void ph;
  }

  /** The top of the results: this mountain's page, 長右 drawn on it over the water it calls up. */
  function paintPage(g) {
    const edge = [[-76, -112], [-30, -116], [20, -113], [74, -116], [78, -60], [75, 0], [78, 16], [30, 19], [-20, 16], [-74, 18], [-78, -40]];
    shp(g, edge, 'paper', { flat: true, line: PALETTE.px.ui, sd: 740 });
    penLoop(g, [[-66, -104], [66, -104], [66, 6], [-66, 6]], PALETTE.px.detail, 741, inkA('key', 0.4));
    for (const [x, y, hw, h] of [[-44, -30, 22, 40], [44, -34, 20, 34]]) shp(g, [[x - hw, y], [x - hw * 0.2, y - h], [x + hw * 0.4, y - h * 0.7], [x + hw, y]], 'green', { line: PALETTE.px.ground, sd: 742 + x, hk: 0.45 });
    g.fillStyle = inkA('blue', 0.5); g.beginPath(); g.ellipse(0, -8, 56, 11, 0, 0, TAU); g.fill();
    for (const [x, y] of [[-46, -8], [-14, -2], [22, -10], [40, -3]]) MK.water(g, x, y, 14, 750 + x);
    g.save(); g.translate(0, -10); g.scale(1.55, 1.55); withPen(penRes, 'boss', () => Beast.draw(g, 'floodmoan', 0, 'boss')); g.restore();
  }
  // ================================================================ the library and its book (block 2, plan.md 2.11)

  /**
   * 抄書館, the library, in the middle of the town: a house open in front on a stone plinth, the
   * big book open on a lectern inside, scrolls and bound books on shelves along its back wall, a
   * thatched roof like the gate's. Drawn at its front edge's middle (lobby.js: the spot's foot), one
   * unit a world unit: 148 wide and 44 deep on the ground (its solid), 150 high.
   */
  function paintLibrary(g) {
    const H = 74, BK = -50, EAVE = -96, RIDGE = -146;
    footShadow(g, 6, 2, H + 14, 9, 0.22);
    // the floor, raised on stones: its front face, then the boards seen from above
    shp(g, [[-H - 2, 0], [H + 2, 0], [H + 2, -9], [-H - 2, -9]], 'gray', { line: PALETTE.px.ground, sd: 760, hk: 0.5 });
    for (let x = -H + 16; x < H; x += 22) penLine(g, [[x, -9], [x + 1, 0]], PALETTE.px.detail, 761 + x, null, 0);
    shp(g, [[-H, -9], [H, -9], [H - 2, BK], [-H + 2, BK]], mixInk('brown', 'cream', 0.45), { flat: true, line: PALETTE.px.ground, sd: 762 });
    for (const y of [-19, -30, -41]) penLine(g, [[-H + 4, y], [H - 4, y + 0.6]], PALETTE.px.detail, 763 + y, inkA('key', 0.45), 0);
    // a step up to it in the middle
    shp(g, [[-22, 5], [22, 5], [22, -1], [-22, -1]], 'gray', { flat: true, line: PALETTE.px.ground, sd: 765 });
    // the back wall with its shelves
    shp(g, [[-H + 2, BK], [H - 2, BK], [H - 2, EAVE + 4], [-H + 2, EAVE + 4]], 'brown', { sd: 766, hk: 0.3 });
    const rows = [-60, -78];
    for (const y of rows) shp(g, [[-H + 6, y], [H - 6, y], [H - 6, y + 3], [-H + 6, y + 3]], mixInk('key', 'brown', 0.25), { flat: true, line: 0 });
    const BOOKS = ['blue', 'ochre', 'green', 'cream', 'per', 'lilac', 'blue', 'green'];
    for (let r = 0; r < rows.length; r++) {
      let x = -H + 9;
      for (let i = 0; x < H - 12; i++) {
        const sd = 770 + r * 20 + i, k = hash(i, 771 + r);
        if (k < 0.3) { // a scroll lying down: its round end
          shp(g, oval(x + 5, rows[r] - 5, 5, 5, 12), 'cream', { flat: true, line: PALETTE.px.detail * 1.2, sd });
          inkDot(g, x + 5, rows[r] - 5, 1.2, IK.ochre);
          x += 12;
        } else { // a bound book standing up
          const w = 4 + k * 3, h = 11 + hash(i, 772 + r) * 5;
          shp(g, [[x, rows[r]], [x + w, rows[r]], [x + w, rows[r] - h], [x, rows[r] - h]], BOOKS[(i + r * 3) % BOOKS.length], { flat: true, line: PALETTE.px.detail * 1.2, sd });
          x += w + 1.4;
        }
      }
    }
    // the corner posts (its sides are open: you see the shelves past them)
    for (const s of [-1, 1]) shp(g, [[s * H - 5, -7], [s * H + 5, -7], [s * H + 5, EAVE], [s * H - 5, EAVE]], 'brown', { sd: 780 + s, hk: 0.45 });
    // the lectern and the big book on it, open, a glint over its pages
    shp(g, [[-6, -16], [6, -16], [4, -40], [-4, -40]], 'brown', { sd: 784, hk: 0.4 });
    shp(g, [[-14, -14], [14, -14], [12, -18], [-12, -18]], mixInk('key', 'brown', 0.3), { flat: true, line: PALETTE.px.ground, sd: 785 });
    shp(g, [[-26, -38], [26, -38], [22, -46], [-22, -46]], 'brown', { sd: 786 });
    bookPts(g, 0, -55, 30, 787);
    spark4(g, 15, -70, 5, 'cream', 795);
    // the beam under the eaves, the roof, and a blank plaque on the beam
    shp(g, [[-H - 8, EAVE - 2], [H + 8, EAVE - 2], [H + 8, EAVE + 7], [-H - 8, EAVE + 7]], 'brown', { sd: 796, hk: 0.5 });
    const roof = [[-H - 24, EAVE], [H + 24, EAVE], [H + 6, RIDGE], [-H - 6, RIDGE]];
    shp(g, roof, 'ochre', { sd: 798, hk: 0.35 });
    for (const y of [EAVE - 14, EAVE - 32]) for (let x = -H - 12; x < H + 14; x += 12) MK.fur(g, x + (y % 2) * 3, y, Math.PI / 2 + 0.15, 10, 2, 800 + x + y);
    shp(g, [[-H - 4, RIDGE + 3], [H + 4, RIDGE + 3], [H + 6, RIDGE - 4], [-H - 6, RIDGE - 4]], 'hair', { flat: true, line: PALETTE.px.ground, sd: 799 });
    shp(g, [[-17, EAVE - 6], [17, EAVE - 6], [17, EAVE + 9], [-17, EAVE + 9]], 'cream', { flat: true, line: PALETTE.px.ground, sd: 797 });
  }

  // What a beast leaves on you (獸身上的東西, plan.md 2.9): six small pictures, box -50..50, each a
  // thing of the beast's own (its fur, its spur, a feather, a plate of its shell) on a cord to wear.
  // Where the old book says to eat it, here you wear its fur or its feather.
  /** A cord: a loop at the top of a charm and its two ends hanging. */
  function charmCord(g, x, y, sd) {
    penLine(g, spline([[x - 7, y + 4], [x - 9, y - 6], [x, y - 14], [x + 9, y - 6], [x + 7, y + 4]], false, 5), PALETTE.px.ui * 1.1, sd, IK.brown, 0);
    penLine(g, spline([[x - 7, y + 4], [x - 9, y - 6], [x, y - 14], [x + 9, y - 6], [x + 7, y + 4]], false, 5), PALETTE.px.detail, sd + 1, null, 0);
    shp(g, oval(x, y + 4, 4.4, 3, 10), 'brown', { flat: true, line: PALETTE.px.detail * 1.2, sd: sd + 2 });
  }
  const CHARM = {
    /** 狌狌 Whiteear: a tuft of its white fur, bound with a brown cord. */
    whiteear: (g) => {
      const tuft = [];
      for (let i = 0; i <= 14; i++) { const t = i / 14, a = Math.PI * (0.15 + 0.7 * t), r = 30 + (i % 2 ? -8 : 4); tuft.push([Math.cos(a) * r * 0.9, 8 + Math.sin(a) * r * 1.15]); }
      shp(g, [[-12, -18], [12, -18], ...tuft.reverse()], 'cream', { flat: true, line: PALETTE.px.ui, sd: 810 });
      for (const [x, y, a] of [[-12, 14, 1.9], [0, 22, 1.57], [12, 14, 1.25]]) MK.fur(g, x, y, a, 9, 2, 811 + x);
      shp(g, [[-14, -20], [14, -20], [13, -10], [-13, -10]], 'brown', { flat: true, line: PALETTE.px.ui * 0.9, sd: 815 });
      penLine(g, [[-12, -15], [12, -14]], PALETTE.px.detail, 816, null, 0);
      charmCord(g, 0, -26, 817);
    },
    /** 狸力 Spurpig: its spur (有距), a curved claw at the back of its leg, in a pink cuff. */
    spurpig: (g) => {
      shp(g, spline([[-10, -12], [12, -12], [16, 6], [8, 26], [-8, 40], [-4, 20], [-10, 4]], true, 5), 'cream', { flat: true, line: PALETTE.px.ui, sd: 820 });
      penLine(g, spline([[4, -6], [6, 10], [-2, 28]], false, 5), PALETTE.px.detail * 1.4, 821, IK.ochre, 0);
      shp(g, rr(-15, -22, 30, 13, 4), 'pink', { flat: true, line: PALETTE.px.ui * 0.9, sd: 822 });
      for (const x of [-7, 0, 7]) inkDot(g, x, -15.5, 1.3);
      charmCord(g, 0, -28, 823);
    },
    /** 鯥 Oxfin: one feather of its wings (有翼), blue, a cream quill. */
    oxfin: (g) => {
      const vane = spline([[2, -26], [16, -12], [18, 12], [6, 34], [-2, 40], [-12, 24], [-14, 0], [-8, -18]], true, 5);
      shp(g, vane, 'blue', { flat: true, line: PALETTE.px.ui, sd: 830 });
      penLine(g, spline([[0, -30], [1, 0], [-3, 38], [-6, 46]], false, 5), PALETTE.px.detail * 1.8, 831, IK.cream, 0);
      for (let i = 0; i < 4; i++) { MK.feather(g, 0.5 - i * 0.6, -14 + i * 12, -Math.PI / 2, 9, 832 + i); }
      charmCord(g, 0, -32, 836);
    },
    /** 旋龜 Woodsplit: a plate of its shell (佩之不聾), green with its scales, a hole for the cord. */
    woodsplit: (g) => {
      const hex = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.PI / 6; hex.push([Math.cos(a) * 32, 8 + Math.sin(a) * 30]); }
      shp(g, hex, 'green', { flat: true, line: PALETTE.px.ui, sd: 840 });
      const inner = hex.map(([x, y]) => [x * 0.6, 8 + (y - 8) * 0.6]);
      penLoop(g, inner, PALETTE.px.detail * 1.3, 841);
      for (let i = 0; i < 6; i++) penLine(g, [inner[i], hex[i]], PALETTE.px.detail, 842 + i, null, 0);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; MK.scale(g, Math.cos(a) * 22, 6 + Math.sin(a) * 20, 3.4, 848 + i); }
      shp(g, oval(0, -14, 4, 4, 10), 'paper', { flat: true, line: PALETTE.px.detail * 1.3, sd: 849 });
      charmCord(g, 0, -26, 850);
    },
    /** 猼訑 Backeye: a curl of its fleece with one of the eyes on its back (佩之不畏). */
    backeye: (g) => {
      shp(g, lump(0, 8, 32, 30, 860, 0.16, 28), 'cream', { flat: true, line: PALETTE.px.ui, sd: 861 });
      for (const [x, y, a] of [[-20, 16, 2.4], [20, 18, 0.7], [-16, -8, -2.4], [18, -6, -0.7]]) MK.fur(g, x, y, a, 7, 2, 862 + x);
      shp(g, oval(0, 8, 14, 11, 18), 'ochre', { flat: true, line: PALETTE.px.ui * 0.9, sd: 866 });
      shp(g, oval(0, 8, 7, 5.6, 14), 'hair', { flat: true, line: 0 });
      inkDot(g, -2.4, 6, 2, IK.cream);
      charmCord(g, 0, -26, 867);
    },
    /** 長右 Floodmoan: a tassel of its lilac fur over four small ears (其狀如禺而四耳), water curling under it. */
    floodmoan: (g) => {
      for (const [x, y] of [[-14, -12], [14, -12], [-19, 2], [19, 2]]) {
        shp(g, oval(x, y, 7, 7.4, 14), 'lilac', { flat: true, line: PALETTE.px.ui * 0.9, sd: 870 + x + y });
        shp(g, oval(x, y, 3.6, 4, 10), 'pink', { flat: true, line: 0 });
      }
      const tuft = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12, a = Math.PI * (0.18 + 0.64 * t), r = 30 + (i % 2 ? -7 : 3); tuft.push([Math.cos(a) * r * 0.8, 2 + Math.sin(a) * r * 1.1]); }
      shp(g, [[-11, -16], [11, -16], ...tuft.reverse()], 'lilac', { flat: true, line: PALETTE.px.ui, sd: 875 });
      for (const [x, y, a] of [[-8, 12, 1.8], [8, 12, 1.35]]) MK.fur(g, x, y, a, 9, 2, 876 + x);
      shp(g, oval(0, -14, 8, 6, 14), 'ochre', { flat: true, line: PALETTE.px.ui * 0.9, sd: 878 });
      MK.water(g, -26, 44, 22, 879, IK.blue, PALETTE.px.ui);
      MK.water(g, 4, 46, 20, 880, IK.blue, PALETTE.px.ui);
      charmCord(g, 0, -22, 881);
    },
    // 迷穀林 Wayglow Wood (block 3)
    /** 三首雞 Threehead: three of its feathers fanned from one band (三翼), cream, ochre and cream, the band its comb's persimmon. */
    threehead: (g) => {
      for (const [a, ink, s] of [[0.62, 'ochre', 0], [-0.62, 'ochre', 1], [0, 'cream', 2]]) {
        g.save(); g.translate(0, -14); g.rotate(a);
        shp(g, spline([[0, 0], [7, 12], [7, 32], [0, 50], [-7, 32], [-7, 12]], true, 5), ink, { flat: true, line: PALETTE.px.ui, sd: 910 + s });
        penLine(g, [[0, -2], [0.6, 46]], PALETTE.px.detail * 1.6, 913 + s, IK.brown, 0);
        for (let i = 0; i < 4; i++) for (const d of [-1, 1]) penLine(g, [[0.3, 12 + i * 8], [d * 5.6, 16 + i * 8]], PALETTE.px.detail, 916 + s * 8 + i * 2 + d, null, 0);
        g.restore();
      }
      shp(g, rr(-11, -21, 22, 11, 4), 'per', { flat: true, line: PALETTE.px.ui * 0.9, sd: 925 });
      charmCord(g, 0, -27, 926);
    },
    /** 白猿 White Gibbon: a long lock of its white fur, waving, tied with a gray band. */
    gibbon: (g) => {
      const lock = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8; lock.push([Math.sin(t * 5.2) * 12 * (1 - t * 0.3), -14 + t * 58]); }
      shp(g, bone(lock, 18, 5), 'cream', { flat: true, line: PALETTE.px.ui, sd: 930 });
      for (const [x, y, a] of [[-6, 4, 1.9], [9, 18, 1.2], [-6, 32, 1.9]]) MK.fur(g, x, y, a, 7, 2, 931 + y);
      shp(g, rr(-12, -22, 24, 11, 4), 'gray', { flat: true, line: PALETTE.px.ui * 0.9, sd: 935 });
      charmCord(g, 0, -28, 936);
    },
    /** 灌灌 Clearmind: one gray feather of the dove, broad and round, a lilac sheen at its root and two dark bars (佩之不惑). */
    clearmind: (g) => {
      shp(g, spline([[0, -18], [16, -6], [19, 16], [10, 36], [0, 42], [-12, 34], [-18, 12], [-12, -8]], true, 5), 'gray', { flat: true, line: PALETTE.px.ui, sd: 940 });
      shp(g, spline([[0, -14], [11, -5], [10, 2], [0, 4], [-10, 2], [-9, -6]], true, 5), 'lilac', { flat: true, line: 0 });
      for (const y of [14, 25]) penLine(g, [[-14, y], [0, y + 3], [14, y]], PALETTE.px.ui * 1.6, 941 + y, IK.key, 0);
      penLine(g, spline([[0, -22], [0.6, 10], [-2, 40], [-4, 48]], false, 5), PALETTE.px.detail * 1.8, 945, IK.cream, 0);
      charmCord(g, 0, -28, 946);
    },
    /** 兕 Onehorn: its one horn, broad at the root and curling out at the tip, cream with dark rings, in a band of its dark hide. */
    onehorn: (g) => {
      shp(g, spline([[-18, -14], [18, -14], [16, 6], [15, 24], [22, 42], [4, 28], [-9, 8]], true, 5), 'cream', { flat: true, line: PALETTE.px.ui, sd: 950 });
      for (const [y, w] of [[-4, 14], [9, 11], [21, 7]]) penLine(g, [[-w, y], [w * 0.9 + (y > 10 ? 4 : 0), y + 2]], PALETTE.px.detail * 2, 951 + y, IK.hair, 0);
      shp(g, rr(-20, -23, 40, 11, 3), mixInk('hair', 'gray', 0.55), { flat: true, line: PALETTE.px.ui * 0.9, sd: 955 });
      charmCord(g, 0, -29, 956);
    },
    /** 鹿蜀 Songstripe: a lock of its mane, striped like a tiger's, in a persimmon band (its tail's colour), a note of its song on it. */
    songstripe: (g) => {
      const tuft = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12, a = Math.PI * (0.18 + 0.64 * t), r = 32 + (i % 2 ? -8 : 3); tuft.push([Math.cos(a) * r * 0.85, 2 + Math.sin(a) * r * 1.2]); }
      shp(g, [[-12, -16], [12, -16], ...tuft.reverse()], 'ochre', { flat: true, line: PALETTE.px.ui, sd: 960 });
      for (const x of [-11, -3.5, 4, 11.5]) penLine(g, [[x, -12], [x + 2, 8], [x - 1, 26]], PALETTE.px.detail * 2.6, 961 + x, IK.hair, 0);
      shp(g, rr(-14, -23, 28, 11, 3), 'per', { flat: true, line: PALETTE.px.ui * 0.9, sd: 966 });
      g.fillStyle = IK.key; g.beginPath(); g.ellipse(-3, -16.6, 2.6, 2, -0.4, 0, TAU); g.fill();
      penLine(g, [[-0.6, -17], [-0.4, -24], [3, -22]], PALETTE.px.detail * 1.4, 967, null, 0);
      charmCord(g, 0, -29, 968);
    },
    /** 迷穀 Old Wayglow: one of its flowers that light the way (其華四照，佩之不迷), on a leaf with black grain. */
    oldglow: (g) => {
      shp(g, spline([[0, -18], [22, -2], [20, 28], [0, 46], [-20, 28], [-22, -2]], true, 5), 'green', { flat: true, line: PALETTE.px.ui, sd: 980 });
      penLine(g, [[0, -14], [0, 42]], PALETTE.px.detail * 1.6, 981, null, 0);
      for (const y of [4, 18, 30]) for (const s of [-1, 1]) penLine(g, [[0, y], [s * 9, y - 5], [s * 15, y - 7]], PALETTE.px.detail * 1.2, 982 + y + s, null, 0);
      wayFlower(g, 0, 12, 13, 990, 1);
      charmCord(g, 0, -24, 1000);
    },
    // 勒拿 Lerna
    /** 搶屑鼠 Crumbsnatch: a tuft of its brown fur, bound in cream, a crumb of the loaf still caught in it. */
    crumbsnatcher: (g) => {
      const tuft = [];
      for (let i = 0; i <= 14; i++) { const t = i / 14, a = Math.PI * (0.15 + 0.7 * t), r = 28 + (i % 2 ? -7 : 4); tuft.push([Math.cos(a) * r * 0.9, 8 + Math.sin(a) * r * 1.1]); }
      shp(g, [[-12, -18], [12, -18], ...tuft.reverse()], 'brown', { flat: true, line: PALETTE.px.ui, sd: 1010 });
      for (const [x, y, a] of [[-11, 14, 1.9], [1, 22, 1.57], [12, 13, 1.25]]) MK.fur(g, x, y, a, 9, 2, 1011 + x);
      shp(g, oval(8, 26, 5, 4, 12), 'ochre', { flat: true, line: PALETTE.px.detail * 1.3, sd: 1015 });
      shp(g, [[-14, -20], [14, -20], [13, -10], [-13, -10]], 'cream', { flat: true, line: PALETTE.px.ui * 0.9, sd: 1016 });
      charmCord(g, 0, -26, 1017);
    },
    /** 打盹兔 Dozehare: a long tuft of its pale fur, soft and drooping, in a brown band. */
    naphare: (g) => {
      shp(g, spline([[-12, -16], [12, -16], [18, 4], [14, 26], [4, 44], [-6, 30], [-16, 8]], true, 5), 'cream', { flat: true, line: PALETTE.px.ui, sd: 1020 });
      for (const [x, y, a] of [[-8, 4, 1.9], [8, 12, 1.3], [0, 28, 1.6]]) MK.fur(g, x, y, a, 9, 2, 1021 + y);
      shp(g, rr(-14, -23, 28, 11, 4), 'brown', { flat: true, line: PALETTE.px.ui * 0.9, sd: 1025 });
      charmCord(g, 0, -29, 1026);
    },
    /** 鼓腮蛙 Puffjaw: its webbed foot, green, three toes and the web between them. */
    puffjaw: (g) => {
      const toes = [[-24, 34], [0, 42], [24, 34]], heel = [0, -6];
      shp(g, spline([[-6, -14], [6, -14], [8, 6], [26, 30], [24, 38], [12, 32], [0, 44], [-12, 32], [-24, 38], [-26, 30], [-8, 6]], true, 5), 'green', { flat: true, line: PALETTE.px.ui, sd: 1030 });
      for (let i = 0; i < 3; i++) { penLine(g, [heel, toes[i]], PALETTE.px.detail * 1.3, 1031 + i, null, 0); shp(g, oval(toes[i][0], toes[i][1], 3.6, 3.6, 10), 'cream', { flat: true, line: PALETTE.px.detail, sd: 1034 + i }); }
      shp(g, rr(-11, -22, 22, 10, 4), 'blue', { flat: true, line: PALETTE.px.ui * 0.9, sd: 1037 });
      charmCord(g, 0, -28, 1038);
    },
    /** 橫行蟹 Slantcrab: a plate of its shell, wide and low, its bumps along the front, a hole for the cord. */
    sidestep: (g) => {
      shp(g, spline([[-34, 10], [-28, -6], [-12, -14], [12, -14], [28, -6], [34, 10], [24, 28], [0, 34], [-24, 28]], true, 5), 'per', { flat: true, line: PALETTE.px.ui, sd: 1040 });
      for (const x of [-18, -6, 6, 18]) inkDot(g, x, 0, 2.2);
      penLine(g, [[-22, 16], [0, 22], [22, 16]], PALETTE.px.detail * 1.3, 1041, null, 0);
      shp(g, oval(0, -6, 3.6, 3.6, 10), 'paper', { flat: true, line: PALETTE.px.detail * 1.3, sd: 1042 });
      charmCord(g, 0, -18, 1043);
    },
    /** 大蟹 Footbiter: one of its claws, the pincer open, persimmon with a cream tip. */
    karkinos: (g) => {
      shp(g, spline([[-10, -14], [10, -14], [16, 8], [24, 30], [16, 42], [10, 26], [2, 22], [-2, 40], [-14, 34], [-16, 12]], true, 5), 'per', { flat: true, line: PALETTE.px.ui, sd: 1050 });
      for (const [x, y] of [[16, 40], [-8, 37]]) shp(g, oval(x, y, 3.4, 3, 10), 'cream', { flat: true, line: PALETTE.px.detail, sd: 1051 + x });
      for (const y of [-2, 8]) penLine(g, [[-10, y], [10, y + 1]], PALETTE.px.detail * 1.2, 1055 + y, null, 0);
      shp(g, rr(-12, -22, 24, 10, 4), 'ochre', { flat: true, line: PALETTE.px.ui * 0.9, sd: 1058 });
      charmCord(g, 0, -28, 1059);
    },
    /** 九頭蛇 Ninehead: one of its scales, green and round-tipped, the marsh water curling under it. */
    hydra: (g) => {
      shp(g, spline([[0, -18], [22, -8], [24, 16], [12, 36], [0, 42], [-12, 36], [-24, 16], [-22, -8]], true, 5), 'green', { flat: true, line: PALETTE.px.ui, sd: 1060 });
      for (const [x, y] of [[-10, 2], [10, 2], [0, 14], [-12, 24], [12, 24], [0, 32]]) MK.scale(g, x, y, 6, 1061 + x + y);
      MK.water(g, -26, 48, 22, 1070, IK.blue, PALETTE.px.ui);
      MK.water(g, 4, 50, 20, 1071, IK.blue, PALETTE.px.ui);
      charmCord(g, 0, -24, 1072);
    },
  };

  // The rarity frames (plan.md 2.10), box -50..50: told apart by their shape before their colour.
  //   1 ★     a rounded square, gray, one line
  //   2 ★★    an octagon, blue, one line
  //   3 ★★★   an octagon, lilac, two lines
  //   4 ★★★★  an octagon, ochre, two lines and a ray out of each corner (and it glows: the page's CSS)
  function octo(r, cut) { return [[-r + cut, -r], [r - cut, -r], [r, -r + cut], [r, r - cut], [r - cut, r], [-r + cut, r], [-r, r - cut], [-r, -r + cut]]; }
  function paintFrame(g, rare) {
    const ink = ['gray', 'gray', 'blue', 'lilac', 'ochre'][rare] || 'gray';
    if (rare <= 1) {
      shp(g, rr(-44, -44, 88, 88, 14), ink, { flat: true, line: PALETTE.px.ui, sd: 890 });
      shp(g, rr(-37, -37, 74, 74, 10), 'paper', { flat: true, line: PALETTE.px.detail, sd: 891 });
      return;
    }
    const R = rare >= 4 ? 39 : 44;
    shp(g, octo(R, R * 0.32), ink, { flat: true, line: PALETTE.px.ui, sd: 893 });
    shp(g, octo(R - 7, (R - 7) * 0.32), 'paper', { flat: true, line: PALETTE.px.detail * 1.2, sd: 894 });
    if (rare >= 3) penLoop(g, octo(R - 11, (R - 11) * 0.32), PALETTE.px.detail * 1.4, 895);
    if (rare >= 4) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) spark4(g, x * 37, y * 37, 11, 'ochre', 896 + x * 2 + y);
  }

  /** 記滿 the page-full seal: a square persimmon seal stamped on the page, three cream peaks cut in it. */
  function paintSeal(g) {
    const edge = [[-38, -40], [0, -42], [39, -38], [41, 0], [38, 39], [0, 41], [-39, 38], [-41, 0]];
    shp(g, edge, 'per', { flat: true, line: PALETTE.px.ui, sd: 900 });
    penLoop(g, [[-30, -30], [30, -30], [30, 30], [-30, 30]], PALETTE.px.ui, 901, IK.cream);
    shp(g, [[-24, 20], [-14, -2], [-8, 6], [0, -18], [9, 4], [14, -4], [24, 20]], 'cream', { flat: true, line: 0 });
    penLine(g, [[-22, 24], [22, 24]], PALETTE.px.ui, 902, IK.cream, 0);
  }
  // </palette-checked>

  // ================================================================ the codes

  const LOOP8 = { frames: 8, fps: 8, loop: true, still: 0 };
  const SPEC = {};
  function job(code) {
    SPEC[code] = { size: 76, box: { x0: -46, y0: -92, x1: 62, y1: 40 }, anims: JOB_ANIMS, paint: Book.paint(code),
      key: (o) => lookKey(code, o.look) + (o.head ? '.head' : gearKey(o)) + (o.elder ? '.elder' : '') + (o.lines ? '.ink' : '') + (o.unarmed ? '.bare' : '') + (o.nod ? '.nod' + clamp(o.nod | 0, 0, 2) : '') };
  }
  ['stargazer', 'lamplighter', 'dancer'].forEach(job); // the Archer is in the pen now (SPEC.lookout below)
  // the Swordsman in the pen (餘山): 82 game px a man at size 96, the soles 34 units below the point;
  // handed: drawn again facing left, so the light and the hatching stay where they are on the screen;
  // the box a unit wider each side than the body needs, so the head's small picture keeps its scarf's tail
  // his actions: the forehand cut and the backhand (back), running (walk) by the distance run (stride);
  // his legs are a picture of their own (legs), drawn first, so a cut or a hit can go on over running legs
  const SWORD_ANIMS = {
    idle: { frames: 8, fps: 5, loop: true, still: 0 },
    walk: { frames: 8, fps: 15, loop: true, still: 2 },
    attack: { frames: 6, fps: 14, loop: false, still: 3, hit: 3 },
    back: { frames: 6, fps: 14, loop: false, still: 3, hit: 3 },
    hurt: { frames: 4, fps: 10, loop: false, still: 1 },
    whirl: { frames: 9, fps: 18, loop: false, still: 1, box: { x0: -68, y0: -84, x1: 68, y1: 42 } }, // turned round, the sword reaches out on the left too
  };
  const sexKey = (o) => (o.look && o.look.sex === 'f' ? 'f' : 'm');
  SPEC.swordsman = { size: 96, box: { x0: -44, y0: -84, x1: 65, y1: 42 }, anims: SWORD_ANIMS, handed: true, pen: 'char',
    paint: (g, S, anim, f, o, layer) => Inkman.paint(g, S, anim, f, o, layer), key: (o) => lookKey('swordsman', o.look) + (o.head ? '.head' : gearKey(o)) + (o.unarmed ? '.bare' : ''),
    legs: { box: { x0: -28, y0: -14, x1: 32, y1: 42 }, anims: Object.assign({}, SWORD_ANIMS, { idle: { frames: 1, fps: 1, loop: true, still: 0 }, whirl: Object.assign({}, SWORD_ANIMS.whirl, { box: { x0: -32, y0: -14, x1: 32, y1: 42 } }) }), handed: true,
      paint: (g, S, anim, f, o) => Inkman.paint(g, S, anim, f, o, 'legs'), key: (o) => sexKey(o) + (o.glow ? '|g' + o.glow : ''),
      hips: (anim, f, layer, o) => Inkman.hips(anim, f, layer, sexKey(o)), glow: (anim, f) => Inkman.flashOf(anim, f) } };
  // the Archer in the pen (block 5): the Swordsman's body, size and running legs; her own shot
  // ('attack'), no backhand and no spin (she turns her upper half to shoot, the legs running on)
  const BOW_ANIMS = { idle: SWORD_ANIMS.idle, walk: SWORD_ANIMS.walk, attack: { frames: 6, fps: 14, loop: false, still: 3, hit: 3 }, hurt: SWORD_ANIMS.hurt };
  SPEC.lookout = { size: 96, box: { x0: -44, y0: -84, x1: 65, y1: 42 }, anims: BOW_ANIMS, handed: true, pen: 'char',
    paint: (g, S, anim, f, o, layer) => Inkman.paint(g, S, anim, f, o, layer, 'lookout'), key: (o) => lookKey('lookout', o.look) + (o.head ? '.head' : gearKey(o)) + (o.unarmed ? '.bare' : ''),
    legs: { box: SPEC.swordsman.legs.box, anims: Object.assign({}, BOW_ANIMS, { idle: { frames: 1, fps: 1, loop: true, still: 0 } }), handed: true,
      paint: (g, S, anim, f, o) => Inkman.paint(g, S, anim, f, o, 'legs', 'lookout'), key: (o) => sexKey(o) + (o.glow ? '|g' + o.glow : ''),
      hips: (anim, f, layer, o) => Inkman.hips(anim, f, layer, sexKey(o), 'lookout'), glow: (anim, f) => Inkman.flashOf(anim, f) } };
  /**
   * A beast drawn by Beast (the codes and sizes stay the game's): which beast, how far its feet are below
   * the point it stands on (game px; the point is the middle of its body), game px a beast unit, its box
   * in beast units (every frame), its speed, its line (mob, or boss).
   */
  // head: the head's box in the beast's own units, so its small picture (monster emoji: map cards, words) is the head
  function beast(code, size, kind, feet, k, box, fps, cls, head) {
    const u = size / 100, K = k / u, fy = feet / u;
    FIT[code] = { x0: head[0] * K, y0: head[1] * K + fy, x1: head[2] * K, y1: head[3] * K + fy, head: true };
    SPEC[code] = { size: size, box: { x0: box[0] * K, y0: box[1] * K + fy, x1: box[2] * K, y1: box[3] * K + fy }, loop: { frames: 8, fps: fps, loop: true, still: 0 }, handed: true, pen: cls || 'mob',
      paint: (g, S, anim, f) => { g.save(); g.translate(0, fy); g.scale(K, K); Beast.draw(g, kind, f / 8, cls === 'boss' ? cls : undefined); g.restore(); } };
  }
  beast('whiteear', 64, 'whiteear', 20, 1.45, [-21, -34, 20, 4], 9, 'mob', [-9, -37, 17, -11]);       // 狌狌 Whiteear
  beast('spurpig', 62, 'spurpig', 17, 1.5, [-16, -30, 28, 4], 8, 'mob', [-2, -26, 18, -6]);        // 狸力 Spurpig
  beast('oxfin', 62, 'oxfin', 16, 1.3, [-22, -39, 25, 4], 12, 'mob', [5, -29, 27, -7]);            // 鯥 Oxfin
  beast('woodsplit', 68, 'turtle', 12, 1.3, [-23, -20, 31, 4], 8, 'mob', [11, -22, 29, -4]);               // 旋龜 Woodsplit Turtle
  beast('backeye', 110, 'backeye', 34, 2.3, [-32, -34, 31, 5], 7, 'mob', [5, -30, 27, -8]);          // 猼訑 Backeye, the elite
  beast('floodmoan', 240, 'floodmoan', 60, 3.3, [-31, -59, 33, 8], 6, 'boss', [-16, -62, 16, -30]); // 長右 Floodmoan, the boss
  // 迷穀林 Wayglow Wood (block 3)
  beast('threehead', 62, 'threehead', 16, 1.3, [-19, -38, 25, 4], 9, 'mob', [4, -38, 24, -14]);          // 三首雞 Threehead
  beast('chick', 40, 'chick', 10, 1.15, [-8, -16, 10, 3], 10, 'mob', [-7, -16, 10, -2]);                // 小雞 a chick of Threehead's
  beast('gibbon', 62, 'gibbon', 20, 1.3, [-12, -38, 16, 4], 8, 'mob', [-4, -38, 11, -23]);             // 白猿 White Gibbon, walking
  beast('gibbonup', 70, 'gibbonUp', 26, 1.35, [-17, -40, 18, 5], 6, 'mob', [-6, -38, 9, -24]);         // 白猿 up its tree, throwing
  beast('clearmind', 60, 'clearmind', 16, 1.35, [-25, -36, 26, 3], 10, 'mob', [4, -26, 18, -12]);       // 灌灌 Clearmind Dove
  beast('onehorn', 80, 'onehorn', 22, 1.7, [-21, -30, 25, 4], 6, 'mob', [9, -30, 25, -8]);               // 兕 Onehorn
  beast('songstripe', 118, 'songstripe', 38, 2.25, [-29, -50, 36, 5], 9, 'mob', [11, -40, 30, -14]);     // 鹿蜀 Songstripe, the elite
  beast('foal', 50, 'foal', 12, 1.25, [-12, -23, 14, 3], 10, 'mob', [4, -23, 14, -12]);                  // 小馬 a foal of Songstripe's
  beast('oldglow', 250, 'oldglow', WAYGLOW.feet, WAYGLOW.k, [-34, -63, 34, 8], 6, 'boss', [-33, -62, 33, 2]); // 迷穀老樹 Old Wayglow, the boss
  SPEC.light = { size: 28, box: { x0: -50, y0: -50, x1: 50, y1: 50 }, loop: { frames: 8, fps: 6, loop: true, still: 0 }, pen: 'ui', paint: (g, S, anim, f, o) => paintLight(g, f / 8, clamp(o.tier | 0, 0, 2)), key: (o) => 't' + clamp(o.tier | 0, 0, 2) };
  SPEC.crate = { size: 62, box: { x0: -34, y0: -30, x1: 40, y1: 34 }, loop: { frames: 8, fps: 4, loop: true, still: 6 }, pen: 'mob', paint: (g, S, anim, f) => paintCrate(g, f / 8) };
  SPEC.gate = { size: 92, box: { x0: -86, y0: -120, x1: 88, y1: 16 }, loop: { frames: 1, fps: 1, loop: true, still: 0 }, pen: 'char', paint: (g, S, anim, f) => paintGate(g, f) };
  /** The library in the middle of the town (block 2), at its front edge's middle; one unit a world unit. */
  SPEC.library = { size: 100, box: { x0: -102, y0: -152, x1: 102, y1: 12 }, loop: { frames: 1, fps: 1, loop: true, still: 0 }, pen: 'char', paint: (g) => paintLibrary(g) };
  // the book (block 2): what each beast leaves (charm.<beast>), the rarity frames, the page-full seal
  for (const k in CHARM) ICON['charm.' + k] = penIcon(CHARM[k]);
  for (const r of [1, 2, 3, 4]) ICON['frame.' + r] = penIcon((g) => paintFrame(g, r));
  ICON['book.seal'] = penIcon(paintSeal);
  /** The top of the results: this mountain's page with its boss drawn on it (block 1: 招搖山 and 長右). */
  SPEC.page = { size: 160, box: { x0: -82, y0: -120, x1: 82, y1: 24 }, loop: { frames: 1, fps: 1, loop: true, still: 0 }, pen: 'ui', paint: (g) => paintPage(g) };

  function lookKey(code, look) {
    if (!look) return '';
    return (look.sex || '') + '.' + (look.face || '') + '.' + (look.hair || '') + '.' + (look.hairColor || '') + '.' + (look.skin || '');
  }

  const NONE = {};
  function frameOf(A, o) {
    if (o.frame != null) return mod(o.frame | 0, A.frames);
    if (o.still) return A.still || 0;
    if (A.loop) return mod(Math.floor((o.t || 0) * A.fps + (o.phase || 0) * A.frames), A.frames);
    return clamp(Math.floor((o.at || 0) * A.fps), 0, A.frames - 1);
  }

  // painting budget per screen frame: when many new pictures appear at once, only a few get painted
  // in one frame and the rest show a frame that is ready (see tick)
  let budgetMs = 0, spentMs = 0;
  const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();
  /** Call once at the start of each screen frame to limit painting to ms (0 = no limit). */
  function tick(ms) { budgetMs = ms == null ? 6 : ms; spentMs = 0; }

  /**
   * Paint ahead of time, so the first seconds of a run do not stutter: every frame of the codes
   * (all of a job's actions) at the current resolution. Spread it with ms per call; returns true when done.
   */
  const warmQueue = [];
  function warm(codes, ms, o) {
    if (codes) {
      warmQueue.length = 0;
      for (const code of codes) {
        if (borrowed(code) && PX()) { for (const fo of borrowedFrames(code)) warmQueue.push([code, fo, 'pixel']); continue; }
        const sp = SPEC[code]; if (!sp) continue;
        // a picture drawn with the pen faces left as a picture of its own (see prepare)
        for (const facing of sp.handed ? [1, -1] : [1]) {
          if (sp.anims) {
            // in the look and the gear the run will draw (the swordsman's pictures are kept apart by both)
            for (const anim in sp.anims) for (let f = 0; f < sp.anims[anim].frames; f++) warmQueue.push([code, { anim: anim, frame: f, look: o && o.look, gear: o && o.gear, facing: facing }]);
            if (sp.legs) for (const anim in sp.legs.anims) for (let f = 0; f < sp.legs.anims[anim].frames; f++) warmQueue.push([code, { anim: anim, frame: f, look: o && o.look, gear: o && o.gear, facing: facing }, 'legs']);
          } else if (code === 'light') { for (let tier = 0; tier < 3; tier++) for (let f = 0; f < sp.loop.frames; f++) warmQueue.push([code, { tier: tier, frame: f, facing: facing }]); }
          else for (let f = 0; f < sp.loop.frames; f++) warmQueue.push([code, { frame: f, facing: facing }]);
        }
      }
    }
    // paint each one for real: the frame budget would hand back a resting frame instead
    const end = now() + (ms == null ? 1e9 : ms), keep = budgetMs;
    budgetMs = 0;
    while (warmQueue.length && now() < end) { const job = warmQueue.shift(); if (job[2] === 'pixel') PX().sprite(job[0], job[1]); else prepare(job[0], job[1], job[2]); }
    budgetMs = keep;
    return warmQueue.length === 0;
  }

  function keyFor(code, sp, anim, f, size, res, o) {
    return code + '|' + (anim || '') + '|' + f + '|' + size + '|' + res.toFixed(3) + '|' + (sp.key ? sp.key(o) : '') + (o.flash ? '|f' : '') + (sp.handed && (o.facing || 1) < 0 ? '|L' : '');
  }
  // part: 'legs' for a figure whose legs are drawn apart (sp.legs); the rest of it is then the upper half
  function prepare(code, o, part) {
    const sp0 = SPEC[code]; if (!sp0) return null;
    const sp = part ? sp0[part] : sp0, name = part ? code + '~' + part : code;
    const size = o.size || sp0.size, u = size / 100, res = o.res || curRes;
    let anim = null, A = sp.loop;
    if (sp.anims) { anim = sp.anims[o.anim] ? o.anim : 'idle'; A = sp.anims[anim]; }
    const f = frameOf(A, o);
    const key = keyFor(name, sp, anim, f, size, res, o);
    let pic = cache.get(key);
    if (pic) { cache.delete(key); cache.set(key, pic); return pic; }
    if (budgetMs && spentMs > budgetMs) {
      // over budget: show the resting frame if it is ready, and paint this one in a later frame
      const fallback = cache.get(keyFor(name, sp, anim, A.still || 0, size, res, o));
      if (fallback) return fallback;
    }
    const t0 = now();
    const B0 = (A && A.box) || sp.box, left = sp.handed && (o.facing || 1) < 0, box = left ? { x0: -B0.x1, y0: B0.y0, x1: -B0.x0, y1: B0.y1 } : B0; // an anim may need more room (Whirlwind's turned frames)
    pic = picture(key, box, u, res, function (g) {
      const S = styleFor(u);
      if (left) g.scale(-1, 1);
      const own = withPen(res, sp0.pen || 'mob', () => sp.paint(g, S, anim, f, o, part || (sp0.legs ? 'body' : undefined)));
      finish(g, sp0.texture, sp0.alpha || 0, Math.max(o.flash ? 0.8 : 0, own || 0), sp0.pen ? IK.cream : null); // the pen's hit flash is its cream
    });
    pic.handed = !!sp.handed;
    spentMs += now() - t0;
    return pic;
  }

  // ---------------------------------------------------------------- 勒拿 Lerna: borrowed pixels
  // Lerna (block G1) is drawn in pixels only (world-map.md 7.1: new pictures go straight to pixels,
  // and art style M goes when P5 makes pixels the default), so with art style M its beasts and its
  // ground are pixel-art.js's (loaded after this file), and its beasts' small pictures their pixel
  // picture fitted to the square. Each beast is its Beckon Mountain twin in size, box and frames, as
  // pixel-art.js draws it (PixelArt.TWIN, the same table: test-palette checks they agree).
  const BORROW = Object.freeze({ crumbsnatcher: 'whiteear', naphare: 'spurpig', puffjaw: 'oxfin', sidestep: 'woodsplit', karkinos: 'backeye', hydra: 'floodmoan' });
  const borrowed = (code) => Object.prototype.hasOwnProperty.call(BORROW, code);
  const PX = () => (root.PixelArt && root.PixelArt.FEET ? root.PixelArt : null);
  /** The code whose size, box and frames a code has: its own, or a borrowed one's twin. */
  const specOf = (code) => SPEC[code] || (borrowed(code) ? SPEC[BORROW[code]] : null);
  /** Each frame a borrowed beast can show: both ways, lit by a hit or not, 九頭蛇 with each count of heads. */
  function borrowedFrames(code) {
    const out = [], A = specOf(code).loop;
    for (const facing of [1, -1]) for (const flash of [false, true]) for (const heads of code === 'hydra' ? [3, 5, 7, 9] : [0]) {
      for (let f = 0; f < A.frames; f++) out.push(heads ? { frame: f, facing: facing, flash: flash, heads: heads } : { frame: f, facing: facing, flash: flash });
    }
    return out;
  }
  /** A borrowed beast's small picture: its pixel picture at rest, the largest whole number of screen pixels an art pixel that fits. */
  function borrowedIcon(code, size, res) {
    const P = PX(), src = P && P.sprite(code, { frame: 0 });
    if (!src) return null;
    const px = Math.max(8, Math.round(size * res)), rim = Math.max(1, (size < 18 ? 1 : 1.25) * res), room = px - 2 * rim - 2;
    const n = Math.max(1, Math.floor(room / Math.max(src.width, src.height))), k = n * src.width > room || n * src.height > room ? room / Math.max(src.width, src.height) : n;
    const c = makeCanvas(px, px), g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const w = Math.round(src.width * k), h = Math.round(src.height * k);
    g.drawImage(src, Math.round((px - w) / 2), Math.round((px - h) / 2), w, h);
    addRim(c, rim);
    return { c: c, w: size, h: size };
  }

  /** Draw a thing standing at (x, y). See the top of the file for o. */
  function draw(ctx, code, x, y, o) {
    const sp = SPEC[code];
    if (!sp) { const P = borrowed(code) && PX(); return P ? P.draw(ctx, code, x, y, o || NONE) : false; }
    o = o || NONE;
    const size = o.size || sp.size, u = size / 100;
    if (o.me && sp.anims) meRing(ctx, x, y + (sp.handed ? 34 : 29) * u, 21 * u, o.t || 0);
    let dy = 0;
    if (sp.legs && !o.head) {
      // the legs first; under a cut or a hit they keep running (o.step: the running frame) and the
      // upper half rides on their hips
      const anim = sp.anims[o.anim] ? o.anim : 'idle', f = frameOf(sp.anims[anim], o);
      const run = o.step != null && !o.still && anim !== 'idle' && anim !== 'walk';
      const lo = run ? { anim: 'walk', frame: o.step, glow: sp.legs.glow(anim, f) } : { anim: anim, frame: f };
      // o.legFacing: the legs run one way while the upper half turns the other (the Archer shooting back as she runs)
      lo.facing = o.legFacing || o.facing; lo.look = o.look; lo.size = o.size; lo.res = o.res; lo.flash = o.flash;
      blit(ctx, prepare(code, lo, 'legs'), x, y, o);
      if (run) dy = (sp.legs.hips('walk', o.step, 'legs', o) - sp.legs.hips(anim, f, 'body', o)) * u;
    }
    blit(ctx, prepare(code, o), x, y + dy, o);
    return true;
  }
  function blit(ctx, pic, x, y, o) {
    if ((o.facing || 1) < 0 && !pic.handed) {
      ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1);
      ctx.drawImage(pic.c, pic.x0, pic.y0, pic.w, pic.h);
      ctx.restore();
    } else {
      ctx.drawImage(pic.c, x + pic.x0, y + pic.y0, pic.w, pic.h);
    }
  }

  const api = {
    CODES: Object.keys(SPEC),
    JOBS: Object.keys(JOBS),
    MONSTERS: ['whiteear', 'spurpig', 'oxfin', 'woodsplit', 'backeye', 'floodmoan', 'threehead', 'chick', 'gibbon', 'gibbonup', 'clearmind', 'onehorn', 'songstripe', 'foal', 'oldglow'].concat(Object.keys(BORROW)),
    /** 勒拿's beasts, drawn by pixel-art.js in either art, and the Beckon Mountain twin each one is the size of. */
    BORROW: BORROW,
    /** 迷穀 Old Wayglow's flowers as drawn, in game px from its point: test-palette checks them against Core.glowSpot. */
    wayglowSpot: wayglowSpot,
    SIZE: Object.keys(SPEC).concat(Object.keys(BORROW)).reduce(function (m, k) { m[k] = specOf(k).size; return m; }, {}),
    ANIMS: JOB_ANIMS,
    LOOKS: { sex: ['m', 'f'], face: ['round', 'smile', 'sharp'], hair: ['short', 'ponytail', 'bob'], hairColor: Object.keys(HAIRS), skin: Object.keys(SKINS) },
    jobLook: function (code) { return Object.assign({}, JOBS[code] && JOBS[code].look); },
    /** The picture's box around (x, y) in world units at a size: for culling and layout. */
    box: function (code, size) {
      const sp = specOf(code); if (!sp) return null;
      const u = (size || sp.size) / 100;
      return { x0: sp.box.x0 * u, y0: sp.box.y0 * u, x1: sp.box.x1 * u, y1: sp.box.y1 * u };
    },
    /** Game px a running frame of a code moves it at a size (look: its sex), so the feet stay put: the swordsman only. */
    stride: function (code, size, look) {
      const sp = SPEC[code]; if (!sp || !sp.legs) return null;
      return Inkman.STRIDE * ((size || sp.size) / 100) * Inkman.RIG[look && look.sex === 'f' ? 'f' : 'm'].k;
    },
    /** How many frames a code (and a job's anim) has, and its speed. */
    frames: function (code, anim) {
      const sp = specOf(code); if (!sp) return null;
      const A = sp.anims ? sp.anims[anim] || sp.anims.idle : sp.loop;
      return { frames: A.frames, fps: A.fps, loop: !!A.loop, hit: A.hit };
    },
    /** Art style M's inks, line widths and hatching (the pen's one palette; test-palette.mjs reads it). */
    PALETTE: PALETTE,
    /** The pen itself, for stage-art.js and job-art.js: one pen for every picture. */
    pen: { checkInks: (fn) => { badInk = fn || null; }, PALETTE: PALETTE, IK: IK, inkA: inkA, mixInk: mixInk, withPen: withPen, unitPx: unitPx, U: U, penLine: penLine, penLoop: penLoop, shp: shp, trace: trace,
      oval: oval, lump: lump, spline: spline, S2: S2, MK: MK, dryBrush: dryBrush, spark4: spark4, inkDot: inkDot, footShadow: footShadow, hash: hash, noise: noise },
    draw: draw, ground: ground, fx: fx, setRes: setRes, reset: reset,
    /** Small pictures: every ICON code, and the world codes fitted to a square. */
    ICONS: Object.keys(ICON),
    icon: icon, iconURL: iconURL, warmIcons: warmIcons, townFloor: townFloor, townWall: townWall,
    tick: tick, warm: warm,
    cacheBytes: function () { return cacheBytes; },
    /** Change the picture cache's size (MB); a review page that shows everything enlarged needs more. */
    cacheLimit: function (mb) { CACHE_MAX = Math.max(8, mb) * 1024 * 1024; },
  };
  if (root) root.WorldArt = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
