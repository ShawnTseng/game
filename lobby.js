/*
 * lobby.js: the plaza you land in before a run. Pure logic: no DOM, no display text.
 * Every position is in world units, the same units a run uses (a hero walks 200 a second),
 * so other players' avatars can later stand in the same world as more avatars.
 *
 * Browser: plain <script> before game.js; sets globalThis.Lobby.  Node: require or import it.
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.Lobby = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SPEED = 200; // a run's base walking speed

  // The floor is w x h around (0, 0). Avatars stay inside `walk` and appear at `spawn`.
  const PLAZA = Object.freeze({
    w: 680,
    h: 600,
    walk: Object.freeze({ x0: -320, y0: -270, x1: 320, y1: 280 }),
    spawn: Object.freeze({ x: 0, y: 30 }),
  });

  // What stands in the plaza. Walking in (avatar centre within r) acts once; walk out and
  // back in to act again. Tapping within `tap` acts too.
  //   gate:  starts a run        hero:  switches to that hero
  //   booth: opens the vote      sign:  shows this week's event, nothing to do
  const SPOTS = Object.freeze([
    { id: 'gate', kind: 'gate', x: 0, y: -236, r: 46, tap: 70 },
    { id: 'sign', kind: 'sign', x: -205, y: -100, r: 0, tap: 0 },
    { id: 'booth', kind: 'booth', x: 205, y: -100, r: 44, tap: 54 },
    { id: 'hero:blade', kind: 'hero', hero: 'blade', x: -175, y: 170, r: 34, tap: 44 },
    { id: 'hero:rocketeer', kind: 'hero', hero: 'rocketeer', x: 0, y: 205, r: 34, tap: 44 },
    { id: 'hero:crisp', kind: 'hero', hero: 'crisp', x: 175, y: 170, r: 34, tap: 44 },
  ].map(Object.freeze));

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function makeAvatar(heroId, x, y) {
    return { heroId: heroId, x: x, y: y, faceX: 0, faceY: -1, moving: false };
  }

  /** Which spots hold the point (x, y) by their walk-in radius. */
  function insideMap(x, y) {
    const m = {};
    for (const s of SPOTS) {
      const dx = x - s.x, dy = y - s.y;
      m[s.id] = s.r > 0 && dx * dx + dy * dy < s.r * s.r;
    }
    return m;
  }

  /** A fresh plaza with my avatar at the spawn point. */
  function createLobby(heroId) {
    const me = makeAvatar(heroId, PLAZA.spawn.x, PLAZA.spawn.y);
    return { me: me, inside: insideMap(me.x, me.y), walked: 0 };
  }

  /**
   * Move my avatar for dt seconds. input: { x, y }, any length (the direction is used).
   * Returns the spots entered during this step, in SPOTS order.
   */
  function step(lb, input, dt) {
    const a = lb.me, W = PLAZA.walk;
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
    const now = insideMap(a.x, a.y), entered = [];
    for (const s of SPOTS) if (now[s.id] && !lb.inside[s.id]) entered.push(s);
    lb.inside = now;
    return entered;
  }

  /** The spot a tap at world point (x, y) means, or null. The nearest one wins. */
  function spotAt(x, y) {
    let best = null, bd = Infinity;
    for (const s of SPOTS) {
      if (!s.tap) continue;
      const dx = x - s.x, dy = y - s.y, d2 = dx * dx + dy * dy;
      if (d2 <= s.tap * s.tap && d2 < bd) { bd = d2; best = s; }
    }
    return best;
  }

  function spot(id) {
    return SPOTS.find(function (s) { return s.id === id; }) || null;
  }

  return {
    SPEED: SPEED,
    PLAZA: PLAZA,
    SPOTS: SPOTS,
    createLobby: createLobby,
    makeAvatar: makeAvatar,
    step: step,
    spotAt: spotAt,
    spot: spot,
  };
});
