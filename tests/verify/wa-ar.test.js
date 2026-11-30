// Staff WhatsApp nouvelle_demande_v2 entirely in Arabic (Jedy 30/11).
// Each demande is built EXACTLY like the portal posts it (guest/js/requests.js:
// fields -> details, rows -> priceFreeRows -> details.resume, sheetPayload),
// with the choices read from the real pages (activites, menage, piscine,
// restauration). Graph calls are captured by the mock: nothing is sent.
"use strict";
const fs = require("fs");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { createBackend, addDays } = require("./backend");

const ROOT = path.join(__dirname, "..", "..");
const T = addDays(1);
const FSI = "⁨", PDI = "⁩";
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const formatDate = (iso) => { const p = iso.split("-"); return Number(p[2]) + " " + MONTHS[Number(p[1]) - 1] + " " + p[0]; };
const VILLA = "Villa Zen’O";

// ---------- page data (a new choice on a page = a new case here) ----------
function page(name) {
  return fs.readFileSync(path.join(ROOT, "guest", name), "utf8").replace(/<svg[\s\S]*?<\/svg>/g, "");
}
const attr = (tag, name) => { const m = tag.match(new RegExp("\\s" + name + "=\"([^\"]*)\"")); return m ? m[1].replace(/&amp;/g, "&") : null; };
const tags = (html, re) => html.match(re) || [];

const ACT = page("activites.html");
const ACTIVITIES = tags(ACT, /<input[^>]*name="activity"[^>]*>/g).map((t) => ({ value: attr(t, "value"), label: attr(t, "data-label"), duration: attr(t, "data-duration") || "" }));
const MIX = {};
// Each priced line (input with data-wa) belongs to the last data-mix block before it.
ACT.split(/(?=data-mix=")/).slice(1).forEach((chunk) => {
  MIX[chunk.match(/^data-mix="([^"]+)"/)[1]] = tags(chunk.split(/class="optlist/)[0], /<input type="hidden"[^>]*data-wa=[^>]*>/g).map((t) => ({ name: attr(t, "name"), price: Number(attr(t, "data-price")), seats: Number(attr(t, "data-seats")), wa: attr(t, "data-wa") }));
});
const SCOPES = tags(page("menage.html"), /<input[^>]*name="scope"[^>]*>/g).map((t) => ({ value: attr(t, "value"), label: attr(t, "data-label") }));
const AREAS = tags(page("piscine.html"), /<button[^>]*data-clean="[^"]*"[^>]*>/g).map((t) => ({ value: attr(t, "data-clean"), label: attr(t, "data-label") }));
const RESTO = page("restauration.html");
const SALADS = tags(RESTO, /data-salad="[^"]*"/g).map((t) => t.slice(12, -1).replace(/&amp;/g, "&"));
const DISHES = tags(RESTO, /<li class="dish"[^>]*>/g).map((t) => ({ cat: attr(t, "data-cat"), label: attr(t, "data-label") }));

test("page data found (guards the parsers above)", () => {
  assert.deepEqual(ACTIVITIES.map((a) => a.value), ["quad", "dromadaire", "cheval"]);
  assert.deepEqual(Object.keys(MIX), ["quad", "dromadaire"]);
  assert.equal(MIX.quad.length, 2);
  assert.ok(SCOPES.length >= 2 && AREAS.length >= 3 && SALADS.length >= 3 && DISHES.length >= 10);
});

// ---------- portal logic (copied from guest/js/requests.js) ----------
const MONEY_RE = /€|\b(eur|euros?|dhs?|mad)\b/i;
const MONEY_LABELS = /^(total|supplément|prix|tarif|montant)\b/i;
function priceFreeRows(rows) {
  const out = [];
  rows.forEach((row) => {
    if (MONEY_LABELS.test(row[0]) && (/^\S+$/.test(row[0]) || MONEY_RE.test(row[1]))) return;
    const value = String(row[1]).split(/\s+·\s+/).filter((part) => !MONEY_RE.test(part)).join(" · ");
    let label = String(row[0]).replace(MONEY_LABELS, "").replace(/^\s+/, "");
    label = label.charAt(0).toUpperCase() + label.slice(1);
    if (value) out.push([label, value]);
  });
  return out;
}
function payload(b, id, service, sousType, destinataire, fields, rows, staffRows, total) {
  const details = { token: "tok" + id };
  Object.keys(fields).forEach((k) => { details[k] = fields[k]; });
  const r = staffRows || priceFreeRows(rows);
  if (r.length) details.resume = r.map((row) => row[0] + " : " + row[1]).join("\n");
  details.booking_id = b.STAY_ID;
  return { stay: b.STAY_ID, k: b.key, id, token: "tok" + id, date_creation: new Date().toISOString(), service, sous_type: sousType,
    nom_client: "Invité", details, total_dh: total == null ? "" : total, destinataire };
}
const moneyFr = (n) => n + " MAD";

function activity(b, id, kind, counts, riders, comment) {
  const chosen = ACTIVITIES.find((a) => a.value === kind);
  const priced = kind === "quad" || kind === "dromadaire";
  const noun = { quad: ["quad", "quads"], dromadaire: ["dromadaire", "dromadaires"] }[kind];
  const lines = priced ? MIX[kind].map((i) => ({ count: counts[i.name] || 0, price: i.price, seats: i.seats, wa: i.wa, sum: (counts[i.name] || 0) * i.price })) : [];
  const vehicles = lines.reduce((s, l) => s + l.count, 0);
  const people = lines.reduce((s, l) => s + l.count * l.seats, 0);
  const total = lines.reduce((s, l) => s + l.sum, 0);
  const fields = { activity: kind, activity_label: chosen.label, duration: chosen.duration, lines, vehicles: priced ? vehicles : "", people: priced ? people : "",
    riders: priced ? "" : riders, date: T, time: "10:00", pickup: VILLA, comment: comment || "" };
  const rows = [["Activité", chosen.label]];
  if (chosen.duration) rows.push(["Durée", chosen.duration]);
  if (priced) {
    lines.forEach((l) => { if (l.count) rows.push([l.wa, l.count + " · " + moneyFr(l.sum)]); });
    rows.push(["Total " + noun[1], vehicles + " " + (vehicles > 1 ? noun[1] : noun[0]) + ", " + people + " " + (people > 1 ? "personnes" : "personne")]);
  } else rows.push(["Personnes", String(riders)]);
  rows.push(["Date", formatDate(T)], ["Heure", "10:00"], ["Départ", VILLA]);
  if (priced && vehicles) rows.push(["Total", moneyFr(total)]);
  if (comment) rows.push(["Note", comment]);
  return { body: payload(b, id, "activites", kind, "Khalid", fields, rows, null, priced && vehicles ? total : null), total, people: priced ? people : riders };
}
function menage(b, id, scope) {
  const s = SCOPES.find((x) => x.value === scope);
  const fields = { scope: s.value, scope_label: s.label, date: T, time: "11:00", comment: "" };
  const rows = [["Périmètre", s.label], ["Date", formatDate(T)], ["Heure", "11:00"]];
  return { body: payload(b, id, "menage", scope === "chambres" ? "chambres" : "maison", "Nadera", fields, rows, null, null) };
}
function pool(b, id, areas) {
  const chosen = AREAS.filter((a) => areas.includes(a.value));
  const labels = chosen.map((a) => a.label);
  const fields = { areas: chosen.map((a) => a.value), areas_label: labels.join(", "), date: T, time: "09:00", comment: "" };
  const rows = [["Entretien", labels.join(", ")], ["Date", formatDate(T)], ["Heure", "09:00"]];
  return { body: payload(b, id, "piscine", "nettoyage", "Khalid", fields, rows, null, null) };
}
const MEAL_NAMES = { breakfast: "Petit-déjeuner", lunch: "Déjeuner", dinner: "Dîner" };
function meal(b, id, kind, dishes, salads) {
  const bf = kind === "breakfast";
  const time = { breakfast: "09:30", lunch: "12:30", dinner: "19:00" }[kind];
  const label = { breakfast: "9 h 30", lunch: "12 h 30", dinner: "19 h" }[kind];
  const fields = { meal: kind, meal_label: MEAL_NAMES[kind], date: T, time, time_label: label, eggs: bf ? { dur: 2, brouille: 1, au_plat: 0 } : null,
    eggs_label: bf ? "2 Dur, 1 Brouillé" : "", salads, dishes, people: 4, adults: 2, children: 2, enfants_4_11: 1, enfants_moins_4: 1,
    extras: bf ? { fruit_bowl: true, tajine_eggs: 2 } : null, allergies: "", supplement_dh: 0 };
  const staff = [["Repas", MEAL_NAMES[kind]], ["Date", formatDate(T)], ["Heure", label]];
  if (bf) staff.push(["Œufs", "2 Dur, 1 Brouillé"]);
  staff.push(["Personnes", "4"], ["Adultes", "2"], ["Enfants 4 à 11 ans", "1"], ["Enfants moins de 4 ans", "1"]);
  if (bf) staff.push(["Coupe de fruits frais", "1"], ["Œufs façon tajine", "2"]);
  if (salads.length) staff.push(["Salades", salads.join(", ")]);
  dishes.forEach((d) => staff.push([d.label, String(d.count)]));
  return { body: payload(b, id, "restauration", kind, "Fouzia", fields, [], staff, 60) };
}

// ---------- checks ----------
function send(b, req) {
  const n = b.whatsapp.length;
  const r = JSON.parse(b.box.ctx.doPost({ postData: { contents: JSON.stringify(req.body) } }).text);
  assert.equal(r.ok, true, JSON.stringify(r));
  const sent = b.whatsapp.slice(n);
  assert.ok(sent.length >= 1, "template sent (mocked)");
  return sent.map((m) => m.payload.template.components[0].parameters.map((p) => p.text));
}
// No Latin letter left once the allowed parts are removed: the guest's name,
// « MAD » / « € », digits and hours (digits are not letters anyway).
function assertArabic(params, what) {
  params.forEach((p, i) => {
    const rest = p.replace(/Léa Bernard/g, "").replace(/\bMAD\b|€/g, "");
    assert.doesNotMatch(rest, /[A-Za-zÀ-ÖØ-öø-ÿŒœ]/, what + " {{" + (i + 1) + "}} has Latin text: " + p);
  });
}

test("activités: every experience, every quantity mix, in Arabic with the price", () => {
  const b = createBackend();
  const cases = [
    ["quad", { quad1: 1 }], ["quad", { quad2: 1 }], ["quad", { quad1: 2, quad2: 1 }], ["quad", { quad2: 3 }],
    ["dromadaire", { drom1: 1 }], ["dromadaire", { drom2: 2 }], ["dromadaire", { drom1: 1, drom2: 1 }],
    ["cheval", null, 1], ["cheval", null, 3],
  ];
  cases.forEach(([kind, counts, riders], i) => {
    const req = activity(b, "act" + i, kind, counts || {}, riders);
    send(b, req).forEach((p) => {
      const what = "activites " + kind + " " + JSON.stringify(counts || riders);
      assertArabic(p, what);
      assert.equal(p[0], "الأنشطة");
      assert.match(p[4], /^النشاط : جولة /, what);
      assert.match(p[4], /الانطلاق : من الفيلا/, what);
      assert.equal(p[3], String(req.people), what + ": persons");
      if (req.total) assert.ok(p[4].includes("الثمن الإجمالي : " + FSI + req.total + " MAD" + PDI), what + ": price kept for Khalid: " + p[4]);
      else assert.doesNotMatch(p[4], /MAD/, what + ": no price on request (cheval)");
      assert.equal(p[5], "—");
    });
  });
});

test("activités: exact Arabic body for 2 quads 1 personne + 1 quad 2 personnes", () => {
  const b = createBackend();
  const [p] = send(b, activity(b, "actx", "quad", { quad1: 2, quad2: 1 }));
  assert.equal(p[4], ["النشاط : جولة بالكواد", "المدة : ساعة واحدة", "كواد لشخص واحد : 2 (" + FSI + "600 MAD" + PDI + ")",
    "كواد لشخصين : 1 (" + FSI + "350 MAD" + PDI + ")", "عدد الكواد : 3", "الانطلاق : من الفيلا", "الثمن الإجمالي : " + FSI + "950 MAD" + PDI].join(" ⬥ "));
  assert.equal(p[3], "4");
});

test("activités fallback (old demande, resume only): still Arabic, price from total_dh", () => {
  const b = createBackend();
  [["quad", { quad1: 1, quad2: 1 }], ["dromadaire", { drom2: 1 }], ["cheval", null, 2]].forEach(([kind, counts, riders], i) => {
    const req = activity(b, "old" + i, kind, counts || {}, riders);
    const d = req.body.details;
    req.body.details = { token: d.token, booking_id: d.booking_id, date: d.date, time: d.time, resume: d.resume };
    send(b, req).forEach((p) => {
      assertArabic(p, "fallback " + kind);
      assert.equal(p[3], String(req.people));
      if (req.total) assert.ok(p[4].includes(req.total + " MAD"), "fallback price: " + p[4]);
    });
  });
});

test("durations in Arabic (hours, minutes, half day, day)", () => {
  const ctx = createBackend().box.ctx;
  const cases = { "1 heure": "ساعة واحدة", "2 heures": "ساعتان", "3 heures": "3 ساعات", "1 h 30": "ساعة واحدة و30 دقيقة", "30 minutes": "30 دقيقة",
    "45 min": "45 دقيقة", "Demi-journée": "نصف يوم", "Journée": "يوم كامل", "2 jours": "يومان", "": "" };
  for (const [fr, ar] of Object.entries(cases)) assert.equal(ctx.waDurationAr_(fr), ar, fr);
});

test("ménage: every scope of the page in Arabic", () => {
  const b = createBackend();
  const expect = { maison: "النطاق : المنزل كامل", chambres: "النطاق : الغرف فقط" };
  SCOPES.forEach((s, i) => {
    assert.ok(expect[s.value], "scope " + s.value + " has an Arabic expectation");
    send(b, menage(b, "men" + i, s.value)).forEach((p) => {
      assertArabic(p, "menage " + s.value);
      assert.equal(p[0], "التنظيف");
      assert.equal(p[4], expect[s.value]);
    });
    // Fallback: resume only.
    const old = menage(b, "menold" + i, s.value);
    old.body.details = { token: old.body.details.token, booking_id: b.STAY_ID, date: T, time: "11:00", resume: old.body.details.resume };
    send(b, old).forEach((p) => assert.equal(p[4], expect[s.value]));
  });
});

test("piscine & jacuzzi: piscine, jacuzzi, both, all → « تنظيف … », routed to Khalid's service", () => {
  const b = createBackend();
  const expect = { piscine: "تنظيف المسبح", jacuzzi: "تنظيف الجاكوزي", jardin: "تنظيف الحديقة" };
  const sets = AREAS.map((a) => [a.value]).concat([["piscine", "jacuzzi"], AREAS.map((a) => a.value)]);
  sets.forEach((areas, i) => {
    const want = AREAS.filter((a) => areas.includes(a.value)).map((a) => expect[a.value]).join("، ");
    send(b, pool(b, "pool" + i, areas)).forEach((p) => {
      assertArabic(p, "piscine " + areas);
      assert.equal(p[0], "المسبح والجاكوزي والحديقة");
      assert.equal(p[4], want);
      assert.doesNotMatch(p[4], /الصيانة/);
    });
    const old = pool(b, "poolold" + i, areas);
    old.body.details = { token: old.body.details.token, booking_id: b.STAY_ID, date: T, time: "09:00", resume: old.body.details.resume };
    send(b, old).forEach((p) => assert.equal(p[4], want, "fallback " + areas));
  });
  const [jac] = send(b, pool(b, "pooljac", ["jacuzzi"]));
  assert.equal(jac[4], "تنظيف الجاكوزي");
});

test("restauration: the 3 meals, every dish and salad of the menu, Arabic and no price", () => {
  const b = createBackend();
  const all = DISHES.map((d, i) => ({ label: d.label, cat: d.cat, count: (i % 3) + 1 }));
  [["breakfast", [], []], ["lunch", all.slice(0, 5), SALADS.slice(0, 2)], ["dinner", all.slice(5), SALADS.slice(1)]].forEach(([kind, dishes, salads], i) => {
    send(b, meal(b, "meal" + i, kind, dishes, salads)).forEach((p) => {
      assertArabic(p, "restauration " + kind);
      assert.equal(p[0], "المطعم");
      assert.doesNotMatch(p.join(" "), /MAD|€|\b60\b/, kind + ": no price");
      assert.equal(p[3], "4 (2 كبار، 1 طفل 4-11 سنة، 1 طفل أقل من 4 سنوات)");
    });
  });
});

test("guest note stays as typed, isolated, in {{6}} only", () => {
  const b = createBackend();
  const [p] = send(b, activity(b, "actnote", "cheval", {}, 2, "Débutants"));
  assert.equal(p[5], FSI + "Débutants" + PDI);
  assertArabic(p.slice(0, 5), "activites with note");
});

test("service outside the staff template: WhatsApp_log « non envoyé », no API call", () => {
  const b = createBackend();
  const n = b.whatsapp.length;
  const body = { stay: b.STAY_ID, k: b.key, id: "mas1", token: "tokmas1", date_creation: new Date().toISOString(), service: "massage", sous_type: "relaxant",
    nom_client: "Invité", total_dh: "", destinataire: "Massages & soins", details: { booking_id: b.STAY_ID, token: "tokmas1", date: T, time: "11:00", resume: "Soin : Massage relaxant" } };
  assert.equal(JSON.parse(b.box.ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text).ok, true);
  assert.equal(b.whatsapp.length, n, "no Graph call");
  const log = b.box.sheets.WhatsApp_log;
  assert.ok(log, "WhatsApp_log written");
  const rows = log.getRange(2, 1, log.getLastRow() - 1, 13).getValues().filter((r) => r[11] === "mas1");
  assert.equal(rows.length, 1);
  assert.equal(rows[0][1], "envoi");
  assert.equal(rows[0][3], "non envoyé");
  assert.equal(rows[0][12], "service hors modèle staff");
  assert.equal(rows[0][4], "", "no recipient");
});

test("TEST_WA_NUMBER (production gate) still sends every service to the test number only", () => {
  const b = createBackend({ props: { TEST_WA_NUMBER: "33600000099" } });
  b.box.ctx.ADMIN_TEST_MODE = false;
  const reqs = [activity(b, "g1", "quad", { quad1: 1 }), menage(b, "g2", "maison"), pool(b, "g3", ["piscine", "jacuzzi"]), meal(b, "g4", "lunch", [{ label: DISHES[0].label, cat: DISHES[0].cat, count: 1 }], [])];
  reqs.forEach((req) => {
    const n = b.whatsapp.length;
    assert.equal(JSON.parse(b.box.ctx.doPost({ postData: { contents: JSON.stringify(req.body) } }).text).ok, true);
    const sent = b.whatsapp.slice(n);
    assert.deepEqual(sent.map((m) => m.payload.to), ["33600000099"], req.body.service + " (restauration has 2 staff) → test number once");
  });
});
