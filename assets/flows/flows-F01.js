/* Field note F01 flows (rendered by assets/flow.js). Texts { en, tr }. Every step has a plain-language note. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {}).F01 = {
    rotate: {
      title: T('Two requests refresh with the same token at the same moment', 'İki istek aynı anda, aynı token\'la refresh yapıyor'),
      actors: [
        { id: 'r1', label: T('Request 1', 'İstek 1') },
        { id: 'r2', label: T('Request 2', 'İstek 2') },
        { id: 'api', label: T('Auth API', 'Auth API') },
        { id: 'redis', label: 'Redis', state: T('RT1 = valid', 'RT1 = geçerli') },
      ],
      broken: {
        steps: [
          { from: 'r1', to: 'api', label: T('refresh(RT1)', 'refresh(RT1)'), note: T('The access token just expired. The page\'s first request gets a 401 and calls refresh with RT1.', 'Access token\'ın süresi az önce doldu. Sayfanın ilk isteği 401 alıyor ve RT1 ile refresh çağırıyor.') },
          { from: 'r2', to: 'api', label: T('refresh(RT1)', 'refresh(RT1)'), note: T('At the same moment a second request also got a 401 and calls refresh with the same RT1. Neither knows about the other.', 'Aynı anda ikinci bir istek de 401 aldı ve aynı RT1 ile refresh çağırıyor. İkisi birbirinden habersiz.') },
          { from: 'api', to: 'redis', label: T('GET RT1 → valid', 'GET RT1 → geçerli'), note: T('The API checks the first request\'s token: valid.', 'API ilk isteğin token\'ına bakıyor: geçerli.') },
          { from: 'api', to: 'redis', label: T('GET RT1 → valid', 'GET RT1 → geçerli'), tone: 'bad', note: T('The second check runs before anyone has deleted RT1, so it also says valid. This is the gap.', 'İkinci kontrol, henüz kimse RT1\'i silmeden çalışıyor; o da geçerli diyor. Boşluk tam burası.') },
          { from: 'api', to: 'redis', label: T('SET pair A', 'SET A çifti'), state: { redis: T('session = A', 'oturum = A') }, note: T('Request 1 creates pair A and stores it.', 'İstek 1, A çiftini üretip kaydediyor.') },
          { from: 'api', to: 'redis', label: T('SET pair B (overwrites A)', 'SET B çifti (A\'nın üstüne)'), tone: 'bad', state: { redis: { text: T('session = B', 'oturum = B'), tone: 'bad' } }, note: T('Request 2 creates a different pair B and writes it over A. The last write wins.', 'İstek 2 farklı bir B çifti üretip A\'nın üstüne yazıyor. Son yazan kazanıyor.') },
          { from: 'api', to: 'r1', label: T('pair A', 'A çifti'), state: { r1: T('keeps A', 'A\'yı saklıyor') }, note: T('The browser receives both answers and happens to keep pair A.', 'Tarayıcı iki cevabı da alıyor ve A çiftini saklıyor.') },
          { from: 'r1', to: 'api', label: T('GET /customers (A)', 'GET /customers (A)'), note: T('The next request is sent with token A, which we issued a second ago.', 'Sonraki istek, bir saniye önce bizim ürettiğimiz A token\'ıyla gidiyor.') },
          { from: 'api', to: 'r1', label: T('401 "token stolen"', '401 "token çalınmış"'), tone: 'crash', state: { r1: { text: T('logged out', 'logout'), tone: 'crash' } }, note: T('The guard compares texts: Redis has B, the request has A. It decides the token was stolen and ends the session.', 'Guard metinleri karşılaştırıyor: Redis\'te B var, istekte A var. Token\'ın çalındığına karar verip oturumu kapatıyor.') },
        ],
        result: { tone: 'crash', text: T('Result: no thief, no attack. Two legitimate requests at the same moment logged the user out.', 'Sonuç: hırsız yok, saldırı yok. Aynı andaki iki meşru istek kullanıcıyı dışarı attı.') },
      },
      fixed: {
        steps: [
          { from: 'r1', to: 'api', label: T('refresh(RT1)', 'refresh(RT1)'), note: T('Same start: the first request calls refresh with RT1.', 'Aynı başlangıç: ilk istek RT1 ile refresh çağırıyor.') },
          { from: 'r2', to: 'api', label: T('refresh(RT1)', 'refresh(RT1)'), note: T('And the second one, at the same moment, with the same RT1.', 'İkincisi de aynı anda, aynı RT1 ile.') },
          { from: 'api', to: 'redis', label: T('Lua: check + mark rotated + store A', 'Lua: kontrol + döndürüldü işaretle + A\'yı yaz'), tone: 'good', state: { redis: { text: T('RT1 → rotated, issued A', 'RT1 → döndürüldü, A verildi'), tone: 'good' } }, note: T('The check and the write run as one Lua script. Nothing can run between them. Request 1 wins and pair A is recorded on RT1\'s entry.', 'Kontrol ve yazma tek bir Lua script\'i olarak çalışıyor. Araya hiçbir şey giremiyor. İstek 1 kazanıyor ve A çifti RT1\'in kaydına yazılıyor.') },
          { from: 'api', to: 'redis', label: T('Lua: RT1 already rotated', 'Lua: RT1 zaten döndürülmüş'), tone: 'good', note: T('Request 2\'s script sees "rotated, inside the 20 s window". Instead of an error, it returns the pair the winner got.', 'İstek 2\'nin script\'i "döndürülmüş, 20 sn pencerenin içinde" görüyor. Hata yerine kazananın aldığı çifti döndürüyor.') },
          { from: 'api', to: 'r1', label: T('pair A', 'A çifti'), tone: 'good', note: T('Request 1 gets pair A.', 'İstek 1 A çiftini alıyor.') },
          { from: 'api', to: 'r2', label: T('pair A (same)', 'A çifti (aynısı)'), tone: 'good', note: T('Request 2 gets exactly the same pair A. Whichever answer the browser keeps, it\'s the same.', 'İstek 2 de tam olarak aynı A çiftini alıyor. Tarayıcı hangi cevabı saklarsa saklasın aynı.') },
          { from: 'r1', to: 'api', label: T('GET /customers (A)', 'GET /customers (A)'), note: T('The next request is sent with token A.', 'Sonraki istek A token\'ıyla gidiyor.') },
          { from: 'api', to: 'r1', label: T('200 (signature ok, not revoked)', '200 (imza tamam, iptal değil)'), tone: 'good', state: { r1: { text: T('still logged in', 'hâlâ girişli'), tone: 'good' } }, note: T('The guard checks the signature and asks only "is this session chain revoked?". No text comparison, no false alarm.', 'Guard imzayı kontrol ediyor ve sadece "bu oturum zinciri iptal mi?" diye soruyor. Metin karşılaştırması yok, yanlış alarm yok.') },
        ],
        result: { tone: 'good', text: T('Result: two parallel refreshes produce one pair, both callers get it, and reuse detection still catches a real copy after the window.', 'Sonuç: iki paralel refresh tek bir çift üretiyor, iki çağıran da onu alıyor ve reuse detection pencereden sonraki gerçek bir kopyayı hâlâ yakalıyor.') },
      },
    },
  };
})();
