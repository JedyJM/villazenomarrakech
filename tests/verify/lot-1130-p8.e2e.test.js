// Correctifs 2026-11-30, pièce 8 : deux maquettes validées par Jedy (30/11 13:09 et 13:10).
// A. Mes demandes : ligne « Pour modifier ou annuler une demande, contactez Mehdi. »
//    (maquette mes-demandes-mehdi-v2) : 11 px, -0,1 px, une ligne, même bord gauche que
//    le titre et le lead, « Mehdi » = WhatsApp de Mehdi (« Bonjour Mehdi, »).
// B. Admin Séjours : barres Airbnb #FF5A5F et Booking #003580 (maquette sejours-sources-v2),
//    le reste (autres sources, dimensions) identique à c005e45.
// WebKit 390×844 et 375×667, /exec simulé (VZ_GAS_CODE ou réponses fictives), rien n'est envoyé.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("child_process");
const { devices } = require("playwright");
const H = require("./helpers");

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

const SIZES = [[390, 844], [375, 667]];
const PHRASE = "Pour modifier ou annuler une demande, contactez Mehdi.";

// ---------- A. Mes demandes ----------
async function guest(w, h) {
  const b = H.createBackend();
  const P = await H.phone(srv.origin, b);
  await P.page.setViewportSize({ width: w, height: h });
  const q = "?stay=" + b.STAY_ID + "&k=" + b.key;
  return Object.assign(P, { b, q });
}
const stayOk = (page) => page.waitForFunction(() => window.GuestStay && window.GuestStay.snapshot().state === "ok", null, { timeout: 15000 });

for (const [w, h] of SIZES) {
  test("A. Mes demandes à " + w + "×" + h + " : ligne Mehdi exacte, 11 px, -0,1 px, une ligne, alignée sur le titre et le lead, WhatsApp « Bonjour Mehdi, »", async () => {
    const P = await guest(w, h);
    try {
      // Sans demande : pas de ligne Mehdi (rien à modifier ni à annuler).
      await P.page.goto(srv.origin + "/guest/demandes.html" + P.q);
      await stayOk(P.page);
      await P.page.locator("[data-demand-empty]:not([hidden])").waitFor({ timeout: 15000 });
      assert.equal(await P.page.locator(".md-mehdi").isVisible(), false, "ligne masquée sans demande");

      // Une demande réelle (ménage), puis Mes demandes.
      await P.page.goto(srv.origin + "/guest/menage.html" + P.q);
      await stayOk(P.page);
      await H.setField(P.page, "[name='date']", H.day(1));
      await P.page.click("[data-menage-form] button[type='submit']");
      await P.page.locator("[data-send-status].is-ok").waitFor({ timeout: 15000 });
      await P.page.goto(srv.origin + "/guest/demandes.html" + P.q);
      await stayOk(P.page);
      await P.page.locator("[data-demand-list] li").first().waitFor({ timeout: 15000 });
      await P.page.evaluate(() => document.fonts.ready);
      await P.page.waitForTimeout(150);

      const v = await P.page.evaluate(() => {
        const glyph = (el) => { // bord gauche du premier caractère dessiné
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          let n; while ((n = walker.nextNode()) && !n.textContent.trim());
          const i = n.textContent.search(/\S/);
          const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
          return r.getBoundingClientRect().left;
        };
        const m = document.querySelector(".md-mehdi");
        const cs = getComputedStyle(m);
        const a = m.querySelector("a");
        const range = document.createRange(); range.selectNodeContents(m);
        const lineRects = []; // lignes du texte (rectangles des nœuds texte, sans la boîte du lien)
        const tw = document.createTreeWalker(m, NodeFilter.SHOW_TEXT); let tn;
        while ((tn = tw.nextNode())) { const rr = document.createRange(); rr.selectNodeContents(tn); for (const r of rr.getClientRects()) lineRects.push(Math.round(r.bottom)); }
        const title = document.querySelector(".page-title"), lead = document.querySelector("[data-demand-sum]");
        return {
          text: m.textContent, visible: !m.hidden && m.getClientRects().length > 0,
          size: cs.fontSize, ls: cs.letterSpacing, lh: parseFloat(cs.lineHeight), height: m.getBoundingClientRect().height,
          lines: new Set(lineRects).size, sw: m.scrollWidth, cw: m.clientWidth, textW: range.getBoundingClientRect().width,
          xMehdi: glyph(m), xMehdiBox: m.getBoundingClientRect().left,
          xTitle: glyph(title), xTitleBox: title.getBoundingClientRect().left,
          xLead: glyph(lead), xLeadBox: lead.getBoundingClientRect().left,
          pageRight: document.querySelector(".page").getBoundingClientRect().right - parseFloat(getComputedStyle(document.querySelector(".page")).paddingRight),
          link: a.textContent, href: a.getAttribute("href"), target: a.getAttribute("target"),
          linkColor: getComputedStyle(a).color,
          navHref: document.querySelector(".app > .nav [data-guest-whatsapp]").getAttribute("href"),
          order: [...document.querySelector(".page").children].filter((e) => e.getClientRects().length).map((e) => e.className.split(" ")[0]).slice(0, 4),
          hscroll: document.documentElement.scrollWidth - innerWidth,
        };
      });
      assert.equal(v.text, PHRASE);
      assert.equal(v.visible, true);
      assert.equal(v.size, "11px");
      assert.equal(v.ls, "-0.1px");
      assert.equal(v.lines, 1, "une seule ligne");
      assert.ok(Math.abs(v.height - v.lh) < 0.5, "hauteur = une ligne (" + v.height + " / " + v.lh + ")");
      assert.ok(v.sw <= v.cw, "rien ne dépasse (" + v.sw + " > " + v.cw + ")");
      assert.ok(v.xMehdi + v.textW <= v.pageRight + 0.5, "phrase entière dans la colonne");
      for (const [k, x] of [["titre", v.xTitle], ["lead", v.xLead]]) {
        assert.ok(Math.abs(v.xMehdi - x) <= 1, "bord gauche Mehdi " + v.xMehdi + " = " + k + " " + x);
      }
      assert.ok(Math.abs(v.xMehdiBox - v.xTitleBox) <= 1 && Math.abs(v.xMehdiBox - v.xLeadBox) <= 1, "blocs alignés");
      assert.equal(v.link, "Mehdi");
      assert.match(v.href, /^https:\/\/wa\.me\/\d+\?text=/);
      assert.equal(H.waText(v.href), "Bonjour Mehdi,");
      assert.equal(v.href, v.navHref, "même lien que le bouton Mehdi de la barre");
      assert.equal(v.target, null);
      assert.equal(v.linkColor, "rgb(156, 79, 51)", "lien --pise");
      assert.deepEqual(v.order, ["page-head", "page-lead", "md-mehdi", "dlist"], "sous le lead, au-dessus des cartes");
      assert.ok(v.hscroll <= 0);
      await H.shot(P.page, "p8-mes-demandes-mehdi-" + w + "x" + h + ".png");

      // Le lien ouvre le WhatsApp de Mehdi, texte prérempli « Bonjour Mehdi, ».
      const before = P.wa.length;
      await P.page.locator(".md-mehdi a").click();
      await P.page.waitForTimeout(300);
      assert.equal(P.wa.length, before + 1);
      assert.equal(H.waText(P.wa[P.wa.length - 1]), "Bonjour Mehdi,");
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}

// ---------- B. Admin Séjours ----------
const ZEN = [
  { id: "Z1", bien: "Villa Zen'O", portal: true, nom: "Claire Exemple", arrival: "2026-11-04", departure: "2026-11-08", source: "Direct", adults: 2, children: 0, k: "k1", statut: "" },
  { id: "Z2", bien: "Villa Zen'O", portal: true, nom: "Paul Wilson", arrival: "2026-11-10", departure: "2026-11-16", source: "Booking.com", adults: 2, children: 0, k: "k2", statut: "" },
  { id: "Z3", bien: "Villa Zen'O", portal: true, nom: "Léo Martin", arrival: "2026-11-19", departure: "2026-11-26", source: "Airbnb", adults: 2, children: 0, k: "k3", statut: "" },
  { id: "Z4", bien: "Villa Zen'O", portal: true, nom: "Agence Exemple", arrival: "2026-11-26", departure: "2026-11-29", source: "Agence", agency: "Agence Test", adults: 2, children: 0, k: "k4", statut: "" },
];
const OTHERS = [
  { bien: "M avenue", portal: false, source: "Booking.com", statut: "", arrival: "2026-11-06", departure: "2026-11-10", guests: 2, origine: "gmail" },
  { bien: "M avenue", portal: false, source: "Airbnb", statut: "", arrival: "2026-11-21", departure: "2026-11-28", guests: 2, origine: "gmail" },
];
const NOV = "2026-11-28T12:00:00+01:00";
const OLD_CSS = execFileSync("git", ["show", "c005e45:admin/css/admin.css"], { cwd: H.ROOT, encoding: "utf8" });

async function sejours(w, h, oldCss) {
  const b = await H.browser();
  const ctx = await b.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
  await ctx.route("**/*", (r) => {
    const url = r.request().url();
    if (oldCss && url.startsWith(srv.origin) && /\/admin\/css\/admin\.css/.test(url)) return r.fulfill({ status: 200, contentType: "text/css", body: OLD_CSS });
    if (url.startsWith(srv.origin)) return r.continue();
    if (url.startsWith("https://script.google.com/macros/")) {
      const action = new URL(url).searchParams.get("action") || "";
      const body = action === "stays" ? { ok: true, stays: ZEN } : action === "stays-stats" ? { ok: true, stays: ZEN.concat(OTHERS) } : { ok: true, items: [] };
      return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    }
    return r.abort();
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(NOV));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(srv.origin + "/admin/sejours.html?test=1");
  await page.evaluate(() => document.fonts.ready);
  await page.locator("[data-sync] [data-refresh]:not([disabled])").waitFor({ timeout: 20000 });
  await page.locator(".cal-v7 .stay .bar").first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(200);
  const bars = await page.evaluate(() => [...document.querySelectorAll(".cal-v7 .stay")].map((s) => {
    const bar = s.querySelector(".bar"), r = bar.getBoundingClientRect(), cs = getComputedStyle(bar);
    const nm = s.querySelector(".nm");
    const ch = (s.getAttribute("style") || "").match(/--cc:var\(--c-(\w+)\)/);
    return {
      channel: ch ? ch[1] : "", name: nm ? nm.textContent : "",
      nameColor: nm ? getComputedStyle(nm).color : "", nameBox: nm ? [nm.getBoundingClientRect().left, nm.getBoundingClientRect().top].map((x) => Math.round(x * 100) / 100).join(",") : "",
      box: [r.left, r.top, r.width, r.height].map((x) => Math.round(x * 100) / 100).join(","),
      radius: cs.borderRadius, color: cs.backgroundColor,
    };
  }));
  return { ctx, page, errors, bars };
}

for (const [w, h] of SIZES) {
  test("B. Séjours à " + w + "×" + h + " : Airbnb rgb(255, 90, 95), Booking rgb(0, 53, 128), le reste identique à c005e45", async () => {
    const now = await sejours(w, h, false);
    const ref = await sejours(w, h, true);
    try {
      const channels = new Set(now.bars.map((b) => b.channel));
      for (const c of ["airbnb", "booking", "direct", "agences"]) assert.ok(channels.has(c), "jeu de test avec " + c + " : " + [...channels].join(","));
      assert.equal(now.bars.length, ref.bars.length);
      now.bars.forEach((b, i) => {
        const o = ref.bars[i];
        assert.equal(b.channel, o.channel);
        assert.equal(b.box, o.box, "barre " + i + " (" + b.channel + ") : même position et taille");
        assert.equal(b.radius, o.radius);
        assert.equal(b.name, o.name);
        assert.equal(b.nameBox, o.nameBox);
        assert.equal(b.nameColor, o.nameColor, "noms inchangés");
        assert.equal(b.box.split(",")[3], "8", "barre de 8 px");
        if (b.channel === "airbnb") { assert.equal(b.color, "rgb(255, 90, 95)"); assert.equal(o.color, "rgb(188, 134, 112)"); }
        else if (b.channel === "booking") { assert.equal(b.color, "rgb(0, 53, 128)"); assert.equal(o.color, "rgb(116, 131, 111)"); }
        else assert.equal(b.color, o.color, "source " + b.channel + " inchangée");
      });
      // Hors calendrier : fiche et boutons de source gardent leurs couleurs.
      const legacy = await now.page.evaluate(() => { const el = document.createElement("div"); el.className = "fiche-v2"; document.body.appendChild(el); const cs = getComputedStyle(el); return [cs.getPropertyValue("--c-airbnb").trim(), cs.getPropertyValue("--c-booking").trim()]; });
      assert.deepEqual(legacy, ["#BC8670", "#74836F"], "seul le calendrier Séjours change");
      await H.shot(now.page, "p8-sejours-sources-" + w + "x" + h + ".png");
      assert.deepEqual(now.errors, []);
      assert.deepEqual(ref.errors, []);
    } finally { await now.ctx.close(); await ref.ctx.close(); }
  });
}
