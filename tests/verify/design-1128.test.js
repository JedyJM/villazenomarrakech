// Nouveau design invité 2026-11-28 (pages au système « Pisé & Palmeraie ») — contrôles statiques, sans navigateur.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..", "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const NB = " ";
const strip = (s) => s.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<br>/g, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");

// Aucun secret nouveau sur une page du nouveau design : ni numéro WhatsApp, ni URL Apps Script, ni identifiant.
function noSecret(name, html) {
  assert.doesNotMatch(html, /script\.google\.com|\/exec\b/, name + ": URL Apps Script");
  assert.doesNotMatch(html, /wa\.me\/|\+?212[\s\d]{9,}/, name + ": numéro écrit en dur");
  assert.doesNotMatch(html, /\b(password|passwd|login)\s*[:=]|@[a-z0-9-]+\.[a-z]{2,}|token=|[?&]k=/i, name + ": identifiant");
  assert.doesNotMatch(html, /portal\.css|fonts\.googleapis|Inter:|Playfair/, name + ": ancien design");
}

test("La Villa v2h : en-tête, dix sections dans l'ordre, pictos copiés tels quels", () => {
  const html = read("guest/villa.html");
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /<title>La Villa \| Villa Zen’O<\/title>/);
  assert.match(html, /<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">/);
  assert.match(html, /<a class="back" href="\.\/" aria-label="Accueil">/);
  assert.match(html, /<h1 class="h1 one" data-one>La Villa<\/h1>/);
  assert.match(html, /Tout ce qu’il faut savoir pour votre séjour\./);
  const secs = [...html.matchAll(/<details data-sec="([a-z]+)"><summary><span class="sum-ico">([\s\S]*?)<\/span><h2 data-one>([^<]+)<\/h2>/g)];
  assert.deepEqual(secs.map((m) => [m[1], m[3].replace(/&amp;/g, "&")]), [
    ["bienvenue", "Bienvenue chez vous"], ["equipe", "L’équipe"], ["services", "Services inclus"], ["repas", "Repas & courses"],
    ["famille", "En famille"], ["quotidien", "Au quotidien"], ["cles", "Clés, badges & coffre"], ["visiteurs", "Visiteurs"],
    ["vie", "Vie à la villa"], ["depart", "Votre départ"]]);
  const files = ["bienvenue", "equipe", "services", "restauration", "famille", "toute-la-maison", "cles", "visiteurs", "la-villa", "depart"];
  secs.forEach((m, i) => {
    const svg = read("guest/systeme/pictos/plume/" + files[i] + ".svg").replace("<svg ", '<svg class="plume" aria-hidden="true" ');
    assert.equal(m[2].trim(), svg.trim(), files[i] + ".svg intégré à l'identique");
  });
  assert.equal((html.match(/class="chev" aria-hidden="true"/g) || []).length, 10);
  assert.doesNotMatch(html, /<details[^>]* open/, "liste fermée au chargement");
});

test("La Villa (textes v3 validés le 30/11, maquette textes-villa-v3) : textes clés mot pour mot, montants validés, pas de Wi-Fi ni de toilettes", () => {
  const html = read("guest/villa.html");
  const t = strip(html);
  for (const s of [
    "Arrivéedès 15" + NB + "h", "Départavant 11" + NB + "h", "Chaque jour, de" + NB + "9" + NB + "h" + NB + "30" + NB + "à" + NB + "17" + NB + "h, pour le ménage de la villa et la préparation de vos repas.", "Sécurité 24" + NB + "h/24",
    "Petit-déjeuner 7" + NB + "h" + NB + "–" + NB + "11" + NB + "h" + NB + "30", "Déjeuner 12" + NB + "h" + NB + "–" + NB + "15" + NB + "h" + NB + "30", "Dîner 19" + NB + "h" + NB + "–" + NB + "21" + NB + "h",
    "Pour les courses, une livraison est à 100" + NB + "MAD. Nous ne livrons pas d’alcool.",
    "une participation de 50" + NB + "€ vous serait demandée.", "une participation de 120" + NB + "€ vous sera alors demandée.",
    "Seules les personnes inscrites à la réservation peuvent accéder à la villa. Toute visite imprévue est soumise à l’accord du propriétaire.",
    "adressez-vous à l’équipe, à Mehdi ou à Jalil.",
    "Nous espérons que vous aurez passé un\nmerveilleux" + NB + "séjour.", "Le départ est prévu à 11" + NB + "h.",
    "Un départ tardif est possible uniquement après" + NB + "confirmation, selon le calendrier et les prochaines" + NB + "arrivées.",
    "Avant de quitter la maison", "Convenez de l’heure avec l’équipe.", "Rendez clés et badges.", "Vérifiez vos affaires, vos chargeurs et le coffre.", "Réglez les services pris en plus.",
  ]) assert.ok(t.includes(s), "texte : " + s);
  assert.match(html, /<p><b>Entre minuit et 8\u00A0h, pas de musique forte ni de fête\.<\/b><\/p>/);
  assert.match(html, /<p class="closing">Merci de nous aider à préserver la tranquillité de la villa et de son environnement\.<\/p>/);
  assert.deepEqual([...html.matchAll(/<div class="part"><h3 data-one>([^<]+)<\/h3>/g)].map((m) => m[1]), ["Rideaux", "Assises", "Climatisation", "Décoration", "Salles d’eau"]);
  assert.equal((html.match(/<span data-check data-one>/g) || []).length, 4);
  assert.doesNotMatch(t, /toilettes|Wi-Fi|\bDH\b|baby-foot|ping-pong/i);
  assert.equal((t.match(/50 €/g) || []).length, 1, "50 € : rideaux seulement");
});

test("La Villa v2h : accordéon (une seule section, place()), barre du shell, aucun secret", () => {
  const html = read("guest/villa.html");
  assert.match(html, /function place\(el\)/);
  assert.match(html, /all\.forEach\(function\(o\)\{if\(o!==item\)o\.open=false;\}\)/);
  assert.match(html, /requestAnimationFrame\(function\(\)\{place\(item\);\}\)/);
  assert.match(html, /<script src="js\/guest-shell\.js\?v=[0-9a-z]+" data-home="\.\/" data-variant="systeme"><\/script>/);
  for (const s of ["config.js", "portal.js", "guest-stay.js", "requests.js"]) assert.ok(html.includes(s), "script conservé : " + s);
  noSecret("guest/villa.html", html.replace(/<svg[\s\S]*?<\/svg>/g, ""));
  const shell = read("guest/js/guest-shell.js");
  const nav = JSON.parse(shell.match(/var GUEST_NAV_SYSTEME = (".*");/)[1]);
  const items = [...nav.matchAll(/<(a|button)([^>]*)>[\s\S]*?<span>([^<]+)<\/span><\/\1>/g)].map((m) => [m[3], (m[2].match(/aria-label="([^"]+)"/) || [])[1]]);
  assert.deepEqual(items, [["Accueil", "Accueil"], ["Demandes", "Mes demandes"], ["Accès", "Accès"], ["Contacts", "Contacts utiles"], ["Mehdi", "Écrire à Mehdi, votre hôte, sur WhatsApp"]]);
  assert.match(nav, /href="demandes\.html"/); assert.match(nav, /href="acces\.html"/); assert.match(nav, /data-open-contacts/); assert.match(nav, /data-guest-whatsapp/);
  assert.doesNotMatch(nav, /wa\.me|212/, "numéro de Mehdi : peint par portal.js, pas écrit dans la barre");
});

test("Système commun : jetons et polices locales présents", () => {
  const css = read("guest/systeme/systeme.css");
  for (const tok of ["--chaux:#F5EFE6", "--lin:#FBF8F3", "--sable:#E4D8C6", "--pise:#9C4F33", "--palmeraie:#2F3B2F", "--encre:#231F1B", "--taupe:#73685D"]) assert.ok(css.includes(tok), tok);
  for (const f of ["Cardo-Regular.ttf", "Cardo-Italic.ttf", "DMSans-var.ttf"]) assert.ok(fs.statSync(path.join(root, "guest/systeme/fonts", f)).size > 10000, f);
});

test("Wi-Fi & TV v1b : maquette appliquée telle quelle (bloc, pictos, bouton Copier icône seule), vraies valeurs lues dans wifi-config.js, aucun secret nouveau", () => {
  const M = "/workspace/villa-zeno-os/projects/villa-zenO/maquettes/invites/wifi-tv-v1b/";
  const html = read("guest/wifi.html");
  const t = strip(html);
  assert.match(html, /<title>Wi-Fi &amp; TV \| Villa Zen’O<\/title>/);
  assert.match(html, /<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">/);
  assert.match(html, /<a class="back" href="\.\/" aria-label="Accueil">/);
  assert.match(html, /<link rel="stylesheet" href="systeme\/wifi\.css\?v=[0-9a-z]+">/);
  for (const s of ["Wi-Fi & TV", "Tout est inclus pendant votre séjour.", "Réseau", "Mot de passe", "Pour rejoindre", "le réseau", "Sono Bose",
    "Votre musique se lance depuis votre téléphone, une fois sur le Wi-Fi, en choisissant l’enceinte Bose comme sortie audio.",
    "Un volume tout en retenue, par égard pour le voisinage.", "Télévision",
    "IPTV, Netflix et Prime Video vous attendent, inclus et prêts à regarder : ni identifiant, ni mot de passe à saisir."]) assert.ok(t.includes(s), "texte : " + s);
  assert.deepEqual([...html.matchAll(/<h2 data-one>([^<]+)<\/h2>/g)].map((m) => m[1]), ["Wi-Fi", "Sono Bose", "Télévision"]);
  assert.equal((html.match(/<section class="wf" aria-label="Wi-Fi et télévision">/g) || []).length, 1);
  assert.equal((html.match(/<div class="orn" aria-hidden="true"><i><\/i><\/div>/g) || []).length, 2);
  assert.doesNotMatch(html, /<details|exemple-2026|ZenO-Invites|Exemple<|data-copy=/);
  // Bouton Copier v1b : icône seule, aria-label, annonce « Copié » non visible.
  assert.match(html, /<button class="copy" type="button" aria-label="Copier le mot de passe" data-wifi-copy data-status-copied="Copié" data-reset-ms="1500"><svg class="i-copy"[\s\S]*?<svg class="i-ok"[\s\S]*?<\/button><span class="sr-only" aria-live="polite" data-wifi-status><\/span>/);
  if (fs.existsSync(M + "wifi.html")) {
    const m = fs.readFileSync(M + "wifi.html", "utf8");
    const svgs = (x) => [...x.matchAll(/<svg class="(?:plume|i-copy|i-ok)"[\s\S]*?<\/svg>/g)].map((r) => r[0]);
    assert.deepEqual(svgs(html), svgs(m), "pictos et icônes Copier/Copié copiés tels quels de la maquette");
    const css = read("guest/systeme/wifi.css"), mcss = fs.readFileSync(M + "wifi-v1.css", "utf8");
    assert.ok(css.includes(mcss.slice(mcss.indexOf(":root{"))), "CSS de la maquette v1b repris tel quel (écarts site ajoutés en fin de fichier)");
  }
  // Réseau et mot de passe : uniquement dans wifi-config.js (risque accepté le 28/11 14:20), jamais recopiés dans la page.
  const wifi = require(path.join(root, "guest/js/wifi-config.js")).wifi;
  assert.ok(!html.includes(wifi.password), "mot de passe absent du HTML");
  assert.match(html, /<span class="val" data-wifi-network><\/span>/);
  assert.match(html, /<span class="val" data-wifi-password><\/span>/);
  assert.match(html, /data-wifi-qr-svg role="img" aria-label="Rejoindre le réseau"/);
  assert.match(html, /<script src="js\/wifi-config\.js\?v=[0-9a-z]+"><\/script>\n<script src="js\/qrcode\.js\?v=[0-9a-z]+"><\/script>/);
  // Jamais rogné : aucune coupe sur les valeurs (retour à la ligne si besoin).
  assert.match(read("guest/systeme/wifi.css"), /\.kv \.val\{overflow:visible;white-space:normal;overflow-wrap:anywhere\}\s*$/);
  noSecret("guest/wifi.html", html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<script>[\s\S]*?<\/script>/g, ""));
  assert.doesNotMatch(html, /api\.qrserver|chart\.googleapis|quickchart|qr-code-generator/i, "QR généré localement");
});

test("Loisirs v3d : huit cartes dans l'ordre, textes mot pour mot, pictos copiés, rien d'inventé", () => {
  const html = read("guest/loisirs.html");
  const t = strip(html);
  assert.match(html, /<title>Loisirs \| Villa Zen’O<\/title>/);
  assert.match(html, /<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">/);
  assert.match(html, /<a class="back" href="\.\/" aria-label="Accueil">/);
  assert.match(html, /<h1 class="h1 one" data-one>Loisirs<\/h1><p class="lead one" data-one>Profiter des jeux\.<\/p>/);
  assert.match(html, /<section class="tiles" aria-label="Loisirs de la villa">/);
  const cards = [...html.matchAll(/<article class="tile">[\s\S]*?<h2 data-one>([^<]+)<\/h2><p data-lines="3">([^<]+)<\/p>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(cards, [
    ["Baby-foot", "Pour vos parties" + NB + ": un geste en douceur, les verres à l’écart."],
    ["Ping-pong", "Prête pour une partie. Balles et raquettes retrouvent leur place."],
    ["PlayStation" + NB + "5", "Pour vos soirées. Un simple arrêt suffit, sans la débrancher."],
    ["Jeux de société", "À partager" + NB + ": Monopoly, Scrabble, échecs, poker…"],
    ["Livres", "Au bar" + NB + ": beaux livres sur le Maroc et reportages photo."],
    ["Game" + NB + "Boy Color", "Pokémon Rouge, pour un moment à vous, à l’abri des verres."],
    ["Tapis de yoga", "Pour un moment à vous. Le tapis retrouvera sa place."]]);
  assert.match(html, /<article class="tile close"><p data-lines="2">Chaque chose retrouvera sa place\.<\/p><\/article>/);
  const plumes = [...html.matchAll(/<svg class="plume" aria-hidden="true"[\s\S]*?<\/svg>/g)].map((m) => m[0]);
  assert.equal(plumes.length, 7);
  ["baby-foot", "ping-pong", "manette", "echecs", "livres", "gameboy", "yoga"].forEach((f, i) => {
    assert.equal(plumes[i].trim(), read("guest/systeme/pictos/plume/" + f + ".svg").replace("<svg ", '<svg class="plume" aria-hidden="true" ').trim(), f);
  });
  assert.doesNotMatch(html, /<details|class="todo"|class="menu|class="mrow/);
  assert.doesNotMatch(t, /\bMAD\b|\bDH\b|pièce|€|à ranger|éteignez|doucement|merci de tout remettre/i);
  assert.doesNotMatch(read("guest/systeme/loisirs.css").replace(/\/\*[\s\S]*?\*\//g, ""), /\.menu|\.mrow|\.todo|Italic|italic/);
  noSecret("guest/loisirs.html", html.replace(/<svg[\s\S]*?<\/svg>/g, ""));
});

test("Nos adresses v3b : sept sections, « Rester connecté », un seul bouton chauffeur, huit liens inchangés + quatre ajoutés (30/11)", () => {
  const html = read("guest/marrakech.html");
  const t = strip(html);
  assert.match(html, /<title>Découvrir Marrakech \| Villa Zen’O<\/title>/);
  assert.match(html, /<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">/);
  assert.match(html, /<a class="back" href="\.\/" aria-label="Accueil">/);
  assert.match(html, /<h1 class="h1 one" data-one>Découvrir Marrakech<\/h1><p class="lead one" data-one>Nos bonnes adresses, pour votre séjour\.<\/p>/);
  const secs = [...html.matchAll(/<section class="acc" id="acc-([a-z]+)"><button type="button" class="acc-btn" id="btn-\1" aria-expanded="false" aria-controls="p-\1"><span class="pic">([\s\S]*?)<\/span><h2 data-one>([^<]+)<\/h2>/g)];
  assert.deepEqual(secs.map((m) => [m[1], m[3]]), [["sim", "Rester connecté"], ["change", "Taux de change"], ["majorelle", "Jardin Majorelle"], ["medina", "La médina"],
    ["diner", "Dîner et spectacle"], ["mavenue", "M" + NB + "Avenue"], ["courses", "Vos courses"]]);
  ["rester-connecte", "enveloppe", "majorelle", "souk", "restaurant", "babouches", "panier-courses"].forEach((f, i) => {
    assert.equal(secs[i][2].trim(), read("guest/systeme/pictos/plume/" + f + ".svg").replace("<svg ", '<svg class="plume" aria-hidden="true" ').trim(), f);
  });
  for (const id of ["sim", "change", "majorelle", "medina", "diner", "mavenue", "courses"]) assert.match(html, new RegExp('<div class="panel" id="p-' + id + '" role="region" aria-labelledby="btn-' + id + '" hidden>'));
  assert.equal((html.match(/<div class="orn" aria-hidden="true"><i><\/i><\/div>/g) || []).length, 6);
  assert.doesNotMatch(html, /Cartes SIM|<details|avion|koutoubia/);
  assert.equal((html.match(/<a [^>]*href="transfert\.html#ville"/g) || []).length, 1, "un seul lien chauffeur");
  assert.match(html, /<div class="action"><a class="btn" href="transfert\.html#ville">[\s\S]*?<span>Réserver un chauffeur<\/span><\/a><\/div>/);
  assert.equal((t.match(/Réserver un chauffeur/g) || []).length, 1);
  const links = [...html.matchAll(/<a class="chip" href="([^"]+)" target="_blank" rel="noopener noreferrer"><span data-one>([^<]+)<\/span>/g)].map((m) => [m[2], m[1]]);
  assert.deepEqual(links, [["Billets uniquement en ligne", "https://www.jardinmajorelle.com/"], ["Le Jardin", "https://lejardinmarrakech.com/"], ["Nomad", "https://nomadmarrakech.com/"],
    ["BÔ ZIN", "https://bo-zin.com/"], ["Dar Soukkar", "https://www.darsoukkar.com/"], ["Safran by Koya", "https://safranmarrakech.com/"],
    ["Comptoir Darna", "https://www.comptoirmarrakech.com/"],
    // Dîner et spectacle, ajouts du 30/11 (même format, sans image).
    ["Epicurien", "https://www.essaadi.com/restaurants-marrakech/restaurants-nuit/epicurien/"], ["Villa Aaron", "https://www.instagram.com/villa_aaron_marrakech/"],
    ["SABO", "https://www.instagram.com/sabomarrakech/"], ["Farmers", "https://www.instagram.com/farmersmarrakech/"],
    ["M" + NB + "Avenue", "https://m-avenue.ma/"]]);
  assert.equal((html.match(/<a [^>]*target="_blank"/g) || []).length, 12);
  for (const s of [
    "À la sortie de l’aéroport, prenez une puce 4G" + NB + ": elle vous est offerte, et vous pourrez appeler et utiliser internet pendant tout votre séjour.",
    "Pour le meilleur taux, rendez-vous à l’Hôtel Ali, et pensez à toujours demander un reçu.",
    "Les billets se réservent uniquement sur internet" + NB + ": pensez à les acheter avant de partir.",
    "Demandez à votre chauffeur de vous déposer vers 10" + NB + "h rue Dar El Bacha.",
    "Faites-vous déposer vers 18" + NB + "h place Jemaa" + NB + "el-Fna.",
    "Pour une soirée avec musique et spectacle, nous vous recommandons BÔ ZIN, Dar Soukkar, Safran by Koya ou le Comptoir Darna.",
    "À environ 25" + NB + "minutes de la villa, M" + NB + "Avenue réunit des boutiques",
    "À 7" + NB + "minutes de la villa, sur la route de Fès, vous trouverez Atacadao, un grand supermarché.",
    "À 5" + NB + "minutes, Petromin Al Baraka est le meilleur boucher du quartier"]) assert.ok(t.includes(s), "texte : " + s);
  assert.deepEqual([...html.matchAll(/<h3 class="kicker" data-one>([^<]+)<\/h3>/g)].map((m) => m[1]), ["Le matin", "En début de soirée"]);
  assert.match(html, /setOpen\(b\.getAttribute\('aria-expanded'\)==='true'\?null:b\)/);
  assert.doesNotMatch(html, /function place\(/, "pas de place() de La Villa");
  noSecret("guest/marrakech.html", html.replace(/<svg[\s\S]*?<\/svg>/g, ""));
});

test("Décision 28/11 16:03 : prestataires externes, phrase exacte avant le lien de confirmation", () => {
  const js = read("guest/js/requests.js");
  assert.match(js, /function withStaffConfirm\(message, id, token\) \{[\s\S]*?return message \+ "\\n\\nMerci de confirmer en cliquant sur le lien :\\n" \+ confirmLink\(id, token\);/);
  assert.doesNotMatch(js, /"\\n\\nConfirmer :\\n"/);
  // Les quatre messages prestataires passent par withStaffConfirm (massage, transfert aéroport, en ville, location).
  assert.equal((js.match(/withStaffConfirm\(/g) || []).length, 5, "1 définition + 4 appels");
});

test("Rappel admin aux prestataires : même phrase avant le lien de confirmation", () => {
  const js = read("admin/js/demandes.js");
  assert.match(js, /function relanceHref\(item\) \{[\s\S]*?"\\n\\nMerci de confirmer en cliquant sur le lien :\\n" \+ confirmUrl\(item\);/);
  assert.doesNotMatch(js, /Confirmer :\\n/);
});

test("Accueil (maquette accueil-plume) : en-tête, 8 tuiles + 2 cartes dans l'ordre, pictos copiés tels quels, liens et scripts conservés", () => {
  const html = read("guest/index.html");
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">/);
  assert.match(html, /<link rel="stylesheet" href="systeme\/systeme\.css\?v=[0-9a-z]+">\n<link rel="stylesheet" href="systeme\/accueil\.css\?v=[0-9a-z]+">\n<link rel="stylesheet" href="systeme\/shell\.css\?v=[0-9a-z]+">/);
  assert.match(html, /<header class="hero stay-card" id="accueil" data-welcome-plume aria-label="[^"]+">/);
  assert.match(html, /<source media="\(max-height: 620px\)" srcset="assets\/hero-se-jour\.jpg">/);
  assert.ok(fs.statSync(path.join(root, "guest/assets/hero-se-jour.jpg")).size === 129667, "photo SE recadrée copiée");
  assert.match(html, /<span class="brand" translate="no">Villa Zen’O<\/span><span class="brand-sub">Palmeraie · Marrakech<\/span>/);
  assert.match(html, /<h1 class="hero-name">Marhaba, Invité<\/h1>/);
  assert.match(html, /<p class="hero-sub">Bienvenue à la <span translate="no">Villa Zen’O<\/span><\/p>/);
  assert.match(html, /<p class="hero-dates stay-range"><b><time datetime="2026-12-12">12<\/time> → <time datetime="2026-12-19">19 décembre<\/time><\/b><span data-stay-nights> · 7 nuits<\/span><\/p>/);
  assert.match(html, /<nav class="lang-switch" aria-label="Langue"><a href="\.\/" hreflang="fr" lang="fr" aria-current="page">FR<\/a><a href="en\/" hreflang="en" lang="en">EN<\/a><\/nav>/, "sélecteur FR/EN visible (14:16)");
  const tiles = [...html.matchAll(/<li><a class="tile" href="([a-z]+\.html)">(<svg class="plume"[\s\S]*?<\/svg>)<div><h3>([^<]+)<\/h3><p>([^<]+)<\/p><\/div><\/a><\/li>/g)];
  assert.deepEqual(tiles.map((m) => [m[1], m[3].replace(/&amp;/g, "&"), m[4]]), [
    ["transfert.html", "Transfert", "Réserver un chauffeur"], ["restauration.html", "Restauration", "Commander un repas"],
    ["massage.html", "Massages & soins", "Réserver un soin"], ["activites.html", "Expériences", "Réserver une activité"],
    ["piscine.html", "Piscine & jacuzzi", "Demander l’entretien"], ["menage.html", "Services", "Demander le ménage"],
    ["marrakech.html", "Marrakech", "Découvrir nos adresses"], ["villa.html", "La Villa", "Consulter le guide"]]);
  const files = ["transfert", "restauration", "massages", "experiences", "piscine", "services", "marrakech", "la-villa"];
  tiles.forEach((m, i) => assert.equal(m[2], read("guest/systeme/pictos/plume/accueil-" + files[i] + ".svg").trim().replace("<svg ", '<svg class="plume" aria-hidden="true" '), "accueil-" + files[i] + ".svg à l'identique"));
  const cards = [...html.matchAll(/<a href="([a-z]+\.html)" data-card="([a-z]+)"><div><strong>([^<]+)<\/strong><span>([^<]+)<\/span><\/div>(<svg class="plume-q"[\s\S]*?<\/svg>)<\/a>/g)];
  assert.deepEqual(cards.map((m) => [m[1], m[3].replace(/&amp;/g, "&"), m[4]]), [["wifi.html", "Wi-Fi & TV", "Se connecter"], ["loisirs.html", "Loisirs", "Profiter des jeux"]]);
  cards.forEach((m) => assert.equal(m[5], read("guest/systeme/pictos/plume/accueil-" + m[2] + ".svg").trim().replace("<svg ", '<svg class="plume-q" aria-hidden="true" ')));
  assert.match(html, /<div class="quick quick-c home-cards"/);
  assert.match(html, /<script src="js\/guest-shell\.js\?v=[0-9a-z]+" data-home="\.\/" data-variant="systeme"><\/script>/);
  for (const s of ["wifi-config.js", "qrcode.js", "config.js", "portal.js", "vz-fields.js", "vz-api.js", "guest-stay.js", "requests.js"]) assert.ok(html.includes(s), "script conservé : " + s);
  assert.ok(html.includes('id="wifi-qr-dialog"'), "fenêtre QR conservée");
  assert.doesNotMatch(html, /class="bottom-nav"|<dialog class="contacts-dialog"/, "barre et Contacts : guest-shell.js (variante système)");
  noSecret("guest/index.html", html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<dialog class="qr-dialog"[\s\S]*?<\/dialog>/, ""));
  // L'anglais garde l'ancienne carte (aucun changement de guest/en/).
  assert.match(read("guest/en/index.html"), /class="stay-card"/);
  assert.doesNotMatch(read("guest/en/index.html"), /data-welcome-plume/);
});

test("Restauration (maquettes restauration*.html) : pictos copiés tels quels, textes de la maquette, crochets de requests.js conservés", () => {
  const html = read("guest/restauration.html");
  assert.match(html, /<link rel="stylesheet" href="systeme\/zeno\.css\?v=[0-9a-z]+">\n<link rel="stylesheet" href="systeme\/zeno-barre\.css\?v=[0-9a-z]+">\n<link rel="stylesheet" href="systeme\/restauration\.css\?v=[0-9a-z]+">\n<link rel="stylesheet" href="systeme\/confirmation\.css\?v=[0-9a-z]+">\n<link rel="stylesheet" href="systeme\/shell\.css\?v=[0-9a-z]+">/);
  assert.match(read("guest/systeme/zeno.css"), /^\/\* Villa Zen'O — Direction « Pisé & Palmeraie » \(maquette, étape 1\)\. Copie à l'identique de site\/zeno\.css @7062313/);
  // Onglets : nom, picto, fenêtres réelles des heures (requests.js : 7 h–11 h 30, 12 h–15 h 30, 19 h–21 h).
  const tabs = [...html.matchAll(/<button type="button" class="meal-tab" role="tab" data-meal="([a-z]+)" aria-selected="(true|false)">(<svg class="plume-t"[\s\S]*?<\/svg>)<strong>([^<]+)<\/strong><span>([^<]+)<\/span><\/button>/g)];
  assert.deepEqual(tabs.map((m) => [m[1], m[2], m[4], m[5]]), [["breakfast", "false", "Petit-déjeuner", "7 h – 11 h 30"], ["lunch", "true", "Déjeuner", "12 h – 15 h 30"], ["dinner", "false", "Dîner", "19 h – 21 h"]]);
  const pic = (f, cls) => read("guest/systeme/pictos/plume/" + f + ".svg").trim().replace("<svg ", '<svg class="' + cls + '" aria-hidden="true" ');
  tabs.forEach((m, i) => assert.equal(m[3], pic(["resto-petit-dejeuner", "resto-dejeuner", "resto-diner"][i], "plume-t")));
  const incl = [...html.matchAll(/<li>(<svg class="plume-i"[\s\S]*?<\/svg>)([^<]+)<\/li>/g)];
  assert.deepEqual(incl.map((m) => m[2].replace(/&amp;/g, "&")), ["Thé & café", "Jus d’orange", "Pain & crêpes", "Fromages", "Un œuf", "Miel & confiture", "Huile d’olive"]);
  incl.forEach((m, i) => assert.equal(m[1], pic(["resto-petit-dejeuner", "resto-jus-orange", "resto-pain-crepes", "resto-fromages", "resto-oeuf", "resto-miel-confiture", "resto-huile-olive"][i], "plume-i")));
  assert.ok(html.includes(pic("resto-coupe-fruits", "pl")) && html.includes(pic("resto-dejeuner", "pl")), "pictos des suppléments");
  for (const s of ["À commander la veille · ", "Avant 9 h, supplément de 10 € pour la table.", "Pré-rempli d’après votre réservation.", "fruits de saison, pour toute la table",
    "Allergies ou demandes particulières…", "Total estimé", "Envoyer ma demande", "Rien à payer maintenant : réglé en espèces à votre départ."]) assert.ok(html.includes(s), "texte : " + s);
  assert.deepEqual([...html.matchAll(/data-menu-tab="([a-z]+)"/g)].map((m) => m[1]), ["salades", "poulet", "viande", "vegetarien"]);
  assert.deepEqual([...html.matchAll(/data-bf-tab="([a-z]+)"/g)].map((m) => m[1]), ["oeufs", "inclus", "supplements"]);
  // Crochets lus par requests.js (logique inchangée).
  for (const sel of ['name="meal"', 'name="date"', 'name="time"', 'name="adults"', 'name="kids411"', 'name="kids4"', 'name="egg_dur"', 'name="egg_brouille"', 'name="egg_au_plat"', 'name="extra_tajine"', 'name="allergies"',
    "data-meal-form", "data-request-page", 'data-panel="form"', "data-confirm", "data-confirm-list", "data-errors", "data-meal-hours", "data-meal-total", "data-meal-breakdown", "data-guests-summary", "data-guests-counters",
    "data-guests-text", "data-guests-edit", "data-unit-price", "data-adults-count", "data-kids411-count", "data-kids4-count", "data-egg-hint", 'data-extra="fruit_bowl"', 'data-extra-price="fruit_bowl"', 'data-extra-price="tajine"',
    'data-egg-row="tajine"', "data-extra-count", 'data-meal-panel="breakfast"', 'data-meal-panel="menu"', "data-meal-fouzia", "data-picker-value", "data-send-label"]) assert.ok(html.includes(sel), "crochet : " + sel);
  assert.equal((html.match(/<li class="dish" data-cat="(poulet|viande|vegetarien)" data-label="[^"]+"><span>[^<]+<\/span><span class="dish-price" data-meal-price><\/span>/g) || []).length, 10, "10 plats, prix lus par requests.js");
  assert.equal((html.match(/data-salad="/g) || []).length, 3);
  assert.doesNotMatch(html.replace(/<li class="dish"/g, ""), /class="(?:[^"]*\s)?dish(?:\s[^"]*)?"/, "aucune autre ligne .dish (requests.js les lit toutes)");
  assert.match(html, /<script src="js\/guest-shell\.js\?v=[0-9a-z]+" data-home="\.\/" data-variant="systeme"><\/script>/);
  for (const s of ["meal-prices.js", "config.js", "portal.js", "vz-fields.js", "vz-api.js", "guest-stay.js", "requests.js"]) assert.ok(html.includes(s), "script conservé : " + s);
  noSecret("guest/restauration.html", html.replace(/<svg[\s\S]*?<\/svg>/g, ""));
});

test("Restauration : Convives prérempli fermé dès l'ouverture (2 adultes tant que la réservation n'est pas connue), « Modifier » seul ne bloque plus le préremplissage", () => {
  const js = read("guest/js/requests.js");
  const body = js.slice(js.indexOf("function prefillGuests(stay)"), js.indexOf("function bfTab(name)"));
  assert.match(body, /if \(guestsTouched\) return;/);
  assert.match(body, /String\(booked \? Number\(stay\.adults\) : 2\)/, "repli : 2 adultes");
  assert.match(js, /prefillGuests\(snap0 && snap0\.stay\);/, "appelé au chargement, même sans séjour");
  assert.match(js, /if \(gedit\) guestsOpen = !guestsOpen;/, "« Modifier » n'est plus un changement des convives");
});

test("Transfert (maquettes tr-*.html) : onglets illustrés, N° de vol, case Voyageurs + Modifier, siège bébé à 0, Location Massillya, crochets conservés", () => {
  const html = read("guest/transfert.html");
  for (const f of ["zeno.css", "zeno-services.css", "zeno-formulaire.css", "zeno-barre.css", "zeno-pages.css", "transfert.css", "shell.css"]) assert.match(html, new RegExp('<link rel="stylesheet" href="systeme/' + f.replace(".", "\\.") + '\\?v=[0-9a-z]+">'));
  const pic = (f) => read("guest/systeme/pictos/plume/" + f + ".svg").trim().replace("<svg ", '<svg class="plume-t" aria-hidden="true" ');
  const tabs = [...html.matchAll(/<button type="button" class="meal-tab" role="tab" data-show="([a-z]+)" aria-selected="(?:true|false)">(<svg class="plume-t"[\s\S]*?<\/svg>)<strong>([^<]+)<\/strong><span>([^<]+)<\/span><\/button>/g)];
  assert.deepEqual(tabs.map((m) => [m[1], m[3], m[4]]), [["airport", "Aéroport", "Aller ou retour"], ["city", "En ville", "Chauffeur privé"], ["rental", "Location", "Voiture"]]);
  tabs.forEach((m, i) => assert.equal(m[2], pic(["tr-aeroport", "accueil-transfert", "tr-location"][i]), "picto " + m[1]));
  for (const s of ["Aéroport de Marrakech ↔ villa · environ 35 min", "Chauffeur privé dans Marrakech", "Avec notre agence partenaire Massillya", "<small>N° de vol</small>", "<small>Provenance</small>",
    "<small>Voyageurs</small>", '<span class="edit">Modifier</span>', "Siège bébé<small class=\"baby-hint\">50 MAD le siège</small>", "Une précision ? (facultatif)", "Ajouter une note",
    "<span>Total estimé</span>", "Règlement en espèces, directement au chauffeur", "Règlement à convenir directement avec l’agence.", "<small>Restitution</small>", "Restaurant, adresse…"]) assert.ok(html.includes(s), "texte : " + s);
  assert.doesNotMatch(html.replace(/<svg[\s\S]*?<\/svg>/g, ""), /\bDH\b/, "MAD seulement");
  assert.match(html, /<output data-baby-count aria-live="polite">0<\/output>/, "siège bébé : compteur direct à 0");
  assert.match(html, /\(v===2\?" · 2 véhicules":""\)/, "véhicules affichés seulement s'il y en a 2");
  for (const sel of ["data-transfer-form", "data-city-form", "data-rental-form", "data-request-page", 'data-panel="airport"', 'data-panel="city"', 'data-panel="rental"', "data-confirm", "data-confirm-list", "data-errors",
    'name="trip" value="arrival" checked', 'name="trip" value="departure"', 'id="date" name="date"', 'id="time" name="time"', "data-time-label", "data-flight-row", 'id="flight" name="flight_number"', 'id="origin" name="origin_city"',
    'name="passengers" value="3"', 'name="luggage" value="2"', 'name="vehicles" value="1"', 'data-step="passengers"', 'data-step="luggage"', 'data-step="vehicles"', 'data-step="baby"', "data-baby-step", 'name="baby_seats" value="0"',
    "data-vehicle-prompt", "data-price-box", "data-price-total", "data-price-break", "data-vehicle-split", "data-transfer-submit", "data-comment-toggle", "data-comment", 'id="comment" name="comment"',
    'data-city-step="-1"', "data-city-count", 'name="passengers" value="1"', 'id="city-date"', 'id="city-time"', 'id="city-destination" name="destination"',
    'id="start" name="start_date"', 'id="start-time" name="pickup_time"', 'id="end" name="end_date"', 'id="end-time" name="return_time"', 'name="car_type" value="citadine"', 'name="car_type" value="4x4"',
    'name="delivery" value="villa"', 'name="delivery" value="airport"', 'name="usage" value="marrakech"', 'name="usage" value="excursion"', 'id="rental-comment" name="comment"']) assert.ok(html.includes(sel), "crochet : " + sel);
  assert.doesNotMatch(html, /name="baby_seat"/, "pas d'interrupteur");
  assert.match(html, /<script src="js\/guest-shell\.js\?v=[0-9a-z]+" data-home="\.\/" data-variant="systeme"><\/script>/);
  for (const s of ["config.js", "portal.js", "vz-fields.js", "vz-api.js", "guest-stay.js", "requests.js"]) assert.ok(html.includes(s), "script conservé : " + s);
  assert.doesNotMatch(html.slice(html.indexOf("<script>")), /data-step|transferTouched|cityTouched/, "l'habillage ne touche ni aux compteurs ni au préremplissage");
  noSecret("guest/transfert.html", html.replace(/<svg[\s\S]*?<\/svg>/g, ""));
});

test("Services (maquette services.html) : carte Ménage, choix dessinés, phrase sous le bouton, crochets conservés", () => {
  const html = read("guest/menage.html");
  for (const f of ["zeno.css", "zeno-services.css", "zeno-barre.css", "zeno-pages.css", "menage.css", "shell.css"]) assert.ok(html.includes('href="systeme/' + f + "?v="), f);
  const pic = (f, cls) => read("guest/systeme/pictos/plume/" + f + ".svg").trim().replace("<svg ", '<svg class="' + cls + '" aria-hidden="true" ');
  assert.ok(html.includes('<div class="card heat gap">' + pic("accueil-services", "plume-h") + "<div><strong>Ménage</strong><span>Équipe sur place, de 9 h à 17 h</span></div></div>"), "carte Ménage");
  const picks = [...html.matchAll(/<label class="pick"><input type="radio" name="scope" value="([a-z]+)" data-label="([^"]+)"( checked)?><span class="ok">[\s\S]*?<\/span>(<svg class="plume-p"[\s\S]*?<\/svg>)([^<]+)<\/label>/g)];
  assert.deepEqual(picks.map((m) => [m[1], m[2], !!m[3], m[5]]), [["maison", "Toute la maison", true, "Toute la maison"], ["chambres", "Chambres uniquement", false, "Chambres uniquement"]]);
  picks.forEach((m, i) => assert.equal(m[4], pic(["services-maison", "services-chambres"][i], "plume-p")));
  for (const s of ['<h1 class="page-title">Services</h1>', "Demander le ménage", "À nettoyer", "Ajouter une note", "Une précision pour l’équipe ? (facultatif)", '<p class="confirm">Nous vous confirmerons votre demande très rapidement.</p>']) assert.ok(html.includes(s), s);
  for (const sel of ["data-menage-form", "data-request-page", 'data-panel="form"', "data-confirm", "data-confirm-list", "data-errors", 'id="date" name="date"', 'id="time" name="time"', "data-comment-toggle", "data-comment", 'id="comment" name="comment"']) assert.ok(html.includes(sel), sel);
  assert.match(html, /<script src="js\/guest-shell\.js\?v=[0-9a-z]+" data-home="\.\/" data-variant="systeme"><\/script>/);
  noSecret("guest/menage.html", html.replace(/<svg[\s\S]*?<\/svg>/g, ""));
});

test("Piscine & jacuzzi (maquettes piscine / piscine-sans-chauffage) : titre, carte chauffage, choix dessinés multiples, phrase sous le bouton, crochets conservés", () => {
  const html = read("guest/piscine.html");
  for (const f of ["zeno.css", "zeno-services.css", "zeno-barre.css", "zeno-pages.css", "piscine.css", "shell.css"]) assert.ok(html.includes('href="systeme/' + f + "?v="), f);
  const pic = (f, cls) => read("guest/systeme/pictos/plume/" + f + ".svg").trim().replace("<svg ", '<svg class="' + cls + '" aria-hidden="true" ');
  assert.match(html, /<h1 class="page-title">Piscine &amp; jacuzzi<\/h1>/);
  assert.ok(html.includes("Demander l’entretien de la piscine"));
  // Carte chauffage v1 (piscine-chauffage-v1, 29/11 11:06) : état sans chauffage par défaut, peint par requests.js.
  assert.ok(html.includes('<div class="card heat gap heating hv hv-none" data-service-extra data-heating>' + pic("accueil-piscine", "plume-h") + '<div class="hv-body"><strong data-heating-title>Chauffage sur demande</strong><ul data-heating-list hidden></ul></div><p class="hv-p" data-heating-empty>Si vous souhaitez l’eau à 28&nbsp;°C, ou plus fraîche, il vous suffit de nous en parler. Merci de nous prévenir 48&nbsp;h à l’avance.</p></div>'));
  const picks = [...html.matchAll(/<button type="button" class="pick" data-clean="([a-z]+)" data-label="([^"]+)" aria-pressed="false"><span class="ok">[\s\S]*?<\/span>(<svg class="plume-p"[\s\S]*?<\/svg>)([^<]+)<\/button>/g)];
  assert.deepEqual(picks.map((m) => [m[1], m[2], m[4]]), [["piscine", "Piscine", "Piscine"], ["jacuzzi", "Jacuzzi", "Jacuzzi"], ["jardin", "Jardin", "Jardin"]]);
  picks.forEach((m, i) => assert.equal(m[3], pic(["accueil-piscine", "piscine-jacuzzi", "piscine-jardin"][i], "plume-p")));
  for (const s of ["À entretenir", "Ajouter une note", "Une précision pour l’équipe ? (facultatif)", '<p class="confirm">Nous vous confirmerons votre demande très rapidement.</p>']) assert.ok(html.includes(s), s);
  for (const sel of ["data-pool-form", "data-request-page", 'data-panel="form"', "data-confirm", "data-confirm-list", "data-errors", 'id="date" name="date"', 'id="time" name="time"', "data-comment-toggle", "data-comment", 'id="comment" name="comment"']) assert.ok(html.includes(sel), sel);
  assert.doesNotMatch(read("guest/js/requests.js"), /4 jours × 60 € = 240 €/, "plus d'exemple de chauffage fixe");
  noSecret("guest/piscine.html", html.replace(/<svg[\s\S]*?<\/svg>/g, ""));
});

test("Massages & soins (maquettes ms-*.html) : onglets courts, ligne nom / horloge + durée | prix, « + », Épilation zones × personnes, brochure sous la note, renommages affichés", () => {
  const html = read("guest/massage.html");
  for (const f of ["zeno.css", "zeno-services.css", "zeno-formulaire.css", "zeno-options.css", "zeno-barre.css", "zeno-pages.css", "massage.css", "shell.css"]) assert.ok(html.includes('href="systeme/' + f + "?v="), f);
  assert.deepEqual([...html.matchAll(/<button type="button" role="tab" data-tab="([a-z]+)" aria-selected="(?:true|false)">([^<]+)<sup/g)].map((m) => m[2]), ["Massages", "Gommages", "Visage", "Ongles", "Épilation"]);
  assert.deepEqual([...html.matchAll(/<div class="care-cat" data-category="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")), ["Massages", "Gommages", "Soins visage & corps", "Manucure & pédicure", "Épilation"], "catégories envoyées inchangées");
  assert.match(html, /<span class="nm">Massage découverte<\/span><span class="l3"><span class="dd"><svg class="ck"[^>]*>[\s\S]*?<\/svg>30 min<\/span><i class="sep"><\/i><span class="pd">300 MAD<\/span><\/span>/, "nom, horloge + durée | prix");
  assert.equal((html.match(/<button type="button" class="addb" data-add/g) || []).length, 14, "« + » sur chaque soin (hors épilation)");
  // Renommages affichés ; libellé envoyé au prestataire inchangé.
  for (const [shown, sent] of [["Duvet, sourcils", "Duvet, sourcils ou menton"], ["Mains à l’orientale", "Beauté des mains à l’Orientale"], ["Pieds à l’orientale", "Beauté des pieds à l’Orientale"]]) {
    assert.ok(html.includes('data-label="' + sent + '"'), "envoyé : " + sent);
    assert.ok(html.includes(">" + shown + "<"), "affiché : " + shown);
    assert.ok(!html.includes(">" + sent + "<"), "plus affiché : " + sent);
  }
  assert.equal((html.match(/<div class="soin zone"/g) || []).length, 8, "8 zones d'épilation à cocher");
  assert.match(html, /<div class="svc grid2"/);
  assert.match(html, /Nombre de personnes<\/span><span class="stepper" role="group" aria-labelledby="epil-people"><button type="button" data-epil-step="-1"/);
  const note = html.indexOf("data-comment-toggle"), bro = html.indexOf("data-brochure-open"), foot = html.indexOf('class="foot"');
  assert.ok(note > 0 && note < bro && bro < foot, "« Voir la brochure » sous la note, avant le total");
  for (const s of ["À prévoir au moins 24 h à l’avance", "Ajouter une note", "Une précision ? (facultatif)", "<span>Total estimé</span>", "Règlement en espèces auprès du prestataire, à la fin du soin", "Voir la brochure"]) assert.ok(html.includes(s), s);
  for (const sel of ["data-massage-form", "data-request-page", 'data-panel="form"', "data-confirm", "data-confirm-list", "data-errors", 'id="date" name="date"', 'id="time" name="time"', "data-price-box", "data-price-total", "data-price-break",
    "data-comment-toggle", "data-comment", 'id="comment" name="comment"', "data-brochure", "data-brochure-pages", "data-brochure-close", "data-brochure-live", 'data-brochure-go="-1"', 'data-brochure-go="1"']) assert.ok(html.includes(sel), sel);
  assert.equal((html.match(/class="soin-pick/g) || []).length, 22); assert.equal((html.match(/<output data-soin-count>/g) || []).length, 22);
  assert.doesNotMatch(html.replace(/<svg[\s\S]*?<\/svg>/g, ""), /\bDH\b/);
  noSecret("guest/massage.html", html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<dialog[\s\S]*?<\/dialog>/, ""));
});

test("Expériences (maquettes exp-quad / exp-cheval) : titre, sous-titre, onglets illustrés sans prix, lignes « Pour 1 / 2 personnes · 1 h · prix », Cheval sans total, phrase sous le bouton", () => {
  const html = read("guest/activites.html");
  for (const f of ["zeno.css", "zeno-services.css", "zeno-formulaire.css", "zeno-options.css", "zeno-barre.css", "zeno-pages.css", "activites.css", "shell.css"]) assert.ok(html.includes('href="systeme/' + f + "?v="), f);
  assert.match(html, /<h1 class="page-title">Expériences<\/h1>/); assert.ok(html.includes('<p class="page-lead">Prise en charge à la villa</p>'));
  const pic = (f) => read("guest/systeme/pictos/plume/" + f + ".svg").trim().replace("<svg ", '<svg class="plume-t" aria-hidden="true" ');
  const tabs = [...html.matchAll(/<label class="meal-tab" role="tab"><input type="radio" name="activity" value="([a-z]+)" data-label="([^"]+)" data-duration="([^"]*)" data-sentence="[^"]+"(?: checked)?>(<svg class="plume-t"[\s\S]*?<\/svg>)<strong>([^<]+)<\/strong><\/label>/g)];
  assert.deepEqual(tabs.map((m) => [m[1], m[2], m[3], m[5]]), [["quad", "Excursion en quad", "1 heure", "Quad"], ["dromadaire", "Balade à dos de dromadaire", "1 heure", "Dromadaire"], ["cheval", "Balade à cheval", "", "Cheval"]], "valeurs envoyées inchangées");
  tabs.forEach((m, i) => assert.equal(m[4], pic(["exp-quad", "accueil-experiences", "exp-cheval"][i])));
  assert.doesNotMatch(html.slice(html.indexOf('class="meal-tabs"'), html.indexOf('data-mix="quad"')), /MAD|Sur demande/, "onglets sans prix");
  const rows = [...html.matchAll(/<span class="t">(Pour \d personnes?)<small>([^<]+)<\/small><\/span><span class="stepper"><button type="button" data-count="([a-z0-9]+)"/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(rows, [["Pour 1 personne", "1 h · 300 MAD", "quad1"], ["Pour 2 personnes", "1 h · 350 MAD", "quad2"], ["Pour 1 personne", "1 h · 200 MAD", "drom1"], ["Pour 2 personnes", "1 h · 250 MAD", "drom2"]]);
  for (const [n, p, s, wa] of [["quad1", 300, 1, "Quads 1 personne"], ["quad2", 350, 2, "Quads 2 personnes"], ["drom1", 200, 1, "Dromadaires 1 personne"], ["drom2", 250, 2, "Dromadaires 2 personnes"]]) assert.ok(html.includes(`name="${n}" value="0" data-price="${p}" data-seats="${s}" data-wa="${wa}"`), n);
  assert.match(html, /<div class="optlist gap" data-horse-people hidden><div class="opt"><span class="t">Nombre de personnes<\/span>[\s\S]*?data-count="riders"[\s\S]*?name="riders" value="1"/);
  for (const s of ["Ajouter une note", "Une précision ? (facultatif)", "<span>Total estimé</span>", '<p class="cash">En espèces, la veille, auprès de l’agent de sécurité.</p>']) assert.ok(html.includes(s), s);
  for (const sel of ["data-activity-form", "data-request-page", 'data-panel="form"', "data-confirm", "data-confirm-list", "data-errors", 'id="date" name="date"', 'id="time" name="time"', "data-price-box", "data-price-total", "data-price-break", "data-comment-toggle", "data-comment", 'id="comment" name="comment"']) assert.ok(html.includes(sel), sel);
  assert.doesNotMatch(html.replace(/<svg[\s\S]*?<\/svg>/g, ""), /\bDH\b/);
  noSecret("guest/activites.html", html.replace(/<svg[\s\S]*?<\/svg>/g, ""));
});

test("Accès (maquette acces.html) : sans fil d'Ariane ni phrase d'intro, deux cartes d'itinéraire, bandeau Attention (11,5 px sur petit écran), plan agrandissable, liens Google Maps et Waze inchangés", () => {
  const html = read("guest/acces.html");
  for (const f of ["zeno.css", "zeno-services.css", "zeno-barre.css", "zeno-pages.css", "acces.css", "shell.css"]) assert.ok(html.includes('href="systeme/' + f + "?v="), f);
  assert.match(html, /<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">/);
  assert.match(html, /<h1 class="page-title">Accès à la villa<\/h1>/);
  assert.doesNotMatch(html, /Accueil \/ Votre arrivée|Retrouvez facilement votre chemin/, "ni fil d'Ariane ni intro");
  assert.deepEqual([...html.matchAll(/<h3><strong>([^<]+)<\/strong><\/h3>/g)].map((m) => m[1]), ["Itinéraire 1", "Itinéraire 2"]);
  for (const s of ["Votre itinéraire", "Environ 20 min", "Recommandé", "Par la pharmacie", "Par Bab Atlas", "20 min", "21 min", "Au feu, pharmacie sur votre gauche : tournez à gauche, puis tout droit.",
    "Sur la N8 jusqu’au rond-point Bab Atlas, puis à gauche.", "<b>Attention :</b> ne prenez jamais la piste le long du Palais Namaskar, même si le GPS la propose."]) assert.ok(html.includes(s), s);
  assert.match(html, /<a class="p" href="https:\/\/www\.google\.com\/maps\/dir\/\?api=1&amp;origin=31\.6347,-8\.0089&amp;destination=31\.676719,-7\.909583&amp;waypoints=31\.650133,-7\.929123&amp;travelmode=driving">[\s\S]*?Google Maps<\/a>/);
  assert.match(html, /<a class="s" href="https:\/\/www\.waze\.com\/ul\?ll=31\.676719,-7\.909583&amp;navigate=yes">[\s\S]*?Waze<\/a>/);
  assert.match(html, /data-open-map[\s\S]*?<img src="assets\/acces-carte\.webp"/); assert.match(html, /<dialog class="route-lightbox" id="route-lightbox"/);
  const css = read("guest/systeme/acces.css");
  assert.match(css, /\.att\{[^}]*color:#A3261C;font:400 12\.5px\/1\.35/); assert.match(css, /@media \(max-height:620px\)\{[^\n]*\.att\{padding:6px 10px;font-size:11\.5px\}/, "alerte 11,5 px (maquette validée, 28/11 11:29)");
  assert.match(html, /<script src="js\/guest-shell\.js\?v=[0-9a-z]+" data-home="\.\/" data-variant="systeme"><\/script>/);
  noSecret("guest/acces.html", html.replace(/<svg[\s\S]*?<\/svg>/g, ""));
});
