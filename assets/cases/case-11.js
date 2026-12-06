/* Case 11: Circuit Breakers & Bulkheads. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '11',
    title: T('Circuit Breakers & Bulkheads', 'Circuit Breaker & Bulkhead'),
    summary: T(
      'Timeouts and retries protect a single call. When a dependency keeps failing, you need to stop calling it, and when it slows down, it must not use up the resources the healthy parts need.',
      'Timeout ve retry tek bir çağrıyı korur. Bir bağımlılık sürekli hata veriyorsa onu çağırmayı bırakman, yavaşladığında da sağlam kısımların ihtiyaç duyduğu kaynakları tüketmemesi gerekir.',
    ),
    rule: T(
      'Don\'t keep waiting on a broken dependency: open the circuit and fail fast, with an <em>honest</em> fallback. Give every dependency its own compartment (pool, concurrency limit, boundary) so one failure stays local.',
      'Bozuk bir bağımlılığı beklemeye devam etme: devreyi aç ve <em>dürüst</em> bir fallback ile hızlıca başarısız ol. Her bağımlılığa kendi bölmesini (havuz, eşzamanlılık sınırı, boundary) ver ki bir hata yerel kalsın.',
    ),

    topics: [
      {
        id: 'circuit-breaker',
        title: T('Circuit breaker: stop calling a dead service', 'Circuit breaker: ölü servisi çağırmayı bırakmak'),
        problem: T(
          'The rates service is down. With a 2 s timeout and 2 retries, every request waits ~6 s and still fails, holding sockets and memory the whole time, while the dead service keeps receiving three times the traffic.',
          'Kur servisi çökük. 2 sn timeout ve 2 retry ile her istek ~6 sn bekliyor ve yine başarısız oluyor; bu sürede socket ve bellek tutuluyor, ölü servis de trafiğin üç katını almaya devam ediyor.',
        ),
        stacks: {
          nest: {
            file: 'rates.client.ts',
            lang: 'typescript',
            broken: `
@Injectable()
export class RatesClient {
  get(): Promise<Rates> {
    // Timeout + retry from Case 10, but no memory of earlier failures: ||| Case 10'daki timeout + retry, ama önceki hatalardan habersiz:
    // every request pays the full wait again. ||| her istek bütün beklemeyi yeniden ödüyor.
    return withRetry(
      () => fetchJson<Rates>(RATES_URL, { signal: AbortSignal.timeout(2_000) }),
      { retries: 2, idempotent: true },
    );
  }
}`,
            fixed: `
@Injectable()
export class RatesClient {
  // One breaker per dependency, created once (the provider is a singleton). ||| Bağımlılık başına bir breaker, bir kez oluşturulur (provider singleton).
  private readonly breaker = new CircuitBreaker(
    () => fetchJson<Rates>(RATES_URL, { signal: AbortSignal.timeout(2_000) }),
    {
      timeout: 2_000,
      errorThresholdPercentage: 50,   // open when half the calls fail... ||| çağrıların yarısı başarısızsa aç...
      volumeThreshold: 10,            // ...out of at least 10 ||| ...en az 10 çağrıda
      rollingCountTimeout: 10_000,
      resetTimeout: 30_000,           // then let one trial through ||| sonra bir deneme geçir
      errorFilter: (e) => e instanceof HttpError && e.status < 500,   // 4xx don't count ||| 4xx sayılmaz
    },
  );

  constructor(private readonly cache: RatesCache, private readonly logger: Logger) {
    this.breaker.fallback(() => this.cache.getStale());   // { ...rates, stale: true } ||| { ...kurlar, stale: true }
    this.breaker.on('open', () => this.logger.warn('rates circuit OPEN'));
    this.breaker.on('close', () => this.logger.log('rates circuit CLOSED'));
  }

  get(): Promise<Rates> {
    return this.breaker.fire();
  }
}`,
            derived: [
              { title: T('Rates service down, 100 requests/s for one minute', 'Kur servisi çökük, bir dakika boyunca saniyede 100 istek'), broken: crash(T('Every request waits ~6 s, then 504; ~18,000 calls hit the dead service', 'Her istek ~6 sn bekleyip 504 alıyor; ölü servise ~18.000 çağrı gidiyor'), '6,000 × 3 attempts'), fixed: good(T('Circuit opens after ~10 failures; the rest get stale rates in ~1 ms', 'Devre ~10 hatadan sonra açılıyor; geri kalanlar ~1 ms\'de eski kurları alıyor'), T('2 trial calls / min', 'dakikada 2 deneme çağrısı')) },
              { title: T('Rates service comes back', 'Kur servisi geri geliyor'), broken: good(T('Next requests succeed', 'Sonraki istekler başarılı')), fixed: good(T('Half-open trial succeeds → circuit closes within 30 s', 'Half-open deneme başarılı → devre 30 sn içinde kapanıyor')) },
              { title: T('Users ask for an unknown currency (404s)', 'Kullanıcılar olmayan bir para birimi istiyor (404)'), broken: good(T('404 passed through', '404 iletiliyor')), fixed: good(T('404 passed through; errorFilter keeps the circuit closed', '404 iletiliyor; errorFilter devreyi kapalı tutuyor')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
builder.Services.AddHttpClient<RatesClient>(c => c.BaseAddress = new(ratesUrl))
    .AddResilienceHandler("rates", p => p
        .AddRetry(new HttpRetryStrategyOptions { MaxRetryAttempts = 2 })
        // Per-attempt timeout, but no circuit breaker: ||| Deneme başına timeout var ama circuit breaker yok:
        // while rates is down, every request still waits for all three attempts. ||| rates çökükken her istek yine üç denemeyi de bekliyor.
        .AddTimeout(TimeSpan.FromSeconds(2)));`,
            fixed: `
builder.Services.AddHttpClient<RatesClient>(c => c.BaseAddress = new(ratesUrl))
    // Built-in order: total timeout → retry → circuit breaker → attempt timeout. ||| Hazır sıra: toplam timeout → retry → circuit breaker → deneme timeout'u.
    .AddStandardResilienceHandler(o =>
    {
        o.AttemptTimeout.Timeout = TimeSpan.FromSeconds(2);
        o.CircuitBreaker.FailureRatio = 0.5;
        o.CircuitBreaker.MinimumThroughput = 10;
        o.CircuitBreaker.SamplingDuration = TimeSpan.FromSeconds(10);
        o.CircuitBreaker.BreakDuration = TimeSpan.FromSeconds(30);
    });

// RatesClient: catch BrokenCircuitException → cached rates with Stale = true. ||| RatesClient: BrokenCircuitException yakala → Stale = true işaretli cache'teki kurlar.`,
            derived: [
              { title: T('Rates service down, 100 requests/s for one minute', 'Kur servisi çökük, bir dakika boyunca saniyede 100 istek'), broken: crash(T('~6 s per request, then an exception; ~18,000 outgoing calls', 'İstek başına ~6 sn, sonra exception; ~18.000 giden çağrı')), fixed: good(T('BrokenCircuitException in &lt;1 ms after the circuit opens → stale rates', 'Devre açıldıktan sonra &lt;1 ms\'de BrokenCircuitException → eski kurlar')) },
              { title: T('Rates service comes back', 'Kur servisi geri geliyor'), broken: good(T('Next requests succeed', 'Sonraki istekler başarılı')), fixed: good(T('After BreakDuration (30 s) a trial request closes the circuit', 'BreakDuration (30 sn) sonra bir deneme isteği devreyi kapatıyor')) },
            ],
          },
          react: {
            file: 'app/(shop)/RatesBar.tsx (Next.js)',
            lang: 'tsx',
            broken: `
// Server Component rendered on every page of the shop ||| Mağazanın her sayfasında render edilen Server Component
export async function RatesBar() {
  // Every render waits for the dead service (up to 5 s). ||| Her render ölü servisi bekliyor (5 sn'ye kadar).
  const rates = await fetch(RATES_URL, { signal: AbortSignal.timeout(5_000) }).then((r) => r.json());
  return <Rates value={rates} />;
}`,
            fixed: `
// Module level: one breaker shared by every render on this server ||| Modül seviyesi: bu sunucudaki her render'ın paylaştığı tek breaker
const breaker = new CircuitBreaker(fetchRates, {
  timeout: 1_500, errorThresholdPercentage: 50, volumeThreshold: 10, resetTimeout: 30_000,
});
breaker.fallback(() => null);     // no rates bar is better than a slow page ||| yavaş sayfa yerine kur şeridi olmasın

export async function RatesBar() {
  const rates = await breaker.fire();
  if (!rates) return null;          // hide the non-essential section ||| temel olmayan bölümü gizle
  return <Rates value={rates} />;
}`,
            derived: [
              { title: T('Rates service down', 'Kur servisi çökük'), broken: crash(T('Every shop page waits 5 s for the rates bar', 'Mağazanın her sayfası kur şeridi için 5 sn bekliyor'), 'TTFB +5 s'), fixed: good(T('After ~10 failures pages render without the bar, no wait', '~10 hatadan sonra sayfalar şeritsiz ve beklemeden render ediliyor')) },
              { title: T('Rates service comes back', 'Kur servisi geri geliyor'), broken: good(T('Bar shows again', 'Şerit yeniden görünüyor')), fixed: good(T('Bar reappears after the half-open trial', 'Half-open denemeden sonra şerit geri geliyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Fail fast when it\'s broken', 'Bozuksa hızlı başarısız ol'), text: T('An open circuit answers in milliseconds instead of making every user wait for a timeout that is sure to come.', 'Açık devre, her kullanıcıyı kesin gelecek bir timeout\'u beklemeye zorlamak yerine milisaniyelerde cevap verir.') },
          { title: T('Count the right failures', 'Doğru hataları say'), text: T('Timeouts and 5xx open the circuit; 4xx don\'t. Require a minimum number of calls before deciding.', 'Timeout ve 5xx devreyi açar; 4xx açmaz. Karar vermeden önce minimum çağrı sayısı iste.') },
          { title: T('One breaker per dependency', 'Bağımlılık başına bir breaker'), text: T('Created once, at module level, with its state changes logged and counted. A breaker per request counts nothing.', 'Modül seviyesinde bir kez oluşturulur, durum değişiklikleri loglanır ve sayılır. İstek başına breaker hiçbir şey saymaz.') },
        ],
      },

      {
        id: 'fallback',
        title: T('Honest fallbacks', 'Dürüst fallback'),
        problem: T(
          'The pricing circuit is open. To "never show an error", the fallback returns a price of 0. The page works perfectly: products are now free, and orders are accepted at ₺0.',
          'Fiyat servisinin devresi açık. "Asla hata gösterme" diye fallback fiyatı 0 dönüyor. Sayfa kusursuz çalışıyor: ürünler artık bedava ve siparişler ₺0\'dan kabul ediliyor.',
        ),
        stacks: {
          nest: {
            file: 'pricing.client.ts',
            lang: 'typescript',
            broken: `
this.pricing = new CircuitBreaker(fetchPrice, breakerOptions);

// "The page must never show an error." ||| "Sayfa asla hata göstermemeli."
this.pricing.fallback(() => ({ price: 0, currency: 'TRY' }));`,
            fixed: `
this.pricing = new CircuitBreaker(fetchPrice, breakerOptions);

this.pricing.fallback((productId: string) => {
  const cached = this.priceCache.get(productId);
  // Recent enough: serve it, marked as stale. ||| Yeterince yeni: stale işaretiyle ver.
  if (cached && Date.now() - cached.at < 15 * 60_000) {
    return { ...cached.value, stale: true, asOf: cached.at };
  }
  // Otherwise fail honestly; the exception filter adds Retry-After. ||| Değilse dürüstçe başarısız ol; exception filter Retry-After ekler.
  throw new ServiceUnavailableException('pricing');
});`,
            derived: [
              { title: T('Pricing down, price cached 3 min ago', 'Fiyat servisi çökük, fiyat 3 dk önce cache\'lenmiş'), broken: crash(T('Price shown as <strong>₺0</strong>; orders accepted at ₺0', 'Fiyat <strong>₺0</strong> görünüyor; siparişler ₺0\'dan kabul ediliyor')), fixed: good(T('Cached price, marked <code>stale: true</code> with its time', 'Cache\'teki fiyat, <code>stale: true</code> ve zamanıyla işaretli')) },
              { title: T('Pricing down, nothing cached (or older than 15 min)', 'Fiyat servisi çökük, cache yok (ya da 15 dk\'dan eski)'), broken: crash(T('₺0', '₺0')), fixed: good(T('<code>503</code> + <code>Retry-After</code>; the UI disables "Buy"', '<code>503</code> + <code>Retry-After</code>; arayüz "Satın al"ı pasif yapıyor')) },
            ],
          },
          dotnet: {
            file: 'PriceService.cs',
            lang: 'csharp',
            broken: `
public async Task<Price> GetPrice(string id)
{
    try { return await pricing.GetAsync(id); }
    // "Keep the page working." ||| "Sayfa çalışmaya devam etsin."
    catch (BrokenCircuitException) { return new Price(0m, "TRY"); }
}`,
            fixed: `
public async Task<Price> GetPrice(string id)
{
    try { return await pricing.GetAsync(id); }
    catch (Exception ex) when (ex is BrokenCircuitException or TimeoutRejectedException or HttpRequestException)
    {
        if (cache.TryGet(id, out var c) && c.Age < TimeSpan.FromMinutes(15))
            return c.Value with { Stale = true, AsOf = c.StoredAt };   // honest: marked ||| dürüst: işaretli
        throw new ServiceUnavailableException("pricing");              // → 503 ProblemDetails + Retry-After
    }
}`,
            derived: [
              { title: T('Pricing down, price cached 3 min ago', 'Fiyat servisi çökük, fiyat 3 dk önce cache\'lenmiş'), broken: crash(T('₺0 price, orders accepted', '₺0 fiyat, siparişler kabul ediliyor')), fixed: good(T('Cached price with <code>Stale = true</code>', '<code>Stale = true</code> işaretli cache\'teki fiyat')) },
              { title: T('Pricing down, nothing cached', 'Fiyat servisi çökük, cache yok'), broken: crash(T('₺0', '₺0')), fixed: good(T('503 ProblemDetails', '503 ProblemDetails')) },
            ],
          },
          react: {
            file: 'components/BuyBox.tsx',
            lang: 'tsx',
            broken: `
export function ProductBuy({ id }: { id: string }) {
  const { data } = useQuery({ queryKey: ['price', id], queryFn: () => getPrice(id) });
  // On error data is undefined → the price shows as 0 and "Buy" stays enabled. ||| Hata olunca data undefined → fiyat 0 görünüyor ve "Satın al" aktif kalıyor.
  return <BuyBox price={data?.price ?? 0} onBuy={() => buy(id)} />;
}`,
            fixed: `
export function ProductBuy({ id }: { id: string }) {
  const { data, isError } = useQuery({ queryKey: ['price', id], queryFn: () => getPrice(id) });
  // No price, no purchase: say so instead of guessing. ||| Fiyat yoksa satın alma da yok: tahmin etmek yerine bunu söyle.
  if (isError) return <BuyBox unavailable message="Price can't be loaded right now" />;
  if (!data) return <BuyBoxSkeleton />;
  return (
    <BuyBox
      price={data.price}
      onBuy={() => buy(id)}
      note={data.stale ? \`Price as of \${timeAgo(data.asOf)}\` : undefined}
    />
  );
}`,
            derived: [
              { title: T('Price request fails', 'Fiyat isteği başarısız'), broken: crash(T('Shows ₺0 with an active "Buy" button', 'Aktif "Satın al" butonuyla ₺0 gösteriyor')), fixed: good(T('"Price can\'t be loaded right now", buying disabled', '"Fiyat şu an yüklenemiyor", satın alma kapalı')) },
              { title: T('API returns a stale price', 'API eski bir fiyat dönüyor'), broken: bad(T('Shown as if current', 'Güncelmiş gibi gösteriliyor')), fixed: good(T('"Price as of 3 min ago"', '"3 dk önceki fiyat"')) },
            ],
          },
        },
        takeaways: [
          { title: T('A fallback must be honest', 'Fallback dürüst olmalı'), text: T('Stale data marked as stale, a default where it\'s harmless, a clear error where correctness matters. Never a made-up value.', 'İşaretli eski veri, zararsız olduğu yerde varsayılan değer, doğruluğun önemli olduğu yerde net hata. Asla uydurma bir değer değil.') },
          { title: T('Keep it simple', 'Basit tut'), text: T('A fallback that calls another service can fail too. Memory, Redis or a constant are the safest sources.', 'Başka bir servisi çağıran fallback da çökebilir. Bellek, Redis ya da sabit bir değer en güvenli kaynaklardır.') },
          { title: T('Make it visible', 'Görünür yap'), text: T('Flag it in the response and count it in metrics; otherwise you can run on fallback data for days without knowing.', 'Cevapta işaretle ve metriklerde say; yoksa günlerce farkında olmadan fallback verisiyle çalışabilirsin.') },
        ],
      },

      {
        id: 'bulkhead',
        title: T('Bulkheads: one slow part must not drain the rest', 'Bulkhead: yavaş bir parça geri kalanı tüketmesin'),
        problem: T(
          'Reports and checkout share one pool of 10 database connections. Five managers open the yearly report (60 s each) twice; every connection is held by reports, and checkout requests time out waiting for a connection.',
          'Raporlar ve ödeme aynı 10 bağlantılık veritabanı havuzunu paylaşıyor. Beş yönetici yıllık raporu (her biri 60 sn) ikişer kez açıyor; bütün bağlantıları raporlar tutuyor ve ödeme istekleri bağlantı beklerken timeout alıyor.',
        ),
        stacks: {
          nest: {
            file: 'reports.controller.ts',
            lang: 'typescript',
            broken: `
// app.module.ts: one pool for everything ||| app.module.ts: her şey için tek havuz
TypeOrmModule.forRoot({ ...db, extra: { max: 10 } });

@Get('reports/yearly')
yearly() {
  // ~60 s, holding a connection from the shared pool the whole time ||| ~60 sn, ortak havuzdan bir bağlantıyı boyunca tutuyor
  return this.dataSource.query(YEARLY_REPORT_SQL);
}`,
            fixed: `
// app.module.ts: two compartments ||| app.module.ts: iki bölme
TypeOrmModule.forRoot({ ...db, extra: { max: 12, statement_timeout: 5_000 } });
TypeOrmModule.forRoot({ ...replica, name: 'reports', extra: { max: 3, statement_timeout: 120_000 } });

// 3 running, 5 queued, the rest rejected at once (BulkheadFullError → 503) ||| 3 çalışan, 5 sırada, gerisi anında reddedilir (BulkheadFullError → 503)
private readonly reports = new Bulkhead('reports', 3, 5);

@Get('reports/yearly')
yearly() {
  return this.reports.run(() => this.reportsDataSource.query(YEARLY_REPORT_SQL));
}`,
            derived: [
              { title: T('10 yearly reports + normal checkout traffic', '10 yıllık rapor + normal ödeme trafiği'), broken: crash(T('All 10 connections held by reports; checkout fails: <code>timeout exceeded when trying to connect</code>', '10 bağlantının hepsini raporlar tutuyor; ödeme başarısız: <code>timeout exceeded when trying to connect</code>')), fixed: good(T('3 reports run, 5 wait, 2 get <code>503</code>; checkout unaffected', '3 rapor çalışıyor, 5\'i bekliyor, 2\'si <code>503</code> alıyor; ödeme etkilenmiyor'), T('checkout p95 unchanged', 'ödeme p95 değişmedi')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
// Reports and checkout share AppDb and one connection pool (Maximum Pool Size=10). ||| Raporlar ve ödeme AppDb'yi ve tek bağlantı havuzunu paylaşıyor (Maximum Pool Size=10).
app.MapGet("/reports/yearly", (AppDb db) =>
    db.Database.SqlQueryRaw<ReportRow>(YearlySql).ToListAsync());`,
            fixed: `
// Separate context + connection string for reports (replica, Maximum Pool Size=3) ||| Raporlar için ayrı context + connection string (replica, Maximum Pool Size=3)
builder.Services.AddDbContext<ReportsDb>(o => o.UseNpgsql(cfg.GetConnectionString("Reports")));

builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 503;
    // 3 running, 5 queued, the rest rejected ||| 3 çalışan, 5 sırada, gerisi reddedilir
    o.AddConcurrencyLimiter("reports", l => { l.PermitLimit = 3; l.QueueLimit = 5; });
});
app.UseRateLimiter();

app.MapGet("/reports/yearly", (ReportsDb db) =>
    db.Database.SqlQueryRaw<ReportRow>(YearlySql).ToListAsync())
   .RequireRateLimiting("reports");`,
            derived: [
              { title: T('10 yearly reports + normal checkout traffic', '10 yıllık rapor + normal ödeme trafiği'), broken: crash(T('Checkout waits for a connection, then fails', 'Ödeme bağlantı bekliyor, sonra başarısız oluyor')), fixed: good(T('Reports limited to 3 (+5 queued); extra get 503; checkout unaffected', 'Raporlar 3 ile sınırlı (+5 sırada); fazlası 503 alıyor; ödeme etkilenmiyor')) },
            ],
          },
          react: {
            file: 'app/products/[id]/page.tsx (Next.js)',
            lang: 'tsx',
            broken: `
export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // The page waits for the slowest call: if recommendations hang, the whole page hangs. ||| Sayfa en yavaş çağrıyı bekliyor: öneriler takılırsa bütün sayfa takılıyor.
  const [product, reviews, recs] = await Promise.all([
    getProduct(id), getReviews(id), getRecommendations(id),
  ]);
  return (<><Product data={product} /><Reviews data={reviews} /><Recs data={recs} /></>);
}`,
            fixed: `
export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = await getProduct(id);        // the only thing the page can't do without ||| sayfanın olmazsa olmazı sadece bu
  return (
    <>
      <Product data={product} />
      <Suspense fallback={<ReviewsSkeleton />}><Reviews id={id} /></Suspense>
      {/* Recs: own 1.5 s timeout, renders nothing on failure ||| Recs: kendi 1.5 sn timeout'u, hata olursa hiçbir şey render etmiyor */}
      <Suspense fallback={null}><Recs id={id} /></Suspense>
    </>
  );
}`,
            derived: [
              { title: T('Recommendations service hangs', 'Öneri servisi takılıyor'), broken: crash(T('The whole page waits until the platform timeout, then 504', 'Bütün sayfa platform timeout\'una kadar bekliyor, sonra 504')), fixed: good(T('Product renders at once, reviews stream in, the recommendations slot stays empty', 'Ürün hemen render ediliyor, yorumlar akıyor, öneri alanı boş kalıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Find the shared resource', 'Ortak kaynağı bul'), text: T('Pool, sockets, workers, the page: whatever many kinds of work share is where one slow part can drain everything.', 'Havuz, socket\'ler, worker\'lar, sayfa: birçok işin paylaştığı her şey, yavaş bir parçanın her şeyi tüketebileceği yerdir.') },
          { title: T('Bound the queue too', 'Kuyruğu da sınırla'), text: T('A concurrency limit with an unbounded queue just moves the pile-up. When the compartment is full, reject at once with 503.', 'Sınırsız kuyruklu bir eşzamanlılık sınırı sadece yığılmanın yerini değiştirir. Bölme dolunca hemen 503 ile reddet.') },
          { title: T('Separate critical from heavy', 'Kritiği ağırdan ayır'), text: T('Checkout and yearly reports never share a pool; per-tenant limits keep a noisy neighbour from slowing everyone.', 'Ödeme ve yıllık raporlar asla aynı havuzu paylaşmaz; tenant başına sınırlar gürültülü bir komşunun herkesi yavaşlatmasını engeller.') },
        ],
      },

      {
        id: 'isolation',
        title: T('Isolating failures: one widget, not the whole page', 'Hata izolasyonu: bütün sayfa değil, tek widget'),
        problem: T(
          'A dashboard shows sales, reviews and stock. The reviews API returns one review with <code>author: null</code>. On the server <code>Promise.all</code> turns that into a 500 for the whole dashboard; in React the widget throws during render and, with no boundary below the root, the page goes blank.',
          'Bir dashboard satışları, yorumları ve stoğu gösteriyor. Yorum API\'si <code>author: null</code> olan bir yorum dönüyor. Sunucuda <code>Promise.all</code> bunu bütün dashboard için 500\'e çeviriyor; React\'te widget render sırasında hata fırlatıyor ve kökün altında boundary olmadığı için sayfa bembeyaz kalıyor.',
        ),
        stacks: {
          nest: {
            file: 'dashboard.controller.ts',
            lang: 'typescript',
            broken: `
@Get('dashboard')
async dashboard(@TenantId() tenant: string) {
  // One failing source fails the whole response. ||| Tek bir kaynağın hatası bütün cevabı düşürüyor.
  const [sales, reviews, stock] = await Promise.all([
    this.sales.summary(tenant), this.reviews.latest(tenant), this.stock.alerts(tenant),
  ]);
  return { sales, reviews, stock };
}`,
            fixed: `
@Get('dashboard')
async dashboard(@TenantId() tenant: string) {
  const settled = await Promise.allSettled([
    this.sales.summary(tenant), this.reviews.latest(tenant), this.stock.alerts(tenant),
  ]);
  const [sales, reviews, stock] = settled.map((r, i) => {
    if (r.status === 'fulfilled') return { data: r.value };
    this.logger.warn({ err: r.reason, section: SECTIONS[i] }, 'dashboard section failed');
    return { data: null, error: 'unavailable' };   // the UI shows an error card for this section ||| arayüz bu bölüm için hata kartı gösteriyor
  });
  return { sales, reviews, stock };
}`,
            derived: [
              { title: T('Reviews service throws', 'Yorum servisi hata fırlatıyor'), broken: crash(T('<code>500</code> for the whole dashboard', 'Bütün dashboard için <code>500</code>')), fixed: good(T('<code>200</code>; <code>reviews: { data: null, error: "unavailable" }</code>, the rest intact', '<code>200</code>; <code>reviews: { data: null, error: "unavailable" }</code>, gerisi sağlam')) },
            ],
          },
          dotnet: {
            file: 'DashboardEndpoints.cs',
            lang: 'csharp',
            broken: `
app.MapGet("/dashboard", async (DashboardSources s) =>
{
    var sales = s.Sales.SummaryAsync(); var reviews = s.Reviews.LatestAsync(); var stock = s.Stock.AlertsAsync();
    // Task.WhenAll throws if any task fails: the whole dashboard is a 500. ||| Task.WhenAll herhangi bir görev başarısız olursa fırlatıyor: bütün dashboard 500.
    await Task.WhenAll(sales, reviews, stock);
    return new { sales = sales.Result, reviews = reviews.Result, stock = stock.Result };
});`,
            fixed: `
static async Task<Section<T>> Isolate<T>(Task<T> task, string name, ILogger log)
{
    try { return new(await task, null); }
    catch (Exception ex)
    {
        log.LogWarning(ex, "Dashboard section {Section} failed", name);
        return new(default, "unavailable");
    }
}

app.MapGet("/dashboard", async (DashboardSources s, ILogger<Program> log) =>
{
    var sales = Isolate(s.Sales.SummaryAsync(), "sales", log);
    var reviews = Isolate(s.Reviews.LatestAsync(), "reviews", log);
    var stock = Isolate(s.Stock.AlertsAsync(), "stock", log);
    await Task.WhenAll(sales, reviews, stock);   // none of these can throw now ||| artık hiçbiri fırlatamaz
    return new { sales = await sales, reviews = await reviews, stock = await stock };
});

record Section<T>(T? Data, string? Error);`,
            derived: [
              { title: T('Reviews service throws', 'Yorum servisi hata fırlatıyor'), broken: crash(T('500 for the whole dashboard', 'Bütün dashboard için 500')), fixed: good(T('200 with <code>reviews.error = "unavailable"</code>', '<code>reviews.error = "unavailable"</code> ile 200')) },
            ],
          },
          react: {
            file: 'components/Dashboard.tsx',
            lang: 'tsx',
            broken: `
export function Dashboard() {
  return (
    <div className="grid">
      <SalesChart />
      {/* Throws during render on review.author.name ||| review.author.name'de render sırasında hata fırlatıyor */}
      <LatestReviews />
      <StockAlerts />
    </div>
  );
}`,
            fixed: `
export function Dashboard() {
  return (
    <div className="grid">
      <Widget title="Sales"><SalesChart /></Widget>
      <Widget title="Reviews"><LatestReviews /></Widget>
      <Widget title="Stock"><StockAlerts /></Widget>
    </div>
  );
}

function Widget({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <ErrorBoundary fallbackRender={({ resetErrorBoundary }) => (
      <WidgetError title={title} onRetry={resetErrorBoundary} />
    )}>
      <Suspense fallback={<WidgetSkeleton title={title} />}>{children}</Suspense>
    </ErrorBoundary>
  );
}`,
            derived: [
              { title: T('One review has <code>author: null</code>', 'Bir yorumda <code>author: null</code> var'), broken: crash(T('Blank page: sales and stock are gone too', 'Beyaz sayfa: satışlar ve stok da gitti')), fixed: good(T('Reviews card shows "Couldn\'t load · Try again"; the other widgets work', 'Yorum kartı "Yüklenemedi · Tekrar dene" gösteriyor; diğer widget\'lar çalışıyor')) },
              { title: T('User clicks "Try again" after the data is fixed', 'Veri düzeldikten sonra kullanıcı "Tekrar dene"ye basıyor'), broken: bad(T('Only a full reload helps', 'Sadece sayfayı tamamen yenilemek işe yarıyor')), fixed: good(T('Only the reviews widget re-renders', 'Sadece yorum widget\'ı yeniden render ediliyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Draw the boundaries', 'Sınırları çiz'), text: T('Every independent section gets its own error boundary and loading state, in React and in the response shape.', 'Her bağımsız bölümün kendi error boundary\'si ve loading durumu olsun; hem React\'te hem cevabın yapısında.') },
          { title: T('allSettled over all', 'all yerine allSettled'), text: T('When sections are independent, one failure becomes <code>{ data: null, error }</code> for that section, not a 500 for everything.', 'Bölümler bağımsızsa bir hata bütün cevap için 500 değil, o bölüm için <code>{ data: null, error }</code> olur.') },
          { title: T('Boundaries don\'t catch everything', 'Boundary her şeyi yakalamaz'), text: T('Event handlers and async code need their own handling (state, or <code>throwOnError</code> to hand it to the boundary).', 'Event handler\'lar ve async kod kendi yönetimini ister (state, ya da boundary\'ye iletmek için <code>throwOnError</code>).') },
        ],
      },
    ],
  });
})();
