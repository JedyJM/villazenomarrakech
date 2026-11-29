// Staff WhatsApp, Meta template nouvelle_demande_v2 (Code v21 of the private repo,
// STAGING). Graph calls are captured by the backend mock (UrlFetchApp): nothing is
// sent, no token is read. Checks the exact payload: name, language, 6 one-line
// body parameters in order, no button component.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createBackend, addDays } = require("./backend");

const T = addDays(1);
const DMY = T.slice(8, 10) + "/" + T.slice(5, 7) + "/" + T.slice(0, 4);
const FSI = "⁨", PDI = "⁩", SEP = " ⬥ ";
const when = (hhmm) => new RegExp("^(غدا |اليوم )?" + FSI + DMY.replace(/\//g, "\\/") + PDI + " " + FSI + hhmm + PDI + "$");

function post(b, id, extra) {
  const body = Object.assign({ stay: b.STAY_ID, k: b.key, id, token: "tok" + id, date_creation: new Date().toISOString(), nom_client: "Invité", total_dh: "" }, extra);
  body.details = Object.assign({ booking_id: b.STAY_ID, token: "tok" + id }, extra.details);
  return JSON.parse(b.box.ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);
}
function sendOne(b, id, spec) {
  const n = b.whatsapp.length;
  assert.equal(post(b, id, spec).ok, true);
  return b.whatsapp.slice(n);
}
function checkShape(m) {
  assert.match(m.url, /\/messages$/);
  const t = m.payload.template;
  assert.equal(m.payload.type, "template");
  assert.equal(t.name, "nouvelle_demande_v2");
  assert.equal(t.language.code, "ar_MA", "arabe MAR");
  assert.deepEqual(t.components.map((c) => c.type), ["body"], "body only: no button component (quick reply)");
  const params = t.components[0].parameters;
  assert.equal(params.length, 6);
  params.forEach((p, i) => {
    assert.equal(p.type, "text");
    assert.ok(p.text.length > 0, "param " + (i + 1) + " never empty");
    assert.doesNotMatch(p.text, /[\r\n\t]| {2,}/, "param " + (i + 1) + " on one line");
  });
  const texts = params.map((p) => p.text);
  assert.doesNotMatch(texts.join(" "), /€|\bEUR\b|\bDH\b|\bMAD\b/i, "no price");
  assert.doesNotMatch(JSON.stringify(m.payload), /Invit|token|tok[a-z]/i, "no placeholder name, no token");
  return texts;
}

test("v2 breakfast: eggs + note → service, guest, date, persons, details, notes", () => {
  const b = createBackend();
  const sent = sendOne(b, "v2bf", { service: "restauration", sous_type: "breakfast", destinataire: "Fouzia", total_dh: 50, details: {
    meal: "breakfast", date: T, time: "09:30", time_label: "9 h 30", people: 4, adults: 2, children: 2, enfants_4_11: 1, enfants_moins_4: 1,
    eggs: { dur: 2, brouille: 1, au_plat: 1 }, eggs_label: "2 Dur, 1 Brouillé, 1 Au plat",
    resume: ["Repas : Petit-déjeuner", "Date : demain", "Heure : 9 h 30", "Œufs : 2 Dur, 1 Brouillé, 1 Au plat", "Personnes : 4", "Adultes : 2",
      "Enfants 4 à 11 ans : 1", "Enfants moins de 4 ans : 1", "Total : 4 personnes · 50 €", "Allergies ou demandes : Sans gluten"].join("\n") } });
  assert.equal(sent.length, 1);
  const p = checkShape(sent[0]);
  assert.equal(p[0], "المطعم");
  assert.equal(p[1], "Léa Bernard");
  assert.match(p[2], when("09:30"));
  assert.equal(p[3], "4 (2 كبار، 1 طفل 4-11 سنة، 1 طفل أقل من 4 سنوات)");
  assert.equal(p[4], "الفطور" + SEP + "البيض : 2 مسلوق، 1 مخفوق، 1 مقلي");
  assert.equal(p[5], FSI + "Sans gluten" + PDI);
});

test("v2 housekeeping: no persons → « — », scope in details, note in {{6}}", () => {
  const b = createBackend();
  const p = checkShape(sendOne(b, "v2men", { service: "menage", sous_type: "maison", destinataire: "Nadera", details: {
    scope: "maison", scope_label: "Toute la maison", date: T, time: "10:00", resume: "Périmètre : Toute la maison\nNote : Merci de passer après la piscine" } })[0]);
  assert.equal(p[0], "التنظيف");
  assert.match(p[2], when("10:00"));
  assert.equal(p[3], "—");
  assert.equal(p[4], "النطاق : Toute la maison");
  assert.equal(p[5], FSI + "Merci de passer après la piscine" + PDI);
});

test("v2 lunch with an empty note: notes « — », dishes and salads in details", () => {
  const b = createBackend();
  const p = checkShape(sendOne(b, "v2lun", { service: "restauration", sous_type: "lunch", destinataire: "Fouzia", total_dh: 30, details: {
    meal: "lunch", date: T, time: "12:30", time_label: "12 h 30", people: 2, adults: 2,
    resume: ["Repas : Déjeuner", "Personnes : 2", "Adultes : 2", "Salades : Tomates & oignons", "Tajine végétarien : 2", "Total : 2 personnes · 30 €", "Allergies ou demandes : "].join("\n") } })[0]);
  assert.match(p[2], when("12:30"));
  assert.equal(p[3], "2 (2 كبار)");
  assert.equal(p[4], "الغداء" + SEP + "السلطات : سلطة الطماطم والبصل" + SEP + "طاجين نباتي : 2");
  assert.equal(p[5], "—");
});

test("v2 massage: provider service, opened by the guest (wa.me) → no staff template", () => {
  const b = createBackend();
  assert.equal(sendOne(b, "v2mas", { service: "massage", sous_type: "relaxant", destinataire: "Massages & soins", details: { date: T, time: "11:00", resume: "Soin : Massage relaxant" } }).length, 0);
});

test("v2 staging guard unchanged: only TEST_WA_NUMBER, nothing without it", () => {
  const spec = { service: "menage", sous_type: "maison", destinataire: "Nadera", details: { scope: "maison", date: T, time: "10:00", resume: "Périmètre : Toute la maison" } };
  const on = createBackend({ props: { STAGING: "true", TEST_WA_NUMBER: "33600000099" } });
  const sent = sendOne(on, "v2s1", spec);
  assert.deepEqual(sent.map((m) => m.payload.to), ["33600000099"]);
  checkShape(sent[0]);
  const off = createBackend({ props: { STAGING: "true" } });
  assert.equal(sendOne(off, "v2s2", spec).length, 0);
});
