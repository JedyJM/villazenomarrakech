// Correctifs 2026-11-30, pièce 5 : clavier iPhone sur tous les champs invité
// + admin « Modifier une réservation » stable après enregistrement.
// WebKit, tailles iPhone 16 (390×844) et SE (375×667), /exec simulé par le
// vrai script (VZ_GAS_CODE), données fictives, rien n'est envoyé.
//
// Clavier émulé comme sur iOS : la fenêtre (innerHeight, clientHeight) ne
// change pas, seule la zone visible (visualViewport.height) rétrécit ; iOS
// peut aussi décaler cette zone (visualViewport.offsetTop) pour montrer le
// champ, au ras du bord (comme Safari, sans marge). Les deux cas sont joués.
//
// Pièce 13 (run iOS réel 46440477044) : sur iOS 26, une coquille .app en
// position fixed calée sur visualViewport était dessinée depuis le haut de la
// page alors que les mesures JS la disaient au bon endroit (faux succès de ce
// test). Le test exige donc aussi ce que le banc iOS juge : la coquille reste
// dans le flux (jamais fixed) et c'est le DOCUMENT qui défile ; le champ reste
// visible pendant la frappe au clavier ; la barre est masquée sur place.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const H = require("./helpers");
const { realRow } = require("./backend");

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

// largeur, hauteur, hauteur du clavier (barre de suggestions comprise)
const SIZES = [[390, 844, 380], [375, 667, 304]];

// Remplace window.visualViewport par une zone visible pilotable : __kb(px, decalage).
function fakeViewport() {
  const fake = new EventTarget();
  let kb = 0, top = 0;
  const de = () => document.documentElement;
  Object.defineProperties(fake, {
    height: { get: () => de().clientHeight - kb },
    width: { get: () => de().clientWidth },
    offsetTop: { get: () => top },
    offsetLeft: { get: () => 0 },
    pageTop: { get: () => window.scrollY + top },
    pageLeft: { get: () => window.scrollX },
    scale: { get: () => 1 },
  });
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => fake });
  window.__kb = (px, off) => {
    kb = px; top = off || 0;
    fake.dispatchEvent(new Event("resize"));
    fake.dispatchEvent(new Event("scroll"));
  };
  // Comme Safari : zone visible décalée juste assez pour montrer le bas du
  // champ actif au ras du clavier (aucune marge), jamais plus que le clavier.
  window.__kbSafari = (px) => {
    const el = document.activeElement;
    const r = el.getBoundingClientRect();
    const off = Math.max(0, Math.min(px, Math.ceil(r.bottom - (de().clientHeight - px))));
    window.__kb(px, off);
    return off;
  };
  // Comme Safari iOS 26 (run 46465677020) : clavier ouvert, puis Safari fait
  // défiler LE DOCUMENT lui-même, par à-coups relatifs pendant 700 ms (le temps du clavier), et
  // centre le champ dans la zone visible (mesuré : Ménage SE, champ 130–182
  // dans une zone de 314 px). La page ne doit pas ajouter son propre
  // défilement par-dessus (Allergies envoyé à -90 px, hors de l'écran).
  window.__kbSafariScroll = (px) => {
    // Safari choisit son défilement avant que la page ne réagisse au clavier.
    const r = document.activeElement.getBoundingClientRect();
    const total = Math.max(0, Math.round((r.top + r.bottom) / 2 - (de().clientHeight - px) / 2));
    window.__kb(px, 0);
    for (let i = 1; i <= 10; i++) setTimeout(() => window.scrollBy(0, total / 10), i * 70);
    return total;
  };
}

async function phoneAt(b, w, h) {
  const br = await H.browser();
  const ctx = await br.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
  const errors = [];
  await ctx.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(srv.origin)) return route.continue();
    if (url.startsWith("https://script.google.com/macros/")) return b.route(route);
    if (url.startsWith("https://wa.me/")) return route.fulfill({ status: 204, body: "" });
    return route.abort();
  });
  await ctx.addInitScript(fakeViewport);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  return { ctx, page, errors };
}

// Champs de saisie visibles (texte, note, date, heure, liste) : id stable pour le test.
function tagFields() {
  const skip = /^(hidden|checkbox|radio|button|submit|reset|file|range|image|color)$/i;
  const out = [];
  document.querySelectorAll("input, textarea, select").forEach((el, i) => {
    if (el.tagName === "INPUT" && skip.test(el.type || "text")) return;
    if (!el.getClientRects().length || el.disabled) return;
    el.setAttribute("data-kbt", String(i));
    out.push({ sel: "[data-kbt='" + i + "']", name: (el.closest("form") ? el.closest("form").className + " " : "") + (el.name || el.id || el.tagName) });
  });
  return out;
}

// Ce que l'invité voit, clavier ouvert : barre du bas, champ actif, taille du texte.
function seen(sel) {
  const el = document.querySelector(sel);
  const vv = window.visualViewport;
  const top = vv.offsetTop, bottom = vv.offsetTop + vv.height;
  const navs = Array.from(document.querySelectorAll(".app > .nav, .bottom-nav"));
  const navOver = navs.some((n) => {
    if (getComputedStyle(n).display === "none" || getComputedStyle(n).visibility === "hidden") return false;
    const r = n.getBoundingClientRect();
    return r.height > 0 && r.bottom > top && r.top < bottom;
  });
  const r = el.getBoundingClientRect();
  const app = document.querySelector(".app");
  return {
    active: document.activeElement === el,
    navOver,
    appPos: app ? getComputedStyle(app).position : null,
    top: Math.round(r.top - top), bottom: Math.round(bottom - r.bottom),
    fs: parseFloat(getComputedStyle(el).fontSize),
  };
}

// Mise en page au repos (comparée avant / après le clavier).
function rest() {
  const app = document.querySelector(".app");
  const nav = document.querySelector(".app > .nav");
  const a = app.getBoundingClientRect(), n = nav.getBoundingClientRect();
  const screen = document.querySelector(".screen");
  return {
    app: [a.top, a.height].map(Math.round), pos: getComputedStyle(app).position,
    nav: [getComputedStyle(nav).display, Math.round(n.top), Math.round(n.height)],
    scrollY: window.scrollY, screenTop: screen ? screen.scrollTop : 0,
    cls: document.documentElement.className.split(/\s+/).filter((c) => /kb|keyboard/.test(c)).join(" "),
  };
}

// Pages invité avec formulaire ; prep révèle les champs ajoutés dynamiquement.
const PANES = [
  ["restauration.html", null],
  ["menage.html", null],
  ["piscine.html", null],
  ["activites.html", null],
  ["massage.html", null],
  ["transfert.html", "airport"],
  ["transfert.html", "city"],
  ["transfert.html", "rental"],
];

for (const [w, h, kb] of SIZES) {
  test("Invité " + w + "×" + h + " : clavier sur chaque champ, barre du bas masquée, champ visible, retour en place", async () => {
    const b = H.createBackend();
    const P = await phoneAt(b, w, h);
    const report = [];
    try {
      const viewport = [];
      for (const [file, pane] of PANES) {
        await P.page.goto(srv.origin + "/guest/" + file + "?stay=" + b.STAY_ID + "&k=" + b.key);
        await P.page.waitForFunction(() => window.GuestStay && window.GuestStay.snapshot().state === "ok", null, { timeout: 15000 });
        viewport.push(await P.page.getAttribute("meta[name=viewport]", "content"));
        if (pane) await P.page.click("[data-show='" + pane + "']");
        // « Ajouter une note » : la note est révélée après chargement de la page.
        await P.page.evaluate(() => document.querySelectorAll("[data-comment-toggle]").forEach((t) => { if (t.getClientRects().length) t.click(); }));
        await P.page.waitForTimeout(150);
        const before = await P.page.evaluate(rest);
        const fields = await P.page.evaluate(tagFields);
        const expected = pane === "city" ? /destination/ : /comment|allergies/; // « En ville » : pas de note, Destination
        assert.ok(fields.some((f) => expected.test(f.name)), file + " " + pane + " : champ texte trouvé");
        for (const f of fields) {
          for (const pan of [0, 1, 2]) { // 1 = iOS décale la zone visible vers le bas ; 2 = Safari fait défiler le document
            await P.page.focus(f.sel);
            await P.page.evaluate(([px, pan]) => (pan === 2 ? window.__kbSafariScroll(px) : pan ? window.__kbSafari(px) : window.__kb(px, 0)), [kb, pan]);
            await P.page.waitForTimeout(pan === 2 ? 1300 : 650);
            const v = await P.page.evaluate(seen, f.sel);
            // Frappe au clavier : le champ reste visible (texte et note seulement).
            let typed = null;
            if (/^(TEXTAREA|INPUT)$/.test(await P.page.evaluate((s) => document.querySelector(s).tagName, f.sel)) && /allergies|comment|destination|flight|origin|nom|name/.test(f.name)) {
              await P.page.keyboard.type("abc");
              await P.page.waitForTimeout(150);
              typed = await P.page.evaluate(seen, f.sel);
              await P.page.evaluate((s) => { const e = document.querySelector(s); e.value = ""; e.dispatchEvent(new Event("input", { bubbles: true })); }, f.sel);
            }
            if (/allergies|comment|destination/.test(f.name) && !pan) await H.shot(P.page, "p5-clavier-" + file.replace(".html", "") + (pane ? "-" + pane : "") + "-" + w + "x" + h + ".png");
            await P.page.evaluate(() => document.activeElement && document.activeElement.blur());
            await P.page.evaluate(() => window.__kb(0, 0));
            await P.page.waitForTimeout(350);
            const after = await P.page.evaluate(rest);
            const where = file + (pane ? "#" + pane : "") + " " + f.name + (pan === 2 ? " (Safari fait défiler)" : pan ? " (zone décalée)" : "");
            report.push(where + " " + JSON.stringify(v));
            assert.ok(v.active, where + " : garde le focus");
            assert.equal(v.navOver, false, where + " : barre du bas visible au-dessus du clavier");
            assert.ok(v.top >= 0, where + " : champ coupé en haut (" + v.top + ")");
            assert.ok(v.bottom >= 8, where + " : champ derrière le clavier (" + v.bottom + " px)");
            assert.ok(v.fs >= 16, where + " : texte < 16 px (zoom iOS)");
            assert.notEqual(v.appPos, "fixed", where + " : coquille .app en position fixed clavier ouvert (iOS 26 la dessine au mauvais endroit)");
            if (typed) {
              assert.ok(typed.active && typed.top >= 0 && typed.bottom >= 8, where + " : champ caché pendant la frappe " + JSON.stringify(typed));
              assert.equal(typed.navOver, false, where + " : barre du bas revenue pendant la frappe");
            }
            assert.deepEqual(after, before, where + " : mise en page pas revenue en place après blur");
          }
        }
      }
      viewport.forEach((c) => assert.ok(!/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\D|$)/.test(c), "zoom non bloqué : " + c));
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}

// ---------- Admin « Modifier une réservation » ----------
async function adminAt(b, w, h) {
  const P = await phoneAt(b, w, h);
  await P.ctx.addInitScript((t) => { try { sessionStorage.setItem("vz.admin", t); sessionStorage.setItem("vz.admin.email", "admin@verify.test"); localStorage.setItem("vz.admin.jeu_test", "1"); } catch (e) {} }, b.GOOGLE_TOKEN);
  // Nombre de rendus du contenu principal (re-rendu en boucle = saut).
  await P.ctx.addInitScript(() => {
    window.__renders = 0;
    document.addEventListener("DOMContentLoaded", () => {
      const main = document.querySelector("main") || document.body;
      new MutationObserver(() => { window.__renders++; }).observe(main, { childList: true });
    });
  });
  return P;
}
// Défilement de l'utilisateur vers le bas, avec la barre de Safari qui se
// replie (visualViewport resize) comme sur iPhone ; relevé de scrollY.
async function scrollDown(page, kb) {
  return page.evaluate(async (kb) => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const ys = [];
    const max = document.documentElement.scrollHeight - innerHeight;
    const target = Math.max(0, Math.min(max, window.scrollY + 260));
    for (let i = 1; i <= 4; i++) {
      window.scrollTo(0, window.scrollY + (target - window.scrollY) / (5 - i));
      window.__kb(Math.max(0, kb - i * 12), 0); // barre de Safari qui bouge pendant le geste
      await wait(60);
    }
    const asked = target;
    for (let i = 0; i < 16; i++) { await wait(60); ys.push(window.scrollY); }
    return { asked, ys, renders: window.__renders };
  }, kb);
}

for (const [w, h, kb] of SIZES) {
  test("Admin modifier " + w + "×" + h + " : nom modifié, enregistré, défilement stable (ni saut ni re-rendu en boucle)", async () => {
    const b = H.createBackend({
      session: "google", realShape: true,
      stays: [realRow({ booking_id: "MODIF00001", nom: "Léa Bernard", telephone: "", date_arrivee: H.day(10), date_depart: H.day(14), source: "Booking.com", adultes: 2, enfants: 0, bien: "Villa Zen'O", origine: "gmail", lien_actif: true, booking_montant: 800, booking_net: 700, devise: "EUR" })],
    });
    const rows = b.box.sheets["Réservations"].rows;
    rows[1][rows[0].indexOf("origine")] = "admin";
    b.fault("save-stay", { delay: 2500 }); // le script met un moment à répondre
    const A = await adminAt(b, w, h);
    try {
      await A.page.goto(srv.origin + "/admin/modifier.html?id=" + b.STAY_ID);
      await A.page.locator("[data-acts]:not([hidden])").waitFor({ timeout: 20000 });
      await A.page.waitForTimeout(200);
      await A.page.focus("[name='nom']");
      await A.page.evaluate((px) => window.__kb(px, 0), kb);
      await A.page.fill("[name='nom']", "Léa Bernard-Test");
      await A.page.waitForTimeout(400);
      // Enregistrer touché clavier ouvert (sur iPhone le bouton ne prend pas le focus).
      await A.page.evaluate(() => { const s = document.querySelector("[data-save]"); s.scrollIntoView({ block: "center" }); s.click(); });
      await A.page.waitForTimeout(250);
      const r1 = await scrollDown(A.page, kb);
      const d1 = Math.max(...r1.ys.map((y) => Math.abs(y - r1.asked)));
      assert.ok(d1 <= 2, "pendant l'enregistrement, l'écran saute de " + d1 + " px : " + JSON.stringify(r1));
      // Fiche du séjour ouverte après « Enregistré ✓ » : même geste.
      await A.page.waitForURL(/sejour\.html/, { timeout: 15000 });
      await A.page.waitForTimeout(400);
      await A.page.evaluate(() => window.__kb(0, 0));
      const before = await A.page.evaluate(() => window.__renders);
      const r2 = await scrollDown(A.page, 0);
      await A.page.waitForTimeout(800);
      const r3 = await A.page.evaluate(() => ({ y: window.scrollY, renders: window.__renders }));
      const d2 = Math.max(...r2.ys.concat([r3.y]).map((y) => Math.abs(y - r2.asked)));
      assert.ok(d2 <= 2, "fiche : l'écran saute de " + d2 + " px : " + JSON.stringify(r2));
      assert.ok(r3.renders - before <= 2, "fiche : re-rendus en boucle (" + (r3.renders - before) + ")");
      assert.equal(b.stayRow(b.STAY_ID).nom, "Léa Bernard-Test");
      await H.shot(A.page, "p5-admin-fiche-apres-modif-" + w + "x" + h + ".png");
      assert.deepEqual(A.errors, []);
    } finally { await A.ctx.close(); }
  });
}
