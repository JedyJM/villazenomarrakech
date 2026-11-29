// Lot 2026-11-29, pièce 3 : Mes demandes (maquette mes-demandes-1128) et récapitulatif client tout en €.
// WebKit (iPhone), sans réseau, aucun envoi réel. Données fictives.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const H = require("./helpers");

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

const STAY = { prenom: "Camille", nom: "Durand", arrival: "2026-12-12", departure: "2026-12-19", adults: 2, children: 1 };
const ITEMS = [
  { id: "t1", service: "transfert", trip_type: "arrival", people: 3, total: 400, unit: "dh", status: "Confirmée", when_date: "2026-12-12", when_time: "14:35", date_creation: "2026-12-10T10:00:00", date_confirmation: "2026-12-10 11:02" },
  { id: "r1", service: "restauration", meal: "dinner", people: 3, adults: 2, kids_4_11: 1, kids_under_4: 0, total: 50, unit: "eur", status: "Envoyée", when_date: "2026-12-14", when_time: "20:00", date_creation: "2026-12-10T09:00:00" },
  { id: "m1", service: "massage", sous_type: "relaxant", people: "", total: 900, unit: "dh", status: "Envoyée", when_date: "2026-12-14", when_time: "17:00", date_creation: "2026-12-10T08:00:00" },
  { id: "p1", service: "piscine", sous_type: "nettoyage", total: null, unit: "dh", status: "Confirmée", when_date: "2026-12-15", when_time: "09:00", date_creation: "2026-12-10T07:00:00" },
  { id: "a1", service: "activites", activity: "quad", activity_label: "Excursion en quad", people: 2, total: 600, unit: "dh", status: "Envoyée", when_date: "2026-12-16", when_time: "10:00", date_creation: "2026-12-10T06:00:00" },
  { id: "n1", service: "menage", scope: "chambres", total: null, unit: "dh", status: "Envoyée", when_date: "2026-12-17", when_time: "11:00", date_creation: "2026-12-10T05:00:00" },
  { id: "l1", service: "location_voiture", car_type: "4x4", total: null, unit: "dh", status: "Envoyée", when_date: "2026-12-13", when_time: "10:00", date_creation: "2026-12-10T04:00:00" },
];
// Copie locale de l'invité (villazeno.demandes) : soins et espaces détaillés.
const LOCAL = [
  { id: "m1", service: "massage", fields: { soins: [{ label: "Massage relaxant", people: 2, price: 450 }] } },
  { id: "p1", service: "piscine", fields: { areas: ["piscine", "jacuzzi"] } },
];

async function open(w, h, stay, items) {
  const b = await H.browser();
  const ctx = await b.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR" }));
  await ctx.route("**/*", (r) => (r.request().url().startsWith(srv.origin) ? r.continue() : r.abort()));
  if (stay) {
    await ctx.addInitScript(([s, it, loc]) => {
      localStorage.setItem("villazeno.stay", "demo"); localStorage.setItem("villazeno.stayKey", "x");
      localStorage.setItem("villazeno.stayPack", JSON.stringify({ id: "demo", k: "x", at: Date.now(), stay: s, items: it }));
      localStorage.setItem("villazeno.demandes", JSON.stringify(loc));
    }, [stay, items, LOCAL]);
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(srv.origin + "/guest/demandes.html");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  return { ctx, page, errors };
}

for (const [w, h] of [[390, 844], [375, 667]]) {
  test("Item 4 — Mes demandes à " + w + "×" + h + " : cartes de la maquette, personnes sur chaque carte, prix en €, « 1 € = 10 MAD »", async () => {
    const P = await open(w, h, STAY, ITEMS);
    try {
      await P.page.locator("[data-demand-list] li").nth(6).waitFor({ timeout: 10000 });
      const v = await P.page.evaluate(() => {
        // Hauteur d'une seule ligne (le « Confirmée le … » caché pour l'écran n'occupe pas de place).
        const lines = (el) => { const cs = getComputedStyle(el); const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2; return Math.round((el.getBoundingClientRect().height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / lh); };
        return {
          lead: document.querySelector("[data-demand-sum]").innerText,
          cards: [...document.querySelectorAll(".dcard")].map((li) => ({
            title: li.querySelector("strong").innerText,
            chip: li.querySelector(".chip").innerText,
            det: li.querySelector(".det").textContent,
            cut: li.querySelector(".det").scrollWidth > li.querySelector(".det").clientWidth,
            when: li.querySelector(".when").textContent,
            px: li.querySelector(".px") ? li.querySelector(".px").textContent : null,
            one: [li.querySelector("strong"), li.querySelector(".chip"), li.querySelector(".when")].every((e) => lines(e) === 1),
            pl: getComputedStyle(li.querySelector(".pl")).getPropertyValue("--pl").trim(),
          })),
          rate: document.querySelector("[data-demand-rate]").offsetParent ? document.querySelector("[data-demand-rate]").textContent : null,
          list: document.querySelector("[data-demand-list]").innerText,
          recap: document.querySelector("[data-recap-link]").innerText,
          empty: !document.querySelector("[data-demand-empty]").hidden,
          x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      assert.equal(v.lead, "7 demandes · 5 en attente");
      const NB = "\u00A0";
      assert.deepEqual(v.cards.map((c) => [c.title, c.det, c.px]), [
        ["Transfert", "Aéroport → villa · 3 passagers", "40" + NB + "€"],
        ["Restauration", "Dîner · 2 adultes · 1 enfant", "50" + NB + "€"],
        ["Massages & soins", "Massage relaxant · 2" + NB + "pers.", "90" + NB + "€"],
        ["Piscine & jacuzzi", "Entretien de la piscine et du jacuzzi · 3" + NB + "pers.", null],
        ["Expériences", "Excursion en quad · 2" + NB + "pers.", "60" + NB + "€"],
        ["Ménage", "Chambres uniquement · 3" + NB + "pers.", null],
        ["Location de voiture", "4×4 · 3" + NB + "pers.", null],
      ]);
      assert.equal(v.cards[0].when.split(" · ").slice(0, 2).join(" · "), "Sam. 12" + NB + "déc. · 14:35");
      assert.equal(v.cards[0].chip, "Confirmée");
      v.cards.forEach((c) => {
        assert.match(c.det, /\d+\s(pers\.|passagers?|adultes?)/, "personnes : " + c.title);
        assert.equal(c.cut, false, "détail entier : " + c.title);
        assert.equal(c.one, true, "une ligne : " + c.title);
        assert.match(c.pl, /pictos\/plume\//, "picto plume : " + c.title);
      });
      assert.doesNotMatch(v.list, /\bMAD\b|\bDH\b/, "prix des cartes en €");
      assert.equal(v.rate, "1" + NB + "€ = 10" + NB + "MAD");
      assert.equal(v.recap, "Récapitulatif de séjour");
      assert.equal(v.empty, false);
      assert.equal(v.x, 0);
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });

  test("Item 4 — Mes demandes vide à " + w + "×" + h + " : cloche, textes de md-vide, bouton Récapitulatif, pas de taux", async () => {
    const P = await open(w, h, null, []);
    try {
      await P.page.locator("[data-demand-empty]").waitFor({ timeout: 10000 });
      const v = await P.page.evaluate(() => {
        const r = document.querySelector("[data-recap-link]").getBoundingClientRect();
        return {
          text: document.querySelector("[data-demand-empty]").innerText,
          bell: getComputedStyle(document.querySelector(".md-bell")).width,
          rate: !!document.querySelector("[data-demand-rate]").offsetParent,
          lead: document.querySelector("[data-demand-sum]").innerText,
          recapVisible: r.bottom <= window.innerHeight && r.height > 0,
        };
      });
      assert.match(v.text, /Aucune demande pour l’instant[\s\S]*Vos réservations apparaîtront ici, avec leur confirmation\./);
      assert.equal(v.bell, "72px");
      assert.equal(v.rate, false);
      assert.equal(v.lead, "");
      assert.equal(v.recapVisible, true);
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}

test("Item 17 — récapitulatif client : montants en €, aucun montant en MAD, mention « 1 € = 10 MAD »", async () => {
  const P = await open(390, 844, Object.assign({}, STAY, { pool: { days: 3, rate: 60, offert: false } }), [
    { id: "r2", service: "restauration", meal: "lunch", people: 3, adults: 3, total: 45, unit: "eur", status: "Terminée", when_date: "2026-12-13", when_time: "12:30", date_creation: "2026-12-12T10:00:00" },
    { id: "a2", service: "activites", activity: "quad", activity_label: "Excursion en quad", people: 2, total: 600, unit: "dh", status: "Terminée", when_date: "2026-12-13", when_time: "10:00", date_creation: "2026-12-12T09:00:00" },
  ]);
  try {
    await P.page.goto(srv.origin + "/guest/recap.html");
    await P.page.locator("[data-bill] .recap-sum").waitFor({ timeout: 10000 });
    const bill = await P.page.textContent("[data-bill]");
    const paid = await P.page.textContent("[data-paid]");
    assert.match(bill, /180\s€/);
    assert.match(bill, /Total à régler225\s€/);
    assert.match(paid, /60\s€/);
    assert.doesNotMatch(bill + paid, /MAD|DH|soit/);
    assert.match(await P.page.textContent(".recap-rate"), /^Taux appliqué\s:\s1\s€ = 10\sMAD$/);
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});
