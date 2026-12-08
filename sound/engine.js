/*
 * engine.js: plays the recorded sounds listed in sounds.js (files in files/), with the rules in
 * sound-notes.md: how many at once, how close together, what ducks what, mute and volume.
 *
 * Browser only (Web Audio). One AudioContext, made on the first tap or key press (browsers keep a
 * page silent until then); right after that every file is fetched and decoded once. A sound is then
 * one buffer source, one gain and one panner (the panner also keeps mono files as loud as measured).
 *
 * Game-facing calls (ids only, no text):
 *   sound.event('gem' | 'dmg' | 'kill' | 'shell' | 'boom' | 'slash' | 'arrow', n)
 *                                   counted, then frame() plays at most one of each per frame
 *   sound.play(id, { variant, db, pan })   everything else (ids in sounds.js)
 *   sound.frame()                   once per animation frame
 *   sound.stopAll()                 stop everything now
 *   sound.settings() / sound.set({ on, master, music, sfx })   saved in localStorage
 */
(function (root) {
  'use strict';
  const LIST = root.SoundList || {};

  // gap: least time between two of the same (s); voices: most of the same at once; prio: who wins
  // when the 12 voices are full (higher stays; 1 and 2 are the small, frequent ones); duck: what it
  // pushes down while it plays; jitter: random pitch, so a sound heard thousands of times varies.
  const RULES = {
    pickup: { gap: 0.055, voices: 3, prio: 1 },
    hit: { gap: 0.045, voices: 3, prio: 1, jitter: 0.04 },
    kill: { gap: 0.07, voices: 4, prio: 2, jitter: 0.04 },
    crab: { gap: 0.08, voices: 2, prio: 2, jitter: 0.04 },
    slash: { gap: 0.1, voices: 2, prio: 3, jitter: 0.03 },
    arrow: { gap: 0.1, voices: 2, prio: 3, jitter: 0.03 },
    boom: { gap: 0.08, voices: 3, prio: 3, jitter: 0.03 },
    pulse: { gap: 0.5, voices: 1, prio: 3 },
    whirl: { gap: 0.5, voices: 1, prio: 4 },  // the Swordsman's Whirlwind, every few seconds: over the cuts
    drum: { gap: 0.3, voices: 2, prio: 4, jitter: 0.02 }, // his War Drum going in, then its beats
    bossShot: { gap: 1, voices: 1, prio: 3 },
    tick: { gap: 0.03, voices: 2, prio: 3 },
    button: { gap: 0.04, voices: 2, prio: 3 },
    panel: { gap: 0.15, voices: 1, prio: 3 },
    page: { gap: 0.15, voices: 1, prio: 3 },
    learn: { gap: 0.06, voices: 2, prio: 3 },
    hurt: { gap: 0.25, voices: 1, prio: 4, jitter: 0.03, duck: { small: -6, hold: 0.15 } },
    pick: { gap: 0.1, voices: 1, prio: 4 },
    chestDrop: { gap: 0.5, voices: 1, prio: 4 },
    killBig: { gap: 0.5, voices: 1, prio: 4 },
    vacuum: { gap: 1, voices: 1, prio: 4 },
    ring: { gap: 2, voices: 1, prio: 4 },
    elite: { gap: 2, voices: 1, prio: 4, duck: { small: -4, hold: 1.0 } },
    open: { gap: 0.3, voices: 1, prio: 5, duck: { small: -8, hold: 1.0 } },
    start: { gap: 1, voices: 1, prio: 5 },
    bomb: { gap: 1, voices: 1, prio: 5, duck: { small: -8, hold: 1.2 } },
    levelup: { gap: 0.4, voices: 1, prio: 5, duck: { small: -8, hold: 1.0 } },
    boss: { gap: 5, voices: 1, prio: 6, duck: { small: -8, hold: 3.0 } },
    win: { gap: 5, voices: 1, prio: 6, duck: { small: -20, hold: 2.0 } },
    lose: { gap: 5, voices: 1, prio: 6, duck: { small: -20, hold: 2.0 } },
  };
  // the frequent moments, counted and played once per frame: event -> sound (a shell's knock plays
  // the recording still named crab)
  const MERGED = { gem: 'pickup', dmg: 'hit', kill: 'kill', shell: 'crab', boom: 'boom', slash: 'slash', arrow: 'arrow' };
  const RANDOM = { hit: 1, kill: 1, crab: 1, hurt: 1, slash: 1, arrow: 1, boom: 1 }; // the rest: variant 0 unless asked
  const MAX_VOICES = 12;
  const LADDER = [0, 2, 4, 7, 9, 12, 14, 16]; // semitones: light points picked one after another climb these
  const LADDER_BASE = 0.75;                   // the bottom step plays the file a fourth lower
  const LADDER_RESET = 0.6;                   // s without a pickup and the ladder starts again at the bottom
  const DEFAULTS = { on: true, master: 0.8, music: 0.6, sfx: 0.8 };
  // There is no background music: the music slider only carries the short music (level-up, a win,
  // a loss), which must stand over a busy fight, so its bus sits 3 dB higher at the same slider.
  const MUSIC_TRIM_DB = 3;

  function loadSettings(key) {
    const s = Object.assign({}, DEFAULTS);
    try {
      const raw = JSON.parse(root.localStorage.getItem(key) || 'null');
      if (raw && typeof raw === 'object') {
        if (typeof raw.on === 'boolean') s.on = raw.on;
        ['master', 'music', 'sfx'].forEach(function (k) { if (typeof raw[k] === 'number' && raw[k] >= 0 && raw[k] <= 1) s[k] = raw[k]; });
      }
    } catch (e) { /* private window or blocked storage: defaults */ }
    return s;
  }
  function saveSettings(key, s) {
    try { root.localStorage.setItem(key, JSON.stringify(s)); } catch (e) { /* not saved, still works */ }
  }
  // sliders are 0..1; ears hear loudness roughly by the square
  function taper(v) { return v * v; }
  function dbToGain(db) { return Math.pow(10, db / 20); }

  function create(opts) {
    opts = opts || {};
    const key = opts.key || 'game.sound.v1';
    const base = opts.base || 'files/';
    const st = {
      ctx: null, bus: null, buffers: {}, ready: false, loadMs: 0, failed: [],
      settings: loadSettings(key), voices: [], last: {},
      pending: {}, ladder: { step: 0, at: -9, top: 0 },
      readyCbs: [], probeMax: 0,
    };
    Object.keys(MERGED).forEach(function (k) { st.pending[k] = 0; });

    function ensure() {
      if (st.ctx) return st.ctx;
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      st.ctx = new AC({ latencyHint: 'interactive' });
      build();
      loadAll();
      return st.ctx;
    }

    function build() {
      const c = st.ctx;
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -6; limiter.knee.value = 3; limiter.ratio.value = 12;
      limiter.attack.value = 0.002; limiter.release.value = 0.15;
      const master = c.createGain();
      master.connect(limiter);
      limiter.connect(c.destination);
      const music = c.createGain();
      music.connect(master);
      const sfx = c.createGain();
      sfx.connect(master);
      const small = c.createGain(), smallDuck = c.createGain(), main = c.createGain();
      small.connect(smallDuck); smallDuck.connect(sfx); main.connect(sfx);
      const probe = c.createAnalyser();
      probe.fftSize = 2048;
      limiter.connect(probe);
      st.bus = { master: master, music: music, sfx: sfx, small: small, smallDuck: smallDuck, main: main, limiter: limiter, probe: probe };
      apply(0);
    }

    function apply(fade) {
      if (!st.ctx) return;
      const t = st.ctx.currentTime, s = st.settings, b = st.bus;
      const set = function (p, v) { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + (fade || 0.001)); };
      set(b.master.gain, s.on ? taper(s.master) : 0);
      set(b.music.gain, taper(s.music) * dbToGain(MUSIC_TRIM_DB));
      set(b.sfx.gain, taper(s.sfx));
      // muted or hidden: let the context sleep, so a muted game costs nothing
      if (!s.on || (root.document && root.document.hidden)) {
        setTimeout(function () { if (st.ctx && (!st.settings.on || root.document.hidden)) st.ctx.suspend(); }, (fade || 0) * 1000 + 30);
      } else if (st.ctx.state === 'suspended') {
        st.ctx.resume();
      }
    }

    // Fetch and decode every file once (the callback form of decodeAudioData works in every browser).
    function loadAll() {
      const c = st.ctx, t0 = (root.performance || Date).now(), jobs = [];
      Object.keys(LIST).forEach(function (id) {
        st.buffers[id] = [];
        LIST[id].files.forEach(function (f, v) { jobs.push([id, v, f]); });
      });
      let left = jobs.length;
      const done = function () {
        if (--left > 0) return;
        st.ready = true;
        st.loadMs = Math.round((root.performance || Date).now() - t0);
        st.readyCbs.splice(0).forEach(function (f) { f(); });
      };
      if (!left) { left = 1; done(); return; }
      jobs.forEach(function (j) {
        root.fetch(base + j[2]).then(function (r) {
          if (!r.ok) throw new Error(r.status + ' ' + j[2]);
          return r.arrayBuffer();
        }).then(function (bytes) {
          c.decodeAudioData(bytes, function (buf) { st.buffers[j[0]][j[1]] = buf; done(); },
            function () { st.failed.push(j[2]); done(); });
        }).catch(function () { st.failed.push(j[2]); done(); });
      });
    }

    function unlock() {
      const c = ensure();
      if (!c) return;
      if (st.settings.on && c.state === 'suspended' && !(root.document && root.document.hidden)) c.resume();
    }

    function clean(now) {
      st.voices = st.voices.filter(function (v) { return v.end > now; });
    }
    function stopVoice(v) {
      try { v.g.gain.setTargetAtTime(0, st.ctx.currentTime, 0.01); v.src.stop(st.ctx.currentTime + 0.05); } catch (e) { /* ended */ }
      const i = st.voices.indexOf(v);
      if (i >= 0) st.voices.splice(i, 1);
    }

    function duck(d) {
      const t = st.ctx.currentTime, p = st.bus.smallDuck.gain;
      p.cancelScheduledValues(t);
      p.setValueAtTime(p.value, t);
      p.setTargetAtTime(dbToGain(d.small), t, 0.03);
      p.setTargetAtTime(1, t + d.hold, 0.35);
    }

    /** Play one sound now. Returns true if it played (false: muted, not loaded, or held back by a rule). */
    function play(id, o) {
      o = o || {};
      const c = st.ctx;
      if (!c || !st.settings.on || c.state !== 'running') return false;
      const bufs = st.buffers[id], rule = RULES[id];
      if (!bufs || !bufs.length || !rule) return false;
      const now = c.currentTime;
      if (now - (st.last[id] == null ? -9 : st.last[id]) < rule.gap) return false;
      clean(now);
      const same = st.voices.filter(function (v) { return v.id === id; });
      if (same.length >= rule.voices) stopVoice(same[0]);
      if (st.voices.length >= MAX_VOICES) {
        let low = null;
        st.voices.forEach(function (v) { if (v.prio < rule.prio && (!low || v.prio < low.prio)) low = v; });
        if (!low) return false;
        stopVoice(low);
      }
      let v = o.variant;
      if (v == null) v = RANDOM[id] ? Math.floor(Math.random() * bufs.length) : 0;
      const buf = bufs[Math.max(0, Math.min(bufs.length - 1, v))];
      if (!buf) return false;
      const src = c.createBufferSource();
      src.buffer = buf;
      const rate = (o.rate || 1) * (rule.jitter ? 1 + (Math.random() * 2 - 1) * rule.jitter : 1);
      src.playbackRate.value = rate;
      const g = c.createGain();
      g.gain.value = dbToGain(o.db || 0);
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan || 0));
      src.connect(g); g.connect(p);
      p.connect(LIST[id].music ? st.bus.music : rule.prio <= 2 ? st.bus.small : st.bus.main);
      src.start(now);
      const voice = { id: id, prio: rule.prio, src: src, g: g, end: now + buf.duration / rate };
      src.onended = function () { p.disconnect(); };
      st.voices.push(voice);
      st.last[id] = now;
      if (rule.duck) duck(rule.duck);
      return true;
    }

    /** Count a frequent moment; frame() turns the counts into at most one sound each. */
    function event(type, n) {
      if (type in st.pending) st.pending[type] += n || 1;
    }

    function frame() {
      const c = st.ctx, p = st.pending;
      if (!c || c.state !== 'running' || !st.ready) { Object.keys(p).forEach(function (k) { p[k] = 0; }); return; }
      const now = c.currentTime, L = st.ladder, top = LADDER.length - 1;
      if (p.gem > 0) {
        if (now - L.at > LADDER_RESET) { L.step = 0; L.top = 0; }
        // at the top of the ladder, keep shimmering over the last three steps
        const s = L.step < top ? L.step : top - (L.top++ % 3);
        if (play('pickup', { rate: LADDER_BASE * Math.pow(2, LADDER[s] / 12) })) { L.step = Math.min(top, L.step + 1); L.at = now; p.gem = 0; }
      }
      // many in one frame: one sound, a little louder (at most +4 dB)
      Object.keys(MERGED).forEach(function (k) {
        if (k === 'gem' || p[k] <= 0) return;
        if (play(MERGED[k], { db: Math.min(4, 2.5 * Math.log2(p[k])), pan: (Math.random() - 0.5) * 0.3 })) p[k] = 0;
        p[k] = Math.min(p[k], 200);
      });
      p.gem = Math.min(p.gem, 50);
      // probe for the self-test: the loudest sample out of the limiter since the last reset
      if (st.probeOn) {
        const a = new Float32Array(st.bus.probe.fftSize);
        st.bus.probe.getFloatTimeDomainData(a);
        for (let i = 0; i < a.length; i++) { const x = Math.abs(a[i]); if (x > st.probeMax) st.probeMax = x; }
      }
    }

    if (root.document) {
      root.document.addEventListener('visibilitychange', function () { apply(0); });
    }

    return {
      RULES: RULES,
      MAX_VOICES: MAX_VOICES,
      unlock: unlock,
      play: function (id, o) { ensure(); return play(id, o); },
      event: event,
      frame: frame,
      stopAll: function () { if (st.ctx) st.voices.slice().forEach(stopVoice); Object.keys(st.pending).forEach(function (k) { st.pending[k] = 0; }); },
      settings: function () { return Object.assign({}, st.settings); },
      set: function (patch) {
        Object.keys(patch || {}).forEach(function (k) { if (k in DEFAULTS) st.settings[k] = patch[k]; });
        saveSettings(key, st.settings);
        apply(0.06);
      },
      ready: function (cb) { if (st.ready) cb(); else st.readyCbs.push(cb); },
      state: function () {
        return { ctx: st.ctx ? st.ctx.state : 'none', ready: st.ready, loadMs: st.loadMs, failed: st.failed.slice(), voices: st.voices.length, sampleRate: st.ctx ? st.ctx.sampleRate : 0 };
      },
      memory: function () {
        let bytes = 0;
        Object.keys(st.buffers).forEach(function (id) { st.buffers[id].forEach(function (b) { if (b) bytes += b.length * b.numberOfChannels * 4; }); });
        return bytes;
      },
      probe: function (on) { st.probeOn = on !== false; const m = st.probeMax; st.probeMax = 0; return m; },
    };
  }

  root.GameSound = { create: create, RULES: RULES, MERGED: MERGED, DEFAULTS: DEFAULTS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
