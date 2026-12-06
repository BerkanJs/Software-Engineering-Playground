/* Case 03 flows (rendered by assets/flow.js). Texts { en, tr }. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['03'] = {
    'idempotency-key': {
      title: T('The response is lost, the client retries', 'Cevap yolda kayboluyor, client tekrar deniyor'),
      actors: [
        { id: 'client', label: T('Client', 'Client') },
        { id: 'api', label: 'API' },
        { id: 'db', label: T('Database', 'Veritabanı'), state: T('orders: 0', 'siparişler: 0') },
      ],
      broken: {
        steps: [
          { from: 'client', to: 'api', label: 'POST /orders', note: T('The customer presses "Place order".', 'Müşteri "Siparişi ver"e basıyor.') },
          { from: 'api', to: 'db', label: 'INSERT order #1', state: { db: T('orders: 1', 'siparişler: 1') }, note: T('The API saves order #1 in the database.', 'API 1 numaralı siparişi veritabanına kaydediyor.') },
          { from: 'api', to: 'client', label: '201', tone: 'bad', lost: true, note: T('The order is saved, but the response never reaches the client.', 'Sipariş kaydedildi ama cevap client\'a hiç ulaşmadı.') },
          { from: 'client', to: 'client', label: T('timeout → retry', 'timeout → tekrar dene'), tone: 'bad', note: T('The client waits, gets no answer, and assumes the request failed, so it sends it again.', 'Client bekliyor, cevap alamıyor ve isteğin başarısız olduğunu varsayıp tekrar gönderiyor.') },
          { from: 'client', to: 'api', label: 'POST /orders', note: T('The same order request arrives a second time. The API can\'t tell it\'s a repeat.', 'Aynı sipariş isteği ikinci kez geliyor. API bunun bir tekrar olduğunu anlayamıyor.') },
          { from: 'api', to: 'db', label: 'INSERT order #2', tone: 'crash', state: { db: { text: T('orders: 2', 'siparişler: 2'), tone: 'crash' } }, note: T('So it saves order #2.', 'Bu yüzden 2 numaralı siparişi kaydediyor.') },
          { from: 'api', to: 'client', label: '201', note: T('This time the answer arrives. The customer thinks they ordered once.', 'Bu sefer cevap ulaşıyor. Müşteri bir kez sipariş verdiğini sanıyor.') },
        ],
        result: { tone: 'crash', text: T('Two orders for one click: the customer is charged twice.', 'Tek tıklamaya iki sipariş: müşteriden iki kez para çekiliyor.') },
      },
      fixed: {
        steps: [
          { from: 'client', to: 'api', label: 'POST · Key: k1', note: T('The order is sent with an idempotency key (k1): a unique label meaning "this is one ordering attempt".', 'Sipariş bir idempotency key ile gönderiliyor (k1): "bu tek bir sipariş denemesidir" anlamına gelen benzersiz bir etiket.') },
          { from: 'api', to: 'db', label: T('INSERT order + key k1', 'INSERT sipariş + key k1'), state: { db: T('orders: 1 · k1 saved', 'siparişler: 1 · k1 kayıtlı') }, note: T('The key and the response are stored in the same transaction as the order.', 'Key ve cevap, siparişle aynı transaction\'da saklanıyor.') },
          { from: 'api', to: 'client', label: '201', tone: 'bad', lost: true, note: T('The answer is lost on the way back.', 'Cevap dönüşte kayboluyor.') },
          { from: 'client', to: 'client', label: T('retry with the SAME key', 'AYNI key ile tekrar'), tone: 'good', note: T('The client retries, but with the same key, because it\'s still the same order.', 'Client tekrar deniyor, ama aynı key ile; çünkü hâlâ aynı sipariş.') },
          { from: 'client', to: 'api', label: 'POST · Key: k1', note: T('The repeat arrives with key k1.', 'Tekrar, k1 key\'iyle geliyor.') },
          { from: 'api', to: 'db', label: T('k1 seen?', 'k1 var mı?'), note: T('Before doing anything, the API checks: have I seen k1 before?', 'API bir şey yapmadan önce kontrol ediyor: k1\'i daha önce gördüm mü?') },
          { from: 'db', to: 'api', label: T('yes → stored 201', 'var → kayıtlı 201'), tone: 'good', note: T('Yes, and the original answer is stored with it.', 'Evet, ve asıl cevap da onunla birlikte saklanmış.') },
          { from: 'api', to: 'client', label: T('201 (replayed)', '201 (tekrar oynatıldı)'), tone: 'good', state: { db: { text: T('orders: 1', 'siparişler: 1'), tone: 'good' } }, note: T('The API sends the stored answer again instead of creating a second order. Still exactly one order.', 'API ikinci bir sipariş oluşturmak yerine saklanan cevabı tekrar gönderiyor. Hâlâ tam bir sipariş.') },
        ],
        result: { tone: 'good', text: T('Same key, same answer, still one order. Retrying is now harmless.', 'Aynı key, aynı cevap, hâlâ tek sipariş. Tekrar denemek artık zararsız.') },
      },
    },

    'check-then-act': {
      title: T('Two sign-ups with the same email at the same moment', 'Aynı anda aynı e-postayla iki kayıt'),
      actors: [
        { id: 'a', label: T('Request A', 'İstek A') },
        { id: 'b', label: T('Request B', 'İstek B') },
        { id: 'db', label: T('Database', 'Veritabanı'), state: T('users: 0', 'kullanıcılar: 0') },
      ],
      broken: {
        steps: [
          { from: 'a', to: 'db', label: T('exists(ali@x)?', 'var mı(ali@x)?'), note: T('Request A asks: is ali@x already registered?', 'A isteği soruyor: ali@x zaten kayıtlı mı?') },
          { from: 'b', to: 'db', label: T('exists(ali@x)?', 'var mı(ali@x)?'), note: T('At the same moment, request B asks the same thing.', 'Aynı anda B isteği de aynı şeyi soruyor.') },
          { from: 'db', to: 'a', label: T('no', 'yok'), note: T('The database tells A: no.', 'Veritabanı A\'ya "hayır" diyor.') },
          { from: 'db', to: 'b', label: T('no', 'yok'), note: T('Both checks run before either insert: both see "not there".', 'İki kontrol de insert\'lerden önce çalışıyor: ikisi de "yok" görüyor.') },
          { from: 'a', to: 'db', label: 'INSERT', state: { db: T('users: 1', 'kullanıcılar: 1') }, note: T('A inserts the user.', 'A kullanıcıyı ekliyor.') },
          { from: 'b', to: 'db', label: 'INSERT', tone: 'crash', state: { db: { text: T('users: 2 (duplicate)', 'kullanıcılar: 2 (kopya)'), tone: 'crash' } }, note: T('B also inserts the same email, because it was told "no" too. Now there are two accounts for one email.', 'B de aynı e-postayı ekliyor, çünkü ona da "hayır" denmişti. Artık bir e-postaya iki hesap var.') },
        ],
        result: { tone: 'crash', text: T('The "rule" in code was checked twice and broken once: two accounts for one email.', 'Koddaki "kural" iki kez kontrol edildi, bir kez çiğnendi: bir e-postaya iki hesap.') },
      },
      fixed: {
        steps: [
          { from: 'db', to: 'db', label: 'UNIQUE(email)', tone: 'good', note: T('The rule lives in the database, so check and insert are one atomic step.', 'Kural veritabanında, yani kontrol ve insert tek atomik adım.') },
          { from: 'a', to: 'db', label: 'INSERT ali@x', note: T('Request A inserts directly, without checking first.', 'A isteği önce kontrol etmeden doğrudan ekliyor.') },
          { from: 'b', to: 'db', label: 'INSERT ali@x', note: T('Request B does the same at the same moment.', 'B isteği aynı anda aynısını yapıyor.') },
          { from: 'db', to: 'a', label: T('created', 'oluşturuldu'), tone: 'good', state: { db: { text: T('users: 1', 'kullanıcılar: 1'), tone: 'good' } }, note: T('A arrives first and is created.', 'A önce geliyor ve oluşturuluyor.') },
          { from: 'db', to: 'b', label: T('23505 → 409 taken', '23505 → 409 alınmış'), tone: 'good', note: T('The database refuses B because the email must be unique. The API turns that into a clear "409: already taken".', 'Veritabanı e-posta benzersiz olmak zorunda olduğu için B\'yi reddediyor. API bunu net bir "409: zaten alınmış" cevabına çeviriyor.') },
        ],
        result: { tone: 'good', text: T('Exactly one account; the loser gets a clear 409 instead of a duplicate.', 'Tam bir hesap; kaybeden taraf kopya yerine net bir 409 alıyor.') },
      },
    },

    'out-of-order': {
      title: T('A slow old response lands after the new one', 'Yavaş eski cevap yenisinden sonra geliyor'),
      actors: [
        { id: 'user', label: T('User', 'Kullanıcı') },
        { id: 'ui', label: 'UI', state: T('showing: -', 'gösterilen: -') },
        { id: 'api', label: 'Search API' },
      ],
      broken: {
        steps: [
          { from: 'user', to: 'ui', label: T('types "a"', '"a" yazıyor'), note: T('The user types "a" in the search box.', 'Kullanıcı arama kutusuna "a" yazıyor.') },
          { from: 'ui', to: 'api', label: '?q=a', note: T('A search for "a" is sent.', '"a" için bir arama gönderiliyor.') },
          { from: 'user', to: 'ui', label: T('types "ab"', '"ab" yazıyor'), note: T('The user keeps typing: "ab".', 'Kullanıcı yazmaya devam ediyor: "ab".') },
          { from: 'ui', to: 'api', label: '?q=ab', note: T('A search for "ab" is sent too. Now two searches are on their way.', '"ab" için de bir arama gönderiliyor. Şimdi yolda iki arama var.') },
          { from: 'api', to: 'ui', label: T('results "ab"', '"ab" sonuçları'), state: { ui: T('showing: ab', 'gösterilen: ab') }, note: T('The "ab" results arrive first and are shown. Correct so far.', '"ab" sonuçları önce geliyor ve gösteriliyor. Buraya kadar doğru.') },
          { from: 'api', to: 'ui', label: T('results "a" (slow)', '"a" sonuçları (yavaş)'), tone: 'crash', state: { ui: { text: T('showing: a ✗', 'gösterilen: a ✗'), tone: 'crash' } }, note: T('The last response to arrive wins, not the last one asked for.', 'Kazanan son istenen değil, son gelen cevap.') },
        ],
        result: { tone: 'crash', text: T('The box says "ab", the list shows results for "a". No error anywhere.', 'Kutuda "ab" yazıyor, liste "a" sonuçlarını gösteriyor. Hiçbir yerde hata yok.') },
      },
      fixed: {
        steps: [
          { from: 'user', to: 'ui', label: T('types "a"', '"a" yazıyor'), note: T('The user types "a".', 'Kullanıcı "a" yazıyor.') },
          { from: 'ui', to: 'api', label: '?q=a', note: T('A search for "a" is sent.', '"a" için bir arama gönderiliyor.') },
          { from: 'user', to: 'ui', label: T('types "ab"', '"ab" yazıyor'), note: T('The user keeps typing: "ab".', 'Kullanıcı yazmaya devam ediyor: "ab".') },
          { from: 'ui', to: 'ui', label: T('abort ?q=a', '?q=a iptal'), tone: 'good', note: T('A new query aborts the previous one (AbortController / TanStack Query key).', 'Yeni sorgu bir öncekini iptal ediyor (AbortController / TanStack Query key).') },
          { from: 'ui', to: 'api', label: '?q=ab', note: T('Only the "ab" search is still active.', 'Sadece "ab" araması hâlâ aktif.') },
          { from: 'api', to: 'ui', label: T('results "ab"', '"ab" sonuçları'), tone: 'good', state: { ui: { text: T('showing: ab', 'gösterilen: ab'), tone: 'good' } }, note: T('The "ab" results arrive and are shown.', '"ab" sonuçları geliyor ve gösteriliyor.') },
          { from: 'api', to: 'ui', label: T('results "a"', '"a" sonuçları'), tone: 'bad', lost: true, note: T('The old "a" request was cancelled, so its late answer is never shown.', 'Eski "a" isteği iptal edildiği için geç gelen cevabı hiç gösterilmiyor.') },
        ],
        result: { tone: 'good', text: T('The stale response is dropped; the screen always matches the input.', 'Eski cevap atılıyor; ekran her zaman input ile uyumlu.') },
      },
    },

    'lost-update': {
      title: T('Two editors save the same post', 'İki editör aynı yazıyı kaydediyor'),
      actors: [
        { id: 'a', label: T('Editor A', 'Editör A') },
        { id: 'b', label: T('Editor B', 'Editör B') },
        { id: 'db', label: T('Database', 'Veritabanı'), state: T('v1 · title: Old', 'v1 · başlık: Eski') },
      ],
      broken: {
        steps: [
          { from: 'db', to: 'a', label: T('read v1', 'v1 oku'), note: T('Editor A opens the post: version 1.', 'A editörü yazıyı açıyor: sürüm 1.') },
          { from: 'db', to: 'b', label: T('read v1', 'v1 oku'), note: T('Editor B opens the same post, also version 1.', 'B editörü aynı yazıyı açıyor; o da sürüm 1.') },
          { from: 'a', to: 'db', label: T('save title="New"', 'kaydet başlık="Yeni"'), state: { db: T('title: New', 'başlık: Yeni') }, note: T('A changes the title and saves.', 'A başlığı değiştirip kaydediyor.') },
          { from: 'b', to: 'db', label: T('save whole v1 + body', 'tüm v1 + gövde kaydet'), tone: 'crash', state: { db: { text: T('title: Old ✗', 'başlık: Eski ✗'), tone: 'crash' } }, note: T('B sends the whole object it read earlier, including the old title.', 'B daha önce okuduğu nesnenin tamamını, eski başlıkla birlikte gönderiyor.') },
          { from: 'db', to: 'b', label: '200 OK', note: T('The save succeeds, and nobody gets a warning.', 'Kayıt başarılı oluyor ve kimse bir uyarı almıyor.') },
        ],
        result: { tone: 'crash', text: T('A\'s change is gone. No error, no log, nobody knows.', 'A\'nın değişikliği kayboldu. Hata yok, log yok, kimse bilmiyor.') },
      },
      fixed: {
        steps: [
          { from: 'db', to: 'a', label: T('read v1', 'v1 oku'), note: T('Editor A opens the post: version 1.', 'A editörü yazıyı açıyor: sürüm 1.') },
          { from: 'db', to: 'b', label: T('read v1', 'v1 oku'), note: T('Editor B opens the same post, also version 1.', 'B editörü aynı yazıyı açıyor; o da sürüm 1.') },
          { from: 'a', to: 'db', label: T('save … WHERE version=1', 'kaydet … WHERE version=1'), tone: 'good', state: { db: { text: T('v2 · title: New', 'v2 · başlık: Yeni'), tone: 'good' } }, note: T('A saves, saying "only if it\'s still version 1". It is, so the save succeeds and the post becomes version 2.', 'A "sadece hâlâ sürüm 1 ise" diyerek kaydediyor. Öyle, kayıt başarılı oluyor ve yazı sürüm 2 oluyor.') },
          { from: 'b', to: 'db', label: T('save … WHERE version=1', 'kaydet … WHERE version=1'), note: T('Version is already 2, so the UPDATE matches 0 rows.', 'Version zaten 2, yani UPDATE 0 satır etkiliyor.') },
          { from: 'db', to: 'b', label: T('0 rows → 409 Conflict', '0 satır → 409 Conflict'), tone: 'good', note: T('Nothing is overwritten; B gets "409 Conflict": someone changed this in the meantime.', 'Hiçbir şeyin üzerine yazılmıyor; B "409 Conflict" alıyor: bu arada biri bunu değiştirdi.') },
          { from: 'b', to: 'b', label: T('reload v2, re-apply body', 'v2\'yi yükle, gövdeyi tekrar uygula'), tone: 'good', note: T('B loads the latest version and re-applies their change on top of it. Both changes survive.', 'B en son sürümü yükleyip kendi değişikliğini onun üzerine tekrar uyguluyor. İki değişiklik de korunuyor.') },
        ],
        result: { tone: 'good', text: T('The silent loss became an explicit conflict that B can resolve.', 'Sessiz kayıp, B\'nin çözebileceği açık bir çakışmaya dönüştü.') },
      },
    },
  };
})();
