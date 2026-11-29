// Lot 2026-11-29, pièce 7 : contrôles statiques de l'Encaissement v3.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("encaissement.html : style des maquettes admin (zen, polices locales), plus de feuille « Confirmer l’encaissement »", () => {
  const html = read("admin/encaissement.html");
  assert.match(html, /<body class="page-cash zen" data-page="encaissement" data-tab="sejours">/);
  assert.match(html, /<main class="cash-v3" data-cash><\/main>/);
  assert.doesNotMatch(html, /fonts\.googleapis|Playfair|site-header|Administration|Exemple/);
  assert.doesNotMatch(html, /data-pay-sheet|data-pay-confirm|Confirmer l’encaissement/);
});

test("encaissement.js : tout en €, 1 € = 10 MAD, Espèces MAD, aucun DH affiché, compteur Offerts, quantité des repas", () => {
  const js = read("admin/js/encaissement.js");
  assert.match(js, /\["mad", "Espèces MAD"\]/);
  assert.doesNotMatch(js, /"Espèces DH"|calc\.dirhams|10\\u00A0DH/);
  assert.match(js, /Taux appliqué\\u00A0: 1\\u00A0€ = 10\\u00A0MAD/);
  assert.match(js, /" sur " \+ line\.qty \+ " offert" \+ \(line\.count > 1 \? "s" : ""\)/);
  assert.match(js, /aria-label="Un offert de moins"/);
  assert.match(js, /aria-label="Un offert de plus"/);
  assert.match(js, /qty: meals\[key\]\[4\] \? meals\[key\]\[3\] : 0/);
  assert.doesNotMatch(js, /openSheet|closeSheet/);
  // Même enregistrement (save-stay, mêmes colonnes).
  assert.match(js, /action: "save-stay"/);
  for (const k of ["encaisse_total_eur", "encaisse_mode", "encaisse_le", "offerts"]) assert.ok(js.includes(k + ":"), k);
});

test("admin.css : plus d'ancien style d'encaissement, bloc v3", () => {
  const css = read("admin/css/admin.css");
  assert.doesNotMatch(css, /\.bill-row|\.bill-switch|body\.page-cash \.page/);
  assert.match(css, /\.cash-v3 \.ofc button \{[^}]*width: 44px; height: 44px/);
  assert.match(css, /\.cash-v3 \.tgw\[aria-checked="true"\] \.tg \{ background: var\(--palmeraie\); \}/);
});
