/* Case 13 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['13'] = {
    'structured-logs': {
      whatIf: [
        T('Free-text logs can only be searched by guessing at wording; when an incident happens, you spend the first hour writing regexes.', 'Serbest metin log\'lar ancak ifadeyi tahmin ederek aranabilir; bir sorun çıktığında ilk saat regex yazmakla geçer.'),
        T('Logging whole request bodies copies passwords and card numbers into a system many people can read: a data leak waiting to happen.', 'İstek gövdelerinin tamamını loglamak, şifreleri ve kart numaralarını birçok kişinin okuyabildiği bir sisteme kopyalar: gerçekleşmeyi bekleyen bir veri sızıntısı.'),
      ],
      logs: {
        nest: {
          broken: [
            "i pay request { userId: 42, orderId: 9182, cardNumber: '4111111111111111', cvc: '123' }",
            'e Payment failed for user 42 order 9182 after 3 attempts: Error: 502',
            '# A card number in the log, and no stack trace. ||| Log\'da bir kart numarası var ve stack trace yok.',
          ],
          fixed: [
            '{"level":"error","msg":"payment failed","userId":42,"orderId":9182,"attempts":3,"requestId":"a1b2c3","err":{"type":"HttpError","message":"502","stack":"HttpError: 502\\n    at PaymentsService.pay (payments.service.ts:41)"}}',
            '{"level":"info","msg":"request completed","req":{"method":"POST","url":"/pay","headers":{"authorization":"[Redacted]"}},"res":{"statusCode":502},"responseTime":2310}',
          ],
        },
        dotnet: {
          broken: [
            'fail: PaymentService[0] Payment failed for user 42 order 9182: Response status code does not indicate success: 502',
          ],
          fixed: [
            '{"LogLevel":"Error","Message":"Payment failed for user 42 order 9182","State":{"UserId":42,"OrderId":9182},"Exception":"HttpRequestException: 502 … at PaymentService.Pay()"}',
          ],
        },
        react: {
          broken: [
            "e TypeError: Cannot read properties of undefined (reading 'price')   (only in this user's console)",
          ],
          fixed: [
            'i [Sentry] issue CHECKOUT-4F: TypeError in ProductBuy (ProductBuy.tsx:27), Safari 17, 312 users',
          ],
        },
      },
    },

    'request-id': {
      whatIf: [
        T('Without a request id, finding one request\'s story means guessing by timestamp across thousands of mixed lines on several servers.', 'Request id olmadan bir isteğin hikâyesini bulmak, birkaç sunucudaki binlerce karışık satır arasında zaman damgasına göre tahmin yürütmek demektir.'),
        T('If the id isn\'t passed to the next service, the trail stops at the first hop, exactly where most problems are.', 'Kimlik bir sonraki servise aktarılmazsa iz ilk durakta kopar; sorunların çoğu da tam oradadır.'),
      ],
      logs: {
        nest: {
          broken: [
            "> search logs: 'checkout' between 14:02:00 and 14:03:00",
            'i 12,418 lines across api-1…api-5, rates-1…3, payments-1…2',
            '# Which of these belong to the customer\'s request? ||| Bunlardan hangileri müşterinin isteğine ait?',
          ],
          fixed: [
            '> search logs: requestId = "a1b2c3"',
            'i api-3       checkout started cartId=771',
            'i rates-2     rates served from cache',
            'e payments-1  payment failed status=502 attempts=3',
            'i api-3       request completed 502 in 2310 ms',
          ],
        },
        dotnet: {
          broken: ['> search: "checkout" 14:02-14:03 → 12,418 lines, no way to group them'],
          fixed: ['> search: TraceId = 4bf92f3577b34da6a3ce929d0e0e4736 → 9 lines from 3 services'],
        },
        react: {
          broken: ['i [support] "Checkout didn\'t work this afternoon." (no code)'],
          fixed: ['i [support] "Error code a1b2c3" → request found in 10 seconds'],
        },
      },
    },

    percentiles: {
      whatIf: [
        T('Watching only the average, a slow tail that hits 1 in 100 requests (and 1 in a few page loads) can last for weeks without anyone noticing.', 'Sadece ortalamaya bakarsan, her 100 istekten birini (ve birkaç sayfa açılışından birini) etkileyen yavaş bir kuyruk haftalarca kimse fark etmeden sürebilir.'),
        T('A user id or a real path as a metric label creates a separate time series per value, which can overload and bankrupt your metrics system.', 'Metrik etiketi olarak kullanıcı id\'si ya da gerçek adres kullanmak her değer için ayrı bir seri oluşturur; bu da metrik sistemini boğabilir ve faturayı patlatabilir.'),
      ],
      logs: {
        nest: {
          broken: ['i http_avg_ms 148.7', '# Looks perfect. ||| Kusursuz görünüyor.'],
          fixed: [
            'i route=/checkout  p50 52 ms   p95 140 ms   p99 9.8 s',
            'w p99 above the 1 s target for /checkout (SLO)',
          ],
        },
        dotnet: {
          broken: ['info: avg 151 ms (last minute)'],
          fixed: ['info: http.server.request.duration /checkout p99 = 9.7 s'],
        },
        react: {
          broken: ['i Lighthouse (office laptop): LCP 1.2 s'],
          fixed: ['i field data, /product/[id]: LCP p75 3.9 s (mid-range Android, 4G)'],
        },
      },
    },

    tracing: {
      whatIf: [
        T('Without traces, "it\'s slow" turns into a meeting where every team proves its own service is fine.', 'Trace olmadan "yavaş" şikâyeti, her ekibin kendi servisinin sorunsuz olduğunu kanıtladığı bir toplantıya dönüşür.'),
        T('A trace that stops at the first service (no context propagation) hides exactly the hop where the time goes.', 'İlk serviste kopan bir trace (bağlam aktarılmazsa) tam da zamanın gittiği durağı saklar.'),
      ],
      logs: {
        nest: {
          broken: ['i checkout: 3020ms', '# Database? Rates? Payments? ||| Veritabanı mı? Kur mu? Ödeme mi?'],
          fixed: [
            'i trace 4bf92f35…  GET /checkout 3020 ms',
            'i   ├─ pg SELECT cart              38 ms',
            'i   ├─ GET rates-service          110 ms',
            'w   └─ POST payment-service      2840 ms',
            'w        └─ pg INSERT payment    2100 ms   (seq scan: missing index)',
          ],
        },
        dotnet: {
          broken: ['info: checkout took 3020 ms'],
          fixed: ['info: span "POST payment-service" 2840 ms → child "INSERT payments" 2100 ms'],
        },
        react: {
          broken: ['i GET /product/42 TTFB 2.5 s'],
          fixed: ['i trace: render /product/[id] 2.5 s → fetch api/stock 2.1 s → pg SELECT stock 2.0 s'],
        },
      },
    },
  };
})();
