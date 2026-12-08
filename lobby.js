/*
 * lobby.js: the town you start from before a run: one open ground, one glowing gate (plan.md 2.3)
 * and in the middle the library with the book (抄書館, plan.md 2.4). Pure logic: no DOM, no display text.
 * Every position is in world units, the same units a run uses (a hero walks 200 a second).
 *
 * The plaza fills the screen. plaza(viewW, viewH) zooms so the layout below fits under the
 * corner buttons (bigger screens zoom in), makes the floor exactly as big as the screen (no
 * frame, nothing outside it), spreads the spots a little into spare room, and lets my avatar
 * walk right up to the screen's edges and up to the town wall along the top. A plaza shared by
 * many players would need one fixed size; this one has a single player, so it follows the screen.
 *
 * Browser: plain <script> before game.js; sets globalThis.Lobby.
 * Node: require or import it.
 */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module && module.exports;
  const api = factory();
  if (node) module.exports = api;
  if (root) root.Lobby = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SPEED = 200; // a run's base walking speed

  // CONTENT: the box around (0, 0) that is always on screen, every spot with its light.
  // TOP_PX: screen pixels kept clear at the top for the corners (you, with your skills, and ⚙️).
  // EDGE: how close my avatar walks to the screen's edges, in world units; under the feet it
  // also keeps tagPx screen pixels for the drag hint a touch screen shows there until you move
  // (your name sits over your head), which grows with the zoom up to 1.35 (at most tagMax world
  // units, so tiny screens keep the bottom row reachable).
  // SPREAD: the most the layout stretches.
  const CONTENT = Object.freeze({ w: 660, h: 660 });
  const TOP_PX = 52;
  const EDGE = Object.freeze({ side: 26, top: 26, feet: 34, tagPx: 32, tagMax: 40 });
  const SPREAD = Object.freeze({ x: 1.45, y: 1.35 });
  // You start beside the library, down and to the left, so the way up to the gate passes it by.
  const SPAWN = Object.freeze({ x: -150, y: 100 });
  // WALL: the town wall's foot along the top, at spread 1. The gate stands in it; the wall and
  // what is beyond it are scenery, so my avatar stops with its feet on that line (its
  // centre EDGE.feet above it).
  const WALL = -170;

  // What stands in the town, at spread 1: things of the world, never your own menus (skills
  // open from your picture in the corner and a key, wherever you stand; another character is
  // chosen from ⚙️, so only you stand here). Each one does one thing you can tell by its look, and
  // it stands here only once it works (town.md). Walking in (avatar centre within r) acts once;
  // walk out and back in to act again. Tapping within `tap` acts too.
  //   gate: the way out, glowing in the wall (starts a run: the map)
  //   library: the house in the middle of the town (the centre of the nine squares, plan.md 2.4),
  //            open in front, the big book inside; its door is the spot, just in front of it
  //            (opens the book). foot: the house's front edge (world y at spread 1; the house
  //            keeps its size, so it stays as far from its door on any screen).
  // solid: ground a thing stands on that you walk round, not through (world units, from its x
  // and its foot: half its width, how deep it goes back from the foot). Feet never stand on it.
  const SPOTS = Object.freeze([
    { id: 'gate', kind: 'gate', x: 0, y: WALL, r: 46, tap: 70 },
    { id: 'library', kind: 'library', x: 0, y: 50, r: 30, tap: 80, foot: 60, solid: Object.freeze({ half: 74, deep: 44 }) },
  ].map(function (s) { return Object.freeze(s); }));

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  /**
   * The plaza for a screen of viewW x viewH CSS pixels (no size: the layout box at zoom 1).
   * scale: screen pixels per world unit. The floor is x0..x1, y0..y1 in world units and
   * covers the whole screen; the camera looks at (cx, cy). wall: the town wall's foot (world y);
   * above it is scenery. walk: where my avatar can go.
   */
  function plaza(viewW, viewH) {
    const W = Math.max(1, viewW || CONTENT.w), H = Math.max(TOP_PX + 1, viewH || CONTENT.h + TOP_PX);
    const scale = Math.min(W / CONTENT.w, (H - TOP_PX) / CONTENT.h);
    const w = W / scale, h = H / scale;
    const sx = clamp(1 + 0.5 * (w / CONTENT.w - 1), 1, SPREAD.x);
    const sy = clamp(1 + 0.5 * ((h - TOP_PX / scale) / CONTENT.h - 1), 1, SPREAD.y);
    const cy = -TOP_PX / (2 * scale); // the layout sits in the middle of the room under the band
    const y0 = cy - h / 2, y1 = cy + h / 2, wall = WALL * sy;
    const spots = Object.freeze(SPOTS.map(function (s) {
      const at = { x: s.x * sx, y: s.y * sy };
      if (s.foot != null) at.foot = at.y + (s.foot - s.y); // the house keeps its size: its front stays as far from its door
      return Object.freeze(Object.assign({}, s, at));
    }));
    return Object.freeze({
      scale: scale, w: w, h: h, cx: 0, cy: cy, x0: -w / 2, x1: w / 2, y0: y0, y1: y1,
      spread: Object.freeze({ x: sx, y: sy }),
      wall: wall,
      walk: Object.freeze({
        x0: -w / 2 + EDGE.side, y0: Math.max(y0 + EDGE.top, wall - EDGE.feet),
        x1: w / 2 - EDGE.side, y1: y1 - EDGE.feet - Math.min(EDGE.tagMax, EDGE.tagPx / scale),
      }),
      spawn: Object.freeze({ x: SPAWN.x * sx, y: SPAWN.y * sy }),
      spots: spots,
    });
  }

  function makeAvatar(heroId, x, y) {
    return { heroId: heroId, x: x, y: y, faceX: 0, faceY: -1, moving: false };
  }

  /** Whether my avatar at (x, y) (its centre) would have its feet on ground a thing takes up (its solid). */
  function blocked(pl, x, y) {
    const fy = y + EDGE.feet;
    for (const s of pl.spots) {
      if (!s.solid) continue;
      if (Math.abs(x - s.x) < s.solid.half && fy > s.foot - s.solid.deep && fy < s.foot) return true;
    }
    return false;
  }

  /**
   * If my avatar's feet are on a solid (the screen turned and the layout moved under it), the
   * nearest place just off it, inside the walk area: out to a side, behind or in front. Changes a.
   */
  function unblock(pl, a) {
    const W = pl.walk, e = 0.5;
    for (let k = 0; k < pl.spots.length && blocked(pl, a.x, a.y); k++) {
      let best = null, bd = Infinity;
      for (const s of pl.spots) {
        if (!s.solid) continue;
        const tries = [
          { x: s.x - s.solid.half - e, y: a.y }, { x: s.x + s.solid.half + e, y: a.y },
          { x: a.x, y: s.foot - s.solid.deep - EDGE.feet - e }, { x: a.x, y: s.foot - EDGE.feet },
        ];
        for (const t of tries) {
          if (t.x < W.x0 || t.x > W.x1 || t.y < W.y0 || t.y > W.y1 || blocked(pl, t.x, t.y)) continue;
          const d = Math.abs(t.x - a.x) + Math.abs(t.y - a.y);
          if (d < bd) { bd = d; best = t; }
        }
      }
      if (!best) break;
      a.x = best.x; a.y = best.y;
    }
    return a;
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
    unblock(pl, a); // never left standing in a house: every way out would be refused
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
    unblock(lb.plaza, a); // a way out first, should anything have left my feet on a house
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
    let nx = clamp(a.x + dx * d, W.x0, W.x1), ny = clamp(a.y + dy * d, W.y0, W.y1);
    // A house is walked round: a step that would end on it keeps the part that does not (slides along it).
    if (blocked(lb.plaza, nx, ny)) {
      if (!blocked(lb.plaza, nx, a.y)) ny = a.y;
      else if (!blocked(lb.plaza, a.x, ny)) nx = a.x;
      else { nx = a.x; ny = a.y; }
    }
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
    WALL: WALL,
    SPOTS: SPOTS,
    plaza: plaza,
    createLobby: createLobby,
    refit: refit,
    makeAvatar: makeAvatar,
    blocked: blocked,
    step: step,
    spotAt: spotAt,
    spot: spot,
  };
});
