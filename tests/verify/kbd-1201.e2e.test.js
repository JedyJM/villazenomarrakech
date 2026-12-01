// Lot du 01/12, pièce 6 (décision de Jedy 01/12 10:59) : AUCUNE barre
// « Terminé » au-dessus du clavier iPhone. Sur chaque champ texte / note du
// portail invité (liste partagée avec le banc iOS : kbd-fields-1201.json) :
// enterkeyhint="done" (touche ✓ bleue), Entrée ferme le clavier sans rien
// envoyer, tap dehors ferme, champ visible au-dessus du clavier, barre du bas
// masquée pendant la saisie puis revenue, page remise exactement en place
// (défilement d'avant le focus compris). WebKit iPhone 16 (390×844) et SE
// (375×667), vrai script (VZ_GAS_CODE), données fictives, rien n'est envoyé.
//
// Clavier émulé comme dans lot-1130-p5 : la fenêtre ne change pas, seule la
// zone visible (visualViewport) rétrécit et peut être décalée ; ou Safari
// fait défiler le document lui-même. Ces émulations ont déjà donné de faux
// succès sur la PEINTURE iOS 26 : seul le vrai simulateur fait foi pour le
// rendu ; ce test garde la logique (pas de barre, blur, retour en place, actions).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { devices } = require("playwright");
const H = require("./helpers");
const FIELDS = require("./kbd-fields-1201.json").fields;

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

// largeur, hauteur, hauteur du clavier (barre de suggestions comprise)
const SIZES = [[390, 844, 380, "iphone16"], [375, 667, 304, "iphoneSE"]];
const MARGIN = 20; // --m, marge du texte courant
const SHOTS = H.SHOTS; // VZ_SHOTS=/workspace/vzwork/shots/kbd-1201/local/clavier
fs.mkdirSync(SHOTS, { recursive: true });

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
  window.__kbSafari = (px) => {
    const r = document.activeElement.getBoundingClientRect();
    window.__kb(px, Math.max(0, Math.min(px, Math.ceil(r.bottom - (de().clientHeight - px)))));
  };
  window.__kbSafariScroll = (px) => {
    const r = document.activeElement.getBoundingClientRect();
    const total = Math.max(0, Math.round((r.top + r.bottom) / 2 - (de().clientHeight - px) / 2));
    window.__kb(px, 0);
    for (let i = 1; i <= 10; i++) setTimeout(() => window.scrollBy(0, total / 10), i * 70);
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

async function open(P, b, f) {
  await P.page.goto(srv.origin + "/guest/" + f.page + "?stay=" + b.STAY_ID + "&k=" + b.key);
  await P.page.waitForFunction(() => window.GuestStay && window.GuestStay.snapshot().state === "ok", null, { timeout: 15000 });
  if (f.pane) await P.page.click("[data-show='" + f.pane + "']");
  if (f.note) await P.page.click(f.selector.split(" ")[0] + " [data-comment-toggle]");
  await P.page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await P.page.waitForTimeout(300);
}

// Mise en page au repos : défilement + position de chaque élément visible de la page.
function layout() {
  const out = { scrollY: window.scrollY, screenTop: (document.querySelector(".screen") || {}).scrollTop || 0, cls: document.documentElement.className.split(/\s+/).filter((c) => /kb|keyboard/.test(c)).join(" "), boxes: [] };
  document.querySelectorAll(".app *").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return;
    out.boxes.push([el.tagName + (el.id ? "#" + el.id : "") + "." + (typeof el.className === "string" ? el.className : ""), r.left, r.top, r.width, r.height]);
  });
  const nav = document.querySelector(".app > .nav, .bottom-nav");
  out.nav = nav ? [getComputedStyle(nav).visibility, getComputedStyle(nav).display] : null;
  return out;
}
function sameLayout(a, b, where) {
  assert.equal(b.scrollY, a.scrollY, where + " : scrollY");
  assert.equal(b.screenTop, a.screenTop, where + " : défilement de .screen");
  assert.equal(b.cls, a.cls, where + " : classes clavier restées");
  assert.deepEqual(b.nav, a.nav, where + " : barre du bas");
  assert.equal(b.boxes.length, a.boxes.length, where + " : éléments visibles");
  a.boxes.forEach((x, i) => {
    const y = b.boxes[i];
    assert.equal(y[0], x[0], where + " : élément " + i);
    for (let k = 1; k < 5; k++) assert.ok(Math.abs(y[k] - x[k]) <= 1, where + " : " + x[0] + " a bougé " + JSON.stringify([x.slice(1).map(Math.round), y.slice(1).map(Math.round)]));
  });
}

// Clavier ouvert : champ, barre du bas, aucune barre ajoutée.
function seen(sel) {
  const el = document.querySelector(sel);
  const vv = window.visualViewport;
  const vTop = vv.pageTop - window.scrollY, vBottom = vTop + vv.height;
  const navs = Array.from(document.querySelectorAll(".app > .nav, .bottom-nav"));
  const navOver = navs.some((n) => {
    const cs = getComputedStyle(n);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    const r = n.getBoundingClientRect();
    return r.height > 0 && r.bottom > vTop && r.top < vBottom;
  });
  const r = el.getBoundingClientRect();
  const head = document.querySelector(".site-header");
  const headBottom = head ? Math.max(0, head.getBoundingClientRect().bottom) : 0;
  return {
    active: document.activeElement === el, navOver,
    field: { top: r.top - Math.max(vTop, headBottom), gapToKb: vBottom - r.bottom },
  };
}

// Ce qui pourrait être une barre « Terminé » / « Done » : enfants directs de
// body (une barre ajoutée vit hors de .app), anciens attributs/classes, et
// tout élément dont le texte ou l'aria-label est « Terminé » / « Done ».
function extras() {
  const kids = Array.from(document.body.children).map((e) => e.tagName + (e.id ? "#" + e.id : "") + "." + (typeof e.className === "string" ? e.className : ""));
  const old = document.querySelectorAll("[data-kb-done], [data-kb-done-btn], .kb-done, .kb-done-btn").length;
  const words = /^(terminé|done)\b/i;
  const named = Array.from(document.querySelectorAll("body *")).filter((e) => {
    const own = Array.from(e.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join("").trim();
    return words.test(own) && !/^terminée/i.test(own) || words.test(e.getAttribute("aria-label") || "");
  }).map((e) => e.outerHTML.slice(0, 120));
  return { kids, old, named };
}

function formState(form) {
  const f = document.querySelector(form);
  const data = Array.from(new FormData(f).entries()).map((e) => e.join("=")).join("&");
  const aria = Array.from(f.querySelectorAll("[aria-pressed],[aria-selected],[aria-expanded]")).map((e) => (e.getAttribute("aria-pressed") || "") + (e.getAttribute("aria-selected") || "") + (e.getAttribute("aria-expanded") || "")).join(",");
  return data + "|" + aria + "|" + f.textContent.replace(/\s+/g, " ");
}

// Un point de la zone visible où rien n'est touchable (marge gauche de la page).
function emptyPoint(sel) {
  const vv = window.visualViewport;
  const vTop = vv.pageTop - window.scrollY;
  const field = document.querySelector(sel);
  for (let y = vTop + 12; y < vTop + vv.height - 56; y += 6) {
    for (const x of [6, 12, window.innerWidth - 8]) {
      const el = document.elementFromPoint(x, y);
      if (!el || el === field || field.contains(el)) continue;
      if (el.closest("button, a, label, input, textarea, select, summary, [role=button], [role=tab], [tabindex], [data-show]")) continue;
      if (getComputedStyle(el).cursor === "pointer") continue;
      return { x, y };
    }
  }
  return null;
}

async function focusOpen(P, f, kb, mode) {
  await P.page.click(f.selector); // le doigt sur le champ (pointerdown, puis focus)
  await P.page.evaluate(([px, m]) => (m === 2 ? window.__kbSafariScroll(px) : m ? window.__kbSafari(px) : window.__kb(px, 0)), [kb, mode]);
  await P.page.waitForTimeout(mode === 2 ? 1300 : 650);
}
async function closeKb(P) {
  await P.page.evaluate(() => window.__kb(0, 0)); // le clavier s'en va
  await P.page.waitForTimeout(400);
}

// Le champ est-il toujours l'élément actif ?
const isActive = (s) => document.activeElement === document.querySelector(s);
// Fait défiler la page pour que le champ soit au milieu de l'écran (rien ne
// bouge s'il ne peut pas défiler) : le retour en place doit revenir LÀ.
const centre = (s) => { document.querySelector(s).scrollIntoView({ block: "center" }); };

for (const [w, h, kb, dev] of SIZES) {
  test("Clavier sans barre « Terminé » " + w + "×" + h + " : chaque champ texte / note de la liste", async () => {
    const b = H.createBackend();
    const P = await phoneAt(b, w, h);
    const report = [];
    try {
      for (const f of FIELDS) {
        const where0 = dev + " " + f.page + (f.pane ? "#" + f.pane : "") + " " + f.selector;
        await open(P, b, f);
        assert.equal(await P.page.locator(f.selector).count(), 1, where0 + " : champ trouvé");
        // Touche ✓ du clavier sur les 10 champs, notes (textarea) comprises.
        assert.equal(await P.page.getAttribute(f.selector, "enterkeyhint"), "done", where0 + " : enterkeyhint=done");
        const before = await P.page.evaluate(layout);
        const ex0 = await P.page.evaluate(extras);
        assert.equal(ex0.old, 0, where0 + " : élément de barre clavier dans la page");
        assert.deepEqual(ex0.named, [], where0 + " : élément « Terminé » / « Done »");

        for (const mode of [0, 1, 2]) { // 0 clavier ; 1 zone visible décalée ; 2 Safari fait défiler le document
          const where = where0 + (mode === 2 ? " (Safari défile)" : mode ? " (zone décalée)" : "");
          await focusOpen(P, f, kb, mode);
          const v = await P.page.evaluate(seen, f.selector);
          report.push(where + " " + JSON.stringify(v));
          assert.ok(v.active, where + " : garde le focus");
          assert.deepEqual(await P.page.evaluate(extras), ex0, where + " : barre ou élément ajouté clavier ouvert");
          assert.equal(v.navOver, false, where + " : barre du bas flottante au-dessus du clavier");
          assert.ok(v.field.top >= 0, where + " : champ coupé en haut (" + v.field.top + ")");
          assert.ok(v.field.gapToKb >= 0, where + " : champ caché sous le clavier (" + v.field.gapToKb + ")");
          // Frappe : le champ reste visible, rien n'apparaît.
          await P.page.keyboard.type("Treef");
          await P.page.waitForTimeout(150);
          const typed = await P.page.evaluate(seen, f.selector);
          assert.ok(typed.active && !typed.navOver && typed.field.top >= 0 && typed.field.gapToKb >= 0, where + " : pendant la frappe " + JSON.stringify(typed));
          assert.deepEqual(await P.page.evaluate(extras), ex0, where + " : élément ajouté pendant la frappe");
          if (mode === 0) await P.page.screenshot({ path: path.join(SHOTS, dev + "-" + f.page.replace(".html", "") + (f.pane ? "-" + f.pane : "") + "-" + f.name + "-clavier.png") });
          // Touche ✓ (Entrée) : blur, aucun retour à la ligne, rien d'envoyé.
          const sent = b.demandes().length;
          const val = await P.page.inputValue(f.selector);
          await P.page.keyboard.press("Enter");
          await P.page.waitForTimeout(150);
          assert.equal(await P.page.evaluate(isActive, f.selector), false, where + " : Entrée n'a pas fermé le champ");
          assert.equal(await P.page.inputValue(f.selector), val, where + " : Entrée a changé le texte");
          await closeKb(P);
          await P.page.waitForTimeout(300);
          assert.equal(b.demandes().length, sent, where + " : Entrée a envoyé la demande");
          assert.equal(await P.page.locator(f.selector.split(" ")[0] + " [data-confirm-list]:visible, [data-send-status]:visible").count(), 0, where + " : envoi affiché après Entrée");
          await P.page.fill(f.selector, "");
          await P.page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
          await P.page.waitForTimeout(400);
          sameLayout(before, await P.page.evaluate(layout), where + " après Entrée");
        }

        // Tap en dehors du champ : blur, page remise en place.
        await focusOpen(P, f, kb, 0);
        const pt = await P.page.evaluate(emptyPoint, f.selector);
        assert.ok(pt, where0 + " : zone vide trouvée");
        await P.page.mouse.click(pt.x, pt.y);
        await P.page.waitForTimeout(100);
        assert.equal(await P.page.evaluate(isActive, f.selector), false, where0 + " : tap dehors n'a pas fermé le champ");
        await closeKb(P);
        sameLayout(before, await P.page.evaluate(layout), where0 + " après tap dehors");
        assert.deepEqual(await P.page.evaluate(extras), ex0, where0 + " : élément resté après tap dehors");

        // Page défilée avant le focus : après fermeture (tap dehors puis
        // Entrée), elle revient à ce défilement-là, pas en haut.
        for (const how of ["tap dehors", "Entrée"]) {
          await P.page.evaluate(centre, f.selector);
          await P.page.waitForTimeout(300);
          const rest = await P.page.evaluate(layout);
          await focusOpen(P, f, kb, 2);
          const v = await P.page.evaluate(seen, f.selector);
          assert.ok(v.active && !v.navOver && v.field.top >= 0 && v.field.gapToKb >= 0, where0 + " défilée : " + JSON.stringify(v));
          if (how === "Entrée") await P.page.keyboard.press("Enter");
          else {
            const p2 = await P.page.evaluate(emptyPoint, f.selector);
            assert.ok(p2, where0 + " défilée : zone vide trouvée");
            await P.page.mouse.click(p2.x, p2.y);
          }
          await P.page.waitForTimeout(100);
          assert.equal(await P.page.evaluate(isActive, f.selector), false, where0 + " défilée : " + how + " n'a pas fermé le champ");
          await closeKb(P);
          await P.page.waitForTimeout(500);
          sameLayout(rest, await P.page.evaluate(layout), where0 + " défilée (scrollY " + rest.scrollY + ", .screen " + rest.screenTop + ") après " + how);
        }
        await P.page.evaluate(() => { window.scrollTo(0, 0); const s = document.querySelector(".screen"); if (s) s.scrollTop = 0; });

        // Tap sur un bouton / chip du formulaire pendant la saisie : son action se fait.
        const form = f.selector.split(" ")[0];
        await open(P, b, f);
        await focusOpen(P, f, kb, 0);
        const s0 = await P.page.evaluate(formState, form);
        await P.page.click(f.control);
        await P.page.waitForTimeout(600);
        const s1 = await P.page.evaluate(formState, form);
        assert.notEqual(s1, s0, where0 + " : " + f.control + " sans effet pendant la saisie");
        assert.equal(await P.page.evaluate(isActive, f.selector), false, where0 + " : champ resté actif après le bouton");
        await closeKb(P);
      }
      fs.writeFileSync(path.join(SHOTS, dev + "-report.txt"), report.join("\n") + "\n");
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}

// Plus aucune trace de la barre dans le code servi (FR et EN).
test("Aucune barre « Terminé » / « Done » dans le code du portail", () => {
  const files = ["guest/js/portal.js", "guest/systeme/shell.css", "guest/css/portal.css"];
  for (const file of files) {
    const src = fs.readFileSync(path.join(H.ROOT, file), "utf8");
    assert.doesNotMatch(src, /kb-done|[Tt]erminé|"Done"|>Done<|[Ff]ermer le clavier|[Cc]lose the keyboard/, file); // "done" en minuscules = valeur d'enterkeyhint
  }
});

// enterkeyhint="done" sur chaque champ texte / note des pages invité, EN
// comprises, tel que la page le donne une fois chargée (les notes le
// reçoivent de portal.js : le balisage validé des pages ne change pas).
test("enterkeyhint=done sur tous les champs texte / note, pages chargées (FR et EN)", async () => {
  const b = H.createBackend();
  const P = await phoneAt(b, 390, 844);
  try {
    for (const sub of ["guest", "guest/en"]) {
      const dir = path.join(H.ROOT, sub);
      for (const file of fs.readdirSync(dir).filter((n) => n.endsWith(".html"))) {
        if (!/<textarea\b|<input\b(?![^>]*type="(hidden|checkbox|radio|button|submit|reset|file|range|image|color|date|time)")/.test(fs.readFileSync(path.join(dir, file), "utf8"))) continue;
        await P.page.goto(srv.origin + "/" + sub + "/" + file + "?stay=" + b.STAY_ID + "&k=" + b.key);
        await P.page.waitForLoadState("load");
        const missing = await P.page.evaluate(() => Array.from(document.querySelectorAll("textarea, input")).filter((el) => {
          if (el.tagName === "INPUT" && ["text", "tel", "email", "number", "search", "url"].indexOf(el.type) === -1) return false;
          return el.getAttribute("enterkeyhint") !== "done";
        }).map((el) => el.outerHTML.slice(0, 90)));
        assert.deepEqual(missing, [], sub + "/" + file);
      }
    }
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

// Tous les champs texte / note des pages invité FR sont dans la liste partagée.
test("Liste kbd-fields-1201 complète (pages invité FR)", () => {
  const dir = path.join(H.ROOT, "guest");
  const skip = /type="(hidden|checkbox|radio|button|submit|reset|file|range|image|color|date|time|datetime-local|month|week)"/;
  const found = [];
  for (const file of fs.readdirSync(dir).filter((n) => n.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(dir, file), "utf8");
    for (const m of html.matchAll(/<(input|textarea)\b[^>]*>/g)) {
      if (m[1] === "input" && skip.test(m[0])) continue;
      found.push(file + " #" + (m[0].match(/\bid="([^"]+)"/) || [])[1]);
    }
  }
  const listed = FIELDS.map((f) => f.page + " #" + f.selector.split("#")[1]);
  assert.deepEqual(found.sort(), listed.slice().sort());
});
