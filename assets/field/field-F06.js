/* Field note F06: try/catch everywhere, a fix nowhere. Week 34. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F06',
    kind: 'field',
    weeks: ['34'],
    title: T('Exception Swallowing & Error-Handling Anti-Patterns', "Exception Swallowing ve Hata Yönetimi Anti-Pattern'leri"),
    summary: T(
      'One error showed up three times in the logs, another never showed up, and invalid input came back as 500 (which the gateway then retried). Every layer caught errors; none of them could actually do anything about them.',
      'Bir hata log\'larda üç kez görünüyordu, bir başkası hiç görünmüyordu ve geçersiz girdi 500 olarak dönüyordu (gateway de bunu tekrar deniyordu). Her katman hata yakalıyordu; hiçbiri onlarla gerçekten bir şey yapamıyordu.',
    ),
    rule: T(
      'Typed domain errors with stable codes. One global filter maps them to HTTP, logs 4xx as warn and 5xx as error, hides unknown details from the client. In the middle, catch only to translate, add context (with <code>cause</code>) or decide retryability.',
      'Sabit kodlu tipli domain hataları. Tek global filter bunları HTTP\'ye çevirir, 4xx\'i warn, 5xx\'i error log\'lar, bilinmeyen detayları istemciden gizler. Ortada sadece çevirmek, bağlam eklemek (<code>cause</code> ile) ya da tekrar denenebilirliğe karar vermek için yakala.',
    ),

    topics: [
      {
        id: 'catch-chain',
        title: T('Catch, log, rethrow, swallow', 'Yakala, log\'la, fırlat, yut'),
        problem: T('Repository, service and controller each wrapped the call in try/catch: one logged and rethrew, one wrapped it in a new Error without the cause, one turned everything into 500.', 'Repository, servis ve controller her biri çağrıyı try/catch ile sarmıştı: biri log\'layıp tekrar fırlatıyor, biri cause\'suz yeni bir Error\'a sarıyor, biri her şeyi 500\'e çeviriyordu.'),
        stacks: {
          nest: {
            file: 'contacts/* (three layers)',
            lang: 'typescript',
            broken: `
// repository ||| repository
try { return await this.repo.save(entity); }
catch (err) { this.logger.error('save failed', err); throw err; }            // log #1

// service ||| servis
try { return await this.contactsRepo.create(dto); }
catch (err) {
  this.logger.error('create failed', err);                                     // log #2
  if (err.message.includes('duplicate key')) throw new Error('Already exists'); // text match, cause lost ||| metin eşleşmesi, cause kayboldu
  throw new Error('Create failed');
}

// controller ||| controller
try { return await this.contacts.create(dto); }
catch (err) { this.logger.error(err); throw new InternalServerErrorException('Something went wrong'); } // log #3, always 500 ||| log #3, her zaman 500

// elsewhere: "search isn't critical" ||| başka bir yerde: "arama kritik değil"
try { await this.elastic.index(doc); } catch {}`,
            fixed: `
// repository: no catch. Nothing to add. ||| repository: catch yok. Eklenecek bir şey yok.
return this.repo.save(entity);

// service: catch only to TRANSLATE, by code, keeping the cause. ||| servis: sadece ÇEVİRMEK için, koda göre, cause'u koruyarak.
try { return await this.repo.save(this.repo.create({ ...dto, tenantId })); }
catch (err) {
  if (err instanceof QueryFailedError && (err as any).code === '23505') {
    throw new ConflictError('CONTACT_EMAIL_EXISTS', 'A contact with this email already exists.', { cause: err });
  }
  throw err;                                   // unknown: untouched ||| bilinmeyen: dokunulmadan
}

// controller: no catch. The global filter is the single edge. ||| controller: catch yok. Tek kenar global filter.
return this.contacts.create(user.tenantId, dto);

// non-critical work: still visible ||| kritik olmayan iş: yine de görünür
try { await this.elastic.index(doc); }
catch (err) { this.logger.warn({ msg: 'index failed', docId: doc.id, err }); this.metrics.inc('elastic.index.failed'); }`,
            derived: [
              { title: T('Duplicate email', 'Aynı e-posta'), broken: bad(T('500 "Something went wrong"; logged 3×; gateway retries it', '500 "Something went wrong"; 3 kez log\'landı; gateway tekrar deniyor')), fixed: good(T('409 <code>CONTACT_EMAIL_EXISTS</code>; 1 warn line', '409 <code>CONTACT_EMAIL_EXISTS</code>; 1 warn satırı')) },
              { title: T('Driver upgrade changes the message text', 'Sürücü güncellemesi mesaj metnini değiştiriyor'), broken: bad(T('<code>includes()</code> stops matching silently → 500', '<code>includes()</code> sessizce eşleşmeyi bırakıyor → 500')), fixed: good(T('Code <code>23505</code> unchanged → still 409', '<code>23505</code> kodu değişmedi → hâlâ 409')) },
              { title: T('Elasticsearch down for a week', 'Elasticsearch bir hafta kapalı'), broken: crash(T('Nobody knows; "why is search empty?" a week later', 'Kimse bilmiyor; bir hafta sonra "arama neden boş?"')), fixed: good(T('Counter climbs, alert after 5 min', 'Sayaç yükseliyor, 5 dk sonra alarm')) },
            ],
          },
        },
        takeaways: [
          { title: T('Four reasons to catch', 'Yakalamak için dört sebep'), text: T('Handle, add context, translate, decide. Anything else: delete the catch.', 'Ele al, bağlam ekle, çevir, karar ver. Gerisi: catch\'i sil.') },
          { title: T('Codes, not messages', 'Mesaj değil, kod'), text: T('Error text belongs to the driver; error codes are a contract.', 'Hata metni sürücüye aittir; hata kodu bir sözleşmedir.') },
          { title: T('A swallowed error is a hidden outage', 'Yutulan hata gizli bir kesintidir'), text: T('Even "not critical" failures need a log line and a counter.', '"Kritik değil" denen hatalar bile bir log satırı ve bir sayaç ister.') },
        ],
      },

      {
        id: 'edge-filter',
        title: T('One edge: the global filter', 'Tek kenar: global filter'),
        problem: T('Every controller built its own error response. Some returned <code>{ error }</code>, some <code>{ message }</code>, unknown errors leaked stack traces, and all of it was logged at error level.', 'Her controller kendi hata cevabını oluşturuyordu. Kimi <code>{ error }</code>, kimi <code>{ message }</code> dönüyordu, bilinmeyen hatalar yığın izi sızdırıyordu ve hepsi error seviyesinde log\'lanıyordu.'),
        stacks: {
          nest: {
            file: 'core/filters/all-exceptions.filter.ts',
            lang: 'typescript',
            broken: `
// Each controller improvises. ||| Her controller doğaçlama yapıyor.
catch (err) {
  this.logger.error(err);                                   // a typo in a form = an "error" ||| formdaki bir yazım hatası = "error"
  return res.status(500).json({ error: err.message, stack: err.stack });  // leaks internals ||| iç detay sızdırıyor
}`,
            fixed: `
export abstract class DomainError extends Error {
  abstract readonly code: string;
  constructor(message: string, options?: { cause?: unknown }) { super(message, options); this.name = new.target.name; }
}
export class NotFoundError extends DomainError { readonly code = 'NOT_FOUND'; }
export class ConflictError extends DomainError { constructor(readonly code: string, m: string, o?: { cause?: unknown }) { super(m, o); } }

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const { status, code, message } = this.map(e);
    const meta = { requestId: this.cls.getId(), code };
    if (status >= 500) {
      this.logger.error({ ...meta, msg: message, stack: (e as Error)?.stack, cause: (e as any)?.cause?.stack });
    } else {
      this.logger.warn({ ...meta, msg: message });          // user mistakes are not outages ||| kullanıcı hataları kesinti değildir
    }
    res.status(status).json({ statusCode: status, code, message, requestId: meta.requestId });
  }
  private map(e: unknown) {
    if (e instanceof NotFoundError) return { status: 404, code: e.code, message: e.message };
    if (e instanceof ConflictError) return { status: 409, code: e.code, message: e.message };
    if (e instanceof HttpException) return { status: e.getStatus(), code: 'HTTP_ERROR', message: e.message };
    // unknown = programmer error: full detail in the log, none to the client ||| bilinmeyen = programcı hatası: log'a tam detay, istemciye hiç
    return { status: 500, code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' };
  }
}`,
            derived: [
              { title: T('A <code>TypeError</code> in a handler', 'Handler\'da bir <code>TypeError</code>'), broken: crash(T('500 with the stack trace in the body', 'Gövdede yığın iziyle 500')), fixed: good(T('500 <code>INTERNAL_ERROR</code> + requestId; stack only in the log', '500 <code>INTERNAL_ERROR</code> + requestId; yığın izi sadece log\'da')) },
              { title: T('500 users submit invalid forms in an hour', 'Bir saatte 500 kullanıcı geçersiz form gönderiyor'), broken: bad(T('500 error-level lines; alert fires; people learn to ignore it', '500 error seviyesinde satır; alarm çalıyor; insanlar onu görmezden gelmeyi öğreniyor')), fixed: good(T('500 warn lines; the error panel stays quiet for real outages', '500 warn satırı; error paneli gerçek kesintiler için sessiz kalıyor')) },
              { title: T('Frontend shows a message for a duplicate', 'Frontend çift kayıt için mesaj gösteriyor'), broken: bad(T('Parses English text from <code>error</code> or <code>message</code>', '<code>error</code> ya da <code>message</code> içindeki İngilizce metni parse ediyor')), fixed: good(T('Switches on <code>code</code>', '<code>code</code>\'a göre karar veriyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Domain errors don\'t know HTTP', 'Domain hataları HTTP bilmez'), text: T('The same service is called by workers and scripts; only the HTTP edge speaks status codes.', 'Aynı servisi worker\'lar ve script\'ler de çağırır; durum kodlarını sadece HTTP kenarı konuşur.') },
          { title: T('4xx = warn, 5xx = error', '4xx = warn, 5xx = error'), text: T('Otherwise alert fatigue hides the outage you actually care about.', 'Yoksa alarm yorgunluğu gerçekten önemsediğin kesintiyi gizler.') },
          { title: T('<code>code</code> for machines, <code>message</code> for humans', 'Makineler için <code>code</code>, insanlar için <code>message</code>'), text: T('UI logic must never depend on wording.', 'Arayüz mantığı asla metne bağlı olmamalı.') },
        ],
      },

      {
        id: 'retryable',
        title: T('Retryable or not?', 'Tekrar denenebilir mi?'),
        problem: T('The notification worker retried every failure 5 times. A rejected email address (HTTP 422 from the provider) was retried as eagerly as a timeout, and kept the queue busy for nothing.', 'Bildirim worker\'ı her hatayı 5 kez deniyordu. Reddedilen bir e-posta adresi (sağlayıcıdan HTTP 422) zaman aşımı kadar hevesle tekrar denendi ve kuyruğu boşuna meşgul etti.'),
        stacks: {
          nest: {
            file: 'notification/email.client.ts + processor',
            lang: 'typescript',
            broken: `
async send(to: string, template: string, data: object) {
  await this.http.post('/send', { to, template, data });   // no timeout, no classification ||| zaman aşımı yok, sınıflandırma yok
}

// worker: attempts: 5 for everything ||| worker: her şey için attempts: 5
async process(job: Job) { await this.email.send(job.data.to, job.data.template, job.data.data); }`,
            fixed: `
async send(to: string, template: string, data: object) {
  try {
    await this.http.post('/send', { to, template, data }, { timeout: 5000 });
  } catch (err) {
    const status = (err as AxiosError).response?.status;
    // 4xx: our request is wrong; retrying gives the same answer. ||| 4xx: isteğimiz yanlış; tekrar denemek aynı cevabı verir.
    const retryable = !(status && status >= 400 && status < 500 && status !== 429);
    throw new ExternalServiceError('email', \`provider failed (\${status ?? 'network'})\`, retryable, { cause: err });
  }
}

async process(job: Job) {
  try { await this.email.send(job.data.to, job.data.template, job.data.data); }
  catch (err) {
    if (err instanceof ExternalServiceError && !err.retryable) throw new UnrecoverableError(err.message);  // to failed set ||| başarısızlar kümesine
    throw err;                                                                                             // backoff retry ||| artan aralıkla tekrar
  }
}`,
            derived: [
              { title: T('Provider returns 422 (invalid address)', 'Sağlayıcı 422 dönüyor (geçersiz adres)'), broken: bad(T('5 attempts over ≈ 31 s, same result', '≈ 31 sn içinde 5 deneme, aynı sonuç')), fixed: good(T('1 attempt, parked for review', '1 deneme, incelemeye ayrıldı')) },
              { title: T('Provider times out', 'Sağlayıcı zaman aşımına uğruyor'), broken: crash(T('No timeout: worker slot hangs for minutes', 'Zaman aşımı yok: worker yeri dakikalarca asılı')), fixed: good(T('Fails after 5 s, retried with backoff', '5 sn sonra hata, artan aralıkla tekrar')) },
              { title: T('Provider says 429 (slow down)', 'Sağlayıcı 429 diyor (yavaşla)'), broken: good(T('Retried', 'Tekrar deneniyor')), fixed: good(T('Retried (429 is the one retryable 4xx)', 'Tekrar deneniyor (429 tekrar denenebilir tek 4xx)')) },
            ],
          },
        },
        takeaways: [
          { title: T('The edge knows', 'Kenar bilir'), text: T('Only the client of the external service can tell "your request is wrong" from "try later".', '"İsteğin yanlış" ile "sonra dene"yi sadece dış servisin istemcisi ayırt edebilir.') },
          { title: T('Carry the decision in the error', 'Kararı hatanın içinde taşı'), text: T('A <code>retryable</code> flag lets every caller act without re-guessing.', 'Bir <code>retryable</code> bayrağı her çağıranın tekrar tahmin etmeden davranmasını sağlar.') },
          { title: T('A hang is worse than an error', 'Asılı kalmak hatadan kötüdür'), text: T('Every outgoing call gets a timeout.', 'Her dış çağrının bir zaman aşımı olur.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F06 = {
    'catch-chain': {
      whatIf: [
        T('During an incident you read three log entries for one failure and can\'t tell whether you have one problem or three.', 'Bir olay sırasında tek bir hata için üç log kaydı okursun ve bir sorunun mu yoksa üç sorunun mu olduğunu anlayamazsın.'),
        T('A dependency upgrade quietly turns every 409 into a 500, and the frontend shows "something went wrong" for a duplicate email.', 'Bir bağımlılık güncellemesi her 409\'u sessizce 500\'e çevirir ve frontend çift e-posta için "bir şeyler ters gitti" gösterir.'),
      ],
      logs: { nest: { broken: ['> POST /contacts {email:"a@b.com"} (duplicate)', 'e [ContactsRepo] save failed QueryFailedError …', 'e [ContactsService] create failed QueryFailedError …', 'e [ContactsController] Error: Create failed', 'e 500 Something went wrong'], fixed: ['> POST /contacts {email:"a@b.com"} (duplicate)', 'w {"requestId":"c19…","code":"CONTACT_EMAIL_EXISTS","status":409}'] } },
    },
    'edge-filter': {
      whatIf: [
        T('Stack traces in responses show attackers your file layout, library versions and sometimes SQL.', 'Cevaplardaki yığın izleri saldırganlara dosya yapını, kütüphane sürümlerini ve bazen SQL\'i gösterir.'),
        T('When everything is an error, the alert channel gets muted, and the real outage arrives in a muted channel.', 'Her şey error olunca alarm kanalı sessize alınır ve gerçek kesinti sessize alınmış bir kanala düşer.'),
      ],
      logs: { nest: { broken: ['> GET /contacts/abc', 'e 500 {"error":"Cannot read properties of undefined (reading \'tenantId\')","stack":"at ContactsService.findOne (/app/dist/…"}'], fixed: ['> GET /contacts/abc', 'e {"requestId":"e04…","code":"INTERNAL_ERROR","stack":"TypeError: Cannot read … at ContactsService.findOne"}', 'i response: 500 {"code":"INTERNAL_ERROR","message":"An unexpected error occurred.","requestId":"e04…"}'] } },
    },
    retryable: {
      whatIf: [
        T('Permanent failures eat retry capacity, so temporary ones wait longer to be retried.', 'Kalıcı hatalar tekrar deneme kapasitesini yer, geçici olanlar tekrar denenmek için daha uzun bekler.'),
        T('A provider that hangs instead of failing silently holds every worker slot.', 'Hata vermek yerine asılı kalan bir sağlayıcı sessizce bütün worker yerlerini tutar.'),
      ],
      logs: { nest: { broken: ['w notify#771 attempt 1/5 failed: 422', 'w notify#771 attempt 5/5 failed: 422 (31 s spent)'], fixed: ['w notify#771 failed: ExternalServiceError email provider failed (422) retryable=false → UnrecoverableError', 'i notify#772 attempt 1 timeout 5000 ms → retry in 2 s'] } },
    },
  };
})();
