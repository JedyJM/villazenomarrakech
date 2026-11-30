// Lot 2026-11-29, pièce 5 : contrôles statiques (Demandes v2, Séjours v7).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("Demandes v2 : polices locales, plus d'en-tête Administration, textes de la maquette, MAD au lieu de DH", () => {
  const html = read("admin/demandes.html");
  const js = read("admin/js/demandes.js");
  assert.doesNotMatch(html, /fonts\.googleapis|Inter|Playfair|site-header|Administration|Exemple/);
  assert.match(html, /<body class="[^"]*\bzen\b/);
  assert.match(html, /<h1>Demandes<\/h1>/);
  assert.match(html, /role="group" aria-label="Filtrer les demandes"/);
  assert.match(html, /aria-label="Changer le statut"/);
  assert.match(html, />Relancer ouvre WhatsApp, rien n’est envoyé\.</);
  // « Mis à jour » + « Actualiser » sous la liste.
  assert.ok(html.indexOf("data-sync") > html.indexOf("data-list"), "synchro sous la liste");
  assert.match(js, /\{ short: true \}/);
  assert.match(read("admin/js/shell.js"), /"Mis à jour à " \+ hm/);
  assert.doesNotMatch(js, /\\u00A0DH"|"depuis "/);
  assert.match(js, /\\u00A0MAD"/);
  assert.match(js, /"il y a "/);
  // Logique existante gardée : set-demande, wa.me (Relancer), ?open=, cache.
  assert.match(js, /action: "set-demande"/);
  assert.match(js, /https:\/\/wa\.me\//);
  assert.match(js, /get\("open"\)/);
  assert.match(js, /cachedGet\("demandes", "action=demandes"/);
  assert.deepEqual(js.match(/var STATUSES = \[[^\]]+\]/)[0], 'var STATUSES = ["Envoyée", "Confirmée", "Terminée", "Annulée"]');
});

test("Séjours v7 : en-tête, quatre onglets, plus de Liste ni de légende, couleurs adoucies, logique existante gardée", () => {
  const html = read("admin/sejours.html");
  const js = read("admin/js/stays.js");
  const css = read("admin/css/admin.css");
  assert.doesNotMatch(html, /fonts\.googleapis|Inter|Playfair|site-header|Administration|Exemple|data-view|data-list-view|data-legend|data-year|>Liste</);
  assert.match(html, /<body class="[^"]*\bzen\b/);
  assert.match(html, /<a class="btn-main" href="nouveau\.html">.*Nouvelle réservation<\/a>/);
  assert.match(html, /data-import-label>Importer Gmail</);
  assert.match(html, /role="tablist" aria-label="Logement"/);
  const tabs = [...html.matchAll(/role="tab" data-tab-bien="(\w+)" aria-selected="(\w+)">([^<]+)</g)].map((m) => m[3] + (m[2] === "true" ? "*" : ""));
  assert.deepEqual(tabs, ["Villa + Appart*", "Villa", "Appart", "Tour"]);
  assert.match(js, /combo: \[ZENO, "M avenue"\], villa: \[ZENO\], appart: \["M avenue"\], tour: \["Villa la tour"\]/);
  assert.match(js, /22 \+ base \* 21 \+ 5/, "grille d'origine : 22 + n × 21 + 5");
  assert.match(js, /Aucune réservation ce mois-ci/);
  assert.match(js, /action: "import-gmail"/);
  assert.match(js, /cachedGet\("stays-stats", "action=stays-stats"/);
  // Palette du calendrier : Airbnb et Booking changés le 30/11 (maquette sejours-sources-v2, Jedy 13 h 10), autres sources inchangées.
  const calV7 = (css.match(/\.cal-v7 \{[^}]*\}/) || [""])[0];
  for (const c of ["--c-airbnb: #FF5A5F", "--c-booking: #003580", "--c-direct: #C9AE86", "--c-agences: #A89B8C", "--c-famille: #C79A86", "--c-autre: #B9AFA2"]) assert.ok(calV7.includes(c), c);
  assert.match(css, /\.cal-v7 \.stay \.bar \{[^}]*height: 8px/);
});

// F5 (Jedy 29/11 21:12) : retouche Demandes v2b, pictos plume de l'Accueil.
test("Demandes v2b : pictos plume réemployés, actif palmeraie, rayons 6 px, plus de rose, MAD", () => {
  const js = read("admin/js/demandes.js");
  const css = read("admin/css/admin.css");
  const seg = css.slice(css.indexOf("/* ---------- Demandes v2 (maquette"), css.indexOf("/* ---------- Séjours v7"));
  assert.doesNotMatch(js, /var ICONS|<svg viewBox="0 0 24 24"|req-dh/);
  assert.match(js, /class="req-ico req-ico--' \+ \(PICTOS\[kind\] \? kind : "menage"\)/);
  assert.match(js, /<span class="req-mad"> · /);
  const plume = { dinner: "restauration", flame: "accueil-piscine", flower: "accueil-massages", car: "accueil-transfert", breakfast: "resto-petit-dejeuner", quad: "exp-quad", menage: "services" };
  for (const [kind, file] of Object.entries(plume)) {
    // URL littérale (WebKit ne peint pas toujours un masque passé par var()).
    assert.match(seg, new RegExp("\\.req-ico--" + kind + "::before \\{ -webkit-mask: url\\(\\.\\./\\.\\./guest/systeme/pictos/plume/" + file + "\\.svg\\)"), kind);
    assert.ok(fs.existsSync(path.join(ROOT, "guest/systeme/pictos/plume", file + ".svg")), file);
  }
  assert.match(seg, /\.filters button\[aria-pressed="true"\] \{ background: var\(--palmeraie\); border-color: var\(--palmeraie\); color: var\(--lin\)/);
  assert.match(seg, /\.status-envoyee \{ background: var\(--lin\); border: var\(--z-line\); color: var\(--taupe\); \}/);
  assert.match(seg, /\.req-actions \.is-on \{ background: var\(--palmeraie\)/);
  assert.match(seg, /\.req-ico \{[^}]*background: none; color: var\(--encre\);/);
  assert.doesNotMatch(seg, /border-radius: (22|11|8)px|pise-08|pise-15/);
});
