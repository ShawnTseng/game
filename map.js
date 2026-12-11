/*
 * map.js: the map, a page of the book (plan.md 2.3). The gate in town opens it. One region of the
 * world map is one page (regions.js, world-map.md 1.1): a character's map opens at its home's page.
 * It is drawn on its own canvas (StageArt.map draws the pictures): the town at the bottom, the
 * region's mountains over it,
 * the next one a faint outline and the rest blank paper, and every mountain's name under it (？
 * for the outline). The ones you can go to glow, slowly brighter and dimmer (with reduced motion
 * they are framed instead and nothing moves).
 *
 * Each mountain is a button over its picture. Pressing one picks it: its card shows what is there
 * (game.js fills it). Pressing the picked one again, or the card's glowing ▶, sets out; the one
 * picked when the map opens sets out at the first press. Your own figure stands on the one you
 * would set out to, at the end of the path from the town's gate. The outline (state 'unwritten') has
 * the big 🔒 (the one every "can't pick it yet" shows); it can be picked to see its card, but pressing it again only shakes it: nobody can go there yet. Beating
 * a mountain draws it in full ('lit', its boss beside it); a mountain not ready in the game
 * (game-core.js STAGES ready) stays an outline.
 *
 *   PlaceMap.open({ region, places: [{ id, state: 'open' | 'lit' | 'unwritten', name, boss }], town, pick, label,
 *                   hero: { job, look, gear }, card(place), go(id), close(), still, lock() })
 *       region: the page (a regions.js id; its places are the ones given);
 *       town: the town's name; card: the inside of a place's card (a node); still: reduced motion;
 *       lock: the big 🔒 for an outline (a node; the emoji when not given)
 *   PlaceMap.key(e)    Enter sets out, Esc closes, arrows pick; true when it took the key
 *   PlaceMap.close()   PlaceMap.isOpen()   PlaceMap.view() (the page and where things are, for the test page)
 *
 * Plain script after stage-art.js and before game.js (which owns the screens); sets globalThis.PlaceMap.
 */
(function (root) {
  'use strict';
  const doc = root.document;
  // The open map: { opts, sel (the picked place), at (where you stand: the last picked place you
  // can go to), down (what was picked when a press began), L (layout), t0, raf, shake }
  let cur = null;

  // Where things sit on each region's page, as shares of the screen: the town at the bottom, the
  // region's first mountain right above its gate, the next one up and to the right. On a tall
  // screen everything sits higher, so the card fits under the town. A region's block adds its page.
  const PAGES = {
    east: { // 山海經
      wide: { town: [0.5, 0.8], beckon: [0.5, 0.5], wayglow: [0.73, 0.22] },
      tall: { town: [0.5, 0.64], beckon: [0.5, 0.42], wayglow: [0.66, 0.18] },
    },
  };
  const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  const $ = (id) => doc.getElementById(id);
  const now = () => root.performance.now() / 1000;

  function layout() {
    const page = PAGES[cur.opts.region] || PAGES.east;
    const w = root.innerWidth, h = root.innerHeight, tall = w < h, set = tall ? page.tall : page.wide;
    const at = (id) => { const f = set[id] || [0.5, 0.12]; return { x: f[0] * w, y: f[1] * h }; };
    return { w: w, h: h, tall: tall, res: Math.min(2, root.devicePixelRatio || 1), s: Math.max(80, Math.min(200, Math.min(w, h) * 0.26)), town: at('town'), at: at };
  }

  const seen = () => cur.opts.places.filter((p) => p.state !== 'unwritten');
  const byId = (id) => cur.opts.places.find((p) => p.id === id) || null;
  const find = (id) => { const p = byId(id); return p && p.state !== 'unwritten' ? p : null; }; // a place you can go to

  /** Lay the map out for this screen: the canvas, a button and a name for each place, the blank paper. */
  function build() {
    const L = cur.L = layout(), cv = $('mapCv'), box = $('mapPlaces');
    cv.width = Math.round(L.w * L.res);
    cv.height = Math.round(L.h * L.res);
    cv.style.width = L.w + 'px';
    cv.style.height = L.h + 'px';
    box.textContent = '';
    if (cur.opts.town) {
      const n = name('town-name', cur.opts.town);
      n.style.left = L.town.x + 'px';
      n.style.top = (L.town.y + L.s * 0.4) + 'px';
      box.append(n);
    }
    for (const p of cur.opts.places) {
      const at = L.at(p.id), blank = p.state === 'unwritten';
      p.x = at.x;
      p.y = at.y;
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = blank ? 'place unwritten' : 'place';
      b.setAttribute('aria-label', blank ? '？' : p.name);
      b.style.left = (p.x - L.s * 0.55) + 'px';
      b.style.top = (p.y - L.s * 0.5) + 'px';
      b.style.width = (L.s * 1.1) + 'px';
      b.style.height = (L.s * 0.94 + 26) + 'px';
      const n = name('', blank ? '？' : p.name);
      n.style.top = (L.s * 0.94) + 'px';
      n.setAttribute('aria-hidden', 'true');
      b.append(n);
      if (blank) { // the big 🔒 on its outline, the one every "can't pick it yet" shows (opts.lock: game.js lockMark)
        let k = cur.opts.lock ? cur.opts.lock() : null;
        if (!k) { k = doc.createElement('span'); k.className = 'lock-mark'; k.textContent = '🔒'; }
        k.setAttribute('aria-hidden', 'true');
        k.style.top = (L.s * 0.5) + 'px';
        b.append(k);
      }
      b.addEventListener('pointerdown', () => { if (cur) cur.down = cur.sel; });
      b.addEventListener('click', (e) => press(p.id, e));
      b.addEventListener('focus', () => choose(p.id));
      box.append(b);
      p.btn = b;
    }
    mark();
    placeCard();
  }

  function name(cls, text) {
    const n = doc.createElement('span');
    n.className = cls ? 'place-name ' + cls : 'place-name';
    n.textContent = text;
    return n;
  }

  function mark() {
    for (const p of cur.opts.places) if (p.btn) p.btn.setAttribute('aria-pressed', p.id === cur.sel ? 'true' : 'false');
  }

  /** The picked place's card: what game.js puts in it, and ▶ when you can go there. */
  function showCard() {
    const p = byId(cur.sel), body = $('mapCardBody');
    body.textContent = '';
    if (p && cur.opts.card) body.append(cur.opts.card(p));
    $('mapCard').classList.toggle('unwritten', !p || p.state === 'unwritten');
    placeCard();
  }

  /**
   * The card sits beside the picked place, on the side toward the middle, pointing at it; on a tall
   * screen, or where it would not fit, at the bottom.
   */
  function placeCard() {
    const card = $('mapCard'), p = byId(cur.sel), L = cur.L;
    card.classList.toggle('hidden', !p);
    if (!p || !L) return;
    card.classList.remove('docked');
    card.removeAttribute('data-side');
    card.style.left = '';
    card.style.top = '';
    const w = card.offsetWidth, h = card.offsetHeight, gap = L.s * 0.7 + 14, onLeft = p.x >= L.w / 2;
    const left = onLeft ? p.x - gap - w : p.x + gap;
    if (L.tall || left < 12 || left + w > L.w - 12) {
      card.classList.add('docked');
      return;
    }
    const top = Math.round(Math.max(12, Math.min(L.h - h - 12, p.y - h / 2)));
    card.style.left = Math.round(left) + 'px';
    card.style.top = top + 'px';
    card.dataset.side = onLeft ? 'left' : 'right'; // the card's side of the place; its point faces the place
    card.style.setProperty('--point', Math.round(Math.max(18, Math.min(h - 18, p.y - top))) + 'px');
  }

  /** Pick a place: its card shows, and if you can go there you stand on it. */
  function choose(id) {
    const p = cur && byId(id);
    if (!p || cur.sel === id) return;
    cur.sel = id;
    if (p.state !== 'unwritten') cur.at = id;
    mark();
    showCard();
    if (cur.opts.still) draw(0);
  }

  /** A place pressed: the picked one sets out (a click from a key counts as on the picked one); any other is picked. */
  function press(id, e) {
    if (!cur) return;
    const was = e && e.detail === 0 ? cur.sel : cur.down;
    cur.down = null;
    if (was === id) {
      go();
      return;
    }
    choose(id);
    const p = byId(id);
    if (p && p.state === 'unwritten') cur.shake[id] = now() - cur.t0;
  }

  /** Arrows: the next place, in the map's order (the outline too: its card shows ？). */
  function step(d) {
    const list = cur.opts.places, i = list.findIndex((p) => p.id === cur.sel);
    const p = list[Math.max(0, Math.min(list.length - 1, i + d))];
    if (!p) return;
    choose(p.id);
    if (p.btn) p.btn.focus({ preventScroll: true });
  }

  /** Set out to the picked place; the outline only shakes. */
  function go() {
    const p = cur && byId(cur.sel);
    if (!p) return;
    if (p.state === 'unwritten') {
      cur.shake[p.id] = now() - cur.t0;
      return;
    }
    const o = cur.opts;
    close();
    o.go(p.id);
  }

  /** A pressed outline shakes a little: it heard you, but nobody can go there yet. */
  function shakeOf(id, t) {
    const at = cur.shake[id];
    if (at == null || cur.opts.still) return 0;
    const d = t - at;
    return d < 0.3 ? Math.sin(d * 55) * 7 * (1 - d / 0.3) : 0;
  }

  /** Draw a picture from WorldArt, held still. */
  function pic(ctx, code, x, y, size) {
    const W = root.WorldArt;
    if (W && W.box(code)) W.draw(ctx, code, x, y, { size: size, still: true });
  }

  /** You, standing where the path from the gate ends. */
  function drawHero(ctx, p, t) {
    const W = root.WorldArt, h = cur.opts.hero, L = cur.L;
    if (!W || !h || !h.job) return;
    const size = L.s * 0.5;
    W.draw(ctx, h.job, p.x, p.y + L.s * 0.32 - size * 0.34, { size: size, look: h.look || {}, gear: h.gear || null, anim: 'idle', t: t, still: cur.opts.still, res: L.res });
  }

  function draw(t) {
    const A = root.StageArt, L = cur.L, ctx = $('mapCv').getContext('2d');
    if (!A) return;
    const still = cur.opts.still, k = still ? 0.5 : A.map.beat(t); // the town's gate breathes with the same beat
    ctx.setTransform(L.res, 0, 0, L.res, 0, 0);
    A.map.paper(ctx, L.w, L.h);
    const gate = A.map.town(ctx, L.town.x, L.town.y, L.s * 0.9);
    const list = seen();
    for (const p of list) A.map.glow(ctx, p.x, p.y, L.s, p.id === cur.sel ? 1 : k * 0.6); // light under each place you can go to
    for (const p of list) A.map.place(ctx, p.id, p.x, p.y, L.s, p.state);
    for (const p of cur.opts.places) if (p.state === 'unwritten') A.map.outline(ctx, p.x, p.y, L.s, shakeOf(p.id, t));
    for (const p of list) { // the picked place shines steadily, brighter than the others ever get; the others breathe
      if (p.id === cur.sel) A.map.halo(ctx, p.x, p.y, L.s, 1);
      else if (!still) A.map.halo(ctx, p.x, p.y, L.s, k * 0.6);
    }
    const at = find(cur.at);
    if (at) A.map.path(ctx, gate.gateX, gate.gateY, at.x, at.y + L.s * 0.32, L.s, t);
    for (const p of list) {
      A.map.fire(ctx, p.x + L.s * 0.44, p.y + L.s * 0.3, L.s, p.state === 'lit', t);
      if (p.state === 'lit' && p.boss) pic(ctx, p.boss, p.x - L.s * 0.5, p.y - L.s * 0.3, L.s * 0.42);
    }
    if (still) for (const p of list) if (p.id !== cur.sel) A.map.frame(ctx, p.x, p.y, L.s);
    const sel = byId(cur.sel);
    if (sel) A.map.ring(ctx, sel.x, sel.y, L.s * 0.62, t);
    if (at) drawHero(ctx, at, t);
  }

  function loop() {
    if (!cur) return;
    draw(now() - cur.t0);
    if (!cur.opts.still) cur.raf = root.requestAnimationFrame(loop);
  }

  function onResize() {
    if (!cur) return;
    build();
    if (cur.opts.still) draw(0);
  }

  function open(opts) {
    close();
    cur = { opts: opts, sel: opts.pick, at: opts.pick, down: null, L: null, t0: now(), raf: 0, shake: {} };
    const ov = $('mapOv');
    ov.setAttribute('aria-label', opts.label || '');
    ov.classList.remove('hidden');
    showCard();
    build();
    root.addEventListener('resize', onResize);
    loop();
    const p = byId(cur.sel);
    if (p && p.btn) p.btn.focus({ preventScroll: true });
  }

  function close() {
    if (!cur) return;
    root.cancelAnimationFrame(cur.raf);
    root.removeEventListener('resize', onResize);
    $('mapPlaces').textContent = '';
    $('mapCardBody').textContent = '';
    $('mapCard').classList.add('hidden');
    $('mapOv').classList.add('hidden');
    cur = null;
  }

  function key(e) {
    if (!cur) return false;
    if (e.code === 'Escape') {
      e.preventDefault();
      cur.opts.close();
      return true;
    }
    const t = e.target, own = t && t.tagName === 'BUTTON' && !t.classList.contains('place'); // ▶ and ✕ do their own thing
    if ((e.key === 'Enter' || e.code === 'NumpadEnter') && !own) {
      e.preventDefault();
      go();
      return true;
    }
    if (STEP[e.code]) {
      e.preventDefault();
      step(STEP[e.code]);
      return true;
    }
    return false;
  }

  if (doc && $('mapOv')) {
    $('btnMapGo').addEventListener('click', go);
    $('btnMapClose').addEventListener('click', () => { if (cur) cur.opts.close(); });
  }

  root.PlaceMap = {
    open: open,
    close: close,
    key: key,
    isOpen: () => !!cur,
    /** Where things are now (CSS pixels): the picked place, where you stand, each place's state and middle. */
    view: () => (cur ? { region: cur.opts.region, sel: cur.sel, at: cur.at, s: cur.L.s, places: cur.opts.places.map((p) => ({ id: p.id, state: p.state, x: p.x, y: p.y })) } : null),
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
