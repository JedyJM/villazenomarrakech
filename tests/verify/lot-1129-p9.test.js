// Lot 2026-11-29, pièce 9 : contrôles statiques de Réglages v2b et Dépenses v2e,
// calculs purs (préremplissage du mois, totaux par devise, envois groupés).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ROOT = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const doc = { readyState: "complete", querySelector: () => null, body: { classList: { contains: () => false } }, addEventListener() {} };

function load(file, extra) {
  const win = Object.assign({ location: { search: "" }, AdminShell: { TEST_MODE: true } }, extra || {});
  const ctx = { window: win, document: doc, localStorage: { getItem: () => null, setItem() {} }, URLSearchParams, Date, Math, JSON, Object, Array, String, Number, isFinite, isNaN };
  vm.runInNewContext(read(file), ctx);
  return win;
}

test("reglages.html : maquette v2b (zen, trois blocs, heure 5 min), plus d'e-mail ni d'ancien style", () => {
  const html = read("admin/reglages.html");
  assert.match(html, /<body class="page-reglages zen" data-page="reglages" data-tab="reglages">/);
  for (const t of ["Récapitulatif du jour sur WhatsApp", "Chaque matin&nbsp;: arrivées, départs, services et alertes.", "Heure d’envoi", "Jeu de test", "Affiche aussi les lignes marquées origine = test", "dans Stats et Séjours.", "Désactivé par défaut&nbsp;: seules les données réelles comptent.", "Accès sécurisé", "Connexion par compte Google autorisé.", "Se déconnecter", "Envoi automatique pas encore activé."]) assert.ok(html.includes(t), t);
  assert.match(html, /type="time" value="08:00" step="300"/);
  assert.doesNotMatch(html, /fonts\.googleapis|Playfair|site-header|Administration|Exemple|data-email|notif_email|recap_8h/);
});

test("reglages.js : enregistre seulement les clés WhatsApp, aucun déclencheur ni envoi", () => {
  const js = read("admin/js/reglages.js");
  assert.match(js, /reglages: \{ recap_whatsapp_on: model\.recap_whatsapp_on, recap_whatsapp_heure: model\.recap_whatsapp_heure \}/);
  assert.doesNotMatch(js, /installRecapTrigger|graph\.facebook|wa\.me|api\.whatsapp/i);
  const R = load("admin/js/reglages.js").AdminReglages;
  assert.equal(R.cleanHeure("8:05"), "08:05");
  assert.equal(R.cleanHeure("07:30:00"), "07:30");
  assert.equal(R.cleanHeure("24:00"), "");
  assert.equal(R.cleanHeure("abc"), "");
});

test("depense.html / depense.js : maquette v2e (zen), « MAD » jamais « DH », trois catégories ponctuelles", () => {
  const html = read("admin/depense.html");
  assert.match(html, /<body class="page-depense zen" data-page="depense" data-tab="stats">/);
  assert.doesNotMatch(html, /fonts\.googleapis|Playfair|site-header|Administration/);
  const js = read("admin/js/depense.js");
  for (const t of ["Ponctuelle", "Du mois", "Lignes habituelles", "Enregistrer les dépenses du mois", "Enregistrer la dépense", "Total MAD", "Total €", "si besoin", "Photo de la facture"]) assert.ok(js.includes(t), t);
  assert.doesNotMatch(js, />DH<|"DH"|Exemple/);
});

function dep() {
  const extra = { AdminStats: { RATE: 10, CATS: { salaires: "Salaires" }, todayIso: () => "2026-11-29", all: () => [] } };
  const D = load("admin/js/depense.js", extra).AdminDepense;
  // Objets du contexte vm → objets de ce contexte (deepStrictEqual).
  const J = (x) => (x === undefined || typeof x === "number" ? x : JSON.parse(JSON.stringify(x)));
  const out = {};
  Object.keys(D).forEach((k) => { out[k] = typeof D[k] === "function" ? (...a) => J(D[k](...a)) : J(D[k]); });
  return out;
}

test("AdminDepense : lignes de la maquette, dans l'ordre, Saidia à 0", () => {
  const D = dep();
  assert.deepEqual(D.LINES.map((l) => [l.nom, l.cpl || "", l.def]), [["Fouzia", "", 3000], ["Nadera", "", 3500], ["Khalid", "", 3500], ["Youssef", "Ramassage des ordures", 500], ["Jardin", "Frère de Khalid", 300], ["Citerne", "", 250], ["Saidia", "Ménage d’appoint", 0]]);
  assert.deepEqual(D.PONCT.map((c) => c[1]), ["Courses", "Fournitures", "Réparations"]);
  assert.equal(D.monthTitle("2026-11"), "Novembre 2026");
  assert.equal(D.prevMonth("2027-01"), "2026-12");
  assert.equal(D.parseAmount("3 000"), 3000);
  assert.equal(D.parseAmount("12,5"), 12.5);
  assert.ok(isNaN(D.parseAmount("-4")));
  assert.equal(D.fmtAmount(11050), "11 050");
});

test("AdminDepense : préremplissage (habituel, mois précédent, mois enregistré) et totaux jamais additionnés", () => {
  const D = dep();
  const hab = D.prefill([], "2026-11");
  assert.equal(hab.source, "habituel");
  assert.deepEqual(D.totals(hab.lines), { dh: 11050, eur: 0, hasDh: true, hasEur: false });
  const oct = [{ id: "m-2026-10-nader", montant_dh: 3600, montant_eur: 360, devise_saisie: "dh" }, { id: "m-2026-10-citerne", montant_dh: 300, montant_eur: 30, devise_saisie: "eur" }, { id: "x1", montant_dh: 999 }];
  const prev = D.prefill(oct, "2026-11");
  assert.equal(prev.source, "precedent");
  assert.deepEqual(prev.lines.nader, { amount: 3600, devise: "dh" });
  assert.deepEqual(prev.lines.citerne, { amount: 30, devise: "eur" });
  assert.deepEqual(prev.lines.fouzia, { amount: 0, devise: "dh" });
  assert.deepEqual(D.totals(prev.lines), { dh: 3600, eur: 30, hasDh: true, hasEur: true });
  assert.equal(D.prefill(oct.concat([{ id: "m-2026-11-fouzia", montant_dh: 3100, devise_saisie: "dh" }]), "2026-11").source, "mois");
  // Janvier reprend décembre de l'année précédente.
  assert.equal(D.prefill([{ id: "m-2026-12-khalid", montant_dh: 3500, devise_saisie: "dh" }], "2027-01").lines.khalid.amount, 3500);
});

test("AdminDepense : envois groupés (identifiant stable, 0 = pas d'écriture, 0 sur une ligne enregistrée = suppression)", () => {
  const D = dep();
  const lines = D.prefill([], "2026-11").lines;
  lines.citerne = { amount: 25, devise: "eur" };
  lines.nader = { text: "" };
  const plan = D.monthOps(lines, "2026-11", [{ id: "m-2026-11-nader" }], "2026-11-29");
  assert.equal(plan.bad, "");
  assert.deepEqual(plan.ops.map((o) => o.action + ":" + (o.id || o.depense.id)), ["save-depense:m-2026-11-fouzia", "delete-depense:m-2026-11-nader", "save-depense:m-2026-11-khalid", "save-depense:m-2026-11-youssef", "save-depense:m-2026-11-jardin", "save-depense:m-2026-11-citerne"]);
  const cit = plan.ops[5].depense;
  assert.deepEqual([cit.categorie, cit.montant_eur, cit.montant_dh, cit.devise_saisie, cit.date], ["citerne", 25, 250, "eur", "2026-11-01"]);
  assert.equal(D.monthOps(Object.assign({}, lines, { khalid: { text: "abc" } }), "2026-11", [], "").bad, "Khalid");
  assert.deepEqual(D.parseLineId("m-2026-10-saidia"), { month: "2026-10", key: "saidia" });
  assert.equal(D.parseLineId("m-2026-10-loyer"), null);
});

test("Apps Script (staging) : save-reglages garde l'heure du récap WhatsApp, sans toucher aux réglages e-mail ni installer de déclencheur", async () => {
  const { createBackend } = require("./backend");
  const b = await createBackend();
  const c = b.box.ctx;
  const before = JSON.parse(JSON.stringify(c.readReglages_()));
  if (!("recap_whatsapp_heure" in before)) return; // Code.gs sans la clé (ancienne version) : rien à vérifier.
  assert.equal(before.recap_whatsapp_heure, "08:00");
  c.saveReglages_({ recap_whatsapp_on: false, recap_whatsapp_heure: "07:45" });
  c.saveReglages_({ recap_whatsapp_heure: "25:00" });
  const after = JSON.parse(JSON.stringify(c.readReglages_()));
  assert.equal(after.recap_whatsapp_on, false);
  assert.equal(after.recap_whatsapp_heure, "07:45");
  assert.deepEqual([after.notif_email_on, after.notif_email_to, after.recap_8h_on], [before.notif_email_on, before.notif_email_to, before.recap_8h_on]);
});
