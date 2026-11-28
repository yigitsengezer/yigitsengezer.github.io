/*
 * Kavram ipuçları: metindeki .term öğelerinin üstüne gelince (ya da dokununca)
 * kısa bir açıklama kartı gösterir. data-term = başlık, data-def = açıklama.
 */
(function () {
  "use strict";

  const tip = document.createElement("div");
  tip.className = "tip";
  tip.setAttribute("role", "tooltip");
  tip.id = "term-tip";
  tip.innerHTML = '<span class="tip-t"></span><span class="tip-d"></span>';
  document.body.appendChild(tip);
  const tipT = tip.querySelector(".tip-t");
  const tipD = tip.querySelector(".tip-d");

  let current = null;
  let hideTimer = 0;

  function place(el) {
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const gap = 10, pad = 12;
    let left = r.left + r.width / 2 - tw / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - tw - pad));
    let top = r.top - th - gap;
    let below = false;
    if (top < pad) { top = r.bottom + gap; below = true; }
    tip.style.left = left + "px";
    tip.style.top = top + "px";
    tip.style.setProperty("--ax", (r.left + r.width / 2 - left) + "px");
    tip.classList.toggle("below", below);
  }

  function show(el) {
    clearTimeout(hideTimer);
    if (current && current !== el) current.removeAttribute("aria-describedby");
    current = el;
    tipT.textContent = el.dataset.term;
    tipD.textContent = el.dataset.def;
    el.setAttribute("aria-describedby", tip.id);
    tip.classList.remove("on");
    tip.style.visibility = "hidden";
    tip.style.display = "block";
    place(el);
    tip.style.visibility = "";
    requestAnimationFrame(() => tip.classList.add("on"));
  }

  function hide(delay = 80) {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      tip.classList.remove("on");
      if (current) current.removeAttribute("aria-describedby");
      current = null;
    }, delay);
  }

  const termOf = (t) => (t instanceof Element ? t.closest(".term") : null);

  document.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const el = termOf(e.target);
    if (el) show(el);
  });
  document.addEventListener("pointerout", (e) => {
    if (e.pointerType === "touch") return;
    const el = termOf(e.target);
    if (el && !el.contains(e.relatedTarget)) hide();
  });
  document.addEventListener("focusin", (e) => {
    const el = termOf(e.target);
    if (el) show(el);
  });
  document.addEventListener("focusout", (e) => {
    if (termOf(e.target)) hide();
  });
  // dokunmatik ekranda: dokun aç, tekrar dokun ya da dışarı dokun kapat
  document.addEventListener("click", (e) => {
    const el = termOf(e.target);
    if (el) {
      if (current === el && tip.classList.contains("on")) hide(0);
      else show(el);
    } else if (current) {
      hide(0);
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && current) hide(0); });
  window.addEventListener("scroll", () => { if (current) hide(0); }, { passive: true });
  window.addEventListener("resize", () => { if (current) hide(0); });

  // içerik değişince (yeni adım) açık kart yetim kalmasın
  new MutationObserver(() => {
    if (current && !document.body.contains(current)) hide(0);
  }).observe(document.body, { childList: true, subtree: true });
})();
