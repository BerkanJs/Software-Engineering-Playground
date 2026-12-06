/* Case 08 flows (rendered by assets/flow.js). Texts { en, tr }. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  const actors = [
    { id: 'users', label: T('Users', 'Kullanıcılar') },
    { id: 'api', label: T('API', 'API') },
    { id: 'redis', label: T('Redis', 'Redis'), state: { text: T('popular: expired', 'popular: süresi doldu'), tone: 'bad' } },
    { id: 'db', label: T('Database', 'Veritabanı'), state: 'CPU 5%' },
  ];
  // The first three steps are the same in both versions: the TTL just expired and everyone misses.
  const start = [
    { from: 'users', to: 'api', n: 500, label: 'GET /popular', note: T('500 requests per second. The cached list expired a moment ago.', 'Saniyede 500 istek. Cache\'teki liste az önce süresi doldu.') },
    { from: 'api', to: 'redis', n: 500, label: 'GET popular', note: T('For each request, the API first looks in the cache (Redis) for the saved list.', 'API her istek için önce cache\'te (Redis) kayıtlı listeye bakıyor.') },
    { from: 'redis', to: 'api', n: 500, label: 'MISS', tone: 'bad', note: T('Every request sees the miss at the same moment.', 'Her istek miss\'i aynı anda görüyor.') },
  ];

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['08'] = {
    'cache-control': {
      title: T('Ali and Ayşe open the same "my orders" URL', 'Ali ve Ayşe aynı "siparişlerim" URL\'ini açıyor'),
      actors: [
        { id: 'ali', label: 'Ali' },
        { id: 'ayse', label: 'Ayşe' },
        { id: 'cdn', label: 'CDN', state: T('empty', 'boş') },
        { id: 'api', label: 'API' },
      ],
      broken: {
        steps: [
          { from: 'ali', to: 'cdn', label: 'GET /me/orders', note: T('Ali opens his "my orders" page. The request goes through the CDN, the shared cache that sits in front of our server.', 'Ali "siparişlerim" sayfasını açıyor. İstek, sunucumuzun önünde duran ortak cache\'ten, yani CDN\'den geçiyor.') },
          { from: 'cdn', to: 'api', label: 'MISS → forward', note: T('The CDN has no copy yet, so it forwards the request to our API.', 'CDN\'de henüz bir kopya yok, bu yüzden isteği bizim API\'ye iletiyor.') },
          { from: 'api', to: 'cdn', label: T('Ali\'s orders · public, max-age=300', 'Ali\'nin siparişleri · public, max-age=300'), tone: 'bad', state: { cdn: { text: T('stores Ali\'s page', 'Ali\'nin sayfasını sakladı'), tone: 'bad' } }, note: T('"public" tells every shared cache on the way that it may store this.', '"public", yoldaki her ortak cache\'e bunu saklayabileceğini söylüyor.') },
          { from: 'cdn', to: 'ali', label: T('Ali\'s orders', 'Ali\'nin siparişleri'), note: T('Ali sees his own orders. So far everything looks fine.', 'Ali kendi siparişlerini görüyor. Buraya kadar her şey normal görünüyor.') },
          { from: 'ayse', to: 'cdn', label: 'GET /me/orders', note: T('A minute later Ayşe opens the same address, /me/orders, from her own account.', 'Bir dakika sonra Ayşe kendi hesabından aynı adresi, /me/orders\'ı açıyor.') },
          { from: 'cdn', to: 'ayse', label: T('HIT: Ali\'s orders', 'HIT: Ali\'nin siparişleri'), tone: 'crash', note: T('Same URL, so the CDN thinks it is the same response.', 'URL aynı, bu yüzden CDN cevabın da aynı olduğunu sanıyor.') },
        ],
        result: { tone: 'crash', text: T('For 5 minutes, everyone who opens the URL sees Ali\'s orders.', '5 dakika boyunca URL\'i açan herkes Ali\'nin siparişlerini görüyor.') },
      },
      fixed: {
        steps: [
          { from: 'ali', to: 'cdn', label: 'GET /me/orders', note: T('Ali opens his "my orders" page.', 'Ali "siparişlerim" sayfasını açıyor.') },
          { from: 'cdn', to: 'api', label: T('forward', 'ilet'), note: T('The CDN forwards it to our API.', 'CDN isteği bizim API\'ye iletiyor.') },
          { from: 'api', to: 'cdn', label: T('Ali\'s orders · private, ETag', 'Ali\'nin siparişleri · private, ETag'), tone: 'good', state: { cdn: { text: T('stores nothing', 'hiçbir şey saklamadı'), tone: 'good' } }, note: T('"private": only the user\'s own browser may keep a copy.', '"private": kopyayı sadece kullanıcının kendi tarayıcısı tutabilir.') },
          { from: 'cdn', to: 'ali', label: T('Ali\'s orders', 'Ali\'nin siparişleri'), note: T('Ali sees his own orders.', 'Ali kendi siparişlerini görüyor.') },
          { from: 'ayse', to: 'cdn', label: 'GET /me/orders', note: T('Ayşe opens the same address.', 'Ayşe aynı adresi açıyor.') },
          { from: 'cdn', to: 'api', label: T('forward', 'ilet'), note: T('The CDN has no copy (the answer was "private"), so it forwards Ayşe\'s request to our API too.', 'CDN\'de bir kopya yok (cevap "private" idi), bu yüzden Ayşe\'nin isteğini de bizim API\'ye iletiyor.') },
          { from: 'api', to: 'ayse', label: T('Ayşe\'s orders', 'Ayşe\'nin siparişleri'), tone: 'good', note: T('Ayşe sees her own orders.', 'Ayşe kendi siparişlerini görüyor.') },
          { from: 'ali', to: 'api', label: T('reload · If-None-Match', 'yenile · If-None-Match'), note: T('Ali refreshes the page. His browser asks "has my copy changed?" by sending its version tag (ETag).', 'Ali sayfayı yeniliyor. Tarayıcısı elindeki sürüm etiketini (ETag) göndererek "kopyam değişti mi?" diye soruyor.') },
          { from: 'api', to: 'ali', label: T('304, no body', '304, gövde yok'), tone: 'good', note: T('Nothing changed, so revalidation is cheap.', 'Hiçbir şey değişmedi, bu yüzden doğrulama ucuz.') },
        ],
        result: { tone: 'good', text: T('Personal data never sits in a shared cache; repeat visits still cost almost nothing.', 'Kişisel veri hiç ortak cache\'te durmuyor; tekrar ziyaretler yine neredeyse bedava.') },
      },
    },

    invalidation: {
      title: T('Two price updates at the same moment', 'Aynı anda iki fiyat güncellemesi'),
      actors: [
        { id: 'a', label: T('Write A', 'Yazma A') },
        { id: 'b', label: T('Write B', 'Yazma B') },
        { id: 'db', label: T('Database', 'Veritabanı'), state: T('price: 90', 'fiyat: 90') },
        { id: 'redis', label: 'Redis', state: T('price: 90', 'fiyat: 90') },
      ],
      broken: {
        steps: [
          { from: 'a', to: 'db', label: 'UPDATE price=100', note: T('Two admins update the same product\'s price at almost the same moment. A sets it to 100.', 'İki yönetici aynı ürünün fiyatını neredeyse aynı anda güncelliyor. A fiyatı 100 yapıyor.') },
          { from: 'b', to: 'db', label: 'UPDATE price=120', state: { db: T('price: 120', 'fiyat: 120') }, note: T('B commits last: the database says 120.', 'B en son commit ediyor: veritabanı 120 diyor.') },
          { from: 'b', to: 'redis', label: 'SET price 120', state: { redis: T('price: 120', 'fiyat: 120') }, note: T('B writes its new price into the cache too: 120. So far the cache and the database agree.', 'B yeni fiyatını cache\'e de yazıyor: 120. Buraya kadar cache ile veritabanı aynı şeyi söylüyor.') },
          { from: 'a', to: 'redis', label: T('SET price 100 (late)', 'SET price 100 (geç)'), tone: 'crash', state: { redis: { text: T('price: 100 ✗ no TTL', 'fiyat: 100 ✗ TTL yok'), tone: 'crash' } }, note: T('A\'s cache write arrives after B\'s: the cache order differs from the database order.', 'A\'nın cache yazması B\'ninkinden sonra geliyor: cache sırası veritabanı sırasından farklı.') },
        ],
        result: { tone: 'crash', text: T('The cache says 100, the database says 120, and with no TTL it stays wrong forever.', 'Cache 100, veritabanı 120 diyor ve TTL olmadığı için yanlış değer sonsuza kadar kalıyor.') },
      },
      fixed: {
        steps: [
          { from: 'a', to: 'db', label: 'UPDATE price=100', note: T('A sets the price to 100 in the database.', 'A veritabanında fiyatı 100 yapıyor.') },
          { from: 'b', to: 'db', label: 'UPDATE price=120', state: { db: T('price: 120', 'fiyat: 120') }, note: T('B sets it to 120, a moment later. The database now says 120.', 'B bir an sonra 120 yapıyor. Veritabanı artık 120 diyor.') },
          { from: 'b', to: 'redis', label: 'DEL price', tone: 'good', state: { redis: T('empty', 'boş') }, note: T('Writers delete the key instead of writing a value into it.', 'Yazanlar key\'e değer yazmak yerine key\'i siliyor.') },
          { from: 'a', to: 'redis', label: 'DEL price', tone: 'good', note: T('A also deletes the key. Deletes can arrive in any order; the result is the same: no copy in the cache.', 'A da key\'i siliyor. Silmeler hangi sırayla gelirse gelsin sonuç aynı: cache\'te kopya yok.') },
          { from: 'db', to: 'redis', label: T('next read: 120 · EX 300', 'sonraki okuma: 120 · EX 300'), tone: 'good', state: { redis: { text: T('price: 120', 'fiyat: 120'), tone: 'good' } }, note: T('The next time someone reads the price, it comes from the database (120) and is cached again, with a 5-minute time limit as a safety net.', 'Birisi fiyatı bir sonraki okuyuşunda fiyat veritabanından (120) geliyor ve güvenlik ağı olarak 5 dakikalık bir süre sınırıyla yeniden cache\'leniyor.') },
        ],
        result: { tone: 'good', text: T('Deletes can arrive in any order; the next read loads the committed value, and the TTL is a safety net.', 'Silmeler hangi sırayla gelirse gelsin sonraki okuma commit edilmiş değeri getiriyor; TTL de güvenlik ağı.') },
      },
    },

    'cache-key': {
      title: T('Tenant A, then tenant B opens the dashboard', 'Önce tenant A, sonra tenant B dashboard\'u açıyor'),
      actors: [
        { id: 'ta', label: 'Tenant A' },
        { id: 'tb', label: 'Tenant B' },
        { id: 'api', label: 'API' },
        { id: 'redis', label: 'Redis', state: T('empty', 'boş') },
      ],
      broken: {
        steps: [
          { from: 'ta', to: 'api', label: 'GET /dashboard', note: T('A user from company A opens the dashboard.', 'A şirketinden bir kullanıcı dashboard\'u açıyor.') },
          { from: 'api', to: 'redis', label: 'GET dashboard:stats', note: T('The key has no tenant in it.', 'Key\'in içinde tenant yok.') },
          { from: 'redis', to: 'api', label: 'MISS', tone: 'bad', note: T('There\'s no copy yet.', 'Henüz bir kopya yok.') },
          { from: 'api', to: 'redis', label: T('SET (A\'s revenue)', 'SET (A\'nın cirosu)'), state: { redis: { text: T('dashboard:stats = A', 'dashboard:stats = A'), tone: 'bad' } }, note: T('The API calculates company A\'s revenue and stores it under the key "dashboard:stats". The key says nothing about which company it belongs to.', 'API, A şirketinin cirosunu hesaplayıp "dashboard:stats" key\'iyle saklıyor. Key\'de bunun hangi şirkete ait olduğu yazmıyor.') },
          { from: 'api', to: 'ta', label: T('A\'s revenue', 'A\'nın cirosu'), note: T('The user from A sees their revenue. Correct so far.', 'A\'daki kullanıcı kendi cirosunu görüyor. Buraya kadar doğru.') },
          { from: 'tb', to: 'api', label: 'GET /dashboard', note: T('Now a user from company B opens the dashboard.', 'Şimdi B şirketinden bir kullanıcı dashboard\'u açıyor.') },
          { from: 'api', to: 'redis', label: 'GET dashboard:stats', note: T('The API looks up the same key, "dashboard:stats".', 'API aynı key\'e, "dashboard:stats"e bakıyor.') },
          { from: 'redis', to: 'api', label: T('HIT (A\'s data)', 'HIT (A\'nın verisi)'), tone: 'crash', note: T('It finds a copy and uses it, but that copy is company A\'s data.', 'Bir kopya buluyor ve kullanıyor, ama o kopya A şirketinin verisi.') },
          { from: 'api', to: 'tb', label: T('A\'s revenue ✗', 'A\'nın cirosu ✗'), tone: 'crash', note: T('Company B\'s user sees company A\'s revenue: another customer\'s confidential data.', 'B şirketinin kullanıcısı A şirketinin cirosunu görüyor: başka bir müşterinin gizli verisi.') },
        ],
        result: { tone: 'crash', text: T('For 60 s, tenant B sees another customer\'s revenue.', '60 sn boyunca tenant B başka bir müşterinin cirosunu görüyor.') },
      },
      fixed: {
        steps: [
          { from: 'ta', to: 'api', label: 'GET /dashboard', note: T('A user from company A opens the dashboard.', 'A şirketinden bir kullanıcı dashboard\'u açıyor.') },
          { from: 'api', to: 'redis', label: 'GET stats:v1:A:tr', note: T('Everything the response depends on is in the key: version, tenant, locale.', 'Cevabın bağlı olduğu her şey key\'de: versiyon, tenant, dil.') },
          { from: 'redis', to: 'api', label: 'MISS', tone: 'bad', note: T('There\'s no copy yet.', 'Henüz bir kopya yok.') },
          { from: 'api', to: 'redis', label: T('SET (A\'s revenue)', 'SET (A\'nın cirosu)'), state: { redis: T('stats:v1:A:tr', 'stats:v1:A:tr') }, note: T('The API stores company A\'s revenue under a key that includes the company and the language.', 'API, A şirketinin cirosunu şirketi ve dili de içeren bir key ile saklıyor.') },
          { from: 'api', to: 'ta', label: T('A\'s revenue', 'A\'nın cirosu'), tone: 'good', note: T('The user from A sees their revenue.', 'A\'daki kullanıcı kendi cirosunu görüyor.') },
          { from: 'tb', to: 'api', label: 'GET /dashboard', note: T('A user from company B opens the dashboard.', 'B şirketinden bir kullanıcı dashboard\'u açıyor.') },
          { from: 'api', to: 'redis', label: 'GET stats:v1:B:tr', note: T('The API looks up company B\'s own key, which is different from A\'s.', 'API, B şirketinin kendi key\'ine bakıyor; bu A\'nınkinden farklı.') },
          { from: 'redis', to: 'api', label: T('MISS (different key)', 'MISS (farklı key)'), tone: 'good', state: { redis: { text: T('A:tr · B:tr', 'A:tr · B:tr'), tone: 'good' } }, note: T('There\'s no copy for B yet, so A\'s data can\'t be served by mistake.', 'B için henüz bir kopya yok, bu yüzden A\'nın verisi yanlışlıkla verilemez.') },
          { from: 'api', to: 'tb', label: T('B\'s revenue', 'B\'nin cirosu'), tone: 'good', note: T('The API calculates and returns company B\'s own revenue.', 'API, B şirketinin kendi cirosunu hesaplayıp dönüyor.') },
        ],
        result: { tone: 'good', text: T('Separate entries per tenant: a cache hit can never cross customers.', 'Tenant başına ayrı kayıt: cache hit hiçbir zaman müşteriler arasında geçmiyor.') },
      },
    },

    stampede: {
      title: T('Cache stampede: the TTL expires under load', 'Cache stampede: yük altındayken TTL doluyor'),
      actors,
      broken: {
        steps: [
          ...start,
          { from: 'api', to: 'db', n: 500, label: T('SELECT … (2 s)', 'SELECT … (2 sn)'), tone: 'crash', state: { db: { text: 'CPU 100%', tone: 'crash' } }, note: T('500 identical 2-second queries hit the database together.', '500 aynı 2 saniyelik sorgu veritabanına birlikte gidiyor.') },
          { from: 'db', to: 'api', n: 500, label: 'timeout', tone: 'crash', note: T('Every one of those requests is still waiting; the database is overwhelmed and the queries time out.', 'O isteklerin hepsi hâlâ bekliyor; veritabanı boğuluyor ve sorgular timeout alıyor.') },
          { from: 'api', to: 'users', n: 500, label: '504 Gateway Timeout', tone: 'crash', state: { redis: { text: T('popular: still empty', 'popular: hâlâ boş'), tone: 'crash' } }, note: T('All 500 users get an error page.', '500 kullanıcının hepsi bir hata sayfası görüyor.') },
        ],
        result: { tone: 'crash', text: T('No query finishes, so the cache never refills: the next second starts the same storm.', 'Hiçbir sorgu bitmiyor, cache hiç dolmuyor: bir sonraki saniye aynı fırtına yeniden başlıyor.') },
      },
      fixed: {
        steps: [
          ...start,
          { from: 'api', to: 'api', label: T('single-flight: 1 loads, 499 wait', 'single-flight: 1 yükler, 499 bekler'), tone: 'good', state: { api: T('1 loading · 499 waiting', '1 yüklüyor · 499 bekliyor') }, note: T('Same key, so every request joins the one query already in flight.', 'Key aynı, yani her istek zaten yolda olan tek sorguya katılıyor.') },
          { from: 'api', to: 'db', n: 1, label: T('SELECT … (2 s)', 'SELECT … (2 sn)'), tone: 'good', state: { db: { text: 'CPU 8%', tone: 'good' } }, note: T('Only one query goes to the database. Its CPU stays low.', 'Veritabanına sadece tek bir sorgu gidiyor. CPU\'su düşük kalıyor.') },
          { from: 'db', to: 'api', label: 'rows', tone: 'good', note: T('The database returns the list.', 'Veritabanı listeyi dönüyor.') },
          { from: 'api', to: 'redis', label: T('SET EX 300+jitter', 'SET EX 300+jitter'), tone: 'good', state: { redis: { text: T('popular: fresh', 'popular: taze'), tone: 'good' } }, note: T('The TTL gets random jitter so keys don\'t all expire in the same second.', 'TTL\'e rastgele jitter ekleniyor ki key\'ler aynı saniyede düşmesin.') },
          { from: 'api', to: 'users', n: 500, label: '200 OK', tone: 'good', state: { api: '' }, note: T('All 500 waiting requests get the same result, and the cache is full again for the next users.', 'Bekleyen 500 isteğin hepsi aynı sonucu alıyor ve cache sonraki kullanıcılar için tekrar dolu.') },
        ],
        result: { tone: 'good', text: T('One database query serves all 500 users, and the cache is full again.', 'Tek veritabanı sorgusu 500 kullanıcının hepsine yetiyor ve cache yeniden dolu.') },
      },
    },
  };
})();
