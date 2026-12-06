/*
 * job-art.js: stand-in pictures for each job's own attacks (jobs.md 第 11b 塊), all drawn by code
 * until the new art style is picked; then the art session draws them again (or moves them into
 * world-art.js) and this file goes. A job's four attacks use the four ways to hit (game-core.js
 * HEROES.attacks); its first one keeps its picture in world-art.js, the twelve others are here,
 * three for each way, told apart by their shapes (never by colour alone):
 *
 *   flying shots (the longbow's way)   wave: Swordsman, a crescent of light; bolt: Mage, an orb
 *                                      with a four-point spark; ray: Priest, an orb with eight rays
 *   cuts in front (the broadsword's)   dagger: Archer, three quick stabs; flame: Mage, a fan of
 *                                      flames; hammer: Priest, a heavy swing ending in a hammer head
 *   strikes on a crowd (the stars')    slam: Swordsman, the ground cracks; rain: Archer, arrows
 *                                      dropping; judge: Priest, a sword of light coming down
 *   rings from you (the lantern's)     cry: Swordsman, a jagged shout; gale: Archer, curls of
 *                                      wind; ward: Mage, a turning hexagon
 *
 * JobArt.CODES: the twelve. JobArt.iconURL(code, px): a sticker for the page, px CSS pixels
 * square, with a paper edge (as WorldArt's). JobArt.fx[code](ctx, ...): the attack in a run, with
 * the arguments of the WorldArt.fx effect it stands in for: a shot (x, y, angle, trail), a cut
 * (x, y, angle, radius, k, arc), a strike (x, y, k, size: falling until k is 1), a ring (x, y, r, k).
 * Plain script, no DOM text; sets globalThis.JobArt.
 */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const INK = '#2a1a10';
  const PAPER = '#f7eedb';
  const STEEL = ['#c4cdd7', '#8592a0', '#eff4f8'];
  const WOOD = ['#a0703f', '#6c4625', '#cb9965'];
  const GOLD = ['#ffd77a', '#b9862a', '#fff4cc'];
  const FIRE = ['#ffb347', '#e0662c', '#fff0b8'];
  const ARCANE = ['#b9a2ff', '#6a4fc9', '#f1eaff'];
  const SKY = ['#cde8ff', '#5f93c7', '#f4fbff'];
  const EARTH = ['#b48c5c', '#7a5634', '#dcc29a'];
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

  /** A crescent facing +x: the circle of radius R at (0, 0) less the one of radius R2 at (-d, 0). */
  function crescent(q, R, d, R2) {
    const x = (R2 * R2 - R * R - d * d) / (2 * d), y = Math.sqrt(Math.max(0, R * R - x * x));
    const a1 = Math.atan2(y, x), a2 = Math.atan2(y, x + d);
    q.arc(0, 0, R, -a1, a1, false);
    q.arc(-d, 0, R2, a2, -a2, true);
    q.closePath();
  }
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
  /** A small arrow pointing +x, its tip at (0, 0), len long. */
  function arrowAt(q, len, lw) {
    q.lineCap = 'round';
    q.strokeStyle = INK; q.lineWidth = lw * 2;
    q.beginPath(); q.moveTo(-len, 0); q.lineTo(-len * 0.2, 0); q.stroke();
    q.strokeStyle = WOOD[2]; q.lineWidth = lw;
    q.beginPath(); q.moveTo(-len, 0); q.lineTo(-len * 0.2, 0); q.stroke();
    const h = len * 0.32;
    q.beginPath(); q.moveTo(0, 0); q.lineTo(-h, -h * 0.5); q.lineTo(-h * 0.8, 0); q.lineTo(-h, h * 0.5); q.closePath();
    q.fillStyle = STEEL[0]; q.fill(); q.lineWidth = lw * 0.7; q.strokeStyle = INK; q.stroke();
    q.beginPath(); q.moveTo(-len * 0.82, 0); q.lineTo(-len * 1.04, -h * 0.45); q.lineTo(-len * 0.95, 0); q.lineTo(-len * 1.04, h * 0.45); q.closePath();
    q.fillStyle = '#ffffff'; q.fill(); q.stroke();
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
  /** A jagged ring (a shout): radius r, teeth tall. */
  function jagged(q, x, y, r, teeth, n, rot) {
    for (let i = 0; i <= n * 2; i++) {
      const a = rot + (i / (n * 2)) * TAU, rr = r + (i % 2 ? teeth : -teeth) * 0.5;
      if (i) q.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else q.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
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
  /** One curl of wind along a circle: from angle a0 for span radians at radius r, a hook at its end. */
  function curl(q, x, y, r, a0, span, hook) {
    q.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r);
    q.arc(x, y, r, a0, a0 + span, false);
    const a1 = a0 + span, cx = x + Math.cos(a1) * (r - hook), cy = y + Math.sin(a1) * (r - hook);
    q.arc(cx, cy, hook, a1, a1 + Math.PI * 1.3, false);
  }
  /** Ink first, then a colour inside it: a stroke that reads on sand and on dark panels. */
  function inked(q, lw, col, path) {
    q.lineCap = 'round'; q.lineJoin = 'round';
    q.strokeStyle = INK; q.lineWidth = lw * 2.1; q.beginPath(); path(q); q.stroke();
    q.strokeStyle = col; q.lineWidth = lw; q.beginPath(); path(q); q.stroke();
  }

  // ---------------------------------------------------------------- stickers (drawn in a box of -50..50)

  const ICON = {
    /** Sword Wave: a crescent of light flying up and to the right, two speed lines behind it. */
    wave: function (g, lw) {
      g.rotate(-Math.PI / 4);
      inked(g, lw, SKY[2], (q) => { q.moveTo(-46, -14); q.lineTo(-24, -14); q.moveTo(-42, 12); q.lineTo(-22, 12); });
      g.translate(-6, 0);
      g.beginPath(); crescent(g, 40, 15, 44);
      const gl = g.createLinearGradient(-10, 0, 40, 0);
      gl.addColorStop(0, SKY[0]); gl.addColorStop(1, SKY[2]);
      g.fillStyle = gl; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke();
    },
    /** Ground Slam: the ground cracking from the middle, three stones thrown up. */
    slam: function (g, lw) {
      g.beginPath(); g.ellipse(0, 24, 46, 18, 0, 0, TAU); g.fillStyle = EARTH[0]; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke();
      g.beginPath();
      for (const [a, len] of [[-2.9, 38], [-0.3, 40], [0.5, 28], [2.6, 30], [1.6, 14]]) {
        g.moveTo(0, 24);
        for (let i = 1; i <= 3; i++) {
          const d = (len * i) / 3, j = i % 2 ? 4 : -4;
          g.lineTo(Math.cos(a) * d - Math.sin(a) * j, 24 + (Math.sin(a) * d + Math.cos(a) * j) * 0.4);
        }
      }
      g.lineWidth = lw * 0.9; g.stroke();
      for (const [x, y, s] of [[-26, -12, 9], [2, -32, 11], [27, -10, 8]]) {
        g.beginPath(); g.moveTo(x - s, y + s * 0.3); g.lineTo(x - s * 0.2, y - s); g.lineTo(x + s, y - s * 0.2); g.lineTo(x + s * 0.4, y + s); g.closePath();
        g.fillStyle = EARTH[2]; g.fill(); g.stroke();
      }
      inked(g, lw * 0.8, '#fffaf0', (q) => { q.moveTo(-12, 0); q.lineTo(-16, -8); q.moveTo(12, 0); q.lineTo(16, -8); q.moveTo(0, -6); q.lineTo(0, -14); });
    },
    /** War Cry: three jagged arcs going out to the right from a mouth on the left. */
    cry: function (g, lw) {
      for (let i = 0; i < 3; i++) {
        const r = 22 + i * 15;
        inked(g, lw * 1.1, i === 1 ? FIRE[0] : FIRE[2], (q) => {
          const n = 7;
          for (let j = 0; j <= n; j++) {
            const a = -0.95 + (j / n) * 1.9, rr = r + (j % 2 ? 4 : -4);
            if (j) q.lineTo(-34 + Math.cos(a) * rr, Math.sin(a) * rr); else q.moveTo(-34 + Math.cos(a) * rr, Math.sin(a) * rr);
          }
        });
      }
      g.beginPath(); g.ellipse(-36, 0, 9, 12, 0, 0, TAU); g.fillStyle = INK; g.fill();
      g.beginPath(); g.ellipse(-35, 2, 4.5, 6.5, 0, 0, TAU); g.fillStyle = '#b04a3a'; g.fill();
    },
    /** Dagger: a short pointed blade up and to the right, two stab lines beside it. */
    dagger: function (g, lw) {
      inked(g, lw * 0.8, STEEL[2], (q) => { q.moveTo(-6, -38); q.lineTo(14, -18); q.moveTo(20, 6); q.lineTo(40, 26); });
      g.rotate(-Math.PI / 4);
      g.beginPath(); g.moveTo(-4, -10); g.quadraticCurveTo(22, -10, 44, 0); g.quadraticCurveTo(22, 10, -4, 10); g.closePath();
      const gl = g.createLinearGradient(0, -10, 0, 10);
      gl.addColorStop(0, STEEL[2]); gl.addColorStop(1, STEEL[0]);
      g.fillStyle = gl; g.fill(); g.lineWidth = lw; g.strokeStyle = INK; g.stroke();
      g.beginPath(); g.rect(-11, -17, 7, 34); g.fillStyle = WOOD[2]; g.fill(); g.stroke();
      g.beginPath(); g.rect(-31, -6, 20, 12); g.fillStyle = WOOD[1]; g.fill(); g.stroke();
      g.beginPath(); g.arc(-35, 0, 6, 0, TAU); g.fillStyle = WOOD[2]; g.fill(); g.stroke();
    },
    /** Arrow Rain: three arrows dropping down and to the left. */
    rain: function (g, lw) {
      for (const [x, y] of [[-20, 10], [6, 24], [24, -6]]) {
        g.save(); g.translate(x, y); g.rotate(Math.PI * 0.62); arrowAt(g, 42, lw * 1.1); g.restore();
      }
      inked(g, lw * 0.7, '#fffaf0', (q) => { q.moveTo(-6, -44); q.lineTo(-2, -36); q.moveTo(20, -46); q.lineTo(24, -38); q.moveTo(36, -40); q.lineTo(40, -32); });
    },
    /** Gale: three curls of wind. */
    gale: function (g, lw) {
      const line = (y, x1, r) => (q) => { q.moveTo(-44, y); q.lineTo(x1, y); q.arc(x1, y - r, r, Math.PI / 2, -Math.PI, true); };
      inked(g, lw * 1.2, SKY[0], line(-20, 14, 10));
      inked(g, lw * 1.2, SKY[2], line(2, 26, 12));
      inked(g, lw * 1.2, SKY[0], line(26, 4, 9));
    },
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
  const CODES = Object.freeze(Object.keys(ICON));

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
    paint(tg, Math.max(3.2, (1.3 * r) / k));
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

  // ---------------------------------------------------------------- in a run (world units)

  const fx = {
    // ---- shots: (ctx, x, y, angle, trail), at the shot's head
    /** Sword Wave: a crescent of light, two fading ones behind it. */
    wave: function (ctx, x, y, angle, trail) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      const ghosts = trail > 12 ? 2 : 0;
      for (let i = ghosts; i >= 0; i--) {
        ctx.save(); ctx.translate(-i * 9, 0); ctx.globalAlpha = i ? 0.3 / i : 1;
        ctx.beginPath(); crescent(ctx, 15, 6, 16.5);
        ctx.fillStyle = i ? SKY[0] : SKY[2]; ctx.fill();
        if (!i) { ctx.lineWidth = 1.3; ctx.strokeStyle = INK; ctx.stroke(); }
        ctx.restore();
      }
      ctx.restore();
    },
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
    /** Dagger: three quick stabs across the front, one after another. */
    dagger: function (ctx, x, y, angle, radius, k, arc) {
      const span = arc || Math.PI;
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const t = clamp((k - i * 0.14) / 0.5, 0, 1);
        if (t <= 0) continue;
        const a = angle + (i - 1) * span * 0.28, r0 = radius * 0.3, r1 = radius * (0.5 + 0.5 * Math.min(1, t * 1.6)), w = 4.5;
        ctx.globalAlpha = 1 - Math.max(0, (t - 0.55) / 0.45);
        const ca = Math.cos(a), sa = Math.sin(a);
        ctx.beginPath();
        ctx.moveTo(x + ca * r0 - sa * w, y + sa * r0 + ca * w);
        ctx.lineTo(x + ca * r1, y + sa * r1);
        ctx.lineTo(x + ca * r0 + sa * w, y + sa * r0 - ca * w);
        ctx.closePath();
        ctx.fillStyle = STEEL[2]; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = INK; ctx.stroke();
        ctx.beginPath(); spark(ctx, x + ca * r1, y + sa * r1, 6, 1.6, 4, a); ctx.fillStyle = '#ffffff'; ctx.fill();
      }
      ctx.restore();
    },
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
    /** Ground Slam: cracks running out from the spot, stones jumping as it hits. */
    slam: function (ctx, x, y, k, size) {
      const s = (size || 13) / 13, L = 30 * s * Math.min(1, 0.25 + k);
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const path = () => {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + 0.4;
          ctx.moveTo(x, y);
          for (let j = 1; j <= 3; j++) {
            const d = (L * j) / 3, w = (j % 2 ? 3.5 : -3.5) * s;
            ctx.lineTo(x + Math.cos(a) * d - Math.sin(a) * w, y + (Math.sin(a) * d + Math.cos(a) * w) * 0.6);
          }
        }
      };
      path(); ctx.strokeStyle = INK; ctx.lineWidth = 3.4 * s; ctx.stroke();
      path(); ctx.strokeStyle = EARTH[2]; ctx.lineWidth = 1.4 * s; ctx.stroke();
      if (k > 0.7) {
        const up = (k - 0.7) / 0.3;
        for (const [a, d] of [[-2.4, 12], [-1.4, 16], [-0.5, 11]]) {
          const px = x + Math.cos(a) * d * s, py = y - 4 - up * 14 * s + Math.sin(a) * 4;
          ctx.beginPath(); ctx.moveTo(px - 3.5 * s, py); ctx.lineTo(px, py - 4 * s); ctx.lineTo(px + 3.5 * s, py - 1); ctx.lineTo(px + 1, py + 3 * s); ctx.closePath();
          ctx.fillStyle = EARTH[0]; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.stroke();
        }
      }
      ctx.restore();
    },
    /** Arrow Rain: five arrows dropping onto the spot from above. */
    rain: function (ctx, x, y, k, size) {
      const s = (size || 13) / 13;
      ctx.save();
      for (const [dx, dy, lag] of [[-14, -4, 0.12], [-4, 6, 0], [8, -8, 0.2], [16, 4, 0.06], [2, -2, 0.28]]) {
        const t = clamp((k - lag) / (1 - lag), 0, 1), h = (1 - t) * 150;
        if (t <= 0) continue;
        ctx.save(); ctx.translate(x + dx * s + h * 0.35, y + dy * s - h); ctx.rotate(Math.PI / 2 + 0.34);
        arrowAt(ctx, 22, 1.4);
        ctx.restore();
      }
      ctx.restore();
    },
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
    /** War Cry: a jagged ring going out, a fainter one inside it. */
    cry: function (ctx, x, y, r, k) {
      const a = 1 - k;
      ctx.save(); ctx.lineJoin = 'round';
      ctx.beginPath(); jagged(ctx, x, y, r, 9, 18, k * 0.5); ctx.strokeStyle = rgba(INK, 0.45 * a); ctx.lineWidth = 4.2; ctx.stroke();
      ctx.beginPath(); jagged(ctx, x, y, r, 9, 18, k * 0.5); ctx.strokeStyle = rgba(FIRE[2], 0.95 * a); ctx.lineWidth = 2.2; ctx.stroke();
      if (r > 30) { ctx.beginPath(); jagged(ctx, x, y, r * 0.8, 7, 14, -k * 0.5); ctx.strokeStyle = rgba(FIRE[0], 0.55 * a); ctx.lineWidth = 1.8; ctx.stroke(); }
      ctx.restore();
    },
    /** Gale: curls of wind going round as they go out. */
    gale: function (ctx, x, y, r, k) {
      const a = 1 - k, n = 6, rot = k * 2.2;
      ctx.save(); ctx.lineCap = 'round';
      const path = () => { ctx.beginPath(); for (let i = 0; i < n; i++) curl(ctx, x, y, r, rot + (i / n) * TAU, 0.62, Math.min(9, r * 0.12 + 2)); };
      path(); ctx.strokeStyle = rgba(INK, 0.4 * a); ctx.lineWidth = 4; ctx.stroke();
      path(); ctx.strokeStyle = rgba(SKY[2], 0.95 * a); ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    },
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

  root.JobArt = { CODES: CODES, iconURL: iconURL, fx: fx };
})(typeof globalThis !== 'undefined' ? globalThis : this);
