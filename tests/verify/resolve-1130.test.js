// Correctif 2026-11-30 soir : paramètres réservés par Google (statique).
// Les web apps Apps Script réservent les noms de paramètres c et sid : une
// requête /exec qui en porte un reçoit un HTTP 400 avant le script. Aucun
// fichier du site (js/, guest/, admin/, c/, g/, 404.html) ne doit construire
// un paramètre c= ou sid= vers le script.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "..", "..");

const DIRS = ["js", "guest/js", "admin", "guest", "c", "g", "en"];
const FILES = ["404.html", "index.html"];
// guest/apps-script : ancienne copie publique du script (serveur, pas un client).
const SKIP = /(^|\/)(apps-script|node_modules)(\/|$)|qrcode\.js$/;

function list() {
  const out = new Set(FILES.map((f) => path.join(ROOT, f)));
  for (const d of DIRS) {
    (function walk(dir) {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (SKIP.test(path.relative(ROOT, p))) continue;
        if (e.isDirectory()) walk(p);
        else if (/\.(js|html)$/.test(e.name)) out.add(p);
      }
    })(path.join(ROOT, d));
  }
  return [...out];
}

// Façons de construire un paramètre c / sid vers le script :
//  - clé d'objet passée à VZApi.get / post (ou api.get / shell.api.post…) ;
//  - chaîne « c= » / « sid= » dans une query string ou un corps form-urlencoded ;
//  - URLSearchParams / FormData .set / .append("c" | "sid").
const RULES = [
  [/[Aa]pi\.(get|post)\s*\(\s*\{(?:[^}]*?[,\s])?["']?(c|sid)["']?\s*:/, "clé c / sid envoyée à api.get / api.post"],
  [/["'`][^"'`\n]*[?&](c|sid)=/, "« c= » / « sid= » dans une query string"],
  [/["'`](c|sid)=/, "« c= » / « sid= » en début de corps / query"],
  [/\.(set|append)\(\s*["'](c|sid)["']/, "URLSearchParams / FormData .set / .append(\"c\" | \"sid\")"],
];
function problems(text) {
  const found = [];
  text.split("\n").forEach((line, i) => {
    for (const [re, why] of RULES) if (re.test(line)) found.push((i + 1) + ": " + why + " — " + line.trim().slice(0, 120));
  });
  return found;
}

test("garde-fou : les règles attrapent l'ancien appel et ses variantes", () => {
  const bad = [
    'resolving = api.get({ action: "resolve", c: code }, { timeout: 1 });',
    'shell.api.post({ action: "x", sid: s });',
    'window.VZApi.get({ "c": code });',
    'fetch(exec + "?action=resolve&c=" + code);',
    'body: "c=" + code,',
    'params.append("sid", s);',
    'q.set("c", code);',
  ];
  for (const line of bad) assert.ok(problems(line).length, "non détecté : " + line);
  const good = [
    'resolving = api.get({ action: "resolve", code: code }, { timeout: 1 });',
    'shell.api.post({ action: "confirm", id: found.id, t: found.token });',
    'var c = 1; throw "c:" + c;',
    'url = exec + "?" + query(params);',
  ];
  for (const line of good) assert.deepEqual(problems(line), [], "faux positif : " + line);
});

test("aucun fichier du site ne construit un paramètre c= ou sid= vers le script", () => {
  const files = list();
  assert.ok(files.some((f) => f.endsWith(path.join("guest", "js", "guest-stay.js"))), "guest-stay.js scanné");
  assert.ok(files.some((f) => f.endsWith(path.join("js", "vz-api.js"))), "vz-api.js scanné");
  assert.ok(files.some((f) => f.endsWith(path.join("admin", "js", "stays.js"))), "admin/js scanné");
  const found = [];
  for (const f of files) for (const p of problems(fs.readFileSync(f, "utf8"))) found.push(path.relative(ROOT, f) + ":" + p);
  assert.deepEqual(found, []);
});

test("le lien court se résout par action=resolve&code=", () => {
  const src = fs.readFileSync(path.join(ROOT, "guest", "js", "guest-stay.js"), "utf8");
  assert.match(src, /api\.get\(\{\s*action:\s*"resolve",\s*code:\s*code\s*\}/);
});
