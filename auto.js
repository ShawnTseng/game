/*
 * auto.js: 練功 while you are away (craft-economy.md 3, T1, T2). A character picks a mountain it has
 * beaten on the map; for every full hour nobody is looking at the game, it plays a run there by
 * itself: the character as it is now (job, skills, stats, gear and the book's bonus), steered by the
 * same autopilot the tests use. It gets half of that run's experience, and nothing else: no sack, no
 * beast's charm (the run is made with loot: null and charms: null, so nothing is drawn), no win
 * counted (no new mountain), no line in the record or the book.
 *
 * At most DAY_HOURS a day, counted from the player's local midnight, for the whole save: every
 * character shares them (one character trains at a time). A clock turned back gives nothing: the
 * hours count from `since` forward only, and a day already used up stays used up.
 *
 * Each run's seeds come from the save itself (the character, the day and the save's run count n), so
 * the same save played again gives the same runs.
 *
 * The save's `auto`: { mode: 'train' | null, char (id), stage (place id), since (ms: when the away time
 * started counting), day (the local day the hours below belong to), used (hours played that day),
 * bought (hours bought that day: block C, always 0 here), n (auto runs played so far, for the seeds),
 * fast ({ character id: experience } its runs gave with short hours: the try-out save's; a save file
 * that comes into the real save loses it again, see landed) }.
 *
 * Pure logic: no DOM, no storage, no clock of its own (now and the hour's length are passed in; the
 * try-out save ?slot=try counts a minute as an hour, so its day is 24 minutes).
 *
 * Browser: plain <script> after book.js and before save.js; sets globalThis.Auto. The worker
 * (auto-worker.js) loads it after fair.js, skills.js and game-core.js and only plays runs.
 * Node: require or import it; it requires ./fair.js, ./skills.js, ./game-core.js, ./items.js and ./book.js.
 */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module && module.exports;
  const api = node
    ? factory(require('./fair.js'), require('./skills.js'), require('./game-core.js'), require('./items.js'), require('./book.js'))
    : factory(root.Fair, root.Skills, root.GameCore, root.Items, root.Book);
  if (node) module.exports = api;
  if (root) root.Auto = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Fair, Skills, Core, Items, Book) {
  'use strict';

  const HOUR = 3600 * 1000;
  const DAY_HOURS = 8;     // hours a day, the whole save's
  const EXP_SHARE = 0.5;   // of the run's experience
  const RUN_SECONDS = 360; // a run ends by then at the latest (the boss comes at 4:30)
  const VIEW = Object.freeze({ w: 1280, h: 720 }); // where the beasts come from depends on the screen: one size for every auto run

  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const count = (x) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  const PLACE_ID = /^[a-z]{1,24}$/;
  const DAY = /^\d{4}-\d{2}-\d{2}$/, SHORT_DAY = /^x\d{10}$/;

  // ---------------------------------------------------------------- the autopilot (test-sim.mjs and test-skills.mjs use this one)

  /**
   * A simple bot: circle around the nearby crowd at mid range (close enough for short
   * attacks), back off from anything touching distance, from shots and from marked spots
   * about to burst, grab chests, go toward ink drops. It is not smart; it only needs to
   * play the game the same way every time.
   */
  function autopilot(st) {
    const p = st.player;
    let mx = 0, my = 0;
    let cx = 0, cy = 0, cw = 0;
    for (const e of st.enemies) {
      if (e.under) continue;
      const dx = e.x - p.x, dy = e.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 450 * 450) continue;
      const d = Math.sqrt(d2) || 1;
      const danger = e.r + p.r + (e.boss ? 110 : e.elite ? 40 : 30);
      if (d < danger) {
        const w = ((danger - d) / danger) * (e.boss ? 4 : 2.5);
        mx -= (dx / d) * w; my -= (dy / d) * w;
      }
      const wt = e.boss ? 6 : e.elite ? 3 : 1;
      cx += e.x * wt; cy += e.y * wt; cw += wt;
    }
    for (const s of st.shots) {
      const dx = s.x - p.x, dy = s.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (d < 130) { const w = ((130 - d) / 130) * 3; mx -= (dx / d) * w; my -= (dy / d) * w; }
    }
    for (const b of st.bombs) {
      if (b.kind === 'ray') { // 迷穀老樹's cross of light: step sideways off whichever arm you are on
        for (const a of [b.a, b.a + Math.PI / 2]) {
          const c = Math.cos(a), s = Math.sin(a), ox = p.x - b.x, oy = p.y - b.y, along = ox * c + oy * s, side = oy * c - ox * s, out = b.r + p.r + 30;
          if (Math.abs(side) < out && Math.abs(along) <= b.len) { const w = ((out - Math.abs(side)) / out) * 4 + 1, sg = side < 0 ? -1 : 1; mx -= s * sg * w; my += c * sg * w; }
        }
        continue;
      }
      const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy) || 1, out = b.r + p.r + 30;
      if (d < out) { const w = ((out - d) / out) * 4 + 1; mx -= (dx / d) * w; my -= (dy / d) * w; }
    }
    const boss = st.boss && !st.boss.dead ? st.boss : null;
    if (boss) { cx = boss.x; cy = boss.y; cw = 1; } // fight the boss once it is here
    if (cw > 0) {
      if (!boss) { cx /= cw; cy /= cw; }
      const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy) || 1;
      const want = boss ? 190 : 150;
      mx += (-dy / d) * 0.9; my += (dx / d) * 0.9; // circle the crowd
      const radial = Math.max(-1, Math.min(1, (d - want) / want));
      mx += (dx / d) * radial; my += (dy / d) * radial;
    }
    const pull = (tx, ty, weight) => {
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
      mx += (dx / d) * weight; my += (dy / d) * weight;
    };
    if (st.chests.length) {
      let best = st.chests[0], bd = Infinity;
      for (const c of st.chests) { const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; best = c; } }
      pull(best.x, best.y, 1.4);
    } else {
      let best = null, bd = 300;
      for (const g of st.gems) { const d = Math.hypot(g.x - p.x, g.y - p.y); if (d < bd) { bd = d; best = g; } }
      if (best) pull(best.x, best.y, 0.5);
    }
    if (Math.hypot(mx, my) < 1e-6) { mx = Math.cos(st.time * 0.6); my = Math.sin(st.time * 0.6); }
    return { x: mx, y: my };
  }

  /** The level-up card the bot takes: an attack to level up first, then a new attack, then a boost. */
  function pickCard(offer) {
    const order = ['weapon_up', 'weapon_new', 'passive', 'fallback'];
    let best = 0;
    offer.cards.forEach((c, i) => { if (order.indexOf(c.category) < order.indexOf(offer.cards[best].category)) best = i; });
    return best;
  }

  // ---------------------------------------------------------------- the save's auto

  function fresh() {
    return { mode: null, char: null, stage: null, since: 0, day: '', used: 0, bought: 0, n: 0, fast: {} };
  }

  /** The save's auto as it is kept: every field with the right type (a wrong one: the default). */
  function clean(a) {
    const out = fresh();
    if (!isObj(a)) return out;
    const id = count(a.char);
    if (a.mode === 'train' && id >= 1 && PLACE_ID.test(a.stage || '')) { out.mode = 'train'; out.char = id; out.stage = a.stage; }
    out.since = count(a.since);
    out.day = typeof a.day === 'string' && (DAY.test(a.day) || SHORT_DAY.test(a.day)) ? a.day : '';
    out.used = Math.min(DAY_HOURS * 2, count(a.used));
    out.bought = Math.min(DAY_HOURS, count(a.bought));
    out.n = count(a.n);
    if (isObj(a.fast)) for (const k of Object.keys(a.fast).sort()) if (/^[1-9]\d{0,8}$/.test(k) && count(a.fast[k]) > 0) out.fast[k] = count(a.fast[k]);
    return out;
  }

  /**
   * The local day a moment belongs to: YYYY-MM-DD with real hours; with short ones (the try-out
   * save, an hour a minute) its day is 24 of them, written x + its number since 1970.
   */
  function dayOf(now, hour) {
    const d = new Date(now);
    if (!hour || hour === HOUR) return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return 'x' + String(Math.floor((now - d.getTimezoneOffset() * 60000) / (24 * hour))).padStart(10, '0');
  }

  /**
   * Whether `today` starts a new day after `day` (the hours used start over). A clock turned back
   * is never a new day, and neither is a day written the other way (a save moved between the try-out
   * and the real one: landed rewrites it as today first, its hours kept).
   */
  function newDay(today, day) {
    if (!day) return true;
    if (DAY.test(today) !== DAY.test(day)) return false;
    return today > day;
  }

  /**
   * A save on this clock (changes save; true when it changed anything): a day written for the other
   * clock becomes today, its hours used kept, and coming into the real save today is used up (moving
   * a save never gives a day more, however many short days it went through); and with real
   * hours, the experience the try-out save's short hours gave is taken back off each character, so
   * a minute's hour never reaches the real save. Run when a save file comes in and before playing.
   */
  function landed(save, now, hour) {
    hour = hour || HOUR;
    const a = save.auto, today = dayOf(now, hour);
    let moved = false;
    if (a.day && DAY.test(a.day) !== DAY.test(today)) {
      a.day = today;
      // into the real save, today counts as used up: the try-out save's 24-minute days never give a real day more
      if (hour === HOUR) a.used = Math.max(a.used, DAY_HOURS + a.bought);
      moved = true;
    }
    if (hour === HOUR && Object.keys(a.fast).length) {
      for (const c of save.chars) {
        const got = a.fast[c.id];
        if (got) c.exp = Math.max(0, count(c.exp) - got);
      }
      a.fast = {};
      moved = true;
    }
    return moved;
  }

  /** Hours left today, for the whole save. */
  function left(a, now, hour) {
    const nd = newDay(dayOf(now, hour), a.day);
    return Math.max(0, DAY_HOURS + (nd ? 0 : a.bought) - (nd ? 0 : a.used));
  }

  /** Full hours to play now: none unless training, none for a clock before `since`, at most what is left today. */
  function due(a, now, hour) {
    hour = hour || HOUR;
    if (!a || a.mode !== 'train' || !(now > a.since)) return 0;
    return Math.min(left(a, now, hour), Math.floor((now - a.since) / hour));
  }

  /** Start training (changes save): this character, at this place, from now; another one training stops. */
  function start(save, charId, stage, now) {
    const a = save.auto;
    a.mode = 'train';
    a.char = charId;
    a.stage = stage;
    a.since = Math.max(a.since, now); // a clock turned back gives nothing back
    return a;
  }

  /** Stop training (changes save). */
  function stop(save) {
    const a = save.auto;
    a.mode = null;
    a.char = null;
    a.stage = null;
    return a;
  }

  /** Whether this character trains at this place now. */
  function training(save, charId, stage) {
    const a = save && save.auto;
    return !!a && a.mode === 'train' && a.char === charId && (stage == null || a.stage === stage);
  }

  /**
   * You are here (the game on screen, or a run): time from now on is not away time (changes save).
   * Nothing for a clock turned back.
   */
  function here(save, now) {
    const a = save.auto;
    if (a.mode !== 'train' || now <= a.since) return false;
    a.since = now;
    return true;
  }

  /**
   * What a character brings to a run, the same for the runs you play and the auto ones: its skills
   * and stats (when the skill tree is on), and its gear's sums with the book's bonus.
   */
  function charOpts(save, c) {
    const o = { heroId: c.job };
    if (Skills.ON) {
      o.skills = Object.assign({}, c.skills);
      o.attrs = Object.assign({}, c.attrs);
    }
    o.gear = Book.addTotals(Items.gearTotals(save, c), Book.bonus(save));
    return o;
  }

  /** A run's seeds from the save: the character, the day and the run's number. */
  function seedOf(charId, day, n) {
    const h = Fair.sha256(new TextEncoder().encode('auto|' + charId + '|' + day + '|' + n));
    return { serverSeed: Fair.toHex(h), playerSeed: 'auto' + n, gameplaySeed: ((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0 };
  }

  /**
   * The runs to play now, or null: { char, stage, h, n, since, day, jobs }, each job a run's
   * createGame options (plain data, for the worker). A trainer that is gone or a place it has not
   * beaten (another device took it back) plays nothing.
   */
  function plan(save, now, hour) {
    hour = hour || HOUR;
    const a = save.auto, h = due(a, now, hour);
    if (!h) return null;
    const c = save.chars.find((x) => x.id === a.char);
    if (!c || !Object.prototype.hasOwnProperty.call(Skills.JOBS, c.job) || !Object.prototype.hasOwnProperty.call(Core.STAGES, a.stage) || !(c.wins && c.wins[a.stage] > 0)) return null;
    const day = dayOf(now, hour), base = charOpts(save, c), jobs = [];
    for (let i = 0; i < h; i++) {
      jobs.push(Object.assign({}, base, seedOf(c.id, day, a.n + i), { stage: a.stage, viewW: VIEW.w, viewH: VIEW.h, loot: null, charms: null }));
    }
    return { char: c.id, stage: a.stage, h: h, n: a.n, since: a.since, day: day, jobs: jobs };
  }

  /**
   * One auto run to its end (or RUN_SECONDS): { end: 'win' | 'lose', kills, endReason, exp (half the
   * run's), sacks, charms (both always 0: nothing is drawn), draws }. job: one of plan()'s jobs;
   * withState: the run's whole state too, as st (the tests read its record).
   */
  function play(job, withState) {
    const opts = Object.assign({}, job, { serverSeed: Fair.fromHex(job.serverSeed), loot: null, charms: null });
    const st = Core.createGame(opts);
    let guard = 0;
    while (st.phase !== 'won' && st.phase !== 'lost' && st.time < RUN_SECONDS) {
      if (++guard > RUN_SECONDS * 60 + 50000) break;
      if (st.phase === 'levelup') { Core.chooseLevelUp(st, pickCard(st.offer)); continue; }
      if (st.phase === 'chest') { Core.claimChest(st); continue; }
      Core.update(st, autopilot(st));
      st.events.length = 0;
    }
    const won = st.phase === 'won';
    return {
      end: won ? 'win' : 'lose', kills: st.kills, endReason: st.endReason || null,
      exp: Math.floor(Skills.runExp(st.kills, st.endReason) * EXP_SHARE),
      sacks: st.sacks.length, charms: st.charmDraws.length, draws: st.fair.nextDraw,
      st: withState === true ? st : undefined,
    };
  }

  /** A run that could not be played (an error in it): it counts as played, gives nothing, and the next one has other seeds. */
  function failed() {
    return { end: 'error', kills: 0, endReason: null, exp: 0, sacks: 0, charms: 0, draws: 0 };
  }

  /**
   * The played runs into the save (changes save): the experience to the character, the hours to
   * today's count, the runs to n; the away time starts again from now. null when the save moved on
   * since the plan (another tab or device played them, or training changed): nothing is given twice.
   * Returns { char, stage, h, won, exp, lv0, lv1 }.
   */
  function apply(save, p, results, now, hour) {
    hour = hour || HOUR;
    const a = save.auto;
    if (!p || a.mode !== 'train' || a.char !== p.char || a.stage !== p.stage || a.n !== p.n || a.since !== p.since) return null;
    if (!Array.isArray(results) || results.length !== p.h) return null;
    const c = save.chars.find((x) => x.id === p.char);
    if (!c) return null;
    const lv0 = Skills.levelOf(c.exp);
    let exp = 0, won = 0;
    for (const r of results) { exp += count(r.exp); if (r.end === 'win') won++; }
    c.exp += exp;
    if (hour !== HOUR && exp > 0) a.fast[c.id] = (a.fast[c.id] || 0) + exp; // the try-out save's: it stays there (landed)
    const today = dayOf(now, hour);
    if (newDay(today, a.day)) { a.day = today; a.used = 0; a.bought = 0; }
    a.used += p.h;
    a.n += p.h;
    a.since = Math.max(a.since, now);
    return { char: c.id, stage: p.stage, h: p.h, won: won, exp: exp, lv0: lv0, lv1: Skills.levelOf(c.exp) };
  }

  return {
    HOUR: HOUR,
    DAY_HOURS: DAY_HOURS,
    EXP_SHARE: EXP_SHARE,
    autopilot: autopilot,
    pickCard: pickCard,
    fresh: fresh,
    clean: clean,
    dayOf: dayOf,
    newDay: newDay,
    left: left,
    due: due,
    start: start,
    stop: stop,
    training: training,
    here: here,
    charOpts: charOpts,
    seedOf: seedOf,
    plan: plan,
    play: play,
    apply: apply,
    failed: failed,
    landed: landed,
  };
});
