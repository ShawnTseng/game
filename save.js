/*
 * save.js: the player's save in this browser. Pure logic: no DOM and no storage calls;
 * game.js reads and writes the text kept under KEY.
 *
 * Fields: v, mode, buzz, tickets, weapons, heroes, pets, cards, cardPity, jars, receipts, rare,
 * runs, stats. This build uses heroes[*].sp and .skills (one entry per job), runs, and stats
 * (My Stats); every other field keeps its default until something needs it. A save from a
 * newer version is refused, never overwritten.
 *
 * Save code, also the content of the backup file:
 *   "TD1." + base64url(the save's JSON as UTF-8) + "." + first 8 hex of SHA-256(that JSON)
 * so a typo, a cut-off paste or an edited code fails the check before it reaches the save.
 *
 * Browser: plain <script> after fair.js and skills.js; sets globalThis.Save.
 * Node: require or import it; it requires ./fair.js and ./skills.js itself.
 */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module && module.exports;
  const api = node ? factory(require('./fair.js'), require('./skills.js')) : factory(root.Fair, root.Skills);
  if (node) module.exports = api;
  if (root) root.Save = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Fair, Skills) {
  'use strict';

  const KEY = 'trending-defense.save.v1'; // the first name stays, so saves made before 12/6 still load
  const VERSION = 2;
  const RUNS_KEPT = 50;
  const CODE_V = 1; // the save code's own format; a later format gets TD2 and is refused as newer
  const CODE_PREFIX = 'TD' + CODE_V;

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const count = (x) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  const DAY = /^\d{4}-\d{2}-\d{2}$/;

  // Version 1 heroes and the job each became on 12/6 (the new world). Old hero ids found
  // anywhere else (the hero picked last time) go through this table too.
  const RENAMED = Object.freeze({ blade: 'pioneer', rocketeer: 'stargazer', crisp: 'lamplighter' });

  // Version 1's skill slots, one point a level (a fixed record of v1, not today's tree).
  const V1_SLOTS = Object.freeze(['power', 'area', 'speed', 'hp', 'move', 'pickup']);

  /** Every point a v1 hero had: the ones left plus every level learned, given back. */
  function v1Points(h) {
    let n = count(h.sp);
    if (isObj(h.skills)) {
      for (const slot of V1_SLOTS) {
        const lv = has(h.skills, slot) ? Number(h.skills[slot]) : 0;
        if (Number.isSafeInteger(lv) && lv > 0) n += lv;
      }
    }
    return n;
  }

  /**
   * Version 1 to 2: each old hero becomes its job. The job's tree is new, so every point the
   * hero had, learned or not, comes back unspent: no one ends up with fewer points. Wins,
   * kills and runs move along; a job that already had an entry adds them up.
   */
  function v1to2(s) {
    const out = clone(s);
    out.v = 2;
    if (isObj(s.heroes)) {
      out.heroes = {};
      for (const id of Object.keys(s.heroes)) if (!has(RENAMED, id)) out.heroes[id] = clone(s.heroes[id]);
      for (const id of Object.keys(RENAMED)) {
        const h = s.heroes[id];
        if (!isObj(h)) continue;
        const to = RENAMED[id], prev = isObj(out.heroes[to]) ? out.heroes[to] : {};
        out.heroes[to] = {
          wins: count(prev.wins) + count(h.wins),
          kills: count(prev.kills) + count(h.kills),
          stage: Math.max(count(prev.stage), count(h.stage)),
          legendWins: count(prev.legendWins) + count(h.legendWins),
          challenges: (Array.isArray(prev.challenges) ? prev.challenges : []).concat(Array.isArray(h.challenges) ? h.challenges : []),
          sp: count(prev.sp) + v1Points(h),
          skills: isObj(prev.skills) ? prev.skills : {},
        };
      }
    }
    if (isObj(s.stats) && isObj(s.stats.heroes)) {
      const hs = s.stats.heroes;
      out.stats.heroes = {};
      for (const id of Object.keys(hs)) if (!has(RENAMED, id)) out.stats.heroes[id] = clone(hs[id]);
      for (const id of Object.keys(RENAMED)) {
        if (!isObj(hs[id])) continue;
        const to = RENAMED[id], prev = isObj(out.stats.heroes[to]) ? out.stats.heroes[to] : {};
        // The tree starts empty again, so "first full" is counted afresh.
        out.stats.heroes[to] = { runs: count(prev.runs) + count(hs[id].runs), fullAt: null, afterFull: 0 };
      }
    }
    if (Array.isArray(s.runs)) {
      out.runs = s.runs.map(function (r) {
        return isObj(r) && has(RENAMED, r.hero) ? Object.assign(clone(r), { hero: RENAMED[r.hero] }) : clone(r);
      });
    }
    return out;
  }

  // One step per old version: MIGRATIONS[n] turns a version n save into version n + 1.
  const MIGRATIONS = Object.freeze({ 1: v1to2 });

  function heroIds() {
    return Object.keys(Skills.JOBS);
  }

  function freshHero() {
    return { wins: 0, kills: 0, stage: 0, legendWins: 0, challenges: [], sp: 0, skills: {} };
  }

  function freshHeroStats() {
    return { runs: 0, fullAt: null, afterFull: 0 };
  }

  // My Stats: only what the skill checks need, no personal data.
  function freshStats() {
    const heroes = {};
    for (const id of heroIds()) heroes[id] = freshHeroStats();
    return {
      days: {},        // local date -> runs finished that day
      runs: 0,         // runs finished
      wins: 0,         // made it to dawn (the Island Fish beaten)
      quits: 0,        // back to port early
      spGot: 0,        // skill points received
      learn: 0,        // levels added one at a time
      auto: 0,         // Auto-assign presses that added something
      minus: 0,        // levels taken back one at a time
      reset: 0,        // Reset all presses that took something back
      restoreOk: 0,    // backups restored
      restoreBad: 0,   // restores refused (bad code or file)
      heroes: heroes,  // per job: runs, the run its first tier filled up, runs after that
    };
  }

  function fresh() {
    const heroes = {};
    for (const id of heroIds()) heroes[id] = freshHero();
    return {
      v: VERSION,
      mode: 'local',
      buzz: 0,
      tickets: 0,
      weapons: [],
      heroes: heroes,
      pets: { out: null, list: {} },
      cards: [],
      cardPity: {},
      jars: {
        out: { jarId: null, batch: null, seal: null, next: 0 },
        run: { jarId: null, batch: null, seal: null, next: 0, open: null },
      },
      receipts: [],
      rare: [],
      runs: [],
      stats: freshStats(),
    };
  }

  function SaveError(code) {
    this.code = code;
    this.message = 'save: ' + code;
  }
  SaveError.prototype = Object.create(Error.prototype);

  /**
   * Points a hero's skill levels cost, counted the plain way (before cleaning): every whole
   * level of a known slot, also levels above today's max (a later, lower max gives them back).
   */
  function spentRaw(id, skills) {
    let n = 0;
    if (!isObj(skills)) return 0;
    for (const nd of Skills.tree(id)) {
      const lv = has(skills, nd.slot) ? Number(skills[nd.slot]) : 0;
      const tier = Skills.TIERS.find(function (t) { return t.tier === nd.tier; });
      if (Number.isSafeInteger(lv) && lv > 0) n += lv * tier.cost;
    }
    return n;
  }

  function normHero(id, h) {
    const out = freshHero();
    out.wins = count(h.wins);
    out.kills = count(h.kills);
    out.stage = count(h.stage);
    out.legendWins = count(h.legendWins);
    out.challenges = Array.isArray(h.challenges) ? clone(h.challenges) : [];
    out.sp = count(h.sp);
    out.skills = Skills.clean(id, h.skills);
    // Levels that are no longer valid (a hand-edited save, or a later change to the grid)
    // are taken back and their points returned, never lost.
    const lost = spentRaw(id, h.skills) - spentRaw(id, out.skills);
    if (lost > 0) out.sp += lost;
    return out;
  }

  function normStats(src) {
    const out = freshStats();
    if (!isObj(src)) return out;
    for (const k of ['runs', 'wins', 'quits', 'spGot', 'learn', 'auto', 'minus', 'reset', 'restoreOk', 'restoreBad']) out[k] = count(src[k]);
    if (isObj(src.days)) {
      for (const d of Object.keys(src.days).sort()) if (DAY.test(d) && count(src.days[d]) > 0) out.days[d] = count(src.days[d]);
    }
    if (isObj(src.heroes)) {
      for (const id of Object.keys(src.heroes)) {
        const h = src.heroes[id];
        if (!isObj(h)) continue;
        out.heroes[id] = {
          runs: count(h.runs),
          fullAt: h.fullAt == null ? null : count(h.fullAt),
          afterFull: count(h.afterFull),
        };
      }
    }
    return out;
  }

  /**
   * A clean save of this version from any object of this version: every field present with the right type.
   * Fields later steps own are kept as they are when their shape is right, else the default.
   */
  function normalize(src) {
    const out = fresh();
    out.buzz = count(src.buzz);
    out.tickets = count(src.tickets);
    if (Array.isArray(src.weapons)) out.weapons = clone(src.weapons);
    if (isObj(src.heroes)) {
      for (const id of Object.keys(src.heroes)) {
        const h = src.heroes[id];
        if (!isObj(h)) continue;
        // A hero this build does not know (a job from later) is kept untouched.
        out.heroes[id] = has(Skills.JOBS, id) ? normHero(id, h) : clone(h);
      }
    }
    if (isObj(src.pets) && isObj(src.pets.list)) out.pets = clone(src.pets);
    if (Array.isArray(src.cards)) out.cards = clone(src.cards);
    if (isObj(src.cardPity)) out.cardPity = clone(src.cardPity);
    if (isObj(src.jars) && isObj(src.jars.out) && isObj(src.jars.run)) out.jars = clone(src.jars);
    if (Array.isArray(src.receipts)) out.receipts = clone(src.receipts);
    if (Array.isArray(src.rare)) out.rare = clone(src.rare);
    if (Array.isArray(src.runs)) out.runs = clone(src.runs.filter(isObj).slice(-RUNS_KEPT));
    out.stats = normStats(src.stats);
    return out;
  }

  /** Any stored object to the current version. Throws SaveError: content | newer. */
  function migrate(obj) {
    if (!isObj(obj)) throw new SaveError('content');
    if (typeof obj.v !== 'number' || !Number.isInteger(obj.v) || obj.v < 1) throw new SaveError('content');
    if (obj.v > VERSION) throw new SaveError('newer');
    let s = clone(obj);
    while (s.v < VERSION) {
      const step = MIGRATIONS[s.v];
      if (!step) throw new SaveError('content');
      s = step(s);
    }
    return normalize(s);
  }

  /**
   * What is stored under KEY. problem: null; 'broken' (not a save: the caller keeps the text
   * aside and starts fresh); 'newer' (a later version wrote it: read nothing, write nothing).
   */
  function parseStored(text) {
    if (text == null || text === '') return { save: fresh(), problem: null };
    let obj;
    try {
      obj = JSON.parse(text);
    } catch (e) {
      return { save: fresh(), problem: 'broken' };
    }
    try {
      return { save: migrate(obj), problem: null };
    } catch (e) {
      return { save: fresh(), problem: e && e.code === 'newer' ? 'newer' : 'broken' };
    }
  }

  /** The stored text: always the normalized form, so the same save gives the same text. */
  function stringify(save) {
    return JSON.stringify(normalize(save));
  }

  // ---------------------------------------------------------------- save code

  function utf8(str) {
    return new TextEncoder().encode(str);
  }
  function fromUtf8(bytes) {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  function b64url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(s) {
    if (s.length % 4 === 1) throw new Error('bad length');
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function check8(bytes) {
    return Fair.toHex(Fair.sha256(bytes)).slice(0, 8);
  }

  /** The save code for a save (the backup file holds the same text). */
  function encode(save) {
    const bytes = utf8(stringify(save));
    return CODE_PREFIX + '.' + b64url(bytes) + '.' + check8(bytes);
  }

  /**
   * A pasted code or a backup file's text back to a save. Spaces and line breaks are ignored.
   * { ok: true, save } or { ok: false, reason: format | check | content | newer }:
   * format = not a save code at all; check = starts like one but is cut off, has a typo or
   * was changed; content = the check passes but it is not a save; newer = a later version's.
   */
  function decode(code) {
    const s = String(code == null ? '' : code).replace(/\s+/g, '');
    const head = /^TD(\d+)\./.exec(s);
    if (!head) return { ok: false, reason: 'format' };
    if (head[0] !== CODE_PREFIX + '.') return { ok: false, reason: Number(head[1]) > CODE_V ? 'newer' : 'format' };
    const parts = s.split('.');
    if (parts.length !== 3 || !/^[A-Za-z0-9_-]+$/.test(parts[1]) || !/^[0-9a-fA-F]{8}$/.test(parts[2])) {
      return { ok: false, reason: 'check' };
    }
    let bytes;
    try {
      bytes = unb64url(parts[1]);
    } catch (e) {
      return { ok: false, reason: 'check' };
    }
    if (check8(bytes) !== parts[2].toLowerCase()) return { ok: false, reason: 'check' };
    let obj;
    try {
      obj = JSON.parse(fromUtf8(bytes));
    } catch (e) {
      return { ok: false, reason: 'content' };
    }
    try {
      return { ok: true, save: migrate(obj) };
    } catch (e) {
      return { ok: false, reason: e && e.code === 'newer' ? 'newer' : 'content' };
    }
  }

  /** The save that replaces `current` on a restore: the backup, with the restore counts carried over. */
  function restored(current, incoming) {
    const out = clone(incoming);
    out.stats.restoreOk = incoming.stats.restoreOk + current.stats.restoreOk + 1;
    out.stats.restoreBad = incoming.stats.restoreBad + current.stats.restoreBad;
    return out;
  }

  /** A short look at a save before restoring it: runs, and per hero the levels learned and points left. */
  function summary(save) {
    return {
      runs: save.stats.runs,
      heroes: heroIds().map(function (id) {
        const h = save.heroes[id] || freshHero();
        return { id: id, levels: Skills.used(id, h.skills, 1), sp: h.sp };
      }),
    };
  }

  // ---------------------------------------------------------------- what this step records

  function hero(save, id) {
    if (!isObj(save.heroes[id])) save.heroes[id] = freshHero();
    return save.heroes[id];
  }

  function heroStats(save, id) {
    if (!isObj(save.stats.heroes[id])) save.stats.heroes[id] = freshHeroStats();
    return save.stats.heroes[id];
  }

  /**
   * A finished run (changes save). r: { day: 'YYYY-MM-DD', hero, skills, luck, seal,
   * end: win | lose | surrender, time, kills, lv, sp }. lot and order are filled by later steps.
   */
  function recordRun(save, r) {
    const st = save.stats;
    save.runs.push({
      n: st.runs + 1, day: r.day, hero: r.hero, skills: clone(r.skills || {}), luck: r.luck, seal: r.seal,
      lot: null, order: null, end: r.end, time: r.time, kills: r.kills, lv: r.lv, sp: r.sp,
    });
    if (save.runs.length > RUNS_KEPT) save.runs.splice(0, save.runs.length - RUNS_KEPT);
    st.runs++;
    if (r.end === 'win') st.wins++;
    if (r.end === 'surrender') st.quits++;
    st.spGot += r.sp;
    if (DAY.test(r.day || '')) st.days[r.day] = (st.days[r.day] || 0) + 1;
    const hs = heroStats(save, r.hero);
    hs.runs++;
    if (hs.fullAt != null) hs.afterFull++;
  }

  /** After learning: note the hero's run count the first time every open tier is full. */
  function noteFull(save, id) {
    const hs = heroStats(save, id);
    if (hs.fullAt == null && Skills.full(id, hero(save, id).skills)) hs.fullAt = hs.runs;
  }

  /** The days played, as day numbers from the first one (1 = the first day) with runs each. */
  function dayList(days) {
    const keys = Object.keys(days).filter(function (d) { return DAY.test(d); }).sort();
    if (!keys.length) return [];
    const utc = function (d) { return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); };
    const first = utc(keys[0]);
    return keys.map(function (d) { return { day: Math.round((utc(d) - first) / 86400000) + 1, runs: days[d] }; });
  }

  /**
   * My Stats as data: language-neutral rows that game.js turns into text with i18n.js.
   * Dates become day numbers; lucky words, seals and dates themselves are left out.
   */
  function statsRows(save) {
    const s = save.stats;
    const rows = [
      { key: 'stats.runs', p: { n: s.runs } },
      { key: 'stats.wins', p: { n: s.wins, pct: s.runs ? Math.round((100 * s.wins) / s.runs) : 0 } },
      { key: 'stats.quits', p: { n: s.quits } },
      { key: 'stats.days', days: dayList(s.days) },
      { key: 'stats.sp', p: { n: s.spGot } },
      { key: 'stats.learn', p: { a: s.learn, b: s.auto } },
      { key: 'stats.back', p: { a: s.minus, b: s.reset } },
    ];
    for (const id of heroIds()) {
      const h = save.heroes[id] || freshHero();
      const hs = s.heroes[id] || freshHeroStats();
      rows.push({
        key: 'stats.hero', hero: id,
        used: Skills.used(id, h.skills, 1), cap: Skills.TIERS[0].cap, sp: h.sp,
        runs: hs.runs, fullAt: hs.fullAt, afterFull: hs.afterFull,
        levels: Skills.tree(id).filter(function (nd) { return (h.skills[nd.slot] || 0) > 0; })
          .map(function (nd) { return { slot: nd.slot, lv: h.skills[nd.slot] }; }),
      });
    }
    rows.push({ key: 'stats.restore', p: { a: s.restoreOk, b: s.restoreBad } });
    return rows;
  }

  return {
    KEY: KEY,
    VERSION: VERSION,
    RUNS_KEPT: RUNS_KEPT,
    RENAMED: RENAMED,
    CODE_PREFIX: CODE_PREFIX,
    MIGRATIONS: MIGRATIONS,
    fresh: fresh,
    migrate: migrate,
    normalize: normalize,
    parseStored: parseStored,
    stringify: stringify,
    encode: encode,
    decode: decode,
    restored: restored,
    summary: summary,
    hero: hero,
    heroStats: heroStats,
    recordRun: recordRun,
    noteFull: noteFull,
    dayList: dayList,
    statsRows: statsRows,
  };
});
