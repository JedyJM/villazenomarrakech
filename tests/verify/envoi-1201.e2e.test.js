// Lot du 01/12, pièce 3 : envoi des demandes plus solide. WebKit, tailles
// iPhone 16 (390×844) et SE (375×667), vrai script (VZ_GAS_CODE) derrière le
// faux /exec du dépôt, pannes simulées (backend.fault) :
//   (1) /exec qui ne répond pas → message ≤ 16 s, demande dans la file,
//       « En attente d'envoi » dans Mes demandes ;
//   (2) /exec revenu → « Renvoyer » → UNE ligne, UN WhatsApp (espion) après
//       3 essais ; coupure réseau → renvoi seul au retour du réseau ;
//   (3) 500 puis ok → renvoi automatique, une ligne ;
//   (4) réponse perdue après écriture → le renvoi ne crée pas de doublon ;
//   (5) envoi normal inchangé (un seul POST, ok tout de suite).
// Captures : VZ_SHOTS/envoi/<taille>-*.png. Rien ne sort de la machine.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const H = require("./helpers");
const { layoutProblems } = require("./layout");

const SIZES = [["iphone16", { width: 390, height: 844 }], ["iphoneSE", { width: 375, height: 667 }]];
const SHOTS = path.join(H.SHOTS, "envoi");
fs.mkdirSync(SHOTS, { recursive: true });

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { if (srv) await srv.close(); (await H.browser()).close(); });

async function stayReady(page) {
  await page.waitForFunction(() => window.GuestStay && window.GuestStay.snapshot().state === "ok", null, { timeout: 20000 });
}
function outbox(page) { return page.evaluate(() => JSON.parse(localStorage.getItem("vz-outbox") || "[]")); }
function posts(b, id) { return b.log.filter((e) => e.method === "POST" && e.action === "demande" && (!id || e.params.id === id)); }
function rowsOf(b, id) { return b.demandes().filter((r) => r.id === id); }
const onlyDemande = (p) => p.method === "POST" && p.action === "demande";

async function breakfast(page) {
  await page.goto(srv.origin + "/guest/restauration.html");
  await stayReady(page);
  await page.click("[data-meal='breakfast']");
  await H.setField(page, "[name='date']", H.day(1));
  await page.click("[data-bf-tab='oeufs']");
  await page.click("[data-egg='dur'][data-dir='1']");
  await page.click("[data-meal-form] button[type='submit']");
}
async function menage(page) {
  await page.goto(srv.origin + "/guest/menage.html");
  await stayReady(page);
  await H.setField(page, "[name='date']", H.day(1));
  await H.setField(page, "[name='time']", "10:00");
  await page.click("[data-menage-form] button[type='submit']");
}

for (const [name, viewport] of SIZES) {
  test(name + " — (1)(2) /exec muet : erreur ≤ 16 s, file, « En attente d'envoi », Renvoyer → 1 ligne, 1 WhatsApp", async () => {
    const b = H.createBackend();
    const P = await H.phone(srv.origin, b, { viewport });
    const page = P.page;
    try {
      await page.goto(srv.origin + "/guest/?stay=" + b.STAY_ID + "&k=" + b.key);
      await stayReady(page);
      b.fault(onlyDemande, { hang: 30000, sticky: true });
      await breakfast(page);
      const t0 = Date.now();
      await page.locator("[data-send-status].is-pending").waitFor({ timeout: 3000 });
      await page.locator("[data-send-status].is-error[data-queued]").waitFor({ timeout: 17000 });
      const waited = Date.now() - t0;
      assert.ok(waited <= 16000, "message d'erreur au bout de " + waited + " ms (≤ 16 s)");
      const status = page.locator("[data-send-status]");
      assert.match(await status.innerText(), /Votre demande n’est pas encore partie\. Elle est gardée sur ce téléphone et sera renvoyée automatiquement\./);
      assert.equal((await status.locator("[data-retry]").innerText()).trim(), "Renvoyer");
      const box = await outbox(page);
      assert.equal(box.length, 1, "la demande est gardée dans la file");
      const id = box[0].payload.id;
      assert.equal(box[0].payload.service, "restauration");
      assert.equal(rowsOf(b, id).length, 0, "rien d'écrit");
      await H.shot(page, "envoi/" + name + "-1-erreur.png");

      // Mes demandes : la demande est là, « En attente d'envoi » (pas Envoyée).
      // Le chargement de la page la renvoie (toujours muet), puis propose « Renvoyer ».
      await page.goto(srv.origin + "/guest/demandes.html");
      const card = page.locator("[data-demand-list] li[data-queued]");
      await card.waitFor({ timeout: 10000 });
      assert.equal((await card.locator(".chip").innerText()).trim(), "En attente d’envoi");
      assert.equal((await card.locator("strong").innerText()).trim(), "Restauration");
      const queuedText = (await card.innerText()).replace("En attente d’envoi", "");
      await page.locator("[data-outbox-note]").waitFor({ timeout: 5000 });
      assert.equal((await page.locator("[data-outbox-note]").innerText()).trim(), "Envoi à la villa…", "renvoi en cours au chargement");
      await page.locator("[data-outbox-retry]").waitFor({ timeout: 20000 });
      assert.match(await page.locator("[data-outbox-note]").innerText(), /1 demande en attente d’envoi\. Elle sera renvoyée automatiquement\./);
      assert.ok(posts(b, id).length >= 2, "renvoyée au chargement de Mes demandes");
      assert.deepEqual(await layoutProblems(page, "[data-demand-page]"), [], "pas de texte qui déborde ou se chevauche");
      await H.shot(page, "envoi/" + name + "-2-en-attente.png");

      // /exec revenu : « Renvoyer » → une ligne, un WhatsApp, la carte passe à « Envoyée ».
      b.faults.length = 0;
      const wa0 = b.whatsapp.length;
      await page.click("[data-outbox-retry]");
      await page.waitForFunction(() => !document.querySelector("[data-demand-list] li[data-queued]") && document.querySelector("[data-demand-list] li"), null, { timeout: 15000 });
      await page.locator("[data-outbox-note]").waitFor({ state: "hidden", timeout: 5000 });
      assert.equal((await page.locator("[data-demand-list] li .chip").first().innerText()).trim(), "Envoyée");
      // Même carte que celle de la file (titre, détail, date, prix), seul l'état change.
      assert.equal((await page.locator("[data-demand-list] li").first().innerText()).replace("Envoyée", ""), queuedText);
      assert.deepEqual(await outbox(page), [], "sortie de la file");
      assert.ok(posts(b, id).length >= 3, "au moins 3 essais avec le même id (" + posts(b, id).length + ")");
      assert.equal(rowsOf(b, id).length, 1, "une seule ligne");
      assert.ok(b.whatsapp.length - wa0 >= 1, "le staff est prévenu");
      const wa1 = b.whatsapp.length;
      await H.shot(page, "envoi/" + name + "-3-renvoyee.png");
      // Plus rien à renvoyer ensuite.
      await page.goto(srv.origin + "/guest/");
      await stayReady(page);
      await page.waitForTimeout(1500);
      assert.equal(rowsOf(b, id).length, 1);
      assert.equal(b.whatsapp.length, wa1, "aucun 2e WhatsApp");
      assert.equal(new Set(posts(b, id).map((e) => e.params.id)).size, 1);
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });

  test(name + " — (2b) coupure réseau : gardée, renvoyée seule au retour du réseau", async () => {
    const b = H.createBackend();
    const P = await H.phone(srv.origin, b, { viewport });
    const page = P.page;
    try {
      await page.goto(srv.origin + "/guest/?stay=" + b.STAY_ID + "&k=" + b.key);
      await stayReady(page);
      await page.goto(srv.origin + "/guest/menage.html");
      await stayReady(page);
      await H.setField(page, "[name='date']", H.day(1));
      await H.setField(page, "[name='time']", "10:00");
      // Réseau coupé : la requête échoue tout de suite (setOffline ne coupe pas
      // les requêtes interceptées sous WebKit : coupure simulée par abort).
      b.fault(onlyDemande, { abort: true, sticky: true });
      await page.click("[data-menage-form] button[type='submit']");
      await page.locator("[data-send-status].is-error[data-queued]").waitFor({ timeout: 16000 });
      const id = (await outbox(page))[0].payload.id;
      assert.equal(posts(b, id).length, 1);
      await page.waitForTimeout(10500); // au plus un essai toutes les 10 s ; le backoff (20 s) n'est pas encore échu
      b.faults.length = 0;
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
      await page.locator("[data-send-status].is-ok").waitFor({ timeout: 5000 });
      assert.equal(posts(b, id).length, 2);
      assert.deepEqual(await outbox(page), []);
      assert.equal(rowsOf(b, id).length, 1);
    } finally { await P.ctx.close(); }
  });

  test(name + " — (3) 500 puis ok : renvoi automatique, une ligne", async () => {
    const b = H.createBackend();
    const P = await H.phone(srv.origin, b, { viewport });
    const page = P.page;
    try {
      await page.goto(srv.origin + "/guest/?stay=" + b.STAY_ID + "&k=" + b.key);
      await stayReady(page);
      b.fault(onlyDemande, { status: 500 });
      await menage(page);
      await page.locator("[data-send-status].is-error[data-queued]").waitFor({ timeout: 16000 });
      const id = (await outbox(page))[0].payload.id;
      assert.equal(rowsOf(b, id).length, 0);
      // Personne ne touche à rien : renvoi seul (backoff 20 s).
      await page.locator("[data-send-status].is-ok").waitFor({ timeout: 30000 });
      assert.equal(posts(b, id).length, 2);
      assert.equal(rowsOf(b, id).length, 1);
      assert.deepEqual(await outbox(page), []);
    } finally { await P.ctx.close(); }
  });

  test(name + " — (4) réponse perdue après écriture : le renvoi ne crée pas de doublon", async () => {
    const b = H.createBackend();
    const P = await H.phone(srv.origin, b, { viewport });
    const page = P.page;
    try {
      await page.goto(srv.origin + "/guest/?stay=" + b.STAY_ID + "&k=" + b.key);
      await stayReady(page);
      b.fault(onlyDemande, { lose: true });
      await breakfast(page);
      await page.locator("[data-send-status].is-error[data-queued]").waitFor({ timeout: 16000 });
      const id = (await outbox(page))[0].payload.id;
      assert.equal(rowsOf(b, id).length, 1, "le script a écrit");
      const wa = b.whatsapp.length;
      assert.ok(wa >= 1);
      await page.click("[data-send-status] [data-retry]");
      await page.locator("[data-send-status].is-ok").waitFor({ timeout: 15000 });
      const last = posts(b, id).pop();
      assert.deepEqual(last.answer, { ok: true, duplicate: true });
      assert.equal(rowsOf(b, id).length, 1, "toujours une ligne");
      assert.equal(b.whatsapp.length, wa, "toujours un WhatsApp");
      assert.deepEqual(await outbox(page), []);
    } finally { await P.ctx.close(); }
  });

  test(name + " — (4b) réponse perdue : la liste du séjour la contient → sortie de la file sans renvoi", async () => {
    const b = H.createBackend();
    const P = await H.phone(srv.origin, b, { viewport });
    const page = P.page;
    try {
      await page.goto(srv.origin + "/guest/?stay=" + b.STAY_ID + "&k=" + b.key);
      await stayReady(page);
      b.fault(onlyDemande, { lose: true });
      await menage(page);
      await page.locator("[data-send-status].is-error[data-queued]").waitFor({ timeout: 16000 });
      const id = (await outbox(page))[0].payload.id;
      await page.goto(srv.origin + "/guest/demandes.html"); // < 10 s : pas de renvoi
      await stayReady(page);
      await page.waitForFunction(() => JSON.parse(localStorage.getItem("vz-outbox") || "[]").length === 0, null, { timeout: 5000 });
      assert.equal(await page.locator("[data-demand-list] li[data-queued]").count(), 0);
      assert.equal(posts(b, id).length, 1, "aucun renvoi");
      assert.equal(rowsOf(b, id).length, 1);
    } finally { await P.ctx.close(); }
  });

  test(name + " — (5) envoi normal inchangé : un POST, ok tout de suite, file vide", async () => {
    const b = H.createBackend();
    const P = await H.phone(srv.origin, b, { viewport });
    const page = P.page;
    try {
      await page.goto(srv.origin + "/guest/?stay=" + b.STAY_ID + "&k=" + b.key);
      await stayReady(page);
      const before = posts(b).length;
      await breakfast(page);
      const t0 = Date.now();
      await page.locator("[data-send-status].is-ok").waitFor({ timeout: 5000 });
      assert.ok(Date.now() - t0 < 3000, "instantané");
      assert.equal(posts(b).length - before, 1, "un seul POST");
      assert.deepEqual(await outbox(page), []);
      await page.goto(srv.origin + "/guest/demandes.html");
      await page.locator("[data-demand-list] li").first().waitFor({ timeout: 10000 });
      assert.equal(await page.locator("[data-outbox-note]:not([hidden])").count(), 0);
      assert.equal(await page.locator("[data-demand-list] li[data-queued]").count(), 0);
      assert.equal(posts(b).length - before, 1, "aucun renvoi au chargement");
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}
