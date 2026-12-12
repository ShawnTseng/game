/*
 * map.js: the map, pages of the book (plan.md 2.3). The gate in town opens it. One region of the
 * world map is one page (regions.js, world-map.md 1.1), and one more page is the world (W2, 3.1):
 * the town in the middle and each region the way out of town toward it (east, west), the ones a
 * character can go into inked and glowing, the others faint with the big 🔒 (beating your home's first
 * boss opens them, GameCore.regionOpen). Pressing a region you can go into, then again (or the card's
 * ▶), turns to its page; a region page's 🗺 in its top left corner turns back to the world.
 *
 * A region's page is drawn on its own canvas (StageArt.map draws the pictures): the town at the
 * bottom, the region's places over it, the next one a faint outline and the rest blank paper, and
 * every place's name under it (？ for the outline). The ones you can go to glow, slowly brighter and
 * dimmer (with reduced motion they are framed instead and nothing moves).
 *
 * Each place (or region) is a button over its picture. Pressing one picks it: its card shows what is
 * there (game.js fills it). Pressing the picked one again, or the card's glowing ▶, sets out (a
 * region: turns to its page); the one picked when a page opens goes at the first press. Your own
 * figure stands on the one you would go to, at the end of the path from the town. The outline (state
 * 'unwritten') has the big 🔒 (the one every "can't pick it yet" shows); it can be picked to see its
 * card, but pressing it again only shakes it: nobody can go there yet. Beating a place draws it in
 * full ('lit', its boss beside it); a place not ready in the game (game-core.js STAGES ready) stays
 * an outline.
 *
 *   PlaceMap.open({ regions: [{ id, name, open, places: [{ id, state: 'open' | 'lit' | 'unwritten', name, boss }] }],
 *                   page, pick, town, label, world, hero: { job, look, gear }, card(place), regionCard(region),
 *                   go(id), close(), still, lock() })
 *       page: the page it opens at, a region's id or 'world'; pick: what is picked there (a place, or
 *       on the world page a region); town: the town's name; label: a region page's name read aloud,
 *       world: the world page's; card, regionCard: the inside of a place's or a region's card (a node);
 *       still: reduced motion; lock: the big 🔒 for an outline (a node; the emoji when not given)
 *   PlaceMap.key(e)    Enter goes, Esc closes, arrows pick; true when it took the key
 *   PlaceMap.close()   PlaceMap.isOpen()   PlaceMap.view() (the page and where things are, for the test page)
 *   PlaceMap.page(id)  turn to a page ('world' or a region you can go into)
 *
 * Plain script after stage-art.js and before game.js (which owns the screens); sets globalThis.PlaceMap.
 */
(function (root) {
  'use strict';
  const doc = root.document;
  // The open map: { opts, page ('world' or a region id), items (what the page shows: places, or
  // regions), sel (the picked one), at (where you stand: the last picked one you can go to), down
  // (what was picked when a press began), L (layout), t0, raf, shake }
  let cur = null;
  const WORLD = 'world';
  const bandOf = (page) => (page === WORLD ? 'east' : page); // a page's band (pixel art, style.css data-region): a region's own; the world page's is 山海經's for now (the map is not told your home)

  // Where things sit on each page, as shares of the screen. A region's page: the town at the bottom,
  // the region's first place right above its gate, the next one up and to the right. On a tall
  // screen everything sits higher, so the card fits under the town. A region's block adds its page.
  // The world: the town in the middle, each region the way out of town toward it.
  const PAGES = {
    east: { // 山海經
      wide: { town: [0.5, 0.8], beckon: [0.5, 0.5], wayglow: [0.73, 0.22] },
      tall: { town: [0.5, 0.64], beckon: [0.5, 0.42], wayglow: [0.66, 0.18] },
    },
    west: { // Greece
      wide: { town: [0.5, 0.8], lerna: [0.5, 0.5] },
      tall: { town: [0.5, 0.64], lerna: [0.5, 0.42] },
    },
    world: {
      wide: { town: [0.5, 0.56], east: [0.78, 0.4], west: [0.22, 0.4] },
      tall: { town: [0.5, 0.48], east: [0.75, 0.25], west: [0.25, 0.25] },
    },
  };
  const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  const $ = (id) => doc.getElementById(id);
  const now = () => root.performance.now() / 1000;
  const onWorld = () => cur.page === WORLD;
  const regionOf = (id) => cur.opts.regions.find((r) => r.id === id) || null;

  /**
   * What a page shows: a region's places as given; on the world page each region, as a place is:
   * 'lit' once one of its places is, 'open' while it can be gone into, else 'unwritten' (the 🔒);
   * its picture is its first place's.
   */
  function itemsOf(page) {
    if (page !== WORLD) { const r = regionOf(page); return r ? r.places : []; }
    return cur.opts.regions.map((r) => ({
      id: r.id, name: r.name, region: r, place: r.places[0] ? r.places[0].id : null,
      state: !r.open ? 'unwritten' : r.places.some((p) => p.state === 'lit') ? 'lit' : 'open',
    }));
  }

  function layout() {
    const page = PAGES[cur.page] || PAGES.east;
    const w = root.innerWidth, h = root.innerHeight, tall = w < h, set = tall ? page.tall : page.wide;
    const at = (id) => { const f = set[id] || [0.5, 0.12]; return { x: f[0] * w, y: f[1] * h }; };
    // pixel art gets the screen's own pixels, as the game's canvas does (game.js resize): a 2x map stretched 1.5 times on a 3x phone has uneven pixels
    const res = Math.min(root.PixelArt && root.PixelArt.on ? 3 : 2, root.devicePixelRatio || 1);
    return { w: w, h: h, tall: tall, res: res, s: Math.max(80, Math.min(200, Math.min(w, h) * 0.26)), town: at('town'), at: at };
  }

  const seen = () => cur.items.filter((p) => p.state !== 'unwritten');
  const byId = (id) => cur.items.find((p) => p.id === id) || null;
  const find = (id) => { const p = byId(id); return p && p.state !== 'unwritten' ? p : null; }; // one you can go to

  /** Lay the page out for this screen: the canvas, a button and a name for each place, the blank paper. */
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
    for (const p of cur.items) {
      const at = L.at(p.id), blank = p.state === 'unwritten', said = blank && !onWorld() ? '？' : p.name; // a region keeps its name, locked or not
      p.x = at.x;
      p.y = at.y;
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = blank ? 'place unwritten' : 'place';
      if (onWorld()) b.classList.add('region');
      b.setAttribute('aria-label', said);
      b.style.left = (p.x - L.s * 0.55) + 'px';
      b.style.top = (p.y - L.s * 0.5) + 'px';
      b.style.width = (L.s * 1.1) + 'px';
      b.style.height = (L.s * 0.94 + 26) + 'px';
      const n = name('', said);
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
    const wb = $('btnMapWorld');
    if (wb) wb.classList.toggle('hidden', onWorld() || cur.opts.regions.length < 2);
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
    for (const p of cur.items) if (p.btn) p.btn.setAttribute('aria-pressed', p.id === cur.sel ? 'true' : 'false');
  }

  /** The picked one's card: what game.js puts in it, and ▶ when you can go there. */
  function showCard() {
    const p = byId(cur.sel), body = $('mapCardBody'), fill = onWorld() ? cur.opts.regionCard : cur.opts.card;
    body.textContent = '';
    if (p && fill) body.append(fill(onWorld() ? p.region : p));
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
    const edge = root.PixelArt && root.PixelArt.on ? 30 : 12; // the pixel page has a band 22 px tall top and bottom
    const top = Math.round(Math.max(edge, Math.min(L.h - h - edge, p.y - h / 2)));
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

  /** A place pressed: the picked one goes (a click from a key counts as on the picked one); any other is picked. */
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
    const list = cur.items, i = list.findIndex((p) => p.id === cur.sel);
    const p = list[Math.max(0, Math.min(list.length - 1, i + d))];
    if (!p) return;
    choose(p.id);
    if (p.btn) p.btn.focus({ preventScroll: true });
  }

  /** Set out to the picked place, or on the world page turn to the picked region's page; the outline only shakes. */
  function go() {
    const p = cur && byId(cur.sel);
    if (!p) return;
    if (p.state === 'unwritten') {
      cur.shake[p.id] = now() - cur.t0;
      return;
    }
    if (onWorld()) {
      turn(p.id, null);
      return;
    }
    const o = cur.opts;
    close();
    o.go(p.id);
  }

  /**
   * Turn to a page: the world, or a region you can go into. pick: what is picked there (none: on a
   * region, the place you went to last there, else its newest one you can go to; on the world, the
   * region you came from).
   */
  function turn(page, pick) {
    if (!cur) return;
    if (page !== WORLD && !(regionOf(page) && regionOf(page).open)) return;
    const from = cur.page;
    cur.page = page;
    cur.items = itemsOf(page);
    let sel = pick && byId(pick) ? pick : null;
    if (!sel && page === WORLD) sel = byId(from) ? from : null;
    if (!sel && page !== WORLD) {
      const r = regionOf(page), can = seen();
      sel = r.pick && find(r.pick) ? r.pick : can.length ? can[can.length - 1].id : cur.items[0] ? cur.items[0].id : null;
    }
    cur.sel = sel;
    cur.at = find(sel) ? sel : null;
    cur.shake = {};
    $('mapOv').setAttribute('aria-label', (page === WORLD ? cur.opts.world : cur.opts.label) || '');
    $('mapOv').dataset.region = bandOf(page);
    showCard();
    build();
    if (cur.opts.still) draw(0);
    const p = byId(cur.sel);
    if (p && p.btn) p.btn.focus({ preventScroll: true });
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
    const still = cur.opts.still, k = still ? 0.5 : A.map.beat(t), world = onWorld(); // the town's gate breathes with the same beat
    ctx.setTransform(L.res, 0, 0, L.res, 0, 0);
    A.map.paper(ctx, L.w, L.h, bandOf(cur.page));
    const gate = A.map.town(ctx, L.town.x, L.town.y, L.s * 0.9);
    const list = seen();
    for (const p of list) A.map.glow(ctx, p.x, p.y, L.s, p.id === cur.sel ? 1 : k * 0.6); // light under each place you can go to
    if (world) for (const p of cur.items) { if (p.place) A.map.place(ctx, p.place, p.x + shakeOf(p.id, t), p.y, L.s, p.state === 'unwritten' ? 'faint' : 'lit'); } // a region: its first place's picture, faint while locked
    else {
      for (const p of list) A.map.place(ctx, p.id, p.x, p.y, L.s, p.state);
      for (const p of cur.items) if (p.state === 'unwritten') A.map.outline(ctx, p.x, p.y, L.s, shakeOf(p.id, t));
    }
    for (const p of list) { // the picked place shines steadily, brighter than the others ever get; the others breathe
      if (p.id === cur.sel) A.map.halo(ctx, p.x, p.y, L.s, 1);
      else if (!still) A.map.halo(ctx, p.x, p.y, L.s, k * 0.6);
    }
    const at = find(cur.at);
    if (at) {
      // the way out of town toward it: from the gate on a region's page, from the town's side on the world's
      const side = world ? Math.sign(at.x - L.town.x) || 1 : 0;
      if (world) A.map.path(ctx, L.town.x + side * L.s * 0.45, L.town.y, at.x, at.y + L.s * 0.32, L.s, t);
      else A.map.path(ctx, gate.gateX, gate.gateY, at.x, at.y + L.s * 0.32, L.s, t);
    }
    if (!world) {
      for (const p of list) {
        A.map.fire(ctx, p.x + L.s * 0.44, p.y + L.s * 0.3, L.s, p.state === 'lit', t);
        if (p.state === 'lit' && p.boss) pic(ctx, p.boss, p.x - L.s * 0.5, p.y - L.s * 0.3, L.s * 0.42);
      }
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
    const page = opts.page === WORLD || (opts.regions || []).some((r) => r.id === opts.page && r.open) ? opts.page : (opts.regions[0] || {}).id;
    cur = { opts: opts, page: page, items: [], sel: opts.pick, at: null, down: null, L: null, t0: now(), raf: 0, shake: {} };
    cur.items = itemsOf(page);
    if (!byId(cur.sel)) cur.sel = cur.items[0] ? cur.items[0].id : null;
    cur.at = find(cur.sel) ? cur.sel : null;
    const ov = $('mapOv');
    ov.setAttribute('aria-label', (page === WORLD ? opts.world : opts.label) || '');
    ov.dataset.region = bandOf(page);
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
    const t = e.target, own = t && t.tagName === 'BUTTON' && !t.classList.contains('place'); // ▶, 🗺 and ✕ do their own thing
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
    if ($('btnMapWorld')) $('btnMapWorld').addEventListener('click', () => turn(WORLD, null));
  }

  root.PlaceMap = {
    open: open,
    close: close,
    key: key,
    page: (id) => turn(id, null),
    isOpen: () => !!cur,
    /** Where things are now (CSS pixels): the page, the picked one, where you stand, each one's state and middle. */
    view: () => (cur ? { page: cur.page, region: cur.page === WORLD ? null : cur.page, sel: cur.sel, at: cur.at, s: cur.L.s, places: cur.items.map((p) => ({ id: p.id, state: p.state, x: p.x, y: p.y })) } : null),
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
