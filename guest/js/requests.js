/* Guest requests. Nothing is sent to the villa or to WhatsApp by this file.
   WhatsApp links are opened only when the guest taps them.
   The endpoint below is a placeholder and stays disabled. */
(function () {
  "use strict";

  var config = {
    endpoint: "",
    enabled: false,
    storageKey: "villazeno.demandes"
  };

  /* Google Apps Script web app for the sheet “Villa Zen’O – Bookings”.
     An empty value skips the sheet and keeps the request in localStorage only. */
  // One URL for the whole site: js/vz-api.js (VZApi, which picks the
  // /exec per environment). Only a "client present" flag here.
  var APPS_SCRIPT_URL = window.VZApi ? "VZApi" : "";

  /* While TEST_MODE is true, every staff WhatsApp opens the villa test number.
     Flip TEST_MODE to false to open the real recipients. Nothing is sent from this file. */
  var TEST_MODE = false;
  var TEST_WHATSAPP = "212661147610";
  var RECIPIENTS = {
    hicham: "212661775422",
    massillya: "212616172974",
    massages: "212661614469"
  };

  function requestWhatsApp(realNumber, message) {
    var number = TEST_MODE ? TEST_WHATSAPP : realNumber;
    return "https://wa.me/" + number + "?text=" + encodeURIComponent(message);
  }

  function villaWhatsApp(message) {
    var number = TEST_MODE ? TEST_WHATSAPP : String(MEHDI_WHATSAPP).replace(/\D/g, "");
    return "https://wa.me/" + number + "?text=" + encodeURIComponent(message);
  }

  function randomBase36(length) {
    var alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
    var bytes = new Uint8Array(length);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
    else {
      for (var i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    var out = "";
    for (var j = 0; j < length; j++) out += alphabet[bytes[j] % 36];
    return out;
  }

  function newToken() {
    return randomBase36(10);
  }

  function confirmLink(id, token) {
    // Compact path /c/<id>-<token>. Id and token are base36 (no hyphen).
    // The legacy query /c?r=&k= still works (c/index.html).
    if (!id || !token) return "";
    return window.location.origin + "/c/" + encodeURIComponent(id) + "-" + encodeURIComponent(token);
  }

  function withStaffConfirm(message, id, token) {
    if (!APPS_SCRIPT_URL || !token) return message;
    // Phrase validée par Jedy (28/11 16:03) pour les prestataires externes.
    return message + "\n\nMerci de confirmer en cliquant sur le lien :\n" + confirmLink(id, token);
  }

  function sheetPayload(record, token, sousType, destinataire, rows) {
    var fields = record.fields || {};
    var details = { token: token };
    Object.keys(fields).forEach(function (key) {
      if (key !== "message") details[key] = fields[key];
    });
    if (rows && rows.length) {
      details.resume = rows.map(function (row) { return row[0] + " : " + row[1]; }).join("\n");
    }
    if (record.guest && record.guest.bookingId) details.booking_id = record.guest.bookingId;
    return {
      // Guest link (stay + key): the script refuses a request without them.
      stay: (record.guest && record.guest.bookingId) || "",
      k: stayKey(),
      id: record.id,
      token: token,
      date_creation: record.created_at,
      service: record.service,
      sous_type: sousType || "",
      nom_client: staffName(record.guest),
      details: details,
      total_dh: record.total == null ? "" : record.total,
      destinataire: destinataire
    };
  }

  /* File d'envoi locale (lot du 01/12, pièce 3). Une demande est mise dans
     localStorage (OUTBOX_KEY) AVANT son premier envoi et n'en sort que sur
     une réponse ok du script (ou quand la liste du séjour la contient déjà).
     Délai d'un essai : SEND_TIMEOUT (erreur affichée en moins de 15 s au
     lieu de 25 s). Échec réseau / délai / 5xx / occupé : la demande reste,
     renvoyée seule (backoff RETRY_DELAYS tant que la page est ouverte, au
     retour du réseau, au chargement d'une page du portail, au plus une fois
     toutes les MIN_GAP), et « Renvoyer » est proposé. Un refus certain
     (lien invalide, expiré, refus du script) n'est plus renvoyé seul.
     Même id à chaque essai : le script (v24, doPost) cherche l'id dans
     Demandes avant d'écrire et répond { ok, duplicate } sans 2e ligne ni
     2e WhatsApp. */
  var OUTBOX_KEY = "vz-outbox";
  var SEND_TIMEOUT = 14000;
  var RETRY_DELAYS = [20000, 60000, 120000, 300000, 600000];
  var MIN_GAP = 10000;
  var outboxGen = {};
  var outboxBusy = {};
  var outboxListeners = [];
  var outboxTimer = 0;
  function outboxRead() {
    try {
      var list = JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]");
      return Array.isArray(list) ? list.filter(function (e) { return e && e.payload && e.payload.id; }) : [];
    } catch (e) { return []; }
  }
  function outboxWrite(list) {
    try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(list)); } catch (e) { /* stockage plein ou privé : envoi direct seulement */ }
  }
  function outboxGet(id) {
    return outboxRead().filter(function (e) { return e.payload.id === id; })[0] || null;
  }
  function outboxPut(entry) {
    var list = outboxRead().filter(function (e) { return e.payload.id !== entry.payload.id; });
    list.push(entry);
    outboxWrite(list);
  }
  function outboxRemove(id) {
    var list = outboxRead();
    var kept = list.filter(function (e) { return e.payload.id !== id; });
    if (kept.length !== list.length) outboxWrite(kept);
  }
  function outboxAdd(payload) {
    if (!payload || !payload.id || outboxGet(payload.id)) return;
    outboxPut({ payload: payload, created: Date.now(), tries: 0, last: 0, next: 0, hold: false, error: "" });
  }
  // Échec qui peut passer au prochain essai (réseau, délai, 5xx, page
  // d'erreur Google, occupé / limite, pas d'URL /exec) ; le reste est un refus.
  function retryable(result) {
    var kind = result && result.kind;
    if (kind === "network" || kind === "timeout" || kind === "busy" || kind === "unavailable") return true;
    return kind === "server" && result.error === "not_json";
  }
  function outboxEmit(event) {
    outboxListeners.slice().forEach(function (fn) {
      try { fn(event); } catch (e) { /* un écran ne bloque pas la file */ }
    });
  }
  /* Un essai pour la demande id. force : nouvel essai même si un autre est
     en cours (retour de WhatsApp : WebKit a pu couper le premier). Seul le
     dernier essai décide d'un échec ; un ok, d'où qu'il vienne, la sort. */
  function outboxSend(id, force) {
    if (outboxBusy[id] && !force) return outboxBusy[id];
    var entry = outboxGet(id);
    if (!entry) return Promise.resolve({ ok: true, data: { ok: true, duplicate: true } });
    var gen = (outboxGen[id] || 0) + 1;
    outboxGen[id] = gen;
    entry.tries = (Number(entry.tries) || 0) + 1;
    entry.last = Date.now();
    outboxPut(entry);
    outboxEmit({ id: id, phase: "sending" });
    var send = window.VZApi
      ? window.VZApi.post(entry.payload, { keepalive: true, timeout: SEND_TIMEOUT })
      : Promise.resolve({ ok: false, kind: "network", error: "no_client" });
    var run = send.then(function (result) {
      var latest = outboxGen[id] === gen;
      if (latest) delete outboxBusy[id];
      if (result.ok) {
        outboxRemove(id);
      } else if (latest && !retryable(result)) {
        // Refus certain (lien invalide ou expiré, refus du script) : la demande
        // n'existe pas pour la villa ; elle n'est ni gardée ni comptée (13/12, R3).
        outboxRemove(id);
        removeLocal(id);
      } else if (latest) {
        var now = outboxGet(id);
        if (now) {
          now.error = result.kind || "network";
          now.hold = !retryable(result);
          now.next = Date.now() + RETRY_DELAYS[Math.min(now.tries, RETRY_DELAYS.length) - 1];
          outboxPut(now);
        }
      }
      outboxEmit({ id: id, phase: "done", result: result, latest: latest, queued: !result.ok && !!outboxGet(id) });
      scheduleOutbox();
      return result;
    });
    outboxBusy[id] = run;
    return run;
  }
  /* Renvoi automatique. eager (chargement de page, retour du réseau) :
     toute demande non bloquée dont le dernier essai date de plus de MIN_GAP ;
     sinon (minuterie) celles dont l'heure de backoff est passée. */
  function flushOutbox(eager) {
    var now = Date.now();
    outboxRead().forEach(function (entry) {
      var id = entry.payload.id;
      if (entry.hold || outboxBusy[id]) return;
      if (now - (Number(entry.last) || 0) < MIN_GAP) return;
      if (!eager && now < (Number(entry.next) || 0)) return;
      outboxSend(id);
    });
    scheduleOutbox();
  }
  function scheduleOutbox() {
    if (outboxTimer) window.clearTimeout(outboxTimer);
    outboxTimer = 0;
    var due = Infinity;
    outboxRead().forEach(function (entry) {
      if (entry.hold || outboxBusy[entry.payload.id]) return;
      due = Math.min(due, Math.max(Number(entry.next) || 0, (Number(entry.last) || 0) + MIN_GAP));
    });
    if (due === Infinity) return;
    outboxTimer = window.setTimeout(function () { outboxTimer = 0; flushOutbox(false); }, Math.max(1000, due - Date.now()));
  }
  // Les demandes encore dans la file pour ce séjour, au format de la liste
  // du script (VZFields.listItem), marquées queued.
  function outboxItems(stay) {
    return outboxRead().filter(function (entry) {
      return !stay || String(entry.payload.stay || "") === String(stay);
    }).map(function (entry) {
      var p = entry.payload;
      var item = window.VZFields && window.VZFields.listItem
        ? window.VZFields.listItem({ id: p.id, date_creation: p.date_creation, service: p.service, sous_type: p.sous_type, nom_client: p.nom_client, details: p.details || {}, total: p.total_dh, statut: "Envoyée" }, Date.now())
        : { id: p.id, date_creation: p.date_creation, service: p.service, sous_type: p.sous_type, total: p.total_dh };
      item.queued = true;
      return item;
    });
  }
  // La liste du séjour contient l'id : la demande est arrivée (réponse perdue).
  function outboxSeen(items) {
    var ids = {};
    (items || []).forEach(function (item) { if (item && item.id) ids[String(item.id)] = true; });
    outboxRead().forEach(function (entry) {
      if (ids[entry.payload.id] && !outboxBusy[entry.payload.id]) {
        outboxRemove(entry.payload.id);
        outboxEmit({ id: entry.payload.id, phase: "done", result: { ok: true, data: { ok: true, duplicate: true } }, latest: true, queued: false });
      }
    });
  }
  var GuestOutbox = {
    items: outboxItems,
    send: function (id) { return outboxSend(id, true); },
    sendAll: function () {
      return Promise.all(outboxRead().map(function (entry) { return outboxSend(entry.payload.id, true); }));
    },
    sending: function () { return Object.keys(outboxBusy).length; },
    onChange: function (fn) { outboxListeners.push(fn); },
    flush: flushOutbox
  };
  window.GuestOutbox = GuestOutbox;

  /* Sends the demande to the villa through the outbox (above) and WAITS
     for the answer (no fire-and-forget). The received panel shows
     « Envoi à la villa… », then « Demande enregistrée » or the error with
     « Renvoyer » (same id: the script never writes it twice). A demande
     that could not leave stays in the outbox and is sent again by itself;
     the panel follows every try of its id. The guest WhatsApp (if any) is
     opened BEFORE this call, during the tap (iOS).
     afterWhatsApp: the page has just been sent to wa.me in the same tab.
     Safari (WebKit) then cuts every fetch of the page, even when the
     WhatsApp app takes the link; a keepalive write still reaches the
     script but its answer never comes back. So the same write is asked
     again once the guest is back (or after 2.5 s if the page never left):
     the script answers « duplicate » and the panel shows the real state.
     Only the latest try paints a failure. */
  function sendToVilla(root, payload, afterWhatsApp) {
    if (isDemo()) return sendDemo(root, payload);
    var done = root && root.querySelector("[data-confirm]");
    var status = done ? done.querySelector("[data-send-status]") : null;
    if (done && !status) {
      status = document.createElement("p");
      status.className = "send-status";
      status.setAttribute("data-send-status", "");
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "polite");
      var card = done.querySelector(".confirm-card") || done.querySelector("[data-confirm-list]");
      if (card && card.parentNode) card.parentNode.insertBefore(status, card.nextSibling);
      else done.appendChild(status);
    }
    var saved = false;
    function attempt() { return outboxSend(payload.id, true); }
    function paint(event) {
      if (event.id !== payload.id || saved) return;
      if (event.phase === "sending") {
        confirmState(root, "sending");
        if (!status) return;
        status.hidden = false;
        status.className = "send-status is-pending";
        status.removeAttribute("data-api-error");
        status.removeAttribute("data-queued");
        status.textContent = text("Envoi à la villa…", "Sending to the villa…");
        return;
      }
      var result = event.result || {};
      if (result.ok) {
        saved = true;
        forgetPending(payload.id);
        confirmState(root, "ok");
        if (!status) return;
        status.className = "send-status is-ok";
        status.removeAttribute("data-api-error");
        status.removeAttribute("data-queued");
        status.textContent = text("Demande enregistrée par la villa.", "Your request has reached the villa.");
        return;
      }
      if (!event.latest) return;
      if (!retryable(result)) {
        // Refus certain : jamais l'écran « bien reçue » avec une erreur ;
        // retour au formulaire, l'erreur au-dessus du bouton (13/12, R3).
        saved = true;
        forgetPending(payload.id);
        retractConfirm(root, result);
        return;
      }
      confirmState(root, "queued");
      if (!status) return;
      status.className = "send-status is-error";
      if (event.queued && retryable(result)) {
        // Gardée sur le téléphone, renvoyée seule ; « Renvoyer » tout de suite.
        status.setAttribute("data-queued", "");
        window.VZApi.showError(status, result, attempt, {
          text: text("Votre demande n’est pas encore partie. Elle est gardée sur ce téléphone et sera renvoyée automatiquement.",
            "Your request has not been sent yet. It is safely kept on this phone and will be sent again automatically.")
        });
        var again = status.querySelector("[data-retry]");
        if (again) again.textContent = text("Renvoyer", "Send again");
      } else {
        status.removeAttribute("data-queued");
        window.VZApi.showError(status, result, attempt, { context: "save" });
      }
    }
    outboxAdd(payload);
    outboxListeners.push(paint);
    var first = attempt();
    // Latest write of the page: asked again when the page comes back from the back-forward cache.
    if (root) root.vzRetryWrite = function () { if (!saved) attempt(); };
    if (afterWhatsApp) {
      var again = function () {
        if (saved || document.visibilityState === "hidden") return;
        attempt();
      };
      document.addEventListener("visibilitychange", again);
      window.setTimeout(again, 2500);
    }
    return first;
  }

  function isDemo() { return !!(window.VZDemo && window.VZDemo.on()); }

  /* Démo (13/12, R3) : rien ne part vers la villa (ni écriture ni lecture). La
     demande est gardée dans cet onglet (sessionStorage vz-demo-sent) pour Mes
     demandes en démo, et la confirmation s'affiche comme une demande arrivée. */
  var DEMO_SENT = "vz-demo-sent";
  function demoRead() {
    try {
      var list = JSON.parse(window.sessionStorage.getItem(DEMO_SENT) || "[]");
      return Array.isArray(list) ? list.filter(function (p) { return p && p.id; }) : [];
    } catch (e) { return []; }
  }
  function sendDemo(root, payload) {
    var list = demoRead().filter(function (p) { return p.id !== payload.id; });
    list.push(payload);
    try { window.sessionStorage.setItem(DEMO_SENT, JSON.stringify(list)); } catch (e) { /* onglet privé plein : rien de gardé */ }
    forgetPending(payload.id);
    confirmState(root, "ok");
    return Promise.resolve({ ok: true, data: { ok: true, demo: true } });
  }
  // Demandes faites en démo, au format de la liste du séjour (Envoyée).
  function demoItems() {
    if (!isDemo()) return [];
    return demoRead().map(function (p) {
      var details = p.details || {};
      var item = window.VZFields && window.VZFields.listItem
        ? window.VZFields.listItem({ id: p.id, date_creation: p.date_creation, service: p.service, sous_type: p.sous_type, nom_client: p.nom_client, details: details, total: p.total_dh, statut: "Envoyée" }, Date.now())
        : { id: p.id, date_creation: p.date_creation, service: p.service, sous_type: p.sous_type, total: p.total_dh, status: "Envoyée" };
      if (window.VZFields && window.VZFields.when && (!item.when_date || !item.when_time)) {
        var when = window.VZFields.when(p.service, details);
        if (!item.when_date) item.when_date = when.date;
        if (!item.when_time) item.when_time = when.time;
      }
      return item;
    });
  }
  function removeLocal(id) {
    try {
      var list = JSON.parse(localStorage.getItem(config.storageKey) || "[]");
      if (!Array.isArray(list)) return;
      var kept = list.filter(function (record) { return !record || record.id !== id; });
      if (kept.length !== list.length) localStorage.setItem(config.storageKey, JSON.stringify(kept));
    } catch (e) { /* rien de gardé */ }
  }

  /* Écran de confirmation selon la réponse de la villa (13/12, R3) :
     sending « Envoi de votre demande… » ; ok « Votre demande est bien reçue »
     (texte de la maquette) ; queued (réseau, délai : gardée et renvoyée seule)
     « Votre demande est en attente d’envoi ». Jamais « bien reçue » avec une erreur. */
  function confirmState(root, state) {
    if (!root) return;
    if (state) root.vzSendState = state;
    state = root.vzSendState || "ok";
    var done = root.querySelector("[data-confirm]");
    if (!done) return;
    var title = done.querySelector(".cf-title") || done.querySelector("h2");
    var lead = done.querySelector(".cf-lead") || done.querySelector(".request-lead");
    if (title) {
      if (!title.hasAttribute("data-ok-text")) title.setAttribute("data-ok-text", title.textContent);
      title.textContent = state === "sending" ? text("Envoi de votre demande…", "Sending your request…")
        : state === "queued" ? text("Votre demande est en attente d’envoi", "Your request is waiting to be sent")
        : title.getAttribute("data-ok-text");
    }
    if (lead) lead.hidden = state !== "ok";
  }
  function hideForConfirm(root, node) {
    if (!node || node.hidden) return;
    node.hidden = true;
    (root.vzConfirmHidden = root.vzConfirmHidden || []).push(node);
  }
  // Refus certain après l'écran de confirmation : le formulaire revient, avec l'erreur.
  function retractConfirm(root, result) {
    if (!root) return;
    root.vzSendState = "";
    var done = root.querySelector("[data-confirm]");
    if (done) done.hidden = true;
    (root.vzConfirmHidden || []).forEach(function (node) { node.hidden = false; });
    root.vzConfirmHidden = [];
    var node = Array.prototype.filter.call(root.querySelectorAll("[data-errors]"), function (el) {
      return !(done && done.contains(el)) && !(el.parentElement && el.parentElement.closest("[hidden]"));
    })[0];
    if (!node) return;
    window.VZApi.showError(node, result, null, { context: "save" });
    revealError(node);
  }

  /* Guest link and stay: one context for every page (guest/js/guest-stay.js).
     These readers only forward to it. */
  function stayId() { return window.GuestStay ? window.GuestStay.id() : ""; }
  function stayKey() { return window.GuestStay ? window.GuestStay.k() : ""; }
  function forgetStay() { if (window.GuestStay) window.GuestStay.forget(); }

  // Current stay of the guest link (shared context), or null when unknown.
  function currentStay() {
    var snap = window.GuestStay ? window.GuestStay.snapshot() : null;
    if (!snap || !snap.id || !snap.stay) return null;
    var fields = window.VZFields;
    return {
      id: snap.id,
      name: fields.guestName(snap.stay),
      prenom: fields.firstName(snap.stay),
      nom: String(snap.stay.nom || ""),
      arrival: snap.stay.arrival || "",
      departure: snap.stay.departure || "",
      villa: "Villa Zen\u2019O"
    };
  }
  function refreshStay() {
    if (!window.GuestStay) return Promise.resolve(null);
    return window.GuestStay.load().then(function () { return currentStay(); });
  }

  function getGuestFromStay() {
    // Real name of the stay (shared context: action=list), never typed by
    // the guest. "Invité" / "Guest" only when the page has no stay link at
    // all; with a link, submit waits for the name (stayReady).
    var id = stayId();
    var real = currentStay();
    var realName = real ? real.name : "";
    return {
      name: realName || (isEn() ? "Guest" : "Invité"),
      phone: "",
      villa: "Villa Zen’O",
      bookingId: id,
      example: !realName,
      // Read only. Tab Réservations, never written by the portal.
      heating: { pool: null, jacuzzi: null }
    };
  }

  /* Before any request is built: with a stay link, the real name must be
     known (never « Invité » in a message). Loading: ask to wait; error:
     message + « Réessayer » (reloads the stay). No link: allowed. */
  function stayReady(node) {
    var gs = window.GuestStay;
    if (isDemo()) return true;
    if (!gs) return true;
    if (!gs.id() && !(gs.pending && gs.pending())) {
      // Portail ouvert sans lien de séjour (ou lien perdu du téléphone) : la villa
      // refuserait la demande (invalid_link). Rien n'est envoyé, rien n'est affiché
      // comme reçu (13/12, R3).
      if (node) window.VZApi.showError(node, { ok: false, kind: "invalid_link", error: "invalid_link" });
      return false;
    }
    var snap = gs.snapshot();
    if (snap.stay && window.VZFields.guestName(snap.stay)) return true;
    if (!node) return false;
    if (snap.state === "invalid" || snap.state === "expired") {
      window.VZApi.showError(node, snap.error || { kind: snap.state === "invalid" ? "invalid_link" : "expired" });
      return false;
    }
    if (snap.state === "error") {
      window.VZApi.showError(node, snap.error, function () { gs.load({ force: true }); });
      return false;
    }
    showError(node, text("Chargement de votre séjour… réessayez dans un instant.", "Loading your stay… please try again in a moment."));
    gs.load();
    return false;
  }

  var rates = {
    bandSmall: 350,
    bandLarge: 450,
    babySeat: 50,
    maxPassengers: 8
  };

  function isEn() {
    return (document.documentElement.lang || "fr").slice(0, 2) === "en";
  }

  function text(fr, en) {
    return isEn() ? en : fr;
  }

  // Nom du catalogue (plat, salade, soin, activité) : anglais sur les pages anglaises,
  // lu en local dans guest/js/catalog-en.js ; nom inconnu ou page française : le français
  // tel quel. Affichage seulement : la feuille et les WhatsApp gardent data-label.
  function nameShown(fr) {
    return isEn() && window.VZCatalogEn ? window.VZCatalogEn.name(fr) : fr;
  }

  function money(amount) {
    return amount + "\u00A0MAD"; // services in MAD (decisions 2026-11-28 08:17 / 08:46)
  }

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  // Veille (Jedy 29/11, 30/11) : repas et activités se demandent pour le lendemain au plus tôt.
  function tomorrowISO() {
    var d = new Date();
    d.setDate(d.getDate() + 1);
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  // Heure préremplie (Jedy 30/11) : 10:00 si le champ est vide. Si le champ a
  // des bornes (min/max) qui excluent 10:00, la première heure permise ≥ 10:00.
  function prefillTime(input, wanted) {
    if (!input || input.value) return;
    var value = wanted;
    if (input.min && value < input.min) value = input.min.slice(0, 5);
    if (input.max && value > input.max.slice(0, 5)) return;
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /* Heure en liste (21/12) : <input type="time"> invisible ne s'ouvrait pas sur
     iPhone / WhatsApp, champ vide, envoi refusé. Un <select> s'ouvre partout en
     un toucher. Créneaux de 00:00 à 23:59 tous les data-time-step minutes,
     valeur "HH:MM" ; l'heure par défaut est l'<option selected> du HTML. */
  function fillTimeSelect(select) {
    var step = Number(select.getAttribute("data-time-step")) || 15;
    var current = select.value;
    var html = "";
    for (var t = 0; t < 1440; t += step) {
      var h = Math.floor(t / 60);
      var m = t % 60;
      var value = (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
      html += "<option value=\"" + value + "\">" + (isEn() ? clockEn(value) : value) + "</option>";
    }
    select.innerHTML = html;
    if (current && select.querySelector("option[value='" + current + "']")) select.value = current;
  }

  function newId() {
    return randomBase36(8);
  }


  function vehicleLoads(passengers, vehicles) {
    var n = Math.max(0, Number(passengers) || 0);
    if (vehicles !== 2) return [n];
    return [Math.ceil(n / 2), Math.floor(n / 2)];
  }

  function bandAmount(count) {
    if (count <= 0) return 0;
    return count <= 4 ? rates.bandSmall : rates.bandLarge;
  }

  function quote(passengers, babyQty, vehicles) {
    var n = Number(passengers);
    var v = Number(vehicles) === 2 ? 2 : 1;
    if (!n) return { ready: false, prompt: false, vehicles: v, loads: [] };
    var prompt = v === 1 && n > rates.maxPassengers;
    var loads = prompt ? [] : vehicleLoads(Math.min(n, rates.maxPassengers * v), v);
    var base = loads.reduce(function (sum, count) { return sum + bandAmount(count); }, 0);
    var qty = Math.max(0, Math.min(3, Number(babyQty) || 0));
    var amount = qty * rates.babySeat;
    return {
      ready: true,
      prompt: prompt,
      vehicles: v,
      loads: loads,
      price_base: prompt ? null : base,
      supplements: qty ? [{ code: "baby_seat", quantity: qty, unit_mad: rates.babySeat, amount_mad: amount }] : [],
      total: prompt ? null : base + amount,
      currency: "MAD"
    };
  }

  var monthsFr = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  var monthsEn = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function formatDate(iso) {
    if (!iso) return "";
    var parts = iso.split("-");
    var month = (isEn() ? monthsEn : monthsFr)[Number(parts[1]) - 1];
    return Number(parts[2]) + " " + month + " " + parts[0];
  }

  function formatDateFr(iso) {
    if (!iso) return "";
    var parts = iso.split("-");
    return Number(parts[2]) + " " + monthsFr[Number(parts[1]) - 1] + " " + parts[0];
  }

  function moneyFr(amount) {
    return amount + " MAD";
  }

  /* Affichage anglais (01/12) : heure 24 h sans zéro devant (« 9:30 »),
     dates « Fri 27 Nov ». Les lignes envoyées à la feuille et aux
     prestataires gardent leurs formats français (formatDateFr, clockLabel). */
  var daysEn = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function clockEn(value) {
    var m = String(value || "").match(/^(\d{1,2}):(\d{2})/);
    return m ? Number(m[1]) + ":" + m[2] : String(value || "");
  }

  function staffName(guest) {
    if (!guest || guest.example || window.VZFields.isPlaceholderName(guest.name)) return "Invité";
    return guest.name;
  }

  function paintPicker(input) {
    var display = input.parentElement.querySelector("[data-picker-value]");
    if (!display) return;
    if (!input.value) {
      display.textContent = input.type === "date" ? text("jj/mm/aaaa", "dd/mm/yyyy") : "hh:mm";
      display.classList.add("is-empty");
      return;
    }
    display.classList.remove("is-empty");
    display.textContent = input.type === "date" ? formatDate(input.value) : (isEn() ? clockEn(input.value) : input.value.slice(0, 5));
  }

  function breakdown(q) {
    if (!q.ready || q.prompt) return "";
    var head = q.vehicles === 2
      ? text("2 véhicules · " + q.loads[0] + "+" + q.loads[1] + " pers. ", "2 vehicles · " + q.loads[0] + "+" + q.loads[1] + " guests ")
      : text("1 véhicule · " + (q.loads[0] <= 4 ? "1–4" : "5–8") + " pers. ", "1 vehicle · " + (q.loads[0] <= 4 ? "1–4" : "5–8") + " guests ");
    var line = head + money(q.price_base);
    if (q.supplements.length) {
      var qty = q.supplements[0].quantity;
      var seats = qty > 1
        ? text(qty + " sièges bébé ", qty + " baby seats ")
        : text("1 siège bébé ", "1 baby seat ");
      line += " + " + seats + money(q.supplements[0].amount_mad);
    }
    return line;
  }

  function renderPrice(box, q) {
    if (!box) return;
    var total = box.querySelector("[data-price-total]");
    var line = box.querySelector("[data-price-break]");
    if (!q.ready) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    if (q.prompt) {
      total.textContent = text("Pour plus de 8 passagers, passez à 2 véhicules.", "For more than 8 passengers, please choose 2 vehicles.");
      line.hidden = true;
      return;
    }
    total.textContent = "Total " + money(q.total);
    line.hidden = false;
    line.textContent = breakdown(q);
  }

  function saveLocal(record) {
    var list = [];
    try {
      list = JSON.parse(localStorage.getItem(config.storageKey) || "[]");
    } catch (e) {
      list = [];
    }
    if (!Array.isArray(list)) list = [];
    list.push(record);
    localStorage.setItem(config.storageKey, JSON.stringify(list));
  }

  function submitRequest(record) {
    if (!isDemo()) saveLocal(record);
    if (!config.enabled || !config.endpoint) {
      return { stored: true, sent: false };
    }
    return { stored: true, sent: false };
  }

  function baseRecord(service, guest, fields, price) {
    return {
      id: newId(),
      created_at: new Date().toISOString(),
      service: service,
      status: "nouvelle",
      guest: guest,
      fields: fields,
      price_base: price && !price.blocked ? price.price_base : null,
      supplements: price && price.supplements ? price.supplements : [],
      total: price && !price.blocked ? price.total : null,
      currency: "MAD"
    };
  }

  function selectedTrip(form) {
    var picked = form.querySelector("input[name='trip']:checked");
    return picked ? picked.value : "";
  }

  function setInvalid(form, name, on) {
    var el = form.querySelector("[name='" + name + "']");
    if (el) el.setAttribute("aria-invalid", on ? "true" : "false");
  }

  function clearInvalid(form) {
    form.querySelectorAll("[aria-invalid]").forEach(function (el) {
      el.setAttribute("aria-invalid", "false");
    });
  }

  function showError(node, message) {
    if (!node) return;
    if (!message) {
      node.hidden = true;
      node.textContent = "";
      return;
    }
    node.hidden = false;
    node.textContent = message;
    revealError(node);
  }

  // Erreur bien visible (Jedy 30/11) : le message est annoncé, le premier
  // champ en erreur (aria-invalid) est mis en évidence par le CSS et la page
  // défile jusqu’à lui ; sans champ marqué, jusqu’au message lui-même.
  function revealError(node) {
    node.setAttribute("role", "alert");
    var form = node.closest ? node.closest("form") : null;
    var bad = form ? form.querySelector("[aria-invalid='true']") : null;
    var target = bad ? (bad.closest(".field, .picks") || bad) : node;
    if (target.scrollIntoView) target.scrollIntoView({ block: "center" });
  }

  // Baby seats: a direct counter from 0 (0 = none, 3 max). The English page
  // still has the old switch + counter (1–3 when on): both are read here.
  function babySeats(form) {
    var toggle = form.querySelector("[name='baby_seat']");
    var n = Number(form.querySelector("[name='baby_seats']").value) || 0;
    if (toggle) return toggle.checked ? Math.max(1, Math.min(3, n || 1)) : 0;
    return Math.max(0, Math.min(3, n));
  }

  function readTransfer(form) {
    var trip = selectedTrip(form);
    var babyQty = babySeats(form);
    var passengers = form.querySelector("[name='passengers']").value;
    var vehicles = Number(form.querySelector("[name='vehicles']").value) || 1;
    var price = quote(passengers, babyQty, vehicles);
    var originEl = form.querySelector("[name='origin_city']");
    var villaEl = form.querySelector("[name='villa']");
    var flightRow = form.querySelector("[data-flight-row]");
    var askFlight = !flightRow || !flightRow.hidden;
    var origin = askFlight && originEl ? originEl.value.trim() : "";
    var villa = villaEl ? villaEl.value.trim() : "";
    var fields = {
      trip_type: trip,
      date: form.querySelector("[name='date']").value,
      flight_arrival_time: trip === "arrival" ? form.querySelector("[name='time']").value : "",
      pickup_time: trip === "departure" ? form.querySelector("[name='time']").value : "",
      passengers: Number(passengers) || null,
      luggage: form.querySelector("[name='luggage']").value === "" ? null : Number(form.querySelector("[name='luggage']").value),
      flight_number: askFlight ? form.querySelector("[name='flight_number']").value.trim() : "",
      origin_city: origin,
      arrival_villa: originEl ? "" : (trip === "arrival" ? villa : ""),
      pickup_villa: originEl ? "" : (trip === "departure" ? villa : ""),
      vehicles: vehicles,
      baby_seat: babyQty > 0,
      baby_seats: babyQty,
      comment: form.querySelector("[name='comment']").value.trim()
    };
    return { fields: fields, price: price, guest: getGuestFromStay() };
  }

  function validateTransfer(form) {
    clearInvalid(form);
    var trip = selectedTrip(form);
    var date = form.querySelector("[name='date']").value;
    var time = form.querySelector("[name='time']").value;
    var passengers = form.querySelector("[name='passengers']").value;
    var luggage = form.querySelector("[name='luggage']").value;
    var flightRow = form.querySelector("[data-flight-row]");
    var askFlight = !flightRow || !flightRow.hidden;
    var flight = askFlight ? form.querySelector("[name='flight_number']").value.trim() : "x";
    var originEl = form.querySelector("[name='origin_city']");
    var villaEl = form.querySelector("[name='villa']");
    var origin = originEl ? originEl.value.trim() : "";
    var villa = villaEl ? villaEl.value.trim() : "";
    if (trip !== "arrival" && trip !== "departure") {
      return text("Veuillez choisir une arrivée ou un départ.", "Please choose arrival or departure.");
    }
    if (!date || date < todayISO()) {
      setInvalid(form, "date", true);
      return text("Veuillez indiquer une date à venir.", "Please choose a future date.");
    }
    if (!time) {
      setInvalid(form, "time", true);
      return trip === "arrival"
        ? text("Veuillez indiquer l’heure d’arrivée du vol.", "Please enter the flight arrival time.")
        : text("Veuillez indiquer l’heure de prise en charge.", "Please enter the pickup time.");
    }
    if (!passengers) {
      setInvalid(form, "passengers", true);
      return text("Veuillez indiquer le nombre de passagers.", "Please enter the number of passengers.");
    }
    if ((Number(form.querySelector("[name='vehicles']").value) || 1) === 1 && Number(passengers) > rates.maxPassengers) {
      return text("Pour plus de 8 passagers, passez à 2 véhicules.", "For more than 8 passengers, please choose 2 vehicles.");
    }
    if (luggage === "" || Number(luggage) < 0) {
      setInvalid(form, "luggage", true);
      return text("Veuillez indiquer le nombre de bagages.", "Please enter the number of bags.");
    }
    if (askFlight && !flight) {
      setInvalid(form, "flight_number", true);
      return text("Veuillez indiquer le numéro de vol.", "Please enter the flight number.");
    }
    if (askFlight && originEl) {
      if (!origin) {
        setInvalid(form, "origin_city", true);
        return trip === "arrival"
          ? text("Veuillez indiquer la ville de provenance.", "Please enter the city you are flying from.")
          : text("Veuillez indiquer la destination.", "Please enter the destination.");
      }
    } else if (villaEl && !villa) {
      setInvalid(form, "villa", true);
      return trip === "arrival"
        ? text("Indiquez la villa d’arrivée.", "Please enter the villa you are arriving at.")
        : text("Indiquez la villa de départ.", "Please enter the villa you are leaving from.");
    }
    return "";
  }

  function syncTransfer(form) {
    var trip = selectedTrip(form);
    var timeLabel = form.querySelector("[data-time-label]");
    var villaLabel = form.querySelector("[data-villa-label]");
    if (timeLabel) {
      timeLabel.textContent = trip === "arrival"
        ? text("Heure d’arrivée du vol", "Flight arrival time")
        : text("Heure de prise en charge", "Pickup time");
    }
    var flightRow = form.querySelector("[data-flight-row]");
    if (flightRow) flightRow.hidden = trip === "departure";
    if (villaLabel) {
      villaLabel.textContent = trip === "departure"
        ? text("Villa de départ", "Departure villa")
        : text("Villa d’arrivée", "Arrival villa");
    }
    var babyToggle = form.querySelector("[name='baby_seat']");
    var seats = form.querySelector("[name='baby_seats']");
    var babyCount = babySeats(form);
    var babyMin = babyToggle ? 1 : 0;
    var babyShown = babyToggle ? (babyCount || 1) : babyCount;
    seats.value = String(babyShown);
    var babyStep = form.querySelector("[data-baby-step]");
    if (babyStep && babyToggle) babyStep.hidden = !babyToggle.checked;
    var babyFigure = form.querySelector("[data-baby-count]");
    if (babyFigure) babyFigure.textContent = String(babyShown);
    var babyDec = form.querySelector('[data-step="baby"][data-dir="-1"]');
    var babyInc = form.querySelector('[data-step="baby"][data-dir="1"]');
    if (babyDec) babyDec.disabled = babyShown <= babyMin;
    if (babyInc) babyInc.disabled = babyShown >= 3;
    ["passengers", "luggage", "vehicles"].forEach(function (name) {
      var input = form.querySelector("[name='" + name + "']");
      var figure = form.querySelector("[data-" + name + "-count]");
      if (input && figure) figure.textContent = input.value;
    });
    var vehicles = Number(form.querySelector("[name='vehicles']").value) || 1;
    var passengers = Number(form.querySelector("[name='passengers']").value) || 1;
    var prompt = form.querySelector("[data-vehicle-prompt]");
    if (prompt) prompt.hidden = !(vehicles === 1 && passengers >= rates.maxPassengers);
    var price = quote(passengers, babyCount, vehicles);
    renderPrice(form.querySelector("[data-price-box]"), price);
    var split = form.querySelector("[data-vehicle-split]");
    var line = form.querySelector("[data-price-break]");
    if (split && line && price.ready && !price.prompt && price.vehicles === 2) {
      line.hidden = true;
      split.hidden = false;
      var rows = price.loads.map(function (count, index) {
        return text("Véhicule ", "Vehicle ") + (index + 1) + " · " + count + text(" pers. ", count > 1 ? " guests " : " guest ") + money(bandAmount(count));
      });
      if (price.supplements.length) {
        var qty = price.supplements[0].quantity;
        rows.push((qty > 1 ? text(qty + " sièges bébé ", qty + " baby seats ") : text("1 siège bébé ", "1 baby seat ")) + money(price.supplements[0].amount_mad));
      }
      split.innerHTML = rows.join("<br>");
    } else if (split) {
      split.hidden = true;
    }
    var button = form.querySelector("[data-transfer-submit]");
    if (button) button.disabled = !!price.prompt;
  }

  function showSegment(root, name) {
    root.querySelectorAll("[data-show]").forEach(function (button) {
      button.setAttribute("aria-selected", button.getAttribute("data-show") === name ? "true" : "false");
    });
    root.querySelectorAll("[data-panel]").forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-panel") !== name;
    });
    var notes = root.querySelector("[data-segment-notes]");
    var duration = root.querySelector('[data-note="duration"]');
    if (notes) notes.hidden = name === "rental";
    if (duration) duration.hidden = name !== "airport";
  }

  function transferRows(data) {
    var arrival = data.fields.trip_type === "arrival";
    var villa = (data.guest && data.guest.villa) || "Villa Zen’O";
    var trip = arrival
      ? text("Aéroport RAK", "RAK Airport") + " → " + villa
      : villa + " → " + text("Aéroport RAK", "RAK Airport");
    var time = data.fields.flight_arrival_time || data.fields.pickup_time;
    var rows = [
      [text("Trajet", "Journey"), trip],
      [text("Date", "Date"), formatDate(data.fields.date)],
      [arrival ? text("Heure d’arrivée du vol", "Flight arrival time") : text("Heure de prise en charge", "Pickup time"), time]
    ];
    if (data.fields.flight_number) rows.push([text("Vol", "Flight"), data.fields.flight_number]);
    if (data.fields.origin_city) rows.push([text("Ville de provenance", "From"), data.fields.origin_city]);
    rows.push(
      [text("Passagers", "Passengers"), String(data.fields.passengers)],
      [text("Bagages", "Bags"), String(data.fields.luggage)],
      [text("Véhicules", "Vehicles"), String(data.fields.vehicles || 1)],
      [text("Sièges bébé", "Baby seats"), String(data.fields.baby_seats || 0)],
      [text("Total", "Total"), money(data.price.total)]
    );
    return rows;
  }

  function staffTransferRows(data) {
    var arrival = data.fields.trip_type === "arrival";
    var villa = (data.guest && data.guest.villa) || "Villa Zen’O";
    var trip = arrival ? "Aéroport RAK → " + villa : villa + " → Aéroport RAK";
    var time = data.fields.flight_arrival_time || data.fields.pickup_time;
    var rows = [
      ["Trajet", trip],
      ["Date", formatDateFr(data.fields.date)],
      [arrival ? "Heure d’arrivée du vol" : "Heure de prise en charge", time]
    ];
    if (data.fields.flight_number) rows.push(["Vol", data.fields.flight_number]);
    if (data.fields.origin_city) rows.push(["Ville de provenance", data.fields.origin_city]);
    rows.push(
      ["Passagers", String(data.fields.passengers)],
      ["Bagages", String(data.fields.luggage)],
      ["Véhicules", String(data.fields.vehicles || 1)],
      ["Sièges bébé", String(data.fields.baby_seats || 0)],
      ["Total", moneyFr(data.price.total)]
    );
    return rows;
  }

  // Rows hold guest-typed text (comment, flight, destination): text nodes only.
  function renderRows(node, rows) {
    node.textContent = "";
    rows.forEach(function (row) {
      var line = document.createElement("div");
      var dt = document.createElement("dt");
      var dd = document.createElement("dd");
      dt.textContent = String(row[0] == null ? "" : row[0]);
      dd.textContent = String(row[1] == null ? "" : row[1]);
      line.appendChild(dt);
      line.appendChild(dd);
      node.appendChild(line);
    });
  }

  /* Confirmation standard v1b (maquette confirmation-standard-v1b, Jedy
     29/11 12:31) : même gabarit pour les 8 formulaires, en français.
     view = { service, recap: [[libellé, valeur]], total: montant en € ou
     null }. Récap AFFICHÉ raccourci ; les lignes envoyées au Sheet (rows,
     staffRows, details.resume) ne changent pas. Prix en € + « 1 € = 10 MAD »
     (décision 29/11 14:32). Anglais (01/12) : même gabarit, textes de
     CONFIRM_EN, montants « €7.50 », « €1 = 10 MAD ». */
  var CONFIRM_SERVICES = {
    restauration: ["Restauration", "restauration"],
    transfert: ["Transfert", "transfert"],
    course: ["Transfert", "transfert"],
    location_voiture: ["Transfert", "transfert"],
    massage: ["Massages & soins", "massage"],
    activites: ["Expériences", "experiences"],
    piscine: ["Piscine & cheminée", "piscine"],
    menage: ["Services", "services"]
  };
  var CONFIRM_NAMES_EN = { "Restauration": "Dining", "Transfert": "Transfers", "Massages & soins": "Massages & treatments", "Expériences": "Experiences", "Piscine & cheminée": "Pool & fireplace", "Services": "Services" };
  var daysFr = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
  // "2026-11-27" → "ven. 27 nov."
  function shortDateFr(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return String(iso || "");
    var d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
    return daysFr[d.getDay()] + " " + d.getDate() + " " + monthsFr[d.getMonth()];
  }
  // "15:30" → "15 h 30"
  function hourFr(value) {
    var m = String(value || "").match(/^(\d{1,2}):(\d{2})/);
    return m ? Number(m[1]) + "\u00A0h\u00A0" + m[2] : String(value || "");
  }
  // Récap affiché : « ven. 27 nov. » / « Fri 27 Nov », « 15 h 30 » / « 15:30 ».
  function shortDateShown(iso) {
    if (!isEn()) return shortDateFr(iso);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return String(iso || "");
    var d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
    return daysEn[d.getDay()] + " " + d.getDate() + " " + monthsEn[d.getMonth()];
  }
  function hourShown(value) {
    return isEn() ? clockEn(value) : hourFr(value);
  }
  // Montant en MAD → € (1 € = 10 MAD), pour le récap affiché seulement.
  function madToEuro(mad) {
    return mad == null || mad === "" ? null : Math.round(Number(mad) * 10) / 100;
  }
  var CONFIRM_TEMPLATE_FR = '<header class="cf-head"><a class="cf-back" data-cf-back href="./"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg></span></a><p class="cf-service" data-cf-service></p></header>' +
    '<div class="cf-body"><div class="cf-mark" aria-hidden="true"><span class="cf-plume"></span><span class="cf-ok"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.6 6.4 5 8.7l4.6-5.2"/></svg></span></div>' +
    '<h2 class="cf-title">Votre demande est bien reçue</h2><p class="cf-lead">Nous revenons vers vous très vite pour la confirmer.</p>' +
    '<dl class="cf-recap" data-confirm-list aria-label="Récapitulatif de la demande"></dl><p class="cf-rate" data-cf-rate hidden>1\u00A0€ = 10\u00A0MAD</p>' +
    '<div class="cf-actions"><a class="cf-btn" href="demandes.html">Voir mes demandes</a><a class="cf-link" href="./">Retour à l’accueil</a></div></div>';
  var CONFIRM_TEMPLATE_EN = CONFIRM_TEMPLATE_FR
    .replace(">Votre demande est bien reçue<", ">Your request has been received<")
    .replace(">Nous revenons vers vous très vite pour la confirmer.<", ">We will be in touch very soon to confirm it.<")
    .replace('aria-label="Récapitulatif de la demande"', 'aria-label="Request summary"')
    .replace(">1\u00A0€ = 10\u00A0MAD<", ">€1 = 10\u00A0MAD<")
    .replace(">Voir mes demandes<", ">View my requests<")
    .replace(">Retour à l’accueil<", ">Back to home<");
  function paintConfirm(done, view) {
    var meta = CONFIRM_SERVICES[view.service] || ["", "services"];
    var name = isEn() ? (CONFIRM_NAMES_EN[meta[0]] || meta[0]) : meta[0];
    var status = done.querySelector("[data-send-status]");
    done.className = "done cf";
    done.innerHTML = isEn() ? CONFIRM_TEMPLATE_EN : CONFIRM_TEMPLATE_FR;
    done.querySelector("[data-cf-service]").textContent = name;
    var back = done.querySelector("[data-cf-back]");
    back.href = window.location.pathname + window.location.search;
    back.setAttribute("aria-label", text("Retour à la page " + meta[0], "Back to " + name));
    done.querySelector(".cf-mark").classList.add("cf-mark--" + (view.mark || meta[1]));
    var rows = (view.recap || []).filter(function (row) { return row[1] != null && row[1] !== ""; });
    if (view.total != null) rows.push([text("Total", "Total"), euroAmount(view.total)]);
    var list = done.querySelector("[data-confirm-list]");
    renderRows(list, rows);
    if (view.total != null) {
      list.lastChild.className = "total";
      done.querySelector("[data-cf-rate]").hidden = false;
    }
    if (status) done.querySelector("[data-cf-rate]").insertAdjacentElement("afterend", status);
    // Quitter la confirmation : plus rien à reprendre au retour.
    done.addEventListener("click", function (event) { if (event.target.closest("a")) forgetPending(); });
  }

  function showReceived(root, rows, view) {
    framePage();
    var done = root.querySelector("[data-confirm]");
    if (view) {
      paintConfirm(done, view);
      root.querySelectorAll(".page-head, .page-lead").forEach(function (node) { hideForConfirm(root, node); });
    } else {
      renderRows(done.querySelector("[data-confirm-list]"), rows);
    }
    root.querySelectorAll("[data-panel]").forEach(function (panel) { hideForConfirm(root, panel); });
    done.hidden = false;
    hideForConfirm(root, root.querySelector(".segments"));
    hideForConfirm(root, root.querySelector("h1"));
    hideForConfirm(root, root.querySelector(".meal-lead"));
    hideForConfirm(root, root.querySelector("[data-segment-notes]"));
    confirmState(root);
    framePage();
  }

  function clock(value) {
    return value ? String(value).slice(0, 5) : "";
  }

  function transferMessage(guest, fields, price) {
    var arrival = fields.trip_type === "arrival";
    var villa = guest.villa || "Villa Zen’O";
    var lines = [
      "Bonjour,",
      "",
      arrival
        ? "Je séjournerai prochainement à la " + villa + " et souhaite réserver un transfert depuis l’aéroport RAK."
        : "Je séjourne actuellement à la " + villa + " et souhaite réserver un transfert vers l’aéroport RAK.",
      "",
      "Nom : " + staffName(guest),
      "Trajet : " + (arrival ? "Aéroport RAK → " + villa : villa + " → Aéroport RAK"),
      "Date : " + formatDateFr(fields.date),
      (arrival ? "Heure d’arrivée du vol : " : "Heure de prise en charge : ") + clock(fields.flight_arrival_time || fields.pickup_time),
      "Passagers : " + fields.passengers,
      "Bagages : " + fields.luggage,
      "Véhicules : " + fields.vehicles
    ];
    if (fields.flight_number) lines.push("Vol : " + fields.flight_number);
    if (fields.origin_city) lines.push("Ville de provenance : " + fields.origin_city);
    lines.push("Sièges bébé : " + (fields.baby_seats ? fields.baby_seats : "Aucun"));
    if (fields.comment) lines.push("Commentaire : " + fields.comment);
    lines.push("Total : " + moneyFr(price.total), "", "Merci d’avance.");
    return lines.join("\n");
  }

  function cityMessage(guest, fields) {
    return [
      "Bonjour,",
      "",
      "Je séjourne actuellement à la " + guest.villa + " et souhaite réserver une course en ville.",
      "",
      "Nom : " + staffName(guest),
      "Nombre de personnes : " + fields.passengers,
      "Date de prise en charge : " + formatDateFr(fields.date),
      "Heure de prise en charge : " + fields.pickup_time,
      "Destination : " + fields.destination,
      "",
      "Pourriez-vous m’indiquer le tarif de cette course ?",
      "",
      "Merci d’avance."
    ].join("\n");
  }

  function cityUrl(guest, fields) {
    return requestWhatsApp(RECIPIENTS.hicham, cityMessage(guest, fields));
  }

  function rentalMessage(guest, fields) {
    var typeLabel = fields.car_type === "4x4" ? "4×4" : "Citadine";
    var delivery = fields.delivery === "airport" ? "À l’aéroport" : "À la villa";
    var usage = fields.usage === "excursion" ? "Excursion" : "À Marrakech";
    var when = fields.pickup_time
      ? "Prise en charge : " + formatDateFr(fields.start_date) + " à " + fields.pickup_time + "\nRestitution : " + formatDateFr(fields.end_date) + " à " + fields.return_time
      : "Début : " + fields.start_date + "\nFin : " + fields.end_date;
    var lines = [
      "Bonjour,",
      "",
      "Je séjourne actuellement à la " + guest.villa + " et souhaite réserver un véhicule auprès de l’agence Massillya.",
      "",
      "Nom : " + staffName(guest),
      when,
      "Véhicule : " + typeLabel,
      "Livraison : " + delivery,
      "Parcours : " + usage
    ];
    if (fields.comment) lines.push("Commentaire : " + fields.comment);
    lines.push("", "Pourriez-vous m’indiquer le tarif et les disponibilités ?", "", "Merci d’avance.");
    return lines.join("\n");
  }

  function rentalUrl(guest, fields) {
    return requestWhatsApp(RECIPIENTS.massillya, rentalMessage(guest, fields));
  }

  function readCity(form) {
    return {
      passengers: Number(form.querySelector("[name='passengers']").value) || 1,
      date: form.querySelector("[name='date']").value,
      pickup_time: form.querySelector("[name='time']").value.slice(0, 5),
      destination: form.querySelector("[name='destination']").value.trim(),
      villa: getGuestFromStay().villa,
      channel: "whatsapp",
      to: "Hicham",
      phone: RECIPIENTS.hicham
    };
  }

  function validateCity(form) {
    clearInvalid(form);
    var date = form.querySelector("[name='date']").value;
    var time = form.querySelector("[name='time']").value;
    var destination = form.querySelector("[name='destination']").value.trim();
    var passengers = Number(form.querySelector("[name='passengers']").value);
    if (!passengers || passengers < 1 || passengers > 8) {
      return text("Veuillez indiquer entre 1 et 8 personnes.", "Please enter between 1 and 8 guests.");
    }
    if (!date || date < todayISO()) {
      setInvalid(form, "date", true);
      return text("Veuillez indiquer une date de prise en charge à venir.", "Please choose a future pickup date.");
    }
    if (!time) {
      setInvalid(form, "time", true);
      return text("Veuillez indiquer l’heure de prise en charge.", "Please enter the pickup time.");
    }
    if (!destination) {
      setInvalid(form, "destination", true);
      return text("Veuillez indiquer la destination.", "Please enter the destination.");
    }
    return "";
  }

  // Travellers of a stay: adults + every child (under 4 included: a seat each).
  function stayTravelers(stay) {
    if (!stay || !(Number(stay.adults) > 0)) return 0;
    var kids = Math.max(Number(stay.children) || 0, (Number(stay.children_4_11) || 0) + (Number(stay.under_4) || 0));
    return Number(stay.adults) + kids;
  }

  function syncCity(form) {
    var input = form.querySelector("[name='passengers']");
    var count = Math.max(1, Math.min(8, Number(input.value) || 1));
    input.value = String(count);
    var figure = form.querySelector("[data-city-count]");
    if (figure) figure.textContent = String(count);
    var dec = form.querySelector('[data-city-step="-1"]');
    var inc = form.querySelector('[data-city-step="1"]');
    if (dec) dec.disabled = count <= 1;
    if (inc) inc.disabled = count >= 8;
  }

  function inputValue(form, name) {
    var el = form.querySelector("[name='" + name + "']");
    return el ? el.value : "";
  }

  function validateRental(form) {
    clearInvalid(form);
    var start = inputValue(form, "start_date");
    var end = inputValue(form, "end_date");
    var startTime = inputValue(form, "pickup_time");
    var endTime = inputValue(form, "return_time");
    var hasTime = !!form.querySelector("[name='pickup_time']");
    var type = form.querySelector("input[name='car_type']:checked");
    var delivery = form.querySelector("input[name='delivery']:checked");
    var usage = form.querySelector("input[name='usage']:checked");
    if (!start || start < todayISO()) {
      setInvalid(form, "start_date", true);
      return text("Veuillez indiquer une date de prise en charge à venir.", "Please choose a future pickup date.");
    }
    if (hasTime && !startTime) {
      setInvalid(form, "pickup_time", true);
      return text("Veuillez indiquer l’heure de prise en charge.", "Please enter the pickup time.");
    }
    if (!end || end < start) {
      setInvalid(form, "end_date", true);
      return text("La restitution doit suivre la prise en charge.", "The return date must be after the pickup date.");
    }
    if (hasTime && !endTime) {
      setInvalid(form, "return_time", true);
      return text("Veuillez indiquer l’heure de restitution.", "Please enter the return time.");
    }
    if (hasTime && end === start && endTime <= startTime) {
      setInvalid(form, "return_time", true);
      return text("L’heure de restitution doit être postérieure à la prise en charge.", "The return time must be after the pickup time.");
    }
    if (!type) return text("Veuillez choisir une citadine ou un 4×4.", "Please choose a city car or a 4×4.");
    if (!delivery) return text("Veuillez préciser le lieu de livraison.", "Please choose where the car should be delivered.");
    if (!usage) return text("Veuillez préciser le parcours.", "Please choose where you will be driving.");
    return "";
  }

  function readRental(form) {
    var pickup = clock(inputValue(form, "pickup_time"));
    var back = clock(inputValue(form, "return_time"));
    return {
      start_date: inputValue(form, "start_date"),
      end_date: inputValue(form, "end_date"),
      pickup_time: pickup,
      return_time: back,
      car_type: form.querySelector("input[name='car_type']:checked").value,
      delivery: form.querySelector("input[name='delivery']:checked").value,
      usage: form.querySelector("input[name='usage']:checked").value,
      comment: form.querySelector("[name='comment']").value.trim(),
      agency: "Massillya"
    };
  }

  /* Guest WhatsApp, in the SAME tab (bug 29/11 : window.open laissait un
     onglet blanc sur iOS au retour de WhatsApp). Still the first call of
     the tap (iOS hands wa.me to the WhatsApp app only from a user gesture);
     the navigation is asynchronous, so the confirmation is painted and the
     write started right after. When WhatsApp opens, the page stays as is;
     when the browser really loads wa.me instead, the pending confirmation
     (sessionStorage) is painted again on the way back and the write sent
     again (same id: the script never writes it twice). */
  function openGuestWhatsApp(url) {
    window.location.href = url;
  }

  var PENDING_KEY = "vz-confirm-pending";
  var PENDING_TTL = 15 * 60 * 1000;
  function keepPending(entry) {
    try { window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(entry)); } catch (e) { /* private mode: no restore */ }
  }
  function readPending() {
    try { return JSON.parse(window.sessionStorage.getItem(PENDING_KEY) || "null"); } catch (e) { return null; }
  }
  // id given: only that demande (a newer one may have replaced it).
  function forgetPending(id) {
    var entry = readPending();
    if (!entry || (id && entry.payload && entry.payload.id !== id)) return;
    try { window.sessionStorage.removeItem(PENDING_KEY); } catch (e) { /* nothing kept */ }
  }

  // The guest sends through WhatsApp: open it, keep the confirmation for the
  // way back, write to the villa, show the confirmation.
  function sendWithGuestWhatsApp(root, url, payload, rows, view) {
    openGuestWhatsApp(url);
    keepPending({ path: window.location.pathname, at: Date.now(), payload: payload, rows: rows, view: view || null });
    sendToVilla(root, payload, true);
    showServiceReceived(root, rows, view);
  }

  function restorePending(root) {
    var entry = readPending();
    if (!entry || entry.path !== window.location.pathname || !root.querySelector("[data-confirm]")) return;
    forgetPending();
    if (!(Date.now() - Number(entry.at) < PENDING_TTL) || !entry.payload) return;
    keepPending(entry); // until the write is confirmed again
    sendToVilla(root, entry.payload);
    showServiceReceived(root, entry.rows || [], entry.view);
  }

  function framePage() {
    var active = document.activeElement;
    if (active && active.blur) active.blur();
    window.scrollTo(0, 0);
    document.documentElement.scrollLeft = 0;
    document.body.scrollLeft = 0;
  }

  function showServiceReceived(root, rows, view) {
    root.vzConfirmHidden = [];
    root.querySelectorAll("[data-service-extra]").forEach(function (node) { hideForConfirm(root, node); });
    showReceived(root, rows, view);
  }

  function bindComment(form) {
    form.addEventListener("click", function (event) {
      if (!event.target.closest("[data-comment-toggle]")) return;
      var box = form.querySelector("[data-comment]");
      if (box) box.hidden = !box.hidden;
    });
  }

  function bindPeople(form, max) {
    function sync() {
      var input = form.querySelector("[name='people']");
      var count = Math.max(1, Math.min(max, Number(input.value) || 1));
      input.value = String(count);
      var figure = form.querySelector("[data-people-count]");
      if (figure) figure.textContent = String(count);
      var dec = form.querySelector('[data-people-step="-1"]');
      var inc = form.querySelector('[data-people-step="1"]');
      if (dec) dec.disabled = count <= 1;
      if (inc) inc.disabled = count >= max;
      return count;
    }
    form.addEventListener("click", function (event) {
      var step = event.target.closest("[data-people-step]");
      if (!step) return;
      var input = form.querySelector("[name='people']");
      input.value = String(Number(input.value) + Number(step.getAttribute("data-people-step")));
      sync();
    });
    sync();
    return sync;
  }

  function noteValue(form) {
    var el = form.querySelector("[name='comment']");
    return el ? el.value.trim() : "";
  }

  var LATE_EN = { "Les activités se réservent au plus tard la veille : choisissez une date à partir de demain.": "Activities must be booked by the day before: please choose a date from tomorrow." };
  function requireWhen(form, lateMessage) {
    var dateInput = form.querySelector("[name='date']");
    var date = dateInput.value;
    var time = form.querySelector("[name='time']").value;
    var floor = dateInput.getAttribute("data-date-floor") || todayISO();
    if (!date || date < floor) {
      setInvalid(form, "date", true);
      return date && lateMessage ? text(lateMessage, LATE_EN[lateMessage] || lateMessage) : text("Veuillez indiquer une date à venir.", "Please choose a future date.");
    }
    if (!time) {
      setInvalid(form, "time", true);
      return text("Veuillez indiquer l’heure.", "Please enter the time.");
    }
    return "";
  }

  function joinFr(parts) {
    if (parts.length < 2) return parts[0] || "";
    if (parts.length === 2) return parts[0] + " et " + parts[1];
    return parts.slice(0, -1).join(", ") + " et " + parts[parts.length - 1];
  }

  function heatingLabel(value) {
    var text = String(value || "").trim();
    if (!text) return "";
    var parts = text.split("/");
    if (parts.length === 2 && parts[0].length === 10 && parts[1].length === 10) {
      return formatDateFr(parts[0]) + " – " + formatDateFr(parts[1]);
    }
    return text;
  }

  function heatingLine(label, item) {
    if (!item || !item.days || !item.rate) return "";
    var days = Number(item.days);
    var rate = Number(item.rate);
    return "Chauffage " + label + " · " + days + " jour" + (days > 1 ? "s" : "") + " × " + rate + "\u00A0€ = " + (days * rate) + "\u00A0€";
  }

  /* Piscine & jacuzzi, carte chauffage v1 (maquette piscine-chauffage-v1,
     validée par Jedy le 29/11 à 11 h 06). Données du séjour (stay.pool /
     stay.jacuzzi de action=list : jours, tarif €, offert). 28 °C est une
     règle d'affichage, pas une donnée. Au moins un équipement pris :
     « Chauffage prévu », une ligne par équipement (jours × tarif = total ·
     28 °C) ; l'équipement non pris invite à en parler. Aucun : « Chauffage
     sur demande » + la phrase du HTML (textes validés le 30/11, maquette
     textes-villa-piscine-v1). */
  var HEAT_ASK = "si vous souhaitez l’eau à 28\u00A0°C, ou plus fraîche, il vous suffit de nous en parler.";
  var HEAT_ASK_EN = "if you would like the water at 28\u00A0°C, or cooler, just let us know.";
  function reservedHeat(label, item) {
    if (!item || !(Number(item.days) > 0) || (!(Number(item.rate) > 0) && !item.offert)) return null;
    var days = Number(item.days);
    var rate = Number(item.rate) || 0;
    var when = days + (isEn() ? (days > 1 ? "\u00A0days" : "\u00A0day") : "\u00A0jour" + (days > 1 ? "s" : ""));
    // Offert : même ligne que le cas payant, sans prix et sans le mot « offert »
    // (décision Jedy 30/11 13:05 : jamais « offert » sur la page Piscine).
    var price = item.offert ? when : when + " × " + (isEn() ? euroAmount(rate) + " = " + euroAmount(days * rate) : rate + "\u00A0€ = " + (days * rate) + "\u00A0€");
    return { label: label, text: price + " · 28\u00A0°C" };
  }
  function paintHeating(root) {
    var list = root.querySelector("[data-heating-list]");
    var empty = root.querySelector("[data-heating-empty]");
    var title = root.querySelector("[data-heating-title]");
    var card = root.querySelector("[data-heating]");
    if (!list) return;
    function paint() {
      var snap = window.GuestStay ? window.GuestStay.snapshot() : null;
      var stay = snap && snap.stay;
      var poolName = text("Piscine", "Pool");
      var pool = stay ? reservedHeat(poolName, stay.pool) : null;
      var jacuzzi = stay ? reservedHeat("Jacuzzi", stay.jacuzzi) : null;
      var any = !!(pool || jacuzzi);
      if (title) title.textContent = any ? "Chauffage prévu" : "Chauffage sur demande";
      if (title && isEn()) title.textContent = any ? "Heating booked" : "Heating on request";
      if (card) {
        card.classList.toggle("hv-res", any);
        card.classList.toggle("hv-none", !any);
      }
      if (empty) empty.hidden = any;
      list.hidden = !any;
      list.textContent = "";
      if (!any) return;
      [pool || { label: poolName, ask: true }, jacuzzi || { label: "Jacuzzi", ask: true }].forEach(function (line) {
        var li = document.createElement("li");
        var b = document.createElement("b");
        b.textContent = line.label;
        li.appendChild(b);
        li.appendChild(document.createTextNode(" · " + (line.ask ? text(HEAT_ASK, HEAT_ASK_EN) : line.text)));
        if (line.ask) li.className = "hv-ask";
        list.appendChild(li);
      });
    }
    paint();
    if (window.GuestStay) window.GuestStay.onChange(paint);
  }

  var MONEY_RE = /€|\b(eur|euros?|dhs?|mad)\b/i;
  var MONEY_LABELS = /^(total|supplément|prix|tarif|montant)\b/i;

  // Staff copy of the summary rows: money rows and money parts removed.
  function priceFreeRows(rows) {
    var out = [];
    rows.forEach(function (row) {
      if (MONEY_LABELS.test(row[0]) && (/^\S+$/.test(row[0]) || MONEY_RE.test(row[1]))) return;
      var value = String(row[1]).split(/\s+·\s+/).filter(function (part) { return !MONEY_RE.test(part); }).join(" · ");
      // "Total quads" -> "Quads": staff never read a money word.
      var label = String(row[0]).replace(MONEY_LABELS, "").replace(/^\s+/, "");
      label = label.charAt(0).toUpperCase() + label.slice(1);
      if (value) out.push([label, value]);
    });
    return out;
  }

  /* Services that Apps Script already sends to staff by WhatsApp
     (restauration, menage, piscine, activites): save, post to the Sheet and
     show the confirmation. No guest WhatsApp window, so staff get one message.
     rows = lines SHOWN to the guest (English on English pages); staffRows =
     the French price-free summary sent as details.resume (Sheet, staff
     WhatsApp in Arabic / French). Never the shown rows (01/12). */
  function sendAutoService(root, record, rows, staffRows, sousType, destinataire, view) {
    record.token = newToken();
    submitRequest(record);
    sendToVilla(root, sheetPayload(record, record.token, sousType, destinataire, staffRows));
    showServiceReceived(root, rows, view);
  }

  // Same rule with the guest's WhatsApp to a provider: staffRows (French) to the Sheet, rows shown.
  function dispatchService(root, record, rows, staffRows, sousType, destinataire, number, viaVilla, view) {
    record.token = newToken();
    var message = withStaffConfirm(record.fields.message, record.id, record.token);
    record.fields.message = message;
    submitRequest(record);
    sendWithGuestWhatsApp(root, viaVilla ? villaWhatsApp(message) : requestWhatsApp(number, message), sheetPayload(record, record.token, sousType, destinataire, staffRows), rows, view);
  }

  /* Child tariffs (Restauration). Brackets: under 4 free, 4 to 11 half price,
     12 and over adult price.
     Breakfast: price per person, so total = unit × (adults + 12+) + unit / 2 × (4–11).
     Lunch / dinner: price per plate. Rule (Jedy 29/11 10:25): plates go to
     the adults first (full price), then to children aged 4 to 11 (half price),
     then to children under 4 (free); plates beyond the number of guests stay
     full price. Full price goes on the dearest plates, the reductions on the
     cheapest ones (mixed prices).
     The early-breakfast table supplement is added on top. */
  /* Guests: 3 counters (2026-11-27) — Adultes (and 12+), 4–11 ans −50 %,
     moins de 4 ans offert. No age entry any more (exact ages come from the
     passports). Breakfast extras: Coupe de fruits frais (per table),
     Œufs au khlii (viande séchée) (per person), prices in meal-prices.js. */
  function mealQuote(kind, prices, dishes, people, supplement, extras) {
    var kids = people.kids || {};
    var free = Number(kids.moins_4) || 0;
    var half = Number(kids.de_4_a_11) || 0;
    var full = (Number(people.adults) || 0) + (Number(kids.plus_12) || 0);
    var plates = [];
    if (kind === "breakfast") {
      for (var i = 0; i < full + half + free; i++) plates.push({ unit: prices.breakfast, label: "" });
    } else {
      var table = kind === "dinner" ? prices.dinner : prices.lunch;
      dishes.forEach(function (item) {
        for (var n = 0; n < item.count; n++) plates.push({ unit: Number(table[item.cat]) || 0, label: item.label });
      });
      plates.sort(function (a, b) { return b.unit - a.unit; });
    }
    // Rate per plate: adults, then 4–11, then under 4, extra plates full
    // price; sorted dearest rate first so full price meets the dearest plates.
    var rates = plates.map(function (plate, index) {
      return index < full ? 1 : (index < full + half ? 0.5 : (index < full + half + free ? 0 : 1));
    }).sort(function (a, b) { return b - a; });
    var sums = {};
    var groups = [];
    var total = 0;
    plates.forEach(function (plate, index) {
      var rate = rates[index];
      var amount = Math.round(plate.unit * rate * 100) / 100;
      total += amount;
      if (plate.label) sums[plate.label] = (sums[plate.label] || 0) + amount;
      var last = groups[groups.length - 1];
      if (last && last.rate === rate && last.amount === amount) last.count++;
      else groups.push({ rate: rate, amount: amount, count: 1 });
    });
    var extra = Number(supplement) || 0;
    var x = extras || {};
    var xp = (prices && prices.breakfastExtras) || { fruitBowl: 15, tajineEgg: 5 };
    var fruit = kind === "breakfast" && x.fruit_bowl ? Number(xp.fruitBowl) || 0 : 0;
    var tajine = kind === "breakfast" ? (Number(x.tajine_eggs) || 0) * (Number(xp.tajineEgg) || 0) : 0;
    total = Math.round((total + extra + fruit + tajine) * 100) / 100;
    return { total: total, sums: sums, groups: groups, supplement: extra, fruit: fruit, tajine: tajine, tajineCount: kind === "breakfast" ? Number(x.tajine_eggs) || 0 : 0, plates: plates.length };
  }

  function euroAmount(amount) {
    var n = Math.round(Number(amount) * 100) / 100;
    if (isEn()) return "€" + (n % 1 === 0 ? String(n) : n.toFixed(2)); // « €7.50 » (Jedy 01/12)
    var shown = n % 1 === 0 ? String(n) : n.toFixed(2).replace(".", ",");
    return shown + "\u00A0€";
  }
  // Prix en € écrit pour la feuille / le personnel : toujours au format français.
  function euroAmountFr(amount) {
    var n = Math.round(Number(amount) * 100) / 100;
    var shown = n % 1 === 0 ? String(n) : n.toFixed(2).replace(".", ",");
    return shown + "\u00A0€";
  }

  function bindMeals(root) {
    var form = root.querySelector("[data-meal-form]");
    if (!form || !window.MEAL_PRICES) return;
    var prices = window.MEAL_PRICES;
    var error = form.querySelector("[data-errors]");
    var names = { breakfast: "Petit-déjeuner", lunch: "Déjeuner", dinner: "Dîner" }; // feuille, personnel
    var namesShown = isEn() ? { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner" } : names;
    var windows = { breakfast: [7 * 60, 11 * 60 + 30], lunch: [12 * 60, 15 * 60 + 30], dinner: [19 * 60, 21 * 60] };
    var maxCount = 16;
    var MAX_SALADS = 2;
    function paintSaladLimit() {
      var full = form.querySelectorAll("[data-salad][aria-pressed='true']").length >= MAX_SALADS;
      form.querySelectorAll("[data-salad]").forEach(function (button) {
        var blocked = full && button.getAttribute("aria-pressed") !== "true";
        if (blocked) button.setAttribute("aria-disabled", "true");
        else button.removeAttribute("aria-disabled");
      });
    }
    var maxKids = 10;
    // Guests prefilled from the booking (adults, 4–11, under 4) until the
    // guest changes a counter (opening « Modifier » alone does not lock them).
    // Before the stay answer (slow staging / preview), without a stay link, or
    // when the booking has no adults: 2 adults (+ the booking's children if
    // known), shown closed like the real values, replaced by the booking
    // numbers as soon as they arrive (Jedy 29/11 07:49).
    var guestsTouched = false;
    var guestsFrom = "";
    var guestsOpen = false;
    var noEggsOk = false;

    var euro = euroAmount;
    function personWord(n) {
      if (isEn()) return n + (n > 1 ? " guests" : " guest");
      return n + " personne" + (n > 1 ? "s" : "");
    }
    function mealKind() {
      return form.querySelector("[name='meal']").value;
    }
    function clockLabel(value) {
      var parts = value.split(":");
      var hour = String(Number(parts[0]));
      if (parts[1] === "00") return hour + "\u00A0h";
      return hour + "\u00A0h\u00A0" + parts[1];
    }
    // Heure affichée : « 9 h 30 » / « 9:30 ». clockLabel reste la valeur de la feuille.
    function clockShown(value) {
      return isEn() ? clockEn(value) : clockLabel(value);
    }
    function earlyRule() {
      return prices.earlyBreakfast || { supplementEur: 10, before: "09:00" };
    }
    function supplementEuro() {
      if (mealKind() !== "breakfast") return 0;
      var time = form.querySelector("[name='time']").value;
      var rule = earlyRule();
      if (!time || time >= rule.before) return 0;
      return Number(rule.supplementEur) || 0;
    }
    // Heure proposée par défaut (Jedy, 28/11 21:12) : 9 h 30, 12 h 30, 19 h à
    // l'ouverture et à chaque changement de repas ; l'invité peut en choisir une
    // autre, et son choix est gardé pour ce repas.
    var defaultTimes = { breakfast: "09:30", lunch: "12:30", dinner: "19:00" };
    var pickedTimes = {};
    function fillTimes(kind) {
      var select = form.querySelector("[name='time']");
      var range = windows[kind];
      var rule = earlyRule();
      var html = "<option value=\"\">" + text("Choisir", "Choose") + "</option>";
      for (var t = range[0]; t <= range[1]; t += 30) {
        var h = Math.floor(t / 60);
        var m = t % 60;
        var value = (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
        var label = clockShown(value);
        if (kind === "breakfast" && value < rule.before) label += " · + " + euro(Number(rule.supplementEur) || 0);
        html += "<option value=\"" + value + "\">" + label + "</option>";
      }
      select.innerHTML = html;
      var wanted = pickedTimes[kind] || defaultTimes[kind];
      select.value = select.querySelector("option[value='" + wanted + "']") ? wanted : "";
    }
    function paintHours(kind) {
      var el = form.querySelector("[data-meal-hours]");
      if (!el) return;
      var rule = earlyRule();
      // Anglais : suit les heures visibles des onglets (Jedy 01/12, décision 7).
      if (kind === "breakfast") {
        el.classList.add("meal-hours-split");
        el.innerHTML = isEn()
          ? "<span>Served from 7:00 to 11:30.</span><span>Before " + clockEn(rule.before) + ", a " + euro(Number(rule.supplementEur) || 0) + " supplement applies.</span>"
          : "<span>Servi de 9\u00A0h à 12\u00A0h.</span><span>Avant " + clockLabel(rule.before) + ", un supplément de " + euro(Number(rule.supplementEur) || 0) + " vous sera demandé.</span>";
        return;
      }
      el.classList.remove("meal-hours-split");
      el.textContent = isEn()
        ? (kind === "lunch" ? "Served from 12:00 to 15:30." : "Served from 19:00 to 21:00.")
        : kind === "lunch" ? "Servi de 12\u00A0h à 16\u00A0h." : "Servi de 19\u00A0h à 21\u00A0h.";
    }
    function readDish(dish) {
      var input = dish.querySelector("input[type='hidden']");
      var count = Math.max(0, Math.min(maxCount, Number(input.value) || 0));
      input.value = String(count);
      dish.querySelector("[data-dish-count]").textContent = String(count);
      dish.querySelector("[data-dish-step='-1']").disabled = count <= 0;
      dish.querySelector("[data-dish-step='1']").disabled = count >= maxCount;
      return count;
    }
    function readPeopleCount(name, max) {
      var input = form.querySelector("[name='" + name + "']");
      var count = Math.max(0, Math.min(max, Number(input.value) || 0));
      input.value = String(count);
      form.querySelector("[data-" + name + "-count]").textContent = String(count);
      form.querySelector("[data-people-kind='" + name + "'][data-dir='-1']").disabled = count <= 0;
      form.querySelector("[data-people-kind='" + name + "'][data-dir='1']").disabled = count >= max;
      return count;
    }
    function guestsText(people) {
      if (isEn()) {
        var en = [people.adults + (people.adults > 1 ? " adults" : " adult")];
        if (people.kids.de_4_a_11) en.push(people.kids.de_4_a_11 + (people.kids.de_4_a_11 > 1 ? " children" : " child"));
        if (people.kids.moins_4) en.push(people.kids.moins_4 + (people.kids.moins_4 > 1 ? " babies" : " baby"));
        return en.join(" · ");
      }
      var bits = [people.adults + (people.adults > 1 ? " adultes" : " adulte")];
      if (people.kids.de_4_a_11) bits.push(people.kids.de_4_a_11 + (people.kids.de_4_a_11 > 1 ? " enfants" : " enfant"));
      if (people.kids.moins_4) bits.push(people.kids.moins_4 + (people.kids.moins_4 > 1 ? " bébés" : " bébé"));
      return bits.join(" · ");
    }
    function readPeople() {
      var adults = readPeopleCount("adults", maxCount);
      var k411 = readPeopleCount("kids411", maxKids);
      var k4 = readPeopleCount("kids4", maxKids);
      var kids = { moins_4: k4, de_4_a_11: k411, plus_12: 0 };
      var people = { adults: adults, children: k411 + k4, kids: kids, missing: 0, total: adults + k411 + k4 };
      var summary = form.querySelector("[data-guests-summary]");
      var counters = form.querySelector("[data-guests-counters]");
      var text = form.querySelector("[data-guests-text]");
      var prefilled = summary && summary.hasAttribute("data-prefilled");
      if (summary) summary.hidden = !prefilled;
      if (counters) counters.hidden = prefilled && !guestsOpen;
      if (text) text.textContent = guestsText(people);
      var edit = form.querySelector("[data-guests-edit]");
      if (edit) edit.setAttribute("aria-expanded", guestsOpen ? "true" : "false");
      return people;
    }
    // Prefill from the stay (GuestStay: adults, children_4_11, under_4).
    function prefillGuests(stay) {
      if (guestsTouched) return;
      var booked = !!stay && Number(stay.adults) > 0;
      if (!booked && guestsFrom === "stay") return;
      var k411 = !stay ? 0 : stay.children_4_11 != null ? Number(stay.children_4_11) || 0 : Number(stay.children) || 0;
      var k4 = stay ? Number(stay.under_4) || 0 : 0;
      guestsFrom = booked ? "stay" : "fallback";
      form.querySelector("[name='adults']").value = String(booked ? Number(stay.adults) : 2);
      form.querySelector("[name='kids411']").value = String(k411);
      form.querySelector("[name='kids4']").value = String(k4);
      var summary = form.querySelector("[data-guests-summary]");
      if (summary) summary.setAttribute("data-prefilled", "");
      paintMeal();
    }
    function bfTab(name) {
      form.querySelectorAll("[data-bf-tab]").forEach(function (button) {
        button.setAttribute("aria-selected", button.getAttribute("data-bf-tab") === name ? "true" : "false");
      });
      form.querySelectorAll("[data-bf-panel]").forEach(function (panel) {
        panel.hidden = panel.getAttribute("data-bf-panel") !== name;
      });
    }
    function readExtras(total) {
      var fruit = form.querySelector("[data-extra='fruit_bowl']");
      var input = form.querySelector("[name='extra_tajine']");
      if (!input) return { fruit_bowl: false, tajine_eggs: 0 };
      var n = Math.max(0, Math.min(total, Math.floor(Number(input.value) || 0)));
      input.value = String(n);
      var row = form.querySelector("[data-egg-row='tajine']");
      row.querySelector("[data-extra-count]").textContent = String(n);
      row.querySelector("[data-extra-step='tajine'][data-dir='-1']").disabled = n <= 0;
      row.querySelector("[data-extra-step='tajine'][data-dir='1']").disabled = n >= total;
      var xp = prices.breakfastExtras || { fruitBowl: 15, tajineEgg: 5 };
      form.querySelectorAll("[data-extra-price='fruit_bowl']").forEach(function (el) { el.textContent = euro(xp.fruitBowl); });
      form.querySelectorAll("[data-extra-price='tajine']").forEach(function (el) { el.textContent = euro(xp.tajineEgg); });
      return { fruit_bowl: !!fruit && fruit.getAttribute("aria-pressed") === "true", tajine_eggs: n };
    }
    // One stepper per egg style; at most one egg per guest in total.
    var EGG_STYLES = ["dur", "brouille", "au_plat"];
    function readEggs(total) {
      var counts = {};
      var sum = 0;
      EGG_STYLES.forEach(function (code) {
        var input = form.querySelector("[name='egg_" + code + "']");
        counts[code] = Math.max(0, Math.floor(Number(input.value) || 0));
        sum += counts[code];
      });
      // Fewer guests than eggs: remove eggs from the last style first
      // (Au plat, then Façon tajine, then Dur) so the result is predictable.
      for (var i = EGG_STYLES.length - 1; i >= 0 && sum > total; i--) {
        var cut = Math.min(counts[EGG_STYLES[i]], sum - total);
        counts[EGG_STYLES[i]] -= cut;
        sum -= cut;
      }
      var parts = [];
      var shown = [];
      EGG_STYLES.forEach(function (code) {
        var row = form.querySelector("[data-egg-row='" + code + "']");
        var input = row.querySelector("input[type='hidden']");
        input.value = String(counts[code]);
        row.querySelector("[data-egg-count]").textContent = String(counts[code]);
        row.querySelector("[data-egg='" + code + "'][data-dir='-1']").disabled = counts[code] <= 0;
        row.querySelector("[data-egg='" + code + "'][data-dir='1']").disabled = sum >= total;
        if (counts[code]) parts.push(counts[code] + " " + input.getAttribute("data-label"));
        // Affiché : nom écrit sur la page (« Boiled » en anglais) ; data-label reste pour la feuille.
        var name = row.querySelector(".bf-egg-name");
        if (counts[code]) shown.push(counts[code] + " " + (isEn() && name ? name.textContent.trim() : input.getAttribute("data-label")));
      });
      var hint = form.querySelector("[data-egg-hint]");
      if (hint) hint.textContent = isEn() ? (total ? "1 per guest · " + sum + "/" + total : "1 per guest") : total ? "1 par convive · " + sum + "/" + total : "1 par convive";
      // label: "2 Dur, 1 Façon tajine (tomate & oignon), 1 Au plat" (non-zero styles only).
      return { counts: counts, sum: sum, label: parts.join(", "), shown: shown.join(", ") };
    }
    function paintPrices() {
      var kind = mealKind();
      var table = kind === "dinner" ? prices.dinner : prices.lunch;
      var unit = form.querySelector("[data-unit-price]");
      // Lunch and dinner prices are shown on each dish.
      if (unit) {
        unit.textContent = kind === "breakfast" ? euro(prices.breakfast) + text("\u00A0/\u00A0pers.", "\u00A0/\u00A0person") : "";
        unit.hidden = kind !== "breakfast";
      }
      form.querySelectorAll(".dish").forEach(function (dish) {
        dish.querySelector("[data-meal-price]").textContent = euro(table[dish.getAttribute("data-cat")]);
      });
    }
    function showMeal(kind) {
      form.querySelector("[name='meal']").value = kind;
      form.querySelectorAll("[data-meal]").forEach(function (button) {
        button.setAttribute("aria-selected", button.getAttribute("data-meal") === kind ? "true" : "false");
      });
      form.querySelector("[data-meal-panel='breakfast']").hidden = kind !== "breakfast";
      form.querySelector("[data-meal-panel='menu']").hidden = kind === "breakfast";
      var fouzia = form.querySelector("[data-meal-fouzia]");
      if (fouzia) fouzia.hidden = true;
      fillTimes(kind);
      paintHours(kind);
      paintPrices();
      paintMeal();
    }
    function chosenDishes() {
      var items = [];
      form.querySelectorAll(".dish").forEach(function (dish) {
        var count = readDish(dish);
        if (!count) return;
        items.push({ label: dish.getAttribute("data-label"), cat: dish.getAttribute("data-cat"), count: count });
      });
      return items;
    }
    // Guest-only price line, e.g. "2 × 10 € + 1 enfant × 5 € + 1 enfant offert".
    // fr: version française (fields.bill_label, lu par l'admin), même sur la page anglaise.
    function breakdownText(quote, fr) {
      if (!fr && isEn()) {
        var en = quote.groups.map(function (group) {
          var kid = group.count > 1 ? " children" : " child";
          if (group.rate === 0) return group.count + kid + " free";
          if (group.rate < 1) return group.count + kid + " × " + euro(group.amount);
          return group.count + " × " + euro(group.amount);
        });
        if (quote.supplement) en.push("supplement " + euro(quote.supplement));
        if (quote.fruit) en.push("fruit platter " + euro(quote.fruit));
        if (quote.tajine) en.push(quote.tajineCount + " khlii egg" + (quote.tajineCount > 1 ? "s" : "") + " × " + euro(quote.tajine / quote.tajineCount));
        return en.join(" + ");
      }
      var bits = quote.groups.map(function (group) {
        var kid = group.count > 1 ? " enfants" : " enfant";
        if (group.rate === 0) return group.count + kid + (group.count > 1 ? " offerts" : " offert");
        if (group.rate < 1) return group.count + kid + " × " + euroAmountFr(group.amount);
        return group.count + " × " + euroAmountFr(group.amount);
      });
      if (quote.supplement) bits.push("supplément " + euroAmountFr(quote.supplement));
      if (quote.fruit) bits.push("coupe de fruits " + euroAmountFr(quote.fruit));
      if (quote.tajine) bits.push(quote.tajineCount + " œuf" + (quote.tajineCount > 1 ? "s" : "") + " au khlii × " + euroAmountFr(quote.tajine / quote.tajineCount));
      return bits.join(" + ");
    }
    function paintMeal() {
      var kind = mealKind();
      var people = readPeople();
      var eggs = readEggs(people.total);
      var dishes = kind === "breakfast" ? [] : chosenDishes();
      var extras = readExtras(people.total);
      var quote = mealQuote(kind, prices, dishes, people, supplementEuro(), extras);
      var totalLine = form.querySelector("[data-meal-total]");
      if (totalLine) totalLine.textContent = text("Total estimé · ", "Estimated total · ") + euro(quote.total);
      var line = form.querySelector("[data-meal-breakdown]");
      var shown = quote.plates ? breakdownText(quote) : "";
      if (line) {
        line.hidden = !shown || !(people.children || quote.fruit || quote.tajine);
        line.textContent = shown;
      }
      quote.extras = extras;
      quote.people = people;
      quote.eggs = eggs;
      quote.dishes = dishes;
      quote.bill = quote.plates ? breakdownText(quote, true) : "";
      return quote;
    }
    form.querySelector("[name='date']").min = tomorrowISO();
    form.querySelector("[name='date']").setAttribute("data-date-floor", tomorrowISO());
    form.querySelectorAll(".care-cat").forEach(function (item) {
      item.addEventListener("toggle", function () {
        if (!item.open) return;
        form.querySelectorAll(".care-cat").forEach(function (other) {
          if (other !== item) other.open = false;
        });
      });
    });
    form.addEventListener("click", function (event) {
      var tab = event.target.closest("[data-meal]");
      if (tab) showMeal(tab.getAttribute("data-meal"));
      var salad = event.target.closest("[data-salad]");
      if (salad) {
        // Salads at lunch and dinner: 2 to choose out of 3 (Jedy 29/11).
        var on = salad.getAttribute("aria-pressed") === "true";
        if (on || form.querySelectorAll("[data-salad][aria-pressed='true']").length < MAX_SALADS) {
          salad.setAttribute("aria-pressed", on ? "false" : "true");
        }
        paintSaladLimit();
      }
      var egg = event.target.closest("[data-egg]");
      if (egg) {
        var eggInput = form.querySelector("[name='egg_" + egg.getAttribute("data-egg") + "']");
        eggInput.value = String(Number(eggInput.value) + Number(egg.getAttribute("data-dir")));
        showError(error, "");
      }
      var kid = null;
      var bft = event.target.closest("[data-bf-tab]");
      if (bft) bfTab(bft.getAttribute("data-bf-tab"));
      var xtra = event.target.closest("[data-extra]");
      if (xtra) xtra.setAttribute("aria-pressed", xtra.getAttribute("aria-pressed") === "true" ? "false" : "true");
      var xstep = event.target.closest("[data-extra-step]");
      if (xstep) {
        var xi = form.querySelector("[name='extra_tajine']");
        xi.value = String(Number(xi.value) + Number(xstep.getAttribute("data-dir")));
      }
      var gedit = event.target.closest("[data-guests-edit]");
      if (gedit) guestsOpen = !guestsOpen;
      var step = event.target.closest("[data-people-kind], [data-dish-step]");
      if (step && step.hasAttribute("data-people-kind")) guestsTouched = true;
      if (step) {
        var dish = step.closest(".dish");
        var input = dish ? dish.querySelector("input[type='hidden']") : form.querySelector("[name='" + step.getAttribute("data-people-kind") + "']");
        input.value = String(Number(input.value) + Number(step.getAttribute("data-dir") || step.getAttribute("data-dish-step")));
        showError(error, "");
      }
      if (egg) noEggsOk = false;
      if (tab || salad || step || kid || egg || xtra || xstep || gedit) paintMeal();
    });
    form.querySelector("[name='time']").addEventListener("change", function () {
      var value = form.querySelector("[name='time']").value;
      if (value) pickedTimes[mealKind()] = value;
      paintMeal();
    });
    var typingTimer = 0;
    function typingField(el) {
      if (!el || !el.tagName) return false;
      var tag = el.tagName;
      return tag === "TEXTAREA" || tag === "SELECT" || (tag === "INPUT" && el.type !== "hidden");
    }
    document.addEventListener("focusin", function (event) {
      if (!form.contains(event.target) || !typingField(event.target)) return;
      window.clearTimeout(typingTimer);
      document.body.classList.add("is-typing");
    });
    document.addEventListener("focusout", function (event) {
      if (!form.contains(event.target) || !typingField(event.target)) return;
      window.clearTimeout(typingTimer);
      typingTimer = window.setTimeout(function () {
        if (!typingField(document.activeElement)) document.body.classList.remove("is-typing");
      }, 160);
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      clearInvalid(form);
      var kind = mealKind();
      var quote = paintMeal();
      var people = quote.people;
      var dishes = quote.dishes;
      var date = form.querySelector("[name='date']").value;
      var time = form.querySelector("[name='time']").value;
      var eggs = quote.eggs;
      if (!date || date < form.querySelector("[name='date']").min) {
        setInvalid(form, "date", true);
        showError(error, text("Les repas se commandent pour le lendemain.", "Meals are ordered for the following day."));
        return;
      }
      if (!time) {
        setInvalid(form, "time", true);
        showError(error, text("Veuillez choisir une heure.", "Please choose a time."));
        return;
      }
      if (kind !== "breakfast" && !dishes.length) {
        showError(error, text("Veuillez choisir au moins un plat.", "Please choose at least one dish."));
        return;
      }
      if (!people.total) {
        showError(error, text("Veuillez indiquer le nombre d’adultes et d’enfants.", "Please enter the number of adults and children."));
        return;
      }
      // Breakfast sent without any egg: open « Vos œufs » once; a second tap
      // on « Envoyer ma demande » sends without eggs.
      if (kind === "breakfast" && !eggs.sum && !noEggsOk) {
        noEggsOk = true;
        bfTab("oeufs");
        showError(error, text("Choisissez vos œufs, ou appuyez à nouveau sur « Envoyer ma demande » pour continuer sans œufs.", "Choose your eggs, or tap “Send my request” again to continue without eggs."));
        var eggBox = form.querySelector("[data-bf-panel='oeufs']");
        if (eggBox && eggBox.scrollIntoView) eggBox.scrollIntoView({ block: "center" });
        return;
      }
      showError(error, "");
      if (!stayReady(error)) return;
      var guest = getGuestFromStay();
      var salads = kind === "breakfast" ? [] : Array.prototype.map.call(form.querySelectorAll("[data-salad][aria-pressed='true']"), function (button) {
        return button.getAttribute("data-salad");
      });
      var allergies = form.querySelector("[name='allergies']").value.trim();
      var breakfast = kind === "breakfast";
      var eggLabel = breakfast ? eggs.label : "";
      var kidRows = [
        ["Enfants 4 à 11 ans", people.kids.de_4_a_11],
        ["Enfants moins de 4 ans", people.kids.moins_4]
      ].filter(function (row) { return row[1] > 0; });
      var extras = breakfast ? quote.extras : { fruit_bowl: false, tajine_eggs: 0 };
      var fields = {
        meal: kind,
        meal_label: names[kind],
        date: date,
        time: time,
        time_label: clockLabel(time),
        eggs: breakfast ? { dur: eggs.counts.dur, brouille: eggs.counts.brouille, au_plat: eggs.counts.au_plat } : null,
        eggs_label: eggLabel,
        salads: salads,
        dishes: dishes,
        people: people.total,
        adults: people.adults,
        children: people.children,
        // 3 counters (the Sheet no longer gets children_ages; old rows are still read).
        enfants_4_11: people.kids.de_4_a_11,
        enfants_moins_4: people.kids.moins_4,
        extras: breakfast ? { fruit_bowl: !!extras.fruit_bowl, tajine_eggs: extras.tajine_eggs || 0 } : null,
        allergies: allergies,
        supplement_dh: quote.supplement || 0,
        bill_label: quote.bill
      };
      // Guest confirmation, with prices (English on the English page, dish
      // and salad names included: catalog-en.js, Jedy 01/12 17:41).
      var en = isEn();
      var kidShown = en ? [["Children aged 4–11", people.kids.de_4_a_11], ["Children under 4", people.kids.moins_4]].filter(function (row) { return row[1] > 0; }) : kidRows;
      var rows = [
        [text("Repas", "Meal"), namesShown[kind]],
        [text("Date", "Date"), formatDate(date)],
        [text("Heure", "Time"), clockShown(time)]
      ];
      if (breakfast) rows.push([text("Œufs", "Eggs"), (en ? eggs.shown : eggLabel) || text("Aucun œuf", "No eggs")]);
      rows.push([text("Adultes", "Adults"), String(people.adults)]);
      kidShown.forEach(function (row) { rows.push([row[0], String(row[1])]); });
      if (salads.length) rows.push([text("Salades", "Salads"), salads.map(function (name) { return nameShown(name); }).join(", ")]);
      dishes.forEach(function (item) {
        rows.push([nameShown(item.label), item.count + " · " + euro(quote.sums[item.label] || 0)]);
      });
      if (quote.supplement) rows.push(en ? ["Supplement", "Breakfast before " + clockEn(earlyRule().before) + ": " + euro(quote.supplement)] : ["Supplément", "Petit-déjeuner avant " + clockLabel(earlyRule().before) + " : " + euro(quote.supplement)]);
      if (quote.fruit) rows.push(en ? ["Fresh fruit platter", "for the table · " + euro(quote.fruit)] : ["Coupe de fruits frais", "pour la table · " + euro(quote.fruit)]);
      if (quote.tajine) rows.push([text("Œufs au khlii (viande séchée)", "Eggs with khlii (dried meat)"), quote.tajineCount + " · " + euro(quote.tajine)]);
      rows.push(["Total", personWord(people.total) + " · " + euro(quote.total)]);
      if (allergies) rows.push([text("Allergies ou demandes", "Allergies or requests"), allergies]);
      // Staff summary (Sheet resume, WhatsApp): never a price.
      var staffRows = [
        ["Repas", names[kind]],
        ["Date", formatDateFr(date)],
        ["Heure", fields.time_label]
      ];
      // "Œufs : aucun" is translated by Code.gs to "بدون بيض".
      if (breakfast) staffRows.push(["Œufs", eggLabel || "aucun"]);
      staffRows.push(["Personnes", String(people.total)], ["Adultes", String(people.adults)]);
      kidRows.forEach(function (row) { staffRows.push([row[0], String(row[1])]); });
      // Extras for staff: counts only, never a price (Code.gs translates the labels).
      if (breakfast && extras.fruit_bowl) staffRows.push(["Coupe de fruits frais", "1"]);
      if (breakfast && extras.tajine_eggs) staffRows.push(["Œufs au khlii (viande séchée)", String(extras.tajine_eggs)]);
      if (salads.length) staffRows.push(["Salades", salads.join(", ")]);
      dishes.forEach(function (item) { staffRows.push([item.label, String(item.count)]); });
      if (allergies) staffRows.push(["Allergies ou demandes", allergies]);
      var record = baseRecord("restauration", guest, fields, { price_base: quote.total, supplements: [], total: quote.total, blocked: false });
      sendAutoService(root, record, rows, staffRows, kind, "Fouzia", {
        service: "restauration",
        recap: [["Type", namesShown[kind]], [text("Date", "Date"), shortDateShown(date)], [text("Heure", "Time"), hourShown(time)], [text("Personnes", "Guests"), String(people.total)]],
        total: quote.total
      });
    });
    showMeal("lunch");
    bfTab("inclus");
    // Guests prefilled from the booking, on all three meals (2 adults until it is known).
    var snap0 = window.GuestStay ? window.GuestStay.snapshot() : null;
    prefillGuests(snap0 && snap0.stay);
    if (window.GuestStay) window.GuestStay.onChange(function (snap) { if (snap && snap.stay) prefillGuests(snap.stay); });
  }

  function initServices(root) {
    paintHeating(root);
    bindMeals(root);
    var menage = root.querySelector("[data-menage-form]");
    if (menage) {
      var menageError = menage.querySelector("[data-errors]");
      bindComment(menage);
      prefillTime(menage.querySelector("[name='time']"), "10:00");
      menage.addEventListener("submit", function (event) {
        event.preventDefault();
        clearInvalid(menage);
        var scope = menage.querySelector("input[name='scope']:checked");
        var when = requireWhen(menage);
        if (!scope) {
          showError(menageError, text("Veuillez choisir le périmètre.", "Please choose what to clean."));
          return;
        }
        showError(menageError, when);
        if (when) return;
        if (!stayReady(menageError)) return;
        var guest = getGuestFromStay();
        var label = scope.getAttribute("data-label");
        var fields = {
          scope: scope.value,
          scope_label: label,
          date: menage.querySelector("[name='date']").value,
          time: clock(menage.querySelector("[name='time']").value),
          comment: noteValue(menage)
        };
        // Feuille et personnel : toujours en français (staffRows) ; affichage : rows.
        var frRows = [
          ["Périmètre", label],
          ["Date", formatDateFr(fields.date)],
          ["Heure", fields.time]
        ];
        if (fields.comment) frRows.push(["Note", fields.comment]);
        var shownLabel = isEn() ? scope.closest("label").textContent.trim() : label;
        var rows = isEn() ? [["Area", shownLabel], ["Date", formatDate(fields.date)], ["Time", clockEn(fields.time)]] : frRows;
        if (isEn() && fields.comment) rows.push(["Note", fields.comment]);
        var lines = [
          "Bonjour,",
          "",
          "Je séjourne actuellement à la " + guest.villa + " et souhaiterais un service de ménage.",
          "",
          "Nom : " + staffName(guest),
          "Périmètre : " + label,
          "Date : " + formatDateFr(fields.date),
          "Heure : " + fields.time
        ];
        if (fields.comment) lines.push("Note : " + fields.comment);
        lines.push("", "Merci d’avance.");
        fields.message = lines.join("\n");
        sendAutoService(root, baseRecord("menage", guest, fields, null), rows, priceFreeRows(frRows), scope.value === "chambres" ? "chambres" : "maison", "Nadera", {
          service: "menage",
          recap: [["Type", text("Ménage", "Housekeeping")], [text("Périmètre", "Area"), shownLabel], [text("Date", "Date"), shortDateShown(fields.date)], [text("Heure", "Time"), hourShown(fields.time)]],
          total: null
        });
      });
    }

    var pool = root.querySelector("[data-pool-form]");
    if (pool) {
      var poolError = pool.querySelector("[data-errors]");
      /* Puces (décision Jedy 13/12 11:22) : « Piscine & jacuzzi » (clé piscine,
         envoyée en areas piscine + jacuzzi), « Jardin », « Cheminée » (allumer, gratuit).
         Message arabe sans toucher au script (RAPPORT-GATE, 13/12) : areas garde les
         clés connues (piscine, jacuzzi, jardin) plus « cheminee » ; la ligne
         « Entretien » du résumé ne nomme jamais la cheminée ; une ligne à part
         « Cheminée : Allumer la cheminée / إشعال المدفأة » que le script recopie telle quelle. */
      var POOL_AREAS = { piscine: ["piscine", "jacuzzi"], jardin: ["jardin"], cheminee: ["cheminee"] };
      var STAFF_AREA = { piscine: "Piscine", jacuzzi: "Jacuzzi", jardin: "Jardin" };
      var phrases = { piscine: "de la piscine", jacuzzi: "du jacuzzi", jardin: "du jardin" };
      var FIRE_STAFF = "Allumer la cheminée / \u0625\u0634\u0639\u0627\u0644 \u0627\u0644\u0645\u062F\u0641\u0623\u0629";
      bindComment(pool);
      prefillTime(pool.querySelector("[name='time']"), "10:00");
      var poolChip = pool.querySelector("[data-clean='piscine']");
      if (poolChip && !pool.querySelector("[data-clean][aria-pressed='true']")) poolChip.setAttribute("aria-pressed", "true");
      pool.addEventListener("click", function (event) {
        var chip = event.target.closest("[data-clean]");
        if (!chip) return;
        chip.setAttribute("aria-pressed", chip.getAttribute("aria-pressed") === "true" ? "false" : "true");
      });
      pool.addEventListener("submit", function (event) {
        event.preventDefault();
        clearInvalid(pool);
        var chosen = Array.prototype.slice.call(pool.querySelectorAll("[data-clean][aria-pressed='true']"));
        if (!chosen.length) {
          var picks = pool.querySelector("[data-clean]").closest(".picks");
          if (picks) picks.setAttribute("aria-invalid", "true");
          showError(poolError, text("Veuillez faire au moins un choix.", "Please make at least one choice."));
          return;
        }
        var when = requireWhen(pool);
        showError(poolError, when);
        if (when) return;
        if (!stayReady(poolError)) return;
        var guest = getGuestFromStay();
        var labels = chosen.map(function (chip) { return chip.getAttribute("data-label"); });
        var areas = [];
        chosen.forEach(function (chip) { areas = areas.concat(POOL_AREAS[chip.getAttribute("data-clean")] || []); });
        var fire = areas.indexOf("cheminee") !== -1;
        var cleanAreas = areas.filter(function (a) { return a !== "cheminee"; });
        var staffClean = cleanAreas.map(function (a) { return STAFF_AREA[a]; }).join(", ");
        var spoken = cleanAreas.map(function (a) { return phrases[a]; });
        var wish = (spoken.length ? "un entretien " + joinFr(spoken) : "") + (spoken.length && fire ? ", et " : "") + (fire ? "qu’on allume la cheminée" : "");
        var fields = {
          areas: areas,
          areas_label: labels.join(", "),
          /* Clés des puces cochées (« piscine+jardin+cheminee »). Le script range
             details.scope et le renvoie tel quel dans la liste du séjour : Mes demandes
             l'affiche sur un autre téléphone. Les messages au personnel ne lisent
             scope que pour le ménage (RAPPORT-A2, 13/12). */
          scope: chosen.map(function (chip) { return chip.getAttribute("data-clean"); }).join("+"),
          date: pool.querySelector("[name='date']").value,
          time: clock(pool.querySelector("[name='time']").value),
          comment: noteValue(pool)
        };
        var frRows = [];
        if (staffClean) frRows.push(["Entretien", staffClean]);
        if (fire) frRows.push(["Cheminée", FIRE_STAFF]);
        frRows.push(["Date", formatDateFr(fields.date)], ["Heure", fields.time]);
        if (fields.comment) frRows.push(["Note", fields.comment]);
        var shownLabels = isEn() ? chosen.map(function (chip) { return chip.textContent.trim(); }).join(", ") : labels.join(", ");
        var kindShown = fire && !spoken.length ? text("Allumer la cheminée", "Light the fireplace") : fire ? text("Entretien et cheminée", "Maintenance and fireplace") : text("Entretien", "Maintenance");
        var rows = [[text("Demande", "Request"), shownLabels], [text("Date", "Date"), isEn() ? formatDate(fields.date) : formatDateFr(fields.date)], [text("Heure", "Time"), isEn() ? clockEn(fields.time) : fields.time]];
        if (fields.comment) rows.push(["Note", fields.comment]);
        var lines = [
          "Bonjour,",
          "",
          "Je séjourne actuellement à la " + guest.villa + " et souhaiterais " + wish + ".",
          "",
          "Nom : " + staffName(guest)
        ];
        if (staffClean) lines.push("Entretien : " + staffClean);
        if (fire) lines.push("Cheminée : Allumer la cheminée");
        lines.push("Date : " + formatDateFr(fields.date), "Heure : " + fields.time);
        if (fields.comment) lines.push("Note : " + fields.comment);
        lines.push("", "Merci d’avance.");
        fields.message = lines.join("\n");
        sendAutoService(root, baseRecord("piscine", guest, fields, null), rows, priceFreeRows(frRows), "nettoyage", "Khalid", {
          service: "piscine",
          mark: fire && !spoken.length ? "cheminee" : "",
          recap: [["Type", kindShown], [text("Détail", "Details"), shownLabels], [text("Date", "Date"), shortDateShown(fields.date)], [text("Heure", "Time"), hourShown(fields.time)]],
          total: null
        });
      });
    }

    var activity = root.querySelector("[data-activity-form]");
    if (activity) {
      var activityError = activity.querySelector("[data-errors]");
      // Même règle de la veille que Restauration (Jedy 30/11).
      activity.querySelector("[name='date']").min = tomorrowISO();
      activity.querySelector("[name='date']").setAttribute("data-date-floor", tomorrowISO());
      var mixNoun = { quad: ["quad", "quads"], dromadaire: ["dromadaire", "dromadaires"] };
      bindComment(activity);
      function readCount(name, min, max) {
        var input = activity.querySelector("[name='" + name + "']");
        var count = Math.max(min, Math.min(max, Number(input.value) || min));
        input.value = String(count);
        var figure = activity.querySelector("[data-" + name + "-count]");
        if (figure) figure.textContent = String(count);
        var dec = activity.querySelector('[data-count="' + name + '"][data-dir="-1"]');
        var inc = activity.querySelector('[data-count="' + name + '"][data-dir="1"]');
        if (dec) dec.disabled = count <= min;
        if (inc) inc.disabled = count >= max;
        return count;
      }
      function mixQuote(kind) {
        var lines = [];
        var vehicles = 0;
        var people = 0;
        var total = 0;
        activity.querySelectorAll('[data-mix="' + kind + '"] input[type="hidden"]').forEach(function (input) {
          var count = readCount(input.name, 0, 8);
          var price = Number(input.getAttribute("data-price"));
          var seats = Number(input.getAttribute("data-seats"));
          vehicles += count;
          people += count * seats;
          total += count * price;
          lines.push({
            count: count,
            price: price,
            seats: seats,
            wa: input.getAttribute("data-wa"),
            sum: count * price
          });
        });
        return { lines: lines, vehicles: vehicles, people: people, total: total };
      }
      function paintActivity() {
        var chosen = activity.querySelector("input[name='activity']:checked");
        var kind = chosen ? chosen.value : "";
        activity.querySelectorAll("[data-mix]").forEach(function (block) {
          block.hidden = block.getAttribute("data-mix") !== kind;
        });
        var horse = activity.querySelector("[data-horse-people]");
        if (horse) horse.hidden = kind !== "cheval";
        ["quad1", "quad2", "drom1", "drom2"].forEach(function (name) { readCount(name, 0, 8); });
        var riders = readCount("riders", 1, 6);
        var box = activity.querySelector("[data-price-box]");
        var priced = kind === "quad" || kind === "dromadaire";
        if (!box || !priced) {
          if (box) box.hidden = true;
          if (kind === "cheval") showError(activityError, "");
          return { total: null, riders: riders, lines: [] };
        }
        var quote = mixQuote(kind);
        var used = quote.lines.filter(function (line) { return line.count > 0; });
        box.hidden = !used.length;
        if (used.length) {
          box.querySelector("[data-price-total]").textContent = "Total " + moneyFr(quote.total);
          var line = box.querySelector("[data-price-break]");
          line.hidden = false;
          line.textContent = used.map(function (item) { return item.count + " × " + item.price; }).join(" + ");
        }
        quote.riders = riders;
        if (quote.vehicles) showError(activityError, "");
        return quote;
      }
      activity.addEventListener("click", function (event) {
        var step = event.target.closest("[data-count]");
        if (step) {
          var name = step.getAttribute("data-count");
          var input = activity.querySelector("[name='" + name + "']");
          input.value = String(Number(input.value) + Number(step.getAttribute("data-dir")));
        }
        if (step || event.target.closest("input[name='activity']") || event.target.closest(".pick")) paintActivity();
      });
      activity.addEventListener("change", paintActivity);
      paintActivity();
      activity.addEventListener("submit", function (event) {
        event.preventDefault();
        clearInvalid(activity);
        var chosen = activity.querySelector("input[name='activity']:checked");
        if (!chosen) {
          showError(activityError, text("Veuillez choisir une activité.", "Please choose an activity."));
          return;
        }
        var quote = paintActivity();
        var priced = chosen.value === "quad" || chosen.value === "dromadaire";
        if (priced && !quote.vehicles) {
          showError(activityError, chosen.value === "quad" ? text("Veuillez indiquer au moins un quad.", "Please choose at least one quad.") : text("Veuillez indiquer au moins un dromadaire.", "Please choose at least one camel."));
          return;
        }
        var when = requireWhen(activity, "Les activités se réservent au plus tard la veille : choisissez une date à partir de demain.");
        showError(activityError, when);
        if (when) return;
        if (!stayReady(activityError)) return;
        var guest = getGuestFromStay();
        var fields = {
          activity: chosen.value,
          activity_label: chosen.getAttribute("data-label"),
          duration: chosen.getAttribute("data-duration") || "",
          lines: priced ? quote.lines : [],
          vehicles: priced ? quote.vehicles : "",
          people: priced ? quote.people : "",
          riders: priced ? "" : quote.riders,
          date: activity.querySelector("[name='date']").value,
          time: clock(activity.querySelector("[name='time']").value),
          pickup: guest.villa,
          comment: noteValue(activity)
        };
        // Lignes françaises (feuille, personnel : data-label, data-wa) ; affichage anglais à part.
        var frRows = [["Activité", fields.activity_label]];
        if (fields.duration) frRows.push(["Durée", fields.duration]);
        if (priced) {
          quote.lines.forEach(function (item) {
            if (item.count) frRows.push([item.wa, item.count + " · " + moneyFr(item.sum)]);
          });
          var noun = mixNoun[chosen.value];
          frRows.push(["Total " + noun[1], quote.vehicles + " " + (quote.vehicles > 1 ? noun[1] : noun[0]) + ", " + quote.people + " " + (quote.people > 1 ? "personnes" : "personne")]);
        } else {
          frRows.push(["Personnes", String(quote.riders)]);
        }
        frRows.push(["Date", formatDateFr(fields.date)], ["Heure", fields.time], ["Départ", guest.villa]);
        if (quote.total != null && quote.vehicles) frRows.push(["Total", moneyFr(quote.total)]);
        if (fields.comment) frRows.push(["Note", fields.comment]);
        var actShown = nameShown(fields.activity_label);
        var durShown = isEn() ? String(fields.duration).replace(/^1 heure$/, "1 hour").replace(/ heures$/, " hours") : fields.duration;
        var rows = frRows;
        if (isEn()) {
          var nounEn = { quad: ["quad", "quads"], dromadaire: ["camel", "camels"] }[chosen.value];
          rows = [["Activity", actShown]];
          if (fields.duration) rows.push(["Duration", durShown]);
          if (priced) {
            quote.lines.forEach(function (item) {
              if (item.count) rows.push([nounEn[1].charAt(0).toUpperCase() + nounEn[1].slice(1) + ", " + item.seats + (item.seats > 1 ? " people" : " person"), item.count + " · " + moneyFr(item.sum)]);
            });
            rows.push(["Total " + nounEn[1], quote.vehicles + " " + (quote.vehicles > 1 ? nounEn[1] : nounEn[0]) + ", " + quote.people + " " + (quote.people > 1 ? "people" : "person")]);
          } else {
            rows.push(["Guests", String(quote.riders)]);
          }
          rows.push(["Date", formatDate(fields.date)], ["Time", clockEn(fields.time)], ["Pickup", guest.villa]);
          if (quote.total != null && quote.vehicles) rows.push(["Total", moneyFr(quote.total)]);
          if (fields.comment) rows.push(["Note", fields.comment]);
        }
        var lines = [
          "Bonjour,",
          "",
          "Je séjourne actuellement à la " + guest.villa + " et souhaiterais réserver " + chosen.getAttribute("data-sentence") + ".",
          "",
          "Nom : " + staffName(guest),
          "Activité : " + fields.activity_label
        ];
        if (fields.duration) lines.push("Durée : " + fields.duration);
        if (priced) {
          quote.lines.forEach(function (item) {
            if (item.count) lines.push(item.wa + " : " + item.count + " · " + moneyFr(item.sum));
          });
          var word = mixNoun[chosen.value];
          lines.push("Total " + word[1] + " : " + quote.vehicles + " " + (quote.vehicles > 1 ? word[1] : word[0]) + ", " + quote.people + " " + (quote.people > 1 ? "personnes" : "personne"));
          lines.push("Total : " + moneyFr(quote.total));
        } else {
          lines.push("Personnes : " + quote.riders);
        }
        lines.push(
          "Date : " + formatDateFr(fields.date),
          "Heure : " + fields.time,
          "Départ : " + guest.villa
        );
        if (fields.comment) lines.push("Note : " + fields.comment);
        if (!priced) lines.push("", "Pourriez-vous m’indiquer le tarif ?");
        lines.push("", "Merci d’avance.");
        fields.message = lines.join("\n");
        var price = !priced || !quote.vehicles ? null : { price_base: quote.total, supplements: [], total: quote.total, blocked: false };
        sendAutoService(root, baseRecord("activites", guest, fields, price), rows, priceFreeRows(frRows), chosen.value, "Khalid", {
          service: "activites",
          recap: [["Type", actShown + (fields.duration ? ", " + durShown : "")], [text("Date", "Date"), shortDateShown(fields.date)], [text("Heure", "Time"), hourShown(fields.time)], [text("Personnes", "Guests"), String(priced ? quote.people : quote.riders)]],
          total: price ? madToEuro(quote.total) : null
        });
      });
    }

    var massage = root.querySelector("[data-massage-form]");
    if (massage) {
      var massageError = massage.querySelector("[data-errors]");
      bindComment(massage);
      massage.querySelectorAll(".care-cat").forEach(function (item) {
        item.addEventListener("toggle", function () {
          if (!item.open) return;
          massage.querySelectorAll(".care-cat").forEach(function (other) {
            if (other !== item) other.open = false;
          });
        });
      });
      function soinItems() {
        return Array.prototype.slice.call(massage.querySelectorAll(".soin"));
      }
      function soinChosen(item) {
        return item.querySelector(".soin-pick").getAttribute("aria-pressed") === "true";
      }
      function soinDetail(item) {
        return {
          id: item.getAttribute("data-soin"),
          category: item.closest(".care-cat").getAttribute("data-category"),
          label: item.getAttribute("data-label"),
          minutes: item.getAttribute("data-minutes") || "",
          people: Number(item.querySelector("input[type='hidden']").value),
          price: Number(item.getAttribute("data-price"))
        };
      }
      // Nom du soin pour l'affichage (anglais du catalogue sur la page anglaise, comme
      // Mes demandes) ; item.label (data-label) reste la valeur envoyée.
      function soinShown(item) {
        return nameShown(item.label);
      }
      function soinLine(item) {
        var name = item.minutes ? item.label + " · " + item.minutes : item.label;
        return name + " × " + item.people + " · " + moneyFr(item.price * item.people);
      }
      function paintMassage() {
        var total = 0;
        var any = false;
        soinItems().forEach(function (item) {
          var input = item.querySelector("input[type='hidden']");
          var count = Math.max(1, Math.min(8, Number(input.value) || 1));
          input.value = String(count);
          item.querySelector("[data-soin-count]").textContent = String(count);
          var dec = item.querySelector('[data-soin-step="-1"]');
          var inc = item.querySelector('[data-soin-step="1"]');
          if (dec) dec.disabled = count <= 1;
          if (inc) inc.disabled = count >= 8;
          if (soinChosen(item)) {
            any = true;
            total += Number(item.getAttribute("data-price")) * count;
          }
        });
        massage.querySelectorAll(".care-cat").forEach(function (cat) {
          var n = cat.querySelectorAll(".soin-pick[aria-pressed='true']").length;
          var badge = cat.querySelector("[data-care-count]");
          var live = cat.querySelector("[data-care-live]");
          if (badge) {
            badge.hidden = n === 0;
            badge.textContent = String(n);
          }
          if (live) live.textContent = n ? (isEn() ? (n > 1 ? n + " treatments selected" : "1 treatment selected") : n > 1 ? n + " soins sélectionnés" : "1 soin sélectionné") : "";
        });
        var box = massage.querySelector("[data-price-box]");
        if (box) {
          box.hidden = !any;
          if (any) {
            box.querySelector("[data-price-total]").textContent = "Total " + moneyFr(total);
            box.querySelector("[data-price-break]").hidden = true;
          }
        }
        return any ? total : null;
      }
      massage.addEventListener("click", function (event) {
        var pick = event.target.closest(".soin-pick");
        if (pick) {
          var on = pick.getAttribute("aria-pressed") === "true";
          pick.setAttribute("aria-pressed", on ? "false" : "true");
        }
        var step = event.target.closest("[data-soin-step]");
        if (step) {
          var item = step.closest(".soin");
          var input = item.querySelector("input[type='hidden']");
          input.value = String(Number(input.value) + Number(step.getAttribute("data-soin-step")));
        }
        if (pick || step) paintMassage();
      });
      paintMassage();
      massage.addEventListener("submit", function (event) {
        event.preventDefault();
        clearInvalid(massage);
        var groups = [];
        massage.querySelectorAll(".care-cat").forEach(function (cat) {
          var items = Array.prototype.filter.call(cat.querySelectorAll(".soin"), soinChosen).map(soinDetail);
          if (items.length) groups.push({ name: cat.getAttribute("data-category"), items: items });
        });
        var details = groups.reduce(function (all, group) { return all.concat(group.items); }, []);
        if (!details.length) {
          showError(massageError, text("Veuillez choisir au moins un soin.", "Please choose at least one treatment."));
          return;
        }
        var when = requireWhen(massage);
        showError(massageError, when);
        if (when) return;
        if (!stayReady(massageError)) return;
        var guest = getGuestFromStay();
        var total = paintMassage();
        var fields = {
          soins: details,
          date: massage.querySelector("[name='date']").value,
          time: clock(massage.querySelector("[name='time']").value),
          comment: noteValue(massage)
        };
        // Lignes françaises pour la feuille (data-label) ; affichage anglais à part (01/12).
        var frRows = [];
        var rows = [];
        groups.forEach(function (group) {
          group.items.forEach(function (item) {
            var meta = item.minutes ? item.minutes + " · " : "";
            frRows.push([item.label, meta + item.people + " pers. · " + moneyFr(item.price * item.people)]);
            rows.push([soinShown(item), meta + item.people + text(" pers. · ", item.people > 1 ? " guests · " : " guest · ") + moneyFr(item.price * item.people)]);
          });
        });
        frRows.push(["Date", formatDateFr(fields.date)], ["Heure", fields.time], ["Total", moneyFr(total)]);
        rows.push([text("Date", "Date"), formatDate(fields.date)], [text("Heure", "Time"), isEn() ? clockEn(fields.time) : fields.time], ["Total", moneyFr(total)]);
        if (fields.comment) {
          frRows.push(["Note", fields.comment]);
          rows.push(["Note", fields.comment]);
        }
        var lines = [
          "Bonjour,",
          "",
          "Je séjourne actuellement à la " + guest.villa + " et souhaiterais réserver " + (details.length > 1 ? "les soins suivants." : "le soin suivant."),
          "",
          "Nom : " + staffName(guest),
          ""
        ];
        groups.forEach(function (group, index) {
          if (index) lines.push("");
          lines.push(group.name);
          group.items.forEach(function (item) { lines.push(soinLine(item)); });
        });
        lines.push(
          "",
          "Date : " + formatDateFr(fields.date),
          "Heure : " + fields.time
        );
        if (fields.comment) lines.push("Note : " + fields.comment);
        lines.push("Total : " + moneyFr(total), "", "Merci d’avance.");
        fields.message = lines.join("\n");
        dispatchService(root, baseRecord("massage", guest, fields, { price_base: total, supplements: [], total: total, blocked: false }), rows, frRows, details.map(function (item) { return item.id; }).join("+"), "Massages & soins", RECIPIENTS.massages, false, {
          service: "massage",
          recap: [
            ["Type", details.map(function (item) { return item.minutes ? soinShown(item) + ", " + item.minutes : soinShown(item); }).join(" · ")],
            [text("Date", "Date"), shortDateShown(fields.date)],
            [text("Heure", "Time"), hourShown(fields.time)],
            [text("Personnes", "Guests"), String(Math.max.apply(null, details.map(function (item) { return item.people; })))]
          ],
          total: madToEuro(total)
        });
      });
    }
  }

  /* Date fields bounded to the stay (Jedy 29/11 07:52 and 14:30): every
     date field opens on the arrival date and only arrival → departure
     (inclusive) can be chosen. The existing floor stays (today, or tomorrow
     for meals): min = max(floor, arrival), max = departure. Prefill only an
     empty field (or one still holding our own prefill). Checked again at
     submit, before the form's own handler. No stay known: unchanged. */
  function stayRange() {
    var stay = currentStay();
    // Démo : le séjour d'exemple de l'accueil (12 → 19 décembre), comme un vrai séjour,
    // tant qu'aujourd'hui en fait partie (sinon, comme sans séjour).
    var sample = !stay && window.VZDemo && window.VZDemo.stay();
    if (sample && todayISO() >= sample.arrival && todayISO() <= sample.departure) stay = sample;
    if (!stay) return null;
    var a = String(stay.arrival || "").slice(0, 10), d = String(stay.departure || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a) || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d < a) return null;
    return { arrival: a, departure: d };
  }
  function dateFloor(input) {
    return input.getAttribute("data-date-floor") || todayISO();
  }
  function boundStayDates(root) {
    var range = stayRange();
    if (!range) return;
    root.querySelectorAll("input[type='date']").forEach(function (input) {
      var floor = dateFloor(input);
      var min = floor > range.arrival ? floor : range.arrival;
      input.min = min;
      input.max = range.departure;
      var mine = input.getAttribute("data-stay-prefill");
      // Never rewrite the field the guest is using (picker open).
      if (document.activeElement === input) return;
      if ((!input.value || (mine && input.value === mine)) && min <= range.departure && input.value !== min) {
        input.value = min;
        input.setAttribute("data-stay-prefill", min);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
  }
  function bindStayDates(root) {
    root.querySelectorAll("input[type='date']").forEach(function (input) {
      // iOS may send only « change » from its picker: both mark the date as the guest's own.
      ["input", "change"].forEach(function (name) {
        input.addEventListener(name, function (event) {
          if (event.isTrusted) input.removeAttribute("data-stay-prefill");
        });
      });
    });
    // Capture phase: runs before the form's own submit handler.
    root.addEventListener("submit", function (event) {
      var form = event.target;
      var range = stayRange();
      if (!range || !form || !form.querySelectorAll) return;
      var bad = Array.prototype.filter.call(form.querySelectorAll("input[type='date']"), function (input) {
        return input.value && (input.value < range.arrival || input.value > range.departure);
      });
      if (!bad.length) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      clearInvalid(form);
      bad.forEach(function (input) { input.setAttribute("aria-invalid", "true"); });
      showError(form.querySelector("[data-errors]"), text(
        "Choisissez une date pendant votre séjour, du " + formatDate(range.arrival) + " au " + formatDate(range.departure) + ".",
        "Please choose a date during your stay, from " + formatDate(range.arrival) + " to " + formatDate(range.departure) + "."));
    }, true);
    boundStayDates(root);
    if (window.GuestStay && window.GuestStay.onChange) window.GuestStay.onChange(function () { boundStayDates(root); });
  }

  function init() {
    var root = document.querySelector("[data-request-page]");
    if (!root) return;
    var transfer = root.querySelector("[data-transfer-form]");
    var rental = root.querySelector("[data-rental-form]");
    var today = todayISO();
    root.querySelectorAll("select[data-time-step]").forEach(fillTimeSelect);
    root.querySelectorAll("input[type='date'], input[type='time'], select[data-time-step]").forEach(function (input) {
      if (input.type === "date") input.min = today;
      paintPicker(input);
      input.addEventListener("input", function () { paintPicker(input); });
      input.addEventListener("change", function () { paintPicker(input); });
      if (input.tagName === "SELECT") return; // a <select> opens natively on click/tap
      // The native field is invisible (opacity 0, covers the whole .field). On a
      // computer, Chrome/Edge open the calendar only from its (invisible) icon:
      // a click anywhere on the field opens it. Touch screens open it natively.
      input.addEventListener("click", function () {
        if (!window.matchMedia || !window.matchMedia("(pointer: fine)").matches) return;
        try { input.showPicker(); } catch (e) {}
      });
    });
    root.querySelectorAll("[data-show]").forEach(function (button) {
      button.addEventListener("click", function () {
        showSegment(root, button.getAttribute("data-show"));
      });
    });
    if (root.querySelector("[data-show]")) showSegment(root, location.hash === "#ville" ? "city" : "airport");

    if (transfer) {
      var errorNode = transfer.querySelector("[data-errors]");
      syncTransfer(transfer);
      transfer.addEventListener("click", function (event) {
        var step = event.target.closest("[data-step]");
        if (step) {
          var name = step.getAttribute("data-step");
          if (name === "passengers" || name === "vehicles") transferTouched = true;
          var input = transfer.querySelector("[name='" + name + "']");
          var dir = Number(step.getAttribute("data-dir"));
          var vehicles = Number(transfer.querySelector("[name='vehicles']").value) || 1;
          var next = input ? Number(input.value) + dir : 0; // « baby » has no input of its own (baby_seats)
          if (name === "passengers") {
            var max = rates.maxPassengers * vehicles;
            if (vehicles === 1 && Number(input.value) >= rates.maxPassengers && dir > 0) {
              var note = transfer.querySelector("[data-vehicle-prompt]");
              if (note) note.hidden = false;
              return;
            }
            next = Math.max(1, Math.min(max, next));
          } else if (name === "vehicles") {
            next = Math.max(1, Math.min(2, next));
            var pax = transfer.querySelector("[name='passengers']");
            if (next === 1 && Number(pax.value) > rates.maxPassengers) pax.value = String(rates.maxPassengers);
          } else if (name === "luggage") {
            next = Math.max(0, Math.min(16, next));
          } else if (name === "baby") {
            var babyFloor = transfer.querySelector("[name='baby_seat']") ? 1 : 0;
            next = Math.max(babyFloor, Math.min(3, (Number(transfer.querySelector("[name='baby_seats']").value) || 0) + dir));
            transfer.querySelector("[name='baby_seats']").value = String(next);
            syncTransfer(transfer);
            return;
          }
          input.value = String(next);
          syncTransfer(transfer);
          return;
        }
        if (event.target.closest("[data-comment-toggle]")) {
          var box = transfer.querySelector("[data-comment]");
          box.hidden = !box.hidden;
        }
      });
      transfer.addEventListener("change", function () { syncTransfer(transfer); });
      transfer.addEventListener("input", function () { syncTransfer(transfer); });
      transfer.addEventListener("submit", function (event) {
        event.preventDefault();
        var message = validateTransfer(transfer);
        showError(errorNode, message);
        if (message) return;
        if (!stayReady(errorNode)) return;
        var data = readTransfer(transfer);
        var rows = transferRows(data);
        var record = baseRecord("transfert", data.guest, data.fields, data.price);
        record.token = newToken();
        data.fields.message = withStaffConfirm(transferMessage(data.guest, data.fields, data.price), record.id, record.token);
        submitRequest(record);
        var villaName = data.guest.villa || "Villa Zen’O";
        sendWithGuestWhatsApp(root, requestWhatsApp(RECIPIENTS.hicham, data.fields.message), sheetPayload(record, record.token, data.fields.trip_type === "departure" ? "départ" : "arrivée", "Hicham", staffTransferRows(data)), rows, {
          service: "transfert",
          recap: [
            ["Type", text("Transfert aéroport", "Airport transfer")],
            [text("Trajet", "Journey"), data.fields.trip_type === "arrival" ? text("Aéroport RAK", "RAK Airport") + " → " + villaName : villaName + " → " + text("Aéroport RAK", "RAK Airport")],
            [text("Date", "Date"), shortDateShown(data.fields.date)],
            [text("Heure", "Time"), hourShown(data.fields.flight_arrival_time || data.fields.pickup_time)],
            [text("Passagers", "Passengers"), String(data.fields.passengers)]
          ],
          total: madToEuro(data.price.total)
        });
      });
    }

    var city = root.querySelector("[data-city-form]");
    if (city) {
      var cityError = city.querySelector("[data-errors]");
      syncCity(city);
      city.addEventListener("click", function (event) {
        var step = event.target.closest("[data-city-step]");
        if (!step) return;
        cityTouched = true;
        var input = city.querySelector("[name='passengers']");
        input.value = String(Number(input.value) + Number(step.getAttribute("data-city-step")));
        syncCity(city);
      });
      city.addEventListener("submit", function (event) {
        event.preventDefault();
        var message = validateCity(city);
        showError(cityError, message);
        if (message) return;
        if (!stayReady(cityError)) return;
        var guest = getGuestFromStay();
        var fields = readCity(city);
        var rows = [
          [text("Personnes", "Guests"), String(fields.passengers)],
          [text("Date", "Date"), formatDate(fields.date)],
          [text("Heure de prise en charge", "Pickup time"), isEn() ? clockEn(fields.pickup_time) : fields.pickup_time],
          [text("Destination", "Destination"), fields.destination]
        ];
        var staffRows = [
          ["Personnes", String(fields.passengers)],
          ["Date", formatDateFr(fields.date)],
          ["Heure de prise en charge", fields.pickup_time],
          ["Destination", fields.destination]
        ];
        var record = baseRecord("course", guest, fields, null);
        record.token = newToken();
        fields.message = withStaffConfirm(cityMessage(guest, fields), record.id, record.token);
        submitRequest(record);
        sendWithGuestWhatsApp(root, requestWhatsApp(RECIPIENTS.hicham, fields.message), sheetPayload(record, record.token, "en ville", "Hicham", staffRows), rows, {
          service: "course",
          recap: [["Type", text("Course en ville", "Ride in town")], ["Destination", fields.destination], [text("Date", "Date"), shortDateShown(fields.date)], [text("Heure", "Time"), hourShown(fields.pickup_time)], [text("Personnes", "Passengers"), String(fields.passengers)]],
          total: null
        });
      });
    }

    // Travellers prefilled from the booking (adults + children), like the
    // meals; the guest can still change them. Without a known stay the
    // page defaults stay (3 passengers, 1 person in town).
    var transferTouched = false;
    var cityTouched = false;
    function prefillTravelers(stay) {
      var n = stayTravelers(stay);
      if (!n) return;
      if (transfer && !transferTouched) {
        var pax = Math.min(n, rates.maxPassengers * 2);
        transfer.querySelector("[name='vehicles']").value = pax > rates.maxPassengers ? "2" : "1";
        transfer.querySelector("[name='passengers']").value = String(pax);
        transfer.setAttribute("data-prefilled", String(pax));
        syncTransfer(transfer);
      }
      if (city && !cityTouched) {
        city.querySelector("[name='passengers']").value = String(Math.min(n, 8));
        city.setAttribute("data-prefilled", String(Math.min(n, 8)));
        syncCity(city);
      }
    }
    if ((transfer || city) && window.GuestStay) {
      var travelSnap = window.GuestStay.snapshot();
      if (travelSnap && travelSnap.stay) prefillTravelers(travelSnap.stay);
      window.GuestStay.onChange(function (snap) { if (snap && snap.stay) prefillTravelers(snap.stay); });
    }

    if (rental) {
      var rentalError = rental.querySelector("[data-errors]");
      rental.addEventListener("click", function (event) {
        if (!event.target.closest("[data-comment-toggle]")) return;
        var box = rental.querySelector("[data-comment]");
        box.hidden = !box.hidden;
      });
      rental.addEventListener("submit", function (event) {
        event.preventDefault();
        var message = validateRental(rental);
        showError(rentalError, message);
        if (message) return;
        if (!stayReady(rentalError)) return;
        var guest = getGuestFromStay();
        var fields = readRental(rental);
        var rentalRows = [
          [text("Prise en charge", "Pickup"), formatDate(fields.start_date) + " · " + (isEn() ? clockEn(fields.pickup_time) : fields.pickup_time)],
          [text("Restitution", "Return"), formatDate(fields.end_date) + " · " + (isEn() ? clockEn(fields.return_time) : fields.return_time)],
          [text("Véhicule", "Car"), fields.car_type === "4x4" ? "4×4" : text("Citadine", "City car")],
          [text("Livraison", "Delivery"), fields.delivery === "airport" ? text("À l’aéroport", "At the airport") : text("À la villa", "At the villa")],
          [text("Parcours", "Driving area"), fields.usage === "excursion" ? text("Excursion", "Day trips") : text("À Marrakech", "In Marrakech")]
        ];
        if (fields.comment) rentalRows.push([text("Commentaire", "Note"), fields.comment]);
        var staffRentalRows = [
          ["Prise en charge", formatDateFr(fields.start_date) + " · " + fields.pickup_time],
          ["Restitution", formatDateFr(fields.end_date) + " · " + fields.return_time],
          ["Véhicule", fields.car_type === "4x4" ? "4×4" : "Citadine"],
          ["Livraison", fields.delivery === "airport" ? "À l’aéroport" : "À la villa"],
          ["Parcours", fields.usage === "excursion" ? "Excursion" : "À Marrakech"]
        ];
        if (fields.comment) staffRentalRows.push(["Commentaire", fields.comment]);
        var record = baseRecord("location_voiture", guest, fields, null);
        record.token = newToken();
        fields.message = withStaffConfirm(rentalMessage(guest, fields), record.id, record.token);
        submitRequest(record);
        sendWithGuestWhatsApp(root, requestWhatsApp(RECIPIENTS.massillya, fields.message), sheetPayload(record, record.token, fields.car_type === "4x4" ? "4x4" : "citadine", "Massillya", staffRentalRows), rentalRows, {
          service: "location_voiture",
          recap: [
            ["Type", text("Location de voiture", "Car rental")],
            [text("Véhicule", "Car"), fields.car_type === "4x4" ? "4×4" : text("Citadine", "City car")],
            [text("Prise en charge", "Pickup"), shortDateShown(fields.start_date) + (fields.pickup_time ? ", " + hourShown(fields.pickup_time) : "")],
            [text("Restitution", "Return"), shortDateShown(fields.end_date) + (fields.return_time ? ", " + hourShown(fields.return_time) : "")],
            [text("Livraison", "Delivery"), fields.delivery === "airport" ? text("À l’aéroport", "At the airport") : text("À la villa", "At the villa")]
          ],
          total: null
        });
      });
    }
    initServices(root);
    bindStayDates(root);
    restorePending(root);
    // Back from WhatsApp with the page still alive: nothing to restore later.
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") forgetPending();
    });
    // Page kept in the back-forward cache: the write may have been cut, ask it again (same id).
    window.addEventListener("pageshow", function (event) {
      if (event.persisted && root.vzRetryWrite) root.vzRetryWrite();
    });
  }

  if (window.paintVillaWhatsApp) window.paintVillaWhatsApp(TEST_MODE);

  window.GuestRequests = {
    config: config,
    mealQuote: mealQuote,
    getGuestFromStay: getGuestFromStay,
    quote: quote,
    breakdown: breakdown,
    formatDate: formatDate,
    submitRequest: submitRequest,
    TEST_MODE: TEST_MODE,
    TEST_WHATSAPP: TEST_WHATSAPP,
    RECIPIENTS: RECIPIENTS,
    cityUrl: cityUrl,
    rentalUrl: rentalUrl,
    stayId: stayId,
    stayKey: stayKey,
    currentStay: currentStay,
    refreshStay: refreshStay,
    listDemandes: listDemandes,
    demoItems: demoItems
  };

  /* { items, stay, error } from the shared stay context (one action=list
     per page). error: invalid_link | expired | network kinds. */
  function listDemandes() {
    if (!window.GuestStay || (!stayId() && !(window.GuestStay.pending && window.GuestStay.pending()))) return Promise.resolve({ items: [], stay: null });
    return window.GuestStay.load().then(function (snap) {
      if (snap.state === "ok") return { items: snap.items || [], stay: snap.stay };
      return { items: snap.items || [], stay: snap.stay, error: snap.error ? snap.error.kind : snap.state };
    });
  }

  function gateDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(String(value || ""))) return null;
    var parts = String(value).slice(0, 10).split("-");
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }
  function stayAccess(stay) {
    var demo = "";
    try { demo = new URLSearchParams(window.location.search).get("demo") || ""; } catch (e) {}
    if (demo === "expire") return "expired";
    // Lendemain du départ : même écran de fin que le jour du départ dès 12 h (Jedy 13/12 11:40).
    if (demo === "depart" || demo === "fin") return "ending";
    if (demo === "1") return "open";
    if (!stay || stay.lien_actif === false) return stay && stay.lien_actif === false ? "expired" : "open";
    var depart = gateDate(stay.departure);
    if (!depart) return "open";
    var expire = gateDate(stay.lien_expire_le);
    if (!expire) {
      expire = new Date(depart.getTime());
      expire.setDate(expire.getDate() + 3);
    }
    // Jour et heure de Marrakech, quel que soit le fuseau du téléphone (Jedy 13/12).
    var villa = villaNow();
    var today = villa.day;
    if (today.getTime() > expire.getTime()) return "expired";
    // Jour du départ : accueil normal avant 12 h, écran de fin (tout grisé) à partir de 12 h ;
    // jours suivants jusqu'à l'expiration du lien : même écran de fin (Jedy 13/12 11:40).
    if (today.getTime() === depart.getTime()) return villa.minutes >= 12 * 60 ? "ending" : "open";
    if (today.getTime() > depart.getTime()) return "ending";
    return "open";
  }
  // { day: date de Marrakech à minuit (comme gateDate), minutes: minutes depuis minuit à Marrakech }.
  function villaNow() {
    var now = new Date();
    try {
      var p = {};
      new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Casablanca", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" })
        .formatToParts(now).forEach(function (part) { p[part.type] = part.value; });
      if (!p.year || !p.month || !p.day) throw new Error("tz");
      return { day: new Date(Number(p.year), Number(p.month) - 1, Number(p.day)), minutes: (Number(p.hour) % 24) * 60 + Number(p.minute) };
    } catch (e) {
      // Sans fuseau Intl (rare) : l'heure du téléphone, comme avant.
      return { day: new Date(now.getFullYear(), now.getMonth(), now.getDate()), minutes: now.getHours() * 60 + now.getMinutes() };
    }
  }
  /* Accueil: the welcome card shows the stay of the shared context
     (prenom, arrival, departure). The example card in the HTML stays only
     when the page has no stay link or the link is refused. */
  function welcomeDate(iso) {
    var d = gateDate(iso);
    if (!d) return "";
    var fr = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
    var en = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return d.getDate() + " " + (isEn() ? en : fr)[d.getMonth()] + " " + d.getFullYear();
  }
  function welcomeLong(iso) {
    var d = gateDate(iso);
    if (!d) return "";
    var fr = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
    var en = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return d.getDate() + " " + (isEn() ? en : fr)[d.getMonth()] + " " + d.getFullYear();
  }
  // « 12 → 19 décembre · 7 nuits » ; « 28 décembre → 4 janvier » quand le mois change (maquette accueil-plume).
  function paintPlumeDates(card, times, stay) {
    var a = gateDate(stay.arrival), d = gateDate(stay.departure);
    var months = isEn()
      ? ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
      : ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
    var sameMonth = a.getMonth() === d.getMonth() && a.getFullYear() === d.getFullYear();
    if (times[0]) times[0].textContent = a.getDate() + (sameMonth ? "" : " " + months[a.getMonth()]);
    if (times[1]) times[1].textContent = d.getDate() + " " + months[d.getMonth()];
    var nights = Math.round((d.getTime() - a.getTime()) / 86400000);
    var span = card.querySelector("[data-stay-nights]");
    if (span) span.textContent = nights > 0 ? " · " + nights + (isEn() ? (nights > 1 ? " nights" : " night") : nights > 1 ? " nuits" : " nuit") : "";
  }
  function validWelcome(stay) {
    return !!(stay && gateDate(stay.arrival) && gateDate(stay.departure));
  }
  function paintWelcome(stay) {
    var card = document.querySelector(".stay-card");
    if (!card || !validWelcome(stay)) return false;
    var name = window.VZFields.firstName(stay) || text("Invité", "Guest");
    var title = card.querySelector("h1");
    // Accueil au nouveau design (FR, data-welcome-plume) : « Marhaba, Léa » et « 12 → 19 décembre · 7 nuits ».
    var plume = card.hasAttribute("data-welcome-plume");
    if (title && plume) {
      title.textContent = "Marhaba, " + name;
    } else if (title) {
      title.textContent = "";
      var em = document.createElement("em");
      em.textContent = "Marhaba";
      title.appendChild(em);
      title.appendChild(document.createTextNode(" " + name + ","));
    }
    var badge = card.querySelector(".mini-example");
    if (badge) badge.remove();
    var times = card.querySelectorAll(".stay-range time");
    if (times[0]) { times[0].setAttribute("datetime", String(stay.arrival).slice(0, 10)); times[0].textContent = welcomeDate(stay.arrival); }
    if (times[1]) { times[1].setAttribute("datetime", String(stay.departure).slice(0, 10)); times[1].textContent = welcomeDate(stay.departure); }
    if (plume) paintPlumeDates(card, times, stay);
    card.setAttribute("aria-label", text(
      "Marhaba " + name + ", bienvenue à la Villa Zen’O. Arrivée le " + welcomeLong(stay.arrival) + ", départ le " + welcomeLong(stay.departure) + ".",
      "Marhaba " + name + ", welcome to Villa Zen’O. Arriving " + welcomeLong(stay.arrival) + ", leaving " + welcomeLong(stay.departure) + "."
    ));
    card.removeAttribute("data-loading");
    card.setAttribute("data-stay-ready", "");
    return true;
  }
  var welcomeExample = null;
  // With a stay link (09/12): error or refused link = message under the card
  // (« Réessayer » on an error, VZApi.showError), never the example again.
  function paintWelcomeAlert(snap) {
    var body = document.querySelector(".home-body");
    if (!body) return;
    var node = body.querySelector("[data-stay-alert]");
    if (snap.state !== "error" && snap.state !== "invalid" && snap.state !== "expired") {
      if (node) node.remove();
      return;
    }
    if (!node) {
      node = document.createElement("p");
      node.className = "alert";
      node.setAttribute("role", "alert");
      node.setAttribute("data-stay-alert", "");
      body.insertBefore(node, body.firstChild);
    }
    var gs = window.GuestStay;
    if (snap.state === "error") window.VZApi.showError(node, snap.error, function () { gs.load({ force: true }); });
    else window.VZApi.showError(node, snap.error || { kind: snap.state === "invalid" ? "invalid_link" : "expired" });
  }
  // Paints the welcome card from a snapshot: real stay, or « Chargement de
  // votre séjour… » (data-stay-loading), or an empty card with the message.
  function paintWelcomeState(snap) {
    var card = document.querySelector(".stay-card");
    if (!card) return;
    if (!welcomeExample) welcomeExample = { html: card.innerHTML };
    paintWelcomeAlert(snap);
    var loading = card.querySelector("[data-stay-loading]");
    if (snap.stay && paintWelcome(snap.stay)) { if (loading) loading.hidden = true; return; }
    if (snap.state === "invalid" || snap.state === "expired") {
      card.innerHTML = welcomeExample.html;
      card.removeAttribute("aria-label");
      card.removeAttribute("data-stay-ready");
      loading = card.querySelector("[data-stay-loading]");
    }
    card.setAttribute("data-loading", "");
    if (loading) loading.hidden = snap.state !== "loading";
  }

  /* Écran de fin (Jedy 13/12 13:59) : la flèche du récap « ‹ Mes demandes » devient
     « ‹ Accueil » vers l'accueil de fin (même adresse ?…, donc la démo reste) ; remise
     comme avant si l'écran de fin s'en va. */
  function endBack(on) {
    var back = document.querySelector(".page-recap a.request-back[data-back]");
    if (!back) return;
    if (on && !back.hasAttribute("data-end-href")) {
      back.setAttribute("data-end-href", back.getAttribute("href") || "");
      back.setAttribute("data-end-text", back.textContent);
      back.setAttribute("href", "./" + (location.search || ""));
      back.textContent = text("‹ Accueil", "‹ Home");
    } else if (!on && back.hasAttribute("data-end-href")) {
      back.setAttribute("href", back.getAttribute("data-end-href"));
      back.textContent = back.getAttribute("data-end-text");
      back.removeAttribute("data-end-href");
      back.removeAttribute("data-end-text");
    }
  }

  function applyStayGate() {
    var file = (location.pathname.split("/").pop() || "").toLowerCase();
    function run(state) {
      if (file.indexOf("expire") === 0 || file.indexOf("confirmation") === 0) return;
      // Les pages anglaises ont leur expire.html et leur recap.html (guest/en/) : même dossier.
      if (state === "expired") {
        location.replace("expire.html");
        return;
      }
      if (state !== "closed" && state !== "ending") return;
      document.body.classList.add("is-stay-closed");
      // Jour du départ dès 12 h : mêmes cartes et pages bloquées que « closed », mais les tuiles
      // de l'accueil restent visibles, grisées et inactives, comme Demandes et Accès (barre du bas).
      if (state === "ending") {
        document.body.classList.add("is-stay-ending");
        endBack(true);
        document.querySelectorAll(STAY_OFF).forEach(function (el) {
          el.setAttribute("data-stay-off", "");
          el.setAttribute("aria-disabled", "true");
          el.setAttribute("tabindex", "-1");
        });
      }
      var card = document.createElement("div");
      card.className = "stay-closed-card";
      var note = document.createElement("p");
      note.textContent = text("Votre séjour se termine, merci pour votre visite", "Your stay is coming to an end. Thank you for staying with us");
      var recap = document.createElement("a");
      recap.href = "recap.html" + (location.search || "");
      recap.textContent = text("Voir mon récapitulatif", "View my summary");
      card.appendChild(note);
      card.appendChild(recap);
      var services = document.querySelector(".services");
      if (services && !services.querySelector(".stay-closed-card")) {
        if (state === "ending") services.insertBefore(card, services.firstChild);
        else services.appendChild(card);
      }
      var blocked = ["transfert", "restauration", "menage", "piscine", "activites", "massage", "transfer"];
      var main = document.querySelector("[data-request-page]");
      if (main && blocked.some(function (name) { return file.indexOf(name) === 0; }) && !main.querySelector(".stay-closed-card")) {
        main.insertBefore(card, main.firstChild);
      }
    }
    var demo = "";
    try { demo = new URLSearchParams(window.location.search).get("demo") || ""; } catch (e2) {}
    if (demo) { run(stayAccess(null)); return; }
    var gs = window.GuestStay;
    if (!gs || (!gs.id() && !(gs.pending && gs.pending()))) return;
    gs.onChange(paintWelcomeState);
    var first = gs.snapshot();
    paintWelcomeState(first);
    // Écran de fin du jour du départ : appliqué tout de suite depuis la dernière réponse gardée
    // (sinon l'accueil normal s'affiche ~1 s à chaque page, puis l'écran de fin revient de force),
    // et à 12 h si la page reste ouverte. Les autres états attendent la réponse, comme avant.
    var ending = false;
    function endingCheck(stay) {
      if (ending || !stay || stayAccess(stay) !== "ending") return;
      ending = true;
      run("ending");
    }
    function clearEnding() {
      ending = false;
      document.body.classList.remove("is-stay-closed", "is-stay-ending");
      document.querySelectorAll("[data-stay-off]").forEach(function (el) {
        el.removeAttribute("data-stay-off");
        el.removeAttribute("aria-disabled");
        el.removeAttribute("tabindex");
      });
      document.querySelectorAll(".stay-closed-card").forEach(function (el) { el.remove(); });
      endBack(false);
    }
    endingCheck(first.stay);
    gs.load().then(function (snap) {
      // The script enforces lien_actif / lien_expire_le itself ("expired").
      if (snap.state === "expired") { if (ending) clearEnding(); run("expired"); return; }
      if (snap.state !== "ok") return;
      var state = stayAccess(snap.stay);
      if (state === "ending") { endingCheck(snap.stay); return; }
      if (ending) clearEnding();
      run(state);
      if (state === "open") {
        var later = function () { endingCheck(gs.snapshot().stay); };
        setInterval(later, 30000);
        window.addEventListener("pageshow", later);
        document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") later(); });
      }
    });
  }
  // Grisés à partir de 12 h le jour du départ : tuiles de l'accueil (services, Wi-Fi & TV, Loisirs)
  // et Accueil / Demandes / Accès dans la barre du bas.
  // Contacts, Mehdi, « Voir mon récapitulatif » et la flèche du récap (vers l'accueil) restent actifs.
  // Accueil aussi (Jedy 13/12 13:59) : seuls Contacts et Mehdi restent actifs ; sur le récap,
  // la flèche ramène à l'accueil de fin (endBack).
  var STAY_OFF = "#services .tiles a, .home-cards a, .nav a[data-nav=accueil], .nav a[data-nav=demandes], .nav a[data-nav=acces], .bottom-nav a[data-nav=accueil], .bottom-nav a[data-nav=demandes], .bottom-nav a[data-nav=acces], a.request-back[href^=demandes]";
  document.addEventListener("click", function (event) {
    var off = event.target && event.target.closest ? event.target.closest("[data-stay-off]") : null;
    if (off && document.body.classList.contains("is-stay-ending")) event.preventDefault();
  }, true);

  /* File d'envoi : renvoi au chargement de chaque page du portail (après
     init, qui a pu relancer la demande en cours), au retour du réseau ;
     une demande que la liste du séjour contient déjà sort de la file. */
  function bootOutbox() {
    if (isDemo()) return;
    var gs = window.GuestStay;
    if (gs && gs.onChange) {
      gs.onChange(function (snap) { if (snap && snap.state === "ok") outboxSeen(snap.items); });
      var snap = gs.snapshot && gs.snapshot();
      if (snap && snap.state === "ok") outboxSeen(snap.items);
    }
    window.addEventListener("online", function () { flushOutbox(true); });
    flushOutbox(true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { init(); applyStayGate(); bootOutbox(); });
  } else {
    init();
    applyStayGate();
    bootOutbox();
  }
})();
