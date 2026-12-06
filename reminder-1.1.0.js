/* GearGrow – e-mailové pripomienky veľkosti obuvi (zdroj; build: site/build.py -> dist/reminder-<VERSION>.js).

   Pod výsledkom pre obuv ponúkne upozornenie, keď budú topánky malé. Kým rodič nezadá e-mail, nezaškrtne súhlas a
   nepotvrdí prihlásenie v e-maile, nič sa neodosiela. Odosiela sa: e-mail, verzia súhlasu, prezývka (nepovinne),
   mesiac a rok narodenia, pohlavie, dĺžka chodidla, dnešný dátum, vybraná vec a termín. Server (worker/ na
   api.geargrow.sk) z nich tým istým engine vypočíta dĺžku stielky a dátum, keď bude topánka malá.

   Odkaz z e-mailu (#ggr=1&…&r=<token>&a=view|measure) vyplní kalkulačku a ponúkne uloženie nového merania.
   Formát je ako pri zdieľaní (share.js): d deň, b mesiac a rok narodenia, s f|m|u, f chodidlo, t termín, i vec,
   n prezývka; navyše r token pripomienky a a akcia. Token sa hneď odstráni z adresy (nezostane v histórii ani pri
   zdieľaní stránky).

   Len slovenské stránky. Build vloží adresu API, kľúč widgetu Turnstile a prevádzkovateľa; bez nich sa nič nezobrazí.
   Načíta sa za engine, kalkulačkou a share.js (značka REMINDER na konci page.html). Pri zmene správania zvýšte VERSION. */
(function () {
  "use strict";

  var G = window.GearGrow;
  var $ = function (id) { return document.getElementById(id); };
  var form = $("form"), result = $("result");
  if (!G || !form || !result || document.documentElement.lang !== "sk") return;

  var VERSION = "1.1.0";   // 1.1.0: texty – pripomienka na nové meranie, bez ponúk
  var API = "https://api.geargrow.sk";
  var SITEKEY = "0x4AAAAAAGjDhksqKwY_mpYa";
  var OPERATOR = "Ondrej Čuhák, info@geargrow.sk";
  if (!API || !SITEKEY || !OPERATOR) return;
  var CONSENT_VERSION = "sk-2026-12-2";   // musí byť v CONSENT_VERSIONS vo worker/src/config.js (staršie verzie ostávajú pre čakajúce prihlásenia)
  var ITEMS = ["tenisky", "zimna_obuv", "gumaky", "sandale", "papuce", "prve_topanky", "turisticka_obuv"];
  var TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

  var now = new Date();
  var todayIso = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);

  var T = {
    title: "Upozorníme vás, keď budú topánky malé",
    lead: "Keď dieťa z topánok vyrastie, pošleme vám pripomienku na nové meranie. Najviac 2 e-maily mesačne, odhlásenie jedným klikom.",
    nameLabel: "Meno alebo prezývka dieťaťa (nepovinné)",
    namePh: "napr. Miško",
    emailLabel: "E-mail",
    emailPh: "vas@email.sk",
    consent: function (op) {
      return "Súhlasím, aby " + op + " uložil môj e-mail a údaje dieťaťa uvedené nižšie a posielal mi pripomienky na meranie a veľkosť obuvi. " +
        "Súhlas odvolám odhlásením v ktoromkoľvek e-maile, údaje sa tým zmažú.";
    },
    stored: "Uložíme: e-mail, prezývku (ak ju zadáte), mesiac a rok narodenia, pohlavie a dĺžku chodidla s dnešným dátumom. " +
      "Pred sezónou (jar, škola, zima) pripomenieme aj premeranie.",
    more: "Viac o súkromí",
    submit: "Upozorniť ma",
    checking: "Overujeme a odosielame…",
    badEmail: "Skontrolujte e-mailovú adresu.",
    needConsent: "Bez súhlasu pripomienky posielať nemôžeme. Zaškrtnite ho, prosím.",
    sent: function (e) { return "Hotovo. Na " + e + " sme poslali e-mail s odkazom na potvrdenie. Kým ho nepotvrdíte, nič vám neposielame."; },
    version: "Stránka sa medzitým aktualizovala. Obnovte ju, prosím, a skúste to znova.",
    human: "Overenie, že nie ste robot, sa nepodarilo. Skúste to znova.",
    busy: "Pripomienky sú dočasne nedostupné. Skúste to, prosím, neskôr.",
    failed: "Niečo sa nepodarilo. Skúste to, prosím, o chvíľu znova.",
    who: function (n) { return "Pripomienka pre: " + n; },
    measureTitle: "Nové meranie pre pripomienky",
    measureLeadMeasure: "Zmerajte chodidlo, prepíšte dĺžku v kalkulačke a uložte ho. Ďalšiu pripomienku naplánujeme podľa neho.",
    measureLeadView: "Vyplnili sme dĺžku chodidla, akú by malo mať dieťa podľa rastovej krivky. Ak ste ho zmerali, prepíšte ju a uložte.",
    measureBtn: "Uložiť nové meranie",
    measureSaving: "Ukladáme…",
    measureSaved: "Uložené. Ďalšiu pripomienku pošleme podľa nového merania.",
    measureGone: "Tento odkaz už neplatí (pripomienky boli zrušené).",
    measureBad: "Skontrolujte dĺžku chodidla.",
    notice: {
      potvrdena: "Prihlásenie je potvrdené. Ozveme sa, keď budú topánky malé.",
      kupene: "Ďakujeme. Ďalšiu pripomienku sme naplánovali podľa novej veľkosti.",
      zmerat: "Z posledného merania sa už nedá spoľahlivo počítať. Zmerajte nohu znova cez tlačidlo „Zmerať znova“ v e-maile."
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

  var sub = buildSubscribe();
  var viewed = {};

  function buildSubscribe() {
    var box = el("div", "gg-rem");
    box.appendChild(el("h3", null, T.title));
    box.appendChild(el("p", "gg-rem-lead", T.lead));

    var nameLabel = el("label", "gg-rem-field");
    nameLabel.appendChild(document.createTextNode(T.nameLabel));
    var nameIn = el("input");
    nameIn.type = "text";
    nameIn.maxLength = 40;
    nameIn.placeholder = T.namePh;
    nameIn.autocomplete = "off";
    nameLabel.appendChild(nameIn);
    box.appendChild(nameLabel);

    var emailLabel = el("label", "gg-rem-field");
    emailLabel.appendChild(document.createTextNode(T.emailLabel));
    var emailIn = el("input");
    emailIn.type = "email";
    emailIn.maxLength = 254;
    emailIn.placeholder = T.emailPh;
    emailIn.autocomplete = "email";
    emailIn.setAttribute("inputmode", "email");
    emailLabel.appendChild(emailIn);
    box.appendChild(emailLabel);

    var consentLabel = el("label", "gg-rem-consent");
    var consentIn = el("input");
    consentIn.type = "checkbox";
    consentLabel.appendChild(consentIn);
    consentLabel.appendChild(el("span", null, T.consent(OPERATOR)));
    box.appendChild(consentLabel);

    var stored = el("p", "gg-rem-small", T.stored + " ");
    var more = el("a", null, T.more);
    more.href = "#privacy-foot";
    stored.appendChild(more);
    box.appendChild(stored);

    var ts = el("div");
    box.appendChild(ts);
    var btn = el("button", "btn", T.submit);
    btn.type = "button";
    box.appendChild(btn);
    var status = el("p", "gg-rem-status");
    status.setAttribute("role", "status");
    box.appendChild(status);

    function say(text, bad) { status.textContent = text; status.classList.toggle("bad", !!bad); }

    nameIn.addEventListener("input", function () { setName(nameIn.value); });
    if (Share) Share.onName(function (v) { if (nameIn.value !== v) nameIn.value = v; });

    var busy = false;
    btn.addEventListener("click", function () {
      if (busy) return;
      var email = emailIn.value.trim();
      if (!validEmail(email)) { say(T.badEmail, true); emailIn.focus(); return; }
      if (!consentIn.checked) { say(T.needConsent, true); consentIn.focus(); return; }
      var birth = $("birth").value, foot = num($("foot").value);
      if (!resultOk() || !/^\d{4}-\d{2}-\d{2}$/.test(birth) || !foot) { say(T.failed, true); return; }
      var item = $("item").value;
      var payload = {
        email: email, consent: true, consentVersion: CONSENT_VERSION, engineVersion: G.VERSION, lang: "sk",
        nickname: cleanName(getName()) || null, item: item, target: currentTarget(),
        child: { birthYm: birth.slice(0, 7), sex: selectedSex(), foot: foot, measuredOn: todayIso }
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

    return { box: box, nameIn: nameIn, status: status };
  }

  function placeSubscribe() {
    var item = $("item").value;
    var show = !measureToken && userTouched && ITEMS.indexOf(item) >= 0 && resultOk() && !!num($("foot").value);
    if (!show) { if (sub.box.parentNode) sub.box.parentNode.removeChild(sub.box); return; }
    if (sub.box.parentNode === result) return;
    sub.nameIn.value = getName();
    var anchor = result.querySelector(".gg-share") || result.querySelector(".disclaimer");
    if (anchor) result.insertBefore(sub.box, anchor); else result.appendChild(sub.box);
    if (!viewed[item]) { viewed[item] = true; track("reminder_view", { item: item }, item); }
  }

  // ------------------------------------------------------------------ nové meranie z odkazu v e-maile
  var measureToken = null, measureAction = "view", measureName = "";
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
      var foot = num($("foot").value);
      if (!foot || !resultOk()) { say(T.measureBad, true); $("foot").focus(); return; }
      btn.disabled = true;
      say(T.measureSaving);
      post("/measure", { token: measureToken, foot: foot, measuredOn: todayIso, engineVersion: G.VERSION }).then(function (r) {
        if (r.status === 200) { say(T.measureSaved); track("reminder_measure", { item: $("item").value }, "measure"); }
        else if (r.status === 410) say(T.measureGone, true);
        else if (r.status === 409) say(T.version, true);
        else if (r.status === 422 && r.data && r.data.message) say(r.data.message, true);
        else if (r.status === 400) say(T.measureBad, true);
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
    meas.lead.textContent = measureAction === "measure" ? T.measureLeadMeasure : T.measureLeadView;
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
    var foot = num(q.get("f"));
    var token = q.get("r") || "";
    var item = q.get("i") || "";
    if (q.get("ggr") !== "1" || !bm || !foot || !/^[0-9a-f]{32}\.[A-Za-z0-9_-]{32}$/.test(token) || ITEMS.indexOf(item) < 0) return false;
    measureToken = token;
    measureAction = q.get("a") === "measure" ? "measure" : "view";
    measureName = cleanName(q.get("n"));
    if (measureName) setName(measureName);
    var sex = { f: "female", m: "male", u: "unspecified" }[q.get("s")] || "unspecified";
    var radio = $(sex === "female" ? "sex-f" : sex === "male" ? "sex-m" : "sex-u");
    if (radio) radio.checked = true;
    $("birth").value = bm[1] + "-" + bm[2] + "-15";
    $("item").value = item;
    $("target").value = "now";
    fill("foot", String(Math.round(foot * 10) / 10).replace(".", ","));
    if (meas.box.parentNode) meas.box.parentNode.removeChild(meas.box);
    meas.status.textContent = "";
    placeMeasure();
    var calc = $("kalkulacka");
    if (calc) calc.scrollIntoView({ block: "start" });
    if (measureAction === "measure") { $("foot").focus(); $("foot").select(); }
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
