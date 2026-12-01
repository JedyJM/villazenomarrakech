// Lot 2026-11-29, pièce 7 : Encaissement v3 (admin). WebKit (iPhone), /exec
// simulé par le script de test (banc local, données fictives). Rien n'est
// envoyé. Exemple de la maquette : piscine 3 j × 60 €, jacuzzi 7 j × 35 €,
// petit-déjeuner pour 6 à 10 € / pers. → 485 €, 425 € (6 sur 6), 475 € (1 sur 6).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const { startServer, browser, shot, day, createBackend } = require("./helpers");
const { realRow } = require("./backend");

const ID = "CASHV30001";
let srv;
test.before(async () => { srv = await startServer("vercel"); });
test.after(async () => { if (srv) await srv.close(); (await browser()).close(); });

// opts.at : jour (décalage) des repas du séjour, arrivée la veille (P10 : J-14,
// même mois que le déjeuner d'un autre séjour du banc, quelle que soit la date).
function newBackend(extra, opts) {
  const at = opts && opts.at != null ? opts.at : -1;
  const meal = (id, meal, people, total, more) => [id, new Date().toISOString(), "restauration", meal, "Invité",
    JSON.stringify(Object.assign({ booking_id: ID, token: "tok" + id, date: day(at), time: "09:30", meal, people, adults: people, children: 0 }, more || {})), total, "Fouzia", "Terminée", "", false];
  return createBackend({
    session: "google", realShape: true, realDemandes: 6,
    stays: [realRow({ booking_id: ID, nom: "Camille Exemple", telephone: "", date_arrivee: day(Math.min(-6, at - 1)), date_depart: day(1), source: "Airbnb", adultes: 6, enfants: 0, bien: "Villa Zen'O", origine: "admin", lien_actif: true,
      chauffage_piscine_jours: 3, chauffage_piscine_tarif_eur: 60, chauffage_jacuzzi_jours: 7, chauffage_jacuzzi_tarif_eur: 35, airbnb_frais_chambre: 1000, devise: "EUR" })],
    demandes: [meal("p7bf1", "breakfast", 6, 60)].concat(extra ? extra(meal) : []),
  });
}
async function admin(b, w, h) {
  const br = await browser();
  const ctx = await br.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
  const errors = [];
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(srv.origin)) return route.continue();
    if (url.startsWith("https://script.google.com/macros/")) return b.route(route);
    return route.abort();
  });
  await ctx.addInitScript((t) => { try { sessionStorage.setItem("vz.admin", t); sessionStorage.setItem("vz.admin.email", "admin@verify.test"); localStorage.setItem("vz.admin.jeu_test", "1"); } catch (e) {} }, b.GOOGLE_TOKEN);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page, errors };
}
async function open(page) {
  await page.goto(srv.origin + "/admin/encaissement.html?sejour=" + ID);
  await page.evaluate(() => document.fonts.ready);
  await page.locator("[data-line='petit_dejeuner']").waitFor({ timeout: 20000 });
  await page.locator("[data-cash] [data-sync] [data-refresh]:not([disabled])").waitFor({ timeout: 20000 });
  await page.waitForTimeout(150);
}
const total = (page) => page.locator("[data-total]").innerText().then((t) => t.replace(/\s+/g, " ").trim());
// Every visible text on ONE line, never cut, ≥ 12 px, no ellipsis (admin rule).
function oneLine(sel) {
  const out = [];
  document.querySelectorAll(sel).forEach((el) => {
    if (!el.getClientRects().length) return;
    const cs = getComputedStyle(el);
    const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
    const r = document.createRange();
    r.selectNodeContents(el);
    const ys = [...r.getClientRects()].filter((x) => x.width > 0).map((x) => x.top).sort((a, b) => a - b);
    let lines = ys.length ? 1 : 0;
    for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] > lh * 0.6) lines++;
    const cut = el.scrollWidth > el.clientWidth + 1;
    if (cut || lines > 1) out.push(el.className + ": « " + el.textContent.trim().slice(0, 60) + " »" + (cut ? " coupé" : " " + lines + " lignes"));
    if (parseFloat(cs.fontSize) < 12) out.push("< 12 px : " + el.textContent.trim().slice(0, 30));
    if (cs.textOverflow === "ellipsis") out.push("ellipse : " + el.textContent.trim().slice(0, 30));
  });
  const page = document.documentElement;
  if (page.scrollWidth > page.clientWidth + 1) out.push("débordement horizontal");
  return out;
}
function smallTargets(sel) {
  const out = [];
  document.querySelectorAll(sel).forEach((el) => {
    if (!el.getClientRects().length) return;
    const r = el.getBoundingClientRect();
    if (r.height < 43.5 || r.width < 43.5) out.push((el.textContent.trim() || el.getAttribute("aria-label")) + " " + Math.round(r.width) + "×" + Math.round(r.height));
  });
  return out;
}
const TEXTS = "main h1, main .back span, .sync [data-stamp], .sync button, .who span, .lbl, .bill .nm, .bill .amt, .tgw span, .ofc .ol, .ofc output, .ofc .os, .tot .t, .fig strong, .rate, .fee span, .fee strong, .note, .modes button, .btn, .cash-paid span, .bottom-nav a > span:last-child";
const TARGETS = "main .back, .sync button, .tgw, .ofc button, .modes button, .btn";

test("P7 : maquette v3, quantité des repas, Offert → compteur, total en €, 1 € = 10 MAD, Espèces MAD, aucun DH", async () => {
  const b = newBackend();
  const A = await admin(b, 390, 844);
  const page = A.page;
  try {
    await open(page);
    const head = await page.locator("main .top-v2").innerText();
    assert.match(head, /Fiche séjour[\s\S]*Encaissement/);
    assert.equal(await page.locator("main .back").getAttribute("href"), "sejour.html?id=" + ID);
    assert.match(await page.locator(".who").innerText(), /Camille Exemple[\s\S]*En attente/);
    const names = await page.locator(".bill .nm").allInnerTexts();
    assert.deepEqual(names.map((t) => t.replace(/\s+/g, " ")), ["Chauffage piscine · 3 j", "Chauffage jacuzzi · 7 j", "Petit-déjeuner · 6"]);
    const amts = await page.locator(".bill .amt").allInnerTexts();
    assert.deepEqual(amts.map((t) => t.replace(/\s+/g, " ")), ["180 €", "245 €", "60 €"]);
    // Par défaut : aucun compteur, interrupteurs au repos.
    assert.equal(await page.locator(".ofc").count(), 0, "aucun compteur au repos");
    assert.deepEqual(await page.locator(".tgw").evaluateAll((els) => els.map((e) => e.getAttribute("aria-checked"))), ["false", "false", "false"]);
    assert.equal(await total(page), "485 €");
    assert.match(await page.locator(".rate").innerText(), /^Taux appliqué\s?: 1\s€ = 10\sMAD$/);
    assert.deepEqual(await page.locator(".modes button").allInnerTexts(), ["Espèces €", "Espèces MAD", "PayPal"]);
    const all = await page.locator("main").innerText();
    assert.doesNotMatch(all, /\bDH\b|dirham|Confirmer l’encaissement/i);
    assert.deepEqual(await page.evaluate(oneLine, TEXTS), [], "390 défaut");
    await shot(page, "p7-encaissement-defaut-390.png");

    // Offert sur le petit-déjeuner → compteur à 6 (6 sur 6 offerts), 0 €, 425 €.
    await page.click("[data-off='petit_dejeuner']");
    const row = page.locator("[data-line='petit_dejeuner']");
    assert.equal(await row.locator(".tgw").getAttribute("aria-checked"), "true");
    assert.equal(await page.locator(".ofc").count(), 1, "compteur sous cette ligne seulement");
    assert.equal(await row.locator(".ofc output").innerText(), "6");
    assert.equal(await row.locator(".ofc .os").innerText(), "6 sur 6 offerts");
    assert.equal(await row.locator("[data-more]").getAttribute("aria-disabled"), "true");
    assert.equal(await row.locator("[data-less]").getAttribute("aria-disabled"), "false");
    assert.equal((await row.locator(".amt").innerText()).replace(/\s+/g, " "), "0 €");
    assert.equal(await total(page), "425 €");
    assert.deepEqual(await page.evaluate(oneLine, TEXTS), [], "390 6 sur 6");
    assert.deepEqual(await page.evaluate(smallTargets, TARGETS), [], "cibles 44 px");
    await shot(page, "p7-encaissement-6sur6-390.png");
    // Redescendre à 1 (minimum tant que Offert est activé) : 50 €, 475 €.
    for (let i = 0; i < 5; i++) await page.click("[data-line='petit_dejeuner'] [data-less]");
    // « − » grisé à 1 : un clic de plus ne descend pas à 0.
    await page.locator("[data-line='petit_dejeuner'] [data-less]").dispatchEvent("click");
    assert.equal(await row.locator(".ofc output").innerText(), "1");
    assert.equal(await row.locator(".ofc .os").innerText(), "1 sur 6 offert");
    assert.equal(await row.locator("[data-less]").getAttribute("aria-disabled"), "true");
    assert.equal((await row.locator(".amt").innerText()).replace(/\s+/g, " "), "50 €");
    assert.equal(await total(page), "475 €");
    await page.click("[data-line='petit_dejeuner'] [data-more]");
    assert.equal(await row.locator(".ofc .os").innerText(), "2 sur 6 offerts");
    assert.equal(await total(page), "465 €");
    await page.click("[data-line='petit_dejeuner'] [data-less]");
    await shot(page, "p7-encaissement-1sur6-390.png");
    // Chauffage : interrupteur seul (pas de quantité de personnes), jamais de compteur.
    await page.click("[data-off='chauffage_jacuzzi']");
    assert.equal(await page.locator("[data-line='chauffage_jacuzzi'] .ofc").count(), 0);
    assert.equal(await total(page), "230 €");
    await page.click("[data-off='chauffage_jacuzzi']");
    // Couper Offert : le compteur disparaît, plein tarif.
    await page.click("[data-off='petit_dejeuner']");
    assert.equal(await page.locator(".ofc").count(), 0);
    assert.equal(await total(page), "485 €");
    // PayPal : logique actuelle (4,40 % + 0,35 €), restylée.
    await page.click("[data-mode='paypal']");
    assert.match(await page.locator(".fee").innerText(), /PayPal, frais inclus[\s\S]*506,69\s€/);
    assert.match(await page.locator(".note").innerText(), /4,40\s%\s\+\s0,35\s€/);
    assert.deepEqual(await page.evaluate(oneLine, TEXTS), [], "390 PayPal");
    assert.deepEqual(A.errors, []);
  } finally { await A.ctx.close(); }
});

test("P7 : « Marquer comme payé » enregistre tout de suite (pas d'étape Confirmer), mêmes colonnes du Sheet, 1 sur 6 offert", async () => {
  const b = newBackend();
  const A = await admin(b, 390, 844);
  const page = A.page;
  try {
    await open(page);
    assert.equal(await page.locator("[data-pay-sheet], [data-pay-confirm]").count(), 0, "plus de feuille de confirmation");
    await page.click("[data-off='petit_dejeuner']");
    for (let i = 0; i < 5; i++) await page.click("[data-line='petit_dejeuner'] [data-less]");
    await page.click("[data-mode='mad']");
    const saves = b.log.filter((e) => e.action === "save-stay").length;
    await page.click("[data-pay]");
    await page.locator(".cash-paid").waitFor({ timeout: 15000 });
    assert.equal(b.log.filter((e) => e.action === "save-stay").length - saves, 1, "un seul enregistrement");
    const r = b.stayRow(ID);
    assert.equal(Number(r.encaisse_total_eur), 475);
    assert.equal(r.encaisse_mode, "Espèces MAD");
    assert.ok(r.encaisse_le);
    assert.equal(String(r.offerts), "petit_dejeuner:1");
    assert.match(await page.locator(".who").innerText(), /Payé/);
    assert.match(await page.locator(".cash-paid").innerText(), /Payé le .* · Espèces MAD/);
    assert.equal(await total(page), "475 €");
    assert.equal(await page.locator("[data-line='petit_dejeuner'] .ofc .os").innerText(), "1 sur 6 offert");
    assert.equal(await page.locator(".modes, [data-pay]").count(), 0);
    // Rechargé depuis le Sheet : même état payé, même compteur.
    await page.evaluate(() => localStorage.removeItem("vz.admin.encaissement"));
    await open(page);
    await page.locator(".cash-paid").waitFor({ timeout: 15000 });
    assert.equal(await page.locator("[data-line='petit_dejeuner'] .ofc .os").innerText(), "1 sur 6 offert");
    assert.equal((await page.locator("[data-line='petit_dejeuner'] .amt").innerText()).replace(/\s+/g, " "), "50 €");
    assert.equal(await total(page), "475 €");
    await shot(page, "p7-encaissement-paye-390.png");
    assert.deepEqual(A.errors, []);
  } finally { await A.ctx.close(); }
});

test("P7 : échec d'enregistrement → message sous le bouton, « Réessayer », rien de marqué payé", async () => {
  const b = newBackend();
  const A = await admin(b, 390, 844);
  const page = A.page;
  try {
    await open(page);
    b.fault("save-stay", { abort: true });
    await page.click("[data-pay]");
    await page.locator("[data-pay-error]:not(:empty)").waitFor({ timeout: 20000 });
    assert.equal((await page.locator("[data-pay]").innerText()).trim(), "Réessayer");
    assert.equal(await page.locator(".cash-paid").count(), 0);
    assert.ok(!b.stayRow(ID).encaisse_le, "rien écrit");
    await page.click("[data-pay]");
    await page.locator(".cash-paid").waitFor({ timeout: 15000 });
    assert.equal(Number(b.stayRow(ID).encaisse_total_eur), 485);
    assert.equal(String(b.stayRow(ID).offerts), "");
  } finally { await A.ctx.close(); }
});

test("P7 : quantité inconnue sur une demande → pas de quantité ni de compteur (jamais inventée) ; Offert entier enregistré « id »", async () => {
  const b = newBackend((meal) => [meal("p7dn1", "dinner", 4, 80), meal("p7dn2", "dinner", 0, 40, { adults: 0, people: 0 })]);
  const A = await admin(b, 390, 844);
  const page = A.page;
  try {
    await open(page);
    assert.equal((await page.locator("[data-line='diner'] .nm").innerText()).trim(), "Dîner");
    assert.equal((await page.locator("[data-line='diner'] .amt").innerText()).replace(/\s+/g, " "), "120 €");
    await page.click("[data-off='diner']");
    assert.equal(await page.locator("[data-line='diner'] .ofc").count(), 0);
    assert.equal((await page.locator("[data-line='diner'] .amt").innerText()).replace(/\s+/g, " "), "0 €");
    await page.click("[data-off='petit_dejeuner']");
    await page.click("[data-pay]");
    await page.locator(".cash-paid").waitFor({ timeout: 15000 });
    assert.equal(String(b.stayRow(ID).offerts), "petit_dejeuner,diner");
    assert.equal(Number(b.stayRow(ID).encaisse_total_eur), 425);
  } finally { await A.ctx.close(); }
});

for (const [w, h] of [[390, 844], [375, 667]]) {
  test("P7 : une ligne par texte, ≥ 12 px, cibles 44 px à " + w + "×" + h + " (défaut, 6 sur 6, PayPal, payé)", async () => {
    const b = newBackend();
    const A = await admin(b, w, h);
    const page = A.page;
    try {
      await open(page);
      assert.deepEqual(await page.evaluate(oneLine, TEXTS), [], "défaut");
      assert.deepEqual(await page.evaluate(smallTargets, TARGETS), [], "cibles défaut");
      await page.click("[data-off='petit_dejeuner']");
      assert.deepEqual(await page.evaluate(oneLine, TEXTS), [], "6 sur 6");
      assert.deepEqual(await page.evaluate(smallTargets, TARGETS), [], "cibles 6 sur 6");
      await page.click("[data-mode='paypal']");
      assert.deepEqual(await page.evaluate(oneLine, TEXTS), [], "PayPal");
      await shot(page, "p7-encaissement-paypal-" + w + ".png");
      await page.click("[data-pay]");
      await page.locator(".cash-paid").waitFor({ timeout: 15000 });
      assert.deepEqual(await page.evaluate(oneLine, TEXTS), [], "payé");
      assert.deepEqual(A.errors, []);
    } finally { await A.ctx.close(); }
  });
}

// Sous-titre à dates FIXES (pas « aujourd'hui ») : un mois, deux mois, deux
// années. Toujours une seule ligne, jamais coupé, à 390 et 375 px.
for (const [a, d, want] of [
  ["2026-11-03", "2026-11-10", "Camille Exemple · 3–10\u00A0nov.\u00A02026"],
  ["2026-11-24", "2026-12-01", "Camille Exemple · 24\u00A0nov. – 1\u00A0déc."],
  ["2026-12-28", "2027-01-04", "Camille Exemple · 28\u00A0déc. – 4\u00A0janv."],
]) {
  for (const [w, h] of [[390, 844], [375, 667]]) {
    test("P7 : sous-titre « " + a + " → " + d + " » sur une ligne à " + w + "×" + h, async () => {
      const b = createBackend({
        session: "google", realShape: true, realDemandes: 6,
        stays: [realRow({ booking_id: ID, nom: "Camille Exemple", telephone: "", date_arrivee: a, date_depart: d, source: "Airbnb", adultes: 6, enfants: 0, bien: "Villa Zen'O", origine: "admin", lien_actif: true,
          chauffage_piscine_jours: 3, chauffage_piscine_tarif_eur: 60, chauffage_jacuzzi_jours: 7, chauffage_jacuzzi_tarif_eur: 35, airbnb_frais_chambre: 1000, devise: "EUR" })],
        demandes: [[ "p7bfx", new Date().toISOString(), "restauration", "breakfast", "Invité",
          JSON.stringify({ booking_id: ID, token: "tokp7bfx", date: a, time: "09:30", meal: "breakfast", people: 6, adults: 6, children: 0 }), 60, "Fouzia", "Terminée", "", false]],
      });
      const A = await admin(b, w, h);
      try {
        await open(A.page);
        assert.equal(await A.page.locator(".who span").first().textContent(), want);
        assert.deepEqual(await A.page.evaluate(oneLine, TEXTS), [], "sous-titre");
        assert.deepEqual(A.errors, []);
      } finally { await A.ctx.close(); }
    });
  }
}

test("P7 : 390×844, état par défaut sans défilement (maquette : 0)", async () => {
  const b = newBackend();
  const A = await admin(b, 390, 844);
  try {
    await open(A.page);
    const m = await A.page.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: window.innerHeight }));
    assert.ok(m.sh <= m.ih + 1, "défilement " + (m.sh - m.ih) + " px");
  } finally { await A.ctx.close(); }
});

// Pièce 10 (0b) : l'offert partiel « petit_dejeuner:n » écrit par
// l'Encaissement est lu pareil par le récap client et par les Stats
// (n unités au prix moyen de la ligne) ; une demande « Offert » dans
// Demandes n'est due nulle part. Total du récap = total encaissé.
test("P10 : offert partiel « petit_dejeuner:3 » → récap client = total encaissé, Stats Services repas net", async () => {
  const b = newBackend((meal) => {
    const offered = meal("p7dn1", "dinner", 2, 40);
    offered[10] = true; // Offert dans Demandes
    return [meal("p7bf2", "breakfast", 4, 50), offered];
  }, { at: -14 });
  const A = await admin(b, 390, 844);
  const page = A.page;
  try {
    await open(page);
    // Petit-déjeuner : 60 € (6 pers.) + 50 € (4 pers.) = 110 € pour 10 ; dîner offert absent.
    const names = (await page.locator(".bill .nm").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
    assert.deepEqual(names, ["Chauffage piscine · 3 j", "Chauffage jacuzzi · 7 j", "Petit-déjeuner · 10"]);
    assert.equal(await total(page), "535 €");
    await page.click("[data-off='petit_dejeuner']");
    for (let i = 0; i < 7; i++) await page.click("[data-line='petit_dejeuner'] [data-less]");
    assert.equal(await page.locator("[data-line='petit_dejeuner'] .ofc .os").innerText(), "3 sur 10 offerts");
    assert.equal(await total(page), "502 €"); // 110 × 7 / 10 = 77 €
    await page.click("[data-pay]");
    await page.locator(".cash-paid").waitFor({ timeout: 15000 });
    const r = b.stayRow(ID);
    assert.equal(String(r.offerts), "petit_dejeuner:3");
    assert.equal(Number(r.encaisse_total_eur), 502);
    // Stats Services, mois des repas (J-14, choisi explicitement : le test ne
    // dépend pas du jour du mois) : repas = 77 €, jamais le dîner offert.
    await page.goto(srv.origin + "/admin/stats.html?vue=services");
    await page.locator("[data-sync] [data-refresh]:not([disabled])").waitFor({ timeout: 20000 });
    const month = day(-14).slice(0, 7);
    if (month !== day(0).slice(0, 7)) {
      await page.click("[data-open-period]");
      if (month.slice(0, 4) !== day(0).slice(0, 4)) await page.click("[data-sheet] [data-year='" + Number(month.slice(0, 4)) + "']");
      await page.click("[data-sheet] [data-smonth='" + month + "']");
    }
    const mName = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 15).toLocaleString("fr-FR", { month: "long" });
    assert.equal((await page.locator("[data-open-period]").innerText()).trim().toLowerCase(), mName + " " + month.slice(0, 4), "Stats sur le mois des repas");
    await page.waitForFunction(() => !document.querySelector("[data-no-data]"), null, { timeout: 20000 });
    await page.waitForFunction(() => document.querySelectorAll(".kpi b").length >= 6, null, { timeout: 20000 });
    const kpi = await page.locator(".kpi b").allInnerTexts();
    // 30 € (déjeuner d'un autre séjour, logique existante) + 77 € (110 € moins 3 sur 10 offerts).
    assert.equal(kpi[0].replace(/\s+/g, " "), "107 €", "repas net des offerts : " + kpi.join(" | "));
    assert.deepEqual(A.errors, []);
  } finally { await A.ctx.close(); }
  // Récap client : même total que l'encaissement, ligne « 3 sur 10 offerts ».
  const br = await browser();
  const ctx = await br.newContext(Object.assign({}, devices["iPhone 15"], { locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(srv.origin)) return route.continue();
    if (url.startsWith("https://script.google.com/macros/")) return b.route(route);
    return route.abort();
  });
  const G = await ctx.newPage();
  const errors = [];
  G.on("pageerror", (e) => errors.push(e.message));
  try {
    await G.goto(srv.origin + "/guest/?stay=" + ID + "&k=" + b.keyOf(ID));
    await G.waitForFunction(() => window.GuestStay && window.GuestStay.snapshot().state === "ok", null, { timeout: 15000 });
    await G.goto(srv.origin + "/guest/recap.html");
    await G.locator("[data-settled]:not([hidden])").waitFor({ timeout: 15000 });
    await G.waitForFunction(() => document.querySelector("[data-recap-total]"), null, { timeout: 15000 });
    assert.equal(Number(await G.locator("[data-recap-total]").getAttribute("data-recap-total")), 502, "total du récap = total encaissé");
    const bill = (await G.locator("[data-bill-card]").innerText()).replace(/\s+/g, " ");
    assert.match(bill, /Petit-déjeuner 3 sur 10 offerts 33 € ?Offert/);
    assert.match(bill, /Total réglé 502 €/);
    assert.match(bill, /Dîner 2 × 20 € 40 € ?Offert/, "dîner offert dans Demandes : affiché « Offert », pas dû");
    assert.match((await G.locator("[data-settled-line]").innerText()).replace(/\s+/g, " "), /· 502 €$/);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});
