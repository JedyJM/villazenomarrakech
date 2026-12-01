// Lot du 01/12, pièce 3 (6) : idempotence de l'envoi d'une demande dans le
// VRAI script (VZ_GAS_CODE, v24) : le même id posté deux, trois fois (renvois
// du téléphone) → UNE ligne Demandes, UN WhatsApp staff, et chaque renvoi
// répond ok (duplicate). Faux secret, WhatsApp capturé, rien n'est envoyé.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createBackend } = require("./backend");
const { out } = require("../gas-harness");

function breakfast(b, id) {
  return {
    stay: b.STAY_ID, k: b.key, id, token: "tokenvrfy1",
    date_creation: new Date().toISOString(), service: "restauration", sous_type: "breakfast", nom_client: "Invité",
    details: { meal: "breakfast", date: b.addDays(1), time: "09:30", time_label: "9 h 30", people: 2, adults: 2, eggs: { dur: 2 }, eggs_label: "2 Durs", resume: "Repas : Petit-déjeuner" },
    total_dh: 20, destinataire: "Fouzia",
  };
}
function post(b, body) { return out(b.box.ctx.doPost({ postData: { contents: JSON.stringify(body) } })); }

test("même id deux fois → 1 ligne, 1 WhatsApp, le 2e répond ok (duplicate)", () => {
  const b = createBackend();
  const first = post(b, breakfast(b, "idem0001"));
  assert.equal(first.ok, true, JSON.stringify(first));
  const wa = b.whatsapp.length;
  assert.ok(wa >= 1, "le 1er envoi prévient le staff (capturé)");
  const second = post(b, breakfast(b, "idem0001"));
  assert.deepEqual(second, { ok: true, duplicate: true });
  const third = post(b, breakfast(b, "idem0001"));
  assert.deepEqual(third, { ok: true, duplicate: true });
  assert.equal(b.demandes().filter((r) => r.id === "idem0001").length, 1, "une seule ligne");
  assert.equal(b.whatsapp.length, wa, "aucun 2e WhatsApp");
});

test("un renvoi ne compte pas dans la limite de demandes du séjour", () => {
  const b = createBackend();
  assert.equal(post(b, breakfast(b, "idem0002")).ok, true);
  for (let i = 0; i < 30; i++) assert.equal(post(b, breakfast(b, "idem0002")).ok, true, "renvoi " + i);
  assert.equal(post(b, breakfast(b, "idem0003")).ok, true, "une nouvelle demande passe encore");
  assert.equal(b.demandes().length, 2);
});
