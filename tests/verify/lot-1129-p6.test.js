// Lot 2026-11-29, pièce 6 : contrôles statiques (Fiche séjour v2, Modifier
// la réservation v1, Nouvelle réservation resa-A-ajuste) et script
// (Code.gs staging : stay-link cancel, heures, save-other-stay).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createBackend, STAY_ID } = require("./backend");
const ROOT = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("pages : polices locales, plus d'en-tête Administration ni badge Exemple, maquettes", () => {
  for (const f of ["admin/sejour.html", "admin/nouveau.html", "admin/modifier.html"]) {
    const html = read(f);
    assert.doesNotMatch(html, /fonts\.googleapis|Playfair|site-header|Administration|Exemple/, f);
    assert.match(html, /<body class="page-(fiche|resa) zen"/, f);
  }
  const nouveau = read("admin/nouveau.html");
  const modifier = read("admin/modifier.html");
  assert.match(nouveau, /<h1>Nouvelle réservation<\/h1>/);
  assert.match(modifier, /<h1>Modifier la réservation<\/h1>/);
  // Choix du bien (Chief) : nouvelle réservation seulement.
  assert.deepEqual([...nouveau.matchAll(/data-bien="([^"]+)"/g)].map((m) => m[1]), ["Villa Zen'O", "M avenue", "Villa la tour"]);
  assert.doesNotMatch(modifier, /data-bien=/);
  for (const html of [nouveau, modifier]) {
    assert.match(html, /<small>Tél\.<\/small>/);
    // Cases « Arrivée à / Départ à » retirées (Jedy 29/11 20:26).
    assert.doesNotMatch(html, /arrivalTime|departureTime|Arrivée à|Départ à/);
    assert.match(html, /Adultes<em>12 ans et plus<\/em>/);
    assert.match(html, /Enfants<em>4–11 ans<\/em>/);
    assert.match(html, /role="switch" aria-checked="false" aria-label="Petit-déjeuner offert"/);
    assert.doesNotMatch(html, /repas à 50/);
    for (const img of ["extra-the", "extra-piscine", "extra-jacuzzi"]) assert.ok(html.includes('src="img/' + img + '.svg"'), img);
  }
  // Prolonger, Désactiver, Annuler le séjour : sur Modifier seulement.
  assert.match(modifier, /data-prolong>Prolonger</);
  assert.match(modifier, /data-stop>Désactiver</);
  assert.match(modifier, /data-cancel>Annuler le séjour</);
  assert.match(modifier, /role="dialog" aria-modal="true" aria-labelledby="cs-t"/);
  assert.doesNotMatch(nouveau, /data-prolong|data-stop|data-cancel/);
  for (const f of ["extra-the", "extra-piscine", "extra-jacuzzi"]) assert.match(read("admin/img/" + f + ".svg"), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d+ \d+"><path /);
});

test("stays.js : logique gardée (save-stay, stay-link prolong / deactivate, wa.me), annulation, autres biens, défauts 60 / 35 €", () => {
  const js = read("admin/js/stays.js");
  const css = read("admin/css/admin.css");
  assert.match(js, /action: "save-stay"/);
  assert.match(js, /action: "save-other-stay"/);
  assert.match(js, /action: "stay-link"/);
  assert.match(js, /"prolong"\);/);
  assert.match(js, /"deactivate"\);/);
  assert.match(js, /\{ statut: "annulée", lien_actif: false \}, "cancel"/);
  assert.match(js, /"Bonjour " \+ firstName\(stay\.nom\) \+ ", votre espace invité Villa Zen’O : " \+ portalUrl\(stay\)/);
  assert.match(js, /target="_blank" rel="noopener">Envoyer le lien</);
  assert.match(js, /aria-label="Copier le lien"/);
  assert.match(js, /href="modifier\.html\?id=/);
  assert.match(js, /encaissement\.html\?sejour=/);
  assert.match(js, />À régler à la villa</);
  assert.match(js, /var POOL_RATE = 6000;/);
  assert.match(js, /var JACUZZI_RATE = 3500;/);
  assert.match(js, /heure_arrivee: stay\.arrivalTime/);
  // Direct : l'e-mail de confirmation reste après l'enregistrement.
  assert.match(js, /stay\.source === "Direct" \? "email\.html\?id=" : "sejour\.html\?id="/);
  // Les 3 boutons du bas : même largeur (Jedy 14 h 46).
  assert.match(css, /\.resa-v2 \.acts-row \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.resa-v2 \.acts-row button \{ height: 44px;/);
});

const gasPost = (b, o) => JSON.parse(b.box.ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ token: "test", test: "1" }, o)) } }).text);

test("script : stay-link cancel → statut annulée, lien coupé, ligne gardée ; refusé hors séjour connu", () => {
  const b = createBackend();
  assert.deepEqual(gasPost(b, { action: "stay-link", id: STAY_ID, op: "cancel" }), { ok: true });
  const row = b.stayRow(STAY_ID);
  assert.equal(row.statut, "annulée");
  assert.equal(row.lien_actif, false);
  assert.ok(row.date_arrivee && row.nom, "dates et nom gardés");
  assert.equal(gasPost(b, { action: "stay-link", id: "inconnu", op: "cancel" }).ok, false);
  const list = JSON.parse(b.box.ctx.doGet({ parameter: { action: "stays", token: "test", test: "1" } }).text).stays;
  assert.equal(list.find((s) => s.id === STAY_ID).statut, "annulée");
});

test("script : heures facultatives enregistrées et relues (HH:MM), vides sinon", () => {
  const b = createBackend();
  const base = { nom: "Exemple Heures", date_arrivee: "2027-01-02", date_depart: "2027-01-05", source: "Direct", direct_tarif: 500, adultes: 2 };
  gasPost(b, { action: "save-stay", stay: Object.assign({ booking_id: "h1", heure_arrivee: "16:30", heure_depart: "11:00" }, base) });
  gasPost(b, { action: "save-stay", stay: Object.assign({ booking_id: "h2", heure_arrivee: "n'importe" }, base) });
  assert.deepEqual([b.stayRow("h1").heure_arrivee, b.stayRow("h1").heure_depart], ["16:30", "11:00"]);
  assert.deepEqual([b.stayRow("h2").heure_arrivee, b.stayRow("h2").heure_depart], ["", ""]);
  const list = JSON.parse(b.box.ctx.doGet({ parameter: { action: "stays", token: "test", test: "1" } }).text).stays;
  const h1 = list.find((s) => s.id === "h1");
  assert.deepEqual([h1.arrivalTime, h1.departureTime], ["16:30", "11:00"]);
});

test("script : save-other-stay → ligne stats dans « Réservations autres biens » (sans nom ni téléphone, MAD pour Villa la tour), jamais dans Réservations", () => {
  const b = createBackend();
  const before = b.box.sheets["Réservations"].rows.length;
  const r = gasPost(b, { action: "save-other-stay", stay: { booking_id: "t1", bien: "Villa la tour", nom: "Ne pas garder", telephone: "+33 6 00 00 00 00", date_arrivee: "2027-07-02", date_depart: "2027-07-09", source: "Airbnb", airbnb_frais_chambre: 20000, airbnb_reduction: 1000, airbnb_frais_service: 3000, airbnb_gain: 16000, adultes: 4, enfants: 2 } });
  assert.deepEqual(r, { ok: true, id: "t1" });
  gasPost(b, { action: "save-other-stay", stay: { booking_id: "t1", bien: "Villa la tour", date_arrivee: "2027-07-02", date_depart: "2027-07-09" } });
  gasPost(b, { action: "save-other-stay", stay: { booking_id: "m1", bien: "M avenue", date_arrivee: "2027-03-02", date_depart: "2027-03-04", source: "Booking", booking_montant: 300, booking_net: 250, adultes: 2 } });
  const rows = b.box.sheets["Réservations autres biens"].rows;
  const head = rows[0];
  const obj = (r) => Object.fromEntries(head.map((h, i) => [h, r[i]]));
  assert.equal(rows.length, 3, "une ligne par séjour, pas de doublon au deuxième envoi");
  const t1 = obj(rows[1]);
  assert.deepEqual([t1.bien, t1.nuits, t1.voyageurs, t1.brut, t1.frais, t1.net, t1.devise, t1.portail, t1.origine], ["Villa la tour", 7, 6, 19000, 3000, 16000, "MAD", "non", "test"]);
  assert.ok(!head.includes("nom") && !head.includes("telephone"));
  assert.ok(!JSON.stringify(rows).includes("Ne pas garder"));
  const m1 = obj(rows[2]);
  assert.deepEqual([m1.bien, m1.brut, m1.frais, m1.net, m1.devise], ["M avenue", 300, 50, 250, "EUR"]);
  assert.equal(b.box.sheets["Réservations"].rows.length, before, "rien dans Réservations");
  // Garde-fous : autre bien inconnu refusé ; save-stay refuse un bien non Zen'O.
  assert.deepEqual(gasPost(b, { action: "save-other-stay", stay: { booking_id: "x", bien: "Autre", date_arrivee: "2027-07-02", date_depart: "2027-07-09" } }), { ok: false, error: "bien" });
  assert.deepEqual(gasPost(b, { action: "save-stay", stay: { booking_id: "x2", bien: "M avenue", nom: "X", date_arrivee: "2027-07-02", date_depart: "2027-07-09" } }), { ok: false, error: "bien" });
  assert.equal(b.stayRow("x2"), null);
  // Stats (stays-stats) : les lignes test n'entrent jamais.
  const stats = JSON.parse(b.box.ctx.doGet({ parameter: { action: "stays-stats", token: "test", test: "1" } }).text);
  assert.ok(!(stats.stays || []).some((s) => s.bien === "Villa la tour"));
});
