/* Field note F04: Thundering herds on both sides (cache stampede + request floods). Weeks 34 + 35. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F04',
    kind: 'field',
    weeks: ['34', '35'],
    title: T('Thundering Herd: Cache Stampede & Request Deduplication', 'Thundering Herd: Cache Stampede ve İstek Tekilleştirme'),
    summary: T(
      'Server side: at 09:00 the dashboard cache expired and 40 people ran the same 3-second query at once, filling the connection pool for the whole API. Client side: five components each fetched <code>/auth/me</code> on page load.',
      'Sunucu tarafı: 09:00\'da dashboard cache\'i bitti ve 40 kişi aynı 3 saniyelik sorguyu aynı anda çalıştırdı; bağlantı havuzu bütün API için doldu. İstemci tarafı: sayfa açılırken beş komponent ayrı ayrı <code>/auth/me</code> çekti.',
    ),
    rule: T(
      'Run it once, let the rest wait (single flight). Serve stale while refreshing, add jitter, cache misses briefly. On the client, keep shared data in one provider; know whether you need dedupe, batching, throttle/debounce or a concurrency limit.',
      'Bir kez çalıştır, diğerleri beklesin (single flight). Yenilerken eskisini ver, jitter ekle, bulunamayanları kısa süre cache\'le. İstemcide ortak veriyi tek bir sağlayıcıda tut; tekilleştirme mi, batching mi, throttle/debounce mu, eşzamanlılık sınırı mı lazım, bil.',
    ),

    topics: [
      {
        id: 'stampede',
        title: T('Dashboard cache stampede', 'Dashboard cache izdihamı'),
        problem: T('A plain get → compute → set cache. When the 5-minute TTL ran out at 09:00, every waiting request found it empty and ran the expensive query itself.', 'Düz bir get → hesapla → set cache. 5 dakikalık süre 09:00\'da dolunca bekleyen her istek cache\'i boş buldu ve pahalı sorguyu kendisi çalıştırdı.'),
        stacks: {
          nest: {
            file: 'dashboard/dashboard.service.ts',
            lang: 'typescript',
            broken: `
async getDashboard(tenantId: string) {
  const cached = await this.redis.get(\`dash:\${tenantId}\`);
  if (cached) return JSON.parse(cached);

  // 40 requests can be here at the same moment ||| 40 istek aynı anda burada olabilir
  const data = await this.buildDashboard(tenantId);      // 3 s TimescaleDB query ||| 3 sn TimescaleDB sorgusu
  await this.redis.set(\`dash:\${tenantId}\`, JSON.stringify(data), 'EX', 300);
  return data;
}

async getCustomer(id: string) {
  // null is never cached: unknown ids hit the DB every time ||| null hiç cache'lenmiyor: olmayan id her seferinde DB'ye gider
  return this.cache.getOrSet(\`customer:\${id}\`, () => this.repo.findOneBy({ id }));
}`,
            fixed: `
private inflight = new Map<string, Promise<unknown>>();

async wrap<T>(key: string, fn: () => Promise<T>, softSec = 300, hardSec = 900): Promise<T> {
  const raw = await this.redis.get(key);
  if (raw) {
    const env = JSON.parse(raw) as { value: T; softUntil: number };
    if (Date.now() > env.softUntil) {
      // Old but present: answer now, refresh in the background (one pod, via lock). ||| Eski ama var: hemen cevap ver, arkada yenile (kilitle, tek pod).
      void this.lock.withLock(\`refresh:\${key}\`, 30_000, () => this.store(key, fn, softSec, hardSec))
        .catch((e) => this.logger.warn(\`refresh failed \${key}\`, e));
    }
    return env.value;
  }
  // Truly empty: one computation per key, everyone else awaits it. ||| Gerçekten boş: anahtar başına tek hesaplama, diğerleri onu bekler.
  let p = this.inflight.get(key) as Promise<T> | undefined;
  if (!p) {
    p = this.store(key, fn, softSec, hardSec).finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
  }
  return p;
}

private async store<T>(key: string, fn: () => Promise<T>, softSec: number, hardSec: number) {
  const value = await fn();                                 // may be null: cache that too (short) ||| null olabilir: onu da cache'le (kısa)
  const jitter = 1 + (Math.random() * 0.2 - 0.1);           // ±10%: keys don't all expire together ||| ±%10: anahtarlar aynı anda bitmez
  const hard = value === null ? 60 : Math.round(hardSec * jitter);
  await this.redis.set(key, JSON.stringify({ value, softUntil: Date.now() + softSec * 1000 }), 'EX', hard);
  return value;
}`,
            derived: [
              { title: T('09:00, cache expires, 40 users open the dashboard', '09:00, cache bitiyor, 40 kullanıcı dashboard\'u açıyor'), broken: crash(T('40 × 3 s queries; pool (10) full → <strong>whole API times out</strong>', '40 × 3 sn sorgu; havuz (10) dolu → <strong>tüm API zaman aşımında</strong>')), fixed: good(T('40 answered from the stale copy in ≈ 1 ms; 1 refresh query', '40\'ı eski kopyadan ≈ 1 ms\'de cevaplandı; 1 yenileme sorgusu')) },
              { title: T('Cold start (cache empty), 40 users', 'Soğuk başlangıç (cache boş), 40 kullanıcı'), broken: bad(T('40 queries', '40 sorgu')), fixed: good(T('1 query per pod; the other requests share it', 'Pod başına 1 sorgu; diğer istekler onu paylaşıyor')) },
              { title: T('1,000 requests for a customer id that doesn\'t exist', 'Var olmayan bir müşteri id\'si için 1.000 istek'), broken: bad(T('1,000 database queries', '1.000 veritabanı sorgusu')), fixed: good(T('1 query; <code>null</code> cached for 60 s', '1 sorgu; <code>null</code> 60 sn cache\'te')) },
              { title: T('Deploy warms 5,000 keys at once', 'Deploy 5.000 anahtarı aynı anda ısıtıyor'), broken: bad(T('All expire in the same second 15 min later', '15 dk sonra hepsi aynı saniyede bitiyor')), fixed: good(T('Expiry spread over ±90 s', 'Bitişler ±90 sn\'ye yayılıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('40 people are enough', '40 kişi yeter'), text: T('A stampede is a concurrency problem, not a scale problem.', 'İzdiham bir ölçek sorunu değil, eşzamanlılık sorunudur.') },
          { title: T('Stale beats slow', 'Eski, yavaştan iyidir'), text: T('A few seconds of old dashboard data is fine. A 3-second wait for everyone isn\'t.', 'Birkaç saniyelik eski dashboard verisi sorun değil. Herkesin 3 saniye beklemesi sorun.') },
          { title: T('<code>finally</code> clears the slot', '<code>finally</code> yeri boşaltır'), text: T('Without it, one failure pins the key to a rejected promise forever.', 'Onsuz tek bir hata, anahtarı sonsuza kadar reddedilmiş bir promise\'e çiviler.') },
        ],
      },

      {
        id: 'dedupe',
        title: T('Five components, one request', 'Beş komponent, tek istek'),
        problem: T('User menu, permission check, notification badge, theme provider and side menu each called <code>/auth/me</code> on mount. Five identical requests on every page load.', 'Kullanıcı menüsü, yetki kontrolü, bildirim rozeti, tema sağlayıcı ve yan menü mount olurken ayrı ayrı <code>/auth/me</code> çağırıyordu. Her sayfa yüklemesinde beş aynı istek.'),
        stacks: {
          react: {
            file: 'components/UserMenu.tsx (and 4 others)',
            lang: 'tsx',
            broken: `
// The same hook body copied into five components. ||| Aynı hook gövdesi beş komponente kopyalanmış.
function UserMenu() {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    api.get('/auth/me').then((r) => setMe(r.data));   // ×5 on every page load ||| her sayfa yüklemesinde ×5
  }, []);
  return me ? <Avatar user={me} /> : null;
}`,
            fixed: `
// One query key: React Query runs it once and shares the result. ||| Tek sorgu anahtarı: React Query bir kez çalıştırır ve sonucu paylaşır.
export function useMe() {
  return useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => api.get<Me>('/auth/me').then((r) => r.data),
    staleTime: 5 * 60_000,          // don't refetch on every mount ||| her mount'ta tekrar çekme
  });
}

function UserMenu() {
  const { data: me } = useMe();     // 5 components, 1 request ||| 5 komponent, 1 istek
  return me ? <Avatar user={me} /> : null;
}

// Without React Query: the same idea in 6 lines. ||| React Query olmadan: aynı fikir 6 satırda.
const inflight = new Map<string, Promise<unknown>>();
export function once<T>(key: string, run: () => Promise<T>): Promise<T> {
  if (!inflight.has(key)) inflight.set(key, run().finally(() => inflight.delete(key)));
  return inflight.get(key) as Promise<T>;
}`,
            derived: [
              { title: T('Page load', 'Sayfa yükleme'), broken: bad(T('5 × <code>/auth/me</code>: 5 token checks, 5 Redis reads, 5 user queries', '5 × <code>/auth/me</code>: 5 token kontrolü, 5 Redis okuma, 5 kullanıcı sorgusu')), fixed: good(T('1 request, shared by all five', '1 istek, beşi paylaşıyor')) },
              { title: T('Token expires right at page load', 'Token tam sayfa yüklenirken bitiyor'), broken: bad(T('5 × 401 → 5 refreshes (the F01 race)', '5 × 401 → 5 refresh (F01 yarışı)')), fixed: good(T('1 × 401 → 1 refresh', '1 × 401 → 1 refresh')) },
              { title: T('Navigate between pages', 'Sayfalar arasında gezinme'), broken: bad(T('5 more requests per page', 'Sayfa başına 5 istek daha')), fixed: good(T('0: served from cache for 5 min', '0: 5 dk boyunca cache\'ten')) },
            ],
          },
        },
        takeaways: [
          { title: T('The unmade request is cheapest', 'Yapılmayan istek en ucuzudur'), text: T('Shared data in one provider beats any gateway trick.', 'Tek sağlayıcıdaki ortak veri, her türlü gateway numarasından iyidir.') },
          { title: T('Batching ≠ deduplication', 'Batching ≠ tekilleştirme'), text: T('Five identical requests in one batch are still five requests.', 'Tek pakette beş aynı istek hâlâ beş istektir.') },
          { title: T('Diagnose in 10 seconds', '10 saniyede teşhis'), text: T('Network tab, sort by URL. Duplicates are the bug.', 'Network sekmesi, URL\'ye göre sırala. Tekrar edenler bug\'ın ta kendisi.') },
        ],
      },

      {
        id: 'rate-tools',
        title: T('Debounce, throttle, concurrency limit', 'Debounce, throttle, eşzamanlılık sınırı'),
        problem: T('The search box queried on every keystroke, and ten selected files started uploading at once. Both were "too many requests", but they needed different tools.', 'Arama kutusu her tuşta sorgu atıyordu ve seçilen on dosya aynı anda yüklenmeye başlıyordu. İkisi de "çok fazla istek"ti ama farklı araçlar gerektiriyordu.'),
        stacks: {
          react: {
            file: 'features/search-and-upload.tsx',
            lang: 'tsx',
            broken: `
// Every letter sends a request; answers can arrive out of order. ||| Her harf bir istek gönderiyor; cevaplar karışık sırayla gelebilir.
<input onChange={(e) => search(e.target.value)} />

// All 10 uploads open at once: the browser\'s connection limit and the server\'s ||| 10 yüklemenin hepsi aynı anda açık: tarayıcının bağlantı sınırı ve sunucunun
// upload workers are saturated, and the progress bars all crawl. ||| yükleme işçileri doluyor ve ilerleme çubuklarının hepsi sürünüyor.
await Promise.all(files.map((f) => upload(f)));

// "Fix" for double submit: throttle the button (wrong tool). ||| Çift gönderim "çözümü": butonu throttle'lamak (yanlış araç).
<button onClick={throttle(save, 1000)}>Save</button>`,
            fixed: `
// Debounce: wait until typing settles, then search once. Cancel stale requests. ||| Debounce: yazma durulana kadar bekle, sonra bir kez ara. Eski istekleri iptal et.
const debounced = useDebouncedValue(query, 300);
const { data } = useQuery({
  queryKey: ['search', debounced],
  queryFn: ({ signal }) => api.get('/search', { params: { q: debounced }, signal }),
  enabled: debounced.length >= 2,
});

// Concurrency limit: at most 3 uploads open; the 4th starts when one finishes. ||| Eşzamanlılık sınırı: en fazla 3 yükleme açık; 4.'sü biri bitince başlar.
const limit = pLimit(3);
await Promise.all(files.map((f) => limit(() => upload(f))));

// Double submit is a repetition problem: block while in flight + idempotency key. ||| Çift gönderim bir tekrar sorunudur: uçarken kilitle + idempotency key.
const save = useMutation({ mutationFn: (dto) => api.post('/orders', dto, { headers: { 'Idempotency-Key': key } }) });
<button disabled={save.isPending} onClick={() => save.mutate(form)}>Save</button>`,
            derived: [
              { title: T('User types "customer" (8 letters)', 'Kullanıcı "customer" yazıyor (8 harf)'), broken: bad(T('8 requests; an older answer can overwrite the newer one', '8 istek; eski bir cevap yenisinin üstüne yazabiliyor')), fixed: good(T('1 request after 300 ms of quiet', '300 ms sessizlikten sonra 1 istek')) },
              { title: T('10 files × 20 MB selected', '10 dosya × 20 MB seçildi'), broken: bad(T('10 open uploads, first one finishes after ≈ all of them', '10 açık yükleme, ilki neredeyse hepsiyle birlikte bitiyor')), fixed: good(T('3 at a time; files complete one after another', 'Aynı anda 3; dosyalar birbiri ardına tamamlanıyor')) },
              { title: T('Double click on "Save"', '"Kaydet"e çift tıklama'), broken: bad(T('Throttle lets the 2nd through after 1 s on a slow network', 'Throttle yavaş ağda 1 sn sonra 2.\'yi geçiriyor')), fixed: good(T('Button disabled while pending; server dedupes by key', 'Bekleme sırasında buton kapalı; sunucu anahtara göre tekilleştiriyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Debounce = only at the end', 'Debounce = sadece sonda'), text: T('Search boxes, resize, autosave. Throttle = at a steady pace: scroll, drag.', 'Arama kutusu, pencere boyutu, otomatik kayıt. Throttle = düzenli aralıkla: kaydırma, sürükleme.') },
          { title: T('Throttle ≠ concurrency limit', 'Throttle ≠ eşzamanlılık sınırı'), text: T('"How many start per second" vs "how many are open at once". Uploads need the second.', '"Saniyede kaç tane başlasın" ile "aynı anda kaç tane açık". Yüklemeler ikincisini ister.') },
          { title: T('Repetition isn\'t rate', 'Tekrar, hız değildir'), text: T('Double submits are fixed by idempotency, not by slowing the button down.', 'Çift gönderim butonu yavaşlatarak değil, idempotency ile çözülür.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F04 = {
    stampede: {
      whatIf: [
        T('One slow, popular screen drags every other endpoint down with it, because they all share the same connection pool.', 'Tek bir yavaş ve popüler ekran, aynı bağlantı havuzunu paylaştıkları için diğer bütün uçları da beraberinde aşağı çeker.'),
        T('The outage repeats every 5 minutes at peak hours, exactly when the TTL runs out.', 'Kesinti yoğun saatlerde her 5 dakikada bir, tam süre dolduğunda tekrar eder.'),
      ],
      logs: { nest: { broken: ['> 09:00:00 GET /dashboard ×40', 'w timescale: 40 concurrent "dashboard_summary" queries', 'e pool: timeout acquiring connection (10/10 busy, 30 waiting)', 'e GET /customers 500 · GET /tasks 500'], fixed: ['> 09:00:00 GET /dashboard ×40', 'i 40 × served stale (age 301 s) in ≈ 1 ms', 'i refresh:dash:t1 lock acquired → 1 query (2.9 s)'] } },
    },
    dedupe: {
      whatIf: [
        T('Every new component that needs the user adds another request per page; the count grows silently with the codebase.', 'Kullanıcıya ihtiyaç duyan her yeni komponent sayfa başına bir istek daha ekler; sayı kod tabanıyla birlikte sessizce büyür.'),
        T('Rate limits trigger for normal users, because one page load already looks like a burst.', 'Rate limit normal kullanıcılar için tetiklenir, çünkü tek bir sayfa yüklemesi bile ani bir patlama gibi görünür.'),
      ],
      logs: { react: { broken: ['> Network tab, sorted by URL', 'w /auth/me ×5 (17 ms apart)'], fixed: ['> Network tab, sorted by URL', 'i /auth/me ×1'] } },
    },
    'rate-tools': {
      whatIf: [
        T('Search results flicker and sometimes show the answer for "cust" after the user finished typing "customer".', 'Arama sonuçları titreşir ve bazen kullanıcı "customer" yazmayı bitirdikten sonra "cust" için gelen cevabı gösterir.'),
        T('Throttled save buttons still create duplicate orders on slow connections.', 'Throttle\'lanmış kaydet butonları yavaş bağlantılarda yine çift sipariş oluşturur.'),
      ],
      logs: { react: { broken: ['> type "customer"', 'w GET /search?q=c … ?q=customer (8 requests)', 'w response for "cust" arrived last'], fixed: ['> type "customer"', 'i GET /search?q=customer (1 request, 300 ms after last key)'] } },
    },
  };
})();
