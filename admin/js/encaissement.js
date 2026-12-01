/* Encaissement d’un séjour. Français. Séjours réels du Sheet uniquement. */
(function () {
  "use strict";

  var calc = window.AdminCalc;
  var shell = window.AdminShell || { TEST_MODE: true, SCRIPT_URL: "", session: function () { return "test"; } };
  var PAY_KEY = "vz.admin.encaissement";
  // Encaissement v3 (maquette admin/encaisser-v3, validée 29/11 11 h 14):
  // tout en €, « 1 € = 10 MAD », modes Espèces € / Espèces MAD / PayPal,
  // pas d'étape « Confirmer l'encaissement » (Jedy 29/11 14 h 32).
  var MODES = [["eur", "Espèces €"], ["mad", "Espèces MAD"], ["paypal", "PayPal"]];
  var BACK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6"/></svg>';
  var MINUS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/></svg>';
  var PLUS_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>';
  var ICONS = {
    pool: '<path d="M19 5a2 2 0 0 0-2 2v11"/><path d="M9 5a2 2 0 0 0-2 2v11"/><path d="M7 9h10"/><path d="M7 13h10"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    breakfast: '<path d="M10.2 18H4.774a1.5 1.5 0 0 1-1.352-.97 11 11 0 0 1 .132-6.487"/><path d="M18 10.2V4.774a1.5 1.5 0 0 0-.97-1.352 11 11 0 0 0-6.486.132"/><path d="M18 5a4 3 0 0 1 4 3 2 2 0 0 1-2 2 10 10 0 0 0-5.139 1.42"/><path d="M5 18a3 4 0 0 0 3 4 2 2 0 0 0 2-2 10 10 0 0 1 1.42-5.14"/><path d="M8.709 2.554a10 10 0 0 0-6.155 6.155 1.5 1.5 0 0 0 .676 1.626l9.807 5.42a2 2 0 0 0 2.718-2.718l-5.42-9.807a1.5 1.5 0 0 0-1.626-.676"/>',
    dinner: '<path d="M16.5 4.8A7.2 7.2 0 1 0 16.5 19 5.4 5.4 0 0 1 16.5 4.8z"/>',
    tax: '<path d="M6 3.5h12v17l-2-1.2-2 1.2-2-1.2-2 1.2-2-1.2-2 1.2v-17z"/><path d="M9 8h6M9 12h6M9 16h4"/>'
  };
  var state = null;

  function esc(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function query(name) {
    try { return new URLSearchParams(window.location.search).get(name) || ""; } catch (e) { return ""; }
  }
  function readPay() {
    try { return JSON.parse(localStorage.getItem(PAY_KEY) || "{}"); } catch (e) { return {}; }
  }
  function euros(cents) {
    var n = Math.round(Number(cents) || 0);
    if (n % 100 === 0) {
      var whole = String(Math.abs(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
      return (n < 0 ? "−" : "") + whole + "\u00A0€";
    }
    return calc.money(n);
  }
  function paypalCents(due) {
    return Math.round(due * 1.044) + 35;
  }
  function modeLabel(key) {
    var label = "Espèces €";
    MODES.forEach(function (mode) { if (mode[0] === key) label = mode[1]; });
    return label;
  }
  // Older rows say « Espèces DH »: shown as MAD (no « DH » anywhere).
  function modeShown(text) {
    return String(text || "").replace(/\bDHS?\b/gi, "MAD");
  }
  function icon(kind) {
    return '<svg class="pl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[kind] || ICONS.tax) + "</svg>";
  }
  function presetOff(stay, id) {
    if (id === "chauffage_piscine") return !!stay.poolOffert;
    if (id === "chauffage_jacuzzi") return !!stay.jacuzziOffert;
    if (id === "petit_dejeuner") return !!stay.breakfast;
    return false;
  }
  /* offerts (Sheet, same column): « id » = whole line offered, « id:n » =
     n of the line's quantity offered (Offert counter, v3). */
  function savedOffers(saved) {
    var map = {};
    var raw = saved && saved.offerts;
    (Array.isArray(raw) ? raw : String(raw || "").split(",")).forEach(function (part) {
      var bits = String(part || "").replace(/\s+/g, "").split(":");
      if (!bits[0]) return;
      map[bits[0]] = bits.length > 1 && Number(bits[1]) > 0 ? Math.floor(Number(bits[1])) : true;
    });
    return map;
  }
  function hasCounter(line) {
    return line.toggle && line.qty >= 2;
  }
  function billLines(stay, saved) {
    var rows = [];
    var offers = savedOffers(saved);
    function push(row) {
      var listed = offers[row.id];
      var on = saved ? !!listed : (!!listed || presetOff(stay, row.id));
      row.offert = on;
      row.count = 0;
      if (on && hasCounter(row)) row.count = listed === true || !listed ? row.qty : Math.min(row.qty, Math.max(1, listed));
      rows.push(row);
    }
    if (stay.poolDays > 0) {
      push({ id: "chauffage_piscine", kind: "pool", label: "Chauffage piscine", detail: stay.poolDays + "\u00A0j", cents: stay.poolDays * (stay.poolRate || 0), toggle: true, qty: 0 });
    }
    if (stay.jacuzziDays > 0) {
      push({ id: "chauffage_jacuzzi", kind: "flame", label: "Chauffage jacuzzi", detail: stay.jacuzziDays + "\u00A0j", cents: stay.jacuzziDays * (stay.jacuzziRate || 0), toggle: true, qty: 0 });
    }
    (stay.charges || []).forEach(function (charge) {
      var qty = Number(charge.qty) || 0;
      push({ id: charge.id, kind: charge.kind || "dinner", label: charge.label, detail: charge.detail || (qty > 0 ? String(qty) : ""), cents: charge.cents || 0, toggle: true, qty: qty });
    });
    if (stay.source === "Booking" && stay.tax) {
      var people = (stay.adults || 0) + (stay.children || 0);
      rows.push({
        id: "taxe",
        kind: "tax",
        label: "Taxe de séjour",
        detail: "2,50\u00A0€ × " + people + "\u00A0pers. × " + stay.nights + "\u00A0nuits",
        cents: stay.tax,
        offert: false,
        count: 0,
        qty: 0,
        toggle: false
      });
    }
    return rows;
  }
  /* Montant de la ligne = prix unitaire × (quantité − offerts). The unit
     price is the line total / quantity (the demandes carry totals, kids
     and extras included): all offered → 0 €, none → full line. */
  function lineCents(line) {
    if (!line.offert) return line.cents;
    if (!hasCounter(line) || line.count >= line.qty) return 0;
    return Math.round(line.cents * (line.qty - line.count) / line.qty);
  }
  function dueOf(lines) {
    var due = 0;
    lines.forEach(function (line) { due += lineCents(line); });
    return due;
  }
  function offersOf(lines) {
    return lines.filter(function (line) { return line.offert; }).map(function (line) {
      return hasCounter(line) && line.count < line.qty ? line.id + ":" + line.count : line.id;
    });
  }
  function topBack() {
    return '<header class="top-v2"><a class="back" href="sejours.html" aria-label="Retour aux séjours">' + BACK_SVG + "<span>Séjours</span></a><h1>Encaissement</h1></header>";
  }
  // One line at 375 px: « 24–30 nov. 2026 » within a month; across two months
  // (or years) the dates alone, « 25 nov. – 2 déc. », which already fill the line.
  function subtitle(stay) {
    var a = String(stay.arrival || "");
    var d = String(stay.departure || "");
    if (a && d && a.slice(0, 7) !== d.slice(0, 7)) return stay.nom + " · " + calc.dayText(a, false) + " – " + calc.dayText(d, false);
    var year = (d || a).slice(0, 4);
    return stay.nom + " · " + calc.rangeLabel(a, d) + (year ? "\u00A0" + year : "");
  }
  function providerText(stay) {
    var providers = stay.providers;
    if (!providers || !providers.names || !providers.names.length) return "";
    return "Déjà réglé aux prestataires\u00A0: " + providers.names.join(", ") + " — " + euros(providers.cents);
  }
  function offeredText(line) {
    return line.count + " sur " + line.qty + " offert" + (line.count > 1 ? "s" : "");
  }
  function lineHtml(line, paid) {
    var name = line.label + (line.detail && line.toggle ? " · " + line.detail : "");
    var open = line.offert && hasCounter(line);
    var toggle = "";
    if (line.toggle) {
      toggle = '<button type="button" class="tgw" role="switch" aria-checked="' + (line.offert ? "true" : "false") + '" aria-label="Offert : ' + esc(name) + '"'
        + (paid ? ' disabled' : ' data-off="' + esc(line.id) + '"') + "><span>Offert</span><i class=\"tg\" aria-hidden=\"true\"></i></button>";
    }
    var counter = "";
    if (open) {
      counter = paid
        ? '<div class="ofc is-paid"><span class="os">' + esc(offeredText(line)) + "</span></div>"
        : '<div class="ofc" role="group" aria-label="Offerts : ' + esc(name) + '"><span class="ol">Offerts</span>'
          + '<button type="button" data-less="' + esc(line.id) + '" aria-label="Un offert de moins" aria-disabled="' + (line.count <= 1 ? "true" : "false") + '">' + MINUS_SVG + "</button>"
          + '<output aria-live="polite">' + line.count + "</output>"
          + '<button type="button" data-more="' + esc(line.id) + '" aria-label="Un offert de plus" aria-disabled="' + (line.count >= line.qty ? "true" : "false") + '">' + PLUS_SVG + "</button>"
          + '<span class="os">' + esc(offeredText(line)) + "</span></div>";
    }
    var sub = !line.toggle && line.detail ? '<span class="sub">' + esc(line.detail) + "</span>" : "";
    return '<li class="' + (open ? "open" : "") + (line.offert ? " is-offert" : "") + (line.toggle ? "" : " is-tax") + '" data-line="' + esc(line.id) + '">'
      + '<div class="r1">' + icon(line.kind) + '<span class="nm">' + esc(name) + sub + "</span>"
      + toggle + '<span class="amt">' + esc(euros(lineCents(line))) + "</span></div>" + counter + "</li>";
  }
  function paint() {
    var root = document.querySelector("[data-cash]");
    var stay = state.stay;
    var paid = state.paid;
    var due = dueOf(state.lines);
    var lines = state.lines.map(function (line) { return lineHtml(line, !!paid); }).join("");
    var provider = providerText(stay);
    var shown = paid && paid.encaisse_total_eur !== "" && paid.encaisse_total_eur != null && isFinite(Number(paid.encaisse_total_eur))
      ? Math.round(Number(paid.encaisse_total_eur) * 100) : due;
    var amount = euros(shown).replace(/\u00A0€$/, "");
    var figs = '<div class="tot"><span class="t">' + (paid ? "Total réglé" : "Total") + '</span><div class="fig"><strong class="cash-euro" data-total>' + esc(amount) + "<span>€</span></strong></div></div>";
    var paypal = "";
    if (!paid && state.mode === "paypal") {
      paypal = '<p class="fee"><span>PayPal, frais inclus</span><strong data-paypal-total>' + esc(euros(paypalCents(due))) + "</strong></p>"
        + '<p class="note">Frais PayPal à la charge de l’invité · 4,40\u00A0% + 0,35\u00A0€</p>';
    }
    var modes = paid ? "" : '<div class="modes" role="group" aria-label="Mode de paiement">' + MODES.map(function (mode) {
      var on = mode[0] === state.mode;
      return '<button type="button" data-mode="' + mode[0] + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(mode[1]) + "</button>";
    }).join("") + "</div>";
    var action = paid
      ? '<p class="cash-paid"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7.8 12.4 10.6 15.2 16.4 9"/></svg><span>Payé le ' + esc(calc.dayText(paid.encaisse_le, false)) + " · " + esc(modeShown(paid.encaisse_mode)) + "</span></p>"
      : modes + '<button type="button" class="btn" data-pay' + (saving ? ' disabled aria-busy="true"' : "") + ">" + (saving ? "Enregistrement…" : (state.retry ? "Réessayer" : "Marquer comme payé")) + "</button>"
        + '<p class="form-error" data-pay-error role="alert"></p>';
    root.innerHTML = '<header class="top-v2"><a class="back" href="sejour.html?id=' + encodeURIComponent(stay.id) + '" aria-label="Retour à la fiche séjour">' + BACK_SVG + "<span>Fiche séjour</span></a><h1>Encaissement</h1></header>"
      + '<p class="sync" data-sync></p>'
      + '<p class="who"><span>' + esc(subtitle(stay)) + '</span><span class="chip ' + (paid ? "is-paye" : "is-attente") + '">' + (paid ? "Payé" : "En attente") + "</span></p>"
      + '<section class="card" aria-label="À régler à la villa"><p class="lbl">À régler à la villa</p><ul class="bill">' + lines + "</ul>"
      + (provider ? '<p class="cash-done">' + esc(provider) + "</p>" : "")
      + "</section>"
      + '<section class="card sum" aria-label="Total">' + figs + paypal
      + '<p class="rate">Taux appliqué\u00A0: 1\u00A0€ = 10\u00A0MAD</p>'
      + action + "</section>";
    if (state.error) {
      var note = root.querySelector("[data-pay-error]");
      if (note && window.AdminStays && window.AdminStays.showFailure) window.AdminStays.showFailure(note, state.error, state.error.kind === "session" ? null : persist);
    }
    paintStamp();
    fitFigs();
  }
  function fitLine(el, start, min) {
    if (!el || !el.clientWidth) return;
    var size = start;
    el.style.fontSize = size + "px";
    while (size > min && el.scrollWidth > el.clientWidth + 0.5) {
      size -= 0.5;
      el.style.fontSize = size + "px";
    }
  }
  function fitFigs() {
    var root = document.querySelector("[data-cash]");
    if (!root) return;
    root.querySelectorAll(".bill .nm").forEach(function (el) { fitLine(el, 14, 12); });
    root.querySelectorAll(".bill .amt").forEach(function (el) { fitLine(el, 18, 13); });
    fitLine(root.querySelector(".cash-done"), 12, 12);
  }
  // « Marquer comme payé » saves at once (no confirmation step, v3): waits
  // for the script; paid state (local copy, chip, screen) only after
  // ok:true. Failure: message under the button, « Réessayer ».
  var saving = false;
  function persist() {
    if (saving || !state || state.paid) return;
    var due = dueOf(state.lines);
    var amount = state.mode === "paypal" ? paypalCents(due) : due;
    var record = {
      encaisse_total_eur: Math.round(amount) / 100,
      encaisse_mode: modeLabel(state.mode),
      encaisse_le: state.stay.departure,
      offerts: offersOf(state.lines)
    };
    var stays = window.AdminStays;
    if (!stays || !stays.sheet || !stays.post) {
      state.retry = true;
      state.error = { ok: false, kind: "network" };
      paint();
      return;
    }
    saving = true;
    state.error = null;
    paint();
    var copy = Object.assign({}, state.stay, record, { offerts: record.offerts.join(",") });
    stays.post({
      action: "save-stay",
      test: stays.testFlag ? stays.testFlag() : "",
      token: shell.session(),
      stay: stays.sheet(copy)
    }).then(function (result) {
      saving = false;
      if (!result.ok) {
        state.retry = result.kind !== "session";
        state.error = result;
        paint();
        return;
      }
      state.retry = false;
      state.error = null;
      var bag = readPay();
      bag[state.stay.id] = record;
      try { localStorage.setItem(PAY_KEY, JSON.stringify(bag)); } catch (e) {}
      state.paid = record;
      paint();
    });
  }
  function findLine(id) {
    var hit = null;
    state.lines.forEach(function (line) { if (line.id === id) hit = line; });
    return hit;
  }
  function bind(root) {
    root.addEventListener("click", function (event) {
      if (!state || saving) return;
      var off = event.target.closest("[data-off]");
      if (off && !state.paid) {
        var line = findLine(off.getAttribute("data-off"));
        if (!line) return;
        state.touched = true;
        line.offert = !line.offert;
        // On: the counter starts at the whole quantity (6 sur 6 → 0 €).
        line.count = line.offert && hasCounter(line) ? line.qty : 0;
        paint();
        return;
      }
      var step = event.target.closest("[data-less], [data-more]");
      if (step && !state.paid) {
        var target = findLine(step.getAttribute("data-less") || step.getAttribute("data-more"));
        if (!target || !target.offert || step.getAttribute("aria-disabled") === "true") return;
        state.touched = true;
        // 1 ≤ offerts ≤ quantité while Offert is on (0 = switch it off).
        target.count = Math.min(target.qty, Math.max(1, target.count + (step.hasAttribute("data-less") ? -1 : 1)));
        paint();
        return;
      }
      var mode = event.target.closest("[data-mode]");
      if (mode) {
        state.mode = mode.getAttribute("data-mode");
        paint();
        return;
      }
      if (event.target.closest("[data-pay]")) persist();
    });
  }
  /* Meals to pay at the villa (same rule as the guest récap): restauration
     demandes of this stay that are Terminée (Confirmée + 2 h, shared field
     model). total is in euros for restauration. Provider services
     (transfert, activités, massage) are paid to the provider. */
  function withMeals(stay, items) {
    if (!stay || (stay.charges && stay.charges.length) || !items) return stay;
    var fields = window.VZFields;
    // [id, label, cents, quantity (persons), quantity known on every demande]
    var meals = { breakfast: ["petit_dejeuner", "Petit-déjeuner", 0, 0, true], lunch: ["dejeuner", "Déjeuner", 0, 0, true], dinner: ["diner", "Dîner", 0, 0, true] };
    var names = [];
    var providerCents = 0;
    items.forEach(function (item) {
      if (String(item.stay || "") !== String(stay.id)) return;
      var service = String(item.service || "").toLowerCase();
      var details = { date: item.date, time: item.time };
      var status = fields ? fields.shownStatus(item.status, service, details, Date.now()) : item.status;
      if (status !== "Terminée") return;
      if (service === "restauration") {
        // A demande set « Offert » in Demandes is not due (same as the guest
        // récap and Stats): not added to the line.
        if (item.offert === true || String(item.offert).toLowerCase() === "true") return;
        var kind = meals[item.meal] ? item.meal : "lunch";
        meals[kind][2] += Math.round((Number(item.total) || 0) * 100);
        // Quantity (v3, « Petit-déjeuner · 6 »): persons of the demande, as
        // sent by the script (adults + children, or people). Unknown on one
        // demande → no quantity for the line (never invented).
        var persons = (Number(item.adults) || 0) + (Number(item.children) || 0) || Number(item.people) || 0;
        if (persons > 0) meals[kind][3] += persons;
        else meals[kind][4] = false;
      } else if (service === "transfert" || service === "activites" || service === "massage") {
        var name = service === "activites" ? "quad" : service;
        if (names.indexOf(name) < 0) names.push(name);
        providerCents += Math.round((Number(item.total) || 0) * 10);
      }
    });
    stay.charges = ["breakfast", "lunch", "dinner"].filter(function (key) { return meals[key][2] > 0; }).map(function (key) {
      return { id: meals[key][0], kind: key === "lunch" ? "dinner" : key, label: meals[key][1], cents: meals[key][2], qty: meals[key][4] ? meals[key][3] : 0 };
    });
    if (names.length) stay.providers = { names: names, cents: providerCents };
    return stay;
  }
  function start(stay) {
    var root = document.querySelector("[data-cash]");
    if (!stay) {
      root.innerHTML = topBack() + '<p class="empty">Séjour introuvable.</p>';
      return;
    }
    // Paid state from the Sheet (encaisse_le), the local copy only as a fallback.
    var saved = stay.encaisse_le
      ? { encaisse_le: stay.encaisse_le, encaisse_mode: stay.encaisse_mode, encaisse_total_eur: stay.encaisse_total_eur, offerts: stay.offerts || [] }
      : (readPay()[stay.id] || null);
    var mode = state ? state.mode : "eur";
    state = { stay: stay, lines: billLines(stay, saved), mode: mode, paid: saved, touched: false };
    if (!bound) { bind(root); bound = true; }
    paint();
  }
  var bound = false;
  /* Stay + demandes (meals): the cached copies are painted at once, then
     both are read again on EVERY open and on « Actualiser » (one call per
     feed at a time). A fresh answer repaints the bill, unless Mehdi is
     changing it (Offert switch or counter touched, or saving). */
  var sync = { busy: 0, ats: {} };
  function syncAt() {
    var list = Object.keys(sync.ats).map(function (k) { return sync.ats[k]; });
    return list.length ? Math.min.apply(Math, list) : 0;
  }
  function paintStamp() {
    if (shell.paintSync) shell.paintSync(document.querySelector("[data-cash] [data-sync]"), syncAt(), sync.busy > 0);
  }
  function load(id, force) {
    var root = document.querySelector("[data-cash]");
    if (sync.busy) return;
    sync.busy = 2;
    paintStamp();
    var items = null;
    var gotItems = false;
    var doneReq = false;
    var doneStay = false;
    function render() {
      var stay = window.AdminStays.find(id);
      if (!stay) return;
      if (state && (state.touched || saving)) { paintStamp(); return; }
      stay = Object.assign({}, stay);
      if (calc) {
        stay.nights = calc.nights(stay.arrival, stay.departure);
        if (stay.source === "Booking" && calc.bookingTax) stay.tax = calc.bookingTax((stay.adults || 0) + (stay.children || 0), stay.nights);
      }
      start(withMeals(stay, items));
    }
    shell.cachedGet("demandes", "action=demandes", function (data, meta) {
      var final = !(meta && meta.cached && !meta.error);
      if (data && data.ok) { items = data.items || []; gotItems = true; }
      if (meta && meta.at) sync.ats.demandes = meta.at;
      if (final && !doneReq) {
        doneReq = true;
        sync.busy -= 1;
        shell.loadError(meta && meta.error ? meta.result : null, function () { load(id, true); });
      }
      if (gotItems || final) render();
      paintStamp();
    }, { force: !!force });
    window.AdminStays.load(function (meta) {
      var final = !(meta && meta.cached && !meta.error);
      if (meta && meta.at) sync.ats.stays = meta.at;
      if (final && !doneStay) {
        doneStay = true;
        sync.busy -= 1;
        if (!window.AdminStays.find(id) && !state) start(null);
      }
      render();
      paintStamp();
    }, force);
  }
  function boot() {
    var root = document.querySelector("[data-cash]");
    if (!root || document.body.classList.contains("is-locked") || !calc) return;
    var id = query("sejour") || query("id");
    if (!window.AdminStays || !shell.api || !shell.cachedGet) { start(null); return; }
    root.innerHTML = topBack() + '<p class="empty" data-cash-loading>Chargement…</p>';
    root.addEventListener("click", function (event) {
      if (event.target.closest("[data-sync] [data-refresh]")) {
        if (state) state.touched = false;
        load(id, true);
      }
    });
    load(id, false);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
