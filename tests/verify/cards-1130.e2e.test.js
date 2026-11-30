// Correctif 2026-11-30 soir : cartes du portail invité jamais tronquées.
// Loisirs (et l'accueil, l'autre page à cartes .tile) : à 393×610, 393×720,
// 393×740, 320×610… la grille de rangées égales (minmax(0,1fr)) dans un écran
// fixe rognait la dernière ligne des descriptions. Pour chaque texte de carte :
// scrollHeight <= clientHeight + 1, boîte du texte dans la carte (padding
// compris), carte non débordante ; la grille reste en 2 colonnes ; la dernière
// carte s'atteint en faisant défiler. WebKit iPhone 16 et SE, plusieurs
// hauteurs d'écran (taille de texte 12 / 13 px selon la hauteur) et zoom page
// Safari 112 / 125 / 150 % (viewport réduit d'autant).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { devices } = require("playwright");
const { startServer, browser, createBackend, ROOT } = require("./helpers");

let srv;
test.before(async () => { srv = await startServer("vercel"); });
test.after(async () => { await srv.close(); (await browser()).close(); });

// Pages invité à cartes (.tile) : relevées dans le HTML, Loisirs obligatoire.
const PAGES = fs.readdirSync(path.join(ROOT, "guest")).filter((f) => f.endsWith(".html") && /class="tile[ "]/.test(fs.readFileSync(path.join(ROOT, "guest", f), "utf8"))).map((f) => f.replace(/\.html$/, ""));
// [device, hauteurs CSS imposées (null = viewport Playwright), zooms page]
const CASES = [
  ["iPhone 16", [null, 610, 720, 740, 790, 852], [1.12, 1.25, 1.5]],
  ["iPhone SE", [null, 610, 720], [1.12, 1.25]],
];

async function check(page) {
  return page.evaluate(() => {
    const out = { problems: [], tiles: 0, cols: [], lastHidden: "" };
    const grids = [...document.querySelectorAll(".tiles")];
    for (const g of grids) out.cols.push(getComputedStyle(g).gridTemplateColumns.trim().split(/\s+/).length);
    const tiles = [...document.querySelectorAll(".tile")].filter((t) => t.offsetParent !== null);
    out.tiles = tiles.length;
    for (const t of tiles) {
      const name = ((t.querySelector("h2,h3") || t).textContent || "").trim().slice(0, 30);
      const cs = getComputedStyle(t);
      const tb = t.getBoundingClientRect();
      const inner = { top: tb.top + parseFloat(cs.borderTopWidth), bottom: tb.bottom - parseFloat(cs.borderBottomWidth), left: tb.left + parseFloat(cs.borderLeftWidth), right: tb.right - parseFloat(cs.borderRightWidth) };
      if (t.scrollHeight > t.clientHeight + 1) out.problems.push(name + " : carte débordante " + t.scrollHeight + " > " + t.clientHeight);
      // Descriptions des cartes (les titres sont sur une ligne par design).
      for (const p of t.querySelectorAll("p")) {
        // Accueil : sous-titre d'une ligne (nowrap, rogné à droite par design) : contrôle vertical seulement.
        const oneLine = getComputedStyle(p).whiteSpace === "nowrap";
        if (p.scrollHeight > p.clientHeight + 1) out.problems.push(name + " : texte rogné " + p.scrollHeight + " > " + p.clientHeight);
        const r = document.createRange(); r.selectNodeContents(p);
        const pb = r.getBoundingClientRect();
        if (pb.bottom > inner.bottom + 0.5 || pb.top < inner.top - 0.5) out.problems.push(name + " : texte hors de la carte (vertical) " + JSON.stringify([pb.top, pb.bottom, inner.top, inner.bottom].map(Math.round)));
        if (!oneLine && (pb.right > inner.right + 0.5 || pb.left < inner.left - 0.5)) out.problems.push(name + " : texte hors de la carte (horizontal) " + JSON.stringify([pb.left, pb.right, inner.left, inner.right].map(Math.round)));
      }
    }
    // Deux colonnes réelles : deux abscisses distinctes.
    out.xs = [...new Set(tiles.map((t) => Math.round(t.getBoundingClientRect().left)))].length;
    // Dernière carte atteignable : on fait défiler jusqu'en bas, elle passe au-dessus de la barre.
    const scroller = document.querySelector(".screen");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
    window.scrollTo(0, document.documentElement.scrollHeight);
    const nav = document.querySelector("nav.nav, nav.bottom-nav");
    const last = tiles[tiles.length - 1];
    if (last && nav) {
      const lb = last.getBoundingClientRect(), nb = nav.getBoundingClientRect();
      if (lb.bottom > nb.top + 1 && nb.height > 0) out.lastHidden = "dernière carte sous la barre : " + Math.round(lb.bottom) + " > " + Math.round(nb.top);
    }
    return out;
  });
}

test("pages à cartes relevées : Loisirs en fait partie", () => {
  assert.ok(PAGES.includes("loisirs"), PAGES.join(","));
});

for (const [device, heights, zooms] of CASES) {
  test("cartes jamais tronquées (" + device + ") : hauteurs " + heights.map((h) => h || "défaut").join("/") + ", zoom " + zooms.map((z) => Math.round(z * 100) + " %").join("/"), async () => {
    const b = createBackend();
    const br = await browser();
    const d = devices[device];
    const variants = heights.map((h) => ({ label: d.viewport.width + "×" + (h || d.viewport.height), vp: { width: d.viewport.width, height: h || d.viewport.height }, dsf: d.deviceScaleFactor }))
      .concat(zooms.map((z) => ({ label: "zoom " + Math.round(z * 100) + " %", zoom: z, vp: { width: Math.round(d.viewport.width / z), height: Math.round(d.viewport.height / z) }, dsf: d.deviceScaleFactor * z })));
    const failures = [];
    for (const v of variants) {
      const ctx = await br.newContext(Object.assign({}, d, { viewport: v.vp, deviceScaleFactor: v.dsf, locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
      await ctx.route("**/*", (route) => {
        const url = route.request().url();
        if (url.startsWith(srv.origin)) return route.continue();
        if (url.startsWith("https://script.google.com/macros/")) return b.route(route);
        return route.abort();
      });
      const page = await ctx.newPage();
      try {
        await page.goto(srv.origin + "/guest/?stay=" + b.STAY_ID + "&k=" + b.key);
        for (const pg of PAGES) {
          await page.goto(srv.origin + "/guest/" + pg + ".html");
          await page.waitForLoadState("load");
          await page.evaluate(() => document.fonts && document.fonts.ready);
          await page.waitForTimeout(300);
          if (v.zoom && pg !== "loisirs") continue; // zoom page : Loisirs (le défaut signalé)
          const r = await check(page);
          const where = device + " " + v.label + " /guest/" + pg + ".html";
          if (pg === "loisirs") assert.ok(r.tiles >= 8, where + " : " + r.tiles + " cartes");
          for (const c of r.cols) if (c !== 2) failures.push(where + " : grille en " + c + " colonnes");
          if (r.tiles > 1 && r.xs !== 2) failures.push(where + " : " + r.xs + " colonnes réelles");
          for (const p of r.problems) failures.push(where + " — " + p);
          if (r.lastHidden) failures.push(where + " — " + r.lastHidden);
        }
      } finally { await ctx.close(); }
    }
    assert.deepEqual(failures, []);
  });
}
