/* Field note F02: Race conditions & TOCTOU. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F02',
    kind: 'field',
    weeks: ['34'],
    title: T('TOCTOU (Time-of-Check to Time-of-Use)', 'TOCTOU (Kontrol ile Kullanım Arası Boşluk)'),
    summary: T(
      'The refresh token bug was one instance of a general pattern. Every new service I was about to write (contacts, task assignment, file quota, file delete) had an "if (check) then act" with a gap in the middle.',
      'Refresh token bug\'ı genel bir kalıbın tek örneğiydi. Yazmak üzere olduğum her yeni serviste (kişiler, görev atama, dosya kotası, dosya silme) ortasında boşluk olan bir "if (kontrol) sonra yap" vardı.',
    ),
    rule: T(
      'Don\'t check, let the database do it: unique constraints, conditional UPDATEs with an affected-row check, a version column for edits. Across systems, reserve → act → compensate, and reconcile at night.',
      'Kontrol etme, veritabanına yaptır: unique constraint, etkilenen satır kontrolüyle koşullu UPDATE, düzenlemeler için version sütunu. Birden çok sistemde rezerve et → yap → telafi et, gece de uzlaştır.',
    ),

    topics: [
      {
        id: 'unique',
        title: T('Duplicate records', 'Çift kayıt'),
        problem: T('"Does this email exist? If not, save." Two signups with the same email at the same moment both see "no" and both save.', '"Bu e-posta var mı? Yoksa kaydet." Aynı e-postayla aynı anda gelen iki kayıt da "yok" görüyor ve ikisi de kaydediyor.'),
        stacks: {
          nest: {
            file: 'contacts/contacts.service.ts',
            lang: 'typescript',
            broken: `
async create(tenantId: string, dto: CreateContactDto) {
  const existing = await this.repo.findOne({ where: { tenantId, email: dto.email } });
  if (existing) throw new ConflictException('Email already exists');
  // gap: a parallel request passed the same check ||| boşluk: paralel bir istek aynı kontrolü geçti
  return this.repo.save(this.repo.create({ ...dto, tenantId }));
}`,
            fixed: `
// migration: the database enforces the rule ||| migration: kuralı veritabanı uyguluyor
// CREATE UNIQUE INDEX contacts_tenant_email_uniq ON contacts (tenant_id, lower(email));

const PG_UNIQUE_VIOLATION = '23505';

async create(tenantId: string, dto: CreateContactDto) {
  try {
    // Don't check. Just write. ||| Kontrol etme. Sadece yaz.
    return await this.repo.save(this.repo.create({ ...dto, tenantId }));
  } catch (err) {
    // Look at the code, never the message text. ||| Koda bak, asla mesaj metnine değil.
    if (err instanceof QueryFailedError && (err as any).code === PG_UNIQUE_VIOLATION) {
      throw new ConflictException({ code: 'CONTACT_EMAIL_EXISTS' });
    }
    throw err;   // unknown errors go up, not swallowed ||| bilinmeyen hata yukarı gider, yutulmaz
  }
}`,
            derived: [
              { title: T('2 signups, same email, same millisecond', 'Aynı milisaniyede aynı e-postayla 2 kayıt'), broken: bad(T('2 rows created', '2 satır oluşuyor')), fixed: good(T('1 row; the other gets 409 CONTACT_EMAIL_EXISTS', '1 satır; diğeri 409 CONTACT_EMAIL_EXISTS alıyor')) },
              { title: T('"A@B.com" and "a@b.com"', '"A@B.com" ve "a@b.com"'), broken: bad(T('Treated as different people', 'Farklı kişiler sayılıyor')), fixed: good(T('<code>lower(email)</code> index: same person', '<code>lower(email)</code> index: aynı kişi')) },
              { title: T('Database is down during save', 'Kayıt sırasında veritabanı kapalı'), broken: good(T('500', '500')), fixed: good(T('500 (not hidden as a 409)', '500 (409 gibi gizlenmiyor)')) },
            ],
          },
        },
        takeaways: [
          { title: T('One rule, one place', 'Bir kural, bir yer'), text: T('A uniqueness rule that lives only in application code is a wish. In the database it\'s a fact.', 'Sadece uygulama kodunda yaşayan bir tekillik kuralı bir dilektir. Veritabanında ise bir gerçek.') },
          { title: T('Translate the error code', 'Hata kodunu çevir'), text: T('<code>23505</code> → 409 with a clear message. Everything else goes up untouched.', '<code>23505</code> → anlaşılır mesajlı 409. Geri kalan her şey dokunulmadan yukarı.') },
          { title: T('Test against a real database', 'Gerçek veritabanıyla test et'), text: T('A mocked repository can\'t race. Testcontainers can.', 'Mock\'lanmış repository yarışamaz. Testcontainers yarışabilir.') },
        ],
      },

      {
        id: 'conditional-update',
        title: T('State changes & quotas', 'Durum geçişleri ve kotalar'),
        problem: T('Claiming a task and reserving upload quota were both "read, decide in code, save". Two people got the same task; ten parallel uploads all fit into the same remaining space.', 'Görev üstlenmek ve yükleme kotası ayırmak, ikisi de "oku, kodda karar ver, kaydet" şeklindeydi. Aynı görev iki kişiye gitti; on paralel yükleme aynı boş alana sığdı.'),
        stacks: {
          nest: {
            file: 'tasks/tasks.service.ts',
            lang: 'typescript',
            broken: `
async claim(taskId: string, userId: string) {
  const task = await this.repo.findOneByOrFail({ id: taskId });
  if (task.assigneeId) throw new ConflictException('Already assigned');
  task.assigneeId = userId;
  await this.repo.save(task);           // last writer wins, both get 200 ||| son yazan kazanır, ikisi de 200 alır
}

async reserveQuota(tenantId: string, bytes: number) {
  const q = await this.quotaRepo.findOneByOrFail({ tenantId });
  if (q.usedBytes + bytes > q.limitBytes) throw new ForbiddenException('Quota exceeded');
  q.usedBytes += bytes;
  await this.quotaRepo.save(q);         // 10 parallel uploads all pass ||| 10 paralel yükleme hepsi geçer
}`,
            fixed: `
async claim(taskId: string, userId: string) {
  const r = await this.repo.createQueryBuilder().update(Task)
    .set({ assigneeId: userId, status: 'assigned' })
    .where('id = :taskId', { taskId })
    .andWhere('assignee_id IS NULL')    // the check is inside the UPDATE ||| kontrol UPDATE'in içinde
    .execute();
  if (r.affected === 0) throw new ConflictException({ code: 'TASK_ALREADY_ASSIGNED' });
}

async reserveQuota(tenantId: string, bytes: number) {
  const rows = await this.db.query(
    \`UPDATE tenant_quota SET used_bytes = used_bytes + $2
      WHERE tenant_id = $1 AND used_bytes + $2 <= limit_bytes
      RETURNING used_bytes\`, [tenantId, bytes]);
  if (rows.length === 0) throw new ForbiddenException({ code: 'QUOTA_EXCEEDED' });
}

async upload(tenantId: string, file: FileDto) {
  await this.reserveQuota(tenantId, file.size);       // reserve ||| rezerve et
  try { await this.s3.upload(file); await this.files.save(file); }
  catch (e) { await this.releaseQuota(tenantId, file.size); throw e; }  // compensate ||| telafi et
}`,
            derived: [
              { title: T('2 people claim the same task at once', '2 kişi aynı görevi aynı anda üstleniyor'), broken: bad(T('Both get 200; task shows only one assignee', 'İkisi de 200 alıyor; görevde tek kişi görünüyor')), fixed: good(T('1 × 200, 1 × 409 TASK_ALREADY_ASSIGNED', '1 × 200, 1 × 409 TASK_ALREADY_ASSIGNED')) },
              { title: T('10 × 50 MB uploads, 100 MB left', '10 × 50 MB yükleme, 100 MB yer kalmış'), broken: bad(T('All 10 accepted', 'Hepsi kabul ediliyor'), T('quota exceeded by 400 MB', 'kota 400 MB aşılıyor')), fixed: good(T('2 accepted, 8 × 403 QUOTA_EXCEEDED', '2 kabul, 8 × 403 QUOTA_EXCEEDED')) },
              { title: T('S3 fails after the reservation', 'Rezervasyondan sonra S3 hata veriyor'), broken: bad(T('Quota stays used for a file that doesn\'t exist', 'Var olmayan bir dosya için kota dolu kalıyor')), fixed: good(T('Reservation released; nightly job fixes any leftover', 'Rezervasyon geri bırakılıyor; kalan farkı gece job\'u düzeltiyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Always read <code>affected</code>', '<code>affected</code>\'a her zaman bak'), text: T('A conditional UPDATE that nobody checks is just a silent no-op.', 'Kimsenin kontrol etmediği koşullu UPDATE sessiz bir hiçliktir.') },
          { title: T('Reserve → act → compensate', 'Rezerve et → yap → telafi et'), text: T('S3 and the database can\'t share a transaction. Undo on failure, and reconcile for the crashes in between.', 'S3 ve veritabanı aynı transaction\'ı paylaşamaz. Hatada geri al, aradaki çökmeler için uzlaştır.') },
          { title: T('A version column for edits', 'Düzenlemeler için version sütunu'), text: T('"Someone changed this while you were editing" beats silently losing an agent\'s changes.', '"Siz düzenlerken biri değiştirdi" mesajı, bir temsilcinin değişikliklerini sessizce kaybetmekten iyidir.') },
        ],
      },

      {
        id: 'idempotent-delete',
        title: T('Idempotent delete', 'Idempotent silme'),
        problem: T('A double click sent two deletes. Both found the file, both called S3, the second failed and the user saw an error for a delete that had actually worked.', 'Çift tıklama iki silme isteği gönderdi. İkisi de dosyayı buldu, ikisi de S3\'ü çağırdı, ikincisi hata verdi ve kullanıcı aslında başarılı olan bir silme için hata gördü.'),
        stacks: {
          nest: {
            file: 'files/files.service.ts',
            lang: 'typescript',
            broken: `
async remove(tenantId: string, id: string) {
  const file = await this.repo.findOneBy({ id, tenantId });
  if (!file) throw new NotFoundException();
  await this.s3.deleteObject(file.key);   // slow, can fail; the second caller is here too ||| yavaş, hata verebilir; ikinci çağıran da burada
  await this.repo.delete(id);
}`,
            fixed: `
async remove(tenantId: string, id: string) {
  // 1) Atomically mark as deleted. The second request affects 0 rows. ||| 1) Atomik olarak silindi işaretle. İkinci istek 0 satır etkiler.
  const r = await this.repo.createQueryBuilder().update(FileEntity)
    .set({ deletedAt: () => 'NOW()' })
    .where('id = :id AND tenant_id = :tenantId AND deleted_at IS NULL', { id, tenantId })
    .returning('storage_key')
    .execute();
  if (r.affected === 0) return { deleted: false };   // already gone: not an error ||| zaten yok: hata değil

  // 2) The S3 delete goes to a queue with retries; a down S3 doesn't lose it. ||| 2) S3 silme tekrar denemeli kuyruğa gider; S3 kapalıysa kaybolmaz.
  await this.purgeQueue.add('purge', { key: r.raw[0].storage_key },
    { jobId: \`purge:\${id}\`, attempts: 5, backoff: { type: 'exponential', delay: 5000 } });
  return { deleted: true };
}`,
            derived: [
              { title: T('Double click on "delete"', '"Sil"e çift tıklama'), broken: bad(T('First 200, second 500 / 404', 'İlki 200, ikincisi 500 / 404')), fixed: good(T('First <code>deleted: true</code>, second <code>deleted: false</code>', 'İlki <code>deleted: true</code>, ikincisi <code>deleted: false</code>')) },
              { title: T('S3 unreachable for 2 minutes', 'S3 2 dakika erişilemez'), broken: crash(T('500 to the user, record stays, retry by hand', 'Kullanıcıya 500, kayıt duruyor, elle tekrar')), fixed: good(T('User gets 200; purge job retries until S3 is back', 'Kullanıcı 200 alıyor; purge job S3 dönene kadar deniyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('"Already deleted" is success', '"Zaten silinmiş" başarıdır'), text: T('The user wanted the file gone. It is. Don\'t show them an error.', 'Kullanıcı dosyanın gitmesini istedi. Gitti. Ona hata gösterme.') },
          { title: T('Slow external calls go to a queue', 'Yavaş dış çağrılar kuyruğa'), text: T('The request only records the decision; a worker with retries does the S3 work.', 'İstek sadece kararı kaydeder; S3 işini tekrar denemeli bir worker yapar.') },
          { title: T('jobId de-duplicates', 'jobId tekilleştirir'), text: T('Two deletes can\'t enqueue two purge jobs for the same file.', 'İki silme aynı dosya için iki purge job\'u kuyruğa koyamaz.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F02 = {
    unique: {
      whatIf: [
        T('Duplicate contacts split the history of one person across two records; reports count them twice and merges have to be done by hand.', 'Çift kişiler bir insanın geçmişini iki kayda böler; raporlar onları iki kez sayar ve birleştirme elle yapılmak zorunda kalır.'),
        T('You can\'t add the unique index later without first cleaning up every duplicate that already slipped in.', 'Unique index\'i sonradan ekleyemezsin; önce içeri sızmış her çift kaydı temizlemen gerekir.'),
      ],
      logs: { nest: { broken: ['> POST /contacts {email:"a@b.com"} ×2', 'i 201 id=91', 'i 201 id=92', '> SELECT count(*) WHERE email=\'a@b.com\'', 'w 2'], fixed: ['> POST /contacts {email:"a@b.com"} ×2', 'i 201 id=91', 'w 409 CONTACT_EMAIL_EXISTS (pg 23505)', '> SELECT count(*) WHERE email=\'a@b.com\'', 'i 1'] } },
    },
    'conditional-update': {
      whatIf: [
        T('Two people work on the same task and one of them finds out only when it disappears from their list.', 'İki kişi aynı görev üzerinde çalışır ve biri bunu ancak görev listesinden kaybolduğunda öğrenir.'),
        T('A quota checked in code is a quota that bursts of uploads walk straight through.', 'Kodda kontrol edilen bir kota, ani yükleme dalgalarının içinden geçip gittiği bir kotadır.'),
      ],
      logs: { nest: { broken: ['> POST /tasks/42/claim (ayşe) · POST /tasks/42/claim (mehmet)', 'i 200 · 200', 'w task 42 assignee = mehmet'], fixed: ['> POST /tasks/42/claim (ayşe) · POST /tasks/42/claim (mehmet)', 'i 200 (affected 1)', 'w 409 TASK_ALREADY_ASSIGNED (affected 0)'] } },
    },
    'idempotent-delete': {
      whatIf: [
        T('Users learn that "delete" sometimes fails, click it again, and file a bug for something that already worked.', 'Kullanıcılar "sil"in bazen hata verdiğini öğrenir, tekrar tıklar ve zaten çalışmış bir şey için bug açar.'),
        T('If S3 fails after the database delete, the file stays in the bucket forever with nothing pointing to it.', 'S3, veritabanı silmesinden sonra hata verirse dosya hiçbir şeyin göstermediği şekilde sonsuza kadar bucket\'ta kalır.'),
      ],
      logs: { nest: { broken: ['> DELETE /files/7 ×2', 'i 200', 'e 500 NoSuchKey: The specified key does not exist'], fixed: ['> DELETE /files/7 ×2', 'i 200 {deleted:true} · purge:7 queued', 'i 200 {deleted:false}', 'i [worker] purge:7 done (attempt 1)'] } },
    },
  };
})();
