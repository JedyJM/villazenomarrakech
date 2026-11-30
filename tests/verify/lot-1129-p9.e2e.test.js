// Lot 2026-11-29, pièce 9 : Réglages v2b et Dépenses v2e (Ponctuelle | Du mois).
// WebKit (iPhone), sans réseau : /exec simulé par des réponses fictives
// (aucun nom réel, aucun envoi). Horloge fixée au 29 novembre 2026.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const H = require("./helpers");
const { layoutProblems } = require("./layout");

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

const CLOCK = "2026-11-29T10:00:00+01:00";
// Octobre 2026 enregistré en « Du mois » (montants du mois précédent) :
// Nadera passe à 3 600, Saidia à 200, Citerne absente (laissée à 0).
// Octobre a été enregistré avant le 29/11 : détail encore « Nader » (ancien
// libellé), même clé « nader ».
const OCT = [
  ["fouzia", "salaires", "Fouzia", 3000], ["nader", "salaires", "Nader", 3600], ["khalid", "salaires", "Khalid", 3500],
  ["youssef", "ordures", "Youssef", 500], ["jardin", "jardinier", "Frère de Khalid", 300], ["saidia", "menage", "Saidia", 200],
].map(([k, categorie, detail, dh]) => ({ id: "m-2026-10-" + k, date: "2026-10-01", categorie, detail, montant_dh: dh, montant_eur: dh / 10, devise_saisie: "dh", facture_url: "" }));
const EXP = OCT.concat([{ id: "e1", date: "2026-11-08", categorie: "courses", detail: "", montant_dh: 0, montant_eur: 31, devise_saisie: "eur", facture_url: "" }]);

async function open(w, h, path, opts) {
  opts = opts || {};
  const b = await H.browser();
  const ctx = await b.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
  const log = [];
  const posts = [];
  await ctx.route("**/*", (r) => {
    const url = r.request().url();
    if (url.startsWith(srv.origin)) return r.continue();
    if (url.startsWith("https://script.google.com/macros/")) {
      const q = new URL(url).searchParams;
      let action = q.get("action") || "";
      let body = null;
      if (r.request().method() === "POST") {
        try { body = JSON.parse(r.request().postData() || "{}"); } catch (e) { body = {}; }
        action = body.action || action;
        posts.push(body);
      }
      log.push(action + (q.get("year") ? ":" + q.get("year") : ""));
      const fail = opts.failAt && body && posts.length === opts.failAt && !opts.failed;
      if (fail) opts.failed = true;
      // Ce mock imite le script d'avant le 30/11 : depenses-batch inconnue,
      // passée au chemin invité (invalid_link) → repli ligne par ligne.
      // L'envoi en un seul appel est couvert par lot-1130-p2.e2e.test.js.
      const out = fail ? { ok: false, error: "busy" }
        : action === "depenses-batch" ? { ok: false, error: "invalid_link" }
        : action === "depenses" ? { ok: true, depenses: q.get("year") === "2026" ? (opts.exp || EXP) : [] }
        : action === "get-reglages" ? { ok: true, reglages: { notif_email_on: true, notif_email_to: "x@example.com", recap_8h_on: true, recap_whatsapp_on: false, recap_whatsapp_heure: "07:30" } }
        : { ok: true, items: [] };
      return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(out) });
    }
    return r.abort();
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(CLOCK));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(srv.origin + path);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errors, log, posts };
}
function oneLine(sel) {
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
    const cut = el.scrollWidth > el.clientWidth + 1;
    if (cut || lines > 1) out.push(el.className + ": « " + el.textContent.trim().slice(0, 60) + " »" + (cut ? " coupé" : " " + lines + " lignes"));
    if (parseFloat(cs.fontSize) < 12) out.push("< 12 px : " + el.textContent.trim().slice(0, 30));
    if (cs.textOverflow === "ellipsis") out.push("ellipse : " + el.textContent.trim().slice(0, 30));
  });
  return out;
}
function targets(sel) {
  const out = [];
  document.querySelectorAll(sel).forEach((el) => {
    if (!el.getClientRects().length) return;
    const r = el.getBoundingClientRect();
    if (r.height < 44 - 0.5 || r.width < 44 - 0.5) out.push((el.textContent.trim() || el.getAttribute("aria-label")) + " " + Math.round(r.width) + "×" + Math.round(r.height));
  });
  return out;
}
const texts = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent.replace(/[  ]/g, " ").trim()), sel);
async function checks(page, label, T, X) {
  assert.deepEqual(await page.evaluate(oneLine, T), [], label + " : une ligne, 12 px, sans ellipse");
  assert.deepEqual(await page.evaluate(targets, X), [], label + " : cibles 44 px");
  assert.deepEqual(await layoutProblems(page, "main"), [], label + " : chevauchement / débordement");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), label + " : aucun débordement horizontal");
  assert.ok(await page.evaluate(() => !/\bDH\b|Exemple|Administration/.test(document.body.innerText)), label + " : ni « DH », ni « Exemple »");
}
const fits = (page) => page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1);
const REG_T = "main h1, main .rt, main .rx .l, main .rl, main .hr, main .btn-out, .bottom-nav a > span:last-child";
const REG_X = "main .sw, main .hr, main .btn-out";
const DEP_T = "main .back span, main h1, main .mode button, main .label, main .cats button, main .date-face, main .ph-t em, main .ph-t small, main .btn, main .month h2, main .hint, main .name, main .dev button, main .tot b, .bottom-nav a > span:last-child";
const DEP_X = "main .back, main .mode button, main .cats button, main .dseg button, main .dev button, main .in, main .btn";

for (const [w, h] of [[390, 844], [375, 667]]) {
  test("Réglages v2b à " + w + "×" + h + " : trois blocs, heure d'envoi enregistrée, envoi automatique coupé", async () => {
    const P = await open(w, h, "/admin/reglages.html?test=1");
    try {
      await P.page.locator("[data-heure]").waitFor();
      const v = await P.page.evaluate(() => ({
        header: !!document.querySelector(".site-header"),
        titles: [...document.querySelectorAll("main .rt")].map((e) => e.textContent),
        sw: [...document.querySelectorAll("main .sw")].map((b) => b.getAttribute("aria-checked")),
        heure: document.querySelector("[data-heure]").value,
        step: document.querySelector("[data-heure]").getAttribute("step"),
        type: document.querySelector("[data-heure]").type,
        off: document.querySelector("[data-recap-off]").textContent,
        mail: document.querySelectorAll("[data-email], .mail-line, [data-key=notif_email_on], [data-key=recap_8h_on]").length,
        font: getComputedStyle(document.querySelector("main h1")).fontFamily,
        nav: [...document.querySelectorAll(".bottom-nav a")].map((a) => a.textContent.replace(/\d/g, "") + (a.getAttribute("aria-current") ? "*" : "")),
      }));
      assert.equal(v.header, false);
      assert.deepEqual(v.titles, ["Récapitulatif du jour sur WhatsApp", "Jeu de test", "Accès sécurisé"]);
      assert.deepEqual(v.sw, ["true", "false"]);
      assert.equal(v.heure, "08:00");
      assert.equal(v.step, "300");
      assert.equal(v.type, "time");
      assert.equal(v.off, "Envoi automatique pas encore activé.");
      assert.equal(v.mail, 0, "plus de réglages e-mail sur l'écran");
      assert.match(v.font, /Cardo/);
      assert.deepEqual(v.nav, ["Aujourd’hui", "Demandes", "Séjours", "Stats", "Réglages*"]);
      assert.equal(await P.page.locator("text=Se déconnecter").count(), 1);
      await checks(P.page, "Réglages", REG_T, REG_X);
      assert.ok(await fits(P.page), "Réglages : sans défilement");
      await H.shot(P.page, "p9-reglages-" + w + ".png");
      if (w === 390) {
        // Heure modifiée → enregistrée (navigateur + save-reglages, seulement les clés WhatsApp).
        await P.page.fill("[data-heure]", "07:45");
        await P.page.locator("[data-heure]").dispatchEvent("change");
        await P.page.click("[data-key=recap_whatsapp_on]");
        await P.page.waitForTimeout(400);
        const local = await P.page.evaluate(() => JSON.parse(localStorage.getItem("vz.admin.reglages")));
        assert.equal(local.recap_whatsapp_heure, "07:45");
        assert.equal(local.recap_whatsapp_on, false);
        const sent = P.posts.filter((b) => b.action === "save-reglages").map((b) => b.reglages);
        assert.deepEqual(sent[sent.length - 1], { recap_whatsapp_on: false, recap_whatsapp_heure: "07:45" });
        assert.ok(sent.every((r) => !("notif_email_on" in r) && !("recap_8h_on" in r)), "les réglages e-mail ne sont jamais réécrits");
        assert.ok(P.posts.every((b) => !/trigger|whatsapp-send|send/i.test(b.action)), "aucun déclencheur ni envoi");
        // Rechargé : la valeur reste.
        await P.page.reload();
        await P.page.locator("[data-heure]").waitFor();
        assert.equal(await P.page.inputValue("[data-heure]"), "07:45");
        // Jeu de test (logique existante, locale au navigateur).
        await P.page.click("[data-jeu-test]");
        assert.equal(await P.page.evaluate(() => localStorage.getItem("vz.admin.jeu_test")), "1");
        assert.equal(await P.page.getAttribute("[data-jeu-test]", "aria-checked"), "true");
      }
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });

  test("Dépenses v2e « Du mois » à " + w + "×" + h + " : montants d'octobre repris, Saidia, total MAD, une ligne par texte", async () => {
    const P = await open(w, h, "/admin/depense.html?test=1&mois=2026-11&mode=mois");
    try {
      await P.page.locator("[data-month]").waitFor();
      await P.page.waitForFunction(() => document.querySelector("#m-nader") && document.querySelector("#m-nader").value.replace(/\s/g, "") === "3600", null, { timeout: 10000 });
      const v = await P.page.evaluate(() => ({
        mode: [...document.querySelectorAll(".mode button")].map((b) => b.textContent + (b.getAttribute("aria-pressed") === "true" ? "*" : "")),
        month: document.querySelector(".month h2").textContent,
        hint: document.querySelector(".hint").textContent,
        names: [...document.querySelectorAll(".line .name")].map((e) => [...e.children].map((c) => c.textContent.replace(/\s+/g, " ").trim()).join(" ")),
        vals: [...document.querySelectorAll(".line .amt")].map((e) => e.value.replace(/\s/g, " ")),
        dev: [...document.querySelectorAll(".line .dev")].map((d) => [...d.querySelectorAll("button")].map((b) => b.textContent + (b.getAttribute("aria-pressed") === "true" ? "*" : "")).join("|")),
        tot: [...document.querySelectorAll(".tot:not([hidden])")].map((e) => e.textContent.replace(/\s/g, " ")),
        btn: document.querySelector("[data-save-month]").textContent,
        back: document.querySelector(".back").getAttribute("href"),
      }));
      assert.deepEqual(v.mode, ["Ponctuelle", "Du mois*"]);
      assert.equal(v.month, "Novembre 2026");
      assert.equal(v.hint, "Lignes habituelles");
      assert.deepEqual(v.names, ["Fouzia", "Nadera", "Khalid", "Youssef · Ramassage des ordures", "Jardin · Frère de Khalid", "Citerne", "Saidia · Ménage d’appoint si besoin"]);
      assert.deepEqual(v.vals, ["3 000", "3 600", "3 500", "500", "300", "0", "200"]);
      assert.ok(v.dev.every((d) => d === "MAD*|€"), v.dev.join(","));
      assert.deepEqual(v.tot, ["Total MAD11 100 MAD"]);
      assert.equal(v.btn, "Enregistrer les dépenses du mois");
      assert.equal(v.back, "stats.html?vue=depenses");
      await checks(P.page, "Du mois", DEP_T, DEP_X);
      assert.deepEqual(await P.page.evaluate(() => [...document.querySelectorAll(".line .amt")].filter((e) => e.scrollWidth > e.clientWidth || parseFloat(getComputedStyle(e).fontSize) !== 18).map((e) => e.id)), [], "montants lisibles en entier, 18 px");
      if (w === 390) assert.ok(await fits(P.page), "Du mois : sans défilement à 390×844");
      await H.shot(P.page, "p9-depense-mois-" + w + ".png");
      if (w === 390) {
        // Une ligne en € : total € à part, jamais additionné.
        await P.page.click("[data-line=citerne] [data-ldev=eur]");
        await P.page.fill("#m-citerne", "25");
        assert.deepEqual((await texts(P.page, ".tot:not([hidden])")).map((t) => t.replace(/\s/g, " ")), ["Total MAD11 100 MAD", "Total €25 €"]);
        // Saidia remise à 0 : pas d'écriture ; Fouzia vidée : pas d'écriture.
        await P.page.fill("#m-saidia", "0");
        await P.page.fill("#m-fouzia", "");
        await P.page.click("[data-save-month]");
        await P.page.waitForURL(/stats\.html\?vue=depenses/, { timeout: 10000 });
        const saves = P.posts.filter((b) => b.action === "save-depense").map((b) => b.depense);
        assert.deepEqual(saves.map((d) => d.id), ["m-2026-11-nader", "m-2026-11-khalid", "m-2026-11-youssef", "m-2026-11-jardin", "m-2026-11-citerne"]);
        assert.deepEqual(saves.map((d) => [d.categorie, d.detail, d.montant_dh, d.montant_eur, d.devise_saisie, d.date]), [
          ["salaires", "Nadera", 3600, 360, "dh", "2026-11-01"], ["salaires", "Khalid", 3500, 350, "dh", "2026-11-01"],
          ["ordures", "Youssef", 500, 50, "dh", "2026-11-01"], ["jardinier", "Frère de Khalid", 300, 30, "dh", "2026-11-01"],
          ["citerne", "", 250, 25, "eur", "2026-11-01"],
        ]);
        assert.equal(P.posts.filter((b) => b.action === "delete-depense").length, 0, "rien à supprimer : novembre n'était pas enregistré");
      }
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });

  test("Dépenses v2e « Ponctuelle » à " + w + "×" + h + " : formulaire v1, trois catégories, MAD | €", async () => {
    const P = await open(w, h, "/admin/depense.html?test=1&mois=2026-11");
    try {
      await P.page.locator("[data-one]").waitFor();
      const v = await P.page.evaluate(() => ({
        mode: [...document.querySelectorAll(".mode button")].map((b) => b.textContent + (b.getAttribute("aria-pressed") === "true" ? "*" : "")),
        h1: document.querySelector("main h1").textContent,
        labels: [...document.querySelectorAll(".xp .label")].map((e) => e.textContent),
        seg: [...document.querySelectorAll(".dseg button")].map((b) => b.textContent + (b.getAttribute("aria-pressed") === "true" ? "*" : "")),
        cats: [...document.querySelectorAll(".cats button")].map((b) => b.textContent),
        date: document.querySelector(".date-face").textContent.replace(/\s/g, " "),
        btn: document.querySelector(".xp .btn").textContent,
      }));
      assert.deepEqual(v.mode, ["Ponctuelle*", "Du mois"]);
      assert.equal(v.h1, "Dépenses");
      assert.deepEqual(v.labels, ["Montant", "Catégorie", "Date", "Fournisseur", "Photo de la facture"]);
      assert.deepEqual(v.seg, ["MAD*", "€"]);
      assert.deepEqual(v.cats, ["Courses", "Fournitures", "Réparations"]);
      assert.equal(v.date, "16 nov. 2026");
      assert.equal(v.btn, "Enregistrer la dépense");
      await checks(P.page, "Ponctuelle", DEP_T, DEP_X);
      await H.shot(P.page, "p9-depense-ponctuelle-" + w + ".png");
      if (w === 390) {
        await P.page.click("[data-cat=reparations]");
        assert.equal(await P.page.locator("[name=detail]").count(), 1, "Détail seulement pour Réparations");
        await P.page.fill("[name=amount]", "850");
        await P.page.click("button[type=submit]");
        await P.page.waitForURL(/stats\.html\?vue=depenses/, { timeout: 10000 });
        const d = P.posts.filter((b) => b.action === "save-depense").map((b) => b.depense)[0];
        assert.deepEqual([d.categorie, d.montant_dh, d.montant_eur, d.devise_saisie, d.date], ["reparations", 850, 85, "dh", "2026-11-16"]);
      }
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}

test("Dépenses « Du mois » (script ancien, repli) : mois déjà enregistré repris, ligne remise à 0 supprimée, échec → Réessayer reprend où il s'est arrêté", async () => {
  // Rouvrir octobre (lien d'une écriture récurrente depuis Stats).
  // Envoi 1 = depenses-batch refusé (script ancien), envoi 3 = Nadera.
  const opts = { failAt: 3 };
  const P = await open(390, 844, "/admin/depense.html?test=1&id=m-2026-10-nader", opts);
  try {
    await P.page.locator("[data-month]").waitFor();
    await P.page.waitForFunction(() => document.querySelector("#m-saidia").value === "200", null, { timeout: 10000 });
    assert.equal(await P.page.textContent(".month h2"), "Octobre 2026");
    await P.page.fill("#m-saidia", "0");
    await P.page.click("[data-save-month]");
    await P.page.getByRole("button", { name: "Réessayer" }).waitFor({ timeout: 10000 });
    assert.match(P.page.url(), /depense\.html/, "pas de retour à Stats après un échec");
    await P.page.getByRole("button", { name: "Réessayer" }).click();
    await P.page.waitForURL(/stats\.html\?vue=depenses/, { timeout: 10000 });
    const ids = P.posts.map((b) => b.action + ":" + (b.id || (b.depense && b.depense.id)));
    assert.equal(ids.shift(), "depenses-batch:undefined", "un seul essai groupé d'abord");
    assert.deepEqual(ids, ["save-depense:m-2026-10-fouzia", "save-depense:m-2026-10-nader", "save-depense:m-2026-10-nader", "save-depense:m-2026-10-khalid", "save-depense:m-2026-10-youssef", "save-depense:m-2026-10-jardin", "delete-depense:m-2026-10-saidia"]);
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

// Pièce 10 : sans ?mois=, la page part de la vraie date du jour (29/11/2026
// ici), jamais de la date d'exemple figée de Stats (16 déc. 2026).
test("Dépenses sans mois : Ponctuelle datée du jour, « Du mois » sur le mois en cours", async () => {
  const P = await open(390, 844, "/admin/depense.html?test=1");
  try {
    await P.page.locator("[data-one]").waitFor();
    assert.equal((await P.page.textContent(".date-face")).replace(/\s/g, " "), "29 nov. 2026");
    await P.page.click("[data-mode=mois]");
    await P.page.locator("[data-month]").waitFor();
    assert.equal(await P.page.textContent(".month h2"), "Novembre 2026");
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

test("Nadera : écriture enregistrée avant le 29/11 (détail « Nader », clé nader) affichée « Nadera » dans Stats Dépenses", async () => {
  const exp = [{ id: "m-2026-11-nader", date: "2026-11-01", categorie: "salaires", detail: "Nader", montant_dh: 3500, montant_eur: 350, devise_saisie: "dh", facture_url: "" }];
  const P = await open(390, 844, "/admin/stats.html?test=1&vue=depenses", { exp });
  try {
    await P.page.locator(".eline").first().waitFor();
    assert.deepEqual(await texts(P.page, ".eline .ttl"), ["Salaires · Nadera"]);
    assert.equal(await P.page.locator(".eline").first().getAttribute("href"), "depense.html?id=m-2026-11-nader");
    assert.ok(await P.page.evaluate(() => !/\bNader\b/.test(document.body.innerText)), "plus aucun « Nader » affiché");
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});
