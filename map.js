/*
 * map.js: the guild's map (stages.md). 出發 in town opens it; you pick a place and press 出發
 * again. It is drawn on its own canvas (StageArt.map draws the pictures): the town at the bottom,
 * the places over it, fog over what nobody has reached. A place that can be picked is a button
 * over its picture: its name is read aloud, never written (the map's only word is 出發).
 * Reaching dawn in a place lights it (a fire in its bowl, drawn in colour, its boss beside it)
 * and brings the next place out of the fog.
 *
 *   PlaceMap.open({ places: [{ id, state: 'open' | 'lit' | 'fog', name, boss }], pick, label,
 *                   go(id), close(), still })     still: reduced motion, nothing moves
 *   PlaceMap.key(e)    Enter starts, Esc closes, arrows pick; true when it took the key
 *   PlaceMap.close()   PlaceMap.isOpen()   PlaceMap.view() (where things are, for the test page)
 *
 * Plain script after stage-art.js and before game.js (which owns the screens); sets globalThis.PlaceMap.
 */
(function (root) {
  'use strict';
  const doc = root.document;
  let cur = null; // the open map: { opts, sel, L (layout), fog, t0, raf, shake }

  // Where things sit, as shares of the screen: the town at the bottom, Bone Beach right above
  // its gate, the Fruit Grove up and to the right past a band of fog (stages.md).
  const SPOTS = {
    wide: { town: [0.5, 0.8], beach: [0.5, 0.5], orchard: [0.73, 0.22] },
    tall: { town: [0.5, 0.8], beach: [0.5, 0.56], orchard: [0.66, 0.3] },
  };
  const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  const $ = (id) => doc.getElementById(id);
  const now = () => root.performance.now() / 1000;

  function layout() {
    const w = root.innerWidth, h = root.innerHeight, set = w >= h ? SPOTS.wide : SPOTS.tall;
    const at = (id) => { const f = set[id] || [0.5, 0.12]; return { x: f[0] * w, y: f[1] * h }; };
    return { w: w, h: h, res: Math.min(2, root.devicePixelRatio || 1), s: Math.max(80, Math.min(200, Math.min(w, h) * 0.26)), town: at('town'), at: at };
  }

  const seen = () => cur.opts.places.filter((p) => p.state !== 'fog');
  const find = (id) => cur.opts.places.find((p) => p.id === id && p.state !== 'fog') || null;

  /** Lay the map out for this screen: the canvas, a button over each place you can pick, the fog. */
  function build() {
    const L = cur.L = layout(), cv = $('mapCv'), box = $('mapPlaces');
    cv.width = Math.round(L.w * L.res);
    cv.height = Math.round(L.h * L.res);
    cv.style.width = L.w + 'px';
    cv.style.height = L.h + 'px';
    box.textContent = '';
    for (const p of cur.opts.places) {
      const at = L.at(p.id);
      p.x = at.x;
      p.y = at.y;
      p.btn = null;
      if (p.state === 'fog') continue;
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'place';
      b.setAttribute('aria-label', p.name);
      b.style.left = (p.x - L.s * 0.55) + 'px';
      b.style.top = (p.y - L.s * 0.5) + 'px';
      b.style.width = (L.s * 1.1) + 'px';
      b.style.height = L.s + 'px';
      b.addEventListener('click', () => pick(p.id));
      b.addEventListener('focus', () => pick(p.id));
      b.addEventListener('dblclick', go);
      box.append(b);
      p.btn = b;
    }
    const A = root.StageArt;
    cur.fog = A ? A.map.fog(L.w, L.h, L.res, L.town.y - L.s * 0.45, seen().map((p) => ({ x: p.x, y: p.y, r: L.s * 0.85 }))) : null;
    mark();
  }

  function mark() {
    for (const p of cur.opts.places) if (p.btn) p.btn.setAttribute('aria-pressed', p.id === cur.sel ? 'true' : 'false');
    $('btnMapGo').disabled = !find(cur.sel);
  }

  function pick(id) {
    if (!cur || !find(id) || cur.sel === id) return;
    cur.sel = id;
    mark();
    if (cur.opts.still) draw(0);
  }

  /** Arrows: the next place you can pick, in the map's order. */
  function step(d) {
    const list = seen(), i = list.findIndex((p) => p.id === cur.sel);
    const p = list[Math.max(0, Math.min(list.length - 1, i + d))];
    if (!p) return;
    pick(p.id);
    if (p.btn) p.btn.focus();
  }

  function go() {
    if (!cur || !find(cur.sel)) return;
    const o = cur.opts, id = cur.sel;
    close();
    o.go(id);
  }

  /** A pressed patch of fog shakes a little: it heard you, but nobody can go there yet. */
  function shakeOf(id, t) {
    const at = cur.shake[id];
    if (at == null || cur.opts.still) return 0;
    const d = t - at;
    return d < 0.3 ? Math.sin(d * 55) * 7 * (1 - d / 0.3) : 0;
  }

  /** Draw a picture from WorldArt or StageArt, whichever has it, held still. */
  function pic(ctx, code, x, y, size) {
    const S = root.StageArt, W = root.WorldArt;
    if (S && S.box(code)) S.draw(ctx, code, x, y, { size: size, still: true });
    else if (W && W.box(code)) W.draw(ctx, code, x, y, { size: size, still: true });
  }

  function draw(t) {
    const A = root.StageArt, L = cur.L, ctx = $('mapCv').getContext('2d');
    if (!A) return;
    ctx.setTransform(L.res, 0, 0, L.res, 0, 0);
    A.map.paper(ctx, L.w, L.h);
    const gate = A.map.town(ctx, L.town.x, L.town.y, L.s * 0.9);
    const list = seen();
    for (const p of list) A.map.place(ctx, p.id, p.x, p.y, L.s, p.state);
    if (cur.fog) ctx.drawImage(cur.fog, 0, 0, L.w, L.h);
    for (const p of cur.opts.places) if (p.state === 'fog') A.map.cloud(ctx, p.x, p.y, L.s, shakeOf(p.id, t));
    const sel = find(cur.sel);
    if (sel) A.map.path(ctx, gate.gateX, gate.gateY, sel.x, sel.y + L.s * 0.32, L.s, t);
    for (const p of list) {
      A.map.fire(ctx, p.x + L.s * 0.44, p.y + L.s * 0.3, L.s, p.state === 'lit', t);
      if (p.state === 'lit' && p.boss) pic(ctx, p.boss, p.x - L.s * 0.5, p.y - L.s * 0.3, L.s * 0.42);
    }
    if (sel) A.map.ring(ctx, sel.x, sel.y, L.s * 0.62, t);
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

  function onCanvas(e) {
    if (!cur) return;
    const L = cur.L, t = now() - cur.t0;
    for (const p of cur.opts.places) {
      if (p.state === 'fog' && Math.hypot(e.clientX - p.x, e.clientY - p.y) < L.s * 0.6) cur.shake[p.id] = t;
    }
  }

  function open(opts) {
    close();
    cur = { opts: opts, sel: opts.pick, L: null, fog: null, t0: now(), raf: 0, shake: {} };
    const ov = $('mapOv');
    ov.setAttribute('aria-label', opts.label || '');
    ov.classList.remove('hidden');
    build();
    root.addEventListener('resize', onResize);
    loop();
    const p = find(cur.sel);
    if (p && p.btn) p.btn.focus({ preventScroll: true });
  }

  function close() {
    if (!cur) return;
    root.cancelAnimationFrame(cur.raf);
    root.removeEventListener('resize', onResize);
    $('mapPlaces').textContent = '';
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
    const t = e.target, own = t && t.tagName === 'BUTTON' && !t.classList.contains('place'); // 出發 and ✕ do their own thing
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
    $('mapCv').addEventListener('click', onCanvas);
  }

  root.PlaceMap = {
    open: open,
    close: close,
    key: key,
    isOpen: () => !!cur,
    /** Where things are now (CSS pixels): the chosen place and each place's state and middle. */
    view: () => (cur ? { sel: cur.sel, s: cur.L.s, places: cur.opts.places.map((p) => ({ id: p.id, state: p.state, x: p.x, y: p.y })) } : null),
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
