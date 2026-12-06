/* Case 07 flows (rendered by assets/flow.js). Texts { en, tr }. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['07'] = {
    reuse: {
      title: T('10 calls to a provider on another continent', 'Başka kıtadaki bir sağlayıcıya 10 çağrı'),
      actors: [
        { id: 'api', label: 'API', state: T('connections: 0', 'bağlantı: 0') },
        { id: 'provider', label: T('Provider', 'Sağlayıcı') },
      ],
      broken: {
        steps: [
          { from: 'api', to: 'api', label: T('new client()', 'new client()'), tone: 'bad', note: T('For the first call, the code creates a brand-new HTTP client.', 'Kod ilk çağrı için yepyeni bir HTTP client oluşturuyor.') },
          { from: 'api', to: 'provider', label: 'DNS + TCP + TLS', tone: 'bad', state: { api: T('connections: 1', 'bağlantı: 1') }, note: T('Every new connection pays the introduction again: 300–450 ms.', 'Her yeni bağlantı tanışmayı yeniden ödüyor: 300–450 ms.') },
          { from: 'api', to: 'provider', label: T('request 1', 'istek 1'), note: T('Only after the connection is ready does the actual request go out.', 'Asıl istek ancak bağlantı hazır olduktan sonra gidiyor.') },
          { from: 'provider', to: 'api', label: T('response', 'cevap'), note: T('The answer comes back. The client and its connection are then thrown away.', 'Cevap geliyor. Client ve bağlantısı sonra çöpe atılıyor.') },
          { from: 'api', to: 'api', label: T('new client() again', 'yine new client()'), tone: 'bad', note: T('For the second call, the code creates yet another new client.', 'İkinci çağrı için kod yine yeni bir client oluşturuyor.') },
          { from: 'api', to: 'provider', label: 'DNS + TCP + TLS', tone: 'bad', state: { api: T('connections: 2', 'bağlantı: 2') }, note: T('So the whole introduction (finding the address, connecting, agreeing on encryption) is paid again.', 'Böylece bütün tanışma (adresi bulmak, bağlanmak, şifrelemede anlaşmak) yeniden ödeniyor.') },
          { from: 'api', to: 'provider', n: 8, label: T('…handshake every time', '…her seferinde handshake'), tone: 'crash', state: { api: { text: T('connections: 10', 'bağlantı: 10'), tone: 'crash' } }, note: T('The same happens for each of the remaining 8 calls: every call starts with a slow handshake.', 'Kalan 8 çağrının her birinde de aynısı oluyor: her çağrı yavaş bir tanışmayla başlıyor.') },
        ],
        result: { tone: 'crash', text: T('10 calls, 10 handshakes: most of the time goes to saying hello.', '10 çağrı, 10 handshake: zamanın çoğu selamlaşmaya gidiyor.') },
      },
      fixed: {
        steps: [
          { from: 'api', to: 'api', label: T('one shared client', 'tek ortak client'), tone: 'good', note: T('Created once at module level, with keep-alive.', 'Modül seviyesinde bir kez, keep-alive ile oluşturuluyor.') },
          { from: 'api', to: 'provider', label: 'DNS + TCP + TLS', state: { api: T('connections: 1', 'bağlantı: 1') }, note: T('The introduction (DNS + TCP + TLS) is done once, for the first call.', 'Tanışma (DNS + TCP + TLS) bir kez, ilk çağrı için yapılıyor.') },
          { from: 'api', to: 'provider', label: T('request 1', 'istek 1'), note: T('The first request goes out.', 'İlk istek gidiyor.') },
          { from: 'provider', to: 'api', label: T('response', 'cevap'), note: T('The answer comes back, and the connection is kept open for the next call (keep-alive).', 'Cevap geliyor ve bağlantı bir sonraki çağrı için açık tutuluyor (keep-alive).') },
          { from: 'api', to: 'provider', n: 9, label: T('same connection', 'aynı bağlantı'), tone: 'good', note: T('The other 9 calls reuse the same open connection: no new introduction.', 'Diğer 9 çağrı aynı açık bağlantıyı kullanıyor: yeni bir tanışma yok.') },
          { from: 'provider', to: 'api', n: 9, label: T('responses', 'cevaplar'), tone: 'good', state: { api: { text: T('connections: 1', 'bağlantı: 1'), tone: 'good' } }, note: T('Each answer only costs one round trip.', 'Her cevap sadece bir gidiş-dönüşe mal oluyor.') },
        ],
        result: { tone: 'good', text: T('One handshake, then only round trips.', 'Bir handshake, sonra sadece gidiş-dönüş.') },
      },
    },

    pool: {
      title: T('30 uploads, a pool of 10, an LLM call inside the transaction', '30 yükleme, 10\'luk pool, transaction içinde LLM çağrısı'),
      actors: [
        { id: 'req', label: T('30 requests', '30 istek') },
        { id: 'pool', label: T('DB pool (10)', 'DB pool (10)'), state: T('free: 10', 'boş: 10') },
        { id: 'llm', label: 'LLM' },
      ],
      broken: {
        steps: [
          { from: 'req', to: 'pool', n: 10, label: T('acquire + BEGIN', 'acquire + BEGIN'), state: { pool: { text: T('free: 0', 'boş: 0'), tone: 'bad' } }, note: T('The first 10 uploads each take a database connection and start a transaction. The pool has only 10.', 'İlk 10 yükleme birer veritabanı bağlantısı alıp transaction başlatıyor. Havuzda sadece 10 bağlantı var.') },
          { from: 'req', to: 'llm', n: 10, label: T('summarize (inside tx)', 'özetle (tx içinde)'), tone: 'bad', note: T('Each connection is held for the whole LLM call, while the database does nothing.', 'Her bağlantı LLM çağrısı boyunca tutuluyor, veritabanı ise hiçbir şey yapmıyor.') },
          { from: 'req', to: 'pool', n: 20, label: 'acquire', tone: 'bad', state: { pool: { text: T('free: 0 · queue: 20', 'boş: 0 · kuyruk: 20'), tone: 'crash' } }, note: T('The other 20 uploads ask for a connection, but none is free.', 'Diğer 20 yükleme bağlantı istiyor ama boş bağlantı yok.') },
          { from: 'pool', to: 'req', n: 20, label: T('timeout after 2 s', '2 sn sonra timeout'), tone: 'crash', note: T('After waiting 2 seconds they give up with an error. The database itself was idle the whole time; the connections were just being held.', '2 saniye bekledikten sonra hatayla vazgeçiyorlar. Veritabanı bu sürede aslında boştaydı; bağlantılar sadece tutuluyordu.') },
        ],
        result: { tone: 'crash', text: T('20 requests fail while the database sits idle: the taxis are parked, not driving.', '20 istek başarısız olurken veritabanı boşta: taksiler yolda değil, park halinde.') },
      },
      fixed: {
        steps: [
          { from: 'req', to: 'llm', n: 30, label: T('summarize first', 'önce özetle'), tone: 'good', note: T('The slow external call happens outside the transaction.', 'Yavaş dış çağrı transaction\'ın dışında yapılıyor.') },
          { from: 'llm', to: 'req', n: 30, label: T('summaries', 'özetler'), note: T('The summaries come back.', 'Özetler geliyor.') },
          { from: 'req', to: 'pool', n: 30, label: T('short tx: INSERT', 'kısa tx: INSERT'), state: { pool: T('free: 7', 'boş: 7') }, note: T('Only now does each upload take a database connection, for a quick insert.', 'Her yükleme ancak şimdi, hızlı bir kayıt için veritabanı bağlantısı alıyor.') },
          { from: 'pool', to: 'req', n: 30, label: T('done in ms, released', 'ms\'de bitti, bırakıldı'), tone: 'good', state: { pool: { text: T('free: 10', 'boş: 10'), tone: 'good' } }, note: T('Each connection is used for a few milliseconds and given back, so 10 connections are plenty for 30 uploads.', 'Her bağlantı birkaç milisaniye kullanılıp geri veriliyor, bu yüzden 30 yükleme için 10 bağlantı fazlasıyla yetiyor.') },
        ],
        result: { tone: 'good', text: T('Connections are held for milliseconds, so 10 is plenty for 30 requests.', 'Bağlantılar milisaniyeler boyunca tutuluyor, bu yüzden 30 istek için 10 yeterli.') },
      },
    },

    'n-plus-one': {
      title: T('List 100 posts with their authors', '100 post\'u yazarlarıyla listele'),
      actors: [
        { id: 'api', label: 'API', state: T('round trips: 0', 'gidiş-dönüş: 0') },
        { id: 'db', label: T('Database', 'Veritabanı') },
      ],
      broken: {
        steps: [
          { from: 'api', to: 'db', label: 'SELECT posts LIMIT 100', state: { api: T('round trips: 1', 'gidiş-dönüş: 1') }, note: T('The API asks the database for 100 posts.', 'API veritabanından 100 yazı istiyor.') },
          { from: 'db', to: 'api', label: T('100 posts', '100 post'), note: T('The 100 posts come back, but without their authors.', '100 yazı geliyor ama yazarları olmadan.') },
          { from: 'api', to: 'db', n: 100, label: 'SELECT user WHERE id=?', tone: 'bad', note: T('One query per row. Locally 0.1 ms each; in production 3 ms each, plus pool waits.', 'Her satır için bir sorgu. Lokalde her biri 0.1 ms; production\'da her biri 3 ms, üstüne pool beklemesi.') },
          { from: 'db', to: 'api', n: 100, label: T('1 author each', 'her biri 1 yazar'), tone: 'bad', state: { api: { text: T('round trips: 101', 'gidiş-dönüş: 101'), tone: 'crash' } }, note: T('Each post\'s author comes back in its own round trip: 100 extra trips to the database.', 'Her yazının yazarı kendi gidiş-dönüşüyle geliyor: veritabanına 100 ek gidiş.') },
        ],
        result: { tone: 'crash', text: T('101 round trips for one page: invisible locally, slow in production.', 'Tek sayfa için 101 gidiş-dönüş: lokalde görünmez, production\'da yavaş.') },
      },
      fixed: {
        steps: [
          { from: 'api', to: 'db', label: T('SELECT posts JOIN users', 'SELECT posts JOIN users'), tone: 'good', note: T('Fetch the relation in one go (include / JOIN, or one IN query).', 'İlişkiyi tek seferde getir (include / JOIN ya da tek bir IN sorgusu).') },
          { from: 'db', to: 'api', label: T('100 posts + authors', '100 post + yazarlar'), tone: 'good', state: { api: { text: T('round trips: 1', 'gidiş-dönüş: 1'), tone: 'good' } }, note: T('The posts and their authors come back together, in a single round trip.', 'Yazılar ve yazarları tek bir gidiş-dönüşte birlikte geliyor.') },
        ],
        result: { tone: 'good', text: T('One round trip, the same data.', 'Tek gidiş-dönüş, aynı veri.') },
      },
    },

    timeouts: {
      title: T('The rates provider stops answering', 'Kur sağlayıcısı cevap vermeyi bırakıyor'),
      actors: [
        { id: 'client', label: T('Client', 'Client') },
        { id: 'api', label: 'API' },
        { id: 'rates', label: T('Rates provider', 'Kur sağlayıcısı') },
      ],
      broken: {
        steps: [
          { from: 'client', to: 'api', label: 'GET /checkout', note: T('A user opens the checkout page.', 'Bir kullanıcı ödeme sayfasını açıyor.') },
          { from: 'api', to: 'rates', label: T('GET rates (no timeout)', 'GET rates (timeout yok)'), tone: 'bad', note: T('The API asks the rates provider, without any time limit.', 'API kur sağlayıcısına hiçbir süre sınırı olmadan soruyor.') },
          { from: 'rates', to: 'rates', label: T('hangs…', 'takılıyor…'), tone: 'crash', state: { api: { text: T('socket + memory held', 'socket + bellek tutuluyor'), tone: 'crash' } }, note: T('fetch has no default timeout; axios waits forever; HttpClient waits 100 s.', 'fetch\'in varsayılan timeout\'u yok; axios sonsuza kadar, HttpClient 100 sn bekliyor.') },
          { from: 'client', to: 'client', label: T('gives up, retries', 'vazgeçip tekrar deniyor'), tone: 'bad', note: T('The user gets tired of waiting and tries again.', 'Kullanıcı beklemekten sıkılıp tekrar deniyor.') },
          { from: 'client', to: 'api', n: 2, label: 'GET /checkout', tone: 'crash', note: T('New requests keep arriving.', 'Yeni istekler gelmeye devam ediyor.') },
          { from: 'api', to: 'rates', n: 2, label: T('more hanging calls', 'daha çok takılan çağrı'), tone: 'crash', state: { api: { text: 'EMFILE', tone: 'crash' } }, note: T('Each one adds another call that hangs forever. Eventually the server runs out of connections (EMFILE).', 'Her biri sonsuza kadar asılı kalan bir çağrı daha ekliyor. Sonunda sunucunun bağlantıları tükeniyor (EMFILE).') },
        ],
        result: { tone: 'crash', text: T('Every hanging call holds resources; one slow dependency drains the whole service.', 'Takılan her çağrı kaynak tutuyor; tek yavaş bağımlılık bütün servisi tüketiyor.') },
      },
      fixed: {
        steps: [
          { from: 'client', to: 'api', label: 'GET /checkout', note: T('A user opens the checkout page.', 'Bir kullanıcı ödeme sayfasını açıyor.') },
          { from: 'api', to: 'rates', label: 'GET rates · timeout 2 s', note: T('The API asks the rates provider, but will wait at most 2 seconds.', 'API kur sağlayıcısına soruyor ama en fazla 2 saniye bekleyecek.') },
          { from: 'rates', to: 'rates', label: T('hangs…', 'takılıyor…'), tone: 'bad', note: T('The provider hangs again.', 'Sağlayıcı yine takılıyor.') },
          { from: 'api', to: 'api', label: T('abort at 2 s', '2. sn\'de abort'), tone: 'good', state: { api: { text: T('nothing left open', 'açık bir şey kalmadı'), tone: 'good' } }, note: T('At 2 seconds the API stops waiting and cancels the call. The connection and memory are freed.', '2. saniyede API beklemeyi bırakıp çağrıyı iptal ediyor. Bağlantı ve bellek serbest kalıyor.') },
          { from: 'api', to: 'client', label: T('503 after 2 s', '2 sn sonra 503'), tone: 'good', note: T('The user gets a fast, clear error instead of a hanging page.', 'Kullanıcı asılı kalan bir sayfa yerine hızlı ve net bir hata alıyor.') },
        ],
        result: { tone: 'good', text: T('A bounded wait: the slow dependency stays a local problem instead of draining the service.', 'Sınırlı bekleme: yavaş bağımlılık servisi tüketmek yerine yerel bir sorun olarak kalıyor.') },
      },
    },
  };
})();
