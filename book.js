/*
 * book.js: the book in the library (抄書館, plan.md 2.11), one page per mountain written into it
 * (GameCore.STAGES ready), its beasts in the order the map's card shows them (placeMonsters, the
 * pieces a beast breaks into left out). Each beast goes three steps, as in 列子 (大禹行而見之，伯益
 * 知而名之，夷堅聞而志之):
 *   見 met       it came in a run: its shadow on the page;
 *   名 named     one was defeated: drawn, its name and what the old book says of it;
 *   記 recorded  its charm (獸身上的東西, plan.md 2.9) was got: the cell is full.
 * A page whose beasts are all recorded gives every character a little more health (PAGE_BONUS),
 * at most BONUS_CAP from the whole book; the page shows it, got or not.
 *
 * The charms: a run draws once for every kind of beast it defeated whose charm the book does not
 * have yet, as the first one falls (GameCore.drawCharmFor, Fair.drawCharm, sealed with the run
 * like every draw): a charm is one of a kind, so a beast that gave it draws no more. The odds are
 * public (Fair.CHARM_ODDS by rarity, the edition on the page); misses in a row are counted per
 * beast, and after sureAfter of them the next draw uses the beast's sure table: the
 * (sureAfter + 1)-th draw at the latest brings it. The rarity goes by the beast: a small beast
 * ★★, the elite ★★★, the boss ★★★★ (Fair.CHARM_RARE). What a charm does in a hole of gear is
 * items.js's (CHARMS, plan.md 2.9).
 *
 * The book is the save's, not one character's: every character writes in it (as with the record),
 * and its bonus is every character's. Pure logic: no DOM and no words (i18n.js: book.*, charm.*,
 * say.*).
 *
 * Browser: plain <script> after fair.js and game-core.js; sets globalThis.Book.
 * Node: require or import it; it requires ./fair.js and ./game-core.js itself.
 */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module && module.exports;
  const api = node ? factory(require('./fair.js'), require('./game-core.js')) : factory(root.Fair, root.GameCore);
  if (node) module.exports = api;
  if (root) root.Book = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Fair, Core) {
  'use strict';

  const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const count = (x) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);

  // The steps, as numbers: none yet, 見, 名, 記.
  const STEP = Object.freeze({ none: 0, met: 1, named: 2, recorded: 3 });

  // A page all recorded: every character's max health +5 (12/7: less than one skill point's +8;
  // WINRATE=50 test-sim on the same seeds, a fresh character: Beckon Mountain 58% -> 65%, the
  // orchard 52% -> 53%), and the whole book gives at most +30, however many pages it grows.
  const PAGE_BONUS = Object.freeze({ 'player.hp': 5 });
  const BONUS_CAP = Object.freeze({ 'player.hp': 30 });

  /** The pages: every mountain written into the book, its beasts in the map card's order. */
  const PAGES = Object.freeze(Core.STAGE_IDS.filter(function (id) { return Core.STAGES[id].ready; }).map(function (id) {
    const list = Core.placeMonsters(id).filter(function (m) { return !m.from; });
    return Object.freeze({
      id: id,
      beasts: Object.freeze(list.map(function (m) { return m.type; })),
      rank: Object.freeze(list.reduce(function (o, m) { o[m.type] = m.rank; return o; }, {})),
      at: Object.freeze(list.reduce(function (o, m) { o[m.type] = m.at; return o; }, {})),
    });
  }));
  const PAGE_OF = PAGES.reduce(function (o, p) { o[p.id] = p; return o; }, {});
  /** A place's page, or null: only the table's own ids (a run's place comes from a save anyone can write, and 'constructor' is on every object). */
  const pageOf = function (id) { return has(PAGE_OF, id) ? PAGE_OF[id] : null; };
  const BEASTS = Object.freeze([].concat.apply([], PAGES.map(function (p) { return p.beasts; })));

  /** A beast's line in the book as it is kept: met, beat (how many defeated in all), got (charms got), miss (charm draws missed in a row). */
  function freshBeast() {
    return { met: false, beat: 0, got: 0, miss: 0 };
  }
  const BEAST_ID = /^[a-z]{1,24}$/;
  /** The book as it is kept: beast id -> its line. A beast this build does not know is kept (a later build added it). */
  function clean(book) {
    const out = {};
    if (!isObj(book)) return out;
    for (const k of Object.keys(book).sort()) {
      const b = book[k];
      if (!BEAST_ID.test(k) || !isObj(b)) continue;
      const got = count(b.got), beat = count(b.beat);
      const line = { met: !!b.met || beat > 0 || got > 0, beat: beat, got: got, miss: count(b.miss) };
      if (line.met || line.miss) out[k] = line;
    }
    return out;
  }

  function line(save, type) {
    return has(save.book, type) ? save.book[type] : freshBeast();
  }
  function lineFor(save, type) {
    if (!isObj(save.book)) save.book = {};
    if (!has(save.book, type)) save.book[type] = freshBeast();
    return save.book[type];
  }

  /** How far a beast is in the book: STEP.none, met, named or recorded. */
  function step(save, type) {
    const b = line(save, type);
    return b.got > 0 ? STEP.recorded : b.beat > 0 ? STEP.named : b.met ? STEP.met : STEP.none;
  }

  /** A beast's charm odds as the book shows them: rarity, chance (got of total), sureAfter, its tables and the one its next draw uses. */
  function odds(save, type) {
    const rare = has(Fair.CHARM_RARE, type) ? Fair.CHARM_RARE[type] : null;
    if (!rare) return null;
    const o = Fair.CHARM_ODDS[rare], miss = save ? line(save, type).miss : 0;
    const usual = type + '.' + Fair.CHARM_EDITION, sure = type + '.sure.' + Fair.CHARM_EDITION;
    return { rare: rare, got: o.got, total: o.got + o.none, sureAfter: o.sureAfter, miss: Math.min(miss, o.sureAfter), usual: usual, sure: sure, next: miss >= o.sureAfter ? sure : usual };
  }

  /**
   * The tables a run at a place draws its charms from (createGame's charms): beast -> table, for
   * every beast whose charm the book does not have yet (one of a kind: plan.md 2.9); null when the
   * place has no page.
   */
  function charmRules(save, stage) {
    const P = pageOf(stage);
    if (!P) return null;
    const out = {};
    for (const type of P.beasts) {
      const o = odds(save, type);
      if (o && line(save, type).got === 0) out[type] = o.next;
    }
    return out;
  }

  /**
   * A page as the book shows it: { id, cells: [{ type, rank, step, beat, got, odds }], recorded
   * (how many are), full (every one), bonus: what a full page gives }. null for a place with no page.
   */
  function page(save, id) {
    const P = pageOf(id);
    if (!P) return null;
    const cells = P.beasts.map(function (type) {
      const b = line(save, type);
      return { type: type, rank: P.rank[type], step: step(save, type), beat: b.beat, got: b.got, odds: odds(save, type) };
    });
    const recorded = cells.filter(function (c) { return c.step === STEP.recorded; }).length;
    return { id: id, cells: cells, recorded: recorded, full: recorded === cells.length, bonus: PAGE_BONUS };
  }

  /** Whether every beast of a page is recorded. */
  function full(save, id) {
    const P = pageOf(id);
    return !!P && P.beasts.every(function (type) { return line(save, type).got > 0; });
  }

  /** What the book gives every character in a run: each full page's bonus, added, at most BONUS_CAP. { statId: total } */
  function bonus(save) {
    const out = {};
    for (const P of PAGES) {
      if (!full(save, P.id)) continue;
      for (const k of Object.keys(PAGE_BONUS)) out[k] = Math.min(BONUS_CAP[k], (out[k] || 0) + PAGE_BONUS[k]);
    }
    return out;
  }

  /** Two stat sums added (gear and the book: one sum per stat, plan.md 2.8). */
  function addTotals(a, b) {
    const out = Object.assign({}, a || {});
    for (const k of Object.keys(b || {})) out[k] = (out[k] || 0) + b[k];
    return out;
  }

  /**
   * What a finished run writes in the book (changes save): every beast of the page that came is
   * met, every one defeated is named (its count goes up by how many fell), and each charm drawn is
   * got or missed (a miss counts towards the sure one, a get starts the count again). run: { stage,
   * met (type -> 1), tally (type -> defeated), draws ([{ type, got }], GameCore's charmDraws) }.
   * Returns what changed, for the end page: { page (its id; null for a place with no page), draws:
   * [{ type, rare, got, first (its first: the cell is full now) }], named: [types named for the
   * first time], full: the page became full }.
   * A place with no page writes nothing.
   */
  function applyRun(save, run) {
    const P = pageOf(run && run.stage);
    const out = { page: P ? P.id : null, draws: [], named: [], full: false };
    if (!P) return out;
    const wasFull = full(save, P.id);
    for (const type of P.beasts) {
      const n = count(run.tally && run.tally[type]);
      if (!has(run.met, type) && n === 0) continue; // it never came: nothing to write
      const b = lineFor(save, type);
      b.met = true;
      if (n > 0) {
        if (b.beat === 0) out.named.push(type);
        b.beat += n;
      }
    }
    for (const d of run.draws || []) {
      if (!d || P.beasts.indexOf(d.type) === -1 || !Fair.CHARM_RARE[d.type]) continue;
      const b = lineFor(save, d.type), first = !!d.got && b.got === 0;
      if (d.got) { b.got++; b.miss = 0; } else b.miss++;
      out.draws.push({ type: d.type, rare: Fair.CHARM_RARE[d.type], got: !!d.got, first: first });
    }
    out.full = !wasFull && full(save, P.id);
    return out;
  }

  /**
   * The book from a save of version 1 (block 1, before the book): what the save can show. A beast
   * is met where the map's card already drew it: anyone beat that mountain, or a kept run there
   * lasted until it comes. A boss is named by every run that beat its mountain (the characters'
   * wins there): a win is the boss defeated. Which small beasts and elites fell was never kept, so
   * they wait for the next run; no charm was drawn before the book, so none is got.
   */
  function fromV1(v1) {
    const book = {}, chars = Array.isArray(v1 && v1.chars) ? v1.chars.filter(isObj) : [], runs = Array.isArray(v1 && v1.runs) ? v1.runs.filter(isObj) : [];
    for (const P of PAGES) {
      let wins = 0, longest = 0;
      for (const c of chars) wins += isObj(c.wins) ? count(c.wins[P.id]) : 0;
      const here = runs.filter(function (r) { return (typeof r.stage === 'string' && r.stage ? r.stage : 'beckon') === P.id; });
      for (const r of here) longest = Math.max(longest, count(r.time));
      for (const type of P.beasts) {
        const met = wins > 0 || (here.length > 0 && longest >= P.at[type]);
        const beat = P.rank[type] === 'boss' ? wins : 0;
        if (met || beat) book[type] = { met: true, beat: beat, got: 0, miss: 0 };
      }
    }
    return book;
  }

  return {
    STEP: STEP,
    PAGES: PAGES,
    BEASTS: BEASTS,
    PAGE_BONUS: PAGE_BONUS,
    BONUS_CAP: BONUS_CAP,
    clean: clean,
    step: step,
    odds: odds,
    charmRules: charmRules,
    page: page,
    full: full,
    bonus: bonus,
    addTotals: addTotals,
    applyRun: applyRun,
    fromV1: fromV1,
  };
});
