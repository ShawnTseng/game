/*
 * game-core.js: pure game state and update logic. No DOM, no display text.
 * Ids and numbers only; game.js draws it and i18n.js names it.
 *
 * One run is one night on the beach outside Fog Harbor (world-full.md): the job's own attack
 * fires by itself, monsters come from every side, a Sea Serpent every 60 s drops a driftwood
 * crate, and the Island Fish comes at 4:30. Defeat it and you made it to dawn.
 *
 * Browser: plain <script> after fair.js and skills.js; sets globalThis.GameCore.
 * Node: require or import it; it requires ./fair.js and ./skills.js itself.
 *
 * Randomness:
 *   - level-up cards and driftwood crates use Fair (seeded, verifiable, logged);
 *   - the sacks that elites and the boss leave (st.sacks) are opened when the run ends, by
 *     items.js with Fair, numbering on after the run's last draw (items.md);
 *   - everything else (spawn spots, monster mix, small drops) uses a separate
 *     mulberry32 PRNG. That part is NOT covered by the fairness check.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module && module.exports) {
    module.exports = factory(require('./fair.js'), require('./skills.js'));
  } else {
    root.GameCore = factory(root.Fair, root.Skills);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Fair, Skills) {
  'use strict';

  // ---------------------------------------------------------------- constants

  const TICKS_PER_SEC = 60;
  const DT = 1 / TICKS_PER_SEC;
  const BOSS_TIME = 270;          // 4:30
  const ELITE_EVERY = 60;         // a Sea Serpent every 60 s
  const RING_FIRST = 40;
  const RING_EVERY = 45;
  const MAX_ALIVE = 520;
  const CELL = 64;
  const GRID = 64;                // 64 x 64 cells of 64 px around the player
  const SMALL_MAX_R = 20;         // monsters bigger than this live in st.bigs, not in the grid
  const MAX_LEVEL = 5;
  const INVULN = 0.6;             // seconds of invulnerability after a hit
  const PLAYER_R = 16;
  const PLAYER_HP = 100;
  const PLAYER_SPEED = 200;
  const PICKUP_R = 80;
  const GEM_CAP = 500;
  const BOMB_DMG = 900;
  const SHOT_R = 9;
  const HEAL_CHEST = 0.5;
  const HEAL_FALLBACK = 0.3;
  const MAX_EVENTS = 900;

  // The four first jobs (jobs.md). Each starts its run with its own attack.
  const HEROES = Object.freeze([
    Object.freeze({ id: 'pioneer', weapon: 'slash' }),
    Object.freeze({ id: 'lookout', weapon: 'arrow' }),
    Object.freeze({ id: 'stargazer', weapon: 'star' }),
    Object.freeze({ id: 'lamplighter', weapon: 'lamp' }),
  ]);

  const WEAPON_IDS = Object.freeze(['slash', 'arrow', 'star', 'lamp']);
  const PASSIVE_IDS = Object.freeze(['stew', 'tailwind', 'courage', 'lodestone']);

  // Each attack: the stats shown on cards, and one row per level (Lv1 to Lv5).
  // Tuned 12/6 with the test autopilot against the three heroes before them (git 430459c).
  const WEAPONS = {
    // Pioneer: about once a second, an arc toward the nearest monster over the half circle in
    // front, pushing them away. Levels: a wider arc, one more cut (each cut aims at the nearest
    // monster again, so the back stays open: the pioneer fears what comes from afar).
    slash: {
      stats: ['count', 'dmg', 'arc'],
      reach: 120,      // how far the arc reaches
      gap: 0.15,       // seconds between the cuts of one swing
      push: 30,
      levels: [
        { count: 1, dmg: 16, arc: 180, cd: 1.0 },
        { count: 1, dmg: 20, arc: 200, cd: 1.0 },
        { count: 2, dmg: 23, arc: 200, cd: 1.0 },
        { count: 2, dmg: 28, arc: 225, cd: 1.0 },
        { count: 3, dmg: 33, arc: 250, cd: 1.0 },
      ],
    },
    // Lookout: shoots the nearest monster again and again; an arrow goes through one and on.
    // Levels: one more arrow, through one more.
    arrow: {
      stats: ['count', 'pierce', 'dmg', 'cd'],
      speed: 760,
      range: 460,      // aims this far, and an arrow flies this far
      r: 7,
      push: 30,
      levels: [
        { count: 1, pierce: 1, dmg: 11, cd: 0.6 },
        { count: 1, pierce: 2, dmg: 13, cd: 0.6 },
        { count: 2, pierce: 2, dmg: 11, cd: 0.7 },
        { count: 2, pierce: 3, dmg: 12, cd: 0.7 },
        { count: 3, pierce: 3, dmg: 13, cd: 0.7 },
      ],
    },
    // Stargazer: a circle lights up where the monsters crowd most; half a second later a star
    // falls there and bursts. Levels: one more star, a bigger burst.
    star: {
      stats: ['count', 'dmg', 'blast', 'cd'],
      range: 480,      // looks for the crowd this close
      fall: 0.5,       // seconds from the circle to the burst
      push: 140,
      levels: [
        { count: 1, dmg: 30, blast: 64, cd: 1.6 },
        { count: 1, dmg: 34, blast: 74, cd: 1.5 },
        { count: 2, dmg: 40, blast: 78, cd: 1.5 },
        { count: 2, dmg: 46, blast: 88, cd: 1.4 },
        { count: 3, dmg: 54, blast: 100, cd: 1.3 },
      ],
    },
    // Lamplighter: about every 2 seconds light rings out from you: it hits and pushes monsters
    // away, and you heal in it. Levels: a bigger ring, more healing.
    lamp: {
      stats: ['radius', 'heal', 'dmg', 'cd'],
      expand: 0.35,    // seconds for the ring to reach full size
      levels: [
        { dmg: 14, radius: 120, cd: 2.0, push: 300, heal: 0.3 },
        { dmg: 18, radius: 135, cd: 1.9, push: 320, heal: 0.4 },
        { dmg: 23, radius: 150, cd: 1.75, push: 340, heal: 0.5 },
        { dmg: 28, radius: 170, cd: 1.6, push: 360, heal: 0.6 },
        { dmg: 35, radius: 200, cd: 1.4, push: 400, heal: 0.8 },
      ],
    },
  };

  // The stat each attack's "range" skill changes (jobs.md: 攻擊範圍).
  const AREA_STAT = Object.freeze({ slash: 'reach', arrow: 'range', star: 'blast', lamp: 'radius' });

  // Per level.
  const PASSIVES = {
    stew: { hp: 20 },         // +20 max HP and heal 20
    tailwind: { pct: 10 },    // +10% move speed
    courage: { pct: 10 },     // +10% damage
    lodestone: { pct: 30 },   // +30% pickup radius
  };

  // The first night: the beach outside Fog Harbor (world-full.md). Same numbers as the monsters
  // before them: the 12/5 tuning won about 60% of autopilot runs.
  const ENEMY_TYPES = {
    snakelet: { hp: 9, speed: 70, dmg: 5, r: 12, xp: 1 },       // small sea snakes: come in crowds
    lacedragon: { hp: 22, speed: 85, dmg: 7, r: 14, xp: 1 },    // little lace dragons: the plain ones
    flyfish: { hp: 12, speed: 160, dmg: 6, r: 13, xp: 1 },      // flying fish: fast
    crab: { hp: 80, speed: 55, dmg: 12, r: 18, xp: 3 },         // castle crabs: hard
    serpent: { hp: 450, speed: 64, dmg: 14, r: 32, xp: 10 },    // the Sea Serpent: every 60 s, drops a crate
    islandfish: { hp: 5600, speed: 40, dmg: 22, r: 72, xp: 0 }, // the Island Fish: at 4:30, before dawn
  };
  const ELITE = 'serpent';
  const BOSS_TYPE = 'islandfish';

  const BOSS = { shotEvery: 2.6, shotCount: 12, shotSpeed: 130, shotDmg: 12, shotLife: 9, minionEvery: 7, minions: 6 };

  // This week's notice on the guild board: glimmers +50%.
  const EVENT = Object.freeze({ id: 'glimmers', bonus: 0.5 });

  // ---------------------------------------------------------------- skills

  // The stats a skill may change, and how: '%' stats multiply the run's value where it is read
  // (next to the passives), player.hp adds to the starting max HP. Each job's three own slots
  // change its own attack only (jobs.md). No skill reaches a draw: levelUpPool, Fair's tables
  // and verifyRun never see them.
  const SKILL_STATS = Object.freeze([
    'slash.dmg', 'slash.reach', 'slash.cd',
    'arrow.dmg', 'arrow.range', 'arrow.cd',
    'star.dmg', 'star.blast', 'star.cd',
    'lamp.dmg', 'lamp.radius', 'lamp.cd',
    'player.hp', 'player.speed', 'player.pickup',
  ]);

  /** Multipliers for one run, from the stat totals of its skills. No skills: every one is exactly 1. */
  function skillMods(tot) {
    const pct = function (k) { return 1 + (tot[k] || 0) / 100; };
    const mods = {};
    for (const id of WEAPON_IDS) {
      const m = { dmg: pct(id + '.dmg'), cd: pct(id + '.cd') };
      m[AREA_STAT[id]] = pct(id + '.' + AREA_STAT[id]);
      mods[id] = Object.freeze(m);
    }
    mods.hp = tot['player.hp'] || 0;
    mods.speed = pct('player.speed');
    mods.pickup = pct('player.pickup');
    return Object.freeze(mods);
  }
  const NO_MODS = skillMods({});

  /** What gear adds (items.js gearTotals): known stat ids with finite numbers only. */
  function cleanGear(gear) {
    const out = {};
    if (!gear || typeof gear !== 'object') return out;
    for (const k of SKILL_STATS) {
      const v = gear[k];
      if (typeof v === 'number' && Number.isFinite(v) && v !== 0) out[k] = v;
    }
    return out;
  }

  // Each job's own skill (skills.js ACTIVE, read with Skills.val): whirl, freeze and pillar go off
  // on their own clock (st.act) once something is in reach; multi rides on every shot. Nothing
  // here draws a random number, and without the skill none of it runs, so a run without it plays
  // exactly as before.
  const ACTIVE_SKILLS = Object.freeze(['whirl', 'multi', 'freeze', 'pillar']);

  // What can hit a monster, for st.dealt and the end's table: the four attacks, each job's own
  // skill and the crate's blast. Counting changes nothing in a run.
  const DEALT_BY = Object.freeze(WEAPON_IDS.concat(ACTIVE_SKILLS, ['bomb']));

  // ---------------------------------------------------------------- helpers

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function xpNeed(level) {
    return Math.round(8 + 5 * level + 0.6 * level * level);
  }

  function spawnRate(t) {
    return 2 + 0.05 * t + 0.00015 * t * t; // monsters per second
  }

  function hpScale(t) {
    return 1 + t / 90;
  }

  function pushEvent(st, ev) {
    if (st.events.length < MAX_EVENTS || ev.t !== 'dmg') st.events.push(ev);
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  // ---------------------------------------------------------------- create

  /**
   * opts: { heroId (a job id), serverSeed (32 bytes), playerSeed (string), gameplaySeed (uint32),
   *         commitment (hex shown before the run; optional), viewW, viewH,
   *         skills ({ slot: level }, optional), gear ({ statId: total }, optional: items.js
   *         gearTotals), god (test only), noSpawn (test only) }
   * The run keeps the commitment that was shown before it started, so the end-of-run
   * check compares the revealed seed with that, not with a value recomputed later.
   * Skills are cleaned and turned into multipliers once, here; they stay the same for the
   * whole run and st.skills keeps them as part of the run's record. With Skills.ON false
   * they are ignored. Gear adds to the same totals before they become multipliers (one sum
   * per stat, never multiplied by each other); st.gear keeps what it added.
   */
  function createGame(opts) {
    const hero = HEROES.find(function (h) { return h.id === opts.heroId; }) || HEROES[0];
    const skills = Skills.ON && opts.skills ? Skills.clean(hero.id, opts.skills) : {};
    const gear = cleanGear(opts.gear);
    const tot = Object.assign({}, Object.keys(skills).length ? Skills.statTotals(hero.id, skills) : {});
    for (const k of Object.keys(gear)) tot[k] = (tot[k] || 0) + gear[k];
    const mods = Object.keys(tot).length ? skillMods(tot) : NO_MODS;
    const own = Skills.activeSlot(hero.id), ownLv = own && skills[own] ? skills[own] : 0;
    const S = Fair.toBytes(opts.serverSeed);
    if (S.length !== Fair.SEED_BYTES) throw new RangeError('server seed must be 32 bytes');
    const C = Fair.commit(S);
    if (opts.commitment != null && String(opts.commitment).toLowerCase() !== C) {
      throw new Error('the commitment shown before the run does not match the server seed');
    }
    const weapons = {}, passives = {};
    for (const id of WEAPON_IDS) weapons[id] = 0;
    for (const id of PASSIVE_IDS) passives[id] = 0;
    const st = {
      hero: hero,
      tick: 0,
      time: 0,
      phase: 'play', // play | levelup | chest | won | lost
      rng: mulberry32(opts.gameplaySeed >>> 0),
      view: { w: opts.viewW || 1280, h: opts.viewH || 720 },
      god: !!opts.god,
      noSpawn: !!opts.noSpawn,
      skills: skills,
      gear: Object.freeze(gear),
      mods: mods,
      act: ownLv ? { slot: own, lv: ownLv, t: Skills.val(own, 'cd', ownLv) } : null, // the job's own skill and its clock
      player: {
        x: 0, y: 0, r: PLAYER_R, hp: PLAYER_HP + mods.hp, maxHp: PLAYER_HP + mods.hp, inv: 0,
        level: 1, xp: 0, xpNext: xpNeed(1),
        weapons: weapons,
        passives: passives,
        faceX: 1, faceY: 0, moving: false,
      },
      enemies: [],
      bigs: [],
      gems: [],
      chests: [],
      arrows: [],
      stars: [],
      pulses: [],
      shots: [],
      ws: { slashCd: 0.5, cuts: [], arrowCd: 0.4, starCd: 0.6, lampCd: 0.3 },
      grid: { head: new Int32Array(GRID * GRID), next: new Int32Array(1024), ox: 0, oy: 0 },
      qa: [], qb: [], qc: [],
      spawnAcc: 0,
      nextEliteAt: ELITE_EVERY,
      nextRingAt: RING_FIRST,
      boss: null,
      bossSpawnTime: null,
      kills: 0,
      tally: {},  // monsters defeated by type, elites and the boss included
      sacks: [],  // { kind: 'elite' | 'boss', type, t }: opened when the run ends (items.js)
      bonusAcc: 0,
      gemMerge: 0,
      nextId: 1,
      pulseSeq: 0,
      pendingLevelUps: 0,
      pendingChests: 0,
      offer: null,
      chestOffer: null,
      offerSeq: 0,
      fair: {
        serverSeed: S,
        commitment: opts.commitment != null ? String(opts.commitment).toLowerCase() : C,
        playerSeed: String(opts.playerSeed),
        nextDraw: 0,
        log: [],
      },
      stats: { spawned: 0, levelUps: 0, chests: 0, elites: 0, hits: 0, damageTaken: 0, maxAlive: 0, healed: 0 },
      dealt: {}, // health each attack took off monsters this run, by what hit (DEALT_BY): the end's table
      events: [],
      endReason: null, // boss | hp | surrender
      endTime: null,
    };
    st.player.weapons[hero.weapon] = 1;
    return st;
  }

  // ---------------------------------------------------------------- spatial grid

  function buildGrid(st) {
    const g = st.grid, es = st.enemies, p = st.player;
    if (g.next.length < es.length) g.next = new Int32Array(Math.max(es.length * 2, 1024));
    g.head.fill(-1);
    g.ox = p.x - (GRID * CELL) / 2;
    g.oy = p.y - (GRID * CELL) / 2;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.big) continue;
      let cx = Math.floor((e.x - g.ox) / CELL);
      let cy = Math.floor((e.y - g.oy) / CELL);
      if (cx < 0) cx = 0; else if (cx >= GRID) cx = GRID - 1;
      if (cy < 0) cy = 0; else if (cy >= GRID) cy = GRID - 1;
      e.cx = cx; e.cy = cy;
      const c = cy * GRID + cx;
      g.next[i] = g.head[c];
      g.head[c] = i;
    }
  }

  /** Living monsters whose body overlaps the circle (x, y, r). Fills `out`, returns the count. */
  function queryCircle(st, x, y, r, out) {
    const g = st.grid, es = st.enemies, head = g.head, next = g.next;
    let n = 0;
    const reach = r + SMALL_MAX_R;
    let x0 = Math.floor((x - reach - g.ox) / CELL), x1 = Math.floor((x + reach - g.ox) / CELL);
    let y0 = Math.floor((y - reach - g.oy) / CELL), y1 = Math.floor((y + reach - g.oy) / CELL);
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0;
    if (x1 >= GRID) x1 = GRID - 1; if (y1 >= GRID) y1 = GRID - 1;
    if (x0 >= GRID) x0 = GRID - 1; if (y0 >= GRID) y0 = GRID - 1;
    if (x1 < 0) x1 = 0; if (y1 < 0) y1 = 0;
    for (let cy = y0; cy <= y1; cy++) {
      const row = cy * GRID;
      for (let cx = x0; cx <= x1; cx++) {
        for (let i = head[row + cx]; i !== -1; i = next[i]) {
          const e = es[i];
          if (e.dead) continue;
          const dx = e.x - x, dy = e.y - y, rr = r + e.r;
          if (dx * dx + dy * dy <= rr * rr) out[n++] = e;
        }
      }
    }
    const bigs = st.bigs;
    for (let k = 0; k < bigs.length; k++) {
      const e = bigs[k];
      if (e.dead) continue;
      const dx = e.x - x, dy = e.y - y, rr = r + e.r;
      if (dx * dx + dy * dy <= rr * rr) out[n++] = e;
    }
    return n;
  }

  function nearestEnemy(st, x, y, maxR, exclude) {
    const n = queryCircle(st, x, y, maxR, st.qc);
    let best = null, bd = Infinity;
    for (let k = 0; k < n; k++) {
      const e = st.qc[k];
      if (exclude && exclude.indexOf(e) !== -1) continue;
      const dx = e.x - x, dy = e.y - y, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = e; }
    }
    return best;
  }

  function nearestK(st, x, y, maxR, k) {
    const n = queryCircle(st, x, y, maxR, st.qc);
    const picked = [];
    for (let round = 0; round < k; round++) {
      let best = null, bd = Infinity;
      for (let q = 0; q < n; q++) {
        const e = st.qc[q];
        if (picked.indexOf(e) !== -1) continue;
        const dx = e.x - x, dy = e.y - y, d2 = dx * dx + dy * dy;
        if (d2 < bd) { bd = d2; best = e; }
      }
      if (!best) break;
      picked.push(best);
    }
    return picked;
  }

  // ---------------------------------------------------------------- spawning

  function spawnPoint(st, margin) {
    const hw = st.view.w / 2 + margin, hh = st.view.h / 2 + margin;
    let u = st.rng() * (4 * hw + 4 * hh);
    let x, y;
    if (u < 2 * hw) { x = -hw + u; y = -hh; }
    else if ((u -= 2 * hw) < 2 * hh) { x = hw; y = -hh + u; }
    else if ((u -= 2 * hh) < 2 * hw) { x = hw - u; y = hh; }
    else { u -= 2 * hw; x = -hw; y = hh - u; }
    return { x: st.player.x + x, y: st.player.y + y };
  }

  function spawnEnemy(st, type, x, y, hpMul) {
    const T = ENEMY_TYPES[type];
    if (!T) throw new Error('unknown monster type ' + type);
    const mul = hpMul || hpScale(st.time);
    const hp = Math.round(T.hp * mul);
    const e = {
      id: st.nextId++, type: type, x: x, y: y, vx: 0, vy: 0,
      hp: hp, maxHp: hp, r: T.r, dmg: T.dmg,
      speed: T.speed * (0.92 + 0.16 * st.rng()),
      flash: 0, pulseMark: 0,
      dead: false, big: T.r > SMALL_MAX_R, elite: type === ELITE, boss: type === BOSS_TYPE,
      cx: 0, cy: 0, cdShot: 0, cdSpawn: 0,
    };
    st.enemies.push(e);
    if (e.big) st.bigs.push(e);
    st.stats.spawned++;
    return e;
  }

  function pickEnemyType(st, t) {
    const wSnake = 10;
    const wLace = t < 15 ? 0 : Math.min(9, (t - 15) / 12);
    const wFly = t < 50 ? 0 : Math.min(6, (t - 50) / 20);
    const wCrab = t < 110 ? 0 : Math.min(5, (t - 110) / 30);
    let u = st.rng() * (wSnake + wLace + wFly + wCrab);
    if ((u -= wSnake) < 0) return 'snakelet';
    if ((u -= wLace) < 0) return 'lacedragon';
    if ((u -= wFly) < 0) return 'flyfish';
    return 'crab';
  }

  /** Small sea snakes close in from every side at once. */
  function spawnRing(st) {
    const p = st.player;
    const count = Math.min(40, 18 + Math.floor(st.time / 12));
    const radius = Math.max(st.view.w, st.view.h) * 0.62;
    for (let i = 0; i < count; i++) {
      if (st.enemies.length >= MAX_ALIVE) break;
      const a = (Math.PI * 2 * i) / count;
      spawnEnemy(st, 'snakelet', p.x + Math.cos(a) * radius, p.y + Math.sin(a) * radius);
    }
    pushEvent(st, { t: 'ring' });
  }

  function spawnStep(st) {
    if (st.noSpawn) return;
    const t = st.time;
    if (!st.boss && t >= BOSS_TIME) {
      const pos = spawnPoint(st, 140);
      const b = spawnEnemy(st, BOSS_TYPE, pos.x, pos.y, 1);
      b.cdShot = 2.0;
      b.cdSpawn = 4.0;
      st.boss = b;
      st.bossSpawnTime = t;
      pushEvent(st, { t: 'boss' });
    }
    if (t >= st.nextEliteAt) {
      st.nextEliteAt += ELITE_EVERY;
      const pos = spawnPoint(st, 80);
      spawnEnemy(st, ELITE, pos.x, pos.y);
      st.stats.elites++;
      pushEvent(st, { t: 'elite' });
    }
    if (!st.boss && t >= st.nextRingAt) {
      st.nextRingAt += RING_EVERY;
      spawnRing(st);
    }
    let rate = spawnRate(t);
    if (st.boss) rate *= 0.45;
    st.spawnAcc += rate * DT;
    while (st.spawnAcc >= 1) {
      st.spawnAcc -= 1;
      if (st.enemies.length >= MAX_ALIVE) continue;
      const pos = spawnPoint(st, 60);
      spawnEnemy(st, pickEnemyType(st, t), pos.x, pos.y);
    }
  }

  // ---------------------------------------------------------------- movement

  function movePlayer(st, input) {
    const p = st.player;
    let dx = (input && input.x) || 0, dy = (input && input.y) || 0;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 1e-6) {
      dx /= len; dy /= len;
      p.faceX = dx; p.faceY = dy; p.moving = true;
    } else {
      p.moving = false;
    }
    const sp = PLAYER_SPEED * st.mods.speed * (1 + (PASSIVES.tailwind.pct / 100) * p.passives.tailwind);
    p.x += dx * sp * DT;
    p.y += dy * sp * DT;
    if (p.inv > 0) p.inv = Math.max(0, p.inv - DT);
  }

  function moveEnemies(st) {
    const p = st.player, es = st.enemies;
    const damp = Math.exp(-7 * DT);
    const farX = st.view.w * 1.1 + 200, farY = st.view.h * 1.1 + 200;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.dead) continue;
      const dx = p.x - e.x, dy = p.y - e.y;
      if (!e.big && (dx > farX || dx < -farX || dy > farY || dy < -farY)) {
        // Left far behind: come back in from the edge of the view.
        const pos = spawnPoint(st, 60);
        e.x = pos.x; e.y = pos.y; e.vx = 0; e.vy = 0;
        continue;
      }
      if (e.frz > 0) { // frozen (the Mage's Freeze): it stays where it is, even when hit
        e.frz -= DT; e.vx = 0; e.vy = 0;
        if (e.flash > 0) e.flash -= DT;
        continue;
      }
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      let sp = e.speed;
      if (e.slowT > 0) { e.slowT -= DT; sp *= 1 - e.slow; } // the Island Fish is only slowed
      if (e.big && d > 950) sp *= 3; // big ones catch up when far away
      const stop = d < (p.r + e.r) * 0.5 ? 0 : 1;
      e.x += (dx / d * sp * stop + e.vx) * DT;
      e.y += (dy / d * sp * stop + e.vy) * DT;
      e.vx *= damp; e.vy *= damp;
      if (e.flash > 0) e.flash -= DT;
    }
  }

  /** Soft push so small monsters do not stack into one point. */
  function separate(st) {
    const g = st.grid, es = st.enemies, head = g.head, next = g.next;
    for (let i = 0; i < es.length; i++) {
      const a = es[i];
      if (a.big || a.dead) continue;
      const cx0 = a.cx > 0 ? a.cx - 1 : 0, cx1 = a.cx < GRID - 1 ? a.cx + 1 : GRID - 1;
      const cy0 = a.cy > 0 ? a.cy - 1 : 0, cy1 = a.cy < GRID - 1 ? a.cy + 1 : GRID - 1;
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          for (let j = head[cy * GRID + cx]; j !== -1; j = next[j]) {
            if (j <= i) continue;
            const b = es[j];
            if (b.dead) continue;
            let dx = b.x - a.x, dy = b.y - a.y;
            const min = (a.r + b.r) * 0.85;
            const d2 = dx * dx + dy * dy;
            if (d2 >= min * min) continue;
            let d = Math.sqrt(d2);
            if (d < 0.01) { dx = (i & 1) ? 1 : -1; dy = (j & 1) ? 0.5 : -0.5; d = 1.118; }
            const push = ((min - d) * 0.25) / d;
            a.x -= dx * push; a.y -= dy * push;
            b.x += dx * push; b.y += dy * push;
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------- damage

  function hurtPlayer(st, amount) {
    const p = st.player;
    if (p.inv > 0 || st.phase !== 'play') return;
    p.inv = INVULN;
    st.stats.hits++;
    pushEvent(st, { t: 'hurt', v: amount });
    if (st.god) return;
    p.hp = Math.max(0, p.hp - amount);
    st.stats.damageTaken += amount;
    if (p.hp <= 0) {
      st.phase = 'lost';
      st.endReason = 'hp';
      st.endTime = st.time;
    }
  }

  /** src: what hit it (DEALT_BY), so the end can show what each attack did. */
  function damageEnemy(st, e, amount, fromX, fromY, knock, src) {
    if (e.dead) return;
    const dmg = Math.max(1, Math.round(amount));
    st.dealt[src] = (st.dealt[src] || 0) + Math.min(dmg, e.hp); // only the health it really took
    e.hp -= dmg;
    e.flash = 0.1;
    pushEvent(st, { t: 'dmg', x: e.x, y: e.y - e.r, v: dmg });
    if (knock > 0) {
      const dx = e.x - fromX, dy = e.y - fromY;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const k = knock * (e.boss ? 0.04 : e.elite ? 0.25 : 1);
      e.vx += (dx / d) * k;
      e.vy += (dy / d) * k;
    }
    if (e.hp <= 0) killEnemy(st, e);
  }

  /** A glimmer of light on the sand: what a monster leaves when it breaks up. */
  function dropGem(st, x, y, v) {
    if (st.gems.length >= GEM_CAP) {
      // Too many on the ground: add the value to an existing glimmer instead.
      st.gemMerge = (st.gemMerge + 1) % st.gems.length;
      st.gems[st.gemMerge].v += v;
      return;
    }
    st.gems.push({ x: x, y: y, v: v, mag: false, sp: 0 });
  }

  function killEnemy(st, e) {
    e.dead = true;
    e.hp = 0;
    st.kills++;
    st.tally[e.type] = (st.tally[e.type] || 0) + 1;
    pushEvent(st, { t: 'kill', x: e.x, y: e.y, type: e.type });
    if (e.boss || e.elite) {
      const kind = e.boss ? 'boss' : 'elite';
      st.sacks.push({ kind: kind, type: e.type, t: st.time });
      pushEvent(st, { t: 'sack', kind: kind, x: e.x, y: e.y });
    }
    if (e.boss) return;
    let v = ENEMY_TYPES[e.type].xp;
    if (e.type === 'lacedragon' && st.rng() < 0.15) v = 3;
    if (e.type === 'crab' && st.rng() < 0.15) v = 10;
    if (e.elite) {
      dropGem(st, e.x - 14, e.y, 10);
      dropGem(st, e.x + 14, e.y, 10);
      st.chests.push({ id: st.nextId++, x: e.x, y: e.y });
      pushEvent(st, { t: 'chestDrop', x: e.x, y: e.y });
    } else {
      dropGem(st, e.x, e.y, v);
    }
    // This week's notice: every monster adds the bonus; each whole 1 drops one more glimmer.
    st.bonusAcc += EVENT.bonus;
    if (st.bonusAcc >= 1) {
      st.bonusAcc -= 1;
      dropGem(st, e.x + 10 - 20 * st.rng(), e.y + 10 - 20 * st.rng(), v);
    }
  }

  function contactDamage(st) {
    const p = st.player;
    if (p.inv > 0) return;
    const n = queryCircle(st, p.x, p.y, p.r * 0.8, st.qa);
    let worst = 0;
    for (let k = 0; k < n; k++) if (st.qa[k].dmg > worst && !(st.qa[k].frz > 0)) worst = st.qa[k].dmg; // a frozen one hurts no one
    if (worst > 0) hurtPlayer(st, worst);
  }

  // ---------------------------------------------------------------- attacks

  function dmgMul(st) {
    return 1 + (PASSIVES.courage.pct / 100) * st.player.passives.courage;
  }

  /** How far an owned attack reaches now, skills included (slash reach, arrow range, star burst, light ring). */
  function reachOf(st, id) {
    const lv = st.player.weapons[id];
    if (!lv) return null;
    const W = WEAPONS[id], L = W.levels[lv - 1], stat = AREA_STAT[id];
    const base = L[stat] != null ? L[stat] : W[stat];
    return base * st.mods[id][stat];
  }

  function explode(st, x, y, radius, dmg, knock, src) {
    const n = queryCircle(st, x, y, radius, st.qb);
    for (let k = 0; k < n; k++) damageEnemy(st, st.qb[k], dmg, x, y, knock, src);
    pushEvent(st, { t: 'boom', x: x, y: y, r: radius });
  }

  // Pioneer -----------------------------------------------------------------

  function slashStep(st, mul) {
    const p = st.player, ws = st.ws, W = WEAPONS.slash, m = st.mods.slash;
    const L = W.levels[p.weapons.slash - 1];
    ws.slashCd -= DT;
    if (ws.slashCd > 0) return;
    const reach = W.reach * m.reach;
    const tgt = nearestEnemy(st, p.x, p.y, reach * 1.25, null);
    if (!tgt) { ws.slashCd = 0.1; return; }
    ws.slashCd = L.cd * m.cd;
    for (let k = 0; k < L.count; k++) {
      ws.cuts.push({ t: k * W.gap, a: 0, arc: (L.arc * Math.PI) / 180, reach: reach, dmg: L.dmg * mul * m.dmg });
    }
  }

  function cutsStep(st) {
    const p = st.player, cs = st.ws.cuts;
    for (let i = 0; i < cs.length;) {
      const c = cs[i];
      c.t -= DT;
      if (c.t > 0) { i++; continue; }
      cs.splice(i, 1);
      const tgt = nearestEnemy(st, p.x, p.y, c.reach * 1.25, null);
      if (!tgt) continue; // nothing left in reach: the cut is not swung
      c.a = Math.atan2(tgt.y - p.y, tgt.x - p.x);
      const n = queryCircle(st, p.x, p.y, c.reach, st.qa);
      const half = c.arc / 2;
      for (let k = 0; k < n; k++) {
        const e = st.qa[k];
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d > e.r) {
          const side = Math.asin(Math.min(1, e.r / d)); // a body half inside the arc counts
          if (Math.abs(wrapAngle(Math.atan2(dy, dx) - c.a)) > half + side) continue;
        }
        damageEnemy(st, e, c.dmg, p.x, p.y, WEAPONS.slash.push, 'slash');
      }
      pushEvent(st, { t: 'slash', a: c.a, arc: c.arc, r: c.reach });
    }
  }

  // Lookout -----------------------------------------------------------------

  function arrowStep(st, mul) {
    const p = st.player, ws = st.ws, W = WEAPONS.arrow, m = st.mods.arrow;
    const L = W.levels[p.weapons.arrow - 1];
    ws.arrowCd -= DT;
    if (ws.arrowCd > 0) return;
    const range = W.range * m.range;
    const targets = nearestK(st, p.x, p.y, range, L.count);
    if (!targets.length) { ws.arrowCd = 0.1; return; }
    ws.arrowCd = L.cd * m.cd;
    for (let i = 0; i < L.count; i++) {
      const tgt = targets[i % targets.length];
      const extra = Math.floor(i / targets.length); // more arrows than targets: fan them out
      const a = Math.atan2(tgt.y - p.y, tgt.x - p.x) + (extra % 2 ? 1 : -1) * 0.14 * Math.ceil(extra / 2);
      st.arrows.push(newArrow(p, a, range, L.dmg * mul * m.dmg, L.pierce + 1, 'arrow'));
    }
    if (st.act && st.act.slot === 'multi') {
      // Multishot: more arrows fanned out on both sides of the first one, each a part of its damage
      const lv = st.act.lv, side = Skills.val('multi', 'side', lv), spread = Skills.val('multi', 'spread', lv);
      const a0 = Math.atan2(targets[0].y - p.y, targets[0].x - p.x), dmg = (L.dmg * mul * m.dmg * Skills.val('multi', 'pct', lv)) / 100;
      for (let j = 1; j <= side; j++) st.arrows.push(newArrow(p, a0 + (j % 2 ? 1 : -1) * spread * Math.ceil(j / 2), range, dmg, L.pierce + 1, 'multi'));
    }
  }

  function newArrow(p, a, range, dmg, left, src) {
    const W = WEAPONS.arrow;
    return { x: p.x, y: p.y, sx: p.x, sy: p.y, vx: Math.cos(a) * W.speed, vy: Math.sin(a) * W.speed, life: range / W.speed, dmg: dmg, left: left, hits: [], src: src };
  }

  function arrowsStep(st) {
    const as = st.arrows, W = WEAPONS.arrow;
    for (let i = as.length - 1; i >= 0; i--) {
      const ar = as[i];
      ar.x += ar.vx * DT;
      ar.y += ar.vy * DT;
      ar.life -= DT;
      let gone = ar.life <= 0;
      if (!gone) {
        const n = queryCircle(st, ar.x, ar.y, W.r, st.qa);
        for (let k = 0; k < n && ar.left > 0; k++) {
          const e = st.qa[k];
          if (ar.hits.indexOf(e.id) !== -1) continue;
          ar.hits.push(e.id);
          ar.left--;
          damageEnemy(st, e, ar.dmg, e.x - ar.vx, e.y - ar.vy, W.push, ar.src); // pushed along the flight
        }
        gone = ar.left <= 0;
      }
      if (gone) {
        pushEvent(st, { t: 'trail', x0: ar.sx, y0: ar.sy, x1: ar.x, y1: ar.y });
        as[i] = as[as.length - 1];
        as.pop();
      }
    }
  }

  // Stargazer ---------------------------------------------------------------

  /** Up to k spots where a burst would catch the most, about a burst apart. Monsters only, no randomness. */
  function crowdSpots(st, range, blast, k) {
    const p = st.player;
    const n = queryCircle(st, p.x, p.y, range, st.qc);
    if (!n) return [];
    const stride = Math.max(1, Math.ceil(n / 40));
    const cand = [];
    for (let i = 0; i < n; i += stride) cand.push({ x: st.qc[i].x, y: st.qc[i].y, s: 0 });
    for (const c of cand) {
      const m = queryCircle(st, c.x, c.y, blast, st.qb);
      for (let q = 0; q < m; q++) c.s += st.qb[q].boss ? 4 : st.qb[q].elite ? 2 : 1;
    }
    cand.sort(function (a, b) { return b.s - a.s; });
    const picked = [];
    const apart = blast * blast;
    for (const c of cand) {
      if (picked.length >= k) break;
      if (picked.every(function (s) { const dx = s.x - c.x, dy = s.y - c.y; return dx * dx + dy * dy >= apart; })) picked.push(c);
    }
    for (const c of cand) {
      if (picked.length >= k) break;
      if (picked.indexOf(c) === -1) picked.push(c);
    }
    return picked;
  }

  function starStep(st, mul) {
    const p = st.player, ws = st.ws, W = WEAPONS.star, m = st.mods.star;
    const L = W.levels[p.weapons.star - 1];
    ws.starCd -= DT;
    if (ws.starCd > 0) return;
    const blast = L.blast * m.blast;
    const spots = crowdSpots(st, W.range, blast, L.count);
    if (!spots.length) { ws.starCd = 0.15; return; }
    ws.starCd = L.cd * m.cd;
    for (const s of spots) st.stars.push({ x: s.x, y: s.y, t: W.fall, r: blast, dmg: L.dmg * mul * m.dmg });
  }

  function starsStep(st) {
    const ss = st.stars;
    for (let i = ss.length - 1; i >= 0; i--) {
      const s = ss[i];
      s.t -= DT;
      if (s.t > 0) continue;
      explode(st, s.x, s.y, s.r, s.dmg, WEAPONS.star.push, 'star');
      ss[i] = ss[ss.length - 1];
      ss.pop();
    }
  }

  // Lamplighter -------------------------------------------------------------

  function lampStep(st, mul) {
    const p = st.player, ws = st.ws, W = WEAPONS.lamp, m = st.mods.lamp;
    const L = W.levels[p.weapons.lamp - 1];
    ws.lampCd -= DT;
    if (ws.lampCd > 0) return;
    ws.lampCd = L.cd * m.cd;
    st.pulses.push({ id: ++st.pulseSeq, age: 0, r: 0, maxR: L.radius * m.radius, dmg: L.dmg * mul * m.dmg, push: L.push });
    pushEvent(st, { t: 'pulse' });
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + L.heal);
    if (p.hp > before) {
      st.stats.healed += p.hp - before;
      pushEvent(st, { t: 'heal', v: p.hp - before });
    }
  }

  function pulsesStep(st) {
    const p = st.player, W = WEAPONS.lamp, ps = st.pulses;
    for (let i = ps.length - 1; i >= 0; i--) {
      const pu = ps[i];
      pu.age += DT;
      pu.r = pu.maxR * Math.min(1, pu.age / W.expand);
      if (pu.age <= W.expand + DT) {
        const n = queryCircle(st, p.x, p.y, pu.r, st.qa);
        for (let k = 0; k < n; k++) {
          const e = st.qa[k];
          if (e.pulseMark === pu.id) continue; // at most once per ring
          e.pulseMark = pu.id;
          damageEnemy(st, e, pu.dmg, p.x, p.y, pu.push, 'lamp');
        }
      }
      if (pu.age >= W.expand + 0.25) {
        ps[i] = ps[ps.length - 1];
        ps.pop();
      }
    }
  }

  // Each job's own skill ------------------------------------------------------

  /** The job's own attack as it is now: its level, its skills (Whetstone and the like), Courage. */
  function attackNow(st, mul) {
    const w = st.hero.weapon, lv = st.player.weapons[w] || 1;
    return WEAPONS[w].levels[lv - 1].dmg * st.mods[w].dmg * mul;
  }

  /** Whirlwind, Freeze and Light Pillar, each on its own clock; the clock waits while nothing is in reach. */
  function ownStep(st, mul) {
    const a = st.act, p = st.player;
    if (a.slot === 'multi') return; // it rides on the arrows (arrowStep)
    a.t -= DT;
    if (a.t > 0) return;
    const V = function (k) { return Skills.val(a.slot, k, a.lv); };
    const dmg = (attackNow(st, mul) * V('pct')) / 100;
    if (a.slot === 'whirl') {
      // a cut all around, the back too, a little farther than the sword reaches
      const r = WEAPONS.slash.reach * st.mods.slash.reach * V('reach');
      if (!nearestEnemy(st, p.x, p.y, r, null)) { a.t = 0.1; return; }
      a.t = V('cd');
      const n = queryCircle(st, p.x, p.y, r, st.qb);
      for (let k = 0; k < n; k++) damageEnemy(st, st.qb[k], dmg, p.x, p.y, V('push'), 'whirl');
      pushEvent(st, { t: 'slash', a: Math.atan2(p.faceY, p.faceX), arc: Math.PI * 2, r: r });
    } else if (a.slot === 'freeze') {
      // the monsters near you stop and touch no one for a moment; the serpent half as long, the Island Fish only slows
      const r = V('r');
      if (!nearestEnemy(st, p.x, p.y, r, null)) { a.t = 0.1; return; }
      a.t = V('cd');
      const n = queryCircle(st, p.x, p.y, r, st.qb), dur = V('dur');
      for (let k = 0; k < n; k++) {
        const e = st.qb[k];
        damageEnemy(st, e, dmg, p.x, p.y, 0, 'freeze');
        if (e.dead) continue;
        if (e.boss) { e.slowT = Math.max(e.slowT || 0, dur); e.slow = V('bossSlow'); }
        else e.frz = Math.max(e.frz || 0, e.elite ? dur / 2 : dur);
      }
      pushEvent(st, { t: 'frost', x: p.x, y: p.y, r: r });
    } else if (a.slot === 'pillar') {
      // light falls on the strongest one in reach that you can see, its whole light (r) inside the
      // screen (centred on you), so it is seen landing: the Island Fish, a serpent, else the most health
      const n = queryCircle(st, p.x, p.y, V('range'), st.qc);
      const hw = st.view.w / 2 - V('r'), hh = st.view.h / 2 - V('r');
      let best = null, score = -1;
      for (let k = 0; k < n; k++) {
        const e = st.qc[k];
        if (Math.abs(e.x - p.x) > hw || Math.abs(e.y - p.y) > hh) continue; // off screen: no one would see it
        const s = (e.boss ? 2e9 : e.elite ? 1e9 : 0) + e.hp;
        if (s > score) { score = s; best = e; }
      }
      if (!best) { a.t = 0.1; return; }
      a.t = V('cd');
      const x = best.x, y = best.y;
      pushEvent(st, { t: 'pillar', x: x, y: y, r: V('r') });
      explode(st, x, y, V('r'), dmg, 0, 'pillar');
    }
  }

  function weaponsStep(st) {
    const w = st.player.weapons, mul = dmgMul(st);
    if (w.slash) slashStep(st, mul);
    if (w.arrow) arrowStep(st, mul);
    if (w.star) starStep(st, mul);
    if (w.lamp) lampStep(st, mul);
    if (st.act) ownStep(st, mul);
    cutsStep(st);
    arrowsStep(st);
    starsStep(st);
    pulsesStep(st);
  }

  // ---------------------------------------------------------------- boss

  function bossStep(st) {
    const b = st.boss;
    if (!b || b.dead) return;
    b.cdShot -= DT;
    b.cdSpawn -= DT;
    if (b.cdShot <= 0) {
      b.cdShot = BOSS.shotEvery;
      const off = st.time * 0.7;
      for (let i = 0; i < BOSS.shotCount; i++) {
        const a = off + (Math.PI * 2 * i) / BOSS.shotCount;
        st.shots.push({
          x: b.x + Math.cos(a) * b.r * 0.8, y: b.y + Math.sin(a) * b.r * 0.8,
          vx: Math.cos(a) * BOSS.shotSpeed, vy: Math.sin(a) * BOSS.shotSpeed,
          r: SHOT_R, dmg: BOSS.shotDmg, life: BOSS.shotLife,
        });
      }
      pushEvent(st, { t: 'bossShot' });
    }
    if (b.cdSpawn <= 0) {
      b.cdSpawn = BOSS.minionEvery;
      for (let i = 0; i < BOSS.minions; i++) {
        if (st.enemies.length >= MAX_ALIVE) break;
        const a = (Math.PI * 2 * i) / BOSS.minions;
        spawnEnemy(st, i % 2 ? 'lacedragon' : 'snakelet', b.x + Math.cos(a) * (b.r + 24), b.y + Math.sin(a) * (b.r + 24));
      }
    }
  }

  function shotsStep(st) {
    const p = st.player, ss = st.shots;
    for (let i = ss.length - 1; i >= 0; i--) {
      const s = ss[i];
      s.x += s.vx * DT;
      s.y += s.vy * DT;
      s.life -= DT;
      const dx = s.x - p.x, dy = s.y - p.y, rr = s.r + p.r * 0.8;
      let gone = s.life <= 0;
      if (!gone && dx * dx + dy * dy <= rr * rr) {
        hurtPlayer(st, s.dmg);
        gone = true;
      }
      if (gone) {
        ss[i] = ss[ss.length - 1];
        ss.pop();
      }
    }
  }

  // ---------------------------------------------------------------- pickups

  function pickupRadius(st) {
    return PICKUP_R * st.mods.pickup * (1 + (PASSIVES.lodestone.pct / 100) * st.player.passives.lodestone);
  }

  function gainXp(st, v) {
    const p = st.player;
    p.xp += v;
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      p.level++;
      p.xpNext = xpNeed(p.level);
      st.pendingLevelUps++;
    }
  }

  function pickupsStep(st) {
    const p = st.player, gems = st.gems;
    const pr = pickupRadius(st), pr2 = pr * pr;
    const grab = p.r + 6;
    for (let i = gems.length - 1; i >= 0; i--) {
      const g = gems[i];
      const dx = p.x - g.x, dy = p.y - g.y, d2 = dx * dx + dy * dy;
      if (!g.mag && d2 < pr2) { g.mag = true; g.sp = 160; }
      if (!g.mag) continue;
      const d = Math.sqrt(d2) || 1;
      g.sp = Math.min(1100, g.sp + 1500 * DT);
      const step = Math.min(d, g.sp * DT);
      g.x += (dx / d) * step;
      g.y += (dy / d) * step;
      if (d - step <= grab) {
        gainXp(st, g.v);
        gems[i] = gems[gems.length - 1];
        gems.pop();
      }
    }
    const cs = st.chests;
    for (let i = cs.length - 1; i >= 0; i--) {
      const c = cs[i];
      const dx = p.x - c.x, dy = p.y - c.y, rr = p.r + 22;
      if (dx * dx + dy * dy <= rr * rr) {
        cs.splice(i, 1);
        st.pendingChests++;
      }
    }
  }

  function cleanup(st) {
    const es = st.enemies;
    let w = 0;
    for (let r = 0; r < es.length; r++) if (!es[r].dead) es[w++] = es[r];
    es.length = w;
    const bs = st.bigs;
    w = 0;
    for (let r = 0; r < bs.length; r++) if (!bs[r].dead) bs[w++] = bs[r];
    bs.length = w;
    if (es.length > st.stats.maxAlive) st.stats.maxAlive = es.length;
  }

  // ---------------------------------------------------------------- level-ups and crates

  /** The current level-up pool, in a fixed order. label = "<id>#<level after picking>". */
  function levelUpPool(st) {
    const p = st.player, PW = Fair.PUBLIC_WEIGHTS, pool = [];
    for (let i = 0; i < WEAPON_IDS.length; i++) {
      const id = WEAPON_IDS[i], lv = p.weapons[id];
      if (lv === 0) pool.push({ id: 'w:' + id, label: id + '#1', category: 'weapon_new', w: PW.weapon_new });
      else if (lv < MAX_LEVEL) pool.push({ id: 'w:' + id, label: id + '#' + (lv + 1), category: 'weapon_up', w: PW.weapon_up });
    }
    for (let i = 0; i < PASSIVE_IDS.length; i++) {
      const id = PASSIVE_IDS[i], lv = p.passives[id];
      if (lv < MAX_LEVEL) pool.push({ id: 'p:' + id, label: id + '#' + (lv + 1), category: 'passive', w: PW.passive });
    }
    return pool;
  }

  function weaponChanges(id, from, to) {
    const def = WEAPONS[id];
    if (from === 0) {
      return def.stats.map(function (s) { return { stat: s, to: def.levels[0][s] }; });
    }
    const a = def.levels[from - 1], b = def.levels[to - 1];
    return def.stats.filter(function (s) { return a[s] !== b[s]; })
      .map(function (s) { return { stat: s, from: a[s], to: b[s] }; });
  }

  function makeCard(st, step) {
    const parts = step.id.split(':');
    const kind = parts[0] === 'w' ? 'weapon' : 'passive';
    const target = parts[1];
    const from = kind === 'weapon' ? st.player.weapons[target] : st.player.passives[target];
    return {
      id: step.id, label: step.label, category: step.category, w: step.w, W: step.W, n: step.n,
      kind: kind, target: target, from: from, to: from + 1,
      changes: kind === 'weapon' ? weaponChanges(target, from, from + 1) : [],
    };
  }

  function startLevelUp(st) {
    const pool = levelUpPool(st);
    st.offerSeq++;
    st.stats.levelUps++;
    const level = st.player.level - st.pendingLevelUps + 1;
    if (pool.length === 0) {
      // Everything maxed: nothing to draw, so nothing is logged.
      st.offer = {
        seq: st.offerSeq, level: level, entryIndex: -1, fallback: true,
        cards: [{ id: 'heal30', label: 'heal30', category: 'fallback', kind: 'heal', target: 'heal30', w: 0, W: 0, n: -1, changes: [] }],
      };
    } else {
      const f = st.fair, n0 = f.nextDraw;
      const res = Fair.drawDistinct(f.serverSeed, f.playerSeed, n0, pool, Fair.LEVELUP_PICKS);
      f.nextDraw += res.drawNumbers.length;
      f.log.push({
        n: n0, kind: 'levelup',
        pool: pool.map(function (it) { return { id: it.id, label: it.label, category: it.category, w: it.w }; }),
        pickedIds: res.pickedIds.slice(), drawNumbers: res.drawNumbers.slice(),
        level: level, chosenId: null,
      });
      st.offer = {
        seq: st.offerSeq, level: level, entryIndex: f.log.length - 1, fallback: false,
        cards: res.steps.map(function (s) { return makeCard(st, s); }),
      };
    }
    st.phase = 'levelup';
  }

  function applyCard(st, card) {
    const p = st.player;
    if (card.kind === 'heal') {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * HEAL_FALLBACK);
    } else if (card.kind === 'weapon') {
      p.weapons[card.target] = Math.min(MAX_LEVEL, p.weapons[card.target] + 1);
    } else {
      p.passives[card.target] = Math.min(MAX_LEVEL, p.passives[card.target] + 1);
      if (card.target === 'stew') {
        p.maxHp += PASSIVES.stew.hp;
        p.hp = Math.min(p.maxHp, p.hp + PASSIVES.stew.hp);
      }
    }
  }

  function nextPrompt(st) {
    if (st.phase !== 'play') return;
    if (st.pendingChests > 0) openChest(st);
    else if (st.pendingLevelUps > 0) startLevelUp(st);
  }

  function chooseLevelUp(st, index) {
    if (st.phase !== 'levelup' || !st.offer) return false;
    const card = st.offer.cards[index];
    if (!card) return false;
    applyCard(st, card);
    if (st.offer.entryIndex >= 0) st.fair.log[st.offer.entryIndex].chosenId = card.id;
    st.pendingLevelUps = Math.max(0, st.pendingLevelUps - 1);
    st.offer = null;
    st.phase = 'play';
    nextPrompt(st);
    return true;
  }

  function anyWeaponUpgradable(st) {
    const w = st.player.weapons;
    return WEAPON_IDS.some(function (id) { return w[id] > 0 && w[id] < MAX_LEVEL; });
  }

  function openChest(st) {
    st.pendingChests--;
    const f = st.fair, n = f.nextDraw;
    const pool = Fair.CHEST_TABLE.map(function (it) { return { id: it.id, label: it.label, category: it.category, w: it.w }; });
    const res = Fair.drawDistinct(f.serverSeed, f.playerSeed, n, pool, 1);
    f.nextDraw += 1;
    f.log.push({ n: n, kind: 'chest', pool: pool, pickedIds: res.pickedIds.slice(), drawNumbers: res.drawNumbers.slice() });
    st.stats.chests++;
    st.offerSeq++;
    const s = res.steps[0];
    st.chestOffer = {
      seq: st.offerSeq, entryIndex: f.log.length - 1, id: s.id, label: s.label, w: s.w, W: s.W, n: s.n,
      table: pool,
      effect: s.id === 'legend' && !anyWeaponUpgradable(st) ? 'legend_heal' : s.id,
    };
    st.phase = 'chest';
  }

  function applyChest(st, offer) {
    const p = st.player;
    switch (offer.effect) {
      case 'heal':
      case 'legend_heal':
        p.hp = Math.min(p.maxHp, p.hp + p.maxHp * HEAL_CHEST);
        break;
      case 'vacuum':
        for (let i = 0; i < st.gems.length; i++) { st.gems[i].mag = true; st.gems[i].sp = Math.max(st.gems[i].sp, 400); }
        pushEvent(st, { t: 'vacuum' });
        break;
      case 'bomb': {
        // The lighthouse flash: everything on screen takes a heavy hit and every shot is gone.
        const hw = st.view.w / 2 + 40, hh = st.view.h / 2 + 40;
        const es = st.enemies;
        for (let i = 0; i < es.length; i++) {
          const e = es[i];
          if (e.dead) continue;
          if (Math.abs(e.x - p.x) <= hw + e.r && Math.abs(e.y - p.y) <= hh + e.r) damageEnemy(st, e, BOMB_DMG, p.x, p.y, 200, 'bomb');
        }
        st.shots.length = 0;
        pushEvent(st, { t: 'bomb' });
        cleanup(st);
        if (st.boss && st.boss.dead) win(st);
        break;
      }
      case 'legend':
        for (let i = 0; i < WEAPON_IDS.length; i++) {
          const id = WEAPON_IDS[i];
          if (p.weapons[id] > 0) p.weapons[id] = Math.min(MAX_LEVEL, p.weapons[id] + 1);
        }
        break;
    }
  }

  function claimChest(st) {
    if (st.phase !== 'chest' || !st.chestOffer) return false;
    const offer = st.chestOffer;
    st.chestOffer = null;
    st.phase = 'play';
    applyChest(st, offer);
    nextPrompt(st);
    return true;
  }

  function win(st) {
    if (st.phase === 'won' || st.phase === 'lost') return;
    st.phase = 'won';
    st.endReason = 'boss';
    st.endTime = st.time;
  }

  function surrender(st) {
    if (st.phase === 'won' || st.phase === 'lost') return;
    st.phase = 'lost';
    st.endReason = 'surrender';
    st.endTime = st.time;
  }

  // ---------------------------------------------------------------- whole-run check

  /**
   * verifyRun(proof): the full check behind "Recompute & verify".
   * proof: { commitment, serverSeed (hex or bytes), playerSeed, heroId (the job), draws, log }
   *   1. Fair.verify: the seed matches the commitment shown before the run, every pick
   *      recomputes, every weight is public, draw numbers have no gaps and the log holds
   *      exactly `draws` draws.
   *   2. A replay of the build: start from the job's own attack, apply each chosen card and
   *      each "all attacks +1" crate in log order, and require every level-up pool to equal
   *      the pool the game offers at that point (same items, labels, weights and order), and
   *      every chosen card to be one of the cards drawn.
   * Returns the same shape as Fair.verify.
   */
  function verifyRun(proof) {
    const pr = proof || {};
    const base = Fair.verify(pr.log, pr.serverSeed, pr.commitment, pr.playerSeed, { draws: pr.draws });
    if (!base.ok) return base;
    function fail(reason, details) {
      return { ok: false, checked: base.checked, firstError: Object.assign({ reason: reason }, details || {}) };
    }
    const hero = HEROES.find(function (h) { return h.id === pr.heroId; });
    if (!hero) return fail('hero');
    const sim = { player: { weapons: {}, passives: {} } };
    const p = sim.player;
    for (let k = 0; k < WEAPON_IDS.length; k++) p.weapons[WEAPON_IDS[k]] = 0;
    for (let k = 0; k < PASSIVE_IDS.length; k++) p.passives[PASSIVE_IDS[k]] = 0;
    p.weapons[hero.weapon] = 1;
    const log = pr.log;
    // Sacks (kind 'loot') are opened after the run: they come last and change nothing in the build.
    let lastPlay = -1;
    for (let i = 0; i < log.length; i++) if (log[i].kind !== 'loot') lastPlay = i;
    for (let i = 0; i < log.length; i++) {
      const e = log[i];
      if (e.kind === 'loot') {
        if (i < lastPlay) return fail('entry-format', { entry: i });
        continue;
      }
      if (e.kind === 'chest') {
        if (e.pickedIds[0] === 'legend') {
          for (let k = 0; k < WEAPON_IDS.length; k++) {
            const id = WEAPON_IDS[k];
            if (p.weapons[id] > 0) p.weapons[id] = Math.min(MAX_LEVEL, p.weapons[id] + 1);
          }
        }
        continue;
      }
      const want = levelUpPool(sim);
      const same = e.pool.length === want.length && want.every(function (it, j) {
        const got = e.pool[j];
        return got.id === it.id && got.label === it.label && got.category === it.category && got.w === it.w;
      });
      if (!same) return fail('pool', { entry: i });
      if (e.chosenId == null) {
        // Only the last level-up can be left open (the run ended on it).
        if (i !== lastPlay) return fail('chosen', { entry: i });
        continue;
      }
      if (e.pickedIds.indexOf(e.chosenId) === -1) return fail('chosen', { entry: i });
      const parts = String(e.chosenId).split(':');
      if (parts[0] === 'w') p.weapons[parts[1]] = Math.min(MAX_LEVEL, p.weapons[parts[1]] + 1);
      else p.passives[parts[1]] = Math.min(MAX_LEVEL, p.passives[parts[1]] + 1);
    }
    return base;
  }

  // ---------------------------------------------------------------- the tick

  /** Advance exactly one fixed step (DT). input: { x, y } in [-1, 1]. */
  function update(st, input) {
    if (st.phase !== 'play') return;
    st.tick++;
    st.time = st.tick / TICKS_PER_SEC;
    movePlayer(st, input);
    spawnStep(st);
    moveEnemies(st);
    buildGrid(st);
    separate(st);
    contactDamage(st);
    if (st.phase !== 'play') return;
    weaponsStep(st);
    bossStep(st);
    shotsStep(st);
    if (st.phase !== 'play') return;
    pickupsStep(st);
    cleanup(st);
    if (st.boss && st.boss.dead) { win(st); return; }
    nextPrompt(st);
  }

  return {
    DT: DT,
    TICKS_PER_SEC: TICKS_PER_SEC,
    BOSS_TIME: BOSS_TIME,
    ELITE_EVERY: ELITE_EVERY,
    MAX_LEVEL: MAX_LEVEL,
    HEROES: HEROES,
    WEAPON_IDS: WEAPON_IDS,
    PASSIVE_IDS: PASSIVE_IDS,
    WEAPONS: WEAPONS,
    AREA_STAT: AREA_STAT,
    PASSIVES: PASSIVES,
    ENEMY_TYPES: ENEMY_TYPES,
    ELITE: ELITE,
    BOSS_TYPE: BOSS_TYPE,
    EVENT: EVENT,
    HEAL_CHEST: HEAL_CHEST,
    HEAL_FALLBACK: HEAL_FALLBACK,
    PLAYER_HP: PLAYER_HP,
    SKILL_STATS: SKILL_STATS,
    ACTIVE_SKILLS: ACTIVE_SKILLS,
    DEALT_BY: DEALT_BY,
    skillMods: skillMods,
    createGame: createGame,
    update: update,
    chooseLevelUp: chooseLevelUp,
    claimChest: claimChest,
    surrender: surrender,
    verifyRun: verifyRun,
    levelUpPool: levelUpPool,
    reachOf: reachOf,
    pickupRadius: pickupRadius,
    spawnEnemy: spawnEnemy,
    xpNeed: xpNeed,
    mulberry32: mulberry32,
  };
});
