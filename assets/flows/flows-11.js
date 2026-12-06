/* Case 11 flows (rendered by assets/flow.js). Texts { en, tr }. Times are illustrative.
 * Every step has a plain-language note: what happens, and why it matters. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['11'] = {
    'circuit-breaker': {
      title: T('The rates service has crashed; 100 users a second open checkout', 'Kur servisi çöktü; saniyede 100 kullanıcı ödeme sayfasını açıyor'),
      actors: [
        { id: 'users', label: T('Users', 'Kullanıcılar') },
        { id: 'api', label: T('Our API', 'Bizim API'), state: T('breaker: closed', 'breaker: kapalı') },
        { id: 'rates', label: T('Rates service', 'Kur servisi'), state: { text: T('crashed', 'çökük'), tone: 'crash' } },
      ],
      broken: {
        steps: [
          { from: 'users', to: 'api', n: 100, label: 'GET /checkout', note: T('100 users open the checkout page in the same second. To build it, our API needs the exchange rates.', 'Aynı saniyede 100 kullanıcı ödeme sayfasını açıyor. Sayfayı hazırlamak için bizim API\'nin döviz kurlarına ihtiyacı var.') },
          { from: 'api', to: 'rates', n: 300, label: T('3 attempts each', 'her biri 3 deneme'), tone: 'bad', note: T('For every user, the API calls the crashed rates service 3 times (1 try + 2 retries), waiting 2 seconds each time. 100 users × 3 = 300 calls to a service that is down.', 'API her kullanıcı için çökük kur servisini 3 kez çağırıyor (1 deneme + 2 tekrar) ve her seferinde 2 saniye bekliyor. 100 kullanıcı × 3 = çökük bir servise 300 çağrı.') },
          { from: 'rates', to: 'api', n: 300, label: T('no answer → timeout', 'cevap yok → timeout'), tone: 'crash', state: { api: { text: T('600 requests stuck', '600 istek takılı'), tone: 'crash' } }, note: T('No answer comes back. Each user\'s request is stuck in our API for 6 seconds, and new users keep arriving: soon 600 requests are stuck at once, filling our server.', 'Hiç cevap gelmiyor. Her kullanıcının isteği bizim API\'de 6 saniye takılı kalıyor ve yeni kullanıcılar gelmeye devam ediyor: kısa sürede aynı anda 600 istek takılı kalıyor ve sunucumuzu dolduruyor.') },
          { from: 'api', to: 'users', n: 100, label: T('error after 6 s', '6 sn sonra hata'), tone: 'crash', note: T('After 6 seconds of waiting, every user still gets an error page.', '6 saniye bekledikten sonra her kullanıcı yine bir hata sayfası görüyor.') },
          { from: 'users', to: 'api', n: 100, label: T('the next second: same again', 'sonraki saniye: yine aynı'), tone: 'crash', note: T('Nothing remembers the last failure, so the next second repeats it all. The crashed service keeps getting three times the normal traffic and can\'t recover.', 'Hiçbir şey son hatayı hatırlamıyor, bu yüzden bir sonraki saniye hepsi tekrarlanıyor. Çökük servis normal trafiğin üç katını almaya devam ediyor ve toparlanamıyor.') },
        ],
        result: { tone: 'crash', text: T('Result: every user waits 6 seconds for an error, and our own server fills up with stuck requests.', 'Sonuç: her kullanıcı bir hata için 6 saniye bekliyor ve bizim sunucumuz takılı isteklerle doluyor.') },
      },
      fixed: {
        steps: [
          { from: 'users', to: 'api', n: 10, label: 'GET /checkout', note: T('The first users arrive. The breaker is "closed", which means calls go through normally.', 'İlk kullanıcılar geliyor. Breaker "kapalı", yani çağrılar normal şekilde geçiyor.') },
          { from: 'api', to: 'rates', n: 10, label: T('wait at most 2 s', 'en fazla 2 sn bekle'), tone: 'bad', note: T('The API calls the rates service for them.', 'API onlar için kur servisini çağırıyor.') },
          { from: 'rates', to: 'api', n: 10, label: T('no answer → timeout', 'cevap yok → timeout'), tone: 'bad', note: T('All 10 calls time out. The breaker counts each failure.', '10 çağrının hepsi timeout alıyor. Breaker her hatayı sayıyor.') },
          { from: 'api', to: 'api', label: T('10 of 10 failed → breaker OPEN', '10\'da 10 hata → breaker AÇIK'), tone: 'crash', state: { api: { text: T('breaker: open', 'breaker: açık'), tone: 'crash' } }, note: T('More than half of the recent calls failed, so the breaker "opens": from now on it doesn\'t call the rates service at all.', 'Son çağrıların yarısından fazlası başarısız oldu, bu yüzden breaker "açılıyor": artık kur servisini hiç çağırmıyor.') },
          { from: 'users', to: 'api', n: 90, label: 'GET /checkout', note: T('The other 90 users arrive.', 'Diğer 90 kullanıcı geliyor.') },
          { from: 'api', to: 'users', n: 90, label: T('rates from 5 min ago, in 1 ms', '5 dk önceki kurlar, 1 ms\'de'), tone: 'good', note: T('Nobody waits: each gets the rates saved 5 minutes ago, marked "may be out of date", within a millisecond. The crashed service receives nothing and can recover.', 'Kimse beklemiyor: her biri 5 dakika önce kaydedilmiş kurları "güncel olmayabilir" notuyla 1 milisaniye içinde alıyor. Çökük servis hiç istek almıyor ve toparlanabiliyor.') },
          { from: 'api', to: 'api', label: T('30 s later → try once', '30 sn sonra → bir kez dene'), state: { api: T('breaker: half-open', 'breaker: yarı açık'), rates: { text: T('back up', 'düzeldi'), tone: 'good' } }, note: T('After 30 seconds the breaker becomes "half-open": it will let a single trial call through to see if the service is back.', '30 saniye sonra breaker "yarı açık" oluyor: servis düzeldi mi diye tek bir deneme çağrısının geçmesine izin verecek.') },
          { from: 'api', to: 'rates', label: T('1 trial call', '1 deneme çağrısı'), note: T('One trial call goes to the rates service.', 'Kur servisine tek bir deneme çağrısı gidiyor.') },
          { from: 'rates', to: 'api', label: '200 OK', tone: 'good', state: { api: { text: T('breaker: closed', 'breaker: kapalı'), tone: 'good' } }, note: T('It answers. The breaker "closes" again and everything works normally, without anyone having to do anything.', 'Cevap veriyor. Breaker tekrar "kapanıyor" ve kimsenin bir şey yapmasına gerek kalmadan her şey normal çalışıyor.') },
        ],
        result: { tone: 'good', text: T('Result: users get an answer in milliseconds instead of an error after 6 seconds, and the crashed service gets room to recover.', 'Sonuç: kullanıcılar 6 saniye sonra hata yerine milisaniyeler içinde cevap alıyor, çökük servis de toparlanacak alan buluyor.') },
      },
    },

    fallback: {
      title: T('The pricing service is down: what do we show?', 'Fiyat servisi çökük: ne gösterelim?'),
      actors: [
        { id: 'user', label: T('Customer', 'Müşteri') },
        { id: 'api', label: T('Our API', 'Bizim API'), state: { text: T('pricing breaker: open', 'fiyat breaker\'ı: açık'), tone: 'bad' } },
        { id: 'cache', label: T('Saved prices', 'Kayıtlı fiyatlar') },
        { id: 'orders', label: T('Orders', 'Siparişler') },
      ],
      broken: {
        steps: [
          { from: 'user', to: 'api', label: T('price of product 42?', '42 numaralı ürünün fiyatı?'), note: T('A customer opens a product page. The pricing service is down and its breaker is open, so the API must use its backup plan.', 'Bir müşteri ürün sayfasını açıyor. Fiyat servisi çökük ve breaker\'ı açık, bu yüzden API yedek planını kullanmak zorunda.') },
          { from: 'api', to: 'api', label: T('backup plan: price = 0', 'yedek plan: fiyat = 0'), tone: 'crash', note: T('The backup plan was written as "never show an error", so it simply returns a price of 0.', 'Yedek plan "asla hata gösterme" diye yazılmış, bu yüzden fiyat olarak doğrudan 0 dönüyor.') },
          { from: 'api', to: 'user', label: '₺0', tone: 'crash', note: T('The customer sees the product for free.', 'Müşteri ürünü bedava görüyor.') },
          { from: 'user', to: 'api', label: T('buy 3', '3 tane al'), note: T('Naturally, they buy three.', 'Doğal olarak 3 tane alıyor.') },
          { from: 'api', to: 'orders', label: T('order total ₺0', 'sipariş tutarı ₺0'), tone: 'crash', state: { orders: { text: T('order 9182: ₺0', 'sipariş 9182: ₺0'), tone: 'crash' } }, note: T('The order is saved with a total of 0. No error was logged anywhere, so nobody notices until the accounts don\'t add up.', 'Sipariş 0 tutarla kaydediliyor. Hiçbir yerde hata loglanmadığı için muhasebe tutmayana kadar kimse fark etmiyor.') },
        ],
        result: { tone: 'crash', text: T('Result: the page "works", but products are being sold for free.', 'Sonuç: sayfa "çalışıyor" ama ürünler bedavaya satılıyor.') },
      },
      fixed: {
        steps: [
          { from: 'user', to: 'api', label: T('price of product 42?', '42 numaralı ürünün fiyatı?'), note: T('Same situation: the pricing service is down.', 'Aynı durum: fiyat servisi çökük.') },
          { from: 'api', to: 'cache', label: T('saved price of 42?', '42\'nin kayıtlı fiyatı?'), note: T('The backup plan first looks for a price saved earlier.', 'Yedek plan önce daha önce kaydedilmiş bir fiyat arıyor.') },
          { from: 'cache', to: 'api', label: T('₺1,249 (saved 3 min ago)', '₺1.249 (3 dk önce kaydedildi)'), tone: 'good', note: T('There is one, and it\'s only 3 minutes old, so it\'s safe to use.', 'Var ve sadece 3 dakikalık, bu yüzden kullanmak güvenli.') },
          { from: 'api', to: 'user', label: T('₺1,249 · "price as of 3 min ago"', '₺1.249 · "3 dk önceki fiyat"'), tone: 'good', note: T('The customer sees the real price, with a note that it may be a few minutes old.', 'Müşteri gerçek fiyatı, birkaç dakika eski olabileceği notuyla görüyor.') },
          { from: 'user', to: 'api', label: T('price of product 77?', '77 numaralı ürünün fiyatı?'), note: T('Another customer opens a different product.', 'Başka bir müşteri farklı bir ürün açıyor.') },
          { from: 'api', to: 'cache', label: T('saved price of 77?', '77\'nin kayıtlı fiyatı?'), note: T('The API looks for a saved price for product 77.', 'API 77 numaralı ürün için kayıtlı bir fiyat arıyor.') },
          { from: 'cache', to: 'api', label: T('none recent enough', 'yeterince yeni yok'), tone: 'bad', note: T('This time there\'s no recent saved price.', 'Bu sefer yeni sayılabilecek kayıtlı bir fiyat yok.') },
          { from: 'api', to: 'user', label: T('"can\'t load the price right now"', '"fiyat şu an yüklenemiyor"'), tone: 'good', note: T('Instead of guessing, the API says so honestly, and the page disables the "Buy" button until the price is back.', 'API tahmin etmek yerine bunu dürüstçe söylüyor ve sayfa, fiyat gelene kadar "Satın al" butonunu pasif yapıyor.') },
        ],
        result: { tone: 'good', text: T('Result: slightly old prices where that\'s safe, an honest message where it isn\'t; never a made-up price.', 'Sonuç: güvenli olduğu yerde biraz eski fiyat, olmadığı yerde dürüst bir mesaj; asla uydurma bir fiyat yok.') },
      },
    },

    bulkhead: {
      type: 'timeline',
      title: T('10 yearly reports are opened while customers are paying', 'Müşteriler ödeme yaparken 10 yıllık rapor açılıyor'),
      end: 8000,
      ticks: [0, 2000, 4000, 6000, 8000],
      broken: {
        lanes: [
          { id: 'pool', label: T('10 DB connections', '10 DB bağlantısı') },
          { id: 'checkout', label: T('Payment', 'Ödeme') },
        ],
        steps: [
          { lane: 'pool', start: 0, end: 8000, label: T('all 10 used by reports', '10\'u da raporlarda'), tone: 'crash', note: T('Reports and payments share the same 10 database connections. Each yearly report takes 60 seconds, and 10 of them take all 10 connections.', 'Raporlar ve ödemeler aynı 10 veritabanı bağlantısını paylaşıyor. Her yıllık rapor 60 saniye sürüyor ve 10 rapor 10 bağlantının hepsini alıyor.') },
          { lane: 'checkout', start: 1000, end: 3000, label: T('waiting for a free connection', 'boş bağlantı bekliyor'), tone: 'bad', wait: true, marker: { at: 3000, label: T('gives up → error', 'vazgeçiyor → hata'), tone: 'crash' }, note: T('A customer tries to pay. The payment needs a database connection, but there is none free. It waits 2 seconds, then fails.', 'Bir müşteri ödeme yapmaya çalışıyor. Ödemenin bir veritabanı bağlantısına ihtiyacı var ama boş bağlantı yok. 2 saniye bekleyip başarısız oluyor.') },
          { lane: 'checkout', start: 4000, end: 6000, label: T('the next customer waits too', 'sıradaki müşteri de bekliyor'), tone: 'bad', wait: true, marker: { at: 6000, label: T('error again', 'yine hata'), tone: 'crash', row: 1 }, note: T('Every payment during the reports fails the same way.', 'Raporlar sürerken her ödeme aynı şekilde başarısız oluyor.') },
        ],
        result: { tone: 'crash', text: T('Result: the heaviest feature (reports) took down the most important one (payments).', 'Sonuç: en ağır özellik (raporlar), en önemli özelliği (ödeme) çökertti.') },
      },
      fixed: {
        lanes: [
          { id: 'reports', label: T('3 report connections', '3 rapor bağlantısı') },
          { id: 'queue', label: T('Report line (max 5)', 'Rapor sırası (en fazla 5)') },
          { id: 'app', label: T('12 payment connections', '12 ödeme bağlantısı') },
        ],
        steps: [
          { lane: 'reports', start: 0, end: 8000, label: T('3 reports running', '3 rapor çalışıyor'), tone: 'plain', note: T('Reports now have their own small "compartment": at most 3 connections. The first 3 reports run.', 'Raporların artık kendi küçük "bölmesi" var: en fazla 3 bağlantı. İlk 3 rapor çalışıyor.') },
          { lane: 'queue', start: 0, end: 8000, label: T('5 waiting their turn', '5\'i sırasını bekliyor'), tone: 'plain', wait: true, note: T('The next 5 wait in a line until a report connection frees up.', 'Sonraki 5 rapor, bir rapor bağlantısı boşalana kadar sırada bekliyor.') },
          { marker: { at: 50, label: T('the last 2: "try again later"', 'son 2 tanesi: "sonra tekrar dene"'), tone: 'bad' }, note: T('The line is full too, so the last 2 reports are told right away to try again later, instead of piling up.', 'Sıra da dolu, bu yüzden son 2 rapora yığılmak yerine hemen "sonra tekrar dene" deniyor.') },
          { blocks: [1000, 2500, 4000, 5500, 7000].map((t) => ({ lane: 'app', start: t, end: t + 120, label: '', tone: 'good' })), marker: { at: 1120, label: T('payments go through in ~40 ms', 'ödemeler ~40 ms\'de geçiyor'), tone: 'good', row: 1 }, note: T('Payments use their own 12 connections, which reports can\'t touch. Every payment goes through quickly.', 'Ödemeler, raporların dokunamadığı kendi 12 bağlantısını kullanıyor. Her ödeme hızlıca geçiyor.') },
        ],
        result: { tone: 'good', text: T('Result: reports may have to wait a little, but payments don\'t even notice them.', 'Sonuç: raporlar biraz beklemek zorunda kalabiliyor ama ödemeler onları fark etmiyor bile.') },
      },
    },

    isolation: {
      title: T('One dashboard card receives bad data', 'Dashboard\'daki bir kart bozuk veri alıyor'),
      actors: [
        { id: 'page', label: T('Dashboard page', 'Dashboard sayfası') },
        { id: 'sales', label: T('Sales card', 'Satış kartı') },
        { id: 'reviews', label: T('Reviews card', 'Yorum kartı') },
        { id: 'stock', label: T('Stock card', 'Stok kartı') },
      ],
      broken: {
        steps: [
          { from: 'page', to: 'sales', label: T('draw', 'çiz'), state: { sales: { text: T('shown', 'görünüyor'), tone: 'good' } }, note: T('The page draws its cards one by one. The sales card appears fine.', 'Sayfa kartlarını tek tek çiziyor. Satış kartı sorunsuz görünüyor.') },
          { from: 'page', to: 'reviews', label: T('draw', 'çiz'), note: T('Next, the reviews card.', 'Sıradaki: yorum kartı.') },
          { from: 'reviews', to: 'reviews', label: T('a review has no author → error', 'bir yorumun yazarı yok → hata'), tone: 'crash', note: T('One review arrived without an author. The card tries to show the author\'s name and throws an error.', 'Bir yorum yazarsız gelmiş. Kart yazarın adını göstermeye çalışırken hata fırlatıyor.') },
          { from: 'reviews', to: 'page', label: T('nobody catches it', 'kimse yakalamıyor'), tone: 'crash', note: T('Nothing around the card catches the error, so it travels up to the whole page.', 'Kartın etrafında hatayı yakalayan bir şey yok, bu yüzden hata bütün sayfaya kadar çıkıyor.') },
          { from: 'page', to: 'page', label: T('the whole page disappears', 'bütün sayfa kayboluyor'), tone: 'crash', state: { sales: { text: T('gone', 'gitti'), tone: 'crash' }, reviews: { text: T('gone', 'gitti'), tone: 'crash' }, stock: { text: T('never drawn', 'hiç çizilmedi'), tone: 'crash' } }, note: T('React removes everything: the user sees a blank page. The sales and stock cards had nothing wrong with them.', 'React her şeyi kaldırıyor: kullanıcı beyaz bir sayfa görüyor. Satış ve stok kartlarının hiçbir sorunu yoktu.') },
        ],
        result: { tone: 'crash', text: T('Result: the least important card took down the parts that were working.', 'Sonuç: en önemsiz kart, çalışan kısımları da götürdü.') },
      },
      fixed: {
        steps: [
          { from: 'page', to: 'sales', label: T('draw', 'çiz'), state: { sales: { text: T('shown', 'görünüyor'), tone: 'good' } }, note: T('Same page, but now each card is wrapped in its own "error boundary".', 'Aynı sayfa, ama artık her kart kendi "hata sınırı" (error boundary) içinde.') },
          { from: 'page', to: 'reviews', label: T('draw', 'çiz'), note: T('Next, the reviews card.', 'Sıradaki: yorum kartı.') },
          { from: 'reviews', to: 'reviews', label: T('a review has no author → error', 'bir yorumun yazarı yok → hata'), tone: 'bad', note: T('The reviews card throws the same error.', 'Yorum kartı aynı hatayı fırlatıyor.') },
          { from: 'reviews', to: 'reviews', label: T('caught: "Couldn\'t load · Try again"', 'yakalandı: "Yüklenemedi · Tekrar dene"'), tone: 'good', state: { reviews: { text: T('error message', 'hata mesajı'), tone: 'bad' } }, note: T('This time the boundary around the card catches it and shows a small message with a "Try again" button, only in that card\'s place.', 'Bu sefer kartın etrafındaki sınır hatayı yakalıyor ve sadece o kartın yerinde "Tekrar dene" butonlu küçük bir mesaj gösteriyor.') },
          { from: 'page', to: 'stock', label: T('draw', 'çiz'), tone: 'good', state: { stock: { text: T('shown', 'görünüyor'), tone: 'good' } }, note: T('The rest of the page carries on: the stock card appears normally.', 'Sayfanın geri kalanı devam ediyor: stok kartı normal şekilde görünüyor.') },
        ],
        result: { tone: 'good', text: T('Result: one card shows an error with "Try again"; the rest of the dashboard works.', 'Sonuç: bir kart "Tekrar dene" ile hata gösteriyor; dashboard\'un geri kalanı çalışıyor.') },
      },
    },
  };
})();
