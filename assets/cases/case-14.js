/* Case 14: Distributed System Basics. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '14',
    title: T('Distributed System Basics', 'Distributed System Temelleri'),
    summary: T(
      'As soon as work is split across a database, a queue and other services, the "all or nothing" guarantee of a transaction is gone. Messages get lost between two steps, arrive twice, arrive late, and a failure halfway leaves half the work done.',
      'İş bir veritabanı, bir kuyruk ve başka servisler arasında bölündüğü anda transaction\'ın "ya hepsi ya hiçbiri" garantisi kaybolur. Mesajlar iki adım arasında kaybolur, iki kez gelir, geç gelir; yarıda kalan bir hata da işin yarısını yapılmış bırakır.',
    ),
    rule: T(
      'Save data and its message in one transaction (outbox). Process every message as if it will arrive twice (idempotent consumer). Expect other copies of the data to lag behind, and let users see their own writes. Split cross-service operations into steps with compensations (saga).',
      'Veriyi ve mesajını tek bir transaction\'da kaydet (outbox). Her mesajı iki kez gelecekmiş gibi işle (idempotent consumer). Verinin diğer kopyalarının geriden geleceğini bekle ve kullanıcının kendi yazdığını görmesini sağla. Servisler arası işlemleri telafi adımları olan adımlara böl (saga).',
    ),

    topics: [
      {
        id: 'outbox',
        title: T('The dual write problem & the outbox', 'Dual write problemi ve outbox'),
        problem: T(
          'An order is saved to the database, then an "order created" message is sent to the queue. If the app crashes or the queue is unreachable between those two lines, the order exists but nobody downstream ever hears about it: no confirmation email, no shipment.',
          'Sipariş veritabanına kaydediliyor, sonra kuyruğa "sipariş oluşturuldu" mesajı gönderiliyor. Bu iki satırın arasında uygulama çökerse ya da kuyruğa ulaşılamazsa sipariş var olur ama sonraki servislerin hiçbiri bundan haberdar olmaz: onay e-postası yok, kargo yok.',
        ),
        stacks: {
          nest: {
            file: 'orders.service.ts',
            lang: 'typescript',
            broken: `
async createOrder(dto: CreateOrderDto) {
  const order = await this.db.order.create({ data: dto });          // 1) database ||| 1) veritabanı
  // A crash or a queue outage here leaves an order nobody will ever ship. ||| Burada bir çökme ya da kuyruk kesintisi, kimsenin göndermeyeceği bir sipariş bırakır.
  await this.queue.publish('order.created', { orderId: order.id });  // 2) queue ||| 2) kuyruk
  return order;
}`,
            fixed: `
async createOrder(dto: CreateOrderDto) {
  // The order and its message are saved in ONE transaction: both or neither. ||| Sipariş ve mesajı TEK bir transaction'da kaydediliyor: ya ikisi ya hiçbiri.
  return this.db.$transaction(async (tx) => {
    const order = await tx.order.create({ data: dto });
    await tx.outbox.create({
      data: { id: randomUUID(), type: 'order.created', payload: { orderId: order.id } },
    });
    return order;
  });
}

// A relay sends waiting outbox rows to the queue, every second. ||| Bir relay, bekleyen outbox satırlarını her saniye kuyruğa gönderiyor.
@Interval(1000)
async relay() {
  const rows = await this.db.outbox.findMany({ where: { sentAt: null }, take: 100 });
  for (const m of rows) {
    await this.queue.publish(m.type, m.payload, { messageId: m.id });
    await this.db.outbox.update({ where: { id: m.id }, data: { sentAt: new Date() } });
  }
}`,
            derived: [
              { title: T('App restarts right after saving the order', 'Uygulama siparişi kaydettikten hemen sonra yeniden başlıyor'), broken: crash(T('Order saved, message <strong>never sent</strong>: no email, no shipment', 'Sipariş kaydedildi, mesaj <strong>hiç gönderilmedi</strong>: e-posta yok, kargo yok')), fixed: good(T('Message waits in the outbox; the relay sends it after the restart', 'Mesaj outbox\'ta bekliyor; relay yeniden başladıktan sonra gönderiyor')) },
              { title: T('Queue is unreachable for 2 minutes', 'Kuyruğa 2 dakika ulaşılamıyor'), broken: bad(T('Every order in those 2 minutes loses its message (or the request fails)', 'O 2 dakikadaki her sipariş mesajını kaybediyor (ya da istek başarısız oluyor)')), fixed: good(T('Orders succeed; messages are delivered when the queue is back', 'Siparişler başarılı; mesajlar kuyruk geri gelince teslim ediliyor')) },
            ],
          },
          dotnet: {
            file: 'OrderService.cs',
            lang: 'csharp',
            broken: `
public async Task<Order> CreateOrder(CreateOrder cmd)
{
    var order = new Order(cmd);
    db.Orders.Add(order);
    await db.SaveChangesAsync();                           // committed ||| commit edildi
    await bus.Publish(new OrderCreated(order.Id));         // separate system, separate failure ||| ayrı sistem, ayrı hata
    return order;
}`,
            fixed: `
// MassTransit's EF Core outbox: Publish() writes to an outbox table in the same DbContext, ||| MassTransit'in EF Core outbox'ı: Publish() aynı DbContext'teki bir outbox tablosuna yazar,
// and a background delivery service sends it after SaveChanges commits. ||| SaveChanges commit olduktan sonra bir arka plan servisi onu gönderir.
// builder.Services.AddMassTransit(x => x.AddEntityFrameworkOutbox<AppDb>(o => { o.UsePostgres(); o.UseBusOutbox(); }));

public async Task<Order> CreateOrder(CreateOrder cmd)
{
    var order = new Order(cmd);
    db.Orders.Add(order);
    await publishEndpoint.Publish(new OrderCreated(order.Id));   // stored, not sent yet ||| saklandı, henüz gönderilmedi
    await db.SaveChangesAsync();                                 // order + message commit together ||| sipariş + mesaj birlikte commit
    return order;
}`,
            derived: [
              { title: T('Process crashes between SaveChanges and Publish', 'Süreç SaveChanges ile Publish arasında çöküyor'), broken: crash(T('Order exists, OrderCreated is lost', 'Sipariş var, OrderCreated kayboldu')), fixed: good(T('Nothing is "between": the message is in the same commit and is delivered later', 'Arada bir şey yok: mesaj aynı commit\'te ve daha sonra teslim ediliyor')) },
            ],
          },
          react: {
            file: 'components/CheckoutButton.tsx',
            lang: 'tsx',
            broken: `
async function onPay(cart: Cart) {
  // The browser coordinates two separate writes. ||| Tarayıcı iki ayrı yazmayı koordine ediyor.
  const order = await api.post('/orders', cart);
  // If the tab closes or the network drops here, the second call never happens. ||| Sekme burada kapanırsa ya da ağ koparsa ikinci çağrı hiç olmaz.
  await api.post('/loyalty/points', { orderId: order.id, points: 50 });
  router.push(\`/orders/\${order.id}\`);
}`,
            fixed: `
async function onPay(cart: Cart) {
  // ONE call. The backend saves the order and a "grant points" outbox message ||| TEK çağrı. Backend siparişi ve bir "puan ver" outbox mesajını
  // together; the points are granted in the background, even if the tab closes. ||| birlikte kaydeder; puanlar sekme kapansa bile arka planda verilir.
  const order = await api.post('/orders', cart, {
    headers: { 'Idempotency-Key': intentKey.current },   // Case 03 ||| Case 03
  });
  router.push(\`/orders/\${order.id}\`);
}`,
            derived: [
              { title: T('User closes the tab right after paying', 'Kullanıcı ödeme yaptıktan hemen sonra sekmeyi kapatıyor'), broken: bad(T('Order created, loyalty points <strong>never granted</strong>', 'Sipariş oluştu, sadakat puanı <strong>hiç verilmedi</strong>')), fixed: good(T('Points granted in the background from the outbox', 'Puanlar outbox üzerinden arka planda verildi')) },
            ],
          },
        },
        takeaways: [
          { title: T('One transaction, one system', 'Tek transaction, tek sistem'), text: T('You can\'t make a database and a queue commit together. Write the message into the database instead, in the same transaction as the data.', 'Bir veritabanını ve bir kuyruğu birlikte commit ettiremezsin. Bunun yerine mesajı da veritabanına, verilerle aynı transaction\'da yaz.') },
          { title: T('The relay may send twice', 'Relay iki kez gönderebilir'), text: T('If it crashes after publishing but before marking the row, it resends. That\'s accepted on purpose; consumers drop duplicates by message id.', 'Gönderdikten sonra ama satırı işaretlemeden önce çökerse tekrar gönderir. Bu bilerek kabul edilir; tüketiciler tekrarı mesaj id\'siyle eler.') },
          { title: T('Not the browser\'s job', 'Tarayıcının işi değil'), text: T('A browser that makes two dependent writes is a dual write you can\'t fix. Send one request and let the backend do the rest reliably.', 'Birbirine bağlı iki yazma yapan bir tarayıcı, düzeltemeyeceğin bir dual write\'tır. Tek istek gönder, gerisini backend güvenilir şekilde yapsın.') },
        ],
      },

      {
        id: 'delivery',
        title: T('Messages arrive twice', 'Mesajlar iki kez gelir'),
        problem: T(
          'Queues deliver at least once: if a consumer processes a message but restarts before acknowledging it, the queue delivers it again. A consumer that adds 50 loyalty points per message adds them twice.',
          'Kuyruklar en az bir kez teslim eder: bir tüketici mesajı işleyip onay (ack) vermeden yeniden başlarsa kuyruk mesajı tekrar teslim eder. Mesaj başına 50 sadakat puanı ekleyen bir tüketici puanı iki kez ekler.',
        ),
        stacks: {
          nest: {
            file: 'loyalty.consumer.ts',
            lang: 'typescript',
            broken: `
@Processor('orders')
export class LoyaltyConsumer extends WorkerHost {
  async process(job: Job<{ orderId: string; customerId: string }>) {
    // Runs again on every redelivery. ||| Her tekrar teslimde yeniden çalışıyor.
    await this.db.customer.update({
      where: { id: job.data.customerId },
      data: { points: { increment: 50 } },
    });
  }
}`,
            fixed: `
@Processor('orders')
export class LoyaltyConsumer extends WorkerHost {
  async process(job: Job<{ messageId: string; orderId: string; customerId: string }>) {
    await this.db.$transaction(async (tx) => {
      // "Have I seen this message?" is recorded in the SAME transaction as the work. ||| "Bu mesajı gördüm mü?" bilgisi işle AYNI transaction'da kaydediliyor.
      const inserted = await tx.$executeRaw\`
        INSERT INTO processed_messages (message_id) VALUES (\${job.data.messageId})
        ON CONFLICT DO NOTHING\`;
      if (inserted === 0) return;                    // duplicate: do nothing ||| tekrar: hiçbir şey yapma
      await tx.customer.update({
        where: { id: job.data.customerId },
        data: { points: { increment: 50 } },
      });
    });
  }
}`,
            derived: [
              { title: T('Worker restarts after the update, before the ack', 'Worker güncellemeden sonra, ack\'ten önce yeniden başlıyor'), broken: bad(T('Message redelivered → customer gets <strong>100 points</strong>', 'Mesaj tekrar teslim edildi → müşteri <strong>100 puan</strong> alıyor')), fixed: good(T('Redelivery finds the message id → stays at <strong>50 points</strong>', 'Tekrar teslim mesaj id\'sini buluyor → <strong>50 puanda</strong> kalıyor')) },
              { title: T('Outbox relay sends the same message twice', 'Outbox relay aynı mesajı iki kez gönderiyor'), broken: bad(T('Points added twice', 'Puan iki kez eklendi')), fixed: good(T('Second copy ignored', 'İkinci kopya yok sayıldı')) },
            ],
          },
          dotnet: {
            file: 'LoyaltyConsumer.cs',
            lang: 'csharp',
            broken: `
public class LoyaltyConsumer(AppDb db) : IConsumer<OrderCreated>
{
    public async Task Consume(ConsumeContext<OrderCreated> ctx)
    {
        var customer = await db.Customers.FindAsync(ctx.Message.CustomerId);
        customer!.Points += 50;               // applied once per DELIVERY, not per order ||| SİPARİŞ başına değil, TESLİM başına uygulanıyor
        await db.SaveChangesAsync();
    }
}`,
            fixed: `
public class LoyaltyConsumer(AppDb db) : IConsumer<OrderCreated>
{
    public async Task Consume(ConsumeContext<OrderCreated> ctx)
    {
        // Naturally idempotent: one PointsEntry per order (unique OrderId). ||| Doğası gereği idempotent: sipariş başına bir PointsEntry (unique OrderId).
        db.PointsEntries.Add(new PointsEntry(ctx.Message.OrderId, ctx.Message.CustomerId, 50));
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException e) when (e.IsUniqueViolation()) { /* already granted ||| zaten verildi */ }
    }
}
// Balance = SUM(PointsEntries.Points). MassTransit's EF inbox can also dedupe by MessageId. ||| Bakiye = SUM(PointsEntries.Points). MassTransit'in EF inbox'ı da MessageId ile tekrarı eleyebilir.`,
            derived: [
              { title: T('Same OrderCreated delivered twice', 'Aynı OrderCreated iki kez teslim ediliyor'), broken: bad(T('Balance +100', 'Bakiye +100')), fixed: good(T('Second insert hits the unique key; balance +50', 'İkinci insert unique key\'e takılıyor; bakiye +50')) },
            ],
          },
          react: {
            file: 'hooks/useNotifications.ts',
            lang: 'tsx',
            broken: `
useEffect(() => {
  const es = new EventSource('/api/notifications/stream');
  // After a reconnect the server replays recent events: duplicates pile up. ||| Yeniden bağlanınca sunucu son olayları tekrar gönderiyor: kopyalar birikiyor.
  es.onmessage = (e) => setItems((items) => [JSON.parse(e.data), ...items]);
  return () => es.close();
}, []);`,
            fixed: `
useEffect(() => {
  const es = new EventSource('/api/notifications/stream');   // sends Last-Event-ID on reconnect ||| yeniden bağlanırken Last-Event-ID gönderir
  es.onmessage = (e) => {
    const event = JSON.parse(e.data);
    setItems((items) =>
      items.some((i) => i.id === event.id) ? items : [event, ...items],  // drop duplicates by id ||| id ile tekrarı ele
    );
  };
  return () => es.close();
}, []);`,
            derived: [
              { title: T('Connection drops and reconnects', 'Bağlantı kopup yeniden kuruluyor'), broken: bad(T('"Your order shipped" shown <strong>twice</strong>', '"Siparişin kargoya verildi" <strong>iki kez</strong> gösteriliyor')), fixed: good(T('Shown once', 'Bir kez gösteriliyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('At least once is the norm', 'En az bir kez normaldir'), text: T('Almost every queue redelivers when an ack is missing. "Exactly once" is achieved by an idempotent consumer, not by the queue.', 'Neredeyse her kuyruk ack eksikse tekrar teslim eder. "Tam bir kez", kuyrukla değil idempotent bir tüketiciyle sağlanır.') },
          { title: T('Same transaction', 'Aynı transaction'), text: T('Record "message processed" together with the work it did. Separately, a crash between them recreates the problem.', '"Mesaj işlendi" bilgisini yaptığı işle birlikte kaydet. Ayrı ayrı yaparsan aralarındaki bir çökme sorunu yeniden yaratır.') },
          { title: T('Create, don\'t increment', 'Artırma, oluştur'), text: T('"Create a points entry for order 42" can\'t happen twice; "add 50 points" can.', '"42 numaralı sipariş için puan kaydı oluştur" iki kez olamaz; "50 puan ekle" olabilir.') },
        ],
      },

      {
        id: 'eventual',
        title: T('Eventual consistency & reading your own writes', 'Eventual consistency ve kendi yazdığını okumak'),
        problem: T(
          'Reads go to a database replica that lags a second behind the primary. A user saves their new display name, the page reloads from the replica, and the old name is still there. They think saving failed and try again.',
          'Okumalar, ana veritabanından bir saniye geride olan bir kopyaya (replica) gidiyor. Kullanıcı yeni görünen adını kaydediyor, sayfa replica\'dan yeniden yükleniyor ve eski isim hâlâ orada. Kaydetmenin başarısız olduğunu düşünüp tekrar deniyor.',
        ),
        stacks: {
          nest: {
            file: 'profile.controller.ts',
            lang: 'typescript',
            broken: `
@Patch('me')
async update(@CurrentUser() user: User, @Body() dto: UpdateProfileDto) {
  await this.primary.user.update({ where: { id: user.id }, data: dto });
  return { ok: true };            // the client must read again… ||| client tekrar okumak zorunda…
}

@Get('me')
me(@CurrentUser() user: User) {
  return this.replica.user.findUnique({ where: { id: user.id } });  // …from a replica that lags ||| …geride kalan bir replica'dan
}`,
            fixed: `
@Patch('me')
async update(@CurrentUser() user: User, @Body() dto: UpdateProfileDto, @Res({ passthrough: true }) res: Response) {
  const updated = await this.primary.user.update({ where: { id: user.id }, data: dto });
  // Read-your-writes for a few seconds: this user's reads go to the primary. ||| Birkaç saniyelik read-your-writes: bu kullanıcının okumaları ana veritabanına gidiyor.
  res.cookie('rw_until', String(Date.now() + 5_000), { httpOnly: true });
  return updated;                 // and return the new state, so no read is needed ||| ve yeni durumu dön, okumaya gerek kalmasın
}

@Get('me')
me(@CurrentUser() user: User, @Req() req: Request) {
  const db = Number(req.cookies.rw_until) > Date.now() ? this.primary : this.replica;
  return db.user.findUnique({ where: { id: user.id } });
}`,
            derived: [
              { title: T('Save the new name, then reload the page (replica lag 1 s)', 'Yeni adı kaydet, sonra sayfayı yenile (replica gecikmesi 1 sn)'), broken: bad(T('Old name shown; user saves again', 'Eski isim gösteriliyor; kullanıcı tekrar kaydediyor')), fixed: good(T('New name shown immediately', 'Yeni isim hemen gösteriliyor')) },
              { title: T('Other users viewing the profile', 'Profili görüntüleyen diğer kullanıcılar'), broken: good(T('See the new name within ~1 s', '~1 sn içinde yeni ismi görüyor')), fixed: good(T('See the new name within ~1 s (replica, as intended)', '~1 sn içinde yeni ismi görüyor (replica, bilerek)')) },
            ],
          },
          dotnet: {
            file: 'ProfileEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapPatch("/me", async (UpdateProfile dto, ClaimsPrincipal user, PrimaryDb db) =>
{
    await db.Users.Where(u => u.Id == user.GetId())
        .ExecuteUpdateAsync(s => s.SetProperty(u => u.DisplayName, dto.DisplayName));
    return Results.NoContent();      // client re-reads from the replica ||| client replica'dan tekrar okuyor
});`,
            fixed: `
group.MapPatch("/me", async (UpdateProfile dto, ClaimsPrincipal user, PrimaryDb db) =>
{
    var me = await db.Users.SingleAsync(u => u.Id == user.GetId());
    me.DisplayName = dto.DisplayName;
    await db.SaveChangesAsync();
    return Results.Ok(new ProfileDto(me));   // return the new state from the primary ||| yeni durumu ana veritabanından dön
});
// Reads that must reflect the user's own writes use PrimaryDb; lists and public pages use ReplicaDb. ||| Kullanıcının kendi yazdığını göstermesi gereken okumalar PrimaryDb'yi, listeler ve herkese açık sayfalar ReplicaDb'yi kullanır.`,
            derived: [
              { title: T('Save the new name, then reload', 'Yeni adı kaydet, sonra yenile'), broken: bad(T('Old name for ~1 s', '~1 sn eski isim')), fixed: good(T('New name from the response', 'Cevaptan gelen yeni isim')) },
            ],
          },
          react: {
            file: 'hooks/useUpdateProfile.ts',
            lang: 'tsx',
            broken: `
useMutation({
  mutationFn: (dto: UpdateProfile) => api.patch('/me', dto),
  // Refetch immediately: may hit the lagging replica and "undo" the change on screen. ||| Hemen refetch: geride kalan replica'ya gidip ekrandaki değişikliği "geri alabilir".
  onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
});`,
            fixed: `
useMutation({
  mutationFn: (dto: UpdateProfile) => api.patch<Profile>('/me', dto),
  // Use the server's response as the new truth; no immediate refetch needed. ||| Sunucunun cevabını yeni gerçek olarak kullan; hemen refetch gerekmez.
  onSuccess: (profile) => queryClient.setQueryData(['me'], profile),
});`,
            derived: [
              { title: T('Click "Save"', '"Kaydet"e tıkla'), broken: bad(T('New name flashes, then the old name comes back from the refetch', 'Yeni isim bir an görünüyor, sonra refetch ile eski isim geri geliyor')), fixed: good(T('New name stays on screen', 'Yeni isim ekranda kalıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Lag is normal', 'Gecikme normaldir'), text: T('Replicas, search indexes, caches and other services all catch up a little later. Design for it instead of being surprised by it.', 'Replica\'lar, arama indeksleri, cache\'ler ve diğer servisler biraz geriden gelir. Şaşırmak yerine buna göre tasarla.') },
          { title: T('Users must see their own writes', 'Kullanıcı kendi yazdığını görmeli'), text: T('Return the new state from the write, read from the primary for a short time after a write, or both.', 'Yazmadan yeni durumu dön, yazmadan sonra kısa bir süre ana veritabanından oku, ya da ikisini birden yap.') },
          { title: T('Be honest in the UI', 'Arayüzde dürüst ol'), text: T('For work finished in the background, show "processing" and update it later. Never show something as done before it is.', 'Arka planda biten işler için "işleniyor" göster ve sonra güncelle. Bir şeyi olmadan önce olmuş gibi gösterme.') },
        ],
      },

      {
        id: 'saga',
        title: T('Saga: undoing a half-finished operation', 'Saga: yarıda kalan bir işlemi geri almak'),
        problem: T(
          'Placing an order means charging the card in the payment service and reserving items in the stock service. There is no transaction across both. When the stock reservation fails after the card was charged, the customer has paid for an order that will never ship.',
          'Sipariş vermek, ödeme servisinde kartı çekmek ve stok servisinde ürünleri ayırmak demek. İkisini kapsayan bir transaction yok. Kart çekildikten sonra stok ayırma başarısız olursa müşteri hiç gönderilmeyecek bir siparişin parasını ödemiş olur.',
        ),
        stacks: {
          nest: {
            file: 'checkout.service.ts',
            lang: 'typescript',
            broken: `
async placeOrder(dto: PlaceOrderDto) {
  const order = await this.orders.create({ ...dto, status: 'CONFIRMED' });   // confirmed too early ||| çok erken onaylandı
  await this.payments.charge(order.id, order.total);                       // money taken first ||| önce para alınıyor
  await this.stock.reserve(order.id, dto.items);                           // fails: out of stock ||| başarısız: stok yok
  return order;
  // Payment stays charged, order stays "CONFIRMED". Nothing undoes anything. ||| Ödeme çekilmiş kalıyor, sipariş "CONFIRMED" kalıyor. Hiçbir şey geri alınmıyor.
}`,
            fixed: `
async placeOrder(dto: PlaceOrderDto) {
  const order = await this.orders.create({ ...dto, status: 'PENDING' });
  try {
    await this.stock.reserve(order.id, dto.items);          // easy to undo: first ||| geri alması kolay: önce
    await this.orders.setStatus(order.id, 'STOCK_RESERVED');
    try {
      await this.payments.charge(order.id, order.total);    // hard to undo: last ||| geri alması zor: en son
    } catch (err) {
      await this.stock.release(order.id);                   // compensation ||| telafi
      throw err;
    }
    await this.orders.setStatus(order.id, 'CONFIRMED');
  } catch (err) {
    await this.orders.setStatus(order.id, 'CANCELLED');     // compensation ||| telafi
    throw err;
  }
}
// Every step and compensation is idempotent (keyed by order.id); the status lets a ||| Her adım ve telafi idempotent (order.id ile); durum alanı, yeniden başlatılan
// restarted worker continue where it stopped. ||| bir worker'ın kaldığı yerden devam etmesini sağlar.`,
            derived: [
              { title: T('Out of stock after the customer clicks "Pay"', 'Müşteri "Öde"ye bastıktan sonra stok yok'), broken: crash(T('Card <strong>charged</strong>, order "CONFIRMED", nothing ships', 'Kart <strong>çekildi</strong>, sipariş "CONFIRMED", hiçbir şey gönderilmiyor')), fixed: good(T('Stock fails first → card <strong>never charged</strong> → order "CANCELLED"', 'Önce stok başarısız → kart <strong>hiç çekilmedi</strong> → sipariş "CANCELLED"')) },
              { title: T('Payment declined after stock was reserved', 'Stok ayrıldıktan sonra ödeme reddedildi'), broken: bad(T('Not reached in this order of steps', 'Bu adım sırasında buraya gelinmiyor')), fixed: good(T('Stock released (compensation) → order "CANCELLED"', 'Stok serbest bırakıldı (telafi) → sipariş "CANCELLED"')) },
            ],
          },
          dotnet: {
            file: 'CheckoutService.cs',
            lang: 'csharp',
            broken: `
public async Task PlaceOrder(PlaceOrder cmd)
{
    var order = await orders.Create(cmd, OrderStatus.Confirmed);
    await payments.Charge(order.Id, order.Total);
    await stock.Reserve(order.Id, cmd.Items);    // throws → charge stays ||| fırlatıyor → çekim kalıyor
}`,
            fixed: `
public async Task PlaceOrder(PlaceOrder cmd, CancellationToken ct)
{
    var order = await orders.Create(cmd, OrderStatus.Pending, ct);
    try
    {
        await stock.Reserve(order.Id, cmd.Items, ct);
        await orders.SetStatus(order.Id, OrderStatus.StockReserved, ct);
        try { await payments.Charge(order.Id, order.Total, ct); }
        catch { await stock.Release(order.Id, ct); throw; }      // compensation ||| telafi
        await orders.SetStatus(order.Id, OrderStatus.Confirmed, ct);
    }
    catch
    {
        await orders.SetStatus(order.Id, OrderStatus.Cancelled, ct);
        throw;
    }
}
// For long or message-driven flows, a MassTransit state machine saga keeps this state for you. ||| Uzun ya da mesajla ilerleyen akışlarda bu durumu MassTransit state machine saga senin için tutar.`,
            derived: [
              { title: T('Out of stock', 'Stok yok'), broken: crash(T('Charged, no order', 'Para çekildi, sipariş yok')), fixed: good(T('Never charged; order cancelled', 'Hiç çekilmedi; sipariş iptal')) },
            ],
          },
          react: {
            file: 'app/checkout/success/page.tsx',
            lang: 'tsx',
            broken: `
// Shown as soon as POST /orders returns, before payment and stock are done. ||| POST /orders döner dönmez, ödeme ve stok bitmeden gösteriliyor.
export default function Success() {
  return <h1>🎉 Your order is confirmed!</h1>;
}`,
            fixed: `
'use client';
export default function Success({ orderId }: { orderId: string }) {
  const { data } = useQuery({
    queryKey: ['order-status', orderId],
    queryFn: () => api.get<{ status: OrderStatus }>(\`/orders/\${orderId}/status\`),
    refetchInterval: (q) => (q.state.data?.status === 'PENDING' || q.state.data?.status === 'STOCK_RESERVED' ? 1000 : false),
  });
  if (data?.status === 'CONFIRMED') return <h1>🎉 Your order is confirmed!</h1>;
  if (data?.status === 'CANCELLED') return <OrderFailed reason="Out of stock. You were not charged." />;
  return <p>Confirming your order…</p>;           // honest intermediate state ||| dürüst ara durum
}`,
            derived: [
              { title: T('Stock fails after the success page is shown', 'Başarı sayfası gösterildikten sonra stok başarısız oluyor'), broken: bad(T('"Confirmed!" on screen, cancellation email later', 'Ekranda "Onaylandı!", sonra iptal e-postası')), fixed: good(T('"Confirming…" → "Out of stock. You were not charged."', '"Onaylanıyor…" → "Stok yok. Ücret alınmadı."')) },
            ],
          },
        },
        takeaways: [
          { title: T('Compensate, don\'t roll back', 'Geri alma değil, telafi'), text: T('Each step has an undo step (release stock, refund, cancel). Unlike a rollback, it leaves a trace, so design for that.', 'Her adımın bir geri alma adımı var (stoğu bırak, iade et, iptal et). Rollback\'ten farklı olarak iz bırakır; buna göre tasarla.') },
          { title: T('Hardest to undo goes last', 'Geri alması en zor olan en sona'), text: T('Reserve stock before charging, charge before emailing. Fewer compensations run, and the ones that do are cheap.', 'Kart çekmeden önce stoğu ayır, e-posta atmadan önce kartı çek. Daha az telafi çalışır, çalışanlar da ucuz olur.') },
          { title: T('Store the step', 'Adımı sakla'), text: T('Keep the saga\'s status in the database and make every step idempotent, so a crash halfway can continue instead of leaving a paid, unconfirmed order.', 'Saga\'nın durumunu veritabanında tut ve her adımı idempotent yap; böylece yarıda kalan bir çökme, parası ödenmiş ama onaylanmamış bir sipariş bırakmak yerine devam edebilir.') },
        ],
      },
    ],
  });
})();
