/* Admin Aujourd'hui v2 (maquette admin/v2, validée le 28/11/2026), trois
   biens. French. Real data only:
   - Villa Zen'O: action=stays (portal stays, names, fiche, encaissement);
   - M avenue, Villa la tour: action=stays-stats (portal:false, no name,
     no link, no encaissement: the source stands in for a name);
   - demandes: action=demandes (« N demandes à confirmer », Zen'O only).
   No hour is shown (the Sheet has none). Amounts are never shown here. */
(function () {
  "use strict";

  var sample = window.AdminSample;
  var shell = window.AdminShell;
  var WEEK = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
  var MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  var MONTHS_FULL = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  var LETTERS = ["L", "M", "M", "J", "V", "S", "D"];
  var NB = " ";
  var DAY_MS = 86400000;
  var FILTER_KEY = "vz.admin.aujourdhui.bien";
  var PAY_KEY = "vz.admin.encaissement";
  // Villa la tour: « Hors saison » when it has no stay at all from 3 weeks
  // before to 3 weeks after the shown week (no season data in the Sheet;
  // a gap between two summer stays never reads as a closure). Question
  // open for Jedy (ADMIN-FONCTIONNEL-A-CODER § 1.5).
  var SEASON_MARGIN_DAYS = 21;

  var BIENS = [
    { key: "zeno", short: "Zen’O", sub: "Villa", long: "Villa Zen’O" },
    { key: "mavenue", short: "M Avenue", sub: "Appart.", long: "M Avenue" },
    { key: "tour", short: "La Tour", sub: "Villa", long: "Villa la Tour" }
  ];
  var BIEN = {};
  BIENS.forEach(function (b, i) { b.order = i; BIEN[b.key] = b; });

  var SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var ICO_DEPART = SVG + '<path d="M10 12h11"/><path d="m17 8 4 4-4 4"/><path d="M10 4.5H5.5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1H10"/></svg>';
  var ICO_ARRIVEE = SVG + '<path d="M3 12h11"/><path d="m10 8 4 4-4 4"/><path d="M14 4.5h4.5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H14"/></svg>';

  function esc(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function isoDay(date) { return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()); }
  function query(name) {
    try { return new URLSearchParams(window.location.search).get(name) || ""; } catch (e) { return ""; }
  }
  // ISO day <-> day number (UTC, no time zone drift).
  function dnum(iso) {
    var p = String(iso || "").slice(0, 10).split("-");
    if (p.length < 3 || !p[2]) return NaN;
    return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / DAY_MS);
  }
  function dateOf(n) { return new Date(n * DAY_MS); }
  function plural(n, one, many) { return n + NB + (n > 1 ? many : one); }

  function bienKey(raw) {
    var s = String(raw || "").toLowerCase();
    if (/zen/.test(s)) return "zeno";
    if (/avenue/.test(s)) return "mavenue";
    if (/tour/.test(s)) return "tour";
    return "";
  }
  // « Booking.com » → « Booking » (maquette), agencies keep their name.
  function shortSource(label) {
    var s = String(label || "").trim();
    if (/booking/i.test(s)) return "Booking";
    if (/airbnb/i.test(s)) return "Airbnb";
    if (!s || /^direct$/i.test(s)) return "Direct";
    return s;
  }
  // Card name for a stay without a guest name (M Avenue, La Tour).
  function stayName(source) {
    var s = shortSource(source);
    if (s === "Airbnb" || s === "Booking") return "Séjour " + s;
    if (s === "Direct") return "Séjour direct";
    return s;
  }
  function firstName(nom) { return String(nom || "").trim().split(/\s+/)[0] || ""; }
  function initialName(nom) {
    var parts = String(nom || "").trim().split(/\s+/);
    return parts.length > 1 ? parts[0] + " " + parts[parts.length - 1].charAt(0) + "." : parts[0] || "";
  }
  // Full name, « Prénom N. », « Prénom », « Marie-C. », then the first
  // name shortened with a full stop: always one line, never an ellipsis.
  function nameVariants(nom) {
    var first = firstName(nom);
    var out = [nom, initialName(nom), first];
    var hy = first.split("-");
    if (hy.length > 1 && hy[1]) out.push(hy[0] + "-" + hy[1].charAt(0) + ".");
    for (var k = first.length - 1; k >= 3; k--) out.push(first.slice(0, k) + ".");
    return out.filter(function (v, i) { return v && out.indexOf(v) === i; });
  }
  function paidLocally(id) {
    try { return !!(JSON.parse(localStorage.getItem(PAY_KEY) || "{}")[id]); } catch (e) { return false; }
  }

  /* One model for the three properties. dep: departure day number, or
     NaN when unknown (Booking « à compléter »: the arrival night only is
     drawn and counted). */
  function zenItems() {
    var stays = window.AdminStays;
    if (!stays) return [];
    var fields = window.VZFields;
    return stays.all().filter(function (stay) {
      return !stay.hidden && stay.arrival && stay.departure && stay.departure > stay.arrival;
    }).map(function (stay) {
      var nom = String(stay.nom || "").trim();
      if (fields && fields.isPlaceholderName && fields.isPlaceholderName(nom)) nom = "";
      var source = shortSource(stays.sourceLabel(stay));
      return {
        bien: "zeno", id: stay.id, arr: dnum(stay.arrival), dep: dnum(stay.departure),
        arrival: stay.arrival, departure: stay.departure,
        nom: nom, name: nom || stayName(source), first: firstName(nom) || source, source: source,
        adults: Number(stay.adults) || 0, children: Number(stay.children) || 0, guests: (Number(stay.adults) || 0) + (Number(stay.children) || 0),
        todo: !!String(stay.a_completer || "").trim(),
        paid: !!stay.encaisse_le || paidLocally(stay.id)
      };
    });
  }
  function otherItems() {
    var stays = window.AdminStays;
    if (!stays || !stays.others) return [];
    return stays.others().filter(function (row) {
      var key = bienKey(row.bien);
      return key && key !== "zeno" && row.arrival && !/annul|cancel/i.test(String(row.statut || ""))
        && !(row.departure && row.departure <= row.arrival);
    }).map(function (row) {
      var source = shortSource(row.source);
      return {
        bien: bienKey(row.bien), id: "", arr: dnum(row.arrival), dep: row.departure ? dnum(row.departure) : NaN,
        arrival: row.arrival, departure: row.departure || "",
        nom: "", name: stayName(row.source), first: source, source: source,
        adults: 0, children: 0, guests: Number(row.guests) || 0,
        todo: !!String(row.a_completer || "").trim(),
        paid: true
      };
    });
  }
  function depEnd(item) { return isFinite(item.dep) ? item.dep : item.arr + 1; }
  function nightsOf(item) { return isFinite(item.dep) ? item.dep - item.arr : 0; }
  function byPriority(a, b) {
    // Villa Zen'O first, then the other properties by name (no hours).
    return BIEN[a.bien].order - BIEN[b.bien].order || String(a.name).localeCompare(String(b.name), "fr");
  }

  /* Texts that must stay on one line (admin rule, 28/11): the first
     variant that fits is kept, never an ellipsis. */
  var fits = [];
  function fit(el, variants) {
    fits = fits.filter(function (f) { return f[0] !== el && document.body.contains(f[0]); });
    fits.push([el, variants]);
    fitOne(el, variants);
  }
  function fitOne(el, variants) {
    for (var i = 0; i < variants.length; i++) {
      el.innerHTML = variants[i];
      if (el.scrollWidth <= el.clientWidth + 0.5) return;
    }
  }
  function refit() {
    fits.forEach(function (f) { if (document.body.contains(f[0])) fitOne(f[0], f[1]); });
    Array.prototype.forEach.call(document.querySelectorAll("[data-gantt]"), fitBars);
  }
  /* Gantt labels: the room of a bar ends where the next bar of the same
     row starts (two stays overlapping, or a half-day bar on iPhone SE):
     first name, shortened first name, initial, then nothing (one line,
     no ellipsis; the full name stays in aria-label). */
  function fitBars(grid) {
    var bars = Array.prototype.slice.call(grid.querySelectorAll(".bar:not(.off)"));
    var range = document.createRange();
    bars.forEach(function (el, i) {
      if (!el.hasAttribute("data-label")) el.setAttribute("data-label", el.textContent);
      var label = el.getAttribute("data-label");
      var r = el.getBoundingClientRect();
      var right = r.right;
      for (var j = i + 1; j < bars.length; j++) {
        var o = bars[j].getBoundingClientRect();
        if (Math.abs(o.top - r.top) < 1 && o.left >= r.left - 0.5 && o.left < right) right = o.left;
      }
      var cs = getComputedStyle(el);
      var room = right - r.left - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      var initial = label.charAt(0);
      var variants = nameVariants(label).concat([initial + ".", initial, ""]);
      for (var k = 0; k < variants.length; k++) {
        el.textContent = variants[k];
        range.selectNodeContents(el);
        if (!variants[k] || range.getBoundingClientRect().width <= room + 0.5) return;
      }
    });
  }

  function nightsText(n) { return plural(n, "nuit", "nuits"); }
  function departDetail(item) {
    return nightsOf(item) ? [nightsText(nightsOf(item)) + " · " + item.source] : [item.source];
  }
  function arriveDetail(item) {
    var n = nightsOf(item);
    if (!n) return [item.source + " · à compléter", item.source];
    var out = [];
    if (item.bien === "zeno" && item.adults && !item.children) out.push(plural(item.adults, "adulte", "adultes") + " · " + nightsText(n));
    if (item.guests) out.push(plural(item.guests, "voyageur", "voyageurs") + " · " + nightsText(n));
    out.push(nightsText(n) + " · " + item.source);
    out.push(nightsText(n));
    return out;
  }

  function card(el, kind, item, loaded) {
    var label = kind === "depart" ? "Départ" : "Arrivée";
    var head = '<div class="hd">' + (kind === "depart" ? ICO_DEPART : ICO_ARRIVEE) + '<span class="label">' + label + "</span></div>";
    el.removeAttribute("aria-busy");
    if (!loaded) {
      el.setAttribute("aria-busy", "true");
      el.innerHTML = head + '<p class="none">Chargement…</p>';
      return;
    }
    if (!item) {
      el.innerHTML = head + '<p class="none">' + (kind === "depart" ? "Aucun départ" : "Aucune arrivée") + "</p>";
      return;
    }
    var action = "";
    // Encaisser / Lien invité: Villa Zen'O only (no portal, no encaissement
    // elsewhere). Encaisser hidden once the stay is marked encaissé.
    if (item.bien === "zeno" && kind === "depart" && !item.paid) action = '<a class="btn" href="encaissement.html?sejour=' + encodeURIComponent(item.id) + '">Encaisser</a>';
    if (item.bien === "zeno" && kind === "arrive") action = '<a class="btn ghost" href="sejour.html?id=' + encodeURIComponent(item.id) + '">Lien invité</a>';
    el.innerHTML = head + '<strong data-name></strong><span class="meta">' + esc(BIEN[item.bien].long) + '</span><span class="meta" data-detail></span>' + action;
    var names = item.nom ? nameVariants(item.nom) : [item.name];
    fit(el.querySelector("[data-name]"), names.map(esc));
    fit(el.querySelector("[data-detail]"), (kind === "depart" ? departDetail(item) : arriveDetail(item)).map(esc));
  }

  function moreLine(el, restArr, restDep) {
    var total = restArr.length + restDep.length;
    el.hidden = total === 0;
    if (!total) { el.innerHTML = ""; return; }
    var icon = restArr.length ? ICO_ARRIVEE : ICO_DEPART;
    el.innerHTML = icon + "<span data-more-text></span>";
    var variants = [];
    if (total === 1) {
      var arr = restArr.length === 1;
      var m = arr ? restArr[0] : restDep[0];
      var head = "<b>" + (arr ? "1 arrivée de plus" : "1 départ de plus") + "</b>";
      var who = m.bien === "zeno" ? (m.nom || m.name) : m.source;
      var detail = m.bien !== "zeno" && arr && m.guests ? plural(m.guests, "voyageur", "voyageurs") : "";
      var b = BIEN[m.bien];
      if (detail) variants.push(head + " · " + esc(b.long) + " · " + esc(who) + " · " + esc(detail));
      variants.push(head + " · " + esc(b.long) + " · " + esc(who));
      if (detail) variants.push(head + " · " + esc(b.short) + " · " + esc(who) + " · " + esc(detail));
      variants.push(head + " · " + esc(b.short) + " · " + esc(who));
      if (m.bien === "zeno" && m.nom) variants.push(head + " · " + esc(b.short) + " · " + esc(m.first));
      variants.push(head + " · " + esc(b.short));
      variants.push(head);
    } else {
      var parts = [];
      if (restArr.length) parts.push(plural(restArr.length, "arrivée", "arrivées"));
      if (restDep.length) parts.push(plural(restDep.length, "départ", "départs"));
      var heads = "<b>" + parts.join(" · ") + " de plus</b>";
      var seen = {};
      var biens = restArr.concat(restDep).sort(byPriority).filter(function (m) {
        if (seen[m.bien]) return false;
        seen[m.bien] = true;
        return true;
      }).map(function (m) { return BIEN[m.bien].short; });
      variants.push(heads + " · " + esc(biens.join(", ")));
      variants.push(heads);
    }
    fit(el.querySelector("[data-more-text]"), variants);
  }

  function mondayOf(n) {
    var wd = (dateOf(n).getUTCDay() + 6) % 7; // 0 = lundi
    return n - wd;
  }
  function weekLabel(w0) {
    var a = dateOf(w0);
    var b = dateOf(w0 + 6);
    if (a.getUTCMonth() === b.getUTCMonth()) return a.getUTCDate() + "–" + b.getUTCDate() + NB + MONTHS[b.getUTCMonth()];
    return a.getUTCDate() + NB + MONTHS[a.getUTCMonth()] + "–" + b.getUTCDate() + NB + MONTHS[b.getUTCMonth()];
  }
  function weekAria(w0) {
    var a = dateOf(w0);
    var b = dateOf(w0 + 6);
    var start = a.getUTCDate() + (a.getUTCMonth() === b.getUTCMonth() ? "" : " " + MONTHS_FULL[a.getUTCMonth()]);
    return "Occupation de la semaine, " + start + " au " + b.getUTCDate() + " " + MONTHS_FULL[b.getUTCMonth()];
  }
  function rangeText(item) {
    var a = dateOf(item.arr);
    var text = a.getUTCDate() + " " + MONTHS_FULL[a.getUTCMonth()];
    if (!isFinite(item.dep)) return "arrivée le " + text + ", départ à compléter";
    var b = dateOf(item.dep);
    return "du " + text + " au " + b.getUTCDate() + " " + MONTHS_FULL[b.getUTCMonth()];
  }
  function overlaps(item, from, to) { return item.arr < to && depEnd(item) > from; }
  // Villa la tour without any stay around the shown week (see above).
  function offSeason(items, w0) {
    return !items.some(function (it) {
      return it.bien === "tour" && overlaps(it, w0 - SEASON_MARGIN_DAYS, w0 + 7 + SEASON_MARGIN_DAYS);
    });
  }

  function paintWeek(root, items, shown, todayNum, w0) {
    var grid = root.querySelector("[data-gantt]");
    var html = "";
    for (var i = 0; i < 7; i++) {
      var d = dateOf(w0 + i);
      var isToday = w0 + i === todayNum;
      html += '<div class="dh' + (isToday ? " t" : "") + '" style="grid-column:' + (2 + 2 * i) + ' / span 2"' + (isToday ? ' aria-current="date"' : "") + '><span aria-hidden="true">' + LETTERS[i] + '</span><b class="num">' + d.getUTCDate() + "</b></div>";
    }
    var closed = offSeason(items, w0);
    var open = [];
    var nights = 0;
    shown.forEach(function (b, idx) {
      var row = idx + 2;
      var mine = items.filter(function (it) { return it.bien === b.key; });
      html += '<div class="lab" style="grid-row:' + row + '">' + esc(b.short) + "<small>" + esc(b.sub) + '</small></div><div class="track" style="grid-row:' + row + '"></div>';
      var inWeek = mine.filter(function (it) { return overlaps(it, w0, w0 + 7); });
      if (b.key === "tour" && closed) {
        html += '<div class="bar off" style="grid-row:' + row + ';grid-column:2 / 16">Hors saison · aucun séjour</div>';
        return;
      }
      open.push(b.key);
      inWeek.sort(function (x, y) { return x.arr - y.arr; }).forEach(function (it) {
        // Afternoon of the arrival → morning of the departure (half days).
        var s = Math.max(0, (it.arr - w0) * 2 + 1);
        var e = Math.min(14, (depEnd(it) - w0) * 2 + 1);
        if (e <= s) return;
        var cls = it.todo ? "bar todo" : (it.bien === "zeno" ? "bar" : "bar air");
        var label = it.bien === "zeno" ? it.first : it.source;
        var name = (it.bien === "zeno" ? (it.nom || it.name) : it.source) + ", " + BIEN[it.bien].long + ", " + rangeText(it) + (it.todo ? ", à compléter" : "");
        var style = "grid-row:" + row + ";grid-column:" + (2 + s) + " / " + (2 + e);
        if (it.bien === "zeno" && it.id) html += '<a class="' + cls + '" style="' + style + '" href="sejour.html?id=' + encodeURIComponent(it.id) + '" aria-label="' + esc(name) + '">' + esc(label) + "</a>";
        else html += '<div class="' + cls + '" style="' + style + '" role="img" aria-label="' + esc(name) + '">' + esc(label) + "</div>";
      });
      // Occupied nights of this property in the week (one per night).
      for (var day = w0; day < w0 + 7; day++) {
        if (mine.some(function (it) { return it.arr <= day && day < depEnd(it); })) nights += 1;
      }
    });
    grid.innerHTML = html;
    fitBars(grid);
    grid.setAttribute("aria-label", weekAria(w0));
    root.querySelector("[data-week-label]").textContent = weekLabel(w0);
    var visible = items.filter(function (it) { return shown.some(function (b) { return b.key === it.bien; }); });
    var arrivals = visible.filter(function (it) { return it.arr >= w0 && it.arr < w0 + 7; }).length;
    var departures = visible.filter(function (it) { return isFinite(it.dep) && it.dep >= w0 && it.dep < w0 + 7; }).length;
    root.querySelector("[data-week-moves]").innerHTML = '<b class="num">' + arrivals + "</b> " + (arrivals > 1 ? "arrivées" : "arrivée") + ' · <b class="num">' + departures + "</b> " + (departures > 1 ? "départs" : "départ");
    // Occupation = occupied nights / (7 × open properties): a property
    // « hors saison » is left out (maquette; question open for Jedy).
    var occ = open.length ? Math.round(nights / (7 * open.length) * 100) + NB + "%" : "—";
    root.querySelector("[data-week-occ]").innerHTML = 'Occupation <b class="num">' + occ + "</b>";
  }

  function boot() {
    var root = document.querySelector("[data-today]");
    if (!root || document.body.classList.contains("is-locked") || !sample || !shell) return;
    var day = sample.today();
    var empty = query("vide") === "1";
    var todayKey = isoDay(day);
    var todayNum = dnum(todayKey);
    var weekOffset = 0;
    var filter = "tous";
    try { filter = sessionStorage.getItem(FILTER_KEY) || "tous"; } catch (e) {}
    if (filter !== "tous" && !BIEN[filter]) filter = "tous";
    var ready = { stays: empty, others: empty };

    root.querySelector("[data-date]").textContent = WEEK[day.getDay()] + " " + day.getDate() + NB + MONTHS_FULL[day.getMonth()];

    function items() {
      if (empty) return [];
      return zenItems().concat(otherItems());
    }
    function paint() {
      var all = items();
      var shown = filter === "tous" ? BIENS : [BIEN[filter]];
      var mine = all.filter(function (it) { return filter === "tous" || it.bien === filter; });
      root.querySelectorAll("[data-bien]").forEach(function (btn) {
        btn.setAttribute("aria-pressed", btn.getAttribute("data-bien") === filter ? "true" : "false");
      });
      var loaded = ready.stays && ready.others;
      var deps = mine.filter(function (it) { return it.dep === todayNum; }).sort(byPriority);
      var arrs = mine.filter(function (it) { return it.arr === todayNum; }).sort(byPriority);
      card(root.querySelector("[data-depart]"), "depart", deps[0], loaded);
      card(root.querySelector("[data-arrive]"), "arrive", arrs[0], loaded);
      moreLine(root.querySelector("[data-more]"), loaded ? arrs.slice(1) : [], loaded ? deps.slice(1) : []);
      paintWeek(root, all, shown, todayNum, mondayOf(todayNum) + 7 * weekOffset);
    }

    root.querySelector("[data-biens]").addEventListener("click", function (event) {
      var btn = event.target.closest("[data-bien]");
      if (!btn) return;
      filter = btn.getAttribute("data-bien");
      try { sessionStorage.setItem(FILTER_KEY, filter); } catch (e) {}
      paint();
    });
    root.querySelectorAll("[data-week]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        weekOffset += Number(btn.getAttribute("data-week")) || 0;
        paint();
      });
    });

    // « N demandes à confirmer » (status Envoyée, today or later): same
    // count as the Demandes tab and its badge in the bottom bar.
    function patches() {
      try { return JSON.parse(sessionStorage.getItem("vz.admin.demandes") || "{}"); } catch (e) { return {}; }
    }
    // Same list as the Demandes tab: test stays' requests hidden
    // (AdminShell.realDemandes), painted again when the stays arrive.
    var lastRequests = null;
    function paintRequests(data) {
      if (data) lastRequests = data;
      else data = lastRequests;
      var extra = patches();
      var items = ((data && data.items) || []).map(function (raw) {
        var item = shell.demandeFromApi(raw);
        return Object.assign(item, extra[item.id] || {});
      });
      if (shell.realDemandes) items = shell.realDemandes(items, window.AdminStays && window.AdminStays.raw ? window.AdminStays.raw() : null);
      var count = items.filter(function (item) {
        return item.hasDate && item.status === "Envoyée" && isoDay(item.when) >= todayKey;
      }).length;
      var pill = root.querySelector("[data-alert]");
      pill.hidden = count === 0;
      root.querySelector("[data-alert-text]").innerHTML = '<span data-alert-count>' + count + "</span> " + (count > 1 ? "demandes" : "demande") + " à confirmer";
      if (data && shell.setConfirmer) shell.setConfirmer(count);
    }

    /* Three feeds (stays, stays-stats, demandes): cached copy painted at
       once, then the network answer, on EVERY open and on « Actualiser »
       (one read per feed at a time). */
    var sync = root.querySelector("[data-sync]");
    var ats = {};
    var busy = 0;
    function stamp() {
      var list = Object.keys(ats).map(function (k) { return ats[k]; });
      if (shell.paintSync) shell.paintSync(sync, list.length ? Math.min.apply(Math, list) : 0, busy > 0);
    }
    function load(force) {
      if (empty) { stamp(); return; }
      if (busy) return; // a read is running: never a second one
      busy = 3;
      stamp();
      var done = {};
      function settle(name, meta) {
        if (meta && meta.at) ats[name] = meta.at;
        if (!(meta && meta.cached && !meta.error) && !done[name]) {
          done[name] = true;
          busy -= 1;
          if (!busy && shell.warm) shell.warm();
        }
        stamp();
      }
      var stays = window.AdminStays;
      if (stays) {
        stays.load(function (meta) { ready.stays = true; paint(); paintRequests(null); settle("stays", meta); }, force);
        stays.loadOthers(function (meta) { ready.others = true; paint(); settle("others", meta); }, force);
      } else { ready.stays = ready.others = true; busy -= 2; }
      shell.cachedGet("demandes", "action=demandes", function (data, meta) {
        paintRequests(data);
        if (meta && meta.error) shell.loadError(meta.result, function () { load(true); });
        settle("demandes", meta);
      }, { force: !!force });
    }
    if (sync) sync.addEventListener("click", function (event) {
      if (event.target.closest("[data-refresh]")) load(true);
    });

    paintRequests(null);
    paint();
    load(false);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
    var resizeTimer = 0;
    window.addEventListener("resize", function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(refit, 120);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
