/* Dépenses v2e (maquette admin/depense-v2e, validée 29/11/2026). French.
   Une seule page, deux modes : « Ponctuelle » (une dépense à la fois,
   formulaire depense-v1 : Courses, Fournitures, Réparations) et « Du mois »
   (lignes récurrentes préremplies avec les montants du mois précédent,
   enregistrées d'un seul bouton). « MAD » partout (jamais « DH ») ; € et
   MAD jamais additionnés (un total par devise). Villa Zen'O seulement.
   Enregistrement groupé (30/11) : « Du mois » envoie tout le mois en UN
   appel depenses-batch (tout ou rien, identifiants stables donc un renvoi
   ne double rien) ; une ligne à 0 ne crée pas d'écriture. Script ancien
   (action inconnue) : repli sur save-depense / delete-depense l'un après
   l'autre. */
(function () {
  "use strict";

  var stats = window.AdminStats;
  var shell = window.AdminShell || { TEST_MODE: true, SCRIPT_URL: "", session: function () { return ""; } };
  var calc = window.AdminCalc;
  var RATE = stats && stats.RATE ? stats.RATE : 10;
  var MONTH_FULL = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
  // Ponctuelle : catégories restantes (les lignes récurrentes sont « Du mois »).
  var PONCT = [["courses", "Courses"], ["fournitures", "Fournitures"], ["reparations", "Réparations"]];
  var OLD_CATS = (stats && stats.CATS) || {};
  /* Lignes récurrentes (Jedy, 29/11 13 h 16), dans cet ordre. key : identifiant
     stable (écriture « m-AAAA-MM-key ») ; cat : catégorie existante de Stats
     Dépenses v2 (pour que les écrans validés continuent d'additionner) ;
     detail : ce que Stats affiche à côté de la catégorie ; def : montant
     habituel en MAD, utilisé seulement s'il n'y a rien le mois précédent. */
  var LINES = [
    { key: "fouzia", nom: "Fouzia", cat: "salaires", detail: "Fouzia", def: 3000 },
    // Clé « nader » gardée telle quelle (identifiant m-AAAA-MM-nader des mois
    // déjà enregistrés) ; seul le libellé devient « Nadera » (Jedy, 29/11).
    { key: "nader", nom: "Nadera", cat: "salaires", detail: "Nadera", def: 3500 },
    { key: "khalid", nom: "Khalid", cat: "salaires", detail: "Khalid", def: 3500 },
    { key: "youssef", nom: "Youssef", cpl: "Ramassage des ordures", cat: "ordures", detail: "Youssef", def: 500 },
    { key: "jardin", nom: "Jardin", cpl: "Frère de Khalid", cat: "jardinier", detail: "Frère de Khalid", def: 300 },
    { key: "citerne", nom: "Citerne", cat: "citerne", detail: "", def: 250 },
    { key: "saidia", nom: "Saidia", cpl: "Ménage d’appoint", note: "si besoin", cat: "menage", detail: "Saidia", def: 0 }
  ];
  var BACK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>';
  var CAL = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="1.6"/><path d="M8 3.6v3.6M16 3.6v3.6M4 10h16"/></svg>';
  var CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.5a1.5 1.5 0 0 1 1.5-1.5h2.3l1.4-2h5.6l1.4 2h2.3A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.8" r="3.3"/></svg>';

  // mode: "ponctuelle" | "mois". one: the single expense. month: AAAA-MM.
  var model = { id: "", amount: "", devise: "dh", categorie: "", detail: "", date: "", fournisseur: "", facture_url: "", facture_nom: "" };
  var state = { mode: "ponctuelle", month: "", lines: {}, source: "", dirty: false, saving: false, wanted: "" };

  function esc(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function query(name) {
    try { return new URLSearchParams(window.location.search).get(name) || ""; } catch (e) { return ""; }
  }
  // Vraie date du jour (Africa/Casablanca sur le téléphone). Jamais la date
  // d'exemple figée de Stats (16 déc. 2026, TEST_MODE) : « Du mois » ouvrait
  // décembre et une dépense ponctuelle était datée du 16 décembre.
  function today() {
    if (calc && calc.todayIso) return calc.todayIso();
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function all() {
    return stats && stats.all ? stats.all() : [];
  }
  function find(id) {
    var found = null;
    all().forEach(function (item) { if (item.id === id) found = item; });
    return found;
  }
  function face(iso) {
    return calc ? calc.dayText(iso, true) : iso;
  }
  function isDh(devise) {
    var d = String(devise || "").toLowerCase();
    return d === "dh" || d === "mad";
  }

  /* ---------- Montants ---------- */
  // « 3 000 », « 3000 », « 12,5 » → nombre ; "" → 0 ; illisible ou négatif → NaN.
  function parseAmount(text) {
    var t = String(text == null ? "" : text).replace(/[\s  ]/g, "").replace(",", ".");
    if (!t) return 0;
    if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
    return Number(t);
  }
  // 11050 → « 11 050 » (espace insécable fine), 12.5 → « 12,50 ».
  function fmtAmount(n) {
    if (!isFinite(n)) return "";
    var whole = Math.round(n * 100) % 100 === 0;
    var parts = (whole ? String(Math.round(n)) : n.toFixed(2)).split(".");
    return parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ") + (parts[1] ? "," + parts[1] : "");
  }
  function monthTitle(month) {
    var p = String(month || "").split("-");
    return p.length < 2 ? "" : MONTH_FULL[Number(p[1]) - 1] + " " + p[0];
  }
  function prevMonth(month) {
    var y = Number(month.slice(0, 4));
    var m = Number(month.slice(5, 7)) - 1;
    if (m < 1) { m = 12; y -= 1; }
    return y + "-" + (m < 10 ? "0" : "") + m;
  }
  function lineId(month, key) { return "m-" + month + "-" + key; }
  // « m-2026-11-fouzia » → { month: "2026-11", key: "fouzia" } (lignes connues seulement).
  function parseLineId(id) {
    var m = String(id || "").match(/^m-(\d{4}-\d{2})-([a-z]+)$/);
    if (!m) return null;
    for (var i = 0; i < LINES.length; i++) if (LINES[i].key === m[2]) return { month: m[1], key: m[2] };
    return null;
  }
  function recordsOf(items, month) {
    var map = null;
    (items || []).forEach(function (it) {
      var p = parseLineId(it.id);
      if (!p || p.month !== month) return;
      map = map || {};
      map[p.key] = it;
    });
    return map;
  }
  /* Préremplissage : le mois affiché s'il est déjà enregistré (modification),
     sinon le mois précédent, sinon les lignes habituelles. Une ligne absente
     d'un mois enregistré vaut 0 (elle avait été laissée à 0). */
  function prefill(items, month) {
    var source = "habituel";
    var map = recordsOf(items, month);
    if (map) source = "mois";
    else {
      map = recordsOf(items, prevMonth(month));
      if (map) source = "precedent";
    }
    var lines = {};
    LINES.forEach(function (line) {
      if (!map) { lines[line.key] = { amount: line.def, devise: "dh" }; return; }
      var it = map[line.key];
      if (!it) { lines[line.key] = { amount: 0, devise: "dh" }; return; }
      var dh = isDh(it.devise_saisie) || !it.devise_saisie;
      lines[line.key] = { amount: Number(dh ? it.montant_dh : it.montant_eur) || 0, devise: dh ? "dh" : "eur" };
    });
    return { source: source, lines: lines };
  }
  // Un total par devise, jamais additionnés.
  function totals(lines) {
    var t = { dh: 0, eur: 0, hasDh: false, hasEur: false };
    LINES.forEach(function (line) {
      var v = lines[line.key];
      var n = v ? parseAmount(v.text != null ? v.text : v.amount) : 0;
      if (!(n > 0)) return;
      if (v.devise === "eur") { t.eur += n; t.hasEur = true; } else { t.dh += n; t.hasDh = true; }
    });
    return t;
  }
  function record(base, cents, devise) {
    var eur = devise === "eur" ? cents : Math.round(cents / RATE);
    var dh = devise === "eur" ? cents * RATE : cents;
    base.montant_eur = eur / 100;
    base.montant_dh = dh / 100;
    base.devise_saisie = devise === "eur" ? "eur" : "dh";
    return base;
  }
  /* Envois du mois : save-depense pour chaque ligne > 0, delete-depense pour
     une ligne déjà enregistrée ce mois et remise à 0, rien sinon. */
  function monthOps(lines, month, items, stamp) {
    var saved = recordsOf(items, month) || {};
    var ops = [];
    var bad = "";
    LINES.forEach(function (line) {
      var v = lines[line.key] || { amount: 0, devise: "dh" };
      var n = parseAmount(v.text != null ? v.text : v.amount);
      if (isNaN(n)) { if (!bad) bad = line.nom; return; }
      var id = lineId(month, line.key);
      if (n > 0) {
        var rec = record({ id: id, date: month + "-01", categorie: line.cat, detail: line.detail, fournisseur: "", facture_url: "", facture_nom: "", cree_le: stamp || month + "-01" }, Math.round(n * 100), v.devise);
        ops.push({ action: "save-depense", depense: rec, facture_base64: "", facture_nom: "" });
      } else if (saved[line.key]) {
        ops.push({ action: "delete-depense", id: id });
      }
    });
    return { ops: ops, bad: bad };
  }

  /* ---------- Dessin ---------- */
  function header(editing) {
    return '<a class="back" href="stats.html?vue=depenses">' + BACK + "<span>Dépenses</span></a>"
      + '<header class="top"><h1>' + (editing ? "Modifier la dépense" : "Dépenses") + "</h1></header>"
      + (editing ? "" : '<div class="mode" role="group" aria-label="Type de saisie">'
        + '<button type="button" data-mode="ponctuelle" aria-pressed="' + (state.mode === "ponctuelle") + '">Ponctuelle</button>'
        + '<button type="button" data-mode="mois" aria-pressed="' + (state.mode === "mois") + '">Du mois</button></div>');
  }
  function oneHtml() {
    var editing = !!model.id;
    var cats = PONCT.slice();
    if (model.categorie && !PONCT.some(function (c) { return c[0] === model.categorie; })) cats.unshift([model.categorie, OLD_CATS[model.categorie] || model.categorie]);
    var detail = model.categorie === "reparations"
      ? '<div class="f"><label class="label" for="dep-detail">Détail</label><input class="in" id="dep-detail" name="detail" value="' + esc(model.detail) + '" placeholder="plombier, électricien…" autocomplete="off"></div>'
      : "";
    var photo = model.facture_url
      ? '<span class="ph-ico has"><img alt="" src="' + esc(model.facture_url) + '"></span><span class="ph-t"><em>' + esc(model.facture_nom || "facture.jpg") + "</em><small>Remplacer la photo</small></span>"
      : '<span class="ph-ico">' + CAM + '</span><span class="ph-t"><em>Ajouter une photo</em><small>Appareil ou fichier</small></span>';
    return '<form class="xp one" data-one novalidate>'
      + '<div class="f"><label class="label" for="dep-amount">Montant</label><div class="amount-row">'
      + '<input class="in amount" id="dep-amount" name="amount" inputmode="decimal" value="' + esc(model.amount) + '" placeholder="0" autocomplete="off">'
      + '<div class="dseg" role="group" aria-label="Devise">'
      + '<button type="button" data-devise="dh" aria-pressed="' + isDh(model.devise) + '">MAD</button>'
      + '<button type="button" data-devise="eur" aria-pressed="' + (model.devise === "eur") + '">€</button></div></div></div>'
      + '<div class="f"><p class="label" id="dep-l-cat">Catégorie</p><div class="cats" role="group" aria-labelledby="dep-l-cat">' + cats.map(function (cat) {
        return '<button type="button" data-cat="' + esc(cat[0]) + '" aria-pressed="' + (model.categorie === cat[0]) + '">' + esc(cat[1]) + "</button>";
      }).join("") + "</div></div>"
      + detail
      + '<div class="pair"><div class="f"><label class="label" for="dep-date">Date</label><span class="date-fr"><input type="date" lang="fr" id="dep-date" name="date" value="' + esc(model.date) + '">' + CAL + '<span class="date-face" aria-hidden="true">' + esc(face(model.date)) + "</span></span></div>"
      + '<div class="f"><label class="label" for="dep-four">Fournisseur</label><input class="in" id="dep-four" name="fournisseur" value="' + esc(model.fournisseur) + '" placeholder="Facultatif" autocomplete="off"></div></div>'
      + '<div class="f"><p class="label">Photo de la facture</p><label class="photo">' + photo + '<input type="file" accept="image/*" capture="environment" data-file aria-label="Photo de la facture"></label></div>'
      + '<p class="form-error" data-error role="alert"></p>'
      + '<div class="acts"><button type="submit" class="btn">Enregistrer la dépense</button>'
      + (editing ? '<button type="button" class="btn ghost" data-delete>Supprimer</button>' : "") + "</div>"
      + "</form>";
  }
  function lineText(v) {
    if (v.text != null) return v.text;
    return fmtAmount(Number(v.amount) || 0);
  }
  function totalsHtml() {
    var t = totals(state.lines);
    var showDh = t.hasDh || !t.hasEur;
    return '<p class="tot" data-tot="mad"' + (showDh ? "" : " hidden") + '><span class="label">Total MAD</span><b>' + fmtAmount(t.dh) + " <small>MAD</small></b></p>"
      + '<p class="tot" data-tot="eur"' + (t.hasEur ? "" : " hidden") + '><span class="label">Total €</span><b>' + fmtAmount(t.eur) + " <small>€</small></b></p>";
  }
  function monthHtml() {
    return '<form class="xp mois" data-month novalidate>'
      + '<div class="month"><h2>' + esc(monthTitle(state.month)) + '</h2><span class="hint">Lignes habituelles</span></div>'
      + '<ul class="lines card">' + LINES.map(function (line) {
        var v = state.lines[line.key] || { amount: 0, devise: "dh" };
        var full = line.nom + (line.cpl ? " · " + line.cpl : "");
        return '<li class="line" data-line="' + line.key + '">'
          + '<span class="name"><label for="m-' + line.key + '">' + esc(line.nom) + (line.cpl ? ' <span class="cpl">· ' + esc(line.cpl) + "</span>" : "") + "</label>"
          + (line.note ? '<span class="note">' + esc(line.note) + "</span>" : "") + "</span>"
          + '<span class="val"><input class="in amt" id="m-' + line.key + '" inputmode="decimal" value="' + esc(lineText(v)) + '" autocomplete="off" data-amt="' + line.key + '">'
          + '<span class="dev" role="group" aria-label="Devise ' + esc(full) + '">'
          + '<button type="button" data-ldev="dh" aria-pressed="' + (v.devise !== "eur") + '">MAD</button>'
          + '<button type="button" data-ldev="eur" aria-pressed="' + (v.devise === "eur") + '">€</button></span></span></li>';
      }).join("") + "</ul>"
      + '<div class="totals" aria-live="polite" data-totals>' + totalsHtml() + "</div>"
      + '<p class="form-error" data-error role="alert"></p>'
      + '<button type="submit" class="btn" data-save-month' + (state.saving ? " disabled" : "") + ">Enregistrer les dépenses du mois</button>"
      + "</form>";
  }
  function paint() {
    var root = document.querySelector("[data-depense]");
    if (!root) return;
    var editing = !!model.id;
    root.innerHTML = header(editing) + (state.mode === "mois" && !editing ? monthHtml() : oneHtml());
    var date = root.querySelector("[name=date]");
    if (date) date.addEventListener("change", function () {
      model.date = date.value;
      var span = root.querySelector(".date-face");
      if (span) span.textContent = face(model.date);
    });
  }
  function paintTotals() {
    var box = document.querySelector("[data-totals]");
    if (box) box.innerHTML = totalsHtml();
  }
  function applyPrefill() {
    if (state.dirty || state.saving) return;
    var p = prefill(all(), state.month);
    state.lines = p.lines;
    state.source = p.source;
  }

  /* ---------- Ponctuelle ---------- */
  function readForm() {
    var root = document.querySelector("[data-one]");
    if (!root) return;
    model.amount = root.querySelector("[name=amount]").value;
    model.detail = (root.querySelector("[name=detail]") || {}).value || "";
    model.date = root.querySelector("[name=date]").value;
    model.fournisseur = root.querySelector("[name=fournisseur]").value;
  }
  function amountCents() {
    var n = parseAmount(model.amount);
    if (!(n > 0)) return 0;
    return Math.round(n * 100);
  }
  function keepLocal(records, gone) {
    var bag = stats.readExtra();
    var ids = {};
    records.forEach(function (r) { ids[r.id] = true; });
    bag.items = (bag.items || []).filter(function (item) { return !ids[item.id] && gone.indexOf(item.id) < 0; }).concat(records);
    bag.gone = (bag.gone || []).filter(function (id) { return !ids[id]; });
    gone.forEach(function (id) { if (bag.gone.indexOf(id) < 0) bag.gone.push(id); });
    stats.saveExtra(bag);
    if (shell.invalidate) shell.invalidate("depenses");
  }
  function saveOne() {
    readForm();
    var error = document.querySelector("[data-error]");
    if (!amountCents()) { error.textContent = "Indiquez un montant."; return; }
    if (!model.categorie) { error.textContent = "Choisissez une catégorie."; return; }
    if (!model.date) { error.textContent = "Indiquez la date."; return; }
    error.textContent = "";
    var rec = record({
      id: model.id || ("x" + Date.now().toString(36)),
      date: model.date,
      categorie: model.categorie,
      detail: model.categorie === "reparations" ? model.detail : "",
      fournisseur: model.fournisseur,
      facture_url: model.facture_url,
      facture_nom: model.facture_nom,
      cree_le: model.date
    }, amountCents(), model.devise);
    keepLocal([rec], []);
    run([{
      action: "save-depense",
      depense: rec,
      facture_base64: model.facture_url && model.facture_url.indexOf("base64,") > 0 ? model.facture_url : "",
      facture_nom: model.facture_nom
    }]);
  }
  function remove() {
    keepLocal([], [model.id]);
    run([{ action: "delete-depense", id: model.id }]);
  }

  /* ---------- Du mois ---------- */
  function saveMonth() {
    if (state.saving) return;
    var error = document.querySelector("[data-error]");
    var plan = monthOps(state.lines, state.month, all(), today());
    if (plan.bad) { error.textContent = "Vérifiez le montant : " + plan.bad + "."; return; }
    if (!plan.ops.length) { error.textContent = "Indiquez au moins un montant."; return; }
    error.textContent = "";
    keepLocal(plan.ops.filter(function (op) { return op.depense; }).map(function (op) { return op.depense; }),
      plan.ops.filter(function (op) { return !op.depense; }).map(function (op) { return op.id; }));
    state.saving = true;
    var button = document.querySelector("[data-save-month]");
    if (button) button.disabled = true;
    runBatch(batchOf(plan.ops, state.month), plan.ops, function () {
      state.saving = false;
      if (button) button.disabled = false;
    });
  }
  // Un seul envoi pour le mois : lignes à écrire + identifiants à supprimer.
  // lot : clé du lot, gardée pour « Réessayer » (le script répond avec).
  function batchOf(ops, month) {
    return {
      action: "depenses-batch",
      lot: "lot-" + month + "-" + Date.now().toString(36),
      depenses: ops.filter(function (op) { return op.depense; }).map(function (op) { return op.depense; }),
      supprimer: ops.filter(function (op) { return !op.depense; }).map(function (op) { return op.id; })
    };
  }
  /* Script d'avant le 30/11 : depenses-batch lui est inconnue. Il passe
     alors par le chemin invité (invalid_link) ou répond sans la marque
     batch:true que le nouveau script met dans chaque réponse. */
  function oldScript(result) {
    if (result.ok) return !(result.data && result.data.batch);
    if (result.kind === "invalid_link") return true;
    return result.kind === "server" && !(result.data && result.data.batch) && result.error === "refused";
  }
  function lineName(id) {
    var p = parseLineId(id);
    for (var i = 0; p && i < LINES.length; i++) if (LINES[i].key === p.key) return LINES[i].nom;
    return "";
  }
  /* Un appel, attendu : « Enregistrement… », puis retour à Stats si ok:true ;
     sinon le message reste sur la page avec « Réessayer » (même lot). */
  function runBatch(body, ops, onFail) {
    var note = statusNode();
    if (note) { note.hidden = false; note.removeAttribute("data-api-error"); note.textContent = "Enregistrement…"; reveal(note); }
    shell.api.post(body).then(function (result) {
      if (oldScript(result)) { run(ops, onFail); return; }
      if (result.ok) { done(); return; }
      if (onFail) onFail();
      if (!note) return;
      var bad = result.data && result.data.error === "invalid" ? lineName(result.data.id) : "";
      if (bad) {
        note.textContent = "Vérifiez le montant : " + bad + ". Rien n’a été enregistré.";
        reveal(note);
        return;
      }
      shell.showError(note, result, function () {
        state.saving = true;
        var b = document.querySelector("[data-save-month]");
        if (b) b.disabled = true;
        runBatch(body, ops, onFail);
      }, "save");
      reveal(note);
    }, function () {
      if (onFail) onFail();
      if (note) { shell.showError(note, { ok: false, kind: "network" }, function () { runBatch(body, ops, onFail); }, "save"); reveal(note); }
    });
  }
  // Le message est sous le bouton : le ramener à l'écran (au-dessus de la
  // barre d'onglets fixe).
  function reveal(node) {
    try { node.scrollIntoView({ block: "center" }); } catch (e) {}
  }
  function statusNode() {
    var root = document.querySelector("[data-depense]");
    var note = root && root.querySelector("[data-depense-error]");
    if (root && !note) {
      note = document.createElement("p");
      note.className = "form-error";
      note.setAttribute("data-depense-error", "");
      note.setAttribute("role", "status");
      root.appendChild(note);
    }
    return note;
  }
  function done() {
    if (shell.invalidate) shell.invalidate("depenses");
    window.location.href = "stats.html?vue=depenses";
  }

  /* Awaited writes (shared client), one after the other: back to Stats only
     after every ok:true; otherwise the error stays on the page with
     « Réessayer », which resumes at the write that failed. */
  function run(ops, onFail) {
    var note = statusNode();
    var i = 0;
    function next() {
      if (i >= ops.length) { done(); return; }
      if (note) { note.hidden = false; note.textContent = ops.length > 1 ? "Enregistrement… " + (i + 1) + "/" + ops.length : "Enregistrement…"; }
      shell.api.post(ops[i]).then(function (result) {
        if (result.ok) { i += 1; next(); return; }
        if (onFail) onFail();
        if (note) shell.showError(note, result, function () {
          if (state.mode === "mois") {
            state.saving = true;
            var b = document.querySelector("[data-save-month]");
            if (b) b.disabled = true;
          }
          next();
        }, "save");
      });
    }
    next();
  }

  /* ---------- Démarrage ---------- */
  function loadOne(existing) {
    var dh = isDh(existing.devise_saisie);
    model.id = existing.id;
    model.amount = String(dh ? existing.montant_dh : existing.montant_eur).replace(".", ",");
    model.devise = dh ? "dh" : "eur";
    model.categorie = existing.categorie;
    model.detail = existing.detail || "";
    model.date = existing.date;
    model.fournisseur = existing.fournisseur || "";
    model.facture_url = existing.facture_url || "";
    model.facture_nom = existing.facture_nom || "";
  }
  function boot() {
    var root = document.querySelector("[data-depense]");
    if (!root || document.body.classList.contains("is-locked") || !stats) return;
    var asked = query("id");
    var mois = query("mois");
    var fromLine = parseLineId(asked);
    state.month = /^\d{4}-\d{2}$/.test(mois) ? mois : today().slice(0, 7);
    if (fromLine) { state.month = fromLine.month; state.mode = "mois"; asked = ""; }
    if (query("mode") === "mois") state.mode = "mois";
    var existing = asked ? find(asked) : null;
    if (existing) loadOne(existing);
    else {
      state.wanted = asked;
      model.date = mois ? mois + "-16" : today();
    }
    applyPrefill();
    // Montants du mois et du mois précédent (cache du jour partagé avec Stats).
    if (stats.loadExpenses) {
      var y = Number(state.month.slice(0, 4));
      stats.loadExpenses([y, Number(prevMonth(state.month).slice(0, 4))], function () {
        if (state.wanted && !model.id) {
          var late = find(state.wanted);
          if (late) { readForm(); loadOne(late); state.wanted = ""; if (state.mode === "ponctuelle") paint(); }
        }
        if (state.mode === "mois" && !state.dirty && !state.saving) { applyPrefill(); paint(); }
        else applyPrefill();
      });
    }
    root.addEventListener("click", function (event) {
      var mode = event.target.closest("[data-mode]");
      if (mode) {
        readForm();
        state.mode = mode.getAttribute("data-mode");
        paint();
        return;
      }
      var devise = event.target.closest("[data-devise]");
      if (devise) { readForm(); model.devise = devise.getAttribute("data-devise"); paint(); return; }
      var cat = event.target.closest("[data-cat]");
      if (cat) { readForm(); model.categorie = cat.getAttribute("data-cat"); paint(); return; }
      var ldev = event.target.closest("[data-ldev]");
      if (ldev) {
        var li = ldev.closest("[data-line]");
        var key = li.getAttribute("data-line");
        var v = state.lines[key] = state.lines[key] || { amount: 0, devise: "dh" };
        v.devise = ldev.getAttribute("data-ldev");
        state.dirty = true;
        li.querySelectorAll("[data-ldev]").forEach(function (b) { b.setAttribute("aria-pressed", b === ldev ? "true" : "false"); });
        paintTotals();
        return;
      }
      if (event.target.closest("[data-delete]")) {
        document.querySelector("[data-del]").hidden = false;
        document.querySelector("[data-del-back]").hidden = false;
      }
    });
    root.addEventListener("input", function (event) {
      var amt = event.target.closest("[data-amt]");
      if (!amt) return;
      var key = amt.getAttribute("data-amt");
      var v = state.lines[key] = state.lines[key] || { amount: 0, devise: "dh" };
      v.text = amt.value;
      state.dirty = true;
      paintTotals();
    });
    root.addEventListener("focusout", function (event) {
      var amt = event.target.closest("[data-amt]");
      if (!amt) return;
      var n = parseAmount(amt.value);
      if (isNaN(n)) return;
      var v = state.lines[amt.getAttribute("data-amt")];
      v.amount = n;
      delete v.text;
      amt.value = fmtAmount(n);
    });
    root.addEventListener("change", function (event) {
      var input = event.target.closest("[data-file]");
      if (!input || !input.files || !input.files[0]) return;
      var file = input.files[0];
      var reader = new FileReader();
      reader.onload = function () {
        readForm();
        model.facture_url = String(reader.result || "");
        model.facture_nom = file.name;
        paint();
      };
      reader.readAsDataURL(file);
    });
    root.addEventListener("submit", function (event) {
      event.preventDefault();
      if (event.target.closest("[data-month]")) saveMonth();
      else saveOne();
    });
    document.addEventListener("click", function (event) {
      if (event.target.closest("[data-del-yes]")) remove();
      else if (event.target.closest("[data-del-no]") || event.target.hasAttribute("data-del-back")) {
        document.querySelector("[data-del]").hidden = true;
        document.querySelector("[data-del-back]").hidden = true;
      }
    });
    paint();
  }
  window.AdminDepense = { LINES: LINES, PONCT: PONCT, parseAmount: parseAmount, fmtAmount: fmtAmount, prevMonth: prevMonth, prefill: prefill, totals: totals, monthOps: monthOps, batchOf: batchOf, oldScript: oldScript, monthTitle: monthTitle, parseLineId: parseLineId };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
