// Lot 2026-11-29, pièce 2 : carte chauffage v1, WhatsApp dans le même onglet,
// confirmation standard v1b. WebKit (iPhone), sans réseau, /exec simulé, aucun envoi réel.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const H = require("./helpers");

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

const NB = " ";

// ---------- Item 2 : carte chauffage v1 ----------
async function openPool(w, h, pool, jacuzzi) {
  const b = await H.browser();
  const ctx = await b.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR" }));
  await ctx.route("**/*", (r) => (r.request().url().startsWith(srv.origin) ? r.continue() : r.abort()));
  const stay = { prenom: "Camille", nom: "Durand", arrival: "2026-12-12", departure: "2026-12-19", adults: 2, pool, jacuzzi };
  await ctx.addInitScript((s) => { localStorage.setItem("villazeno.stay", "demo"); localStorage.setItem("villazeno.stayKey", "x"); localStorage.setItem("villazeno.stayPack", JSON.stringify({ id: "demo", k: "x", at: Date.now(), stay: s, items: [] })); }, stay);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(srv.origin + "/guest/piscine.html");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  return { ctx, page, errors };
}
async function heatCard(page) {
  return page.evaluate(() => {
    const card = document.querySelector("[data-heating]");
    const s = document.querySelector(".screen");
    const lines = (el) => { const r = document.createRange(); r.selectNodeContents(el); const tops = new Set([...r.getClientRects()].map((x) => Math.round(x.top))); return tops.size; };
    return {
      cls: card.className,
      title: card.querySelector("[data-heating-title]").innerText,
      titleLines: lines(card.querySelector("[data-heating-title]")),
      items: [...card.querySelectorAll("[data-heating-list] li")].filter((li) => li.offsetParent).map((li) => li.innerText),
      itemLines: [...card.querySelectorAll("[data-heating-list] li")].filter((li) => li.offsetParent).map(lines),
      empty: card.querySelector("[data-heating-empty]").offsetParent ? card.querySelector("[data-heating-empty]").innerText : null,
      badge: !!card.querySelector(".hv-badge"),
      scroll: s.scrollHeight - s.clientHeight,
      x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
}
const ASK = "si vous souhaitez l’eau à 28" + NB + "°C, ou plus fraîche, il vous suffit de nous en parler.";
for (const [w, h] of [[390, 844], [375, 667], [402, 874]]) {
  test("Item 2 — Piscine, carte chauffage v1 à " + w + "×" + h + " : réservé (prix + total + 28 °C), piscine seule, offert, aucun", async () => {
    let P = await openPool(w, h, { days: 4, rate: 60, offert: false }, { days: 4, rate: 35, offert: false });
    let c = await heatCard(P.page);
    assert.equal(c.title, "Chauffage prévu");
    assert.deepEqual(c.items, ["Piscine · 4" + NB + "jours × 60" + NB + "€ = 240" + NB + "€ · 28" + NB + "°C", "Jacuzzi · 4" + NB + "jours × 35" + NB + "€ = 140" + NB + "€ · 28" + NB + "°C"]);
    assert.deepEqual(c.itemLines, [1, 1], "lignes A sur une ligne");
    assert.equal(c.empty, null);
    assert.match(c.cls, /\bhv-res\b/); assert.doesNotMatch(c.cls, /hv-none/);
    assert.equal(c.badge, false, "pas de badge « Exemple » sur le site");
    assert.equal(c.scroll, 0); assert.equal(c.x, 0);
    assert.deepEqual(P.errors, []); await P.ctx.close();

    P = await openPool(w, h, { days: 4, rate: 60, offert: false }, { days: 0, rate: 35, offert: false });
    c = await heatCard(P.page);
    assert.equal(c.title, "Chauffage prévu");
    assert.deepEqual(c.items, ["Piscine · 4" + NB + "jours × 60" + NB + "€ = 240" + NB + "€ · 28" + NB + "°C", "Jacuzzi · " + ASK]);
    assert.ok(c.itemLines[1] <= 2, "jacuzzi non pris : 2 lignes au plus");
    assert.equal(c.scroll, 0); assert.equal(c.x, 0);
    await P.ctx.close();

    P = await openPool(w, h, { days: 0, rate: 60, offert: false }, { days: 3, rate: 35, offert: true });
    c = await heatCard(P.page);
    assert.deepEqual(c.items, ["Piscine · " + ASK, "Jacuzzi · 3" + NB + "jours · 28" + NB + "°C"]);
    await P.ctx.close();

    P = await openPool(w, h, { days: 0, rate: 60, offert: false }, null);
    c = await heatCard(P.page);
    assert.equal(c.title, "Chauffage sur demande");
    assert.equal(c.titleLines, 1);
    assert.deepEqual(c.items, []);
    assert.equal(c.empty, "Si vous souhaitez l’eau à 28" + NB + "°C, ou plus fraîche, il vous suffit de nous en parler. Merci de nous prévenir 48" + NB + "h à l’avance.");
    assert.match(c.cls, /\bhv-none\b/);
    assert.equal(c.scroll, 0, "aucun défilement"); assert.equal(c.x, 0);
    assert.deepEqual(P.errors, []); await H.shot(P.page, "p2-piscine-sans-chauffage-" + w + ".png"); await P.ctx.close();
  });
}

// ---------- Items 5 et 6 : WhatsApp même onglet + confirmation v1b ----------
async function openStay(file, opts) {
  opts = opts || {};
  const b = H.createBackend(opts.backend);
  const P = await H.phone(srv.origin, b, { waPage: opts.waPage });
  if (opts.viewport) await P.page.setViewportSize(opts.viewport);
  // Compte les window.open (bug de l'onglet blanc : il ne doit plus y en avoir).
  await P.ctx.addInitScript(() => { window.__opens = 0; const o = window.open; window.open = function () { window.__opens++; return o.apply(this, arguments); }; });
  await P.page.goto(srv.origin + "/guest/" + file + "?stay=" + b.STAY_ID + "&k=" + b.keyOf(b.STAY_ID));
  await P.page.waitForFunction(() => window.GuestStay && window.GuestStay.snapshot().state === "ok", null, { timeout: 20000 });
  await P.page.waitForTimeout(100);
  return P;
}
const D1 = () => H.day(1), D2 = () => H.day(2);
const FORMS = {
  restauration: { file: "restauration.html", service: "Restauration", picto: "restauration", total: true, labels: ["Type", "Date", "Heure", "Personnes", "Total"],
    fill: async (p) => { await p.click("[data-meal='breakfast']"); await H.setField(p, "[name='date']", D1()); await p.click("[data-bf-tab='oeufs']"); await p.click("[data-egg='dur'][data-dir='1']"); await p.click("[data-meal-form] button[type='submit']"); } },
  transfert: { file: "transfert.html", service: "Transfert", picto: "transfert", total: true, wa: true, labels: ["Type", "Trajet", "Date", "Heure", "Passagers", "Total"],
    fill: async (p) => { await H.setField(p, "[data-transfer-form] [name='date']", D2()); await H.setField(p, "[data-transfer-form] [name='time']", "15:30"); await p.fill("[name='flight_number']", "AT800"); await p.fill("[name='origin_city']", "Paris"); await p.click("[data-transfer-submit]"); } },
  course: { file: "transfert.html", service: "Transfert", picto: "transfert", total: false, wa: true, labels: ["Type", "Destination", "Date", "Heure", "Personnes"],
    fill: async (p) => { await p.click("[data-show='city']"); await H.setField(p, "#city-date", D2()); await H.setField(p, "#city-time", "11:00"); await p.fill("#city-destination", "Jardin Majorelle"); await p.click("[data-city-form] button[type='submit']"); } },
  location: { file: "transfert.html", service: "Transfert", picto: "transfert", total: false, wa: true, labels: ["Type", "Véhicule", "Prise en charge", "Restitution", "Livraison"],
    fill: async (p) => { await p.click("[data-show='rental']"); await H.setField(p, "#start", D1()); await H.setField(p, "#start-time", "10:00"); await H.setField(p, "#end", D2()); await H.setField(p, "#end-time", "18:00");
      for (const [n, v] of [["car_type", "citadine"], ["delivery", "villa"], ["usage", "marrakech"]]) await p.locator(`input[name='${n}'][value='${v}']`).check({ force: true });
      await p.click("[data-rental-form] button[type='submit']"); } },
  massage: { file: "massage.html", service: "Massages & soins", picto: "massage", total: true, wa: true, labels: ["Type", "Date", "Heure", "Personnes", "Total"],
    fill: async (p) => { await p.locator(".care-cat").first().evaluate((d) => { d.open = true; }); await p.locator(".soin-pick").first().click(); await H.setField(p, "[name='date']", D2()); await H.setField(p, "[name='time']", "17:00"); await p.click("[data-massage-form] button[type='submit']"); } },
  experiences: { file: "activites.html", service: "Expériences", picto: "experiences", total: true, labels: ["Type", "Date", "Heure", "Personnes", "Total"],
    fill: async (p) => { await p.locator("input[name='activity'][value='quad']").check({ force: true }); await p.click("[data-count='quad1'][data-dir='1']"); await H.setField(p, "[name='date']", D2()); await H.setField(p, "[name='time']", "14:30"); await p.click("[data-activity-form] button[type='submit']"); } },
  piscine: { file: "piscine.html", service: "Piscine & jacuzzi", picto: "piscine", total: false, labels: ["Type", "Détail", "Date", "Heure"],
    fill: async (p) => { await p.click("[data-clean='jacuzzi']"); /* « Piscine » déjà présélectionnée (30/11) */ await H.setField(p, "[name='date']", D1()); await H.setField(p, "[name='time']", "10:00"); await p.click("[data-pool-form] button[type='submit']"); } },
  menage: { file: "menage.html", service: "Services", picto: "services", total: false, labels: ["Type", "Périmètre", "Date", "Heure"],
    fill: async (p) => { await p.locator("input[name='scope']").first().check({ force: true }); await H.setField(p, "[name='date']", D1()); await H.setField(p, "[name='time']", "11:00"); await p.click("[data-menage-form] button[type='submit']"); } },
};

async function confirmView(page) {
  return page.evaluate(() => {
    const cf = document.querySelector("[data-confirm]");
    const one = (sel) => { const el = cf.querySelector(sel); return el && el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().height < parseFloat(getComputedStyle(el).lineHeight) * 1.6; };
    const head = document.querySelector(".page-head");
    return {
      visible: !cf.hidden && cf.classList.contains("cf"),
      service: cf.querySelector(".cf-service").innerText,
      title: cf.querySelector(".cf-title").innerText,
      lead: cf.querySelector(".cf-lead").innerText,
      oneLine: one(".cf-title") && one(".cf-lead"),
      labels: [...cf.querySelectorAll("[data-confirm-list] dt")].map((d) => d.innerText),
      values: [...cf.querySelectorAll("[data-confirm-list] dd")].map((d) => d.innerText),
      totalRow: !!cf.querySelector("[data-confirm-list] .total"),
      rate: cf.querySelector("[data-cf-rate]").hidden ? null : cf.querySelector("[data-cf-rate]").innerText,
      mark: cf.querySelector(".cf-mark").className,
      mask: getComputedStyle(cf.querySelector(".cf-plume")).webkitMaskImage || getComputedStyle(cf.querySelector(".cf-plume")).maskImage,
      ok: !!cf.querySelector(".cf-ok svg"),
      btn: cf.querySelector(".cf-btn").getAttribute("href") + "|" + cf.querySelector(".cf-btn").innerText,
      link: cf.querySelector(".cf-link").getAttribute("href") + "|" + cf.querySelector(".cf-link").innerText,
      headHidden: !head || head.hidden || !head.offsetParent,
      status: (cf.querySelector("[data-send-status]") || {}).className || "",
      x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      scroll: cf.scrollHeight - cf.clientHeight,
      opens: window.__opens,
      euroText: cf.innerText,
    };
  });
}

for (const [name, f] of Object.entries(FORMS)) {
  test("Item 6 — confirmation v1b, " + name + " : même gabarit, récap raccourci, « Voir mes demandes »" + (f.total ? ", prix en € + 1 € = 10 MAD" : "") + (f.wa ? " ; item 5 : WhatsApp dans le même onglet" : ""), async () => {
    const P = await openStay(f.file);
    const before = P.page.url();
    await f.fill(P.page);
    await P.page.locator("[data-send-status].is-ok").waitFor({ timeout: 15000 });
    const v = await confirmView(P.page);
    assert.equal(v.visible, true);
    assert.equal(v.service, f.service.toUpperCase());
    assert.equal(v.title, "Votre demande est bien reçue");
    assert.equal(v.lead, "Nous revenons vers vous très vite pour la confirmer.");
    assert.equal(v.oneLine, true, "titre et phrase sur une ligne");
    assert.deepEqual(v.labels, f.labels);
    assert.equal(v.totalRow, f.total);
    assert.equal(v.rate, f.total ? "1" + NB + "€ = 10" + NB + "MAD" : null);
    if (f.total) assert.match(v.values[v.values.length - 1], /^\d+(,\d\d)? €$/, "total en €");
    assert.doesNotMatch(v.values.join(" "), /\bMAD\b|\bDH\b/, "aucun prix en MAD/DH dans le récap");
    assert.match(v.mark, new RegExp("cf-mark--" + f.picto + "\\b"));
    assert.match(v.mask, new RegExp("accueil-" + (f.picto === "massage" ? "massages" : f.picto) + "\\.svg"));
    assert.equal(v.ok, true, "petite coche verte");
    assert.equal(v.btn, "demandes.html|Voir mes demandes");
    assert.equal(v.link, "./|Retour à l’accueil");
    assert.equal(v.headHidden, true);
    assert.equal(v.x, 0);
    assert.equal(v.scroll, 0, "aucun défilement (iPhone 15, Safari)");
    assert.equal(P.page.url(), before, "même onglet, même page");
    assert.equal(v.opens, 0, "aucun window.open (plus d'onglet blanc)");
    assert.equal(P.ctx.pages().length, 1, "un seul onglet");
    assert.equal(P.wa.length, f.wa ? 1 : 0);
    const rows = P.backend.demandes();
    assert.equal(rows.length, 1, "une seule ligne au Sheet");
    // Données envoyées inchangées : le résumé du Sheet garde ses lignes complètes (dates longues, MAD là où il y en avait).
    assert.doesNotMatch(rows[0].details.resume, /€/);
    assert.match(rows[0].details.resume, /Date : \d{1,2} \S+ \d{4}|Prise en charge : \d{1,2} \S+ \d{4}/);
    assert.equal(await P.page.evaluate(() => sessionStorage.getItem("vz-confirm-pending")), null, "rien à reprendre une fois enregistré");
    assert.deepEqual(P.errors, []);
    await H.shot(P.page, "p2-confirmation-" + name + ".png");
    await P.ctx.close();
  });
}

test("Item 6 — confirmation v1b à 375×667 (iPhone SE) : une ligne, pas de débordement, boutons visibles", async () => {
  const P = await openStay("transfert.html", { viewport: { width: 375, height: 667 } });
  await FORMS.transfert.fill(P.page);
  await P.page.locator("[data-send-status].is-ok").waitFor({ timeout: 15000 });
  const v = await confirmView(P.page);
  assert.equal(v.oneLine, true); assert.equal(v.x, 0);
  await P.page.locator(".cf-btn").scrollIntoViewIfNeeded();
  assert.equal(await P.page.locator(".cf-btn").isVisible(), true);
  await H.shot(P.page, "p2-confirmation-transfert-375.png");
  await P.ctx.close();
});

test("Item 5 — Apps Script lent (1,5 s) : l'envoi coupé par l'ouverture de WhatsApp est redemandé, enregistré une seule fois", async () => {
  const P = await openStay("massage.html", { backend: { latency: [1500, 1500] } });
  await FORMS.massage.fill(P.page);
  await P.page.locator("[data-send-status].is-ok").waitFor({ timeout: 15000 });
  assert.equal(P.backend.demandes().length, 1);
  assert.equal(P.ctx.pages().length, 1);
  await P.ctx.close();
});

test("Item 5 — WhatsApp non installé (wa.me se charge dans l'onglet) : au retour, la confirmation du portail revient et l'envoi est fait une fois", async () => {
  const P = await openStay("transfert.html", { waPage: true });
  await FORMS.course.fill(P.page);
  await P.page.waitForURL(/^https:\/\/wa\.me\//, { timeout: 10000 });
  assert.equal(P.ctx.pages().length, 1, "pas de nouvel onglet");
  await P.page.goBack();
  await P.page.locator("[data-confirm].cf").waitFor({ state: "visible", timeout: 15000 });
  await P.page.locator("[data-send-status].is-ok").waitFor({ timeout: 15000 });
  const v = await confirmView(P.page);
  assert.equal(v.title, "Votre demande est bien reçue");
  assert.deepEqual(v.labels, FORMS.course.labels);
  assert.equal(P.backend.demandes().length, 1, "une seule ligne (même id)");
  assert.equal(P.backend.demandes()[0].service, "course");
  // Plus rien à reprendre : un rechargement rouvre le formulaire.
  await P.page.reload();
  await P.page.waitForFunction(() => window.GuestStay && window.GuestStay.snapshot().state === "ok", null, { timeout: 20000 });
  assert.equal(await P.page.locator("[data-confirm]").isHidden(), true);
  assert.deepEqual(P.errors, []);
  await P.ctx.close();
});

test("Page anglaise (transfert, 01/12) : confirmation v1b en anglais, WhatsApp dans le même onglet", async () => {
  const b = H.createBackend();
  const P = await H.phone(srv.origin, b);
  await P.ctx.addInitScript(() => { window.__opens = 0; const o = window.open; window.open = function () { window.__opens++; return o.apply(this, arguments); }; });
  await P.page.goto(srv.origin + "/guest/en/transfert.html?stay=" + b.STAY_ID + "&k=" + b.keyOf(b.STAY_ID));
  await P.page.waitForFunction(() => window.GuestStay && window.GuestStay.snapshot().state === "ok", null, { timeout: 20000 });
  await P.page.waitForTimeout(100);
  const dateSel = (await P.page.locator("[data-transfer-form] [name='date']").count()) ? "[data-transfer-form] [name='date']" : "[name='date']";
  await H.setField(P.page, dateSel, H.day(2));
  await H.setField(P.page, "[data-transfer-form] [name='time']", "15:30");
  if (await P.page.locator("[name='flight_number']").count()) await P.page.fill("[name='flight_number']", "AT800");
  if (await P.page.locator("[name='origin_city']").count()) await P.page.fill("[name='origin_city']", "Paris");
  await P.page.click("[data-transfer-submit]");
  await P.page.locator("[data-send-status].is-ok").waitFor({ timeout: 15000 });
  assert.equal(await P.page.locator("[data-confirm].cf").count(), 1, "gabarit v1b en anglais aussi (01/12)");
  assert.match(await P.page.locator("[data-confirm]").innerText(), /Your request has been received/);
  assert.match(await P.page.locator("[data-confirm-list]").innerText(), /Total/);
  assert.equal(await P.page.evaluate(() => window.__opens), 0);
  assert.equal(P.ctx.pages().length, 1);
  await P.ctx.close();
});
