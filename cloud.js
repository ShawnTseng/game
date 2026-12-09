/*
 * cloud.js: the cloud save, the page's side (the server is server/worker.js). Signing in once makes
 * the computer and the phone one save; clearing this browser's data loses nothing kept there.
 *
 * Signing in: a passkey (the phone's or computer's own face or fingerprint check), made by 建立帳號
 * and used by 登入; or, from a device already signed in, a link in a QR code or its short code,
 * used once within 10 minutes. The token the server gives is kept in this browser
 * (midnight.cloud.v1, with the version and the hash of the save last agreed) and sent only in the
 * Authorization header. Without signing in nothing changes: the save stays in this browser only.
 *
 * Keeping in step (engine): the save goes up after every change (a run ended, a character made,
 * learned or deleted, a save file loaded), a moment after it; and the cloud's copy is read when
 * the page opens and when it comes back into view or online. Which way it goes:
 *   neither side moved since the last agreement      nothing
 *   only this browser's save moved                   it goes up (built on the version agreed)
 *   only the cloud's moved, or this one is empty     the cloud's comes down
 *     or broken (never sent up)
 *   both moved                                       the player picks one: each side's characters,
 *                                                    levels and runs side by side; the other is kept
 *                                                    in this browser (midnight.save.v1.prev), as 讀檔 does
 * A version the server did not expect comes back as 409 with the cloud's copy, and the same rules
 * run again. Offline, the game goes on and the save goes up when the server answers again (tries
 * after 5 s, 15 s, 1 and 2 minutes, then every 2 minutes, and whenever the page comes back online
 * or into view). The cloud's copy never replaces this one during a run: it waits for the town.
 * Before the cloud's copy replaces a save made here (not one the cloud gave), that one is put aside
 * first (midnight.save.v1.before-cloud), so a save is never lost to someone else's account. When
 * this browser will not keep the cloud's copy (its storage is full: the site's space is shared with
 * other pages), nothing counts as agreed: △, and it tries again on the next look.
 *
 * SERVER below is the only place the server's address is written. Empty: no cloud at all (⚙️ 存檔
 * shows only the file buttons). On a page served from this Mac (localhost), ?cloud=<address> points
 * it at a local server for tests; nowhere else does any address but SERVER count.
 *
 * Browser: plain <script> after fair.js and before game.js; sets globalThis.Cloud.
 * Node: import it (test-cloud.mjs drives engine with a fake server, storage and clock).
 */
(function (root, factory) {
  'use strict';
  const node = typeof module === 'object' && module && module.exports;
  const api = factory();
  if (node) module.exports = api;
  if (root) root.Cloud = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SERVER = '';

  const STATE_KEY = 'midnight.cloud.v1';
  const SETTLE_MS = 1500;                        // a change goes up this long after it (several become one)
  const RETRY_MS = [5000, 15000, 60000, 120000]; // offline: the tries after, then the last one again and again
  const LOOK_MS = 10000;                         // coming back into view reads the cloud at most this often
  const TIMEOUT_MS = 15000;
  const LINK_MS = 10 * 60 * 1000;                // a link and its short code work this long (the server's LIMITS.linkMs)

  /** The server for this page: SERVER, or on a page served from this Mac, ?cloud=<address>. '' means no cloud. */
  function serverFor(loc) {
    try {
      if (loc && /^(localhost|127\.0\.0\.1)$/.test(loc.hostname)) {
        const p = new URLSearchParams(loc.search).get('cloud');
        if (p && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(p)) return p;
      }
    } catch (e) { /* no address bar here */ }
    return SERVER;
  }

  // ---------------------------------------------------------------- base64url

  function b64u(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(s) {
    const bin = atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // ---------------------------------------------------------------- short codes and links

  /** A short code as typed: Crockford's base 32 (no I, L, O, U; O read as 0, I and L as 1), shown XXXX-XXXX; null when it cannot be one. */
  function code(s) {
    const c = String(s == null ? '' : s).toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    return /^[0-9A-HJKMNP-TV-Z]{8}$/.test(c) ? c.slice(0, 4) + '-' + c.slice(4) : null;
  }

  /** The link in an address's #link=… (the QR code's), or null. */
  function linkIn(hash) {
    const m = /^#link=([A-Za-z0-9_-]{43})$/.exec(String(hash || ''));
    return m ? m[1] : null;
  }

  /** The page's address with a link after #, for the QR code: no query (?lang= stays this device's), the link never in what reaches a server. */
  function linkURL(loc, link) {
    return loc.origin + loc.pathname + '#link=' + link;
  }

  /**
   * The cloud's copy written into this browser's storage ({ get(k), set(k, v) }, as the game's own
   * calls, which never throw), read back to see it was kept: the text now there, or null when it was
   * not (the storage is full or blocked). then() runs only when it was kept (the game reloads its
   * save and redraws; that may write the save again, tidied, so what is there after it is returned).
   */
  function writeLocal(storage, key, text, then) {
    storage.set(key, text);
    if (storage.get(key) !== text) return null;
    if (then) then();
    const now = storage.get(key);
    return typeof now === 'string' ? now : null;
  }

  // ---------------------------------------------------------------- passkeys in the browser

  function credJSON(c) {
    const r = c.response, out = { id: b64u(new Uint8Array(c.rawId)), rawId: b64u(new Uint8Array(c.rawId)), type: c.type, response: { clientDataJSON: b64u(new Uint8Array(r.clientDataJSON)) } };
    if (r.attestationObject) out.response.attestationObject = b64u(new Uint8Array(r.attestationObject));
    if (r.authenticatorData) {
      out.response.authenticatorData = b64u(new Uint8Array(r.authenticatorData));
      out.response.signature = b64u(new Uint8Array(r.signature));
      out.response.userHandle = r.userHandle && r.userHandle.byteLength ? b64u(new Uint8Array(r.userHandle)) : null;
    }
    return out;
  }

  /**
   * The browser's passkeys (navigator.credentials), as engine wants them. names(): { site, user },
   * what the phone's or computer's list of passkeys shows (the game's name, and that with the day it
   * was made, so two accounts can be told apart); neither reaches the server.
   */
  function browserKeys(names) {
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    return {
      supported: () => !!(typeof PublicKeyCredential !== 'undefined' && nav && nav.credentials && nav.credentials.create),
      create: async (s) => credJSON(await nav.credentials.create({ publicKey: {
        rp: { id: s.rp, name: names().site },
        user: { id: unb64u(s.user), name: names().user, displayName: names().user },
        challenge: unb64u(s.challenge),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
        attestation: 'none',
        timeout: 120000,
      } })),
      get: async (s) => credJSON(await nav.credentials.get({ publicKey: { challenge: unb64u(s.challenge), rpId: s.rp, userVerification: 'preferred', timeout: 120000 } })),
      // A passkey whose account is gone: ask the phone or computer to drop it (browsers that can).
      forget: (rp, id) => {
        try {
          if (typeof PublicKeyCredential !== 'undefined' && PublicKeyCredential.signalUnknownCredential) {
            PublicKeyCredential.signalUnknownCredential({ rpId: rp, credentialId: id }).catch(() => {});
          }
        } catch (e) { /* not there */ }
      },
    };
  }

  // ---------------------------------------------------------------- the engine

  /**
   * o: {
   *   server: the address ('' never starts one),
   *   fetch, timers: { set(fn, ms), clear(id) } (the browser's by default), now(): ms,
   *   storage: { get(k), set(k, v), del(k) },
   *   save: { read(): this browser's save text, write(text): store the cloud's (returns the text as
   *           stored, or null when this browser would not keep it: writeLocal), keep(text): put a
   *           replaced save aside (.prev, when the player picked), aside(text): put a save made here
   *           aside before the cloud's copy replaces it (.before-cloud), empty(text), newer(text) (a
   *           later version's: never taken over), broken(text) (not a save: never sent up) },
   *   hash(text): its hex hash, canTake(): false during a run,
   *   ask(local, remote, when): a Promise of 'here' or 'cloud' (the player picks); when: { here,
   *     there }, ms: this browser's last change (null when it came before signing in) and the
   *     cloud's last write (the server's clock), so two saves that look alike can be told apart,
   *   status(s): 'off' | 'ok' | 'busy' | 'offline' | 'newer' | 'ask' | 'big' | 'full' (this
   *     browser would not keep the cloud's copy),
   *   keys: browserKeys(...) or a test's,
   *   rp: the passkeys' site (the page's host name; the server is set to the same),
   * }
   * Each action resolves { ok: true } or { ok: false, why: cancel | offline | busy | code | unknown |
   * failed | nokey | signedIn (a link or code while signed in: never another account) | again (the
   * sign-in here stopped working: sign in again, then delete) }.
   */
  function engine(o) {
    const timers = o.timers || { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };
    const now = o.now || (() => Date.now());
    const doFetch = o.fetch || ((url, init) => fetch(url, init));
    let st = load();
    let busy = false, again = false, timer = null, tries = 0, waiting = false, lastLook = 0, shown = null;

    function load() {
      let s = null;
      try { s = JSON.parse(o.storage.get(STATE_KEY) || 'null'); } catch (e) { s = null; }
      if (!s || typeof s.t !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(s.t)) return { t: null, base: 0, hash: null };
      const out = { t: s.t, base: Number.isSafeInteger(s.base) && s.base >= 0 ? s.base : 0, hash: typeof s.hash === 'string' ? s.hash : null };
      if (Number.isSafeInteger(s.at) && s.at > 0) out.at = s.at;
      if (typeof s.got === 'string') out.got = s.got; // the hash of the cloud's copy last taken: replacing it puts nothing aside
      return out;
    }
    function store() {
      if (st.t) o.storage.set(STATE_KEY, JSON.stringify(st));
      else o.storage.del(STATE_KEY);
    }
    function status(s) {
      if (s === shown) return;
      shown = s;
      o.status(s);
    }

    async function call(method, path, opt) {
      opt = opt || {};
      const headers = {};
      let body;
      if (opt.token) headers.Authorization = 'Bearer ' + opt.token;
      if (opt.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opt.json); }
      if (opt.text !== undefined) { headers['Content-Type'] = 'text/plain;charset=UTF-8'; body = opt.text; }
      if (opt.ifMatch != null) headers['If-Match'] = '"' + opt.ifMatch + '"';
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const stop = ctl ? timers.set(() => ctl.abort(), TIMEOUT_MS) : null;
      let res;
      try {
        res = await doFetch(o.server + path, { method: method, headers: headers, body: body, signal: ctl ? ctl.signal : undefined,
          cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      } catch (e) {
        return { status: 0, body: {} };
      } finally {
        if (ctl) timers.clear(stop);
      }
      let j = null;
      try { j = await res.json(); } catch (e) { j = null; }
      return { status: res.status, body: j && typeof j === 'object' ? j : {} };
    }
    function why(r) {
      return r.status === 0 ? 'offline' : r.status === 429 || r.status === 503 ? 'busy' : 'failed';
    }

    function later(ms) {
      if (timer != null) timers.clear(timer);
      timer = timers.set(() => { timer = null; sync(); }, ms);
    }

    function signedIn(token) {
      st = { t: token, base: 0, hash: null };
      store();
      tries = 0;
      return sync().then(() => ({ ok: true }));
    }
    function lost() {
      st = { t: null, base: 0, hash: null };
      store();
      if (timer != null) { timers.clear(timer); timer = null; }
      status('off');
    }

    /** Read the cloud's copy and settle the two. */
    async function sync() {
      if (!st.t) { status('off'); return; }
      if (busy) { again = true; return; }
      busy = true;
      if (timer != null) { timers.clear(timer); timer = null; }
      status('busy');
      lastLook = now();
      try {
        const r = await call('GET', '/v1/save', { token: st.t });
        if (r.status === 401) return lost();
        if (r.status !== 200) return offline();
        await settle(r.body, 0);
      } finally {
        busy = false;
        if (again) { again = false; later(0); }
      }
    }
    function offline() {
      status('offline');
      later(RETRY_MS[Math.min(tries, RETRY_MS.length - 1)]);
      tries++;
    }

    async function settle(remote, depth) {
      const kept = load(); // another tab may have moved it
      if (kept.t === st.t) st = kept;
      const local = o.save.read();
      if (o.save.newer(local)) return status('newer'); // a later version's save in this browser: this page writes nothing
      const data = typeof remote.data === 'string' ? remote.data : null;
      const version = Number.isSafeInteger(remote.version) ? remote.version : 0;
      if (data != null && o.save.newer(data)) return status('newer'); // the cloud's is a later version's: reload the page
      const h = o.hash(local);
      const localMoved = st.hash == null || h !== st.hash;
      const remoteMoved = version !== st.base;
      if (!localMoved && !remoteMoved) { tries = 0; return status('ok'); }
      const cloudEmpty = data == null || o.save.broken(data) || o.save.empty(data);
      // A save here that is not a save (spoiled by hand or by the disk; the game kept it aside as
      // .broken when it opened) is never sent up: it would replace the cloud's good one.
      const localBroken = o.save.broken(local);
      if (cloudEmpty && (localBroken || o.save.empty(local))) { st.base = version; st.hash = h; store(); tries = 0; return status('ok'); } // nothing to keep on either side yet
      if ((!remoteMoved || cloudEmpty) && !localBroken) return push(local, version, depth);
      if (!o.canTake()) { waiting = true; return status('busy'); } // in a run: the town settles it
      waiting = false;
      if (!localMoved || localBroken || o.save.empty(local) || local === data) return take(version, data);
      status('ask');
      const pick = await o.ask(local, data, { here: st.at || null, there: Number.isSafeInteger(remote.updated) && remote.updated > 0 ? remote.updated : null });
      const now2 = o.save.read();
      if (pick === 'cloud') {
        o.save.keep(now2);
        return take(version, data);
      }
      o.save.keep(data);
      return push(now2, version, depth);
    }

    function take(version, data) {
      const local = o.save.read();
      // A save made here (not just the cloud's copy last taken) goes aside before it is replaced:
      // after a link from someone else's account, the player's own save is still in this browser.
      // (One that is not a save is already kept by the game, as .broken.)
      if (local && local !== data && !o.save.empty(local) && !o.save.broken(local) && o.hash(local) !== st.got) o.save.aside(local);
      const stored = o.save.write(data);
      if (typeof stored !== 'string') { // not kept here: nothing agreed, so the next look tries again (and never sends the old one up as new)
        waiting = true;
        return status('full');
      }
      st.base = version;
      st.hash = o.hash(stored);
      st.got = st.hash;
      store();
      tries = 0;
      status('ok');
    }

    async function push(text, base, depth) {
      const r = await call('PUT', '/v1/save', { token: st.t, text: text, ifMatch: base });
      if (r.status === 401) return lost();
      if (r.status === 409 && depth < 3) return settle(r.body, depth + 1);
      if (r.status === 413) return status('big');
      if (r.status !== 200) return offline();
      st.base = r.body.version;
      st.hash = o.hash(text);
      store();
      tries = 0;
      if (o.hash(o.save.read()) !== st.hash) { status('busy'); later(SETTLE_MS); } // it changed while going up: again
      else status('ok');
    }

    return {
      signedIn: () => !!st.t,
      status: () => shown,
      /** Start: read the cloud's copy (the page just opened). */
      start: () => { if (st.t) return sync(); status('off'); return Promise.resolve(); },
      /** This browser's save was just written: up a moment later. */
      changed: () => {
        if (!st.t) return;
        const kept = load(); // another tab of this browser may have moved the agreement on: never write an older one back
        if (kept.t === st.t) st = kept;
        st.at = now(); // when this browser's save last changed, for the question when both moved
        store();
        status('busy');
        later(SETTLE_MS);
      },
      /** The page came back into view, online, or to the town after a run: read the cloud's copy when it is time. */
      poke: () => {
        if (!st.t || busy) return;
        if (waiting || now() - lastLook > LOOK_MS) sync();
      },
      sync: sync,
      /** Another tab signed in or out: this one follows. */
      reload: () => {
        const s2 = load();
        if (s2.t === st.t) return;
        if (!s2.t) return lost();
        st = s2;
        tries = 0;
        sync();
      },
      register: async () => {
        if (!o.keys.supported()) return { ok: false, why: 'nokey' };
        const s = await call('POST', '/v1/reg/start');
        if (s.status !== 200) return { ok: false, why: why(s) };
        let cred;
        try { cred = await o.keys.create(s.body); } catch (e) { return { ok: false, why: 'cancel' }; }
        const f = await call('POST', '/v1/reg/finish', { json: cred });
        if (f.status !== 200) return { ok: false, why: why(f) };
        return signedIn(f.body.token);
      },
      login: async () => {
        if (!o.keys.supported()) return { ok: false, why: 'nokey' };
        const s = await call('POST', '/v1/auth/start');
        if (s.status !== 200) return { ok: false, why: why(s) };
        let cred;
        try { cred = await o.keys.get(s.body); } catch (e) { return { ok: false, why: 'cancel' }; }
        const f = await call('POST', '/v1/auth/finish', { json: cred });
        if (f.status === 404 && f.body.why === 'unknown') {
          o.keys.forget(s.body.rp, f.body.id);
          return { ok: false, why: 'unknown' };
        }
        if (f.status !== 200) return { ok: false, why: why(f) };
        return signedIn(f.body.token);
      },
      /** A short code typed, or a link from #link=; never while signed in (a link anyone could send must not move this browser to another account). */
      use: async (what) => {
        if (st.t) return { ok: false, why: 'signedIn' };
        const body = what && what.link ? { link: what.link } : { code: code(what && what.code) };
        if (!body.link && !body.code) return { ok: false, why: 'code' };
        const r = await call('POST', '/v1/link/use', { json: body });
        if (r.status === 404) return { ok: false, why: 'code' };
        if (r.status !== 200) return { ok: false, why: why(r) };
        return signedIn(r.body.token);
      },
      /** A link and a short code for another device: { ok, link, code, expires }. */
      newLink: async () => {
        if (!st.t) return { ok: false, why: 'failed' };
        const r = await call('POST', '/v1/link/new', { token: st.t });
        if (r.status === 401) { lost(); return { ok: false, why: 'failed' }; }
        if (r.status !== 200) return { ok: false, why: why(r) };
        return { ok: true, link: r.body.link, code: r.body.code, expires: r.body.expires };
      },
      logout: async () => {
        const t = st.t;
        lost();
        if (t) await call('POST', '/v1/logout', { token: t }); // this browser forgets it either way
        return { ok: true };
      },
      /** Delete the account and everything the server kept; this browser's save stays. */
      deleteAll: async () => {
        if (!st.t) return { ok: false, why: 'failed' };
        const r = await call('DELETE', '/v1/account', { token: st.t });
        if (r.status === 401) { // this browser's sign-in stopped working (signed out elsewhere, or too old): nothing was deleted
          lost();
          return { ok: false, why: 'again' };
        }
        if (r.status !== 200) return { ok: false, why: why(r) };
        if (Array.isArray(r.body.passkeys)) for (const id of r.body.passkeys) o.keys.forget(o.rp, id); // the phone or computer may drop them
        lost();
        return { ok: true };
      },
    };
  }

  return {
    SERVER: SERVER,
    STATE_KEY: STATE_KEY,
    SETTLE_MS: SETTLE_MS,
    RETRY_MS: RETRY_MS,
    LINK_MS: LINK_MS,
    serverFor: serverFor,
    code: code,
    linkIn: linkIn,
    linkURL: linkURL,
    writeLocal: writeLocal,
    b64u: b64u,
    unb64u: unb64u,
    browserKeys: browserKeys,
    engine: engine,
  };
});
