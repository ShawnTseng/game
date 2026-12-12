/*
 * stage-art.js: the moving warnings and the guild's map, drawn with WorldArt's pen (art style M,
 * block 1). Load after world-art.js.
 *
 *   effects   StageArt.fx: mark (where something thrown lands), ripple (where 長右 comes up), mound
 *             (長右 moving under the water), aim (the line a charge or a swoop runs along), ray (the
 *             cross of light a flower of 迷穀老樹 will shine along) and rayBurst (its flash). What will
 *             hurt you is persimmon with points or dashes, never colour alone.
 *   map       StageArt.map: a page of the book. paper, town, place (written when lit, faint with a ?
 *             when not), outline (blank paper), fire, path, glow, halo, frame, ring, beat (map.js
 *             lays them out; the town's gate breathes with the same glow, halo and beat, so whatever
 *             glows is a way to go)
 *
 * Effects take t in seconds (0 holds them still). Plain script, no DOM text; sets globalThis.StageArt.
 */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mod = (a, n) => ((a % n) + n) % n;
  // <palette-checked>
  // ---------------------------------------------------------------- effects (drawn live, world units)
  // Whatever can hurt you is persimmon with an ink edge, dashes and teeth that turn: never colour
  // alone (owner is red-green colour-blind). Drawn with WorldArt's pen (art style M).

  const PEN = () => root.WorldArt.pen;
  /** Run fn with the pen at this canvas's resolution (lines in game px). */
  function inPen(ctx, cls, fn) { const P = PEN(); return P.withPen(P.unitPx(ctx), cls, () => fn(P)); }
  /** A ring that hurts: a dashed ink line turning with t, persimmon teeth pointing out. */
  function dangerRing(ctx, P, rx, ry, t, teeth) {
    const n = 24, turn = (t * 0.5) % (TAU / n);
    for (let i = 0; i < n; i++) {
      const b0 = (i / n) * TAU + turn, q = [];
      for (let k = 0; k <= 3; k++) { const a = b0 + ((TAU / n) * 0.55 * k) / 3; q.push([Math.cos(a) * rx, Math.sin(a) * ry]); }
      P.penLine(ctx, q, P.PALETTE.px.ui, 300 + i, P.IK.key, 0);
    }
    for (let i = 0; i < (teeth || 10); i++) {
      const a = ((i + 0.5) / (teeth || 10)) * TAU - turn, cx = Math.cos(a) * rx, cy = Math.sin(a) * ry, nx = Math.cos(a), ny = Math.sin(a) * (ry / rx);
      P.shp(ctx, [[cx + nx * 9, cy + ny * 9], [cx - ny * 4, cy + nx * 2], [cx + ny * 4, cy - nx * 2]], 'per', { flat: true, line: P.PALETTE.px.detail * 1.2, sd: 330 + i });
    }
  }
  function fillUp(ctx, P, rx, ry, k, ink) {
    ctx.fillStyle = P.inkA(ink, 0.18); ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill();
    const q = clamp(k, 0, 1); ctx.fillStyle = P.inkA(ink, 0.3); ctx.beginPath(); ctx.ellipse(0, 0, rx * q, ry * q, 0, 0, TAU); ctx.fill();
  }

  const penFx = {
    /** Where something thrown will land: a dashed ring with teeth round the whole area it hits, filling in until it lands (k 0..1). */
    mark: function (ctx, x, y, r, k, t) {
      inPen(ctx, 'ui', (P) => {
        ctx.save(); ctx.translate(x, y);
        fillUp(ctx, P, r, r, k, 'per');
        dangerRing(ctx, P, r, r, t, 10);
        ctx.restore();
      });
    },
    /** Where 長右 will come up out of the water: the water rising inside a turning dashed edge with teeth (k 0..1). */
    ripple: function (ctx, x, y, r, k, t) {
      inPen(ctx, 'ui', (P) => {
        ctx.save(); ctx.translate(x, y);
        fillUp(ctx, P, r, r, k, 'blue');
        for (let i = 0; i < 3; i++) {
          const q = mod(t * 0.9 + i / 3, 1);
          ctx.globalAlpha = 1 - q;
          P.MK.water(ctx, -r * 0.5 * q - 8, (i - 1) * r * 0.14, 14 + 10 * q, 340 + i, P.IK.key, P.PALETTE.px.detail * 1.2);
        }
        ctx.globalAlpha = 1;
        dangerRing(ctx, P, r, r, t, 12);
        ctx.restore();
      });
    },
    /** 長右 moving under the water: rings spreading round the tips of its four ears. */
    mound: function (ctx, x, y, r, t) {
      inPen(ctx, 'ui', (P) => {
        ctx.save(); ctx.translate(x, y);
        for (let i = 0; i < 2; i++) {
          const q = mod(t * 1.2 + i / 2, 1);
          ctx.globalAlpha = 1 - q;
          P.penLine(ctx, P.oval(0, 0, r * (0.5 + 0.6 * q), r * (0.2 + 0.25 * q), 32).concat([[r * (0.5 + 0.6 * q), 0]]), P.PALETTE.px.detail * 1.4, 350 + i, P.IK.key, 0);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = P.inkA('blue', 0.45); ctx.beginPath(); ctx.ellipse(0, 0, r * 0.5, r * 0.2, 0, 0, TAU); ctx.fill();
        for (const [ex, s] of [[-0.2, 1], [-0.07, 0.8], [0.07, 0.8], [0.2, 1]]) {
          const bob = Math.sin(t * 4 + ex * 9) * r * 0.02;
          P.shp(ctx, P.oval(ex * r, -r * 0.06 + bob, r * 0.06 * s, r * 0.08 * s, 12, Math.PI, TAU).concat([[ex * r + r * 0.06 * s, -r * 0.06 + bob]]), 'lilac', { flat: true, line: P.PALETTE.px.detail * 1.4, sd: 355 + ex * 10 });
        }
        ctx.restore();
      });
    },
    /** The line a charge will run along (狸力): persimmon dashes moving out, an ink-edged point at the end (k 0..1 aiming). */
    aim: function (ctx, x, y, ux, uy, len, k, t) {
      inPen(ctx, 'ui', (P) => {
        const x1 = x + ux * len, y1 = y + uy * len, D = 18, off = (t * 60) % D;
        ctx.save(); ctx.globalAlpha = 0.4 + 0.6 * clamp(k, 0, 1);
        for (let d = off; d < len - 8; d += D) {
          const e = Math.min(len - 8, d + D * 0.55);
          P.penLine(ctx, [[x + ux * d, y + uy * d], [x + ux * e, y + uy * e]], P.PALETTE.px.ui * 2.2, 360 + d, P.IK.key, 0);
          P.penLine(ctx, [[x + ux * d, y + uy * d], [x + ux * e, y + uy * e]], P.PALETTE.px.ui * 1.1, 361 + d, P.IK.per, 0);
        }
        const px = -uy, py = ux;
        P.shp(ctx, [[x1 + ux * 13, y1 + uy * 13], [x1 + px * 8, y1 + py * 8], [x1 - px * 8, y1 - py * 8]], 'per', { flat: true, line: P.PALETTE.px.detail * 1.4, sd: 370 });
        ctx.restore();
      });
    },
    /**
     * A flower of 迷穀老樹 lit, about to shine (block 3): a cross of two bands w wide through (x, y), one
     * along angle a, each len long both ways. Persimmon filling across the band as k goes 0..1, ink
     * dashes running out along its edges, persimmon teeth pointing out near the flower, and the flower
     * itself glowing with a four-pointed star turned to the cross. Plain strokes, not the pen: a band
     * runs off the screen.
     */
    ray: function (ctx, x, y, a, len, w, k, t) {
      const P = PEN(), q = clamp(k, 0, 1), hw = w / 2, D = 24;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      for (let arm = 0; arm < 2; arm++) {
        if (arm) ctx.rotate(Math.PI / 2);
        ctx.fillStyle = P.inkA('per', 0.14); ctx.fillRect(-len, -hw, len * 2, w);
        ctx.fillStyle = P.inkA('per', 0.3); ctx.fillRect(-len, -hw * q, len * 2, w * q);
      }
      ctx.rotate(-Math.PI / 2);
      ctx.lineCap = 'round'; ctx.strokeStyle = P.IK.key; ctx.lineWidth = P.PALETTE.px.ui;
      ctx.setLineDash([D * 0.55, D * 0.45]); ctx.lineDashOffset = -mod(t * 60, D);
      for (let arm = 0; arm < 2; arm++) {
        if (arm) ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        // each edge drawn out from the flower both ways, so the dashes run outward
        for (const s of [-1, 1]) for (const d of [-1, 1]) { ctx.moveTo(d * hw, s * hw); ctx.lineTo(d * len, s * hw); }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = P.IK.per; ctx.lineWidth = P.PALETTE.px.detail * 1.2;
      const off = mod(t * 60, 70);
      for (let arm = 0; arm < 2; arm++) {
        if (arm) ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        for (let u = hw + 20 + off; u < Math.min(len, 300); u += 70) for (const d of [-1, 1]) for (const s of [-1, 1]) {
          ctx.moveTo(d * u, s * (hw + 9)); ctx.lineTo(d * u - 5, s * hw); ctx.lineTo(d * u + 5, s * hw); ctx.closePath();
        }
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
      // the flower glowing, its star turned to the cross
      const r = 14 + 12 * q, gl = ctx.createRadialGradient(x, y, 1, x, y, r);
      gl.addColorStop(0, P.inkA('cream', 0.95)); gl.addColorStop(0.5, P.inkA('ochre', 0.6)); gl.addColorStop(1, P.inkA('ochre', 0));
      ctx.save(); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.translate(x, y); ctx.rotate(a);
      inPen(ctx, 'ui', (P2) => P2.spark4(ctx, 0, 0, 8 + 10 * q, 'cream', 380));
      ctx.restore();
    },
    /** The light going out along the cross (k 0..1 after it shines): a cream flash edged in ochre, fading. */
    rayBurst: function (ctx, x, y, a, len, w, k) {
      const P = PEN(), q = clamp(k, 0, 1), hw = (w / 2) * (1 + 0.4 * q);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.globalAlpha = 1 - q;
      for (let arm = 0; arm < 2; arm++) {
        if (arm) ctx.rotate(Math.PI / 2);
        ctx.fillStyle = P.inkA('ochre', 0.55); ctx.fillRect(-len, -hw, len * 2, hw * 2);
        ctx.fillStyle = P.inkA('cream', 0.9); ctx.fillRect(-len, -hw * 0.5, len * 2, hw);
      }
      ctx.restore();
    },
  };

  // ---------------------------------------------------------------- the map: a page of the book (plan 2.3)
  // The town in the middle; a mountain written into the book is drawn in ink, the next one is a
  // faint outline with a question mark, the rest is blank paper (no fog). s: a place's size in CSS px.

  const PULSE = 2.4; // seconds for a glow to go bright and back
  /** A question mark in the pen (no font): a hook and a dot. */
  function query(ctx, P, x, y, s, a) {
    ctx.save(); ctx.globalAlpha = a;
    P.penLine(ctx, [[x - s * 0.3, y - s * 0.35], [x - s * 0.22, y - s * 0.62], [x + s * 0.05, y - s * 0.72], [x + s * 0.3, y - s * 0.55], [x + s * 0.24, y - s * 0.3], [x, y - s * 0.12], [x, y + s * 0.1]], Math.max(1.6, s * 0.12), 380, P.IK.key, 0);
    P.inkDot(ctx, x, y + s * 0.36, Math.max(1.2, s * 0.08));
    ctx.restore();
  }
  /** Three peaks and the West Sea at their foot: 招搖山. faint draws the outline only. */
  function mountain(ctx, P, s, faint, sea) {
    const peaks = [[-0.3, 0.2, 0.26, 0.42], [0.04, 0.16, 0.3, 0.56], [0.3, 0.2, 0.22, 0.36]];
    if (sea && !faint) {
      P.shp(ctx, [[-0.62 * s, -0.1 * s], [-0.34 * s, -0.02 * s], [-0.4 * s, 0.22 * s], [-0.62 * s, 0.3 * s]], 'blue', { flat: true, line: P.PALETTE.px.detail * 1.3, sd: 390 });
      for (const [wx, wy] of [[-0.58, 0.04], [-0.52, 0.18]]) P.MK.water(ctx, wx * s, wy * s, s * 0.12, 391 + wx, P.IK.key);
    }
    for (let i = 0; i < peaks.length; i++) {
      const [px, py, hw, h] = peaks[i], pts = [[(px - hw) * s, py * s], [(px - hw * 0.3) * s, (py - h * 0.75) * s], [px * s, (py - h) * s], [(px + hw * 0.45) * s, (py - h * 0.6) * s], [(px + hw) * s, py * s]];
      if (faint) { ctx.save(); ctx.globalAlpha = 0.35; P.penLine(ctx, pts, P.PALETTE.px.ground, 400 + i, P.IK.key); ctx.restore(); continue; }
      P.shp(ctx, pts, 'green', { line: P.PALETTE.px.ground, sd: 400 + i, hk: 0.45 });
      P.penLine(ctx, [[px * s, (py - h) * s], [(px - hw * 0.1) * s, (py - h * 0.4) * s]], P.PALETTE.px.detail, 405 + i, P.IK.key, 0);
    }
    if (!faint) for (const [tx, ty] of [[-0.12, 0.17], [0.16, 0.18], [0.42, 0.15]]) P.MK.grass(ctx, tx * s, ty * s, s * 0.08, 410 + tx * 10);
  }

  /** A small wood of round trees, the middle one in flower: 迷穀林. faint draws the outline only. */
  function wood(ctx, P, s, faint) {
    const trees = [[-0.3, 0.2, 0.17], [0.3, 0.2, 0.16], [0.02, 0.16, 0.23]];
    for (let i = 0; i < trees.length; i++) {
      const [tx, ty, r] = trees[i], crown = P.lump(tx * s, (ty - r * 1.5) * s, r * s, r * 0.82 * s, 500 + i, 0.22, 22);
      if (faint) { ctx.save(); ctx.globalAlpha = 0.35; P.penLine(ctx, crown.concat([crown[0], crown[1]]), P.PALETTE.px.ground, 400 + i, P.IK.key); ctx.restore(); continue; }
      P.shp(ctx, [[(tx - 0.03) * s, ty * s], [(tx - 0.025) * s, (ty - r * 0.9) * s], [(tx + 0.025) * s, (ty - r * 0.9) * s], [(tx + 0.03) * s, ty * s]], 'brown', { flat: true, line: P.PALETTE.px.ground, sd: 505 + i });
      P.shp(ctx, crown, 'green', { line: P.PALETTE.px.ground, sd: 508 + i, hk: 0.45 });
    }
    if (faint) return;
    for (const [fx, fy] of [[-0.06, -0.32], [0.09, -0.38], [0.02, -0.22]]) { P.inkDot(ctx, fx * s, fy * s, s * 0.026, P.IK.cream); P.inkDot(ctx, fx * s, fy * s, s * 0.011, P.IK.ochre); }
    for (const [gx, gy] of [[-0.12, 0.2], [0.18, 0.21]]) P.MK.grass(ctx, gx * s, gy * s, s * 0.07, 512 + gx * 10);
  }

  /**
   * 勒拿 Lerna's spring (world-map.md 4.2): the water of Amymone ringed with cut stones, reeds by it and
   * the plane tree it grew under (保薩尼亞斯 2.37.4). faint draws the outline only.
   */
  function marsh(ctx, P, s, faint) {
    const pool = P.oval(-0.06 * s, 0.1 * s, 0.38 * s, 0.13 * s, 28), crown = P.lump(0.3 * s, -0.24 * s, 0.2 * s, 0.16 * s, 520, 0.22, 22);
    if (faint) {
      ctx.save(); ctx.globalAlpha = 0.35;
      P.penLine(ctx, pool.concat([pool[0], pool[1]]), P.PALETTE.px.ground, 400, P.IK.key);
      P.penLine(ctx, crown.concat([crown[0], crown[1]]), P.PALETTE.px.ground, 401, P.IK.key);
      ctx.restore();
      return;
    }
    // the plane tree behind the spring: a pale, mottled trunk, its crown, two of its round seed balls hanging
    P.shp(ctx, [[0.27 * s, 0.06 * s], [0.28 * s, -0.16 * s], [0.33 * s, -0.16 * s], [0.34 * s, 0.06 * s]], 'cream', { flat: true, line: P.PALETTE.px.ground, sd: 521 });
    for (const [bx, by] of [[0.295, -0.04], [0.32, -0.1]]) P.inkDot(ctx, bx * s, by * s, s * 0.012, P.IK.gray);
    P.shp(ctx, crown, 'green', { line: P.PALETTE.px.ground, sd: 522, hk: 0.45 });
    for (const [bx, by] of [[0.2, -0.1], [0.4, -0.12]]) { P.penLine(ctx, [[bx * s, (by - 0.03) * s], [bx * s, by * s]], P.PALETTE.px.detail, 523 + bx, P.IK.key, 0); P.inkDot(ctx, bx * s, (by + 0.02) * s, s * 0.022, P.IK.brown); }
    // the water, and the stones round it
    P.shp(ctx, pool, 'blue', { flat: true, line: P.PALETTE.px.ground, sd: 524 });
    for (const [wx, wy] of [[-0.2, 0.08], [0.06, 0.12]]) P.MK.water(ctx, wx * s, wy * s, s * 0.1, 525 + wx, P.IK.cream);
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.05 + (0.9 * i) / 8); P.shp(ctx, P.lump(-0.06 * s + Math.cos(a) * 0.4 * s, 0.1 * s + Math.sin(a) * 0.15 * s, 0.05 * s, 0.03 * s, 530 + i, 0.15, 10), 'gray', { flat: true, line: P.PALETTE.px.detail, sd: 540 + i }); }
    // reeds at the water's edge, their brown heads
    for (const [rx, ry, h] of [[-0.42, 0.04, 0.2], [-0.36, 0.02, 0.26], [-0.3, 0.05, 0.18]]) {
      P.penLine(ctx, [[rx * s, ry * s], [(rx + 0.01) * s, (ry - h) * s]], P.PALETTE.px.detail * 1.1, 550 + rx, P.IK.green, 0);
      P.shp(ctx, P.oval((rx + 0.01) * s, (ry - h + 0.03) * s, s * 0.012, s * 0.035, 8), 'brown', { flat: true, line: P.PALETTE.px.detail * 0.8, sd: 560 + rx });
    }
  }

  const map = {
    /** The page: paper, a thin double frame and the fold down the middle. */
    paper: function (ctx, w, h) {
      inPen(ctx, 'ui', (P) => {
        ctx.fillStyle = P.IK.paper; ctx.fillRect(0, 0, w, h);
        const m = Math.min(w, h) * 0.04;
        ctx.save(); ctx.globalAlpha = 0.5;
        P.penLine(ctx, [[m, m], [w - m, m], [w - m, h - m], [m, h - m], [m, m]], P.PALETTE.px.detail * 1.4, 420, P.IK.key, 0);
        P.penLine(ctx, [[m * 1.4, m * 1.4], [w - m * 1.4, m * 1.4], [w - m * 1.4, h - m * 1.4], [m * 1.4, h - m * 1.4], [m * 1.4, m * 1.4]], P.PALETTE.px.detail * 0.8, 421, P.IK.key, 0);
        ctx.globalAlpha = 0.18; ctx.fillStyle = P.IK.key; ctx.fillRect(w / 2 - 0.5, m, 1, h - m * 2);
        ctx.restore();
      });
    },
    /** The town: one wall round a square, the gate at the top. Returns where the gate is. */
    town: function (ctx, x, y, s) {
      const R = s * 0.5;
      return inPen(ctx, 'ground', (P) => {
        ctx.save(); ctx.translate(x, y);
        const wall = [[-R, -R * 0.62], [R, -R * 0.62], [R, R * 0.62], [-R, R * 0.62]];
        P.shp(ctx, wall, P.mixInk('ochre', 'paper', 0.3), { flat: true, line: P.PALETTE.px.ground * 1.2, sd: 430 });
        ctx.save(); ctx.globalAlpha = 0.35;
        for (const t of [-1 / 3, 1 / 3]) { P.penLine(ctx, [[t * 2 * R, -R * 0.62], [t * 2 * R, R * 0.62]], P.PALETTE.px.detail, 431 + t, P.IK.key, 0); P.penLine(ctx, [[-R, t * 1.24 * R], [R, t * 1.24 * R]], P.PALETTE.px.detail, 433 + t, P.IK.key, 0); }
        ctx.restore();
        const gy = -R * 0.62, gw = R * 0.26;
        P.shp(ctx, [[-gw, gy + R * 0.08], [-gw, gy - R * 0.3], [gw, gy - R * 0.3], [gw, gy + R * 0.08]], 'brown', { flat: true, line: P.PALETTE.px.ground, sd: 436 });
        P.shp(ctx, [[-gw * 1.5, gy - R * 0.28], [gw * 1.5, gy - R * 0.28], [gw * 1.1, gy - R * 0.46], [-gw * 1.1, gy - R * 0.46]], 'ochre', { flat: true, line: P.PALETTE.px.ground, sd: 437 });
        P.shp(ctx, [[-gw * 0.5, gy + R * 0.08], [-gw * 0.5, gy - R * 0.16], [gw * 0.5, gy - R * 0.16], [gw * 0.5, gy + R * 0.08]], 'key', { flat: true, line: 0 });
        ctx.restore();
        return { gateX: x, gateY: y + gy - R * 0.1 };
      });
    },
    /**
     * A place: 'lit' (written into the book: inked), 'faint' (a region you cannot go into yet, on the
     * world page: its outline), else the next one (a faint outline and a question mark).
     */
    place: function (ctx, id, x, y, s, look) {
      inPen(ctx, 'ground', (P) => {
        ctx.save(); ctx.translate(x, y);
        const lit = look === 'lit';
        if (id === 'wayglow') wood(ctx, P, s, !lit);
        else if (id === 'lerna') marsh(ctx, P, s, !lit);
        else mountain(ctx, P, s, !lit, id === 'beckon');
        if (!lit && look !== 'faint') query(ctx, P, s * 0.02, -s * 0.12, s * 0.3, 0.7);
        ctx.restore();
      });
    },
    /** A place nobody can reach yet: blank paper; pressed (dx), a faint question mark shakes there. */
    outline: function (ctx, x, y, s, dx) {
      if (!dx) return;
      inPen(ctx, 'ui', (P) => query(ctx, P, x + dx, y, s * 0.3, 0.35));
    },
    /** By a place written into the book: its milestone (里程石). Not yet written: nothing. */
    fire: function (ctx, x, y, s, lit) {
      if (!lit) return;
      inPen(ctx, 'ground', (P) => {
        const h = s * 0.22, w = s * 0.08;
        P.footShadow(ctx, x, y, w * 1.4, w * 0.4, 0.2);
        P.shp(ctx, [[x - w, y], [x - w * 0.9, y - h * 0.9], [x, y - h], [x + w * 0.9, y - h * 0.9], [x + w, y]], 'gray', { line: P.PALETTE.px.ground, sd: 440, hk: 0.5 });
        for (let i = 0; i < 3; i++) P.penLine(ctx, [[x - w * 0.3, y - h * (0.75 - i * 0.2)], [x + w * 0.3, y - h * (0.75 - i * 0.2)]], P.PALETTE.px.detail, 441 + i, P.IK.key, 0);
      });
    },
    /** The way from the town's gate to the chosen place: ink dashes walking along (t; 0 holds them). */
    path: function (ctx, x0, y0, x1, y1, s, t) {
      inPen(ctx, 'ui', (P) => {
        const mx = (x0 + x1) / 2 + (y1 - y0) * 0.12, my = (y0 + y1) / 2 - (x1 - x0) * 0.12, n = Math.max(6, Math.round(Math.hypot(x1 - x0, y1 - y0) / Math.max(10, s / 9)));
        const at = (u) => [(1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * x1, (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * y1];
        const off = mod(t * 0.6, 1);
        for (let i = 0; i < n; i++) { const u0 = (i + off) / n, u1 = Math.min(1, u0 + 0.5 / n); if (u0 >= 1) continue; P.penLine(ctx, [at(u0), at((u0 + u1) / 2), at(u1)], Math.max(1.8, s / 50), 450 + i, P.IK.key, 0); }
      });
    },
    /** Light behind a place you can go to: an ochre wash, brighter and a little wider as k goes from 0 to 1. */
    glow: function (ctx, x, y, s, k) {
      const P = PEN(), r = s * (0.6 + 0.1 * k), gl = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
      gl.addColorStop(0, P.inkA('cream', 0.5 + 0.4 * k)); gl.addColorStop(0.6, P.inkA('ochre', 0.18 + 0.22 * k)); gl.addColorStop(1, P.inkA('ochre', 0));
      ctx.save(); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
    },
    /** A soft band of light round a place you can go to: ochre, brighter and a little wider as k goes from 0 to 1. */
    halo: function (ctx, x, y, s, k) {
      const P = PEN(), r = s * (0.54 + 0.12 * k), w = s * 0.14, gr = ctx.createRadialGradient(x, y, r - w, x, y, r + w);
      gr.addColorStop(0, P.inkA('ochre', 0)); gr.addColorStop(0.5, P.inkA('ochre', 0.1 + 0.6 * k)); gr.addColorStop(1, P.inkA('ochre', 0));
      ctx.save(); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r + w, 0, TAU); ctx.fill(); ctx.restore();
    },
    /** How bright a breathing light is t seconds in: 0, up to 1 and back every PULSE seconds (the map's places and the town's gate). */
    beat: function (t) {
      return 0.5 - 0.5 * Math.cos((t / PULSE) * TAU);
    },
    /** With reduced motion, a place you can go to is framed instead: an ochre band edged in ink. */
    frame: function (ctx, x, y, s) {
      inPen(ctx, 'ui', (P) => {
        const o = P.oval(x, y, s * 0.6, s * 0.5, 40).concat([[x + s * 0.6, y]]);
        P.penLine(ctx, o, P.PALETTE.px.ui * 2.6, 460, P.IK.key, 0); P.penLine(ctx, o, P.PALETTE.px.ui * 1.4, 461, P.IK.ochre, 0);
      });
    },
    /** The chosen place: a slowly turning ring of blue dashes on a cream edge. */
    ring: function (ctx, x, y, r, t) {
      inPen(ctx, 'ui', (P) => {
        P.penLine(ctx, P.oval(x, y, r, r, 48).concat([[x + r, y]]), P.PALETTE.px.ui * 2.4, 470, P.IK.cream, 0);
        const n = 14, turn = t * 0.5;
        for (let i = 0; i < n; i++) { const a0 = turn + (i / n) * TAU, q = []; for (let k = 0; k <= 3; k++) { const a = a0 + ((TAU / n) * 0.6 * k) / 3; q.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } P.penLine(ctx, q, P.PALETTE.px.ui * 1.4, 471 + i, P.IK.blue, 0); }
      });
    },
  };
  // </palette-checked>

  const api = { fx: penFx, map: map };
  if (root) root.StageArt = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
