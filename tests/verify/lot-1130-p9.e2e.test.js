// Correctifs 2026-11-30, pièce 9 (OK Jedy 30/11 14:29, DECISIONS c3bfc74).
// a) La Villa = maquette textes-villa-v3 (commit 7552e87) ; Piscine = états A, C et « aucun »
//    de textes-villa-piscine-v1 (commit b2fd1b9), texte mot pour mot.
// b) Restauration : prix de la coupe de fruits (data-extra=fruit_bowl) dans la couleur des autres prix.
// WebKit 390×844 et 375×667, sans réseau (données fictives), rien n'est envoyé.
// Si la maquette est présente (dépôt privé, VZ_MAQUETTES), le rendu du site est aussi comparé à
// celui de la maquette dans le même WebKit (texte et géométrie de chaque section).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { devices } = require("playwright");
const H = require("./helpers");

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

const SIZES = [[390, 844, "16"], [375, 667, "se"]];
const NB = " ";
const MAQ = process.env.VZ_MAQUETTES || "/workspace/villa-zeno-os/projects/villa-zenO/maquettes";
const MAQ_VILLA = path.join(MAQ, "textes-villa-v3/src/villa-v3.html");
const SHOT = (n) => path.join(H.SHOTS, n); // VZ_SHOTS=/workspace/vzwork/shots/fix-1130
fs.mkdirSync(H.SHOTS, { recursive: true });

// Texte affiché (innerText WebKit) de chaque section de la maquette villa-v3.html, copié tel quel.
const VILLA = {
    "bienvenue": "ARRIVÉE\ndès 15\u00A0h\nDÉPART\navant 11\u00A0h\n\nSi vos horaires de vol sont différents, prévenez-nous : nous ferons notre possible pour nous adapter.",
    "equipe": "Cuisinière & femme de ménage\nChaque jour, de\u00A09\u00A0h\u00A030\u00A0à\u00A017\u00A0h, pour le ménage de la villa et la préparation de vos repas.\n\nSi vous préférez ne pas être dérangés pendant le ménage, dites-le-nous : nous respecterons votre tranquillité.\n\nSécurité 24\u00A0h/24\nUn membre de l’équipe réside sur place. Des caméras veillent à l’extérieur.",
    "services": "Ménage quotidien, linge de maison, serviettes de bain et de piscine, produits de douche, entretien de la piscine et du jardin. Changement du linge sur demande.\n\nLes serviettes bleues sont destinées à la piscine, les blanches à la maison. Pour des draps ou des serviettes en plus, il suffit de demander.",
    "repas": "Les repas se commandent la veille.\n\nPetit-déjeuner 7\u00A0h\u00A0–\u00A011\u00A0h\u00A030\n\nDéjeuner 12\u00A0h\u00A0–\u00A015\u00A0h\u00A030\n\nDîner 19\u00A0h\u00A0–\u00A021\u00A0h\n\nPour les courses, une livraison est à 100\u00A0MAD. Nous ne livrons pas d’alcool.",
    "famille": "La villa est de plain-pied. Trois lits bébé et trois chaises hautes sont à votre disposition.\n\nLes enfants restent sous votre surveillance.",
    "quotidien": "Rideaux\n\nManiez-les tout en douceur, sans tirer.\n\nLes rideaux du salon et de la salle à manger sont délicats ; s’ils venaient à être abîmés, une participation de 50\u00A0€ vous serait demandée.\n\nAssises\n\nLes assises intérieures restent au sec : merci de ne pas vous y asseoir en maillot mouillé.\n\nLes coussins restent hors de l’eau, et sont rentrés s’il pleut. S’ils venaient à être abîmés, ils seraient facturés.\n\nClimatisation\n\nQuand la climatisation est allumée, laissez simplement portes et fenêtres fermées.\n\nDécoration\n\nMerci de traiter avec soin la décoration, les objets et les équipements.\n\nEn cas d’incident ou de casse, signalez-le-nous rapidement : nous interviendrons.\n\nSalles d’eau\n\nPour préserver nos installations, seul le papier se jette dans les sanitaires ; une poubelle est prévue pour le reste.",
    "cles": "Conservez clés et badges en lieu sûr, et restituez-les au départ. Retirez vos effets du coffre avant de quitter la maison.\n\nUn coffre-fort est à votre disposition. Gardez toujours sa clé sur vous.\n\nUne clé ou un badge égaré ? Nous le remplaçons volontiers ; une participation de 120\u00A0€ vous sera alors demandée.",
    "visiteurs": "Seules les personnes inscrites à la réservation peuvent accéder à la villa. Toute visite imprévue est soumise à l’accord du propriétaire.",
    "vie": "Dans la journée, merci de conserver un volume raisonnable.\n\nEntre minuit et 8\u00A0h, pas de musique forte ni de fête.\n\nPour un besoin, un problème technique ou une question sur la maison, adressez-vous à l’équipe, à Mehdi ou à Jalil.\n\nMerci de nous aider à préserver la tranquillité de la villa et de son environnement.",
    "depart": "Nous espérons que vous aurez passé un\nmerveilleux\u00A0séjour.\n\nLe départ est prévu à 11\u00A0h.\n\nUn départ tardif est possible uniquement après\u00A0confirmation, selon le calendrier et les prochaines\u00A0arrivées.\n\nAvant de quitter la maison\n\nConvenez de l’heure avec l’équipe.\nRendez clés et badges.\nVérifiez vos affaires, vos chargeurs et le coffre.\nRéglez les services pris en plus."
  };

async function open(w, h, url, stay) {
  const b = await H.browser();
  const ctx = await b.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR" }));
  await ctx.route("**/*", (r) => { const u = r.request().url(); return (u.startsWith(srv.origin) || u.startsWith("file://")) ? r.continue() : r.abort(); });
  await ctx.addInitScript("window.linesOf = " + linesOf.toString());
  if (stay) await ctx.addInitScript((s) => { localStorage.setItem("villazeno.stay", "demo"); localStorage.setItem("villazeno.stayKey", "x"); localStorage.setItem("villazeno.stayPack", JSON.stringify({ id: "demo", k: "x", at: Date.now(), stay: s, items: [] })); }, stay);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url.startsWith("file://") ? url : srv.origin + url);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  return { ctx, page, errors };
}
async function openSec(page, id) {
  await page.click(`details[data-sec="${id}"] summary`);
  await page.waitForTimeout(200);
}
// Texte et géométrie (bords, haut relatif, hauteur) des blocs d'une section ouverte.
const secShape = (id) => {
  const g = document.querySelector(`details[data-sec="${id}"] .guide-body`);
  const top = g.getBoundingClientRect().top;
  const r1 = (v) => Math.round(v * 10) / 10;
  return { text: g.innerText, boxes: [...g.querySelectorAll("p, .facts > div, h3, li")].map((e) => { const r = e.getBoundingClientRect(); return [e.tagName, r1(r.left), r1(r.right), r1(r.top - top), r1(r.height)].join(","); }) };
};
// Lignes dessinées d'un élément (hauts distincts des rectangles de ses nœuds texte).
const linesOf = (el) => { const s = new Set(); const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = tw.nextNode())) { const r = document.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width > 0) s.add(Math.round(q.top)); } return s.size; };
async function shotSec(page, id, file) {
  const d = page.locator(`details[data-sec="${id}"]`);
  await d.screenshot({ path: SHOT(file) });
}

for (const [w, h, dev] of SIZES) {
  test("P9 La Villa à " + w + "×" + h + " : texte de chaque section = maquette v3 mot pour mot, aucune erreur", async () => {
    const P = await open(w, h, "/guest/villa.html");
    try {
      for (const id of Object.keys(VILLA)) {
        await openSec(P.page, id);
        assert.equal(await P.page.locator(`details[data-sec="${id}"] .guide-body`).innerText(), VILLA[id], id + " : texte de la maquette");
        assert.equal(await P.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, id + " : pas de débordement horizontal");
        await shotSec(P.page, id, "p9-villa-" + id + "-" + dev + ".png");
      }
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });

  test("P9 La Villa à " + w + "×" + h + " : rendu identique à la maquette villa-v3 (texte et géométrie, 10 sections)", { skip: !fs.existsSync(MAQ_VILLA) && "maquette absente (VZ_MAQUETTES)" }, async () => {
    const S = await open(w, h, "/guest/villa.html");
    const M = await open(w, h, "file://" + MAQ_VILLA);
    try {
      for (const id of Object.keys(VILLA)) {
        await openSec(S.page, id); await openSec(M.page, id);
        const a = await S.page.evaluate(secShape, id), m = await M.page.evaluate(secShape, id);
        assert.equal(a.text, m.text, id + " : texte = maquette");
        assert.deepEqual(a.boxes, m.boxes, id + " : géométrie = maquette");
      }
    } finally { await S.ctx.close(); await M.ctx.close(); }
  });

  test("P9 La Villa à " + w + "×" + h + " : cartes Arrivée/Départ dans les marges du texte, jamais au bord ; « dérangés » après le ménage ; Rideaux sur deux lignes ; horaires ; 3 lits bébé et 3 chaises hautes", async () => {
    const P = await open(w, h, "/guest/villa.html");
    try {
      await openSec(P.page, "bienvenue");
      const c = await P.page.evaluate(() => {
        const d = document.querySelector('details[data-sec="bienvenue"]');
        const p = d.querySelector(".guide-body > p");
        const k = [...d.querySelectorAll(".facts > div")].map((e) => e.getBoundingClientRect());
        let end = 0; const tn = p.firstChild; // fin de la plus longue ligne (dernier glyphe visible)
        for (let i = 0; i < tn.length; i++) { if (/\s/.test(tn.data[i])) continue; const r = document.createRange(); r.setStart(tn, i); r.setEnd(tn, i + 1); end = Math.max(end, r.getBoundingClientRect().right); }
        const pr = p.getBoundingClientRect();
        return { n: k.length, arrL: k[0].left, arrR: k[0].right, depL: k[1].left, depR: k[1].right, pL: pr.left, pR: pr.right, end, sec: d.getBoundingClientRect().right, labels: [...d.querySelectorAll(".facts small")].map((e) => e.textContent), vals: [...d.querySelectorAll(".facts strong")].map((e) => e.textContent), valLines: [...d.querySelectorAll(".facts strong")].map(linesOf) };
      }, null);
      assert.equal(c.n, 2);
      assert.deepEqual(c.labels, ["Arrivée", "Départ"]);
      assert.deepEqual(c.vals, ["dès 15" + NB + "h", "avant 11" + NB + "h"]);
      assert.deepEqual(c.valLines, [1, 1], "valeurs sur une ligne");
      assert.ok(Math.abs(c.arrL - c.pL) < 0.5, "Arrivée : bord gauche = marge du texte (" + c.arrL + " / " + c.pL + ")");
      assert.ok(c.depR <= c.pR + 0.01, "Départ : bord droit dans la marge droite du texte (" + c.depR + " ≤ " + c.pR + ")");
      assert.ok(c.sec - c.depR >= c.sec - c.pR, "gouttière droite des cartes ≥ celle du texte");
      assert.ok(c.sec - c.depR >= 40, "cartes loin du bord de la section (" + (c.sec - c.depR) + " px)");
      // Maquette : bloc de 238 px, calé sur la plus longue ligne (237,92 px dans Chrome ; WebKit dessine la police un peu plus large).
      assert.ok(Math.abs(c.depR - c.arrL - 238) < 0.5, "bloc des cartes = 238 px comme la maquette");
      assert.ok(Math.abs(c.depR - c.end) <= 4, "Départ s'arrête à la fin de la plus longue ligne (±4 px ; " + c.depR + " / " + c.end + ")");
      assert.ok(Math.abs((c.arrR - c.arrL) - (c.depR - c.depL)) < 0.5, "cartes de même largeur");

      await openSec(P.page, "equipe");
      const e = await P.page.evaluate(() => [...document.querySelectorAll('details[data-sec="equipe"] .guide-body > *')].map((x) => [x.className, x.textContent]));
      assert.equal(e.length, 3);
      assert.equal(e[0][0], "who"); assert.match(e[0][1], /pour le ménage de la villa et la préparation de vos repas\.$/);
      assert.deepEqual(e[1], ["", "Si vous préférez ne pas être dérangés pendant le ménage, dites-le-nous : nous respecterons votre tranquillité."], "paragraphe « dérangés » juste après le ménage, avant Sécurité");
      assert.equal(e[2][0], "who"); assert.match(e[2][1], /^Sécurité 24/);
      assert.equal(await P.page.evaluate(() => linesOf(document.querySelector('details[data-sec="equipe"] .nw'))), 1, "« dites-le-nous » insécable");

      await openSec(P.page, "quotidien");
      const r = await P.page.evaluate(() => {
        const part = document.querySelector('details[data-sec="quotidien"] .part');
        const ps = [...part.querySelectorAll("p")];
        return { h3: part.querySelector("h3").textContent, n: ps.length, first: ps[0].textContent, firstLines: linesOf(ps[0]), gap: ps[1].getBoundingClientRect().top - ps[0].getBoundingClientRect().bottom, second: ps[1].textContent };
      });
      assert.equal(r.h3, "Rideaux");
      assert.equal(r.n, 2, "Rideaux : deux paragraphes");
      assert.equal(r.first, "Maniez-les tout en douceur, sans tirer.");
      assert.equal(r.firstLines, 1, "« sans tirer. » termine sa ligne");
      assert.ok(r.gap > 0, "retour à la ligne après « sans tirer » (écart " + r.gap + " px)");
      assert.match(r.second, /^Les rideaux du salon et de la salle à manger sont délicats ; /);

      await openSec(P.page, "repas");
      const m = await P.page.evaluate(() => [...document.querySelectorAll('details[data-sec="repas"] .meal')].map((x) => [x.textContent, linesOf(x)]));
      assert.deepEqual(m, [["Petit-déjeuner 7" + NB + "h" + NB + "–" + NB + "11" + NB + "h" + NB + "30", 1], ["Déjeuner 12" + NB + "h" + NB + "–" + NB + "15" + NB + "h" + NB + "30", 1], ["Dîner 19" + NB + "h" + NB + "–" + NB + "21" + NB + "h", 1]], "horaires de Restauration, une ligne chacun");

      await openSec(P.page, "famille");
      assert.equal(await P.page.locator('details[data-sec="famille"] .guide-body p').first().innerText(), "La villa est de plain-pied. Trois lits bébé et trois chaises hautes sont à votre disposition.");
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}

// ---------- Piscine : états « aucun », A et C (maquette textes-villa-piscine-v1) + chauffage offert (pièce 11) ----------
const POOL = (pool, jacuzzi) => ({ prenom: "Camille", nom: "Durand", arrival: "2026-12-12", departure: "2026-12-19", adults: 2, pool, jacuzzi });
const PISCINE = {
  aucun: { stay: null, title: "Chauffage sur demande", items: [], empty: "Si vous souhaitez l’eau à 28" + NB + "°C, ou plus fraîche, il vous suffit de nous en parler. Merci de nous prévenir 48" + NB + "h à l’avance.", cls: "hv-none" },
  A: { stay: POOL({ days: 4, rate: 60, offert: false }, { days: 4, rate: 35, offert: false }), title: "Chauffage prévu", items: ["Piscine · 4" + NB + "jours × 60" + NB + "€ = 240" + NB + "€ · 28" + NB + "°C", "Jacuzzi · 4" + NB + "jours × 35" + NB + "€ = 140" + NB + "€ · 28" + NB + "°C"], empty: null, cls: "hv-res" },
  C: { stay: POOL({ days: 4, rate: 60, offert: false }, { days: 0, rate: 35, offert: false }), title: "Chauffage prévu", items: ["Piscine · 4" + NB + "jours × 60" + NB + "€ = 240" + NB + "€ · 28" + NB + "°C", "Jacuzzi · si vous souhaitez l’eau à 28" + NB + "°C, ou plus fraîche, il vous suffit de nous en parler."], empty: null, cls: "hv-res" },
  // Pièce 11 : chauffage offert = même titre et même ligne que le cas payant, sans prix ni « offert ».
  "offert-piscine": { stay: POOL({ days: 4, rate: 0, offert: true }, { days: 0, rate: 35, offert: false }), title: "Chauffage prévu", items: ["Piscine · 4" + NB + "jours · 28" + NB + "°C", "Jacuzzi · si vous souhaitez l’eau à 28" + NB + "°C, ou plus fraîche, il vous suffit de nous en parler."], empty: null, cls: "hv-res", shot: "p11-piscine-offert-piscine-" },
  "offert-jacuzzi": { stay: POOL({ days: 0, rate: 60, offert: false }, { days: 3, rate: 35, offert: true }), title: "Chauffage prévu", items: ["Piscine · si vous souhaitez l’eau à 28" + NB + "°C, ou plus fraîche, il vous suffit de nous en parler.", "Jacuzzi · 3" + NB + "jours · 28" + NB + "°C"], empty: null, cls: "hv-res", shot: "p11-piscine-offert-jacuzzi-" },
  "offert-deux": { stay: POOL({ days: 4, rate: 60, offert: true }, { days: 1, rate: 35, offert: true }), title: "Chauffage prévu", items: ["Piscine · 4" + NB + "jours · 28" + NB + "°C", "Jacuzzi · 1" + NB + "jour · 28" + NB + "°C"], empty: null, cls: "hv-res", shot: "p11-piscine-offert-" },
};
for (const [w, h, dev] of SIZES) {
  for (const [state, X] of Object.entries(PISCINE)) {
    test("P9 Piscine état " + state + " à " + w + "×" + h + " : textes de la maquette mot pour mot, un écran", async () => {
      const P = await open(w, h, "/guest/piscine.html", X.stay);
      try {
        await P.page.locator("[data-heating-title]", { hasText: X.title }).waitFor({ timeout: 5000 });
        const v = await P.page.evaluate(() => {
          const card = document.querySelector("[data-heating]"), em = card.querySelector("[data-heating-empty]"), s = document.querySelector(".screen");
          return { lead: document.querySelector(".page-lead").textContent, title: card.querySelector("[data-heating-title]").textContent, titleLines: linesOf(card.querySelector("[data-heating-title]")),
            items: [...card.querySelectorAll("[data-heating-list] li")].filter((li) => li.offsetParent).map((li) => li.textContent),
            empty: em.offsetParent ? em.textContent : null, cls: card.className, scroll: s.scrollHeight - s.clientHeight, x: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        });
        assert.equal(v.lead, "Demander l’entretien de la piscine");
        assert.equal(v.title, X.title); assert.equal(v.titleLines, 1);
        assert.deepEqual(v.items, X.items);
        assert.equal(v.empty, X.empty);
        assert.match(v.cls, new RegExp("\\b" + X.cls + "\\b"));
        assert.doesNotMatch(await P.page.locator("main").innerText(), /sans frais|réservé|Aucune prestation|rafraîchir|À demander/, "anciens textes absents");
        // Pièce 11 : jamais « offert » (ni « gratuit ») dans un texte affiché ou lu, quel que soit l'état.
        const shown = await P.page.evaluate(() => document.body.innerText + "\n" + [...document.querySelectorAll("[aria-label],[title],[alt],[placeholder]")].map((e) => [e.getAttribute("aria-label"), e.getAttribute("title"), e.getAttribute("alt"), e.getAttribute("placeholder")].join(" ")).join("\n") + "\n" + document.title);
        assert.doesNotMatch(shown, /offert|gratuit/i, "aucun « offert » sur la page Piscine");
        assert.equal(v.scroll, 0, "aucun défilement"); assert.equal(v.x, 0);
        await P.page.screenshot({ path: SHOT((X.shot || "p9-piscine-" + state + "-") + dev + ".png") });
        assert.deepEqual(P.errors, []);
      } finally { await P.ctx.close(); }
    });
  }
}

// ---------- Restauration : prix de la coupe de fruits ----------
for (const [w, h, dev] of SIZES) {
  test("P9 Restauration à " + w + "×" + h + " : prix de la coupe de fruits dans la couleur des autres prix (pas l'accent --pise)", async () => {
    const P = await open(w, h, "/guest/restauration.html", { prenom: "Camille", nom: "Durand", arrival: "2026-12-12", departure: "2026-12-19", adults: 2 });
    try {
      await P.page.click("[data-meal='breakfast']");
      await P.page.click("[data-bf-tab='supplements']");
      await P.page.locator("[data-extra-price='fruit_bowl']").waitFor({ state: "visible", timeout: 5000 });
      const v = await P.page.evaluate(() => {
        const col = (el) => getComputedStyle(el).color;
        const fruit = document.querySelector("[data-extra-price='fruit_bowl']");
        const lead = document.querySelector("[data-lead-price]");
        const total = document.querySelector(".meal-total");
        const probe = document.createElement("span"); probe.style.color = "var(--pise)"; document.body.appendChild(probe);
        const pise = col(probe); probe.remove();
        return { text: fruit.textContent, fruit: col(fruit), lead: col(lead), leadText: lead.textContent, total: col(total), pise, size: getComputedStyle(fruit).fontSize };
      });
      assert.match(v.text, /^\d+ €$/, "prix affiché");
      assert.match(v.leadText, /€/, "autre prix de la page : prix du repas dans le chapô");
      assert.equal(v.fruit, v.lead, "même couleur que le prix du chapô");
      assert.equal(v.fruit, v.total, "même couleur que le total");
      assert.notEqual(v.fruit, v.pise, "plus la couleur d'accent (rouge terre)");
      assert.equal(v.size, "13px", "taille inchangée");
      await P.page.locator("[data-extra='fruit_bowl']").screenshot({ path: SHOT("p9-fruits-prix-" + dev + ".png") });
      await P.page.screenshot({ path: SHOT("p9-fruits-page-" + dev + ".png") });
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}
