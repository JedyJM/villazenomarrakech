// Restauration : plats attribués aux adultes d'abord (Jedy 29/11 10:25) — mealQuote sans navigateur.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..", "..");

function load() {
  const noop = () => {};
  const document = { readyState: "loading", addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], body: null, documentElement: {} };
  const window = { location: { search: "", href: "http://localhost/guest/" }, addEventListener: noop, localStorage: { getItem: () => null, setItem: noop } };
  const ctx = { window, document, console, URLSearchParams, setTimeout, clearTimeout, localStorage: window.localStorage };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, "guest/js/meal-prices.js"), "utf8") + "\nwindow.MEAL_PRICES = MEAL_PRICES;", ctx);
  vm.runInContext(fs.readFileSync(path.join(root, "guest/js/requests.js"), "utf8"), ctx);
  return { quote: window.GuestRequests.mealQuote, prices: window.MEAL_PRICES };
}
const { quote, prices } = load();
const family = { adults: 2, kids: { de_4_a_11: 1, moins_4: 1, plus_12: 0 } };

test("prix actifs inchangés : déjeuner 15 €, dîner 20 €, petit-déjeuner 10 €", () => {
  assert.equal(prices.breakfast, 10);
  assert.deepEqual(Object.values(prices.lunch), [15, 15, 15]);
  assert.deepEqual(Object.values(prices.dinner), [20, 20, 20]);
});

for (const [kind, expected] of [["lunch", [15, 30, 37.5, 37.5]], ["dinner", [20, 40, 50, 50]]]) {
  expected.forEach((total, i) => {
    const n = i + 1;
    test(kind + " 2 adultes + 1 enfant + 1 bébé, " + n + " plat(s) → " + total + " €", () => {
      const q = quote(kind, prices, [{ label: "Poulet", cat: "poulet", count: n }], family, 0, null);
      assert.equal(q.total, total);
    });
  });
}

test("assiettes au-delà des convives : plein tarif (2A+1E+1B, 6 plats au déjeuner = 67,50 €)", () => {
  assert.equal(quote("lunch", prices, [{ label: "Poulet", cat: "poulet", count: 6 }], family, 0, null).total, 67.5);
});

test("prix mixtes : plein tarif sur les plats les plus chers, réductions sur les moins chers", () => {
  const mixed = { lunch: { poulet: 16, viande: 19, vegetarien: 15 }, dinner: {}, breakfast: 12 };
  const dishes = [{ label: "Viande", cat: "viande", count: 2 }, { label: "Poulet", cat: "poulet", count: 1 }, { label: "Végé", cat: "vegetarien", count: 1 }];
  // 19 + 19 (adultes) + 16 × 0,5 (enfant) + 15 × 0 (bébé) = 46
  assert.equal(quote("lunch", mixed, dishes, family, 0, null).total, 46);
  // 1 adulte, 2 plats : 19 plein tarif, puis 16 au plein tarif (au-delà des convives, aucun enfant)
  assert.equal(quote("lunch", mixed, dishes.slice(0, 1).concat([{ label: "Poulet", cat: "poulet", count: 1 }]).map((d) => ({ ...d, count: 1 })), { adults: 1, kids: {} }, 0, null).total, 35);
});

test("petit-déjeuner inchangé : 2A+1E+1B = 25 € sans extras (10 + 10 + 5 + 0)", () => {
  const q = quote("breakfast", prices, [], family, 0, null);
  assert.equal(q.total, 25);
  assert.equal(q.plates, 4);
});
