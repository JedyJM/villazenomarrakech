// Correctifs 2026-11-30, pièce 2 : Dépenses « Du mois » en un seul envoi.
// WebKit (iPhone 15), /exec simulé par le script réel (VZ_GAS_CODE) dans le
// harnais, session Google (comme en production). Aucun appel réel.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("./helpers");
const { createBackend } = require("./backend");

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

async function openMonth(b) {
  const A = await H.phone(srv.origin, b);
  await A.ctx.addInitScript((t) => { try { sessionStorage.setItem("vz.admin", t); } catch (e) {} }, b.GOOGLE_TOKEN);
  await A.page.goto(srv.origin + "/admin/depense.html?mois=2026-11&mode=mois");
  await A.page.locator("[data-month]").waitFor();
  await A.page.waitForFunction(() => document.querySelector("#m-fouzia").value !== "", null, { timeout: 15000 });
  return A;
}
const posts = (b) => b.log.filter((e) => e.method === "POST").map((e) => e.params.action);
const rows = (b) => {
  const sheet = b.box.sheets["Dépenses"];
  return sheet ? sheet.rows.slice(1).filter((r) => r[0] !== "").map((r) => String(r[0])) : [];
};
// Le message est réellement à l'écran : dans la fenêtre, pas sous la barre d'onglets.
async function onScreen(page, sel) {
  return page.evaluate((sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    const bar = [...document.querySelectorAll("nav, footer, [class*=tab]")].map((n) => n.getBoundingClientRect()).filter((b) => b.height && b.bottom >= innerHeight - 1 && b.top > innerHeight / 2);
    const limit = bar.length ? Math.min(...bar.map((b) => b.top)) : innerHeight;
    return r.height > 0 && r.top >= 0 && r.bottom <= limit;
  }, sel);
}
const SIX = ["m-2026-11-fouzia", "m-2026-11-nader", "m-2026-11-khalid", "m-2026-11-youssef", "m-2026-11-jardin", "m-2026-11-citerne"];

test("« Du mois » : 6 lignes → un seul appel depenses-batch, « Enregistrement… », retour à Stats", async () => {
  const b = createBackend({ session: "google", latency: [600, 700] });
  const A = await openMonth(b);
  try {
    await A.page.click("[data-save-month]");
    const note = A.page.locator("[data-depense-error]");
    await note.waitFor();
    assert.equal((await note.textContent()).trim(), "Enregistrement…", "état simple, sans compteur 1/6");
    assert.equal(await A.page.locator("[data-save-month]").isDisabled(), true);
    await A.page.waitForURL(/stats\.html\?vue=depenses/, { timeout: 15000 });
    assert.deepEqual(posts(b), ["depenses-batch"], "un seul envoi");
    const sent = b.log.find((e) => e.params.action === "depenses-batch");
    assert.deepEqual(sent.params.depenses.map((d) => d.id), SIX);
    assert.deepEqual(sent.params.supprimer, []);
    assert.equal(sent.answer && sent.answer.ok, true, "réponse attendue du script");
    assert.deepEqual(rows(b), SIX);
    assert.deepEqual(A.errors, []);
  } finally { await A.ctx.close(); }
});

test("« Du mois » : échec (serveur occupé) → message visible + Réessayer → même lot, pas de doublon", async () => {
  const b = createBackend({ session: "google" });
  b.fault("depenses-batch", { json: { ok: false, error: "busy" } });
  const A = await openMonth(b);
  try {
    await A.page.click("[data-save-month]");
    const retry = A.page.locator("[data-depense-error] [data-retry]");
    await retry.waitFor({ timeout: 10000 });
    assert.match(await A.page.textContent("[data-depense-error]"), /occupé/);
    assert.match(A.page.url(), /depense\.html/, "reste sur la page, jamais d'écran blanc");
    assert.ok(await A.page.locator("[data-month] #m-fouzia").isVisible(), "formulaire toujours là");
    assert.equal(rows(b).length, 0);
    assert.ok(await onScreen(A.page, "[data-depense-error]"), "message visible à l'écran");
    await H.shot(A.page, "p2-1130-depense-mois-erreur.png");
    await retry.click();
    await A.page.waitForURL(/stats\.html\?vue=depenses/, { timeout: 15000 });
    assert.deepEqual(posts(b), ["depenses-batch", "depenses-batch"], "jamais de repli ligne par ligne sur une panne");
    const [first, second] = b.log.filter((e) => e.params.action === "depenses-batch");
    assert.equal(second.params.lot, first.params.lot, "Réessayer renvoie le même lot");
    assert.deepEqual(rows(b), SIX);
    assert.deepEqual(A.errors, []);
  } finally { await A.ctx.close(); }
});

test("« Du mois » : ligne refusée par le script → nom de la ligne, rien d'écrit, bouton à nouveau actif", async () => {
  const b = createBackend({ session: "google" });
  b.fault("depenses-batch", { json: { ok: false, batch: true, error: "invalid", ligne: 3, id: "m-2026-11-khalid", champ: "montant" } });
  const A = await openMonth(b);
  try {
    await A.page.click("[data-save-month]");
    await A.page.waitForFunction(() => /Khalid/.test((document.querySelector("[data-depense-error]") || {}).textContent || ""), null, { timeout: 10000 });
    assert.equal((await A.page.textContent("[data-depense-error]")).trim(), "Vérifiez le montant : Khalid. Rien n’a été enregistré.");
    assert.equal(await A.page.locator("[data-save-month]").isDisabled(), false);
    assert.ok(await onScreen(A.page, "[data-depense-error]"), "message visible à l'écran");
    assert.deepEqual(posts(b), ["depenses-batch"]);
    assert.equal(rows(b).length, 0);
    assert.deepEqual(A.errors, []);
  } finally { await A.ctx.close(); }
});
