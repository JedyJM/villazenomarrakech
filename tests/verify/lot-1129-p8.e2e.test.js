// Lot 2026-11-29, pièce 8 : Stats (Résumé v1, Séjours v3, Services v3,
// Dépenses v2). WebKit (iPhone), sans réseau : /exec simulé par des réponses
// fictives (aucun nom réel). Horloge fixée au 29 novembre 2026.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { devices } = require("playwright");
const H = require("./helpers");
const { layoutProblems } = require("./layout");

let srv;
test.before(async () => { srv = await H.startServer("vercel"); });
test.after(async () => { await srv.close(); (await H.browser()).close(); });

const CLOCK = "2026-11-29T10:00:00+01:00";
// Montants en centimes (format du script). Données fictives.
const ZEN = [
  { id: "Z1", bien: "Villa Zen'O", portal: true, nom: "Exemple Un", arrival: "2026-10-03", departure: "2026-10-10", source: "Direct", tarif: 105000, totalVoyageur: 0, statut: "" },
  { id: "Z2", bien: "Villa Zen'O", portal: true, nom: "Exemple Deux", arrival: "2026-11-04", departure: "2026-11-09", source: "Airbnb", room: 80000, reduction: 0, hostFee: 12400, totalVoyageur: 92000, statut: "" },
  { id: "Z3", bien: "Villa Zen'O", portal: true, nom: "Exemple Trois", arrival: "2026-11-12", departure: "2026-11-18", source: "Booking.com", total: 90000, commission: 13500, bank: 1500, totalVoyageur: 0, statut: "" },
  { id: "Z4", bien: "Villa Zen'O", portal: true, nom: "Exemple Quatre", arrival: "2026-11-21", departure: "2026-11-27", source: "Airbnb", room: 96000, reduction: 0, hostFee: 14880, totalVoyageur: 110000, encaisse_le: "2026-11-26", poolDays: 3, poolRate: 6000, statut: "" },
  { id: "Z5", bien: "Villa Zen'O", portal: true, nom: "Exemple Cinq", arrival: "2026-12-20", departure: "2026-12-27", source: "Direct", tarif: 140000, totalVoyageur: 0, statut: "" },
  { id: "FAMDEMO2812", bien: "Villa Zen'O", portal: true, nom: "Famille Démo", arrival: "2026-11-01", departure: "2026-11-29", source: "Direct", tarif: 999900, totalVoyageur: 0, demo: true, statut: "" },
];
const OTHERS = [
  { bien: "M avenue", portal: false, source: "Booking.com", statut: "", arrival: "2026-11-06", departure: "2026-11-10", brut: 40000, frais: 6000, origine: "gmail" },
  { bien: "M avenue", portal: false, source: "Airbnb", statut: "", arrival: "2026-11-20", departure: "2026-11-28", brut: 72000, frais: 10800, origine: "gmail" },
  { bien: "Villa la tour", portal: false, source: "Airbnb", statut: "", arrival: "2026-07-03", departure: "2026-07-10", brut: 3850000, frais: 900000, devise: "MAD", origine: "gmail" },
  { bien: "Villa la tour", portal: false, source: "Booking.com", statut: "", arrival: "2026-11-12", departure: "2026-11-15", brut: 1200000, frais: 200000, devise: "DH", origine: "gmail" },
  { bien: "Villa la tour", portal: false, source: "Airbnb", statut: "annulée", arrival: "2026-11-16", departure: "2026-11-20", brut: 999900, frais: 0, devise: "MAD", origine: "gmail" },
];
// Demandes : total en € pour la restauration (comme le Sheet, l'Encaissement et le récap), en DH pour les prestataires (÷ 10).
const DEMANDES = [
  { id: "d1", service: "restauration", sous_type: "dinner", date: "2026-11-05", total: 240, status: "Confirmée" },
  { id: "d2", service: "transfert", sous_type: "arrival", date: "2026-11-04", total: 350, status: "Confirmée" },
  { id: "d3", service: "massage", sous_type: "decouverte", date: "2026-11-14", total: 900, status: "Confirmée" },
  { id: "d4", service: "activites", sous_type: "quad", date: "2026-11-22", total: 300, status: "Confirmée" },
  { id: "d5", service: "restauration", sous_type: "lunch", date: "2026-10-08", total: 150, status: "Confirmée" },
  { id: "d6", service: "menage", sous_type: "maison", date: "2026-11-06", total: "", status: "Envoyée" },
  { id: "d7", service: "restauration", sous_type: "dinner", date: "2026-11-23", total: 120, status: "Annulée" },
];
const EXP = [
  ["e1", "2026-11-01", "salaires", "", 1200], ["e2", "2026-11-08", "courses", "marché", 310, true], ["e3", "2026-11-15", "jardinier", "", 250],
  ["e4", "2026-11-18", "citerne", "", 210], ["e5", "2026-11-20", "menage", "", 150], ["e6", "2026-11-22", "fournitures", "", 90],
  ["e7", "2026-11-24", "reparations", "pompe de la piscine et filtre complet", 110, true], ["e8", "2026-11-25", "ordures", "", 30],
  ["e9", "2026-10-01", "salaires", "", 1200], ["e10", "2026-10-12", "courses", "", 280],
].map(([id, date, categorie, detail, eur, bill]) => ({ id, date, categorie, detail, montant_eur: eur, facture_url: bill ? "data:image/gif;base64,R0lGODlhAQABAAAAACw=" : "" }));

async function open(w, h, path) {
  const b = await H.browser();
  const ctx = await b.newContext(Object.assign({}, devices["iPhone 15"], { viewport: { width: w, height: h }, screen: { width: w, height: h }, locale: "fr-FR", timezoneId: "Africa/Casablanca" }));
  const log = [];
  await ctx.route("**/*", (r) => {
    const url = r.request().url();
    if (url.startsWith(srv.origin)) return r.continue();
    if (url.startsWith("https://script.google.com/macros/")) {
      const q = new URL(url).searchParams;
      const action = q.get("action") || "";
      log.push(action + (q.get("year") ? ":" + q.get("year") : ""));
      const body = action === "stays" ? { ok: true, stays: ZEN }
        : action === "stays-stats" ? { ok: true, stays: ZEN.concat(OTHERS) }
        : action === "demandes" ? { ok: true, items: DEMANDES }
        : action === "depenses" ? { ok: true, depenses: q.get("year") === "2026" ? EXP : [] }
        : { ok: true, items: [] };
      return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
    }
    return r.abort();
  });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date(CLOCK));
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(srv.origin + path);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errors, log };
}
async function ready(page) {
  await page.locator("[data-sync] [data-refresh]:not([disabled])").waitFor({ timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector("[data-no-data]"), null, { timeout: 20000 });
  await page.waitForTimeout(250);
}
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
const TEXTS = "main h1, main .tabs4 button, main .chips button, main .perbtn, main .sw2 button, main .k, main .kpi b, main .kpi .t, main .na-v, main .pl, main .tour-line span, main .tour-line button, main h2, main .sub, main .add, main .legend span, main .leg2 p, main .srcleg span, main .empty-card p, main .dbtn, main .dlist p, main [data-stamp], main [data-refresh], main .note, main .meta p, main .warn, main .rows .n, main .rows .v, main .rows .s, main .rows .v2, main .mtab th, main .mtab td, main .metrics .k, main .metrics b, main .tlab span, main .tlab em, main .eline .ttl, main .eline .when, main .eline b, main .addbtn, main .empty, .statut-sheet button, .bottom-nav a > span:last-child";
function targets(sel) {
  const out = [];
  document.querySelectorAll(sel).forEach((el) => {
    if (!el.getClientRects().length) return;
    const r = el.getBoundingClientRect();
    if (r.height < 44 - 0.5) out.push((el.textContent.trim() || el.getAttribute("aria-label")) + " " + Math.round(r.height) + " px");
  });
  return out;
}
const TARGETS = "main .tabs4 button, main .perbtn, main .sw2 button, main .dbtn, main [data-refresh], main .tour-line .go, main .add, main .addbtn, main .eline, .bottom-nav a";
const texts = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent.replace(/[  ]/g, " ").trim()), sel);
async function checks(page, label) {
  assert.deepEqual(await page.evaluate(oneLine, TEXTS), [], label + " : une ligne, 12 px, sans ellipse");
  assert.deepEqual(await page.evaluate(targets, TARGETS), [], label + " : cibles 44 px");
  assert.deepEqual(await layoutProblems(page, "main"), [], label + " : chevauchement / débordement");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), label + " : aucun débordement horizontal");
}
const fits = (page) => page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1);

for (const [w, h] of [[390, 844], [375, 667]]) {
  test("Stats Résumé v1 à " + w + "×" + h + " : quatre chiffres, La Tour à part en MAD, graphe sans mois futur, une ligne par texte", async () => {
    const P = await open(w, h, "/admin/stats.html?test=1");
    try {
      await ready(P.page);
      const v = await P.page.evaluate(() => ({
        header: !!document.querySelector(".site-header"),
        tabs: [...document.querySelectorAll(".tabs4 [role=tab]")].map((b) => b.textContent + (b.getAttribute("aria-selected") === "true" ? "*" : "")),
        chips: [...document.querySelectorAll(".chips button")].map((b) => b.textContent + (b.getAttribute("aria-pressed") === "true" ? "*" : "")),
        period: document.querySelector(".perbtn").textContent,
        sw: [...document.querySelectorAll(".sw2 button")].map((b) => b.textContent + (b.classList.contains("on") ? "*" : "")),
        fonts: [getComputedStyle(document.querySelector("main h1")).fontFamily, getComputedStyle(document.querySelector(".kpi .k")).fontFamily],
        bars: document.querySelectorAll(".gcard svg rect").length,
        dLabel: [...document.querySelectorAll(".gcard svg text")].filter((t) => t.textContent === "D").map((t) => t.getAttribute("fill"))[0],
        nLabel: [...document.querySelectorAll(".gcard svg text")].filter((t) => t.textContent === "N").map((t) => t.getAttribute("font-weight"))[0],
        exemple: /Exemple/.test(document.querySelector("main").innerText),
        dh: /\bDH\b/.test(document.querySelector("main").innerText),
        nav: [...document.querySelectorAll(".bottom-nav a")].map((a) => a.querySelector("span:last-child").textContent + (a.hasAttribute("aria-current") ? "*" : "")),
      }));
      assert.equal(v.header, false);
      assert.deepEqual(v.tabs, ["Résumé*", "Séjours", "Services", "Dépenses"]);
      assert.deepEqual(v.chips, ["Tous*", "Zen’O", "M Avenue", "La Tour"]);
      assert.equal(v.period.replace(/\s/g, " "), "Novembre 2026");
      assert.deepEqual(v.sw, ["Mois*", "Année"]);
      assert.match(v.fonts[0], /Cardo/);
      assert.match(v.fonts[1], /DM Sans/);
      assert.equal(v.bars, 22, "11 mois × 2 barres, décembre sans barre");
      assert.equal(v.dLabel, "#C9BBA8");
      assert.equal(v.nLabel, "600");
      assert.equal(v.exemple, false);
      assert.equal(v.dh, false, "jamais « DH » affiché");
      assert.deepEqual(v.nav, ["Aujourd’hui", "Demandes", "Séjours", "Stats*", "Réglages"]);
      // Novembre, Tous (€ : Zen'O + M Avenue). Net séjours : Zen'O 676 + 750 + 811,20 + M Avenue 340 + 612 = 3 189,20 € ;
      // services : repas 240 + transfert 35 + massage 90 + quad 30 + chauffage 180 = 575 € → 3 764 €.
      const k = await texts(P.page, ".kpi .k");
      const b = await texts(P.page, ".kpi b, .kpi .na-v");
      const t = await texts(P.page, ".kpi .t");
      assert.deepEqual(k, ["Recettes", "Dépenses", "Bénéfice", "Occupation"]);
      assert.deepEqual(b, ["3 764 €", "2 350 €", "1 414 €", "36 %"]);
      assert.match(t[0], /^\+\d+ % vs octobre$/);
      assert.equal(t[1], "+59 % vs octobre", "dépenses 2 350 € vs 1 480 €");
      assert.equal(await P.page.getAttribute(".kpi:nth-child(2) .t", "class"), "t dn", "une dépense qui augmente : pisé");
      assert.equal(t[3], "+28 pts vs octobre", "36 % vs 8 %");
      assert.equal((await texts(P.page, ".tour-line span"))[0], "La Tour · 10 000 MAD de recettes, à part");
      assert.deepEqual(await texts(P.page, ".leg2 p"), ["Salaires51 %", "Courses13 %", "Jardinier11 %", "Citerne9 %", "Autres16 %"]);
      assert.equal(await P.page.getAttribute(".gh .add", "href"), "depense.html?mois=2026-11");
      assert.equal(await P.page.locator(".srcleg span").count(), 4);
      assert.equal((await texts(P.page, "main .note"))[0], "Montants en €. La Tour est en MAD, jamais additionné.");
      await checks(P.page, "Résumé");
      await H.shot(P.page, "p8-resume-" + w + ".png");
      // Détails ouverts.
      await P.page.click("[data-details]");
      assert.equal(await P.page.getAttribute("[data-details]", "aria-expanded"), "true");
      assert.deepEqual((await texts(P.page, ".dlist p span")), ["Net des séjours", "Services (repas, chauffage…)", "Frais des plateformes", "Prix moyen par nuit", "Revenu par nuit disponible"]);
      assert.equal((await texts(P.page, ".dlist p b"))[1], "575 €");
      await checks(P.page, "Résumé, détails");
      // Filtre La Tour : tout en MAD, dépenses « à brancher ».
      await P.page.click(".tour-line .go");
      assert.equal(await P.page.getAttribute(".chips button.on", "data-bien"), "Villa la tour");
      assert.deepEqual(await texts(P.page, ".kpi b, .kpi .na-v"), ["10 000 MAD", "—", "—", "10 %"]);
      assert.equal(await P.page.locator(".kpi .pl").count(), 2);
      assert.equal((await texts(P.page, ".empty-card p"))[0], "Dépenses suivies pour Villa Zen’O seulement.");
      assert.equal((await texts(P.page, ".gcard .gh .sub"))[0], "2026 · en MAD");
      assert.equal(await P.page.locator(".gcard svg rect[fill='#9C4F33']").count(), 0, "une seule série (recettes)");
      assert.equal((await texts(P.page, "main .note"))[0], "Montants en dirhams (MAD), jamais additionnés aux euros.");
      assert.doesNotMatch(await P.page.locator("main").innerText(), /€/, "aucun euro avec le filtre La Tour");
      await checks(P.page, "Résumé, La Tour");
      await H.shot(P.page, "p8-resume-tour-" + w + ".png");
      // Année : tendance « — » (pas d'historique avant 2026).
      await P.page.click("[data-bien='Tous']");
      await P.page.click("[data-mode='annee']");
      assert.equal((await texts(P.page, ".perbtn"))[0], "Année 2026");
      assert.deepEqual(await texts(P.page, ".kpi .t"), ["—", "—", "—", "—"]);
      await checks(P.page, "Résumé, année");
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });

  test("Stats Séjours v3 à " + w + "×" + h + " : Mois (sources, biens) et Année (tableau Par mois, Total)", async () => {
    const P = await open(w, h, "/admin/stats.html?test=1&vue=sejours");
    try {
      await ready(P.page);
      assert.deepEqual(await texts(P.page, ".kpi .k"), ["Brut", "Frais plateformes", "Net (versé)", "Occupation"]);
      assert.equal(await P.page.getAttribute(".kpi:nth-child(2) b", "class"), "sm");
      assert.deepEqual(await texts(P.page, ".rows .n"), ["Airbnb", "Booking", "Direct", "Agences", "Famille", "Zen’O", "M Avenue", "La Tour"]);
      const rows = await texts(P.page, ".rows .row");
      assert.match(rows[2], /^Direct—Aucun séjour$/);
      assert.match(rows[7], /^La Tour10 000 MAD3 nuits · 10 %Prix moy\. 4 000 MAD$/, "La Tour dans sa devise : " + rows[7]);
      assert.match((await texts(P.page, ".meta p"))[0], /^\d+ séjours · moy\. [\d,]+ nuits · \d+ arr\. · \d+ dép\.$/);
      assert.equal((await texts(P.page, "main .note"))[0], "Séjours annulés exclus. € et MAD jamais additionnés.");
      assert.equal(await P.page.locator(".mtab").count(), 0, "pas de tableau en vue Mois");
      await checks(P.page, "Séjours, mois");
      await H.shot(P.page, "p8-sejours-mois-" + w + ".png");
      await P.page.click("[data-mode='annee']");
      assert.deepEqual(await texts(P.page, ".mtab thead th"), ["Mois", "Nuits", "Occ.", "Net versé"]);
      const months = await texts(P.page, ".mtab tbody tr");
      assert.equal(months.length, 12);
      assert.equal(months[11], "Déc.———", "décembre à venir : tirets");
      assert.ok(await P.page.locator(".mtab tbody tr:last-child").evaluate((e) => e.classList.contains("na")));
      const foot = await texts(P.page, ".mtab tfoot th, .mtab tfoot td");
      assert.equal(foot[0], "Total 2026");
      assert.equal(foot[2], "—", "pas de moyenne d'occupation inventée");
      await checks(P.page, "Séjours, année");
      await H.shot(P.page, "p8-sejours-annee-" + w + ".png");
      // Une ligne du tableau ouvre ce mois.
      await P.page.click(".mtab tbody tr:nth-child(10)");
      assert.equal((await texts(P.page, ".perbtn"))[0], "Octobre 2026");
      assert.equal(await P.page.locator(".mtab").count(), 0);
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });

  test("Stats Services v3 à " + w + "×" + h + " : Mois (semaines) et Année (12 mois), tient sur un écran à 390×844", async () => {
    const P = await open(w, h, "/admin/stats.html?test=1&vue=services");
    try {
      await ready(P.page);
      assert.equal(await P.page.locator(".chips").count(), 0, "Services : Zen'O seulement, pas de filtre");
      assert.deepEqual(await texts(P.page, ".kpi .k"), ["Repas", "Chauffage", "Massages & soins", "Transferts aéroport", "Activités", "Total services"]);
      assert.deepEqual(await texts(P.page, ".kpi b"), ["240 €", "180 €", "90 €", "35 €", "30 €", "575 €"]);
      assert.equal((await texts(P.page, ".kpi .t"))[0], "Quad 30 · Drom. 0");
      assert.equal((await texts(P.page, ".gcard .sub"))[0], "Par semaine · en €");
      assert.deepEqual(await P.page.evaluate(() => [...document.querySelectorAll(".gcard svg text")].map((t) => t.textContent).slice(-6)), ["1", "2–8", "9–15", "16–22", "23–29", "30"]);
      assert.equal((await texts(P.page, ".gcard .sub"))[1], "5 au total · délai —");
      assert.deepEqual(await texts(P.page, ".metrics .k"), ["Panier moyen", "Demandes / séjour"]);
      assert.equal((await texts(P.page, "main .note"))[0], "Occup. : Séjours. Coûts : Dépenses.");
      await checks(P.page, "Services, mois");
      if (w === 390) assert.ok(await fits(P.page), "Services mois : sans défilement à 390×844");
      await H.shot(P.page, "p8-services-mois-" + w + ".png");
      await P.page.click("[data-mode='annee']");
      assert.equal((await texts(P.page, ".gcard .sub"))[0], "Zen’O · en €");
      assert.equal(await P.page.locator(".gcard svg rect").count(), 22, "décembre sans barre");
      assert.equal(await P.page.getAttribute(".gcard svg", "aria-label"), "Repas et chauffage par mois, année 2026, jusqu’à novembre");
      await checks(P.page, "Services, année");
      if (w === 390) assert.ok(await fits(P.page), "Services année : sans défilement à 390×844");
      await H.shot(P.page, "p8-services-annee-" + w + ".png");
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });

  test("Stats Dépenses v2 à " + w + "×" + h + " : Mois (catégories, liste, trombone) et Année (Recettes, Dépenses, Marge, graphe)", async () => {
    const P = await open(w, h, "/admin/stats.html?test=1&vue=depenses");
    try {
      await ready(P.page);
      assert.equal(await P.page.getAttribute(".addbtn", "href"), "depense.html?mois=2026-11");
      assert.deepEqual(await texts(P.page, ".kpi .k"), ["Dépenses du mois", "Marge 2026"]);
      assert.deepEqual(await texts(P.page, ".kpi .t"), ["8 écritures", "année · Zen’O"]);
      assert.equal((await texts(P.page, ".kpi b"))[0], "2 350 €");
      assert.deepEqual(await texts(P.page, ".cat .tlab span:first-child"), ["Salaires", "Courses", "Jardinier", "Citerne", "Ménage supp.", "Fournitures", "Réparations", "Ordures"]);
      assert.equal(await P.page.locator(".eline").count(), 8);
      assert.equal(await P.page.locator(".eline [aria-label='Facture jointe']").count(), 2);
      assert.equal(await P.page.locator(".eline [aria-label='Sans facture']").count(), 6);
      assert.ok((await texts(P.page, ".eline .ttl")).includes("Réparations"), "détail trop long retiré (une ligne)");
      assert.equal((await texts(P.page, "main .note"))[0], "Zen’O seulement · en €. Recettes : séjours + services.");
      await checks(P.page, "Dépenses, mois");
      if (w === 390) assert.ok(await fits(P.page), "Dépenses mois : sans défilement à 390×844");
      await H.shot(P.page, "p8-depenses-mois-" + w + ".png");
      // Trombone : photo de la facture (existant), sans quitter l'écran.
      await P.page.click(".eline [aria-label='Facture jointe'] >> nth=0");
      assert.equal(await P.page.locator("[data-photo]").isVisible(), true);
      await P.page.click("[data-photo-close]");
      await P.page.click("[data-mode='annee']");
      assert.deepEqual(await texts(P.page, ".kpi .k"), ["Recettes", "Dépenses", "Marge"]);
      assert.equal((await texts(P.page, ".kpi b"))[1], "3 830 €");
      assert.deepEqual(await P.page.evaluate(() => [...document.querySelectorAll(".gcard svg text")].map((t) => t.textContent.replace(/\u00A0/g, " ")).slice(0, 4)), ["0", "1 k", "2 k", "3 k"]);
      assert.equal(await P.page.locator(".gcard svg rect").count(), 11, "décembre sans barre");
      assert.equal((await texts(P.page, ".gcard .sub"))[1], "3 830 € au total");
      await checks(P.page, "Dépenses, année");
      if (w === 390) assert.ok(await fits(P.page), "Dépenses année : sans défilement à 390×844");
      await H.shot(P.page, "p8-depenses-annee-" + w + ".png");
      // Feuille de période (existante) : années, puis mois en vue Mois.
      await P.page.click("[data-mode='mois']");
      await P.page.click("[data-open-period]");
      assert.equal(await P.page.getAttribute("[data-sheet]", "aria-label"), "Choisir le mois");
      assert.deepEqual(await P.page.evaluate(targets, ".statut-sheet button"), []);
      await P.page.click("[data-sheet] [data-smonth='2026-10']");
      assert.equal((await texts(P.page, ".perbtn"))[0], "Octobre 2026");
      assert.equal(await P.page.locator(".eline").count(), 2);
      assert.deepEqual(P.errors, []);
    } finally { await P.ctx.close(); }
  });
}

test("Stats : dépenses chargées par année (année affichée et précédente), Famille Démo jamais comptée", async () => {
  const P = await open(390, 844, "/admin/stats.html?test=1&vue=sejours");
  try {
    await ready(P.page);
    assert.ok(P.log.includes("depenses:2026"), P.log.join(","));
    await P.page.click("[data-open-period]");
    await P.page.click("[data-sheet] [data-year='2027']");
    await P.page.waitForFunction(() => true);
    await P.page.waitForTimeout(400);
    assert.ok(P.log.includes("depenses:2027"), P.log.join(","));
    assert.doesNotMatch(await P.page.locator("main").innerText(), /9\s?999/, "Famille Démo et séjour annulé hors stats");
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});
