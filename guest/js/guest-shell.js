/* Shared bottom bar and contacts sheet for guest service pages.
   Include this script, then js/config.js and js/portal.js.
   data-home is the link for Accueil / Home. No item is marked active. */
var GUEST_SHELL_FR = '<nav class="bottom-nav" aria-label="Navigation de l’espace invité">\n<a href="__HOME__" data-nav="accueil">\n<svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path class="stroke" d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path class="stroke" d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>\nAccueil\n</a>\n<a href="demandes.html" data-nav="demandes">\n<svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path class="stroke" d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><path class="stroke" d="M9 3h6v4H9z"/><path class="stroke" d="M9 12h6M9 16h4"/></svg>\nMes demandes\n</a>\n<a href="acces.html" data-nav="acces">\n<svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path class="stroke" d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle class="stroke" cx="12" cy="10" r="2.2"/></svg>\nAccès\n</a>\n<button type="button" data-open-contacts aria-expanded="false" aria-controls="contacts-dialog">\n<svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path class="stroke" d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/></svg>\nContacts utiles\n</button>\n<a data-guest-whatsapp data-nav="whatsapp" href="#accueil" aria-label="Écrire à Mehdi, votre hôte, sur WhatsApp">\n<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.15 6.4 2.15 11.83c0 1.74.46 3.44 1.34 4.94L2 22l5.39-1.4a10 10 0 0 0 4.65 1.18h.01c5.46 0 9.89-4.4 9.89-9.83C21.94 6.4 17.5 2 12.04 2zm5.76 13.95c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.12.11-1.81-.11-.41-.14-.95-.32-1.64-.63-2.88-1.24-4.76-4.14-4.9-4.33-.14-.19-1.16-1.54-1.16-2.94s.73-2.08 1-2.37c.24-.26.64-.38.85-.38h.61c.2 0 .46-.04.72.55.27.64.9 2.2.98 2.36.08.16.13.35.03.56-.1.21-.15.34-.3.52-.14.18-.3.4-.43.53-.14.14-.29.3-.12.58.16.28.73 1.2 1.57 1.95 1.08.96 1.99 1.26 2.27 1.4.28.14.44.12.6-.07.17-.19.7-.81.89-1.09.19-.28.38-.23.64-.14.26.09 1.66.78 1.94.92.28.14.47.21.54.33.07.12.07.68-.17 1.36z"/></svg>\nMehdi\n</a>\n</nav>\n\n<dialog class="contacts-dialog" id="contacts-dialog" aria-labelledby="contacts-title" tabindex="-1">\n<div class="contacts-card">\n<div class="contacts-head">\n<h2 id="contacts-title" tabindex="-1">Contacts utiles</h2>\n<button type="button" class="sheet-close" data-contacts-close>Fermer</button>\n</div>\n<div class="contacts-body">\n<section>\n<h3>La villa</h3>\n<ul class="contact-list">\n<li class="contact-row"><a class="contact-hit" data-villa-whatsapp href="#villa-whatsapp" aria-label="Mehdi, WhatsApp, +212 661 147 610" data-mehdi-label></a><span class="who" aria-hidden="true">Mehdi</span><span class="num" aria-hidden="true" data-mehdi-number>+212 661 147 610</span><svg class="contact-wa" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.15 6.4 2.15 11.83c0 1.74.46 3.44 1.34 4.94L2 22l5.39-1.4a10 10 0 0 0 4.65 1.18h.01c5.46 0 9.89-4.4 9.89-9.83C21.94 6.4 17.5 2 12.04 2zm5.76 13.95c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.12.11-1.81-.11-.41-.14-.95-.32-1.64-.63-2.88-1.24-4.76-4.14-4.9-4.33-.14-.19-1.16-1.54-1.16-2.94s.73-2.08 1-2.37c.24-.26.64-.38.85-.38h.61c.2 0 .46-.04.72.55.27.64.9 2.2.98 2.36.08.16.13.35.03.56-.1.21-.15.34-.3.52-.14.18-.3.4-.43.53-.14.14-.29.3-.12.58.16.28.73 1.2 1.57 1.95 1.08.96 1.99 1.26 2.27 1.4.28.14.44.12.6-.07.17-.19.7-.81.89-1.09.19-.28.38-.23.64-.14.26.09 1.66.78 1.94.92.28.14.47.21.54.33.07.12.07.68-.17 1.36z"/></svg></li>\n</ul>\n</section>\n<section>\n<h3>Chauffeur privé</h3>\n<ul class="contact-list">\n<li class="contact-row"><a class="contact-hit" href="https://wa.me/212661775422" aria-label="Hicham, WhatsApp"></a><span class="who" aria-hidden="true">Hicham</span><span class="num" aria-hidden="true">+212 661 775 422</span><svg class="contact-wa" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.15 6.4 2.15 11.83c0 1.74.46 3.44 1.34 4.94L2 22l5.39-1.4a10 10 0 0 0 4.65 1.18h.01c5.46 0 9.89-4.4 9.89-9.83C21.94 6.4 17.5 2 12.04 2zm5.76 13.95c-.24.68-1.4 1.3-1.94 1.38-.5.08-1.12.11-1.81-.11-.41-.14-.95-.32-1.64-.63-2.88-1.24-4.76-4.14-4.9-4.33-.14-.19-1.16-1.54-1.16-2.94s.73-2.08 1-2.37c.24-.26.64-.38.85-.38h.61c.2 0 .46-.04.72.55.27.64.9 2.2.98 2.36.08.16.13.35.03.56-.1.21-.15.34-.3.52-.14.18-.3.4-.43.53-.14.14-.29.3-.12.58.16.28.73 1.2 1.57 1.95 1.08.96 1.99 1.26 2.27 1.4.28.14.44.12.6-.07.17-.19.7-.81.89-1.09.19-.28.38-.23.64-.14.26.09 1.66.78 1.94.92.28.14.47.21.54.33.07.12.07.68-.17 1.36z"/></svg></li>\n</ul>\n</section>\n<section>\n<h3>Urgences</h3>\n<ul class="contact-list">\n<li class="contact-row"><a class="contact-hit" href="tel:150" aria-label="Pompiers / ambulance, 150"></a><span class="who" aria-hidden="true">Pompiers / ambulance</span><span class="num" aria-hidden="true">150</span><svg class="contact-phone" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/></svg></li>\n<li class="contact-row"><a class="contact-hit" href="tel:190" aria-label="Police, 190"></a><span class="who" aria-hidden="true">Police</span><span class="num" aria-hidden="true">190</span><svg class="contact-phone" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/></svg></li>\n<li class="contact-row"><a class="contact-hit" href="tel:177" aria-label="Gendarmerie royale, 177"></a><span class="who" aria-hidden="true">Gendarmerie royale</span><span class="num" aria-hidden="true">177</span><svg class="contact-phone" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/></svg></li>\n<li class="contact-row"><a class="contact-hit" href="tel:141" aria-label="Urgences médicales, 141"></a><span class="who" aria-hidden="true">Urgences médicales</span><span class="num" aria-hidden="true">141</span><svg class="contact-phone" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/></svg></li>\n<li class="contact-row"><a class="contact-hit" href="tel:+212606088088" aria-label="SOS médecin, +212 606 088 088"></a><span class="who" aria-hidden="true">SOS médecin</span><span class="num" aria-hidden="true">+212 606 088 088</span><svg class="contact-phone" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/></svg></li>\n<li class="contact-row"><a class="contact-hit" href="tel:+212524443724" aria-label="Ambulance privée, +212 524 443 724"></a><span class="who" aria-hidden="true">Ambulance privée</span><span class="num" aria-hidden="true">+212 524 443 724</span><svg class="contact-phone" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/></svg></li>\n<li class="contact-row"><a class="contact-hit" href="tel:+212524422446" aria-label="SAMU Marrakech, +212 524 422 446"></a><span class="who" aria-hidden="true">SAMU Marrakech</span><span class="num" aria-hidden="true">+212 524 422 446</span><svg class="contact-phone" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/></svg></li>\n</ul>\n</section>\n</div>\n</div>\n</dialog>\n';
/* Anglais (01/12) : même balisage que le français, textes traduits par enShell().
   Liens relatifs (demandes.html, acces.html) : sur guest/en/, ils ouvrent les pages anglaises. */
var GUEST_SHELL_EN_PAIRS = [
  ["Navigation de l’espace invité", "Guest area navigation"],
  ["\nAccueil\n", "\nHome\n"], ['aria-label="Accueil"', 'aria-label="Home"'], ["<span>Accueil</span>", "<span>Home</span>"],
  ["\nMes demandes\n", "\nMy requests\n"], ['aria-label="Mes demandes"', 'aria-label="My requests"'], ["<span>Demandes</span>", "<span>Requests</span>"],
  ["\nAccès\n", "\nAccess\n"], ['aria-label="Accès"', 'aria-label="Getting to the villa"'], ["<span>Accès</span>", "<span>Access</span>"],
  ["\nContacts utiles\n", "\nUseful contacts\n"], ['aria-label="Contacts utiles"', 'aria-label="Useful contacts"'],
  ["Écrire à Mehdi, votre hôte, sur WhatsApp", "Message Mehdi, your host, on WhatsApp"],
  [">Contacts utiles</h2>", ">Useful contacts</h2>"], [">Fermer</button>", ">Close</button>"],
  ["<h3>La villa</h3>", "<h3>The villa</h3>"], ["<h3>Chauffeur privé</h3>", "<h3>Private driver</h3>"], ["<h3>Urgences</h3>", "<h3>Emergencies</h3>"],
  ["Pompiers / ambulance", "Fire brigade / ambulance"], ["Gendarmerie royale", "Royal Gendarmerie"], ["Urgences médicales", "Medical emergencies"],
  ["SOS médecin", "SOS doctor"], ["Ambulance privée", "Private ambulance"],
  ['aria-label="SAMU Marrakech,', 'aria-label="SAMU Marrakech (emergency medical service),']
];
function enShell(html) {
  return GUEST_SHELL_EN_PAIRS.reduce(function (out, pair) { return out.split(pair[0]).join(pair[1]); }, html);
}
var GUEST_SHELL_EN = enShell(GUEST_SHELL_FR);
/* Pages au système « Pisé & Palmeraie » (script avec data-variant="systeme") : barre .nav du système,
   dans le flux de .app, mêmes destinations ; la fenêtre Contacts est celle de GUEST_SHELL_FR. */
var GUEST_NAV_SYSTEME = "<nav class=\"nav\" aria-label=\"Navigation de l’espace invité\">\n<a href=\"__HOME__\" data-nav=\"accueil\" aria-label=\"Accueil\"><svg class=\"ico\" aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 10.6 12 4l8 6.6V20a1 1 0 0 1-1 1h-4.4v-5.6H9.4V21H5a1 1 0 0 1-1-1z\"/></svg><span>Accueil</span></a>\n<a href=\"demandes.html\" data-nav=\"demandes\" aria-label=\"Mes demandes\"><svg class=\"ico\" aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"5\" y=\"4.6\" width=\"14\" height=\"16.4\" rx=\"1.8\"/><path d=\"M9 3.4h6v2.6H9z\"/><path d=\"m8.6 11.6 1.4 1.4 2.6-2.6M14 12h1.6M8.6 16.6h6.8\"/></svg><span>Demandes</span></a>\n<a href=\"acces.html\" data-nav=\"acces\" aria-label=\"Accès\"><svg class=\"ico\" aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 21s6.6-5.8 6.6-11A6.6 6.6 0 0 0 5.4 10c0 5.2 6.6 11 6.6 11z\"/><circle cx=\"12\" cy=\"10\" r=\"2.3\"/></svg><span>Accès</span></a>\n<button type=\"button\" data-open-contacts aria-expanded=\"false\" aria-controls=\"contacts-dialog\" aria-label=\"Contacts utiles\"><svg class=\"ico\" aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"8.4\" r=\"3.4\"/><path d=\"M5.4 20.2c.8-3.6 3.5-5.6 6.6-5.6s5.8 2 6.6 5.6\"/></svg><span>Contacts</span></button>\n<a data-guest-whatsapp data-nav=\"whatsapp\" href=\"#accueil\" aria-label=\"Écrire à Mehdi, votre hôte, sur WhatsApp\"><svg class=\"ico\" aria-hidden=\"true\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4.4 19.6l1.2-3.7a8.1 8.1 0 1 1 2.9 2.7z\"/><path d=\"M9.4 8.5c.3-.5.8-.5 1.1 0l.7 1.3c.15.3.05.6-.2.8l-.4.4c.5 1.1 1.3 1.9 2.4 2.4l.4-.4c.2-.25.5-.35.8-.2l1.3.7c.5.3.5.8 0 1.1-.6.5-1.4.8-2.2.6-2.1-.6-3.9-2.4-4.5-4.5-.2-.8.1-1.6.6-2.2z\"/></svg><span>Mehdi</span></a>\n</nav>\n";
/* Démo gardée pendant la navigation (13/12, R3). ?demo=1 / depart / fin / expire / booking
   est gardé dans sessionStorage (vz-demo, cet onglet seulement) : une page ouverte sans
   le paramètre le remet dans son adresse (avant les autres scripts, qui lisent
   location.search), et chaque lien interne du portail le porte au toucher (menu du bas,
   flèches, logo, FR/EN, liens écrits par les scripts). Un vrai lien (?stay= ou #g=) ou
   ?demo=0 arrête la démo. window.VZDemo : value() (« » hors démo), on(), stay() (séjour
   d'exemple de l'accueil, 12 → 19 décembre). */
(function () {
  "use strict";
  var KEY = "vz-demo";
  var value = "";
  function keep(v) {
    try { if (v) window.sessionStorage.setItem(KEY, v); else window.sessionStorage.removeItem(KEY); } catch (e) {}
  }
  try {
    var params = new URLSearchParams(window.location.search);
    var asked = params.get("demo") || "";
    var real = params.get("stay") || /^#g=/.test(window.location.hash || "");
    if (real) {
      keep("");
      value = asked;
    } else if (asked === "0" || asked === "off") {
      keep("");
    } else if (asked) {
      keep(asked);
      value = asked;
    } else {
      try { value = window.sessionStorage.getItem(KEY) || ""; } catch (e) { value = ""; }
      if (value) {
        params.set("demo", value);
        window.history.replaceState(window.history.state, "", window.location.pathname + "?" + params.toString() + window.location.hash);
      }
    }
  } catch (e) { value = ""; }
  function guestLink(link) {
    var raw = link.getAttribute("href");
    if (!raw || raw.charAt(0) === "#" || /^(mailto|tel|sms|javascript):/i.test(raw)) return null;
    var url;
    try { url = new URL(raw, window.location.href); } catch (e) { return null; }
    if (url.origin !== window.location.origin || url.pathname.indexOf("/guest/") === -1) return null;
    return url;
  }
  function carry(link) {
    var url = guestLink(link);
    if (!url || url.searchParams.get("demo")) return;
    // Même forme d'adresse (relative), le paramètre en plus.
    var raw = link.getAttribute("href");
    var cut = raw.indexOf("#");
    var head = cut === -1 ? raw : raw.slice(0, cut);
    var tail = cut === -1 ? "" : raw.slice(cut);
    link.setAttribute("href", head + (head.indexOf("?") === -1 ? "?" : "&") + "demo=" + encodeURIComponent(value) + tail);
  }
  if (value) {
    document.addEventListener("click", function (event) {
      var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
      if (link) carry(link);
    }, true);
    var all = function () { Array.prototype.forEach.call(document.querySelectorAll("a[href]"), carry); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", all);
    else all();
  }
  window.VZDemo = {
    value: function () { return value; },
    on: function () { return !!value; },
    stay: function () { return value ? { arrival: "2026-12-12", departure: "2026-12-19" } : null; }
  };
})();
/* Langue retenue (Jedy 01/12 17:43) : toucher FR ou EN sur le sélecteur enregistre
   « fr » ou « en » dans localStorage (villazeno.lang), rien d'autre (ni nom, ni séjour,
   ni jeton). /g/<code> (g/index.html, 404.html) rouvre alors le portail anglais. */
(function () {
  "use strict";
  document.addEventListener("click", function (event) {
    var link = event.target && event.target.closest ? event.target.closest(".lang-switch a[hreflang]") : null;
    if (!link) return;
    try { window.localStorage.setItem("villazeno.lang", link.getAttribute("hreflang") === "en" ? "en" : "fr"); } catch (e) {}
  }, true);
})();
(function () {
  "use strict";
  var script = document.currentScript;
  var home = (script && script.getAttribute("data-home")) || "./";
  if (document.querySelector(".bottom-nav")) return;
  var en = (document.documentElement.lang || "fr").slice(0, 2) === "en";
  var app = document.querySelector(".app");
  if (app && script && script.getAttribute("data-variant") === "systeme") {
    if (app.querySelector(".nav")) return;
    var shell = en ? GUEST_SHELL_EN : GUEST_SHELL_FR;
    app.insertAdjacentHTML("beforeend", (en ? enShell(GUEST_NAV_SYSTEME) : GUEST_NAV_SYSTEME).replace(/__HOME__/g, home));
    document.body.insertAdjacentHTML("beforeend", shell.slice(shell.indexOf("<dialog")));
    return;
  }
  var html = (en ? GUEST_SHELL_EN : GUEST_SHELL_FR).replace(/__HOME__/g, home);
  document.body.insertAdjacentHTML("beforeend", html);
  var nav = document.querySelector(".bottom-nav");
  if (nav && window.visualViewport) {
    var pin = function () {
      // Hidden while typing: pinning must not touch it (portal.js owns that state).
      if (document.documentElement.classList.contains("is-keyboard")) {
        nav.style.transform = "";
        return;
      }
      var x = window.visualViewport.offsetLeft || 0;
      nav.style.transform = x ? "translateX(" + (-x) + "px)" : "";
    };
    window.visualViewport.addEventListener("resize", pin);
    window.visualViewport.addEventListener("scroll", pin);
  }
})();
