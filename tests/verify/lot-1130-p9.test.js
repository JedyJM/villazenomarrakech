// Correctifs 2026-11-30, pièce 9 (sources) : La Villa = maquette textes-villa-v3 (7552e87),
// Piscine = textes-villa-piscine-v1 (b2fd1b9), prix de la coupe de fruits en couleur normale.
// Comparaison octet par octet avec la maquette quand elle est présente (dépôt privé, VZ_MAQUETTES).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const MAQ = process.env.VZ_MAQUETTES || "/workspace/villa-zeno-os/projects/villa-zenO/maquettes";
const V3 = path.join(MAQ, "textes-villa-v3/src");
const PV1 = path.join(MAQ, "textes-villa-piscine-v1/src");
const SECS = ["bienvenue", "equipe", "services", "repas", "famille", "quotidien", "cles", "visiteurs", "vie", "depart"];
const section = (html, id) => { const m = html.match(new RegExp('<details data-sec="' + id + '">[\\s\\S]*?</details>')); assert.ok(m, "section " + id); return m[0]; };
const main = (html) => html.match(/<main[\s\S]*?<\/main>/)[0];

test("P9 La Villa : HTML des 10 sections identique à la maquette villa-v3.html", { skip: !fs.existsSync(V3) && "maquette absente" }, () => {
  const site = read("guest/villa.html"), maq = fs.readFileSync(path.join(V3, "villa-v3.html"), "utf8");
  for (const id of SECS) assert.equal(section(site, id), section(maq, id), id);
  assert.equal(site.match(/<ul class="guide-list"[\s\S]*?<\/ul>\s*<\/div>/)[0], maq.match(/<ul class="guide-list"[\s\S]*?<\/ul>\s*<\/div>/)[0], "liste complète");
});

test("P9 La Villa : règles CSS de la maquette (checks-wrap + la-villa-v3) reprises à l'identique dans la-villa.css, après la base", { skip: !fs.existsSync(V3) && "maquette absente" }, () => {
  const css = read("guest/systeme/la-villa.css");
  const base = fs.readFileSync(path.join(V3, "systeme/la-villa.css"), "utf8");
  assert.ok(css.startsWith(base), "base la-villa.css inchangée");
  for (const f of ["la-villa-checks-wrap.css", "la-villa-v3.css"]) assert.ok(css.includes(fs.readFileSync(path.join(V3, "systeme", f), "utf8")), f);
  assert.ok(css.indexOf(".checks li span{white-space:normal}") < css.indexOf(".guide-body .facts{display:flex"), "ordre de la maquette");
});

test("P9 La Villa : textes et règles clés (sans la maquette)", () => {
  const html = read("guest/villa.html"), css = read("guest/systeme/la-villa.css");
  assert.ok(html.includes('<div class="facts"><div><small>Arrivée</small><strong>dès 15 h</strong></div><div><small>Départ</small><strong>avant 11 h</strong></div></div>'));
  assert.ok(html.includes("pour le ménage de la villa et la préparation de vos repas.</p><p>Si vous préférez ne pas être dérangés pendant le ménage, <span class=\"nw\">dites-le-nous</span> : nous respecterons votre tranquillité.</p><p class=\"who\"><b>Sécurité"));
  assert.ok(html.includes("<p>Maniez-les tout en douceur, sans tirer.</p><p>Les rideaux du salon et de la salle à manger sont délicats ; "));
  assert.ok(html.includes("Trois lits bébé et trois chaises hautes sont à votre disposition."));
  assert.doesNotMatch(html, /Arrivée à partir de 15|Un lit bébé|9 h–12 h/);
  for (const r of [".guide-body .facts{max-width:238px}", ".guide-body .meal .plage{white-space:nowrap}", ".guide-body .part p+p{margin-top:8px}", ".guide-body .nw{white-space:nowrap}"]) assert.ok(css.includes(r), r);
  assert.doesNotMatch(read("guest/en/index.html"), /la-villa\.css/, "pages anglaises non touchées");
});

test("P9 Piscine : <main> identique à la maquette piscine-aucun-apres.html ; titres JS « Chauffage prévu » / « Chauffage sur demande »", () => {
  const html = read("guest/piscine.html"), js = read("guest/js/requests.js");
  if (fs.existsSync(PV1)) assert.equal(main(html), main(fs.readFileSync(path.join(PV1, "piscine-aucun-apres.html"), "utf8")));
  assert.ok(html.includes('<p class="page-lead">Demander l’entretien de la piscine</p>'));
  assert.ok(js.includes('title.textContent = any ? "Chauffage prévu" : "Chauffage sur demande";'));
  assert.ok(js.includes('var HEAT_ASK = "si vous souhaitez l’eau à 28\\u00A0°C, ou plus fraîche, il vous suffit de nous en parler.";'));
  assert.doesNotMatch(main(html), /sans frais|Aucune prestation|rafraîchir|À demander 48/);
});

test("P9 Restauration : prix de la coupe de fruits (.mrow .px) en --encre, seule la couleur change", () => {
  const css = read("guest/systeme/restauration.css");
  assert.ok(css.includes(".dish .px,.mrow .px{font:400 13px/1 var(--sans);color:var(--encre);white-space:nowrap}"));
  assert.equal((read("guest/restauration.html").match(/class="px"/g) || []).length, 1, "seul prix .px : la coupe de fruits");
});
