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
 *   holes  one entry per hole, how many by its rarity (HOLES): null while empty, else the beast whose charm
 *          is in it (CHARMS, plan.md 2.9; a beast this build does not know is kept and adds nothing)
 *   src    where it came from: { how: 'drop', at (local day), char, job, stage, from (the monster
 *          type), run (the save's run number), seal, draw, table }
 *
 * What it reads and changes in the save (save.js keeps the shapes):
 *   items         every piece, worn or not, all characters together
 *   chars[].gear  { hand, body, head }: item ids or null
 *   chars[].pity  { '<stage>.elite': elite draws in a row that left no sack }; none yet = the first one is sure
 *   found         { base: { r } }: r has bit k-1 set once rarity k of that piece was ever got (the
 *                 collection book, roadmap 10; 強化's stamps join the same entry, roadmap 13)
 *   book          (book.js's) which charms are got: a charm goes into a hole once its beast's line has got > 0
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
  //   勒拿   the plane tree at the spring where the hydra grew (保薩尼亞斯 2.37.4), and what 《蛙鼠之戰》's
  //          frogs armed themselves with by their lake: corslets of beet leaves (162), helmets of
  //          snail shells (165): planewood, a beet-leaf corslet, a snail-shell helm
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
    'lerna.sword': { slot: 'hand', job: 'swordsman', stage: 'lerna', look: 'plane' },
    'lerna.bow': { slot: 'hand', job: 'lookout', stage: 'lerna', look: 'planeBow' },
    'lerna.staff': { slot: 'hand', job: 'stargazer', stage: 'lerna', look: 'planeStaff' },
    'lerna.lamp': { slot: 'hand', job: 'lamplighter', stage: 'lerna', look: 'planeLamp' },
    'lerna.corslet': { slot: 'body', stage: 'lerna', look: 'beetleaf' },
    'lerna.helm': { slot: 'head', stage: 'lerna', look: 'snailshell' },
  });

  // Each place: its level and its public loot tables (fair.js LOOT_TABLES).
  const STAGES = deepFreeze({
    beckon: { lv: 1, elite: 'beckon.elite.2', sure: 'beckon.elite.sure.2', boss: 'beckon.boss.2' },
    wayglow: { lv: 2, elite: 'wayglow.elite.1', sure: 'wayglow.elite.sure.1', boss: 'wayglow.boss.1' },
    lerna: { lv: 1, elite: 'lerna.elite.1', sure: 'lerna.elite.sure.1', boss: 'lerna.boss.1' }, // Greece's first place: Beckon Mountain's level
  });

  // What a beast's charm (獸身上的東西, plan.md 2.9) does in a hole of a piece you have on: one simple
  // number from the old book's line (world/facts.md), of three kinds: moving +% (player.speed, as a
  // hat), health back a minute (player.regen) and a small shield that takes hits first and is full
  // again a minute after its first hit (player.shield; GameCore.REGEN_EVERY, SHIELD_BACK). Your person
  // is never knocked back in a run, so 不畏 (「佩之不畏」→ 不被擊退) is a shield for now; 不畏, 不聾, 不惑
  // and 不迷 as such wait for the mountains whose beasts frighten, roar or lead astray. By rarity
  // (Fair.CHARM_RARE: a small beast ★★, the elite ★★★, the boss ★★★★): healing and shield 2, 3, 4,
  // speed 3, 4, 5 (12/12, on the WINRATE seeds of test-sim.mjs). A charm is one of a kind: the book
  // has it or not (a beast that gave its charm draws no more, book.js), it sits in one hole at a time,
  // and it is never used up: pulled out, it is as it was. Every source only adds (plan.md 2.8).
  const CHARMS = deepFreeze({
    whiteear: { stat: 'player.speed', v: 3 },   // 狌狌「食之善走」
    spurpig: { stat: 'player.shield', v: 2 },   // 狸力「見則其縣多土功」: earth heaped into a bank
    oxfin: { stat: 'player.regen', v: 2 },      // 鯥「冬死而夏生，食之無腫疾」
    woodsplit: { stat: 'player.shield', v: 2 }, // 旋龜 (「佩之不聾」 waits for a mountain that roars): its shell
    backeye: { stat: 'player.shield', v: 3 },   // 猼訑「佩之不畏」
    floodmoan: { stat: 'player.regen', v: 4 },  // 長右「見則郡縣大水」: the water rises, and your health with it
    threehead: { stat: 'player.regen', v: 2 },  // 𪁺𩿧「食之無臥」: it never needs to lie down
    gibbon: { stat: 'player.regen', v: 2 },     // 白猿: the book says nothing of it; its hill 「多棪木」, whose fruit is eaten (郭璞)
    clearmind: { stat: 'player.speed', v: 3 },  // 灌灌「佩之不惑」: it goes straight where it means to
    onehorn: { stat: 'player.shield', v: 2 },   // 兕: the book says nothing of it; nothing pushes it
    songstripe: { stat: 'player.speed', v: 4 }, // 鹿蜀「佩之宜子孫」: a horse
    oldglow: { stat: 'player.speed', v: 5 },    // 迷穀「佩之不迷」: never lost, the shortest way
    // 勒拿 (Duet #6 as checked 12/12): Beckon Mountain's mix again, healing 2, speed 1, shield 3
    crumbsnatcher: { stat: 'player.regen', v: 2 }, // 《蛙鼠之戰》35: no loaf escapes it, it is never hungry
    naphare: { stat: 'player.speed', v: 3 },      // 伊索: sure of its speed (the nap stays out of it)
    puffjaw: { stat: 'player.shield', v: 2 },     // 《蛙鼠之戰》60: it hides its body in the water
    sidestep: { stat: 'player.shield', v: 2 },    // 《蛙鼠之戰》300: the spears bent on its back
    karkinos: { stat: 'player.shield', v: 3 },    // 《書庫》2.5.2: it came to the hydra's help
    hydra: { stat: 'player.regen', v: 4 },        // 《書庫》2.5.2: for each head cut off, two grew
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

  /** What the pieces a character has on add, without their charms: stat totals (the stat sheet lists them apart). */
  function pieceTotals(save, c) {
    const out = {}, w = worn(save, c);
    for (const s of SLOTS) {
      const st = w[s] && statOf(w[s]);
      if (st) out[st.stat] = (out[st.stat] || 0) + st.v;
    }
    return out;
  }
  /** What the charms in the holes of what a character has on add: stat totals. */
  function charmTotals(save, c) {
    const out = {};
    for (const type of wornCharms(save, c)) out[CHARMS[type].stat] = (out[CHARMS[type].stat] || 0) + CHARMS[type].v;
    return out;
  }
  /** What a character's gear adds, the charms in its holes with it, as stat totals for GameCore.createGame({ gear }). */
  function gearTotals(save, c) {
    const out = pieceTotals(save, c), ch = charmTotals(save, c);
    for (const k of Object.keys(ch)) out[k] = (out[k] || 0) + ch[k];
    return out;
  }
  /** The stats a piece of gear or a charm can add for a character of this job: what the stat sheet says a number may come from. */
  function canAdd(job) {
    const gear = [], charm = [];
    for (const id of Object.keys(BASES)) {
      const st = statOf({ base: id, rare: 1, lv: 1 });
      if (st && canWear(job, { base: id, rare: 1, lv: 1 }) && gear.indexOf(st.stat) < 0) gear.push(st.stat);
    }
    for (const type of Object.keys(CHARMS)) if (charm.indexOf(CHARMS[type].stat) < 0) charm.push(CHARMS[type].stat);
    return { gear: gear, charm: charm };
  }

  // ---------------------------------------------------------------- holes (plan.md 2.9)

  /** How many holes a piece has: by its rarity (HOLES), 0 for a rarity this build does not know. */
  function holeCount(it) {
    return (it && RARITIES.indexOf(it.rare) >= 0) ? HOLES[it.rare - 1] : 0;
  }
  /** A piece's holes as they show: holeCount entries, each the beast whose charm is in it or null. */
  function holesOf(it) {
    const out = [];
    for (let i = 0; i < holeCount(it); i++) out.push(it.holes && typeof it.holes[i] === 'string' ? it.holes[i] : null);
    return out;
  }
  /** Whether the save has a beast's charm: one this build knows, got in the book (book.js). */
  function hasCharm(save, type) {
    return has(CHARMS, type) && !!save && has(save.book, type) && !!save.book[type] && save.book[type].got > 0;
  }
  /** Where a charm sits: { item, i } (the first hole that holds it), or null when it is in none. */
  function charmAt(save, type) {
    for (const it of save.items || []) {
      const h = holesOf(it), i = h.indexOf(type);
      if (i >= 0) return { item: it, i: i };
    }
    return null;
  }
  /** Every charm the save has, in CHARMS' order (the book's: place by place, as the map's card shows them). */
  function charms(save) {
    return Object.keys(CHARMS).filter(function (type) { return hasCharm(save, type); });
  }
  /** The charms in the holes of what a character has on: each kind once, only one the save has. */
  function wornCharms(save, c) {
    const w = worn(save, c), out = [];
    for (const s of SLOTS) {
      for (const type of w[s] ? holesOf(w[s]) : []) if (type && hasCharm(save, type) && out.indexOf(type) < 0) out.push(type);
    }
    return out;
  }

  /**
   * 插: a charm the save has into hole i of a piece (changes save). It leaves the hole it was in
   * (one charm, one hole), and whatever was in this hole is out, as it was. False when it cannot.
   */
  function insert(save, itemId, i, type) {
    const it = findItem(save, itemId);
    if (!it || !Number.isInteger(i) || i < 0 || i >= holeCount(it) || !hasCharm(save, type)) return false;
    for (const o of save.items) {
      if (!Array.isArray(o.holes)) continue;
      for (let k = 0; k < o.holes.length; k++) if (o.holes[k] === type) o.holes[k] = null;
    }
    while (it.holes.length < holeCount(it)) it.holes.push(null);
    it.holes[i] = type;
    return true;
  }
  /** 拔: hole i of a piece empty again (changes save); the charm is as it was. False when it held nothing. */
  function pull(save, itemId, i) {
    const it = findItem(save, itemId);
    if (!it || !Number.isInteger(i) || i < 0 || i >= holeCount(it) || !Array.isArray(it.holes) || it.holes[i] == null) return false;
    it.holes[i] = null;
    return true;
  }

  /**
   * The empty holes of what a character has on take charms that do nothing now (changes save): one in
   * no hole, or in a piece nobody has on; the rarest first, then CHARMS' order. A charm in what another
   * character has on stays. Called when what you have on changes and when a charm comes (UI-PRINCIPLES
   * 1: what the system can do itself, it does), so a piece you put on takes over the charms of the one
   * it replaced. Returns how many went in.
   */
  function fillHoles(save, charId) {
    const c = charOf(save, charId);
    if (!c) return 0;
    const on = wornIds(save), w = worn(save, c);
    const idle = charms(save).filter(function (type) { const at = charmAt(save, type); return !at || !on.has(at.item.id); })
      .sort(function (a, b) { return (Fair.CHARM_RARE[b] || 0) - (Fair.CHARM_RARE[a] || 0); }); // stable: CHARMS' order within a rarity
    let n = 0;
    for (const s of SLOTS) {
      const it = w[s];
      if (!it) continue;
      holesOf(it).forEach(function (type, i) {
        if (type || !idle.length) return;
        insert(save, it.id, i, idle.shift());
        n++;
      });
    }
    return n;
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
    CHARMS: CHARMS,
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
    pieceTotals: pieceTotals,
    charmTotals: charmTotals,
    gearTotals: gearTotals,
    canAdd: canAdd,
    holeCount: holeCount,
    holesOf: holesOf,
    hasCharm: hasCharm,
    charmAt: charmAt,
    charms: charms,
    wornCharms: wornCharms,
    insert: insert,
    pull: pull,
    fillHoles: fillHoles,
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
