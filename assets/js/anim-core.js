/*
 * Ortak akış animasyonu motoru.
 * Sayfa betiği KAnim(setup) çağırır; setup yardımcıları (h) alır ve
 * { reset, steps } döner. Her adımın iki yüzü var:
 *   play()  -> adımı animasyonlu oynatır
 *   final() -> adımın bittiği hâli anında kurar
 * Bir adıma atlarken sahne sıfırlanır, önceki adımların final() hâlleri
 * uygulanır, sonra o adımın play()'i çalışır.
 */
(function () {
  "use strict";

  window.KAnim = function (setup) {
    const root = document.getElementById("kr-anim");
    if (!root) return;

    const NS = "http://www.w3.org/2000/svg";
    const $ = (id) => document.getElementById(id);
    const fx = $("fx");
    const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* ---------------- saat ve tween ---------------- */

    const clock = { t: 0, last: performance.now() };
    const tasks = new Set();
    let gen = 0;

    function frame(now) {
      const dt = Math.min(64, now - clock.last);
      clock.last = now;
      clock.t += dt;
      for (const fn of Array.from(tasks)) fn(clock.t);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    function cancelAll() {
      gen++;
      tasks.clear();
    }

    const ease = {
      lin: (p) => p,
      io: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
      out: (p) => 1 - Math.pow(1 - p, 3),
      outQ: (p) => 1 - Math.pow(1 - p, 2.2),
      back: (p) => {
        const c1 = 1.70158, c3 = c1 + 1;
        return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
      },
    };

    function tween(dur, fn, e = ease.io) {
      const g = gen;
      return new Promise((resolve) => {
        const start = clock.t;
        const task = (t) => {
          if (g !== gen) { tasks.delete(task); return; }
          const p = dur <= 0 ? 1 : Math.min(1, (t - start) / dur);
          fn(e(p), p);
          if (p >= 1) { tasks.delete(task); resolve(); }
        };
        tasks.add(task);
        task(clock.t);
      });
    }

    const wait = (ms) => tween(ms, () => {}, ease.lin);
    const later = (ms, fn) => wait(ms).then(fn);

    /* ---------------- svg yardımcıları ---------------- */

    function el(tag, attrs, parent, text) {
      const n = document.createElementNS(NS, tag);
      if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
      if (text != null) n.textContent = text;
      (parent === undefined ? fx : parent)?.appendChild(n);
      return n;
    }

    const op = (n, v) => { n.style.opacity = v; };
    const getOp = (n) => parseFloat(n.style.opacity !== "" ? n.style.opacity : getComputedStyle(n).opacity);
    const pos = (g, x, y, s = 1) => g.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${s})`);

    function fade(n, to, dur = 400) {
      const from = getOp(n);
      return tween(dur, (p) => op(n, from + (to - from) * p));
    }

    function alongPath(g, path, dur, s = 1, e = ease.io) {
      const len = path.getTotalLength();
      return tween(dur, (p) => {
        const pt = path.getPointAtLength(len * p);
        pos(g, pt.x, pt.y, s);
      }, e);
    }

    function flyTo(g, a, b, dur, o = {}) {
      const { s0 = 1, s1 = 1, lift = 40, o0 = null, o1 = null } = o;
      return tween(dur, (p) => {
        const x = a.x + (b.x - a.x) * p;
        const y = a.y + (b.y - a.y) * p - lift * 4 * p * (1 - p);
        pos(g, x, y, s0 + (s1 - s0) * p);
        if (o0 != null) op(g, o0 + (o1 - o0) * p);
      });
    }

    function pop(n, dur = 480) {
      return tween(dur, (p, raw) => {
        n.style.transform = `scale(${0.3 + 0.7 * p})`;
        op(n, Math.min(1, raw * 2.5));
      }, ease.back);
    }

    function ring(at, cls = "") {
      const c = el("circle", { cx: at.x, cy: at.y, r: 38, class: "ring " + cls });
      return tween(750, (p) => {
        c.setAttribute("r", 38 + 30 * p);
        op(c, 0.9 * (1 - p));
      }, ease.out).then(() => c.remove());
    }

    function pill(label, parent) {
      const g = el("g", { class: "pkt" }, parent);
      const w = label.length * 6.9 + 24;
      el("rect", { x: -w / 2, y: -12, width: w, height: 24, rx: 12, class: "pkt-bg" }, g);
      el("text", { y: 4, class: "pkt-t" }, g, label);
      return g;
    }

    function ticket(lockCls, parent) {
      const g = el("g", { class: "tkt" }, parent);
      el("use", { href: "#i-ticket", x: -41, y: -22, width: 88, height: 50 }, g);
      if (lockCls) el("use", { href: "#i-lock", x: 2, y: -10, width: 18, height: 20, class: lockCls }, g);
      return g;
    }

    function keyShape(cls) {
      const g = el("g");
      el("use", { href: "#i-key", x: -15, y: -8, width: 30, height: 16, class: cls }, g);
      return g;
    }

    /* ---------------- yakın plan paneli ---------------- */

    const zoomBody = $("zoom-body");
    const zoomTitle = $("zoom-title");
    const ROW_Y0 = 374, ROW_H = 24;

    function setRow(t, segs) {
      t.textContent = "";
      for (const seg of segs) {
        const [s, c] = Array.isArray(seg) ? seg : [seg, ""];
        el("tspan", c ? { class: c } : null, t, s);
      }
    }

    // spec.rows: her satır bir segment dizisi; segment "metin" ya da ["metin", "sınıf"]
    function renderZoom(spec, hidden = false) {
      zoomBody.textContent = "";
      zoomTitle.textContent = spec.title;
      const hl = {};
      (spec.hl || []).forEach(([i, cls]) => {
        hl[i] = el("rect", {
          x: 482, y: ROW_Y0 + i * ROW_H - 16, width: 430, height: 23, rx: 4,
          class: "zhl " + (cls || ""),
        }, zoomBody);
        if (hidden) op(hl[i], 0);
      });
      const rows = spec.rows.map((row, i) => {
        const t = el("text", { x: 490, y: ROW_Y0 + i * ROW_H, class: "zr" }, zoomBody);
        t.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
        setRow(t, row);
        if (hidden) op(t, 0);
        return t;
      });
      rows.hl = hl;
      return rows;
    }

    async function reveal(rows, gap = 130, dur = 300) {
      for (const r of rows) {
        fade(r, 1, dur);
        await wait(gap);
      }
      await wait(Math.max(0, dur - gap));
    }

    function clearStage() {
      fx.textContent = "";
      zoomBody.textContent = "";
      zoomTitle.textContent = "";
    }

    // bir yay boyunca çizgi çizer, ucunda bir şekil taşır
    async function drawArc(path, carrier, dur = 1300) {
      const len = path.getTotalLength();
      path.style.strokeDasharray = len;
      path.style.strokeDashoffset = len;
      await tween(dur, (p) => {
        path.style.strokeDashoffset = len * (1 - p);
        if (carrier) {
          const pt = path.getPointAtLength(len * p);
          pos(carrier, pt.x, pt.y);
        }
      });
      path.style.strokeDasharray = "";
      path.style.strokeDashoffset = "";
    }

    const h = {
      $, el, op, pos, fade, alongPath, flyTo, pop, ring, pill, ticket, keyShape,
      renderZoom, reveal, setRow, wait, later, tween, ease, drawArc,
      ROW_Y0, ROW_H,
    };

    const { reset, steps: STEPS } = setup(h);
    const LAST = STEPS.length - 1;

    /* ---------------- akış kontrolü ---------------- */

    const cap = $("kr-cap"), capN = $("cap-n"), capT = $("cap-title"), capB = $("cap-body"), capTech = $("cap-tech");
    const stepList = $("kr-steps");
    const prevBtn = root.querySelector('[data-act="prev"]');
    const nextBtn = root.querySelector('[data-act="next"]');

    const stepBtns = STEPS.map((s, i) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = `<span class="dot">${i + 1}</span><span class="lbl">${s.short}</span>`;
      b.setAttribute("aria-label", `Adım ${i + 1}: ${s.short}`);
      b.addEventListener("click", () => goTo(i));
      li.appendChild(b);
      stepList.appendChild(li);
      return b;
    });

    let cur = 0, stepDone = false, touched = false;

    function renderCaption(i) {
      const s = STEPS[i];
      capN.textContent = `Adım ${i + 1} / ${STEPS.length}`;
      capT.textContent = s.title;
      capB.innerHTML = window.KD.terms(s.body);
      if (window.hnVars) window.hnVars.bind(capTech, s.tech || ""); else capTech.textContent = s.tech || "";
      capTech.parentElement.hidden = !s.tech;
      capTech.parentElement.classList.toggle("is-cmd", !!s.tech);
      cap.classList.remove("in");
      void cap.offsetWidth;
      cap.classList.add("in");
    }

    function ui() {
      prevBtn.disabled = cur === 0;
      nextBtn.disabled = cur === LAST;
      stepBtns.forEach((b, k) => {
        b.classList.toggle("done", k < cur || (k === cur && stepDone));
        b.classList.toggle("current", k === cur);
        b.parentElement.classList.toggle("reached", k <= cur);
        if (k === cur) b.setAttribute("aria-current", "step");
        else b.removeAttribute("aria-current");
      });
    }

    async function goTo(i, animate = !RM, fromUser = true) {
      if (fromUser) touched = true;
      cancelAll();
      cur = i;
      stepDone = false;
      clearStage();
      reset();
      for (let k = 0; k < i; k++) STEPS[k].final();
      renderCaption(i);
      ui();
      const g = gen;
      if (animate) await STEPS[i].play();
      else STEPS[i].final();
      if (g !== gen) return;
      stepDone = true;
      ui();
    }

    const copyBtn = $("cap-copy");
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(capTech.textContent);
        copyBtn.classList.add("done");
        setTimeout(() => copyBtn.classList.remove("done"), 1400);
      } catch (e) { /* pano izni yoksa sessiz geç */ }
    });

    const next = () => { if (cur < LAST) goTo(cur + 1); };
    const prev = () => { if (cur > 0) goTo(cur - 1); };

    prevBtn.addEventListener("click", prev);
    nextBtn.addEventListener("click", next);
    root.querySelector('[data-act="replay"]').addEventListener("click", () => goTo(cur));

    root.addEventListener("keydown", (e) => {
      if (e.target.closest("button") && (e.key === " " || e.key === "Enter")) return;
      if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
    });

    // ilk açılış: statik başlangıç karesi, görünür olunca ilk adımın animasyonu bir kez oynar
    goTo(0, false, false);
    if (!RM && "IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((en) => en.isIntersecting)) {
          io.disconnect();
          if (!touched) goTo(0, !RM, false);
        }
      }, { threshold: 0.45 });
      io.observe(root);
    }
  };
})();
