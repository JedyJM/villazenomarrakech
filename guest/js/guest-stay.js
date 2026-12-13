/* Guest portal: the ONE stay context, shared by every guest page.
   Needs js/vz-api.js and js/vz-fields.js first.

   - The link ?stay=<id>&k=<key> is resolved once per page. The URL wins
     and is stored together with its key; without a URL, the stored pair
     is used (internal links carry neither).
   - One in-flight action=list per page (home welcome, gate, Mes demandes,
     récap and the WhatsApp texts all read the same answer).
   - Stale-while-revalidate: the last good answer for the same id AND key
     paints at once (marked stale), the server answer replaces it. The
     cache is dropped on invalid_link / expired, never on a network error.
   - snapshot(): { id, k, state, stay, items, error, stale }
     state: none | loading | ok | invalid | expired | error
   - Short link /g/<code> (404.html or g/index.html → /guest/#g=<code>):
     the code is read from the fragment, resolved once (action=resolve →
     id + k, then stored like a ?stay=&k= link). Until then id() is ""
     and pending() is true. A refused code is a refused link (state
     invalid, same screen) and leaves the address.
   - The accepted code is kept on the device (villazeno.stayCode, with
     its stay) so that the home page can put #g=<code> back in its
     address (home-screen icon, 09/12). The same code again: no resolve,
     the kept stay is used. A new code or a long link replaces it; a
     refused link forgets it. The code is never logged, nor sent anywhere
     but in the # fragment. */
(function () {
  "use strict";

  var STAY_STORE = "villazeno.stay";
  var KEY_STORE = "villazeno.stayKey";
  var PACK_STORE = "villazeno.stayPack";
  var OLD_CARD = "villazeno.stayCard";
  var CODE_STORE = "villazeno.stayCode";
  var fields = window.VZFields;
  var api = window.VZApi;

  function store(name, value) {
    try {
      if (value) localStorage.setItem(name, value);
      else localStorage.removeItem(name);
    } catch (e) {}
  }
  function read(name) {
    try { return localStorage.getItem(name) || ""; } catch (e) { return ""; }
  }
  function queryParam(name) {
    try { return new URLSearchParams(window.location.search).get(name) || ""; } catch (e) { return ""; }
  }

  // Short link code from the fragment (#g=<code>), see above.
  var CODE_RE = /^[0-9abcdefghjkmnpqrstvwxyz]{12}$/;
  var code = null;
  try {
    var hashMatch = String(window.location.hash || "").match(/^#g=([^&]*)$/);
    if (hashMatch) code = decodeURIComponent(hashMatch[1]).replace(/^\s+|\s+$/g, "").toLowerCase();
  } catch (e) { code = ""; }
  function cleanUrl() {
    try { window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search); } catch (e) {}
  }

  // Démo (guest-shell.js, VZDemo) : aucun séjour, aucun appel au serveur, le
  // séjour gardé sur le téléphone n'est ni lu ni effacé (13/12, R3).
  var demo = !!(window.VZDemo && window.VZDemo.on());
  if (demo) code = null;

  // Resolve once: URL first (stored with its key), else storage.
  var id = code === null && !demo ? queryParam("stay") : "";
  var k = "";
  if (demo) {
    id = "";
  } else if (code !== null) {
    // The short link wins over any stored stay (resolved below), unless
    // it is the kept code with its stay: no second resolve.
    if (code && code === read(CODE_STORE) && read(STAY_STORE) && read(KEY_STORE)) {
      id = read(STAY_STORE);
      k = read(KEY_STORE);
      code = null;
    }
  } else if (id) {
    k = queryParam("k");
    store(STAY_STORE, id);
    store(KEY_STORE, k);
    store(CODE_STORE, "");
  } else {
    id = read(STAY_STORE);
    k = id ? read(KEY_STORE) : "";
  }
  if (!demo) store(OLD_CARD, "");

  function readPack(pid, pk) {
    try {
      var pack = JSON.parse(read(PACK_STORE) || "null");
      return pack && pack.id === pid && String(pack.k || "") === pk ? pack : null;
    } catch (e) { return null; }
  }
  var cached = id ? readPack(id, k) : null;
  var snap = {
    id: id,
    k: k,
    state: id || code !== null ? "loading" : "none",
    stay: cached ? cached.stay : null,
    items: cached ? cached.items || [] : null,
    error: null,
    stale: !!cached
  };
  var listeners = [];
  var inflight = null;

  function emit() {
    listeners.slice().forEach(function (fn) {
      try { fn(snapshot()); } catch (e) {}
    });
  }
  function snapshot() {
    return {
      id: snap.id, k: snap.k, state: snap.state, stay: snap.stay,
      items: snap.items, error: snap.error, stale: snap.stale
    };
  }
  function forget() {
    if (demo) return;
    store(STAY_STORE, "");
    store(KEY_STORE, "");
    store(PACK_STORE, "");
    store(CODE_STORE, "");
  }

  // Short link: action=resolve once. A refused code (or one with a bad
  // format, never sent) ends like a refused link; a network error keeps
  // the code for load({ force: true }).
  var resolving = null;
  function refuse() {
    forget();
    cleanUrl();
    code = null;
    snap.stay = null;
    snap.items = null;
    snap.state = "invalid";
    snap.error = { ok: false, kind: "invalid_link", error: "invalid_link" };
    snap.stale = false;
  }
  function resolveCode(opts) {
    if (resolving) return resolving;
    if (!CODE_RE.test(code)) {
      refuse();
      emit();
      return Promise.resolve(false);
    }
    if (snap.state !== "loading") {
      snap.state = "loading";
      snap.error = null;
      emit();
    }
    resolving = api.get({ action: "resolve", code: code }, { timeout: opts.timeout || 20000, retries: opts.retries == null ? 2 : opts.retries }).then(function (result) {
      resolving = null;
      var data = result.ok ? result.data || {} : null;
      if (data && data.ok && data.stay && data.k) {
        // Kept with its stay; it stays in the address (#g=) for the icon.
        store(CODE_STORE, code);
        code = null;
        snap.id = String(data.stay);
        snap.k = String(data.k);
        store(STAY_STORE, snap.id);
        store(KEY_STORE, snap.k);
        var pack = readPack(snap.id, snap.k);
        if (pack) { snap.stay = pack.stay; snap.items = pack.items || []; snap.stale = true; }
        else store(PACK_STORE, "");
        return true;
      }
      if (result.ok || result.kind === "invalid_link" || result.kind === "expired") refuse();
      else {
        snap.state = "error";
        snap.error = result;
      }
      emit();
      return false;
    });
    return resolving;
  }

  // Loads the stay and its demandes (action=list). Resolves the snapshot.
  function load(opts) {
    opts = opts || {};
    if (demo) return Promise.resolve(snapshot());
    if (code !== null && !snap.id) {
      return resolveCode(opts).then(function (ok) { return ok ? load(opts) : snapshot(); });
    }
    if (!snap.id) return Promise.resolve(snapshot());
    if (inflight && !opts.force) return inflight;
    if (snap.state !== "ok" || opts.force) {
      snap.state = "loading";
      snap.error = null;
      emit();
    }
    // Lot du 01/12 (pièce 3) : erreur en ~14 s au lieu de ~65 s (3 × 20 s).
    // Un délai dépassé n'est pas redemandé (le script la traite encore) ;
    // une coupure réseau ou « occupé » l'est, vite (0,8 s puis 1,6 s).
    inflight = api.get({ action: "list", stay: snap.id, k: snap.k }, { timeout: opts.timeout || 14000, retries: opts.retries == null ? 2 : opts.retries, retryTimeout: false }).then(function (result) {
      inflight = null;
      if (result.ok) {
        var data = result.data || {};
        snap.stay = data.stay || null;
        snap.items = Array.isArray(data.items) ? data.items : [];
        snap.state = "ok";
        snap.stale = false;
        snap.error = null;
        try { localStorage.setItem(PACK_STORE, JSON.stringify({ id: snap.id, k: snap.k, at: Date.now(), stay: snap.stay, items: snap.items })); } catch (e) {}
      } else if (result.kind === "invalid_link" || result.kind === "expired") {
        // Refused link: no data at all; the stored copy goes too.
        if (result.kind === "invalid_link") forget();
        else { store(PACK_STORE, ""); store(CODE_STORE, ""); }
        snap.stay = null;
        snap.items = null;
        snap.state = result.kind === "invalid_link" ? "invalid" : "expired";
        snap.error = result;
        snap.stale = false;
      } else {
        // Network / timeout / server: keep the last good copy (stale), show the error.
        snap.state = "error";
        snap.error = result;
        snap.stale = !!snap.stay;
      }
      emit();
      return snapshot();
    });
    return inflight;
  }

  // Name of the stay guest ("" when not known yet).
  function name() { return fields.guestName(snap.stay); }
  function firstName() { return fields.firstName(snap.stay); }

  window.GuestStay = {
    id: function () { return snap.id; },
    k: function () { return snap.k; },
    pending: function () { return code !== null && !snap.id; },
    snapshot: snapshot,
    load: load,
    forget: forget,
    demo: function () { return demo; },
    name: name,
    firstName: firstName,
    onChange: function (fn) { listeners.push(fn); }
  };
})();
