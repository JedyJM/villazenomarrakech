// Correctifs 2026-11-30, pièce 4 : formulaires invité (navigateur).
// WebKit iPhone 15, /exec simulé par le vrai script (VZ_GAS_CODE). Ménage et
// Piscine partent sans rien toucher d'autre que la date (heure 10:00 et
// « Piscine » préremplies), erreur visible + défilement, Activités : veille,
// WhatsApp de Mehdi = « Bonjour Mehdi, ». Données fictives, rien n'est envoyé.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("./helpers");

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

// Ouvre une page du séjour de test ; note chaque appel à scrollIntoView.
async function open(file, b) {
  b = b || H.createBackend();
  const P = await H.phone(srv.origin, b);
  await P.ctx.addInitScript(() => {
    window.__scrolled = [];
    const orig = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (o) { window.__scrolled.push(this); return orig.call(this, o); };
  });
  await P.page.goto(srv.origin + "/guest/" + file + "?stay=" + b.STAY_ID + "&k=" + b.key);
  await P.page.waitForFunction(() => window.GuestStay && window.GuestStay.snapshot().state === "ok", null, { timeout: 15000 });
  await P.page.waitForTimeout(100);
  return Object.assign(P, { b });
}
const sent = (page) => page.locator("[data-send-status].is-ok").waitFor({ timeout: 15000 });
const rowsOf = (b, service) => b.demandes().filter((d) => d.service === service);
// État de l'erreur tel que dessiné : texte, taille, graisse, contraste, champ cerné, défilement.
async function errorView(page) {
  return page.evaluate(() => {
    const err = document.querySelector("form [data-errors]");
    const cs = getComputedStyle(err);
    const bad = document.querySelector("form [aria-invalid='true']");
    const target = bad ? (bad.closest(".field, .picks") || bad) : null;
    const last = window.__scrolled[window.__scrolled.length - 1] || null;
    const r = target ? target.getBoundingClientRect() : null;
    const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
    const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    let bgEl = err, bg = "rgba(0, 0, 0, 0)";
    while (bgEl && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { bg = getComputedStyle(bgEl).backgroundColor; bgEl = bgEl.parentElement; }
    const L1 = lum(rgb(cs.color)), L2 = lum(rgb(bg));
    return {
      hidden: err.hidden, text: err.textContent, role: err.getAttribute("role"),
      size: parseFloat(cs.fontSize), weight: Number(cs.fontWeight),
      contrast: (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05),
      bad: bad ? (bad.name || bad.className) : null,
      ring: target ? getComputedStyle(target).boxShadow : "",
      scrolledTo: !!(last && target && last === target),
      inView: r ? r.top >= 0 && r.bottom <= innerHeight : false,
    };
  });
}

test("Ménage : heure 10:00 préremplie, demande envoyée en ne changeant que la date", async () => {
  const P = await open("menage.html");
  try {
    assert.equal(await P.page.inputValue("[name='time']"), "10:00");
    assert.equal(await P.page.locator("label[for='time'] [data-shown]").innerText(), "10:00", "heure affichée dans le champ dessiné");
    await H.setField(P.page, "[name='date']", H.day(1));
    await P.page.click("[data-menage-form] button[type='submit']");
    await sent(P.page);
    const rows = rowsOf(P.b, "menage");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].details.time, "10:00");
    assert.equal(rows[0].details.date, H.day(1));
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

test("Piscine : « Piscine » présélectionnée + 10:00, demande envoyée en ne changeant que la date", async () => {
  const P = await open("piscine.html");
  try {
    assert.deepEqual(await P.page.locator("[data-clean][aria-pressed='true']").evaluateAll((e) => e.map((x) => x.getAttribute("data-clean"))), ["piscine"]);
    assert.equal(await P.page.locator("[data-clean='piscine'] .ok").isVisible(), true, "coche visible");
    assert.equal(await P.page.inputValue("[name='time']"), "10:00");
    await H.setField(P.page, "[name='date']", H.day(2));
    await P.page.click("[data-pool-form] button[type='submit']");
    await sent(P.page);
    const rows = rowsOf(P.b, "piscine");
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].details.areas, ["piscine"]);
    assert.equal(rows[0].details.time, "10:00");
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

test("Erreur visible : ≥ 15 px, contrastée, champ en erreur cerné et la page défile jusqu'à lui (ménage sans heure, piscine sans espace)", async () => {
  let P = await open("menage.html");
  try {
    await H.setField(P.page, "[name='time']", "");
    await P.page.evaluate(() => { window.__scrolled.length = 0; });
    await P.page.click("[data-menage-form] button[type='submit']");
    const v = await errorView(P.page);
    assert.equal(v.hidden, false);
    assert.equal(v.text, "Veuillez indiquer l’heure.");
    assert.equal(v.role, "alert");
    assert.ok(v.size >= 15, "taille " + v.size);
    assert.ok(v.weight >= 600, "graisse " + v.weight);
    assert.ok(v.contrast >= 4.5, "contraste " + v.contrast.toFixed(2));
    assert.equal(v.bad, "time");
    assert.notEqual(v.ring, "none", "champ cerné");
    assert.equal(v.scrolledTo, true, "scrollIntoView sur le champ Heure");
    assert.equal(v.inView, true);
    await H.shot(P.page, "p4-erreur-menage.png");
    assert.equal(rowsOf(P.b, "menage").length, 0);
  } finally { await P.ctx.close(); }

  P = await open("piscine.html");
  try {
    await P.page.click("[data-clean='piscine']"); // plus aucun espace choisi
    await P.page.evaluate(() => { window.__scrolled.length = 0; });
    await P.page.click("[data-pool-form] button[type='submit']");
    const v = await errorView(P.page);
    assert.equal(v.text, "Veuillez choisir au moins un espace.");
    assert.ok(v.size >= 15);
    assert.equal(v.scrolledTo, true, "scrollIntoView sur les espaces");
    assert.equal(v.inView, true);
    assert.equal(await P.page.getAttribute("[data-pool-form] .picks", "aria-invalid"), "true");
    assert.notEqual(await P.page.locator("[data-clean='jardin']").evaluate((e) => getComputedStyle(e).boxShadow), "none", "espaces cernés");
    await H.shot(P.page, "p4-erreur-piscine.png");
    // Corrigé : l'erreur et le cerne disparaissent à l'envoi suivant.
    await P.page.click("[data-clean='jacuzzi']");
    await P.page.click("[data-pool-form] button[type='submit']");
    await sent(P.page);
    assert.deepEqual(rowsOf(P.b, "piscine")[0].details.areas, ["jacuzzi"]);
  } finally { await P.ctx.close(); }
});

test("Activités : date minimum = demain ; aujourd'hui refusé avec un message clair, demain envoyé", async () => {
  const P = await open("activites.html");
  try {
    const d = await P.page.$eval("[name='date']", (i) => ({ min: i.min, floor: i.getAttribute("data-date-floor"), value: i.value }));
    assert.deepEqual(d, { min: H.day(1), floor: H.day(1), value: H.day(1) });
    await P.page.locator("input[name='activity'][value='quad']").check({ force: true });
    await P.page.click("[data-count='quad1'][data-dir='1']");
    await H.setField(P.page, "[name='time']", "14:30");
    await H.setField(P.page, "[name='date']", H.day(0));
    await P.page.click("[data-activity-form] button[type='submit']");
    const v = await errorView(P.page);
    assert.equal(v.text, "Les activités se réservent au plus tard la veille : choisissez une date à partir de demain.");
    assert.equal(v.bad, "date");
    assert.equal(v.scrolledTo, true);
    assert.equal(rowsOf(P.b, "activites").length, 0, "rien d'envoyé");
    assert.equal(P.wa.length, 0);
    await H.setField(P.page, "[name='date']", H.day(-1));
    await P.page.click("[data-activity-form] button[type='submit']");
    assert.equal((await errorView(P.page)).text, "Les activités se réservent au plus tard la veille : choisissez une date à partir de demain.");
    assert.equal(rowsOf(P.b, "activites").length, 0);
    await H.setField(P.page, "[name='date']", H.day(1));
    await P.page.click("[data-activity-form] button[type='submit']");
    await sent(P.page);
    const rows = rowsOf(P.b, "activites");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].details.date, H.day(1));
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

test("WhatsApp de Mehdi : « Bonjour Mehdi, » exactement (barre du bas, Contacts utiles), accueil et pages services", async () => {
  for (const file of ["", "menage.html", "marrakech.html"]) {
    const P = await open(file);
    try {
      const hrefs = await P.page.$$eval("[data-guest-whatsapp], [data-villa-whatsapp]", (l) => l.map((a) => a.getAttribute("href")));
      assert.ok(hrefs.length >= 2, file + " : barre + Contacts");
      for (const h of hrefs) {
        assert.match(h, /^https:\/\/wa\.me\/\d+\?text=/, file);
        assert.equal(H.waText(h), "Bonjour Mehdi,", file);
      }
    } finally { await P.ctx.close(); }
  }
});
