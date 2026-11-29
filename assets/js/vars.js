/* Komutlardaki örnek değerleri (corp.local, jdoe, 10.0.0.10 …) kullanıcının girdiği değerlerle değiştirir.
   Yalnızca sayfanın komutlarında geçen alanlar gösterilir; boş alan örnek değerle kalır.
   Ortak alanlar bütün sayfalarda, sayfaya özel alanlar yalnızca o sayfada geçerlidir.
   Parola, hash ve key'ler yalnızca sessionStorage'da tutulur. */
(function () {
  "use strict";

  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const NAME = (d) => "(?<![A-Za-z0-9])" + esc(d) + "(?![A-Za-z0-9])";
  const IP = (d) => "(?<![\\d.])" + esc(d) + "(?![\\d])";

  /* alan tanımı: k anahtar, l etiket, d örnek değer,
     re desen (yoksa d'nin kendisi), host: büyük/küçük harfi örnekteki gibi uyarla,
     secret: sessionStorage'da tut */
  const F = (k, l, d, o = {}) => Object.assign({ k, l, d }, o);
  const hash = (k, l, d) => F(k, l, d, { secret: true, ci: true });

  const COMMON = [
    F("domain", "Domain", "corp.local", { re: "DC=corp,DC=local|corp\\.local", ci: true }),
    F("dcip", "DC IP", "10.0.0.10", { re: IP("10.0.0.10") }),
    F("dc", "DC adı", "dc01", { re: NAME("dc01"), ci: true, host: true }),
    F("user", "Kullanıcı", "jdoe", { re: NAME("jdoe"), ci: true }),
    F("pass", "Parola", "Winter2025!", { secret: true }),
    F("attip", "Saldırgan IP", "10.0.0.99", { re: IP("10.0.0.99") }),
    F("domsid", "Domain SID", "S-1-5-21-1004336348-1177238915-682003330"),
    hash("admhash", "Administrator NT hash", "b4d9c2e17a3f8065d1e9a4c7f02b6e38"),
  ];

  const host = (k, l, d) => F(k, l, d, { re: NAME(d), ci: true, host: true });
  const name = (k, l, d) => F(k, l, d, { re: NAME(d), ci: true });
  const secretText = (k, l, d) => F(k, l, d, { secret: true });
  /* SPN: bütün olarak değişir; boşsa içindeki host/domain yine değişir.
     alt: SPN'den türeyen diğer yazımlar [desen, (m, v) => yeni] */
  const spn = (k, l, d, alt = []) => F(k, l, d, {
    re: [esc(d)].concat(alt.map((a) => a[0])).join("|"), ci: true, whole: true,
    fmt(m, v) {
      for (const [re, fn] of alt) if (new RegExp("^(?:" + re + ")$", "i").test(m)) return fn(m, v);
      return v;
    },
  });
  const svc = (v) => v.split("/")[0];
  const tgt = (v) => v.split("/").slice(1).join("/");

  const PAGE = {
    kerberoasting: [name("tuser", "Hedef hesap", "svc_sql")],
    asreproasting: [name("tuser", "Hedef hesap", "svc_backup")],
    "silver-ticket": [
      name("svc", "Servis hesabı", "svc_sql"),
      secretText("svcpass", "Servis parolası", "Summer2024!"),
      hash("svchash", "Servis NT hash", "72f0eefcc213ea8f350773b831cf2c9c"),
      host("host", "Hedef sunucu", "sql01"),
      spn("spn", "SPN", "MSSQLSvc/sql01.corp.local:1433", [
        ["/target:sql01\\.corp\\.local:1433 /service:MSSQLSvc", (m, v) => "/target:" + tgt(v) + " /service:" + svc(v)],
      ]),
    ],
    "golden-ticket": [
      hash("krbhash", "krbtgt NT hash", "7c1e9f04b2a85d3e6f19c0a7d4b3e821"),
      hash("krbaes", "krbtgt AES256 key", "9d4f1b7c2e8a60d35f1c9e4b7a2d08f6c3e1b95a7d4f20c8e6b1a93d5f7c2e04"),
    ],
    "unconstrained-delegation": [
      host("host", "Delegation sunucusu", "srv01"),
      F("hostip", "Sunucu IP", "10.0.0.21", { re: IP("10.0.0.21") }),
      hash("hosthash", "Sunucu NT hash", "3f9a1c2e7b4d58e0a6c1f2d39b7e4a05"),
      host("attname", "Saldırgan DNS adı", "attacker"),
    ],
    "constrained-delegation": [
      name("svc", "Servis hesabı", "svc_web"),
      secretText("svcpass", "Servis parolası", "Web2024!"),
      hash("svchash", "Servis NT hash", "a3b7f0c1d9e24f6b8c5a1e0d7f3b9c42"),
      host("host", "Hedef sunucu", "fs01"),
      spn("spn", "Delegation SPN", "cifs/fs01.corp.local", [
        ["cifs_fs01\\.corp\\.local", (m, v) => v.replace("/", "_")],
      ]),
    ],
    rbcd: [
      host("host", "Hedef sunucu", "fs01"),
      host("comp", "Eklenecek computer", "EVIL01"),
      secretText("comppass", "Computer parolası", "Evil2025!"),
      hash("comphash", "Computer NT hash", "6c2e8f1a4b9d07e3c5f18a2d4e7b0c93"),
    ],
    "shadow-credentials": [host("host", "Hedef sunucu", "fs01")],
    esc1: [
      host("cahost", "CA sunucusu", "ca01"),
      F("caname", "CA adı", "CORP-CA"),
      F("tpl", "Template", "CorpVPN"),
    ],
    esc8: [
      host("cahost", "CA sunucusu", "ca01"),
      hash("dchash", "DC NT hash", "3c9e1b7f0a2d48e6c5f19b3a7d2e40c8"),
    ],
    "ntlm-relay-ldap": [
      host("host", "Hedef sunucu", "srv01"),
      F("hostip", "Sunucu IP", "10.0.0.21", { re: IP("10.0.0.21") }),
      F("subnet", "Ağ", "10.0.0.0/24", { re: IP("10.0.0.0/24") }),
      host("comp", "Eklenen computer", "KXPLQWEM"),
      secretText("comppass", "Computer parolası", "k2Lm9xQ4vR7pT8wZ"),
      hash("comphash", "Computer NT hash", "5b7e2c9a1f3d48b6e0c2a7f9d1b4e863"),
      host("attname", "Saldırgan DNS adı", "attacker"),
    ],
  };

  const slug = (location.pathname.match(/\/ad\/([^/]+)\//) || [])[1] || "";
  const pageFields = (PAGE[slug] || []).map((f) => Object.assign({}, f, { key: slug + "." + f.k }));
  const commonFields = COMMON.map((f) => Object.assign({}, f, { key: f.k }));
  /* uzun örnekler önce denensin (ör. DC=corp,DC=local, corp.local'dan önce) */
  const ALL = commonFields.concat(pageFields).map((f) => {
    const src = f.re || esc(f.d);
    return Object.assign(f, { src, test: new RegExp(src, f.ci ? "i" : ""), full: new RegExp("^(?:" + src + ")$", f.ci ? "i" : "") });
  });

  const KEY = "hn-vars";
  let V = {};
  function load() {
    try { V = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { V = {}; }
    ALL.forEach((f) => { if (f.secret) delete V[f.key]; });
    try { Object.assign(V, JSON.parse(sessionStorage.getItem(KEY) || "{}") || {}); } catch (e) {}
  }
  function save() {
    const pub = {}, sec = {};
    ALL.forEach((f) => { if (V[f.key]) (f.secret ? sec : pub)[f.key] = V[f.key]; });
    /* bu sayfada olmayan alanları koru */
    let oldPub = {}, oldSec = {};
    try { oldPub = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
    try { oldSec = JSON.parse(sessionStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
    ALL.forEach((f) => { delete oldPub[f.key]; delete oldSec[f.key]; });
    try { localStorage.setItem(KEY, JSON.stringify(Object.assign(oldPub, pub))); } catch (e) {}
    try { sessionStorage.setItem(KEY, JSON.stringify(Object.assign(oldSec, sec))); } catch (e) {}
  }
  const val = (f) => (V[f.key] || "").trim();

  let RE = null, INNER = null;
  let active = [];

  /* boş SPN'in içindeki parçaları diğer alanlarla değiştirir */
  function inner(m) {
    if (!INNER) return null;
    let changed = false;
    const r = m.replace(INNER, (x) => { const y = map(x, true); if (y == null) return x; changed = true; return y; });
    return changed ? r : null;
  }

  function map(m, noWhole) {
    for (const f of active) {
      if (noWhole && f.whole) continue;
      if (!f.full.test(m)) continue;
      const v = val(f);
      if (f.whole) return v ? f.fmt(m, v) : inner(m);
      if (!v) return null;
      if (f.k === "domain") {
        if (m.toLowerCase().startsWith("dc=")) return v.split(".").filter(Boolean).map((x) => "DC=" + x).join(",");
        return m === m.toUpperCase() ? v.toUpperCase() : v;
      }
      if (f.host) return m === m.toUpperCase() ? v.toUpperCase() : v.toLowerCase();
      return v;
    }
    return null;
  }

  const sub = (s) => (RE ? s.replace(RE, (m) => { const r = map(m); return r == null ? m : r; }) : s);

  const orig = new Map();
  function renderCode(code) {
    if (!orig.has(code)) orig.set(code, code.innerHTML);
    code.innerHTML = orig.get(code);
    if (!RE) return;
    const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((n) => {
      const t = n.nodeValue;
      RE.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0, m, changed = false;
      while ((m = RE.exec(t))) {
        const r = map(m[0]);
        if (r == null) continue;
        changed = true;
        frag.append(t.slice(last, m.index));
        const s = document.createElement("span");
        s.className = "v";
        s.textContent = r;
        frag.append(s);
        last = m.index + m[0].length;
      }
      if (!changed) return;
      frag.append(t.slice(last));
      n.replaceWith(frag);
    });
  }

  const bound = new Set();
  function bind(el, raw) {
    el.dataset.raw = raw;
    el.textContent = sub(raw);
    bound.add(el);
  }

  function renderAll() {
    document.querySelectorAll(".code code").forEach(renderCode);
    bound.forEach((el) => { el.textContent = sub(el.dataset.raw || ""); });
  }

  function grid(fields, inputs) {
    const g = document.createElement("div");
    g.className = "vars-grid";
    fields.forEach((f) => {
      const lab = document.createElement("label");
      const sp = document.createElement("span");
      sp.textContent = f.l;
      const inp = document.createElement("input");
      inp.type = "text";
      inp.placeholder = f.d;
      inp.value = V[f.key] || "";
      inp.autocomplete = "off";
      inp.spellcheck = false;
      inp.setAttribute("autocapitalize", "off");
      inp.addEventListener("input", () => {
        V[f.key] = inp.value;
        save();
        renderAll();
      });
      lab.append(sp, inp);
      g.append(lab);
      inputs.push(inp);
    });
    return g;
  }

  function panel() {
    const tabs = document.querySelector("#komutlar ~ [data-tabs]");
    if (!tabs) return;
    const text = Array.from(document.querySelectorAll(".code code")).map((c) => c.textContent).join("\n");
    active = ALL.filter((f) => f.test.test(text));
    if (!active.length) return;
    /* uzun desenler önce */
    const srcs = (list) => list.map((f) => f.src).sort((a, b) => b.length - a.length).join("|");
    RE = new RegExp(srcs(active), "gi");
    const rest = active.filter((f) => !f.whole);
    if (rest.length) INNER = new RegExp(srcs(rest), "gi");

    const box = document.createElement("div");
    box.className = "vars";
    const head = document.createElement("div");
    head.className = "vars-h";
    const title = document.createElement("span");
    title.textContent = "Kendi değerlerin";
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "vars-reset";
    reset.textContent = "Temizle";
    head.append(title, reset);
    box.append(head);

    const inputs = [];
    const common = active.filter((f) => !f.key.includes("."));
    const own = active.filter((f) => f.key.includes("."));
    if (common.length) box.append(grid(common, inputs));
    if (own.length) {
      const sh = document.createElement("div");
      sh.className = "vars-sub";
      sh.textContent = "Bu sayfaya özel";
      box.append(sh, grid(own, inputs));
    }

    reset.addEventListener("click", () => {
      active.forEach((f) => { delete V[f.key]; });
      inputs.forEach((i) => { i.value = ""; });
      save();
      renderAll();
    });

    const note = document.createElement("p");
    note.className = "vars-note";
    note.textContent = "Komutlar bu değerlerle yazılır, boş alanlar örnek değerle kalır. Değerler yalnızca bu tarayıcıda tutulur; parola, hash ve key'ler sekme kapanınca silinir.";
    box.append(note);
    tabs.before(box);
  }

  load();
  window.hnVars = { sub, bind };
  panel();
  renderAll();
})();
