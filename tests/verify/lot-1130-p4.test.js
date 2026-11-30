// Correctifs 2026-11-30, pièce 4 : formulaires invité (lecture des sources).
// Texte exact du WhatsApp de Mehdi, quatre adresses « Dîner et spectacle »
// au format des autres et sans image, erreurs en 15 px, veille des activités.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test("WhatsApp de Mehdi : texte prérempli « Bonjour Mehdi, » et rien d'autre, barre du bas et Contacts", () => {
  const js = read("guest/js/portal.js");
  assert.match(js, /: "Bonjour Mehdi,";/);
  assert.doesNotMatch(js, /je suis un invité de la Villa Zen'O/);
  // Contacts utiles (data-villa-whatsapp) reçoit le même lien que la barre (data-guest-whatsapp).
  assert.match(js, /querySelectorAll\("\[data-villa-whatsapp\]"\)\.forEach\(function \(el\) \{\s*if \(!href\) return;\s*el\.href = href;/);
});

test("Dîner et spectacle : Epicurien, Villa Aaron, SABO, Farmers au format des autres, sans image, nouvel onglet", () => {
  const html = read("guest/marrakech.html");
  const panel = html.match(/<div class="panel" id="p-diner"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(panel, /<img|<picture|background-image/i, "aucune image");
  const chips = [...panel.matchAll(/<a class="chip" href="([^"]+)" target="_blank" rel="noopener noreferrer"><span data-one>([^<]+)<\/span>(<svg[\s\S]*?<\/svg>)<\/a>/g)];
  assert.deepEqual(chips.map((m) => [m[2], m[1]]), [
    ["BÔ ZIN", "https://bo-zin.com/"], ["Dar Soukkar", "https://www.darsoukkar.com/"], ["Safran by Koya", "https://safranmarrakech.com/"],
    ["Comptoir Darna", "https://www.comptoirmarrakech.com/"],
    ["Epicurien", "https://www.essaadi.com/restaurants-marrakech/restaurants-nuit/epicurien/"], ["Villa Aaron", "https://www.instagram.com/villa_aaron_marrakech/"],
    ["SABO", "https://www.instagram.com/sabomarrakech/"], ["Farmers", "https://www.instagram.com/farmersmarrakech/"]]);
  // Même icône flèche que les restaurants existants.
  assert.equal(new Set(chips.map((m) => m[3])).size, 1);
  assert.equal((panel.match(/<a /g) || []).length, 8, "aucun autre lien");
});

test("Erreurs de formulaire : 15 px, gras, champ en erreur cerné (pages Services et Restauration)", () => {
  for (const f of ["guest/systeme/zeno-pages.css", "guest/systeme/restauration.css"]) {
    const css = read(f);
    const rule = css.match(/\.form-error\{[^}]*\}/)[0];
    const size = Number(rule.match(/font:\d+ (\d+)px/)[1]);
    assert.ok(size >= 15, f + " : " + size + " px");
    assert.match(rule, /font:600 /);
    assert.match(css, /\.field:has\(\[aria-invalid=true\]\)\{border-color:var\(--pise\);box-shadow:0 0 0 2px var\(--pise\)\}/);
    assert.match(css, /\.picks\[aria-invalid=true\] \.pick\{/);
  }
  const js = read("guest/js/requests.js");
  // Tous les formulaires passent par showError → revealError (défilement jusqu'au premier champ en erreur).
  assert.match(js, /node\.textContent = message;\s*revealError\(node\);/);
  assert.match(js, /target\.scrollIntoView\(\{ block: "center" \}\)/);
});

test("Activités : même règle de la veille que Restauration (data-date-floor = demain, vérifiée à l'envoi)", () => {
  const js = read("guest/js/requests.js");
  assert.match(js, /activity\.querySelector\("\[name='date'\]"\)\.setAttribute\("data-date-floor", tomorrowISO\(\)\);/);
  assert.match(js, /requireWhen\(activity, "Les activités se réservent au plus tard la veille : choisissez une date à partir de demain\."\)/);
  assert.match(js, /var floor = dateInput\.getAttribute\("data-date-floor"\) \|\| todayISO\(\);/);
  // Restauration inchangée.
  assert.match(js, /form\.querySelector\("\[name='date'\]"\)\.setAttribute\("data-date-floor", tomorrowISO\(\)\);/);
});
