/* Case 09: Frontend Performance. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '09',
    title: T('Frontend Performance', 'Frontend Performansı'),
    summary: T(
      'Users don\'t see the server, they see the screen. A 50 ms API can still produce a page that appears after 4 seconds, freezes on click and shifts while you read. Many of the fixes start on the backend.',
      'Kullanıcı sunucuyu değil ekranı görür. 50 ms\'lik bir API bile 4 saniyede açılan, tıklayınca donan ve okurken kayan bir sayfa üretebilir. Çözümlerin çoğu backend\'de başlar.',
    ),
    rule: T(
      'Send less to the browser (bytes, JS, rows, updates), draw it with less work, and keep the main thread free. Decide with field data (LCP, INP, CLS at p75), not with a fast laptop.',
      'Tarayıcıya daha az şey gönder (byte, JS, satır, güncelleme), daha az işle çiz ve ana thread\'i boş tut. Kararı hızlı bir laptopla değil, field verisiyle ver (p75\'te LCP, INP, CLS).',
    ),

    topics: [
      {
        id: 'images',
        title: T('Images, LCP & CLS', 'Görseller, LCP & CLS'),
        problem: T(
          'The hero image is a 4 MB original, lazy-loaded, with no dimensions. It\'s discovered late, downloads slowly, and pushes the text down when it finally appears: bad LCP and bad CLS from one tag.',
          'Hero görseli 4 MB\'lık orijinal dosya, lazy yükleniyor ve boyutu yok. Geç fark ediliyor, yavaş iniyor ve sonunda göründüğünde metni aşağı itiyor: tek bir etiketten hem kötü LCP hem kötü CLS.',
        ),
        stacks: {
          nest: {
            file: 'media.controller.ts',
            lang: 'typescript',
            broken: `
// Serves the original upload as-is: 4000 px PNG for a 400 px slot, no caching. ||| Yüklenen orijinali olduğu gibi sunar: 400 px'lik alan için 4000 px PNG, cache yok.
@Get('media/:id')
async media(@Param('id') id: string, @Res() res: Response) {
  const file = await this.storage.get(id);
  res.type(file.mime).send(file.buffer);
}`,
            fixed: `
// Resized + converted on demand, then cached for a year (the URL is versioned). ||| İstek anında boyutlandırılır + dönüştürülür, sonra bir yıl cache'lenir (URL versiyonlu).
@Get('media/:id')
async media(@Param('id') id: string, @Query() q: ImageQuery, @Req() req: Request, @Res() res: Response) {
  const width = Math.min(q.w ?? 800, 2000);                       // bounded (Case 01) ||| sınırlı (Case 01)
  const format = req.headers.accept?.includes('image/avif') ? 'avif' : 'webp';
  const out = await this.images.render(id, { width, format });    // sharp, result stored in S3 ||| sharp, sonuç S3'te saklanır
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Vary', 'Accept');
  res.type(\`image/\${format}\`).send(out);
}
// Better still: put a CDN / image service in front and never hit Node for images. ||| Daha iyisi: önüne CDN / görsel servisi koy, görseller için Node'a hiç gelme.`,
            derived: [
              { title: T('Product image shown at 400 px on mobile', 'Mobilde 400 px gösterilen ürün görseli'), broken: bad(T('4.1 MB PNG downloaded on every visit', 'Her ziyarette 4.1 MB PNG indiriliyor')), fixed: good(T('~38 KB AVIF, cached for a year', '~38 KB AVIF, bir yıl cache\'li')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
// Static files without cache headers: every visit revalidates or re-downloads. ||| Cache header'sız statik dosyalar: her ziyaret yeniden doğrular ya da indirir.
app.UseStaticFiles();
// <img src="/uploads/hero-original.png">`,
            fixed: `
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        // Fingerprinted file names → safe to cache forever. ||| Parmak izli dosya adları → sonsuza kadar cache'lemek güvenli.
        ctx.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
    },
});
// .NET 9+: app.MapStaticAssets() fingerprints, compresses and sets these headers for you. ||| .NET 9+: app.MapStaticAssets() parmak izi, sıkıştırma ve bu header'ları senin yerine yapar.
// Resize/convert images at upload time (ImageSharp) or via a CDN image service. ||| Görselleri yüklerken boyutlandır/dönüştür (ImageSharp) ya da CDN görsel servisi kullan.`,
            derived: [
              { title: T('Returning visitor loads the hero image', 'Geri dönen ziyaretçi hero görselini yüklüyor'), broken: bad(T('Re-validated or re-downloaded every visit', 'Her ziyarette yeniden doğrulanıyor ya da indiriliyor')), fixed: good(T('Served from the browser cache, 0 requests', 'Tarayıcı cache\'inden geliyor, 0 istek')) },
            ],
          },
          react: {
            file: 'app/page.tsx (Next.js)',
            lang: 'tsx',
            broken: `
export default function Home() {
  return (
    <>
      {/* lazy, no size, original file: late, heavy, shifts the text ||| lazy, boyutsuz, orijinal dosya: geç, ağır, metni kaydırıyor */}
      <img src="/hero-original.png" loading="lazy" />
      <h1>Spring collection</h1>
    </>
  );
}`,
            fixed: `
import Image from 'next/image';

export default function Home() {
  return (
    <>
      {/* sized (no CLS), prioritised (it's the LCP), right format and width ||| boyutlu (CLS yok), öncelikli (LCP bu), doğru format ve genişlik */}
      <Image src="/hero.jpg" alt="Spring collection" width={1600} height={900}
             priority sizes="100vw" />
      <h1>Spring collection</h1>
    </>
  );
}`,
            derived: [
              { title: T('Mobile, 4G (field data, p75)', 'Mobil, 4G (field verisi, p75)'), broken: bad(T('LCP <strong>~4.8 s</strong>, CLS <strong>0.32</strong>', 'LCP <strong>~4.8 sn</strong>, CLS <strong>0.32</strong>')), fixed: good(T('LCP <strong>~1.9 s</strong>, CLS <strong>0.01</strong>', 'LCP <strong>~1.9 sn</strong>, CLS <strong>0.01</strong>')) },
            ],
          },
        },
        takeaways: [
          { title: T('LCP image is never lazy', 'LCP görseli asla lazy değildir'), text: T('Lazy-load what\'s below the fold; prioritise the hero. Give every image dimensions so the layout doesn\'t shift.', 'Ekranın altındakileri lazy yükle; hero\'ya öncelik ver. Her görsele boyut ver ki layout kaymasın.') },
          { title: T('Right size, right format', 'Doğru boyut, doğru format'), text: T('Send the width it\'s displayed at, as AVIF/WebP. The backend or CDN should do this once, not the browser on every visit.', 'Gösterildiği genişlikte ve AVIF/WebP olarak gönder. Bunu her ziyarette tarayıcı değil, bir kez backend ya da CDN yapmalı.') },
          { title: T('Cache forever, version the URL', 'Sonsuza kadar cache\'le, URL\'e versiyon ver'), text: T('<code>immutable</code> + a fingerprinted file name: returning visitors make zero requests (Case 08).', '<code>immutable</code> + parmak izli dosya adı: geri dönen ziyaretçi sıfır istek atar (Case 08).') },
        ],
      },

      {
        id: 'payload',
        title: T('Shipping less to the browser', 'Tarayıcıya daha az göndermek'),
        problem: T(
          'Every byte is paid for on the network and then again in the browser: JSON is parsed, JS is parsed and executed. A list endpoint returning 40 fields per row and a page bundling whole libraries both cost seconds on a mid-range phone.',
          'Her byte önce ağda, sonra tarayıcıda tekrar ödenir: JSON parse edilir, JS parse edilip çalıştırılır. Satır başına 40 alan dönen bir liste endpoint\'i de, kütüphanelerin tamamını paketleyen bir sayfa da orta seviye bir telefonda saniyelere mal olur.',
        ),
        stacks: {
          nest: {
            file: 'products.controller.ts',
            lang: 'typescript',
            broken: `
// The list screen shows name, price and thumbnail. The API returns everything. ||| Liste ekranı isim, fiyat ve küçük görsel gösteriyor. API her şeyi dönüyor.
@Get('products')
list() {
  return this.repo.find({ relations: ['variants', 'reviews', 'seller'], take: 100 });
}`,
            fixed: `
// A DTO shaped for the screen: 4 fields per row. ||| Ekrana göre şekillenmiş DTO: satır başına 4 alan.
@Get('products')
list(@Query() q: ListQuery) {
  return this.repo.find({
    select: { id: true, name: true, price: true, thumbnailUrl: true },
    take: q.limit,      // bounded, default 20 ||| sınırlı, varsayılan 20
    skip: q.offset,
  });
}
// Details (variants, reviews) load on the detail page, not in the list. ||| Detaylar (varyantlar, yorumlar) listede değil detay sayfasında yüklenir.`,
            derived: [
              { title: T('Product list, 100 rows', 'Ürün listesi, 100 satır'), broken: bad(T('1.9 MB JSON; ~400 ms to parse on a mid-range phone', '1.9 MB JSON; orta seviye telefonda parse ~400 ms')), fixed: good(T('~9 KB JSON for 20 rows', '20 satır için ~9 KB JSON')) },
            ],
          },
          dotnet: {
            file: 'ProductEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapGet("/products", async (AppDb db) =>
    await db.Products.Include(p => p.Variants).Include(p => p.Reviews).Take(100).ToListAsync());
// Serializes entities with every column and navigation. ||| Entity'leri her kolon ve navigation ile serialize ediyor.`,
            fixed: `
group.MapGet("/products", async ([AsParameters] ListQuery q, AppDb db) =>
    await db.Products
        .AsNoTracking()
        .OrderBy(p => p.Id)
        .Skip(q.Offset).Take(q.Limit)
        .Select(p => new ProductListItem(p.Id, p.Name, p.Price, p.ThumbnailUrl))  // projection ||| projeksiyon
        .ToListAsync());
// Plus response compression (Case 07): app.UseResponseCompression(). ||| Ayrıca response sıkıştırma (Case 07): app.UseResponseCompression().`,
            derived: [
              { title: T('Product list, 100 rows', 'Ürün listesi, 100 satır'), broken: bad(T('~1.9 MB, every column and navigation', '~1.9 MB, her kolon ve navigation')), fixed: good(T('~9 KB for 20 rows (~3 KB compressed)', '20 satır için ~9 KB (sıkıştırılmış ~3 KB)')) },
            ],
          },
          react: {
            file: 'app/dashboard/page.tsx (Next.js)',
            lang: 'tsx',
            broken: `
'use client';                                  // the whole page ships as JS ||| bütün sayfa JS olarak gidiyor
import _ from 'lodash';                        // ~70 KB for one debounce ||| tek bir debounce için ~70 KB
import moment from 'moment';                  // + locales ||| + locale'ler
import { RevenueChart } from '@/components/RevenueChart';   // chart lib on first load ||| grafik kütüphanesi ilk yüklemede

export default function Dashboard() { /* … */ }`,
            fixed: `
// Server Component page: its own code sends no JS. ||| Server Component sayfa: kendi kodu JS göndermez.
import dynamic from 'next/dynamic';
import debounce from 'lodash-es/debounce';    // only what's used ||| sadece kullanılan
import { format } from 'date-fns';

const RevenueChart = dynamic(() => import('@/components/RevenueChart'), {
  loading: () => <ChartSkeleton />,             // reserve space: no CLS ||| yer ayır: CLS yok
});

export default async function Dashboard() {
  const stats = await getStats();
  return (
    <>
      <StatsCards stats={stats} />              {/* server ||| server */}
      <FilterBar />                             {/* small "use client" leaf ||| küçük "use client" yaprak */}
      <RevenueChart data={stats.revenue} />     {/* own chunk, loaded on demand ||| kendi chunk'ı, ihtiyaç anında */}
    </>
  );
}`,
            derived: [
              { title: T('First load JS of /dashboard', '/dashboard ilk yükleme JS\'i'), broken: bad(T('<strong>~610 KB</strong> (gzip); INP suffers during hydration', '<strong>~610 KB</strong> (gzip); hydration sırasında INP kötüleşiyor')), fixed: good(T('<strong>~140 KB</strong>; chart chunk loads after first paint', '<strong>~140 KB</strong>; grafik chunk\'ı ilk çizimden sonra yükleniyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Shape the API for the screen', 'API\'yi ekrana göre şekillendir'), text: T('Lists get list fields; details load on the detail page. Over-fetching costs bandwidth and main-thread time.', 'Listeye liste alanları; detaylar detay sayfasında. Fazla veri çekmek bant genişliğine ve ana thread zamanına mal olur.') },
          { title: T('"use client" at the leaves', '"use client" yapraklarda'), text: T('Everything a client file imports goes to the browser. Keep pages as Server Components and make only interactive pieces client.', 'Client dosyasının import ettiği her şey tarayıcıya gider. Sayfaları Server Component tut, sadece etkileşimli parçaları client yap.') },
          { title: T('Measure the bundle', 'Bundle\'ı ölç'), text: T('<code>@next/bundle-analyzer</code> in CI; a new 200 KB dependency should be a visible decision in the PR.', 'CI\'da <code>@next/bundle-analyzer</code>; yeni 200 KB\'lık bir bağımlılık PR\'da görünür bir karar olmalı.') },
        ],
      },

      {
        id: 're-render',
        title: T('Re-render storms & INP', 'Re-render fırtınası & INP'),
        problem: T(
          'A live price feed pushes 100 updates per second. Every update lands in a global store, and every component subscribed to the whole store re-renders. Clicks wait behind renders: INP goes from 80 ms to 600 ms.',
          'Canlı fiyat akışı saniyede 100 güncelleme gönderiyor. Her güncelleme global store\'a düşüyor ve store\'un tamamına abone olan her component yeniden render oluyor. Tıklamalar render\'ların arkasında bekliyor: INP 80 ms\'den 600 ms\'ye çıkıyor.',
        ),
        stacks: {
          nest: {
            file: 'prices.gateway.ts',
            lang: 'typescript',
            broken: `
@WebSocketGateway()
export class PricesGateway {
  @WebSocketServer() server: Server;

  constructor(feed: PriceFeed) {
    // Every tick goes to every client immediately: ~100 messages/s. ||| Her tick anında her client'a gidiyor: saniyede ~100 mesaj.
    feed.on('tick', (t) => this.server.emit('price', t));
  }
}`,
            fixed: `
@WebSocketGateway()
export class PricesGateway {
  @WebSocketServer() server: Server;
  private pending = new Map<string, Tick>();       // latest tick per symbol ||| sembol başına son tick

  constructor(feed: PriceFeed) {
    feed.on('tick', (t) => this.pending.set(t.symbol, t));
    // One batched message every 250 ms, only the latest value per symbol. ||| 250 ms'de bir toplu mesaj, sembol başına sadece son değer.
    setInterval(() => {
      if (this.pending.size === 0) return;
      this.server.emit('prices', [...this.pending.values()]);
      this.pending.clear();
    }, 250);
  }
}`,
            derived: [
              { title: T('100 ticks per second for 20 symbols', '20 sembol için saniyede 100 tick'), broken: bad(T('100 messages/s per client', 'Client başına saniyede 100 mesaj')), fixed: good(T('4 messages/s, each with the latest 20 prices', 'Saniyede 4 mesaj, her biri son 20 fiyatla')) },
            ],
          },
          dotnet: {
            file: 'PriceHub.cs',
            lang: 'csharp',
            broken: `
// Every tick pushed to every connection as it arrives. ||| Her tick geldiği anda her bağlantıya gönderiliyor.
feed.Tick += async (_, tick) =>
    await hub.Clients.All.SendAsync("price", tick);`,
            fixed: `
// Coalesce on the server: a background service flushes the latest values. ||| Sunucuda birleştir: bir arka plan servisi son değerleri gönderir.
public sealed class PriceBroadcaster(IHubContext<PriceHub> hub, PriceFeed feed) : BackgroundService
{
    private readonly ConcurrentDictionary<string, Tick> _latest = new();

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        feed.Tick += (_, t) => _latest[t.Symbol] = t;
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(250));
        while (await timer.WaitForNextTickAsync(ct))
        {
            if (_latest.IsEmpty) continue;
            var batch = _latest.Values.ToArray();
            _latest.Clear();
            await hub.Clients.All.SendAsync("prices", batch, ct);
        }
    }
}`,
            derived: [
              { title: T('100 ticks per second', 'Saniyede 100 tick'), broken: bad(T('100 SignalR messages/s per connection', 'Bağlantı başına saniyede 100 SignalR mesajı')), fixed: good(T('4 batched messages/s', 'Saniyede 4 toplu mesaj')) },
            ],
          },
          react: {
            file: 'components/Watchlist.tsx',
            lang: 'tsx',
            broken: `
function Header() {
  // Subscribed to the WHOLE store: re-renders on every price tick. ||| Store'un TAMAMINA abone: her fiyat tick'inde re-render.
  const { user } = useMarketStore();
  return <UserMenu user={user} />;
}

function Watchlist() {
  const { prices } = useMarketStore();
  return <ul>{Object.values(prices).map((p, i) => <PriceRow key={i} price={p} />)}</ul>;
}`,
            fixed: `
function Header() {
  const user = useMarketStore((s) => s.user);       // only what it uses ||| sadece kullandığı
  return <UserMenu user={user} />;
}

function Watchlist() {
  const symbols = useMarketStore(useShallow((s) => Object.keys(s.prices)));
  return <ul>{symbols.map((sym) => <PriceRow key={sym} symbol={sym} />)}</ul>;
}

const PriceRow = memo(function PriceRow({ symbol }: { symbol: string }) {
  const price = useMarketStore((s) => s.prices[symbol]);   // only this row re-renders ||| sadece bu satır render olur
  return <li>{symbol}: {price.last}</li>;
});`,
            derived: [
              { title: T('Live prices + user clicks a button', 'Canlı fiyatlar + kullanıcı bir butona tıklıyor'), broken: bad(T('Whole tree re-renders ~100×/s; <strong>INP ~600 ms</strong>', 'Bütün ağaç saniyede ~100 kez render; <strong>INP ~600 ms</strong>')), fixed: good(T('Only changed rows re-render ~4×/s; <strong>INP ~80 ms</strong>', 'Sadece değişen satırlar saniyede ~4 kez render; <strong>INP ~80 ms</strong>')) },
            ],
          },
        },
        takeaways: [
          { title: T('Batch at the source', 'Kaynakta grupla'), text: T('No human reads 100 updates per second. Coalesce on the server and send the latest value a few times per second.', 'Hiçbir insan saniyede 100 güncelleme okumaz. Sunucuda birleştir ve son değeri saniyede birkaç kez gönder.') },
          { title: T('Subscribe narrowly', 'Dar abone ol'), text: T('Selectors (<code>useStore((s) => s.x)</code>, <code>useShallow</code>) so components re-render only when their data changes. Don\'t put fast-changing values in a big Context.', 'Selector\'lar (<code>useStore((s) => s.x)</code>, <code>useShallow</code>) ile component sadece kendi verisi değişince render olur. Hızlı değişen değeri büyük bir Context\'e koyma.') },
          { title: T('Stable keys', 'Stabil key\'ler'), text: T('Use ids, not indexes, as <code>key</code>; otherwise React reuses the wrong rows and memo can\'t help.', '<code>key</code> olarak index değil id kullan; yoksa React yanlış satırları yeniden kullanır ve memo işe yaramaz.') },
        ],
      },

      {
        id: 'long-lists',
        title: T('Long lists', 'Uzun listeler'),
        problem: T(
          '10,000 orders are fetched and rendered as 10,000 table rows: tens of thousands of DOM nodes. The first render takes seconds, scrolling stutters, and every filter change redraws everything.',
          '10.000 sipariş çekilip 10.000 tablo satırı olarak çiziliyor: on binlerce DOM düğümü. İlk render saniyeler sürüyor, kaydırma takılıyor ve her filtre değişikliği her şeyi yeniden çiziyor.',
        ),
        stacks: {
          nest: {
            file: 'orders.controller.ts',
            lang: 'typescript',
            broken: `
// "The table has client-side sorting, so send everything." ||| "Tabloda client tarafı sıralama var, o yüzden her şeyi gönder."
@Get('orders')
all() {
  return this.repo.find({ order: { createdAt: 'DESC' } });   // 10,000 rows ||| 10.000 satır
}`,
            fixed: `
// Cursor pagination + server-side filtering and sorting. ||| Cursor pagination + sunucu tarafı filtreleme ve sıralama.
@Get('orders')
async page(@Query() q: OrderQuery) {
  const rows = await this.repo.find({
    where: { status: q.status, ...(q.cursor && { createdAt: LessThan(new Date(q.cursor)) }) },
    order: { createdAt: 'DESC' },
    take: q.limit + 1,                 // one extra to know if there's a next page ||| sonraki sayfa var mı anlamak için bir fazla
  });
  const hasMore = rows.length > q.limit;
  const items = rows.slice(0, q.limit);
  return { items, nextCursor: hasMore ? items.at(-1)!.createdAt.toISOString() : null };
}`,
            derived: [
              { title: T('Orders page opens', 'Siparişler sayfası açılıyor'), broken: bad(T('10,000 rows, ~4 MB JSON', '10.000 satır, ~4 MB JSON')), fixed: good(T('50 rows + nextCursor, ~20 KB', '50 satır + nextCursor, ~20 KB')) },
            ],
          },
          dotnet: {
            file: 'OrderEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapGet("/orders", async (AppDb db) =>
    await db.Orders.OrderByDescending(o => o.CreatedAt).ToListAsync());`,
            fixed: `
group.MapGet("/orders", async ([AsParameters] OrderQuery q, AppDb db) =>
{
    var query = db.Orders.AsNoTracking().Where(o => q.Status == null || o.Status == q.Status);
    if (q.Cursor is { } c) query = query.Where(o => o.CreatedAt < c);       // keyset ||| keyset
    var rows = await query.OrderByDescending(o => o.CreatedAt).Take(q.Limit + 1)
        .Select(o => new OrderRow(o.Id, o.Number, o.Status, o.Total, o.CreatedAt))
        .ToListAsync();
    var hasMore = rows.Count > q.Limit;
    var items = rows.Take(q.Limit).ToList();
    return new { items, nextCursor = hasMore ? items[^1].CreatedAt : (DateTime?)null };
});`,
            derived: [
              { title: T('Orders page opens', 'Siparişler sayfası açılıyor'), broken: bad(T('10,000 tracked entities serialized', '10.000 takip edilen entity serialize ediliyor')), fixed: good(T('50 projected rows per page', 'Sayfa başına 50 projeksiyon satırı')) },
            ],
          },
          react: {
            file: 'components/OrderTable.tsx',
            lang: 'tsx',
            broken: `
function OrderTable({ orders }: { orders: Order[] }) {
  return (
    <table>
      <tbody>
        {/* 10,000 rows in the DOM, index as key ||| DOM'da 10.000 satır, key olarak index */}
        {orders.map((o, i) => <OrderRow key={i} order={o} />)}
      </tbody>
    </table>
  );
}`,
            fixed: `
function OrderTable() {
  const query = useInfiniteQuery({
    queryKey: ['orders'],
    queryFn: ({ pageParam, signal }) => getOrders({ cursor: pageParam, limit: 50 }, { signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const rows = query.data?.pages.flatMap((p) => p.items) ?? [];

  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: rows.length, getScrollElement: () => parentRef.current, estimateSize: () => 44, overscan: 10,
  });
  // Render only virtualizer.getVirtualItems() (~20 rows); fetch the next page near the end. ||| Sadece virtualizer.getVirtualItems() çiz (~20 satır); sona yaklaşınca sonraki sayfayı çek.
  return <VirtualRows parentRef={parentRef} virtualizer={virtualizer} rows={rows} onEnd={query.fetchNextPage} />;
}`,
            derived: [
              { title: T('Open the orders table and scroll', 'Siparişler tablosunu aç ve kaydır'), broken: bad(T('~60,000 DOM nodes; first render ~3 s; scrolling janky', '~60.000 DOM düğümü; ilk render ~3 sn; kaydırma takılıyor')), fixed: good(T('~20 rows in the DOM at any time; first render ~100 ms', 'Her an DOM\'da ~20 satır; ilk render ~100 ms')) },
              { title: T('Delete the first order', 'İlk siparişi sil'), broken: bad(T('Index keys shift: every row re-renders, wrong rows keep state', 'Index key\'ler kayıyor: her satır yeniden render, yanlış satırlar state tutuyor')), fixed: good(T('Stable id keys: only the removed row unmounts', 'Stabil id key\'ler: sadece silinen satır unmount oluyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Don\'t bring it all', 'Hepsini getirme'), text: T('Server-side pagination, filtering and sorting first. Most "the table is slow" problems are "the API returns everything" problems.', 'Önce sunucu tarafı sayfalama, filtreleme ve sıralama. "Tablo yavaş" sorunlarının çoğu aslında "API her şeyi dönüyor" sorunudur.') },
          { title: T('Virtualise what you keep', 'Tuttuğunu sanallaştır'), text: T('When the list must be long (infinite scroll, logs, chat), render only the visible rows with <code>@tanstack/react-virtual</code>.', 'Liste uzun olmak zorundaysa (sonsuz kaydırma, log, sohbet) <code>@tanstack/react-virtual</code> ile sadece görünen satırları çiz.') },
          { title: T('Keyset beats OFFSET', 'Keyset, OFFSET\'ten iyidir'), text: T('Cursor pagination costs the same on every page and doesn\'t skip or duplicate rows when new data arrives.', 'Cursor pagination her sayfada aynı maliyettedir ve yeni veri gelince satır atlamaz ya da tekrarlamaz.') },
        ],
      },
    ],
  });
})();
