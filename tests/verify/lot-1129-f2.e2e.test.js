// Tour de corrections 29/11 20:26, pièce F2 : Nouvelle réservation et
// Modifier la réservation. Cases « Arrivée à / Départ à » retirées ; clavier
// iPhone sur les prix (piscine, jacuzzi, notes) : le champ actif et sa ligne
// (« Offert ») restent visibles au-dessus du clavier, barre du bas masquée
// pendant la saisie, mise en page intacte après fermeture.
// WebKit (iPhone), /exec simulé, données fictives. Le clavier est simulé par
// la réduction de la fenêtre visible (visualViewport resize).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const { startServer, browser, shot, day, createBackend } = require("./helpers");
const { realRow } = require("./backend");

let srv;
test.before(async () => { srv = await startServer("vercel"); });
test.after(async () => { if (srv) await srv.close(); (await browser()).close(); });

const SIZES = [[390, 844, 336], [375, 667, 260], [393, 659, 336]]; // largeur, hauteur, clavier décimal + barre de remplissage

function newBackend() {
  const b = createBackend({
    session: "google", realShape: true,
    stays: [realRow({ booking_id: "NOTEL00001", nom: "Sans Téléphone", telephone: "", date_arrivee: day(10), date_depart: day(14), source: "Booking.com", adultes: 2, enfants: 0, bien: "Villa Zen'O", origine: "gmail", lien_actif: true, booking_montant: 800, booking_net: 700, devise: "EUR" })],
  });
  const rows = b.box.sheets["Réservations"].rows;
  rows[1][rows[0].indexOf("origine")] = "admin";
  return b;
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
async function go(page, path, ready) {
  await page.goto(srv.origin + path);
  await page.evaluate(() => document.fonts.ready);
  await page.locator(ready).first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(150);
}
// Rows of the active field: its line (.xr / .field / note) must sit inside the
// visible window, nothing fixed (bottom nav) on top of it.
function visibility(sel) {
  const el = document.querySelector(sel);
  const row = el.closest(".xr, .ln, .field") || el;
  const vv = window.visualViewport;
  const top = vv ? vv.offsetTop : 0;
  const bottom = top + (vv ? vv.height : window.innerHeight);
  const r = row.getBoundingClientRect();
  const offer = row.querySelector("[data-offer]");
  const o = offer ? offer.getBoundingClientRect() : r;
  const nav = document.querySelector(".bottom-nav");
  const navShown = !!nav && getComputedStyle(nav).display !== "none" && nav.getBoundingClientRect().top < bottom;
  return { active: document.activeElement === el, top: r.top - top, bottom: bottom - r.bottom, offerBottom: bottom - o.bottom, navShown, fs: parseFloat(getComputedStyle(el).fontSize) };
}
function layout() {
  const nav = document.querySelector(".bottom-nav");
  return {
    sh: document.documentElement.scrollHeight,
    pad: getComputedStyle(document.body).paddingBottom,
    nav: nav ? getComputedStyle(nav).display : "",
    save: Math.round(document.querySelector("[data-save]").getBoundingClientRect().height),
    hscroll: document.documentElement.scrollWidth - window.innerWidth,
  };
}

const PAGES = [
  ["nouveau", "/admin/nouveau.html", "[data-source]"],
  ["modifier", (b) => "/admin/modifier.html?id=" + b.STAY_ID, "[data-acts]:not([hidden])"],
];

for (const [name, path, ready] of PAGES) {
  for (const [w, h, kb] of SIZES) {
    test(name + " à " + w + "×" + h + " : sans heures d'arrivée / départ, clavier sur Piscine, Jacuzzi et Notes sans rien cacher", async () => {
      const b = newBackend();
      const A = await admin(b, w, h);
      try {
        await go(A.page, typeof path === "function" ? path(b) : path, ready);
        await shot(A.page, "f2-" + name + "-haut-" + w + "x" + h + ".png");
        const times = await A.page.locator("[name='arrivalTime'], [name='departureTime'], [data-face$='Time']").count();
        const before = await A.page.evaluate(layout);

        for (const sel of ["[name='poolRate']", "[name='jacuzziRate']", "[name='notes']"]) {
          await A.page.evaluate(() => window.scrollTo(0, 0));
          await A.page.focus(sel);
          await A.page.setViewportSize({ width: w, height: h - kb }); // clavier ouvert
          await A.page.waitForTimeout(450);
          if (sel === "[name='poolRate']") await shot(A.page, "f2-" + name + "-clavier-" + w + "x" + h + ".png");
          const v = await A.page.evaluate(visibility, sel);
          await A.page.evaluate(() => document.activeElement && document.activeElement.blur());
          await A.page.setViewportSize({ width: w, height: h }); // clavier fermé
          await A.page.waitForTimeout(350);
          assert.ok(v.active, sel + " garde le focus");
          assert.ok(v.top >= 0, sel + " : ligne coupée en haut (" + v.top + ")");
          assert.ok(v.bottom >= 8, sel + " : ligne derrière le clavier (" + v.bottom + " px)");
          assert.ok(v.offerBottom >= 8, sel + " : « Offert » derrière le clavier");
          assert.equal(v.navShown, false, sel + " : barre du bas visible pendant la saisie");
          assert.ok(v.fs >= 16, sel + " : anti-zoom 16 px");
        }
        await A.page.evaluate(() => window.scrollTo(0, 0));
        await A.page.waitForTimeout(100);
        await shot(A.page, "f2-" + name + "-apres-clavier-" + w + "x" + h + ".png");
        assert.equal(times, 0, "cases Arrivée à / Départ à retirées");
        assert.deepEqual(await A.page.evaluate(layout), before, "mise en page intacte après fermeture du clavier");
        assert.deepEqual(A.errors, []);
      } finally { await A.ctx.close(); }
    });
  }
}

