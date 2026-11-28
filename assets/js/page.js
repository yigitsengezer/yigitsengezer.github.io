/* Sayfa bileşenleri: kod blokları, sekmeler, içindekiler. */
(function () {
  "use strict";

  const COPY_SVG = '<svg class="i-copy" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><rect x="5" y="5" width="8.5" height="8.5" rx="1.6"/><path d="M11 5V3.6A1.6 1.6 0 0 0 9.4 2H3.6A1.6 1.6 0 0 0 2 3.6v5.8A1.6 1.6 0 0 0 3.6 11H5"/></svg><svg class="i-ok" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3 3 7-7"/></svg>';

  /* ---------- kod blokları: dil etiketi + kopyala ---------- */
  document.querySelectorAll(".code").forEach((block) => {
    const head = document.createElement("div");
    head.className = "code-h";
    const lang = document.createElement("span");
    lang.textContent = block.dataset.lang || "";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy";
    btn.setAttribute("aria-label", "Kopyala");
    btn.title = "Kopyala";
    btn.innerHTML = COPY_SVG;
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(block.querySelector("code").textContent);
        btn.classList.add("done");
        setTimeout(() => btn.classList.remove("done"), 1400);
      } catch (e) { /* pano izni yoksa sessiz geç */ }
    });
    head.append(lang, btn);
    block.prepend(head);
  });

  /* ---------- sekmeler ---------- */
  document.querySelectorAll("[data-tabs]").forEach((wrap) => {
    const tabs = Array.from(wrap.querySelectorAll('[role="tab"]'));
    const select = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute("aria-selected", on);
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      });
      if (focus) tab.focus();
      try { localStorage.setItem("os-tab", tab.id); } catch (e) {}
    };
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => select(t));
      t.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          const d = e.key === "ArrowRight" ? 1 : -1;
          select(tabs[(i + d + tabs.length) % tabs.length], true);
        }
      });
    });
    try {
      const saved = document.getElementById(localStorage.getItem("os-tab"));
      if (saved && tabs.includes(saved)) select(saved);
    } catch (e) {}
  });

  /* ---------- içindekiler: görünen bölümü işaretle ---------- */
  const links = Array.from(document.querySelectorAll(".toc a"));
  if (links.length && "IntersectionObserver" in window) {
    const heads = links.map((a) => document.getElementById(a.getAttribute("href").slice(1))).filter(Boolean);
    const mark = (id) => links.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + id));
    const update = () => {
      let cur = heads[0];
      for (const h of heads) if (h.getBoundingClientRect().top < 140) cur = h;
      mark(cur.id);
    };
    window.addEventListener("scroll", update, { passive: true });
    update();
  }
})();
