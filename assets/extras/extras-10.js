/* Case 10 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['10'] = {
    deadline: {
      whatIf: [
        T('Without a shared deadline, sub-calls add up past the load balancer\'s timeout: the user gets a 504 while the server keeps spending CPU, connections and LLM tokens.', 'Ortak bir deadline yoksa alt çağrılar toplanıp load balancer\'ın timeout\'unu aşar: kullanıcı 504 alırken sunucu CPU, bağlantı ve LLM token harcamaya devam eder.'),
        T('Without passing the client signal down, every abandoned request still runs to completion.', 'Client sinyali aşağı iletilmezse terk edilen her istek yine sonuna kadar çalışır.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /answer  (LB timeout 5 s)',
            'i [Search] 4012 ms',
            'w [LB] 504 Gateway Timeout sent to the client at 5000 ms',
            'i [Docs] 3987 ms   (nobody is waiting)',
            'i [LLM] 4105 ms, 812 tokens billed',
            'i [Nest] POST /answer finished at 12104 ms',
          ],
          fixed: [
            '> POST /answer  (deadline 4500 ms)',
            'i [Search] 1500 ms budget → TimeoutError at 1500 ms',
            'w [Answer] search timed out (deadline remaining 2998 ms) → stop, no point calling the LLM without context',
            'i [Nest] 504 {"error":"upstream_timeout","dependency":"search"} at 1503 ms',
          ],
        },
        dotnet: {
          broken: [
            '> POST /answer',
            'i SearchClient … waiting (HttpClient.Timeout = 00:01:40)',
            'w client disconnected; request continues',
          ],
          fixed: [
            '> POST /answer',
            'w OperationCanceledException: deadline 4.5 s reached in DocsClient.LoadAsync',
            'info: Request finished POST /answer - 504 (4503 ms)',
          ],
        },
        react: {
          broken: [
            '> ask "refund policy?"',
            '> ask "shipping times?"   (first still loading)',
            'i 2 requests in flight, first one never cancelled',
          ],
          fixed: [
            '> ask "refund policy?"',
            '> ask "shipping times?"',
            'i AbortError (expected) for the first request',
            'i [ui] answer for "shipping times?"',
          ],
        },
      },
    },

    'what-to-retry': {
      whatIf: [
        T('Retrying permanent errors makes users wait several seconds for an answer that was never going to change.', 'Kalıcı hataları tekrar denemek, kullanıcıyı hiç değişmeyecek bir cevap için birkaç saniye bekletir.'),
        T('Retrying a non-idempotent write after a timeout can charge a card or create an order twice.', 'Timeout sonrası idempotent olmayan bir yazmayı tekrar denemek karttan iki kez çekebilir ya da iki sipariş oluşturabilir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /charges order=o_1 (attempt 1)',
            'w timeout after 5000 ms   (provider actually charged)',
            '> POST /charges order=o_1 (attempt 2, no key)',
            'i 201 charge ch_2',
            'w customer charged twice: ch_1, ch_2',
          ],
          fixed: [
            '> POST /charges order=o_1  Idempotency-Key: charge:o_1',
            'w timeout after 5000 ms',
            'i retry in 312 ms (idempotent, same key)',
            'i 201 replayed: ch_1',
          ],
        },
        dotnet: {
          broken: [
            '> POST /charges (402 card_declined)',
            'warn: Retry attempt 1/3 … 2/3 … 3/3',
            'fail: charge failed (generic)',
          ],
          fixed: [
            '> POST /charges (402 card_declined)',
            'info: not transient → no retry',
            'info: 402 returned to the caller: card_declined',
          ],
        },
        react: {
          broken: [
            '> open /posts/deleted-post',
            'i GET 404 … retry 1 … retry 2 … retry 3',
            'w [ui] "Not found" after 7.2 s',
          ],
          fixed: [
            '> open /posts/deleted-post',
            'i GET 404 → no retry',
            'i [ui] "Not found" after 140 ms',
          ],
        },
      },
    },

    backoff: {
      whatIf: [
        T('Immediate retries from many clients form a synchronised wave that keeps a recovering service down.', 'Birçok client\'tan gelen anında retry\'lar, toparlanmaya çalışan servisi düşük tutan senkronize bir dalga oluşturur.'),
        T('Ignoring <code>Retry-After</code> on 429 can get your API key throttled harder or banned.', '429\'da <code>Retry-After</code>\'ı yok saymak API key\'inin daha sert kısıtlanmasına ya da engellenmesine yol açabilir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> 1000 clients get 503 at 12:00:00.000',
            'w retry wave 1 at 12:00:00.004 (1000 requests)',
            'w retry wave 2 at 12:00:00.009 (1000 requests)',
            'e [upstream] CPU 100%, still returning 503',
          ],
          fixed: [
            '> 1000 clients get 503 at 12:00:00.000',
            'i retries spread between +0 ms and +200 ms',
            'i next attempts spread between +0 and +400 ms …',
            'i [upstream] recovered at 12:00:03, error rate 0%',
          ],
        },
        dotnet: {
          broken: [
            '> 503 from upstream',
            'warn: Retry 1 after 00:00:00 … Retry 5 after 00:00:00',
          ],
          fixed: [
            '> 429 Retry-After: 2',
            'warn: Retry 1 after 00:00:02 (Retry-After)',
            'info: 200 OK',
          ],
        },
        react: {
          broken: [
            '> API down for 20 s (deploy), 5000 tabs open',
            'w each tab: 5 immediate retries → 25000 requests when it returns',
          ],
          fixed: [
            '> API down for 20 s (deploy), 5000 tabs open',
            'i retries jittered over ~10 s',
          ],
        },
      },
    },

    amplification: {
      whatIf: [
        T('Retries in every layer multiply: three layers × three attempts send 27 requests to a dependency that is already failing, turning a partial outage into a full one.', 'Her katmandaki retry\'lar çarpılır: üç katman × üç deneme zaten hata veren bir bağımlılığa 27 istek gönderir ve kısmi bir kesintiyi tam bir kesintiye çevirir.'),
        T('The more it fails, the more load it gets: the system has positive feedback and can\'t recover on its own.', 'Ne kadar çok hata verirse o kadar çok yük alır: sistem pozitif geri beslemeye girer ve kendi kendine toparlanamaz.'),
      ],
      logs: {
        nest: {
          broken: [
            '> click "Pay" (browser retry 3, BFF retry 3, API retry 3)',
            'w [payments] 27 requests for order o_1',
            'e [payments] error rate 50% → 92% under amplified load',
          ],
          fixed: [
            '> click "Pay"',
            'i [API] attempt 1 → 503, retry 1 → 503, retry 2 → 200',
            'i [payments] 3 requests for order o_1',
            'i [BFF] no retry (single retrying layer is the API)',
          ],
        },
        dotnet: {
          broken: [
            '> Gateway → OrderApi → Payments, standard handlers everywhere',
            'warn: Payments received 16 attempts for one request',
          ],
          fixed: [
            '> Gateway (timeout only) → OrderApi (retry 2 + breaker) → Payments',
            'info: Payments received 3 attempts',
            'warn: Circuit breaker opened after sustained failures',
          ],
        },
        react: {
          broken: [
            '> GET /api/orders → 503',
            'w axios-retry 3 × TanStack retry 3 → 16 BFF calls',
          ],
          fixed: [
            '> GET /api/orders → 503 (x-no-retry: 1)',
            'i TanStack: no retry → error state with "Try again"',
          ],
        },
      },
    },
  };
})();
