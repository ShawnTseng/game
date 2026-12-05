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

  const LANG_KEY = 'trending-defense.lang.v0';
  const VOTE_KEY = 'trending-defense.votes.v0';
  const HERO_KEY = 'trending-defense.hero.v1';  // the hero you picked last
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
  /** label keys from the log: "rocket#2" (level-up item) or "bomb" (crate prize). */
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
    if (!seedEdited) $('playerSeed').value = randomSeedWord();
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
    renderFairChips();
    if (visible('voteOv')) renderVotes();
    if (SKILLS_ON) {
      if (visible('skillsOv')) renderSkills();
      if (visible('statsOv')) renderStats();
      if (visible('saveOv')) checkCode($('codeIn').value, false);
    }
    slotSig = '';
    hudCache = {};
  }

  // ------------------------------------------------------------ looks

  const ICON = {
    blade: '🧥', rocketeer: '🚀', crisp: '🎤',
    knife: '🔪', rocket: '🚀', sonic: '🔊', chain: '🔁',
    fans: '💗', speed: '👟', heat: '🔥', magnet: '🧲',
    heal: '🩹', vacuum: '🌀', bomb: '💣', legend: '🌟', heal30: '🩹',
  };
  const LOOK = {
    swarm: { emoji: '👾', size: 28 },
    normal: { emoji: '👽', size: 32 },
    fast: { emoji: '🛸', size: 30 },
    mecha: { emoji: '🤖', size: 40 },
    elite: { emoji: '🛸', size: 78 },
    boss: { emoji: '🛸', size: 184 },
  };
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
  let feedCards = [];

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
    feedCards = makeFeedCards();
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

  /** Faint "post cards" laid out in world space: the feed you are defending. */
  function makeFeedCards() {
    const out = [];
    for (let v = 0; v < 4; v++) {
      const w = 300, h = 150 + v * 16;
      const c = document.createElement('canvas');
      c.width = Math.ceil(w * dpr);
      c.height = Math.ceil(h * dpr);
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      roundRect(g, 1, 1, w - 2, h - 2, 14);
      g.fillStyle = 'rgba(255,255,255,0.035)';
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.07)';
      g.lineWidth = 1.5;
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.beginPath();
      g.arc(28, 28, 12, 0, Math.PI * 2);
      g.fill();
      g.fillRect(48, 20, 80 + v * 18, 7);
      g.fillRect(48, 32, 54, 5);
      const lines = 3 + (v % 2);
      for (let i = 0; i < lines; i++) g.fillRect(18, 56 + i * 16, w - 36 - ((i * 37 + v * 23) % 90), 7);
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.fillRect(18, h - 28, 44, 10);
      g.fillRect(74, h - 28, 44, 10);
      g.fillRect(130, h - 28, 44, 10);
      c.dw = w;
      c.dh = h;
      out.push(c);
    }
    return out;
  }

  const TILE_W = 380, TILE_H = 250;
  function hash2(i, j) {
    let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }
  /** The feed behind everything, for the world rectangle (camX, camY, w, h). */
  function drawFeed(camX, camY, w, h) {
    const i0 = Math.floor(camX / TILE_W) - 1, i1 = Math.floor((camX + w) / TILE_W) + 1;
    const j0 = Math.floor(camY / TILE_H) - 1, j1 = Math.floor((camY + h) / TILE_H) + 1;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const hh = hash2(i, j);
        const card = feedCards[hh & 3];
        ctx.drawImage(card, i * TILE_W + ((hh >>> 8) % 60), j * TILE_H + ((hh >>> 16) % 40), card.dw, card.dh);
      }
    }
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
  let selectedHero = Core.HEROES.some((h) => h.id === savedHero) ? savedHero : Core.HEROES[0].id;
  let run = null;          // { S, C } for the next run; C is shown before it starts
  let seedEdited = false;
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
  let dmgNums = [], booms = [], chains = [];
  let shakeT = 0, hurtT = 0, bombT = 0, bannerT = 0;

  // ------------------------------------------------------------ the plaza (lobby)

  const media = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
  const reduceMotion = media('(prefers-reduced-motion: reduce)');
  const touchFirst = media('(hover: none) and (pointer: coarse)');
  const PANELS = ['fairOv', 'voteOv', 'skillsOv', 'saveOv', 'statsOv'];
  const OVER = ['saveOv', 'statsOv'];  // open on top of the skill tree; closing one goes back to it
  let hintOn = !storageGet(SEEN_KEY); // the controls hint shows until you first move
  let lobbyFx = [];                    // hero-switch bursts: looks only
  let labelHits = [];                  // screen boxes of the plaza labels, so a tap on a label counts
  let drawnBoxes = [];                 // every label drawn on the plaza last frame (the test page checks overlaps)
  let hoverId = null;

  function randomSeedWord() {
    const words = t('seedWords').split(',');
    return words[Fair.randomUint32() % words.length] + (10 + (Fair.randomUint32() % 90));
  }

  function newRunSeeds() {
    const S = Fair.newServerSeed();
    run = { S: S, C: Fair.commit(S) };
    $('commitCode').textContent = run.C;
    $('playerSeed').value = randomSeedWord();
    seedEdited = false;
    renderFairChips();
  }

  /** Every 🔒 chip shows the commitment of the run you would start next. */
  function renderFairChips() {
    const c = run ? run.C.slice(0, 8) : '';
    // The chip beside "Play again" names the next run, so it is not mistaken for the
    // seal that was just opened on the same screen.
    document.querySelectorAll('.fair-chip').forEach((b) => {
      b.textContent = run ? t(b.id === 'fairChipEnd' ? 'fair.chipNext' : 'fair.chip', { c: c }) : '';
    });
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
    if (id === 'voteOv') renderVotes();
    if (id === 'skillsOv') {
      openSkills();
      renderSkills();
    }
    show(id);
  }

  function loadVotes() {
    try {
      const v = JSON.parse(storageGet(VOTE_KEY) || '{}');
      return v && typeof v === 'object' ? v : {};
    } catch (e) {
      return {};
    }
  }

  function renderVotes() {
    const votes = loadVotes();
    const box = $('voteList');
    box.textContent = '';
    for (const id of Core.VOTE_CANDIDATES) {
      const row = el('div', 'vote-row');
      const b = el('button', 'vote-btn', t('vote.button'));
      b.type = 'button';
      b.addEventListener('click', () => {
        const v = loadVotes();
        v[id] = (v[id] | 0) + 1;
        storageSet(VOTE_KEY, JSON.stringify(v));
        renderVotes();
      });
      row.append(el('span', 'vote-name', t('vote.' + id)), el('span', 'vote-count', t('vote.count', { n: fmtNum(votes[id] | 0) })), b);
      box.append(row);
    }
  }

  function showLobby() {
    state = null;
    paused = false;
    endShown = false;
    clearTimeout(chestTimer);
    stopFly();
    ['hud', 'levelOv', 'chestOv', 'pauseOv', 'endOv', 'banner', 'bossBar'].forEach(hide);
    closePanels();
    if (!run) newRunSeeds();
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
    return !!s && s.kind !== 'sign' && !(s.kind === 'hero' && s.hero === selectedHero);
  }

  /** Walking into a spot or tapping it. */
  function actOn(s) {
    if (state || !actionable(s)) return;
    if (s.kind === 'gate') startRun();
    else if (s.kind === 'hero') selectHero(s.hero);
    else if (s.kind === 'booth') openPanel('voteOv');
    else if (s.kind === 'tree' && SKILLS_ON) openPanel('skillsOv');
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
    const v = lobbyView(), s = v.scale, tm = reduceMotion ? 0 : nowSec;
    const ui = clamp(s, 0.85, 1.35); // labels grow and shrink with the plaza, within reason
    const spots = lobby.plaza.spots;
    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (VW / 2 - v.cx * s), dpr * (VH / 2 - v.cy * s));
    sprRes = dpr * s;
    drawPlaza(lobby.plaza);
    for (const sp of spots) {
      if (sp.kind === 'gate') drawGate(sp, tm);
      else if (sp.kind === 'booth') drawBooth(sp);
      else if (sp.kind === 'sign') drawSignPost(sp);
      else if (sp.kind === 'tree') drawTree(sp);
    }
    // Heroes and me back to front, so whoever is lower on screen stands in front.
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

  /** The floor: the whole screen, tiled, a little lighter in the middle. No frame. */
  function drawPlaza(pl) {
    ctx.fillStyle = '#121734';
    ctx.fillRect(pl.x0, pl.y0, pl.w, pl.h);
    const R = Math.max(pl.w, pl.h) * 0.6;
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    glow.addColorStop(0, 'rgba(143,179,255,0.07)');
    glow.addColorStop(1, 'rgba(143,179,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(pl.x0, pl.y0, pl.w, pl.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 2;
    const T = 68;
    for (let x = Math.ceil(pl.x0 / T) * T; x < pl.x1; x += T) { ctx.beginPath(); ctx.moveTo(x, pl.y0); ctx.lineTo(x, pl.y1); ctx.stroke(); }
    for (let y = Math.ceil(pl.y0 / T) * T; y < pl.y1; y += T) { ctx.beginPath(); ctx.moveTo(pl.x0, y); ctx.lineTo(pl.x1, y); ctx.stroke(); }
  }

  function drawTree(tr) {
    ctx.beginPath();
    ctx.ellipse(tr.x, tr.y + 30, 34, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    drawSprite(sprite('🌳', 76), tr.x, tr.y - 4);
  }

  function drawGate(g, tm) {
    const x = g.x, y = g.y;
    const glow = ctx.createRadialGradient(x, y + 4, 6, x, y + 4, 52);
    glow.addColorStop(0, 'rgba(200,222,255,0.95)');
    glow.addColorStop(0.5, 'rgba(70,115,230,0.85)');
    glow.addColorStop(1, 'rgba(47,86,200,0.2)');
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 38, 48, 0, 0, Math.PI * 2);
    ctx.fillStyle = glow;
    ctx.fill();
    ctx.save();
    ctx.translate(x, y + 4);
    ctx.rotate(tm * 1.5);
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.setLineDash([9, 7]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#26305e';
    ctx.strokeStyle = '#8fb3ff';
    ctx.lineWidth = 2;
    for (const dx of [-56, 56]) {
      roundRect(ctx, x + dx - 10, y - 36, 20, 90, 5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y - 36, 56, Math.PI, 0);
    ctx.lineWidth = 20;
    ctx.strokeStyle = '#26305e';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#8fb3ff';
    ctx.beginPath();
    ctx.arc(x, y - 36, 66, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y - 36, 46, Math.PI, 0);
    ctx.stroke();
  }

  function drawBooth(b) {
    const x = b.x, y = b.y;
    roundRect(ctx, x - 40, y - 26, 80, 56, 10);
    ctx.fillStyle = '#2a2350';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#c9a6ff';
    ctx.stroke();
    const sw = 92 / 6;
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#c9a6ff' : '#5b4a9a';
      ctx.fillRect(x - 46 + i * sw, y - 40, sw, 14);
    }
    ctx.strokeRect(x - 46, y - 40, 92, 14);
    drawSprite(sprite('🗳️', 32), x, y + 4);
  }

  function drawSignPost(s) {
    ctx.fillStyle = '#4a4330';
    ctx.fillRect(s.x - 4, s.y + 12, 8, 52);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 64, 16, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
  }

  /** A hero with its starting weapon circling it. */
  function drawFigure(heroId, x, y, tm, phase) {
    drawSprite(sprite(ICON[heroId], 44), x, y);
    const hero = Core.HEROES.find((h) => h.id === heroId);
    const a = tm * 1.8 + phase;
    drawSprite(sprite(ICON[hero.weapon], 18), x + Math.cos(a) * 30, y + 6 + Math.sin(a) * 12);
  }

  function drawPedestal(sp, tm) {
    const mine = sp.hero === selectedHero; // you are this hero, so its stand is empty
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
    if (sp.kind === 'gate') {
      p = toScreen(v, sp.x, sp.y - 102);
      box = pill(t('lobby.gate'), p.x, p.y, {
        size: 18 * ui, bold: true, padX: 18 * ui, padY: 8 * ui, fill: '#2f56c8',
        stroke: hot ? '#ffffff' : '#8fb3ff', lineWidth: hot ? 3 : 2, color: '#ffffff',
      });
      if (!touchFirst) {
        const k = toScreen(v, sp.x, sp.y + 74);
        note(pill(t('key.enter'), k.x, k.y, {
          size: 12 * ui, padX: 8 * ui, padY: 3 * ui, radius: 6, fill: 'rgba(10,12,28,0.85)', stroke: 'rgba(255,255,255,0.4)', color: '#aab2d8',
        }), 'gate-key');
      }
    } else if (sp.kind === 'booth') {
      p = toScreen(v, sp.x, sp.y + 52);
      box = pill(t('lobby.vote'), p.x, p.y, {
        size: 15 * ui, bold: true, padX: 12 * ui, padY: 6 * ui, fill: 'rgba(20,16,44,0.92)',
        stroke: hot ? '#ffffff' : '#c9a6ff', lineWidth: hot ? 3 : 2, color: '#eef1ff',
      });
    } else if (sp.kind === 'tree') {
      p = toScreen(v, sp.x, sp.y + 54);
      box = pill(t('lobby.tree'), p.x, p.y, {
        size: 15 * ui, bold: true, padX: 12 * ui, padY: 6 * ui, fill: 'rgba(12,30,26,0.92)',
        stroke: hot ? '#ffffff' : '#7fd4b0', lineWidth: hot ? 3 : 2, color: '#eef1ff',
      });
      const n = treeBadge();
      if (n > 0) {
        const b = toScreen(v, sp.x + 30, sp.y - 38);
        note(drawBadge(n, b.x, b.y, ui), 'tree-badge');
      }
    } else if (sp.kind === 'sign') {
      p = toScreen(v, sp.x, sp.y - 6);
      note(drawBoard(t('event.name'), t('event.effect'), p.x, p.y, ui), sp.id);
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

  /** The number of skill points waiting on the tree: an orange disc with the number. */
  function drawBadge(n, x, y, ui) {
    const text = String(n);
    ctx.font = '800 ' + Math.round(14 * ui) + 'px ' + UI_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const r = 12 * ui, w = Math.max(2 * r, ctx.measureText(text).width + 12 * ui);
    roundRect(ctx, x - w / 2, y - r, w, 2 * r, r);
    ctx.fillStyle = '#ffa94d';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#1b1200';
    ctx.fillText(text, x, y + 1);
    return { x0: x - w / 2, y0: y - r, x1: x + w / 2, y1: y + r };
  }

  /** This week's event as a two-line sign. Returns its box. */
  function drawBoard(top, main, x, y, ui) {
    const f1 = Math.round(12 * ui), f2 = Math.round(16 * ui);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + f1 + 'px ' + UI_FONT;
    const w1 = ctx.measureText(top).width;
    ctx.font = '800 ' + f2 + 'px ' + UI_FONT;
    const w2 = ctx.measureText(main).width;
    const w = Math.ceil(Math.max(w1, w2) + 26 * ui), h = Math.round(50 * ui);
    roundRect(ctx, x - w / 2, y - h / 2, w, h, 10);
    ctx.fillStyle = 'rgba(40,33,12,0.95)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffd166';
    ctx.stroke();
    ctx.font = '700 ' + f1 + 'px ' + UI_FONT;
    ctx.fillStyle = '#ffd166';
    ctx.fillText(top, x, y - 10 * ui);
    ctx.font = '800 ' + f2 + 'px ' + UI_FONT;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(main, x, y + 11 * ui);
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
    if (!run) newRunSeeds();
    let seed = $('playerSeed').value.trim();
    if (!seed) {
      seed = randomSeedWord();
      $('playerSeed').value = seed;
    }
    const opts = {
      heroId: selectedHero, serverSeed: run.S, playerSeed: seed, commitment: run.C,
      gameplaySeed: Fair.randomUint32(), viewW: VW, viewH: VH,
    };
    if (SKILLS_ON) opts.skills = runSkills(); // fixed for the whole run, and written into its record
    state = Core.createGame(opts);
    run = null; // this seed is used up; a new one is made for the next run
    markSeen();
    paused = false;
    acc = 0;
    shownSeq = -1;
    endShown = false;
    dmgNums = []; booms = []; chains = [];
    shakeT = hurtT = bombT = bannerT = 0;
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

  function jagged(pts) {
    const out = [pts[0], pts[1]];
    for (let i = 2; i < pts.length; i += 2) {
      const x0 = pts[i - 2], y0 = pts[i - 1], x1 = pts[i], y1 = pts[i + 1];
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      for (let s = 1; s < 4; s++) {
        const f = s / 4, off = (Math.random() * 2 - 1) * Math.min(14, len * 0.18);
        out.push(x0 + dx * f + nx * off, y0 + dy * f + ny * off);
      }
      out.push(x1, y1);
    }
    return out;
  }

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
        case 'chain': chains.push({ pts: jagged(e.pts), age: 0 }); break;
        case 'bomb': bombT = 0.45; shakeT = 0.35; break;
        case 'elite': showBanner(t('banner.elite')); break;
        case 'boss': showBanner(t('banner.boss')); break;
        case 'ring': showBanner(t('banner.ring')); break;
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
    age(chains, 0.2);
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
    drawFeed(camX, camY, VW, VH);
    const v = { x0: camX - 140, y0: camY - 140, x1: camX + VW + 140, y1: camY + VH + 140 };
    drawGems(v);
    drawChests(nowSec);
    drawPulses();
    drawEnemies(v);
    drawShots(v);
    drawRockets();
    drawPlayer(nowSec);
    drawKnives();
    drawChains();
    drawBooms();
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
      if (tier > 0) {
        ctx.beginPath();
        ctx.arc(g.x, g.y, tier === 2 ? 17 : 13, 0, Math.PI * 2);
        ctx.fillStyle = tier === 2 ? 'rgba(255,200,80,0.28)' : 'rgba(110,170,255,0.25)';
        ctx.fill();
      }
      drawSprite(sprite('👍', tier === 2 ? 26 : tier === 1 ? 21 : 16), g.x, g.y);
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
      drawSprite(sprite('🎁', 34), c.x, c.y + bob);
    }
  }

  function drawPulses() {
    const p = state.player;
    const life = Core.WEAPONS.sonic.expand + 0.25;
    for (const pu of state.pulses) {
      const a = Math.max(0, 1 - pu.age / life);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, pu.r), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(190,150,255,' + (a * 0.85).toFixed(3) + ')';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(140,220,255,' + (a * 0.6).toFixed(3) + ')';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawEnemies(v) {
    const es = state.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.dead || e.x < v.x0 || e.x > v.x1 || e.y < v.y0 || e.y > v.y1) continue;
      const look = LOOK[e.type];
      if (e.big) drawBigDecor(e, look);
      drawSprite(sprite(look.emoji, look.size, e.flash > 0), e.x, e.y);
    }
  }

  function drawBigDecor(e, look) {
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.r + 8, 0, Math.PI * 2);
    ctx.strokeStyle = e.boss ? 'rgba(200,150,255,0.8)' : 'rgba(255,209,102,0.8)';
    ctx.lineWidth = e.boss ? 4 : 3;
    ctx.setLineDash(e.boss ? [14, 8] : [8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);
    const name = t(e.boss ? 'enemy.boss' : 'enemy.elite');
    const top = e.y - look.size / 2 - 18;
    ctx.font = 'bold 14px ' + UI_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(name, e.x, top);
    ctx.fillStyle = '#fff';
    ctx.fillText(name, e.x, top);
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

  function drawRockets() {
    const spr = sprite('🚀', 22);
    for (const r of state.rockets) drawSprite(spr, r.x, r.y, r.ang + Math.PI / 4);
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
    const blink = p.inv > 0 && Math.floor(nowSec * 14) % 2 === 0;
    ctx.globalAlpha = blink ? 0.35 : 1;
    drawSprite(sprite(ICON[state.hero.id], 44), p.x, p.y);
    ctx.globalAlpha = 1;
  }

  function drawKnives() {
    const k = Core.knifeLayout(state);
    if (!k) return;
    const p = state.player;
    ctx.beginPath();
    ctx.arc(p.x, p.y, k.radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(200,220,255,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const spr = sprite('🔪', 26);
    for (let i = 0; i < k.count; i++) {
      const a = k.angle + (Math.PI * 2 * i) / k.count;
      drawSprite(spr, p.x + Math.cos(a) * k.radius, p.y + Math.sin(a) * k.radius, a + Math.PI * 0.75);
    }
  }

  function drawChains() {
    for (const c of chains) {
      const a = Math.max(0, 1 - c.age / 0.2);
      ctx.beginPath();
      ctx.moveTo(c.pts[0], c.pts[1]);
      for (let i = 2; i < c.pts.length; i += 2) ctx.lineTo(c.pts[i], c.pts[i + 1]);
      ctx.strokeStyle = 'rgba(150,230,255,' + a.toFixed(3) + ')';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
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
    setText('xpText', t('hud.xp', { lv: p.level, xp: Math.floor(p.xp), next: p.xpNext }));
    setWidth('xpFill', p.xp / p.xpNext);
    setText('timer', fmtTime(st.time));
    setText('kills', t('hud.kills', { n: fmtNum(st.kills) }));
    updateSlots();
    const b = st.boss;
    if (b && !b.dead) {
      show('bossBar');
      setText('bossText', t('hud.boss', { name: t('enemy.boss'), hp: fmtNum(Math.max(0, Math.ceil(b.hp))), max: fmtNum(b.maxHp) }));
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
      s.append(el('span', 'slot-icon', ICON[id]), el('span', 'slot-lv', t('hud.slotLv', { lv: lv })));
      box.append(s);
    };
    for (const id of Core.WEAPON_IDS) if (p.weapons[id]) add(id, p.weapons[id], 'weapon');
    for (const id of Core.PASSIVE_IDS) if (p.passives[id]) add(id, p.passives[id], 'passive');
  }

  // ------------------------------------------------------------ level-up overlay

  function cardLines(card) {
    if (card.kind === 'heal') return [t('item.heal30.desc', { pct: Math.round(Core.HEAL_FALLBACK * 100) })];
    if (card.kind === 'passive') return [t('pdesc.' + card.target, Core.PASSIVES[card.target])];
    if (card.from === 0) return [t('intro.' + card.target)];
    return card.changes.map((c) => t('stat.change', {
      stat: t('stat.' + card.target + '.' + c.stat), from: fmtStat(c.from), to: fmtStat(c.to),
    }));
  }

  function cardEl(card, i) {
    const b = el('button', 'card');
    b.type = 'button';
    const top = el('div', 'card-top');
    top.append(el('span', 'card-key', String(i + 1)), el('span', 'card-tag tag-' + card.category, t('cat.' + card.category)));
    b.append(top, el('div', 'card-icon', ICON[card.target] || '?'));
    b.append(el('div', 'card-name', itemName(card.label)));
    const ul = el('ul', 'card-desc');
    for (const line of cardLines(card)) ul.append(el('li', null, line));
    b.append(ul);
    b.append(el('div', 'card-prob', card.kind === 'heal' ? t('card.noDraw') : t('card.prob', { pct: pctOf(card.w, card.W) })));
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
    return ICON[parts[parts.length - 1]] || '';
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
          t('cat.' + it.category), String(it.w), probText(it.w, W),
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

  /** compact: icon, prize and chance only (the crate); full: weights too (the open algorithm). */
  function fillChestTable(body, compact) {
    body.textContent = '';
    const W = Fair.CHEST_TABLE.reduce((s, it) => s + it.w, 0);
    for (const it of Fair.CHEST_TABLE) {
      const name = ICON[it.id] + ' ' + t('chest.' + it.id);
      const tr = tableRow(compact ? ['', name, pctOf(it.w, W) + '%'] : ['', name, String(it.w), probText(it.w, W)]);
      tr.dataset.id = it.id;
      body.append(tr);
    }
    if (!compact) body.append(tableRow(['', t('pause.total'), String(W), '100%'], 'total'));
  }

  function showChest(offer) {
    hide('pauseOv');
    const body = $('chestBody');
    fillChestTable(body, true);
    const rows = Array.from(body.querySelectorAll('tr[data-id]'));
    const target = rows.findIndex((r) => r.dataset.id === offer.id);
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
        r.firstChild.textContent = t('chest.won');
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
      body.append(tableRow([iconOf(it.id) + ' ' + itemName(it.label), t('cat.' + it.category), String(it.w), probText(it.w, W)]));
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

  function rarestDraw(log) {
    let best = null;
    for (const r of Fair.describeDraws(log)) {
      if (!r.found) continue;
      if (!best || r.w / r.W < best.w / best.W) best = r;
    }
    return best;
  }

  function buildShareText(st) {
    const outcome = outcomeOf(st);
    const rare = rarestDraw(st.fair.log);
    return [
      t('share.head.' + outcome, { game: t('game.name') }),
      t('share.hero', { emoji: ICON[st.hero.id], hero: t('hero.' + st.hero.id + '.name') }),
      t('share.stats', { time: fmtTime(st.endTime), kills: fmtNum(st.kills), lv: st.player.level }),
      rare ? t('share.rarest', { item: itemName(rare.label), prob: probText(rare.w, rare.W) }) : t('share.noDraw'),
      t('share.commit', { c: st.fair.commitment.slice(0, 12) }),
      t('share.verifiable'),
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
      hero: ICON[st.hero.id] + ' ' + t('hero.' + st.hero.id + '.name'),
      time: fmtTime(st.endTime), kills: fmtNum(st.kills), lv: st.player.level,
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
    newRunSeeds(); // the next run's commitment, shown beside Play again before it starts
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
    // The whole-run check: seed against the commitment shown before the run, every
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

  /** The levels the next run starts with (each hero is its own job for now). */
  function runSkills() {
    loadSave();
    return Object.assign({}, myHero().skills);
  }

  function localDay() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /** The number on the plaza's tree: points you can spend right now, else none. */
  function treeBadge() {
    if (!SKILLS_ON || !save || saveLocked) return 0;
    const h = myHero();
    return Skills.canLearnAny(selectedHero, h) ? h.sp : 0;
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
    top.append(el('span', 'n-icon', nd.icon), el('span', 'n-name', name), el('span', 'n-mark', st === 'can' ? '＋' : st === 'max' ? '◆' : ''));
    b.append(top);
    if (st === 'lock') {
      const need = nd.need.find((q) => (h.skills[q[0]] || 0) < q[1]);
      b.append(el('span', 'n-need', t('skills.needs', { name: t(Skills.nameKey(id, need[0])), lv: need[1] })));
    } else {
      const bot = el('span', 'n-bot'), dots = el('span', 'dots');
      const from = grown && Object.prototype.hasOwnProperty.call(grown, nd.slot) ? grown[nd.slot] : lv;
      for (let i = 0; i < nd.max; i++) {
        const d = el('i', i < lv ? 'on' : null);
        if (i >= from && i < lv && !reduceMotion) d.classList.add('new'); // the dot you just filled
        dots.append(d);
      }
      bot.append(dots, el('span', 'n-lv', t('skills.count', { a: lv, b: nd.max })));
      b.append(bot);
    }
    b.addEventListener('click', () => learnOne(nd.slot));
    return b;
  }

  function renderSkills() {
    if (!SKILLS_ON || !save) return;
    const id = selectedHero, h = myHero(), tier = Skills.TIERS[0];
    $('skillsHero').textContent = ICON[id] + ' ' + t('hero.' + id + '.name');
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
    $('sdIcon').textContent = nd.icon;
    $('sdFx').textContent = t(Skills.effectKey(id, nd.slot), {
      v: max ? cur : t('skills.change', { a: cur, b: Skills.amountText(nd, lv + 1) }),
    });
    $('sdLv').textContent = max ? t('hud.slotLv', { lv: lv }) : t('skills.lvChange', { a: lv, b: lv + 1 });
    const blockers = Skills.unlearnBlockers(id, h.skills, nd.slot);
    $('btnMinus').disabled = saveLocked || lv === 0 || blockers.length > 0;
    const cost = Skills.TIERS.find((x) => x.tier === nd.tier).cost;
    const plus = $('btnPlus');
    plus.textContent = t('skills.plus', { n: cost });
    plus.disabled = saveLocked || Skills.learnBlock(id, h, nd.slot) !== null;
    $('sdBlock').textContent = lv > 0 && blockers.length
      ? t('skills.undoFirst', { names: blockers.map((x) => t(Skills.nameKey(id, x))).join(t('skills.listSep')) })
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
      heroes: sum.heroes.map((h) => t('save.previewHero', { icon: ICON[h.id] || '', n: h.levels })).join(t('save.previewSep')),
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
      a.download = 'trending-defense-save-' + localDay() + '.txt';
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
        if (r.levels.length) v += t('stats.heroLv', { list: r.levels.map((x) => Skills.node(r.hero, x.slot).icon + x.lv).join(' ') });
        return { label: (ICON[r.hero] || '') + ' ' + t('hero.' + r.hero + '.name'), value: v };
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

  /** Add this run's points to its hero and record the run, once per run. */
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

  /** "🌳 +3 (⏱ +1  👑 +2)"; just "🌳 +n" when the bank cap took some; nothing when none came. */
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
      line.append(el('span', 'sp-why', p.boss ? t('end.spBoth', { a: p.survive, b: p.boss }) : t('end.spOne', { a: p.survive })));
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
      } else if (e.code === 'Escape' || (e.key === 'Enter' && tag === 'INPUT')) {
        e.preventDefault();
        closeTop();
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
  document.querySelectorAll('.fair-chip').forEach((b) => b.addEventListener('click', () => openPanel('fairOv')));
  PANELS.forEach((id) => $(id).addEventListener('click', (e) => {
    if (e.target !== e.currentTarget) return;
    if (OVER.indexOf(id) !== -1) hide(id);
    else closePanels();
  }));
  $('btnFairClose').addEventListener('click', closePanels);
  $('btnVoteClose').addEventListener('click', closePanels);
  $('btnReroll').addEventListener('click', () => {
    $('playerSeed').value = randomSeedWord();
    seedEdited = false;
  });
  $('playerSeed').addEventListener('input', () => { seedEdited = true; });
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
