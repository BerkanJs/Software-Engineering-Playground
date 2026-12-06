/* Field note F11: The boundary between server and browser (Next.js). Week 35. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F11',
    kind: 'field',
    weeks: ['35'],
    title: T('Hydration Mismatch & the SSR/CSR Boundary', 'Hydration Mismatch ve SSR/CSR Sınırı'),
    summary: T(
      'Writing the filter to the URL with <code>router.replace</code> started a full navigation: server components re-ran, data was fetched again, scroll reset, and a deep link re-triggered itself on mount. The same server/browser boundary also caused double fetching and hydration mismatches.',
      'Filtreyi URL\'e <code>router.replace</code> ile yazmak tam bir gezinme başlattı: sunucu komponentleri yeniden çalıştı, veri tekrar çekildi, kaydırma sıfırlandı ve doğrudan bağlantı mount olurken kendini yeniden tetikledi. Aynı sunucu/tarayıcı sınırı çift veri çekmeye ve hydration uyuşmazlıklarına da yol açtı.',
    ),
    rule: T(
      'Writing state to the URL is not navigating: use <code>history.replaceState</code>. Fetch each piece of data on one side and hand it over. Render only what both sides can compute identically; browser-only values come after mount.',
      'Durumu URL\'e yazmak gezinmek değildir: <code>history.replaceState</code> kullan. Her veriyi bir tarafta çek ve diğerine aktar. Sadece iki tarafın da aynı hesaplayabileceğini render et; sadece tarayıcıda olan değerler mount\'tan sonra gelir.',
    ),

    topics: [
      {
        id: 'url-state',
        title: T('URL state without navigating', 'Gezinmeden URL durumu'),
        problem: T('Every filter change called <code>router.replace</code>, re-running the page\'s server components. On a deep link, the component synced the URL on mount with the same call and navigated again.', 'Her filtre değişikliği <code>router.replace</code> çağırıyor ve sayfanın sunucu komponentlerini yeniden çalıştırıyordu. Doğrudan bağlantıda komponent, mount olurken URL\'i aynı çağrıyla senkronluyor ve tekrar geziniyordu.'),
        stacks: {
          react: {
            file: 'app/customers/CustomerFilters.tsx',
            lang: 'tsx',
            broken: `
'use client';
export function CustomerFilters({ initial }: { initial: Filters }) {
  const router = useRouter();
  const [filters, setFilters] = useState(initial);

  useEffect(() => {
    // "Sync the URL" on mount = a navigation on every deep link ||| Mount'ta "URL'i senkronla" = her doğrudan bağlantıda bir gezinme
    router.replace(\`/customers?\${toQuery(filters)}\`);
  }, [filters, router]);

  return <StatusSelect value={filters.status} onChange={(status) => setFilters({ ...filters, status })} />;
}`,
            fixed: `
'use client';
export function CustomerFilters({ initial }: { initial: Filters }) {
  const [filters, setFilters] = useState(initial);

  function update(next: Filters) {
    setFilters(next);
    // Only the address bar changes. No router, no server components, no refetch. ||| Sadece adres çubuğu değişir. Router yok, sunucu komponenti yok, tekrar çekme yok.
    window.history.replaceState(null, '', \`/customers?\${toQuery(next)}\`);
  }
  // No effect on mount: the URL already matches what the server rendered. ||| Mount'ta effect yok: URL zaten sunucunun çizdiğiyle aynı.

  return <StatusSelect value={filters.status} onChange={(status) => update({ ...filters, status })} />;
}
// Filtering itself is client-side on the loaded list, or a client query keyed by filters. ||| Filtrelemenin kendisi yüklü liste üzerinde istemcide ya da filtrelerle anahtarlanmış bir istemci sorgusu.`,
            derived: [
              { title: T('Change status filter', 'Durum filtresini değiştir'), broken: bad(T('Navigation: server components re-run, blank flash, scroll to top', 'Gezinme: sunucu komponentleri yeniden çalışıyor, boş ekran, kaydırma başa')), fixed: good(T('URL updated, list and scroll stay', 'URL güncellendi, liste ve kaydırma yerinde')) },
              { title: T('Open <code>/customers?status=active</code> directly', '<code>/customers?status=active</code>\'i doğrudan aç'), broken: bad(T('Mount → replace → remount → replace… page "reopens itself"', 'Mount → replace → remount → replace… sayfa "kendini yeniden açıyor"')), fixed: good(T('One render, no extra navigation', 'Tek render, ek gezinme yok')) },
              { title: T('Reload / share link / back button', 'Yenile / bağlantıyı paylaş / geri tuşu'), broken: good(T('Filter kept', 'Filtre korunuyor')), fixed: good(T('Filter kept; no extra history entries', 'Filtre korunuyor; fazladan geçmiş kaydı yok')) },
            ],
          },
        },
        takeaways: [
          { title: T('Updating ≠ navigating', 'Güncellemek ≠ gezinmek'), text: T('<code>router.replace</code> navigates; changing the URL is only its side effect.', '<code>router.replace</code> gezinir; URL\'i değiştirmek sadece yan etkisidir.') },
          { title: T('Writing the URL on mount is a loop risk', 'Mount\'ta URL yazmak döngü riskidir'), text: T('If it navigates, the component mounts again and writes again.', 'Gezinirse komponent yeniden mount olur ve yeniden yazar.') },
          { title: T('Your gut was right', 'Hissin doğruydu'), text: T('"It feels like it re-enters the page" literally meant a new navigation.', '"Sayfaya yeniden giriyor gibi" hissi, kelimenin tam anlamıyla yeni bir gezinmeydi.') },
        ],
      },

      {
        id: 'double-fetch',
        title: T('Fetched twice: server, then browser', 'İki kez çekilen: önce sunucu, sonra tarayıcı'),
        problem: T('The page fetched the customer list on the server to render HTML; the client component then mounted and called the same endpoint again through React Query, which knew nothing about the server\'s result.', 'Sayfa HTML\'i çizmek için müşteri listesini sunucuda çekiyordu; istemci komponenti sonra mount olup aynı ucu React Query ile tekrar çağırıyordu ve React Query sunucunun sonucundan habersizdi.'),
        stacks: {
          react: {
            file: 'app/customers/page.tsx',
            lang: 'tsx',
            broken: `
// Server component ||| Sunucu komponenti
export default async function Page() {
  const customers = await api.customers.list();     // request #1 (server) ||| istek #1 (sunucu)
  return <CustomerTable fallback={customers} />;
}

// Client component ||| İstemci komponenti
'use client';
function CustomerTable({ fallback }: { fallback: Customer[] }) {
  const { data = fallback } = useQuery({ queryKey: ['customers', tenantId], queryFn: fetchCustomers }); // request #2 ||| istek #2
  return <Table rows={data} />;
}`,
            fixed: `
// Server: fetch once and put it into the query cache that will be sent along. ||| Sunucu: bir kez çek ve birlikte gönderilecek sorgu cache'ine koy.
export default async function Page() {
  const qc = new QueryClient();
  await qc.prefetchQuery({ queryKey: ['customers', tenantId], queryFn: () => api.customers.list() });
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <CustomerTable />
    </HydrationBoundary>
  );
}

'use client';
function CustomerTable() {
  // Same key: the data is already in the cache, so no request on mount. ||| Aynı anahtar: veri zaten cache'te, mount'ta istek yok.
  const { data } = useQuery({ queryKey: ['customers', tenantId], queryFn: fetchCustomers, staleTime: 60_000 });
  return <Table rows={data ?? []} />;
}`,
            derived: [
              { title: T('Page view', 'Sayfa görüntüleme'), broken: bad(T('2 requests for the same list (server + browser)', 'Aynı liste için 2 istek (sunucu + tarayıcı)'), T('2× database load, unnoticed for months', '2× veritabanı yükü, aylarca fark edilmiyor')), fixed: good(T('1 request on the server; browser reuses it', 'Sunucuda 1 istek; tarayıcı onu kullanıyor')) },
              { title: T('User edits a row, then a refetch on mount lands', 'Kullanıcı bir satırı düzenliyor, sonra mount\'taki tekrar çekme geliyor'), broken: bad(T('Edit flickers back to the older value', 'Düzenleme eski değere geri titriyor')), fixed: good(T('No mount refetch; the mutation updates the cache', 'Mount\'ta tekrar çekme yok; mutation cache\'i güncelliyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Look in the Network tab', 'Network sekmesine bak'), text: T('A browser request for data that\'s already in the HTML is a double fetch.', 'Zaten HTML\'de olan bir veri için tarayıcı isteği, çift çekmedir.') },
          { title: T('Hand it over, don\'t refetch', 'Aktar, tekrar çekme'), text: T('Prefetch on the server, dehydrate, and let the client read the same key.', 'Sunucuda önceden çek, aktar ve istemcinin aynı anahtarı okumasına izin ver.') },
          { title: T('Expensive with microservices', 'Mikroserviste pahalı'), text: T('There every duplicate is several network hops; that\'s why BFFs exist.', 'Orada her tekrar birkaç ağ turudur; BFF\'ler bu yüzden var.') },
        ],
      },

      {
        id: 'hydration',
        title: T('Same output on both sides', 'İki tarafta aynı çıktı'),
        problem: T('A table rendered "last activity" with <code>toLocaleString()</code> and read the saved column layout from <code>localStorage</code> during render. The server (UTC, no storage) and the browser (Istanbul, stored layout) produced different HTML.', 'Bir tablo "son aktivite"yi <code>toLocaleString()</code> ile çiziyor ve kayıtlı sütun düzenini render sırasında <code>localStorage</code>\'dan okuyordu. Sunucu (UTC, depo yok) ile tarayıcı (İstanbul, kayıtlı düzen) farklı HTML üretti.'),
        stacks: {
          react: {
            file: 'components/ActivityTable.tsx',
            lang: 'tsx',
            broken: `
'use client';
export function ActivityTable({ rows }: { rows: Activity[] }) {
  // Side effect + browser-only value during render. ||| Render sırasında yan etki + sadece tarayıcıda olan değer.
  const columns = typeof window !== 'undefined'
    ? JSON.parse(localStorage.getItem('activity-columns') ?? '[]')
    : DEFAULT_COLUMNS;
  analytics.track('table_viewed');              // runs on every render, twice in dev ||| her render'da çalışır, dev'de iki kez

  return rows.map((r) => (
    <Row key={r.id} columns={columns}
         when={new Date(r.at).toLocaleString()} />  // server: UTC, browser: +03:00 ||| sunucu: UTC, tarayıcı: +03:00
  ));
}`,
            fixed: `
'use client';
export function ActivityTable({ rows }: { rows: Activity[] }) {
  // First render = what the server can also produce. ||| İlk render = sunucunun da üretebileceği şey.
  const [columns, setColumns] = useState(DEFAULT_COLUMNS);

  useEffect(() => {
    // Browser-only things after mount. ||| Sadece tarayıcıya ait şeyler mount'tan sonra.
    const saved = localStorage.getItem('activity-columns');
    if (saved) setColumns(JSON.parse(saved));
    analytics.track('table_viewed');            // once per mount ||| mount başına bir kez
  }, []);

  return rows.map((r) => (
    <Row key={r.id} columns={columns}
         when={<LocalTime iso={r.at} />} />      // renders the ISO string, formats after mount ||| ISO metni çizer, mount'tan sonra biçimler
  ));
}`,
            derived: [
              { title: T('Page load in Istanbul, server in UTC', 'Sayfa İstanbul\'da açılıyor, sunucu UTC\'de'), broken: bad(T('Hydration mismatch warning; React re-renders, text jumps 3 h', 'Hydration uyuşmazlığı uyarısı; React yeniden çiziyor, metin 3 saat zıplıyor')), fixed: good(T('Identical first render; local time appears after mount', 'Aynı ilk render; yerel saat mount\'tan sonra görünüyor')) },
              { title: T('User has a saved column layout', 'Kullanıcının kayıtlı sütun düzeni var'), broken: bad(T('Server HTML thrown away, table flickers', 'Sunucu HTML\'i atılıyor, tablo titriyor')), fixed: good(T('Default columns, then the saved layout', 'Varsayılan sütunlar, sonra kayıtlı düzen')) },
              { title: T('Analytics event count in development', 'Geliştirmede analytics olay sayısı'), broken: bad(T('2+ events per view (render runs twice)', 'Görüntüleme başına 2+ olay (render iki kez çalışıyor)')), fixed: good(T('1 per mount', 'Mount başına 1')) },
            ],
          },
        },
        takeaways: [
          { title: T('Ask "where is this known?"', '"Bu nerede belli oluyor?" diye sor'), text: T('Lists on the server, theme/time zone/storage in the browser, secrets only on the server.', 'Listeler sunucuda, tema/saat dilimi/depo tarayıcıda, sırlar sadece sunucuda.') },
          { title: T('Render is pure', 'Render saftır'), text: T('No requests, no storage writes, no tracking inside the render function.', 'Render fonksiyonunun içinde istek yok, depoya yazma yok, izleme yok.') },
          { title: T('Raw on the server, formatted in the browser', 'Sunucuda ham, tarayıcıda biçimli'), text: T('Dates are the most common mismatch; format them after mount.', 'Tarihler en yaygın uyuşmazlıktır; onları mount\'tan sonra biçimle.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F11 = {
    'url-state': {
      whatIf: [
        T('Every filter click costs a server render and a data request, and the page feels slow for no visible reason.', 'Her filtre tıklaması bir sunucu render\'ına ve bir veri isteğine mal olur ve sayfa görünür bir sebep olmadan yavaş hissettirir.'),
        T('Shared links open into a flickering loop on slower connections.', 'Paylaşılan bağlantılar yavaş bağlantılarda titreyen bir döngüyle açılır.'),
      ],
      logs: { react: { broken: ['> select status = active', 'w RSC request /customers?status=active&_rsc=… (navigation)', 'w GET /api/customers (again)', 'i scrollTop 840 → 0'], fixed: ['> select status = active', 'i history.replaceState → /customers?status=active', 'i no network requests'] } },
    },
    'double-fetch': {
      whatIf: [
        T('Every page view doubles the load on the API and the database; at scale that\'s a whole extra server for nothing.', 'Her sayfa görüntüleme API ve veritabanı yükünü ikiye katlar; ölçekte bu, hiçbir şey için koca bir ekstra sunucudur.'),
        T('A late client refetch can overwrite a fresher optimistic update.', 'Geç gelen bir istemci tekrar çekmesi daha taze bir iyimser güncellemenin üstüne yazabilir.'),
      ],
      logs: { react: { broken: ['i [server] GET /api/customers 200 (142 ms)', 'w [browser] GET /api/customers 200 (138 ms) — same data'], fixed: ['i [server] GET /api/customers 200 (142 ms)', 'i [browser] query [customers,t1] hydrated, no request'] } },
    },
    hydration: {
      whatIf: [
        T('React discards the server HTML and redraws, so server rendering\'s speed benefit is lost on exactly those components.', 'React sunucu HTML\'ini atıp yeniden çizer; sunucu render\'ının hız avantajı tam o komponentlerde kaybolur.'),
        T('Analytics numbers are inflated by double renders, and decisions are made on them.', 'Analytics sayıları çift render\'larla şişer ve kararlar bunlarla verilir.'),
      ],
      logs: { react: { broken: ['e Warning: Text content did not match. Server: "8/29/2026, 11:02:00 AM" Client: "29.08.2026 14:02:00"', 'w Hydration failed; client re-rendered the root'], fixed: ['i hydrated without warnings', 'i LocalTime → 29.08.2026 14:02 (after mount)'] } },
    },
  };
})();
