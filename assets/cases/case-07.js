/* Case 07: Network & Connections. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '07',
    title: T('Network & Connections', 'Network & Bağlantılar'),
    summary: T(
      'So far we looked inside one server. This case is about how it talks to the outside: databases, other APIs, the browser. Connections are expensive to open and limited in number.',
      'Şimdiye kadar tek bir sunucunun içine baktık. Bu case onun dışarıyla nasıl konuştuğuyla ilgili: veritabanları, diğer API\'ler, tarayıcı. Bağlantı açmak pahalıdır ve sayısı sınırlıdır.',
    ),
    rule: T(
      'Reuse connections, give them back when done, put a timeout on every outbound call, and don\'t send more requests than you need.',
      'Bağlantıyı tekrar kullan, işin bitince geri ver, dışarıya giden her çağrıya timeout koy ve gerektiğinden fazla istek atma.',
    ),

    topics: [
      {
        id: 'reuse',
        title: T('One client per app, not per request', 'İstek başına değil, uygulama başına bir client'),
        problem: T(
          'Opening a connection costs DNS + TCP + TLS: easily 300–450 ms to a provider on another continent. Creating a new client per request throws away keep-alive and pays that cost every time.',
          'Bağlantı açmak DNS + TCP + TLS demektir: başka kıtadaki bir sağlayıcıya kolayca 300–450 ms. İstek başına yeni client oluşturmak keep-alive\'ı çöpe atar ve bu bedeli her seferinde öder.',
        ),
        stacks: {
          nest: {
            file: 'ask.controller.ts',
            lang: 'typescript',
            broken: `
@Post('ask')
async ask(@Body() dto: AskDto) {
  const client = new OpenAI({ apiKey: this.config.apiKey });  // new pool every request ||| her istekte yeni havuz
  return client.responses.create({ model: MODEL, input: dto.question });
}`,
            fixed: `
// Created once, shared by every request (Nest providers are singletons). ||| Bir kez oluşturulur, her istek paylaşır (Nest provider'ları singleton'dır).
@Module({
  providers: [{
    provide: OpenAI,
    inject: [ConfigService],
    useFactory: (config: ConfigService) => new OpenAI({ apiKey: config.get('OPENAI_KEY') }),
  }],
})
export class LlmModule {}

@Post('ask')
async ask(@Body() dto: AskDto) {
  return this.openai.responses.create({ model: MODEL, input: dto.question });
}`,
            derived: [
              { title: T('10 sequential calls, 150 ms round trip', 'Sırayla 10 çağrı, 150 ms gidiş-dönüş'), broken: bad(T('New TCP + TLS handshake on every call', 'Her çağrıda yeni TCP + TLS tanışması'), '≈ 10 × (450 + 150) = 6.0 s'), fixed: good(T('One handshake, then keep-alive', 'Tek tanışma, sonra keep-alive'), '≈ 450 + 10 × 150 = 1.95 s') },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
group.MapPost("/ask", async (AskRequest req) =>
{
    using var http = new HttpClient();   // new socket per request ||| istek başına yeni socket
    return await http.PostAsJsonAsync(LlmUrl, req);
});
// Disposed sockets linger in TIME_WAIT: under load → SocketException. ||| Dispose edilen socket'ler TIME_WAIT'te kalır: yük altında → SocketException.`,
            fixed: `
builder.Services.AddHttpClient<LlmClient>(c =>
{
    c.BaseAddress = new Uri(LlmUrl);
    c.Timeout = TimeSpan.FromSeconds(60);
});   // pooled handlers, DNS changes respected ||| havuzlanmış handler'lar, DNS değişikliklerine uyar

group.MapPost("/ask", (AskRequest req, LlmClient llm) => llm.AskAsync(req));`,
            derived: [
              { title: T('10 sequential calls, 150 ms round trip', 'Sırayla 10 çağrı, 150 ms gidiş-dönüş'), broken: bad(T('Handshake every call', 'Her çağrıda tanışma'), '≈ 6.0 s'), fixed: good(T('Pooled connection', 'Havuzdan bağlantı'), '≈ 1.95 s') },
              { title: T('2,000 requests per minute', 'Dakikada 2.000 istek'), broken: crash(T('Socket exhaustion (TIME_WAIT) → <code>SocketException</code>', 'Socket tükenmesi (TIME_WAIT) → <code>SocketException</code>')), fixed: good(T('A handful of reused connections', 'Tekrar kullanılan birkaç bağlantı')) },
            ],
          },
          react: {
            file: 'app/providers.tsx',
            lang: 'tsx',
            broken: `
'use client';
export function Providers({ children }: { children: ReactNode }) {
  // A new client (and an empty cache) on every render. ||| Her render'da yeni client (ve boş cache).
  const queryClient = new QueryClient();
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}`,
            fixed: `
'use client';
export function Providers({ children }: { children: ReactNode }) {
  // Created once for the lifetime of the component. ||| Component yaşadığı sürece bir kez oluşturulur.
  const [queryClient] = useState(() => new QueryClient());
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

// Server side: one Prisma client per process (survives hot reload in dev) ||| Sunucu tarafı: süreç başına tek Prisma client (dev'de hot reload'dan sağ çıkar)
const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') g.prisma = prisma;`,
            derived: [
              { title: T('Providers re-render 5 times', 'Providers 5 kez yeniden render oluyor'), broken: bad(T('5 empty caches → the same data fetched 5 times', '5 boş cache → aynı veri 5 kez çekiliyor')), fixed: good(T('1 cache → fetched once', '1 cache → bir kez çekiliyor')) },
              { title: T('20 hot reloads in dev (Prisma pool of 5)', 'Dev\'de 20 hot reload (Prisma havuzu 5)'), broken: crash(T('20 clients × 5 = 100 connections → <code>too many clients already</code>', '20 client × 5 = 100 bağlantı → <code>too many clients already</code>')), fixed: good(T('1 client, 5 connections', '1 client, 5 bağlantı')) },
            ],
          },
        },
        takeaways: [
          { title: T('Rule', 'Kural'), text: T('SDK, HTTP and DB clients are created once per application, never per request.', 'SDK, HTTP ve DB client\'ları uygulama başına bir kez oluşturulur, istek başına asla.') },
          { title: T('.NET classic', '.NET klasiği'), text: T('<code>new HttpClient()</code> per request is the textbook socket-exhaustion bug. Use <code>IHttpClientFactory</code> or typed clients.', 'İstek başına <code>new HttpClient()</code>, ders kitabı socket tükenmesi bug\'ıdır. <code>IHttpClientFactory</code> ya da typed client kullan.') },
          { title: 'Next.js', text: T('Hot reload re-runs modules: keep the Prisma client on <code>globalThis</code> in development.', 'Hot reload modülleri tekrar çalıştırır: geliştirmede Prisma client\'ı <code>globalThis</code>\'te tut.') },
        ],
      },

      {
        id: 'pool',
        title: T('Connection pool exhaustion', 'Connection pool\'un tükenmesi'),
        problem: T(
          'A DB pool is a taxi rank: a fixed number of cars. Hold one longer than needed (a slow LLM call inside a transaction, a <code>release()</code> skipped on error) and new requests queue until they time out, while the database itself is idle.',
          'DB havuzu bir taksi durağıdır: taksi sayısı sabittir. Birini gerektiğinden uzun tutarsan (transaction içinde yavaş bir LLM çağrısı, hata olunca atlanan <code>release()</code>) yeni istekler timeout olana kadar sırada bekler; veritabanının kendisi ise boştadır.',
        ),
        stacks: {
          nest: {
            file: 'documents.service.ts',
            lang: 'typescript',
            broken: `
async createWithSummary(data: CreateDocDto) {
  return this.prisma.$transaction(async (tx) => {
    const doc = await tx.document.create({ data });
    // 20 s LLM call while holding a DB connection. ||| DB bağlantısını tutarken 20 sn'lik LLM çağrısı.
    const summary = await this.llm.summarize(doc.text);
    return tx.document.update({ where: { id: doc.id }, data: { summary } });
  });
}`,
            fixed: `
async createWithSummary(data: CreateDocDto) {
  // Slow external work first, outside any transaction. ||| Yavaş dış iş önce, hiçbir transaction'ın içinde değil.
  const summary = await this.llm.summarize(data.text);
  // The transaction contains only DB work and lasts milliseconds. ||| Transaction sadece DB işi içerir ve milisaniyeler sürer.
  return this.prisma.document.create({ data: { ...data, summary } });
}

// With raw pg: always give the connection back. ||| Düz pg ile: bağlantıyı her durumda geri ver.
const client = await pool.connect();
try { await client.query('...'); } finally { client.release(); }`,
            derived: [
              { title: T('30 concurrent uploads, pool of 10, 2 s acquire timeout', 'Aynı anda 30 upload, havuz 10, 2 sn bekleme timeout\'u'), broken: crash(T('Connections held for the whole LLM call; ~10 requests fail: <code>Timed out fetching a new connection from the connection pool</code>', 'Bağlantılar LLM çağrısı boyunca tutuluyor; ~10 istek patlıyor: <code>Timed out fetching a new connection from the connection pool</code>')), fixed: good(T('Each request holds a connection ~20 ms; all 30 succeed', 'Her istek bağlantıyı ~20 ms tutuyor; 30\'u da başarılı')) },
              { title: T('DB CPU during the incident', 'Olay sırasında DB CPU\'su'), broken: bad(T('Low: the DB is idle, the queue is in the app', 'Düşük: DB boşta, kuyruk uygulamada')), fixed: good(T('Normal', 'Normal')) },
            ],
          },
          dotnet: {
            file: 'DocumentService.cs',
            lang: 'csharp',
            broken: `
await using var tx = await db.Database.BeginTransactionAsync();
var doc = db.Documents.Add(new Document { Text = req.Text }).Entity;
await db.SaveChangesAsync();
doc.Summary = await llm.SummarizeAsync(doc.Text);   // connection held for the LLM call ||| LLM çağrısı boyunca bağlantı tutuluyor
await db.SaveChangesAsync();
await tx.CommitAsync();`,
            fixed: `
var summary = await llm.SummarizeAsync(req.Text);   // no connection held ||| bağlantı tutulmuyor

db.Documents.Add(new Document { Text = req.Text, Summary = summary });
await db.SaveChangesAsync();                         // short implicit transaction ||| kısa, örtük transaction

// Size the pool consciously: instances × Max Pool Size ≤ max_connections. ||| Havuzu bilinçli boyutlandır: instance × Max Pool Size ≤ max_connections.`,
            derived: [
              { title: T('30 concurrent uploads, pool of 10', 'Aynı anda 30 upload, havuz 10'), broken: crash(T('<code>The connection pool has been exhausted</code> for queued requests', 'Sıradaki istekler için <code>The connection pool has been exhausted</code>')), fixed: good(T('All succeed; connections held only for the insert', 'Hepsi başarılı; bağlantı sadece insert boyunca tutuluyor')) },
              { title: T('10 pods × pool 20 against max_connections = 100', '10 pod × havuz 20, max_connections = 100'), broken: crash(T('200 > 100: connections refused as soon as it scales', '200 > 100: ölçeklenir ölçeklenmez bağlantılar reddediliyor')), fixed: good(T('Pool sized per pod, or PgBouncer in front', 'Havuz pod başına boyutlandırılmış ya da önde PgBouncer')) },
            ],
          },
          react: {
            file: 'app/api/documents/route.ts (Next.js, serverless)',
            lang: 'tsx',
            broken: `
// Each serverless instance opens its own pool against the direct DB URL. ||| Her serverless instance, doğrudan DB URL'ine kendi havuzunu açar.
// DATABASE_URL=postgres://...@db.example.com:5432/app
export async function POST(req: Request) {
  const data = await req.json();
  return Response.json(await prisma.document.create({ data }));
}`,
            fixed: `
// Use the provider's pooler URL and a tiny pool per instance. ||| Sağlayıcının pooler URL'ini ve instance başına küçücük bir havuz kullan.
// DATABASE_URL=postgres://...@pooler.example.com:6543/app?pgbouncer=true&connection_limit=1
export async function POST(req: Request) {
  const data = await req.json();
  return Response.json(await prisma.document.create({ data }));
}`,
            derived: [
              { title: T('Traffic spike: 150 concurrent function instances', 'Trafik patlaması: aynı anda 150 function instance'), broken: crash(T('150 × default pool → Postgres refuses connections', '150 × varsayılan havuz → Postgres bağlantıları reddediyor')), fixed: good(T('PgBouncer multiplexes them over a few DB connections', 'PgBouncer hepsini birkaç DB bağlantısı üzerinden çoğulluyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Transactions are for DB work', 'Transaction DB işi içindir'), text: T('No HTTP calls, no LLM calls, no file uploads, no emails inside a transaction.', 'Transaction içinde HTTP çağrısı, LLM çağrısı, dosya yükleme ya da e-posta olmaz.') },
          { title: T('Do the math', 'Hesabı yap'), text: T('Total connections = instances × pool size. It has to fit under the database limit, with room for migrations and admin tools.', 'Toplam bağlantı = instance × havuz boyutu. Migration ve admin araçlarına da yer kalacak şekilde veritabanı sınırının altında olmalı.') },
          { title: T('Symptom', 'Belirti'), text: T('App slow + pool timeouts + DB CPU low = the queue is in your app, not in the database.', 'Uygulama yavaş + havuz timeout\'ları + DB CPU düşük = kuyruk veritabanında değil, uygulamanda.') },
        ],
      },

      {
        id: 'n-plus-one',
        title: T('N+1 queries & request waterfalls', 'N+1 sorgular & istek şelaleleri'),
        problem: T(
          'One query for the list, then one per row: 101 round trips. Invisible locally (DB on the same machine), slow in production. The frontend version is the waterfall: requests that wait for each other without needing to.',
          'Liste için bir sorgu, sonra her satır için bir tane: 101 gidiş-dönüş. Lokalde görünmez (DB aynı makinede), production\'da yavaş. Frontend versiyonu şelaledir: gerek yokken birbirini bekleyen istekler.',
        ),
        stacks: {
          nest: {
            file: 'posts.service.ts',
            lang: 'typescript',
            broken: `
async listWithAuthors() {
  const posts = await this.prisma.post.findMany({ take: 100 });
  for (const post of posts) {
    post.author = await this.prisma.user.findUnique({ where: { id: post.authorId } });
  }
  return posts;
}`,
            fixed: `
async listWithAuthors() {
  return this.prisma.post.findMany({
    take: 100,
    include: { author: { select: { id: true, name: true } } },
  });
}
// GraphQL resolvers: DataLoader batches into one WHERE id IN (...). ||| GraphQL resolver'ları: DataLoader tek bir WHERE id IN (...) sorgusunda toplar.
// Dev tip: new PrismaClient({ log: ['query'] }) makes N+1 obvious. ||| Dev ipucu: new PrismaClient({ log: ['query'] }) N+1'i ortaya çıkarır.`,
            derived: [
              { title: T('List 100 posts with authors, 3 ms DB round trip', 'Yazarlarıyla 100 post listele, 3 ms DB gidiş-dönüşü'), broken: bad(T('101 queries', '101 sorgu'), T('≈ 300 ms + 101 pool checkouts', '≈ 300 ms + 101 havuz kullanımı')), fixed: good(T('1–2 queries', '1–2 sorgu'), '≈ 6 ms') },
            ],
          },
          dotnet: {
            file: 'PostEndpoints.cs',
            lang: 'csharp',
            broken: `
// With lazy-loading proxies, this innocent loop runs one query per post. ||| Lazy-loading proxy'leri açıkken bu masum döngü post başına bir sorgu çalıştırır.
var posts = await db.Posts.Take(100).ToListAsync();
return posts.Select(p => new { p.Title, Author = p.Author.Name });`,
            fixed: `
// Project only what you need; EF translates it into a single JOIN. ||| Sadece gerekeni seç; EF bunu tek bir JOIN'e çevirir.
return await db.Posts
    .AsNoTracking()
    .Take(100)
    .Select(p => new { p.Title, Author = p.Author.Name })
    .ToListAsync();`,
            derived: [
              { title: T('List 100 posts with authors, 3 ms DB round trip', 'Yazarlarıyla 100 post listele, 3 ms DB gidiş-dönüşü'), broken: bad(T('101 queries', '101 sorgu'), '≈ 300 ms'), fixed: good(T('1 query', '1 sorgu'), '≈ 3 ms') },
            ],
          },
          react: {
            file: 'app/dashboard/page.tsx',
            lang: 'tsx',
            broken: `
export default async function Dashboard() {
  // Independent requests, awaited one after another. ||| Birbirinden bağımsız istekler, sırayla await ediliyor.
  const user = await getUser();                    // 300 ms
  const stats = await getStats();                  // 300 ms
  const notifications = await getNotifications();  // 300 ms
  return <View user={user} stats={stats} notifications={notifications} />;
}`,
            fixed: `
export default async function Dashboard() {
  // Start them together, wait once. ||| Hepsini birlikte başlat, bir kez bekle.
  const [user, stats, notifications] = await Promise.all([
    getUser(), getStats(), getNotifications(),
  ]);
  return <View user={user} stats={stats} notifications={notifications} />;
}
// Or give each slow section its own <Suspense>. ||| Ya da her yavaş bölüme kendi <Suspense>'ini ver.`,
            derived: [
              { title: T('3 independent requests of 300 ms', '300 ms\'lik 3 bağımsız istek'), broken: bad(T('≈ 900 ms before anything renders', 'Bir şey çizilmeden önce ≈ 900 ms')), fixed: good('≈ 300 ms') },
              { title: T('Table with 50 rows, each fetching its own details', '50 satırlı tablo, her satır kendi detayını çekiyor'), broken: bad(T('51 requests, rows pop in one by one', '51 istek, satırlar tek tek beliriyor')), fixed: good(T('1 request: the list endpoint returns the details', '1 istek: liste endpoint\'i detayları da dönüyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Spot it', 'Fark et'), text: T('Turn on query logging in development. The same query repeated dozens of times on one page is N+1.', 'Geliştirmede sorgu log\'unu aç. Tek sayfada onlarca kez tekrarlanan aynı sorgu N+1\'dir.') },
          { title: T('Fetch high, fetch parallel', 'Yukarıda çek, paralel çek'), text: T('Fetch at the page level, start independent requests together, and give a screen that needs 10 calls its own endpoint.', 'Sayfa seviyesinde çek, bağımsız istekleri birlikte başlat, 10 çağrı isteyen ekrana kendi endpoint\'ini ver.') },
          { title: 'RAG', text: T('Vector search returns 20 chunk ids: load their metadata with one <code>WHERE id IN (...)</code>, not 20 queries.', 'Vector arama 20 chunk id dönüyor: metadata\'larını 20 sorguyla değil, tek bir <code>WHERE id IN (...)</code> ile çek.') },
        ],
      },

      {
        id: 'timeouts',
        title: T('Every outbound call needs a timeout', 'Dışarıya giden her çağrıya timeout'),
        problem: T(
          'When a dependency stops answering, a call without a timeout waits a very long time, holding a socket, memory and maybe a DB connection. Defaults don\'t help: <code>fetch</code> has none, axios uses 0 (infinite), and .NET\'s HttpClient waits 100 seconds.',
          'Bir bağımlılık cevap vermeyi bırakınca timeout\'suz çağrı çok uzun bekler; socket\'i, belleği, belki de bir DB bağlantısını tutar. Varsayılanlar yardımcı olmaz: <code>fetch</code>\'te yok, axios 0 (sonsuz) kullanır, .NET HttpClient 100 saniye bekler.',
        ),
        stacks: {
          nest: {
            file: 'rates.service.ts',
            lang: 'typescript',
            broken: `
async getRates() {
  const res = await fetch(RATES_URL);   // no timeout ||| timeout yok
  if (!res.ok) throw new Error('rates failed');   // body never read or cancelled ||| body hiç okunmuyor ya da iptal edilmiyor
  return res.json();
}`,
            fixed: `
async getRates() {
  const res = await fetch(RATES_URL, { signal: AbortSignal.timeout(2_000) });
  if (!res.ok) {
    await res.body?.cancel();   // release the connection back to the pool ||| bağlantıyı havuza geri bırak
    throw new ServiceUnavailableException('Rates provider failed');
  }
  return res.json();
}`,
            derived: [
              { title: T('Rates provider answers in 300 ms', 'Kur sağlayıcısı 300 ms\'de cevap veriyor'), broken: good('200 OK'), fixed: good('200 OK') },
              { title: T('Rates provider hangs', 'Kur sağlayıcısı askıda kalıyor'), broken: crash(T('Requests hang; sockets pile up → <code>EMFILE: too many open files</code>', 'İstekler asılı kalıyor; socket\'ler birikiyor → <code>EMFILE: too many open files</code>')), fixed: good(T('Fails after 2 s with 503; nothing left open', '2 sn sonra 503 ile başarısız; açık bir şey kalmıyor')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
builder.Services.AddHttpClient<RatesClient>(c => c.BaseAddress = new Uri(RatesUrl));
// HttpClient.Timeout defaults to 100 seconds. ||| HttpClient.Timeout varsayılan olarak 100 saniye.`,
            fixed: `
builder.Services.AddHttpClient<RatesClient>(c => c.BaseAddress = new Uri(RatesUrl))
    .AddStandardResilienceHandler(o =>
    {
        o.AttemptTimeout.Timeout = TimeSpan.FromSeconds(2);        // per try ||| deneme başına
        o.TotalRequestTimeout.Timeout = TimeSpan.FromSeconds(6);   // overall ||| toplam
        // includes retries with backoff and a circuit breaker ||| backoff'lu retry ve circuit breaker dahil
    });`,
            derived: [
              { title: T('Rates provider answers in 300 ms', 'Kur sağlayıcısı 300 ms\'de cevap veriyor'), broken: good('200 OK'), fixed: good('200 OK') },
              { title: T('Rates provider hangs', 'Kur sağlayıcısı askıda kalıyor'), broken: bad(T('Each request blocked for 100 s; threads and sockets pile up', 'Her istek 100 sn bloklu; thread\'ler ve socket\'ler birikiyor')), fixed: good(T('Fails within 6 s; the circuit breaker stops calling a dead dependency', '6 sn içinde başarısız; circuit breaker ölü bağımlılığı çağırmayı kesiyor')) },
            ],
          },
          react: {
            file: 'components/Rates.tsx',
            lang: 'tsx',
            broken: `
function Rates() {
  const { data, isLoading } = useQuery({
    queryKey: ['rates'],
    queryFn: () => fetch('/api/rates').then((r) => r.json()),
  });
  if (isLoading) return <Spinner />;     // may spin forever ||| sonsuza kadar dönebilir
  return <RatesTable rates={data} />;
}`,
            fixed: `
function Rates() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['rates'],
    queryFn: ({ signal }) =>
      fetch('/api/rates', { signal: AbortSignal.any([signal, AbortSignal.timeout(5_000)]) })
        .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }),
    retry: 1,
  });
  if (isLoading) return <Spinner />;
  if (isError) return <ErrorState message="Rates are unavailable right now." onRetry={refetch} />;
  return <RatesTable rates={data} />;
}`,
            derived: [
              { title: T('API answers in 300 ms', 'API 300 ms\'de cevap veriyor'), broken: good(T('Table shown', 'Tablo gösteriliyor')), fixed: good(T('Table shown', 'Tablo gösteriliyor')) },
              { title: T('API hangs', 'API askıda kalıyor'), broken: bad(T('Spinner forever, no way to retry', 'Sonsuz spinner, tekrar deneme yolu yok')), fixed: good(T('Error state with "Retry" after 5 s (+1 retry)', '5 sn sonra "Tekrar dene" butonlu hata ekranı (+1 retry)')) },
            ],
          },
        },
        takeaways: [
          { title: T('Finite, not short', 'Kısa değil, sonlu'), text: T('LLM calls may need 30–60 s; a rates API needs 2 s. Pick per dependency, but never infinite.', 'LLM çağrısı 30–60 sn isteyebilir; kur API\'si 2 sn. Bağımlılığa göre seç ama asla sonsuz olmasın.') },
          { title: T('Read or cancel the body', 'Body\'yi oku ya da iptal et'), text: T('In Node\'s fetch, an unread response body can keep the connection from returning to the pool.', 'Node\'un fetch\'inde okunmayan bir cevap gövdesi, bağlantının havuza dönmesini engelleyebilir.') },
          { title: T('Fail fast upstream', 'Upstream\'de hızlı başarısız ol'), text: T('Timeouts + retries with backoff + a circuit breaker stop one slow dependency from taking the whole service down.', 'Timeout + backoff\'lu retry + circuit breaker, tek bir yavaş bağımlılığın bütün servisi çökertmesini engeller.') },
        ],
      },
    ],
  });
})();
