/* Case 13: Observability. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '13',
    title: T('Observability', 'Gözlemlenebilirlik'),
    summary: T(
      'Every protection in Cases 10-12 assumes you notice that something broke and can find where. Logs, metrics and traces are how you see inside a running system without opening it up.',
      'Case 10-12\'deki her koruma, bir şeyin bozulduğunu fark edebildiğini ve yerini bulabildiğini varsayar. Log, metrik ve trace, çalışan bir sistemin içini açmadan görmenin yoludur.',
    ),
    rule: T(
      'Write logs as JSON with a request id and no secrets. Measure duration with histograms and read p95/p99, not the average. Trace every request across services. Alert on what users feel, not on CPU.',
      'Log\'ları request id ile, gizli bilgi olmadan JSON olarak yaz. Süreyi histogramla ölç ve ortalamaya değil p95/p99\'a bak. Her isteği servisler arasında trace\'le. Alarmı CPU\'ya değil kullanıcının hissettiğine kur.',
    ),

    topics: [
      {
        id: 'structured-logs',
        title: T('Structured logs, without secrets', 'Gizli bilgi içermeyen yapılandırılmış log'),
        problem: T(
          'Logs are free-text sentences, and the whole request body is logged "for debugging". Finding "every payment that failed after 3 attempts" means guessing at text patterns, and the log store now holds customers\' passwords and card numbers.',
          'Log\'lar serbest metin cümleler ve istek gövdesinin tamamı "debug için" loglanıyor. "3 denemeden sonra başarısız olan her ödeme"yi bulmak metin kalıplarını tahmin etmek demek; log deposunda da artık müşterilerin şifreleri ve kart numaraları var.',
        ),
        stacks: {
          nest: {
            file: 'payments.service.ts',
            lang: 'typescript',
            broken: `
async pay(dto: PayDto) {
  console.log('pay request', dto);   // the whole body, card number included ||| gövdenin tamamı, kart numarası dahil
  try {
    return await this.provider.charge(dto);
  } catch (e) {
    // A sentence: readable for a human, hard to search, no stack trace ||| Bir cümle: insan okuyabilir, aranması zor, stack trace yok
    console.log(\`Payment failed for user \${dto.userId} order \${dto.orderId} after \${this.attempts} attempts: \${e}\`);
    throw e;
  }
}`,
            fixed: `
// main.ts: LoggerModule.forRoot({ pinoHttp: { redact: ['*.password', '*.cardNumber', 'req.headers.authorization'] } })

constructor(@InjectPinoLogger(PaymentsService.name) private readonly log: PinoLogger) {}

async pay(dto: PayDto) {
  try {
    return await this.provider.charge(dto);
  } catch (err) {
    // Fixed message, searchable fields, the error with its stack; requestId is added automatically ||| Sabit mesaj, aranabilir alanlar, stack'iyle birlikte hata; requestId otomatik ekleniyor
    this.log.error({ err, userId: dto.userId, orderId: dto.orderId, attempts: this.attempts }, 'payment failed');
    throw err;
  }
}`,
            derived: [
              { title: T('Find every payment that failed after 3 attempts today', 'Bugün 3 denemeden sonra başarısız olan her ödemeyi bul'), broken: bad(T('Text search for "after 3 attempts"; breaks when the wording changes', '"after 3 attempts" metin araması; ifade değişince bozuluyor')), fixed: good(T('<code>msg = "payment failed" AND attempts >= 3</code>', '<code>msg = "payment failed" AND attempts >= 3</code>')) },
              { title: T('What the log store contains', 'Log deposunda ne var'), broken: crash(T('Full card numbers and passwords from request bodies', 'İstek gövdelerinden tam kart numaraları ve şifreler')), fixed: good(T('<code>"cardNumber": "[Redacted]"</code>', '<code>"cardNumber": "[Redacted]"</code>')) },
            ],
          },
          dotnet: {
            file: 'PaymentService.cs',
            lang: 'csharp',
            broken: `
public async Task Pay(PayRequest req)
{
    try { await provider.Charge(req); }
    catch (Exception ex)
    {
        // String interpolation: the values are baked into the text ||| String interpolation: değerler metnin içine gömülü
        logger.LogError($"Payment failed for user {req.UserId} order {req.OrderId}: {ex.Message}");
        throw;
    }
}`,
            fixed: `
public async Task Pay(PayRequest req)
{
    try { await provider.Charge(req); }
    catch (Exception ex)
    {
        // Message template: UserId and OrderId become separate, searchable fields ||| Mesaj şablonu: UserId ve OrderId ayrı, aranabilir alanlar oluyor
        logger.LogError(ex, "Payment failed for user {UserId} order {OrderId}", req.UserId, req.OrderId);
        throw;
    }
}
// Program.cs: builder.Logging.AddJsonConsole();  (or Serilog with a JSON sink) ||| Program.cs: builder.Logging.AddJsonConsole();  (ya da JSON sink'li Serilog)`,
            derived: [
              { title: T('Search all failures for order 9182', '9182 numaralı siparişin bütün hatalarını ara'), broken: bad(T('Only a text search inside the message', 'Sadece mesajın içinde metin araması')), fixed: good(T('<code>OrderId = 9182</code>, plus the exception and stack trace', '<code>OrderId = 9182</code>, artı exception ve stack trace')) },
            ],
          },
          react: {
            file: 'lib/report-error.ts',
            lang: 'typescript',
            broken: `
// Errors only reach the browser console: nobody on the team ever sees them ||| Hatalar sadece tarayıcı console'una düşüyor: ekipten kimse görmüyor
window.addEventListener('error', (e) => console.error(e.error));

// …and "debug" reports send everything, form contents included ||| …ve "debug" raporları her şeyi gönderiyor, form içerikleri dahil
fetch('/api/debug', { method: 'POST', body: JSON.stringify({ error: String(err), formState }) });`,
            fixed: `
Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  sendDefaultPii: false,                           // no IPs, cookies or user data by default ||| varsayılan olarak IP, çerez ya da kullanıcı verisi yok
  beforeSend(event) {
    delete event.request?.data;                    // never send form contents ||| form içeriklerini asla gönderme
    return event;
  },
});

// In Error Boundaries: <ErrorBoundary onError={(err) => Sentry.captureException(err)}> ||| Error Boundary'lerde: <ErrorBoundary onError={(err) => Sentry.captureException(err)}>`,
            derived: [
              { title: T('A render error happens for 3% of users on Safari', 'Safari\'de kullanıcıların %3\'ünde bir render hatası oluyor'), broken: crash(T('Invisible to the team; found weeks later from a complaint', 'Ekip görmüyor; haftalar sonra bir şikâyetten fark ediliyor')), fixed: good(T('Grouped issue with browser, page, user count and source-mapped stack', 'Tarayıcı, sayfa, kullanıcı sayısı ve gerçek satır numaralarıyla gruplanmış bir kayıt')) },
            ],
          },
        },
        takeaways: [
          { title: T('Fields, not sentences', 'Cümle değil, alan'), text: T('A fixed message plus searchable fields. Put what changes in fields, never inside the text.', 'Sabit bir mesaj ve aranabilir alanlar. Değişen bilgi metnin içine değil alanlara.') },
          { title: T('Secrets never reach the log', 'Gizli bilgi log\'a ulaşmaz'), text: T('Redact passwords, tokens, card numbers and cookies at the logger; don\'t log whole bodies.', 'Şifreleri, token\'ları, kart numaralarını ve çerezleri logger\'da gizle; gövdelerin tamamını loglama.') },
          { title: T('Errors with their stack', 'Hatalar stack\'leriyle'), text: T('Log the error object itself, so the stack trace is kept as a field.', 'Hata nesnesinin kendisini logla ki stack trace bir alan olarak saklansın.') },
        ],
      },

      {
        id: 'request-id',
        title: T('Request ids across services', 'Servisler arası request id'),
        problem: T(
          'A customer reports a failed checkout at 14:02. In that minute 12,000 log lines were written across 5 servers and 3 services, and nothing links the lines of one request together.',
          'Bir müşteri 14:02\'de başarısız bir ödeme bildiriyor. O dakikada 5 sunucu ve 3 serviste 12.000 log satırı yazılmış ve bir isteğin satırlarını birbirine bağlayan hiçbir şey yok.',
        ),
        stacks: {
          nest: {
            file: 'app.module.ts + rates.client.ts',
            lang: 'typescript',
            broken: `
// Default Nest logger: no id per request ||| Varsayılan Nest logger: istek başına kimlik yok
@Injectable()
export class RatesClient {
  get() {
    // The call to the next service carries no id either ||| Bir sonraki servise yapılan çağrı da kimlik taşımıyor
    return fetch(RATES_URL).then((r) => r.json());
  }
}`,
            fixed: `
LoggerModule.forRoot({
  pinoHttp: {
    // Reuse an incoming id (LB / other service) or create one; echo it back to the client ||| Gelen kimliği kullan (LB / başka servis) ya da üret; client'a da geri gönder
    genReqId: (req, res) => {
      const id = (req.headers['x-request-id'] as string) ?? randomUUID();
      res.setHeader('x-request-id', id);
      return id;
    },
  },
}),

@Injectable()
export class RatesClient {
  constructor(private readonly cls: ClsService) {}      // request-scoped storage (AsyncLocalStorage) ||| isteğe özel depolama (AsyncLocalStorage)
  get() {
    return fetch(RATES_URL, { headers: { 'x-request-id': this.cls.getId() } }).then((r) => r.json());
  }
}`,
            derived: [
              { title: T('Customer gives error code a1b2c3 from the error page', 'Müşteri hata sayfasındaki a1b2c3 kodunu veriyor'), broken: crash(T('No code to give; guessing by time and user across 12,000 lines', 'Verilecek bir kod yok; 12.000 satır arasında saat ve kullanıcıya göre tahmin')), fixed: good(T('<code>requestId = "a1b2c3"</code> returns the 9 lines from all 3 services, in order', '<code>requestId = "a1b2c3"</code> 3 servisin hepsinden 9 satırı sırasıyla getiriyor'), T('minutes, not hours', 'saatler değil, dakikalar')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
// Logs have no scope; the HttpClient call carries nothing ||| Log'larda scope yok; HttpClient çağrısı hiçbir şey taşımıyor
builder.Services.AddHttpClient<RatesClient>();
builder.Logging.AddJsonConsole();`,
            fixed: `
builder.Logging.AddJsonConsole(o => o.IncludeScopes = true);   // TraceId / SpanId on every line ||| Her satırda TraceId / SpanId
builder.Services.AddOpenTelemetry()
    .WithTracing(t => t.AddAspNetCoreInstrumentation().AddHttpClientInstrumentation().AddOtlpExporter());
// HttpClient now sends the W3C "traceparent" header; the next service continues the same trace ||| HttpClient artık W3C "traceparent" header'ını gönderiyor; sonraki servis aynı trace'e devam ediyor
builder.Services.AddHttpClient<RatesClient>();`,
            derived: [
              { title: T('Find every log line of one failed request', 'Başarısız bir isteğin bütün log satırlarını bul'), broken: bad(T('Lines can\'t be linked', 'Satırlar birbirine bağlanamıyor')), fixed: good(T('Search by TraceId across services', 'Servisler arasında TraceId ile arama')) },
            ],
          },
          react: {
            file: 'components/ErrorScreen.tsx',
            lang: 'tsx',
            broken: `
export function ErrorScreen() {
  // The user can only say "it didn't work" ||| Kullanıcı sadece "çalışmadı" diyebiliyor
  return <p>Something went wrong. Please try again.</p>;
}`,
            fixed: `
export function ErrorScreen({ error }: { error: HttpError }) {
  // The API echoed x-request-id; show it so support can find the exact request ||| API x-request-id'yi geri gönderdi; destek tam isteği bulabilsin diye göster
  return (
    <p>
      Something went wrong. Please try again.
      {error.requestId && <small> Error code: {error.requestId}</small>}
    </p>
  );
}`,
            derived: [
              { title: T('A user opens a support ticket', 'Bir kullanıcı destek talebi açıyor'), broken: bad(T('"Checkout didn\'t work this afternoon"', '"Öğleden sonra ödeme çalışmadı"')), fixed: good(T('"Error code a1b2c3": support finds the request directly', '"Hata kodu a1b2c3": destek isteği doğrudan buluyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('One id per request', 'İstek başına bir kimlik'), text: T('Create it at the edge (or reuse an incoming one) and add it to every log line automatically.', 'Girişte oluştur (ya da geleni kullan) ve her log satırına otomatik ekle.') },
          { title: T('Pass it on', 'Aktar'), text: T('Send it to every service you call (<code>x-request-id</code> / <code>traceparent</code>), so one search covers all of them.', 'Çağırdığın her servise gönder (<code>x-request-id</code> / <code>traceparent</code>), böylece tek arama hepsini kapsar.') },
          { title: T('Give it to the user', 'Kullanıcıya ver'), text: T('Show it on error screens; a support ticket with an id is solved in minutes.', 'Hata ekranlarında göster; kimlikli bir destek talebi dakikalar içinde çözülür.') },
        ],
      },

      {
        id: 'percentiles',
        title: T('p95 / p99 instead of the average', 'Ortalama yerine p95 / p99'),
        problem: T(
          'The dashboard shows the average response time: a calm 150 ms. Meanwhile 1 in 100 checkout requests takes 10 seconds. The average hides it completely, so nobody looks.',
          'Panel ortalama cevap süresini gösteriyor: sakin bir 150 ms. Bu sırada her 100 ödeme isteğinden biri 10 saniye sürüyor. Ortalama bunu tamamen saklıyor, bu yüzden kimse bakmıyor.',
        ),
        stacks: {
          nest: {
            file: 'metrics.middleware.ts',
            lang: 'typescript',
            broken: `
let total = 0, count = 0;
const avgGauge = new client.Gauge({ name: 'http_avg_ms', help: 'average response time' });

export function timing(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  res.on('finish', () => {
    total += Date.now() - start; count++;
    avgGauge.set(total / count);   // one number: the average since startup ||| tek sayı: açılıştan beri ortalama
  });
  next();
}`,
            fixed: `
const duration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration',
  labelNames: ['route', 'status'],               // route TEMPLATE, never the real path or a user id ||| route ŞABLONU, asla gerçek adres ya da kullanıcı id'si değil
  buckets: [0.05, 0.1, 0.3, 0.5, 1, 2, 5, 10],
});

export function timing(req: Request, res: Response, next: NextFunction) {
  const end = duration.startTimer();
  res.on('finish', () => end({ route: req.route?.path ?? 'unknown', status: res.statusCode }));
  next();
}
// Grafana: histogram_quantile(0.99, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))`,
            derived: [
              { title: T('99 requests at 50 ms, 1 at 10 s', '99 istek 50 ms, 1 istek 10 sn'), broken: bad(T('Dashboard: 150 ms, "all fine"', 'Panel: 150 ms, "her şey yolunda"')), fixed: good(T('p50 50 ms, p99 ≈ 10 s: the slow tail is visible, per route', 'p50 50 ms, p99 ≈ 10 sn: yavaş kuyruk rota bazında görünüyor')) },
              { title: T('Label set to the real path (<code>/users/18273</code>)', 'Etiket gerçek adres (<code>/users/18273</code>)'), broken: crash(T('A new time series per user: millions, metrics backend overloaded', 'Kullanıcı başına yeni bir seri: milyonlarca, metrik sistemi boğuluyor')), fixed: good(T('Template <code>/users/:id</code>: one series per route', 'Şablon <code>/users/:id</code>: rota başına bir seri')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
// Average computed by hand and logged once a minute ||| Ortalama elle hesaplanıp dakikada bir loglanıyor
app.Use(async (ctx, next) =>
{
    var sw = Stopwatch.StartNew();
    await next();
    stats.Add(sw.ElapsedMilliseconds);   // later: logger.LogInformation("avg {Avg}", stats.Average()) ||| sonra: logger.LogInformation("avg {Avg}", stats.Average())
});`,
            fixed: `
// ASP.NET Core already records http.server.request.duration as a histogram; just export it ||| ASP.NET Core zaten http.server.request.duration'ı histogram olarak kaydediyor; sadece dışarı aktar
builder.Services.AddOpenTelemetry()
    .WithMetrics(m => m
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation()
        .AddPrometheusExporter());
app.MapPrometheusScrapingEndpoint();`,
            derived: [
              { title: T('1% of requests take 10 s', 'İsteklerin %1\'i 10 sn sürüyor'), broken: bad(T('Average stays ~150 ms', 'Ortalama ~150 ms\'de kalıyor')), fixed: good(T('p99 per route from the built-in histogram', 'Yerleşik histogramdan rota başına p99')) },
            ],
          },
          react: {
            file: 'app/web-vitals.tsx (Next.js)',
            lang: 'tsx',
            broken: `
// Measured once on a fast laptop in the office ||| Ofisteki hızlı bir laptopta bir kez ölçülmüş
// "Lighthouse says LCP 1.2 s, we're fine." ||| "Lighthouse LCP 1.2 sn diyor, sorun yok."
export function WebVitals() {
  return null;
}`,
            fixed: `
'use client';
import { useReportWebVitals } from 'next/web-vitals';

export function WebVitals() {
  // Every real page view sends its own value; the backend computes p75 per page ||| Her gerçek sayfa görüntülemesi kendi değerini gönderiyor; backend sayfa başına p75 hesaplıyor
  useReportWebVitals((metric) => {
    navigator.sendBeacon('/api/vitals', JSON.stringify({
      name: metric.name, value: metric.value, page: location.pathname,
    }));
  });
  return null;
}`,
            derived: [
              { title: T('Users on mid-range phones over 4G', '4G\'de orta seviye telefon kullananlar'), broken: bad(T('Invisible: the lab value (1.2 s) is all you have', 'Görünmüyor: elinde sadece laboratuvar değeri (1.2 sn) var')), fixed: good(T('Field p75 LCP 3.9 s on the product page: the real problem shows up', 'Ürün sayfasında sahadan p75 LCP 3.9 sn: gerçek sorun ortaya çıkıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('The average hides the tail', 'Ortalama kuyruğu saklar'), text: T('Show p50, p95 and p99 together; one slow request in 100 is one slow page in a few.', 'p50, p95 ve p99\'u birlikte göster; 100 istekte bir yavaş istek, birkaç sayfada bir yavaş sayfa demektir.') },
          { title: T('Histograms, not averages', 'Ortalama değil histogram'), text: T('Record durations in a histogram and compute percentiles from it, across all servers.', 'Süreleri histograma yaz ve yüzdelikleri bütün sunucular üzerinden ondan hesapla.') },
          { title: T('Low-cardinality labels', 'Az değerli etiketler'), text: T('Route templates and status codes as labels; user ids and real paths belong in logs and traces.', 'Etiket olarak rota şablonları ve durum kodları; kullanıcı id\'leri ve gerçek adresler log\'a ve trace\'e aittir.') },
        ],
      },

      {
        id: 'tracing',
        title: T('Tracing a request across services', 'Bir isteği servisler arasında izlemek'),
        problem: T(
          'Checkout takes 1 second. It calls the database, the rates service and the payment service, and the payment service calls its own database. The metrics only say "1 second"; nobody can tell where the time goes.',
          'Ödeme 1 saniye sürüyor. Veritabanını, kur servisini ve ödeme servisini çağırıyor; ödeme servisi de kendi veritabanını çağırıyor. Metrikler sadece "1 saniye" diyor; zamanın nereye gittiğini kimse söyleyemiyor.',
        ),
        stacks: {
          nest: {
            file: 'tracing.ts',
            lang: 'typescript',
            broken: `
// No tracing: guesses, and timers sprinkled by hand ||| Tracing yok: tahminler ve elle serpiştirilmiş zamanlayıcılar
console.time('checkout');
const cart = await this.carts.get(id);
const rates = await this.rates.get();
const payment = await this.payments.charge(cart, rates);
console.timeEnd('checkout');   // "checkout: 1020ms", but which part? ||| "checkout: 1020ms", ama hangi kısmı?`,
            fixed: `
// Loaded before everything else: node --require ./dist/tracing.js dist/main.js ||| Her şeyden önce yükleniyor: node --require ./dist/tracing.js dist/main.js
const sdk = new NodeSDK({
  serviceName: 'checkout-api',
  traceExporter: new OTLPTraceExporter(),        // endpoint from OTEL_EXPORTER_OTLP_ENDPOINT ||| adres OTEL_EXPORTER_OTLP_ENDPOINT'ten
  instrumentations: [getNodeAutoInstrumentations()],
});
sdk.start();
// HTTP, Nest, pg, Redis and fetch become spans automatically; traceparent goes to every outgoing call ||| HTTP, Nest, pg, Redis ve fetch otomatik span oluyor; traceparent her giden çağrıya ekleniyor`,
            derived: [
              { title: T('Checkout p99 rises from 1 s to 3 s', 'Ödemenin p99\'u 1 sn\'den 3 sn\'ye çıkıyor'), broken: bad(T('"checkout: 3020ms": guess which dependency', '"checkout: 3020ms": hangi bağımlılık olduğunu tahmin et')), fixed: good(T('Trace waterfall: payment-service → its INSERT is 2.1 s (missing index)', 'Trace şelalesi: payment-service → onun INSERT\'i 2.1 sn (eksik index)')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
// Stopwatch around the whole handler only ||| Sadece bütün handler'ın etrafında Stopwatch
var sw = Stopwatch.StartNew();
var result = await checkout.Run(cartId);
logger.LogInformation("checkout took {Ms} ms", sw.ElapsedMilliseconds);`,
            fixed: `
builder.Services.AddOpenTelemetry()
    .ConfigureResource(r => r.AddService("checkout-api"))
    .WithTracing(t => t
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation()
        .AddEntityFrameworkCoreInstrumentation()
        .AddOtlpExporter());
// Custom step: using var activity = ActivitySource.StartActivity("price-rules"); ||| Özel adım: using var activity = ActivitySource.StartActivity("price-rules");`,
            derived: [
              { title: T('Which part of checkout is slow?', 'Ödemenin hangi kısmı yavaş?'), broken: bad(T('One number for the whole handler', 'Bütün handler için tek bir sayı')), fixed: good(T('Spans for HTTP, EF Core queries and outgoing calls', 'HTTP, EF Core sorguları ve giden çağrılar için span\'ler')) },
            ],
          },
          react: {
            file: 'instrumentation.ts (Next.js)',
            lang: 'typescript',
            broken: `
// No instrumentation: the server side of the page is a black box ||| Instrumentation yok: sayfanın sunucu tarafı kara kutu
export async function getProductPage(id: string) {
  const [product, stock] = await Promise.all([api.product(id), api.stock(id)]);
  return { product, stock };
}`,
            fixed: `
// instrumentation.ts: Next.js calls register() once when the server starts ||| instrumentation.ts: Next.js sunucu açılırken register()'ı bir kez çağırır
import { registerOTel } from '@vercel/otel';

export function register() {
  registerOTel({ serviceName: 'web' });
}
// Rendering, route handlers and fetch() calls become spans; traceparent reaches the API ||| Render, route handler'lar ve fetch() çağrıları span oluyor; traceparent API'ye ulaşıyor`,
            derived: [
              { title: T('Product page TTFB 2.5 s', 'Ürün sayfası TTFB 2.5 sn'), broken: bad(T('"The server is slow"', '"Sunucu yavaş"')), fixed: good(T('One trace from Next render to API to DB: stock call 2.1 s', 'Next render\'dan API\'ye ve DB\'ye tek trace: stok çağrısı 2.1 sn')) },
            ],
          },
        },
        takeaways: [
          { title: T('Spans show where the time goes', 'Span\'ler zamanın nereye gittiğini gösterir'), text: T('A trace is the request\'s journey; each span is one stop with its duration.', 'Trace isteğin yolculuğudur; her span süresiyle birlikte bir duraktır.') },
          { title: T('Auto-instrument first', 'Önce otomatik enstrümantasyon'), text: T('OpenTelemetry instruments HTTP, databases and clients for you; add custom spans only for your own heavy steps.', 'OpenTelemetry HTTP\'yi, veritabanlarını ve client\'ları senin yerine izler; özel span\'leri sadece kendi ağır adımların için ekle.') },
          { title: T('Propagate the context', 'Bağlamı aktar'), text: T('<code>traceparent</code> carries the trace into the next service, so one request is one trace end to end.', '<code>traceparent</code> trace\'i bir sonraki servise taşır; böylece bir istek baştan sona tek bir trace olur.') },
        ],
      },
    ],
  });
})();
