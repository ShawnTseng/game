/*
 * world-art.js: the new world's pictures, all drawn by code (owner, 12/6: "可以，開始換").
 *
 *   jobs      pioneer lookout stargazer lamplighter dancer: seen from above at a slant, so the face and
 *             the clothes show; picture-book people about 4 heads tall (12/6), men and women;
 *             each holds its own weapon (the dancer, 12/6 evening: a folding fan and a shawl)
 *   monsters  the first night's cute, real animals in the people's picture-book style (12/6):
 *             snakelet the little penguin, lacedragon the frilled lizard, flyfish, crab the castle
 *             crab, serpent the big penguin (elite), islandfish the island-back whale (boss); the
 *             elite and the boss look out in orange
 *   pickups   light (the XP a monster leaves; tier 0 to 2), crate (driftwood, from an elite)
 *   harbour   lighthouse ship (the opening's)
 *   town      gate (the way out: an old stone arch in the wall), house, fence (the wall's stakes)
 *   ground    the first night's beach, foggy sand: WorldArt.ground; the town's plaza: townFloor,
 *             townWall; the opening's quay: quay, quayEdge
 *   effects   WorldArt.fx: the four jobs' attacks and the boss's shot (drawn live)
 *   small     every attack, boost, crate prize, skill slot, card number and job, the settings cog, the bag, each
 *             piece of gear by itself and the slots' grey outlines, the sack an elite or the boss
 *             leaves (WorldArt.ICONS), and the
 *             world codes, as stickers 14 to 46 CSS px square: WorldArt.icon, iconURL
 *   opening   five pictures when a character is made (world-full.md): the old map in a bookshop at
 *             night, the touch, the ink drawing you, Fog Harbor and your job's master, the blank
 *             rising at night: WorldArt.opening (the game times them and writes the one line)
 *
 * Use (world units = CSS px at zoom 1; codes are the game's):
 *   WorldArt.setRes(r)                  device pixels per world unit (dpr * zoom), when it changes
 *   WorldArt.draw(ctx, code, x, y, o)   the thing standing at (x, y), the same point the old emoji
 *                                       sprites were centred on; o is optional:
 *     size   box in world units (default WorldArt.SIZE[code])
 *     t      seconds, for looping motion; phase 0..1 to keep a crowd out of step
 *     facing 1 right (default) or -1 left
 *     anim   jobs: 'idle' 'walk' 'attack' 'hurt'; at = seconds since attack or hurt began
 *     flash  white hit flash          tier  light: 0 small, 1, 2 big
 *     look   jobs: { sex, face, hair, hairColor, skin } (char.js names; sex m or f, else the job's own)
 *     gear   jobs: { hand, body, head }, the look of each piece it has on (items.js BASES), or null
 *     head   jobs: true = the head alone, bare (the character maker's look choices)
 *     elder  jobs: the job's old master instead (own hair, beard, a stoop; the pioneer's scratched shield)
 *     nod    jobs: 1 head bowed, 2 bowed with eyes shut (the master's nod)
 *     lines  jobs: ink lines on paper only, no colour (the opening's drawing)
 *     unarmed jobs: without the weapon (the opening, before the ink draws it)
 *     still  reduced motion: the clearest frame, no movement
 *     frame  a fixed frame number (sheets and tests)
 *   WorldArt.ground(ctx, x0, y0, w, h)  the beach under a world rectangle (the view)
 *   WorldArt.beam(ctx, x0, y0, w, h, t) the lighthouse light sweeping past now and then (after ground)
 *   WorldArt.fog(ctx, x0, y0, w, h, t)  drifting fog (after ground; optional)
 *   WorldArt.night(ctx, w, h)           darker toward the screen's edges (screen space, last)
 *   o.me = true                         a warm pool of light under your own character
 *   WorldArt.reset()                    drop cached pictures
 *   WorldArt.warm(codes, ms)            paint every frame ahead (in the lobby); call again until true
 *   WorldArt.tick(ms)                   start of each screen frame: paint at most ms of new pictures,
 *                                       the rest show their resting frame until there is time
 *   WorldArt.fx.shot(ctx, x, y, a, r)   the boss's shot at (x, y) going at angle a, r its radius
 *   WorldArt.townFloor(ctx, x0, y0, w, h) the plaza's flagstones under a world rectangle
 *   WorldArt.townWall(ctx, x0, x1, top, foot, gateX, t) along the top of the plaza, from top down to
 *                                       the wall's foot: the fog, the big shape in it, the road out
 *                                       through the gate's gap, the wall's stakes and a few houses
 *                                       (the gate itself is drawn after, as 'gate' at (gateX, foot))
 *   WorldArt.quay(ctx, x0, y0, w, h)    the opening's quay planks under a world rectangle
 *   WorldArt.quayEdge(ctx, x0, x1, y)   the beam along the quay's edge where the water starts (y)
 *   WorldArt.icon(ctx, code, x, y, s)   a small picture centred on (x, y), s world units square
 *   WorldArt.iconURL(code, s, res)      the same as an image address for the page (img src); res is
 *                                       device px per CSS px, default min(2, devicePixelRatio)
 *   WorldArt.warmIcons(pairs, ms)       make image addresses for [code, s] pairs ahead (in the lobby);
 *                                       call again until true
 *   WorldArt.opening(ctx, w, h, k, f, o) the opening's picture k (0 to WorldArt.OPENING - 1) at f 0..1
 *                                       through it, filling a w x h screen; o: { job, look, t seconds
 *                                       since it began (flicker, stars), still: reduced motion }
 * Every frame of a picture is drawn once at the current resolution and kept (64 MB, least
 * recently used dropped first), so a crowd costs one image copy each. Plain script, no DOM text.
 */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2, D = Math.PI / 180;
  const INK = '#2a1a10';                       // storybook ink: people and things
  const PRINT = '#1b2131', PRINT2 = '#3a5677';  // printer's ink and its second plate (the pierce icon's monster, the blank's edge)
  const CUT = '#ece4d0';                       // pale cut lines in that ink
  const BLANK = '#fbf8ef';                     // the blank: white that eats the edges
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

  function reset() { cache.clear(); cacheBytes = 0; groundTiles.clear(); flagTiles.clear(); floorKey = ''; }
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

  function finish(g, texture, alpha, flash) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    if (texture) { g.globalAlpha = alpha; g.fillStyle = texture(g); g.fillRect(0, 0, g.canvas.width, g.canvas.height); }
    if (flash) { g.globalAlpha = flash; g.fillStyle = '#ffffff'; g.fillRect(0, 0, g.canvas.width, g.canvas.height); }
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
    pioneer: {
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
    pioneer: { look: { sex: 'm', face: 'round', hair: 'short', skin: 'tan' }, hair: OLD_GREY, beard: 'full', tache: true },
    lookout: { look: { sex: 'm', face: 'sharp', hair: 'ponytail', skin: 'tan' }, hair: OLD_WHITE, beard: 'short' },
    stargazer: { look: { sex: 'f', face: 'smile', hair: 'bun', skin: 'fair' }, hair: OLD_WHITE },
    lamplighter: { look: { sex: 'm', face: 'round', hair: 'short', skin: 'deep' }, hair: OLD_WHITE, tache: true },
    dancer: { look: { sex: 'f', face: 'sharp', hair: 'bun', skin: 'deep' }, hair: OLD_GREY },
  };

  // Gear on a character (items.js BASES look). A weapon recolours the job's own weapon; clothes
  // recolour the top (the vest gets stripes, the cape also hangs down the back); a hat sits on the
  // hair and takes the job's own cap off. The pieces of the nearest place are everyday things.
  const GEAR = {
    seaglass: { blade: ['#9edbd0', '#4f9c92', '#e2fbf6'] },
    driftwood: { bow: ['#d3d6d0', '#8f948c', '#f1f3ee'], grip: ['#3f9fb0', '#286b78', '#7fcad6'] }, // weathered silver, a sea-blue wrap and its tail
    coral: { staff: ['#ee907f', '#b45646', '#fbc6ba'], branch: ['#ee907f', '#b45646', '#fbc6ba'] }, // two coral twigs near the top
    shell: { pole: ['#eadfcf', '#b3a189', '#fbf4e8'], glass: ['#ffd8e2', '#e79ab0', '#fff3f7'] },
    stripe: { top: WHITE, stripe: '#3f78b5', vest: ['#3f78b5', '#264f80', '#78a6d8'],
      byJob: { lookout: { vest: ['#d6e6f5', '#93b2d0', '#f3f8fd'] } } }, // the lookout is striped already: a pale vest shows the change
    seaweed: { top: ['#6fa865', '#45773f', '#a5d49a'], vest: ['#2f6a55', '#1d4536', '#5c9c84'], cape: ['#4f8f4a', '#2f5f2c', '#86c27c'] },
    straw: { hat: 'straw' },
    fincrest: { hat: 'fincrest' },
    treehat: { hat: 'treehat' },
  };
  const STRAW = ['#ecd28c', '#b89a4f', '#faecc0'];
  const SEA_BLUE = ['#4a7fc0', '#2c568c', '#86b0e2'];
  const FIN = ['#6cc8c2', '#3a8f8b', '#c0f0ea'];
  const ROCK = ['#a3a394', '#6e6e62', '#cfcfc0'];
  const HAT_MOSS = ['#7fae5a', '#557c3a', '#b4d88e'];
  const LEAF = ['#5fae6a', '#3c7c46', '#a6dca8'];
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
    if (kind === 'straw') {
      list.push({ path: Hd((q) => ell(q, 1.4, -14.6, 29, 7.4, -0.1)), col: STRAW,
        detail: Hd((q) => { q.globalAlpha = 0.45; q.beginPath(); ell(q, 1.4, -14.6, 22, 5.2, -0.1); q.stroke(); q.globalAlpha = 1; }) });
      list.push({ path: Hd((q) => { q.moveTo(-15.4, -14.6); q.bezierCurveTo(-16, -30, 17, -32.6, 17.2, -17); q.quadraticCurveTo(1, -11.6, -15.4, -14.6); q.closePath(); }), col: STRAW,
        detail: Hd((q) => { q.globalAlpha = 0.4; q.beginPath(); for (const x of [-8, -1, 6, 12]) { q.moveTo(x, -16 + Math.abs(x) * 0.1); q.quadraticCurveTo(x + 1.6, -24, x + 0.6, -29 + Math.abs(x - 2) * 0.14); } q.stroke(); q.globalAlpha = 1; }) });
      list.push({ path: Hd((q) => { q.moveTo(-15.6, -16.4); q.quadraticCurveTo(1, -13.4, 17.1, -18.8); q.lineTo(16.7, -22.4); q.quadraticCurveTo(1, -17.2, -15.2, -20.2); q.closePath(); }), col: SEA_BLUE });
    } else if (kind === 'fincrest') {
      // three fins along the top, the Sea Serpent's own, and the band that holds them
      for (const f of [[-12.6, -20.6, 9], [-3.6, -23.6, 12], [6.4, -22.4, 10]]) {
        list.push({ path: Hd((q) => { q.moveTo(f[0] - 4.4, f[1] + 3); q.quadraticCurveTo(f[0] - 4.8, f[1] - f[2] * 0.7, f[0] + 1.8, f[1] - f[2]); q.quadraticCurveTo(f[0] + 1.4, f[1] - f[2] * 0.45, f[0] + 4.6, f[1] + 2); q.closePath(); }), col: FIN,
          detail: Hd((q) => { q.globalAlpha = 0.5; q.beginPath(); q.moveTo(f[0] - 1.6, f[1] + 1.6); q.lineTo(f[0] - 0.4, f[1] - f[2] * 0.62); q.moveTo(f[0] + 1.4, f[1] + 1.6); q.lineTo(f[0] + 1.6, f[1] - f[2] * 0.4); q.stroke(); q.globalAlpha = 1; }) });
      }
      list.push({ path: Hd((q) => { q.moveTo(-19.6, -3.6); q.quadraticCurveTo(-1, -17.6, 19.8, -8.6); q.lineTo(19.6, -4); q.quadraticCurveTo(-1, -12.6, -19.8, 1); q.closePath(); }), col: ['#3f8f9a', '#28626b', '#7cc4cc'],
        detail: Hd((q) => { q.beginPath(); circle(q, 14.6, -8.6, 1.6); q.fillStyle = '#f6f2e8'; q.fill(); q.stroke(); }) });
    } else if (kind === 'treehat') {
      // a mossy stone cap with a sapling sprouting on it, like the Island Fish's back; kept low,
      // as the pictures on cards and maps leave little room above the hair
      list.push({ path: Hd((q) => { q.moveTo(9, -27.8); q.quadraticCurveTo(11.4, -29.4, 13, -32); q.lineTo(14.4, -31.2); q.quadraticCurveTo(12.8, -28.4, 10.6, -26.4); q.closePath(); }), col: WOOD });
      list.push({ path: Hd((q) => { ell(q, 11, -32.4, 3.4, 1.7, -0.5); ell(q, 16.6, -31.8, 3.6, 1.8, 0.35); }), col: LEAF,
        detail: Hd((q) => { q.globalAlpha = 0.5; q.beginPath(); q.moveTo(8.2, -31); q.lineTo(13.2, -33.2); q.moveTo(19.6, -31); q.lineTo(14, -32.2); q.stroke(); q.globalAlpha = 1; }) });
      list.push({ path: Hd((q) => { q.moveTo(-20.4, -2.6); q.bezierCurveTo(-22.6, -22, -6, -32.6, 4, -31.6); q.bezierCurveTo(16.4, -30.8, 23.2, -18.6, 20.4, -7); q.quadraticCurveTo(0, -15.6, -20.4, -2.6); q.closePath(); }), col: ROCK,
        detail: Hd((q) => { q.globalAlpha = 0.45; q.beginPath(); q.moveTo(-8, -26); q.lineTo(-5, -21); q.moveTo(12, -24); q.lineTo(9.4, -19.6); q.stroke(); q.globalAlpha = 1; }) });
      list.push({ path: Hd((q) => { q.moveTo(-14.6, -22.4); q.quadraticCurveTo(-6, -30.6, 4, -31); q.quadraticCurveTo(-2, -26, -6.4, -24.4); q.quadraticCurveTo(-10, -20, -14.6, -22.4); q.closePath(); ell(q, 14, -22.6, 4.4, 2.6, 0.5); }), col: HAT_MOSS, heavy: false });
    }
  }

  /** The seaweed cape down the back, in the body frame: from the shoulders to below the hips, a ragged hem. */
  function capePart(T, col) {
    return { path: T((q) => {
      q.moveTo(-9.6, -18.4); q.quadraticCurveTo(-15.6, -6, -15.4, 13.4);
      for (const p of [[-12.4, 9.6], [-9.6, 15.6], [-6.4, 10.4], [-3, 16.2], [0.4, 10.8], [3.6, 15], [6.6, 9.4]]) q.lineTo(p[0], p[1]);
      q.quadraticCurveTo(7.6, -6, 6.4, -18.4); q.closePath();
    }), col: col, detail: T((q) => { q.globalAlpha = 0.45; q.beginPath(); q.moveTo(-11, -8); q.quadraticCurveTo(-12, 2, -10.4, 10.4); q.moveTo(-4.6, -9); q.quadraticCurveTo(-5.2, 3, -3.4, 12.6); q.stroke(); q.globalAlpha = 1; }) };
  }

  /** Stripes across the top (the vest of 條紋背心), clipped to the body. */
  function stripesPart(T, hem, flare, colour) {
    const shape = bodyPath(hem, flare);
    return { raw: T((q) => {
      q.save(); q.beginPath(); shape(q); q.clip(); q.fillStyle = colour;
      for (let y = -15; y < hem; y += 4.6) { q.beginPath(); q.moveTo(-14, y); q.quadraticCurveTo(0, y + 1.4, 14, y - 0.4); q.lineTo(14, y + 1.8); q.quadraticCurveTo(0, y + 3.6, -14, y + 2.2); q.closePath(); q.fill(); }
      q.restore();
    }) };
  }
  const TOP_SHAPE = { pioneer: [4.6, 0.6], lookout: [3.2, 0.3], stargazer: [14.2, 3.4], lamplighter: [9.8, 2.4] };

  const JOB_ANIMS = {
    idle: { frames: 8, fps: 5, loop: true, still: 0 },
    walk: { frames: 8, fps: 10, loop: true, still: 2 },
    attack: { frames: 6, fps: 14, loop: false, still: 3, hit: 3 },
    hurt: { frames: 4, fps: 10, loop: false, still: 1 },
  };

  // attack keys per frame: [bob, lean, far hand x, y, weapon angle, near hand x, y, face, glow, in front, pull]
  const ATTACK = {
    pioneer: [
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
    if (job === 'pioneer') {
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
    const sleeve = job === 'pioneer' ? J.top : job === 'lookout' ? J.top : J.top;
    const fh = Q.fh, wa = P.wa * D;
    const W = (fn) => local(fh, wa, fn);
    if (job === 'stargazer') list.push(sleevePart(Q.Sf, Q.Ef, fh, sleeve, true, J.trim));
    else list.push(sleevePart(Q.Sf, Q.Ef, fh, sleeve, false, null, job === 'lookout' ? J.stripe : null));
    if (bare) { list.push({ path: (q) => circle(q, fh.x, fh.y, 2.6), col: skin }); return; }
    if (job === 'pioneer') {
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

  // the old pioneer's shield (jobs.md): every scratch a dark cut with a bright edge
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
    if (job === 'pioneer') {
      // the round shield with a compass on it, north up
      const c = { x: Q.nh.x - 0.4, y: Q.nh.y - 3 };
      list.push({ path: (q) => ell(q, c.x, c.y, 10.6, 11.6, 0), col: BRASS });
      list.push({ path: (q) => ell(q, c.x + 0.3, c.y - 0.2, 8.2, 9.2, 0), col: PAPER, detail: (q) => {
        q.beginPath(); star4(q, c.x + 0.3, c.y - 0.2, 7, 1.9); q.stroke();
        q.beginPath(); q.moveTo(c.x + 0.3, c.y - 7.2); q.lineTo(c.x + 2.2, c.y - 2.1); q.lineTo(c.x + 0.3, c.y - 0.2); q.lineTo(c.x - 1.6, c.y - 2.1); q.closePath(); q.fillStyle = JOBS.pioneer.neck[0]; q.fill(); q.stroke();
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
    const HAT = { straw: bk(STRAW), band: bk(SEA_BLUE), fin: bk(FIN), finBand: ['#7cc4cc', '#3f8f9a', '#28626b'], rock: bk(ROCK), moss: bk(HAT_MOSS), leaf: bk(LEAF) };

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
    const WA0 = { pioneer: 12, lookout: 25, stargazer: 6, lamplighter: 10, dancer: 0 }; // the weapons stand straighter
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
      if (kind === 'straw') {
        const c = A(0.04, -0.62);
        part(g, E(c[0], c[1], R.hw * 1.02, R.h * 0.15, -0.06), HAT.straw, { sh: 0.5, inside: (h) => { h.globalAlpha = 0.4; h.beginPath(); h.ellipse(c[0], c[1], R.hw * 0.74, R.h * 0.1, -0.06, 0, TAU); h.strokeStyle = HAT.straw[2]; h.lineWidth = 0.3; h.stroke(); h.globalAlpha = 1; } });
        part(g, SM(map(R, [[-0.68, -0.64], [-0.64, -1.08], [-0.28, -1.4], [0.26, -1.4], [0.64, -1.1], [0.72, -0.66]])), HAT.straw, {
          sh: 0.6, inside: (h) => { h.globalAlpha = 0.4; for (const u of [-0.36, 0, 0.36]) line(h, [A(u, -0.7), A(u + 0.06, -1.32)], HAT.straw[2], 0.3); h.globalAlpha = 1; } });
        part(g, SM(map(R, [[-0.7, -0.66], [0.73, -0.7], [0.72, -0.9], [-0.68, -0.86]])), HAT.band, { sh: 0.3, lw: 0.4 });
      } else if (kind === 'fincrest') {
        // three fins along the top, the sea serpent's own, and the band that holds them
        for (const fn of [[-0.5, -0.94, 1.0], [0.02, -1.06, 1.3], [0.52, -0.96, 1.1]]) {
          const b = A(fn[0], fn[1]), ht = fn[2] * R.h * 0.34;
          part(g, Q([b[0] - 1.1, b[1] + 0.7], [[b[0] - 1.3, b[1] - ht * 0.7, b[0] + 0.5, b[1] - ht], [b[0] + 0.2, b[1] - ht * 0.45, b[0] + 1.2, b[1] + 0.6]]), HAT.fin, {
            sh: 0.4, lw: 0.4, inside: (h) => line(h, [[b[0] - 0.2, b[1] + 0.4], [b[0] + 0.1, b[1] - ht * 0.6]], 'rgba(20,70,70,0.4)', 0.25) });
        }
        part(g, SM(map(R, [[-1.04, -0.36], [-0.45, -0.9], [0.45, -0.9], [1.04, -0.36], [1.02, -0.14], [0.45, -0.66], [-0.45, -0.66], [-1.02, -0.14]])), HAT.finBand, { sh: 0.4, lw: 0.45 });
        const bd = A(0.8, -0.5);
        part(g, E(bd[0], bd[1], 0.55, 0.55), 'cream', { sh: 0.2, lw: 0.3 });
      } else if (kind === 'treehat') {
        // a mossy stone cap with a sapling on it, like the island's back
        const s0 = A(0.42, -1.26), s1 = [s0[0] + 0.8, s0[1] - 2.2], s2 = [s0[0] + 1.6, s0[1] - 3.4];
        part(g, taper([s0, s1, s2], 0.42, 0.26), 'wood', { sh: 0.3, lw: 0.35 });
        part(g, E(s2[0] - 1.1, s2[1] - 0.2, 1.3, 0.62, -0.5), HAT.leaf, { sh: 0.3, lw: 0.35 });
        part(g, E(s2[0] + 1.0, s2[1] + 0.2, 1.3, 0.62, 0.4), HAT.leaf, { sh: 0.3, lw: 0.35 });
        part(g, SM(map(R, [[-1.06, -0.3], [-1.0, -0.85], [-0.5, -1.3], [0.1, -1.36], [0.6, -1.24], [1.0, -0.85], [1.06, -0.3], [0.45, -0.6], [-0.45, -0.6]])), HAT.rock, {
          sh: 0.6, inside: (h) => { line(h, [A(-0.5, -1.0), A(-0.36, -0.78)], 'rgba(70,70,60,0.45)', 0.3); line(h, [A(0.56, -1.02), A(0.44, -0.8)], 'rgba(70,70,60,0.45)', 0.3); } });
        part(g, SM(map(R, [[-0.86, -0.92], [-0.34, -1.28], [0.18, -1.32], [-0.08, -1.1], [-0.52, -0.94]])), HAT.moss, { sh: 0.3, lw: 0.3 });
        const m2 = A(0.82, -0.78);
        part(g, E(m2[0], m2[1], 0.9, 0.5, 0.5), HAT.moss, { sh: 0.2, lw: 0.3 });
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
      pioneer: { top: 'tunic', vest: 'leather', legs: 'pants' },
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
      if (job === 'pioneer') {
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
          if (job === 'pioneer') sword(g, Gw); else if (job === 'stargazer') staff(g, Gw, P2.glow); else if (job === 'dancer') fan(g, Gw); else pole(g, Gw);
          g.restore();
          if (job === 'lamplighter') lantern(g, fh, P2.wa * D, Gw, P2.glow);
        }
      }
      hand(g, R, L, fh);
    }
    // the old pioneer's shield (jobs.md): every scratch a dark cut with a bright edge
    const SCRATCH = [[-0.7, -0.5, -0.2, -0.85], [-0.85, 0.15, -0.3, -0.3], [0.15, 0.5, 0.75, -0.15], [-0.4, 0.7, 0.3, 0.9], [0.4, -0.8, 0.8, -0.4], [-0.75, 0.5, -0.5, 0.85]];
    function nearArm(g, job, R, J2, L, W, elder) {
      if (job === 'stargazer' || job === 'lamplighter') bell(g, R, J2.Sn, J2.nh, W.top);
      else if (job === 'dancer') bareArm(g, R, J2.Sn, J2.En, J2.nh, W.top, L);
      else limb(g, [J2.Sn, J2.En, J2.nh], W.top, R.arm);
      hand(g, R, L, J2.nh);
      if (job === 'pioneer') {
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

  // ================================================================ monsters (picture-book animals)

  // The first night's six as cute, real animals (12/6; Shawn: 「越簡單的關卡, 怪物和敵人會偏可愛或是比較
  // 貼近現實」; the review page art/review/2026-12-06-cast): the people's picture-book style at the
  // people's scale (MOB_U CSS px a unit at zoom 1), feet on the ground at (0, 0), facing right. No
  // teeth, no ink; the strong ones (elite, boss) look out in orange. Each is a loop of 8 frames
  // (ph 0..1); the codes, sizes and behaviour stay the game's.
  const MOB_U = 1.43;
  const Mob = (function () {
    const { part, stroke, limb, dot, oval, shadow, E, P, RR, SM, taper, use, LINE } = Book.kit;
    const both = (...fs) => (g) => fs.forEach((f) => f(g));
    // light, base, shade
    const M = {
      eye: ['#ffffff', '#ffffff', '#e4e4ee'], bead: ['#5b4a44', '#2a1d18', '#140d0a'], strong: ['#ffe2b0', DANGER, '#c4621a'],
      pengB: ['#b8d6f3', '#6e9ed6', '#4872ab'], pengW: ['#ffffff', '#f5f2ea', '#dcd4c4'], pfoot: ['#ffe0d0', '#f6ae93', '#cc8065'],
      beak: ['#a4a9b3', '#5d626c', '#3b3f47'], kingB: ['#d2dbe6', '#8a99ad', '#5f6d82'], kingH: ['#7a8296', '#42495a', '#2a2f3b'],
      kingY: ['#fff6d2', '#ffd884', '#f1b552'], kingO: ['#ffd29a', '#f7a04f', '#d0702c'], kingF: ['#a7b2c6', '#647086', '#434d61'],
      fish: ['#cdeeff', '#74b9ea', '#4482c3'], fishW: ['#ffffff', '#eef6fb', '#cfdde8'],
      fin: ['rgba(246,252,255,0.97)', 'rgba(200,231,252,0.92)', 'rgba(150,196,236,0.92)'],
      lizard: ['#c6fff2', '#62d8c5', '#2fa196'], lace: ['#fffdf0', '#ffe9a6', '#e3b95a'], belly: ['#fffdea', '#fff0bd', '#ecd08a'],
      crab: ['#ffbf96', '#f47c4c', '#c6512d'], castle: ['#fff6d8', '#efd8a2', '#cdae70'], flag: ['#ffbe8f', '#ea7448', '#b94c2b'],
      stick: ['#dba56c', '#a96f3e', '#7b4b26'], stone: ['#d4d8e2', '#a0a7ba', '#747b92'], moss: ['#b4dc78', '#7eae48', '#56823a'],
      leaf: ['#b6e36a', '#6fbf3f', '#468f2c'], whale: ['#adc6e6', '#6285b8', '#425f91'], whaleW: ['#fdfaf1', '#ece5d4', '#cbc1a9'],
      water: ['#f0fbff', '#a9def5', '#62b3d9'],
    };

    // ---------------------------------------------------------------- eyes and small things
    /** A glossy black bead with a shine; rim: a white ring round it (birds and fish). */
    function bead(g, x, y, r, rim) {
      if (rim) part(g, E(x, y, r * 1.34, r * 1.4), M.eye, { sh: 0.25, hl: 0.15, lw: 0.35 });
      part(g, E(x, y, r, r * 1.08), M.bead, { sh: 0.45 * r, hl: 0.28 * r, lw: rim ? 0 : 0.4 });
      dot(g, x - r * 0.34, y - r * 0.4, r * 0.38, '#ffffff'); dot(g, x + r * 0.36, y + r * 0.38, r * 0.14, '#ffffff');
    }
    /** The strong ones look out in orange: a soft glow, an orange eye, a dark pupil, a shine. */
    function strongEye(g, x, y, r) {
      const gl = g.createRadialGradient(x, y, r * 0.4, x, y, r * 2.7);
      gl.addColorStop(0, rgba(DANGER, 0.5)); gl.addColorStop(1, rgba(DANGER, 0));
      g.fillStyle = gl; g.beginPath(); g.arc(x, y, r * 2.7, 0, TAU); g.fill();
      part(g, E(x, y, r, r * 1.1), M.strong, { sh: 0.3 * r, hl: 0.18 * r, lw: 0.42 });
      oval(g, x + r * 0.1, y + r * 0.12, r * 0.48, r * 0.6, '#2a1a14');
      dot(g, x - r * 0.32, y - r * 0.42, r * 0.3, '#ffffff');
    }
    function blush(g, x, y, rx) { oval(g, x, y, rx, rx * 0.5, 'rgba(255,135,120,0.32)'); }
    function smile(g, x, y, w) { stroke(g, [[x - w, y - w * 0.2], [x, y + w * 0.45], [x + w, y - w * 0.2]], LINE, 0.42, true); }
    /** What fn draws, turned by a round (x, y). */
    function about(g, x, y, a, fn) { g.save(); g.translate(x, y); g.rotate(a); g.translate(-x, -y); fn(); g.restore(); }
    /** A disc with a scalloped edge (a lace ruff). */
    const scallop = (x, y, r, n, dip) => SM(Array.from({ length: 2 * n }, (_, i) => {
      const a = i * Math.PI / n, rr = i & 1 ? r - dip : r;
      return [x + Math.cos(a) * rr, y + Math.sin(a) * rr];
    }));

    // ---------------------------------------------------------------- the giant-bone beach
    /** Little penguin (snakelet): the smallest penguin, blue-grey, a white front, pink feet. It
     *  waddles, rocking over one foot and then the other, so a crowd still sways side to side. */
    function penguin(g, ph) {
      const s = Math.sin(ph * TAU), fl = s * 0.2, px = s > 0 ? 3.6 : -2.6;
      shadow(g, 0, 0, 20);
      g.save(); g.rotate(-0.05);
      g.translate(px, -1); g.rotate(s * 0.09); g.translate(-px, 1);
      part(g, E(3.6, -1, 2.7, 1.15), M.pfoot, { sh: 0.45, lw: 0.45 });
      about(g, 6.4, -14.6, -fl, () => part(g, SM([[5.8, -15], [9.2, -11.4], [10.6, -6.4], [9.2, -5.8], [6.4, -9.4]]), M.pengB, { sh: 0.6 }));
      const body = SM([[0.6, -24.6], [5.2, -23.4], [7.8, -19.4], [8.6, -13.6], [8.8, -7.6], [7.2, -2.8], [3, -1.1], [-2.6, -1.1], [-7, -2.9], [-8.6, -7.6], [-8.5, -13.6], [-7.1, -19.2], [-4.1, -23.2]]);
      part(g, body, M.pengB, { sh: 1, inside: (h) => {
        oval(h, 1.9, -8.6, 6.4, 7.6, M.pengW[1]); oval(h, 3.3, -14.8, 4.5, 3.8, M.pengW[1]);
        oval(h, 0.4, -11.4, 3.2, 4.8, M.pengW[0]);
        oval(h, -3.2, -21.4, 2.2, 1.2, M.pengB[0]);
      } });
      bead(g, 0.9, -18.4, 1.45, true);
      bead(g, 5.6, -18.8, 1.08, true);
      part(g, SM([[3.8, -17.4], [6.6, -17.8], [9.6, -16.6], [6.8, -15.4], [4, -15.8]]), M.beak, { sh: 0.4, hl: 0.2, lw: 0.42 });
      blush(g, 0.2, -15.4, 1.3);
      part(g, E(-2.6, -0.8, 2.9, 1.2), M.pfoot, { sh: 0.45, lw: 0.45 });
      about(g, -6.6, -15.6, fl, () => part(g, SM([[-6.3, -16], [-8.9, -13.8], [-11.7, -8.2], [-11.5, -6.5], [-9.6, -6.9], [-7, -10.9]]), M.pengB, { sh: 0.6 }));
      g.restore();
    }

    /** Little lace dragon (lacedragon): a frilled lizard the size of a dog, the ruff a lemon lace. It
     *  walks, the legs two by two, the tail swinging. */
    function lizard(g, ph) {
      const s = Math.sin(ph * TAU), c = Math.cos(ph * TAU), bob = Math.abs(s) * 0.3;
      const fa = s * 1.1, fb = -s * 1.1, la = Math.max(0, c) * 0.8, lb = Math.max(0, -c) * 0.8;
      const leg = (T, F, d, lift, sh) => {
        part(g, E(T[0] + d * 0.35, T[1] - bob, T[2], T[3]), M.lizard, { sh: sh });
        part(g, E(F[0] + d, F[1] - lift, F[2], F[3]), M.lizard, { sh: sh * 0.65, lw: 0.45 });
      };
      shadow(g, 0, 0, 34);
      g.save(); g.scale(0.92, 0.92);
      about(g, -6.5, -5.6, c * 0.07, () => part(g, taper([[-6.5, -5.6 - bob], [-9.5, -3.9], [-12.8, -3.3], [-15.4, -3.9], [-17.2, -5.6], [-17.8, -7.8], [-17.2, -9.4]], 3, 0.7), M.lizard, { sh: 0.9,
        inside: (h) => { for (const [x, y] of [[-10.4, -5.6], [-14, -5.1], [-16.4, -6.6]]) oval(h, x, y, 0.8, 0.45, M.lizard[2]); } }));
      leg([-1.4, -3.4, 1.8, 2.4], [-0.2, -1.3, 2, 0.85], fa, la, 0.6);   // far back
      leg([6.4, -3.6, 1.6, 2.2], [7.6, -1.5, 1.8, 0.8], fb, lb, 0.6);    // far front
      g.save(); g.translate(0, -bob);
      part(g, E(-0.6, -6, 8.6, 4.4), M.lizard, { sh: 1.2, inside: (h) => {
        oval(h, 1.2, -2.3, 6.6, 1.5, M.belly[1]);
        for (const [x, y] of [[-5.4, -9.4], [-2.2, -9.9], [1.2, -9.8], [4.2, -9.1]]) oval(h, x, y, 1.05, 0.55, M.lizard[2]);
      } });
      // the lace ruff round the neck: scalloped, ribbed like a fan, little holes near the edge; it breathes
      const rr = 6.4 * (1 + 0.035 * c);
      part(g, scallop(8, -11.4, rr, 11, 0.9), M.lace, { sh: 0.7, inside: (h) => {
        for (let i = 0; i < 11; i++) {
          const a = (i + 0.5) * TAU / 11;
          stroke(h, [[8 + Math.cos(a) * 1.8, -11.4 + Math.sin(a) * 1.8], [8 + Math.cos(a) * (rr - 1), -11.4 + Math.sin(a) * (rr - 1)]], M.lace[2], 0.3);
          dot(h, 8 + Math.cos(a + 0.28) * (rr - 1.8), -11.4 + Math.sin(a + 0.28) * (rr - 1.8), 0.34, M.lace[0]);
        }
      } });
      part(g, SM([[6.6, -12.4], [8, -15.2], [11, -16.2], [14.2, -15.2], [16.6, -13.4], [18.2, -11.8], [17.8, -10.2], [15, -9.2], [11, -8.6], [7.6, -9.4]]), M.lizard, { sh: 1,
        inside: (h) => oval(h, 12.4, -8.9, 4, 1.2, M.belly[1]) });
      g.restore();
      leg([-3.4, -3.2, 2.4, 2.8], [-2, -0.9, 2.6, 1.05], fb, lb, 0.7);   // near back
      leg([5.6, -3.4, 1.9, 2.6], [7, -0.9, 2.3, 1], fa, la, 0.7);        // near front
      // a big round eye with shines, the nostril, the mouth, a little blush
      g.translate(0, -bob);
      oval(g, 12.2, -12.8, 1.75, 1.95, '#1c1410');
      dot(g, 11.6, -13.6, 0.65, '#ffffff'); dot(g, 12.8, -12.1, 0.28, '#ffffff');
      dot(g, 17, -12.6, 0.3, '#165a58');
      stroke(g, [[17.8, -10.9], [15.4, -10.2], [13.2, -10.7]], '#165a58', 0.42, true);
      oval(g, 10.8, -10.9, 1.1, 0.5, 'rgba(255,128,170,0.45)');
      g.restore();
    }

    /** Flying fish (kept): round and blue, wing fins spread, hopping toward your light. */
    function flyfish(g, ph) {
      const s = Math.sin(ph * TAU), up = (1 - Math.cos(ph * TAU)) / 2, k = 1 + Math.sin(ph * TAU * 2) * 0.22;
      const tip = (x0, y0, t) => [x0 + (t[0] - x0) * (0.92 + 0.08 * k), y0 + (t[1] - y0) * k];
      const wing = (x0, y0, tips, rx, ry, ribs) => part(g, SM([[x0, y0]].concat(tips.map((t) => tip(x0, y0, t)))), M.fin, { sh: 0.6, lw: 0.45,
        inside: (h) => { for (const t of ribs) stroke(h, [[rx, ry], tip(x0, y0, t)], 'rgba(70,130,190,0.5)', 0.3); } });
      shadow(g, 0, 0, 24 - up * 5);
      g.save(); g.translate(0, -12.5 - up * 3.4); g.rotate(-0.2 + s * 0.1);
      wing(1.4, -2.6, [[-3, -10.6], [-8.6, -13.6], [-10.6, -11.4], [-8, -6.8], [-3.2, -2]], 1, -2.4, [[-4, -10.6], [-7.2, -11.6], [-9, -9.8], [-7, -6.6]]);
      // the tail: forked, the lower lobe longer, as a real flying fish's
      about(g, -9.8, 0, s * 0.12, () => part(g, SM([[-9.6, -0.6], [-13.6, -3.8], [-17, -6.4], [-15.8, -1.4], [-18.6, 5.2], [-13.8, 3], [-9.8, 1]]), M.fish, { sh: 0.6 }));
      part(g, SM([[-11.2, -0.4], [-6, -4.6], [2, -6], [9, -4.4], [13.4, -1], [13.6, 1], [9, 4], [1, 5.2], [-6, 4.2], [-10.8, 1.6]]), M.fish, { sh: 0.9,
        inside: (h) => { oval(h, 2.4, 3.6, 10, 2.8, M.fishW[1]); oval(h, -1, -3.6, 5, 0.9, M.fish[0]); } });
      part(g, SM([[-1.6, -5.4], [-4.6, -8.4], [-6.2, -7.8], [-5, -4.8]]), M.fin, { sh: 0.3, lw: 0.4 });
      bead(g, 8.4, -1.2, 1.7, true);
      smile(g, 12.3, 1, 0.75);
      blush(g, 9.4, 2.4, 1.1);
      wing(1.2, 0.8, [[-3.6, 6], [-8.2, 9.8], [-10.2, 8.2], [-8, 3.6], [-3.4, 1.4]], 1, 1, [[-4.2, 6.6], [-7.4, 8.8], [-9, 7], [-7, 3.8]]);
      g.restore();
      // two drops from the wave it jumped out of
      part(g, E(-15.6, -2.6 - up * 1.6, 0.9, 1.15), M.water, { sh: 0.25, hl: 0.12, lw: 0.35 });
      part(g, E(-18.4, -5.4 - up * 1.6, 0.6, 0.8), M.water, { sh: 0.2, hl: 0.1, lw: 0.3 });
    }

    /** Castle crab (kept): a crab that builds a sandcastle on its back. It walks sideways, two legs a
     *  side up while two are down, the claws pinching, the flag flapping. */
    function tower(x0, y0, w, h) {
      const m = w / 5;   // a wall with three merlons on top
      return P([[x0, y0 + h], [x0, y0 - 1.4], [x0 + m, y0 - 1.4], [x0 + m, y0], [x0 + 2 * m, y0], [x0 + 2 * m, y0 - 1.4], [x0 + 3 * m, y0 - 1.4],
        [x0 + 3 * m, y0], [x0 + 4 * m, y0], [x0 + 4 * m, y0 - 1.4], [x0 + w, y0 - 1.4], [x0 + w, y0 + h]]);
    }
    function grains(g, x0, y0, w, h, n, seed) {
      const r = rng(seed);
      for (let i = 0; i < n; i++) dot(g, x0 + r() * w, y0 + r() * h, 0.22 + r() * 0.18, r() > 0.5 ? M.castle[2] : M.castle[0]);
    }
    function arch(g, x, y, w, h) {
      g.beginPath(); g.moveTo(x - w / 2, y + h / 2); g.lineTo(x - w / 2, y); g.arc(x, y, w / 2, Math.PI, 0); g.lineTo(x + w / 2, y + h / 2); g.closePath();
      g.fillStyle = '#7f653a'; g.fill();
    }
    const CRAB_LEGS = [[[-7.8, -9], [-12, -9.4], [-14.4, -3.4]], [[-7.2, -7.4], [-11.2, -6.6], [-12.8, -1.4]], [[-6, -6.2], [-9.4, -4.8], [-10.4, -0.4]], [[-4.2, -5.4], [-6.8, -3.6], [-7.2, -0.2]]];
    function crab(g, ph) {
      const s = Math.sin(ph * TAU), c = Math.cos(ph * TAU), bob = Math.abs(c) * 0.4, sx = s * 0.5;
      const pinch = Math.max(0, Math.sin(ph * TAU * 2)) * 0.22;
      shadow(g, 0, 0, 30);
      for (const d of [-1, 1]) {
        CRAB_LEGS.forEach((L, i) => {
          const lift = Math.max(0, (i % 2 ? s : -s) * d) * 1.4;
          limb(g, [[L[0][0] * d + sx, L[0][1] - bob], [L[1][0] * d + sx * 0.6, L[1][1] - bob - lift * 0.6], [L[2][0] * d, L[2][1] - lift]], M.crab, 1.3);
        });
      }
      g.save(); g.translate(sx, -bob);
      // the sandcastle on its back
      stroke(g, [[0.9, -27.4], [0.9, -31.8]], LINE, 0.9); stroke(g, [[0.9, -27.4], [0.9, -31.8]], M.stick[1], 0.4);
      part(g, P([[1.2, -31.8], [4.4, -30.7 + s * 0.5], [1.2, -29.5]]), M.flag, { sh: 0.5, lw: 0.4 });
      part(g, RR(-7, -22, 14, 8.6, 0.6), M.castle, { inside: (h) => grains(h, -7, -22, 14, 8.6, 14, 3) });
      part(g, tower(-10.4, -25, 5.4, 9.6), M.castle, { inside: (h) => { grains(h, -10.4, -25, 5.4, 9.6, 8, 5); arch(h, -7.7, -22.2, 1.3, 1.8); } });
      part(g, tower(5, -25, 5.4, 9.6), M.castle, { inside: (h) => { grains(h, 5, -25, 5.4, 9.6, 8, 7); arch(h, 7.7, -22.2, 1.3, 1.8); } });
      part(g, tower(-3, -27, 6, 7.6), M.castle, { inside: (h) => { grains(h, -3, -27, 6, 7.6, 8, 9); arch(h, 0, -24.2, 1.8, 2.4); } });
      // body, arms and claws held up
      part(g, E(0, -10, 10.5, 5.8), M.crab, { sh: 1.4, inside: (h) => { oval(h, -4.5, -13, 1.2, 0.6, M.crab[0]); oval(h, 3.6, -13.6, 0.9, 0.45, M.crab[0]); } });
      for (const d of [-1, 1]) {
        limb(g, [[-8 * d, -11], [-10.6 * d, -12.8]], M.crab, 1.5);
        part(g, E(-12.6 * d, -12.5, 3.2, 1.6, 0.3 * d), M.crab, { sh: 0.6 });
        about(g, -10.6 * d, -12.8, pinch * d, () => part(g, E(-12.1 * d, -15.6, 4.2, 2.9, -0.25 * d), M.crab, { sh: 0.9 }));
      }
      // eyes on stalks in front of the castle: glossy black beads, each with a shine
      for (const [x, r] of [[-5.4, 1.6], [2.6, 1.5]]) {
        limb(g, [[x, -13.6], [x, -16.8]], M.crab, 1);
        part(g, E(x, -18.2, r, r * 1.1), M.bead, { sh: 0.5, hl: 0.3, lw: 0.45 });
        dot(g, x - 0.5, -18.85, 0.48, '#ffffff'); dot(g, x + 0.55, -17.6, 0.18, '#ffffff');
      }
      g.restore();
    }

    /** Big penguin (serpent, the elite): the little penguins' family, taller than you, a golden neck;
     *  it waddles round you, closer each time, then drops on its belly and slides at you. */
    function kingpenguin(g, ph) {
      const s = Math.sin(ph * TAU), fl = s * 0.12, px = s > 0 ? 7.4 : -6;
      shadow(g, 0, 0, 52);
      g.save();
      g.translate(px, -2); g.rotate(s * 0.05); g.translate(-px, 2);
      part(g, E(7.4, -2.2, 6, 2.2), M.kingF, { sh: 0.6, lw: 0.5 });
      about(g, 14.6, -46, -fl, () => part(g, SM([[13.6, -48], [19.6, -40], [23.4, -26], [22.6, -22.6], [19.4, -25.6], [15.4, -36]]), M.kingF, { sh: 0.8, lw: 0.6 }));
      part(g, SM([[2, -66], [10, -63], [16, -54], [19.4, -40], [20.4, -26], [19, -12], [13, -3.6], [3, -1.6], [-7, -2], [-15, -6], [-19, -15], [-19.4, -30], [-16.4, -46], [-11, -58], [-5, -65]]), M.kingB, { sh: 1.6, lw: 0.65,
        inside: (h) => {
          const belly = SM([[3.6, -57], [11.6, -50], [16.2, -36], [16.8, -20], [12.6, -7], [3.2, -3.2], [-6.6, -5.2], [-10.6, -16], [-10, -34], [-5.4, -50]]);
          const gr = h.createLinearGradient(0, -56, 0, -30);
          gr.addColorStop(0, M.kingY[1]); gr.addColorStop(1, M.pengW[1]);
          h.fillStyle = gr; h.beginPath(); belly(h); h.fill();
          oval(h, -2.4, -24, 6, 13, 'rgba(255,255,255,0.45)');
        } });
      // the head: dark, an orange patch behind the near eye, a long beak with an orange stripe
      part(g, SM([[1, -84], [8, -82.6], [12, -77], [12.6, -70], [10, -64], [4, -61], [-3, -62], [-8, -66], [-9.6, -73], [-7.4, -80]]), M.kingH, { sh: 1, lw: 0.6,
        inside: (h) => { part(h, SM([[-7, -74.4], [-4, -72.6], [-3, -68.6], [-3.8, -64.6], [-6, -62.6], [-7.8, -66.8]]), M.kingO, { sh: 0.5, lw: 0 }); oval(h, -2, -80.6, 3.2, 1.4, M.kingH[0]); } });
      strongEye(g, 7.2, -75.4, 1.25);
      part(g, SM([[5, -73.8], [12, -74.2], [19, -71.8], [22.6, -68.8], [18, -68.4], [11, -69.2], [5.4, -70.2]]), M.beak, { sh: 0.5, hl: 0.25, lw: 0.5,
        inside: (h) => stroke(h, [[8.6, -69.8], [14, -69.4], [19, -69]], M.kingO[1], 1.1) });
      strongEye(g, 0.2, -73.4, 1.85);
      part(g, E(-6, -1.6, 6.2, 2.3), M.kingF, { sh: 0.6, lw: 0.5 });
      about(g, -14.4, -46, fl, () => part(g, SM([[-14, -48], [-19, -42], [-24, -28], [-24.6, -21.6], [-21.8, -21.8], [-17, -32], [-13.4, -40]]), M.kingF, { sh: 0.9, lw: 0.6 }));
      g.restore();
    }

    /** The island-back whale (islandfish, the boss): a kind, round whale asleep in the shallows like a
     *  reef; old explorers lit a fire on its back. No teeth; it blows water, not ink. It breathes, the
     *  flukes and the flipper paddle, the little tree sways. */
    function whale(g, ph) {
      const s = Math.sin(ph * TAU);
      shadow(g, 0, 0, 200);
      g.save(); g.scale(1, 1 + s * 0.012);
      about(g, -76, -24, s * 0.06, () => part(g, SM([[-78, -26], [-88, -40], [-96, -56], [-112, -66], [-108, -58], [-100, -50], [-104, -38], [-96, -40], [-90, -48], [-84, -36], [-74, -22]]), M.whale, { sh: 1.6, lw: 0.8 }));
      part(g, SM([[-82, -26], [-70, -50], [-40, -64], [0, -69], [42, -64], [76, -51], [95, -34], [100, -18], [95, -6], [50, 0.6], [0, 0.6], [-40, -2], [-70, -10]]), M.whale, { sh: 2.6, hl: 1.2, lw: 0.85, inside: (h) => {
        h.fillStyle = M.whaleW[1];
        h.beginPath(); SM([[98, -16], [86, -4], [50, 1], [10, 0], [-10, -6], [24, -10], [62, -15]])(h); h.fill();
        for (let i = 0; i < 4; i++) stroke(h, [[18 + i * 2, -3.6 - i * 2.4], [52, -6 - i * 2.6], [90, -11 - i * 2.2]], 'rgba(150,130,100,0.55)', 0.5, true);
        oval(h, -12, -58, 26, 4, M.whale[0]);
      } });
      // the island on its back: two rocks, moss, an old fire ring, seaweed down its side, a little tree
      part(g, SM([[-38, -60], [-34, -70], [-24, -74], [-14, -70], [-12, -62], [-26, -58]]), M.stone, { sh: 1, lw: 0.7 });
      part(g, SM([[4, -66], [8, -74], [18, -77], [26, -72], [26, -64], [14, -62]]), M.stone, { sh: 1, lw: 0.7 });
      part(g, both(E(-22, -64, 14, 4.6), E(10, -66, 12, 4), E(-4, -66, 10, 3.6)), M.moss, { sh: 0.8, lw: 0.6 });
      for (let i = 0; i < 6; i++) {   // the fire ring: a circle of pebbles, two burnt sticks
        const a = i * TAU / 6;
        part(g, E(32 + Math.cos(a) * 4.4, -66.4 + Math.sin(a) * 1.7, 1.3, 0.9), M.stone, { sh: 0.3, hl: 0.2, lw: 0.35 });
      }
      stroke(g, [[29.6, -66.8], [34.4, -65.8]], '#3d2a22', 0.9); stroke(g, [[30.4, -65.6], [33.6, -67.2]], '#3d2a22', 0.8);
      for (const [x, y, l, b] of [[-46, -56, 14, -3], [-30, -60, 18, 2], [42, -60, 12, 3], [56, -54, 10, -2]]) {
        const w = b + s * 0.8;
        part(g, taper([[x, y], [x + w * 0.5, y + l * 0.5], [x + w, y + l]], 1.6, 0.7), M.moss, { sh: 0.4, lw: 0.45 });
      }
      about(g, -6, -70, s * 0.025, () => {
        limb(g, [[-6, -70], [-7.4, -82], [-10, -94]], M.stick, 3.4);
        part(g, both(E(-24, -100, 12, 10), E(-10, -110, 13.6, 11.4), E(4, -100, 12, 10), E(-10, -96, 11, 8)), M.leaf, { sh: 1.4, lw: 0.65,
          inside: (h) => { for (const [x, y] of [[-24, -102], [-12, -114], [2, -104], [-12, -100]]) stroke(h, [[x - 2, y + 1], [x, y], [x + 2, y + 1]], M.leaf[0], 0.5, true); } });
      });
      // the near flipper, the kind face
      about(g, 42, -27, -s * 0.08, () => part(g, SM([[46, -26], [36, -14], [22, -3], [17, -5], [26, -18], [38, -29]]), M.whale, { sh: 1, lw: 0.7,
        inside: (h) => stroke(h, [[44, -26], [30, -12], [19, -4.6]], M.whale[0], 0.9, true) }));
      strongEye(g, 67, -33, 4.4);
      stroke(g, [[97, -21.4], [80, -18.6], [62, -24]], LINE, 0.75, true);
      blush(g, 74, -24, 4.2);
      g.restore();
      // the blowhole's spray, rising and falling
      [[66, -74, 1.6], [62, -80, 1.2], [71, -80, 1.3], [67, -86, 1]].forEach(([x, y, r], i) => {
        const dy = Math.sin(ph * TAU + i * 1.4) * 1.3 - s * 0.8;
        part(g, E(x, y + dy, r * 0.85, r), M.water, { sh: 0.3, hl: 0.15, lw: 0.35 });
      });
    }

    const DRAW = { penguin: penguin, lizard: lizard, flyfish: flyfish, crab: crab, kingpenguin: kingpenguin, whale: whale };
    /** Paint one at (0, 0) in book units, frame ph 0..1; pxu: CSS px a unit where it lands (line weight). */
    function draw(g, name, ph, pxu) {
      use(clamp(Math.pow(pxu / MOB_U, -0.5), 0.6, 2.4));
      try { DRAW[name](g, ph); } finally { use(1); }
    }
    return { draw: draw };
  })();

  // ================================================================ things to pick up

  function paintLight(g, S, ph, tier) {
    const p = ph * TAU, tw = 0.85 + 0.15 * Math.sin(p);
    const core = [15, 18.5, 22][tier], halo = [36, 42, 48][tier] * tw;
    const gl = g.createRadialGradient(0, 0, core * 0.4, 0, 0, halo);
    gl.addColorStop(0, 'rgba(255,226,130,0.75)'); gl.addColorStop(0.45, 'rgba(255,206,90,0.32)'); gl.addColorStop(1, 'rgba(255,200,80,0)');
    g.fillStyle = gl; g.beginPath(); circle(g, 0, 0, halo); g.fill();
    if (tier > 0) {
      const n = tier === 2 ? 8 : 4, L = core * (tier === 2 ? 2.05 : 1.8) * tw;
      g.save(); g.rotate(ph * TAU / n);
      g.fillStyle = 'rgba(255,248,214,0.95)';
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, l = i % 2 && n === 8 ? L * 0.62 : L; g.beginPath(); g.moveTo(Math.cos(a) * l, Math.sin(a) * l); g.lineTo(Math.cos(a + 0.24) * core * 0.6, Math.sin(a + 0.24) * core * 0.6); g.lineTo(Math.cos(a - 0.24) * core * 0.6, Math.sin(a - 0.24) * core * 0.6); g.closePath(); g.fill(); }
      g.restore();
    }
    g.beginPath(); circle(g, 0, 0, core); g.fillStyle = '#fffbe9'; g.fill();
    g.lineWidth = S.il * 1.4; g.strokeStyle = 'rgba(110,72,18,0.7)'; g.stroke();
    g.beginPath(); circle(g, core * 0.25, -core * 0.3, core * 0.42); g.fillStyle = '#ffffff'; g.fill();
  }

  function paintCrate(g, S, ph) {
    groundShadow(g, 2, 24, 32, 7, 0.32);
    const glint = mod(ph * 1.6, 1);
    const top = (q) => { q.moveTo(-22, -10); q.lineTo(6, -22); q.lineTo(30, -12); q.lineTo(2, 0); q.closePath(); };
    const front = (q) => { q.moveTo(-22, -10); q.lineTo(2, 0); q.lineTo(2, 24); q.lineTo(-22, 13); q.closePath(); };
    const side = (q) => { q.moveTo(2, 0); q.lineTo(30, -12); q.lineTo(30, 11); q.lineTo(2, 24); q.closePath(); };
    const drift = ['#a98257', '#73532f', '#cdab7c'];
    figure(g, [
      { path: side, col: ['#8d6a44', '#5e4327', '#b58f62'], detail: (q) => { q.beginPath(); for (const t of [0.33, 0.66]) { q.moveTo(2, t * 24); q.lineTo(30, -12 + t * 23); } q.stroke(); q.beginPath(); circle(q, 24, -4, 0.8); circle(q, 8, 3, 0.8); circle(q, 24, 7, 0.8); q.fill(); } },
      { path: front, col: drift, detail: (q) => {
        q.beginPath(); for (const t of [0.33, 0.66]) { q.moveTo(-22, -10 + t * 23); q.lineTo(2, t * 24); } q.stroke();
        q.globalAlpha = 0.5; q.beginPath(); q.moveTo(-18, -4); q.quadraticCurveTo(-12, -3, -6, 0.6); q.moveTo(-16, 12); q.quadraticCurveTo(-8, 13, -2, 17); q.stroke(); q.globalAlpha = 1;
      } },
      { path: top, col: ['#c09868', '#8a6a42', '#e2c294'], detail: (q) => { q.beginPath(); for (const t of [0.33, 0.66]) { q.moveTo(-22 + t * 28, -10 - t * 12); q.lineTo(2 + t * 28, -t * 12); } q.stroke(); } },
      { path: (q) => { q.moveTo(-9, -15.6); q.lineTo(16, -5.4); q.lineTo(16, 0.4); q.lineTo(-9, -10); q.closePath(); q.moveTo(-10, -4.6); q.lineTo(-7.6, -5.6); q.lineTo(-7.6, 18.4); q.lineTo(-10, 17.2); q.closePath(); q.moveTo(16, -5.4); q.lineTo(18.6, -6.4); q.lineTo(18.6, 17.4); q.lineTo(16, 18.6); q.closePath(); }, col: ['#e3cf9e', '#b49a62', '#fbf0cf'], heavy: false },
      { path: (q) => { q.moveTo(-22, 11); q.quadraticCurveTo(-26, 4, -21, -2); q.quadraticCurveTo(-24, 6, -19.4, 12); q.closePath(); }, col: ['#5f7d58', '#3e5a3a', '#86a37c'], heavy: false },
      { path: (q) => { circle(q, -16, 15.4, 1.6); circle(q, -12.4, 17.2, 1.2); circle(q, 26, 9.6, 1.4); }, col: WHITE, heavy: false },
    ], S);
    if (glint < 0.35) {
      const k = glint / 0.35, x = -18 + k * 44, y = -11 - k * 4;
      g.save(); g.beginPath(); top(g); g.clip();
      const gl = g.createLinearGradient(x - 5, y, x + 5, y); gl.addColorStop(0, 'rgba(255,250,220,0)'); gl.addColorStop(0.5, 'rgba(255,250,220,0.7)'); gl.addColorStop(1, 'rgba(255,250,220,0)');
      g.fillStyle = gl; g.fillRect(x - 6, -26, 12, 30); g.restore();
    }
  }

  // ================================================================ the harbour

  const C = {
    stone: ['#cbbfab', '#9a8d79', '#e7ddcc'], white: ['#f6efdf', '#d6c7a8', '#fffaf0'], wax: ['#a3392a', '#72231a', '#c8604c'],
    bark: ['#8f6844', '#61432a', '#b48b62'], wood: ['#bf925f', '#8a6239', '#dfb98a'], plank: ['#cfa673', '#9c7446', '#ead0a6'],
    sail: ['#f5ecd5', '#d2c19c', '#fffaf0'], slate: ['#7d93a6', '#566b7e', '#aebfcd'], roof: ['#6e8aa0', '#4b6377', '#9ab3c6'],
    paper: ['#faf3e2', '#e3d3ae', '#fffaf0'], sea: ['#8fb0c2', '#6a8ea3', '#b8d0dd'], navy: ['#3f5f8c', '#2a4468', '#6f8fbd'],
  };

  function paintLighthouse(g, S, ph, lit) {
    const on = lit == null ? 1 : lit;
    groundShadow(g, 4, 50, 40, 8, 0.3);
    const a = ph * TAU;
    // the turning light first, behind the lantern
    g.save(); g.translate(0, -88); g.globalAlpha = on;
    for (const k of [0, Math.PI]) {
      const b = a + k, len = 46, half = 0.2;
      const gl = g.createRadialGradient(0, 0, 2, 0, 0, len);
      gl.addColorStop(0, 'rgba(255,236,170,0.7)'); gl.addColorStop(1, 'rgba(255,236,170,0)');
      g.fillStyle = gl; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, len, b - half, b + half); g.closePath(); g.fill();
    }
    g.restore();
    const rock = (q) => { q.moveTo(-40, 46); q.quadraticCurveTo(-38, 30, -24, 26); q.quadraticCurveTo(-12, 18, 4, 22); q.quadraticCurveTo(22, 18, 32, 28); q.quadraticCurveTo(42, 34, 40, 46); q.quadraticCurveTo(0, 52, -40, 46); q.closePath(); };
    const tower = (q) => { q.moveTo(-15, 26); q.lineTo(-10, -68); q.lineTo(10, -68); q.lineTo(15, 26); q.closePath(); };
    const gallery = (q) => q.rect(-15, -74, 30, 6);
    const lantern = (q) => q.rect(-8.5, -96, 17, 22);
    const cap = (q) => { q.moveTo(-12, -96); q.quadraticCurveTo(0, -114, 12, -96); q.closePath(); };
    figure(g, [
      { path: rock, col: C.stone, detail: (q) => { q.globalAlpha = 0.6; q.beginPath(); q.moveTo(-28, 36); q.quadraticCurveTo(-20, 32, -12, 34); q.moveTo(10, 32); q.quadraticCurveTo(18, 30, 26, 34); q.stroke(); q.globalAlpha = 1; } },
      { path: tower, col: C.white, detail: (q) => {
        q.save(); q.beginPath(); tower(q); q.clip(); q.fillStyle = C.wax[0];
        for (const y of [-52, -20, 12]) { q.beginPath(); q.rect(-16, y - 6, 32, 12); q.fill(); }
        q.restore();
        q.beginPath(); tower(q); q.stroke();
        q.beginPath(); q.moveTo(-3.4, 26); q.lineTo(-3.4, 16); q.quadraticCurveTo(0, 12, 3.4, 16); q.lineTo(3.4, 26); q.fillStyle = C.bark[1]; q.fill(); q.stroke();
        q.beginPath(); q.rect(-2.4, -38, 4.8, 7); q.rect(-2.2, -6, 4.4, 6.4); q.fillStyle = rgba(INK, 0.8); q.fill();
      } },
      { path: gallery, col: C.bark, detail: (q) => { q.beginPath(); for (let x = -13; x <= 13; x += 4.3) { q.moveTo(x, -74); q.lineTo(x, -79); } q.moveTo(-15, -79); q.lineTo(15, -79); q.stroke(); } },
      { path: lantern, col: GLASS, light: (q) => { q.fillStyle = 'rgba(255,255,240,0.7)'; q.fillRect(-8.5, -96, 6, 22); }, detail: (q) => { q.beginPath(); q.moveTo(-3, -96); q.lineTo(-3, -74); q.moveTo(3, -96); q.lineTo(3, -74); q.stroke(); } },
      { path: cap, col: C.wax, detail: (q) => { q.beginPath(); circle(q, 0, -106, 1.6); q.fill(); } },
      { raw: (q) => { q.strokeStyle = rgba(C.sea[1], 0.7); q.lineWidth = S.il * 1.6; q.beginPath(); for (const x of [-34, -20, 22, 34]) { q.moveTo(x - 5, 48); q.quadraticCurveTo(x, 44.6 + Math.sin(a * 2 + x) * 0.8, x + 5, 48); } q.stroke(); } },
    ], S);
    if (on < 1) {
      // not lit yet: the lantern's glass dark
      g.save(); g.globalAlpha = 1 - on; g.fillStyle = '#39415a'; g.fillRect(-8.5, -96, 17, 22); g.restore();
      g.lineWidth = S.il; g.strokeStyle = INK; g.beginPath(); g.moveTo(-3, -96); g.lineTo(-3, -74); g.moveTo(3, -96); g.lineTo(3, -74); g.rect(-8.5, -96, 17, 22); g.stroke();
    }
  }

  function paintShip(g, S, ph) {
    const p = ph * TAU, bob = Math.sin(p) * 1.4, roll = Math.sin(p + 0.6) * 0.025;
    g.save();
    g.fillStyle = rgba(C.sea[0], 0.55); g.beginPath(); g.ellipse(-4, 34, 70, 13, 0, 0, TAU); g.fill();
    g.strokeStyle = rgba('#ffffff', 0.7); g.lineWidth = S.il * 1.4; g.beginPath();
    for (const x of [-58, -36, 30, 52]) { g.moveTo(x - 6, 36 + bob * 0.4); g.quadraticCurveTo(x, 33, x + 6, 36 + bob * 0.4); }
    g.stroke(); g.restore();
    const pier = (q) => { q.moveTo(36, 44); q.lineTo(48, 4); q.lineTo(72, 4); q.lineTo(66, 44); q.closePath(); };
    figure(g, [
      { path: pier, col: C.plank, detail: (q) => { q.beginPath(); for (let y = 10; y < 44; y += 6) { q.moveTo(48 - (y - 4) * 0.3, y); q.lineTo(72 - (y - 4) * 0.15, y); } q.stroke(); } },
      { path: (q) => { circle(q, 47, 44, 3); circle(q, 66, 44, 3); }, col: C.bark },
    ], S);
    g.save(); g.translate(-6, bob); g.rotate(roll);
    const hull = (q) => { q.moveTo(-56, 0); q.quadraticCurveTo(-50, 26, -24, 28); q.lineTo(30, 28); q.quadraticCurveTo(52, 24, 60, -2); q.quadraticCurveTo(0, 6, -56, 0); q.closePath(); };
    const deck = (q) => { q.moveTo(-54, 0); q.quadraticCurveTo(0, 6, 58, -2); q.quadraticCurveTo(0, -6, -54, 0); q.closePath(); };
    const sail = (q) => { q.moveTo(-26, -86); q.quadraticCurveTo(0, -92, 26, -86); q.quadraticCurveTo(32, -58, 26, -26); q.quadraticCurveTo(0, -20, -26, -26); q.quadraticCurveTo(-21, -58, -26, -86); q.closePath(); };
    const jib = (q) => { q.moveTo(6, -96); q.quadraticCurveTo(30, -60, 52, -8); q.lineTo(8, -12); q.closePath(); };
    figure(g, [
      { path: (q) => q.rect(-2, -104, 4, 106), col: C.bark },
      { path: jib, col: C.sail },
      { path: sail, col: C.sail, detail: (q) => {
        q.save(); q.strokeStyle = rgba(INK, 0.4); q.beginPath(); q.moveTo(-9, -88); q.quadraticCurveTo(-7, -56, -9, -24); q.moveTo(9, -88); q.quadraticCurveTo(11, -56, 9, -24); q.stroke(); q.restore();
        q.beginPath(); star4(q, 0, -56, 9, 2.4); q.stroke();
        q.beginPath(); q.moveTo(-30, -87.5); q.lineTo(30, -87.5); q.moveTo(-29, -25); q.lineTo(29, -25); q.lineWidth *= 2.2; q.strokeStyle = C.bark[1]; q.stroke();
      } },
      { path: (q) => { q.moveTo(2, -104); q.quadraticCurveTo(12, -110, 24, -104); q.quadraticCurveTo(12, -100, 2, -98); q.closePath(); }, col: C.navy },
      { path: deck, col: C.plank },
      { path: hull, col: C.wood, detail: (q) => {
        q.beginPath(); q.moveTo(-52, 8); q.quadraticCurveTo(4, 14, 56, 6); q.moveTo(-46, 18); q.quadraticCurveTo(4, 23, 48, 16); q.stroke();
        q.beginPath(); for (const x of [-30, -12, 6, 24]) circle(q, x, 9.6, 2.2); q.fillStyle = rgba(INK, 0.75); q.fill();
      } },
      { raw: (q) => {
        const L = { x: 56, y: -12 }, gl = q.createRadialGradient(L.x, L.y, 1, L.x, L.y, 16);
        gl.addColorStop(0, 'rgba(255,226,140,0.7)'); gl.addColorStop(1, 'rgba(255,214,110,0)');
        q.fillStyle = gl; q.beginPath(); circle(q, L.x, L.y, 16); q.fill();
      } },
      { path: (q) => q.rect(53, -16, 6, 7.4), col: GLASS },
      { path: (q) => { q.moveTo(60, -2); q.lineTo(56, -9); }, ink: true, heavy: false },
      { path: (q) => { q.moveTo(26, 4); q.lineTo(52, 14); q.lineTo(52, 18); q.lineTo(26, 8); q.closePath(); }, col: C.plank },
    ], S);
    g.restore();
  }


  // ================================================================ the town (Fogside)

  // The gate out of town: an old stone arch, older than the town, standing in its wall, a lantern
  // on a bracket and the road running out under it into the fog. Units: its foot's middle at 0, 0.
  // GATE.inner is half the opening, GATE.outer the pillars' outside, GATE.spring where the arch
  // starts; the wall's stakes end inside the pillars (townWall).
  const GATE = { inner: 34, outer: 58, spring: -64 };
  const MOSS = ['#8f9a6a', '#636e48', '#b3bc8e'];
  const TERRACOTTA = ['#c47a62', '#8f4f3d', '#e2a48c'];
  function paintGate(g, S, ph) {
    const I = GATE.inner, O = GATE.outer, Y = GATE.spring, a = ph * TAU;
    const flick = 0.86 + Math.sin(a * 2) * 0.08 + Math.sin(a * 3 + 1) * 0.05;
    const L = { x: O + 10, y: -35.5 }; // the lantern's glass
    groundShadow(g, 0, 2, O + 8, 8, 0.32);
    // the lantern's light on the stones in front
    g.save(); g.translate(O - 4, 9); g.scale(1, 0.3);
    let gl = g.createRadialGradient(0, 0, 0, 0, 0, 50);
    gl.addColorStop(0, 'rgba(255,214,130,' + (0.34 * flick).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,206,120,0)');
    g.fillStyle = gl; g.beginPath(); circle(g, 0, 0, 50); g.fill(); g.restore();
    // mist in the opening, thicker toward the top: the road behind it runs out into the fog
    const opening = (q) => { q.moveTo(-I, 0); q.lineTo(-I, Y); q.arc(0, Y, I, Math.PI, 0); q.lineTo(I, 0); q.closePath(); };
    g.save(); g.beginPath(); opening(g); g.clip();
    gl = g.createLinearGradient(0, Y - I, 0, 0);
    gl.addColorStop(0, 'rgba(214,218,236,0.5)'); gl.addColorStop(0.5, 'rgba(204,210,232,0.12)'); gl.addColorStop(1, 'rgba(196,204,228,0)');
    g.fillStyle = gl; g.fillRect(-I, Y - I, I * 2, I - Y);
    g.fillStyle = 'rgba(232,236,248,0.2)'; g.beginPath(); ell(g, -I * 1.3 + ph * I * 2.6, Y + 12, 22, 6, 0); g.fill();
    g.restore();
    const pillar = (side) => (q) => q.rect(side < 0 ? -O : I, Y, O - I, -Y);
    const plinth = (side) => (q) => q.rect(side < 0 ? -O - 4 : I - 4, -9, O - I + 8, 9);
    const impost = (side) => (q) => q.rect(side < 0 ? -O - 3 : I - 3, Y - 1, O - I + 6, 7);
    const arch = (q) => { q.moveTo(-O, Y); q.arc(0, Y, O, Math.PI, 0); q.lineTo(I, Y); q.arc(0, Y, I, 0, Math.PI, true); q.closePath(); };
    const key = (q) => { q.moveTo(-8, Y - I + 2); q.lineTo(8, Y - I + 2); q.lineTo(11, Y - O - 4); q.lineTo(-11, Y - O - 4); q.closePath(); };
    // the old mark the gate shares with the altars: a ring, a dot and four short rays
    const mark = (q, x, y, r) => {
      q.beginPath(); circle(q, x, y, r); q.stroke();
      q.beginPath(); circle(q, x, y, r * 0.28); q.fill();
      q.beginPath(); for (let k = 0; k < 4; k++) { const b = k * Math.PI / 2; q.moveTo(x + Math.cos(b) * r * 1.3, y + Math.sin(b) * r * 1.3); q.lineTo(x + Math.cos(b) * r * 1.75, y + Math.sin(b) * r * 1.75); } q.stroke();
    };
    const courses = (side) => (q) => {
      const x0 = side < 0 ? -O : I, x1 = side < 0 ? -I : O, mid = (x0 + x1) / 2;
      q.globalAlpha = 0.55; q.beginPath();
      for (const y of [-22, -36, -50]) { q.moveTo(x0, y); q.lineTo(x1, y); }
      q.moveTo(mid + 3, -9); q.lineTo(mid + 3, -22); q.moveTo(mid - 4, -36); q.lineTo(mid - 4, -50); q.stroke();
      q.globalAlpha = 1;
      mark(q, mid, -29, 3.6);
    };
    figure(g, [
      { path: pillar(-1), col: C.stone, detail: courses(-1) },
      { path: pillar(1), col: C.stone, detail: courses(1) },
      { path: arch, col: C.stone, detail: (q) => {
        q.globalAlpha = 0.6; q.beginPath();
        for (let k = 1; k < 7; k++) { const b = Math.PI + (k * Math.PI) / 7; q.moveTo(Math.cos(b) * I, Y + Math.sin(b) * I); q.lineTo(Math.cos(b) * O, Y + Math.sin(b) * O); }
        q.stroke(); q.globalAlpha = 1;
      } },
      { path: key, col: C.stone, detail: (q) => { q.beginPath(); star4(q, 0, Y - (I + O) / 2 - 1, 5.4, 1.6); q.fill(); } },
      { path: impost(-1), col: C.stone }, { path: impost(1), col: C.stone },
      { path: plinth(-1), col: C.stone }, { path: plinth(1), col: C.stone },
      // moss where the rain sits: on the plinths, a pillar's foot and the arch's shoulder
      { path: (q) => { ell(q, -O + 4, -8, 9, 3.4, 0); ell(q, O - 10, -8.4, 7, 3, 0); ell(q, -O + 6, -2, 6, 2.6, 0); ell(q, -O * 0.62, Y - O * 0.66, 7, 3, -0.7); }, col: MOSS, heavy: false },
      // the lantern on the right pillar, on an iron bracket
      { raw: (q) => {
        const lg = q.createRadialGradient(L.x, L.y, 1, L.x, L.y, 26);
        lg.addColorStop(0, 'rgba(255,224,140,' + (0.62 * flick).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,210,110,0)');
        q.fillStyle = lg; q.beginPath(); circle(q, L.x, L.y, 26); q.fill();
      } },
      { path: (q) => { q.moveTo(O, -48); q.lineTo(O + 10, -48); q.lineTo(O + 10, -45); }, heavy: false },
      { path: (q) => { q.moveTo(L.x - 4.6, -40.5); q.lineTo(L.x, -45.2); q.lineTo(L.x + 4.6, -40.5); q.closePath(); }, col: BRASS },
      { path: (q) => q.rect(L.x - 3.6, -40.5, 7.2, 9.4), col: GLASS, light: (q) => { q.fillStyle = 'rgba(255,255,240,0.75)'; q.fillRect(L.x - 3.6, -40.5, 2.6, 9.4); } },
      { path: (q) => q.rect(L.x - 4.6, -31.1, 9.2, 2.6), col: BRASS },
    ], S);
  }

  // A house by the wall: a lit window, a door and a chimney with smoke, dimmed by dusk. v 0: plaster
  // under slate, the chimney on the right; v 1: timber under tiles, the chimney on the left.
  function paintHouse(g, S, ph, v) {
    const a = ph * TAU, side = v ? -1 : 1, flick = 0.88 + Math.sin(a * 2 + v * 2) * 0.07;
    const cx = 22 * side, wx = 15 * side, dx = -20 * side;
    groundShadow(g, 0, 2, 50, 6, 0.3);
    for (let i = 0; i < 3; i++) {
      const k = mod(ph + i / 3, 1);
      g.fillStyle = 'rgba(198,204,224,' + (0.32 * (1 - k)).toFixed(3) + ')';
      g.beginPath(); circle(g, cx + Math.sin((k + i) * 3) * 3 + k * 9 * side, -92 - k * 50, 4.5 + k * 9); g.fill();
    }
    const body = (q) => q.rect(-38, -44, 76, 44);
    const roof = (q) => { q.moveTo(-48, -40); q.lineTo(0, -80); q.lineTo(48, -40); q.closePath(); };
    const chimney = (q) => q.rect(cx - 6, -86, 12, 26);
    const door = (q) => { q.moveTo(dx - 7, 0); q.lineTo(dx - 7, -19); q.quadraticCurveTo(dx, -27, dx + 7, -19); q.lineTo(dx + 7, 0); q.closePath(); };
    const win = (q) => q.rect(wx - 9, -34, 18, 14);
    const bars = (q) => { q.beginPath(); q.moveTo(wx, -34); q.lineTo(wx, -20); q.moveTo(wx - 9, -27); q.lineTo(wx + 9, -27); q.stroke(); };
    figure(g, [
      { path: chimney, col: C.stone },
      { path: body, col: v ? C.wood : C.stone, detail: (q) => {
        q.globalAlpha = 0.45; q.beginPath();
        if (v) for (const y of [-33, -22, -11]) { q.moveTo(-38, y); q.lineTo(38, y); }
        else { q.moveTo(-30, -14); q.lineTo(-24, -15); q.moveTo(24, -8); q.lineTo(31, -9); }
        q.stroke(); q.globalAlpha = 1;
      } },
      { path: roof, col: v ? TERRACOTTA : C.roof, detail: (q) => {
        q.globalAlpha = 0.5; q.beginPath();
        for (let i = 1; i < 5; i++) { const y = -40 - i * 8, hw = 48 - i * 9.6; q.moveTo(-hw + 2, y); q.lineTo(hw - 2, y); }
        q.stroke(); q.globalAlpha = 1;
      } },
      { path: door, col: C.bark, detail: (q) => { q.beginPath(); circle(q, dx + 3.6 * side, -9, 1.1); q.fill(); } },
      { path: win, col: GLASS, detail: bars },
    ], S);
    // dusk over the house, then the window lit again on top
    g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(22,28,56,0.3)'; g.fillRect(-60, -170, 120, 180); g.restore();
    g.fillStyle = GLASS[0]; g.beginPath(); win(g); g.fill();
    g.lineWidth = S.il; g.strokeStyle = INK; g.beginPath(); win(g); g.stroke(); bars(g);
    const lg = g.createRadialGradient(wx, -27, 2, wx, -27, 24);
    lg.addColorStop(0, 'rgba(255,222,140,' + (0.42 * flick).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(255,210,110,0)');
    g.fillStyle = lg; g.beginPath(); circle(g, wx, -27, 24); g.fill();
  }

  // The town wall: sharpened log stakes side by side, lashed with rope, dimmed by dusk. A piece is
  // FENCE.n stakes, its left foot at 0, 0; pieces laid end to end make the wall.
  const FENCE = { n: 6, step: 14 };
  function paintFence(g, S) {
    const r = rng(331), parts = [];
    for (let i = 0; i < FENCE.n; i++) {
      const x = i * FENCE.step, h = 44 + r() * 9, lean = (r() - 0.5) * 1.4, tone = r() < 0.5 ? C.bark : C.wood;
      parts.push({
        path: (q) => { q.moveTo(x, 0); q.lineTo(x + lean, -h); q.lineTo(x + 7 + lean, -h - 9); q.lineTo(x + 14 + lean, -h); q.lineTo(x + 14, 0); q.closePath(); },
        col: tone,
        detail: (q) => {
          q.globalAlpha = 0.5; q.beginPath(); q.moveTo(x + 5, -6); q.lineTo(x + 5 + lean * 0.6, -h * 0.55); q.stroke(); q.globalAlpha = 1;
          q.beginPath(); q.moveTo(x + 1, -30); q.lineTo(x + 13, -31.5); q.moveTo(x + 1, -27); q.lineTo(x + 13, -28.5); q.stroke();
        },
      });
    }
    figure(g, parts, S);
    g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(20,26,52,0.36)'; g.fillRect(-10, -80, FENCE.n * FENCE.step + 20, 90); g.restore();
  }

  // ================================================================ the beach

  // Two tiles of different sizes, so the pattern does not visibly repeat: the sand (512 units) and
  // the small things lying on it (368 units, mostly transparent).
  const TILE = 512, TILE2 = 368;
  const groundTiles = new Map();   // resolution -> [sand, items]; a page may draw at two zooms

  function wrapper(q, W) {
    return function (x, y, reach, fn) {
      for (const dx of [-W, 0, W]) for (const dy of [-W, 0, W]) {
        const px = x + dx, py = y + dy;
        if (px < -reach || py < -reach || px > W + reach || py > W + reach) continue;
        q.save(); q.translate(px, py); fn(); q.restore();
      }
    };
  }

  function paintSand(q) {
    const W = TILE, r = rng(2026), at = wrapper(q, W);
    q.fillStyle = '#828379'; q.fillRect(0, 0, W, W);
    // broad, quiet changes in tone
    for (let i = 0; i < 14; i++) {
      const x = r() * W, y = r() * W, rad = 120 + r() * 170, light = i % 2 === 0;
      at(x, y, rad, () => {
        const gl = q.createRadialGradient(0, 0, 0, 0, 0, rad);
        gl.addColorStop(0, light ? 'rgba(164,160,144,0.2)' : 'rgba(96,104,108,0.2)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
        q.fillStyle = gl; q.fillRect(-rad, -rad, rad * 2, rad * 2);
      });
    }
    // damp sand where the tide reached: soft darker arcs that taper at both ends, a thin pale line of
    // foam along the top
    for (let i = 0; i < 3; i++) {
      const cx = r() * W, cy = r() * W, L = 200 + r() * 120, ang = -0.35 + r() * 0.7, bend = (r() - 0.5) * 50, wid = 20 + r() * 12, wob = r() * TAU;
      const yAt = (sx) => Math.sin((sx / L) * Math.PI + Math.PI / 2) * bend * 0.5 + Math.sin(sx * 0.05 + wob) * 3;
      const taper = (sx) => Math.max(0, Math.cos((sx / L) * Math.PI));
      at(cx, cy, L / 2 + 40, () => {
        q.rotate(ang);
        for (let sx = -L / 2; sx <= L / 2; sx += 10) {
          const w = wid * (0.25 + 0.75 * taper(sx)), y = yAt(sx) + w * 0.6;
          const gl = q.createRadialGradient(sx, y, 0, sx, y, w * 1.3);
          gl.addColorStop(0, 'rgba(70,82,90,' + (0.13 * taper(sx) + 0.03).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(70,82,90,0)');
          q.fillStyle = gl; q.fillRect(sx - w * 1.4, y - w * 1.4, w * 2.8, w * 2.8);
        }
        for (const [dy, col, lw] of [[0, '222,228,228', 1.1], [1.6, '64,72,76', 0.9]]) {
          for (let sx = -L / 2 + 6; sx < L / 2 - 6; sx += 6) {
            const k = taper(sx + 3);
            q.strokeStyle = 'rgba(' + col + ',' + ((col[0] === '2' ? 0.34 : 0.2) * k).toFixed(3) + ')'; q.lineWidth = lw;
            q.beginPath(); q.moveTo(sx, yAt(sx) + dy + Math.sin(sx * 0.21) * 1.1); q.lineTo(sx + 6, yAt(sx + 6) + dy + Math.sin((sx + 6) * 0.21) * 1.1); q.stroke();
          }
        }
      });
    }
    // ripple fields: long, faint, parallel; the side toward the light is paler
    for (let i = 0; i < 4; i++) {
      const x = r() * W, y = r() * W, rx = 46 + r() * 44, ry = 20 + r() * 16, a = -0.25 + r() * 0.5;
      at(x, y, rx + 10, () => {
        q.rotate(a);
        for (let yy = -ry; yy <= ry; yy += 7) {
          const half = rx * Math.sqrt(Math.max(0, 1 - (yy / ry) * (yy / ry)));
          if (half < 8) continue;
          const wob = r() * TAU;
          for (const [dy, col] of [[0, 'rgba(98,94,82,0.2)'], [1.5, 'rgba(176,170,150,0.17)']]) {
            q.strokeStyle = col; q.lineWidth = 1; q.beginPath();
            for (let s = -half; s <= half; s += 5) { const v = yy + dy + Math.sin(s * 0.09 + wob) * 1.6; if (s === -half) q.moveTo(s, v); else q.lineTo(s, v); }
            q.stroke();
          }
        }
      });
    }
  }

  function paintItems(q) {
    const W = TILE2, r = rng(77), at = wrapper(q, W);
    for (let i = 0; i < 30; i++) {
      const x = r() * W, y = r() * W, kind = r(), a = r() * TAU, s = 0.8 + r() * 0.6;
      at(x, y, 16, () => {
        q.rotate(a); q.scale(s, s);
        q.lineWidth = 0.8; q.strokeStyle = 'rgba(52,40,30,0.5)';
        if (kind < 0.26) {
          // a scallop shell
          q.beginPath(); q.moveTo(0, 2.4); q.lineTo(-3.6, -1.8); q.quadraticCurveTo(0, -5, 3.6, -1.8); q.closePath(); q.fillStyle = 'rgba(226,216,194,0.9)'; q.fill(); q.stroke();
          q.beginPath(); q.moveTo(0, 2.4); q.lineTo(-1.5, -3.4); q.moveTo(0, 2.4); q.lineTo(1.5, -3.4); q.stroke();
        } else if (kind < 0.46) {
          q.beginPath(); ell(q, 0, 0, 2.8, 2, 0); q.fillStyle = r() < 0.5 ? 'rgba(118,118,114,0.85)' : 'rgba(158,150,136,0.85)'; q.fill(); q.stroke();
          q.beginPath(); ell(q, 4.4, 1.6, 1.6, 1.2, 0); q.fill(); q.stroke();
        } else if (kind < 0.62) {
          q.strokeStyle = 'rgba(58,74,58,0.6)'; q.lineWidth = 1.3; q.beginPath(); q.moveTo(-8, 0); q.quadraticCurveTo(-3, -3, 1, 0); q.quadraticCurveTo(5, 3, 9, 0); q.moveTo(-3, -1); q.quadraticCurveTo(0, -5, 3, -6); q.stroke();
        } else if (kind < 0.76) {
          // a bird walked here
          q.strokeStyle = 'rgba(70,62,52,0.42)'; q.lineWidth = 0.8; q.beginPath();
          for (let k = 0; k < 5; k++) { const ox = k * 6, oy = (k % 2) * 3; q.moveTo(ox, oy); q.lineTo(ox - 2, oy - 2.2); q.moveTo(ox, oy); q.lineTo(ox + 0.4, oy - 3); q.moveTo(ox, oy); q.lineTo(ox + 2.4, oy - 1.8); }
          q.stroke();
        } else if (kind < 0.86) {
          // a crab's hole
          q.beginPath(); circle(q, 0, 0, 1.6); q.fillStyle = 'rgba(52,46,40,0.55)'; q.fill();
          q.beginPath(); circle(q, 0, 0, 3.6); q.strokeStyle = 'rgba(160,154,136,0.5)'; q.stroke();
          q.fillStyle = 'rgba(110,104,92,0.5)'; for (let k = 0; k < 5; k++) { const b = k * 1.3; q.beginPath(); circle(q, Math.cos(b) * 5.6, Math.sin(b) * 5.6, 0.7); q.fill(); }
        } else {
          // a bit of driftwood
          q.beginPath(); q.moveTo(-10, 0.6); q.quadraticCurveTo(0, -1.6, 10, -0.6); q.lineTo(10, 1.4); q.quadraticCurveTo(0, 0.6, -10, 2.4); q.closePath();
          q.fillStyle = 'rgba(132,110,84,0.85)'; q.fill(); q.stroke();
          q.beginPath(); q.moveTo(3, -0.8); q.lineTo(6, -3.6); q.stroke();
        }
      });
    }
  }

  function tileCanvas(units, res, paint, grain) {
    const px = Math.max(64, Math.min(2048, Math.round(units * res)));
    const c = makeCanvas(px, px), q = c.getContext('2d');
    q.setTransform(px / units, 0, 0, px / units, 0, 0);
    paint(q);
    if (grain) {
      q.setTransform(1, 0, 0, 1, 0, 0);
      q.globalCompositeOperation = 'source-atop'; q.globalAlpha = grain; q.fillStyle = paperGrain(q); q.fillRect(0, 0, px, px);
    }
    return c;
  }

  /** Sand and the things on it over the world rectangle (x0, y0, w, h), painted straight onto q. */
  function paintGround(q, x0, y0, w, h, res) {
    const rk = res.toFixed(3);
    let tiles = groundTiles.get(rk);
    if (!tiles) {
      tiles = [tileCanvas(TILE, res, paintSand, 0.3), tileCanvas(TILE2, res, paintItems, 0)];
      groundTiles.set(rk, tiles);
      if (groundTiles.size > 3) groundTiles.delete(groundTiles.keys().next().value);
    }
    for (const [tile, units] of [[tiles[0], TILE], [tiles[1], TILE2]]) {
      const pat = q.createPattern(tile, 'repeat');
      if (pat.setTransform && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().scale(units / tile.width));
      q.fillStyle = pat;
      q.fillRect(x0, y0, w, h);
    }
  }

  // A run's floor (the sand, the things on it and the fog lying on it) is kept in one picture the
  // size of the screen that wraps around at its edges. When the view moves, only the strip that came
  // into sight is painted; each frame then copies the picture to the screen pixel for pixel, which
  // costs about what one plain fill does.
  let floorBuf = null, floorKey = '', floorX = 0, floorY = 0, floorOk = false;

  /** Paint the world rectangle [X, X + PW) x [Y, Y + PH) (device pixels) wherever it wraps in the floor. */
  function paintFloor(X, Y, PW, PH, res, fogK) {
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
        if (fogK) paintFog(q, u, v, uw, vh, 0, fogK);
        q.restore();
        y += ph;
      }
      x += pw;
    }
  }

  /**
   * The beach under the world rectangle (x0, y0, w, h), at the current resolution; o.fog lays fog on
   * it (still, at that strength). With a run's camera (the current resolution and whole device
   * pixels) it comes from the floor picture above; any other transform paints it straight.
   */
  function ground(ctx, x0, y0, w, h, o) {
    const res = (o && o.res) || curRes, fogK = (o && o.fog) || 0;
    const m = ctx.getTransform ? ctx.getTransform() : null;
    if (!m || m.b || m.c || Math.abs(m.a - res) > 1e-9 || Math.abs(m.d - res) > 1e-9 || m.e !== Math.round(m.e) || m.f !== Math.round(m.f)) {
      paintGround(ctx, x0, y0, w, h, res);
      if (fogK) paintFog(ctx, x0, y0, w, h, 0, fogK);
      return;
    }
    const BW = Math.ceil(w * res - 1e-6), BH = Math.ceil(h * res - 1e-6), key = res.toFixed(3) + ' ' + BW + 'x' + BH + ' ' + fogK;
    if (key !== floorKey) {
      if (!floorBuf) { floorBuf = makeCanvas(BW, BH); floorBuf.getContext('2d', { alpha: false }); }
      else { floorBuf.width = BW; floorBuf.height = BH; }
      floorKey = key; floorOk = false;
    }
    const vx = -m.e, vy = -m.f; // the screen's top left in device pixels of the world
    if (!floorOk || Math.abs(vx - floorX) >= BW || Math.abs(vy - floorY) >= BH) {
      paintFloor(vx, vy, BW, BH, res, fogK);
      floorOk = true;
    } else {
      // first the columns that came into sight, over the rows still held; then the rows
      if (vx > floorX) paintFloor(floorX + BW, floorY, vx - floorX, BH, res, fogK);
      else if (vx < floorX) paintFloor(vx, floorY, floorX - vx, BH, res, fogK);
      if (vy > floorY) paintFloor(vx, floorY + BH, BW, vy - floorY, res, fogK);
      else if (vy < floorY) paintFloor(vx, vy, BW, floorY - vy, res, fogK);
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

  let fogSprite = null;
  function fogPuff() {
    if (fogSprite) return fogSprite;
    fogSprite = makeCanvas(128, 128);
    const q = fogSprite.getContext('2d'), gl = q.createRadialGradient(64, 64, 0, 64, 64, 64);
    gl.addColorStop(0, 'rgba(224,231,238,1)'); gl.addColorStop(0.55, 'rgba(224,231,238,0.42)'); gl.addColorStop(1, 'rgba(224,231,238,0)');
    q.fillStyle = gl; q.fillRect(0, 0, 128, 128);
    return fogSprite;
  }
  let fogBuf = null;
  /**
   * Fog drifting over the beach, above the ground and below everyone (or on top, lighter). It is
   * soft anyway, so it is drawn at a quarter of the screen's pixels and stretched: one pass.
   */
  function fog(ctx, x0, y0, w, h, t, strength) {
    const drift = (t || 0) * 8, k = strength == null ? 1 : strength;
    const q = curRes / 4, bw = Math.max(1, Math.ceil(w * q)), bh = Math.max(1, Math.ceil(h * q));
    if (!fogBuf) fogBuf = makeCanvas(bw, bh);
    if (fogBuf.width !== bw || fogBuf.height !== bh) { fogBuf.width = bw; fogBuf.height = bh; }
    const b = fogBuf.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0); b.globalAlpha = 1; b.clearRect(0, 0, bw, bh);
    b.setTransform(q, 0, 0, q, -x0 * q, -y0 * q);
    paintFog(b, x0, y0, w, h, drift, k);
    ctx.drawImage(fogBuf, x0, y0, bw / q, bh / q);
  }

  /** The fog's puffs over the world rectangle (x0, y0, w, h), painted onto q in world units. */
  function paintFog(q, x0, y0, w, h, drift, k) {
    const G = 380, sp = fogPuff(), keep = q.globalAlpha;
    for (let gx = Math.floor((x0 - drift) / G) - 1; gx <= Math.floor((x0 + w - drift) / G) + 1; gx++) {
      for (let gy = Math.floor(y0 / G) - 1; gy <= Math.floor((y0 + h) / G) + 1; gy++) {
        const r = rng(gx * 7919 + gy * 104729 + 1013); r();
        const px = gx * G + r() * G + drift, py = gy * G + r() * G, rad = 170 + r() * 170;
        q.globalAlpha = (0.05 + r() * 0.07) * k;
        q.drawImage(sp, px - rad, py - rad * 0.42, rad * 2, rad * 0.84);
      }
    }
    q.globalAlpha = keep;
  }
  let nightSprite = null, nightKey = '';
  /** Night around the edges of the screen (screen space: call with the identity transform). */
  function night(ctx, w, h, strength) {
    const key = w + 'x' + h;
    if (!nightSprite || nightKey !== key) {
      const sw = 256, sh = Math.max(64, Math.round((256 * h) / w));
      nightSprite = makeCanvas(sw, sh); nightKey = key;
      const q = nightSprite.getContext('2d'), R = Math.hypot(sw, sh) / 2;
      const gl = q.createRadialGradient(sw / 2, sh / 2, R * 0.42, sw / 2, sh / 2, R);
      gl.addColorStop(0, 'rgba(12,16,30,0)'); gl.addColorStop(0.6, 'rgba(12,16,30,0.22)'); gl.addColorStop(1, 'rgba(12,16,30,0.55)');
      q.fillStyle = gl; q.fillRect(0, 0, sw, sh);
    }
    ctx.save(); ctx.globalAlpha = strength == null ? 1 : strength;
    ctx.drawImage(nightSprite, 0, 0, w, h);
    ctx.restore();
  }

  /** The lighthouse light sweeping over the beach now and then (first night). */
  function beam(ctx, x0, y0, w, h, t) {
    const period = 10, k = mod(t || 0, period) / period;
    if (k > 0.5) return;
    const s = k / 0.5, fade = Math.sin(s * Math.PI);
    const src = { x: x0 - w * 0.35, y: y0 - h * 0.9 }, cx = x0 + w / 2, cy = y0 + h / 2;
    const base = Math.atan2(cy - src.y, cx - src.x), a = base + (0.5 - s) * 1.1;
    const L = Math.hypot(w, h) * 2.2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const half = 0.12;
    if (ctx.createConicGradient) {
      // smooth from the middle of the beam to its edges
      const gl = ctx.createConicGradient(a - half, src.x, src.y), w = (half * 2) / TAU;
      const c = (k) => 'rgba(255,236,186,' + (k * fade).toFixed(4) + ')';
      gl.addColorStop(0, c(0)); gl.addColorStop(w * 0.25, c(0.04)); gl.addColorStop(w * 0.5, c(0.1)); gl.addColorStop(w * 0.75, c(0.04)); gl.addColorStop(w, c(0)); gl.addColorStop(1, c(0));
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.moveTo(src.x, src.y);
      ctx.lineTo(src.x + Math.cos(a - half) * L, src.y + Math.sin(a - half) * L);
      ctx.lineTo(src.x + Math.cos(a + half) * L, src.y + Math.sin(a + half) * L);
      ctx.closePath(); ctx.fill();
    } else {
      for (const [h, al] of [[0.11, 0.025], [0.07, 0.03], [0.035, 0.04]]) {
        ctx.fillStyle = 'rgba(255,236,186,' + (al * fade).toFixed(4) + ')';
        ctx.beginPath(); ctx.moveTo(src.x, src.y);
        ctx.lineTo(src.x + Math.cos(a - h) * L, src.y + Math.sin(a - h) * L);
        ctx.lineTo(src.x + Math.cos(a + h) * L, src.y + Math.sin(a + h) * L);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }

  // ================================================================ attacks (drawn live, optional)

  const fx = {
    /** Where a monster was beaten: a soft puff of fog opens and a little sand flies (12/6: no ink, it
     *  goes back into the fog). k 0..1. */
    puff: function (ctx, x, y, r, k) {
      ctx.save(); ctx.globalAlpha = (1 - k) * (1 - k * 0.3);
      ctx.fillStyle = 'rgba(250,247,238,0.42)';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.4, d = r * (0.2 + k * 0.75), s = r * (0.32 + k * 0.42) * (0.82 + (i % 3) * 0.14);
        circle(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6 - k * 9, s);
      }
      ctx.fill();
      ctx.fillStyle = 'rgba(250,247,238,0.5)'; ctx.beginPath(); circle(ctx, x, y - k * 9, r * (0.3 + k * 0.4)); ctx.fill();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + i * 1.3, d = r * (0.3 + k * 1.05) * (0.7 + (i % 3) * 0.2);
        ctx.beginPath(); circle(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.55 + k * k * 6, (1 - k) * (1.1 + (i % 2) * 0.7));
        ctx.fillStyle = i % 2 ? '#d3c19c' : '#a08d6c'; ctx.fill();
      }
      ctx.restore();
    },
    /** Pioneer: a cut through the front half circle (or arc radians, centred on angle). k 0..1 over its life. */
    slash: function (ctx, x, y, angle, radius, k, arc) {
      const span = arc || Math.PI;
      const a0 = angle - span / 2, a1 = angle + span / 2, sweep = Math.min(1, k * 2.2);
      const end = a0 + (a1 - a0) * sweep, fade = 1 - Math.max(0, (k - 0.45) / 0.55);
      ctx.save(); ctx.globalAlpha = fade;
      // a crescent that is thick in the middle of the swing and thin at both ends
      const start = Math.max(a0, end - span * 0.85), n = 14;
      ctx.beginPath();
      for (let i = 0; i <= n; i++) { const a = start + ((end - start) * i) / n; const rr = radius; if (i) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      for (let i = n; i >= 0; i--) { const a = start + ((end - start) * i) / n, w = Math.sin((i / n) * Math.PI) * 0.17 + 0.02; const rr = radius * (1 - w); ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      ctx.closePath();
      const gl = ctx.createRadialGradient(x, y, radius * 0.7, x, y, radius);
      gl.addColorStop(0, 'rgba(226,238,255,0.1)'); gl.addColorStop(0.8, 'rgba(236,244,255,0.6)'); gl.addColorStop(1, 'rgba(255,255,255,0.95)');
      ctx.fillStyle = gl; ctx.fill();
      ctx.lineWidth = 1.4; ctx.strokeStyle = rgba(INK, 0.55); ctx.stroke();
      ctx.restore();
    },
    /** Lookout: an arrow flying at angle; a dashed line behind it fades fast. */
    arrow: function (ctx, x, y, angle, trail) {
      ctx.save();
      if (trail) {
        ctx.setLineDash([5, 5]); ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(244,240,226,0.55)';
        ctx.beginPath(); ctx.moveTo(x - Math.cos(angle) * trail, y - Math.sin(angle) * trail); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.translate(x, y); ctx.rotate(angle);
      ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(4, 0); ctx.stroke();
      ctx.strokeStyle = WOOD[2]; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(4, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(2, -3.6); ctx.lineTo(3.4, 0); ctx.lineTo(2, 3.6); ctx.closePath(); ctx.fillStyle = STEEL[0]; ctx.fill(); ctx.lineWidth = 1.1; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-16, -4); ctx.lineTo(-13, 0); ctx.lineTo(-16, 4); ctx.closePath(); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
      ctx.restore();
    },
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
    /** Stargazer: the star bursts. k 0..1. */
    boom: function (ctx, x, y, r, k) {
      ctx.save(); ctx.globalAlpha = 1 - k;
      const R = r * (0.4 + 0.6 * k), gl = ctx.createRadialGradient(x, y, 0, x, y, R);
      gl.addColorStop(0, 'rgba(255,250,220,0.9)'); gl.addColorStop(0.6, 'rgba(255,214,120,0.45)'); gl.addColorStop(1, 'rgba(255,200,90,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,248,214,0.95)'; ctx.lineWidth = 2.2; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; ctx.moveTo(x + Math.cos(a) * R * 0.55, y + Math.sin(a) * R * 0.55); ctx.lineTo(x + Math.cos(a) * R * 1.05, y + Math.sin(a) * R * 1.05); }
      ctx.stroke(); ctx.restore();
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
    /** Healing in the light: drawn plus marks rising. k 0..1. */
    heal: function (ctx, x, y, k) {
      ctx.save(); ctx.globalAlpha = 1 - k;
      for (const [dx, dy, s] of [[-12, -6, 1], [10, -14, 0.8], [2, -26, 0.9]]) {
        const px = x + dx, py = y + dy - k * 22, a = 3.2 * s, b = 1.2 * s;
        ctx.beginPath(); ctx.moveTo(px - b, py - a); ctx.lineTo(px + b, py - a); ctx.lineTo(px + b, py - b); ctx.lineTo(px + a, py - b); ctx.lineTo(px + a, py + b); ctx.lineTo(px + b, py + b); ctx.lineTo(px + b, py + a); ctx.lineTo(px - b, py + a); ctx.lineTo(px - b, py + b); ctx.lineTo(px - a, py + b); ctx.lineTo(px - a, py - b); ctx.lineTo(px - b, py - b); ctx.closePath();
        ctx.fillStyle = '#fff6d6'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = INK; ctx.stroke();
      }
      ctx.restore();
    },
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
  const SAND = ['#d3c19c', '#a08d6c', '#ece0c4'];   // the beach at night, a little warmer so it reads small
  const MARK = ['#fff6d6', '#e6d3a6', '#ffffff'];   // the plus, the arrow up: cream
  const RIM = [247, 238, 219];                      // the paper rim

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

  /** Broadsword (the pioneer's): point up and to the right. */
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

  /** Healing: a heart with a plus (half your health from a crate, a share from the lamp). */
  function iconHeal(g, S) {
    figure(g, [
      { path: (q) => heartPath(q, 0, 3, 40), col: HEART, light: (q) => { q.fillStyle = 'rgba(255,240,228,0.6)'; q.beginPath(); ell(q, 20, -19, 9, 6, -0.6); q.fill(); } },
      { path: (q) => plusPath(q, 0, 2, 16.5, 5.8), col: MARK },
    ], S);
  }

  /** Every glimmer comes to you: a handful of glimmers, the same as the ones monsters leave (the old picture was sparkles). */
  function iconVacuum(g, S) {
    figure(g, [{ raw: (q) => { for (const [x, y, r] of [[-24, -21, 9.5], [-21, 27, 7], [10, 5, 15]]) sparkle(q, x, y, r, S); } }], S);
  }

  /** Screen-wide blast: a ragged burst, orange round yellow round a white-hot middle. */
  function iconBomb(g, S) {
    // n points between radius r and R; every point a little shorter or longer, so it is ragged, not a star
    const burst = (q, n, R, r, a0, wob) => {
      for (let i = 0; i < n * 2; i++) {
        const a = a0 + (i * Math.PI) / n, k = i % 2 ? r : R * (1 - (wob * ((i * 7) % 5)) / 5);
        if (i) q.lineTo(Math.cos(a) * k, Math.sin(a) * k); else q.moveTo(Math.cos(a) * k, Math.sin(a) * k);
      }
      q.closePath();
    };
    figure(g, [
      { raw: (q) => {
        const gl = q.createRadialGradient(0, 0, 8, 0, 0, 48); gl.addColorStop(0, 'rgba(255,226,150,0.6)'); gl.addColorStop(1, 'rgba(255,206,120,0)');
        q.fillStyle = gl; q.beginPath(); circle(q, 0, 0, 48); q.fill();
      } },
      { path: (q) => burst(q, 11, 45, 25, -Math.PI / 2, 0.2), col: EMBER },
      { path: (q) => burst(q, 9, 30, 16, -Math.PI / 2 + 0.24, 0.16), col: SUN, heavy: false },
      { path: (q) => circle(q, 0, 0, 10), col: WHITE, heavy: false, ink: false, light: (q) => { q.fillStyle = '#fffdf2'; q.beginPath(); circle(q, 1.5, -1.5, 7); q.fill(); } },
    ], S);
  }

  /** Every attack up a level: a big star with the arrow up in it. */
  function iconLegend(g, S) {
    figure(g, [
      { raw: (q) => { const gl = q.createRadialGradient(0, 3, 10, 0, 3, 48); gl.addColorStop(0, 'rgba(255,230,150,0.5)'); gl.addColorStop(1, 'rgba(255,220,130,0)'); q.fillStyle = gl; q.beginPath(); circle(q, 0, 3, 48); q.fill(); } },
      { path: (q) => star5(q, 0, 4, 44, 20, 0), col: SUN, light: (q) => { q.fillStyle = 'rgba(255,255,240,0.6)'; q.beginPath(); ell(q, 12, -12, 9, 6, -0.6); q.fill(); } },
      { path: (q) => upPath(q, 0, 6, 13), col: MARK },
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

  /** Dawn: the sun coming up out of the sea (you made it through the night). */
  function iconDawn(g, S) {
    const hy = 10;
    figure(g, [
      { raw: (q) => {
        for (let i = 0; i < 7; i++) {
          const a = -Math.PI + (Math.PI * (i + 0.5)) / 7, c = Math.cos(a), s = Math.sin(a);
          q.beginPath(); q.moveTo(c * 45, hy + s * 45); q.lineTo(c * 32 - s * 5, hy + s * 32 + c * 5); q.lineTo(c * 32 + s * 5, hy + s * 32 - c * 5); q.closePath();
          q.fillStyle = SUN[0]; q.fill(); q.lineWidth = S.il * 1.2; q.strokeStyle = INK; q.stroke();
        }
      } },
      { path: (q) => { q.moveTo(-27, hy); q.arc(0, hy, 27, Math.PI, 0, false); q.closePath(); }, col: SUN, light: (q) => { q.fillStyle = 'rgba(255,255,236,0.6)'; q.beginPath(); ell(q, 9, hy - 15, 8, 5, -0.4); q.fill(); } },
      { path: (q) => { q.moveTo(-44, hy); q.lineTo(44, hy); q.lineTo(41, hy + 25); q.quadraticCurveTo(0, hy + 31, -41, hy + 25); q.closePath(); }, col: C.sea,
        detail: (q) => {
          q.save(); q.strokeStyle = SUN[0]; q.lineWidth = 3; q.beginPath(); q.moveTo(-14, hy + 7); q.lineTo(14, hy + 7); q.moveTo(-8, hy + 14); q.lineTo(8, hy + 14); q.moveTo(-3, hy + 20); q.lineTo(3, hy + 20); q.stroke(); q.restore();
          q.beginPath(); q.moveTo(-36, hy + 9); q.quadraticCurveTo(-30, hy + 6, -24, hy + 9); q.moveTo(24, hy + 12); q.quadraticCurveTo(30, hy + 9, 36, hy + 12); q.stroke();
        } },
    ], S);
  }

  /** Fallen (a night lost): your lantern on its side, half in the sand, still lit, the flame still standing up. */
  function iconFallen(g, S) {
    // the lantern of the lamp picture, a size up, turned onto its side round o
    const o = { x: 1, y: -9 }, a = Math.PI / 2 - 0.1, K = 1.2, G = on(o, 0, 8 * K, a);
    const W = (fn) => (q) => { q.save(); q.translate(o.x, o.y); q.rotate(a); q.scale(K, K); fn(q); q.restore(); };
    // the sand: a low drift behind, and a lip of it over the lantern's lower edge
    const top = (q) => { q.moveTo(-44, 15); q.bezierCurveTo(-30, 3, -14, 5, 0, 3); q.bezierCurveTo(16, 2, 32, 1, 44, 13); };
    const drift = (q) => { top(q); q.bezierCurveTo(30, 24, -24, 25, -44, 15); q.closePath(); };
    const lipTop = (q) => { q.moveTo(-26, 9); q.bezierCurveTo(-16, 3, -4, 6, 6, 4.5); q.bezierCurveTo(16, 3.5, 24, 5, 29, 9); };
    const lip = (q) => { lipTop(q); q.bezierCurveTo(12, 14, -12, 14, -26, 9); q.closePath(); };
    const glass = (q) => { q.moveTo(-12, -6); q.lineTo(12, -6); q.lineTo(10.5, 22); q.lineTo(-10.5, 22); q.closePath(); };
    const sandLines = (path) => (q) => { q.beginPath(); path(q); q.stroke(); };
    figure(g, [
      { raw: (q) => {
        const gl = q.createRadialGradient(G.x, G.y, 6, G.x, G.y, 44); gl.addColorStop(0, 'rgba(255,226,140,0.55)'); gl.addColorStop(1, 'rgba(255,214,110,0)');
        q.fillStyle = gl; q.beginPath(); circle(q, G.x, G.y, 44); q.fill();
      } },
      { path: drift, col: SAND, heavy: false, ink: false, detail: sandLines(top),
        light: (q) => {
          q.save(); q.translate(G.x, 9); q.scale(1, 0.35);
          const gl = q.createRadialGradient(0, 0, 2, 0, 0, 38); gl.addColorStop(0, 'rgba(255,238,184,0.9)'); gl.addColorStop(1, 'rgba(255,228,160,0)');
          q.fillStyle = gl; q.beginPath(); circle(q, 0, 0, 38); q.fill(); q.restore();
        } },
      { path: W((q) => ringPath(q, 0, -19, 4.6, 2)), col: BRASS },
      { path: W(glass), col: GLASS,
        light: (q) => {
          const gl = q.createRadialGradient(G.x, G.y, 1, G.x, G.y, 18); gl.addColorStop(0, 'rgba(255,255,240,1)'); gl.addColorStop(1, 'rgba(255,240,180,0)');
          q.fillStyle = gl; q.fillRect(G.x - 20, G.y - 20, 40, 40);
          const x = G.x - 1, y = G.y - 9.5, k = 1.02;
          q.beginPath(); q.moveTo(x, y); q.bezierCurveTo(x + 4 * k, y + 5 * k, x + 6 * k, y + 9 * k, x + 5.5 * k, y + 12 * k); q.arc(x, y + 12 * k, 5.5 * k, 0, Math.PI, false); q.bezierCurveTo(x - 6 * k, y + 9 * k, x - 4 * k, y + 5 * k, x, y); q.closePath();
          q.fillStyle = EMBER[0]; q.fill(); q.beginPath(); ell(q, x, y + 13 * k, 2.4 * k, 3.4 * k, 0); q.fillStyle = '#fff6d0'; q.fill();
        } },
      { path: W((q) => { q.moveTo(-14, -5); q.bezierCurveTo(-13, -17, 13, -17, 14, -5); q.closePath(); }), col: BRASS },
      { path: W((q) => q.rect(-13, 21, 26, 7)), col: BRASS },
      { path: lip, col: SAND, heavy: false, ink: false, detail: sandLines(lipTop) },
    ], S);
  }

  /**
   * Retreat (back to town before dawn): you from behind, lantern in hand, walking up the road to the
   * town's gate (the arch in the wall, as in town), the town's light in its opening.
   */
  function iconRetreat(g, S) {
    const I = 12, O = 21, Y = -15, B = 0; // the arch: inner and outer radius, where it springs, its foot
    const opening = (q) => { q.moveTo(-I, B); q.lineTo(-I, Y); q.arc(0, Y, I, Math.PI, 0); q.lineTo(I, B); q.closePath(); };
    const arch = (q) => { q.moveTo(-O, B); q.lineTo(-O, Y); q.arc(0, Y, O, Math.PI, 0); q.lineTo(O, B); q.lineTo(I, B); q.lineTo(I, Y); q.arc(0, Y, I, 0, Math.PI, true); q.lineTo(-I, B); q.closePath(); };
    const wall = (side) => (q) => q.rect(side < 0 ? -43 : O - 2, -9, 43 - O + 2, 9 + B);
    const courses = (side) => (q) => {
      const x0 = side < 0 ? -43 : O, x1 = side < 0 ? -O : 43, mid = (x0 + x1) / 2;
      q.globalAlpha = 0.5; q.beginPath(); q.moveTo(x0, -4.5); q.lineTo(x1, -4.5); q.moveTo(mid - 3, -9); q.lineTo(mid - 3, -4.5); q.moveTo(mid + 5, -4.5); q.lineTo(mid + 5, B); q.stroke(); q.globalAlpha = 1;
    };
    const road = (q) => { q.moveTo(-I + 1, B); q.lineTo(I - 1, B); q.lineTo(31, 44); q.lineTo(-31, 44); q.closePath(); };
    const P = { x: -3, y: -3 }, L = { x: 15, y: 35 }, cloak = JOBS.pioneer.top, skin = SKINS.tan;
    const at = (fn) => local(P, 0, fn);
    figure(g, [
      { path: wall(-1), col: C.stone, detail: courses(-1) },
      { path: wall(1), col: C.stone, detail: courses(1) },
      { path: opening, col: GLASS, heavy: false, ink: false,
        light: (q) => { const gl = q.createRadialGradient(0, B, 2, 0, B, 26); gl.addColorStop(0, 'rgba(255,255,236,0.95)'); gl.addColorStop(1, 'rgba(255,240,190,0)'); q.fillStyle = gl; q.fillRect(-I, Y - I, I * 2, B - Y + I); } },
      { path: arch, col: C.stone, detail: (q) => {
        q.globalAlpha = 0.6; q.beginPath();
        for (let k = 1; k < 6; k++) { const b = Math.PI + (k * Math.PI) / 6; q.moveTo(Math.cos(b) * I, Y + Math.sin(b) * I); q.lineTo(Math.cos(b) * O, Y + Math.sin(b) * O); }
        q.stroke(); q.globalAlpha = 1;
      } },
      { path: (q) => { q.moveTo(-4, Y - I + 1); q.lineTo(4, Y - I + 1); q.lineTo(5.5, Y - O - 2.5); q.lineTo(-5.5, Y - O - 2.5); q.closePath(); }, col: C.stone },
      { path: road, col: SAND, heavy: false },
      // you, from behind: legs mid-step, coat, the arm with the lantern, the pack, the back of your head
      { raw: (q) => {
        const gl = q.createRadialGradient(L.x, L.y, 2, L.x, L.y, 17); gl.addColorStop(0, 'rgba(255,226,140,0.75)'); gl.addColorStop(1, 'rgba(255,214,110,0)');
        q.fillStyle = gl; q.beginPath(); circle(q, L.x, L.y, 17); q.fill();
      } },
      { path: at((q) => { q.rect(-8.5, 36, 6, 8); q.rect(1, 36, 6, 6); }), col: JOBS.pioneer.legs },
      { path: at((q) => { q.rect(-9.2, 42, 7.4, 4.4); q.rect(0.4, 40.5, 7.4, 3.8); }), col: JOBS.pioneer.boots },
      { path: at((q) => { q.moveTo(-12.5, 21); q.quadraticCurveTo(-0.5, 15.5, 11.5, 21); q.lineTo(14, 37); q.quadraticCurveTo(-0.5, 40.5, -15, 37); q.closePath(); }), col: cloak },
      { path: (q) => { q.moveTo(L.x - 4.6, L.y - 4.5); q.lineTo(L.x, L.y - 8.5); q.lineTo(L.x + 4.6, L.y - 4.5); q.closePath(); }, col: BRASS },
      { path: (q) => q.rect(L.x - 3.6, L.y - 4.5, 7.2, 8.5), col: GLASS, light: (q) => { q.fillStyle = 'rgba(255,255,240,0.85)'; q.fillRect(L.x - 1.6, L.y - 4.5, 3.2, 8.5); } },
      { path: (q) => q.rect(L.x - 4.6, L.y + 4, 9.2, 2.6), col: BRASS },
      { path: at((q) => tube(q, [{ x: 10.5, y: 22 }, { x: 17.5, y: 29.5 }], [3.4, 3])), col: cloak },
      { path: at((q) => circle(q, 17.8, 30.2, 2.6)), col: skin },
      { path: at((q) => { q.moveTo(-9, 21); q.lineTo(8, 21); q.quadraticCurveTo(9.5, 21, 9.5, 23); q.lineTo(9.5, 33); q.quadraticCurveTo(9.5, 35, 7.5, 35); q.lineTo(-8.5, 35); q.quadraticCurveTo(-10.5, 35, -10.5, 33); q.lineTo(-10.5, 23); q.quadraticCurveTo(-10.5, 21, -9, 21); q.closePath(); }), col: LEATHER,
        detail: at((q) => { q.beginPath(); q.moveTo(-10.5, 27); q.quadraticCurveTo(-0.5, 30, 9.5, 27); q.stroke(); q.beginPath(); circle(q, -0.5, 28.6, 1.3); q.fill(); }) },
      { path: at((q) => { ell(q, -7.6, 12.5, 2.2, 3, 0); ell(q, 6.6, 12.5, 2.2, 3, 0); }), col: skin },
      { path: at((q) => circle(q, -0.5, 11.5, 7.6)), col: HAIRS.chestnut,
        detail: at((q) => { q.globalAlpha = 0.55; q.beginPath(); q.moveTo(-3.5, 5); q.quadraticCurveTo(-5, 11, -3, 17); q.moveTo(2.5, 5.5); q.quadraticCurveTo(3.5, 11, 2, 17); q.stroke(); q.globalAlpha = 1; }) },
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

  /** Pioneer's sign: the round shield with the compass on it, north up, as it carries it. */
  function iconPioneer(g, S) {
    const N = JOBS.pioneer.neck, x = 0.6, y = -0.6;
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

  /** Settings: a brass cog with a dark axle hole. */
  function iconGear(g, S) {
    const N = 8, R = 41, r = 30, d = TAU / N, wt = d * 0.19, wr = d * 0.28;
    const cog = (q) => {
      q.moveTo(r * Math.cos(-wr), r * Math.sin(-wr));
      for (let i = 0; i < N; i++) {
        const a = i * d;
        q.lineTo(R * Math.cos(a - wt), R * Math.sin(a - wt));
        q.lineTo(R * Math.cos(a + wt), R * Math.sin(a + wt));
        q.lineTo(r * Math.cos(a + wr), r * Math.sin(a + wr));
        q.arc(0, 0, r, a + wr, a + d - wr);
      }
      q.closePath();
    };
    figure(g, [{
      path: cog, col: BRASS,
      light: (q) => { q.fillStyle = 'rgba(255,246,214,0.5)'; q.beginPath(); ell(q, 15, -17, 15, 8, -0.75); q.fill(); },
      detail: (q) => { q.beginPath(); circle(q, 0, 0, 18); q.stroke(); q.beginPath(); circle(q, 0, 0, 9.5); q.fill(); },
    }], S);
  }

  /** The bag: a leather satchel, its flap down and shut with a brass buckle, the strap over the top. */
  const SATCHEL = ['#9a6238', '#6b4120', '#c48e62'];
  function iconBag(g, S) {
    const strap = (q) => { q.moveTo(-28, -12); q.bezierCurveTo(-30, -52, 30, -52, 28, -12); q.lineTo(19, -12); q.bezierCurveTo(20, -40, -20, -40, -19, -12); q.closePath(); };
    const body = (q) => { q.moveTo(-41, -6); q.quadraticCurveTo(-41, -16, -31, -16); q.lineTo(31, -16); q.quadraticCurveTo(41, -16, 41, -6); q.lineTo(43, 31); q.quadraticCurveTo(43, 41, 33, 41); q.lineTo(-33, 41); q.quadraticCurveTo(-43, 41, -43, 31); q.closePath(); };
    const flap = (q) => { q.moveTo(-41, -6); q.quadraticCurveTo(-41, -16, -31, -16); q.lineTo(31, -16); q.quadraticCurveTo(41, -16, 41, -6); q.lineTo(40, 11); q.quadraticCurveTo(0, 25, -40, 11); q.closePath(); };
    figure(g, [
      { path: strap, col: LEATHER },
      { path: body, col: LEATHER, detail: (q) => { q.globalAlpha = 0.5; q.setLineDash([3.5, 4.5]); q.beginPath(); q.moveTo(-36, 34); q.lineTo(36, 34); q.stroke(); q.setLineDash([]); q.globalAlpha = 1; } },
      { path: flap, col: SATCHEL, light: (q) => { q.fillStyle = 'rgba(255,236,206,0.35)'; q.beginPath(); ell(q, 18, -8, 14, 5, -0.15); q.fill(); },
        detail: (q) => { q.globalAlpha = 0.5; q.setLineDash([3.5, 4.5]); q.beginPath(); q.moveTo(-36, -10); q.lineTo(36, -10); q.stroke(); q.setLineDash([]); q.globalAlpha = 1; } },
      { path: (q) => q.rect(-9, 9, 18, 16), col: BRASS, detail: (q) => { q.beginPath(); q.rect(-4, 13.5, 8, 7); q.stroke(); } },
    ], S);
  }

  /**
   * A sack (items.md 4b): what the Sea Serpent and the Island Fish leave, cloth gathered and tied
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
  const WEAPON_KEY = { blade: 'pioneer', bow: 'lookout', staff: 'stargazer', pole: 'lamplighter' };
  // [middle along the weapon from the hand, how much to grow it]: the sword is short, the staff long
  const WEAPON_FIT = { pioneer: [-12.3, 2.15], lookout: [-1.2, 1.7], stargazer: [-24, 1.22], lamplighter: [-19, 1.4] };
  const HAT_FIT = { straw: [1.4, -19.5, 1.45], fincrest: [0, -17.3, 1.85], treehat: [0.3, -19.2, 1.7] };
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
    const J = Object.assign({}, JOBS.pioneer, G ? { top: G.top, vest: G.vest || JOBS.pioneer.vest } : {});
    const T = (fn) => fn, list = [];
    if (G && G.cape) list.push({ path: (q) => {
      q.moveTo(-9.6, -18.4); q.quadraticCurveTo(-16.6, -4, -16, 13.6);
      for (const p of [[-12.6, 10.4], [-9.6, 15.6], [-6.4, 10.8], [-3.2, 16.2], [0.2, 11], [3.6, 15.8], [6.8, 10.6], [10.2, 15.4], [13.4, 10.6]]) q.lineTo(p[0], p[1]);
      q.lineTo(16, 13.6); q.quadraticCurveTo(16.6, -4, 8.6, -18.4); q.closePath();
    }, col: G.cape });
    list.push(sleevePart({ x: -8.2, y: -15.4 }, { x: -14, y: -8.4 }, { x: -15.8, y: -6 }, J.top, false));
    list.push(sleevePart({ x: 7.4, y: -15.4 }, { x: 13.2, y: -8.4 }, { x: 15, y: -6 }, J.top, false));
    const top = list.length;
    torsoParts(list, 'pioneer', J, null, { H: { x: 0, y: 0 }, L: 0 });
    list.length = top + (G ? 3 : 1); // the top and its vest panels; not the pioneer's own belt and scarf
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
  PIECE_ICONS['part.hand'] = (g, S) => drawAlone(g, S, weaponAlone('pioneer', {}), true);
  const FLAT = new Set(Object.keys(PIECE_ICONS).filter((k) => k.startsWith('part.'))); // no paper rim: an outline, not a sticker

  const ICON = {
    slash: iconSlash, arrow: iconArrow, star: iconStar, lamp: iconLamp,
    stew: iconStew, tailwind: iconTailwind, courage: iconCourage, lodestone: iconLodestone,
    heal: iconHeal, heal30: iconHeal, vacuum: iconVacuum, bomb: iconBomb, legend: iconLegend, dawn: iconDawn,
    fallen: iconFallen, retreat: iconRetreat,
    'slot.power': iconPower, 'slot.area': iconArea, 'slot.speed': iconSpeed, 'slot.hp': iconHp, 'slot.move': iconMove, 'slot.pickup': iconLodestone,
    'stat.dmg': iconPower, 'stat.arc': iconArea, 'stat.blast': iconArea, 'stat.radius': iconArea, 'stat.cd': iconTime, 'stat.heal': iconHeal,
    'stat.pierce': iconPierce,
    pioneer: iconPioneer, lookout: iconLookout, stargazer: iconStargazer, lamplighter: iconLamplighter, gear: iconGear, bag: iconBag, sack: iconSack,
  };
  Object.assign(ICON, PIECE_ICONS);
  ICON.dancer = iconDancer; // the fifth job (jobs.md 14, 12/6 evening)
  // World pictures as small pictures: the part that says who it is, fitted to the square.
  const FIT = {
    light: { x0: -30, y0: -30, x1: 30, y1: 30 },
    gate: { x0: -66, y0: -130, x1: 80, y1: 12 },   // the arch and its lantern (My Stats: nights you went out)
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
    if (!own && !sp) return null;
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
        sp.paint(q, iconStyle(u * f), sp.anims ? 'idle' : null, A.still || 0, code === 'light' ? { tier: 1 } : NONE);
      };
    }
    draw(g, px / 2, px / 2, iconFit(draw, size, res, rim, 1.45 * iconStyle(u).lw * u * res));
    if (!FLAT.has(code)) { // a slot's grey outline stays flat
      if (own) finish(g, paperGrain, 0.14, 0); else finish(g, sp.texture, sp.alpha || 0, 0);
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

  /**
   * The boss's shot, pointing +x: a drop of the water the whale blows (12/6: water, not ink), pale
   * blue with a shine and the book's brown line, two small drops behind. It hurts, so as with every
   * harmful thing an orange glow round it and an orange edge on its front, not colour alone.
   */
  const DROP = ['#f0fbff', '#a9def5', '#62b3d9'], DROP_LINE = '#4a2e1f';
  function paintShot(g, R) {
    const gl = g.createRadialGradient(0, 0, R * 0.3, 0, 0, R * 2.2);
    gl.addColorStop(0, rgba(DANGER, 0.55)); gl.addColorStop(1, rgba(DANGER, 0));
    g.fillStyle = gl; g.beginPath(); circle(g, 0, 0, R * 2.2); g.fill();
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.fillStyle = DROP[1]; g.strokeStyle = DROP_LINE; g.lineWidth = Math.max(0.9, R * 0.1);
    g.beginPath(); circle(g, -R * 1.85, -R * 0.32, R * 0.28); g.fill(); g.stroke();
    g.beginPath(); circle(g, -R * 2.4, R * 0.24, R * 0.19); g.fill(); g.stroke();
    const drop = (q) => { q.moveTo(-R * 1.6, 0); q.bezierCurveTo(-R * 0.95, -R * 0.5, -R * 0.6, -R, 0, -R); q.arc(0, 0, R, -Math.PI / 2, Math.PI / 2, false); q.bezierCurveTo(-R * 0.6, R, -R * 0.95, R * 0.5, -R * 1.6, 0); q.closePath(); };
    const body = g.createRadialGradient(R * 0.15, -R * 0.35, R * 0.1, 0, 0, R * 1.25);
    body.addColorStop(0, DROP[0]); body.addColorStop(0.55, DROP[1]); body.addColorStop(1, DROP[2]);
    g.beginPath(); drop(g); g.fillStyle = body; g.fill();
    g.lineWidth = Math.max(1.2, R * 0.15); g.strokeStyle = DROP_LINE; g.stroke();
    g.beginPath(); g.ellipse(R * 0.22, -R * 0.42, R * 0.34, R * 0.19, -0.35, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.92)'; g.fill();
    g.beginPath(); g.arc(0, 0, R * 1.22, -1.05, 1.05); g.strokeStyle = DANGER; g.lineWidth = Math.max(1.4, R * 0.2); g.stroke();
  }
  fx.shot = function (ctx, x, y, angle, r) {
    const R = r || 9, box = { x0: -R * 2.6, y0: -R * 2.3, x1: R * 2.3, y1: R * 2.3 };
    const p = picture('shot|' + R + '|' + curRes.toFixed(3), box, 1, curRes, (g) => paintShot(g, R));
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle || 0);
    ctx.drawImage(p.c, p.x0, p.y0, p.w, p.h);
    ctx.restore();
  };

  // ---------------------------------------------------------------- the plaza's floor

  // The quay you land on: old planks running across, nailed at the joints, dark with the night.
  // A tile of six planks repeats; the joints step along so no seam lines up with the one above.
  const QW = 680, QP = 34, QH = QP * 6;
  function paintQuay(q) {
    const tones = ['#5a4836', '#534231', '#604c38', '#4e3e2f', '#5c4733'];
    for (let row = 0; row < 6; row++) {
      const y = row * QP, j0 = (row * 97) % 170;
      for (let k = -1; k < 5; k++) {
        // a row holds four planks per tile: planks k and k + 4 are the same plank, so the tile's edges meet
        const r = rng(611 + row * 17 + (((k % 4) + 4) % 4) * 5), x = j0 + k * 170, wseg = 170;
        q.fillStyle = tones[Math.floor(r() * tones.length)]; q.fillRect(x, y, wseg, QP);
        // light from the top: a paler upper edge, a darker lower edge
        q.fillStyle = 'rgba(255,236,200,0.07)'; q.fillRect(x, y + 1.5, wseg, QP * 0.35);
        q.fillStyle = 'rgba(16,10,6,0.18)'; q.fillRect(x, y + QP * 0.72, wseg, QP * 0.28);
        // grain
        q.strokeStyle = 'rgba(28,18,10,0.32)'; q.lineWidth = 0.9;
        for (let n = 0; n < 3; n++) {
          const gy = y + 6 + r() * (QP - 12), ph = r() * TAU;
          q.beginPath(); q.moveTo(x + 6, gy);
          for (let s = 6; s <= wseg - 6; s += 8) q.lineTo(x + s, gy + Math.sin(s * 0.06 + ph) * 1.6);
          q.stroke();
        }
        if (r() < 0.45) {
          const kx = x + 30 + r() * (wseg - 60), ky = y + 10 + r() * (QP - 20);
          q.beginPath(); ell(q, kx, ky, 5, 2.6, 0); q.strokeStyle = 'rgba(28,18,10,0.5)'; q.lineWidth = 1; q.stroke();
          q.beginPath(); ell(q, kx, ky, 1.8, 1, 0); q.fillStyle = 'rgba(28,18,10,0.55)'; q.fill();
        }
        // nails either side of the joint
        q.fillStyle = 'rgba(22,15,10,0.8)';
        for (const nx of [x + 6, x + wseg - 6]) for (const ny of [y + 8, y + QP - 8]) { q.beginPath(); circle(q, nx, ny, 1.6); q.fill(); }
        q.fillStyle = 'rgba(255,240,210,0.25)';
        for (const nx of [x + 6, x + wseg - 6]) for (const ny of [y + 8, y + QP - 8]) { q.beginPath(); circle(q, nx + 0.5, ny - 0.5, 0.6); q.fill(); }
        // the joint
        q.strokeStyle = 'rgba(20,13,8,0.9)'; q.lineWidth = 2; q.beginPath(); q.moveTo(x, y); q.lineTo(x, y + QP); q.stroke();
      }
      // the gap between planks
      q.strokeStyle = 'rgba(18,12,8,0.92)'; q.lineWidth = 2.4; q.beginPath(); q.moveTo(0, y); q.lineTo(QW, y); q.stroke();
      q.strokeStyle = 'rgba(255,236,200,0.08)'; q.lineWidth = 1; q.beginPath(); q.moveTo(0, y + 1.8); q.lineTo(QW, y + 1.8); q.stroke();
    }
  }
  const quayTiles = new Map();
  /** The quay's planks over the world rectangle (x0, y0, w, h), at the current resolution. */
  function quay(ctx, x0, y0, w, h) {
    const rk = curRes.toFixed(3);
    let tile = quayTiles.get(rk);
    if (!tile) {
      // not square: a tile canvas QW wide and QH tall
      const pw = Math.max(32, Math.min(2048, Math.round(QW * curRes))), ph = Math.max(32, Math.min(2048, Math.round(QH * curRes)));
      tile = makeCanvas(pw, ph);
      const q = tile.getContext('2d');
      q.setTransform(pw / QW, 0, 0, ph / QH, 0, 0);
      paintQuay(q);
      q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-atop'; q.globalAlpha = 0.22; q.fillStyle = paperGrain(q); q.fillRect(0, 0, pw, ph);
      quayTiles.set(rk, tile);
      if (quayTiles.size > 3) quayTiles.delete(quayTiles.keys().next().value);
    }
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat.setTransform && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().scale(QW / tile.width, QH / tile.height));
    ctx.fillStyle = pat;
    ctx.fillRect(x0, y0, w, h);
  }
  /** The quay's edge along the water at y, from x0 to x1: a heavy beam with bolts. */
  function quayEdge(ctx, x0, x1, y) {
    ctx.save();
    ctx.fillStyle = '#3e2f22'; ctx.fillRect(x0, y - 7, x1 - x0, 14);
    ctx.fillStyle = 'rgba(255,236,200,0.12)'; ctx.fillRect(x0, y - 7, x1 - x0, 3);
    ctx.fillStyle = 'rgba(12,8,5,0.5)'; ctx.fillRect(x0, y + 4, x1 - x0, 3);
    ctx.strokeStyle = 'rgba(14,9,6,0.95)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x0, y - 7); ctx.lineTo(x1, y - 7); ctx.moveTo(x0, y + 7); ctx.lineTo(x1, y + 7); ctx.stroke();
    for (let x = Math.ceil(x0 / 64) * 64 + 20; x < x1; x += 64) {
      ctx.beginPath(); circle(ctx, x, y, 2.4); ctx.fillStyle = '#20160e'; ctx.fill();
      ctx.beginPath(); circle(ctx, x + 0.6, y - 0.7, 0.9); ctx.fillStyle = 'rgba(255,240,210,0.35)'; ctx.fill();
    }
    ctx.restore();
  }


  // ---------------------------------------------------------------- the town's plaza

  // Worn flagstones in rows, the joints stepping along, cool grey at dusk. A tile of five rows
  // repeats; each row's stones fill its width exactly, so it wraps. Cracks, moss and old stains
  // lie on a second tile of another size, so the two together do not visibly repeat.
  const FW = 640, FP = 40, FH = FP * 5;
  function paintFlags(q) {
    const tones = ['#57535d', '#514d57', '#5b5760', '#55515a', '#5d5862'];
    q.fillStyle = '#302d36'; q.fillRect(0, 0, FW, FH);
    for (let row = 0; row < 5; row++) {
      const y = row * FP, r = rng(907 + row * 31), ws = [];
      for (let sum = 0; sum < FW;) {
        let wv = 44 + Math.floor(r() * 46);
        if (FW - sum - wv < 40) wv = FW - sum;
        ws.push(wv); sum += wv;
      }
      const j0 = (row * 173) % FW;
      for (const rep of [-FW, 0]) {
        let x = j0 + rep;
        for (let i = 0; i < ws.length; i++) {
          const rs = rng(1301 + row * 59 + i * 7), w = ws[i], tone = tones[Math.floor(rs() * tones.length)];
          q.beginPath(); q.moveTo(x + 4, y + 2); q.lineTo(x + w - 4, y + 2); q.quadraticCurveTo(x + w - 1.5, y + 2, x + w - 1.5, y + 5);
          q.lineTo(x + w - 1.5, y + FP - 4.5); q.quadraticCurveTo(x + w - 1.5, y + FP - 1.5, x + w - 4.5, y + FP - 1.5);
          q.lineTo(x + 4.5, y + FP - 1.5); q.quadraticCurveTo(x + 1.5, y + FP - 1.5, x + 1.5, y + FP - 4.5);
          q.lineTo(x + 1.5, y + 5); q.quadraticCurveTo(x + 1.5, y + 2, x + 4, y + 2); q.closePath();
          q.fillStyle = tone; q.fill();
          q.save(); q.clip();
          q.fillStyle = 'rgba(255,240,220,0.07)'; q.fillRect(x, y, w, FP * 0.34);
          q.fillStyle = 'rgba(12,10,18,0.2)'; q.fillRect(x, y + FP * 0.7, w, FP * 0.3);
          q.fillStyle = 'rgba(20,16,24,0.25)';
          for (let n = 0; n < 3; n++) { q.beginPath(); circle(q, x + 6 + rs() * (w - 12), y + 6 + rs() * (FP - 12), 0.8 + rs() * 1.1); q.fill(); }
          q.restore();
          q.strokeStyle = 'rgba(16,12,20,0.4)'; q.lineWidth = 1.2; q.stroke();
          x += w;
        }
      }
    }
  }
  const MW = 452, MH = 316;
  function paintFlagMarks(q) {
    const r = rng(4242);
    for (let i = 0; i < 3; i++) {
      const sx = 40 + r() * (MW - 80), sy = 30 + r() * (MH - 60), rx = 26 + r() * 30;
      q.save(); q.translate(sx, sy); q.scale(1, 0.55);
      const gl = q.createRadialGradient(0, 0, 0, 0, 0, rx);
      gl.addColorStop(0, 'rgba(14,12,22,0.16)'); gl.addColorStop(1, 'rgba(14,12,22,0)');
      q.fillStyle = gl; q.beginPath(); circle(q, 0, 0, rx); q.fill(); q.restore();
    }
    q.strokeStyle = 'rgba(18,14,22,0.55)'; q.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      let cx = 20 + r() * (MW - 50), cy = 14 + r() * (MH - 50);
      q.beginPath(); q.moveTo(cx, cy);
      for (let k = 0; k < 4; k++) { cx += (r() - 0.5) * 12; cy += 4 + r() * 6; q.lineTo(cx, cy); }
      q.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const mx = 12 + r() * (MW - 24), my = 12 + r() * (MH - 24);
      q.fillStyle = rgba(MOSS[1], 0.7); q.beginPath(); ell(q, mx, my, 3.4, 5.4, 0); q.fill();
      q.fillStyle = rgba(MOSS[0], 0.6); q.beginPath(); ell(q, mx + 0.6, my - 1.2, 2, 3, 0); q.fill();
    }
  }
  const flagTiles = new Map();
  /** A tile canvas tw x th world units at the current resolution, painted once per resolution. */
  function townTile(name, tw, th, paint) {
    const rk = name + curRes.toFixed(3);
    let tile = flagTiles.get(rk);
    if (!tile) {
      const pw = Math.max(32, Math.min(2048, Math.round(tw * curRes))), ph = Math.max(32, Math.min(2048, Math.round(th * curRes)));
      tile = makeCanvas(pw, ph);
      const q = tile.getContext('2d');
      q.setTransform(pw / tw, 0, 0, ph / th, 0, 0);
      paint(q);
      q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-atop'; q.globalAlpha = 0.22; q.fillStyle = paperGrain(q); q.fillRect(0, 0, pw, ph);
      flagTiles.set(rk, tile);
      if (flagTiles.size > 6) flagTiles.delete(flagTiles.keys().next().value);
    }
    return tile;
  }
  /** The plaza's flagstones over the world rectangle (x0, y0, w, h), at the current resolution. */
  function townFloor(ctx, x0, y0, w, h) {
    for (const [tile, tw, th] of [[townTile('f', FW, FH, paintFlags), FW, FH], [townTile('m', MW, MH, paintFlagMarks), MW, MH]]) {
      const pat = ctx.createPattern(tile, 'repeat');
      if (pat.setTransform && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().scale(tw / tile.width, th / tile.height));
      ctx.fillStyle = pat;
      ctx.fillRect(x0, y0, w, h);
    }
  }

  /**
   * Along the top of the plaza, from top down to the wall's foot: the dusk and the fog beyond the
   * wall, a shape in it far bigger than the gate (a hill, a tree or something alive: nobody can
   * tell), the road leaving through the gate's gap, the wall's stakes and a few houses by it.
   * t: seconds (0 keeps the fog still).
   */
  function townWall(ctx, x0, x1, top, foot, gateX, t) {
    const w = x1 - x0, u = SPEC.gate.size / 100, gap = ((GATE.inner + GATE.outer) / 2) * u;
    const far = foot - 46, hgt = Math.max(30, far - top);
    ctx.save();
    let gl = ctx.createLinearGradient(0, top, 0, foot);
    gl.addColorStop(0, '#161c30'); gl.addColorStop(0.55, '#2b3050'); gl.addColorStop(1, '#4b4664');
    ctx.fillStyle = gl; ctx.fillRect(x0, top, w, foot - top);
    // the shape in the fog, off to one side of the road
    const cx = gateX + Math.min(230, w * 0.22), H = clamp(hgt * 0.7, 40, 230), B = foot - 24, P = far - H;
    ctx.fillStyle = 'rgba(34,38,62,0.92)';
    ctx.beginPath(); ctx.moveTo(cx - 200, B);
    ctx.bezierCurveTo(cx - 150, B - H * 0.5, cx - 110, P + H * 0.24, cx - 56, P + H * 0.12);
    ctx.bezierCurveTo(cx - 24, P + 2, cx + 18, P - 2, cx + 46, P + H * 0.1);
    ctx.bezierCurveTo(cx + 116, P + H * 0.22, cx + 160, B - H * 0.5, cx + 210, B);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(34,38,62,0.92)'; ctx.lineCap = 'round';
    for (const [bx, dir] of [[cx - 22, -1], [cx + 24, 1]]) {
      const by = P + 6, tipx = bx + dir * H * 0.16, tipy = P - H * 0.34;
      ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + dir * 2, (by + tipy) / 2, tipx, tipy); ctx.stroke();
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(bx + dir * H * 0.05, P - H * 0.12); ctx.lineTo(bx + dir * H * 0.2, P - H * 0.2); ctx.stroke();
    }
    // the ground beyond the wall, dark, running off into the fog, and the road out on it
    const gy = foot - 84;
    gl = ctx.createLinearGradient(0, gy, 0, foot);
    gl.addColorStop(0, 'rgba(38,40,58,0)'); gl.addColorStop(0.45, 'rgba(38,40,58,0.85)'); gl.addColorStop(1, '#23242f');
    ctx.fillStyle = gl; ctx.fillRect(x0, gy, w, foot - gy);
    const vy = foot - GATE.inner * u * 2.3, rw = GATE.inner * u * 0.62;
    gl = ctx.createLinearGradient(0, vy, 0, foot);
    gl.addColorStop(0, 'rgba(150,140,126,0)'); gl.addColorStop(0.55, 'rgba(150,140,126,0.6)'); gl.addColorStop(1, 'rgba(168,156,138,0.95)');
    ctx.fillStyle = gl; ctx.beginPath();
    ctx.moveTo(gateX - rw, foot); ctx.quadraticCurveTo(gateX - rw * 0.4, (vy + foot) / 2, gateX - 1.5, vy);
    ctx.lineTo(gateX + 1.5, vy); ctx.quadraticCurveTo(gateX + rw * 0.4, (vy + foot) / 2, gateX + rw, foot); ctx.closePath(); ctx.fill();
    // drifting bands of fog over it all
    for (let k = 0; k < 3; k++) {
      const by = top + (far - top) * (0.3 + k * 0.28), period = 440, rx = 250, ry = 20 + k * 6;
      const off = mod((t || 0) * (5 + k * 3) + k * 150, period);
      for (let bx = x0 - period + off; bx < x1 + rx; bx += period) {
        ctx.save(); ctx.translate(bx, by); ctx.scale(1, ry / rx);
        const fg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        fg.addColorStop(0, 'rgba(206,204,228,0.2)'); fg.addColorStop(1, 'rgba(206,204,228,0)');
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
    gl = ctx.createLinearGradient(0, foot - 70, 0, foot - 30);
    gl.addColorStop(0, 'rgba(120,118,150,0)'); gl.addColorStop(1, 'rgba(120,118,150,0.28)');
    ctx.fillStyle = gl; ctx.fillRect(x0, foot - 70, w, 40);
    // the wall's shadow on the stones, then the wall, open where the gate stands
    gl = ctx.createLinearGradient(0, foot, 0, foot + 16);
    gl.addColorStop(0, 'rgba(10,10,18,0.45)'); gl.addColorStop(1, 'rgba(10,10,18,0)');
    ctx.fillStyle = gl; ctx.fillRect(x0, foot, w, 16);
    ctx.beginPath(); ctx.rect(x0, foot - 90, gateX - gap - x0, 100); ctx.rect(gateX + gap, foot - 90, x1 - gateX - gap, 100); ctx.clip();
    const P0 = FENCE.n * FENCE.step;
    for (let x = Math.floor(x0 / P0) * P0; x < x1; x += P0) draw(ctx, 'fence', x, foot, { still: true });
    ctx.restore();
    // a few houses by the wall, away from the gate
    let n = 0;
    for (const off of [70, 200]) {
      for (const side of [-1, 1]) {
        const hx = side < 0 ? x0 + off : x1 - off;
        if (Math.abs(hx - gateX) < gap + 130) continue;
        draw(ctx, 'house', hx, foot, { t: t, phase: n * 0.37, v: (off === 70) === (side < 0) ? 0 : 1, still: !t });
        n++;
      }
    }
  }

  // ================================================================ the opening

  /*
   * The opening (world-full.md), played once when a character is made. The page times the five
   * pictures, skips them on any key or tap and writes the only words (the last picture's line);
   * everything else is drawn here, from the character's job and look:
   *   0 an old bookshop at night: a big old map on the desk, Fog Harbor in fog in the middle, the
   *     sea monsters round it, and beyond them a wide yellowed blank
   *   1 your hand touches the blank, the ink climbs it, and you fall into the map
   *   2 the ink draws you, line by line, then your colours, and last the weapon in your hand
   *   3 you land on the quay; the lighthouse lights; your job's master nods at the guild's door
   *   4 night: beyond the sea, the blank rises
   */
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = (k) => k * k * (3 - 2 * k);
  const seg = (f, a, b) => clamp((f - a) / (b - a), 0, 1);

  /** A closed wobbly loop round (cx, cy): an island, a blot. */
  function blob(q, cx, cy, rx, ry, n, seed, jit) {
    const r = rng(seed), P = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, k = 1 + (r() - 0.5) * jit;
      P.push({ x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k });
    }
    const nx = (i) => P[(i + 1) % n];
    q.moveTo((P[n - 1].x + P[0].x) / 2, (P[n - 1].y + P[0].y) / 2);
    for (let i = 0; i < n; i++) q.quadraticCurveTo(P[i].x, P[i].y, (P[i].x + nx(i).x) / 2, (P[i].y + nx(i).y) / 2);
    q.closePath();
  }

  /** The blank paper you fall onto (picture 2's ground), over the whole screen. */
  function blankPaper(ctx, w, h) {
    ctx.fillStyle = PAPER[0]; ctx.fillRect(0, 0, w, h);
    const pat = paperGrain(ctx);
    if (pat.setTransform && typeof DOMMatrix !== 'undefined') pat.setTransform(new DOMMatrix().scale(1 / curRes));
    ctx.save(); ctx.globalAlpha = 0.3; ctx.fillStyle = pat; ctx.fillRect(0, 0, w, h); ctx.restore();
    const R = Math.hypot(w, h) / 2, vg = ctx.createRadialGradient(w / 2, h / 2, R * 0.35, w / 2, h / 2, R);
    vg.addColorStop(0, 'rgba(150,104,48,0)'); vg.addColorStop(1, 'rgba(150,104,48,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  }

  // -------- 0 and 1: the map on the bookshop's desk (map units: 145 x 100 round its middle)

  const MAP_W = 145, MAP_H = 100, MAP_TILT = -0.035;
  const MAP_MONSTERS = [   // where each animal's feet are on the map, and its scale
    { name: 'kingpenguin', x: -28, y: -5, s: 0.2, ph: 0 },
    { name: 'flyfish', x: 27, y: -11, s: 0.4, ph: 0.4, flip: true },
    { name: 'crab', x: 24, y: 23, s: 0.36, ph: 0 },
    { name: 'whale', x: -22, y: 24, s: 0.12, ph: 0 },
  ];

  /** The map's paper: a little ragged, its top right corner turned over. */
  function mapEdge(q) {
    const r = rng(5150), hw = MAP_W / 2, hh = MAP_H / 2, P = [];
    const side = (x0, y0, x1, y1, n) => {
      for (let i = 0; i < n; i++) P.push({ x: lerp(x0, x1, i / n) + (r() - 0.5) * 0.8, y: lerp(y0, y1, i / n) + (r() - 0.5) * 0.8 });
    };
    side(-hw, -hh, hw - 11, -hh, 20);
    side(hw - 11, -hh, hw, -hh + 10, 2);
    side(hw, -hh + 10, hw, hh, 14);
    side(hw, hh, -hw, hh, 22);
    side(-hw, hh, -hw, -hh, 14);
    q.moveTo(P[0].x, P[0].y);
    for (let i = 1; i < P.length; i++) q.lineTo(P[i].x, P[i].y);
    q.closePath();
  }

  function paintMap(g, S) {
    const hw = MAP_W / 2, hh = MAP_H / 2;
    g.lineJoin = 'round'; g.lineCap = 'round';
    // its shadow on the desk, then the yellowed paper, darker toward its edges
    g.save(); g.translate(1.4, 2.2); g.beginPath(); mapEdge(g); g.fillStyle = 'rgba(10,5,2,0.5)'; g.fill(); g.restore();
    const pg = g.createRadialGradient(-8, -6, 6, 0, 0, 95);
    pg.addColorStop(0, '#f4e6c2'); pg.addColorStop(0.6, '#e5cd94'); pg.addColorStop(1, '#c09a58');
    g.beginPath(); mapEdge(g); g.fillStyle = pg; g.fill();
    g.save(); g.beginPath(); mapEdge(g); g.clip();
    // old stains, the ring a cup left, the folds
    for (const s of [[-50, -28, 14, 0.14], [47, 33, 12, 0.11], [-6, 40, 10, 0.08], [30, -38, 9, 0.07]]) {
      const sg = g.createRadialGradient(s[0], s[1], 0, s[0], s[1], s[2]);
      sg.addColorStop(0, 'rgba(140,88,34,' + s[3] + ')'); sg.addColorStop(1, 'rgba(140,88,34,0)');
      g.fillStyle = sg; g.fillRect(s[0] - s[2], s[1] - s[2], s[2] * 2, s[2] * 2);
    }
    g.strokeStyle = 'rgba(118,74,28,0.3)'; g.lineWidth = 1; g.beginPath(); circle(g, -55, 31, 8.4); g.stroke();
    g.lineWidth = 0.5; g.beginPath(); circle(g, -55, 31, 7.6); g.stroke();
    for (const c of [[0, -hh, 0, hh], [-hw, 0, hw, 0]]) {
      g.lineWidth = S.il * 1.4;
      g.strokeStyle = 'rgba(105,66,24,0.2)'; g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(c[2], c[3]); g.stroke();
      g.strokeStyle = 'rgba(255,250,232,0.3)'; g.beginPath(); g.moveTo(c[0] + 0.6, c[1] + 0.6); g.lineTo(c[2] + 0.6, c[3] + 0.6); g.stroke();
    }
    // what is drawn: a pale sea whose waves thin out where the drawing stops, then only the blank
    g.save(); g.translate(0, 1); g.scale(1, 33 / 47);
    const sea = g.createRadialGradient(0, 0, 0, 0, 0, 50);
    sea.addColorStop(0, 'rgba(84,124,138,0.26)'); sea.addColorStop(0.78, 'rgba(84,124,138,0.2)'); sea.addColorStop(1, 'rgba(84,124,138,0)');
    g.fillStyle = sea; g.fillRect(-52, -52, 104, 104);
    g.restore();
    const wr = rng(99);
    g.lineWidth = S.il * 0.9;
    for (let row = 0, y = -36; y < 38; y += 4.4, row++) {
      for (let x = -52 + (row % 2) * 3.2; x < 52; x += 6.4) {
        const px = x + (wr() - 0.5) * 1.6, py = y + (wr() - 0.5) * 1.2;
        const a = 0.62 * seg(1.06 - Math.hypot(px / 47, (py - 1) / 33) - (wr() - 0.5) * 0.14, 0, 0.2);
        if (a <= 0.02 || Math.hypot((px - 2) / 15, (py - 2) / 11) < 1) continue;
        g.strokeStyle = 'rgba(52,74,84,' + a.toFixed(3) + ')';
        g.beginPath(); g.moveTo(px - 1.7, py); g.quadraticCurveTo(px, py - 1.4, px + 1.7, py); g.stroke();
      }
    }
    // Fog Harbor: the island, its houses and piers, the lighthouse lit, fog round it
    const isle = (q) => blob(q, 2, 2, 12.5, 8.4, 11, 31, 0.36);
    g.save(); g.translate(2, 2); g.scale(1.16, 1.2); g.translate(-2, -2);
    g.beginPath(); isle(g); g.strokeStyle = 'rgba(42,26,16,0.3)'; g.lineWidth = S.il; g.stroke();
    g.restore();
    g.beginPath(); isle(g); g.fillStyle = '#dcc38c'; g.fill();
    g.save(); g.clip();
    g.beginPath(); blob(g, 0, 0, 8, 5, 9, 32, 0.4); g.fillStyle = 'rgba(118,146,86,0.4)'; g.fill();
    g.restore();
    g.beginPath(); isle(g); g.strokeStyle = INK; g.lineWidth = S.il * 1.4; g.stroke();
    g.lineWidth = S.il * 0.7;
    for (const b of [[-5, -2.4], [-1.8, -4.2], [1.4, -1.4], [4.6, -3.2], [-3, 2], [3.2, 2.2], [6.8, 0.2]]) {
      g.beginPath(); g.rect(b[0] - 1, b[1] - 0.8, 2, 1.6); g.fillStyle = '#c69a72'; g.fill(); g.strokeStyle = INK; g.stroke();
      g.beginPath(); g.moveTo(b[0] - 1.2, b[1] - 0.8); g.lineTo(b[0], b[1] - 1.9); g.lineTo(b[0] + 1.2, b[1] - 0.8); g.closePath(); g.fillStyle = '#9a5a40'; g.fill(); g.stroke();
    }
    g.lineWidth = S.il;
    g.beginPath(); g.moveTo(-3.4, 9.4); g.lineTo(-3.6, 13); g.moveTo(1.4, 10.2); g.lineTo(1.4, 14); g.moveTo(6.2, 9.2); g.lineTo(7, 12.6); g.stroke();
    const L = { x: 11.6, y: -2.4 };
    const lg = g.createRadialGradient(L.x, L.y - 4.8, 0.2, L.x, L.y - 4.8, 6.5);
    lg.addColorStop(0, 'rgba(255,222,130,0.9)'); lg.addColorStop(1, 'rgba(255,222,130,0)');
    g.fillStyle = lg; g.fillRect(L.x - 7, L.y - 12, 14, 14);
    g.beginPath(); g.moveTo(L.x - 1.1, L.y); g.lineTo(L.x - 0.65, L.y - 4.2); g.lineTo(L.x + 0.65, L.y - 4.2); g.lineTo(L.x + 1.1, L.y); g.closePath();
    g.fillStyle = '#f6efdf'; g.fill(); g.lineWidth = S.il * 0.8; g.stroke();
    g.fillStyle = '#a3392a'; g.fillRect(L.x - 0.9, L.y - 2.5, 1.8, 0.9);
    g.beginPath(); circle(g, L.x, L.y - 4.9, 0.95); g.fillStyle = '#ffd25e'; g.fill(); g.stroke();
    for (const p of [[-10, -6, 8, 0.42], [13, 6, 7, 0.36], [-1, 10, 6, 0.32], [-15, 4, 5, 0.3], [16, -8, 5, 0.28]]) {
      const fg = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], p[2]);
      fg.addColorStop(0, 'rgba(250,247,238,' + p[3] + ')'); fg.addColorStop(1, 'rgba(250,247,238,0)');
      g.fillStyle = fg; g.fillRect(p[0] - p[2], p[1] - p[2], p[2] * 2, p[2] * 2);
    }
    // a compass rose, north up
    const cr = { x: 35, y: -1 };
    g.lineWidth = S.il; g.strokeStyle = rgba(INK, 0.85);
    g.beginPath(); circle(g, cr.x, cr.y, 5.2); g.stroke();
    g.beginPath(); star4(g, cr.x, cr.y, 7.6, 1.6); g.fillStyle = 'rgba(244,232,200,0.95)'; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(cr.x, cr.y - 7.6); g.lineTo(cr.x + 1.6, cr.y); g.lineTo(cr.x - 1.6, cr.y); g.closePath(); g.fillStyle = '#a3392a'; g.fill(); g.stroke();
    // the animals round it: the same ones that come out of the fog at night
    for (const m of MAP_MONSTERS) {
      g.save(); g.translate(m.x, m.y); g.scale(m.flip ? -m.s : m.s, m.s);
      Mob.draw(g, m.name, m.ph, S.u * m.s);
      g.restore();
    }
    // age at the paper's edge
    g.lineWidth = 7; g.strokeStyle = 'rgba(104,64,22,0.2)'; g.beginPath(); mapEdge(g); g.stroke();
    g.restore();
    // the corner turned over, and the paper's edge
    const A = { x: hw - 11, y: -hh }, B = { x: hw, y: -hh + 10 }, T = { x: hw - 10, y: -hh + 11 };
    g.beginPath(); g.moveTo(A.x + 0.4, A.y + 0.8); g.lineTo(B.x - 0.4, B.y + 1); g.lineTo(T.x + 0.8, T.y + 1.6); g.closePath(); g.fillStyle = 'rgba(40,22,8,0.3)'; g.fill();
    const fl = g.createLinearGradient(A.x, A.y, T.x, T.y);
    fl.addColorStop(0, '#efe0b8'); fl.addColorStop(1, '#d6bd86');
    g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.lineTo(T.x, T.y); g.closePath(); g.fillStyle = fl; g.fill();
    g.lineWidth = S.il * 0.8; g.strokeStyle = 'rgba(80,50,20,0.55)'; g.stroke();
    g.beginPath(); mapEdge(g); g.stroke();
  }

  function mapPic(u, res) {
    return picture('open.map|' + u.toFixed(3) + '|' + res.toFixed(3), { x0: -75, y0: -53, x1: 76, y1: 55 }, u, res, function (g) {
      paintMap(g, styleFor(u));
      finish(g, paperGrain, 0.24, 0);
    });
  }

  /** Where things sit in the bookshop for a screen w x h (CSS px): the map, the lamp, the inkwell. */
  function shopLayout(w, h) {
    const m = Math.min(w, h), tall = h > w * 1.1;
    // on a phone the map is as wide as the screen and a little more: its edges are blank anyway
    const mw = tall ? w * 1.06 : Math.min(w * 0.9, h * 0.95), cy = h * (tall ? 0.53 : 0.6), half = mw * 0.345;
    return {
      w: w, h: h, m: m, mw: mw, u: mw / MAP_W, cx: w / 2, cy: cy, top: h * 0.2,
      // where you touch the blank: nothing is drawn there, and your hand comes in from the lower right
      touch: tall ? { x: 28, y: 41 } : { x: 54, y: 30 },
      lamp: tall ? { x: w * 0.2, y: cy + half + h * 0.12 } : { x: Math.min(w - m * 0.11, w / 2 + mw * 0.6), y: cy - half - h * 0.015 },
      well: tall ? { x: w * 0.8, y: cy - half - h * 0.04 } : { x: Math.max(m * 0.12, w / 2 - mw * 0.58), y: cy - half - h * 0.035 },
    };
  }
  /** A point on the map (map units) on the screen. */
  function onMap(L, x, y) {
    const c = Math.cos(MAP_TILT), s = Math.sin(MAP_TILT);
    return { x: L.cx + (x * c - y * s) * L.u, y: L.cy + (x * s + y * c) * L.u };
  }

  const BOOKS = ['#5b2a22', '#2f4a3b', '#6d5232', '#38344f', '#7a4f26', '#4a2f3d', '#2d3e52', '#6a3a2a'];
  function shopRoom(ctx, L) {
    const w = L.w, h = L.h, top = L.top;
    // the back wall: shelves of old books, as far as the desk
    ctx.fillStyle = '#1a120c'; ctx.fillRect(-w, -h, w * 3, top + h + 2);
    const r = rng(77), rowH = Math.max(44, L.m * 0.11);
    for (let y = top - 4; y > -rowH; y -= rowH) {
      for (let x = -20 - r() * 20; x < w + 20;) {
        const bw = (0.016 + r() * 0.026) * L.m, bh = rowH * (0.56 + r() * 0.36);
        if (r() < 0.06) { x += bw * 1.8; continue; }
        const lean = r() < 0.07 ? (r() - 0.5) * 0.32 : 0;
        ctx.save(); ctx.translate(x + bw / 2, y); ctx.rotate(lean);
        ctx.fillStyle = BOOKS[Math.floor(r() * BOOKS.length)]; ctx.fillRect(-bw / 2, -bh, bw, bh);
        ctx.fillStyle = 'rgba(255,226,170,0.16)'; ctx.fillRect(-bw / 2 + 1.5, -bh * 0.84, bw - 3, 1.6); ctx.fillRect(-bw / 2 + 1.5, -bh * 0.24, bw - 3, 1.6);
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(bw / 2 - 2.2, -bh, 2.2, bh);
        ctx.restore();
        x += bw + 0.6;
      }
      ctx.fillStyle = '#3a2717'; ctx.fillRect(-w, y, w * 3, 7);
      ctx.fillStyle = 'rgba(255,214,160,0.1)'; ctx.fillRect(-w, y, w * 3, 1.6);
    }
    // the desk, its grain running across
    const dg = ctx.createLinearGradient(0, top, 0, h);
    dg.addColorStop(0, '#553623'); dg.addColorStop(1, '#2e1c11');
    ctx.fillStyle = dg; ctx.fillRect(-w, top, w * 3, h * 2);
    ctx.fillStyle = '#6a452b'; ctx.fillRect(-w, top, w * 3, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-w, top + 4, w * 3, 3);
    const gr = rng(31);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 24; i++) {
      const y = top + 10 + gr() * (h - top);
      ctx.strokeStyle = 'rgba(24,12,5,' + (0.16 + gr() * 0.18).toFixed(2) + ')';
      ctx.beginPath(); ctx.moveTo(-10, y);
      ctx.bezierCurveTo(w * 0.3, y + (gr() - 0.5) * 16, w * 0.65, y + (gr() - 0.5) * 16, w + 10, y + (gr() - 0.5) * 8);
      ctx.stroke();
    }
  }

  const AMBER = ['#c98a3c', '#8c5a20', '#f2c47c'];
  const FLAME = -57; // the flame's middle above the lamp's foot, in lamp units
  /** The oil lamp, the room's only light (lamp units: L.m / 600 px; its foot at L.lamp). */
  function shopLamp(ctx, L, t, still) {
    const s = L.m / 600, S = styleFor(s), fl = still ? 0 : Math.sin(t * 17) * 0.05 + Math.sin(t * 9.3) * 0.04;
    ctx.save(); ctx.translate(L.lamp.x, L.lamp.y); ctx.scale(s, s);
    groundShadow(ctx, 9, 2, 34, 8, 0.45);
    figure(ctx, [
      { path: (q) => ell(q, 0, 0, 26, 6.4, 0), col: BRASS },
      { path: (q) => { q.moveTo(-9, -3); q.lineTo(-5, -15); q.lineTo(5, -15); q.lineTo(9, -3); q.closePath(); }, col: BRASS },
      { path: (q) => ell(q, 0, -26, 18, 12, 0), col: AMBER, light: (q) => { q.fillStyle = 'rgba(255,244,214,0.6)'; q.beginPath(); ell(q, 7, -30, 5, 2.8, -0.5); q.fill(); } },
      { path: (q) => q.rect(-9.5, -41, 19, 5), col: BRASS },
    ], S);
    ctx.save(); ctx.translate(0, FLAME + 8); ctx.scale(1 - fl * 0.6, 1 + fl);
    const fg = ctx.createRadialGradient(0, -8, 0.5, 0, -8, 13);
    fg.addColorStop(0, 'rgba(255,251,230,1)'); fg.addColorStop(0.4, 'rgba(255,214,110,0.85)'); fg.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = fg; ctx.beginPath(); circle(ctx, 0, -8, 13); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -21); ctx.quadraticCurveTo(5.4, -8, 0, 0); ctx.quadraticCurveTo(-5.4, -8, 0, -21); ctx.closePath();
    ctx.fillStyle = '#fff4c8'; ctx.fill();
    ctx.restore();
    const glass = (q) => { q.moveTo(-6.6, -41); q.bezierCurveTo(-15, -48, -13, -66, -5.4, -74); q.lineTo(-5, -96); q.lineTo(5, -96); q.lineTo(5.4, -74); q.bezierCurveTo(13, -66, 15, -48, 6.6, -41); q.closePath(); };
    ctx.beginPath(); glass(ctx); ctx.fillStyle = 'rgba(255,248,228,0.14)'; ctx.fill();
    ctx.lineWidth = S.il * 1.3; ctx.strokeStyle = rgba(INK, 0.8); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = S.il * 2.2;
    ctx.beginPath(); ctx.moveTo(7.2, -49); ctx.bezierCurveTo(11, -56, 9.6, -64, 3.6, -72); ctx.stroke();
    ctx.restore();
  }
  /** The dark of the room, thinner near the lamp, and its warm light. */
  function shopLight(ctx, L, t, still) {
    const fl = still ? 1 : 1 + 0.03 * Math.sin(t * 13.1) + 0.02 * Math.sin(t * 7.7 + 1);
    const fx = L.lamp.x, fy = L.lamp.y + FLAME * (L.m / 600), R = Math.hypot(L.w, L.h) * 1.3 * fl;
    const dk = ctx.createRadialGradient(fx, fy, R * 0.04, fx, fy, R);
    dk.addColorStop(0, 'rgba(14,8,4,0)'); dk.addColorStop(0.4, 'rgba(14,8,4,0.3)'); dk.addColorStop(1, 'rgba(14,8,4,0.74)');
    ctx.fillStyle = dk; ctx.fillRect(-L.w, -L.h, L.w * 3, L.h * 3);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const lt = ctx.createRadialGradient(fx, fy, 0, fx, fy, R * 0.45);
    lt.addColorStop(0, 'rgba(255,184,96,0.3)'); lt.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = lt; ctx.fillRect(-L.w, -L.h, L.w * 3, L.h * 3);
    ctx.restore();
  }
  /** Dust drifting up through the lamplight. */
  function shopMotes(ctx, L, t) {
    const r = rng(123), s = L.m / 600, fx = L.lamp.x, fy = L.lamp.y + FLAME * s;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 14; i++) {
      const ox = (r() - 0.5) * L.m * 0.8, oy = r() * L.m * 0.5, sp = 6 + r() * 10, ph = r() * TAU, rr = (0.8 + r() * 1.4) * Math.max(1, s);
      const x = fx + ox + Math.sin(t * 0.5 + ph) * 12, y = fy + L.m * 0.25 - mod(oy + t * sp, L.m * 0.5);
      const a = 0.4 * (1 - Math.hypot(x - fx, y - fy) / (L.m * 0.6));
      if (a <= 0) continue;
      ctx.fillStyle = 'rgba(255,226,170,' + a.toFixed(3) + ')'; ctx.beginPath(); circle(ctx, x, y, rr); ctx.fill();
    }
    ctx.restore();
  }

  const INKGLASS = ['#2f3648', '#151a27', '#5d6a88'];
  const QUILL = ['#f2e9d4', '#c4b596', '#ffffff'];
  /** The inkwell and its quill, by the map (same units as the lamp). */
  function shopInkwell(ctx, L) {
    const s = L.m / 600, S = styleFor(s);
    ctx.save(); ctx.translate(L.well.x, L.well.y); ctx.scale(s, s);
    groundShadow(ctx, 7, 1, 21, 6, 0.45);
    const bottle = (q) => { q.moveTo(-13, 0); q.quadraticCurveTo(-16.6, -9, -10, -15); q.lineTo(-5.4, -18); q.lineTo(-5.4, -24); q.lineTo(5.4, -24); q.lineTo(5.4, -18); q.lineTo(10, -15); q.quadraticCurveTo(16.6, -9, 13, 0); q.closePath(); };
    const vane = (q) => { q.moveTo(2.6, -30); q.bezierCurveTo(5, -54, 20, -80, 40, -96); q.bezierCurveTo(35, -74, 26, -50, 7.6, -29); q.closePath(); };
    figure(ctx, [
      { path: bottle, col: INKGLASS, light: (q) => { q.fillStyle = 'rgba(255,255,255,0.35)'; q.beginPath(); ell(q, 6.4, -10, 2.4, 5, 0.3); q.fill(); } },
      { path: (q) => q.rect(-6.2, -26, 12.4, 4), col: BRASS },
      { path: vane, col: QUILL, detail: (q) => {
        q.beginPath(); q.moveTo(1, -22); q.bezierCurveTo(8, -50, 22, -76, 40, -96); q.stroke();
        q.globalAlpha = 0.5; q.beginPath();
        for (let i = 1; i < 7; i++) { const k = i / 7, x = lerp(4, 36, k), y = lerp(-34, -90, k); q.moveTo(x, y); q.lineTo(x + 4.4 - k * 2, y + 2.8); q.moveTo(x, y); q.lineTo(x - 2.4, y + 3.6); }
        q.stroke(); q.globalAlpha = 1;
      } },
    ], S);
    ctx.restore();
  }

  /** The bookshop: the room, the inkwell, the map, then what hand() adds, then the lamp's light. */
  function shopAll(ctx, L, o, hand) {
    shopRoom(ctx, L);
    shopInkwell(ctx, L);
    const pic = mapPic(L.u, curRes * 1.15);
    ctx.save(); ctx.translate(L.cx, L.cy); ctx.rotate(MAP_TILT); ctx.drawImage(pic.c, pic.x0, pic.y0, pic.w, pic.h); ctx.restore();
    if (hand) hand();
    shopLamp(ctx, L, o.t, o.still);
    shopLight(ctx, L, o.t, o.still);
    if (!o.still) shopMotes(ctx, L, o.t);
  }

  const SHOP_ZOOM = 0.05; // picture 0 leans in this much, and picture 1 starts there
  function openShop(ctx, w, h, f, o) {
    const L = shopLayout(w, h), z = 1 + SHOP_ZOOM * ease(f);
    ctx.translate(L.cx, L.cy); ctx.scale(z, z); ctx.translate(-L.cx, -L.cy);
    shopAll(ctx, L, o);
  }

  // your hand, the fingertip at 0, 0 and the arm down +y (hand units: L.mw / 290 px)
  const SLEEVE = ['#6c6878', '#46424f', '#9691a3']; // a plain jumper: you, before the ink dresses you
  const HAND = {
    sleeve: (q) => tube(q, [{ x: -1, y: 64 }, { x: 1.5, y: 120 }, { x: 4, y: 200 }], [15.6, 18, 20]),
    cuff: (q) => tube(q, [{ x: -1.2, y: 61 }, { x: -0.6, y: 71 }], [15.4, 16.2]),
    curl: (q) => { circle(q, 1.4, 28.4, 5.4); circle(q, 8.2, 29.4, 5); circle(q, 14.2, 31.8, 4.4); },
    thumb: (q) => tube(q, [{ x: -12.4, y: 50 }, { x: -17.2, y: 40 }, { x: -14, y: 31 }], [6, 5, 4.2]),
    back: (q) => { q.moveTo(-10, 63); q.quadraticCurveTo(-16.4, 50, -10.6, 34); q.quadraticCurveTo(-4, 28, 3, 29); q.quadraticCurveTo(13, 29.6, 18.4, 36); q.quadraticCurveTo(19.6, 50, 12, 63); q.closePath(); },
    index: (q) => tube(q, [{ x: -5.4, y: 31 }, { x: -3.2, y: 16 }, { x: 0, y: 3.6 }], [5.2, 4.5, 3.7]),
  };
  function handParts(skin) {
    return [
      { path: HAND.sleeve, col: SLEEVE },
      { path: HAND.cuff, col: [SLEEVE[1], '#33303b', SLEEVE[0]], detail: (q) => { q.globalAlpha = 0.4; q.beginPath(); for (let x = -12; x <= 12; x += 3) { q.moveTo(x, 62.6); q.lineTo(x + 0.3, 69.6); } q.stroke(); q.globalAlpha = 1; } },
      { path: HAND.curl, col: skin },
      { path: HAND.thumb, col: skin, detail: (q) => { q.globalAlpha = 0.5; q.beginPath(); ell(q, -14.6, 32.4, 2.2, 2.8, 0.4); q.stroke(); q.globalAlpha = 1; } },
      { path: HAND.back, col: skin, detail: (q) => { q.globalAlpha = 0.45; q.beginPath(); q.moveTo(-1.4, 33); q.quadraticCurveTo(1.4, 31.6, 4, 33.2); q.moveTo(6, 33.6); q.quadraticCurveTo(8.4, 32.4, 10.6, 34); q.stroke(); q.globalAlpha = 1; } },
      { path: HAND.index, col: skin, detail: (q) => {
        q.beginPath(); ell(q, -0.6, 4.6, 2.1, 2.8, -0.15); q.fillStyle = 'rgba(255,246,236,0.75)'; q.fill();
        q.globalAlpha = 0.6; q.stroke(); q.globalAlpha = 1;
        q.beginPath(); q.moveTo(-5.2, 17.4); q.quadraticCurveTo(-3, 16.2, -1, 17.2); q.stroke();
      } },
    ];
  }
  // the ink runs up from the fingertip: the main line first, the others branch off it
  const VEINS = [
    [[0, 0], [-1, 8], [-1.6, 16], [-2.4, 26], [-5.4, 36], [-8.6, 47], [-7, 60], [-8, 78], [-6, 104], [-7, 140]],
    [[-1.6, 16], [2.6, 22], [6.6, 30], [9.4, 40], [10, 54], [12, 70], [11, 96], [13, 130]],
    [[-2.4, 26], [-8.4, 30], [-13.4, 34], [-16.6, 40]],
    [[6.6, 30], [12.4, 31.6], [16, 36], [15, 46]],
    [[-8.6, 47], [-1.6, 52], [4, 58], [3.4, 72], [0, 96]],
  ];
  const VEIN_AT = [0, 0.1, 0.16, 0.16, 0.31];
  /** The first len units of a line through pts. */
  function partial(q, pts, len) {
    q.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length && len > 0; i++) {
      const a = pts[i - 1], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(1, len / d);
      q.lineTo(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
      len -= d;
    }
  }
  function handInk(ctx, ink) {
    // the skin darkens from the fingertip up
    ctx.save();
    ctx.beginPath(); HAND.index(ctx); HAND.back(ctx); HAND.thumb(ctx); HAND.curl(ctx); ctx.clip();
    const R = 6 + ink * 80, sg = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    sg.addColorStop(0, rgba(INK, 0.82)); sg.addColorStop(0.6, rgba(INK, 0.5)); sg.addColorStop(1, rgba(INK, 0));
    ctx.fillStyle = sg; ctx.fillRect(-30, -6, 60, 80);
    ctx.restore();
    // and runs on up in lines, over the sleeve too
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    VEINS.forEach((v, i) => {
      const len = (ink - VEIN_AT[i]) * 170;
      if (len <= 0) return;
      ctx.strokeStyle = rgba(INK, 0.35); ctx.lineWidth = i ? 3.2 : 4.4;
      ctx.beginPath(); partial(ctx, v, len); ctx.stroke();
      ctx.strokeStyle = INK; ctx.lineWidth = i ? 1.3 : 1.9;
      ctx.beginPath(); partial(ctx, v, len); ctx.stroke();
    });
  }
  function inkBlot(ctx, x, y, r, seed) {
    const s = rng(seed);
    ctx.fillStyle = INK;
    ctx.beginPath(); blob(ctx, x, y, r, r * 0.86, 13, seed, 0.5); ctx.fill();
    for (let i = 0; i < 9; i++) {
      // a drop thrown out, with a tail pointing back at the blot
      const a = s() * TAU, d = r * (1.05 + s() * 0.7), rr = r * (0.03 + s() * 0.07), tail = rr * (2 + s() * 3);
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.86;
      ctx.beginPath(); ell(ctx, px, py, rr, rr * 0.8, a);
      ctx.moveTo(px - Math.sin(a) * rr * 0.7, py + Math.cos(a) * rr * 0.7);
      ctx.quadraticCurveTo(px - Math.cos(a) * tail * 0.5, py - Math.sin(a) * tail * 0.5, px - Math.cos(a) * tail, py - Math.sin(a) * tail);
      ctx.quadraticCurveTo(px - Math.cos(a) * tail * 0.5, py - Math.sin(a) * tail * 0.5, px + Math.sin(a) * rr * 0.7, py - Math.cos(a) * rr * 0.7);
      ctx.fill();
    }
  }

  function openTouch(ctx, w, h, f, o) {
    const L = shopLayout(w, h), look = Object.assign({}, JOBS[o.job].look, o.look || {});
    const skin = SKINS[look.skin] || SKINS.tan, tip = onMap(L, L.touch.x, L.touch.y), hu = L.mw / 290, ang = -0.6, Z = 1 + SHOP_ZOOM;
    const reach = ease(seg(f, 0, 0.24)), ink = seg(f, 0.22, 0.62), fall = seg(f, 0.56, 0.9);
    // falling in: from where picture 0 ended, closer and closer to the touch, turning
    const ts = { x: L.cx + (tip.x - L.cx) * Z, y: L.cy + (tip.y - L.cy) * Z }, e = ease(fall);
    ctx.translate(lerp(ts.x, w / 2, e), lerp(ts.y, h / 2, e)); ctx.rotate(fall * fall * 0.8);
    const zf = Math.pow(46, fall * fall);
    ctx.scale(zf, zf); ctx.translate(-ts.x, -ts.y);
    ctx.translate(L.cx, L.cy); ctx.scale(Z, Z); ctx.translate(-L.cx, -L.cy);
    shopAll(ctx, L, o, () => {
      // the blank takes the ink: a blot where you touch, and a ring running out from it
      if (ink > 0) inkBlot(ctx, tip.x, tip.y, hu * (1.5 + 5 * ink + 18 * fall * fall), 606);
      const ring = seg(f, 0.22, 0.42);
      if (ring > 0 && ring < 1) {
        ctx.strokeStyle = rgba(INK, 0.5 * (1 - ring)); ctx.lineWidth = hu * 0.9;
        ctx.beginPath(); ctx.ellipse(tip.x, tip.y, hu * (4 + 34 * ring), hu * (3 + 26 * ring), MAP_TILT, 0, TAU); ctx.stroke();
      }
      // your hand comes in from the lower right, then the ink climbs it
      const off = (1 - reach) * Math.hypot(w, h) * 0.9;
      ctx.save(); ctx.translate(tip.x - Math.sin(ang) * off, tip.y + Math.cos(ang) * off); ctx.rotate(ang); ctx.scale(hu, hu);
      figure(ctx, handParts(skin), styleFor(hu));
      if (ink > 0) handInk(ctx, ink);
      ctx.restore();
    });
  }
  /** Picture 1's end on the screen: into the ink, then out onto the blank paper of picture 2. */
  function touchEnd(ctx, w, h, f) {
    const dark = seg(f, 0.72, 0.84), iris = seg(f, 0.84, 1);
    if (dark > 0) { ctx.fillStyle = rgba(INK, dark); ctx.fillRect(0, 0, w, h); }
    if (iris > 0) {
      ctx.save(); ctx.beginPath(); circle(ctx, w / 2, h / 2, ease(iris) * Math.hypot(w, h) * 0.52); ctx.clip();
      blankPaper(ctx, w, h);
      ctx.restore();
    }
  }

  // -------- 2: the ink draws you

  function openInk(ctx, w, h, f, o) {
    blankPaper(ctx, w, h);
    const J = JOBS[o.job], size = Math.min(h * 0.6, w * 0.7), u = size / 100, x = w / 2, y = h * 0.6;
    const base = { size: size, look: o.look, still: true };
    const lines = seg(f, 0.04, 0.5), colour = seg(f, 0.5, 0.72), arm = seg(f, 0.78, 0.92);
    // ink spatters round you as it starts: ragged splats, each with a drop or two flung further out
    const sr = rng(515);
    ctx.fillStyle = INK;
    for (let i = 0; i < 16; i++) {
      const a = sr() * TAU, d = (50 + sr() * 30) * u, at = sr() * 0.5, rr = (0.6 + sr() * 1.8) * u;
      const px = x + Math.cos(a) * d, py = y - 8 * u + Math.sin(a) * d * 1.15, n = 1 + (sr() * 2.4 | 0);
      const drops = [];
      for (let j = 0; j < n; j++) drops.push([rr * (1.7 + sr() * 1.6), (sr() - 0.5) * 0.7, rr * (0.16 + sr() * 0.2)]);
      if (f < at) continue;
      ctx.globalAlpha = 0.78 * Math.min(1, (f - at) * 8);
      ctx.beginPath(); blob(ctx, px, py, rr * 1.2, rr * 0.95, 7, 900 + i, 0.4);
      for (const q of drops) circle(ctx, px + Math.cos(a + q[1]) * q[0], py + Math.sin(a + q[1]) * q[0], q[2]);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // the lines, from your head down
    const yw = lerp(y - 46 * u, y + 34 * u, ease(lines));
    if (lines > 0 && colour < 1) {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, yw); ctx.clip();
      draw(ctx, o.job, x, y, Object.assign({ lines: true, unarmed: true }, base));
      ctx.restore();
    }
    if (lines > 0 && lines < 1) {
      // the wet tip of the ink, still drawing
      const tx = x + Math.sin(f * 61) * 20 * u;
      ctx.fillStyle = INK; ctx.beginPath(); circle(ctx, tx, yw, 2.4 * u); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); circle(ctx, tx - 0.7 * u, yw - 0.8 * u, 0.7 * u); ctx.fill();
    }
    // your colours soak in from the middle out (a softer ring first)
    if (colour > 0 && arm < 1) {
      for (const k of [[1.12, 0.45], [1, 1]]) {
        ctx.save(); ctx.globalAlpha = k[1]; ctx.beginPath(); circle(ctx, x, y - 6 * u, ease(colour) * 96 * u * k[0]); ctx.clip();
        draw(ctx, o.job, x, y, Object.assign({ unarmed: true }, base));
        ctx.restore();
      }
    }
    // the weapon last: the ink gathers in your hand, then it is there
    const gather = seg(f, 0.7, 0.84), hx = x + (J.hand.x + 2) * u, hy = y + (J.hand.y - 16) * u;
    if (gather > 0 && gather < 1) {
      ctx.strokeStyle = INK; ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + gather * 1.2, r0 = (8 + 52 * (1 - ease(gather))) * u, r1 = r0 + 12 * u * (1 - gather);
        ctx.lineWidth = 1.6 * u * (1 - gather * 0.5);
        ctx.beginPath(); ctx.moveTo(hx + Math.cos(a) * r1, hy + Math.sin(a) * r1);
        ctx.quadraticCurveTo(hx + Math.cos(a + 0.4) * (r0 + r1) / 2, hy + Math.sin(a + 0.4) * (r0 + r1) / 2, hx + Math.cos(a + 0.5) * r0, hy + Math.sin(a + 0.5) * r0);
        ctx.stroke();
      }
    }
    if (arm > 0) {
      ctx.save(); ctx.globalAlpha = ease(arm); draw(ctx, o.job, x, y, base); ctx.restore();
      const sp = seg(f, 0.82, 1);
      if (sp > 0 && sp < 1) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const gl = ctx.createRadialGradient(hx, hy, 0, hx, hy, 30 * u);
        gl.addColorStop(0, 'rgba(255,236,170,' + (0.7 * (1 - sp)).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,236,170,0)');
        ctx.fillStyle = gl; ctx.fillRect(hx - 30 * u, hy - 30 * u, 60 * u, 60 * u);
        ctx.restore();
        ctx.beginPath(); star4(ctx, hx, hy, (6 + 10 * sp) * u * (1 - sp * 0.6), 1.2 * u); ctx.fillStyle = 'rgba(255,250,225,' + (1 - sp).toFixed(3) + ')'; ctx.fill();
      }
    }
  }

  // -------- 3 and 4: Fog Harbor's quay at dusk, then at night

  /** Where things sit on the quay for a screen w x h; tall screens (phones) stack them closer. */
  function harborLayout(w, h) {
    const tall = h > w * 1.1, yH = h * (tall ? 0.26 : 0.34), yQ = h * (tall ? 0.37 : 0.5);
    const gs = tall ? w / 128 : Math.min(w * 0.3, h * 0.62) / 100, gy = h * (tall ? 0.6 : 0.73), gx = w * (tall ? 0.3 : 0.17);
    return {
      w: w, h: h, yH: yH, yQ: yQ,
      lh: { x: w * (tall ? 0.8 : 0.83), y: yH + h * 0.035, s: ((tall ? 0.2 : 0.27) * h) / 164 },
      guild: { x: gx, y: gy, s: gs },
      // the master stands on the guild's step, about as tall as its door; you stand nearer
      master: { x: gx, y: gy - 2 * gs, size: 51 * gs },
      you: { x: w * (tall ? 0.7 : 0.55), y: h * (tall ? 0.8 : 0.82), size: tall ? w * 0.46 : h * 0.3 },
    };
  }

  function harborSky(ctx, H, night, t, still) {
    const sky = ctx.createLinearGradient(0, 0, 0, H.yH);
    if (night) { sky.addColorStop(0, '#070a15'); sky.addColorStop(1, '#1b2342'); }
    else { sky.addColorStop(0, '#1e2a4d'); sky.addColorStop(0.5, '#56577c'); sky.addColorStop(0.82, '#b9867a'); sky.addColorStop(1, '#e6ab78'); }
    ctx.fillStyle = sky; ctx.fillRect(0, 0, H.w, H.yH + 1);
    const r = rng(night ? 4711 : 1717);
    if (night) {
      for (let i = 0; i < 60; i++) {
        const x = r() * H.w, y = r() * H.yH * 0.95, rr = 0.6 + r() * 1.1, sp = 1 + r() * 2, base = 0.35 + r() * 0.5;
        const tw = still ? 0.75 : 0.55 + 0.45 * Math.sin(t * sp + i);
        ctx.fillStyle = 'rgba(255,248,226,' + (tw * base).toFixed(3) + ')';
        ctx.beginPath(); circle(ctx, x, y, rr); ctx.fill();
      }
    } else {
      // long clouds lit from below
      for (let i = 0; i < 5; i++) {
        const cx = r() * H.w, cy = H.yH * (0.35 + r() * 0.5), rx = H.w * (0.12 + r() * 0.16), ry = H.yH * (0.025 + r() * 0.03);
        ctx.fillStyle = 'rgba(232,160,130,' + (0.18 + r() * 0.16).toFixed(2) + ')';
        ctx.beginPath(); ell(ctx, cx + (still ? 0 : t * 4), cy, rx, ry, 0); ctx.fill();
      }
    }
  }
  function harborSea(ctx, H, night, t, still) {
    const sea = ctx.createLinearGradient(0, H.yH, 0, H.yQ);
    if (night) { sea.addColorStop(0, '#1d2c45'); sea.addColorStop(1, '#0e1828'); }
    else { sea.addColorStop(0, '#7d8aa0'); sea.addColorStop(0.25, '#4e6a85'); sea.addColorStop(1, '#2a4560'); }
    ctx.fillStyle = sea; ctx.fillRect(0, H.yH, H.w, H.yQ - H.yH);
    // small waves, bigger and brighter nearer
    const r = rng(2020), rows = 9;
    ctx.lineCap = 'round';
    for (let j = 0; j < rows; j++) {
      const k = (j + 1) / rows, y = H.yH + (H.yQ - H.yH) * k * k * 0.96, len = 4 + k * 16, gap = len * 3.2;
      ctx.strokeStyle = night ? 'rgba(170,200,230,' + (0.08 + 0.18 * k).toFixed(3) + ')' : 'rgba(236,224,214,' + (0.12 + 0.3 * k).toFixed(3) + ')';
      ctx.lineWidth = 0.8 + k * 1.2;
      const drift = still ? 0 : (t * (6 + k * 10)) % gap, off = r() * gap;
      ctx.beginPath();
      for (let x = -gap + off + drift; x < H.w + gap; x += gap) { ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y - 1 - k * 2, x + len, y); }
      ctx.stroke();
    }
  }
  /** The lighthouse out on the sea; lit 0..1. Its light: a glow, a beam turning, a path on the water. */
  function harborLighthouse(ctx, H, lit, t, still) {
    const s = H.lh.s, x = H.lh.x, y = H.lh.y - 48 * s;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    paintLighthouse(ctx, styleFor(s), still ? 0.1 : t * 0.12, lit);
    ctx.restore();
    if (lit <= 0) return;
    const lx = x, ly = y - 85 * s, L = Math.max(H.w, H.h) * 1.1, a = still ? 0.5 : t * 0.9;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gl = ctx.createRadialGradient(lx, ly, 0, lx, ly, 60 * s);
    gl.addColorStop(0, 'rgba(255,232,160,' + (0.55 * lit).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,232,160,0)');
    ctx.fillStyle = gl; ctx.fillRect(lx - 60 * s, ly - 60 * s, 120 * s, 120 * s);
    for (const k of [0, Math.PI]) {
      // seen from the side, a turning beam sweeps left and right, brightest pointing at you
      const b = a + k, c = Math.cos(b), toward = Math.max(0, Math.sin(b));
      if (Math.abs(c) < 0.05) continue;
      const ex = lx + c * L, ey = ly + L * 0.03, hw = L * (0.03 + 0.07 * toward);
      const bg = ctx.createLinearGradient(lx, ly, ex, ey);
      bg.addColorStop(0, 'rgba(255,236,186,' + (0.22 * lit * (0.55 + 0.45 * toward)).toFixed(3) + ')'); bg.addColorStop(1, 'rgba(255,236,186,0)');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(lx, ly - 2 * s); ctx.lineTo(ex, ey - hw); ctx.lineTo(ex, ey + hw); ctx.lineTo(lx, ly + 2 * s); ctx.closePath(); ctx.fill();
    }
    for (let i = 0; i < 7; i++) {
      const yy = H.lh.y + 4 + (i * (H.yQ - H.lh.y - 10)) / 7, ww = (10 + i * 5) * s * (still ? 1 : 0.8 + 0.2 * Math.sin(t * 3 + i));
      ctx.fillStyle = 'rgba(255,220,140,' + (0.22 * lit * (1 - i / 8)).toFixed(3) + ')';
      ctx.fillRect(lx - ww / 2, yy, ww, 1.6 + i * 0.3);
    }
    ctx.restore();
  }

  // the guild of your job: a timber house on the quay (guild units: its foot's middle at 0, 0)
  const PLASTER = ['#dbc8a2', '#a9926b', '#f1e5c8'];
  const LAMPLIT = ['#ffd98a', '#e7a948', '#fff3c4'];
  const GUILD_BOX = { x0: -61, y0: -140, x1: 61, y1: 3 };
  function guildStyle(s) { return Object.assign(styleFor(s), { lw: 1.1 / s, il: 0.65 / s }); }
  function guildWindows(q) { for (const x of [-34, 34]) { q.rect(x - 6, -90, 12, 17); q.rect(x - 6, -48, 12, 21); } circle(q, 0, -106, 5.6); }
  function guildMullions(q) {
    for (const x of [-34, 34]) { q.moveTo(x, -90); q.lineTo(x, -73); q.moveTo(x - 6, -81.5); q.lineTo(x + 6, -81.5); q.moveTo(x, -48); q.lineTo(x, -27); q.moveTo(x - 6, -37.5); q.lineTo(x + 6, -37.5); }
    q.moveTo(0, -111.6); q.lineTo(0, -100.4); q.moveTo(-5.6, -106); q.lineTo(5.6, -106);
  }
  function guildDoor(q) { q.moveTo(-12, -8); q.lineTo(-12, -42); q.arc(0, -42, 12, Math.PI, 0); q.lineTo(12, -8); q.closePath(); }
  function guildLamp(q) { q.moveTo(15.6, -46); q.lineTo(20.8, -46); q.lineTo(20.2, -38); q.lineTo(16.2, -38); q.closePath(); }
  function doorLight(g) {
    const dg = g.createLinearGradient(0, -54, 0, -8);
    dg.addColorStop(0, '#e9a64c'); dg.addColorStop(1, '#ffe4a0');
    return dg;
  }
  function paintGuild(g, job, s) {
    const S = guildStyle(s);
    const wall = (q) => { q.moveTo(-48, -6); q.lineTo(-48, -92); q.lineTo(0, -124); q.lineTo(48, -92); q.lineTo(48, -6); q.closePath(); };
    const beams = (q) => { for (const x of [-48, -24, 20, 44]) q.rect(x, -94, 4, 88); q.rect(-48, -96, 96, 4); q.rect(-48, -66, 96, 4); q.rect(-48, -10, 96, 4); };
    const roof = (q) => { q.moveTo(-58, -89); q.lineTo(0, -137); q.lineTo(58, -89); q.lineTo(51, -87); q.lineTo(0, -127); q.lineTo(-51, -87); q.closePath(); };
    figure(g, [
      { path: wall, col: PLASTER, detail: (q) => { q.globalAlpha = 0.25; q.beginPath(); for (const p of [[-38, -18], [30, -56], [-10, -74], [8, -20]]) { q.moveTo(p[0], p[1]); q.lineTo(p[0] + 5, p[1] + 1); } q.stroke(); q.globalAlpha = 1; } },
      { path: beams, col: DARKWOOD, heavy: false },
      { path: (q) => q.rect(-51, -8, 102, 8), col: C.stone, detail: (q) => { q.beginPath(); for (let x = -45; x < 50; x += 12) { q.moveTo(x, -8); q.lineTo(x, 0); } q.stroke(); } },
      { path: (q) => q.rect(-17, -3.4, 34, 3.4), col: C.stone, heavy: false },
      { path: guildWindows, col: LAMPLIT, detail: (q) => { q.beginPath(); guildMullions(q); q.stroke(); } },
      { path: (q) => { for (const x of [-34, 34]) { q.rect(x - 7.6, -73, 15.2, 2.4); q.rect(x - 7.6, -27, 15.2, 2.4); } }, col: DARKWOOD, heavy: false },
      { path: guildDoor, fill: doorLight(g) },
      { path: (q) => { q.moveTo(-15, -8); q.lineTo(-15, -42); q.arc(0, -42, 15, Math.PI, 0); q.lineTo(15, -8); q.lineTo(12, -8); q.lineTo(12, -42); q.arc(0, -42, 12, 0, Math.PI, true); q.lineTo(-12, -8); q.closePath(); }, col: DARKWOOD },
      { path: roof, col: C.roof, detail: (q) => {
        q.globalAlpha = 0.45; q.beginPath();
        for (let k = 0.08; k < 0.95; k += 0.09) for (const sd of [-1, 1]) { q.moveTo(sd * 58 * (1 - k), -89 - 48 * k); q.lineTo(sd * 51 * (1 - k), -87 - 40 * k); }
        q.stroke(); q.globalAlpha = 1;
      } },
      // the sign: a round board with a brass rim; your job's mark goes on it
      { path: (q) => circle(q, 0, -81, 9.6), col: BRASS },
      { path: (q) => circle(q, 0, -81, 8), col: WOOD, heavy: false },
      // a lamp by the door
      { path: (q) => { q.rect(16, -51.6, 7.6, 1.6); q.rect(17.6, -51, 1.4, 5.4); }, col: DARKWOOD, heavy: false },
      { path: guildLamp, col: LAMPLIT },
      { path: (q) => { q.moveTo(15, -46); q.lineTo(18.2, -49.4); q.lineTo(21.4, -46); q.closePath(); }, col: BRASS, heavy: false },
    ], S);
    const ip = iconPic(job, 13 * s, curRes);
    if (ip) g.drawImage(ip.c, -6.5, -87.5, 13, 13);
  }
  /** The guild's front, kept as a picture; at night darker, its windows and door still lit. */
  function guild(ctx, G, job, night) {
    const s = G.s, res = curRes, B = GUILD_BOX;
    const p = picture('open.guild|' + job + '|' + s.toFixed(3) + '|' + res.toFixed(3) + (night ? '|n' : ''), B, s, res, function (g) {
      paintGuild(g, job, s);
      finish(g, paperGrain, 0.22, 0);
      if (!night) return;
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(10,14,32,0.52)'; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      g.globalCompositeOperation = 'source-over';
      const k = s * res, S = guildStyle(s);
      g.setTransform(k, 0, 0, k, -B.x0 * k, -B.y0 * k);
      g.fillStyle = doorLight(g); g.beginPath(); guildDoor(g); g.fill();
      g.fillStyle = LAMPLIT[0]; g.beginPath(); guildWindows(g); guildLamp(g); g.fill();
      g.lineWidth = S.il; g.strokeStyle = INK; g.beginPath(); guildWindows(g); guildMullions(g); guildLamp(g); g.stroke();
    });
    ctx.drawImage(p.c, G.x + p.x0, G.y + p.y0, p.w, p.h);
  }
  /** The warm light from the guild's windows, door and lamp, and its pool on the planks. */
  function guildGlow(ctx, G, k) {
    ctx.save(); ctx.translate(G.x, G.y); ctx.scale(G.s, G.s); ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, a) => {
      const gl = ctx.createRadialGradient(x, y, 0, x, y, r);
      gl.addColorStop(0, 'rgba(255,200,110,' + (a * k).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,190,100,0)');
      ctx.fillStyle = gl; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    for (const p of [[-34, -81], [34, -81], [-34, -37], [34, -37], [0, -106]]) glow(p[0], p[1], 15, 0.3);
    glow(0, -30, 46, 0.35); glow(18.2, -42, 16, 0.45);
    ctx.translate(0, 4); ctx.scale(1, 0.22); glow(0, 0, 70, 0.4);
    ctx.restore();
  }

  /** You, falling out of the ink onto the planks, facing the master. */
  function youLand(ctx, H, f, o) {
    const Y = H.you, u = Y.size / 100, fy = Y.y, ay = fy - 30 * u;
    const drop = o.still ? 1 : seg(f, 0, 0.2), land = o.still ? 1 : seg(f, 0.2, 0.32);
    const y = lerp(-0.45 * H.h, ay, drop * drop);
    if (drop < 1) {
      // the ink you fall in leaves a streak behind you
      const g = ctx.createLinearGradient(0, y - 0.5 * H.h, 0, y);
      g.addColorStop(0, rgba(INK, 0)); g.addColorStop(1, rgba(INK, 0.45));
      ctx.fillStyle = g; ctx.fillRect(Y.x - 10 * u, y - 0.5 * H.h, 20 * u, 0.5 * H.h);
    }
    if (land > 0 && land < 1) {
      // a splash of ink where you land
      const r = rng(77), k = ease(land);
      ctx.fillStyle = rgba(INK, 0.7 * (1 - land));
      for (let i = 0; i < 12; i++) {
        const a = Math.PI + r() * Math.PI, d = (14 + r() * 30) * u * k, rr = (1 + r() * 2.2) * u * (1 - land * 0.6), up = r();
        ctx.beginPath(); circle(ctx, Y.x + Math.cos(a) * d, fy + Math.sin(a) * d * 0.5 - Math.sin(land * Math.PI) * 10 * u * up, rr); ctx.fill();
      }
      ctx.strokeStyle = rgba(INK, 0.5 * (1 - land)); ctx.lineWidth = 1.4 * u;
      ctx.beginPath(); ctx.ellipse(Y.x, fy, (10 + 30 * k) * u, (3 + 9 * k) * u, 0, 0, TAU); ctx.stroke();
    }
    // stretched as you fall, squashed a little as you land
    const sq = drop < 1 ? -0.06 : land < 1 ? 0.08 * Math.sin(land * Math.PI) : 0;
    ctx.save(); ctx.translate(Y.x, fy); ctx.scale(1 + sq, 1 - sq); ctx.translate(-Y.x, -fy);
    draw(ctx, o.job, Y.x, y, { size: Y.size, look: o.look, t: o.t, facing: -1, still: o.still });
    ctx.restore();
  }

  function openQuay(ctx, w, h, f, o) {
    const H = harborLayout(w, h), t = o.t, still = o.still;
    harborSky(ctx, H, false, t, still);
    harborSea(ctx, H, false, t, still);
    // the lighthouse lights as you land
    harborLighthouse(ctx, H, still ? 1 : ease(seg(f, 0.3, 0.4)), t, still);
    const fl = seg(f, 0.3, 0.52);
    if (!still && fl > 0 && fl < 1) {
      const lx = H.lh.x, ly = H.lh.y - 133 * H.lh.s, R = (40 + 160 * fl) * H.lh.s;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const gl = ctx.createRadialGradient(lx, ly, 0, lx, ly, R);
      gl.addColorStop(0, 'rgba(255,240,190,' + (0.8 * (1 - fl)).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = gl; ctx.fillRect(lx - R, ly - R, R * 2, R * 2);
      ctx.restore();
    }
    fog(ctx, 0, H.yH - h * 0.08, w, H.yQ - H.yH + h * 0.12, t, 0.7);
    quay(ctx, 0, H.yQ, w, h - H.yQ); quayEdge(ctx, 0, w, H.yQ);
    guild(ctx, H.guild, o.job, false);
    guildGlow(ctx, H.guild, 0.7);
    // your job's master at the door nods to you, once
    const M = H.master, nod = still ? 1 : f < 0.52 || f >= 0.78 ? 0 : f < 0.58 || f >= 0.72 ? 1 : 2;
    draw(ctx, o.job, M.x, M.y - 0.3 * M.size, { size: M.size, elder: true, nod: nod, still: true });
    youLand(ctx, H, f, o);
    night(ctx, w, h, 0.7);
  }

  /** The blank rising beyond the sea, k 0..1: paper white with a torn top, eating sky and sea. */
  function blankRise(ctx, H, k, t, still) {
    const w = H.w, h = H.h, top = H.yH - h * (0.02 + 0.19 * k), bot = H.yH + (H.yQ - H.yH) * (0.08 + 0.3 * k);
    const r = rng(2468), n = 26, P = [];
    for (let i = 0; i <= n; i++) {
      const wob = still ? 0 : Math.sin(t * 0.9 + i * 1.7) * h * 0.004;
      P.push({ x: (i / n) * w, y: top + (r() - 0.5) * h * 0.03 + Math.sin(i * 0.8) * h * 0.012 + wob, m: (r() - 0.5) * h * 0.022 });
    }
    const edge = (q) => {
      q.moveTo(-4, P[0].y);
      for (let i = 0; i < n; i++) { const a = P[i], b = P[i + 1]; q.lineTo((a.x + b.x) / 2, (a.y + b.y) / 2 + a.m); q.lineTo(b.x, b.y); }
      q.lineTo(w + 4, P[n].y);
    };
    const gg = ctx.createLinearGradient(0, top - h * 0.14, 0, top + h * 0.02);
    gg.addColorStop(0, 'rgba(251,248,239,0)'); gg.addColorStop(1, 'rgba(251,248,239,0.2)');
    ctx.fillStyle = gg; ctx.fillRect(0, top - h * 0.14, w, h * 0.16);
    ctx.beginPath(); edge(ctx); ctx.lineTo(w + 4, bot); ctx.lineTo(-4, bot); ctx.closePath();
    const bg = ctx.createLinearGradient(0, top, 0, bot);
    bg.addColorStop(0, BLANK); bg.addColorStop(0.75, BLANK); bg.addColorStop(1, 'rgba(251,248,239,0)');
    ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = rgba(PRINT2, 0.6); ctx.lineWidth = 1.3; ctx.beginPath(); edge(ctx); ctx.stroke();
    // flakes of it drifting up
    const fr = rng(1357);
    ctx.fillStyle = BLANK;
    for (let i = 0; i < 18; i++) {
      const x = fr() * w, ph = fr(), sp = 0.05 + fr() * 0.05, sz = 2 + fr() * 4;
      const up = still ? ph : mod(ph + t * sp, 1), y = top - up * h * 0.12, s = sz * (1 - up * 0.7);
      ctx.globalAlpha = 1 - up;
      ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x - s * 0.2, y - s * 0.8); ctx.lineTo(x + s, y - s * 0.1); ctx.lineTo(x + s * 0.3, y + s * 0.7); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function openNight(ctx, w, h, f, o) {
    const H = harborLayout(w, h), t = o.t, still = o.still;
    harborSky(ctx, H, true, t, still);
    harborSea(ctx, H, true, t, still);
    blankRise(ctx, H, still ? 1 : ease(seg(f, 0.03, 0.85)), t, still);
    harborLighthouse(ctx, H, 1, t + 5, still);
    fog(ctx, 0, H.yH - h * 0.1, w, H.yQ - H.yH + h * 0.14, t, 0.9);
    quay(ctx, 0, H.yQ, w, h - H.yQ); quayEdge(ctx, 0, w, H.yQ);
    ctx.fillStyle = 'rgba(8,12,28,0.42)'; ctx.fillRect(0, H.yQ - 8, w, h - H.yQ + 8);
    guild(ctx, H.guild, o.job, true);
    guildGlow(ctx, H.guild, 1);
    const M = H.master, Y = H.you;
    draw(ctx, o.job, M.x, M.y - 0.3 * M.size, { size: M.size, elder: true, still: true });
    draw(ctx, o.job, Y.x, Y.y - 0.3 * Y.size, { size: Y.size, look: o.look, t: t, still: still });
    const dk = ctx.createLinearGradient(0, H.yH, 0, h);
    dk.addColorStop(0, 'rgba(8,12,28,0)'); dk.addColorStop(1, 'rgba(8,12,28,0.38)');
    ctx.fillStyle = dk; ctx.fillRect(0, H.yH, w, h - H.yH);
    night(ctx, w, h, 1);
  }

  const SCENES = [openShop, openTouch, openInk, openQuay, openNight];
  /** One frame of the opening on ctx (CSS px), w x h: picture k 0..4, f 0..1 through it, o { job, look, t, still }. */
  function opening(ctx, w, h, k, f, o) {
    const i = clamp(k | 0, 0, SCENES.length - 1), p = Object.assign({ t: 0, still: false }, o);
    if (!JOBS[p.job]) p.job = 'pioneer';
    const ff = clamp(f || 0, 0, 1);
    ctx.save();
    SCENES[i](ctx, w, h, ff, p);
    ctx.restore();
    if (i === 1) touchEnd(ctx, w, h, ff);
  }

  // ================================================================ the codes

  const LOOP8 = { frames: 8, fps: 8, loop: true, still: 0 };
  const SPEC = {};
  function job(code) {
    SPEC[code] = { size: 76, box: { x0: -46, y0: -92, x1: 62, y1: 40 }, anims: JOB_ANIMS, paint: Book.paint(code),
      key: (o) => lookKey(code, o.look) + (o.head ? '.head' : gearKey(o)) + (o.elder ? '.elder' : '') + (o.lines ? '.ink' : '') + (o.unarmed ? '.bare' : '') + (o.nod ? '.nod' + clamp(o.nod | 0, 0, 2) : '') };
  }
  ['pioneer', 'lookout', 'stargazer', 'lamplighter', 'dancer'].forEach(job);
  /**
   * A monster drawn by Mob: its size (WorldArt.SIZE, as before), which animal, how far its feet are
   * below the point it stands on (CSS px; the point is the middle of its body, the ring round an elite
   * or a boss stays round its feet), its box in the animal's units (every frame, measured), its speed.
   */
  function pet(code, size, name, feet, box, fps) {
    const u = size / 100, K = MOB_U / u, fy = feet / u;
    SPEC[code] = { size: size, box: { x0: box[0] * K, y0: box[1] * K + fy, x1: box[2] * K, y1: box[3] * K + fy }, loop: { frames: 8, fps: fps, loop: true, still: 0 },
      paint: (g, S, anim, f) => { g.save(); g.translate(0, fy); g.scale(K, K); Mob.draw(g, name, f / 8, S.u * K); g.restore(); } };
  }
  pet('snakelet', 64, 'penguin', 16, [-15, -27, 14, 6], 9);
  pet('lacedragon', 62, 'lizard', 12, [-19, -19, 21, 9], 8);
  pet('flyfish', 62, 'flyfish', 15, [-21, -30, 16, 6], 12);
  pet('crab', 68, 'crab', 20, [-19, -34, 19, 8], 8);
  pet('serpent', 110, 'kingpenguin', 34, [-28, -87, 32, 12], 7);
  pet('islandfish', 240, 'whale', 50, [-117, -125, 121, 44], 6);
  SPEC.light = { size: 28, box: { x0: -50, y0: -50, x1: 50, y1: 50 }, loop: { frames: 8, fps: 6, loop: true, still: 0 }, paint: (g, S, anim, f, o) => paintLight(g, S, f / 8, clamp(o.tier | 0, 0, 2)), key: (o) => 't' + clamp(o.tier | 0, 0, 2) };
  SPEC.crate = { size: 62, box: { x0: -30, y0: -30, x1: 36, y1: 34 }, loop: { frames: 8, fps: 4, loop: true, still: 6 }, paint: (g, S, anim, f) => paintCrate(g, S, f / 8), texture: paperGrain, alpha: 0.2 };
  SPEC.lighthouse = { size: 150, box: { x0: -50, y0: -136, x1: 50, y1: 58 }, loop: { frames: 8, fps: 3, loop: true, still: 0 }, paint: (g, S, anim, f) => paintLighthouse(g, S, f / 8), texture: paperGrain, alpha: 0.3 };
  SPEC.gate = { size: 92, box: { x0: -74, y0: -134, x1: 96, y1: 24 }, loop: { frames: 8, fps: 4, loop: true, still: 0 }, paint: (g, S, anim, f) => paintGate(g, S, f / 8), texture: paperGrain, alpha: 0.3 };
  SPEC.house = { size: 120, box: { x0: -56, y0: -158, x1: 56, y1: 10 }, loop: { frames: 8, fps: 3, loop: true, still: 0 }, paint: (g, S, anim, f, o) => paintHouse(g, S, f / 8, o.v ? 1 : 0), key: (o) => 'v' + (o.v ? 1 : 0), texture: paperGrain, alpha: 0.3 };
  SPEC.fence = { size: 100, box: { x0: -4, y0: -66, x1: FENCE.n * FENCE.step + 4, y1: 4 }, loop: { frames: 1, fps: 1, loop: true, still: 0 }, paint: (g, S) => paintFence(g, S), texture: paperGrain, alpha: 0.3 };
  SPEC.ship = { size: 160, box: { x0: -80, y0: -118, x1: 80, y1: 52 }, loop: { frames: 8, fps: 3, loop: true, still: 0 }, paint: (g, S, anim, f) => paintShip(g, S, f / 8), texture: paperGrain, alpha: 0.3 };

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
        const sp = SPEC[code]; if (!sp) continue;
        if (sp.anims) { for (const anim in sp.anims) for (let f = 0; f < sp.anims[anim].frames; f++) warmQueue.push([code, { anim: anim, frame: f, look: o && o.look }]); }
        else if (code === 'light') { for (let tier = 0; tier < 3; tier++) for (let f = 0; f < sp.loop.frames; f++) warmQueue.push([code, { tier: tier, frame: f }]); }
        else for (let f = 0; f < sp.loop.frames; f++) warmQueue.push([code, { frame: f }]);
      }
    }
    // paint each one for real: the frame budget would hand back a resting frame instead
    const end = now() + (ms == null ? 1e9 : ms), keep = budgetMs;
    budgetMs = 0;
    while (warmQueue.length && now() < end) { const job = warmQueue.shift(); prepare(job[0], job[1]); }
    budgetMs = keep;
    return warmQueue.length === 0;
  }

  function keyFor(code, sp, anim, f, size, res, o) {
    return code + '|' + (anim || '') + '|' + f + '|' + size + '|' + res.toFixed(3) + '|' + (sp.key ? sp.key(o) : '') + (o.flash ? '|f' : '');
  }
  function prepare(code, o) {
    const sp = SPEC[code]; if (!sp) return null;
    const size = o.size || sp.size, u = size / 100, res = o.res || curRes;
    let anim = null, A = sp.loop;
    if (sp.anims) { anim = sp.anims[o.anim] ? o.anim : 'idle'; A = sp.anims[anim]; }
    const f = frameOf(A, o);
    const key = keyFor(code, sp, anim, f, size, res, o);
    let pic = cache.get(key);
    if (pic) { cache.delete(key); cache.set(key, pic); return pic; }
    if (budgetMs && spentMs > budgetMs) {
      // over budget: show the resting frame if it is ready, and paint this one in a later frame
      const fallback = cache.get(keyFor(code, sp, anim, A.still || 0, size, res, o));
      if (fallback) return fallback;
    }
    const t0 = now();
    pic = picture(key, sp.box, u, res, function (g) {
      const S = styleFor(u);
      const own = sp.paint(g, S, anim, f, o);
      finish(g, sp.texture, sp.alpha || 0, Math.max(o.flash ? 0.8 : 0, own || 0));
    });
    spentMs += now() - t0;
    return pic;
  }

  /** Draw a thing standing at (x, y). See the top of the file for o. */
  function draw(ctx, code, x, y, o) {
    const sp = SPEC[code];
    if (!sp) return false;
    o = o || NONE;
    const size = o.size || sp.size, u = size / 100;
    if (o.me && sp.anims) {
      // you carry a little light: a warm pool under your feet, so you find yourself in a crowd
      const R = 40 * u, fy = y + 29 * u;
      ctx.save(); ctx.translate(x, fy); ctx.scale(1, 0.34);
      const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      gl.addColorStop(0, 'rgba(255,226,150,0.55)'); gl.addColorStop(0.6, 'rgba(255,214,120,0.22)'); gl.addColorStop(1, 'rgba(255,206,110,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
      ctx.restore();
    }
    const pic = prepare(code, o);
    if ((o.facing || 1) < 0) {
      ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1);
      ctx.drawImage(pic.c, pic.x0, pic.y0, pic.w, pic.h);
      ctx.restore();
    } else {
      ctx.drawImage(pic.c, x + pic.x0, y + pic.y0, pic.w, pic.h);
    }
    return true;
  }

  const api = {
    CODES: Object.keys(SPEC),
    JOBS: Object.keys(JOBS),
    MONSTERS: ['snakelet', 'lacedragon', 'flyfish', 'crab', 'serpent', 'islandfish'],
    SIZE: Object.keys(SPEC).reduce(function (m, k) { m[k] = SPEC[k].size; return m; }, {}),
    ANIMS: JOB_ANIMS,
    LOOKS: { sex: ['m', 'f'], face: ['round', 'smile', 'sharp'], hair: ['short', 'ponytail', 'bob'], hairColor: Object.keys(HAIRS), skin: Object.keys(SKINS) },
    jobLook: function (code) { return Object.assign({}, JOBS[code] && JOBS[code].look); },
    /** The picture's box around (x, y) in world units at a size: for culling and layout. */
    box: function (code, size) {
      const sp = SPEC[code]; if (!sp) return null;
      const u = (size || sp.size) / 100;
      return { x0: sp.box.x0 * u, y0: sp.box.y0 * u, x1: sp.box.x1 * u, y1: sp.box.y1 * u };
    },
    /** How many frames a code (and a job's anim) has, and its speed. */
    frames: function (code, anim) {
      const sp = SPEC[code]; if (!sp) return null;
      const A = sp.anims ? sp.anims[anim] || sp.anims.idle : sp.loop;
      return { frames: A.frames, fps: A.fps, loop: !!A.loop, hit: A.hit };
    },
    draw: draw, ground: ground, fog: fog, beam: beam, night: night, fx: fx, setRes: setRes, reset: reset,
    /** Small pictures: every ICON code, and the world codes fitted to a square. */
    ICONS: Object.keys(ICON),
    icon: icon, iconURL: iconURL, warmIcons: warmIcons, quay: quay, quayEdge: quayEdge, townFloor: townFloor, townWall: townWall,
    /** The opening's five pictures (see the opening above): picture k, f 0..1 through it. */
    opening: opening, OPENING: SCENES.length,
    tick: tick, warm: warm,
    cacheBytes: function () { return cacheBytes; },
    /** Change the picture cache's size (MB); a review page that shows everything enlarged needs more. */
    cacheLimit: function (mb) { CACHE_MAX = Math.max(8, mb) * 1024 * 1024; },
  };
  if (root) root.WorldArt = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
