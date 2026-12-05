/*
 * skills.js: the skill tree. Data and pure logic: no DOM, no storage, no words.
 *
 * Slots, points and the save use ids only. Names and effects live in i18n.js
 * (skill.* and skillfx.*), icons and the number each slot changes live in the tables
 * below, so a new hero or job only adds rows here and strings there.
 *
 * The numbers come from TABLES.skills in v1-progression-sim.mjs (the design's script);
 * test-skills.mjs checks they still equal the tables that script prints.
 * Skills never touch a draw: no odds table, no level-up options, no crate.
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

  // The switch for this step. false: the plaza has no tree, runs ignore skills, and the
  // save is neither read nor written (whatever is stored stays as it is).
  const ON = true;

  // Points for the hero of the run: survive 2:00 +1, defeat the Mothership +2 more.
  // A run ended early with 🏳 gives nothing.
  const POINTS = Object.freeze({ surviveSec: 120, survive: 1, boss: 2 });

  // Once every open tier is full, at most this many points wait for the next tier.
  const BANK = 10;

  // Only the first tier is open in this step; tiers 2 and 3 come with the steps that open them.
  const TIERS = Object.freeze([
    Object.freeze({ tier: 1, cost: 1, cap: 20 }),
  ]);

  // The slots every job shares. need: [[slot, level]] to reach before this slot opens.
  // rec: where Auto-assign stops. A prerequisite in the same tier is listed before the slot.
  const SLOTS = Object.freeze([
    { slot: 'power', tier: 1, kind: 'dmg', max: 5, rec: 5, need: [] },
    { slot: 'area', tier: 1, kind: 'area', max: 5, rec: 3, need: [['power', 2]] },
    { slot: 'speed', tier: 1, kind: 'speed', max: 5, rec: 3, need: [['power', 2]] },
    { slot: 'hp', tier: 1, shared: true, max: 5, rec: 4, need: [] },
    { slot: 'move', tier: 1, shared: true, max: 5, rec: 2, need: [['hp', 2]] },
    { slot: 'pickup', tier: 1, shared: true, max: 5, rec: 3, need: [] },
  ].map(function (s) { s.need = Object.freeze(s.need.map(Object.freeze)); return Object.freeze(s); }));

  // What a slot changes. stat: the number game-core.js changes; per: how much one level adds;
  // unit '%': a percent of the run's own value (multiplied); unit '': added as it is.
  // Shared slots are the same for every job.
  const SHARED = Object.freeze({
    hp: Object.freeze({ icon: '💗', stat: 'player.hp', per: 8, unit: '' }),
    move: Object.freeze({ icon: '👟', stat: 'player.speed', per: 3, unit: '%' }),
    pickup: Object.freeze({ icon: '🧲', stat: 'player.pickup', per: 8, unit: '%' }),
  });

  // The other slots, per job. For now each hero is its own job (the design's examples).
  const JOBS = Object.freeze({
    blade: Object.freeze({
      power: Object.freeze({ icon: '🗡️', stat: 'knife.dmg', per: 4, unit: '%' }),
      area: Object.freeze({ icon: '⭕', stat: 'knife.radius', per: 5, unit: '%' }),
      speed: Object.freeze({ icon: '⏩', stat: 'knife.spin', per: 5, unit: '%' }),
    }),
    rocketeer: Object.freeze({
      power: Object.freeze({ icon: '🗡️', stat: 'rocket.dmg', per: 4, unit: '%' }),
      area: Object.freeze({ icon: '⭕', stat: 'rocket.blast', per: 5, unit: '%' }),
      speed: Object.freeze({ icon: '⏩', stat: 'rocket.cd', per: -4, unit: '%' }),
    }),
    crisp: Object.freeze({
      power: Object.freeze({ icon: '🗡️', stat: 'sonic.dmg', per: 4, unit: '%' }),
      area: Object.freeze({ icon: '⭕', stat: 'sonic.radius', per: 5, unit: '%' }),
      speed: Object.freeze({ icon: '⏩', stat: 'sonic.cd', per: -4, unit: '%' }),
    }),
  });

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const tierDef = (tier) => TIERS.find(function (t) { return t.tier === tier; }) || null;

  /** One job's tree in slot order: grid fields plus what each slot changes. [] for an unknown job. */
  function tree(job) {
    if (!has(JOBS, job)) return [];
    return SLOTS.filter(function (s) { return tierDef(s.tier); }).map(function (s) {
      const d = s.shared ? SHARED[s.slot] : JOBS[job][s.slot];
      return {
        slot: s.slot, tier: s.tier, max: s.max, rec: s.rec, need: s.need, shared: !!s.shared,
        icon: d.icon, stat: d.stat, per: d.per, unit: d.unit,
      };
    });
  }

  function node(job, slot) {
    return tree(job).find(function (n) { return n.slot === slot; }) || null;
  }

  /** i18n keys: the slot's name and its effect template ("{v}" is the amount). */
  function nameKey(job, slot) {
    const s = SLOTS.find(function (x) { return x.slot === slot; });
    return s && s.shared ? 'skill.' + slot : 'skill.' + job + '.' + slot;
  }
  function effectKey(job, slot) {
    const s = SLOTS.find(function (x) { return x.slot === slot; });
    return s && s.shared ? 'skillfx.' + slot : 'skillfx.' + job + '.' + slot;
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

  // h below is one hero's entry in the save: { sp, skills }. The functions that change it
  // say so; everything else only reads.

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

  /** The amount a slot gives at a level (per x level, rounded to 2 decimals). */
  function amount(nd, level) {
    return Math.round(nd.per * level * 100) / 100;
  }

  /** The amount as players read it, the same in every language: '+4%', '-8%', '+16'; '0%' or '0' at level 0. */
  function amountText(nd, level) {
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
      if (k > 0) out[nd.stat] = Math.round(((out[nd.stat] || 0) + nd.per * k) * 100) / 100;
    }
    return out;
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
    POINTS: POINTS,
    BANK: BANK,
    TIERS: TIERS,
    SLOTS: SLOTS,
    SHARED: SHARED,
    JOBS: JOBS,
    tree: tree,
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
    amount: amount,
    amountText: amountText,
    statTotals: statTotals,
    layout: layout,
  };
});
