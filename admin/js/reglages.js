/* Réglages v2b (maquette admin/reglages-v2b, validée 29/11/2026). French.
   Trois blocs : récap du jour sur WhatsApp (interrupteur + heure d'envoi),
   Jeu de test, Accès sécurisé. Le réglage est enregistré (navigateur +
   save-reglages), mais l'envoi automatique reste COUPÉ : aucun déclencheur,
   aucun appel à l'API WhatsApp (Jedy, 29/11 14 h 32). Les réglages e-mail
   existants (notif_email_*, recap_8h_on) ne sont plus affichés et ne sont
   jamais réécrits depuis cet écran. */
(function () {
  "use strict";

  var shell = window.AdminShell || { TEST_MODE: true, SCRIPT_URL: "", session: function () { return ""; } };
  var STORE = "vz.admin.reglages";
  var HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
  var DEFAULTS = { recap_whatsapp_on: true, recap_whatsapp_heure: "08:00" };
  var model = { recap_whatsapp_on: DEFAULTS.recap_whatsapp_on, recap_whatsapp_heure: DEFAULTS.recap_whatsapp_heure };

  function readLocal() {
    try { return JSON.parse(localStorage.getItem(STORE) || ""); } catch (e) { return null; }
  }
  function writeLocal() {
    try {
      var bag = readLocal() || {};
      bag.recap_whatsapp_on = model.recap_whatsapp_on;
      bag.recap_whatsapp_heure = model.recap_whatsapp_heure;
      localStorage.setItem(STORE, JSON.stringify(bag));
    } catch (e) {}
  }
  // « 8:00 », « 08:00:00 » → « 08:00 » ; sinon "" (valeur refusée).
  function cleanHeure(value) {
    var m = String(value == null ? "" : value).trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return "";
    var out = (m[1].length < 2 ? "0" : "") + m[1] + ":" + m[2];
    return HEURE.test(out) ? out : "";
  }
  function take(source) {
    if (!source) return;
    if (source.recap_whatsapp_on != null) model.recap_whatsapp_on = source.recap_whatsapp_on === true || String(source.recap_whatsapp_on) === "true";
    var h = cleanHeure(source.recap_whatsapp_heure);
    if (h) model.recap_whatsapp_heure = h;
  }
  function paint() {
    var sw = document.querySelector("[data-key=recap_whatsapp_on]");
    if (sw) sw.setAttribute("aria-checked", model.recap_whatsapp_on ? "true" : "false");
    var input = document.querySelector("[data-heure]");
    if (input && document.activeElement !== input) input.value = model.recap_whatsapp_heure;
  }
  // Awaited write (shared client); a failure is shown with « Réessayer ».
  // Only the two WhatsApp keys are sent: nothing else is changed.
  function save() {
    writeLocal();
    if (!shell.api) return;
    var body = { action: "save-reglages", reglages: { recap_whatsapp_on: model.recap_whatsapp_on, recap_whatsapp_heure: model.recap_whatsapp_heure } };
    shell.api.post(body).then(function (result) {
      var root = document.querySelector("[data-reglages]");
      var note = root && root.querySelector("[data-reglages-error]");
      if (root && !note) {
        note = document.createElement("p");
        note.className = "form-error";
        note.setAttribute("data-reglages-error", "");
        note.setAttribute("role", "alert");
        root.appendChild(note);
      }
      if (!note) return;
      if (result.ok) { note.hidden = true; note.textContent = ""; return; }
      note.hidden = false;
      shell.showError(note, result, save, "save");
    });
  }
  function boot() {
    var root = document.querySelector("[data-reglages]");
    if (!root || document.body.classList.contains("is-locked")) return;
    take(readLocal());
    paint();
    if (shell.api && shell.session() !== "test") {
      shell.api.get({ action: "get-reglages" }).then(function (result) {
        if (!result.ok) { shell.loadError(result, boot); return; }
        var data = result.data;
        if (!data || !data.reglages) return;
        take(data.reglages);
        writeLocal();
        paint();
      });
    }
    // « Jeu de test » : local to this browser, off by default.
    var jeu = root.querySelector("[data-jeu-test]");
    function paintJeu() {
      var on = !!(shell.testData && shell.testData());
      jeu.setAttribute("aria-checked", on ? "true" : "false");
    }
    if (jeu) {
      paintJeu();
      jeu.addEventListener("click", function () {
        if (shell.setTestData) shell.setTestData(!shell.testData());
        paintJeu();
      });
    }
    var sw = root.querySelector("[data-key=recap_whatsapp_on]");
    if (sw) sw.addEventListener("click", function () {
      model.recap_whatsapp_on = !model.recap_whatsapp_on;
      paint();
      save();
    });
    var input = root.querySelector("[data-heure]");
    if (input) input.addEventListener("change", function () {
      var h = cleanHeure(input.value);
      if (!h) { input.value = model.recap_whatsapp_heure; return; }
      if (h === model.recap_whatsapp_heure) return;
      model.recap_whatsapp_heure = h;
      save();
    });
  }
  window.AdminReglages = { cleanHeure: cleanHeure, DEFAULTS: DEFAULTS };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
