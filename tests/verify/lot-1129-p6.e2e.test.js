// Lot 2026-11-29, pièce 6 : Fiche séjour v2, Modifier la réservation v1,
// Nouvelle réservation resa-A-ajuste (admin). WebKit (iPhone), /exec simulé
// par le script de test (Code.gs staging dans le banc local, données
// fictives). Rien n'est envoyé : « Envoyer le lien » est un lien wa.me.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const { startServer, browser, shot, day, setField, createBackend } = require("./helpers");
const { realRow } = require("./backend");

let srv;
test.before(async () => { srv = await startServer("vercel"); });
test.after(async () => { if (srv) await srv.close(); (await browser()).close(); });

function newBackend() {
  const b = createBackend({
    session: "google", realShape: true,
    stays: [realRow({ booking_id: "NOTEL00001", nom: "Sans Téléphone", telephone: "", date_arrivee: day(10), date_depart: day(14), source: "Booking.com", adultes: 2, enfants: 0, bien: "Villa Zen'O", origine: "gmail", lien_actif: true, booking_montant: 800, booking_net: 700, devise: "EUR" })],
  });
  const rows = b.box.sheets["Réservations"].rows;
  rows[1][rows[0].indexOf("origine")] = "admin";
  rows[1][rows[0].indexOf("airbnb_frais_service")] = 155; // 1 000 − 155 = 845 (Vous gagnez)
  return b;
}
// Admin (session Google, jeu de test) at a given viewport; wa.me links are
// captured, never opened; any other request outside localhost is aborted.
async function admin(b, w, h) {
  const br = await browser();
  const ctx = await br.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
  const wa = [];
  const errors = [];
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(srv.origin)) return route.continue();
    if (url.startsWith("https://script.google.com/macros/")) return b.route(route);
    if (url.startsWith("https://wa.me/")) { wa.push(url); return route.fulfill({ status: 204, body: "" }); }
    return route.abort();
  });
  await ctx.addInitScript((t) => { try { sessionStorage.setItem("vz.admin", t); sessionStorage.setItem("vz.admin.email", "admin@verify.test"); localStorage.setItem("vz.admin.jeu_test", "1"); } catch (e) {} }, b.GOOGLE_TOKEN);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page, wa, errors };
}
async function go(page, path, ready) {
  await page.goto(srv.origin + path);
  await page.evaluate(() => document.fonts.ready);
  await page.locator(ready).first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(150);
}
// Every visible text on ONE line, never cut, ≥ 12 px, no ellipsis (admin rule).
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
function smallTargets(sel) {
  const out = [];
  document.querySelectorAll(sel).forEach((el) => {
    if (!el.getClientRects().length) return;
    const r = el.getBoundingClientRect();
    if (r.height < 43.5 || r.width < 43.5) out.push((el.textContent.trim() || el.getAttribute("aria-label")) + " " + Math.round(r.width) + "×" + Math.round(r.height));
  });
  return out;
}
const FICHE_TEXTS = "main h1, main .back span, .fwho h2, .fsrc, .fdates > span, .fdates small, .fpax, .forig, .flbl, .fnet strong, .fnet span, .fpaid .t, .fpaid .v, .fbtn, .fbtn2, .bottom-nav a > span:last-child";
const FORM_TEXTS = "main h1, main .back span, .field small, .field .val, .nights, .pills button, .guests .edit, .gbox .lbl em, .okc, .rcard-h h2, .rcard-h small, .ln .lbl, .ln strong, .ln .eu, .hint, .xr .nm, .ms > *, .tgw span, .btn-save, .acts-ctx, .acts-row button, .bottom-nav a > span:last-child";

for (const [w, h] of [[390, 844], [375, 667]]) {
  test("Fiche séjour v2 à " + w + "×" + h + " : maquette, sans défilement, Envoyer le lien (wa.me) + Copier + Modifier, plus de Prolonger / Désactiver", async () => {
    const b = newBackend();
    const A = await admin(b, w, h);
    try {
      await go(A.page, "/admin/sejour.html?id=" + b.STAY_ID, "[data-wa][href]");
      const v = await A.page.evaluate((sel) => {
        const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
        return {
          h1: document.querySelector("main h1").textContent,
          header: !!document.querySelector(".site-header"),
          name: document.querySelector(".fwho h2").textContent,
          src: document.querySelector(".fsrc").textContent,
          pax: document.querySelector(".fpax").textContent,
          net: document.querySelector("[data-net]").textContent, paid: document.querySelector("[data-paid]").textContent,
          lbl: document.querySelector(".flbl").textContent,
          main: document.querySelector("[data-encaisser]").textContent, mainHref: document.querySelector("[data-encaisser]").getAttribute("href"),
          wa: document.querySelector("[data-wa]").getAttribute("href"), target: document.querySelector("[data-wa]").getAttribute("target"), rel: document.querySelector("[data-wa]").getAttribute("rel"),
          edit: document.querySelector("[data-edit-link]").getAttribute("href"),
          copy: document.querySelector("[data-copy]").getAttribute("aria-label"),
          sizes: [box("[data-wa]"), box("[data-copy]"), box("[data-edit-link]"), box("[data-encaisser]")],
          old: document.querySelectorAll("[data-prolong], [data-stop], [data-cancel], .link-url, [data-email-link]").length,
          scroll: document.documentElement.scrollHeight - window.innerHeight,
          hscroll: document.documentElement.scrollWidth - window.innerWidth,
          lines: (0, eval)("(" + sel.fn + ")")(sel.texts),
        };
      }, { fn: oneLine.toString(), texts: FICHE_TEXTS });
      assert.equal(v.h1, "Fiche séjour");
      assert.equal(v.header, false);
      assert.equal(v.name, "Léa Bernard");
      assert.equal(v.src, "Airbnb");
      assert.equal(v.pax, "2 adultes · 0 enfant · 0 bébé");
      assert.equal(v.lbl, "Prix net");
      assert.deepEqual([v.net, v.paid.replace(/ /g, " ")], ["845", "1 200 €"], "net = Vous gagnez, payé = total voyageur");
      assert.equal(v.main, "À régler à la villa");
      assert.equal(v.mainHref, "encaissement.html?sejour=" + b.STAY_ID);
      const text = new URL(v.wa).searchParams.get("text");
      assert.match(v.wa, /^https:\/\/wa\.me\/33600000000\?text=/);
      // Lien court /g/<code> et message du 30/11 (lien seul sur sa ligne).
      const code = b.stayRow(b.STAY_ID).lien_code;
      assert.match(code, /^[0-9abcdefghjkmnpqrstvwxyz]{12}$/);
      assert.equal(text, "Bonjour Léa, bienvenue à la Villa Zen'O ! Votre espace invité est prêt :\nhttps://villazenomarrakech.com/g/" + code);
      assert.deepEqual([v.target, v.rel], ["_blank", "noopener"]);
      assert.equal(v.edit, "modifier.html?id=" + b.STAY_ID);
      assert.equal(v.copy, "Copier le lien");
      assert.equal(v.sizes[1][0], 44); assert.equal(v.sizes[1][1], 44);
      assert.equal(v.sizes[0][0], v.sizes[2][0], "Envoyer et Modifier de même largeur");
      assert.deepEqual([v.sizes[0][1], v.sizes[2][1], v.sizes[3][1]], [44, 44, 48]);
      assert.equal(v.old, 0, "Prolonger / Désactiver / Annuler / lien affiché / e-mail retirés de la fiche");
      assert.ok(v.scroll <= 0, "fiche sans défilement (" + v.scroll + " px)");
      assert.ok(v.hscroll <= 0);
      assert.deepEqual(v.lines, []);
      // Copier : le lien court seul (jamais le message, 30/11 soir) ; coche palmeraie + « Copié » annoncé, puis retour au picto.
      await A.page.evaluate(() => { navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; });
      await A.page.click("[data-copy]");
      await A.page.locator("[data-copy].is-copied").waitFor({ timeout: 3000 });
      assert.equal(await A.page.locator("[data-copy-live]").textContent(), "Copié");
      assert.equal(await A.page.evaluate(() => window.__copied), "https://villazenomarrakech.com/g/" + code);
      await A.page.waitForFunction(() => !document.querySelector("[data-copy]").classList.contains("is-copied"), null, { timeout: 4000 });
      await shot(A.page, "p6-fiche-" + w + ".png");
      assert.deepEqual(A.wa, [], "rien n'est ouvert ni envoyé tant qu'on n'appuie pas");
      assert.deepEqual(A.errors, []);
    } finally { await A.ctx.close(); }
  });
}

test("Fiche v2 sans téléphone : pas d'« Envoyer le lien », Copier reste seul ; Modifier ouvre la page préremplie", async () => {
  const b = newBackend();
  const A = await admin(b, 390, 844);
  try {
    await go(A.page, "/admin/sejour.html?id=NOTEL00001", "[data-copy]:not([disabled])");
    assert.equal(await A.page.locator("[data-wa]").count(), 0);
    assert.equal(await A.page.locator(".fpax").textContent(), "2 adultes · 0 enfant · 0 bébé");
    assert.equal(await A.page.locator(".forig").textContent(), "Importée de Gmail");
    await A.page.click("[data-edit-link]");
    await A.page.waitForURL(/modifier\.html\?id=NOTEL00001/);
    await A.page.locator("[name='nom']").waitFor();
    assert.equal(await A.page.locator("[name='nom']").inputValue(), "Sans Téléphone");
    assert.equal(await A.page.locator("[data-back]").getAttribute("href"), "sejour.html?id=NOTEL00001", "le retour revient à la fiche");
  } finally { await A.ctx.close(); }
});

for (const [w, h] of [[390, 844], [375, 667]]) {
  test("Modifier la réservation v1 à " + w + "×" + h + " : préremplie, une ligne par texte, 3 boutons du bas exactement de même taille (44 px)", async () => {
    const b = newBackend();
    const A = await admin(b, w, h);
    try {
      await go(A.page, "/admin/modifier.html?id=" + b.STAY_ID, "[data-acts]:not([hidden])");
      const v = await A.page.evaluate((sel) => {
        const rects = [...document.querySelectorAll(".acts-row button")].map((el) => { const r = el.getBoundingClientRect(); return [el.textContent, r.width, r.height]; });
        return {
          h1: document.querySelector("main h1").textContent,
          nom: document.querySelector("[name='nom']").value, arr: document.querySelector("[name='arrival']").value,
          faces: [...document.querySelectorAll(".field .val[data-face]")].map((e) => e.textContent),
          src: document.querySelector("[data-source][aria-pressed='true']").textContent,
          guests: document.querySelector("[data-guests-text]").textContent,
          room: document.querySelector("[name='room']").value,
          ctx: document.querySelector("[data-link-ctx]").textContent,
          rates: [document.querySelector("[name='poolRate']").value, document.querySelector("[name='jacuzziRate']").value],
          biens: document.querySelectorAll("[data-bien]").length,
          rects,
          hscroll: document.documentElement.scrollWidth - window.innerWidth,
          lines: (0, eval)("(" + sel.fn + ")")(sel.texts),
          small: (0, eval)("(" + sel.tg + ")")(".stepper button, .tgw, .ms, .btn-save, .acts-row button, .field, main .back"),
        };
      }, { fn: oneLine.toString(), tg: smallTargets.toString(), texts: FORM_TEXTS });
      assert.equal(v.h1, "Modifier la réservation");
      assert.equal(v.nom, "Léa Bernard");
      assert.equal(v.arr, day(-1));
      assert.equal(v.faces.length, 2, "dates seulement : cases Arrivée à / Départ à retirées");
      assert.equal(v.src, "Airbnb");
      assert.equal(v.guests, "2 adultes · 0 enfant");
      assert.equal(v.room.replace(/ /g, " "), "1 000,00");
      assert.deepEqual(v.rates, ["60", "35"], "tarif piscine du séjour (60) ; jacuzzi par défaut 35 €/j");
      assert.match(v.ctx, /^Lien du portail · Actif jusqu’au \d{1,2} [a-zéû.]+ \d{4}$/);
      assert.equal(v.biens, 0, "pas de choix du bien sur Modifier");
      assert.deepEqual(v.rects.map((r) => r[0]), ["Prolonger", "Désactiver", "Annuler le séjour"]);
      // Jedy 29/11 14 h 46 : exactement la même taille.
      for (const r of v.rects) {
        assert.ok(Math.abs(r[1] - v.rects[0][1]) < 0.01, "même largeur : " + JSON.stringify(v.rects));
        assert.equal(r[2], 44, "hauteur 44 px : " + JSON.stringify(v.rects));
      }
      assert.ok(v.hscroll <= 0);
      assert.deepEqual(v.lines, []);
      assert.deepEqual(v.small, []);
      // Voyageurs ouvert : textes et cibles aussi.
      await A.page.click("[data-guests-toggle]");
      const open = await A.page.evaluate((sel) => (0, eval)("(" + sel.fn + ")")(sel.texts), { fn: oneLine.toString(), texts: ".gbox .lbl em, .okc" });
      assert.deepEqual(open, []);
      await A.page.click("[data-cancel]");
      await A.page.locator(".cs-sheet").waitFor();
      const sheet = await A.page.evaluate((sel) => ({
        t: document.querySelector("#cs-t").textContent,
        p: document.querySelector("[data-cancel-text]").textContent.replace(/ /g, " "),
        lines: (0, eval)("(" + sel.fn + ")")(".cs-sheet h2, .cs-btns button"),
        covers: (() => { const s = document.querySelector(".cs-sheet").getBoundingClientRect(); return Math.round(s.bottom) === window.innerHeight; })(),
      }), { fn: oneLine.toString() });
      assert.equal(sheet.t, "Annuler le séjour ?");
      assert.match(sheet.p, /^Le séjour de Léa Bernard \(\d{1,2}( [a-zéû.]+)? – \d{1,2} [a-zéû.]+ \d{4}\) sera marqué annulé\. Le lien du portail sera désactivé\.$/);
      assert.deepEqual(sheet.lines, []);
      assert.equal(sheet.covers, true, "feuille collée au bas, barre couverte");
      await shot(A.page, "p6-modifier-annuler-" + w + ".png");
      assert.deepEqual(A.errors, []);
    } finally { await A.ctx.close(); }
  });
}

test("Modifier : Prolonger (+7 jours au lien, réactivé, dates inchangées) et Désactiver, sans confirmation, attendus", async () => {
  const b = newBackend();
  const A = await admin(b, 390, 844);
  try {
    await go(A.page, "/admin/modifier.html?id=" + b.STAY_ID, "[data-acts]:not([hidden])");
    const dep = b.stayRow(b.STAY_ID).date_depart;
    await A.page.click("[data-stop]");
    await A.page.waitForFunction(() => document.querySelector("[data-link-ctx]").textContent === "Lien du portail · Désactivé", null, { timeout: 10000 });
    assert.equal(b.stayRow(b.STAY_ID).lien_actif, false);
    await A.page.click("[data-prolong]");
    await A.page.waitForFunction(() => /Actif jusqu’au/.test(document.querySelector("[data-link-ctx]").textContent), null, { timeout: 10000 });
    const row = b.stayRow(b.STAY_ID);
    assert.equal(row.lien_actif, true);
    assert.equal(row.date_depart, dep, "dates du séjour inchangées");
    assert.ok(row.lien_expire_le >= day(7), "lien prolongé : " + row.lien_expire_le);
    assert.deepEqual(b.log.filter((e) => e.action === "stay-link").map((e) => e.params.op), ["deactivate", "prolong"]);
  } finally { await A.ctx.close(); }
});

test("Modifier : Annuler le séjour → confirmation en feuille du bas ; Retour ne fait rien ; confirmé = statut annulée + lien coupé, retour Séjours", async () => {
  const b = newBackend();
  const A = await admin(b, 390, 844);
  try {
    await go(A.page, "/admin/modifier.html?id=" + b.STAY_ID, "[data-acts]:not([hidden])");
    await A.page.click("[data-cancel]");
    await A.page.click(".cs-ghost");
    assert.equal(await A.page.locator("[data-cancel-sheet]").isHidden(), true);
    assert.equal(b.log.filter((e) => e.action === "stay-link").length, 0, "Retour : rien d'envoyé");
    // Échec réseau : message dans la feuille, rien de changé.
    b.fault("stay-link", { status: 500 });
    await A.page.click("[data-cancel]");
    await A.page.click("[data-cancel-go]");
    await A.page.locator("[data-cancel-error] [data-retry]").waitFor({ timeout: 10000 });
    assert.notEqual(b.stayRow(b.STAY_ID).statut, "annulée");
    await A.page.click("[data-cancel-go]");
    await A.page.waitForURL(/sejours\.html$/, { timeout: 10000 });
    const row = b.stayRow(b.STAY_ID);
    assert.deepEqual([row.statut, row.lien_actif], ["annulée", false]);
    assert.ok(row.nom && row.date_arrivee, "la ligne est gardée");
    // Le séjour annulé n'est plus proposé : fiche introuvable.
    await go(A.page, "/admin/sejour.html?id=" + b.STAY_ID, ".empty");
    assert.match(await A.page.locator(".empty").textContent(), /introuvable/);
    assert.deepEqual(A.wa, []);
  } finally { await A.ctx.close(); }
});

for (const [w, h] of [[390, 844], [375, 667]]) {
  test("Nouvelle réservation à " + w + "×" + h + " : resa-A-ajuste, choix du bien, sans heures, une ligne par texte, cibles 44 px", async () => {
    const b = newBackend();
    const A = await admin(b, w, h);
    try {
      await go(A.page, "/admin/nouveau.html", "[data-source]");
      const v = await A.page.evaluate((sel) => ({
        h1: document.querySelector("main h1").textContent,
        biens: [...document.querySelectorAll("[data-bien]")].map((e) => e.textContent + (e.getAttribute("aria-pressed") === "true" ? "*" : "")),
        sources: [...document.querySelectorAll("[data-source]")].map((e) => e.textContent),
        cols: getComputedStyle(document.querySelector("[data-sources]")).gridTemplateColumns.split(" ").length,
        pillH: Math.round(document.querySelector("[data-source]").getBoundingClientRect().height),
        guests: document.querySelector("[data-guests-text]").textContent,
        rates: [document.querySelector("[name='poolRate']").value, document.querySelector("[name='jacuzziRate']").value],
        times: document.querySelectorAll("[data-face$='Time'], [name$='Time']").length,
        acts: document.querySelectorAll("[data-acts]").length,
        hscroll: document.documentElement.scrollWidth - window.innerWidth,
        lines: (0, eval)("(" + sel.fn + ")")(sel.texts),
        small: (0, eval)("(" + sel.tg + ")")(".stepper button, .tgw, .ms, .btn-save, .field, main .back"),
      }), { fn: oneLine.toString(), tg: smallTargets.toString(), texts: FORM_TEXTS });
      assert.equal(v.h1, "Nouvelle réservation");
      assert.deepEqual(v.biens, ["Villa Zen’O*", "M avenue", "Villa la tour"]);
      assert.deepEqual(v.sources, ["Airbnb", "Booking.com", "Direct", "Villanovo", "Marrakech Best Of", "Autre agence"]);
      assert.equal(v.cols, 3);
      assert.equal(v.pillH, 34, "cases de 34 px (zone tactile 44 px par ::after)");
      assert.equal(v.guests, "2 adultes · 0 enfant");
      assert.deepEqual(v.rates, ["60", "35"]);
      assert.equal(v.times, 0, "cases Arrivée à / Départ à retirées");
      assert.equal(v.acts, 0);
      assert.ok(v.hscroll <= 0);
      assert.deepEqual(v.lines, []);
      assert.deepEqual(v.small, []);
      for (const s of ["Booking", "Direct"]) {
        await A.page.click("[data-source='" + s + "']");
        const l = await A.page.evaluate((sel) => (0, eval)("(" + sel.fn + ")")(sel.texts), { fn: oneLine.toString(), texts: ".rcard-h h2, .ln .lbl, .ln strong, .ln .eu, .hint, .modes button" });
        assert.deepEqual(l, [], s);
      }
      await A.page.click("[data-bien='Villa la tour']");
      assert.deepEqual(await A.page.locator(".ln .eu").allTextContents(), ["MAD", "MAD", "MAD"], "Villa la tour en MAD");
      assert.equal(await A.page.locator("[name='nom']").isHidden(), true, "autres biens : ni nom ni téléphone (stats seulement)");
      assert.equal(await A.page.locator(".xl").isHidden(), true);
      await shot(A.page, "p6-nouveau-tour-" + w + ".png");
      assert.deepEqual(A.errors, []);
    } finally { await A.ctx.close(); }
  });
}

test("Nouvelle réservation Villa Zen'O : voyageurs (3 compteurs), petit-déjeuner offert, piscine Prix modifié, jacuzzi Offert → Sheet (heures vides)", async () => {
  const b = newBackend();
  const A = await admin(b, 390, 844);
  try {
    await go(A.page, "/admin/nouveau.html", "[data-source]");
    await A.page.fill("[name='nom']", "Exemple Création");
    await A.page.fill("[name='telephone']", "+33 6 00 00 00 41");
    await setField(A.page, "[name='arrival']", day(40));
    await setField(A.page, "[name='departure']", day(45));
    assert.equal(await A.page.locator("[data-nights]").textContent(), "5nuits");
    await A.page.click("[data-guests-toggle]");
    await A.page.click("[data-step='kids4to11'][data-dir='1']");
    await A.page.click("[data-step='kidsUnder4'][data-dir='1']");
    await A.page.click("[data-guests-ok]");
    assert.equal(await A.page.locator("[data-guests-text]").textContent(), "2 adultes · 1 enfant · 1 bébé");
    await A.page.fill("[name='room']", "2450");
    await A.page.click("[data-breakfast]");
    assert.equal(await A.page.locator("[data-breakfast]").getAttribute("aria-checked"), "true");
    await A.page.click("[data-step='poolDays'][data-dir='1']");
    await A.page.click("[data-step='poolDays'][data-dir='1']");
    await A.page.fill("[name='poolRate']", "70");
    await A.page.click("[data-offer='jacuzzi']");
    assert.equal(await A.page.locator("[data-offer='jacuzzi']").getAttribute("aria-pressed"), "true");
    assert.equal(await A.page.locator("[data-jacuzzi-days]").textContent(), "5", "offert : jours = nuits");
    assert.equal(await A.page.locator("[name='jacuzziRate']").isDisabled(), true, "offert : tarif non saisi");
    await A.page.fill("[name='notes']", "Note d'exemple");
    await A.page.click("[data-save]");
    await A.page.locator(".form-ok").waitFor({ timeout: 20000 });
    await A.page.waitForURL(/sejour\.html\?id=/, { timeout: 20000 });
    const id = new URL(A.page.url()).searchParams.get("id");
    const r = b.stayRow(id);
    assert.deepEqual(
      [r.nom, r.adultes, r.enfants_4_11, r.enfants_moins_4, r.offert_petit_dejeuner, r.chauffage_piscine_jours, r.chauffage_piscine_tarif_eur, r.chauffage_piscine_offert, r.chauffage_jacuzzi_jours, r.chauffage_jacuzzi_tarif_eur, r.chauffage_jacuzzi_offert, r.heure_arrivee || "", r.heure_depart || "", r.notes, r.airbnb_frais_chambre, r.bien],
      ["Exemple Création", 2, 1, 1, true, 2, 70, false, 5, 0, true, "", "", "Note d'exemple", 2450, "Villa Zen'O"]);
    // Modifier : relu, prérempli.
    await go(A.page, "/admin/modifier.html?id=" + id, "[data-acts]:not([hidden])");
    assert.equal(await A.page.locator("[data-offer='jacuzzi']").getAttribute("aria-pressed"), "true");
    assert.equal(await A.page.locator("[data-breakfast]").getAttribute("aria-checked"), "true");
  } finally { await A.ctx.close(); }
});

test("Nouvelle réservation M avenue : ligne stats « autres biens » (save-other-stay), rien dans Réservations, retour Séjours", async () => {
  const b = newBackend();
  const A = await admin(b, 390, 844);
  try {
    await go(A.page, "/admin/nouveau.html", "[data-source]");
    await A.page.click("[data-bien='M avenue']");
    await setField(A.page, "[name='arrival']", day(50));
    await setField(A.page, "[name='departure']", day(53));
    await A.page.click("[data-source='Booking']");
    await A.page.fill("[name='total']", "300");
    await A.page.fill("[name='commission']", "45");
    await A.page.fill("[name='bank']", "6");
    const before = b.box.sheets["Réservations"].rows.length;
    await A.page.click("[data-save]");
    await A.page.waitForURL(/sejours\.html$/, { timeout: 20000 });
    assert.equal(b.box.sheets["Réservations"].rows.length, before);
    const rows = b.box.sheets["Réservations autres biens"].rows;
    const o = Object.fromEntries(rows[0].map((h, i) => [h, rows[1][i]]));
    assert.deepEqual([o.bien, o.source, o.nuits, o.voyageurs, o.brut, o.frais, o.net, o.devise, o.portail], ["M avenue", "Booking", 3, 2, 300, 51, 249, "EUR", "non"]);
    assert.deepEqual(b.log.filter((e) => /save/.test(e.action)).map((e) => e.action), ["save-other-stay"]);
  } finally { await A.ctx.close(); }
});

test("ancienne adresse nouveau.html?id= → page Modifier la réservation", async () => {
  const b = newBackend();
  const A = await admin(b, 390, 844);
  try {
    await A.page.goto(srv.origin + "/admin/nouveau.html?id=" + b.STAY_ID);
    await A.page.waitForURL(/modifier\.html\?id=/);
    await A.page.locator("[data-acts]:not([hidden])").waitFor({ timeout: 20000 });
  } finally { await A.ctx.close(); }
});
