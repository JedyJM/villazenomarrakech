/* Généré par scripts/build-guest-en.mjs depuis guest/i18n/catalog-en.json : ne pas modifier à la main.
   Noms du catalogue en anglais, pour l'affichage sur les pages anglaises seulement.
   VZCatalogEn.name(fr) : nom anglais, ou le français tel quel si inconnu (jamais vide, jamais d'erreur). */
(function () {
  "use strict";
  var T = {
    "aisselles": "Underarms",
    "au plat": "Fried",
    "balade a cheval": "Horse ride",
    "balade a dos de dromadaire": "Camel ride",
    "barbecue mixte (kefta, agneau, poulet)": "Mixed grill (kofta, lamb, chicken)",
    "beaute des mains a l'orientale": "Oriental hand ritual",
    "beaute des pieds a l'orientale": "Oriental foot ritual",
    "bras": "Arms",
    "brochettes de poulet au barbecue": "Grilled chicken skewers",
    "brouille": "Tagine-style (tomato & onion)",
    "caviar d'aubergine": "Aubergine caviar",
    "chambres uniquement": "Bedrooms only",
    "coupe de fruits frais": "Fresh fruit platter",
    "couscous a l'agneau et aux legumes": "Lamb and vegetable couscous",
    "couscous au poulet et aux legumes": "Chicken and vegetable couscous",
    "couscous vegetarien": "Vegetarian couscous",
    "demi-jambes": "Half legs",
    "dos": "Back",
    "dur": "Boiled",
    "duvet, sourcils ou menton": "Lip, brows or chin",
    "excursion en quad": "Quad excursion",
    "facon tajine (tomate & oignon)": "Tagine-style (tomato & onion)",
    "gommage a sec": "Dry scrub",
    "jacuzzi": "Jacuzzi",
    "jambes completes": "Full legs",
    "jardin": "Garden",
    "maillot": "Bikini line",
    "manucure simple": "Classic manicure",
    "massage amincissant": "Slimming massage",
    "massage decouverte": "Discovery massage",
    "massage relaxant ou tonique": "Relaxing or energising massage",
    "massage signature": "Signature massage",
    "pedicure simple": "Classic pedicure",
    "piscine": "Pool",
    "pose vernis ou french": "Polish or French manicure",
    "salade de lentilles": "Lentil salad",
    "soin visage academie": "Académie facial",
    "soin visage et corps a l'orientale": "Oriental face and body ritual",
    "soin visage natus": "Natus facial",
    "tajine d'agneau aux legumes": "Lamb and vegetable tagine",
    "tajine d'agneau aux pruneaux": "Lamb and prune tagine",
    "tajine de poulet aux legumes": "Chicken and vegetable tagine",
    "tajine poulet aux olives": "Chicken and olive tagine",
    "tajine vegetarien": "Vegetarian tagine",
    "tomates & oignons": "Tomato & onion",
    "toute la maison": "The whole house",
    "visage": "Face",
    "œufs au khlii (viande sechee)": "Eggs with khlii (dried meat)",
    "œufs facon tajine": "Eggs with khlii (dried meat)"
  };
  function key(s) {
    s = String(s == null ? "" : s);
    if (s.normalize) s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return s.replace(/[\u2019\u2018`\u00B4]/g, "'").replace(/[\s\u00A0\u202F]+/g, " ").replace(/^\s+|\s+$/g, "").toLowerCase();
  }
  window.VZCatalogEn = {
    key: key,
    has: function (fr) { return Object.prototype.hasOwnProperty.call(T, key(fr)); },
    name: function (fr) { var k = key(fr); return k && Object.prototype.hasOwnProperty.call(T, k) ? T[k] : (fr == null ? "" : String(fr)); }
  };
})();
