/* Field note F09: The report got slow, the whole API got slow (Timescale chunks & connection pool). Week 35. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F09',
    kind: 'field',
    weeks: ['35'],
    title: T('Connection Pool Exhaustion & Bulkhead', 'Connection Pool Exhaustion ve Bulkhead'),
    summary: T(
      'A 30-day marketing aggregate scanned every chunk and computed the unsummarised part of the day by hand: ≈ 4 s per query. Eight of them held 8 of the 10 pooled connections, and login, lists and notifications timed out waiting.',
      '30 günlük bir pazarlama toplaması her chunk\'ı taradı ve günün özetlenmemiş kısmını elle hesapladı: sorgu başına ≈ 4 sn. Bunlardan sekizi havuzdaki 10 bağlantının 8\'ini tuttu; giriş, listeler ve bildirimler beklerken zaman aşımına uğradı.',
    ),
    rule: T(
      'Never wrap the time column in a function; check the chunk count with EXPLAIN. Serve reports from the materialised aggregate. Give heavy queries their own small pool and a statement timeout, so a slow report can\'t take login down with it.',
      'Zaman kolonunu asla bir fonksiyona sarma; chunk sayısını EXPLAIN ile kontrol et. Raporları hazır özetten sun. Ağır sorgulara kendi küçük havuzlarını ve bir sorgu zaman aşımını ver ki yavaş bir rapor girişi de beraberinde düşürmesin.',
    ),

    topics: [
      {
        id: 'chunks',
        title: T('Chunk exclusion', 'Chunk eleme'),
        problem: T('The report grouped by day and filtered on <code>date_trunc(\'day\', created_at)</code>. Because the column was inside a function, Timescale couldn\'t skip any chunk and read two years of data for a 30-day report.', 'Rapor güne göre grupluyor ve <code>date_trunc(\'day\', created_at)</code> üzerinden filtreliyordu. Kolon bir fonksiyonun içinde olduğu için Timescale hiçbir chunk\'ı atlayamadı ve 30 günlük bir rapor için iki yıllık veriyi okudu.'),
        stacks: {
          sql: {
            file: 'reports/campaign_daily.sql',
            lang: 'sql',
            broken: `
SELECT date_trunc('day', created_at) AS day, campaign_id, count(*) AS events
FROM marketing_events
-- the column is transformed: every chunk must be opened ||| kolon dönüştürülmüş: her chunk açılmak zorunda
WHERE date_trunc('day', created_at) >= date_trunc('day', now()) - interval '30 days'
  AND tenant_id = $1
GROUP BY 1, 2
ORDER BY 1;`,
            fixed: `
SELECT date_trunc('day', created_at) AS day, campaign_id, count(*) AS events
FROM marketing_events
-- compare the raw column; transform the VALUE instead ||| ham kolonu karşılaştır; bunun yerine DEĞERİ dönüştür
WHERE created_at >= date_trunc('day', now()) - interval '30 days'
  AND tenant_id = $1
GROUP BY 1, 2
ORDER BY 1;

-- Verify: the plan should list ≈ 30 daily chunks, not hundreds. ||| Doğrula: planda yüzlerce değil ≈ 30 günlük chunk görünmeli.
-- EXPLAIN (ANALYZE, BUFFERS) SELECT …;`,
            derived: [
              { title: T('30-day report, 2 years of daily chunks', '30 günlük rapor, 2 yıllık günlük chunk'), broken: bad(T('730 chunks scanned', '730 chunk taranıyor'), '≈ 3.9 s'), fixed: good(T('31 chunks scanned', '31 chunk taranıyor'), '≈ 180 ms') },
              { title: T('One more year of data', 'Bir yıllık veri daha'), broken: bad(T('Gets ≈ 50% slower', '≈ %50 yavaşlıyor')), fixed: good(T('Unchanged: still 31 chunks', 'Değişmiyor: hâlâ 31 chunk')) },
            ],
          },
        },
        takeaways: [
          { title: T('Transform the value, not the column', 'Kolonu değil, değeri dönüştür'), text: T('A function around the time column hides it from the planner.', 'Zaman kolonunun etrafındaki fonksiyon onu planlayıcıdan gizler.') },
          { title: T('Count the chunks', 'Chunk\'ları say'), text: T('<code>EXPLAIN</code> tells you in seconds whether exclusion works.', '<code>EXPLAIN</code> eleme çalışıyor mu, saniyeler içinde söyler.') },
          { title: T('Gets slower with age', 'Yaşla birlikte yavaşlar'), text: T('A full scan grows with the table, so the report degrades without any code change.', 'Tam tarama tabloyla büyür, rapor hiçbir kod değişmeden kötüleşir.') },
        ],
      },

      {
        id: 'aggregate',
        title: T('Serve from the ready summary', 'Hazır özetten sun'),
        problem: T('The continuous aggregate had real-time aggregation on and refreshed hourly. Every report request recomputed up to a day of fresh events by hand: fast in the morning, slow by evening.', 'Continuous aggregate\'te gerçek zamanlı birleştirme açıktı ve saatte bir yenileniyordu. Her rapor isteği bir güne kadar taze olayı elle yeniden hesaplıyordu: sabah hızlı, akşam yavaş.'),
        stacks: {
          sql: {
            file: 'migrations/20260828_campaign_daily_cagg.sql',
            lang: 'sql',
            broken: `
CREATE MATERIALIZED VIEW campaign_daily
WITH (timescaledb.continuous) AS
SELECT time_bucket('1 day', created_at) AS day, tenant_id, campaign_id, count(*) AS events
FROM marketing_events GROUP BY 1, 2, 3;
-- real-time aggregation ON (default here): fresh rows recomputed on every query ||| gerçek zamanlı birleştirme AÇIK (burada varsayılan): taze satırlar her sorguda yeniden hesaplanır

SELECT add_continuous_aggregate_policy('campaign_daily',
  start_offset => INTERVAL '3 days', end_offset => INTERVAL '1 day', schedule_interval => INTERVAL '1 hour');
-- no retention, no compression: the raw table grows forever ||| saklama yok, sıkıştırma yok: ham tablo sonsuza kadar büyür`,
            fixed: `
CREATE MATERIALIZED VIEW campaign_daily
WITH (timescaledb.continuous, timescaledb.materialized_only = true) AS   -- read only what's ready ||| sadece hazır olanı oku
SELECT time_bucket('1 day', created_at) AS day, tenant_id, campaign_id, count(*) AS events
FROM marketing_events GROUP BY 1, 2, 3;

-- Refresh often enough that "a few minutes old" is the worst case. ||| "Birkaç dakika eski" en kötü durum olacak sıklıkta yenile.
SELECT add_continuous_aggregate_policy('campaign_daily',
  start_offset => INTERVAL '2 days', end_offset => INTERVAL '5 minutes', schedule_interval => INTERVAL '5 minutes');

-- Raw data: compress after 7 days, drop after 13 months (a business decision). ||| Ham veri: 7 gün sonra sıkıştır, 13 ay sonra sil (bir iş kararı).
ALTER TABLE marketing_events SET (timescaledb.compress, timescaledb.compress_segmentby = 'tenant_id');
SELECT add_compression_policy('marketing_events', INTERVAL '7 days');
SELECT add_retention_policy('marketing_events', INTERVAL '13 months');`,
            derived: [
              { title: T('Report at 09:00', 'Rapor 09:00\'da'), broken: good(T('≈ 0.6 s (little fresh data)', '≈ 0,6 sn (az taze veri)')), fixed: good(T('≈ 40 ms', '≈ 40 ms')) },
              { title: T('Report at 18:00', 'Rapor 18:00\'de'), broken: bad(T('≈ 4 s (a day of fresh rows recomputed)', '≈ 4 sn (bir günlük taze satır yeniden hesaplanıyor)')), fixed: good(T('≈ 40 ms; data at most 5 min old', '≈ 40 ms; veri en fazla 5 dk eski')) },
              { title: T('Disk after a year', 'Bir yıl sonra disk'), broken: bad(T('Raw events uncompressed, growing', 'Ham olaylar sıkıştırılmamış, büyüyor')), fixed: good(T('Old chunks compressed ≈ 10×, dropped after 13 months', 'Eski chunk\'lar ≈ 10× sıkıştırılmış, 13 ay sonra siliniyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Fast in the morning, slow at night', 'Sabah hızlı, akşam yavaş'), text: T('That pattern points at unsummarised fresh data being computed per query.', 'Bu desen, sorgu başına hesaplanan özetlenmemiş taze veriyi gösterir.') },
          { title: T('A few minutes stale is fine here', 'Burada birkaç dakika eski sorun değil'), text: T('Marketing and audit reports trade freshness for speed; a bank balance wouldn\'t.', 'Pazarlama ve audit raporları tazeliği hıza değişir; banka bakiyesi değişmezdi.') },
          { title: T('Retention is a decision', 'Saklama bir karardır'), text: T('If nobody chooses a period, the answer is "until the disk is full".', 'Kimse bir süre seçmezse cevap "disk dolana kadar"dır.') },
        ],
      },

      {
        id: 'pool',
        title: T('A bulkhead for heavy queries', 'Ağır sorgular için bölme'),
        problem: T('Reports and CRUD shared one pool of 10 connections with no statement timeout. Eight 4-second report queries left two connections for every login, list and notification in the app.', 'Raporlar ve CRUD, sorgu zaman aşımı olmayan 10 bağlantılık tek bir havuzu paylaşıyordu. Dört saniyelik sekiz rapor sorgusu, uygulamadaki bütün giriş, liste ve bildirimler için iki bağlantı bıraktı.'),
        stacks: {
          nest: {
            file: 'database/database.module.ts',
            lang: 'typescript',
            broken: `
TypeOrmModule.forRoot({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  extra: { max: 10 },            // one pool for everything, no query timeout ||| her şey için tek havuz, sorgu zaman aşımı yok
});

// reports.service.ts uses the same DataSource as auth and customers ||| reports.service.ts, auth ve customers ile aynı DataSource'u kullanıyor
return this.dataSource.query(CAMPAIGN_DAILY_SQL, [tenantId]);`,
            fixed: `
// Main pool: short queries, short timeout. ||| Ana havuz: kısa sorgular, kısa zaman aşımı.
TypeOrmModule.forRoot({
  type: 'postgres', url: process.env.DATABASE_URL,
  extra: { max: 10, statement_timeout: 5_000, connectionTimeoutMillis: 2_000 },
});

// Separate, small pool for reports: if it fills up, only reports wait. ||| Raporlar için ayrı, küçük havuz: dolarsa sadece raporlar bekler.
TypeOrmModule.forRoot({
  name: 'reports', type: 'postgres', url: process.env.DATABASE_URL,
  extra: { max: 3, statement_timeout: 15_000, application_name: 'reports' },
});

@Injectable()
export class ReportsService {
  constructor(@InjectDataSource('reports') private readonly reports: DataSource, private readonly cache: CacheService) {}
  campaignDaily(tenantId: string) {
    // cache + single flight (F04): 8 viewers → 1 query ||| cache + tek uçuş (F04): 8 izleyici → 1 sorgu
    return this.cache.wrap(\`campaign-daily:\${tenantId}\`, () => this.reports.query(CAMPAIGN_DAILY_SQL, [tenantId]), 120, 600);
  }
}`,
            derived: [
              { title: T('8 people open the report at 4 s per query', '8 kişi raporu açıyor, sorgu başına 4 sn'), broken: crash(T('Pool 8/10 busy → login and lists time out: "the API is down"', 'Havuz 8/10 dolu → giriş ve listeler zaman aşımı: "API çöktü"')), fixed: good(T('1 query (cache) on the reports pool; main pool untouched', 'Rapor havuzunda 1 sorgu (cache); ana havuza dokunulmuyor')) },
              { title: T('A runaway query (missing filter) runs 10 minutes', 'Kaçak bir sorgu (eksik filtre) 10 dakika çalışıyor'), broken: bad(T('Holds a connection for 10 minutes', 'Bir bağlantıyı 10 dakika tutuyor')), fixed: good(T('Cancelled at 15 s, error logged', '15 sn\'de iptal, hata log\'lanıyor')) },
              { title: T('Reports pool full', 'Rapor havuzu dolu'), broken: bad(T('— (there is only one pool)', '— (tek havuz var)')), fixed: good(T('4th report waits ≤ 2 s then "busy"; login still ≈ 20 ms', '4. rapor ≤ 2 sn bekleyip "meşgul"; giriş hâlâ ≈ 20 ms')) },
            ],
          },
        },
        takeaways: [
          { title: T('Look for one heavy query', 'Tek bir ağır sorgu ara'), text: T('"Everything is slow" with a shared pool usually has a single cause.', 'Paylaşılan havuzda "her şey yavaş" genellikle tek bir sebebe sahiptir.') },
          { title: T('Compartments, not just speed', 'Sadece hız değil, bölmeler'), text: T('Tomorrow\'s slow query is already being written. The pool split protects you from it.', 'Yarının yavaş sorgusu şu an yazılıyor. Havuz ayrımı seni ondan korur.') },
          { title: T('Count total connections', 'Toplam bağlantıyı say'), text: T('Pools × pods must stay under <code>max_connections</code>; past that, use PgBouncer.', 'Havuzlar × pod\'lar <code>max_connections</code> altında kalmalı; ötesinde PgBouncer kullan.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F09 = {
    chunks: {
      whatIf: [
        T('The report gets slower every month just because the table is older, and nobody connects it to a WHERE clause.', 'Rapor sadece tablo yaşlandığı için her ay yavaşlar ve kimse bunu bir WHERE koşuluyla ilişkilendirmez.'),
        T('Each slow run holds a connection for seconds, feeding the pool problem in the next tab.', 'Her yavaş çalışma bir bağlantıyı saniyelerce tutar ve sonraki sekmedeki havuz sorununu besler.'),
      ],
      logs: { sql: { broken: ['> EXPLAIN SELECT … WHERE date_trunc(\'day\', created_at) >= …', 'w Append  (chunks scanned: 730)', 'i Execution Time: 3912 ms'], fixed: ['> EXPLAIN SELECT … WHERE created_at >= …', 'i Append  (chunks scanned: 31, excluded: 699)', 'i Execution Time: 183 ms'] } },
    },
    aggregate: {
      whatIf: [
        T('Slowness appears gradually through the day, so it\'s blamed on "load" instead of the query.', 'Yavaşlık gün boyunca kademeli ortaya çıkar, bu yüzden sorgu yerine "yük" suçlanır.'),
        T('Without retention, audit data fills the disk and the database stops accepting writes.', 'Saklama politikası olmadan audit verisi diski doldurur ve veritabanı yazma kabul etmeyi bırakır.'),
      ],
      logs: { sql: { broken: ['i 09:02 campaign_daily report 612 ms', 'w 18:04 campaign_daily report 4,087 ms'], fixed: ['i 09:02 campaign_daily report 38 ms', 'i 18:04 campaign_daily report 41 ms (materialized_only, lag 3 min)'] } },
    },
    pool: {
      whatIf: [
        T('One popular report becomes a company-wide outage every morning.', 'Tek bir popüler rapor her sabah şirket çapında bir kesintiye dönüşür.'),
        T('The team adds pods to "fix" it, multiplying connections until Postgres refuses new ones.', 'Ekip bunu "düzeltmek" için pod ekler ve bağlantıları Postgres yenilerini reddedene kadar katlar.'),
      ],
      logs: { nest: { broken: ['> 09:00 GET /reports/campaign-daily ×8', 'w pool: 8/10 busy, 0 idle, 14 waiting', 'e POST /auth/login 500 timeout exceeded when trying to connect', 'e GET /customers 500 timeout exceeded when trying to connect'], fixed: ['> 09:00 GET /reports/campaign-daily ×8', 'i reports pool: 1/3 busy (7 served from cache)', 'i POST /auth/login 200 (19 ms) · GET /customers 200 (34 ms)'] } },
    },
  };
})();
