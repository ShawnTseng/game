/*
 * items.js: gear (plan.md 2.8). Elites may leave a sack and the boss always does, drawn the moment it
 * falls (game-core.js dropSack, from the tables lootRules names), so it shows its rarity at once:
 * six coins flip over it, and how many land face up is its stars (coins). It is turned over when
 * the run ends, and what it holds is a piece of gear a character can put on. Pure logic: no DOM and
 * no display text; game.js draws, i18n.js names (eq.<base>, rare.<n>).
 *
 * Browser: plain <script> after fair.js and game-core.js; sets globalThis.Items.
 * Node: require it; it requires ./fair.js and ./game-core.js itself.
 *
 * A piece (made once; only plus and holes change later):
 *   id     32 hex: SHA-256('item|' + the run's seal + '|' + its draw), so anyone with the run's
 *          seal can work it out again (draw: 'sack.k', the sacks' own line, Fair.drawSack; a
 *          number for the pieces of 12/6, drawn after the run)
 *   v      the record's format (ITEM_V)
 *   base   what it is: a key of BASES (its slot, its job for a weapon, its look)
 *   lv     the level of the place it came from (STAGES[stage].lv, Core.STAGES' level: the first
 *          mountain 1, the next one 2); the place's pieces are its level's, never a monster's (plan.md 2.8)
 *   rare   rarity: 1 普通, 2 精良, 3 稀有, 4 傳說 (everything that drops shares these four, plan.md 2.10)
 *   plus   強化, 0 until that step
 *   holes  one entry per hole, null while empty (a beast's charm goes in later, plan.md 2.9); how many follows the rarity
 *   src    where it came from: { how: 'drop', at (local day), char, job, stage, from (the monster
 *          type), run (the save's run number), seal, draw, table }
 *
 * What it reads and changes in the save (save.js keeps the shapes):
 *   items         every piece, worn or not, all characters together
 *   chars[].gear  { hand, body, head }: item ids or null
 *   chars[].pity  { '<stage>.elite': elite draws in a row that left no sack }; none yet = the first one is sure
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
  const HOLES = Object.freeze([0, 1, 1, 2]); // by rarity: the rarer, the more (plan.md 2.9, 0 to 2)
  const SURE_AFTER = 2; // after this many elite draws in a row that left no sack, the next one leaves one
  const BAG_MAX = 200;  // pieces not worn, all characters together; past it the plainest, oldest go

  // What one piece adds, by its level (the highest row not above it) and rarity 1 to 4.
  // hand: the job's own attack +%; body: max HP +; head: move speed +%. Kept small: a quarter more
  // damage is 22 to 42 points of win rate (jobs.md), and levels and skills add to the same sums.
  // Each level up the map adds half of the first one's (plan.md 2.8 gives the first; the next place
  // is about 1.3 times as hard and gives 1.49 times the experience, so its set is 1.5 times as strong).
  const STATS = deepFreeze({
    1: { hand: [4, 8, 12, 16], body: [8, 16, 24, 32], head: [2, 4, 6, 8] },
    2: { hand: [6, 12, 18, 24], body: [12, 24, 36, 48], head: [3, 6, 9, 12] },
  });
  const SLOT_STAT = Object.freeze({ body: 'player.hp', head: 'player.speed' });

  // Every piece there is: one set a place, named for what the old book says its mountain has plenty of
  // (plan.md 2.8: gear goes by the place's level, never by a monster; a beast carries only its charm).
  // The weapon is of the place's wood, the hat of its metal, the clothes of what grows there:
  //   招搖山 「多桂，多金玉」, 祝餘 grows there: cassia wood, a gold-and-jade circlet, a 祝餘 grass cloak
  //   迷穀林 堂庭山「多棪木」, 杻陽山「其陽多赤金」, 迷穀「其狀如榖而黑理」 (榖's bark is made into
  //          cloth): redapple wood (棪's fruit is like an apple, but red), a red-gold crown, a barkcloth coat
  // stage: the place it belongs to; job: a weapon's job; look: how world-art.js and pixel-art.js draw
  // it on a character (and by itself). Bases are only ever added: an old one keeps its meaning (from
  // block 4 on: gear was off in this world until then, so no save holds the names it replaced).
  const BASES = deepFreeze({
    'beckon.sword': { slot: 'hand', job: 'swordsman', stage: 'beckon', look: 'cassia' },
    'beckon.bow': { slot: 'hand', job: 'lookout', stage: 'beckon', look: 'cassiaBow' },
    'beckon.staff': { slot: 'hand', job: 'stargazer', stage: 'beckon', look: 'cassiaStaff' },
    'beckon.lamp': { slot: 'hand', job: 'lamplighter', stage: 'beckon', look: 'cassiaLamp' },
    'beckon.cloak': { slot: 'body', stage: 'beckon', look: 'grasscloak' },
    'beckon.circlet': { slot: 'head', stage: 'beckon', look: 'goldjade' },
    'wayglow.sword': { slot: 'hand', job: 'swordsman', stage: 'wayglow', look: 'apple' },
    'wayglow.bow': { slot: 'hand', job: 'lookout', stage: 'wayglow', look: 'appleBow' },
    'wayglow.staff': { slot: 'hand', job: 'stargazer', stage: 'wayglow', look: 'appleStaff' },
    'wayglow.lamp': { slot: 'hand', job: 'lamplighter', stage: 'wayglow', look: 'appleLamp' },
    'wayglow.coat': { slot: 'body', stage: 'wayglow', look: 'barkcloth' },
    'wayglow.crown': { slot: 'head', stage: 'wayglow', look: 'redgold' },
  });

  // Each place: its level and its public loot tables (fair.js LOOT_TABLES).
  const STAGES = deepFreeze({
    beckon: { lv: 1, elite: 'beckon.elite.2', sure: 'beckon.elite.sure.2', boss: 'beckon.boss.2' },
    wayglow: { lv: 2, elite: 'wayglow.elite.1', sure: 'wayglow.elite.sure.1', boss: 'wayglow.boss.1' },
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
      if (b.stage === stage && b.slot === slot && (slot !== 'hand' || b.job === job)) return id;
    }
    return null;
  }

  /** A loot result ('head.2', 'none') as { base, rare }: the place's piece for that slot (a weapon the job's own); null for 'none' (no sack fell). */
  function resolve(resultId, stage, job) {
    if (resultId === 'none') return null;
    const dot = resultId.lastIndexOf('.');
    const slot = resultId.slice(0, dot), rare = Number(resultId.slice(dot + 1));
    const base = SLOTS.indexOf(slot) >= 0 ? stageBase(stage, slot, job) : null;
    if (!base || RARITIES.indexOf(rare) < 0) throw new Error('unknown loot result ' + resultId);
    return { base: base, rare: rare };
  }

  // The six coins over a sack as it falls (plan.md 2.8, 2.10): face up 0 to 3 is 普通, 4 精良, 5 稀有,
  // 6 傳說, and the loot tables weigh each rarity as six fair coins do (fair.js coinRows: 42, 15, 6, 1
  // in 64). The sack's draw gives the rarity; which coins show face up is one of the ways six coins
  // can land for it, picked evenly from the run's seal and the sack's number (looks only: the draw
  // itself is fair.js's, checked after the run), so the coins land as six real coins would.
  const COIN_SETS = (function () {
    const out = { 1: [], 2: [], 3: [], 4: [] };
    for (let m = 0; m < 64; m++) {
      let up = 0;
      for (let b = m; b; b >>= 1) up += b & 1;
      out[up <= 3 ? 1 : up - 2].push(m);
    }
    return out;
  })();
  /** The coins over the run's k-th sack of rarity rare: six bits, bit i set when coin i lands face up. */
  function coins(commitment, k, rare) {
    const set = COIN_SETS[rare];
    if (!set) return 0;
    const h = Fair.sha256('coins|' + String(commitment).toLowerCase() + '|sack.' + k);
    return set[(((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0) % set.length];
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
   * The sack rules for a run (GameCore.createGame({ loot })): the place's tables and the
   * character's count of elite draws in a row that left no sack (null: none yet, so its
   * first one is sure). null where the place has no gear yet (the next mountain until its set):
   * there no sack falls and nothing is drawn, so a run there ends as before.
   */
  function lootRules(stage, pity) {
    const id = stage || 'beckon', T = STAGES[id], key = id + '.elite';
    if (!T) return null;
    return { boss: T.boss, elite: T.elite, sure: T.sure, streak: has(pity, key) ? pity[key] : null, sureAfter: SURE_AFTER };
  }

  /**
   * A run's pieces once it ends (pure: changes nothing). Every sack was drawn as it fell
   * (GameCore.dropSack); here each becomes its piece. ctx: { commitment (the run's seal), sacks
   * (st.sacks), stage, job, char, run, at, pity (the character's), streak (st.loot.streak, the
   * count after the run; null leaves it as it was) }. Returns { items, pity }.
   */
  function openSacks(ctx) {
    const stage = ctx.stage || 'beckon', T = STAGES[stage];
    const pity = Object.assign({}, ctx.pity || {});
    if (!T) return { items: [], pity: pity };
    if (ctx.streak != null) pity[stage + '.elite'] = ctx.streak;
    const C = String(ctx.commitment).toLowerCase();
    const items = [];
    for (const sack of ctx.sacks || []) {
      const got = resolve(sack.id, stage, ctx.job);
      if (!got) continue;
      const draw = Fair.sackDraw(sack.k);
      items.push(makeItem(idFromDraw(C, draw), got.base, got.rare, T.lv, {
        how: 'drop', at: ctx.at, char: ctx.char, job: ctx.job, stage: stage, from: sack.type, run: ctx.run, seal: C, draw: draw, table: sack.table,
      }));
    }
    return { items: items, pity: pity };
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

  // The bag's order of slots: top to bottom on a character (plan.md 2.8: by slot, then level).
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
    const T = STAGES[stage || 'beckon'];
    if (!T) return []; // no gear there yet
    return ['elite', 'boss'].map(function (kind) {
      const rows = Fair.LOOT_TABLES[T[kind]], W = rows.reduce(function (a, r) { return a + r.w; }, 0);
      return {
        kind: kind, table: T[kind],
        rows: rows.map(function (r) {
          const got = resolve(r.id, stage || 'beckon', job);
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
    coins: coins,
    idFromDraw: idFromDraw,
    makeItem: makeItem,
    lootRules: lootRules,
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
