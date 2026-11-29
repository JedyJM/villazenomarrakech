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
  // Session Google fictive (jeton non JWT : jamais expiré, jamais envoyé ailleurs que vers le /exec simulé).
  if (opts.google) await ctx.addInitScript((jeu) => { try { sessionStorage.setItem("vz.admin", "session-google-fictive"); if (jeu) localStorage.setItem("vz.admin.jeu_test", "1"); } catch (e) {} }, !!opts.jeu);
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
      // F5 v2b : actif palmeraie, rayons 6 px, badge Envoyée sans rose, pictos plume peints en encre.
      const s2b = await P.page.evaluate(() => {
        const cs = (sel) => getComputedStyle(document.querySelector(sel));
        return {
          active: cs("[data-filter][aria-pressed='true']").backgroundColor,
          radius: [cs("[data-filter]").borderRadius, cs("[data-refresh]").borderRadius, cs("[data-list] .req-chip").borderRadius],
          env: cs("[data-list] .status-envoyee").backgroundColor + "|" + cs("[data-list] .status-envoyee").borderTopColor,
          icoBg: cs("[data-list] .req-ico").backgroundColor,
          icos: [...document.querySelectorAll("[data-list] .req-ico")].map((e) => e.className.replace("req-ico req-ico--", "")),
        };
      });
      assert.equal(s2b.active, "rgb(47, 59, 47)");
      assert.deepEqual(s2b.radius, ["6px", "6px", "6px"]);
      assert.equal(s2b.env, "rgb(251, 248, 243)|rgb(228, 216, 198)", "badge Envoyée : fond lin, filet sable (plus de rose)");
      assert.equal(s2b.icoBg, "rgba(0, 0, 0, 0)", "plus de pastille derrière le picto");
      assert.deepEqual(s2b.icos, ["dinner", "flame", "breakfast"]);
      await P.page.waitForTimeout(400);
      for (const [i, ico] of (await P.page.locator("[data-list] .req-ico").all()).entries()) {
        const png = (await ico.screenshot()).toString("base64");
        const dark = await P.page.evaluate(async (src) => {
          const img = new Image(); img.src = "data:image/png;base64," + src; await img.decode();
          const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
          const g = c.getContext("2d"); g.drawImage(img, 0, 0);
          const px = g.getImageData(0, 0, c.width, c.height).data; let n = 0;
          for (let k = 0; k < px.length; k += 4) if (px[k] + px[k + 1] + px[k + 2] < 300) n++;
          return n;
        }, png);
        assert.ok(dark > 40, "picto plume « " + s2b.icos[i] + " » réellement dessiné (" + dark + " px sombres)");
      }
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

/* ---------- Séjours v7 ---------- */
const NOV = "2026-11-28T12:00:00+01:00";
const SEJ_TEXTS = "main h1, main .btn-main, main .btn-sec, main [role=tab], main .cal-title span, main .cal-head span, main .cal-day b, main .stay .nm, main .ini, main .vide, .bottom-nav a > span:last-child";
// Écart validé (CONTROLES 29/11) : ligne « Mis à jour… / Actualiser » à 11,5 px, sur une ligne.
const SYNC_TEXTS = "main [data-stamp], main [data-refresh]";

for (const [w, h] of [[390, 844], [375, 667]]) {
  test("Séjours v7 à " + w + "×" + h + " : en-tête, quatre onglets, Villa + Appart par défaut (Z / M), une ligne par texte", async () => {
    const P = await open(w, h, "/admin/sejours.html?test=1", { clock: NOV });
    try {
      await ready(P.page);
      const v = await P.page.evaluate(() => ({
        h1: document.querySelector("main h1").textContent,
        header: !!document.querySelector(".site-header"),
        list: !!document.querySelector("[data-view], [data-list-view], [data-legend], [data-year]"),
        buttons: [...document.querySelectorAll("main .act > *")].map((b) => b.textContent.trim() + "|" + Math.round(b.getBoundingClientRect().width) + "|" + Math.round(b.getBoundingClientRect().height)),
        href: document.querySelector("main .btn-main").getAttribute("href"),
        tabs: [...document.querySelectorAll("[role=tab]")].map((t) => t.textContent + (t.getAttribute("aria-selected") === "true" ? "*" : "")),
        tablist: document.querySelector("[role=tablist]").getAttribute("aria-label"),
        title: document.querySelector("[data-cal-title]").textContent,
        weeks: [...document.querySelectorAll(".cal-v7 .cal-week")].map((x) => Math.round(x.getBoundingClientRect().height)),
        ini: [...document.querySelectorAll(".cal-v7 .cal-week:first-of-type .ini, .cal-v7 .cal-week")].length,
        inis: [...document.querySelectorAll(".cal-v7 .cal-week")][1] ? [...[...document.querySelectorAll(".cal-v7 .cal-week")][1].querySelectorAll(".ini")].map((i) => i.textContent + ":" + i.getAttribute("aria-label")) : [],
        zen: [...document.querySelectorAll(".cal-v7 a.stay")].map((a) => (a.querySelector(".nm") || { textContent: "" }).textContent + "|" + a.getAttribute("href")),
        others: [...document.querySelectorAll(".cal-v7 span.stay")].map((a) => (a.querySelector(".nm") || { textContent: "" }).textContent + "|" + a.getAttribute("aria-label")),
        bar: (() => { const b = document.querySelector(".cal-v7 .stay .bar"); return Math.round(b.getBoundingClientRect().height) + "|" + Math.round(b.parentNode.getBoundingClientRect().height) + "|" + getComputedStyle(b).backgroundColor; })(),
        today: document.querySelectorAll(".cal-v7 .is-today").length,
        stamp: document.querySelector("[data-stamp]").textContent,
        fonts: [getComputedStyle(document.querySelector("main h1")).fontFamily, getComputedStyle(document.querySelector("[role=tab]")).fontFamily, getComputedStyle(document.querySelector(".cal-title")).fontFamily],
        exemple: /Exemple/.test(document.body.innerText),
        legend: /Booking\.com\s*Direct\s*Agences/.test(document.body.innerText),
        hscroll: document.documentElement.scrollWidth - window.innerWidth,
        clip: (() => { const c = document.querySelector(".cal-v7").getBoundingClientRect(); return [...document.querySelectorAll(".cal-v7 .stay .bar")].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.right > c.right + 0.5 || r.left < c.left - 0.5); }).length; })(),
      }));
      assert.equal(v.h1, "Séjours");
      assert.equal(v.header, false);
      assert.equal(v.list, false, "plus de vue Liste ni de légende");
      const [main, sec] = v.buttons.map((b) => b.split("|"));
      assert.equal(main[0], "Nouvelle réservation");
      assert.equal(sec[0], "Importer Gmail");
      assert.equal(main[1], sec[1], "même largeur");
      assert.equal(main[2], "44");
      assert.equal(sec[2], "44");
      assert.equal(v.href, "nouveau.html");
      assert.deepEqual(v.tabs, ["Villa + Appart*", "Villa", "Appart", "Tour"]);
      assert.equal(v.tablist, "Logement");
      assert.equal(v.title, "Novembre 2026");
      assert.deepEqual(v.weeks, [69, 69, 69, 69, 69, 69], "deux lignes par semaine : 22 + 2×21 + 5");
      assert.deepEqual(v.inis, ["Z:Zen’O", "M:M Avenue"]);
      assert.ok(v.zen.includes("Claire|sejour.html?id=Z1"), v.zen.join(" "));
      assert.ok(v.zen.some((z) => /^\|sejour\.html\?id=Z2$/.test(z)), "bout de séjour trop court : nom omis, jamais coupé");
      assert.ok(!v.zen.some((z) => /Z5/.test(z)), "séjour sans départ exclu du calendrier");
      assert.ok(v.others.some((o) => /^Booking\|M Avenue · Booking\.com · /.test(o)), v.others.join(" "));
      assert.equal(v.bar.split("|")[0], "8", "barre de 8 px");
      assert.equal(v.bar.split("|")[1], "21", "cible de 21 px");
      assert.equal(v.today, 1);
      assert.match(v.stamp, /^Mis à jour aujourd’hui à \d{2}:\d{2}$/);
      assert.match(v.fonts[0], /Cardo/);
      assert.match(v.fonts[1], /DM Sans/);
      assert.match(v.fonts[2], /Cardo/);
      assert.equal(v.exemple, false);
      assert.equal(v.legend, false);
      assert.ok(v.hscroll <= 0);
      assert.equal(v.clip, 0, "barres recadrées dans la carte");
      assert.deepEqual(await P.page.evaluate(oneLine, SEJ_TEXTS), []);
      assert.deepEqual((await P.page.evaluate(oneLine, SYNC_TEXTS)).filter((x) => !/^< 12 px/.test(x)), [], "synchro sur une ligne");
      assert.deepEqual(await P.page.evaluate(() => [...document.querySelectorAll("main [data-stamp], main [data-refresh]")].map((e) => getComputedStyle(e).fontSize)), ["11.5px", "11.5px"], "écart validé : 11,5 px");
      assert.deepEqual(await P.page.evaluate(targets, "main .act > *, main [role=tab], main .cal-arrow, main .cal-title, .bottom-nav a"), []);
      assert.deepEqual(await layoutProblems(P.page, "main"), []);
      await H.shot(P.page, "p5-sejours-combo-" + w + ".png");
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}

test("Séjours v7 : Villa (grille d'origine 48 px, carte 314 px), Appart, Tour vide puis juillet, mois gardé entre onglets", async () => {
  const P = await open(390, 844, "/admin/sejours.html?test=1", { clock: NOV });
  try {
    await ready(P.page);
    await P.page.click("[role=tab]:has-text('Villa'):not(:has-text('+'))");
    let v = await P.page.evaluate(() => ({
      sel: document.querySelector("[role=tab][aria-selected=true]").textContent,
      weeks: [...document.querySelectorAll(".cal-v7 .cal-week")].map((x) => Math.round(x.getBoundingClientRect().height)),
      card: Math.round(document.querySelector(".cal-v7").getBoundingClientRect().height),
      ini: document.querySelectorAll(".cal-v7 .ini").length,
      names: [...document.querySelectorAll(".cal-v7 .stay .nm")].map((n) => n.textContent),
      soft: document.querySelectorAll(".cal-v7 span.stay").length,
    }));
    assert.equal(v.sel, "Villa");
    assert.deepEqual(v.weeks, [48, 48, 48, 48, 48, 48]);
    assert.equal(v.card, 314, "même hauteur que l'écran d'origine");
    assert.equal(v.ini, 0, "pas de gouttière d'initiale");
    assert.ok(v.names.includes("Claire") && v.names.includes("Nora"), v.names.join(","));
    assert.equal(v.soft, 0);
    assert.deepEqual(await P.page.evaluate(oneLine, SEJ_TEXTS), []);
    await H.shot(P.page, "p5-sejours-villa-390.png");
    await P.page.click("[role=tab]:has-text('Appart'):not(:has-text('+'))");
    v = await P.page.evaluate(() => ({ zen: document.querySelectorAll(".cal-v7 a.stay").length, soft: [...document.querySelectorAll(".cal-v7 span.stay .nm")].map((n) => n.textContent) }));
    assert.equal(v.zen, 0);
    assert.ok(v.soft.includes("Booking") && v.soft.includes("Airbnb"), v.soft.join(","));
    await P.page.click("[role=tab]:has-text('Tour')");
    v = await P.page.evaluate(() => ({ title: document.querySelector("[data-cal-title]").textContent, vide: (document.querySelector(".cal-v7 .vide") || {}).textContent, stays: document.querySelectorAll(".cal-v7 .stay").length, weeks: document.querySelectorAll(".cal-v7 .cal-week").length }));
    assert.deepEqual(v, { title: "Novembre 2026", vide: "Aucune réservation ce mois-ci", stays: 0, weeks: 6 }, "Tour en novembre : séjour annulé ignoré, message vide");
    await H.shot(P.page, "p5-sejours-tour-vide-390.png");
    for (let i = 0; i < 8; i++) await P.page.click("[data-cal-next]");
    v = await P.page.evaluate(() => ({ title: document.querySelector("[data-cal-title]").textContent, vide: !!document.querySelector(".cal-v7 .vide"), soft: [...document.querySelectorAll(".cal-v7 span.stay")].map((s) => s.getAttribute("aria-label")) }));
    assert.equal(v.title, "Juillet 2027");
    assert.equal(v.vide, false);
    assert.ok(v.soft.length >= 1 && v.soft.every((s) => /^La Tour · Airbnb · /.test(s)), v.soft.join(" "));
    assert.deepEqual(await P.page.evaluate(oneLine, SEJ_TEXTS), []);
    await H.shot(P.page, "p5-sejours-tour-juillet-390.png");
    // Le titre ramène au mois en cours ; l'onglet reste.
    await P.page.click("[data-cal-today]");
    assert.equal(await P.page.locator("[data-cal-title]").innerText(), "Novembre 2026");
    assert.equal(await P.page.locator("[role=tab][aria-selected=true]").innerText(), "Tour");
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

// F1 (retour de Jedy 29/11 20:26) : en session Google, les demandes du séjour
// démo (origine test, absent de action=stays) ne remplissent plus Demandes ni
// le compteur « À confirmer » (même règle que Séjours / Stats, « Jeu de test »
// les remontre). Toutes : l'année s'affiche hors année en cours.
test("Demandes v2, session Google : demandes des séjours test masquées (Jeu de test les montre), année hors année en cours", async () => {
  const DEMO = (id, status) => ({ id, service: "transfert", sous_type: "departure", guest: "Famille Démo", stay: "FAMDEMO2812", date: "2028-12-15", time: "08:00", status, created: ago(600), staff: "Hicham", total: 350 });
  const REAL = DEMANDES.map((q) => Object.assign({ stay: "Z4" }, q));
  const demandes = REAL.concat([DEMO("t1", "Annulée"), DEMO("t2", "Annulée"), DEMO("t3", "Envoyée")]);
  const NEXT = new Date().getFullYear() + 1;
  const later = Object.assign({}, REAL[1], { id: "q9", date: NEXT + "-01-03" });
  for (const jeu of [false, true]) {
    const P = await open(390, 844, "/admin/demandes.html", { google: true, jeu, demandes: demandes.concat([later]) });
    try {
      await ready(P.page);
      const count = await P.page.textContent("[data-count]");
      await P.page.click("[data-filter='toutes']");
      const v = await P.page.evaluate(() => ({
        ids: [...document.querySelectorAll("[data-list] [data-id]")].map((e) => e.getAttribute("data-id")),
        kickers: [...document.querySelectorAll("[data-list] .kicker")].map((e) => e.textContent),
      }));
      if (!jeu) {
        assert.equal(count, "4", "À confirmer sans le séjour démo (q1, q2, q4, q9)");
        assert.ok(!v.ids.some((id) => /^t/.test(id)), v.ids.join("|"));
        assert.ok(v.ids.includes("q9"));
        assert.ok(v.kickers.includes("3 janv. " + NEXT), v.kickers.join("|"));
        assert.ok(!v.kickers.some((k) => k.includes(String(NEXT - 1))), "année en cours non répétée : " + v.kickers.join("|"));
        assert.deepEqual(await P.page.evaluate(oneLine, DEM_TEXTS), []);
      } else {
        assert.equal(count, "5", "Jeu de test : la demande Envoyée du séjour démo compte");
        assert.ok(["t1", "t2", "t3"].every((id) => v.ids.includes(id)), v.ids.join("|"));
        assert.ok(v.kickers.includes("15 déc. 2028"), v.kickers.join("|"));
      }
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  }
});
