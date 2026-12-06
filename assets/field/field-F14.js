/* Field note F14: Deciding not to build (async request-reply that wasn't needed). Week 35. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F14',
    kind: 'field',
    weeks: ['35'],
    title: T('YAGNI & Over-Engineering', 'YAGNI ve Over-Engineering'),
    summary: T(
      'Not a bug but a decision. I designed async request-reply for the log service (correlation ids, a reply channel, timeouts) and then dropped it: nobody waits for the result of a log write, and a durable queue already covered the real need.',
      'Bir bug değil, bir karar. Log servisi için asenkron istek-cevap tasarladım (ilişkilendirme kimlikleri, cevap kanalı, zaman aşımları) ve sonra vazgeçtim: log yazımının sonucunu kimse beklemiyor ve kalıcı bir kuyruk asıl ihtiyacı zaten karşılıyordu.',
    ),
    rule: T(
      'Before building a pattern: do I have this problem today, why isn\'t the simplest fix enough, what does it cost to maintain, can it be undone, who runs it when I\'m away? Move fast on reversible decisions, slow on irreversible ones. Write the decision and the condition that would change it.',
      'Bir desen kurmadan önce: bu problemi bugün yaşıyor muyum, en basit çözüm neden yetmiyor, bakım maliyeti ne, geri alınabilir mi, ben yokken kim bakacak? Geri alınabilir kararlarda hızlı, geri alınamazlarda yavaş ol. Kararı ve onu değiştirecek koşulu yaz.',
    ),

    topics: [
      {
        id: 'over-engineering',
        title: T('Async reply nobody waits for', 'Kimsenin beklemediği asenkron cevap'),
        problem: T('The log endpoint was redesigned to return a job id and push the result later over WebSocket. Six new moving parts, for an answer no client ever looks at.', 'Log ucu bir iş numarası dönüp sonucu sonra WebSocket ile iletecek şekilde yeniden tasarlandı. Hiçbir istemcinin bakmadığı bir cevap için altı yeni hareketli parça.'),
        stacks: {
          nest: {
            file: 'logs/logs.controller.ts',
            lang: 'typescript',
            broken: `
// The design I dropped. ||| Vazgeçtiğim tasarım.
@Post('logs')
async write(@Body() dto: LogDto, @CurrentUser() user: AuthUser) {
  const correlationId = randomUUID();                               // 1. correlation id ||| 1. ilişkilendirme kimliği
  await this.status.set(correlationId, 'pending', { ttl: 600 });     // 2. status tracking ||| 2. durum takibi
  await this.queue.add('write', { ...dto, correlationId, replyTo: user.id });
  return { correlationId };
}

@Processor('logs') class LogsWorker extends WorkerHost {
  async process(job: Job) {
    await this.mongo.insert(job.data);
    await this.status.set(job.data.correlationId, 'done');
    // 3. reply channel, 4. orphaned replies (client gone), 5. reconnect + replay ||| 3. cevap kanalı, 4. sahipsiz cevaplar (istemci gitmiş), 5. yeniden bağlanma + tekrar
    this.gateway.toUser(job.data.replyTo).emit('log.done', { correlationId: job.data.correlationId });
  }
}
// 6. client: wait for 'log.done' with a timeout … for a result it never shows. ||| 6. istemci: zaman aşımıyla 'log.done' bekle … hiç göstermediği bir sonuç için.`,
            fixed: `
// What was actually needed: durable, retried, fire-and-forget from the client's view. ||| Gerçekte gereken: kalıcı, tekrar denenen, istemci açısından at-ve-unut.
@Post('logs')
async write(@Body() dto: LogDto, @CurrentUser() user: AuthUser) {
  await this.queue.add('write', { ...dto, actorId: user.id }, {
    jobId: dto.eventId, attempts: 5, backoff: { type: 'exponential', delay: 1000 }, removeOnFail: false,
  });
  return { accepted: true };          // 202-style: "it is safe now", nothing to wait for ||| 202 tarzı: "artık güvende", beklenecek bir şey yok
}

/* docs/adr/0007-no-async-reply-for-logs.md
   Decision: queue only, no async request-reply.
   Reason:   no client waits for the result of a log write.
   Revisit if: a client must show the outcome, or log writes start blocking a sync flow. */`,
            derived: [
              { title: T('New parts to build, test and monitor', 'Kurulacak, test edilecek ve izlenecek yeni parçalar'), broken: bad(T('6 (correlation, status, channel, timeout, orphans, reconnect)', '6 (ilişkilendirme, durum, kanal, zaman aşımı, sahipsizler, yeniden bağlanma)')), fixed: good(T('0 (the queue already exists)', '0 (kuyruk zaten var)')) },
              { title: T('Client closes the tab right after sending', 'İstemci gönderdikten hemen sonra sekmeyi kapatıyor'), broken: bad(T('Orphaned reply, status rows to clean up', 'Sahipsiz cevap, temizlenecek durum satırları')), fixed: good(T('Nothing to clean up', 'Temizlenecek bir şey yok')) },
              { title: T('Six months later: "should we add async replies?"', 'Altı ay sonra: "asenkron cevap ekleyelim mi?"'), broken: bad(T('The debate starts from zero', 'Tartışma sıfırdan başlıyor')), fixed: good(T('The ADR answers it, with the condition to revisit', 'ADR cevaplıyor, yeniden bakma koşuluyla birlikte')) },
            ],
          },
        },
        takeaways: [
          { title: T('Who waits for this answer?', 'Bu cevabı kim bekliyor?'), text: T('If nobody does, a channel to carry it is pure cost.', 'Kimse beklemiyorsa, onu taşıyacak bir kanal saf maliyettir.') },
          { title: T('Reversible → fast, irreversible → slow', 'Geri alınabilir → hızlı, geri alınamaz → yavaş'), text: T('Async replies can be added later. Splitting a system (F12) can\'t easily be undone.', 'Asenkron cevaplar sonradan eklenebilir. Bir sistemi ayırmak (F12) kolayca geri alınamaz.') },
          { title: T('Write the "not"', '"Yapmadım"ı yaz'), text: T('Decisions not to build leave no trace unless you record them, with the condition that would change them.', 'Yapmama kararları, onları değiştirecek koşuluyla birlikte kaydetmezsen iz bırakmaz.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F14 = {
    'over-engineering': {
      whatIf: [
        T('Every new part has its own outages: the reply channel, the status store and the timeouts all page someone eventually.', 'Her yeni parçanın kendi kesintileri vardır: cevap kanalı, durum deposu ve zaman aşımları eninde sonunda birini gece uyandırır.'),
        T('If only one person understands the pattern, it becomes a risk the day they\'re on holiday.', 'Deseni sadece bir kişi anlıyorsa, o kişinin izinde olduğu gün bir riske dönüşür.'),
      ],
      logs: { nest: { broken: ['> POST /logs', 'i 200 {correlationId:"5c1e…"}', 'w ws: user 42 disconnected, reply for 5c1e… orphaned', 'w status store: 18,402 pending entries older than 10 min'], fixed: ['> POST /logs', 'i 200 {accepted:true} (queued 1.3 ms)', 'i [worker] written'] } },
    },
  };
})();
