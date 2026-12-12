/*
 * job-art.js: stand-in pictures for each job's own attacks (jobs.md 第 11b 塊), all drawn by code
 * until the new art style is picked; then the art session draws them again (or moves them into
 * world-art.js) and this file goes. A job's first attack keeps its picture in world-art.js. The
 * Swordsman's other three are his own, with moves of their own (第 15 塊), and so are the
 * Archer's (第 5 塊); the other jobs' three still use the four first ways to hit (game-core.js
 * HEROES.attacks). All are told apart by their
 * shapes (never by colour alone):
 *
 *   the Swordsman's own                in WorldArt's pen (art style M), dry brush (飛白) in ink:
 *                                      wave: a crescent that flies and cuts seeds; slam: a crack
 *                                      running along the ground; cry: the War Drum, standing
 *                                      where it went in, its call and its beats; whirl: Whirlwind's
 *                                      sweep going round him
 *   the Archer's own (第 5 塊)          in the same pen: rain: arrows dropping into a dashed ring
 *                                      that slows them; caltrop: iron points strewn at her feet
 *                                      that trip them; gale: curls of wind blowing out from her
 *   flying shots (the longbow's way)   bolt: Mage, an orb with a four-point spark; ray: Priest,
 *                                      an orb with eight rays
 *   cuts in front (the broadsword's)   flame: Mage, a fan of flames; hammer: Priest, a heavy
 *                                      swing ending in a hammer head
 *   strikes on a crowd (the stars')    judge: Priest, a sword of light coming down
 *   rings from you (the lantern's)     ward: Mage, a turning hexagon
 *
 * JobArt.CODES: every sticker here. JobArt.iconURL(code, px): a sticker for the page, px CSS pixels
 * square, with a paper edge (as WorldArt's). JobArt.fx[code](ctx, ...): the attack in a run. A
 * borrowed way takes the arguments of the WorldArt.fx effect it stands in for: a shot (x, y,
 * angle, trail), a cut (x, y, angle, radius, k, arc), a strike (x, y, k, size: falling until k is
 * 1), a ring (x, y, r, k). The Swordsman's: wave (x, y, angle, trail, half), slam (x, y, angle,
 * len, w, k, seed), cry (x, y, k, beat, t): the drum while it sounds, with call (x, y, r, k) as it
 * goes in and called (x, y, a, t) over each monster it called; whirl (x, y, r, k, dir); daze (x,
 * y, a, t) over a monster a crack or a caltrop stopped and cut (x, y, k) where a crescent cut a
 * shot. The Archer's: rainGround (x, y, r, k, seed) under the monsters and rain (x, y, r, k, t,
 * seed) over them; caltrop (x, y, r, k, seed); gale (x, y, r, k). Plain script, no DOM text; sets
 * globalThis.JobArt.
 */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const INK = '#2a1a10';
  const PAPER = '#f7eedb';
  const WOOD = ['#a0703f', '#6c4625', '#cb9965'];
  const GOLD = ['#ffd77a', '#b9862a', '#fff4cc'];
  const FIRE = ['#ffb347', '#e0662c', '#fff0b8'];
  const ARCANE = ['#b9a2ff', '#6a4fc9', '#f1eaff'];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rgba = (hex, a) => {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + clamp(a, 0, 1).toFixed(3) + ')';
  };
  function canvas(w, h) {
    const c = root.document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  // ---------------------------------------------------------------- shapes shared by stickers and runs

  /** A star of n points (n 4: a spark). */
  function spark(q, x, y, R, r, n, rot) {
    for (let i = 0; i < n * 2; i++) {
      const a = rot + (i / (n * 2)) * TAU - Math.PI / 2, rr = i % 2 ? r : R;
      if (i) q.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else q.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    q.closePath();
  }
  /** A flame pointing up, its base at (0, 0), h tall. */
  function flamePath(q, h) {
    const k = h / 88;
    q.moveTo(0, 0);
    q.bezierCurveTo(-26 * k, 0, -36 * k, -24 * k, -24 * k, -48 * k);
    q.bezierCurveTo(-22 * k, -38 * k, -14 * k, -34 * k, -10 * k, -40 * k);
    q.bezierCurveTo(-16 * k, -60 * k, -4 * k, -76 * k, 2 * k, -88 * k);
    q.bezierCurveTo(8 * k, -72 * k, 26 * k, -64 * k, 22 * k, -46 * k);
    q.bezierCurveTo(28 * k, -52 * k, 30 * k, -58 * k, 30 * k, -64 * k);
    q.bezierCurveTo(40 * k, -44 * k, 34 * k, 0, 0, 0);
    q.closePath();
  }
  /** A sword pointing +y, its tip at (0, 0), len long (the blade's light, a guard, a grip). */
  function lightSword(q, len, lw, glow) {
    const w = len * 0.13;
    if (glow) {
      const gl = q.createRadialGradient(0, -len * 0.45, 0, 0, -len * 0.45, len * 0.75);
      gl.addColorStop(0, rgba(GOLD[2], 0.75 * glow)); gl.addColorStop(1, rgba(GOLD[0], 0));
      q.fillStyle = gl; q.beginPath(); q.arc(0, -len * 0.45, len * 0.75, 0, TAU); q.fill();
    }
    q.beginPath(); q.moveTo(0, 0); q.lineTo(-w, -len * 0.18); q.lineTo(-w, -len * 0.66); q.lineTo(w, -len * 0.66); q.lineTo(w, -len * 0.18); q.closePath();
    q.fillStyle = GOLD[2]; q.fill(); q.lineWidth = lw; q.strokeStyle = INK; q.stroke();
    q.beginPath(); q.rect(-w * 3, -len * 0.74, w * 6, len * 0.08); q.fillStyle = GOLD[0]; q.fill(); q.stroke();
    q.beginPath(); q.rect(-w * 0.8, -len * 0.96, w * 1.6, len * 0.22); q.fillStyle = GOLD[1]; q.fill(); q.stroke();
  }
  /** A hexagon of radius r turned rot. */
  function hexagon(q, x, y, r, rot) {
    for (let i = 0; i < 6; i++) {
      const a = rot + (i / 6) * TAU;
      if (i) q.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else q.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    q.closePath();
  }
  /** Ink first, then a colour inside it: a stroke that reads on sand and on dark panels. */
  function inked(q, lw, col, path) {
    q.lineCap = 'round'; q.lineJoin = 'round';
    q.strokeStyle = INK; q.lineWidth = lw * 2.1; q.beginPath(); path(q); q.stroke();
    q.strokeStyle = col; q.lineWidth = lw; q.beginPath(); path(q); q.stroke();
  }

  // <palette-checked>
  // ---------------------------------------------------------------- the Swordsman's own, in WorldArt's pen (art style M)
  // His attacks are dry brush (飛白) in ink; nothing of his is persimmon (that colour means "this
  // hurts you"). Stickers: box -50..50; effects: world units, lines in game px.

  const PEN = () => root.WorldArt.pen;
  function inPen(ctx, res, cls, fn) { const P = PEN(); return P.withPen(res || P.unitPx(ctx), cls, () => fn(P)); }
  const PEN_ICON = {
    /** Sword Wave: a crescent of dry brush flying up and to the right, two speed lines behind it. */
    wave: function (g, P) {
      g.rotate(-Math.PI / 4);
      P.penLine(g, [[-46, -16], [-24, -16]], P.PALETTE.px.ui, 500, P.IK.key, 0); P.penLine(g, [[-44, 16], [-22, 16]], P.PALETTE.px.ui, 501, P.IK.key, 0);
      // the crescent solid (it has to read at 20 px), its back edge going dry
      const moon = [];
      for (let i = 0; i <= 16; i++) { const a = -1.15 + (2.3 * i) / 16; moon.push([-14 + Math.cos(a) * 40, Math.sin(a) * 40]); }
      for (let i = 16; i >= 0; i--) { const a = -0.61 + (1.22 * i) / 16; moon.push([-50 + Math.cos(a) * 63.8, Math.sin(a) * 63.8]); }
      P.shp(g, moon, 'key', { flat: true, line: P.PALETTE.px.ui, sd: 502 });
      P.dryBrush(g, -50, 0, 59, -0.55, 0.55, 10 / P.U(g, 1), 1, 0.85, 503); // 10 design units wide
    },
    /** Ground Slam: the ground split by a crack, stones jumping out of it. */
    slam: function (g, P) {
      P.shp(g, P.oval(0, 20, 46, 18, 32), P.mixInk('ochre', 'paper', 0.45), { flat: true, line: P.PALETTE.px.ui, sd: 510 });
      P.penLine(g, [[-42, 18], [-28, 12], [-16, 22], [-2, 12], [12, 21], [26, 12], [40, 18]], P.PALETTE.px.ui * 2.2, 511, P.IK.key, 0);
      for (const [x, y, s] of [[-24, -12, 9], [4, -30, 11], [28, -10, 8]]) P.shp(g, P.lump(x, y, s, s * 0.8, 512 + x, 0.25, 10), 'gray', { flat: true, line: P.PALETTE.px.ui, sd: 513 + x });
    },
    /** War Drum: a drum on its legs, a blue pennant behind it, two rings of its beat going out to the right. */
    cry: function (g, P) {
      for (let i = 0; i < 2; i++) {
        const r = 30 + i * 13, pts = [];
        for (let j = 0; j <= 8; j++) { const a = -0.8 + (j / 8) * 1.6; pts.push([-2 + Math.cos(a) * r, 4 + Math.sin(a) * r]); }
        P.penLine(g, pts, P.PALETTE.px.ui * (i ? 1.1 : 1.6), 520 + i, P.IK.key, 0);
      }
      P.penLine(g, [[-30, 30], [-34, -44]], P.PALETTE.px.ui * 1.8, 522, P.IK.brown, 0);
      P.shp(g, P.S2([[-34, -43], [-4, -38], [-14, -29], [0, -20], [-32, -22]]), 'blue', { flat: true, line: P.PALETTE.px.ui, sd: 523 });
      for (const lx of [-16, 0, 16]) P.penLine(g, [[lx * 0.8, 26], [lx * 1.1, 40]], P.PALETTE.px.ui * 1.8, 524 + lx, P.IK.brown, 0);
      P.shp(g, P.S2([[-24, -6], [24, -6], [27, 8], [22, 30], [-22, 30], [-27, 8]]), 'brown', { sd: 530 });
      for (const by of [2, 22]) P.penLine(g, [[-26, by], [0, by + 2], [26, by]], P.PALETTE.px.ui * 1.4, 531 + by, P.IK.ochre, 0);
      P.shp(g, P.oval(0, -6, 24, 9, 22), 'cream', { flat: true, line: P.PALETTE.px.ui, sd: 534 });
    },
    /** Arrow Rain: three arrows dropping down to the left onto a dashed ring on the ground. */
    rain: function (g, P) {
      dashRing(g, P, 4, 30, 38, 13, P.PALETTE.px.ui * 1.3, 700);
      for (const [x, y, s] of [[-18, 8, 1], [8, 20, 0.92], [24, -8, 0.85]]) penArrow(g, P, x, y, Math.PI * 0.36, 56 * s, P.PALETTE.px.ui, 702 + x);
    },
    /** Caltrops: three iron caltrops strewn on a patch of sand, their points up. */
    caltrop: function (g, P) {
      P.shp(g, P.lump(0, 18, 46, 20, 710, 0.2, 24), P.mixInk('ochre', 'paper', 0.4), { flat: true, line: P.PALETTE.px.ui, sd: 711 });
      for (const [x, y, s, a] of [[-22, 14, 15, 0.2], [20, 22, 13, 1.1], [2, -6, 19, 0.6]]) caltropAt(g, P, x, y, s, a, P.PALETTE.px.ui, 712 + x);
    },
    /** Gale: three curls of wind blowing to the right, one leaf caught in them. */
    gale: function (g, P) {
      for (const [y, x1, r, i] of [[-22, 14, 10, 0], [2, 28, 12, 1], [26, 6, 9, 2]]) {
        const pts = [[-44, y], [x1 - 10, y + (i - 1) * 2], [x1, y]];
        for (let j = 1; j <= 8; j++) { const a = Math.PI / 2 - (j / 8) * Math.PI * 1.5; pts.push([x1 + Math.cos(a) * r, y - r + Math.sin(a) * r]); }
        P.penLine(g, pts, P.PALETTE.px.ui * 3, 720 + i, P.IK.blue, 0);
        P.penLine(g, pts, P.PALETTE.px.ui * 1.2, 723 + i, P.IK.key, 0);
      }
      P.shp(g, P.S2([[30, 28], [42, 20], [46, 30], [36, 38]]), 'green', { flat: true, line: P.PALETTE.px.ui, sd: 726 });
    },
    /** The Archer's own skill (Spread Shot): three arrows fanning out from one nock. */
    'slot.multi': function (g, P) {
      for (const [a, i] of [[-0.42, 0], [0, 1], [0.42, 2]]) {
        const c = Math.cos(a - Math.PI / 4), s = Math.sin(a - Math.PI / 4);
        penArrow(g, P, -30 + c * 74, 30 + s * 74, a - Math.PI / 4, 62, P.PALETTE.px.ui, 730 + i);
      }
      P.shp(g, P.oval(-32, 32, 7, 7, 12), 'cream', { flat: true, line: P.PALETTE.px.ui, sd: 734 });
    },
  };

  /** An arrow in the pen with its tip at (x, y), pointing along a, len long: a brown shaft in ink, an iron head, cream feathers. */
  function penArrow(g, P, x, y, a, len, w, sd) {
    const c = Math.cos(a), s = Math.sin(a), h = Math.max(5, len * 0.2), f = len * 0.22, at = (d, o) => [x - c * d - s * o, y - s * d + c * o];
    P.penLine(g, [at(h * 0.6, 0), at(len, 0)], w * 2.2, sd, P.IK.key, 0);
    P.penLine(g, [at(h * 0.6, 0), at(len, 0)], w * 0.9, sd + 1, P.IK.brown, 0);
    P.shp(g, [at(0, 0), at(h, -h * 0.5), at(h * 0.75, 0), at(h, h * 0.5)], 'gray', { flat: true, line: w * 0.7, sd: sd + 2 });
    P.shp(g, [at(len - f, 0), at(len + f * 0.1, -f * 0.45), at(len - f * 0.1, 0), at(len + f * 0.1, f * 0.45)], 'cream', { flat: true, line: w * 0.7, sd: sd + 3 });
  }
  /** A caltrop seen from above at (x, y), s across, turned a: four iron points round a hub, the up one marked by an ink dot. */
  function caltropAt(g, P, x, y, s, a, w, sd) {
    const p = [];
    for (let i = 0; i < 8; i++) { const q = a + (i / 8) * TAU, r = i % 2 ? s * 0.22 : s * 0.5; p.push([x + Math.cos(q) * r, y + Math.sin(q) * r * 0.8]); }
    P.shp(g, p, 'gray', { flat: true, line: w * 0.8, sd: sd });
    P.inkDot(g, x, y - s * 0.04, Math.max(0.8, s * 0.09), P.IK.key);
  }
  /** A ring on the ground (rx by ry, round (x, y)) of n short dashes, each its own stroke: the pen fills a shape, so a canvas line dash would do nothing. */
  function dashRing(g, P, x, y, rx, ry, w, sd, n, turn) {
    n = n || 14;
    for (let i = 0; i < n; i++) {
      const a0 = (turn || 0) + (i / n) * TAU, pts = [];
      for (let j = 0; j <= 3; j++) { const q = a0 + ((TAU / n) * 0.55 * j) / 3; pts.push([x + Math.cos(q) * rx, y + Math.sin(q) * ry]); }
      P.penLine(g, pts, w, sd + i, P.IK.key, 0);
    }
  }

  const PEN_FX = {
    /** Sword Wave: a crescent of dry brush as wide as it cuts (half: half its width), fading ones behind it once it is off. */
    wave: function (ctx, x, y, angle, trail, half) {
      const R = half || 15, gap = R * 0.5, ghosts = trail > R * 1.2 ? 2 : trail > R * 0.6 ? 1 : 0;
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
        for (let i = ghosts; i >= 0; i--) {
          ctx.save(); ctx.translate(-i * gap, 0); ctx.globalAlpha = i ? 0.35 / i : 1;
          P.dryBrush(ctx, -R * 0.7, 0, R * 1.05, -1.1, 1.1, Math.max(4, R * 0.5), 1, 0.88, 530 + i);
          ctx.restore();
        }
        ctx.restore();
      });
    },
    /**
     * Ground Slam: a crack running from (x, y) along angle for len, on a band of shaken ground w
     * wide (where it stops them); stones jump out as it opens, then it fades. k 0..1 over its
     * life; seed keeps its jags the same all its life.
     */
    slam: function (ctx, x, y, angle, len, w, k, seed) {
      const rnd = (i) => PEN().hash(i, (seed || 0) * 1000 | 0);
      const open = Math.min(1, k / 0.18), L = len * open, fade = 1 - Math.max(0, (k - 0.55) / 0.45);
      const n = Math.max(3, Math.round(len / 22)), pts = [[0, 0]];
      for (let i = 1; i <= n; i++) pts.push([(len * i) / n, i === n ? 0 : (rnd(i) - 0.5) * w * 0.35]);
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.globalAlpha = fade;
        ctx.fillStyle = P.inkA('ochre', 0.22); ctx.fillRect(0, -w / 2, L, w);
        const shown = [];
        for (let i = 0; i <= n; i++) {
          if (pts[i][0] <= L) { shown.push(pts[i]); continue; }
          const q = pts[i - 1], p = pts[i]; shown.push([L, q[1] + ((p[1] - q[1]) * (L - q[0])) / (p[0] - q[0])]); break;
        }
        if (shown.length > 1) P.penLine(ctx, shown, P.PALETTE.px.ui * 2.4, 540, P.IK.key, 0.3);
        for (const b of [2, n - 2]) {
          if (b < 1 || b >= n || pts[b][0] > L) continue;
          const bx = pts[b][0], by = pts[b][1], s = rnd(b + 40) > 0.5 ? 1 : -1;
          P.penLine(ctx, [[bx, by], [bx + 10, by + s * w * 0.3], [bx + 16, by + s * w * 0.42]], P.PALETTE.px.ui, 541 + b, P.IK.key, 0);
        }
        ctx.restore();
        const ca = Math.cos(angle), sa = Math.sin(angle);
        ctx.save(); ctx.globalAlpha = fade;
        for (let i = 1; i < n; i += 2) {
          const tt = (k - 0.18 * (pts[i][0] / len)) / 0.35;
          if (tt <= 0 || tt >= 1) continue;
          const s = 3 + rnd(i + 80) * 2.5, up = Math.sin(tt * Math.PI) * 16;
          const sx = x + ca * pts[i][0] - sa * pts[i][1], sy = y + sa * pts[i][0] + ca * pts[i][1] - up;
          P.shp(ctx, P.lump(sx, sy, s, s * 0.8, 550 + i, 0.25, 9), 'gray', { flat: true, line: P.PALETTE.px.detail * 1.3, sd: 551 + i });
        }
        ctx.restore();
      });
    },
    /**
     * Whirlwind (旋風斬): his sword going round him once and a half (with his spin, Inkman's WHIRL),
     * as the skill's sticker: a sweep of dry brush at the tip, trailing a blue spiral that turns in
     * on itself, over a pale blue wash as wide as it cuts (r). Not a crescent: a whole turn and
     * more, and it lasts twice as long as a cut. dir 1 goes round clockwise on the screen (he faces
     * right), -1 the other way; k 0..1 over its life.
     */
    whirl: function (ctx, x, y, r, k, dir) {
      const d = dir < 0 ? -1 : 1, fade = 1 - Math.max(0, (k - 0.7) / 0.3);
      if (fade <= 0) return;
      // the tip: out to his front at the second of nine frames, then a quarter turn a frame
      const turn = Math.max(-0.5, 9 * Math.min(k, 0.95) - 1) * (Math.PI / 2);
      const head = d > 0 ? turn : Math.PI - turn, span = Math.min(1.7 * Math.PI, 0.6 + turn * 0.55);
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.globalAlpha = fade;
        ctx.fillStyle = P.inkA('blue', 0.16); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        const sp = [];
        for (let i = 0; i <= 36; i++) { const u = i / 36, a = head - d * u * span, rr = r * (0.9 - 0.5 * u); sp.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
        P.penLine(ctx, sp, P.PALETTE.px.ui * 3, 600, P.IK.blue, 0);
        P.penLine(ctx, sp, P.PALETTE.px.ui * 1.2, 601, P.IK.key, 0);
        P.dryBrush(ctx, x, y, r * 0.86, head - d * Math.min(span, Math.PI * 0.9), head, Math.max(6, r * 0.2), 1, 0.85, 602);
        // three short curls of wind thrown off outside the ring, going round with it
        for (let i = 0; i < 3; i++) {
          const a = head - d * (0.5 + (i * TAU) / 3), c = [];
          for (let j = 0; j <= 6; j++) { const b = a - d * j * 0.09, rr = r * (1.06 + 0.02 * j); c.push([x + Math.cos(b) * rr, y + Math.sin(b) * rr]); }
          P.penLine(ctx, c, P.PALETTE.px.ui, 603 + i, P.IK.key, 0);
        }
        ctx.restore();
      });
    },
    /**
     * War Drum (戰鼓): a wooden drum on three short legs, its cream head studded with ochre, and his
     * blue pennant on a pole behind it, standing at (x, y) (where its legs meet the ground). k 0..1
     * over the time it sounds: it drops in at the start and fades out at the end; beat 0..1 since
     * the last beat: the head gives and rings go out (lines in game px, as wide at every zoom).
     */
    cry: function (ctx, x, y, k, beat, t) {
      const fade = Math.min(1, (1 - k) * 6), drop = Math.max(0, 1 - k * 14) * 18, give = Math.max(0, 1 - beat * 5);
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.globalAlpha = fade;
        // the rings of the beat on the ground, out to where a beat hurts (WEAPONS.cry.hurt)
        if (beat < 1) {
          for (let i = 0; i < 2; i++) {
            const R = 18 + (80 - 18) * Math.min(1, beat * 1.6 - i * 0.25);
            if (R <= 18) continue;
            ctx.save(); ctx.globalAlpha = fade * (1 - beat) * (i ? 0.5 : 0.9);
            P.penLine(ctx, P.oval(x, y, R, R * 0.42, 40).concat([[x + R, y]]), P.PALETTE.px.ui * (i ? 1 : 1.6), 610 + i, P.IK.key, 0);
            ctx.restore();
          }
        }
        P.footShadow(ctx, x, y, 17, 5);
        ctx.translate(x, y - drop);
        // the pole and his pennant (blue, his coat's), flying
        const w = Math.sin((t || 0) * 5) * 2;
        P.penLine(ctx, [[-13, -6], [-15, -58]], P.PALETTE.px.ui * 1.5, 612, P.IK.brown, 0);
        P.shp(ctx, P.S2([[-15, -57], [3, -53 + w], [-3, -47 + w * 0.6], [7, -40 + w], [-14, -42]]), 'blue', { flat: true, line: P.PALETTE.px.ui, sd: 613 });
        // three legs, the body, its two bands and the head on top
        for (const lx of [-10, 0, 10]) P.penLine(ctx, [[lx * 0.8, -10], [lx * 1.1, 0]], P.PALETTE.px.ui * 1.4, 614 + lx, P.IK.brown, 0);
        const top = -32 + give * 2, h = 6 - give * 1.4;
        P.shp(ctx, P.S2([[-15, top], [15, top], [17, top + 10], [14, -9], [-14, -9], [-17, top + 10]]), 'brown', { sd: 620 });
        for (const by of [top + 5, -14]) P.penLine(ctx, [[-16.4, by], [0, by + 1.2], [16.4, by]], P.PALETTE.px.ui * 1.2, 621 + by, P.IK.ochre, 0);
        P.shp(ctx, P.oval(0, top, 15, h, 22), 'cream', { flat: true, line: P.PALETTE.px.ui, sd: 623 });
        for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU; P.inkDot(ctx, Math.cos(q) * 12.5, top + Math.sin(q) * h * 0.8, 1.3, P.IK.ochre); }
        ctx.restore();
      });
    },
    /** The drum's call going out as far as it reaches (r): a dashed ring of ink widening from it and fading (k 0..1). */
    call: function (ctx, x, y, r, k) {
      const R = r * (0.25 + 0.75 * (1 - (1 - k) * (1 - k)));
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.globalAlpha = 1 - k * k;
        // each dash its own stroke: the pen fills a shape, so a canvas line dash would do nothing
        const n = Math.max(16, Math.min(64, Math.round((TAU * R) / 22)));
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * TAU, pts = [];
          for (let j = 0; j <= 3; j++) { const q = a0 + ((TAU / n) * 0.55 * j) / 3; pts.push([x + Math.cos(q) * R, y + Math.sin(q) * R]); }
          P.penLine(ctx, pts, P.PALETTE.px.ui * 1.6, 640 + i, P.IK.key, 0);
        }
        ctx.restore();
      });
    },
    /** A monster the drum called: an ink note bobbing over its head (a: how much shows; t bobs it). */
    called: function (ctx, x, y, a, t) {
      const b = Math.sin((t || 0) * 6 + x * 0.05) * 2;
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y + b);
        P.penLine(ctx, [[2.6, 2], [2.6, -9], [6.6, -6.4]], P.PALETTE.px.ui * 1.2, 630, P.IK.key, 0);
        P.shp(ctx, P.oval(0, 2.6, 3.2, 2.4, 12), 'key', { flat: true, line: 0 });
        ctx.restore();
      });
    },
    /** A monster a crack stopped: three ochre sparks going round over its head (a: how much shows; t turns them). */
    daze: function (ctx, x, y, a, t) {
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.globalAlpha = a;
        for (let i = 0; i < 3; i++) { const q = (t || 0) * 6 + (i / 3) * TAU, s = 4.6 + Math.sin(q) * 0.9; P.spark4(ctx, x + Math.cos(q) * 13, y + Math.sin(q) * 4, s, 'ochre', 580 + i); }
        ctx.restore();
      });
    },
    /** A shot cut in the air by a crescent: a quick cross of ink and a cream spark, growing and gone (k 0..1). */
    cut: function (ctx, x, y, k) {
      const s = 7 + 7 * Math.min(1, k * 2.5);
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.globalAlpha = 1 - k * k;
        P.penLine(ctx, [[x - s, y - s], [x + s, y + s]], P.PALETTE.px.ui * 1.4, 590, P.IK.key, 0); P.penLine(ctx, [[x + s, y - s], [x - s, y + s]], P.PALETTE.px.ui * 1.4, 591, P.IK.key, 0);
        P.spark4(ctx, x, y, s * 0.7, 'cream', 592);
        ctx.restore();
      });
    },

    // the Archer's own (第 5 塊), in the same pen: nothing of hers is persimmon either; what she
    // strews hurts the monsters, not you, so it is iron grey and ink
    /**
     * Arrow Rain on the ground, under the monsters: where it falls (r) washed pale blue inside a
     * dashed ring, and arrows already stuck in it, more as it goes on. k 0..1 over its life; seed
     * keeps the arrows in their places.
     */
    rainGround: function (ctx, x, y, r, k, seed) {
      const rnd = (i) => PEN().hash(i, (seed || 0) * 1000 | 0), fade = Math.min(1, k * 10, (1 - k) * 6);
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.globalAlpha = fade;
        ctx.fillStyle = P.inkA('blue', 0.16); ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, TAU); ctx.fill();
        dashRing(ctx, P, x, y, r, r * 0.8, P.PALETTE.px.ui * 1.2, 650, Math.max(12, Math.min(28, Math.round(r / 6))), k * 0.6);
        const n = Math.min(7, Math.floor(1 + k * 9));
        for (let i = 0; i < n; i++) {
          const q = rnd(i) * TAU, d = Math.sqrt(rnd(i + 20)) * r * 0.8, sx = x + Math.cos(q) * d, sy = y + Math.sin(q) * d * 0.8;
          penArrow(ctx, P, sx, sy, Math.PI * 0.4, 15, P.PALETTE.px.detail * 1.3, 660 + i * 4);
        }
        ctx.restore();
      });
    },
    /** Arrow Rain in the air, over the monsters: arrows dropping into the ring (r), each on its own beat (t: the run's clock; 0 holds them). */
    rain: function (ctx, x, y, r, k, t, seed) {
      const rnd = (i) => PEN().hash(i, (seed || 0) * 1000 | 0), fade = Math.min(1, (1 - k) * 6);
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.globalAlpha = fade;
        for (let i = 0; i < 5; i++) {
          const ph = ((t || 0) * 2.2 + rnd(i + 40)) % 1, q = rnd(i + 60) * TAU, d = Math.sqrt(rnd(i + 80)) * r * 0.75;
          const h = (1 - ph) * 120, tx = x + Math.cos(q) * d, ty = y + Math.sin(q) * d * 0.8;
          ctx.globalAlpha = fade * Math.min(1, ph * 5);
          penArrow(ctx, P, tx - h * 0.35, ty - h, Math.PI * 0.4, 24, P.PALETTE.px.detail * 1.4, 680 + i * 4);
        }
        ctx.restore();
      });
    },
    /**
     * Caltrops (蒺藜): iron points strewn on a patch of sand as wide as it trips (r), scattered out
     * from the middle at the start, fading at the end. k 0..1 over its life; seed keeps them put.
     */
    caltrop: function (ctx, x, y, r, k, seed) {
      const rnd = (i) => PEN().hash(i, (seed || 0) * 1000 | 0), out = Math.min(1, k / 0.06), fade = Math.min(1, (1 - k) * 5);
      const n = Math.max(3, Math.min(7, Math.round(r / 11)));
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.globalAlpha = fade;
        ctx.fillStyle = P.inkA('ochre', 0.2); ctx.beginPath(); ctx.ellipse(x, y, r * out, r * 0.8 * out, 0, 0, TAU); ctx.fill();
        for (let i = 0; i < n; i++) {
          const q = (i / n) * TAU + rnd(i) * 0.8, d = (0.25 + 0.65 * rnd(i + 10)) * r * out;
          caltropAt(ctx, P, x + Math.cos(q) * d, y + Math.sin(q) * d * 0.8, 9 + rnd(i + 30) * 3, rnd(i + 50) * TAU, P.PALETTE.px.detail * 1.5, 700 + i);
        }
        ctx.restore();
      });
    },
    /** Gale (疾風): curls of wind blowing out from you to where it pushes (r), widening and gone (k 0..1). */
    gale: function (ctx, x, y, r, k) {
      const R = r * (0.35 + 0.65 * Math.min(1, k * 1.6)), n = 6, rot = k * 1.4;
      inPen(ctx, 0, 'ui', (P) => {
        ctx.save(); ctx.globalAlpha = 1 - k * k;
        for (let i = 0; i < n; i++) {
          const a0 = rot + (i / n) * TAU, hook = Math.min(9, R * 0.1 + 2), pts = [];
          for (let j = 0; j <= 6; j++) { const q = a0 + j * 0.1; pts.push([x + Math.cos(q) * R, y + Math.sin(q) * R]); }
          const a1 = a0 + 0.6, cx = x + Math.cos(a1) * (R - hook), cy = y + Math.sin(a1) * (R - hook);
          for (let j = 1; j <= 6; j++) { const q = a1 + (j / 6) * Math.PI * 1.3; pts.push([cx + Math.cos(q) * hook, cy + Math.sin(q) * hook]); }
          P.penLine(ctx, pts, P.PALETTE.px.ui * 2.6, 740 + i, P.IK.blue, 0);
          P.penLine(ctx, pts, P.PALETTE.px.ui, 750 + i, P.IK.key, 0);
        }
        ctx.restore();
      });
    },
  };
  // </palette-checked>

  // ---------------------------------------------------------------- stickers (drawn in a box of -50..50)

  const ICON = {
    /** Flame: a fire with three tongues, its heart lighter. */
    flame: function (g, lw) {
      g.translate(0, 44);
      g.beginPath(); flamePath(g, 90);
      const gl = g.createLinearGradient(0, 0, 0, -90);
      gl.addColorStop(0, FIRE[1]); gl.addColorStop(1, FIRE[0]);
      g.fillStyle = gl; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke();
      g.beginPath(); g.translate(2, -6); flamePath(g, 50); g.fillStyle = FIRE[2]; g.fill();
    },
    /** Magic Bolt: an orb with a four-point spark in it, three motes behind. */
    bolt: function (g, lw) {
      for (const [x, y, r] of [[-34, 30, 5], [-24, 20, 7], [-12, 9, 9]]) {
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = ARCANE[2]; g.fill(); g.lineWidth = lw * 0.7; g.strokeStyle = INK; g.stroke();
      }
      const gl = g.createRadialGradient(10, -10, 4, 10, -10, 30);
      gl.addColorStop(0, ARCANE[2]); gl.addColorStop(1, ARCANE[0]);
      g.beginPath(); g.arc(10, -10, 27, 0, TAU); g.fillStyle = gl; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke();
      g.beginPath(); spark(g, 10, -10, 20, 5, 4, 0); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = lw * 0.6; g.stroke();
    },
    /** Ward: a hexagon of light with a smaller one turned inside it, a dot at each corner. */
    ward: function (g, lw) {
      g.beginPath(); hexagon(g, 0, 0, 42, Math.PI / 6); g.fillStyle = rgba(ARCANE[0], 0.55); g.fill(); g.lineWidth = lw * 1.3; g.strokeStyle = INK; g.stroke();
      g.beginPath(); hexagon(g, 0, 0, 24, 0); g.fillStyle = ARCANE[2]; g.fill(); g.lineWidth = lw; g.stroke();
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i / 6) * TAU;
        g.beginPath(); g.arc(Math.cos(a) * 42, Math.sin(a) * 42, 5.5, 0, TAU); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = lw * 0.7; g.stroke();
      }
    },
    /** Holy Hammer: a hammer up and to the right, a cross on its head. */
    hammer: function (g, lw) {
      g.rotate(-Math.PI / 4);
      g.beginPath(); g.rect(-42, -5, 60, 10); g.fillStyle = WOOD[0]; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke();
      g.beginPath(); g.roundRect ? g.roundRect(16, -24, 26, 48, 5) : g.rect(16, -24, 26, 48);
      const gl = g.createLinearGradient(16, 0, 42, 0);
      gl.addColorStop(0, GOLD[0]); gl.addColorStop(1, GOLD[2]);
      g.fillStyle = gl; g.fill(); g.stroke();
      inked(g, lw * 0.9, '#ffffff', (q) => { q.moveTo(29, -12); q.lineTo(29, 12); q.moveTo(21, -2); q.lineTo(37, -2); });
    },
    /** Light Bolt: a bright orb with eight rays. */
    ray: function (g, lw) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU, r0 = 25, r1 = i % 2 ? 36 : 45;
        inked(g, lw, GOLD[2], (q) => { q.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); q.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); });
      }
      const gl = g.createRadialGradient(-5, -5, 2, 0, 0, 22);
      gl.addColorStop(0, '#ffffff'); gl.addColorStop(1, GOLD[0]);
      g.beginPath(); g.arc(0, 0, 20, 0, TAU); g.fillStyle = gl; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke();
    },
    /** Judgment: a sword of light coming straight down onto a burst. */
    judge: function (g, lw) {
      inked(g, lw * 0.9, GOLD[2], (q) => { q.moveTo(-30, 40); q.lineTo(-18, 32); q.moveTo(30, 40); q.lineTo(18, 32); q.moveTo(-36, 24); q.lineTo(-22, 22); q.moveTo(36, 24); q.lineTo(22, 22); });
      g.translate(0, 44);
      lightSword(g, 92, lw, 0.9);
    },
  };
  Object.assign(ICON, PEN_ICON);
  const CODES = Object.freeze(Object.keys(PEN_ICON).concat(Object.keys(ICON).filter((k) => !PEN_ICON[k])));

  const urls = new Map();
  /** A code's sticker as an image address: px CSS pixels square, res device pixels per CSS pixel. */
  function iconURL(code, px, res) {
    const paint = ICON[code];
    if (!paint || !root.document) return '';
    const r = res || Math.min(2, root.devicePixelRatio || 1);
    const key = code + '|' + px + '|' + r;
    if (urls.has(key)) return urls.get(key);
    const P = Math.max(8, Math.round(px * r)), e = Math.max(1, (px < 18 ? 1 : 1.25) * r), k = (P - e * 2 - 2) / 100;
    const tmp = canvas(P, P), tg = tmp.getContext('2d');
    tg.setTransform(k, 0, 0, k, P / 2, P / 2);
    if (PEN_ICON[code]) inPen(tg, r, 'ui', (P) => paint(tg, P)); // the swordsman's: lines in CSS px
    else paint(tg, Math.max(3.2, (1.3 * r) / k));
    const edge = canvas(P, P), eg = edge.getContext('2d');
    eg.drawImage(tmp, 0, 0);
    eg.globalCompositeOperation = 'source-in';
    eg.fillStyle = PEN_ICON[code] ? PEN().IK.paper : PAPER; // the pen's stickers edged in its paper
    eg.fillRect(0, 0, P, P);
    const c = canvas(P, P), g = c.getContext('2d');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.drawImage(edge, Math.cos(a) * e, Math.sin(a) * e); }
    g.drawImage(tmp, 0, 0);
    const url = c.toDataURL('image/png');
    urls.set(key, url);
    return url;
  }

  // ---------------------------------------------------------------- in a run (world units)

  const fx = {
    // ---- shots: (ctx, x, y, angle, trail), at the shot's head
    /** Magic Bolt: a violet orb with a turning spark, motes behind it. */
    bolt: function (ctx, x, y, angle, trail) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      const motes = Math.min(3, Math.floor((trail || 0) / 8));
      for (let i = 1; i <= motes; i++) {
        ctx.beginPath(); ctx.arc(-i * 8, (i % 2 ? 2 : -2), 3.4 - i * 0.7, 0, TAU); ctx.fillStyle = rgba(ARCANE[2], 0.8 - i * 0.2); ctx.fill();
      }
      const gl = ctx.createRadialGradient(0, 0, 2, 0, 0, 14);
      gl.addColorStop(0, rgba(ARCANE[0], 0.7)); gl.addColorStop(1, rgba(ARCANE[0], 0));
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, TAU); ctx.fillStyle = ARCANE[0]; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); spark(ctx, 0, 0, 5.5, 1.5, 4, (x + y) * 0.05); ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.restore();
    },
    /** Light Bolt: a white-gold orb with short rays, a streak of light behind it. */
    ray: function (ctx, x, y, angle, trail) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      const len = Math.min(40, trail || 0);
      if (len > 2) {
        const gl = ctx.createLinearGradient(-len, 0, 0, 0);
        gl.addColorStop(0, rgba(GOLD[2], 0)); gl.addColorStop(1, rgba(GOLD[2], 0.75));
        ctx.strokeStyle = gl; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(0, 0); ctx.stroke();
      }
      ctx.strokeStyle = rgba(GOLD[2], 0.95); ctx.lineWidth = 1.6; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ctx.moveTo(Math.cos(a) * 7.5, Math.sin(a) * 7.5); ctx.lineTo(Math.cos(a) * 11.5, Math.sin(a) * 11.5); }
      ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 5.8, 0, TAU); ctx.fillStyle = '#fffbe8'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = INK; ctx.stroke();
      ctx.restore();
    },

    // ---- cuts: (ctx, x, y, angle, radius, k, arc), k 0..1 over its life, around (x, y)
    /** Flame: a fan of flames across the front, growing and then dying down. */
    flame: function (ctx, x, y, angle, radius, k, arc) {
      const span = arc || Math.PI, grow = Math.min(1, k * 2.4), fade = 1 - Math.max(0, (k - 0.5) / 0.5);
      ctx.save(); ctx.globalAlpha = fade;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, radius * grow, angle - span / 2, angle + span / 2); ctx.closePath();
      ctx.fillStyle = rgba(FIRE[0], 0.22); ctx.fill();
      const n = 7;
      for (let i = 0; i < n; i++) {
        const a = angle - span / 2 + ((i + 0.5) / n) * span, d = radius * (0.45 + 0.45 * grow) * (i % 2 ? 0.82 : 1);
        ctx.save(); ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d); ctx.rotate(a + Math.PI / 2);
        ctx.beginPath(); flamePath(ctx, 18 + 8 * grow); ctx.fillStyle = i % 2 ? FIRE[0] : FIRE[1]; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); flamePath(ctx, 9 + 4 * grow); ctx.fillStyle = FIRE[2]; ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    },
    /** Holy Hammer: one heavy swing across the front, the hammer's head at its end. */
    hammer: function (ctx, x, y, angle, radius, k, arc) {
      const span = arc || Math.PI, sweep = Math.min(1, k * 2), fade = 1 - Math.max(0, (k - 0.5) / 0.5);
      const a0 = angle - span / 2, end = a0 + span * sweep;
      ctx.save(); ctx.globalAlpha = fade;
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(GOLD[2], 0.55); ctx.lineWidth = radius * 0.22;
      ctx.beginPath(); ctx.arc(x, y, radius * 0.8, Math.max(a0, end - span * 0.7), end); ctx.stroke();
      ctx.save(); ctx.translate(x + Math.cos(end) * radius * 0.8, y + Math.sin(end) * radius * 0.8); ctx.rotate(end);
      ctx.beginPath(); ctx.rect(-radius * 0.8, -2.5, radius * 0.8, 5); ctx.fillStyle = WOOD[0]; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.rect(-7, -12, 14, 24); ctx.fillStyle = GOLD[0]; ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, 6); ctx.moveTo(-4, -1); ctx.lineTo(4, -1); ctx.stroke();
      ctx.restore();
      ctx.restore();
    },

    // ---- strikes: (ctx, x, y, k, size), falling (or building) until k is 1 at (x, y)
    /** Judgment: a sword of light dropping point first onto the spot. */
    judge: function (ctx, x, y, k, size) {
      const s = (size || 13) / 13, h = (1 - k) * 170;
      ctx.save(); ctx.translate(x, y - h);
      const gl = ctx.createLinearGradient(0, -60 * s, 0, -150 * s);
      gl.addColorStop(0, rgba(GOLD[2], 0.75)); gl.addColorStop(1, rgba(GOLD[2], 0));
      ctx.strokeStyle = gl; ctx.lineWidth = 9 * s; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, -60 * s); ctx.lineTo(0, -150 * s); ctx.stroke();
      lightSword(ctx, 56 * s, 1.3, 0.8);
      ctx.restore();
    },

    // ---- rings: (ctx, x, y, r, k), r how far it has gone, k 0..1 over its life
    /** Ward: a hexagon of light turning as it goes out, a bright dot at each corner. */
    ward: function (ctx, x, y, r, k) {
      const a = 1 - k, rot = k * 0.8;
      ctx.save();
      ctx.beginPath(); hexagon(ctx, x, y, r, rot); ctx.fillStyle = rgba(ARCANE[0], 0.12 * a); ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.4 * a); ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = rgba(ARCANE[2], 0.95 * a); ctx.lineWidth = 2; ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const q = rot + (i / 6) * TAU;
        ctx.beginPath(); ctx.arc(x + Math.cos(q) * r, y + Math.sin(q) * r, 3.4, 0, TAU); ctx.fillStyle = rgba('#ffffff', a); ctx.fill();
      }
      ctx.restore();
    },
  };

  Object.assign(fx, PEN_FX);
  root.JobArt = { CODES: CODES, iconURL: iconURL, fx: fx };
})(typeof globalThis !== 'undefined' ? globalThis : this);
