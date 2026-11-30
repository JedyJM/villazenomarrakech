// Nouveau design invité 2026-11-28 — parcours WebKit (iPhone 16 390×844 et SE 375×667), sans réseau.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const { startServer, browser } = require("./helpers");

let srv;
test.before(async () => { srv = await startServer("vercel"); });
test.after(async () => { await srv.close(); (await browser()).close(); });

async function open(w, h, url) {
  const b = await browser();
  const ctx = await b.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR" }));
  await ctx.route("**/*", (r) => (r.request().url().startsWith(srv.origin) ? r.continue() : r.abort()));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(srv.origin + url);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errors };
}

for (const [name, w, h] of [["iPhone 16", 390, 844], ["iPhone SE", 375, 667]]) {
  test("La Villa v2h " + name + " : liste sans défilement, accordéon, texte au-dessus de la barre, Contacts", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/villa.html");
    const base = await page.evaluate(() => {
      const s = document.querySelector(".screen");
      return { scroll: s.scrollHeight - s.clientHeight, x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        nav: [...document.querySelectorAll(".app > .nav a, .app > .nav button")].map((a) => a.textContent.trim()) };
    });
    assert.equal(base.scroll, 0, "liste fermée sans défilement");
    assert.equal(base.x, 0, "pas de débordement horizontal");
    assert.deepEqual(base.nav, ["Accueil", "Demandes", "Accès", "Contacts", "Mehdi"]);
    for (const id of ["bienvenue", "equipe", "services", "repas", "famille", "quotidien", "cles", "visiteurs", "vie", "depart"]) {
      await page.click(`details[data-sec="${id}"] summary`);
      await page.waitForTimeout(150);
      const m = await page.evaluate((id) => {
        const el = document.querySelector(`details[data-sec="${id}"]`);
        const last = el.querySelector(".guide-body").lastElementChild;
        const nav = document.querySelector(".nav").getBoundingClientRect();
        const st = document.querySelector(".stick").getBoundingClientRect();
        const sum = el.querySelector("summary").getBoundingClientRect();
        return { open: [...document.querySelectorAll(".guide-list details[open]")].map((d) => d.dataset.sec),
          under: Math.max(0, Math.round(last.getBoundingClientRect().bottom - nav.top)), covered: Math.max(0, Math.round(st.bottom - sum.top - 0.5)) };
      }, id);
      assert.deepEqual(m.open, [id], id + " : une seule section ouverte");
      if (m.under > 0 && id === "quotidien" && h < 700) {
        // Textes v3 validés le 30/11 (maquette textes-villa-v3, NOTES : « Au quotidien » 1095 px sur SE,
        // pleine page fournie) : sur SE la section ouverte dépasse ; la fin doit s'atteindre en défilant.
        const end = await page.evaluate((id) => { const s = document.querySelector(".screen"); s.scrollTop = s.scrollHeight;
          const last = document.querySelector(`details[data-sec="${id}"] .guide-body`).lastElementChild;
          return Math.max(0, Math.round(last.getBoundingClientRect().bottom - document.querySelector(".nav").getBoundingClientRect().top)); }, id);
        assert.equal(end, 0, id + " : fin du texte au-dessus de la barre après défilement");
        assert.ok(m.under <= 80, id + " : dépassement limité à la maquette (" + m.under + " px)");
      } else assert.equal(m.under, 0, id + " : texte sous la barre");
      assert.equal(m.covered, 0, id + " : titre couvert par l'en-tête");
    }
    const lines = await page.evaluate(() => [...document.querySelectorAll('details[data-sec="depart"] .depart-line, details[data-sec="depart"] .checks span')].map((p) => {
      const r = document.createRange(); r.selectNodeContents(p); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; }));
    assert.deepEqual(lines, [2, 1, 3, 1, 1, 2, 1], "coupures de Votre départ (textes v3 validés le 30/11, identiques à la maquette textes-villa-v3)");
    await page.click(".nav [data-open-contacts]");
    await page.locator("#contacts-dialog[open]").waitFor({ timeout: 5000 });
    assert.ok(await page.locator("#contacts-dialog", { hasText: "Hicham" }).isVisible());
    await page.click("[data-contacts-close]");
    assert.equal(await page.locator(".nav [data-guest-whatsapp]").getAttribute("aria-label"), "Écrire à Mehdi, votre hôte, sur WhatsApp");
    assert.match(await page.locator(".nav [data-guest-whatsapp]").getAttribute("href"), /^https:\/\/wa\.me\/\d+\?text=/);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

for (const [name, w, h, qrSize] of [["iPhone 16", 390, 844, 100], ["iPhone 16 Pro", 402, 874, 100], ["iPhone SE", 375, 667, 84]]) {
  test("Wi-Fi & TV v1b " + name + " : un écran, rien sous la barre, mot de passe entier, icône Copier à ~8 px, Copié annoncé, vrai QR local", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/wifi.html");
    const m = await page.evaluate(() => {
      const s = document.querySelector(".screen"), nav = document.querySelector(".nav").getBoundingClientRect();
      let under = 0;
      document.querySelectorAll(".screen *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.height) under = Math.max(under, Math.round(r.bottom - nav.top)); });
      const one = [...document.querySelectorAll("h1, h2, .lead, .val")].filter((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1; }).map((e) => e.textContent);
      const pw = document.querySelector("[data-wifi-password]"), btn = document.querySelector("[data-wifi-copy]");
      const r = document.createRange(); r.selectNodeContents(pw); const tr = r.getBoundingClientRect();
      const svg = btn.querySelector(".i-copy").getBoundingClientRect(), hit = btn.getBoundingClientRect();
      const path = document.querySelector("[data-wifi-qr-svg] svg path");
      return { scroll: s.scrollHeight - s.clientHeight, under: Math.max(0, under), x: document.documentElement.scrollWidth - document.documentElement.clientWidth, one,
        net: document.querySelector("[data-wifi-network]").textContent, pass: pw.textContent, clipped: pw.scrollWidth > pw.clientWidth + 0.5,
        gap: Math.round(svg.left - tr.right), hit: [Math.round(hit.width), Math.round(hit.height)], label: btn.getAttribute("aria-label"), btnText: btn.textContent.trim(),
        live: document.querySelector("[data-wifi-status]").getAttribute("aria-live"), qr: path ? path.getAttribute("d") : "", qrBox: document.querySelector(".qr-box").getBoundingClientRect().width,
        ex: document.body.innerText.includes("Exemple") };
    });
    assert.equal(m.scroll, 0, "aucun défilement");
    assert.equal(m.under, 0, "rien sous la barre");
    assert.equal(m.x, 0);
    assert.deepEqual(m.one, [], "titres et valeurs sur une ligne");
    const cfg = require("../../guest/js/wifi-config.js");
    assert.equal(m.net, cfg.wifi.network);
    assert.equal(m.pass, cfg.wifi.password);
    assert.equal(m.clipped, false, "mot de passe jamais rogné");
    assert.ok(m.gap >= 2 && m.gap <= 8, "icône juste après le mot de passe (boîte du dessin à ~5 px) : " + m.gap);
    assert.ok(m.hit[0] >= 44 && m.hit[1] >= 44, "zone tactile ≥ 44 px");
    assert.equal(m.label, "Copier le mot de passe");
    assert.equal(m.btnText, "", "icône seule, aucun libellé visible");
    assert.equal(m.live, "polite");
    assert.equal(m.ex, false, "aucune pastille Exemple sur le site");
    assert.equal(m.qrBox, qrSize, "carré QR de la maquette v1b");
    const qrcode = require("../../guest/js/qrcode.js");
    const qr = qrcode(0, "M"); qr.addData(cfg.wifiPayload()); qr.make();
    let d = ""; const n = qr.getModuleCount();
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += "M" + (c + 1) + " " + (r + 1) + "h1v1h-1z";
    assert.equal(m.qr, d, "QR = matrice qrcode.js de wifi-config.js");
    // Copier : coche palmeraie + « Copié » annoncé, puis retour après 1,5 s.
    await page.evaluate(() => { navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; });
    await page.click("[data-wifi-copy]");
    await page.waitForTimeout(150);
    const c1 = await page.evaluate(() => ({ cls: document.querySelector("[data-wifi-copy]").classList.contains("is-copied"), live: document.querySelector("[data-wifi-status]").textContent,
      ok: getComputedStyle(document.querySelector("[data-wifi-copy] .i-ok")).display, copied: window.__copied }));
    assert.equal(c1.cls, true);
    assert.equal(c1.live, "Copié");
    assert.equal(c1.ok, "block", "coche visible");
    if (c1.copied !== undefined) assert.equal(c1.copied, cfg.wifi.password, "mot de passe copié");
    await page.waitForTimeout(1600);
    const c2 = await page.evaluate(() => ({ cls: document.querySelector("[data-wifi-copy]").classList.contains("is-copied"), live: document.querySelector("[data-wifi-status]").textContent }));
    assert.deepEqual(c2, { cls: false, live: "" }, "retour à l'icône après 1,5 s");
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

for (const [name, w, h, size, lines] of [["iPhone 16", 390, 844, "171.0x165.5", [3, 3, 3, 3, 3, 3, 3, 2]], ["iPhone SE", 375, 667, "164.5x123.1", [3, 3, 3, 2, 3, 3, 3, 2]]]) {
  test("Loisirs v3d " + name + " : un écran, huit cartes égales, corps ≤ 3 lignes, clôture en DM Sans taupe", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/loisirs.html");
    const m = await page.evaluate(() => {
      const s = document.querySelector(".screen"), nav = document.querySelector(".nav").getBoundingClientRect();
      let under = 0;
      document.querySelectorAll(".screen *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.height) under = Math.max(under, Math.round(r.bottom - nav.top)); });
      const ty = (e) => { const c = getComputedStyle(e); return [c.fontFamily, c.fontSize, c.fontStyle, c.color].join("|"); };
      return { scroll: s.scrollHeight - s.clientHeight, under: Math.max(0, under), x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        sizes: [...new Set([...document.querySelectorAll(".tile")].map((t) => { const r = t.getBoundingClientRect(); return r.width.toFixed(1) + "x" + r.height.toFixed(1); }))],
        lines: [...document.querySelectorAll(".tile p")].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; }),
        clipped: [...document.querySelectorAll(".tile")].filter((t) => t.scrollHeight > t.clientHeight + 1).length,
        h2: [...document.querySelectorAll(".screen h1, .screen h2, .screen .lead")].filter((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size !== 1; }).map((e) => e.textContent),
        body: ty(document.querySelector(".tile p")), close: ty(document.querySelector(".tile.close p")) };
    });
    assert.equal(m.scroll, 0); assert.equal(m.under, 0); assert.equal(m.x, 0);
    assert.deepEqual(m.sizes, [size], "huit cartes égales");
    assert.deepEqual(m.lines, lines, "lignes par carte (maquette)");
    assert.equal(m.clipped, 0, "aucune carte rognée");
    assert.deepEqual(m.h2, [], "titres sur une ligne");
    assert.equal(m.close, m.body, "clôture = corps des cartes");
    assert.match(m.body, /^DM Sans.*\|normal\|rgb\(115, 104, 93\)$/);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

for (const [name, w, h, row] of [["iPhone 16", 390, 844, 74], ["iPhone SE", 375, 667, 56]]) {
  test("Nos adresses v3b " + name + " : fermé sans défilement, une section à la fois, rien sous le bouton, chauffeur → En ville", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/marrakech.html");
    const measure = () => page.evaluate(() => {
      const s = document.querySelector(".screen"), sr = s.getBoundingClientRect(), a = document.querySelector(".action").getBoundingClientRect();
      let under = 0;
      document.querySelectorAll(".screen *").forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && r.height && r.top < sr.bottom && r.bottom > sr.top) under = Math.max(under, Math.round(Math.min(r.bottom, sr.bottom) - a.top)); });
      return { scroll: s.scrollHeight - s.clientHeight, under: Math.max(0, under), x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        rows: [...new Set([...document.querySelectorAll(".acc-btn")].map((b) => Math.round(b.getBoundingClientRect().height)))],
        open: [...document.querySelectorAll(".acc-btn[aria-expanded=true]")].map((b) => b.id), shown: [...document.querySelectorAll(".panel:not([hidden])")].map((p) => p.id),
        sticky: getComputedStyle(document.querySelector(".stick")).position,
        multi: [...document.querySelectorAll(".screen h1, .screen .lead, .screen h2, .screen h3, .chip span")].filter((e) => e.getClientRects().length && (() => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1; })()).map((e) => e.textContent) };
    });
    let m = await measure();
    assert.equal(m.scroll, 0, "fermé : aucun défilement");
    assert.equal(m.under, 0); assert.equal(m.x, 0);
    assert.deepEqual(m.rows, [row], "rangées égales");
    assert.deepEqual(m.open, []); assert.equal(m.sticky, "static");
    await page.click("#btn-medina");
    m = await measure();
    assert.deepEqual(m.open, ["btn-medina"]); assert.deepEqual(m.shown, ["p-medina"]);
    assert.ok(m.scroll > 0, "ouvert : défilement permis"); assert.equal(m.sticky, "sticky");
    assert.deepEqual(m.multi, [], "titres, intertitres, pastilles sur une ligne");
    await page.evaluate(() => { const s = document.querySelector(".screen"); s.scrollTop = s.scrollHeight; });
    m = await measure();
    assert.equal(m.under, 0, "bas de défilement : rien sous le bouton"); assert.equal(m.x, 0);
    await page.click("#btn-mavenue");
    m = await measure();
    assert.deepEqual(m.open, ["btn-mavenue"]); assert.deepEqual(m.shown, ["p-mavenue"], "un seul panneau");
    await page.click("#btn-mavenue");
    m = await measure();
    assert.deepEqual(m.open, []); assert.equal(m.scroll, 0, "tout refermé : plus de défilement");
    await page.click(".action a.btn");
    await page.waitForURL(/\/guest\/transfert\.html#ville$/);
    await page.locator('[data-show="city"][aria-selected="true"]').waitFor({ timeout: 5000 });
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

// Restauration : heure proposée par défaut, modifiable (Jedy, 28/11 21:12).
for (const [name, w, h] of [["iPhone 16", 390, 844], ["iPhone SE", 375, 667]]) {
  test("Restauration " + name + " : 9 h 30 / 12 h 30 / 19 h présélectionnés, liste complète, choix de l'invité gardé", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/restauration.html");
    const opts = () => page.locator("[name='time'] option").evaluateAll((o) => o.map((x) => x.value));
    const lists = {
      breakfast: ["", "07:00", "07:30", "08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30"],
      lunch: ["", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30"],
      dinner: ["", "19:00", "19:30", "20:00", "20:30", "21:00"] };
    assert.equal(await page.inputValue("[name='time']"), "12:30", "à l'ouverture (déjeuner)");
    for (const [meal, value, other] of [["breakfast", "09:30", "08:30"], ["lunch", "12:30", "14:00"], ["dinner", "19:00", "20:00"]]) {
      await page.click("[data-meal='" + meal + "']");
      assert.deepEqual(await opts(), lists[meal], meal + " : liste complète");
      assert.equal(await page.inputValue("[name='time']"), value, meal + " : défaut");
      await page.selectOption("[name='time']", other);
      assert.equal(await page.inputValue("[name='time']"), other, meal + " : modifiable");
    }
    await page.click("[data-meal='breakfast']");
    assert.equal(await page.inputValue("[name='time']"), "08:30", "choix gardé pour le même repas");
    const labels = await page.locator("[name='time'] option").evaluateAll((o) => o.map((x) => x.textContent));
    assert.ok(labels.some((l) => /^8\u00a0h\u00a030 · \+ 10\u00a0€$/.test(l)), "libellé du supplément avant 9 h");
    assert.ok(labels.includes("9\u00a0h\u00a030"), "9 h 30 sans supplément");
    assert.match(await page.locator("[data-meal-hours]").innerText(), /Servi de 9\u00a0h à 12\u00a0h\.[\s\S]*Avant 9\u00a0h, un supplément de 10\u00a0€ vous sera demandé\./);
    await page.click("[data-meal='dinner']");
    assert.equal(await page.locator("[data-meal-hours]").innerText(), "Servi de 19\u00a0h à 21\u00a0h.");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

// Vrai iPhone SE dans Safari (barre d'outils en bas) : fenêtre utile 375×549 (RUN 8).
test("Loisirs v3d 375×549 (Safari SE réel) : aucun texte rogné, cartes égales, tout atteignable en défilant", async () => {
  const { ctx, page, errors } = await open(375, 549, "/guest/loisirs.html");
  const m = await page.evaluate(() => {
    const tiles = [...document.querySelectorAll(".tile")];
    const lines = (e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; };
    return {
      sizes: [...new Set(tiles.map((t) => { const b = t.getBoundingClientRect(); return b.width.toFixed(1) + "x" + b.height.toFixed(1); }))],
      overflow: tiles.filter((t) => { const tb = t.getBoundingClientRect(); return [...t.querySelectorAll("h2, p")].some((e) => { const b = e.getBoundingClientRect(); return b.bottom > tb.bottom - 1 || b.right > tb.right + 1; }); }).map((t) => t.textContent.trim().slice(0, 20)),
      clipped: tiles.filter((t) => t.scrollHeight > t.clientHeight + 1).length,
      lines: [...document.querySelectorAll(".tile p")].map(lines),
      h2: [...document.querySelectorAll(".tile h2")].filter((e) => lines(e) !== 1).length,
      font: Math.min(...[...document.querySelectorAll(".tile p, .tile h2")].map((e) => parseFloat(getComputedStyle(e).fontSize))),
      x: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  assert.equal(m.sizes.length, 1, "cartes égales " + m.sizes);
  assert.deepEqual(m.overflow, [], "texte dans sa carte");
  assert.equal(m.clipped, 0, "aucun rognage");
  assert.ok(m.lines.every((n) => n <= 3), "corps ≤ 3 lignes " + m.lines);
  assert.equal(m.h2, 0); assert.ok(m.font >= 12); assert.equal(m.x, 0);
  await page.evaluate(() => { const s = document.querySelector(".screen"); s.scrollTop = s.scrollHeight; });
  const end = await page.evaluate(() => Math.round([...document.querySelectorAll(".tile")].pop().getBoundingClientRect().bottom - document.querySelector(".app > .nav").getBoundingClientRect().top));
  assert.ok(end <= 0, "dernière carte au-dessus de la barre en bas de défilement (" + end + ")");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("La Villa v2h 375×549 (Safari SE réel) : titres sur une ligne, cibles ≥ 44 px, toute la liste atteignable", async () => {
  const { ctx, page, errors } = await open(375, 549, "/guest/villa.html");
  const m = await page.evaluate(() => {
    const s = document.querySelector(".screen");
    return { scroll: s.scrollHeight - s.clientHeight, sums: [...document.querySelectorAll(".guide-list summary")].map((x) => x.getBoundingClientRect().height),
      h2: [...document.querySelectorAll(".guide-list h2, .stick h1, .stick .lead")].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
      x: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  // 10 rangées de 44 px + en-tête ne tiennent pas dans 549 px : défilement court accepté (≈ 39 px), documenté au RUN 8.
  assert.ok(m.scroll <= 45, "défilement de la liste fermée " + m.scroll);
  assert.ok(m.sums.every((hh) => hh >= 44), "cibles ≥ 44 px");
  assert.equal(m.h2, 0); assert.equal(m.x, 0);
  await page.evaluate(() => { const s = document.querySelector(".screen"); s.scrollTop = s.scrollHeight; });
  const end = await page.evaluate(() => Math.round(document.querySelector(".guide-list").getBoundingClientRect().bottom - document.querySelector(".app > .nav").getBoundingClientRect().top));
  assert.ok(end <= 0, "« Votre départ » atteignable au-dessus de la barre (" + end + ")");
  assert.deepEqual(errors, []);
  await ctx.close();
});

// Accueil (maquette accueil-plume, 29/11) : un écran sans défilement, tuiles égales, textes sur une ligne, dates peintes au format de la maquette.
for (const [name, w, h, tile, minFont] of [["iPhone 16", 390, 844, "171.0x93.8", 11.5], ["iPhone SE", 375, 667, "163.5x82.8", 11.5], ["Safari SE réel", 375, 549, "164.5x73.3", 11]]) {
  test("Accueil accueil-plume " + name + " : un écran, 8 tuiles égales, titres sur une ligne, prénom et dates du séjour, Contacts", async () => {
    const b = await browser();
    const ctx = await b.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR" }));
    await ctx.route("**/*", (r) => (r.request().url().startsWith(srv.origin) ? r.continue() : r.abort()));
    await ctx.addInitScript(() => {
      localStorage.setItem("villazeno.stay", "demo"); localStorage.setItem("villazeno.stayKey", "x");
      localStorage.setItem("villazeno.stayPack", JSON.stringify({ id: "demo", k: "x", at: Date.now(), stay: { prenom: "Camille", arrival: "2026-12-28", departure: "2027-01-04" }, items: [] }));
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(srv.origin + "/guest/");
    await page.evaluate(() => document.fonts.ready);
    await page.locator(".stay-card[data-stay-ready]").waitFor();
    const m = await page.evaluate(() => {
      const lines = (e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; };
      const s = document.querySelector(".screen"), nav = document.querySelector(".app > .nav");
      const texts = [...document.querySelectorAll(".tile h3, .tile p, .quick strong, .quick span, .hero-name, .hero-sub, .hero-dates")];
      return { scroll: s.scrollHeight - s.clientHeight, x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        sizes: [...new Set([...document.querySelectorAll(".tile")].map((t) => { const r = t.getBoundingClientRect(); return r.width.toFixed(1) + "x" + r.height.toFixed(1); }))],
        multi: texts.filter((e) => lines(e) !== 1).map((e) => e.textContent), clipped: texts.filter((e) => e.scrollWidth > e.clientWidth + 0.5).map((e) => e.textContent),
        font: Math.min(...texts.map((e) => parseFloat(getComputedStyle(e).fontSize))),
        under: Math.round(document.querySelector(".home-cards").getBoundingClientRect().bottom - nav.getBoundingClientRect().top),
        nav: [...nav.querySelectorAll("a, button")].map((e) => [e.textContent.trim(), Math.round(e.getBoundingClientRect().height)]),
        current: nav.querySelector("[aria-current]") && nav.querySelector("[aria-current]").textContent.trim(),
        lang: [...document.querySelectorAll(".lang-switch a")].map((e) => Math.round(e.getBoundingClientRect().height)),
        name: document.querySelector(".hero-name").textContent, dates: document.querySelector(".hero-dates").textContent, badge: document.querySelectorAll(".mini-example").length };
    });
    assert.equal(m.scroll, 0, "aucun défilement"); assert.equal(m.x, 0, "aucun débordement horizontal");
    assert.deepEqual(m.sizes, [tile], "8 tuiles de même taille");
    assert.deepEqual(m.multi, [], "titres et sous-titres sur une ligne"); assert.deepEqual(m.clipped, [], "aucun texte rogné");
    assert.ok(m.font >= minFont, "police ≥ " + minFont + " px (maquette) : " + m.font);
    assert.ok(m.under <= 0, "cartes au-dessus de la barre");
    assert.deepEqual(m.nav.map((n) => n[0]), ["Accueil", "Demandes", "Accès", "Contacts", "Mehdi"]);
    assert.ok(m.nav.every((n) => n[1] >= 44), "cibles de la barre ≥ 44 px"); assert.equal(m.current, "Accueil");
    assert.deepEqual(m.lang, [44, 44], "FR/EN : cibles 44 px");
    assert.equal(m.name, "Marhaba, Camille"); assert.equal(m.dates, "28 décembre → 4 janvier · 7 nuits"); assert.equal(m.badge, 0);
    await page.click(".app > .nav [data-open-contacts]");
    assert.equal(await page.evaluate(() => document.getElementById("contacts-dialog").open), true, "Contacts s'ouvre");
    assert.equal(await page.locator("#contacts-dialog .contact-row").count(), 9);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

// Restauration (maquettes restauration*.html, 29/11) : un écran, Convives prérempli (bug Jedy 07:49), total ≠ 0 € après un plat.
for (const [name, w, h] of [["iPhone 16", 390, 844], ["iPhone SE", 375, 667], ["Safari SE réel", 375, 549]]) {
  test("Restauration maquette " + name + " : un écran, Convives non nul au chargement, total ≠ 0 € après un plat, onglets et barre", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/restauration.html");
    const fit = () => page.evaluate(() => { const s = document.querySelector(".screen"); return { scroll: s.scrollHeight - s.clientHeight, x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      under: Math.round(document.querySelector(".cash").getBoundingClientRect().bottom - document.querySelector(".app > .nav").getBoundingClientRect().top) }; });
    // Sans lien de séjour : prérempli fermé, jamais « 0 adulte ».
    assert.equal(await page.locator("[data-guests-summary]").isVisible(), true, "Convives fermé (résumé)");
    assert.equal(await page.locator("[data-guests-counters]").isHidden(), true, "compteurs derrière « Modifier »");
    assert.equal(await page.locator("[data-guests-text]").innerText(), "2 adultes");
    assert.equal(await page.inputValue("[name='date']"), "", "Date inchangée (Jedy 07:52)");
    assert.equal(await page.locator("[data-time-shown]").innerText(), "12:30");
    assert.equal(await page.locator(".page-lead").innerText(), "À commander la veille · 15\u00a0€ le plat");
    const f0 = await fit(); assert.equal(f0.scroll, 0, "un écran"); assert.equal(f0.x, 0); assert.ok(f0.under <= 0, "« Rien à payer » au-dessus de la barre");
    await page.click(".dish [data-dish-step='1']");
    assert.match(await page.locator("[data-meal-total]").innerText(), /Total estimé · 15\s€/, "1 plat à 15 € — non nul");
    assert.equal(await page.locator("[data-total-shown]").innerText(), "15\u00a0€1 plat");
    assert.equal(await page.locator("[data-sup='poulet']").innerText(), "1");
    // Modifier → 3 compteurs ; OK referme.
    await page.click(".guests [data-guests-edit]");
    assert.equal(await page.locator("[data-guests-counters]").isVisible(), true); assert.equal(await page.locator(".guests").isVisible(), false);
    assert.ok((await fit()).under <= 0, "compteurs ouverts : tout reste au-dessus de la barre");
    await page.click(".mini-foot [data-guests-edit]");
    assert.equal(await page.locator(".guests").isVisible(), true);
    // Salades, dîner, petit-déjeuner (Inclus / Vos œufs / Suppléments).
    await page.click("[data-menu-tab='salades']"); await page.click("[data-salad]");
    assert.equal(await page.locator("[data-sup='salades']").innerText(), "1");
    await page.click("[data-meal='dinner']");
    assert.equal(await page.locator(".page-lead").innerText(), "À commander la veille · 20\u00a0€ le plat");
    await page.click("[data-meal='breakfast']");
    assert.equal(await page.locator(".page-lead").innerText(), "À commander la veille · 10\u00a0€ par personne");
    assert.equal(await page.locator("[data-early-caption]").innerText(), "Avant 9\u00a0h, supplément de 10\u00a0€ pour la table.");
    assert.equal(await page.locator("[data-bf-panel='inclus']").isVisible(), true);
    assert.ok((await fit()).under <= 0 && (await fit()).scroll === 0);
    await page.click("[data-bf-tab='supplements']"); await page.click("[data-extra='fruit_bowl']");
    assert.match(await page.locator("[data-meal-total]").innerText(), /Total estimé · 35\s€/, "2 × 10 € + coupe 15 €");
    assert.ok((await fit()).under <= 0);
    const m = await page.evaluate(() => ({
      font: Math.min(...[...document.querySelectorAll(".screen *")].filter((e) => e.getBoundingClientRect().height && !e.closest(".vh") && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize))),
      fields: [...document.querySelectorAll("input:not([type=hidden]), select, textarea")].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).length,
      nav: [...document.querySelectorAll(".app > .nav a, .app > .nav button")].map((e) => e.textContent.trim()) }));
    assert.ok(m.font >= 9.5, "plus petite police = étiquettes de la maquette (9,5 px)");
    assert.equal(m.fields, 0, "champs ≥ 16 px (pas de zoom iOS)");
    assert.deepEqual(m.nav, ["Accueil", "Demandes", "Accès", "Contacts", "Mehdi"]);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

// Restauration : plats aux adultes d'abord (Jedy 29/11 10:25) — 2 adultes + 1 enfant + 1 bébé, 1 plat = 15 € (pas 0 €), 2 plats = 30 €.
for (const [name, w, h] of [["iPhone 16", 390, 844], ["iPhone SE", 375, 667]]) {
  test("Restauration " + name + " : 2 adultes, 1 enfant, 1 bébé → 1 plat 15 €, 2 plats 30 €, 3 plats 37,50 €", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/restauration.html");
    await page.click(".guests [data-guests-edit]");
    const count = async (k) => Number(await page.locator("[data-" + k + "-count]").innerText());
    while (await count("adults") < 2) await page.click("[data-people-kind='adults'][data-dir='1']");
    while (await count("adults") > 2) await page.click("[data-people-kind='adults'][data-dir='-1']");
    await page.click("[data-people-kind='kids411'][data-dir='1']");
    await page.click("[data-people-kind='kids4'][data-dir='1']");
    assert.deepEqual([await count("adults"), await count("kids411"), await count("kids4")], [2, 1, 1]);
    await page.click(".mini-foot [data-guests-edit]");
    const total = () => page.locator("[data-meal-total]").innerText();
    await page.click(".dish [data-dish-step='1']");
    assert.match(await total(), /Total estimé · 15\s€/, "1 plat = 15 € (adulte), pas 0 €");
    await page.click(".dish [data-dish-step='1']");
    assert.match(await total(), /Total estimé · 30\s€/, "2 plats = 30 €");
    await page.click(".dish [data-dish-step='1']");
    assert.match(await total(), /Total estimé · 37,50\s€/, "3 plats = 30 € + 7,50 € (enfant)");
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test("Restauration, Apps Script lent (6 s) : « 2 adultes » fermé pendant le chargement, puis les nombres de la réservation ; jamais de compteurs à 0", async () => {
  const H = require("./helpers");
  const b = H.createBackend({ latency: [6000, 6000] });
  const P = await H.phone(srv.origin, b);
  try {
    await P.page.goto(srv.origin + "/guest/restauration.html?stay=" + b.STAY_ID + "&k=" + b.key);
    await P.page.waitForTimeout(1200);
    assert.equal(await P.page.evaluate(() => window.GuestStay.snapshot().state), "loading");
    assert.equal(await P.page.locator("[data-guests-text]").innerText(), "2 adultes", "pendant le chargement");
    assert.equal(await P.page.locator("[data-guests-counters]").isHidden(), true);
    await P.page.click(".guests [data-guests-edit]"); // ouvrir « Modifier » ne fige pas les convives
    await P.page.waitForFunction(() => window.GuestStay.snapshot().state === "ok", null, { timeout: 20000 });
    const stay = await P.page.evaluate(() => window.GuestStay.snapshot().stay);
    assert.ok(stay.adults > 0);
    assert.equal(await P.page.inputValue("[name='adults']"), String(stay.adults), "nombres de la réservation après la réponse");
    await P.page.click(".mini-foot [data-guests-edit]");
    assert.equal(await P.page.locator("[data-guests-counters]").isHidden(), true);
    await P.page.click(".dish [data-dish-step='1']");
    assert.doesNotMatch(await P.page.locator("[data-meal-total]").innerText(), /· 0\s€/, "total ≠ 0 € après un plat");
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

// Transfert (maquettes tr-*.html, 29/11) : un écran, case Voyageurs fermée + Modifier, #ville, total en MAD.
for (const [name, w, h] of [["iPhone 16", 390, 844], ["iPhone SE", 375, 667], ["Safari SE réel", 375, 549]]) {
  test("Transfert maquette " + name + " : un écran par onglet, Voyageurs « 3 passagers · 2 bagages » + Modifier, véhicules seulement à 2, MAD", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/transfert.html");
    const fit = () => page.evaluate(() => { const s = document.querySelector(".screen"), pane = [...document.querySelectorAll("[data-panel]")].find((p) => !p.hidden);
      return { scroll: s.scrollHeight - s.clientHeight, x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        under: Math.round(pane.querySelector(".cash").getBoundingClientRect().bottom - document.querySelector(".app > .nav").getBoundingClientRect().top) }; });
    const ok = async (label) => { const f = await fit(); assert.equal(f.scroll, 0, label + " : un écran"); assert.equal(f.x, 0, label); assert.ok(f.under <= 0, label + " : phrase sous le bouton au-dessus de la barre (" + f.under + ")"); };
    assert.equal(await page.locator("[data-transfer-form] [data-travel-text]").innerText(), "3 passagers · 2 bagages");
    assert.equal(await page.locator("[data-transfer-form] .mini").isVisible(), false, "compteurs derrière « Modifier »");
    assert.equal(await page.locator("[data-sum-shown]").innerText(), "350\u00a0MAD");
    assert.equal(await page.locator("[data-baby-count]").innerText(), "0");
    await ok("Aéroport");
    await page.click("[data-transfer-form] [data-travel-open]");
    assert.equal(await page.locator("[data-transfer-form] .mini").isVisible(), true);
    await ok("Modifier ouvert");
    for (let i = 0; i < 6; i++) await page.click('[data-step="passengers"][data-dir="1"]'); // 8 max avec 1 véhicule (requests.js)
    assert.equal(await page.locator("[data-vehicle-prompt]").isVisible(), true, "invitation à passer à 2 véhicules");
    await page.click('[data-step="vehicles"][data-dir="1"]');
    await page.click('[data-step="passengers"][data-dir="1"]');
    await page.click("[data-transfer-form] [data-travel-close]");
    assert.equal(await page.locator("[data-transfer-form] [data-travel-text]").innerText(), "9 passagers · 2 bagages · 2 véhicules");
    await page.click("input[name='trip'][value='departure']");
    assert.equal(await page.locator("[data-time-short]").textContent(), "Prise en charge");
    assert.equal(await page.locator("[data-flight-row]").isHidden(), true);
    await page.click("[data-show='city']");
    assert.equal(await page.locator(".page-lead").innerText(), "Chauffeur privé dans Marrakech");
    assert.equal(await page.locator("[data-city-form] [data-travel-text]").innerText(), "1 personne");
    await ok("En ville");
    await page.click("[data-show='rental']");
    assert.equal(await page.locator(".page-lead").innerText(), "Avec notre agence partenaire Massillya");
    await page.click("input[name='car_type'][value='4x4']");
    assert.equal(await page.locator("input[name='car_type'][value='4x4']").isChecked(), true);
    await page.click("[data-rental-form] [data-comment-toggle]");
    await ok("Location + note");
    const m = await page.evaluate(() => ({ fields: [...document.querySelectorAll("input:not([type=hidden]):not([type=radio]), select, textarea")].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).length,
      nav: [...document.querySelectorAll(".app > .nav a, .app > .nav button")].map((e) => e.textContent.trim()) }));
    assert.equal(m.fields, 0); assert.deepEqual(m.nav, ["Accueil", "Demandes", "Accès", "Contacts", "Mehdi"]);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test("Transfert : transfert.html#ville ouvre En ville ; Apps Script lent (6 s) : jamais 0 passager, puis les voyageurs de la réservation (Aéroport et En ville), « Modifier » ne fige rien", async () => {
  const { ctx, page, errors } = await open(390, 844, "/guest/transfert.html#ville");
  assert.equal(await page.locator("[data-show='city']").getAttribute("aria-selected"), "true");
  assert.equal(await page.locator("[data-panel='city']").isVisible(), true);
  await ctx.close();
  assert.deepEqual(errors, []);
  const H = require("./helpers");
  const b = H.createBackend({ latency: [6000, 6000] });
  const P = await H.phone(srv.origin, b);
  try {
    await P.page.goto(srv.origin + "/guest/transfert.html?stay=" + b.STAY_ID + "&k=" + b.key);
    await P.page.waitForTimeout(1200);
    assert.equal(await P.page.evaluate(() => window.GuestStay.snapshot().state), "loading");
    assert.equal(await P.page.locator("[data-transfer-form] [data-travel-text]").innerText(), "3 passagers · 2 bagages", "pendant le chargement : défaut de la page, jamais 0");
    await P.page.click("[data-transfer-form] [data-travel-open]");
    await P.page.click("[data-transfer-form] [data-travel-close]");
    await P.page.waitForFunction(() => window.GuestStay.snapshot().state === "ok", null, { timeout: 20000 });
    await P.page.locator("[data-transfer-form][data-prefilled]").waitFor({ timeout: 5000 });
    const n = await P.page.evaluate(() => { const s = window.GuestStay.snapshot().stay; return Number(s.adults) + Math.max(Number(s.children) || 0, (Number(s.children_4_11) || 0) + (Number(s.under_4) || 0)); });
    assert.equal(await P.page.locator("[data-transfer-form] [data-travel-text]").innerText(), n + " passager" + (n > 1 ? "s" : "") + " · 2 bagages", "voyageurs de la réservation (Modifier n'a rien figé)");
    assert.equal(await P.page.locator("[data-city-form] [data-travel-text]").innerText(), n + " personne" + (n > 1 ? "s" : ""));
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

for (const [name, w, h] of [["iPhone 16", 390, 844], ["iPhone SE", 375, 667], ["Safari SE réel", 375, 549]]) {
  test("Services maquette " + name + " : un écran (note ouverte comprise), choix dessinés, phrase de confirmation sous le bouton", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/menage.html");
    const fit = () => page.evaluate(() => { const s = document.querySelector(".screen"); return { scroll: s.scrollHeight - s.clientHeight, x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      under: Math.round(document.querySelector(".foot .confirm").getBoundingClientRect().bottom - document.querySelector(".app > .nav").getBoundingClientRect().top) }; });
    let f = await fit(); assert.equal(f.scroll, 0); assert.equal(f.x, 0); assert.ok(f.under <= 0, "phrase au-dessus de la barre");
    assert.equal(await page.locator("input[name='scope'][value='maison']").isChecked(), true);
    await page.click("label.pick:has(input[value='chambres'])");
    assert.equal(await page.locator("input[name='scope'][value='chambres']").isChecked(), true);
    assert.equal(await page.locator("label.pick:has(input[value='chambres']) .ok").isVisible(), true);
    assert.equal(await page.locator("label.pick:has(input[value='maison']) .ok").isVisible(), false);
    await page.click("[data-comment-toggle]");
    f = await fit(); assert.equal(f.scroll, 0, "note ouverte : un écran"); assert.ok(f.under <= 0);
    assert.equal(await page.locator(".app > .nav [data-guest-whatsapp]").count(), 1);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

async function openPool(w, h, stay) {
  const b = await browser();
  const ctx = await b.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR" }));
  await ctx.route("**/*", (r) => (r.request().url().startsWith(srv.origin) ? r.continue() : r.abort()));
  if (stay) await ctx.addInitScript((s) => { localStorage.setItem("villazeno.stay", "demo"); localStorage.setItem("villazeno.stayKey", "x"); localStorage.setItem("villazeno.stayPack", JSON.stringify({ id: "demo", k: "x", at: Date.now(), stay: s, items: [] })); }, stay);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(srv.origin + "/guest/piscine.html");
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errors };
}
const POOL_STAY = (pool, jacuzzi) => ({ prenom: "Camille", nom: "Durand", arrival: "2026-12-12", departure: "2026-12-19", adults: 2, pool, jacuzzi });
for (const [name, w, h] of [["iPhone 16", 390, 844], ["iPhone SE", 375, 667], ["Safari SE réel", 375, 549]]) {
  test("Piscine maquette " + name + " : carte chauffage v1 (« Chauffage prévu » ou « Chauffage sur demande ») selon le séjour, choix multiples, un écran", async () => {
    let { ctx, page, errors } = await openPool(w, h, null);
    assert.equal(await page.locator("[data-heating-title]").innerText(), "Chauffage sur demande");
    assert.equal(await page.locator("[data-heating-empty]").innerText(), "Si vous souhaitez l’eau à 28\u00A0°C, ou plus fraîche, il vous suffit de nous en parler. Merci de nous prévenir 48\u00A0h à l’avance.");
    assert.equal(await page.locator("[data-heating-list]").isHidden(), true);
    assert.deepEqual(await page.locator("[data-clean][aria-pressed='true']").evaluateAll((e) => e.map((x) => x.getAttribute("data-clean"))), ["piscine"], "Piscine présélectionnée (30/11)");
    await page.click("[data-clean='jardin']");
    assert.deepEqual(await page.locator("[data-clean][aria-pressed='true']").evaluateAll((e) => e.map((x) => x.getAttribute("data-clean"))), ["piscine", "jardin"]);
    assert.equal(await page.locator("[data-clean='jacuzzi'] .ok").isVisible(), false);
    await page.click("[data-comment-toggle]");
    const f = await page.evaluate(() => { const s = document.querySelector(".screen"); return { scroll: s.scrollHeight - s.clientHeight, x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      under: Math.round(document.querySelector(".foot .confirm").getBoundingClientRect().bottom - document.querySelector(".app > .nav").getBoundingClientRect().top) }; });
    assert.equal(f.scroll, 0); assert.equal(f.x, 0); assert.ok(f.under <= 0);
    assert.deepEqual(errors, []); await ctx.close();
    ({ ctx, page, errors } = await openPool(w, h, POOL_STAY({ days: 4, rate: 60, offert: false }, { days: 3, rate: 35, offert: true })));
    await page.locator("[data-heating-title]", { hasText: "Chauffage prévu" }).waitFor({ timeout: 5000 });
    assert.deepEqual(await page.locator("[data-heating-list] li").allInnerTexts(), ["Piscine · 4\u00A0jours × 60\u00A0€ = 240\u00A0€ · 28\u00A0°C", "Jacuzzi · 3\u00A0jours · offert · 28\u00A0°C"]);
    assert.equal(await page.locator("[data-heating-empty]").isHidden(), true);
    assert.deepEqual(errors, []); await ctx.close();
    ({ ctx, page, errors } = await openPool(w, h, POOL_STAY({ days: 0, rate: 60, offert: false }, null)));
    await page.waitForTimeout(300);
    assert.equal(await page.locator("[data-heating-title]").innerText(), "Chauffage sur demande", "séjour sans chauffage : jamais d'exemple fixe");
    assert.deepEqual(errors, []); await ctx.close();
  });
}

for (const [name, w, h] of [["iPhone 16", 390, 844], ["iPhone SE", 375, 667], ["Safari SE réel", 375, 549]]) {
  test("Massages maquette " + name + " : un écran par onglet, « + » → compteur, soin encadré, Épilation zones × personnes, brochure", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/massage.html");
    const fit = async (label) => { const f = await page.evaluate(() => { const s = document.querySelector(".screen"); return { scroll: s.scrollHeight - s.clientHeight, x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      under: Math.round(document.querySelector(".foot .cash").getBoundingClientRect().bottom - document.querySelector(".app > .nav").getBoundingClientRect().top) }; });
      assert.equal(f.scroll, 0, label); assert.equal(f.x, 0, label); assert.ok(f.under <= 0, label + " (" + f.under + ")"); };
    await fit("Massages");
    await page.click("[data-soin='relaxant'] [data-add]");
    assert.equal(await page.getAttribute("[data-soin='relaxant'] .soin-pick", "aria-pressed"), "true");
    assert.equal(await page.locator("[data-soin='relaxant'] [data-add]").isVisible(), false, "« + » devient compteur");
    await page.click("[data-soin='relaxant'] [data-soin-step='1']");
    assert.equal(await page.locator("[data-sum-shown]").innerText(), "900 MAD");
    assert.equal(await page.locator("[data-sup='massages']").innerText(), "1");
    await fit("soin choisi");
    for (const t of ["gommages", "visage", "ongles"]) { await page.click("[data-tab='" + t + "']"); await fit(t); }
    await page.click("[data-tab='epilation']");
    await page.click("[data-soin='duvet'] .soin-pick"); await page.click("[data-soin='dos'] .soin-pick");
    await page.click("[data-epil-step='1']");
    assert.equal(await page.locator("[data-epil-count]").innerText(), "2");
    assert.deepEqual(await page.locator("[data-tab-panel='epilation'] .soin input[type='hidden']").evaluateAll((e) => [...new Set(e.map((x) => x.value))]), ["2"], "personnes recopiées sur chaque zone");
    assert.equal(await page.locator("[data-sum-shown]").innerText(), "1300 MAD", "900 + (50 + 150) × 2");
    await page.click("[data-comment-toggle]");
    await fit("Épilation + note");
    await page.click("[data-brochure-open]");
    assert.equal(await page.evaluate(() => document.querySelector("[data-brochure]").open), true);
    await page.click("[data-brochure-close]");
    assert.equal(await page.getAttribute("[data-soin='duvet'] .soin-pick", "aria-pressed"), "true", "sélection gardée après la brochure");
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test("Massages : Épilation envoyée, charge utile compatible (soins[], people par zone = nombre de personnes, total = somme des zones × personnes)", async () => {
  const H = require("./helpers");
  const b = H.createBackend();
  const P = await H.phone(srv.origin, b);
  try {
    await P.page.goto(srv.origin + "/guest/massage.html?stay=" + b.STAY_ID + "&k=" + b.key);
    await P.page.waitForFunction(() => window.GuestStay.snapshot().state === "ok", null, { timeout: 20000 });
    await P.page.click("[data-tab='epilation']");
    await P.page.click("[data-soin='jambes'] .soin-pick"); await P.page.click("[data-soin='aisselles'] .soin-pick");
    await P.page.click("[data-epil-step='1']"); await P.page.click("[data-epil-step='1']");
    await H.setField(P.page, "[name='date']", H.day(3)); await H.setField(P.page, "[name='time']", "16:00");
    await P.page.click("[data-massage-form] button[type='submit']");
    await P.page.locator("[data-send-status].is-ok").waitFor({ timeout: 15000 });
    const row = b.demandes()[b.demandes().length - 1];
    assert.equal(row.service, "massage");
    assert.deepEqual(row.details.soins.map((s) => [s.id, s.category, s.label, s.people, s.price]), [["jambes", "Épilation", "Jambes complètes", 3, 150], ["aisselles", "Épilation", "Aisselles", 3, 80]]);
    assert.equal(Number(row.total_dh), (150 + 80) * 3);
    assert.match(H.waText(P.wa[P.wa.length - 1]), /Jambes complètes × 3 · 450 MAD[\s\S]*Aisselles × 3 · 240 MAD[\s\S]*Total : 690 MAD/);
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

for (const [name, w, h] of [["iPhone 16", 390, 844], ["iPhone SE", 375, 667], ["Safari SE réel", 375, 549]]) {
  test("Expériences maquette " + name + " : un écran par onglet, Quad / Dromadaire avec total MAD, Cheval sans total", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/activites.html");
    const fit = async (label) => { const f = await page.evaluate(() => { const s = document.querySelector(".screen"); return { scroll: s.scrollHeight - s.clientHeight, x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      under: Math.round(document.querySelector(".foot .cash").getBoundingClientRect().bottom - document.querySelector(".app > .nav").getBoundingClientRect().top) }; });
      assert.equal(f.scroll, 0, label); assert.equal(f.x, 0, label); assert.ok(f.under <= 0, label + " (" + f.under + ")"); };
    assert.equal(await page.locator("[data-mix='quad']").isVisible(), true, "Quad ouvert par défaut (maquette)");
    await page.click("[data-count='quad1'][data-dir='1']"); await page.click("[data-count='quad2'][data-dir='1']");
    assert.equal(await page.locator("[data-sum-shown]").innerText(), "650 MAD");
    await fit("Quad");
    await page.click("label.meal-tab:has(input[value='dromadaire'])");
    assert.equal(await page.locator("[data-mix='dromadaire']").isVisible(), true);
    await page.click("[data-count='drom2'][data-dir='1']");
    assert.equal(await page.locator("[data-sum-shown]").innerText(), "250 MAD");
    await fit("Dromadaire");
    await page.click("label.meal-tab:has(input[value='cheval'])");
    assert.equal(await page.locator("[data-horse-people]").isVisible(), true);
    assert.equal(await page.locator("[data-price-box]").isHidden(), true, "Cheval : pas de total");
    await page.click("[data-count='riders'][data-dir='1']");
    assert.equal(await page.locator("[data-riders-count]").innerText(), "2");
    await page.click("[data-comment-toggle]");
    await fit("Cheval + note");
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

for (const [name, w, h, att] of [["iPhone 16", 390, 844, "12.5px"], ["iPhone SE", 375, 667, "12.5px"], ["Safari SE réel", 375, 549, "11.5px"]]) {
  test("Accès maquette " + name + " : un écran, bandeau rouge " + att + ", plan agrandi puis fermé, Contacts, Accès marqué dans la barre", async () => {
    const { ctx, page, errors } = await open(w, h, "/guest/acces.html");
    const m = await page.evaluate(() => { const s = document.querySelector(".screen"), att = document.querySelector(".att"); return { scroll: s.scrollHeight - s.clientHeight, x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      under: Math.round(document.querySelector(".go4").getBoundingClientRect().bottom - document.querySelector(".app > .nav").getBoundingClientRect().top), att: getComputedStyle(att).fontSize, color: getComputedStyle(att).color,
      btn: [...document.querySelectorAll(".go4 a")].map((a) => Math.round(a.getBoundingClientRect().height)), current: document.querySelector(".app > .nav [aria-current]").textContent.trim() }; });
    assert.equal(m.scroll, 0); assert.equal(m.x, 0); assert.ok(m.under <= 0);
    assert.equal(m.att, att); assert.equal(m.color, "rgb(163, 38, 28)");
    assert.ok(m.btn.every((b) => b >= 40)); assert.equal(m.current, "Accès");
    await page.click("[data-open-map]");
    assert.equal(await page.evaluate(() => document.getElementById("route-lightbox").open), true);
    await page.click("[data-close-map]");
    assert.equal(await page.evaluate(() => document.getElementById("route-lightbox").open), false);
    await page.click(".app > .nav [data-open-contacts]");
    assert.equal(await page.locator("#contacts-dialog .contact-row").count(), 9);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

// Fenêtre Contacts (maquette contacts.html) : la même sur toutes les pages au nouveau design.
test("Contacts : même fenêtre (3 rubriques, 9 numéros, boutons 44 px) sur les 12 pages au nouveau design", async () => {
  const pages = ["", "restauration.html", "transfert.html", "menage.html", "piscine.html", "massage.html", "activites.html", "acces.html", "villa.html", "wifi.html", "loisirs.html", "marrakech.html"];
  const seen = new Set();
  for (const p of pages) {
    const { ctx, page, errors } = await open(375, 549, "/guest/" + p);
    await page.click(".app > .nav [data-open-contacts]");
    const r = await page.evaluate(() => { const d = document.getElementById("contacts-dialog"), rows = [...d.querySelectorAll(".contact-row")];
      return JSON.stringify({ open: d.open, sections: [...d.querySelectorAll(".contacts-body h3")].map((x) => x.textContent), nums: rows.map((x) => x.querySelector(".num").textContent),
        h: [...new Set(rows.map((x) => Math.round(x.getBoundingClientRect().height)))], btn: [...new Set(rows.map((x) => Math.round(x.querySelector("svg").getBoundingClientRect().width)))],
        scroll: d.querySelector(".contacts-card").scrollHeight - d.querySelector(".contacts-card").clientHeight }); });
    seen.add(r);
    assert.deepEqual(errors, [], p);
    await ctx.close();
  }
  assert.equal(seen.size, 1, "une seule fenêtre Contacts : " + [...seen].join(" / "));
  const one = JSON.parse([...seen][0]);
  assert.deepEqual(one.sections, ["La villa", "Chauffeur privé", "Urgences"]);
  assert.equal(one.nums.length, 9); assert.deepEqual(one.btn, [44]);
});
