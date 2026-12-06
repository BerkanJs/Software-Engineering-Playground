/* Case 15: OWASP Basics & DoS. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '15',
    title: T('OWASP Basics & DoS', 'OWASP Temelleri ve DoS'),
    summary: T(
      'An attacker looks for a request that is cheap to send but expensive to serve: a huge page size, a string that makes a regex run for seconds, a tiny file that expands to gigabytes, a connection that never finishes, or the same endpoint hit thousands of times. OWASP API4, "Unrestricted Resource Consumption", is the name for all of them.',
      'Saldırgan, göndermesi ucuz ama karşılaması pahalı bir istek arar: devasa bir sayfa boyutu, bir regex\'i saniyelerce çalıştıran bir metin, gigabaytlara açılan küçük bir dosya, hiç bitmeyen bir bağlantı ya da binlerce kez çağrılan aynı endpoint. OWASP API4, "Unrestricted Resource Consumption", bunların hepsinin adıdır.',
    ),
    rule: T(
      'Every request must have a bounded cost: cap page sizes, count requests per user/IP/tenant, limit input length before any regex, check the decoded size of files before decoding them, and give every stage of a connection a timeout.',
      'Her isteğin maliyeti sınırlı olmalı: sayfa boyutuna üst sınır koy, istekleri kullanıcı/IP/tenant başına say, her regex\'ten önce girdi uzunluğunu sınırla, dosyaların açılmış boyutunu açmadan önce kontrol et ve bağlantının her aşamasına bir zaman aşımı ver.',
    ),

    topics: [
      {
        id: 'unbounded',
        title: T('Unbounded queries (limit=100000)', 'Sınırsız sorgular (limit=100000)'),
        problem: T(
          'The list endpoint takes "limit" from the query string with no upper bound. The frontend always sends 20, so nobody notices, until someone types limit=1000000 into the address bar and the server loads a million rows into memory.',
          'Liste endpoint\'i "limit"i query string\'den üst sınır olmadan alıyor. Frontend her zaman 20 gönderdiği için kimse fark etmiyor; ta ki biri adres çubuğuna limit=1000000 yazana ve sunucu bir milyon satırı belleğe alana kadar.',
        ),
        stacks: {
          nest: {
            file: 'orders.controller.ts',
            lang: 'typescript',
            broken: `
@Get()
list(@Query('limit') limit = 20, @Query('offset') offset = 0) {
  // Whatever the caller sends is used as-is. ||| Çağıranın gönderdiği ne varsa olduğu gibi kullanılıyor.
  return this.db.order.findMany({ take: Number(limit), skip: Number(offset) });
}`,
            fixed: `
const ListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),   // hard upper bound ||| kesin üst sınır
  cursor: z.string().max(64).optional(),                        // cursor, not offset ||| offset değil cursor
});

@Get()
list(@Query(new ZodPipe(ListQuery)) q: z.infer<typeof ListQuery>) {
  return this.db.order.findMany({
    take: q.limit,
    ...(q.cursor && { cursor: { id: q.cursor }, skip: 1 }),
    orderBy: { id: 'asc' },
  });
}
// Postgres: ALTER ROLE api SET statement_timeout = '5s'; a bad query stops after 5 s. ||| Postgres: ALTER ROLE api SET statement_timeout = '5s'; kötü bir sorgu 5 sn sonra durur.`,
            derived: [
              { title: T('GET /orders?limit=1000000 (2M orders in the table)', 'GET /orders?limit=1000000 (tabloda 2M sipariş)'), broken: crash(T('1,000,000 rows, ≈ <strong>900 MB</strong> heap, ≈ 6 s; 3 parallel calls → out of memory', '1.000.000 satır, ≈ <strong>900 MB</strong> heap, ≈ 6 sn; 3 paralel çağrı → bellek biter')), fixed: good(T('<strong>400</strong> "limit must be ≤ 100", ≈ 2 ms', '<strong>400</strong> "limit en fazla 100 olabilir", ≈ 2 ms')) },
              { title: T('GET /orders?offset=1900000&limit=20', 'GET /orders?offset=1900000&limit=20'), broken: bad(T('DB reads and drops 1.9M rows: ≈ 1.8 s per page', 'Veritabanı 1,9M satırı okuyup atıyor: sayfa başına ≈ 1,8 sn')), fixed: good(T('Cursor uses the index: ≈ 3 ms on any page', 'Cursor index\'i kullanıyor: her sayfada ≈ 3 ms')) },
              { title: T('Normal page (limit=20)', 'Normal sayfa (limit=20)'), broken: good(T('≈ 5 ms', '≈ 5 ms')), fixed: good(T('≈ 5 ms (unchanged)', '≈ 5 ms (değişmedi)')) },
            ],
          },
          dotnet: {
            file: 'OrderEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapGet("/", async (int limit, int offset, AppDb db) =>
    await db.Orders.OrderBy(o => o.Id)
        .Skip(offset).Take(limit)              // limit=1000000 accepted ||| limit=1000000 kabul ediliyor
        .ToListAsync());`,
            fixed: `
group.MapGet("/", async (int? limit, long? after, AppDb db, CancellationToken ct) =>
{
    var take = Math.Clamp(limit ?? 20, 1, 100);          // never more than 100 ||| asla 100'den fazla değil
    var q = db.Orders.AsNoTracking().OrderBy(o => o.Id);
    if (after is long id) q = (IOrderedQueryable<Order>)q.Where(o => o.Id > id);   // keyset paging ||| keyset sayfalama
    return await q.Take(take).ToListAsync(ct);
});
// Npgsql: "Command Timeout=5" in the connection string caps every query. ||| Npgsql: bağlantı cümlesindeki "Command Timeout=5" her sorguyu sınırlar.`,
            derived: [
              { title: T('?limit=1000000', '?limit=1000000'), broken: crash(T('1M tracked entities, ≈ <strong>1.2 GB</strong>, request ≈ 8 s', '1M takip edilen entity, ≈ <strong>1,2 GB</strong>, istek ≈ 8 sn')), fixed: good(T('Clamped to 100 rows, ≈ 4 ms', '100 satıra kırpıldı, ≈ 4 ms')) },
            ],
          },
          react: {
            file: 'components/OrdersTable.tsx',
            lang: 'tsx',
            broken: `
// "Show all" = ask the API for everything and render it. ||| "Hepsini göster" = API'den her şeyi iste ve çiz.
const { data } = useQuery({
  queryKey: ['orders', 'all'],
  queryFn: () => api.get<Order[]>('/orders?limit=100000'),
});
return <table>{data?.map((o) => <OrderRow key={o.id} order={o} />)}</table>;`,
            fixed: `
const q = useInfiniteQuery({
  queryKey: ['orders'],
  queryFn: ({ pageParam }) => api.get<Page<Order>>(\`/orders?limit=50&cursor=\${pageParam ?? ''}\`),
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (last) => last.nextCursor,
});
const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
// Virtual list (Case 09): only visible rows are in the DOM; next page loads near the bottom. ||| Sanal liste (Case 09): DOM'da sadece görünen satırlar var; alta yaklaşınca sonraki sayfa yükleniyor.
return <VirtualTable rows={rows} onEndReached={() => q.hasNextPage && q.fetchNextPage()} />;`,
            derived: [
              { title: T('Open the orders page', 'Siparişler sayfasını aç'), broken: bad(T('≈ 40 MB JSON, tab frozen ≈ 9 s', '≈ 40 MB JSON, sekme ≈ 9 sn donuk')), fixed: good(T('50 rows in ≈ 120 ms, more on scroll', '≈ 120 ms\'de 50 satır, kaydırınca devamı')) },
            ],
          },
        },
        takeaways: [
          { title: T('The server sets the maximum', 'Maksimumu sunucu belirler'), text: T('The frontend sending limit=20 means nothing; an attacker calls the API directly. Validate and cap every size parameter on the server.', 'Frontend\'in limit=20 göndermesi hiçbir şey ifade etmez; saldırgan API\'yi doğrudan çağırır. Her boyut parametresini sunucuda doğrula ve sınırla.') },
          { title: T('Cursor beats deep offset', 'Cursor derin offset\'ten iyidir'), text: T('A large offset makes the database read and throw away rows. "Rows after this id" uses the index and stays fast on any page.', 'Büyük bir offset veritabanına satırları okuyup attırır. "Bu id\'den sonraki satırlar" index\'i kullanır ve her sayfada hızlı kalır.') },
          { title: T('A safety net in the database', 'Veritabanında bir güvenlik ağı'), text: T('A statement timeout stops any query you forgot to bound after a few seconds, instead of letting it run for minutes.', 'Statement timeout, sınırlamayı unuttuğun her sorguyu dakikalarca çalıştırmak yerine birkaç saniye sonra durdurur.') },
        ],
      },

      {
        id: 'ratelimit',
        title: T('Rate limiting a login endpoint', 'Giriş endpoint\'ine rate limit'),
        problem: T(
          'The login endpoint has no limit on attempts. A script tries 10,000 passwords against one account, and because every attempt runs a slow bcrypt hash on purpose, the CPU is busy hashing passwords instead of serving real users.',
          'Giriş endpoint\'inde deneme sınırı yok. Bir script tek bir hesaba 10.000 şifre deniyor; her deneme bilerek yavaş bir bcrypt hash\'i çalıştırdığı için CPU gerçek kullanıcılara hizmet etmek yerine şifre hash\'lemekle meşgul.',
        ),
        stacks: {
          nest: {
            file: 'auth.controller.ts',
            lang: 'typescript',
            broken: `
@Post('login')
async login(@Body() dto: LoginDto) {
  const user = await this.users.findByEmail(dto.email);
  // ≈ 250 ms of CPU per attempt, unlimited attempts. ||| Deneme başına ≈ 250 ms CPU, sınırsız deneme.
  const ok = user && (await bcrypt.compare(dto.password, user.passwordHash));
  if (!ok) throw new UnauthorizedException();
  return this.tokens.issue(user);
}`,
            fixed: `
// app.module.ts: one shared counter for all instances (Redis), 100/min by default. ||| app.module.ts: bütün instance'lar için ortak sayaç (Redis), varsayılan dakikada 100.
ThrottlerModule.forRoot({
  throttlers: [{ ttl: 60_000, limit: 100 }],
  storage: new ThrottlerStorageRedisService(redis),
});
// main.ts: app.set('trust proxy', 1), so the client IP is read from the load balancer. ||| main.ts: app.set('trust proxy', 1); istemci IP'si load balancer'dan okunur.

@Throttle({ default: { limit: 5, ttl: 60_000 } })     // per IP: 5 attempts a minute ||| IP başına: dakikada 5 deneme
@Post('login')
async login(@Body() dto: LoginDto) {
  // Per ACCOUNT too, so changing IPs doesn't help the attacker. ||| HESAP başına da; IP değiştirmek saldırgana yardım etmez.
  if (await this.attempts.tooMany(\`login:\${dto.email.toLowerCase()}\`, 10, '15m')) {
    throw new HttpException('Too many attempts, try again later', 429);
  }
  const user = await this.users.findByEmail(dto.email);
  const ok = user && (await bcrypt.compare(dto.password, user.passwordHash));
  if (!ok) throw new UnauthorizedException();
  return this.tokens.issue(user);
}`,
            derived: [
              { title: T('Script: 10,000 attempts in a minute from one IP', 'Script: tek IP\'den bir dakikada 10.000 deneme'), broken: crash(T('All 10,000 hashed: CPU <strong>100%</strong>, real logins wait ≈ 4 s', '10.000\'inin hepsi hash\'lendi: CPU <strong>%100</strong>, gerçek girişler ≈ 4 sn bekliyor')), fixed: good(T('5 hashed, 9,995 get <strong>429</strong> in ≈ 1 ms with Retry-After', '5 tanesi hash\'lendi, 9.995 tanesi ≈ 1 ms\'de Retry-After ile <strong>429</strong> aldı')) },
              { title: T('Botnet: 200 IPs, same account', 'Botnet: 200 IP, aynı hesap'), broken: bad(T('Unlimited guesses against the account', 'Hesaba sınırsız tahmin')), fixed: good(T('Account limit: 10 guesses per 15 min in total', 'Hesap limiti: toplamda 15 dakikada 10 tahmin')) },
              { title: T('4 API instances, in-memory counter instead of Redis', '4 API instance\'ı, Redis yerine bellek içi sayaç'), broken: bad(T('No limit at all', 'Hiç limit yok')), fixed: good(T('Shared counter: 5/min really means 5 (in memory it would be 20)', 'Ortak sayaç: dakikada 5 gerçekten 5 (bellekte olsa 20 olurdu)')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
app.MapPost("/login", async (LoginRequest req, AuthService auth) =>
    await auth.Login(req) is { } token ? Results.Ok(token) : Results.Unauthorized());
// No limiter: every attempt costs a password hash. ||| Limit yok: her deneme bir şifre hash'ine mal oluyor.`,
            fixed: `
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    o.OnRejected = (ctx, _) =>
    {
        ctx.HttpContext.Response.Headers.RetryAfter = "60";      // tell the client when to retry ||| istemciye ne zaman tekrar deneyeceğini söyle
        return ValueTask.CompletedTask;
    };
    o.AddPolicy("login", http => RateLimitPartition.GetTokenBucketLimiter(
        http.Connection.RemoteIpAddress?.ToString() ?? "unknown",   // after UseForwardedHeaders ||| UseForwardedHeaders'tan sonra
        _ => new TokenBucketRateLimiterOptions
        {
            TokenLimit = 5, TokensPerPeriod = 5,
            ReplenishmentPeriod = TimeSpan.FromMinutes(1), QueueLimit = 0,
        }));
});

app.UseForwardedHeaders();
app.UseRateLimiter();
app.MapPost("/login", Login).RequireRateLimiting("login");`,
            derived: [
              { title: T('10,000 attempts in a minute from one IP', 'Tek IP\'den bir dakikada 10.000 deneme'), broken: crash(T('Thread pool busy hashing, p95 of all endpoints ≈ 3 s', 'Thread pool hash\'lemekle meşgul, bütün endpoint\'lerin p95\'i ≈ 3 sn')), fixed: good(T('5 allowed, the rest <strong>429</strong> + Retry-After: 60', '5\'ine izin verildi, gerisi <strong>429</strong> + Retry-After: 60')) },
            ],
          },
          react: {
            file: 'components/LoginForm.tsx',
            lang: 'tsx',
            broken: `
async function onSubmit(values: LoginValues) {
  try {
    await api.post('/login', values);
  } catch (e) {
    // Every error looks the same; a 429 is retried right away. ||| Her hata aynı görünüyor; 429 hemen tekrar deneniyor.
    setTimeout(() => onSubmit(values), 500);
  }
}`,
            fixed: `
async function onSubmit(values: LoginValues) {
  const res = await fetch('/api/login', { method: 'POST', body: JSON.stringify(values) });
  if (res.status === 429) {
    const wait = Number(res.headers.get('Retry-After') ?? 60);
    setBlockedUntil(Date.now() + wait * 1000);        // disable the button, show a countdown ||| butonu kapat, geri sayım göster
    setError(\`Too many attempts. Try again in \${wait} seconds.\`);
    return;                                           // no automatic retry ||| otomatik tekrar deneme yok
  }
  if (res.status === 401) return setError('Email or password is wrong.');
  router.push('/dashboard');
}`,
            derived: [
              { title: T('User hits the limit', 'Kullanıcı limite takılıyor'), broken: bad(T('Silent retry every 500 ms: <strong>120</strong> more 429s a minute, button looks broken', 'Her 500 ms\'de sessiz tekrar: dakikada <strong>120</strong> 429 daha, buton bozuk görünüyor')), fixed: good(T('"Try again in 60 seconds" + countdown, 0 extra requests', '"60 saniye sonra tekrar dene" + geri sayım, 0 ek istek')) },
            ],
          },
        },
        takeaways: [
          { title: T('Count by more than one key', 'Birden fazla anahtarla say'), text: T('IP for anonymous traffic, user and tenant when logged in, and the target account on login. An attacker can change IPs but not the account they are attacking.', 'Anonim trafik için IP, giriş yapılmışsa kullanıcı ve tenant, girişte ise hedef hesap. Saldırgan IP değiştirebilir ama saldırdığı hesabı değiştiremez.') },
          { title: T('One counter for all instances', 'Bütün instance\'lar için tek sayaç'), text: T('An in-memory limit on 4 instances is 4 times the limit. Keep sensitive counters in Redis, and read the real client IP from a trusted proxy.', '4 instance\'ta bellek içi bir limit, limitin 4 katıdır. Hassas sayaçları Redis\'te tut ve gerçek istemci IP\'sini güvendiğin bir proxy\'den oku.') },
          { title: T('429 with Retry-After', 'Retry-After ile 429'), text: T('Tell the client when to come back, and make your own frontend respect it instead of retrying immediately.', 'İstemciye ne zaman geri gelebileceğini söyle ve kendi frontend\'inin hemen tekrar denemek yerine buna uymasını sağla.') },
        ],
      },

      {
        id: 'redos',
        title: T('ReDoS: one string, one stuck server', 'ReDoS: tek metin, kilitlenen sunucu'),
        problem: T(
          'The sign-up form checks the email with a regex that contains a repetition inside a repetition. A 40-character string that almost matches makes the regex engine try billions of combinations, and in Node the whole server waits while it does.',
          'Kayıt formu e-postayı, içinde tekrar içinde tekrar olan bir regex ile kontrol ediyor. Neredeyse eşleşen 40 karakterlik bir metin, regex motoruna milyarlarca kombinasyon denetiyor ve Node\'da bu sırada bütün sunucu bekliyor.',
        ),
        stacks: {
          nest: {
            file: 'signup.dto.ts',
            lang: 'typescript',
            broken: `
// ([a-zA-Z0-9]+[._-]?)+ has the same shape as (a+)+  → catastrophic backtracking ||| ([a-zA-Z0-9]+[._-]?)+ ile (a+)+ aynı yapıda → felaket backtracking
const EMAIL = /^([a-zA-Z0-9]+[._-]?)+@[a-zA-Z0-9]+\\.[a-z]{2,}$/;

export class SignupDto {
  @Matches(EMAIL)                       // no length limit before the regex ||| regex'ten önce uzunluk sınırı yok
  email: string;
}`,
            fixed: `
export const SignupSchema = z.object({
  email: z
    .string()
    .max(254)                            // 1) length first: short input can't explode ||| 1) önce uzunluk: kısa girdi patlayamaz
    .email(),                            // 2) a tested validator instead of a home-made regex ||| 2) ev yapımı regex yerine test edilmiş bir doğrulayıcı
});

// 3) If a complex pattern is really needed, run it on RE2 (linear time, no backtracking). ||| 3) Karmaşık bir desen gerçekten gerekiyorsa RE2'de çalıştır (lineer süre, backtracking yok).
import RE2 from 're2';
const SKU = new RE2('^([A-Z0-9]+-?)+$');
// 4) CI: eslint-plugin-regexp flags nested quantifiers. ||| 4) CI: eslint-plugin-regexp iç içe tekrarları işaretler.`,
            derived: [
              { title: T('email = "a" × 32 + "!"', 'email = "a" × 32 + "!"'), broken: crash(T('Regex runs ≈ <strong>40 s</strong>; event loop blocked, every request waits', 'Regex ≈ <strong>40 sn</strong> çalışıyor; event loop bloklu, her istek bekliyor')), fixed: good(T('400 "invalid email" in &lt; 1 ms', '&lt; 1 ms\'de 400 "geçersiz e-posta"')) },
              { title: T('Same string, 10,000 "a"s', 'Aynı metin, 10.000 "a"'), broken: crash(T('Never finishes in practice', 'Pratikte hiç bitmiyor')), fixed: good(T('400 "too long" (max 254), no regex run', '400 "çok uzun" (max 254), regex hiç çalışmadı')) },
              { title: T('Valid email', 'Geçerli e-posta'), broken: good(T('≈ 0.01 ms', '≈ 0,01 ms')), fixed: good(T('≈ 0.01 ms', '≈ 0,01 ms')) },
            ],
          },
          dotnet: {
            file: 'SignupValidator.cs',
            lang: 'csharp',
            broken: `
static readonly Regex Email =
    new(@"^([a-zA-Z0-9]+[._-]?)+@[a-zA-Z0-9]+\\.[a-z]{2,}$");   // no timeout ||| zaman aşımı yok

public static bool IsValid(string email) => Email.IsMatch(email);`,
            fixed: `
// .NET 7+: NonBacktracking runs in linear time; the timeout is a second safety net. ||| .NET 7+: NonBacktracking lineer sürede çalışır; zaman aşımı ikinci bir güvenlik ağıdır.
static readonly Regex Email = new(
    @"^([a-zA-Z0-9]+[._-]?)+@[a-zA-Z0-9]+\\.[a-z]{2,}$",
    RegexOptions.NonBacktracking,
    TimeSpan.FromMilliseconds(100));

public static bool IsValid(string email) =>
    email.Length <= 254 && Email.IsMatch(email);      // length first ||| önce uzunluk`,
            derived: [
              { title: T('"a" × 32 + "!"', '"a" × 32 + "!"'), broken: crash(T('One thread-pool thread stuck ≈ 40 s; a few requests → thread pool starvation', 'Bir thread pool thread\'i ≈ 40 sn takılı; birkaç istek → thread pool tükenmesi')), fixed: good(T('No match in ≈ 0.02 ms', '≈ 0,02 ms\'de eşleşme yok')) },
            ],
          },
          react: {
            file: 'components/SignupForm.tsx',
            lang: 'tsx',
            broken: `
const EMAIL = /^([a-zA-Z0-9]+[._-]?)+@[a-zA-Z0-9]+\\.[a-z]{2,}$/;

<input
  name="email"
  // Runs on every keystroke and on paste. ||| Her tuş vuruşunda ve yapıştırmada çalışıyor.
  onChange={(e) => setValid(EMAIL.test(e.target.value))}
/>`,
            fixed: `
// The same zod schema as the backend (max(254) before email()). ||| Backend'le aynı zod şeması (email()'den önce max(254)).
<input
  name="email"
  maxLength={254}
  onChange={(e) => setValid(SignupSchema.shape.email.safeParse(e.target.value).success)}
/>
// UX only: the server validates again. ||| Sadece UX: sunucu tekrar doğrular.`,
            derived: [
              { title: T('User pastes a long string without "@"', 'Kullanıcı "@" olmayan uzun bir metin yapıştırıyor'), broken: crash(T('Tab frozen, "Page unresponsive" dialog', 'Sekme donuyor, "Sayfa yanıt vermiyor" penceresi')), fixed: good(T('Input capped at 254 chars, instant feedback', 'Girdi 254 karakterde kesiliyor, anında geri bildirim')) },
            ],
          },
        },
        takeaways: [
          { title: T('Length before regex', 'Regex\'ten önce uzunluk'), text: T('Backtracking time explodes with input length. A max length check makes even a bad regex harmless in practice.', 'Backtracking süresi girdi uzunluğuyla katlanarak artar. Bir maksimum uzunluk kontrolü, kötü bir regex\'i bile pratikte zararsız yapar.') },
          { title: T('Spot the shape', 'Yapıyı tanı'), text: T('A repetition inside a repetition, like (a+)+ or (\\w+\\s?)*, is the warning sign. Let a linter find them for you.', '(a+)+ ya da (\\w+\\s?)* gibi tekrar içinde tekrar, uyarı işaretidir. Bunları senin yerine bir linter bulsun.') },
          { title: T('Linear engines exist', 'Lineer motorlar var'), text: T('RE2 in Node and NonBacktracking in .NET can\'t backtrack catastrophically. JavaScript has no regex timeout, so this matters most in Node.', 'Node\'da RE2 ve .NET\'te NonBacktracking felaket şekilde geri izleyemez. JavaScript\'te regex zaman aşımı yok; bu yüzden en çok Node\'da önemli.') },
        ],
      },

      {
        id: 'bombs',
        title: T('Decompression bombs: zip & image', 'Sıkıştırma bombaları: zip ve görsel'),
        problem: T(
          'The avatar upload accepts files up to 5 MB, and the bulk import accepts zips up to 10 MB. A 300 KB PNG that declares 30,000 × 30,000 pixels needs 3.6 GB to decode, and a 42 KB zip can expand to petabytes. The size limit checks the wrong number.',
          'Avatar yükleme 5 MB\'a kadar dosya, toplu içe aktarma 10 MB\'a kadar zip kabul ediyor. 30.000 × 30.000 piksel olduğunu söyleyen 300 KB\'lık bir PNG\'yi açmak için 3,6 GB gerekir; 42 KB\'lık bir zip petabaytlara açılabilir. Boyut sınırı yanlış sayıyı kontrol ediyor.',
        ),
        stacks: {
          nest: {
            file: 'avatar.service.ts',
            lang: 'typescript',
            broken: `
async saveAvatar(file: Express.Multer.File) {        // multer limit: 5 MB ||| multer sınırı: 5 MB
  // Decodes the full image into memory, whatever its pixel size. ||| Görseli piksel boyutu ne olursa olsun tamamen belleğe açıyor.
  const thumb = await sharp(file.buffer, { limitInputPixels: false })
    .resize(256, 256)
    .toBuffer();
  return this.storage.put(\`avatars/\${randomUUID()}.webp\`, thumb);
}`,
            fixed: `
const MAX_PIXELS = 40_000_000;                         // 40 MP is plenty for an avatar ||| avatar için 40 MP fazlasıyla yeterli

async saveAvatar(file: Express.Multer.File) {
  // Reads only the header: width/height without decoding. ||| Sadece header okunuyor: açmadan genişlik/yükseklik.
  const { width = 0, height = 0, format } = await sharp(file.buffer).metadata();
  if (!['jpeg', 'png', 'webp'].includes(format ?? '')) throw new BadRequestException('Unsupported image');
  if (width * height > MAX_PIXELS) throw new BadRequestException('Image dimensions too large');

  const thumb = await sharp(file.buffer, { limitInputPixels: MAX_PIXELS })   // second safety net ||| ikinci güvenlik ağı
    .resize(256, 256)
    .toBuffer();
  return this.storage.put(\`avatars/\${randomUUID()}.webp\`, thumb);
}
// Zips: count bytes while extracting (stop at 200 MB / 1,000 entries), never trust the declared size. ||| Zip: açarken byte'ları say (200 MB / 1.000 dosyada dur), bildirilen boyuta asla güvenme.`,
            derived: [
              { title: T('300 KB PNG, 30,000 × 30,000 px', '300 KB PNG, 30.000 × 30.000 px'), broken: crash(T('Decode needs ≈ <strong>3.6 GB</strong> → process killed (OOM)', 'Açmak için ≈ <strong>3,6 GB</strong> gerekiyor → süreç öldürüldü (OOM)')), fixed: good(T('Header read in ≈ 1 ms → <strong>400</strong> "dimensions too large"', 'Header ≈ 1 ms\'de okundu → <strong>400</strong> "boyutlar çok büyük"')) },
              { title: T('42 KB nested zip (bulk import)', '42 KB iç içe zip (toplu içe aktarma)'), broken: crash(T('Extracts until the disk is full', 'Disk dolana kadar açıyor')), fixed: good(T('Stops at 200 MB written → 400 "archive too large"', '200 MB yazılınca duruyor → 400 "arşiv çok büyük"')) },
              { title: T('Normal 3 MB phone photo (12 MP)', 'Normal 3 MB telefon fotoğrafı (12 MP)'), broken: good(T('Thumbnail in ≈ 180 ms', '≈ 180 ms\'de thumbnail')), fixed: good(T('Thumbnail in ≈ 181 ms', '≈ 181 ms\'de thumbnail')) },
            ],
          },
          dotnet: {
            file: 'ImportService.cs',
            lang: 'csharp',
            broken: `
public async Task Import(Stream upload)               // request limit: 10 MB ||| istek sınırı: 10 MB
{
    using var zip = new ZipArchive(upload);
    // Extracts every entry fully, no matter how large it becomes. ||| Her girdiyi ne kadar büyük olursa olsun tamamen açıyor.
    zip.ExtractToDirectory(tempDir);
    await ProcessFiles(tempDir);
}`,
            fixed: `
const long MaxTotal = 200 * 1024 * 1024;              // 200 MB extracted ||| 200 MB açılmış
const int MaxEntries = 1_000;

public async Task Import(Stream upload, CancellationToken ct)
{
    using var zip = new ZipArchive(upload);
    if (zip.Entries.Count > MaxEntries) throw new BadHttpRequestException("Too many files");

    long total = 0;
    var buffer = new byte[81920];
    foreach (var entry in zip.Entries)
    {
        await using var src = entry.Open();
        await using var dst = File.Create(SafePath(tempDir, entry.FullName));   // also blocks "../" paths ||| "../" yollarını da engeller
        int n;
        while ((n = await src.ReadAsync(buffer, ct)) > 0)
        {
            total += n;                                // count what is REALLY written ||| GERÇEKTEN yazılanı say
            if (total > MaxTotal) throw new BadHttpRequestException("Archive too large");
            await dst.WriteAsync(buffer.AsMemory(0, n), ct);
        }
    }
    await ProcessFiles(tempDir, ct);
}`,
            derived: [
              { title: T('42 KB zip bomb', '42 KB zip bombası'), broken: crash(T('Disk full, other services on the host fail', 'Disk doldu, sunucudaki diğer servisler hata veriyor')), fixed: good(T('Stopped at 200 MB → 400', '200 MB\'ta durdu → 400')) },
            ],
          },
          react: {
            file: 'components/AvatarPicker.tsx',
            lang: 'tsx',
            broken: `
function onPick(file: File) {
  if (file.size > 5 * 1024 * 1024) return setError('Max 5 MB');
  // The browser decodes the whole image for the preview. ||| Tarayıcı önizleme için görselin tamamını açıyor.
  setPreview(URL.createObjectURL(file));
  upload(file);
}`,
            fixed: `
async function onPick(file: File) {
  if (file.size > 5 * 1024 * 1024) return setError('Max 5 MB');
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await img.decode().catch(() => null);
  if (img.naturalWidth * img.naturalHeight > 40_000_000) {
    URL.revokeObjectURL(img.src);
    return setError('Image is too large (max 40 megapixels).');
  }
  setPreview(img.src);
  upload(file);
}
// UX only: the server checks the dimensions again. ||| Sadece UX: sunucu boyutları tekrar kontrol eder.`,
            derived: [
              { title: T('User picks a 30,000 × 30,000 image', 'Kullanıcı 30.000 × 30.000 bir görsel seçiyor'), broken: bad(T('Preview tab uses GBs of memory, may crash', 'Önizleme sekmesi GB\'larca bellek kullanıyor, çökebilir')), fixed: good(T('"Image is too large" before uploading', 'Yüklemeden önce "Görsel çok büyük"')) },
            ],
          },
        },
        takeaways: [
          { title: T('Check the decoded size', 'Açılmış boyutu kontrol et'), text: T('File size limits check the compressed bytes. What hurts you is the size after decoding: pixels × 4 for images, extracted bytes for archives.', 'Dosya boyutu sınırları sıkıştırılmış byte\'ları kontrol eder. Sana zarar veren, açıldıktan sonraki boyuttur: görsellerde piksel × 4, arşivlerde açılmış byte\'lar.') },
          { title: T('Read the header, count the bytes', 'Header\'ı oku, byte\'ları say'), text: T('Image dimensions are in the header and can be read without decoding. For zips, count real bytes while extracting; the declared sizes can lie.', 'Görsel boyutları header\'dadır ve açmadan okunabilir. Zip\'lerde açarken gerçek byte\'ları say; bildirilen boyutlar yalan olabilir.') },
          { title: T('Don\'t switch the guards off', 'Korumaları kapatma'), text: T('sharp\'s limitInputPixels exists for this. Setting it to false to "fix" a large-image error removes the protection.', 'sharp\'ın limitInputPixels\'i tam bunun için var. Büyük görsel hatasını "düzeltmek" için onu false yapmak korumayı kaldırır.') },
        ],
      },

      {
        id: 'slowloris',
        title: T('Slowloris & slow clients', 'Slowloris ve yavaş istemciler'),
        problem: T(
          'An attacker opens 1,000 connections and sends one header line every 10 seconds on each, so no request ever completes. The server keeps every connection open, waiting, until its connection limit is full and real users can\'t get in.',
          'Saldırgan 1.000 bağlantı açıyor ve her birinde her 10 saniyede bir header satırı gönderiyor; hiçbir istek tamamlanmıyor. Sunucu her bağlantıyı beklemek için açık tutuyor; sonunda bağlantı sınırı doluyor ve gerçek kullanıcılar giremiyor.',
        ),
        stacks: {
          nest: {
            file: 'main.ts',
            lang: 'typescript',
            broken: `
const app = await NestFactory.create(AppModule);
const server = app.getHttpServer();
server.maxConnections = 1000;
// "Big uploads time out", so the limits were switched off. ||| "Büyük yüklemeler zaman aşımına uğruyor" diye sınırlar kapatıldı.
server.headersTimeout = 0;
server.requestTimeout = 0;
await app.listen(3000);                // facing the internet directly ||| doğrudan internete açık`,
            fixed: `
const app = await NestFactory.create(AppModule, { bodyParser: false });
app.useBodyParser('json', { limit: '100kb' });
const server = app.getHttpServer();
server.maxConnections = 1000;
server.headersTimeout = 10_000;        // all headers within 10 s ||| bütün header'lar 10 sn içinde
server.requestTimeout = 30_000;        // whole request within 30 s ||| isteğin tamamı 30 sn içinde
await app.listen(3000);
// Large files don't pass through the API: the browser uploads to S3 with a presigned URL. ||| Büyük dosyalar API'den geçmiyor: tarayıcı presigned URL ile S3'e yüklüyor.
// In production, nginx / ALB in front buffers slow clients before they reach Node. ||| Production'da öndeki nginx / ALB yavaş istemcileri Node'a ulaşmadan tamponlar.`,
            derived: [
              { title: T('1,000 slowloris connections from one laptop', 'Tek dizüstünden 1.000 slowloris bağlantısı'), broken: crash(T('All 1,000 slots held forever → real users <strong>refused</strong>', '1.000 yerin hepsi sonsuza kadar tutuluyor → gerçek kullanıcılar <strong>reddediliyor</strong>')), fixed: good(T('Each slow connection closed after 10 s → slots free again', 'Her yavaş bağlantı 10 sn sonra kapanıyor → yerler tekrar boşalıyor')) },
              { title: T('Real user, 50 MB video upload on 3G', 'Gerçek kullanıcı, 3G\'de 50 MB video yükleme'), broken: bad(T('Holds an API connection ≈ 8 min', 'Bir API bağlantısını ≈ 8 dk tutuyor')), fixed: good(T('Goes to S3 directly; API sees one short "upload done" call', 'Doğrudan S3\'e gidiyor; API sadece kısa bir "yükleme bitti" çağrısı görüyor')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
builder.WebHost.ConfigureKestrel(k =>
{
    // Kestrel's safe defaults, switched off "for big uploads". ||| Kestrel'in güvenli varsayılanları, "büyük yüklemeler için" kapatıldı.
    k.Limits.MinRequestBodyDataRate = null;
    k.Limits.MaxRequestBodySize = null;
    k.Limits.RequestHeadersTimeout = TimeSpan.FromMinutes(10);
});`,
            fixed: `
builder.WebHost.ConfigureKestrel(k =>
{
    k.Limits.RequestHeadersTimeout = TimeSpan.FromSeconds(15);
    k.Limits.MinRequestBodyDataRate = new MinDataRate(bytesPerSecond: 240, gracePeriod: TimeSpan.FromSeconds(5));
    k.Limits.MaxRequestBodySize = 1 * 1024 * 1024;     // 1 MB for normal endpoints ||| normal endpoint'ler için 1 MB
    k.Limits.MaxConcurrentConnections = 5_000;
});
// One upload endpoint may raise its own limit: [RequestSizeLimit(50_000_000)]. ||| Tek bir yükleme endpoint'i kendi sınırını yükseltebilir: [RequestSizeLimit(50_000_000)].`,
            derived: [
              { title: T('Client sends the body at 10 bytes/s', 'İstemci gövdeyi saniyede 10 byte ile gönderiyor'), broken: crash(T('Connection held indefinitely', 'Bağlantı süresiz tutuluyor')), fixed: good(T('Dropped after the 5 s grace period (below 240 B/s)', '5 sn tolerans süresinden sonra kesiliyor (240 B/s altında)')) },
            ],
          },
          react: {
            file: 'hooks/useUpload.ts',
            lang: 'tsx',
            broken: `
async function upload(file: File) {
  const body = new FormData();
  body.append('file', file);
  // The whole file streams through the API server, at the user's network speed. ||| Dosyanın tamamı kullanıcının ağ hızında API sunucusundan geçiyor.
  await fetch('/api/videos', { method: 'POST', body });
}`,
            fixed: `
async function upload(file: File) {
  // 1) Ask the API for a short-lived presigned URL (small, fast request). ||| 1) API'den kısa ömürlü bir presigned URL iste (küçük, hızlı istek).
  const { url, key } = await api.post('/api/videos/upload-url', { size: file.size, type: file.type });
  // 2) Upload straight to S3; slow networks never touch the API. ||| 2) Doğrudan S3'e yükle; yavaş ağlar API'ye hiç dokunmuyor.
  await fetch(url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
  // 3) Tell the API it's done. ||| 3) API'ye bittiğini söyle.
  await api.post('/api/videos', { key });
}`,
            derived: [
              { title: T('200 users upload videos on mobile at once', '200 kullanıcı aynı anda mobilden video yüklüyor'), broken: bad(T('200 API connections busy for minutes', '200 API bağlantısı dakikalarca meşgul')), fixed: good(T('API handles 400 short calls, uploads go to S3', 'API 400 kısa çağrı karşılıyor, yüklemeler S3\'e gidiyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('A deadline for every stage', 'Her aşamaya bir süre sınırı'), text: T('Headers, body and idle keep-alive each need a timeout. A connection that can stay open forever is a slot an attacker can hold for free.', 'Header\'lar, gövde ve boştaki keep-alive her biri bir zaman aşımına ihtiyaç duyar. Sonsuza kadar açık kalabilen bir bağlantı, saldırganın bedavaya tutabileceği bir yerdir.') },
          { title: T('Don\'t disable the defaults', 'Varsayılanları kapatma'), text: T('Kestrel and modern Node have sensible limits. Raise them for one upload endpoint if needed, never switch them off globally.', 'Kestrel\'in ve modern Node\'un mantıklı sınırları var. Gerekirse tek bir yükleme endpoint\'i için yükselt, asla her yerde kapatma.') },
          { title: T('Let something else wait', 'Beklemeyi başkası yapsın'), text: T('A reverse proxy buffers slow clients, and presigned uploads send big files straight to storage, so your app only sees short, complete requests.', 'Reverse proxy yavaş istemcileri tamponlar, presigned yüklemeler de büyük dosyaları doğrudan depolamaya gönderir; uygulaman sadece kısa ve tamamlanmış istekler görür.') },
        ],
      },
    ],
  });
})();
