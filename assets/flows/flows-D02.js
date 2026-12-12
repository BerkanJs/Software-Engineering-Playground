/* Database Day 02 flows: how the database picks a plan, how to read it, read paths, joins, statistics,
 * and which query to fix first. Rendered by assets/flow.js ('board'). Texts { en, tr }. Numbers are illustrative. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const C = (id, label, tone) => ({ id, label, tone });
  const ms = (en, tr) => T(en, tr);

  // A small table of 12 rows standing for 1,000,000: tenant ids in arrival order (the table is not sorted).
  const TEN = [17, 42, 5, 91, 23, 58, 42, 17, 5, 91, 23, 42];
  const rowsOf = (prefix) => TEN.map((t, i) => C(`${prefix}${i}`, `t=${t}`));
  const visitTenant = (prefix, want, hit = 'good', miss = 'bad') => TEN.map((t, i) => ({ id: `${prefix}${i}`, tone: t === want ? hit : miss }));

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {}).D02 = {
    planner: {
      type: 'board',
      title: T('"Give me tenant 42\'s 20 newest documents": who decides how?', '"42 numaralı şirketin en yeni 20 dokümanını getir": nasıl getirileceğine kim karar veriyor?'),
      counters: [{ id: 'time', label: T('Query time', 'Sorgu süresi'), value: '—' }],
      groups: [
        { id: 'q', label: T('Your query (WHAT you want)', 'Senin sorgun (NE istediğin)'), row: 0, cells: [C('q1', T("tenant 42's 20 newest documents", "42'nin en yeni 20 dokümanı"))] },
        { id: 'plans', label: T('Planner: possible ways (HOW), with estimated cost', 'Planlayıcı: olası yollar (NASIL), tahmini maliyetle'), row: 1, cols: 1 },
        { id: 'pick', label: T('Chosen plan', 'Seçilen plan'), row: 2 },
      ],
      broken: {
        intro: T('There is no index on (tenant_id, created_at).', '(tenant_id, created_at) üzerinde index yok.'),
        steps: [
          { add: [{ group: 'plans', id: 'p1', label: T('read the whole table, keep 42, sort by date · cost ≈ 25,000', 'bütün tabloyu oku, 42\'yi ayıkla, tarihe göre sırala · maliyet ≈ 25.000') }], visit: ['p1'],
            note: T('The planner lists the ways it could answer. With no index there is only one: read every row, keep tenant 42\'s, sort them, take 20.', 'Planlayıcı cevabı bulmanın olası yollarını listeliyor. Index olmadığı için tek yol var: her satırı oku, 42\'ninkileri ayıkla, sırala, 20 tanesini al.') },
          { add: [{ group: 'pick', id: 'c1', label: T('read the whole table', 'bütün tabloyu oku'), tone: 'bad' }], counters: { time: ms('182 ms', '182 ms') },
            note: T('It has no choice, so this plan runs. On 1 million rows it takes 182 ms, and it grows as the table grows.', 'Başka seçeneği yok, bu plan çalışıyor. 1 milyon satırda 182 ms sürüyor ve tablo büyüdükçe artıyor.') },
        ],
        result: { tone: 'bad', text: T('Result: the same SQL text, but the only possible way is the slow one.', 'Sonuç: SQL metni aynı, ama mümkün olan tek yol yavaş olan.') },
      },
      fixed: {
        intro: T('An index on (tenant_id, created_at) exists.', '(tenant_id, created_at) üzerinde bir index var.'),
        steps: [
          { add: [{ group: 'plans', id: 'p1', label: T('read the whole table, keep 42, sort by date · cost ≈ 25,000', 'bütün tabloyu oku, 42\'yi ayıkla, tarihe göre sırala · maliyet ≈ 25.000') }, { group: 'plans', id: 'p2', label: T('jump into the index at 42, read 20 entries · cost ≈ 80', 'index\'te 42\'ye atla, 20 kayıt oku · maliyet ≈ 80') }],
            note: T('Now there are two ways. For each one the planner estimates a "cost": a made-up unit of work (pages to read, rows to process). Lower is cheaper.', 'Artık iki yol var. Planlayıcı her biri için bir "maliyet" tahmin ediyor: uydurma bir iş birimi (okunacak sayfa, işlenecek satır). Küçük olan daha ucuz.') },
          { visit: [{ id: 'p1', tone: 'bad' }, { id: 'p2', tone: 'good' }],
            note: T('It compares the estimates: 25,000 against 80. The index way wins by far.', 'Tahminleri karşılaştırıyor: 25.000\'e karşı 80. Index yolu açık ara kazanıyor.') },
          { add: [{ group: 'pick', id: 'c1', label: T('read 20 entries from the index', 'index\'ten 20 kayıt oku'), tone: 'good' }], counters: { time: ms('0.1 ms', '0,1 ms') },
            note: T('That plan runs: 0.1 ms. You wrote the same SQL; the database picked a different route.', 'Bu plan çalışıyor: 0,1 ms. Sen aynı SQL\'i yazdın; veritabanı farklı bir yol seçti.') },
        ],
        result: { tone: 'good', text: T('Result: 1,800 times faster with the same query text. The planner chooses; an index gives it a better choice.', 'Sonuç: aynı sorgu metniyle 1.800 kat hızlı. Seçimi planlayıcı yapar; index ona daha iyi bir seçenek verir.') },
      },
    },

    explain: {
      type: 'board',
      title: T('Reading an EXPLAIN ANALYZE output from the bottom up', 'Bir EXPLAIN ANALYZE çıktısını aşağıdan yukarı okumak'),
      counters: [{ id: 'read', label: T('Rows read', 'Okunan satır') }, { id: 'time', label: T('Time', 'Süre'), value: '0 ms' }],
      broken: {
        intro: T('Plan without an index: Limit ← Sort ← Seq Scan. Each box is one line of the EXPLAIN output; rows flow upwards.', 'Index yokken plan: Limit ← Sort ← Seq Scan. Her kutu EXPLAIN çıktısının bir satırı; satırlar aşağıdan yukarı akar.'),
        groups: [
          { id: 'limit', label: T('Limit: hand over the first 20', 'Limit: ilk 20\'yi ver'), row: 0, cols: 2 },
          { id: 'sort', label: T('Sort: order by created_at', 'Sort: created_at\'e göre sırala'), row: 1, cols: 3 },
          { id: 'scan', label: T('Seq Scan on documents: read every row', 'Seq Scan on documents: her satırı oku'), row: 2, cols: 6, cells: rowsOf('r') },
        ],
        links: [{ from: 'scan', to: 'sort' }, { from: 'sort', to: 'limit' }],
        steps: [
          { visit: visitTenant('r', 42), counters: { read: 1000000, time: T('150 ms', '150 ms') }, state: { scan: { text: T('Rows Removed by Filter: 990,000', 'Rows Removed by Filter: 990.000'), tone: 'bad' } },
            note: T('Start at the bottom, the deepest line. Seq Scan reads all rows (12 here stand for 1,000,000). Tenant 42\'s rows are kept (green); the rest are thrown away (red). EXPLAIN reports those as "Rows Removed by Filter".', 'En alttan, en içerideki satırdan başla. Seq Scan bütün satırları okuyor (burada 12 satır 1.000.000\'u temsil ediyor). 42\'nin satırları tutuluyor (yeşil), kalanı atılıyor (kırmızı). EXPLAIN atılanları "Rows Removed by Filter" diye yazar.') },
          { add: [{ group: 'sort', id: 's1', label: '42 · 12.08', tone: 'new' }, { group: 'sort', id: 's2', label: '42 · 12.05', tone: 'new' }, { group: 'sort', id: 's3', label: '42 · 11.30', tone: 'new' }], counters: { time: T('180 ms', '180 ms') }, state: { sort: T('10,000 rows in, sorted', '10.000 satır geldi, sıralandı') },
            note: T('The 10,000 kept rows go one level up to Sort. Sort must have all of them before it can say which is newest.', 'Tutulan 10.000 satır bir üst seviyeye, Sort\'a çıkıyor. Sort, hangisinin en yeni olduğunu söyleyebilmek için hepsini toplamak zorunda.') },
          { add: [{ group: 'limit', id: 'l1', label: T('20 rows', '20 satır'), tone: 'good' }], counters: { time: T('182 ms', '182 ms') },
            note: T('Limit, the top line, takes the first 20 and the query is done.', 'En üst satır Limit, ilk 20 tanesini alıyor ve sorgu bitiyor.') },
        ],
        result: { tone: 'bad', text: T('Result: 1,000,000 rows read to return 20. The plan shows exactly where the time went: the bottom line.', 'Sonuç: 20 satır döndürmek için 1.000.000 satır okundu. Plan zamanın nereye gittiğini tam olarak gösteriyor: en alt satır.') },
      },
      fixed: {
        intro: T('Plan with an index on (tenant_id, created_at): Limit ← Index Scan Backward. No Sort line.', '(tenant_id, created_at) index\'i varken plan: Limit ← Index Scan Backward. Sort satırı yok.'),
        groups: [
          { id: 'limit', label: T('Limit: hand over the first 20', 'Limit: ilk 20\'yi ver'), row: 0, cols: 2 },
          { id: 'idx', label: T('Index Scan Backward: the index is already sorted', 'Index Scan Backward: index zaten sıralı'), row: 1, cols: 6,
            cells: [C('i0', '41 · 12.09'), C('i1', '42 · 11.02'), C('i2', '42 · 11.30'), C('i3', '42 · 12.05'), C('i4', '42 · 12.08'), C('i5', '43 · 10.10')] },
        ],
        links: [{ from: 'idx', to: 'limit' }],
        steps: [
          { visit: [{ id: 'i4', tone: 'good' }, { id: 'i3', tone: 'good' }, { id: 'i2', tone: 'good' }], counters: { read: 20, time: T('0.1 ms', '0,1 ms') },
            note: T('The index keeps entries sorted by tenant, then by date. The database jumps straight to the end of tenant 42\'s part and reads backwards (newest first). It stops after 20.', 'Index kayıtları önce şirkete, sonra tarihe göre sıralı tutuyor. Veritabanı doğrudan 42\'nin bölümünün sonuna atlıyor ve geriye doğru (en yeniden başlayarak) okuyor. 20 tanede duruyor.') },
          { add: [{ group: 'limit', id: 'l1', label: T('20 rows', '20 satır'), tone: 'good' }],
            note: T('The rows already come in date order, so the Sort line is simply gone from the plan.', 'Satırlar zaten tarih sırasıyla geliyor, bu yüzden Sort satırı plandan tamamen kalkıyor.') },
        ],
        result: { tone: 'good', text: T('Result: 20 rows read, 0.1 ms. Comparing the two plans shows WHY it got faster, not just that it did.', 'Sonuç: 20 satır okundu, 0,1 ms. İki planı karşılaştırmak hızlanmanın sadece olduğunu değil, NEDEN olduğunu gösteriyor.') },
      },
    },

    scan: {
      type: 'board',
      title: T('WHERE tenant_id = 42 on a table where 42 is rare', 'WHERE tenant_id = 42; 42\'nin az olduğu bir tabloda'),
      counters: [{ id: 'pages', label: T('Table pages read', 'Okunan tablo sayfası') }, { id: 'rows', label: T('Table rows looked at', 'Bakılan tablo satırı') }],
      broken: {
        intro: T('Seq Scan: no index, so read the table from the first page to the last.', 'Seq Scan: index yok, tabloyu ilk sayfadan son sayfaya kadar oku.'),
        groups: [
          { id: 'p1', label: T('Page 1', 'Sayfa 1'), row: 0, cols: 2, cells: [C('a0', 't=17'), C('a1', 't=42'), C('a2', 't=5'), C('a3', 't=91')] },
          { id: 'p2', label: T('Page 2', 'Sayfa 2'), row: 0, cols: 2, cells: [C('a4', 't=23'), C('a5', 't=58'), C('a6', 't=17'), C('a7', 't=91')] },
          { id: 'p3', label: T('Page 3', 'Sayfa 3'), row: 0, cols: 2, cells: [C('a8', 't=5'), C('a9', 't=23'), C('a10', 't=42'), C('a11', 't=58')] },
        ],
        steps: [
          { visit: ['a0', { id: 'a1', tone: 'good' }, 'a2', 'a3'], counters: { pages: 1, rows: 4 }, note: T('Page 1: four rows looked at, one of them is 42.', 'Sayfa 1: dört satıra bakıldı, biri 42.') },
          { visit: ['a4', 'a5', 'a6', 'a7'], counters: { pages: 2, rows: 8 }, note: T('Page 2: four more, none of them is 42. Still read, because nobody knows that in advance.', 'Sayfa 2: dört satır daha, hiçbiri 42 değil. Yine de okundu, çünkü bunu önceden bilen yok.') },
          { visit: ['a8', 'a9', { id: 'a10', tone: 'good' }, 'a11'], counters: { pages: 3, rows: 12 }, note: T('Page 3: the second 42. The scan cannot stop here either: there might be another 42 on a later page.', 'Sayfa 3: ikinci 42. Tarama burada da duramıyor: sonraki bir sayfada başka 42 olabilir.') },
        ],
        result: { tone: 'bad', text: T('Result: 12 rows looked at for 2 results. With 1,000,000 rows it is 1,000,000 for 10,000, and it grows with the table.', 'Sonuç: 2 sonuç için 12 satıra bakıldı. 1.000.000 satırda 10.000 sonuç için 1.000.000 satır, ve tablo büyüdükçe artar.') },
      },
      fixed: {
        intro: T('Index Scan: an index on tenant_id keeps every value in order, each with the row\'s address.', 'Index Scan: tenant_id üzerindeki index her değeri sıralı tutar, yanında da satırın adresi vardır.'),
        groups: [
          { id: 'idx', label: T('Index on tenant_id (sorted)', 'tenant_id index\'i (sıralı)'), row: 0, cols: 6, cells: [C('x0', '5'), C('x1', '5'), C('x2', '17'), C('x3', '17'), C('x4', '23'), C('x5', '23'), C('x6', '42 → p1'), C('x7', '42 → p3'), C('x8', '58'), C('x9', '58'), C('x10', '91'), C('x11', '91')] },
          { id: 'p1', label: T('Page 1', 'Sayfa 1'), row: 1, cols: 2, cells: [C('a0', 't=17'), C('a1', 't=42'), C('a2', 't=5'), C('a3', 't=91')] },
          { id: 'p2', label: T('Page 2', 'Sayfa 2'), row: 1, cols: 2, cells: [C('a4', 't=23'), C('a5', 't=58'), C('a6', 't=17'), C('a7', 't=91')] },
          { id: 'p3', label: T('Page 3', 'Sayfa 3'), row: 1, cols: 2, cells: [C('a8', 't=5'), C('a9', 't=23'), C('a10', 't=42'), C('a11', 't=58')] },
        ],
        steps: [
          { visit: [{ id: 'x6', tone: 'good' }, { id: 'x7', tone: 'good' }],
            note: T('Because the index is sorted, all the 42s sit next to each other. The database jumps right to them, like opening a phone book at the right letter. (The index is small and usually already in memory.)', 'Index sıralı olduğu için bütün 42\'ler yan yana duruyor. Veritabanı doğrudan onlara atlıyor; telefon rehberini doğru harften açmak gibi. (Index küçüktür ve çoğu zaman zaten bellektedir.)') },
          { link: [{ from: 'x6', to: 'a1', tone: 'good' }, { from: 'x7', to: 'a10', tone: 'good' }], visit: [{ id: 'a1', tone: 'good' }, { id: 'a10', tone: 'good' }], counters: { pages: 2, rows: 2 },
            note: T('Each index entry holds the row\'s address, so the database opens exactly those two pages. Page 2 is never touched.', 'Her index kaydı satırın adresini tutuyor, bu yüzden veritabanı sadece o iki sayfayı açıyor. Sayfa 2\'ye hiç dokunulmuyor.') },
        ],
        result: { tone: 'good', text: T('Result: only the matching rows are looked at. With 1,000,000 rows it is still only the 42s.', 'Sonuç: sadece eşleşen satırlara bakıldı. 1.000.000 satırda da sadece 42\'lere bakılır.') },
      },
    },

    half: {
      type: 'board',
      title: T('WHERE status = \'active\' when HALF of the table is active', 'WHERE status = \'active\'; tablonun YARISI active iken'),
      counters: [{ id: 'reads', label: T('Page reads from disk', 'Diskten sayfa okuma') }],
      broken: {
        intro: T('Index Scan: go through the index and visit each row\'s page, one by one.', 'Index Scan: index\'i sırayla gez, her satırın sayfasına tek tek git.'),
        groups: [
          { id: 'idx', label: T('Index on status: 8 "active" entries', 'status index\'i: 8 "active" kayıt'), row: 0, cols: 8, cells: ['p3', 'p1', 'p4', 'p2', 'p1', 'p3', 'p2', 'p4'].map((p, i) => C(`e${i}`, `→ ${p}`)) },
          { id: 'p1', label: T('Page 1', 'Sayfa 1'), row: 1, cols: 2, cells: [C('a0', 'active'), C('a1', 'closed'), C('a2', 'active'), C('a3', 'closed')] },
          { id: 'p2', label: T('Page 2', 'Sayfa 2'), row: 1, cols: 2, cells: [C('a4', 'closed'), C('a5', 'active'), C('a6', 'active'), C('a7', 'closed')] },
          { id: 'p3', label: T('Page 3', 'Sayfa 3'), row: 1, cols: 2, cells: [C('a8', 'active'), C('a9', 'closed'), C('a10', 'closed'), C('a11', 'active')] },
          { id: 'p4', label: T('Page 4', 'Sayfa 4'), row: 1, cols: 2, cells: [C('a12', 'active'), C('a13', 'closed'), C('a14', 'active'), C('a15', 'closed')] },
        ],
        steps: [
          { visit: ['e0', 'p3', 'e1', 'p1', 'e2', 'p4', 'e3', 'p2'], counters: { reads: 4 },
            note: T('Entry 1 says page 3, entry 2 says page 1, entry 3 page 4… Every entry means a jump to a different place on the disk.', '1. kayıt sayfa 3 diyor, 2. kayıt sayfa 1, 3. kayıt sayfa 4… Her kayıt diskte başka bir yere atlamak demek.') },
          { visit: ['e4', 'p1', 'e5', 'p3', 'e6', 'p2', 'e7', 'p4'], counters: { reads: 8 }, state: { idx: { text: T('the same pages, read again', 'aynı sayfalar tekrar okundu'), tone: 'bad' } },
            note: T('The next four entries send it back to pages it has already been to. With half the table matching, the same pages are opened again and again, in random order.', 'Sonraki dört kayıt onu daha önce gittiği sayfalara geri gönderiyor. Tablonun yarısı eşleştiğinde aynı sayfalar rastgele sırayla tekrar tekrar açılıyor.') },
        ],
        result: { tone: 'bad', text: T('Result: 8 scattered page reads. On a real table: hundreds of thousands of random jumps.', 'Sonuç: 8 dağınık sayfa okuma. Gerçek bir tabloda: yüz binlerce rastgele atlama.') },
      },
      fixed: {
        intro: T('Seq Scan: read the four pages once, in order, and keep the active rows.', 'Seq Scan: dört sayfayı sırayla bir kez oku, active satırları tut.'),
        groups: [
          { id: 'p1', label: T('Page 1', 'Sayfa 1'), row: 0, cols: 2, cells: [C('a0', 'active'), C('a1', 'closed'), C('a2', 'active'), C('a3', 'closed')] },
          { id: 'p2', label: T('Page 2', 'Sayfa 2'), row: 0, cols: 2, cells: [C('a4', 'closed'), C('a5', 'active'), C('a6', 'active'), C('a7', 'closed')] },
          { id: 'p3', label: T('Page 3', 'Sayfa 3'), row: 0, cols: 2, cells: [C('a8', 'active'), C('a9', 'closed'), C('a10', 'closed'), C('a11', 'active')] },
          { id: 'p4', label: T('Page 4', 'Sayfa 4'), row: 0, cols: 2, cells: [C('a12', 'active'), C('a13', 'closed'), C('a14', 'active'), C('a15', 'closed')] },
        ],
        steps: [
          { visit: ['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'a11', 'a12', 'a13', 'a14', 'a15'].map((id, i) => ({ id, tone: [0, 2, 5, 6, 8, 11, 12, 14].includes(i) ? 'good' : 'seen' })), counters: { reads: 4 },
            note: T('Four pages, one after another, each read once. Reading neighbouring pages in order is much cheaper than jumping around.', 'Dört sayfa, art arda, her biri bir kez okunuyor. Komşu sayfaları sırayla okumak, oradan oraya atlamaktan çok daha ucuz.') },
        ],
        result: { tone: 'good', text: T('Result: 4 page reads instead of 8. When a query returns a big part of the table, the planner rightly ignores the index.', 'Sonuç: 8 yerine 4 sayfa okuma. Sorgu tablonun büyük bir kısmını döndürecekse planlayıcı index\'i haklı olarak kullanmaz.') },
      },
    },

    join: {
      type: 'board',
      title: T('Each document with its owner\'s name (users JOIN documents)', 'Her doküman, sahibinin adıyla (users JOIN documents)'),
      counters: [{ id: 'ops', label: T('Rows looked at', 'Bakılan satır') }],
      broken: {
        intro: T('Nested Loop with no index on documents.owner_id: for each user, scan all documents.', 'documents.owner_id üzerinde index yokken Nested Loop: her kullanıcı için bütün dokümanları tara.'),
        groups: [
          { id: 'users', label: 'users', row: 0, cols: 4, cells: [C('u1', T('1 Ayse', '1 Ayşe')), C('u2', '2 Can'), C('u3', '3 Ece'), C('u4', '4 Mert')] },
          { id: 'docs', label: T('documents (owner_id)', 'documents (owner_id)'), row: 1, cols: 8, cells: [3, 1, 4, 2, 1, 3, 2, 4].map((o, i) => C(`d${i}`, `owner=${o}`)) },
        ],
        steps: [1, 2, 3, 4].map((u, k) => ({
          visit: [{ id: `u${u}`, tone: 'new' }, ...[3, 1, 4, 2, 1, 3, 2, 4].map((o, i) => ({ id: `d${i}`, tone: o === u ? 'good' : 'seen' }))],
          counters: { ops: (k + 1) * 9 }, // 1 user + 8 documents per pass
          note: k === 0
            ? T('Take user 1 and walk through all 8 documents looking for owner=1. Two match.', '1 numaralı kullanıcıyı al, owner=1 arayarak 8 dokümanın hepsini gez. İkisi eşleşiyor.')
            : k === 3
              ? T('And once more for user 4. Every user means another full pass over the documents.', 'Ve 4 numaralı kullanıcı için bir kez daha. Her kullanıcı, dokümanların üzerinden bir tam tur daha demek.')
              : T(`User ${u}: the same 8 documents, walked again from the start.`, `${u} numaralı kullanıcı: aynı 8 doküman, baştan tekrar geziliyor.`),
        })),
        result: { tone: 'bad', text: T('Result: 4 users + 4 × 8 documents = 36 looks. With 10,000 users and 1,000,000 documents: 10 billion.', 'Sonuç: 4 kullanıcı + 4 × 8 doküman = 36 bakış. 10.000 kullanıcı ve 1.000.000 dokümanla: 10 milyar.') },
      },
      fixed: {
        intro: T('Hash Join: put the small table into a lookup table in memory, then read the big one once.', 'Hash Join: küçük tabloyu bellekte bir arama tablosuna koy, sonra büyük tabloyu bir kez oku.'),
        groups: [
          { id: 'users', label: 'users', row: 0, cols: 4, cells: [C('u1', T('1 Ayse', '1 Ayşe')), C('u2', '2 Can'), C('u3', '3 Ece'), C('u4', '4 Mert')] },
          { id: 'hash', label: T('Lookup table in memory (hash)', 'Bellekteki arama tablosu (hash)'), row: 0, cols: 4 },
          { id: 'docs', label: T('documents (owner_id)', 'documents (owner_id)'), row: 1, cols: 8, cells: [3, 1, 4, 2, 1, 3, 2, 4].map((o, i) => C(`d${i}`, `owner=${o}`)) },
        ],
        steps: [
          { visit: ['u1', 'u2', 'u3', 'u4'], add: [{ group: 'hash', id: 'h1', label: T('1→Ayse', '1→Ayşe'), tone: 'new' }, { group: 'hash', id: 'h2', label: '2→Can', tone: 'new' }, { group: 'hash', id: 'h3', label: '3→Ece', tone: 'new' }, { group: 'hash', id: 'h4', label: '4→Mert', tone: 'new' }], counters: { ops: 4 },
            note: T('Read the small table once and build a lookup table in memory: "owner 3 → Ece". Finding a name in it is one step, no searching.', 'Küçük tabloyu bir kez oku ve bellekte bir arama tablosu kur: "sahip 3 → Ece". Buradan bir adı bulmak tek adım, arama yok.') },
          { visit: [3, 1, 4, 2, 1, 3, 2, 4].map((o, i) => ({ id: `d${i}`, tone: 'good' })), counters: { ops: 12 },
            note: T('Now read the documents once. For each one, look its owner up in the memory table. Every document finds its name on the first try.', 'Şimdi dokümanları bir kez oku. Her biri için sahibini bellekteki tabloda bul. Her doküman adını ilk denemede buluyor.') },
        ],
        result: { tone: 'good', text: T('Result: 4 + 8 = 12 looks instead of 36. With real sizes: about 1 million instead of 10 billion.', 'Sonuç: 36 yerine 4 + 8 = 12 bakış. Gerçek boyutlarda: 10 milyar yerine yaklaşık 1 milyon.') },
      },
    },

    stats: {
      type: 'board',
      title: T('Last night an import added 5 million rows', 'Dün gece bir import 5 milyon satır ekledi'),
      counters: [{ id: 'time', label: T('Report query time', 'Rapor sorgusunun süresi'), value: '—' }],
      broken: {
        intro: T('Nobody refreshed the statistics after the import.', 'Import\'tan sonra kimse istatistikleri güncellemedi.'),
        groups: [
          { id: 'stats', label: T('Statistics: what the planner believes', 'İstatistik: planlayıcının bildiği'), row: 0, cells: [C('s1', T('imports: ~0 rows (empty)', 'imports: ~0 satır (boş)'))] },
          { id: 'real', label: T('The real table', 'Gerçek tablo'), row: 0, cells: [C('r1', T('imports: 5,000,000 rows', 'imports: 5.000.000 satır'))] },
          { id: 'plan', label: T('Chosen plan', 'Seçilen plan'), row: 1, cols: 1 },
        ],
        steps: [
          { visit: ['s1'], add: [{ group: 'plan', id: 'c1', label: T('estimate: 10 rows → Nested Loop (fine for 10 rows)', 'tahmin: 10 satır → Nested Loop (10 satır için iyi)'), tone: 'new' }],
            note: T('The planner does not count rows before every query; it looks at its statistics. They still say the table is empty, so it estimates 10 rows and picks a Nested Loop, perfect for 10 rows.', 'Planlayıcı her sorgudan önce satır saymaz; istatistiklerine bakar. İstatistikler hâlâ tablonun boş olduğunu söylüyor, bu yüzden 10 satır tahmin edip 10 satır için mükemmel olan Nested Loop\'u seçiyor.') },
          { visit: [{ id: 'r1', tone: 'bad' }], add: [{ group: 'plan', id: 'c2', label: T('reality: 5,000,000 rows → 5,000,000 inner lookups', 'gerçek: 5.000.000 satır → 5.000.000 iç arama'), tone: 'crash' }], counters: { time: T('3 min', '3 dk') },
            note: T('But the table really has 5 million rows. The inner loop runs 5 million times. In EXPLAIN ANALYZE you see it right away: rows=10 next to actual rows=5000000.', 'Ama tabloda gerçekte 5 milyon satır var. İç döngü 5 milyon kez dönüyor. EXPLAIN ANALYZE\'da bunu hemen görürsün: rows=10\'un yanında actual rows=5000000.') },
        ],
        result: { tone: 'crash', text: T('Result: a 3-minute report. The query and the indexes are fine; the planner\'s information is wrong.', 'Sonuç: 3 dakikalık bir rapor. Sorgu da index\'ler de sağlam; planlayıcının bilgisi yanlış.') },
      },
      fixed: {
        intro: T('The import script ends with ANALYZE imports;', 'Import script\'i ANALYZE imports; ile bitiyor.'),
        groups: [
          { id: 'stats', label: T('Statistics: what the planner believes', 'İstatistik: planlayıcının bildiği'), row: 0, cells: [C('s1', T('imports: ~0 rows (empty)', 'imports: ~0 satır (boş)'))] },
          { id: 'real', label: T('The real table', 'Gerçek tablo'), row: 0, cells: [C('r1', T('imports: 5,000,000 rows', 'imports: 5.000.000 satır'))] },
          { id: 'plan', label: T('Chosen plan', 'Seçilen plan'), row: 1, cols: 1 },
        ],
        steps: [
          { visit: ['r1'], set: { s1: { label: T('imports: ~5,000,000 rows', 'imports: ~5.000.000 satır'), tone: 'good' } },
            note: T('ANALYZE reads a random sample of the table (about 30,000 rows) and updates the summary: row count, common values, how values are spread.', 'ANALYZE tablodan rastgele bir örnek okuyor (yaklaşık 30.000 satır) ve özeti güncelliyor: satır sayısı, sık görülen değerler, değerlerin dağılımı.') },
          { add: [{ group: 'plan', id: 'c1', label: T('estimate: 5,000,000 rows → Hash Join', 'tahmin: 5.000.000 satır → Hash Join'), tone: 'good' }], counters: { time: T('4 s', '4 sn') },
            note: T('With the right numbers the planner picks a Hash Join, which reads each side once.', 'Doğru sayılarla planlayıcı her tarafı bir kez okuyan Hash Join\'i seçiyor.') },
        ],
        result: { tone: 'good', text: T('Result: 4 seconds instead of 3 minutes, without changing a single line of the query.', 'Sonuç: sorgunun tek satırı değişmeden, 3 dakika yerine 4 saniye.') },
      },
    },

    top: {
      type: 'board',
      title: T('Which query should we speed up first?', 'Önce hangi sorguyu hızlandırmalıyız?'),
      counters: [{ id: 'busy', label: T('Database busy time per hour', 'Veritabanının saatlik meşguliyeti'), value: 14459, unit: T('s', 'sn') }],
      groups: [
        { id: 'pgss', label: T('pg_stat_statements, last hour', 'pg_stat_statements, son 1 saat'), row: 0, cols: 1,
          cells: [
            C('q1', T('monthly report · 1 call · 5 s each · total 5 s', 'aylık rapor · 1 kez · tanesi 5 sn · toplam 5 sn')),
            C('q2', T('document list · 720,000 calls · 20 ms each · total 14,400 s', 'doküman listesi · 720.000 kez · tanesi 20 ms · toplam 14.400 sn')),
            C('q3', T('login · 18,000 calls · 3 ms each · total 54 s', 'giriş · 18.000 kez · tanesi 3 ms · toplam 54 sn')),
          ] },
      ],
      broken: {
        intro: T('Pick the query that is slowest per call.', 'Tek seferde en yavaş olan sorguyu seç.'),
        steps: [
          { visit: [{ id: 'q1', tone: 'bad' }], note: T('The monthly report takes 5 seconds, by far the slowest single call. Everyone notices it, so the team spends a week on it.', 'Aylık rapor 5 saniye sürüyor; tek seferde açık ara en yavaşı. Herkes onu fark ediyor, ekip bir haftasını ona harcıyor.') },
          { set: { q1: { label: T('monthly report · 1 call · 0.5 s each · total 0.5 s', 'aylık rapor · 1 kez · tanesi 0,5 sn · toplam 0,5 sn'), tone: 'good' } }, counters: { busy: 14455 },
            note: T('It becomes 10 times faster. But it runs once an hour, so the database is busy for 14,455 seconds instead of 14,459.', '10 kat hızlanıyor. Ama saatte bir kez çalışıyor; veritabanı 14.459 yerine 14.455 saniye meşgul.') },
        ],
        result: { tone: 'bad', text: T('Result: a week of work, 0.03% less load. Users feel nothing.', 'Sonuç: bir haftalık iş, %0,03 daha az yük. Kullanıcılar hiçbir şey hissetmiyor.') },
      },
      fixed: {
        intro: T('Sort by total time: calls × time per call.', 'Toplam süreye göre sırala: çağrı sayısı × tanesinin süresi.'),
        steps: [
          { visit: [{ id: 'q1', tone: 'seen' }, { id: 'q2', tone: 'bad' }, { id: 'q3', tone: 'seen' }], note: T('The document list takes only 20 ms, so nobody calls it slow. But it runs 200 times a second: 720,000 × 20 ms = 14,400 seconds of database time an hour.', 'Doküman listesi sadece 20 ms sürüyor, kimse ona yavaş demiyor. Ama saniyede 200 kez çalışıyor: 720.000 × 20 ms = saatte 14.400 saniye veritabanı zamanı.') },
          { set: { q2: { label: T('document list · 720,000 calls · 1 ms each · total 720 s', 'doküman listesi · 720.000 kez · tanesi 1 ms · toplam 720 sn'), tone: 'good' } }, counters: { busy: 779 },
            note: T('One right index turns 20 ms into 1 ms. Busy time drops from 14,459 to 779 seconds an hour.', 'Doğru bir index 20 ms\'yi 1 ms\'ye indiriyor. Meşguliyet saatte 14.459 saniyeden 779 saniyeye düşüyor.') },
        ],
        result: { tone: 'good', text: T('Result: 95% less load from one small change. Measure the total, not the slowest single call.', 'Sonuç: tek küçük değişiklikle %95 daha az yük. En yavaş tek çağrıya değil, toplama bak.') },
      },
    },
  };
})();
