// Portail invité en anglais (01/12), contrôles sans navigateur :
// - guest/en/ est à jour et chaque texte français visible a son anglais
//   (scripts/build-guest-en.mjs + guest/i18n/en.json) ;
// - les attributs data-* (data-label, data-wa…, valeurs envoyées à la feuille
//   et au personnel) sont identiques sur la page anglaise et la page française ;
// - décisions de Jedy : sélecteur sur l'accueil seulement, pas de mémoire de la
//   langue, prix « €7.50 », heures 24 h, retouches de relecture.
"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const ROOT = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const strip = (html) => html.replace(/<svg\b[\s\S]*?<\/svg>/g, "").replace(/<script\b[\s\S]*?<\/script>/g, "").replace(/<!--[\s\S]*?-->/g, "");

let built;
async function build() {
  if (!built) built = await import(pathToFileURL(path.join(ROOT, "scripts", "build-guest-en.mjs")).href);
  return built;
}

test("guest/en/ régénéré, aucune chaîne française sans anglais, aucune entrée inutile", async () => {
  const { build: run, PAGES } = await build();
  const { files, errors } = run();
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.keys(files).sort(), PAGES.concat("transfer.html").sort());
  for (const [name, html] of Object.entries(files)) {
    assert.equal(read("guest/en/" + name), html, "guest/en/" + name + " pas à jour : node scripts/build-guest-en.mjs");
  }
});

test("pages anglaises : même balisage que le français, data-* identiques (feuille et personnel en français)", async () => {
  const { PAGES } = await build();
  // data-label-copy / -copied / data-status-copied : textes lus à l'invité (bouton Wi-Fi), traduits exprès.
  const dataAttrs = (html) => [...strip(html).matchAll(/\s(data-[a-z-]+)(?:="([^"]*)")?/g)]
    .filter((m) => !/^data-(label-copy|label-copied|status-copied)$/.test(m[1])).map((m) => m[1] + "=" + (m[2] || ""));
  const classes = (html) => [...strip(html).matchAll(/\sclass="([^"]*)"/g)].map((m) => m[1]);
  for (const name of PAGES) {
    const fr = read("guest/" + name), en = read("guest/en/" + name);
    assert.match(en, /^<!DOCTYPE html>\n<html lang="en">/, name);
    assert.deepEqual(dataAttrs(en), dataAttrs(fr), name + " : data-*");
    assert.deepEqual(classes(en), classes(fr), name + " : classes");
    // Les fichiers CSS / JS sont ceux du français (chemins ../).
    const assets = (html, pre) => [...html.matchAll(/(?:src|href)="([^"]+\.(?:css|js)(?:\?v=[0-9a-z]+)?)"/g)].map((m) => m[1].replace(pre, ""));
    assert.deepEqual(assets(en, /^\.\.\//), assets(fr, /^$/), name + " : mêmes CSS / JS");
  }
  // Valeurs envoyées : plats, soins, activités en français dans la page anglaise.
  const resto = read("guest/en/restauration.html");
  assert.ok(resto.includes('data-label="Tajine d’agneau aux pruneaux"><span>Tajine d’agneau aux pruneaux</span>'), "plat : nom français seul, sans glose");
  assert.ok(read("guest/en/activites.html").includes('data-label="Excursion en quad"'));
  assert.ok(read("guest/en/massage.html").includes('data-label="Massage découverte"'));
  assert.ok(read("guest/en/piscine.html").includes('data-label="Jardin"'));
});

test("sélecteur FR/EN sur l'accueil seulement ; /g/ en français ; aucune langue mémorisée", async () => {
  const { PAGES } = await build();
  assert.ok(read("guest/index.html").includes('<nav class="lang-switch" aria-label="Langue"><a href="./" hreflang="fr" lang="fr" aria-current="page">FR</a><a href="en/" hreflang="en" lang="en">EN</a></nav>'));
  assert.ok(read("guest/en/index.html").includes('<nav class="lang-switch" aria-label="Language"><a href="../" hreflang="fr" lang="fr">FR</a><a href="./" hreflang="en" lang="en" aria-current="page">EN</a></nav>'));
  for (const name of PAGES) if (!["index.html", "recap.html"].includes(name)) assert.doesNotMatch(read("guest/en/" + name), /lang-switch/, name);
  assert.match(read("g/index.html"), /location\.replace\(m \? "\/guest\/#g=" \+ m\[1\] : "\/guest\/"\)/, "/g/ ouvre le portail français");
  for (const f of ["guest/js/requests.js", "guest/js/stay-board.js", "guest/js/guest-shell.js", "guest/js/portal.js", "guest/js/guest-stay.js", "js/vz-api.js"]) {
    assert.doesNotMatch(read(f), /villazeno\.lang|navigator\.languages?|document\.cookie/, f + " : pas de mémoire ni de détection de langue");
  }
  assert.match(read("guest/en/transfer.html"), /location\.replace\("transfert\.html" \+ location\.search \+ location\.hash\)/);
});

test("anglais : prix « €7.50 », heures 24 h, retouches de relecture de Jedy", async () => {
  const { PAGES } = await build();
  const all = PAGES.map((n) => strip(read("guest/en/" + n))).join("\n");
  assert.doesNotMatch(all, /\d(?:&nbsp;| | )€/, "jamais « 15 € » en anglais");
  // « 1 h · 300 MAD » (durée) reste tel quel ; une heure s'écrit « 9:30 ».
  assert.doesNotMatch(all, /\d\s?h\s?\d\d|\d h\b(?! ·)/, "jamais « 9 h 30 » en anglais");
  for (const banned of ["For any question", "Paid in cash", "Needs attention", "Landing time", "Getting here", ">Games<", "Driving<"]) {
    assert.ok(!all.includes(banned), "retouche non appliquée : " + banned);
  }
  for (const wanted of ["If you have any questions, please contact the villa", "Please pay in cash, directly to the driver", "Please pay in cash, directly to the therapist",
    "To look after", ">Leisure<", ">Flight arrival<", ">Getting to the villa<", ">Driving area<", "7:00 – 11:30", "€1 = 10&nbsp;MAD"]) {
    assert.ok(all.includes(wanted) || all.includes(wanted.replace("&nbsp;", " ")), "attendu : " + wanted);
  }
  const shell = read("guest/js/guest-shell.js");
  assert.ok(shell.includes('["<span>Accès</span>", "<span>Access</span>"]') && shell.includes('aria-label="Getting to the villa"'));
  const js = read("guest/js/requests.js");
  assert.ok(js.includes('if (isEn()) return "€" + (n % 1 === 0 ? String(n) : n.toFixed(2)); // « €7.50 »'));
});
