/* Ana sayfa: notlardaki tekniklerin birbirine bağlandığı saldırı yolları */
(function () {
  "use strict";
  const svg = document.getElementById("ha");
  if (!svg) return;
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.append(n);
    return n;
  };

  const N = {
    jdoe: { x: 60, y: 122, icon: "ha-user", name: "jdoe" },
    svc: { x: 240, y: 42, icon: "ha-user", name: "svc_sql" },
    ca: { x: 240, y: 122, icon: "ha-ca", name: "CA01" },
    srv: { x: 240, y: 202, icon: "ha-srv", name: "SRV01" },
    tgt: { x: 420, y: 42, icon: "ha-srv", name: "SQL01" },
    dc: { x: 420, y: 162, icon: "ha-dc", name: "DC01" },
  };
  const LANES = [["jdoe", "svc"], ["jdoe", "ca"], ["jdoe", "srv"], ["svc", "tgt"], ["ca", "dc"], ["srv", "dc"]];

  const PATHS = [
    {
      names: { svc: "svc_sql", tgt: "SQL01" },
      steps: [
        ["jdoe", "svc", "Kerberoasting", "kerberoasting", "impacket-GetUserSPNs -request corp.local/jdoe"],
        ["svc", "tgt", "Silver Ticket", "silver-ticket", "impacket-ticketer -spn MSSQLSvc/sql01 Administrator"],
      ],
      end: "SQL01'de sysadmin",
    },
    {
      steps: [
        ["jdoe", "ca", "ESC1", "esc1", "certipy req -template CorpVPN -upn administrator"],
        ["ca", "dc", "DCSync", "dcsync", "impacket-secretsdump -just-dc administrator@dc01"],
      ],
      end: "domain'deki tüm hash'ler alındı",
    },
    {
      steps: [
        ["jdoe", "srv", "NTLM Relay", "ntlm-relay-ldap", "impacket-ntlmrelayx -t ldaps://dc01 --delegate-access"],
        ["srv", "dc", "Unconstrained", "unconstrained-delegation", "Unconstrained Delegation", "Rubeus.exe monitor /interval:5 /filteruser:DC01$"],
      ],
      end: "DC01$ TGT'si alındı",
    },
    {
      names: { svc: "svc_web", tgt: "FS01" },
      steps: [
        ["jdoe", "svc", "Kerberoasting", "kerberoasting", "impacket-GetUserSPNs -request corp.local/jdoe"],
        ["svc", "tgt", "Constrained", "constrained-delegation", "Constrained Delegation", "impacket-getST -spn cifs/fs01 -impersonate Administrator"],
      ],
      end: "FS01'de Administrator",
    },
  ];

  const G = { lanes: svg.querySelector("#ha-lanes"), edges: svg.querySelector("#ha-edges"), nodes: svg.querySelector("#ha-nodes"), pills: svg.querySelector("#ha-pills") };
  const term = svg.querySelector("#ha-term");

  /* düğümler */
  for (const id in N) {
    const n = N[id];
    const g = el("g", { class: "ha-node", transform: `translate(${n.x} ${n.y})` }, G.nodes);
    el("circle", { class: "ha-halo", r: 25 }, g);
    el("use", { href: "#" + n.icon, x: -21, y: -22, width: 42, height: 42 }, g);
    n.label = el("text", { class: "ha-name", y: 40 }, g);
    n.label.textContent = n.name;
    n.g = g;
  }
  N.jdoe.g.classList.add("start");

  /* iki düğüm arasındaki çizgi (halkaların dışından) */
  function seg(a, b) {
    const A = N[a], B = N[b];
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
    const ux = dx / d, uy = dy / d, r = 30;
    return { x1: A.x + ux * r, y1: A.y + uy * r, x2: B.x - ux * r, y2: B.y - uy * r, len: d - 2 * r };
  }
  LANES.forEach(([a, b]) => { const s = seg(a, b); el("line", { class: "ha-lane", x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 }, G.lanes); });

  function setTerm(cmd, res) {
    term.textContent = "";
    const m = el("tspan", { class: "ha-m" }, term);
    m.textContent = res ? "→ " : "$ ";
    const t = el("tspan", res ? { class: "ha-ok" } : {}, term);
    t.textContent = cmd;
  }

  function pill(s, label, slug, full) {
    const a = el("a", { class: "ha-pill", href: `ad/${slug}/index.html`, "aria-label": full }, G.pills);
    el("title", {}, a).textContent = full;
    const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2;
    const g = el("g", { transform: `translate(${mx} ${my})` }, a);
    const w = label.length * 6.1 + 18;
    el("rect", { x: -w / 2, y: -10, width: w, height: 20, rx: 10 }, g);
    const t = el("text", { y: 3.8 }, g);
    t.textContent = label;
    return a;
  }

  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  let gen = 0;
  const sleep = (ms, my) => new Promise((res, rej) => setTimeout(() => (my === gen ? res() : rej()), ms));
  function tween(ms, fn, my) {
    return new Promise((res, rej) => {
      const t0 = performance.now();
      const tick = (now) => {
        if (my !== gen) return rej();
        const k = Math.min(1, (now - t0) / ms);
        fn(ease(k));
        k < 1 ? requestAnimationFrame(tick) : res();
      };
      requestAnimationFrame(tick);
    });
  }

  function clear() {
    G.edges.textContent = "";
    G.pills.textContent = "";
    for (const id in N) N[id].g.classList.remove("own");
  }

  function setNames(p) {
    for (const id in N) N[id].label.textContent = (p.names && p.names[id]) || N[id].name;
  }

  /* hareketsiz: yolun bitmiş hâli */
  function still(p) {
    clear();
    setNames(p);
    p.steps.forEach((st) => {
      const [a, b, label, slug] = st;
      const s = seg(a, b);
      el("line", { class: "ha-edge", x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 }, G.edges);
      pill(s, label, slug, st.length > 5 ? st[4] : label);
      N[b].g.classList.add("own");
    });
    setTerm(p.end, true);
  }

  async function play(p, my) {
    clear();
    setNames(p);
    svg.style.opacity = "";
    for (const st of p.steps) {
      const [a, b, label, slug] = st, cmd = st[st.length - 1];
      setTerm(cmd);
      const s = seg(a, b);
      const line = el("line", { class: "ha-edge", x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, "stroke-dasharray": s.len, "stroke-dashoffset": s.len }, G.edges);
      const dot = el("circle", { class: "ha-pkt", r: 4, cx: s.x1, cy: s.y1 }, G.edges);
      await sleep(500, my);
      await tween(1100, (k) => {
        line.setAttribute("stroke-dashoffset", s.len * (1 - k));
        dot.setAttribute("cx", s.x1 + (s.x2 - s.x1) * k);
        dot.setAttribute("cy", s.y1 + (s.y2 - s.y1) * k);
      }, my);
      dot.remove();
      N[b].g.classList.add("own");
      const pl = pill(s, label, slug, st.length > 5 ? st[4] : label);
      await tween(260, (k) => { pl.style.opacity = k; }, my);
      await sleep(1300, my);
    }
    setTerm(p.end, true);
    await sleep(2600, my);
    await tween(400, (k) => { G.edges.style.opacity = G.pills.style.opacity = 1 - k; }, my);
    clear();
    G.edges.style.opacity = G.pills.style.opacity = "";
  }

  let i = 0, running = false, visible = true;
  async function loop() {
    if (running) return;
    running = true;
    const my = ++gen;
    try {
      while (true) {
        await play(PATHS[i], my);
        i = (i + 1) % PATHS.length;
      }
    } catch (e) { /* durduruldu */ }
    running = false;
  }
  function stop() { gen++; running = false; still(PATHS[i]); }

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  function update() {
    if (reduce.matches || !visible || document.hidden) stop();
    else loop();
  }
  /* görünmüyorsa ya da sekme arkadaysa dur, dönünce aynı yoldan baştan başla */
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((es) => { visible = es[0].isIntersecting; update(); }).observe(svg);
  }
  document.addEventListener("visibilitychange", update);
  if (reduce.addEventListener) reduce.addEventListener("change", update);
  still(PATHS[0]);
  update();
})();
