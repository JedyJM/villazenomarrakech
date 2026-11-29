// Lot 2026-11-29, pièce 1 (portail invité, petits points) : contrôles statiques.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const strip = (s) => s.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ");

test("Item 1 — Salades déjeuner / dîner : plus de « offerte », 2 au choix sur 3 (limite dans requests.js)", () => {
  const html = read("guest/restauration.html");
  const list = html.match(/<ul class="dishes" data-menu-list="salades"[\s\S]*?<\/ul>/)[0];
  assert.equal((list.match(/data-salad="/g) || []).length, 3);
  assert.doesNotMatch(list, /offert/i);
  assert.doesNotMatch(strip(html), /offerte/i);
  const js = read("guest/js/requests.js");
  assert.match(js, /var MAX_SALADS = 2;/);
  assert.match(js, /if \(on \|\| form\.querySelectorAll\("\[data-salad\]\[aria-pressed='true'\]"\)\.length < MAX_SALADS\)/);
  assert.match(read("guest/systeme/restauration.css"), /\.mpick\[aria-disabled=true\]\{opacity:\.45\}/);
});

test("Item 3 — Massages & soins : phrase de paiement (repli court, la phrase longue fait défiler l'iPhone SE)", () => {
  const html = read("guest/massage.html");
  assert.match(html, /<p class="cash">Règlement en espèces auprès du prestataire, à la fin du soin<\/p>/);
  assert.doesNotMatch(html, /auprès du praticien/);
});

test("Item 7 — « DH » jamais affiché dans le portail invité FR (pages et scripts), prix inchangés", () => {
  const pages = fs.readdirSync(path.join(root, "guest")).filter((f) => f.endsWith(".html"));
  for (const f of pages) assert.doesNotMatch(strip(read("guest/" + f)), /(^|[^A-Za-z])(DH|Dhs?|dhs)([^A-Za-z]|$)/, f);
  // Chaînes affichées des scripts invités : aucune « DH » côté FR (l'anglais, non retravaillé, garde la sienne).
  for (const f of ["requests.js", "portal.js", "guest-shell.js", "guest-stay.js", "brochure.js", "meal-prices.js"]) {
    const src = read("guest/js/" + f).replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(src, /["'][^"'\n]*\bDH\b[^"'\n]*["']/, f);
  }
  const board = read("guest/js/stay-board.js");
  // Pièce 3 (29/11 11 h 52) : le récap est tout en €, plus d'équivalent « soit … MAD / DH ».
  assert.doesNotMatch(board, /\\u00A0DH"|\\u00A0MAD"/);
});

test("Item 8 — dates bornées au séjour : min/max, préremplissage sur l'arrivée, contrôle à l'envoi (avant le gestionnaire du formulaire)", () => {
  const js = read("guest/js/requests.js");
  assert.match(js, /function boundStayDates\(root\)/);
  assert.match(js, /input\.min = min;\n\s*input\.max = range\.departure;/);
  assert.match(js, /root\.addEventListener\("submit", function \(event\) \{[\s\S]*?event\.stopImmediatePropagation\(\);[\s\S]*?\}, true\);/);
  assert.match(js, /initServices\(root\);\n\s*bindStayDates\(root\);/);
  assert.match(js, /setAttribute\("data-date-floor", tomorrowISO\(\)\)/);
  for (const f of ["restauration", "transfert", "menage", "piscine", "massage", "activites"]) {
    const html = read("guest/" + f + ".html");
    assert.match(html, /<main class="screen" id="contenu" data-request-page>/, f);
    assert.ok((html.match(/type="date"/g) || []).length >= 1, f);
  }
});
