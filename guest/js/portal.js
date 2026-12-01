/* Guest portal behaviour.
   Wi-Fi values come from wifi-config.js. The prefilled text is the guest message.
   Guests write to Mehdi. PAYPAL_EMAIL is the PayPal account.
   While TEST_MODE is true in guest/js/requests.js, the recap does not open a real PayPal payment. */
var MEHDI_WHATSAPP = "212661147610";
/* Reserved for future automated staff messages (WhatsApp Cloud API, not built yet). No guest button opens this number. */
var VILLA_WHATSAPP = "212661552597";
var PAYPAL_EMAIL = "Mr.moums@gmail.com";
var TEST_VILLA_WHATSAPP = "212661147610";

function paypalPayUrl(amount, bookingId) {
  var email = String(PAYPAL_EMAIL || "");
  var total = Number(amount);
  if (!email || !isFinite(total)) return "";
  var item = "Villa Zen\u2019O \u2013 S\u00e9jour " + String(bookingId || "");
  return "https://www.paypal.com/cgi-bin/webscr?cmd=_xclick"
    + "&business=" + encodeURIComponent(email)
    + "&currency_code=EUR"
    + "&amount=" + total.toFixed(2)
    + "&item_name=" + encodeURIComponent(item)
    + "&no_shipping=1";
}
window.paypalPayUrl = paypalPayUrl;

function paintVillaWhatsApp(testMode) {
  var real = String(MEHDI_WHATSAPP || "").replace(/\D/g, "");
  var number = testMode !== false ? String(TEST_VILLA_WHATSAPP || "").replace(/\D/g, "") : real;
  var isEn = (document.documentElement.lang || "fr").slice(0, 2) === "en";
  var message = isEn
    ? "Hello, I am a guest at Villa Zen'O and I would like to get in touch."
    : "Bonjour Mehdi,"; // Jedy 30/11 : texte prérempli exact, rien d'autre.
  var href = number && message ? "https://wa.me/" + number + "?text=" + encodeURIComponent(message) : "";
  // Contacts utiles (et page expirée) : même WhatsApp de Mehdi, même texte.
  document.querySelectorAll("[data-villa-whatsapp]").forEach(function (el) {
    if (!href) return;
    el.href = href;
  });
  // Contacts utiles: Mehdi's number written out (+212 661 147 610), from MEHDI_WHATSAPP.
  var shown = real.length === 12 && real.indexOf("212") === 0
    ? "+212 " + real.slice(3, 6) + " " + real.slice(6, 9) + " " + real.slice(9)
    : (real ? "+" + real : "");
  if (shown) {
    document.querySelectorAll("[data-mehdi-number]").forEach(function (el) { el.textContent = shown; });
    document.querySelectorAll("[data-mehdi-label]").forEach(function (el) { el.setAttribute("aria-label", "Mehdi, WhatsApp, " + shown); });
  }
  document.querySelectorAll("[data-guest-whatsapp]").forEach(function (el) {
    if (!href) {
      el.setAttribute("aria-disabled", "true");
      if (el.hasAttribute("href")) el.removeAttribute("href");
      return;
    }
    el.removeAttribute("aria-disabled");
    el.href = href;
  });
}
window.paintVillaWhatsApp = paintVillaWhatsApp;

(function () {
  "use strict";

  var portal = window.GUEST_PORTAL || { wifi: {}, wifiPayload: function () { return ""; } };
  var lang = (document.documentElement.lang || "fr").slice(0, 2);
  var isEn = lang === "en";
  paintVillaWhatsApp(true);

  document.querySelectorAll("[data-wifi-network]").forEach(function (node) {
    node.textContent = portal.wifi.network || "";
  });
  document.querySelectorAll("[data-wifi-password]").forEach(function (node) {
    node.textContent = portal.wifi.password || "";
  });

  var copyButton = document.querySelector("[data-wifi-copy]");
  var statusNode = document.querySelector("[data-wifi-status]");
  if (copyButton && portal.wifi.password) {
    var labelCopy = copyButton.getAttribute("data-label-copy") || "Copy";
    var labelCopied = copyButton.getAttribute("data-label-copied") || "Copied";
    var actionNode = copyButton.querySelector("[data-wifi-action]");
    // Wi-Fi & TV v1b: icon-only button, « Copié » announced (not shown), back after 1.5 s.
    var statusCopied = copyButton.getAttribute("data-status-copied");
    var resetMs = Number(copyButton.getAttribute("data-reset-ms")) || 1800;
    var resetTimer = 0;

    function setCopied(ok) {
      if (actionNode) actionNode.textContent = ok ? labelCopied : labelCopy;
      copyButton.classList.toggle("is-copied", ok);
      if (statusNode) {
        statusNode.textContent = ok
          ? (statusCopied || (isEn ? "Password copied." : "Mot de passe copié."))
          : (isEn ? "The password could not be copied." : "Le mot de passe n’a pas pu être copié.");
      }
      window.clearTimeout(resetTimer);
      if (ok) {
        resetTimer = window.setTimeout(function () {
          if (actionNode) actionNode.textContent = labelCopy;
          copyButton.classList.remove("is-copied");
          if (statusCopied && statusNode) statusNode.textContent = "";
        }, resetMs);
      }
    }

    function copyText(text) {
      if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
      return new Promise(function (resolve, reject) {
        var area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.left = "-9999px";
        document.body.appendChild(area);
        area.select();
        try {
          var ok = document.execCommand("copy");
          document.body.removeChild(area);
          ok ? resolve() : reject(new Error("copy"));
        } catch (err) {
          document.body.removeChild(area);
          reject(err);
        }
      });
    }

    copyButton.addEventListener("click", function () {
      copyText(portal.wifi.password).then(function () { setCopied(true); }).catch(function () { setCopied(false); });
    });
  }

  function drawWifiQr(canvas) {
    if (!canvas || typeof qrcode !== "function") return;
    var payload = portal.wifiPayload();
    if (!payload) return;
    var qr = qrcode(0, "M");
    qr.addData(payload);
    qr.make();
    var count = qr.getModuleCount();
    var quiet = 4;
    var modulePx = 8;
    var size = (count + quiet * 2) * modulePx;
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#1c1916";
    for (var row = 0; row < count; row++) {
      for (var col = 0; col < count; col++) {
        if (qr.isDark(row, col)) ctx.fillRect((col + quiet) * modulePx, (row + quiet) * modulePx, modulePx, modulePx);
      }
    }
  }

  var dialog = document.getElementById("wifi-qr-dialog");
  var scanButton = document.querySelector("[data-wifi-scan]");
  if (dialog && scanButton) {
    var canvas = dialog.querySelector("[data-wifi-qr]");
    scanButton.addEventListener("click", function () {
      drawWifiQr(canvas);
      if (typeof dialog.showModal === "function") dialog.showModal();
    });
    dialog.querySelectorAll("[data-wifi-qr-close]").forEach(function (button) {
      button.addEventListener("click", function () { dialog.close(); });
    });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) dialog.close();
    });
  }

  var contactsDialog = document.getElementById("contacts-dialog");
  var contactButtons = document.querySelectorAll("[data-open-contacts]");
  if (contactsDialog) {
    contactButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        if (typeof contactsDialog.showModal === "function") {
          contactsDialog.showModal();
          var title = contactsDialog.querySelector("h2");
          if (title) title.focus();
        }
        contactButtons.forEach(function (item) { item.setAttribute("aria-expanded", "true"); });
      });
    });
    contactsDialog.querySelectorAll("[data-contacts-close]").forEach(function (button) {
      button.addEventListener("click", function () { contactsDialog.close(); });
    });
    contactsDialog.addEventListener("click", function (event) {
      if (event.target === contactsDialog) contactsDialog.close();
    });
    contactsDialog.addEventListener("close", function () {
      contactButtons.forEach(function (item) { item.setAttribute("aria-expanded", "false"); });
    });
  }

  var header = document.querySelector(".site-header");
  function onScroll() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 4);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  function setCurrent(key) {
    document.querySelectorAll("[data-nav]").forEach(function (link) {
      if (link.getAttribute("data-nav") === "whatsapp") return;
      if (link.getAttribute("data-nav") === key) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }

  document.querySelectorAll("[data-nav]").forEach(function (link) {
    link.addEventListener("click", function () {
      var key = link.getAttribute("data-nav");
      if (!key || key === "whatsapp") return;
      setCurrent(key);
    });
  });

  (function markPage() {
    var file = (location.pathname.split("/").pop() || "").toLowerCase();
    var key = "";
    if (!file || file === "index.html") key = "accueil";
    else if (file.indexOf("demandes") === 0 || file.indexOf("recap") === 0) key = "demandes";
    else if (file.indexOf("acces") === 0) key = "acces";
    if (key) setCurrent(key);
  })();

  /* iPhone keyboard, one mechanism for every input / textarea / select of the
     guest pages (fields revealed later included: focusin is caught on the
     document). While a field is focused (html.is-keyboard):
     - the bottom bar is hidden IN PLACE (.bottom-nav, and .app > .nav on
       « systeme » pages, visibility hidden in shell.css): nothing moves under
       the finger and the field stays where it was tapped;
     - the page stays in the normal flow and the DOCUMENT scrolls: room the
       height of the keyboard is added under the page (--kb-space,
       html.is-kb-open) and the field is scrolled between the top of the
       visible window and the top of the keyboard (visualViewport).
     Never position:fixed on the shell while the keyboard is open: on iOS 26
     Safari a fixed .app pinned on visualViewport (run 46440477044) was drawn
     from the top of the page while its layout said otherwise, so the field
     stayed hidden under the keyboard. Safari's own « scroll the focused field
     into view » works on a document that scrolls (as on the admin pages).
     It all goes back after blur. */
  var nav = document.querySelector(".bottom-nav") || document.querySelector(".app > .nav");
  var shell = document.querySelector(".app");
  var root = document.documentElement;
  var keyboardTimer = 0;
  var revealTimer = 0;
  function isTypingField(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName;
    if (tag === "TEXTAREA" || tag === "SELECT") return true;
    if (tag !== "INPUT") return false;
    var type = (el.type || "text").toLowerCase();
    return ["hidden", "checkbox", "radio", "button", "submit", "reset", "file", "range", "image", "color"].indexOf(type) === -1;
  }
  // Room under the page, the height the keyboard (and Safari's bars above it)
  // takes from the window, so the last field of a page can scroll above it.
  // The layout height is documentElement.clientHeight (innerHeight follows
  // the visible window on iOS).
  function keyboardSpace() {
    var view = window.visualViewport;
    var space = view ? Math.max(0, Math.round(root.clientHeight - view.height)) : 0;
    // Room for the « Terminé » bar too, so the last field can sit above it.
    var extra = space >= 80 && isTextField(document.activeElement) ? DONE_H : 0;
    root.style.setProperty("--kb-space", (space + extra) + "px");
    root.classList.toggle("is-kb-open", space >= 80);
    placeDone();
  }
  function setKeyboard(on) {
    var was = root.classList.contains("is-keyboard");
    if (on && !was) saveRest();
    root.classList.toggle("is-keyboard", on);
    if (on) keyboardSpace();
    else {
      root.style.removeProperty("--kb-space");
      root.classList.remove("is-kb-open");
      placeDone();
      // Back in place: the page shows where it was before typing (its top,
      // as the guest pages fit the screen at rest).
      // Safari may put its own offset back while the keyboard slides out (run
      // 46483423896, iPhone 16 Piscine: scrollY 276 after the keyboard had
      // closed, bar halfway up), so it is checked again while it closes.
      if (was && shell) {
        restoreUntil = Date.now() + 1500;
        restoreTop();
        window.setTimeout(restoreTop, 350);
        window.setTimeout(restoreTop, 800);
      }
    }
    if (!nav) return;
    nav.classList.toggle("is-keyboard", on);
    nav.setAttribute("aria-hidden", on ? "true" : "false");
    if (on) nav.style.transform = "";
  }
  var restoreUntil = 0;
  // Where the page was before the keyboard: taken when the finger lands on a
  // field (before Safari scrolls anything), else at the focus.
  var rest = { y: 0, screen: 0 };
  var restPending = null;
  function restNow() {
    var screen = shell && shell.querySelector(".screen");
    return { y: window.scrollY || 0, screen: screen ? screen.scrollTop : 0, at: Date.now() };
  }
  function saveRest() {
    rest = restPending && Date.now() - restPending.at < 1500 ? restPending : restNow();
    restPending = null;
  }
  document.addEventListener("pointerdown", function (event) {
    if (!root.classList.contains("is-keyboard") && isTypingField(event.target)) restPending = restNow();
  }, true);
  function restoreTop() {
    if (Date.now() > restoreUntil || isTypingField(document.activeElement)) return;
    var screen = shell && shell.querySelector(".screen");
    if (screen && screen.scrollTop !== rest.screen) screen.scrollTop = rest.screen;
    if (window.scrollY !== rest.y) window.scrollTo(0, rest.y);
  }
  function scroller(el) {
    for (var p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
    }
    return null;
  }
  // Keeps the focused field between the top of the visible window (or the
  // sticky header) and the top of the keyboard: an inner scroller first if
  // the field sits in one, then the document for what is left.
  function revealField(el) {
    if (!el || !el.getBoundingClientRect || document.activeElement !== el) return;
    var view = window.visualViewport;
    // Top of the visible window in getBoundingClientRect coordinates. Usually
    // offsetTop; on iOS 26 Safari scrollY already follows the visible window
    // (scrollY = offsetTop, rects measured from it), so it is 0 there.
    // pageTop - scrollY gives the right value in both cases.
    var top = view ? (typeof view.pageTop === "number" ? view.pageTop - window.scrollY : view.offsetTop) : 0;
    var height = view ? view.height : window.innerHeight;
    var head = document.querySelector(".site-header");
    var headBottom = head ? Math.max(0, head.getBoundingClientRect().bottom) : 0;
    var box = el.closest(".field, .when-card, .meal-allergies, label") || el;
    var rect = box.getBoundingClientRect();
    if (rect.height > height / 2) rect = el.getBoundingClientRect();
    var margin = 16;
    var minTop = Math.max(top, headBottom) + margin;
    var maxBottom = top + height - margin - (doneShown() ? DONE_H : 0);
    var delta = 0;
    if (rect.bottom > maxBottom) delta = rect.bottom - maxBottom;
    if (rect.top - delta < minTop) delta = rect.top - minTop;
    if (Math.abs(delta) <= 1) return;
    var inner = scroller(el);
    if (inner) {
      var was = inner.scrollTop;
      inner.scrollTop = was + delta;
      delta -= inner.scrollTop - was;
    }
    if (Math.abs(delta) > 1) window.scrollBy(0, delta);
  }
  // Safari scrolls the focused field into view by itself while the keyboard
  // slides in (run 46465677020: scrollY moves on its own). Scrolling at the
  // same time added both moves and sent the field above the screen. So the
  // field is checked once nothing moves any more (no window scroll, no
  // visualViewport resize or scroll for 200 ms), in both directions, during
  // the 2 s after the focus or after the keyboard grew.
  var settleField = null;
  var settleUntil = 0;
  function settleCheck() {
    if (!settleField) return;
    window.clearTimeout(revealTimer);
    revealTimer = window.setTimeout(function () {
      var field = settleField;
      if (Date.now() > settleUntil) settleField = null;
      revealField(field);
    }, 200);
  }
  function revealSoon(field) {
    settleField = field;
    settleUntil = Date.now() + 2000;
    settleCheck();
  }
  window.addEventListener("scroll", function () {
    if (settleField && Date.now() <= settleUntil) settleCheck();
    else settleField = null;
  }, { passive: true });
  document.addEventListener("focusin", function (event) {
    if (!isTypingField(event.target)) return;
    window.clearTimeout(keyboardTimer);
    setKeyboard(true);
    revealSoon(event.target);
  });
  document.addEventListener("focusout", function (event) {
    if (!isTypingField(event.target)) return;
    window.clearTimeout(keyboardTimer);
    if (doneBar) doneBar.hidden = true; // focusin puts it back if another text field takes the focus
    keyboardTimer = window.setTimeout(function () {
      if (!isTypingField(document.activeElement)) { settleField = null; setKeyboard(false); }
    }, 150);
  });
  /* « Terminé » bar, a thin bar held right on top of the iPhone keyboard
     while a text field or a note is focused (the keyboard has no clear way
     out on iOS). Shown only when the keyboard is really open (is-kb-open:
     the visible window is at least 80 px shorter than the layout). It is in
     the DOCUMENT (position absolute, outside .app), never fixed: iOS 26
     paints fixed boxes elsewhere while the keyboard is open (see above). Its
     top is the bottom of the visible window in page coordinates
     (visualViewport.pageTop + height) minus its height. « Terminé » (or a
     tap outside the field) blurs the field: the bar goes, the bottom bar
     comes back and the page goes back where it was (restoreTop). */
  var DONE_H = 44;
  var en = (root.getAttribute("lang") || "").toLowerCase().indexOf("en") === 0;
  var doneBar = null;
  function isTextField(el) {
    if (!el || !el.tagName || el.disabled || el.readOnly) return false;
    if (el.tagName === "TEXTAREA") return true;
    if (el.tagName !== "INPUT") return false;
    return ["text", "tel", "email", "number", "search", "url"].indexOf((el.type || "text").toLowerCase()) !== -1;
  }
  function doneShown() {
    return !!doneBar && !doneBar.hidden;
  }
  function makeDone() {
    if (doneBar || !document.body) return doneBar;
    doneBar = document.createElement("div");
    doneBar.className = "kb-done";
    doneBar.setAttribute("data-kb-done", "");
    doneBar.hidden = true;
    var button = document.createElement("button");
    button.type = "button";
    button.className = "kb-done-btn";
    button.setAttribute("data-kb-done-btn", "");
    button.textContent = en ? "Done" : "Terminé";
    button.setAttribute("aria-label", en ? "Done, close the keyboard" : "Terminé, fermer le clavier");
    // The field keeps the focus until the blur below (no focus taken by the button).
    var keep = function (event) { event.preventDefault(); };
    doneBar.addEventListener("pointerdown", keep);
    doneBar.addEventListener("mousedown", keep);
    button.addEventListener("click", function () { closeField(); });
    doneBar.appendChild(button);
    document.body.appendChild(doneBar);
    return doneBar;
  }
  function closeField() {
    var el = document.activeElement;
    if (doneBar) doneBar.hidden = true;
    if (isTypingField(el) && el.blur) el.blur();
  }
  function placeDone() {
    var view = window.visualViewport;
    var on = !!view && root.classList.contains("is-kb-open") && isTextField(document.activeElement);
    if (!on) { if (doneBar) doneBar.hidden = true; return; }
    var bar = makeDone();
    if (!bar) return;
    var pageTop = typeof view.pageTop === "number" ? view.pageTop : (window.scrollY + view.offsetTop);
    var pageLeft = typeof view.pageLeft === "number" ? view.pageLeft : (window.scrollX + view.offsetLeft);
    bar.style.top = Math.round(pageTop + view.height - DONE_H) + "px";
    bar.style.left = Math.round(pageLeft) + "px";
    bar.style.width = Math.round(view.width) + "px";
    bar.hidden = false;
  }
  window.addEventListener("scroll", function () { if (doneShown()) placeDone(); }, { passive: true });
  // « Terminé » on the keyboard of a one-line field closes it (no sending of
  // the form by the Return key while typing).
  document.addEventListener("keydown", function (event) {
    var el = event.target;
    if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
    if (!isTextField(el) || el.getAttribute("enterkeyhint") !== "done") return;
    event.preventDefault();
    closeField();
  });
  // A tap outside the field (and outside the bar) closes it. A tap on a
  // control (button, chip, link…) still does its action first: the field is
  // closed after its click, unless that click moved the focus on purpose.
  // A finger that moves (the guest scrolling the page) closes nothing.
  var tap = null;
  var CONTROL = "button, a[href], label, select, input, textarea, summary, [role=button], [role=tab], [tabindex], [data-show], [data-comment-toggle]";
  document.addEventListener("pointerdown", function (event) {
    tap = null;
    var el = document.activeElement;
    if (!isTextField(el) || !root.classList.contains("is-keyboard")) return;
    var t = event.target;
    if (!t || !t.closest || t === el || (doneBar && doneBar.contains(t))) return;
    tap = { field: el, target: t, x: event.clientX, y: event.clientY };
  }, true);
  document.addEventListener("pointercancel", function () { tap = null; }, true);
  document.addEventListener("pointerup", function (event) {
    var t = tap;
    tap = null;
    if (!t || Math.abs(event.clientX - t.x) > 10 || Math.abs(event.clientY - t.y) > 10) return;
    var later = function () {
      if (document.activeElement === t.field) closeField();
    };
    var control = t.target.closest(CONTROL);
    if (control && isTypingField(control)) return; // another field: the focus moves by itself
    if (!control && getComputedStyle(t.target).cursor !== "pointer") { later(); return; }
    var timer = 0;
    var onClick = function () {
      window.clearTimeout(timer);
      document.removeEventListener("click", onClick, false);
      window.setTimeout(later, 0);
    };
    document.addEventListener("click", onClick, false);
    timer = window.setTimeout(function () {
      document.removeEventListener("click", onClick, false);
      later();
    }, 450);
  }, true);

  // Keyboard opening or growing (the visible window shrinks): room updated and
  // field revealed again. A scroll of the visible window (the guest moving the
  // page while typing) only keeps the keyboard state: the page never pulls
  // the field back against the finger.
  if (window.visualViewport) {
    var lastHeight = window.visualViewport.height;
    var follow = function (event) {
      var view = window.visualViewport;
      var shrank = view.height < lastHeight - 40;
      lastHeight = view.height;
      var active = document.activeElement;
      if (!isTypingField(active)) {
        if (event.type === "resize") restoreTop(); // keyboard closing
        return;
      }
      setKeyboard(true);
      if (event.type === "resize" && shrank) revealSoon(active);
      else if (settleField && Date.now() <= settleUntil) settleCheck();
    };
    window.visualViewport.addEventListener("resize", follow);
    window.visualViewport.addEventListener("scroll", follow);
  }
})();
