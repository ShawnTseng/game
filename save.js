/*
 * save.js: the player's save in this browser. Pure logic: no DOM and no storage calls;
 * game.js reads and writes the text kept under KEY.
 *
 * Fields: v, mode, buzz, tickets, weapons, chars, charSeq, pets, cards, cardPity, jars, receipts,
 * rare, runs, stats. This build uses chars (the characters on the desk, at most MAX_CHARS, each
 * with its job, look, experience and skill tree), runs, and stats (My Stats); every other field
 * keeps its default until something needs it. A save from a newer version is refused, never
 * overwritten.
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
  const VERSION = 3;
  const MAX_CHARS = 8;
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

  // What a character can look like: the names world-art.js draws (WorldArt.LOOKS; test-skills.mjs
  // checks they match). A look keeps only these; one left out is the job's own.
  const LOOKS = Object.freeze({
    face: Object.freeze(['round', 'smile', 'sharp']),
    hair: Object.freeze(['short', 'ponytail', 'bob']),
    hairColor: Object.freeze(['chestnut', 'sun', 'mint', 'berry', 'plum', 'silver']),
    skin: Object.freeze(['fair', 'tan', 'deep']),
  });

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

  /**
   * Version 2 to 3: characters (12/6). Each job with points, learned or not, becomes one
   * character with the job's own look. Its level gives at least the points the job had, so no
   * one has fewer; its learned levels stay; its My Stats (runs, the run its tree filled up) move
   * along. A job without points makes no character. The per-job fields nothing ever wrote (wins,
   * kills, stage, legendWins, challenges) end here.
   */
  function v2to3(s) {
    const out = clone(s);
    out.v = 3;
    delete out.heroes;
    out.chars = [];
    let id = 1;
    const heroes = isObj(s.heroes) ? s.heroes : {};
    const per = isObj(s.stats) && isObj(s.stats.heroes) ? s.stats.heroes : {};
    for (const job of Object.keys(Skills.JOBS)) {
      const h = heroes[job];
      if (!isObj(h)) continue;
      const pts = count(h.sp) + spentRaw(job, h.skills);
      if (pts <= 0) continue;
      const hs = isObj(per[job]) ? per[job] : {};
      out.chars.push({
        id: id++, job: job, look: {},
        exp: Skills.expAt(Skills.levelForPoints(pts)), runPts: pts,
        skills: isObj(h.skills) ? clone(h.skills) : {},
        runs: count(hs.runs), fullAt: hs.fullAt == null ? null : count(hs.fullAt), afterFull: count(hs.afterFull),
      });
    }
    out.charSeq = id;
    if (isObj(out.stats)) delete out.stats.heroes;
    return out;
  }

  // One step per old version: MIGRATIONS[n] turns a version n save into version n + 1.
  const MIGRATIONS = Object.freeze({ 1: v1to2, 2: v2to3 });

  /** A look with only the names world-art.js knows. */
  function cleanLook(look) {
    const out = {};
    if (!isObj(look)) return out;
    for (const k of Object.keys(LOOKS)) if (LOOKS[k].indexOf(look[k]) !== -1) out[k] = look[k];
    return out;
  }

  /**
   * A character. exp: experience (its level comes from it); runPts: points earned run by run,
   * the way they came before levels (used when Skills.LEVELS is off); skills: its tree;
   * runs, fullAt, afterFull: My Stats (runs played, the run its tree filled up, runs since).
   */
  function freshChar(id, job, look) {
    return { id: id, job: job, look: cleanLook(look), exp: 0, runPts: 0, skills: {}, runs: 0, fullAt: null, afterFull: 0 };
  }

  // My Stats: only what the skill checks need, no personal data.
  function freshStats() {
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
    };
  }

  function fresh() {
    return {
      v: VERSION,
      mode: 'local',
      buzz: 0,
      tickets: 0,
      weapons: [],
      chars: [],
      charSeq: 1,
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

  /** A character's level. */
  function level(c) {
    return Skills.levelOf(c.exp);
  }

  /** Every skill point a character has, learned or not: its level's, or with levels off the ones earned run by run. */
  function points(c) {
    return Skills.LEVELS ? Skills.levelPoints(level(c)) : c.runPts;
  }

  /** Points not learned yet. */
  function spare(c) {
    return Math.max(0, points(c) - Skills.spent(c.job, c.skills));
  }

  /**
   * A character's tree the way skills.js works on it: { sp: points not learned, skills }. Learning
   * changes the skills object (the character's own) and sp; nothing writes sp back, it is counted.
   */
  function treeView(c) {
    return { sp: spare(c), skills: c.skills };
  }

  function normChar(c, id) {
    const out = freshChar(id, c.job, c.look);
    out.exp = count(c.exp);
    out.runPts = count(c.runPts);
    out.runs = count(c.runs);
    out.fullAt = c.fullAt == null ? null : count(c.fullAt);
    out.afterFull = count(c.afterFull);
    // Levels that are not valid any more (a hand-edited save, a later change to the grid) or that
    // its points no longer cover (levels switched off) are taken back; their points are free again.
    out.skills = Skills.fit(c.job, c.skills, points(out));
    return out;
  }

  function normStats(src) {
    const out = freshStats();
    if (!isObj(src)) return out;
    for (const k of ['runs', 'wins', 'quits', 'spGot', 'learn', 'auto', 'minus', 'reset', 'restoreOk', 'restoreBad']) out[k] = count(src[k]);
    if (isObj(src.days)) {
      for (const d of Object.keys(src.days).sort()) if (DAY.test(d) && count(src.days[d]) > 0) out.days[d] = count(src.days[d]);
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
    if (Array.isArray(src.chars)) {
      // Ids stay as they are (runs name them); a missing or repeated one gets a new id after the rest.
      const list = src.chars.filter(isObj), taken = new Set(), redo = [];
      let next = Math.max(1, count(src.charSeq));
      for (const c of list) {
        const id = count(c.id);
        if (id >= 1 && !taken.has(id)) { taken.add(id); next = Math.max(next, id + 1); }
      }
      const seen = new Set();
      for (const c of list) {
        let id = count(c.id);
        if (id < 1 || seen.has(id)) { redo.push(c); continue; }
        seen.add(id);
        // A character of a job this build does not know (a job from later) is kept untouched.
        out.chars.push(has(Skills.JOBS, c.job) ? normChar(c, id) : Object.assign(clone(c), { id: id }));
      }
      for (const c of redo) {
        const id = next++;
        out.chars.push(has(Skills.JOBS, c.job) ? normChar(c, id) : Object.assign(clone(c), { id: id }));
      }
      out.charSeq = next;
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

  /** The characters this build can show, in the order they were made. */
  function known(save) {
    return save.chars.filter(function (c) { return has(Skills.JOBS, c.job); });
  }

  /** A short look at a save before restoring it: runs, and each character's job and level. */
  function summary(save) {
    return {
      runs: save.stats.runs,
      chars: known(save).map(function (c) { return { id: c.id, job: c.job, lv: level(c) }; }),
    };
  }

  // ---------------------------------------------------------------- characters

  function char(save, id) {
    return save.chars.find(function (c) { return c.id === id && has(Skills.JOBS, c.job); }) || null;
  }

  /** Room for one more character on the desk. */
  function canMake(save) {
    return save.chars.length < MAX_CHARS;
  }

  /** A new character (changes save): a job and a look; Lv 1, an empty tree. null when the desk is full or the job unknown. */
  function makeChar(save, job, look) {
    if (!has(Skills.JOBS, job) || !canMake(save)) return null;
    const c = freshChar(save.charSeq++, job, look);
    save.chars.push(c);
    return c;
  }

  /** Delete a character for good (changes save). Its runs stay in My Stats' totals. */
  function deleteChar(save, id) {
    const i = save.chars.findIndex(function (c) { return c.id === id; });
    if (i === -1) return false;
    save.chars.splice(i, 1);
    return true;
  }

  // ---------------------------------------------------------------- what this step records

  /**
   * What a finished run gives the character that played it (changes save): experience for every
   * monster defeated (kept when it went back to port early) and the Island Fish's bonus, and the
   * points the run would have given before levels (kept for the switch). run: { kills, endReason,
   * endTime }. Returns { exp, lv0, lv1, sp: skill points it added, pts: the run's points by the
   * old rule }, or null when the character is gone (deleted in another tab).
   */
  function award(save, id, run) {
    const c = char(save, id);
    if (!c) return null;
    const lv0 = level(c), before = points(c);
    const exp = Skills.runExp(run.kills, run.endReason);
    c.exp += exp;
    const pts = Skills.pointsForRun(run.endReason, run.endTime);
    if (c.runPts < Skills.pointsMax()) c.runPts = Math.min(Skills.pointsMax(), c.runPts + pts.total);
    return { exp: exp, lv0: lv0, lv1: level(c), sp: Math.max(0, points(c) - before), pts: pts };
  }

  /**
   * A finished run (changes save). r: { day: 'YYYY-MM-DD', char (id), hero (its job), skills,
   * luck, seal, end: win | lose | surrender, time, kills, lv (the run's own level), exp, sp }.
   * lot and order are filled by later steps.
   */
  function recordRun(save, r) {
    const st = save.stats;
    save.runs.push({
      n: st.runs + 1, day: r.day, char: r.char == null ? null : r.char, hero: r.hero, skills: clone(r.skills || {}),
      luck: r.luck, seal: r.seal, lot: null, order: null, end: r.end, time: r.time, kills: r.kills, lv: r.lv,
      exp: count(r.exp), sp: count(r.sp),
    });
    if (save.runs.length > RUNS_KEPT) save.runs.splice(0, save.runs.length - RUNS_KEPT);
    st.runs++;
    if (r.end === 'win') st.wins++;
    if (r.end === 'surrender') st.quits++;
    st.spGot += count(r.sp);
    if (DAY.test(r.day || '')) st.days[r.day] = (st.days[r.day] || 0) + 1;
    const c = char(save, r.char);
    if (c) {
      c.runs++;
      if (c.fullAt != null) c.afterFull++;
    }
  }

  /** After learning: note the character's run count the first time every open tier is full. */
  function noteFull(save, id) {
    const c = char(save, id);
    if (c && c.fullAt == null && Skills.full(c.job, c.skills)) c.fullAt = c.runs;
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
    for (const c of known(save)) {
      rows.push({
        key: 'stats.char', id: c.id, hero: c.job, lv: level(c),
        used: Skills.used(c.job, c.skills, 1), cap: Skills.TIERS[0].cap, sp: spare(c),
        runs: c.runs, fullAt: c.fullAt, afterFull: c.afterFull,
        levels: Skills.tree(c.job).filter(function (nd) { return (c.skills[nd.slot] || 0) > 0; })
          .map(function (nd) { return { slot: nd.slot, lv: c.skills[nd.slot] }; }),
      });
    }
    rows.push({ key: 'stats.restore', p: { a: s.restoreOk, b: s.restoreBad } });
    return rows;
  }

  return {
    KEY: KEY,
    VERSION: VERSION,
    MAX_CHARS: MAX_CHARS,
    LOOKS: LOOKS,
    RUNS_KEPT: RUNS_KEPT,
    RENAMED: RENAMED,
    CODE_PREFIX: CODE_PREFIX,
    MIGRATIONS: MIGRATIONS,
    fresh: fresh,
    cleanLook: cleanLook,
    migrate: migrate,
    normalize: normalize,
    parseStored: parseStored,
    stringify: stringify,
    encode: encode,
    decode: decode,
    restored: restored,
    summary: summary,
    known: known,
    char: char,
    canMake: canMake,
    makeChar: makeChar,
    deleteChar: deleteChar,
    level: level,
    points: points,
    spare: spare,
    treeView: treeView,
    award: award,
    recordRun: recordRun,
    noteFull: noteFull,
    dayList: dayList,
    statsRows: statsRows,
  };
});
