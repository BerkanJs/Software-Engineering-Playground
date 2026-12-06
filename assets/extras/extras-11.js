/* Case 11 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['11'] = {
    'circuit-breaker': {
      whatIf: [
        T('Without a breaker, a dead dependency costs every request the full timeout × attempts, and your service fills up with hanging requests: one outage becomes two.', 'Breaker yoksa ölü bir bağımlılık her isteğe timeout × deneme sayısı kadar mal olur ve servisin asılı isteklerle dolar: tek kesinti ikiye dönüşür.'),
        T('Counting 404s as failures lets one user\'s bad input open the circuit for everyone.', '404\'leri hata saymak, tek bir kullanıcının hatalı girdisinin devreyi herkes için açmasına izin verir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /checkout/summary   (rates service down)',
            'w [Rates] attempt 1 TimeoutError after 2000 ms',
            'w [Rates] attempt 2 TimeoutError after 2000 ms',
            'w [Rates] attempt 3 TimeoutError after 2000 ms',
            'e [Nest] GET /checkout/summary 504 (6031 ms)',
            '# …and the same 6 s for every one of the next 6,000 requests ||| …ve sonraki 6.000 isteğin her biri için aynı 6 sn',
          ],
          fixed: [
            'w [Rates] 10 of 12 calls failed in the last 10 s',
            'w [Rates] rates circuit OPEN',
            '> GET /checkout/summary',
            'i [Rates] fallback: cached rates (stale, 4 min old)',
            'i [Nest] GET /checkout/summary 200 (2 ms)',
            'i [Rates] rates circuit HALF-OPEN → trial call → 200 → CLOSED',
          ],
        },
        dotnet: {
          broken: [
            '> GET /checkout/summary',
            'warn: Polly[3] Execution attempt. Source: rates/Timeout, Attempt: 0, Result: TimeoutRejectedException',
            'warn: Polly[3] Execution attempt. Source: rates/Timeout, Attempt: 2, Result: TimeoutRejectedException',
            'fail: Request finished GET /checkout/summary - 500 (6044 ms)',
          ],
          fixed: [
            'warn: Polly[0] Resilience event occurred. EventName: \'OnCircuitOpened\', Source: \'rates-standard//Standard-CircuitBreaker\'',
            '> GET /checkout/summary',
            'info: BrokenCircuitException → serving cached rates (Stale = true)',
            'info: Request finished GET /checkout/summary - 200 (1 ms)',
          ],
        },
        react: {
          broken: [
            '> GET /products/42   (SSR)',
            'w RatesBar: fetch aborted after 5000 ms',
            'i page rendered, TTFB 5180 ms',
          ],
          fixed: [
            'w rates circuit OPEN after 10 failures',
            '> GET /products/42   (SSR)',
            'i RatesBar: circuit open → hidden',
            'i page rendered, TTFB 140 ms',
          ],
        },
      },
    },

    fallback: {
      whatIf: [
        T('A fallback that invents a value (price 0, status "paid") turns an outage into lost money and support tickets, and nobody notices until the books don\'t add up.', 'Değer uyduran bir fallback (fiyat 0, durum "paid") kesintiyi para kaybına ve destek taleplerine çevirir; muhasebe tutmayana kadar kimse fark etmez.'),
        T('An unmarked fallback hides the outage: dashboards look green while users see data from yesterday.', 'İşaretlenmemiş bir fallback kesintiyi gizler: paneller yeşil görünürken kullanıcılar dünün verisini görür.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /products/42/price   (pricing circuit OPEN)',
            'i [Pricing] fallback → { price: 0 }',
            '> POST /orders {"productId":42,"qty":3}',
            'i [Orders] order 9182 created, total ₺0.00',
            '# Nothing failed, nothing was logged as an error. ||| Hiçbir şey başarısız olmadı, hata olarak hiçbir şey loglanmadı.',
          ],
          fixed: [
            '> GET /products/42/price   (pricing circuit OPEN)',
            'i [Pricing] fallback → cached price ₺1,249.00 (stale, 3 min old)',
            '> GET /products/77/price',
            'w [Pricing] no recent cached price for 77 → 503 Retry-After: 30',
          ],
        },
        dotnet: {
          broken: [
            '> GET /products/42/price',
            'info: BrokenCircuitException caught → Price(0, TRY)',
          ],
          fixed: [
            '> GET /products/42/price',
            'info: BrokenCircuitException → cached price (Stale = true, AsOf 12:01:07)',
            '> GET /products/77/price',
            'warn: no cached price → 503 ProblemDetails, Retry-After: 30',
          ],
        },
        react: {
          broken: [
            '> GET /api/products/42/price → 503',
            'i [ui] BuyBox price=0, Buy enabled',
          ],
          fixed: [
            '> GET /api/products/42/price → 503',
            'i [ui] BuyBox unavailable: "Price can\'t be loaded right now"',
          ],
        },
      },
    },

    bulkhead: {
      whatIf: [
        T('Without separate compartments, the heaviest feature decides how the most important one behaves: a report can take checkout down.', 'Ayrı bölmeler yoksa en ağır özellik en önemli özelliğin nasıl davranacağını belirler: bir rapor ödemeyi çökertebilir.'),
        T('A concurrency limit with an unbounded queue only delays the failure and grows memory meanwhile.', 'Kuyruğu sınırsız bir eşzamanlılık sınırı hatayı sadece erteler ve bu arada belleği büyütür.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /reports/yearly ×10',
            'i [DB] pool 10/10 in use (reports)',
            '> POST /checkout',
            'e [DB] Error: timeout exceeded when trying to connect',
            'e [Nest] POST /checkout 500 (2004 ms)',
          ],
          fixed: [
            '> GET /reports/yearly ×10',
            'i [Reports] 3 running, 5 queued',
            'w [Reports] bulkhead full → 503 Retry-After: 60 (×2)',
            '> POST /checkout',
            'i [Nest] POST /checkout 201 (38 ms)   app pool 2/12 in use',
          ],
        },
        dotnet: {
          broken: [
            '> GET /reports/yearly ×10',
            '> POST /checkout',
            'fail: Npgsql.NpgsqlException: The connection pool has been exhausted, either raise \'Max Pool Size\' (currently 10) or \'Timeout\' (currently 15 seconds)',
          ],
          fixed: [
            '> GET /reports/yearly ×10',
            'info: ConcurrencyLimiter "reports": 3 leased, 5 queued, 2 rejected (503)',
            '> POST /checkout',
            'info: Request finished POST /checkout - 201 (41 ms)',
          ],
        },
        react: {
          broken: [
            '> GET /products/42   (recommendations service hanging)',
            'w waiting for getRecommendations()…',
            'e 504 FUNCTION_INVOCATION_TIMEOUT',
          ],
          fixed: [
            '> GET /products/42',
            'i shell + product sent (TTFB 120 ms)',
            'i reviews streamed in (+300 ms)',
            'w Recs: timeout after 1500 ms → slot left empty',
          ],
        },
      },
    },

    isolation: {
      whatIf: [
        T('Without boundaries, the least important widget can blank the whole page; users lose the parts that were working.', 'Boundary yoksa en önemsiz widget bütün sayfayı beyaza çevirebilir; kullanıcı çalışan kısımları da kaybeder.'),
        T('<code>Promise.all</code> over independent sections turns any single failure into a 500 for the whole response.', 'Bağımsız bölümler üzerinde <code>Promise.all</code>, tek bir hatayı bütün cevap için 500\'e çevirir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /dashboard',
            'e [Reviews] TypeError: Cannot read properties of null (reading \'name\')',
            'e [Nest] GET /dashboard 500',
          ],
          fixed: [
            '> GET /dashboard',
            'w [Dashboard] section "reviews" failed: TypeError: Cannot read properties of null',
            'i [Nest] GET /dashboard 200 {"sales":{…},"reviews":{"data":null,"error":"unavailable"},"stock":{…}}',
          ],
        },
        dotnet: {
          broken: [
            '> GET /dashboard',
            'fail: System.NullReferenceException in ReviewsSource.LatestAsync',
            'fail: Request finished GET /dashboard - 500',
          ],
          fixed: [
            '> GET /dashboard',
            'warn: Dashboard section reviews failed (NullReferenceException)',
            'info: Request finished GET /dashboard - 200',
          ],
        },
        react: {
          broken: [
            'e Uncaught TypeError: Cannot read properties of null (reading \'name\') at LatestReviews',
            'e The above error occurred in the <LatestReviews> component. React will unmount the whole tree.',
            '# Blank page. ||| Beyaz sayfa.',
          ],
          fixed: [
            'w [ErrorBoundary:Reviews] TypeError: Cannot read properties of null (reading \'name\')',
            'i [ui] Reviews card: "Couldn\'t load · Try again"; Sales and Stock rendered',
          ],
        },
      },
    },
  };
})();
