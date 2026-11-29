/*
 * Kerberoasting akış animasyonu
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

  const Z = [
    {
      title: "Durum",
      rows: [
        [["domain      ", "t-m"], "corp.local"],
        [["kullanıcı   ", "t-m"], "jdoe"],
        [["gruplar     ", "t-m"], "Domain Users"],
        [["ağ erişimi  ", "t-m"], "DC01: 88/tcp, 389/tcp"],
        [],
        [["hedef       ", "t-m"], "SPN'li kullanıcı hesapları"],
      ],
    },
    {
      title: "LDAP sorgusu · DC01:389",
      hl: [[4]],
      rows: [
        [["filtre  ", "t-m"], "(&(samAccountType=805306368)", ["  ← kullanıcı hesabı", "t-b"]],
        ["        (servicePrincipalName=*))", ["     ← SPN'i dolu olan", "t-b"]],
        [],
        [["sAMAccountName  servicePrincipalName", "t-m"]],
        [["svc_sql         MSSQLSvc/sql01.corp.local:1433", "t-a"]],
        ["svc_web         HTTP/intranet.corp.local"],
        [["krbtgt          kadmin/changepw   → atla", "t-m"]],
      ],
    },
    {
      title: "AS-REQ / AS-REP · DC01:88",
      rows: [
        [["AS-REQ  ", "t-bold"], "cname = jdoe"],
        ["        sname = krbtgt/CORP.LOCAL"],
        [["        pre-auth: jdoe key'iyle timestamp", "t-m"]],
        [],
        [["AS-REP  ", "t-bold"], "TGT  ", ["→ krbtgt key'iyle şifreli", "t-b"]],
        [["        session key'i → jdoe key'iyle", "t-m"]],
      ],
    },
    {
      title: "TGS-REQ · DC01:88",
      rows: [
        [["TGS-REQ", "t-bold"]],
        [["  ap-req  ", "t-m"], "TGT ", ["(krbtgt kilitli, olduğu gibi)", "t-b"]],
        [["  sname   ", "t-m"], ["MSSQLSvc/sql01.corp.local:1433", "t-a"]],
        [["  etype   ", "t-m"], "23 (RC4-HMAC)"],
        [],
        [["Gereken tek bilgi SPN.", "t-m"]],
      ],
    },
    {
      title: "DC01 · KDC",
      hl: [[3]],
      rows: [
        [["1  ", "t-m"], "TGT çözülür (krbtgt)    ", ["✓", "t-ok"]],
        [["2  ", "t-m"], "SPN kimin?  ", ["svc_sql", "t-a t-bold"]],
        [["3  ", "t-m"], "jdoe bu servise erişebilir mi?"],
        [["   → kontrol edilmez", "t-a"]],
        [["4  ", "t-m"], "ticket ", ["svc_sql", "t-a"], " key'iyle şifrelenir"],
        [["   RC4 ise key = svc_sql'in NT hash'i", "t-m"]],
      ],
    },
    {
      title: "TGS-REP · DC01:88",
      rows: [
        [["TGS-REP", "t-bold"]],
        [["  ticket.enc-part  ", "t-m"], ["svc_sql key'iyle şifreli", "t-a"]],
        [["  kırılacak kısım bu", "t-m"]],
        [],
        ["SQL01'e AP-REQ gönderilmez."],
        [["DC'de: 4769 eventi", "t-m"]],
      ],
    },
    {
      title: "Offline · saldırgan makinesi",
      icon: "#i-gpu",
      hl: [[5, "ok"]],
      rows: [
        [["$krb5tgs$23$*svc_sql$CORP.LOCAL$MSSQLSvc/sql…", "t-a"]],
        [["$ ", "t-m"], "hashcat -m 13100 kerberoast_hashes.txt rockyou.txt"],
        [], [], [], [], [],
      ],
    },
    {
      title: "Sonuç",
      hl: [[1, "ok"]],
      rows: [
        [["hesap      ", "t-m"], ["svc_sql", "t-a"]],
        [["parola     ", "t-m"], ["Summer2024!", "t-ok t-bold"]],
        [["memberOf   ", "t-m"], "SQL Admins"],
        [["erişim     ", "t-m"], "SQL01 · sysadmin"],
        [],
        [["Lockout ve failed logon oluşmadı.", "t-m"]],
      ],
    },
  ];

  const CANDS = [
    "123456", "password", "12345678", "qwerty", "iloveyou", "princess", "sunshine",
    "football", "monkey", "letmein", "dragon", "baseball", "shadow", "master",
    "superman", "trustno1", "Password1", "Welcome1", "Welcome123", "P@ssw0rd",
    "Corp2023!", "Corp2024!", "Sql2019!", "Spring2024", "Spring2024!",
    "Summer2023", "Summer2023!", "Summer2024", "Summer2024!",
  ];
  const TOTAL = 48213907;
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
  const SQL = { x: 850, y: 196 };
  const REQ_START = { x: 200, y: 180 };
  const RES_START = { x: 556, y: 214 };
  const RES_END = { x: 200, y: 214 };
  const SLOT = { spn: { x: 112, y: 410 }, tgt: { x: 240, y: 409 }, tgs: { x: 368, y: 409 } };
  const DC_TICKET = { x: 600, y: 108 };
  const KEY_TARGET = { x: 608, y: 108 };

  const L = { req: $("lane-req"), res: $("lane-res") };
  const S = {
    att: $("n-att"), dc: $("n-dc"), sql: $("n-sql"), sqlOk: $("sql-ok"),
    lanes: $("lanes"), laneLabel: $("lane-label"),
    lootSpn: $("loot-spn"), lootTgt: $("loot-tgt"), lootTgs: $("loot-tgs"),
    tgsLock: $("tgs-lock"), tgsOpen: $("tgs-lock-open"), tgsSub: $("tgs-sub"),
    dcTicket: $("dc-ticket"), dcTicketLock: $("dc-ticket-lock"),
    arcG: $("arc-g"), arc: $("arc"), arcX: $("arc-x"), arcLabel: $("arc-label"),
  };
  const ARC_TEXT = S.arcLabel.textContent;

  const setLane = (txt) => { S.laneLabel.textContent = txt; };

  function reset() {
    fx.textContent = "";
    zoomBody.textContent = "";
    zoomTitle.textContent = "";
    [S.att, S.dc, S.sql, S.lanes, S.lootSpn, S.lootTgt, S.lootTgs,
      S.dcTicket, S.dcTicketLock, S.arcG, S.sqlOk, S.tgsOpen].forEach((n) => op(n, 0));
    op(S.tgsLock, 1);
    op(S.arcX, 1);
    S.arcX.style.transform = "";
    S.sqlOk.style.transform = "";
    S.tgsSub.textContent = "kilitli";
    S.tgsSub.setAttribute("class", "card-s");
    S.arc.setAttribute("class", "arc");
    S.arc.style.strokeDasharray = "";
    S.arc.style.strokeDashoffset = "";
    S.arcLabel.textContent = ARC_TEXT;
    S.arcLabel.setAttribute("class", "arc-label");
    setLane("");
  }

  /* ---------------- adımlar ---------------- */

  const STEPS = [
    {
      short: "Başlangıç",
      title: "Başlangıç: düşük yetkili domain kullanıcısı",
      body: "Bir şirketin {{ad|Active Directory}} ortamındayız ve elimizde domain'deki sıradan bir kullanıcının parolası var: <code>jdoe</code>. Bu hesap phishing, password spray ya da bir dosya paylaşımında unutulmuş bir script üzerinden ele geçirilmiş olabilir. Admin değildir, özel bir yetkisi de yoktur, ama Kerberoasting için bu kadarı yeterli. Amaç, bu hesapla bir {{svcacc|service account'unun}} parolasını elde etmek.",
      final() {
        op(S.att, 1); op(S.dc, 1); op(S.sql, 0.35); op(S.lanes, 1);
        setLane("");
        renderZoom(Z[0]);
      },
      async play() {
        const r = renderZoom(Z[0], true);
        await Promise.all([
          fade(S.att, 1, 500),
          later(150, () => fade(S.dc, 1, 500)),
          later(300, () => fade(S.sql, 0.35, 500)),
          later(450, () => fade(S.lanes, 1, 600)),
        ]);
        await reveal(r, 140);
      },
    },
    {
      short: "SPN keşfi",
      title: "SPN'li kullanıcı hesaplarını listele",
      body: "İlk iş, hangi kullanıcı hesaplarının üzerinde {{spn|SPN}} tanımlı olduğunu bulmak. Bunun için {{dc|DC}}'ye bir {{ldap|LDAP}} sorgusu gönderilir. Filtre iki koşuldan oluşur: {{samtype|samAccountType=805306368}} yalnızca kullanıcı hesaplarını, <code>servicePrincipalName=*</code> ise SPN alanı dolu olanları seçer. Bu bilgiyi domain'deki her kullanıcı okuyabilir. Sorgu <code>svc_sql</code> ve <code>svc_web</code> hesaplarını döndürür. {{krbtgt|krbtgt}} de listede çıkar ama parolası rastgele üretildiği için kırılamaz, bu yüzden atlanır.",
      copy: true,
      tech: "(&(samAccountType=805306368)(servicePrincipalName=*))",
      final() {
        op(S.lootSpn, 1);
        setLane("LDAP · 389");
        renderZoom(Z[1]);
      },
      async play() {
        setLane("LDAP · 389");
        const r = renderZoom(Z[1], true);
        await reveal(r.slice(0, 2), 150);
        const p = pill("LDAP search");
        await alongPath(p, L.req, 1100);
        p.remove();
        ring(DC);
        await reveal(r.slice(3), 220);
        fade(r.hl[4], 1, 400);
        const q = pill("2 hesap");
        await alongPath(q, L.res, 1000);
        await flyTo(q, RES_END, SLOT.spn, 650, { s1: 0.6, lift: 30, o0: 1, o1: 0 });
        q.remove();
        await fade(S.lootSpn, 1, 350);
      },
    },
    {
      short: "TGT",
      title: "TGT al (AS-REQ)",
      body: "{{kerberos|Kerberos}}'ta bir servise erişmeden önce {{kdc|KDC}}'ye kimlik kanıtlanır ve bir giriş ticket'ı alınır. jdoe'nun parolasından türetilen {{key|key'le}} bir {{asreq|AS-REQ}} gönderilir. KDC parolayı doğrular ve AS-REP cevabının içinde bir {{tgt|TGT}} döndürür. TGT, krbtgt hesabının key'iyle şifrelendiği için içeriği okunamaz. Okumaya gerek de yok; bir sonraki istekte olduğu gibi KDC'ye geri gönderilir.",
      final() {
        op(S.lootTgt, 1);
        setLane("Kerberos · 88");
        renderZoom(Z[2]);
      },
      async play() {
        setLane("Kerberos · 88");
        const r = renderZoom(Z[2], true);
        reveal(r.slice(0, 3), 150);
        const p = pill("AS-REQ");
        await alongPath(p, L.req, 1000);
        p.remove();
        ring(DC);
        const t = ticket("c-krb");
        pos(t, RES_START.x, RES_START.y, 0.75);
        op(t, 0);
        await fade(t, 1, 250);
        reveal(r.slice(4), 200);
        await alongPath(t, L.res, 1100, 0.75);
        await flyTo(t, RES_END, SLOT.tgt, 700, { s0: 0.75, s1: 1, lift: 30 });
        op(S.lootTgt, 1);
        t.remove();
      },
    },
    {
      short: "TGS-REQ",
      title: "Service ticket iste (TGS-REQ)",
      body: "Sıra, TGT ile SQL servisi için bir {{st|service ticket}} istemeye gelir. Bu isteğe {{tgsreq|TGS-REQ}} denir ve içinde TGT ile birlikte servisin adı, yani 2. adımda bulunan SPN yer alır: <code>MSSQLSvc/sql01.corp.local:1433</code>. Encryption type olarak {{rc4|RC4}} istenir. Hesap RC4'ü hâlâ kabul ediyorsa dönen ticket, {{aes|AES}} ile şifrelenmiş bir ticket'a göre çok daha hızlı kırılır.",
      final() {
        setLane("Kerberos · 88");
        renderZoom(Z[3]);
      },
      async play() {
        setLane("Kerberos · 88");
        const r = renderZoom(Z[3], true);
        const t = ticket("c-krb");
        pos(t, SLOT.tgt.x, SLOT.tgt.y, 1);
        await flyTo(t, SLOT.tgt, REQ_START, 700, { s0: 1, s1: 0.75, lift: 30 });
        reveal(r.slice(0, 2), 150);
        const g = el("g");
        pos(g, REQ_START.x, REQ_START.y);
        g.appendChild(t);
        pos(t, 0, 0, 0.75);
        const pl = pill("MSSQLSvc/sql01", g);
        pos(pl, 0, -34);
        op(pl, 0);
        await fade(pl, 1, 300);
        reveal(r.slice(2), 200);
        await alongPath(g, L.req, 1300);
        ring(DC);
        await fade(g, 0, 250);
        g.remove();
      },
    },
    {
      short: "KDC",
      title: "KDC ticket'ı svc_sql'in key'iyle şifreler",
      body: "Zafiyet bu adımda ortaya çıkar. KDC, istenen SPN'in <code>svc_sql</code> hesabına ait olduğunu bulur ve service ticket'ını bu hesabın parolasından türetilen key'le şifreler. Amaç, SQL servisinin ticket'ı kendi parolasıyla açıp doğrulayabilmesidir. RC4 kullanıldığında bu key doğrudan hesabın {{nthash|NT hash}}'idir. KDC, jdoe'nun SQL servisine erişim yetkisi olup olmadığını kontrol etmez; bu karar servise aittir ve servis bunu ticket'taki {{pac|PAC}} bilgisine bakarak verir. Sonuç olarak geçerli bir TGT'si olan her kullanıcı, herhangi bir service account'unun parolasıyla şifrelenmiş bir ticket alabilir.",
      final() {
        op(S.dcTicket, 1); op(S.dcTicketLock, 1);
        setLane("Kerberos · 88");
        renderZoom(Z[4]);
      },
      async play() {
        setLane("Kerberos · 88");
        const r = renderZoom(Z[4], true);
        ring(DC);
        await fade(r[0], 1, 300); await wait(450);
        await fade(r[1], 1, 300); await wait(450);
        await fade(r[2], 1, 300); await wait(500);
        fade(r.hl[3], 1, 300);
        await fade(r[3], 1, 300); await wait(650);
        await fade(r[4], 1, 300);
        await fade(S.dcTicket, 1, 350);
        const k = keyShape("c-acc");
        const from = { x: 880, y: ROW_Y0 + 4 * ROW_H - 4 };
        await flyTo(k, from, KEY_TARGET, 1000, { lift: 90, s0: 1.3, s1: 0.8 });
        k.remove();
        await fade(S.dcTicketLock, 1, 200);
        ring(DC_TICKET);
        await fade(r[5], 1, 300);
      },
    },
    {
      short: "TGS-REP",
      title: "Ticket alınır, servise bağlanılmaz",
      body: "KDC service ticket'ını {{tgsrep|TGS-REP}} cevabıyla gönderir. Normal bir kullanıcı bu ticket'ı SQL01'e sunarak bağlanırdı. Burada SQL01'e bağlanılmaz, çünkü amaç servisi kullanmak değil, ticket'ın şifrelendiği parolayı bulmak. Ticket'ın svc_sql key'iyle şifrelenmiş kısmı (enc-part) kırılacak veridir. SQL01 tarafında hiçbir kayıt oluşmaz. DC'de ise her service ticket isteğinde yazılan sıradan bir {{4769|4769}} eventi kalır.",
      final() {
        op(S.dcTicket, 0);
        op(S.lootTgs, 1);
        op(S.arcG, 1);
        setLane("Kerberos · 88");
        renderZoom(Z[5]);
      },
      async play() {
        setLane("Kerberos · 88");
        const r = renderZoom(Z[5], true);
        op(S.dcTicket, 0);
        const t = ticket("c-acc");
        pos(t, DC_TICKET.x, DC_TICKET.y, 0.75);
        await flyTo(t, DC_TICKET, RES_START, 550, { s0: 0.75, s1: 0.75, lift: 0 });
        reveal(r.slice(0, 3), 180);
        await alongPath(t, L.res, 1200, 0.75);
        await flyTo(t, RES_END, SLOT.tgs, 700, { s0: 0.75, s1: 1, lift: 30 });
        op(S.lootTgs, 1);
        t.remove();
        op(S.arcX, 0);
        await fade(S.arcG, 1, 600);
        await pop(S.arcX);
        await reveal(r.slice(4), 220);
      },
    },
    {
      short: "Kırma",
      title: "Offline kırma",
      body: "Ticket {{hashcat|hashcat}}'in okuyabileceği formata çevrilir (<code>$krb5tgs$23$...</code>). Ardından wordlist'teki her aday için bir key üretilir ve ticket bu key'le çözülmeye çalışılır. Ticket düzgün çözülürse aday parola doğrudur. Tüm denemeler saldırganın kendi makinesinde, offline yapılır. DC'ye trafik gitmediği için hesap kilitlenmez ve hatalı oturum açma kaydı oluşmaz. Ne kadar süreceğini parolanın gücü ve GPU belirler.",
      copy: true,
      tech: "hashcat -m 13100 kerberoast_hashes.txt /usr/share/wordlists/rockyou.txt",
      final() {
        setLane("");
        const r = renderZoom(Z[6]);
        drawCands(r, CANDS.length - 1, true);
        setRow(r[6], [["denenen  ", "t-m"], fmt(TOTAL)]);
        op(S.tgsLock, 0); op(S.tgsOpen, 1);
        S.tgsSub.textContent = "Summer2024!";
        S.tgsSub.setAttribute("class", "card-s t-ok t-bold");
      },
      async play() {
        setLane("");
        const r = renderZoom(Z[6], true);
        const t = ticket("c-acc");
        pos(t, SLOT.tgs.x, SLOT.tgs.y, 1);
        await flyTo(t, SLOT.tgs, { x: 640, y: 372 }, 800, { s0: 1, s1: 0.5, lift: 50, o0: 1, o1: 0 });
        t.remove();
        await fade(r[0], 1, 300);
        await fade(r[1], 1, 300);
        for (let i = 2; i <= 6; i++) op(r[i], 1);
        const N = CANDS.length;
        await tween(4200, (p) => {
          const k = Math.floor(p * (N - 1));
          drawCands(r, k, false);
          setRow(r[6], [["denenen  ", "t-m"], fmt(Math.round(TOTAL * p))]);
        }, ease.outQ);
        drawCands(r, N - 1, true);
        fade(r.hl[5], 1, 300);
        await wait(350);
        await Promise.all([fade(S.tgsLock, 0, 300), fade(S.tgsOpen, 1, 300)]);
        S.tgsSub.textContent = "Summer2024!";
        S.tgsSub.setAttribute("class", "card-s t-ok t-bold");
      },
    },
    {
      short: "Sonuç",
      title: "Sonuç",
      body: "svc_sql hesabının parolası bulundu ve bu hesapla SQL01'e bağlanılarak {{sysadmin|sysadmin}} yetkisi elde edildi. Service account'lar kurulumda çoğu zaman gereğinden fazla yetkiyle oluşturulur ve parolaları yıllarca değiştirilmez. Gerçek testlerde {{da|Domain Admins}} grubuna üye service account'larına da sık rastlanır. Böyle bir durumda tek bir zayıf parola, domain'in tamamını ele geçirmeye yeter.",
      final() {
        setLane("");
        op(S.sql, 1);
        op(S.arcX, 0);
        S.arc.setAttribute("class", "arc arc-ok");
        S.arcLabel.textContent = "svc_sql:Summer2024! ile SQL01'e giriş";
        S.arcLabel.setAttribute("class", "arc-label ok");
        op(S.sqlOk, 1);
        renderZoom(Z[7]);
      },
      async play() {
        setLane("");
        const r = renderZoom(Z[7], true);
        fade(S.sql, 1, 600);
        await fade(S.arcX, 0, 250);
        S.arc.setAttribute("class", "arc arc-ok");
        const len = S.arc.getTotalLength();
        S.arc.style.strokeDasharray = len;
        S.arc.style.strokeDashoffset = len;
        S.arcLabel.textContent = "svc_sql:Summer2024! ile SQL01'e giriş";
        S.arcLabel.setAttribute("class", "arc-label ok");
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
        ring(SQL, "ok");
        await pop(S.sqlOk);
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
