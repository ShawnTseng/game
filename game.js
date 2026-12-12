/*
 * game.js: rendering, input and UI. The page opens on the desk (one map per character; with
 * none yet, the character maker), a character steps into the plaza (positions and rules in
 * lobby.js); a run follows game-core.js, draws come from fair.js, text from i18n.js. Levels and
 * the skill tree's rules are in skills.js and the save's format in save.js; this file only shows
 * them and keeps the save in this browser.
 */
(function () {
  'use strict';

  const Fair = window.Fair;
  const Core = window.GameCore;
  const Lobby = window.Lobby;
  const I18N = window.I18N;
  const Skills = window.Skills;
  const Save = window.Save;
  const Items = window.Items;
  const Book = window.Book; // the book in the library (book.js, which save.js needs too): who you met, named and recorded, and their charms
  const Auto = window.Auto; // 練功 while you are away (auto.js, which save.js needs too): the runs it plays and the hours it counts
  const Regions = window.Regions; // the world map's regions (regions.js): a character's home, the guess the maker starts from
  // The skill tree's switch lives in skills.js. Off: no Skills button and runs ignore skills; the
  // characters, their levels and the save stay. The levels switch (Skills.LEVELS) is read by save.js.
  const SKILLS_ON = !!Skills.ON;
  // The jobs the character maker offers: only the ones made for the new world so far (plan.md
  // block 1: the Swordsman; block 5: the Archer). The other jobs' rules stay in game-core.js and
  // skills.js for their own blocks.
  const MAKER_JOBS = Object.freeze(['swordsman', 'lookout']);
  // Gear (items.js: drops, the bag, the end page's cards; plan.md 2.8, block 4). On: sacks drop, six
  // coins flip over each as it falls, the bag opens from beside you and I, and the end page turns the
  // cards. Off: nothing drops and there is no bag; the save keeps its pieces.
  const GEAR_ON = true;
  // The odds (owner, 12/6: a run is no place for an odds table). Off: a run shows no odds and no
  // draws, and a chest shows only its prize; every draw is still sealed before the run and checked
  // in code (fair.js, test-fair.mjs). On: the odds come back one ⓘ away on the level-up, the pause
  // and the chest (which rolls through every prize again), and the end screen's ⓘ lists the run's
  // every draw with its check.
  const ODDS_ON = false;
  // Sound (sound/: recordings from free CC0 packs, each one's source in sounds.js, played by
  // engine.js): the moments of a run, level-ups, the chest, the end, and the buttons; ⚙️'s switch or
  // M turns it off and on. Off: no sound at all, no sound file fetched, no audio made and no
  // switch, as before. A page opened as a file cannot read the sound files, so it stays silent
  // and shows no switch.
  const SOUND_ON = true;
  // The sounds tied to the old world stay quiet until the new world's are made (plan.md 2.16):
  // the elite's and the boss's, the page turning, and the short music's style.
  const QUIET = new Set(['elite', 'boss', 'bossShot', 'page', 'levelup', 'win', 'lose']);
  const sound = SOUND_ON && window.GameSound && location.protocol !== 'file:'
    ? window.GameSound.create({ key: 'midnight.sound.v1', base: 'sound/files/' }) : null;
  const DT = Core.DT;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ------------------------------------------------------------ storage and language

  // The new world started over (plan.md 2.17): its keys have a name of their own, and the old
  // world's are never read.
  // ?slot=try: a second save on this device for trying things out, never sent anywhere (no cloud),
  // and the page says so (slotTag, the tab's title). The save and its characters' keys go with it;
  // the language, the sound and the controls hint stay this device's.
  const SLOT = new URLSearchParams(location.search).get('slot') === 'try' ? 'try' : '';
  const SAVE_KEY = SLOT ? 'midnight.try.v1' : Save.KEY;
  const LANG_KEY = 'midnight.lang.v1';
  const HERO_KEY = SLOT ? 'midnight.try.hero.v1' : 'midnight.hero.v1';  // the job picked last in the character maker
  const CHAR_KEY = SLOT ? 'midnight.try.char.v1' : 'midnight.char.v1';  // the character played last (Enter on the desk)
  const SEEN_KEY = 'midnight.seen.v1';  // set once you have moved: no more controls hint
  // 練功 (auto.js) counts full hours away; the try-out save counts a minute as an hour, so it can be tried at once.
  const AUTO_HOUR = SLOT ? 60 * 1000 : Auto.HOUR;
  // The page's own version: deploy.sh stamps every script ?v=<commit>. The worker and the files it
  // loads carry the same one, so a new release never plays its runs with an old worker from the cache.
  const VER = (() => {
    const tag = document.querySelector('script[src^="game.js"]'), m = tag && /\?v=([0-9A-Za-z]+)$/.exec(tag.getAttribute('src'));
    return m ? '?v=' + m[1] : '';
  })();

  function storageGet(k) {
    try { return window.localStorage.getItem(k); } catch (e) { return null; }
  }
  function storageSet(k, v) {
    try { window.localStorage.setItem(k, v); } catch (e) { /* storage blocked: the game still works */ }
  }
  function storageDel(k) {
    try { window.localStorage.removeItem(k); } catch (e) { /* storage blocked */ }
  }
  // Storage blocked (some private windows): the save lives in memory for this visit.
  const STORE_OK = (() => {
    try {
      window.localStorage.setItem('midnight.probe', '1');
      window.localStorage.removeItem('midnight.probe');
      return true;
    } catch (e) {
      return false;
    }
  })();
  let cloud = null; // the cloud save (cloud.js engine), set up with the save panel; null without one

  let lang = I18N.pickLang({ search: location.search, stored: storageGet(LANG_KEY), navLang: navigator.language || '' });
  const t = (key, params) => I18N.t(lang, key, params);
  const fmtNum = (n) => Number(n).toLocaleString(lang === 'zh' ? 'zh-TW' : 'en-US');

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function fmtStat(v) {
    return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
  }
  function pctOf(w, W) {
    return W > 0 && w > 0 ? ((100 * w) / W).toFixed(1) : '?';
  }
  function probText(w, W) {
    return W > 0 && w > 0 ? t('prob', { w: w, W: W, pct: pctOf(w, W) }) : t('prob.unknown');
  }
  /**
   * label keys from the log: "star#2" (level-up item) or "bomb" (chest prize). An item's level is
   * dots, as everywhere in a run: only a character's level says "Lv".
   */
  function itemName(label) {
    if (label === 'heal30') return t('item.heal30', { pct: Math.round(Core.HEAL_FALLBACK * 100) });
    const m = /^([a-z]+)#(\d+)$/.exec(label || '');
    if (m) return thingName(m[1]) + ' ' + pipText(+m[2], Core.MAX_LEVEL);
    return label ? t('chest.' + label) : '?';
  }
  /** A level out of max as dots, for tables and copied text: ●●○○○. */
  function pipText(lv, max) {
    return '●'.repeat(Math.max(0, Math.min(lv, max))) + '○'.repeat(Math.max(0, max - lv));
  }
  function short(hex) {
    return String(hex || '').slice(0, 12) + '…';
  }

  function setLang(next) {
    if (next === lang || I18N.LANGS.indexOf(next) === -1) return;
    lang = next;
    storageSet(LANG_KEY, lang);
    try {
      const url = new URL(location.href);
      if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', lang);
        history.replaceState(null, '', url);
      }
    } catch (e) { /* file:// and friends: ignore */ }
    applyLang();
  }

  function applyLang() {
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant-TW' : 'en';
    document.title = (SLOT ? t('slot.try') + '｜' : '') + t('doc.title');
    document.querySelectorAll('[data-i18n]').forEach((node) => { setLine(node, t(node.dataset.i18n), node.dataset.pic); });
    $('btnBag').replaceChildren(pic('hud.bundle', 'me', '')); // its name is read aloud (data-i18n-label)
    document.querySelectorAll('[data-i18n-label]').forEach((node) => {
      const s = t(node.dataset.i18nLabel);
      node.setAttribute('aria-label', s);
      node.title = s;
    });
    document.querySelectorAll('[data-i18n-ph]').forEach((node) => { node.placeholder = t(node.dataset.i18nPh); });
    document.querySelectorAll('#langSwitch button').forEach((b) => {
      const on = b.dataset.lang === lang;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (visible('skillsOv')) renderSkills();
    if (visible('bagOv')) renderBag();
    if (visible('statsOv')) renderStats();
    if (visible('keysOv')) renderKeys();
    if (visible('bookOv')) renderBook();
    if (visible('saveOv')) showRestoreMsg('', ''); // a message in the other language goes
    renderCloud();
    if (asking) {
      $('askText').textContent = t(asking.key);
      if (asking.note) $('askNote').textContent = t(asking.note);
    }
    if (menu === 'desk') renderDesk();
    if (menu === 'create') renderCreate();
    meSig = '';
    slotSig = '';
    hudCache = {};
  }

  // ------------------------------------------------------------ art
  // Every picture comes from this one table, by a fixed code: jobs, attacks, boosts, chest
  // prizes, beasts, pickups, the town, the record's marks, the skill slots and the level-up card
  // marks.
  // world: drawn in code by world-art.js (people, monsters, pickups, the town). On the page,
  // world-art.js also draws every code it has a small picture for (pic below); the emoji and
  // glyphs stay as the text form, for copied text and the pictures' alt, and the card marks are
  // shapes. New art replaces an entry here and nothing else.
  const World = window.WorldArt || null;
  // stage-art.js: the map's pictures and the warnings drawn on the ground
  const Stage = window.StageArt || null;
  const Pix = window.PixelArt && window.PixelArt.on ? window.PixelArt.marks : null; // ?art=pixel: the rings and lights below on the art grid
  // jobs: each job's own attacks past its first (job-art.js; stand-ins until the new art style, jobs.md 第 11b 塊)
  const Job = window.JobArt || null;
  const PlaceMap = window.PlaceMap || null; // the map, a page of the book (map.js), opened by the gate
  const ART = {
    swordsman: { emoji: '🛡️', world: true }, lookout: { emoji: '🏹', world: true },
    stargazer: { emoji: '🔭', world: true }, lamplighter: { emoji: '🏮', world: true },
    slash: { emoji: '🗡️' }, arrow: { emoji: '🎯' }, star: { emoji: '🌠' }, lamp: { emoji: '🔆' },
    // each job's own attacks past its first: the Swordsman's, the Archer's, the Mage's, the Priest's
    wave: { emoji: '🌙' }, slam: { emoji: '🪨' }, cry: { emoji: '🥁' },
    rain: { emoji: '🌧️' }, caltrop: { glyph: '⁂' }, gale: { emoji: '🌪️' },
    flame: { emoji: '🔥' }, bolt: { emoji: '🔮' }, ward: { glyph: '⬡' },
    hammer: { emoji: '🔨' }, ray: { emoji: '💫' }, judge: { emoji: '⚖️' },
    stew: { emoji: '🍲' }, tailwind: { emoji: '💨' }, courage: { emoji: '💪' }, lodestone: { emoji: '🧲' },
    heal: { emoji: '🩹' }, vacuum: { emoji: '✨' }, bomb: { emoji: '💥' }, legend: { emoji: '🌟' }, heal30: { emoji: '🩹' },
    whiteear: { emoji: '🐧', world: true }, spurpig: { emoji: '🦎', world: true }, oxfin: { emoji: '🐟', world: true },
    woodsplit: { emoji: '🦀', world: true }, backeye: { emoji: '🐧', world: true }, floodmoan: { emoji: '🐋', world: true },
    // 迷穀林 Wayglow Wood (block 3); gibbonup is 白猿 up its tree
    threehead: { emoji: '🐔', world: true }, chick: { emoji: '🐤', world: true }, gibbon: { emoji: '🐒', world: true },
    gibbonup: { emoji: '🐒', world: true }, clearmind: { emoji: '🕊️', world: true }, onehorn: { emoji: '🦏', world: true },
    songstripe: { emoji: '🦓', world: true }, foal: { emoji: '🐴', world: true }, oldglow: { emoji: '🌳', world: true },
    // 勒拿 Lerna (block G1), Greece's first place: drawn in pixels in either art (world-art.js BORROW)
    crumbsnatcher: { emoji: '🐭', world: true }, naphare: { emoji: '🐇', world: true }, puffjaw: { emoji: '🐸', world: true },
    sidestep: { emoji: '🦀', world: true }, karkinos: { emoji: '🦀', world: true }, hydra: { emoji: '🐍', world: true },
    light: { glyph: '✦', world: true }, crate: { emoji: '📦', world: true }, page: { emoji: '📜', world: true },
    gate: { emoji: '🚪', world: true }, library: { emoji: '📚', world: true },
    'slot.whirl': { emoji: '🌀' }, 'slot.multi': { glyph: '⇶' }, 'slot.freeze': { emoji: '❄️' }, 'slot.pillar': { emoji: '🔦' },
    'slot.power': { emoji: '⚔️' }, 'slot.area': { emoji: '⭕' }, 'slot.speed': { emoji: '⏩' },
    'slot.hp': { emoji: '🧥' }, 'slot.move': { emoji: '👟' }, 'slot.pickup': { emoji: '🕸️' },
    // A level-up card says what kind it is by shape (new, upgrade, boost, heal) and a word, and
    // what an upgrade changes by picture and a word: damage, size, seconds between attacks, healing.
    'cat.weapon_new': { glyph: '✚' }, 'cat.weapon_up': { glyph: '▲' }, 'cat.passive': { glyph: '✦' }, 'cat.fallback': { glyph: '♥' },
    'stat.dmg': { emoji: '⚔️' }, 'stat.arc': { glyph: '⭕' }, 'stat.blast': { glyph: '⭕' }, 'stat.radius': { glyph: '⭕' },
    'stat.cd': { emoji: '⏱' }, 'stat.heal': { glyph: '♥' }, 'stat.pierce': { glyph: '↣' },
    // the Swordsman's own: how wide a crescent cuts, how far a crack runs and how long it stops
    // them, how long the drum sounds
    'stat.width': { glyph: '↔' }, 'stat.len': { glyph: '→' }, 'stat.stop': { glyph: '⏸' },
    'stat.dur': { glyph: '⏱' },
  };
  // The interface's own small pictures (art-bible 0.9): a dictionary line keeps the emoji as its
  // text form (copied text, the picture's alt) and the page shows world-art.js's hud.* drawing.
  const HUD_PIC = {
    '♥': 'heart', '⏱': 'sun', '💀': 'paw', '⏸': 'pause', '🎒': 'bundle', '✦': 'seed', '⚙': 'gear', '🗺': 'map',
    '🏠': 'home', '🔊': 'gong', '🔇': 'mute', '🌐': 'lang', '💾': 'save', '⬇': 'export', '⬆': 'import', '📋': 'copy',
    '🔒': 'lock', '🔓': 'unlock', '🗑': 'delete', '📊': 'rods', '🎲': 'die', '🚫': 'nope', '📌': 'pin', '👆': 'tap', '⌨': 'keys',
  };
  for (const e in HUD_PIC) ART['hud.' + HUD_PIC[e]] = { glyph: e };
  const HUD_RE = new RegExp('(' + Object.keys(HUD_PIC).join('|') + ')\\uFE0F?', 'gu');
  const HUD_ONE = new RegExp(HUD_RE.source, 'u');
  /** A line with each interface emoji as its picture's mark (setRich draws them). */
  function hudMarks(text) {
    return String(text).replace(HUD_RE, (m, e) => picMark('hud.' + HUD_PIC[e]));
  }
  /** The text form of a code's picture, for buttons, tables and the HUD. */
  function icon(code) {
    const a = ART[code];
    return (a && (a.emoji || a.glyph)) || '';
  }
  /** A skill slot's picture code: the job's own one when it has one, else the shared one. */
  function slotCode(job, slot) {
    return ART['slot.' + job + '.' + slot] ? 'slot.' + job + '.' + slot : 'slot.' + slot;
  }
  // A run names every attack as its job's own (jobs.md 第 11b 塊): the weapon's id picks the
  // numbers, the job picks the name and the picture; the job's move goes by its skill slot.
  function runJob() {
    return state && state.hero ? state.hero.id : curJob();
  }
  /** The picture code of an attack, the job's move or a boost in a run. */
  function thingCode(id) {
    if (Core.WEAPON_IDS.includes(id)) return Core.attackOf(runJob(), id);
    if (Core.ACTIVE_SKILLS.includes(id)) return slotCode(runJob(), id);
    return id;
  }
  /** Its name, the same way. */
  function thingName(id) {
    if (Core.WEAPON_IDS.includes(id)) return t('name.' + Core.attackOf(runJob(), id));
    if (Core.ACTIVE_SKILLS.includes(id)) return t(Skills.nameKey(runJob(), id));
    return t('name.' + id);
  }

  // Small pictures on the page: world-art.js draws a code as a sticker the size of the text beside
  // it (every attack, boost, prize, skill slot, card number and job, the beasts, the chest, the
  // ink drop, the gate and the record's marks) and job-art.js the jobs' own attacks past their
  // first. A string carries a picture as a
  // mark (picMark), so a dictionary line can place it, and setRich turns the marks into pictures.
  // Copied text keeps the text form (icon).
  const JOB_PICS = new Set(Job && Job.iconURL ? Job.CODES : []);
  const PICS = new Set((World && World.iconURL ? World.ICONS.concat(World.MONSTERS, ['crate', 'light', 'gate', 'page']) : []).concat([...JOB_PICS]));
  const PIC_MARK = /\uE000([^\uE001]*)\uE001/;
  // The mark a pressed 🚫 or 📌 puts on each card it can go on (style.css .cards.arm-*), drawn as everywhere.
  if (PICS.has('hud.nope')) {
    for (const [v, code] of [['--pic-nope', 'hud.nope'], ['--pic-pin', 'hud.pin']]) document.documentElement.style.setProperty(v, 'url("' + World.iconURL(code, 26) + '")');
  }
  function picMark(code) {
    return PICS.has(code) ? '\uE000' + code + '\uE001' : icon(code);
  }
  // A picture's CSS size where it sits, about the text beside it: [wide, up to 760 px, up to 600 px].
  // The interface's own: bar (the health bar's ♥), kills (under the time), hudBtn (⏸), gearBtn (⚙️),
  // lock (the big 🔒), tool (the card tools), endNum (the end's two numbers), book (the small book the
  // ink drops fly into), page (this mountain's page on the end).
  const PIC_PX = {
    slot: [17, 17, 14], card: [46, 40, 40], line: [18, 18, 18], title: [44, 44, 40], boss: [40, 40, 36],
    table: [18, 18, 18], why: [17, 17, 17], hero: [24, 24, 21], prize: [56, 56, 48], outcome: [76, 76, 60],
    node: [18, 18, 18], need: [14, 14, 14], detail: [22, 22, 22], block: [15, 15, 15], msg: [17, 17, 17],
    stat: [30, 30, 26], gear: [18, 18, 18], dmg: [22, 22, 20], me: [26, 26, 24], tile: [15, 15, 14],
    foe: [32, 32, 26], elite: [38, 38, 32], chief: [50, 50, 42], bit: [24, 24, 20], // the map card's monsters (bit: a small one that pops out of a bigger one)
    piece: [44, 44, 34], pieceBig: [76, 76, 54], partRow: [26, 26, 22], // the bag: a piece, the picked one, a row's slot
    pieceCard: [76, 76, 76], // a loot card's piece: its box's height (style.css .loot-pic), so it is never scaled
    sack: [34, 34, 26], sackFly: [48, 48, 40], // a run's sacks: in the row under ⏸, and as one falls
    foeRow: [26, 26, 24], // the end's table of what hurt you: a kind of monster
    bar: [17, 17, 14], kills: [17, 17, 14], hudBtn: [24, 24, 22], gearBtn: [24, 24, 22], lock: [20, 20, 18],
    tool: [28, 28, 26], endNum: [32, 32, 26], book: [30, 30, 24], page: [128, 128, 100], pageShort: [64, 64, 64],
    // the library's book: a beast in its cell, a charm in its frame, the page's seal; the end's row
    // of charms: the charm in its frame, the beast's head on a card's back and in the frame's corner
    bookBeast: [64, 60, 46], charm: [48, 44, 38], seal: [40, 40, 34], endCharm: [36, 36, 34], endBeast: [34, 34, 32], endWho: [20, 20, 18],
    newMark: [18, 18, 18], // the book in a charm's 新 (style.css .cc-new img: 18 px), drawn at that size rather than shrunk
    // a piece's holes (plan.md 2.9): a charm in a tile's or a card's hole, in the bar's, in the list of charms
    hole: [16, 16, 14], holeBig: [30, 30, 26], holeRow: [34, 34, 30],
  };
  const NARROW = matchMedia('(max-width: 600px)'), MID = matchMedia('(max-width: 760px)');
  // a short desktop window: the end page's picture is 64 px there (style.css), drawn at that size rather than shrunk
  const SHORT = matchMedia('(min-width: 761px) and (max-height: 820px)');
  function picPx(where) {
    const s = PIC_PX[where] || PIC_PX.line;
    return NARROW.matches ? s[2] : MID.matches ? s[1] : s[0];
  }
  /** A code's small picture where it sits: an img with its text form as alt, or that text where there is no picture. */
  function pic(code, where, alt) {
    const px = picPx(where), url = JOB_PICS.has(code) ? Job.iconURL(code, px) : PICS.has(code) ? World.iconURL(code, px) : '';
    const text = alt == null ? icon(code) : alt;
    if (!url) return document.createTextNode(text);
    const img = new Image(px, px);
    img.className = 'pic';
    img.alt = text;
    img.draggable = false;
    img.src = url;
    return img;
  }
  /** Put text into a node, each picture mark as its picture. */
  function setRich(node, text, where) {
    node.textContent = '';
    hudMarks(text).split(PIC_MARK).forEach((s, i) => {
      if (i % 2) node.append(pic(s, where));
      else if (s) node.append(s);
    });
    return node;
  }
  function richEl(tag, cls, text, where) {
    return setRich(el(tag, cls), text, where);
  }
  /** Put a line of text into a node, each interface emoji as its picture (plain text stays plain text). */
  function setLine(node, text, where) {
    text = String(text);
    if (HUD_ONE.test(text)) setRich(node, text, where || 'line');
    else node.textContent = text;
    return node;
  }
  /**
   * Draw a code's picture at (x, y) in the current transform. A world picture stands there (the
   * point is the middle of its body) at its own size; o is passed on to it (t, phase, facing,
   * anim, at, tier, size, me: see world-art.js). The rest are emoji, centred, size units across.
   */
  function drawArt(code, x, y, size, flash, o) {
    const a = ART[code];
    if (!a) return;
    if (a.world && World) {
      o = o || {};
      o.flash = !!flash;
      if (reduceMotion) o.still = true;
      World.draw(ctx, code, x, y, o);
    } else if (a.emoji || a.glyph) {
      drawSprite(sprite(a.emoji || a.glyph, size || 32, flash), x, y);
    }
  }
  /** Where a world picture's top is, above the point it stands on (world units, negative). */
  function artTop(code) {
    const a = ART[code];
    return World && a && a.world ? World.box(code).y0 : -24;
  }
  const UI_FONT = getComputedStyle(document.documentElement).getPropertyValue('--font') || 'sans-serif';
  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) setLine(n, text);
    return n;
  }
  /**
   * The one 🔒 of "can't use it, can't pick it yet", the same size wherever it sits (style.css
   * .lock-mark): on another job's piece in the bag and in the bar under it, on a slot of the skill
   * tree that needs another first, on a place not yet drawn and its card. What it waits for is beside it.
   */
  function lockMark() {
    const m = el('span', 'lock-mark');
    m.append(pic('hud.lock', 'lock', ''));
    m.setAttribute('aria-hidden', 'true');
    return m;
  }
  /** A level out of max as dots, the way the skill tree shows it; fresh marks the dot just reached. */
  function pipsEl(cls, lv, max, fresh) {
    const box = el('span', 'dots' + (cls ? ' ' + cls : ''));
    for (let i = 0; i < max; i++) {
      const d = el('i', i < lv ? 'on' : null);
      if (fresh && i === lv - 1) d.classList.add('just');
      box.append(d);
    }
    return box;
  }
  function show(id) { $(id).classList.remove('hidden'); }
  function hide(id) { $(id).classList.add('hidden'); }
  function visible(id) { return !$(id).classList.contains('hidden'); }

  // ------------------------------------------------------------ canvas and sprite cache

  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  let dpr = 1, VW = 0, VH = 0;
  let sprRes = 1;          // device pixels per world unit for the sprites drawn now (the plaza zooms)
  const spriteCache = new Map();

  /** Device pixels per world unit for what is drawn next; world pictures are kept per resolution. */
  function setSprRes(r) {
    sprRes = r;
    if (World) World.setRes(r);
  }

  function resize() {
    // pixel art (?art=pixel) needs the screen's own pixels: a 3x phone given a 2x canvas stretches it 1.5
    // times and the pixel edges blur; the drawn art keeps the 2x cap (it costs 2.25 times the pixels at 3x)
    dpr = Math.min(window.PixelArt && window.PixelArt.on ? 3 : 2, window.devicePixelRatio || 1);
    VW = window.innerWidth;
    VH = window.innerHeight;
    canvas.width = Math.round(VW * dpr);
    canvas.height = Math.round(VH * dpr);
    canvas.style.width = VW + 'px';
    canvas.style.height = VH + 'px';
    spriteCache.clear();
    if (World) World.reset(); // drawn again at the new size when next needed
    setSprRes(dpr);
    warmed = warmedPics = false;
    if (state) { state.view.w = VW; state.view.h = VH; }
    if (lobby) Lobby.refit(lobby, VW, VH);
  }

  /** Emoji pre-rendered once to an offscreen canvas (sharp at the current zoom), then drawn with drawImage. */
  function sprite(emoji, size, flash) {
    const res = sprRes;
    const key = emoji + '|' + size + '|' + res + (flash ? '|f' : '');
    let c = spriteCache.get(key);
    if (c) return c;
    const px = Math.ceil(size * 1.3 * res);
    c = document.createElement('canvas');
    c.width = px;
    c.height = px;
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = Math.round(size * res) + 'px ' + EMOJI_FONT;
    g.fillText(emoji, px / 2, px / 2 + size * res * 0.05);
    if (flash) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillRect(0, 0, px, px);
    }
    c.dw = px / res;
    spriteCache.set(key, c);
    return c;
  }

  function drawSprite(spr, x, y, rot) {
    const s = spr.dw;
    if (rot) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.drawImage(spr, -s / 2, -s / 2, s, s);
      ctx.restore();
    } else {
      ctx.drawImage(spr, x - s / 2, y - s / 2, s, s);
    }
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  /** The run's place behind everything, for the world rectangle (x0, y0, w, h): 招搖山's shore or 迷穀林's forest floor. */
  function drawGround(x0, y0, w, h) {
    if (!World) {
      ctx.fillStyle = '#2b2d36';
      ctx.fillRect(x0, y0, w, h);
      return;
    }
    World.ground(ctx, x0, y0, w, h, { place: state ? state.stage : 'beckon' });
  }

  // ------------------------------------------------------------ state

  let state = null;        // the run; null on the desk, in the character maker and in the plaza
  let lobby = null;        // the plaza from lobby.js; positions in world units
  let menu = null;         // 'desk', 'create' or 'map' while one of those screens is open
  let paused = false;
  let acc = 0;
  let lastNow = 0;
  let shownSeq = -1;       // offer currently on screen (level-up or chest)
  let toolArmed = null;    // 'banish' or 'pin' while that card tool waits for a card
  let redrawn = false;     // the next level-up on screen is the same one drawn again (no level-up sound)
  let endShown = false;
  const savedJob = storageGet(HERO_KEY);
  let lastJob = MAKER_JOBS.includes(savedJob) ? savedJob : MAKER_JOBS[0]; // the job picked last in the maker
  let curId = Number(storageGet(CHAR_KEY)) || 0;              // the character in the plaza (or played last)
  let runChar = null;      // { id, look, gear } of the character in the run, fixed when it starts
  let warmFor = '';        // whose run pictures are drawn ahead, of which place, in what gear (warmKey)
  let warmPlace = 'beckon'; // that place: the one the map will pick (mapPick)
  const keys = new Set();
  // Touch and mouse: hold anywhere and drag to move, like a floating stick.
  const STICK_R = 56;
  let stick = null;        // { id, x0, y0, x, y, far } in CSS pixels; far: moved too much to be a tap

  // The save: the characters, their trees, the record.
  let save = null;          // the save as last read from this browser
  let saveLocked = false;   // a newer version wrote it: show it, never write over it
  let selSlot = null;       // the slot in the tree's detail bar
  let selAttr = null;       // the stat (素質) in the detail bar instead, when one is picked
  let grown = null;         // { slot: level before } for the dots that just filled (looks only)
  let spGain = null;        // what the run that just ended added: { exp, lv0, lv1, sp, pts }
  let flyTimer = null;
  let loot = null;          // the pieces the run that just ended brought: { items }, or null
  let records = null;       // what the run that just ended beat in the record (戰績): { time, kills }, or null
  let lootSounds = [];      // the card sounds still to come while the cards turn
  let bookRun = null;       // what the run that just ended wrote in the book (Book.applyRun), or null
  let charmSounds = [];     // the end row's sounds still to come while its cards turn
  let sackFlies = [];       // the sacks on their way to the row under ⏸: { e (the event), tile, el, age, go, x, y }
  let bagFigs = [];         // the bag's picture of you in what you have on
  let bagPick = null;       // the id of the piece picked in the bag
  let holePick = null;      // the hole whose list of charms is open in the bag: { id (the piece), i }

  // UI-only effects. These use Math.random: looks only, never game results.
  let dmgNums = [], booms = [], slashes = [], trails = [], heals = [], puffs = [], frosts = [], pillars = [], rayFlashes = [];
  let drumBeat = -9; // when the War Drum last beat (its head gives, rings go out)
  let cracks = [], calls = [], sparks = [], whirls = []; // the Swordsman's: Ground Slam's cracks, War Drum's call going out, seeds cut in the air, Whirlwind
  let gales = []; // the Archer's: Gale's gust going out (Arrow Rain and the caltrops are drawn from the run's own state)
  let shakeT = 0, hurtT = 0, bombT = 0, healT = 0, blockT = 0, shieldT = 0; // blockT: the shield took a hit; shieldT: it grew back
  // seconds a cut, a monster's last ink flecks, Freeze's frost, a Light Pillar, a crack, the drum's call, a cut seed and a Whirlwind last
  const LIFE = { slash: 0.22, puff: 0.4, frost: 0.45, pillar: 0.4, crack: 0.55, call: 0.6, spark: 0.3, whirl: 0.5, gale: 0.4 };
  let pose = null;                 // how your job moves in a run (jobPose)
  let avatarFace = 1;              // which way you face in the plaza: right 1, left -1
  const avatarRun = { dist: 0, x: null, y: 0 }; // how far you ran there: the running frame (drawAvatar)
  let warmed = false;              // the run's pictures, drawn ahead while you stand in the plaza
  let bookPage = null;             // the book's page open (a place's id; renderBook)
  let warmedPics = false;          // and the page's small pictures, after them
  let heroWarm = true;             // 穿上 on the end page: you in the new gear, drawn ahead for 再出發 (warmHero)
  const lightSeen = new WeakMap(); // ink drop: { ph, born } for its own shimmer and how it pops in
  const mobFace = new WeakMap();   // monster: the side it faces and how it walks (faceOf)

  // ------------------------------------------------------------ the plaza (lobby)

  const media = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
  const reduceMotion = media('(prefers-reduced-motion: reduce)');
  const touchFirst = media('(hover: none) and (pointer: coarse)');
  // One window at a time: the skill tree, the bag, the book (the library's), and from ⚙️ the save
  // file, the record and the keys. A question (askOv) sits over them.
  const PANELS = ['skillsOv', 'bagOv', 'saveOv', 'statsOv', 'keysOv', 'bookOv'];
  let hintOn = !storageGet(SEEN_KEY); // on a touch screen, how to move shows under you until you first move
  let tapBoxes = [];                   // screen boxes that count as a tap on their spot (the gate's arch and its light)
  let drawnBoxes = [];                 // every label drawn on the plaza last frame (the test page checks overlaps)
  let hoverId = null;

  function randomSeedWord() {
    const words = t('seedWords').split(',');
    return words[Fair.randomUint32() % words.length] + (10 + (Fair.randomUint32() % 90));
  }

  /** The character in the plaza, from the save as last read; null when it is gone (deleted in another tab). */
  function curChar() {
    return save ? Save.char(save, curId) : null;
  }
  function curJob() {
    const c = curChar();
    return c ? c.job : lastJob;
  }
  /** What a character is called; one made before names (only while the save cannot be written) goes by its job. */
  function charName(c) {
    return c.name || t('hero.' + c.job + '.name');
  }
  /** The names a new character can start with, in this language (the maker fills in the first free one). */
  function namePool() {
    return t('charNames').split(',');
  }

  function markSeen() {
    if (!hintOn) return;
    hintOn = false;
    storageSet(SEEN_KEY, '1');
  }

  function panelOpen() { return PANELS.some(visible) || visible('askOv') || visible('pickOv') || visible('awayOv'); }
  function closePanels() {
    PANELS.forEach(hide);
    hide('sheetOv');
    holePick = null;
    dropAsk();
    plan = null;
    bagFigs = [];
  }
  function openPanel(id) {
    if ((id === 'skillsOv' && !SKILLS_ON) || (id === 'bagOv' && !GEAR_ON) || ((id === 'skillsOv' || id === 'bagOv') && !curChar())) return;
    closePanels();
    closeGear();
    keys.clear();
    stick = null;
    if (id === 'skillsOv') openSkills();
    if (id === 'bagOv') openBag();
    if (id === 'statsOv') renderStats();
    if (id === 'keysOv') renderKeys();
    if (id === 'bookOv') { bookPage = null; renderBook(); } // it opens at the place last gone to
    show(id);
    if (id === 'bagOv') {
      requestAnimationFrame(() => drawFigs(0, bagFigs)); // once it is laid out
      const at = document.querySelector('#bagOv .bag-tile[aria-pressed="true"]');
      if (at) at.focus({ preventScroll: true }); // the picked piece: Tab goes on to 穿上
    }
    sfx('panel');
  }
  /**
   * Esc, K (the skill tree), I (the bag) or a press beside a window: a question only closes; the
   * skill tree asks first when its plan is not applied.
   */
  function closeByUser() {
    if (holePick && visible('bagOv')) closeHolePick(); // a hole's list of charms first, then the bag
    else if (visible('awayOv')) takeAway();
    else if (visible('askOv')) dropAsk();
    else if (visible('skillsOv') && planDirty() && !saveLocked) ask('ask.apply', applyPlan, closePanels);
    else closePanels();
  }

  // ⚙️: 選擇角色 only in the town (the desk and the maker are where you choose); 語言 opens the two languages under it.
  function gearItems() {
    $('btnCharsOpen').classList.toggle('hidden', !lobby);
  }
  function closeGear() {
    $('gearMenu').open = false;
    showLangs(false);
  }
  function showLangs(on) {
    $('langSwitch').classList.toggle('hidden', !on);
    $('btnLangOpen').setAttribute('aria-expanded', on ? 'true' : 'false');
  }

  // A question before a step that leaves something behind: changing character, closing the skill
  // tree with its plan not applied, loading a save file over this one. 確定 runs yes, 取消 runs no
  // (when there is one); Esc or a press beside it only closes the question. note: a line under it
  // that says when to answer yes (a link from another device).
  let asking = null; // { key, yes, no, note } while a question is open
  function ask(key, yes, no, note) {
    asking = { key: key, yes: yes, no: no || null, note: note || null };
    $('askText').textContent = t(key);
    $('askNote').textContent = note ? t(note) : '';
    $('askNote').classList.toggle('hidden', !note);
    keys.clear();
    stick = null;
    show('askOv');
    $('btnAskYes').focus();
  }
  function answerAsk(ok) {
    const a = asking;
    dropAsk();
    const fn = a && (ok ? a.yes : a.no);
    if (fn) fn();
  }
  function dropAsk() {
    asking = null;
    hide('askOv');
  }

  /** The town with the character chosen on the desk: only you stand here. */
  function showLobby() {
    const c = curChar();
    if (!c) {
      showDesk();
      return;
    }
    leaveWorld();
    hideScreens();
    const place = mapPick(c); // back from a run too: a mountain just won opens the next, and the map will pick it
    if (warmFor !== warmKey(c, place)) {
      warmFor = warmKey(c, place);
      warmPlace = place;
      warmed = warmedPics = false;
    }
    lobby = Lobby.createLobby(c.job, VW, VH);
    meSig = '';
    show('lobbyUi');
    gearItems();
    show('langBox');
    if (cloud) cloud.poke(); // a cloud copy that waited for the town (it never comes during a run)
    checkAway();
  }

  /** Close the plaza or the run, and every panel and overlay on them. */
  function leaveWorld() {
    if (PlaceMap) PlaceMap.close();
    state = null;
    lobby = null;
    menu = null;
    paused = false;
    endShown = false;
    clearTimeout(chestTimer);
    stopFly();
    growSeq++;
    hushLoot();
    clearSacks(true);
    ['hud', 'levelOv', 'chestOv', 'pauseOv', 'endOv', 'bossBar', 'lobbyUi'].forEach(hide);
    closePanels();
    closeGear();
    keys.clear();
    stick = null;
    hoverId = null;
    canvas.style.cursor = '';
  }

  function lobbyStep(dt) {
    if (panelOpen()) {
      lobby.me.moving = false;
      return;
    }
    const entered = Lobby.step(lobby, readInput(), dt);
    if (lobby.walked > 60) markSeen();
    for (const s of entered) {
      actOn(s);
      if (state || menu || panelOpen()) return;
    }
  }

  function actionable(s) {
    return !!s && (s.kind === 'gate' || s.kind === 'library');
  }

  /** Walking into a spot or tapping it: out through the gate, onto the map to pick a place; into the library, the book open. */
  function actOn(s) {
    if (state || !actionable(s)) return;
    if (s.kind === 'library') openPanel('bookOv');
    else openMap();
  }

  // ------------------------------------------------------------ the book's map (map.js)

  /**
   * The gate: the map, pages of the book, to pick a place; pressing the picked one (or its card's ▶)
   * starts a run there. A place drawn that this character has never been to is picked for you (it
   * was just drawn); else the one it went to last; else the newest one drawn. The next one is a faint
   * outline with ？ and no name (plan.md 2.3). A beast on a card is drawn once the book has met it
   * (見, book.js), else it is a shadow. One page a region, and the world's (W2, world-map.md 3.1):
   * the map opens at the region of the place it picks, or at the world when a region has just opened
   * that this character has never been into (beating its home's first boss opens the others).
   */
  function openMap() {
    const c = curChar();
    if (state || menu || !c) return;
    if (!PlaceMap || !Stage) {
      startRun('beckon');
      return;
    }
    keys.clear();
    stick = null;
    hoverId = null;
    canvas.style.cursor = '';
    closePanels();
    closeGear();
    menu = 'map';
    ['lobbyUi', 'langBox'].forEach(hide);
    const home = homeOf(c), met = (m) => Book.step(save, m.from || m.type) >= Book.STEP.met;
    const went = new Set(save.runs.filter((r) => r.char === c.id).map((r) => knownPlace(r.stage)));
    const regions = mapRegions().map((r) => ({
      id: r, name: t('region.' + r), open: Core.regionOpen(r, home, c.wins), pick: mapPick(c, r),
      key: Core.STAGES[knownPlace(Core.firstPlace(home))].boss, // whose defeat opens it (your home's first boss)
      places: Core.regionPlaces(r).map((id) => {
        const S = Core.STAGES[id];
        return {
          id: id, ready: S.ready, state: Core.placeState(id, c.wins, home), name: S.ready ? t('place.' + id) : '？', boss: S.boss, lv: S.suggest, wins: (c.wins && c.wins[id]) || 0,
          foes: Core.placeMonsters(id).map((m) => ({ type: m.type, rank: m.rank, piece: !!m.from, met: met(m) })),
        };
      }),
    }));
    const pick = mapPick(c), fresh = regions.find((r) => r.open && r.id !== home && !r.places.some((p) => went.has(p.id)));
    PlaceMap.open({
      regions: regions, page: fresh ? 'world' : Core.STAGES[knownPlace(pick)].region, pick: fresh ? fresh.id : pick, town: t('place.town'),
      label: t('map.title'), world: t('map.worldLabel'), still: reduceMotion, lock: lockMark,
      hero: { job: c.job, look: c.look || {}, gear: Items.gearLooks(save, c) }, card: mapCardOf, regionCard: regionCardOf, go: startRun, close: closeMap,
    });
  }
  /** The regions of the world page: every region made that has a place written into the book. */
  function mapRegions() {
    return Regions.ready().filter((r) => Core.regionPlaces(r).some((id) => Core.STAGES[id].ready));
  }

  /**
   * A region's card on the world page: its name; one you can go into shows each place's boss (drawn
   * once beaten there, else a shadow: how much of it is written, without a word); one you cannot yet
   * shows the big 🔒 and the boss whose defeat opens it, with a word.
   */
  function regionCardOf(r) {
    const box = el('div', 'mc-wrap'), head = el('div', 'mc-head');
    if (!r.open) head.append(lockMark());
    head.append(el('b', 'mc-name', r.name));
    box.append(head);
    if (!r.open) {
      const k = el('div', 'mc-key');
      k.append(pic(r.key, 'foe', t('enemy.' + r.key)), el('span', '', t('map.key', { boss: t('enemy.' + r.key) })));
      box.append(k);
      return box;
    }
    const row = el('div', 'mc-regs'); // each place's boss, drawn once beaten there: the row says how much is written, no words
    for (const p of r.places) {
      if (!p.ready) continue;
      const img = pic(p.boss, 'foe', p.state === 'lit' ? t('enemy.' + p.boss) : '？');
      if (img.classList && p.state !== 'lit') img.classList.add('unmet');
      row.append(img);
    }
    box.append(row);
    return box;
  }

  /**
   * A character's home region (save.js), or the first region made when this build has no places
   * there (a save from a later build, or one edited by hand): the regions it can go into start there.
   */
  function homeOf(c) {
    const home = c && c.home;
    return Regions.has(home) && Core.regionPlaces(home).some((id) => Core.STAGES[id].ready) ? home : Regions.ready()[0];
  }

  /**
   * The place the map picks for a character (and the one whose pictures the town draws ahead): the
   * newest place it can go to and never went, else where it went last, else the farthest it can go;
   * in one region (region: what its page picks when turned to), else in its home region first and
   * then the others it can go into.
   */
  function mapPick(c, region) {
    const home = homeOf(c), regs = region ? [region] : [home].concat(mapRegions().filter((r) => r !== home));
    const can = [].concat(...regs.map((r) => Core.regionPlaces(r))).filter((id) => Core.placeState(id, c.wins, home) !== 'unwritten');
    const went = new Set(save.runs.filter((r) => r.char === c.id).map((r) => r.stage || 'beckon'));
    const fresh = can.filter((id) => Core.placeState(id, c.wins, home) === 'open' && !went.has(id))[0];
    const last = Save.lastStage(save, c.id);
    return fresh || (can.includes(last) ? last : can.filter((id) => Core.STAGES[id].region === (region || home)).pop() || can[0] || null);
  }

  /**
   * A mountain's card on the map, in words a glance reads (a picture and a number alone were not
   * read): its name, 建議 Lv (the level it is made for) and 贏 N 次 (how often this character beat
   * it: the save's wins); under them its beasts as pictures as you meet them (what one breaks into
   * smaller), its elite bigger and its boss biggest with 王 beside it (a shadow until met). One not
   * drawn yet ('unwritten', the faint outline) shows the big 🔒, ？ and its level only, on a dashed card.
   */
  function mapCardOf(p) {
    const box = el('div', 'mc-wrap'), head = el('div', 'mc-head'), blank = p.state === 'unwritten';
    if (blank) head.append(lockMark());
    head.append(el('b', 'mc-name', blank ? '？' : p.name), el('span', 'mc-lv', t('map.suggest', { lv: t('char.lv', { lv: p.lv }) })));
    box.append(head);
    if (blank) return box;
    head.append(el('span', 'mc-lifted', t('map.lifted', { n: p.wins })));
    const foes = el('div', 'mc-foes');
    for (const m of p.foes) {
      const said = !m.met ? '？' : m.rank === 'boss' ? t('enemy.' + m.type) : icon(m.type);
      const img = pic(m.type, m.rank === 'boss' ? 'chief' : m.rank === 'elite' ? 'elite' : m.piece ? 'bit' : 'foe', said);
      if (img.classList) {
        img.classList.add('mc-' + m.rank);
        if (!m.met) img.classList.add('unmet');
      }
      if (m.rank !== 'boss') { foes.append(img); continue; }
      const chief = el('span', 'mc-chief'); // 王 beside it, shadow or not: one piece, so a narrow card never leaves 王 on a line alone
      chief.append(img, el('b', 'mc-bosstag', t('map.boss')));
      foes.append(chief);
    }
    box.append(foes);
    if (p.state === 'lit') box.append(trainBtn(p.id));
    return box;
  }

  /**
   * 練功 on a beaten mountain's card (auto.js): pressed, this character plays a run there for every
   * full hour you are away (✓ while it does; one character trains at a time); pressed again, it stops.
   */
  function trainBtn(stage) {
    const b = el('button', 'mc-train', t('auto.train'));
    b.type = 'button';
    const mark = () => {
      const c = curChar(), on = !!c && Auto.training(save, c.id, stage);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    };
    mark();
    b.addEventListener('click', () => {
      const c = curChar();
      if (!c || saveLocked) return;
      changeSave((s) => {
        if (Auto.training(s, c.id, stage)) Auto.stop(s);
        else Auto.start(s, c.id, stage, Date.now());
        return true;
      });
      mark();
      sfx('panel');
    });
    return b;
  }

  // ------------------------------------------------------------ 練功: coming back (auto.js)

  // The runs played for the hours away: { plan, results, out (what they gave, once in the save), stop }
  let away = null;

  /**
   * Back (the page opens or comes into view, the town or the desk shows): when 練功 has full hours
   * waiting, the card comes up at once with a frame per run, and the runs play behind it (a worker,
   * so the card keeps moving); each frame shows the boss as its run ends (drawn: won; its shadow:
   * not). When all have ended their experience goes to the character and the card says how much.
   */
  function checkAway() {
    if (away || state || !save || saveLocked || document.hidden) return;
    loadSave();
    if (saveLocked) return;
    const now = Date.now();
    let plan = null;
    try {
      changeSave((s) => Auto.landed(s, now, AUTO_HOUR)); // a day written for the other clock is today
      plan = Auto.plan(save, now, AUTO_HOUR);
    } catch (err) { // never stuck on the same error: training stops, the game goes on
      console.error(err);
      changeSave((s) => { Auto.stop(s); return true; });
      return;
    }
    if (!plan) return;
    const c = Save.char(save, plan.char);
    away = { plan: plan, results: [], out: null, stop: null, boss: Core.STAGES[knownPlace(plan.stage)].boss, name: c ? charName(c) : '' };
    keys.clear();
    stick = null;
    closeGear();
    $('awayTitle').textContent = t('auto.away', { h: plan.h });
    const row = $('awayRuns');
    row.textContent = '';
    for (let i = 0; i < plan.h; i++) row.append(el('span', 'away-run wait'));
    $('awayGot').textContent = '';
    $('btnAwayTake').disabled = true;
    show('awayOv');
    sfx('panel');
    const mine = away;
    away.stop = playAway(plan.jobs, (i, r) => {
      if (away !== mine) return;
      mine.results[i] = r;
      let cell;
      if (r.end === 'error') cell = el('span', 'away-run miss', '✕'); // not played: nothing from it
      else {
        cell = el('span', 'away-run ' + (r.end === 'win' ? 'won' : 'lost'));
        cell.append(pic(mine.boss, 'foe', t(r.end === 'win' ? 'end.win' : 'end.lose')));
      }
      row.children[i].replaceWith(cell);
    }, () => {
      if (away !== mine) return;
      let out = null;
      try {
        changeSave((s) => { out = Auto.apply(s, mine.plan, mine.results, Date.now(), AUTO_HOUR); return !!out; });
      } catch (err) { // it broke: training stops, so the same runs are not played again each time
        console.error(err);
        out = null;
        try { changeSave((s) => { Auto.stop(s); return true; }); } catch (e2) { /* the save cannot be written: nothing more to do */ }
      }
      if (!out) { hide('awayOv'); away = null; return; } // another tab or device played them already (or it broke): nothing given
      mine.out = out;
      const got = $('awayGot');
      got.textContent = '';
      got.append(el('b', 'away-name', mine.name), el('span', 'away-exp', t('end.exp', { n: fmtNum(out.exp) })));
      if (out.lv1 > out.lv0) got.append(el('span', 'away-lv', t('end.lvUp') + ' ' + t('char.lv', { lv: out.lv1 })));
      const b = $('btnAwayTake');
      b.disabled = false;
      b.focus({ preventScroll: true });
      if (lobby) meSig = ''; // the corner's level and bar again
      if (menu === 'desk') renderDesk(); // the character's map shows its new level behind the card
    });
  }

  /**
   * Play the runs: in a worker when the page can start one, else here one at a time (a file: page,
   * or the worker failed: what it had not finished). onRun(i, result) as each ends, then onDone().
   * Returns a function that stops them.
   */
  function playAway(jobs, onRun, onDone) {
    let next = 0, stopped = false, timer = 0, w = null;
    const here = () => {
      if (stopped) return;
      if (next >= jobs.length) { onDone(); return; }
      const i = next++;
      let r;
      try { r = Auto.play(jobs[i]); } catch (err) { console.error(err); r = Auto.failed(); } // a run that breaks still ends: ✕, nothing from it
      onRun(i, r);
      timer = setTimeout(here, 0);
    };
    try {
      if (window.Worker && location.protocol !== 'file:') w = new Worker('auto-worker.js' + VER);
    } catch (e) { w = null; }
    if (w) {
      w.onmessage = (e) => {
        if (stopped) return;
        if (e.data && e.data.done) { w.terminate(); w = null; onDone(); return; }
        next = e.data.i + 1;
        onRun(e.data.i, e.data.r);
      };
      w.onerror = (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (w) w.terminate();
        w = null;
        here(); // the rest on this page
      };
      w.postMessage({ jobs: jobs });
    } else {
      timer = setTimeout(here, 0);
    }
    return () => { stopped = true; clearTimeout(timer); if (w) w.terminate(); };
  }

  /** 收下 (or Esc): the card goes once its runs have ended; their experience is the character's already. */
  function takeAway() {
    if (!away || !away.out) return;
    away = null;
    hide('awayOv');
    sfx('panel');
    if (lobby) meSig = '';
  }

  /** ✕ or Esc on the map: back in town, standing where you were. */
  function closeMap() {
    if (menu !== 'map') return;
    PlaceMap.close();
    menu = null;
    keys.clear();
    show('lobbyUi');
    show('langBox');
  }

  /** Camera: the plaza fills the screen, so it stays put (lobby.js picks the zoom). */
  function lobbyView() {
    const pl = lobby.plaza;
    return { scale: pl.scale, cx: pl.cx, cy: pl.cy };
  }
  function toScreen(v, x, y) {
    return { x: (x - v.cx) * v.scale + VW / 2, y: (y - v.cy) * v.scale + VH / 2 };
  }
  function toWorld(v, x, y) {
    return { x: (x - VW / 2) / v.scale + v.cx, y: (y - VH / 2) / v.scale + v.cy };
  }
  function nearMe(s) {
    const dx = lobby.me.x - s.x, dy = lobby.me.y - s.y, r = s.r + 60;
    return dx * dx + dy * dy < r * r;
  }

  /** The spot under a screen point: the gate's arch and its light first, then the thing itself. */
  function lobbySpotAtScreen(x, y) {
    for (let i = tapBoxes.length - 1; i >= 0; i--) {
      const b = tapBoxes[i].box;
      if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) return tapBoxes[i].spot;
    }
    const w = toWorld(lobbyView(), x, y);
    return Lobby.spotAt(lobby, w.x, w.y);
  }

  function renderLobby(nowSec) {
    renderMe();
    drawFigs(nowSec, meFigs);
    if (bagFigs.length && visible('bagOv')) drawFigs(nowSec, bagFigs); // drawn again only when one is new or its size changed
    const v = lobbyView(), s = v.scale, tm = reduceMotion ? 0 : nowSec;
    const ui = clamp(s, 0.85, 1.35); // labels grow and shrink with the plaza, within reason
    const spots = lobby.plaza.spots;
    warmRun();
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (VW / 2 - v.cx * s), dpr * (VH / 2 - v.cy * s));
    setSprRes(dpr * s);
    drawPlaza(lobby.plaza, tm);
    for (const sp of spots) {
      if (sp.kind !== 'gate') continue;
      gateLight(sp, nowSec, 'glow'); // behind the arch, so its opening shines
      drawArt('gate', sp.x, sp.y, 96, false, { t: tm });
      gateLight(sp, nowSec, 'halo'); // and a band of light round it
    }
    // The library: in front of me when I stand behind it (my feet above its front edge), else behind me.
    const lib = spots.find((sp) => sp.kind === 'library');
    const behind = lib && lobby.me.y + Lobby.EDGE.feet < lib.foot;
    if (lib && !behind) drawLibrary(lib, nowSec, tm);
    drawAvatar(lobby.me, tm);
    if (lib && behind) drawLibrary(lib, nowSec, tm);
    setSprRes(dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tapBoxes = [];
    drawnBoxes = [];
    for (const sp of spots) if (sp.kind === 'gate' && sp.tap) tapBoxes.push({ spot: sp, box: gateTapBox(v, sp) });
    if (lib) tapBoxes.push({ spot: lib, box: libraryTapBox(v, lib) });
    drawAvatarLabels(v, lobby.me, ui);
    if (stick) drawStick();
  }

  /**
   * The town fills the screen: one open ground, and along the top, beyond the wall's foot (pl.wall),
   * the wall with the glowing gate (plan.md 2.3). No frame.
   */
  function drawPlaza(pl, tm) {
    const gate = pl.spots.find((sp) => sp.kind === 'gate');
    if (World) {
      World.townFloor(ctx, pl.x0, pl.wall, pl.w, pl.y1 - pl.wall); // drawn once and laid like tiles
      World.townWall(ctx, pl.x0, pl.x1, pl.y0, pl.wall, gate ? gate.x : 0, tm);
    } else {
      ctx.fillStyle = '#3a3640';
      ctx.fillRect(pl.x0, pl.wall, pl.w, pl.y1 - pl.wall);
      ctx.fillStyle = '#1e2238';
      ctx.fillRect(pl.x0, pl.y0, pl.w, pl.wall - 50 - pl.y0);
      ctx.fillStyle = '#4a3a28';
      ctx.fillRect(pl.x0, pl.wall - 50, pl.w, 50);
    }
  }

  /** Whose run pictures are drawn ahead: the character, the place, and the gear it has on (a run draws you in it). */
  function warmKey(c, place) {
    const g = Items.gearLooks(save, c);
    return c.id + ' ' + place + ' ' + g.hand + '.' + g.body + '.' + g.head;
  }
  /** Gear changed in town or on the end page: the pictures drawn ahead show the old gear, so draw them again. True when they must. */
  function gearChanged() {
    const c = curChar();
    if (!c || !warmFor || warmFor === warmKey(c, warmPlace)) return false;
    warmFor = warmKey(c, warmPlace);
    warmed = warmedPics = false;
    return true;
  }
  /**
   * After 穿上 on the end page: you in the new gear, ms at a time (8 a frame while the page is open:
   * nothing moves on the world behind it), so 再出發 (straight into a run, no town) does not draw you
   * as it goes; 再出發 gives what is left 50 ms more. The place's beasts were drawn in the run just
   * played, so they cost nothing. The town draws everything again anyway (gearChanged).
   */
  function warmHero(ms) {
    const c = curChar();
    if (!World || !c || !state) { heroWarm = true; return; }
    heroWarm = World.warm(heroWarm ? null : [curJob()].concat(stageCodes(state.stage)), ms, { look: c.look, gear: Items.gearLooks(save, c) }) ? true : 'busy';
  }
  /** While you stand in the plaza, draw the next run's pictures ahead, a few ms a frame: the world's, then the page's. */
  function warmRun() {
    if (!World) return;
    if (warmed !== true) {
      World.setRes(dpr); // a run draws at the screen's own resolution
      const c = curChar();
      const codes = warmed ? null : [curJob()].concat(stageCodes(c ? warmPlace : null), ['light', 'crate']);
      warmed = World.warm(codes, 4, { look: c ? c.look : null, gear: c ? Items.gearLooks(save, c) : null }) ? true : 'busy'; // as the run will draw you
    } else if (warmedPics !== true) {
      warmedPics = World.warmIcons(warmedPics ? null : runPics(), 3) ? true : 'busy';
    }
  }
  /**
   * A place id from the save or a run if the game has that place, else Beckon Mountain. Only the
   * table's own ids: a save file anyone can write may name a run's place 'constructor', which every
   * object answers to (it would throw in placeMonsters every frame and leave the town blank).
   */
  function knownPlace(id) {
    return Object.hasOwn(Core.STAGES, id) ? id : 'beckon';
  }
  /**
   * The world pictures of a place's beasts (what they break into too; 白猿 up its tree as well): only the
   * place the map will pick (mapPick: a run most likely goes there) is drawn ahead, so the cache keeps
   * them. Another place's are painted as they appear, a few a frame.
   */
  function stageCodes(stage) {
    const codes = Core.placeMonsters(knownPlace(stage)).map((m) => m.type);
    if (codes.includes('gibbon')) codes.push('gibbonup');
    return codes;
  }
  /** Every place's boss (the pictures the end of a run may show). */
  const allBosses = () => Core.STAGE_IDS.filter((id) => Core.STAGES[id].ready).map((id) => Core.STAGES[id].boss);
  /** The page's small pictures a run can show, at their sizes on this screen. */
  function runPics() {
    const at = (codes, where) => codes.map((c) => [c, picPx(where)]);
    const attacks = Core.WEAPON_IDS.map(thingCode), items = attacks.concat(Core.PASSIVE_IDS), prizes = Fair.CHEST_TABLE.map((c) => c.id);
    return [].concat(at(items, 'slot'), at(items.concat(['heal30']), 'card'), at(attacks, 'line'),
      at(Object.keys(ART).filter((k) => k.startsWith('stat.')), 'line'), at(allBosses(), 'boss'),
      at(['light', 'crate'], 'title'), at(prizes, 'prize'), at(['page'], 'page'), at(['hud.heart'], 'bar'),
      at(['hud.paw'], 'kills'), at(['hud.pause'], 'hudBtn'), at(['hud.book'], 'book'), at(['hud.die', 'hud.nope', 'hud.pin'], 'tool'),
      at(['hud.sun', 'hud.paw'], 'endNum'), at(['hud.home'], 'line'),
      ODDS_ON ? at(items.concat(prizes), 'table') : [], at(allBosses(), 'why'),
      at(Book.BEASTS.map((b) => 'charm.' + b).concat(['frame.2', 'frame.3', 'frame.4', 'book.seal']), 'endCharm'),
      at(Book.BEASTS, 'endBeast'), at(Book.BEASTS, 'foeRow'))
      .filter((q) => PICS.has(q[0]) && !JOB_PICS.has(q[0])); // job-art.js draws its own when asked
  }

  // Top left in the town, you: your head, name and level with how far to the next one, and how
  // many skill points wait. It opens your skills.
  const meFigs = [{ cv: $('meFig'), kind: 'head', still: true, zoom: 1.5, drawn: '', src: () => curChar() || { job: lastJob, look: {} } }];
  let meSig = '';
  function renderMe() {
    const c = curChar();
    if (!c) return;
    const n = pointsWaiting();
    const sig = lang + '|' + c.id + '|' + charName(c) + '|' + c.exp + '|' + n;
    if (sig === meSig) return;
    meSig = sig;
    $('meName').textContent = charName(c);
    $('meLv').textContent = Skills.LEVELS ? t('char.lv', { lv: Save.level(c) }) : '';
    $('meXp').classList.toggle('hidden', !Skills.LEVELS);
    $('meXp').firstElementChild.style.width = (Skills.levelFrac(c.exp) * 100).toFixed(1) + '%';
    $('skillsBadge').textContent = n > 0 ? String(n) : '';
    $('skillsBadge').classList.toggle('hidden', n <= 0);
  }

  /** You in the plaza: running or standing, facing left or right (up and down keep the last one); the
   *  running frame from the distance run, as in a run (jobPose), so the feet do not slide. */
  function drawAvatar(a, tm) {
    if (a.moving && Math.abs(a.faceX) > 0.3) avatarFace = a.faceX > 0 ? 1 : -1;
    if (avatarRun.x != null) avatarRun.dist += Math.hypot(a.x - avatarRun.x, a.y - avatarRun.y);
    avatarRun.x = a.x; avatarRun.y = a.y;
    const c = curChar(), look = c ? c.look : null, stride = World && World.stride(a.heroId, personSize(a.heroId), look);
    const frame = a.moving && stride && !reduceMotion ? Math.floor(avatarRun.dist / stride) % 8 : undefined;
    drawArt(a.heroId, a.x, a.y, 44, false, { anim: a.moving ? 'walk' : 'idle', t: tm, frame: frame, facing: avatarFace, me: true, look: look, gear: c ? Items.gearLooks(save, c) : null, size: personSize(a.heroId) });
  }

  /** A rounded label in screen pixels, so it stays readable at any zoom. Returns its box. */
  function pill(text, x, y, o) {
    ctx.font = (o.bold ? '700 ' : '') + o.size + 'px ' + UI_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // a leading interface emoji is drawn as its picture, as on the page (art-bible 0.9)
    const m = World ? /^(\S+)\s+/.exec(text) : null, k = m && m[1].replace('\uFE0F', '');
    const hud = k && Object.hasOwn(HUD_PIC, k) && HUD_PIC[k]; // own keys only: a name starting "toString " is a name
    const ic = hud ? Math.round(o.size * 1.4) : 0, gap = hud ? o.size * 0.3 : 0;
    if (hud) text = text.slice(m[0].length);
    const w = Math.ceil(ctx.measureText(text).width + ic + gap) + 2 * o.padX, h = Math.max(o.size, ic) + 2 * o.padY;
    const x0 = x - w / 2, y0 = y - h / 2;
    roundRect(ctx, x0, y0, w, h, Math.min(h / 2, o.radius || h));
    ctx.fillStyle = o.fill;
    ctx.fill();
    ctx.lineWidth = o.lineWidth || 1.5;
    ctx.strokeStyle = o.stroke;
    if (o.dash) ctx.setLineDash(o.dash);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = o.color;
    if (hud) World.icon(ctx, 'hud.' + hud, x0 + o.padX + ic / 2, y, ic);
    ctx.fillText(text, x + (ic + gap) / 2, y + 1);
    return { x0: x0, y0: y0, x1: x0 + w, y1: y0 + h };
  }

  /** Remember a drawn label's box (screen pixels) for the test page's overlap check. */
  function note(box, id) {
    if (box) drawnBoxes.push({ id: id, x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1 });
    return box;
  }

  // The gate has no words over it (6a): it glows the way a place you can go to glows on the map
  // (stage-art.js map: glow, halo and beat), so whatever glows is a way to go. GATE_LIGHT, in world
  // units: the light's middle above the gate's foot (the arch's spring line) and its size (about
  // the arch's height). It breathes like a place on the map, held still with reduced motion, and
  // shines steadily while you stand near the gate or point at it, the way the picked place does.
  // Its key, like every key, is listed once in ⚙️ 快捷鍵 and nowhere on the plaza.
  const GATE_LIGHT = { y: -58, s: 124 };
  function gateLight(sp, nowSec, part) {
    if (!Stage || !Stage.map) return;
    const hot = hoverId === sp.id || (sp.r > 0 && nearMe(sp));
    Stage.map[part](ctx, sp.x, sp.y + GATE_LIGHT.y, GATE_LIGHT.s, hot ? 1 : 0.6 * (reduceMotion ? 0.5 : Stage.map.beat(nowSec)));
  }
  // The library glows the same way round its book (a thing that glows is a thing to go into):
  // LIB_LIGHT, world units, the light's middle above the house's front edge and its size.
  const LIB_LIGHT = { y: -58, s: 64 };
  function drawLibrary(sp, nowSec, tm) {
    drawArt('library', sp.x, sp.foot, 100, false, { t: tm });
    if (!Stage || !Stage.map) return;
    const hot = hoverId === sp.id || nearMe(sp);
    Stage.map.halo(ctx, sp.x, sp.foot + LIB_LIGHT.y, LIB_LIGHT.s, hot ? 1 : 0.6 * (reduceMotion ? 0.5 : Stage.map.beat(nowSec)));
  }
  /** The whole house, in screen pixels: a tap on it opens the book. */
  function libraryTapBox(v, sp) {
    const a = toScreen(v, sp.x - sp.solid.half - 14, sp.foot - 150), b = toScreen(v, sp.x + sp.solid.half + 14, sp.foot + 6);
    return { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  }
  /** The gate's arch and its light, in screen pixels: a tap anywhere on them counts, not only at its foot. */
  function gateTapBox(v, sp) {
    const c = toScreen(v, sp.x, sp.y + GATE_LIGHT.y), r = GATE_LIGHT.s * 0.6 * v.scale;
    return { x0: c.x - r, y0: c.y - r, x1: c.x + r, y1: c.y + r };
  }

  /**
   * Under my feet: my name, small, the way a name sits under a player in an online game (my level
   * is in the corner and on the desk; Shawn 12/6: under the figure, and smaller). Under the name, on
   * a touch screen until I first move: how to move.
   */
  function drawAvatarLabels(v, a, ui) {
    const c = curChar();
    const feet = toScreen(v, a.x, a.y + feetBelow(a.heroId));
    const y = Math.min(feet.y + 10 * ui, VH - 9 * ui); // stays on the screen when I stand at the bottom
    note(pill(c ? charName(c) : t('hero.' + a.heroId + '.name'), feet.x, y, {
      size: 11 * ui, bold: true, padX: 6 * ui, padY: 2 * ui, fill: 'rgba(10,12,28,0.5)', stroke: 'rgba(255,255,255,0.22)', lineWidth: 1, color: '#ffffff',
    }), 'me');
    if (hintOn && touchFirst) {
      note(pill(t('lobby.hintTouch'), feet.x, y + 24 * ui, {
        size: 13 * ui, bold: true, padX: 10 * ui, padY: 4 * ui, fill: 'rgba(251,246,234,0.9)', stroke: '#26283a', dash: [4, 3], color: '#26283a',
      }), 'me-hint');
    }
  }

  /** Where a figure's feet are below the point it stands on, at its size in the plaza (world units). */
  function feetBelow(code) {
    return World && World.SIZE[code] ? 0.45 * personSize(code) : 34;
  }
  /** A person's drawn size: a little smaller on a phone (art-bible: people × 0.85), so the crowd around them shows. */
  function personSize(code) {
    const s = World && World.SIZE[code];
    return s ? (NARROW.matches ? s * 0.85 : s) : undefined;
  }

  // ------------------------------------------------------------ the desk and the character maker

  // The desk: one map per character, showing how it looks (its job is what it holds), its name and
  // its level; the blank map makes a new one. A map's 🗑 deletes it on the second press within DEL_MS.
  const DEL_MS = 4000;
  const TILTS = [-1.6, 1.2, -0.7, 1.7, -1.2, 0.8, -1.9, 1.4]; // maps lie a little crooked on the desk
  const LOOK_ROWS = [['sex', 'makeSex'], ['face', 'makeFace'], ['hair', 'makeHair'], ['hairColor', 'makeHairColor'], ['skin', 'makeSkin']];
  let armed = null;         // { id, timer } while a 🗑 waits for its second press
  let figs = [];            // the character pictures on the open screen (see drawFigs)
  // the character maker: { job, look, touched (a look was picked by hand), named (the name was typed in),
  // guessed (the region this device's language and time zone point to), home (the region it starts in) }
  let make = null;

  function hideScreens() {
    ['deskOv', 'createOv'].forEach(hide);
    figs = [];
    make = null;
    disarm();
  }

  /** The desk; with no character yet, the character maker instead. */
  function showDesk() {
    loadSave();
    if (!Save.known(save).length && !saveLocked) {
      showCreate();
      return;
    }
    leaveWorld();
    hideScreens();
    menu = 'desk';
    renderDesk();
    show('deskOv');
    gearItems();
    checkAway();
    show('langBox');
    sfx('page');
  }

  function renderDesk() {
    const box = $('maps');
    box.textContent = '';
    disarm();
    figs = [];
    $('deskLocked').classList.toggle('hidden', !saveLocked);
    Save.known(save).forEach((c, i) => box.append(mapEl(c, i)));
    if (Save.canMake(save) && !saveLocked) {
      const b = el('button', 'map blank', '＋');
      b.type = 'button';
      b.setAttribute('aria-label', t('desk.new'));
      b.title = t('desk.new');
      b.addEventListener('click', showCreate);
      box.append(b);
    }
  }

  function mapEl(c, i) {
    const wrap = el('div', 'map');
    wrap.dataset.id = String(c.id);
    wrap.style.setProperty('--tilt', TILTS[i % TILTS.length] + 'deg');
    const open = el('button', 'map-open'), lv = Save.level(c), name = charName(c);
    open.type = 'button';
    open.setAttribute('aria-label', Skills.LEVELS ? name + ' ' + t('char.lv', { lv: lv }) : name);
    // the picture shows the job by what it holds; under it the name, the level and how far to the next
    const cv = el('canvas', 'map-fig');
    open.append(cv, el('span', 'map-name', name));
    if (Skills.LEVELS) {
      const row = el('span', 'map-row');
      row.append(el('span', 'map-lv', t('char.lv', { lv: lv })), barEl('map-xp', Skills.levelFrac(c.exp)));
      open.append(row);
    }
    open.addEventListener('click', () => enterChar(c.id));
    const del = el('button', 'map-del', '🗑');
    del.type = 'button';
    del.setAttribute('aria-label', t('desk.del'));
    del.title = t('desk.del');
    del.addEventListener('click', () => pressDelete(c.id, wrap, del));
    wrap.append(open, del);
    figs.push({ cv: cv, kind: 'body', phase: (i * 0.37) % 1, drawn: '', src: () => c });
    return wrap;
  }

  /** A bar filled as far as frac (0 to 1). */
  function barEl(cls, frac) {
    const bar = el('span', cls), fill = el('i');
    fill.style.width = (Math.max(0, Math.min(1, frac)) * 100).toFixed(1) + '%';
    bar.append(fill);
    return bar;
  }

  function pressDelete(id, wrap, del) {
    if (armed && armed.id === id) {
      disarm();
      changeSave((sv) => Save.deleteChar(sv, id));
      if (curId === id) curId = 0;
      showDesk();
      return;
    }
    disarm();
    armed = { id: id, timer: setTimeout(disarm, DEL_MS) };
    wrap.classList.add('arming');
    del.classList.add('armed');
    del.setAttribute('aria-label', t('desk.delSure'));
    del.title = t('desk.delSure');
  }

  function disarm() {
    if (!armed) return;
    clearTimeout(armed.timer);
    armed = null;
    document.querySelectorAll('.map.arming').forEach((n) => n.classList.remove('arming'));
    document.querySelectorAll('.map-del.armed').forEach((n) => {
      n.classList.remove('armed');
      n.setAttribute('aria-label', t('desk.del'));
      n.title = t('desk.del');
    });
  }

  /** Step into the town as this character. */
  function enterChar(id) {
    curId = id;
    storageSet(CHAR_KEY, String(id));
    showLobby();
    sfx('page');
  }

  /**
   * The character maker: a home, a job, a look and a name (filled in with a free one, ready to use).
   * It starts on a job you do not have yet, and on the home guessed for this device.
   */
  function showCreate() {
    loadSave();
    if (saveLocked || !Save.canMake(save)) return;
    leaveWorld();
    hideScreens();
    menu = 'create';
    const have = new Set(Save.known(save).map((c) => c.job));
    const next = MAKER_JOBS.find((id) => !have.has(id));
    const job = have.size && next ? next : lastJob;
    const guessed = Regions.guess(deviceHints());
    make = { job: job, look: jobLook(job), touched: false, named: false, guessed: guessed, home: Regions.start(guessed) };
    $('btnMakeBack').classList.toggle('hidden', !Save.known(save).length);
    renderCreate();
    show('createOv');
    gearItems();
    show('langBox');
    sfx('page');
  }

  /**
   * What the home guess reads on this device (regions.js guess, world-map.md 2.1): its languages and
   * its time zone, nothing else. Nothing is sent anywhere and nothing is kept: the save keeps only
   * the home the player picks.
   */
  function deviceHints() {
    let zone = '';
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* no time zone: the language alone */ }
    return { languages: Array.from(navigator.languages || []), language: navigator.language || '', timeZone: zone };
  }

  /** The name a new character gets unless another is typed: the first default name no character has yet. */
  function defaultName() {
    return Save.freeNames(save, namePool())[0] || t('hero.' + make.job + '.name');
  }

  /** While a name is typed: only Chinese, English letters, digits and spaces, at most Save.MAX_NAME. */
  function keepNameChars(input) {
    const kept = Array.from(input.value.normalize('NFKC')).filter((ch) => /[\p{Script=Han}A-Za-z0-9 ]/u.test(ch)).slice(0, Save.MAX_NAME).join('');
    if (kept !== input.value) input.value = kept;
  }

  function jobLook(job) {
    return World ? World.jobLook(job) : {};
  }

  /** Build the maker's choices: every job and every look, each drawn the way it would look on you; and the name. */
  function renderCreate() {
    if (!make) return;
    const nameIn = $('makeName'), def = defaultName();
    nameIn.placeholder = def; // emptied, it still shows the name it will get
    if (!make.named) nameIn.value = def; // in the language shown, until a name is typed
    figs = [{ cv: $('makeFig'), kind: 'stage', drawn: '', src: () => make }];
    // The row of homes: only the regions made, and only when there are two or more to pick from (world-map.md 2.3).
    const homes = $('makeHome'), can = Regions.ready();
    homes.textContent = '';
    homes.classList.toggle('hidden', can.length < 2);
    if (can.length > 1) for (const id of can) homes.append(homeEl(id));
    const jobs = $('makeJobs');
    jobs.textContent = '';
    for (const id of MAKER_JOBS) {
      const b = pickEl(t('hero.' + id + '.name'), () => pickJob(id));
      b.classList.add('job');
      b.dataset.job = id;
      figs.push({ cv: b.firstChild, kind: 'body', still: true, drawn: '', src: () => ({ job: id, look: make.look }) });
      jobs.append(b);
    }
    for (const [part, rowId] of LOOK_ROWS) {
      const row = $(rowId);
      row.textContent = '';
      row.setAttribute('aria-label', t('look.' + part));
      Save.LOOKS[part].forEach((v, i) => {
        // a man or a woman (Shawn 12/6) is a head too, the same look on each; read aloud as 男 or 女
        const b = pickEl(part === 'sex' ? t('look.sex.' + v) : t('look.' + part) + ' ' + (i + 1), () => pickLook(part, v));
        b.dataset.part = part;
        b.dataset.v = v;
        // the head alone and bare, the picked job's (the Swordsman's headband, the Archer's feather): one body,
        // so the choices stay put when the job changes
        figs.push({ cv: b.firstChild, kind: 'head', still: true, drawn: '', src: () => ({ job: make.job, look: Object.assign({}, make.look, { [part]: v }) }) });
        row.append(b);
      });
    }
    updateCreate();
  }

  /**
   * A region's card in the maker's row of homes: the boss of its first mountain as a shadow, the
   * region's name under it, and 📍 by the one guessed for this device (read aloud as guessed).
   */
  function homeEl(id) {
    const name = t('region.' + id), first = Core.regionPlaces(id)[0], guessed = id === make.guessed;
    const label = guessed ? t('look.guess', { name: name }) : name;
    const b = el('button', 'pick home');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', label);
    b.title = label;
    b.dataset.home = id;
    if (first) {
      const img = pic(Core.STAGES[knownPlace(first)].boss, 'chief', '');
      if (img.classList) img.classList.add('unmet');
      b.append(img);
    }
    b.append(el('span', 'home-name', name));
    if (guessed) {
      const pin = el('span', 'home-pin', '📍');
      pin.setAttribute('aria-hidden', 'true');
      b.append(pin);
    }
    b.addEventListener('click', () => pickHome(id));
    return b;
  }

  function pickEl(label, fn) {
    const b = el('button', 'pick');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', label);
    b.title = label;
    b.append(el('canvas'));
    b.addEventListener('click', fn);
    return b;
  }

  /** Mark what is chosen; the pictures follow by themselves (drawFigs). */
  function updateCreate() {
    $('makeJobName').textContent = t('hero.' + make.job + '.name');
    document.querySelectorAll('#createOv .pick').forEach((b) => {
      const on = b.dataset.job ? b.dataset.job === make.job : b.dataset.home ? b.dataset.home === make.home : make.look[b.dataset.part] === b.dataset.v;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  function pickJob(job) {
    if (!make || make.job === job) return;
    make.job = job;
    if (!make.touched) make.look = jobLook(job); // each job comes in its own look until you pick one
    updateCreate();
  }

  function pickHome(id) {
    if (!make || make.home === id || !Regions.ready().includes(id)) return;
    make.home = id;
    updateCreate();
  }

  function pickLook(part, v) {
    if (!make) return;
    make.look = Object.assign({}, make.look, { [part]: v });
    make.touched = true;
    updateCreate();
  }

  function makeNow() {
    if (!make) return;
    const job = make.job, look = make.look, home = Regions.ready().includes(make.home) ? make.home : Regions.ready()[0];
    const name = Save.cleanName($('makeName').value) || defaultName(); // nothing left of it: the default
    let id = 0;
    changeSave((sv) => {
      const c = Save.makeChar(sv, job, look, name, home);
      if (c) id = c.id;
      return !!c;
    });
    if (!id) return;
    lastJob = job;
    storageSet(HERO_KEY, job);
    enterChar(id); // the opening comes back in its own block (plan.md block 12)
  }

  /**
   * The character pictures on the desk and in the maker (figs), each on its own small canvas: a
   * map's whole figure, the maker's stage (it stands, and every few seconds shows its attack), and
   * the heads that show each look; in the town, your head in the corner (meFigs). A canvas is
   * drawn again only when what it shows changes.
   */
  function drawFigs(nowSec, list) {
    if (!World) return;
    for (const f of list || figs) {
      const cv = f.cv, w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) continue;
      const src = f.src(), look = src.look || {};
      // a whole figure wears its gear: a saved character's own (its gear holds the pieces' ids)
      const gear = f.kind === 'head' || src.id == null || !save ? null : Items.gearLooks(save, src);
      let anim = 'idle', frame = 0;
      if (!reduceMotion && !f.still) {
        const A = World.frames(src.job, 'attack'), k = nowSec % 3.2;
        if (f.kind === 'stage' && k < A.frames / A.fps) {
          anim = 'attack';
          frame = Math.floor(k * A.fps);
        } else {
          frame = Math.floor(nowSec * 5 + (f.phase || 0) * 8) % 8;
        }
      }
      const sig = w + 'x' + h + '@' + dpr + src.job + lookKeyOf(look) + (gear ? '|' + gear.hand + '|' + gear.body + '|' + gear.head : '') + anim + frame;
      if (sig === f.drawn) continue;
      f.drawn = sig;
      const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (cv.width !== pw || cv.height !== ph) {
        cv.width = pw;
        cv.height = ph;
      }
      const g = cv.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, pw, ph);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Figures are 100 units tall at size 100: the hair's top near -51 from the standing point,
      // the feet near +34. The bare head of every look fits x -27..25, y -51..0 (measured), so
      // each choice puts that box in the middle and the face stays in the same place.
      const o = { look: look, anim: anim, frame: frame, res: dpr, gear: gear };
      if (f.kind === 'head') {
        o.head = true;
        o.size = Math.min(w, h) * (f.zoom || 1.75);
        const u = o.size / 100;
        World.draw(g, src.job, w / 2 + 1 * u, h / 2 + 25.5 * u, o);
      } else {
        o.size = Math.min(h * 1.07, w * 1.3);
        const u = o.size / 100;
        World.draw(g, src.job, w / 2 - 2 * u, h * 0.07 + 49 * u, o);
      }
    }
  }
  function lookKeyOf(look) {
    return '|' + look.sex + '|' + look.face + '|' + look.hair + '|' + look.hairColor + '|' + look.skin;
  }

  // ------------------------------------------------------------ run lifecycle

  /** A run on a mountain (a stage id; none or unknown: the first one). */
  function startRun(stage) {
    loadSave();
    const c = curChar();
    if (!c) {
      showDesk();
      return;
    }
    if (PlaceMap) PlaceMap.close();
    runChar = { id: c.id, look: Object.assign({}, c.look), gear: Items.gearLooks(save, c) };
    storageSet(CHAR_KEY, String(c.id));
    // Every draw of the run is sealed before it starts: the seal of a fresh secret code is fixed
    // here and kept with the run; the end screen opens it behind ⓘ.
    const S = Fair.newServerSeed();
    const opts = {
      heroId: c.job, serverSeed: S, playerSeed: randomSeedWord(), commitment: Fair.commit(S),
      gameplaySeed: Fair.randomUint32(), viewW: VW, viewH: VH, stage: knownPlace(stage),
    };
    // its skills and stats (fixed for the whole run, and written into its record), and what it has on
    // added to the same sums with the book's bonus (a full page): what 練功's runs bring too (auto.js)
    Object.assign(opts, Auto.charOpts(save, c));
    // the charm each beast of the place leaves: drawn once per kind defeated, from the book's public
    // tables (its sure one after enough misses); not while this tab cannot write the save
    if (!saveLocked) opts.charms = Book.charmRules(save, opts.stage);
    if (GEAR_ON) opts.loot = Items.lootRules(opts.stage, c.pity); // the place's sack tables and this character's empty-sack count; without it nothing drops
    state = Core.createGame(opts);
    markSeen();
    paused = false;
    acc = 0;
    shownSeq = -1;
    toolArmed = null;
    endShown = false;
    dmgNums = []; booms = []; slashes = []; trails = []; heals = []; puffs = []; frosts = []; pillars = []; rayFlashes = [];
    cracks = []; calls = []; sparks = []; whirls = []; gales = []; drumBeat = -9;
    gemsBefore = 0; arrowWait = waveWait = Infinity; // the counted moments start over (countMoments)
    inkFly = []; bookAt = null;
    pose = newPose();
    shakeT = hurtT = bombT = healT = blockT = shieldT = 0;
    slotSig = '';
    hudCache = {};
    keys.clear();
    stick = null;
    hoverId = null;
    canvas.style.cursor = '';
    clearTimeout(chestTimer);
    stopFly();
    growSeq++;
    hushLoot();
    clearSacks(true);
    ['lobbyUi', 'langBox', 'endOv', 'levelOv', 'chestOv', 'pauseOv', 'bossBar'].forEach(hide);
    closeGear();
    hideScreens();
    menu = null;
    closePanels();
    const bar = $('bossBar'); // its picture shows the place's boss; its name is read aloud
    bar.dataset.i18nLabel = 'enemy.' + state.stageDef.boss;
    bar.setAttribute('aria-label', t(bar.dataset.i18nLabel));
    bar.title = t(bar.dataset.i18nLabel);
    show('hud');
    sfx('start');
  }

  function setPaused(on) {
    if (!state || state.phase !== 'play') return;
    paused = on;
    stick = null;
    if (on) showPause();
    else {
      hide('sheetOv');
      hide('pauseOv');
    }
  }

  // ------------------------------------------------------------ sound

  // Browsers keep a page silent until the first tap or key: that wakes the audio and loads every
  // sound once; a later one wakes it again if the browser put it to sleep.
  let heard = false;
  let plays = 0; // sounds asked for so far, so a click can tell whether its button sounded already

  /** One sound now (an id in sound/sounds.js); nothing before the first tap or key. */
  function sfx(id, opts) {
    if (!sound || !heard || QUIET.has(id)) return;
    plays++;
    sound.play(id, opts);
  }

  /** The sound of a moment the rules report (game-core.js pushEvent); frequent ones play once a frame. */
  function hear(e) {
    switch (e.t) {
      case 'dmg':
      case 'slash':
      case 'boom':
        sound.event(e.t);
        break;
      case 'kill':
        if ((Core.ENEMY_TYPES[e.type] || {}).elite) sfx('killBig');
        else if (!(Core.ENEMY_TYPES[e.type] || {}).boss) { // the boss: the win says it
          const shell = e.type === 'woodsplit' || e.type === 'sidestep'; // a Woodsplit Turtle's shell knocks, and a Slantcrab's
          sound.event(shell ? 'shell' : 'kill');
        }
        break;
      case 'hurt':
      case 'pulse':
      case 'bossShot':
      case 'ring':
      case 'elite':
      case 'boss':
      case 'chestDrop':
      case 'vacuum':
      case 'bomb':
      case 'whirl': // Whirlwind's own: swishes going round, not a cut's one
        sfx(e.t);
        break;
      case 'drum': // the War Drum's beat
        sfx('drum', { variant: 1 });
        break;
      default:
        // trail and heal: the arrows and the lamp's pulse already sound. The Swordsman's own borrow
        // the sounds of the ways they took over from (第 15 塊): a crack the stars' burst, a cut seed
        // a hit (his crescents: countMoments); the War Drum has its own. A charm's small shield taking
        // a hit borrows a Woodsplit Turtle's shell: a knock (12/12, plan.md 2.9)
        if (e.t === 'block') sound.event('shell');
        else if (e.t === 'crack') sound.event('boom');
        else if (e.t === 'cut') sound.event('dmg');
        else if (e.t === 'cry') sfx('drum'); // the War Drum going in (its beats: 'drum')
        // the Archer's own borrow too: Arrow Rain a volley of arrows, caltrops strewn a knock, Gale Whirlwind's swish
        else if (e.t === 'rain') sound.event('arrow');
        else if (e.t === 'caltrop') sound.event('shell');
        else if (e.t === 'gale') sfx('whirl');
        break;
    }
  }

  // Moments the rules keep no event for (game-core.js is left as it is): a volley of arrows or of
  // the Swordsman's crescents (their wait starts over; with nothing in range it only waits 0.1 s)
  // and XP picked up (gone from the sand; one merged into another stays). Called after every step
  // of the rules.
  const gemSeen = new WeakSet();
  let gemsBefore = 0, arrowWait = Infinity, waveWait = Infinity; // set again when a run starts
  function countMoments(st) {
    let kept = 0;
    for (const g of st.gems) {
      if (gemSeen.has(g)) kept++;
      else gemSeen.add(g);
    }
    if (gemsBefore > kept) sound.event('gem', gemsBefore - kept);
    gemsBefore = st.gems.length;
    if (st.ws.arrowCd > arrowWait && st.ws.arrowCd > 0.15) sound.event('arrow');
    arrowWait = st.ws.arrowCd;
    if (st.ws.waveCd > waveWait && st.ws.waveCd > 0.15) sound.event('slash'); // the sword's swing sends them
    waveWait = st.ws.waveCd;
  }

  /** ⚙️'s switch or M: sound off, or on again with a click to say so; kept for next time. */
  function toggleMute() {
    const on = !sound.settings().on;
    sound.set({ on: on });
    plays++; // this press says it by itself: no button click on top
    if (on) setTimeout(() => sfx('button'), 120); // once the audio is awake again
    showSoundSwitch();
  }

  /** ⚙️'s switch shows the setting by the speaker and the knob, no words (its name is read aloud). */
  function showSoundSwitch() {
    const b = $('btnSound'), on = sound.settings().on;
    setLine(b.firstElementChild, t(on ? 'sound.on' : 'sound.off'), 'gearBtn');
    b.setAttribute('aria-checked', on ? 'true' : 'false');
  }

  if (sound) {
    const wake = () => {
      heard = true;
      sound.unlock();
    };
    ['pointerdown', 'pointerup', 'touchend', 'keydown'].forEach((type) => window.addEventListener(type, wake, true));
    // A button that played nothing of its own clicks.
    let playsAtPress = 0;
    document.addEventListener('click', () => { playsAtPress = plays; }, true);
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest && e.target.closest('button, summary');
      if (b && plays === playsAtPress) sfx('button');
    });
    // ⚙️ stays open, so the switch shows it changed
    $('btnSound').classList.remove('hidden');
    $('btnSound').addEventListener('click', toggleMute);
    showSoundSwitch();
  }

  // ------------------------------------------------------------ main loop

  function frame(now) {
    const realDt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    let simDt = 0;
    try {
      if (state && state.phase === 'play' && !paused) {
        acc += realDt;
        let steps = 0;
        while (acc >= DT && steps < 5) {
          Core.update(state, readInput());
          if (sound) countMoments(state);
          acc -= DT;
          steps++;
          if (state.phase !== 'play') { acc = 0; break; }
        }
        if (steps >= 5) acc = 0; // drop the backlog instead of spiralling
        simDt = steps * DT;
      } else {
        acc = 0;
      }
      if (!state && lobby && !panelOpen() && !curChar()) showDesk(); // deleted in another tab, or a restore
      if (!state && lobby) lobbyStep(realDt);
      if (state) drainEvents();
      if (state && endShown && heroWarm !== true) warmHero(8);
      stepSacks(realDt);
      if (sound) sound.frame();
      stepEffects(simDt);
      render(now / 1000);
      if (state) {
        updateHud();
        syncPhase();
      }
    } catch (err) {
      console.error(err);
    }
    requestAnimationFrame(frame);
  }

  function readInput() {
    if (stick) {
      const dx = stick.x - stick.x0, dy = stick.y - stick.y0;
      return dx * dx + dy * dy > 64 ? { x: dx, y: dy } : { x: 0, y: 0 };
    }
    let x = 0, y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    return { x: x, y: y };
  }

  function syncPhase() {
    const st = state;
    if (st.phase === 'levelup' && st.offer && st.offer.seq !== shownSeq) {
      shownSeq = st.offer.seq;
      showLevelUp(st.offer);
    } else if (st.phase === 'chest' && st.chestOffer && st.chestOffer.seq !== shownSeq) {
      shownSeq = st.chestOffer.seq;
      showChest(st.chestOffer);
    } else if ((st.phase === 'won' || st.phase === 'lost') && !endShown) {
      endShown = true;
      showEnd();
    }
  }

  // ------------------------------------------------------------ effects

  // A run shows no banners: the backeye is told by how it looks (bigger, its ring and its health
  // over it), the boss by its bar at the top, a ring of monsters by closing in.
  function drainEvents() {
    const ev = state.events;
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i];
      if (sound) hear(e);
      switch (e.t) {
        case 'dmg':
          if (dmgNums.length < 140) dmgNums.push({ x: e.x + (Math.random() - 0.5) * 12, y: e.y, v: e.v, age: 0 });
          break;
        case 'hurt':
          shakeT = 0.28;
          hurtT = 0.3;
          if (pose) pose.hurtAt = state.time;
          break;
        case 'kill':
          if (puffs.length < 60) puffs.push({ x: e.x, y: e.y, r: (Core.ENEMY_TYPES[e.type] || { r: 14 }).r * 1.7, age: 0 });
          break;
        case 'boom': booms.push({ x: e.x, y: e.y, r: e.r, age: 0 }); break;
        case 'slash': slashes.push({ a: e.a, arc: e.arc, r: e.r, age: 0, dir: cutStroke(e.a) }); break;
        case 'whirl': whirls.push({ r: e.r, age: 0, dir: whirlStart() }); break;
        case 'frost': frosts.push({ x: e.x, y: e.y, r: e.r, age: 0 }); break;
        case 'pillar': pillars.push({ x: e.x, y: e.y, r: e.r, age: 0 }); break;
        case 'trail': if (trails.length < 80) trails.push({ x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, age: 0 }); break;
        case 'crack': if (cracks.length < 12) cracks.push({ x: e.x, y: e.y, a: e.a, len: e.len, w: e.w, seed: Math.random() * 1000, age: 0 }); break;
        case 'cry': calls.push({ x: e.x, y: e.y, r: e.r, age: 0 }); drumBeat = state.time; break;
        case 'drum': drumBeat = state.time; break;
        case 'cut': if (sparks.length < 40) sparks.push({ x: e.x, y: e.y, age: 0 }); break;
        case 'gale': if (gales.length < 6) gales.push({ x: e.x, y: e.y, r: e.r, age: 0 }); break;
        case 'block': blockT = 0.3; break;
        case 'shield': shieldT = 0.3; break;
        case 'heal':
          healT = 0.5;
          if (heals.length < 12) heals.push({ dx: (Math.random() - 0.5) * 34, age: 0 });
          break;
        case 'bomb': bombT = 0.45; shakeT = 0.35; break;
        case 'burst': // a boss coming up, or a flower of 迷穀老樹 shining along its cross
          if (e.kind === 'ray') { if (rayFlashes.length < 12) rayFlashes.push({ x: e.x, y: e.y, a: e.a, len: e.len, w: e.r * 2, age: 0 }); }
          else booms.push({ x: e.x, y: e.y, r: e.r, age: 0 });
          break;
        case 'dive':
        case 'surface': if (puffs.length < 60) puffs.push({ x: e.x, y: e.y, r: 90, age: 0 }); break;
        case 'sack': sackFell(e); break;
        default: break;
      }
    }
    ev.length = 0;
  }

  // ------------------------------------------------------------ the sacks in a run (items.md 4b)

  // A sack shows its rarity as it falls (what it holds is turned over at the end): it lights up where
  // the monster fell, then flies into the row under ⏸. The bag's stars and frames (★ 普通 to ★★★★
  // 傳說, never colour alone), its glow a step stronger with each rarity; a run shows no words, so its
  // word is read aloud only. With reduced motion it is in the row at once.
  //
  // It plays while the run goes on: a window that holds the run before the sack flies (the chest the
  // elite drops often opens as it falls, a level-up, ⏸) puts its light out, and it lights up
  // again once the run goes on, so nothing hides it. When the run is over they are all in the row.
  // Six coins flip over it as it lights up (plan.md 2.8): how many land face up is its stars (items.js
  // coins), then it flies. A coin face up is solid with its square hole; face down only a dashed ring.
  const SACK_LIGHT = 1.4, SACK_LAND = 1.95; // seconds: the light and the coins, then the flight to its place

  /** Six coins in a row: bit i of mask set = coin i face up. flip: they spin as they land. */
  function coinRow(mask, flip) {
    const row = el('span', 'sack-coins' + (flip ? ' flip' : ''));
    row.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 6; i++) {
      const coin = el('span', 'coin ' + ((mask >> i) & 1 ? 'up' : 'down'));
      coin.style.setProperty('--i', String(i));
      row.append(coin);
    }
    return row;
  }

  /** A sack: its picture and its stars in its rarity's frame. cls: 'hud-sack' in the row, 'sack-fly' as it falls (coins: the six over it). */
  function sackTile(rare, cls, coins) {
    const box = el('span', cls + ' r' + rare), frame = el('span', 'sack-frame'), stars = el('span', 'sack-stars', RARE_MARK[rare]);
    stars.setAttribute('aria-hidden', 'true');
    const inRow = cls === 'hud-sack';
    frame.append(stars, pic('sack', inRow ? 'sack' : 'sackFly', '')); // the stars on top, as in the bag
    if (inRow) box.append(frame);
    else { const pop = el('span', 'sack-pop'); pop.append(coinRow(coins, true), frame); box.append(pop); } // it pops up under its coins, then the whole of it flies
    return box;
  }

  /** The 'sack' event (game-core.js dropSack): { kind, rare, x, y }, where the monster fell. */
  function sackFell(e) {
    const tile = sackTile(e.rare, 'hud-sack');
    tile.setAttribute('role', 'img');
    tile.setAttribute('aria-label', t('rare.' + e.rare));
    $('sackRow').append(tile);
    if (reduceMotion) return;
    tile.classList.add('coming'); // its place in the row waits for it
    sackFlies.push({ e: e, tile: tile, el: null, age: 0, go: false });
  }

  /** Every frame: the sacks on their way, in real time while the run goes on (dt: seconds). */
  function stepSacks(dt) {
    if (!sackFlies.length) return;
    const st = state;
    if (!st || st.phase === 'won' || st.phase === 'lost') { sackFlies.slice().forEach(landSack); return; }
    const on = st.phase === 'play' && !paused;
    for (const f of sackFlies.slice()) {
      if (!on && !f.go) { // held before it flies: its light goes out, to light up again after
        if (f.el) { f.el.remove(); f.el = null; f.age = 0; }
        continue;
      }
      if (!f.el) sackLight(f);
      f.age += dt;
      if (!f.go && f.age >= SACK_LIGHT) sackGo(f);
      if (f.age >= SACK_LAND) landSack(f);
    }
  }
  /**
   * It pops up in its light where its monster fell (inside the screen), never over you: a monster
   * beaten up close (a sword's reach) leaves it a step further out, the way it fell from you.
   */
  function sackLight(f) {
    const p = state.player, CLEAR = 90; // from you (the middle of the screen) to the sack's middle
    let dx = f.e.x - p.x, dy = f.e.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < CLEAR) {
      if (d < 1) { dx = 0; dy = -CLEAR; } // right on you: above
      else { dx *= CLEAR / d; dy *= CLEAR / d; }
    }
    f.x = Math.max(30, Math.min(VW - 30, dx + VW / 2));
    f.y = Math.max(30, Math.min(VH - 30, dy + VH / 2));
    f.el = sackTile(f.e.rare, 'sack-fly', Items.coins(state.fair.commitment, f.e.k, f.e.rare));
    f.el.style.left = f.x + 'px';
    f.el.style.top = f.y + 'px';
    $('hud').append(f.el);
  }
  /** It lit up: now the whole of it flies to its place in the row, shrinking to the row's size. */
  function sackGo(f) {
    const r = f.tile.getBoundingClientRect();
    f.el.style.setProperty('--dx', (r.left + r.width / 2 - f.x).toFixed(1) + 'px');
    f.el.style.setProperty('--dy', (r.top + r.height / 2 - f.y).toFixed(1) + 'px');
    f.el.style.setProperty('--k', (picPx('sack') / picPx('sackFly')).toFixed(3));
    f.el.classList.add('go');
    f.go = true;
  }
  function landSack(f) {
    if (f.el) f.el.remove();
    f.tile.classList.remove('coming');
    f.tile.classList.add('landed');
    sackFlies = sackFlies.filter((x) => x !== f);
  }
  /** Nothing left on its way; empty: the row starts empty too (a new run, or the run is left). */
  function clearSacks(empty) {
    for (const f of sackFlies) if (f.el) f.el.remove();
    sackFlies = [];
    if (empty) $('sackRow').textContent = '';
  }

  function stepEffects(dt) {
    if (dt <= 0) return;
    const age = (list, life) => {
      let w = 0;
      for (let i = 0; i < list.length; i++) {
        list[i].age += dt;
        if (list[i].age < life) list[w++] = list[i];
      }
      list.length = w;
    };
    age(dmgNums, 0.6);
    age(booms, 0.35);
    age(rayFlashes, RAY_FLASH);
    age(slashes, LIFE.slash);
    age(puffs, LIFE.puff);
    age(frosts, LIFE.frost);
    age(pillars, LIFE.pillar);
    age(cracks, LIFE.crack);
    age(calls, LIFE.call);
    age(sparks, LIFE.spark);
    age(whirls, LIFE.whirl);
    age(gales, LIFE.gale);
    age(trails, 0.25);
    age(heals, 0.7);
    healT = Math.max(0, healT - dt);
    blockT = Math.max(0, blockT - dt);
    shieldT = Math.max(0, shieldT - dt);
    shakeT = Math.max(0, shakeT - dt);
    hurtT = Math.max(0, hurtT - dt);
    bombT = Math.max(0, bombT - dt);
  }

  // ------------------------------------------------------------ rendering

  function render(nowSec) {
    if (World) World.tick(6); // at most 6 ms a frame on pictures not drawn yet
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!state || !World) { // a run's ground covers the whole screen by itself
      ctx.fillStyle = '#0c0f1d';
      ctx.fillRect(0, 0, VW, VH);
    }
    if (!state) {
      if (lobby) renderLobby(nowSec);
      else if (menu) drawFigs(nowSec);
      return;
    }
    const p = state.player, tm = state.time; // the world moves with the run and stops when it stops
    let sx = 0, sy = 0;
    if (shakeT > 0) {
      const a = 7 * (shakeT / 0.28);
      sx = (Math.random() * 2 - 1) * a;
      sy = (Math.random() * 2 - 1) * a;
    }
    const camX = p.x - VW / 2 + sx, camY = p.y - VH / 2 + sy;
    // whole device pixels, so the sand stays sharp while you walk
    ctx.setTransform(dpr, 0, 0, dpr, Math.round(-camX * dpr), Math.round(-camY * dpr));
    drawGround(camX, camY, VW, VH, tm);
    const v = { x0: camX - 140, y0: camY - 140, x1: camX + VW + 140, y1: camY + VH + 140 };
    drawStarMarks();
    drawPulses();
    drawCracks(); // on the ground, under the monsters it stopped
    drawCaltrops(tm); // on the ground too, under the ones they tripped
    drawRainGround(tm); // where the arrows come down, under the monsters they hit
    drawDrum(tm); // the monsters it calls stand round it
    drawFrosts();
    drawDangerMarks(v, tm);
    drawGems(v, tm);
    drawChests(nowSec, tm);
    drawEnemies(v, tm);
    drawPuffs();
    drawShots(v);
    drawTrails();
    drawArrows();
    drawWaves();
    drawWhirls(); // under him: he spins on top of it
    drawPlayer(nowSec, tm); // after the monsters, so you are never lost under them
    drawGales();
    drawCalls();
    drawSlashes();
    drawSparks();
    drawFallingStars();
    drawRain(tm);
    drawPillars(camY);
    drawBooms();
    drawHeals();
    drawDamageNumbers();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawInk(tm);
    drawPointers(camX, camY, nowSec);
    if (bombT > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + ((bombT / 0.45) * 0.55).toFixed(3) + ')';
      ctx.fillRect(0, 0, VW, VH);
    }
    if (hurtT > 0) {
      ctx.strokeStyle = 'rgba(255,170,60,' + ((hurtT / 0.3) * 0.7).toFixed(3) + ')';
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, VW - 14, VH - 14);
    }
    if (stick) drawStick();
  }

  // ------------------------------------------------------------ pointers at the screen's edge
  // The boss and the chests, when they are off the screen (or under the bars and the row of sacks at
  // its top, or the boss's bar at its bottom on a phone): a round badge with its picture at the edge,
  // on the line from you to it, with a point toward it (orange for the boss, gold for a chest). No
  // words, nothing moves, and it goes once the thing shows.
  const POINT = { r: 22, tip: 12, edge: 10 };
  const pointed = [];
  let hudTop = 0, hudBottom = Infinity, hudAt = -1, hudBar = false;
  /** Where the bars and the row of sacks at the top end and where a bar at the bottom starts (CSS
   *  pixels): read twice a second, and at once when the boss's bar comes or goes. */
  function hudEdges(nowSec) {
    const bar = visible('bossBar');
    if (hudAt < 0 || nowSec - hudAt > 0.5 || nowSec < hudAt || bar !== hudBar) {
      hudAt = nowSec;
      hudBar = bar;
      hudTop = 0;
      hudBottom = Infinity;
      for (const id of ['hpBar', 'slots', 'timer', 'kills', 'btnPause', 'sackRow', 'bossBar']) {
        const n = $(id);
        if (!n || !n.getClientRects().length) continue;
        const r = n.getBoundingClientRect();
        if (r.top + r.bottom < VH) hudTop = Math.max(hudTop, r.bottom);
        else hudBottom = Math.min(hudBottom, r.top);
      }
    }
  }
  function drawPointers(camX, camY, nowSec) {
    const b = state.boss;
    for (const c of state.chests) pointed.push(c);
    if (b && !b.dead && !b.under) pointed.push(b); // last, so the boss's badge is on top
    if (!pointed.length) return;
    hudEdges(nowSec);
    const top = hudTop, bot = Math.min(VH, hudBottom), m = POINT.r + POINT.tip + POINT.edge, cx = VW / 2, cy = VH / 2;
    const L = m, R = VW - m, T = Math.min(cy, Math.max(m, top + m)), B = Math.max(cy, Math.min(VH - m, bot - m));
    for (const it of pointed) {
      const sx = it.x - camX, sy = it.y - camY, pad = it === b ? b.r * 0.5 : 0; // half a boss showing is enough
      if (sx >= -pad && sx <= VW + pad && sy >= top - pad && sy <= bot + pad) continue;
      const dx = sx - cx, dy = sy - cy;
      const k = Math.min(dx > 0 ? (R - cx) / dx : dx < 0 ? (L - cx) / dx : Infinity, dy > 0 ? (B - cy) / dy : dy < 0 ? (T - cy) / dy : Infinity);
      drawPointer(cx + dx * k, cy + dy * k, Math.atan2(dy, dx), it === b ? b.type : 'crate', it === b);
    }
    pointed.length = 0;
  }
  function drawPointer(x, y, a, code, boss) {
    const r = POINT.r, c = Math.cos(a), s = Math.sin(a), w = r * 0.62;
    if (Pix) { Pix.pointer(ctx, x, y, a, r, POINT.tip, boss); drawIcon(code, x, y, r * 1.5); return; }
    ctx.beginPath();
    ctx.moveTo(x + c * (r + POINT.tip), y + s * (r + POINT.tip));
    ctx.lineTo(x + c * r * 0.5 - s * w, y + s * r * 0.5 + c * w);
    ctx.lineTo(x + c * r * 0.5 + s * w, y + s * r * 0.5 - c * w);
    ctx.closePath();
    ctx.fillStyle = boss ? '#ea8a58' : '#e2b45e';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(38,40,58,0.85)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(251,246,234,0.94)';
    ctx.fill();
    ctx.lineWidth = boss ? 3 : 2;
    ctx.strokeStyle = boss ? '#ea8a58' : 'rgba(38,40,58,0.85)';
    ctx.stroke();
    drawIcon(code, x, y, r * 1.5);
  }
  /** A thing's picture fitted into a px square round (x, y), for the pointers' badges. */
  function drawIcon(code, x, y, px) {
    const a = ART[code], art = a && a.stage && Stage ? Stage : a && a.world && World ? World : null;
    const bx = art && art.box(code, 100);
    if (!bx) { drawArt(code, x, y, px, false); return; }
    const size = (px * 100) / Math.max(bx.x1 - bx.x0, bx.y1 - bx.y0), u = size / 100;
    drawArt(code, x - ((bx.x0 + bx.x1) / 2) * u, y - ((bx.y0 + bx.y1) / 2) * u, px, false, { size: size, still: true });
  }

  function drawStick() {
    let dx = stick.x - stick.x0, dy = stick.y - stick.y0;
    const d = Math.hypot(dx, dy);
    if (d > STICK_R) { dx = (dx / d) * STICK_R; dy = (dy / d) * STICK_R; }
    if (Pix) { Pix.stick(ctx, stick.x0, stick.y0, STICK_R, stick.x0 + dx, stick.y0 + dy, 22); return; }
    ctx.beginPath();
    ctx.arc(stick.x0, stick.y0, STICK_R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(stick.x0 + dx, stick.y0 + dy, 22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(143,179,255,0.5)';
    ctx.fill();
  }

  // Ink drops into the book (plan.md 2.1): a drop you walk near leaves the ground and flies up into
  // the small book at the top edge, where the experience bar starts. The rules count it as before,
  // when it reaches you (game-core.js pickupsStep), so the bar fills as it lands. At most INK_MAX fly
  // at once (a chest that pulls every drop in); the rest land unseen.
  const INK_MAX = 40, INK_S = 0.42;
  const inked = new WeakSet();
  let inkFly = [];    // { x, y, t0, tier, ph }: where it left the ground, on the screen
  let bookAt = null;  // the book's middle on the screen, measured once a run (and after a resize)
  let bookBob = -1;   // when the book last bobbed, so a stream of drops bobs it now and then
  function bookSpot() {
    if (!bookAt) {
      const r = $('xpBook').getBoundingClientRect();
      bookAt = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return bookAt;
  }
  /** The flying drops, on the screen above the world; each one that lands bobs the book. */
  function drawInk(tm) {
    if (!inkFly.length) return;
    const to = bookSpot();
    let landed = false;
    inkFly = inkFly.filter((f) => {
      const k = reduceMotion ? 1 : Math.max(0, (tm - f.t0) / INK_S);
      if (k >= 1) {
        landed = true;
        return false;
      }
      const e = k * k * (3 - 2 * k);
      const x = f.x + (to.x - f.x) * e, y = f.y + (to.y - f.y) * e - Math.sin(k * Math.PI) * 36; // up first, then in
      drawArt('light', x, y, 16 - 7 * k, false, { tier: f.tier, t: tm, phase: f.ph });
      return true;
    });
    if (landed && performance.now() - bookBob > 140 && !reduceMotion) {
      bookBob = performance.now();
      $('xpBook').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 140 });
    }
  }

  function drawGems(v, tm) {
    const gems = state.gems;
    ctx.font = 'bold 11px ' + UI_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < gems.length; i++) {
      const g = gems[i];
      let seen = lightSeen.get(g);
      if (!seen) {
        seen = { ph: (i * 0.618 + tm * 0.37) % 1, born: tm };
        lightSeen.set(g, seen);
      }
      const tier = g.v >= 10 ? 2 : g.v >= 3 ? 1 : 0;
      if (g.mag) { // you walked near: it leaves the ground for the book (drawInk)
        if (!inked.has(g)) {
          inked.add(g);
          if (inkFly.length < INK_MAX) inkFly.push({ x: g.x - v.x0 - 140, y: g.y - v.y0 - 140, t0: tm, tier: tier, ph: seen.ph });
        }
        continue;
      }
      if (g.x < v.x0 || g.x > v.x1 || g.y < v.y0 || g.y > v.y1) continue;
      const pop = reduceMotion ? 1 : Math.min(1, (tm - seen.born) / 0.18); // pops in where it falls
      if (pop < 1) {
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.scale(0.4 + 0.6 * pop, 0.4 + 0.6 * pop);
        drawArt('light', 0, 0, 16, false, { tier: tier, t: tm, phase: seen.ph });
        ctx.restore();
      } else {
        drawArt('light', g.x, g.y, 16, false, { tier: tier, t: tm, phase: seen.ph });
      }
      if (tier > 0) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.strokeText(String(g.v), g.x + 11, g.y - 11);
        ctx.fillStyle = '#fff';
        ctx.fillText(String(g.v), g.x + 11, g.y - 11);
      }
    }
  }

  function drawChests(nowSec, tm) {
    for (const c of state.chests) {
      if (Pix) Pix.chest(ctx, c.x, c.y, 26 + Math.sin(nowSec * 6) * 3);
      else {
        ctx.beginPath();
        ctx.arc(c.x, c.y, 26 + Math.sin(nowSec * 6) * 3, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,209,102,0.7)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      drawArt('crate', c.x, c.y, 34, false, { t: tm, phase: (c.id * 0.37) % 1 });
    }
  }

  /**
   * How a way to hit looks in this run: the job's own attack from job-art.js (a crescent of light,
   * a fan of flames, arrows dropping...), or the world's first one when it is the job's first attack.
   */
  const WORLD_FX = { slash: 'slash', arrow: 'arrow', star: 'star', lamp: 'ring' };
  function fxOf(w) {
    const a = Core.attackOf(state.hero.id, w);
    return (a !== w && Job && Job.fx[a]) || World.fx[WORLD_FX[w]];
  }

  /** The ring from you (the lantern's light, or the job's own), going out as far as it reaches. */
  function drawPulses() {
    if (!World) return;
    const p = state.player, fx = fxOf('lamp');
    const life = Core.WEAPONS.lamp.expand + 0.25;
    for (const pu of state.pulses) fx(ctx, p.x, p.y, Math.max(1, pu.r), Math.min(1, pu.age / life));
  }

  /** The Swordsman's Ground Slam: each crack running from where he stood as far and as wide as it stops them. */
  function drawCracks() {
    if (!Job) return;
    for (const c of cracks) Job.fx.slam(ctx, c.x, c.y, c.a, c.len, c.w, c.age / LIFE.crack, c.seed);
  }

  /**
   * Monsters back to front (whoever is lower stands in front), each facing you. A boss under the
   * sand is not drawn (drawDangerMarks shows where it goes); a dove about to swoop shows the line it
   * will swoop along, under everyone; a gibbon up its tree is drawn with its tree, and swells a little
   * with its arm back before it throws.
   */
  function drawEnemies(v, tm) {
    const es = state.enemies, px = state.player.x, list = shownMobs, MV = Core.MV, t = reduceMotion ? 0 : tm, drum = state.drum;
    list.length = 0;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.dead && !e.under && e.x >= v.x0 && e.x <= v.x1 && e.y >= v.y0 && e.y <= v.y1) list.push(e);
    }
    list.sort(byY);
    // the water 長右 calls up round it: on the ground, under every monster
    if (World && World.fx.flood) for (const e of list) if (e.type === Core.BOSS_TYPE) World.fx.flood(ctx, e.x, e.y, 0.62 * World.SIZE[e.type], t);
    if (Stage) {
      const L = Core.MOVE.lunge;
      for (const e of list) {
        if (e.mv === MV.lunge && e.mode === 1) Stage.fx.aim(ctx, e.x, e.y, e.ax, e.ay, L.mul * e.speed * L.dash, 1 - e.timer / L.aim, t);
      }
    }
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.big) drawBigDecor(e);
      // stopped where it stands (a crack, a freeze): it holds still instead of walking on the spot
      // called by the drum it goes there in its own loop (an oxfin hops along), not frozen on the
      // frame its move had when the drum called it
      const called = drum && e.lure === drum.seq && e.lureEnd > state.time;
      const up = e.mv === MV.root && e.mode === 1, code = up ? 'gibbonup' : e.type;
      const o = { t: tm, phase: (e.id * 0.618) % 1, facing: faceOf(e, px, tm), still: e.frz > 0, frame: e.frz > 0 ? undefined : mobFrame(e, reduceMotion, called), heads: e.heads };
      const k = up && e.cdShot < SWELL.time ? 1 - e.cdShot / SWELL.time : 0;
      if (k > 0) {
        // a gibbon about to throw swells, its arm back with the fruit: the fruit comes next
        const s = reduceMotion ? 1 : 1 + SWELL.grow * k;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.scale(s, s);
        drawArt(code, 0, 0, 40, e.flash > 0, o);
        ctx.restore();
      } else {
        drawArt(code, e.x, e.y, 40, e.flash > 0, o);
      }
      if (e.frz > 0) {
        if (e.daze > state.time) drawDaze(e, t); // stopped by a crack: it reels
        else drawIce(e);
      } else if (called && Job) {
        Job.fx.called(ctx, e.x + e.r * 0.6, e.y - Math.max(24, e.r * 1.3) - 6, Math.min(1, (e.lureEnd - state.time) * 3), t); // the drum called it
      }
    }
    list.length = 0;
  }
  // A gibbon up its tree about to throw: it swells for time seconds, up to 1 + grow times its size
  // (its tree too, so only a little), its arm back. With reduced motion it keeps its size, the arm still back.
  const SWELL = { time: 0.6, grow: 0.12 };
  // a flower's light going out along its cross fades in this many seconds
  const RAY_FLASH = 0.3;

  /**
   * What is about to hurt you on the ground: where thrown fruit lands, where a boss comes up from
   * below, and the boss moving under it. Orange, with turning dashes and points or waves.
   */
  function drawDangerMarks(v, tm) {
    if (!Stage) return;
    const t = reduceMotion ? 0 : tm;
    // 迷穀老樹's light: the cross a lit flower will shine along (it runs across the screen from off it
    // too), then the flash as it goes out
    for (const f of rayFlashes) Stage.fx.rayBurst(ctx, f.x, f.y, f.a, f.len, f.w, f.age / RAY_FLASH);
    for (const b of state.bombs) if (b.kind === 'ray') Stage.fx.ray(ctx, b.x, b.y, b.a, b.len, b.r * 2, 1 - Math.max(0, b.t) / b.max, t);
    for (const b of state.bombs) {
      if (b.kind === 'ray' || b.x < v.x0 || b.x > v.x1 || b.y < v.y0 || b.y > v.y1) continue;
      const k = 1 - Math.max(0, b.t) / b.max;
      if (b.kind === 'dive') Stage.fx.ripple(ctx, b.x, b.y, b.r, k, t);
      else Stage.fx.mark(ctx, b.x, b.y, b.r, k, t);
    }
    const bo = state.boss;
    if (bo && !bo.dead && bo.under && bo.mode === 0) Stage.fx.mound(ctx, bo.x, bo.y, bo.r, t);
  }
  const shownMobs = [];
  const byY = (a, b) => a.y - b.y;
  /**
   * A monster faces the way it walks, so none walks backward: one circling you (猼訑) or going at you
   * slantwise (旋龜) faces where it goes. Walking mostly up or down, or standing, it faces you, turning
   * only once you are clearly on its other side and it is not walking away from you. The push of a
   * hit does not turn it (it reels back facing you).
   */
  const SIDEWAYS = 0.45; // walking sideways this share of its speed or more
  // a whiteear sways side to side (half its speed) on its way: only walking sideways clearly more
  // than its sway turns it, or one coming straight down at you turns its face with every sway
  const SWAY_SIDEWAYS = Core.MOVE.wiggle.side + 0.15;
  function faceOf(e, px, tm) {
    let m = mobFace.get(e);
    if (!m) { m = { f: px >= e.x ? 1 : -1, x: e.x, t: tm, vx: 0 }; mobFace.set(e, m); }
    const dt = tm - m.t;
    if (dt > 0 && dt < 0.5) m.vx += ((e.x - m.x) / dt - e.vx - m.vx) * Math.min(1, dt * 10); // its own walking, smoothed
    m.x = e.x; m.t = tm;
    const dx = px - e.x;
    if (Math.abs(m.vx) > Math.max(12, (e.mv === Core.MV.wiggle ? SWAY_SIDEWAYS : SIDEWAYS) * e.speed)) m.f = m.vx > 0 ? 1 : -1;
    else if (dx > 8 && m.f < 0 && m.vx > -12) m.f = 1;
    else if (dx < -8 && m.f > 0 && m.vx < 12) m.f = -1;
    return m.f;
  }
  // 白猿 up its tree, 灌灌 and 鹿蜀: six frames of their loop (this many a second), then two poses (world-art.js)
  const POSE_FPS = { [Core.MV.root]: 6, [Core.MV.lunge]: 10, [Core.MV.roll]: 9 };
  /**
   * The frame of a monster's loop when it must match what it does (else none: it loops on its own).
   * still: reduced motion (a pose still shows; a loop holds its first frame); called: walking to the drum.
   * A gibbon up its tree has its arm back while about to throw (6) and out just after (7); a dove
   * shouts while it takes aim (6) and swoops (7); a songstripe sings while it stands (6, 7).
   */
  function mobFrame(e, still, called) {
    const MV = Core.MV;
    if (e.mv === MV.lunge || e.mv === MV.roll || (e.mv === MV.root && e.mode === 1)) {
      const loop = still ? 0 : Math.floor(state.time * POSE_FPS[e.mv] + ((e.id * 0.618) % 1) * 6) % 6;
      if (called) return loop;
      if (e.mv === MV.root) return e.cdShot < SWELL.time ? 6 : e.cdShot > Core.MOVE.root.every - 0.25 ? 7 : loop;
      if (e.mv === MV.lunge) return e.mode === 1 ? 6 : e.mode === 2 ? 7 : loop;
      return e.mode === 1 ? 6 + (still ? 0 : Math.floor(state.time * 4) % 2) : loop;
    }
    if (still || called) return undefined;
    if (e.mv === MV.hop) {
      // 鯥: its picture's hop is the leap itself: frames 2 to 5 in the air while it leaps, then it lands
      // (6, 7) and crouches for the next (0, 1) while it rests
      const H = Core.MOVE.hop;
      if (e.mode === 1) return 2 + Math.min(3, Math.floor(4 * (1 - Math.max(0, e.timer) / H.leap)));
      return [6, 7, 0, 1][Math.min(3, Math.floor(4 * (1 - Math.max(0, e.timer) / H.rest)))];
    }
    return undefined;
  }

  /** Monsters coming apart where they fell: the print breaks into ink flecks. */
  function drawPuffs() {
    if (!World) return;
    for (const f of puffs) World.fx.puff(ctx, f.x, f.y, f.r, f.age / LIFE.puff);
  }

  function drawBigDecor(e) {
    if (Pix) {
      if (e.elite) Pix.glow(ctx, e.x, e.y, e.r * 2.1);
      Pix.big(ctx, e.x, e.y, e.r + 8, !!e.boss);
    } else {
      if (e.elite) {
        // the backeye glows: a warm light on the sand under it, so it stands out of a crowd by itself
        const R = e.r * 2.1, gl = ctx.createRadialGradient(e.x, e.y, e.r * 0.4, e.x, e.y, R);
        gl.addColorStop(0, 'rgba(255,214,120,0.34)');
        gl.addColorStop(1, 'rgba(255,214,120,0)');
        ctx.fillStyle = gl;
        ctx.beginPath();
        ctx.arc(e.x, e.y, R, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r + 8, 0, Math.PI * 2);
      ctx.strokeStyle = e.boss ? 'rgba(200,150,255,0.8)' : 'rgba(255,209,102,0.8)';
      ctx.lineWidth = e.boss ? 4 : 3;
      ctx.setLineDash(e.boss ? [14, 8] : [8, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // No name over it and no banner when it comes: its size, glow and ring say what it is. Its health sits just over its head.
    if (e.elite) {
      const w = 70, f = Math.max(0, e.hp / e.maxHp), y = e.y + artTop(e.type) - 2;
      ctx.fillStyle = '#fbf6ea'; // the HUD's health bar, small: cream, persimmon, an ink edge
      ctx.fillRect(e.x - w / 2, y, w, 6);
      ctx.fillStyle = '#ea8a58';
      ctx.fillRect(e.x - w / 2, y, w * f, 6);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#26283a';
      ctx.strokeRect(e.x - w / 2, y, w, 6);
    }
  }

  function drawShots(v) {
    for (const s of state.shots) {
      if (s.x < v.x0 || s.x > v.x1 || s.y < v.y0 || s.y > v.y1) continue;
      if (World) { (s.kind === 'fruit' ? World.fx.fruit : World.fx.shot)(ctx, s.x, s.y, Math.atan2(s.vy, s.vx), s.r); continue; } // a gibbon's fruit, or 長右's drop of water
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = '#c77dff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  }

  /** Shots in flight (arrows, or the job's own), pointing where they fly. */
  function drawArrows() {
    if (!World) return;
    const fx = fxOf('arrow');
    for (const ar of state.arrows) {
      fx(ctx, ar.x, ar.y, Math.atan2(ar.vy, ar.vx), Math.min(90, Math.hypot(ar.x - ar.sx, ar.y - ar.sy)));
    }
  }

  /** The Swordsman's Sword Wave: crescents as wide as they cut, flying where they were sent. */
  function drawWaves() {
    if (!Job) return;
    const W = Core.WEAPONS.wave, life = W.range / W.speed;
    for (const v of state.waves) Job.fx.wave(ctx, v.x, v.y, v.a, (life - v.life) * W.speed, v.half);
  }

  /** The dashed line an arrow leaves behind, fading fast (the jobs' other shots draw their own). */
  function drawTrails() {
    if (Core.attackOf(state.hero.id, 'arrow') !== 'arrow') return;
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 2;
    for (const tr of trails) {
      ctx.beginPath();
      ctx.moveTo(tr.x0, tr.y0);
      ctx.lineTo(tr.x1, tr.y1);
      ctx.strokeStyle = 'rgba(233,220,192,' + (0.55 * (1 - tr.age / 0.25)).toFixed(3) + ')';
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  /** Where a star will fall: a turning dashed circle that fills in until it lands. */
  function drawStarMarks() {
    if (!World) return;
    const fall = Core.WEAPONS.star.fall;
    for (const s of state.stars) World.fx.mark(ctx, s.x, s.y, s.r, 1 - Math.max(0, s.t) / fall);
  }

  /** The stars themselves (or the job's own strike), dropping onto their circles at the last moment. */
  function drawFallingStars() {
    if (!World) return;
    const drop = Math.min(0.32, Core.WEAPONS.star.fall), fx = fxOf('star');
    for (const s of state.stars) if (s.t <= drop) fx(ctx, s.x, s.y, 1 - Math.max(0, s.t) / drop, 13);
  }

  function drawPlayer(nowSec, tm) {
    const p = state.player;
    const pr = Core.pickupRadius(state);
    if (Pix) {
      Pix.reach(ctx, p.x, p.y, pr);
      if (healT > 0) Pix.heal(ctx, p.x, p.y, 46, healT * 0.9);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (healT > 0 && !Pix) {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 46);
      g.addColorStop(0, 'rgba(255,240,190,' + (healT * 0.9).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.beginPath();
      ctx.arc(p.x, p.y, 46, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
    }
    // a charm's small shield (plan.md 2.9): a solid ring round you while it holds, thinner as it is
    // used up; it flashes out when it takes a hit and grows in again when it is back (0.3 s each)
    if (p.shield > 0 || blockT > 0) {
      const full = state.mods.shield > 0 ? Math.min(1, p.shield / state.mods.shield) : 0;
      const grow = shieldT > 0 && !reduceMotion ? 1 - shieldT / 0.3 : 1, out = blockT > 0 && !reduceMotion ? 1 + (0.3 - blockT) * 1.2 : 1;
      if (Pix) Pix.shield(ctx, p.x, p.y - 4, 30 * grow * out, blockT > 0 ? 2 : 1 + Math.round(full), blockT > 0 ? (blockT / 0.3) * 0.8 : 0.55);
      else {
        ctx.beginPath();
        ctx.arc(p.x, p.y - 4, 30 * grow * out, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(38,40,58,' + (blockT > 0 ? (blockT / 0.3) * 0.8 : 0.55).toFixed(3) + ')';
        ctx.lineWidth = blockT > 0 ? 3 : 1.5 + 2 * full;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(251,246,234,0.7)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    const blink = p.inv > 0 && Math.floor(nowSec * 14) % 2 === 0;
    ctx.globalAlpha = blink ? 0.35 : 1;
    const ps = jobPose(tm);
    drawArt(state.hero.id, p.x, p.y, 44, false, { anim: ps.anim, at: ps.at, frame: ps.frame, step: ps.step, t: tm, facing: ps.facing, legFacing: ps.legFacing, me: true, look: runChar ? runChar.look : null, gear: runChar ? runChar.gear : null, size: personSize(state.hero.id) });
    ctx.globalAlpha = 1;
  }

  // How your job moves in a run. The Swordsman (his art has a backhand, 'back') faces where you run,
  // left or right (up and down keep the last one), and never turns round to cut while you run, so he
  // never runs backward: a beast behind him gets the backhand. Standing, or running up or down, a
  // second cut behind within TURN_AFTER seconds turns him round. Each cut is one stroke of the sword:
  // the first comes down (the wind-up starts so that it lands when the cut does), the next of a
  // volley goes back up, the third down again, and the brush stroke sweeps the same way round
  // (cutStroke). His legs take their running frame from the distance run (World.stride), under a cut
  // or a hit too, so a foot on the ground stays put. The Archer and the other jobs turn to the monster
  // they are about to hit (the Archer running turns only her upper half, her legs running on).
  const CD_OF = { slash: 'slashCd', arrow: 'arrowCd', star: 'starCd', lamp: 'lampCd' };
  const VOLLEY = 0.25;    // a cut this soon after the last is the next stroke of the same swing (cuts are 0.15 s apart)
  const TURN_AFTER = 2.5; // seconds
  function newPose() {
    return { face: 1, aim: 1, fireAt: -9, hurtAt: -9, prevCd: 9, full: false, winding: false, wind: 'attack', cut: null, backAt: -9, still: true, dist: 0, px: null, py: 0, whirlAt: -9 };
  }
  /** Whether a job's art has the Swordsman's strokes (a backhand). */
  function strokes(id) {
    const B = World && World.frames(id, 'back');
    return !!(B && B.hit != null);
  }
  /** The stroke for a cut toward angle a while facing face: the forehand ahead (and straight up or down), the backhand behind. */
  function sideOf(a, face) { return Math.cos(a) * face >= -0.25 ? 'attack' : 'back'; }
  function jobPose(tm) {
    const p = state.player, P = pose || (pose = newPose()), id = state.hero.id, w = state.hero.weapon;
    const side = p.moving && Math.abs(p.faceX) > 0.3;
    if (side) P.face = p.faceX > 0 ? 1 : -1;
    P.still = !side;
    if (P.px != null) P.dist += Math.hypot(p.x - P.px, p.y - P.py);
    P.px = p.x; P.py = p.y;
    if (!World) return { anim: 'idle', at: 0, facing: P.face };
    const A = World.frames(id, 'attack'), H = World.frames(id, 'hurt');
    const hit = A.hit / A.fps, end = A.frames / A.fps;
    const cd = state.ws[CD_OF[w]];
    const sword = strokes(id);
    if (cd > P.prevCd + 0.25) {
      // it went off: the timer starts a whole turn again (with nothing in reach it only waits a moment)
      if (!P.winding) P.aim = w === 'lamp' ? P.face : nearestSide(P.face);
      P.fireAt = tm;
      P.full = true;
      P.winding = false;
    } else if (cd > P.prevCd + 0.02) {
      P.full = false;
      P.winding = false;
    }
    P.prevCd = cd;
    // a job drawn with its legs apart (the Swordsman, the Archer) runs on under a cut, a shot or a hit
    const look = runChar ? runChar.look : null, stride = World.stride(id, personSize(id), look);
    const run = stride && p.moving && !reduceMotion ? Math.floor(P.dist / stride) % 8 : null;
    if (!sword) {
      // The Archer (and the old art) turns to the monster it shoots; running, the Archer turns only
      // her upper half (legFacing: the legs run on the way she goes); standing, she turns round.
      if (tm - P.hurtAt < H.frames / H.fps) return { anim: 'hurt', at: tm - P.hurtAt, facing: P.face, step: run };
      const since = tm - P.fireAt;
      const aimed = (at) => {
        if (stride && P.still) P.face = P.aim;
        return { anim: 'attack', at: at, facing: P.aim, legFacing: run != null ? P.face : undefined, step: run };
      };
      if (since >= 0 && since < end - hit) return aimed(hit + since);
      if (P.full && cd > 0 && cd <= hit) {
        if (!P.winding) {
          P.winding = true;
          P.aim = w === 'lamp' ? P.face : nearestSide(P.face);
        }
        return aimed(hit - cd);
      }
      P.winding = false;
      return run != null ? { anim: 'walk', frame: run, facing: P.face } : { anim: p.moving ? 'walk' : 'idle', at: 0, facing: P.face };
    }
    const Wh = World.frames(id, 'whirl');
    if (Wh && tm - P.whirlAt < Wh.frames / Wh.fps) return { anim: 'whirl', at: tm - P.whirlAt, facing: P.face, step: run }; // he spins (it is why it was cast)
    if (tm - P.hurtAt < H.frames / H.fps) return { anim: 'hurt', at: tm - P.hurtAt, facing: P.face, step: run };
    const c = P.cut;
    if (c) {
      const since = tm - c.t, s = sideOf(c.a, P.face);
      if (c.n % 2) {
        // back up: the stroke's frames the other way, from the cut back to the start
        const f = 3 - Math.floor(since * A.fps);
        if (f >= 0) return { anim: s, at: hit, frame: reduceMotion ? undefined : f, facing: P.face, step: run };
      } else if (since < end - hit) return { anim: s, at: hit + since, facing: P.face, step: run };
    }
    if (P.full && cd > 0 && cd <= hit) {
      if (!P.winding) {
        P.winding = true;
        let s = sideOf(nearestAngle(), P.face);
        if (s === 'back' && P.still && tm - P.backAt < TURN_AFTER) { P.face = -P.face; P.backAt = -9; s = 'attack'; } // turned: what was behind is in front now
        P.wind = s;
      }
      return { anim: P.wind, at: hit - cd, facing: P.face, step: run };
    }
    P.winding = false;
    return run != null ? { anim: 'walk', frame: run, facing: P.face } : { anim: p.moving ? 'walk' : 'idle', at: 0, facing: P.face };
  }
  /**
   * A cut went off toward angle a (the sword's, or Whirlwind's all round): the Swordsman strokes it
   * (jobPose). Returns which way round its brush sweeps on the screen, the way his sword goes: 1
   * clockwise (a forehand coming down while he faces right), -1 the other way.
   */
  function cutStroke(a) {
    const P = pose;
    if (!P || !state || !strokes(state.hero.id)) return 1;
    const t = state.time, prev = P.cut, n = prev && t - prev.t < VOLLEY ? prev.n + 1 : 0;
    if (n === 0 && sideOf(a, P.face) === 'back' && P.still && t - P.backAt < TURN_AFTER) { P.face = -P.face; P.backAt = -9; } // no wind-up came first
    const back = sideOf(a, P.face) === 'back';
    if (back) P.backAt = t;
    P.cut = { t: t, a: a, n: n };
    P.winding = false;
    return P.face * (back ? -1 : 1) * (n % 2 ? -1 : 1);
  }
  /** Whirlwind went off: the Swordsman spins (jobPose); returns which way round, the way he faces (1 clockwise). */
  function whirlStart() {
    const P = pose;
    if (!P || !state) return 1;
    P.whirlAt = state.time;
    P.cut = null; // the spin takes over from a stroke going on
    P.winding = false;
    return P.face;
  }
  /** Which way the nearest monster is (an angle); ahead when there is none. */
  function nearestAngle() {
    const p = state.player, es = state.enemies;
    let best = Infinity, a = pose && pose.face < 0 ? Math.PI : 0;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.dead) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = dx * dx + dy * dy;
      if (d < best) { best = d; a = Math.atan2(dy, dx); }
    }
    return a;
  }
  /** Which side the nearest monster is on (right 1, left -1); face when there is none. */
  function nearestSide(face) {
    const p = state.player, es = state.enemies;
    let best = Infinity, side = face;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.dead) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = dx * dx + dy * dy;
      if (d < best) { best = d; side = dx >= 0 ? 1 : -1; }
    }
    return side;
  }

  /** The cuts (the broadsword's crescent, or the job's own) toward each cut, as wide and as far as it reaches. */
  function drawSlashes() {
    if (!World) return;
    const p = state.player, fx = fxOf('slash');
    for (const sl of slashes) fx(ctx, p.x, p.y - 4, sl.a, sl.r * 0.9, sl.age / LIFE.slash, sl.arc, sl.dir);
  }

  /** Whirlwind: the sword's sweep going round him as wide as it cuts, the way he spins. */
  function drawWhirls() {
    if (!Job) return;
    const p = state.player;
    for (const w of whirls) Job.fx.whirl(ctx, p.x, p.y - 4, w.r, w.age / LIFE.whirl, w.dir);
  }

  /** War Drum while it sounds, where it went in: its head gives and rings go out on each beat. */
  function drawDrum(tm) {
    const d = state.drum;
    if (!Job || !d) return;
    const k = (state.time - d.t) / (d.end - d.t), beat = reduceMotion ? 1 : (state.time - drumBeat) / 0.6;
    Job.fx.cry(ctx, d.x, d.y, Math.min(1, Math.max(0, k)), Math.min(1, beat), reduceMotion ? 0 : tm);
  }

  /** War Drum's call going out as far as it reaches, as it goes in. */
  function drawCalls() {
    if (!Job) return;
    for (const c of calls) Job.fx.call(ctx, c.x, c.y, c.r, c.age / LIFE.call);
  }

  /** The Archer's caltrops where they were strewn, fading as their time runs out. */
  function drawCaltrops(tm) {
    if (!Job) return;
    for (const c of state.caltrops) Job.fx.caltrop(ctx, c.x, c.y, c.r, 1 - c.t / c.dur, c.x * 0.37 + c.y * 0.11);
  }

  /** Arrow Rain on the ground: the spot it covers and the arrows already down in it. */
  function drawRainGround(tm) {
    if (!Job) return;
    for (const r of state.rains) Job.fx.rainGround(ctx, r.x, r.y, r.r, 1 - r.t / r.dur, r.x * 0.29 + r.y * 0.13);
  }

  /** Arrow Rain coming down onto its spot, over the monsters it hits (still, with reduced motion). */
  function drawRain(tm) {
    if (!Job) return;
    for (const r of state.rains) Job.fx.rain(ctx, r.x, r.y, r.r, 1 - r.t / r.dur, reduceMotion ? 0 : tm, r.x * 0.29 + r.y * 0.13);
  }

  /** Gale: the gust going out from where you stood as far as it blows them back. */
  function drawGales() {
    if (!Job) return;
    for (const g of gales) Job.fx.gale(ctx, g.x, g.y, g.r, g.age / LIFE.gale);
  }

  /** A seed or a drop of ink cut in the air by a crescent: a quick cross and a spark. */
  function drawSparks() {
    if (!Job) return;
    for (const s of sparks) Job.fx.cut(ctx, s.x, s.y, s.age / LIFE.spark);
  }

  /** Healing in the light: plus marks rising from you. */
  function drawHeals() {
    if (!World) return;
    const p = state.player;
    for (const h of heals) World.fx.heal(ctx, p.x + h.dx * 0.5, p.y - 30, h.age / 0.7);
  }

  /** Six short strokes: a snowflake, so frost is told by its shape and not by pale blue alone. */
  function flake(x, y, s) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      ctx.moveTo(x - Math.cos(a) * s, y - Math.sin(a) * s);
      ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
    }
    ctx.stroke();
  }

  /** The Mage's Freeze: frost spreading over the ground out to its reach, flakes along its edge. */
  function drawFrosts() {
    for (const f of frosts) {
      const k = f.age / LIFE.frost, R = f.r * (0.35 + 0.65 * Math.min(1, k * 3));
      ctx.save();
      ctx.globalAlpha = 1 - k * k;
      ctx.fillStyle = 'rgba(214,236,255,0.22)';
      ctx.beginPath(); ctx.arc(f.x, f.y, R, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(244,250,255,0.95)';
      ctx.beginPath(); ctx.arc(f.x, f.y, R, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; flake(f.x + Math.cos(a) * R, f.y + Math.sin(a) * R, 6); }
      ctx.restore();
    }
  }

  /** A frozen monster: a block of ice around it and a flake over it; it thaws in its last moment. */
  function drawIce(e) {
    const r = Math.max(24, e.r * 1.3), cy = e.y - 3; // a monster is drawn about 40 wide, whatever its size
    ctx.save();
    ctx.globalAlpha = Math.min(1, e.frz * 4);
    ctx.fillStyle = 'rgba(222,240,255,0.38)'; ctx.strokeStyle = 'rgba(246,251,255,0.95)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6, x = e.x + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    flake(e.x, cy - r - 7, 5);
    ctx.restore();
  }

  /** A monster a crack stopped: three sparks going round over its head (still, with reduced motion). */
  function drawDaze(e, t) {
    if (Job) Job.fx.daze(ctx, e.x, e.y - Math.max(24, e.r * 1.3) - 8, Math.min(1, e.frz * 4), t);
  }

  /** The Priest's Light Pillar: a column of light falling from the top of the view onto the one it hits. */
  function drawPillars(camY) {
    for (const b of pillars) {
      const k = b.age / LIFE.pillar, w = b.r * (1.1 - 0.6 * k), top = camY - 20;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      const g = ctx.createLinearGradient(0, top, 0, b.y);
      g.addColorStop(0, 'rgba(255,248,220,0)'); g.addColorStop(1, 'rgba(255,251,232,0.85)');
      ctx.fillStyle = g;
      ctx.fillRect(b.x - w / 2, top, w, b.y - top);
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.moveTo(b.x, top); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(b.x, b.y, b.r, b.r * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  /** A star bursting, as wide as its blast. */
  function drawBooms() {
    if (!World) return;
    for (const b of booms) World.fx.boom(ctx, b.x, b.y, b.r, b.age / 0.35);
  }

  function drawDamageNumbers() {
    ctx.font = 'bold 14px ' + UI_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    for (const d of dmgNums) {
      const f = d.age / 0.6;
      ctx.globalAlpha = Math.max(0, 1 - f);
      const y = d.y - 28 * f;
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.strokeText(String(d.v), d.x, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(d.v), d.x, y);
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------ HUD

  let hudCache = {};
  let slotSig = '';
  const HUD_WHERE = { hpText: 'bar', kills: 'kills' };
  function setText(id, text) {
    if (hudCache[id] !== text) {
      hudCache[id] = text;
      setLine($(id), text, HUD_WHERE[id]);
    }
  }
  /** A HUD spot that shows one picture: put in again only when the picture or its size changes. */
  function setPic(id, code, where) {
    const key = '\uE000' + code + picPx(where);
    if (hudCache[id] !== key) {
      hudCache[id] = key;
      $(id).replaceChildren(pic(code, where));
    }
  }
  function setWidth(id, frac) {
    const w = (Math.max(0, Math.min(1, frac)) * 100).toFixed(1) + '%';
    const key = id + ':w';
    if (hudCache[key] !== w) {
      hudCache[key] = w;
      $(id).style.width = w;
    }
  }

  function updateHud() {
    const st = state, p = st.player;
    const low = p.hp / p.maxHp < 0.3;
    $('hpBar').classList.toggle('low', low);
    setText('hpText', t(low ? 'hud.hpLow' : 'hud.hp', { hp: Math.ceil(p.hp), max: p.maxHp }));
    setWidth('hpFill', p.hp / p.maxHp);
    setWidth('xpFill', p.xp / p.xpNext); // the bar along the top edge
    setText('xpLv', String(p.level)); // this run's level at its end: a number, no Lv (only a character says Lv)
    setText('timer', fmtTime(st.time));
    setText('kills', t('hud.kills', { n: fmtNum(st.kills) }));
    setPic('xpBook', 'hud.book', 'book');
    updateSlots();
    const b = st.boss;
    if (b && !b.dead) {
      show('bossBar');
      setPic('bossText', b.type, 'boss'); // the bar shows what is left
      setWidth('bossFill', b.hp / b.maxHp);
    } else {
      hide('bossBar');
    }
  }

  function updateSlots() {
    const p = state.player;
    let sig = lang + picPx('slot') + (state.act ? 'm' + state.act.lv : ''); // a phone turned on its side gets its pictures at the new size
    for (const id of Core.WEAPON_IDS) sig += p.weapons[id];
    for (const id of Core.PASSIVE_IDS) sig += p.passives[id];
    if (sig === slotSig) return;
    slotSig = sig;
    const box = $('slots');
    box.textContent = '';
    const add = (id, lv, kind) => {
      const s = el('span', 'slot ' + kind);
      s.title = t('pips.aria', { name: thingName(id), lv: lv, max: Core.MAX_LEVEL });
      s.append(richEl('span', 'slot-icon', picMark(thingCode(id)), 'slot'), pipsEl('slot-dots', lv, Core.MAX_LEVEL));
      box.append(s);
    };
    for (const id of Core.WEAPON_IDS) if (p.weapons[id]) add(id, p.weapons[id], 'weapon');
    if (state.act) add(state.act.slot, state.act.lv, 'weapon'); // the job's move, once drawn (7d)
    for (const id of Core.PASSIVE_IDS) if (p.passives[id]) add(id, p.passives[id], 'passive');
  }

  // ------------------------------------------------------------ level-up overlay

  function cardLines(card) {
    if (card.kind === 'heal') return []; // its name already says how much
    if (card.kind === 'passive') return [t('pdesc.' + card.target, Core.PASSIVES[card.target])];
    if (card.kind === 'move') return [moveLine(card)];
    if (card.from === 0) return [t('intro.' + thingCode(card.target))]; // the job's own attack's line
    return card.changes.map((c) => t('stat.change', {
      stat: statLabel(card.target, c.stat), from: liveStat(card.target, c.stat, c.from), to: liveStat(card.target, c.stat, c.to),
    }));
  }

  /**
   * A change on an attack's card as this run has it (owner, 12/12: the card's 傷害 16→20 left out what
   * strength, skills, gear and Courage add, so a point of strength showed nowhere): damage times the
   * run's own sums and Courage, as the stat sheet counts it; its range and the time between its attacks
   * times the skills'; anything else as the table has it.
   */
  function liveStat(weapon, stat, v) {
    if (!state || typeof v !== 'number' || !state.mods[weapon]) return fmtStat(v);
    const m = state.mods[weapon];
    if (stat === 'dmg') return oneDec(v * m.dmg * (1 + (Core.PASSIVES.courage.pct / 100) * state.player.passives.courage));
    if (stat === 'cd' || stat === Core.AREA_STAT[weapon]) return fmtStat(Math.round(v * m[stat] * 100) / 100);
    return fmtStat(v);
  }

  /** The job's move on a card, as the skill tree says it: what it does at the level it comes at, or the change. */
  function moveLine(card) {
    const job = runJob(), nd = Skills.node(job, card.target);
    return t(Skills.effectKey(job, card.target), {
      v: card.from === 0 ? Skills.amountText(nd, card.to) : t('skills.change', { a: Skills.amountText(nd, card.from), b: Skills.amountText(nd, card.to) }),
    });
  }

  /**
   * What a change is: its picture (how many uses the attack's own; every other change has one of
   * its own) and its word (owner, 12/9: 傷害 16→20 is read, a picture and two numbers were not).
   */
  function statLabel(weapon, stat) {
    const mark = stat === 'count' ? picMark(thingCode(weapon)) : picMark('stat.' + stat);
    return (mark ? mark + ' ' : '') + t('stat.' + stat);
  }

  function cardEl(card, i) {
    const b = el('button', 'card');
    b.type = 'button';
    const top = el('div', 'card-top');
    if (card.pinned) { b.classList.add('pinned'); top.append(el('span', 'card-pin', TOOL_MARK.pin)); } // 📌: it comes first while it can
    // what kind of card: its shape and its word (✚ 新攻擊, ▲ 攻擊升級, ● 加成; the heal card's name says it); 1 2 3 pick it too: see ⚙️ 快捷鍵
    const kind = card.category === 'fallback' ? icon('cat.fallback') : icon('cat.' + card.category) + ' ' + t('cat.' + card.category);
    top.append(el('span', 'card-tag tag-' + card.category, kind));
    b.append(top, richEl('div', 'card-icon', picMark(thingCode(card.target)) || '?', 'card'));
    const m = /^([a-z]+)#(\d+)$/.exec(card.label || ''); // an attack, the job's move or a boost: its dots after this card
    b.append(el('div', 'card-name', m ? thingName(m[1]) : itemName(card.label)));
    if (m) b.append(pipsEl('card-dots', +m[2], Core.MAX_LEVEL, true));
    const ul = el('ul', 'card-desc');
    for (const line of cardLines(card)) ul.append(richEl('li', null, line, 'line'));
    b.append(ul);
    b.addEventListener('click', () => chooseCard(i));
    return b;
  }

  function tableRow(cells, cls) {
    const tr = el('tr', cls || null);
    for (const c of cells) tr.append(richEl('td', null, c, 'table'));
    return tr;
  }

  /** An odds row's picture: the last part of its id is the thing. */
  function iconOf(itemId) {
    const parts = String(itemId).split(':');
    return picMark(thingCode(parts[parts.length - 1]));
  }

  /** The odds tables (behind ⓘ) name a card's kind in words, after the card's own mark. */
  function catText(category) {
    return icon('cat.' + category) + ' ' + t('cat.' + category);
  }

  function showLevelUp(offer) {
    hide('pauseOv');
    setRich($('levelTitle'), picMark('light'), 'title'); // the ink drops you picked up, as the chest shows the chest: no number
    toolArmed = null;
    showCards(offer);
    const box = $('cards');
    box.classList.remove('deal');
    if (redrawn) { void box.offsetWidth; box.classList.add('deal'); } // the same level-up drawn again: the cards come in anew
    const body = $('levelPoolBody');
    body.textContent = '';
    if (!ODDS_ON || offer.fallback) {
      hide('levelPoolDetails');
    } else {
      const entry = state.fair.log[offer.entryIndex];
      const W = entry.pool.reduce((s, it) => s + it.w, 0);
      for (const it of entry.pool) {
        const picked = entry.pickedIds.indexOf(it.id) !== -1;
        body.append(tableRow([
          (picked ? '◆ ' : '') + iconOf(it.id) + ' ' + itemName(it.label),
          catText(it.category), String(it.w), probText(it.w, W),
        ], picked ? 'picked' : null));
      }
      body.append(tableRow([t('pause.total'), '', String(W), '100%'], 'total'));
      show('levelPoolDetails');
    }
    show('levelOv');
    if (!redrawn) sfx('levelup');
  }

  /** The cards and, under them, the card tools. */
  function showCards(offer) {
    const box = $('cards');
    box.textContent = '';
    offer.cards.forEach((card, i) => box.append(cardEl(card, i)));
    renderTools(offer);
  }

  // The card tools (Fair.CARD_TOOLS): 🎲 draws the three again; 🚫 then a card: that card is out
  // for this run, and the three are drawn again; 📌 then a card: it comes first from now on. Each
  // shows its mark, its name (重抽 排除 置頂: owner, 12/9, 📌 and a dot alone were not read) and the
  // uses left in words (剩 2 次); what it does, read aloud.
  const TOOL_MARK = { reroll: '🎲', banish: '🚫', pin: '📌' };

  function renderTools(offer) {
    const box = $('cardTools');
    const had = box.contains(document.activeElement) ? document.activeElement.dataset.tool : null; // keep the focus on it
    box.textContent = '';
    $('cards').classList.toggle('arm-banish', toolArmed === 'banish');
    $('cards').classList.toggle('arm-pin', toolArmed === 'pin');
    if (offer.fallback) { hide('cardTools'); return; } // the heal card alone: nothing to draw again
    for (const id of Object.keys(TOOL_MARK)) {
      const left = state.tools[id];
      const b = el('button', 'tool' + (toolArmed === id ? ' armed' : ''));
      b.type = 'button';
      b.dataset.tool = id;
      b.disabled = left <= 0;
      b.setAttribute('aria-label', t('tool.' + id, { n: left }));
      if (id !== 'reroll') b.setAttribute('aria-pressed', toolArmed === id ? 'true' : 'false');
      b.append(setLine(el('span', 'tool-mark'), TOOL_MARK[id], 'tool'), el('span', 'tool-name', t('toolname.' + id)), el('span', 'tool-left', t('tool.left', { n: left })));
      b.addEventListener('click', () => useTool(id));
      box.append(b);
      if (id === had && !b.disabled) b.focus();
    }
    show('cardTools');
  }

  function onLevelUp() {
    return state && state.phase === 'levelup' && state.offer && state.offer.seq === shownSeq;
  }

  /** 🎲 works at once; 🚫 and 📌 wait for a card (pressed again, or Esc, puts them down). */
  function useTool(id) {
    if (!onLevelUp()) return;
    if (id !== 'reroll') {
      toolArmed = toolArmed === id ? null : id;
      sfx('button');
      renderTools(state.offer);
      return;
    }
    toolArmed = null;
    if (!Core.rerollLevelUp(state)) return;
    drawnAgain();
  }

  function aimTool(i) {
    const id = toolArmed;
    toolArmed = null;
    if (id === 'banish' && Core.banishCard(state, i)) { drawnAgain(); return; }
    if (id === 'pin' && Core.pinCard(state, i)) sfx('learn');
    showCards(state.offer);
  }

  function drawnAgain() {
    sfx('page');
    redrawn = true;
    syncPhase(); // a new offer for the same level-up
    redrawn = false;
  }

  function chooseCard(i) {
    if (!onLevelUp()) return;
    if (toolArmed) { aimTool(i); return; }
    if (!Core.chooseLevelUp(state, i)) return;
    sfx('pick');
    hide('levelOv');
    syncPhase(); // the next level-up or chest, if any, shows right away
  }

  // ------------------------------------------------------------ chest overlay

  let chestTimer = null;

  /** With ODDS_ON. compact: the prizes only (the chest's roll); full: tickets and chances too (behind ⓘ). */
  function fillChestTable(body, compact) {
    body.textContent = '';
    const W = Fair.CHEST_TABLE.reduce((s, it) => s + it.w, 0);
    for (const it of Fair.CHEST_TABLE) {
      const name = picMark(it.id) + ' ' + t('chest.' + it.id);
      const tr = tableRow(compact ? ['', name] : ['', name, String(it.w), probText(it.w, W)]);
      tr.dataset.id = it.id;
      body.append(tr);
    }
    if (!compact) body.append(tableRow(['', t('pause.total'), String(W), '100%'], 'total'));
  }

  /**
   * The chest the Backeye dropped: its prize, big, as it comes out. With every attack maxed, the
   * attack prize heals instead, so the prize shown is the heal. ODDS_ON: it first rolls through
   * every prize (looks only: the prize was drawn when the chest opened), with the odds one ⓘ away.
   */
  function showChest(offer) {
    hide('pauseOv');
    const won = offer.effect === 'legend_heal' ? 'heal' : offer.id;
    const res = $('chestResult');
    res.textContent = '';
    res.classList.remove('pop');
    setRich($('chestTitle'), picMark('crate'), 'title'); // the chest, no name needed
    $('btnClaim').disabled = true;
    $('chestRoll').classList.toggle('hidden', !ODDS_ON);
    $('chestOddsDetails').classList.toggle('hidden', !ODDS_ON);
    show('chestOv');
    clearTimeout(chestTimer);
    const reveal = () => {
      res.append(pic(won, 'prize', t('prize.' + won)), el('span', null, t('chest.' + won))); // the book's thing, its name read aloud; the words say what it does
      res.classList.add('pop');
      $('btnClaim').disabled = false;
      sfx('open', { variant: offer.id === 'legend' ? 1 : 0 }); // the chest opens, brighter for +1 level
    };
    if (!ODDS_ON) {
      reveal();
      return;
    }
    const body = $('chestBody');
    fillChestTable(body, true);
    fillChestTable($('chestOddsBody'), false);
    const rows = Array.from(body.querySelectorAll('tr[data-id]'));
    const target = rows.findIndex((r) => r.dataset.id === offer.id);
    const total = 2 * rows.length + target + 1;
    let k = reduceMotion ? total - 1 : 0;
    const tick = () => {
      rows.forEach((r) => { r.classList.remove('hot'); r.firstChild.textContent = ''; });
      const r = rows[k % rows.length];
      r.classList.add('hot');
      r.firstChild.textContent = '▶';
      if (k < total - 1) sfx('tick', { rate: Math.pow(2, k / 24) }); // each step a little higher; the last one opens it
      k++;
      if (k < total) {
        chestTimer = setTimeout(tick, 55 + k * 10);
      } else {
        r.classList.remove('hot');
        r.classList.add('won');
        r.firstChild.textContent = '◆';
        reveal();
      }
    };
    tick();
  }

  function claimChest() {
    if (!state || state.phase !== 'chest' || !state.chestOffer || state.chestOffer.seq !== shownSeq) return;
    if ($('btnClaim').disabled) return;
    clearTimeout(chestTimer);
    Core.claimChest(state);
    hide('chestOv');
    syncPhase();
  }

  // ------------------------------------------------------------ pause overlay (ODDS_ON: what a level-up can draw now)

  function showPause() {
    renderDealt(state, $('pauseDmg')); // what each attack has done so far this run
    $('oddsDetails').classList.toggle('hidden', !ODDS_ON);
    $('oddsDetails').open = false;
    if (ODDS_ON) fillPauseOdds();
    show('pauseOv');
  }

  function fillPauseOdds() {
    const pool = Core.levelUpPool(state);
    const W = pool.reduce((s, it) => s + it.w, 0);
    const body = $('poolBody');
    body.textContent = '';
    if (pool.length === 0) {
      const tr = el('tr');
      const td = el('td', null, t('pause.empty'));
      td.colSpan = 4;
      tr.append(td);
      body.append(tr);
    }
    for (const it of pool) {
      body.append(tableRow([iconOf(it.id) + ' ' + itemName(it.label), catText(it.category), String(it.w), probText(it.w, W)]));
    }
    if (W > 0) body.append(tableRow([t('pause.total'), '', String(W), '100%'], 'total'));
    const PW = Fair.PUBLIC_WEIGHTS;
    $('poolRules').textContent = t('pause.rules', {
      wNew: PW.weapon_new, wUp: PW.weapon_up, wPassive: PW.passive,
      k: Fair.LEVELUP_PICKS, heal: Math.round(Core.HEAL_FALLBACK * 100),
    });
    fillChestTable($('pauseChestBody'), false);
  }

  // ------------------------------------------------------------ end overlay, verification

  let proof = null;   // what was revealed: { commitment, serverSeed (hex), playerSeed, heroId, draws, log }
  let tamper = null;  // { log, entry, step } when the toggle is on

  function outcomeOf(st) {
    return st.endReason === 'boss' ? 'win' : st.endReason === 'surrender' ? 'surrender' : 'lose';
  }
  /**
   * The top of the end page: this mountain's page of the book (plan.md 3, block 1) with its boss on
   * it, inked when the run beat the boss and faint when it did not (the page is not written yet),
   * its name under it. How the run ended is the word under the page and the sky behind it (style.css).
   */
  function renderPage(st, outcome) {
    const S = Core.STAGES[knownPlace(st.stage)], won = outcome === 'win';
    const code = st.stage === 'beckon' && PICS.has('page') ? 'page' : S.boss; // 迷穀林 has no page drawn: its boss stands there
    const short = SHORT.matches ? 'pageShort' : '';
    const p = pic(code, code === 'page' ? short || 'page' : short || 'outcome', won ? t('enemy.' + S.boss) : '？');
    if (p.classList && !won) p.classList.add('unmet');
    $('endPic').replaceChildren(p);
    $('endPlace').textContent = t('place.' + st.stage);
  }

  /**
   * The damage table, at the end and so far in the pause: each attack, the job's own skill and the
   * chest's blast that hurt a monster this run (Core.DEALT_BY), biggest first: its picture and
   * name; a bar against the biggest; the health it took off. One look says which ones carry the run.
   */
  function renderDealt(st, box) {
    const by = Core.DEALT_BY.filter((s) => st.dealt[s] > 0).sort((a, b) => st.dealt[b] - st.dealt[a]);
    const job = st.hero.id;
    box.replaceChildren();
    box.classList.toggle('hidden', by.length === 0);
    const n = by.length ? fmtNum(st.dealt[by[0]]).length + 0.5 : 0;
    if (n) box.style.setProperty('--n', n + 'ch'); // the numbers line up
    for (const s of by) {
      const own = Core.ACTIVE_SKILLS.includes(s);
      const mark = el('span', 'dmg-pic');
      mark.setAttribute('aria-hidden', 'true'); // its name stands beside it
      mark.append(pic(own ? slotCode(job, s) : s === 'bomb' ? s : Core.attackOf(job, s), 'dmg'));
      const bar = el('span', 'dmg-bar');
      bar.setAttribute('aria-hidden', 'true');
      bar.append(el('i'));
      bar.firstChild.style.width = (st.dealt[s] / st.dealt[by[0]] * 100).toFixed(1) + '%';
      const li = el('li', 'dmg-row');
      li.dataset.src = s;
      li.append(mark, el('span', 'dmg-name', t(own ? Skills.nameKey(job, s) : s === 'bomb' ? 'chest.bomb' : 'name.' + Core.attackOf(job, s))),
        bar, el('span', 'dmg-n', fmtNum(st.dealt[s])));
      box.append(li);
    }
    return n; // its number column, in ch
  }

  /**
   * What hurt you, at the end: each kind of monster whose touch, shot or bomb took your health this
   * run (st.taken), most first, in the damage table's pattern: its picture and name, a bar against
   * the most, and the health it took as ♥ -n (the heart of your health bar), so it never reads as
   * what you dealt. The run that ended by health lost shows what took the last of it at the top or near it.
   */
  function renderTaken(st, box) {
    const by = Object.keys(st.taken || {}).filter((k) => st.taken[k] > 0).sort((a, b) => st.taken[b] - st.taken[a]);
    box.replaceChildren();
    box.classList.toggle('hidden', by.length === 0);
    const n = by.length ? ('♥ -' + fmtNum(st.taken[by[0]])).length + 1 : 0;
    if (n) box.style.setProperty('--n', n + 'ch'); // the numbers line up
    for (const k of by) {
      const mark = el('span', 'dmg-pic');
      mark.setAttribute('aria-hidden', 'true'); // its name stands beside it
      mark.append(pic(k, 'foeRow'));
      const bar = el('span', 'dmg-bar');
      bar.setAttribute('aria-hidden', 'true');
      bar.append(el('i'));
      bar.firstChild.style.width = (st.taken[k] / st.taken[by[0]] * 100).toFixed(1) + '%';
      const li = el('li', 'dmg-row');
      li.dataset.src = k;
      li.append(mark, el('span', 'dmg-name', t('enemy.' + k)), bar, el('span', 'dmg-n', '♥ -' + fmtNum(st.taken[k])));
      box.append(li);
    }
    return n; // its number column, in ch
  }

  /** ★ 新紀錄 under a number that beat the record (戰績: the longest run, the most defeated in one run). */
  function markRecords() {
    for (const [id, k] of [['endTime', 'time'], ['endKills', 'kills']]) {
      if (records && records[k]) $(id).append(el('span', 'end-rec', t('end.record')));
    }
  }

  /**
   * The end, one page: this mountain's page (renderPage) and how the run ended in big words under
   * it, how long it lasted and how many fell (two big numbers, ★ 新紀錄 under one that beat the
   * record), what each attack did (renderDealt) and what hurt you (renderTaken), what the character
   * got (gainLine) and, with GEAR_ON, what the run dropped (showLoot), and two ways on: again, or
   * back to town.
   */
  /** The region a place is in (its page of the map), east when it is not known. */
  const regionOfPlace = (id) => (Object.hasOwn(Core.STAGES, id) && Core.STAGES[id].region) || 'east';
  function showEnd() {
    const st = state, f = st.fair;
    clearTimeout(chestTimer);
    ['levelOv', 'chestOv', 'pauseOv', 'bossBar'].forEach(hide);
    paused = false;
    const outcome = outcomeOf(st);
    if (outcome !== 'surrender') sfx(outcome); // won, or defeated; a retreat only clicks
    $('endHead').className = 'end-head ' + outcome;
    $('endOv').dataset.region = regionOfPlace(st.stage); // the page's band (pixel art) is its region's
    renderPage(st, outcome);
    $('endTitle').textContent = t('end.' + outcome);
    setLine($('endTime'), t('end.time', { time: fmtTime(st.endTime) }), 'endNum');
    setLine($('endKills'), t('hud.kills', { n: fmtNum(st.kills) }), 'endNum');
    const n = Math.max(renderDealt(st, $('endDmg')), renderTaken(st, $('endHurt')));
    if (n) $('endLists').style.setProperty('--n', n + 'ch'); // one number column for both tables
    proof = {
      commitment: f.commitment,
      serverSeed: Fair.toHex(f.serverSeed),
      playerSeed: f.playerSeed,
      heroId: st.hero.id,
      draws: f.nextDraw,
      log: JSON.parse(JSON.stringify(f.log)),
    };
    if (SKILLS_ON) proof.skills = Object.assign({}, st.skills);
    spGain = awardRun(st, outcome); // the sacks are in the run's log already: drawn as they fell, on their own line
    markRecords();
    stopFly();
    gainLine();
    showLoot(st);
    showCharms();
    $('proofMsg').textContent = '';
    tamper = null;
    $('verifyDetails').open = false; // each run's check starts folded
    $('verifyDetails').classList.toggle('hidden', !ODDS_ON);
    if (ODDS_ON) {
      $('vC').textContent = proof.commitment;
      $('vS').textContent = proof.serverSeed;
      $('vP').textContent = proof.playerSeed;
      const tg = $('tamperToggle');
      tg.checked = false;
      tg.disabled = proof.log.length === 0;
      $('tamperNote').textContent = proof.log.length === 0 ? t('verify.noDraws') : '';
      renderDrawList();
    }
    show('endOv');
    if (ODDS_ON) runVerify(); // checked at once; the button runs the same check again
    if (spGain && spGain.sp > 0 && !Skills.LEVELS && !reduceMotion) flyTimer = setTimeout(flySp, 350);
  }

  function currentLog() {
    return tamper ? tamper.log : proof.log;
  }

  /** Change one logged pick. Prefers faking a Legendary chest, the most tempting cheat. */
  function makeTamper(log) {
    const copy = JSON.parse(JSON.stringify(log));
    for (let i = 0; i < copy.length; i++) {
      const e = copy[i];
      if (e.kind === 'chest' && e.pickedIds[0] !== 'legend') {
        e.pickedIds[0] = 'legend';
        return { log: copy, entry: i, step: 0 };
      }
    }
    for (let i = 0; i < copy.length; i++) {
      const e = copy[i];
      if (e.kind !== 'levelup' || e.pickedIds.length === 0 || e.pool.length < 2 || e.tool || e.pinIds || e.pinned) continue;
      const from = e.pickedIds[0];
      const alt = e.pool.find((it) => e.pickedIds.indexOf(it.id) === -1) || e.pool.find((it) => it.id !== from);
      e.pickedIds[0] = alt.id;
      if (e.chosenId === from) e.chosenId = alt.id;
      return { log: copy, entry: i, step: 0 };
    }
    return null;
  }

  function renderDrawList() {
    const ol = $('drawList');
    ol.textContent = '';
    for (const r of Fair.describeDraws(currentLog())) {
      const text = r.kind === 'chest'
        ? t('verify.rowChest', { k: r.kindIndex, item: itemName(r.label), prob: probText(r.w, r.W) })
        : t('verify.rowLevel', { k: r.kindIndex, step: r.step, item: itemName(r.label), prob: probText(r.w, r.W) });
      const li = el('li', null, text);
      if (r.chosen) li.append(el('span', 'chosen', t('verify.chosen')));
      if (tamper && r.entry === tamper.entry && r.step === tamper.step + 1) {
        li.classList.add('tampered');
        li.prepend(el('span', null, t('verify.tampered') + '  '));
      }
      ol.append(li);
    }
  }

  function errorText(fe) {
    const q = {
      entry: fe.entry != null ? fe.entry + 1 : '',
      n: fe.n, category: fe.category, expected: fe.expected, actual: fe.actual,
      item: fe.label ? itemName(fe.label) : fe.id || '',
    };
    if (fe.reason === 'commitment') {
      q.expected = short(fe.expected);
      q.actual = short(fe.actual);
    }
    // Draw numbers count from 0 inside the check; players read "draw 1" for the first.
    if (fe.reason === 'draw-number') {
      q.expected = fe.expected + 1;
      q.actual = typeof fe.actual === 'number' ? fe.actual + 1 : String(fe.actual);
    }
    if (fe.reason === 'tool-count') q.tool = TOOL_MARK[fe.tool] || String(fe.tool);
    if (fe.reason === 'pick') {
      q.n = fe.n + 1;
      q.expected = itemName(fe.expectedLabel);
      q.actual = fe.actualLabel ? itemName(fe.actualLabel) : String(fe.actual);
    }
    return t('verify.err.' + fe.reason, q);
  }

  function runVerify() {
    if (!proof) return;
    // The whole-run check: seed against the commitment fixed before the run, every
    // draw, the draw total, and a replay of every level-up pool from the hero's start.
    const res = Core.verifyRun({
      commitment: proof.commitment, serverSeed: proof.serverSeed, playerSeed: proof.playerSeed,
      heroId: proof.heroId, draws: proof.draws, log: currentLog(), skills: proof.skills,
    });
    const box = $('verifyResult');
    box.textContent = '';
    if (res.ok) {
      box.className = 'verify-result pass';
      box.append(el('div', 'big', t('verify.ok', { n: res.checked })));
    } else {
      box.className = 'verify-result fail';
      box.append(el('div', 'big', t('verify.fail', { msg: errorText(res.firstError) })));
    }
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fall back below */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  // ------------------------------------------------------------ the save (this browser; the cloud keeps a copy when signed in)

  function loadSave() {
    if (!STORE_OK) { // storage blocked: the save made at the start of this visit is the only one
      if (!save) save = Save.fresh();
      return save;
    }
    const raw = storageGet(SAVE_KEY);
    const r = Save.parseStored(raw);
    if (r.problem === 'broken') storageSet(SAVE_KEY + '.broken', raw); // kept aside, never thrown away
    saveLocked = r.problem === 'newer';
    save = r.save;
    if (!saveLocked && r.problem === null && raw) {
      // A character with no name (a file put back by hand) gets a default one, written at once.
      if (Save.nameMissing(save, namePool()) > 0) writeSave();
    }
    return save;
  }

  function writeSave() {
    if (saveLocked) return false;
    if (STORE_OK) storageSet(SAVE_KEY, Save.stringify(save));
    if (cloud) cloud.changed(); // signed in: up to the cloud a moment later
    return true;
  }

  /** Change the save: read it again first (another tab may have changed it), then write it back. */
  function changeSave(fn) {
    loadSave();
    if (saveLocked) return false;
    const changed = !!fn(save);
    if (changed) writeSave();
    return changed;
  }

  function localDay() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /** Skill and stat points waiting to be used: the number on your picture in the corner. */
  function pointsWaiting() {
    if (!SKILLS_ON || !save || saveLocked) return 0;
    const c = curChar();
    if (!c) return 0;
    const h = Save.treeView(c);
    return (Skills.canLearnAny(c.job, h) ? h.sp : 0) + h.ap;
  }

  // ------------------------------------------------------------ the skill tree panel

  // Every change in the tree and the stats (素質, the row over the tree) is a plan until 確定: a
  // click on a slot or a stat only picks it; ＋, －, 推薦 and 重置 change the plan, and the points
  // left follow it; 確定 writes the plan, 取消 leaves them as they were when it opened. Closed another
  // way with a plan not applied, it asks first (closeByUser). The plan is written into the save as
  // it is then (another tab may have changed it), fitted to the points the character has.
  // { id, job, from: as it opened, h: the plan { sp, skills, ap, put }, n: presses { learn, auto, minus, reset } }
  let plan = null;

  function openSkills() {
    loadSave();
    const c = curChar();
    if (!c) return;
    const now = Save.treeView(c);
    const copy = () => ({ sp: now.sp, skills: Object.assign({}, now.skills), ap: now.ap, put: Skills.cleanAttrs(now.put) });
    plan = { id: c.id, job: c.job, from: copy(), h: copy(), n: { learn: 0, auto: 0, minus: 0, reset: 0 } };
    const nodes = Skills.tree(c.job);
    const first = nodes.find((nd) => Skills.learnBlock(c.job, plan.h, nd.slot) === null);
    selSlot = (first || nodes[0] || {}).slot || null;
    selAttr = !first && plan.h.ap > 0 ? Skills.attrOf(c.job) : null; // only stat points wait: its own stat first
    grown = null;
    renderSkills();
  }

  /** The plan is not the tree and stats it started from. */
  function planDirty() {
    return !!plan && (!Skills.sameLevels(plan.h.skills, plan.from.skills) || !Skills.sameLevels(plan.h.put, plan.from.put));
  }

  /** can: one more level now | max | lock: a slot it needs is not there yet | idle: not now. */
  function nodeState(h, nd) {
    const lv = h.skills[nd.slot] || 0;
    if (lv >= nd.max) return 'max';
    if (!Skills.needMet(nd, h.skills)) return 'lock';
    return !saveLocked && Skills.learnBlock(plan.job, h, nd.slot) === null ? 'can' : 'idle';
  }

  /**
   * A slot: its picture and name, ＋ when it can take a level, ◆ when full, the big 🔒 (and the
   * slot it needs) until it can, and its level as dots; the bar under the tree says what the picked
   * one does. A level the plan adds is a hollow diamond and a level it takes back a crossed ring, so
   * the plan shows by shape, not by colour alone.
   */
  function nodeEl(h, nd) {
    const id = plan.job, lv = h.skills[nd.slot] || 0, was = plan.from.skills[nd.slot] || 0;
    const st = nodeState(h, nd), name = t(Skills.nameKey(id, nd.slot));
    const on = !selAttr && nd.slot === selSlot;
    const b = el('button', 'node ' + st + (on ? ' sel' : ''));
    b.type = 'button';
    b.dataset.slot = nd.slot;
    b.setAttribute('aria-label', t('pips.aria', { name: name, lv: lv, max: nd.max }));
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    const top = el('span', 'n-top');
    top.append(richEl('span', 'n-icon', picMark(slotCode(id, nd.slot)), 'node'), el('span', 'n-name', name),
      el('span', 'n-mark', st === 'can' ? '＋' : st === 'max' ? '◆' : ''));
    b.append(top);
    if (st === 'lock') {
      // the big 🔒 where ＋ and ◆ go; under it the slot it needs, in its colour, with one dot per
      // level it needs: filled as far as that slot has come
      top.lastChild.append(lockMark());
      const need = nd.need.find((q) => (h.skills[q[0]] || 0) < q[1]);
      const n = richEl('span', 'n-need', picMark(slotCode(id, need[0])) + ' ', 'need');
      n.append(pipsEl('need-dots', Math.min(h.skills[need[0]] || 0, need[1]), need[1]));
      b.append(n);
    } else {
      const bot = el('span', 'n-bot'), dots = el('span', 'dots');
      const from = grown && Object.prototype.hasOwnProperty.call(grown, nd.slot) ? grown[nd.slot] : lv;
      for (let i = 0; i < nd.max; i++) {
        const d = el('i', i < Math.min(lv, was) ? 'on' : i < lv ? 'plan' : i < was ? 'drop' : null);
        if (i >= from && i < lv && !reduceMotion) d.classList.add('new'); // the dot just added
        dots.append(d);
      }
      bot.append(dots); // the dots are the level: no numbers next to them
      b.append(bot);
    }
    b.addEventListener('click', () => pickSlot(nd.slot));
    return b;
  }

  /** A click on a slot only picks it for the bar under the tree: ＋ and － change it. */
  function pickSlot(slot) {
    selSlot = slot;
    selAttr = null;
    grown = null;
    renderSkills();
  }

  /**
   * A stat (素質): the picture of the job that leans on it, its name and its number (its job's
   * start and the points put in), and the plan's change by it (+1, −1) until 確定; ＋ while stat
   * points wait. A click picks it for the bar under the tree, like a slot.
   */
  function attrEl(h, id) {
    const can = !saveLocked && h.ap >= 1, on = selAttr === id;
    const b = el('button', 'attr' + (can ? ' can' : '') + (on ? ' sel' : ''));
    b.type = 'button';
    b.dataset.attr = id;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    const mark = el('span', 'n-mark', can ? '＋' : '');
    mark.setAttribute('aria-hidden', 'true');
    const d = (h.put[id] || 0) - (plan.from.put[id] || 0); // the plan's change, until 確定
    b.append(richEl('span', 'a-icon', picMark(Skills.ATTRS.job[id]), 'node'), el('span', 'a-name', t('attr.' + id)),
      el('span', 'a-n', String(Skills.attrValues(plan.job, h.put)[id])), el('span', 'a-plan', d ? (d > 0 ? '+' : '−') + Math.abs(d) : ''), mark);
    // 12/12: a stat that adds nothing for this job says so on itself, dashed, before a point goes in (block 7 shows other jobs' stats)
    if (!Skills.attrEffect(plan.job, id)) {
      b.classList.add('idle');
      b.append(el('span', 'a-idle', t('attr.idle', { job: t('hero.' + plan.job + '.name') })));
    }
    b.addEventListener('click', () => pickAttr(id));
    return b;
  }

  /**
   * Whether the skill tree and the sheet show a stat to a character of this job: a job's stat shows
   * once the character can be that job. Until block 7 (兼職) a character is only its own job, so only
   * its own stat shows (a Swordsman sees no Agility he could put points in for nothing).
   */
  function attrShown(job, id) {
    return Skills.ATTRS.job[id] === job;
  }

  function pickAttr(id) {
    selAttr = id;
    grown = null;
    renderSkills();
  }

  function renderSkills() {
    if (!SKILLS_ON || !plan) return;
    const id = plan.job, h = plan.h, tier = Skills.TIERS[0];
    setRich($('skillsHero'), picMark(id) + ' ' + t('hero.' + id + '.name'), 'hero');
    $('skillsPoints').textContent = t('skills.points', { n: h.sp }); // the points the plan leaves
    $('attrPoints').textContent = t('attr.points', { n: h.ap });
    $('btnAuto').disabled = saveLocked || (Skills.autoPreview(id, h) === 0 && h.ap < 1);
    $('btnReset').disabled = saveLocked || (Skills.used(id, h.skills, tier.tier) === 0 && Skills.attrSpent(h.put) === 0);
    const row = $('attrRow');
    const back = row.contains(document.activeElement) ? document.activeElement.dataset.attr : null; // keep the focus on it
    row.textContent = '';
    for (const a of Skills.ATTRS.ids) if (attrShown(plan.job, a)) row.append(attrEl(h, a));
    if (back) row.querySelector('[data-attr="' + back + '"]').focus();
    $('btnSkillsOk').disabled = saveLocked;
    $('skillsLocked').classList.toggle('hidden', !saveLocked);
    const used = Skills.used(id, h.skills, tier.tier), full = used >= tier.cap;
    // points left with the first job full: they wait for the second (owner, 12/12: 「為什麼我 22 等的時候有 2 點技能點不能使用」)
    $('spFull').classList.toggle('hidden', !(full && h.sp > 0));
    const title = $('tierTitle');
    title.textContent = (full ? '◆ ' : '') + t('skills.tierTitle', { name: t('skills.tier1'), a: used, b: tier.cap });
    title.classList.toggle('full', full);
    const grid = $('treeGrid');
    const refocus = grid.contains(document.activeElement); // a slot picked from the keyboard keeps the focus
    grid.textContent = '';
    const nodes = Skills.tree(id);
    for (const pos of Skills.layout(id, tier.tier)) {
      const nd = nodes.find((n) => n.slot === pos.slot);
      if (pos.link) {
        const ln = el('span', 'link link-' + pos.link + (Skills.needMet(nd, h.skills) ? '' : ' off'));
        ln.append(el('span', 'tip', '▶'));
        ln.style.gridRow = String(pos.row + 1);
        ln.style.gridColumn = String(pos.col * 2);
        grid.append(ln);
      }
      const b = nodeEl(h, nd);
      b.style.gridRow = String(pos.row + 1);
      b.style.gridColumn = String(pos.col * 2 + 1);
      grid.append(b);
    }
    if (refocus) {
      const n = grid.querySelector('[data-slot="' + selSlot + '"]');
      if (n) n.focus();
    }
    renderDetail(h);
    grown = null;
  }

  /**
   * A sheet row as the plan has it, and after one more (more: changes a copy of the plan's parts; null
   * when ＋ cannot): 寬刃劍傷害 22.9 → 23.7, or just 寬刃劍傷害 23.7.
   */
  function planReal(rowId, more) {
    const c = curChar();
    if (!rowId || !c || !plan) return '';
    const parts = Object.assign(sheetParts(c), { skills: plan.h.skills, attrs: plan.h.put });
    const a = Core.sheet(plan.job, parts).find((r) => r.id === rowId);
    if (!a) return '';
    if (!more) return sheetName(plan.job, a) + ' ' + sheetValue(a);
    const p2 = Object.assign({}, parts);
    more(p2);
    const b = Core.sheet(plan.job, p2).find((r) => r.id === rowId);
    return sheetName(plan.job, a) + ' ' + t('skills.change', { a: sheetValue(a), b: sheetValue(b) });
  }

  /**
   * The bar under the tree: the picked slot's name, what it does now and after one more level,
   * with － and ＋; or the picked stat's: the attack of its job (pictures) and how much the points put
   * in add to it, now and after one more.
   */
  function renderDetail(h) {
    const id = plan.job;
    if (selAttr) {
      const job = Skills.ATTRS.job[selAttr], weapon = (Core.HEROES.find((x) => x.id === job) || Core.HEROES[0]).weapon;
      const pct = (n) => '+' + Math.round(n * Skills.ATTRS.PCT * 100) / 100 + '%', put = h.put[selAttr] || 0;
      setRich($('sdIcon'), picMark(job), 'detail');
      $('sdName').textContent = t('attr.' + selAttr);
      // its own job's stat adds to its attack; another job's counts toward that job's need, and adds
      // nothing until the character has that job (jobs.md 第 11b 塊): the one big 🔒 of what waits,
      // that job's picture and its points out of the need
      if (job === id) {
        setRich($('sdFx'), picMark(weapon) + ' ' + picMark('stat.dmg') + ' ' +
          (h.ap >= 1 ? t('skills.change', { a: pct(put), b: pct(put + 1) }) : pct(put)), 'detail');
      } else {
        setRich($('sdFx'), picMark(job) + ' ' + Skills.attrValues(id, h.put)[selAttr] + '/' + Skills.ATTRS.NEED, 'detail');
        $('sdFx').prepend(lockMark(), ' ');
      }
      // what it comes to on your sheet, now and with one more point (寬刃劍傷害 23.7 → 23.8), or that it adds nothing for this job
      const e = Skills.attrEffect(id, selAttr);
      $('sdReal').textContent = !e ? t('attr.idle', { job: t('hero.' + id + '.name') })
        : planReal(Core.sheetRowOf(id, e.stat), h.ap >= 1 ? (p) => { p.attrs = Object.assign({}, p.attrs, { [selAttr]: (p.attrs[selAttr] || 0) + 1 }); } : null);
      $('btnMinus').disabled = saveLocked || put === 0; // never below its start
      $('btnPlus').textContent = t('skills.plus');
      $('btnPlus').disabled = saveLocked || h.ap < 1;
      setRich($('sdBlock'), '', 'block');
      return;
    }
    const nd = Skills.node(id, selSlot) || Skills.tree(id)[0];
    if (!nd) return;
    selSlot = nd.slot;
    const lv = h.skills[nd.slot] || 0, max = lv >= nd.max;
    const cur = Skills.amountText(nd, lv);
    setRich($('sdIcon'), picMark(slotCode(id, nd.slot)), 'detail');
    $('sdName').textContent = t(Skills.nameKey(id, nd.slot));
    $('sdFx').textContent = t(Skills.effectKey(id, nd.slot), { // its level is the dots on the slot above
      // a job's own skill not learned yet: what its first level does (it has no "0 seconds")
      v: max ? cur : nd.active && lv === 0 ? Skills.amountText(nd, 1) : t('skills.change', { a: cur, b: Skills.amountText(nd, lv + 1) }),
    });
    // and what that comes to on your sheet, now and after one more level (開刃: 寬刃劍傷害 22.9 → 23.7)
    $('sdReal').textContent = planReal(nd.active ? 'move' : Core.sheetRowOf(id, nd.stat),
      Skills.learnBlock(id, h, nd.slot) === null ? (p) => { p.skills = Object.assign({}, p.skills, { [nd.slot]: (p.skills[nd.slot] || 0) + 1 }); } : null);
    const blockers = Skills.unlearnBlockers(id, h.skills, nd.slot);
    $('btnMinus').disabled = saveLocked || lv === 0 || blockers.length > 0;
    const plus = $('btnPlus');
    plus.textContent = t('skills.plus');
    plus.disabled = saveLocked || Skills.learnBlock(id, h, nd.slot) !== null;
    setRich($('sdBlock'), lv > 0 && blockers.length
      ? t('skills.undoFirst', { names: blockers.map((x) => picMark(slotCode(id, x))).join(' ') }) // the slots above it, by their pictures
      : '', 'block');
  }

  /** ＋: one more level of the picked slot, or one more point in the picked stat, in the plan. */
  function planPlus() {
    if (plan && selAttr) {
      if (!Skills.attrUp(plan.h, selAttr)) return;
      plan.n.learn++;
      sfx('learn');
      renderSkills();
      return;
    }
    if (!plan || !selSlot) return;
    const before = plan.h.skills[selSlot] || 0;
    if (!Skills.learn(plan.job, plan.h, selSlot)) return;
    plan.n.learn++;
    sfx('learn'); // a point goes into the plan
    grown = { [selSlot]: before };
    renderSkills();
  }

  /** －: one level less, in the plan (a level from before comes back too). */
  function planMinus() {
    if (plan && selAttr) {
      if (!Skills.attrDown(plan.h, selAttr)) return;
      plan.n.minus++;
      renderSkills();
      return;
    }
    if (!plan || !selSlot) return;
    if (!Skills.unlearn(plan.job, plan.h, selSlot)) return;
    plan.n.minus++;
    grown = null;
    renderSkills();
  }

  /** 推薦: the recommended levels for the points left, and every stat point left into the job's own stat, in the plan. */
  function planAuto() {
    if (!plan) return;
    const before = Object.assign({}, plan.h.skills);
    if (Skills.autoAssign(plan.job, plan.h) + Skills.attrAuto(plan.job, plan.h) === 0) return;
    plan.n.auto++;
    sfx('learn');
    grown = {};
    for (const nd of Skills.tree(plan.job)) grown[nd.slot] = before[nd.slot] || 0;
    renderSkills();
  }

  /** 重置: every level and every stat point back, in the plan. */
  function planReset() {
    if (!plan) return;
    if (Skills.resetAll(plan.job, plan.h) + Skills.attrReset(plan.h) === 0) return;
    plan.n.reset++;
    grown = null;
    renderSkills();
  }

  /** 確定: the plan goes into the save, fitted to the points the character has now, and the tree closes. */
  function applyPlan() {
    const p = plan;
    if (p && planDirty() && !saveLocked) {
      changeSave((sv) => {
        const c = Save.char(sv, p.id);
        if (!c) return false;
        c.skills = Skills.fit(c.job, p.h.skills, Save.points(c));
        c.attrs = Skills.fitAttrs(p.h.put, Save.attrPoints(c));
        sv.stats.learn += p.n.learn;
        sv.stats.auto += p.n.auto;
        sv.stats.minus += p.n.minus;
        sv.stats.reset += p.n.reset;
        Save.noteFull(sv, p.id);
        return true;
      });
    }
    closePanels();
  }

  // ------------------------------------------------------------ ⚙️ 存檔: the save file

  function showRestoreMsg(text, kind) {
    const m = setRich($('restoreMsg'), text, 'msg');
    m.className = 'restore-msg' + (kind ? ' ' + kind : '');
  }

  function openSavePanel() {
    loadSave();
    showRestoreMsg('', '');
    $('btnBackup').disabled = saveLocked; // a newer version's save is not read here, so there is nothing to save
    $('btnRestore').disabled = saveLocked;
    hideLink();
    renderCloud();
    openPanel('saveOv');
  }

  /** 存檔: the save as a file, downloaded. */
  function downloadBackup() {
    loadSave();
    if (saveLocked) return;
    const code = Save.encode(save);
    try {
      const url = URL.createObjectURL(new Blob([code + '\n'], { type: 'text/plain' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'save-' + localDay() + '.txt';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { /* no downloads here */ }
  }

  /** 讀檔: a save file picked; checked first, and loaded over this save after a question when this one has anything in it. */
  async function readSaveFile(file) {
    let text = '';
    try { text = file.size > 2000000 ? '' : await file.text(); } catch (err) { text = ''; }
    const r = Save.decode(text.trim() || '?');
    if (!r.ok) {
      showRestoreMsg(t('save.bad.' + r.reason), 'bad');
      changeSave((sv) => { sv.stats.restoreBad++; return true; });
      return;
    }
    loadSave();
    if (saveLocked) return;
    showRestoreMsg('', '');
    if (Save.known(save).length || save.stats.runs) ask('ask.load', () => restoreBackup(r.save));
    else restoreBackup(r.save);
  }

  function restoreBackup(incoming) {
    loadSave();
    if (saveLocked) return;
    storageSet(SAVE_KEY + '.prev', Save.stringify(save)); // the save it replaces, kept aside
    // 練功 on this clock: the try-out save's minute hours stay there (their experience comes off in the
    // real save) and a day written for the other clock is today, its hours kept (auto.js landed)
    if (Auto.landed(incoming, Date.now(), AUTO_HOUR)) incoming = Save.normalize(incoming); // levels gone: their points come back
    save = Save.restored(save, incoming);
    Save.nameMissing(save, namePool()); // a file from before names
    writeSave();
    showRestoreMsg(t('save.restored'), 'ok');
    saveShown();
  }

  /**
   * After the save was replaced (a file loaded, the cloud's copy taken): on the desk or in the maker,
   * the desk under this panel shows the characters it brought; in the town, you stand there as the
   * character it brought (or the desk opens when closed).
   */
  function saveShown() {
    if ((menu === 'desk' || menu === 'create') && Save.known(save).length) {
      hideScreens();
      menu = 'desk';
      renderDesk();
      show('deskOv');
      gearItems();
    }
    const c = curChar();
    if (lobby && c && lobby.me.heroId !== c.job) {
      lobby.me.heroId = c.job;
      warmPlace = mapPick(c);
      warmFor = warmKey(c, warmPlace);
      warmed = warmedPics = false;
    }
    meSig = '';
  }

  // ------------------------------------------------------------ ⚙️ 存檔: the cloud (cloud.js)

  // Signed in, this browser's save and the cloud's stay one (cloud.js says how and when); signed
  // out, nothing changes. Only with a server (Cloud.SERVER, or ?cloud= on a page from this Mac),
  // storage that works, and never in the try-out slot. How it stands is a shape and a word:
  // ◆ in step, ◐ on its way, △ not reached (or too big to keep, or this browser's storage full), ✕ a later version's save.
  const CLOUD_WORD = { ok: 'cloud.ok', busy: 'cloud.busy', ask: 'cloud.busy', offline: 'cloud.offline', newer: 'save.bad.newer', big: 'cloud.big', full: 'cloud.full' };
  const CLOUD_LOOK = { ok: 'ok', busy: 'busy', ask: 'busy', offline: 'warn', newer: 'bad', big: 'warn', full: 'warn' };
  const CLOUD_WHY = { offline: ['cloud.offline', 'warn'], busy: ['cloud.bad.busy', 'warn'], code: ['cloud.bad.code', 'bad'], unknown: ['cloud.bad.unknown', 'bad'],
    signedIn: ['cloud.already', 'ok'], again: ['cloud.bad.again', 'warn'] };
  // The passkey's name in the phone's or computer's list: the game, and the day it was made.
  const passkeys = window.Cloud ? Cloud.browserKeys(() => ({ site: t('doc.title'), user: t('doc.title') + ' ' + localDay() })) : null;
  let cloudState = 'off';
  let cloudBusy = false; // a button's request on its way: the buttons wait for it
  let picking = null;    // { resolve } while 用哪一份 waits for a pick
  let linkTimer = 0;     // the countdown under the QR code

  function startCloud() {
    const at = SLOT || !STORE_OK || !window.Cloud ? '' : Cloud.serverFor(location);
    const link = window.Cloud ? Cloud.linkIn(location.hash) : null;
    // A link leaves the address bar (and the history) at once, used or not.
    if (/^#link=/.test(location.hash)) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* file: pages */ }
    }
    if (!at) return;
    const utf8 = new TextEncoder();
    const parsed = (text) => Save.parseStored(text || null);
    cloud = Cloud.engine({
      server: at,
      storage: { get: storageGet, set: storageSet, del: storageDel },
      save: {
        read: () => storageGet(SAVE_KEY) || '',
        // Kept only when it reads back (a full storage takes nothing): the engine then agrees on what is really here.
        write: (text) => Cloud.writeLocal({ get: storageGet, set: storageSet }, SAVE_KEY, text, tookCloud),
        keep: (text) => storageSet(SAVE_KEY + '.prev', text), // the one not kept stays here, as 讀檔 does
        aside: (text) => storageSet(SAVE_KEY + '.before-cloud', text), // a save made here, before the cloud's copy replaces it
        empty: (text) => { const r = parsed(text); return r.problem === null && !r.save.chars.length && !r.save.stats.runs; },
        newer: (text) => parsed(text).problem === 'newer',
        broken: (text) => parsed(text).problem === 'broken',
      },
      hash: (text) => Fair.toHex(Fair.sha256(utf8.encode(text))),
      canTake: () => !state, // never during a run: the town settles it
      ask: pickSave,
      status: (st) => { cloudState = st; renderCloud(); },
      keys: passkeys,
      rp: location.hostname,
    });
    show('cloudBox');
    renderCloud();
    const first = cloud.start();
    // A QR code from another device's 新增裝置, once the first look has said whether this browser
    // is still signed in: signed in, it never moves to another account (the panel says so); signed
    // out, only after a question that says when to answer yes (a link anyone could send must not
    // sign this browser into an account it did not choose).
    if (link) {
      first.then(() => {
        if (cloud.signedIn()) {
          openSavePanel();
          showRestoreMsg(t('cloud.already'), 'ok');
        } else {
          ask('ask.link', () => { openSavePanel(); cloudDo(() => cloud.use({ link: link })); }, null, 'ask.link.note');
        }
      });
    }
  }

  /** The cloud's part of the save panel: signed out, the ways in; signed in, how it stands and the ways on. */
  function renderCloud() {
    if (!cloud) return;
    const on = cloud.signedIn();
    $('cloudOut').classList.toggle('hidden', on);
    $('cloudIn').classList.toggle('hidden', !on);
    $('btnCloudDel').classList.toggle('hidden', !on);
    const keysOk = passkeys.supported(); // a browser without passkeys signs in by a short code only
    $('btnCloudNew').classList.toggle('hidden', !keysOk);
    $('btnCloudIn').classList.toggle('hidden', !keysOk);
    if (on) {
      setLine($('cloudState'), t(CLOUD_WORD[cloudState] || 'cloud.busy'));
      $('cloudState').className = 'cloud-state ' + (CLOUD_LOOK[cloudState] || 'busy');
    } else {
      hideLink();
    }
    for (const id of ['btnCloudNew', 'btnCloudIn', 'btnCodeGo', 'btnLink', 'btnCloudOut', 'btnCloudDel']) $(id).disabled = cloudBusy;
  }

  /** A button's request: the buttons wait; then what came of it in the panel's line (nothing when the passkey prompt was closed). */
  async function cloudDo(fn, done) {
    if (cloudBusy || !cloud) return null;
    cloudBusy = true;
    showRestoreMsg('', '');
    renderCloud();
    let r;
    try { r = await fn(); } catch (e) { r = { ok: false, why: 'failed' }; }
    cloudBusy = false;
    renderCloud();
    if (r.ok && done) showRestoreMsg(t(done), 'ok');
    if (!r.ok && r.why !== 'cancel') {
      const [k, kind] = CLOUD_WHY[r.why] || ['cloud.bad.failed', 'bad'];
      showRestoreMsg(t(k), kind);
    }
    return r;
  }

  /** 新增裝置: the link as a QR code (the address with it after #) and its short code, for 10 minutes. */
  function showLink(r) {
    let qr = null;
    try { qr = QR.path(Cloud.linkURL(location, r.link)); } catch (e) { qr = null; } // too long for a code: the short code alone
    $('linkQR').classList.toggle('hidden', !qr);
    if (qr) {
      $('linkQR').setAttribute('viewBox', '0 0 ' + qr.n + ' ' + qr.n);
      $('linkPath').setAttribute('d', qr.d);
    }
    setLine($('linkCode'), r.code);
    show('linkBox');
    const end = Date.now() + Cloud.LINK_MS;
    const left = el('span', null, ''); // the time left, after the watch (as for cooldowns): not a clock's time
    $('linkLeft').replaceChildren(pic('stat.cd', 'line', ''), left);
    const tick = () => {
      const sec = (end - Date.now()) / 1000;
      if (sec <= 0) hideLink();
      else left.textContent = fmtTime(Math.ceil(sec));
    };
    clearInterval(linkTimer);
    linkTimer = setInterval(tick, 1000);
    tick();
  }
  function hideLink() {
    clearInterval(linkTimer);
    linkTimer = 0;
    hide('linkBox');
    $('linkPath').removeAttribute('d');
    setLine($('linkCode'), '');
  }

  /** The cloud's copy, just kept in this browser (Cloud.writeLocal): it is the save now, and the screen shows what it holds. */
  function tookCloud() {
    loadSave();
    if (menu === 'map') showLobby(); // the map was drawn for the save it replaced (the desk opens if the character is gone)
    saveShown();
    if (menu === 'desk' && !Save.known(save).length && !saveLocked) showCreate();
    if (visible('skillsOv')) renderSkills();
    if (visible('bagOv')) renderBag();
    if (visible('statsOv')) renderStats();
  }

  /**
   * Both saves moved on: which to keep. Each side's characters (picture, name, level), its runs, and
   * when it last changed, in numbers only, the date always (two saves that look alike are told apart
   * by it; to the second when both changed in the same minute; this browser's is unknown when it
   * came before signing in). The panel takes the focus, not a card: neither side looks chosen
   * before the player picks.
   */
  function pickSave(here, there, when) {
    return new Promise((resolve) => {
      const a = when && when.here, b = when && when.there;
      const sec = !!a && !!b && whenText(a) === whenText(b);
      fillPick($('pickHere'), here, a ? whenText(a, sec) : '');
      fillPick($('pickCloud'), there, b ? whenText(b, sec) : '');
      picking = { resolve: resolve };
      keys.clear();
      stick = null;
      show('pickOv');
      $('pickOv').querySelector('.keep-panel').focus();
    });
  }
  /** When, in numbers only, as this device writes dates: 12/9 14:05 (or 9/12), with :30 seconds when asked. */
  function whenText(at, sec) {
    const d = new Date(at), two = (n) => String(n).padStart(2, '0');
    let time = '';
    try { time = d.toLocaleTimeString(undefined, sec ? { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' } : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); } catch (e) { time = ''; }
    if (!/^[\d:.]+$/.test(time)) time = two(d.getHours()) + ':' + two(d.getMinutes()) + (sec ? ':' + two(d.getSeconds()) : '');
    let day = '';
    try { day = d.toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }); } catch (e) { day = ''; }
    if (!/^[\d/.\-]+$/.test(day)) day = (d.getMonth() + 1) + '/' + d.getDate();
    return day + ' ' + time;
  }
  function fillPick(box, text, at) {
    const sv = Save.parseStored(text || null).save;
    box.textContent = '';
    if (at) box.append(el('span', 'keep-at', at));
    for (const c of Save.known(sv)) {
      const row = el('span', 'keep-char');
      row.append(pic(c.job, 'hero', ''), el('span', 'keep-name', charName(c)));
      if (Skills.LEVELS) row.append(el('span', 'keep-lv', t('char.lv', { lv: Save.level(c) })));
      box.append(row);
    }
    const runs = el('span', 'keep-runs'); // the gate you go out by, as in 戰績
    runs.append(pic('gate', 'line', t('stats.runs')), el('span', null, t('cloud.runs', { n: fmtNum(sv.stats.runs) })));
    box.append(runs);
  }
  function picked(which) {
    if (!picking) return;
    const p = picking;
    picking = null;
    hide('pickOv');
    p.resolve(which);
  }

  // ------------------------------------------------------------ ⚙️ 戰績: four numbers

  // Each over its picture and a word or two: runs (the gate you go out by), wins (a page written into
  // the book), the longest run and the most defeated in one (as the HUD shows them). The rest of the
  // record stays in the save.
  const STAT_MARK = { 'stats.runs': 'gate', 'stats.wins': 'page', 'stats.best': 'hud.sun', 'stats.most': 'hud.paw' };
  function renderStats() {
    loadSave();
    const box = $('statsBody');
    box.textContent = '';
    for (const r of Save.statsRows(save)) {
      const tile = el('div', 'st-tile'), mark = el('span', 'st-mark'), m = STAT_MARK[r.key];
      mark.append(ART[m] ? pic(m, 'stat') : document.createTextNode(m));
      tile.append(mark, el('span', 'st-num', r.time != null ? fmtTime(r.time) : fmtNum(r.n)), el('span', 'st-label', t(r.key)));
      box.append(tile);
    }
  }

  // ------------------------------------------------------------ ⚙️ 快捷鍵: every key in one place

  // A row: the keys (each way to press it is a group of key faces) and what they do, in a word or
  // two. No other screen shows a key; touch screens have none, so ⚙️ has no 快捷鍵 there.
  const KEY_ROWS = [
    [['key.move', 'key.arrows'], 'keys.move'],
    [['key.enter'], 'keys.ok'],
    [['key.esc', 'key.pause'], 'keys.pause'],
    [['key.skills'], 'menu.skills'],
    [['key.bag'], 'bag.label'],
    [['key.cards'], 'keys.cards'],
    [['key.mute'], 'keys.mute'],
  ];
  // What a row does as a picture, its word read aloud: moving is the boot (the hat's picture too),
  // the bag the one in the corner. 12/6: the boot made room for I (a screen's words only go down).
  const KEY_PIC = { 'keys.move': 'slot.move', 'bag.label': 'hud.bundle' };
  function renderKeys() {
    const body = $('keysBody');
    body.textContent = '';
    for (const [faces, what] of KEY_ROWS) {
      if ((what === 'menu.skills' && !SKILLS_ON) || (what === 'bag.label' && !GEAR_ON) || (what === 'keys.mute' && !sound)) continue;
      const tr = el('tr'), caps = el('td', 'keys-caps');
      for (const k of faces) {
        const group = el('span', 'cap-group');
        for (const face of t(k).split(' ')) group.append(el('kbd', 'key', face));
        caps.append(group);
      }
      const cell = el('td', 'keys-what', KEY_PIC[what] ? null : t(what));
      if (KEY_PIC[what]) cell.append(pic(KEY_PIC[what], 'line', t(what)));
      tr.append(caps, cell);
      body.append(tr);
    }
  }

  // ------------------------------------------------------------ the end: what the run gave the character

  /**
   * Give the run's experience (and the points of the old rule) to its character, turn the sacks
   * its elites and boss left into pieces (items.js: each drawn as it fell, with the run's seal; kept
   * when it ended early too), keep its count of elites that left no sack (even when none fell)
   * and record the run, once per run. loot: what the sacks held, for the end page; records: which of
   * the record's two bests (戰績) the run beat (a first run beats nothing).
   */
  function awardRun(st, outcome) {
    loadSave();
    loot = null;
    records = null;
    bookRun = null;
    if (saveLocked || !runChar) return null;
    const got = Save.award(save, runChar.id, { kills: st.kills, endReason: st.endReason, endTime: st.endTime });
    const was = save.stats;
    if (was.runs > 0) records = { time: Math.floor(st.endTime) > was.bestTime, kills: st.kills > was.mostKills };
    Save.recordRun(save, {
      day: localDay(), char: runChar.id, hero: st.hero.id, stage: st.stage, skills: st.skills, attrs: st.attrs, luck: st.fair.playerSeed, seal: st.fair.commitment,
      end: outcome, time: Math.floor(st.endTime), kills: st.kills, lv: st.player.level, exp: got ? got.exp : 0, sp: got ? got.sp : 0,
    });
    const c = Save.char(save, runChar.id);
    if (c && st.loot) {
      const opened = Items.openSacks({
        commitment: st.fair.commitment, sacks: st.sacks, stage: st.stage || 'beckon', job: c.job, char: c.id,
        run: save.stats.runs, at: localDay(), pity: c.pity, streak: st.loot.streak,
      });
      Items.receive(save, c.id, opened);
      if (opened.items.length) loot = { items: opened.items };
    }
    // the book: who came, who fell, and each charm drawn as its kind first fell (sealed with the run)
    bookRun = Book.applyRun(save, { stage: st.stage, met: st.met, tally: st.tally, draws: st.charmDraws });
    if (c) Items.fillHoles(save, c.id); // a charm that came goes into an empty hole of what you have on (UI-PRINCIPLES 1)
    // you were here: 練功's away time starts after this run (hours already waiting are played in town first)
    if (!Auto.due(save.auto, Date.now(), AUTO_HOUR)) Auto.here(save, Date.now());
    writeSave();
    return got;
  }

  // ------------------------------------------------------------ the loot on the end page: a run's pieces

  // What a piece adds, by its picture (the skill slots' own): attack, health, moving.
  const STAT_PIC = { hand: 'slot.power', body: 'slot.hp', head: 'slot.move' };
  // ...and its word beside the picture (owner, 12/12: a picture alone did not say what it adds), the stat sheet's row it changes
  const STAT_WORD = { hand: 'stat.dmg', body: 'sheet.hp', head: 'sheet.speed' };
  const STAT_ROW = { hand: 'dmg', body: 'hp', head: 'speed' };
  // What a charm in a hole does (items.js CHARMS), by its picture and its word: moving as a hat's
  // boot, health back as the level-up's healing heart, the small shield its own.
  const FX_PIC = { 'player.speed': 'slot.move', 'player.regen': 'stat.heal', 'player.shield': 'hud.shield' };
  /**
   * A charm's effect as it shows: its picture, words and number (跑速 +3%, 回血 2／分, 小盾 3), in the
   * book (which tells a beast's story and what its charm does, plan.md 2.15) and, since the stat sheet
   * (12/12: a picture and a number alone were not read), in the bag's holes too.
   */
  function fxEl(stat, v, where, cls) {
    const box = el('span', cls || 'fx');
    box.append(pic(FX_PIC[stat], where || 'gear', ''), el('span', null, t('fx.' + stat, { v: v })));
    return box;
  }
  /** What a charm's name stands for in this build, or null: only CHARMS' own names (a hand-made save could say 'constructor'). */
  function charmDef(type) { return Object.prototype.hasOwnProperty.call(Items.CHARMS, type) ? Items.CHARMS[type] : null; }
  /** What a beast's charm does in a hole, as fxEl shows it; null for one this build gives no effect. */
  function charmFx(type, where, cls) {
    const f = charmDef(type);
    return f ? fxEl(f.stat, f.v, where, cls) : null;
  }
  /** A charm's effect in words, to read aloud. */
  function charmSay(type) {
    const f = charmDef(type);
    return f ? t('fx.' + f.stat, { v: f.v }) : '';
  }
  /** A piece's holes as small marks (no words): an empty one a dashed ring, a full one its charm's picture. */
  function holesEl(it, where) {
    const n = Items.holeCount(it);
    if (!n) return null;
    const box = el('span', 'holes');
    Items.holesOf(it).forEach((type) => {
      const h = el('span', 'hole' + (type ? ' full' : ''));
      if (type) h.append(charmDef(type) ? pic('charm.' + type, where || 'hole', t('charm.' + type)) : el('span', 'hole-unknown', '？'));
      box.append(h);
    });
    return box;
  }
  // A star per rarity (★ 普通 to ★★★★ 傳說, more is rarer), with the frame's shape and the word: never
  // colour alone (Shawn is red-green colour-blind, and 精良's blue and 稀有's purple look alike to him).
  const RARE_MARK = { 1: '★', 2: '★★', 3: '★★★', 4: '★★★★' };
  /** A piece's rarity as its stars and its word: ★★★ 稀有. */
  function rareEl(it, cls) {
    const box = el('span', cls), stars = el('span', 'stars', RARE_MARK[it.rare]);
    stars.setAttribute('aria-hidden', 'true');
    box.append(stars, el('span', 'rare-word', t('rare.' + it.rare)));
    return box;
  }

  /** When the cards turn over: after the experience bar has filled (the eye goes there first). */
  function lootWait() {
    if (reduceMotion || !spGain || !Skills.LEVELS) return 600;
    return GROW_WAIT + Math.min(2400, 1000 + 400 * Math.max(0, spGain.lv1 - spGain.lv0)) + 350;
  }

  /**
   * What the run dropped, on the end page itself (4c: one page, no window over it): a card per piece,
   * face down first (the sack as it fell: its frame, stars and word), turning over one by one once the
   * experience bar has filled (0.3 s each; face up at once with reduced motion). A card: its rarity as
   * the frame's shape, its stars and its word, the piece by itself, its name, what it adds (▲ more than
   * what it has on now, ▼ less), and 穿上. Every piece is in the bag either way. A run at a place that
   * drops gear where no sack fell says 這局沒掉裝備; a place with no gear of its own says nothing.
   */
  function showLoot(st) {
    hushLoot();
    const has = !!(loot && loot.items.length), none = !!st.loot && st.sacks.length === 0;
    $('lootCards').textContent = '';
    $('endLoot').setAttribute('aria-label', t('loot.label')); // read aloud only: the cards say it
    $('endLoot').classList.toggle('hidden', !has && !none);
    $('lootNone').classList.toggle('hidden', !none);
    if (!has) return;
    const wait = reduceMotion ? 0 : lootWait();
    renderLoot(!reduceMotion, wait);
    // a card sound as each one turns (its front shows from 0.4 s, one every 0.35 s: style.css)
    if (!reduceMotion) lootSounds = loot.items.map((it, i) => setTimeout(() => sfx('pick'), wait + 400 + 350 * i));
  }
  function hushLoot() {
    lootSounds.forEach(clearTimeout);
    lootSounds = [];
    charmSounds.forEach(clearTimeout); // the end row's too
    charmSounds = [];
  }

  /** wait: ms before the first card turns (the experience bar first). */
  function renderLoot(turning, wait) {
    const box = $('lootCards');
    box.textContent = '';
    box.classList.toggle('turning', !!turning);
    box.style.setProperty('--wait', ((wait || 0) / 1000).toFixed(2) + 's');
    const c = runChar && Save.char(save, runChar.id);
    loot.items.forEach((got, i) => {
      const it = save.items.find((x) => x.id === got.id) || got; // the save's own: its holes as they are now
      const b = Items.BASES[it.base], st = Items.statOf(it);
      const card = el('div', 'loot-card r' + it.rare);
      card.style.setProperty('--i', String(i));
      const back = el('div', 'loot-back'); // face down: the sack as it fell, its stars and its rarity's word
      const stars = el('span', 'stars', RARE_MARK[it.rare]);
      stars.setAttribute('aria-hidden', 'true');
      const k = Number(String(it.src && it.src.draw).replace('sack.', ''));
      if (it.src && Number.isInteger(k)) back.append(coinRow(Items.coins(it.src.seal, k, it.rare), false)); // the coins it fell under
      back.append(stars, pic('sack', 'prize', ''), el('span', 'rare-word', t('rare.' + it.rare)));
      const front = el('div', 'loot-front');
      const art = el('span', 'loot-pic');
      art.append(piecePic(it, 'pieceCard'));
      const stat = el('span', 'loot-stat');
      stat.append(pic(STAT_PIC[b.slot], 'gear', ''), el('span', 'stat-word', t(STAT_WORD[b.slot])), ' +' + st.v + (b.slot === 'body' ? '' : '%'));
      const cmp = c ? Items.compare(save, c, it) : 0;
      if (cmp) stat.append(el('span', cmp > 0 ? 'loot-up' : 'loot-down', cmp > 0 ? ' ▲' : ' ▼'));
      front.append(rareEl(it, 'loot-rare'), art, el('span', 'loot-name', t('eq.' + it.base)), stat);
      const holes = holesEl(it, 'hole'); // its holes: a charm goes in on its own once it is on
      if (holes) front.append(holes);
      if (c) {
        const isOn = c.gear[b.slot] === it.id;
        const btn = el('button', 'loot-wear' + (isOn ? ' on' : ''), t(isOn ? 'loot.worn' : 'loot.wear'));
        btn.type = 'button';
        btn.disabled = isOn;
        btn.addEventListener('click', () => wearPiece(it.id));
        front.append(btn);
      }
      card.append(back, front);
      box.append(card);
    });
  }

  /** 穿上: the piece goes on (the one it replaces stays in the bag); every card's ▲ ▼ and button follow. */
  function wearPiece(id) {
    if (!runChar || !changeSave((s) => Items.wear(s, runChar.id, id) && (Items.fillHoles(s, runChar.id), true))) return;
    if (gearChanged()) heroWarm = false; // you look different now: draw you ahead for 再出發
    const focusAt = [...$('lootCards').querySelectorAll('button')].findIndex((b) => b === document.activeElement);
    renderLoot(false, 0);
    const btns = $('lootCards').querySelectorAll('button');
    (btns[focusAt] || $('btnAgain')).focus();
  }

  // ------------------------------------------------------------ the library's book (book.js, plan.md 2.11)

  // Each beast's cell as far as the book has it (列子: 見, 名, 記), told apart by its line and what
  // it holds, never by colour alone: none a dashed empty cell with ？; met (見) dashed with its
  // shadow; named (名) a solid line, drawn, its name and the old book's line; recorded (記) a double
  // line and its charm in its frame.
  const STEP_CLASS = ['s-none', 's-met', 's-named', 's-recorded'];
  /** A chance as the page shows it: 25%, 16.7%. */
  function pctText(got, total) {
    return Math.round((1000 * got) / total) / 10 + '%';
  }
  /** How soon the sure one comes, counted in draws (a beast draws only in a run that defeats it): 4 抽內必掉, 下一抽必掉. */
  function sureText(o) {
    return t('book.sure', { n: o.sureAfter + 1 - o.miss });
  }
  /** A charm in its rarity's frame (empty until got): the frame, then the charm over it. */
  function charmFrame(type, rare, got, where) {
    const f = el('span', 'charm-frame r' + rare + (got ? ' got' : ''));
    f.append(pic('frame.' + rare, where, ''));
    if (got) f.append(pic('charm.' + type, where, t('charm.' + type)));
    return f;
  }
  /**
   * What a beast drops, said as a bestiary says it (owner, 12/9: the chance and the frame alone
   * were not read): its charm in its rarity's frame (empty until got), the charm's name (？ until
   * the beast is named: the name would give the beast's away), its rarity (stars and word, the
   * frame's colour behind the word), what it does in a hole of gear (跑速 +3%: plan.md 2.9, what you
   * go for), and then 掉落 25% and how soon the sure one comes, or ✓ 拿到了 (a charm is one of a kind:
   * once got it drops no more, so its chance goes).
   */
  function dropEl(c) {
    const o = c.odds, got = c.got > 0;
    const box = el('div', 'bc-drop r' + o.rare + (got ? ' got' : ''));
    const words = el('div', 'bc-words');
    words.append(el('b', 'bc-cname', c.step >= Book.STEP.named ? t('charm.' + c.type) : '？'));
    const line = el('span', 'bc-line');
    line.append(rareEl({ rare: o.rare }, 'bc-rare'));
    if (!got) line.append(el('span', 'bc-pct', t('book.drop', { pct: pctText(o.got, o.total) })));
    words.append(line);
    const fx = charmFx(c.type, 'gear', 'fx bc-fx');
    if (fx) words.append(fx);
    words.append(el('span', 'bc-state', got ? t('book.got') : sureText(o)));
    if (got) { const u = useEl(c.type); if (u) words.append(u); }
    box.append(charmFrame(c.type, o.rare, got, 'charm'), words);
    return box;
  }

  /**
   * A got charm's state for the character you play (owner, 12/12: 「收藏的裡面看不出來每個怪物搜集到分別有什麼
   * 用處」): ● 使用中 in a hole of what it wears (a solid ring), ○ 沒插 in no hole, ○ 裝備沒穿 in a piece it does
   * not wear (dashed): by the shape and the word, never colour alone. Nobody on the desk: nothing.
   */
  function useEl(type) {
    const c = curChar();
    if (!c || !GEAR_ON) return null;
    const on = Items.wornCharms(save, c).includes(type), at = Items.charmAt(save, type);
    return el('span', 'bc-use ' + (on ? 'on' : 'off'), (on ? '● ' : '○ ') + t(on ? 'book.inUse' : at ? 'book.offGear' : 'book.idle'));
  }

  /**
   * The book open at the mountain's page: a cell per beast in the map card's order: the beast, its
   * name and the old book's line, and under them what it drops (dropEl: the chance is public,
   * Fair.CHARM_ODDS). Under the page, what a full page gives every character, in words, with how
   * many are got: stamped once full, faint until then. The odds' rules and the table's name sit
   * behind ⓘ.
   */
  /**
   * The book's pages you can turn to (block 3: a page a place): a place some character on the desk
   * can go to, or one whose beasts the book has met; with nobody on the desk, the first. The page the
   * book is open at is bookPage (a place's id): opening it from the library starts at the place the
   * character went to last (one that never went: its home's first). ◀ ▶ (and ← →) turn it; dots under
   * the name show which of how many.
   */
  function bookPages() {
    return Book.PAGES.filter((P, i) => (i === 0 && !save.chars.length) || save.chars.some((c) => Core.placeState(P.id, c.wins, homeOf(c)) !== 'unwritten') ||
      P.beasts.some((b) => Book.step(save, b) >= Book.STEP.met));
  }
  function turnBook(d) {
    const pages = bookPages(), i = pages.findIndex((P) => P.id === bookPage), j = Math.max(0, Math.min(pages.length - 1, i + d));
    if (j === i) return;
    bookPage = pages[j].id;
    renderBook();
  }
  function renderBook() {
    loadSave();
    const pages = bookPages();
    if (!pages.some((P) => P.id === bookPage)) {
      const c = curChar(), last = !c ? null : save.runs.some((r) => r.char === c.id) ? Save.lastStage(save, c.id) : Core.firstPlace(homeOf(c));
      bookPage = pages.some((P) => P.id === last) ? last : pages[0].id;
    }
    const at = pages.findIndex((P) => P.id === bookPage), P = pages[at];
    const pg = Book.page(save, P.id), S = Book.STEP;
    $('bookPlace').textContent = t('place.' + P.id);
    $('bookOv').dataset.region = regionOfPlace(P.id); // the page's band (pixel art) is its region's
    const prev = $('btnBookPrev'), next = $('btnBookNext'), had = document.activeElement;
    prev.disabled = at === 0;
    next.disabled = at === pages.length - 1;
    // an arrow turned off while it has the focus (Enter or Space on it, to the last page) hands it to
    // the other one: else it falls to the page, and the next Tab leaves the book
    if (had === prev && prev.disabled && !next.disabled) next.focus();
    else if (had === next && next.disabled && !prev.disabled) prev.focus();
    const dots = $('bookDots');
    dots.textContent = pages.map((_, i) => (i === at ? '●' : '○')).join(' ');
    ['btnBookPrev', 'btnBookNext', 'bookDots'].forEach((id) => $(id).classList.toggle('hidden', pages.length < 2));
    const box = $('bookCells');
    box.textContent = '';
    for (const c of pg.cells) {
      const name = c.step >= S.named ? t('enemy.' + c.type) : '？';
      const cell = el('div', 'book-cell ' + STEP_CLASS[c.step] + ' rank-' + c.rank);
      cell.setAttribute('role', 'group');
      cell.setAttribute('aria-label', name + ' ' + t('book.step.' + c.step));
      const art = el('span', 'bc-art');
      art.append(c.step >= S.met ? pic(c.type, 'bookBeast', name) : el('span', 'bc-unknown', '？'));
      const head = el('div', 'bc-head');
      head.append(el('b', 'bc-name', name));
      if (c.rank === 'boss') head.append(el('b', 'mc-bosstag', t('map.boss')));
      cell.append(art, head);
      // named: the old book's line; before that, how far the book has it in words (見過，還沒打倒 its shadow, 還沒見過)
      cell.append(el('p', 'bc-say', t(c.step >= S.named ? 'say.' + c.type : 'book.step.' + c.step)));
      cell.append(dropEl(c));
      box.append(cell);
    }
    const bonus = $('bookBonus'), hp = pg.bonus['player.hp'];
    bonus.textContent = '';
    bonus.classList.toggle('full', pg.full);
    bonus.append(pic('book.seal', 'seal', ''), el('span', 'bb-say', t(pg.full ? 'book.done' : 'book.goal', { hp: hp })), el('span', 'bb-count', pg.recorded + '/' + pg.cells.length));
  }

  /**
   * The end page's row of what the beasts left, under its name (獸身上的東西): a card per kind of
   * beast this run defeated (its one draw), face down first (the beast's head), turning over one by
   * one with the loot's timing once the experience bar has filled. Face up, a card says it in words
   * as the book does (owner, 12/9: pictures, stars and dots alone were not read): the charm in its
   * frame, its name and stars, and ✓ 拿到了 (with 新 and the small book when it is the first: written
   * in now) or 沒掉 and how soon the sure one comes; the beast's head stays in the frame's corner.
   * A page this run filled says what it gives beside the row's name, stamped after the last card.
   */
  function showCharms() {
    const box = $('endCharms'), draws = bookRun ? bookRun.draws : [];
    box.textContent = '';
    box.classList.toggle('hidden', !draws.length);
    if (!draws.length) return;
    const head = el('div', 'end-charms-head'), title = el('b', 'end-charms-title', t('book.endLabel'));
    title.id = 'endCharmsTitle';
    box.setAttribute('aria-labelledby', title.id);
    const lead = el('span', 'end-charms-lead'); // the row's name and the rule its counts go by
    lead.append(title, el('span', 'end-charms-rule', t('book.rule')));
    head.append(lead);
    box.append(head);
    const turning = !reduceMotion, wait = turning ? lootWait() : 0;
    box.classList.toggle('turning', turning);
    box.style.setProperty('--wait', (wait / 1000).toFixed(2) + 's');
    draws.forEach((d, i) => {
      const o = Book.odds(save, d.type);
      const card = el('div', 'charm-card r' + d.rare + (d.got ? ' got' : ' miss') + (d.first ? ' first' : ''));
      card.style.setProperty('--i', String(i));
      const back = el('div', 'cc-back');
      back.setAttribute('aria-hidden', 'true');
      back.append(pic(d.type, 'endBeast', ''));
      const front = el('div', 'cc-front'), art = el('span', 'cc-pic'), who = el('span', 'cc-who');
      who.append(pic(d.type, 'endWho', ''));
      art.append(charmFrame(d.type, d.rare, d.got, 'endCharm'), who);
      const words = el('div', 'cc-words'), name = el('span', 'cc-name');
      name.append(el('b', null, t('charm.' + d.type)), rareEl({ rare: d.rare }, 'cc-rare'));
      words.append(name);
      // none this time: how soon the sure one comes (a beast whose charm the book has draws no more)
      if (d.got) words.append(el('span', 'cc-state', t('book.got')));
      else words.append(el('span', 'cc-state', t('book.miss')), el('span', 'cc-sure', sureText(o)));
      if (d.first) { // in the words' flow, beside ✓: on a narrow card it never covers the name
        const mark = el('span', 'cc-new');
        mark.append(pic('hud.book', 'newMark', ''), t('book.new'));
        words.append(mark);
      }
      front.append(art, words);
      card.append(back, front);
      box.append(card);
    });
    if (bookRun.full) { // beside the row's name: the cards stay three rows at most
      const seal = el('span', 'cc-seal');
      seal.style.setProperty('--i', String(draws.length));
      seal.append(pic('book.seal', 'tool', ''), t('book.done', { hp: Book.PAGE_BONUS['player.hp'] }));
      head.append(seal);
    }
    if (turning) {
      charmSounds = draws.map((d, i) => setTimeout(() => sfx(d.got ? 'pick' : 'tick'), wait + 400 + 350 * i));
      if (bookRun.full) charmSounds.push(setTimeout(() => sfx('learn'), wait + 400 + 350 * draws.length + 200));
    }
  }

  // ------------------------------------------------------------ the stat sheet (素質表)

  // Owner, 12/12, on block 4: 「有沒有一個統一的素質表」「力量增加後看不出差別是什麼」. Every number a character
  // has, its total and what adds to it, from GameCore.sheet (the run's own formulas: the sheet and the
  // run never disagree). The same rows give the bag its numbers, and the skill tree, the bag and the
  // holes their "before → after" (sheetChange).

  /** What adds to a character's numbers, source by source, as a run gets it (auto.js charOpts: skills, stats, gear and the book). */
  function sheetParts(c, sv) {
    const s = sv || save;
    return {
      skills: SKILLS_ON ? c.skills : null, attrs: SKILLS_ON ? c.attrs : null,
      gear: Items.pieceTotals(s, c), charm: Items.charmTotals(s, c), book: Book.bonus(s),
    };
  }
  /** A row's picture: the skill slots' own (the attack's, its range's and its speed's slot; the heart, the boots, the ink catcher), a charm's healing heart and shield. */
  function sheetPic(job, id) {
    if (id === 'dmg' || id === 'area' || id === 'cd') return slotCode(job, { dmg: 'power', area: 'area', cd: 'speed' }[id]);
    if (id === 'move') return slotCode(job, Skills.activeSlot(job));
    return { hp: 'slot.hp', speed: 'slot.move', pickup: 'slot.pickup', regen: FX_PIC['player.regen'], shield: FX_PIC['player.shield'] }[id];
  }
  /** A row's name: 寬刃劍傷害 (the job's own attack), 旋風斬傷害 (its move), 血量. */
  function sheetName(job, r) {
    if (r.id === 'dmg') return t('sheet.dmg', { name: t('name.' + Core.attackOf(job, Core.HEROES.find((h) => h.id === job).weapon)) });
    if (r.id === 'move') return t('sheet.dmg', { name: t(Skills.nameKey(job, r.slot)) });
    return t('sheet.' + r.id);
  }
  /** A number with at most one decimal: 23.7, 16. */
  function oneDec(v) {
    return String(Math.round(v * 10) / 10);
  }
  /** A percent as the tree writes it: +10%, -8%. */
  function pctSigned(v) {
    const r = Math.round(v * 10) / 10;
    return (r < 0 ? '-' : '+') + String(Math.abs(r)) + '%';
  }
  const PCT_ROWS = new Set(['dmg', 'area', 'cd', 'speed', 'pickup']);
  /** What a row comes to, as the sheet shows it: a hit with one decimal, seconds, health, +%, 回血 a minute. */
  function sheetValue(r) {
    if (r.id === 'dmg' || r.id === 'move') return oneDec(r.value);
    if (r.id === 'cd') return t('sheet.sec', { v: String(Math.round(r.value * 100) / 100) });
    if (r.id === 'area' || r.id === 'speed' || r.id === 'pickup') return pctSigned(r.value);
    if (r.id === 'regen') return t('fxn.player.regen', { v: oneDec(r.value) });
    return String(Math.round(r.value));
  }
  /** A source's name: 技能, 力量 (a stat by its own name), 裝備, 插洞, 書頁, 局內卡. */
  function srcName(job, p) {
    return p.src === 'attr' ? t('attr.' + (p.id || Skills.attrOf(job))) : t('sheet.src.' + p.src);
  }
  /**
   * Under a row, what adds to it: where it starts (基礎 16), then each source and what it adds
   * (技能 +20% · 力量 +12% · 裝備 +16%); the move: the attack it is a share of and its clock. With
   * nothing yet, where it would come from, faint: 從插洞來.
   */
  function sheetPartsText(job, r, can) {
    const bits = [];
    if (r.id === 'move') { // a run starts without it and draws it up to its level in the tree: 局內抽到，最多 3 級
      const up = r.cap ? t('sheet.upTo', { n: r.cap }) : '';
      if (!r.lv) return up || t('sheet.can', { list: (can || []).map((src) => srcName(job, { src: src })).join('、') });
      const w = Core.HEROES.find((h) => h.id === job).weapon, nd = Skills.node(job, r.slot);
      bits.push(t('sheet.of', { name: t('name.' + Core.attackOf(job, w)), pct: r.pct }), t(Skills.effectKey(job, r.slot), { v: Skills.amountText(nd, Math.min(r.lv, nd.max)) }));
      if (up) bits.push(up);
      return bits.join(' · ');
    }
    if (!r.parts.length) return t('sheet.can', { list: (can || []).map((src) => srcName(job, { src: src })).join('、') });
    if (r.base != null) bits.push(srcName(job, { src: 'base' }) + ' ' + (r.id === 'cd' ? t('sheet.sec', { v: String(r.base) }) : String(r.base)));
    for (const p of r.parts) {
      const v = PCT_ROWS.has(r.id) ? pctSigned(p.v) : r.id === 'regen' ? t('fxn.player.regen', { v: oneDec(p.v) }) : '+' + oneDec(p.v);
      bits.push(srcName(job, p) + ' ' + v);
    }
    return bits.join(' · ');
  }
  /**
   * One row's number before → after a change, for the bar a change is made in (the skill tree, the bag,
   * a hole): 寬刃劍傷害 23.5 → 23.7. fn changes a copy of the save (items, holes and what is on; never the
   * save); only: '' when it would not change; bare: the numbers alone, where the name is beside them already.
   */
  function sheetChange(c, rowId, fn, only, bare) {
    if (!rowId) return '';
    const s2 = Object.assign({}, save, {
      items: save.items.map((it) => Object.assign({}, it, { holes: Array.isArray(it.holes) ? it.holes.slice() : it.holes })),
      chars: save.chars.map((x) => Object.assign({}, x, { gear: Object.assign({}, x.gear) })),
    });
    const c2 = s2.chars.find((x) => x.id === c.id);
    const a = Core.sheet(c.job, sheetParts(c)).find((r) => r.id === rowId);
    if (!c2 || !fn(s2, c2)) return only ? '' : sheetName(c.job, a) + ' ' + sheetValue(a);
    const b = Core.sheet(c.job, sheetParts(c2, s2)).find((r) => r.id === rowId);
    if (sheetValue(a) === sheetValue(b)) return only ? '' : sheetName(c.job, a) + ' ' + sheetValue(a);
    const d = t('skills.change', { a: sheetValue(a), b: sheetValue(b) });
    return bare ? d : sheetName(c.job, a) + ' ' + d;
  }

  let sheetBack = null; // what had the focus when the sheet opened: it gets it back
  /** The numbers the open sheet shows: a run's now (its cards in), or a run's start (the skill tree's plan while it is open). */
  function sheetNow() {
    if (state) {
      const c = runChar && Save.char(save, runChar.id);
      return { job: state.hero.id, put: c ? c.attrs : {}, rows: Core.sheet(state.hero.id, c ? sheetParts(c) : { skills: state.skills }, state) };
    }
    const c = curChar();
    if (!c) return null;
    const parts = sheetParts(c);
    if (plan && plan.id === c.id && visible('skillsOv')) Object.assign(parts, { skills: plan.h.skills, attrs: plan.h.put });
    return { job: c.job, put: parts.attrs || {}, rows: Core.sheet(c.job, parts) };
  }
  function openSheet() {
    const now = sheetNow();
    if (!now) return;
    sheetBack = document.activeElement;
    renderSheet(now);
    show('sheetOv');
    $('btnSheetClose').focus({ preventScroll: true });
    sfx('panel');
  }
  function closeSheet() {
    if (!visible('sheetOv')) return;
    hide('sheetOv');
    if (sheetBack && document.contains(sheetBack) && sheetBack.getClientRects().length) sheetBack.focus({ preventScroll: true });
    sheetBack = null;
  }
  /**
   * The sheet: the job's picture and 素質表, when its numbers are (出發時 or 這局現在), a row a number
   * (its picture, name and what it comes to; under it what adds to it, or faint where it would come
   * from), then each stat the skill tree shows and what one point of it adds, or that it adds nothing
   * for this job.
   */
  function renderSheet(now) {
    const S = now || sheetNow();
    if (!S) return;
    const job = S.job;
    setRich($('sheetTitle'), picMark(job) + ' ' + t('sheet.title'), 'hero');
    $('sheetWhen').textContent = t(state ? 'sheet.now' : 'sheet.start');
    const can = Core.sheetSources(job, Object.assign(Items.canAdd(job), { book: Object.keys(Book.PAGE_BONUS) }));
    const box = $('sheetRows');
    box.textContent = '';
    for (const r of S.rows) {
      const none = r.id === 'move' ? !r.lv : !r.parts.length;
      const row = el('div', 'sheet-row' + (none ? ' none' : ''));
      row.dataset.row = r.id;
      const name = el('span', 'sr-name');
      name.append(pic(sheetPic(job, r.id), 'gear', ''), el('span', null, sheetName(job, r)));
      if (r.id === 'move') name.append(pipsEl('sr-dots', r.lv, Core.MAX_LEVEL));
      row.append(name, el('b', 'sr-v', sheetValue(r)), el('span', 'sr-parts', sheetPartsText(job, r, can[r.id])));
      box.append(row);
    }
    const attrs = $('sheetAttrs');
    attrs.textContent = '';
    const vals = Skills.attrValues(job, S.put);
    for (const a of Skills.ATTRS.ids) {
      if (!attrShown(job, a)) continue; // the stats the skill tree shows
      const e = Skills.attrEffect(job, a), row = el('div', 'sheet-attr' + (e ? '' : ' idle'));
      const name = el('span', 'sr-name');
      name.append(pic(Skills.ATTRS.job[a], 'gear', ''), el('span', null, t('attr.' + a)));
      // the number starts at the job's own (基礎 10) and only the points put in add (Shawn, 12/12: 「力量增加後看不出差別是什麼」):
      // 基礎 10 · 加了 12 點：寬刃劍傷害 +12%; none put yet, what each would add
      const rowName = e && Core.sheetRowOf(job, e.stat), put = Number(S.put && S.put[a]) || 0;
      const fx = (n) => (e && rowName ? sheetName(job, { id: rowName }) + ' ' + pctSigned(e.pct * n) : '');
      const why = !e ? t('attr.idle', { job: t('hero.' + job + '.name') })
        : srcName(job, { src: 'base' }) + ' ' + (vals[a] - put) + ' · ' + (put ? t('sheet.put', { n: put, fx: fx(put) }) : t('sheet.per', { fx: fx(1) }));
      row.append(name, el('b', 'sr-v', String(vals[a])), el('span', 'sr-parts', why));
      attrs.append(row);
    }
    attrs.classList.toggle('hidden', !attrs.childElementCount);
  }

  // ------------------------------------------------------------ the bag: you and every piece

  // Every piece shows by itself (WorldArt piece.<look>), so a hat reads as a hat; an empty slot,
  // and the start of each of the bag's rows, shows the slot's grey outline: a hat, a shirt, a sword.
  const PART_PIC = { head: 'part.head', body: 'part.body', hand: 'part.hand' };
  /** An empty slot's outline: the hand's is the job's own weapon (a sword, or the Archer's bow). */
  const partPic = (slot, job) => (slot === 'hand' && job === 'lookout' ? 'part.bow' : PART_PIC[slot]);
  function piecePic(it, where) {
    return pic('piece.' + Items.BASES[it.base].look, where, '');
  }

  /** What a piece adds, as shown: +16 (health) or +8%. */
  function pieceV(slot, v) {
    return '+' + v + (slot === 'body' ? '' : '%');
  }
  /**
   * The numbers over you, as a run would start (the stat sheet's own: GameCore.sheet, gear included):
   * a hit of your attack, health and run speed, and a charm's healing and shield once one gives them.
   * Each [picture, number, word] (owner, 12/12: 「只有圖案的話看不出來到底加強了什麼」: each its word);
   * pressed, the whole stat sheet.
   */
  const BAG_WORD = { dmg: 'stat.dmg', hp: 'sheet.hp', speed: 'sheet.speed', regen: 'sheet.regen', shield: 'sheet.shield' };
  function bagNumbers(c) {
    const rows = Core.sheet(c.job, sheetParts(c)), out = [];
    for (const id of ['dmg', 'hp', 'speed', 'regen', 'shield']) {
      const r = rows.find((x) => x.id === id);
      if ((id === 'regen' || id === 'shield') && !(r.value > 0)) continue; // what only a charm gives (plan.md 2.9), once one does
      out.push([sheetPic(c.job, id), sheetValue(r), BAG_WORD[id]]);
    }
    return out;
  }

  /**
   * The bag's rows, top to bottom (Items.bagRows): a row per slot with the pieces this character
   * can put on, the slot's outline at its start; then a row per other job with the pieces only that
   * job can put on, that job's picture at its start ("for your other character").
   */
  function bagRows(c) {
    return Items.bagRows(save, c.job).map((r) => (r.job
      ? { job: r.job, head: r.job, label: t('hero.' + r.job + '.name'), tiles: r.items }
      : { head: partPic(r.slot, c.job), label: t('part.' + r.slot), tiles: r.items }));
  }

  /** The bag opens on its first piece, or on what you have on when it is empty. */
  function openBag() {
    const c = curChar(), on = Items.worn(save, c), rows = bagRows(c);
    const first = (rows.length && rows[0].tiles[0]) || Items.BAG_ORDER.map((s) => on[s]).find(Boolean);
    bagPick = first ? first.id : null;
    $('bagOv').firstElementChild.setAttribute('aria-label', t('bag.label')); // read aloud only: you and the pieces say it
    renderBag();
  }

  /**
   * You in what you have on, the three numbers over you and your three slots beside you (head,
   * body, hand, top to bottom), each with its word under it (帽子 衣服 武器: Shawn could not tell
   * them apart by the pictures alone, 12/6); an empty one shows the slot's grey outline. Every piece
   * nobody has on, in rows (bagRows): yours a row per slot in the same order, each starting with
   * the slot's outline, then other jobs' a row per job, each starting with the job's picture, below
   * a dashed line; the picked one along the bottom.
   */
  function renderBag() {
    const c = curChar();
    if (!c) return;
    const on = Items.worn(save, c), rows = bagRows(c);
    if (bagPick && !save.items.some((it) => it.id === bagPick)) bagPick = null;
    if (holePick && holePick.id !== bagPick) holePick = null;
    bagFigs = [{ cv: $('bagFig'), kind: 'body', still: true, drawn: '', src: () => curChar() || c }];
    const nums = $('bagNums');
    nums.textContent = '';
    for (const [code, text, word] of bagNumbers(c)) {
      const n = el('span', 'bag-num');
      n.append(pic(code, 'stat', ''), el('span', 'bn-word', t(word)), el('b', null, text));
      nums.append(n);
    }
    nums.append(el('span', 'bag-sheet', t('sheet.title') + ' ›')); // the numbers open the stat sheet
    const slots = $('bagSlots');
    slots.textContent = '';
    for (const s of Items.BAG_ORDER) {
      const box = el('div', 'bag-slot');
      if (on[s]) box.append(tileEl(c, on[s]));
      else {
        const empty = el('span', 'bag-tile empty');
        empty.append(pic(partPic(s, c.job), 'piece', ''));
        box.append(empty);
      }
      box.append(el('span', 'slot-word', t('part.' + s)));
      slots.append(box);
    }
    const grid = $('bagGrid');
    grid.textContent = '';
    for (const r of rows) {
      const row = el('div', 'bag-row' + (r.job ? ' job' : '')), tiles = el('div', 'row-tiles');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', r.label);
      const head = el('span', 'row-pic');
      head.append(pic(r.head, 'partRow', ''));
      for (const it of r.tiles) tiles.append(tileEl(c, it));
      row.append(head, tiles);
      grid.append(row);
    }
    grid.classList.toggle('empty', !rows.length);
    if (!rows.length) grid.append(pic('hud.bundle', 'outcome', '')); // nothing in it: the bag, faint
    renderBagPick(c);
  }

  /**
   * A piece as a tile, in its rarity's frame (the loot card's shapes, never colour alone): its stars,
   * its picture, its name and what it adds. When this job cannot wear it, all of it goes grey, the
   * frame dashed, with the big 🔒 on its picture (no glow). Its rarity's word is in the bar along
   * the bottom when it is picked, and read aloud with the rest.
   */
  function tileEl(c, it) {
    const b = Items.BASES[it.base], st = Items.statOf(it), mine = Items.canWear(c.job, it);
    const btn = el('button', 'bag-tile' + (mine ? '' : ' off') + (mine && it.rare === 4 ? ' glow' : ''));
    btn.type = 'button';
    btn.dataset.id = it.id;
    btn.setAttribute('aria-pressed', it.id === bagPick ? 'true' : 'false');
    btn.setAttribute('aria-label', t('bag.aria', { rare: t('rare.' + it.rare), name: t('eq.' + it.base), v: pieceV(b.slot, st.v) }));
    const frame = el('span', 'tile-frame r' + it.rare), stars = el('span', 'tile-stars', RARE_MARK[it.rare]);
    const art = el('span', 'tile-pic');
    art.append(piecePic(it, 'piece'));
    const v = el('span', 'tile-v');
    v.append(pic(STAT_PIC[b.slot], 'tile', ''), el('span', 'stat-word', t(STAT_WORD[b.slot])), pieceV(b.slot, st.v));
    frame.append(stars, art);
    const holes = holesEl(it, 'hole');
    if (holes) frame.append(holes);
    frame.append(el('span', 'tile-name', t('eq.' + it.base)), v);
    if (!mine) art.append(lockMark());
    btn.append(frame);
    btn.addEventListener('click', () => pickPiece(it.id));
    return btn;
  }

  /** A press on a piece picks it for the bar along the bottom: 穿上 there puts it on, 脫下 takes it off. */
  function pickPiece(id) {
    bagPick = id;
    holePick = null;
    document.querySelectorAll('#bagOv .bag-tile[data-id]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === id ? 'true' : 'false'));
    const c = curChar();
    if (c) renderBagPick(c);
  }

  /**
   * The bar along the bottom: the picked piece big, its name, its rarity (stars and word), what it
   * adds against the one on in its slot ("+8% → +12% ▲": ▲ more, ▼ less) and 穿上; what it adds and
   * 脫下 when it is on. When this one cannot wear it, the bar goes grey like its tile, and where
   * 穿上 would be: the big 🔒 and the picture of the job that can.
   */
  function renderBagPick(c) {
    const it = bagPick ? save.items.find((x) => x.id === bagPick) : null;
    $('bagPick').classList.toggle('none', !it); // keeps its room, so nothing moves when one is picked
    if (!it) return;
    const b = Items.BASES[it.base], st = Items.statOf(it), mine = Items.canWear(c.job, it);
    const now = Items.worn(save, c)[b.slot], isOn = !!now && now.id === it.id;
    $('bagPick').classList.toggle('off', !mine);
    $('pickFrame').className = 'tile-frame pick-frame r' + it.rare;
    $('pickGlow').classList.toggle('glow', mine && it.rare === 4);
    $('pickPic').replaceChildren(piecePic(it, 'pieceBig'));
    $('pickText').className = 'pick-text r' + it.rare;
    $('pickName').textContent = t('eq.' + it.base);
    $('pickRare').replaceChildren(rareEl(it, 'pick-rare'));
    const stat = $('pickStat');
    stat.textContent = '';
    stat.append(pic(STAT_PIC[b.slot], 'detail', ''), el('span', 'stat-word', t(STAT_WORD[b.slot])));
    if (mine && !isOn) {
      const cmp = Items.compare(save, c, it), to = el('span', 'pick-to', '→ ' + pieceV(b.slot, st.v)); // the new value and its arrow stay together
      if (cmp) to.append(el('span', cmp > 0 ? 'loot-up' : 'loot-down', cmp > 0 ? ' ▲' : ' ▼'));
      stat.append(' ' + pieceV(b.slot, now ? Items.statOf(now).v : 0) + ' ', to);
    } else {
      stat.append(' ' + pieceV(b.slot, st.v));
    }
    // what the button does to your own number, before you press it (owner, 12/12): 穿上 or 脫下, its holes' charms moving as they would
    $('pickReal').textContent = mine ? sheetChange(c, STAT_ROW[b.slot], (s2) => (isOn ? Items.takeOff(s2, c.id, b.slot) : Items.wear(s2, c.id, it.id)) && (Items.fillHoles(s2, c.id), true)) : '';
    renderPickHoles(c, it, mine);
    const btn = $('btnBagWear'), lock = $('pickLock');
    btn.classList.toggle('hidden', !mine);
    lock.classList.toggle('hidden', mine);
    if (mine) {
      btn.textContent = t(isOn ? 'bag.off' : 'loot.wear');
      btn.classList.toggle('primary', !isOn); // 穿上 leads; 脫下 is the quieter one
      btn.disabled = saveLocked;
    } else {
      lock.replaceChildren(lockMark(), pic(b.job, 'stat', t('hero.' + b.job + '.name')));
    }
  }

  /**
   * The picked piece's holes in the bar (plan.md 2.9; 0 to 2 by its rarity): a full one shows its
   * charm and what it does (跑速 +3%), an empty one a dashed ring with ＋. Pressing one opens the list
   * of your charms over the bar (holePick). Another job's piece: the marks only, nothing to press.
   */
  function renderPickHoles(c, it, mine) {
    const box = $('pickHoles');
    box.textContent = '';
    const holes = Items.holesOf(it);
    box.classList.toggle('hidden', !holes.length);
    const owned = Items.charms(save).length > 0;
    holes.forEach((type, i) => {
      const btn = el('button', 'hole-btn' + (type ? ' full' : ''));
      btn.type = 'button';
      btn.dataset.hole = String(i);
      btn.setAttribute('aria-expanded', holePick && holePick.id === it.id && holePick.i === i ? 'true' : 'false');
      const ring = el('span', 'hole big' + (type ? ' full' : ''));
      if (type) ring.append(charmDef(type) ? pic('charm.' + type, 'holeBig', '') : el('span', 'hole-unknown', '？'));
      else ring.append(el('span', 'hole-plus', '＋'));
      btn.append(ring);
      // what it does in words (跑速 +3%), as the book says it; an empty one says it is empty (12/12: a ring alone was not read)
      const fx = type ? charmFx(type, 'gear', 'fx') : el('span', 'hole-word', t('hole.empty'));
      if (fx) btn.append(fx);
      btn.setAttribute('aria-label', type ? (t('charm.' + type) + ' ' + charmSay(type)).trim() : t('hole.empty'));
      btn.disabled = !mine || saveLocked || (!type && !owned);
      btn.addEventListener('click', () => toggleHolePick(it.id, i));
      box.append(btn);
    });
    renderHolePick(it);
  }

  /** A hole pressed: its list of charms opens over the bar (pressed again, it closes). */
  function toggleHolePick(id, i) {
    holePick = holePick && holePick.id === id && holePick.i === i ? null : { id: id, i: i };
    const c = curChar();
    if (c) renderBagPick(c);
    const first = holePick ? document.querySelector('#holePick button') : document.querySelector('#pickHoles [data-hole="' + i + '"]');
    if (first) first.focus();
  }
  function closeHolePick() {
    const was = holePick;
    holePick = null;
    const c = curChar();
    if (c) renderBagPick(c);
    const back = was && document.querySelector('#pickHoles [data-hole="' + was.i + '"]');
    if (back) back.focus();
  }

  /**
   * The list over the bar for the pressed hole: 拔下 first when it holds one (the charm is as it was),
   * then every charm you have, the rarest first: its picture in its rarity's frame, its name, what it
   * does, and where it is now when it is in a piece (that piece's picture: pressed, it moves here).
   */
  function renderHolePick(it) {
    const box = $('holePick');
    box.textContent = '';
    const open = !!holePick && holePick.id === it.id;
    box.classList.toggle('hidden', !open);
    if (!open) return;
    box.setAttribute('aria-label', t('hole.list'));
    const here = Items.holesOf(it)[holePick.i], c = curChar(), at0 = holePick;
    // the number a charm changes, before → after, when this one goes in (or comes out): only when it changes (the piece is on)
    const change = (type, fn, bare) => (c && charmDef(type) ? sheetChange(c, Core.sheetRowOf(c.job, charmDef(type).stat), fn, true, bare) : '');
    if (here) {
      const out = el('button', 'hole-row out');
      out.type = 'button';
      out.append(el('span', null, t('hole.pull')));
      const d = change(here, (s2) => Items.pull(s2, at0.id, at0.i));
      if (d) out.append(el('span', 'hole-real', d));
      out.addEventListener('click', () => holeDo(null));
      box.append(out);
    }
    const list = Items.charms(save).sort((a, b) => (Fair.CHARM_RARE[b] || 0) - (Fair.CHARM_RARE[a] || 0));
    // charms already in a hole you wear, or in this piece's other hole, are left out: picking one would only move it
    const taken = Items.wornCharms(save, curChar()).concat(Items.holesOf(it).filter(Boolean));
    for (const type of list) {
      if (type === here || taken.indexOf(type) >= 0) continue;
      // its frame and what it does (a picture and a number): what you pick by; its name and where it is are read aloud
      const row = el('button', 'hole-row r' + (Fair.CHARM_RARE[type] || 2));
      row.type = 'button';
      row.dataset.charm = type;
      const words = el('span', 'hole-words');
      words.append(charmFx(type, 'gear', 'fx hole-fx'));
      const put = (s2) => Items.insert(s2, at0.id, at0.i, type);
      // what goes in (its numbers: its effect names them) and, when it takes a charm's place, what that one stops giving
      const d = [change(type, put, true)].concat(here && charmDef(here) && charmDef(here).stat !== charmDef(type).stat ? [change(here, put)] : []).filter(Boolean).join(' · ');
      if (d) words.append(el('span', 'hole-real', d));
      row.append(charmFrame(type, Fair.CHARM_RARE[type] || 2, true, 'holeRow'), words);
      const at = Items.charmAt(save, type);
      if (at) { // in a piece now: that piece's picture
        const w = el('span', 'hole-at');
        w.append(piecePic(at.item, 'tile'));
        row.append(w);
      }
      row.setAttribute('aria-label', [t('charm.' + type), charmSay(type), at ? t('eq.' + at.item.base) : ''].filter(Boolean).join('，'));
      row.addEventListener('click', () => holeDo(type));
      box.append(row);
    }
  }

  /** 插 (type) or 拔下 (null) in the pressed hole; the numbers it changes bump, the list closes. */
  function holeDo(type) {
    const h = holePick, c0 = curChar();
    if (!h || !c0) return;
    const before = bagNumbers(c0).map((x) => x[1]).join('|');
    if (!changeSave((s) => (type ? Items.insert(s, h.id, h.i, type) : Items.pull(s, h.id, h.i)))) return;
    holePick = null;
    renderBag();
    const c = curChar(), after = c ? bagNumbers(c).map((x) => x[1]) : [];
    if (!reduceMotion && after.join('|') !== before) [...$('bagNums').children].forEach((n) => n.classList.add('bump'));
    const back = document.querySelector('#pickHoles [data-hole="' + h.i + '"]');
    if (back) back.focus();
    sfx(type ? 'pick' : 'tick');
  }

  /**
   * 穿上 or 脫下 for the picked piece: it goes on (the one it replaces goes into the bag) or back
   * into the bag; a number it changed bumps, and the focus follows the piece to where it is now.
   * Either way the empty holes of what you have on take the charms that do nothing now
   * (Items.fillHoles): a piece you put on takes over the charms of the one it replaced.
   */
  function bagWear() {
    const id = bagPick, c0 = curChar(), it = id && save.items.find((x) => x.id === id);
    if (!it || !c0) return;
    const slot = Items.BASES[it.base].slot, off = c0.gear[slot] === id;
    const before = bagNumbers(c0).map((x) => x[1]);
    if (!changeSave((s) => (off ? Items.takeOff(s, curId, slot) : Items.wear(s, curId, id)) && (Items.fillHoles(s, curId), true))) return;
    gearChanged();
    renderBag();
    const c = curChar(), after = c ? bagNumbers(c).map((x) => x[1]) : before;
    if (!reduceMotion) [...$('bagNums').children].forEach((n, i) => n.classList.toggle('bump', before[i] !== after[i]));
    drawFigs(0, bagFigs);
    const tile = document.querySelector((off ? '#bagGrid' : '#bagSlots') + ' [data-id="' + id + '"]');
    if (tile) tile.focus();
  }

  /**
   * What the run gave the character. Levels on: its level and a big bar of how far to the next
   * one, filling while "+N 經驗值" counts up (looks only, about a second, growth.md); each level it
   * passes, the number jumps to the new level and a big 升級！ shows. Reduced motion: the end at once.
   * Levels off: the points by the old rule, "技能點 +3（⏱ +1　🐋 +2）", just "技能點 +n" when the bank
   * cap took some, nothing when none came.
   */
  const GROW_WAIT = 400; // ms after the end screen opens, so the eye is there first
  let growSeq = 0;
  function gainLine() {
    growSeq++;
    const line = $('spLine');
    line.textContent = '';
    hide('spLine');
    hide('lvBox');
    if (!spGain) return;
    if (Skills.LEVELS) {
      const c = runChar && Save.char(save, runChar.id);
      if (c) growExp(c.exp - spGain.exp, spGain.exp);
      return;
    }
    if (spGain.sp <= 0) return;
    const p = spGain.pts;
    line.append(el('span', 'sp-main', t('end.sp', { n: spGain.sp })));
    if (spGain.sp === p.total) {
      line.append(richEl('span', 'sp-why', p.boss ? t('end.spBoth', { a: p.survive, b: p.boss, boss: picMark(Core.STAGES[knownPlace(state && state.stage)].boss) }) : t('end.spOne', { a: p.survive }), 'why'));
    }
    show('spLine');
  }

  function growExp(from, gain) {
    const seq = growSeq, num = $('lvNum'), fill = $('lvBar').firstElementChild, up = $('lvUp');
    let lvShown = Skills.levelOf(from);
    const paint = (e, n) => {
      const lv = Skills.levelOf(e);
      num.textContent = t('char.lv', { lv: lv });
      fill.style.width = (Skills.levelFrac(e) * 100).toFixed(1) + '%';
      $('lvGain').textContent = t('end.exp', { n: fmtNum(n) });
      if (lv > lvShown) {
        lvShown = lv;
        num.classList.add('up');
        num.classList.remove('bump');
        void num.offsetWidth; // so the jump plays again for each level
        num.classList.add('bump');
        show('lvUp');
      }
    };
    num.classList.remove('up', 'bump');
    hide('lvUp');
    show('lvBox');
    paint(from, 0);
    if (reduceMotion || gain <= 0) {
      paint(from + gain, gain);
      return;
    }
    const ms = Math.min(2400, 1000 + 400 * (Skills.levelOf(from + gain) - Skills.levelOf(from)));
    let t0 = 0;
    const step = (now) => {
      if (seq !== growSeq) return;
      if (!t0) t0 = now;
      const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3); // fast, then settling
      paint(from + gain * e, Math.round(gain * e));
      if (k < 1) requestAnimationFrame(step);
    };
    setTimeout(() => { if (seq === growSeq) requestAnimationFrame(step); }, GROW_WAIT);
  }

  /** Levels off, looks only, 0.3 s: the points fly into the button back to town, where the tree is. */
  function flySp() {
    flyTimer = null;
    const from = document.querySelector('#spLine .sp-main');
    if (!from || !visible('endOv') || reduceMotion) return;
    const a = from.getBoundingClientRect(), b = $('btnLobby').getBoundingClientRect();
    const f = el('span', 'sp-fly', from.textContent);
    f.style.left = a.left + 'px';
    f.style.top = a.top + 'px';
    document.body.append(f);
    f.getBoundingClientRect(); // start the move from here
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    f.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(0.6)';
    f.style.opacity = '0.15';
    setTimeout(() => f.remove(), 320);
  }

  function stopFly() {
    clearTimeout(flyTimer);
    flyTimer = null;
    document.querySelectorAll('.sp-fly').forEach((n) => n.remove());
  }

  // ------------------------------------------------------------ input and buttons

  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA';
    // ⚙️, its items and the language buttons: Enter works them, never the screen under them
    const corner = !!(e.target && e.target.closest && e.target.closest('#langBox'));
    // Every key here is listed once, in ⚙️ 快捷鍵 (KEY_ROWS); no screen shows one.
    if (sound && e.code === 'KeyM' && !typing && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      toggleMute(); // anywhere, panels and a paused run too
      return;
    }
    if (visible('sheetOv')) { // the stat sheet, over the bag, the skill tree or the pause: Esc closes it, and only it
      if (e.code === 'Escape') {
        e.preventDefault();
        closeSheet();
      }
      return;
    }
    if (panelOpen()) {
      if (visible('pickOv')) return; // the two saves wait for a pick: no key closes it
      if (visible('awayOv')) { // 練功's card: Enter or Esc takes it once its runs have ended
        if (e.code === 'Escape' || e.key === 'Enter') { e.preventDefault(); takeAway(); }
        return;
      }
      if (!typing && visible('bookOv') && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
        e.preventDefault();
        turnBook(e.code === 'ArrowLeft' ? -1 : 1); // the book's pages
        return;
      }
      if (e.code === 'Escape' || (!typing && !visible('askOv') &&
          ((e.code === 'KeyK' && visible('skillsOv')) || (GEAR_ON && e.code === 'KeyI' && !e.repeat && visible('bagOv'))))) {
        e.preventDefault();
        closeByUser(); // K closes the skill tree it opened, I the bag
      }
      return;
    }
    if (e.code === 'Escape' && $('gearMenu').open) {
      e.preventDefault();
      closeGear();
      return;
    }
    if (menu) {
      if (!typing) menuKey(e, tag, corner);
      else if (menu === 'create' && e.key === 'Enter' && e.target.id === 'makeName' && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault(); // Enter in the name makes the character (not while a Chinese word is still being typed)
        makeNow();
      }
      return;
    }
    if (!typing && MOVE_CODES.has(e.code)) {
      keys.add(e.code);
      if (!state || state.phase === 'play') e.preventDefault();
    }
    if (!state) {
      if (!lobby || typing) return;
      if (e.key === 'Enter' && tag !== 'BUTTON' && !corner) {
        e.preventDefault();
        openMap();
        return;
      }
      if (e.code === 'KeyK' && SKILLS_ON) {
        e.preventDefault();
        openPanel('skillsOv');
      }
      if (GEAR_ON && e.code === 'KeyI' && !e.repeat) {
        e.preventDefault();
        openPanel('bagOv');
      }
      return; // another character is chosen from ⚙️, after a question: no key leaves the town
    }
    if (state.phase === 'play') {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        setPaused(!paused);
      }
    } else if (state.phase === 'levelup') {
      const m = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
      if (m) {
        e.preventDefault();
        chooseCard(+m[1] - 1); // with 🚫 or 📌 pressed, that card gets it
      } else if (e.code === 'Escape' && toolArmed) {
        e.preventDefault();
        toolArmed = null;
        renderTools(state.offer);
      }
    } else if (state.phase === 'chest') {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
        e.preventDefault();
        claimChest();
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  /**
   * Keys on the desk: Enter steps in as the character played last (a focused map or 🗑 does its
   * own thing). In the maker: Enter makes the character (in the name too), Esc goes back to the
   * desk, 1 to 4 pick a job.
   */
  function menuKey(e, tag, corner) {
    if (menu === 'map') {
      PlaceMap.key(e);
    } else if (menu === 'desk') {
      if (e.key === 'Enter' && tag !== 'BUTTON' && !corner) {
        const list = Save.known(save), c = list.find((x) => x.id === curId) || list[0];
        if (c) {
          e.preventDefault();
          enterChar(c.id);
        }
      } else if (e.code === 'Escape') {
        disarm();
      }
    } else if (menu === 'create') {
      if (e.key === 'Enter' && !corner && !(e.target && e.target.id === 'btnMakeBack')) {
        e.preventDefault();
        makeNow();
      } else if (e.code === 'Escape' && Save.known(save).length) {
        e.preventDefault();
        showDesk();
      } else {
        const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
        if (m && MAKER_JOBS[+m[1] - 1]) pickJob(MAKER_JOBS[+m[1] - 1]);
      }
    }
  }

  function canSteer() {
    return state ? state.phase === 'play' && !paused : !!lobby && !menu && !panelOpen();
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!canSteer() || stick) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, far: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (stick && e.pointerId === stick.id) {
      stick.x = e.clientX;
      stick.y = e.clientY;
      if (Math.hypot(stick.x - stick.x0, stick.y - stick.y0) > 10) stick.far = true;
      e.preventDefault();
      return;
    }
    if (!state && lobby && e.pointerType === 'mouse') {
      const s = lobbySpotAtScreen(e.clientX, e.clientY);
      hoverId = actionable(s) ? s.id : null;
      canvas.style.cursor = hoverId ? 'pointer' : '';
    }
  });
  // In the plaza a press that barely moved is a tap on whatever is under it.
  const endStick = (e) => {
    if (!stick || e.pointerId !== stick.id) return;
    const tap = !stick.far && e.type === 'pointerup';
    stick = null;
    if (tap && !state && lobby && !panelOpen()) actOn(lobbySpotAtScreen(e.clientX, e.clientY));
  };
  canvas.addEventListener('pointerup', endStick);
  canvas.addEventListener('pointercancel', endStick);
  window.addEventListener('blur', () => {
    keys.clear();
    stick = null;
    if (state && state.phase === 'play' && !paused) setPaused(true);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state && state.phase === 'play' && !paused) setPaused(true);
    if (!document.hidden && cloud) cloud.poke();
    if (!document.hidden) checkAway();
  });
  window.addEventListener('online', () => { if (cloud) cloud.poke(); });
  window.addEventListener('resize', () => {
    resize();
    bookAt = null; // the book moved with the screen
    // Resizing clears the canvas: draw again at once instead of waiting for the next frame.
    try { render(lastNow / 1000); } catch (err) { console.error(err); }
  });

  // A press beside a window closes it the way Esc does; beside the question, the question goes.
  PANELS.concat(['askOv']).forEach((id) => $(id).addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeByUser();
  }));
  // The stat sheet: from the numbers over you in the bag, the skill tree's head and the pause; a press beside it closes it.
  $('bagNums').addEventListener('click', openSheet);
  $('btnSheetSkills').addEventListener('click', openSheet);
  $('btnSheetRun').addEventListener('click', openSheet);
  $('btnSheetClose').addEventListener('click', closeSheet);
  $('sheetOv').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSheet(); });
  $('btnAskYes').addEventListener('click', () => answerAsk(true));
  $('btnAwayTake').addEventListener('click', takeAway);
  $('btnAskNo').addEventListener('click', () => answerAsk(false));
  $('btnClaim').addEventListener('click', claimChest);
  $('btnResume').addEventListener('click', () => setPaused(false));
  $('btnPause').addEventListener('click', () => setPaused(true));
  $('btnGiveUp').addEventListener('click', () => {
    if (!state) return;
    paused = false;
    hide('pauseOv');
    Core.surrender(state);
    syncPhase();
  });
  $('btnAgain').addEventListener('click', () => { if (heroWarm !== true) warmHero(50); startRun(state ? state.stage : 'beckon'); }); // the same place again
  $('btnLobby').addEventListener('click', () => showLobby());
  $('btnVerify').addEventListener('click', runVerify);
  // You in the corner open your skills (with the tree's switch off, it only shows you).
  if (SKILLS_ON) $('btnSkills').addEventListener('click', () => openPanel('skillsOv'));
  else $('btnSkills').disabled = true;
  $('btnBag').addEventListener('click', () => openPanel('bagOv')); // the bag beside you
  $('btnBag').classList.toggle('hidden', !GEAR_ON); // no gear yet: no bag
  $('btnBagWear').addEventListener('click', bagWear);
  $('btnMake').addEventListener('click', makeNow);
  $('btnMakeBack').addEventListener('click', showDesk);
  $('makeName').addEventListener('input', (e) => {
    if (make) make.named = true;
    if (!e.isComposing) keepNameChars(e.target); // a Chinese word still being typed is left alone until it is in
  });
  $('makeName').addEventListener('compositionend', (e) => keepNameChars(e.target));
  // A press anywhere but the waiting 🗑 lets it go.
  document.addEventListener('click', (e) => {
    if (armed && !(e.target && e.target.closest && e.target.closest('.map-del.armed'))) disarm();
  });

  // The skill tree: a plan until 確定.
  $('btnPlus').addEventListener('click', planPlus);
  $('btnMinus').addEventListener('click', planMinus);
  $('btnAuto').addEventListener('click', planAuto);
  $('btnReset').addEventListener('click', planReset);
  $('btnSkillsCancel').addEventListener('click', closePanels);
  $('btnSkillsOk').addEventListener('click', applyPlan);

  // ⚙️: 選擇角色 (after a question), 存檔, 戰績, 快捷鍵, 語言.
  $('btnCharsOpen').addEventListener('click', () => {
    closeGear();
    ask('ask.chars', showDesk);
  });
  $('btnSaveOpen').addEventListener('click', openSavePanel);
  $('btnStatsOpen').addEventListener('click', () => openPanel('statsOv'));
  $('btnKeysOpen').addEventListener('click', () => openPanel('keysOv'));
  $('btnLangOpen').addEventListener('click', () => showLangs($('langSwitch').classList.contains('hidden')));
  document.querySelectorAll('#langSwitch button').forEach((b) => b.addEventListener('click', () => {
    setLang(b.dataset.lang);
    closeGear();
  }));
  $('gearMenu').addEventListener('toggle', () => { if (!$('gearMenu').open) showLangs(false); });
  document.addEventListener('click', (e) => {
    if ($('gearMenu').open && !$('gearMenu').contains(e.target)) closeGear();
  });
  ['btnSaveClose', 'btnStatsClose', 'btnKeysClose', 'btnBagClose', 'btnBookClose'].forEach((id) => $(id).addEventListener('click', closePanels));
  $('btnBookPrev').addEventListener('click', () => turnBook(-1));
  $('btnBookNext').addEventListener('click', () => turnBook(1));
  $('btnBackup').addEventListener('click', downloadBackup);
  // The cloud: 建立帳號, 登入, a short code, 新增裝置, 登出, 🗑 behind ⓘ (after a question); the pick.
  $('btnCloudNew').addEventListener('click', () => cloudDo(() => cloud.register()));
  $('btnCloudIn').addEventListener('click', () => cloudDo(() => cloud.login()));
  $('codeIn').addEventListener('input', (e) => { // as the other device shows it: NY8F-6R4E, however it is typed
    if (e.isComposing) return;
    const raw = $('codeIn').value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 8);
    const v = raw.length > 4 ? raw.slice(0, 4) + '-' + raw.slice(4) : raw;
    if (v !== $('codeIn').value) $('codeIn').value = v;
  });
  $('codeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const c = Cloud.code($('codeIn').value);
    if (!c) {
      showRestoreMsg(t('cloud.bad.code'), 'bad');
      return;
    }
    cloudDo(() => cloud.use({ code: c })).then((r) => { if (r && r.ok) $('codeIn').value = ''; });
  });
  $('btnLink').addEventListener('click', () => cloudDo(async () => {
    const r = await cloud.newLink();
    if (r.ok) showLink(r);
    return r;
  }));
  $('btnCloudOut').addEventListener('click', () => cloudDo(() => cloud.logout()));
  $('btnCloudDel').addEventListener('click', () => ask('ask.wipe', () => cloudDo(() => cloud.deleteAll(), 'cloud.deleted')));
  $('btnPickHere').addEventListener('click', () => picked('here'));
  $('btnPickCloud').addEventListener('click', () => picked('cloud'));
  $('btnRestore').addEventListener('click', () => {
    $('fileIn').value = '';
    $('fileIn').click();
  });
  $('fileIn').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) readSaveFile(file);
  });
  // Another tab changed the save: show what it wrote (a character gone from the plaza: see frame).
  window.addEventListener('storage', (e) => {
    if (cloud && (e.key === null || e.key === Cloud.STATE_KEY)) cloud.reload(); // another tab signed in or out
    if (e.key !== null && e.key !== SAVE_KEY) return;
    loadSave();
    if (menu === 'desk') {
      if (Save.known(save).length || saveLocked) renderDesk();
      else showCreate();
    }
    if (visible('skillsOv')) renderSkills();
    if (visible('bagOv')) renderBag();
    if (visible('statsOv')) renderStats();
    if (visible('sheetOv')) renderSheet();
  });
  $('tamperToggle').addEventListener('change', (e) => {
    if (!proof) return;
    tamper = e.target.checked ? makeTamper(proof.log) : null;
    if (e.target.checked && !tamper) {
      e.target.checked = false;
      $('tamperNote').textContent = t('verify.noDraws');
      return;
    }
    $('tamperNote').textContent = '';
    renderDrawList();
    runVerify();
  });
  $('btnProof').addEventListener('click', async () => {
    if (!proof) return;
    // Always the genuine log, even while the tamper demo is switched on.
    const data = JSON.stringify(Object.assign({
      commitment: proof.commitment, serverSeed: proof.serverSeed, playerSeed: proof.playerSeed,
      heroId: proof.heroId,
    }, proof.skills ? { skills: proof.skills } : {}, {
      draws: proof.draws, publicWeights: Fair.PUBLIC_WEIGHTS, log: proof.log,
    }), null, 2);
    const ok = await copyText(data);
    $('proofMsg').textContent = ok ? t('share.copied') : t('share.copyFail');
  });

  // ------------------------------------------------------------ boot

  resize();
  loadSave();
  applyLang();
  showDesk();
  if (SLOT) show('slotTag');
  startCloud();
  requestAnimationFrame((now) => {
    lastNow = now;
    requestAnimationFrame(frame);
  });

  // Test hook for the local harness only. On the published page it would hand the
  // console the unrevealed server seed in the middle of a run.
  if (location.protocol === 'file:') {
    window.__game = {
      get state() { return state; },
      get lobby() { return lobby; },
      get save() { return save; },
      get char() { return curChar(); },
      get screen() { return state ? 'run' : menu || (lobby ? 'plaza' : ''); }, // desk, create, plaza, map or run
      get make() { return make; },
      get boxes() { return drawnBoxes.slice(); }, // plaza labels drawn last frame, CSS pixels
      get map() { return PlaceMap ? PlaceMap.view() : null; }, // the open map: the chosen place, each place's state and middle
      screenOf: (x, y) => (lobby && !state ? toScreen(lobbyView(), x, y) : null), // plaza world point to CSS pixels
      Core: Core, Fair: Fair, Lobby: Lobby, Skills: Skills, Save: Save, Stage: Stage,
    };
  }
})();
