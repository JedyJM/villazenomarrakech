// Lot 2026-11-29, pièce 3 (Mes demandes maquette mes-demandes-1128, récapitulatif client tout en €) : contrôles statiques.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

test("Item 4 — Mes demandes au système Pisé & Palmeraie : feuilles, gabarit de la maquette, plus de portal.css", () => {
  const html = read("guest/demandes.html");
  for (const css of ["zeno", "zeno-barre", "zeno-pages", "demandes", "shell"]) assert.match(html, new RegExp('href="systeme/' + css + '\\.css\\?v='), css);
  assert.doesNotMatch(html, /css\/portal\.css|Playfair|Inter:/);
  assert.match(html, /<h1 class="page-title">Mes demandes<\/h1>/);
  assert.match(html, /data-variant="systeme"/);
  assert.ok(html.includes("Aucune demande pour l’instant"));
  assert.ok(html.includes("Vos réservations apparaîtront ici, avec leur confirmation."));
  assert.match(html, /<a class="recap" href="recap\.html" data-recap-link>/);
  assert.match(html, /data-demand-rate hidden>1&nbsp;€ = 10&nbsp;MAD</);
  assert.doesNotMatch(html, /\bDH\b/);
  const css = read("guest/systeme/demandes.css");
  for (const p of ["md-avion", "md-tajine", "md-massage", "md-piscine", "md-cloche", "md-cle-voiture", "md-dromadaire", "exp-quad", "exp-cheval", "services-maison"]) {
    assert.ok(css.includes("pictos/plume/" + p + ".svg"), p);
    assert.ok(fs.existsSync(path.join(root, "guest/systeme/pictos/plume/" + p + ".svg")), p);
  }
});

test("Item 4 — cartes : nombre de personnes, prix en €, date « Sam. 12 déc. · 14:35 »", () => {
  const js = read("guest/js/stay-board.js");
  assert.ok(js.includes('var WEEKDAYS = ["Dim.", "Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam."];'));
  assert.ok(js.includes('"passager", "passagers"'));
  assert.ok(js.includes("function stayParty(stay)"));
  assert.match(js, /'<span class="px">' \+ esc\(euros\(price\)\) \+ '<\/span>'/);
  assert.match(js, /if \(rate\) rate\.hidden = !priced;/);
});

test("Item 17 — récapitulatif client tout en € : plus de « soit … MAD », mention « 1 € = 10 MAD » gardée", () => {
  const js = read("guest/js/stay-board.js");
  assert.doesNotMatch(js, /function dirhams|"soit "/);
  assert.match(read("guest/recap.html"), /Taux appliqué&nbsp;: 1&nbsp;€ = 10&nbsp;MAD/);
});

test("Pièce 3 — aucun secret ni URL de production dans les fichiers touchés", () => {
  const all = ["guest/demandes.html", "guest/systeme/demandes.css"].map(read).join("\n");
  assert.doesNotMatch(all, /script\.google\.com|\/exec\b|vercel\.app|AKfyc|token=/i);
});
