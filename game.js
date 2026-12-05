/*
 * game.js: rendering, input and UI for the v0 prototype.
 * Game rules live in game-core.js, draws in fair.js, all text in i18n.js.
 */
(function () {
  'use strict';

  const Fair = window.Fair;
  const Core = window.GameCore;
  const I18N = window.I18N;
  const DT = Core.DT;
  const $ = (id) => document.getElementById(id);

  // ------------------------------------------------------------ storage and language

  const LANG_KEY = 'trending-defense.lang.v0';
  const VOTE_KEY = 'trending-defense.votes.v0';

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
  function probText(w, W) {
    return W > 0 && w > 0 ? t('prob', { w: w, W: W, pct: ((100 * w) / W).toFixed(1) }) : t('prob.unknown');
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
    document.querySelectorAll('#langSwitch button').forEach((b) => {
      const on = b.dataset.lang === lang;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    renderTitle();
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
    spriteCache.clear();
    feedCards = makeFeedCards();
    if (state) { state.view.w = VW; state.view.h = VH; }
  }

  /** Emoji pre-rendered once to an offscreen canvas, then drawn with drawImage. */
  function sprite(emoji, size, flash) {
    const key = emoji + '|' + size + (flash ? '|f' : '');
    let c = spriteCache.get(key);
    if (c) return c;
    const px = Math.ceil(size * 1.3 * dpr);
    c = document.createElement('canvas');
    c.width = px;
    c.height = px;
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = Math.round(size * dpr) + 'px ' + EMOJI_FONT;
    g.fillText(emoji, px / 2, px / 2 + size * dpr * 0.05);
    if (flash) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillRect(0, 0, px, px);
    }
    c.dw = px / dpr;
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
  function drawFeed(camX, camY) {
    const i0 = Math.floor(camX / TILE_W) - 1, i1 = Math.floor((camX + VW) / TILE_W) + 1;
    const j0 = Math.floor(camY / TILE_H) - 1, j1 = Math.floor((camY + VH) / TILE_H) + 1;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const h = hash2(i, j);
        const card = feedCards[h & 3];
        ctx.drawImage(card, i * TILE_W + ((h >>> 8) % 60), j * TILE_H + ((h >>> 16) % 40), card.dw, card.dh);
      }
    }
  }

  // ------------------------------------------------------------ state

  let state = null;
  let paused = false;
  let acc = 0;
  let lastNow = 0;
  let shownSeq = -1;       // offer currently on screen (level-up or crate)
  let endShown = false;
  let selectedHero = Core.HEROES[0].id;
  let run = null;          // { S, C } for the next run, shown before it starts
  let seedEdited = false;
  const keys = new Set();
  // Touch and mouse: hold anywhere and drag to move, like a floating stick.
  const STICK_R = 56;
  let stick = null;        // { id, x0, y0, x, y } in CSS pixels

  // UI-only effects. These use Math.random: looks only, never game results.
  let dmgNums = [], booms = [], chains = [];
  let shakeT = 0, hurtT = 0, bombT = 0, bannerT = 0;

  // ------------------------------------------------------------ title screen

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
  }

  function renderTitle() {
    const list = $('heroList');
    list.textContent = '';
    Core.HEROES.forEach((h, i) => {
      const b = el('button', 'hero' + (h.id === selectedHero ? ' selected' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', h.id === selectedHero ? 'true' : 'false');
      b.append(
        el('span', 'hero-emoji', ICON[h.id]),
        el('span', 'hero-name', (i + 1) + '. ' + t('hero.' + h.id + '.name')),
        el('span', 'hero-badge', t('hero.selected')),
        el('span', 'hero-weapon', t('hero.weaponLine', { icon: ICON[h.weapon], weapon: t('name.' + h.weapon) })),
        el('span', 'hero-flavor', t('hero.' + h.id + '.flavor'))
      );
      b.addEventListener('click', () => selectHero(h.id));
      list.append(b);
    });
    $('controlsText').textContent = t('title.controls', { time: fmtTime(Core.BOSS_TIME) });
    renderVotes();
  }

  function selectHero(id) {
    selectedHero = id;
    renderTitle();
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

  function showTitle() {
    state = null;
    paused = false;
    ['hud', 'levelOv', 'chestOv', 'pauseOv', 'endOv'].forEach(hide);
    newRunSeeds();
    renderTitle();
    show('titleOv');
  }

  // ------------------------------------------------------------ run lifecycle

  function startRun() {
    if (!run) newRunSeeds();
    let seed = $('playerSeed').value.trim();
    if (!seed) {
      seed = randomSeedWord();
      $('playerSeed').value = seed;
    }
    state = Core.createGame({
      heroId: selectedHero, serverSeed: run.S, playerSeed: seed, commitment: run.C,
      gameplaySeed: Fair.randomUint32(), viewW: VW, viewH: VH,
    });
    run = null; // this seed is used up; a new one is made for the next run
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
    hide('titleOv');
    hide('banner');
    hide('bossBar');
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
      const camY = -nowSec * 30;
      ctx.translate(0, -camY);
      drawFeed(0, camY);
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
    drawFeed(camX, camY);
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
    if (card.from === 0) {
      const lines = [t('intro.' + card.target, { cd: Core.WEAPONS.knife.hitCd })];
      for (const c of card.changes.slice(0, 3)) {
        lines.push(t('stat.base', { stat: t('stat.' + card.target + '.' + c.stat), value: fmtStat(c.to) }));
      }
      return lines;
    }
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
    if (card.kind === 'heal') {
      b.append(el('div', 'card-prob', t('card.noDraw')));
    } else {
      b.append(el('div', 'card-prob', t('card.prob', { prob: probText(card.w, card.W) })));
      b.append(el('div', 'card-draw', t('card.draw', { k: i + 1, n: card.n })));
    }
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
    $('levelSub').textContent = offer.fallback ? t('lvl.fallbackSub') : t('lvl.sub');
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

  function fillChestTable(body) {
    body.textContent = '';
    const W = Fair.CHEST_TABLE.reduce((s, it) => s + it.w, 0);
    for (const it of Fair.CHEST_TABLE) {
      const tr = tableRow(['', ICON[it.id] + ' ' + t('chest.' + it.id), String(it.w), probText(it.w, W)]);
      tr.dataset.id = it.id;
      body.append(tr);
    }
    body.append(tableRow(['', t('pause.total'), String(W), '100%'], 'total'));
  }

  function showChest(offer) {
    hide('pauseOv');
    const body = $('chestBody');
    fillChestTable(body);
    const rows = Array.from(body.querySelectorAll('tr[data-id]'));
    const target = rows.findIndex((r) => r.dataset.id === offer.id);
    $('chestResult').textContent = t('chest.rolling');
    $('btnClaim').disabled = true;
    show('chestOv');
    // Looks only: the result was already computed when the crate opened.
    const total = 2 * rows.length + target + 1;
    let k = 0;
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
        let text = t('chest.result', { prize: t('chest.' + offer.id), prob: probText(offer.w, offer.W), n: offer.n });
        if (offer.effect === 'legend_heal') text += ' ' + t('chest.legendMaxed');
        $('chestResult').textContent = text;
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
    fillChestTable($('pauseChestBody'));
    show('pauseOv');
  }

  // ------------------------------------------------------------ end overlay, share card, verification

  let proof = null;   // what was revealed: { commitment, serverSeed (hex), playerSeed, heroId, draws, log }
  let tamper = null;  // { log, entry, step } when the toggle is on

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
    $('shareText').textContent = buildShareText(st);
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
    tamper = null;
    $('vC').textContent = proof.commitment;
    $('vS').textContent = proof.serverSeed;
    $('vP').textContent = proof.playerSeed;
    const tg = $('tamperToggle');
    tg.checked = false;
    tg.disabled = proof.log.length === 0;
    $('tamperNote').textContent = proof.log.length === 0 ? t('verify.noDraws') : '';
    setVerifyHint();
    renderDrawList();
    show('endOv');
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

  function setVerifyHint() {
    const box = $('verifyResult');
    box.className = 'verify-result';
    box.textContent = t('verify.hint');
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
    if (fe.reason === 'pick') {
      q.expected = itemName(fe.expectedLabel);
      q.actual = fe.actualLabel ? itemName(fe.actualLabel) : String(fe.actual);
    }
    return t('verify.err.' + fe.reason, q);
  }

  function runVerify() {
    if (!proof) return;
    const t0 = performance.now();
    // The whole-run check: seed against the commitment shown before the run, every
    // draw, the draw total, and a replay of every level-up pool from the hero's start.
    const res = Core.verifyRun({
      commitment: proof.commitment, serverSeed: proof.serverSeed, playerSeed: proof.playerSeed,
      heroId: proof.heroId, draws: proof.draws, log: currentLog(),
    });
    const ms = performance.now() - t0;
    const box = $('verifyResult');
    box.textContent = '';
    if (res.ok) {
      box.className = 'verify-result pass';
      box.append(el('div', 'big', t('verify.ok', { n: res.checked })), el('div', null, t('verify.okDetail', { ms: ms.toFixed(1) })));
    } else {
      box.className = 'verify-result fail';
      box.append(el('div', 'big', t('verify.fail', { msg: errorText(res.firstError) })), el('div', null, t('verify.failDetail', { n: res.checked })));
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

  // ------------------------------------------------------------ input and buttons

  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA';
    if (!typing && MOVE_CODES.has(e.code)) {
      keys.add(e.code);
      if (state && state.phase === 'play') e.preventDefault();
    }
    if (visible('titleOv')) {
      if (e.key === 'Enter' && tag !== 'BUTTON') {
        e.preventDefault();
        startRun();
      } else if (!typing) {
        const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
        if (m && Core.HEROES[+m[1] - 1]) selectHero(Core.HEROES[+m[1] - 1].id);
      }
      return;
    }
    if (!state) return;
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
  canvas.addEventListener('pointerdown', (e) => {
    if (!state || state.phase !== 'play' || paused || stick) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!stick || e.pointerId !== stick.id) return;
    stick.x = e.clientX;
    stick.y = e.clientY;
    e.preventDefault();
  });
  const endStick = (e) => { if (stick && e.pointerId === stick.id) stick = null; };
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
  window.addEventListener('resize', resize);

  document.querySelectorAll('#langSwitch button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  $('btnStart').addEventListener('click', startRun);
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
  $('btnAgain').addEventListener('click', showTitle);
  $('btnShare').addEventListener('click', async () => {
    const ok = await copyText($('shareText').textContent);
    $('shareMsg').textContent = ok ? t('share.copied') : t('share.copyFail');
  });
  $('btnVerify').addEventListener('click', runVerify);
  $('tamperToggle').addEventListener('change', (e) => {
    if (!proof) return;
    tamper = e.target.checked ? makeTamper(proof.log) : null;
    if (e.target.checked && !tamper) {
      e.target.checked = false;
      $('tamperNote').textContent = t('verify.noDraws');
      return;
    }
    $('tamperNote').textContent = tamper ? t('verify.tamperNote') : '';
    renderDrawList();
    runVerify();
  });
  $('btnProof').addEventListener('click', async () => {
    if (!proof) return;
    // Always the genuine log, even while the tamper demo is switched on.
    const data = JSON.stringify({
      commitment: proof.commitment, serverSeed: proof.serverSeed, playerSeed: proof.playerSeed,
      heroId: proof.heroId, draws: proof.draws,
      publicWeights: Fair.PUBLIC_WEIGHTS, log: proof.log,
    }, null, 2);
    const ok = await copyText(data);
    $('proofMsg').textContent = ok ? t('verify.copied') : t('share.copyFail');
  });

  // ------------------------------------------------------------ boot

  resize();
  applyLang();
  showTitle();
  requestAnimationFrame((now) => {
    lastNow = now;
    requestAnimationFrame(frame);
  });

  // Test hook for the local harness only. On the published page it would hand the
  // console the unrevealed server seed in the middle of a run.
  if (location.protocol === 'file:') {
    window.__game = { get state() { return state; }, Core: Core, Fair: Fair };
  }
})();
