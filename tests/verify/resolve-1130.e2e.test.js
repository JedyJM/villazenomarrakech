// Correctif 2026-11-30 soir : paramètres réservés par Google (navigateur).
// Google répond HTTP 400 à toute requête /exec qui porte un paramètre c ou
// sid (le faux /exec de backend.js fait pareil). Sur les pages invité (dont
// /g/<code> valide et invalide), admin et accueil, AUCUNE requête vers le
// script n'utilise c ou sid (query string, corps form-urlencoded ou JSON).
// /g/<code valide> ouvre le séjour, /g/<code invalide> l'écran neutre.
// WebKit iPhone 16 et SE, /exec simulé par le vrai script (VZ_GAS_CODE).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { devices } = require("playwright");
const { startServer, browser, day, createBackend, SHOTS, ROOT } = require("./helpers");
const { realRow, RESERVED_PARAMS } = require("./backend");

const OUT = process.env.VZ_SHOTS_1130 || path.join(SHOTS, "resolve-1130");
fs.mkdirSync(OUT, { recursive: true });
const DEVICES = [["iphone16", "iPhone 16"], ["se", "iPhone SE"]];

let srv;
test.before(async () => { srv = await startServer("vercel"); });
test.after(async () => { await srv.close(); (await browser()).close(); });

function newBackend() {
  const b = createBackend({
    session: "google", realShape: true,
    stays: [realRow({ booking_id: "AUTRE3011", nom: "Paul Martin", telephone: "+33600000098", date_arrivee: day(-1), date_depart: day(4), source: "Direct", adultes: 2, bien: "Villa Zen'O", origine: "admin", lien_actif: true, direct_tarif: 900, devise: "EUR" })],
  });
  const rows = b.box.sheets["Réservations"].rows;
  rows[1][rows[0].indexOf("origine")] = "admin";
  return b;
}
function codeFor(b, id) {
  const r = JSON.parse(b.box.ctx.doPost({ postData: { contents: JSON.stringify({ action: "stay-link", token: b.GOOGLE_TOKEN, id, op: "code" }) } }).text);
  assert.equal(r.ok, true);
  return r.code;
}

// Noms de paramètres d'une requête vers le script : query string, corps
// form-urlencoded, corps JSON (clés de premier niveau).
function paramNames(req) {
  const names = [...new URL(req.url()).searchParams.keys()];
  const body = req.postData() || "";
  if (body) {
    const type = req.headers()["content-type"] || "";
    let json = null;
    try { json = JSON.parse(body); } catch (e) { json = null; }
    if (json && typeof json === "object" && !Array.isArray(json)) names.push(...Object.keys(json));
    else if (/x-www-form-urlencoded/i.test(type) || /^[^=&\s]+=/.test(body)) names.push(...new URLSearchParams(body).keys());
  }
  return names;
}

// Contexte WebKit (device) branché sur le faux /exec ; admin = session Google.
async function open(b, device, opts) {
  opts = opts || {};
  const br = await browser();
  const ctx = await br.newContext(Object.assign({}, devices[device], { locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
  const calls = [];
  const errors = [];
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(srv.origin)) return route.continue();
    if (url.startsWith("https://script.google.com/macros/")) {
      const req = route.request();
      calls.push({ page: opts.label || "", method: req.method(), names: paramNames(req) });
      return b.route(route);
    }
    if (url.startsWith("https://wa.me/")) return route.fulfill({ status: 204, body: "" });
    return route.abort();
  });
  if (opts.admin) {
    await ctx.addInitScript((t) => {
      try { sessionStorage.setItem("vz.admin", t); sessionStorage.setItem("vz.admin.email", "admin@verify.test"); localStorage.setItem("vz.admin.jeu_test", "1"); } catch (e) {}
    }, b.GOOGLE_TOKEN);
  }
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  return { ctx, page, calls, errors };
}
async function settled(page) {
  await page.waitForFunction(() => window.GuestStay && !window.GuestStay.pending() && window.GuestStay.snapshot().state !== "loading", null, { timeout: 20000 });
  await page.waitForTimeout(200);
}
async function idle(page) {
  await page.waitForLoadState("load");
  try { await page.waitForLoadState("networkidle", { timeout: 8000 }); } catch (e) { /* polling pages */ }
  await page.waitForTimeout(300);
}
function reservedIn(calls) {
  return calls.filter((c) => c.names.some((n) => RESERVED_PARAMS.includes(n))).map((c) => c.page + " " + c.method + " " + c.names.join(","));
}

const GUEST_PAGES = fs.readdirSync(path.join(ROOT, "guest")).filter((f) => f.endsWith(".html")).map((f) => "/guest/" + f)
  .concat(fs.readdirSync(path.join(ROOT, "guest", "en")).filter((f) => f.endsWith(".html")).map((f) => "/guest/en/" + f));
const ADMIN_PAGES = fs.readdirSync(path.join(ROOT, "admin")).filter((f) => f.endsWith(".html")).map((f) => "/admin/" + f);
const HOME_PAGES = ["/", "/en/"];

test("faux /exec = Google : HTTP 400 sur c / sid (query et form-urlencoded), sans CORS", async () => {
  const b = newBackend();
  const P = await open(b, "iPhone 16");
  try {
    await P.page.goto(srv.origin + "/guest/");
    const exec = "https://script.google.com/macros/s/TEST-not-a-deployment/exec";
    const out = await P.page.evaluate(async (exec) => {
      const r = {};
      async function st(url, init) { try { const res = await fetch(url, init); return res.status; } catch (e) { return "network"; } }
      r.c = await st(exec + "?action=resolve&c=zzzzzzzzzzzz");
      r.sid = await st(exec + "?action=list&sid=1");
      r.form = await st(exec, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "action=resolve&c=zzzzzzzzzzzz" });
      r.code = await (await fetch(exec + "?action=resolve&code=zzzzzzzzzzzz")).json();
      return r;
    }, exec);
    // HTTP 400 (ou erreur réseau : la page d'erreur Google n'a pas d'en-tête CORS).
    for (const k of ["c", "sid", "form"]) assert.ok(out[k] === 400 || out[k] === "network", k + " : " + out[k]);
    assert.deepEqual(out.code, { ok: false, error: "invalid_link" });
    assert.deepEqual(b.log.filter((e) => e.reserved).map((e) => e.reserved.join(",")), ["c", "sid", "c"]);
  } finally { await P.ctx.close(); }
});

for (const [slug, device] of DEVICES) {
  test("/g/<code> valide et invalide (" + device + ") : séjour / écran neutre, aucune requête c ou sid", async () => {
    const b = newBackend();
    const code = codeFor(b, b.STAY_ID);
    // Référence : lien long avec une mauvaise clé (écran neutre « lien invalide »).
    const R = await open(b, device);
    let ref;
    try {
      await R.page.goto(srv.origin + "/guest/?stay=" + b.STAY_ID + "&k=0000000000000000");
      await settled(R.page);
      ref = await R.page.evaluate(() => ({ state: window.GuestStay.snapshot().state, card: document.querySelector(".stay-card").innerHTML }));
      assert.equal(ref.state, "invalid");
    } finally { await R.ctx.close(); }

    const G = await open(b, device, { label: "/g/valide" });
    try {
      await G.page.goto(srv.origin + "/g/" + code);
      await G.page.locator(".stay-card[data-stay-ready]").waitFor({ timeout: 20000 });
      await settled(G.page);
      const v = await G.page.evaluate(() => ({ path: location.pathname + location.search + location.hash, state: window.GuestStay.snapshot().state, id: window.GuestStay.id(), title: document.querySelector(".stay-card h1").textContent.trim() }));
      assert.deepEqual(v, { path: "/guest/", state: "ok", id: b.STAY_ID, title: "Marhaba, Léa" });
      await G.page.screenshot({ path: path.join(OUT, "g-valide-" + slug + ".png") });
      assert.ok(G.calls.some((c) => c.names.includes("code")), "resolve envoyé avec code=");
      assert.deepEqual(reservedIn(G.calls), []);
      assert.deepEqual(G.errors, []);
    } finally { await G.ctx.close(); }

    const I = await open(b, device, { label: "/g/invalide" });
    try {
      await I.page.goto(srv.origin + "/g/zzzzzzzzzzzz");
      await settled(I.page);
      const v = await I.page.evaluate(() => ({ path: location.pathname + location.search + location.hash, state: window.GuestStay.snapshot().state, card: document.querySelector(".stay-card").innerHTML }));
      assert.deepEqual(v, { path: "/guest/", state: "invalid", card: ref.card }, "même écran neutre qu'un mauvais lien");
      await I.page.screenshot({ path: path.join(OUT, "g-invalide-" + slug + ".png") });
      assert.ok(I.calls.length > 0, "le code inconnu (bien formé) part bien au script");
      assert.deepEqual(reservedIn(I.calls), []);
      assert.deepEqual(I.errors, []);
    } finally { await I.ctx.close(); }
    assert.deepEqual(b.log.filter((e) => e.reserved), [], "aucune requête refusée par le faux Google");
  });
}

test("pages invité, admin et accueil : aucune requête vers le script avec c ou sid (query, form, JSON)", async () => {
  const b = newBackend();
  const all = [];
  // Invité : toutes les pages du portail, séjour ouvert (lien long).
  const G = await open(b, "iPhone 16", {});
  try {
    await G.page.goto(srv.origin + "/guest/?stay=" + b.STAY_ID + "&k=" + b.key);
    await settled(G.page);
    for (const p of GUEST_PAGES) {
      await G.page.goto(srv.origin + p);
      await idle(G.page);
    }
    all.push(...G.calls);
    assert.ok(G.calls.some((c) => c.names.includes("action")), "le portail appelle bien le script");
  } finally { await G.ctx.close(); }
  // Admin : toutes les pages (fiche séjour comprise), session Google.
  const A = await open(b, "iPhone 16", { admin: true });
  try {
    for (const p of ADMIN_PAGES) {
      await A.page.goto(srv.origin + p + (p.endsWith("/sejour.html") || p.endsWith("/modifier.html") ? "?id=" + b.STAY_ID : ""));
      await idle(A.page);
    }
    all.push(...A.calls);
    assert.ok(A.calls.some((c) => c.method === "POST"), "l'admin écrit bien au script (POST JSON)");
  } finally { await A.ctx.close(); }
  // Accueil FR / EN.
  const H = await open(b, "iPhone 16", {});
  try {
    for (const p of HOME_PAGES) { await H.page.goto(srv.origin + p); await idle(H.page); }
    all.push(...H.calls);
  } finally { await H.ctx.close(); }
  assert.ok(all.length >= 5, "requêtes observées : " + all.length);
  assert.deepEqual(reservedIn(all), []);
  assert.deepEqual(b.log.filter((e) => e.reserved), []);
});
