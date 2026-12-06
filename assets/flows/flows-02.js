/* Case 02 flows (rendered by assets/flow.js). Texts { en, tr }. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['02'] = {
    swallowed: {
      title: T('Deleting a post you are not allowed to delete', 'Silme yetkin olmayan bir post\'u silmek'),
      actors: [
        { id: 'ui', label: 'UI' },
        { id: 'api', label: 'API' },
        { id: 'logs', label: 'Logs', state: T('0 lines', '0 satır') },
      ],
      broken: {
        steps: [
          { from: 'ui', to: 'api', label: 'DELETE /posts/7', note: T('The user tries to delete post 7, which belongs to someone else.', 'Kullanıcı başkasına ait olan 7 numaralı yazıyı silmeye çalışıyor.') },
          { from: 'api', to: 'api', label: 'ForbiddenError', tone: 'bad', note: T('The database layer refuses: "you\'re not allowed" (ForbiddenError).', 'Veritabanı katmanı reddediyor: "yetkin yok" (ForbiddenError).') },
          { from: 'api', to: 'api', label: 'catch {} → { ok: false }', tone: 'crash', note: T('403, 404, timeout and bugs all become the same "failed".', '403, 404, timeout ve bug\'ların hepsi aynı "başarısız"a dönüşüyor.') },
          { from: 'api', to: 'ui', label: '{ ok: false }', tone: 'bad', state: { ui: { text: T('"Something went wrong"', '"Bir şeyler ters gitti"'), tone: 'bad' }, logs: { text: T('0 lines', '0 satır'), tone: 'crash' } }, note: T('The user just sees "Something went wrong". They can\'t tell if it\'s a permission issue, a bug, or a temporary problem.', 'Kullanıcı sadece "Bir şeyler ters gitti" görüyor. Bunun yetki sorunu mu, bug mı, geçici bir sorun mu olduğunu anlayamıyor.') },
        ],
        result: { tone: 'crash', text: T('The user can\'t act on it, and the logs have nothing for the bug report.', 'Kullanıcı bir şey yapamıyor, bug raporu gelince loglarda hiçbir şey yok.') },
      },
      fixed: {
        steps: [
          { from: 'ui', to: 'api', label: 'DELETE /posts/7', note: T('The user tries to delete post 7.', 'Kullanıcı 7 numaralı yazıyı silmeye çalışıyor.') },
          { from: 'api', to: 'api', label: 'ForbiddenError', tone: 'bad', note: T('The database layer refuses with ForbiddenError.', 'Veritabanı katmanı ForbiddenError ile reddediyor.') },
          { from: 'api', to: 'api', label: T('expected → 403', 'beklenen → 403'), tone: 'good', note: T('Expected errors become meaningful HTTP results; unknown ones are rethrown with their cause.', 'Beklenen hatalar anlamlı HTTP sonuçlarına dönüşüyor; bilinmeyenler sebebiyle birlikte yeniden fırlatılıyor.') },
          { from: 'api', to: 'ui', label: '403 Forbidden', tone: 'good', state: { ui: { text: T('"No permission"', '"Yetkin yok"'), tone: 'good' } }, note: T('The user sees "You don\'t have permission to delete this post" and knows what to do.', 'Kullanıcı "Bu yazıyı silme yetkin yok" mesajını görüyor ve ne yapacağını biliyor.') },
          { from: 'api', to: 'logs', label: T('unknown errors + cause', 'bilinmeyen hatalar + sebep'), tone: 'good', state: { logs: { text: T('error + stack', 'hata + stack'), tone: 'good' } }, note: T('Unexpected errors are logged with their full cause, so a bug report can be traced.', 'Beklenmeyen hatalar tam sebepleriyle loglanıyor, böylece bir bug raporunun izi sürülebiliyor.') },
        ],
        result: { tone: 'good', text: T('The user knows what happened; the developer knows why.', 'Kullanıcı ne olduğunu, geliştirici nedenini biliyor.') },
      },
    },

    floating: {
      title: T('A promise nobody awaits fails', 'Kimsenin beklemediği bir promise hata veriyor'),
      actors: [
        { id: 'client', label: T('Client', 'Client') },
        { id: 'api', label: T('API (Node)', 'API (Node)'), state: T('up', 'ayakta') },
        { id: 'audit', label: T('Audit service', 'Audit servisi') },
      ],
      broken: {
        steps: [
          { from: 'client', to: 'api', label: 'POST /orders', note: T('A customer places an order.', 'Bir müşteri sipariş veriyor.') },
          { from: 'api', to: 'audit', label: T('record(order), no await', 'record(order), await yok'), note: T('The API starts writing an audit record but doesn\'t wait for it and doesn\'t handle its errors.', 'API bir audit kaydı yazmaya başlıyor ama onu beklemiyor ve hatalarını yakalamıyor.') },
          { from: 'api', to: 'client', label: '201 Created', note: T('The customer gets "order created".', 'Müşteri "sipariş oluşturuldu" cevabını alıyor.') },
          { from: 'audit', to: 'api', label: T('throws', 'hata fırlatıyor'), tone: 'crash', note: T('A moment later the audit write fails. Nobody was waiting for that error.', 'Bir an sonra audit yazması başarısız oluyor. O hatayı bekleyen kimse yoktu.') },
          { from: 'api', to: 'api', label: T('unhandledRejection → exit', 'unhandledRejection → çıkış'), tone: 'crash', state: { api: { text: T('process died', 'süreç öldü'), tone: 'crash' } }, note: T('The error has nowhere to go, so Node kills the process.', 'Hatanın gidecek yeri yok, bu yüzden Node süreci öldürüyor.') },
        ],
        result: { tone: 'crash', text: T('A side task took down every request on this instance.', 'Bir yan iş, bu instance\'taki bütün istekleri düşürdü.') },
      },
      fixed: {
        steps: [
          { from: 'client', to: 'api', label: 'POST /orders', note: T('A customer places an order.', 'Bir müşteri sipariş veriyor.') },
          { from: 'api', to: 'audit', label: T('void record().catch(log)', 'void record().catch(log)'), note: T('The audit record is still written without waiting, but with an error handler attached.', 'Audit kaydı yine beklenmeden yazılıyor, ama bu sefer bir hata yakalayıcıyla birlikte.') },
          { from: 'api', to: 'client', label: '201 Created', note: T('The customer gets "order created".', 'Müşteri "sipariş oluşturuldu" cevabını alıyor.') },
          { from: 'audit', to: 'api', label: T('throws', 'hata fırlatıyor'), tone: 'bad', note: T('The audit write fails.', 'Audit yazması başarısız oluyor.') },
          { from: 'api', to: 'api', label: T('.catch → logger.warn', '.catch → logger.warn'), tone: 'good', state: { api: { text: T('up', 'ayakta'), tone: 'good' } }, note: T('Fire-and-forget on purpose, but the error has a home.', 'Bilinçli fire-and-forget, ama hatanın gideceği bir yer var.') },
        ],
        result: { tone: 'good', text: T('The order succeeds, the audit failure is logged, the process stays up.', 'Sipariş başarılı, audit hatası loglandı, süreç ayakta.') },
      },
    },

    'last-line': {
      title: T('An unexpected database error', 'Beklenmeyen bir veritabanı hatası'),
      actors: [
        { id: 'client', label: T('Client', 'Client') },
        { id: 'api', label: 'API' },
        { id: 'db', label: T('Database', 'Veritabanı') },
      ],
      broken: {
        steps: [
          { from: 'client', to: 'api', label: 'GET /posts', note: T('A user opens the list of posts.', 'Bir kullanıcı yazı listesini açıyor.') },
          { from: 'api', to: 'db', label: 'SELECT …', note: T('The API queries the database.', 'API veritabanına sorgu atıyor.') },
          { from: 'db', to: 'api', label: 'ECONNREFUSED 10.0.3.7:5432', tone: 'bad', note: T('The database can\'t be reached. The error contains the database server\'s internal address.', 'Veritabanına ulaşılamıyor. Hata, veritabanı sunucusunun iç adresini içeriyor.') },
          { from: 'api', to: 'client', label: T('500 + raw error', '500 + ham hata'), tone: 'crash', state: { client: { text: T('sees host, port, SQL', 'host, port, SQL görüyor'), tone: 'crash' } }, note: T('Internal hostnames and queries go straight to whoever asked.', 'İç host adları ve sorgular soran kişiye doğrudan gidiyor.') },
        ],
        result: { tone: 'crash', text: T('An attacker learns your internals from your error pages.', 'Saldırgan iç yapını hata sayfalarından öğreniyor.') },
      },
      fixed: {
        steps: [
          { from: 'client', to: 'api', label: 'GET /posts', note: T('A user opens the list of posts.', 'Bir kullanıcı yazı listesini açıyor.') },
          { from: 'api', to: 'db', label: 'SELECT …', note: T('The API queries the database.', 'API veritabanına sorgu atıyor.') },
          { from: 'db', to: 'api', label: 'ECONNREFUSED 10.0.3.7:5432', tone: 'bad', note: T('The database can\'t be reached.', 'Veritabanına ulaşılamıyor.') },
          { from: 'api', to: 'api', label: T('global filter: log all, reply little', 'global filter: hepsini logla, az cevap ver'), tone: 'good', state: { api: { text: T('logged · traceId a1b2', 'loglandı · traceId a1b2'), tone: 'good' } }, note: T('A global error handler catches it: it writes all the details to the log with a reference number, and sends the user only a short, safe message.', 'Global bir hata yakalayıcı onu yakalıyor: bütün detayları bir referans numarasıyla loga yazıyor, kullanıcıya ise sadece kısa ve güvenli bir mesaj gönderiyor.') },
          { from: 'api', to: 'client', label: '500 { traceId: a1b2 }', tone: 'good', note: T('The client gets a trace id; the details stay in the logs.', 'Client bir trace id alıyor; detaylar loglarda kalıyor.') },
        ],
        result: { tone: 'good', text: T('Safe for the user, and the trace id finds the full error in seconds.', 'Kullanıcı için güvenli, trace id de tam hatayı saniyeler içinde buluyor.') },
      },
    },

    'type-lies': {
      title: T('An error field named "constructor"', '"constructor" adlı bir hata alanı'),
      actors: [
        { id: 'svc', label: T('Other service', 'Diğer servis') },
        { id: 'api', label: 'labelFor()' },
        { id: 'ui', label: 'UI' },
      ],
      broken: {
        steps: [
          { from: 'svc', to: 'api', label: 'field: "constructor"', note: T('Another service reports a validation error on a field named "constructor".', 'Başka bir servis "constructor" adlı bir alanda doğrulama hatası bildiriyor.') },
          { from: 'api', to: 'api', label: '"constructor" in FIELD_LABEL → true', tone: 'bad', note: T('Every object inherits "constructor" from Object.prototype.', 'Her nesne "constructor"ı Object.prototype\'tan miras alır.') },
          { from: 'api', to: 'ui', label: T('Object function, typed string', 'Object fonksiyonu, tipi string'), tone: 'crash', state: { ui: { text: 'function Object() {…}', tone: 'crash' } }, note: T('The UI is handed a function where it expected text, and shows "function Object()…" to the user.', 'Arayüze metin beklediği yerde bir fonksiyon veriliyor ve kullanıcıya "function Object()…" gösteriyor.') },
        ],
        result: { tone: 'crash', text: T('The cast told TypeScript "trust me"; at runtime it was a function.', 'Cast TypeScript\'e "bana güven" dedi; çalışma anında değer bir fonksiyondu.') },
      },
      fixed: {
        steps: [
          { from: 'svc', to: 'api', label: 'field: "constructor"', note: T('The same error arrives, for a field named "constructor".', 'Aynı hata, "constructor" adlı bir alan için geliyor.') },
          { from: 'api', to: 'api', label: 'Map.get → undefined', tone: 'good', note: T('A Map has no prototype keys, and the type admits undefined.', 'Map\'te prototype key\'leri yok ve tip undefined\'ı kabul ediyor.') },
          { from: 'api', to: 'ui', label: '"constructor"', tone: 'good', state: { ui: { text: '"constructor"', tone: 'good' } }, note: T('The UI shows the field name as plain text, as intended.', 'Arayüz alan adını olması gerektiği gibi düz metin olarak gösteriyor.') },
        ],
        result: { tone: 'good', text: T('No cast, no surprise: the type matches the value.', 'Cast yok, sürpriz yok: tip değerle uyuşuyor.') },
      },
    },
  };
})();
