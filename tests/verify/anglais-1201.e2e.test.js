// Portail invité en anglais (01/12) : sur guest/en/, ce qui part à la feuille
// (corps du POST /exec : details, details.resume, sous_type, destinataire) et
// le WhatsApp prérempli vers les prestataires restent en FRANÇAIS, à
// l'identique de la page française pour la même demande. L'écran, lui, est
// en anglais. Aucun appel réseau réel : le /exec est intercepté (réponse
// { ok: true } locale), wa.me est capturé, tout le reste est coupé.
"use strict";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const H = require("./helpers");

let srv;
before(async () => { srv = await H.startServer("vercel"); });
after(async () => { await srv.close(); const b = await H.browser(); await b.close(); });

function fakeExec() {
  const posts = [];
  return {
    posts,
    route(route) {
      const req = route.request();
      if (req.method() === "POST") {
        try { posts.push(JSON.parse(req.postData() || "{}")); } catch (e) { posts.push({ bad: req.postData() }); }
      }
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    },
  };
}

// Toutes les valeurs texte d'un objet (pas les clés : « people » est un nom de champ).
function values(o, out) {
  out = out || [];
  if (typeof o === "string") out.push(o);
  else if (o && typeof o === "object") Object.keys(o).forEach((k) => values(o[k], out));
  return out;
}

// Ce qui varie d'un envoi à l'autre (id, jeton, horodatage, lien Confirmer).
function stable(payload) {
  const p = JSON.parse(JSON.stringify(payload));
  delete p.id; delete p.token; delete p.date_creation; delete p.k;
  if (p.details) {
    delete p.details.token;
    if (p.details.message) p.details.message = p.details.message.replace(/\/c\/[0-9a-z]+-[0-9a-z]+/g, "/c/ID-TOKEN");
  }
  return p;
}

const D = H.day(3);
const SCENARIOS = {
  menage: { page: "menage.html", run: async (p) => {
    await H.setField(p, "[data-menage-form] [name='date']", D);
    await p.click("[data-menage-form] button[type='submit']");
  } },
  piscine: { page: "piscine.html", run: async (p) => {
    await p.click("[data-clean='jardin']");
    await H.setField(p, "[data-pool-form] [name='date']", D);
    await p.click("[data-pool-form] button[type='submit']");
  } },
  activites: { page: "activites.html", run: async (p) => {
    await p.click('[data-count="quad1"][data-dir="1"]');
    await p.click('[data-count="quad2"][data-dir="1"]');
    await H.setField(p, "[data-activity-form] [name='date']", D);
    await H.setField(p, "[data-activity-form] [name='time']", "09:30");
    await p.click("[data-activity-form] [data-comment-toggle]");
    await p.fill("[data-activity-form] [name='comment']", "Casques enfants");
    await p.click("[data-activity-form] button[type='submit']");
  } },
  massage: { page: "massage.html", run: async (p) => {
    await p.click('.soin[data-soin="decouverte"] .soin-pick');
    await H.setField(p, "[data-massage-form] [name='date']", D);
    await H.setField(p, "[data-massage-form] [name='time']", "16:00");
    await p.click("[data-massage-form] button[type='submit']");
  } },
  restauration: { page: "restauration.html", run: async (p) => {
    await p.click('[data-meal="breakfast"]');
    await p.click('[data-bf-tab="oeufs"]');
    await p.click('[data-egg="brouille"][data-dir="1"]');
    await p.click('[data-bf-tab="supplements"]');
    await p.click('[data-extra="fruit_bowl"]');
    await H.setField(p, "[data-meal-form] [name='date']", D);
    await p.selectOption("[data-meal-form] [name='time']", "08:00");
    await p.click("[data-meal-form] button[type='submit']");
  } },
  dinner: { page: "restauration.html", run: async (p) => {
    await p.click('[data-meal="dinner"]');
    await p.click('[data-menu-list="poulet"] .dish:first-child [data-dish-step="1"]');
    await H.setField(p, "[data-meal-form] [name='date']", D);
    await p.fill("[data-meal-form] [name='allergies']", "Sans arachides");
    await p.click("[data-meal-form] button[type='submit']");
  } },
  transfert: { page: "transfert.html", run: async (p) => {
    await H.setField(p, "[data-transfer-form] [name='date']", D);
    await H.setField(p, "[data-transfer-form] [name='time']", "15:30");
    await p.fill("[data-transfer-form] [name='flight_number']", "AT800");
    await p.fill("[data-transfer-form] [name='origin_city']", "London");
    await p.click('[data-step="baby"][data-dir="1"]');
    await p.click("[data-transfer-submit]");
  } },
  ville: { page: "transfert.html", run: async (p) => {
    await p.click('[data-show="city"]');
    await H.setField(p, "[data-city-form] [name='date']", D);
    await H.setField(p, "[data-city-form] [name='time']", "20:00");
    await p.fill("[data-city-form] [name='destination']", "Nomad");
    await p.click("[data-city-form] button[type='submit']");
  } },
  location: { page: "transfert.html", run: async (p) => {
    await p.click('[data-show="rental"]');
    await H.setField(p, "[data-rental-form] [name='start_date']", D);
    await H.setField(p, "[data-rental-form] [name='pickup_time']", "09:00");
    await H.setField(p, "[data-rental-form] [name='end_date']", H.day(5));
    await H.setField(p, "[data-rental-form] [name='return_time']", "18:00");
    await p.click("[data-rental-form] input[name='car_type'][value='4x4']", { force: true });
    await p.click("[data-rental-form] input[name='delivery'][value='airport']", { force: true });
    await p.click("[data-rental-form] input[name='usage'][value='excursion']", { force: true });
    await p.click("[data-rental-form] button[type='submit']");
  } },
};

async function send(lang, name) {
  const exec = fakeExec();
  const P = await H.phone(srv.origin, exec);
  try {
    const sc = SCENARIOS[name];
    await P.page.goto(srv.origin + (lang === "en" ? "/guest/en/" : "/guest/") + sc.page);
    await P.page.waitForLoadState("load");
    await sc.run(P.page);
    await P.page.locator("[data-confirm]:not([hidden]) [data-send-status].is-ok").waitFor({ timeout: 15000 });
    const screen = await P.page.locator("[data-confirm]").innerText();
    assert.deepEqual(P.errors, [], lang + " " + name + " : erreur JS");
    // Avec WhatsApp, la même écriture est redemandée au retour (même id : le script ne l'écrit qu'une fois).
    assert.ok(exec.posts.length >= 1, lang + " " + name + " : envoi");
    assert.ok(exec.posts.every((x) => x.id === exec.posts[0].id), lang + " " + name + " : une seule demande (même id)");
    return { payload: exec.posts[0], wa: P.wa.map(H.waText), screen };
  } finally {
    await P.ctx.close();
  }
}

// Mots anglais qui ne doivent jamais partir chez le personnel / les prestataires.
const ENGLISH = /\b(Meal|Time|Guests?|Adults?|Children|Eggs|Boiled|Scrambled|Fried|Breakfast|Lunch|Dinner|Pickup|Return|Delivery|Driving|Car|Vehicles?|Passengers|Bags|Journey|Activity|Duration|Area|Maintenance|Pool|Garden|Housekeeping|Bedrooms|whole house|Dry scrub|Discovery|treatment|people|person|supplement|fruit platter|City car|At the|Day trips|Airport transfer|Estimated)\b|€\d/;

for (const name of Object.keys(SCENARIOS)) {
  test("anglais 01/12 — " + name + " : feuille et WhatsApp en français, identiques à la page française ; écran en anglais", async () => {
    const fr = await send("fr", name);
    const en = await send("en", name);
    assert.deepEqual(stable(en.payload), stable(fr.payload), name + " : corps du POST identique FR / EN");
    for (const v of values(en.payload)) assert.doesNotMatch(v, ENGLISH, name + " : rien d'anglais vers la feuille (« " + v + " »)");
    assert.ok(en.payload.details && en.payload.details.resume, name + " : résumé présent");
    assert.equal(en.wa.length, fr.wa.length, name + " : même nombre de WhatsApp");
    en.wa.forEach((t, i) => {
      const norm = (s) => s.replace(/\/c\/[0-9a-z]+-[0-9a-z]+/g, "/c/ID-TOKEN");
      assert.equal(norm(t), norm(fr.wa[i]), name + " : WhatsApp prestataire identique (français)");
      assert.doesNotMatch(t, ENGLISH, name + " : WhatsApp sans anglais");
    });
    // Écran anglais (confirmation v1b) et écran français inchangé.
    assert.match(en.screen, /Your request has been received/, name + " : confirmation anglaise");
    assert.match(en.screen, /Your request has reached the villa\./);
    assert.doesNotMatch(en.screen, /Votre demande|Demande enregistrée|Retour à|Voir mes demandes/, name + " : pas de français à l'écran anglais");
    assert.match(fr.screen, /Votre demande est bien reçue/);
    assert.match(fr.screen, /Demande enregistrée par la villa\./);
  });
}

test("anglais 01/12 — Restauration : prix « €7.50 » et heures « 9:30 » à l'écran anglais, plats en français", async () => {
  const exec = fakeExec();
  const P = await H.phone(srv.origin, exec);
  try {
    await P.page.goto(srv.origin + "/guest/en/restauration.html");
    await P.page.waitForLoadState("load");
    const options = await P.page.locator("[name='time'] option").allInnerTexts();
    assert.deepEqual(options.slice(0, 3), ["Choose", "12:00", "12:30"]);
    await P.page.click('[data-meal="breakfast"]');
    const bf = await P.page.locator("[name='time'] option").allInnerTexts();
    assert.ok(bf.includes("9:30") && bf.some((o) => /^8:00 · \+ €10$/.test(o)), bf.join(" | "));
    assert.match(await P.page.locator("[data-lead-price]").innerText(), /^€\d+(\.\d\d)?$/);
    assert.match(await P.page.locator("[data-meal-hours]").innerText(), /Served from 7:00 to 11:30\.[\s\S]*Before 9:00, a €10 supplement applies\./);
    await P.page.click('[data-meal="lunch"]');
    assert.equal(await P.page.locator('[data-menu-list="poulet"] .dish:first-child > span').first().innerText(), "Tajine poulet aux olives");
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});

test("anglais 01/12 — coquille : barre et Contacts en anglais, liens vers les pages en/ ; sélecteur sur l'accueil seulement, sans mémoire", async () => {
  const exec = fakeExec();
  const P = await H.phone(srv.origin, exec);
  try {
    await P.page.goto(srv.origin + "/guest/en/menage.html");
    await P.page.waitForLoadState("load");
    const nav = await P.page.locator(".nav").innerText();
    assert.match(nav.replace(/\s+/g, " "), /Home Requests Access Contacts Mehdi/);
    assert.equal(await P.page.locator('.nav [data-nav="demandes"]').getAttribute("href"), "demandes.html");
    assert.equal(await P.page.locator('.nav [data-nav="acces"]').getAttribute("aria-label"), "Getting to the villa");
    await P.page.click("[data-open-contacts]");
    assert.match(await P.page.locator("#contacts-dialog").innerText(), /Useful contacts[\s\S]*Emergencies[\s\S]*Royal Gendarmerie/i);
    assert.equal(await P.page.locator(".lang-switch").count(), 0, "pas de sélecteur sur une page intérieure");
    await P.page.goto(srv.origin + "/guest/en/");
    await P.page.click('.lang-switch a[hreflang="fr"]');
    await P.page.waitForURL(/\/guest\/$/);
    assert.equal(await P.page.evaluate(() => document.documentElement.lang), "fr");
    await P.page.click('.lang-switch a[hreflang="en"]');
    await P.page.waitForURL(/\/guest\/en\/$/);
    assert.equal(await P.page.evaluate(() => document.documentElement.lang), "en");
    const stored = await P.page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => /lang/i.test(k))));
    assert.equal(stored, "[]", "aucune langue mémorisée");
    await P.page.goto(srv.origin + "/guest/en/transfer.html?x=1");
    await P.page.waitForURL(/\/guest\/en\/transfert\.html\?x=1$/);
    assert.deepEqual(P.errors, []);
  } finally { await P.ctx.close(); }
});
