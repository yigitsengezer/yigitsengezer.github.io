/*
 * Kavram sözlüğü. Metindeki {{key|görünen metin}} işaretlerini ve
 * HTML'deki <span data-k="key"> öğelerini üstüne gelince açıklama
 * gösteren .term düğmelerine çevirir. Kartı tooltip.js çiziyor.
 */
(function () {
  "use strict";

  const GLOSSARY = {
    ad: ["Active Directory", "Şirketteki kullanıcı, bilgisayar ve yetkileri tek merkezden yöneten Microsoft dizin servisi."],
    svcacc: ["Service account", "Bir uygulamanın (ör. SQL Server) arkasında çalıştığı kullanıcı hesabı. Parolası genelde yıllarca değişmez."],
    dc: ["Domain Controller", "Active Directory'yi çalıştıran sunucu. Kimlik doğrulama ve dizin sorguları burada yapılır."],
    ldap: ["LDAP", "Active Directory'deki kayıtları sorgulamaya yarayan protokol. Port 389."],
    spn: ["SPN", "Bir servisin domain'deki adı, ör. MSSQLSvc/sql01.corp.local:1433. Bir kullanıcı hesabında varsa o hesap bir service account'tur."],
    samtype: ["samAccountType=805306368", "Yalnızca normal kullanıcı hesaplarını seçer. Computer account'larını dışarıda bırakır, onların parolası 120 karakter rastgele."],
    krbtgt: ["krbtgt", "KDC'nin kendi hesabı. Bütün TGT'ler bu hesabın key'iyle şifrelenir."],
    kerberos: ["Kerberos", "Windows domain'lerindeki kimlik doğrulama protokolü. Parolayı her servise göndermek yerine ticket'larla çalışır. Port 88."],
    kdc: ["KDC", "Key Distribution Center. DC üzerinde ticket dağıtan Kerberos servisi; bütün hesapların key'lerini bilir."],
    key: ["Key", "Parolanın bir fonksiyondan geçirilmiş hâli. Ticket'ları şifrelemek ve açmak için kullanılır."],
    asreq: ["AS-REQ / AS-REP", "TGT istediğimiz mesaj ve KDC'nin cevabı. AS: Authentication Service."],
    tgt: ["TGT", "Ticket Granting Ticket. “Bu kişi kimliğini kanıtladı” diyen giriş ticket'ı; service ticket isterken gösterilir."],
    st: ["Service ticket", "Belirli bir servise girmek için kullanılan ticket. O servisin hesabının key'iyle şifrelenir."],
    tgsreq: ["TGS-REQ", "Service ticket istediğimiz mesaj. TGS: Ticket Granting Service."],
    rc4: ["RC4 (etype 23)", "Eski encryption type. Key doğrudan NT hash, salt yok, bu yüzden hızlı kırılır."],
    aes: ["AES (etype 17/18)", "Yeni encryption type. Salt ve yavaş key derivation kullanır; kırması çok daha uzun sürer."],
    nthash: ["NT hash", "Windows'un parolaları sakladığı format. RC4 kullanılırken doğrudan şifreleme key'idir."],
    pac: ["PAC", "Ticket'ın içindeki grup üyelikleri bilgisi. Servis, kullanıcıyı içeri alıp almayacağına buna bakarak karar verir."],
    tgsrep: ["TGS-REP", "KDC'nin service ticket'ını taşıyan cevabı."],
    4769: ["Event ID 4769", "DC'nin her service ticket isteğinde yazdığı log. Normal trafikte de çok sık görüldüğü için dikkat çekmez."],
    hashcat: ["hashcat", "GPU ile saniyede milyonlarca parola deneyen kırma aracı. Mod 13100: RC4 service ticket."],
    sysadmin: ["sysadmin", "SQL Server'daki en yüksek yetki rolü."],
    da: ["Domain Admins", "Domain'deki her şeyi yönetebilen grup. Bir üyesini ele geçirmek domain'i ele geçirmek demek."],
    gmsa: ["gMSA", "Group Managed Service Account. Parolası 240 bayt rastgele olan ve AD tarafından otomatik değiştirilen service account türü."],
    msdsenc: ["msDS-SupportedEncryptionTypes", "Hesabın hangi Kerberos şifreleme türlerini kabul ettiğini belirleyen attribute. 24 (0x18) yalnızca AES128 ve AES256 demek."],
    preauth: ["Pre-authentication", "AS-REQ'te kullanıcının parolasını bildiğini kanıtladığı adım. Kapalı olan hesaplar için parola bilmeden AS-REP alınabilir."],
    ccache: ["ccache", "Linux tarafında Kerberos ticket'larının tutulduğu dosya formatı. KRB5CCNAME ortam değişkeniyle gösterilir."],
    pwdlastset: ["pwdLastSet", "Hesabın parolasının son değiştirildiği tarih."],
    kerbrute: ["kerbrute", "Kerberos üzerinden kullanıcı adlarının domain'de var olup olmadığını deneyen araç. Parola gerektirmez."],
    dontreq: ["DONT_REQ_PREAUTH", "Hesapta preauth'u kapatan userAccountControl bayrağı (0x400000)."],
    encpart: ["enc-part", "AS-REP'in kullanıcının key'iyle şifrelenmiş kısmı. İçinde TGT için gereken session key'i vardır."],
    asrep: ["AS-REP", "KDC'nin AS-REQ'e verdiği cevap. TGT'yi ve kullanıcının key'iyle şifrelenmiş enc-part'ı taşır."],
    4768: ["Event ID 4768", "DC'nin her TGT isteğinde yazdığı log. Preauth türü 0 ise istek preauth'suz yapılmıştır."],
    deleg: ["Delegation", "Bir servisin, kendisine bağlanan kullanıcı adına başka servislere erişebilmesi."],
    tfd: ["TRUSTED_FOR_DELEGATION", "Unconstrained delegation'ı açan userAccountControl bayrağı (0x80000). Bu bilgisayara bağlananların TGT'si sunucuya gönderilir."],
    coerce: ["Coercion", "Bir makineyi, saldırganın seçtiği bir adrese kimlik doğrulamaya zorlamak. PrinterBug ve PetitPotam en bilinen örnekleri."],
    msrprn: ["MS-RPRN", "Print Spooler'ın RPC protokolü. Değişiklik bildirimi isteğiyle hedef makine, verilen adrese bağlanmaya zorlanır (PrinterBug)."],
    lsass: ["LSASS", "Windows'ta kimlik doğrulamayı yöneten süreç. Oturumların ticket'ları ve hash'leri bellekte burada tutulur."],
    ptt: ["Pass-the-ticket", "Ele geçirilen bir Kerberos ticket'ını kendi oturumuna yükleyip o hesap gibi kullanmak."],
    dcsync: ["DCSync", "Kendini DC gibi tanıtıp replikasyon protokolüyle (DRSUAPI) hesapların parola hash'lerini istemek. Replikasyon yetkisi gerekir."],
    sensitive: ["Account is sensitive and cannot be delegated", "Hesap seçeneği. İşaretli hesapların ticket'ları forwardable olmaz, adlarına delegasyon yapılamaz."],
    protusers: ["Protected Users", "Üyelerinin NTLM, RC4 ve delegasyon kullanmasını engelleyen yerleşik grup."],
    a2d: ["msDS-AllowedToDelegateTo", "Constrained delegation'da hesabın kullanıcılar adına erişebileceği servislerin (SPN) listesi."],
    s4u: ["S4U", "Service for User. Servisin kullanıcı adına ticket istemesini sağlayan iki Kerberos uzantısı: S4U2Self ve S4U2Proxy."],
    s4u2self: ["S4U2Self", "Servisin, bir kullanıcı adına kendisi için service ticket istemesi. Kullanıcının parolası gerekmez."],
    s4u2proxy: ["S4U2Proxy", "Servisin, elindeki kullanıcı ticket'ını gösterip başka bir servis için yine o kullanıcı adına ticket istemesi."],
    t2a: ["Protocol transition", "Hesapta \"Use any authentication protocol\" seçeneği (TRUSTED_TO_AUTH_FOR_DELEGATION). S4U2Self ticket'ının forwardable olmasını sağlar."],
    forwardable: ["Forwardable", "Ticket'ın başka bir ticket istemek için kullanılabileceğini gösteren bayrak. S4U2Proxy bunu ister."],
    rbcdattr: ["msDS-AllowedToActOnBehalfOfOtherIdentity", "RBCD'de hedef bilgisayarın, kullanıcılar adına kendisine gelebilecek hesapları tuttuğu attribute."],
    maq: ["MachineAccountQuota", "ms-DS-MachineAccountQuota. Bir kullanıcının domain'e ekleyebileceği bilgisayar sayısı. Varsayılan 10."],
    domsid: ["Domain SID", "Domain'in kimlik numarası, ör. S-1-5-21-1004336348-1177238915-682003330. Hesapların SID'i bunun sonuna RID eklenerek oluşur; Administrator'ın RID'i 500'dür."],
    pacval: ["PAC doğrulama", "Servisin ticket'taki PAC'i DC'ye gönderip KDC imzasını kontrol ettirmesi. Servis olarak çalışan süreçlerde varsayılan olarak yapılmaz."],
    adcs: ["AD CS", "Active Directory Certificate Services. Domain'deki kullanıcı ve bilgisayarlara sertifika veren Microsoft PKI servisi."],
    template: ["Certificate template", "CA'da hangi sertifikanın, kime ve hangi ayarlarla verileceğini belirleyen şablon."],
    san: ["SAN", "Subject Alternative Name. Sertifikanın kime ait olduğunu söyleyen alan; sertifikayla girişte UPN buradan okunur."],
    eku: ["EKU", "Extended Key Usage. Sertifikanın ne için kullanılabileceğini belirtir. Client Authentication varsa sertifikayla oturum açılabilir."],
    pkinit: ["PKINIT", "Kerberos'ta parola yerine sertifikayla TGT almak. AS-REQ, sertifikanın private key'iyle imzalanır."],
    unpac: ["UnPAC-the-hash", "PKINIT ile alınan TGT'den hesabın NT hash'ini çıkarmak. KDC, NTLM desteği için hash'i PAC'e şifreli olarak koyar."],
    webenroll: ["Web Enrollment", "CA'nın /certsrv adresindeki web arayüzü. Sertifika isteklerini HTTP üzerinden alır."],
    epa: ["EPA", "Extended Protection for Authentication. NTLM kimlik doğrulamasını TLS bağlantısına bağlar ve relay'i engeller."],
    relay: ["NTLM relay", "Saldırgana gelen NTLM kimlik doğrulamasını başka bir sunucuya aktarıp kurbanın adına oturum açmak."],
    kcl: ["msDS-KeyCredentialLink", "Hesaba bağlı public key'lerin tutulduğu attribute. Windows Hello for Business bu key'lerle parolasız giriş yapar."],
    webclient: ["WebClient", "Windows'un WebDAV istemcisi. Çalışıyorsa \\\\sunucu@80\\yol gibi adreslere SMB yerine HTTP ile bağlanır ve NTLM kimliği HTTP üzerinden gider."],
    writedacl: ["WriteDacl", "Bir object'in ACL'ini değiştirme yetkisi. Sahibi kendine o object üzerinde istediği yetkiyi verebilir."],
    replrights: ["Replikasyon yetkisi", "Domain object'inde verilen DS-Replication-Get-Changes ve DS-Replication-Get-Changes-All yetkileri. İkisi birlikte hash'lerin replikasyonuna izin verir."],
    genericwrite: ["GenericWrite", "Nesnenin attribute'larını değiştirme yetkisi."],
    opsec: ["OPSEC", "Test sırasında savunma tarafının dikkatini çekmeden çalışmaya yönelik önlemler."],
  };

  const esc = (v) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

  function button(k, inner) {
    const g = GLOSSARY[k];
    if (!g) return inner;
    return `<button type="button" class="term" data-term="${esc(g[0])}" data-def="${esc(g[1])}">${inner}</button>`;
  }

  function terms(html) {
    return html.replace(/\{\{([^|}]+)\|([^}]+)\}\}/g, (_, k, text) => button(k, text));
  }

  function upgradeStatic(root) {
    root.querySelectorAll("span[data-k]").forEach((el) => {
      const html = button(el.dataset.k, el.innerHTML);
      if (html !== el.innerHTML) el.outerHTML = html;
    });
  }

  window.KD = { GLOSSARY, terms, upgradeStatic };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => upgradeStatic(document));
  } else {
    upgradeStatic(document);
  }
})();
