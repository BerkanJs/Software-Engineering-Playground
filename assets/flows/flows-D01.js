/* Database Day 01 flows (rendered by assets/flow.js; most are 'board' drawings of pages, rows and logs).
 * Texts { en, tr }. Numbers are illustrative. Every step has a plain-language note. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const C = (id, label, tone) => ({ id, label, tone });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {}).D01 = {
    mvcc: {
      type: 'board',
      title: T('One person changes note 1 while others read it', 'Biri 1 numaralı notu değiştirirken başkaları onu okuyor'),
      counters: [{ id: 'wait', label: T('Time readers spent waiting', 'Okuyanların beklediği süre'), unit: 'ms' }],
      groups: [
        { id: 'a', label: T('Session A (writer)', 'Oturum A (yazan)'), row: 0, cells: [C('a1', T('idle', 'boşta'))] },
        { id: 'b', label: T('Readers', 'Okuyanlar'), row: 0, cells: [C('b1', T('B: —', 'B: —'))] },
        { id: 'page', label: T('Table page (notes)', 'Tablo sayfası (notes)'), row: 1, cols: 4, cells: [C('r1', T("1 · 'first'", "1 · 'ilk'")), C('r2', T("2 · 'todo'", "2 · 'yapılacak'")), C('r3', T("3 · 'draft'", "3 · 'taslak'"))] },
      ],
      broken: {
        intro: T('A database that keeps only one copy of each row (SQL Server with its default setting behaves like this).', 'Her satırın tek bir kopyasını tutan bir veritabanı (SQL Server varsayılan ayarında böyle davranır).'),
        steps: [
          { set: { a1: { label: 'UPDATE id=1', tone: 'new' }, r1: { label: T("1 · 'new' (locked)", "1 · 'yeni' (kilitli)"), tone: 'lock' } },
            note: T('Session A changes row 1 in place. Until A says COMMIT, the change may still be undone, so the row is locked.', 'Oturum A 1. satırı yerinde değiştiriyor. A, COMMIT diyene kadar bu değişiklik geri alınabilir, bu yüzden satır kilitli.') },
          { visit: [{ id: 'r1', tone: 'lock' }], set: { b1: { label: T('B: waiting…', 'B: bekliyor…'), tone: 'bad' } },
            note: T('Session B wants to read row 1. The only copy is A\'s unfinished change. Showing it could be wrong (A might undo it), so B has to wait.', 'Oturum B 1. satırı okumak istiyor. Elde tek kopya var, o da A\'nın bitmemiş değişikliği. Onu göstermek yanlış olabilir (A geri alabilir), bu yüzden B beklemek zorunda.') },
          { add: [{ group: 'b', id: 'b2', label: T('C: waiting…', 'C: bekliyor…'), tone: 'bad' }, { group: 'b', id: 'b3', label: T('D: waiting…', 'D: bekliyor…'), tone: 'bad' }],
            set: { a1: { label: T('working, 2 s…', 'çalışıyor, 2 sn…') } }, counters: { wait: 6000 },
            note: T('A takes 2 seconds. Meanwhile more readers arrive and queue up behind the lock. Three readers × 2 seconds = 6 seconds of waiting for one write.', 'A\'nın işi 2 saniye sürüyor. Bu arada başka okuyanlar geliyor ve kilidin arkasında sıraya giriyor. Üç okuyan × 2 saniye = tek bir yazma için 6 saniye bekleme.') },
          { set: { a1: { label: 'COMMIT', tone: 'good' }, r1: { label: T("1 · 'new'", "1 · 'yeni'"), tone: 'plain' }, b1: { label: T("B: 'new'", "B: 'yeni'"), tone: 'good' }, b2: { label: T("C: 'new'", "C: 'yeni'"), tone: 'good' }, b3: { label: T("D: 'new'", "D: 'yeni'"), tone: 'good' } },
            note: T('A commits, the lock is released and all readers finally get their answer at once.', 'A commit ediyor, kilit kalkıyor ve bütün okuyanlar sonunda cevabını aynı anda alıyor.') },
        ],
        result: { tone: 'bad', text: T('Result: readers queue behind every writer. On a busy system the screens "freeze for no reason".', 'Sonuç: okuyanlar her yazanın arkasında sıraya giriyor. Yoğun bir sistemde ekranlar "sebepsiz donuyor".') },
      },
      fixed: {
        intro: T('PostgreSQL with MVCC: an update writes a new copy and keeps the old one for a while.', 'MVCC ile PostgreSQL: güncelleme yeni bir kopya yazar, eskisini bir süre saklar.'),
        steps: [
          { add: [{ group: 'page', id: 'r1b', label: T("1 · 'new' (A, not committed)", "1 · 'yeni' (A, commit yok)"), tone: 'new' }], set: { a1: { label: 'UPDATE id=1', tone: 'new' } },
            note: T('Session A updates row 1. PostgreSQL does not touch the old row; it writes a second copy of row 1 at a new spot in the page.', 'Oturum A 1. satırı güncelliyor. PostgreSQL eski satıra dokunmuyor; 1. satırın ikinci bir kopyasını sayfada yeni bir yere yazıyor.') },
          { visit: [{ id: 'r1', tone: 'good' }, { id: 'r1b', tone: 'new' }], set: { b1: { label: T("B: 'first' (no wait)", "B: 'ilk' (beklemeden)"), tone: 'good' } },
            note: T('Session B reads row 1. It sees both copies, but A\'s copy is not committed yet, so B uses the last committed one: \'first\'. Nobody waits.', 'Oturum B 1. satırı okuyor. İki kopyayı da görüyor, ama A\'nınki henüz commit edilmedi; B son commit edilmiş kopyayı kullanıyor: \'ilk\'. Kimse beklemiyor.') },
          { set: { a1: { label: 'COMMIT', tone: 'good' }, r1b: { label: T("1 · 'new'", "1 · 'yeni'"), tone: 'good' }, r1: { label: T("1 · 'first' (dead)", "1 · 'ilk' (ölü)"), tone: 'dead' } },
            note: T('A commits. A\'s copy becomes the current row. Once B\'s query is over, no one will ever need the old copy: it is now a "dead tuple".', 'A commit ediyor. A\'nın kopyası artık geçerli satır. B\'nin sorgusu bittiğinde eski kopyaya kimsenin ihtiyacı kalmıyor: artık bir "ölü kayıt" (dead tuple).') },
          { add: [{ group: 'b', id: 'b2', label: T("C: 'new'", "C: 'yeni'"), tone: 'good' }], visit: [{ id: 'r1', tone: 'dead' }, { id: 'r1b', tone: 'good' }],
            note: T('A new reader, C, arrives after the commit and gets \'new\'. Each reader sees the copy that was valid when it started.', 'Commit\'ten sonra gelen yeni okuyan C, \'yeni\' değerini alıyor. Her okuyan, başladığı anda geçerli olan kopyayı görür.') },
        ],
        result: { tone: 'good', text: T('Result: 0 ms of waiting. The price: a dead copy left in the table, which someone has to clean up (next topic).', 'Sonuç: 0 ms bekleme. Bedeli: tabloda kalan ölü bir kopya; onu birinin temizlemesi gerekiyor (sıradaki konu).') },
      },
    },

    vacuum: {
      type: 'board',
      title: T('Rows keep being updated; can the dead copies be cleaned?', 'Satırlar sürekli güncelleniyor; ölü kopyalar temizlenebiliyor mu?'),
      counters: [{ id: 'pages', label: T('Table size', 'Tablo boyutu'), value: 1, unit: T('page(s)', 'sayfa') }, { id: 'dead', label: T('Dead copies', 'Ölü kopya') }],
      broken: {
        intro: T('One transaction was opened 30 seconds ago and is still waiting for an outside service.', 'Bir transaction 30 saniye önce açıldı ve hâlâ dış bir servisi bekliyor.'),
        groups: [
          { id: 'tx', label: T('Open transactions', 'Açık transaction\'lar'), row: 0, cells: [C('t1', T('tx #100: open for 30 s, waiting for an email API', 'tx #100: 30 sn\'dir açık, e-posta API\'sini bekliyor'), 'bad')] },
          { id: 'p1', label: T('Page 1', 'Sayfa 1'), row: 1, cols: 3, cells: [C('s1', 'A v1'), C('s2', 'B v1'), C('s3', 'C v1'), C('s4', 'D v1'), C('s5', '·', 'free'), C('s6', '·', 'free')] },
          { id: 'p2', label: T('Page 2', 'Sayfa 2'), row: 1, cols: 3 },
        ],
        steps: [
          { set: { s5: { label: 'A v2', tone: 'new' }, s6: { label: 'B v2', tone: 'new' }, s1: { tone: 'dead' }, s2: { tone: 'dead' } }, counters: { dead: 2 },
            note: T('Rows A and B are updated. Their new copies go into the two empty slots of page 1; the old copies become dead.', 'A ve B satırları güncelleniyor. Yeni kopyaları sayfa 1\'deki iki boş yere yazılıyor; eski kopyalar ölü oluyor.') },
          { add: [{ group: 'p2', id: 'q1', label: 'C v2', tone: 'new' }, { group: 'p2', id: 'q2', label: 'D v2', tone: 'new' }], set: { s3: { tone: 'dead' }, s4: { tone: 'dead' } }, counters: { dead: 4, pages: 2 },
            note: T('C and D are updated too. Page 1 is full, so their new copies go to a brand-new page 2. The table file just grew.', 'C ve D de güncelleniyor. Sayfa 1 dolu, bu yüzden yeni kopyaları yepyeni bir sayfa 2\'ye yazılıyor. Tablo dosyası büyüdü.') },
          { visit: [{ id: 's1', tone: 'dead' }, { id: 's2', tone: 'dead' }, { id: 's3', tone: 'dead' }, { id: 's4', tone: 'dead' }], state: { p1: { text: T('cannot clean', 'temizlenemiyor'), tone: 'bad' } },
            note: T('Autovacuum, the background cleaner, visits the dead copies. But tx #100 started before these updates and might still want to see the old values, so not a single copy may be removed.', 'Arka plandaki temizlikçi autovacuum ölü kopyaları geziyor. Ama tx #100 bu güncellemelerden önce başladı ve eski değerleri hâlâ görmek isteyebilir; bu yüzden tek bir kopya bile silinemiyor.') },
          { add: [{ group: 'p2', id: 'q3', label: 'A v3', tone: 'new' }, { group: 'p2', id: 'q4', label: 'B v3', tone: 'new' }], set: { s5: { tone: 'dead' }, s6: { tone: 'dead' } }, counters: { dead: 6 },
            note: T('Updates go on and every update leaves another dead copy. The live data is still just 4 rows, but they now take up two pages.', 'Güncellemeler sürüyor ve her biri arkasında yeni bir ölü kopya bırakıyor. Canlı veri hâlâ sadece 4 satır, ama artık iki sayfa kaplıyor.') },
        ],
        result: { tone: 'bad', text: T('Result: bloat. In real life: 1 GB of data in a 5 GB file, and every query reads past the dead copies.', 'Sonuç: şişme (bloat). Gerçek hayatta: 1 GB\'lık veri 5 GB\'lık bir dosyada, ve her sorgu ölü kopyaların üzerinden geçerek okuyor.') },
      },
      fixed: {
        intro: T('Same updates, but every transaction is short: it does its database work and finishes in milliseconds.', 'Aynı güncellemeler, ama her transaction kısa: veritabanı işini yapıp milisaniyeler içinde bitiyor.'),
        groups: [
          { id: 'tx', label: T('Open transactions', 'Açık transaction\'lar'), row: 0, cells: [C('t1', T('tx #100: 40 ms, finished', 'tx #100: 40 ms, bitti'), 'good')] },
          { id: 'p1', label: T('Page 1', 'Sayfa 1'), row: 1, cols: 3, cells: [C('s1', 'A v1'), C('s2', 'B v1'), C('s3', 'C v1'), C('s4', 'D v1'), C('s5', '·', 'free'), C('s6', '·', 'free')] },
        ],
        steps: [
          { set: { s5: { label: 'A v2', tone: 'new' }, s6: { label: 'B v2', tone: 'new' }, s1: { tone: 'dead' }, s2: { tone: 'dead' } }, counters: { dead: 2 },
            note: T('A and B are updated: new copies in the empty slots, old copies dead. Same as before.', 'A ve B güncelleniyor: yeni kopyalar boş yerlere, eski kopyalar ölü. Buraya kadar aynı.') },
          { visit: [{ id: 's1', tone: 'free' }, { id: 's2', tone: 'free' }], set: { s1: { label: '·', tone: 'free' }, s2: { label: '·', tone: 'free' } }, counters: { dead: 0 }, state: { p1: { text: T('cleaned', 'temizlendi'), tone: 'good' } },
            note: T('Autovacuum comes by. No open transaction can still need the old copies, so it marks their slots as free. The file does not shrink, but the space can be used again.', 'Autovacuum geliyor. Eski kopyalara ihtiyaç duyabilecek açık bir transaction yok, bu yüzden yerlerini boş olarak işaretliyor. Dosya küçülmüyor, ama yer yeniden kullanılabilir.') },
          { set: { s1: { label: 'C v2', tone: 'new' }, s2: { label: 'D v2', tone: 'new' }, s3: { tone: 'dead' }, s4: { tone: 'dead' } }, counters: { dead: 2 },
            note: T('C and D are updated. Their new copies go into the freed slots of page 1. No new page is needed.', 'C ve D güncelleniyor. Yeni kopyaları sayfa 1\'de boşalan yerlere yazılıyor. Yeni sayfaya gerek yok.') },
        ],
        result: { tone: 'good', text: T('Result: the table stays at one page. Short transactions let the cleaner do its job.', 'Sonuç: tablo tek sayfada kalıyor. Kısa transaction\'lar temizlikçinin işini yapmasına izin veriyor.') },
      },
    },

    hot: {
      type: 'board',
      title: T('UPDATE documents SET view_count = 11 WHERE id = 1', 'UPDATE documents SET view_count = 11 WHERE id = 1'),
      counters: [{ id: 'w', label: T('Things written', 'Yazılan şey') }],
      broken: {
        intro: T('view_count has an index of its own (three indexes on the table).', 'view_count kolonunun kendi index\'i var (tabloda üç index).'),
        groups: [
          { id: 'i1', label: T('Index: tenant_id', 'Index: tenant_id'), row: 0, cells: [C('e1', '42 → (0,1)')] },
          { id: 'i2', label: T('Index: title', 'Index: title'), row: 0, cells: [C('f1', T('Offer → (0,1)', 'Teklif → (0,1)'))] },
          { id: 'i3', label: T('Index: view_count', 'Index: view_count'), row: 0, cells: [C('g1', '10 → (0,1)')] },
          { id: 'heap', label: T('Table page 0', 'Tablo sayfası 0'), row: 1, cols: 3, cells: [C('h1', '(0,1) views=10'), C('h2', '·', 'free'), C('h3', '·', 'free')] },
        ],
        links: [{ from: 'e1', to: 'h1' }, { from: 'f1', to: 'h1' }, { from: 'g1', to: 'h1' }],
        steps: [
          { set: { h2: { label: '(0,2) views=11', tone: 'new' }, h1: { tone: 'dead' } }, counters: { w: 1 },
            note: T('The update writes a new copy of the row at a new address, (0,2). The address is "page 0, slot 2".', 'Güncelleme satırın yeni bir kopyasını yeni bir adrese, (0,2)\'ye yazıyor. Adres "sayfa 0, 2. yer" demek.') },
          { add: [{ group: 'i1', id: 'e2', label: '42 → (0,2)', tone: 'new' }, { group: 'i2', id: 'f2', label: T('Offer → (0,2)', 'Teklif → (0,2)'), tone: 'new' }, { group: 'i3', id: 'g2', label: '11 → (0,2)', tone: 'new' }],
            link: [{ from: 'e2', to: 'h2', tone: 'bad' }, { from: 'f2', to: 'h2', tone: 'bad' }, { from: 'g2', to: 'h2', tone: 'bad' }], counters: { w: 4 },
            note: T('The indexes still point to (0,1), so every index gets a new entry pointing to (0,2). Even tenant_id and title, whose values did not change at all.', 'Index\'ler hâlâ (0,1)\'i gösteriyor; bu yüzden her index\'e (0,2)\'yi gösteren yeni bir kayıt ekleniyor. Değeri hiç değişmeyen tenant_id ve title index\'lerine bile.') },
        ],
        result: { tone: 'bad', text: T('Result: 1 changed number = 4 writes. A counter updated 1,000 times a minute means 4,000 writes a minute.', 'Sonuç: 1 sayının değişmesi = 4 yazma. Dakikada 1.000 kez artan bir sayaç, dakikada 4.000 yazma demek.') },
      },
      fixed: {
        intro: T('view_count has no index (two indexes on the table), and the page has free room.', 'view_count\'un index\'i yok (tabloda iki index) ve sayfada boş yer var.'),
        groups: [
          { id: 'i1', label: T('Index: tenant_id', 'Index: tenant_id'), row: 0, cells: [C('e1', '42 → (0,1)')] },
          { id: 'i2', label: T('Index: title', 'Index: title'), row: 0, cells: [C('f1', T('Offer → (0,1)', 'Teklif → (0,1)'))] },
          { id: 'heap', label: T('Table page 0', 'Tablo sayfası 0'), row: 1, cols: 3, cells: [C('h1', '(0,1) views=10'), C('h2', '·', 'free'), C('h3', '·', 'free')] },
        ],
        links: [{ from: 'e1', to: 'h1' }, { from: 'f1', to: 'h1' }],
        steps: [
          { set: { h2: { label: '(0,2) views=11', tone: 'new' }, h1: { tone: 'dead' } }, link: [{ from: 'h1', to: 'h2', tone: 'good', label: T('newer copy here', 'yeni hali burada') }], counters: { w: 1 },
            note: T('The new copy lands on the same page, and the old copy gets a small note: "my newer version is at (0,2)". This is a HOT update.', 'Yeni kopya aynı sayfaya yazılıyor ve eski kopyaya küçük bir not düşülüyor: "yeni halim (0,2)\'de". Buna HOT update denir.') },
          { visit: [{ id: 'e1', tone: 'seen' }, { id: 'h1', tone: 'dead' }, { id: 'h2', tone: 'good' }],
            note: T('A reader comes through the tenant_id index. It still points to (0,1); the database follows the note inside the same page and reaches (0,2). No index was changed.', 'Bir okuyan tenant_id index\'inden geliyor. Index hâlâ (0,1)\'i gösteriyor; veritabanı aynı sayfanın içindeki notu takip edip (0,2)\'ye ulaşıyor. Hiçbir index değişmedi.') },
        ],
        result: { tone: 'good', text: T('Result: 1 write instead of 4. Rule: think twice before indexing a column that changes all the time.', 'Sonuç: 4 yerine 1 yazma. Kural: sürekli değişen bir kolona index koymadan önce iki kez düşün.') },
      },
    },

    toast: {
      type: 'board',
      title: T('A list screen shows the titles of 20 documents', 'Bir liste ekranı 20 dokümanın başlığını gösteriyor'),
      counters: [{ id: 'kb', label: T('Data read', 'Okunan veri'), unit: 'KB' }],
      groups: [
        { id: 'rows', label: T('documents table (each row is small)', 'documents tablosu (her satır küçük)'), row: 0, cols: 4, cells: [1, 2, 3, 4].map((n) => C(`d${n}`, T(`id ${n} · title`, `id ${n} · başlık`))) },
        { id: 'toast', label: T('TOAST: a hidden side table for big values', 'TOAST: büyük değerler için gizli yan tablo'), row: 1, cols: 4, cells: [1, 2, 3, 4].map((n) => C(`t${n}`, T(`body of ${n}: 2 MB`, `${n}'in metni: 2 MB`))) },
      ],
      links: [1, 2, 3, 4].map((n) => ({ from: `d${n}`, to: `t${n}` })),
      broken: {
        intro: T('The code runs SELECT * FROM documents … LIMIT 20. (4 rows here stand for 20.)', 'Kod SELECT * FROM documents … LIMIT 20 çalıştırıyor. (Burada 4 satır 20 satırı temsil ediyor.)'),
        steps: [
          { visit: ['d1', 'd2', 'd3', 'd4'], counters: { kb: 4 },
            note: T('The rows themselves are small: id, title, date. Reading 20 of them is about 4 KB.', 'Satırların kendisi küçük: id, başlık, tarih. 20 tanesini okumak yaklaşık 4 KB.') },
          { visit: [{ id: 't1', tone: 'bad' }, { id: 't2', tone: 'bad' }, { id: 't3', tone: 'bad' }, { id: 't4', tone: 'bad' }], counters: { kb: 40964 },
            note: T('But * means "every column", body included. For each row the database fetches the 2 MB text from the side table and unpacks it.', 'Ama * "bütün kolonlar" demek, metin de dahil. Veritabanı her satır için 2 MB\'lık metni yan tablodan getirip açıyor.') },
        ],
        result: { tone: 'bad', text: T('Result: the screen shows 20 titles but reads 40 MB.', 'Sonuç: ekran 20 başlık gösteriyor ama 40 MB okunuyor.') },
      },
      fixed: {
        intro: T('The code asks only for what the screen shows: SELECT id, title, created_at …', 'Kod sadece ekranın gösterdiğini istiyor: SELECT id, title, created_at …'),
        steps: [
          { visit: [{ id: 'd1', tone: 'good' }, { id: 'd2', tone: 'good' }, { id: 'd3', tone: 'good' }, { id: 'd4', tone: 'good' }], counters: { kb: 4 },
            note: T('The same 20 small rows are read: about 4 KB.', 'Aynı 20 küçük satır okunuyor: yaklaşık 4 KB.') },
          { state: { toast: { text: T('not touched', 'dokunulmadı'), tone: 'good' } },
            note: T('body was not asked for, so the side table is never opened.', 'Metin istenmedi, bu yüzden yan tablo hiç açılmıyor.') },
        ],
        result: { tone: 'good', text: T('Result: 4 KB instead of 40 MB, for exactly the same screen.', 'Sonuç: tamamen aynı ekran için 40 MB yerine 4 KB.') },
      },
    },

    wal: {
      type: 'board',
      title: T('Move 30 from account 1 to account 2, then the power goes out', 'Hesap 1\'den hesap 2\'ye 30 aktar, sonra elektrik kesiliyor'),
      broken: {
        intro: T('A database with no log: it writes changes straight into the data files.', 'Günlüğü olmayan bir veritabanı: değişiklikleri doğrudan veri dosyalarına yazıyor.'),
        groups: [
          { id: 'data', label: T('Data files on disk', 'Diskteki veri dosyaları'), row: 0, cols: 2, cells: [C('p7', T('page 7 · account 1 = 100', 'sayfa 7 · hesap 1 = 100')), C('p91', T('page 91 · account 2 = 50', 'sayfa 91 · hesap 2 = 50'))] },
        ],
        steps: [
          { set: { p7: { label: T('page 7 · account 1 = 70', 'sayfa 7 · hesap 1 = 70'), tone: 'new' } },
            note: T('The database writes page 7 first: account 1 now has 70. Page 91 is somewhere else on the disk and is next.', 'Veritabanı önce sayfa 7\'yi yazıyor: hesap 1\'de artık 70 var. Sayfa 91 diskin başka bir yerinde ve sırada o var.') },
          { set: { data: { tone: 'crash' } }, state: { data: { text: T('power cut', 'elektrik kesildi'), tone: 'crash' } },
            note: T('The power goes out before page 91 is written.', 'Sayfa 91 yazılmadan elektrik kesiliyor.') },
          { visit: [{ id: 'p7', tone: 'bad' }, { id: 'p91', tone: 'bad' }], state: { data: { text: T('restarted: 70 + 50 = 120?', 'açıldı: 70 + 50 = 120?'), tone: 'bad' } },
            note: T('After the restart there are 120 in total instead of 150. 30 has vanished, and nothing on disk says which change was half done.', 'Açılıştan sonra toplamda 150 yerine 120 var. 30 kayboldu, ve diskte hangi değişikliğin yarım kaldığını söyleyen hiçbir şey yok.') },
        ],
        result: { tone: 'crash', text: T('Result: half a transfer is saved. The data is wrong and nobody can tell.', 'Sonuç: aktarmanın yarısı kaydedildi. Veri yanlış ve kimse bunu anlayamıyor.') },
      },
      fixed: {
        intro: T('PostgreSQL: every change is first written to the end of one log file, the WAL.', 'PostgreSQL: her değişiklik önce tek bir günlük dosyasının, WAL\'ın sonuna yazılıyor.'),
        groups: [
          { id: 'wal', label: T('WAL: the log (only ever appended to)', 'WAL: günlük (sadece sonuna eklenir)'), row: 0, cols: 3 },
          { id: 'data', label: T('Data files on disk', 'Diskteki veri dosyaları'), row: 1, cols: 2, cells: [C('p7', T('page 7 · account 1 = 100', 'sayfa 7 · hesap 1 = 100')), C('p91', T('page 91 · account 2 = 50', 'sayfa 91 · hesap 2 = 50'))] },
        ],
        steps: [
          { add: [{ group: 'wal', id: 'w1', label: T('acc 1: 100 → 70', 'hesap 1: 100 → 70'), tone: 'new' }, { group: 'wal', id: 'w2', label: T('acc 2: 50 → 80', 'hesap 2: 50 → 80'), tone: 'new' }, { group: 'wal', id: 'w3', label: 'COMMIT', tone: 'new' }],
            note: T('The database describes the change in the log: "account 1 went from 100 to 70, account 2 from 50 to 80, commit". Adding to the end of one file is fast.', 'Veritabanı değişikliği günlüğe yazıyor: "hesap 1 100\'den 70\'e, hesap 2 50\'den 80\'e, commit". Tek bir dosyanın sonuna eklemek hızlıdır.') },
          { set: { w1: { tone: 'good' }, w2: { tone: 'good' }, w3: { tone: 'good' } }, state: { wal: { text: T('safely on disk → app gets "OK"', 'diske yazıldı → uygulamaya "tamam"'), tone: 'good' } },
            note: T('Only when the log is safely on disk does COMMIT answer "OK". The data files themselves have not been touched yet; they will be updated later, in bulk.', 'COMMIT ancak günlük diske güvenle yazıldığında "tamam" diyor. Veri dosyalarına henüz dokunulmadı; onlar daha sonra toplu halde güncellenecek.') },
          { set: { data: { tone: 'crash' } }, state: { data: { text: T('power cut', 'elektrik kesildi'), tone: 'crash' } },
            note: T('The power goes out before the data files are updated. They still say 100 and 50.', 'Veri dosyaları güncellenmeden elektrik kesiliyor. Dosyalarda hâlâ 100 ve 50 yazıyor.') },
          { visit: ['w1', 'w2', 'w3'], set: { p7: { label: T('page 7 · account 1 = 70', 'sayfa 7 · hesap 1 = 70'), tone: 'good' }, p91: { label: T('page 91 · account 2 = 80', 'sayfa 91 · hesap 2 = 80'), tone: 'good' }, data: { tone: 'plain' } }, state: { data: { text: T('replayed from the log', 'günlükten yeniden kuruldu'), tone: 'good' } },
            note: T('On restart the database reads the log and applies every committed change it finds. Both accounts are correct: 70 + 80 = 150.', 'Açılışta veritabanı günlüğü okuyor ve bulduğu her commit edilmiş değişikliği uyguluyor. İki hesap da doğru: 70 + 80 = 150.') },
        ],
        result: { tone: 'good', text: T('Result: anything the app was told "saved" survives a crash.', 'Sonuç: uygulamaya "kaydedildi" denen hiçbir şey çökmede kaybolmuyor.') },
      },
    },

    replica: {
      title: T('A user renames their profile and refreshes the page', 'Kullanıcı profil adını değiştiriyor ve sayfayı yeniliyor'),
      actors: [
        { id: 'user', label: T('User', 'Kullanıcı') },
        { id: 'app', label: T('App', 'Uygulama') },
        { id: 'pri', label: 'Primary', state: T("name: 'Ayse'", "ad: 'Ayşe'") },
        { id: 'rep', label: 'Replica', state: T("name: 'Ayse'", "ad: 'Ayşe'") },
      ],
      broken: {
        intro: T('All reads go to the replica, to keep load off the primary.', 'Primary yorulmasın diye bütün okumalar replica\'ya gidiyor.'),
        steps: [
          { from: 'user', to: 'app', label: T("rename to 'Ayse K.'", "adı 'Ayşe K.' yap"), note: T('The user changes their name.', 'Kullanıcı adını değiştiriyor.') },
          { from: 'app', to: 'pri', label: 'UPDATE', state: { pri: T("name: 'Ayse K.'", "ad: 'Ayşe K.'") }, note: T('Writes always go to the primary. The primary now has the new name.', 'Yazmalar her zaman primary\'ye gider. Primary\'de artık yeni ad var.') },
          { from: 'pri', to: 'rep', label: T('change on its way…', 'değişiklik yolda…'), lost: true, note: T('The primary sends the change to the replica, but that takes a moment (replication lag). It has not arrived yet.', 'Primary değişikliği replica\'ya gönderiyor, ama bu biraz zaman alıyor (replication lag). Henüz ulaşmadı.') },
          { from: 'app', to: 'user', label: T('saved', 'kaydedildi'), tone: 'good', note: T('The app says "saved". That is true: the primary has it.', 'Uygulama "kaydedildi" diyor. Bu doğru: primary\'de var.') },
          { from: 'user', to: 'app', label: T('refresh profile', 'profili yenile'), note: T('The user refreshes the page right away.', 'Kullanıcı sayfayı hemen yeniliyor.') },
          { from: 'app', to: 'rep', label: 'SELECT', note: T('The read goes to the replica.', 'Okuma replica\'ya gidiyor.') },
          { from: 'rep', to: 'app', label: "'Ayse'", tone: 'bad', note: T('The replica still has the old name.', 'Replica\'da hâlâ eski ad var.') },
          { from: 'app', to: 'user', label: T('old name!', 'eski ad!'), tone: 'bad', state: { rep: T("name: 'Ayse K.'", "ad: 'Ayşe K.'") }, note: T('The user sees their old name and thinks the save failed. A moment later the replica catches up, but the damage is done.', 'Kullanıcı eski adını görüyor ve kaydın başarısız olduğunu düşünüyor. Bir an sonra replica yetişiyor, ama iş işten geçmiş.') },
        ],
        result: { tone: 'bad', text: T('Result: "I saved it but I can\'t see it". This is the read-your-writes problem.', 'Sonuç: "Kaydettim ama görünmüyor". Bu read-your-writes (kendi yazdığını okuma) problemi.') },
      },
      fixed: {
        intro: T('Rule: right after users change their own data, read that data from the primary.', 'Kural: kullanıcı kendi verisini değiştirdikten hemen sonra, o veriyi primary\'den oku.'),
        steps: [
          { from: 'user', to: 'app', label: T("rename to 'Ayse K.'", "adı 'Ayşe K.' yap"), note: T('Same change.', 'Aynı değişiklik.') },
          { from: 'app', to: 'pri', label: 'UPDATE', state: { pri: T("name: 'Ayse K.'", "ad: 'Ayşe K.'") }, note: T('Written to the primary.', 'Primary\'ye yazılıyor.') },
          { from: 'pri', to: 'rep', label: T('change on its way…', 'değişiklik yolda…'), lost: true, note: T('The replica is behind again, exactly as before.', 'Replica yine geride, tıpkı önceki gibi.') },
          { from: 'app', to: 'user', label: T('saved', 'kaydedildi'), tone: 'good', note: T('"Saved".', '"Kaydedildi".') },
          { from: 'user', to: 'app', label: T('refresh profile', 'profili yenile'), note: T('The user refreshes.', 'Kullanıcı yeniliyor.') },
          { from: 'app', to: 'pri', label: T('SELECT (own data)', 'SELECT (kendi verisi)'), tone: 'good', note: T('The app knows this user just wrote, so it reads their profile from the primary for the next few seconds.', 'Uygulama bu kullanıcının az önce yazdığını biliyor; bu yüzden birkaç saniye boyunca onun profilini primary\'den okuyor.') },
          { from: 'pri', to: 'app', label: "'Ayse K.'", tone: 'good', note: T('The primary always has the latest data.', 'Primary\'de her zaman en son veri vardır.') },
          { from: 'app', to: 'user', label: T('new name', 'yeni ad'), tone: 'good', state: { rep: T("name: 'Ayse K.'", "ad: 'Ayşe K.'") }, note: T('The user sees the new name. Other screens, like reports, can still read from the replica.', 'Kullanıcı yeni adını görüyor. Raporlar gibi diğer ekranlar replica\'dan okumaya devam edebilir.') },
        ],
        result: { tone: 'good', text: T('Result: the replica still lags, but the user never notices.', 'Sonuç: replica hâlâ geriden geliyor, ama kullanıcı bunu hiç fark etmiyor.') },
      },
    },

    pitr: {
      type: 'timeline',
      title: T('14:32: someone runs DELETE without a WHERE', '14:32: biri WHERE yazmadan DELETE çalıştırıyor'),
      unit: 'h',
      end: 24,
      ticks: [{ at: 0, label: '00:00' }, { at: 6, label: '06:00' }, { at: 12, label: '12:00' }, { at: 18, label: '18:00' }, { at: 24, label: '24:00' }],
      lanes: [
        { id: 'backup', label: T('Nightly backup', 'Gece yedeği') },
        { id: 'wal', label: T('Saved WAL files', 'Saklanan WAL') },
        { id: 'app', label: T('New data', 'Yeni veri') },
        { id: 'restore', label: T('Restore', 'Geri yükleme') },
      ],
      broken: {
        intro: T('Only a nightly backup is kept.', 'Sadece gece yedeği saklanıyor.'),
        steps: [
          { lane: 'backup', start: 0, end: 0.8, label: T('backup', 'yedek'), note: T('At midnight a full copy of the database is taken.', 'Gece yarısı veritabanının tam bir kopyası alınıyor.') },
          { lane: 'app', start: 0.8, end: 14.5, label: T('a day of new documents', 'gün boyu yeni dokümanlar'), note: T('All day long people add and edit documents.', 'Gün boyu insanlar doküman ekliyor ve düzenliyor.') },
          { marker: { at: 14.53, label: T('14:32 DELETE, all gone', '14:32 DELETE, hepsi silindi'), tone: 'crash' }, note: T('At 14:32 a DELETE without WHERE wipes the whole table.', '14:32\'de WHERE\'siz bir DELETE bütün tabloyu siliyor.') },
          { blocks: [{ lane: 'restore', start: 15, end: 20, label: T('back to 00:00', '00:00\'a dön'), tone: 'bad' }, { lane: 'app', start: 0.8, end: 14.5, label: T('14 hours of data lost', '14 saatlik veri kayıp'), tone: 'bad' }],
            note: T('The only thing to go back to is last night\'s backup. Everything written between midnight and 14:32 is gone.', 'Dönülebilecek tek şey dün geceki yedek. Gece yarısıyla 14:32 arasında yazılan her şey kayıp.') },
        ],
        result: { tone: 'bad', text: T('Result: the table is back, but 14 hours of work is lost.', 'Sonuç: tablo geri geldi, ama 14 saatlik emek kayıp.') },
      },
      fixed: {
        intro: T('Nightly backup plus every WAL file since then (point-in-time recovery).', 'Gece yedeği ve o andan sonraki bütün WAL dosyaları saklanıyor (PITR).'),
        steps: [
          { blocks: [{ lane: 'backup', start: 0, end: 0.8, label: T('backup', 'yedek') }, { lane: 'wal', start: 0.8, end: 14.5, label: T('every change kept', 'her değişiklik saklanıyor') }],
            note: T('Same nightly backup, and every log file written after it is copied to safe storage.', 'Aynı gece yedeği alınıyor ve ondan sonra yazılan her günlük dosyası güvenli bir yere kopyalanıyor.') },
          { lane: 'app', start: 0.8, end: 14.5, label: T('a day of new documents', 'gün boyu yeni dokümanlar'), note: T('The same day of work.', 'Aynı iş günü.') },
          { marker: { at: 14.53, label: T('14:32 DELETE, all gone', '14:32 DELETE, hepsi silindi'), tone: 'crash' }, note: T('The same mistake at 14:32.', '14:32\'de aynı hata.') },
          { blocks: [{ lane: 'restore', start: 15, end: 18.2, label: T('open backup', 'yedeği aç') }, { lane: 'restore', start: 18.2, end: 23.8, label: T('replay WAL', 'WAL\'ı oynat'), tone: 'good' }],
            marker: { at: 14.52, label: T('stop at 14:31:59', '14:31:59\'da dur'), tone: 'good', row: 1 },
            note: T('Restore = open last night\'s backup, then replay the saved log change by change, and stop at 14:31:59, one second before the mistake.', 'Geri yükleme = dün geceki yedeği aç, sonra saklanan günlüğü değişiklik değişiklik yeniden uygula ve hatadan bir saniye önce, 14:31:59\'da dur.') },
        ],
        result: { tone: 'good', text: T('Result: the database is back exactly as it was one second before the mistake.', 'Sonuç: veritabanı, hatadan bir saniye önceki haline birebir döndü.') },
      },
    },
  };
})();
