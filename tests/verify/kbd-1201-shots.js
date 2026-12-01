// Captures clavier fermé des pages à formulaire, pour comparer pixel à pixel
// avant (origin/main) / après (branche) : aucune barre « Terminé », rien ne
// change visuellement clavier fermé (lot 01/12, pièce 6).
//   node tests/verify/kbd-1201-shots.js <racine du site> <dossier de sortie>
// États : repos ; note ouverte ; après une saisie fermée (focus, clavier,
// fermeture, clavier parti). Mock du script = backend.js (VZ_GAS_CODE).
"use strict";
const fs = require("fs");
const path = require("path");
const http = require("http");
const { webkit, devices } = require("playwright");
const { createBackend } = require("./backend");
const FIELDS = require("./kbd-fields-1201.json").fields;

const [root, out] = process.argv.slice(2).map((p) => path.resolve(p));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json", ".woff2": "font/woff2", ".ttf": "font/ttf" };
const SIZES = [[390, 844, 380, "iphone16"], [375, 667, 304, "iphoneSE"]];

function fakeViewport() {
  const fake = new EventTarget();
  let kb = 0;
  const de = () => document.documentElement;
  Object.defineProperties(fake, {
    height: { get: () => de().clientHeight - kb }, width: { get: () => de().clientWidth },
    offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 },
    pageTop: { get: () => window.scrollY }, pageLeft: { get: () => window.scrollX }, scale: { get: () => 1 },
  });
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => fake });
  window.__kb = (px) => { kb = px; fake.dispatchEvent(new Event("resize")); fake.dispatchEvent(new Event("scroll")); };
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = http.createServer((req, res) => {
    let file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = "http://localhost:" + server.address().port;
  const br = await webkit.launch();
  const b = createBackend();
  for (const [w, h, kb, dev] of SIZES) {
    const ctx = await br.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
    await ctx.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(origin)) return route.continue();
      if (url.startsWith("https://script.google.com/macros/")) return b.route(route);
      return route.abort();
    });
    await ctx.addInitScript(fakeViewport);
    const page = await ctx.newPage();
    for (const f of FIELDS) {
      const name = dev + "-" + f.page.replace(".html", "") + (f.pane ? "-" + f.pane : "") + "-" + f.selector.split("#")[1];
      await page.goto(origin + "/guest/" + f.page + "?stay=" + b.STAY_ID + "&k=" + b.key);
      await page.waitForFunction(() => window.GuestStay && window.GuestStay.snapshot().state === "ok", null, { timeout: 15000 });
      if (f.pane) await page.click("[data-show='" + f.pane + "']");
      await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(out, name + "-1-repos.png") });
      if (f.note) {
        await page.click(f.selector.split(" ")[0] + " [data-comment-toggle]");
        await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(out, name + "-2-note.png") });
      }
      await page.click(f.selector);
      await page.evaluate((px) => window.__kb(px), kb);
      await page.waitForTimeout(700);
      await page.evaluate(() => document.activeElement.blur());
      await page.evaluate(() => window.__kb(0));
      await page.waitForTimeout(1600);
      await page.screenshot({ path: path.join(out, name + "-3-apres-saisie.png") });
    }
    await ctx.close();
  }
  await br.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
