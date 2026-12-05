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
  // The skill tree's switch lives in skills.js. Off: no Skills button and runs ignore skills; the
  // characters, their levels and the save stay. The levels switch (Skills.LEVELS) is read by save.js.
  const SKILLS_ON = !!Skills.ON;
  // The opening (world-full.md): five pictures that play once when a character is made, before it
  // steps into Fog Harbor; any key or a tap skips them. Off: a new character goes straight to Fog
  // Harbor, as before (the pictures are in world-art.js, the one line is #openLine).
  const OPENING_ON = true;
  const DT = Core.DT;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ------------------------------------------------------------ storage and language

  // The keys keep the game's first name, so choices made before 12/6 still load.
  const LANG_KEY = 'trending-defense.lang.v0';
  const HERO_KEY = 'trending-defense.hero.v1';  // the job picked last in the character maker
  const CHAR_KEY = 'trending-defense.char.v1';  // the character played last (Enter on the desk)
  const SEEN_KEY = 'trending-defense.seen.v1';  // set once you have moved: no more controls hint

  function storageGet(k) {
    try { return window.localStorage.getItem(k); } catch (e) { return null; }
  }
  function storageSet(k, v) {
    try { window.localStorage.setItem(k, v); } catch (e) { /* storage blocked: the game still works */ }
  }
  // Storage blocked (some private windows): the save lives in memory for this visit.
  const STORE_OK = (() => {
    try {
      window.localStorage.setItem('trending-defense.probe', '1');
      window.localStorage.removeItem('trending-defense.probe');
      return true;
    } catch (e) {
      return false;
    }
  })();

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
   * label keys from the log: "star#2" (level-up item) or "bomb" (crate prize). An item's level is
   * dots, as everywhere in a run: only a character's level says "Lv".
   */
  function itemName(label) {
    if (label === 'heal30') return t('item.heal30', { pct: Math.round(Core.HEAL_FALLBACK * 100) });
    const m = /^([a-z]+)#(\d+)$/.exec(label || '');
    if (m) return t('name.' + m[1]) + ' ' + pipText(+m[2], Core.MAX_LEVEL);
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
    disarmReset(); // its label comes back in the new language below
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant-TW' : 'en';
    document.title = t('doc.title');
    document.querySelectorAll('[data-i18n]').forEach((node) => { node.textContent = t(node.dataset.i18n); });
    if (PICS.has('gear')) $('gearMenu').firstElementChild.replaceChildren(pic('gear', 'gear', t('gear.icon'))); // ⚙️ drawn, its text the alt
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
    if (visible('statsOv')) renderStats();
    if (visible('saveOv')) checkCode($('codeIn').value, false);
    if (menu === 'desk') renderDesk();
    if (menu === 'create') renderCreate();
    slotSig = '';
    hudCache = {};
  }

  // ------------------------------------------------------------ art
  // Every picture comes from this one table, by a fixed code: jobs, attacks, boosts, crate
  // prizes, monsters, pickups, the plaza, dawn, the skill slots and the level-up card marks.
  // world: drawn in code by world-art.js (people, monsters, pickups, the harbor). On the page,
  // world-art.js also draws every code it has a small picture for (pic below); the emoji and
  // glyphs stay as the text form, for copied text and the pictures' alt, and the card marks are
  // shapes. New art replaces an entry here and nothing else.
  const World = window.WorldArt || null;
  const ART = {
    pioneer: { emoji: '🛡️', world: true }, lookout: { emoji: '🏹', world: true },
    stargazer: { emoji: '🔭', world: true }, lamplighter: { emoji: '🏮', world: true },
    slash: { emoji: '🗡️' }, arrow: { emoji: '🎯' }, star: { emoji: '🌠' }, lamp: { emoji: '🔆' },
    stew: { emoji: '🍲' }, tailwind: { emoji: '💨' }, courage: { emoji: '💪' }, lodestone: { emoji: '🧲' },
    heal: { emoji: '🩹' }, vacuum: { emoji: '✨' }, bomb: { emoji: '💥' }, legend: { emoji: '🌟' }, heal30: { emoji: '🩹' },
    snakelet: { emoji: '🐍', world: true }, lacedragon: { emoji: '🦎', world: true }, flyfish: { emoji: '🐟', world: true },
    crab: { emoji: '🦀', world: true }, serpent: { emoji: '🐉', world: true }, islandfish: { emoji: '🐋', world: true },
    light: { glyph: '✦', world: true }, crate: { emoji: '📦', world: true }, dawn: { emoji: '🌅' },
    ship: { emoji: '⛵', world: true }, board: { world: true }, lighthouse: { world: true },
    'slot.power': { emoji: '⚔️' }, 'slot.area': { emoji: '⭕' }, 'slot.speed': { emoji: '⏩' },
    'slot.hp': { emoji: '🧥' }, 'slot.move': { emoji: '👟' }, 'slot.pickup': { emoji: '🕸️' },
    // A level-up card says what kind it is by shape (new, upgrade, boost, heal), not by words,
    // and what an upgrade changes by picture: damage, size, seconds between attacks, healing.
    'cat.weapon_new': { glyph: '✚' }, 'cat.weapon_up': { glyph: '▲' }, 'cat.passive': { glyph: '●' }, 'cat.fallback': { glyph: '♥' },
    'stat.dmg': { emoji: '⚔️' }, 'stat.arc': { glyph: '⭕' }, 'stat.blast': { glyph: '⭕' }, 'stat.radius': { glyph: '⭕' },
    'stat.cd': { emoji: '⏱' }, 'stat.heal': { glyph: '♥' }, 'stat.pierce': { glyph: '↣' },
  };
  /** The text form of a code's picture, for buttons, tables and the HUD. */
  function icon(code) {
    const a = ART[code];
    return (a && (a.emoji || a.glyph)) || '';
  }
  /** A skill slot's picture code: the job's own one when it has one, else the shared one. */
  function slotCode(job, slot) {
    return ART['slot.' + job + '.' + slot] ? 'slot.' + job + '.' + slot : 'slot.' + slot;
  }
  /** A skill slot's text form, for copied text. */
  function slotIcon(job, slot) {
    return icon(slotCode(job, slot));
  }

  // Small pictures on the page: world-art.js draws a code as a sticker the size of the text beside
  // it (every attack, boost, prize, skill slot, card number and job, the monsters, the crate and
  // the glimmer). A string carries a picture as a mark (picMark), so a dictionary line can place
  // it, and setRich turns the marks into pictures. Copied text keeps the text form (icon).
  const PICS = new Set(World && World.iconURL ? World.ICONS.concat(World.MONSTERS, ['crate', 'light']) : []);
  const PIC_MARK = /\uE000([^\uE001]*)\uE001/;
  function picMark(code) {
    return PICS.has(code) ? '\uE000' + code + '\uE001' : icon(code);
  }
  // A picture's CSS size where it sits, about the text beside it: [wide, up to 760 px, up to 600 px].
  const PIC_PX = {
    slot: [17, 17, 14], card: [46, 40, 40], line: [18, 18, 18], title: [44, 44, 40], bar: [20, 20, 17], boss: [40, 40, 36],
    banner: [28, 28, 19], table: [18, 18, 18], end: [20, 20, 20], why: [17, 17, 17], hero: [24, 24, 21],
    node: [18, 18, 18], need: [14, 14, 14], detail: [22, 22, 22], block: [15, 15, 15], msg: [17, 17, 17],
    job: [22, 22, 20], slots: [16, 16, 16], gear: [18, 18, 18],
  };
  const NARROW = matchMedia('(max-width: 600px)'), MID = matchMedia('(max-width: 760px)');
  function picPx(where) {
    const s = PIC_PX[where] || PIC_PX.line;
    return NARROW.matches ? s[2] : MID.matches ? s[1] : s[0];
  }
  /** A code's small picture where it sits: an img with its text form as alt, or that text where there is no picture. */
  function pic(code, where, alt) {
    const px = picPx(where), url = PICS.has(code) ? World.iconURL(code, px) : '';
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
    String(text).split(PIC_MARK).forEach((s, i) => {
      if (i % 2) node.append(pic(s, where));
      else if (s) node.append(s);
    });
    return node;
  }
  function richEl(tag, cls, text, where) {
    return setRich(el(tag, cls), text, where);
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
    return World && ART[code] && ART[code].world ? World.box(code).y0 : -24;
  }
  const UI_FONT = getComputedStyle(document.documentElement).getPropertyValue('--font') || 'sans-serif';
  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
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
    dpr = Math.min(2, window.devicePixelRatio || 1);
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

  /**
   * The first night's beach behind everything, for the world rectangle (x0, y0, w, h): sand with
   * fog lying low, and now and then the lighthouse's light sweeping past (tm: the run's seconds).
   */
  function drawBeach(x0, y0, w, h, tm) {
    if (!World) {
      ctx.fillStyle = '#2b2d36';
      ctx.fillRect(x0, y0, w, h);
      return;
    }
    World.ground(ctx, x0, y0, w, h, { fog: 0.75 });
    if (!reduceMotion && !plain) World.beam(ctx, x0, y0, w, h, tm + 2);
  }

  // A machine that cannot keep up gets a plainer night for the rest of the visit: no sweeping light
  // and no dark edges, the two layers that cover the whole screen. The sign is most frames of a run
  // arriving later than 40 a second would.
  let plain = false, lateFrames = 0;
  function noteFrameTime(realDt) {
    if (plain) return;
    lateFrames = realDt > 0.025 ? lateFrames + 1 : Math.max(0, lateFrames - 1);
    if (lateFrames > 120) plain = true;
  }

  // ------------------------------------------------------------ state

  let state = null;        // the run; null on the desk, in the character maker and in the plaza
  let lobby = null;        // the plaza from lobby.js; positions in world units
  let menu = null;         // 'desk' or 'create' while one of those screens is open
  let paused = false;
  let acc = 0;
  let lastNow = 0;
  let shownSeq = -1;       // offer currently on screen (level-up or crate)
  let endShown = false;
  const isJob = (id) => Core.HEROES.some((h) => h.id === id);
  const savedJob = storageGet(HERO_KEY);
  const jobNow = Save.RENAMED[savedJob] || savedJob;           // a hero id from before 12/6
  let lastJob = isJob(jobNow) ? jobNow : Core.HEROES[0].id;   // the job picked last in the maker
  let curId = Number(storageGet(CHAR_KEY)) || 0;              // the character in the plaza (or played last)
  let runChar = null;      // { id, look } of the character in the run, fixed when it starts
  let opening = null;      // { id, job, look, t0, at } while the opening plays
  let skipKey = '';        // the key that skipped the opening, until it is let go (no repeats into the plaza)
  let warmFor = 0;         // the character whose run pictures are drawn ahead
  const keys = new Set();
  // Touch and mouse: hold anywhere and drag to move, like a floating stick.
  const STICK_R = 56;
  let stick = null;        // { id, x0, y0, x, y, far } in CSS pixels; far: moved too much to be a tap

  // The save: the characters, their trees, My Stats.
  let save = null;          // the save as last read from this browser
  let saveLocked = false;   // a newer version wrote it: show it, never write over it
  let selSlot = null;       // the slot in the tree's detail bar
  let grown = null;         // { slot: level before } for the dots that just filled (looks only)
  let spGain = null;        // what the run that just ended added: { got, pts }
  let flyTimer = null;
  let pendingRestore = null; // a checked backup, waiting for "Restore"
  let lastBadCode = '';

  // UI-only effects. These use Math.random: looks only, never game results.
  let dmgNums = [], booms = [], slashes = [], trails = [], heals = [], puffs = [];
  let shakeT = 0, hurtT = 0, bombT = 0, bannerT = 0, healT = 0;
  const LIFE = { slash: 0.22, puff: 0.4 }; // seconds a cut and a monster's last ink flecks last
  let pose = null;                 // how your job moves in a run (jobPose)
  let avatarFace = 1;              // which way you face in the plaza: right 1, left -1
  let warmed = false;              // the run's pictures, drawn ahead while you stand in the plaza
  let warmedPics = false;          // and the page's small pictures, after them
  const lightSeen = new WeakMap(); // glimmer: { ph, born } for its own shimmer and how it pops in
  const mobFace = new WeakMap();   // monster: the side it faces, kept until it clearly turns

  // ------------------------------------------------------------ the plaza (lobby)

  const media = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
  const reduceMotion = media('(prefers-reduced-motion: reduce)');
  const touchFirst = media('(hover: none) and (pointer: coarse)');
  const PANELS = ['skillsOv', 'saveOv', 'statsOv']; // one at a time; back up and My Stats open from ⚙️
  let hintOn = !storageGet(SEEN_KEY); // the controls hint shows until you first move
  let labelHits = [];                  // screen boxes of the plaza labels, so a tap on a label counts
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

  function markSeen() {
    if (!hintOn) return;
    hintOn = false;
    storageSet(SEEN_KEY, '1');
  }

  function panelOpen() { return PANELS.some(visible); }
  function closePanels() {
    PANELS.forEach(hide);
    disarmReset();
  }
  function openPanel(id) {
    if (id === 'skillsOv' && !curChar()) return;
    closePanels();
    $('gearMenu').open = false;
    keys.clear();
    stick = null;
    if (id === 'skillsOv') {
      openSkills();
      renderSkills();
    }
    show(id);
  }

  /** Fog Harbor with the character chosen on the desk: only you stand here. */
  function showLobby() {
    const c = curChar();
    if (!c) {
      showDesk();
      return;
    }
    leaveWorld();
    hideScreens();
    if (warmFor !== c.id) {
      warmFor = c.id;
      warmed = warmedPics = false;
    }
    lobby = Lobby.createLobby(c.job, VW, VH);
    show('lobbyUi');
    show('langBox');
  }

  /** Close the plaza or the run, and every panel and overlay on them. */
  function leaveWorld() {
    state = null;
    lobby = null;
    menu = null;
    paused = false;
    endShown = false;
    clearTimeout(chestTimer);
    stopFly();
    ['hud', 'levelOv', 'chestOv', 'pauseOv', 'endOv', 'banner', 'bossBar', 'lobbyUi'].forEach(hide);
    closePanels();
    $('gearMenu').open = false;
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
      if (state || panelOpen()) return;
    }
  }

  function actionable(s) {
    return !!s && s.kind === 'ship';
  }

  /** Walking into a spot or tapping it: the ship sets sail. */
  function actOn(s) {
    if (state || !actionable(s)) return;
    startRun();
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

  /** The spot under a screen point: a label first, then the thing itself. */
  function lobbySpotAtScreen(x, y) {
    for (let i = labelHits.length - 1; i >= 0; i--) {
      const b = labelHits[i].box;
      if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) return labelHits[i].spot;
    }
    const w = toWorld(lobbyView(), x, y);
    return Lobby.spotAt(lobby, w.x, w.y);
  }

  function renderLobby(nowSec) {
    if (SKILLS_ON) renderSkillsBtn();
    const v = lobbyView(), s = v.scale, tm = reduceMotion ? 0 : nowSec;
    const ui = clamp(s, 0.85, 1.35); // labels grow and shrink with the plaza, within reason
    const spots = lobby.plaza.spots;
    warmRun();
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (VW / 2 - v.cx * s), dpr * (VH / 2 - v.cy * s));
    setSprRes(dpr * s);
    drawPlaza(lobby.plaza, tm);
    for (const sp of spots) {
      if (sp.kind === 'ship') drawDock(sp, tm);
      else if (sp.kind === 'lighthouse' || sp.kind === 'board') drawArt(sp.kind, sp.x, sp.y, 0, false, { t: tm, size: PLAZA_SIZE[sp.kind] });
    }
    drawAvatar(lobby.me, tm);
    setSprRes(dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    labelHits = [];
    drawnBoxes = [];
    for (const sp of spots) drawSpotLabel(v, sp, ui);
    drawAvatarLabels(v, lobby.me, ui);
    if (stick) drawStick();
  }

  /** Fog Harbor fills the screen: sea along the top, the quay's planks below, fog at the edges. No frame. */
  function drawPlaza(pl, tm) {
    const ship = pl.spots.find((sp) => sp.kind === 'ship');
    const shore = ship ? ship.y + 34 : pl.y0 + pl.h * 0.2;
    if (World) {
      World.quay(ctx, pl.x0, shore, pl.w, pl.y1 - shore); // the quay's old planks, drawn once and laid like tiles
    } else {
      ctx.fillStyle = '#232233';
      ctx.fillRect(pl.x0, shore, pl.w, pl.y1 - shore);
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 2;
      const P = 34;
      for (let y = shore + P, row = 0; y < pl.y1; y += P, row++) {
        ctx.beginPath(); ctx.moveTo(pl.x0, y); ctx.lineTo(pl.x1, y); ctx.stroke();
        for (let x = pl.x0 + ((row * 97) % 170); x < pl.x1; x += 170) {
          ctx.beginPath(); ctx.moveTo(x, y - P); ctx.lineTo(x, y); ctx.stroke();
        }
      }
    }
    ctx.fillStyle = '#10203d';
    ctx.fillRect(pl.x0, pl.y0, pl.w, shore - pl.y0);
    ctx.strokeStyle = 'rgba(170,205,255,0.12)';
    ctx.lineWidth = 2;
    for (let y = shore - 26, k = 0; y > pl.y0; y -= 30, k++) {
      const off = ((tm * 14 + k * 53) % 120) - 120;
      ctx.beginPath();
      for (let x = pl.x0 + off; x < pl.x1 + 60; x += 60) {
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 15, y - 5, x + 30, y);
      }
      ctx.stroke();
    }
    if (World) World.quayEdge(ctx, pl.x0, pl.x1, shore); // the beam along the water
    else { ctx.fillStyle = '#4a3a28'; ctx.fillRect(pl.x0, shore - 4, pl.w, 8); }
    const fog = ctx.createRadialGradient(0, shore * 0.3, Math.min(pl.w, pl.h) * 0.35, 0, shore * 0.3, Math.max(pl.w, pl.h) * 0.75);
    fog.addColorStop(0, 'rgba(200,210,230,0)');
    fog.addColorStop(1, 'rgba(200,210,230,0.12)');
    ctx.fillStyle = fog;
    ctx.fillRect(pl.x0, pl.y0, pl.w, pl.h);
  }

  // The plaza's things keep the layout's room: the ship stays under its label, so it is drawn
  // smaller than at sea. Missing ones are drawn at their own size.
  const PLAZA_SIZE = { ship: 64, board: 110 };

  /** While you stand in the plaza, draw the next run's pictures ahead, a few ms a frame: the world's, then the page's. */
  function warmRun() {
    if (!World) return;
    if (warmed !== true) {
      World.setRes(dpr); // a run draws at the screen's own resolution
      const c = curChar();
      const codes = warmed ? null : [curJob()].concat(World.MONSTERS, ['light', 'crate']);
      warmed = World.warm(codes, 4, { look: c ? c.look : null }) ? true : 'busy';
    } else if (warmedPics !== true) {
      warmedPics = World.warmIcons(warmedPics ? null : runPics(), 3) ? true : 'busy';
    }
  }
  /** The page's small pictures a run can show, at their sizes on this screen. */
  function runPics() {
    const at = (codes, where) => codes.map((c) => [c, picPx(where)]);
    const items = Core.WEAPON_IDS.concat(Core.PASSIVE_IDS), bosses = [Core.ELITE, Core.BOSS_TYPE];
    return [].concat(at(items, 'slot'), at(items.concat(['heal30']), 'card'), at(Core.WEAPON_IDS, 'line'),
      at(Object.keys(ART).filter((k) => k.startsWith('stat.')), 'line'), at(['light'], 'bar'), at(bosses, 'boss'),
      at(bosses.concat(['crate', 'dawn']), 'banner'), at(['light', 'crate'], 'title'),
      at(items.concat(Fair.CHEST_TABLE.map((c) => c.id)), 'table'), at([curJob()], 'end'), at([Core.BOSS_TYPE], 'why'))
      .filter((q) => PICS.has(q[0]));
  }

  /** The ship at the quay: walk aboard to set sail. */
  function drawDock(sp, tm) {
    const x = sp.x, y = sp.y;
    ctx.beginPath();
    ctx.ellipse(x, y + 18, 58, 16, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(120,170,255,0.18)';
    ctx.fill();
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(200,222,255,0.6)';
    ctx.stroke();
    ctx.setLineDash([]);
    drawArt('ship', x, y - 8, 96, false, { t: tm, size: PLAZA_SIZE.ship });
  }

  /** You in the plaza: walking or standing, facing left or right (up and down keep the last one). */
  function drawAvatar(a, tm) {
    if (a.moving && Math.abs(a.faceX) > 0.3) avatarFace = a.faceX > 0 ? 1 : -1;
    const c = curChar();
    drawArt(a.heroId, a.x, a.y, 44, false, { anim: a.moving ? 'walk' : 'idle', t: tm, facing: avatarFace, me: true, look: c ? c.look : null });
  }

  /** A rounded label in screen pixels, so it stays readable at any zoom. Returns its box. */
  function pill(text, x, y, o) {
    ctx.font = (o.bold ? '700 ' : '') + o.size + 'px ' + UI_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.ceil(ctx.measureText(text).width) + 2 * o.padX, h = o.size + 2 * o.padY;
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
    ctx.fillText(text, x, y + 1);
    return { x0: x0, y0: y0, x1: x0 + w, y1: y0 + h };
  }

  /** Remember a drawn label's box (screen pixels) for the test page's overlap check. */
  function note(box, id) {
    if (box) drawnBoxes.push({ id: id, x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1 });
    return box;
  }

  function drawSpotLabel(v, sp, ui) {
    const hot = hoverId === sp.id || (sp.r > 0 && nearMe(sp));
    let p, box = null;
    if (sp.kind === 'ship') {
      p = toScreen(v, sp.x, sp.y - 102);
      box = pill(t('lobby.ship'), p.x, p.y, {
        size: 18 * ui, bold: true, padX: 18 * ui, padY: 8 * ui, fill: '#2f56c8',
        stroke: hot ? '#ffffff' : '#8fb3ff', lineWidth: hot ? 3 : 2, color: '#ffffff',
      });
      if (!touchFirst) {
        const k = toScreen(v, sp.x, sp.y + 74);
        note(pill(t('key.enter'), k.x, k.y, {
          size: 12 * ui, padX: 8 * ui, padY: 3 * ui, radius: 6, fill: 'rgba(10,12,28,0.85)', stroke: 'rgba(255,255,255,0.4)', color: '#aab2d8',
        }), 'ship-key');
      }
    } else if (sp.kind === 'board') {
      p = toScreen(v, sp.x, sp.y - 6);
      note(drawNotice(t('board.effect', { icon: picMark('light'), pct: Math.round(Core.EVENT.bonus * 100) }), p.x, p.y, ui), sp.id);
    }
    note(box, sp.id);
    if (box && sp.tap) labelHits.push({ spot: sp, box: box });
  }

  /** This week's guild notice, pinned to the board, its picture marks drawn as pictures. Returns its box. */
  function drawNotice(text, x, y, ui) {
    const f = Math.round(16 * ui), ps = Math.round(20 * ui);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '800 ' + f + 'px ' + UI_FONT;
    const parts = String(text).split(PIC_MARK).map((s, i) => ({ s: s, pic: i % 2 === 1, w: i % 2 ? ps * 1.3 : ctx.measureText(s).width }));
    const tw = parts.reduce((a, q) => a + q.w, 0);
    const w = Math.ceil(tw + 24 * ui), h = Math.round(34 * ui);
    ctx.fillStyle = '#efe3c4';
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#8a6d3b';
    ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    ctx.beginPath();
    ctx.arc(x, y - h / 2 + 4 * ui, 3 * ui, 0, Math.PI * 2);
    ctx.fillStyle = '#8a6d3b';
    ctx.fill();
    ctx.fillStyle = '#2b2112';
    let at = x - tw / 2;
    for (const q of parts) {
      if (q.pic) {
        // a glimmer is light: it sits on a patch of night, as it does on the sand, or the paper swallows it
        ctx.beginPath();
        ctx.arc(at + q.w / 2, y, ps * 0.62, 0, Math.PI * 2);
        ctx.fillStyle = '#262b40';
        ctx.fill();
        World.icon(ctx, q.s, at + q.w / 2, y, ps);
        ctx.fillStyle = '#2b2112';
      } else if (q.s) ctx.fillText(q.s, at, y + 1);
      at += q.w;
    }
    ctx.textAlign = 'center';
    return { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 };
  }

  /** Under my feet: my level, with how far it is to the next one as a gold line along the tag's foot. */
  function drawAvatarLabels(v, a, ui) {
    const p = toScreen(v, a.x, a.y);
    const y = p.y + 34 * v.scale + 12 * ui; // just under the feet
    const c = curChar();
    const tag = { size: 13 * ui, bold: true, padX: 10 * ui, padY: 4 * ui, fill: 'rgba(10,12,28,0.8)', stroke: 'rgba(255,255,255,0.35)', color: '#ffffff' };
    if (Skills.LEVELS && c) {
      const box = note(pill(t('char.lv', { lv: Save.level(c) }), p.x, y - 1 * ui, tag), 'me');
      xpLine(box, Skills.levelFrac(c.exp), ui);
    } else {
      note(pill(t('hero.' + a.heroId + '.name'), p.x, y, tag), 'me');
    }
    if (hintOn) {
      note(pill(t(touchFirst ? 'lobby.hintTouch' : 'lobby.hintKeys'), p.x, y + 27 * ui, {
        size: 13 * ui, bold: true, padX: 10 * ui, padY: 5 * ui, fill: 'rgba(255,209,102,0.14)', stroke: '#ffd166', dash: [4, 3], color: '#ffd166',
      }), 'me-hint');
    }
  }

  /** A thin bar inside a tag's foot, filled as far as frac (0 to 1). */
  function xpLine(box, frac, ui) {
    const r = (box.y1 - box.y0) / 2, x0 = box.x0 + r * 0.9, x1 = box.x1 - r * 0.9, y = box.y1 - 3.2 * ui;
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.4 * ui;
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
    if (frac > 0) {
      ctx.strokeStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + (x1 - x0) * Math.min(1, frac), y);
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  // ------------------------------------------------------------ the desk and the character maker

  // The desk: one map per character, showing how it looks (its job is what it holds) and its level;
  // the blank map makes a new one. A map's 🗑 deletes it on the second press within DEL_MS.
  const DEL_MS = 4000;
  const TILTS = [-1.6, 1.2, -0.7, 1.7, -1.2, 0.8, -1.9, 1.4]; // maps lie a little crooked on the desk
  const LOOK_ROWS = [['face', 'makeFace'], ['hair', 'makeHair'], ['hairColor', 'makeHairColor'], ['skin', 'makeSkin']];
  let armed = null;         // { id, timer } while a 🗑 waits for its second press
  let figs = [];            // the character pictures on the open screen (see drawFigs)
  let make = null;          // the character maker: { job, look, touched (a look was picked by hand) }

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
    show('langBox');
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
    const open = el('button', 'map-open'), lv = Save.level(c), name = t('hero.' + c.job + '.name');
    open.type = 'button';
    open.setAttribute('aria-label', Skills.LEVELS ? name + ' ' + t('char.lv', { lv: lv }) : name);
    // the picture shows the job by what it holds, so only the level is written under it
    const cv = el('canvas', 'map-fig');
    open.append(cv);
    if (Skills.LEVELS) open.append(el('span', 'map-lv', t('char.lv', { lv: lv })), barEl('map-xp', Skills.levelFrac(c.exp)));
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

  /** Step into Fog Harbor as this character. */
  function enterChar(id) {
    curId = id;
    storageSet(CHAR_KEY, String(id));
    showLobby();
  }

  /** The character maker: a job and a look, no name. It starts on a job you do not have yet. */
  function showCreate() {
    loadSave();
    if (saveLocked || !Save.canMake(save)) return;
    leaveWorld();
    hideScreens();
    menu = 'create';
    const have = new Set(Save.known(save).map((c) => c.job));
    const next = Core.HEROES.find((h) => !have.has(h.id));
    const job = have.size && next ? next.id : lastJob;
    make = { job: job, look: jobLook(job), touched: false };
    $('btnMakeBack').classList.toggle('hidden', !Save.known(save).length);
    renderCreate();
    show('createOv');
    show('langBox');
  }

  function jobLook(job) {
    return World ? World.jobLook(job) : {};
  }

  /** Build the maker's choices: every job and every look, each drawn the way it would look on you. */
  function renderCreate() {
    if (!make) return;
    figs = [{ cv: $('makeFig'), kind: 'stage', drawn: '', src: () => make }];
    const jobs = $('makeJobs');
    jobs.textContent = '';
    for (const h of Core.HEROES) {
      const b = pickEl(t('hero.' + h.id + '.name'), () => pickJob(h.id));
      b.classList.add('job');
      b.dataset.job = h.id;
      figs.push({ cv: b.firstChild, kind: 'body', still: true, drawn: '', src: () => ({ job: h.id, look: make.look }) });
      jobs.append(b);
    }
    for (const [part, rowId] of LOOK_ROWS) {
      const row = $(rowId);
      row.textContent = '';
      row.setAttribute('aria-label', t('look.' + part));
      Save.LOOKS[part].forEach((v, i) => {
        const b = pickEl(t('look.' + part) + ' ' + (i + 1), () => pickLook(part, v));
        b.dataset.part = part;
        b.dataset.v = v;
        // the head alone and bare, on one job's pose, so the choices stay put when the job changes
        figs.push({ cv: b.firstChild, kind: 'head', still: true, drawn: '', src: () => ({ job: 'pioneer', look: Object.assign({}, make.look, { [part]: v }) }) });
        row.append(b);
      });
    }
    updateCreate();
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
      const on = b.dataset.job ? b.dataset.job === make.job : make.look[b.dataset.part] === b.dataset.v;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  function pickJob(job) {
    if (!make || make.job === job) return;
    make.job = job;
    if (!make.touched) make.look = jobLook(job); // each job comes in its own look until you pick one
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
    const job = make.job, look = make.look;
    let id = 0;
    changeSave((sv) => {
      const c = Save.makeChar(sv, job, look);
      if (c) id = c.id;
      return !!c;
    });
    if (!id) return;
    lastJob = job;
    storageSet(HERO_KEY, job);
    if (OPENING_ON && World && World.opening) startOpening(id);
    else enterChar(id);
  }

  // ------------------------------------------------------------ the opening

  // Seconds each picture shows (the bookshop, the touch, the ink, the quay, the night), and with
  // reduced motion the moment each one holds still instead.
  const OPENING_S = [3.2, 3.4, 4, 4.4, 4];
  const OPENING_STILL = [0.6, 0.45, 1, 0.7, 1];

  /** The opening for a character just made; then Fog Harbor as it, as without the opening. */
  function startOpening(id) {
    const c = Save.char(save, id);
    if (!c) {
      enterChar(id);
      return;
    }
    curId = id;
    storageSet(CHAR_KEY, String(id)); // a reload during the opening lands on this character
    leaveWorld();
    hideScreens();
    hide('langBox');
    opening = { id: id, job: c.job, look: c.look, t0: -1, at: performance.now() };
    $('openLine').classList.remove('on');
    show('openLine');
  }

  function endOpening() {
    if (!opening) return;
    const id = opening.id;
    opening = null;
    hide('openLine');
    $('openLine').classList.remove('on');
    enterChar(id);
  }

  function renderOpening(nowSec) {
    const o = opening;
    if (o.t0 < 0) o.t0 = nowSec;
    let k = 0, s = nowSec - o.t0;
    while (k < OPENING_S.length && s >= OPENING_S[k]) s -= OPENING_S[k++];
    if (k >= OPENING_S.length) {
      endOpening();
      return;
    }
    const len = OPENING_S[k], f = s / len;
    setSprRes(dpr);
    World.opening(ctx, VW, VH, k, reduceMotion ? OPENING_STILL[k] : f, {
      job: o.job, look: o.look, t: reduceMotion ? 0 : nowSec - o.t0, still: reduceMotion,
    });
    // Through dark between pictures; the bookshop, the touch and the ink run on into each other.
    // Reduced motion: every picture fades in and out, and nothing in them moves.
    const FADE = reduceMotion ? 0.5 : 0.35;
    const fadeIn = reduceMotion || k === 0 || k >= 3, fadeOut = reduceMotion || k >= 2;
    const dark = Math.max(fadeIn ? 1 - s / FADE : 0, fadeOut ? 1 - (len - s) / FADE : 0);
    if (dark > 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(8,10,18,' + Math.min(1, dark).toFixed(3) + ')';
      ctx.fillRect(0, 0, VW, VH);
    }
    // the one line comes a moment into the last picture (reduced motion: as soon as it is in), and
    // stays on as it fades to dark
    $('openLine').classList.toggle('on', k === OPENING_S.length - 1 && f > (reduceMotion ? FADE / len : 0.25));
  }

  /**
   * The character pictures on the desk and in the maker, each on its own small canvas: a map's
   * whole figure, the maker's stage (it stands, and every few seconds shows its attack), and the
   * heads that show each look. A canvas is drawn again only when what it shows changes.
   */
  function drawFigs(nowSec) {
    if (!World) return;
    for (const f of figs) {
      const cv = f.cv, w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) continue;
      const src = f.src(), look = src.look || {};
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
      const sig = w + 'x' + h + '@' + dpr + src.job + lookKeyOf(look) + anim + frame;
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
      const o = { look: look, anim: anim, frame: frame, res: dpr };
      if (f.kind === 'head') {
        o.head = true;
        o.size = Math.min(w, h) * 1.75;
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
    return '|' + look.face + '|' + look.hair + '|' + look.hairColor + '|' + look.skin;
  }

  // ------------------------------------------------------------ run lifecycle

  function startRun() {
    loadSave();
    const c = curChar();
    if (!c) {
      showDesk();
      return;
    }
    runChar = { id: c.id, look: Object.assign({}, c.look) };
    storageSet(CHAR_KEY, String(c.id));
    // Every draw of the run is sealed before it starts: the seal of a fresh secret code is fixed
    // here and kept with the run; the end screen opens it behind ⓘ.
    const S = Fair.newServerSeed();
    const opts = {
      heroId: c.job, serverSeed: S, playerSeed: randomSeedWord(), commitment: Fair.commit(S),
      gameplaySeed: Fair.randomUint32(), viewW: VW, viewH: VH,
    };
    if (SKILLS_ON) opts.skills = Object.assign({}, c.skills); // fixed for the whole run, and written into its record
    state = Core.createGame(opts);
    markSeen();
    paused = false;
    acc = 0;
    shownSeq = -1;
    endShown = false;
    dmgNums = []; booms = []; slashes = []; trails = []; heals = []; puffs = [];
    pose = newPose();
    shakeT = hurtT = bombT = bannerT = healT = 0;
    slotSig = '';
    hudCache = {};
    keys.clear();
    stick = null;
    hoverId = null;
    canvas.style.cursor = '';
    clearTimeout(chestTimer);
    stopFly();
    ['lobbyUi', 'langBox', 'endOv', 'levelOv', 'chestOv', 'pauseOv', 'banner', 'bossBar'].forEach(hide);
    $('gearMenu').open = false;
    hideScreens();
    menu = null;
    closePanels();
    show('hud');
  }

  function setPaused(on) {
    if (!state || state.phase !== 'play') return;
    paused = on;
    stick = null;
    if (on) showPause();
    else hide('pauseOv');
  }

  // ------------------------------------------------------------ main loop

  function frame(now) {
    const realDt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    let simDt = 0;
    try {
      if (state && state.phase === 'play' && !paused) {
        noteFrameTime(realDt);
        acc += realDt;
        let steps = 0;
        while (acc >= DT && steps < 5) {
          Core.update(state, readInput());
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

  function showBanner(text) {
    const b = $('banner');
    setRich(b, text, 'banner');
    b.classList.remove('hidden');
    bannerT = 2.6;
  }

  function drainEvents() {
    const ev = state.events;
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i];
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
        case 'slash': slashes.push({ a: e.a, arc: e.arc, r: e.r, age: 0 }); break;
        case 'trail': if (trails.length < 80) trails.push({ x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, age: 0 }); break;
        case 'heal':
          healT = 0.5;
          if (heals.length < 12) heals.push({ dx: (Math.random() - 0.5) * 34, age: 0 });
          break;
        case 'bomb': bombT = 0.45; shakeT = 0.35; break;
        // What it is and what beating it gives, in pictures: the crate, or dawn. A ring of
        // monsters needs no banner: you see it close in.
        case 'elite': showBanner(t('banner.big', { icon: picMark(Core.ELITE), name: t('enemy.' + Core.ELITE), prize: picMark('crate') })); break;
        case 'boss': showBanner(t('banner.big', { icon: picMark(Core.BOSS_TYPE), name: t('enemy.' + Core.BOSS_TYPE), prize: picMark('dawn') })); break;
        default: break;
      }
    }
    ev.length = 0;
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
    age(slashes, LIFE.slash);
    age(puffs, LIFE.puff);
    age(trails, 0.25);
    age(heals, 0.7);
    healT = Math.max(0, healT - dt);
    shakeT = Math.max(0, shakeT - dt);
    hurtT = Math.max(0, hurtT - dt);
    bombT = Math.max(0, bombT - dt);
    if (bannerT > 0) {
      bannerT -= dt;
      if (bannerT <= 0) hide('banner');
    }
  }

  // ------------------------------------------------------------ rendering

  function render(nowSec) {
    if (World) World.tick(6); // at most 6 ms a frame on pictures not drawn yet
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!state || !World) { // a run's beach covers the whole screen by itself
      ctx.fillStyle = '#0c0f1d';
      ctx.fillRect(0, 0, VW, VH);
    }
    if (opening) {
      renderOpening(nowSec);
      return;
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
    drawBeach(camX, camY, VW, VH, tm);
    const v = { x0: camX - 140, y0: camY - 140, x1: camX + VW + 140, y1: camY + VH + 140 };
    drawStarMarks();
    drawPulses();
    drawGems(v, tm);
    drawChests(nowSec, tm);
    drawEnemies(v, tm);
    drawPuffs();
    drawShots(v);
    drawTrails();
    drawArrows();
    drawPlayer(nowSec, tm); // after the monsters, so you are never lost under them
    drawSlashes();
    drawFallingStars();
    drawBooms();
    drawHeals();
    drawDamageNumbers();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (World && !plain) World.night(ctx, VW, VH);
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

  function drawStick() {
    let dx = stick.x - stick.x0, dy = stick.y - stick.y0;
    const d = Math.hypot(dx, dy);
    if (d > STICK_R) { dx = (dx / d) * STICK_R; dy = (dy / d) * STICK_R; }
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
      if (g.x < v.x0 || g.x > v.x1 || g.y < v.y0 || g.y > v.y1) continue;
      const tier = g.v >= 10 ? 2 : g.v >= 3 ? 1 : 0;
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
      ctx.beginPath();
      ctx.arc(c.x, c.y, 26 + Math.sin(nowSec * 6) * 3, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,209,102,0.7)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      drawArt('crate', c.x, c.y, 34, false, { t: tm, phase: (c.id * 0.37) % 1 });
    }
  }

  /** The lantern's light: a warm ring going out from you, as far as it reaches. */
  function drawPulses() {
    if (!World) return;
    const p = state.player;
    const life = Core.WEAPONS.lamp.expand + 0.25;
    for (const pu of state.pulses) World.fx.ring(ctx, p.x, p.y, Math.max(1, pu.r), Math.min(1, pu.age / life));
  }

  /** Monsters back to front (whoever is lower stands in front), each facing you. */
  function drawEnemies(v, tm) {
    const es = state.enemies, px = state.player.x, list = shownMobs;
    list.length = 0;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.dead && e.x >= v.x0 && e.x <= v.x1 && e.y >= v.y0 && e.y <= v.y1) list.push(e);
    }
    list.sort(byY);
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.big) drawBigDecor(e);
      drawArt(e.type, e.x, e.y, 40, e.flash > 0, { t: tm, phase: (e.id * 0.618) % 1, facing: faceOf(e, px) });
    }
    list.length = 0;
  }
  const shownMobs = [];
  const byY = (a, b) => a.y - b.y;
  /** A monster faces you, and turns only once you are clearly on its other side. */
  function faceOf(e, px) {
    const dx = px - e.x;
    let f = mobFace.get(e);
    if (f === undefined || (dx > 8 && f < 0) || (dx < -8 && f > 0)) {
      f = dx >= 0 ? 1 : -1;
      mobFace.set(e, f);
    }
    return f;
  }

  /** Monsters coming apart where they fell: the print breaks into ink flecks. */
  function drawPuffs() {
    if (!World) return;
    for (const f of puffs) World.fx.puff(ctx, f.x, f.y, f.r, f.age / LIFE.puff);
  }

  function drawBigDecor(e) {
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r + 8, 0, Math.PI * 2);
    ctx.strokeStyle = e.boss ? 'rgba(200,150,255,0.8)' : 'rgba(255,209,102,0.8)';
    ctx.lineWidth = e.boss ? 4 : 3;
    ctx.setLineDash(e.boss ? [14, 8] : [8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    // No name over it: the banner said it once when it came. Its health sits just over its head.
    if (e.elite) {
      const w = 70, f = Math.max(0, e.hp / e.maxHp), y = e.y + artTop(e.type) - 2;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(e.x - w / 2, y, w, 6);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(e.x - w / 2, y, w * f, 6);
    }
  }

  function drawShots(v) {
    for (const s of state.shots) {
      if (s.x < v.x0 || s.x > v.x1 || s.y < v.y0 || s.y > v.y1) continue;
      if (World) { World.fx.shot(ctx, s.x, s.y, Math.atan2(s.vy, s.vx), s.r); continue; } // a drop of the boss's ink
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = '#c77dff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  }

  /** Arrows in flight, pointing where they fly, with a short dashed line behind each. */
  function drawArrows() {
    if (!World) return;
    for (const ar of state.arrows) {
      World.fx.arrow(ctx, ar.x, ar.y, Math.atan2(ar.vy, ar.vx), Math.min(90, Math.hypot(ar.x - ar.sx, ar.y - ar.sy)));
    }
  }

  /** The dashed line an arrow leaves behind, fading fast. */
  function drawTrails() {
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

  /** The stars themselves, dropping onto their circles at the last moment. */
  function drawFallingStars() {
    if (!World) return;
    const drop = Math.min(0.32, Core.WEAPONS.star.fall);
    for (const s of state.stars) if (s.t <= drop) World.fx.star(ctx, s.x, s.y, 1 - Math.max(0, s.t) / drop, 13);
  }

  function drawPlayer(nowSec, tm) {
    const p = state.player;
    const pr = Core.pickupRadius(state);
    ctx.beginPath();
    ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (healT > 0) {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 46);
      g.addColorStop(0, 'rgba(255,240,190,' + (healT * 0.9).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.beginPath();
      ctx.arc(p.x, p.y, 46, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
    }
    const blink = p.inv > 0 && Math.floor(nowSec * 14) % 2 === 0;
    ctx.globalAlpha = blink ? 0.35 : 1;
    const ps = jobPose(tm);
    drawArt(state.hero.id, p.x, p.y, 44, false, { anim: ps.anim, at: ps.at, t: tm, facing: ps.facing, me: true, look: runChar ? runChar.look : null });
    ctx.globalAlpha = 1;
  }

  // How your job moves in a run: walks or stands, faces where you go (left or right; up and down
  // keep the last one), and swings with its own attack: the wind-up starts so that the swing
  // lands when the attack does, and it turns to the monster it is about to hit.
  const CD_OF = { slash: 'slashCd', arrow: 'arrowCd', star: 'starCd', lamp: 'lampCd' };
  function newPose() {
    return { face: 1, aim: 1, fireAt: -9, hurtAt: -9, prevCd: 9, full: false, winding: false };
  }
  function jobPose(tm) {
    const p = state.player, P = pose || (pose = newPose()), id = state.hero.id, w = state.hero.weapon;
    if (p.moving && Math.abs(p.faceX) > 0.3) P.face = p.faceX > 0 ? 1 : -1;
    if (!World) return { anim: 'idle', at: 0, facing: P.face };
    const A = World.frames(id, 'attack'), H = World.frames(id, 'hurt');
    const hit = A.hit / A.fps, end = A.frames / A.fps;
    const cd = state.ws[CD_OF[w]];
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
    if (tm - P.hurtAt < H.frames / H.fps) return { anim: 'hurt', at: tm - P.hurtAt, facing: P.face };
    const since = tm - P.fireAt;
    if (since >= 0 && since < end - hit) return { anim: 'attack', at: hit + since, facing: P.aim };
    if (P.full && cd > 0 && cd <= hit) {
      if (!P.winding) {
        P.winding = true;
        P.aim = w === 'lamp' ? P.face : nearestSide(P.face);
      }
      return { anim: 'attack', at: hit - cd, facing: P.aim };
    }
    P.winding = false;
    return { anim: p.moving ? 'walk' : 'idle', at: 0, facing: P.face };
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

  /** The broadsword's cuts: a crescent around you toward each cut, as wide and as far as it reaches. */
  function drawSlashes() {
    if (!World) return;
    const p = state.player;
    for (const sl of slashes) World.fx.slash(ctx, p.x, p.y - 4, sl.a, sl.r * 0.9, sl.age / LIFE.slash, sl.arc);
  }

  /** Healing in the light: plus marks rising from you. */
  function drawHeals() {
    if (!World) return;
    const p = state.player;
    for (const h of heals) World.fx.heal(ctx, p.x + h.dx * 0.5, p.y - 30, h.age / 0.7);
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
  function setText(id, text) {
    if (hudCache[id] !== text) {
      hudCache[id] = text;
      $(id).textContent = text;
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
    setPic('xpText', 'light', 'bar'); // the bar shows how far; a run's level has no number (growth.md)
    setWidth('xpFill', p.xp / p.xpNext);
    setText('timer', fmtTime(st.time));
    setText('kills', t('hud.kills', { n: fmtNum(st.kills) }));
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
    let sig = lang + picPx('slot'); // a phone turned on its side gets its pictures at the new size
    for (const id of Core.WEAPON_IDS) sig += p.weapons[id];
    for (const id of Core.PASSIVE_IDS) sig += p.passives[id];
    if (sig === slotSig) return;
    slotSig = sig;
    const box = $('slots');
    box.textContent = '';
    const add = (id, lv, kind) => {
      const s = el('span', 'slot ' + kind);
      s.title = t('pips.aria', { name: t('name.' + id), lv: lv, max: Core.MAX_LEVEL });
      s.append(richEl('span', 'slot-icon', picMark(id), 'slot'), pipsEl('slot-dots', lv, Core.MAX_LEVEL));
      box.append(s);
    };
    for (const id of Core.WEAPON_IDS) if (p.weapons[id]) add(id, p.weapons[id], 'weapon');
    for (const id of Core.PASSIVE_IDS) if (p.passives[id]) add(id, p.passives[id], 'passive');
  }

  // ------------------------------------------------------------ level-up overlay

  function cardLines(card) {
    if (card.kind === 'heal') return []; // its name already says how much
    if (card.kind === 'passive') return [t('pdesc.' + card.target, Core.PASSIVES[card.target])];
    if (card.from === 0) return [t('intro.' + card.target)];
    return card.changes.map((c) => t('stat.change', {
      stat: statLabel(card.target, c.stat), from: fmtStat(c.from), to: fmtStat(c.to),
    }));
  }

  /** How many uses the attack's own picture; every other change has a picture of its own. */
  function statLabel(weapon, stat) {
    if (stat === 'count') return picMark(weapon);
    return picMark('stat.' + stat) || t('stat.' + stat);
  }

  function cardEl(card, i) {
    const b = el('button', 'card');
    b.type = 'button';
    const top = el('div', 'card-top');
    top.append(el('span', 'card-key', String(i + 1)), el('span', 'card-tag tag-' + card.category, icon('cat.' + card.category)));
    b.append(top, richEl('div', 'card-icon', picMark(card.target) || '?', 'card'));
    const m = /^([a-z]+)#(\d+)$/.exec(card.label || ''); // an attack or a boost: its dots after this card
    b.append(el('div', 'card-name', m ? t('name.' + m[1]) : itemName(card.label)));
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

  /** An odds row's picture: the last part of its id is the code. */
  function iconOf(itemId) {
    const parts = String(itemId).split(':');
    return picMark(parts[parts.length - 1]);
  }

  /** The odds tables (behind ⓘ) name a card's kind in words, after the card's own mark. */
  function catText(category) {
    return icon('cat.' + category) + ' ' + t('cat.' + category);
  }

  function showLevelUp(offer) {
    hide('pauseOv');
    setRich($('levelTitle'), picMark('light'), 'title'); // the glimmers you picked up, as the crate shows the crate: no number
    const box = $('cards');
    box.textContent = '';
    offer.cards.forEach((card, i) => box.append(cardEl(card, i)));
    const body = $('levelPoolBody');
    body.textContent = '';
    if (offer.fallback) {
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
  }

  function chooseCard(i) {
    if (!state || state.phase !== 'levelup' || !state.offer || state.offer.seq !== shownSeq) return;
    if (!Core.chooseLevelUp(state, i)) return;
    hide('levelOv');
    syncPhase(); // the next level-up or crate, if any, shows right away
  }

  // ------------------------------------------------------------ crate overlay

  let chestTimer = null;

  /** compact: the prizes only (the crate's roll); full: tickets and chances too (behind ⓘ). */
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

  function showChest(offer) {
    hide('pauseOv');
    const body = $('chestBody');
    fillChestTable(body, true);
    fillChestTable($('chestOddsBody'), false);
    const rows = Array.from(body.querySelectorAll('tr[data-id]'));
    const target = rows.findIndex((r) => r.dataset.id === offer.id);
    setRich($('chestTitle'), picMark('crate'), 'title'); // the crate the serpent dropped, no name needed
    $('chestResult').textContent = '';
    $('btnClaim').disabled = true;
    show('chestOv');
    // Looks only: the result was already computed when the crate opened.
    const total = 2 * rows.length + target + 1;
    let k = reduceMotion ? total - 1 : 0;
    clearTimeout(chestTimer);
    const tick = () => {
      rows.forEach((r) => { r.classList.remove('hot'); r.firstChild.textContent = ''; });
      const r = rows[k % rows.length];
      r.classList.add('hot');
      r.firstChild.textContent = '▶';
      k++;
      if (k < total) {
        chestTimer = setTimeout(tick, 55 + k * 10);
      } else {
        r.classList.remove('hot');
        r.classList.add('won');
        r.firstChild.textContent = '◆';
        if (offer.effect === 'legend_heal') $('chestResult').textContent = t('chest.legendMaxed');
        $('btnClaim').disabled = false;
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

  // ------------------------------------------------------------ pause overlay: the open algorithm

  function showPause() {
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
    show('pauseOv');
  }

  // ------------------------------------------------------------ end overlay, share card, verification

  let proof = null;   // what was revealed: { commitment, serverSeed (hex), playerSeed, heroId, draws, log }
  let tamper = null;  // { log, entry, step } when the toggle is on
  let shareText = '';

  function outcomeOf(st) {
    return st.endReason === 'boss' ? 'win' : st.endReason === 'surrender' ? 'surrender' : 'lose';
  }

  /** The text Share copies: how it ended, the job (with the character's level after this run), the numbers. */
  function buildShareText(st) {
    const outcome = outcomeOf(st);
    const c = Skills.LEVELS && runChar && save ? Save.char(save, runChar.id) : null;
    return [
      t('share.head.' + outcome, { game: t('game.name') }),
      t('share.hero', { emoji: icon(st.hero.id), hero: t('hero.' + st.hero.id + '.name') }) + (c ? ' ' + t('char.lv', { lv: Save.level(c) }) : ''),
      t('share.stats', { time: fmtTime(st.endTime), kills: fmtNum(st.kills) }),
    ].join('\n');
  }

  function showEnd() {
    const st = state, f = st.fair;
    clearTimeout(chestTimer);
    ['levelOv', 'chestOv', 'pauseOv', 'banner', 'bossBar'].forEach(hide);
    paused = false;
    const outcome = outcomeOf(st);
    const title = $('endTitle');
    title.textContent = t('end.' + outcome);
    title.className = 'end-title ' + outcome;
    setRich($('endStats'), t('end.stats', { icon: picMark(st.hero.id), time: fmtTime(st.endTime), kills: fmtNum(st.kills) }), 'end');
    proof = {
      commitment: f.commitment,
      serverSeed: Fair.toHex(f.serverSeed),
      playerSeed: f.playerSeed,
      heroId: st.hero.id,
      draws: f.nextDraw,
      log: JSON.parse(JSON.stringify(f.log)),
    };
    if (SKILLS_ON) proof.skills = Object.assign({}, st.skills);
    spGain = awardRun(st, outcome);
    renderSpLine();
    shareText = buildShareText(st); // after the award: it names the character's new level
    $('shareText').textContent = shareText;
    hide('shareText');
    $('shareMsg').textContent = '';
    $('proofMsg').textContent = '';
    tamper = null;
    $('vC').textContent = proof.commitment;
    $('vS').textContent = proof.serverSeed;
    $('vP').textContent = proof.playerSeed;
    const tg = $('tamperToggle');
    tg.checked = false;
    tg.disabled = proof.log.length === 0;
    $('tamperNote').textContent = proof.log.length === 0 ? t('verify.noDraws') : '';
    renderDrawList();
    $('verifyDetails').open = false; // each run's check starts folded
    show('endOv');
    runVerify();   // checked at once; the button runs the same check again
    stopFly();
    if (spGain && spGain.sp > 0 && !Skills.LEVELS && !reduceMotion) flyTimer = setTimeout(flySp, 350);
  }

  function currentLog() {
    return tamper ? tamper.log : proof.log;
  }

  /** Change one logged pick. Prefers faking a Legendary crate, the most tempting cheat. */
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
      if (e.kind !== 'levelup' || e.pickedIds.length === 0 || e.pool.length < 2) continue;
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
      heroId: proof.heroId, draws: proof.draws, log: currentLog(),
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

  // ------------------------------------------------------------ the save (this browser only)

  function loadSave() {
    if (!STORE_OK) { // storage blocked: the save made at the start of this visit is the only one
      if (!save) save = Save.fresh();
      return save;
    }
    const raw = storageGet(Save.KEY);
    const r = Save.parseStored(raw);
    if (r.problem === 'broken') storageSet(Save.KEY + '.broken', raw); // kept aside, never thrown away
    saveLocked = r.problem === 'newer';
    save = r.save;
    return save;
  }

  function writeSave() {
    if (saveLocked) return false;
    if (STORE_OK) storageSet(Save.KEY, Save.stringify(save));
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

  /** The tree of the character in the plaza: { sp: points not learned, skills } (Save.treeView). */
  function myTree() {
    const c = curChar();
    return c ? Save.treeView(c) : { sp: 0, skills: {} };
  }

  /** Change that tree in the save: fn(job, tree, save) returns true when it changed something. */
  function changeTree(fn) {
    return changeSave((sv) => {
      const c = Save.char(sv, curId);
      if (!c) return false;
      const h = Save.treeView(c);
      const changed = !!fn(c.job, h, sv);
      c.skills = h.skills; // Reset all hands back a new object
      return changed;
    });
  }

  function localDay() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /** Skill points waiting to be learned: shown as a number on the Skills button. */
  function pointsWaiting() {
    if (!SKILLS_ON || !save || saveLocked) return 0;
    const c = curChar();
    if (!c) return 0;
    const h = Save.treeView(c);
    return Skills.canLearnAny(c.job, h) ? h.sp : 0;
  }

  let badgeShown = -1;
  function renderSkillsBtn() {
    const n = pointsWaiting();
    if (n === badgeShown) return;
    badgeShown = n;
    $('skillsBadge').textContent = n > 0 ? String(n) : '';
    if (n > 0) show('skillsBadge');
    else hide('skillsBadge');
  }

  // ------------------------------------------------------------ the skill tree panel

  function openSkills() {
    loadSave();
    const id = curJob(), h = myTree(), nodes = Skills.tree(id);
    const first = nodes.find((nd) => Skills.learnBlock(id, h, nd.slot) === null) || nodes[0];
    selSlot = first ? first.slot : null;
    grown = null;
    disarmReset();
  }

  /** can: one more level now | max | lock: a slot it needs is not there yet | idle: not now. */
  function nodeState(h, nd) {
    const lv = h.skills[nd.slot] || 0;
    if (lv >= nd.max) return 'max';
    if (!Skills.needMet(nd, h.skills)) return 'lock';
    return !saveLocked && Skills.learnBlock(curJob(), h, nd.slot) === null ? 'can' : 'idle';
  }

  function nodeEl(h, nd) {
    const id = curJob(), lv = h.skills[nd.slot] || 0, st = nodeState(h, nd), name = t(Skills.nameKey(id, nd.slot));
    const b = el('button', 'node ' + st + (nd.slot === selSlot ? ' sel' : ''));
    b.type = 'button';
    b.dataset.slot = nd.slot;
    b.setAttribute('aria-label', t('pips.aria', { name: name, lv: lv, max: nd.max }));
    const top = el('span', 'n-top');
    top.append(richEl('span', 'n-icon', picMark(slotCode(id, nd.slot)), 'node'), el('span', 'n-name', name), el('span', 'n-mark', st === 'can' ? '＋' : st === 'max' ? '◆' : ''));
    b.append(top);
    if (st === 'lock') {
      // 🔒 and the slot it needs, with one dot per level it needs: filled as far as that slot has come
      const need = nd.need.find((q) => (h.skills[q[0]] || 0) < q[1]);
      const n = richEl('span', 'n-need', '🔒 ' + picMark(slotCode(id, need[0])) + ' ', 'need');
      n.append(pipsEl('need-dots', Math.min(h.skills[need[0]] || 0, need[1]), need[1]));
      b.append(n);
    } else {
      const bot = el('span', 'n-bot'), dots = el('span', 'dots');
      const from = grown && Object.prototype.hasOwnProperty.call(grown, nd.slot) ? grown[nd.slot] : lv;
      for (let i = 0; i < nd.max; i++) {
        const d = el('i', i < lv ? 'on' : null);
        if (i >= from && i < lv && !reduceMotion) d.classList.add('new'); // the dot you just filled
        dots.append(d);
      }
      bot.append(dots); // the dots are the level: no numbers next to them
      b.append(bot);
    }
    b.addEventListener('click', () => learnOne(nd.slot));
    return b;
  }

  function renderSkills() {
    if (!SKILLS_ON || !save || !curChar()) return;
    const id = curJob(), h = myTree(), tier = Skills.TIERS[0];
    setRich($('skillsHero'), picMark(id) + ' ' + t('hero.' + id + '.name'), 'hero');
    $('skillsPoints').textContent = t('skills.points', { n: h.sp });
    $('btnAuto').disabled = saveLocked || Skills.autoPreview(id, h) === 0;
    $('btnResetAll').disabled = saveLocked || Skills.used(id, h.skills, tier.tier) === 0;
    if ($('btnResetAll').disabled) disarmReset();
    $('skillsLocked').classList.toggle('hidden', !saveLocked);
    const used = Skills.used(id, h.skills, tier.tier), full = used >= tier.cap;
    const title = $('tierTitle');
    title.textContent = (full ? '◆ ' : '') + t('skills.tierTitle', { name: t('skills.tier1'), a: used, b: tier.cap });
    title.classList.toggle('full', full);
    const grid = $('treeGrid');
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
    renderDetail(h);
    grown = null;
  }

  /** The bar under the tree: the chosen slot now and after one more level. */
  function renderDetail(h) {
    const id = curJob();
    const nd = Skills.node(id, selSlot) || Skills.tree(id)[0];
    if (!nd) return;
    selSlot = nd.slot;
    const lv = h.skills[nd.slot] || 0, max = lv >= nd.max;
    const cur = Skills.amountText(nd, lv);
    setRich($('sdIcon'), picMark(slotCode(id, nd.slot)), 'detail');
    $('sdFx').textContent = t(Skills.effectKey(id, nd.slot), { // its level is the dots on the slot above
      v: max ? cur : t('skills.change', { a: cur, b: Skills.amountText(nd, lv + 1) }),
    });
    const blockers = Skills.unlearnBlockers(id, h.skills, nd.slot);
    $('btnMinus').disabled = saveLocked || lv === 0 || blockers.length > 0;
    const plus = $('btnPlus');
    plus.textContent = t('skills.plus'); // one point a level, said once behind ⓘ Rules
    plus.disabled = saveLocked || Skills.learnBlock(id, h, nd.slot) !== null;
    setRich($('sdBlock'), lv > 0 && blockers.length
      ? t('skills.undoFirst', { names: blockers.map((x) => picMark(slotCode(id, x))).join(' ') }) // the slots above it, by their pictures
      : '', 'block');
  }

  /** A click on a slot: learn one level when it can, and show that slot in the bar either way. */
  function learnOne(slot) {
    let before = 0;
    const ok = changeTree((job, h, sv) => {
      before = h.skills[slot] || 0;
      if (!Skills.learn(job, h, slot)) return false;
      sv.stats.learn++;
      Save.noteFull(sv, curId);
      return true;
    });
    selSlot = slot;
    grown = ok ? { [slot]: before } : null;
    renderSkills();
  }

  function unlearnOne() {
    const slot = selSlot;
    changeTree((job, h, sv) => {
      if (!Skills.unlearn(job, h, slot)) return false;
      sv.stats.minus++;
      return true;
    });
    renderSkills();
  }

  function autoAssign() {
    let before = null;
    const ok = changeTree((job, h, sv) => {
      before = Object.assign({}, h.skills);
      if (Skills.autoAssign(job, h) === 0) return false;
      sv.stats.auto++;
      Save.noteFull(sv, curId);
      return true;
    });
    if (ok) {
      grown = {};
      for (const nd of Skills.tree(curJob())) grown[nd.slot] = before[nd.slot] || 0;
    }
    renderSkills();
  }

  // ↺ hands every point back on its second press within DEL_MS, the way 🗑 deletes on the desk:
  // the first press only marks it (orange, dashed, pulsing).
  let resetArmed = null;
  function pressReset() {
    const b = $('btnResetAll');
    if (b.disabled) return;
    if (resetArmed) {
      disarmReset();
      resetAllSkills();
      return;
    }
    resetArmed = setTimeout(disarmReset, DEL_MS);
    b.classList.add('armed');
    b.setAttribute('aria-label', t('skills.resetSure'));
    b.title = t('skills.resetSure');
  }
  function disarmReset() {
    if (!resetArmed) return;
    clearTimeout(resetArmed);
    resetArmed = null;
    const b = $('btnResetAll');
    b.classList.remove('armed');
    b.setAttribute('aria-label', t('skills.resetAll'));
    b.title = t('skills.resetAll');
  }

  function resetAllSkills() {
    changeTree((job, h, sv) => {
      if (Skills.resetAll(job, h) === 0) return false;
      sv.stats.reset++;
      return true;
    });
    renderSkills();
  }

  // ------------------------------------------------------------ back up and restore

  function showRestoreMsg(text, kind) {
    const m = setRich($('restoreMsg'), text, 'msg');
    m.className = 'restore-msg' + (kind ? ' ' + kind : '');
  }

  function openSavePanel() {
    $('gearMenu').open = false;
    $('codeIn').value = '';
    $('codeOut').value = '';
    hide('codeOut');
    $('codeMsg').textContent = '';
    pendingRestore = null;
    lastBadCode = '';
    $('btnRestore').disabled = true;
    showRestoreMsg('', '');
    openPanel('saveOv');
  }

  function previewText(sv) {
    const sum = Save.summary(sv);
    return t('save.preview', {
      n: sum.runs,
      chars: sum.chars.map((c) => (Skills.LEVELS ? t('save.previewChar', { icon: picMark(c.job), lv: c.lv }) : picMark(c.job))).join(t('save.previewSep')),
    });
  }

  /** Check a pasted code or a backup file. counted: it came from a paste or a file, so a refusal counts in My Stats. */
  function checkCode(text, counted) {
    const code = String(text || '').trim();
    pendingRestore = null;
    $('btnRestore').disabled = true;
    if (!code) {
      showRestoreMsg('', '');
      return;
    }
    const r = Save.decode(code);
    if (r.ok) {
      pendingRestore = r.save;
      $('btnRestore').disabled = saveLocked;
      showRestoreMsg(previewText(r.save), 'ok');
      return;
    }
    showRestoreMsg(t('save.bad.' + r.reason), 'bad');
    if (counted && code !== lastBadCode) {
      lastBadCode = code;
      changeSave((sv) => { sv.stats.restoreBad++; return true; });
    }
  }

  function restoreBackup() {
    if (!pendingRestore) return;
    loadSave();
    if (saveLocked) return;
    storageSet(Save.KEY + '.prev', Save.stringify(save)); // the save it replaces, kept aside
    save = Save.restored(save, pendingRestore);
    writeSave();
    pendingRestore = null;
    $('codeIn').value = '';
    $('btnRestore').disabled = true;
    showRestoreMsg(t('save.restored'), 'ok');
    // On the desk or in the maker, the desk under this panel shows the characters it brought back.
    if ((menu === 'desk' || menu === 'create') && Save.known(save).length) {
      hideScreens();
      menu = 'desk';
      renderDesk();
      show('deskOv');
    }
  }

  function downloadBackup() {
    loadSave();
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
    } catch (e) { /* no downloads here: the save code can still be copied */ }
  }

  async function copySaveCode() {
    loadSave();
    const code = Save.encode(save);
    const ok = await copyText(code);
    $('codeMsg').textContent = ok ? t('share.copied') : t('share.copyFail');
    if (!ok) {
      $('codeOut').value = code;
      show('codeOut');
      $('codeOut').select();
    }
  }

  // ------------------------------------------------------------ My Stats

  /** Label and value per row; no dates, lucky words or seals, so it can be pasted anywhere. */
  function statsLines() {
    loadSave();
    const sep = t('skills.listSep');
    return Save.statsRows(save).map((r) => {
      if (r.key === 'stats.char') {
        let v = t('stats.heroVal', { used: r.used, cap: r.cap, n: r.runs });
        if (r.fullAt != null) v += t('stats.heroFull', { at: r.fullAt, after: r.afterFull });
        if (r.levels.length) v += t('stats.heroLv', { list: r.levels.map((x) => slotIcon(r.hero, x.slot) + x.lv).join(' ') });
        return { label: icon(r.hero) + ' ' + (Skills.LEVELS ? t('char.lv', { lv: r.lv }) : t('hero.' + r.hero + '.name')), value: v };
      }
      if (r.key === 'stats.days') {
        return { label: t('stats.days'), value: r.days.length ? r.days.map((d) => t('stats.day', { d: d.day, n: d.runs })).join(sep) : t('stats.none') };
      }
      if (r.key === 'stats.wins') return { label: t('stats.wins'), value: t('stats.winsVal', r.p) };
      if (r.key === 'stats.learn') return { label: t('stats.learn'), value: t('stats.learnVal', r.p) };
      if (r.key === 'stats.back') return { label: t('stats.back'), value: t('stats.backVal', r.p) };
      if (r.key === 'stats.restore') return { label: t('stats.restore'), value: t('stats.restoreVal', r.p) };
      return { label: t(r.key), value: fmtNum(r.p.n) };
    });
  }

  /**
   * My Stats on screen, in the three steps: the runs by the marks the end screen already uses
   * (⛵ runs, ◆ made it to dawn, △ back early), runs per day as bars, each character as its level,
   * a bar of its tree and its runs, then the tree's own buttons with how often they were pressed.
   * The words for each are in its tooltip and in the copied text (statsLines).
   */
  function renderStats() {
    loadSave();
    const box = $('statsBody');
    box.textContent = '';
    const rows = Save.statsRows(save), row = (k) => rows.find((r) => r.key === k);
    const wins = row('stats.wins').p;
    const tiles = el('div', 'st-tiles');
    tiles.append(stTile('', icon('ship'), fmtNum(row('stats.runs').p.n), t('stats.runs')),
      stTile('win', '◆', fmtNum(wins.n) + ' · ' + wins.pct + '%', t('stats.wins')),
      stTile('quit', '△', fmtNum(row('stats.quits').p.n), t('stats.quits')));
    box.append(tiles);
    const days = row('stats.days').days.slice(-14); // the last 14 days that had runs, oldest first
    if (days.length) {
      const top = Math.max(...days.map((d) => d.runs));
      const chart = el('div', 'st-days');
      chart.title = t('stats.days');
      const bars = el('div', 'st-bars');
      for (const d of days) {
        const b = el('span', 'st-bar');
        b.title = t('stats.day', { d: d.day, n: d.runs });
        b.style.setProperty('--h', (d.runs / top).toFixed(3));
        b.append(el('b', null, String(d.runs)), el('i'));
        bars.append(b);
      }
      chart.append(el('span', 'st-ico', '📅'), bars);
      box.append(chart);
    }
    const chars = rows.filter((r) => r.key === 'stats.char');
    if (chars.length) {
      const body = el('tbody');
      for (const r of chars) {
        const tree = el('td', 'st-tree');
        tree.title = t('stats.heroVal', { used: r.used, cap: r.cap, n: r.runs }) +
          (r.fullAt != null ? t('stats.heroFull', { at: r.fullAt, after: r.afterFull }) : '');
        tree.append(barEl('st-track', r.cap ? r.used / r.cap : 0), el('span', null, (r.used >= r.cap ? '◆ ' : '') + r.used + '/' + r.cap));
        const tr = el('tr'), job = richEl('td', 'st-job', picMark(r.hero), 'job');
        tr.append(job, el('td', 'st-lv', Skills.LEVELS ? t('char.lv', { lv: r.lv }) : ''), tree,
          el('td', 'st-runs', icon('ship') + ' ' + fmtNum(r.runs)));
        body.append(tr);
        if (r.levels.length) {
          // the learned skills on a line of their own under the bar, so a full tree fits a phone
          const sub = el('tr', 'st-sub'), slots = richEl('td', 'st-slots', r.levels.map((x) => picMark(slotCode(r.hero, x.slot)) + x.lv).join(' '), 'slots');
          job.rowSpan = 2;
          slots.colSpan = 3;
          sub.append(slots);
          body.append(sub);
        }
      }
      const table = el('table', 'st-chars');
      table.append(body);
      box.append(table);
    }
    const learn = row('stats.learn').p, back = row('stats.back').p;
    const chips = el('div', 'st-chips');
    chips.append(stChip(t('skills.plus'), '×' + fmtNum(learn.a), t('stats.learn')),
      stChip(t('skills.auto'), '×' + fmtNum(learn.b), t('stats.learn')),
      stChip(t('skills.minus'), '×' + fmtNum(back.a), t('stats.back')),
      stChip(t('skills.resetIcon'), '×' + fmtNum(back.b), t('stats.back')),
      stChip('⬆', t('stats.restoreVal', row('stats.restore').p), t('stats.restore')));
    box.append(chips);
  }
  function stTile(cls, mark, value, label) {
    const d = el('div', 'st-tile' + (cls ? ' ' + cls : ''));
    d.title = label;
    d.append(el('span', 'st-mark', mark), el('span', 'st-num', value));
    return d;
  }
  /** One of the tree's buttons, as it looks there, and how often it was pressed. */
  function stChip(face, value, label) {
    const c = el('span', 'st-chip');
    c.title = label;
    c.append(el('span', 'st-face', face), el('span', 'st-n', value));
    return c;
  }

  function statsText() {
    return [t('stats.head', { game: t('game.name') })].concat(statsLines().map((l) => t('stats.line', l))).join('\n');
  }

  function openStats() {
    $('gearMenu').open = false;
    $('statsMsg').textContent = '';
    hide('statsText');
    renderStats();
    openPanel('statsOv');
  }

  // ------------------------------------------------------------ the end line: what the run gave the character

  /** Give the run's experience (and the points of the old rule) to its character and record the run, once per run. */
  function awardRun(st, outcome) {
    loadSave();
    if (saveLocked || !runChar) return null;
    const got = Save.award(save, runChar.id, { kills: st.kills, endReason: st.endReason, endTime: st.endTime });
    Save.recordRun(save, {
      day: localDay(), char: runChar.id, hero: st.hero.id, skills: st.skills, luck: st.fair.playerSeed, seal: st.fair.commitment,
      end: outcome, time: Math.floor(st.endTime), kills: st.kills, lv: st.player.level, exp: got ? got.exp : 0, sp: got ? got.sp : 0,
    });
    writeSave();
    return got;
  }

  /**
   * Levels on: "Lv 4" (▲ when the run took it up a level) and a bar of how far to the next one, no
   * numbers (growth.md); the bar grows from where the run started (growBar). Levels off:
   * "技能點 +3（⏱ +1　🐋 +2）", just "技能點 +n" when the bank cap took some, nothing when none came.
   */
  function renderSpLine() {
    const line = $('spLine'), lvLine = $('lvLine');
    line.textContent = '';
    lvLine.textContent = '';
    hide('spLine');
    hide('lvLine');
    growSeq++;
    if (!spGain) return;
    if (Skills.LEVELS) {
      const c = Save.char(save, runChar.id);
      if (!c) return;
      const num = el('span', 'lv-num', t('char.lv', { lv: spGain.lv0 }));
      const bar = barEl('xp-track', Skills.levelFrac(Math.max(0, c.exp - spGain.exp)));
      lvLine.append(num, bar);
      show('lvLine');
      growBar(num, bar.firstChild, spGain.lv1 > spGain.lv0, spGain.lv1, Skills.levelFrac(c.exp));
      return;
    }
    if (spGain.sp <= 0) return;
    const p = spGain.pts;
    line.append(el('span', 'sp-main', t('end.sp', { n: spGain.sp })));
    if (spGain.sp === p.total) {
      line.append(richEl('span', 'sp-why', p.boss ? t('end.spBoth', { a: p.survive, b: p.boss, boss: picMark(Core.BOSS_TYPE) }) : t('end.spOne', { a: p.survive }), 'why'));
    }
    show('spLine');
  }

  /**
   * Looks only, 0.3 s a step (growth.md): the bar fills from where the run started; when the run
   * took the character up, it fills to the end, the number jumps to the new level with ▲, and the
   * bar fills again from empty to where it is now. It stops on a line that reads by itself; with
   * reduced motion that line comes at once.
   */
  const GROW_WAIT = 400; // ms after the end screen opens, so the eye is there first
  let growSeq = 0;
  function growBar(num, fill, up, lv, frac) {
    const seq = growSeq;
    const width = (f) => (Math.max(0, Math.min(1, f)) * 100).toFixed(1) + '%';
    const land = () => {
      num.textContent = (up ? '▲ ' : '') + t('char.lv', { lv: lv });
      num.classList.toggle('up', up);
    };
    if (reduceMotion) {
      land();
      fill.style.width = width(frac);
      return;
    }
    const at = (ms, fn) => setTimeout(() => { if (seq === growSeq) fn(); }, ms);
    if (!up) {
      at(GROW_WAIT, () => { fill.style.width = width(frac); });
      return;
    }
    at(GROW_WAIT, () => { fill.style.width = '100%'; });
    at(GROW_WAIT + 320, () => {
      land();
      num.classList.add('bump');
      fill.classList.add('instant'); // back to empty at once, then grow again
      fill.style.width = '0%';
      void fill.offsetWidth;
      fill.classList.remove('instant');
      fill.style.width = width(frac);
    });
  }

  /** Looks only, 0.3 s: the points fly into the button back to the plaza, where the tree is. */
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

  const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn']);
  window.addEventListener('keydown', (e) => {
    if (opening) {
      // Any key skips it, but not a modifier alone or a key still held from the maker; the
      // browser's own keys (shortcuts, F1 to F12) keep working. The rest do nothing else, so a
      // held key never presses a button left focused under it.
      if (e.metaKey || e.ctrlKey || e.altKey || /^F\d\d?$/.test(e.key)) return;
      e.preventDefault();
      if (!e.repeat && !MODIFIER_KEYS.has(e.key)) {
        skipKey = e.code;
        endOpening();
      }
      return;
    }
    if (skipKey && e.repeat && e.code === skipKey) {
      e.preventDefault();
      return;
    }
    const tag = e.target && e.target.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA';
    // ⚙️, its items and the language buttons: Enter works them, never the screen under them
    const corner = !!(e.target && e.target.closest && e.target.closest('#langBox'));
    if (panelOpen()) {
      if (e.code === 'Escape' || (e.code === 'KeyK' && !typing && visible('skillsOv'))) {
        e.preventDefault();
        closePanels(); // K closes the skill tree it opened
      }
      return;
    }
    if (e.code === 'Escape' && $('gearMenu').open) {
      e.preventDefault();
      $('gearMenu').open = false;
      return;
    }
    if (menu) {
      if (!typing) menuKey(e, tag, corner);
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
        startRun();
        return;
      }
      if (e.code === 'KeyK' && SKILLS_ON) {
        e.preventDefault();
        openPanel('skillsOv');
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        showDesk();
      }
      return;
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
        chooseCard(+m[1] - 1);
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
    if (e.code === skipKey) skipKey = '';
  });
  // A tap or a click skips the opening. On click, after the finger is up, so the plaza's buttons
  // that appear under it never get it; not in its first moment, so a double click on ▶ does not.
  window.addEventListener('click', (e) => {
    if (!opening || performance.now() - opening.at < 400) return;
    e.preventDefault();
    e.stopPropagation();
    endOpening();
  }, true);

  /**
   * Keys on the desk: Enter steps in as the character played last (a focused map or 🗑 does its
   * own thing). In the maker: Enter makes the character, Esc goes back to the desk, 1 to 4 pick a job.
   */
  function menuKey(e, tag, corner) {
    if (menu === 'desk') {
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
        if (m && Core.HEROES[+m[1] - 1]) pickJob(Core.HEROES[+m[1] - 1].id);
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
  });
  window.addEventListener('resize', () => {
    resize();
    // Resizing clears the canvas: draw again at once instead of waiting for the next frame.
    try { render(lastNow / 1000); } catch (err) { console.error(err); }
  });

  document.querySelectorAll('#langSwitch button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  PANELS.forEach((id) => $(id).addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closePanels();
  }));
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
  $('btnAgain').addEventListener('click', startRun);
  $('btnLobby').addEventListener('click', showLobby);
  $('btnShare').addEventListener('click', async () => {
    const ok = await copyText(shareText);
    $('shareMsg').textContent = ok ? t('share.copied') : t('share.copyFail');
    if (!ok) show('shareText'); // let the player select it by hand
  });
  $('btnVerify').addEventListener('click', runVerify);
  if (SKILLS_ON) $('btnSkills').addEventListener('click', () => openPanel('skillsOv'));
  else hide('btnSkills');
  $('btnDesk').addEventListener('click', showDesk);
  $('btnMake').addEventListener('click', makeNow);
  $('btnMakeBack').addEventListener('click', showDesk);
  // A press anywhere but the waiting 🗑 lets it go.
  document.addEventListener('click', (e) => {
    if (armed && !(e.target && e.target.closest && e.target.closest('.map-del.armed'))) disarm();
  });

  // The skill tree; ⚙️ with back up and restore and My Stats.
  $('btnSkillsClose').addEventListener('click', closePanels);
  $('btnAuto').addEventListener('click', autoAssign);
  $('btnPlus').addEventListener('click', () => { if (selSlot) learnOne(selSlot); });
  $('btnMinus').addEventListener('click', unlearnOne);
  $('btnResetAll').addEventListener('click', pressReset);
  $('btnSaveOpen').addEventListener('click', openSavePanel);
  $('btnStatsOpen').addEventListener('click', openStats);
  document.addEventListener('click', (e) => {
    const m = $('gearMenu');
    if (m.open && !m.contains(e.target)) m.open = false;
    if (resetArmed && e.target !== $('btnResetAll')) disarmReset(); // a press anywhere else lets ↺ go
  });
  $('btnSaveClose').addEventListener('click', closePanels);
  $('btnStatsClose').addEventListener('click', closePanels);
  $('btnBackup').addEventListener('click', downloadBackup);
  $('btnCopyCode').addEventListener('click', copySaveCode);
  $('codeIn').addEventListener('input', (e) => {
    checkCode(e.target.value, e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop');
  });
  $('btnPickFile').addEventListener('click', () => {
    $('fileIn').value = '';
    $('fileIn').click();
  });
  $('fileIn').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    let text = '';
    try { text = file.size > 2000000 ? '' : await file.text(); } catch (err) { text = ''; }
    $('codeIn').value = text.trim();
    checkCode(text.trim() || '?', true);
  });
  $('btnRestore').addEventListener('click', restoreBackup);
  $('btnCopyStats').addEventListener('click', async () => {
    const text = statsText();
    const ok = await copyText(text);
    $('statsMsg').textContent = ok ? t('share.copied') : t('share.copyFail');
    if (!ok) {
      $('statsText').textContent = text;
      show('statsText');
    }
  });
  // Another tab changed the save: show what it wrote (a character gone from the plaza: see frame).
  window.addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== Save.KEY) return;
    loadSave();
    if (menu === 'desk') {
      if (Save.known(save).length || saveLocked) renderDesk();
      else showCreate();
    }
    if (visible('skillsOv')) renderSkills();
    if (visible('statsOv')) renderStats();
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
  document.body.classList.add(Skills.LEVELS ? 'levels-on' : 'levels-off'); // which rules the skill tree's ⓘ lists
  applyLang();
  showDesk();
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
      get screen() { return opening ? 'opening' : state ? 'run' : menu || (lobby ? 'plaza' : ''); }, // desk, create, opening, plaza or run
      get make() { return make; },
      get boxes() { return drawnBoxes.slice(); }, // plaza labels drawn last frame, CSS pixels
      screenOf: (x, y) => (lobby && !state ? toScreen(lobbyView(), x, y) : null), // plaza world point to CSS pixels
      get plain() { return plain; },
      set plain(v) { plain = !!v; lateFrames = 0; }, // speed pages hold the full look on, or the plain one
      Core: Core, Fair: Fair, Lobby: Lobby, Skills: Skills, Save: Save,
    };
  }
})();
