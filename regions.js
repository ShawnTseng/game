/*
 * regions.js: the regions of the world map (world-map.md 1, 2). The town is in the middle; round it
 * each region is one old book's beasts, named by its way out of town (east: 山海經, west: Greece;
 * later south, southeast, north...). A character starts in one region, its home: picked in the
 * character maker, kept in the save and never changed (2.3). The map shows one region a page
 * (map.js); a place's region is in game-core.js STAGES.
 *
 * The maker picks a home first by guessing (2.1): the device's first language, then its time zone,
 * then Greece. It only reads what the page passes in: nothing is fetched (no IP is looked up) and
 * the time zone is never kept; the save keeps only the home the player chose.
 *
 * Pure logic: no DOM, no storage, no network.
 * Browser: plain <script> after game-core.js; sets globalThis.Regions.
 * Node: require or import it.
 */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module && module.exports;
  const api = factory();
  if (node) module.exports = api;
  if (root) root.Regions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // The regions, in the order the maker shows them (world-map.md 1.2). ready: made, so a new
  // character can start there (2.2); the maker offers only these, and shows its row of homes only
  // when there are two or more to pick from. A region's places are in game-core.js STAGES (its
  // region); beating your home's first boss opens the others (GameCore.regionOpen, 3.1).
  const REGIONS = Object.freeze([
    Object.freeze({ id: 'east', ready: true }), // 山海經
    Object.freeze({ id: 'west', ready: true }), // Greece (block G1: Lerna)
  ]);
  const IDS = Object.freeze(REGIONS.map(function (r) { return r.id; }));

  // How a home is guessed (world-map.md 2.1). Each row is a region: every row's languages are tried
  // first (the device's first language only), then every row's time zones; nothing matched is
  // FALLBACK. Add a row when a region is made, e.g. India: hi, bn, ta or Asia/Kolkata (Chrome says
  // Asia/Calcutta), Asia/Colombo, Asia/Kathmandu (Asia/Katmandu); Southeast Asia: id, ms or
  // Asia/Jakarta, Asia/Makassar, Asia/Jayapura, Asia/Kuala_Lumpur; the Americas: es, pt or the
  // southern America/ zones.
  // langs: a language tag's first part (zh-TW and zh-Hant-HK are zh). zones: time zone names as
  // browsers give them, with the older names some still give for the same zones.
  const GUESS = Object.freeze([
    Object.freeze({
      region: 'east', // the lands that write with Chinese characters know the 山海經 best
      langs: Object.freeze(['zh', 'ja', 'ko']),
      zones: Object.freeze([
        'Asia/Taipei', 'Asia/Shanghai', 'Asia/Chongqing', 'Asia/Harbin', 'Asia/Urumqi', 'Asia/Hong_Kong', 'Asia/Macau',
        'Asia/Tokyo', 'Asia/Seoul', 'Asia/Pyongyang', 'Asia/Ulaanbaatar',
        // older names of the same zones
        'Asia/Chungking', 'Asia/Macao', 'Asia/Ulan_Bator', 'ROC', 'PRC', 'Hongkong', 'Japan', 'ROK',
      ]),
    }),
  ]);
  // Everyone else (Europe, the Americas, India, Southeast Asia, Africa, Australia, or nothing read):
  // most of the first players are in Europe and North America, and Greek myths are the best known
  // there (world-map.md 2.1). A region not made yet sends its players here too (2.2).
  const FALLBACK = 'west';

  const has = (id) => typeof id === 'string' && IDS.indexOf(id) !== -1;

  /** The regions a new character can start in, in the maker's order. */
  function ready() {
    return REGIONS.filter(function (r) { return r.ready; }).map(function (r) { return r.id; });
  }

  /**
   * The region a device's player most likely comes from (world-map.md 2.1). device: { languages
   * (navigator.languages), language (navigator.language, used when languages is empty), timeZone
   * (Intl.DateTimeFormat().resolvedOptions().timeZone) }; any of them may be missing. Only the first
   * language counts: a Chinese reader with English second is still east. rows: the table (GUESS;
   * test-regions.mjs passes a longer one to show a new row slots in).
   */
  function guess(device, rows) {
    const table = Array.isArray(rows) ? rows : GUESS;
    const d = device && typeof device === 'object' ? device : {};
    const list = Array.isArray(d.languages) && d.languages.length ? d.languages : [d.language];
    const first = typeof list[0] === 'string' ? list[0] : '';
    const lang = first.trim().toLowerCase().split(/[-_]/)[0];
    const zone = typeof d.timeZone === 'string' ? d.timeZone.trim() : '';
    for (const row of table) if (lang && row.langs.indexOf(lang) !== -1) return row.region;
    for (const row of table) if (zone && row.zones.indexOf(zone) !== -1) return row.region;
    return FALLBACK;
  }

  /**
   * The home the maker picks first for a guessed region: the guess when it is made; else Greece
   * (world-map.md 2.2); else, while Greece is not made either, the first region that is. can: the
   * regions made (ready(); the test passes others).
   */
  function start(guessed, can) {
    can = Array.isArray(can) ? can : ready();
    if (can.indexOf(guessed) !== -1) return guessed;
    if (can.indexOf(FALLBACK) !== -1) return FALLBACK;
    return can[0];
  }

  return {
    REGIONS: REGIONS,
    IDS: IDS,
    GUESS: GUESS,
    FALLBACK: FALLBACK,
    has: has,
    ready: ready,
    guess: guess,
    start: start,
  };
});
