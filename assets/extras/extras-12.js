/* Case 12 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['12'] = {
    'load-shedding': {
      whatIf: [
        T('Without load shedding, a spike just 20% above capacity can bring successful responses to zero: the server stays busy answering requests their clients already abandoned.', 'Load shedding yoksa kapasitenin sadece %20 üstündeki bir dalga başarılı cevapları sıfıra indirebilir: sunucu, client\'larının çoktan terk ettiği isteklere cevap vermekle meşgul kalır.'),
        T('Clients that retry a 503 instantly turn the overload into a self-sustaining storm.', '503\'ü anında tekrar deneyen client\'lar aşırı yükü kendi kendini besleyen bir fırtınaya çevirir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> 1200 req/s   (capacity ~1000)',
            'i [Nest] p99 180 ms → 2.1 s → 6.4 s',
            'w [Client] 3 s timeout, gave up (×4100 in the last 10 s)',
            'e [Nest] heap 1.6 GB, event loop delay 2300 ms',
            '# Busy at 100%, useful answers ≈ 0. ||| %100 meşgul, işe yarar cevap ≈ 0.',
          ],
          fixed: [
            '> 1200 req/s   (capacity ~1000)',
            'i [Nest] in flight 200/200, p99 210 ms',
            'w [Shed] 503 Retry-After: 2 (×198/s, answered in ~1 ms)',
            'i [Health] /health/live 200 (exempt)',
          ],
        },
        dotnet: {
          broken: [
            '> 1200 req/s',
            'warn: ThreadPool starvation detected, queue length 3412',
            'fail: Request timed out (×2800)',
          ],
          fixed: [
            '> 1200 req/s',
            'info: ConcurrencyLimiter "global": 200 leased, rejected 196/s → 503',
            'info: p99 220 ms for accepted requests',
          ],
        },
        react: {
          broken: [
            '< 503 Service Unavailable  Retry-After: 2',
            '> GET /api/feed  (retry 1, 0 ms later)',
            '> GET /api/feed  (retry 2, 0 ms later)',
            '# …×10, in every open tab ||| …×10, her açık sekmede',
          ],
          fixed: [
            '< 503 Service Unavailable  Retry-After: 2',
            'i [ui] "It\'s busy, we\'ll try again in a few seconds"',
            '> GET /api/feed  (2000 ms later) → 200',
          ],
        },
      },
    },

    'queue-leveling': {
      whatIf: [
        T('Heavy work inside requests lets a wave of clicks pin the CPU for every other endpoint, and the load balancer\'s 504 doesn\'t stop the work.', 'İsteklerin içindeki ağır iş, bir tıklama dalgasının diğer bütün endpoint\'ler için CPU\'yu kilitlemesine izin verir ve load balancer\'ın 504\'ü işi durdurmaz.'),
        T('An unbounded queue only moves the overload into Redis memory.', 'Sınırsız bir kuyruk aşırı yükü sadece Redis belleğine taşır.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /exports ×50   (09:00:00)',
            'i [Nest] CPU 100%, GET /products p95 2900 ms',
            'w [LB] 504 Gateway Timeout ×50 at 30 s',
            'i [Exports] 50 files built at 09:00:47 (nobody is waiting for them)',
          ],
          fixed: [
            '> POST /exports ×50   (09:00:00)',
            'i [Nest] 202 Accepted ×50 (p95 12 ms)',
            'i [Worker] concurrency 2: job 1, 2 started',
            'i [Worker] job 50 done at 09:19:30; links emailed',
            'i [Nest] GET /products p95 85 ms (unchanged)',
          ],
        },
        dotnet: {
          broken: [
            '> POST /exports ×50',
            'fail: Request finished POST /exports - 504 (30000 ms) ×50',
          ],
          fixed: [
            '> POST /exports ×50',
            'info: Request finished POST /exports - 202 (3 ms) ×50',
            'info: ExportWorker processing 1/50',
          ],
        },
        react: {
          broken: [
            '> POST /api/exports … (spinner)',
            'e 504 Gateway Timeout after 30 s',
            '> POST /api/exports   (user clicked again)',
          ],
          fixed: [
            '> POST /api/exports → 202 {"jobId":"export:42:9f1c"}',
            '> GET /api/exports/export:42:9f1c → {"state":"active","progress":40}',
            '> GET /api/exports/export:42:9f1c → {"state":"done","url":"…"}',
          ],
        },
      },
    },

    'graceful-shutdown': {
      whatIf: [
        T('Without a graceful shutdown, every deploy drops the requests in progress: a few 502s per pod, every single release.', 'Graceful shutdown yoksa her deploy o an işlenen istekleri düşürür: her release\'te, pod başına birkaç 502.'),
        T('If the signal never reaches the process, the orchestrator waits the full grace period and then kills it mid-request anyway.', 'Sinyal process\'e hiç ulaşmazsa orchestrator bütün grace period\'u bekler ve sonra yine de istek ortasında öldürür.'),
      ],
      logs: {
        nest: {
          broken: [
            'i [k8s] rolling update: SIGTERM → pod api-7c9d',
            'e [LB] upstream connection reset ×40 → 502',
            'e [Exports] job export:42:9f1c stalled (worker gone)',
          ],
          fixed: [
            'i [k8s] SIGTERM → pod api-7c9d',
            'i [Shutdown] readiness → 503, waiting 5 s for the LB',
            'i [Nest] HTTP server closed after 40 in-flight requests finished',
            'i [Worker] job export:42:9f1c completed, worker closed',
            'i [Shutdown] DB closed, exit 0 after 7.8 s',
          ],
        },
        dotnet: {
          broken: [
            'info: Application is shutting down...',
            'warn: The host waited 30 s for ExportWorker; job left half done',
          ],
          fixed: [
            'info: Application is shutting down...',
            'info: ExportWorker: no new jobs; finishing export 7f3a',
            'info: ExportWorker stopped (4.1 s)',
          ],
        },
        react: {
          broken: [
            'i [k8s] SIGTERM → pod web-5f8b (PID 1: npm)',
            'w [k8s] still running after 30 s → SIGKILL',
          ],
          fixed: [
            'i [k8s] SIGTERM → pod web-5f8b (PID 1: node server.js)',
            'i process exited cleanly',
          ],
        },
      },
    },

    'health-checks': {
      whatIf: [
        T('A dependency inside the liveness probe means that dependency\'s hiccup restarts every pod at the same moment.', 'Liveness probe\'unun içindeki bir bağımlılık, o bağımlılığın en ufak aksaklığının bütün pod\'ları aynı anda yeniden başlatması demektir.'),
        T('Checking optional services in readiness lets a non-essential feature take the whole site out of the load balancer.', 'Readiness\'te opsiyonel servisleri kontrol etmek, temel olmayan bir özelliğin bütün siteyi load balancer\'dan çıkarmasına izin verir.'),
      ],
      logs: {
        nest: {
          broken: [
            'w [DB] slow: SELECT 1 took 8.2 s',
            'e [k8s] Liveness probe failed: HTTP 503 (pods api-1…api-6)',
            'i [k8s] restarting 6 containers',
            'e [DB] too many connections (6 pods × pool 15 reconnecting)',
          ],
          fixed: [
            'w [DB] slow: SELECT 1 took 8.2 s',
            'i [k8s] Liveness OK; Readiness failed → removed from endpoints',
            'i [k8s] Readiness OK after 11 s → back in endpoints; 0 restarts',
          ],
        },
        dotnet: {
          broken: [
            'fail: Health check "recommendations" Unhealthy',
            'warn: /health 503 → liveness failed, container restarted',
          ],
          fixed: [
            'info: /health/live 200',
            'warn: /health/ready 503 (db timeout) → not ready',
          ],
        },
        react: {
          broken: [
            'w [CMS] response time 9 s',
            'e [k8s] Liveness probe failed for web-* → restarting',
          ],
          fixed: [
            'w [CMS] response time 9 s',
            'i /api/live 200, /api/ready 200; ISR pages served from cache',
          ],
        },
      },
    },

    'big-o': {
      whatIf: [
        T('Quadratic code passes every test on small data and fails only in production, under exactly the load you care about.', 'Karesel kod küçük veriyle her testi geçer ve sadece production\'da, tam da önemsediğin yük altında patlar.'),
        T('In Node, that CPU time blocks every other request on the same instance.', 'Node\'da bu CPU süresi aynı instance\'taki diğer bütün istekleri bloklar.'),
      ],
      logs: {
        nest: {
          broken: [
            '$ npx autocannon -c 50 -d 30 http://localhost:3000/orders',
            'i Req/Sec in single digits   Latency p99 several seconds   (≈, estimate)',
            'w event loop delay p99 in seconds: every other route waits too',
          ],
          fixed: [
            '$ npx autocannon -c 50 -d 30 http://localhost:3000/orders',
            'i Req/Sec many times higher   Latency p99 well under 1 s   (≈, estimate)',
          ],
        },
        dotnet: {
          broken: [
            '> GET /orders (10k × 10k)',
            'info: Request finished - 200 (≈ 100+ ms of CPU per request, grows with n × m)',
          ],
          fixed: [
            '> GET /orders (10k × 10k)',
            'info: Request finished - 200 (≈ a few ms of CPU)',
          ],
        },
        react: {
          broken: [
            'w [Profiler] OrdersTable render ≈ tens of ms per keystroke (5k × 5k)',
            'w INP over 200 ms (≈)',
          ],
          fixed: [
            'i [Profiler] OrdersTable render: Map lookups only',
            'i INP back under 200 ms (≈)',
          ],
        },
      },
    },
  };
})();
