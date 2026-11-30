// Correctifs 2026-11-30, pièce 3 : lien invité court /g/<code>.
// Script réel (VZ_GAS_CODE) dans le harnais : génération du code (format,
// longueur, unicité, régénération), résolution publique action=resolve,
// réponse neutre identique à une mauvaise clé, aucune fuite d'un autre séjour.
// Aucune donnée réelle, aucun appel Google.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createBackend, addDays, keyOf } = require("./backend");

const CODE_RE = /^[0-9abcdefghjkmnpqrstvwxyz]{12}$/;
const OTHER = "OTH3011QZ";
const LATOUR = "TOUR3011";

function setup(opts) {
  const b = createBackend(Object.assign({
    session: "google",
    realShape: true,
    stays: [
      { booking_id: OTHER, nom: "Paul Martin", date_arrivee: addDays(-2), date_depart: addDays(5), source: "Booking", adultes: 2, bien: "Villa Zen'O", origine: "admin", lien_actif: true },
      { booking_id: LATOUR, nom: "Autre Bien", date_arrivee: addDays(-2), date_depart: addDays(5), source: "Booking", adultes: 2, bien: "Villa la tour", origine: "admin", lien_actif: true },
    ],
  }, opts || {}));
  const c = b.box.ctx;
  const post = (body, token) => JSON.parse(c.doPost({ postData: { contents: JSON.stringify(Object.assign({ token: token === undefined ? b.GOOGLE_TOKEN : token }, body)) } }).text);
  const get = (params) => JSON.parse(c.doGet({ parameter: params }).text);
  const code = (id, op) => post({ action: "stay-link", id, op: op || "code" });
  const resolve = (value) => get({ action: "resolve", code: value });
  // Réponse actuelle d'un lien ?stay=&k= avec une mauvaise clé.
  const wrongKey = () => get({ action: "list", stay: b.STAY_ID, k: "0000000000000000" });
  const setCell = (id, header, value) => {
    const rows = b.box.sheets["Réservations"].rows;
    const col = rows[0].indexOf(header);
    assert.ok(col >= 0, header);
    rows.find((r) => String(r[0]) === id)[col] = value;
  };
  return { b, c, post, get, code, resolve, wrongKey, setCell };
}

test("stay-link code : 12 caractères base32 Crockford minuscule, stocké dans lien_code, stable", () => {
  const s = setup();
  const r = s.code(s.b.STAY_ID);
  assert.equal(r.ok, true);
  assert.match(r.code, CODE_RE);
  assert.equal(s.b.stayRow(s.b.STAY_ID).lien_code, r.code, "colonne lien_code ajoutée et remplie");
  // Pas de i, l, o, u ; ni nom, ni date, ni id du séjour.
  assert.doesNotMatch(r.code, /[ilou]/);
  assert.ok(!r.code.includes(s.b.STAY_ID.toLowerCase().slice(0, 4)));
  // Deuxième demande : le même code (pas de régénération implicite).
  assert.deepEqual(s.code(s.b.STAY_ID), { ok: true, code: r.code });
});

test("génération : aléatoire (getUuid), ≥ 50 bits, unique sur 5 000 tirages, tout l'alphabet", () => {
  const s = setup();
  assert.ok(s.c.LINK_CODE_LEN * 5 >= 50, "entropie");
  const seen = new Set();
  const chars = new Set();
  for (let i = 0; i < 5000; i++) {
    const v = s.c.linkCodeNew_();
    assert.match(v, CODE_RE);
    seen.add(v);
    for (const ch of v) chars.add(ch);
  }
  assert.equal(seen.size, 5000);
  assert.equal(chars.size, 32, "les 32 symboles apparaissent (pas de biais grossier)");
  // Même séjour dans deux scripts : codes différents (rien de dérivable).
  assert.notEqual(setup().code(s.b.STAY_ID).code, setup().code(s.b.STAY_ID).code);
  // Le script n'utilise pas Math.random pour le code.
  const src = s.c.linkCodeNew_.toString();
  assert.match(src, /Utilities\.getUuid\(\)/);
  assert.doesNotMatch(src, /Math\.random/);
});

test("unicité : un code déjà pris par un autre séjour n'est jamais réattribué", () => {
  const s = setup();
  const taken = s.code(OTHER).code;
  const real = s.c.linkCodeNew_;
  let n = 0;
  s.c.linkCodeNew_ = () => (n++ === 0 ? taken : real());
  const mine = s.code(s.b.STAY_ID).code;
  assert.notEqual(mine, taken);
  assert.equal(n, 2);
  assert.equal(s.resolve(taken).stay, OTHER);
});

test("régénérer : nouveau code, l'ancien ne marche plus", () => {
  const s = setup();
  const first = s.code(s.b.STAY_ID).code;
  const r = s.code(s.b.STAY_ID, "regenerate");
  assert.equal(r.ok, true);
  assert.match(r.code, CODE_RE);
  assert.notEqual(r.code, first);
  assert.deepEqual(s.resolve(first), s.wrongKey());
  assert.deepEqual(s.resolve(r.code), { ok: true, stay: s.b.STAY_ID, k: s.b.key });
});

test("resolve OK : id + clé k existante, rien d'autre ; majuscules acceptées ; l'ancien lien marche", () => {
  const s = setup();
  const v = s.code(s.b.STAY_ID).code;
  const r = s.resolve(v);
  assert.deepEqual(r, { ok: true, stay: s.b.STAY_ID, k: s.b.key });
  assert.deepEqual(Object.keys(r).sort(), ["k", "ok", "stay"]);
  assert.deepEqual(s.resolve(" " + v.toUpperCase() + " "), r);
  // Repli : un ancien client qui envoie encore c= (refusé par Google en ligne, lu par le script).
  assert.deepEqual(s.get({ action: "resolve", c: v }), r);
  // La clé renvoyée ouvre le séjour comme un lien ?stay=&k= (inchangé).
  const list = s.get({ action: "list", stay: r.stay, k: r.k });
  assert.equal(list.ok, true);
  assert.equal(list.stay.nom, s.b.GUEST);
});

test("réponse neutre : inconnu, mal formé, désactivé, expiré, annulé, autre bien = mauvaise clé", () => {
  const s = setup();
  const neutral = s.wrongKey();
  assert.deepEqual(neutral, { ok: false, error: "invalid_link" });
  const mine = s.code(s.b.STAY_ID).code;
  const bad = ["zzzzzzzzzzzz", "0000000000000", "abc", "", "ilouilouilou", mine.slice(0, 11), mine + "a", mine.slice(0, 11) + "!", "../" + mine, null, undefined];
  for (const v of bad) assert.deepEqual(s.resolve(v), neutral, "code " + JSON.stringify(v));
  assert.deepEqual(s.get({ action: "resolve" }), neutral);

  // Désactivé (lien_actif false).
  s.setCell(s.b.STAY_ID, "lien_actif", false);
  assert.deepEqual(s.resolve(mine), neutral);
  s.setCell(s.b.STAY_ID, "lien_actif", true);
  assert.equal(s.resolve(mine).ok, true);
  // Expiré par lien_expire_le.
  s.setCell(s.b.STAY_ID, "lien_expire_le", addDays(-1));
  assert.deepEqual(s.resolve(mine), neutral);
  s.setCell(s.b.STAY_ID, "lien_expire_le", "");
  // Expiré par départ + 3 jours.
  s.setCell(s.b.STAY_ID, "date_depart", addDays(-4));
  assert.deepEqual(s.resolve(mine), neutral);
  s.setCell(s.b.STAY_ID, "date_depart", addDays(-3));
  assert.equal(s.resolve(mine).ok, true, "dernier jour encore ouvert, comme le lien actuel");
  // Séjour annulé (statut annulée + lien coupé, action admin existante).
  assert.equal(s.post({ action: "stay-link", id: s.b.STAY_ID, op: "cancel" }).ok, true);
  assert.deepEqual(s.resolve(mine), neutral);
  // Un code posé à la main sur une ligne d'un autre bien ne s'ouvre pas.
  s.setCell(LATOUR, "lien_code", "abcdefghjkmn");
  assert.deepEqual(s.resolve("abcdefghjkmn"), neutral);
});

test("format vérifié avant toute lecture de la Sheet", () => {
  const s = setup();
  let reads = 0;
  const book = s.c.book_;
  s.c.book_ = function () { reads += 1; return book.apply(this, arguments); };
  for (const v of ["abc", "ilouilouilou", "", "x".repeat(400)]) s.resolve(v);
  assert.equal(reads, 0);
  s.resolve("zzzzzzzzzzzz");
  assert.equal(reads, 1, "un code bien formé lit la Sheet (contrôle du test)");
});

test("aucune fuite : chaque code n'ouvre que son séjour ; le code n'est donné qu'à l'admin avec la clé", () => {
  const s = setup();
  const a = s.code(s.b.STAY_ID).code;
  const o = s.code(OTHER).code;
  assert.notEqual(a, o);
  assert.deepEqual(s.resolve(a), { ok: true, stay: s.b.STAY_ID, k: keyOf(s.b.STAY_ID) });
  assert.deepEqual(s.resolve(o), { ok: true, stay: OTHER, k: keyOf(OTHER) });
  // Portail : action=list ne renvoie jamais lien_code.
  const list = s.get({ action: "list", stay: OTHER, k: keyOf(OTHER) });
  assert.equal(list.ok, true);
  assert.ok(!("lien_code" in list.stay));
  assert.ok(!JSON.stringify(list).includes(o));
  // Admin Google : lien_code avec k ; Stats : jamais.
  const stays = s.get({ action: "stays", token: s.b.GOOGLE_TOKEN }).stays;
  const row = stays.find((x) => x.id === OTHER);
  assert.equal(row.lien_code, o);
  assert.equal(row.k, keyOf(OTHER));
  const stats = s.get({ action: "stays-stats", token: s.b.GOOGLE_TOKEN });
  assert.ok(!JSON.stringify(stats).includes(o));
  // Sans session admin : refusé, aucun code créé.
  assert.deepEqual(s.post({ action: "stay-link", id: OTHER, op: "regenerate" }, ""), { ok: false, error: "forbidden" });
  assert.equal(s.resolve(o).ok, true, "le code n'a pas changé");
});

test("session test (ADMIN_TEST_MODE) : code pour un séjour test seulement, jamais un vrai séjour", () => {
  const b = createBackend({ stays: [["REAL3011", "Vrai Client", "", addDays(-1), addDays(3), "Airbnb", 2, 0, "Villa Zen'O", "admin", true, "", 0, 0, false, "", "", "", ""]] });
  const post = (body) => JSON.parse(b.box.ctx.doPost({ postData: { contents: JSON.stringify(Object.assign({ token: "test", test: 1 }, body)) } }).text);
  assert.match(post({ action: "stay-link", id: b.STAY_ID, op: "code" }).code, CODE_RE);
  assert.deepEqual(post({ action: "stay-link", id: "REAL3011", op: "code" }), { ok: false, error: "forbidden" });
  assert.equal(b.stayRow("REAL3011").lien_code || "", "");
  // Le jeu de test admin ne voit le code que sur ses séjours test.
  const stays = JSON.parse(b.box.ctx.doGet({ parameter: { action: "stays", token: "test", test: "1" } }).text).stays;
  assert.ok(stays.every((x) => x.origine === "test"));
});

test("ligne existante sans colonne lien_code : resolve neutre, sans écrire dans la Sheet", () => {
  const s = setup();
  const before = JSON.stringify(s.b.box.sheets["Réservations"].rows);
  assert.deepEqual(s.resolve("abcdefghjkmn"), s.wrongKey());
  assert.equal(JSON.stringify(s.b.box.sheets["Réservations"].rows), before);
});

