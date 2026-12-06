/* Field note F12: Two systems know the same data differently. Week 35. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F12',
    kind: 'field',
    weeks: ['35'],
    title: T('Silent Divergence & Single Source of Truth', 'Silent Divergence ve Single Source of Truth'),
    summary: T(
      'The behaviour-event app was split from the backend and stored a copy of each user\'s name. Grouping by name produced two rows for one person after a rename, and users deleted in the backend still looked active. Nothing ever failed; the drift was found only when a report was requested.',
      'Davranış olayı uygulaması backend\'den ayrılmıştı ve her kullanıcının isminin bir kopyasını tutuyordu. Bir isim değişikliğinden sonra isme göre gruplamak bir kişi için iki satır üretti ve backend\'de silinen kullanıcılar hâlâ aktif görünüyordu. Hiçbir şey hata vermedi; ayrışma ancak bir rapor istendiğinde bulundu.',
    ),
    rule: T(
      'Write down which system owns each entity. Others carry only the id; names are resolved from the owner or kept as an explicit, display-only snapshot. Updates and deletes are events (via outbox), and a nightly reconciliation catches what events missed.',
      'Her varlığın hangi sisteme ait olduğunu yaz. Diğerleri sadece id taşır; isimler sahipten çözülür ya da açıkça sadece görüntüleme amaçlı bir snapshot olarak tutulur. Güncellemeler ve silmeler olaydır (outbox üzerinden) ve gecelik bir uzlaştırma olayların kaçırdığını yakalar.',
    ),

    topics: [
      {
        id: 'identity',
        title: T('Group by id, not by a copied name', 'Kopyalanmış isme değil, id\'ye göre grupla'),
        problem: T('Events stored <code>user_name</code> as it was at the time. The per-person report grouped by that column, so a renamed user split into two rows.', 'Olaylar <code>user_name</code>\'i o anki haliyle saklıyordu. Kişi bazlı rapor bu kolona göre grupluyordu, bu yüzden adı değişen bir kullanıcı iki satıra bölündü.'),
        stacks: {
          sql: {
            file: 'behaviour/reports/per_person.sql',
            lang: 'sql',
            broken: `
-- events(event_id, user_id, user_name, kind, at)
SELECT user_name, count(*) AS events
FROM events
WHERE at >= now() - interval '30 days'
GROUP BY user_name          -- a copied, changeable value as the key ||| kopyalanmış, değişebilir bir değer anahtar olarak
ORDER BY events DESC;`,
            fixed: `
-- events(event_id, user_id, user_name_at_event, kind, at)   -- snapshot kept for display only ||| snapshot sadece görüntüleme için
-- users_mirror(user_id, display_name, deleted_at, synced_at) -- copy of the owner's data, refreshed by events ||| sahibin verisinin kopyası, olaylarla yenilenir
SELECT e.user_id,
       coalesce(u.display_name, '(unknown)') AS current_name,
       u.deleted_at IS NOT NULL             AS is_deleted,
       count(*)                              AS events
FROM events e
LEFT JOIN users_mirror u ON u.user_id = e.user_id
WHERE e.at >= now() - interval '30 days'
GROUP BY e.user_id, u.display_name, u.deleted_at      -- the id never changes ||| id hiç değişmez
ORDER BY events DESC;`,
            derived: [
              { title: T('User renamed "Ahmet Yilmaz" → "Ahmet Yılmaz"', 'Kullanıcı "Ahmet Yilmaz" → "Ahmet Yılmaz" oldu'), broken: bad(T('2 rows: 812 + 340 events', '2 satır: 812 + 340 olay')), fixed: good(T('1 row: 1,152 events, current name', '1 satır: 1.152 olay, güncel isim')) },
              { title: T('Two different people named "Ayşe Kaya"', '"Ayşe Kaya" adında iki farklı kişi'), broken: crash(T('Merged into one row', 'Tek satırda birleşiyor')), fixed: good(T('2 rows (2 ids)', '2 satır (2 id)')) },
              { title: T('Audit view: "who did this on 3 March?"', 'Audit görünümü: "3 Mart\'ta bunu kim yaptı?"'), broken: good(T('Name at the time', 'O anki isim')), fixed: good(T('<code>user_name_at_event</code>, explicitly a snapshot', '<code>user_name_at_event</code>, açıkça bir snapshot')) },
            ],
          },
        },
        takeaways: [
          { title: T('Copies start ageing immediately', 'Kopyalar hemen eskimeye başlar'), text: T('Anything that can change will eventually be wrong in the copy.', 'Değişebilen her şey kopyada eninde sonunda yanlış olur.') },
          { title: T('Current vs historical', 'Güncel ve tarihsel'), text: T('Decide which one you want. Audit wants the snapshot; reports want the current value.', 'Hangisini istediğine karar ver. Audit snapshot ister; raporlar güncel değeri.') },
          { title: T('Keys never change', 'Anahtarlar hiç değişmez'), text: T('Only an immutable id can group, join or match across systems.', 'Sistemler arasında gruplayabilen, birleştirebilen ya da eşleştirebilen tek şey değişmez bir id\'dir.') },
        ],
      },

      {
        id: 'propagate',
        title: T('Propagate updates and deletes, then reconcile', 'Güncelleme ve silmeleri yay, sonra uzlaştır'),
        problem: T('The backend never told the behaviour app about renames or deletions. Deleted users\' events kept counting as active users, and there was no job that compared the two sides.', 'Backend, davranış uygulamasına isim değişikliklerini ya da silmeleri hiç bildirmiyordu. Silinen kullanıcıların olayları aktif kullanıcı olarak sayılmaya devam ediyordu ve iki tarafı karşılaştıran bir iş yoktu.'),
        stacks: {
          nest: {
            file: 'users/users.service.ts (backend) + users-mirror.consumer.ts (behaviour)',
            lang: 'typescript',
            broken: `
// backend
async rename(id: string, name: string) {
  await this.repo.update({ id }, { name });     // only the backend knows ||| sadece backend biliyor
}
async remove(id: string) {
  await this.repo.delete({ id });               // the behaviour app never hears about it ||| davranış uygulaması hiç duymuyor
}`,
            fixed: `
// backend: data + event in one transaction (outbox, see F03) ||| backend: veri + olay tek transaction'da (outbox, bkz. F03)
async remove(id: string) {
  await this.ds.transaction(async (m) => {
    await m.update(User, { id }, { deletedAt: () => 'NOW()' });
    await m.insert(OutboxEvent, { topic: 'user.deleted', payload: { userId: id, at: new Date() } });
  });
}

// behaviour app: idempotent consumer keeps the mirror current ||| davranış uygulaması: idempotent tüketici aynayı güncel tutar
@OnEvent('user.updated') async onUpdated(e: { userId: string; name: string; version: number }) {
  await this.db.query(\`INSERT INTO users_mirror (user_id, display_name, version, synced_at) VALUES ($1,$2,$3,now())
    ON CONFLICT (user_id) DO UPDATE SET display_name = $2, version = $3, synced_at = now()
    WHERE users_mirror.version < $3\`, [e.userId, e.name, e.version]);    // ignore older events ||| eski olayları yok say
}
@OnEvent('user.deleted') async onDeleted(e: { userId: string }) {
  // keep the events, mark the person; anonymise on a data-deletion request ||| olayları tut, kişiyi işaretle; silme talebinde anonimleştir
  await this.db.query('UPDATE users_mirror SET deleted_at = now() WHERE user_id = $1', [e.userId]);
}

// nightly safety net: compare and fix what events missed ||| gecelik emniyet ağı: olayların kaçırdığını karşılaştır ve düzelt
@Cron('0 3 * * *') async reconcile() {
  const diff = await this.compareWithBackend();      // ids, names, deleted flags in pages ||| id, isim, silinme bayrakları, sayfa sayfa
  await this.applyFixes(diff);
  this.metrics.gauge('users_mirror.drift', diff.length);   // alert if > 0 two nights in a row ||| iki gece üst üste > 0 ise alarm
}`,
            derived: [
              { title: T('User deleted in the backend', 'Kullanıcı backend\'de silindi'), broken: bad(T('Still counted as an active user, forever', 'Sonsuza kadar aktif kullanıcı sayılıyor')), fixed: good(T('Marked deleted within seconds; history kept', 'Saniyeler içinde silinmiş işaretleniyor; geçmiş korunuyor')) },
              { title: T('The "user.updated" event is lost', '"user.updated" olayı kayboluyor'), broken: bad(T('Nothing to lose: nothing was ever sent, the copy is wrong anyway', 'Kaybolacak bir şey yok: hiçbir şey gönderilmiyordu, kopya zaten yanlış')), fixed: good(T('Nightly reconciliation fixes it by 03:00', 'Gecelik uzlaştırma 03:00\'e kadar düzeltiyor')) },
              { title: T('Data-deletion request', 'Kişisel veri silme talebi'), broken: crash(T('Name and email stay in millions of event rows', 'İsim ve e-posta milyonlarca olay satırında kalıyor')), fixed: good(T('Personal fields anonymised, counts preserved', 'Kişisel alanlar anonimleştiriliyor, sayılar korunuyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('A delete is an event', 'Silme bir olaydır'), text: T('If only updates are published, deleted entities live on as ghosts.', 'Sadece güncellemeler yayınlanırsa silinen varlıklar hayalet olarak yaşamaya devam eder.') },
          { title: T('Reconciliation is the safety net', 'Uzlaştırma emniyet ağıdır'), text: T('Events will be lost one day. A nightly compare turns months of drift into one day.', 'Olaylar bir gün kaybolacak. Gecelik bir karşılaştırma aylarca sürecek ayrışmayı bir güne indirir.') },
          { title: T('Splitting has a bill', 'Ayırmanın bir faturası var'), text: T('Foreign keys, joins and one transaction were free. After the split, you build their replacements.', 'Yabancı anahtar, join ve tek transaction bedavaydı. Ayırdıktan sonra yerlerine konacakları sen kurarsın.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F12 = {
    identity: {
      whatIf: [
        T('Every per-person number in the analytics is subtly wrong, and nobody can say by how much.', 'Analitikteki kişi başına her sayı biraz yanlıştır ve kimse ne kadar yanlış olduğunu söyleyemez.'),
        T('Two people with the same name are silently merged, which is worse than being split.', 'Aynı isimli iki kişi sessizce birleştirilir; bu, bölünmekten daha kötüdür.'),
      ],
      logs: { sql: { broken: ['> per_person.sql', 'w Ahmet Yilmaz | 812', 'w Ahmet Yılmaz | 340'], fixed: ['> per_person.sql', 'i 42 | Ahmet Yılmaz | false | 1152'] } },
    },
    propagate: {
      whatIf: [
        T('Drift is discovered months later, when the historical data can no longer be trusted.', 'Ayrışma aylar sonra, geçmiş veriye artık güvenilemediğinde fark edilir.'),
        T('A data-deletion request can\'t be fulfilled, because nobody knows which copies exist.', 'Bir kişisel veri silme talebi yerine getirilemez, çünkü kimse hangi kopyaların var olduğunu bilmez.'),
      ],
      logs: { nest: { broken: ['> DELETE /users/77 (backend)', 'i 200', '# behaviour app: user 77 active, last seen today ||| davranış uygulaması: kullanıcı 77 aktif, bugün görüldü'], fixed: ['> DELETE /users/77 (backend)', 'i outbox user.deleted published', 'i [behaviour] users_mirror 77 deleted_at set', 'i [03:00 reconcile] drift: 0'] } },
    },
  };
})();
