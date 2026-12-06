/* Case 14 flows (rendered by assets/flow.js). Texts { en, tr }. Numbers are illustrative.
 * Every step has a plain-language note: what happens, and why it matters. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['14'] = {
    outbox: {
      title: T('An order is saved, then a deploy restarts the app', 'Bir sipariş kaydediliyor, sonra bir deploy uygulamayı yeniden başlatıyor'),
      actors: [
        { id: 'api', label: T('Order API', 'Sipariş API') },
        { id: 'db', label: T('Database', 'Veritabanı') },
        { id: 'relay', label: T('Outbox relay', 'Outbox relay') },
        { id: 'queue', label: T('Queue', 'Kuyruk') },
        { id: 'wh', label: T('Warehouse', 'Depo') },
      ],
      broken: {
        steps: [
          { from: 'api', to: 'db', label: T('INSERT order o_812', 'INSERT sipariş o_812'), state: { db: T('order saved', 'sipariş kayıtlı') }, note: T('The API saves the order. The database commits it: the order now exists.', 'API siparişi kaydediyor. Veritabanı commit ediyor: sipariş artık var.') },
          { from: 'api', to: 'api', label: T('restarted by a deploy', 'deploy ile yeniden başladı'), tone: 'crash', note: T('Before the next line runs, a deploy restarts the app. This happens many times a week in a normal team.', 'Bir sonraki satır çalışmadan önce bir deploy uygulamayı yeniden başlatıyor. Normal bir ekipte bu haftada birçok kez olur.') },
          { from: 'api', to: 'queue', label: 'order.created', tone: 'bad', lost: true, note: T('The "order created" message was going to be sent on the next line. It never is.', '"Sipariş oluşturuldu" mesajı bir sonraki satırda gönderilecekti. Hiç gönderilmiyor.') },
          { from: 'wh', to: 'wh', label: T('never hears about o_812', 'o_812\'yi hiç duymuyor'), tone: 'crash', note: T('The warehouse only learns about orders from the queue, so this order is never packed. Nothing in the logs says so.', 'Depo siparişleri sadece kuyruktan öğreniyor, bu yüzden bu sipariş hiç paketlenmiyor. Log\'larda bunu söyleyen hiçbir şey yok.') },
        ],
        result: { tone: 'crash', text: T('Result: a paid order that never ships, found days later by an unhappy customer.', 'Sonuç: parası ödenmiş ama hiç gönderilmeyen bir sipariş; günler sonra mutsuz bir müşteri sayesinde bulunuyor.') },
      },
      fixed: {
        steps: [
          { from: 'api', to: 'db', label: T('INSERT order + outbox row, 1 transaction', 'INSERT sipariş + outbox satırı, 1 transaction'), tone: 'good', state: { db: T('order + message', 'sipariş + mesaj') }, note: T('The API saves the order and the "order created" message in the same transaction. Either both exist or neither does.', 'API siparişi ve "sipariş oluşturuldu" mesajını aynı transaction\'da kaydediyor. Ya ikisi birden var ya hiçbiri.') },
          { from: 'api', to: 'api', label: T('restarted by a deploy', 'deploy ile yeniden başladı'), tone: 'crash', note: T('The same deploy restarts the app. But the message is not in the app\'s memory; it is safe in the database.', 'Aynı deploy uygulamayı yeniden başlatıyor. Ama mesaj uygulamanın belleğinde değil; veritabanında güvende.') },
          { from: 'relay', to: 'db', label: T('anything not sent yet?', 'gönderilmemiş bir şey var mı?'), note: T('A small background job, the relay, checks the outbox table every second.', 'Küçük bir arka plan işi, relay, outbox tablosunu her saniye kontrol ediyor.') },
          { from: 'db', to: 'relay', label: T('1 message: m_77', '1 mesaj: m_77'), note: T('It finds the message that is waiting.', 'Bekleyen mesajı buluyor.') },
          { from: 'relay', to: 'queue', label: 'order.created (m_77)', tone: 'good', state: { db: T('m_77 sent', 'm_77 gönderildi') }, note: T('The relay sends it to the queue and marks it as sent. If it crashed before marking it, it would send it again, and the consumer would drop the duplicate by its id.', 'Relay onu kuyruğa gönderiyor ve gönderildi olarak işaretliyor. İşaretlemeden önce çökseydi tekrar gönderirdi; tüketici de kopyayı id\'sinden tanıyıp elerdi.') },
          { from: 'queue', to: 'wh', label: T('pack o_812', 'o_812\'yi paketle'), tone: 'good', note: T('The warehouse receives the message a few seconds late, but it receives it.', 'Depo mesajı birkaç saniye geç alıyor ama alıyor.') },
        ],
        result: { tone: 'good', text: T('Result: the restart only delays the message; it is never lost.', 'Sonuç: yeniden başlatma mesajı sadece geciktiriyor; mesaj asla kaybolmuyor.') },
      },
    },

    delivery: {
      title: T('A worker restarts right after adding loyalty points', 'Bir worker sadakat puanını ekledikten hemen sonra yeniden başlıyor'),
      actors: [
        { id: 'queue', label: T('Queue', 'Kuyruk') },
        { id: 'worker', label: T('Loyalty worker', 'Sadakat worker\'ı') },
        { id: 'db', label: T('Database', 'Veritabanı') },
      ],
      broken: {
        steps: [
          { from: 'queue', to: 'worker', label: T('m_77: order 812 by c_9', 'm_77: c_9\'un 812 siparişi'), note: T('The queue delivers the "order created" message to the worker.', 'Kuyruk "sipariş oluşturuldu" mesajını worker\'a teslim ediyor.') },
          { from: 'worker', to: 'db', label: T('points +50', 'puan +50'), state: { db: T('c_9: 50 points', 'c_9: 50 puan') }, note: T('The worker adds 50 points to the customer.', 'Worker müşteriye 50 puan ekliyor.') },
          { from: 'worker', to: 'worker', label: T('restarted before the ack', 'ack\'ten önce yeniden başladı'), tone: 'crash', note: T('Before it can tell the queue "done" (the ack), the worker restarts.', 'Kuyruğa "bitti" (ack) diyemeden worker yeniden başlıyor.') },
          { from: 'queue', to: 'worker', label: T('m_77 again', 'yine m_77'), tone: 'bad', note: T('The queue never got the ack, so it assumes the message was not processed and delivers it again. This is normal "at-least-once" behaviour.', 'Kuyruk ack\'i hiç almadı, bu yüzden mesajın işlenmediğini varsayıp tekrar teslim ediyor. Bu normal "en az bir kez" davranışı.') },
          { from: 'worker', to: 'db', label: T('points +50', 'puan +50'), tone: 'bad', state: { db: { text: T('c_9: 100 points', 'c_9: 100 puan'), tone: 'crash' } }, note: T('The worker doesn\'t know it already did this, so it adds 50 points again.', 'Worker bunu zaten yaptığını bilmiyor, bu yüzden 50 puanı tekrar ekliyor.') },
        ],
        result: { tone: 'crash', text: T('Result: 100 points for one order. Every restart can double something.', 'Sonuç: tek sipariş için 100 puan. Her yeniden başlatma bir şeyi ikiye katlayabilir.') },
      },
      fixed: {
        steps: [
          { from: 'queue', to: 'worker', label: T('m_77: order 812 by c_9', 'm_77: c_9\'un 812 siparişi'), note: T('The same message arrives.', 'Aynı mesaj geliyor.') },
          { from: 'worker', to: 'db', label: T('save "m_77 processed" + points +50, 1 transaction', '"m_77 işlendi" + puan +50 kaydet, 1 transaction'), tone: 'good', state: { db: T('c_9: 50 · m_77 seen', 'c_9: 50 · m_77 görüldü') }, note: T('This time the worker records the message id and adds the points in the same transaction.', 'Bu sefer worker mesaj id\'sini kaydediyor ve puanı aynı transaction\'da ekliyor.') },
          { from: 'worker', to: 'worker', label: T('restarted before the ack', 'ack\'ten önce yeniden başladı'), tone: 'crash', note: T('Same restart, same missing ack.', 'Aynı yeniden başlatma, aynı eksik ack.') },
          { from: 'queue', to: 'worker', label: T('m_77 again', 'yine m_77'), note: T('The queue delivers the message again, as before.', 'Kuyruk mesajı daha önceki gibi tekrar teslim ediyor.') },
          { from: 'worker', to: 'db', label: T('"m_77 processed"?', '"m_77 işlendi mi?"'), note: T('Before doing anything, the worker checks whether this message id was already processed.', 'Bir şey yapmadan önce worker bu mesaj id\'sinin daha önce işlenip işlenmediğini kontrol ediyor.') },
          { from: 'db', to: 'worker', label: T('yes → skip', 'evet → atla'), tone: 'good', state: { db: T('c_9: still 50', 'c_9: hâlâ 50') }, note: T('It was, so the worker does nothing and acknowledges the message.', 'İşlenmiş, bu yüzden worker hiçbir şey yapmıyor ve mesajı onaylıyor.') },
        ],
        result: { tone: 'good', text: T('Result: 50 points, however many times the message arrives.', 'Sonuç: mesaj kaç kez gelirse gelsin 50 puan.') },
      },
    },

    eventual: {
      title: T('A user changes their name and reloads the page', 'Bir kullanıcı adını değiştirip sayfayı yeniliyor'),
      actors: [
        { id: 'user', label: T('User', 'Kullanıcı') },
        { id: 'api', label: T('API', 'API') },
        { id: 'primary', label: T('Primary DB', 'Ana veritabanı') },
        { id: 'replica', label: T('Read replica', 'Okuma kopyası') },
      ],
      broken: {
        steps: [
          { from: 'user', to: 'api', label: T('PATCH name = "Ada L."', 'PATCH isim = "Ada L."'), note: T('The user saves a new display name.', 'Kullanıcı yeni bir görünen ad kaydediyor.') },
          { from: 'api', to: 'primary', label: 'UPDATE', state: { primary: '"Ada L."' }, note: T('Writes always go to the primary database, which now has the new name.', 'Yazmalar her zaman ana veritabanına gidiyor; artık yeni isim orada.') },
          { from: 'primary', to: 'replica', label: T('copying… (1 s behind)', 'kopyalanıyor… (1 sn geride)'), state: { replica: '"Ada"' }, note: T('The read replica gets the change about a second later. Until then it still has the old name.', 'Okuma kopyası değişikliği yaklaşık bir saniye sonra alıyor. O zamana kadar eski isim duruyor.') },
          { from: 'user', to: 'api', label: T('GET /me (80 ms later)', 'GET /me (80 ms sonra)'), note: T('The page reloads almost immediately and asks for the profile.', 'Sayfa neredeyse hemen yenileniyor ve profili istiyor.') },
          { from: 'api', to: 'replica', label: T('read', 'oku'), note: T('Reads go to the replica to spread the load.', 'Yükü dağıtmak için okumalar kopyaya gidiyor.') },
          { from: 'replica', to: 'user', label: '"Ada"', tone: 'bad', note: T('The user sees the old name and thinks saving failed. They save again, or contact support.', 'Kullanıcı eski ismi görüyor ve kaydetmenin başarısız olduğunu düşünüyor. Tekrar kaydediyor ya da desteğe yazıyor.') },
        ],
        result: { tone: 'bad', text: T('Result: the save worked, but the user can\'t see it.', 'Sonuç: kaydetme çalıştı ama kullanıcı bunu göremiyor.') },
      },
      fixed: {
        steps: [
          { from: 'user', to: 'api', label: T('PATCH name = "Ada L."', 'PATCH isim = "Ada L."'), note: T('The same save.', 'Aynı kaydetme.') },
          { from: 'api', to: 'primary', label: 'UPDATE … RETURNING', state: { primary: '"Ada L."' }, note: T('The primary is updated and returns the new row.', 'Ana veritabanı güncelleniyor ve yeni satırı dönüyor.') },
          { from: 'api', to: 'user', label: T('200 "Ada L."', '200 "Ada L."'), tone: 'good', note: T('The API returns the new profile in the response, so the page can show it without reading again.', 'API yeni profili cevapta dönüyor; sayfa tekrar okumadan onu gösterebiliyor.') },
          { from: 'user', to: 'api', label: T('GET /me (80 ms later)', 'GET /me (80 ms sonra)'), note: T('If the page reloads anyway, the API knows this user just wrote something.', 'Sayfa yine de yenilenirse API bu kullanıcının az önce bir şey yazdığını biliyor.') },
          { from: 'api', to: 'primary', label: T('read (just wrote)', 'oku (az önce yazdı)'), note: T('For a few seconds after a write, this user\'s reads go to the primary instead of the replica.', 'Bir yazmadan sonraki birkaç saniye boyunca bu kullanıcının okumaları kopya yerine ana veritabanına gidiyor.') },
          { from: 'primary', to: 'user', label: '"Ada L."', tone: 'good', state: { replica: '"Ada L."' }, note: T('The user sees the new name. Other users read from the replica, which catches up a second later; that\'s fine for them.', 'Kullanıcı yeni ismi görüyor. Diğer kullanıcılar bir saniye sonra yetişen kopyadan okuyor; onlar için bu sorun değil.') },
        ],
        result: { tone: 'good', text: T('Result: the user always sees their own change; the replica can still lag for everyone else.', 'Sonuç: kullanıcı kendi değişikliğini her zaman görüyor; kopya diğer herkes için yine geriden gelebilir.') },
      },
    },

    saga: {
      title: T('An item goes out of stock after the customer clicks "Pay"', 'Müşteri "Öde"ye bastıktan sonra bir ürünün stoğu bitiyor'),
      actors: [
        { id: 'order', label: T('Order service', 'Sipariş servisi') },
        { id: 'stock', label: T('Stock service', 'Stok servisi') },
        { id: 'pay', label: T('Payment service', 'Ödeme servisi') },
      ],
      broken: {
        steps: [
          { from: 'order', to: 'order', label: T('status: CONFIRMED', 'durum: CONFIRMED'), tone: 'bad', state: { order: T('CONFIRMED', 'CONFIRMED') }, note: T('The order is marked confirmed right away, before anything has actually been checked.', 'Sipariş, henüz hiçbir şey kontrol edilmeden hemen onaylandı olarak işaretleniyor.') },
          { from: 'order', to: 'pay', label: T('charge 1,250 TL', '1.250 TL çek'), state: { pay: { text: T('charged', 'çekildi'), tone: 'bad' } }, note: T('The money is taken first: the step that is hardest to undo.', 'Önce para çekiliyor: geri alması en zor adım.') },
          { from: 'order', to: 'stock', label: T('reserve SKU-7', 'SKU-7 ayır'), note: T('Then it tries to reserve the item.', 'Sonra ürünü ayırmaya çalışıyor.') },
          { from: 'stock', to: 'order', label: T('out of stock', 'stok yok'), tone: 'crash', note: T('Someone else bought the last one a moment ago.', 'Son ürünü bir an önce başkası almış.') },
          { from: 'order', to: 'order', label: T('nothing is undone', 'hiçbir şey geri alınmıyor'), tone: 'crash', note: T('The error is thrown, but there are no undo steps: the payment stays charged and the order stays "confirmed".', 'Hata fırlatılıyor ama geri alma adımı yok: ödeme çekilmiş kalıyor, sipariş "onaylanmış" kalıyor.') },
        ],
        result: { tone: 'crash', text: T('Result: the customer paid for an order that will never ship; someone must refund by hand.', 'Sonuç: müşteri hiç gönderilmeyecek bir siparişin parasını ödedi; birinin elle iade yapması gerekiyor.') },
      },
      fixed: {
        steps: [
          { from: 'order', to: 'order', label: T('status: PENDING', 'durum: PENDING'), state: { order: 'PENDING' }, note: T('The order starts as "pending". Its current step is stored in the database, so a crash can continue from here.', 'Sipariş "beklemede" olarak başlıyor. Hangi adımda olduğu veritabanında saklanıyor; bir çökme buradan devam edebilir.') },
          { from: 'order', to: 'stock', label: T('reserve SKU-7', 'SKU-7 ayır'), note: T('The easy-to-undo step comes first: reserving stock.', 'Geri alması kolay olan adım önce geliyor: stoğu ayırmak.') },
          { from: 'stock', to: 'order', label: T('out of stock', 'stok yok'), tone: 'bad', note: T('It fails, just like before.', 'Daha önceki gibi başarısız oluyor.') },
          { from: 'order', to: 'order', label: T('status: CANCELLED', 'durum: CANCELLED'), tone: 'good', state: { order: { text: 'CANCELLED', tone: 'good' }, pay: T('never called', 'hiç çağrılmadı') }, note: T('The order is cancelled. The payment service was never called, so the customer was never charged. If the payment had failed after the stock was reserved, a compensation step would release the stock.', 'Sipariş iptal ediliyor. Ödeme servisi hiç çağrılmadı, yani müşteriden hiç ücret alınmadı. Ödeme stok ayrıldıktan sonra başarısız olsaydı, bir telafi adımı stoğu serbest bırakırdı.') },
        ],
        result: { tone: 'good', text: T('Result: "Out of stock. You were not charged." No refund needed.', 'Sonuç: "Stok yok. Ücret alınmadı." İade gerekmiyor.') },
      },
    },
  };
})();
