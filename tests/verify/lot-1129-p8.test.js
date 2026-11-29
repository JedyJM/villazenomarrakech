// Lot 2026-11-29, pièce 8 : contrôles statiques de Stats (Résumé v1,
// Séjours v3, Services v3, Dépenses v2) et calculs purs (AdminStats).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ROOT = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

function loadStats() {
  const win = { location: { search: "" }, AdminShell: { TEST_MODE: true } };
  const doc = { readyState: "complete", querySelector: () => null, body: { classList: { contains: () => false } }, addEventListener() {} };
  const ctx = { window: win, document: doc, localStorage: { getItem: () => null, setItem() {} }, URLSearchParams, Date, Math, JSON, Object, Array, String, Number };
  vm.runInNewContext(read("admin/js/stats.js"), ctx);
  return win.AdminStats;
}

test("stats.html : style des maquettes admin (zen, polices locales), plus d'en-tête Administration", () => {
  const html = read("admin/stats.html");
  assert.match(html, /<body class="page-stats zen" data-page="stats" data-tab="stats">/);
  assert.match(html, /<main class="stats-v2" data-stats><\/main>/);
  assert.doesNotMatch(html, /fonts\.googleapis|Playfair|site-header|Administration|Exemple/);
});

test("stats.js : quatre onglets, bascule Mois | Année, textes de la maquette, jamais « DH »", () => {
  const js = read("admin/js/stats.js");
  assert.match(js, /\[\["resume", "Résumé"\], \["sejours", "Séjours"\], \["services", "Services"\], \["depenses", "Dépenses"\]\]/);
  assert.match(js, /data-mode="mois"/);
  assert.match(js, /data-mode="annee"/);
  for (const t of ["Recettes et dépenses", "Dépenses par catégorie", "Recettes par source", "Revenu par nuit disponible", "Repas et chauffage", "Demandes par type", "Par catégorie", "Dépenses du mois", "Net versé", "Montants en €. La Tour est en MAD, jamais additionné.", "Séjours annulés exclus. € et MAD jamais additionnés.", "Aucune dépense ce mois.", "Facture jointe", "Sans facture"]) assert.ok(js.includes(t), t);
  assert.doesNotMatch(js, /\? "DH"|· en DH|\(DH\)|1\\u00A0€ = 10\\u00A0DH/);
  // Plus de conversion des séjours en dirhams (aucun taux pour consolider).
  assert.doesNotMatch(js, /brut \/ RATE|net \/ RATE|frais \/ RATE/);
});

test("AdminStats : MAD jamais converti ni additionné aux euros", () => {
  const S = loadStats();
  const tour = S.apiStay({ portal: false, bien: "Villa la tour", source: "Airbnb", arrival: "2026-07-03", departure: "2026-07-10", brut: 3850000, frais: 900000, devise: "DH" });
  assert.equal(tour.devise, "MAD");
  assert.equal(tour.net, 2950000, "montant gardé en MAD");
  const zen = S.apiStay({ portal: true, source: "Direct", arrival: "2026-07-01", departure: "2026-07-03", tarif: 50000, totalVoyageur: 0 });
  const r = S.rollup([tour, zen], S.periodOf(2026, "2026-07"), S.selection("Tous"));
  assert.equal(r.net, 50000, "les KPI € ne lisent que l'euro");
  assert.equal(r.cur.MAD.net, 2950000);
  assert.equal(S.moneyIn(2950000, "MAD"), "29 500 MAD");
});

test("AdminStats : graduations régulières, semaines lundi–dimanche", () => {
  const S = loadStats();
  assert.deepEqual(Array.from(S.niceGrid(2350, 3)), [0, 1000, 2000, 3000]);
  assert.deepEqual(Array.from(S.niceGrid(520, 2)), [0, 500, 1000]);
  assert.deepEqual(Array.from(S.weeksOf(2026, 11), (w) => w.label), ["1", "2–8", "9–15", "16–22", "23–29", "30"]);
});

test("admin.css : plus d'ancien style Stats, bloc Stats v2", () => {
  const css = read("admin/css/admin.css");
  assert.doesNotMatch(css, /\.stat-tile|\.chart-col|\.type-row|\.stat-table|body\.page-stats \.page/);
  assert.match(css, /\.stats-v2 \.sw2 button\.on \{ background: var\(--palmeraie\); color: var\(--lin\); \}/);
  assert.match(css, /\.stats-v2 \.mtab tfoot th, \.stats-v2 \.mtab tfoot td \{[^}]*background: var\(--chaux\)/);
});
