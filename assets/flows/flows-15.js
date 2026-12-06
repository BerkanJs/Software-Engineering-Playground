/* Case 15 flows (rendered by assets/flow.js). Texts { en, tr }. Numbers are illustrative.
 * Every step has a plain-language note: what happens, and why it matters. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['15'] = {
    unbounded: {
      title: T('Someone changes limit=20 to limit=1000000', 'Biri limit=20\'yi limit=1000000 yapıyor'),
      actors: [
        { id: 'att', label: T('Attacker', 'Saldırgan') },
        { id: 'api', label: T('Orders API', 'Sipariş API') },
        { id: 'db', label: T('Database', 'Veritabanı') },
      ],
      broken: {
        steps: [
          { from: 'att', to: 'api', label: 'GET /orders?limit=1000000', note: T('The attacker copies the request the frontend makes and changes one number. No special tools are needed.', 'Saldırgan frontend\'in yaptığı isteği kopyalıyor ve tek bir sayıyı değiştiriyor. Hiçbir özel araç gerekmiyor.') },
          { from: 'api', to: 'db', label: T('LIMIT 1000000', 'LIMIT 1000000'), note: T('The API passes the number straight to the database, because nothing says it is too big.', 'API sayıyı doğrudan veritabanına iletiyor, çünkü hiçbir şey çok büyük olduğunu söylemiyor.') },
          { from: 'db', to: 'api', label: T('1,000,000 rows (≈ 6 s)', '1.000.000 satır (≈ 6 sn)'), tone: 'bad', state: { api: { text: T('≈ 900 MB memory', '≈ 900 MB bellek'), tone: 'bad' } }, note: T('The database reads a million rows, and Node holds them all in memory while turning them into JSON.', 'Veritabanı bir milyon satır okuyor; Node hepsini JSON\'a çevirirken bellekte tutuyor.') },
          { from: 'att', to: 'api', label: T('same request ×3 at once', 'aynı istek ×3 aynı anda'), tone: 'bad', note: T('Sending it a few times in parallel costs the attacker nothing.', 'Birkaç kez paralel göndermek saldırgana hiçbir şeye mal olmuyor.') },
          { from: 'api', to: 'api', label: T('out of memory', 'bellek bitti'), tone: 'crash', state: { api: { text: T('crashed', 'çöktü'), tone: 'crash' } }, note: T('Three copies need about 2.7 GB. The process runs out of memory and crashes, taking every other user\'s requests with it.', 'Üç kopya yaklaşık 2,7 GB istiyor. Sürecin belleği bitiyor ve çöküyor; diğer bütün kullanıcıların isteklerini de beraberinde götürüyor.') },
        ],
        result: { tone: 'crash', text: T('Result: one changed number in the URL takes the API down.', 'Sonuç: URL\'de değişen tek bir sayı API\'yi çökertiyor.') },
      },
      fixed: {
        steps: [
          { from: 'att', to: 'api', label: 'GET /orders?limit=1000000', note: T('The same request.', 'Aynı istek.') },
          { from: 'api', to: 'api', label: T('limit must be ≤ 100', 'limit en fazla 100'), tone: 'good', note: T('The query string is validated first. The schema says limit is at most 100.', 'Query string önce doğrulanıyor. Şemaya göre limit en fazla 100 olabilir.') },
          { from: 'api', to: 'att', label: T('400 Bad Request (2 ms)', '400 Bad Request (2 ms)'), tone: 'good', note: T('The request is rejected before the database is even touched. It cost the server almost nothing.', 'İstek veritabanına dokunulmadan reddediliyor. Sunucuya neredeyse hiçbir maliyeti olmadı.') },
          { from: 'att', to: 'api', label: T('limit=100, cursor=…', 'limit=100, cursor=…'), note: T('The attacker can still page through the data, but only 100 rows at a time, and the rate limit (next topic) caps how fast.', 'Saldırgan veriyi yine sayfa sayfa gezebilir, ama her seferinde sadece 100 satır; ne kadar hızlı gezebileceğini de rate limit (sonraki konu) sınırlar.') },
          { from: 'api', to: 'db', label: T('WHERE id > cursor LIMIT 100', 'WHERE id > cursor LIMIT 100'), note: T('A cursor uses the index, so even page 20,000 is as fast as page 1.', 'Cursor index\'i kullanıyor; 20.000. sayfa bile 1. sayfa kadar hızlı.') },
          { from: 'db', to: 'api', label: T('100 rows (3 ms)', '100 satır (3 ms)'), tone: 'good', state: { api: { text: T('normal memory', 'normal bellek'), tone: 'good' } }, note: T('Every request now has a small, predictable cost.', 'Artık her isteğin küçük ve tahmin edilebilir bir maliyeti var.') },
        ],
        result: { tone: 'good', text: T('Result: every list request costs at most 100 rows, whatever the URL says.', 'Sonuç: URL ne derse desin her liste isteği en fazla 100 satıra mal oluyor.') },
      },
    },

    ratelimit: {
      title: T('A script tries 10,000 passwords in a minute', 'Bir script bir dakikada 10.000 şifre deniyor'),
      actors: [
        { id: 'bot', label: T('Attack script', 'Saldırı scripti') },
        { id: 'user', label: T('Real user', 'Gerçek kullanıcı') },
        { id: 'limit', label: T('Rate limiter', 'Rate limiter') },
        { id: 'api', label: T('Login (bcrypt)', 'Giriş (bcrypt)') },
      ],
      broken: {
        steps: [
          { from: 'bot', to: 'api', label: T('10,000 × POST /login', '10.000 × POST /login'), tone: 'bad', note: T('There is no rate limiter in this version, so every attempt goes straight to the login code.', 'Bu versiyonda rate limiter yok; her deneme doğrudan giriş koduna gidiyor.') },
          { from: 'api', to: 'api', label: T('10,000 × bcrypt (≈ 250 ms CPU each)', '10.000 × bcrypt (her biri ≈ 250 ms CPU)'), tone: 'bad', state: { api: { text: T('CPU 100%', 'CPU %100'), tone: 'crash' } }, note: T('Checking a password is slow on purpose. Ten thousand checks keep every CPU core busy.', 'Bir şifreyi kontrol etmek bilerek yavaştır. On bin kontrol bütün CPU çekirdeklerini meşgul ediyor.') },
          { from: 'user', to: 'api', label: T('POST /login (correct password)', 'POST /login (doğru şifre)'), note: T('A real user tries to log in at the same moment.', 'Gerçek bir kullanıcı aynı anda giriş yapmaya çalışıyor.') },
          { from: 'api', to: 'user', label: T('answer after ≈ 4 s', '≈ 4 sn sonra cevap'), tone: 'crash', note: T('Their request waits behind thousands of attacker hashes. Meanwhile the attacker keeps guessing with no limit.', 'İsteği binlerce saldırgan hash\'inin arkasında bekliyor. Bu sırada saldırgan sınırsız tahmin etmeye devam ediyor.') },
        ],
        result: { tone: 'crash', text: T('Result: unlimited password guesses, and a slow site for everyone.', 'Sonuç: sınırsız şifre tahmini ve herkes için yavaş bir site.') },
      },
      fixed: {
        steps: [
          { from: 'bot', to: 'limit', label: T('10,000 × POST /login', '10.000 × POST /login'), note: T('The same attack, but now every request first meets the rate limiter.', 'Aynı saldırı, ama artık her istek önce rate limiter ile karşılaşıyor.') },
          { from: 'limit', to: 'api', label: T('first 5 attempts', 'ilk 5 deneme'), state: { limit: T('203.0.113.7: 5/5 used', '203.0.113.7: 5/5 kullanıldı') }, note: T('This IP may make 5 attempts a minute. The first 5 go through and are checked normally.', 'Bu IP dakikada 5 deneme yapabilir. İlk 5 tanesi geçiyor ve normal şekilde kontrol ediliyor.') },
          { from: 'limit', to: 'bot', label: T('9,995 × 429, Retry-After: 60', '9.995 × 429, Retry-After: 60'), tone: 'good', note: T('Everything else is rejected in about a millisecond, without running bcrypt. Even with many IPs, a per-account limit allows only 10 guesses per 15 minutes in total.', 'Geri kalan her şey bcrypt çalıştırılmadan yaklaşık bir milisaniyede reddediliyor. Saldırganın çok sayıda IP\'si olsa bile hesap başına limit toplamda 15 dakikada sadece 10 tahmine izin veriyor.') },
          { from: 'user', to: 'limit', label: T('POST /login', 'POST /login'), note: T('The real user has their own counter, which is still empty.', 'Gerçek kullanıcının kendi sayacı var ve o hâlâ boş.') },
          { from: 'limit', to: 'api', label: T('allowed', 'izin verildi'), state: { api: { text: T('CPU 8%', 'CPU %8'), tone: 'good' } }, note: T('The CPU is almost idle, because only a handful of passwords are being hashed.', 'CPU neredeyse boşta, çünkü sadece birkaç şifre hash\'leniyor.') },
          { from: 'api', to: 'user', label: T('200 in ≈ 260 ms', '≈ 260 ms\'de 200'), tone: 'good', note: T('The real user logs in at normal speed.', 'Gerçek kullanıcı normal hızda giriş yapıyor.') },
        ],
        result: { tone: 'good', text: T('Result: 5 guesses instead of 10,000, and the site stays fast.', 'Sonuç: 10.000 yerine 5 tahmin ve site hızlı kalıyor.') },
      },
    },

    redos: {
      title: T('Someone signs up with "aaaa…aaaa!" as their email', 'Biri e-posta olarak "aaaa…aaaa!" ile kayıt oluyor'),
      actors: [
        { id: 'att', label: T('Attacker', 'Saldırgan') },
        { id: 'api', label: T('Node API (1 thread)', 'Node API (1 thread)') },
        { id: 'user', label: T('Other users', 'Diğer kullanıcılar') },
      ],
      broken: {
        steps: [
          { from: 'att', to: 'api', label: T('email = 32 × "a" + "!"', 'email = 32 × "a" + "!"'), note: T('The string looks almost like a valid email start, but it ends with "!" and has no "@", so the regex will fail.', 'Metin neredeyse geçerli bir e-posta başlangıcı gibi görünüyor, ama "!" ile bitiyor ve "@" yok; yani regex başarısız olacak.') },
          { from: 'api', to: 'api', label: T('regex tries every way to split the a\'s…', 'regex a\'ları bölmenin her yolunu deniyor…'), tone: 'bad', state: { api: { text: T('busy', 'meşgul'), tone: 'bad' } }, note: T('Because the pattern has a repetition inside a repetition, the engine tries billions of ways to split the letters before giving up. Each extra "a" doubles the time.', 'Desende tekrar içinde tekrar olduğu için motor vazgeçmeden önce harfleri bölmenin milyarlarca yolunu deniyor. Her ek "a" süreyi ikiye katlıyor.') },
          { from: 'user', to: 'api', label: T('normal requests', 'normal istekler'), note: T('Other users keep sending normal requests.', 'Diğer kullanıcılar normal istek göndermeye devam ediyor.') },
          { from: 'api', to: 'user', label: T('no answer for ≈ 40 s', '≈ 40 sn cevap yok'), tone: 'crash', state: { api: { text: T('frozen 40 s', '40 sn donuk'), tone: 'crash' } }, note: T('Node runs JavaScript on one thread. While the regex runs, nothing else does: every user waits, and the health check may restart the server.', 'Node JavaScript\'i tek thread\'de çalıştırıyor. Regex çalışırken başka hiçbir şey çalışmıyor: her kullanıcı bekliyor ve health check sunucuyu yeniden başlatabiliyor.') },
        ],
        result: { tone: 'crash', text: T('Result: one 33-character request freezes the server for everyone.', 'Sonuç: 33 karakterlik tek bir istek sunucuyu herkes için donduruyor.') },
      },
      fixed: {
        steps: [
          { from: 'att', to: 'api', label: T('email = 32 × "a" + "!"', 'email = 32 × "a" + "!"'), note: T('The same string.', 'Aynı metin.') },
          { from: 'api', to: 'api', label: T('length ≤ 254? yes', 'uzunluk ≤ 254? evet'), note: T('First the length is checked. A very long string would be rejected here without running any regex.', 'Önce uzunluk kontrol ediliyor. Çok uzun bir metin burada hiç regex çalıştırılmadan reddedilirdi.') },
          { from: 'api', to: 'api', label: T('simple, tested email check', 'basit, test edilmiş e-posta kontrolü'), tone: 'good', note: T('The home-made regex was replaced by a tested validator (or a linear-time engine like RE2). It finishes in a fraction of a millisecond, whatever the input.', 'Ev yapımı regex, test edilmiş bir doğrulayıcıyla (ya da RE2 gibi lineer süreli bir motorla) değiştirildi. Girdi ne olursa olsun milisaniyenin çok altında bitiyor.') },
          { from: 'api', to: 'att', label: T('400 invalid email (0.3 ms)', '400 geçersiz e-posta (0,3 ms)'), tone: 'good', note: T('The attacker just gets a validation error.', 'Saldırgan sadece bir doğrulama hatası alıyor.') },
          { from: 'user', to: 'api', label: T('normal requests', 'normal istekler'), note: T('Other users\' requests arrive at the same time.', 'Diğer kullanıcıların istekleri aynı anda geliyor.') },
          { from: 'api', to: 'user', label: T('answered normally', 'normal cevaplanıyor'), tone: 'good', state: { api: { text: T('responsive', 'yanıt veriyor'), tone: 'good' } }, note: T('Nobody notices anything happened.', 'Kimse bir şey olduğunu fark etmiyor.') },
        ],
        result: { tone: 'good', text: T('Result: bad input is rejected in under a millisecond; the server never stops.', 'Sonuç: kötü girdi bir milisaniyeden kısa sürede reddediliyor; sunucu hiç durmuyor.') },
      },
    },

    bombs: {
      title: T('A 312 KB "avatar" that is 30,000 × 30,000 pixels', '30.000 × 30.000 piksel olan 312 KB\'lık bir "avatar"'),
      actors: [
        { id: 'att', label: T('Attacker', 'Saldırgan') },
        { id: 'api', label: T('Upload API', 'Yükleme API') },
        { id: 'img', label: T('Image library', 'Görsel kütüphanesi') },
      ],
      broken: {
        steps: [
          { from: 'att', to: 'api', label: T('avatar.png (312 KB)', 'avatar.png (312 KB)'), note: T('The file is well under the 5 MB limit, so it is accepted. It is one solid colour, which compresses extremely well.', 'Dosya 5 MB sınırının çok altında, bu yüzden kabul ediliyor. Tek bir düz renkten oluşuyor; bu da çok iyi sıkışıyor.') },
          { from: 'api', to: 'img', label: T('resize to 256 × 256', '256 × 256\'ya küçült'), note: T('To make a thumbnail, the library first has to decode the whole image into memory.', 'Thumbnail yapmak için kütüphane önce bütün görseli belleğe açmak zorunda.') },
          { from: 'img', to: 'img', label: T('30,000 × 30,000 × 4 bytes', '30.000 × 30.000 × 4 byte'), tone: 'bad', state: { img: { text: '3.6 GB', tone: 'bad' } }, note: T('Every pixel takes 4 bytes once decoded. A file of 312 KB becomes 3.6 GB in memory.', 'Açıldıktan sonra her piksel 4 byte yer kaplıyor. 312 KB\'lık bir dosya bellekte 3,6 GB oluyor.') },
          { from: 'api', to: 'api', label: T('killed: out of memory', 'öldürüldü: bellek bitti'), tone: 'crash', state: { api: { text: T('crashed', 'çöktü'), tone: 'crash' } }, note: T('The operating system kills the process. Every request it was handling fails too.', 'İşletim sistemi süreci öldürüyor. O sırada işlediği bütün istekler de başarısız oluyor.') },
        ],
        result: { tone: 'crash', text: T('Result: a small file passed the size check and crashed the server.', 'Sonuç: küçük bir dosya boyut kontrolünden geçti ve sunucuyu çökertti.') },
      },
      fixed: {
        steps: [
          { from: 'att', to: 'api', label: T('avatar.png (312 KB)', 'avatar.png (312 KB)'), note: T('The same file passes the 5 MB size check again.', 'Aynı dosya 5 MB boyut kontrolünden yine geçiyor.') },
          { from: 'api', to: 'img', label: T('read the header only', 'sadece header\'ı oku'), note: T('Before decoding anything, the API asks only for the width and height, which are stored at the start of the file.', 'API hiçbir şeyi açmadan önce sadece dosyanın başında saklanan genişliği ve yüksekliği istiyor.') },
          { from: 'img', to: 'api', label: T('30,000 × 30,000 (0.8 ms)', '30.000 × 30.000 (0,8 ms)'), state: { img: { text: T('nothing decoded', 'hiçbir şey açılmadı'), tone: 'good' } }, note: T('That takes under a millisecond and almost no memory.', 'Bu bir milisaniyeden kısa sürüyor ve neredeyse hiç bellek kullanmıyor.') },
          { from: 'api', to: 'api', label: T('900 MP > 40 MP limit', '900 MP > 40 MP sınırı'), tone: 'good', note: T('900 megapixels is far above the 40 megapixel limit for avatars.', '900 megapiksel, avatarlar için konulan 40 megapiksel sınırının çok üstünde.') },
          { from: 'api', to: 'att', label: T('400 dimensions too large', '400 boyutlar çok büyük'), tone: 'good', state: { api: { text: T('healthy', 'sağlıklı'), tone: 'good' } }, note: T('The upload is rejected and the server never allocated the 3.6 GB. Zip uploads use the same idea: count real bytes while extracting and stop at a limit.', 'Yükleme reddediliyor ve sunucu 3,6 GB\'ı hiç ayırmadı. Zip yüklemeleri de aynı fikri kullanır: açarken gerçek byte\'ları say ve bir sınırda dur.') },
        ],
        result: { tone: 'good', text: T('Result: the image bomb is caught by reading its header, before it can expand.', 'Sonuç: görsel bombası, büyüyemeden header\'ı okunarak yakalanıyor.') },
      },
    },

    slowloris: {
      title: T('1,000 connections that never finish their request', 'İsteğini hiç bitirmeyen 1.000 bağlantı'),
      actors: [
        { id: 'att', label: T('Attacker (1 laptop)', 'Saldırgan (1 dizüstü)') },
        { id: 'srv', label: T('Server (1,000 slots)', 'Sunucu (1.000 yer)') },
        { id: 'user', label: T('Real user', 'Gerçek kullanıcı') },
      ],
      broken: {
        steps: [
          { from: 'att', to: 'srv', label: T('open 1,000 connections', '1.000 bağlantı aç'), state: { srv: T('1,000 / 1,000 used', '1.000 / 1.000 dolu') }, note: T('The attacker opens as many connections as the server will accept.', 'Saldırgan sunucunun kabul edeceği kadar bağlantı açıyor.') },
          { from: 'att', to: 'srv', label: T('one header line every 10 s…', 'her 10 sn\'de bir header satırı…'), tone: 'bad', note: T('On each connection it sends a tiny piece of the request now and then, so the request is never complete. This uses almost no bandwidth or CPU.', 'Her bağlantıda arada bir isteğin minicik bir parçasını gönderiyor; istek hiç tamamlanmıyor. Bu neredeyse hiç bant genişliği ya da CPU kullanmıyor.') },
          { from: 'srv', to: 'srv', label: T('waits forever (timeouts = 0)', 'sonsuza kadar bekliyor (timeout = 0)'), tone: 'bad', note: T('The timeouts were switched off, so the server patiently waits for each request to finish.', 'Zaman aşımları kapatılmış; sunucu her isteğin bitmesini sabırla bekliyor.') },
          { from: 'user', to: 'srv', label: T('GET /', 'GET /'), note: T('A real user tries to open the site.', 'Gerçek bir kullanıcı siteyi açmaya çalışıyor.') },
          { from: 'srv', to: 'user', label: T('connection refused', 'bağlantı reddedildi'), tone: 'crash', state: { srv: { text: T('full, CPU 3%', 'dolu, CPU %3'), tone: 'crash' } }, note: T('There is no free slot. The server is not busy at all, it is just full of connections that do nothing.', 'Boş yer yok. Sunucu hiç meşgul değil, sadece hiçbir şey yapmayan bağlantılarla dolu.') },
        ],
        result: { tone: 'crash', text: T('Result: the site is down for real users, with idle CPU and almost no traffic.', 'Sonuç: CPU boşta ve neredeyse hiç trafik yokken site gerçek kullanıcılar için kapalı.') },
      },
      fixed: {
        steps: [
          { from: 'att', to: 'srv', label: T('open 1,000 connections', '1.000 bağlantı aç'), state: { srv: T('1,000 / 1,000 used', '1.000 / 1.000 dolu') }, note: T('The same attack.', 'Aynı saldırı.') },
          { from: 'att', to: 'srv', label: T('one header line every 10 s…', 'her 10 sn\'de bir header satırı…'), tone: 'bad', note: T('The same slow trickle of headers.', 'Aynı yavaş header damlası.') },
          { from: 'srv', to: 'att', label: T('headers not done in 10 s → close', '10 sn\'de header bitmedi → kapat'), tone: 'good', state: { srv: { text: T('slots freed', 'yerler boşaldı'), tone: 'good' } }, note: T('headersTimeout says all headers must arrive within 10 seconds. None did, so every slow connection is closed.', 'headersTimeout, bütün header\'ların 10 saniye içinde gelmesi gerektiğini söylüyor. Hiçbiri gelmedi; bu yüzden her yavaş bağlantı kapatılıyor.') },
          { from: 'user', to: 'srv', label: T('GET /', 'GET /'), note: T('The real user tries again a moment later.', 'Gerçek kullanıcı bir an sonra tekrar deniyor.') },
          { from: 'srv', to: 'user', label: T('200 OK (18 ms)', '200 OK (18 ms)'), tone: 'good', note: T('There are free slots, so the page loads. In production a reverse proxy (nginx, ALB) in front absorbs slow clients even before they reach the app.', 'Boş yer var, sayfa yükleniyor. Production\'da öndeki bir reverse proxy (nginx, ALB) yavaş istemcileri uygulamaya ulaşmadan karşılar.') },
        ],
        result: { tone: 'good', text: T('Result: slow connections are cut off after 10 s, so they can\'t hold the server hostage.', 'Sonuç: yavaş bağlantılar 10 sn sonra kesiliyor; sunucuyu rehin tutamıyorlar.') },
      },
    },
  };
})();
