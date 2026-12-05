/*
 * game.js: rendering, input and UI. The page opens in the plaza (positions and rules
 * in lobby.js); a run follows game-core.js, draws come from fair.js, text from i18n.js.
 * The skill tree's rules are in skills.js and the save's format in save.js; this file
 * only shows them and keeps the save in this browser.
 */
(function () {
  'use strict';

  const Fair = window.Fair;
  const Core = window.GameCore;
  const Lobby = window.Lobby;
  const I18N = window.I18N;
  const Skills = window.Skills;
  const Save = window.Save;
  // The skill tree's switch lives in skills.js. Off: no tree in the plaza, runs ignore skills,
  // and the save is neither read nor written (whatever is stored stays as it is).
  const SKILLS_ON = !!(Skills && Skills.ON && Save);
  const DT = Core.DT;
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ------------------------------------------------------------ storage and language

  // The keys keep the game's first name, so choices made before 12/6 still load.
  const LANG_KEY = 'trending-defense.lang.v0';
  const HERO_KEY = 'trending-defense.hero.v1';  // the job you picked last
  const SEEN_KEY = 'trending-defense.seen.v1';  // set once you have moved: no more controls hint

  function storageGet(k) {
    try { return window.localStorage.getItem(k); } catch (e) { return null; }
  }
  function storageSet(k, v) {
    try { window.localStorage.setItem(k, v); } catch (e) { /* storage blocked: the game still works */ }
  }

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
  /** label keys from the log: "star#2" (level-up item) or "bomb" (crate prize). */
  function itemName(label) {
    if (label === 'heal30') return t('item.heal30', { pct: Math.round(Core.HEAL_FALLBACK * 100) });
    const m = /^([a-z]+)#(\d+)$/.exec(label || '');
    if (m) return t('item.lv', { name: t('name.' + m[1]), lv: m[2] });
    return label ? t('chest.' + label) : '?';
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
    document.title = t('doc.title');
    document.querySelectorAll('[data-i18n]').forEach((node) => { node.textContent = t(node.dataset.i18n); });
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
    if (SKILLS_ON) {
      if (visible('skillsOv')) renderSkills();
      if (visible('statsOv')) renderStats();
      if (visible('saveOv')) checkCode($('codeIn').value, false);
    }
    slotSig = '';
    hudCache = {};
  }

  // ------------------------------------------------------------ art
  // Every picture comes from this one table, by a fixed code: jobs, attacks, boosts, crate
  // prizes, monsters, pickups, the plaza, dawn, the skill slots and the level-up card marks.
  // For now most are emoji; new art replaces an entry here and nothing else.
  // size: drawn size in world units.
  const ART = {
    pioneer: { emoji: '🛡️' }, lookout: { emoji: '🏹' }, stargazer: { emoji: '🔭' }, lamplighter: { emoji: '🏮' },
    slash: { emoji: '🗡️' }, arrow: { emoji: '🎯' }, star: { emoji: '🌠' }, lamp: { emoji: '🔆' },
    stew: { emoji: '🍲' }, tailwind: { emoji: '💨' }, courage: { emoji: '💪' }, lodestone: { emoji: '🧲' },
    heal: { emoji: '🩹' }, vacuum: { emoji: '✨' }, bomb: { emoji: '💥' }, legend: { emoji: '🌟' }, heal30: { emoji: '🩹' },
    snakelet: { emoji: '🐍', size: 28 }, lacedragon: { emoji: '🦎', size: 32 }, flyfish: { emoji: '🐟', size: 30 },
    crab: { emoji: '🦀', size: 40 }, serpent: { emoji: '🐉', size: 78 }, islandfish: { emoji: '🐋', size: 184 },
    light: { glyph: '✦', draw: drawLight }, crate: { emoji: '📦', size: 34 }, dawn: { emoji: '🌅' },
    ship: { emoji: '⛵', size: 96 }, board: { draw: drawBoardPost }, lighthouse: { draw: drawLighthouse },
    'slot.power': { emoji: '⚔️' }, 'slot.area': { emoji: '⭕' }, 'slot.speed': { emoji: '⏩' },
    'slot.hp': { emoji: '🧥' }, 'slot.move': { emoji: '👟' }, 'slot.pickup': { emoji: '🕸️' },
    // A level-up card says what kind it is by shape (new, upgrade, boost, heal), not by words,
    // and what an upgrade changes by picture: damage, size, seconds between attacks, healing.
    'cat.weapon_new': { glyph: '✚' }, 'cat.weapon_up': { glyph: '▲' }, 'cat.passive': { glyph: '●' }, 'cat.fallback': { glyph: '♥' },
    'stat.dmg': { emoji: '⚔️' }, 'stat.arc': { glyph: '⭕' }, 'stat.blast': { glyph: '⭕' }, 'stat.radius': { glyph: '⭕' },
    'stat.cd': { emoji: '⏱' }, 'stat.heal': { glyph: '♥' },
  };
  /** The text form of a code's picture, for buttons, tables and the HUD. */
  function icon(code) {
    const a = ART[code];
    return (a && (a.emoji || a.glyph)) || '';
  }
  /** A skill slot's picture: the job's own one when it has one, else the shared one. */
  function slotIcon(job, slot) {
    return icon('slot.' + job + '.' + slot) || icon('slot.' + slot);
  }
  /** Draw a code's picture centred at (x, y) in the current transform. */
  function drawArt(code, x, y, size, flash, extra) {
    const a = ART[code];
    if (!a) return;
    if (a.draw) a.draw(x, y, size || a.size, extra);
    else drawSprite(sprite(a.emoji, size || a.size || 32, flash), x, y);
  }
  const UI_FONT = getComputedStyle(document.documentElement).getPropertyValue('--font') || 'sans-serif';
  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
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
  let sandTiles = [];

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    VW = window.innerWidth;
    VH = window.innerHeight;
    canvas.width = Math.round(VW * dpr);
    canvas.height = Math.round(VH * dpr);
    canvas.style.width = VW + 'px';
    canvas.style.height = VH + 'px';
    sprRes = dpr;
    spriteCache.clear();
    sandTiles = makeSandTiles();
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

  /** Night sand: a few tiles of pebbles and foam, drawn once per screen size. */
  function makeSandTiles() {
    const out = [];
    for (let v = 0; v < 4; v++) {
      const T = TILE;
      const c = document.createElement('canvas');
      c.width = Math.ceil(T * dpr);
      c.height = Math.ceil(T * dpr);
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      let h = 0x9e3779b9 ^ (v * 0x85ebca6b);
      const rnd = () => {
        h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
        h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
        return ((h ^= h >>> 15) >>> 0) / 4294967296;
      };
      for (let i = 0; i < 26; i++) {
        g.beginPath();
        g.ellipse(rnd() * T, rnd() * T, 1.5 + rnd() * 3, 1 + rnd() * 2, rnd() * 3, 0, Math.PI * 2);
        g.fillStyle = 'rgba(214,196,160,' + (0.05 + rnd() * 0.06).toFixed(3) + ')';
        g.fill();
      }
      if (v % 2 === 0) {
        const y = 60 + rnd() * (T - 120), x0 = 30 + rnd() * 60, w = 120 + rnd() * 100;
        g.beginPath();
        g.moveTo(x0, y);
        g.bezierCurveTo(x0 + w * 0.3, y - 14, x0 + w * 0.7, y + 14, x0 + w, y);
        g.strokeStyle = 'rgba(200,225,255,0.07)';
        g.lineWidth = 3;
        g.stroke();
      }
      out.push(c);
    }
    return out;
  }

  const TILE = 280;
  function hash2(i, j) {
    let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }
  /** The beach behind everything, for the world rectangle (camX, camY, w, h). */
  function drawBeach(camX, camY, w, h) {
    ctx.fillStyle = '#1a1c2c';
    ctx.fillRect(camX, camY, w, h);
    const i0 = Math.floor(camX / TILE), i1 = Math.floor((camX + w) / TILE);
    const j0 = Math.floor(camY / TILE), j1 = Math.floor((camY + h) / TILE);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) ctx.drawImage(sandTiles[hash2(i, j) & 3], i * TILE, j * TILE, TILE, TILE);
    }
  }

  // Pictures drawn in code rather than from an emoji (their ART entries point here).

  /** A glimmer: a soft dot of light, bigger for bigger values (size: 0, 1 or 2). */
  function drawLight(x, y, size) {
    const tier = size || 0, r = tier === 2 ? 11 : tier === 1 ? 8 : 6;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
    glow.addColorStop(0, 'rgba(255,248,220,0.95)');
    glow.addColorStop(0.35, 'rgba(255,214,120,0.75)');
    glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.beginPath();
    ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
    ctx.fillStyle = glow;
    ctx.fill();
  }

  /** The guild notice board: a plank on two posts (the notice itself is a label). */
  function drawBoardPost(x, y) {
    ctx.fillStyle = '#5a4630';
    ctx.fillRect(x - 40, y + 8, 7, 56);
    ctx.fillRect(x + 33, y + 8, 7, 56);
    roundRect(ctx, x - 52, y - 30, 104, 48, 4);
    ctx.fillStyle = '#6b5236';
    ctx.fill();
    ctx.strokeStyle = '#3d2e1e';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y + 64, 50, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
  }

  /** The lighthouse: a striped tower whose beam sweeps slowly (tm: seconds, 0 when motion is reduced). */
  function drawLighthouse(x, y, size, tm) {
    const top = y - 92;
    const beam = (tm || 0) * 0.8;
    ctx.save();
    ctx.translate(x, top);
    ctx.rotate(Math.sin(beam) * 0.9);
    const g = ctx.createLinearGradient(0, 0, 220, 0);
    g.addColorStop(0, 'rgba(255,236,170,0.32)');
    g.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(220, -34);
    ctx.lineTo(220, 34);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(x - 24, y + 40);
    ctx.lineTo(x - 14, top + 10);
    ctx.lineTo(x + 14, top + 10);
    ctx.lineTo(x + 24, y + 40);
    ctx.closePath();
    ctx.fillStyle = '#d9d4c8';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#3b4a6b';
    for (let k = 0; k < 3; k++) ctx.fillRect(x - 30, top + 30 + k * 36, 60, 16);
    ctx.restore();
    roundRect(ctx, x - 18, top - 12, 36, 24, 5);
    ctx.fillStyle = '#ffe9a8';
    ctx.fill();
    ctx.strokeStyle = '#3b4a6b';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 22, top - 12);
    ctx.lineTo(x, top - 30);
    ctx.lineTo(x + 22, top - 12);
    ctx.closePath();
    ctx.fillStyle = '#3b4a6b';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y + 42, 34, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
  }

  // ------------------------------------------------------------ state

  let state = null;        // the run; null while you are in the plaza
  let lobby = null;        // the plaza from lobby.js; positions in world units
  let paused = false;
  let acc = 0;
  let lastNow = 0;
  let shownSeq = -1;       // offer currently on screen (level-up or crate)
  let endShown = false;
  const savedHero = storageGet(HERO_KEY);
  const heroNow = Save && Save.RENAMED[savedHero] ? Save.RENAMED[savedHero] : savedHero; // a hero id from before 12/6
  let selectedHero = Core.HEROES.some((h) => h.id === heroNow) ? heroNow : Core.HEROES[0].id;
  const keys = new Set();
  // Touch and mouse: hold anywhere and drag to move, like a floating stick.
  const STICK_R = 56;
  let stick = null;        // { id, x0, y0, x, y, far } in CSS pixels; far: moved too much to be a tap

  // The skill tree and the save (only used while SKILLS_ON).
  let save = null;          // the save as last read from this browser
  let saveLocked = false;   // a newer version wrote it: show it, never write over it
  let selSlot = null;       // the slot in the tree's detail bar
  let grown = null;         // { slot: level before } for the dots that just filled (looks only)
  let spGain = null;        // what the run that just ended added: { got, pts }
  let flyTimer = null;
  let pendingRestore = null; // a checked backup, waiting for "Restore"
  let lastBadCode = '';

  // UI-only effects. These use Math.random: looks only, never game results.
  let dmgNums = [], booms = [], slashes = [], trails = [], heals = [];
  let shakeT = 0, hurtT = 0, bombT = 0, bannerT = 0, healT = 0;

  // ------------------------------------------------------------ the plaza (lobby)

  const media = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
  const reduceMotion = media('(prefers-reduced-motion: reduce)');
  const touchFirst = media('(hover: none) and (pointer: coarse)');
  const PANELS = ['skillsOv', 'saveOv', 'statsOv'];
  const OVER = ['saveOv', 'statsOv'];  // open on top of the skill tree; closing one goes back to it
  let hintOn = !storageGet(SEEN_KEY); // the controls hint shows until you first move
  let lobbyFx = [];                    // job-switch bursts: looks only
  let labelHits = [];                  // screen boxes of the plaza labels, so a tap on a label counts
  let drawnBoxes = [];                 // every label drawn on the plaza last frame (the test page checks overlaps)
  let hoverId = null;

  function randomSeedWord() {
    const words = t('seedWords').split(',');
    return words[Fair.randomUint32() % words.length] + (10 + (Fair.randomUint32() % 90));
  }

  function selectHero(id) {
    if (id === selectedHero || !Core.HEROES.some((h) => h.id === id)) return;
    selectedHero = id;
    storageSet(HERO_KEY, id);
    if (lobby) {
      lobby.me.heroId = id;
      if (!reduceMotion) lobbyFx.push({ x: lobby.me.x, y: lobby.me.y, age: 0 });
    }
  }

  function markSeen() {
    if (!hintOn) return;
    hintOn = false;
    storageSet(SEEN_KEY, '1');
  }

  function panelOpen() { return PANELS.some(visible); }
  function closePanels() { PANELS.forEach(hide); }
  /** Close the panel on top: one over the skill tree first, then everything. */
  function closeTop() {
    const top = OVER.find(visible);
    if (top) hide(top);
    else closePanels();
  }
  function openPanel(id) {
    if (OVER.indexOf(id) === -1) closePanels();
    else OVER.forEach(hide);
    keys.clear();
    stick = null;
    if (id === 'skillsOv') {
      openSkills();
      renderSkills();
    }
    show(id);
  }

  function showLobby() {
    state = null;
    paused = false;
    endShown = false;
    clearTimeout(chestTimer);
    stopFly();
    ['hud', 'levelOv', 'chestOv', 'pauseOv', 'endOv', 'banner', 'bossBar'].forEach(hide);
    closePanels();
    lobby = Lobby.createLobby(selectedHero, VW, VH);
    lobbyFx = [];
    keys.clear();
    stick = null;
    show('lobbyUi');
  }

  function lobbyStep(dt) {
    lobbyFx = lobbyFx.filter((f) => (f.age += dt) < 0.3);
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
    return !!s && (s.kind === 'ship' || (s.kind === 'hero' && s.hero !== selectedHero));
  }

  /** Walking into a spot or tapping it. */
  function actOn(s) {
    if (state || !actionable(s)) return;
    if (s.kind === 'ship') startRun();
    else if (s.kind === 'hero') selectHero(s.hero);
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
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (VW / 2 - v.cx * s), dpr * (VH / 2 - v.cy * s));
    sprRes = dpr * s;
    drawPlaza(lobby.plaza, tm);
    for (const sp of spots) {
      if (sp.kind === 'ship') drawDock(sp, tm);
      else if (sp.kind === 'lighthouse') drawArt('lighthouse', sp.x, sp.y, 0, false, tm);
      else if (sp.kind === 'board') drawArt('board', sp.x, sp.y);
    }
    // Jobs and me back to front, so whoever is lower on screen stands in front.
    const figures = spots.filter((sp) => sp.kind === 'hero').map((sp) => ({ y: sp.y, spot: sp }));
    figures.push({ y: lobby.me.y, spot: null });
    figures.sort((a, b) => a.y - b.y);
    for (const f of figures) {
      if (f.spot) drawPedestal(f.spot, tm);
      else drawAvatar(lobby.me, tm);
    }
    drawLobbyFx();
    sprRes = dpr;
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
    ctx.fillStyle = '#4a3a28';
    ctx.fillRect(pl.x0, shore - 4, pl.w, 8);
    const fog = ctx.createRadialGradient(0, shore * 0.3, Math.min(pl.w, pl.h) * 0.35, 0, shore * 0.3, Math.max(pl.w, pl.h) * 0.75);
    fog.addColorStop(0, 'rgba(200,210,230,0)');
    fog.addColorStop(1, 'rgba(200,210,230,0.12)');
    ctx.fillStyle = fog;
    ctx.fillRect(pl.x0, pl.y0, pl.w, pl.h);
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
    drawArt('ship', x, y - 18 + Math.sin(tm * 1.6) * 3);
  }

  /** A job with its starting attack circling it. */
  function drawFigure(heroId, x, y, tm, phase) {
    drawArt(heroId, x, y, 44);
    const hero = Core.HEROES.find((h) => h.id === heroId);
    const a = tm * 1.8 + phase;
    drawArt(hero.weapon, x + Math.cos(a) * 30, y + 6 + Math.sin(a) * 12, 18);
  }

  function drawPedestal(sp, tm) {
    const mine = sp.hero === selectedHero; // you are this job, so its stand is empty
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + 20, 34, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = mine ? 'rgba(255,255,255,0.03)' : 'rgba(143,179,255,0.16)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = mine ? 'rgba(143,179,255,0.35)' : 'rgba(143,179,255,0.75)';
    if (mine) ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!mine) drawFigure(sp.hero, sp.x, sp.y - 6, tm, sp.x * 0.02);
  }

  function drawAvatar(a, tm) {
    ctx.beginPath();
    ctx.ellipse(a.x, a.y + 18, 18, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fill();
    const bob = a.moving ? -Math.abs(Math.sin(tm * 12)) * 4 : 0;
    drawFigure(a.heroId, a.x, a.y + bob, tm, 0);
  }

  function drawLobbyFx() {
    for (const f of lobbyFx) {
      const k = f.age / 0.3;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 14 + 46 * k, 0, Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,209,102,' + (0.9 * (1 - k)).toFixed(3) + ')';
      ctx.stroke();
    }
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
      note(drawNotice(t('board.effect', { icon: icon('light'), pct: Math.round(Core.EVENT.bonus * 100) }), p.x, p.y, ui), sp.id);
    } else if (sp.kind === 'hero') {
      if (sp.hero === selectedHero) return;
      p = toScreen(v, sp.x, sp.y + 50);
      box = pill(t('lobby.swap', { name: t('hero.' + sp.hero + '.name') }), p.x, p.y, {
        size: 14 * ui, bold: true, padX: 10 * ui, padY: 5 * ui, fill: 'rgba(10,12,28,0.85)',
        stroke: hot ? '#ffffff' : 'rgba(143,179,255,0.85)', lineWidth: hot ? 3 : 1.5, color: '#eef1ff',
      });
    }
    note(box, sp.id);
    if (box && sp.tap) labelHits.push({ spot: sp, box: box });
  }

  /** This week's guild notice, pinned to the board. Returns its box. */
  function drawNotice(text, x, y, ui) {
    const f = Math.round(16 * ui);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 ' + f + 'px ' + UI_FONT;
    const w = Math.ceil(ctx.measureText(text).width + 24 * ui), h = Math.round(34 * ui);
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
    ctx.fillText(text, x, y + 1);
    return { x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 };
  }

  function drawAvatarLabels(v, a, ui) {
    const p = toScreen(v, a.x, a.y);
    const y = p.y + 34 * v.scale + 12 * ui; // just under the feet
    note(pill(t('hero.' + a.heroId + '.name'), p.x, y, {
      size: 13 * ui, bold: true, padX: 9 * ui, padY: 3 * ui, fill: 'rgba(10,12,28,0.8)', stroke: 'rgba(255,255,255,0.35)', color: '#ffffff',
    }), 'me');
    if (hintOn) {
      note(pill(t(touchFirst ? 'lobby.hintTouch' : 'lobby.hintKeys'), p.x, y + 27 * ui, {
        size: 13 * ui, bold: true, padX: 10 * ui, padY: 5 * ui, fill: 'rgba(255,209,102,0.14)', stroke: '#ffd166', dash: [4, 3], color: '#ffd166',
      }), 'me-hint');
    }
  }

  // ------------------------------------------------------------ run lifecycle

  function startRun() {
    // Every draw of the run is sealed before it starts: the seal of a fresh secret code is fixed
    // here and kept with the run; the end screen opens it behind ⓘ.
    const S = Fair.newServerSeed();
    const opts = {
      heroId: selectedHero, serverSeed: S, playerSeed: randomSeedWord(), commitment: Fair.commit(S),
      gameplaySeed: Fair.randomUint32(), viewW: VW, viewH: VH,
    };
    if (SKILLS_ON) opts.skills = runSkills(); // fixed for the whole run, and written into its record
    state = Core.createGame(opts);
    markSeen();
    paused = false;
    acc = 0;
    shownSeq = -1;
    endShown = false;
    dmgNums = []; booms = []; slashes = []; trails = []; heals = [];
    shakeT = hurtT = bombT = bannerT = healT = 0;
    slotSig = '';
    hudCache = {};
    keys.clear();
    stick = null;
    hoverId = null;
    canvas.style.cursor = '';
    clearTimeout(chestTimer);
    stopFly();
    ['lobbyUi', 'endOv', 'levelOv', 'chestOv', 'pauseOv', 'banner', 'bossBar'].forEach(hide);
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
    b.textContent = text;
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
        case 'hurt': shakeT = 0.28; hurtT = 0.3; break;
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
        case 'elite': showBanner(t('banner.big', { icon: icon(Core.ELITE), name: t('enemy.' + Core.ELITE), prize: icon('crate') })); break;
        case 'boss': showBanner(t('banner.big', { icon: icon(Core.BOSS_TYPE), name: t('enemy.' + Core.BOSS_TYPE), prize: icon('dawn') })); break;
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
    age(slashes, 0.18);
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
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0c0f1d';
    ctx.fillRect(0, 0, VW, VH);
    if (!state) {
      if (lobby) renderLobby(nowSec);
      return;
    }
    const p = state.player;
    let sx = 0, sy = 0;
    if (shakeT > 0) {
      const a = 7 * (shakeT / 0.28);
      sx = (Math.random() * 2 - 1) * a;
      sy = (Math.random() * 2 - 1) * a;
    }
    const camX = p.x - VW / 2 + sx, camY = p.y - VH / 2 + sy;
    ctx.translate(-camX, -camY);
    drawBeach(camX, camY, VW, VH);
    const v = { x0: camX - 140, y0: camY - 140, x1: camX + VW + 140, y1: camY + VH + 140 };
    drawGems(v);
    drawChests(nowSec);
    drawStarMarks();
    drawPulses();
    drawEnemies(v);
    drawShots(v);
    drawTrails();
    drawArrows();
    drawPlayer(nowSec);
    drawSlashes();
    drawFallingStars();
    drawBooms();
    drawHeals();
    drawDamageNumbers();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

  function drawGems(v) {
    const gems = state.gems;
    ctx.font = 'bold 11px ' + UI_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < gems.length; i++) {
      const g = gems[i];
      if (g.x < v.x0 || g.x > v.x1 || g.y < v.y0 || g.y > v.y1) continue;
      const tier = g.v >= 10 ? 2 : g.v >= 3 ? 1 : 0;
      drawArt('light', g.x, g.y, tier);
      if (tier > 0) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.75)';
        ctx.strokeText(String(g.v), g.x + 11, g.y - 11);
        ctx.fillStyle = '#fff';
        ctx.fillText(String(g.v), g.x + 11, g.y - 11);
      }
    }
  }

  function drawChests(nowSec) {
    for (const c of state.chests) {
      const bob = Math.sin(nowSec * 4 + c.id) * 3;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 26 + Math.sin(nowSec * 6) * 3, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,209,102,0.7)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      drawArt('crate', c.x, c.y + bob);
    }
  }

  /** The lantern's light: a warm ring going out from you, lighting the sand inside it. */
  function drawPulses() {
    const p = state.player;
    const life = Core.WEAPONS.lamp.expand + 0.25;
    for (const pu of state.pulses) {
      const a = Math.max(0, 1 - pu.age / life), r = Math.max(1, pu.r);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, 'rgba(255,214,120,0)');
      g.addColorStop(1, 'rgba(255,214,120,' + (a * 0.18).toFixed(3) + ')');
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,200,90,' + (a * 0.85).toFixed(3) + ')';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,246,210,' + (a * 0.7).toFixed(3) + ')';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawEnemies(v) {
    const es = state.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.dead || e.x < v.x0 || e.x > v.x1 || e.y < v.y0 || e.y > v.y1) continue;
      const size = ART[e.type].size;
      if (e.big) drawBigDecor(e, size);
      drawArt(e.type, e.x, e.y, size, e.flash > 0);
    }
  }

  function drawBigDecor(e, size) {
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r + 8, 0, Math.PI * 2);
    ctx.strokeStyle = e.boss ? 'rgba(200,150,255,0.8)' : 'rgba(255,209,102,0.8)';
    ctx.lineWidth = e.boss ? 4 : 3;
    ctx.setLineDash(e.boss ? [14, 8] : [8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    // No name over it: the banner said it once when it came.
    const top = e.y - size / 2 - 18;
    if (e.elite) {
      const w = 70, f = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(e.x - w / 2, top + 10, w, 6);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(e.x - w / 2, top + 10, w * f, 6);
    }
  }

  function drawShots(v) {
    for (const s of state.shots) {
      if (s.x < v.x0 || s.x > v.x1 || s.y < v.y0 || s.y > v.y1) continue;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = '#c77dff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  }

  /** Arrows in flight: a shaft with a head, pointing where it flies. */
  function drawArrows() {
    ctx.lineCap = 'round';
    for (const ar of state.arrows) {
      const sp = Math.hypot(ar.vx, ar.vy) || 1, ux = ar.vx / sp, uy = ar.vy / sp;
      ctx.beginPath();
      ctx.moveTo(ar.x - ux * 22, ar.y - uy * 22);
      ctx.lineTo(ar.x, ar.y);
      ctx.strokeStyle = '#e9dcc0';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ar.x + ux * 6, ar.y + uy * 6);
      ctx.lineTo(ar.x - ux * 4 - uy * 5, ar.y - uy * 4 + ux * 5);
      ctx.lineTo(ar.x - ux * 4 + uy * 5, ar.y - uy * 4 - ux * 5);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.lineCap = 'butt';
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

  /** Where a star will fall: a circle that fills in until it lands. */
  function drawStarMarks() {
    const fall = Core.WEAPONS.star.fall;
    for (const s of state.stars) {
      const k = 1 - Math.max(0, s.t) / fall;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(160,190,255,' + (0.08 + 0.17 * k).toFixed(3) + ')';
      ctx.fill();
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(200,220,255,0.75)';
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  /** The stars themselves, dropping onto their circles. */
  function drawFallingStars() {
    const fall = Core.WEAPONS.star.fall;
    for (const s of state.stars) {
      const k = Math.max(0, s.t) / fall;
      drawArt('star', s.x + k * 60, s.y - k * 170, 30);
    }
  }

  function drawPlayer(nowSec) {
    const p = state.player;
    const pr = Core.pickupRadius(state);
    ctx.beginPath();
    ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 18, 18, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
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
    drawArt(state.hero.id, p.x, p.y, 44);
    ctx.globalAlpha = 1;
  }

  /** The broadsword's arcs, around you toward where each cut went. */
  function drawSlashes() {
    const p = state.player;
    for (const sl of slashes) {
      const f = sl.age / 0.18;
      ctx.beginPath();
      ctx.arc(p.x, p.y, sl.r * (0.7 + 0.3 * f), sl.a - sl.arc / 2, sl.a + sl.arc / 2);
      ctx.strokeStyle = 'rgba(235,240,255,' + (0.85 * (1 - f)).toFixed(3) + ')';
      ctx.lineWidth = 10 * (1 - f) + 2;
      ctx.stroke();
    }
  }

  /** Healing in the light: plus signs rising from you. */
  function drawHeals() {
    const p = state.player;
    ctx.font = '800 18px ' + UI_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    for (const h of heals) {
      const f = h.age / 0.7;
      ctx.globalAlpha = Math.max(0, 1 - f);
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText('+', p.x + h.dx, p.y - 26 - 30 * f);
      ctx.fillStyle = '#fff2c4';
      ctx.fillText('+', p.x + h.dx, p.y - 26 - 30 * f);
    }
    ctx.globalAlpha = 1;
  }

  function drawBooms() {
    for (const b of booms) {
      const f = b.age / 0.35;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * (0.45 + 0.55 * f), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,180,70,' + (0.45 * (1 - f)).toFixed(3) + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,235,170,' + (0.8 * (1 - f)).toFixed(3) + ')';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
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
    setText('xpText', t('hud.xp', { lv: p.level, icon: icon('light') })); // the bar shows how far, so no numbers
    setWidth('xpFill', p.xp / p.xpNext);
    setText('timer', fmtTime(st.time));
    setText('kills', t('hud.kills', { n: fmtNum(st.kills) }));
    updateSlots();
    const b = st.boss;
    if (b && !b.dead) {
      show('bossBar');
      setText('bossText', icon(b.type)); // the bar shows what is left
      setWidth('bossFill', b.hp / b.maxHp);
    } else {
      hide('bossBar');
    }
  }

  function updateSlots() {
    const p = state.player;
    let sig = lang;
    for (const id of Core.WEAPON_IDS) sig += p.weapons[id];
    for (const id of Core.PASSIVE_IDS) sig += p.passives[id];
    if (sig === slotSig) return;
    slotSig = sig;
    const box = $('slots');
    box.textContent = '';
    const add = (id, lv, kind) => {
      const s = el('span', 'slot ' + kind);
      s.title = t('name.' + id);
      s.append(el('span', 'slot-icon', icon(id)), el('span', 'slot-lv', t('hud.slotLv', { lv: lv })));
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

  /** How many uses the attack's own picture; pierce has no picture yet, so it keeps its word. */
  function statLabel(weapon, stat) {
    if (stat === 'count') return icon(weapon);
    return icon('stat.' + stat) || t('stat.' + stat);
  }

  function cardEl(card, i) {
    const b = el('button', 'card');
    b.type = 'button';
    const top = el('div', 'card-top');
    top.append(el('span', 'card-key', String(i + 1)), el('span', 'card-tag tag-' + card.category, icon('cat.' + card.category)));
    b.append(top, el('div', 'card-icon', icon(card.target) || '?'));
    b.append(el('div', 'card-name', itemName(card.label)));
    const ul = el('ul', 'card-desc');
    for (const line of cardLines(card)) ul.append(el('li', null, line));
    b.append(ul);
    b.addEventListener('click', () => chooseCard(i));
    return b;
  }

  function tableRow(cells, cls) {
    const tr = el('tr', cls || null);
    for (const c of cells) tr.append(el('td', null, c));
    return tr;
  }

  function iconOf(itemId) {
    const parts = String(itemId).split(':');
    return icon(parts[parts.length - 1]);
  }

  /** The odds tables (behind ⓘ) name a card's kind in words, after the card's own mark. */
  function catText(category) {
    return icon('cat.' + category) + ' ' + t('cat.' + category);
  }

  function showLevelUp(offer) {
    hide('pauseOv');
    $('levelTitle').textContent = t('lvl.title', { lv: offer.level });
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
      const name = icon(it.id) + ' ' + t('chest.' + it.id);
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
    $('chestTitle').textContent = icon('crate'); // the crate the serpent dropped, no name needed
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

  function buildShareText(st) {
    const outcome = outcomeOf(st);
    return [
      t('share.head.' + outcome, { game: t('game.name') }),
      t('share.hero', { emoji: icon(st.hero.id), hero: t('hero.' + st.hero.id + '.name') }),
      t('share.stats', { time: fmtTime(st.endTime), kills: fmtNum(st.kills), lv: st.player.level }),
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
    $('endStats').textContent = t('end.stats', {
      icon: icon(st.hero.id), time: fmtTime(st.endTime), kills: fmtNum(st.kills), lv: st.player.level,
    });
    shareText = buildShareText(st);
    $('shareText').textContent = shareText;
    hide('shareText');
    $('shareMsg').textContent = '';
    $('proofMsg').textContent = '';
    proof = {
      commitment: f.commitment,
      serverSeed: Fair.toHex(f.serverSeed),
      playerSeed: f.playerSeed,
      heroId: st.hero.id,
      draws: f.nextDraw,
      log: JSON.parse(JSON.stringify(f.log)),
    };
    if (SKILLS_ON) proof.skills = Object.assign({}, st.skills);
    spGain = SKILLS_ON ? awardRun(st, outcome) : null;
    renderSpLine();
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
    if (spGain && spGain.got > 0 && !reduceMotion) flyTimer = setTimeout(flySp, 350);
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
    const raw = storageGet(Save.KEY);
    const r = Save.parseStored(raw);
    if (r.problem === 'broken') storageSet(Save.KEY + '.broken', raw); // kept aside, never thrown away
    saveLocked = r.problem === 'newer';
    save = r.save;
    return save;
  }

  function writeSave() {
    if (saveLocked) return false;
    storageSet(Save.KEY, Save.stringify(save));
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

  function myHero() {
    return Save.hero(save, selectedHero);
  }

  /** The levels the next run starts with. */
  function runSkills() {
    loadSave();
    return Object.assign({}, myHero().skills);
  }

  function localDay() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /** The number on the plaza's tree: points you can spend right now, else none. */
  /** Skill points waiting to be learned: shown as a number on the Skills button. */
  function pointsWaiting() {
    if (!SKILLS_ON || !save || saveLocked) return 0;
    const h = myHero();
    return Skills.canLearnAny(selectedHero, h) ? h.sp : 0;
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
    const h = myHero(), nodes = Skills.tree(selectedHero);
    const first = nodes.find((nd) => Skills.learnBlock(selectedHero, h, nd.slot) === null) || nodes[0];
    selSlot = first ? first.slot : null;
    grown = null;
    $('skillsMenu').open = false;
  }

  /** can: one more level now | max | lock: a slot it needs is not there yet | idle: not now. */
  function nodeState(h, nd) {
    const lv = h.skills[nd.slot] || 0;
    if (lv >= nd.max) return 'max';
    if (!Skills.needMet(nd, h.skills)) return 'lock';
    return !saveLocked && Skills.learnBlock(selectedHero, h, nd.slot) === null ? 'can' : 'idle';
  }

  function nodeEl(h, nd) {
    const id = selectedHero, lv = h.skills[nd.slot] || 0, st = nodeState(h, nd), name = t(Skills.nameKey(id, nd.slot));
    const b = el('button', 'node ' + st + (nd.slot === selSlot ? ' sel' : ''));
    b.type = 'button';
    b.dataset.slot = nd.slot;
    b.setAttribute('aria-label', t('skills.nodeAria', { name: name, lv: lv, max: nd.max }));
    const top = el('span', 'n-top');
    top.append(el('span', 'n-icon', slotIcon(id, nd.slot)), el('span', 'n-name', name), el('span', 'n-mark', st === 'can' ? '＋' : st === 'max' ? '◆' : ''));
    b.append(top);
    if (st === 'lock') {
      const need = nd.need.find((q) => (h.skills[q[0]] || 0) < q[1]);
      b.append(el('span', 'n-need', t('skills.needs', { icon: slotIcon(id, need[0]), lv: need[1] })));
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
    if (!SKILLS_ON || !save) return;
    const id = selectedHero, h = myHero(), tier = Skills.TIERS[0];
    $('skillsHero').textContent = icon(id) + ' ' + t('hero.' + id + '.name');
    $('skillsPoints').textContent = t('skills.points', { n: h.sp });
    $('btnAuto').disabled = saveLocked || Skills.autoPreview(id, h) === 0;
    $('btnResetAll').disabled = saveLocked || Skills.used(id, h.skills, tier.tier) === 0;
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
    const id = selectedHero;
    const nd = Skills.node(id, selSlot) || Skills.tree(id)[0];
    if (!nd) return;
    selSlot = nd.slot;
    const lv = h.skills[nd.slot] || 0, max = lv >= nd.max;
    const cur = Skills.amountText(nd, lv);
    $('sdIcon').textContent = slotIcon(id, nd.slot);
    $('sdFx').textContent = t(Skills.effectKey(id, nd.slot), {
      v: max ? cur : t('skills.change', { a: cur, b: Skills.amountText(nd, lv + 1) }),
    });
    $('sdLv').textContent = max ? t('hud.slotLv', { lv: lv }) : t('skills.lvChange', { a: lv, b: lv + 1 });
    const blockers = Skills.unlearnBlockers(id, h.skills, nd.slot);
    $('btnMinus').disabled = saveLocked || lv === 0 || blockers.length > 0;
    const plus = $('btnPlus');
    plus.textContent = t('skills.plus'); // one point a level, said once behind ⓘ Rules
    plus.disabled = saveLocked || Skills.learnBlock(id, h, nd.slot) !== null;
    $('sdBlock').textContent = lv > 0 && blockers.length
      ? t('skills.undoFirst', { names: blockers.map((x) => slotIcon(id, x)).join(' ') }) // the slots above it, by their pictures
      : '';
  }

  /** A click on a slot: learn one level when it can, and show that slot in the bar either way. */
  function learnOne(slot) {
    const id = selectedHero;
    let before = 0;
    const ok = changeSave((sv) => {
      const h = Save.hero(sv, id);
      before = h.skills[slot] || 0;
      if (!Skills.learn(id, h, slot)) return false;
      sv.stats.learn++;
      Save.noteFull(sv, id);
      return true;
    });
    selSlot = slot;
    grown = ok ? { [slot]: before } : null;
    renderSkills();
  }

  function unlearnOne() {
    const id = selectedHero, slot = selSlot;
    changeSave((sv) => {
      if (!Skills.unlearn(id, Save.hero(sv, id), slot)) return false;
      sv.stats.minus++;
      return true;
    });
    renderSkills();
  }

  function autoAssign() {
    const id = selectedHero;
    let before = null;
    const ok = changeSave((sv) => {
      const h = Save.hero(sv, id);
      before = Object.assign({}, h.skills);
      if (Skills.autoAssign(id, h) === 0) return false;
      sv.stats.auto++;
      Save.noteFull(sv, id);
      return true;
    });
    if (ok) {
      grown = {};
      for (const nd of Skills.tree(id)) grown[nd.slot] = before[nd.slot] || 0;
    }
    renderSkills();
  }

  function resetAllSkills() {
    const id = selectedHero;
    $('skillsMenu').open = false;
    changeSave((sv) => {
      if (Skills.resetAll(id, Save.hero(sv, id)) === 0) return false;
      sv.stats.reset++;
      return true;
    });
    renderSkills();
  }

  // ------------------------------------------------------------ back up and restore

  function showRestoreMsg(text, kind) {
    const m = $('restoreMsg');
    m.textContent = text;
    m.className = 'restore-msg' + (kind ? ' ' + kind : '');
  }

  function openSavePanel() {
    $('skillsMenu').open = false;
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
      heroes: sum.heroes.map((h) => t('save.previewHero', { icon: icon(h.id), n: h.levels })).join(t('save.previewSep')),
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
    if (visible('skillsOv')) renderSkills();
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
      if (r.key === 'stats.hero') {
        let v = t('stats.heroVal', { used: r.used, cap: r.cap, n: r.runs });
        if (r.fullAt != null) v += t('stats.heroFull', { at: r.fullAt, after: r.afterFull });
        if (r.levels.length) v += t('stats.heroLv', { list: r.levels.map((x) => slotIcon(r.hero, x.slot) + x.lv).join(' ') });
        return { label: icon(r.hero) + ' ' + t('hero.' + r.hero + '.name'), value: v };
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

  function renderStats() {
    const body = $('statsBody');
    body.textContent = '';
    for (const l of statsLines()) body.append(tableRow([l.label, l.value]));
  }

  function statsText() {
    return [t('stats.head', { game: t('game.name') })].concat(statsLines().map((l) => t('stats.line', l))).join('\n');
  }

  function openStats() {
    $('skillsMenu').open = false;
    $('statsMsg').textContent = '';
    hide('statsText');
    renderStats();
    openPanel('statsOv');
  }

  // ------------------------------------------------------------ the end line: skill points from this run

  /** Add this run's points to its job and record the run, once per run. */
  function awardRun(st, outcome) {
    loadSave();
    if (saveLocked) return null;
    const pts = Skills.pointsForRun(st.endReason, st.endTime);
    const got = Skills.award(st.hero.id, Save.hero(save, st.hero.id), pts.total);
    Save.recordRun(save, {
      day: localDay(), hero: st.hero.id, skills: st.skills, luck: st.fair.playerSeed, seal: st.fair.commitment,
      end: outcome, time: Math.floor(st.endTime), kills: st.kills, lv: st.player.level, sp: got,
    });
    writeSave();
    return { got: got, pts: pts };
  }

  /** "技能點 +3（⏱ +1　🐋 +2）"; just "技能點 +n" when the bank cap took some; nothing when none came. */
  function renderSpLine() {
    const line = $('spLine');
    line.textContent = '';
    if (!spGain || spGain.got <= 0) {
      hide('spLine');
      return;
    }
    const p = spGain.pts;
    line.append(el('span', 'sp-main', t('end.sp', { n: spGain.got })));
    if (spGain.got === p.total) {
      line.append(el('span', 'sp-why', p.boss ? t('end.spBoth', { a: p.survive, b: p.boss, boss: icon(Core.BOSS_TYPE) }) : t('end.spOne', { a: p.survive })));
    }
    show('spLine');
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

  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA';
    if (panelOpen()) {
      if (e.code === 'Escape' && $('skillsMenu').open) {
        e.preventDefault();
        $('skillsMenu').open = false;
      } else if (e.code === 'Escape' || (e.code === 'KeyK' && !typing && visible('skillsOv') && !OVER.some(visible))) {
        e.preventDefault();
        closeTop(); // K closes the skill tree it opened
      }
      return;
    }
    if (!typing && MOVE_CODES.has(e.code)) {
      keys.add(e.code);
      if (!state || state.phase === 'play') e.preventDefault();
    }
    if (!state) {
      if (!lobby || typing) return;
      if (e.key === 'Enter' && tag !== 'BUTTON') {
        e.preventDefault();
        startRun();
        return;
      }
      if (e.code === 'KeyK' && SKILLS_ON) {
        e.preventDefault();
        openPanel('skillsOv');
        return;
      }
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (m && Core.HEROES[+m[1] - 1]) selectHero(Core.HEROES[+m[1] - 1].id);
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
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  function canSteer() {
    return state ? state.phase === 'play' && !paused : !!lobby && !panelOpen();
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
    if (e.target !== e.currentTarget) return;
    if (OVER.indexOf(id) !== -1) hide(id);
    else closePanels();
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

  // The skill tree, its ⋯ menu, back up and restore, My Stats.
  $('btnSkillsClose').addEventListener('click', closePanels);
  $('btnAuto').addEventListener('click', autoAssign);
  $('btnPlus').addEventListener('click', () => { if (selSlot) learnOne(selSlot); });
  $('btnMinus').addEventListener('click', unlearnOne);
  $('btnResetAll').addEventListener('click', resetAllSkills);
  $('btnSaveOpen').addEventListener('click', openSavePanel);
  $('btnStatsOpen').addEventListener('click', openStats);
  document.addEventListener('click', (e) => {
    const m = $('skillsMenu');
    if (m.open && !m.contains(e.target)) m.open = false;
  });
  $('btnSaveClose').addEventListener('click', () => hide('saveOv'));
  $('btnStatsClose').addEventListener('click', () => hide('statsOv'));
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
  // Another tab changed the save: show what it wrote.
  window.addEventListener('storage', (e) => {
    if (!SKILLS_ON || (e.key !== null && e.key !== Save.KEY)) return;
    loadSave();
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
  if (SKILLS_ON) loadSave();
  applyLang();
  showLobby();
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
      get boxes() { return drawnBoxes.slice(); }, // plaza labels drawn last frame, CSS pixels
      screenOf: (x, y) => (lobby && !state ? toScreen(lobbyView(), x, y) : null), // plaza world point to CSS pixels
      Core: Core, Fair: Fair, Lobby: Lobby, Skills: Skills, Save: Save,
    };
  }
})();
