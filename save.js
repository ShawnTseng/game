/*
 * save.js: the player's save in this browser. Pure logic: no DOM and no storage calls;
 * game.js reads and writes the text kept under KEY.
 *
 * Fields: v, mode, buzz, tickets, weapons, chars, charSeq, pets, cards, cardPity, jars, receipts,
 * rare, items, found, runs, stats. This build uses chars (the characters on the desk, at most
 * MAX_CHARS, each with its job, name, look, experience, skill tree, stats, the gear it has on, its
 * sack count and the places it made it to dawn in), items (every piece of gear, worn or not: items.js), found (which rarities of each
 * piece were ever got, for the collection book later), runs, and stats (the record, 戰績); every other
 * field keeps its default until something needs it. A save from a newer version is refused,
 * never overwritten.
 *
 * The save file (⚙️ 存檔 downloads it, 讀檔 loads it back) holds one line:
 *   "TD1." + base64url(the save's JSON as UTF-8) + "." + first 8 hex of SHA-256(that JSON)
 * so a cut-off or edited file fails the check before it reaches the save.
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
  const VERSION = 7;
  // Before version 4 changes a save, game.js keeps its whole text here (version 4 takes off the
  // characters version 3 made by itself).
  const BEFORE_V4_KEY = KEY + '.before-v4';
  const MAX_CHARS = 8;
  const MAX_NAME = 12; // a character's name: 1 to 12 characters (Chinese, English letters, digits)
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
  // checks they match). A look keeps only these; one left out is the job's own (a character made
  // before 12/6 has no sex, so it is drawn as its job's own man or woman).
  const LOOKS = Object.freeze({
    sex: Object.freeze(['m', 'f']),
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
   * Version 2 to 3: characters (12/6). No character is made for the player: everyone makes their
   * own (owner, 12/6), so the per-job fields (points, learned levels, wins, kills, runs per job)
   * end here. The totals and the runs kept stay. game.js keeps the text from before aside
   * (BEFORE_V4_KEY), so nothing is thrown away.
   */
  function v2to3(s) {
    const out = clone(s);
    out.v = 3;
    delete out.heroes;
    out.chars = [];
    out.charSeq = 1;
    if (isObj(out.stats)) delete out.stats.heroes;
    return out;
  }

  /**
   * Version 3 to 4 (12/6): the characters version 3 made by itself from each job's points (they
   * have no look of their own) leave the desk; a character made in the maker (it always has a
   * whole look) stays as it is, id and all. Characters get names (game.js gives the ones without
   * one a default name: nameMissing). The record's two bests start from the runs kept.
   */
  function v3to4(s) {
    const out = clone(s);
    out.v = 4;
    if (Array.isArray(out.chars)) {
      out.chars = out.chars.filter(function (c) {
        return !(isObj(c) && has(Skills.JOBS, c.job) && !Object.keys(cleanLook(c.look)).length);
      });
    }
    const st = isObj(out.stats) ? out.stats : (out.stats = {});
    for (const r of Array.isArray(out.runs) ? out.runs : []) {
      if (!isObj(r)) continue;
      st.bestTime = Math.max(count(st.bestTime), count(r.time));
      st.mostKills = Math.max(count(st.mostKills), count(r.kills));
    }
    return out;
  }

  /**
   * Version 4 to 5 (12/6): gear. There are no pieces yet; normalize gives every character nothing
   * on and no sack yet (so its first Sea Serpent's sack holds a piece).
   */
  function v4to5(s) {
    const out = clone(s);
    out.v = 5;
    return out;
  }

  /**
   * Version 5 to 6 (12/6, the map): each character keeps the nights it made it to dawn, per place
   * (dawns). Every run so far was on Bone Beach, so a character's wins among the runs kept count as
   * its dawns there; wins older than the last RUNS_KEPT runs are not known, so one more is needed.
   */
  function v5to6(s) {
    const out = clone(s);
    out.v = 6;
    const runs = Array.isArray(out.runs) ? out.runs.filter(isObj) : [];
    for (const c of Array.isArray(out.chars) ? out.chars : []) {
      if (!isObj(c) || !has(Skills.JOBS, c.job)) continue; // a job from later is kept untouched
      const won = runs.filter(function (r) { return r.char === c.id && r.end === 'win'; }).length;
      c.dawns = won ? { beach: won } : {};
    }
    return out; // the runs stay as they were: one without a place was on Bone Beach (lastStage)
  }

  /**
   * Version 6 to 7 (12/6, stats): each character gets its stats (素質). Its job's start (the
   * threshold, skills.js ATTRS) comes from its job, so every character meets its own job's need
   * at once; the stat points of its level wait to be put in, by its player (nothing is put in
   * for them).
   */
  function v6to7(s) {
    const out = clone(s);
    out.v = 7;
    for (const c of Array.isArray(out.chars) ? out.chars : []) {
      if (isObj(c) && has(Skills.JOBS, c.job)) c.attrs = {}; // a job from later is kept untouched
    }
    return out;
  }

  // One step per old version: MIGRATIONS[n] turns a version n save into version n + 1.
  const MIGRATIONS = Object.freeze({ 1: v1to2, 2: v2to3, 3: v3to4, 4: v4to5, 5: v5to6, 6: v6to7 });

  /** A look with only the names world-art.js knows. */
  function cleanLook(look) {
    const out = {};
    if (!isObj(look)) return out;
    for (const k of Object.keys(LOOKS)) if (LOOKS[k].indexOf(look[k]) !== -1) out[k] = look[k];
    return out;
  }

  // A name keeps Chinese characters, English letters, digits and single spaces between them.
  const NAME_CHAR = /[\p{Script=Han}A-Za-z0-9 ]/u;
  /** A name as it is kept: full-width letters made plain, other characters dropped, spaces at the ends taken off, at most MAX_NAME characters; '' when nothing is left. */
  function cleanName(name) {
    if (typeof name !== 'string') return '';
    const kept = Array.from(name.normalize('NFKC').replace(/\s+/g, ' ')).filter(function (ch) { return NAME_CHAR.test(ch); });
    const s = kept.join('').replace(/ {2,}/g, ' ').trim();
    return Array.from(s).slice(0, MAX_NAME).join('').trim();
  }

  /**
   * A character. name: what it is called (shown over its head, on its map and in the corner);
   * exp: experience (its level comes from it); runPts: points earned run by run, the way they came
   * before levels (used when Skills.LEVELS is off); skills: its tree; attrs: the points put into its
   * stats (素質; its job's start comes from the job, skills.js ATTRS); runs, fullAt, afterFull: runs
   * played, the run its tree filled up, runs since; gear: the pieces it has on (item ids or null);
   * pity: its empty elite sacks in a row, per place (items.js); dawns: place id -> nights it made
   * it to dawn there (one is enough to light the place on the map and open the next, stages.md).
   */
  function freshChar(id, job, look, name) {
    return {
      id: id, job: job, name: cleanName(name), look: cleanLook(look), exp: 0, runPts: 0, skills: {}, attrs: {}, runs: 0, fullAt: null, afterFull: 0,
      gear: { hand: null, body: null, head: null }, pity: {}, dawns: {},
    };
  }

  const PLACE_ID = /^[a-z]{1,24}$/;
  /** Dawns as counts by place id; a place this build does not know yet is kept (a later build added it). */
  function cleanDawns(d) {
    const out = {};
    if (!isObj(d)) return out;
    for (const k of Object.keys(d).sort()) if (PLACE_ID.test(k) && count(d[k]) > 0) out[k] = count(d[k]);
    return out;
  }

  const GEAR_SLOTS = Object.freeze(['hand', 'body', 'head']);
  const ITEM_ID = /^[0-9a-f]{32}$/;

  /** A piece as it is kept (items.js has the meaning), or null when its shape is wrong. */
  function cleanItem(it) {
    if (!isObj(it) || typeof it.id !== 'string' || !ITEM_ID.test(it.id) || typeof it.base !== 'string' || !it.base) return null;
    if (!Number.isSafeInteger(it.rare) || it.rare < 1 || it.rare > 4 || !Number.isSafeInteger(it.lv) || it.lv < 1) return null;
    const holes = Array.isArray(it.holes) ? it.holes.map(function (h) { return typeof h === 'string' ? h : null; }) : [];
    return { id: it.id, v: Math.max(1, count(it.v)), base: it.base, lv: it.lv, rare: it.rare, plus: count(it.plus), holes: holes, src: isObj(it.src) ? clone(it.src) : {} };
  }

  // The record (戰績) shows runs, dawns, the longest run and the most defeated in one run; the rest
  // is kept for the skill checks. No personal data.
  function freshStats() {
    return {
      days: {},        // local date -> runs finished that day
      runs: 0,         // runs finished
      wins: 0,         // made it to dawn (the Island Fish beaten)
      quits: 0,        // back to port early
      bestTime: 0,     // the longest run, in seconds
      mostKills: 0,    // the most monsters defeated in one run
      spGot: 0,        // skill points received
      learn: 0,        // ＋ presses applied with 確定
      auto: 0,         // 推薦 presses applied with 確定
      minus: 0,        // － presses applied with 確定
      reset: 0,        // 重置 presses applied with 確定
      restoreOk: 0,    // save files loaded
      restoreBad: 0,   // save files refused
      gearGot: 0,      // pieces of gear received
      gearWorn: 0,     // 穿上 presses that changed what a character has on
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
      items: [],
      found: {},
      runs: [],
      stats: freshStats(),
    };
  }

  function SaveError(code) {
    this.code = code;
    this.message = 'save: ' + code;
  }
  SaveError.prototype = Object.create(Error.prototype);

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

  /** Every stat point a character has, put in or not: its level's. */
  function attrPoints(c) {
    return Skills.attrPoints(level(c));
  }

  /** Stat points not put in yet. */
  function attrSpare(c) {
    return Math.max(0, attrPoints(c) - Skills.attrSpent(c.attrs));
  }

  /**
   * A character's tree and stats the way skills.js works on them: { sp: points not learned, skills,
   * ap: stat points not put in, put: the points put into stats }. Learning changes the skills object
   * (the character's own) and sp, a stat point the put object and ap; nothing writes sp or ap back,
   * they are counted.
   */
  function treeView(c) {
    return { sp: spare(c), skills: c.skills, ap: attrSpare(c), put: c.attrs };
  }

  function normChar(c, id) {
    const out = freshChar(id, c.job, c.look, c.name);
    out.exp = count(c.exp);
    out.runPts = count(c.runPts);
    out.runs = count(c.runs);
    out.fullAt = c.fullAt == null ? null : count(c.fullAt);
    out.afterFull = count(c.afterFull);
    out.dawns = cleanDawns(c.dawns);
    // Levels that are not valid any more (a hand-edited save, a later change to the grid) or that
    // its points no longer cover (levels switched off) are taken back; their points are free again.
    out.skills = Skills.fit(c.job, c.skills, points(out));
    out.attrs = Skills.fitAttrs(c.attrs, attrPoints(out)); // the same for stat points
    if (isObj(c.gear)) for (const s of GEAR_SLOTS) out.gear[s] = typeof c.gear[s] === 'string' ? c.gear[s] : null;
    if (isObj(c.pity)) for (const k of Object.keys(c.pity).sort()) out.pity[k] = count(c.pity[k]);
    return out;
  }

  function normStats(src) {
    const out = freshStats();
    if (!isObj(src)) return out;
    for (const k of ['runs', 'wins', 'quits', 'bestTime', 'mostKills', 'spGot', 'learn', 'auto', 'minus', 'reset', 'restoreOk', 'restoreBad', 'gearGot', 'gearWorn']) out[k] = count(src[k]);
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
    if (Array.isArray(src.items)) {
      const seen = new Set();
      for (const it of src.items) {
        const c = cleanItem(it);
        if (c && !seen.has(c.id)) { seen.add(c.id); out.items.push(c); }
      }
    }
    if (isObj(src.found)) {
      for (const b of Object.keys(src.found).sort()) {
        const f = src.found[b], r = isObj(f) ? f.r : null; // r: one bit per rarity got (items.js)
        if (Number.isSafeInteger(r) && r >= 1 && r <= 15) out.found[b] = { r: r };
      }
    }
    // A worn piece must be in the save, and on one character only (the first keeps it).
    const ids = new Set(out.items.map(function (it) { return it.id; })), on = new Set();
    for (const c of out.chars) {
      if (!isObj(c.gear)) continue;
      for (const s of GEAR_SLOTS) {
        const id = c.gear[s];
        if (id == null) continue;
        if (!ids.has(id) || on.has(id)) c.gear[s] = null;
        else on.add(id);
      }
    }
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
   * from: the version the text was written as (null when there was none or it is broken), so the
   * caller can keep a save from before version 4 aside before anything is written over it.
   */
  function parseStored(text) {
    if (text == null || text === '') return { save: fresh(), problem: null, from: null };
    let obj;
    try {
      obj = JSON.parse(text);
    } catch (e) {
      return { save: fresh(), problem: 'broken', from: null };
    }
    const from = isObj(obj) && Number.isInteger(obj.v) ? obj.v : null;
    try {
      return { save: migrate(obj), problem: null, from: from };
    } catch (e) {
      return { save: fresh(), problem: e && e.code === 'newer' ? 'newer' : 'broken', from: from };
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

  /** The text of the save file for a save. */
  function encode(save) {
    const bytes = utf8(stringify(save));
    return CODE_PREFIX + '.' + b64url(bytes) + '.' + check8(bytes);
  }

  /**
   * A save file's text back to a save. Spaces and line breaks are ignored.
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

  /** The save that replaces `current` when a save file is loaded: the file's, with the load counts carried over. */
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

  // ---------------------------------------------------------------- characters

  function char(save, id) {
    return save.chars.find(function (c) { return c.id === id && has(Skills.JOBS, c.job); }) || null;
  }

  /** Room for one more character on the desk. */
  function canMake(save) {
    return save.chars.length < MAX_CHARS;
  }

  /** A new character (changes save): a job, a look and a name; Lv 1, an empty tree. null when the desk is full or the job unknown. */
  function makeChar(save, job, look, name) {
    if (!has(Skills.JOBS, job) || !canMake(save)) return null;
    const c = freshChar(save.charSeq++, job, look, name);
    save.chars.push(c);
    return c;
  }

  /**
   * Default names no character on the desk has yet: pool is the game's list (in its language,
   * from i18n.js), compared without case. When every one is taken, the same names with 2, 3, ...
   * after them.
   */
  function freeNames(save, pool) {
    const taken = new Set(save.chars.map(function (c) { return String(c.name || '').toLowerCase(); }));
    const names = (pool || []).map(cleanName).filter(Boolean);
    for (let k = 1; names.length && k < 100; k++) {
      const free = names.map(function (n) { return k === 1 ? n : cleanName(n + k); })
        .filter(function (n) { return n && !taken.has(n.toLowerCase()); });
      if (free.length) return free;
    }
    return [];
  }

  /** Give each character without a name (made before names) the next free default name (changes save). Returns how many it named. */
  function nameMissing(save, pool) {
    let n = 0;
    for (const c of known(save)) {
      if (c.name) continue;
      const free = freeNames(save, pool);
      if (!free.length) break;
      c.name = free[0];
      n++;
    }
    return n;
  }

  /** Delete a character for good (changes save). Its runs stay in the record's totals. */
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
   * A finished run (changes save). r: { day: 'YYYY-MM-DD', char (id), hero (its job), stage (the
   * place; none: Bone Beach), skills, attrs (its stats: its job's start and the points put in),
   * luck, seal, end: win | lose | surrender, time, kills, lv (the run's own level), exp, sp }. lot
   * and order are filled by later steps. A win is a dawn there.
   */
  function recordRun(save, r) {
    const st = save.stats, stage = PLACE_ID.test(r.stage || '') ? r.stage : 'beach';
    save.runs.push({
      n: st.runs + 1, day: r.day, char: r.char == null ? null : r.char, hero: r.hero, stage: stage, skills: clone(r.skills || {}), attrs: clone(r.attrs || {}),
      luck: r.luck, seal: r.seal, lot: null, order: null, end: r.end, time: r.time, kills: r.kills, lv: r.lv,
      exp: count(r.exp), sp: count(r.sp),
    });
    if (save.runs.length > RUNS_KEPT) save.runs.splice(0, save.runs.length - RUNS_KEPT);
    st.runs++;
    if (r.end === 'win') st.wins++;
    if (r.end === 'surrender') st.quits++;
    st.bestTime = Math.max(st.bestTime, count(r.time));
    st.mostKills = Math.max(st.mostKills, count(r.kills));
    st.spGot += count(r.sp);
    if (DAY.test(r.day || '')) st.days[r.day] = (st.days[r.day] || 0) + 1;
    const c = char(save, r.char);
    if (c) {
      c.runs++;
      if (c.fullAt != null) c.afterFull++;
      if (r.end === 'win') c.dawns[stage] = (c.dawns[stage] || 0) + 1;
    }
  }

  /** The place a character went last (its newest run kept), or null before its first run. */
  function lastStage(save, id) {
    for (let i = save.runs.length - 1; i >= 0; i--) {
      const r = save.runs[i];
      if (r && r.char === id) return PLACE_ID.test(r.stage || '') ? r.stage : 'beach';
    }
    return null;
  }

  /** After learning: note the character's run count the first time every open tier is full. */
  function noteFull(save, id) {
    const c = char(save, id);
    if (c && c.fullAt == null && Skills.full(c.job, c.skills)) c.fullAt = c.runs;
  }

  /**
   * The record (戰績) as data: four language-neutral rows that game.js shows with i18n.js: runs,
   * runs that made it to dawn, the longest run (seconds) and the most defeated in one run. The
   * rest of stats (days, learning, taking back, restores) stays in the save, not on screen.
   */
  function statsRows(save) {
    const s = save.stats;
    return [
      { key: 'stats.runs', n: s.runs },
      { key: 'stats.wins', n: s.wins },
      { key: 'stats.best', time: s.bestTime },
      { key: 'stats.most', n: s.mostKills },
    ];
  }

  return {
    KEY: KEY,
    BEFORE_V4_KEY: BEFORE_V4_KEY,
    VERSION: VERSION,
    MAX_CHARS: MAX_CHARS,
    MAX_NAME: MAX_NAME,
    LOOKS: LOOKS,
    RUNS_KEPT: RUNS_KEPT,
    RENAMED: RENAMED,
    CODE_PREFIX: CODE_PREFIX,
    MIGRATIONS: MIGRATIONS,
    fresh: fresh,
    cleanLook: cleanLook,
    cleanName: cleanName,
    migrate: migrate,
    normalize: normalize,
    parseStored: parseStored,
    stringify: stringify,
    encode: encode,
    decode: decode,
    restored: restored,
    known: known,
    char: char,
    canMake: canMake,
    makeChar: makeChar,
    freeNames: freeNames,
    nameMissing: nameMissing,
    deleteChar: deleteChar,
    level: level,
    points: points,
    spare: spare,
    attrPoints: attrPoints,
    attrSpare: attrSpare,
    treeView: treeView,
    award: award,
    recordRun: recordRun,
    lastStage: lastStage,
    noteFull: noteFull,
    statsRows: statsRows,
  };
});
