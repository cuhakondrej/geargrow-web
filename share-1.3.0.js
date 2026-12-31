/* GearGrow – zdieľanie veľkostí cez odkaz (zdroj; build: site/build.py -> dist/share-<VERSION>.js).

   Rodič pošle odkaz napr. babke; tá uvidí prehľad veľkostí oblečenia, obuvi a výbavy pre to dieťa.
   Údaje sú len v časti adresy za znakom #, ktorú prehliadač neposiela na server: nič sa neukladá ani neodosiela.
   Dátum narodenia ide do odkazu len ako mesiac a rok (počíta sa so stredom mesiaca).

   Formát (verzia 1): #gg=1&d=2026-12-02&b=2020-05&s=f&h=118&f=18.4&t=now&i=bicykel&n=Miško
     d  deň merania (deň, keď rodič odkaz vytvoril)     b  mesiac a rok narodenia     s  f | m | u
     h  výška (cm)   f  chodidlo (cm)   hd obvod hlavy   w  hmotnosť (kg)   ch hrudník   wa pás
     mo fa výška matky / otca   ph pd  staršie meranie (cm, dátum)   pw týždeň narodenia (do 2 rokov)
     t  now | next_spring|summer|autumn|winter | RRRR-MM    i  vec, ktorú mal rodič vybranú    n  prezývka

   Vyžaduje window.GearGrow (engine) a formulár kalkulačky (#form, #result); na stránke sa načíta až za nimi
   (značka SHARE v HTML komentári na konci page.html). Tabuľky obvodov hrudníka a pásu vloží build zo src/engine.js
   (CHEST_BY_SIZE, WAIST_BY_SIZE), takže sú vždy rovnaké ako v engine. Pri zmene správania zvýšte VERSION. */
(function () {
  "use strict";

  var G = window.GearGrow;
  var $ = function (id) { return document.getElementById(id); };
  var form = $("form"), result = $("result");
  if (!G || !form || !result) return;

  var VERSION = "1.3.0";   // 1.3.0: asks for the height or foot length the form does not show; 1.2.1: "until_" (to the end of a season, engine 1.8.0); 1.1.0: anonymous usage counts through window.GearGrowEvents (page.html)
                           // 1.2.0: the nickname is shared with the e-mail reminders (window.GearGrowShare, reminder.js)
  var FORMAT = "1";   // link format; a new format must still read links of the old one
  var LANG = document.documentElement.lang === "en" ? "en" : "sk";
  var HOME = LANG === "en" ? "https://geargrow.sk/en/" : "https://geargrow.sk/";
  var DAY_MS = 86400000;
  var now = new Date();
  var today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

  // Items in the recipient's overview, by group. Items that cannot be computed from the link are left out.
  var OVERVIEW = [
    ["clothes", ["tricko", "mikina", "zimna_bunda", "nohavice", "teplaky", "pyzamo"]],
    ["shoes", ["zimna_obuv", "tenisky", "papuce"]],
    ["accessories", ["ciapka", "rukavice"]],
    ["sport", ["bicykel", "lyze", "lyziarky", "korcule_ladove", "lyziarska_prilba"]]
  ];

  var S = {
    sk: {
      shareBtn: "Poslať veľkosti blízkym",
      shareHint: "Napríklad babke pred Vianocami: v odkaze uvidí veľkosti oblečenia, obuvi aj výbavy.",
      nameLabel: "Meno alebo prezývka dieťaťa (nepovinné)",
      namePh: "napr. Miško",
      contains: "Odkaz obsahuje",
      periodField: "obdobie, na ktoré sú veľkosti vypočítané",
      containsEnd: "Údaje sú len v samotnom odkaze, nikde ich neukladáme. Kto odkaz dostane, uvidí ich.",
      fields: { birth: "mesiac a rok narodenia", sex: "pohlavie", height: "výšku", foot: "dĺžku chodidla", head: "obvod hlavy",
        weight: "hmotnosť", chest: "obvod hrudníka", waist: "obvod pása", parents: "výšku rodičov", prev: "staršie meranie",
        preterm: "týždeň narodenia", name: "meno" },
      share: "Zdieľať odkaz",
      copy: "Kopírovať odkaz",
      copied: "Odkaz je skopírovaný",
      copyManual: "Odkaz je označený, skopírujte ho (Ctrl+C).",
      linkLabel: "Odkaz",
      shareTitleName: function (n) { return n + " – veľkosti oblečenia, obuvi a výbavy"; },
      shareTitle: "Veľkosti oblečenia, obuvi a výbavy pre dieťa",
      shareText: function (p) { return "Takéto veľkosti potrebujeme (" + p + "), vypočítané na GearGrow:"; },
      ovTitleName: function (n) { return n + " · veľkosti oblečenia, obuvi a výbavy"; },
      ovTitle: "Veľkosti oblečenia, obuvi a výbavy pre dieťa",
      periodLabel: "Vypočítané na obdobie",
      periodNow: function (d) { return "Hneď: na najbližšie 2 týždne (do " + d + ")"; },
      periodSeason: { spring: "Najbližšia jar", summer: "Najbližšie leto", autumn: "Najbližšia jeseň", winter: "Najbližšia zima" },
      periodFrom: function (label, d) { return label + ": od " + d; },
      periodMonth: function (d) { return "Vlastný termín: od " + d; },
      periodUntil: function (season, d) { return "Do konca " + (["zimy", "jari", "leta", "jesene"][season] || "sezóny") + ": do " + d; },
      periodShortUntil: function (season, d) { return "do konca " + (["zimy", "jari", "leta", "jesene"][season] || "sezóny") + " (do " + d + ")"; },
      periodMonthShort: "vlastný termín",
      periodShortNow: "hneď, na najbližšie 2 týždne",
      periodShortFrom: function (label, d) { return label.toLowerCase() + " od " + d; },
      periodExpired: "Pôvodný termín z odkazu už uplynul, veľkosti sú prepočítané na najbližšie 2 týždne.",
      measuredOn: function (d) { return "Dieťa merali " + d + "."; },
      ovLead: "Vypočítané z údajov v odkaze, ktorý vám niekto poslal. Údaje sú len v odkaze, nikde sa neukladajú.",
      ovOld: function (d) { return "Dieťa merali " + d + ". Deti rastú rýchlo, ak sa dá, nechajte ho pred kúpou premerať."; },
      ovPicked: "vybrané v odkaze",
      groups: { clothes: "Oblečenie", shoes: "Obuv", accessories: "Čiapka a rukavice", sport: "Šport" },
      noFoot: "Obuv: v odkaze chýba dĺžka chodidla.",
      noHeight: "Oblečenie a výbava podľa výšky: v odkaze chýba výška.",
      askHeight: "Výška dnes v cm (aby blízki videli aj veľkosti oblečenia)", askFoot: "Dĺžka chodidla dnes v cm (aby blízki videli aj veľkosti obuvi)", heightPh: "napr. 118,5", footPh: "napr. 18,5",
      or: "alebo",
      brandsLead: "Značky číslujú veľkosti rôzne. Preto pri oblečení uvádzame výšku a obvod hrudníka alebo pásu a pri obuvi dĺžku stielky. Tieto údaje nájdete v tabuľke veľkostí každej značky. Číslo veľkosti je len orientačné.",
      heightChip: function (a, b) { return "výška " + (a === b ? a : a + "–" + b) + " cm"; },
      chestChip: function (a) { return "hrudník " + a + " cm"; },
      waistChip: function (a) { return "pás " + a + " cm"; },
      noGirth: "Obvod hrudníka a pásu v odkaze nie je, oblečenie vyberajte podľa výšky.",
      girthTip: "Tip: vyplňte aj obvod hrudníka a pásu. Značky ich uvádzajú v tabuľkách veľkostí a príjemca ich uvidí pri oblečení.",
      insoleChip: function (a) { return "stielka " + a + " cm"; },
      typical: function (p, alts) { return "bežne " + p + (alts.length ? ", niekde " + alts.join(", ") : ""); },
      shopTip: "V obchode: otvorte tabuľku veľkostí značky a vyberte veľkosť, do ktorej sa zmestí uvedená výška, obvod alebo dĺžka stielky. Ak výška a obvod ukazujú na rôzne veľkosti, vyberte väčšiu.",
      other: "Iná vec",
      otherPh: "Vyberte vec…",
      own: "Vypočítať pre svoje dieťa",
      broken: "Tento odkaz je neúplný alebo poškodený, veľkosti z neho nevieme vypočítať.",
      close: "Zavrieť prehľad"
    },
    en: {
      shareBtn: "Send the sizes to family",
      shareHint: "For example to grandma before Christmas: the link shows the clothing, shoe and gear sizes.",
      nameLabel: "Child's name or nickname (optional)",
      namePh: "e.g. Sam",
      contains: "The link contains",
      periodField: "the period the sizes are calculated for",
      containsEnd: "The data is only in the link itself; we store it nowhere. Whoever gets the link will see it.",
      fields: { birth: "month and year of birth", sex: "sex", height: "height", foot: "foot length", head: "head circumference",
        weight: "weight", chest: "chest", waist: "waist", parents: "parents' heights", prev: "an earlier measurement",
        preterm: "week of birth", name: "name" },
      share: "Share link",
      copy: "Copy link",
      copied: "Link copied",
      copyManual: "The link is selected, copy it (Ctrl+C).",
      linkLabel: "Link",
      shareTitleName: function (n) { return n + " – clothing, shoe and gear sizes"; },
      shareTitle: "Clothing, shoe and gear sizes for a child",
      shareText: function (p) { return "These are the sizes we need (" + p + "), calculated on GearGrow:"; },
      ovTitleName: function (n) { return n + " · clothing, shoe and gear sizes"; },
      ovTitle: "Clothing, shoe and gear sizes for a child",
      periodLabel: "Calculated for",
      periodNow: function (d) { return "Right away: the next 2 weeks (until " + d + ")"; },
      periodSeason: { spring: "Next spring", summer: "Next summer", autumn: "Next autumn", winter: "Next winter" },
      periodFrom: function (label, d) { return label + ": from " + d; },
      periodMonth: function (d) { return "Chosen month: from " + d; },
      periodUntil: function (season, d) { return "Until the end of " + (["winter", "spring", "summer", "autumn"][season] || "the season") + ": until " + d; },
      periodShortUntil: function (season, d) { return "until the end of " + (["winter", "spring", "summer", "autumn"][season] || "the season") + " (until " + d + ")"; },
      periodMonthShort: "chosen month",
      periodShortNow: "right away, for the next 2 weeks",
      periodShortFrom: function (label, d) { return label.toLowerCase() + " from " + d; },
      periodExpired: "The date in the link has passed; the sizes are recalculated for the next 2 weeks.",
      measuredOn: function (d) { return "The child was measured on " + d + "."; },
      ovLead: "Calculated from the data in the link someone sent you. The data is only in the link and is stored nowhere.",
      ovOld: function (d) { return "The child was measured on " + d + ". Children grow fast; if you can, have them measured again before buying."; },
      ovPicked: "picked in the link",
      groups: { clothes: "Clothing", shoes: "Shoes", accessories: "Hat and gloves", sport: "Sport" },
      noFoot: "Shoes: the link has no foot length.",
      noHeight: "Clothing and gear sized by height: the link has no height.",
      askHeight: "Height today in cm (so they can see the clothing sizes too)", askFoot: "Foot length today in cm (so they can see the shoe sizes too)", heightPh: "e.g. 118.5", footPh: "e.g. 18.5",
      or: "or",
      brandsLead: "Brands number sizes differently. For clothing we therefore give the height and the chest or waist girth, and for shoes the insole length. You will find them in every brand's size chart. The size number is only a guide.",
      heightChip: function (a, b) { return "height " + (a === b ? a : a + "–" + b) + " cm"; },
      chestChip: function (a) { return "chest " + a + " cm"; },
      waistChip: function (a) { return "waist " + a + " cm"; },
      noGirth: "The link has no chest or waist girth; choose clothing by height.",
      girthTip: "Tip: fill in the chest and waist girth too. Brands list them in their size charts and the recipient will see them with the clothing.",
      insoleChip: function (a) { return "insole " + a + " cm"; },
      typical: function (p, alts) { return "usually " + p + (alts.length ? ", some brands " + alts.join(", ") : ""); },
      shopTip: "In the shop: open the brand's size chart and pick the size that covers this height, girth or insole length. If the height and the girth point to different sizes, take the larger one.",
      other: "Something else",
      otherPh: "Choose an item…",
      own: "Calculate for your own child",
      broken: "This link is incomplete or damaged; we can't calculate sizes from it.",
      close: "Close the overview"
    }
  }[LANG];

  // ------------------------------------------------------------------ helpers
  // Anonymous usage counts: page.html defines the counter (off unless the build sets an Umami website ID).
  // Only event names and plain values go out (item id, language, how the link was shared), never the child's data.
  function track(name, data, key) {
    var E = window.GearGrowEvents;
    if (!E || typeof E.track !== "function") return;
    var d = data || {};
    d.lang = LANG;
    E.track(name, d, key);
  }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function parseIsoDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 ? d : null;
  }
  function cleanNum(v) {
    v = String(v == null ? "" : v).trim().replace(",", ".");
    return /^\d{1,3}(\.\d{1,2})?$/.test(v) ? v : null;
  }
  // Body girth (cm) per children's size: CHEST_BY_SIZE and WAIST_BY_SIZE from src/engine.js, put here by the build.
  // The measured girth is carried forward to the target height exactly as the engine does it (buildFor).
  var GIRTH = {"chest":[[50,36],[56,38.5],[62,42.5],[68,45.5],[74,47],[80,49],[86,51],[92,52],[98,54],[104,56],[110,58],[116,60],[122,62],[128,64],[134,67],[140,70],[146,73],[152,76],[158,79],[164,82],[170,85],[176,88]],"waist":[[92,50],[98,52],[104,53],[110,54],[116,55],[122,57],[128,58],[134,59.5],[140,61],[146,62.5],[152,64],[158,65.5],[164,67],[170,68.5],[176,70]]};
  var WAIST_FROM = 92;   // the engine uses the waist from children's size 92 on
  function interp(t, x) {
    if (x <= t[0][0]) return t[0][1];
    if (x >= t[t.length - 1][0]) return t[t.length - 1][1];
    for (var i = 1; i < t.length; i++) if (x <= t[i][0]) { var a = t[i - 1], b = t[i]; return a[1] + (x - a[0]) / (b[0] - a[0]) * (b[1] - a[1]); }
    return t[t.length - 1][1];
  }
  function girthForHeight(kind, cm) {
    var t = GIRTH[kind], n = t.length, a = t[n - 2], b = t[n - 1];
    if (cm <= b[0]) return interp(t, cm);
    return kind === "chest" ? b[1] + (cm - b[0]) * 0.5 : b[1] + (cm - b[0]) * (b[1] - a[1]) / (b[0] - a[0]);
  }
  function forecastGirth(kind, girth, hNow, hThen) {
    return girth * girthForHeight(kind, hThen) / girthForHeight(kind, hNow);
  }
  function fmtNum(v) { var t = String(Math.round(v * 10) / 10); return LANG === "en" ? t : t.replace(".", ","); }
  function numOrNull(v) { v = cleanNum(v); return v === null ? null : Number(v); }
  function cleanName(v) {
    return String(v || "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function visible(id) { var f = $(id); return !!f && !f.hidden; }

  // ------------------------------------------------------------------ styles
  var css = [
    ".gg-share{border-top:1px dashed var(--line);padding-top:14px;display:grid;gap:10px;grid-template-columns:minmax(0,1fr)}",
    ".gg-share .gg-hint{margin:0;color:var(--muted);font-size:.88rem}",
    ".gg-share label{display:grid;gap:4px;font-size:.88rem;color:var(--muted)}",
    ".gg-share input{font:inherit;padding:9px 12px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink);min-width:0}",
    ".gg-share .gg-contains{margin:0;font-size:.82rem;color:var(--muted)}",
    ".gg-share .gg-btns{display:flex;flex-wrap:wrap;gap:8px}",
    ".gg-share .gg-link{font-size:.8rem}",
    ".gg-share .gg-status{margin:0;font-size:.85rem;color:var(--accent);min-height:1.2em}",
    ".gg-ov-wrap{margin-top:8px;margin-bottom:18px}",
    ".gg-ov{border-top:6px solid var(--tape);background:linear-gradient(180deg,var(--p-butter),var(--surface) 160px);display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}",
    ".gg-ov h2{margin:0;font-family:var(--font-display);font-size:1.35rem;line-height:1.25}",
    ".gg-ov p{margin:0}",
    ".gg-ov .gg-period{display:grid;gap:2px;padding:10px 14px;border-radius:12px;background:var(--accent-soft);border-left:5px solid var(--accent)}",
    ".gg-ov .gg-period-label{font-size:.8rem;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}",
    ".gg-ov .gg-period strong{font-size:1.05rem}",
    ".gg-ov .gg-period-note{font-size:.85rem;color:var(--muted)}",
    ".gg-ov .gg-lead,.gg-ov .gg-small{color:var(--muted);font-size:.88rem}",
    ".gg-ov .gg-old{color:var(--warn);font-size:.9rem}",
    ".gg-ov .gg-brands{font-size:.9rem;padding:10px 12px;border-radius:12px;background:var(--surface);border:1px solid var(--line)}",
    ".gg-ov .gg-groups{display:grid;gap:14px 22px;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr))}",
    ".gg-ov h3{margin:0 0 6px;font-size:.95rem}",
    ".gg-ov ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}",
    ".gg-ov li{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--line)}",
    ".gg-ov li.gg-picked{font-weight:700}",
    ".gg-ov li small{display:block;color:var(--muted);font-weight:400;font-size:.78rem}",
    ".gg-ov li>span:first-child{min-width:0}",
    ".gg-ov .gg-sizes{flex:none;display:grid;justify-items:end;gap:2px;text-align:right}",
    ".gg-ov .gg-sizes .chip{white-space:nowrap}",
    ".gg-ov .gg-nogirth{margin:-2px 0 6px}",
    ".gg-share .gg-girthtip{color:var(--ink)}",
    ".gg-ov .gg-sizes .gg-or{color:var(--muted);font-size:.78rem;font-weight:400}",
    // Narrow phones: the name on top, the sizes below it in a wrapping row, so nothing is cut off at the edge.
    "@media (max-width: 520px){.gg-ov li{flex-direction:column;align-items:stretch;gap:4px}" +
      ".gg-ov .gg-sizes{display:flex;flex-wrap:wrap;justify-content:flex-start;text-align:left;gap:4px}" +
      ".gg-ov .gg-sizes .gg-or{flex-basis:100%}.gg-ov li small{display:inline;margin-left:6px}}",
    "@media (max-width: 360px){.gg-ov .gg-sizes .chip{white-space:normal}}",
    ".gg-ov select{font:inherit;padding:9px 12px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink);width:100%;min-width:0;text-overflow:ellipsis}",
    ".gg-ov .gg-detail{display:grid;gap:6px;padding:12px;border-radius:12px;background:var(--accent-soft)}",
    ".gg-ov .gg-detail ul{list-style:disc;padding-left:18px;gap:2px}",
    ".gg-ov .gg-detail li{display:list-item;border:0;padding:0;font-size:.85rem}",
    ".gg-ov .gg-actions{display:flex;flex-wrap:wrap;gap:8px}"
  ].join("\n");
  var style = el("style");
  style.textContent = css;
  document.head.appendChild(style);

  // ================================================================== sender: build the link
  var shareState = { open: false, name: "" };
  // One nickname for sharing and the e-mail reminders (reminder.js): read, set and follow it here.
  var nameListeners = [], nameInputs = [], refreshOpenBox = null;
  function setShareName(v, from) {
    shareState.name = String(v == null ? "" : v);
    nameInputs.forEach(function (inp) { if (inp !== from && inp.value !== shareState.name) inp.value = shareState.name; });
    if (refreshOpenBox) refreshOpenBox();
    nameListeners.forEach(function (fn) { fn(shareState.name); });
  }
  window.GearGrowShare = {
    getName: function () { return shareState.name; },
    setName: function (v) { setShareName(v, null); },
    onName: function (fn) { if (typeof fn === "function") nameListeners.push(fn); }
  };
  var userTouched = false;
  // Capture phase on the document: runs before the template's own listener on the form redraws the result.
  function markTouched(ev) { if (ev.isTrusted && form.contains(ev.target)) userTouched = true; }
  document.addEventListener("input", markTouched, true);
  document.addEventListener("change", markTouched, true);

  // The form's values as link parameters, plus the list of what they contain (for the notice).
  function collect() {
    var p = [], has = [];
    var birth = $("birth").value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return null;
    p.push(["gg", FORMAT], ["d", iso(today)], ["b", birth.slice(0, 7)]);
    has.push("birth");
    var sexEl = form.querySelector('input[name="sex"]:checked');
    var sex = sexEl ? sexEl.value : "unspecified";
    p.push(["s", sex === "female" ? "f" : sex === "male" ? "m" : "u"]);
    if (sex !== "unspecified") has.push("sex");
    [["h", "height", "height"], ["f", "foot", "foot"], ["hd", "head", "head"], ["w", "weight", "weight"],
      ["ch", "chest", "chest"], ["wa", "waist", "waist"]].forEach(function (k) {
      var v = cleanNum($(k[1]).value);
      if (v !== null) { p.push([k[0], v]); has.push(k[2]); }
    });
    if ((today - parseIsoDate(birth)) / DAY_MS >= 8 * 365.25) {
      var mo = cleanNum($("mother").value), fa = cleanNum($("father").value);
      if (mo !== null) p.push(["mo", mo]);
      if (fa !== null) p.push(["fa", fa]);
      if (mo !== null || fa !== null) has.push("parents");
      var ph = cleanNum($("prevHeight").value), pd = $("prevDate").value;
      if (ph !== null && parseIsoDate(pd)) { p.push(["ph", ph], ["pd", pd]); has.push("prev"); }
    }
    if (visible("preterm-field") && /^\d{2}$/.test($("preterm").value)) { p.push(["pw", $("preterm").value]); has.push("preterm"); }
    var t = $("target").value;
    if (t === "custom") t = $("month").value;
    if (t) p.push(["t", t]);
    if ($("item").value) p.push(["i", $("item").value]);
    var name = cleanName(shareState.name);
    if (name) { p.push(["n", name]); has.push("name"); }
    return { params: p, has: has, name: name };
  }

  function buildUrl(c) {
    return HOME + "#" + c.params.map(function (kv) { return kv[0] + "=" + encodeURIComponent(kv[1]); }).join("&");
  }

  function copyText(text, input, status) {
    var manual = function () {
      input.focus();
      input.select();
      status.textContent = S.copyManual;
      track("share_send", { method: "select" }, "select");
    };
    var done = function () { status.textContent = S.copied; track("share_send", { method: "copy" }, "copy"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, manual);
    else manual();
  }

  function shareBox() {
    var box = el("div", "gg-share");
    var toggle = el("button", "btn", S.shareBtn);
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", shareState.open ? "true" : "false");
    box.appendChild(toggle);
    var hint = el("p", "gg-hint", S.shareHint);
    box.appendChild(hint);

    var panel = el("div");
    panel.style.display = "grid";
    panel.style.gap = "10px";
    panel.hidden = !shareState.open;
    box.appendChild(panel);

    var label = el("label");
    label.appendChild(document.createTextNode(S.nameLabel));
    var nameIn = el("input");
    nameIn.type = "text";
    nameIn.maxLength = 40;
    nameIn.placeholder = S.namePh;
    nameIn.autocomplete = "off";
    nameIn.value = shareState.name;
    nameInputs = nameInputs.filter(function (inp) { return document.contains(inp); });
    nameInputs.push(nameIn);
    label.appendChild(nameIn);
    panel.appendChild(label);

    // The form shows only the measurement of the chosen thing (page.html, 31 Dec 2026). The overview has clothes and
    // shoes, so the other one can be filled in here; empty ones are left out of the link.
    [["height", S.askHeight, S.heightPh, 40, 210], ["foot", S.askFoot, S.footPh, 7, 33]].forEach(function (m) {
      var field = $(m[0]).closest(".field");
      if (!field || !field.hidden || $(m[0]).value || !window.GearGrowForm) return;
      var lab = el("label", "gg-missing", m[1]), inp = el("input");
      inp.type = "text"; inp.inputMode = "decimal"; inp.autocomplete = "off"; inp.placeholder = m[2];
      inp.addEventListener("input", function () {
        var v = cleanNum(inp.value), fine = v !== null && +v >= m[3] && +v <= m[4];
        inp.setAttribute("aria-invalid", inp.value && !fine ? "true" : "false");
        window.GearGrowForm.setMeasure(m[0], fine ? inp.value.trim() : "");
        status.textContent = "";
        refresh();
      });
      lab.appendChild(inp);
      panel.appendChild(lab);
    });

    var girthTip = el("p", "gg-contains gg-girthtip", S.girthTip);
    panel.appendChild(girthTip);
    var contains = el("p", "gg-contains");
    panel.appendChild(contains);

    var btns = el("div", "gg-btns");
    var shareBtn = null;
    if (navigator.share) {
      shareBtn = el("button", "btn", S.share);
      shareBtn.type = "button";
      btns.appendChild(shareBtn);
    }
    var copyBtn = el("button", "btn ghost", S.copy);
    copyBtn.type = "button";
    btns.appendChild(copyBtn);
    panel.appendChild(btns);

    var linkLabel = el("label", "gg-link");
    linkLabel.appendChild(document.createTextNode(S.linkLabel));
    var linkIn = el("input");
    linkIn.type = "text";
    linkIn.readOnly = true;
    linkLabel.appendChild(linkIn);
    panel.appendChild(linkLabel);

    var status = el("p", "gg-status");
    status.setAttribute("role", "status");
    panel.appendChild(status);

    var current = null;
    function refresh() {
      current = collect();
      if (!current) return;
      var names = current.has.map(function (k) { return S.fields[k]; });
      contains.textContent = S.contains + ": " + names.concat(S.periodField).join(", ") + ". " + S.containsEnd;
      girthTip.hidden = !visible("chest-field") || current.has.indexOf("chest") >= 0 || current.has.indexOf("waist") >= 0;
      linkIn.value = buildUrl(current);
    }
    refresh();

    toggle.addEventListener("click", function () {
      shareState.open = !shareState.open;
      panel.hidden = !shareState.open;
      toggle.setAttribute("aria-expanded", shareState.open ? "true" : "false");
      if (shareState.open) { refresh(); nameIn.focus(); track("share_open", { item: $("item").value }); }
    });
    nameIn.addEventListener("input", function () { setShareName(nameIn.value, nameIn); status.textContent = ""; refresh(); });
    refreshOpenBox = function () { if (!panel.hidden && document.contains(panel)) refresh(); };
    linkIn.addEventListener("focus", function () { linkIn.select(); });
    copyBtn.addEventListener("click", function () { refresh(); if (current) copyText(linkIn.value, linkIn, status); });
    if (shareBtn) shareBtn.addEventListener("click", function () {
      refresh();
      if (!current) return;
      var spec = "now";
      current.params.forEach(function (kv) { if (kv[0] === "t") spec = kv[1]; });
      var tg = targetDate(spec);
      var data = { title: current.name ? S.shareTitleName(current.name) : S.shareTitle, text: S.shareText(periodText(tg.spec, tg.date, true)), url: linkIn.value };
      var p = navigator.share(data);
      if (p && p.then) p.then(function () { track("share_send", { method: "native" }, "native"); }, function () {});
      if (p && p.catch) p.catch(function (err) {
        if (!err || err.name !== "AbortError") copyText(linkIn.value, linkIn, status);   // share refused: fall back to copying
      });
    });
    return box;
  }

  // The template redraws #result on every change; the box is added again after each redraw.
  // Not shown while the form still holds the example child, or while a value needs fixing.
  function placeShareBox() {
    if (result.querySelector(".gg-share")) return;
    if (!userTouched) return;
    if (result.querySelector(".error") || result.querySelector(".result-warn")) return;
    if (!result.querySelector(".size")) return;
    var box = shareBox();
    var disc = result.querySelector(".disclaimer");
    if (disc) result.insertBefore(box, disc); else result.appendChild(box);
  }
  new MutationObserver(placeShareBox).observe(result, { childList: true });

  // ================================================================== recipient: overview from the link
  function readLink() {
    var h = location.hash.slice(1);
    if (h.indexOf("gg=") < 0) return null;
    var q;
    try { q = new URLSearchParams(h); } catch (e) { return { broken: true }; }
    if (q.get("gg") !== FORMAT) return { broken: true };
    var bm = /^(\d{4})-(\d{2})$/.exec(q.get("b") || "");
    if (!bm || +bm[2] < 1 || +bm[2] > 12) return { broken: true };
    var measured = parseIsoDate(q.get("d"));
    if (!measured || measured > today) measured = today;
    var birth = new Date(Date.UTC(+bm[1], +bm[2] - 1, 15));
    if (birth > measured) birth = measured;
    var sex = { f: "female", m: "male", u: "unspecified" }[q.get("s")] || "unspecified";
    var child = {
      birth: birth, sex: sex,
      height: numOrNull(q.get("h")), foot: numOrNull(q.get("f")), head: numOrNull(q.get("hd")),
      weight: numOrNull(q.get("w")), chest: numOrNull(q.get("ch")), waist: numOrNull(q.get("wa")),
      birthWeek: /^\d{2}$/.test(q.get("pw") || "") ? parseInt(q.get("pw"), 10) : null,
      today: measured
    };
    var mo = numOrNull(q.get("mo")), fa = numOrNull(q.get("fa"));
    if (mo !== null) child.mother = mo;
    if (fa !== null) child.father = fa;
    var ph = numOrNull(q.get("ph")), pd = parseIsoDate(q.get("pd"));
    if (ph !== null && pd && pd < measured) { child.prevHeight = ph; child.prevDate = pd; }
    var t = q.get("t") || "now";
    if (!/^(now|next_(spring|summer|autumn|winter)|(until_)?\d{4}-\d{2})$/.test(t)) t = "now";
    var item = q.get("i");
    if (!item || !G.findItem(item, LANG)) item = null;
    return { child: child, target: t, item: item, name: cleanName(q.get("n")), measured: measured };
  }

  // The target counts from the day the recipient opens the link; the measurements from the day they were taken.
  function targetDate(spec) {
    var d, expired = false;
    try { d = G.resolveTarget(spec, today); } catch (e) { d = null; }
    if (!d || d < today) { d = G.resolveTarget("now", today); expired = spec !== "now"; spec = "now"; }
    return { iso: iso(d), date: d, spec: spec, expired: expired };
  }

  // The period in words: what "now", a season or a chosen month means, with its date.
  function periodText(spec, date, short) {
    var d = G.fmtDate(date, LANG), m = /^next_(\w+)$/.exec(spec);
    if (spec === "now") return short ? S.periodShortNow : S.periodNow(d);
    var u = /^until_\d{4}-(\d{2})$/.exec(spec); // the day after the season's end: March 1 ends the winter (1.8.0)
    if (u) { var season = [3, 6, 9, 12].indexOf(+u[1]); return short ? S.periodShortUntil(season, d) : S.periodUntil(season, d); }
    if (m && S.periodSeason[m[1]]) return short ? S.periodShortFrom(S.periodSeason[m[1]], d) : S.periodFrom(S.periodSeason[m[1]], d);
    return short ? S.periodShortFrom(S.periodMonthShort, d) : S.periodMonth(d);
  }

  function compute(link, itemId, target) {
    var child = {};
    Object.keys(link.child).forEach(function (k) { child[k] = link.child[k]; });   // the engine normalizes its input
    try { return G.recommend(child, itemId, target, { lang: LANG }); } catch (e) {
      if (e instanceof G.SizingError) return null;
      throw e;
    }
  }

  // As in the calculator: where brands number sizes differently (measure.leads), the measurement to look up in the
  // brand's size chart leads and the size number is only a guide. Standardized sizes (bike inches, ski length,
  // Mondopoint, head circumference, glove numbers) stay as they are.
  // Clothing: next to the height, the girth the engine sizes this item by: chest for tops, waist for bottoms, both for
  // one-piece items (only when the parent measured it). Items sized by their own series (kimono) use height only.
  function girthChips(r, child) {
    var it = r.item, m = r.measure, out = [];
    if (!GIRTH || !it || it.sizing !== "clothing" || (it.params && it.params.series) || !m || !child.height) return out;
    if (it.fit !== "bottom" && child.chest) out.push(S.chestChip(Math.round(forecastGirth("chest", child.chest, child.height, m.value))));
    if ((it.fit === "bottom" || it.fit === "full") && child.waist && m.value >= WAIST_FROM) {
      out.push(S.waistChip(Math.round(forecastGirth("waist", child.waist, child.height, m.value))));
    }
    return out;
  }
  function display(r, child) {
    var m = r.measure, alts = r.alternatives || [];
    if (m && m.leads && m.kind === "height") return { main: [S.heightChip(fmtNum(m.value), fmtNum(m.high))].concat(girthChips(r, child)), sub: S.typical(r.primary, alts) };
    if (m && m.leads && m.kind === "foot" && m.innerLength) return { main: [S.insoleChip(fmtNum(m.innerLength))], sub: S.typical(r.primary, alts) };
    return { main: [r.primary], sub: alts.length ? S.or + " " + alts.join(", ") : "" };
  }
  function sizesCell(r, child) {
    var d = display(r, child), cell = el("span", "gg-sizes");
    d.main.forEach(function (t) { cell.appendChild(el("span", "chip", t)); });
    if (d.sub) cell.appendChild(el("span", "gg-or", d.sub));
    return cell;
  }

  function row(r, picked, child) {
    var li = el("li", picked ? "gg-picked" : "");
    var name = el("span", null, r.item.name);
    if (picked) name.appendChild(el("small", null, S.ovPicked));
    li.appendChild(name);
    li.appendChild(sizesCell(r, child));
    return li;
  }

  function detail(r, child) {
    var box = el("div", "gg-detail");
    var head = el("div");
    head.style.display = "flex";
    head.style.justifyContent = "space-between";
    head.style.gap = "10px";
    head.appendChild(el("strong", null, r.item.name));
    head.appendChild(sizesCell(r, child));
    box.appendChild(head);
    var m = r.measure;
    if (m && m.instruction) box.appendChild(el("p", null, m.instruction));
    if (m && m.instructionDetail) box.appendChild(el("p", "gg-small", m.instructionDetail));
    if (m && m.summary) box.appendChild(el("p", "gg-small", m.summary));
    if (r.notes && r.notes.length) {
      var ul = el("ul");
      r.notes.forEach(function (n) { ul.appendChild(el("li", null, n)); });
      box.appendChild(ul);
    }
    return box;
  }

  var ovWrap = null;
  function closeOverview(toForm) {
    if (ovWrap) { ovWrap.parentNode.removeChild(ovWrap); ovWrap = null; }
    if (location.hash.indexOf("gg=") >= 0 && history.replaceState) history.replaceState(null, "", location.pathname + location.search);
    if (toForm) {
      var calc = $("kalkulacka") || form;
      calc.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(function () { try { $("birth").focus({ preventScroll: true }); } catch (e) { $("birth").focus(); } }, 400);
    }
  }

  function showOverview() {
    var link = readLink();
    if (ovWrap) { ovWrap.parentNode.removeChild(ovWrap); ovWrap = null; }
    if (!link) return;

    ovWrap = el("div", "wrap gg-ov-wrap");
    var ov = el("section", "panel gg-ov");
    ov.setAttribute("aria-live", "polite");
    ovWrap.appendChild(ov);

    var actions = el("div", "gg-actions");
    var own = el("button", "btn", S.own);
    own.type = "button";
    own.addEventListener("click", function () { track("share_own_child"); closeOverview(true); });
    actions.appendChild(own);

    if (link.broken) {
      track("share_view", { result: "broken" });
      ov.setAttribute("aria-label", S.broken);
      ov.appendChild(el("p", null, S.broken));
      ov.appendChild(actions);
      insertOverview();
      return;
    }

    var tgt = targetDate(link.target), target = /^until_/.test(tgt.spec) ? tgt.spec : tgt.iso;
    var shown = {}, groups = [], footMissing = false, heightMissing = false;
    var needsHeight = function (id) { var u = G.fieldsFor(id); return !!u && u.required.indexOf("height") >= 0; };
    var picked = link.item ? compute(link, link.item, target) : null;
    if (picked && picked.basis === "none") picked = null;
    if (picked) shown[link.item] = true;

    OVERVIEW.forEach(function (g) {
      var rows = [];
      g[1].forEach(function (id) {
        if (shown[id] || !G.findItem(id, LANG)) return;
        var it = G.findItem(id, LANG);
        if (it.sizing === "foot" && link.child.foot === null) { footMissing = true; return; }
        if (needsHeight(id) && link.child.height === null) { heightMissing = true; return; }
        var r = compute(link, id, target);
        if (!r || r.basis === "none" || !r.primary) return;
        shown[id] = true;
        rows.push(r);
      });
      if (rows.length) groups.push([g[0], rows]);
    });

    if (!picked && !groups.length) {
      ov.appendChild(el("p", null, S.broken));
      ov.appendChild(actions);
      insertOverview();
      return;
    }

    track("share_view", { result: "ok", period: tgt.expired ? "expired" : tgt.spec === "now" ? "now" : /^next_/.test(tgt.spec) ? "season" : /^until_/.test(tgt.spec) ? "until" : "month",
      girths: !!(link.child.chest || link.child.waist), days: Math.round((today - link.measured) / DAY_MS) });
    var title = link.name ? S.ovTitleName(link.name) : S.ovTitle;
    ov.setAttribute("aria-label", title);
    ov.appendChild(el("h2", null, title));
    var period = el("div", "gg-period");
    period.appendChild(el("span", "gg-period-label", S.periodLabel));
    period.appendChild(el("strong", null, periodText(tgt.spec, tgt.date, false)));
    if (tgt.expired) period.appendChild(el("span", "gg-period-note", S.periodExpired));
    period.appendChild(el("span", "gg-period-note", S.measuredOn(G.fmtDate(link.measured, LANG))));
    ov.appendChild(period);
    ov.appendChild(el("p", "gg-lead", S.ovLead));
    ov.appendChild(el("p", "gg-brands", S.brandsLead));
    if ((today - link.measured) / DAY_MS > 60) ov.appendChild(el("p", "gg-old", S.ovOld(G.fmtDate(link.measured, LANG))));

    if (picked) {
      var pl = el("ul");
      pl.appendChild(row(picked, true, link.child));
      ov.appendChild(pl);
    }
    var grid = el("div", "gg-groups");
    groups.forEach(function (g) {
      var col = el("div");
      col.appendChild(el("h3", null, S.groups[g[0]]));
      if (g[0] === "clothes" && !link.child.chest && !link.child.waist) col.appendChild(el("p", "gg-small gg-nogirth", S.noGirth));
      var ul = el("ul");
      g[1].forEach(function (r) { ul.appendChild(row(r, false, link.child)); });
      col.appendChild(ul);
      grid.appendChild(col);
    });
    ov.appendChild(grid);
    if (footMissing) ov.appendChild(el("p", "gg-small", S.noFoot));
    if (heightMissing) ov.appendChild(el("p", "gg-small", S.noHeight));

    // Any other item from the catalog, with the full result.
    var otherLabel = el("label");
    otherLabel.style.display = "grid";
    otherLabel.style.gap = "6px";
    otherLabel.appendChild(el("strong", null, S.other));
    var sel = el("select");
    var ph = el("option", null, S.otherPh);
    ph.value = "";
    sel.appendChild(ph);
    var byCat = {};
    G.catalog(LANG).forEach(function (it) {
      if (it.sizing === "none") return;
      (byCat[it.category] = byCat[it.category] || []).push(it);
    });
    Object.keys(byCat).forEach(function (cat) {
      var og = el("optgroup");
      og.label = cat;
      byCat[cat].forEach(function (it) { var o = el("option", null, it.name); o.value = it.id; og.appendChild(o); });
      sel.appendChild(og);
    });
    otherLabel.appendChild(sel);
    ov.appendChild(otherLabel);
    var otherOut = el("div");
    otherOut.setAttribute("aria-live", "polite");
    ov.appendChild(otherOut);
    sel.addEventListener("change", function () {
      otherOut.textContent = "";
      if (!sel.value) return;
      track("share_other_item", { item: sel.value }, sel.value);
      var it = G.findItem(sel.value, LANG);
      if (it && it.sizing === "foot" && link.child.foot === null) { otherOut.appendChild(el("p", "gg-small", S.noFoot)); return; }
      if (needsHeight(sel.value) && link.child.height === null) { otherOut.appendChild(el("p", "gg-small", S.noHeight)); return; }
      var r = compute(link, sel.value, target);
      otherOut.appendChild(r ? detail(r, link.child) : el("p", "gg-small", S.broken));
    });

    ov.appendChild(el("p", "gg-small", S.shopTip));
    ov.appendChild(actions);
    insertOverview();
  }

  function insertOverview() {
    var calc = $("kalkulacka");
    if (calc && calc.parentNode) calc.parentNode.insertBefore(ovWrap, calc);
    else form.parentNode.insertBefore(ovWrap, form);
    // The sticky header wraps to two lines on narrow phones: scroll below its real height.
    var header = document.querySelector("header.top");
    var h = header ? Math.ceil(header.getBoundingClientRect().height) : 0;
    ovWrap.style.scrollMarginTop = "calc(env(safe-area-inset-top, 0px) + " + (h + 12) + "px)";
    ovWrap.scrollIntoView({ block: "start" });
  }

  showOverview();
  window.addEventListener("hashchange", showOverview);
})();
