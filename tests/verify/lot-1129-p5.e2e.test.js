// Lot 2026-11-29, pièce 5 : Demandes v2 et Séjours v7 (admin). WebKit
// (iPhone), sans réseau : /exec simulé par des réponses fictives (aucun nom
// réel), rien n'est envoyé (Relancer ouvre seulement un lien wa.me).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const H = require("./helpers");
const { layoutProblems } = require("./layout");

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

const d = H.day;
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const DEMANDES = [
  { id: "q1", service: "restauration", sous_type: "dinner", meal: "dinner", guest: "Inès Moreau", adults: 4, date: d(0), time: "20:00", status: "Envoyée", created: ago(46), staff: "Fouzia", total: 240 },
  { id: "q2", service: "piscine", sous_type: "chauffage", guest: "Inès Moreau", date: d(1), time: "17:00", status: "Envoyée", created: ago(180), staff: "Hicham", total: 600 },
  { id: "q3", service: "transfert", sous_type: "departure", guest: "Inès Moreau", adults: 4, date: d(-1), time: "09:00", status: "Confirmée", created: ago(3000), staff: "Hicham", total: 350 },
  // Pire cas : long prénom, trois types de convives, suppléments.
  { id: "q4", service: "restauration", sous_type: "breakfast", meal: "breakfast", guest: "Marie-Christine Exemple", adults: 12, kids_4_11: 3, kids_under_4: 2, extras: "corbeille de fruits, œufs tajine ×2, jus pressés, crêpes", date: d(2), time: "09:30", status: "Envoyée", created: ago(30), staff: "Fouzia", total: 150 },
  { id: "q5", service: "massage", sous_type: "decouverte+manucure+jambes", guest: "Inès Moreau", date: d(0), time: "11:00", status: "Annulée", created: ago(500), staff: "Massages & soins", total: 900 },
];

const ZEN = [
  { id: "Z1", bien: "Villa Zen'O", portal: true, nom: "Claire Exemple", arrival: "2026-11-04", departure: "2026-11-08", source: "Direct", adults: 2, children: 0, k: "k1", statut: "" },
  { id: "Z2", bien: "Villa Zen'O", portal: true, nom: "Paul Wilson", arrival: "2026-11-11", departure: "2026-11-16", source: "Booking.com", adults: 2, children: 0, k: "k2", statut: "" },
  { id: "Z3", bien: "Villa Zen'O", portal: true, nom: "Léo Martin", arrival: "2026-11-19", departure: "2026-11-26", source: "Airbnb", adults: 2, children: 0, k: "k3", statut: "" },
  { id: "Z4", bien: "Villa Zen'O", portal: true, nom: "Nora Exemple", arrival: "2026-11-27", departure: "2026-12-02", source: "Airbnb", adults: 2, children: 0, k: "k4", statut: "" },
  { id: "Z5", bien: "Villa Zen'O", portal: true, nom: "Sans Départ", arrival: "2026-11-20", departure: "", source: "Booking.com", adults: 2, children: 0, k: "k5", statut: "" },
];
const OTHERS = [
  { bien: "M avenue", portal: false, source: "Booking.com", statut: "", arrival: "2026-11-06", departure: "2026-11-10", guests: 2, origine: "gmail" },
  { bien: "M avenue", portal: false, source: "Airbnb", statut: "", arrival: "2026-11-21", departure: "2026-11-28", guests: 2, origine: "gmail" },
  { bien: "Villa la tour", portal: false, source: "Airbnb", statut: "", arrival: "2027-07-03", departure: "2027-07-10", guests: 6, origine: "gmail" },
  { bien: "Villa la tour", portal: false, source: "Airbnb", statut: "annulée", arrival: "2026-11-12", departure: "2026-11-15", guests: 6, origine: "gmail" },
];

async function open(w, h, path, opts) {
  opts = opts || {};
  const b = await H.browser();
  const ctx = await b.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
  const log = [];
  await ctx.route("**/*", (r) => {
    const url = r.request().url();
    if (url.startsWith(srv.origin)) return r.continue();
    if (url.startsWith("https://script.google.com/macros/")) {
      const req = r.request();
      let action = new URL(url).searchParams.get("action") || "";
      if (!action && req.method() === "POST") { try { action = JSON.parse(req.postData() || "{}").action || ""; } catch (e) {} }
      log.push(action);
      const body = action === "stays" ? { ok: true, stays: opts.zen || ZEN }
        : action === "stays-stats" ? { ok: true, stays: (opts.zen || ZEN).concat(opts.others || OTHERS) }
        : action === "demandes" ? { ok: true, items: opts.demandes || DEMANDES }
        : action === "set-demande" ? { ok: true }
        : { ok: true, items: [] };
      return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    }
    return r.abort();
  });
  const page = await ctx.newPage();
  if (opts.clock) await page.clock.setFixedTime(new Date(opts.clock));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(srv.origin + path);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errors, log };
}
async function ready(page) {
  await page.locator("[data-sync] [data-refresh]:not([disabled])").waitFor({ timeout: 20000 });
  await page.waitForTimeout(200);
}
function oneLine(sel) {
  // Each visible text of the screen on ONE line, never cut (admin rule).
  const out = [];
  document.querySelectorAll(sel).forEach((el) => {
    if (!el.getClientRects().length) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden") return;
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
    const r = document.createRange();
    r.selectNodeContents(el);
    const ys = [...r.getClientRects()].filter((x) => x.width > 0).map((x) => x.top).sort((a, b) => a - b);
    let lines = ys.length ? 1 : 0;
    for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] > lh * 0.6) lines++;
    const tops = { size: lines };
    const cut = el.scrollWidth > el.clientWidth + 1;
    if (cut || tops.size > 1) out.push(el.className + ": « " + el.textContent.trim().slice(0, 60) + " »" + (cut ? " coupé" : " " + tops.size + " lignes"));
    if (parseFloat(cs.fontSize) < 12) out.push("< 12 px : " + el.textContent.trim().slice(0, 30));
    if (cs.textOverflow === "ellipsis") out.push("ellipse : " + el.textContent.trim().slice(0, 30));
  });
  return out;
}
const DEM_TEXTS = "main h1, main .filters button, main .req-title, main .req-meta, main .req-price, main .req-staff, main .req-chip, main .req-actions > *, main .kicker, main .req-group, main .empty, main [data-stamp], main [data-refresh], main .note, main .statut-sheet button, .bottom-nav a > span:last-child";
function targets(sel) {
  const out = [];
  document.querySelectorAll(sel).forEach((el) => {
    if (!el.getClientRects().length) return;
    const r = el.getBoundingClientRect();
    if (r.height < 44 - 0.5) out.push((el.textContent.trim() || el.getAttribute("aria-label")) + " " + Math.round(r.height) + " px");
  });
  return out;
}

for (const [w, h] of [[390, 844], [375, 667]]) {
  test("Demandes v2 à " + w + "×" + h + " : maquette, une ligne par texte, cibles 44 px, Actualiser sous la liste", async () => {
    const P = await open(w, h, "/admin/demandes.html?test=1");
    try {
      await ready(P.page);
      const v = await P.page.evaluate(() => ({
        h1: document.querySelector("main h1").textContent,
        header: !!document.querySelector(".site-header"),
        filters: [...document.querySelectorAll("[data-filter]")].map((b) => b.textContent.trim() + (b.getAttribute("aria-pressed") === "true" ? "*" : "")),
        titles: [...document.querySelectorAll("[data-list] .req-title")].map((e) => e.textContent),
        metas: [...document.querySelectorAll("[data-list] .req-meta")].map((e) => e.textContent.replace(/ /g, " ")),
        foot: [...document.querySelectorAll("[data-list] .req-foot")].map((e) => e.textContent.replace(/[  ]/g, " ")),
        chips: [...document.querySelectorAll("[data-list] .req-chip")].map((e) => e.textContent + ":" + getComputedStyle(e).textTransform),
        stamp: document.querySelector("[data-sync] [data-stamp]").textContent,
        note: document.querySelector("main .note").textContent,
        order: (() => { const l = document.querySelector("[data-list]").getBoundingClientRect(); const s = document.querySelector("[data-sync]").getBoundingClientRect(); return s.top >= l.bottom; })(),
        fonts: [getComputedStyle(document.querySelector("main h1")).fontFamily, getComputedStyle(document.querySelector(".req-title")).fontFamily],
        exemple: /Exemple/.test(document.body.innerText),
        hscroll: document.documentElement.scrollWidth - window.innerWidth,
        badge: document.querySelector("[data-nav='demandes'] .dot").textContent,
        nav: [...document.querySelectorAll(".bottom-nav a")].map((a) => a.querySelector("span:last-child").textContent + (a.hasAttribute("aria-current") ? "*" : "")),
      }));
      assert.equal(v.h1, "Demandes");
      assert.equal(v.header, false, "plus d'en-tête « Villa Zen’O / Administration »");
      assert.deepEqual(v.filters, ["À confirmer 3*", "Aujourd’hui", "Toutes"]);
      assert.deepEqual(v.titles, ["Dîner", "Chauffage piscine", "Petit-déjeuner"]);
      assert.match(v.metas[0], /^Inès · 4 ad\. · 20:00 · il y a 46 min$/);
      assert.match(v.metas[1], /^Inès · \d{1,2} [a-zéû.]+ · 17:00 · il y a 3 h$/, "jour à venir : la date reste");
      assert.doesNotMatch(v.metas.join("|"), /Moreau|aujourd’hui|depuis/);
      assert.match(v.metas[2], /^Marie-Christine( · |$)/, "pire cas réduit, jamais coupé : " + v.metas[2]);
      assert.match(v.foot[0], /^240 € · 2 400 MAD\s*Fouzia$/);
      assert.match(v.foot[1], /^60 € · 600 MAD\s*Hicham$/);
      assert.doesNotMatch(v.foot.join("|"), /\bDH\b/);
      assert.ok(v.chips.every((c) => /:none$/.test(c)), "statuts en casse normale : " + v.chips);
      assert.match(v.stamp, /^Mis à jour à \d{2}:\d{2}$/);
      assert.equal(v.note, "Relancer ouvre WhatsApp, rien n’est envoyé.");
      assert.ok(v.order, "« Mis à jour » et « Actualiser » sous la liste");
      assert.match(v.fonts[0], /Cardo/);
      assert.match(v.fonts[1], /DM Sans/);
      assert.equal(v.exemple, false);
      assert.ok(v.hscroll <= 0, "aucun débordement horizontal");
      assert.equal(v.badge, "3");
      assert.deepEqual(v.nav, ["Aujourd’hui", "Demandes*", "Séjours", "Stats", "Réglages"]);
      assert.deepEqual(await P.page.evaluate(oneLine, DEM_TEXTS), []);
      assert.deepEqual(await P.page.evaluate(targets, "main [data-filter], main [data-refresh]"), []);
      // Ligne ouverte : trois actions de 44 px, Relancer = lien wa.me (rien n'est envoyé).
      await P.page.click("[data-open='q1']");
      const actions = await P.page.evaluate(() => [...document.querySelectorAll("[data-id='q1'] .req-actions > *")].map((e) => e.textContent + "|" + e.tagName + "|" + (e.getAttribute("href") || "").slice(0, 14)));
      assert.deepEqual(actions, ["Changer statut|BUTTON|", "Relancer|A|https://wa.me/", "Offert|BUTTON|"]);
      assert.equal(await P.page.getAttribute("[data-open='q1']", "aria-expanded"), "true");
      assert.deepEqual(await P.page.evaluate(targets, "[data-id='q1'] .req-actions > *"), []);
      assert.deepEqual(await P.page.evaluate(oneLine, DEM_TEXTS), []);
      assert.deepEqual(await layoutProblems(P.page, "main"), []);
      await H.shot(P.page, "p5-demandes-ouverte-" + w + ".png");
      // Feuille « Changer le statut ».
      await P.page.click("[data-statut='q1']");
      const sheet = await P.page.evaluate(() => ({
        label: document.querySelector("[data-sheet]").getAttribute("aria-label"),
        kicker: getComputedStyle(document.querySelector("[data-sheet] .kicker")).textTransform + ":" + document.querySelector("[data-sheet] .kicker").textContent,
        buttons: [...document.querySelectorAll("[data-sheet] button")].map((b) => b.textContent + (b.classList.contains("is-current") ? "*" : "")),
        bottom: Math.round(window.innerHeight - document.querySelector("[data-sheet]").getBoundingClientRect().bottom),
        cur: getComputedStyle(document.querySelector("[data-sheet] .is-current")).backgroundColor,
      }));
      assert.equal(sheet.label, "Changer le statut");
      assert.equal(sheet.kicker, "uppercase:Changer le statut");
      assert.deepEqual(sheet.buttons, ["Envoyée*", "Confirmée", "Terminée", "Annulée", "Fermer"]);
      assert.ok(sheet.bottom >= 76, "feuille au-dessus de la barre du bas (" + sheet.bottom + ")");
      assert.equal(sheet.cur, "rgb(47, 59, 47)", "statut actuel : fond palmeraie");
      assert.deepEqual(await P.page.evaluate(targets, "[data-sheet] button"), []);
      assert.deepEqual(await P.page.evaluate(oneLine, DEM_TEXTS), []);
      await H.shot(P.page, "p5-demandes-statut-" + w + ".png");
      await P.page.click("[data-sheet-close]");
      assert.equal(await P.page.locator("[data-sheet]").isHidden(), true);
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}

test("Demandes v2 : onglets Aujourd'hui et Toutes (groupes par jour, sans date répétée), statut et Offert enregistrés", async () => {
  const P = await open(375, 667, "/admin/demandes.html?test=1");
  try {
    await ready(P.page);
    await P.page.click("[data-filter='toutes']");
    const all = await P.page.evaluate(() => ({
      kickers: [...document.querySelectorAll("[data-list] .kicker")].map((e) => e.textContent),
      metas: [...document.querySelectorAll("[data-list] .req-meta")].map((e) => e.textContent.replace(/ /g, " ")),
      titles: [...document.querySelectorAll("[data-list] .req-title")].map((e) => e.textContent),
    }));
    assert.equal(all.kickers.length, 4, all.kickers.join("|"));
    assert.ok(all.kickers.some((k) => /^Aujourd’hui · \d+ /.test(k)));
    assert.ok(all.metas.every((m) => !/\d{1,2} (janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/.test(m)), "le groupe donne la date : " + all.metas);
    assert.ok(all.titles.includes("Transfert · départ"), all.titles.join("|"));
    assert.ok(all.titles.some((t) => /^Massage découverte \+ 2$|^Massage découverte \+ Manucure \+ Épilation jambes$|^3 soins$/.test(t)), all.titles.join("|"));
    assert.deepEqual(await P.page.evaluate(oneLine, DEM_TEXTS), []);
    assert.deepEqual(await layoutProblems(P.page, "main"), []);
    await H.shot(P.page, "p5-demandes-toutes-375.png");
    await P.page.click("[data-filter='aujourd']");
    const titles = await P.page.locator("[data-list] .req-title").allInnerTexts();
    assert.ok(titles.includes("Dîner"), titles.join("|"));
    // Statut : set-demande attendu, la ligne suit.
    await P.page.click("[data-open='q1']");
    await P.page.click("[data-statut='q1']");
    await P.page.click("[data-set='Confirmée']");
    await P.page.waitForFunction(() => /Confirmée/.test(document.querySelector("[data-id='q1'] .req-chip").textContent));
    // La ligne reste ouverte après le changement de statut (comportement existant).
    await P.page.click("[data-offert='q1']");
    await P.page.waitForFunction(() => document.querySelector("[data-offert='q1']") && document.querySelector("[data-offert='q1']").getAttribute("aria-pressed") === "true");
    assert.equal(P.log.filter((a) => a === "set-demande").length, 2);
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

