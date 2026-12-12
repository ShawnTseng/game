/*
 * game-core.js: pure game state and update logic. No DOM, no display text.
 * Ids and numbers only; game.js draws it and i18n.js names it.
 *
 * One run is one mountain of the book (plan.md 2.1): the job's own attack fires by itself, beasts
 * come from every side, the mountain's elite every 60 s drops a chest, and its boss comes at 4:30.
 * Defeat it and the page is written: a win. STAGES lists the mountains (Beckon Mountain, then
 * Wayglow Wood); each beast moves its own way (plan.md 2.2).
 *
 * Browser: plain <script> after fair.js and skills.js; sets globalThis.GameCore.
 * Node: require or import it; it requires ./fair.js and ./skills.js itself.
 *
 * Randomness:
 *   - level-up cards and chests use Fair (seeded, verifiable, logged);
 *   - the sack an elite or the boss leaves (st.sacks) is drawn the moment it falls, with Fair on
 *     a line of draws of its own (Fair.drawSack), from the tables opts.loot names (items.js
 *     lootRules); the end screen turns the sacks into pieces (items.md);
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
  const ELITE_EVERY = 60;         // the place's elite every 60 s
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

  // The four first jobs (jobs.md). Each starts its run with its own attack (weapon) and draws only
  // its own others (jobs.md 第 11b 塊, 12/6): `attacks` names each one, by the weapon whose numbers
  // and moves it uses. The Swordsman's are his own weapons, each with a way of its own (第 15 塊), and
  // so are the Archer's (block 5, 12/13); the other two still borrow the four first ways to hit (a cut
  // in front, a shot that flies, a strike where they crowd, a ring from you) under names and looks of
  // their own, until their turn.
  const HEROES = Object.freeze([
    Object.freeze({ id: 'swordsman', weapon: 'slash', attacks: Object.freeze({ slash: 'slash', wave: 'wave', slam: 'slam', cry: 'cry' }) }),
    Object.freeze({ id: 'lookout', weapon: 'arrow', attacks: Object.freeze({ arrow: 'arrow', rain: 'rain', caltrop: 'caltrop', gale: 'gale' }) }),
    Object.freeze({ id: 'stargazer', weapon: 'star', attacks: Object.freeze({ slash: 'flame', arrow: 'bolt', star: 'star', lamp: 'ward' }) }),
    Object.freeze({ id: 'lamplighter', weapon: 'lamp', attacks: Object.freeze({ slash: 'hammer', arrow: 'ray', star: 'judge', lamp: 'lamp' }) }),
  ]);

  /** The job's own attack that uses a weapon's numbers (its name and look): attackOf('stargazer', 'slash') is 'flame'. */
  function attackOf(heroId, weapon) {
    const h = HEROES.find(function (x) { return x.id === heroId; });
    return h && h.attacks[weapon] ? h.attacks[weapon] : weapon;
  }

  // The Swordsman's own three come after the first four, then the Archer's, so the other jobs' pools and records stay as they were.
  const WEAPON_IDS = Object.freeze(['slash', 'arrow', 'star', 'lamp', 'wave', 'slam', 'cry', 'rain', 'caltrop', 'gale']);
  const PASSIVE_IDS = Object.freeze(['stew', 'tailwind', 'courage', 'lodestone']);

  // Each attack: the stats shown on cards, and one row per level (Lv1 to Lv5).
  // Tuned 12/6 with the test autopilot against the three heroes before them (git 430459c).
  const WEAPONS = {
    // Swordsman: about once a second, an arc toward the nearest monster over the half circle in
    // front, pushing them away. Levels: a wider arc, one more cut (each cut aims at the nearest
    // monster again, so the back stays open: the swordsman fears what comes from afar).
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
    // The Swordsman's own (jobs.md 第 15 塊), tuned 12/6 with the test autopilot so that he wins
    // about as often as with the borrowed ways before them (both places then on the map).
    // Sword Wave: a crescent from the sword flies out and cuts what it passes, monsters and the
    // fruit and ink flying at you (his answer to what shoots from afar). It aims at the nearest
    // shot coming within `watch`, else the nearest monster. Levels: harder, two, wider and
    // quicker, three.
    wave: {
      stats: ['count', 'dmg', 'width', 'cd'],
      speed: 600,
      range: 320,      // how far a crescent flies
      watch: 300,      // a shot coming at you this close is aimed at first
      spread: 0.45,    // radians between crescents: a fan
      push: 40,
      levels: [
        { count: 1, dmg: 23, width: 70, cd: 1.1 },
        { count: 1, dmg: 29, width: 70, cd: 1.1 },
        { count: 2, dmg: 29, width: 70, cd: 1.1 },
        { count: 2, dmg: 29, width: 100, cd: 0.9 },
        { count: 3, dmg: 36, width: 100, cd: 0.9 },
      ],
    },
    // Ground Slam: the sword driven into the ground; a crack runs from your feet toward the nearest
    // monster, and whatever it crosses is hurt and stops a moment (an elite half as long, a boss
    // not at all; a stopped gibbon does not throw). Levels: harder, two cracks, longer with a
    // longer stop, three.
    slam: {
      stats: ['count', 'dmg', 'len', 'stop'],
      w: 56,           // how wide a crack is
      spread: 0.42,    // radians between cracks
      levels: [
        { count: 1, dmg: 52, len: 260, stop: 0.5, cd: 1.8 },
        { count: 1, dmg: 65, len: 260, stop: 0.5, cd: 1.8 },
        { count: 2, dmg: 65, len: 260, stop: 0.5, cd: 1.8 },
        { count: 2, dmg: 65, len: 340, stop: 0.7, cd: 1.8 },
        { count: 3, dmg: 83, len: 340, stop: 0.7, cd: 1.8 },
      ],
    },
    // War Drum (戰鼓, id cry; 12/7 it took War Cry's place: Shawn found pulling them onto yourself
    // silly). With a monster in reach, every cd seconds a drum goes into the ground a little way off,
    // toward the crowd. While it sounds (dur s) the monsters within radius of it stop coming after
    // you and go to stand round it, where the sword reaches them from outside; each beat hurts the
    // ones round it. An elite comes for half as long, a boss never; the ones it calls go round you,
    // not through you. Levels: it calls from farther, then sounds longer and beats harder, then all
    // of it. Tuned 12/8 with the test autopilot (60 runs a place) so the Swordsman wins about as
    // often as with War Cry: going round you made it shield better, so it sounds a while less, and
    // at the sword's tip it shields better again, so it comes a little less often.
    cry: {
      stats: ['radius', 'dur', 'dmg'],
      place: 120,      // how far from you it goes in, always: at the sword's tip, so the crowd round it
                       // stands where you cut it but not on you (12/8: it once went in at your feet)
      ring: 28,        // they stand this far from it (plus their size)
      beat: 0.75,      // seconds between beats
      hurt: 80,        // a beat hurts the ones this close to it (plus their size)
      levels: [
        { radius: 300, dur: 2, dmg: 12, cd: 6.25 },
        { radius: 340, dur: 2, dmg: 12, cd: 6.25 },
        { radius: 340, dur: 2.5, dmg: 15, cd: 6.25 },
        { radius: 380, dur: 3, dmg: 20, cd: 6.25 },
        { radius: 420, dur: 3.5, dmg: 25, cd: 6.25 },
      ],
    },
    // The Archer's own (block 5, 12/13). The longbow reaches far; what the Archer fears is what gets
    // close (the Swordsman fears what comes from afar), so the other three hold a crowd off, trip what
    // follows and blow back what reaches you. Tuned 12/13 with the test autopilot (100 runs a place):
    // 58% on Beckon, 72% in Wayglow, 61% at Lerna (the Swordsman 70, 49, 68); four rounds, the last
    // two moved Wayglow no lower, so it stops there.
    // Arrow Rain (箭雨): with monsters in range, every cd s arrows rain for dur s on the spot where they
    // crowd most (the boss counts as four, an elite as two); every tick each one under it is hit and
    // slowed by slow while it stays (an elite half as much, the boss a quarter). Levels: harder, a
    // wider spot, longer, two spots, all of it.
    rain: {
      stats: ['count', 'dmg', 'radius', 'dur'],
      range: 440,      // looks for the crowd this close
      tick: 0.25,      // seconds between the arrows' hits
      slow: 0.35,
      levels: [
        { count: 1, dmg: 9, radius: 90, dur: 1.5, cd: 2.8 },
        { count: 1, dmg: 12, radius: 90, dur: 1.5, cd: 2.8 },
        { count: 1, dmg: 12, radius: 105, dur: 2, cd: 2.8 },
        { count: 2, dmg: 12, radius: 105, dur: 2, cd: 2.8 },
        { count: 2, dmg: 15, radius: 120, dur: 2.5, cd: 2.6 },
      ],
    },
    // Caltrops (蒺藜): with a monster within near, every cd s iron caltrops are strewn round your feet
    // (radius) and lie there dur s; each monster that steps on them is hit once and trips, stopped for
    // stop s (an elite half as long, the boss not at all). You walk on, and what follows walks onto
    // them. With two or more, the others go down on the way to the nearest monster, ahead of it.
    // Levels: harder, a wider patch, two patches, longer and a longer trip, three.
    caltrop: {
      stats: ['count', 'dmg', 'radius', 'stop'],
      near: 180,       // a monster this close: strew them
      ahead: 70,       // how far toward the nearest monster the second and third go down
      levels: [
        { count: 1, dmg: 40, radius: 70, dur: 4, stop: 0.8, cd: 1.8 },
        { count: 1, dmg: 52, radius: 70, dur: 4, stop: 0.8, cd: 1.8 },
        { count: 1, dmg: 52, radius: 85, dur: 4, stop: 0.8, cd: 1.8 },
        { count: 2, dmg: 52, radius: 85, dur: 4.5, stop: 1.0, cd: 1.8 },
        { count: 3, dmg: 64, radius: 95, dur: 4.5, stop: 1.0, cd: 1.6 },
      ],
    },
    // Gale (疾風): once a monster comes within near, or a shot coming at you within radius, a gust
    // bursts out from you: each monster within radius is hit and blown back (an elite a quarter as
    // far, the boss hardly: their own push) and every shot within it is blown away (her answer to
    // what throws from afar; the Swordsman cuts them). Then it gathers again for cd s. Levels:
    // wider, harder, quicker.
    gale: {
      stats: ['radius', 'dmg', 'cd'],
      near: 60,        // a monster this close (beyond your body and its own) sets it off
      push: 420,
      levels: [
        { radius: 130, dmg: 24, cd: 2.5 },
        { radius: 150, dmg: 24, cd: 2.5 },
        { radius: 150, dmg: 34, cd: 2.2 },
        { radius: 170, dmg: 34, cd: 2 },
        { radius: 190, dmg: 44, cd: 1.6 },
      ],
    },
  };

  // The stat each attack's "range" skill changes (jobs.md: 攻擊範圍).
  const AREA_STAT = Object.freeze({ slash: 'reach', arrow: 'range', star: 'blast', lamp: 'radius', wave: 'width', slam: 'len', cry: 'radius', rain: 'radius', caltrop: 'radius', gale: 'radius' });

  // Per level.
  const PASSIVES = {
    stew: { hp: 20 },         // +20 max HP and heal 20
    tailwind: { pct: 10 },    // +10% move speed
    courage: { pct: 10 },     // +10% damage
    lodestone: { pct: 30 },   // +30% pickup radius
  };

  // Every monster (monsters.md). move: how it moves (MOVE below; none = straight at you);
  // push: how far a hit pushes it (elites a quarter, bosses hardly, 0 = not at all);
  // luck: [chance, drop] a bigger drop of XP instead of its own; split: [type, n] what it
  // breaks into when defeated.
  const ENEMY_TYPES = {
    // Beckon Mountain, the book's first (plan.md 2.2). The ids are the old ones until the new
    // art is in (block1.md); the names are in i18n.js.
    whiteear: { hp: 9, speed: 70, dmg: 5, r: 12, xp: 1, move: 'wiggle' },                // Whiteear: crowds, sways side to side
    spurpig: { hp: 22, speed: 85, dmg: 7, r: 14, xp: 1, move: 'rage', luck: [0.15, 3] }, // Spurpig: flares up when hit
    oxfin: { hp: 12, speed: 160, dmg: 6, r: 13, xp: 1, move: 'hop' },                  // Oxfin: leaps where you were
    woodsplit: { hp: 80, speed: 70, dmg: 12, r: 18, xp: 3, move: 'zigzag', push: 0.7, luck: [0.15, 10] }, // Woodsplit Turtle: sideways, heavy
    backeye: { hp: 450, speed: 64, dmg: 14, r: 32, xp: 10, move: 'coil', elite: true },   // Backeye: circles in, drops a chest
    floodmoan: { hp: 5600, speed: 40, dmg: 22, r: 72, xp: 0, boss: true },              // Floodmoan: at 4:30, dives when hurt
    // Wayglow Wood, the second mountain (plan.md block 3): the old fruit grove's moves and numbers,
    // measured there, each given to the beast of the book whose one line fits it.
    threehead: { hp: 12, speed: 72, dmg: 5, r: 13, xp: 1, split: ['chick', 2] },          // Threehead: crowds, falls into two chicks
    chick: { hp: 4, speed: 105, dmg: 3, r: 9, xp: 1 },                                   // a Threehead's chick: fast, breaks no more
    gibbon: { hp: 18, speed: 55, dmg: 5, r: 14, xp: 1, move: 'root', luck: [0.15, 3] },   // White Gibbon: up a tree, throws its fruit
    clearmind: { hp: 15, speed: 80, dmg: 7, r: 13, xp: 1, move: 'lunge' },                // Clearmind Dove: shouts, then swoops along a line
    onehorn: { hp: 60, speed: 42, dmg: 10, r: 18, xp: 3, push: 0, luck: [0.15, 10] },     // Onehorn: slow, cannot be pushed
    songstripe: { hp: 480, speed: 105, dmg: 15, r: 34, xp: 10, move: 'roll', elite: true, split: ['foal', 4] }, // Songstripe: gallops straight, stops to sing
    foal: { hp: 8, speed: 115, dmg: 4, r: 11, xp: 1 },                                   // a Songstripe's foal: quick, breaks no more
    oldglow: { hp: 6000, speed: 0, dmg: 22, r: 78, xp: 0, move: 'still', boss: true, push: 0 }, // Old Wayglow, the boss: never walks
    // Lerna, Greece's first place (world-map.md 4.2): each beast moves and counts as its Beckon
    // Mountain twin (pixel-art.js TWIN), one for one, so a run there is as hard as Beckon Mountain.
    crumbsnatcher: { hp: 9, speed: 70, dmg: 5, r: 12, xp: 1, move: 'wiggle' },                // Crumbsnatch: crowds, sways (Whiteear's)
    naphare: { hp: 22, speed: 85, dmg: 7, r: 14, xp: 1, move: 'rage', luck: [0.15, 3] },      // Dozehare: naps along, bolts when hit (Spurpig's)
    puffjaw: { hp: 12, speed: 160, dmg: 6, r: 13, xp: 1, move: 'hop' },                       // Puffjaw: leaps where you were (Oxfin's)
    sidestep: { hp: 80, speed: 70, dmg: 12, r: 18, xp: 3, move: 'zigzag', push: 0.7, luck: [0.15, 10] }, // Slantcrab: sideways, heavy (Woodsplit's)
    karkinos: { hp: 450, speed: 64, dmg: 14, r: 32, xp: 10, move: 'coil', elite: true },     // Footbiter: circles in, drops a chest (Backeye's)
    hydra: { hp: 5600, speed: 40, dmg: 22, r: 72, xp: 0, boss: true },                       // Ninehead: at 4:30, dives when hurt, two more heads for each mark it goes under past
  };

  // How each kind moves. Times in seconds; mul = times the monster's own speed.
  const MOVE = {
    wiggle: { side: 0.5, period: 1.2 },
    rage: { time: 0.8, mul: 1.3 },
    hop: { leap: 0.45, rest: 0.35, leapMul: 270 / 160, restMul: 25 / 160 },
    zigzag: { min: 1.2, max: 2.0 },                     // 45 degrees off, changing side
    coil: { near: 140, far: 400, radial: 0.55, around: 0.85 },
    root: { stop: 280, go: 440, first: 0.8, every: 2.4, fruit: { speed: 210, r: 7, dmg: 6, life: 2.6 } }, // up a tree: stops, throws
    lunge: { reach: 230, aim: 0.6, dash: 0.5, rest: 0.8, every: 2.6, mul: 520 / 80, dmg: 9 }, // shouts (aims), swoops, rests
    roll: { roll: 2.2, wobble: 0.6 }, // gallops straight, stops a moment (sings), aims again
  };
  const MV = Object.freeze({ chase: 0, wiggle: 1, rage: 2, hop: 3, zigzag: 4, coil: 5, root: 6, lunge: 7, roll: 8, still: 9 });
  const SPLIT_PUSH = 240;          // how hard the pieces bounce apart

  // A big monster this far from you has been left behind: it catches up three times as fast, and a
  // boss always faster than you (BOSS_CATCH times your speed); a boss that cannot walk grows again
  // near you instead, so running away never loses it (stages.md).
  const FAR = 950;
  const BOSS_CATCH = 1.5;

  // The bosses. ink: a ring of ink drops; rays: its flowers light up one after another (gap s
  // apart), each shining out four ways along a cross, one arm through where you stand as it
  // lights, the lines marked warn s before they shine (more flowers below low of its health);
  // minions: monsters it calls; dive: at these shares of its health it sinks (cannot be hit),
  // comes up under you (the spot marked warn seconds before) and throws a ring.
  const BOSSES = {
    floodmoan: {
      ink: { every: 2.6, first: 2.0, count: 12, speed: 130, dmg: 12, life: 9 },
      minions: { every: 7, first: 4.0, count: 6, types: ['whiteear', 'spurpig'] },
      dive: { at: [0.75, 0.5, 0.25], under: 1.6, warn: 0.9, speed: 260, r: 72, dmg: 20, ring: 16 },
    },
    // 迷穀 「其華四照」: its flowers light up the four ways. The flowers sit round its crown (at
    // flower, a share of its size, every 1/flowers of a turn from straight up), where the picture
    // draws them; a volley comes every 3.2 s like the old fruit, 1 s to step aside. A cross runs
    // the whole screen, so it hits more often than the old fruit did: at 3 and 5 flowers and 14 a
    // hit the Swordsman won 32% (60 runs, the old orchard 43%); at 2 and 4 and 8 a hit, 49% of 180
    // (the old orchard, same seeds, 51%), 39% taking War Drum first (42%). 12/9, balance.mjs.
    oldglow: {
      rays: { every: 3.2, first: 2.0, count: 2, countLow: 4, low: 0.5, gap: 0.3, warn: 1.0, len: 900, w: 40, dmg: 8, flowers: 7, flower: 0.62 },
      minions: { every: 7, first: 4.0, count: 6, types: ['gibbon', 'threehead'] },
    },
    // 九頭蛇 Ninehead (world-map.md 4.3): 長右's moves, and heads: it comes with 3 and has two more for
    // each of its marks (dive.at) it went under past when it comes up out of its spring (「as fast as
    // one head was smashed there grew up two」, 《書庫》2.5.2), so 5, 7 and 9 (one hit past two marks: four more). Its counts are at its first 3 heads, and each ring of ink has one drop
    // more for every head grown: 9, 11, 13 and 15 a ring (長右 12), and 14, 16 and 18 as it comes up
    // (長右 16), so on the whole it throws what 長右 throws, lighter at first and heavier at the end.
    hydra: {
      ink: { every: 2.6, first: 2.0, count: 9, speed: 130, dmg: 12, life: 9 },
      minions: { every: 7, first: 4.0, count: 6, types: ['crumbsnatcher', 'naphare'] },
      dive: { at: [0.75, 0.5, 0.25], under: 1.6, warn: 0.9, speed: 260, r: 72, dmg: 20, ring: 12 },
      heads: { first: 3, grow: 2, most: 9 },
    },
  };
  /** A boss's drops in one ring: its own count, and one more a head past its first ones (九頭蛇). */
  function ringCount(b, n) {
    const H = BOSSES[b.type].heads;
    return H ? n + (b.heads - H.first) : n;
  }

  // The mountains on the map (plan.md 2.3), in the order they open. mix: [type, from (s),
  // most, seconds per +1] (no ramp = the most from the start); ring: the crowd that closes in
  // around you (kind 'snakes': a circle of its small beast type, 'grove': white gibbons up a ring of trees); hpMul and rateMul scale the place's monsters and how fast they come; after:
  // the place you must win first; level: the level of the gear found there (gear goes by the
  // place, not by the monster); suggest: the character level it is made for, on the map's card;
  // ready: written into the book, so it can open. A place not ready is the faint outline with ？
  // on the map, whatever was won (a mountain until its own block). region: the region of the world
  // map it is in (regions.js), one page of the map each; a region's first place has no after.
  const STAGES = Object.freeze({
    beckon: Object.freeze({
      id: 'beckon', region: 'east', after: null, level: 1, suggest: 1, ready: true,
      mix: [['whiteear', 0, 10, 0], ['spurpig', 15, 9, 12], ['oxfin', 50, 6, 20], ['woodsplit', 110, 5, 30]],
      ring: { kind: 'snakes', type: 'whiteear', first: 40, every: 45 },
      elite: 'backeye', boss: 'floodmoan', bossNear: false,
      hpMul: 0.92, rateMul: 1,
    }),
    wayglow: Object.freeze({
      id: 'wayglow', region: 'east', after: 'beckon', level: 2, suggest: 10, ready: true,
      mix: [['threehead', 0, 10, 0], ['gibbon', 25, 5, 13], ['clearmind', 55, 6, 16], ['onehorn', 110, 5, 30]],
      ring: { kind: 'grove', first: 45, every: 50 },
      elite: 'songstripe', boss: 'oldglow', bossNear: true,
      hpMul: 1.2, rateMul: 0.9,
    }),
    // Greece's first place (world-map.md 4): Beckon Mountain's numbers, each beast its twin.
    lerna: Object.freeze({
      id: 'lerna', region: 'west', after: null, level: 1, suggest: 1, ready: true,
      mix: [['crumbsnatcher', 0, 10, 0], ['naphare', 15, 9, 12], ['puffjaw', 50, 6, 20], ['sidestep', 110, 5, 30]],
      ring: { kind: 'snakes', type: 'crumbsnatcher', first: 40, every: 45 },
      elite: 'karkinos', boss: 'hydra', bossNear: false,
      hpMul: 0.92, rateMul: 1,
    }),
  });
  const STAGE_IDS = Object.freeze(Object.keys(STAGES));
  /** A region's places (regions.js), in the order they open: one page of the map. */
  function regionPlaces(region) {
    return STAGE_IDS.filter((id) => STAGES[id].region === region);
  }

  /** A region's first place (the one with no place before it), or null when this build has none there. */
  function firstPlace(region) {
    return STAGE_IDS.find((id) => STAGES[id].region === region && !STAGES[id].after) || null;
  }
  /**
   * Whether a character can go into a region (world-map.md 3.1): its home always; every other once
   * it beat the boss of its home's first place (won there once: 長右 from 山海經, 九頭蛇 from Greece).
   */
  function regionOpen(region, home, wins) {
    if (region === home) return true;
    const first = firstPlace(home), d = wins || {};
    return !!first && d[first] >= 1;
  }
  /**
   * How a place shows on the map for a character, from its wins (place id -> runs won there) and its
   * home (a region; missing: the place's own region): 'lit' once it won there, 'open' once the place
   * before it is lit (a region's first place: once the region is open, regionOpen), else 'unwritten':
   * not written yet, the faint outline with ？ (a place not ready always is).
   */
  function placeState(id, wins, home) {
    const S = STAGES[id], d = wins || {};
    if (!S || !S.ready) return 'unwritten';
    if (d[id] >= 1) return 'lit';
    if (S.after) return d[S.after] >= 1 ? 'open' : 'unwritten';
    return regionOpen(S.region, home == null ? S.region : home, d) ? 'open' : 'unwritten';
  }
  /**
   * The monsters of a place, in the order the map's card shows them: its own ones by the second
   * they first come (what one breaks into right after it), then its elite, then what its boss
   * calls that is not there yet, then its boss. at: the second a run meets it first; from: what a
   * piece broke off (it is smaller).
   */
  function placeMonsters(id) {
    const S = STAGES[id], out = [], has = new Set();
    if (!S) return out;
    const add = (type, at, rank, from) => {
      if (has.has(type) || !ENEMY_TYPES[type]) return;
      has.add(type);
      out.push(from ? { type: type, at: at, rank: rank, from: from } : { type: type, at: at, rank: rank });
      const sp = ENEMY_TYPES[type].split;
      if (sp) add(sp[0], at, 'foe', type);
    };
    S.mix.slice().sort((a, b) => a[1] - b[1]).forEach((m) => add(m[0], m[1], 'foe'));
    add(S.elite, ELITE_EVERY, 'elite');
    const B = BOSSES[S.boss];
    for (const type of (B && B.minions && B.minions.types) || []) add(type, BOSS_TIME, 'foe');
    add(S.boss, BOSS_TIME, 'boss');
    return out;
  }
  // The first place's elite and boss (the names other files used before there were places).
  const ELITE = STAGES.beckon.elite;
  const BOSS_TYPE = STAGES.beckon.boss;

  // Every beast adds half a drop more: each whole one drops one more ink drop of its kind
  // (plan.md 2.7: the old +50% notice is part of the base now, so a run levels up as before).
  const XP_EXTRA = 0.5;

  // ---------------------------------------------------------------- skills

  // The stats a skill may change, and how: '%' stats multiply the run's value where it is read
  // (next to the passives), player.hp adds to the starting max HP. Each job's three own slots
  // change its own attack only (jobs.md). One skill reaches the draws, on purpose (7d, 12/6): the
  // job's own move is drawn in the run, a level a card up to its level in the tree (moveCap), so
  // levelUpPool offers it and verifyRun counts it from the skills in the proof. Fair's tables and
  // the weights never see skills.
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
    mods.regen = Math.max(0, tot['player.regen'] || 0);
    mods.shield = Math.max(0, tot['player.shield'] || 0);
    return Object.freeze(mods);
  }
  const NO_MODS = skillMods({});

  // What only a beast's charm in a hole of gear adds (items.js CHARMS, plan.md 2.9), never a skill:
  // player.regen heals that much health every minute; player.shield is a small shield of that much
  // health, taken off a hit before your health, and full again SHIELD_BACK seconds after it was
  // first hit. Neither draws a number, and at 0 neither runs, so a run without them plays as before.
  const GEAR_STATS = Object.freeze(SKILL_STATS.concat(['player.regen', 'player.shield']));
  const REGEN_EVERY = 60;   // seconds: player.regen is the health healed in this long
  const SHIELD_BACK = 60;   // seconds after the shield first took a hit until it is full again

  /** The run's sack rules (items.js lootRules), its tables checked against Fair.LOOT_TABLES; null without them. */
  function cleanLoot(L) {
    if (!L || typeof L !== 'object') return null;
    const ok = function (k) { return typeof L[k] === 'string' && Object.prototype.hasOwnProperty.call(Fair.LOOT_TABLES, L[k]); };
    if (!ok('boss') || !ok('elite') || !ok('sure')) return null;
    return {
      boss: L.boss, elite: L.elite, sure: L.sure,
      streak: Number.isSafeInteger(L.streak) && L.streak >= 0 ? L.streak : null, // null: no elite's sack yet
      sureAfter: Number.isSafeInteger(L.sureAfter) && L.sureAfter >= 0 ? L.sureAfter : 0,
    };
  }

  /**
   * The run's charm tables (book.js charmRules): beast -> the Fair.CHARM_TABLES table its draw uses
   * this run (its usual one, or its sure one after misses in a row). Only known beasts and tables;
   * null without any: no charm is drawn.
   */
  function cleanCharms(C) {
    if (!C || typeof C !== 'object') return null;
    const out = {};
    for (const k of Object.keys(C)) {
      // a known beast, and one of its own tables ('<beast>.<edition>' or '<beast>.sure.<edition>')
      if (Object.prototype.hasOwnProperty.call(ENEMY_TYPES, k) && typeof C[k] === 'string' && C[k].split('.')[0] === k && Object.prototype.hasOwnProperty.call(Fair.CHARM_TABLES, C[k])) out[k] = C[k];
    }
    return Object.keys(out).length ? out : null;
  }

  /** What gear adds (items.js gearTotals): known stat ids with finite numbers only. */
  function cleanGear(gear) {
    const out = {};
    if (!gear || typeof gear !== 'object') return out;
    for (const k of GEAR_STATS) {
      const v = gear[k];
      if (typeof v === 'number' && Number.isFinite(v) && v !== 0) out[k] = v;
    }
    return out;
  }

  /**
   * One sum per stat: a hero's skills, gear and the points put into its stats (all cleaned) added,
   * never multiplied.
   */
  function statTotals(hero, skills, gear, put) {
    const tot = Object.assign({}, Object.keys(skills).length ? Skills.statTotals(hero.id, skills) : {});
    for (const k of Object.keys(gear)) tot[k] = (tot[k] || 0) + gear[k];
    const pt = Skills.attrTotals(hero.id, put);
    for (const k of Object.keys(pt)) tot[k] = Math.round(((tot[k] || 0) + pt[k]) * 100) / 100;
    return tot;
  }

  /**
   * What a hero starts a run with, as the bag shows it (items.md: the numbers people see come from
   * the run's own sums, gear included): { dmg: its own attack +%, hp: max HP, speed: moving +%,
   * regen: health healed every REGEN_EVERY s, shield: the small shield's health }.
   * skills, gear and attrs (the points put into stats) as createGame takes them.
   */
  function heroNumbers(heroId, skills, gear, attrs) {
    const hero = HEROES.find(function (h) { return h.id === heroId; }) || HEROES[0];
    const tot = statTotals(hero, Skills.ON && skills ? Skills.clean(hero.id, skills) : {}, cleanGear(gear), Skills.cleanAttrs(attrs));
    return {
      dmg: tot[hero.weapon + '.dmg'] || 0, hp: PLAYER_HP + (tot['player.hp'] || 0), speed: tot['player.speed'] || 0,
      regen: tot['player.regen'] || 0, shield: tot['player.shield'] || 0,
    };
  }

  // ---------------------------------------------------------------- the stat sheet (素質表)

  // Every number a hero has, in the order the sheet lists them (owner, 12/12: 「有沒有一個統一的素質表」):
  // a hit of the job's own attack, its range, the time between its attacks, the job's own move, health,
  // run speed, pickup range, a charm's healing and shield.
  const SHEET_ROWS = Object.freeze(['dmg', 'area', 'cd', 'move', 'hp', 'speed', 'pickup', 'regen', 'shield']);
  // Where a number comes from, in the sheet's order: the five that add into one sum per stat (statTotals),
  // then the run's boost cards (PASSIVES), which the run multiplies in (魚湯's health it adds).
  const SHEET_SRC = Object.freeze(['skill', 'attr', 'gear', 'charm', 'book', 'card']);
  const SHEET_CARD = Object.freeze({ dmg: 'courage', hp: 'stew', speed: 'tailwind', pickup: 'lodestone' });
  const PLAYER_ROW = Object.freeze({ 'player.hp': 'hp', 'player.speed': 'speed', 'player.pickup': 'pickup', 'player.regen': 'regen', 'player.shield': 'shield' });

  /** The sheet row a stat id changes for this hero ('slash.dmg' is a swordsman's dmg), or null: another job's attack, or nothing. */
  function sheetRowOf(heroId, stat) {
    const w = (HEROES.find(function (h) { return h.id === heroId; }) || HEROES[0]).weapon;
    if (stat === w + '.dmg') return 'dmg';
    if (stat === w + '.' + AREA_STAT[w]) return 'area';
    if (stat === w + '.cd') return 'cd';
    return Object.prototype.hasOwnProperty.call(PLAYER_ROW, stat) ? PLAYER_ROW[stat] : null;
  }

  /**
   * What each row can come from for this hero, so a row with nothing yet can say where it would come
   * from: { row: [src, ...] } in SHEET_SRC's order. can: { gear, charm } stat ids (items.js canAdd),
   * book: the book's bonus stat ids; the skill tree, the stats and the cards are read here.
   */
  function sheetSources(heroId, can) {
    const hero = HEROES.find(function (h) { return h.id === heroId; }) || HEROES[0], C = can || {};
    const out = {};
    for (const r of SHEET_ROWS) out[r] = [];
    const add = function (src, stat) { const r = stat === 'move' ? 'move' : sheetRowOf(hero.id, stat); if (r && out[r].indexOf(src) < 0) out[r].push(src); };
    for (const nd of Skills.tree(hero.id)) add('skill', nd.active ? 'move' : nd.stat);
    for (const id of Skills.ATTRS.ids) { const e = Skills.attrEffect(hero.id, id); if (e) add('attr', e.stat); }
    for (const s of C.gear || []) add('gear', s);
    for (const s of C.charm || []) add('charm', s);
    for (const s of C.book || []) add('book', s);
    for (const r of Object.keys(SHEET_CARD)) out[r].push('card');
    for (const r of SHEET_ROWS) out[r].sort(function (a, b) { return SHEET_SRC.indexOf(a) - SHEET_SRC.indexOf(b); });
    return out;
  }

  /**
   * The stat sheet (素質表): every number a hero has, what it comes to and what each source adds, by
   * the run's own formulas (createGame, slashStep, ownStep, playerSpeed, pickupRadius), so the sheet
   * and the run never disagree (test-skills.mjs runs both). parts: { skills (levels in the tree), attrs
   * (points put into stats), gear (what the pieces add), charm (what the charms in their holes add),
   * book (the book's bonus) }, the last three stat totals as items.js and book.js give them. st: a run
   * in progress, for its attack's level, its boost cards and how far its own move came; without one,
   * the start of a run (the attack at its first level, no cards, the move at its level in the tree).
   * Returns [{ id, value, run, base, parts: [{ src, v, id? }] }] in SHEET_ROWS' order (move only for a
   * job with one):
   *   value   what the sheet shows: a hit (decimals: it is rounded where it lands), seconds, health; for
   *           area, speed and pickup the percent added (0 as it starts); regen health a minute
   *   run     the run's own number: the hit, the reach in pixels, seconds, health, pixels a second, the
   *           pickup radius, regen, shield
   *   base    where it starts (the attack's level, PLAYER_HP), or null for a percent row
   *   parts   only the sources that add something: % for dmg, area, cd, speed, pickup (a card its own
   *           %, multiplied in), as it is for hp, regen and shield; a stat's part names it (id)
   * The move's row adds slot, lv (0: not learned, or not drawn yet in a run), cap (how far a run can
   * draw it: its level in the tree, st.moveCap in a run; a run starts without it), cd (s, or null when
   * it rides on every shot), side (extra arrows) and pct (its hit as a percent of the attack's: its one part).
   */
  function sheet(heroId, parts, st) {
    const hero = HEROES.find(function (h) { return h.id === heroId; }) || HEROES[0], w = hero.weapon, P = parts || {};
    const skills = Skills.ON && P.skills ? Skills.clean(hero.id, P.skills) : {};
    const put = Skills.cleanAttrs(P.attrs);
    const by = {
      skill: Object.keys(skills).length ? Skills.statTotals(hero.id, skills) : {},
      gear: cleanGear(P.gear), charm: cleanGear(P.charm), book: cleanGear(P.book),
    };
    const all = {};
    for (const src of ['gear', 'charm', 'book']) for (const k of Object.keys(by[src])) all[k] = (all[k] || 0) + by[src][k];
    const tot = statTotals(hero, skills, all, put);
    const attrBy = {};
    for (const id of Skills.ATTRS.ids) if (put[id]) attrBy[id] = Skills.attrTotals(hero.id, { [id]: put[id] });
    const p = st ? st.player : null;
    const cardOf = function (row) {
      const id = SHEET_CARD[row], lv = p ? p.passives[id] || 0 : 0;
      return id === 'stew' ? PASSIVES.stew.hp * lv : PASSIVES[id].pct * lv;
    };
    const mul = function (k) { return 1 + (tot[k] || 0) / 100; };
    const rows = [];
    const row = function (id, value, run, base, stat, card) {
      const out = [];
      const add = function (src, v, sid) { if (v) out.push(sid ? { src: src, v: v, id: sid } : { src: src, v: v }); };
      if (stat) {
        add('skill', by.skill[stat] || 0);
        for (const id2 of Skills.ATTRS.ids) if (attrBy[id2]) add('attr', attrBy[id2][stat] || 0, id2);
        for (const src of ['gear', 'charm', 'book']) add(src, by[src][stat] || 0);
      }
      add('card', card || 0);
      const r = { id: id, value: value, run: run, base: base, parts: out };
      rows.push(r);
      return r;
    };
    const W = WEAPONS[w], L = W.levels[(p ? p.weapons[w] || 1 : 1) - 1], area = AREA_STAT[w];
    const dmgCard = cardOf('dmg'), dmg = L.dmg * mul(w + '.dmg') * (1 + dmgCard / 100);
    row('dmg', dmg, dmg, L.dmg, w + '.dmg', dmgCard);
    const reach = L[area] != null ? L[area] : W[area];
    row('area', (mul(w + '.' + area) - 1) * 100, reach * mul(w + '.' + area), null, w + '.' + area, 0);
    row('cd', L.cd * mul(w + '.cd'), L.cd * mul(w + '.cd'), L.cd, w + '.cd', 0);
    const slot = Skills.activeSlot(hero.id);
    if (slot) {
      const lv = st ? (st.act ? st.act.lv : 0) : (skills[slot] || 0);
      const V = function (k) { return lv ? Skills.val(slot, k, lv) : 0; };
      const m = { id: 'move', slot: slot, lv: lv, cap: st ? st.moveCap || 0 : skills[slot] || 0, value: (dmg * V('pct')) / 100, run: (dmg * V('pct')) / 100, base: null, parts: [],
        cd: V('cd') || null, side: V('side') || null, pct: V('pct') };
      if (lv) m.parts.push({ src: 'attack', v: V('pct') });
      rows.push(m);
    }
    const hpCard = cardOf('hp'), hp = PLAYER_HP + (tot['player.hp'] || 0) + hpCard;
    row('hp', hp, hp, PLAYER_HP, 'player.hp', hpCard);
    const spCard = cardOf('speed'), sp = mul('player.speed') * (1 + spCard / 100);
    row('speed', (sp - 1) * 100, PLAYER_SPEED * sp, null, 'player.speed', spCard);
    const puCard = cardOf('pickup'), pu = mul('player.pickup') * (1 + puCard / 100);
    row('pickup', (pu - 1) * 100, PICKUP_R * pu, null, 'player.pickup', puCard);
    const regen = Math.max(0, tot['player.regen'] || 0), shield = Math.max(0, tot['player.shield'] || 0);
    row('regen', regen, regen, null, 'player.regen', 0);
    row('shield', shield, shield, null, 'player.shield', 0);
    return rows;
  }

  // Each job's own skill (skills.js ACTIVE, read with Skills.val): whirl, freeze and pillar go off
  // on their own clock (st.act) once something is in reach; multi rides on every shot. Nothing
  // here draws a random number, and without the skill none of it runs, so a run without it plays
  // exactly as before.
  const ACTIVE_SKILLS = Object.freeze(['whirl', 'multi', 'freeze', 'pillar']);

  // What can hit a monster, for st.dealt and the end's table: the four attacks, each job's own
  // skill and the chest's blast. Counting changes nothing in a run.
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

  /** A number in [0, 1) from two integers: each monster's own rhythm, without touching the spawn PRNG. */
  function hash01(a, b) {
    let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13) ^ Math.imul(b | 0, 0xc2b2ae35), 0x27d4eb2f);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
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
   *         stage (a STAGES id; the first mountain when missing or unknown),
   *         skills ({ slot: level }, optional), gear ({ statId: total }, optional: items.js
   *         gearTotals), attrs ({ str, agi, int, spi }: the points put into stats (素質), optional;
   *         the start adds nothing), loot (items.js lootRules: the place's sack tables and the
   *         character's empty-sack count; optional: without it no sack falls), charms (book.js
   *         charmRules: beast -> its charm table this run; optional: without it no charm is
   *         drawn), god (test only),
   *         noSpawn (test only) }
   * The run keeps the commitment that was shown before it started, so the end-of-run
   * check compares the revealed seed with that, not with a value recomputed later.
   * Skills are cleaned and turned into multipliers once, here; they stay the same for the
   * whole run and st.skills keeps them as part of the run's record. With Skills.ON false
   * they are ignored. Gear and the points put into stats add to the same totals before they
   * become multipliers (one sum per stat, never multiplied by each other); st.gear keeps what
   * gear added, st.attrs the character's stats (start and points) for the run's record.
   */
  function createGame(opts) {
    const hero = HEROES.find(function (h) { return h.id === opts.heroId; }) || HEROES[0];
    const skills = Skills.ON && opts.skills ? Skills.clean(hero.id, opts.skills) : {};
    const gear = cleanGear(opts.gear);
    const put = Skills.cleanAttrs(opts.attrs);
    const tot = statTotals(hero, skills, gear, put);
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
    const place = Object.hasOwn(STAGES, opts.stage) ? STAGES[opts.stage] : STAGES.beckon;
    const st = {
      hero: hero,
      stage: place.id,
      stageDef: place,
      tick: 0,
      time: 0,
      phase: 'play', // play | levelup | chest | won | lost
      rng: mulberry32(opts.gameplaySeed >>> 0),
      view: { w: opts.viewW || 1280, h: opts.viewH || 720 },
      god: !!opts.god,
      noSpawn: !!opts.noSpawn,
      skills: skills,
      gear: Object.freeze(gear),
      attrs: Object.freeze(Skills.attrValues(hero.id, put)),
      mods: mods,
      // The job's own move (7d): none at the start, and only a move learned in the tree is drawn. Its
      // first card brings level 1, each one after a level more up to its level in the tree (moveCap);
      // the legend chest can take it past that, to MAX_LEVEL. Taking its card does not use up the
      // level-up (chooseLevelUp). act: { slot, lv, t: its clock } once drawn.
      act: null,
      moveSlot: own,
      moveCap: ownLv,
      // Its card comes first, without a draw, in the run's first level-up until a card is taken there
      // (drawOffer), so a new player meets the move at once (jobs.md 第 11b 塊). null after that.
      lead: ownLv > 0 ? 'm:' + own : null,
      player: {
        x: 0, y: 0, r: PLAYER_R, hp: PLAYER_HP + mods.hp, maxHp: PLAYER_HP + mods.hp, inv: 0,
        shield: mods.shield, shieldT: 0, regenAcc: 0, // a charm's shield (full at the start) and healing (charmStep)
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
      waves: [],    // the Swordsman's crescents in flight: { x, y, a, vx, vy, life, half, dmg, hits }
      drum: null,   // his War Drum while it sounds: { x, y, t, end, next (beat), r, dmg, seq }
      rains: [],    // the Archer's Arrow Rain on the ground: { x, y, r, t (left), dur, next (its next hit), dmg }
      caltrops: [], // the Archer's caltrops on the ground: { x, y, r, t (left), dur, dmg, stop, hits (ids) }
      stars: [],
      pulses: [],
      shots: [],    // { kind: 'ink' | 'fruit', x, y, vx, vy, r, dmg, life, src }
      // marked spots and lines that burst: { kind: 'dive' | 'ray', x, y, r (a ray: half its width),
      // dmg, t (left), max, fx, fy (whose), src, a, len (a ray: its cross's turn and each arm's length) }
      bombs: [],
      glow: [],     // a boss's flowers to light next: { t (when), i (which flower) }
      glowNext: 0,  // the flower the next volley starts at
      ws: { slashCd: 0.5, cuts: [], arrowCd: 0.4, starCd: 0.6, lampCd: 0.3, waveCd: 0.4, slamCd: 0.6, slamSeq: 0, cryCd: 0.5, drumSeq: 0, rainCd: 0.6, caltropCd: 0.5, galeCd: 0.3 },
      grid: { head: new Int32Array(GRID * GRID), next: new Int32Array(1024), ox: 0, oy: 0 },
      qa: [], qb: [], qc: [],
      mixW: new Float64Array(place.mix.length),
      spawnAcc: 0,
      nextEliteAt: ELITE_EVERY,
      nextRingAt: place.ring.first,
      boss: null,
      bossSpawnTime: null,
      kills: 0,
      tally: {},  // monsters defeated by type, elites and the boss included: for drops and the bestiary
      met: {},    // every kind of monster that came this run (the book's 見): type -> 1
      charms: cleanCharms(opts.charms), // the charm tables this run, or null: no charm is drawn
      charmDraws: [], // { type, k, table, got }: each kind's charm, drawn as its first one fell (drawCharmFor)
      sacks: [],  // { kind: 'elite' | 'boss', type, t, k, table, id, rare }: drawn as it fell (dropSack); pieces at the end (items.js)
      loot: cleanLoot(opts.loot), // the sack tables and the empty-sack count as it goes, or null: no sack falls
      bonusAcc: 0,
      gemMerge: 0,
      nextId: 1,
      pulseSeq: 0,
      pendingLevelUps: 0,
      pendingChests: 0,
      offer: null,
      chestOffer: null,
      offerSeq: 0,
      // The card tools (Fair.CARD_TOOLS): uses left, the cards out of this run's pool, the pinned ones.
      tools: { reroll: Fair.CARD_TOOLS.reroll, banish: Fair.CARD_TOOLS.banish, pin: Fair.CARD_TOOLS.pin },
      banned: [],
      pins: [],
      fair: {
        serverSeed: S,
        commitment: opts.commitment != null ? String(opts.commitment).toLowerCase() : C,
        playerSeed: String(opts.playerSeed),
        nextDraw: 0,
        nextSack: 0, // the sacks' own line of draws (Fair.drawSack)
        nextCharm: 0, // the charms' own line of draws (Fair.drawCharm)
        log: [],
      },
      stats: { spawned: 0, levelUps: 0, chests: 0, elites: 0, hits: 0, damageTaken: 0, maxAlive: 0, healed: 0, regrown: 0, cut: 0 },
      dealt: {}, // health each attack took off monsters this run, by what hit (DEALT_BY): the end's table
      taken: {}, // health each kind of monster took off you this run, by its kind (its own hits, shots and bombs): the end's table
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
      if (e.dead || e.under) continue; // a boss while under cannot be touched or hit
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

  /**
   * A new monster at (x, y). hpMul: its health multiplier; missing = how hard monsters are at
   * this time in this place. Each one gets its own rhythm (when it leaps, which side it turns)
   * from its id, so a behavior never shifts where monsters appear.
   */
  function spawnEnemy(st, type, x, y, hpMul) {
    const T = ENEMY_TYPES[type];
    if (!T) throw new Error('unknown monster type ' + type);
    const mul = hpMul || hpScale(st.time) * st.stageDef.hpMul;
    const hp = Math.round(T.hp * mul);
    const id = st.nextId++;
    const e = {
      id: id, type: type, x: x, y: y, vx: 0, vy: 0,
      hp: hp, maxHp: hp, r: T.r, dmg: T.dmg,
      speed: T.speed * (0.92 + 0.16 * st.rng()),
      flash: 0, pulseMark: 0,
      dead: false, big: T.r > SMALL_MAX_R, elite: !!T.elite, boss: !!T.boss,
      cx: 0, cy: 0, cdShot: 0, cdSpawn: 0,
      mv: MV[T.move || 'chase'], push: T.push != null ? T.push : T.boss ? 0.04 : T.elite ? 0.25 : 1,
      mode: 0,      // the step of its move: hop 1 = in the air; zigzag = its side; root 1 = up its tree;
                    // lunge 1 aim (the shout), 2 dash, 3 rest; roll 1 = stopped (singing)
      timer: 0, ax: 0, ay: 0, ph: 0, spin: 1,
      dive: !!(T.boss && BOSSES[type] && BOSSES[type].dive), dives: 0, under: false,
      heads: T.boss && BOSSES[type] && BOSSES[type].heads ? BOSSES[type].heads.first : 0, // a boss with heads (九頭蛇): how many it has now (surface); 0 for every other
      // set here, never added later: a field added after the monster is made sends the browser to a
      // slow path for every monster (12/8: a run took 3.5 times as long). All read as "none" at 0.
      slamMark: 0, frz: 0, daze: 0, // Ground Slam's crack it was last hit by (seqs start at 1), stopped and reeling until
      lure: 0, lureEnd: 0,          // War Drum: the drum that called it (seqs start at 1), until when
      slowT: 0, slow: 0,            // Freeze on a boss: slowed for slowT s, by slow
    };
    switch (e.mv) {
      case MV.wiggle: e.ph = hash01(id, 1) * Math.PI * 2; break;
      case MV.hop: e.timer = hash01(id, 2) * MOVE.hop.rest; break;
      case MV.zigzag: e.mode = hash01(id, 3) < 0.5 ? 0 : 1; e.timer = MOVE.zigzag.min + (MOVE.zigzag.max - MOVE.zigzag.min) * hash01(id, 4); break;
      case MV.coil: e.spin = hash01(id, 5) < 0.5 ? -1 : 1; break;
      case MV.roll: e.mode = 1; e.timer = 0.3; break;
    }
    st.enemies.push(e);
    if (e.big) st.bigs.push(e);
    st.stats.spawned++;
    st.met[type] = 1;
    return e;
  }

  function pickEnemyType(st, t) {
    const mix = st.stageDef.mix, w = st.mixW;
    let sum = 0;
    for (let i = 0; i < mix.length; i++) {
      const m = mix[i];
      w[i] = t < m[1] ? 0 : m[3] ? Math.min(m[2], (t - m[1]) / m[3]) : m[2];
      sum += w[i];
    }
    let u = st.rng() * sum;
    for (let i = 0; i < mix.length - 1; i++) if ((u -= w[i]) < 0) return mix[i][0];
    return mix[mix.length - 1][0];
  }

  /** A crowd of the place's small beasts (its ring's type) closes in from every side at once. */
  function spawnRing(st) {
    const p = st.player, type = st.stageDef.ring.type;
    const count = Math.min(40, 18 + Math.floor(st.time / 12));
    const radius = Math.max(st.view.w, st.view.h) * 0.62;
    for (let i = 0; i < count; i++) {
      if (st.enemies.length >= MAX_ALIVE) break;
      const a = (Math.PI * 2 * i) / count;
      spawnEnemy(st, type, p.x + Math.cos(a) * radius, p.y + Math.sin(a) * radius);
    }
    pushEvent(st, { t: 'ring' });
  }

  // Places left empty in a ring of trees, all on the side you are heading: the way out (stages.md).
  const GROVE_GAP = 2;

  /**
   * White gibbons drop into a ring of trees around you, already up them, leaving one wide gap where
   * you are walking (where you face when you stand still), so you can see at once where to run.
   */
  function spawnGrove(st) {
    const p = st.player;
    const count = Math.min(12, 8 + Math.floor(st.time / 60));
    const radius = Math.max(170, Math.min(320, Math.min(st.view.w, st.view.h) * 0.42));
    const step = (Math.PI * 2) / (count + GROVE_GAP), way = Math.atan2(p.faceY, p.faceX);
    for (let i = 0; i < count; i++) {
      if (st.enemies.length >= MAX_ALIVE) break;
      const a = way + step * (i + (GROVE_GAP + 1) / 2);
      const e = spawnEnemy(st, 'gibbon', p.x + Math.cos(a) * radius, p.y + Math.sin(a) * radius);
      e.mode = 1;
      e.cdShot = 1.2;
    }
    pushEvent(st, { t: 'ring' });
  }

  /** In view, 220 to 330 from you to one side along the screen's long side: where a boss grows. */
  function nearSpot(st) {
    const p = st.player, long = Math.max(st.view.w, st.view.h);
    const dist = Math.max(220, Math.min(330, long * 0.36));
    const side = st.rng() < 0.5 ? -1 : 1;
    const off = (st.rng() - 0.5) * 0.3 * Math.min(st.view.w, st.view.h);
    return st.view.w >= st.view.h ? { x: p.x + side * dist, y: p.y + off } : { x: p.x + off, y: p.y + side * dist };
  }

  /** The place's boss at 4:30: off screen, or (bossNear) growing out of the ground in view. */
  function spawnBoss(st) {
    const S = st.stageDef, B = BOSSES[S.boss];
    const pos = S.bossNear ? nearSpot(st) : spawnPoint(st, 140);
    const b = spawnEnemy(st, S.boss, pos.x, pos.y, 1);
    b.cdShot = (B.ink || B.rays).first;
    b.cdSpawn = B.minions.first;
    st.boss = b;
    st.bossSpawnTime = st.time;
    pushEvent(st, { t: 'boss' });
  }

  function spawnStep(st) {
    if (st.noSpawn) return;
    const t = st.time, S = st.stageDef;
    if (!st.boss && t >= BOSS_TIME) spawnBoss(st);
    if (t >= st.nextEliteAt) {
      st.nextEliteAt += ELITE_EVERY;
      const pos = spawnPoint(st, 80);
      spawnEnemy(st, S.elite, pos.x, pos.y);
      st.stats.elites++;
      pushEvent(st, { t: 'elite' });
    }
    if (!st.boss && t >= st.nextRingAt) {
      st.nextRingAt += S.ring.every;
      if (S.ring.kind === 'grove') spawnGrove(st);
      else spawnRing(st);
    }
    let rate = spawnRate(t) * S.rateMul;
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

  /** How fast you walk now: your boots, tailwind and skills included. */
  function playerSpeed(st) {
    return PLAYER_SPEED * st.mods.speed * (1 + (PASSIVES.tailwind.pct / 100) * st.player.passives.tailwind);
  }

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
    const sp = playerSpeed(st);
    p.x += dx * sp * DT;
    p.y += dy * sp * DT;
    if (p.inv > 0) p.inv = Math.max(0, p.inv - DT);
  }

  /**
   * What a charm does as time goes (mods.regen, mods.shield; nothing at 0): health back, a point at a
   * time, regen points every REGEN_EVERY s while you are hurt; the shield full again once its time is up.
   */
  function charmStep(st) {
    const p = st.player, m = st.mods;
    if (m.regen > 0 && p.hp < p.maxHp) {
      p.regenAcc += (m.regen / REGEN_EVERY) * DT;
      if (p.regenAcc >= 1) {
        const before = p.hp;
        p.hp = Math.min(p.maxHp, p.hp + 1);
        p.regenAcc -= 1;
        st.stats.healed += p.hp - before;
        pushEvent(st, { t: 'heal', v: p.hp - before });
      }
    }
    if (p.shieldT > 0) {
      p.shieldT -= DT;
      if (p.shieldT <= 0) {
        p.shieldT = 0;
        p.shield = m.shield;
        pushEvent(st, { t: 'shield' });
      }
    }
  }

  const WIGGLE_W = (Math.PI * 2) / MOVE.wiggle.period;

  /** A white gibbon's fruit (棪, red like a crab apple), thrown at where you stand now. */
  function throwFruit(st, e, ux, uy) {
    const S = MOVE.root.fruit;
    st.shots.push({
      kind: 'fruit', x: e.x + ux * e.r, y: e.y + uy * e.r, vx: ux * S.speed, vy: uy * S.speed,
      r: S.r, dmg: S.dmg, life: S.life, src: e.type,
    });
  }

  function moveEnemies(st) {
    const p = st.player, es = st.enemies, dr = st.drum;
    const damp = Math.exp(-7 * DT);
    const farX = st.view.w * 1.1 + 200, farY = st.view.h * 1.1 + 200;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.dead || e.under) continue; // a boss while under moves in bossStep
      const dx = p.x - e.x, dy = p.y - e.y;
      if (!e.big && (dx > farX || dx < -farX || dy > farY || dy < -farY)) {
        // Left far behind: come back in from the edge of the view, starting its move over.
        const pos = spawnPoint(st, 60);
        e.x = pos.x; e.y = pos.y; e.vx = 0; e.vy = 0;
        e.mode = e.mv === MV.zigzag ? e.mode : 0;
        e.dmg = ENEMY_TYPES[e.type].dmg;
        continue;
      }
      if (e.frz > 0) { // frozen (the Mage's Freeze): it stays where it is, even when hit
        e.frz -= DT; e.vx = 0; e.vy = 0;
        if (e.flash > 0) e.flash -= DT;
        continue;
      }
      if (dr && e.lure === dr.seq && st.time < e.lureEnd) { // War Drum: it goes to stand round the drum, not after you
        const lx = dr.x - e.x, ly = dr.y - e.y, ld = Math.sqrt(lx * lx + ly * ly) || 1;
        const sp = e.speed * (e.slowT > 0 ? 1 - e.slow : 1) * DT, go = Math.min(sp, Math.max(0, ld - WEAPONS.cry.ring - e.r));
        if (e.slowT > 0) e.slowT -= DT;
        let mx = (lx / ld) * go, my = (ly / ld) * go;
        // It keeps off you: on its way it goes round you, not through you, and steps back when the
        // crowd at the drum pushes it onto you (12/8: walking through you made the drum hurt you).
        const pd = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / pd, uy = dy / pd, keep = p.r + e.r + 12;
        if (pd < keep + 30) {
          const at = mx * ux + my * uy;
          if (at > 0) { // the step comes at you: the same step, round you, on the drum's side
            const s = uy * lx - ux * ly > 0 || (uy * lx - ux * ly === 0 && (i & 1)) ? 1 : -1;
            mx += -ux * at + uy * s * at; my += -uy * at - ux * s * at;
          }
          if (pd < keep) { const out = Math.min(sp, keep - pd); mx -= ux * out; my -= uy * out; }
        }
        e.x += mx + e.vx * DT;
        e.y += my + e.vy * DT;
        e.vx *= damp; e.vy *= damp;
        if (e.flash > 0) e.flash -= DT;
        continue;
      }
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      let ux = dx / d, uy = dy / d, sp = e.speed;
      if (e.slowT > 0) { e.slowT -= DT; sp *= 1 - e.slow; } // a boss is only slowed, never frozen
      if (e.big && d > FAR) sp = e.boss && sp > 0 ? Math.max(sp * 3, playerSpeed(st) * BOSS_CATCH) : sp * 3; // left behind: catch up
      else {
        switch (e.mv) {
          case MV.wiggle: { // swims from side to side on its way to you
            const s = Math.sin(e.ph + st.time * WIGGLE_W) * MOVE.wiggle.side;
            const nx = ux - uy * s, ny = uy + ux * s;
            ux = nx; uy = ny;
            break;
          }
          case MV.rage: // fins flared after a hit: faster for a moment
            if (e.timer > 0) { e.timer -= DT; sp *= MOVE.rage.mul; }
            break;
          case MV.hop: { // a short rest, then a leap at where you were when it jumped
            const H = MOVE.hop;
            e.timer -= DT;
            if (e.timer <= 0) {
              if (e.mode === 0) { e.mode = 1; e.timer += H.leap; e.ax = ux; e.ay = uy; }
              else { e.mode = 0; e.timer += H.rest; }
            }
            if (e.mode === 1) { ux = e.ax; uy = e.ay; sp *= H.leapMul; } else sp *= H.restMul;
            break;
          }
          case MV.zigzag: { // sideways: 45 degrees off, changing side now and then
            const Z = MOVE.zigzag;
            e.timer -= DT;
            if (e.timer <= 0) { e.mode ^= 1; e.timer += Z.min + (Z.max - Z.min) * hash01(e.id, st.tick); }
            const s = e.mode ? 1 : -1;
            const nx = (ux - s * uy) * Math.SQRT1_2, ny = (uy + s * ux) * Math.SQRT1_2;
            ux = nx; uy = ny;
            break;
          }
          case MV.coil: { // circles you, closing in, then strikes
            const C = MOVE.coil;
            if (d > C.near && d < C.far) {
              const nx = C.radial * ux - C.around * uy * e.spin, ny = C.radial * uy + C.around * ux * e.spin;
              const n = Math.sqrt(nx * nx + ny * ny);
              ux = nx / n; uy = ny / n;
            }
            break;
          }
          case MV.root: { // walks up, climbs a tree and throws; climbs down when you get away
            const R = MOVE.root;
            if (e.mode === 0) {
              if (d <= R.stop) { e.mode = 1; e.cdShot = R.first; }
            } else if (d > R.go) {
              e.mode = 0;
            }
            if (e.mode === 1) {
              sp = 0;
              e.cdShot -= DT;
              if (e.cdShot <= 0) { e.cdShot += R.every; throwFruit(st, e, ux, uy); }
            }
            break;
          }
          case MV.lunge: { // stops and shouts (a line shows where), swoops along it, rests
            const L = MOVE.lunge;
            e.cdShot -= DT;
            if (e.mode === 0) {
              if (d <= L.reach && e.cdShot <= 0) { e.mode = 1; e.timer = L.aim; e.ax = ux; e.ay = uy; e.cdShot = L.every; }
            } else {
              e.timer -= DT;
              if (e.timer <= 0) {
                if (e.mode === 1) { e.mode = 2; e.timer += L.dash; e.dmg = L.dmg; }
                else if (e.mode === 2) { e.mode = 3; e.timer += L.rest; e.dmg = ENEMY_TYPES[e.type].dmg; }
                else e.mode = 0;
              }
            }
            if (e.mode === 2) { ux = e.ax; uy = e.ay; sp *= L.mul; }
            else if (e.mode !== 0) sp = 0;
            break;
          }
          case MV.roll: { // gallops straight where you were, stops and sings, aims again
            const Ro = MOVE.roll;
            e.timer -= DT;
            if (e.timer <= 0) {
              if (e.mode === 1) { e.mode = 0; e.timer += Ro.roll; e.ax = ux; e.ay = uy; }
              else { e.mode = 1; e.timer += Ro.wobble; }
            }
            if (e.mode === 0) { ux = e.ax; uy = e.ay; } else sp = 0;
            break;
          }
          case MV.still:
            sp = 0;
            break;
        }
      }
      const stop = d < (p.r + e.r) * 0.5 ? 0 : 1;
      e.x += (ux * sp * stop + e.vx) * DT;
      e.y += (uy * sp * stop + e.vy) * DT;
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

  /** src: the kind of monster whose touch, shot or bomb it was, so the end can show what hurt you most. */
  function hurtPlayer(st, amount, src) {
    const p = st.player;
    if (p.inv > 0 || st.phase !== 'play') return;
    p.inv = INVULN;
    st.stats.hits++;
    if (p.shield > 0) { // a charm's shield takes the hit first; it is full again SHIELD_BACK s after its first hit
      const took = Math.min(p.shield, amount);
      p.shield -= took;
      amount -= took;
      if (!(p.shieldT > 0)) p.shieldT = SHIELD_BACK;
      pushEvent(st, { t: 'block', v: took, left: p.shield });
      if (amount <= 0) return;
    }
    pushEvent(st, { t: 'hurt', v: amount });
    if (st.god) return;
    if (src) st.taken[src] = (st.taken[src] || 0) + Math.min(amount, p.hp); // only the health it really took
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
    if (e.dead || e.under) return;
    const dmg = Math.max(1, Math.round(amount));
    st.dealt[src] = (st.dealt[src] || 0) + Math.min(dmg, e.hp); // only the health it really took
    e.hp -= dmg;
    e.flash = 0.1;
    pushEvent(st, { t: 'dmg', x: e.x, y: e.y - e.r, v: dmg });
    if (knock > 0 && e.push > 0 && !(e.mv === MV.root && e.mode === 1)) { // one up a tree stays put
      const dx = e.x - fromX, dy = e.y - fromY;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const k = knock * e.push;
      e.vx += (dx / d) * k;
      e.vy += (dy / d) * k;
    }
    if (e.hp <= 0) killEnemy(st, e);
    else if (e.mv === MV.rage) e.timer = MOVE.rage.time;
    else if (e.dive) maybeDive(st, e);
  }

  /** A boss that sinks when hurt: past one of its marks it goes under (once, however many marks one hit crosses). */
  function maybeDive(st, b) {
    const at = BOSSES[b.type].dive.at, f = b.hp / b.maxHp;
    if (b.dives >= at.length || f > at[b.dives]) return;
    while (b.dives < at.length && f <= at[b.dives]) b.dives++;
    b.under = true;
    b.mode = 0;
    b.timer = 0;
    b.vx = 0; b.vy = 0;
    pushEvent(st, { t: 'dive', x: b.x, y: b.y });
  }

  /** A monster that breaks into pieces: they bounce apart across your line toward it. */
  function splitInto(st, e, type, n) {
    const p = st.player;
    const a0 = Math.atan2(p.y - e.y, p.x - e.x) + Math.PI / 2;
    for (let i = 0; i < n; i++) {
      if (st.enemies.length >= MAX_ALIVE) break;
      const a = a0 + (Math.PI * 2 * i) / n;
      const c = spawnEnemy(st, type, e.x + Math.cos(a) * e.r * 0.5, e.y + Math.sin(a) * e.r * 0.5);
      c.vx = Math.cos(a) * SPLIT_PUSH;
      c.vy = Math.sin(a) * SPLIT_PUSH;
    }
  }

  /** An ink drop on the ground: what a beast leaves when it is defeated (its XP). */
  function dropGem(st, x, y, v) {
    const gems = st.gems;
    if (gems.length >= GEM_CAP) {
      // Too many on the ground: the one lying farthest from you moves here with its value added,
      // so the light still falls where the monster broke up (a whole screen broken at once too)
      // and none is lost. One already flying to you keeps flying.
      const p = st.player;
      let far = -1, best = -1;
      for (let i = 0; i < gems.length; i++) {
        const g = gems[i];
        if (g.mag) continue;
        const dx = g.x - p.x, dy = g.y - p.y, d2 = dx * dx + dy * dy;
        if (d2 > best) { best = d2; far = i; }
      }
      if (far < 0) { // every one is flying to you: add it to one of them
        st.gemMerge = (st.gemMerge + 1) % gems.length;
        gems[st.gemMerge].v += v;
        return;
      }
      const g = gems[far];
      g.x = x; g.y = y; g.v += v;
      return;
    }
    gems.push({ x: x, y: y, v: v, mag: false, sp: 0 });
  }

  /**
   * The sack an elite or the boss leaves, drawn now (Fair.drawSack, on the sacks' own line, so the
   * run's other draws keep their numbers) from the table st.loot names: the boss's own; an
   * elite's without the empty sack for a character's first one and after sureAfter empty ones
   * in a row, else its usual one. An empty draw leaves nothing; a sack shows its rarity as it
   * falls (the 'sack' event) and the end screen turns it over. No st.loot: nothing falls.
   */
  function dropSack(st, e) {
    const L = st.loot;
    if (!L) return null;
    const kind = e.boss ? 'boss' : 'elite';
    const table = kind === 'boss' ? L.boss : L.streak == null || L.streak >= L.sureAfter ? L.sure : L.elite;
    const f = st.fair, entry = Fair.drawSack(f.serverSeed, f.playerSeed, f.nextSack, table);
    f.nextSack += 1;
    f.log.push(entry);
    const id = entry.pickedIds[0];
    if (kind === 'elite') L.streak = id === 'none' ? (L.streak || 0) + 1 : 0;
    if (id === 'none') return null;
    const sack = { kind: kind, type: e.type, t: st.time, k: entry.n, table: table, id: id, rare: Number(id.slice(id.lastIndexOf('.') + 1)) };
    st.sacks.push(sack);
    pushEvent(st, { t: 'sack', kind: kind, rare: sack.rare, k: sack.k, x: e.x, y: e.y }); // k: its number, for the coins over it (items.js coins)
    return sack;
  }

  /**
   * A beast's charm (獸身上的東西), drawn the moment the run's first one of its kind falls
   * (Fair.drawCharm, on the charms' own line, so the run's other draws keep their numbers) from the
   * table st.charms names for it. Nothing shows in the run: the end page turns it over.
   */
  function drawCharmFor(st, type) {
    const table = st.charms && st.charms[type];
    if (!table) return null;
    const f = st.fair, entry = Fair.drawCharm(f.serverSeed, f.playerSeed, f.nextCharm, table);
    f.nextCharm += 1;
    f.log.push(entry);
    const d = { type: type, k: entry.n, table: table, got: entry.pickedIds[0] !== 'none' };
    st.charmDraws.push(d);
    return d;
  }

  function killEnemy(st, e) {
    e.dead = true;
    e.hp = 0;
    st.kills++;
    st.tally[e.type] = (st.tally[e.type] || 0) + 1;
    if (st.tally[e.type] === 1) drawCharmFor(st, e.type);
    pushEvent(st, { t: 'kill', x: e.x, y: e.y, type: e.type });
    if (e.boss || e.elite) dropSack(st, e);
    if (e.boss) return;
    const T = ENEMY_TYPES[e.type];
    let v = T.xp;
    if (T.luck && st.rng() < T.luck[0]) v = T.luck[1];
    if (T.split) splitInto(st, e, T.split[0], T.split[1]);
    if (e.elite) {
      dropGem(st, e.x - 14, e.y, 10);
      dropGem(st, e.x + 14, e.y, 10);
      st.chests.push({ id: st.nextId++, x: e.x, y: e.y });
      pushEvent(st, { t: 'chestDrop', x: e.x, y: e.y });
    } else {
      dropGem(st, e.x, e.y, v);
    }
    // Half a drop more for every beast (XP_EXTRA): each whole one drops one more.
    st.bonusAcc += XP_EXTRA;
    if (st.bonusAcc >= 1) {
      st.bonusAcc -= 1;
      dropGem(st, e.x + 10 - 20 * st.rng(), e.y + 10 - 20 * st.rng(), v);
    }
  }

  function contactDamage(st) {
    const p = st.player;
    if (p.inv > 0) return;
    const n = queryCircle(st, p.x, p.y, p.r * 0.8, st.qa);
    let worst = 0, by = null;
    for (let k = 0; k < n; k++) {
      const e = st.qa[k];
      if (e.dmg > worst && !(e.frz > 0)) { worst = e.dmg; by = e.type; } // a frozen one hurts no one
    }
    if (worst > 0) hurtPlayer(st, worst, by);
  }

  // ---------------------------------------------------------------- attacks

  function dmgMul(st) {
    return 1 + (PASSIVES.courage.pct / 100) * st.player.passives.courage;
  }

  /** How far an owned attack reaches now, skills included (slash reach, arrow range, star burst, light ring; the Swordsman's crescent width, crack length, roar). */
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

  // Swordsman ---------------------------------------------------------------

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

  // Swordsman's own ------------------------------------------------------------

  /** Sword Wave: every cd seconds crescents fly at the nearest shot coming at you, else the nearest monster. */
  function waveStep(st, mul) {
    const p = st.player, ws = st.ws, W = WEAPONS.wave, m = st.mods.wave;
    const L = W.levels[p.weapons.wave - 1];
    ws.waveCd -= DT;
    if (ws.waveCd > 0) return;
    let tx = 0, ty = 0, best = W.watch * W.watch, found = false;
    for (let i = 0; i < st.shots.length; i++) {
      const sh = st.shots[i], dx = sh.x - p.x, dy = sh.y - p.y, d2 = dx * dx + dy * dy;
      if (d2 < best && dx * sh.vx + dy * sh.vy < 0) { best = d2; tx = sh.x; ty = sh.y; found = true; } // coming at you
    }
    if (!found) {
      const e = nearestEnemy(st, p.x, p.y, W.range, null);
      if (!e) { ws.waveCd = 0.1; return; }
      tx = e.x; ty = e.y;
    }
    ws.waveCd = L.cd * m.cd;
    const a0 = Math.atan2(ty - p.y, tx - p.x), half = (L.width * m.width) / 2, dmg = L.dmg * mul * m.dmg;
    for (let k = 0; k < L.count; k++) {
      const a = a0 + (k % 2 ? 1 : -1) * W.spread * Math.ceil(k / 2);
      st.waves.push({ x: p.x, y: p.y, a: a, vx: Math.cos(a) * W.speed, vy: Math.sin(a) * W.speed, life: W.range / W.speed, half: half, dmg: dmg, hits: [] });
    }
  }

  /** Crescents in flight: each hurts a monster it passes once, and cuts every shot it meets. */
  function wavesStep(st) {
    const vs = st.waves, W = WEAPONS.wave;
    for (let i = vs.length - 1; i >= 0; i--) {
      const v = vs[i];
      v.x += v.vx * DT;
      v.y += v.vy * DT;
      v.life -= DT;
      const cx = Math.cos(v.a), cy = Math.sin(v.a);
      const n = queryCircle(st, v.x, v.y, v.half + 12, st.qa);
      for (let k = 0; k < n; k++) {
        const e = st.qa[k];
        if (v.hits.indexOf(e.id) !== -1) continue;
        const dx = e.x - v.x, dy = e.y - v.y, along = dx * cx + dy * cy, side = dy * cx - dx * cy;
        if (Math.abs(along) > e.r + 10 || Math.abs(side) > v.half + e.r * 0.5) continue;
        v.hits.push(e.id);
        damageEnemy(st, e, v.dmg, e.x - v.vx, e.y - v.vy, W.push, 'wave'); // pushed along the flight
      }
      const ss = st.shots;
      for (let j = ss.length - 1; j >= 0; j--) {
        const sh = ss[j], dx = sh.x - v.x, dy = sh.y - v.y, along = dx * cx + dy * cy, side = dy * cx - dx * cy;
        if (Math.abs(along) > sh.r + 12 || Math.abs(side) > v.half + sh.r) continue;
        pushEvent(st, { t: 'cut', x: sh.x, y: sh.y });
        st.stats.cut++;
        ss[j] = ss[ss.length - 1];
        ss.pop();
      }
      if (v.life <= 0) {
        vs[i] = vs[vs.length - 1];
        vs.pop();
      }
    }
  }

  /** Ground Slam: cracks from your feet toward the nearest monster; what they cross is hurt and stops a moment. */
  function slamStep(st, mul) {
    const p = st.player, ws = st.ws, W = WEAPONS.slam, m = st.mods.slam;
    const L = W.levels[p.weapons.slam - 1];
    ws.slamCd -= DT;
    if (ws.slamCd > 0) return;
    const len = L.len * m.len;
    const tgt = nearestEnemy(st, p.x, p.y, len, null);
    if (!tgt) { ws.slamCd = 0.1; return; }
    ws.slamCd = L.cd * m.cd;
    const a0 = Math.atan2(tgt.y - p.y, tgt.x - p.x), dmg = L.dmg * mul * m.dmg, hw = W.w / 2, seq = ++ws.slamSeq;
    for (let k = 0; k < L.count; k++) {
      const a = a0 + (k % 2 ? 1 : -1) * W.spread * Math.ceil(k / 2), cx = Math.cos(a), cy = Math.sin(a);
      const n = queryCircle(st, p.x + (cx * len) / 2, p.y + (cy * len) / 2, len / 2 + hw, st.qa);
      for (let q = 0; q < n; q++) {
        const e = st.qa[q];
        if (e.slamMark === seq) continue; // two cracks over one monster: one hit
        const dx = e.x - p.x, dy = e.y - p.y, along = dx * cx + dy * cy, side = dy * cx - dx * cy;
        if (along < -e.r || along > len + e.r || Math.abs(side) > hw + e.r) continue;
        e.slamMark = seq;
        damageEnemy(st, e, dmg, p.x, p.y, 0, 'slam');
        if (e.dead || e.boss) continue;
        const d = e.elite ? L.stop / 2 : L.stop;
        e.frz = Math.max(e.frz || 0, d);
        e.daze = Math.max(e.daze || 0, st.time + d); // until when it reels (the look; e.frz stops it)
      }
      pushEvent(st, { t: 'crack', x: p.x, y: p.y, a: a, len: len, w: W.w });
    }
  }

  /** A monster the War Drum calls: it stops what it was doing and goes to the drum (an elite for half as long). */
  function lure(st, e, dr) {
    if (e.dead || e.boss || e.lure === dr.seq) return;
    e.lure = dr.seq;
    e.lureEnd = e.elite ? Math.min(dr.end, dr.t + (dr.end - dr.t) / 2) : dr.end;
    // its move starts over when it is let go: a gibbon climbs down, a dove's swoop stops, an oxfin
    // rests before it leaps, a songstripe stops and aims at you (not on the way it was galloping)
    if (e.mv === MV.roll) { e.mode = 1; e.timer = MOVE.roll.wobble; }
    else if (e.mv === MV.hop) { e.mode = 0; e.timer = MOVE.hop.rest; }
    else if (e.mv !== MV.zigzag) e.mode = 0;
    e.dmg = ENEMY_TYPES[e.type].dmg;
  }

  /** War Drum: with a monster in reach, every cd seconds a drum goes in toward the crowd; while it sounds it calls them round it and each beat hurts the ones there. */
  function cryStep(st, mul) {
    const p = st.player, ws = st.ws, W = WEAPONS.cry, m = st.mods.cry;
    const L = W.levels[p.weapons.cry - 1];
    let dr = st.drum;
    if (dr && st.time >= dr.end) dr = st.drum = null;
    if (dr && st.time >= dr.next) {
      dr.next += W.beat;
      const n = queryCircle(st, dr.x, dr.y, dr.r, st.qa);
      for (let k = 0; k < n; k++) {
        const e = st.qa[k], dx = e.x - dr.x, dy = e.y - dr.y;
        if (dx * dx + dy * dy <= (W.hurt + e.r) * (W.hurt + e.r)) damageEnemy(st, e, dr.dmg, dr.x, dr.y, 0, 'cry');
        lure(st, e, dr); // one that has come near since is called too
      }
      pushEvent(st, { t: 'drum', x: dr.x, y: dr.y });
    }
    ws.cryCd -= DT;
    if (ws.cryCd > 0) return;
    const r = L.radius * m.radius;
    const n = queryCircle(st, p.x, p.y, r, st.qa);
    // toward the crowd: the sum of the ways to each one in reach; when they are all round you, the nearest
    let sx = 0, sy = 0, near = null, nd = Infinity;
    for (let k = 0; k < n; k++) {
      const e = st.qa[k];
      if (e.boss) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      sx += dx / d; sy += dy / d;
      if (d < nd) { nd = d; near = e; }
    }
    if (!near) { ws.cryCd = 0.1; return; } // nothing it can call (a boss never comes)
    ws.cryCd = L.cd * m.cd;
    const a = Math.sqrt(sx * sx + sy * sy) > 0.5 ? Math.atan2(sy, sx) : Math.atan2(near.y - p.y, near.x - p.x);
    dr = st.drum = { x: p.x + Math.cos(a) * W.place, y: p.y + Math.sin(a) * W.place, t: st.time, end: st.time + L.dur, next: st.time + W.beat, r: r, dmg: L.dmg * mul * m.dmg, seq: ++ws.drumSeq };
    const c = queryCircle(st, dr.x, dr.y, r, st.qa);
    for (let k = 0; k < c; k++) lure(st, st.qa[k], dr);
    pushEvent(st, { t: 'cry', x: dr.x, y: dr.y, r: r, dur: L.dur });
  }

  // Archer's own --------------------------------------------------------------

  /** A monster slowed by the Archer's arrows for a while: by s, an elite half as much, the boss a quarter (the most slowing counts). */
  function slowDown(e, s, t) {
    const k = e.boss ? s / 4 : e.elite ? s / 2 : s;
    e.slow = e.slowT > 0 ? Math.max(e.slow, k) : k;
    e.slowT = Math.max(e.slowT, t);
  }

  /** Arrow Rain: with monsters in range, every cd seconds arrows rain on the spots where they crowd most. */
  function rainStep(st, mul) {
    const p = st.player, ws = st.ws, W = WEAPONS.rain, m = st.mods.rain;
    const L = W.levels[p.weapons.rain - 1];
    ws.rainCd -= DT;
    if (ws.rainCd > 0) return;
    const r = L.radius * m.radius;
    const spots = crowdSpots(st, W.range, r, L.count);
    if (!spots.length) { ws.rainCd = 0.15; return; }
    ws.rainCd = L.cd * m.cd;
    for (const s of spots) {
      st.rains.push({ x: s.x, y: s.y, r: r, t: L.dur, dur: L.dur, next: 0, dmg: L.dmg * mul * m.dmg });
      pushEvent(st, { t: 'rain', x: s.x, y: s.y, r: r, dur: L.dur });
    }
  }

  /** The rain on the ground: every tick it hits and slows each monster under it, until its time is up. */
  function rainsStep(st) {
    const rs = st.rains, W = WEAPONS.rain;
    for (let i = rs.length - 1; i >= 0; i--) {
      const r = rs[i];
      r.next -= DT;
      if (r.next <= 0) {
        r.next += W.tick;
        const n = queryCircle(st, r.x, r.y, r.r, st.qa);
        for (let k = 0; k < n; k++) {
          const e = st.qa[k];
          damageEnemy(st, e, r.dmg, r.x, r.y, 0, 'rain');
          if (!e.dead) slowDown(e, W.slow, W.tick + DT);
        }
      }
      r.t -= DT;
      if (r.t <= 0) {
        rs[i] = rs[rs.length - 1];
        rs.pop();
      }
    }
  }

  /** Caltrops: with a monster near, every cd seconds a patch at your feet (and the others on the way to the nearest monster). */
  function caltropStep(st, mul) {
    const p = st.player, ws = st.ws, W = WEAPONS.caltrop, m = st.mods.caltrop;
    const L = W.levels[p.weapons.caltrop - 1];
    ws.caltropCd -= DT;
    if (ws.caltropCd > 0) return;
    const tgt = nearestEnemy(st, p.x, p.y, W.near, null);
    if (!tgt) { ws.caltropCd = 0.1; return; }
    ws.caltropCd = L.cd * m.cd;
    const r = L.radius * m.radius, a = Math.atan2(tgt.y - p.y, tgt.x - p.x), dmg = L.dmg * mul * m.dmg;
    for (let k = 0; k < L.count; k++) {
      // the first at your feet; the next ahead toward it, the third ahead and to one side
      const off = k === 0 ? 0 : W.ahead, b = a + (k === 2 ? 0.9 : 0);
      const x = p.x + Math.cos(b) * off, y = p.y + Math.sin(b) * off;
      st.caltrops.push({ x: x, y: y, r: r, t: L.dur, dur: L.dur, dmg: dmg, stop: L.stop, hits: [] });
      pushEvent(st, { t: 'caltrop', x: x, y: y, r: r, dur: L.dur });
    }
  }

  /** Caltrops on the ground: each monster that steps on a patch is hit once and trips (stopped a moment). */
  function caltropsStep(st) {
    const cs = st.caltrops;
    for (let i = cs.length - 1; i >= 0; i--) {
      const c = cs[i];
      const n = queryCircle(st, c.x, c.y, c.r, st.qa);
      for (let k = 0; k < n; k++) {
        const e = st.qa[k];
        if (c.hits.indexOf(e.id) !== -1) continue;
        c.hits.push(e.id);
        damageEnemy(st, e, c.dmg, c.x, c.y, 0, 'caltrop');
        if (e.dead || e.boss) continue;
        const d = e.elite ? c.stop / 2 : c.stop;
        e.frz = Math.max(e.frz || 0, d);
        e.daze = Math.max(e.daze || 0, st.time + d); // it reels (the look; e.frz stops it)
      }
      c.t -= DT;
      if (c.t <= 0) {
        cs[i] = cs[cs.length - 1];
        cs.pop();
      }
    }
  }

  /** A shot within r of (x, y) coming toward it. */
  function shotComing(st, x, y, r) {
    const ss = st.shots;
    for (let i = 0; i < ss.length; i++) {
      const sh = ss[i], dx = sh.x - x, dy = sh.y - y;
      if (dx * dx + dy * dy <= r * r && dx * sh.vx + dy * sh.vy < 0) return true;
    }
    return false;
  }

  /** Gale: once a monster is close or a shot comes at you, a gust from you hits and blows back each monster within its radius and blows away the shots in it; then it gathers again. */
  function galeStep(st, mul) {
    const p = st.player, ws = st.ws, W = WEAPONS.gale, m = st.mods.gale;
    const L = W.levels[p.weapons.gale - 1];
    ws.galeCd -= DT;
    if (ws.galeCd > 0) return;
    const r = L.radius * m.radius;
    if (!nearestEnemy(st, p.x, p.y, p.r + W.near, null) && !shotComing(st, p.x, p.y, r)) { ws.galeCd = 0.05; return; }
    ws.galeCd = L.cd * m.cd;
    const dmg = L.dmg * mul * m.dmg;
    const n = queryCircle(st, p.x, p.y, r, st.qb);
    for (let k = 0; k < n; k++) damageEnemy(st, st.qb[k], dmg, p.x, p.y, W.push, 'gale');
    const ss = st.shots;
    for (let j = ss.length - 1; j >= 0; j--) {
      const sh = ss[j], dx = sh.x - p.x, dy = sh.y - p.y;
      if (dx * dx + dy * dy > (r + sh.r) * (r + sh.r)) continue;
      st.stats.cut++;
      ss[j] = ss[ss.length - 1];
      ss.pop();
    }
    pushEvent(st, { t: 'gale', x: p.x, y: p.y, r: r });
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
      pushEvent(st, { t: 'whirl', r: r }); // its own look, sound and spin, not a cut's (game.js)
    } else if (a.slot === 'freeze') {
      // the monsters near you stop and touch no one for a moment; an elite half as long, the boss only slows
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
      // screen (centred on you), so it is seen landing: the boss, an elite, else the most health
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
    if (w.wave) waveStep(st, mul);
    if (w.slam) slamStep(st, mul);
    if (w.cry) cryStep(st, mul);
    if (w.rain) rainStep(st, mul);
    if (w.caltrop) caltropStep(st, mul);
    if (w.gale) galeStep(st, mul);
    if (st.act) ownStep(st, mul);
    cutsStep(st);
    arrowsStep(st);
    wavesStep(st);
    if (st.rains.length) rainsStep(st);
    if (st.caltrops.length) caltropsStep(st);
    starsStep(st);
    pulsesStep(st);
  }

  // ---------------------------------------------------------------- boss

  /** A ring of ink drops thrown out from the boss. */
  function inkRing(st, b, count) {
    const I = BOSSES[b.type].ink;
    const off = st.time * 0.7;
    for (let i = 0; i < count; i++) {
      const a = off + (Math.PI * 2 * i) / count;
      st.shots.push({
        kind: 'ink', x: b.x + Math.cos(a) * b.r * 0.8, y: b.y + Math.sin(a) * b.r * 0.8,
        vx: Math.cos(a) * I.speed, vy: Math.sin(a) * I.speed,
        r: SHOT_R, dmg: I.dmg, life: I.life, src: b.type,
      });
    }
    pushEvent(st, { t: 'bossShot' });
  }

  /** Where a boss's flower i is (a share of its size round its crown, from straight up): { x, y }. */
  function glowSpot(b, i) {
    const R = BOSSES[b.type].rays, a = -Math.PI / 2 + (i * Math.PI * 2) / R.flowers;
    return { x: b.x + Math.cos(a) * b.r * R.flower * 1.3, y: b.y - b.r * 0.55 + Math.sin(a) * b.r * R.flower };
  }

  /** A volley: count flowers (more below low of its health) light up one after another, gap s apart. */
  function lightFlowers(st, b) {
    const R = BOSSES[b.type].rays;
    const n = b.hp / b.maxHp <= R.low ? R.countLow : R.count;
    for (let k = 0; k < n; k++) st.glow.push({ t: st.time + k * R.gap, i: (st.glowNext + k) % R.flowers });
    st.glowNext = (st.glowNext + n) % R.flowers;
    pushEvent(st, { t: 'bossShot' });
  }

  /** A flower lit now marks its cross of light, one arm through where you stand; it shines warn s later. */
  function glowStep(st) {
    const b = st.boss, gs = st.glow;
    if (!gs.length) return;
    if (!b || b.dead) { gs.length = 0; return; }
    const R = BOSSES[b.type].rays, p = st.player;
    for (let k = 0; k < gs.length;) {
      if (gs[k].t > st.time) { k++; continue; }
      const at = glowSpot(b, gs[k].i);
      gs.splice(k, 1);
      st.bombs.push({ kind: 'ray', x: at.x, y: at.y, r: R.w / 2, dmg: R.dmg, t: R.warn, max: R.warn, fx: b.x, fy: b.y, src: b.type, a: Math.atan2(p.y - at.y, p.x - at.x), len: R.len });
      pushEvent(st, { t: 'glow', x: at.x, y: at.y });
    }
  }

  /** Whether (x, y) with a body of r is on a ray's cross: within its half width of one of its two lines, and not past an arm's end. */
  function onRay(b, x, y, r) {
    const dx = x - b.x, dy = y - b.y, c = Math.cos(b.a), s = Math.sin(b.a);
    const along = dx * c + dy * s, side = dy * c - dx * s, w = b.r + r;
    return (Math.abs(side) <= w && Math.abs(along) <= b.len) || (Math.abs(along) <= w && Math.abs(side) <= b.len);
  }

  /** Under the sand: head for you, then mark where it comes up; it comes up when the mark bursts. */
  function diveStep(st, b) {
    const D = BOSSES[b.type].dive, p = st.player;
    b.timer += DT;
    if (b.mode === 0) {
      const dx = p.x - b.x, dy = p.y - b.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      const step = Math.min(d, D.speed * DT);
      b.x += (dx / d) * step;
      b.y += (dy / d) * step;
      if (b.timer >= D.under - D.warn) {
        b.mode = 1;
        b.x = p.x; b.y = p.y;
        st.bombs.push({ kind: 'dive', x: p.x, y: p.y, r: D.r, dmg: D.dmg, t: D.warn, max: D.warn, fx: b.x, fy: b.y, src: b.type, a: 0, len: 0 });
      }
    } else if (b.timer > D.under + 0.5) {
      surface(st, b); // the mark is gone (never in a normal run): come up anyway
    }
  }

  /** Up out of the ground (or its spring): a ring of ink; a boss with heads has two more for each mark it went under past (九頭蛇). */
  function surface(st, b) {
    const B = BOSSES[b.type];
    b.under = false;
    b.mode = 0;
    b.timer = 0;
    if (B.heads) b.heads = Math.min(B.heads.most, B.heads.first + B.heads.grow * b.dives); // two more for each mark it went under past (one hit past two: four)
    inkRing(st, b, ringCount(b, B.dive.ring));
    pushEvent(st, B.heads ? { t: 'surface', x: b.x, y: b.y, heads: b.heads } : { t: 'surface', x: b.x, y: b.y });
  }

  /** A boss that cannot walk, left far behind, grows out of the ground again near you. */
  function growNear(st, b) {
    const pos = nearSpot(st);
    b.x = pos.x; b.y = pos.y; b.vx = 0; b.vy = 0;
    st.stats.regrown++;
    pushEvent(st, { t: 'boss' });
  }

  function bossStep(st) {
    const b = st.boss;
    if (!b || b.dead) return;
    if (b.under) { diveStep(st, b); return; } // no ink and no calls while under
    if (b.mv === MV.still && Math.hypot(st.player.x - b.x, st.player.y - b.y) > FAR) growNear(st, b);
    const B = BOSSES[b.type];
    b.cdShot -= DT;
    b.cdSpawn -= DT;
    if (b.cdShot <= 0) {
      if (B.ink) { b.cdShot = B.ink.every; inkRing(st, b, ringCount(b, B.ink.count)); }
      else { b.cdShot = B.rays.every; lightFlowers(st, b); }
    }
    if (b.cdSpawn <= 0) {
      const M = B.minions;
      b.cdSpawn = M.every;
      for (let i = 0; i < M.count; i++) {
        if (st.enemies.length >= MAX_ALIVE) break;
        const a = (Math.PI * 2 * i) / M.count;
        spawnEnemy(st, M.types[i % M.types.length], b.x + Math.cos(a) * (b.r + 24), b.y + Math.sin(a) * (b.r + 24));
      }
    }
  }

  /** Marked spots and lines burst when their time is up: inside the mark, you are hit. */
  function bombsStep(st) {
    const p = st.player, bs = st.bombs;
    glowStep(st);
    for (let i = bs.length - 1; i >= 0; i--) {
      const b = bs[i];
      b.t -= DT;
      if (b.t > 0) continue;
      bs[i] = bs[bs.length - 1];
      bs.pop();
      const dx = p.x - b.x, dy = p.y - b.y, rr = b.r + p.r * 0.8;
      if (b.kind === 'ray' ? onRay(b, p.x, p.y, p.r * 0.8) : dx * dx + dy * dy <= rr * rr) hurtPlayer(st, b.dmg, b.src);
      pushEvent(st, { t: 'burst', kind: b.kind, x: b.x, y: b.y, r: b.r, a: b.a, len: b.len });
      if (b.kind === 'dive' && st.boss && st.boss.under) surface(st, st.boss);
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
        hurtPlayer(st, s.dmg, s.src);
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

  // ---------------------------------------------------------------- level-ups and chests

  /**
   * The current level-up pool, in a fixed order: the four attacks (w:), the job's own move (m:, 7d)
   * and the boosts (p:). label = "<id>#<level after picking>". Cards banished this run (st.banned)
   * are not in it.
   */
  function levelUpPool(st) {
    const p = st.player, PW = Fair.PUBLIC_WEIGHTS, pool = [], out = st.banned || [], mine = st.hero.attacks;
    for (let i = 0; i < WEAPON_IDS.length; i++) {
      const id = WEAPON_IDS[i], lv = p.weapons[id];
      if (!mine[id] || out.indexOf('w:' + id) !== -1) continue; // only the job's own attacks
      if (lv === 0) pool.push({ id: 'w:' + id, label: id + '#1', category: 'weapon_new', w: PW.weapon_new });
      else if (lv < MAX_LEVEL) pool.push({ id: 'w:' + id, label: id + '#' + (lv + 1), category: 'weapon_up', w: PW.weapon_up });
    }
    if (st.moveCap > 0 && out.indexOf('m:' + st.moveSlot) === -1) {
      // the job's own move (7d): drawn as an attack is, with an attack's weight, up to its level in the tree
      const lv = st.act ? st.act.lv : 0;
      if (lv === 0) pool.push({ id: 'm:' + st.moveSlot, label: st.moveSlot + '#1', category: 'weapon_new', w: PW.weapon_new });
      else if (lv < st.moveCap) pool.push({ id: 'm:' + st.moveSlot, label: st.moveSlot + '#' + (lv + 1), category: 'weapon_up', w: PW.weapon_up });
    }
    for (let i = 0; i < PASSIVE_IDS.length; i++) {
      const id = PASSIVE_IDS[i], lv = p.passives[id];
      if (out.indexOf('p:' + id) !== -1) continue;
      if (lv < MAX_LEVEL) pool.push({ id: 'p:' + id, label: id + '#' + (lv + 1), category: 'passive', w: PW.passive });
    }
    return pool;
  }

  /** The job's own move from a card or the legend chest (changes st): the first brings level 1, each one after a level more. */
  function moveUp(st) {
    if (!(st.moveCap > 0)) return;
    if (!st.act) st.act = { slot: st.moveSlot, lv: 1, t: Skills.val(st.moveSlot, 'cd', 1) };
    else st.act.lv = Math.min(MAX_LEVEL, st.act.lv + 1);
  }

  /** The pinned cards that come first in an offer from this pool: those still in it, in pin order. */
  function pinnedIn(pins, pool) {
    return pins.filter(function (id) { return pool.some(function (it) { return it.id === id; }); });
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
    const kind = parts[0] === 'w' ? 'weapon' : parts[0] === 'm' ? 'move' : 'passive';
    const target = parts[1];
    const from = kind === 'weapon' ? st.player.weapons[target] : kind === 'move' ? (st.act ? st.act.lv : 0) : st.player.passives[target];
    return {
      id: step.id, label: step.label, category: step.category, w: step.w, W: step.W, n: step.n,
      kind: kind, target: target, from: from, to: from + 1,
      changes: kind === 'weapon' ? weaponChanges(target, from, from + 1) : [],
    };
  }

  function startLevelUp(st) {
    st.stats.levelUps++;
    drawOffer(st, st.player.level - st.pendingLevelUps + 1);
    st.phase = 'levelup';
  }

  /**
   * The three cards of a level-up (again after a reroll or a banish): the pinned ones first, not
   * drawn (in the run's first level-up the job's move before them: st.lead), then draws from the
   * rest of the pool. Each offer is one log entry; with nothing left to offer, the heal card, and
   * nothing is logged.
   */
  function drawOffer(st, level) {
    const pool = levelUpPool(st);
    st.offerSeq++;
    if (pool.length === 0) {
      // Everything maxed: nothing to draw, so nothing is logged.
      st.offer = {
        seq: st.offerSeq, level: level, entryIndex: -1, fallback: true,
        cards: [{ id: 'heal30', label: 'heal30', category: 'fallback', kind: 'heal', target: 'heal30', w: 0, W: 0, n: -1, changes: [] }],
      };
      return;
    }
    const f = st.fair, n0 = f.nextDraw;
    const lead = st.lead && st.pins.indexOf(st.lead) === -1 && pool.some(function (it) { return it.id === st.lead; }) ? [st.lead] : [];
    const pinned = lead.concat(pinnedIn(st.pins, pool));
    const rest = pool.filter(function (it) { return pinned.indexOf(it.id) === -1; });
    const res = Fair.drawDistinct(f.serverSeed, f.playerSeed, n0, rest, Fair.LEVELUP_PICKS - pinned.length);
    f.nextDraw += res.drawNumbers.length;
    const entry = {
      n: n0, kind: 'levelup',
      pool: pool.map(function (it) { return { id: it.id, label: it.label, category: it.category, w: it.w }; }),
      pickedIds: pinned.concat(res.pickedIds), drawNumbers: res.drawNumbers.slice(),
      level: level, chosenId: null,
    };
    if (pinned.length) entry.pinned = pinned.slice(); // only then: a log without tools stays as it was
    f.log.push(entry);
    const first = pinned.map(function (id) {
      const it = pool.find(function (x) { return x.id === id; });
      const card = makeCard(st, { id: it.id, label: it.label, category: it.category, w: it.w, W: 0, n: -1 });
      if (id !== lead[0]) card.pinned = true; // 📌 only on what the player pinned
      return card;
    });
    st.offer = {
      seq: st.offerSeq, level: level, entryIndex: f.log.length - 1, fallback: false,
      cards: first.concat(res.steps.map(function (s) { return makeCard(st, s); })),
    };
  }

  /** The level-up on screen, if a card tool can be used on it (one with cards drawn from a pool). */
  function toolOffer(st, tool) {
    const o = st.offer;
    return st.phase === 'levelup' && o && !o.fallback && o.entryIndex >= 0 && st.tools[tool] > 0 ? o : null;
  }

  /** Reroll: draw the offer again from the same pool. */
  function rerollLevelUp(st) {
    const o = toolOffer(st, 'reroll');
    if (!o) return false;
    st.tools.reroll--;
    st.fair.log[o.entryIndex].tool = 'reroll';
    drawOffer(st, o.level);
    return true;
  }

  /** Banish: this card leaves the run's pool (and its pin), then the offer is drawn again. */
  function banishCard(st, index) {
    const o = toolOffer(st, 'banish'), card = o && o.cards[index];
    if (!card) return false;
    st.tools.banish--;
    const e = st.fair.log[o.entryIndex];
    e.tool = 'banish';
    e.toolId = card.id;
    st.banned.push(card.id);
    st.pins = st.pins.filter(function (id) { return id !== card.id; });
    drawOffer(st, o.level);
    return true;
  }

  /** Pin: this card comes first in every offer after this one while it is in the pool. No draw. */
  function pinCard(st, index) {
    const o = toolOffer(st, 'pin'), card = o && o.cards[index];
    if (!card || st.pins.indexOf(card.id) !== -1) return false;
    st.tools.pin--;
    const e = st.fair.log[o.entryIndex];
    (e.pinIds = e.pinIds || []).push(card.id);
    st.pins.push(card.id);
    card.pinned = true;
    return true;
  }

  function applyCard(st, card) {
    const p = st.player;
    if (card.kind === 'heal') {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * HEAL_FALLBACK);
    } else if (card.kind === 'weapon') {
      p.weapons[card.target] = Math.min(MAX_LEVEL, p.weapons[card.target] + 1);
    } else if (card.kind === 'move') {
      moveUp(st);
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
    st.lead = null; // a card is taken: the first level-up is over
    // The job's own move does not use up the level-up (11b): another offer follows, so drawing it
    // never costs an attack a level (jobs-sim: one pick spent on it cost 13 to 20 points at Lv 1).
    if (card.kind !== 'move') st.pendingLevelUps = Math.max(0, st.pendingLevelUps - 1);
    st.offer = null;
    st.phase = 'play';
    nextPrompt(st);
    return true;
  }

  function anyWeaponUpgradable(st) {
    const w = st.player.weapons;
    return WEAPON_IDS.some(function (id) { return w[id] > 0 && w[id] < MAX_LEVEL; }) || (!!st.act && st.act.lv < MAX_LEVEL);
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
        // A great flood: everything on screen takes a heavy hit, every shot is gone and the old
        // tree's flowers go out (what its fruit was before: the volley it was throwing).
        const hw = st.view.w / 2 + 40, hh = st.view.h / 2 + 40;
        const es = st.enemies;
        for (let i = 0; i < es.length; i++) {
          const e = es[i];
          if (e.dead) continue;
          if (Math.abs(e.x - p.x) <= hw + e.r && Math.abs(e.y - p.y) <= hh + e.r) damageEnemy(st, e, BOMB_DMG, p.x, p.y, 200, 'bomb');
        }
        st.shots.length = 0;
        for (let i = st.bombs.length - 1; i >= 0; i--) if (st.bombs[i].kind === 'ray') st.bombs.splice(i, 1);
        st.glow.length = 0;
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
        if (st.act) moveUp(st); // the job's move is an attack too, once drawn: this can take it past its level in the tree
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
   *      recomputes, every weight is public, draw numbers have no gaps, the log holds
   *      exactly `draws` draws, and the job's move (when learned) came first in the run's
   *      first level-up.
   *   2. A replay of the build: start from the job's own attack, apply each chosen card and
   *      each "all attacks +1" chest in log order, and require every level-up pool to equal
   *      the pool the game offers at that point (same items, labels, weights and order; the
   *      banished cards out of it), and every chosen card to be one of the cards offered. An
   *      offer closed by a reroll or a banish has no card taken.
   * Returns the same shape as Fair.verify.
   */
  function verifyRun(proof) {
    const pr = proof || {};
    const hero = HEROES.find(function (h) { return h.id === pr.heroId; });
    // The job's move is drawn up to its level in the tree (7d), so the proof's skills say what its
    // cards are; without them no move card was in any pool. Learned, it comes first in the run's
    // first level-up (createGame: lead), and Fair.verify holds every offer there to that.
    const moveSlot = hero ? Skills.activeSlot(hero.id) : null, moveCap = hero ? Skills.moveCap(hero.id, pr.skills) : 0;
    const base = Fair.verify(pr.log, pr.serverSeed, pr.commitment, pr.playerSeed, { draws: pr.draws, lead: moveCap > 0 ? 'm:' + moveSlot : null });
    if (!base.ok) return base;
    function fail(reason, details) {
      return { ok: false, checked: base.checked, firstError: Object.assign({ reason: reason }, details || {}) };
    }
    if (!hero) return fail('hero');
    const sim = { hero: hero, player: { weapons: {}, passives: {} }, banned: [], act: null, moveSlot: moveSlot, moveCap: moveCap };
    const p = sim.player;
    for (let k = 0; k < WEAPON_IDS.length; k++) p.weapons[WEAPON_IDS[k]] = 0;
    for (let k = 0; k < PASSIVE_IDS.length; k++) p.passives[PASSIVE_IDS[k]] = 0;
    p.weapons[hero.weapon] = 1;
    const log = pr.log;
    // Sacks and charms (kinds 'sack' and 'charm') are drawn during the run on lines of draws of
    // their own and change nothing in the build.
    const aside = function (e) { return e.kind === 'sack' || e.kind === 'charm'; };
    let lastPlay = -1;
    for (let i = 0; i < log.length; i++) if (!aside(log[i])) lastPlay = i;
    for (let i = 0; i < log.length; i++) {
      const e = log[i];
      if (aside(e)) continue;
      if (e.kind === 'chest') {
        if (e.pickedIds[0] === 'legend') {
          for (let k = 0; k < WEAPON_IDS.length; k++) {
            const id = WEAPON_IDS[k];
            if (p.weapons[id] > 0) p.weapons[id] = Math.min(MAX_LEVEL, p.weapons[id] + 1);
          }
          if (sim.act) moveUp(sim);
        }
        continue;
      }
      const want = levelUpPool(sim);
      const same = e.pool.length === want.length && want.every(function (it, j) {
        const got = e.pool[j];
        return got.id === it.id && got.label === it.label && got.category === it.category && got.w === it.w;
      });
      if (!same) return fail('pool', { entry: i });
      if (e.tool) {
        // Closed by a tool, no card taken: the same level-up is drawn again in the next entry
        // (a banished card out of its pool). Fair.verify checked the pins and the counts.
        if (e.tool === 'banish') sim.banned.push(e.toolId);
        continue;
      }
      if (e.chosenId == null) {
        // Only the last level-up can be left open (the run ended on it).
        if (i !== lastPlay) return fail('chosen', { entry: i });
        continue;
      }
      if (e.pickedIds.indexOf(e.chosenId) === -1) return fail('chosen', { entry: i });
      const parts = String(e.chosenId).split(':');
      if (parts[0] === 'w') p.weapons[parts[1]] = Math.min(MAX_LEVEL, p.weapons[parts[1]] + 1);
      else if (parts[0] === 'm') moveUp(sim);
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
    charmStep(st);
    spawnStep(st);
    moveEnemies(st);
    buildGrid(st);
    separate(st);
    contactDamage(st);
    if (st.phase !== 'play') return;
    weaponsStep(st);
    bossStep(st);
    shotsStep(st);
    bombsStep(st);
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
    FAR: FAR,
    BOSS_CATCH: BOSS_CATCH,
    GEM_CAP: GEM_CAP,
    ELITE_EVERY: ELITE_EVERY,
    MAX_LEVEL: MAX_LEVEL,
    HEROES: HEROES,
    attackOf: attackOf,
    WEAPON_IDS: WEAPON_IDS,
    PASSIVE_IDS: PASSIVE_IDS,
    WEAPONS: WEAPONS,
    AREA_STAT: AREA_STAT,
    PASSIVES: PASSIVES,
    ENEMY_TYPES: ENEMY_TYPES,
    MOVE: MOVE,
    BOSSES: BOSSES,
    STAGES: STAGES,
    STAGE_IDS: STAGE_IDS,
    placeState: placeState,
    regionPlaces: regionPlaces,
    firstPlace: firstPlace,
    regionOpen: regionOpen,
    placeMonsters: placeMonsters,
    glowSpot: glowSpot,
    onRay: onRay,
    MV: MV,
    ELITE: ELITE,
    BOSS_TYPE: BOSS_TYPE,
    XP_EXTRA: XP_EXTRA,
    HEAL_CHEST: HEAL_CHEST,
    HEAL_FALLBACK: HEAL_FALLBACK,
    PLAYER_HP: PLAYER_HP,
    PLAYER_SPEED: PLAYER_SPEED,
    SKILL_STATS: SKILL_STATS,
    GEAR_STATS: GEAR_STATS,
    REGEN_EVERY: REGEN_EVERY,
    SHIELD_BACK: SHIELD_BACK,
    ACTIVE_SKILLS: ACTIVE_SKILLS,
    DEALT_BY: DEALT_BY,
    skillMods: skillMods,
    heroNumbers: heroNumbers,
    SHEET_ROWS: SHEET_ROWS,
    SHEET_SRC: SHEET_SRC,
    SHEET_CARD: SHEET_CARD,
    sheetRowOf: sheetRowOf,
    sheetSources: sheetSources,
    sheet: sheet,
    createGame: createGame,
    update: update,
    dropSack: dropSack,
    drawCharmFor: drawCharmFor,
    chooseLevelUp: chooseLevelUp,
    rerollLevelUp: rerollLevelUp,
    banishCard: banishCard,
    pinCard: pinCard,
    claimChest: claimChest,
    surrender: surrender,
    verifyRun: verifyRun,
    levelUpPool: levelUpPool,
    reachOf: reachOf,
    pickupRadius: pickupRadius,
    spawnEnemy: spawnEnemy,
    damageEnemy: damageEnemy,
    xpNeed: xpNeed,
    mulberry32: mulberry32,
  };
});
