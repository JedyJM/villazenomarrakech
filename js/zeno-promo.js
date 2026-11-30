/* =============================================================================
   Villa Zen'O — pop-up promo ZENO2027 (cachée), design « promo-C » (photo en arche)
   - Visible SEULEMENT si l'URL contient ?zeno=1, sur la home FR (/) et EN (/en/).
   - Sans ce paramètre : ce script ne touche à rien (aucun markup, aucun style,
     aucune police ni photo téléchargée).
   - Après ouverture, ?zeno=1 est retiré de la barre d'adresse (history.replaceState) :
     un rechargement ou un partage affiche la page normale.
   - CSS = celui de promo-C.html (mêmes mesures, couleurs, SVG, bloc
     @media (max-height:620px) inchangé), préfixé #zeno-promo pour ne pas fuir sur
     le site ni subir ses styles globaux (h2, p, a, img).
   - Polices auto-hébergées (/fonts/zeno, Cardo + Inter, OFL), déclarées seulement
     ici ; la pop-up s'ouvre quand elles sont prêtes (ou après un court délai).
   ============================================================================= */
(function () {
  "use strict";
  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { return; }
  if (params.get("zeno") !== "1") return;

  var path = location.pathname;
  var isEn = /^\/en\/?(index\.html)?$/.test(path);
  var isFr = /^\/(index\.html)?$/.test(path);
  if (!isEn && !isFr) return;

  var cfg = window.VILLA_ZENO || {};
  var number = String(cfg.whatsappNumber || "212661147610").replace(/\D/g, "");
  var CODE = "ZENO2027";
  var PHOTO = "/images/zeno-promo-petit-dejeuner.webp";
  var FONTS = "/fonts/zeno/";

  var T = isEn ? {
    title: "You found Zen’O… almost.",
    sub: "Breakfast on us throughout your stay.",
    body1: "Direct, Airbnb or Booking.com:",
    body2: "just send your code to us on WhatsApp.",
    codeLabel: "Your code:",
    cta: "Book on WhatsApp",
    cond1: "Bookings made by 31/12/2026,",
    cond2: "stays from 01/01 to 28/02/2027.",
    alt: "Breakfast served by the pool",
    close: "Close",
    copy: "Copy code",
    copied: "Code copied",
    message: "Hello Villa Zen'O, I have the code ZENO2027. My dates: … Number of people: …"
  } : {
    title: "Zen’O se cache encore…",
    sub: "Le petit-déjeuner offert durant votre séjour.",
    body1: "En direct, sur Airbnb ou sur Booking.com :",
    body2: "envoyez-nous votre code sur WhatsApp.",
    codeLabel: "Votre code :",
    cta: "Réserver sur WhatsApp",
    cond1: "Réservations jusqu’au 31/12/2026,",
    cond2: "séjours du 01/01 au 28/02/2027.",
    alt: "Petit-déjeuner servi au bord de la piscine",
    close: "Fermer",
    copy: "Copier le code",
    copied: "Code copié",
    message: "Bonjour Villa Zen'O, j'ai le code ZENO2027. Mes dates : … Nombre de personnes : …"
  };

  var P = "#zeno-promo ";
  var css = "" +
    "@font-face{font-family:'Zeno Cardo';font-style:normal;font-weight:400;src:url(" + FONTS + "Cardo-Regular.woff2) format('woff2')}" +
    "@font-face{font-family:'Zeno Cardo';font-style:italic;font-weight:400;src:url(" + FONTS + "Cardo-Italic.woff2) format('woff2')}" +
    "@font-face{font-family:'Zeno Inter';font-weight:300;src:url(" + FONTS + "Inter-Light.woff2) format('woff2')}" +
    "@font-face{font-family:'Zeno Inter';font-weight:400;src:url(" + FONTS + "Inter-Regular.woff2) format('woff2')}" +
    "@font-face{font-family:'Zeno Inter';font-weight:500;src:url(" + FONTS + "Inter-Medium.woff2) format('woff2')}" +
    // <dialog> = .ov of the mockup (full screen, centring, padding 16px); native UA box neutralised.
    "#zeno-promo{--paper:#fffaf3;--ink:#1c1916;--muted:#5e554c;--terra:#8c3f2a;--gold:#b8955a;--gold-l:rgba(184,149,90,.45);--olive:#3a4538;" +
    "--serif:'Zeno Cardo','Playfair Display',Georgia,serif;--sans:'Zeno Inter',system-ui,sans-serif;" +
    "position:fixed;inset:0;width:auto;height:auto;max-width:none;max-height:none;margin:0;padding:16px;border:0;background:transparent;" +
    "overflow:auto;overscroll-behavior:contain;font:400 16px/normal var(--sans);color:var(--ink);letter-spacing:normal;word-spacing:normal;" +
    "text-transform:none;text-align:left;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;text-size-adjust:100%}" +
    "#zeno-promo[open]{display:grid;place-items:center}" +
    "#zeno-promo::backdrop{background:rgba(28,22,18,.55);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}" +
    P + "*{box-sizing:border-box;margin:0;padding:0}" +
    P + "p," + P + "h2{text-align:inherit;hyphens:none;-webkit-hyphens:none}" +
    P + "a{color:inherit;text-decoration:none}" +
    P + "button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}" +
    // promo-C.html, same rules, same order.
    P + ".x{position:absolute;top:10px;right:10px;width:36px;height:36px;display:grid;place-items:center;color:var(--muted);z-index:3}" +
    P + ".x svg{width:18px;height:18px}" +
    P + ".ttl{font:400 28px/1.1 var(--serif);letter-spacing:-.005em;white-space:nowrap}" +
    P + ".sub{font:italic 400 17px/1.3 var(--serif);color:var(--terra);margin-top:8px}" +
    P + ".body{font:300 13.5px/1.55 var(--sans);color:var(--muted);margin-top:12px}" +
    P + ".lbl{font:400 12px/1 var(--sans);color:var(--muted);letter-spacing:.02em}" +
    P + ".code{font:400 27px/1 var(--serif);letter-spacing:.34em;margin-right:-.34em;color:var(--ink)}" +
    P + ".cta{display:flex;align-items:center;justify-content:center;gap:9px;width:100%;height:50px;border-radius:999px;background:var(--terra);color:#fffaf3;font:500 14.5px/1 var(--sans);letter-spacing:.03em}" +
    P + ".cta .wa{width:19px;height:19px}" +
    P + ".cond{font:300 11.5px/1.55 var(--sans);color:var(--muted);margin-top:12px}" +
    P + ".card{position:relative;width:100%;max-width:362px;background:var(--paper);border-radius:18px;padding:20px 22px 18px;text-align:center;box-shadow:0 30px 60px rgba(0,0,0,.35)}" +
    P + ".arch{width:62%;aspect-ratio:4/4.3;margin:0 auto 16px;border-radius:999px 999px 6px 6px;overflow:hidden;outline:1px solid var(--gold-l);outline-offset:5px}" +
    P + ".arch img{width:100%;height:100%;max-width:none;object-fit:cover;object-position:52% 60%;display:block}" +
    P + ".x{background:rgba(255,250,243,.9);border-radius:50%;top:12px;right:12px}" +
    P + ".line{display:flex;align-items:center;justify-content:center;gap:12px;margin-top:16px;padding:12px 0;border-top:1px solid var(--gold-l);border-bottom:1px solid var(--gold-l)}" +
    P + ".line .lbl{white-space:nowrap}" +
    P + ".line .code{font-size:24px;letter-spacing:.28em;margin-right:0}" +
    P + ".icb{width:34px;height:34px;border-radius:50%;border:1px solid var(--gold-l);display:grid;place-items:center;flex:none}" +
    P + ".icb .cp{width:15px;height:15px;color:var(--gold)}" +
    P + ".cta{margin-top:16px}" +
    "@media (max-height:620px){" + P + ".card{padding:14px 18px 12px}" + P + ".arch{width:40%;margin-bottom:10px}" + P + ".ttl{font-size:25px}" +
    P + ".sub{font-size:15.5px;margin-top:5px}" + P + ".body{font-size:12.5px;margin-top:8px}" + P + ".line{margin-top:10px;padding:8px 0}" +
    P + ".line .code{font-size:21px}" + P + ".cta{height:46px;margin-top:10px}" + P + ".cond{margin-top:8px;font-size:11px}}" +
    // Fit only where the mockup would overflow (EN title; FR code line at 375 px, not compact):
    // the mockup sizes stay the maximum, the type shrinks just enough to keep 22 / 18 px side padding.
    // --zk = title width / font-size (FR 10.62, EN 12), set per language below.
    P + ".card{min-width:0}" +
    P + ".ttl{font-size:min(28px,calc((min(362px,100vw - 32px) - 44px) / var(--zk)))}" +
    P + ".line .code{font-size:min(24px,calc((min(362px,100vw - 32px) - 174px) / 7.34))}" +
    "@media (max-height:620px){" + P + ".ttl{font-size:min(25px,calc((min(362px,100vw - 32px) - 36px) / var(--zk)))}" +
    P + ".line .code{font-size:min(21px,calc((min(362px,100vw - 32px) - 166px) / 7.34))}}" +
    // Invisible additions (no change to the drawing): larger tap area, keyboard focus ring, screen-reader feedback.
    P + ".icb{position:relative}" +
    P + ".x::after," + P + ".icb::after{content:\"\";position:absolute;inset:-5px;border-radius:50%}" +
    P + ":focus{outline:none}" +
    P + ".x:focus-visible," + P + ".icb:focus-visible," + P + ".cta:focus-visible{outline:2px solid var(--gold);outline-offset:2px}" +
    P + ".sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}";

  var SVG_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  var SVG_CP = '<svg class="cp" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="1.6"/><path d="M15.5 8.5V6.1a1.6 1.6 0 0 0-1.6-1.6H6.1a1.6 1.6 0 0 0-1.6 1.6v7.8a1.6 1.6 0 0 0 1.6 1.6h2.4"/></svg>';
  var SVG_WA = '<svg class="wa" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.4 19.6l1.2-3.7a8.1 8.1 0 1 1 2.9 2.7z"/><path d="M9.4 8.5c.3-.5.8-.5 1.1 0l.7 1.3c.15.3.05.6-.2.8l-.4.4c.5 1.1 1.3 1.9 2.4 2.4l.4-.4c.2-.25.5-.35.8-.2l1.3.7c.5.3.5.8 0 1.1-.6.5-1.4.8-2.2.6-2.1-.6-3.9-2.4-4.5-4.5-.2-.8.1-1.6.6-2.2z"/></svg>';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // Two text lines separated by a <br> (same as the mockup markup).
  function twoLines(tag, cls, a, b) {
    var n = el(tag, cls);
    n.appendChild(document.createTextNode(a));
    n.appendChild(document.createElement("br"));
    n.appendChild(document.createTextNode(b));
    return n;
  }

  function stripParam() {
    try {
      var kept = location.search.slice(1).split("&").filter(function (part) {
        if (!part) return false;
        var key = part.split("=")[0];
        try { key = decodeURIComponent(key.replace(/\+/g, " ")); } catch (e) {}
        return key !== "zeno";
      });
      history.replaceState(history.state, "", location.pathname + (kept.length ? "?" + kept.join("&") : "") + location.hash);
    } catch (e) {}
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { return fallbackCopy(text); });
    }
    return fallbackCopy(text);
  }
  function fallbackCopy(text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
      dialog.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      ta.remove();
      ok ? resolve() : reject();
    });
  }

  var dialog = el("dialog");
  if (typeof dialog.showModal !== "function") return; // très vieux navigateur : pas de pop-up
  dialog.id = "zeno-promo";
  dialog.className = "zeno-promo";
  dialog.setAttribute("aria-labelledby", "zeno-promo-title");
  dialog.style.setProperty("--zk", isEn ? "12" : "10.62");

  var card = el("div", "card");

  var close = el("button", "x");
  close.type = "button";
  close.setAttribute("aria-label", T.close);
  close.innerHTML = SVG_X;

  var arch = el("div", "arch");
  var img = el("img");
  img.alt = T.alt;
  img.decoding = "async";
  img.src = PHOTO; // starts loading now, while the fonts load
  arch.appendChild(img);

  var title = el("h2", "ttl", T.title);
  title.id = "zeno-promo-title";
  // Focus lands on the title (read first by screen readers), not on the close button.
  title.tabIndex = -1;
  title.setAttribute("autofocus", "");

  var line = el("div", "line");
  line.appendChild(el("span", "lbl", T.codeLabel));
  line.appendChild(el("strong", "code", CODE));
  var copy = el("button", "icb");
  copy.type = "button";
  copy.setAttribute("aria-label", T.copy);
  copy.innerHTML = SVG_CP;
  line.appendChild(copy);

  var cta = el("a", "cta");
  cta.href = "https://wa.me/" + number + "?text=" + encodeURIComponent(T.message);
  cta.target = "_blank";
  cta.rel = "noopener";
  cta.innerHTML = SVG_WA;
  cta.appendChild(document.createTextNode(T.cta));

  var live = el("span", "sr");
  live.setAttribute("aria-live", "polite");

  card.appendChild(close);
  card.appendChild(arch);
  card.appendChild(title);
  card.appendChild(el("p", "sub", T.sub));
  card.appendChild(twoLines("p", "body", T.body1, T.body2));
  card.appendChild(line);
  card.appendChild(cta);
  card.appendChild(twoLines("p", "cond", T.cond1, T.cond2));
  card.appendChild(live);
  dialog.appendChild(card);

  var liveTimer = null;
  copy.addEventListener("click", function () {
    copyText(CODE).then(function () {
      live.textContent = T.copied;
      clearTimeout(liveTimer);
      liveTimer = setTimeout(function () { live.textContent = ""; }, 2500);
    }, function () {});
  });
  close.addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", function () {
    clearTimeout(liveTimer);
    dialog.remove();
    style.remove();
  });

  var style = el("style", null, css);
  style.id = "zeno-promo-style";
  document.head.appendChild(style);

  // First paint already in Cardo / Inter: wait for the five faces (short timeout).
  var opened = false;
  function openNow() {
    if (opened) return;
    opened = true;
    document.body.appendChild(dialog);
    dialog.showModal();
    stripParam();
  }
  var waits = [];
  try {
    if (document.fonts && document.fonts.load) {
      var sample = T.title + T.sub + T.body1 + T.cta + T.cond1 + CODE;
      ["400 28px 'Zeno Cardo'", "italic 400 17px 'Zeno Cardo'", "300 13.5px 'Zeno Inter'", "400 12px 'Zeno Inter'", "500 14.5px 'Zeno Inter'"].forEach(function (f) {
        waits.push(document.fonts.load(f, sample).catch(function () {}));
      });
    }
  } catch (e) {}
  if (!waits.length) return openNow();
  Promise.all(waits).then(openNow, openNow);
  setTimeout(openNow, 1500);
})();
