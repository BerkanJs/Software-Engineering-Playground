/* Case 05 flows (rendered by assets/flow.js). Texts { en, tr }. Numbers are illustrative. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['05'] = {
    'unbounded-cache': {
      type: 'chart',
      title: T('Memory while a crawler requests 100,000 distinct user ids', 'Bir crawler 100.000 farklı kullanıcı id\'si isterken bellek'),
      xMax: 60, xUnit: 'min', yMax: 600, yUnit: 'MB',
      xLabel: T('minutes of crawler traffic', 'crawler trafiğinin dakikaları'),
      limit: { y: 512, label: T('container limit 512 MB', 'container sınırı 512 MB') },
      broken: {
        start: [0, 120],
        steps: [
          { to: [[6, 190], [7, 160], [13, 250], [14, 220]], tone: 'bad', note: T('After every GC the floor is a little higher: the Map keeps every entry alive.', 'Her GC\'den sonra taban biraz daha yüksek: Map her kaydı canlı tutuyor.') },
          { to: [[21, 320], [22, 290], [30, 400], [31, 370]], tone: 'bad', label: T('a staircase, not a saw', 'testere değil, merdiven'), note: T('Memory goes up and down, but the low points keep rising. A healthy graph looks like a saw with a flat floor; this one looks like a staircase.', 'Bellek inip çıkıyor ama dip noktaları sürekli yükseliyor. Sağlıklı bir grafik tabanı düz bir testere gibi görünür; bu ise merdiven gibi.') },
          { to: [[40, 470], [41, 445], [48, 530]], tone: 'crash', label: 'OOMKilled', note: T('The container hits its limit and is killed, often with nothing in the logs.', 'Container sınırına çarpıp öldürülüyor, çoğu zaman loglarda hiçbir şey olmadan.') },
          { to: [[48.4, 110], [54, 190], [55, 165], [60, 250]], tone: 'bad', label: T('restart, climbs again', 'yeniden başlar, tekrar tırmanır'), note: T('It restarts with an empty cache and starts climbing again.', 'Boş bir cache ile yeniden başlıyor ve tekrar tırmanmaya başlıyor.') },
        ],
        result: { tone: 'crash', text: T('Memory grows with traffic until the container is killed.', 'Bellek trafikle birlikte büyüyor, ta ki container öldürülene kadar.') },
      },
      fixed: {
        start: [0, 120],
        steps: [
          { to: [[6, 190], [7, 140], [13, 200], [14, 145]], tone: 'good', note: T('An LRU with max 5,000 entries and a TTL: old entries are dropped, GC frees them.', 'En fazla 5.000 kayıtlı ve TTL\'li LRU: eski kayıtlar düşüyor, GC onları serbest bırakıyor.') },
          { to: [[21, 205], [22, 145], [30, 200], [31, 140]], tone: 'good', label: T('a saw with a flat floor', 'tabanı düz testere'), note: T('Memory goes up and down, but always comes back to the same floor: old entries are dropped and freed.', 'Bellek inip çıkıyor ama hep aynı tabana dönüyor: eski kayıtlar atılıyor ve serbest bırakılıyor.') },
          { to: [[40, 205], [41, 145], [48, 200], [49, 140], [60, 200]], tone: 'good', label: T('flat, whatever the traffic', 'trafik ne olursa olsun düz'), note: T('However many different users the crawler asks for, memory stays in the same band.', 'Crawler kaç farklı kullanıcı isterse istesin bellek aynı aralıkta kalıyor.') },
        ],
        result: { tone: 'good', text: T('Memory depends on the cache size, not on how many users exist.', 'Bellek kaç kullanıcı olduğuna değil, cache boyutuna bağlı.') },
      },
    },

    cleanup: {
      type: 'chart',
      title: T('Navigating to the price page and away, 30 times', 'Fiyat sayfasına 30 kez girip çıkmak'),
      xMax: 30, xUnit: '', yMax: 30, yUnit: '',
      xLabel: T('page visits (mount → unmount)', 'sayfa ziyaretleri (mount → unmount)'),
      broken: {
        steps: [
          { to: [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]], tone: 'bad', label: T('5 intervals alive', '5 interval canlı'), note: T('Every visit starts an interval and a resize listener; leaving the page stops neither.', 'Her ziyaret bir interval ve bir resize listener başlatıyor; sayfadan çıkmak ikisini de durdurmuyor.') },
          { to: [[10, 10], [15, 15], [20, 20]], tone: 'bad', label: '20', note: T('After 20 visits, 20 timers are running for a page nobody is looking at.', '20 ziyaretten sonra, kimsenin bakmadığı bir sayfa için 20 zamanlayıcı çalışıyor.') },
          { to: [[25, 25], [30, 30]], tone: 'crash', label: T('30 intervals · 30 req/s', '30 interval · 30 istek/sn'), note: T('30 price requests per second for a page nobody is looking at.', 'Kimsenin bakmadığı bir sayfa için saniyede 30 fiyat isteği.') },
        ],
        result: { tone: 'crash', text: T('Each closure keeps its component state alive, and the requests never stop.', 'Her closure kendi component state\'ini canlı tutuyor ve istekler hiç durmuyor.') },
      },
      fixed: {
        steps: [
          { to: [[0.5, 1], [1, 1], [1, 0], [1.5, 0], [1.5, 1], [2, 1], [2, 0], [2.5, 0], [2.5, 1], [3, 1], [3, 0]], tone: 'good', label: T('back to 0 on every unmount', 'her unmount\'ta 0\'a dönüyor'), note: T('The effect returns a cleanup: clearInterval + removeEventListener.', 'Effect bir cleanup döndürüyor: clearInterval + removeEventListener.') },
          { to: [[30, 0]], tone: 'good', label: T('0 left after 30 visits', '30 ziyaretten sonra 0 kaldı'), note: T('After 30 visits, nothing is left running.', '30 ziyaretten sonra çalışan hiçbir şey kalmıyor.') },
        ],
        result: { tone: 'good', text: T('Close everything you open: nothing outlives the page.', 'Açtığın her şeyi kapat: hiçbir şey sayfadan uzun yaşamıyor.') },
      },
    },

    'singleton-state': {
      title: T('Alice and Bob request their invoices at the same time', 'Alice ve Bob faturalarını aynı anda istiyor'),
      actors: [
        { id: 'alice', label: 'Alice' },
        { id: 'bob', label: 'Bob' },
        { id: 'svc', label: T('InvoicesService (1 instance)', 'InvoicesService (tek instance)'), state: 'this.user = –' },
        { id: 'db', label: T('Database', 'Veritabanı') },
      ],
      broken: {
        steps: [
          { from: 'alice', to: 'svc', label: 'GET /invoices', state: { svc: 'this.user = Alice' }, note: T('Alice asks for her invoices. The service is a single shared instance (a singleton) and writes "current user = Alice" into itself.', 'Alice faturalarını istiyor. Servis herkesin paylaştığı tek bir kopya (singleton) ve kendi içine "şu anki kullanıcı = Alice" yazıyor.') },
          { from: 'svc', to: 'db', label: T('await loadSettings()', 'await loadSettings()'), note: T('The service stores the user on `this`, then awaits something.', 'Servis kullanıcıyı `this` üzerine yazıyor, sonra bir şey bekliyor.') },
          { from: 'bob', to: 'svc', label: 'GET /invoices', tone: 'bad', state: { svc: { text: 'this.user = Bob', tone: 'bad' } }, note: T('Same instance for every request: Bob overwrites the field while Alice is waiting.', 'Her istek için aynı instance: Alice beklerken Bob alanın üstüne yazıyor.') },
          { from: 'svc', to: 'db', label: T('invoices of this.user (Bob)', 'this.user\'ın faturaları (Bob)'), tone: 'crash', note: T('When Alice\'s request continues, it reads the current user from the service, which now says Bob, and fetches Bob\'s invoices.', 'Alice\'in isteği devam ettiğinde şu anki kullanıcıyı servisten okuyor; servis artık Bob diyor ve Bob\'un faturalarını getiriyor.') },
          { from: 'svc', to: 'alice', label: T('Bob\'s invoices', 'Bob\'un faturaları'), tone: 'crash', note: T('Alice is shown Bob\'s invoices.', 'Alice\'e Bob\'un faturaları gösteriliyor.') },
        ],
        result: { tone: 'crash', text: T('Alice sees Bob\'s invoices: a data leak between users, under load only.', 'Alice, Bob\'un faturalarını görüyor: sadece yük altında olan, kullanıcılar arası veri sızıntısı.') },
      },
      fixed: {
        steps: [
          { from: 'alice', to: 'svc', label: 'list(user = Alice)', state: { svc: { text: T('no per-request fields', 'isteğe özel alan yok'), tone: 'good' } }, note: T('The user is passed as a parameter (or the service is request-scoped).', 'Kullanıcı parametre olarak geçiliyor (ya da servis request-scoped).') },
          { from: 'svc', to: 'db', label: 'await loadSettings()', note: T('The service waits for the database, exactly as before.', 'Servis, tıpkı önceki gibi, veritabanını bekliyor.') },
          { from: 'bob', to: 'svc', label: 'list(user = Bob)', note: T('Bob\'s request arrives, with Bob passed in as a parameter. Nothing shared is overwritten.', 'Bob\'un isteği geliyor; Bob bir parametre olarak veriliyor. Ortak hiçbir şeyin üzerine yazılmıyor.') },
          { from: 'svc', to: 'db', label: T('invoices of Alice', 'Alice\'in faturaları'), tone: 'good', note: T('Alice\'s request still knows it belongs to Alice, so it fetches Alice\'s invoices.', 'Alice\'in isteği hâlâ Alice\'e ait olduğunu biliyor, bu yüzden Alice\'in faturalarını getiriyor.') },
          { from: 'svc', to: 'alice', label: T('Alice\'s invoices', 'Alice\'in faturaları'), tone: 'good', note: T('Alice gets her own invoices.', 'Alice kendi faturalarını alıyor.') },
          { from: 'svc', to: 'bob', label: T('Bob\'s invoices', 'Bob\'un faturaları'), tone: 'good', note: T('Bob gets his own invoices.', 'Bob kendi faturalarını alıyor.') },
        ],
        result: { tone: 'good', text: T('Each request carries its own data; the singleton holds none.', 'Her istek kendi verisini taşıyor; singleton hiçbirini tutmuyor.') },
      },
    },
  };
})();
