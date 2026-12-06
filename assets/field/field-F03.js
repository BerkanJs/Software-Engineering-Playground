/* Field note F03: Losing work after the response (fire-and-forget + event pipeline durability). Weeks 34 + 35. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F03',
    kind: 'field',
    weeks: ['34', '35'],
    title: T('Fire-and-Forget & Transactional Outbox', 'Fire-and-Forget ve Transactional Outbox'),
    summary: T(
      'Week 34: log and notification calls without <code>await</code> could crash the process or vanish silently. Week 35: the behaviour-event pipeline wrote straight to the database, so three minutes of downtime were three minutes of events lost forever, and the gap later read as "low traffic".',
      '34. hafta: <code>await</code> edilmeyen log ve bildirim çağrıları süreci çökertebiliyor ya da sessizce kaybolabiliyordu. 35. hafta: davranış olayı hattı doğrudan veritabanına yazıyordu; üç dakikalık kesinti, sonsuza kadar kaybolan üç dakikalık olay demekti ve bu boşluk sonra "düşük trafik" diye okundu.',
    ),
    rule: T(
      'Ask "what if this is lost?". Unimportant → <code>.catch()</code>. Noticeable → durable queue. Audit/money → outbox in the same transaction. Retry temporary errors, send permanent ones to a monitored DLQ, make consumers idempotent, write in batches.',
      '"Bu kaybolursa ne olur?" diye sor. Önemsiz → <code>.catch()</code>. Fark edilir → kalıcı kuyruk. Audit/para → aynı transaction\'da outbox. Geçici hatayı tekrar dene, kalıcıyı izlenen bir DLQ\'ya gönder, tüketicileri idempotent yap, toplu yaz.',
    ),

    topics: [
      {
        id: 'floating',
        title: T('Floating promises', 'Sahipsiz promise\'ler'),
        problem: T('"Don\'t let logging slow the request down", so the log and notification calls had no <code>await</code>. When Mongo hiccuped, the rejection had no handler.', '"Log yazımı isteği yavaşlatmasın" diye log ve bildirim çağrılarında <code>await</code> yoktu. Mongo takıldığında reddin bir yakalayıcısı yoktu.'),
        stacks: {
          nest: {
            file: 'customers/customers.service.ts',
            lang: 'typescript',
            broken: `
async create(dto: CreateCustomerDto, actor: Actor) {
  const customer = await this.repo.save(dto);

  // No await, no catch: a rejection here is "unhandled". ||| await yok, catch yok: buradaki red "yakalanmamış" olur.
  this.logService.write({ action: 'CUSTOMER_CREATED', id: customer.id, actorId: actor.id });
  this.notifications.notifyTeam(customer);
  // "It's a queue" (it isn't: in-process, no retry, lost on restart) ||| "Bu bir kuyruk" (değil: süreç içi, tekrar yok, restart'ta kaybolur)
  this.eventEmitter.emit('customer.created', customer);

  return customer;
}`,
            fixed: `
async create(dto: CreateCustomerDto, actor: Actor) {
  const customer = await this.repo.save(dto);

  // We await only "put it in Redis" (1-2 ms), not Mongo or email. ||| Sadece "Redis'e koy"u bekliyoruz (1-2 ms), Mongo'yu ya da e-postayı değil.
  await this.logQueue.add('write',
    { action: 'CUSTOMER_CREATED', entityId: customer.id, actorId: actor.id, at: new Date() },
    { jobId: \`customer-created:\${customer.id}\`, attempts: 5,
      backoff: { type: 'exponential', delay: 1000 }, removeOnFail: false });
  await this.notifQueue.add('notify-team', { customerId: customer.id }, { attempts: 3 });

  // Truly unimportant work: explicit void + catch. ||| Gerçekten önemsiz iş: açık void + catch.
  void this.cache.warmup(customer.tenantId).catch((e) => this.logger.warn('warmup failed', e));
  return customer;
}
// main.ts: app.enableShutdownHooks(); worker.close() drains in-flight jobs on SIGTERM ||| main.ts: app.enableShutdownHooks(); worker.close() SIGTERM'de uçuştaki işleri bitirir
// .eslintrc: "@typescript-eslint/no-floating-promises": "error"`,
            derived: [
              { title: T('Mongo unreachable for 10 s', 'Mongo 10 sn erişilemez'), broken: crash(T('Unhandled rejection → <strong>whole API process exits</strong>', 'Yakalanmamış red → <strong>tüm API süreci kapanıyor</strong>')), fixed: good(T('Jobs wait in Redis, retried with backoff, all written', 'İşler Redis\'te bekliyor, artan aralıklarla deneniyor, hepsi yazılıyor')) },
              { title: T('Pod gets SIGTERM during a deploy', 'Deploy sırasında pod SIGTERM alıyor'), broken: bad(T('In-flight log writes die with the process', 'Uçuştaki log yazımları süreçle birlikte ölüyor')), fixed: good(T('Worker drains; unfinished jobs are picked up again', 'Worker işini bitiriyor; yarım kalan işler tekrar alınıyor')) },
              { title: T('A log write fails 5 times', 'Bir log yazımı 5 kez başarısız'), broken: bad(T('Nobody knows', 'Kimse bilmiyor')), fixed: good(T('Kept as failed (<code>removeOnFail: false</code>) + alert', 'Başarısız olarak duruyor (<code>removeOnFail: false</code>) + alarm')) },
            ],
          },
        },
        takeaways: [
          { title: T('Classify first', 'Önce sınıflandır'), text: T('The bug wasn\'t technical: an audit record had been put in the "doesn\'t matter if lost" class.', 'Bug teknik değildi: bir audit kaydı "kaybolsa da olur" sınıfına konmuştu.') },
          { title: T('<code>await queue.add</code> is cheap', '<code>await queue.add</code> ucuzdur'), text: T('You wait for Redis, not for the slow work. Fast and safe at once.', 'Yavaş işi değil, Redis\'i beklersin. Hem hızlı hem güvenli.') },
          { title: T('Let the linter catch it', 'Linter yakalasın'), text: T('<code>no-floating-promises</code> finds every missing await while you type.', '<code>no-floating-promises</code> eksik her await\'i yazarken bulur.') },
        ],
      },

      {
        id: 'ingest',
        title: T('A durable stop before the database', 'Veritabanından önce kalıcı bir durak'),
        problem: T('The event endpoint wrote straight to TimescaleDB. The browser sends a behaviour event once and never retries, so every second the database was unreachable was data lost for good.', 'Olay ucu doğrudan TimescaleDB\'ye yazıyordu. Tarayıcı bir davranış olayını bir kez gönderir ve asla tekrar denemez; veritabanının erişilemediği her saniye kalıcı veri kaybıydı.'),
        stacks: {
          nest: {
            file: 'events/events.controller.ts',
            lang: 'typescript',
            broken: `
@Post('events')
async ingest(@Body() event: EventDto) {
  // Fine for CRUD (a human retries). Here nobody retries. ||| CRUD için doğru (insan tekrar dener). Burada kimse tekrar denemiyor.
  await this.repo.insert(event);      // DB down → 500 → event gone ||| DB kapalı → 500 → olay yok oldu
  return { ok: true };
}`,
            fixed: `
@Post('events')
async ingest(@Body() event: EventDto) {
  // First a durable stop (~1-2 ms). The database can be down; the event waits. ||| Önce kalıcı bir durak (~1-2 ms). Veritabanı kapalı olabilir; olay bekler.
  await this.queue.add('write', event, { jobId: event.id });
  return { ok: true };
}

// Worker: write in batches, cap concurrency. ||| İşçi: toplu yaz, eşzamanlılığı sınırla.
@Processor('events', { concurrency: 4 })
export class EventsWriter extends WorkerHost {
  async process(job: Job<EventDto[]>) {
    // One multi-row INSERT instead of N; duplicates are ignored. ||| N tane yerine tek çok satırlı INSERT; çiftler yok sayılır.
    await this.db.query(insertMany('events', job.data) + ' ON CONFLICT (event_id) DO NOTHING');
  }
}`,
            derived: [
              { title: T('TimescaleDB restarts, 3 minutes down', 'TimescaleDB yeniden başlıyor, 3 dakika kapalı'), broken: crash(T('≈ 9,000 events lost; report shows "no traffic"', '≈ 9.000 olay kayıp; rapor "trafik yok" gösteriyor')), fixed: good(T('0 lost; written ≈ 3 min late', '0 kayıp; ≈ 3 dk gecikmeyle yazılıyor')) },
              { title: T('Browser\'s view during the outage', 'Kesinti sırasında tarayıcının gördüğü'), broken: bad(T('500 (and it doesn\'t retry)', '500 (ve tekrar denemiyor)')), fixed: good(T('200 in ≈ 2 ms', '≈ 2 ms\'de 200')) },
              { title: T('Backlog of 9,000 when the DB is back', 'DB dönünce 9.000\'lik birikme'), broken: bad(T('Nothing to catch up on: those events are already gone', 'Yetişilecek bir şey yok: o olaylar zaten gitti')), fixed: good(T('Batches of 500: cleared in seconds, pool not flooded', '500\'lük gruplar: saniyeler içinde bitiyor, havuz boğulmuyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Turn loss into delay', 'Kaybı gecikmeye çevir'), text: T('If you can say "it will be written late" instead of "we lost it", the design is right.', '"Kaybettik" yerine "geç yazılacak" diyebiliyorsan tasarım doğrudur.') },
          { title: T('Who calls the endpoint?', 'Ucu kim çağırıyor?'), text: T('A human retries, a browser beacon doesn\'t. Same code, different rule.', 'İnsan tekrar dener, tarayıcı beacon\'ı denemez. Aynı kod, farklı kural.') },
          { title: T('A gap isn\'t "no traffic"', 'Boşluk "trafik yok" değildir'), text: T('Record when the pipeline was healthy, so you can tell missing data from quiet hours.', 'Hattın sağlıklı olduğu aralıkları kaydet ki eksik veriyi sakin saatlerden ayırabil.') },
        ],
      },

      {
        id: 'poison',
        title: T('Poison messages, DLQ & duplicates', 'Zehirli mesaj, DLQ ve çift kayıt'),
        problem: T('One malformed event was retried over and over and held up the good ones behind it. And when a worker died after writing but before acknowledging, the same event was written twice.', 'Bozuk tek bir olay tekrar tekrar denendi ve arkasındaki sağlam olayları bekletti. Bir işçi yazdıktan sonra ama onaylamadan öldüğünde de aynı olay iki kez yazıldı.'),
        stacks: {
          nest: {
            file: 'events/events.writer.ts',
            lang: 'typescript',
            broken: `
async process(job: Job<EventDto>) {
  // Every error is retried the same way: a bad record is tried 5 times, ||| Her hata aynı şekilde deneniyor: bozuk kayıt 5 kez,
  // with growing waits, blocking the queue each time. ||| artan beklemelerle deneniyor ve her seferinde kuyruğu tıkıyor.
  await this.db.query('INSERT INTO events (event_id, user_id, kind, at) VALUES ($1,$2,$3,$4)',
    [job.data.id, job.data.userId, job.data.kind, job.data.at]);   // redelivery → 2nd row ||| tekrar teslim → 2. satır
}`,
            fixed: `
async process(job: Job<EventDto>) {
  const parsed = EventSchema.safeParse(job.data);
  if (!parsed.success) {
    // Permanent: retrying won't help. Straight to the failed set (our DLQ). ||| Kalıcı: tekrar denemek işe yaramaz. Doğrudan başarısızlar kümesine (DLQ).
    throw new UnrecoverableError(\`invalid event: \${parsed.error.issues[0].message}\`);
  }
  try {
    await this.db.query(
      \`INSERT INTO events (event_id, user_id, kind, at) VALUES ($1,$2,$3,$4)
       ON CONFLICT (event_id) DO NOTHING\`,                 // idempotent consumer ||| idempotent tüketici
      [parsed.data.id, parsed.data.userId, parsed.data.kind, parsed.data.at]);
  } catch (e) {
    throw e;   // temporary (pool full, 40001, network): retried with backoff ||| geçici (havuz dolu, 40001, ağ): artan aralıkla tekrar
  }
}
// Alert when failed count > 0 for 5 min; "replay" button re-queues after a fix. ||| 5 dk boyunca failed > 0 ise alarm; düzeltmeden sonra "replay" tekrar kuyruğa alır.
// Nightly: SELECT count(*) per day vs. expected → catches silent loss. ||| Gece: gün başına count(*) ile beklenen karşılaştırması → sessiz kaybı yakalar.`,
            derived: [
              { title: T('1 malformed event among 10,000', '10.000 olay içinde 1 bozuk olay'), broken: bad(T('Retried 5× over ≈ 30 s, delaying everything behind it', '≈ 30 sn boyunca 5 kez deneniyor, arkasındaki her şeyi geciktiriyor')), fixed: good(T('Fails once, lands in DLQ, others flow', 'Bir kez başarısız, DLQ\'ya düşüyor, diğerleri akıyor')) },
              { title: T('Worker dies after INSERT, before ack', 'İşçi INSERT\'ten sonra, onaydan önce ölüyor'), broken: bad(T('Event redelivered → 2 rows, counts inflated', 'Olay tekrar teslim → 2 satır, sayılar şişiyor')), fixed: good(T('Second insert ignored → 1 row', 'İkinci insert yok sayılıyor → 1 satır')) },
              { title: T('Postgres 40001 (serialization conflict)', 'Postgres 40001 (serileştirme çakışması)'), broken: good(T('Retried', 'Tekrar deneniyor')), fixed: good(T('Retried (kept on the temporary side)', 'Tekrar deneniyor (geçici tarafta tutuluyor)')) },
            ],
          },
        },
        takeaways: [
          { title: T('Temporary vs permanent', 'Geçici ve kalıcı'), text: T('Retry what can succeed later. Park what never will.', 'Sonra başarılı olabilecekleri tekrar dene. Asla olmayacakları kenara ayır.') },
          { title: T('A DLQ needs an alarm and a replay', 'DLQ\'nun alarmı ve replay\'i olmalı'), text: T('Otherwise it\'s a bin with a nicer name.', 'Yoksa daha güzel isimli bir çöp kutusudur.') },
          { title: T('Exactly-once = at-least-once + idempotent', 'Tam bir kez = en az bir kez + idempotent'), text: T('<code>ON CONFLICT DO NOTHING</code> is the line that makes it real.', 'Bunu gerçek yapan satır <code>ON CONFLICT DO NOTHING</code>.') },
        ],
      },

      {
        id: 'outbox',
        title: T('Audit records: the outbox', 'Audit kayıtları: outbox'),
        problem: T('The contact was updated, then the audit event was queued in a separate step. A crash between the two left a change with no audit trail.', 'Kişi güncellendi, sonra audit olayı ayrı bir adımda kuyruğa kondu. İkisinin arasındaki bir çökme, denetim izi olmayan bir değişiklik bıraktı.'),
        stacks: {
          nest: {
            file: 'contacts/contacts.service.ts',
            lang: 'typescript',
            broken: `
async update(id: string, dto: UpdateContactDto, actor: Actor) {
  await this.repo.update({ id }, dto);                 // committed ||| kaydedildi
  // ← process dies here: data changed, audit never written ||| ← süreç burada ölür: veri değişti, audit hiç yazılmadı
  await this.auditQueue.add('contact.updated', { id, after: dto, actorId: actor.id });
}`,
            fixed: `
async update(id: string, dto: UpdateContactDto, actor: Actor) {
  await this.dataSource.transaction(async (m) => {
    const before = await m.findOneByOrFail(Contact, { id });
    await m.update(Contact, { id }, dto);
    // Same transaction: both are written or neither is. ||| Aynı transaction: ikisi birden yazılır ya da hiçbiri.
    await m.insert(OutboxEvent, { id: randomUUID(), topic: 'contact.updated',
      payload: { id, before, after: dto, actorId: actor.id }, status: 'pending' });
  });
}

// Publisher, every 2 s. SKIP LOCKED: several instances never take the same row. ||| Yayıncı, 2 sn'de bir. SKIP LOCKED: birden çok kopya aynı satırı almaz.
const rows = await db.query(\`SELECT * FROM outbox_event WHERE status = 'pending'
  ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED\`);
for (const r of rows) {
  await redis.xadd('audit-stream', '*', 'payload', JSON.stringify(r.payload));
  await db.query(\`UPDATE outbox_event SET status = 'published' WHERE id = $1\`, [r.id]);
}   // at-least-once: the audit consumer must be idempotent ||| en az bir kez: audit tüketicisi idempotent olmalı`,
            derived: [
              { title: T('Crash between update and queue', 'Güncelleme ile kuyruk arasında çökme'), broken: crash(T('Change with <strong>no audit record</strong>', '<strong>Audit kaydı olmayan</strong> değişiklik')), fixed: good(T('Both in one commit; the publisher sends it later', 'İkisi tek commit\'te; yayıncı sonra gönderiyor')) },
              { title: T('Redis down for 1 minute', 'Redis 1 dakika kapalı'), broken: bad(T('Update succeeds, audit add throws → 500 after the data changed', 'Güncelleme başarılı, audit eklemesi hata → veri değiştikten sonra 500')), fixed: good(T('Rows stay pending; published when Redis is back', 'Satırlar pending kalıyor; Redis dönünce yayınlanıyor')) },
              { title: T('2 API instances running', '2 API kopyası çalışıyor'), broken: good(T('Each request queues its own event', 'Her istek kendi olayını kuyruğa koyuyor')), fixed: good(T('Each row published once (SKIP LOCKED)', 'Her satır bir kez yayınlanıyor (SKIP LOCKED)')) },
            ],
          },
        },
        takeaways: [
          { title: T('Data and event together', 'Veri ve olay birlikte'), text: T('If both can\'t share a transaction, one of them will eventually be missing.', 'İkisi aynı transaction\'ı paylaşamıyorsa, bir gün biri eksik kalır.') },
          { title: T('Cheap in a monolith', 'Monolitte ucuz'), text: T('Business tables and the outbox live in the same database: one transaction is enough.', 'İş tabloları ve outbox aynı veritabanında: tek transaction yeter.') },
          { title: T('Not for everything', 'Her şey için değil'), text: T('An outbox for "page viewed" is overkill. Match the ladder step to the cost of loss.', '"Sayfa görüntülendi" için outbox fazladır. Merdiven basamağını kaybın bedeline göre seç.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F03 = {
    floating: {
      whatIf: [
        T('One flaky dependency (Mongo) can take down the whole API, and the stack trace points somewhere unrelated.', 'Tek bir kararsız bağımlılık (Mongo) tüm API\'yi düşürebilir ve yığın izi alakasız bir yeri gösterir.'),
        T('Audit and notification gaps are discovered weeks later, when someone asks "who changed this?" and there\'s no answer.', 'Audit ve bildirim boşlukları haftalar sonra, biri "bunu kim değiştirdi?" diye sorduğunda ve cevap olmadığında fark edilir.'),
      ],
      logs: { nest: { broken: ['> POST /customers', 'i 201', 'e MongoNetworkError: connection refused', 'e [node] UnhandledPromiseRejection … process exited with code 1'], fixed: ['> POST /customers', 'i 201 (log job queued, 1.4 ms)', 'w [activity-log] attempt 1 failed: MongoNetworkError, retry in 1 s', 'i [activity-log] attempt 2 ok'] } },
    },
    ingest: {
      whatIf: [
        T('Decisions get made on wrong numbers: a dip caused by data loss is read as users leaving.', 'Kararlar yanlış sayılarla verilir: veri kaybından gelen bir düşüş, kullanıcıların gitmesi diye okunur.'),
        T('There\'s no alarm, no error log and no complaint, so the problem can repeat every maintenance window for months.', 'Alarm, hata log\'u ve şikâyet olmadığı için sorun aylarca her bakım penceresinde tekrar edebilir.'),
      ],
      logs: { nest: { broken: ['> POST /events (14:00:01)', 'e 500 connect ECONNREFUSED timescale:5432', '# … ×9,000 until 14:03 ||| … 14:03\'e kadar ×9.000', 'i 14:03:05 writes ok again'], fixed: ['> POST /events (14:00:01)', 'i 200 queued (1.8 ms)', 'w [writer] ECONNREFUSED, backlog 4,210 → alert: queue depth', 'i [writer] 14:03:05 drained 9,012 events in 11 s (batches of 500)'] } },
    },
    poison: {
      whatIf: [
        T('One bad record sets the pace for the whole pipeline.', 'Tek bir bozuk kayıt tüm hattın hızını belirler.'),
        T('Redelivered events double-count users and sessions, and nobody can say by how much.', 'Tekrar teslim edilen olaylar kullanıcıları ve oturumları iki kez sayar ve kimse ne kadar olduğunu söyleyemez.'),
      ],
      logs: { nest: { broken: ['i job 8812 failed: invalid input syntax for type timestamp (attempt 1/5)', 'i job 8812 failed (attempt 5/5) · 3,400 jobs waiting behind it'], fixed: ['w job 8812 → failed (UnrecoverableError: invalid event: at must be a date)', 'i 3,400 jobs processed', 'i ON CONFLICT: 1 duplicate ignored'] } },
    },
    outbox: {
      whatIf: [
        T('An audit trail with holes can\'t be trusted at all, because nobody knows which changes are missing.', 'Delikli bir audit izine hiç güvenilemez, çünkü hangi değişikliklerin eksik olduğunu kimse bilmez.'),
        T('Without SKIP LOCKED, two publishers send every event twice.', 'SKIP LOCKED olmadan iki yayıncı her olayı iki kez gönderir.'),
      ],
      logs: { nest: { broken: ['> PATCH /contacts/31', 'i UPDATE contacts … COMMIT', 'e SIGKILL (OOM) before auditQueue.add', '# audit for contact 31: none ||| contact 31 için audit: yok'], fixed: ['> PATCH /contacts/31', 'i BEGIN · UPDATE contacts · INSERT outbox_event · COMMIT', 'e SIGKILL (OOM)', 'i [publisher] (new pod) published 1 pending event: contact.updated'] } },
    },
  };
})();
