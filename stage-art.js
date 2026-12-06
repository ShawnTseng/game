/*
 * stage-art.js: stand-in pictures for the Fruit Grove and the guild's map (stages.md), all drawn
 * by code, until the new art style is picked; then the art session draws them again (or moves
 * them into world-art.js) and this file goes. Near town the monsters are cute and close to real
 * things (owner, 12/6): round, big-eyed, ink-lined like the storybook people, lit from the upper
 * right. The strong ones (elite, boss) look out in orange, as on the beach.
 *
 *   monsters  wailfruit wailet spitbloom vinesnake walnut, ripegiant (elite), eldertree (boss)
 *   ground    the grove's floor at night: StageArt.ground(ctx, x0, y0, w, h)
 *   effects   StageArt.fx: seed (a flower's shot), swell and lit (a flower about to spit), mark (where
 *             fruit lands), ripple (where a boss comes up), mound (a boss moving under the sand), aim
 *             (the line a vine snake whips along)
 *   map       StageArt.map: paper, town, place, fog, cloud, fire, path, glow, halo, frame, ring, beat (map.js lays
 *             them out; the town's gate breathes with the same glow, halo and beat, so whatever glows is a way to go)
 *
 * Use, as WorldArt: StageArt.setRes(r) device pixels per world unit; StageArt.draw(ctx, code, x, y, o)
 * stands the thing at (x, y), o: { t, phase, facing, flash, still, size }; StageArt.box(code, size);
 * StageArt.iconURL(code, px) a sticker for the page. Effects take t in seconds (0 holds them still).
 * Plain script, no DOM text; sets globalThis.StageArt.
 */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const INK = '#2a1a10';
  const PAPER = '#f7eedb';
  const DANGER = '#f08a2b';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mod = (a, n) => ((a % n) + n) % n;
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function canvas(w, h) {
    const c = root.document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  let curRes = 1;
  function setRes(r) { curRes = r > 0 ? Math.min(2, r) : 1; }

  // ---------------------------------------------------------------- drawing helpers (design units)

  function stroke(g, w, col) {
    g.lineWidth = w;
    g.strokeStyle = col || INK;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.stroke();
  }
  /** Light from the upper right inside a shape, a little shade at the lower left. */
  function light(g, path, x, y, r, lit, shade) {
    g.save();
    g.beginPath(); path(g); g.clip();
    let gr = g.createRadialGradient(x + r * 0.42, y - r * 0.5, r * 0.04, x + r * 0.3, y - r * 0.32, r * 1.05);
    gr.addColorStop(0, lit); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
    if (shade) {
      gr = g.createRadialGradient(x - r * 0.55, y + r * 0.75, r * 0.1, x - r * 0.35, y + r * 0.5, r * 1.15);
      gr.addColorStop(0, shade); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
    }
    g.restore();
  }
  /** Fill a shape, light it, then ink its edge. */
  function part(g, path, fill, w, x, y, r, lit, shade) {
    g.beginPath(); path(g); g.fillStyle = fill; g.fill();
    if (lit) light(g, path, x, y, r, lit, shade);
    g.beginPath(); path(g); stroke(g, w);
  }
  function shadow(g, x, y, rx, ry) {
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU);
    g.fillStyle = 'rgba(18,10,26,0.32)'; g.fill();
  }
  /** A round cute eye: ink with a paper glint; glow: the orange of the strong ones. */
  function eye(g, x, y, r, glow) {
    if (glow) {
      const gl = g.createRadialGradient(x, y, r * 0.3, x, y, r * 2.5);
      gl.addColorStop(0, 'rgba(240,138,43,0.75)'); gl.addColorStop(1, 'rgba(240,138,43,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(x, y, r * 2.5, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(x, y, r, r * 1.15, 0, 0, TAU); g.fillStyle = DANGER; g.fill(); stroke(g, r * 0.28);
      g.beginPath(); g.ellipse(x + r * 0.08, y + r * 0.12, r * 0.48, r * 0.62, 0, 0, TAU); g.fillStyle = INK; g.fill();
    } else {
      g.beginPath(); g.ellipse(x, y, r, r * 1.2, 0, 0, TAU); g.fillStyle = INK; g.fill();
    }
    g.fillStyle = PAPER;
    g.beginPath(); g.arc(x + r * 0.32, y - r * 0.42, r * 0.36, 0, TAU); g.fill();
    g.beginPath(); g.arc(x - r * 0.3, y + r * 0.45, r * 0.15, 0, TAU); g.fill();
  }
  function blush(g, x, y, rx) {
    g.beginPath(); g.ellipse(x, y, rx, rx * 0.55, 0, 0, TAU);
    g.fillStyle = 'rgba(255,140,170,0.45)'; g.fill();
  }
  function leaf(g, x, y, len, wid, a, col, w) {
    g.save(); g.translate(x, y); g.rotate(a);
    const path = (q) => { q.moveTo(0, 0); q.quadraticCurveTo(len * 0.5, -wid, len, 0); q.quadraticCurveTo(len * 0.5, wid, 0, 0); q.closePath(); };
    g.beginPath(); path(g); g.fillStyle = col; g.fill(); stroke(g, w);
    g.beginPath(); g.moveTo(len * 0.12, 0); g.lineTo(len * 0.78, 0); stroke(g, w * 0.55, 'rgba(42,26,16,0.55)');
    g.restore();
  }
  /** A line through points with soft corners (drawn twice: ink under, colour over). */
  function smoothPath(g, P) {
    g.moveTo(P[0].x, P[0].y);
    for (let i = 1; i < P.length - 1; i++) g.quadraticCurveTo(P[i].x, P[i].y, (P[i].x + P[i + 1].x) / 2, (P[i].y + P[i + 1].y) / 2);
    g.lineTo(P[P.length - 1].x, P[P.length - 1].y);
  }

  // ---------------------------------------------------------------- the grove's monsters
  // Each paints one frame (p 0..1 around its loop) standing at (0, 0), in design units: the thing
  // is about 100 across at size 100. S.lw: the ink line's width.

  /** Wailing fruit: a plum with a baby's face that cries; the halves (wailet) are smaller and paler. */
  function paintWailfruit(g, p, S, small) {
    const b = Math.sin(p * TAU), hop = Math.max(0, b);
    const R = small ? 30 : 34;
    shadow(g, 0, 36, R * (0.8 - hop * 0.12), 7);
    g.save();
    g.translate(0, 4 - hop * 7);
    g.scale(1 - 0.05 * b, 1 + 0.06 * b);
    const body = (q) => q.arc(0, 0, R, 0, TAU);
    if (!small) {
      g.beginPath(); g.moveTo(0, -R + 3); g.quadraticCurveTo(-2, -R - 6, 4, -R - 11); stroke(g, S.lw * 1.6, '#5b3a22');
    }
    part(g, body, small ? '#9a5cbb' : '#7b3f9b', S.lw, 0, 0, R, 'rgba(240,205,255,0.62)', 'rgba(36,8,52,0.38)');
    if (!small) leaf(g, 3, -R - 7, 17, 7, -0.35, '#6aa64a', S.lw * 0.8);
    else { leaf(g, 0, -R + 2, 11, 5, -1.1, '#7dbb58', S.lw * 0.7); }
    const ex = small ? 9.5 : 11.5, er = small ? 4.3 : 4.8;
    eye(g, -ex, -2, er);
    eye(g, ex, -2, er);
    blush(g, -ex - 8, 8, small ? 4.5 : 5.5);
    blush(g, ex + 8, 8, small ? 4.5 : 5.5);
    // crying: the mouth opens and closes
    const open = 0.5 + 0.5 * Math.sin(p * TAU * 2);
    g.beginPath(); g.ellipse(0, small ? 11 : 12, small ? 4.2 : 5.5, (small ? 2.4 : 3) + open * (small ? 2 : 3), 0, 0, TAU);
    g.fillStyle = '#3a1024'; g.fill(); stroke(g, S.lw * 0.7);
    g.restore();
  }

  /** Spitting flower: an orange flower with a round face; its little mouth spits seeds. */
  function paintSpitbloom(g, p, S) {
    const sway = Math.sin(p * TAU) * 0.12;
    shadow(g, 0, 36, 22, 6);
    const hx = sway * 28, hy = -14;
    g.beginPath(); g.moveTo(0, 34); g.quadraticCurveTo(-5, 12, hx, hy + 8);
    stroke(g, 7 + S.lw * 2); stroke(g, 7, '#4f8a3c');
    leaf(g, -2, 30, 18, 7, -2.7, '#5e9a46', S.lw * 0.8);
    leaf(g, 2, 27, 18, 7, -0.45, '#5e9a46', S.lw * 0.8);
    g.save(); g.translate(hx, hy); g.rotate(sway);
    const n = 7, petal = (q, a) => q.ellipse(Math.cos(a) * 19, Math.sin(a) * 19, 13, 8.5, a, 0, TAU);
    for (let i = 0; i < n; i++) { g.beginPath(); petal(g, (i / n) * TAU); stroke(g, S.lw * 2); }
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      g.beginPath(); petal(g, a); g.fillStyle = i % 2 ? '#ec8a3c' : '#f39a48'; g.fill();
      g.beginPath(); g.moveTo(Math.cos(a) * 9, Math.sin(a) * 9); g.lineTo(Math.cos(a) * 27, Math.sin(a) * 27); stroke(g, S.lw * 0.5, 'rgba(120,50,10,0.45)');
    }
    const disc = (q) => q.arc(0, 0, 15, 0, TAU);
    part(g, disc, '#f5cd52', S.lw, 0, 0, 15, 'rgba(255,250,220,0.7)', 'rgba(150,90,10,0.3)');
    eye(g, -5.6, -3.5, 3.1);
    eye(g, 5.6, -3.5, 3.1);
    g.beginPath(); g.arc(0, 6, 3.6, 0, TAU); g.fillStyle = '#5a2414'; g.fill(); stroke(g, S.lw * 0.6);
    g.restore();
  }

  /** Vine snake: a slender green snake with leaves along it and big eyes. */
  function paintVinesnake(g, p, S) {
    shadow(g, -6, 24, 40, 6);
    const P = [];
    for (let i = 0; i <= 10; i++) {
      const k = i / 10;
      P.push({ x: -46 + k * 72, y: 12 - k * 16 + Math.sin(k * 5.4 - p * TAU) * 8 * (1 - k * 0.55) });
    }
    g.beginPath(); smoothPath(g, P); stroke(g, 11 + S.lw * 2);
    g.beginPath(); smoothPath(g, P); stroke(g, 11, '#5f9a43');
    g.save(); g.translate(0, 2.6);
    g.beginPath(); smoothPath(g, P); stroke(g, 2.6, 'rgba(198,226,130,0.9)');
    g.restore();
    leaf(g, P[3].x, P[3].y - 4, 12, 5, -2.2, '#7fbf5a', S.lw * 0.7);
    leaf(g, P[6].x, P[6].y - 4, 11, 5, -1.0, '#7fbf5a', S.lw * 0.7);
    const hx = P[10].x + 6, hy = P[10].y - 2;
    const head = (q) => q.ellipse(hx, hy, 13, 10.5, -0.2, 0, TAU);
    part(g, head, '#79b456', S.lw, hx, hy, 12, 'rgba(235,255,210,0.6)', 'rgba(20,50,10,0.3)');
    eye(g, hx + 3, hy - 3.5, 4.4);
    if (mod(Math.floor(p * 8), 4) === 1) {
      g.beginPath(); g.moveTo(hx + 12, hy + 3); g.lineTo(hx + 19, hy + 4); g.lineTo(hx + 22, hy + 1);
      g.moveTo(hx + 19, hy + 4); g.lineTo(hx + 22, hy + 7); stroke(g, 2, '#ff7fa0');
    }
  }

  /** Walnut beetle: a beetle whose shell is a walnut, with a small dark head and feelers. */
  function paintWalnut(g, p, S) {
    shadow(g, 0, 30, 36, 7);
    for (let i = 0; i < 3; i++) {
      const x = -16 + i * 15, sw = Math.sin(p * TAU + i * 2.1) * 4;
      g.beginPath(); g.moveTo(x, 12); g.lineTo(x - 3 + sw, 22); g.lineTo(x - 6 + sw, 29); stroke(g, 3.4);
    }
    const shell = (q) => q.ellipse(-3, 3, 33, 25, 0, 0, TAU);
    part(g, shell, '#9b7349', S.lw, -3, 3, 30, 'rgba(255,236,200,0.55)', 'rgba(50,25,5,0.35)');
    g.beginPath(); g.moveTo(-35, 4); g.bezierCurveTo(-15, 0, 8, 6, 29, 2); stroke(g, S.lw * 0.9, 'rgba(42,26,16,0.75)');
    const r = rng(11);
    for (let i = 0; i < 7; i++) {
      const x = -26 + r() * 46, y = -14 + r() * 30, a = r() * TAU;
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * 5 + 3, y + Math.sin(a) * 5 - 3, x + Math.cos(a) * 9, y + Math.sin(a) * 9);
      stroke(g, S.lw * 0.6, 'rgba(42,26,16,0.45)');
    }
    const ant = mod(Math.floor(p * 8), 2) ? 1.5 : 0;
    g.beginPath(); g.moveTo(34, -3); g.quadraticCurveTo(40, -12, 46 + ant, -16); stroke(g, 2);
    g.beginPath(); g.moveTo(30, -4); g.quadraticCurveTo(31, -14, 36 - ant, -20); stroke(g, 2);
    const head = (q) => q.arc(32, 6, 11.5, 0, TAU);
    part(g, head, '#4b3526', S.lw, 32, 6, 11, 'rgba(255,220,190,0.35)');
    eye(g, 35.5, 3, 3.6);
    eye(g, 28, 3.5, 3.1);
  }

  /** Big ripe fruit (elite): a giant plum with a leafy crown, cross brows and orange eyes. */
  function paintRipegiant(g, p, S) {
    const b = Math.sin(p * TAU);
    shadow(g, 0, 42, 40, 9);
    g.save();
    g.translate(0, 2 - Math.max(0, b) * 4);
    g.rotate(b * 0.06);
    g.scale(1 + 0.03 * b, 1 - 0.03 * b);
    g.beginPath(); g.moveTo(0, -38); g.quadraticCurveTo(-3, -46, 3, -52); stroke(g, S.lw * 1.4, '#5b3a22');
    leaf(g, -2, -42, 22, 8, -2.5, '#5f9a43', S.lw * 0.8);
    leaf(g, 2, -42, 22, 8, -0.65, '#6aa64a', S.lw * 0.8);
    const body = (q) => q.arc(0, 0, 41, 0, TAU);
    part(g, body, '#6c2f8e', S.lw, 0, 0, 41, 'rgba(240,190,255,0.6)', 'rgba(30,5,40,0.45)');
    g.beginPath(); g.ellipse(17, -21, 8, 4.5, -0.6, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill();
    g.beginPath(); g.moveTo(-22, -13); g.lineTo(-8, -7); stroke(g, 3.6);
    g.beginPath(); g.moveTo(22, -13); g.lineTo(8, -7); stroke(g, 3.6);
    eye(g, -13, 0, 6, true);
    eye(g, 13, 0, 6, true);
    blush(g, -26, 11, 6);
    blush(g, 26, 11, 6);
    const open = 0.5 + 0.5 * Math.sin(p * TAU * 2);
    g.beginPath(); g.ellipse(0, 18, 10, 5 + open * 3, 0, 0, TAU); g.fillStyle = '#3a0f24'; g.fill(); stroke(g, S.lw * 0.8);
    g.beginPath(); g.ellipse(0, 21 + open * 1.5, 5, 2.4, 0, 0, TAU); g.fillStyle = '#ff8aa8'; g.fill();
    g.restore();
  }

  /** The Elder Tree (boss): an old fruit tree with a face in its trunk; its fruit glows a little. */
  const CANOPY = [[-34, -50, 22], [-13, -68, 26], [14, -68, 25], [35, -50, 21], [0, -48, 27], [-22, -38, 18], [23, -38, 18]];
  const FRUIT = [[-36, -54], [-18, -74], [6, -80], [26, -64], [40, -44], [-6, -58], [16, -46], [-28, -36]];
  function paintEldertree(g, p, S) {
    const sway = Math.sin(p * TAU) * 1.6;
    shadow(g, 0, 34, 54, 10);
    for (const [x1, y1, cx] of [[-46, 34, -30], [-24, 38, -16], [0, 40, 0], [24, 38, 16], [46, 34, 30]]) {
      g.beginPath(); g.moveTo(cx * 0.4, 26); g.quadraticCurveTo(cx, 28, x1, y1);
      stroke(g, 7 + S.lw * 2); stroke(g, 7, '#6b4a32');
    }
    const trunk = (q) => { q.moveTo(-20, 32); q.quadraticCurveTo(-27, 2, -15, -26); q.lineTo(15, -26); q.quadraticCurveTo(27, 2, 20, 32); q.closePath(); };
    part(g, trunk, '#7a5638', S.lw, 0, 0, 30, 'rgba(255,226,190,0.45)', 'rgba(40,20,5,0.4)');
    for (const x of [-12, 11]) { g.beginPath(); g.moveTo(x, -20); g.quadraticCurveTo(x + 3, 0, x - 1, 26); stroke(g, S.lw * 0.6, 'rgba(42,26,16,0.4)'); }
    g.beginPath(); g.moveTo(-15, -11); g.quadraticCurveTo(-8, -15, -2, -9); stroke(g, 3.4, '#4f6b47');
    g.beginPath(); g.moveTo(15, -11); g.quadraticCurveTo(8, -15, 2, -9); stroke(g, 3.4, '#4f6b47');
    eye(g, -8, -3, 4.4, true);
    eye(g, 8, -3, 4.4, true);
    g.beginPath(); g.ellipse(0, 12, 6.5, 4.6, 0, 0, TAU); g.fillStyle = '#2b1a10'; g.fill(); stroke(g, S.lw * 0.7);
    g.save(); g.translate(sway, 0);
    for (const [x, y, r] of CANOPY) { g.beginPath(); g.arc(x, y, r, 0, TAU); stroke(g, S.lw * 2); }
    for (const [x, y, r] of CANOPY) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = '#3e6e4c'; g.fill(); }
    for (const [x, y, r] of CANOPY) light(g, (q) => q.arc(x, y, r, 0, TAU), x, y, r, 'rgba(190,240,190,0.38)');
    const glow = 0.4 + 0.25 * Math.sin(p * TAU);
    for (const [x, y] of FRUIT) {
      const gl = g.createRadialGradient(x, y, 1, x, y, 9);
      gl.addColorStop(0, 'rgba(255,200,245,' + glow.toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,200,245,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill();
      g.beginPath(); g.arc(x, y, 4.3, 0, TAU); g.fillStyle = '#a35bd0'; g.fill(); stroke(g, S.lw * 0.5);
      g.beginPath(); g.arc(x + 1.4, y - 1.4, 1.2, 0, TAU); g.fillStyle = PAPER; g.fill();
    }
    g.restore();
  }

  // size: across in world units; box: the picture's edges in design units (the thing stands at 0, 0)
  const SPEC = {};
  function mob(code, size, box, paint, fps, flip) {
    SPEC[code] = { size: size, box: box, paint: paint, fps: fps, flip: flip !== false };
  }
  mob('wailfruit', 58, { x0: -44, y0: -56, x1: 44, y1: 46 }, (g, p, S) => paintWailfruit(g, p, S, false), 8);
  mob('wailet', 40, { x0: -40, y0: -46, x1: 40, y1: 46 }, (g, p, S) => paintWailfruit(g, p, S, true), 10);
  mob('spitbloom', 66, { x0: -48, y0: -50, x1: 48, y1: 44 }, paintSpitbloom, 6);
  mob('vinesnake', 64, { x0: -60, y0: -28, x1: 56, y1: 34 }, paintVinesnake, 10);
  mob('walnut', 68, { x0: -46, y0: -30, x1: 52, y1: 38 }, paintWalnut, 10);
  mob('ripegiant', 116, { x0: -54, y0: -62, x1: 54, y1: 54 }, paintRipegiant, 6);
  mob('eldertree', 220, { x0: -64, y0: -98, x1: 64, y1: 46 }, paintEldertree, 4, false);
  const BLOOM_HEAD = (-14 * SPEC.spitbloom.size) / 100; // a spitting flower's head, above the point it stands on

  // ---------------------------------------------------------------- the picture cache

  const cache = new Map();
  let cacheBytes = 0;
  const CACHE_MAX = 48 * 1024 * 1024;
  function lineFor(size) { return (size >= 100 ? 2.6 : 1.9) / (size / 100); }

  function picture(code, f, size, res, flash) {
    const sp = SPEC[code], u = size / 100, k = u * res;
    const key = code + '|' + f + '|' + size + '|' + res.toFixed(3) + (flash ? '|f' : '');
    let pic = cache.get(key);
    if (pic) { cache.delete(key); cache.set(key, pic); return pic; }
    const b = sp.box, w = Math.ceil((b.x1 - b.x0) * k), h = Math.ceil((b.y1 - b.y0) * k);
    const c = canvas(w, h), g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, -b.x0 * k, -b.y0 * k);
    sp.paint(g, f / 8, { lw: lineFor(size) });
    if (flash) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,255,255,0.78)';
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    }
    pic = { c: c, x0: b.x0 * u, y0: b.y0 * u, w: w / res, h: h / res };
    cache.set(key, pic);
    cacheBytes += w * h * 4;
    while (cacheBytes > CACHE_MAX && cache.size > 1) {
      const first = cache.keys().next().value, old = cache.get(first);
      cacheBytes -= old.c.width * old.c.height * 4;
      cache.delete(first);
    }
    return pic;
  }

  /** Stand a monster at (x, y). See the top of the file for o. */
  function draw(ctx, code, x, y, o) {
    const sp = SPEC[code];
    if (!sp) return false;
    o = o || {};
    const f = o.still ? 0 : mod(Math.floor((o.t || 0) * sp.fps + (o.phase || 0) * 8), 8);
    const pic = picture(code, f, o.size || sp.size, curRes, !!o.flash);
    if ((o.facing || 1) < 0 && sp.flip) {
      ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1);
      ctx.drawImage(pic.c, pic.x0, pic.y0, pic.w, pic.h);
      ctx.restore();
    } else {
      ctx.drawImage(pic.c, x + pic.x0, y + pic.y0, pic.w, pic.h);
    }
    return true;
  }

  function box(code, size) {
    const sp = SPEC[code];
    if (!sp) return null;
    const u = (size || sp.size) / 100;
    return { x0: sp.box.x0 * u, y0: sp.box.y0 * u, x1: sp.box.x1 * u, y1: sp.box.y1 * u };
  }

  /** A monster as a sticker px CSS pixels square for the page (a paper edge, like WorldArt's). */
  const urls = new Map();
  function iconURL(code, px, res) {
    const sp = SPEC[code];
    if (!sp || !root.document) return '';
    const r = res || Math.min(2, root.devicePixelRatio || 1);
    const key = code + '|' + px + '|' + r;
    if (urls.has(key)) return urls.get(key);
    const P = Math.max(8, Math.round(px * r)), b = sp.box, bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    const e = Math.max(1, 1.25 * r), k = (P - e * 2 - 2) / Math.max(bw, bh);
    const tmp = canvas(P, P), tg = tmp.getContext('2d');
    tg.setTransform(k, 0, 0, k, P / 2 - (b.x0 + bw / 2) * k, P / 2 - (b.y0 + bh / 2) * k);
    sp.paint(tg, 0, { lw: Math.max(1.3 * r / k, lineFor(sp.size) * 0.6) });
    const edge = canvas(P, P), eg = edge.getContext('2d');
    eg.drawImage(tmp, 0, 0);
    eg.globalCompositeOperation = 'source-in';
    eg.fillStyle = PAPER;
    eg.fillRect(0, 0, P, P);
    const c = canvas(P, P), g = c.getContext('2d');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.drawImage(edge, Math.cos(a) * e, Math.sin(a) * e); }
    g.drawImage(tmp, 0, 0);
    const url = c.toDataURL('image/png');
    urls.set(key, url);
    return url;
  }

  // ---------------------------------------------------------------- the grove's floor

  // Two tiles of different sizes laid over each other, so the floor never looks repeated: a
  // close one (moss, grass, leaves, petals, twigs) and a wide sparse one (roots, fallen fruit,
  // mushrooms, flowers). Both are tied to the world, so they move with you.
  const tiles = new Map();
  function tile(kind, size, res) {
    const key = kind + '|' + res.toFixed(3);
    let tl = tiles.get(key);
    if (tl) return tl;
    const c = canvas(size * res, size * res), g = c.getContext('2d');
    g.setTransform(res, 0, 0, res, 0, 0);
    // every mark is drawn again one tile over where it crosses an edge, so the tile has no seams
    const wrap = (x, y, reach, fn) => {
      for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
        const cx = x + dx, cy = y + dy;
        if (cx + reach < 0 || cx - reach > size || cy + reach < 0 || cy - reach > size) continue;
        fn(cx, cy);
      }
    };
    if (kind === 'near') paintNear(g, size, wrap); else paintFar(g, size, wrap);
    const pattern = g.createPattern(c, 'repeat');
    if (pattern.setTransform && root.DOMMatrix) pattern.setTransform(new root.DOMMatrix([1 / res, 0, 0, 1 / res, 0, 0]));
    tl = { c: c, pattern: pattern };
    tiles.set(key, tl);
    return tl;
  }

  function paintNear(g, S, wrap) {
    const r = rng(2026);
    g.fillStyle = '#4b4657';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) {
      const x = r() * S, y = r() * S, rad = 30 + r() * 70, moss = r() < 0.55;
      wrap(x, y, rad, (cx, cy) => {
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
        gr.addColorStop(0, moss ? 'rgba(78,98,74,0.55)' : 'rgba(36,30,46,0.5)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      });
    }
    for (let i = 0; i < 70; i++) {
      const x = r() * S, y = r() * S, n = 3 + Math.floor(r() * 3), lean = (r() - 0.5) * 6;
      wrap(x, y, 14, (cx, cy) => {
        g.beginPath();
        for (let j = 0; j < n; j++) { const dx = (j - n / 2) * 2.4; g.moveTo(cx + dx, cy); g.lineTo(cx + dx * 1.7 + lean, cy - 7 - (j % 2) * 3); }
        g.lineWidth = 1.5; g.strokeStyle = 'rgba(128,152,106,0.55)'; g.lineCap = 'round'; g.stroke();
      });
    }
    const LEAVES = ['#a8723c', '#8c5a34', '#c98a4a', '#b9799f'];
    for (let i = 0; i < 44; i++) {
      const x = r() * S, y = r() * S, a = r() * TAU, len = 7 + r() * 5, col = LEAVES[Math.floor(r() * LEAVES.length)];
      wrap(x, y, 14, (cx, cy) => {
        g.save(); g.translate(cx, cy); g.rotate(a);
        g.beginPath(); g.moveTo(-len, 0); g.quadraticCurveTo(0, -len * 0.45, len, 0); g.quadraticCurveTo(0, len * 0.45, -len, 0); g.closePath();
        g.globalAlpha = 0.85; g.fillStyle = col; g.fill();
        g.beginPath(); g.moveTo(-len * 0.8, 0); g.lineTo(len * 0.8, 0); g.lineWidth = 0.8; g.strokeStyle = 'rgba(42,26,16,0.5)'; g.stroke();
        g.restore();
      });
    }
    for (let i = 0; i < 22; i++) {
      const x = r() * S, y = r() * S, a = r() * TAU;
      wrap(x, y, 6, (cx, cy) => { g.beginPath(); g.ellipse(cx, cy, 3, 1.8, a, 0, TAU); g.fillStyle = 'rgba(232,170,200,0.7)'; g.fill(); });
    }
    for (let i = 0; i < 10; i++) {
      const x = r() * S, y = r() * S, a = r() * TAU, len = 12 + r() * 14;
      wrap(x, y, len + 4, (cx, cy) => {
        const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len;
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(ex, ey);
        g.moveTo(cx + (ex - cx) * 0.6, cy + (ey - cy) * 0.6); g.lineTo(cx + (ex - cx) * 0.6 + Math.cos(a + 0.7) * 6, cy + (ey - cy) * 0.6 + Math.sin(a + 0.7) * 6);
        g.lineWidth = 1.8; g.strokeStyle = 'rgba(40,28,22,0.6)'; g.lineCap = 'round'; g.stroke();
      });
    }
  }

  function paintFar(g, S, wrap) {
    const r = rng(611);
    for (let i = 0; i < 4; i++) {
      const x = r() * S, y = r() * S, a = r() * TAU, len = 120 + r() * 90, bend = (r() - 0.5) * 70;
      wrap(x, y, len + 30, (cx, cy) => {
        const ex = cx + Math.cos(a) * len, ey = cy + Math.sin(a) * len;
        const mx = (cx + ex) / 2 - Math.sin(a) * bend, my = (cy + ey) / 2 + Math.cos(a) * bend;
        g.lineCap = 'round';
        g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(mx, my, ex, ey);
        g.lineWidth = 17; g.strokeStyle = 'rgba(30,18,12,0.55)'; g.stroke();
        g.lineWidth = 13; g.strokeStyle = 'rgba(98,70,50,0.85)'; g.stroke();
        g.beginPath(); g.moveTo(cx, cy - 3); g.quadraticCurveTo(mx, my - 3, ex, ey - 3);
        g.lineWidth = 3; g.strokeStyle = 'rgba(170,132,96,0.5)'; g.stroke();
      });
    }
    for (let i = 0; i < 7; i++) {
      const x = r() * S, y = r() * S;
      wrap(x, y, 12, (cx, cy) => {
        g.beginPath(); g.ellipse(cx, cy + 5, 8, 3, 0, 0, TAU); g.fillStyle = 'rgba(18,10,26,0.3)'; g.fill();
        g.beginPath(); g.arc(cx, cy, 6, 0, TAU); g.fillStyle = '#7b3f9b'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = INK; g.stroke();
        g.beginPath(); g.arc(cx + 2, cy - 2, 1.6, 0, TAU); g.fillStyle = 'rgba(255,240,255,0.8)'; g.fill();
      });
    }
    for (let i = 0; i < 5; i++) {
      const x = r() * S, y = r() * S, n = 2 + Math.floor(r() * 2);
      wrap(x, y, 24, (cx, cy) => {
        for (let j = 0; j < n; j++) {
          const mx = cx + j * 9 - 6, my = cy + (j % 2) * 5, s = 1 - j * 0.2;
          g.beginPath(); g.rect(mx - 2 * s, my - 2, 4 * s, 7 * s); g.fillStyle = '#e8dcc2'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = INK; g.stroke();
          g.beginPath(); g.ellipse(mx, my - 3, 7 * s, 4.5 * s, 0, Math.PI, TAU); g.closePath(); g.fillStyle = '#efe2c8'; g.fill(); g.stroke();
          g.beginPath(); g.arc(mx - 2 * s, my - 5 * s, 1.1, 0, TAU); g.arc(mx + 2.5 * s, my - 4 * s, 0.9, 0, TAU); g.fillStyle = '#c98fae'; g.fill();
        }
      });
    }
    for (let i = 0; i < 4; i++) {
      const x = r() * S, y = r() * S;
      wrap(x, y, 30, (cx, cy) => {
        for (let j = 0; j < 5; j++) {
          const fx = cx + Math.cos(j * 2.4) * (8 + j * 3), fy = cy + Math.sin(j * 2.4) * (6 + j * 2);
          for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU; g.beginPath(); g.arc(fx + Math.cos(a) * 2.6, fy + Math.sin(a) * 2.6, 2.1, 0, TAU); g.fillStyle = 'rgba(244,226,236,0.85)'; g.fill(); }
          g.beginPath(); g.arc(fx, fy, 1.3, 0, TAU); g.fillStyle = '#f2c14e'; g.fill();
        }
      });
    }
  }

  /** The grove's floor under a world rectangle. */
  function ground(ctx, x0, y0, w, h) {
    const res = curRes;
    ctx.fillStyle = tile('near', 420, res).pattern;
    ctx.fillRect(x0, y0, w, h);
    ctx.fillStyle = tile('far', 1130, res).pattern;
    ctx.fillRect(x0, y0, w, h);
  }

  // ---------------------------------------------------------------- effects (drawn live, world units)
  // Whatever can hurt you is orange with a dark edge, turning dashes and points or waves: never
  // colour alone (owner is red-green colour-blind).

  function dangerRing(ctx, r, t) {
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
    ctx.lineWidth = 5.5; ctx.strokeStyle = 'rgba(30,14,4,0.5)'; ctx.stroke();
    ctx.setLineDash([10, 7]); ctx.lineDashOffset = -t * 30;
    ctx.lineWidth = 3; ctx.strokeStyle = DANGER; ctx.stroke();
    ctx.setLineDash([]);
  }
  function fillUp(ctx, r, k) {
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = 'rgba(240,138,43,0.12)'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, r * clamp(k, 0, 1), 0, TAU); ctx.fillStyle = 'rgba(240,138,43,0.26)'; ctx.fill();
  }

  const fx = {
    /** A flower's seed flying at angle a: a pointed seed with a pale edge and a little orange glow. */
    seed: function (ctx, x, y, a, r) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      const gl = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2.4);
      gl.addColorStop(0, 'rgba(240,138,43,0.45)'); gl.addColorStop(1, 'rgba(240,138,43,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, r * 2.4, 0, TAU); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 2, 0);
      ctx.bezierCurveTo(r * 0.9, -r * 1.15, -r * 1.3, -r * 0.95, -r * 1.05, 0);
      ctx.bezierCurveTo(-r * 1.3, r * 0.95, r * 0.9, r * 1.15, r * 2, 0);
      ctx.closePath();
      ctx.fillStyle = '#5a3a22'; ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = PAPER; ctx.stroke();
      ctx.beginPath(); ctx.arc(r * 0.3, -r * 0.35, r * 0.28, 0, TAU); ctx.fillStyle = 'rgba(255,240,220,0.75)'; ctx.fill();
      ctx.restore();
    },
    /** Where thrown fruit will land: a turning dashed ring with points, filling in until it lands (k 0..1). */
    mark: function (ctx, x, y, r, k, t) {
      ctx.save(); ctx.translate(x, y);
      fillUp(ctx, r, k);
      dangerRing(ctx, r, t);
      const n = 8, rot = t * 0.8;
      ctx.fillStyle = DANGER; ctx.strokeStyle = 'rgba(30,14,4,0.65)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * TAU, c = Math.cos(a), s = Math.sin(a);
        ctx.beginPath();
        ctx.moveTo(c * (r + 10), s * (r + 10));
        ctx.lineTo(c * r - s * 5, s * r + c * 5);
        ctx.lineTo(c * r + s * 5, s * r - c * 5);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      const sh = 4 + 16 * clamp(k, 0, 1);
      ctx.beginPath(); ctx.ellipse(0, 0, sh, sh * 0.45, 0, 0, TAU);
      ctx.fillStyle = 'rgba(30,10,40,' + (0.2 + 0.3 * clamp(k, 0, 1)).toFixed(3) + ')'; ctx.fill();
      ctx.restore();
    },
    /** Where a boss will come up from under the sand: rings spreading inside a turning wavy edge. */
    ripple: function (ctx, x, y, r, k, t) {
      ctx.save(); ctx.translate(x, y);
      fillUp(ctx, r, k);
      for (let i = 0; i < 3; i++) {
        const q = mod(t * 0.9 + i / 3, 1);
        ctx.beginPath(); ctx.arc(0, 0, r * q, 0, TAU);
        ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(240,138,43,' + (0.75 * (1 - q)).toFixed(3) + ')'; ctx.stroke();
      }
      dangerRing(ctx, r, t);
      const n = 12, rot = -t * 0.6;
      ctx.lineWidth = 3; ctx.strokeStyle = DANGER;
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * TAU;
        ctx.beginPath(); ctx.arc(Math.cos(a) * (r + 3), Math.sin(a) * (r + 3), 5, a - 1.3, a + 1.3); ctx.stroke();
      }
      ctx.restore();
    },
    /** A boss moving under the sand: a fin and a bulge with sand rings around it. */
    mound: function (ctx, x, y, r, t) {
      ctx.save(); ctx.translate(x, y);
      for (let i = 0; i < 2; i++) {
        const q = mod(t * 1.2 + i / 2, 1);
        ctx.beginPath(); ctx.ellipse(0, 0, r * (0.5 + 0.6 * q), r * (0.2 + 0.25 * q), 0, 0, TAU);
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(40,30,20,' + (0.55 * (1 - q)).toFixed(3) + ')'; ctx.stroke();
      }
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.5, r * 0.2, 0, Math.PI, TAU); ctx.closePath();
      ctx.fillStyle = '#a7a292'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(42,26,16,0.7)'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.12, -r * 0.12); ctx.quadraticCurveTo(r * 0.02, -r * 0.5, r * 0.2, -r * 0.42); ctx.lineTo(r * 0.14, -r * 0.12); ctx.closePath();
      ctx.fillStyle = '#1b2131'; ctx.fill(); ctx.strokeStyle = DANGER; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    },
    /**
     * Behind a flower about to spit, round its head: an orange glow growing with k (0..1); lit, the
     * moment before the seed, a wider pale burst. Drawn where the flower stands, in its own scale.
     */
    swell: function (ctx, x, y, k, lit) {
      const q = clamp(k, 0, 1), r = lit ? 48 : 30 + 14 * q;
      ctx.save(); ctx.translate(x, y + BLOOM_HEAD);
      const gl = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r);
      if (lit) {
        gl.addColorStop(0, 'rgba(255,252,234,0.95)'); gl.addColorStop(0.6, 'rgba(255,226,130,0.6)'); gl.addColorStop(1, 'rgba(255,226,130,0)');
      } else {
        gl.addColorStop(0, 'rgba(240,138,43,' + (0.25 + 0.4 * q).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(240,138,43,0)');
      }
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.restore();
    },
    /** Over a lit flower: light added on its head, so it flashes bright and keeps its own colours. */
    lit: function (ctx, x, y) {
      ctx.save(); ctx.translate(x, y + BLOOM_HEAD);
      ctx.globalCompositeOperation = 'lighter';
      const gl = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
      gl.addColorStop(0, 'rgba(255,240,200,0.5)'); gl.addColorStop(1, 'rgba(255,240,200,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 30, 0, TAU); ctx.fill();
      ctx.restore();
    },
    /** The line a vine snake will whip along: moving orange dashes and a point at the end (k 0..1 aiming). */
    aim: function (ctx, x, y, ux, uy, len, k, t) {
      const x1 = x + ux * len, y1 = y + uy * len;
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.65 * clamp(k, 0, 1);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x1, y1);
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(30,14,4,0.45)'; ctx.stroke();
      ctx.setLineDash([12, 9]); ctx.lineDashOffset = -t * 60;
      ctx.lineWidth = 3.5; ctx.strokeStyle = DANGER; ctx.stroke();
      ctx.setLineDash([]);
      const px = -uy, py = ux;
      ctx.beginPath(); ctx.moveTo(x1 + ux * 13, y1 + uy * 13); ctx.lineTo(x1 + px * 8, y1 + py * 8); ctx.lineTo(x1 - px * 8, y1 - py * 8); ctx.closePath();
      ctx.fillStyle = DANGER; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(30,14,4,0.7)'; ctx.stroke();
      ctx.restore();
    },
  };

  // ---------------------------------------------------------------- the guild's map
  // An old map on yellowed paper: the town at the bottom, the places over it, fog over what
  // nobody has seen. s: a place's size in CSS pixels. Places: 'open' (seen, nobody made it to
  // dawn there: dashed ink, a cold stone bowl) or 'lit' (drawn in colour, a fire in its bowl).

  const PULSE = 2.4; // seconds for a glow to go bright and back
  const map = {
    paper: function (ctx, w, h) {
      const gr = ctx.createRadialGradient(w * 0.5, h * 0.58, Math.min(w, h) * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
      gr.addColorStop(0, '#efe3c6'); gr.addColorStop(0.7, '#dcc9a0'); gr.addColorStop(1, '#b4956a');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      const r = rng(77);
      for (let i = 0; i < 16; i++) {
        const x = r() * w, y = r() * h, rad = 20 + r() * Math.min(w, h) * 0.12;
        const st = ctx.createRadialGradient(x, y, 0, x, y, rad);
        st.addColorStop(0, 'rgba(150,108,58,0.1)'); st.addColorStop(1, 'rgba(150,108,58,0)');
        ctx.fillStyle = st; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    },
    /** The town: a ring of stakes, a few roofs, the stone gate at the top, the altar in the middle. */
    town: function (ctx, x, y, s) {
      const R = s * 0.5;
      ctx.save(); ctx.translate(x, y);
      ctx.beginPath(); ctx.ellipse(0, 0, R * 1.08, R * 0.74, 0, 0, TAU); ctx.fillStyle = 'rgba(138,160,104,0.35)'; ctx.fill();
      const ink = Math.max(1.2, s / 70);
      const houses = [[-0.5, 0.06, '#c46a3c'], [0.46, -0.02, '#5b78b8'], [-0.14, 0.36, '#5b78b8'], [0.3, 0.38, '#c46a3c'], [-0.42, -0.34, '#a8743f']];
      for (const [hx, hy, roof] of houses) {
        const X = hx * R, Y = hy * R, W = R * 0.24;
        ctx.beginPath(); ctx.rect(X - W / 2, Y - W * 0.35, W, W * 0.7); ctx.fillStyle = '#efe2c8'; ctx.fill(); ctx.lineWidth = ink; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(X - W * 0.66, Y - W * 0.3); ctx.lineTo(X, Y - W * 0.86); ctx.lineTo(X + W * 0.66, Y - W * 0.3); ctx.closePath();
        ctx.fillStyle = roof; ctx.fill(); ctx.stroke();
      }
      ctx.beginPath(); ctx.ellipse(0, -R * 0.04, R * 0.15, R * 0.1, 0, 0, TAU); ctx.fillStyle = '#a9a294'; ctx.fill(); ctx.lineWidth = ink; ctx.strokeStyle = INK; ctx.stroke();
      const n = 30;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i / n) * TAU;
        if (Math.abs(mod(a + Math.PI / 2 + Math.PI, TAU) - Math.PI) < 0.32) continue; // the gate
        const px = Math.cos(a) * R, py = Math.sin(a) * R * 0.7, ph = R * 0.13;
        ctx.beginPath(); ctx.rect(px - ph * 0.22, py - ph, ph * 0.44, ph); ctx.fillStyle = '#8a6440'; ctx.fill(); ctx.lineWidth = ink * 0.8; ctx.stroke();
      }
      const gy = -R * 0.7, gw = R * 0.22, gh = R * 0.26;
      ctx.beginPath();
      ctx.moveTo(-gw, gy + gh * 0.4); ctx.lineTo(-gw, gy - gh * 0.3); ctx.arc(0, gy - gh * 0.3, gw, Math.PI, TAU); ctx.lineTo(gw, gy + gh * 0.4);
      ctx.lineTo(gw * 0.55, gy + gh * 0.4); ctx.lineTo(gw * 0.55, gy - gh * 0.3); ctx.arc(0, gy - gh * 0.3, gw * 0.55, TAU, Math.PI, true); ctx.lineTo(-gw * 0.55, gy + gh * 0.4);
      ctx.closePath(); ctx.fillStyle = '#b9b2a2'; ctx.fill(); ctx.lineWidth = ink; ctx.strokeStyle = INK; ctx.stroke();
      ctx.restore();
      return { gateX: x, gateY: y + gy - gh * 0.3 };
    },
    /** A place: 'open' in dashed ink, 'lit' in colour. */
    place: function (ctx, id, x, y, s, look) {
      const lit = look === 'lit', ink = Math.max(1.4, s / 60);
      ctx.save(); ctx.translate(x, y);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (!lit) ctx.setLineDash([ink * 4, ink * 3]);
      if (id === 'beach') {
        const sand = (q) => { q.moveTo(-0.52 * s, 0.2 * s); q.bezierCurveTo(-0.5 * s, -0.25 * s, -0.1 * s, -0.42 * s, 0.22 * s, -0.36 * s); q.bezierCurveTo(0.42 * s, -0.3 * s, 0.3 * s, 0.05 * s, 0.12 * s, 0.26 * s); q.bezierCurveTo(-0.05 * s, 0.4 * s, -0.48 * s, 0.4 * s, -0.52 * s, 0.2 * s); q.closePath(); };
        const sea = (q) => { q.moveTo(0.22 * s, -0.36 * s); q.bezierCurveTo(0.42 * s, -0.3 * s, 0.3 * s, 0.05 * s, 0.12 * s, 0.26 * s); q.lineTo(0.5 * s, 0.3 * s); q.lineTo(0.55 * s, -0.42 * s); q.closePath(); };
        if (lit) { ctx.beginPath(); sea(ctx); ctx.fillStyle = '#86aac6'; ctx.fill(); }
        ctx.beginPath(); sand(ctx); ctx.fillStyle = lit ? '#e6d29c' : 'rgba(230,210,156,0.25)'; ctx.fill();
        ctx.lineWidth = ink; ctx.strokeStyle = INK; ctx.stroke();
        for (let i = 0; i < 3; i++) {
          const wy = -0.25 * s + i * 0.18 * s;
          ctx.beginPath(); ctx.moveTo(0.33 * s, wy); ctx.quadraticCurveTo(0.39 * s, wy - 0.04 * s, 0.45 * s, wy);
          ctx.lineWidth = ink * 0.8; ctx.strokeStyle = lit ? '#f4f8ff' : 'rgba(42,26,16,0.55)'; ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(-0.32 * s, 0.02 * s); ctx.quadraticCurveTo(-0.12 * s, -0.08 * s, 0.08 * s, 0.0);
        for (let i = 0; i < 4; i++) {
          const bx = -0.26 * s + i * 0.09 * s, by = -0.02 * s - i * 0.015 * s;
          ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx - 0.06 * s, by + 0.08 * s, bx - 0.02 * s, by + 0.15 * s);
        }
        ctx.lineWidth = ink * (lit ? 2.6 : 1.4); ctx.strokeStyle = INK; ctx.stroke();
        if (lit) { ctx.lineWidth = ink * 1.2; ctx.strokeStyle = '#f7f0de'; ctx.stroke(); }
      } else {
        const trees = [[-0.28, 0.08, 0.17], [-0.05, -0.12, 0.2], [0.22, 0.0, 0.18], [0.02, 0.2, 0.16], [0.3, -0.24, 0.13]];
        for (const [tx, ty, tr] of trees) {
          ctx.beginPath(); ctx.arc(tx * s, ty * s, tr * s, 0, TAU);
          ctx.fillStyle = lit ? '#5d8a5a' : 'rgba(93,138,90,0.18)'; ctx.fill();
          ctx.lineWidth = ink; ctx.strokeStyle = INK; ctx.stroke();
          if (lit) {
            for (let k = 0; k < 3; k++) {
              const a = k * 2.1 + tx * 9;
              ctx.beginPath(); ctx.arc(tx * s + Math.cos(a) * tr * s * 0.5, ty * s + Math.sin(a) * tr * s * 0.5, s * 0.025, 0, TAU);
              ctx.fillStyle = k % 2 ? '#f0a040' : '#9b5cc4'; ctx.fill();
            }
          }
        }
      }
      ctx.restore();
    },
    /** A cloud of fog over a place nobody can reach yet; dx shakes it when pressed. */
    cloud: function (ctx, x, y, s, dx) {
      ctx.save(); ctx.translate(x + (dx || 0), y);
      for (const [cx, cy, cr] of [[-0.3, 0.05, 0.28], [0, -0.1, 0.34], [0.3, 0.04, 0.27], [0.05, 0.16, 0.3]]) {
        const gr = ctx.createRadialGradient(cx * s, cy * s, 0, cx * s, cy * s, cr * s);
        gr.addColorStop(0, 'rgba(250,248,242,0.95)'); gr.addColorStop(0.6, 'rgba(244,240,230,0.75)'); gr.addColorStop(1, 'rgba(244,240,230,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx * s, cy * s, cr * s, 0, TAU); ctx.fill();
      }
      ctx.restore();
    },
    /**
     * Fog over everything above the town (down to top) but the holes (the places that can be
     * seen): a layer w x h CSS pixels at res device pixels each, made once and drawn every frame.
     */
    fog: function (w, h, res, top, holes) {
      const layer = canvas(w * res, h * res), g = layer.getContext('2d');
      g.setTransform(res, 0, 0, res, 0, 0);
      const gr = g.createLinearGradient(0, 0, 0, top);
      gr.addColorStop(0, 'rgba(244,241,233,0.97)'); gr.addColorStop(0.8, 'rgba(244,241,233,0.9)'); gr.addColorStop(1, 'rgba(244,241,233,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, top);
      const r = rng(5);
      for (let i = 0; i < 40; i++) {
        const x = r() * w, y = r() * top * 0.95, rad = (0.05 + r() * 0.1) * Math.max(w, h);
        const cg = g.createRadialGradient(x, y, 0, x, y, rad);
        cg.addColorStop(0, 'rgba(255,253,248,0.5)'); cg.addColorStop(1, 'rgba(255,253,248,0)');
        g.fillStyle = cg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      g.globalCompositeOperation = 'destination-out';
      for (const hl of holes) {
        const hg = g.createRadialGradient(hl.x, hl.y, hl.r * 0.55, hl.x, hl.y, hl.r);
        hg.addColorStop(0, 'rgba(0,0,0,1)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = hg; g.fillRect(hl.x - hl.r, hl.y - hl.r, hl.r * 2, hl.r * 2);
      }
      return layer;
    },
    /** The stone bowl by a place: cold, or with its fire (t flickers it; 0 holds it still). */
    fire: function (ctx, x, y, s, lit, t) {
      const ink = Math.max(1.2, s / 70), R = s * 0.11;
      ctx.save(); ctx.translate(x, y);
      if (lit) {
        const gl = ctx.createRadialGradient(0, -R * 0.6, R * 0.2, 0, -R * 0.6, R * 2.6);
        gl.addColorStop(0, 'rgba(255,190,90,0.55)'); gl.addColorStop(1, 'rgba(255,190,90,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, -R * 0.6, R * 2.6, 0, TAU); ctx.fill();
        const f = 1 + 0.08 * Math.sin(t * 9) + 0.05 * Math.sin(t * 23);
        ctx.save(); ctx.translate(0, -R * 0.2); ctx.scale(1, f);
        ctx.beginPath(); ctx.moveTo(0, -R * 1.9); ctx.bezierCurveTo(R * 0.9, -R * 0.9, R * 0.85, 0, 0, 0); ctx.bezierCurveTo(-R * 0.85, 0, -R * 0.9, -R * 0.9, 0, -R * 1.9); ctx.closePath();
        ctx.fillStyle = '#f39a3a'; ctx.fill(); ctx.lineWidth = ink; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, -R * 1.1); ctx.bezierCurveTo(R * 0.45, -R * 0.5, R * 0.4, 0, 0, 0); ctx.bezierCurveTo(-R * 0.4, 0, -R * 0.45, -R * 0.5, 0, -R * 1.1); ctx.closePath();
        ctx.fillStyle = '#ffe07a'; ctx.fill();
        ctx.restore();
      }
      ctx.beginPath(); ctx.moveTo(-R, -R * 0.1); ctx.quadraticCurveTo(-R * 0.9, R * 0.75, 0, R * 0.75); ctx.quadraticCurveTo(R * 0.9, R * 0.75, R, -R * 0.1); ctx.closePath();
      ctx.fillStyle = '#a9a294'; ctx.fill(); ctx.lineWidth = ink; ctx.strokeStyle = INK; ctx.setLineDash([]); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -R * 0.1, R, R * 0.28, 0, 0, TAU); ctx.fillStyle = lit ? '#5a3a22' : '#8f897b'; ctx.fill(); ctx.stroke();
      ctx.restore();
    },
    /** The dashed way from the town's gate to the chosen place (t moves the dashes; 0 holds them). */
    path: function (ctx, x0, y0, x1, y1, s, t) {
      const mx = (x0 + x1) / 2 + (y1 - y0) * 0.12, my = (y0 + y1) / 2 - (x1 - x0) * 0.12;
      ctx.save();
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1);
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2.5, s / 40); ctx.strokeStyle = 'rgba(42,26,16,0.8)';
      ctx.setLineDash([Math.max(6, s / 16), Math.max(6, s / 18)]); ctx.lineDashOffset = -t * 24;
      ctx.stroke();
      ctx.restore();
    },
    /**
     * Light behind a place you can go to: a pale wash, brighter and a little wider as k goes from
     * 0 to 1 (map.js breathes it slowly; the chosen place stays at 1).
     */
    glow: function (ctx, x, y, s, k) {
      const r = s * (0.6 + 0.1 * k);
      const gl = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
      gl.addColorStop(0, 'rgba(255,253,240,' + (0.55 + 0.4 * k).toFixed(3) + ')');
      gl.addColorStop(0.6, 'rgba(255,240,190,' + (0.3 + 0.35 * k).toFixed(3) + ')');
      gl.addColorStop(1, 'rgba(255,232,160,0)');
      ctx.save(); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
    },
    /**
     * A soft band of light around a place you can go to, over the fog's edge and clear of its
     * picture: pale gold, brighter and a little wider as k goes from 0 to 1.
     */
    halo: function (ctx, x, y, s, k) {
      const r = s * (0.54 + 0.12 * k), w = s * 0.14;
      const gr = ctx.createRadialGradient(x, y, r - w, x, y, r + w);
      gr.addColorStop(0, 'rgba(255,226,140,0)');
      gr.addColorStop(0.5, 'rgba(255,247,208,' + (0.1 + 0.85 * k).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,226,140,0)');
      ctx.save(); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r + w, 0, TAU); ctx.fill(); ctx.restore();
    },
    /**
     * How bright a breathing light is t seconds in: 0, up to 1 and back every PULSE seconds. The
     * map's places and the town's gate breathe with it, so the light reads the same everywhere.
     */
    beat: function (t) {
      return 0.5 - 0.5 * Math.cos((t / PULSE) * TAU);
    },
    /** With reduced motion, a place you can go to is framed instead: a bright band edged in ink. */
    frame: function (ctx, x, y, s) {
      ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, s * 0.6, s * 0.5, 0, 0, TAU);
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(42,26,16,0.75)'; ctx.stroke();
      ctx.lineWidth = 4; ctx.strokeStyle = '#fff3c4'; ctx.stroke();
      ctx.restore();
    },
    /** The chosen place: a slowly turning dashed ring (blue on a paper edge, so it reads on the map). */
    ring: function (ctx, x, y, r, t) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.5);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU);
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,250,236,0.9)'; ctx.stroke();
      ctx.setLineDash([14, 9]); ctx.lineWidth = 4; ctx.strokeStyle = '#2f56c8'; ctx.stroke();
      ctx.restore();
    },
  };

  const api = {
    MONSTERS: Object.keys(SPEC),
    SIZE: Object.keys(SPEC).reduce(function (m, k) { m[k] = SPEC[k].size; return m; }, {}),
    draw: draw, box: box, iconURL: iconURL, ground: ground, fx: fx, map: map, setRes: setRes,
    reset: function () { cache.clear(); cacheBytes = 0; tiles.clear(); },
    cacheBytes: function () { return cacheBytes; },
  };
  if (root) root.StageArt = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
