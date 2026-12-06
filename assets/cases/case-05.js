/* Case 05: Memory & Leaks. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '05',
    title: T('Memory & Leaks', 'Bellek & Sızıntılar'),
    summary: T(
      'There is no <code>free()</code> in JavaScript or C#: the garbage collector removes what nothing references anymore. So almost every leak is a <em>forgotten reference</em>: a module-level cache, a listener, an interval, a field on a singleton.',
      'JavaScript\'te ve C#\'ta <code>free()</code> yok: çöp toplayıcı artık kimsenin referans vermediği şeyi siler. Yani neredeyse her sızıntı <em>unutulmuş bir referanstır</em>: modül seviyesinde bir cache, bir listener, bir interval, singleton üzerindeki bir alan.',
    ),
    rule: T(
      'Anything long-lived that grows needs a bound (size + TTL). Everything you open, you close: listeners, intervals, subscriptions. Request data never lives on a singleton.',
      'Uzun yaşayan ve büyüyen her şeyin bir sınırı olmalı (boyut + TTL). Açtığın her şeyi kapat: listener, interval, abonelik. İsteğe ait veri asla bir singleton üzerinde yaşamaz.',
    ),

    topics: [
      {
        id: 'unbounded-cache',
        title: T('Unbounded caches', 'Sınırsız cache\'ler'),
        problem: T(
          'A module-level <code>Map</code> "just to cache users" never forgets anything. Every distinct key adds an entry until the container runs out of memory. A healthy memory graph is a saw-tooth with a flat floor; a leak is a staircase.',
          '"Sadece kullanıcıları cache\'lemek için" modül seviyesindeki bir <code>Map</code> hiçbir şeyi unutmaz. Her farklı key, container\'ın belleği bitene kadar yeni bir kayıt ekler. Sağlıklı bellek grafiği tabanı düz bir testere dişidir; sızıntı ise merdivendir.',
        ),
        stacks: {
          nest: {
            file: 'users.service.ts',
            lang: 'typescript',
            broken: `
@Injectable()   // singleton: lives as long as the process ||| singleton: süreç yaşadıkça yaşar
export class UsersService {
  private readonly cache = new Map<string, User>();

  async getUser(id: string) {
    if (!this.cache.has(id)) this.cache.set(id, await this.repo.findOneBy({ id }));
    return this.cache.get(id);   // nothing is ever removed ||| hiçbir şey asla silinmiyor
  }
}`,
            fixed: `
import { LRUCache } from 'lru-cache';

@Injectable()
export class UsersService {
  // Bounded in count AND in age. ||| Hem sayı hem yaş olarak sınırlı.
  private readonly cache = new LRUCache<string, User>({ max: 5_000, ttl: 5 * 60_000 });

  async getUser(id: string) {
    const hit = this.cache.get(id);
    if (hit) return hit;
    const user = await this.repo.findOneBy({ id });
    if (user) this.cache.set(id, user);
    return user;
  }
}
// Several instances? The cache belongs in Redis. ||| Birden çok instance mı var? Cache Redis'e aittir.`,
            derived: [
              { title: T('100,000 requests for distinct user ids (a crawler)', 'Farklı kullanıcı id\'leri için 100.000 istek (bir crawler)'), broken: bad(T('<strong>100,000 entries</strong> kept forever; grows with traffic until OOMKilled', '<strong>100.000 kayıt</strong> sonsuza dek tutuluyor; trafikle büyüyor, sonunda OOMKilled')), fixed: good(T('At most <strong>5,000 entries</strong>; flat no matter the traffic', 'En fazla <strong>5.000 kayıt</strong>; trafik ne olursa olsun sabit')) },
            ],
          },
          dotnet: {
            file: 'UserService.cs',
            lang: 'csharp',
            broken: `
public class UserService(AppDb db)
{
    // static: shared by every request, lives until the process dies. ||| static: her istek paylaşır, süreç ölene kadar yaşar.
    private static readonly ConcurrentDictionary<string, User> Cache = new();

    public async Task<User?> GetUser(string id) =>
        Cache.TryGetValue(id, out var u) ? u : Cache[id] = await db.Users.FindAsync(id);
}`,
            fixed: `
// builder.Services.AddMemoryCache(o => o.SizeLimit = 5_000);
public class UserService(AppDb db, IMemoryCache cache)
{
    public Task<User?> GetUser(string id) =>
        cache.GetOrCreateAsync(id, entry =>
        {
            entry.Size = 1;                                     // counts toward SizeLimit ||| SizeLimit'e sayılır
            entry.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(5);
            return db.Users.FindAsync(id).AsTask();
        });
}
// .NET 9+: HybridCache adds a Redis layer and stampede protection. ||| .NET 9+: HybridCache Redis katmanı ve stampede koruması ekler.`,
            derived: [
              { title: T('100,000 requests for distinct user ids (a crawler)', 'Farklı kullanıcı id\'leri için 100.000 istek (bir crawler)'), broken: bad(T('100,000 entries kept forever; the Gen2 heap only grows', '100.000 kayıt sonsuza dek; Gen2 heap sürekli büyüyor')), fixed: good(T('At most 5,000 entries, each expiring after 5 minutes', 'En fazla 5.000 kayıt, her biri 5 dakikada düşüyor')) },
            ],
          },
          react: {
            file: 'stores/posts.ts',
            lang: 'tsx',
            broken: `
// Server data copied into a global store "so we don't refetch". ||| Sunucu verisi "tekrar çekmeyelim" diye global store'a kopyalanıyor.
export const usePostStore = create<{ byId: Record<string, Post> }>()(() => ({ byId: {} }));

function PostPage({ id }: { id: string }) {
  useEffect(() => {
    api.get(\`/posts/\${id}\`).then((post) =>
      usePostStore.setState((s) => ({ byId: { ...s.byId, [id]: post } })),
    );
  }, [id]);
  // Every post ever opened stays in memory until the tab closes. ||| Açılan her post, sekme kapanana kadar bellekte kalıyor.
}`,
            fixed: `
// Server data lives in TanStack Query, which garbage-collects ||| Sunucu verisi TanStack Query'de yaşar; gcTime boyunca
// entries nobody has used for gcTime. ||| kimsenin kullanmadığı kayıtları kendisi temizler.
function PostPage({ id }: { id: string }) {
  const post = useQuery({
    queryKey: ['post', id],
    queryFn: ({ signal }) => api.get(\`/posts/\${id}\`, { signal }),
    staleTime: 60_000,
    gcTime: 5 * 60_000,   // unused for 5 min → removed ||| 5 dk kullanılmazsa → silinir
  });
}
// The global store keeps UI state only: open modal, selected tab, filters. ||| Global store sadece UI durumunu tutar: açık modal, seçili sekme, filtreler.`,
            derived: [
              { title: T('Dashboard open for 8 hours, a new post every 5 s (5,760 posts)', '8 saat açık dashboard, her 5 sn\'de yeni post (5.760 post)'), broken: bad(T('<strong>5,760 posts</strong> in the store; the tab gets slower and slower', 'Store\'da <strong>5.760 post</strong>; sekme gittikçe yavaşlıyor')), fixed: good(T('<strong>~60 posts</strong> (only those used in the last 5 min)', '<strong>~60 post</strong> (sadece son 5 dakikada kullanılanlar)')) },
            ],
          },
        },
        takeaways: [
          { title: T('Every cache has two limits', 'Her cache\'in iki sınırı var'), text: T('A maximum size and a time to live. Without both, a cache is a memory leak with good intentions.', 'Maksimum boyut ve yaşam süresi. İkisi de yoksa cache, iyi niyetli bir bellek sızıntısıdır.') },
          { title: T('Raising the heap limit is not a fix', 'Heap limitini artırmak çözüm değil'), text: T('<code>--max-old-space-size</code> only delays the crash. Set it to ~75% of the container limit so you get a readable OOM instead of a silent exit 137.', '<code>--max-old-space-size</code> sadece çökmeyi erteler. Container limitinin ~%75\'ine ayarla ki sessiz exit 137 yerine okunabilir bir OOM al.') },
          { title: T('Find it', 'Bul'), text: T('Three heap snapshots (warm up → repeat the action → repeat again), compare, and follow the <em>Retainers</em> of what keeps growing.', 'Üç heap snapshot (ısın → işlemi tekrarla → yine tekrarla), karşılaştır ve sürekli büyüyen şeyin <em>Retainers</em> zincirini takip et.') },
        ],
      },

      {
        id: 'cleanup',
        title: T('Listeners & intervals that outlive their owner', 'Sahibinden uzun yaşayan listener ve interval\'lar'),
        problem: T(
          'A listener or interval keeps its callback alive, and the callback\'s closure keeps everything it references: component state, the request, the DbContext. Open without closing, and every mount or request adds another one.',
          'Bir listener ya da interval callback\'ini hayatta tutar; callback\'in closure\'ı da referans verdiği her şeyi: component state\'i, request\'i, DbContext\'i. Açıp kapatmazsan her mount ya da istek bir tane daha ekler.',
        ),
        stacks: {
          nest: {
            file: 'preview.controller.ts',
            lang: 'typescript',
            broken: `
@Get('preview/:id')
async preview(@Param('id') id: string) {
  // A listener per request, never removed. It also keeps this request's data alive. ||| İstek başına bir listener, hiç silinmiyor. Bu isteğin verisini de hayatta tutuyor.
  this.config.on('changed', () => this.logger.debug(\`config changed during \${id}\`));
  return this.render(id);
}
// Node prints: MaxListenersExceededWarning: Possible EventEmitter memory leak detected. ||| Node uyarır: MaxListenersExceededWarning: Possible EventEmitter memory leak detected.`,
            fixed: `
@Get('preview/:id')
async preview(@Param('id') id: string) {
  const onChange = () => this.logger.debug(\`config changed during \${id}\`);
  this.config.on('changed', onChange);
  try {
    return await this.render(id);
  } finally {
    this.config.off('changed', onChange);   // whatever happens, remove it ||| ne olursa olsun kaldır
  }
}`,
            derived: [
              { title: T('1,000 preview requests', '1.000 önizleme isteği'), broken: bad(T('<strong>1,000 listeners</strong> left, each retaining its request data. <code>MaxListenersExceededWarning</code> after 10.', '<strong>1.000 listener</strong> kaldı, her biri isteğinin verisini tutuyor. 10\'dan sonra <code>MaxListenersExceededWarning</code>.')), fixed: good(T('<strong>0 listeners</strong> left', '<strong>0 listener</strong> kaldı')) },
            ],
          },
          dotnet: {
            file: 'PreviewService.cs',
            lang: 'csharp',
            broken: `
// Scoped service subscribing to an event on a SINGLETON. ||| Scoped servis, bir SINGLETON üzerindeki event'e abone oluyor.
public class PreviewService
{
    public PreviewService(ConfigWatcher watcher, AppDb db)
    {
        _db = db;
        watcher.Changed += OnChanged;   // the singleton now references this instance ||| singleton artık bu instance'a referans tutuyor
    }
    void OnChanged(object? s, EventArgs e) => _db.ChangeTracker.Clear();
}`,
            fixed: `
public sealed class PreviewService : IDisposable
{
    private readonly ConfigWatcher _watcher;

    public PreviewService(ConfigWatcher watcher, AppDb db)
    {
        _watcher = watcher;
        _db = db;
        _watcher.Changed += OnChanged;
    }

    // DI disposes scoped services at the end of the request. ||| DI, scoped servisleri istek sonunda dispose eder.
    public void Dispose() => _watcher.Changed -= OnChanged;
}
// Better still: IOptionsMonitor<T>.OnChange(...) returns an IDisposable. ||| Daha iyisi: IOptionsMonitor<T>.OnChange(...) bir IDisposable döner.`,
            derived: [
              { title: T('1,000 preview requests', '1.000 önizleme isteği'), broken: bad(T('1,000 handlers on the singleton; 1,000 PreviewService + DbContext instances never collected', 'Singleton üzerinde 1.000 handler; 1.000 PreviewService + DbContext hiç toplanmıyor')), fixed: good(T('0 handlers left; scoped instances collected after each request', '0 handler kaldı; scoped instance\'lar her istekten sonra toplanıyor')) },
            ],
          },
          react: {
            file: 'components/PriceTicker.tsx',
            lang: 'tsx',
            broken: `
function PriceTicker() {
  const [price, setPrice] = useState<number>();
  useEffect(() => {
    window.addEventListener('resize', onResize);
    setInterval(async () => setPrice(await fetchPrice()), 1000);
    // no cleanup: unmounting the component leaves both running ||| cleanup yok: component kapanınca ikisi de çalışmaya devam ediyor
  }, []);
  return <span>{price}</span>;
}`,
            fixed: `
function PriceTicker() {
  const [price, setPrice] = useState<number>();
  useEffect(() => {
    const controller = new AbortController();
    window.addEventListener('resize', onResize, { signal: controller.signal });
    const id = setInterval(async () => setPrice(await fetchPrice()), 1000);
    return () => {
      controller.abort();      // removes the listener ||| listener'ı kaldırır
      clearInterval(id);
    };
  }, []);
  return <span>{price}</span>;
}
// StrictMode mounts → unmounts → mounts in dev to expose missing cleanups. ||| StrictMode dev'de eksik cleanup'ları göstermek için mount → unmount → mount yapar.`,
            derived: [
              { title: T('Navigate to the page and away 30 times', 'Sayfaya 30 kez girip çık'), broken: bad(T('<strong>30 intervals + 30 resize listeners</strong> alive; 30 price requests per second for a page nobody sees', '<strong>30 interval + 30 resize listener</strong> hayatta; kimsenin görmediği sayfa için saniyede 30 fiyat isteği')), fixed: good(T('<strong>0</strong> intervals or listeners left', '<strong>0</strong> interval ya da listener kaldı')) },
            ],
          },
        },
        takeaways: [
          { title: T('Open → close, always', 'Aç → kapat, her zaman'), text: T('<code>addEventListener</code> ↔ remove (or an <code>AbortSignal</code>), <code>setInterval</code> ↔ <code>clearInterval</code>, subscribe ↔ unsubscribe, chart <code>init</code> ↔ <code>destroy()</code>.', '<code>addEventListener</code> ↔ kaldır (ya da <code>AbortSignal</code>), <code>setInterval</code> ↔ <code>clearInterval</code>, abone ol ↔ abonelikten çık, grafik <code>init</code> ↔ <code>destroy()</code>.') },
          { title: T('Don\'t silence the warning', 'Uyarıyı susturma'), text: T('Node\'s <code>MaxListenersExceededWarning</code> and React StrictMode\'s double effects are free leak detectors.', 'Node\'un <code>MaxListenersExceededWarning</code>\'ı ve React StrictMode\'un çift effect\'leri bedava sızıntı dedektörleridir.') },
          { title: T('Lifetimes', 'Yaşam süreleri'), text: T('In .NET the dangerous direction is long-lived → short-lived: a singleton event holding scoped subscribers.', '.NET\'te tehlikeli yön uzun ömürlü → kısa ömürlüdür: scoped aboneleri tutan bir singleton event.') },
        ],
      },

      {
        id: 'singleton-state',
        title: T('Request data on a singleton', 'Singleton üzerinde istek verisi'),
        problem: T(
          'Services are singletons by default: one instance shared by every concurrent request. Store the current user on <code>this</code>, await something, and by the time you read it back another request has overwritten it. It leaks memory and, worse, data between users.',
          'Servisler varsayılan olarak singleton\'dır: aynı anda gelen bütün isteklerin paylaştığı tek bir instance. Mevcut kullanıcıyı <code>this</code> üzerinde tut, bir şey await et; geri okuduğunda başka bir istek onu ezmiş olur. Bellek sızdırır, daha kötüsü kullanıcılar arasında veri sızdırır.',
        ),
        stacks: {
          nest: {
            file: 'invoices.service.ts',
            lang: 'typescript',
            broken: `
@Injectable()   // one instance for all requests ||| bütün istekler için tek instance
export class InvoicesService {
  private currentUser?: User;

  async listForCurrentUser(user: User) {
    this.currentUser = user;
    await this.audit.log('invoice list');            // ⏱ other requests run here ||| ⏱ diğer istekler burada çalışır
    return this.repo.findBy({ ownerId: this.currentUser.id });
  }
}`,
            fixed: `
@Injectable()
export class InvoicesService {
  // Request data travels as a parameter... ||| İstek verisi parametreyle taşınır...
  async listFor(user: User) {
    await this.audit.log('invoice list');
    return this.repo.findBy({ ownerId: user.id });
  }
}
// ...or through async context (AsyncLocalStorage, e.g. nestjs-cls). ||| ...ya da async context ile (AsyncLocalStorage, ör. nestjs-cls).
// Never through a field on a singleton. ||| Asla singleton üzerindeki bir alanla değil.`,
            derived: [
              { title: T('Alice and Bob request their invoices at the same time: Alice', 'Alice ve Bob aynı anda faturalarını istiyor: Alice'), broken: bad(T('Alice sees <strong>Bob\'s invoices</strong>', 'Alice <strong>Bob\'un faturalarını</strong> görüyor')), fixed: good(T('Alice sees her invoices', 'Alice kendi faturalarını görüyor')) },
              { title: T('… Bob', '… Bob'), broken: good(T('Bob sees his invoices', 'Bob kendi faturalarını görüyor')), fixed: good(T('Bob sees his invoices', 'Bob kendi faturalarını görüyor')) },
            ],
          },
          dotnet: {
            file: 'InvoiceService.cs',
            lang: 'csharp',
            broken: `
// builder.Services.AddSingleton<InvoiceService>();
public class InvoiceService(AppDb db)
{
    private string? _currentUserId;     // shared by every request, on every thread ||| her istek, her thread tarafından paylaşılıyor

    public async Task<List<Invoice>> ListForCurrentUser(string userId)
    {
        _currentUserId = userId;
        await audit.LogAsync("invoice list");
        return await db.Invoices.Where(i => i.OwnerId == _currentUserId).ToListAsync();
    }
}`,
            fixed: `
// builder.Services.AddScoped<InvoiceService>();   // one instance per request ||| istek başına bir instance
public class InvoiceService(AppDb db, IAuditLog audit)
{
    public async Task<List<Invoice>> ListFor(string userId, CancellationToken ct)
    {
        await audit.LogAsync("invoice list", ct);
        return await db.Invoices.Where(i => i.OwnerId == userId).ToListAsync(ct);
    }
}
// ValidateScopes throws at startup if a singleton depends on DbContext. ||| ValidateScopes, bir singleton DbContext'e bağımlıysa açılışta hata verir.`,
            derived: [
              { title: T('Alice and Bob request their invoices at the same time: Alice', 'Alice ve Bob aynı anda faturalarını istiyor: Alice'), broken: bad(T('Can receive Bob\'s invoices (and one DbContext shared across threads)', 'Bob\'un faturalarını alabilir (üstelik tek DbContext thread\'ler arasında paylaşılıyor)')), fixed: good(T('Alice sees her invoices', 'Alice kendi faturalarını görüyor')) },
              { title: T('… Bob', '… Bob'), broken: bad(T('Can receive Alice\'s invoices', 'Alice\'in faturalarını alabilir')), fixed: good(T('Bob sees his invoices', 'Bob kendi faturalarını görüyor')) },
            ],
          },
          react: {
            file: 'app/dashboard/page.tsx (Next.js server)',
            lang: 'tsx',
            broken: `
// A module-level variable on the server is shared by ALL requests. ||| Sunucuda modül seviyesindeki değişken BÜTÜN isteklerce paylaşılır.
let currentUser: User | null = null;

export default async function DashboardPage() {
  currentUser = await getSessionUser();
  const stats = await getStats();               // ⏱ other renders run here ||| ⏱ diğer render'lar burada çalışır
  return <Greeting name={currentUser!.name} stats={stats} />;
}`,
            fixed: `
import { cache } from 'react';

// Memoized per request, never shared between requests. ||| İstek başına memoize edilir, istekler arasında asla paylaşılmaz.
export const getCurrentUser = cache(async () => getSessionUser());

export default async function DashboardPage() {
  const [user, stats] = await Promise.all([getCurrentUser(), getStats()]);
  return <Greeting name={user.name} stats={stats} />;
}`,
            derived: [
              { title: T('Alice\'s page, rendered concurrently with Bob\'s', 'Alice\'in sayfası, Bob\'unkiyle aynı anda render ediliyor'), broken: bad(T('Shows <code>Hello, Bob</code>: Alice sees another user\'s page', '<code>Hello, Bob</code> gösteriyor: Alice başka bir kullanıcının sayfasını görüyor')), fixed: good('<code>Hello, Alice</code>') },
            ],
          },
        },
        takeaways: [
          { title: T('Default lifetimes', 'Varsayılan yaşam süreleri'), text: T('Nest providers: singleton. ASP.NET: whatever you register. Next.js server modules: one instance per process, shared by every user.', 'Nest provider\'ları: singleton. ASP.NET: nasıl kaydettiysen. Next.js sunucu modülleri: süreç başına tek instance, bütün kullanıcılar paylaşır.') },
          { title: T('Where request data belongs', 'İstek verisi nereye ait'), text: T('Parameters, a request-scoped container (<code>AddScoped</code>), or async context (<code>AsyncLocalStorage</code>, React <code>cache()</code>).', 'Parametreler, istek kapsamlı bir container (<code>AddScoped</code>) ya da async context (<code>AsyncLocalStorage</code>, React <code>cache()</code>).') },
          { title: T('It\'s also a security bug', 'Bu aynı zamanda güvenlik bug\'ı'), text: T('It shows one customer\'s data to another and only appears under concurrency, so it passes every single-user test.', 'Bir müşterinin verisini diğerine gösterir ve sadece eşzamanlılıkta ortaya çıkar; bu yüzden tek kullanıcılı her testi geçer.') },
        ],
      },
    ],
  });
})();
