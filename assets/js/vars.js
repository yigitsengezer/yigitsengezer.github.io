/* Komutlardaki örnek değerleri (corp.local, jdoe, 10.0.0.10 …) kullanıcının girdiği değerlerle değiştirir.
   Boş bırakılan alan örnek değerle kalır. Parola yalnızca sessionStorage'da tutulur. */
(function () {
  "use strict";

  /* t: alanın sayfadaki komutlarda geçip geçmediğini bulan desen */
  const FIELDS = [
    { k: "domain", l: "Domain", d: "corp.local", t: /corp\.local|DC=corp,DC=local/i },
    { k: "dcip", l: "DC IP", d: "10.0.0.10", t: /10\.0\.0\.10(?!\d)/ },
    { k: "dc", l: "DC adı", d: "dc01", t: /\bdc01\b/i },
    { k: "user", l: "Kullanıcı", d: "jdoe", t: /\bjdoe\b/i },
    { k: "pass", l: "Parola", d: "Winter2025!", t: /Winter2025!/i },
    { k: "attip", l: "Saldırgan IP", d: "10.0.0.99", t: /10\.0\.0\.99(?!\d)/ },
  ];
  const KEY = "hn-vars";
  let V = {};

  function load() {
    try { V = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { V = {}; }
    delete V.pass;
    try { const p = sessionStorage.getItem(KEY + "-pass"); if (p) V.pass = p; } catch (e) {}
  }
  function save() {
    const o = Object.assign({}, V); delete o.pass;
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
    try { V.pass ? sessionStorage.setItem(KEY + "-pass", V.pass) : sessionStorage.removeItem(KEY + "-pass"); } catch (e) {}
  }
  const val = (k) => (V[k] || "").trim();

  const RE = /DC=corp,DC=local|corp\.local|10\.0\.0\.10(?!\d)|10\.0\.0\.99(?!\d)|\bdc01\b|\bjdoe\b|Winter2025!/gi;

  /* eşleşen örnek değerin yerine geçecek metin; değer girilmemişse null */
  function map(m) {
    const lo = m.toLowerCase();
    let v;
    if (lo.startsWith("dc=")) {
      v = val("domain");
      return v ? v.split(".").filter(Boolean).map((x) => "DC=" + x).join(",") : null;
    }
    if (lo === "corp.local") {
      v = val("domain");
      return v ? (m === m.toUpperCase() ? v.toUpperCase() : v) : null;
    }
    if (lo === "10.0.0.10") return val("dcip") || null;
    if (lo === "10.0.0.99") return val("attip") || null;
    if (lo === "dc01") {
      v = val("dc");
      return v ? (m === "DC01" ? v.toUpperCase() : v.toLowerCase()) : null;
    }
    if (lo === "jdoe") return val("user") || null;
    if (lo === "winter2025!") return val("pass") || null;
    return null;
  }

  const sub = (s) => s.replace(RE, (m) => { const r = map(m); return r == null ? m : r; });

  /* kod bloklarında değişen değerleri vurgulayarak yaz */
  const orig = new Map();
  function renderCode(code) {
    if (!orig.has(code)) orig.set(code, code.innerHTML);
    code.innerHTML = orig.get(code);
    const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((n) => {
      const t = n.nodeValue;
      RE.lastIndex = 0;
      if (!RE.test(t)) return;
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

  /* animasyondaki komut satırları gibi düz metinler */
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

  function panel() {
    const tabs = document.querySelector("#komutlar ~ [data-tabs]");
    if (!tabs) return;
    const text = Array.from(document.querySelectorAll(".code code")).map((c) => c.textContent).join("\n");
    const used = FIELDS.filter((f) => f.t.test(text));
    if (!used.length) return;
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

    const grid = document.createElement("div");
    grid.className = "vars-grid";
    const inputs = used.map((f) => {
      const lab = document.createElement("label");
      const sp = document.createElement("span");
      sp.textContent = f.l;
      const inp = document.createElement("input");
      inp.type = "text";
      inp.placeholder = f.d;
      inp.value = V[f.k] || "";
      inp.autocomplete = "off";
      inp.spellcheck = false;
      inp.setAttribute("autocapitalize", "off");
      inp.addEventListener("input", () => {
        V[f.k] = inp.value;
        save();
        renderAll();
      });
      lab.append(sp, inp);
      grid.append(lab);
      return inp;
    });
    reset.addEventListener("click", () => {
      V = {};
      inputs.forEach((i) => { i.value = ""; });
      save();
      renderAll();
    });

    const note = document.createElement("p");
    note.className = "vars-note";
    note.textContent = "Komutlar bu değerlerle yazılır, boş alanlar örnek değerle kalır. Değerler yalnızca bu tarayıcıda tutulur; parola sekme kapanınca silinir.";
    box.append(head, grid, note);
    tabs.before(box);
  }

  load();
  window.hnVars = { sub, bind };
  panel();
  renderAll();
})();
