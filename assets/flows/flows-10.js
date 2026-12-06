/* Case 10 flows (rendered by assets/flow.js). Texts { en, tr }. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['10'] = {
    deadline: {
      title: T('Three "safe" 5-second timeouts inside a 5-second request', '5 saniyelik istekte üç "güvenli" 5 saniyelik timeout'),
      actors: [
        { id: 'lb', label: T('Load balancer', 'Load balancer'), state: T('waits 5 s', '5 sn bekler') },
        { id: 'api', label: 'API', state: 't = 0' },
        { id: 'db', label: 'DB' },
        { id: 'search', label: 'Search' },
        { id: 'llm', label: 'LLM' },
      ],
      broken: {
        steps: [
          { from: 'lb', to: 'api', label: 'request', note: T('A request arrives through the load balancer. The load balancer will wait at most 5 seconds for an answer.', 'Load balancer üzerinden bir istek geliyor. Load balancer bir cevap için en fazla 5 saniye bekleyecek.') },
          { from: 'api', to: 'db', label: 'timeout 5 s', note: T('The API asks the database, with its own "safe" 5-second timeout.', 'API veritabanına soruyor; kendi "güvenli" 5 saniyelik timeout\'uyla.') },
          { from: 'db', to: 'api', label: T('4 s', '4 sn'), state: { api: 't = 4 s' }, note: T('The database answers after 4 seconds. Within its own 5 s, so no timeout fires, but 4 of the 5 seconds are already gone.', 'Veritabanı 4 saniye sonra cevap veriyor. Kendi 5 saniyesinin içinde olduğu için timeout tetiklenmiyor, ama 5 saniyenin 4\'ü çoktan gitti.') },
          { from: 'api', to: 'search', label: 'timeout 5 s', note: T('Next the API calls the search service, again with a fresh 5-second timeout, as if no time had passed.', 'Sonra API arama servisini çağırıyor; sanki hiç zaman geçmemiş gibi yine sıfırdan 5 saniyelik bir timeout ile.') },
          { from: 'lb', to: 'lb', label: T('504 at 5 s', '5. sn\'de 504'), tone: 'crash', state: { lb: { text: T('gave up', 'vazgeçti'), tone: 'crash' } }, note: T('The user already got an error, but the API keeps working.', 'Kullanıcı hatayı çoktan aldı ama API çalışmaya devam ediyor.') },
          { from: 'search', to: 'api', label: T('4 s', '4 sn'), state: { api: 't = 8 s' }, note: T('Search answers after another 4 seconds. The API is now at 8 seconds, still working.', 'Arama 4 saniye daha sonra cevap veriyor. API şu an 8. saniyede ve hâlâ çalışıyor.') },
          { from: 'api', to: 'llm', label: 'timeout 5 s', note: T('Then the LLM, with yet another 5-second timeout.', 'Sonra LLM, yine 5 saniyelik ayrı bir timeout ile.') },
          { from: 'llm', to: 'api', label: T('4 s', '4 sn'), state: { api: { text: 't = 12 s', tone: 'crash' } }, note: T('The LLM answers after 4 more seconds: 12 seconds in total.', 'LLM 4 saniye daha sonra cevap veriyor: toplam 12 saniye.') },
          { from: 'api', to: 'lb', label: T('200 at 12 s', '12. sn\'de 200'), tone: 'crash', lost: true, note: T('The API sends its answer at 12 s, but the load balancer gave up at 5 s. Nobody receives it; 7 seconds of work were wasted.', 'API cevabını 12. saniyede gönderiyor ama load balancer 5. saniyede vazgeçmişti. Cevabı kimse almıyor; 7 saniyelik iş boşa gitti.') },
        ],
        result: { tone: 'crash', text: T('Every call respected its own timeout; the request took 12 s and the answer went to nobody.', 'Her çağrı kendi timeout\'una uydu; istek 12 sn sürdü ve cevap kimseye gitmedi.') },
      },
      fixed: {
        steps: [
          { from: 'lb', to: 'api', label: T('request · deadline 5 s', 'istek · deadline 5 sn'), note: T('The request arrives, and the API sets one deadline for the whole request: everything must be done within 5 seconds.', 'İstek geliyor ve API bütün istek için tek bir son tarih (deadline) koyuyor: her şey 5 saniye içinde bitmeli.') },
          { from: 'api', to: 'db', label: 'min(1.5 s, left)', note: T('The database gets at most 1.5 seconds, or less if less time is left.', 'Veritabanına en fazla 1.5 saniye veriliyor; daha az süre kaldıysa daha azı.') },
          { from: 'db', to: 'api', label: T('1 s', '1 sn'), tone: 'good', state: { api: T('left 4 s', 'kalan 4 sn') }, note: T('The database answers in 1 second. 4 seconds of the budget remain.', 'Veritabanı 1 saniyede cevap veriyor. Bütçeden 4 saniye kaldı.') },
          { from: 'api', to: 'search', label: 'min(1.5 s, left)', note: T('Search also gets at most 1.5 seconds.', 'Aramaya da en fazla 1.5 saniye veriliyor.') },
          { from: 'search', to: 'api', label: T('aborted at 1.5 s', '1.5 sn\'de iptal'), tone: 'bad', state: { api: T('left 2.5 s', 'kalan 2.5 sn') }, note: T('A slow dependency is cut off instead of eating the whole budget.', 'Yavaş bağımlılık bütün bütçeyi yemek yerine kesiliyor.') },
          { from: 'api', to: 'llm', label: T('signal = remaining 2.5 s', 'signal = kalan 2.5 sn'), note: T('The LLM gets whatever is left: 2.5 seconds.', 'LLM\'e kalan süre veriliyor: 2.5 saniye.') },
          { from: 'llm', to: 'api', label: T('2 s', '2 sn'), tone: 'good', state: { api: { text: 't = 4.5 s', tone: 'good' } }, note: T('The LLM answers in 2 seconds.', 'LLM 2 saniyede cevap veriyor.') },
          { from: 'api', to: 'lb', label: T('200 at 4.5 s (no search)', '4.5. sn\'de 200 (aramasız)'), tone: 'good', note: T('The answer (without search results) reaches the user at 4.5 s, before the load balancer\'s limit. Nothing is left running after the deadline.', 'Cevap (arama sonuçları olmadan) 4.5. saniyede, load balancer\'ın sınırından önce kullanıcıya ulaşıyor. Deadline\'dan sonra çalışmaya devam eden hiçbir şey kalmıyor.') },
        ],
        result: { tone: 'good', text: T('One deadline shared by every call: answer (or fail) within 5 s, no work for nobody.', 'Bütün çağrıların paylaştığı tek deadline: 5 sn içinde cevap (ya da hata), kimse için boşa iş yok.') },
      },
    },

    'what-to-retry': {
      title: T('A generic "retry everything 3 times" wrapper', 'Genel "her şeyi 3 kez tekrar dene" sarmalayıcısı'),
      actors: [
        { id: 'client', label: T('Client', 'Client') },
        { id: 'api', label: 'API' },
        { id: 'pay', label: T('Payment', 'Ödeme'), state: T('charges: 0', 'çekim: 0') },
      ],
      broken: {
        steps: [
          { from: 'client', to: 'api', label: 'GET /users/9', note: T('The client asks for user 9, who doesn\'t exist.', 'Client 9 numaralı kullanıcıyı istiyor; böyle bir kullanıcı yok.') },
          { from: 'api', to: 'client', label: '404', tone: 'bad', note: T('The API answers 404: not found. This won\'t change no matter how often you ask.', 'API 404 dönüyor: bulunamadı. Kaç kez sorarsan sor bu değişmeyecek.') },
          { from: 'client', to: 'client', label: T('retries the 404 three times', '404\'ü 3 kez tekrar deniyor'), tone: 'bad', note: T('A permanent error takes three times longer to surface.', 'Kalıcı bir hata 3 kat geç ortaya çıkıyor.') },
          { from: 'client', to: 'api', label: 'POST /payments', note: T('Next the client makes a payment.', 'Sonra client bir ödeme yapıyor.') },
          { from: 'api', to: 'pay', label: T('charge ₺100', '₺100 çek'), state: { pay: T('charges: 1', 'çekim: 1') }, note: T('The API charges the card 100. The payment succeeds.', 'API karttan 100 TL çekiyor. Ödeme başarılı.') },
          { from: 'api', to: 'client', label: '200', tone: 'bad', lost: true, note: T('But the answer is lost on the way back. The client doesn\'t know the payment went through.', 'Ama cevap geri dönerken yolda kayboluyor. Client ödemenin gerçekleştiğini bilmiyor.') },
          { from: 'client', to: 'api', label: T('POST /payments (retry)', 'POST /payments (tekrar)'), note: T('The generic wrapper retries every error, so it sends the payment again.', 'Genel sarmalayıcı her hatayı tekrar denediği için ödemeyi yeniden gönderiyor.') },
          { from: 'api', to: 'pay', label: T('charge ₺100', '₺100 çek'), tone: 'crash', state: { pay: { text: T('charges: 2', 'çekim: 2'), tone: 'crash' } }, note: T('The card is charged a second time. The customer has paid twice.', 'Karttan ikinci kez para çekiliyor. Müşteri iki kez ödemiş oldu.') },
        ],
        result: { tone: 'crash', text: T('A timed-out POST was blindly retried: the customer paid twice.', 'Timeout olan POST körü körüne tekrarlandı: müşteri iki kez ödedi.') },
      },
      fixed: {
        steps: [
          { from: 'client', to: 'api', label: 'GET /users/9', note: T('The client asks for user 9, who doesn\'t exist.', 'Client 9 numaralı kullanıcıyı istiyor; böyle bir kullanıcı yok.') },
          { from: 'api', to: 'client', label: '404', tone: 'bad', note: T('The API answers 404.', 'API 404 dönüyor.') },
          { from: 'client', to: 'client', label: T('4xx: permanent, no retry', '4xx: kalıcı, tekrar yok'), tone: 'good', note: T('A 4xx answer is permanent, so it isn\'t retried. The user sees "not found" right away.', '4xx cevabı kalıcıdır, bu yüzden tekrar denenmiyor. Kullanıcı "bulunamadı"yı hemen görüyor.') },
          { from: 'client', to: 'api', label: 'POST · Key: k1', note: T('The payment is sent with an idempotency key, k1: a label that says "this is one payment attempt".', 'Ödeme bir idempotency key ile gönderiliyor (k1): "bu tek bir ödeme denemesidir" diyen bir etiket.') },
          { from: 'api', to: 'pay', label: T('charge (key k1)', 'çek (key k1)'), state: { pay: T('charges: 1', 'çekim: 1') }, note: T('The payment service charges the card and remembers key k1.', 'Ödeme servisi karttan çekiyor ve k1 key\'ini hatırlıyor.') },
          { from: 'api', to: 'client', label: '200', tone: 'bad', lost: true, note: T('The answer is lost on the way back again.', 'Cevap yine dönüşte kayboluyor.') },
          { from: 'client', to: 'api', label: T('POST · Key: k1 (retry)', 'POST · Key: k1 (tekrar)'), note: T('A POST is retried only because it carries an idempotency key.', 'POST sadece idempotency key taşıdığı için tekrar deneniyor.') },
          { from: 'api', to: 'pay', label: T('charge (key k1)', 'çek (key k1)'), note: T('The payment service sees key k1 again.', 'Ödeme servisi k1 key\'ini tekrar görüyor.') },
          { from: 'pay', to: 'api', label: T('already done', 'zaten yapıldı'), tone: 'good', state: { pay: { text: T('charges: 1', 'çekim: 1'), tone: 'good' } }, note: T('It knows this payment was already made, so it doesn\'t charge again; it just returns the earlier result.', 'Bu ödemenin zaten yapıldığını biliyor, bu yüzden tekrar çekmiyor; sadece önceki sonucu dönüyor.') },
          { from: 'api', to: 'client', label: '200', tone: 'good', note: T('The client gets its answer. The card was charged exactly once.', 'Client cevabını alıyor. Karttan tam olarak bir kez çekildi.') },
        ],
        result: { tone: 'good', text: T('Only transient errors are retried, and only when retrying is safe.', 'Sadece geçici hatalar tekrar deneniyor, o da sadece güvenliyse.') },
      },
    },

    backoff: {
      title: T('1,000 clients hit a struggling service', '1.000 client zorlanan bir servise yükleniyor'),
      actors: [
        { id: 'clients', label: T('1,000 clients', '1.000 client') },
        { id: 'svc', label: T('Service', 'Servis'), state: { text: T('overloaded', 'aşırı yüklü'), tone: 'bad' } },
      ],
      broken: {
        steps: [
          { from: 'clients', to: 'svc', n: 1000, label: 'GET', note: T('1,000 clients use a service that is struggling.', '1.000 client zorlanan bir servisi kullanıyor.') },
          { from: 'svc', to: 'clients', n: 1000, label: '503', tone: 'bad', note: T('The service answers 503: "I can\'t handle this right now".', 'Servis 503 dönüyor: "şu an bunu kaldıramıyorum".') },
          { from: 'clients', to: 'svc', n: 1000, label: T('retry now', 'hemen tekrar'), tone: 'crash', note: T('Everyone retries at the same instant: one synchronised wave.', 'Herkes aynı anda tekrar deniyor: tek bir senkron dalga.') },
          { from: 'svc', to: 'clients', n: 1000, label: '503', tone: 'bad', note: T('The service, hit by 1,000 requests again at the same instant, fails again.', 'Aynı anda yine 1.000 isteğe maruz kalan servis tekrar başarısız oluyor.') },
          { from: 'clients', to: 'svc', n: 1000, label: T('retry now', 'hemen tekrar'), tone: 'crash', state: { svc: { text: T('never recovers', 'hiç toparlanamıyor'), tone: 'crash' } }, note: T('All clients retry immediately again: one more synchronised wave.', 'Bütün client\'lar yine hemen tekrar deniyor: bir senkron dalga daha.') },
          { from: 'svc', to: 'clients', n: 1000, label: '503', tone: 'bad', note: T('And again 503. The service never gets a quiet moment to recover.', 'Ve yine 503. Servis toparlanmak için hiç sakin bir an bulamıyor.') },
        ],
        result: { tone: 'crash', text: T('The retries themselves are the load that keeps the service down.', 'Servisi ayağa kaldırmayan yük, tekrar denemelerin kendisi.') },
      },
      fixed: {
        steps: [
          { from: 'clients', to: 'svc', n: 1000, label: 'GET', note: T('The same 1,000 clients and the same struggling service.', 'Aynı 1.000 client ve aynı zorlanan servis.') },
          { from: 'svc', to: 'clients', n: 1000, label: '503', tone: 'bad', note: T('The service answers 503.', 'Servis 503 dönüyor.') },
          { from: 'clients', to: 'clients', label: T('wait 200, 400, 800 ms + a random extra', '200, 400, 800 ms + rastgele bir ek süre bekle'), tone: 'good', note: T('Exponential backoff with random jitter spreads the retries over time.', 'Exponential backoff ve rastgele jitter tekrarları zamana yayıyor.') },
          { from: 'clients', to: 'svc', n: 300, label: T('retry (spread out)', 'tekrar (yayılmış)'), note: T('Because each client waits a different random time, only about 300 retry in the first wave.', 'Her client farklı ve rastgele bir süre beklediği için ilk dalgada sadece ~300\'ü tekrar deniyor.') },
          { from: 'svc', to: 'clients', n: 300, label: '200', tone: 'good', state: { svc: T('recovering', 'toparlanıyor') }, note: T('The service can handle 300, so they succeed.', 'Servis 300\'ü kaldırabiliyor, bu yüzden başarılı oluyorlar.') },
          { from: 'clients', to: 'svc', n: 300, label: T('next wave, later', 'sonraki dalga, daha sonra'), note: T('The next group comes a bit later, at a different moment.', 'Sonraki grup biraz daha sonra, farklı bir anda geliyor.') },
          { from: 'svc', to: 'clients', n: 300, label: '200', tone: 'good', state: { svc: { text: T('healthy', 'sağlıklı'), tone: 'good' } }, note: T('They succeed too. Spread out over time, the same retries let the service recover.', 'Onlar da başarılı. Zamana yayılınca aynı tekrarlar servisin toparlanmasına izin veriyor.') },
        ],
        result: { tone: 'good', text: T('The same retries, spread out, give the service room to recover.', 'Aynı tekrarlar zamana yayılınca servis toparlanacak alan buluyor.') },
      },
    },

    amplification: {
      title: T('Every layer retries 3 times', 'Her katman 3 kez tekrar deniyor'),
      actors: [
        { id: 'browser', label: T('Browser', 'Tarayıcı') },
        { id: 'bff', label: 'BFF' },
        { id: 'api', label: 'API' },
        { id: 'pay', label: T('Payment', 'Ödeme'), state: { text: T('failing', 'hata veriyor'), tone: 'bad' } },
      ],
      broken: {
        steps: [
          { from: 'browser', to: 'bff', n: 3, label: T('1 click, tried 3 times', '1 tık, 3 kez deneniyor'), note: T('The user clicks once. The browser tries up to 3 times.', 'Kullanıcı bir kez tıklıyor. Tarayıcı en fazla 3 kez deniyor.') },
          { from: 'bff', to: 'api', n: 9, label: T('each retried 3 times', 'her biri 3 kez deneniyor'), note: T('The BFF tries each of those 3 times: 9 requests.', 'BFF bunların her birini 3 kez deniyor: 9 istek.') },
          { from: 'api', to: 'pay', n: 27, label: T('each retried 3 times again', 'her biri yine 3 kez deneniyor'), tone: 'crash', state: { pay: { text: T('27 requests', '27 istek'), tone: 'crash' } }, note: T('Layers multiply: 3 × 3 × 3 = 27 calls for one click, while the service is already failing.', 'Katmanlar çarpılıyor: tek tık için 3 × 3 × 3 = 27 çağrı, servis zaten hata verirken.') },
          { from: 'pay', to: 'api', n: 27, label: '503', tone: 'bad', note: T('The payment service, which was already struggling, fails all 27.', 'Zaten zorlanan ödeme servisi 27\'sinde de başarısız oluyor.') },
          { from: 'api', to: 'bff', n: 9, label: '503', tone: 'bad', note: T('The errors travel back up through the layers.', 'Hatalar katmanlardan geri yukarı çıkıyor.') },
          { from: 'bff', to: 'browser', label: T('503 after ~20 s', '~20 sn sonra 503'), tone: 'crash', note: T('After all the retries, the user gets an error about 20 seconds later.', 'Bütün tekrarlardan sonra kullanıcı yaklaşık 20 saniye sonra bir hata alıyor.') },
        ],
        result: { tone: 'crash', text: T('27 times the load on a failing service and a slow error for the user: a partial outage becomes a full one.', 'Hata veren servise 27 kat yük, kullanıcıya da geç gelen hata: kısmi kesinti tam kesintiye dönüşüyor.') },
      },
      fixed: {
        steps: [
          { from: 'browser', to: 'bff', label: T('1 click', '1 tık'), note: T('The user clicks once. The browser doesn\'t retry.', 'Kullanıcı bir kez tıklıyor. Tarayıcı tekrar denemiyor.') },
          { from: 'bff', to: 'api', label: T('no retry here', 'burada tekrar yok'), note: T('The BFF doesn\'t retry either; it just passes the request on.', 'BFF de tekrar denemiyor; sadece isteği iletiyor.') },
          { from: 'api', to: 'pay', n: 3, label: T('retry + backoff', 'tekrar + backoff'), state: { pay: T('3 requests', '3 istek') }, note: T('Only the layer closest to the failure retries, with backoff.', 'Sadece hataya en yakın katman, backoff ile tekrar deniyor.') },
          { from: 'pay', to: 'api', n: 3, label: '503', tone: 'bad', note: T('The payment service still fails.', 'Ödeme servisi yine başarısız.') },
          { from: 'api', to: 'bff', label: T('503 · don\'t retry', '503 · tekrar etme'), tone: 'good', note: T('The API passes the error up and marks it "don\'t retry", so the layers above don\'t try again.', 'API hatayı yukarı iletiyor ve "tekrar deneme" diye işaretliyor; böylece üstteki katmanlar tekrar denemiyor.') },
          { from: 'bff', to: 'browser', label: T('fast error', 'hızlı hata'), tone: 'good', note: T('The user gets a quick, clear error instead of waiting 20 seconds.', 'Kullanıcı 20 saniye beklemek yerine hızlı ve net bir hata alıyor.') },
        ],
        result: { tone: 'good', text: T('At most 3 calls per click, and the user hears about it quickly.', 'Tık başına en fazla 3 çağrı ve kullanıcı durumu hızlıca öğreniyor.') },
      },
    },
  };
})();
