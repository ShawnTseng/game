/*
 * lobby.js: the plaza you land in before a run. Pure logic: no DOM, no display text.
 * Every position is in world units, the same units a run uses (a hero walks 200 a second).
 *
 * The plaza fills the screen. plaza(viewW, viewH) zooms so the layout below fits under the
 * corner buttons (bigger screens zoom in), makes the floor exactly as big as the screen (no
 * frame, nothing outside it), spreads the spots a little into spare room, and lets my avatar
 * walk right up to the screen's edges. A plaza shared by many players (mmo-layer.md 3.1) will
 * need one fixed size; this one has a single player, so it follows the screen.
 *
 * Browser: plain <script> after skills.js, before game.js; sets globalThis.Lobby.
 * Node: require or import it; it requires ./skills.js itself (only for the switch).
 */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module && module.exports;
  const api = factory(node ? require('./skills.js') : root.Skills);
  if (node) module.exports = api;
  if (root) root.Lobby = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Skills) {
  'use strict';

  const SPEED = 200; // a run's base walking speed

  // CONTENT: the box around (0, 0) that is always on screen, every spot with its label.
  // TOP_PX: screen pixels kept clear at the top for the corner buttons (seal chip, language).
  // EDGE: how close my avatar walks to the screen's edges, in world units; under the feet it
  // also keeps tagPx screen pixels for the name tag, which grows with the zoom up to 1.35
  // (at most tagMax world units, so tiny screens keep the bottom row reachable).
  // SPREAD: the most the layout stretches.
  const CONTENT = Object.freeze({ w: 660, h: 660 });
  const TOP_PX = 52;
  const EDGE = Object.freeze({ side: 26, top: 26, feet: 34, tagPx: 32, tagMax: 40 });
  const SPREAD = Object.freeze({ x: 1.45, y: 1.35 });
  const SPAWN = Object.freeze({ x: 0, y: 68 });

  // What stands in the plaza, at spread 1. Walking in (avatar centre within r) acts once;
  // walk out and back in to act again. Tapping within `tap` acts too.
  //   gate:  starts a run        hero:  switches to that hero
  //   booth: opens the vote      sign:  shows this week's event, nothing to do
  //   tree:  opens the skill tree (only while the skill tree's switch is on)
  const SPOTS = Object.freeze([
    { id: 'gate', kind: 'gate', x: 0, y: -198, r: 46, tap: 70 },
    { id: 'sign', kind: 'sign', x: -205, y: -62, r: 0, tap: 0 },
    { id: 'booth', kind: 'booth', x: 205, y: -62, r: 44, tap: 54 },
    { id: 'tree', kind: 'tree', x: -238, y: 80, r: 40, tap: 54, on: !!(Skills && Skills.ON) },
    { id: 'hero:blade', kind: 'hero', hero: 'blade', x: -175, y: 208, r: 34, tap: 44 },
    { id: 'hero:rocketeer', kind: 'hero', hero: 'rocketeer', x: 0, y: 243, r: 34, tap: 44 },
    { id: 'hero:crisp', kind: 'hero', hero: 'crisp', x: 175, y: 208, r: 34, tap: 44 },
  ].filter(function (s) { return s.on !== false; }).map(function (s) {
    delete s.on;
    return Object.freeze(s);
  }));

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  /**
   * The plaza for a screen of viewW x viewH CSS pixels (no size: the layout box at zoom 1).
   * scale: screen pixels per world unit. The floor is x0..x1, y0..y1 in world units and
   * covers the whole screen; the camera looks at (cx, cy). walk: where my avatar can go.
   */
  function plaza(viewW, viewH) {
    const W = Math.max(1, viewW || CONTENT.w), H = Math.max(TOP_PX + 1, viewH || CONTENT.h + TOP_PX);
    const scale = Math.min(W / CONTENT.w, (H - TOP_PX) / CONTENT.h);
    const w = W / scale, h = H / scale;
    const sx = clamp(1 + 0.5 * (w / CONTENT.w - 1), 1, SPREAD.x);
    const sy = clamp(1 + 0.5 * ((h - TOP_PX / scale) / CONTENT.h - 1), 1, SPREAD.y);
    const cy = -TOP_PX / (2 * scale); // the layout sits in the middle of the room under the band
    const y0 = cy - h / 2, y1 = cy + h / 2;
    const spots = Object.freeze(SPOTS.map(function (s) {
      return Object.freeze(Object.assign({}, s, { x: s.x * sx, y: s.y * sy }));
    }));
    return Object.freeze({
      scale: scale, w: w, h: h, cx: 0, cy: cy, x0: -w / 2, x1: w / 2, y0: y0, y1: y1,
      spread: Object.freeze({ x: sx, y: sy }),
      walk: Object.freeze({
        x0: -w / 2 + EDGE.side, y0: y0 + EDGE.top,
        x1: w / 2 - EDGE.side, y1: y1 - EDGE.feet - Math.min(EDGE.tagMax, EDGE.tagPx / scale),
      }),
      spawn: Object.freeze({ x: SPAWN.x * sx, y: SPAWN.y * sy }),
      spots: spots,
    });
  }

  function makeAvatar(heroId, x, y) {
    return { heroId: heroId, x: x, y: y, faceX: 0, faceY: -1, moving: false };
  }

  /** Which spots hold the point (x, y) by their walk-in radius. */
  function insideMap(pl, x, y) {
    const m = {};
    for (const s of pl.spots) {
      const dx = x - s.x, dy = y - s.y;
      m[s.id] = s.r > 0 && dx * dx + dy * dy < s.r * s.r;
    }
    return m;
  }

  /** A fresh plaza for this screen, with my avatar at the spawn point. */
  function createLobby(heroId, viewW, viewH) {
    const pl = plaza(viewW, viewH);
    const me = makeAvatar(heroId, pl.spawn.x, pl.spawn.y);
    return { plaza: pl, me: me, inside: insideMap(pl, me.x, me.y), walked: 0 };
  }

  /**
   * The screen changed size: lay the plaza out again. My avatar keeps its place relative to
   * the layout, stays inside the new walk area, and nothing fires for spots it now stands in.
   */
  function refit(lb, viewW, viewH) {
    const old = lb.plaza, pl = plaza(viewW, viewH), W = pl.walk;
    const a = lb.me;
    a.x = clamp((a.x / old.spread.x) * pl.spread.x, W.x0, W.x1);
    a.y = clamp((a.y / old.spread.y) * pl.spread.y, W.y0, W.y1);
    lb.plaza = pl;
    lb.inside = insideMap(pl, a.x, a.y);
    return lb;
  }

  /**
   * Move my avatar for dt seconds. input: { x, y }, any length (the direction is used).
   * Returns the spots entered during this step, in SPOTS order.
   */
  function step(lb, input, dt) {
    const a = lb.me, W = lb.plaza.walk;
    let dx = (input && input.x) || 0, dy = (input && input.y) || 0;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 1e-6) {
      dx /= len; dy /= len;
      a.faceX = dx; a.faceY = dy; a.moving = true;
    } else {
      dx = 0; dy = 0;
      a.moving = false;
    }
    const d = SPEED * Math.max(0, Math.min(0.1, dt || 0));
    const nx = clamp(a.x + dx * d, W.x0, W.x1), ny = clamp(a.y + dy * d, W.y0, W.y1);
    lb.walked += Math.sqrt((nx - a.x) * (nx - a.x) + (ny - a.y) * (ny - a.y));
    a.x = nx;
    a.y = ny;
    const now = insideMap(lb.plaza, a.x, a.y), entered = [];
    for (const s of lb.plaza.spots) if (now[s.id] && !lb.inside[s.id]) entered.push(s);
    lb.inside = now;
    return entered;
  }

  /** The spot a tap at world point (x, y) means, or null. The nearest one wins. */
  function spotAt(lb, x, y) {
    let best = null, bd = Infinity;
    for (const s of lb.plaza.spots) {
      if (!s.tap) continue;
      const dx = x - s.x, dy = y - s.y, d2 = dx * dx + dy * dy;
      if (d2 <= s.tap * s.tap && d2 < bd) { bd = d2; best = s; }
    }
    return best;
  }

  function spot(lb, id) {
    return lb.plaza.spots.find(function (s) { return s.id === id; }) || null;
  }

  return {
    SPEED: SPEED,
    CONTENT: CONTENT,
    TOP_PX: TOP_PX,
    EDGE: EDGE,
    SPREAD: SPREAD,
    SPOTS: SPOTS,
    plaza: plaza,
    createLobby: createLobby,
    refit: refit,
    makeAvatar: makeAvatar,
    step: step,
    spotAt: spotAt,
    spot: spot,
  };
});
