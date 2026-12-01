// Correctifs 2026-11-30, pièce 3 : lien invité court /g/<code> (navigateur).
// WebKit iPhone, /exec simulé par le vrai script (VZ_GAS_CODE). GitHub Pages
// (404.html) ET Vercel (vercel.json) : le code ouvre le bon séjour, l'adresse
// est nettoyée, un mauvais code = le même écran qu'un mauvais lien, l'ancien
// lien marche, message admin exact. Données fictives, rien n'est envoyé.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const { startServer, browser, phone, shot, day, createBackend } = require("./helpers");
const { realRow } = require("./backend");

const servers = {};
test.before(async () => { servers.pages = await startServer("pages"); servers.vercel = await startServer("vercel"); });
test.after(async () => { for (const s of Object.values(servers)) await s.close(); (await browser()).close(); });

const MSG = "Bonjour Léa, bienvenue à la Villa Zen'O ! Votre espace invité est prêt :\nhttps://villazenomarrakech.com/g/";

function newBackend() {
  const b = createBackend({
    session: "google", realShape: true,
    stays: [
      realRow({ booking_id: "SANSNOM01", nom: "", telephone: "+33600000099", date_arrivee: day(-1), date_depart: day(4), source: "Direct", adultes: 2, bien: "Villa Zen'O", origine: "admin", lien_actif: true, direct_tarif: 900, devise: "EUR" }),
      realRow({ booking_id: "AUTRE3011", nom: "Paul Martin", telephone: "+33600000098", date_arrivee: day(-1), date_depart: day(4), source: "Direct", adultes: 2, bien: "Villa Zen'O", origine: "admin", lien_actif: true, direct_tarif: 900, devise: "EUR" }),
    ],
  });
  // Séjour du parcours vu comme un vrai séjour (session Google, comme la pièce 6).
  const rows = b.box.sheets["Réservations"].rows;
  rows[1][rows[0].indexOf("origine")] = "admin";
  return b;
}
function codeFor(b, id, op) {
  const r = JSON.parse(b.box.ctx.doPost({ postData: { contents: JSON.stringify({ action: "stay-link", token: b.GOOGLE_TOKEN, id, op: op || "code" }) } }).text);
  assert.equal(r.ok, true);
  return r.code;
}
// Guest page state, as drawn: welcome card, stay context, address.
async function guestView(page) {
  return page.evaluate(() => {
    const snap = window.GuestStay.snapshot();
    const card = document.querySelector(".stay-card");
    return {
      url: location.pathname + location.search + location.hash,
      state: snap.state, id: snap.id, k: snap.k, pending: window.GuestStay.pending(),
      title: (card.querySelector("h1") || {}).textContent || "",
      ready: card.hasAttribute("data-stay-ready"),
      card: card.innerHTML, label: card.getAttribute("aria-label"),
      stored: localStorage.getItem("villazeno.stay") || "",
    };
  });
}
async function settled(page) {
  await page.waitForFunction(() => window.GuestStay && !window.GuestStay.pending() && window.GuestStay.snapshot().state !== "loading", null, { timeout: 20000 });
  await page.waitForTimeout(200);
}

for (const mode of ["pages", "vercel"]) {
  test("/g/<code> (" + mode + ") : ouvre le bon séjour, adresse nettoyée, code jamais journalisé", async () => {
    const srv = servers[mode];
    const b = newBackend();
    const code = codeFor(b, b.STAY_ID);
    codeFor(b, "AUTRE3011");
    const P = await phone(srv.origin, b);
    const logs = [];
    const docs = [];
    P.page.on("console", (m) => logs.push(m.text()));
    P.page.on("request", (r) => { if (r.isNavigationRequest()) docs.push({ url: r.url(), referer: r.headers().referer || "" }); });
    try {
      await P.page.goto(srv.origin + "/g/" + code);
      await P.page.locator(".stay-card[data-stay-ready]").waitFor({ timeout: 20000 });
      await settled(P.page);
      const v = await guestView(P.page);
      assert.equal(v.url, "/guest/", "plus de code dans l'adresse");
      assert.equal(v.state, "ok");
      assert.equal(v.id, b.STAY_ID);
      assert.equal(v.k, b.key, "même contexte qu'un lien ?stay=&k=");
      assert.equal(v.title.trim(), "Marhaba, Léa");
      assert.equal(v.stored, b.STAY_ID, "séjour gardé pour les autres pages");
      // Le code ne part que vers action=resolve, une seule fois ; rien d'autre ne le voit.
      const resolves = b.log.filter((e) => e.action === "resolve");
      assert.equal(resolves.length, 1);
      assert.equal(resolves[0].params.code, code, "le code part dans code= (c et sid sont réservés par Google)");
      assert.deepEqual(b.log.filter((e) => e.reserved), [], "aucune requête refusée par Google (c / sid)");
      assert.deepEqual(b.log.filter((e) => e.action === "list").map((e) => e.params.stay), [b.STAY_ID]);
      assert.equal(await P.page.evaluate((c) => JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + location.href + JSON.stringify(history.state), code).then((t) => t.includes(code)), false);
      assert.ok(!logs.join("\n").includes(code), "aucune journalisation du code");
      // Aucune page n'envoie le code en Referer (no-referrer sur /g/ et 404).
      assert.ok(docs.every((d) => !d.referer.includes(code)), JSON.stringify(docs));
      if (mode === "vercel") assert.equal(await (await fetch(srv.origin + "/g/" + code)).status, 200);
      else assert.equal(await (await fetch(srv.origin + "/g/" + code)).status, 404, "Pages : 404.html redirige");
      // Navigation interne : même séjour (contexte gardé).
      await P.page.goto(srv.origin + "/guest/demandes.html");
      await P.page.waitForFunction(() => window.GuestStay.snapshot().state === "ok", null, { timeout: 20000 });
      assert.equal(await P.page.evaluate(() => window.GuestStay.id()), b.STAY_ID);
      await shot(P.page, "p3-g-" + mode + ".png");
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });

  test("mauvais code (" + mode + ") : même écran qu'un mauvais lien ; l'ancien lien marche", async () => {
    const srv = servers[mode];
    const b = newBackend();
    const good = codeFor(b, b.STAY_ID);
    const fresh = codeFor(b, b.STAY_ID, "regenerate");
    assert.notEqual(good, fresh);
    // Référence : lien long avec une mauvaise clé.
    const R = await phone(srv.origin, b);
    let ref;
    try {
      await R.page.goto(srv.origin + "/guest/?stay=" + b.STAY_ID + "&k=0000000000000000");
      await settled(R.page);
      ref = await guestView(R.page);
      assert.equal(ref.state, "invalid");
    } finally { await R.ctx.close(); }
    // Ancien code (régénéré), code inconnu bien formé, code mal formé, séjour désactivé.
    const cases = [["ancien", good], ["inconnu", "zzzzzzzzzzzz"], ["mal formé", "abc"]];
    for (const [name, value] of cases) {
      const G = await phone(srv.origin, b);
      try {
        // Un séjour déjà ouvert sur ce téléphone : le mauvais code l'oublie, comme un mauvais lien.
        await G.page.goto(srv.origin + "/guest/?stay=" + b.STAY_ID + "&k=" + b.key);
        await settled(G.page);
        await G.page.goto(srv.origin + "/g/" + value);
        await settled(G.page);
        const v = await guestView(G.page);
        assert.equal(v.url, "/guest/", name + " : adresse nettoyée");
        assert.deepEqual([v.state, v.title, v.ready, v.card, v.label, v.stored], [ref.state, ref.title, ref.ready, ref.card, ref.label, ref.stored], name + " : même écran qu'un mauvais lien");
        if (name === "ancien") await shot(G.page, "p3-g-mauvais-" + mode + ".png");
        assert.deepEqual(G.errors, []);
      } finally { await G.ctx.close(); }
    }
    assert.equal(b.log.filter((e) => e.action === "resolve" && e.params.code === "abc").length, 0, "format refusé sans appel");
    // Séjour désactivé : le code (valide) ne l'ouvre plus.
    b.box.ctx.doPost({ postData: { contents: JSON.stringify({ action: "stay-link", token: b.GOOGLE_TOKEN, id: b.STAY_ID, op: "deactivate" }) } });
    const D = await phone(srv.origin, b);
    try {
      await D.page.goto(srv.origin + "/g/" + fresh);
      await settled(D.page);
      const v = await guestView(D.page);
      assert.deepEqual([v.url, v.state, v.card], ["/guest/", "invalid", ref.card]);
    } finally { await D.ctx.close(); }
    // Ancien lien (?stay=&k=) d'un autre séjour actif : inchangé.
    const O = await phone(srv.origin, b);
    try {
      await O.page.goto(srv.origin + "/guest/?stay=AUTRE3011&k=" + b.keyOf("AUTRE3011"));
      await O.page.locator(".stay-card[data-stay-ready]").waitFor({ timeout: 20000 });
      assert.equal((await O.page.locator(".stay-card h1").textContent()).trim(), "Marhaba, Paul");
      assert.match(await O.page.evaluate(() => location.search), /stay=AUTRE3011&k=/, "ancien lien non réécrit");
    } finally { await O.ctx.close(); }
  });
}

test("réseau coupé pendant la résolution : erreur avec reprise, puis le séjour s'ouvre", async () => {
  const srv = servers.pages;
  const b = newBackend();
  const code = codeFor(b, b.STAY_ID);
  b.fault("resolve", { abort: true, sticky: true });
  const P = await phone(srv.origin, b);
  try {
    await P.page.goto(srv.origin + "/g/" + code);
    await P.page.waitForFunction(() => window.GuestStay.snapshot().state === "error", null, { timeout: 30000 });
    assert.equal(await P.page.evaluate(() => window.GuestStay.pending()), true, "code gardé pour réessayer");
    b.faults.length = 0;
    await P.page.evaluate(() => window.GuestStay.load({ force: true }));
    await P.page.locator(".stay-card[data-stay-ready]").waitFor({ timeout: 20000 });
    const v = await guestView(P.page);
    assert.deepEqual([v.url, v.id, v.state], ["/guest/", b.STAY_ID, "ok"]);
  } finally { await P.ctx.close(); }
});

// Admin (session Google) : wa.me capturé, presse-papiers simulé.
async function admin(b, srv) {
  const br = await browser();
  const ctx = await br.newContext(Object.assign({}, devices["iPhone 15"], { locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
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
    try { navigator.clipboard.writeText = (x) => { window.__copied = x; return Promise.resolve(); }; } catch (e) {}
  }, b.GOOGLE_TOKEN);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page, wa, errors };
}
async function fiche(A, srv, id) {
  await A.page.goto(srv.origin + "/admin/sejour.html?id=" + id);
  await A.page.locator("[data-wa][href]").waitFor({ timeout: 20000 });
  const text = new URL(await A.page.locator("[data-wa]").getAttribute("href")).searchParams.get("text");
  await A.page.click("[data-copy]");
  await A.page.locator("[data-copy].is-copied").waitFor({ timeout: 3000 });
  return { text, copied: await A.page.evaluate(() => window.__copied) };
}

test("admin : message exact avec le lien court (retour à la ligne), Copier = le lien seul, le lien ouvre le bon séjour", async () => {
  const srv = servers.vercel;
  const b = newBackend();
  const A = await admin(b, srv);
  try {
    const f = await fiche(A, srv, b.STAY_ID);
    const code = b.stayRow(b.STAY_ID).lien_code;
    assert.match(code, /^[0-9abcdefghjkmnpqrstvwxyz]{12}$/, "code créé à la demande par l'admin");
    assert.equal(f.text, MSG + code);
    assert.equal(f.text.split("\n")[1], "https://villazenomarrakech.com/g/" + code, "lien seul sur sa ligne");
    assert.equal(f.copied, "https://villazenomarrakech.com/g/" + code, "Copier : le lien seul, pas le message");
    assert.deepEqual(A.wa, [], "rien envoyé");
    await shot(A.page, "p3-admin-fiche.png");
    // Réouverture : le même code (pas de nouveau code à chaque ouverture).
    const again = await fiche(A, srv, b.STAY_ID);
    assert.equal(again.text, MSG + code);
    assert.equal(b.stayRow(b.STAY_ID).lien_code, code);
    // Sans nom : « Bonjour, bienvenue… ».
    const n = await fiche(A, srv, "SANSNOM01");
    assert.equal(n.text, "Bonjour, bienvenue à la Villa Zen'O ! Votre espace invité est prêt :\nhttps://villazenomarrakech.com/g/" + b.stayRow("SANSNOM01").lien_code);
    assert.deepEqual(A.errors, []);
  } finally { await A.ctx.close(); }
  // Le lien copié, ouvert par l'invité (chemin /g/ du site local).
  const P = await phone(srv.origin, b);
  try {
    await P.page.goto(srv.origin + "/g/" + b.stayRow(b.STAY_ID).lien_code);
    await P.page.locator(".stay-card[data-stay-ready]").waitFor({ timeout: 20000 });
    assert.equal((await P.page.locator(".stay-card h1").textContent()).trim(), "Marhaba, Léa");
  } finally { await P.ctx.close(); }
});

test("admin + ancien script (codes inconnus) : retombe sur le lien long, sans erreur", async () => {
  const srv = servers.vercel;
  const b = newBackend();
  // Script v22 : stay-link op inconnue → { ok: false }.
  b.fault((p) => p.action === "stay-link" && p.op === "code", { json: { ok: false }, sticky: true });
  const A = await admin(b, srv);
  try {
    const f = await fiche(A, srv, b.STAY_ID);
    assert.equal(f.text, "Bonjour Léa, bienvenue à la Villa Zen'O ! Votre espace invité est prêt :\nhttps://villazenomarrakech.com/guest/?stay=" + b.STAY_ID + "&k=" + b.key);
    assert.equal(f.copied, "https://villazenomarrakech.com/guest/?stay=" + b.STAY_ID + "&k=" + b.key, "Copier : le lien seul");
    assert.equal(await A.page.locator("[data-link-error]").textContent(), "", "aucune erreur affichée");
    assert.deepEqual(A.errors, []);
  } finally { await A.ctx.close(); }
});
