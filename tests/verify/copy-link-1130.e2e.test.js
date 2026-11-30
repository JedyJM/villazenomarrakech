// Correctif 2026-11-30 soir : admin, Séjours → fiche → « Copier le lien ».
// Le presse-papiers reçoit UNIQUEMENT le lien court invité /g/<code>, jamais
// le message WhatsApp (« Bonjour … », saut de ligne). Le bouton « Envoyer le
// lien » garde le message. WebKit iPhone 16 et SE, presse-papiers intercepté
// (writeText et repli execCommand), séjour démo local, /exec simulé.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const { startServer, browser, createBackend } = require("./helpers");

let srv;
test.before(async () => { srv = await startServer("vercel"); });
test.after(async () => { await srv.close(); (await browser()).close(); });

function newBackend() {
  const b = createBackend({ session: "google", realShape: true });
  const rows = b.box.sheets["Réservations"].rows;
  rows[1][rows[0].indexOf("origine")] = "admin";
  return b;
}

async function admin(b, device) {
  const br = await browser();
  const ctx = await br.newContext(Object.assign({}, devices[device], { locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
  const wa = [];
  const errors = [];
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(srv.origin)) return route.continue();
    if (url.startsWith("https://script.google.com/macros/")) return b.route(route);
    if (url.startsWith("https://wa.me/")) { wa.push(url); return route.fulfill({ status: 204, body: "" }); }
    return route.abort();
  });
  await ctx.addInitScript((t) => {
    try { sessionStorage.setItem("vz.admin", t); sessionStorage.setItem("vz.admin.email", "admin@verify.test"); localStorage.setItem("vz.admin.jeu_test", "1"); } catch (e) {}
    // Presse-papiers intercepté : toutes les écritures (API et repli execCommand).
    window.__clip = [];
    try {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (x) => { window.__clip.push(String(x)); return Promise.resolve(); } } });
    } catch (e) {}
    const exec = document.execCommand.bind(document);
    document.execCommand = function (cmd) {
      if (String(cmd).toLowerCase() === "copy") {
        const el = document.activeElement;
        window.__clip.push(el && "value" in el ? String(el.value) : String(window.getSelection()));
        return true;
      }
      return exec.apply(document, arguments);
    };
  }, b.GOOGLE_TOKEN);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  return { ctx, page, wa, errors };
}

for (const device of ["iPhone 16", "iPhone SE"]) {
  test("Séjours → fiche → « Copier le lien » (" + device + ") : le presse-papiers contient exactement le lien /g/<code>, pas le message", async () => {
    const b = newBackend();
    const A = await admin(b, device);
    try {
      await A.page.goto(srv.origin + "/admin/sejours.html");
      const band = A.page.locator('a[href="sejour.html?id=' + b.STAY_ID + '"]').first();
      await band.waitFor({ timeout: 20000 });
      await band.click();
      await A.page.waitForURL(/\/admin\/sejour\.html\?id=/);
      await A.page.locator("[data-wa][href]").waitFor({ timeout: 20000 });
      await A.page.locator("[data-copy]:not([disabled])").waitFor({ timeout: 20000 });
      const message = new URL(await A.page.locator("[data-wa]").getAttribute("href")).searchParams.get("text");
      await A.page.click("[data-copy]");
      await A.page.locator("[data-copy].is-copied").waitFor({ timeout: 3000 });
      const clip = await A.page.evaluate(() => window.__clip);
      const code = b.stayRow(b.STAY_ID).lien_code;
      assert.match(code, /^[0-9abcdefghjkmnpqrstvwxyz]{12}$/);
      assert.equal(clip.length, 1, "une seule écriture : " + JSON.stringify(clip.length));
      const copied = clip[0];
      assert.equal(copied, "https://villazenomarrakech.com/g/" + code, "exactement le lien court");
      assert.match(copied, /^https:\/\/[^\s/]+\/g\/[0-9a-z]{12}$/);
      assert.ok(!/bonjour/i.test(copied), "pas de « Bonjour »");
      assert.ok(!/[\r\n]/.test(copied), "pas de saut de ligne");
      assert.ok(!/\s/.test(copied), "aucun autre texte");
      // Le bouton d'envoi garde le message (inchangé).
      assert.equal(message, "Bonjour Léa, bienvenue à la Villa Zen'O ! Votre espace invité est prêt :\n" + copied);
      assert.deepEqual(A.wa, [], "rien envoyé");
      assert.deepEqual(A.errors, []);
    } finally { await A.ctx.close(); }
  });
}

test("« Copier le lien » sans presse-papiers asynchrone : le repli copie aussi le lien seul", async () => {
  const b = newBackend();
  const A = await admin(b, "iPhone 16");
  try {
    await A.page.addInitScript(() => { try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }); } catch (e) {} });
    await A.page.goto(srv.origin + "/admin/sejour.html?id=" + b.STAY_ID);
    await A.page.locator("[data-copy]:not([disabled])").waitFor({ timeout: 20000 });
    await A.page.click("[data-copy]");
    await A.page.locator("[data-copy].is-copied").waitFor({ timeout: 3000 });
    const clip = await A.page.evaluate(() => window.__clip);
    assert.deepEqual(clip, ["https://villazenomarrakech.com/g/" + b.stayRow(b.STAY_ID).lien_code]);
    assert.deepEqual(A.errors, []);
  } finally { await A.ctx.close(); }
});
