// Hidden ZENO2027 pop-up (?zeno=1 only) on the FR and EN homes — design « promo-C ».
// WebKit, iPhone 16 (393×852), iPhone SE (375×667) and iPhone SE with Safari's
// chrome (375×559: height ≤ 620, the mockup's compact @media). Local static
// server, wa.me intercepted, every other outside request aborted: the pop-up's
// fonts and photo must come from the site itself.
// Screenshots: VZ_ZENO_SHOTS (default /workspace/zeno-popup-proof/v3 when present).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { devices } = require("playwright");
const { startServer, browser, waText, ROOT } = require("./helpers");

const SHOTS = process.env.VZ_ZENO_SHOTS || (fs.existsSync("/workspace/zeno-popup-proof") ? "/workspace/zeno-popup-proof/v3" : path.join(__dirname, "out", "zeno-popup"));
fs.mkdirSync(SHOTS, { recursive: true });

const SE = Object.assign({}, devices["iPhone SE"], { userAgent: devices["iPhone 16"].userAgent });
const PHONES = {
  "iphone16": Object.assign({}, devices["iPhone 16"], { viewport: { width: 393, height: 852 }, screen: { width: 393, height: 852 } }),
  "iphone-se": Object.assign({}, SE, { viewport: { width: 375, height: 667 }, screen: { width: 375, height: 667 } }),
  // Real iPhone SE in Safari: status bar + address bar + toolbar leave ~559 px of page.
  "iphone-se-compact": Object.assign({}, SE, { viewport: { width: 375, height: 559 }, screen: { width: 375, height: 667 } }),
};

const ASSETS = ["/fonts/zeno/Cardo-Regular.woff2", "/fonts/zeno/Cardo-Italic.woff2", "/fonts/zeno/Inter-Light.woff2", "/fonts/zeno/Inter-Regular.woff2", "/fonts/zeno/Inter-Medium.woff2", "/images/zeno-promo-petit-dejeuner.webp"];

const TEXTS = {
  fr: {
    path: "/",
    title: "Zen’O se cache encore…",
    sub: "Le petit-déjeuner offert durant votre séjour.",
    body: ["En direct, sur Airbnb ou sur Booking.com :", "envoyez-nous votre code sur WhatsApp."],
    label: "Votre code :",
    cta: "Réserver sur WhatsApp",
    cond: ["Réservations jusqu’au 31/12/2026,", "séjours du 01/01 au 28/02/2027."],
    alt: "Petit-déjeuner servi au bord de la piscine",
    close: "Fermer",
    copy: "Copier le code",
    copied: "Code copié",
    message: "Bonjour Villa Zen'O, j'ai le code ZENO2027. Mes dates : … Nombre de personnes : …",
    old: ["Réservez jusqu'au 31 décembre", "Réservez jusqu’au 31 décembre", "tout le groupe", "Copier le code"],
    accept: "Accepter",
    refuse: "Refuser",
  },
  en: {
    path: "/en/",
    title: "You found Zen’O… almost.",
    sub: "Breakfast on us throughout your stay.",
    body: ["Direct, Airbnb or Booking.com:", "just send your code to us on WhatsApp."],
    label: "Your code:",
    cta: "Book on WhatsApp",
    cond: ["Bookings made by 31/12/2026,", "stays from 01/01 to 28/02/2027."],
    alt: "Breakfast served by the pool",
    close: "Close",
    copy: "Copy code",
    copied: "Code copied",
    message: "Hello Villa Zen'O, I have the code ZENO2027. My dates: … Number of people: …",
    old: ["Book by 31 December", "whole group", "Copy code"],
    accept: "Accept",
    refuse: "Decline",
  },
};

let srv;
test.before(async () => { srv = await startServer("vercel"); });
test.after(async () => { if (srv) await srv.close(); (await browser()).close(); });

async function open(device, opts) {
  opts = opts || {};
  const b = await browser();
  const ctx = await b.newContext(Object.assign({}, PHONES[device], { locale: opts.lang === "en" ? "en-GB" : "fr-FR", timezoneId: "Africa/Casablanca" }));
  const wa = [];
  const errors = [];
  const local = [];
  const outside = [];
  await ctx.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith(srv.origin)) { local.push(new URL(url).pathname); return route.continue(); }
    if (url.startsWith("https://wa.me/") || url.startsWith("https://api.whatsapp.com/")) {
      wa.push(url);
      return route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>wa.me (test)</body></html>" });
    }
    outside.push(url);
    return route.abort();
  });
  if (opts.consent !== false) {
    // Cookie choice already made: no banner over the layout.
    await ctx.addInitScript(() => { try { localStorage.setItem("vz_consent_v1", JSON.stringify({ ads: false, t: Date.now() })); } catch (e) {} });
  }
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  return { ctx, page, wa, errors, local, outside };
}

async function goto(page, url) {
  await page.goto(srv.origin + url, { waitUntil: "domcontentloaded" });
}

async function openPromo(page, url) {
  await goto(page, url);
  await page.locator("#zeno-promo .card").waitFor({ state: "visible" });
  await page.evaluate(() => document.querySelector("#zeno-promo .arch img").decode().catch(() => {}));
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: false });
}

// Layout facts for the open pop-up.
async function layout(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const d = document.getElementById("zeno-promo");
    const card = d.querySelector(".card");
    const c = card.getBoundingClientRect();
    const cs = getComputedStyle(card);
    const outside = [];
    let minGap = Infinity, minGapEl = "";
    for (const n of card.querySelectorAll("*")) {
      if (n.closest(".sr")) continue;
      const b = n.getBoundingClientRect();
      if (!b.width && !b.height) continue;
      if (b.left < c.left - 0.5 || b.right > c.right + 0.5 || b.top < c.top - 0.5 || b.bottom > c.bottom + 0.5) outside.push(n.tagName + "." + n.getAttribute("class") + " " + JSON.stringify([b.left, b.top, b.right, b.bottom]));
      const gap = Math.min(b.left - c.left, c.right - b.right, b.top - c.top, c.bottom - b.bottom);
      if (gap < minGap) { minGap = gap; minGapEl = n.tagName + "." + n.getAttribute("class"); }
    }
    // Text ink of every text element stays inside its own box (no clipped / overflowing text).
    const textOverflow = [];
    for (const n of card.querySelectorAll(".ttl, .sub, .body, .lbl, .code, .cta, .cond")) {
      const r = document.createRange(); r.selectNodeContents(n);
      const t = r.getBoundingClientRect();
      if (t.left < c.left + 8 || t.right > c.right - 8) textOverflow.push(n.className + " " + JSON.stringify([t.left, t.right]));
    }
    function lines(el) {
      const range = document.createRange();
      range.selectNodeContents(el);
      const tops = [];
      for (const r of range.getClientRects()) {
        if (!r.width && !r.height) continue;
        const t = Math.round(r.top);
        if (!tops.some((x) => Math.abs(x - t) <= 1)) tops.push(t);
      }
      return tops.length;
    }
    const q = (s) => card.querySelector(s);
    const archW = q(".arch").getBoundingClientRect().width;
    const fam = (s) => getComputedStyle(q(s)).fontFamily;
    return {
      vw, vh,
      compactMQ: matchMedia("(max-height:620px)").matches,
      docScrollW: document.documentElement.scrollWidth,
      card: [c.left, c.top, c.right, c.bottom],
      cardPad: [parseFloat(cs.paddingTop), parseFloat(cs.paddingRight), parseFloat(cs.paddingBottom), parseFloat(cs.paddingLeft)],
      dlgScroll: [d.scrollWidth, d.clientWidth, d.scrollHeight, d.clientHeight],
      cardScroll: [card.scrollWidth, card.clientWidth, card.scrollHeight, card.clientHeight],
      outside, textOverflow, minGap, minGapEl,
      archRatio: archW / (c.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)),
      ttlSize: parseFloat(getComputedStyle(q(".ttl")).fontSize),
      subSize: parseFloat(getComputedStyle(q(".sub")).fontSize),
      ctaH: q(".cta").getBoundingClientRect().height,
      lines: { ttl: lines(q(".ttl")), sub: lines(q(".sub")), body: lines(q(".body")), cond: lines(q(".cond")) },
      // Code row: label, code and round button side by side, vertically centred on one row.
      rowCenters: [...q(".line").children].map((n) => { const b = n.getBoundingClientRect(); return b.top + b.height / 2; }),
      codeLines: lines(q(".code")),
      fonts: { ttl: fam(".ttl"), sub: fam(".sub"), body: fam(".body"), cta: fam(".cta") },
      faces: [...document.fonts].filter((f) => /Zeno/.test(f.family)).map((f) => f.family + " " + f.style + " " + f.weight + " " + f.status),
      imgOk: q(".arch img").complete && q(".arch img").naturalWidth > 0,
    };
  });
}

async function promoState(page) {
  return page.evaluate(() => {
    const d = document.getElementById("zeno-promo");
    return {
      exists: !!d,
      open: !!(d && d.open),
      visible: !!(d && d.open && d.getBoundingClientRect().height > 0),
      style: !!document.getElementById("zeno-promo-style"),
      anyPromo: document.querySelectorAll(".zeno-promo, [class*='zeno-promo'], #zeno-promo").length,
      fontFaces: [...document.fonts].filter((f) => /Zeno/.test(f.family)).length,
      openDialogs: document.querySelectorAll("dialog[open]").length,
      href: location.href,
    };
  });
}

const SHOT_NAME = { "iphone16": "iphone16", "iphone-se": "iphone-se", "iphone-se-compact": "iphone-se-compact" };

for (const lang of ["fr", "en"]) {
  for (const device of Object.keys(PHONES)) {
    test(`${lang.toUpperCase()} ${device}: ?zeno=1 opens promo-C with the exact texts, fits, WhatsApp link, URL cleaned, closes`, async () => {
      const L = TEXTS[lang];
      const P = await open(device, { lang });
      const page = P.page;
      try {
        await openPromo(page, L.path + "?zeno=1");
        const dlg = page.locator("#zeno-promo");
        assert.ok((await promoState(page)).open, "dialog open (showModal)");
        assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), "zeno-promo-title", "focus inside the modal, on its title");

        // 2. Exact texts (textContent keeps U+2019, U+2026, U+00A0).
        const T = await dlg.evaluate((d) => {
          const q = (s) => d.querySelector(s);
          const parts = (n) => [...n.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent);
          return {
            ttl: q(".ttl").textContent, sub: q(".sub").textContent,
            body: parts(q(".body")), bodyBr: q(".body").querySelectorAll("br").length,
            lbl: q(".lbl").textContent, code: q(".code").textContent, cta: q(".cta").textContent.trim(),
            cond: parts(q(".cond")), condBr: q(".cond").querySelectorAll("br").length,
            alt: q(".arch img").alt, src: new URL(q(".arch img").src).pathname,
            close: q(".x").getAttribute("aria-label"), copy: q(".icb").getAttribute("aria-label"),
            copyText: q(".icb").textContent.trim(),
            labelledby: d.getAttribute("aria-labelledby"), titleId: q(".ttl").id,
            svgs: [q(".x svg"), q(".icb svg.cp"), q(".cta svg.wa")].map(Boolean),
            all: d.textContent,
          };
        });
        assert.equal(T.ttl, L.title);
        assert.equal(T.sub, L.sub);
        assert.deepEqual(T.body, L.body); assert.equal(T.bodyBr, 1);
        assert.equal(T.lbl, L.label);
        assert.equal(T.code, "ZENO2027");
        assert.equal(T.cta, L.cta);
        assert.deepEqual(T.cond, L.cond); assert.equal(T.condBr, 1);
        assert.equal(T.alt, L.alt);
        assert.equal(T.src, "/images/zeno-promo-petit-dejeuner.webp");
        assert.equal(T.close, L.close);
        assert.equal(T.copy, L.copy);
        assert.equal(T.copyText, "", "round copy icon only, no visible label");
        assert.equal(T.labelledby, "zeno-promo-title"); assert.equal(T.titleId, "zeno-promo-title");
        assert.deepEqual(T.svgs, [true, true, true], "×, copy and WhatsApp SVGs");
        assert.ok(!T.all.includes("☕") && !T.all.includes("...") && !T.all.includes("Zen'O"), "no ☕, typographic ellipsis and apostrophe only");
        for (const o of L.old) assert.ok(!T.all.includes(o), "old copy still present: " + o);
        assert.equal(await page.evaluate(() => document.documentElement.lang.slice(0, 2)), lang);

        // 3. WhatsApp link.
        const href = await page.locator("#zeno-promo .cta").getAttribute("href");
        const u = new URL(href);
        assert.equal(u.origin + u.pathname, "https://wa.me/212661147610");
        assert.equal(href, "https://wa.me/212661147610?text=" + encodeURIComponent(L.message));
        assert.equal(waText(href), L.message);

        // ?zeno=1 removed from the address bar.
        assert.equal(new URL(page.url()).searchParams.get("zeno"), null);
        assert.equal(new URL(page.url()).pathname, L.path);

        // 5-7. Layout.
        const lay = await layout(page);
        const compact = device === "iphone-se-compact";
        assert.equal(lay.compactMQ, compact, "@media (max-height:620px) matches only on the compact viewport");
        assert.deepEqual(lay.cardPad, compact ? [14, 18, 12, 18] : [20, 22, 18, 22], "card padding (promo-C)");
        assert.ok(Math.abs(lay.archRatio - (compact ? 0.40 : 0.62)) < 0.01, "arch width " + lay.archRatio);
        assert.equal(lay.ctaH, compact ? 46 : 50, "CTA height");
        assert.equal(lay.subSize, compact ? 15.5 : 17, "subtitle size (promo-C)");
        assert.ok(lay.ttlSize <= (compact ? 25 : 28) && lay.ttlSize >= 24, "title size " + lay.ttlSize);
        if (lang === "fr") assert.equal(lay.ttlSize, compact ? 25 : 28, "FR title keeps the mockup size");
        assert.equal(lay.lines.ttl, 1, "title on one line");
        assert.equal(lay.lines.sub, 1, "subtitle on one line");
        assert.equal(lay.lines.body, 2, "body: two lines (break after Booking.com)");
        assert.equal(lay.lines.cond, 2, "conditions: two lines");
        assert.ok(Math.max(...lay.rowCenters) - Math.min(...lay.rowCenters) < 2, "code row on one line: " + JSON.stringify(lay.rowCenters));
        assert.equal(lay.codeLines, 1, "ZENO2027 on one line");
        assert.ok(lay.docScrollW <= lay.vw, `document scrolls sideways: ${lay.docScrollW} > ${lay.vw}`);
        assert.ok(lay.dlgScroll[0] <= lay.dlgScroll[1] && lay.dlgScroll[2] <= lay.dlgScroll[3], "pop-up scrolls: " + JSON.stringify(lay.dlgScroll));
        assert.ok(lay.cardScroll[0] <= lay.cardScroll[1] && lay.cardScroll[2] <= lay.cardScroll[3], "card scrolls: " + JSON.stringify(lay.cardScroll));
        assert.ok(lay.card[0] >= 15.5 && lay.card[1] >= 15.5 && lay.card[2] <= lay.vw - 15.5 && lay.card[3] <= lay.vh - 15.5, "card fully visible with the 16 px frame: " + JSON.stringify(lay.card));
        assert.deepEqual(lay.outside, [], "elements outside the card");
        assert.deepEqual(lay.textOverflow, [], "text too close to / beyond the card edges");
        assert.ok(lay.minGap >= 9.5, `element touches the card edge: ${lay.minGap}px (${lay.minGapEl})`);
        assert.ok(/^"?Zeno Cardo/.test(lay.fonts.ttl) && /^"?Zeno Cardo/.test(lay.fonts.sub) && /^"?Zeno Inter/.test(lay.fonts.body) && /^"?Zeno Inter/.test(lay.fonts.cta), JSON.stringify(lay.fonts));
        assert.equal(lay.faces.length, 5);
        assert.ok(lay.faces.every((f) => / loaded$/.test(f)), "fonts loaded before the first paint: " + lay.faces.join(", "));
        assert.ok(lay.imgOk, "photo loaded");
        for (const a of ASSETS) assert.ok(P.local.includes(a), "self-hosted asset requested: " + a);
        assert.ok(!P.outside.some((x) => /zeno|cardo|\.woff2?|\.otf|\.ttf/i.test(x)), "pop-up assets from a CDN: " + P.outside.join(", "));

        await shot(page, `${lang}-${SHOT_NAME[device]}-open.png`);

        // WhatsApp button opens wa.me with the exact pre-filled text.
        const [popup] = await Promise.all([page.context().waitForEvent("page"), page.locator("#zeno-promo .cta").click()]);
        await popup.waitForLoadState().catch(() => {});
        await popup.close();
        assert.equal(P.wa.length, 1, "one wa.me request");
        assert.equal(new URL(P.wa[0]).pathname, "/212661147610");
        assert.equal(waText(P.wa[0]), L.message);

        // 4. Close: × button on iPhone 16, Escape elsewhere.
        await page.bringToFront();
        if (device === "iphone16") await page.locator("#zeno-promo .x").click();
        else { await page.locator("#zeno-promo .x").focus(); await page.keyboard.press("Escape"); }
        await page.waitForFunction(() => !document.getElementById("zeno-promo"));
        const after = await promoState(page);
        assert.ok(!after.visible && !after.exists && !after.style, "pop-up gone after close");
        assert.equal(after.openDialogs, 0);

        // The rest of the page still works: the services dialog opens and closes.
        await page.locator(".svc-detail-trigger[data-service-dialog='transfers']").scrollIntoViewIfNeeded();
        await page.locator(".svc-detail-trigger[data-service-dialog='transfers']").click();
        await page.waitForFunction(() => document.getElementById("service-dialog").open);
        await page.locator("#service-dialog .service-dialog-close").click();
        await page.waitForFunction(() => !document.getElementById("service-dialog").open);

        // Reload = normal page.
        await page.reload({ waitUntil: "domcontentloaded" });
        assert.equal((await promoState(page)).exists, false, "no pop-up after reload");
        assert.deepEqual(P.errors, []);
      } finally { await P.ctx.close(); }
    });
  }
}

test("compact @media boundary: rules present in the injected CSS, active at 620 px, inactive at 621 px", async () => {
  const P = await open("iphone-se");
  const page = P.page;
  try {
    for (const [h, compact] of [[620, true], [621, false]]) {
      await page.setViewportSize({ width: 375, height: h });
      await openPromo(page, "/?zeno=1");
      const r = await page.evaluate(() => {
        const css = document.getElementById("zeno-promo-style").textContent;
        const card = document.querySelector("#zeno-promo .card");
        const arch = document.querySelector("#zeno-promo .arch").getBoundingClientRect().width;
        const inner = card.clientWidth - parseFloat(getComputedStyle(card).paddingLeft) - parseFloat(getComputedStyle(card).paddingRight);
        return { hasMQ: css.includes("@media (max-height:620px){#zeno-promo .card{padding:14px 18px 12px}#zeno-promo .arch{width:40%;margin-bottom:10px}"), ratio: arch / inner, pad: getComputedStyle(card).paddingTop, scroll: [document.getElementById("zeno-promo").scrollHeight, document.getElementById("zeno-promo").clientHeight] };
      });
      assert.ok(r.hasMQ, "promo-C compact media rules present");
      assert.ok(Math.abs(r.ratio - (compact ? 0.4 : 0.62)) < 0.01, h + ": arch ratio " + r.ratio);
      assert.equal(r.pad, compact ? "14px" : "20px");
      assert.ok(r.scroll[0] <= r.scroll[1], h + ": pop-up scrolls " + JSON.stringify(r.scroll));
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.getElementById("zeno-promo"));
    }
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

test("no ?zeno=1 → no pop-up, no promo CSS / fonts / photo downloaded (FR / EN, look-alike params)", async () => {
  const P = await open("iphone16");
  try {
    const cases = ["/", "/?zeno=true", "/?foo=1", "/?zeno=0", "/?zeno=", "/?Zeno=1", "/#zeno=1", "/?zenO=1", "/en/", "/en/?zeno=true", "/en/?foo=1", "/en/#zeno=1",
      "/mentions-legales.html?zeno=1", "/en/legal-notice.html?zeno=1"];
    for (const c of cases) {
      // A fresh tab per case: WebKit treats "/#…" after "/" as a same-document jump.
      const page = await P.ctx.newPage();
      page.on("pageerror", (e) => P.errors.push(c + ": " + String(e && e.message || e)));
      await goto(page, c);
      await page.waitForTimeout(250);
      const st = await promoState(page);
      assert.equal(st.exists, false, c + ": dialog injected");
      assert.equal(st.style, false, c + ": style injected");
      assert.equal(st.anyPromo, 0, c + ": promo markup");
      assert.equal(st.fontFaces, 0, c + ": promo @font-face declared");
      assert.equal(st.openDialogs, 0, c + ": a dialog is open");
      assert.equal(st.href, srv.origin + c, c + ": URL changed");
      if (c === "/") await shot(page, "fr-iphone16-no-param.png");
      await page.close();
    }
    for (const a of ASSETS) assert.ok(!P.local.includes(a), "downloaded without ?zeno=1: " + a);
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

test("served HTML: only the cache-busted script tag, on the two homes only; assets + licences shipped", () => {
  const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
  for (const [f, src] of [["index.html", "js/zeno-promo.js?v=20261130-promoC"], ["en/index.html", "../js/zeno-promo.js?v=20261130-promoC"]]) {
    const html = read(f);
    const hits = html.match(/zeno-promo|ZENO2027/g) || [];
    assert.equal(hits.length, 1, f + ": only the script tag mentions the promo");
    assert.ok(html.includes('<script src="' + src + '"></script>'), f + ": cache-busted script tag");
    assert.ok(html.indexOf("zeno-promo.js") > html.indexOf("config.js"), f + ": loaded after config.js");
    assert.ok(!/fonts\/zeno|Cardo/.test(html), f + ": no preload of the promo fonts");
  }
  for (const f of fs.readdirSync(ROOT).filter((x) => x.endsWith(".html")).concat(fs.readdirSync(path.join(ROOT, "en")).filter((x) => x.endsWith(".html")).map((x) => "en/" + x))) {
    if (f === "index.html" || f === "en/index.html") continue;
    assert.ok(!/zeno-promo/.test(read(f)), f + " must not load the promo");
  }
  for (const a of ASSETS.concat(["/fonts/zeno/OFL-Cardo.txt", "/fonts/zeno/OFL-Inter.txt"])) assert.ok(fs.statSync(path.join(ROOT, a)).size > 1000, a);
  const js = read("js/zeno-promo.js");
  assert.ok(!/googleapis|gstatic|cdn|\/usr\/share/i.test(js), "no CDN / system font path in the promo script");
  // The site's WhatsApp CTAs keep their config.js messages.
  assert.ok(!/ZENO2027/.test(read("js/config.js")) && !/ZENO2027/.test(read("js/main.js")));
});

test("other params and hash are kept when ?zeno=1 is removed; backdrop click closes", async () => {
  const P = await open("iphone16");
  const page = P.page;
  try {
    await openPromo(page, "/?utm_source=ig&zeno=1&x=a%20b#services");
    const u = new URL(page.url());
    assert.equal(u.search, "?utm_source=ig&x=a%20b");
    assert.equal(u.hash, "#services");
    await page.mouse.click(5, 5);
    await page.waitForFunction(() => !document.getElementById("zeno-promo"));
    await openPromo(page, "/en/index.html?zeno=1");
    assert.equal(await page.locator("#zeno-promo-title").textContent(), TEXTS.en.title);
    assert.equal(new URL(page.url()).search, "");
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

test("copy button: writes ZENO2027 to the clipboard, discreet aria-live feedback, drawing unchanged", async () => {
  for (const lang of ["fr", "en"]) {
    const P = await open("iphone16", { lang });
    const page = P.page;
    try {
      await page.addInitScript(() => {
        window.__copied = [];
        try { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t) => { window.__copied.push(t); return Promise.resolve(); } } }); } catch (e) {}
      });
      await openPromo(page, TEXTS[lang].path + "?zeno=1");
      const before = await page.locator("#zeno-promo .icb").boundingBox();
      await page.locator("#zeno-promo .icb").click();
      await page.waitForFunction((t) => document.querySelector("#zeno-promo [aria-live]").textContent === t, TEXTS[lang].copied);
      assert.deepEqual(await page.evaluate(() => window.__copied), ["ZENO2027"]);
      assert.deepEqual(await page.locator("#zeno-promo .icb").boundingBox(), before, "icon button unchanged");
      assert.equal(await page.locator("#zeno-promo .icb").textContent(), "");
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  }
});

test("copy button: real clipboard (WebKit) receives ZENO2027", async () => {
  const P = await open("iphone16");
  const page = P.page;
  try {
    await openPromo(page, "/?zeno=1");
    await page.locator("#zeno-promo .icb").click();
    await page.waitForFunction(() => document.querySelector("#zeno-promo [aria-live]").textContent !== "");
    // Paste into a scratch field to read back what WebKit really put on the system clipboard
    // (navigator.clipboard.readText is not permitted in headless WebKit).
    await page.evaluate(() => { const t = document.createElement("textarea"); t.id = "zeno-paste"; document.querySelector("#zeno-promo .card").appendChild(t); t.focus(); });
    await page.keyboard.press("Control+V");
    if (!(await page.inputValue("#zeno-paste"))) await page.keyboard.press("Meta+V");
    assert.equal(await page.inputValue("#zeno-paste"), "ZENO2027");
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

for (const lang of ["fr", "en"]) {
  test(`${lang.toUpperCase()}: cookie banner still works with ?zeno=1 (shown without consent, ${lang === "fr" ? "Accepter" : "Decline"} works after closing the pop-up)`, async () => {
    const L = TEXTS[lang];
    const P = await open("iphone-se", { lang, consent: false });
    const page = P.page;
    try {
      await openPromo(page, L.path + "?zeno=1");
      await page.locator(".vz-cookie").waitFor({ state: "attached" });
      // The modal sits above the banner while open (top layer).
      const top = await page.evaluate(() => { const c = document.querySelector(".vz-cookie .vz-accept").getBoundingClientRect(); const e = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); return !!(e && e.closest("#zeno-promo")) || !(e && e.closest(".vz-cookie")); });
      assert.ok(top, "pop-up above the cookie banner");
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.getElementById("zeno-promo"));
      const banner = page.locator(".vz-cookie");
      assert.ok(await banner.isVisible(), "cookie banner visible after closing");
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".vz-cookie")).zIndex), "9999");
      await page.getByRole("button", { name: lang === "fr" ? L.accept : L.refuse, exact: true }).click();
      await banner.waitFor({ state: "hidden" });
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("vz_consent_v1")));
      assert.equal(saved.ads, lang === "fr");
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}
