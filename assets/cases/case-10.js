/* Case 10: Timeouts & Retries. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '10',
    title: T('Timeouts & Retries', 'Timeout & Retry'),
    summary: T(
      'The first resilience tools: how long to wait, and whether to try again. Both are simple, both are easy to get wrong, and wrong retries turn a partial outage into a full one.',
      'İlk resilience araçları: ne kadar bekleyeceğin ve tekrar deneyip denemeyeceğin. İkisi de basit, ikisi de kolayca yanlış yapılır; yanlış retry kısmi bir kesintiyi tam bir kesintiye çevirir.',
    ),
    rule: T(
      'Every wait is bounded and inner timeouts are shorter than outer ones. Retry only transient errors on idempotent operations, a few times, with exponential backoff + jitter, honouring <code>Retry-After</code>, in one layer.',
      'Her bekleme sınırlı ve içteki timeout dıştakinden kısa olsun. Sadece geçici hataları, idempotent işlemlerde, birkaç kez, exponential backoff + jitter ile, <code>Retry-After</code>\'a uyarak ve tek bir katmanda tekrar dene.',
    ),

    topics: [
      {
        id: 'deadline',
        title: T('Timeout budgets (deadlines)', 'Timeout bütçesi (deadline)'),
        problem: T(
          'Each of three sub-calls has its own "safe" 5-second timeout. Each respects it, and the request still takes 12 seconds. The load balancer gave up at 5; the server kept working for nobody.',
          'Üç alt çağrının her biri kendi "güvenli" 5 saniyelik timeout\'una sahip. Her biri buna uyuyor ve istek yine de 12 saniye sürüyor. Load balancer 5. saniyede vazgeçti; sunucu ise kimse için çalışmaya devam etti.',
        ),
        stacks: {
          nest: {
            file: 'answer.service.ts',
            lang: 'typescript',
            broken: `
async answer(question: string) {
  // Each call gets its own 5 s, regardless of how much time is left. ||| Her çağrı ne kadar süre kaldığına bakmadan kendi 5 sn'sini alıyor.
  const chunks = await this.search.find(question, { signal: AbortSignal.timeout(5_000) });
  const docs = await this.docs.load(chunks, { signal: AbortSignal.timeout(5_000) });
  return this.llm.complete(prompt(docs, question), { signal: AbortSignal.timeout(5_000) });
}`,
            fixed: `
async answer(question: string, clientSignal: AbortSignal) {
  const deadline = createDeadline(4_500);           // below the LB's 5 s ||| LB'nin 5 sn'sinin altında
  const signal = (max?: number) => AbortSignal.any([clientSignal, deadline.signal(max)]);

  const chunks = await this.search.find(question, { signal: signal(1_500) });
  const docs = await this.docs.load(chunks, { signal: signal(1_000) });
  return this.llm.complete(prompt(docs, question), { signal: signal() });  // whatever is left ||| kalan ne varsa
}
// Controller: pass req.signal (or abort on req.on('close')) as clientSignal. ||| Controller: clientSignal olarak req.signal ver (ya da req.on('close')'da abort et).`,
            derived: [
              { title: T('All three dependencies are slow (4 s each)', 'Üç bağımlılık da yavaş (her biri 4 sn)'), broken: bad(T('Request takes <strong>12 s</strong>; LB returned 504 at 5 s; work continued for 7 s', 'İstek <strong>12 sn</strong> sürüyor; LB 5. sn\'de 504 döndü; iş 7 sn daha devam etti')), fixed: good(T('Fails at <strong>4.5 s</strong> with a clear timeout; nothing runs after the deadline', '<strong>4.5 sn</strong>\'de net bir timeout ile bitiyor; deadline\'dan sonra hiçbir şey çalışmıyor')) },
              { title: T('User closes the tab after 1 s', 'Kullanıcı 1 sn sonra sekmeyi kapatıyor'), broken: bad(T('Search, DB and LLM calls all run to completion', 'Arama, DB ve LLM çağrılarının hepsi sonuna kadar çalışıyor')), fixed: good(T('Client signal aborts the in-flight call immediately', 'Client sinyali o anki çağrıyı hemen iptal ediyor')) },
            ],
          },
          dotnet: {
            file: 'AnswerService.cs',
            lang: 'csharp',
            broken: `
public async Task<string> Answer(string question)
{
    // Default HttpClient.Timeout = 100 s per call, and no link to the request. ||| Çağrı başına varsayılan HttpClient.Timeout = 100 sn ve istekle bağlantı yok.
    var chunks = await search.FindAsync(question);
    var docs = await docs.LoadAsync(chunks);
    return await llm.CompleteAsync(Prompt(docs, question));
}`,
            fixed: `
public async Task<string> Answer(string question, CancellationToken requestAborted)
{
    // One deadline for the whole request, linked to the client connection. ||| Bütün istek için tek deadline, client bağlantısına bağlı.
    using var cts = CancellationTokenSource.CreateLinkedTokenSource(requestAborted);
    cts.CancelAfter(TimeSpan.FromMilliseconds(4_500));
    var ct = cts.Token;

    var chunks = await search.FindAsync(question, ct);
    var docs = await docs.LoadAsync(chunks, ct);
    return await llm.CompleteAsync(Prompt(docs, question), ct);
}
// Minimal API: inject CancellationToken (bound to HttpContext.RequestAborted). ||| Minimal API: CancellationToken enjekte et (HttpContext.RequestAborted'a bağlı).`,
            derived: [
              { title: T('All three dependencies are slow (4 s each)', 'Üç bağımlılık da yavaş (her biri 4 sn)'), broken: bad(T('12 s; up to 100 s per call if one hangs', '12 sn; biri askıda kalırsa çağrı başına 100 sn\'ye kadar')), fixed: good(T('OperationCanceledException at 4.5 s → 504 with ProblemDetails', '4.5 sn\'de OperationCanceledException → ProblemDetails ile 504')) },
              { title: T('User closes the tab after 1 s', 'Kullanıcı 1 sn sonra sekmeyi kapatıyor'), broken: bad(T('Calls keep running', 'Çağrılar çalışmaya devam ediyor')), fixed: good(T('RequestAborted cancels the linked token', 'RequestAborted bağlı token\'ı iptal ediyor')) },
            ],
          },
          react: {
            file: 'hooks/useAnswer.ts',
            lang: 'tsx',
            broken: `
export function useAnswer(question: string) {
  return useQuery({
    queryKey: ['answer', question],
    // No timeout, ignores TanStack's signal: a new question doesn't cancel the old one. ||| Timeout yok, TanStack'in signal'ı yok sayılıyor: yeni soru eskisini iptal etmiyor.
    queryFn: () => fetch(\`/api/answer?q=\${encodeURIComponent(question)}\`).then((r) => r.json()),
  });
}`,
            fixed: `
export function useAnswer(question: string) {
  return useQuery({
    queryKey: ['answer', question],
    queryFn: async ({ signal }) => {
      // Cancelled by TanStack (new question / unmount) OR after 6 s. ||| TanStack (yeni soru / unmount) VEYA 6 sn sonra iptal edilir.
      const res = await fetch(\`/api/answer?q=\${encodeURIComponent(question)}\`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(6_000)]),
      });
      if (!res.ok) throw new HttpError(res.status);
      return res.json();
    },
  });
}`,
            derived: [
              { title: T('Backend hangs', 'Backend askıda kalıyor'), broken: bad(T('Spinner forever', 'Sonsuz spinner')), fixed: good(T('Error state after 6 s with "Try again"', '6 sn sonra "Tekrar dene" butonlu hata ekranı')) },
              { title: T('User asks a new question while the first is loading', 'İlki yüklenirken kullanıcı yeni soru soruyor'), broken: bad(T('Both requests keep running on the server', 'İki istek de sunucuda çalışmaya devam ediyor')), fixed: good(T('First request aborted; server sees the closed connection', 'İlk istek iptal edildi; sunucu kapanan bağlantıyı görüyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('One deadline per request', 'İstek başına tek deadline'), text: T('Sub-calls get the remaining time, not a fixed one. The sum of "safe" timeouts is not a safe timeout.', 'Alt çağrılar sabit bir süre değil kalan süreyi alır. "Güvenli" timeout\'ların toplamı güvenli bir timeout değildir.') },
          { title: T('Shrink from the outside in', 'Dıştan içe küçült'), text: T('Client > load balancer > app > DB/API. An inner timeout longer than the outer one guarantees wasted work.', 'Client > load balancer > uygulama > DB/API. Dıştakinden uzun bir iç timeout boşa iş garantisidir.') },
          { title: T('Timeout ≠ abort', 'Timeout ≠ abort'), text: T('<code>TimeoutError</code> is the dependency\'s problem (log, alert); <code>AbortError</code> is the user\'s choice (ignore).', '<code>TimeoutError</code> bağımlılığın sorunudur (logla, alarm); <code>AbortError</code> kullanıcının tercihidir (yok say).') },
        ],
      },

      {
        id: 'what-to-retry',
        title: T('What to retry', 'Neyi tekrar denemeli'),
        problem: T(
          'A generic retry wrapper retries every error 3 times: <code>404</code>s, <code>401</code>s, validation errors and a payment POST that timed out. Permanent errors take 3× longer to surface, and the payment is charged twice.',
          'Genel bir retry sarmalayıcısı her hatayı 3 kez deniyor: <code>404</code>\'leri, <code>401</code>\'leri, validation hatalarını ve timeout olan bir ödeme POST\'unu. Kalıcı hatalar 3 kat geç ortaya çıkıyor ve ödeme iki kez çekiliyor.',
        ),
        stacks: {
          nest: {
            file: 'payments.client.ts',
            lang: 'typescript',
            broken: `
// Retries anything that throws. ||| Fırlatan her şeyi tekrar deniyor.
async charge(order: Order) {
  for (let i = 0; i < 3; i++) {
    try {
      return await this.http.post('/charges', { orderId: order.id, amount: order.total });
    } catch {
      /* try again */
    }
  }
  throw new Error('charge failed');
}`,
            fixed: `
async charge(order: Order) {
  // Same key for every attempt: the provider deduplicates (Case 03). ||| Her denemede aynı key: sağlayıcı tekrarı eler (Case 03).
  const key = \`charge:\${order.id}\`;
  return withRetry(
    () => this.http.post('/charges', { orderId: order.id, amount: order.total },
                         { headers: { 'Idempotency-Key': key }, signal: AbortSignal.timeout(5_000) }),
    { retries: 2, idempotent: true },   // only 408/429/5xx/network; never 400/401/404/422 ||| sadece 408/429/5xx/ağ; asla 400/401/404/422
  );
}`,
            derived: [
              { title: T('Card declined (402)', 'Kart reddedildi (402)'), broken: bad(T('Tried 3 times, then a generic "charge failed"', '3 kez denendi, sonra genel bir "charge failed"')), fixed: good(T('No retry; "card declined" returned immediately', 'Retry yok; "kart reddedildi" hemen dönüyor')) },
              { title: T('Timeout, but the provider actually charged', 'Timeout, ama sağlayıcı aslında çekti'), broken: crash(T('Retried without a key → <strong>charged twice</strong>', 'Key olmadan tekrar denendi → <strong>iki kez çekildi</strong>')), fixed: good(T('Retried with the same key → provider replays the first charge', 'Aynı key ile denendi → sağlayıcı ilk çekimi tekrar dönüyor')) },
              { title: T('Provider returns 503 once', 'Sağlayıcı bir kez 503 dönüyor'), broken: good(T('Succeeds on attempt 2', '2. denemede başarılı')), fixed: good(T('Succeeds on attempt 2 after a backoff', 'Backoff sonrası 2. denemede başarılı')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
builder.Services.AddHttpClient<PaymentsClient>()
    .AddResilienceHandler("payments", b => b.AddRetry(new HttpRetryStrategyOptions
    {
        MaxRetryAttempts = 3,
        // Retries every non-success response and exception, for every method. ||| Her başarısız cevabı ve exception'ı, her metot için tekrar deniyor.
        ShouldHandle = args => ValueTask.FromResult(args.Outcome.Result?.IsSuccessStatusCode != true),
    }));`,
            fixed: `
builder.Services.AddHttpClient<PaymentsClient>()
    .AddResilienceHandler("payments", b =>
    {
        var retry = new HttpRetryStrategyOptions { MaxRetryAttempts = 2 };
        // The default ShouldHandle covers transient failures only (5xx, 408, 429, network). ||| Varsayılan ShouldHandle sadece geçici hataları kapsar (5xx, 408, 429, ağ).
        retry.DisableForUnsafeHttpMethods();   // POST is retried only where we add an idempotency key ||| POST sadece idempotency key eklediğimiz yerde denenir
        b.AddRetry(retry);
    });
// PaymentsClient.Charge sends Idempotency-Key: charge:{orderId} and opts in explicitly. ||| PaymentsClient.Charge, Idempotency-Key: charge:{orderId} gönderir ve bilinçli olarak dahil olur.`,
            derived: [
              { title: T('Card declined (402)', 'Kart reddedildi (402)'), broken: bad(T('Retried 3 times', '3 kez denendi')), fixed: good(T('Not retried (not transient)', 'Denenmedi (geçici değil)')) },
              { title: T('Timeout, but the provider actually charged', 'Timeout, ama sağlayıcı aslında çekti'), broken: crash(T('POST retried → charged twice', 'POST tekrar denendi → iki kez çekildi')), fixed: good(T('Retried only with the idempotency key → one charge', 'Sadece idempotency key ile denendi → tek çekim')) },
            ],
          },
          react: {
            file: 'app/providers.tsx',
            lang: 'tsx',
            broken: `
// Defaults: queries retry 3 times, including 404 and 403. ||| Varsayılanlar: query'ler 404 ve 403 dahil 3 kez dener.
const queryClient = new QueryClient({
  defaultOptions: {
    mutations: { retry: 3 },    // "to be safe": POST /orders retried blindly ||| "garanti olsun": POST /orders körlemesine deneniyor
  },
});`,
            fixed: `
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, err) =>
        err instanceof HttpError && err.status < 500 && ![408, 429].includes(err.status)
          ? false                // permanent: show the error now ||| kalıcı: hatayı hemen göster
          : count < 2,
    },
    mutations: { retry: false }, // opt in per mutation, only with an idempotency key ||| mutation bazında, sadece idempotency key ile aç
  },
});`,
            derived: [
              { title: T('Open a deleted post (404)', 'Silinmiş bir postu aç (404)'), broken: bad(T('3 retries; "Not found" appears after ~7 s', '3 retry; "Bulunamadı" ~7 sn sonra çıkıyor')), fixed: good(T('"Not found" immediately', '"Bulunamadı" hemen')) },
              { title: T('Checkout POST times out', 'Checkout POST timeout oluyor'), broken: crash(T('Retried 3 times → up to 4 orders', '3 kez denendi → 4 siparişe kadar')), fixed: good(T('No automatic retry; user sees "Check your orders before retrying"', 'Otomatik retry yok; kullanıcı "Tekrar denemeden önce siparişlerini kontrol et" görüyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Transient only', 'Sadece geçici olanlar'), text: T('Retry network errors, 408, 429, 502/503/504. Never 400/401/403/404/409/422: the answer won\'t change.', 'Ağ hatalarını, 408, 429, 502/503/504\'ü tekrar dene. 400/401/403/404/409/422\'yi asla: cevap değişmez.') },
          { title: T('Unknown outcome needs idempotency', 'Belirsiz sonuç idempotency ister'), text: T('A timeout or 500 on a write means "maybe it happened". Retry only with an idempotency key (Case 03).', 'Yazma işleminde timeout ya da 500 "belki oldu" demektir. Sadece idempotency key ile tekrar dene (Case 03).') },
          { title: T('Check library defaults', 'Kütüphane varsayılanlarını kontrol et'), text: T('Some retry helpers retry POST or every status by default. Know what yours does.', 'Bazı retry yardımcıları varsayılan olarak POST\'u ya da her status\'u dener. Seninkinin ne yaptığını bil.') },
        ],
      },

      {
        id: 'backoff',
        title: T('Backoff & jitter', 'Backoff & jitter'),
        problem: T(
          'When the service returns 503, every client retries immediately, in a tight loop. A thousand clients become a synchronised wave that hits the struggling service again and again, so it never gets a chance to recover.',
          'Servis 503 dönünce her client sıkı bir döngüde hemen tekrar deniyor. Bin client, zorlanan servise tekrar tekrar çarpan senkronize bir dalgaya dönüşüyor ve servis toparlanma şansı bulamıyor.',
        ),
        stacks: {
          nest: {
            file: 'retry.ts',
            lang: 'typescript',
            broken: `
// Immediate retries, fixed count, ignores Retry-After. ||| Anında retry, sabit sayı, Retry-After yok sayılıyor.
export async function withRetry<T>(fn: () => Promise<T>, retries = 5): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (retries === 0) throw err;
    return withRetry(fn, retries - 1);
  }
}`,
            fixed: `
export async function withRetry<T>(fn: () => Promise<T>, o: RetryOptions): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= o.retries || !isRetryable(err, o.idempotent)) throw err;
      const cap = Math.min(o.maxMs ?? 5_000, (o.baseMs ?? 200) * 2 ** attempt);
      // Honour Retry-After; otherwise "full jitter": random between 0 and cap. ||| Retry-After'a uy; yoksa "full jitter": 0 ile cap arası rastgele.
      await sleep(retryAfterMs(err) ?? Math.random() * cap);
    }
  }
}`,
            derived: [
              { title: T('1,000 clients hit a 503 at the same moment', '1.000 client aynı anda 503 alıyor'), broken: crash(T('5,000 extra requests within ~50 ms, in synchronised waves', '~50 ms içinde senkronize dalgalar halinde 5.000 ek istek')), fixed: good(T('Retries spread over seconds; the service recovers', 'Retry\'lar saniyelere yayılıyor; servis toparlanıyor')) },
              { title: T('Provider answers 429 with Retry-After: 2', 'Sağlayıcı Retry-After: 2 ile 429 dönüyor'), broken: bad(T('Retried immediately → more 429s, risk of a ban', 'Hemen tekrar denendi → daha fazla 429, engellenme riski')), fixed: good(T('Waits 2 s, then succeeds', '2 sn bekliyor, sonra başarılı')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
b.AddRetry(new HttpRetryStrategyOptions
{
    MaxRetryAttempts = 5,
    BackoffType = DelayBackoffType.Constant,
    Delay = TimeSpan.Zero,          // hammer it ||| üstüne yüklen
    UseJitter = false,
});`,
            fixed: `
b.AddRetry(new HttpRetryStrategyOptions
{
    MaxRetryAttempts = 3,
    BackoffType = DelayBackoffType.Exponential,
    Delay = TimeSpan.FromMilliseconds(200),
    MaxDelay = TimeSpan.FromSeconds(5),
    UseJitter = true,               // spread retries out ||| retry'ları yay
    ShouldRetryAfterHeader = true,  // honour Retry-After on 429/503 ||| 429/503'te Retry-After'a uy
});`,
            derived: [
              { title: T('1,000 clients hit a 503 at the same moment', '1.000 client aynı anda 503 alıyor'), broken: crash(T('Immediate synchronised retries keep the service down', 'Anında senkronize retry\'lar servisi düşük tutuyor')), fixed: good(T('Exponential, jittered retries; recovery in seconds', 'Exponential, jitter\'lı retry\'lar; saniyeler içinde toparlanma')) },
            ],
          },
          react: {
            file: 'app/providers.tsx',
            lang: 'tsx',
            broken: `
const queryClient = new QueryClient({
  defaultOptions: {
    // "Faster recovery": every open tab retries instantly, 5 times. ||| "Daha hızlı toparlanma": açık her sekme anında 5 kez dener.
    queries: { retry: 5, retryDelay: 0 },
  },
});`,
            fixed: `
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      // Exponential backoff with full jitter, capped at 10 s. ||| Full jitter'lı exponential backoff, en fazla 10 sn.
      retryDelay: (attempt) => Math.random() * Math.min(10_000, 500 * 2 ** attempt),
    },
  },
});`,
            derived: [
              { title: T('API restarts during a deploy (20 s); 5,000 open tabs', 'API deploy sırasında yeniden başlıyor (20 sn); 5.000 açık sekme'), broken: crash(T('25,000 requests in the first second after it comes back', 'Geri geldiği ilk saniyede 25.000 istek')), fixed: good(T('Retries spread over ~10 s; normal traffic resumes', 'Retry\'lar ~10 sn\'ye yayılıyor; normal trafik devam ediyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Exponential + cap', 'Exponential + üst sınır'), text: T('200 ms, 400 ms, 800 ms… up to a maximum. A few attempts, then give up and report.', '200 ms, 400 ms, 800 ms… bir üst sınıra kadar. Birkaç deneme, sonra vazgeç ve bildir.') },
          { title: T('Always add jitter', 'Her zaman jitter ekle'), text: T('Without randomness, clients that failed together retry together. "Full jitter" (random between 0 and the cap) spreads them best.', 'Rastgelelik olmadan birlikte hata alan client\'lar birlikte tekrar dener. "Full jitter" (0 ile üst sınır arası rastgele) onları en iyi yayar.') },
          { title: T('Retry-After wins', 'Retry-After kazanır'), text: T('When the server tells you when to come back, use that instead of your own formula.', 'Sunucu ne zaman geleceğini söylüyorsa kendi formülün yerine onu kullan.') },
        ],
      },

      {
        id: 'amplification',
        title: T('Retry amplification', 'Retry amplification'),
        problem: T(
          'Browser, BFF and API each retry 3 times. One user click becomes 27 requests to the payment service, exactly when it is already failing. Layers multiply.',
          'Tarayıcı, BFF ve API her biri 3 kez deniyor. Tek bir kullanıcı tıklaması, ödeme servisine tam da zaten zorlanırken 27 istek olarak gidiyor. Katmanlar çarpılır.',
        ),
        stacks: {
          nest: {
            file: 'checkout.service.ts (API)',
            lang: 'typescript',
            broken: `
// The API retries 3× ... and so does the BFF in front, and the browser in front of that. ||| API 3 kez deniyor... önündeki BFF de, onun önündeki tarayıcı da.
async pay(order: Order) {
  return withRetry(() => this.payments.charge(order), { retries: 3, idempotent: true });
}`,
            fixed: `
// Only this layer retries (closest to the failing dependency), within a retry budget. ||| Sadece bu katman dener (hata veren bağımlılığa en yakın olan), bir retry bütçesi içinde.
async pay(order: Order) {
  if (!this.retryBudget.tryAcquire()) {            // e.g. retries ≤ 10% of requests ||| ör. retry'lar isteklerin ≤ %10'u
    return this.payments.charge(order);            // no retry when the budget is spent ||| bütçe bittiyse retry yok
  }
  return withRetry(() => this.payments.charge(order), { retries: 2, idempotent: true });
}
// Callers (BFF, browser) get a non-retryable error code and don't retry again. ||| Çağıranlar (BFF, tarayıcı) retry edilmeyecek bir hata kodu alır ve tekrar denemez.`,
            derived: [
              { title: T('Payment service is failing; one user clicks "Pay"', 'Ödeme servisi hata veriyor; bir kullanıcı "Öde"ye basıyor'), broken: crash(T('<strong>27 requests</strong> reach the payment service', 'Ödeme servisine <strong>27 istek</strong> ulaşıyor')), fixed: good(T('<strong>3 requests</strong> at most (1 + 2 retries in one layer)', 'En fazla <strong>3 istek</strong> (tek katmanda 1 + 2 retry)')) },
              { title: T('Error rate rises to 50%', 'Hata oranı %50\'ye çıkıyor'), broken: crash(T('Load on the dependency more than doubles; it collapses', 'Bağımlılığa binen yük iki katından fazla artıyor; çöküyor')), fixed: good(T('Retry budget caps extra load at ~10%', 'Retry bütçesi ek yükü ~%10 ile sınırlıyor')) },
            ],
          },
          dotnet: {
            file: 'Program.cs (Gateway, OrderApi, PaymentsClient)',
            lang: 'csharp',
            broken: `
// Gateway → OrderApi → PaymentsClient, each with AddStandardResilienceHandler() ||| Gateway → OrderApi → PaymentsClient, her birinde AddStandardResilienceHandler()
builder.Services.AddHttpClient<OrderApiClient>().AddStandardResilienceHandler();   // gateway ||| gateway
builder.Services.AddHttpClient<PaymentsClient>().AddStandardResilienceHandler();   // order API ||| order API
// Each layer retries independently: attempts multiply. ||| Her katman bağımsız deniyor: denemeler çarpılıyor.`,
            fixed: `
// Gateway: no retry, short timeout, fail fast. ||| Gateway: retry yok, kısa timeout, hızlı başarısız ol.
builder.Services.AddHttpClient<OrderApiClient>()
    .AddResilienceHandler("gateway", b => b.AddTimeout(TimeSpan.FromSeconds(8)));

// Order API: the single retrying layer, next to the dependency, plus a circuit breaker. ||| Order API: tek deneyen katman, bağımlılığın yanında, artı circuit breaker.
builder.Services.AddHttpClient<PaymentsClient>()
    .AddStandardResilienceHandler(o => o.Retry.MaxRetryAttempts = 2);`,
            derived: [
              { title: T('Payment service is failing; one request', 'Ödeme servisi hata veriyor; tek istek'), broken: crash(T('Attempts multiply across layers (3 × 3 + …)', 'Denemeler katmanlar boyunca çarpılıyor (3 × 3 + …)')), fixed: good(T('At most 3 calls; the circuit breaker opens if failures continue', 'En fazla 3 çağrı; hatalar sürerse circuit breaker açılıyor')) },
            ],
          },
          react: {
            file: 'lib/api.ts + app/providers.tsx',
            lang: 'tsx',
            broken: `
// axios-retry (3) inside TanStack Query retry (3), calling a BFF that retries (3). ||| TanStack Query retry (3) içinde axios-retry (3), o da retry yapan bir BFF'i (3) çağırıyor.
axiosRetry(api, { retries: 3 });
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 3 } } });`,
            fixed: `
// One retry mechanism in the browser, and none at all if the BFF already retries. ||| Tarayıcıda tek retry mekanizması; BFF zaten deniyorsa hiç yok.
// (no axios-retry) ||| (axios-retry yok)
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, err) => !(err instanceof HttpError && err.headers.get('x-no-retry')) && count < 1,
    },
  },
});
// The BFF sets "x-no-retry: 1" when it has already retried. ||| BFF zaten denediyse "x-no-retry: 1" header'ı koyuyor.`,
            derived: [
              { title: T('BFF returns 503 after its own retries', 'BFF kendi retry\'larından sonra 503 dönüyor'), broken: crash(T('4 × 4 attempts from the browser → 16 BFF calls → 48 upstream calls', 'Tarayıcıdan 4 × 4 deneme → 16 BFF çağrısı → 48 upstream çağrısı')), fixed: good(T('Browser sees x-no-retry and shows the error: 1 BFF call', 'Tarayıcı x-no-retry\'ı görüp hatayı gösteriyor: 1 BFF çağrısı')) },
            ],
          },
        },
        takeaways: [
          { title: T('One layer retries', 'Tek bir katman dener'), text: T('Usually the one next to the failing dependency. Everyone else fails fast and passes the error on.', 'Genelde hata veren bağımlılığın yanındaki katman. Diğer herkes hızlıca başarısız olur ve hatayı iletir.') },
          { title: T('Retry budgets', 'Retry bütçesi'), text: T('Cap retries at a percentage of traffic, so a rising error rate reduces retries instead of multiplying load.', 'Retry\'ları trafiğin bir yüzdesiyle sınırla; böylece artan hata oranı yükü çarpmak yerine retry\'ları azaltır.') },
          { title: T('Then stop trying', 'Sonra denemeyi bırak'), text: T('If a dependency keeps failing, a circuit breaker stops calling it altogether (Case 11).', 'Bir bağımlılık sürekli hata veriyorsa circuit breaker onu çağırmayı tamamen bırakır (Case 11).') },
        ],
      },
    ],
  });
})();
