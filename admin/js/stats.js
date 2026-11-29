/* Admin Stats. French. Real Sheet data only (no sample figures).
   Maquettes validées (lot 29/11/2026) : Résumé v1, Séjours v3, Services v3,
   Dépenses v2. Quatre onglets, bascule Mois | Année, € et MAD jamais
   additionnés, aucun taux pour consolider les séjours. */
(function () {
  "use strict";

  var shell = window.AdminShell || { TEST_MODE: true, SCRIPT_URL: "", session: function () { return "test"; } };
  // Saisie d'une dépense en DH (depense.js) : taux déjà utilisé par cet écran.
  // Jamais appliqué aux séjours (La Tour reste en MAD).
  var RATE = 10;
  var STORE = "vz.admin.depenses";
  // Historique : rien avant 2026 (pas de tendance vs 2025).
  var FIRST_YEAR = 2026;
  var MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  var MONTH_FULL = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  var LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
  var CATS = {
    salaires: "Salaires",
    citerne: "Citerne",
    jardinier: "Jardinier",
    menage: "Ménage supp.",
    ordures: "Ordures",
    courses: "Courses",
    fournitures: "Fournitures",
    reparations: "Réparations"
  };
  // Ordre d'affichage de la maquette Dépenses v2.
  var CAT_ORDER = ["salaires", "courses", "jardinier", "citerne", "menage", "fournitures", "reparations", "ordures"];
  var ICONS = {
    salaires: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a3 3 0 0 1 0 5.74"/>',
    citerne: '<path d="M12 3.2s6 6.1 6 10.2a6 6 0 0 1-12 0c0-4.1 6-10.2 6-10.2z"/>',
    jardinier: '<path d="M12 22V11"/><path d="M12 11c0-4 3-6 6-6-1 4-3 6-6 6z"/><path d="M12 13c0-3-2.5-5-5-5 1 3.2 2.6 5 5 5z"/>',
    menage: '<path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/>',
    ordures: '<path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>',
    courses: '<path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    fournitures: '<path d="M4 8l8-4 8 4-8 4-8-4z"/><path d="M4 8v8l8 4 8-4V8"/><path d="M12 12v8"/>',
    reparations: '<path d="M14.7 6.3a4 4 0 0 0-5.6 5.6L4 17l3 3 5.1-5.1a4 4 0 0 0 5.6-5.6l-2.2 2.2-2.2-2.2 2.4-2.4z"/>'
  };
  var SVG_LINE = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"';
  var CHEVRON = '<svg class="ico" ' + SVG_LINE + ' aria-hidden="true"><path d="m6 9.5 6 6 6-6"/></svg>';
  var PLUS = '<svg class="ico" ' + SVG_LINE + ' aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  var CLIP = '<svg ' + SVG_LINE + ' aria-hidden="true"><path d="M21.44 11.05 12.25 20.24a6 6 0 1 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 1 1-2.83-2.83l8.49-8.48"/></svg>';
  var VIEWS = [["resume", "Résumé"], ["sejours", "Séjours"], ["services", "Services"], ["depenses", "Dépenses"]];
  // Properties in Stats. One unit each. Services and Dépenses are Zen'O only.
  var ZENO = "Villa Zen'O";
  var TOUR = "Villa la tour";
  var BIENS = [ZENO, "M avenue", TOUR];
  var BIEN_FILTERS = [["Tous", "Tous"], [ZENO, "Zen’O"], ["M avenue", "M Avenue"], [TOUR, "La Tour"]];
  var BIEN_SHORT = {};
  BIEN_SHORT[ZENO] = "Zen’O";
  BIEN_SHORT["M avenue"] = "M Avenue";
  BIEN_SHORT[TOUR] = "La Tour";
  var SOURCES = ["Airbnb", "Booking", "Direct", "Agences", "Famille"];
  var C_SRC = { Airbnb: "#9C4F33", Booking: "#2F3B2F", Direct: "#C9A87C", Autres: "#73685D" };
  var DONUT_COL = ["#9C4F33", "#2F3B2F", "#C9A87C", "#73685D", "#E4D8C6"];
  var C_REPAS = "#BC8670";
  var C_HEAT = "#C9AE86";
  // statsStays: action=stays-stats (all properties), null until loaded.
  var NOW = localIso(new Date());
  var THIS_YEAR = Number(NOW.slice(0, 4));
  // mode: "mois" | "annee" (shared by the four tabs). mon: 1–12.
  var state = { view: "resume", mode: "mois", year: THIS_YEAR, mon: Number(NOW.slice(5, 7)), bien: "Tous", remoteStays: [], remoteDemandes: [], statsStays: null, exp: {}, expAsked: {}, loading: 3, details: false };

  function esc(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function query(name) {
    try { return new URLSearchParams(window.location.search).get(name) || ""; } catch (e) { return ""; }
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function localIso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function todayIso() {
    if (shell.TEST_MODE) return "2026-12-16";
    return localIso(new Date());
  }
  function cap(text) { return text.charAt(0).toUpperCase() + text.slice(1); }
  function nights(a, b) {
    var pa = a.split("-");
    var pb = b.split("-");
    var da = Date.UTC(Number(pa[0]), Number(pa[1]) - 1, Number(pa[2]));
    var db = Date.UTC(Number(pb[0]), Number(pb[1]) - 1, Number(pb[2]));
    return Math.round((db - da) / 86400000);
  }
  function yearDays(year) {
    return (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 366 : 365;
  }
  function amountText(cents) {
    var n = Math.round(Number(cents) || 0);
    var neg = n < 0;
    n = Math.abs(n);
    var whole = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    var frac = n % 100;
    var text = whole;
    if (frac) text += "," + (frac < 10 ? "0" : "") + frac;
    return (neg ? "−" : "") + text;
  }
  function money(cents) { return amountText(cents) + " €"; }
  // Stay currency: EUR (default, and Zen'O), MAD (MAD / DH / Dhs), else the code.
  function curOf(stay) {
    var c = String((stay && stay.devise) || "").replace(/[\s.]/g, "").toUpperCase();
    if (!c || c === "EUR" || c === "€") return "EUR";
    if (c === "MAD" || c === "DH" || c === "DHS") return "MAD";
    return c;
  }
  // Amount in its own currency. Never converted. « MAD », jamais « DH ».
  function moneyIn(cents, cur) {
    if (!cur || cur === "EUR") return money(cents);
    return amountText(cents) + " " + cur;
  }
  // Whole units (the Stats screens never show cents).
  function whole(cents) { return Math.round((Number(cents) || 0) / 100) * 100; }
  function wholeIn(cents, cur) { return moneyIn(whole(cents), cur); }
  // Currencies of a rollup (or source row), EUR first, then MAD, then others.
  function curList(roll) {
    var keys = Object.keys(roll.cur || {});
    if (!keys.length) return ["EUR"];
    return keys.sort(function (a, b) {
      var ra = a === "EUR" ? 0 : (a === "MAD" ? 1 : 2);
      var rb = b === "EUR" ? 0 : (b === "MAD" ? 1 : 2);
      return ra - rb || (a < b ? -1 : (a > b ? 1 : 0));
    });
  }
  // Currency shown for a filter. Tous: euros only (La Tour à part, in MAD).
  // La Tour: its own currency (MAD). Other single property: EUR if any.
  function dispCur(roll, bien) {
    if (!bien || bien === "Tous") return "EUR";
    var keys = Object.keys(roll.cur || {});
    if (bien === TOUR) {
      var other = keys.filter(function (c) { return c !== "EUR"; })[0];
      return other || (keys.length ? "EUR" : "MAD");
    }
    return keys.indexOf("EUR") >= 0 || !keys.length ? "EUR" : curList(roll)[0];
  }
  function val(holder, field, cur) {
    return holder && holder.cur && holder.cur[cur] ? (Number(holder.cur[cur][field]) || 0) : 0;
  }
  function dayText(iso) {
    var p = String(iso || "").split("-");
    if (p.length < 3) return "";
    return Number(p[2]) + " " + MONTHS[Number(p[1]) - 1];
  }
  function readExtra() {
    try { return JSON.parse(localStorage.getItem(STORE) || "{\"items\":[],\"gone\":[]}"); } catch (e) { return { items: [], gone: [] }; }
  }
  function plural(n, word) { return n + " " + word + (n > 1 ? "s" : ""); }
  function inRange(iso, period) { return iso >= period.start && iso < period.end; }

  /* ---------- Services (Zen'O): one entry per demande / chauffage ---------- */
  // Sheet total: euros for restauration (as the Encaissement and the guest
  // récap read it), dirhams for the provider services (÷ 10).
  function euroCents(item) {
    var n = Number(item.total);
    if (!isFinite(n) || !n) return 0;
    if (String(item.service || "").toLowerCase().indexOf("restaur") === 0) return Math.round(n * 100);
    return Math.round(n * 10);
  }
  // offerts of a stay (Encaissement v3): « id » whole line, « id:n » n units.
  function offersOf(stay) {
    var map = {};
    var raw = stay && stay.offerts;
    (Array.isArray(raw) ? raw : String(raw || "").split(",")).forEach(function (part) {
      var bits = String(part || "").replace(/\s+/g, "").split(":");
      if (!bits[0]) return;
      map[bits[0]] = bits.length > 1 && Number(bits[1]) > 0 ? Math.floor(Number(bits[1])) : true;
    });
    return map;
  }
  var MEAL_IDS = { breakfast: "petit_dejeuner", lunch: "dejeuner", dinner: "diner" };
  function mealId(item) {
    var sub = String(item.meal || item.sous_type || "").toLowerCase();
    return MEAL_IDS[sub] || (sub.indexOf("petit") >= 0 ? "petit_dejeuner" : sub.indexOf("d\u00eener") >= 0 || sub.indexOf("diner") >= 0 ? "diner" : "dejeuner");
  }
  /* Meal share still due per demande after the Encaissement offerts of its
     stay: whole meal offered → 0; « id:n » → (quantity − n) / quantity of the
     line (n units at the line's average price, as the Encaissement). Only for
     paid stays (offerts are written when marking paid). → { demandeId: ratio } */
  function mealRatios() {
    var out = {};
    var byStay = {};
    (state.remoteStays || []).forEach(function (stay) {
      if (!stay || !stay.encaisse_le || !stay.offerts || !String(stay.offerts).length) return;
      byStay[String(stay.id)] = offersOf(stay);
    });
    var lines = {};
    (state.remoteDemandes || []).forEach(function (item) {
      var off = byStay[String(item.stay || "")];
      if (!off || serviceBucket(item) !== "repas") return;
      var id = mealId(item);
      if (!off[id]) return;
      var key = item.stay + "|" + id;
      var line = lines[key] || (lines[key] = { off: off[id], qty: 0, known: true, ids: [] });
      var persons = (Number(item.adults) || 0) + (Number(item.children) || 0) || Number(item.people) || 0;
      if (persons > 0) line.qty += persons; else line.known = false;
      line.ids.push(item.id);
    });
    Object.keys(lines).forEach(function (key) {
      var line = lines[key];
      var ratio = line.off !== true && line.known && line.qty > line.off ? (line.qty - line.off) / line.qty : 0;
      line.ids.forEach(function (id) { out[id] = ratio; });
    });
    return out;
  }
  function serviceBucket(item) {
    if (item.offert || item.status === "Annulée") return "";
    var service = String(item.service || "").toLowerCase();
    var sub = String(item.sous_type || item.extra || item.meal || item.label || "").toLowerCase();
    if (service.indexOf("massage") >= 0 || service.indexOf("soin") >= 0) return "massages";
    if (service.indexOf("transfert") >= 0 || service.indexOf("transfer") >= 0) {
      if (sub.indexOf("ville") >= 0 || sub.indexOf("city") >= 0) return "";
      return "transferts";
    }
    if (service.indexOf("activ") >= 0 || service.indexOf("quad") >= 0 || service.indexOf("dromad") >= 0) {
      if (sub.indexOf("dromad") >= 0 || sub.indexOf("camel") >= 0 || service.indexOf("dromad") >= 0) return "dromadaire";
      if (sub.indexOf("quad") >= 0 || service.indexOf("quad") >= 0) return "quad";
      return "";
    }
    if (service.indexOf("restaur") >= 0 || service.indexOf("petit") >= 0 || service.indexOf("ner") >= 0 || service.indexOf("jeuner") >= 0) return "repas";
    return "";
  }
  // Same sources and rules as before (demandes by service date, chauffage by
  // encaisse_le), now dated to the day so a month or a week can be summed.
  function serviceEntries() {
    var out = [];
    var ratios = mealRatios();
    (state.remoteDemandes || []).forEach(function (item) {
      var when = String(item.date || "").slice(0, 10);
      if (when.length < 7) return;
      if (when.length === 7) when += "-01";
      var bucket = serviceBucket(item);
      if (!bucket) return;
      var v = euroCents(item);
      if (bucket === "repas" && ratios[item.id] != null) v = Math.round(v * ratios[item.id]);
      if (v || bucket !== "repas" || ratios[item.id] == null) out.push({ b: bucket, d: when, v: v });
    });
    (state.remoteStays || []).forEach(function (stay) {
      var paid = String(stay.encaisse_le || "").slice(0, 10);
      if (paid.length < 7) return;
      if (paid.length === 7) paid += "-01";
      var off = offersOf(stay);
      var heat = 0;
      if (!off.chauffage_piscine) heat += (stay.poolDays || 0) * (stay.poolRate || 0);
      if (!off.chauffage_jacuzzi) heat += (stay.jacuzziDays || 0) * (stay.jacuzziRate || 0);
      if (heat) out.push({ b: "chauffage", d: paid, v: heat });
    });
    return out;
  }
  // Sums in cents over a period: repas, heat, massages, transferts, quad, dromadaire, activites, total.
  function servicesIn(period, entries) {
    var s = { repas: 0, heat: 0, massages: 0, transferts: 0, quad: 0, dromadaire: 0 };
    (entries || serviceEntries()).forEach(function (e) {
      if (!inRange(e.d, period)) return;
      if (e.b === "chauffage") s.heat += e.v;
      else s[e.b] += e.v;
    });
    s.activites = s.quad + s.dromadaire;
    s.total = s.repas + s.heat + s.massages + s.transferts + s.activites;
    return s;
  }
  // Demandes of a period (by service date), from the Sheet only.
  var TYPE_LABELS = [["restauration", "Restauration"], ["menage", "Ménage"], ["transfert", "Transfert"], ["activites", "Activités"], ["massage", "Massages"], ["piscine", "Piscine"]];
  function demandStats(period) {
    var counts = {};
    var total = 0;
    TYPE_LABELS.forEach(function (t) { counts[t[0]] = 0; });
    realOnly(state.remoteDemandes).forEach(function (item) {
      var when = String(item.date || item.created || "").slice(0, 10);
      if (when.length === 7) when += "-01";
      if (!inRange(when, period)) return;
      if (item.status === "Annulée") return;
      total += 1;
      var service = String(item.service || "").toLowerCase();
      TYPE_LABELS.forEach(function (t) { if (service.indexOf(t[0]) === 0) counts[t[0]] += 1; });
    });
    // Délai de confirmation : jamais calculé (à brancher), affiché « — ».
    return { total: total, delayHours: null, types: TYPE_LABELS.map(function (t) { return [t[1], counts[t[0]]]; }) };
  }
  // Real data only: rows with origine "test" never count in Stats (the
  // « Jeu de test » switch only affects Séjours).
  function realOnly(list) {
    return (list || []).filter(function (row) { return String((row && row.origine) || "").trim().toLowerCase() !== "test"; });
  }

  // All stays for Stats, every year: the stats feed (action=stays-stats),
  // else Zen'O stays from action=stays. Never sample data.
  function allStays() {
    var list = state.statsStays && state.statsStays.length ? state.statsStays : (state.remoteStays || []);
    // « Famille Démo » (demo / test stay) never counts, whatever its origine.
    return realOnly(list).filter(function (row) { return !row.demo; });
  }
  function stays() { return allStays(); }
  // Expenses of every loaded year (depenses-<year>) + local edits.
  function mergedExpenses() {
    var base = [];
    Object.keys(state.exp).forEach(function (y) { base = base.concat(realOnly(state.exp[y])); });
    var extra = readExtra();
    var gone = {};
    var map = {};
    (extra.gone || []).forEach(function (id) { gone[id] = true; });
    base.forEach(function (item) { map[item.id] = item; });
    (extra.items || []).forEach(function (item) { map[item.id] = item; });
    var list = [];
    Object.keys(map).forEach(function (id) { if (!gone[id]) list.push(map[id]); });
    return list;
  }
  function expensesIn(period) {
    return mergedExpenses().filter(function (item) { return inRange(String(item.date || "").slice(0, 10), period); });
  }
  function expCents(item) { return Math.round((Number(item.montant_eur) || 0) * 100); }
  function sumExp(list) { return list.reduce(function (s, item) { return s + expCents(item); }, 0); }

  function bienOf(stay) { return stay.bien || ZENO; }
  function cancelled(stay) {
    return stay.confirmed === false || /annul|cancel/i.test(String(stay.statut || ""));
  }
  function daysIn(year, month) { return new Date(Date.UTC(year, month, 0)).getUTCDate(); }
  // Period: whole year, or one month ("2026-03"). end is exclusive.
  function periodOf(year, month) {
    if (month) {
      var m = Number(month.slice(5, 7));
      var y = Number(month.slice(0, 4));
      return { start: month + "-01", end: m === 12 ? (y + 1) + "-01-01" : y + "-" + pad(m + 1) + "-01", days: daysIn(y, m) };
    }
    return { start: year + "-01-01", end: (year + 1) + "-01-01", days: yearDays(year) };
  }
  function monthId(year, mon) { return year + "-" + pad(mon); }
  function curPeriod() { return state.mode === "annee" ? periodOf(state.year, "") : periodOf(state.year, monthId(state.year, state.mon)); }
  // Previous period (trend). null when history is missing (before 2026).
  function prevPeriod() {
    if (state.mode === "annee") {
      if (state.year - 1 < FIRST_YEAR) return null;
      return { period: periodOf(state.year - 1, ""), label: String(state.year - 1) };
    }
    var y = state.mon === 1 ? state.year - 1 : state.year;
    var m = state.mon === 1 ? 12 : state.mon - 1;
    if (y < FIRST_YEAR) return null;
    return { period: periodOf(y, monthId(y, m)), label: MONTH_FULL[m - 1] };
  }
  function futureMonth(year, mon) { return monthId(year, mon) + "-01" > NOW; }
  function periodFuture() { return curPeriod().start > NOW; }
  function selection(bien) { return bien === "Tous" || !bien ? BIENS.slice() : [bien]; }
  function hasZeno(bien) { return bien === "Tous" || bien === ZENO || !bien; }
  function emptySource() { return { count: 0, nights: 0, brut: 0, frais: 0, net: 0, cur: {} }; }
  function curBucket(holder, cur) {
    if (!holder.cur[cur]) holder.cur[cur] = { count: 0, nights: 0, paidNights: 0, brut: 0, frais: 0, net: 0, adr: 0, revpar: 0 };
    return holder.cur[cur];
  }
  // Pure. KPIs of confirmed stays over a period, for the properties in sel.
  // Nights are split across periods (a stay spanning two months counts its
  // nights in each), amounts pro rata of those nights. Future nights in the
  // period count; cancelled stays never (no nights, occupancy or revenue).
  // Stays without departure (Booking stubs) count as bookings / arrivals only.
  // Money is kept per currency in r.cur (EUR, MAD…), never summed across
  // currencies and never converted: r.brut / r.frais / r.net / r.adr /
  // r.revpar are the EUR figures; r.cur.MAD has the dirham ones. ADR per
  // currency = brut / nights of that currency's stays; RevPAR per currency
  // = brut / available nights.
  function rollup(list, period, sel) {
    var inSel = {};
    sel.forEach(function (b) { inSel[b] = true; });
    var by = {};
    SOURCES.forEach(function (k) { by[k] = emptySource(); });
    var r = { by: by, cur: {}, brut: 0, frais: 0, net: 0, nights: 0, count: 0, arrivals: 0, departures: 0, stayNights: 0, staysWithNights: 0, todo: 0, other: 0 };
    list.forEach(function (stay) {
      if (cancelled(stay)) return;
      if (!inSel[bienOf(stay)]) { if (BIENS.indexOf(bienOf(stay)) < 0) r.other += 1; return; }
      var a = String(stay.arrival || "");
      var d = String(stay.departure || "");
      if (!a) return;
      var full = d ? nights(a, d) : 0;
      if (full < 0) full = 0;
      var from = a > period.start ? a : period.start;
      var to = d && d < period.end ? d : period.end;
      var part = full > 0 && from < to ? nights(from, to) : 0;
      var arrives = a >= period.start && a < period.end;
      var leaves = d && d >= period.start && d < period.end;
      if (!part && !arrives) {
        if (leaves) r.departures += 1;
        return;
      }
      var share = full > 0 ? part / full : (arrives ? 1 : 0);
      var brut = Math.round((Number(stay.brut) || 0) * share);
      var frais = Math.round((Number(stay.frais) || 0) * share);
      var net = Math.round((Number(stay.net) || 0) * share);
      var key = sourceKey(stay.source);
      var cur = curOf(stay);
      r.count += 1;
      if (arrives) r.arrivals += 1;
      if (leaves) r.departures += 1;
      if (full > 0) { r.stayNights += full; r.staysWithNights += 1; }
      if (stay.a_completer) r.todo += 1;
      r.nights += part;
      by[key].count += 1;
      by[key].nights += part;
      // A stub with no amount and no night (Booking à compléter) opens no currency.
      if (!brut && !frais && !net && !part && !stay.devise) return;
      if (stay.free) r.free = (r.free || 0) + 1;
      [curBucket(r, cur), curBucket(by[key], cur)].forEach(function (b) {
        b.count += 1;
        b.nights += part;
        if (!stay.free) b.paidNights += part;
        b.brut += brut;
        b.frais += frais;
        b.net += net;
      });
    });
    r.units = sel.length;
    r.days = period.days;
    r.available = period.days * sel.length;
    r.occupancy = r.available ? r.nights / r.available : 0;
    r.rate = Math.round(r.occupancy * 100);
    Object.keys(r.cur).forEach(function (c) {
      var b = r.cur[c];
      // ADR over paid nights: a free stay (« Offert », 0 €) adds nights and
      // occupancy, never a fake low price per night.
      b.adr = b.paidNights ? Math.round(b.brut / b.paidNights) : 0;
      b.revpar = r.available ? Math.round(b.brut / r.available) : 0;
    });
    SOURCES.forEach(function (k) {
      var e = by[k].cur.EUR || emptySource();
      by[k].brut = e.brut;
      by[k].frais = e.frais;
      by[k].net = e.net;
    });
    var eur = r.cur.EUR || { brut: 0, frais: 0, net: 0, adr: 0, revpar: 0 };
    r.brut = eur.brut;
    r.frais = eur.frais;
    r.net = eur.net;
    r.adr = eur.adr;
    r.revpar = eur.revpar;
    r.avgStay = r.staysWithNights ? Math.round(r.stayNights / r.staysWithNights * 10) / 10 : 0;
    r.avg = Math.round(r.avgStay);
    return r;
  }
  // agency: agence_nom, read too so "Autre agence" + "Famille" lands in Famille.
  function sourceKey(source, agency) {
    var s = String(source || "").toLowerCase();
    if (/famil/.test(s + " " + String(agency || "").toLowerCase())) return "Famille"; // « Autre : famille »
    if (s.indexOf("airbnb") >= 0) return "Airbnb";
    if (s.indexOf("booking") >= 0) return "Booking";
    if (!s || s === "direct") return "Direct";
    return "Agences"; // Villanovo, Marrakech Best Of, Autre agence…
  }

  /* ---------- Figures shared by the tabs ---------- */
  // Recettes = net des séjours + services (services : Zen'O, en €).
  function recettes(period, bien) {
    var roll = rollup(stays(), period, selection(bien));
    var cur = dispCur(roll, bien);
    var net = val(roll, "net", cur);
    var svc = cur === "EUR" && hasZeno(bien) ? servicesIn(period).total : 0;
    return { roll: roll, cur: cur, net: net, svc: svc, rec: net + svc };
  }
  // Dépenses : Villa Zen'O seulement, en € (montant_eur).
  function depensesOk(bien, cur) { return hasZeno(bien) && cur === "EUR"; }
  // Zen'O year: net des séjours + services − dépenses (formule de la Marge).
  function margeYear(year) {
    var p = periodOf(year, "");
    var roll = rollup(stays(), p, [ZENO]);
    var rec = roll.net + servicesIn(p).total;
    var spent = sumExp(expensesIn(p));
    return { rec: rec, spent: spent, marge: rec - spent };
  }
  function trend(cur, prev, label, cost) {
    if (!label || !prev) return { text: "—", cls: "na" };
    var p = Math.round((cur - prev) / Math.abs(prev) * 100);
    var good = cost ? p <= 0 : p >= 0;
    return { text: (p > 0 ? "+" : (p < 0 ? "−" : "")) + Math.abs(p) + " % vs " + label, cls: good ? "up" : "dn" };
  }
  function trendPts(cur, prev, label) {
    if (!label) return { text: "—", cls: "na" };
    var d = cur - prev;
    return { text: (d > 0 ? "+" : (d < 0 ? "−" : "")) + Math.abs(d) + " pts vs " + label, cls: d >= 0 ? "up" : "dn" };
  }

  /* ---------- Pieces of markup ---------- */
  function kpi(label, value, t, opts) {
    opts = opts || {};
    var len = String(value).replace(/&[a-z]+;/g, " ").length;
    var size = len >= 10 ? " xs" : (opts.sm || len >= 9 ? " sm" : "");
    var cls = "card kpi" + (opts.hero ? " hero" : "");
    var b = opts.na ? '<span class="na-v">—</span>' : "<b" + (size ? ' class="' + size.trim() + '"' : "") + ">" + value + "</b>";
    var bar = opts.occ != null ? '<div class="occ"><i style="width:' + Math.max(0, Math.min(100, opts.occ)) + '%"></i></div>' : "";
    var foot = opts.na ? '<span class="pl">à brancher</span>' : (t ? '<span class="t ' + t.cls + '">' + esc(t.text) + "</span>" : "");
    return '<div class="' + cls + '"><span class="k">' + esc(label) + "</span>" + b + bar + foot + "</div>";
  }
  function tileC(label, value, sub, hero) {
    return '<article class="kpi card' + (hero ? " hero" : "") + '"><p class="k">' + esc(label) + "</p><b>" + value + "</b>" + (sub ? '<p class="t">' + sub + "</p>" : "") + "</article>";
  }
  function chips() {
    return '<div class="chips" role="group" aria-label="Choisir un bien">' + BIEN_FILTERS.map(function (item) {
      var on = item[0] === state.bien;
      return '<button type="button" class="' + (on ? "on" : "") + '" data-bien="' + esc(item[0]) + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(item[1]) + "</button>";
    }).join("") + "</div>";
  }
  function periodLabel() {
    return state.mode === "annee" ? "Année " + state.year : cap(MONTH_FULL[state.mon - 1]) + " " + state.year;
  }
  function perh() {
    var aria = state.view === "resume" || state.view === "sejours" ? "Choisir la période" : (state.mode === "annee" ? "Choisir l’année" : "Choisir le mois");
    return '<div class="perh"><button type="button" class="perbtn" data-open-period aria-label="' + aria + '">' + esc(periodLabel()) + CHEVRON + "</button>"
      + '<div class="sw2" role="group" aria-label="Période">'
      + '<button type="button" data-mode="mois" class="' + (state.mode === "mois" ? "on" : "") + '" aria-pressed="' + (state.mode === "mois") + '">Mois</button>'
      + '<button type="button" data-mode="annee" class="' + (state.mode === "annee" ? "on" : "") + '" aria-pressed="' + (state.mode === "annee") + '">Année</button>'
      + "</div></div>";
  }
  // Nice regular scale: [0, s, 2s…] covering max (values in whole units).
  function niceGrid(max, steps) {
    var raw = Math.max(max, 1) / steps;
    var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var step = mag;
    [1, 2, 2.5, 5, 10].some(function (k) { step = k * mag; return k * mag >= raw; });
    var out = [];
    for (var i = 0; i <= steps; i++) out.push(Math.round(step * i * 100) / 100);
    return out;
  }
  function kLabel(v, unit) {
    if (!v) return "0";
    if (v >= 1000) return String(Math.round(v / 100) / 10).replace(".", ",") + " k" + (unit || "");
    return String(v) + (unit ? " " + unit : "");
  }
  /* Inline SVG bar chart (no network). o: w, h, pl, pb, pt, gx, gy, ly,
     series [{ vals, color }], labels, future [bool], hl (index or -1),
     dim (others at 50 %), grid, unit, bw (share of a slot), futureColor, attrs. */
  function barChart(o) {
    var pr = 2;
    var iw = o.w - o.pl - pr;
    var ih = o.h - o.pb - o.pt;
    var n = o.labels.length;
    var slot = iw / n;
    var mx = o.grid[o.grid.length - 1] || 1;
    function y(v) { return o.pt + ih - Math.min(Math.max(v, 0), mx) / mx * ih; }
    var g = [];
    o.grid.forEach(function (gv) {
      g.push('<line x1="' + o.pl + '" x2="' + (o.w - pr) + '" y1="' + y(gv).toFixed(1) + '" y2="' + y(gv).toFixed(1) + '" stroke="#E4D8C6" stroke-width="1"/>');
      g.push('<text x="' + (o.pl - o.gx) + '" y="' + (y(gv) + o.gy).toFixed(1) + '" text-anchor="end" font-size="12" fill="#73685D">' + kLabel(gv, o.unit) + "</text>");
    });
    for (var i = 0; i < n; i++) {
      var x0 = o.pl + i * slot + slot / 2;
      var op = o.dim && o.hl >= 0 && i !== o.hl ? ' opacity=".5"' : "";
      if (!o.future[i]) {
        o.series.forEach(function (s, k) {
          var bw = slot * o.bw;
          var x = o.series.length === 2 ? (k === 0 ? x0 - bw - 1 : x0 + 1) : x0 - bw / 2;
          var v = s.vals[i] || 0;
          g.push('<rect x="' + x.toFixed(1) + '" y="' + y(v).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(0, o.pt + ih - y(v)).toFixed(1) + '" rx="1.5" fill="' + s.color + '"' + op + "/>");
        });
      }
      var hi = i === o.hl;
      var col = hi ? "#231F1B" : (o.future[i] && o.futureColor ? o.futureColor : "#73685D");
      g.push('<text x="' + x0.toFixed(1) + '" y="' + o.ly + '" text-anchor="middle" font-size="12" font-weight="' + (hi ? "600" : "400") + '" fill="' + col + '">' + esc(o.labels[i]) + "</text>");
    }
    return "<svg " + o.attrs + ' viewBox="0 0 ' + o.w + " " + o.h + '" role="img" aria-label="' + esc(o.aria) + '">' + g.join("") + "</svg>";
  }
  function donut(parts, total, cur) {
    var size = 128;
    var thick = 16;
    var r = size / 2 - thick / 2;
    var c = size / 2;
    var segs = [];
    var sum = parts.reduce(function (s, p) { return s + p.v; }, 0);
    if (!sum) {
      segs.push('<circle cx="' + c + '" cy="' + c + '" r="' + r + '" fill="none" stroke="#E4D8C6" stroke-width="' + thick + '"/>');
    } else {
      var a = -Math.PI / 2;
      parts.forEach(function (p) {
        if (!p.v) return;
        var da = p.v / sum * 2 * Math.PI;
        var a1 = a + 0.025;
        var a2 = a + da - 0.025;
        if (a2 - a1 > 2 * Math.PI - 0.06) a2 = a1 + 2 * Math.PI - 0.06;
        var x1 = c + r * Math.cos(a1), y1 = c + r * Math.sin(a1), x2 = c + r * Math.cos(a2), y2 = c + r * Math.sin(a2);
        segs.push('<path d="M' + x1.toFixed(2) + " " + y1.toFixed(2) + "A" + r + " " + r + " 0 " + (a2 - a1 > Math.PI ? 1 : 0) + " 1 " + x2.toFixed(2) + " " + y2.toFixed(2) + '" fill="none" stroke="' + p.color + '" stroke-width="' + thick + '"/>');
        a += da;
      });
    }
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + " " + size + '" role="img" aria-label="Dépenses par catégorie">' + segs.join("")
      + '<text x="' + c + '" y="' + (c + 3) + '" text-anchor="middle" font-family="Cardo" font-size="18" fill="#231F1B">' + esc(wholeIn(total, cur)) + "</text>"
      + '<text x="' + c + '" y="' + (c + 20) + '" text-anchor="middle" font-size="12" fill="#73685D">dépenses</text></svg>';
  }
  // Shown instead of a panel while nothing real has come back.
  function emptyHtml() {
    if (state.loading) return '<p class="empty" data-no-data>Chargement des données…</p>';
    return '<p class="empty" data-no-data>Aucune donnée réelle</p>';
  }
  function hasData() {
    return stays().length || realOnly(state.remoteDemandes).length || mergedExpenses().length;
  }

  /* ---------- Résumé v1 ---------- */
  function resumeHtml() {
    if (!hasData()) return chips() + perh() + emptyHtml();
    var p = curPeriod();
    var prev = prevPeriod();
    var R = recettes(p, state.bien);
    var cur = R.cur;
    var roll = R.roll;
    var depOk = depensesOk(state.bien, cur);
    var spent = depOk ? sumExp(expensesIn(p)) : 0;
    var benef = R.rec - spent;
    var P = prev ? recettes(prev.period, state.bien) : null;
    var pSpent = prev && depOk ? sumExp(expensesIn(prev.period)) : 0;
    var lab = prev ? prev.label : "";
    var html = '<div class="kpis">'
      + kpi("Recettes", esc(wholeIn(R.rec, cur)), trend(R.rec, P && P.rec, lab))
      + kpi("Dépenses", esc(wholeIn(spent, cur)), trend(spent, pSpent, lab, true), { na: !depOk })
      + kpi("Bénéfice", esc(wholeIn(benef, cur)), trend(benef, P && (P.rec - pSpent), lab), { hero: true, na: !depOk })
      + kpi("Occupation", esc(roll.rate + " %"), trendPts(roll.rate, P ? P.roll.rate : 0, lab), { occ: roll.rate })
      + "</div>";
    // La Tour (MAD), à part : jamais additionnée aux euros.
    if (state.bien === "Tous") {
      var tour = rollup(stays(), p, [TOUR]);
      var tc = curList(tour).filter(function (c) { return c !== "EUR"; })[0];
      var tnet = tc ? val(tour, "net", tc) : 0;
      if (tnet > 0) html += '<div class="tour-line"><span>La Tour · <b>' + esc(wholeIn(tnet, tc)) + '</b> de recettes, à part</span><button type="button" class="go" data-bien="' + esc(TOUR) + '">Voir</button></div>';
    }
    // Recettes et dépenses, 12 mois de l'année affichée.
    var rec = [], dep = [], fut = [];
    var entries = serviceEntries();
    var all = mergedExpenses();
    for (var m = 1; m <= 12; m++) {
      var mp = periodOf(state.year, monthId(state.year, m));
      var mr = rollup(stays(), mp, selection(state.bien));
      var svc = cur === "EUR" && hasZeno(state.bien) ? servicesIn(mp, entries).total : 0;
      rec.push(Math.round((val(mr, "net", cur) + svc) / 100));
      dep.push(depOk ? Math.round(all.filter(function (it) { return inRange(String(it.date || "").slice(0, 10), mp); }).reduce(function (s, it) { return s + expCents(it); }, 0) / 100) : 0);
      fut.push(futureMonth(state.year, m));
    }
    var max = Math.max.apply(Math, rec.concat(dep));
    var series = [{ vals: rec, color: "#2F3B2F" }];
    if (depOk) series.push({ vals: dep, color: "#9C4F33" });
    html += '<div class="card gcard"><div class="gh"><h2>Recettes et dépenses</h2><span class="sub">' + state.year + (cur === "EUR" ? "" : " · en " + esc(cur)) + "</span></div>"
      + '<div class="legend"><span><i style="background:var(--palmeraie)"></i>Recettes</span>' + (depOk ? '<span><i style="background:var(--pise)"></i>Dépenses</span>' : "") + "</div>"
      + barChart({ w: 328, h: 150, pl: 38, pb: 22, pt: 8, gx: 6, gy: 4, ly: 145, series: series, labels: LETTERS, future: fut, hl: state.mode === "mois" ? state.mon - 1 : -1, dim: true, grid: niceGrid(max, 2), unit: cur === "EUR" ? "€" : "", bw: depOk ? 0.34 : 0.5, futureColor: "#C9BBA8", attrs: 'width="100%" style="display:block;height:auto"', aria: "Recettes et dépenses sur 12 mois" })
      + "</div>";
    // Dépenses par catégorie (Zen'O seulement).
    if (depOk) {
      var byCat = {};
      var list = expensesIn(p);
      list.forEach(function (it) { byCat[it.categorie] = (byCat[it.categorie] || 0) + expCents(it); });
      var cats = Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; });
      var parts = cats.slice(0, 4).map(function (k) { return { label: CATS[k] || k || "Autres", v: byCat[k] }; });
      var rest = cats.slice(4).reduce(function (s, k) { return s + byCat[k]; }, 0);
      if (rest || !parts.length) parts.push({ label: "Autres", v: rest });
      parts.forEach(function (pt, i) { pt.color = DONUT_COL[i === parts.length - 1 && pt.label === "Autres" ? 4 : i]; });
      var tot = sumExp(list);
      html += '<div class="card gcard"><div class="gh"><h2>Dépenses par catégorie</h2><a class="add" href="depense.html?mois=' + esc(monthId(state.year, state.mon)) + '" aria-label="Ajouter une dépense">' + PLUS + "Ajouter</a></div>"
        + '<span class="sub gsub">Villa Zen’O seulement</span>'
        + '<div class="dn-wrap">' + donut(parts, tot, "EUR") + '<div class="leg2">' + parts.map(function (pt) {
          return '<p><i style="background:' + pt.color + '"></i><span>' + esc(pt.label) + "</span><b>" + (tot ? Math.round(pt.v / tot * 100) : 0) + " %</b></p>";
        }).join("") + "</div></div></div>";
    } else {
      html += '<div class="card empty-card"><h2>Dépenses par catégorie</h2><p>Dépenses suivies pour Villa Zen’O seulement.</p><span class="pl">à brancher</span></div>';
    }
    // Recettes par source (net des séjours) : Autres = Agences + Famille.
    var src = { Airbnb: val(roll.by.Airbnb, "net", cur), Booking: val(roll.by.Booking, "net", cur), Direct: val(roll.by.Direct, "net", cur), Autres: val(roll.by.Agences, "net", cur) + val(roll.by.Famille, "net", cur) };
    var stot = 0;
    Object.keys(src).forEach(function (k) { if (src[k] > 0) stot += src[k]; });
    var pc = {};
    Object.keys(src).forEach(function (k) { pc[k] = stot && src[k] > 0 ? Math.round(src[k] / stot * 100) : 0; });
    html += '<div class="card gcard"><div class="gh"><h2>Recettes par source</h2></div>'
      + '<div class="stack">' + (stot ? Object.keys(src).filter(function (k) { return src[k] > 0; }).map(function (k) { return '<i style="flex:' + src[k] + ";background:" + C_SRC[k] + '"></i>'; }).join("") : '<i style="flex:1;background:var(--sable)"></i>') + "</div>"
      + '<div class="srcleg">' + Object.keys(src).map(function (k) { return '<span><i style="background:' + C_SRC[k] + '"></i>' + k + " <b>" + pc[k] + " %</b></span>"; }).join("") + "</div></div>";
    // Détails (replié).
    var rows = [["Net des séjours", wholeIn(R.net, cur)]];
    if (cur === "EUR" && hasZeno(state.bien)) rows.push(["Services (repas, chauffage…)", wholeIn(R.svc, cur)]);
    rows.push(["Frais des plateformes", wholeIn(val(roll, "frais", cur), cur)], ["Prix moyen par nuit", wholeIn(val(roll, "adr", cur), cur)], ["Revenu par nuit disponible", wholeIn(val(roll, "revpar", cur), cur)]);
    html += '<div class="card"><button type="button" class="dbtn" data-details aria-expanded="' + state.details + '" aria-controls="stats-det">Détails<span>' + CHEVRON + "</span></button>"
      + (state.details ? '<div class="dlist" id="stats-det">' + rows.map(function (r) { return "<p><span>" + esc(r[0]) + "</span><b>" + esc(r[1]) + "</b></p>"; }).join("") + "</div>" : '<div class="dlist" id="stats-det" hidden></div>') + "</div>";
    return chips() + perh() + html;
  }

  /* ---------- Séjours v3 (Mois = v1, Année = tableau « Par mois ») ---------- */
  function warnings(list, roll) {
    var out = [];
    var zenoList = list.filter(function (st) { return st.bien === ZENO && !cancelled(st); });
    var zen = state.bien === "Tous" || state.bien === ZENO;
    if (zen && zenoList.some(function (st) { return st.brutSource === "absent"; })) out.push("Brut Zen’O provisoire : script à republier.");
    else if (zen) {
      var vide = zenoList.filter(function (st) { return st.brutSource === "vide" && st.source === "Airbnb"; }).length;
      if (vide) out.push(plural(vide, "séjour") + " Airbnb sans total voyageur.");
    }
    if (roll.todo) out.push(plural(roll.todo, "séjour") + " Booking à compléter.");
    if (roll.other && state.bien === "Tous") out.push(plural(roll.other, "séjour") + " d’un bien inconnu.");
    return out.map(function (t) { return '<p class="warn" role="status">' + esc(t) + "</p>"; }).join("");
  }
  function sejoursHtml() {
    var list = stays();
    if (!list.length) return chips() + perh() + emptyHtml();
    var sel = selection(state.bien);
    var p = curPeriod();
    var roll = rollup(list, p, sel);
    var cur = dispCur(roll, state.bien);
    var prev = prevPeriod();
    var pr = prev ? rollup(list, prev.period, sel) : null;
    var lab = prev ? prev.label : "";
    var pv = function (f) { return pr ? val(pr, f, cur) : 0; };
    var html = '<div class="kpis">'
      + kpi("Brut", esc(wholeIn(val(roll, "brut", cur), cur)), trend(val(roll, "brut", cur), pv("brut"), lab))
      + kpi("Frais plateformes", esc(wholeIn(val(roll, "frais", cur), cur)), trend(val(roll, "frais", cur), pv("frais"), lab, true), { sm: true })
      + kpi("Net (versé)", esc(wholeIn(val(roll, "net", cur), cur)), trend(val(roll, "net", cur), pv("net"), lab), { hero: true })
      + kpi("Occupation", esc(roll.rate + " %"), trendPts(roll.rate, pr ? pr.rate : 0, lab), { occ: roll.rate })
      + "</div>"
      + '<div class="meta"><p>' + esc(plural(roll.count, "séjour") + " · moy. " + String(roll.avgStay).replace(".", ",") + " nuits · " + roll.arrivals + " arr. · " + roll.departures + " dép.") + "</p>"
      + "<p>" + esc("Prix moyen " + wholeIn(val(roll, "adr", cur), cur) + " · Rev. / nuit dispo. " + wholeIn(val(roll, "revpar", cur), cur)) + "</p></div>"
      + warnings(list, roll);
    html += '<div class="card gcard"><div class="gh"><h2>Par source</h2></div><div class="rows">' + SOURCES.map(function (k) {
      var row = roll.by[k];
      var name = k === "Booking" ? "Booking" : k;
      if (!row.count) return '<div class="row"><span class="n">' + name + '</span><span class="v">—</span><span class="s">Aucun séjour</span><span class="v2"></span></div>';
      var fr = val(row, "frais", cur);
      return '<div class="row"><span class="n">' + name + '</span><span class="v">' + esc(wholeIn(val(row, "net", cur), cur)) + '</span><span class="s">' + esc(plural(row.count, "séjour") + " · " + plural(row.nights, "nuit")) + '</span><span class="v2">' + esc(fr ? wholeIn(fr, cur) + " de frais" : "Sans frais") + "</span></div>";
    }).join("") + "</div></div>";
    if (sel.length > 1) {
      html += '<div class="card gcard"><div class="gh"><h2>Par bien</h2></div><div class="rows">' + BIENS.map(function (b) {
        var r = rollup(list, p, [b]);
        var c = dispCur(r, b);
        if (!r.count) return '<div class="row"><span class="n">' + esc(BIEN_SHORT[b]) + '</span><span class="v">—</span><span class="s">Aucun séjour</span><span class="v2"></span></div>';
        return '<div class="row"><span class="n">' + esc(BIEN_SHORT[b]) + '</span><span class="v">' + esc(wholeIn(val(r, "net", c), c)) + '</span><span class="s">' + esc(plural(r.nights, "nuit") + " · " + r.rate + " %") + '</span><span class="v2">' + esc("Prix moy. " + wholeIn(val(r, "adr", c), c)) + "</span></div>";
      }).join("") + "</div></div>";
    }
    if (state.mode === "annee") {
      var tn = 0, tv = 0;
      var body = MONTHS.map(function (name, i) {
        var id = monthId(state.year, i + 1);
        if (futureMonth(state.year, i + 1)) return '<tr class="na" data-smonth="' + id + '"><th scope="row">' + esc(cap(name)) + "</th><td>—</td><td>—</td><td>—</td></tr>";
        var r = rollup(list, periodOf(state.year, id), sel);
        tn += r.nights;
        tv += val(r, "net", cur);
        return '<tr data-smonth="' + id + '"><th scope="row">' + esc(cap(name)) + "</th><td>" + r.nights + "</td><td>" + r.rate + " %</td><td>" + esc(wholeIn(val(r, "net", cur), cur)) + "</td></tr>";
      }).join("");
      html += '<div class="card gcard"><div class="gh"><h2>Par mois</h2></div><table class="mtab"><thead><tr><th scope="col">Mois</th><th scope="col">Nuits</th><th scope="col">Occ.</th><th scope="col">Net versé</th></tr></thead><tbody>' + body
        + '</tbody><tfoot><tr><th scope="row">Total ' + state.year + "</th><td>" + tn + "</td><td>—</td><td>" + esc(wholeIn(tv, cur)) + "</td></tr></tfoot></table></div>";
    }
    return chips() + perh() + html;
  }

  /* ---------- Services v3 (Zen'O, Mois | Année) ---------- */
  // Weeks (Monday–Sunday) of a month: [{ from, to, label }].
  function weeksOf(year, mon) {
    var out = [];
    var n = daysIn(year, mon);
    var d = 1;
    while (d <= n) {
      var dow = (new Date(Date.UTC(year, mon - 1, d)).getUTCDay() + 6) % 7;
      var end = Math.min(n, d + (6 - dow));
      out.push({ from: d, to: end, label: d === end ? String(d) : d + "–" + end });
      d = end + 1;
    }
    return out;
  }
  function servicesHtml() {
    if (!stays().length && !realOnly(state.remoteDemandes).length) return perh() + emptyHtml();
    var p = curPeriod();
    var future = periodFuture();
    var entries = serviceEntries();
    var s = servicesIn(p, entries);
    var roll = rollup(stays(), p, [ZENO]);
    var demands = demandStats(p);
    var basket = roll.count ? Math.round(s.total / roll.count) : 0;
    var perStay = roll.count ? Math.round(demands.total / roll.count * 10) / 10 : 0;
    var e = function (c) { return future ? "—" : esc(wholeIn(c, "EUR")); };
    var html = '<div class="kpis">'
      + tileC("Repas", e(s.repas)) + tileC("Chauffage", e(s.heat))
      + tileC("Massages & soins", e(s.massages)) + tileC("Transferts aéroport", e(s.transferts))
      + tileC("Activités", e(s.activites), future ? "" : esc("Quad " + amountText(whole(s.quad)) + " · Drom. " + amountText(whole(s.dromadaire))))
      + tileC("Total services", e(s.total), "", true) + "</div>";
    var repas = [], heat = [], labels = [], fut = [], hl = -1, sub, aria;
    if (state.mode === "annee") {
      for (var m = 1; m <= 12; m++) {
        var ms = servicesIn(periodOf(state.year, monthId(state.year, m)), entries);
        repas.push(Math.round(ms.repas / 100));
        heat.push(Math.round(ms.heat / 100));
        fut.push(futureMonth(state.year, m));
      }
      labels = LETTERS;
      if (state.year === THIS_YEAR) hl = Number(NOW.slice(5, 7)) - 1;
      sub = "Zen’O · en €";
      var last = fut.indexOf(true);
      aria = "Repas et chauffage par mois, année " + state.year + (last > 0 ? ", jusqu’à " + MONTH_FULL[last - 1] : "");
    } else {
      weeksOf(state.year, state.mon).forEach(function (w) {
        var from = monthId(state.year, state.mon) + "-" + pad(w.from);
        var ws = servicesIn({ start: from, end: w.to === daysIn(state.year, state.mon) ? p.end : monthId(state.year, state.mon) + "-" + pad(w.to + 1) }, entries);
        repas.push(Math.round(ws.repas / 100));
        heat.push(Math.round(ws.heat / 100));
        labels.push(w.label);
        fut.push(from > NOW);
      });
      sub = "Par semaine · en €";
      aria = "Repas et chauffage par semaine, " + MONTH_FULL[state.mon - 1] + " " + state.year;
    }
    html += '<div class="card gcard"><div class="gh"><h2>Repas et chauffage</h2><span class="sub">' + sub + "</span></div>"
      + '<div class="legend"><span><i style="background:' + C_REPAS + '"></i>Repas</span><span><i style="background:' + C_HEAT + '"></i>Chauffage</span></div>'
      + barChart({ w: 328, h: 72, pl: 32, pb: 18, pt: 6, gx: 5, gy: 3.5, ly: 69, series: [{ vals: repas, color: C_REPAS }, { vals: heat, color: C_HEAT }], labels: labels, future: fut, hl: hl, dim: false, grid: niceGrid(Math.max.apply(Math, repas.concat(heat)), 2), unit: "", bw: 0.3, attrs: 'width="328" height="72"', aria: aria })
      + "</div>";
    html += '<div class="card metrics"><p><span class="k">Panier moyen</span><b>' + (future ? "—" : esc(wholeIn(basket, "EUR"))) + '</b></p><p><span class="k">Demandes / séjour</span><b>' + (future ? "—" : esc(String(perStay).replace(".", ","))) + "</b></p></div>";
    var maxType = 0;
    demands.types.forEach(function (row) { if (row[1] > maxType) maxType = row[1]; });
    html += '<div class="card gcard"><div class="gh"><h2>Demandes par type</h2><span class="sub">' + demands.total + " au total · délai " + (demands.delayHours == null ? "—" : esc(demands.delayHours + " h")) + "</span></div>"
      + '<div class="types">' + demands.types.map(function (row) {
        return '<div class="type"><span class="tlab"><span>' + esc(row[0]) + "</span><em>" + row[1] + '</em></span><span class="bar"><span class="fill" style="width:' + (maxType ? Math.round(row[1] / maxType * 100) : 0) + '%"></span></span></div>';
      }).join("") + "</div></div>"
      + '<p class="note">Occup. : Séjours. Coûts : Dépenses.</p>';
    return perh() + html;
  }

  /* ---------- Dépenses v2 (Zen'O, Mois | Année) ---------- */
  // Ancien libellé enregistré avant le 29/11 (écritures m-AAAA-MM-nader) :
  // affiché « Nadera » ; réécrit en « Nadera » au prochain enregistrement du mois.
  var OLD_DETAIL = { Nader: "Nadera" };
  function expenseTitle(item) {
    var name = CATS[item.categorie] || item.categorie || "Dépense";
    var detail = OLD_DETAIL[item.detail] || item.detail;
    var full = detail ? name + " · " + detail : name;
    // Une ligne, jamais d'ellipse : un détail trop long est retiré.
    return full.length > 26 ? name : full;
  }
  function catsBlock(list, cls) {
    var by = {};
    CAT_ORDER.forEach(function (k) { by[k] = 0; });
    list.forEach(function (it) { if (it.categorie in by) by[it.categorie] += expCents(it); });
    var max = 0;
    CAT_ORDER.forEach(function (k) { if (by[k] > max) max = by[k]; });
    return '<div class="cats roomy">' + CAT_ORDER.map(function (k) {
      return '<div class="cat"><span class="tlab"><span>' + esc(CATS[k]) + "</span><em>" + esc(wholeIn(by[k], "EUR")) + '</em></span><span class="bar"><span class="fill" style="width:' + (max ? Math.round(by[k] / max * 100) : 0) + '%"></span></span></div>';
    }).join("") + "</div>";
  }
  function depensesHtml() {
    var yp = periodOf(state.year, "");
    var yearItems = expensesIn(yp);
    if (!yearItems.length && !stays().length) return perh() + emptyHtml();
    var mg = margeYear(state.year);
    var html = "";
    if (state.mode === "mois") {
      var mp = curPeriod();
      var items = expensesIn(mp);
      items.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      html += '<div class="kpis">' + tileC("Dépenses du mois", esc(wholeIn(sumExp(items), "EUR")), esc(items.length + " écriture" + (items.length > 1 ? "s" : "")))
        + tileC("Marge " + state.year, esc(wholeIn(mg.marge, "EUR")), "année · Zen’O") + "</div>";
      html += '<div class="card gcard cats-card"><div class="gh"><h2>Par catégorie</h2><span class="sub">' + esc(cap(MONTH_FULL[state.mon - 1])) + " · en €</span></div>" + catsBlock(items) + "</div>";
      html += '<div class="card gcard listcard"><div class="elist">' + (items.map(function (it) {
        var bill = it.facture_url
          ? '<button type="button" class="clipslot" data-facture="' + esc(it.id) + '" aria-label="Facture jointe">' + CLIP + "</button>"
          : '<span class="clipslot" role="img" aria-label="Sans facture"></span>';
        return '<a class="eline" href="depense.html?id=' + encodeURIComponent(it.id) + '"><svg class="picto" ' + SVG_LINE + ' aria-hidden="true">' + (ICONS[it.categorie] || ICONS.fournitures) + "</svg>"
          + '<span class="ttl">' + esc(expenseTitle(it)) + '</span><span class="when">' + esc(dayText(it.date)) + "</span><b>" + esc(wholeIn(expCents(it), "EUR")) + "</b>" + bill + "</a>";
      }).join("") || '<p class="empty">Aucune dépense ce mois.</p>') + "</div></div>";
    } else {
      html += '<div class="kpis trio">' + tileC("Recettes", esc(wholeIn(mg.rec, "EUR"))) + tileC("Dépenses", esc(wholeIn(mg.spent, "EUR"))) + tileC("Marge", esc(wholeIn(mg.marge, "EUR")), "", true) + "</div>";
      var dep = [], fut = [];
      for (var m = 1; m <= 12; m++) {
        var p = periodOf(state.year, monthId(state.year, m));
        dep.push(Math.round(sumExp(yearItems.filter(function (it) { return inRange(String(it.date || "").slice(0, 10), p); })) / 100));
        fut.push(futureMonth(state.year, m));
      }
      var last = fut.indexOf(true);
      html += '<div class="card gcard"><div class="gh"><h2>Dépenses</h2><span class="sub">Zen’O · en €</span></div>'
        + barChart({ w: 328, h: 72, pl: 36, pb: 18, pt: 6, gx: 5, gy: 3.5, ly: 69, series: [{ vals: dep, color: "#9C4F33" }], labels: LETTERS, future: fut, hl: state.year === THIS_YEAR ? Number(NOW.slice(5, 7)) - 1 : -1, dim: false, grid: niceGrid(Math.max.apply(Math, dep), 3), unit: "", bw: 0.46, attrs: 'width="328" height="72"', aria: "Dépenses par mois, année " + state.year + (last > 0 ? ", jusqu’à " + MONTH_FULL[last - 1] : "") })
        + "</div>";
      html += '<div class="card gcard"><div class="gh"><h2>Par catégorie</h2><span class="sub">' + esc(wholeIn(mg.spent, "EUR")) + " au total</span></div>" + catsBlock(yearItems) + "</div>";
    }
    html += '<p class="note">Zen’O seulement · en €. Recettes : séjours + services.</p>';
    return perh() + html;
  }

  function panel() {
    if (state.view === "services") return servicesHtml();
    if (state.view === "depenses") return depensesHtml();
    if (state.view === "sejours") return sejoursHtml();
    return resumeHtml();
  }
  function syncLine() {
    var text = state.refreshing ? "Mise à jour…" : (shell.stampShort ? shell.stampShort(state.at) : (shell.stampText ? shell.stampText(state.at) : ""));
    return '<div class="sync-row" data-sync><span data-stamp>' + esc(text) + '</span><button type="button" data-refresh' + (state.refreshing ? " disabled" : "") + ">Actualiser</button></div>";
  }
  function noteLine() {
    if (state.view === "resume") {
      var cur = dispCur(rollup(stays(), curPeriod(), selection(state.bien)), state.bien);
      return '<p class="note">' + (cur === "EUR" ? "Montants en €. La Tour est en MAD, jamais additionné." : "Montants en dirhams (" + esc(cur) + "), jamais additionnés aux euros.") + "</p>";
    }
    if (state.view === "sejours") return '<p class="note">Séjours annulés exclus. € et MAD jamais additionnés.</p>';
    return "";
  }
  function paint() {
    var root = document.querySelector("[data-stats]");
    root.className = "stats-v2 st-" + state.view + " is-" + state.mode;
    var compact = state.view === "services" || state.view === "depenses";
    root.innerHTML = '<header class="top"><h1>Stats</h1>'
      + (state.view === "depenses" ? '<a class="addbtn" href="depense.html?mois=' + esc(monthId(state.year, state.mon)) + '" aria-label="Ajouter une dépense">Ajouter</a>' : "") + "</header>"
      + '<div class="tabs4" role="tablist" aria-label="Vue">' + VIEWS.map(function (item) {
        var on = item[0] === state.view;
        return '<button type="button" role="tab" data-view="' + item[0] + '" aria-selected="' + (on ? "true" : "false") + '">' + item[1] + "</button>";
      }).join("") + "</div>"
      + panel()
      + (compact ? '<div class="foot">' + syncLine() + "</div>" : syncLine() + noteLine());
  }
  function openPeriod() {
    var sheet = document.querySelector("[data-sheet]");
    var html = '<p class="kicker">Année</p><div class="period-years">' + [2024, 2025, 2026, 2027].map(function (year) {
      return '<button type="button" class="statut-choice' + (year === state.year ? " is-current" : "") + '" data-year="' + year + '">' + year + "</button>";
    }).join("") + "</div>";
    if (state.mode === "mois") {
      html += '<p class="kicker">Mois ' + state.year + '</p><div class="period-months">' + MONTHS.map(function (name, index) {
        return '<button type="button" class="statut-choice' + (index + 1 === state.mon ? " is-current" : "") + '" data-smonth="' + monthId(state.year, index + 1) + '">' + esc(name) + "</button>";
      }).join("") + "</div>";
    }
    html += '<button type="button" class="ghost" data-sheet-close>Fermer</button>';
    sheet.setAttribute("aria-label", state.mode === "mois" ? "Choisir le mois" : "Choisir l’année");
    sheet.innerHTML = html;
    sheet.hidden = false;
    document.querySelector("[data-sheet-back]").hidden = false;
  }
  function closeSheet() {
    document.querySelector("[data-sheet]").hidden = true;
    document.querySelector("[data-sheet-back]").hidden = true;
  }
  function showPhoto(id) {
    var found = null;
    mergedExpenses().forEach(function (item) { if (item.id === id) found = item; });
    if (!found || !found.facture_url) return;
    document.querySelector("[data-photo-img]").src = found.facture_url;
    document.querySelector("[data-photo]").hidden = false;
  }
  function setYear(y) {
    state.year = y;
    loadExpenses(false);
  }
  function boot() {
    var root = document.querySelector("[data-stats]");
    if (!root || document.body.classList.contains("is-locked")) return;
    var asked = query("vue");
    var askedBien = query("bien");
    BIEN_FILTERS.forEach(function (item) { if (item[0] === askedBien) state.bien = askedBien; });
    VIEWS.forEach(function (v) { if (v[0] === asked) state.view = asked; });
    if (query("periode") === "annee") state.mode = "annee";
    root.addEventListener("click", function (event) {
      var view = event.target.closest("[data-view]");
      if (view) { state.view = view.getAttribute("data-view"); paint(); return; }
      var bien = event.target.closest("[data-bien]");
      if (bien) { state.bien = bien.getAttribute("data-bien"); paint(); return; }
      var mode = event.target.closest("[data-mode]");
      if (mode) { state.mode = mode.getAttribute("data-mode"); paint(); return; }
      var row = event.target.closest("tr[data-smonth]");
      if (row) { state.mode = "mois"; state.mon = Number(row.getAttribute("data-smonth").slice(5, 7)); paint(); window.scrollTo(0, 0); return; }
      if (event.target.closest("[data-details]")) { state.details = !state.details; paint(); return; }
      if (event.target.closest("[data-open-period]")) { openPeriod(); return; }
      if (event.target.closest("[data-refresh]")) { if (!state.refreshing) refresh(); return; }
      var facture = event.target.closest("[data-facture]");
      if (facture) { event.preventDefault(); showPhoto(facture.getAttribute("data-facture")); }
    });
    document.addEventListener("click", function (event) {
      var year = event.target.closest("[data-sheet] [data-year]");
      if (year) { setYear(Number(year.getAttribute("data-year"))); if (state.mode === "mois") openPeriod(); else closeSheet(); paint(); return; }
      var smonth = event.target.closest("[data-sheet] [data-smonth]");
      if (smonth) { state.mon = Number(smonth.getAttribute("data-smonth").slice(5, 7)); closeSheet(); paint(); return; }
      if (event.target.closest("[data-sheet-close]") || event.target.hasAttribute("data-sheet-back")) closeSheet();
      if (event.target.closest("[data-photo-close]") || event.target.hasAttribute("data-photo")) document.querySelector("[data-photo]").hidden = true;
    });
    paint();
    load(false);
  }
  /* Data from the daily cache (AdminShell.cachedGet), shown at once from the
     cache, refreshed over the network once a day or on « Actualiser ».
     stays-stats = all properties (also in TEST_MODE so the preview shows
     imported data); stays = Zen'O portal stays (services chauffage,
     fallback); demandes; dépenses of the year shown and the year before
     (tendance), one feed per year (depenses-<year>). */
  var FEEDS = [
    ["stays-stats", function () { return "action=stays-stats"; }, function (data) { if (data && data.ok && data.stays) state.statsStays = data.stays.map(apiStay); }],
    ["stays", function () { return "action=stays"; }, function (data) { if (data && data.ok) state.remoteStays = (data.stays || []).map(apiStay); }],
    ["demandes", function () { return "action=demandes"; }, function (data) { if (data && data.ok) state.remoteDemandes = data.items || []; }]
  ];
  function expenseFeeds() {
    var years = [state.year];
    if (state.year - 1 >= FIRST_YEAR) years.push(state.year - 1);
    return years.map(function (y) {
      return ["depenses-" + y, function () { return "action=depenses&year=" + y; }, function (data) { if (data && data.ok) state.exp[y] = data.depenses || []; }];
    });
  }
  // Zen'O rows must carry totalVoyageur: a cached answer without it (older
  // script) is refetched instead of reused.
  function hasTotals(data) {
    var list = (data && data.stays) || [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].portal !== false && !("totalVoyageur" in list[i])) return false;
    return true;
  }
  function fetchFeed(feed, force, done) {
    shell.cachedGet(feed[0], feed[1](), function (data, meta) {
      feed[2](data);
      if (meta && meta.at) stampFeed(feed[0], meta.at);
      if (done) done(meta);
      paint();
    }, { force: force, valid: feed[0].indexOf("stays") === 0 ? hasTotals : null });
  }
  function loadExpenses(force) {
    if (!shell.cachedGet) return;
    expenseFeeds().forEach(function (feed) {
      if (state.expAsked[feed[0]] && !force) return;
      state.expAsked[feed[0]] = true;
      fetchFeed(feed, force);
    });
  }
  // Dépense (depense.html) : dépenses des années demandées, depuis le même
  // cache du jour (depenses-<année>), sans dessiner Stats.
  function loadExpenseYears(years, done) {
    if (!shell.cachedGet) return;
    years.forEach(function (y, i) {
      if (y < FIRST_YEAR || years.indexOf(y) !== i) return;
      shell.cachedGet("depenses-" + y, "action=depenses&year=" + y, function (data) {
        if (data && data.ok) state.exp[y] = data.depenses || [];
        if (done) done();
      });
    });
  }
  function load(force) {
    if (!shell.cachedGet) { state.loading = 0; paint(); return; }
    state.loading = FEEDS.length;
    var first = {};
    FEEDS.forEach(function (feed) {
      fetchFeed(feed, force, function (meta) {
        if (shell.loadError) shell.loadError(meta && meta.error ? meta.result : null, function () { load(true); });
        if (!first[feed[0]]) { first[feed[0]] = true; state.loading = Math.max(0, state.loading - 1); }
      });
    });
    loadExpenses(force);
  }
  // Oldest update among the feeds (what the stamp shows).
  function stampFeed(name, at) {
    state.ats = state.ats || {};
    state.ats[name] = at;
    var list = Object.keys(state.ats).map(function (k) { return state.ats[k]; });
    state.at = Math.min.apply(Math, list);
  }
  function refresh() {
    state.refreshing = true;
    paint();
    var feeds = FEEDS.concat(expenseFeeds());
    var left = feeds.length;
    feeds.forEach(function (feed) {
      state.expAsked[feed[0]] = true;
      fetchFeed(feed, true, function () {
        left -= 1;
        if (!left) state.refreshing = false;
      });
    });
  }
  function apiStay(stay) {
    var source = sourceKey(stay.source, stay.agency);
    var kind = sourceKey(stay.source);
    var brut = 0;
    var frais = 0;
    var net = 0;
    if (stay.portal === false) {
      brut = stay.brut || 0;
      frais = stay.frais || 0;
      net = stay.net != null ? stay.net : brut - frais;
    } else if (kind === "Airbnb") {
      net = (stay.room || 0) - (stay.reduction || 0) - (stay.hostFee || 0);
      brut = (stay.room || 0) - (stay.reduction || 0);
      frais = stay.hostFee || 0;
    } else if (kind === "Booking") {
      brut = stay.total || 0;
      frais = (stay.commission || 0) + (stay.bank || 0);
      net = brut - frais;
    } else {
      brut = stay.tarif || 0;
      net = brut;
    }
    // Brut = what the guest paid (total_voyageur, cents) when the Sheet has
    // it. Net (payout) is unchanged; frais = brut - net keeps them coherent.
    if (stay.portal !== false && Number(stay.totalVoyageur) > 0) {
      brut = Number(stay.totalVoyageur);
      frais = brut - net;
    }
    // Dirham amounts (La Tour : MAD / DH / Dhs) stay in MAD, never
    // converted nor added to the euros (lot 29/11 : aucun taux pour
    // consolider les stats). Cents stay integers.
    var devise = stay.devise ? curOf(stay) : "";
    return {
      source: source, arrival: stay.arrival, departure: stay.departure, brut: brut, frais: frais, net: net,
      bien: stay.portal === false ? String(stay.bien || "Autre") : ZENO, devise: devise,
      // Zen'O brut check: the live script sends totalVoyageur (0 when the
      // Sheet cell is empty); an older deployment does not send it at all.
      brutSource: stay.portal === false ? "" : (!("totalVoyageur" in stay) ? "absent" : (Number(stay.totalVoyageur) > 0 ? "total" : "vide")), statut: stay.statut || "", a_completer: stay.a_completer || "", confirmed: true,
      poolDays: stay.poolDays || 0, poolRate: stay.poolRate || 0, jacuzziDays: stay.jacuzziDays || 0, jacuzziRate: stay.jacuzziRate || 0,
      id: String(stay.id || ""), encaisse_le: stay.encaisse_le || "", offerts: stay.offerts || "", origine: String(stay.origine || ""),
      free: !!stay.freeStay, demo: !!stay.demo || String(stay.nom || "").toLowerCase() === "famille démo" || stay.id === "FAMDEMO2812"
    };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.AdminStats = {
    CATS: CATS,
    RATE: RATE,
    all: mergedExpenses,
    loadExpenses: loadExpenseYears,
    readExtra: readExtra,
    saveExtra: function (bag) { try { localStorage.setItem(STORE, JSON.stringify(bag)); } catch (e) {} },
    money: money,
    todayIso: todayIso,
    rollup: rollup,
    periodOf: periodOf,
    selection: selection,
    sourceKey: sourceKey,
    apiStay: apiStay,
    curOf: curOf,
    moneyIn: moneyIn,
    niceGrid: niceGrid,
    weeksOf: weeksOf
  };
})();
