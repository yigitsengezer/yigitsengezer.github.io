/* Unconstrained Delegation akış animasyonu (motor: anim-core.js) */
KAnim((h) => {
  "use strict";
  const { $, el, op, pos, fade, alongPath, flyTo, pop, ring, pill, ticket, keyShape, renderZoom, reveal, wait, later } = h;

  const Z = [
    {
      title: "Durum",
      hl: [[2]],
      rows: [
        [["domain      ", "t-m"], "corp.local"],
        [["elde        ", "t-m"], "jdoe parolası, SRV01'de local admin"],
        [["SRV01       ", "t-m"], ["TRUSTED_FOR_DELEGATION", "t-a"]],
        [["SRV01'de    ", "t-m"], "Rubeus monitor çalışıyor"],
        [],
        [["hedef       ", "t-m"], "DC01$ machine account'unun TGT'si"],
      ],
    },
    {
      title: "MS-RPRN · DC01",
      hl: [[2]],
      rows: [
        [["RpcRemoteFindFirstPrinterChangeNotificationEx", "t-bold"]],
        [["  sunucu   ", "t-m"], "\\\\DC01"],
        [["  istemci  ", "t-m"], ["\\\\SRV01.corp.local", "t-a"]],
        [],
        [["→ DC01 değişiklikleri SRV01'e bildirmek ister", "t-m"]],
        [["→ bunun için SRV01'e DC01$ olarak bağlanır", "t-m"]],
      ],
    },
    {
      title: "DC01 · KDC",
      hl: [[2]],
      rows: [
        [["1  ", "t-m"], "DC01$, cifs/SRV01 için ticket ister"],
        [["2  ", "t-m"], "SRV01 delegation için güvenilir mi?"],
        [["   → evet, TRUSTED_FOR_DELEGATION", "t-a"]],
        [["3  ", "t-m"], "service ticket → ", ["SRV01$", "t-a"], " key'iyle"],
        [["4  ", "t-m"], "içine DC01$'ın ", ["TGT", "t-b"], "'si konur"],
        [["   TGT'nin session key'i de ticket'a eklenir", "t-m"]],
      ],
    },
    {
      title: "SRV01 · LSASS",
      hl: [[2]],
      rows: [
        [["AP-REQ     ", "t-bold"], "DC01$ → cifs/SRV01"],
        [["  ticket    ", "t-m"], ["SRV01$", "t-a"], " key'iyle açılır"],
        [["  içinden  ", "t-m"], ["DC01$'ın TGT'si", "t-b"], " çıkar"],
        [["  LSASS    ", "t-m"], "TGT bellekte saklanır"],
        [],
        [["[*] ", "t-ok"], "Found new TGT: DC01$@CORP.LOCAL"],
      ],
    },
    {
      title: "Pass-the-ticket",
      hl: [[2]],
      rows: [
        [["> ", "t-m"], "Rubeus.exe ptt /ticket:doIFvjCC…"],
        [["> ", "t-m"], "klist"],
        [["  client  ", "t-m"], ["DC01$ @ CORP.LOCAL", "t-b"]],
        [["  server  ", "t-m"], "krbtgt/CORP.LOCAL"],
        [],
        [["Kırma yok: ticket olduğu gibi kullanılır.", "t-m"]],
      ],
    },
    {
      title: "Sonuç",
      hl: [[2, "ok"]],
      rows: [
        [["kimlik     ", "t-m"], "DC01$ (DC machine account)"],
        [["yetki      ", "t-m"], "Replicating Directory Changes All"],
        [["krbtgt     ", "t-m"], ["NT 7c1e9f04b2…", "t-a t-bold"]],
        [["Admin      ", "t-m"], ["NT 2b8d4a6e91…", "t-a"]],
        [],
        [["Domain'deki bütün hash'ler alınabilir.", "t-m"]],
      ],
    },
  ];

  const ATT = { x: 150, y: 196 };
  const DC = { x: 600, y: 196 };
  const SRV = { x: 850, y: 196 };
  const RES_END = { x: 200, y: 214 };
  const DC_ST = { x: 600, y: 104 };
  const SRV_TGT = { x: 850, y: 104 };
  const SLOT = { tgt: { x: 240, y: 409 }, hash: { x: 368, y: 409 } };

  const L = { req: $("lane-req"), res: $("lane-res"), df: $("lane-df") };
  const S = {
    att: $("n-att"), dc: $("n-dc"), srv: $("n-fs"), lanes: $("lanes"),
    laneLabel: $("lane-label"), dfLabel: $("df-label"), dfLane: $("lane-df"),
    lootSrv: $("loot-srv"), lootTgt: $("loot-tgt"), lootHash: $("loot-hash"),
    dcSt: $("dc-st"), stTgt: $("st-tgt"), srvTgt: $("srv-tgt"),
    dcOk: $("dc-ok"), arcG: $("arc-g"), fsOk: $("fs-ok"),
  };

  const setLane = (t) => { S.laneLabel.textContent = t; };
  const setDf = (t) => { S.dfLabel.textContent = t; };

  // TGT'yi içinde taşıyan service ticket
  function stTicket() {
    const g = ticket("c-acc");
    const inner = el("g", { transform: "translate(-30 22) scale(.5)" }, g);
    el("use", { href: "#i-ticket", x: -41, y: -22, width: 88, height: 50 }, inner);
    el("use", { href: "#i-lock", x: 2, y: -10, width: 18, height: 20, class: "c-krb" }, inner);
    return g;
  }

  function reset() {
    [S.att, S.dc, S.srv, S.lanes, S.lootSrv, S.lootTgt, S.lootHash, S.dcSt, S.stTgt,
      S.srvTgt, S.dcOk, S.arcG, S.fsOk].forEach((n) => op(n, 0));
    S.dcOk.style.transform = "";
    setLane(""); setDf("");
  }

  const steps = [
    {
      short: "Başlangıç",
      title: "Başlangıç: delegation açık bir sunucu",
      body: "jdoe hesabıyla yapılan taramada SRV01'de {{tfd|TRUSTED_FOR_DELEGATION}} bayrağının açık olduğu görülür. jdoe bu sunucuda local admin. SRV01'e Kerberos ile bağlanan her hesabın TGT'si bu sunucuya gelir. Gelen TGT'leri yakalamak için SRV01'de Rubeus monitor çalıştırılır. Hedef, DC'nin kendi machine account'unun TGT'si.",
      final() {
        op(S.att, 1); op(S.dc, 1); op(S.srv, 1); op(S.lanes, 1); op(S.lootSrv, 1);
        renderZoom(Z[0]);
      },
      async play() {
        const r = renderZoom(Z[0], true);
        await Promise.all([
          fade(S.att, 1, 500),
          later(150, () => fade(S.dc, 1, 500)),
          later(300, () => fade(S.srv, 1, 500)),
          later(450, () => fade(S.lanes, 1, 600)),
          later(600, () => fade(S.lootSrv, 1, 500)),
        ]);
        fade(r.hl[2], 1, 300);
        await reveal(r, 140);
      },
    },
    {
      short: "Coercion",
      title: "DC01, SRV01'e coerce edilir",
      body: "Saldırgan DC01'in Print Spooler servisine {{msrprn|MS-RPRN}} üzerinden bir istek gönderir. İstekte \"yazıcı değişikliklerini bana bildir\" der ve adres olarak SRV01'i verir. DC01 bildirimi göndermek için SRV01'e kendi machine account'uyla (DC01$) bağlanır. Bu yönteme PrinterBug denir ve herhangi bir domain kullanıcısı yapabilir. Aynı işi EFSRPC üzerinden yapan PetitPotam da kullanılabilir.",
      tech: "SpoolSample.exe dc01.corp.local srv01.corp.local",
      final() {
        setLane("MS-RPRN · 445");
        renderZoom(Z[1]);
      },
      async play() {
        setLane("MS-RPRN · 445");
        const r = renderZoom(Z[1], true);
        reveal(r.slice(0, 3), 160);
        fade(r.hl[2], 1, 300);
        const p = pill("PrinterBug");
        await alongPath(p, L.req, 1100);
        p.remove();
        ring(DC);
        await wait(300);
        await reveal(r.slice(3), 220);
      },
    },
    {
      short: "KDC",
      title: "KDC ticket'a TGT'yi ekler",
      body: "DC01$, SRV01'e Kerberos ile bağlanmak için KDC'den cifs/SRV01 service ticket'ını ister. KDC, SRV01'in delegation için güvenilir olduğunu görür ve ticket'a DC01$'ın {{tgt|TGT}}'sinin bir kopyasını, session key'iyle birlikte koyar. Ticket SRV01$'ın key'iyle şifrelendiği için içini yalnızca SRV01 açabilir.",
      final() {
        setLane("MS-RPRN · 445");
        op(S.dcSt, 1); op(S.stTgt, 1);
        renderZoom(Z[2]);
      },
      async play() {
        setLane("MS-RPRN · 445");
        const r = renderZoom(Z[2], true);
        await fade(r[0], 1, 300); await wait(350);
        await fade(r[1], 1, 300); await wait(400);
        fade(r.hl[2], 1, 300);
        await fade(r[2], 1, 300); await wait(450);
        await fade(r[3], 1, 300);
        await fade(S.dcSt, 1, 350);
        await wait(200);
        await fade(r[4], 1, 300);
        // DC01$'ın TGT'si ticket'a girer
        const t = ticket("c-krb");
        const from = { x: DC.x, y: DC.y - 10 };
        const to = { x: DC_ST.x - 22, y: DC_ST.y + 16 };
        pos(t, from.x, from.y, 0.6);
        op(t, 0);
        await fade(t, 1, 200);
        await flyTo(t, from, to, 800, { s0: 0.6, s1: 0.38, lift: 30 });
        t.remove();
        op(S.stTgt, 1);
        ring(DC_ST);
        await fade(r[5], 1, 300);
      },
    },
    {
      short: "SRV01",
      title: "TGT SRV01'in belleğine düşer",
      body: "DC01$ ticket'ı SRV01'e sunar. SRV01 ticket'ı kendi key'iyle açar ve içindeki TGT'yi {{lsass|LSASS}} belleğinde saklar. Normalde bu, servisin bağlanan hesap adına başka sunuculara gidebilmesi içindir. SRV01'de local admin olduğumuz için Rubeus bu TGT'yi hemen yakalar.",
      tech: "Rubeus.exe monitor /interval:5 /filteruser:DC01$ /nowrap",
      final() {
        op(S.dcSt, 0);
        op(S.srvTgt, 1);
        setLane(""); setDf("SMB · AP-REQ");
        renderZoom(Z[3]);
      },
      async play() {
        setLane(""); setDf("SMB · AP-REQ");
        const r = renderZoom(Z[3], true);
        op(S.dcSt, 0);
        const st = stTicket();
        pos(st, DC_ST.x, DC_ST.y, 0.75);
        const start = L.df.getPointAtLength(0);
        await flyTo(st, DC_ST, start, 450, { s0: 0.75, s1: 0.6, lift: 0 });
        reveal(r.slice(0, 2), 200);
        await alongPath(st, L.df, 1000, 0.6);
        st.remove();
        ring(SRV);
        await reveal(r.slice(2, 4), 250);
        fade(r.hl[2], 1, 300);
        op(S.srvTgt, 0);
        await pop(S.srvTgt, 500);
        await wait(250);
        await reveal(r.slice(4), 200);
      },
    },
    {
      short: "TGT",
      title: "DC01$'ın TGT'si kullanılır",
      body: "Yakalanan TGT saldırganın oturumuna yüklenir ({{ptt|pass-the-ticket}}). Kırmak gerekmez; ticket ve session key'i birlikte geldiği için olduğu gibi kullanılır. Artık KDC'den DC01$ adına ticket istenebilir.",
      tech: "Rubeus.exe ptt /ticket:doIFvjCCBbqgAwIBBaEDAgEWooIEsjCC...",
      final() {
        setDf("SMB · AP-REQ");
        op(S.srvTgt, 0); op(S.lootTgt, 1);
        renderZoom(Z[4]);
      },
      async play() {
        setDf("SMB · AP-REQ");
        const r = renderZoom(Z[4], true);
        op(S.srvTgt, 0);
        const t = ticket("c-krb");
        pos(t, SRV_TGT.x, SRV_TGT.y, 0.75);
        await flyTo(t, SRV_TGT, SLOT.tgt, 1300, { s0: 0.75, s1: 1, lift: 120 });
        t.remove();
        op(S.lootTgt, 1);
        await reveal(r, 160);
        fade(r.hl[2], 1, 300);
      },
    },
    {
      short: "DCSync",
      title: "DCSync ile krbtgt hash'i alınır",
      body: "DC machine account'lar, DC'ler arası replikasyon yetkisine sahiptir. Bu yetkiyle {{dcsync|DCSync}} yapılır: saldırgan kendini bir DC gibi tanıtır ve DC01'den hesapların parola hash'lerini ister. krbtgt hash'i ile Golden Ticket üretilebilir, Administrator hash'i ile doğrudan giriş yapılabilir.",
      tech: "mimikatz.exe \"lsadump::dcsync /domain:corp.local /user:krbtgt\" exit",
      final() {
        setDf("SMB · AP-REQ");
        setLane("DRSUAPI");
        op(S.lootHash, 1);
        op(S.dcOk, 1);
        renderZoom(Z[5]);
      },
      async play() {
        setDf("SMB · AP-REQ");
        setLane("DRSUAPI");
        const r = renderZoom(Z[5], true);
        const p = pill("DCSync · DC01$");
        await alongPath(p, L.req, 1100);
        p.remove();
        ring(DC);
        reveal(r.slice(0, 2), 200);
        const k = keyShape("c-acc");
        await alongPath(k, L.res, 1100, 1.3);
        await flyTo(k, RES_END, SLOT.hash, 700, { s0: 1.3, s1: 2, lift: 30 });
        k.remove();
        op(S.lootHash, 1);
        fade(r.hl[2], 1, 300);
        await reveal(r.slice(2), 160);
        ring(DC, "ok");
        await pop(S.dcOk);
      },
    },
  ];

  return { reset, steps };
});
