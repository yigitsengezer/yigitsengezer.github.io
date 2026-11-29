/*
 * AS-REP Roasting akış animasyonu (yapı kerberoast.js ile aynı)
 * Her adımın iki yüzü var:
 *   play()  -> adımı animasyonlu oynatır
 *   final() -> adımın bittiği hâli anında kurar
 * Bir adıma atlarken sahne sıfırlanır, önceki adımların final() hâlleri
 * uygulanır, sonra o adımın play()'i çalışır.
 */
(function () {
  "use strict";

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
    if (spec.icon) {
      el("use", { href: spec.icon, x: 856, y: 326, width: 46, height: 30 }, zoomBody);
    }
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

  function env(lockCls, parent) {
    const g = el("g", { class: "tkt" }, parent);
    el("use", { href: "#i-env", x: -41, y: -22, width: 88, height: 50 }, g);
    if (lockCls) el("use", { href: "#i-lock", x: 10, y: -2, width: 18, height: 20, class: lockCls }, g);
    return g;
  }

  const Z = [
    {
      title: "Durum",
      rows: [
        [["domain      ", "t-m"], "corp.local"],
        [["parola      ", "t-m"], "yok"],
        [["elde        ", "t-m"], "users.txt (kullanıcı adları)"],
        [["ağ erişimi  ", "t-m"], "DC01: 88/tcp"],
        [],
        [["hedef       ", "t-m"], "preauth'u kapalı hesap"],
      ],
    },
    {
      title: "AS-REQ · jdoe · DC01:88",
      hl: [[4]],
      rows: [
        [["AS-REQ     ", "t-bold"], "cname = jdoe"],
        ["           sname = krbtgt/CORP.LOCAL"],
        ["           padata yok", ["  ← timestamp yok", "t-b"]],
        [],
        [["KRB-ERROR  ", "t-bold"], ["KDC_ERR_PREAUTH_REQUIRED", "t-a"]],
        [["           jdoe preauth ister", "t-m"]],
      ],
    },
    {
      title: "DC01 · KDC",
      hl: [[2]],
      rows: [
        [["1  ", "t-m"], "svc_backup var mı?          ", ["✓", "t-ok"]],
        [["2  ", "t-m"], "preauth gerekli mi?"],
        [["   → hayır, DONT_REQ_PREAUTH", "t-a"]],
        [["3  ", "t-m"], "TGT       → ", ["krbtgt", "t-b"], " key'iyle"],
        [["4  ", "t-m"], "enc-part  → ", ["svc_backup", "t-a"], " key'iyle"],
        [["   RC4 ise key = svc_backup'ın NT hash'i", "t-m"]],
      ],
    },
    {
      title: "AS-REP · DC01:88",
      rows: [
        [["AS-REP", "t-bold"]],
        [["  ticket    ", "t-m"], "TGT  ", ["krbtgt key'iyle şifreli", "t-b"]],
        [["  enc-part  ", "t-m"], ["svc_backup key'iyle şifreli", "t-a"]],
        [["  kırılacak kısım bu", "t-m"]],
        [],
        [["DC'de: 4768 eventi, preauth türü 0", "t-m"]],
      ],
    },
    {
      title: "Offline · saldırgan makinesi",
      icon: "#i-gpu",
      hl: [[5, "ok"]],
      rows: [
        [["$krb5asrep$23$svc_backup@CORP.LOCAL:3f1c…", "t-a"]],
        [["$ ", "t-m"], "hashcat -m 18200 asreproast_hashes.txt rockyou.txt"],
        [], [], [], [], [],
      ],
    },
    {
      title: "Sonuç",
      hl: [[1, "ok"]],
      rows: [
        [["hesap      ", "t-m"], ["svc_backup", "t-a"]],
        [["parola     ", "t-m"], ["Backup2023!", "t-ok t-bold"]],
        [["memberOf   ", "t-m"], "FS Admins"],
        [["erişim     ", "t-m"], "FS01 · local admin"],
        [],
        [["Başlangıçta hiçbir parola yoktu.", "t-m"]],
      ],
    },
  ];

  const CANDS = [
    "123456", "password", "12345678", "qwerty", "iloveyou", "princess", "sunshine",
    "football", "monkey", "letmein", "dragon", "baseball", "shadow", "master",
    "superman", "trustno1", "Password1", "Welcome1", "Welcome123", "P@ssw0rd",
    "Corp2023!", "Corp2024!", "Backup123", "Backup2022", "Backup2022!",
    "Backup2023", "Backup2023!",
  ];
  const TOTAL = 31846520;
  const fmt = (n) => n.toLocaleString("tr-TR");

  function drawCands(r, k, found) {
    for (let j = 0; j < 4; j++) {
      const idx = k - 3 + j;
      const row = r[2 + j];
      if (idx < 0) { setRow(row, []); continue; }
      const c = CANDS[idx].padEnd(16);
      if (j === 3) {
        setRow(row, found ? [[c, "t-ok t-bold"], ["✓ eşleşti", "t-ok"]] : [c, ["×", "t-a"]]);
      } else {
        setRow(row, [[c, "t-m"], ["×", "t-m"]]);
      }
    }
  }

  /* ---------------- sahne ---------------- */

  const ATT = { x: 150, y: 196 };
  const DC = { x: 600, y: 196 };
  const FS = { x: 850, y: 196 };
  const REQ_START = { x: 200, y: 180 };
  const RES_START = { x: 556, y: 214 };
  const RES_END = { x: 200, y: 214 };
  const SLOT = { tgt: { x: 240, y: 409 }, enc: { x: 368, y: 409 } };
  const DC_TGT = { x: 556, y: 108 };
  const DC_ENV = { x: 648, y: 108 };
  const KEY_TARGET = { x: 662, y: 117 };

  const L = { req: $("lane-req"), res: $("lane-res") };
  const S = {
    att: $("n-att"), dc: $("n-dc"), fs: $("n-fs"), fsOk: $("fs-ok"),
    lanes: $("lanes"), laneLabel: $("lane-label"),
    lootUsers: $("loot-users"), lootTgt: $("loot-tgt"), lootEnc: $("loot-enc"),
    encLock: $("enc-lock"), encOpen: $("enc-lock-open"), encSub: $("enc-sub"),
    dcTgt: $("dc-tgt"), dcEnv: $("dc-env"), dcEnvLock: $("dc-env-lock"),
    arcG: $("arc-g"), arc: $("arc"), arcX: $("arc-x"), arcLabel: $("arc-label"),
  };

  const setLane = (txt) => { S.laneLabel.textContent = txt; };

  function reset() {
    fx.textContent = "";
    zoomBody.textContent = "";
    zoomTitle.textContent = "";
    [S.att, S.dc, S.fs, S.lanes, S.lootUsers, S.lootTgt, S.lootEnc,
      S.dcTgt, S.dcEnv, S.dcEnvLock, S.arcG, S.fsOk, S.encOpen, S.arcX].forEach((n) => op(n, 0));
    op(S.encLock, 1);
    S.fsOk.style.transform = "";
    S.encSub.textContent = "kilitli";
    S.encSub.setAttribute("class", "card-s");
    S.arc.setAttribute("class", "arc arc-ok");
    S.arc.style.strokeDasharray = "";
    S.arc.style.strokeDashoffset = "";
    S.arcLabel.textContent = "";
    S.arcLabel.setAttribute("class", "arc-label ok");
    setLane("");
  }

  const LOGIN = "svc_backup:Backup2023! ile FS01'e giriş";

  /* ---------------- adımlar ---------------- */

  const STEPS = [
    {
      short: "Başlangıç",
      title: "Başlangıç: elde yalnızca kullanıcı adları var",
      body: "Domain'e ağ erişimimiz var ama hiçbir hesabın parolasını bilmiyoruz. Elimizde yalnızca kullanıcı adlarından oluşan bir liste var. Bu liste şirketin e-posta formatından, LinkedIn'den ya da {{kerbrute|kerbrute}} ile çıkarılabilir. Amaç, listedeki hesaplardan preauth'u kapalı olanı bulup parolasını elde etmek.",
      final() {
        op(S.att, 1); op(S.dc, 1); op(S.fs, 0.35); op(S.lanes, 1); op(S.lootUsers, 1);
        setLane("");
        renderZoom(Z[0]);
      },
      async play() {
        const r = renderZoom(Z[0], true);
        await Promise.all([
          fade(S.att, 1, 500),
          later(150, () => fade(S.dc, 1, 500)),
          later(300, () => fade(S.fs, 0.35, 500)),
          later(450, () => fade(S.lanes, 1, 600)),
          later(600, () => fade(S.lootUsers, 1, 500)),
        ]);
        await reveal(r, 140);
      },
    },
    {
      short: "Normal hesap",
      title: "Normal bir hesap için AS-REQ",
      body: "{{kerberos|Kerberos}}'ta TGT almak için {{kdc|KDC}}'ye {{asreq|AS-REQ}} gönderilir. Normalde bu isteğe, kullanıcının parolasından türetilen {{key|key'le}} şifrelenmiş bir timestamp eklenir. Buna {{preauth|preauth}} denir. Parolayı bilmediğimiz için istek timestamp olmadan gönderilir. jdoe gibi normal bir hesap için KDC isteği reddeder ve <code>KDC_ERR_PREAUTH_REQUIRED</code> hatası döner.",
      final() {
        setLane("Kerberos · 88");
        renderZoom(Z[1]);
      },
      async play() {
        setLane("Kerberos · 88");
        const r = renderZoom(Z[1], true);
        reveal(r.slice(0, 3), 150);
        const p = pill("AS-REQ · jdoe");
        await alongPath(p, L.req, 1100);
        p.remove();
        ring(DC);
        const e = pill("PREAUTH_REQUIRED");
        e.classList.add("err");
        pos(e, RES_START.x, RES_START.y);
        op(e, 0);
        await fade(e, 1, 250);
        fade(r.hl[4], 1, 300);
        reveal(r.slice(4), 200);
        await alongPath(e, L.res, 1100);
        await fade(e, 0, 300);
        e.remove();
      },
    },
    {
      short: "KDC",
      title: "Preauth'u kapalı hesap",
      body: "Aynı istek <code>svc_backup</code> için gönderilir. Bu hesapta {{dontreq|DONT_REQ_PREAUTH}} bayrağı açık olduğu için KDC kanıt istemez ve cevabı hazırlar. Zafiyet bu adımda ortaya çıkar. Cevabın {{encpart|enc-part}} denen kısmı, svc_backup'ın parolasından türetilen key'le şifrelenir. KDC isteği kimin gönderdiğini bilmez; hesap adını bilen herkes bu cevabı alabilir.",
      final() {
        op(S.dcTgt, 1); op(S.dcEnv, 1); op(S.dcEnvLock, 1);
        setLane("Kerberos · 88");
        renderZoom(Z[2]);
      },
      async play() {
        setLane("Kerberos · 88");
        const r = renderZoom(Z[2], true);
        const p = pill("AS-REQ · svc_backup");
        await alongPath(p, L.req, 1100);
        p.remove();
        ring(DC);
        await fade(r[0], 1, 300); await wait(400);
        await fade(r[1], 1, 300); await wait(450);
        fade(r.hl[2], 1, 300);
        await fade(r[2], 1, 300); await wait(600);
        await fade(r[3], 1, 300);
        await fade(S.dcTgt, 1, 350);
        await wait(250);
        await fade(r[4], 1, 300);
        await fade(S.dcEnv, 1, 350);
        const k = keyShape("c-acc");
        const from = { x: 880, y: ROW_Y0 + 4 * ROW_H - 4 };
        await flyTo(k, from, KEY_TARGET, 1000, { lift: 90, s0: 1.3, s1: 0.8 });
        k.remove();
        await fade(S.dcEnvLock, 1, 200);
        ring(DC_ENV);
        await fade(r[5], 1, 300);
      },
    },
    {
      short: "AS-REP",
      title: "AS-REP alınır",
      body: "KDC cevabı {{asrep|AS-REP}} olarak gönderir. İçinde iki şifreli parça vardır: krbtgt key'iyle şifrelenmiş {{tgt|TGT}} ve svc_backup key'iyle şifrelenmiş enc-part. TGT'yi kullanmak için gereken session key'i enc-part'ın içindedir, yani enc-part açılmadan TGT işe yaramaz. Kırılacak veri enc-part'tır. DC'de preauth türü 0 olan bir {{4768|4768}} eventi kalır.",
      final() {
        op(S.dcTgt, 0); op(S.dcEnv, 0);
        op(S.lootTgt, 1); op(S.lootEnc, 1);
        setLane("Kerberos · 88");
        renderZoom(Z[3]);
      },
      async play() {
        setLane("Kerberos · 88");
        const r = renderZoom(Z[3], true);
        op(S.dcTgt, 0); op(S.dcEnv, 0);
        const t = ticket("c-krb");
        const v = env("c-acc");
        pos(t, DC_TGT.x, DC_TGT.y, 0.75);
        pos(v, DC_ENV.x, DC_ENV.y, 0.75);
        await Promise.all([
          flyTo(t, DC_TGT, RES_START, 550, { s0: 0.75, s1: 0.75, lift: 0 }),
          flyTo(v, DC_ENV, RES_START, 550, { s0: 0.75, s1: 0.75, lift: 0 }),
        ]);
        reveal(r.slice(0, 4), 180);
        await Promise.all([
          alongPath(t, L.res, 1200, 0.75),
          later(260, () => alongPath(v, L.res, 1200, 0.75)),
        ]);
        await Promise.all([
          flyTo(t, RES_END, SLOT.tgt, 700, { s0: 0.75, s1: 1, lift: 30 }),
          flyTo(v, RES_END, SLOT.enc, 800, { s0: 0.75, s1: 1, lift: 40 }),
        ]);
        op(S.lootTgt, 1); op(S.lootEnc, 1);
        t.remove(); v.remove();
        await reveal(r.slice(5), 200);
      },
    },
    {
      short: "Kırma",
      title: "Offline kırma",
      body: "enc-part, {{hashcat|hashcat}}'in okuyabileceği formata çevrilir (<code>$krb5asrep$23$...</code>). Wordlist'teki her aday için bir key üretilir ve enc-part bu key'le çözülmeye çalışılır. Çözülürse aday parola doğrudur. Denemeler saldırganın kendi makinesinde yapıldığı için hesap kilitlenmez ve DC'ye yeni bir kayıt düşmez.",
      copy: true,
      tech: "hashcat -m 18200 asreproast_hashes.txt /usr/share/wordlists/rockyou.txt",
      final() {
        setLane("");
        const r = renderZoom(Z[4]);
        drawCands(r, CANDS.length - 1, true);
        setRow(r[6], [["denenen  ", "t-m"], fmt(TOTAL)]);
        op(S.encLock, 0); op(S.encOpen, 1);
        S.encSub.textContent = "Backup2023!";
        S.encSub.setAttribute("class", "card-s t-ok t-bold");
      },
      async play() {
        setLane("");
        const r = renderZoom(Z[4], true);
        const v = env("c-acc");
        pos(v, SLOT.enc.x, SLOT.enc.y, 1);
        await flyTo(v, SLOT.enc, { x: 640, y: 372 }, 800, { s0: 1, s1: 0.5, lift: 50, o0: 1, o1: 0 });
        v.remove();
        await fade(r[0], 1, 300);
        await fade(r[1], 1, 300);
        for (let i = 2; i <= 6; i++) op(r[i], 1);
        const N = CANDS.length;
        await tween(4000, (p) => {
          const k = Math.floor(p * (N - 1));
          drawCands(r, k, false);
          setRow(r[6], [["denenen  ", "t-m"], fmt(Math.round(TOTAL * p))]);
        }, ease.outQ);
        drawCands(r, N - 1, true);
        fade(r.hl[5], 1, 300);
        await wait(350);
        await Promise.all([fade(S.encLock, 0, 300), fade(S.encOpen, 1, 300)]);
        S.encSub.textContent = "Backup2023!";
        S.encSub.setAttribute("class", "card-s t-ok t-bold");
      },
    },
    {
      short: "Sonuç",
      title: "Sonuç",
      body: "svc_backup hesabının parolası bulundu ve bu hesapla FS01'e admin olarak bağlanıldı. Hiçbir credential olmadan başlayan test artık geçerli bir domain hesabıyla devam eder. Bu hesapla Kerberoasting gibi credential gerektiren saldırılar da yapılabilir.",
      final() {
        setLane("");
        op(S.fs, 1);
        op(S.arcG, 1);
        S.arcLabel.textContent = LOGIN;
        op(S.fsOk, 1);
        renderZoom(Z[5]);
      },
      async play() {
        setLane("");
        const r = renderZoom(Z[5], true);
        fade(S.fs, 1, 600);
        op(S.arcG, 1);
        const len = S.arc.getTotalLength();
        S.arc.style.strokeDasharray = len;
        S.arc.style.strokeDashoffset = len;
        S.arcLabel.textContent = LOGIN;
        op(S.arcLabel, 0);
        fade(S.arcLabel, 1, 500);
        const k = keyShape("c-acc");
        await tween(1300, (p) => {
          S.arc.style.strokeDashoffset = len * (1 - p);
          const pt = S.arc.getPointAtLength(len * p);
          pos(k, pt.x, pt.y);
        });
        k.remove();
        S.arc.style.strokeDasharray = "";
        S.arc.style.strokeDashoffset = "";
        ring(FS, "ok");
        await pop(S.fsOk);
        await reveal(r, 140);
      },
    },
  ];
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
    capTech.parentElement.classList.toggle("is-cmd", !!s.copy);
    S.arcLabel.style.opacity = "";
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

  // Adımlar sadece kullanıcı ilerletince değişir; her adım kendi animasyonunu bir kez oynatır.
  async function goTo(i, animate = !RM, fromUser = true) {
    if (fromUser) touched = true;
    cancelAll();
    cur = i;
    stepDone = false;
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
})();
