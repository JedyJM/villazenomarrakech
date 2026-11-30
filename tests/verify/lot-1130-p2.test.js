// Correctifs 2026-11-30, pièce 2 : Dépenses « Du mois » en un seul envoi.
// Script réel (VZ_GAS_CODE) dans le harnais : action depenses-batch (tout ou
// rien, une écriture groupée, pas de doublon au renvoi, accès admin seul).
// Aucune donnée réelle, aucun appel Google.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createBackend } = require("./backend");

const ROOT = path.join(__dirname, "..", "..");
const MONTH = [
  ["fouzia", "salaires", "Fouzia", 3000], ["nader", "salaires", "Nadera", 3500], ["khalid", "salaires", "Khalid", 3500],
  ["youssef", "ordures", "Youssef", 500], ["jardin", "jardinier", "Frère de Khalid", 300], ["citerne", "citerne", "", 250],
].map(([k, categorie, detail, dh]) => ({ id: "m-2026-11-" + k, date: "2026-11-01", categorie, detail, fournisseur: "", montant_dh: dh, montant_eur: dh / 10, devise_saisie: "dh", facture_url: "", facture_nom: "", cree_le: "2026-11-30" }));

function setup() {
  const b = createBackend({ session: "google" });
  const c = b.box.ctx;
  const sheet = c.depensesSheet_();
  // Compte les écritures de lignes (setValues / appendRow) sur l'onglet Dépenses.
  const writes = [];
  const getRange = sheet.getRange.bind(sheet);
  sheet.getRange = (r, col, nr, nc) => {
    const range = getRange(r, col, nr, nc);
    const set = range.setValues.bind(range);
    range.setValues = (vals) => { if (r > 1) writes.push(["setValues", r, vals.length]); return set(vals); };
    return range;
  };
  const append = sheet.appendRow.bind(sheet);
  sheet.appendRow = (v) => { writes.push(["appendRow"]); return append(v); };
  let calls = 0;
  const post = (body) => { calls += 1; return JSON.parse(c.doPost({ postData: { contents: JSON.stringify(Object.assign({ token: b.GOOGLE_TOKEN }, body)) } }).text); };
  const rows = () => JSON.parse(JSON.stringify(sheet.rows.slice(1).filter((r) => r[0] !== "")));
  return { b, c, sheet, writes, post, rows, calls: () => calls };
}

test("depenses-batch : 6 lignes → 1 appel, 6 lignes écrites en une seule écriture", () => {
  const s = setup();
  const r = s.post({ action: "depenses-batch", lot: "lot-2026-11-a", depenses: MONTH, supprimer: [] });
  assert.deepEqual(r, { ok: true, batch: true, lot: "lot-2026-11-a", crees: 6, maj: 0, supprimees: 0 });
  assert.equal(s.calls(), 1);
  assert.deepEqual(s.rows().map((x) => x[0]), MONTH.map((d) => d.id));
  assert.deepEqual(s.writes, [["setValues", 2, 6]], "une seule écriture pour les 6 lignes");
});

test("depenses-batch : format de ligne identique à save-depense", () => {
  const one = setup();
  for (const d of MONTH) assert.equal(one.post({ action: "save-depense", depense: d, facture_base64: "", facture_nom: "" }).ok, true);
  const lot = setup();
  lot.post({ action: "depenses-batch", lot: "l", depenses: MONTH });
  assert.deepEqual(lot.rows(), one.rows());
  assert.deepEqual(lot.rows()[0], ["m-2026-11-fouzia", "2026-11-01", "salaires", "Fouzia", "", 3000, 300, "dh", "", "2026-11-30"]);
  // Montant en € seul : MAD calculé comme l'unitaire.
  const eur = Object.assign({}, MONTH[5], { id: "m-2026-11-citerne", montant_dh: 0, montant_eur: 25, devise_saisie: "eur" });
  const a = setup(); a.post({ action: "save-depense", depense: eur });
  const bb = setup(); bb.post({ action: "depenses-batch", depenses: [eur] });
  assert.deepEqual(bb.rows(), a.rows());
  assert.equal(bb.rows()[0][5], 250);
});

test("depenses-batch : une ligne invalide → rien d'écrit, l'erreur dit laquelle", () => {
  const s = setup();
  const cases = [
    [{ montant_dh: "abc" }, "montant"], [{ montant_dh: -5, montant_eur: 0 }, "montant"], [{ montant_dh: 0, montant_eur: 0 }, "montant"],
    [{ date: "01/11/2026" }, "date"], [{ categorie: " " }, "categorie"], [{ id: "" }, "id"], [{ id: "m 2026" }, "id"], [{ facture_base64: "data:image/jpeg;base64,AAAA" }, "facture"],
  ];
  for (const [patch, champ] of cases) {
    const lines = MONTH.map((d) => Object.assign({}, d));
    Object.assign(lines[3], patch);
    const r = s.post({ action: "depenses-batch", lot: "x", depenses: lines });
    assert.equal(r.ok, false, champ);
    assert.equal(r.batch, true);
    assert.equal(r.error, "invalid");
    assert.equal(r.ligne, 4, champ);
    assert.equal(r.champ, champ);
  }
  // Même identifiant deux fois dans le lot.
  const dup = s.post({ action: "depenses-batch", depenses: [MONTH[0], MONTH[1], MONTH[0]] });
  assert.deepEqual([dup.ok, dup.ligne, dup.id, dup.champ], [false, 3, "m-2026-11-fouzia", "id_double"]);
  // Lot vide ou trop long.
  assert.equal(s.post({ action: "depenses-batch", depenses: [] }).champ, "lot");
  assert.equal(s.post({ action: "depenses-batch", depenses: "x" }).champ, "lot");
  assert.equal(s.post({ action: "depenses-batch", depenses: Array.from({ length: 51 }, (_, i) => Object.assign({}, MONTH[0], { id: "m-x-" + i })) }).champ, "lot");
  assert.equal(s.rows().length, 0, "aucune ligne écrite");
  assert.deepEqual(s.writes, []);
});

test("depenses-batch : renvoi du même lot → pas de doublon ; mise à jour et suppression en place", () => {
  const s = setup();
  s.post({ action: "save-depense", depense: { id: "e1", date: "2026-11-08", categorie: "courses", montant_dh: 0, montant_eur: 31, devise_saisie: "eur", cree_le: "2026-11-08" } });
  const body = { action: "depenses-batch", lot: "lot-2026-11-b", depenses: MONTH };
  assert.equal(s.post(body).crees, 6);
  const again = s.post(body);
  assert.deepEqual([again.ok, again.crees, again.maj], [true, 0, 6]);
  assert.equal(s.rows().length, 7);
  // Rouvrir le mois : Nadera 3 600, Citerne remise à 0 (supprimée), Saidia ajoutée.
  const next = MONTH.filter((d) => !/citerne/.test(d.id)).map((d) => Object.assign({}, d, /nader/.test(d.id) ? { montant_dh: 3600, montant_eur: 360 } : {}));
  next.push(Object.assign({}, MONTH[0], { id: "m-2026-11-saidia", categorie: "menage", detail: "Saidia", montant_dh: 200, montant_eur: 20 }));
  s.writes.length = 0;
  const r = s.post({ action: "depenses-batch", lot: "lot-2026-11-c", depenses: next, supprimer: ["m-2026-11-citerne"] });
  assert.deepEqual([r.ok, r.crees, r.maj, r.supprimees], [true, 1, 5, 1]);
  assert.deepEqual(s.writes, [["setValues", 3, 5], ["setValues", 9, 1]], "une écriture pour les lignes en place, une pour la nouvelle (après la dernière ligne)");
  assert.deepEqual(s.rows().map((x) => x[0]), ["e1", "m-2026-11-fouzia", "m-2026-11-nader", "m-2026-11-khalid", "m-2026-11-youssef", "m-2026-11-jardin", "m-2026-11-saidia"]);
  assert.equal(s.rows()[2][5], 3600);
  // Même lot renvoyé : la ligne déjà supprimée n'est pas une erreur.
  const re = s.post({ action: "depenses-batch", lot: "lot-2026-11-c", depenses: next, supprimer: ["m-2026-11-citerne"] });
  assert.deepEqual([re.ok, re.crees, re.supprimees], [true, 0, 0]);
  assert.equal(s.rows().length, 7);
  // Un identifiant à la fois écrit et supprimé : refusé.
  assert.equal(s.post({ action: "depenses-batch", depenses: [MONTH[0]], supprimer: [MONTH[0].id] }).champ, "id_double");
});

test("depenses-batch : sans session admin refusé, session test refusée, rien d'écrit", () => {
  const s = setup();
  const raw = (body) => JSON.parse(s.c.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  const lot = { action: "depenses-batch", lot: "z", depenses: MONTH };
  assert.deepEqual(raw(lot), { ok: false, error: "forbidden" });
  assert.deepEqual(raw(Object.assign({ token: "forged" }, lot)), { ok: false, error: "forbidden" });
  assert.deepEqual(raw(Object.assign({ token: "test", test: "1" }, lot)), { ok: false, error: "forbidden" });
  s.c.ADMIN_TEST_MODE = true; // preview : la session test n'écrit jamais de dépense
  assert.deepEqual(raw(Object.assign({ token: "test", test: "1" }, lot)), { ok: false, error: "forbidden" });
  assert.equal(s.rows().length, 0);
});

test("admin depense.js : un lot depenses-batch (écritures + suppressions), repli si le script est ancien", () => {
  const win = { location: { search: "" }, AdminShell: { TEST_MODE: true }, AdminStats: { RATE: 10, CATS: {}, all: () => [] } };
  const doc = { readyState: "complete", querySelector: () => null, body: { classList: { contains: () => false } }, addEventListener() {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, "admin/js/depense.js"), "utf8"), { window: win, document: doc, URLSearchParams, Date, Math, JSON, Object, Array, String, Number, isFinite, isNaN });
  const D = win.AdminDepense;
  const lines = D.prefill([], "2026-11").lines;
  lines.nader = { text: "" };
  const plan = D.monthOps(lines, "2026-11", [{ id: "m-2026-11-nader" }], "2026-11-30");
  const body = D.batchOf(plan.ops, "2026-11");
  assert.equal(body.action, "depenses-batch");
  assert.match(body.lot, /^lot-2026-11-/);
  assert.deepEqual(Array.from(body.depenses, (d) => d.id), ["m-2026-11-fouzia", "m-2026-11-khalid", "m-2026-11-youssef", "m-2026-11-jardin", "m-2026-11-citerne"]);
  assert.deepEqual(Array.from(body.supprimer), ["m-2026-11-nader"]);
  // Script ancien : chemin invité (invalid_link) ou réponse sans batch:true.
  assert.equal(D.oldScript({ ok: false, kind: "invalid_link", error: "invalid_link" }), true);
  assert.equal(D.oldScript({ ok: false, kind: "server", error: "refused", data: { ok: false } }), true);
  assert.equal(D.oldScript({ ok: true, data: { ok: true } }), true);
  // Nouveau script, ou panne : jamais de repli.
  assert.equal(D.oldScript({ ok: true, data: { ok: true, batch: true } }), false);
  assert.equal(D.oldScript({ ok: false, kind: "server", error: "invalid", data: { ok: false, batch: true, error: "invalid" } }), false);
  for (const kind of ["busy", "network", "timeout", "session"]) assert.equal(D.oldScript({ ok: false, kind, error: kind }), false, kind);
});
