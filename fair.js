/*
 * fair.js: verifiable draws for the v0 prototype.
 *
 * Browser: load with a plain <script>; it sets globalThis.Fair.
 * Node: import or require it; module.exports is the same object.
 *
 * Everything here is synchronous and pure JS (SHA-256 and HMAC-SHA256 included),
 * so it works from any origin without Web Crypto. crypto.getRandomValues is only
 * used to make new seeds.
 *
 * Language-neutral on purpose: ids, numbers and reason codes only.
 * All display text lives in i18n.js.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root) root.Fair = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------------------------------------------------------------- bytes

  const encoder = new TextEncoder();

  function toBytes(x) {
    if (x instanceof Uint8Array) return x;
    if (typeof x === 'string') return encoder.encode(x);
    if (ArrayBuffer.isView(x)) return new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
    if (x instanceof ArrayBuffer) return new Uint8Array(x);
    throw new TypeError('expected a Uint8Array or a string');
  }

  function toHex(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return s;
  }

  function fromHex(hex) {
    if (typeof hex !== 'string' || hex.length % 2 !== 0 || /[^0-9a-fA-F]/.test(hex)) {
      throw new TypeError('expected an even-length hex string');
    }
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }

  // ---------------------------------------------------------------- SHA-256

  const K = new Int32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const W64 = new Int32Array(64);

  function sha256(input) {
    const msg = toBytes(input);
    const len = msg.length;
    const total = Math.ceil((len + 9) / 64) * 64;
    const buf = new Uint8Array(total);
    buf.set(msg);
    buf[len] = 0x80;
    // Message length in bits as a 64-bit big-endian number.
    const bitsHi = Math.floor(len / 0x20000000);
    const bitsLo = (len * 8) >>> 0;
    buf[total - 8] = bitsHi >>> 24;
    buf[total - 7] = bitsHi >>> 16;
    buf[total - 6] = bitsHi >>> 8;
    buf[total - 5] = bitsHi;
    buf[total - 4] = bitsLo >>> 24;
    buf[total - 3] = bitsLo >>> 16;
    buf[total - 2] = bitsLo >>> 8;
    buf[total - 1] = bitsLo;

    let h0 = 0x6a09e667 | 0, h1 = 0xbb67ae85 | 0, h2 = 0x3c6ef372 | 0, h3 = 0xa54ff53a | 0;
    let h4 = 0x510e527f | 0, h5 = 0x9b05688c | 0, h6 = 0x1f83d9ab | 0, h7 = 0x5be0cd19 | 0;
    const w = W64;

    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) {
        const j = off + i * 4;
        w[i] = (buf[j] << 24) | (buf[j + 1] << 16) | (buf[j + 2] << 8) | buf[j + 3];
      }
      for (let i = 16; i < 64; i++) {
        const x = w[i - 15], y = w[i - 2];
        const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0;
        d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }

    const out = new Uint8Array(32);
    const hs = [h0, h1, h2, h3, h4, h5, h6, h7];
    for (let i = 0; i < 8; i++) {
      out[i * 4] = hs[i] >>> 24;
      out[i * 4 + 1] = hs[i] >>> 16;
      out[i * 4 + 2] = hs[i] >>> 8;
      out[i * 4 + 3] = hs[i];
    }
    return out;
  }

  function hmacSha256(key, message) {
    let k = toBytes(key);
    if (k.length > 64) k = sha256(k);
    const m = toBytes(message);
    const inner = new Uint8Array(64 + m.length);
    const outer = new Uint8Array(64 + 32);
    for (let i = 0; i < 64; i++) {
      const b = i < k.length ? k[i] : 0;
      inner[i] = b ^ 0x36;
      outer[i] = b ^ 0x5c;
    }
    inner.set(m, 64);
    outer.set(sha256(inner), 64);
    return sha256(outer);
  }

  // ---------------------------------------------------------------- seeds

  function randomBytes(n) {
    const c = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (!c || typeof c.getRandomValues !== 'function') throw new Error('crypto.getRandomValues is not available');
    const out = new Uint8Array(n);
    c.getRandomValues(out);
    return out;
  }

  const SEED_BYTES = 32;

  function newServerSeed() {
    return randomBytes(SEED_BYTES);
  }

  function randomUint32() {
    const b = randomBytes(4);
    return ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
  }

  /** Commitment C = SHA-256(S), as lowercase hex. */
  function commit(serverSeed) {
    return toHex(sha256(toBytes(serverSeed)));
  }

  // ---------------------------------------------------------------- draws

  const TWO_POW_48 = 281474976710656;
  const MAX_ATTEMPTS = 256; // each attempt is accepted with probability > 1/2

  function drawMessage(playerSeed, n, a) {
    return playerSeed + '|' + n + '|' + a;
  }

  function readU48(b) {
    return b[0] * 1099511627776 + b[1] * 4294967296 + b[2] * 16777216 + b[3] * 65536 + b[4] * 256 + b[5];
  }

  /**
   * Draw number n: a uniform integer r in [0, W).
   * Attempt a uses HMAC-SHA256(key = S, msg = `${P}|${n}|${a}`); the first 6 bytes give u in [0, 2^48).
   * Accept when u < floor(2^48 / W) * W, then r = u mod W. Otherwise retry with a + 1.
   */
  function uniformDraw(serverSeed, playerSeed, n, W) {
    if (!Number.isSafeInteger(W) || W <= 0 || W > TWO_POW_48) {
      throw new RangeError('total weight must be an integer from 1 to 2^48');
    }
    if (typeof playerSeed !== 'string') throw new TypeError('player seed must be a string');
    const key = toBytes(serverSeed);
    const limit = TWO_POW_48 - (TWO_POW_48 % W); // exactly floor(2^48 / W) * W
    for (let a = 0; a < MAX_ATTEMPTS; a++) {
      const u = readU48(hmacSha256(key, drawMessage(playerSeed, n, a)));
      if (u < limit) return { r: u % W, u: u, attempts: a + 1 };
    }
    throw new Error('rejection sampling did not finish');
  }

  function totalWeight(weights) {
    let W = 0;
    for (let i = 0; i < weights.length; i++) {
      const w = weights[i];
      if (!Number.isSafeInteger(w) || w <= 0) throw new RangeError('weights must be positive integers');
      W += w;
    }
    if (W <= 0) throw new RangeError('the pool is empty');
    return W;
  }

  /** Weighted pick over integer weights, using the cumulative weights. */
  function pickIndex(serverSeed, playerSeed, n, weights) {
    const W = totalWeight(weights);
    const d = uniformDraw(serverSeed, playerSeed, n, W);
    let acc = 0;
    for (let i = 0; i < weights.length; i++) {
      acc += weights[i];
      if (d.r < acc) return { index: i, W: W, r: d.r, attempts: d.attempts };
    }
    throw new Error('unreachable');
  }

  /**
   * Draw up to `count` distinct items without replacement, using draw numbers
   * startN, startN + 1, ... Each step draws from what is left of the pool.
   */
  function drawDistinct(serverSeed, playerSeed, startN, pool, count) {
    const remaining = pool.slice();
    const k = Math.min(count, remaining.length);
    const pickedIds = [];
    const drawNumbers = [];
    const steps = [];
    for (let j = 0; j < k; j++) {
      const n = startN + j;
      const res = pickIndex(serverSeed, playerSeed, n, remaining.map(function (it) { return it.w; }));
      const item = remaining[res.index];
      steps.push({ n: n, id: item.id, label: item.label, category: item.category, w: item.w, W: res.W, attempts: res.attempts });
      pickedIds.push(item.id);
      drawNumbers.push(n);
      remaining.splice(res.index, 1);
    }
    return { pickedIds: pickedIds, drawNumbers: drawNumbers, steps: steps };
  }

  // ---------------------------------------------------------------- the public tables

  /** The "open algorithm" weights. Every logged weight must equal the weight of its category. */
  const PUBLIC_WEIGHTS = Object.freeze({
    weapon_new: 8,     // a weapon you do not have yet
    weapon_up: 12,     // an owned weapon that is not maxed
    passive: 6,        // a passive that is not maxed
    chest_heal: 40,
    chest_vacuum: 30,
    chest_bomb: 20,
    chest_legend: 10,
  });

  const LEVELUP_CATEGORIES = Object.freeze(['weapon_new', 'weapon_up', 'passive']);
  const LEVELUP_PICKS = 3;

  /**
   * The card tools: every run, everyone gets the same uses (public, like the weights).
   *   reroll  the offer is drawn again from the same pool
   *   banish  one of its cards leaves the run's pool, then the offer is drawn again
   *   pin     one of its cards comes first in every offer after this one, without a draw, while
   *           it is in the pool (it leaves the pool when maxed, or when banished)
   * A level-up entry records them: tool 'reroll' or 'banish' (with toolId) when the offer was
   * closed that way instead of with a card, pinIds when a card was pinned on it, and pinned for
   * the cards that came first without a draw (pickedIds starts with them). The run's first
   * level-up puts one card first that way too, before the pinned ones: the job's own move, until a
   * card is taken there (verify: opts.lead).
   */
  const CARD_TOOLS = Object.freeze({ reroll: 3, banish: 2, pin: 1 });

  /** The chest's prize table. label is a language-neutral key (i18n.js turns it into text). */
  const CHEST_TABLE = Object.freeze([
    Object.freeze({ id: 'heal', label: 'heal', category: 'chest_heal', w: 40 }),
    Object.freeze({ id: 'vacuum', label: 'vacuum', category: 'chest_vacuum', w: 30 }),
    Object.freeze({ id: 'bomb', label: 'bomb', category: 'chest_bomb', w: 20 }),
    Object.freeze({ id: 'legend', label: 'legend', category: 'chest_legend', w: 10 }),
  ]);

  /**
   * The loot tables (plan.md 2.8): what a sack holds. A sack is drawn the moment its elite or boss
   * falls, with the run's seal, on a line of draws of its own (drawSack), so the level-up and
   * chest draws keep their numbers. A table is never changed in place: a new one gets a new name (the
   * number at the end). A result id is a slot and a rarity (1 普通 to 4 傳說): '<slot>.<rarity>' is
   * the place's own piece for that slot (a weapon is the job's own, items.js); 'none' means no sack
   * falls. label is the same language-neutral key; w is the public weight.
   */
  function lootRows(rows) {
    return Object.freeze(rows.map(function (r) {
      return Object.freeze({ id: r[0], label: r[0], category: 'loot', w: r[1] });
    }));
  }
  // Every slot alike, each rarity as six fair coins land (plan.md 2.10: 0 to 3 face up 普通, 4 精良,
  // 5 稀有, 6 傳說, that is 42, 15, 6 and 1 in 64); the coins themselves show over the sack (items.js coins).
  const COIN_WEIGHTS = [42, 15, 6, 1];
  function coinRows() {
    const rows = [];
    COIN_WEIGHTS.forEach(function (w, i) {
      for (const slot of ['hand', 'body', 'head']) rows.push([slot + '.' + (i + 1), w]);
    });
    return rows;
  }
  // An elite's sack is empty 59% of the time (276 in 468), as the first tables' (118 in 200) were.
  // The first tables (beckon.elite.1, beckon.elite.sure.1, beckon.boss.1) went: they never went live
  // (gear was off until block 4) and no save or log ever named them, so nothing needs them to check.
  // From here on a table is never removed or changed: test-fair pins each one's rows.
  const EMPTY = 276;
  const LOOT_TABLES = Object.freeze({
    // 招搖山. An elite's (猼訑's) sack: empty a bit more often than not.
    'beckon.elite.2': lootRows([['none', EMPTY]].concat(coinRows())),
    // The same without the empty sack: a character's first elite of the place, and after two empty
    // sacks in a row (the count is kept in the save, items.js).
    'beckon.elite.sure.2': lootRows(coinRows()),
    // The boss's (長右's) sack: always a piece.
    'beckon.boss.2': lootRows(coinRows()),
    // 迷穀林: the same odds; its pieces are its own set, a level up (items.js).
    'wayglow.elite.1': lootRows([['none', EMPTY]].concat(coinRows())),
    'wayglow.elite.sure.1': lootRows(coinRows()),
    'wayglow.boss.1': lootRows(coinRows()),
    // 勒拿 (Greece's first place, block G1): the same odds; its pieces are its own set, Beckon Mountain's level.
    'lerna.elite.1': lootRows([['none', EMPTY]].concat(coinRows())),
    'lerna.elite.sure.1': lootRows(coinRows()),
    'lerna.boss.1': lootRows(coinRows()),
  });

  /**
   * A sack's draw (items.md 4b): the run's k-th sack (0, 1, 2, ...) uses the draw number
   * 'sack.k', so its HMAC message is `${P}|sack.${k}|${a}` and the run's own draws (0, 1, 2, ...)
   * stay as they were whether a sack fell or not. One pick from the LOOT_TABLES table it names.
   * Returns the log entry: { n: k, kind: 'sack', table, pool, pickedIds, drawNumbers }.
   */
  const SACK_LINE = 'sack';
  function sackDraw(k) {
    return SACK_LINE + '.' + k;
  }
  function drawSack(serverSeed, playerSeed, k, table) {
    if (!Object.prototype.hasOwnProperty.call(LOOT_TABLES, table)) throw new Error('no loot table ' + table);
    if (!Number.isSafeInteger(k) || k < 0) throw new RangeError('a sack number is a whole number from 0');
    const pool = LOOT_TABLES[table].map(function (r) { return { id: r.id, label: r.label, category: r.category, w: r.w }; });
    const res = pickIndex(serverSeed, playerSeed, sackDraw(k), pool.map(function (it) { return it.w; }));
    return { n: k, kind: 'sack', table: table, pool: pool, pickedIds: [pool[res.index].id], drawNumbers: [k] };
  }

  /**
   * The charm tables (plan.md 2.9 to 2.11): what each beast carries (獸身上的東西). A run draws once
   * for every kind of beast it defeated, the moment the first one falls (GameCore), on a line of
   * draws of its own (drawCharm: 'charm.k'), so the run's other draws and its sacks keep their
   * numbers. Each beast has two public tables: '<beast>.<edition>', its charm or none, and
   * '<beast>.sure.<edition>', its charm only, drawn after SURE_AFTER misses in a row (the count is
   * kept in the save, book.js), so the N-th draw at the latest brings it. Odds by rarity, the same
   * for every beast of that rarity: ★★ (a small beast) 1 in 4, sure on the 6th draw; ★★★ (the
   * elite) 1 in 5, on the 8th; ★★★★ (the boss) 1 in 6, on the 10th (12/7: a usual player fills
   * 招搖山's page in about 8 runs, nearly all within 15; one who wins every run within 10). The
   * book shows them, with the edition. A table is never changed in place: new odds are a new
   * edition (the number at the end), announced at least 24 hours before (plan.md 2.10).
   */
  const CHARM_EDITION = 1;
  const CHARM_ODDS = Object.freeze({
    2: Object.freeze({ got: 1, none: 3, sureAfter: 5 }),
    3: Object.freeze({ got: 1, none: 4, sureAfter: 7 }),
    4: Object.freeze({ got: 1, none: 5, sureAfter: 9 }),
  });
  // Every beast with a charm and its rarity (the book's pages: book.js has its name and picture).
  // Adding a page's beasts adds their own tables and changes no table there was (the edition stays).
  const CHARM_RARE = Object.freeze({
    whiteear: 2, spurpig: 2, oxfin: 2, woodsplit: 2, backeye: 3, floodmoan: 4, // 招搖山
    threehead: 2, gibbon: 2, clearmind: 2, onehorn: 2, songstripe: 3, oldglow: 4, // 迷穀林
    crumbsnatcher: 2, naphare: 2, puffjaw: 2, sidestep: 2, karkinos: 3, hydra: 4, // 勒拿
  });
  function charmRows(rows) {
    return Object.freeze(rows.map(function (r) {
      return Object.freeze({ id: r[0], label: r[0], category: 'charm', w: r[1] });
    }));
  }
  const CHARM_TABLES = Object.freeze(Object.keys(CHARM_RARE).reduce(function (m, beast) {
    const o = CHARM_ODDS[CHARM_RARE[beast]];
    m[beast + '.' + CHARM_EDITION] = charmRows([[beast, o.got], ['none', o.none]]);
    m[beast + '.sure.' + CHARM_EDITION] = charmRows([[beast, 1]]);
    return m;
  }, {}));

  /**
   * A charm's draw: the run's k-th (0, 1, 2, ...) uses the draw number 'charm.k', so its HMAC
   * message is `${P}|charm.${k}|${a}`. One pick from the CHARM_TABLES table it names. Returns the
   * log entry: { n: k, kind: 'charm', table, pool, pickedIds, drawNumbers }.
   */
  const CHARM_LINE = 'charm';
  function charmDraw(k) {
    return CHARM_LINE + '.' + k;
  }
  function drawCharm(serverSeed, playerSeed, k, table) {
    if (!Object.prototype.hasOwnProperty.call(CHARM_TABLES, table)) throw new Error('no charm table ' + table);
    if (!Number.isSafeInteger(k) || k < 0) throw new RangeError('a charm number is a whole number from 0');
    const pool = CHARM_TABLES[table].map(function (r) { return { id: r.id, label: r.label, category: r.category, w: r.w }; });
    const res = pickIndex(serverSeed, playerSeed, charmDraw(k), pool.map(function (it) { return it.w; }));
    return { n: k, kind: 'charm', table: table, pool: pool, pickedIds: [pool[res.index].id], drawNumbers: [k] };
  }

  // The draws on a line of their own, each with its tables and its draw numbers ('<line>.k').
  const LINES = Object.freeze({
    sack: Object.freeze({ tables: LOOT_TABLES, number: sackDraw, error: 'loot-table' }),
    charm: Object.freeze({ tables: CHARM_TABLES, number: charmDraw, error: 'charm-table' }),
  });

  // Reason codes for a failed check. 'hero', 'pool' and 'chosen' come from GameCore.verifyRun,
  // 'draw-total' from the draw count; i18n.js has a sentence for every one.
  const ERROR_CODES = Object.freeze([
    'seed-format', 'player-seed', 'commitment', 'log-format', 'entry-format', 'category',
    'weight', 'duplicate', 'chest-table', 'draw-number', 'count', 'pick',
    'draw-total', 'hero', 'pool', 'chosen', 'loot-table', 'tool', 'tool-count', 'charm-table',
  ]);

  // ---------------------------------------------------------------- verify

  /**
   * verify(log, S, C, P, opts) checks:
   *   1. S is 32 bytes and SHA-256(S) == C, the commitment shown before the run
   *   2. every logged pick equals the pick recomputed from the logged pool
   *   3. every logged weight equals the public weight for its category
   * It also checks that draw numbers run 0, 1, 2, ... with no gaps or reuse, that no
   * level-up pool is empty, that every chest used the public prize table exactly
   * (ids, labels and categories, in order), that every sack (kind 'sack') used the
   * LOOT_TABLES table it names, exactly, numbered 0, 1, 2, ... on its own line (drawSack), and
   * every charm (kind 'charm') the CHARM_TABLES table it names, on a line of its own (drawCharm),
   * that the card tools are used on level-ups only, on cards of that offer and no more often
   * than CARD_TOOLS allows, that a banished card never comes back, that a card comes first
   * without a draw exactly while it is pinned and in the pool (and opts.lead, when given,
   * while it is in the pool and no level-up card has been taken yet: before the pinned ones,
   * unless pinned itself), and, when opts.draws is given, that the log holds exactly that
   * many draws besides the sacks. The weights are always PUBLIC_WEIGHTS, never ones passed
   * in. It cannot tell whether a level-up pool was the right one for the player's build:
   * GameCore.verifyRun replays the build for that.
   * Returns { ok, checked, firstError }. checked counts the draws recomputed.
   * firstError is { reason, ...details } with reason from ERROR_CODES, or null.
   */
  function verify(log, serverSeed, commitment, playerSeed, opts) {
    const weights = PUBLIC_WEIGHTS;
    const wantDraws = opts && opts.draws != null ? opts.draws : null;
    const lead = opts && typeof opts.lead === 'string' ? opts.lead : null;
    let leading = lead !== null; // until the first level-up card is taken
    let checked = 0;
    function fail(reason, details) {
      return { ok: false, checked: checked, firstError: Object.assign({ reason: reason }, details || {}) };
    }

    let S;
    try {
      S = typeof serverSeed === 'string' ? fromHex(serverSeed) : toBytes(serverSeed);
    } catch (err) {
      return fail('seed-format');
    }
    // Exactly 32 bytes. A key longer than 64 bytes would be hashed first, making the
    // HMAC key equal to the public commitment, so anyone could compute the draws early.
    if (S.length !== SEED_BYTES) return fail('seed-format');
    if (typeof playerSeed !== 'string') return fail('player-seed');

    const actualC = toHex(sha256(S));
    const expectedC = typeof commitment === 'string' ? commitment.toLowerCase() : String(commitment);
    if (actualC !== expectedC) return fail('commitment', { expected: expectedC, actual: actualC });

    if (!Array.isArray(log)) return fail('log-format');

    let nextN = 0;
    const nextLine = { sack: 0, charm: 0 };
    const used = { reroll: 0, banish: 0, pin: 0 };
    const banned = [];
    let pins = [];
    for (let i = 0; i < log.length; i++) {
      const e = log[i];
      if (!e || (e.kind !== 'levelup' && e.kind !== 'chest' && !Object.prototype.hasOwnProperty.call(LINES, e.kind)) || !Array.isArray(e.pool) ||
          !Array.isArray(e.pickedIds) || !Array.isArray(e.drawNumbers) || !Number.isSafeInteger(e.n)) {
        return fail('entry-format', { entry: i });
      }
      // An empty level-up pool would log a "draw" that draws nothing.
      if (e.kind === 'levelup' && e.pool.length === 0) return fail('entry-format', { entry: i });

      // The card tools: level-ups only, on this offer's cards, an offer closed by one has no card.
      const pinned = e.pinned === undefined ? [] : e.pinned;
      const hasTool = e.tool !== undefined || e.toolId !== undefined || e.pinIds !== undefined || e.pinned !== undefined;
      if (hasTool) {
        const inPicked = function (id) { return typeof id === 'string' && e.pickedIds.indexOf(id) !== -1; };
        const okTool = e.kind === 'levelup' &&
          (e.tool === undefined ? e.toolId === undefined
            : e.chosenId == null && (e.tool === 'reroll' ? e.toolId === undefined : e.tool === 'banish' && inPicked(e.toolId))) &&
          (e.pinIds === undefined || (Array.isArray(e.pinIds) && e.pinIds.length > 0 && e.pinIds.every(inPicked) &&
            new Set(e.pinIds).size === e.pinIds.length)) &&
          Array.isArray(pinned) && pinned.length <= LEVELUP_PICKS && (e.pinned === undefined || pinned.length > 0) &&
          new Set(pinned).size === pinned.length &&
          pinned.every(function (id, j) { return e.pickedIds[j] === id && e.pool.some(function (it) { return it && it.id === id; }); });
        if (!okTool) return fail('tool', { entry: i });
        if (e.tool) used[e.tool]++;
        if (e.pinIds) used.pin += e.pinIds.length;
        for (const k of Object.keys(used)) {
          if (used[k] > CARD_TOOLS[k]) return fail('tool-count', { entry: i, tool: k, expected: CARD_TOOLS[k], actual: used[k] });
        }
      }
      if (e.kind === 'levelup') {
        // A banished card never comes back. A card comes first without a draw exactly while it is
        // pinned and in the pool (in pin order), so no draw can be skipped by calling a card pinned;
        // in the run's first level-up the lead before them.
        const inPool = function (id) { return e.pool.some(function (it) { return it && it.id === id; }); };
        const want = (leading && pins.indexOf(lead) === -1 && inPool(lead) ? [lead] : []).concat(pins.filter(inPool));
        if (e.pool.some(function (it) { return it && banned.indexOf(it.id) !== -1; }) ||
            want.length !== pinned.length || !want.every(function (id, j) { return pinned[j] === id; })) {
          return fail('tool', { entry: i });
        }
        if (e.pinIds) {
          for (let k = 0; k < e.pinIds.length; k++) {
            if (pins.indexOf(e.pinIds[k]) !== -1) return fail('tool', { entry: i }); // pinned already
            pins.push(e.pinIds[k]);
          }
        }
        if (e.tool === 'banish') {
          banned.push(e.toolId);
          pins = pins.filter(function (id) { return id !== e.toolId; });
        }
        if (e.chosenId != null) leading = false;
      }

      // 3. Weights must match the public table, and ids must be unique. A sack or a charm names its
      // table, and its pool must be that table exactly (ids, labels, categories, weights, in order).
      const seen = new Set(), line = Object.prototype.hasOwnProperty.call(LINES, e.kind) ? LINES[e.kind] : null, sack = !!line;
      if (line) {
        const table = typeof e.table === 'string' && Object.prototype.hasOwnProperty.call(line.tables, e.table)
          ? line.tables[e.table] : null;
        const same = !!table && e.pool.length === table.length && table.every(function (c, j) {
          const it = e.pool[j];
          return !!it && it.id === c.id && it.label === c.label && it.category === c.category && it.w === c.w;
        });
        if (!same) return fail(line.error, { entry: i, table: String(e.table) });
      }
      for (let j = 0; !sack && j < e.pool.length; j++) {
        const it = e.pool[j];
        if (!it || typeof it.id !== 'string') return fail('entry-format', { entry: i });
        const okCategory = e.kind === 'chest' ? !LEVELUP_CATEGORIES.includes(it.category) : LEVELUP_CATEGORIES.includes(it.category);
        if (!Object.prototype.hasOwnProperty.call(weights, it.category) || !okCategory) {
          return fail('category', { entry: i, category: String(it.category), id: it.id, label: it.label });
        }
        if (it.w !== weights[it.category]) {
          return fail('weight', { entry: i, id: it.id, label: it.label, expected: weights[it.category], actual: it.w });
        }
        if (seen.has(it.id)) return fail('duplicate', { entry: i, id: it.id, label: it.label });
        seen.add(it.id);
      }
      if (e.kind === 'chest') {
        const same = e.pool.length === CHEST_TABLE.length && CHEST_TABLE.every(function (c, j) {
          // The label is what the screen shows, so it must match too: otherwise a Heal
          // could be shown as Legendary and still pass.
          return e.pool[j].id === c.id && e.pool[j].category === c.category && e.pool[j].label === c.label;
        });
        if (!same) return fail('chest-table', { entry: i });
      }

      // Draw numbers must continue the sequence: no skipping, no reuse (the sacks on their own
      // line). Pinned cards come first and are not drawn: the rest are drawn from what is left of the pool.
      const expectN = sack ? nextLine[e.kind] : nextN;
      if (e.n !== expectN) return fail('draw-number', { entry: i, expected: expectN, actual: e.n });
      const expectedCount = e.kind === 'levelup' ? Math.min(LEVELUP_PICKS - pinned.length, e.pool.length - pinned.length) : 1;
      if (e.pickedIds.length !== pinned.length + expectedCount || e.drawNumbers.length !== expectedCount) {
        return fail('count', { entry: i, expected: expectedCount, actual: e.pickedIds.length - pinned.length });
      }

      // 2. Recompute every pick from the logged pool.
      const remaining = e.pool.filter(function (it) { return pinned.indexOf(it.id) === -1; });
      for (let j = 0; j < expectedCount; j++) {
        const n = e.drawNumbers[j];
        if (n !== e.n + j) return fail('draw-number', { entry: i, expected: e.n + j, actual: n });
        const res = pickIndex(S, playerSeed, sack ? line.number(n) : n, remaining.map(function (it) { return it.w; }));
        const want = remaining[res.index];
        const got = e.pickedIds[pinned.length + j];
        if (got !== want.id) {
          const gotItem = e.pool.find(function (it) { return it.id === got; });
          return fail('pick', {
            entry: i, n: n, expected: want.id, actual: got,
            expectedLabel: want.label, actualLabel: gotItem ? gotItem.label : null,
          });
        }
        remaining.splice(res.index, 1);
        checked++;
      }
      if (sack) nextLine[e.kind] = e.n + 1;
      else nextN = e.n + expectedCount;
    }
    if (wantDraws !== null && nextN !== wantDraws) return fail('draw-total', { expected: wantDraws, actual: nextN });
    return { ok: true, checked: checked, firstError: null };
  }

  /**
   * One row per logged draw, with the weight w of the picked item and the total weight W
   * of what was left at that step. Needs no seed. Used for display only.
   */
  function describeDraws(log) {
    const rows = [];
    const counters = { levelup: 0, chest: 0 };
    for (let i = 0; i < log.length; i++) {
      const e = log[i];
      counters[e.kind] = (counters[e.kind] || 0) + 1;
      const pinned = Array.isArray(e.pinned) ? e.pinned : []; // came first, not drawn: no row
      const remaining = e.pool.filter(function (it) { return pinned.indexOf(it.id) === -1; });
      for (let j = 0; j < e.pickedIds.length - pinned.length; j++) {
        let W = 0;
        for (let q = 0; q < remaining.length; q++) W += remaining[q].w;
        const id = e.pickedIds[pinned.length + j];
        const idx = remaining.findIndex(function (it) { return it.id === id; });
        const item = idx >= 0 ? remaining[idx] : e.pool.find(function (it) { return it.id === id; });
        rows.push({
          entry: i, kind: e.kind, kindIndex: counters[e.kind], step: j + 1, n: e.drawNumbers[j],
          id: id, label: item ? item.label : null, w: idx >= 0 ? item.w : 0, W: W,
          found: idx >= 0, chosen: e.chosenId === id,
        });
        if (idx >= 0) remaining.splice(idx, 1);
      }
    }
    return rows;
  }

  return {
    toBytes: toBytes,
    toHex: toHex,
    fromHex: fromHex,
    sha256: sha256,
    hmacSha256: hmacSha256,
    randomBytes: randomBytes,
    newServerSeed: newServerSeed,
    randomUint32: randomUint32,
    commit: commit,
    drawMessage: drawMessage,
    uniformDraw: uniformDraw,
    pickIndex: pickIndex,
    drawDistinct: drawDistinct,
    drawSack: drawSack,
    sackDraw: sackDraw,
    drawCharm: drawCharm,
    charmDraw: charmDraw,
    CHARM_TABLES: CHARM_TABLES,
    CHARM_ODDS: CHARM_ODDS,
    CHARM_RARE: CHARM_RARE,
    CHARM_EDITION: CHARM_EDITION,
    verify: verify,
    describeDraws: describeDraws,
    PUBLIC_WEIGHTS: PUBLIC_WEIGHTS,
    LEVELUP_CATEGORIES: LEVELUP_CATEGORIES,
    LEVELUP_PICKS: LEVELUP_PICKS,
    CARD_TOOLS: CARD_TOOLS,
    CHEST_TABLE: CHEST_TABLE,
    LOOT_TABLES: LOOT_TABLES,
    ERROR_CODES: ERROR_CODES,
    SEED_BYTES: SEED_BYTES,
    TWO_POW_48: TWO_POW_48,
  };
});
