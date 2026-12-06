/*
 * items.js: gear (items.md). Elites and the boss leave a sack; it is opened when the run ends,
 * and what it holds is a piece of gear a character can put on. Pure logic: no DOM and no display
 * text; game.js draws, i18n.js names (eq.<base>, rare.<n>).
 *
 * Browser: plain <script> after fair.js and game-core.js; sets globalThis.Items.
 * Node: require it; it requires ./fair.js and ./game-core.js itself.
 *
 * A piece (made once; only plus and holes change later):
 *   id     32 hex: SHA-256('item|' + the run's seal + '|' + its draw number), so anyone with the
 *          run's seal can work it out again
 *   v      the record's format (ITEM_V)
 *   base   what it is: a key of BASES (its slot, its job for a weapon, its look)
 *   lv     the level of the place it came from (巨骨灘 1, 果實林 2: stages.md, Core.STAGES[id].level on
 *          the stages branch); the place's
 *          pieces are its level's, never a monster's (systems.md)
 *   rare   rarity: 1 普通, 2 精良, 3 稀有, 4 傳說 (gear and cards share these four, systems.md)
 *   plus   強化, 0 until that step (roadmap 13)
 *   holes  one entry per hole, null while empty (a card later, roadmap 12); how many follows the rarity
 *   src    where it came from: { how: 'drop', at (local day), char, job, stage, from (the monster
 *          type), run (the save's run number), seal, draw, table }
 *
 * What it reads and changes in the save (save.js keeps the shapes):
 *   items         every piece, worn or not, all characters together
 *   chars[].gear  { hand, body, head }: item ids or null
 *   chars[].pity  { '<stage>.elite': empty elite sacks in a row }; none yet = the first one is sure
 *   found         { base: { r } }: r has bit k-1 set once rarity k of that piece was ever got (the
 *                 collection book, roadmap 10; 強化's stamps join the same entry, roadmap 13)
 *   stats         gearGot (pieces received), gearWorn (穿上 pressed)
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module && module.exports) {
    module.exports = factory(require('./fair.js'), require('./game-core.js'));
  } else {
    root.Items = factory(root.Fair, root.GameCore);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Fair, Core) {
  'use strict';

  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  function deepFreeze(o) {
    for (const k of Object.keys(o)) if (o[k] && typeof o[k] === 'object') deepFreeze(o[k]);
    return Object.freeze(o);
  }

  const ITEM_V = 1;
  const SLOTS = Object.freeze(['hand', 'body', 'head']);
  const RARITIES = Object.freeze([1, 2, 3, 4]);
  const HOLES = Object.freeze([0, 1, 1, 2]); // by rarity: the rarer, the more (systems.md, 0 to 2)
  const SURE_AFTER = 2; // after this many empty elite sacks in a row, the next one holds a piece
  const BAG_MAX = 200;  // pieces not worn, all characters together; past it the plainest, oldest go

  // What one piece adds, by its level (the highest row not above it) and rarity 1 to 4.
  // hand: the job's own attack +%; body: max HP +; head: move speed +%. Kept small: a quarter more
  // damage is 22 to 42 points of win rate (jobs.md), and levels and skills add to the same sums.
  const STATS = deepFreeze({
    1: { hand: [4, 8, 12, 16], body: [8, 16, 24, 32], head: [2, 4, 6, 8] },
  });
  const SLOT_STAT = Object.freeze({ body: 'player.hp', head: 'player.speed' });

  // Every piece there is. stage: the place it belongs to; job: a weapon's job; from: the monster a
  // signature piece belongs to (the rest drop from any elite or boss of the place); look: how
  // world-art.js draws it on a character. Bases are only ever added: an old one keeps its meaning.
  const BASES = deepFreeze({
    'beach.sword': { slot: 'hand', job: 'pioneer', stage: 'beach', look: 'seaglass' },
    'beach.bow': { slot: 'hand', job: 'lookout', stage: 'beach', look: 'driftwood' },
    'beach.staff': { slot: 'hand', job: 'stargazer', stage: 'beach', look: 'coral' },
    'beach.lamp': { slot: 'hand', job: 'lamplighter', stage: 'beach', look: 'shell' },
    'beach.vest': { slot: 'body', stage: 'beach', look: 'stripe' },
    'beach.hat': { slot: 'head', stage: 'beach', look: 'straw' },
    'serpent.crest': { slot: 'head', stage: 'beach', from: 'serpent', look: 'fincrest' },
    'islandfish.cape': { slot: 'body', stage: 'beach', from: 'islandfish', look: 'seaweed' },
    'islandfish.hat': { slot: 'head', stage: 'beach', from: 'islandfish', look: 'treehat' },
  });

  // Each place: its level and its public loot tables (fair.js LOOT_TABLES).
  const STAGES = deepFreeze({
    beach: { lv: 1, elite: 'beach.elite.1', sure: 'beach.elite.sure.1', boss: 'beach.boss.1' },
  });

  // ---------------------------------------------------------------- pieces

  function weaponStat(job) {
    const h = Core.HEROES.find(function (x) { return x.id === job; });
    return h ? h.weapon + '.dmg' : null;
  }

  /** What a piece adds: { stat, v }, or null for a base this build does not know. */
  function statOf(item) {
    const b = item && BASES[item.base];
    if (!b || RARITIES.indexOf(item.rare) < 0) return null;
    let row = null;
    for (const lv of Object.keys(STATS).map(Number).sort(function (a, c) { return a - c; })) if (lv <= (item.lv || 1)) row = STATS[lv];
    if (!row) return null;
    const stat = b.slot === 'hand' ? weaponStat(b.job) : SLOT_STAT[b.slot];
    return stat ? { stat: stat, v: row[b.slot][item.rare - 1] } : null;
  }

  /** Whether a character of this job can put the piece on: a known base, and a weapon of its own job. */
  function canWear(job, item) {
    const b = item && BASES[item.base];
    return !!b && !!statOf(item) && (b.slot !== 'hand' || b.job === job);
  }

  /** The place's own piece for a slot (a weapon is the job's own). */
  function stageBase(stage, slot, job) {
    for (const id of Object.keys(BASES)) {
      const b = BASES[id];
      if (b.stage === stage && !b.from && b.slot === slot && (slot !== 'hand' || b.job === job)) return id;
    }
    return null;
  }

  /** A loot result ('head.2', 'serpent.crest.3', 'none') as { base, rare }, or null for an empty sack. */
  function resolve(resultId, stage, job) {
    if (resultId === 'none') return null;
    const dot = resultId.lastIndexOf('.');
    const head = resultId.slice(0, dot), rare = Number(resultId.slice(dot + 1));
    const base = SLOTS.indexOf(head) >= 0 ? stageBase(stage, head, job) : head;
    if (!base || !BASES[base] || RARITIES.indexOf(rare) < 0) throw new Error('unknown loot result ' + resultId);
    return { base: base, rare: rare };
  }

  /** A piece from a draw has an id anyone can work out: SHA-256('item|' + seal + '|' + draw), its first 16 bytes. */
  function idFromDraw(commitment, n) {
    return Fair.toHex(Fair.sha256('item|' + String(commitment).toLowerCase() + '|' + n)).slice(0, 32);
  }

  function makeItem(id, base, rare, lv, src) {
    const holes = [];
    for (let i = 0; i < HOLES[rare - 1]; i++) holes.push(null);
    return { id: id, v: ITEM_V, base: base, lv: lv, rare: rare, plus: 0, holes: holes, src: src };
  }

  // ---------------------------------------------------------------- sacks

  /**
   * Open a run's sacks once its seed is shown (pure: changes nothing). ctx: { serverSeed (bytes or
   * hex: it must match the seal), playerSeed, commitment, startN (the run's own draw count), sacks
   * (st.sacks, in the order they fell), stage, job, char, run, at, pity (the character's) }.
   * Each sack is one draw from its public table, numbering on from startN; an elite's sack uses
   * the table without the empty sack when the character has not had one yet, or after SURE_AFTER
   * empty ones in a row. Returns { log: entries of kind 'loot' for the run's record, items, nextDraw, pity }.
   * A place whose gear is not made yet (the Fruit Grove until its set) has no tables: its sacks
   * hold nothing and draw nothing, so the end of a run there never breaks.
   */
  function openSacks(ctx) {
    const stage = ctx.stage || 'beach', T = STAGES[stage];
    if (!T) return { log: [], items: [], nextDraw: ctx.startN, pity: Object.assign({}, ctx.pity || {}) };
    const C = String(ctx.commitment).toLowerCase();
    const S = typeof ctx.serverSeed === 'string' ? Fair.fromHex(ctx.serverSeed) : ctx.serverSeed;
    if (Fair.commit(S) !== C) throw new Error('the server seed does not match the seal');
    const key = stage + '.elite';
    const pity = Object.assign({}, ctx.pity || {});
    const log = [], items = [];
    let n = ctx.startN;
    for (const sack of ctx.sacks || []) {
      const boss = sack.kind === 'boss';
      const table = boss ? T.boss : !has(pity, key) || pity[key] >= SURE_AFTER ? T.sure : T.elite;
      const pool = Fair.LOOT_TABLES[table].map(function (r) { return { id: r.id, label: r.label, category: r.category, w: r.w }; });
      const res = Fair.drawDistinct(S, ctx.playerSeed, n, pool, 1);
      log.push({ n: n, kind: 'loot', table: table, pool: pool, pickedIds: res.pickedIds.slice(), drawNumbers: res.drawNumbers.slice() });
      const got = resolve(res.pickedIds[0], stage, ctx.job);
      if (!boss) pity[key] = got ? 0 : (pity[key] || 0) + 1;
      if (got) {
        items.push(makeItem(idFromDraw(C, n), got.base, got.rare, T.lv, {
          how: 'drop', at: ctx.at, char: ctx.char, job: ctx.job, stage: stage, from: sack.type, run: ctx.run, seal: C, draw: n, table: table,
        }));
      }
      n += 1;
    }
    return { log: log, items: items, nextDraw: n, pity: pity };
  }

  // ---------------------------------------------------------------- the save

  function charOf(save, charId) {
    return (save.chars || []).find(function (c) { return c.id === charId; }) || null;
  }
  function findItem(save, id) {
    return (save.items || []).find(function (it) { return it.id === id; }) || null;
  }
  function wornIds(save) {
    const ids = new Set();
    for (const c of save.chars || []) for (const s of SLOTS) if (c.gear && c.gear[s]) ids.add(c.gear[s]);
    return ids;
  }

  /** What a character has on: { hand, body, head } as pieces or null (a piece it cannot wear counts as nothing). */
  function worn(save, c) {
    const out = { hand: null, body: null, head: null };
    if (!c || !c.gear) return out;
    for (const s of SLOTS) {
      const it = c.gear[s] ? findItem(save, c.gear[s]) : null;
      if (it && BASES[it.base] && BASES[it.base].slot === s && canWear(c.job, it)) out[s] = it;
    }
    return out;
  }

  /** What a character's gear adds, as stat totals for GameCore.createGame({ gear }). */
  function gearTotals(save, c) {
    const out = {}, w = worn(save, c);
    for (const s of SLOTS) {
      const st = w[s] && statOf(w[s]);
      if (st) out[st.stat] = (out[st.stat] || 0) + st.v;
    }
    return out;
  }

  /** How a character looks in its gear: { hand, body, head } look names for world-art.js, or null. */
  function gearLooks(save, c) {
    const w = worn(save, c), out = {};
    for (const s of SLOTS) out[s] = w[s] ? BASES[w[s].base].look : null;
    return out;
  }

  /** A piece against what the character has on in its slot: 1 better, 0 the same, -1 worse (nothing on counts as 0). */
  function compare(save, c, item) {
    const st = statOf(item);
    if (!st || !canWear(c.job, item)) return 0;
    const on = worn(save, c)[BASES[item.base].slot];
    if (on && on.id === item.id) return 0;
    const was = on ? statOf(on).v : 0;
    return st.v > was ? 1 : st.v < was ? -1 : 0;
  }

  // The bag's order of slots: top to bottom on a character (items.md: by slot, then level).
  const BAG_ORDER = Object.freeze(['head', 'body', 'hand']);

  /**
   * The bag: every piece nobody has on, in its order. By slot (BAG_ORDER); then the ones a
   * character of job can put on; then the higher level, the rarer, the more it adds; newest first.
   * A piece this build does not know stays out (it stays in the save).
   */
  function bag(save, job) {
    const on = wornIds(save);
    return (save.items || []).map(function (it, i) { return { it: it, i: i, st: statOf(it) }; })
      .filter(function (x) { return x.st && !on.has(x.it.id); })
      .sort(function (a, b) {
        return BAG_ORDER.indexOf(BASES[a.it.base].slot) - BAG_ORDER.indexOf(BASES[b.it.base].slot) ||
          (canWear(job, b.it) ? 1 : 0) - (canWear(job, a.it) ? 1 : 0) ||
          (b.it.lv || 1) - (a.it.lv || 1) || b.it.rare - a.it.rare || b.st.v - a.st.v || b.i - a.i;
      })
      .map(function (x) { return x.it; });
  }

  /**
   * The bag in rows, as it shows: a row per slot (BAG_ORDER) with the pieces a character of job can
   * put on, then a row per other job (Core.HEROES' order) with the pieces only that job can put on,
   * so another job's weapon reads "for your other character" (12/6: they looked like your own). A
   * row with nothing is left out; each keeps the bag's order. [{ slot, items } or { job, items }]
   */
  function bagRows(save, job) {
    const list = bag(save, job), rows = [];
    const owner = function (it) { return canWear(job, it) ? '' : BASES[it.base].job || ''; };
    BAG_ORDER.forEach(function (s) {
      const items = list.filter(function (it) { return !owner(it) && BASES[it.base].slot === s; });
      if (items.length) rows.push({ slot: s, items: items });
    });
    Core.HEROES.forEach(function (h) {
      const items = list.filter(function (it) { return owner(it) === h.id; });
      if (items.length) rows.push({ job: h.id, items: items });
    });
    return rows;
  }

  /** Whether rarity rare of a piece (its base) was ever got: the collection book's light. */
  function gotRare(save, base, rare) {
    const f = save && save.found && has(save.found, base) ? save.found[base] : null;
    return !!f && (f.r & (1 << (rare - 1))) !== 0;
  }

  /**
   * A run's pieces join the save (changes save): the pieces, the character's new pity count, the
   * collection record. Past BAG_MAX pieces not worn, the plainest and oldest leave. Returns how many left.
   */
  function receive(save, charId, opened) {
    const c = charOf(save, charId);
    if (!c) return 0;
    c.pity = Object.assign({}, opened.pity);
    const ids = new Set(save.items.map(function (it) { return it.id; }));
    for (const it of opened.items) {
      if (ids.has(it.id)) continue;
      ids.add(it.id);
      save.items.push(it);
      const f = save.found[it.base] || (save.found[it.base] = { r: 0 });
      f.r |= 1 << (it.rare - 1);
      save.stats.gearGot++;
    }
    const keep = wornIds(save);
    const loose = save.items.filter(function (it) { return !keep.has(it.id); });
    let extra = loose.length - BAG_MAX;
    if (extra <= 0) return 0;
    const out = loose.map(function (it, i) { return { it: it, i: i }; })
      .sort(function (a, b) { return a.it.rare - b.it.rare || a.i - b.i; }).slice(0, extra);
    const gone = new Set(out.map(function (x) { return x.it.id; }));
    save.items = save.items.filter(function (it) { return !gone.has(it.id); });
    return gone.size;
  }

  /** Put a piece on (changes save): it leaves whoever had it on; the one it replaces stays in the bag. */
  function wear(save, charId, itemId) {
    const c = charOf(save, charId), it = findItem(save, itemId);
    if (!c || !it || !canWear(c.job, it)) return false;
    const slot = BASES[it.base].slot;
    for (const o of save.chars) if (o !== c && o.gear && o.gear[slot] === itemId) o.gear[slot] = null;
    if (c.gear[slot] === itemId) return true;
    c.gear[slot] = itemId;
    save.stats.gearWorn++;
    return true;
  }

  /** 脫下: what the character has on in a slot goes back into the bag. False when nothing is on there. */
  function takeOff(save, charId, slot) {
    const c = charOf(save, charId);
    if (!c || SLOTS.indexOf(slot) < 0 || !c.gear || !c.gear[slot]) return false;
    c.gear[slot] = null;
    return true;
  }

  /** The public odds of a place's sacks, for ⓘ: per sack, its results as { id, base, rare, pct } (base null for an empty sack). */
  function odds(stage, job) {
    const T = STAGES[stage || 'beach'];
    if (!T) return []; // no gear there yet
    return ['elite', 'boss'].map(function (kind) {
      const rows = Fair.LOOT_TABLES[T[kind]], W = rows.reduce(function (a, r) { return a + r.w; }, 0);
      return {
        kind: kind, table: T[kind],
        rows: rows.map(function (r) {
          const got = resolve(r.id, stage || 'beach', job);
          return { id: r.id, base: got ? got.base : null, rare: got ? got.rare : 0, pct: (100 * r.w) / W };
        }),
      };
    });
  }

  return {
    ITEM_V: ITEM_V,
    SLOTS: SLOTS,
    RARITIES: RARITIES,
    HOLES: HOLES,
    SURE_AFTER: SURE_AFTER,
    BAG_MAX: BAG_MAX,
    BAG_ORDER: BAG_ORDER,
    STATS: STATS,
    BASES: BASES,
    STAGES: STAGES,
    statOf: statOf,
    canWear: canWear,
    stageBase: stageBase,
    resolve: resolve,
    idFromDraw: idFromDraw,
    makeItem: makeItem,
    openSacks: openSacks,
    worn: worn,
    gearTotals: gearTotals,
    gearLooks: gearLooks,
    compare: compare,
    bag: bag,
    bagRows: bagRows,
    receive: receive,
    gotRare: gotRare,
    wear: wear,
    takeOff: takeOff,
    odds: odds,
  };
});
