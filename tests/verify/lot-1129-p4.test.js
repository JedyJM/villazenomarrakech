// Lot 2026-11-29, pièce 4 : contrôles statiques (base commune admin, Connexion v1c, Aujourd'hui v2).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("Écrans refaits : polices locales Cardo / DM Sans, plus d'Inter ni de Playfair", () => {
  for (const p of ["admin/index.html", "admin/aujourdhui.html"]) {
    const html = read(p);
    assert.doesNotMatch(html, /fonts\.googleapis|Inter|Playfair/, p);
    assert.match(html, /<body class="[^"]*\bzen\b/, p);
  }
  const css = read("admin/css/admin.css");
  for (const f of ["Cardo-Regular.ttf", "Cardo-Italic.ttf", "DMSans-var.ttf"]) {
    assert.match(css, new RegExp("url\\(\"\\.\\./\\.\\./guest/systeme/fonts/" + f.replace(".", "\\.") + "\""));
    assert.ok(fs.existsSync(path.join(ROOT, "guest/systeme/fonts", f)), f);
  }
  for (const c of ["#F5EFE6", "#FBF8F3", "#E4D8C6", "#9C4F33", "#2F3B2F", "#231F1B", "#73685D"]) assert.ok(css.includes(c), c);
});

test("Barre du bas : libellés conservés, pictos de la maquette, pastille chiffrée", () => {
  const shell = read("admin/js/shell.js");
  const tabs = [...shell.matchAll(/\["(\w+)", "(\w+)\.html", "([^"]+)"\]/g)].map((m) => m[3]);
  assert.deepEqual(tabs, ["Aujourd’hui", "Demandes", "Séjours", "Stats", "Réglages"]);
  assert.match(shell, /M4 10\.6 12 4l8 6\.6V20/, "maison");
  assert.match(shell, /data-nav-count/);
  assert.match(shell, /setConfirmer: setConfirmer/);
});

test("Connexion v1c : flux Google existant (même client), photo validée, texte de la maquette", () => {
  const html = read("admin/index.html");
  const shell = read("admin/js/shell.js");
  assert.match(html, /<h1 id="gate-title" class="gate-brand">Villa Zen’O<\/h1>/);
  assert.match(html, />Accès réservé</);
  assert.match(html, /<span>Se connecter avec Google<\/span>/);
  assert.match(html, /img\/villa-pise-jacuzzi\.webp/);
  assert.equal(fs.statSync(path.join(ROOT, "admin/img/villa-pise-jacuzzi.webp")).size, 747970, "fichier validé, non recadré");
  assert.equal((shell.match(/apps\.googleusercontent\.com/g) || []).length, 1, "un seul client OAuth");
  assert.match(shell, /accounts\.google\.com\/gsi\/client/);
  assert.match(shell, /action: "admin-auth"/);
  assert.match(read("admin/css/admin.css"), /object-position: 54% 50%/);
});

test("Aujourd'hui v2 : actions existantes (stays, stays-stats, demandes), pas de badge Exemple, pas d'heure ni de DH", () => {
  const js = read("admin/js/aujourdhui.js");
  const html = read("admin/aujourdhui.html");
  assert.match(js, /stays\.load\(/);
  assert.match(js, /stays\.loadOthers\(/);
  assert.match(js, /action=demandes/);
  assert.match(read("admin/js/stays.js"), /loadOthers: loadOthers/);
  assert.doesNotMatch(html + js, /Exemple|\bDH\b|\d{1,2}\s?h\s?\d{0,2}\b.*arriv/);
  assert.match(html, /aria-label="Semaine précédente"/);
  assert.match(html, /aria-label="Semaine suivante"/);
  assert.match(html, /role="group" aria-label="Choisir un bien"/);
  assert.match(js, /Hors saison · aucun séjour/);
  // Encaisser et Lien invité : Villa Zen'O seulement.
  assert.match(js, /item\.bien === "zeno" && kind === "depart"/);
  assert.match(js, /item\.bien === "zeno" && kind === "arrive"/);
});
