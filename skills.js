/*
 * skills.js: the skill tree. Data and pure logic: no DOM, no storage, no words, no looks.
 *
 * Slots, points and the save use ids only. Names and effects live in i18n.js (skill.* and
 * skillfx.*), icons in game.js's one drawing table, and the number each slot changes in the
 * tables below, so a new job only adds rows here and strings there.
 *
 * The numbers are jobs.md's first-job table (6 slots, the same numbers as before the jobs) plus
 * one skill of each job's own (ACTIVE: a new move in the run, not a bigger number), 7 slots a
 * job; test-skills.mjs checks they still equal it. Skills never touch the odds: no odds table,
 * no weight, no chest. One thing reaches the level-up options, on purpose (7d, 12/6): the job's
 * own move is not there at the start of a run but drawn in it like an attack, a level a card up to
 * its level here (moveCap). Points come from the character's level (growth.md: GROWTH and
 * the functions under "character levels"), or with LEVELS off from each run (POINTS).
 *
 * Stats (素質, ATTRS and the functions under "stats"): four, one per job. A character starts with
 * its job's threshold in its job's stat, each level gives a stat point to put in any of the four,
 * and each point put into the stat of a job it has adds to that job's attack, in one sum with
 * skills and gear (another job's stat waits for that job).
 *
 * Browser: plain <script> before game-core.js; sets globalThis.Skills.  Node: require or import it.
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.Skills = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // The switch for the tree. false: no Skills button in the plaza and runs ignore skills; the
  // characters and their levels stay as they are.
  const ON = true;

  // The switch for character levels (growth.md). true: a character's skill points are its level;
  // false: back to points from each run (POINTS below). A character keeps both counts all the
  // time, so either way round it has what it earned; levels its points no longer cover are taken
  // back, last slot first (fit below).
  const LEVELS = true;

  // Character levels (growth.md, checked by growth-sim.mjs): a beast defeated +1 experience,
  // the boss +1,000 more; a retreat keeps what it defeated. From level L to
  // L + 1 takes base + step x L. Skill points = level x perLevel, stat points = level x
  // attrPerLevel (ATTRS below). Up to cap; experience keeps counting there, so a higher cap later
  // levels up at once.
  const GROWTH = Object.freeze({ perKill: 1, boss: 1000, base: 1000, step: 150, cap: 30, perLevel: 1, attrPerLevel: 1 });

  // Points for each run, when LEVELS is false: survive 2:00 +1, defeat the boss +2 more.
  // A retreat gives nothing.
  const POINTS = Object.freeze({ surviveSec: 120, survive: 1, boss: 2 });

  // Once every open tier is full, at most this many points wait for the next tier.
  const BANK = 10;

  // Only the first tier is open in this step; tiers 2 and 3 come with the steps that open them.
  const TIERS = Object.freeze([
    Object.freeze({ tier: 1, cost: 1, cap: 20 }),
  ]);

  // The slots of the trees. job: the one job a slot belongs to (none: every job has it).
  // need: [[slot, level]] to reach before this slot opens. rec: where Auto-assign stops; one
  // job's recs add up to the tier's cap, so 推薦 with enough points fills it exactly. A
  // prerequisite in the same tier is listed before the slot.
  const SLOTS = Object.freeze([
    { slot: 'whirl', job: 'swordsman', tier: 1, active: true, max: 5, rec: 3, need: [] },
    { slot: 'multi', job: 'lookout', tier: 1, active: true, max: 5, rec: 3, need: [] },
    { slot: 'freeze', job: 'stargazer', tier: 1, active: true, max: 5, rec: 3, need: [] },
    { slot: 'pillar', job: 'lamplighter', tier: 1, active: true, max: 5, rec: 3, need: [] },
    { slot: 'power', tier: 1, kind: 'dmg', max: 5, rec: 5, need: [] },
    { slot: 'area', tier: 1, kind: 'area', max: 5, rec: 2, need: [['power', 2]] },
    { slot: 'speed', tier: 1, kind: 'speed', max: 5, rec: 2, need: [['power', 2]] },
    { slot: 'hp', tier: 1, shared: true, max: 5, rec: 4, need: [] },
    { slot: 'move', tier: 1, shared: true, max: 5, rec: 1, need: [['hp', 2]] },
    { slot: 'pickup', tier: 1, shared: true, max: 5, rec: 3, need: [] },
  ].map(function (s) { s.need = Object.freeze(s.need.map(Object.freeze)); return Object.freeze(s); }));

  // What a slot changes. stat: the number game-core.js changes; per: how much one level adds;
  // unit '%': a percent of the run's own value (multiplied); unit '': added as it is.
  // Shared slots are the same for every job (jobs.md: Heavy Cloak, Travel Light, Cast Net).
  const SHARED = Object.freeze({
    hp: Object.freeze({ stat: 'player.hp', per: 8, unit: '' }),
    move: Object.freeze({ stat: 'player.speed', per: 3, unit: '%' }),
    pickup: Object.freeze({ stat: 'player.pickup', per: 8, unit: '%' }),
  });

  // Each job's own three slots change its own attack only: damage +4%, range +5%, time
  // between attacks -4% a level (jobs.md).
  function ownSlots(attack, area) {
    return Object.freeze({
      power: Object.freeze({ stat: attack + '.dmg', per: 4, unit: '%' }),
      area: Object.freeze({ stat: attack + '.' + area, per: 5, unit: '%' }),
      speed: Object.freeze({ stat: attack + '.cd', per: -4, unit: '%' }),
    });
  }
  const JOBS = Object.freeze({
    swordsman: ownSlots('slash', 'reach'),
    lookout: ownSlots('arrow', 'range'),
    stargazer: ownSlots('star', 'blast'),
    lamplighter: ownSlots('lamp', 'radius'),
  });

  // Each job's own skill: a new move that covers what the job fears (jobs.md), on its own clock.
  // show: the amount players read at each level, the same in every language (the effect's words
  // say what it counts). The other rows are what game-core.js reads at a level (val below); a
  // single number is the same at every level. pct is a percent of the job's attack as it is at
  // that moment (its level, Whetstone and the like, Courage), so the skill grows with the run.
  //   whirl   Swordsman: every cd s, a cut all around (the back too), reach x the sword's reach
  //   multi   Archer: each shot, side more arrows fanned spread radians apart, pct of the arrow
  //   freeze  Mage: every cd s, monsters within r stop for dur s (an elite half as long, the
  //           boss only slowed by bossSlow) and touch no one while they are stopped; its
  //           small hit (pct) leaves the small ones standing in their ice, so they are seen frozen
  //   pillar  Priest: every cd s, light falls on the strongest monster within range that is on
  //           screen with its whole light (r) inside the edges (the boss, then an elite,
  //           then the most health) and hits everything within r of it
  const ACTIVE = Object.freeze({
    whirl: Object.freeze({ show: ['8', '7', '6', '5', '4'], cd: [8, 7, 6, 5, 4], pct: [120, 140, 160, 180, 200], reach: 1.15, push: 120 }),
    multi: Object.freeze({ show: ['1', '2', '3', '4', '5'], side: [1, 2, 3, 4, 5], pct: 25, spread: 0.21 }),
    freeze: Object.freeze({ show: ['9', '8.5', '8', '7.5', '7'], cd: [9, 8.5, 8, 7.5, 7], r: [140, 150, 160, 170, 180], dur: [1, 1.25, 1.5, 1.75, 2], pct: 10, bossSlow: 0.5 }),
    pillar: Object.freeze({ show: ['4', '3.6', '3.2', '2.8', '2.4'], cd: [4, 3.6, 3.2, 2.8, 2.4], pct: [100, 125, 150, 175, 200], r: 50, range: 420 }),
  });

  // Stats (素質, jobs.md "第 11 塊"): four, each the one a job leans on. Every job needs NEED of
  // its own stat (its threshold), and a character starts with exactly that in its job's stat and
  // 0 in the others. Each level gives stat points (GROWTH.attrPerLevel) to put where its player
  // likes; each point put into the stat of a job the character has adds PCT % to the damage of
  // that job's attack (and so to the job's own skill, a percent of that attack), the same sum as
  // the skills and gear. Another job's stat adds nothing until the character has that job: a
  // job's four attacks are all its own (第 11b 塊), so agility never helps a swordsman's sword
  // wave. The start only meets the threshold: it adds nothing. Points come back for free, never
  // below the start.
  const ATTRS = Object.freeze({
    ids: Object.freeze(['str', 'agi', 'int', 'spi']),
    job: Object.freeze({ str: 'swordsman', agi: 'lookout', int: 'stargazer', spi: 'lamplighter' }),
    NEED: 10,
    PCT: 1,
  });

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const tierDef = (tier) => TIERS.find(function (t) { return t.tier === tier; }) || null;

  /**
   * One job's tree in slot order: grid fields plus what each slot changes (stat, per, unit; the
   * job's own skill has active: true and no stat, game-core.js reads it with val). [] for an
   * unknown job.
   */
  function tree(job) {
    if (!has(JOBS, job)) return [];
    return SLOTS.filter(function (s) { return tierDef(s.tier) && (!s.job || s.job === job); }).map(function (s) {
      const d = s.active ? { stat: null, per: 0, unit: '' } : s.shared ? SHARED[s.slot] : JOBS[job][s.slot];
      return {
        slot: s.slot, tier: s.tier, max: s.max, rec: s.rec, need: s.need, shared: !!s.shared, active: !!s.active,
        stat: d.stat, per: d.per, unit: d.unit,
      };
    });
  }

  /** A job's own skill: its slot id, or null. */
  function activeSlot(job) {
    const s = SLOTS.find(function (x) { return x.active && x.job === job; });
    return s ? s.slot : null;
  }

  /**
   * How far cards take the job's own move in a run (7d): its level in these skills, cleaned as a
   * run cleans them; 0 when skills are off or it was never learned (then no move card is drawn).
   * Its first card brings level 1 and each one after a level more, as an attack's do.
   */
  function moveCap(job, levels) {
    const slot = activeSlot(job);
    if (!ON || !slot || !levels) return 0;
    return clean(job, levels)[slot] || 0;
  }

  /** What game-core.js reads for a job's own skill at a level (1 to its max); 0 for anything unknown. */
  function val(slot, key, level) {
    const d = has(ACTIVE, slot) ? ACTIVE[slot] : null;
    if (!d || !has(d, key)) return 0;
    const v = d[key];
    return Array.isArray(v) ? v[Math.max(1, Math.min(v.length, level)) - 1] : v;
  }

  function node(job, slot) {
    return tree(job).find(function (n) { return n.slot === slot; }) || null;
  }

  /** i18n keys: the slot's name (each job names its own three) and its effect ("{v}" is the amount, the same words for every job). */
  function nameKey(job, slot) {
    const s = SLOTS.find(function (x) { return x.slot === slot; });
    return s && s.shared ? 'skill.' + slot : 'skill.' + job + '.' + slot;
  }
  function effectKey(job, slot) {
    return 'skillfx.' + slot;
  }

  const lvOf = (levels, slot) => (levels && has(levels, slot) ? levels[slot] : 0);

  /** Levels learned in one tier. */
  function used(job, levels, tier) {
    let n = 0;
    for (const nd of tree(job)) if (nd.tier === tier) n += lvOf(levels, nd.slot);
    return n;
  }

  function needMet(nd, levels) {
    return nd.need.every(function (p) { return lvOf(levels, p[0]) >= p[1]; });
  }

  /**
   * A valid copy of any levels object: known slots of open tiers only, whole levels from
   * 1 to the slot's max, prerequisites met and each tier within its cap. Slots are taken in
   * table order, so the result never depends on the key order of the input.
   */
  function clean(job, levels) {
    const out = {};
    const src = levels && typeof levels === 'object' ? levels : {};
    for (const nd of tree(job)) {
      let lv = has(src, nd.slot) ? Number(src[nd.slot]) : 0;
      if (!Number.isInteger(lv) || lv <= 0) continue;
      if (!needMet(nd, out)) continue;
      lv = Math.min(lv, nd.max, tierDef(nd.tier).cap - used(job, out, nd.tier));
      if (lv > 0) out[nd.slot] = lv;
    }
    return out;
  }

  function sameLevels(a, b) {
    const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    return ka.length === kb.length && ka.every(function (k, i) { return k === kb[i] && a[k] === b[k]; });
  }

  // h below is a character's tree as save.js hands it out: { sp: points not spent, skills }.
  // The functions that change it say so; everything else only reads.

  /** Why one more level of slot cannot be learned now: null (it can), or max | need | cap | points | unknown. */
  function learnBlock(job, h, slot) {
    const nd = node(job, slot);
    if (!nd) return 'unknown';
    if (lvOf(h.skills, slot) >= nd.max) return 'max';
    if (!needMet(nd, h.skills)) return 'need';
    const t = tierDef(nd.tier);
    if (used(job, h.skills, nd.tier) >= t.cap) return 'cap';
    if (h.sp < t.cost) return 'points';
    return null;
  }

  /** Learn one level (changes h). Returns true when it did. */
  function learn(job, h, slot) {
    if (learnBlock(job, h, slot) !== null) return false;
    h.skills[slot] = lvOf(h.skills, slot) + 1;
    h.sp -= tierDef(node(job, slot).tier).cost;
    return true;
  }

  /** Slots that need this one at its current level, so they must be taken back first. */
  function unlearnBlockers(job, levels, slot) {
    const lv = lvOf(levels, slot);
    if (lv <= 0) return [];
    return tree(job).filter(function (m) {
      return lvOf(levels, m.slot) > 0 && m.need.some(function (p) { return p[0] === slot && p[1] > lv - 1; });
    }).map(function (m) { return m.slot; });
  }

  /** Take one level back for free (changes h). Returns true when it did. */
  function unlearn(job, h, slot) {
    const nd = node(job, slot);
    const lv = lvOf(h.skills, slot);
    if (!nd || lv <= 0 || unlearnBlockers(job, h.skills, slot).length) return false;
    if (lv === 1) delete h.skills[slot];
    else h.skills[slot] = lv - 1;
    h.sp += tierDef(nd.tier).cost;
    return true;
  }

  /** Take every level back for free (changes h). Returns the points given back. */
  function resetAll(job, h) {
    let back = 0;
    for (const nd of tree(job)) back += lvOf(h.skills, nd.slot) * tierDef(nd.tier).cost;
    h.skills = {};
    h.sp += back;
    return back;
  }

  /**
   * Auto-assign (changes h), as in the design's script: in table order, one level per slot
   * per round, up to each slot's rec; a slot whose prerequisite is not met yet waits for the
   * next round; stops when the points run out or the tier is full. Returns levels added.
   */
  function autoAssign(job, h) {
    let added = 0;
    for (const t of TIERS) {
      const nodes = tree(job).filter(function (nd) { return nd.tier === t.tier; });
      let u = used(job, h.skills, t.tier);
      for (let changed = true; changed;) {
        changed = false;
        for (const nd of nodes) {
          const cur = lvOf(h.skills, nd.slot);
          if (cur >= nd.rec || u >= t.cap || h.sp < t.cost || !needMet(nd, h.skills)) continue;
          h.skills[nd.slot] = cur + 1;
          h.sp -= t.cost;
          u++;
          added++;
          changed = true;
        }
      }
    }
    return added;
  }

  /** What Auto-assign would add, without changing h. */
  function autoPreview(job, h) {
    const copy = { sp: h.sp, skills: Object.assign({}, h.skills) };
    return autoAssign(job, copy);
  }

  /** Points still needed to fill every open tier. */
  function room(job, levels) {
    let r = 0;
    for (const t of TIERS) r += Math.max(0, t.cap - used(job, levels, t.tier)) * t.cost;
    return r;
  }

  /** Every open tier is full. */
  function full(job, levels) {
    return room(job, levels) === 0;
  }

  /** Something can be learned right now (what the number on the plaza's tree means). */
  function canLearnAny(job, h) {
    return tree(job).some(function (nd) { return learnBlock(job, h, nd.slot) === null; });
  }

  /** Points a finished run earns. endReason: boss | hp | surrender; endTime in seconds. */
  function pointsForRun(endReason, endTime) {
    if (endReason !== 'boss' && endReason !== 'hp') return { survive: 0, boss: 0, total: 0 };
    const survive = endTime >= POINTS.surviveSec ? POINTS.survive : 0;
    const boss = endReason === 'boss' ? POINTS.boss : 0;
    return { survive: survive, boss: boss, total: survive + boss };
  }

  /**
   * Add earned points to h.sp (changes h), never past "what fills every open tier + BANK".
   * Returns the points actually added (0 once the bank is full).
   */
  function award(job, h, earned) {
    const limit = room(job, h.skills) + BANK;
    const before = h.sp;
    if (earned > 0 && h.sp < limit) h.sp = Math.min(limit, h.sp + earned);
    return h.sp - before;
  }

  // ---------------------------------------------------------------- character levels

  /** Experience from level L to L + 1. */
  function expToNext(level) {
    return GROWTH.base + GROWTH.step * level;
  }

  /** Experience a character has when it reaches a level (level 1 starts at 0). */
  function expAt(level) {
    let e = 0;
    for (let L = 1; L < Math.min(level, GROWTH.cap); L++) e += expToNext(L);
    return e;
  }

  /** The level for an amount of experience, up to the cap. */
  function levelOf(exp) {
    let L = 1, need = expToNext(1), have = Number(exp) || 0;
    while (L < GROWTH.cap && have >= need) {
      have -= need;
      L++;
      need = expToNext(L);
    }
    return L;
  }

  /** How far into its level a character is, 0 to 1 (1 at the cap). */
  function levelFrac(exp) {
    const L = levelOf(exp);
    if (L >= GROWTH.cap) return 1;
    return Math.max(0, Math.min(1, ((Number(exp) || 0) - expAt(L)) / expToNext(L)));
  }

  /** Experience a finished run gives: every beast defeated, and the boss's bonus on a win. */
  function runExp(kills, endReason) {
    const k = Number.isFinite(kills) && kills > 0 ? Math.floor(kills) : 0;
    return k * GROWTH.perKill + (endReason === 'boss' ? GROWTH.boss : 0);
  }

  /** Skill points a level gives, all told. */
  function levelPoints(level) {
    return level * GROWTH.perLevel;
  }

  /** Stat points a level gives, all told. */
  function attrPoints(level) {
    return level * GROWTH.attrPerLevel;
  }

  /** The level that gives at least this many skill points (a save from before levels). */
  function levelForPoints(points) {
    return Math.max(1, Math.min(GROWTH.cap, Math.ceil(points / GROWTH.perLevel)));
  }

  /** Points the learned levels cost. */
  function spent(job, levels) {
    let n = 0;
    for (const t of TIERS) n += used(job, levels, t.tier) * t.cost;
    return n;
  }

  /** The most points earned run by run can reach: every open tier full, plus the bank. */
  function pointsMax() {
    let n = BANK;
    for (const t of TIERS) n += t.cap * t.cost;
    return n;
  }

  /**
   * A copy of levels that costs at most `points`: levels are taken back one at a time, from the
   * last slot in table order that nothing still needs (a need comes before what needs it).
   */
  function fit(job, levels, points) {
    const out = clean(job, levels), nodes = tree(job);
    let cost = spent(job, out);
    while (cost > points) {
      let nd = null;
      for (let i = nodes.length - 1; i >= 0 && !nd; i--) {
        if (lvOf(out, nodes[i].slot) > 0 && !unlearnBlockers(job, out, nodes[i].slot).length) nd = nodes[i];
      }
      if (!nd) break;
      if (out[nd.slot] === 1) delete out[nd.slot];
      else out[nd.slot]--;
      cost -= tierDef(nd.tier).cost;
    }
    return out;
  }

  /** The amount a slot gives at a level (per x level, rounded to 2 decimals). */
  function amount(nd, level) {
    return Math.round(nd.per * level * 100) / 100;
  }

  /**
   * The amount as players read it, the same in every language: '+4%', '-8%', '+16'; '0%' or '0' at
   * level 0. A job's own skill: its show row ('8' seconds, '2' arrows), '0' at level 0.
   */
  function amountText(nd, level) {
    if (nd.active) return level > 0 ? ACTIVE[nd.slot].show[Math.min(level, nd.max) - 1] : '0';
    const a = amount(nd, level);
    if (a === 0) return '0' + nd.unit;
    return (a > 0 ? '+' : '-') + String(Math.abs(a)) + nd.unit;
  }

  /** Total change per stat for a set of levels (cleaned first). game-core.js turns these into multipliers. */
  function statTotals(job, levels) {
    const lv = clean(job, levels);
    const out = {};
    for (const nd of tree(job)) {
      const k = lvOf(lv, nd.slot);
      if (k > 0 && nd.stat) out[nd.stat] = Math.round(((out[nd.stat] || 0) + nd.per * k) * 100) / 100;
    }
    return out;
  }

  // ---------------------------------------------------------------- stats (素質)

  /** The stat a job leans on, or null. */
  function attrOf(job) {
    return ATTRS.ids.find(function (id) { return ATTRS.job[id] === job; }) || null;
  }

  /** What a character of this job starts with: NEED in its own stat, 0 in the others. */
  function attrStart(job) {
    const out = {};
    for (const id of ATTRS.ids) out[id] = ATTRS.job[id] === job ? ATTRS.NEED : 0;
    return out;
  }

  /** Points put into stats as they are kept: known stats only, whole points above 0, in table order. */
  function cleanAttrs(put) {
    const out = {};
    const src = put && typeof put === 'object' ? put : {};
    for (const id of ATTRS.ids) {
      const n = has(src, id) ? Number(src[id]) : 0;
      if (Number.isInteger(n) && n > 0) out[id] = n;
    }
    return out;
  }

  /** Points put into stats, all told. */
  function attrSpent(put) {
    const p = cleanAttrs(put);
    let n = 0;
    for (const id of ATTRS.ids) n += p[id] || 0;
    return n;
  }

  /** A copy of put that costs at most `points`: points come back from the last stat in table order first. */
  function fitAttrs(put, points) {
    const out = cleanAttrs(put);
    let over = attrSpent(out) - Math.max(0, Math.floor(Number(points) || 0));
    for (let i = ATTRS.ids.length - 1; i >= 0 && over > 0; i--) {
      const id = ATTRS.ids[i], take = Math.min(over, out[id] || 0);
      if (!take) continue;
      if (out[id] === take) delete out[id];
      else out[id] -= take;
      over -= take;
    }
    return out;
  }

  /** A character's stats: its job's start plus the points put in. */
  function attrValues(job, put) {
    const out = attrStart(job), p = cleanAttrs(put);
    for (const id of ATTRS.ids) out[id] += p[id] || 0;
    return out;
  }

  // s below is a character's stats as save.js hands them out: { ap: points not put in yet, put: points put in }.

  /** One more point into a stat (changes s). Returns true when it did. */
  function attrUp(s, id) {
    if (ATTRS.ids.indexOf(id) === -1 || !(s.ap >= 1)) return false;
    s.put[id] = (s.put[id] || 0) + 1;
    s.ap -= 1;
    return true;
  }

  /** One point back out of a stat, for free (changes s); never below the start. Returns true when it did. */
  function attrDown(s, id) {
    if (!(s.put[id] > 0)) return false;
    if (s.put[id] === 1) delete s.put[id];
    else s.put[id] -= 1;
    s.ap += 1;
    return true;
  }

  /** 推薦 for stats (changes s): every point left into the job's own stat. Returns the points put in. */
  function attrAuto(job, s) {
    const id = attrOf(job), n = Math.floor(s.ap);
    if (!id || n <= 0) return 0;
    s.put[id] = (s.put[id] || 0) + n;
    s.ap -= n;
    return n;
  }

  /** Every point back out (changes s). Returns the points given back. */
  function attrReset(s) {
    const back = attrSpent(s.put);
    s.put = {};
    s.ap += back;
    return back;
  }

  /**
   * What the points put in add, per stat id of game-core.js ('slash.dmg': % and so on), for a
   * character of these jobs (one job id, or a list). Only the stat of a job it has counts: a
   * job's attacks are its own (jobs.md 第 11b 塊), so another job's stat waits for that job.
   */
  function attrTotals(jobs, put) {
    const p = cleanAttrs(put), out = {}, mine = [].concat(jobs || []);
    for (const id of ATTRS.ids) {
      if (!p[id] || mine.indexOf(ATTRS.job[id]) === -1) continue;
      const k = JOBS[ATTRS.job[id]].power.stat;
      out[k] = Math.round(((out[k] || 0) + p[id] * ATTRS.PCT) * 100) / 100;
    }
    return out;
  }

  /**
   * What one point of a stat adds for a character of this job: { stat, pct } (attrTotals' own
   * sum), or null when it adds nothing for that job (another job's stat waits for that job), so a
   * screen can say so before a point goes in.
   */
  function attrEffect(job, id) {
    if (ATTRS.ids.indexOf(id) === -1) return null;
    const one = {};
    one[id] = 1;
    const tot = attrTotals(job, one), k = Object.keys(tot)[0];
    return k ? { stat: k, pct: tot[k] } : null;
  }

  /**
   * Where each slot sits on screen: col is its depth inside its tier (0 when it needs nothing
   * from the same tier), row follows the table with children right after their parent.
   * link: how the line from the parent looks (only | first | mid | last), null for a root.
   */
  function layout(job, tier) {
    const nodes = tree(job).filter(function (nd) { return nd.tier === tier; });
    const parentOf = {};
    for (const nd of nodes) {
      const p = nd.need.find(function (q) { return nodes.some(function (m) { return m.slot === q[0]; }); });
      parentOf[nd.slot] = p ? p[0] : null;
    }
    const kids = function (slot) { return nodes.filter(function (nd) { return parentOf[nd.slot] === slot; }); };
    const out = [];
    let row = 0;
    function place(nd, col, link) {
      out.push({ slot: nd.slot, col: col, row: row, link: link });
      const ks = kids(nd.slot);
      if (!ks.length) { row++; return; }
      ks.forEach(function (k, i) {
        place(k, col + 1, ks.length === 1 ? 'only' : i === 0 ? 'first' : i === ks.length - 1 ? 'last' : 'mid');
      });
    }
    for (const nd of nodes) if (!parentOf[nd.slot]) place(nd, 0, null);
    return out;
  }

  return {
    ON: ON,
    LEVELS: LEVELS,
    GROWTH: GROWTH,
    POINTS: POINTS,
    BANK: BANK,
    TIERS: TIERS,
    SLOTS: SLOTS,
    SHARED: SHARED,
    JOBS: JOBS,
    ACTIVE: ACTIVE,
    ATTRS: ATTRS,
    tree: tree,
    activeSlot: activeSlot,
    moveCap: moveCap,
    val: val,
    node: node,
    nameKey: nameKey,
    effectKey: effectKey,
    used: used,
    needMet: needMet,
    clean: clean,
    sameLevels: sameLevels,
    learnBlock: learnBlock,
    learn: learn,
    unlearnBlockers: unlearnBlockers,
    unlearn: unlearn,
    resetAll: resetAll,
    autoAssign: autoAssign,
    autoPreview: autoPreview,
    room: room,
    full: full,
    canLearnAny: canLearnAny,
    pointsForRun: pointsForRun,
    award: award,
    expToNext: expToNext,
    expAt: expAt,
    levelOf: levelOf,
    levelFrac: levelFrac,
    runExp: runExp,
    levelPoints: levelPoints,
    attrPoints: attrPoints,
    levelForPoints: levelForPoints,
    spent: spent,
    pointsMax: pointsMax,
    fit: fit,
    amount: amount,
    amountText: amountText,
    statTotals: statTotals,
    attrOf: attrOf,
    attrStart: attrStart,
    cleanAttrs: cleanAttrs,
    attrSpent: attrSpent,
    fitAttrs: fitAttrs,
    attrValues: attrValues,
    attrUp: attrUp,
    attrDown: attrDown,
    attrAuto: attrAuto,
    attrReset: attrReset,
    attrTotals: attrTotals,
    attrEffect: attrEffect,
    layout: layout,
  };
});
