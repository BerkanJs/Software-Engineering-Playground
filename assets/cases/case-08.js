/* Case 08: Caching. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '08',
    title: T('Caching', 'Caching'),
    summary: T(
      'The fastest request is the one you never send. But every cache is a copy, and copies go stale, leak to the wrong user, or all expire at the same moment.',
      'En hızlı istek hiç atılmayan istektir. Ama her cache bir kopyadır; kopyalar bayatlar, yanlış kullanıcıya sızar ya da hepsi aynı anda düşer.',
    ),
    rule: T(
      'Before adding a cache, answer three questions: How stale may it be? Who may see it? How is it cleared? Every cache has a TTL, a key that contains everything the response depends on, and protection against stampedes.',
      'Cache koymadan önce üç soruyu cevapla: Ne kadar eski olabilir? Kim görebilir? Nasıl temizlenir? Her cache\'in bir TTL\'i, cevabın bağlı olduğu her şeyi içeren bir key\'i ve stampede\'e karşı koruması olmalı.',
    ),

    topics: [
      {
        id: 'cache-control',
        title: T('Cache-Control on personal data', 'Kişisel veride Cache-Control'),
        problem: T(
          'A response that depends on the logged-in user is marked <code>public</code>. The CDN stores the first user\'s "my orders" page and serves it to everyone who asks for the same URL.',
          'Giriş yapmış kullanıcıya bağlı bir cevap <code>public</code> işaretleniyor. CDN ilk kullanıcının "siparişlerim" sayfasını saklıyor ve aynı URL\'i isteyen herkese onu veriyor.',
        ),
        stacks: {
          nest: {
            file: 'orders.controller.ts',
            lang: 'typescript',
            broken: `
@Get('me/orders')
@Header('Cache-Control', 'public, max-age=300')   // "it's slow, let the CDN cache it" ||| "yavaş, CDN cache'lesin"
async myOrders(@CurrentUser() user: User) {
  return this.orders.findByUser(user.id);
}`,
            fixed: `
@Get('me/orders')
@Header('Cache-Control', 'private, no-cache')     // browser only, revalidate every time ||| sadece tarayıcı, her seferinde doğrula
async myOrders(@CurrentUser() user: User, @Res({ passthrough: true }) res: Response) {
  const orders = await this.orders.findByUser(user.id);
  res.setHeader('ETag', etagOf(orders));            // cheap 304s when nothing changed ||| değişmediyse ucuz 304
  return orders;
}

// Public, identical-for-everyone data is where the CDN belongs: ||| CDN'in yeri herkese aynı olan veridir:
@Get('categories')
@Header('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
categories() { return this.catalog.categories(); }`,
            derived: [
              { title: T('Ali opens /me/orders, then Ayşe opens the same URL', 'Ali /me/orders açıyor, sonra Ayşe aynı URL\'i açıyor'), broken: crash(T('CDN HIT: <strong>Ayşe sees Ali\'s orders</strong> for 5 minutes', 'CDN HIT: <strong>Ayşe 5 dakika boyunca Ali\'nin siparişlerini görüyor</strong>')), fixed: good(T('CDN bypassed; each user gets their own orders', 'CDN atlanıyor; her kullanıcı kendi siparişlerini alıyor')) },
              { title: T('Ali reloads, nothing changed', 'Ali yeniliyor, hiçbir şey değişmedi'), broken: good(T('Served from cache', 'Cache\'ten geldi')), fixed: good(T('<code>304 Not Modified</code>, no body', '<code>304 Not Modified</code>, gövde yok')) },
            ],
          },
          dotnet: {
            file: 'OrderEndpoints.cs',
            lang: 'csharp',
            broken: `
// Output caching keyed by path only: the first user's response is reused for everyone. ||| Sadece path'e göre output cache: ilk kullanıcının cevabı herkese tekrar kullanılıyor.
builder.Services.AddOutputCache(o => o.AddBasePolicy(p => p.Expire(TimeSpan.FromMinutes(5))));

group.MapGet("/me/orders", (ClaimsPrincipal user, OrderService orders) =>
        orders.ForUser(user.GetId()))
    .CacheOutput()
    .WithMetadata(new ResponseCacheAttribute { Duration = 300, Location = ResponseCacheLocation.Any });`,
            fixed: `
group.MapGet("/me/orders", async (ClaimsPrincipal user, OrderService orders, HttpResponse res) =>
{
    res.Headers.CacheControl = "private, no-cache";   // no shared caches ||| paylaşılan cache yok
    return await orders.ForUser(user.GetId());
});
// If you do cache it on the server, vary by the user: ||| Sunucuda cache'leyeceksen kullanıcıya göre ayır:
//   .CacheOutput(p => p.VaryByValue(ctx => new("user", ctx.User.GetId())))
// Note: the default output-cache policy already skips authenticated requests. ||| Not: varsayılan output-cache policy kimliği doğrulanmış istekleri zaten atlar.`,
            derived: [
              { title: T('Ali opens /me/orders, then Ayşe opens the same URL', 'Ali /me/orders açıyor, sonra Ayşe aynı URL\'i açıyor'), broken: crash(T('Ayşe receives Ali\'s cached response', 'Ayşe, Ali\'nin cache\'lenmiş cevabını alıyor')), fixed: good(T('Each user gets their own orders', 'Her kullanıcı kendi siparişlerini alıyor')) },
            ],
          },
          react: {
            file: 'app/account/orders/page.tsx (Next.js)',
            lang: 'tsx',
            broken: `
// Forced static so the page is "fast": rendered once, served to everyone. ||| "Hızlı" olsun diye zorla statik: bir kez render edilip herkese veriliyor.
export const dynamic = 'force-static';

export default async function OrdersPage() {
  const user = await getSessionUser();            // whoever triggered the build/revalidation ||| build'i/revalidation'ı kim tetiklediyse o
  const orders = await getOrders(user.id);
  return <OrderList orders={orders} />;
}`,
            fixed: `
import { cookies } from 'next/headers';

// Reading cookies makes the page dynamic: rendered per request, never shared. ||| Cookie okumak sayfayı dinamik yapar: istek başına render, asla paylaşılmaz.
export default async function OrdersPage() {
  const session = (await cookies()).get('session')?.value;
  const user = await getSessionUser(session);
  const orders = await getOrders(user.id);
  return <OrderList orders={orders} />;
}
// Cache what is the same for everyone (e.g. the product catalogue), not this. ||| Bunu değil, herkese aynı olanı cache'le (ör. ürün kataloğu).`,
            derived: [
              { title: T('Two different users open /account/orders', 'İki farklı kullanıcı /account/orders açıyor'), broken: crash(T('Both see the orders of whoever rendered the page first', 'İkisi de sayfayı ilk render edenin siparişlerini görüyor')), fixed: good(T('Each sees their own orders', 'Her biri kendi siparişlerini görüyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Default to private', 'Varsayılan private olsun'), text: T('Anything that depends on a cookie or <code>Authorization</code> header is <code>private</code> or <code>no-store</code>. <code>public</code> is an explicit decision for data that is the same for everyone.', 'Cookie\'ye ya da <code>Authorization</code> header\'ına bağlı her şey <code>private</code> veya <code>no-store</code>\'dur. <code>public</code>, herkese aynı olan veri için bilinçli bir karardır.') },
          { title: T('no-cache ≠ no-store', 'no-cache ≠ no-store'), text: T('<code>no-cache</code> stores but revalidates (ETag → 304). <code>no-store</code> never stores. Sensitive data: <code>no-store</code>.', '<code>no-cache</code> saklar ama her seferinde doğrular (ETag → 304). <code>no-store</code> hiç saklamaz. Hassas veri: <code>no-store</code>.') },
          { title: T('A CDN leak is a breach', 'CDN sızıntısı bir veri ihlalidir'), text: T('A mis-set header shows personal data to strangers and is hard to clean up: you must purge every edge location.', 'Yanlış bir header kişisel veriyi yabancılara gösterir ve temizlemesi zordur: her edge lokasyonunu purge etmen gerekir.') },
        ],
      },

      {
        id: 'invalidation',
        title: T('Invalidation: delete, don\'t update', 'Invalidation: güncelleme, sil'),
        problem: T(
          'After a write, the code updates the cached copy too. Two concurrent writes can reach the cache in a different order than the database, and with no TTL the wrong value stays forever.',
          'Yazmadan sonra kod cache\'teki kopyayı da güncelliyor. Eşzamanlı iki yazma cache\'e veritabanından farklı sırada ulaşabilir ve TTL olmadığı için yanlış değer sonsuza kadar kalır.',
        ),
        stacks: {
          nest: {
            file: 'products.service.ts',
            lang: 'typescript',
            broken: `
async getProduct(id: string) {
  const hit = await this.redis.get(\`product:\${id}\`);
  if (hit) return JSON.parse(hit);
  const product = await this.repo.findOneByOrFail({ id });
  await this.redis.set(\`product:\${id}\`, JSON.stringify(product));   // no TTL ||| TTL yok
  return product;
}

async updatePrice(id: string, price: number) {
  const product = await this.repo.save({ id, price });
  await this.redis.set(\`product:\${id}\`, JSON.stringify(product));   // update the copy ||| kopyayı güncelle
  return product;
}`,
            fixed: `
async getProduct(id: string) {
  const key = \`product:v1:\${id}\`;                                    // versioned key ||| versiyonlu key
  const hit = await this.redis.get(key);
  if (hit) return productSchema.parse(JSON.parse(hit));
  const product = await this.repo.findOneByOrFail({ id });
  await this.redis.set(key, JSON.stringify(product), 'EX', 300 + randomInt(60)); // TTL + jitter
  return product;
}

async updatePrice(id: string, price: number) {
  const product = await this.repo.save({ id, price });
  await this.redis.del(\`product:v1:\${id}\`);   // delete: the next read loads the truth ||| sil: sonraki okuma doğruyu getirir
  return product;
}`,
            derived: [
              { title: T('Two admins change the price at the same time (DB ends with 79)', 'İki admin aynı anda fiyatı değiştiriyor (DB 79 ile bitiyor)'), broken: bad(T('Cache keeps <strong>99</strong> forever (writes reached Redis in the other order, no TTL)', 'Cache <strong>99</strong>\'u sonsuza kadar tutuyor (yazmalar Redis\'e ters sırada ulaştı, TTL yok)')), fixed: good(T('Key deleted; next read loads <strong>79</strong> from the DB', 'Key silindi; sonraki okuma DB\'den <strong>79</strong> getiriyor')) },
              { title: T('Nightly import updates prices with raw SQL', 'Gece çalışan import fiyatları düz SQL ile güncelliyor'), broken: bad(T('Old prices served indefinitely', 'Eski fiyatlar süresiz gösteriliyor')), fixed: good(T('Stale for at most ~5 min, then the TTL fixes it', 'En fazla ~5 dk eski, sonra TTL düzeltiyor')) },
            ],
          },
          dotnet: {
            file: 'ProductService.cs',
            lang: 'csharp',
            broken: `
public async Task UpdatePrice(string id, decimal price)
{
    var product = await db.Products.FindAsync(id);
    product!.Price = price;
    await db.SaveChangesAsync();
    // Update the copy, no expiration. ||| Kopyayı güncelle, süre yok.
    await cache.SetStringAsync($"product:{id}", JsonSerializer.Serialize(product));
}`,
            fixed: `
public async Task UpdatePrice(string id, decimal price)
{
    await db.Products.Where(p => p.Id == id)
        .ExecuteUpdateAsync(s => s.SetProperty(p => p.Price, price));
    await cache.RemoveAsync($"product:v1:{id}");          // delete on write ||| yazınca sil
}

// Reads always set an expiration: ||| Okumalar her zaman süre verir:
//   new DistributedCacheEntryOptions { AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(5) }
// .NET 9+: HybridCache.RemoveByTagAsync("products") for group invalidation. ||| .NET 9+: grup temizliği için HybridCache.RemoveByTagAsync("products").`,
            derived: [
              { title: T('Two concurrent price updates', 'Eşzamanlı iki fiyat güncellemesi'), broken: bad(T('Cache can hold the losing value forever', 'Cache kaybeden değeri sonsuza kadar tutabilir')), fixed: good(T('Next read loads the committed value', 'Sonraki okuma commit edilmiş değeri getiriyor')) },
            ],
          },
          react: {
            file: 'hooks/useUpdatePrice.ts',
            lang: 'tsx',
            broken: `
export function useUpdatePrice() {
  return useMutation({
    mutationFn: (v: { id: string; price: number }) => api.patch(\`/products/\${v.id}\`, v),
    // No invalidation: the list keeps showing the old price ||| Invalidation yok: liste eski fiyatı göstermeye devam ediyor
    // until staleTime/gcTime happen to expire. ||| ta ki staleTime/gcTime tesadüfen dolana kadar.
  });
}`,
            fixed: `
export function useUpdatePrice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; price: number }) => api.patch(\`/products/\${v.id}\`, v),
    onSettled: (_data, _err, v) => {
      queryClient.invalidateQueries({ queryKey: ['product', v.id] });
      queryClient.invalidateQueries({ queryKey: ['products'] });   // lists that show it ||| onu gösteren listeler
    },
  });
}`,
            derived: [
              { title: T('Admin changes the price and goes back to the list', 'Admin fiyatı değiştirip listeye dönüyor'), broken: bad(T('List shows the old price; the admin saves again', 'Liste eski fiyatı gösteriyor; admin tekrar kaydediyor')), fixed: good(T('List refetches and shows the new price', 'Liste yeniden çekiliyor ve yeni fiyatı gösteriyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Delete on write', 'Yazınca sil'), text: T('Deleting is always safe: the next read loads the truth. Updating the copy can race and leave the wrong value behind.', 'Silmek her zaman güvenlidir: sonraki okuma doğruyu getirir. Kopyayı güncellemek yarışa girip yanlış değeri bırakabilir.') },
          { title: T('TTL is insurance', 'TTL bir sigortadır'), text: T('There will be a write path that forgets to invalidate (scripts, manual SQL). A TTL bounds how long the damage lasts.', 'Invalidation\'ı unutan bir yazma yolu mutlaka olacak (script\'ler, elle SQL). TTL hasarın ne kadar süreceğini sınırlar.') },
          { title: T('Version your keys', 'Key\'lere versiyon ver'), text: T('<code>product:v1:…</code> → <code>v2</code> when the shape changes, so old entries are never parsed as the new format.', 'Yapı değişince <code>product:v1:…</code> → <code>v2</code>; böylece eski kayıtlar yeni formatta parse edilmez.') },
        ],
      },

      {
        id: 'stampede',
        title: T('Cache stampede', 'Cache stampede'),
        problem: T(
          'A 2-second query is cached for 5 minutes and requested 500 times a second. The moment the key expires, all 500 requests miss and run the same query at once. The database falls over and the cache never refills.',
          '2 saniyelik bir sorgu 5 dakika cache\'leniyor ve saniyede 500 kez isteniyor. Key düştüğü an 500 isteğin hepsi cache\'i bulamıyor ve aynı sorguyu aynı anda çalıştırıyor. Veritabanı çöküyor, cache hiç dolmuyor.',
        ),
        stacks: {
          nest: {
            file: 'home.service.ts',
            lang: 'typescript',
            broken: `
async popularProducts() {
  const hit = await this.redis.get('popular:v1');
  if (hit) return JSON.parse(hit);
  const rows = await this.slowPopularQuery();                 // 2 s ||| 2 sn
  await this.redis.set('popular:v1', JSON.stringify(rows), 'EX', 300);
  return rows;
}`,
            fixed: `
private readonly inFlight = new Map<string, Promise<Product[]>>();

async popularProducts() {
  const hit = await this.redis.get('popular:v1');
  if (hit) return JSON.parse(hit);

  // Single-flight: one load per key per instance; the others await it. ||| Single-flight: instance başına key için tek yükleme; diğerleri onu bekler.
  let p = this.inFlight.get('popular:v1');
  if (!p) {
    p = this.slowPopularQuery()
      .then(async (rows) => {
        await this.redis.set('popular:v1', JSON.stringify(rows), 'EX', 300 + randomInt(60));
        return rows;
      })
      .finally(() => this.inFlight.delete('popular:v1'));
    this.inFlight.set('popular:v1', p);
  }
  return p;
}
// Several instances? Same idea with a Redis lock: SET lock:popular 1 NX EX 10 ||| Birden çok instance mı? Aynı fikir Redis kilidiyle: SET lock:popular 1 NX EX 10`,
            derived: [
              { title: T('Key expires during 500 req/s', 'Saniyede 500 istek varken key düşüyor'), broken: crash(T('<strong>500 identical queries</strong> hit the DB; CPU 100%, timeouts', 'DB\'ye <strong>500 aynı sorgu</strong> gidiyor; CPU %100, timeout\'lar')), fixed: good(T('<strong>1 query</strong> per instance; others wait ~2 s for its result', 'Instance başına <strong>1 sorgu</strong>; diğerleri sonucu ~2 sn bekliyor')) },
              { title: T('10,000 keys written at deploy with the same TTL', 'Deploy\'da aynı TTL ile yazılan 10.000 key'), broken: bad(T('All expire in the same second 5 min later', 'Hepsi 5 dk sonra aynı saniyede düşüyor')), fixed: good(T('Expiries spread over 60 s by jitter', 'Jitter ile düşüşler 60 sn\'ye yayılıyor')) },
            ],
          },
          dotnet: {
            file: 'HomeService.cs',
            lang: 'csharp',
            broken: `
// IMemoryCache.GetOrCreateAsync does NOT prevent concurrent factory calls: ||| IMemoryCache.GetOrCreateAsync eşzamanlı factory çağrılarını ENGELLEMEZ:
// every request that misses runs the query. ||| cache'i bulamayan her istek sorguyu çalıştırır.
public Task<List<Product>?> PopularProducts() =>
    memoryCache.GetOrCreateAsync("popular", e =>
    {
        e.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(5);
        return SlowPopularQuery();
    });`,
            fixed: `
// .NET 9+: HybridCache has built-in stampede protection (one factory call per key), ||| .NET 9+: HybridCache'te hazır stampede koruması var (key başına tek factory çağrısı),
// plus an L2 distributed cache (Redis) behind the in-memory L1. ||| ayrıca in-memory L1'in arkasında L2 dağıtık cache (Redis).
public async Task<List<Product>> PopularProducts(CancellationToken ct) =>
    await hybridCache.GetOrCreateAsync(
        "popular:v1",
        async token => await SlowPopularQuery(token),
        new HybridCacheEntryOptions { Expiration = TimeSpan.FromMinutes(5) },
        tags: ["products"],
        cancellationToken: ct);`,
            derived: [
              { title: T('Key expires during 500 req/s', 'Saniyede 500 istek varken key düşüyor'), broken: crash(T('Hundreds of concurrent factory calls → DB overload', 'Yüzlerce eşzamanlı factory çağrısı → DB aşırı yükleniyor')), fixed: good(T('One factory call; the rest await the same result', 'Tek factory çağrısı; gerisi aynı sonucu bekliyor')) },
            ],
          },
          react: {
            file: 'app/page.tsx (Next.js)',
            lang: 'tsx',
            broken: `
// Every visit fetches from the CMS: the CMS takes the full traffic. ||| Her ziyaret CMS'ten çekiyor: CMS bütün trafiği yiyor.
export default async function Home() {
  const res = await fetch(\`\${CMS_URL}/home\`, { cache: 'no-store' });
  return <HomeView data={await res.json()} />;
}`,
            fixed: `
// ISR: served from cache; when stale, ONE background regeneration while ||| ISR: cache'ten verilir; bayatlayınca arka planda TEK yeniden üretim,
// everyone else still gets the previous version (stale-while-revalidate). ||| bu sırada herkes önceki sürümü almaya devam eder (stale-while-revalidate).
export default async function Home() {
  const res = await fetch(\`\${CMS_URL}/home\`, { next: { revalidate: 300, tags: ['home'] } });
  return <HomeView data={await res.json()} />;
}
// Publishing in the CMS → webhook → revalidateTag('home'). ||| CMS'te yayınlama → webhook → revalidateTag('home').`,
            derived: [
              { title: T('Campaign traffic: 2,000 visitors per second', 'Kampanya trafiği: saniyede 2.000 ziyaretçi'), broken: crash(T('2,000 CMS requests/s; the CMS rate-limits and the page errors', 'Saniyede 2.000 CMS isteği; CMS rate-limit\'e giriyor, sayfa hata veriyor')), fixed: good(T('~1 CMS request per 5 min; visitors get the cached page', '5 dk\'da ~1 CMS isteği; ziyaretçiler cache\'lenmiş sayfayı alıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Coalesce', 'Birleştir'), text: T('One load per key at a time (single-flight, a Redis lock, HybridCache). Everyone else waits for that one result.', 'Aynı anda key başına tek yükleme (single-flight, Redis kilidi, HybridCache). Diğer herkes o tek sonucu bekler.') },
          { title: T('Serve stale', 'Bayatı ver'), text: T('Stale-while-revalidate keeps serving the old value while one refresh runs. Users never wait and the source gets one request.', 'Stale-while-revalidate, tek bir yenileme çalışırken eski değeri vermeye devam eder. Kullanıcı hiç beklemez, kaynak tek istek alır.') },
          { title: T('Jitter and warm', 'Jitter ve ön ısıtma'), text: T('Randomise TTLs so keys don\'t expire together, and warm critical keys before known traffic spikes.', 'TTL\'leri rastgeleleştir ki key\'ler birlikte düşmesin; bilinen trafik patlamalarından önce kritik key\'leri ısıt.') },
        ],
      },

      {
        id: 'cache-key',
        title: T('Cache keys that leak', 'Sızdıran cache key\'leri'),
        problem: T(
          'The cache key is missing something the response depends on: the tenant, the user, the language, a filter. Two different requests share one entry, and one customer\'s data is served to another.',
          'Cache key\'inde cevabın bağlı olduğu bir şey eksik: tenant, kullanıcı, dil, bir filtre. İki farklı istek tek bir kaydı paylaşıyor ve bir müşterinin verisi diğerine veriliyor.',
        ),
        stacks: {
          nest: {
            file: 'dashboard.controller.ts',
            lang: 'typescript',
            broken: `
// CacheInterceptor keys by URL. The tenant comes from the JWT, not the URL. ||| CacheInterceptor URL'e göre key üretir. Tenant URL'den değil JWT'den geliyor.
@UseInterceptors(CacheInterceptor)
@CacheTTL(60_000)
@Get('dashboard/stats')
stats(@CurrentTenant() tenantId: string) {
  return this.stats.forTenant(tenantId);
}`,
            fixed: `
// Key = everything the response depends on. ||| Key = cevabın bağlı olduğu her şey.
@Injectable()
export class TenantCacheInterceptor extends CacheInterceptor {
  protected trackBy(ctx: ExecutionContext): string | undefined {
    const req = ctx.switchToHttp().getRequest();
    if (req.method !== 'GET') return undefined;
    return \`v1:\${req.user.tenantId}:\${req.headers['accept-language'] ?? 'en'}:\${req.url}\`;
  }
}

@UseInterceptors(TenantCacheInterceptor)
@CacheTTL(60_000)
@Get('dashboard/stats')
stats(@CurrentTenant() tenantId: string) {
  return this.stats.forTenant(tenantId);
}`,
            derived: [
              { title: T('Tenant A loads the dashboard, then tenant B', 'Önce tenant A, sonra tenant B dashboard\'u açıyor'), broken: crash(T('Tenant B sees <strong>tenant A\'s revenue</strong> for 60 s', 'Tenant B 60 sn boyunca <strong>tenant A\'nın cirosunu</strong> görüyor')), fixed: good(T('Separate entries per tenant and language', 'Tenant ve dil başına ayrı kayıtlar')) },
            ],
          },
          dotnet: {
            file: 'DashboardEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapGet("/dashboard/stats", (ClaimsPrincipal user, StatsService stats) =>
        stats.ForTenant(user.GetTenantId()))
    .CacheOutput(p => p.Expire(TimeSpan.FromMinutes(1)).SetVaryByQuery("range"));
// Varies by ?range=, but not by tenant. ||| ?range='e göre ayırıyor ama tenant'a göre değil.`,
            fixed: `
group.MapGet("/dashboard/stats", (ClaimsPrincipal user, StatsService stats) =>
        stats.ForTenant(user.GetTenantId()))
    .CacheOutput(p => p
        .Expire(TimeSpan.FromMinutes(1))
        .SetVaryByQuery("range")
        .SetVaryByHeader("Accept-Language")
        .VaryByValue(ctx => new("tenant", ctx.User.GetTenantId())));`,
            derived: [
              { title: T('Tenant A loads the dashboard, then tenant B', 'Önce tenant A, sonra tenant B dashboard\'u açıyor'), broken: crash(T('Tenant B receives tenant A\'s cached stats', 'Tenant B, tenant A\'nın cache\'lenmiş istatistiklerini alıyor')), fixed: good(T('Each tenant gets its own entry', 'Her tenant kendi kaydını alıyor')) },
            ],
          },
          react: {
            file: 'components/OrdersTable.tsx',
            lang: 'tsx',
            broken: `
function OrdersTable({ status, page }: Filters) {
  // The key ignores the filters: every filter combination shares one entry. ||| Key filtreleri yok sayıyor: her filtre kombinasyonu tek kaydı paylaşıyor.
  const orders = useQuery({ queryKey: ['orders'], queryFn: () => getOrders({ status, page }) });
  return <Table rows={orders.data} />;
}

function logout() {
  signOut();   // the query cache still holds the previous user's data ||| query cache hâlâ önceki kullanıcının verisini tutuyor
}`,
            fixed: `
function OrdersTable({ status, page }: Filters) {
  const orders = useQuery({
    queryKey: ['orders', { status, page }],        // everything the result depends on ||| sonucun bağlı olduğu her şey
    queryFn: ({ signal }) => getOrders({ status, page }, { signal }),
    staleTime: 30_000,
  });
  return <Table rows={orders.data} />;
}

function logout() {
  queryClient.clear();   // the next user starts with an empty cache ||| sonraki kullanıcı boş cache ile başlar
  signOut();
}`,
            derived: [
              { title: T('Switch filter from "pending" to "shipped"', 'Filtreyi "pending"den "shipped"e değiştir'), broken: bad(T('Table keeps showing pending orders until a refetch happens', 'Tablo bir refetch olana kadar pending siparişleri göstermeye devam ediyor')), fixed: good(T('Separate entry; correct rows immediately (or after one fetch)', 'Ayrı kayıt; doğru satırlar hemen (ya da tek fetch sonrası)')) },
              { title: T('User A logs out, user B logs in on the same browser', 'Aynı tarayıcıda A çıkış yapıyor, B giriş yapıyor'), broken: crash(T('B briefly sees A\'s orders from the cache', 'B, cache\'ten kısa süre A\'nın siparişlerini görüyor')), fixed: good(T('Cache cleared; B sees only their own data', 'Cache temizlendi; B sadece kendi verisini görüyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Key = the response\'s inputs', 'Key = cevabın girdileri'), text: T('User, tenant, language, permissions, filters, version. If the response depends on it and the key doesn\'t contain it, the cache will serve the wrong data.', 'Kullanıcı, tenant, dil, yetki, filtreler, versiyon. Cevap ona bağlıysa ve key onu içermiyorsa, cache yanlış veri verir.') },
          { title: T('Framework defaults key by URL', 'Framework varsayılanı URL\'e göre key\'ler'), text: T('Nest\'s <code>CacheInterceptor</code> and ASP.NET output caching key by path/query. Anything that comes from the token or headers must be added explicitly.', 'Nest\'in <code>CacheInterceptor</code>\'ı ve ASP.NET output caching path/query\'ye göre key üretir. Token\'dan ya da header\'lardan gelen her şey açıkça eklenmelidir.') },
          { title: T('Clear on logout', 'Logout\'ta temizle'), text: T('Client caches outlive sessions. <code>queryClient.clear()</code> on logout, especially on shared devices.', 'Client cache\'leri oturumdan uzun yaşar. Logout\'ta <code>queryClient.clear()</code>, özellikle ortak kullanılan cihazlarda.') },
        ],
      },
    ],
  });
})();
