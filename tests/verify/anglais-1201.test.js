// Portail invité en anglais (01/12), contrôles sans navigateur :
// - guest/en/ est à jour et chaque texte français visible a son anglais
//   (scripts/build-guest-en.mjs + guest/i18n/en.json) ;
// - les attributs data-* (data-label, data-wa…, valeurs envoyées à la feuille
//   et au personnel) sont identiques sur la page anglaise et la page française ;
// - décisions de Jedy : sélecteur sur l'accueil seulement, langue retenue
//   (villazeno.lang, langue seulement) et /g/ qui la respecte, prix « €7.50 »,
//   heures 24 h, retouches de relecture ;
// - catalogue (plats, salades, soins, activités, options) : chaque nom du code
//   (data-label, data-salad, staffRows) et des tables du Code.gs a son anglais
//   (guest/i18n/catalog-en.json → guest/js/catalog-en.js) ; affichage local ;
//   lignes de la feuille et WhatsApp toujours en français.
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
  const { files, errors, catalogJs } = run();
  assert.deepEqual(errors, []);
  assert.equal(read("guest/js/catalog-en.js"), catalogJs, "guest/js/catalog-en.js pas à jour : node scripts/build-guest-en.mjs");
  assert.deepEqual(Object.keys(files).sort(), PAGES.concat("transfer.html").sort());
  for (const [name, html] of Object.entries(files)) {
    assert.equal(read("guest/en/" + name), html, "guest/en/" + name + " pas à jour : node scripts/build-guest-en.mjs");
  }
});

test("pages anglaises : même balisage que le français, data-* identiques (feuille et personnel en français)", async () => {
  const { PAGES } = await build();
  // data-label-copy / -copied / data-status-copied : textes lus à l'invité (bouton Wi-Fi), traduits exprès.
  const dataAttrs = (html) => [...strip(html).matchAll(/\s(data-[a-z-]+)(?:="([^"]*)")?/g)]
    .filter((m) => !/^data-(label-copy|label-copied|status-copied)$/.test(m[1]))
    // data-src : chemin de fichier (brochure spa), réécrit en ../ comme src ; comparé sans ce préfixe.
    // Tous les autres data-* (data-label, data-wa, data-salad…) restent strictement identiques.
    .map((m) => m[1] + "=" + (m[1] === "data-src" ? (m[2] || "").replace(/^\.\.\//, "") : (m[2] || "")));
  const classes = (html) => [...strip(html).matchAll(/\sclass="([^"]*)"/g)].map((m) => m[1]);
  for (const name of PAGES) {
    const fr = read("guest/" + name), en = read("guest/en/" + name);
    assert.match(en, /^<!DOCTYPE html>\n<html lang="en">/, name);
    assert.deepEqual(dataAttrs(en), dataAttrs(fr), name + " : data-*");
    assert.deepEqual(classes(en), classes(fr), name + " : classes");
    // Les fichiers CSS / JS sont ceux du français (chemins ../).
    // Seul ajout : js/catalog-en.js (noms du catalogue en anglais), sur les pages anglaises.
    const assets = (html, pre) => [...html.matchAll(/(?:src|href)="([^"]+\.(?:css|js)(?:\?v=[0-9a-z]+)?)"/g)].map((m) => m[1].replace(pre, "")).filter((a) => !/^js\/catalog-en\.js/.test(a));
    assert.deepEqual(assets(en, /^\.\.\//), assets(fr, /^$/), name + " : mêmes CSS / JS");
  }
  // Valeurs envoyées : plats, soins, activités en français (data-label) ; nom affiché en anglais.
  const resto = read("guest/en/restauration.html");
  assert.ok(resto.includes('data-label="Tajine d’agneau aux pruneaux"><span>Lamb and prune tagine</span>'), "plat : anglais affiché, data-label français");
  assert.ok(resto.includes('data-salad="Caviar d’aubergine" aria-pressed="false"><span>Aubergine caviar</span>'), "salade : anglais affiché, data-salad français");
  assert.doesNotMatch(strip(resto).replace(/\sdata-[a-z-]+="[^"]*"/g, ""), /Tajine|Couscous (?:au|à|végé)|Brochettes|Caviar|Salade de/, "aucun nom de plat français visible");
  assert.ok(read("guest/en/activites.html").includes('data-label="Excursion en quad"'));
  assert.ok(read("guest/en/massage.html").includes('data-label="Massage découverte"'));
  assert.ok(read("guest/en/piscine.html").includes('data-label="Jardin"'));
});

test("pages anglaises : chaque fichier référencé (src, href, srcset, data-src, poster, url()) existe depuis guest/en/", () => {
  // Bug 01/12 : data-src="assets/brochure-spa-N.webp" non réécrit → /guest/en/assets/… en 404, brochure vide.
  const dir = path.join(ROOT, "guest", "en");
  const missing = [];
  let checked = 0;
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith(".html"))) {
    const html = read("guest/en/" + name).replace(/<!--[\s\S]*?-->/g, "");
    const refs = [];
    for (const m of html.matchAll(/\s(src|href|data-src|poster)\s*=\s*"([^"]*)"/gi)) refs.push(m[2]);
    for (const m of html.matchAll(/\ssrcset\s*=\s*"([^"]*)"/gi)) for (const part of m[1].split(",")) refs.push(part.trim().split(/\s+/)[0]);
    for (const m of html.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)) refs.push(m[2]);
    for (const ref of refs) {
      // Externe, ancre, mailto/tel/wa.me…, racine du site (réécritures Vercel) : hors champ.
      if (!ref || /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#|\?)/i.test(ref)) continue;
      const file = decodeURIComponent(ref.replace(/[?#].*$/, ""));
      let target = path.resolve(dir, file);
      if (ref.endsWith("/") || file === "." || file === "..") target = path.join(target, "index.html");
      checked++;
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) missing.push(name + " → " + ref);
    }
  }
  assert.ok(checked > 100, "trop peu de références trouvées (" + checked + ")");
  assert.deepEqual(missing, [], "fichiers introuvables depuis guest/en/");
  // Brochure spa : mêmes fichiers que le français (guest/assets/), pas de copie sous guest/en/.
  const brochure = [...read("guest/en/massage.html").matchAll(/data-src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(brochure, [1, 2, 3, 4].map((n) => "../assets/brochure-spa-" + n + ".webp"));
  assert.ok(!fs.existsSync(path.join(dir, "assets")), "pas de guest/en/assets/");
});

test("sélecteur FR/EN sur l'accueil seulement ; langue retenue (langue seulement) ; /g/ la respecte", async () => {
  const { PAGES } = await build();
  assert.ok(read("guest/index.html").includes('<nav class="lang-switch" aria-label="Langue"><a href="./" hreflang="fr" lang="fr" aria-current="page">FR</a><a href="en/" hreflang="en" lang="en">EN</a></nav>'));
  assert.ok(read("guest/en/index.html").includes('<nav class="lang-switch" aria-label="Language"><a href="../" hreflang="fr" lang="fr">FR</a><a href="./" hreflang="en" lang="en" aria-current="page">EN</a></nav>'));
  for (const name of PAGES) if (!["index.html", "recap.html"].includes(name)) assert.doesNotMatch(read("guest/en/" + name), /lang-switch/, name);
  // Seuls lecteurs / écrivains de villazeno.lang : le sélecteur (guest-shell.js) et /g/ (g/index.html, 404.html).
  for (const f of ["guest/js/requests.js", "guest/js/stay-board.js", "guest/js/portal.js", "guest/js/guest-stay.js", "js/vz-api.js", "guest/js/catalog-en.js"]) {
    assert.doesNotMatch(read(f), /villazeno\.lang|navigator\.languages?|document\.cookie/, f + " : pas de mémoire ni de détection de langue");
  }
  const shell = read("guest/js/guest-shell.js");
  assert.doesNotMatch(shell, /navigator\.languages?|document\.cookie/, "pas de détection de la langue du téléphone");
  const sets = [...shell.matchAll(/localStorage\.setItem\(([^;]*)\);/g)].map((m) => m[1]);
  assert.deepEqual(sets, ['"villazeno.lang", link.getAttribute("hreflang") === "en" ? "en" : "fr"'], "guest-shell.js n'enregistre que la langue (en / fr)");
  for (const f of ["g/index.html", "404.html"]) {
    const html = read(f);
    assert.ok(html.includes('if (window.localStorage.getItem("villazeno.lang") === "en") base = "/guest/en/";'), f + " : EN retenu → portail anglais");
    assert.doesNotMatch(html, /setItem/, f + " : le code n'est jamais enregistré");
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

// Noms du catalogue tels qu'enregistrés dans la feuille, lus dans le code (lecture seule).
function codeNames() {
  const names = new Map();
  const add = (fr, where) => { if (!names.has(fr)) names.set(fr, where); };
  for (const page of ["restauration.html", "massage.html", "activites.html", "menage.html", "piscine.html"]) {
    const html = read("guest/" + page).replace(/&amp;/g, "&");
    for (const m of html.matchAll(/\sdata-(?:label|salad)="([^"]+)"/g)) add(m[1], page);
  }
  // Suppléments du petit-déjeuner : libellés fixes des staffRows (requests.js).
  for (const fr of ["Coupe de fruits frais", "Œufs façon tajine"]) {
    assert.ok(read("guest/js/requests.js").includes('staffRows.push(["' + fr + '"'), "staffRows : « " + fr + " »");
    add(fr, "requests.js");
  }
  return names;
}
// Tables du Code.gs (menu, activités, ménage) : clés sans accents de la feuille. Copie du dépôt,
// et celle de villa-zeno-os si elle est présente sur la machine (lecture seule, aucun secret).
function gasKeys() {
  const files = [path.join(ROOT, "guest", "apps-script", "Code.gs"), "/workspace/villa-zeno-os/projects/villa-zenO/apps-script/Code.gs"].filter((f) => fs.existsSync(f));
  const keys = [];
  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    for (const table of ["WA_MENU_AR", "WA_ACTIVITY_LABELS", "WA_SCOPE_LABELS"]) {
      const m = src.match(new RegExp("var " + table + " = \\{([\\s\\S]*?)\\};"));
      if (!m) continue;
      for (const k of m[1].matchAll(/"([^"]+)"\s*:/g)) keys.push([k[1], path.basename(path.dirname(path.dirname(file))) + " " + table]);
    }
  }
  return keys;
}

test("catalogue : chaque nom du code (data-label, data-salad, staffRows) et du Code.gs a son anglais ; aucune entrée orpheline", async () => {
  const { loadCatalog, catKey } = await build();
  const catalog = loadCatalog();
  const names = codeNames();
  assert.ok(names.size >= 40, "inventaire du code trop court : " + names.size);
  const missing = [...names].filter(([fr]) => !catalog.has(catKey(fr))).map(([fr, where]) => where + " : « " + fr + " »");
  assert.deepEqual(missing, [], "noms sans anglais dans guest/i18n/catalog-en.json");
  const gas = gasKeys();
  assert.ok(gas.length >= 13, "tables du Code.gs introuvables");
  const gasMissing = gas.filter(([k]) => !catalog.has(catKey(k))).map(([k, where]) => where + " : « " + k + " »");
  assert.deepEqual(gasMissing, [], "noms du Code.gs sans anglais");
  const known = new Set([...names.keys()].map(catKey));
  const orphans = [...catalog.values()].filter((e) => !known.has(catKey(e.fr))).map((e) => e.fr);
  assert.deepEqual(orphans, [], "entrées du catalogue qui ne sont plus dans le code");
  for (const e of catalog.values()) {
    assert.doesNotMatch(e.en, /[\[\]]|—/, "pas de glose : « " + e.en + " »");
    assert.notEqual(catKey(e.en), catKey(e.fr) === "jacuzzi" ? "" : catKey(e.fr), "nom anglais = nom français : « " + e.fr + " »");
  }
  // Exemples de ton demandés par Jedy (17:41).
  assert.equal(catalog.get(catKey("Tajine d’agneau aux pruneaux")).en, "Lamb and prune tagine");
  assert.equal(catalog.get(catKey("Brochettes de poulet au barbecue")).en, "Grilled chicken skewers");
  assert.equal(catalog.get(catKey("Couscous végétarien")).en, "Vegetarian couscous");
});

test("catalog-en.js : recherche locale et synchrone, tolérante (accents, casse, apostrophes), repli français, jamais vide", () => {
  const vm = require("node:vm");
  const box = { window: {} };
  vm.runInNewContext(read("guest/js/catalog-en.js"), box);
  const c = box.window.VZCatalogEn;
  assert.equal(c.name("Tajine d’agneau aux pruneaux"), "Lamb and prune tagine");
  assert.equal(c.name("Tajine d'agneau aux pruneaux"), "Lamb and prune tagine");
  assert.equal(c.name("  TAJINE  VEGETARIEN "), "Vegetarian tagine");
  assert.equal(c.name("Duvet, sourcils ou menton"), "Lip, brows or chin");
  assert.equal(c.name("Balade à dos de dromadaire"), "Camel ride");
  assert.equal(c.name("Plat du jour inventé"), "Plat du jour inventé", "inconnu : français tel quel");
  assert.equal(c.name(""), "");
  assert.equal(c.name(null), "");
  assert.equal(c.name(undefined), "");
  assert.equal(c.name("constructor"), "constructor", "pas de clé héritée");
  assert.equal(c.name("__proto__"), "__proto__");
  // Chargé avant requests.js / stay-board.js sur les pages anglaises qui les utilisent, jamais sur une page française.
  for (const name of fs.readdirSync(path.join(ROOT, "guest")).filter((f) => f.endsWith(".html"))) {
    assert.doesNotMatch(read("guest/" + name), /catalog-en/, "page française intacte : " + name);
    const en = path.join(ROOT, "guest", "en", name);
    if (!fs.existsSync(en)) continue;
    const html = fs.readFileSync(en, "utf8");
    const at = (re) => { const m = html.match(re); return m ? m.index : -1; };
    const user = Math.min(...[at(/<script src="[^"]*js\/requests\.js/), at(/<script src="[^"]*js\/stay-board\.js/)].filter((i) => i >= 0));
    if (user === Infinity) continue;
    assert.ok(at(/<script src="\.\.\/js\/catalog-en\.js\?v=[0-9a-z]+"><\/script>/) >= 0 && at(/catalog-en\.js/) < user, name + " : catalog-en.js avant requests.js / stay-board.js");
  }
  // Affichage seulement : les lignes de la feuille / WhatsApp ne passent jamais par le catalogue.
  const js = read("guest/js/requests.js");
  for (const m of js.matchAll(/(?:frRows|staffRows)\.push\(([^;]*)\);/g)) assert.doesNotMatch(m[1], /nameShown|soinShown|VZCatalogEn/, "ligne française traduite : " + m[1]);
  assert.match(js, /staffRows\.push\(\[item\.label, String\(item\.count\)\]\)/, "plats : data-label français vers la feuille");
});
