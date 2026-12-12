/* Database Day 03 flows: B-tree search, page splits, column order, covering / partial indexes,
 * foreign-key indexes and the write cost of indexes. Rendered by assets/flow.js ('board'). Texts { en, tr }. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const C = (id, label, tone) => ({ id, label, tone });

  const HEAP = [48, 5, 70, 22, 63, 15, 81, 35, 10, 55, 28, 40];
  const OWNERS = [5, 9, 5, 9, 9, 5, 9, 5, 5, 9, 9, 5];

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {}).D03 = {
    btree: {
      type: 'board',
      title: T('Find the row whose value is 63', 'Değeri 63 olan satırı bul'),
      broken: {
        intro: T('No index: the rows sit in the table in the order they arrived.', 'Index yok: satırlar tabloda geldikleri sırayla duruyor.'),
        counters: [{ id: 'n', label: T('Values looked at', 'Bakılan değer') }],
        groups: [{ id: 'heap', label: T('Table (unsorted)', 'Tablo (sırasız)'), row: 0, cols: 6, cells: HEAP.map((v, i) => C(`h${i}`, String(v))) }],
        steps: [
          { visit: HEAP.map((v, i) => ({ id: `h${i}`, tone: v === 63 ? 'good' : 'seen' })), counters: { n: 12 },
            note: T('63 is the fifth value, but the database cannot stop there: nothing says there is only one 63. It has to look at every value to the end.', '63 beşinci değer, ama veritabanı orada duramıyor: tek bir 63 olduğunu söyleyen hiçbir şey yok. Sonuna kadar her değere bakmak zorunda.') },
        ],
        result: { tone: 'bad', text: T('Result: 12 of 12 values looked at. With 1,000,000 rows: 1,000,000.', 'Sonuç: 12 değerin 12\'sine bakıldı. 1.000.000 satırda: 1.000.000.') },
      },
      fixed: {
        intro: T('A B-tree index: the same values, sorted and arranged as a tree of pages.', 'B-tree index: aynı değerler, sıralanmış ve sayfalardan oluşan bir ağaç halinde dizilmiş.'),
        counters: [{ id: 'p', label: T('Pages read', 'Okunan sayfa') }],
        groups: [
          { id: 'root', label: T('Root page', 'Kök sayfa'), row: 0, cells: [C('k40', '40')] },
          { id: 'ia', label: T('Branch A', 'Dal A'), row: 1, cells: [C('k15', '15'), C('k28', '28')] },
          { id: 'ib', label: T('Branch B', 'Dal B'), row: 1, cells: [C('k55', '55'), C('k70', '70')] },
          { id: 'l1', label: T('Leaf 1', 'Yaprak 1'), row: 2, cells: [C('v5', '5'), C('v10', '10')] },
          { id: 'l2', label: T('Leaf 2', 'Yaprak 2'), row: 2, cells: [C('v15', '15'), C('v22', '22')] },
          { id: 'l3', label: T('Leaf 3', 'Yaprak 3'), row: 2, cells: [C('v28', '28'), C('v35', '35')] },
          { id: 'l4', label: T('Leaf 4', 'Yaprak 4'), row: 2, cells: [C('v40', '40'), C('v48', '48')] },
          { id: 'l5', label: T('Leaf 5', 'Yaprak 5'), row: 2, cells: [C('v55', '55'), C('v63', '63')] },
          { id: 'l6', label: T('Leaf 6', 'Yaprak 6'), row: 2, cells: [C('v70', '70'), C('v81', '81')] },
        ],
        links: [
          { from: 'root', to: 'ia' }, { from: 'root', to: 'ib' },
          { from: 'ia', to: 'l1' }, { from: 'ia', to: 'l2' }, { from: 'ia', to: 'l3' },
          { from: 'ib', to: 'l4' }, { from: 'ib', to: 'l5' }, { from: 'ib', to: 'l6' },
        ],
        steps: [
          { visit: ['k40'], link: [{ from: 'root', to: 'ib', tone: 'good', label: '63 ≥ 40' }], counters: { p: 1 },
            note: T('Start at the root. It holds one signpost: 40. Smaller values live on the left, 40 and above on the right. 63 is bigger, so go right. Half of the tree is ruled out in one look.', 'Kökten başla. Kökte tek bir tabela var: 40. Küçük değerler solda, 40 ve büyükleri sağda. 63 daha büyük, sağa git. Tek bakışta ağacın yarısı elendi.') },
          { visit: ['k55', 'k70'], link: [{ from: 'ib', to: 'l5', tone: 'good', label: '55 ≤ 63 < 70' }], counters: { p: 2 },
            note: T('Branch B has two signposts, 55 and 70. 63 is between them, so take the middle path to leaf 5.', 'Dal B\'de iki tabela var: 55 ve 70. 63 ikisinin arasında, bu yüzden ortadaki yoldan yaprak 5\'e in.') },
          { visit: ['v55', { id: 'v63', tone: 'good' }], counters: { p: 3 },
            note: T('Leaf 5 holds 55 and 63, each with the address of its row in the table. Found after reading 3 pages.', 'Yaprak 5\'te 55 ve 63 var; her birinin yanında satırın tablodaki adresi duruyor. 3 sayfa okuyarak bulundu.') },
        ],
        result: { tone: 'good', text: T('Result: 3 pages. A real page holds hundreds of signposts, so even 1,000,000 rows need only 3 or 4 levels.', 'Sonuç: 3 sayfa. Gerçek bir sayfa yüzlerce tabela tutar; bu yüzden 1.000.000 satır için bile 3-4 seviye yeter.') },
      },
    },

    split: {
      type: 'board',
      title: T('Inserting new rows into a table sorted by its primary key', 'Primary key\'e göre sıralı bir tabloya yeni satır eklemek'),
      counters: [{ id: 'splits', label: T('Page splits', 'Sayfa bölünmesi') }, { id: 'moved', label: T('Rows moved', 'Taşınan satır') }],
      broken: {
        intro: T('The primary key is a random UUID (shown by its first letters). Every page is full.', 'Primary key rastgele bir UUID (ilk harfleriyle gösteriliyor). Bütün sayfalar dolu.'),
        groups: [
          { id: 'P1', label: T('Page 1', 'Sayfa 1'), row: 0, cols: 4, cells: [C('a0', 'a3'), C('a1', 'b7'), C('a2', 'c2'), C('a3', 'd9')] },
          { id: 'P2', label: T('Page 2', 'Sayfa 2'), row: 0, cols: 4, cells: [C('b0', 'k1'), C('b1', 'm4'), C('b2', 'n8'), C('b3', 'p0')] },
          { id: 'P3', label: T('Page 3', 'Sayfa 3'), row: 0, cols: 4, cells: [C('c0', 't4'), C('c1', 'u2'), C('c2', 'w6'), C('c3', 'y1')] },
          { id: 'N1', label: T('New page (end of file)', 'Yeni sayfa (dosyanın sonu)'), row: 1, cols: 3 },
          { id: 'N2', label: T('New page (end of file)', 'Yeni sayfa (dosyanın sonu)'), row: 1, cols: 3 },
        ],
        steps: [
          { visit: [{ id: 'P2', tone: 'bad' }], state: { P2: { text: T('full', 'dolu'), tone: 'bad' } },
            note: T('A new row arrives with id n2. In sorted order it belongs between m4 and n8, in the middle of page 2. But page 2 is full.', 'id\'si n2 olan yeni bir satır geliyor. Sıralamada m4 ile n8 arasına, sayfa 2\'nin ortasına ait. Ama sayfa 2 dolu.') },
          { add: [{ group: 'N1', id: 'n0', label: 'n8', tone: 'new' }, { group: 'N1', id: 'n1', label: 'p0', tone: 'new' }], set: { b2: { label: 'n2', tone: 'new' }, b3: { label: '·', tone: 'free' }, P2: { tone: 'plain' } }, state: { P2: '' }, counters: { splits: 1, moved: 2 },
            note: T('The database splits page 2: half of its rows move to a brand-new page at the end of the file, then n2 fits in. Two pages are now half empty, and page 2\'s neighbour in sorted order lives far away on disk.', 'Veritabanı sayfa 2\'yi bölüyor: satırlarının yarısı dosyanın sonundaki yepyeni bir sayfaya taşınıyor, sonra n2 yerleşiyor. Artık iki sayfa yarı boş, ve sayfa 2\'nin sıradaki komşusu diskte çok uzakta.') },
          { visit: [{ id: 'P1', tone: 'bad' }], add: [{ group: 'N2', id: 'm0', label: 'c2', tone: 'new' }, { group: 'N2', id: 'm1', label: 'c5', tone: 'new' }, { group: 'N2', id: 'm2', label: 'd9', tone: 'new' }], set: { a2: { label: '·', tone: 'free' }, a3: { label: '·', tone: 'free' }, P1: { tone: 'plain' } }, counters: { splits: 2, moved: 4 },
            note: T('The next id is c5: it belongs in the middle of page 1, also full. Another split, two more rows moved. Random ids land anywhere, so this keeps happening.', 'Sıradaki id c5: sayfa 1\'in ortasına ait, o da dolu. Yine bölünme, iki satır daha taşındı. Rastgele id\'ler her yere düşer, bu yüzden bu sürekli olur.') },
        ],
        result: { tone: 'bad', text: T('Result: 2 inserts caused 2 splits and moved 4 rows. Pages end up half empty and out of order; writes get slower.', 'Sonuç: 2 ekleme 2 bölünmeye ve 4 satırın taşınmasına yol açtı. Sayfalar yarı boş ve dağınık kalıyor; yazmalar yavaşlıyor.') },
      },
      fixed: {
        intro: T('The primary key grows: 1, 2, 3… (or a time-ordered UUIDv7). New rows always belong at the end.', 'Primary key artarak gidiyor: 1, 2, 3… (ya da zamana göre sıralı UUIDv7). Yeni satır her zaman sona aittir.'),
        groups: [
          { id: 'P1', label: T('Page 1', 'Sayfa 1'), row: 0, cols: 4, cells: [1, 2, 3, 4].map((n) => C(`a${n}`, String(n))) },
          { id: 'P2', label: T('Page 2', 'Sayfa 2'), row: 0, cols: 4, cells: [5, 6, 7, 8].map((n) => C(`b${n}`, String(n))) },
          { id: 'P3', label: T('Page 3', 'Sayfa 3'), row: 0, cols: 4, cells: [C('c9', '9'), C('c10', '10'), C('c11', '·', 'free'), C('c12', '·', 'free')] },
          { id: 'N1', label: T('New page (end of file)', 'Yeni sayfa (dosyanın sonu)'), row: 1, cols: 3 },
        ],
        steps: [
          { visit: ['P3'], set: { c11: { label: '11', tone: 'new' } }, note: T('id 11 arrives. It belongs after 10: the free slot at the end of the last page.', 'id 11 geliyor. 10\'dan sonraya ait: son sayfanın sonundaki boş yer.') },
          { visit: ['P3'], set: { c12: { label: '12', tone: 'new' } }, note: T('id 12: the next free slot. Nothing moves.', 'id 12: bir sonraki boş yer. Hiçbir şey yer değiştirmiyor.') },
          { add: [{ group: 'N1', id: 'n13', label: '13', tone: 'new' }], note: T('id 13: the last page is full, so a new page is simply started after it. No rows are moved and every older page stays full.', 'id 13: son sayfa dolu, bu yüzden arkasına yeni bir sayfa açılıyor. Hiçbir satır taşınmıyor, eski sayfaların hepsi dolu kalıyor.') },
        ],
        result: { tone: 'good', text: T('Result: 0 splits, 0 rows moved. Pages are full and in order.', 'Sonuç: 0 bölünme, 0 taşınan satır. Sayfalar dolu ve sıralı.') },
      },
    },

    order: {
      type: 'board',
      title: T('Tenant 42\'s newest documents, with two different column orders', '42\'nin en yeni dokümanları, iki farklı kolon sırasıyla'),
      counters: [{ id: 'n', label: T('Index entries looked at', 'Bakılan index kaydı') }],
      broken: {
        intro: T('Index on (created_at, tenant_id): sorted by date first; tenants are mixed together.', '(created_at, tenant_id) index\'i: önce tarihe göre sıralı, şirketler birbirine karışmış.'),
        groups: [{ id: 'idx', label: T('Index (created_at, tenant_id)', 'Index (created_at, tenant_id)'), row: 0, cols: 6,
          cells: [['12.01', 17], ['12.02', 42], ['12.03', 5], ['12.04', 91], ['12.05', 23], ['12.06', 42], ['12.07', 58], ['12.08', 17], ['12.09', 5], ['12.10', 42], ['12.11', 91], ['12.12', 23]].map(([d, t], i) => C(`e${i}`, `${d} · t${t}`)) }],
        steps: [
          { visit: [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((i) => ({ id: `e${i}`, tone: [9, 5, 1].includes(i) ? 'good' : 'bad' })), counters: { n: 11 },
            note: T('Start from the newest date and walk backwards, skipping every entry that is not tenant 42. Three results needed 11 looks; tenant 42\'s entries are scattered among all the others.', 'En yeni tarihten başlayıp geriye doğru yürü, 42 olmayan her kaydı atla. Üç sonuç için 11 kayda bakıldı; 42\'nin kayıtları diğerlerinin arasına dağılmış.') },
        ],
        result: { tone: 'bad', text: T('Result: if tenant 42 has 1% of the rows, 20 results cost about 2,000 looks. If its documents are old, almost the whole index.', 'Sonuç: 42 satırların %1\'ine sahipse, 20 sonuç yaklaşık 2.000 bakışa mal olur. Dokümanları eskiyse, neredeyse bütün index\'e.') },
      },
      fixed: {
        intro: T('Index on (tenant_id, created_at): sorted by tenant first, then by date inside each tenant.', '(tenant_id, created_at) index\'i: önce şirkete, her şirketin içinde de tarihe göre sıralı.'),
        groups: [{ id: 'idx', label: T('Index (tenant_id, created_at)', 'Index (tenant_id, created_at)'), row: 0, cols: 6,
          cells: [[5, '12.03'], [5, '12.09'], [17, '12.01'], [17, '12.08'], [23, '12.05'], [23, '12.12'], [42, '12.02'], [42, '12.06'], [42, '12.10'], [58, '12.07'], [91, '12.04'], [91, '12.11']].map(([t, d], i) => C(`e${i}`, `t${t} · ${d}`)) }],
        steps: [
          { visit: [{ id: 'e8', tone: 'good' }, { id: 'e7', tone: 'good' }, { id: 'e6', tone: 'good' }], counters: { n: 3 },
            note: T('All of tenant 42\'s entries sit together, already in date order. The tree takes the database straight to the end of that block; it reads 3 entries backwards and stops.', '42\'nin bütün kayıtları yan yana ve zaten tarih sırasında. Ağaç veritabanını doğrudan bu bloğun sonuna götürüyor; 3 kaydı geriye doğru okuyup duruyor.') },
        ],
        result: { tone: 'good', text: T('Result: 3 looks for 3 results, no matter how big the table gets. Rule: the column you test with "=" first, the one you sort or range on second.', 'Sonuç: tablo ne kadar büyürse büyüsün, 3 sonuç için 3 bakış. Kural: "=" ile aradığın kolon önce, sıraladığın ya da aralıkla aradığın kolon sonra.') },
      },
    },

    covering: {
      type: 'board',
      title: T('List screen: tenant 42\'s documents with their titles', 'Liste ekranı: 42\'nin dokümanları, başlıklarıyla'),
      counters: [{ id: 'trips', label: T('Trips to the table', 'Tabloya gidiş') }],
      broken: {
        intro: T('Index on (tenant_id, created_at). The title is not in it.', '(tenant_id, created_at) index\'i. Başlık içinde yok.'),
        groups: [
          { id: 'idx', label: T('Index (tenant_id, created_at)', 'Index (tenant_id, created_at)'), row: 0, cols: 4, cells: [C('e0', '42 · 12.10 → p3'), C('e1', '42 · 12.08 → p1'), C('e2', '42 · 12.05 → p4'), C('e3', '42 · 12.01 → p2')] },
          { id: 'heap', label: T('Table rows (on different pages)', 'Tablo satırları (farklı sayfalarda)'), row: 1, cols: 4, cells: [C('h1', T('p1 · Contract', 'p1 · Sözleşme')), C('h2', T('p2 · Report', 'p2 · Rapor')), C('h3', T('p3 · Invoice', 'p3 · Fatura')), C('h4', T('p4 · Offer', 'p4 · Teklif'))] },
        ],
        steps: [
          { visit: ['e0', 'e1', 'e2', 'e3'].map((id) => ({ id, tone: 'good' })), note: T('The index finds tenant 42\'s four documents in date order. But the screen also needs each title, and the index does not have it.', 'Index 42\'nin dört dokümanını tarih sırasıyla buluyor. Ama ekran her birinin başlığını da istiyor, ve index\'te başlık yok.') },
          { link: [{ from: 'e0', to: 'h3', tone: 'bad' }, { from: 'e1', to: 'h1', tone: 'bad' }, { from: 'e2', to: 'h4', tone: 'bad' }, { from: 'e3', to: 'h2', tone: 'bad' }], visit: ['h3', 'h1', 'h4', 'h2'], counters: { trips: 4 },
            note: T('So for every entry the database goes to the table, to a different page each time, just to read one title.', 'Bu yüzden veritabanı her kayıt için tabloya gidiyor, her seferinde başka bir sayfaya, sadece bir başlık okumak için.') },
        ],
        result: { tone: 'bad', text: T('Result: 4 extra trips. A page of 1,000 rows means 1,000 extra page reads.', 'Sonuç: 4 ekstra gidiş. 1.000 satırlık bir sayfa 1.000 ekstra sayfa okuması demek.') },
      },
      fixed: {
        intro: T('Index on (tenant_id, created_at) INCLUDE (title): the title travels inside the index as a passenger.', '(tenant_id, created_at) INCLUDE (title) index\'i: başlık index\'in içinde yolcu olarak taşınıyor.'),
        groups: [
          { id: 'idx', label: T('Index (tenant_id, created_at) INCLUDE (title)', 'Index (tenant_id, created_at) INCLUDE (title)'), row: 0, cols: 2, cells: [C('e0', T('42 · 12.10 · Invoice', '42 · 12.10 · Fatura')), C('e1', T('42 · 12.08 · Contract', '42 · 12.08 · Sözleşme')), C('e2', T('42 · 12.05 · Offer', '42 · 12.05 · Teklif')), C('e3', T('42 · 12.01 · Report', '42 · 12.01 · Rapor'))] },
          { id: 'heap', label: T('Table rows (on different pages)', 'Tablo satırları (farklı sayfalarda)'), row: 1, cols: 4, cells: [C('h1', T('p1 · Contract', 'p1 · Sözleşme')), C('h2', T('p2 · Report', 'p2 · Rapor')), C('h3', T('p3 · Invoice', 'p3 · Fatura')), C('h4', T('p4 · Offer', 'p4 · Teklif'))] },
        ],
        steps: [
          { visit: ['e0', 'e1', 'e2', 'e3'].map((id) => ({ id, tone: 'good' })), note: T('The same four entries are found, and each one already carries its title.', 'Aynı dört kayıt bulunuyor, ve her biri başlığını zaten yanında taşıyor.') },
          { state: { heap: { text: T('not touched', 'dokunulmadı'), tone: 'good' } }, note: T('The answer comes from the index alone. In the plan this shows up as "Index Only Scan".', 'Cevap sadece index\'ten geliyor. Planda bu "Index Only Scan" olarak görünür.') },
        ],
        result: { tone: 'good', text: T('Result: 0 trips to the table. Keep this for frequent queries that always ask for the same few columns.', 'Sonuç: tabloya 0 gidiş. Bunu, hep aynı birkaç kolonu isteyen sık sorgular için kullan.') },
      },
    },

    partial: {
      type: 'board',
      title: T('A jobs table: 10 million finished jobs, a handful waiting', 'Bir jobs tablosu: 10 milyon bitmiş iş, bir avuç bekleyen'),
      broken: {
        intro: T('A normal index on (status, created_at) holds every job, finished or not.', '(status, created_at) üzerindeki normal index, bitmiş bitmemiş her işi tutuyor.'),
        counters: [{ id: 'n', label: T('Entries in the index', 'Index\'teki kayıt'), value: 10000002 }, { id: 'size', label: T('Index size', 'Index boyutu'), value: '310 MB' }],
        groups: [{ id: 'idx', label: T('Index (status, created_at)', 'Index (status, created_at)'), row: 0, cols: 6,
          cells: [...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((d) => C(`d${d}`, `done · 11.${String(d).padStart(2, '0')}`)), C('p0', 'pending · 12.09'), C('p1', 'pending · 12.10')] }],
        steps: [
          { visit: [{ id: 'p0', tone: 'good' }], note: T('The worker asks for the oldest waiting job. The index finds it quickly, so reading is not the problem here.', 'Worker en eski bekleyen işi istiyor. Index onu hızlıca buluyor; yani sorun okumada değil.') },
          { remove: ['p0'], add: [{ group: 'idx', id: 'd11', label: 'done · 12.09', tone: 'new' }],
            note: T('The job finishes. Its entry moves to the "done" part of the index, and it stays there forever.', 'İş bitiyor. Kaydı index\'in "done" bölümüne geçiyor ve orada sonsuza kadar kalıyor.') },
          { add: [{ group: 'idx', id: 'p2', label: 'pending · 12.11', tone: 'new' }], counters: { n: 10000003 },
            note: T('A new job arrives and the index grows by one more. Nobody ever searches the 10 million "done" entries, yet they take memory, and every write and every cleanup has to deal with them.', 'Yeni bir iş geliyor ve index bir kayıt daha büyüyor. 10 milyon "done" kaydını kimse aramıyor; ama bellekte yer kaplıyorlar ve her yazma, her temizlik onlarla uğraşıyor.') },
        ],
        result: { tone: 'bad', text: T('Result: a 310 MB index that only ever grows, to find a handful of rows.', 'Sonuç: bir avuç satırı bulmak için sürekli büyüyen 310 MB\'lık bir index.') },
      },
      fixed: {
        intro: T('A partial index: CREATE INDEX ON jobs (created_at) WHERE status = \'pending\'.', 'Kısmi index: CREATE INDEX ON jobs (created_at) WHERE status = \'pending\'.'),
        counters: [{ id: 'n', label: T('Entries in the index', 'Index\'teki kayıt'), value: 2 }, { id: 'size', label: T('Index size', 'Index boyutu'), value: '16 KB' }],
        groups: [{ id: 'idx', label: T('Partial index: only waiting jobs', 'Kısmi index: sadece bekleyen işler'), row: 0, cols: 3, cells: [C('p0', 'pending · 12.09'), C('p1', 'pending · 12.10')] }],
        steps: [
          { visit: [{ id: 'p0', tone: 'good' }], note: T('The worker asks for the oldest waiting job: the index only has waiting jobs, so it is the first entry.', 'Worker en eski bekleyen işi istiyor: index\'te sadece bekleyen işler var, ilk kayıt o.') },
          { remove: ['p0'], counters: { n: 1 }, note: T('The job finishes. It no longer matches WHERE status = \'pending\', so it simply leaves the index.', 'İş bitiyor. Artık WHERE status = \'pending\' koşuluna uymuyor, bu yüzden index\'ten çıkıyor.') },
          { add: [{ group: 'idx', id: 'p2', label: 'pending · 12.11', tone: 'new' }], counters: { n: 2 }, note: T('A new job arrives and joins. The index stays as small as the queue itself.', 'Yeni iş geliyor ve index\'e giriyor. Index, kuyruğun kendisi kadar küçük kalıyor.') },
        ],
        result: { tone: 'good', text: T('Result: 2 entries and 16 KB instead of 10 million and 310 MB, for exactly the same query.', 'Sonuç: tamamen aynı sorgu için 10 milyon kayıt ve 310 MB yerine 2 kayıt ve 16 KB.') },
      },
    },

    fk: {
      type: 'board',
      title: T('DELETE FROM users WHERE id = 7', 'DELETE FROM users WHERE id = 7'),
      counters: [{ id: 'n', label: T('Document rows looked at', 'Bakılan doküman satırı') }, { id: 't', label: T('Time', 'Süre'), value: '—' }],
      broken: {
        intro: T('documents.owner_id is a foreign key to users.id, but has no index.', 'documents.owner_id, users.id\'ye bağlı bir foreign key; ama index\'i yok.'),
        groups: [
          { id: 'users', label: 'users', row: 0, cols: 3, cells: [C('u5', 'id 5'), C('u7', 'id 7'), C('u9', 'id 9')] },
          { id: 'docs', label: T('documents (owner_id)', 'documents (owner_id)'), row: 1, cols: 6, cells: OWNERS.map((o, i) => C(`d${i}`, `owner=${o}`)) },
        ],
        steps: [
          { set: { u7: { label: T('id 7 (deleting)', 'id 7 (siliniyor)'), tone: 'lock' } }, note: T('The foreign key promises that every document points to a user who exists. So before user 7 can go, the database must prove that no document has owner_id = 7.', 'Foreign key, her dokümanın var olan bir kullanıcıyı gösterdiğini garanti ediyor. Bu yüzden 7 silinmeden önce veritabanı hiçbir dokümanın owner_id\'sinin 7 olmadığını kanıtlamak zorunda.') },
          { visit: OWNERS.map((o, i) => `d${i}`), counters: { n: 10000000, t: T('40 s', '40 sn') }, state: { docs: { text: T('whole table scanned', 'bütün tablo taranıyor'), tone: 'bad' } },
            note: T('Without an index the only way to prove "there is none" is to read every document (12 here stand for 10 million). The user row stays locked the whole time.', 'Index yokken "hiç yok" demenin tek yolu her dokümanı okumak (burada 12 satır 10 milyonu temsil ediyor). Kullanıcı satırı bu süre boyunca kilitli kalıyor.') },
          { remove: ['u7'], note: T('Nothing found, so user 7 is deleted, 40 seconds later.', 'Hiçbir şey bulunmadı, kullanıcı 7 siliniyor; 40 saniye sonra.') },
        ],
        result: { tone: 'bad', text: T('Result: deleting one user reads 10 million rows. PostgreSQL and SQL Server do not create this index for you.', 'Sonuç: tek bir kullanıcıyı silmek 10 milyon satır okutuyor. PostgreSQL ve SQL Server bu index\'i senin yerine açmaz.') },
      },
      fixed: {
        intro: T('CREATE INDEX ON documents (owner_id);', 'CREATE INDEX ON documents (owner_id);'),
        groups: [
          { id: 'users', label: 'users', row: 0, cols: 3, cells: [C('u5', 'id 5'), C('u7', 'id 7'), C('u9', 'id 9')] },
          { id: 'idx', label: T('Index on documents.owner_id (sorted)', 'documents.owner_id index\'i (sıralı)'), row: 1, cols: 12, cells: [5, 5, 5, 5, 5, 5, 9, 9, 9, 9, 9, 9].map((o, i) => C(`x${i}`, String(o))) },
          { id: 'docs', label: T('documents (owner_id)', 'documents (owner_id)'), row: 2, cols: 6, cells: OWNERS.map((o, i) => C(`d${i}`, `owner=${o}`)) },
        ],
        steps: [
          { set: { u7: { label: T('id 7 (deleting)', 'id 7 (siliniyor)'), tone: 'lock' } }, note: T('Same delete, same promise to check.', 'Aynı silme, aynı kontrol zorunluluğu.') },
          { visit: [{ id: 'x5', tone: 'good' }, { id: 'x6', tone: 'good' }], counters: { n: 0, t: '1 ms' }, state: { docs: { text: T('not touched', 'dokunulmadı'), tone: 'good' } },
            note: T('In the sorted index, a 7 would have to sit between the last 5 and the first 9. That spot is empty, so the answer is "none", without reading a single document.', 'Sıralı index\'te bir 7 olsaydı, son 5 ile ilk 9\'un arasında dururdu. O yer boş; cevap "hiç yok", tek bir doküman okunmadan.') },
          { remove: ['u7'], note: T('User 7 is deleted right away.', 'Kullanıcı 7 hemen siliniyor.') },
        ],
        result: { tone: 'good', text: T('Result: 1 ms instead of 40 s. Rule: in PostgreSQL and SQL Server, give every foreign key column an index.', 'Sonuç: 40 sn yerine 1 ms. Kural: PostgreSQL ve SQL Server\'da her foreign key kolonuna index aç.') },
      },
    },

    cost: {
      type: 'board',
      title: T('One INSERT into documents', 'documents tablosuna tek bir INSERT'),
      counters: [{ id: 'w', label: T('Things written', 'Yazılan şey') }],
      broken: {
        intro: T('Six indexes collected over the years. pg_stat_user_indexes shows how often each one was read last month.', 'Yıllar içinde birikmiş altı index. pg_stat_user_indexes her birinin geçen ay kaç kez okunduğunu gösteriyor.'),
        groups: [
          { id: 'tbl', label: T('Table', 'Tablo'), row: 0, cells: [C('r1', '·', 'free')] },
          { id: 'idx', label: T('Indexes (reads last month)', 'Index\'ler (geçen ayki okunma)'), row: 1, cols: 3, cells: [
            C('i1', T('tenant, date · 2.1 M', 'tenant, tarih · 2,1 M')), C('i2', T('owner_id · 40 K', 'owner_id · 40 bin')), C('i3', T('slug · 900 K', 'slug · 900 bin')),
            C('i4', T('title · 0', 'title · 0')), C('i5', T('status · 0', 'status · 0')), C('i6', T('updated_at · 0', 'updated_at · 0')),
          ] },
        ],
        steps: [
          { set: { r1: { label: T('new document', 'yeni doküman'), tone: 'new' } }, counters: { w: 1 }, note: T('The row itself is written to the table.', 'Satırın kendisi tabloya yazılıyor.') },
          { visit: [{ id: 'i1', tone: 'new' }, { id: 'i2', tone: 'new' }, { id: 'i3', tone: 'new' }, { id: 'i4', tone: 'bad' }, { id: 'i5', tone: 'bad' }, { id: 'i6', tone: 'bad' }], counters: { w: 7 },
            note: T('Then every index needs an entry for the new row, including the three that nobody has read in a month.', 'Sonra her index\'e yeni satır için bir kayıt eklenmesi gerekiyor; bir aydır kimsenin okumadığı üçü dahil.') },
        ],
        result: { tone: 'bad', text: T('Result: 7 writes, 3 of them for indexes that only cost and never help.', 'Sonuç: 7 yazma; 3\'ü sadece bedel ödeyen, hiç işe yaramayan index\'ler için.') },
      },
      fixed: {
        intro: T('The three unused indexes were dropped (after checking the replicas too).', 'Kullanılmayan üç index silindi (replica\'lar da kontrol edildikten sonra).'),
        groups: [
          { id: 'tbl', label: T('Table', 'Tablo'), row: 0, cells: [C('r1', '·', 'free')] },
          { id: 'idx', label: T('Indexes (reads last month)', 'Index\'ler (geçen ayki okunma)'), row: 1, cols: 3, cells: [C('i1', T('tenant, date · 2.1 M', 'tenant, tarih · 2,1 M')), C('i2', T('owner_id · 40 K', 'owner_id · 40 bin')), C('i3', T('slug · 900 K', 'slug · 900 bin'))] },
        ],
        steps: [
          { set: { r1: { label: T('new document', 'yeni doküman'), tone: 'new' } }, counters: { w: 1 }, note: T('The row is written.', 'Satır yazılıyor.') },
          { visit: [{ id: 'i1', tone: 'new' }, { id: 'i2', tone: 'new' }, { id: 'i3', tone: 'new' }], counters: { w: 4 }, note: T('Only the three indexes that queries really use get an entry.', 'Sadece sorguların gerçekten kullandığı üç index\'e kayıt ekleniyor.') },
        ],
        result: { tone: 'good', text: T('Result: 4 writes instead of 7, and three fewer indexes competing for memory.', 'Sonuç: 7 yerine 4 yazma, ve bellek için yarışan üç index daha az.') },
      },
    },
  };
})();
