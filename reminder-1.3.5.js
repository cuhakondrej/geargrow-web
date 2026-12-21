/* GearGrow – e-mailové pripomienky veľkosti obuvi a oblečenia (zdroj; build: site/build.py -> dist/reminder-<VERSION>.js).

   Pod výsledkom veľkosti (za pravítkom s predpoveďou) pre obuv (veci engine so sizing "foot") ponúkne upozornenie, keď budú topánky malé, pod veľkosťou
   pre oblečenie (sizing "clothing") upozornenie, keď bude oblečenie malé. Výzva je viditeľná každému; formulár sa
   otvorí tlačidlom „Zapnúť pripomienky“, pri ukážkových údajoch tlačidlo najprv vyzve vyplniť údaje dieťaťa.
   Pri ostatných veciach sa blok nezobrazí.
   Kým rodič nezadá e-mail, nezaškrtne súhlas a nepotvrdí prihlásenie v e-maile, nič sa neodosiela. Odosiela sa:
   e-mail, verzia súhlasu, prezývka (nepovinne), mesiac a rok narodenia, pohlavie, dnešný dátum, vybraná vec, termín
   a pri obuvi dĺžka chodidla, pri oblečení výška (a hrudník, pás a hmotnosť, ak sú zadané – server ich použije len na výpočet
   veľkosti a neuloží). Server (worker/ na api.geargrow.sk) z nich tým istým engine vypočíta kúpenú veľkosť a dátum,
   keď bude vec malá.

   Odkaz z e-mailu (#ggr=1&…&r=<token>&a=view|measure) vyplní kalkulačku a ponúkne uloženie nového merania.
   Formát je ako pri zdieľaní (share.js): d deň, b mesiac a rok narodenia, s f|m|u, f chodidlo alebo h výška, t termín,
   i vec, n prezývka; navyše r token pripomienky a a akcia. Token sa hneď odstráni z adresy (nezostane v histórii ani
   pri zdieľaní stránky).

   Len slovenské stránky. Build vloží adresu API a kľúč widgetu Turnstile; bez nich sa nič nezobrazí. Prevádzkovateľ
   je v texte o súkromí (odkaz „Viac o súkromí“ pod súhlasom). Načíta sa za engine, kalkulačkou a share.js (značka
   REMINDER na konci page.html). Pri zmene správania zvýšte VERSION. */
(function () {
  "use strict";

  var G = window.GearGrow;
  var $ = function (id) { return document.getElementById(id); };
  var form = $("form"), result = $("result");
  if (!G || !form || !result || document.documentElement.lang !== "sk") return;

  var VERSION = "1.3.5";   // 1.3.5: posiela aj hmotnosť (len na výpočet kúpenej veľkosti, neukladá sa); 1.3.4: nadpis podľa veci (korčule, lyžiarky); 1.3.3: odkaz „Viac“ vedie na stránku /ochrana-sukromia/ (nová karta); 1.3.2: namiesto „najviac 2 e-maily mesačne“ text o niekoľkých e-mailoch ročne; 1.3.1: výzva až pod pravítkom (neodtrhne ho od veľkosti); 1.3.0: výzva hneď pod veľkosťou pre každého, formulár po kliknutí; 1.2.0: aj oblečenie (výška), všetka obuv, súhlas bez mena prevádzkovateľa; 1.1.0: pripomienka na nové meranie
  var API = "https://api.geargrow.sk";
  var SITEKEY = "0x4AAAAAAGjDhksqKwY_mpYa";
  if (!API || !SITEKEY) return;
  var MIN_FOOT = 9;   // cm: the server (worker/src/handlers.js RANGE) and its table take feet of 9-33 cm
  var CONSENT_VERSION = "sk-2026-12-3";   // musí byť v CONSENT_VERSIONS vo worker/src/config.js (staršie verzie ostávajú pre čakajúce prihlásenia)
  // Ktoré veci majú pripomienky a čo sa pri nich meria, určuje engine (rovnako ako Worker).
  var BASIS = { foot: "foot", clothing: "height" };
  var FIELD = { foot: "foot", height: "height" };
  function basisOf(itemId) {
    var it = itemId && typeof G.findItem === "function" ? G.findItem(itemId) : null;
    return it ? BASIS[it.sizing] || null : null;
  }
  var TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

  var now = new Date();
  var todayIso = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);

  var T = {
    title: {
      foot: "Upozorníme vás, keď budú topánky malé",
      height: "Upozorníme vás, keď bude oblečenie malé"
    },
    lead: {
      foot: "Keď dieťa z topánok vyrastie, pošleme vám pripomienku na nové meranie. Ozveme sa aj pred zmenou sezóny, zvyčajne len niekoľko e-mailov ročne. Žiadny spam, odhlásenie jedným klikom.",
      height: "Keď dieťa z oblečenia vyrastie, pošleme vám pripomienku na nové meranie. Ozveme sa aj pred zmenou sezóny, zvyčajne len niekoľko e-mailov ročne. Žiadny spam, odhlásenie jedným klikom."
    },
    open: "Zapnúť pripomienky",
    fillFirst: "Najprv vyplňte v kalkulačke údaje svojho dieťaťa. Výsledok sa prepočíta a pripomienky zapnete tu.",
    nameLabel: "Meno alebo prezývka dieťaťa (nepovinné)",
    namePh: "napr. Miško",
    emailLabel: "E-mail",
    emailPh: "vas@email.sk",
    consent: "Súhlasím, aby GearGrow (geargrow.sk) uložil môj e-mail a údaje dieťaťa uvedené nižšie a posielal mi pripomienky " +
      "na nové meranie, keď dieťa z vypočítanej veľkosti vyrastie. Súhlas odvolám odhlásením v ktoromkoľvek e-maile, údaje sa tým zmažú.",
    stored: {
      foot: "Uložíme: e-mail, prezývku (ak ju zadáte), mesiac a rok narodenia, pohlavie a dĺžku chodidla s dnešným dátumom. " +
        "Pred sezónou (jar, škola, zima) pripomenieme aj premeranie.",
      height: "Uložíme: e-mail, prezývku (ak ju zadáte), mesiac a rok narodenia, pohlavie a výšku s dnešným dátumom. " +
        "Hrudník, pás a hmotnosť použijeme len na výpočet veľkosti, neukladáme ich. Pred sezónou (jar, škola, zima) pripomenieme aj premeranie."
    },
    more: "Viac o súkromí",
    submit: "Upozorniť ma",
    checking: "Overujeme a odosielame…",
    badEmail: "Skontrolujte e-mailovú adresu.",
    footSmall: "Pripomienky na obuv posielame od dĺžky chodidla 9 cm. Chodidlo zmerajte znova o 2 mesiace.",
    needConsent: "Bez súhlasu pripomienky posielať nemôžeme. Zaškrtnite ho, prosím.",
    sent: function (e) { return "Hotovo. Na " + e + " sme poslali e-mail s odkazom na potvrdenie. Kým ho nepotvrdíte, nič vám neposielame."; },
    version: "Stránka sa medzitým aktualizovala. Obnovte ju, prosím, a skúste to znova.",
    human: "Overenie, že nie ste robot, sa nepodarilo. Skúste to znova.",
    busy: "Pripomienky sú dočasne nedostupné. Skúste to, prosím, neskôr.",
    failed: "Niečo sa nepodarilo. Skúste to, prosím, o chvíľu znova.",
    who: function (n) { return "Pripomienka pre: " + n; },
    measureTitle: "Nové meranie pre pripomienky",
    measureLeadMeasure: {
      foot: "Zmerajte chodidlo, prepíšte dĺžku v kalkulačke a uložte ho. Ďalšiu pripomienku naplánujeme podľa neho.",
      height: "Zmerajte výšku dieťaťa, prepíšte ju v kalkulačke a uložte. Ďalšiu pripomienku naplánujeme podľa nej."
    },
    measureLeadView: {
      foot: "Vyplnili sme dĺžku chodidla, akú by malo mať dieťa podľa rastovej krivky. Ak ste ho zmerali, prepíšte ju a uložte.",
      height: "Vyplnili sme výšku, akú by malo mať dieťa podľa rastovej krivky. Ak ste ho zmerali, prepíšte ju a uložte."
    },
    measureBtn: "Uložiť nové meranie",
    measureSaving: "Ukladáme…",
    measureSaved: "Uložené. Ďalšiu pripomienku pošleme podľa nového merania.",
    measureGone: "Tento odkaz už neplatí (pripomienky boli zrušené).",
    measureBad: { foot: "Skontrolujte dĺžku chodidla.", height: "Skontrolujte výšku." },
    notice: {
      potvrdena: "Prihlásenie je potvrdené. Ozveme sa, keď dieťa z vypočítanej veľkosti vyrastie.",
      kupene: "Ďakujeme. Ďalšiu pripomienku sme naplánovali podľa novej veľkosti.",
      zmerat: "Z posledného merania sa už nedá spoľahlivo počítať. Zmerajte dieťa znova cez odkaz „Zmerať“ v e-maile."
    },
    close: "Zavrieť"
  };

  // ------------------------------------------------------------------ helpers
  function track(name, data, key) {
    var E = window.GearGrowEvents;
    if (!E || typeof E.track !== "function") return;
    var d = data || {};
    d.lang = "sk";
    E.track(name, d, key);
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function num(v) {
    var n = parseFloat(String(v == null ? "" : v).trim().replace(",", "."));
    return isFinite(n) ? n : null;
  }
  function cleanName(v) {
    return String(v || "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  }
  function validEmail(e) {
    return e.length <= 254 && /^[^\s@<>"',;:()[\]\\]+@[^\s@<>"',;:()[\]\\]+\.[a-z]{2,}$/i.test(e);
  }
  function post(path, body) {
    return fetch(API + path, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "omit"
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) { return { status: res.status, data: data }; });
    });
  }
  function resultOk() {
    return !!result.querySelector(".size") && !result.querySelector(".error") && !result.querySelector(".result-warn");
  }
  function currentTarget() {
    var t = $("target").value;
    return t === "custom" ? $("month").value : t;
  }
  function selectedSex() {
    var s = form.querySelector('input[name="sex"]:checked');
    return s ? s.value : "unspecified";
  }

  // Prezývka je jedna pre zdieľanie aj pripomienky (share.js ju sprístupňuje cez window.GearGrowShare).
  var Share = window.GearGrowShare || null;
  var localName = "";
  function getName() { return Share ? Share.getName() : localName; }
  function setName(v) { if (Share) Share.setName(v); else localName = v; }

  // ------------------------------------------------------------------ styles
  var css = [
    ".gg-rem{border-top:1px dashed var(--line);padding-top:14px;display:grid;gap:10px;grid-template-columns:minmax(0,1fr)}",
    ".gg-rem h3{margin:0;font-size:1.02rem}",
    ".gg-rem p{margin:0}",
    ".gg-rem .gg-rem-lead,.gg-rem .gg-rem-small{color:var(--muted);font-size:.88rem}",
    ".gg-rem label.gg-rem-field{display:grid;gap:4px;font-size:.88rem;color:var(--muted)}",
    ".gg-rem input[type=text],.gg-rem input[type=email]{font:inherit;padding:9px 12px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink);min-width:0}",
    ".gg-rem .gg-rem-consent{display:flex;gap:8px;align-items:flex-start;font-size:.85rem;color:var(--ink)}",
    ".gg-rem .gg-rem-consent input{width:18px;height:18px;min-width:18px;padding:0;margin:2px 0 0;flex:0 0 18px;border-radius:4px;" +
      "appearance:auto;-webkit-appearance:checkbox;accent-color:var(--accent)}",
    ".gg-rem .gg-rem-consent span{flex:1 1 auto;min-width:0}",
    ".gg-rem .gg-rem-status{font-size:.88rem;min-height:1.2em;color:var(--accent)}",
    ".gg-rem .gg-rem-status.bad{color:var(--warn)}",
    ".gg-rem .gg-rem-who{font-weight:700}",
    ".gg-rem-cta{border:2px solid var(--accent);border-radius:14px;padding:14px 16px;margin:14px 0;background:var(--accent-soft)}",
    ".gg-rem-cta .gg-rem-head{display:flex;gap:12px;align-items:flex-start}",
    ".gg-rem-cta .gg-rem-icon{flex:0 0 34px;width:34px;height:34px;border-radius:50%;background:var(--accent);color:var(--surface);" +
      "display:flex;align-items:center;justify-content:center}",
    ".gg-rem-cta .gg-rem-icon svg{width:19px;height:19px}",
    ".gg-rem-cta .gg-rem-head div{display:grid;gap:4px;min-width:0}",
    ".gg-rem-cta .gg-rem-lead{color:var(--ink)}",
    ".gg-rem-cta .gg-rem-open{justify-self:start;background:var(--accent);color:var(--surface);border-color:var(--accent)}",
    ".gg-rem-cta .gg-rem-open[hidden],.gg-rem-cta > .gg-rem-status:empty{display:none}",
    ".gg-rem-cta .gg-rem-form{display:grid;gap:10px;grid-template-columns:minmax(0,1fr);border-top:1px dashed var(--line);padding-top:12px}",
    ".gg-rem-cta .gg-rem-form[hidden]{display:none}",
    ".gg-rem-measure{border:2px solid var(--accent);border-radius:14px;padding:12px 14px;margin-bottom:12px;border-top:2px solid var(--accent)}",
    ".gg-rem-notice{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;margin:0 auto 14px;padding:12px 16px;" +
      "border-radius:12px;background:var(--accent-soft);border-left:5px solid var(--accent);max-width:var(--maxw,1100px)}",
    ".gg-rem-notice button{font:inherit;background:none;border:0;color:var(--accent);cursor:pointer;font-weight:700}"
  ].join("\n");
  var style = el("style");
  style.textContent = css;
  document.head.appendChild(style);

  // ------------------------------------------------------------------ Turnstile (načíta sa až pri odoslaní)
  var turnstileReady = null;
  function loadTurnstile() {
    if (turnstileReady) return turnstileReady;
    turnstileReady = new Promise(function (resolve, reject) {
      if (window.turnstile) { resolve(window.turnstile); return; }
      var s = document.createElement("script");
      s.src = TURNSTILE_SRC;
      s.async = true;
      s.onload = function () { window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")); };
      s.onerror = function () { turnstileReady = null; reject(new Error("turnstile")); };
      document.head.appendChild(s);
    });
    return turnstileReady;
  }
  function turnstileToken(container) {
    return loadTurnstile().then(function (ts) {
      return new Promise(function (resolve, reject) {
        container.textContent = "";
        var id = ts.render(container, {
          sitekey: SITEKEY, action: "subscribe", appearance: "interaction-only", size: "flexible", language: "sk",
          callback: function (token) { resolve(token); setTimeout(function () { try { ts.remove(id); } catch (e) { /* removed */ } }, 0); },
          "error-callback": function () { reject(new Error("turnstile")); },
          "timeout-callback": function () { reject(new Error("turnstile")); }
        });
      });
    });
  }

  // ------------------------------------------------------------------ prihlásenie (pod výsledkom)
  var userTouched = false;
  function markTouched(ev) { if (ev.isTrusted && form.contains(ev.target)) userTouched = true; }
  document.addEventListener("input", markTouched, true);
  document.addEventListener("change", markTouched, true);

  var BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
  var sub = buildSubscribe();
  var viewed = {};

  // Pripravené na prihlásenie: rodič zadal vlastné údaje (nie ukážku) a výsledok je platný.
  function ready() {
    var basis = basisOf($("item").value);
    return userTouched && !!basis && resultOk() && !!num($(FIELD[basis]).value);
  }

  function buildSubscribe() {
    var box = el("div", "gg-rem gg-rem-cta");
    var head = el("div", "gg-rem-head");
    var icon = el("span", "gg-rem-icon");
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = BELL;
    head.appendChild(icon);
    var texts = el("div");
    var title = el("h3", null, T.title.foot);
    texts.appendChild(title);
    var lead = el("p", "gg-rem-lead", T.lead.foot);
    texts.appendChild(lead);
    head.appendChild(texts);
    box.appendChild(head);

    var open = el("button", "btn gg-rem-open", T.open);
    open.type = "button";
    box.appendChild(open);
    var hint = el("p", "gg-rem-status");
    hint.setAttribute("role", "status");
    box.appendChild(hint);

    var formBox = el("div", "gg-rem-form");
    formBox.hidden = true;
    box.appendChild(formBox);

    var nameLabel = el("label", "gg-rem-field");
    nameLabel.appendChild(document.createTextNode(T.nameLabel));
    var nameIn = el("input");
    nameIn.type = "text";
    nameIn.maxLength = 40;
    nameIn.placeholder = T.namePh;
    nameIn.autocomplete = "off";
    nameLabel.appendChild(nameIn);
    formBox.appendChild(nameLabel);

    var emailLabel = el("label", "gg-rem-field");
    emailLabel.appendChild(document.createTextNode(T.emailLabel));
    var emailIn = el("input");
    emailIn.type = "email";
    emailIn.maxLength = 254;
    emailIn.placeholder = T.emailPh;
    emailIn.autocomplete = "email";
    emailIn.setAttribute("inputmode", "email");
    emailLabel.appendChild(emailIn);
    formBox.appendChild(emailLabel);

    var consentLabel = el("label", "gg-rem-consent");
    var consentIn = el("input");
    consentIn.type = "checkbox";
    consentLabel.appendChild(consentIn);
    consentLabel.appendChild(el("span", null, T.consent));
    formBox.appendChild(consentLabel);

    var stored = el("p", "gg-rem-small");
    var storedText = el("span", null, T.stored.foot);
    stored.appendChild(storedText);
    stored.appendChild(document.createTextNode(" "));
    var more = el("a", null, T.more);
    more.href = "/ochrana-sukromia/";
    more.target = "_blank";
    more.rel = "noopener";
    stored.appendChild(more);
    formBox.appendChild(stored);

    var ts = el("div");
    formBox.appendChild(ts);
    var btn = el("button", "btn", T.submit);
    btn.type = "button";
    formBox.appendChild(btn);
    var status = el("p", "gg-rem-status");
    status.setAttribute("role", "status");
    formBox.appendChild(status);

    function say(text, bad) { status.textContent = text; status.classList.toggle("bad", !!bad); }

    open.addEventListener("click", function () {
      if (!ready()) {
        hint.textContent = T.fillFirst;
        var first = form.querySelector('[aria-invalid="true"]') || $("birth");
        if (first) { first.scrollIntoView({ block: "center", behavior: "smooth" }); first.focus({ preventScroll: true }); }
        return;
      }
      hint.textContent = "";
      formBox.hidden = false;
      open.hidden = true;
      nameIn.value = getName();
      emailIn.focus();
      var item = $("item").value;
      track("reminder_open", { item: item }, item);
    });

    nameIn.addEventListener("input", function () { setName(nameIn.value); });
    if (Share) Share.onName(function (v) { if (nameIn.value !== v) nameIn.value = v; });

    var busy = false;
    btn.addEventListener("click", function () {
      if (busy) return;
      var email = emailIn.value.trim();
      if (!validEmail(email)) { say(T.badEmail, true); emailIn.focus(); return; }
      if (!consentIn.checked) { say(T.needConsent, true); consentIn.focus(); return; }
      var item = $("item").value, basis = basisOf(item);
      var birth = $("birth").value, value = basis ? num($(FIELD[basis]).value) : null;
      if (!resultOk() || !/^\d{4}-\d{2}-\d{2}$/.test(birth) || !value) { say(T.failed, true); return; }
      if (basis === "foot" && value < MIN_FOOT) { say(T.footSmall, true); return; }  // 1.3.5: the server takes 9 cm and more
      var child = { birthYm: birth.slice(0, 7), sex: selectedSex(), measuredOn: todayIso };
      child[FIELD[basis]] = value;
      if (basis === "height") {
        var chest = $("chest") ? num($("chest").value) : null, waist = $("waist") ? num($("waist").value) : null;
        if (chest) child.chest = chest;
        if (waist) child.waist = waist;
        // 1.3.5: the weight too, so the server stores the size the parent was shown (it moves clothing sizes); like
        // the girths it is used for that calculation only and not stored
        var weight = $("weight") ? num($("weight").value) : null;
        if (weight) child.weight = weight;
      }
      var payload = {
        email: email, consent: true, consentVersion: CONSENT_VERSION, engineVersion: G.VERSION, lang: "sk",
        nickname: cleanName(getName()) || null, item: item, target: currentTarget(), child: child
      };
      busy = true;
      btn.disabled = true;
      say(T.checking);
      turnstileToken(ts).then(function (token) {
        payload.turnstileToken = token;
        return post("/subscribe", payload);
      }).then(function (r) {
        if (r.status === 202) {
          say(T.sent(email));
          emailIn.value = "";
          consentIn.checked = false;
          track("reminder_submit", { item: item }, item);
        } else if (r.status === 409) say(T.version, true);
        else if (r.status === 422 && r.data && r.data.message) say(r.data.message, true);
        else if (r.status === 403) say(T.human, true);
        else if (r.status === 503) say(T.busy, true);
        else say(T.failed, true);
      }, function (err) {
        say(err && err.message === "turnstile" ? T.human : T.failed, true);
      }).then(function () { busy = false; btn.disabled = false; });
    });

    return { box: box, nameIn: nameIn, status: status, title: title, lead: lead, stored: storedText, hint: hint, open: open, formBox: formBox };
  }

  // Miesto výzvy: za celým výsledkom veľkosti (veľkosť, pokyn na meranie, pravítko s predpoveďou), pred poznámkami,
  // návodom, ponukami a zdieľaním.
  var AFTER_SIZE = [".notes", ".guide-link", ".shop-offers", ".fb", ".gg-share", ".disclaimer"];
  function anchorAfterSize() {
    for (var i = 0; i < result.children.length; i++) {
      var c = result.children[i];
      for (var j = 0; j < AFTER_SIZE.length; j++) if (c.matches(AFTER_SIZE[j])) return c;
    }
    return null;
  }

  function placeSubscribe() {
    var item = $("item").value, basis = basisOf(item);
    var show = !measureToken && !!basis && !!result.querySelector(".size") && !result.querySelector(".error");
    if (!show) { if (sub.box.parentNode) sub.box.parentNode.removeChild(sub.box); return; }
    // skates and ski boots are no "shoes" to a parent (1.8.0)
    sub.title.textContent = basis === "foot" && /^korcule/.test(item) ? "Upozorníme vás, keď budú korčule malé"
      : item === "lyziarky" ? "Upozorníme vás, keď budú lyžiarky malé" : T.title[basis];
    sub.lead.textContent = T.lead[basis];
    sub.stored.textContent = T.stored[basis];
    var ok = ready();
    if (ok) sub.hint.textContent = "";
    // Formulár otvorený pre vlastné údaje sa pri návrate k ukážke zatvorí (prihlásiť ukážkové dieťa nemá zmysel).
    if (!ok && !sub.formBox.hidden) { sub.formBox.hidden = true; sub.open.hidden = false; }
    if (ok && !viewed[item]) { viewed[item] = true; track("reminder_view", { item: item }, item); }
    if (sub.box.parentNode === result) return;
    sub.nameIn.value = getName();
    result.insertBefore(sub.box, anchorAfterSize());
  }

  // ------------------------------------------------------------------ nové meranie z odkazu v e-maile
  var measureToken = null, measureAction = "view", measureName = "", measureBasis = "foot";
  var meas = buildMeasure();

  function buildMeasure() {
    var box = el("div", "gg-rem gg-rem-measure");
    box.appendChild(el("h3", null, T.measureTitle));
    var who = el("p", "gg-rem-who");
    box.appendChild(who);
    var lead = el("p", "gg-rem-lead");
    box.appendChild(lead);
    var btn = el("button", "btn", T.measureBtn);
    btn.type = "button";
    box.appendChild(btn);
    var status = el("p", "gg-rem-status");
    status.setAttribute("role", "status");
    box.appendChild(status);
    function say(text, bad) { status.textContent = text; status.classList.toggle("bad", !!bad); }
    btn.addEventListener("click", function () {
      var field = FIELD[measureBasis], value = num($(field).value);
      if (!value || !resultOk()) { say(T.measureBad[measureBasis], true); $(field).focus(); return; }
      btn.disabled = true;
      say(T.measureSaving);
      var body = { token: measureToken, measuredOn: todayIso, engineVersion: G.VERSION };
      body[field] = value;
      post("/measure", body).then(function (r) {
        if (r.status === 200) { say(T.measureSaved); track("reminder_measure", { item: $("item").value }, "measure"); }
        else if (r.status === 410) say(T.measureGone, true);
        else if (r.status === 409) say(T.version, true);
        else if (r.status === 422 && r.data && r.data.message) say(r.data.message, true);
        else if (r.status === 400) say(T.measureBad[measureBasis], true);
        else say(T.failed, true);
      }, function () { say(T.failed, true); }).then(function () { btn.disabled = false; });
    });
    return { box: box, who: who, lead: lead, status: status };
  }

  function placeMeasure() {
    if (!measureToken || !resultOk()) { if (meas.box.parentNode) meas.box.parentNode.removeChild(meas.box); return; }
    if (meas.box.parentNode === result) return;
    meas.who.textContent = measureName ? T.who(measureName) : "";
    meas.who.hidden = !measureName;
    meas.lead.textContent = (measureAction === "measure" ? T.measureLeadMeasure : T.measureLeadView)[measureBasis];
    result.insertBefore(meas.box, result.firstChild);
  }

  function fill(id, value) {
    var f = $(id);
    if (!f) return;
    f.value = value;
    f.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function readReminderLink() {
    var h = location.hash.slice(1);
    if (h.indexOf("ggr=") !== 0) return false;
    var q;
    try { q = new URLSearchParams(h); } catch (e) { return false; }
    // Token preč z adresy hneď, nech nezostane v histórii ani v skopírovanom odkaze.
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* old browser */ }
    var bm = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(q.get("b") || "");
    var token = q.get("r") || "";
    var item = q.get("i") || "";
    var basis = basisOf(item);
    var value = basis ? num(q.get(basis === "height" ? "h" : "f")) : null;
    if (q.get("ggr") !== "1" || !bm || !value || !/^[0-9a-f]{32}\.[A-Za-z0-9_-]{32}$/.test(token)) return false;
    measureToken = token;
    measureBasis = basis;
    measureAction = q.get("a") === "measure" ? "measure" : "view";
    measureName = cleanName(q.get("n"));
    if (measureName) setName(measureName);
    var sex = { f: "female", m: "male", u: "unspecified" }[q.get("s")] || "unspecified";
    var radio = $(sex === "female" ? "sex-f" : sex === "male" ? "sex-m" : "sex-u");
    if (radio) radio.checked = true;
    $("birth").value = bm[1] + "-" + bm[2] + "-15";
    $("item").value = item;
    $("target").value = "now";
    fill(FIELD[basis], String(Math.round(value * 10) / 10).replace(".", ","));
    if (meas.box.parentNode) meas.box.parentNode.removeChild(meas.box);
    meas.status.textContent = "";
    placeMeasure();
    var calc = $("kalkulacka");
    if (calc) calc.scrollIntoView({ block: "start" });
    if (measureAction === "measure") { $(FIELD[basis]).focus(); $(FIELD[basis]).select(); }
    return true;
  }

  // ------------------------------------------------------------------ oznámenia po kliknutí v e-maile
  function readNotice() {
    var m = /^#pripomienka=(potvrdena|kupene|zmerat)$/.exec(location.hash);
    if (!m) return;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* old browser */ }
    var old = document.querySelector(".gg-rem-notice");
    if (old) old.parentNode.removeChild(old);
    var box = el("div", "gg-rem-notice");
    box.setAttribute("role", "status");
    box.appendChild(el("span", null, T.notice[m[1]]));
    var x = el("button", null, T.close);
    x.type = "button";
    x.addEventListener("click", function () { box.parentNode.removeChild(box); });
    box.appendChild(x);
    var calc = $("kalkulacka");
    if (calc && calc.parentNode) calc.parentNode.insertBefore(box, calc); else form.parentNode.insertBefore(box, form);
    box.scrollIntoView({ block: "center" });
    if (m[1] === "potvrdena") track("reminder_confirmed", {}, "confirmed");
  }

  function onHash() { readNotice(); readReminderLink(); }

  // Šablóna prekresľuje #result pri každej zmene; bloky sa po prekreslení vložia znova (ten istý prvok, so zadanými údajmi).
  new MutationObserver(function () { placeMeasure(); placeSubscribe(); }).observe(result, { childList: true });
  window.addEventListener("hashchange", onHash);
  onHash();
  placeMeasure();
  placeSubscribe();
})();
