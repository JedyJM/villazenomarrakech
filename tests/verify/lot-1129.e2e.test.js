// Lot 2026-11-29, pièce 1 : parcours WebKit (iPhone), sans réseau, /exec simulé, aucun envoi réel.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("./helpers");

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

async function openStay(file, opts) {
  const b = H.createBackend(opts && opts.backend);
  const P = await H.phone(srv.origin, b);
  const id = (opts && opts.id) || b.STAY_ID;
  await P.page.goto(srv.origin + "/guest/" + file + "?stay=" + id + "&k=" + b.keyOf(id));
  await P.page.waitForFunction(() => window.GuestStay && window.GuestStay.snapshot().state === "ok", null, { timeout: 20000 });
  await P.page.waitForTimeout(100);
  return P;
}
const dates = (page) => page.$$eval("input[type='date']", (l) => l.map((i) => ({ name: i.name, min: i.min, max: i.max, value: i.value })));

test("Dates : séjour en cours (arrivée hier) → ouvertes sur aujourd'hui, rien après le départ ; repas dès demain", async () => {
  for (const f of ["massage.html", "piscine.html", "menage.html", "transfert.html"]) {
    const P = await openStay(f);
    for (const d of await dates(P.page)) assert.deepEqual(d, { name: d.name, min: H.day(0), max: H.day(7), value: H.day(0) }, f + " " + d.name);
    assert.deepEqual(P.errors, []);
    await P.ctx.close();
  }
  // Activités : même règle de la veille que les repas (30/11).
  const PA = await openStay("activites.html");
  assert.deepEqual(await dates(PA.page), [{ name: "date", min: H.day(1), max: H.day(7), value: H.day(1) }]);
  await PA.ctx.close();
  const P = await openStay("restauration.html");
  assert.deepEqual(await dates(P.page), [{ name: "date", min: H.day(1), max: H.day(7), value: H.day(1) }]);
  assert.notEqual(await P.page.locator("[data-date-shown]").innerText(), "jj/mm/aaaa", "date affichée dans le champ dessiné");
  await P.ctx.close();
});

test("Dates : séjour à venir → préremplies sur la date d'arrivée, bornées arrivée → départ inclus", async () => {
  const id = "FUT2911AB";
  const backend = { stays: [[id, "Jean Futur", "+33600000001", H.day(10), H.day(14), "Airbnb", 2, 0, "Villa Zen'O", "test", true, "", 0, 0, false, "", "", "", ""]] };
  for (const f of ["massage.html", "transfert.html", "restauration.html"]) {
    const P = await openStay(f, { backend, id });
    for (const d of await dates(P.page)) assert.deepEqual(d, { name: d.name, min: H.day(10), max: H.day(14), value: H.day(10) }, f + " " + d.name);
    await P.ctx.close();
  }
});

test("Dates : une date hors séjour est refusée à l'envoi (message, champ en erreur, aucun WhatsApp)", async () => {
  const P = await openStay("massage.html");
  await H.setField(P.page, "[name='date']", H.day(9));
  await P.page.locator("form [type='submit']").first().click();
  const err = P.page.locator("[data-massage-form] [data-errors]");
  await err.waitFor({ state: "visible" });
  assert.match(await err.innerText(), /^Choisissez une date pendant votre séjour, du \d+ \S+ \d{4} au \d+ \S+ \d{4}\.$/);
  assert.equal(await P.page.getAttribute("[name='date']", "aria-invalid"), "true");
  assert.deepEqual(P.wa, []);
  await P.ctx.close();
});

test("Dates : sans lien de séjour, comportement inchangé (champ vide, pas de borne de fin)", async () => {
  const b = H.createBackend();
  const P = await H.phone(srv.origin, b);
  await P.page.goto(srv.origin + "/guest/massage.html");
  await P.page.waitForTimeout(300);
  assert.deepEqual(await dates(P.page), [{ name: "date", min: H.day(0), max: "", value: "" }]);
  await P.ctx.close();
});

test("Salades déjeuner : 2 au choix sur 3, la 3e est grisée tant que 2 sont choisies, message cohérent", async () => {
  const P = await openStay("restauration.html");
  const page = P.page;
  await page.click("[data-meal='lunch']");
  await page.click("[data-menu-tab='salades']");
  const salads = page.locator("[data-salad]");
  assert.equal(await salads.count(), 3);
  assert.doesNotMatch(await page.locator("[data-menu-list='salades']").innerText(), /offert/i);
  await salads.nth(0).click();
  await salads.nth(1).click();
  await salads.nth(2).click({ force: true }); // touché quand même : rien ne change
  const st = () => page.$$eval("[data-salad]", (l) => l.map((b) => [b.getAttribute("aria-pressed"), b.getAttribute("aria-disabled")]));
  assert.deepEqual(await st(), [["true", null], ["true", null], ["false", "true"]]);
  assert.equal(await page.locator("[data-sup='salades']").innerText(), "2");
  await salads.nth(0).click(); // libère une place
  assert.deepEqual(await st(), [["false", null], ["true", null], ["false", null]]);
  await salads.nth(2).click();
  assert.deepEqual(await st(), [["false", "true"], ["true", null], ["true", null]]);
  // Le message envoyé reprend exactement les 2 salades choisies.
  await page.click("[data-menu-tab='poulet']");
  await page.click(".dish [data-dish-step='1']");
  await page.click(".meal-send");
  await page.waitForFunction(() => document.querySelector("[data-confirm]") && !document.querySelector("[data-confirm]").hidden, null, { timeout: 20000 }).catch(() => {});
  const sent = P.wa.map(H.waText).join("\n") + "\n" + JSON.stringify(P.backend.demandes ? P.backend.demandes() : "");
  assert.match(sent, /Caviar d’aubergine, Salade de lentilles/);
  assert.doesNotMatch(sent, /Tomates & oignons/);
  assert.deepEqual(P.errors, []);
  await P.ctx.close();
});
