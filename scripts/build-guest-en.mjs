#!/usr/bin/env node
/* Portail invité en anglais (01/12) : génère guest/en/*.html à partir des pages
   françaises guest/*.html et du dictionnaire unique guest/i18n/en.json.

   - Même balisage, mêmes classes, mêmes CSS : seuls changent les textes
     visibles (nœuds texte, aria-label, alt, placeholder, title, meta
     description, libellés du bouton Wi-Fi), les chaînes des scripts intégrés
     à la page, <html lang>, et les chemins relatifs des fichiers (../).
   - Les attributs data-* (data-label, data-wa, data-sentence…) ne sont
     JAMAIS traduits : ils partent dans la feuille et chez le personnel /
     les prestataires, en français.
   - Les pages françaises ne sont que lues.
   - Échec (code 1) si un texte français visible n'a pas d'anglais, si une
     entrée du dictionnaire ne sert plus, ou (--check) si guest/en/ n'est pas
     à jour.

   - Noms du catalogue (plats, salades, soins, activités, options) :
     guest/i18n/catalog-en.json, clé = nom français stable de la feuille.
     Sert aux pages guest/en/ (repli après le dictionnaire de la page) et
     génère guest/js/catalog-en.js, chargé par les pages anglaises seulement
     (Mes demandes, récap, confirmation : lecture locale, sans réseau).

   node scripts/build-guest-en.mjs          écrit guest/en/
   node scripts/build-guest-en.mjs --check  vérifie seulement */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const GUEST = path.join(ROOT, "guest");
const OUT = path.join(GUEST, "en");
const SITE = "https://www.villazenomarrakech.com/guest/";

export const PAGES = [
  "index.html", "transfert.html", "restauration.html", "massage.html", "activites.html",
  "piscine.html", "menage.html", "marrakech.html", "villa.html", "wifi.html", "loisirs.html",
  "acces.html", "demandes.html", "recap.html", "expire.html", "confirmation.html"
];

export const CATALOG_JS = path.join(GUEST, "js", "catalog-en.js");

// Clé du catalogue : sans accents, sans casse, apostrophes confondues, espaces réduits.
// Même règle que la fonction key() de guest/js/catalog-en.js (et que les clés du Code.gs).
export function catKey(s) {
  return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘`´]/g, "'").replace(/[\s\u00A0\u202F]+/g, " ").trim().toLowerCase();
}

export function loadCatalog() {
  const raw = JSON.parse(fs.readFileSync(path.join(GUEST, "i18n", "catalog-en.json"), "utf8"));
  const map = new Map();
  for (const [section, names] of Object.entries(raw)) {
    if (section.startsWith("_")) continue;
    for (const [fr, en] of Object.entries(names)) {
      if (typeof en !== "string" || !en.trim()) throw new Error("catalog-en.json " + section + " : anglais vide pour « " + fr + " »");
      const key = catKey(fr);
      if (map.has(key)) throw new Error("catalog-en.json : doublon « " + fr + " »");
      map.set(key, { fr, en, section });
    }
  }
  return map;
}

export function catalogJs(catalog) {
  const table = {};
  for (const [key, entry] of [...catalog.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) table[key] = entry.en;
  return "/* Généré par scripts/build-guest-en.mjs depuis guest/i18n/catalog-en.json : ne pas modifier à la main.\n"
    + "   Noms du catalogue en anglais, pour l'affichage sur les pages anglaises seulement.\n"
    + "   VZCatalogEn.name(fr) : nom anglais, ou le français tel quel si inconnu (jamais vide, jamais d'erreur). */\n"
    + "(function () {\n"
    + "  \"use strict\";\n"
    + "  var T = " + JSON.stringify(table, null, 2).replace(/\n/g, "\n  ") + ";\n"
    + "  function key(s) {\n"
    + "    s = String(s == null ? \"\" : s);\n"
    + "    if (s.normalize) s = s.normalize(\"NFD\").replace(/[\\u0300-\\u036f]/g, \"\");\n"
    + "    return s.replace(/[\\u2019\\u2018`\\u00B4]/g, \"'\").replace(/[\\s\\u00A0\\u202F]+/g, \" \").replace(/^\\s+|\\s+$/g, \"\").toLowerCase();\n"
    + "  }\n"
    + "  window.VZCatalogEn = {\n"
    + "    key: key,\n"
    + "    has: function (fr) { return Object.prototype.hasOwnProperty.call(T, key(fr)); },\n"
    + "    name: function (fr) { var k = key(fr); return k && Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fr == null ? \"\" : String(fr)); }\n"
    + "  };\n"
    + "})();\n";
}

// Attributs dont la valeur est lue ou entendue par l'invité.
const TEXT_ATTRS = new Set(["aria-label", "alt", "placeholder", "title", "data-label-copy", "data-label-copied", "data-status-copied"]);
// Attributs qui portent un chemin de fichier, réécrits en ../ depuis guest/en/.
// data-src : images de la brochure spa, chargées par brochure.js à l'ouverture (bug 01/12 : 404 sous /guest/en/assets/).
const PATH_ATTRS = new Set(["href", "src", "srcset", "data-src", "poster"]);

const LETTER = /[A-Za-zÀ-ÿŒœ]/;

function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|rsquo|hellip);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k[0] === "#") return String.fromCodePoint(k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
    return { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", rsquo: "’", hellip: "…" }[k];
  });
}
function decodeJs(s) {
  return s.replace(/\\(u\{[0-9a-f]+\}|u[0-9a-f]{4}|x[0-9a-f]{2}|n|t|r|.)/gi, (m, e) => {
    if (e[0] === "u" && e[1] === "{") return String.fromCodePoint(parseInt(e.slice(2, -1), 16));
    if (e[0] === "u" || e[0] === "x") return String.fromCharCode(parseInt(e.slice(1), 16));
    return { n: "\n", t: "\t", r: "\r" }[e] || e;
  });
}
// Clé de recherche : entités décodées, espaces (insécables compris) réduits.
export function norm(s) {
  return String(s).replace(/[\s  ]+/g, " ").trim();
}
function escHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escAttr(s, quote) {
  const out = s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return quote === "'" ? out.replace(/'/g, "&#39;") : out.replace(/"/g, "&quot;");
}
function escJs(s, quote) {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").split(quote).join("\\" + quote);
}

export function loadDict() {
  const file = path.join(GUEST, "i18n", "en.json");
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  const table = (pairs, where) => {
    const map = new Map();
    for (const pair of pairs || []) {
      if (!Array.isArray(pair) || pair.length !== 2) throw new Error("en.json " + where + " : entrée invalide " + JSON.stringify(pair));
      const key = norm(pair[0]);
      if (map.has(key)) throw new Error("en.json " + where + " : doublon « " + pair[0] + " »");
      map.set(key, { en: pair[1], used: 0, fr: pair[0] });
    }
    return map;
  };
  const pages = {};
  for (const name of Object.keys(raw.pages || {})) pages[name] = table(raw.pages[name], name);
  const rawPairs = {};
  for (const where of Object.keys(raw.raw || {})) {
    rawPairs[where] = (raw.raw[where] || []).map((pair) => {
      if (!Array.isArray(pair) || pair.length !== 2 || !pair[0]) throw new Error("en.json raw " + where + " : entrée invalide");
      return { from: pair[0], to: pair[1], used: 0 };
    });
  }
  return {
    raw: rawPairs,
    common: table(raw.common, "common"),
    pages,
    keep: new Set((raw.keep || []).map(norm)),
    keepJs: new Set((raw.keepJs || []).map(norm)),
    catalog: loadCatalog()
  };
}

// Chaîne de script qui ressemble à du texte (pas un sélecteur, une clé, un chemin).
// Montants et durées (« 300 MAD », « 60 min ») : identiques en anglais.
const SAME = /^[\d\s.,–+×-]+(?:MAD|min)$/;
function textLike(s) {
  if (!LETTER.test(s) || SAME.test(norm(s))) return false;
  if (/^[\[.#:]/.test(s) || /^[a-z][\w-]*\[/.test(s)) return false;
  if (/[À-ÿŒœ’ ]/.test(s)) return true;
  if (/^[a-z0-9_\-./?=&#]+$/.test(s)) return false; // clé, classe, chemin, nom de champ
  return /\s/.test(s.trim()) || /^[A-Z]/.test(s) || s.length > 2;
}

function relPath(value) {
  if (!value || /^(?:[a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(value)) return value;
  // Pages du portail : même nom sous en/ (liens relatifs inchangés).
  if (value === "./" || /^[a-z0-9-]+\.html(?:[?#].*)?$/i.test(value)) return value;
  return "../" + value;
}

function translatePage(name, src, dict, errors) {
  const pageDict = dict.pages[name] || new Map();
  // strict = false : chaîne de script qui ne ressemble pas à du texte, traduite seulement si le dictionnaire la connaît.
  const look = (text, kind, strict = true) => {
    const key = norm(text);
    const hit = pageDict.get(key) || dict.common.get(key);
    if (hit) {
      hit.used++;
      // Valeur en liste : une traduction par occurrence, dans l'ordre de la page (« Visage » onglet / zone).
      if (!Array.isArray(hit.en)) return hit.en;
      if (hit.used > hit.en.length) { errors.push(name + " : « " + key + " » apparaît plus de " + hit.en.length + " fois"); return null; }
      return hit.en[hit.used - 1];
    }
    // Nom du catalogue (plat, soin, activité…) : même anglais que Mes demandes.
    const cat = dict.catalog.get(catKey(text));
    if (cat) return cat.en;
    if (!strict) return null;
    if ((kind === "js" ? dict.keepJs : dict.keep).has(key) || dict.keep.has(key)) return null;
    errors.push(name + " : pas d'anglais pour (" + kind + ") « " + key + " »");
    return null;
  };

  let html = src;
  // Sélecteur de l'accueil : FR revient à ../, EN est la page courante. Rien d'autre ne change.
  if (name === "index.html") {
    const fr = '<a href="./" hreflang="fr" lang="fr" aria-current="page">FR</a><a href="en/" hreflang="en" lang="en">EN</a>';
    if (!html.includes(fr)) errors.push("index.html : sélecteur FR/EN introuvable");
    html = html.replace(fr, '\u0001<a href="../" hreflang="fr" lang="fr">FR</a><a href="./" hreflang="en" lang="en" aria-current="page">EN</a>\u0002');
  }
  // Noms du catalogue pour le JS (Mes demandes, récap, confirmation) : avant requests.js / stay-board.js,
  // même ?v= que ce script (un seul cache-bust pour tout le site, contrôlé par le doctor).
  const anchor = html.match(/<script src="js\/(?:requests|stay-board)\.js(\?v=[0-9a-z]+)?"><\/script>/);
  if (anchor) html = html.replace(anchor[0], '<script src="js/catalog-en.js' + (anchor[1] || "") + '"></script>\n' + anchor[0]);
  // Remplacements de code (formats d'heure, de prix, de date des scripts intégrés) : texte exact,
  // entouré de marqueurs pour que les chaînes déjà anglaises ne soient pas relues.
  for (const where of ["*", name]) {
    for (const r of dict.raw[where] || []) {
      if (!html.includes(r.from)) { if (where !== "*") errors.push(name + " : remplacement de code introuvable « " + r.from.slice(0, 60) + " »"); continue; }
      r.used++;
      html = html.split(r.from).join("\u0001" + r.to + "\u0002");
    }
  }

  const out = [];
  const re = /\u0001[\s\S]*?\u0002|<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<svg\b[\s\S]*?<\/svg>|<[^>]+>|[^<\u0001]+/gi;
  let m;
  let inTitle = false;
  while ((m = re.exec(html))) {
    const tok = m[0];
    if (/^<script\b/i.test(tok)) {
      const open = tok.slice(0, tok.indexOf(">") + 1);
      const body = tok.slice(open.length, tok.length - "</script>".length);
      out.push(rewriteTag(open, name, look, errors) + translateScript(body, look) + "</script>");
      continue;
    }
    if (tok.startsWith("<!--") || /^<svg\b/i.test(tok) || /^<style\b/i.test(tok) || /[\u0001\u0002]/.test(tok)) { out.push(tok); continue; }
    if (tok[0] === "<") {
      if (/^<title\b/i.test(tok)) inTitle = true;
      if (/^<\/title/i.test(tok)) inTitle = false;
      out.push(rewriteTag(tok, name, look, errors));
      continue;
    }
    // Nœud texte.
    const core = tok.trim();
    if (!core || !LETTER.test(decodeEntities(core)) || SAME.test(norm(decodeEntities(core)))) { out.push(euroFirst(tok)); continue; }
    const lead = tok.slice(0, tok.indexOf(core[0]));
    const trail = tok.slice(lead.length + core.length);
    const en = look(decodeEntities(core), inTitle ? "title" : "text");
    out.push(en == null ? tok : lead + escHtml(en) + trail);
  }
  return out.join("").replace(/[\u0001\u0002]/g, "");
}

// « 15&nbsp;€ », « 7,50 € » (montant seul) → « €15 », « €7.50 ».
function euroFirst(tok) {
  return tok.replace(/(\d+)(?:,(\d{2}))?(?:&nbsp;|\u00A0| )€/g, (m, a, b) => "€" + a + (b ? "." + b : ""));
}

function rewriteTag(tag, name, look, errors) {
  if (/^<\/|^<!/i.test(tag)) return tag;
  const tagName = (tag.match(/^<([a-z0-9-]+)/i) || [])[1] || "";
  const isMetaDesc = /^meta$/i.test(tagName) && /\bname\s*=\s*["']description["']/i.test(tag);
  const isAlt = /^link$/i.test(tagName) && /\brel\s*=\s*["']alternate["']/i.test(tag);
  return tag.replace(/(\s)([^\s=/>]+)(\s*=\s*)("([^"]*)"|'([^']*)')/g, (all, sp, attr, eq, quoted, dq, sq) => {
    const quote = quoted[0];
    const value = dq != null ? dq : sq;
    const a = attr.toLowerCase();
    if (a === "lang" && /^html$/i.test(tagName) && value === "fr") return sp + attr + eq + quote + "en" + quote;
    if (a === "lang" && /^input$/i.test(tagName) && value === "fr") return sp + attr + eq + quote + "en-GB" + quote;
    if (isAlt && a === "href") {
      const lang = (tag.match(/hreflang\s*=\s*["']([a-z-]+)["']/i) || [])[1];
      const file = name === "index.html" ? "" : name;
      return sp + attr + eq + quote + SITE + (lang === "en" ? "en/" : "") + file + quote;
    }
    if (PATH_ATTRS.has(a)) {
      const next = a === "srcset"
        ? value.split(",").map((part) => part.replace(/^(\s*)(\S+)/, (x, s, u) => s + relPath(u))).join(",")
        : relPath(value);
      return sp + attr + eq + quote + next + quote;
    }
    if ((TEXT_ATTRS.has(a) || (isMetaDesc && a === "content")) && LETTER.test(value)) {
      const en = look(decodeEntities(value), "attr " + a);
      return en == null ? all : sp + attr + eq + quote + escAttr(en, quote) + quote;
    }
    return all;
  });
}

function translateScript(body, look) {
  return body.replace(/\u0001[\s\S]*?\u0002|\/\*[\s\S]*?\*\/|\/\/[^\n]*|"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'/g, (all, dq, sq) => {
    if (dq == null && sq == null) return all; // commentaire ou code déjà remplacé
    const quote = dq != null ? "\"" : "'";
    const value = decodeJs(dq != null ? dq : sq);
    if (!LETTER.test(value)) return all;
    const en = look(value, "js", textLike(value));
    return en == null ? all : quote + escJs(en, quote) + quote;
  });
}

const REDIRECT = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex, nofollow">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Transfers | Villa Zen’O</title>
<link rel="canonical" href="${SITE}en/transfert.html">
<script>location.replace("transfert.html" + location.search + location.hash);</script>
<meta http-equiv="refresh" content="0; url=transfert.html">
</head>
<body><p><a href="transfert.html">Transfers</a></p></body>
</html>
`;

export function build() {
  const dict = loadDict();
  const errors = [];
  const files = {};
  const js = catalogJs(dict.catalog);
  for (const name of PAGES) {
    const src = fs.readFileSync(path.join(GUEST, name), "utf8");
    if (!/<html lang="fr">/.test(src)) errors.push(name + " : <html lang=\"fr\"> attendu");
    files[name] = translatePage(name, src, dict, errors);
  }
  files["transfer.html"] = REDIRECT;
  for (const [where, list] of Object.entries(dict.raw)) {
    for (const r of list) if (!r.used) errors.push("en.json raw " + where + " : remplacement inutilisé « " + r.from.slice(0, 60) + " »");
  }
  for (const [where, map] of [["common", dict.common]].concat(Object.entries(dict.pages))) {
    if (where !== "common" && !PAGES.includes(where)) errors.push("en.json : page inconnue " + where);
    for (const entry of map.values()) {
      if (!entry.used) errors.push("en.json " + where + " : entrée inutilisée « " + entry.fr + " »");
      else if (Array.isArray(entry.en) && entry.used !== entry.en.length) errors.push("en.json " + where + " : « " + entry.fr + " » : " + entry.en.length + " traductions pour " + entry.used + " occurrences");
    }
  }
  return { files, errors, catalogJs: js };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const check = process.argv.includes("--check");
  const { files, errors, catalogJs: js } = build();
  const stale = [];
  const jsNow = fs.existsSync(CATALOG_JS) ? fs.readFileSync(CATALOG_JS, "utf8") : null;
  if (jsNow !== js) {
    if (check) stale.push("../js/catalog-en.js");
    else fs.writeFileSync(CATALOG_JS, js);
  }
  for (const [name, html] of Object.entries(files)) {
    const file = path.join(OUT, name);
    const now = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
    if (now === html) continue;
    if (check) stale.push(name);
    else fs.writeFileSync(file, html);
  }
  if (errors.length) console.error(errors.join("\n"));
  if (stale.length) console.error("guest/en/ pas à jour (node scripts/build-guest-en.mjs) : " + stale.join(", "));
  if (!errors.length && !stale.length) console.log(check ? "guest/en/ à jour." : "guest/en/ écrit : " + Object.keys(files).length + " pages.");
  process.exit(errors.length || stale.length ? 1 : 0);
}
