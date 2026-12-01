// Lot 2026-11-29, pièce 2 (chauffage v1, WhatsApp même onglet, confirmation v1b) : contrôles statiques.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

test("Item 5 — plus de window.open vers wa.me dans le portail : WhatsApp s'ouvre dans le même onglet", () => {
  const js = read("guest/js/requests.js");
  assert.doesNotMatch(js, /window\.open\(/);
  assert.match(js, /function openGuestWhatsApp\(url\) \{\n\s+window\.location\.href = url;\n\s+\}/);
  // Depuis le 01/12 (pièce 3) l'écriture passe par la file d'envoi : toujours keepalive.
  assert.match(js, /window\.VZApi\.post\(entry\.payload, \{ keepalive: true, timeout: SEND_TIMEOUT \}\)/);
  assert.match(read("js/vz-api.js"), /if \(opts\.keepalive\) init\.keepalive = true;/);
});

test("Item 6 — confirmation v1b : feuille liée sur les 6 pages FR, textes de la maquette, pictos de l'Accueil", () => {
  for (const f of ["restauration", "transfert", "massage", "activites", "menage", "piscine"]) {
    assert.match(read("guest/" + f + ".html"), /<link rel="stylesheet" href="systeme\/confirmation\.css\?v=[0-9a-z]+">\n<link rel="stylesheet" href="systeme\/shell\.css/, f);
  }
  const js = read("guest/js/requests.js");
  for (const s of ["Votre demande est bien reçue", "Nous revenons vers vous très vite pour la confirmer.", "Voir mes demandes", "Retour à l’accueil", "1\\u00A0€ = 10\\u00A0MAD"]) assert.ok(js.includes(s), s);
  const css = read("guest/systeme/confirmation.css");
  for (const p of ["restauration", "transfert", "massages", "piscine", "experiences", "services"]) {
    assert.match(css, new RegExp("url\\(pictos/plume/accueil-" + p + "\\.svg\\)"));
    assert.ok(fs.existsSync(path.join(root, "guest/systeme/pictos/plume/accueil-" + p + ".svg")));
  }
  assert.doesNotMatch(css + js, /Exemple<\/|hv-badge/, "pas de badge « Exemple »");
  assert.doesNotMatch(css, /script\.google\.com|\/exec|token/i);
});

test("Item 2 — chauffage v1 : 28 °C, total, phrase du cas sans chauffage, « Merci de nous prévenir 48 h » (textes 30/11)", () => {
  const js = read("guest/js/requests.js");
  assert.match(js, /" × " \+ rate \+ "\\u00A0€ = " \+ \(days \* rate\) \+ "\\u00A0€"/);
  assert.match(js, /" · 28\\u00A0°C"/);
  assert.ok(js.includes("Chauffage sur demande"));
  const html = read("guest/piscine.html");
  assert.ok(html.includes("Si vous souhaitez l’eau à 28&nbsp;°C, ou plus fraîche, il vous suffit de nous en parler. Merci de nous prévenir 48&nbsp;h à l’avance."));
  assert.doesNotMatch(html, /Eau chauffée sur demande|60 €\/jour/);
});
