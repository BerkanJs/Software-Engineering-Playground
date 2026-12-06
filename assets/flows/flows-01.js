/* Case 01 flows (rendered by assets/flow.js). Texts { en, tr }. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const client = { id: 'client', label: T('Client', 'Client') };
  const api = { id: 'api', label: 'API' };

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['01'] = {
    parse: {
      title: T('Wrong types reach the database', 'Yanlış tipler veritabanına ulaşıyor'),
      actors: [client, api, { id: 'db', label: T('Database', 'Veritabanı') }, { id: 'search', label: T('Search index', 'Arama indeksi') }],
      broken: {
        steps: [
          { from: 'client', to: 'api', label: 'POST {title: 123}', note: T('A client sends a new post whose title is the number 123 instead of text.', 'Bir client, başlığı metin yerine 123 sayısı olan yeni bir yazı gönderiyor.') },
          { from: 'api', to: 'api', label: T('dto as Post: no check', 'dto as Post: kontrol yok'), tone: 'bad', note: T('The type says string; nothing checks the value at runtime.', 'Tip string diyor; çalışma anında değeri kimse kontrol etmiyor.') },
          { from: 'api', to: 'db', label: 'INSERT title=123', tone: 'bad', state: { db: { text: 'title: 123', tone: 'bad' } }, note: T('The wrong value is saved in the database as it is.', 'Yanlış değer veritabanına olduğu gibi kaydediliyor.') },
          { from: 'api', to: 'client', label: '201 Created', note: T('The client is told "created". Nobody notices anything wrong.', 'Client\'a "oluşturuldu" deniyor. Kimse bir sorun fark etmiyor.') },
          { from: 'db', to: 'search', label: T('index post (later)', 'post\'u indeksle (sonra)'), note: T('Later, another system (the search index) picks up the post.', 'Daha sonra başka bir sistem (arama indeksi) yazıyı alıyor.') },
          { from: 'search', to: 'search', label: 'toLowerCase is not a function', tone: 'crash', note: T('The crash happens later, somewhere else, far from the cause.', 'Çökme daha sonra, başka bir yerde, sebepten çok uzakta oluyor.') },
        ],
        result: { tone: 'crash', text: T('Bad data got in quietly; the error shows up days later in another system.', 'Bozuk veri sessizce içeri girdi; hata günler sonra başka bir sistemde çıkıyor.') },
      },
      fixed: {
        steps: [
          { from: 'client', to: 'api', label: 'POST {title: 123}', note: T('The same request arrives, with the number 123 as the title.', 'Aynı istek geliyor; başlık yine 123 sayısı.') },
          { from: 'api', to: 'api', label: T('schema.parse at the boundary', 'sınırda schema.parse'), tone: 'good', note: T('Parse once, at the trust boundary; inside, the type is guaranteed.', 'Güven sınırında bir kez parse et; içeride tip garanti.') },
          { from: 'api', to: 'client', label: T('400 title: expected string', '400 title: string bekleniyor'), tone: 'good', state: { db: { text: T('unchanged', 'değişmedi'), tone: 'good' } }, note: T('The client immediately gets a clear error: "title must be text". Nothing is saved.', 'Client hemen net bir hata alıyor: "başlık metin olmalı". Hiçbir şey kaydedilmiyor.') },
        ],
        result: { tone: 'good', text: T('The error is reported at the door, to the caller who caused it.', 'Hata kapıda, sebep olan çağırana bildiriliyor.') },
      },
    },

    allowlist: {
      title: T('The client sends fields it shouldn\'t control', 'Client kontrol etmemesi gereken alanları gönderiyor'),
      actors: [client, api, { id: 'db', label: T('Database', 'Veritabanı') }],
      broken: {
        steps: [
          { from: 'client', to: 'api', label: '{title, authorId:"admin", isFeatured}', tone: 'bad', note: T('Along with the title, the client also sends fields it shouldn\'t control: "author = admin" and "featured".', 'Client başlıkla birlikte kontrol etmemesi gereken alanlar da gönderiyor: "yazar = admin" ve "öne çıkan".') },
          { from: 'api', to: 'db', label: T('save({...dto})', 'save({...dto})'), tone: 'crash', state: { db: { text: T('author: admin ✗', 'yazar: admin ✗'), tone: 'crash' } }, note: T('The request body is copied onto the entity as it is (mass assignment).', 'İstek gövdesi olduğu gibi entity\'ye kopyalanıyor (mass assignment).') },
          { from: 'api', to: 'client', label: '201 Created', note: T('The request succeeds. The post now appears to be written by the admin and is featured on the home page.', 'İstek başarılı oluyor. Yazı artık admin tarafından yazılmış görünüyor ve ana sayfada öne çıkarılıyor.') },
        ],
        result: { tone: 'crash', text: T('Any user can feature a post or write as someone else.', 'Herhangi bir kullanıcı post\'u öne çıkarabilir ya da başkası adına yazabilir.') },
      },
      fixed: {
        steps: [
          { from: 'client', to: 'api', label: '{title, authorId:"admin", isFeatured}', tone: 'bad', note: T('The same request arrives, with the extra fields.', 'Aynı istek, fazladan alanlarla geliyor.') },
          { from: 'api', to: 'api', label: T('allowlist: title, body, tags', 'allowlist: title, body, tags'), tone: 'good', note: T('Only declared fields pass; authorId comes from the session, never from the body.', 'Sadece tanımlı alanlar geçiyor; authorId gövdeden değil, oturumdan geliyor.') },
          { from: 'api', to: 'client', label: T('400 authorId should not exist', '400 authorId olmamalı'), tone: 'good', state: { db: { text: T('unchanged', 'değişmedi'), tone: 'good' } }, note: T('The client gets a clear error naming the field it isn\'t allowed to send. Nothing is saved.', 'Client, göndermesine izin verilmeyen alanın adını söyleyen net bir hata alıyor. Hiçbir şey kaydedilmiyor.') },
        ],
        result: { tone: 'good', text: T('Define what is allowed; everything else is refused.', 'İzin verileni tanımla; geri kalan her şey reddedilir.') },
      },
    },

    'page-size': {
      title: T('?limit=1000000 on a list endpoint', 'Liste endpoint\'inde ?limit=1000000'),
      actors: [client, api, { id: 'db', label: T('Database', 'Veritabanı') }],
      broken: {
        steps: [
          { from: 'client', to: 'api', label: 'GET /posts?limit=1000000', tone: 'bad', note: T('Someone asks for a list of posts with a page size of one million.', 'Birisi sayfa boyutu bir milyon olan bir yazı listesi istiyor.') },
          { from: 'api', to: 'db', label: 'LIMIT 1000000', note: T('The API passes that number straight to the database.', 'API bu sayıyı olduğu gibi veritabanına iletiyor.') },
          { from: 'db', to: 'api', label: T('the whole table', 'tablonun tamamı'), tone: 'crash', state: { api: { text: T('memory spike', 'bellek patlaması'), tone: 'crash' } }, note: T('One request, one huge allocation, trivially repeatable.', 'Tek istek, tek dev bellek ayırma, kolayca tekrarlanabilir.') },
          { from: 'api', to: 'client', label: T('huge JSON, seconds later', 'dev JSON, saniyeler sonra'), tone: 'bad', note: T('Seconds later, a huge response is sent. Anyone can repeat this to slow the service down.', 'Saniyeler sonra devasa bir cevap gönderiliyor. Herkes bunu tekrarlayarak servisi yavaşlatabilir.') },
        ],
        result: { tone: 'crash', text: T('Anyone can slow the service down with one URL.', 'Herkes tek bir URL ile servisi yavaşlatabilir.') },
      },
      fixed: {
        steps: [
          { from: 'client', to: 'api', label: 'GET /posts?limit=1000000', tone: 'bad', note: T('The same request arrives, asking for one million.', 'Aynı istek bir milyon isteyerek geliyor.') },
          { from: 'api', to: 'api', label: 'limit = min(limit, 100)', tone: 'good', note: T('The API caps the page size: at most 100, whatever was asked.', 'API sayfa boyutunu sınırlıyor: ne istenirse istensin en fazla 100.') },
          { from: 'api', to: 'db', label: 'LIMIT 100', note: T('Only 100 rows are requested from the database.', 'Veritabanından sadece 100 satır isteniyor.') },
          { from: 'db', to: 'api', label: T('100 rows', '100 satır'), tone: 'good', state: { api: { text: T('memory flat', 'bellek sabit'), tone: 'good' } }, note: T('100 rows come back; memory stays normal.', '100 satır geliyor; bellek normal kalıyor.') },
          { from: 'api', to: 'client', label: '100 + nextCursor', tone: 'good', note: T('The client gets 100 posts plus a "cursor" it can use to ask for the next page.', 'Client 100 yazı ve bir sonraki sayfayı istemek için kullanabileceği bir "cursor" alıyor.') },
        ],
        result: { tone: 'good', text: T('Every list has an upper bound; more data means more pages, not bigger ones.', 'Her listenin üst sınırı var; daha çok veri daha büyük değil, daha çok sayfa demek.') },
      },
    },

    'size-depth': {
      title: T('A 20 MB body and a 10,000-level JSON', '20 MB gövde ve 10.000 seviyeli JSON'),
      actors: [client, { id: 'parser', label: T('Body parser', 'Body parser') }, { id: 'handler', label: 'Handler' }],
      broken: {
        steps: [
          { from: 'client', to: 'parser', label: T('20 MB JSON', '20 MB JSON'), tone: 'bad', note: T('A client sends a 20 MB JSON body.', 'Bir client 20 MB\'lık bir JSON gövdesi gönderiyor.') },
          { from: 'parser', to: 'parser', label: T('read + parse all 20 MB', '20 MB\'ın hepsini oku + parse et'), tone: 'bad', state: { parser: { text: '+20 MB', tone: 'bad' } }, note: T('The server reads and parses all 20 MB into memory before checking anything.', 'Sunucu hiçbir şeyi kontrol etmeden önce 20 MB\'ın hepsini okuyup belleğe parse ediyor.') },
          { from: 'parser', to: 'handler', label: T('201 stored', '201 kaydedildi'), tone: 'bad', note: T('And then stores it.', 'Ve sonra kaydediyor.') },
          { from: 'client', to: 'parser', label: T('150 KB, 10,000 levels deep', '150 KB, 10.000 seviye'), tone: 'bad', note: T('Next, a small request (150 KB) arrives, but nested 10,000 levels deep.', 'Sonra küçük (150 KB) ama 10.000 seviye iç içe bir istek geliyor.') },
          { from: 'parser', to: 'handler', label: 'tree', note: T('The deeply nested data is passed to the handler.', 'Bu derin iç içe veri handler\'a veriliyor.') },
          { from: 'handler', to: 'handler', label: T('recursive walk → stack overflow', 'özyinelemeli gezinti → stack overflow'), tone: 'crash', note: T('Tiny on the wire, deadly for any recursive code.', 'Ağda küçük, özyinelemeli her kod için ölümcül.') },
        ],
        result: { tone: 'crash', text: T('A limit checked after the work protects nothing.', 'İşten sonra kontrol edilen sınır hiçbir şeyi korumaz.') },
      },
      fixed: {
        steps: [
          { from: 'client', to: 'parser', label: T('20 MB JSON', '20 MB JSON'), tone: 'bad', note: T('A client sends a 20 MB JSON body.', 'Bir client 20 MB\'lık bir JSON gövdesi gönderiyor.') },
          { from: 'parser', to: 'client', label: T('413 at 1 MB, while reading', '1 MB\'da 413, okurken'), tone: 'good', state: { parser: { text: T('≤ 1 MB', '≤ 1 MB'), tone: 'good' } }, note: T('The size limit is applied before the body is parsed.', 'Boyut sınırı gövde parse edilmeden önce uygulanıyor.') },
          { from: 'client', to: 'parser', label: T('150 KB, 10,000 levels deep', '150 KB, 10.000 seviye'), tone: 'bad', note: T('A small request (150 KB) arrives, nested 10,000 levels deep.', 'Küçük (150 KB) ama 10.000 seviye iç içe bir istek geliyor.') },
          { from: 'parser', to: 'parser', label: T('depth > 32 → stop', 'derinlik > 32 → dur'), tone: 'good', note: T('The depth is checked: more than 32 levels, so processing stops.', 'Derinlik kontrol ediliyor: 32 seviyeden fazla, bu yüzden işlem duruyor.') },
          { from: 'parser', to: 'client', label: T('400 tree too deep', '400 ağaç çok derin'), tone: 'good', note: T('The client gets a clear error: the data is nested too deeply.', 'Client net bir hata alıyor: veri çok derin iç içe.') },
        ],
        result: { tone: 'good', text: T('Both are refused at the door, before any real work.', 'İkisi de kapıda, gerçek bir iş yapılmadan reddediliyor.') },
      },
    },

    external: {
      title: T('Fetching a link preview from someone else\'s server', 'Başkasının sunucusundan link önizlemesi çekmek'),
      actors: [api, { id: 'remote', label: T('Remote server', 'Uzak sunucu') }],
      broken: {
        steps: [
          { from: 'api', to: 'remote', label: 'GET /page', note: T('To show a link preview, the API downloads a page from someone else\'s server.', 'Link önizlemesi göstermek için API başka birinin sunucusundan bir sayfa indiriyor.') },
          { from: 'remote', to: 'api', label: T('64 MB body', '64 MB gövde'), tone: 'crash', state: { api: { text: T('holds 64 MB', '64 MB tutuyor'), tone: 'crash' } }, note: T('res.text() downloads and holds the whole body first.', 'res.text() önce gövdenin tamamını indirip tutuyor.') },
          { from: 'api', to: 'api', label: '.slice(0, 64 KB)', tone: 'bad', note: T('Bounded only after the damage is done.', 'Sınır ancak zarar verildikten sonra konuyor.') },
        ],
        result: { tone: 'crash', text: T('A server you don\'t control decides how much memory you use.', 'Kontrol etmediğin bir sunucu ne kadar bellek kullanacağına karar veriyor.') },
      },
      fixed: {
        steps: [
          { from: 'api', to: 'remote', label: 'GET /page · timeout 5 s', note: T('The API downloads the page, with a 5-second time limit.', 'API sayfayı 5 saniyelik bir süre sınırıyla indiriyor.') },
          { from: 'remote', to: 'api', label: T('stream, chunk by chunk', 'stream, parça parça'), state: { api: '…' }, note: T('The page arrives piece by piece, and the API counts the bytes as they come.', 'Sayfa parça parça geliyor ve API gelen byte\'ları sayıyor.') },
          { from: 'api', to: 'api', label: T('64 KB read → abort', '64 KB okundu → abort'), tone: 'good', state: { api: { text: T('holds 64 KB', '64 KB tutuyor'), tone: 'good' } }, note: T('After 64 KB (all it needs for a preview), the API stops reading and cancels the download.', '64 KB\'tan sonra (bir önizleme için gereken her şey) API okumayı bırakıp indirmeyi iptal ediyor.') },
          { from: 'remote', to: 'api', label: T('the rest', 'kalanı'), tone: 'bad', lost: true, note: T('The rest is never downloaded.', 'Kalanı hiç indirilmiyor.') },
        ],
        result: { tone: 'good', text: T('Memory and time are bounded while reading, not after.', 'Bellek ve süre okuma sırasında sınırlanıyor, sonrasında değil.') },
      },
    },
  };
})();
