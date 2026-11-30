// Lot 2026-11-29, pièce 4 : base commune admin (barre du bas), Connexion v1c,
// Aujourd'hui v2 (trois biens). WebKit (iPhone), sans réseau : /exec simulé
// par des réponses fictives (aucun nom réel), rien n'est envoyé.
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
// Villa Zen'O (action=stays) : un départ et une arrivée aujourd'hui.
const ZEN = [
  { id: "Z1", bien: "Villa Zen'O", portal: true, nom: "Julien Roche", arrival: d(-4), departure: d(0), source: "Booking.com", adults: 2, children: 0, totalVoyageur: 0, k: "k1", statut: "" },
  { id: "Z2", bien: "Villa Zen'O", portal: true, nom: "Inès Moreau", arrival: d(0), departure: d(4), source: "Airbnb", adults: 4, children: 0, totalVoyageur: 0, k: "k2", statut: "" },
];
// Autres biens (action=stays-stats, portal:false, sans nom).
const OTHERS = [
  { bien: "M avenue", portal: false, source: "Airbnb", statut: "", arrival: d(0), departure: d(3), guests: 2, a_completer: "", origine: "gmail" },
  { bien: "M avenue", portal: false, source: "Booking.com", statut: "", arrival: d(3), departure: "", guests: 0, a_completer: "à compléter", origine: "gmail" },
  { bien: "Villa la tour", portal: false, source: "Airbnb", statut: "annulée", arrival: d(1), departure: d(5), guests: 6, a_completer: "", origine: "gmail" },
];
const DEMANDES = [
  { id: "q1", service: "restauration", meal: "dinner", date: d(1), time: "20:00", status: "Envoyée", created: new Date().toISOString(), staff: "Fouzia" },
  { id: "q2", service: "menage", sous_type: "maison", date: d(2), time: "11:00", status: "Envoyée", created: new Date().toISOString(), staff: "Fouzia" },
  { id: "q3", service: "transfert", date: d(1), time: "09:00", status: "Confirmée", created: new Date().toISOString(), staff: "Saïd" },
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
      const action = new URL(url).searchParams.get("action") || "";
      log.push(action);
      const body = action === "stays" ? { ok: true, stays: opts.zen || ZEN }
        : action === "stays-stats" ? { ok: true, stays: (opts.zen || ZEN).concat(opts.others || OTHERS) }
        : action === "demandes" ? { ok: true, items: opts.demandes || DEMANDES }
        : { ok: true, items: [] };
      return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    }
    return r.abort();
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(srv.origin + path);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errors, log };
}
async function ready(page) {
  await page.locator("[data-sync] [data-refresh]:not([disabled])").waitFor({ timeout: 20000 });
  await page.waitForTimeout(150);
}
function oneLine() {
  // Every visible text of the screen on ONE line, never cut (admin rule).
  const out = [];
  document.querySelectorAll("main h1, main h2, main p, main strong, main .meta, main .label, main [data-more-text], main .chips button, main [data-alert-text], main .btn, main .bar, main .lab, main .wtot span, main .wnav span, .bottom-nav a > span:last-child").forEach((el) => {
    if (!el.offsetParent && getComputedStyle(el).position !== "fixed") return;
    const cs = getComputedStyle(el);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
    const r = document.createRange();
    r.selectNodeContents(el);
    const lines = new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top / (lh * 0.6))));
    const cut = el.scrollWidth > el.clientWidth + 1 && !el.classList.contains("bar");
    if (cut || lines.size > 1 && !el.matches(".lab")) out.push(el.className + ": « " + el.textContent.trim().slice(0, 50) + " »" + (cut ? " coupé" : " " + lines.size + " lignes"));
    if (parseFloat(cs.fontSize) < 12) out.push("< 12 px : " + el.textContent.trim().slice(0, 30));
  });
  return out;
}

test("Aujourd'hui v2 à 390×844 : maquette, trois biens, aucun défilement, textes sur une ligne", async () => {
  const P = await open(390, 844, "/admin/aujourdhui.html?test=1");
  try {
    await ready(P.page);
    const v = await P.page.evaluate(() => ({
      h1: document.querySelector("main h1").textContent,
      date: document.querySelector("[data-date]").textContent,
      chips: [...document.querySelectorAll("[data-biens] button")].map((b) => b.textContent + (b.getAttribute("aria-pressed") === "true" ? "*" : "")),
      group: document.querySelector("[data-biens]").getAttribute("role") + "|" + document.querySelector("[data-biens]").getAttribute("aria-label"),
      pill: document.querySelector("[data-alert]").hidden ? "" : document.querySelector("[data-alert]").textContent.trim(),
      depart: document.querySelector("[data-depart]").innerText.replace(/\u00A0/g, " ").split("\n").map((s) => s.trim()).filter(Boolean),
      arrive: document.querySelector("[data-arrive]").innerText.replace(/\u00A0/g, " ").split("\n").map((s) => s.trim()).filter(Boolean),
      encaisser: (document.querySelector("[data-depart] .btn") || {}).getAttribute ? document.querySelector("[data-depart] .btn").getAttribute("href") : "",
      lien: (document.querySelector("[data-arrive] .btn") || {}).getAttribute ? document.querySelector("[data-arrive] .btn").getAttribute("href") : "",
      more: document.querySelector("[data-more]").hidden ? "" : document.querySelector("[data-more]").textContent.replace(/\u00A0/g, " ").trim(),
      labs: [...document.querySelectorAll(".g .lab")].map((l) => l.textContent),
      off: [...document.querySelectorAll(".g .bar.off")].map((b) => b.textContent),
      today: document.querySelectorAll(".g .dh.t").length,
      region: document.querySelector("[data-gantt]").getAttribute("aria-label"),
      zenBars: [...document.querySelectorAll(".g a.bar")].map((b) => b.textContent),
      moves: document.querySelector("[data-week-moves]").textContent,
      occ: document.querySelector("[data-week-occ]").textContent,
      nav: [...document.querySelectorAll(".bottom-nav a")].map((a) => a.querySelector("span:last-child").textContent + (a.hasAttribute("aria-current") ? "*" : "")),
      badge: document.querySelector("[data-nav='demandes'] .dot").textContent,
      scroll: document.documentElement.scrollHeight - window.innerHeight,
      hscroll: document.documentElement.scrollWidth - window.innerWidth,
      exemple: /Exemple/.test(document.body.innerText),
      fonts: [getComputedStyle(document.querySelector("main h1")).fontFamily, getComputedStyle(document.querySelector(".meta")).fontFamily],
    }));
    assert.equal(v.h1, "Aujourd’hui");
    assert.match(v.date, /^(Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche) \d{1,2} [a-zéû]+$/, "date sans le nom du bien");
    assert.deepEqual(v.chips, ["Tous*", "Zen’O", "M Avenue", "La Tour"]);
    assert.equal(v.group, "group|Choisir un bien");
    assert.equal(v.pill, "2 demandes à confirmer");
    assert.deepEqual(v.depart, ["DÉPART", "Julien Roche", "Villa Zen’O", "4 nuits · Booking", "Encaisser"]);
    assert.deepEqual(v.arrive, ["ARRIVÉE", "Inès Moreau", "Villa Zen’O", "4 adultes · 4 nuits", "Lien invité"]);
    assert.equal(v.encaisser, "encaissement.html?sejour=Z1");
    assert.equal(v.lien, "sejour.html?id=Z2");
    assert.equal(v.more, "1 arrivée de plus · M Avenue · Airbnb · 2 voyageurs");
    assert.deepEqual(v.labs, ["Zen’OVilla", "M AvenueAppart.", "La TourVilla"]);
    assert.deepEqual(v.off, ["Hors saison · aucun séjour"], "La Tour : séjour annulé ignoré, hors saison");
    assert.equal(v.today, 1, "disque du jour courant");
    assert.match(v.region, /^Occupation de la semaine, \d+( [a-zéû]+)? au \d+ [a-zéû]+$/);
    assert.ok(v.zenBars.includes("Julien") || v.zenBars.includes("Inès"), "prénoms Zen'O dans le Gantt : " + v.zenBars);
    assert.match(v.moves, /^\d+ arrivées? · \d+ départs?$/);
    assert.match(v.occ, /^Occupation \d+ %$/);
    assert.deepEqual(v.nav, ["Aujourd’hui*", "Demandes", "Séjours", "Stats", "Réglages"]);
    assert.equal(v.badge, "2", "pastille chiffrée sur Demandes = même nombre");
    assert.ok(v.scroll <= 0, "aucun défilement à 390×844 (" + v.scroll + " px)");
    assert.ok(v.hscroll <= 0, "aucun débordement horizontal");
    assert.equal(v.exemple, false, "pas de badge « Exemple »");
    assert.match(v.fonts[0], /Cardo/);
    assert.match(v.fonts[1], /DM Sans/);
    assert.deepEqual(await P.page.evaluate(oneLine), []);
    assert.deepEqual(await layoutProblems(P.page, "main"), []);
    assert.deepEqual(P.errors, []);
    await H.shot(P.page, "p4-aujourdhui-390.png");
  } finally { await P.ctx.close(); }
});

test("Aujourd'hui v2 : filtre de bien (une ligne au Gantt, cartes recalculées, jamais de Lien invité hors Zen'O)", async () => {
  const P = await open(390, 844, "/admin/aujourdhui.html?test=1");
  try {
    await ready(P.page);
    await P.page.click("[data-bien='mavenue']");
    let v = await P.page.evaluate(() => ({
      pressed: document.querySelector("[data-bien='mavenue']").getAttribute("aria-pressed"),
      labs: [...document.querySelectorAll(".g .lab")].map((l) => l.textContent),
      depart: document.querySelector("[data-depart]").innerText.replace(/\u00A0/g, " ").split("\n").map((s) => s.trim()).filter(Boolean),
      arrive: document.querySelector("[data-arrive]").innerText.replace(/\u00A0/g, " ").split("\n").map((s) => s.trim()).filter(Boolean),
      buttons: document.querySelectorAll("[data-depart] .btn, [data-arrive] .btn").length,
      more: document.querySelector("[data-more]").hidden,
      bars: [...document.querySelectorAll(".g .bar")].map((b) => b.className + ":" + b.textContent + ":" + b.getAttribute("aria-label")),
    }));
    assert.equal(v.pressed, "true");
    assert.deepEqual(v.labs, ["M AvenueAppart."]);
    assert.deepEqual(v.depart, ["DÉPART", "Aucun départ"]);
    assert.deepEqual(v.arrive, ["ARRIVÉE", "Séjour Airbnb", "M Avenue", "2 voyageurs · 3 nuits"]);
    assert.equal(v.buttons, 0, "M Avenue : ni Encaisser ni Lien invité");
    assert.equal(v.more, true);
    assert.ok(v.bars.some((b) => /^bar air:Airbnb:Airbnb, M Avenue, du /.test(b)), v.bars.join(" | "));
    await H.shot(P.page, "p4-aujourdhui-mavenue.png");
    await P.page.click("[data-bien='tour']");
    v = await P.page.evaluate(() => ({
      labs: [...document.querySelectorAll(".g .lab")].map((l) => l.textContent),
      off: document.querySelectorAll(".g .bar.off").length,
      occ: document.querySelector("[data-week-occ]").textContent,
      cards: document.querySelector("[data-depart]").innerText + "|" + document.querySelector("[data-arrive]").innerText,
    }));
    assert.deepEqual(v.labs, ["La TourVilla"]);
    assert.equal(v.off, 1);
    assert.equal(v.occ, "Occupation —", "bien hors saison : pas de taux");
    assert.doesNotMatch(v.cards, /Lien invité|Encaisser/);
    // Le choix est gardé pour la session ; « Tous » remet les trois lignes.
    await P.page.reload();
    await ready(P.page);
    assert.equal(await P.page.getAttribute("[data-bien='tour']", "aria-pressed"), "true");
    await P.page.click("[data-bien='tous']");
    assert.equal(await P.page.locator(".g .lab").count(), 3);
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

test("Aujourd'hui v2 : semaines (flèches), demi-journées, « à compléter » hachuré, occupation sans La Tour fermée", async () => {
  const P = await open(390, 844, "/admin/aujourdhui.html?test=1");
  try {
    await ready(P.page);
    const geo = await P.page.evaluate(() => {
      const g = document.querySelector("[data-gantt]");
      const z = [...g.querySelectorAll("a.bar")].map((b) => b.style.gridColumn.replace(/\s/g, ""));
      return { z, todo: g.querySelectorAll(".bar.todo").length };
    });
    // Julien (départ aujourd'hui) s'arrête au matin d'aujourd'hui, Inès commence l'après-midi : ils se touchent au midi.
    const ends = geo.z.map((c) => c.split("/").map(Number));
    if (ends.length === 2) assert.equal(ends[0][1], ends[1][0], "deux séjours qui se suivent se touchent au midi : " + geo.z);
    await P.page.click("[aria-label='Semaine suivante']");
    const next = await P.page.evaluate(() => ({ t: document.querySelectorAll(".g .dh.t").length, todo: document.querySelectorAll(".g .bar.todo").length, label: document.querySelector("[data-week-label]").textContent }));
    assert.equal(next.t, 0, "le disque du jour disparaît hors de la semaine courante");
    assert.ok(geo.todo + next.todo >= 1, "séjour Booking « à compléter » hachuré");
    assert.match(next.label, /^\d{1,2}( [a-zéû.]+)?–\d{1,2} [a-zéû.]+$/);
    await P.page.click("[aria-label='Semaine précédente']");
    assert.equal(await P.page.locator(".g .dh.t").count(), 1);
    // Occupation (filtre Tous) : La Tour hors saison sort du dénominateur (7 × 2 nuits).
    const occ = await P.page.evaluate(() => Number(document.querySelector("[data-week-occ] b").textContent.replace(/\D/g, "")));
    const nights = await P.page.evaluate(() => {
      const n = [...document.querySelectorAll(".g .bar:not(.off)")].length;
      return n;
    });
    assert.ok(occ > 0 && occ <= 100 && nights >= 2, "occupation " + occ);
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

test("Aujourd'hui v2 à 375×667 : défilement permis, barre du bas visible, aucun débordement", async () => {
  const P = await open(375, 667, "/admin/aujourdhui.html?test=1");
  try {
    await ready(P.page);
    const v = await P.page.evaluate(() => {
      const nav = document.querySelector(".bottom-nav").getBoundingClientRect();
      return { navBottom: Math.round(nav.bottom), navH: Math.round(nav.height), vh: window.innerHeight, hscroll: document.documentElement.scrollWidth - window.innerWidth, h1: parseFloat(getComputedStyle(document.querySelector("main h1")).fontSize) };
    });
    assert.equal(v.navBottom, v.vh, "barre du bas collée en bas");
    assert.ok(v.navH >= 60);
    assert.ok(v.hscroll <= 0);
    assert.equal(v.h1, 28, "titre 28 px sous 700 px de haut");
    assert.deepEqual(await P.page.evaluate(oneLine), []);
    assert.deepEqual(await layoutProblems(P.page, "main"), []);
    await H.shot(P.page, "p4-aujourdhui-375.png");
    // Rien d'aujourd'hui : états vides de la maquette, pas de trop-plein.
    await P.ctx.close();
    const Q = await open(375, 667, "/admin/aujourdhui.html?test=1", { zen: [], others: [], demandes: [] });
    await ready(Q.page);
    const e = await Q.page.evaluate(() => ({
      d: document.querySelector("[data-depart] .none").textContent, a: document.querySelector("[data-arrive] .none").textContent,
      more: document.querySelector("[data-more]").hidden, pill: document.querySelector("[data-alert]").hidden,
      badge: document.querySelector("[data-nav='demandes']").classList.contains("has-dot"),
    }));
    assert.deepEqual(e, { d: "Aucun départ", a: "Aucune arrivée", more: true, pill: true, badge: false });
    assert.deepEqual(Q.errors, []);
    await Q.ctx.close();
  } catch (err) { await P.ctx.close().catch(() => {}); throw err; }
});

test("Aujourd'hui v2 : noms longs gardés sur une ligne (prénom + initiale), départ déjà encaissé sans bouton", async () => {
  const zen = [
    Object.assign({}, ZEN[0], { nom: "Marie-Charlotte Delacroix-Beaumont", encaisse_le: d(0) }),
    Object.assign({}, ZEN[1], { nom: "Anne-Sophie Vandenberghe", adults: 2, children: 2 }),
  ];
  const P = await open(375, 667, "/admin/aujourdhui.html?test=1", { zen });
  try {
    await ready(P.page);
    const v = await P.page.evaluate(() => ({
      d: document.querySelector("[data-depart] strong").textContent, a: document.querySelector("[data-arrive] strong").textContent,
      detail: document.querySelector("[data-arrive] [data-detail]").textContent,
      btn: document.querySelectorAll("[data-depart] .btn").length,
    }));
    assert.ok(["Marie-Charlotte D.", "Marie-Charlotte", "Marie-C."].includes(v.d), v.d);
    assert.ok(/^Anne-Sophie( V\.)?$/.test(v.a) || v.a === "Anne-Sophie Vandenberghe", v.a);
    assert.match(v.detail, /^4 voyageurs · 4 nuits$|^4 nuits/);
    assert.equal(v.btn, 0, "séjour déjà encaissé : pas de bouton Encaisser");
    assert.deepEqual(await P.page.evaluate(oneLine), []);
  } finally { await P.ctx.close(); }
});

test("Connexion v1c à 402×874 : photo, bloc centré, bouton Google de la maquette, aucun défilement", async () => {
  const P = await open(402, 874, "/admin/index.html");
  try {
    await P.page.waitForFunction(() => document.querySelector(".gate-photo").complete);
    const v = await P.page.evaluate(() => {
      const c = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return Math.round(r.left + r.width / 2); };
      const btn = document.querySelector("[data-google]");
      return {
        brand: document.querySelector(".gate-brand").textContent, kicker: getComputedStyle(document.querySelector(".gate-kicker")).textTransform + "|" + document.querySelector(".gate-kicker").textContent,
        lead: document.querySelector(".gate-lead").textContent, btn: btn.textContent.trim(), btnH: Math.round(btn.getBoundingClientRect().height),
        btnVisible: getComputedStyle(btn).display !== "none" && !btn.hidden,
        centers: [c(".gate-brand"), c(".gate-kicker"), c(".gate-rule"), c(".gate-lead"), c("[data-google]")],
        photo: document.querySelector(".gate-photo").naturalWidth, pos: getComputedStyle(document.querySelector(".gate-photo")).objectPosition,
        scroll: document.documentElement.scrollHeight - window.innerHeight, hscroll: document.documentElement.scrollWidth - window.innerWidth,
        nav: document.querySelectorAll(".bottom-nav").length, test: !document.querySelector("[data-test]").hidden,
        font: getComputedStyle(document.querySelector(".gate-brand")).fontFamily,
      };
    });
    assert.equal(v.brand, "Villa Zen’O");
    assert.equal(v.kicker, "uppercase|Administration");
    assert.equal(v.lead, "Accès réservé");
    assert.equal(v.btn, "Se connecter avec Google");
    assert.equal(v.btnH, 48);
    assert.equal(v.btnVisible, true, "le bouton de la maquette reste visible");
    v.centers.forEach((x) => assert.ok(Math.abs(x - 201) <= 1, "centré sur l'axe : " + v.centers));
    assert.equal(v.photo, 2048);
    assert.equal(v.pos, "54% 50%");
    assert.ok(v.scroll <= 0 && v.hscroll <= 0, "aucun défilement");
    assert.equal(v.nav, 0, "pas de barre du bas");
    assert.equal(v.test, true, "Mode test seulement en local / aperçu");
    assert.match(v.font, /Cardo/);
    await H.shot(P.page, "p4-connexion-402.png");
    await P.page.click("[data-test]");
    await P.page.waitForURL(/aujourdhui\.html/);
    await P.page.locator(".bottom-nav").waitFor();
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

test("Page admin ouverte sans session : écran Connexion v1c, rien d'autre visible", async () => {
  const P = await open(390, 844, "/admin/stats.html");
  try {
    const v = await P.page.evaluate(() => ({
      gate: !!document.querySelector("[data-gate] .gate-brand"), btn: document.querySelector("[data-gate] [data-google]").textContent.trim(),
      nav: document.querySelectorAll(".bottom-nav").length, locked: document.body.classList.contains("is-locked"),
      visible: [...document.body.children].filter((el) => el.tagName !== "SCRIPT" && !el.matches("[data-gate]") && getComputedStyle(el).display !== "none").length,
    }));
    assert.deepEqual(v, { gate: true, btn: "Se connecter avec Google", nav: 0, locked: true, visible: 0 });
  } finally { await P.ctx.close(); }
});

test("Barre du bas commune sur les écrans pas encore refaits (Séjours) : 5 cases, case active, pastille", async () => {
  const P = await open(390, 844, "/admin/sejours.html?test=1");
  try {
    await P.page.evaluate(() => sessionStorage.setItem("vz.admin.confirmer", "3"));
    await P.page.reload();
    await P.page.locator(".bottom-nav").waitFor();
    const v = await P.page.evaluate(() => {
      const nav = document.querySelector(".bottom-nav");
      const on = nav.querySelector("[aria-current]");
      return {
        labels: [...nav.querySelectorAll("a")].map((a) => a.textContent),
        on: on.getAttribute("data-nav"), color: getComputedStyle(on).color, rule: getComputedStyle(on, "::before").backgroundColor,
        bg: getComputedStyle(nav).backgroundColor, h: Math.round(nav.getBoundingClientRect().height),
        font: getComputedStyle(nav.querySelector("a")).fontFamily, size: getComputedStyle(nav.querySelector("a")).fontSize,
        badge: nav.querySelector("[data-nav='demandes'] .dot").textContent,
      };
    });
    assert.deepEqual(v.labels, ["Aujourd’hui", "3Demandes", "Séjours", "Stats", "Réglages"]);
    assert.equal(v.on, "sejours");
    assert.equal(v.color, "rgb(35, 31, 27)");
    assert.equal(v.rule, "rgb(156, 79, 51)");
    assert.equal(v.bg, "rgb(251, 248, 243)");
    assert.equal(v.h, 60);
    assert.match(v.font, /DM Sans/);
    assert.equal(v.size, "12px");
    assert.equal(v.badge, "3");
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});
