/* Case 07 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['07'] = {
    reuse: {
      whatIf: [
        T('A new client per request pays the DNS + TCP + TLS handshake every time: hundreds of ms added to every LLM call.', 'İstek başına yeni client her seferinde DNS + TCP + TLS tanışmasını öder: her LLM çağrısına yüzlerce ms eklenir.'),
        T('In .NET, <code>new HttpClient()</code> per request exhausts sockets under load and requests start failing with <code>SocketException</code>.', '.NET\'te istek başına <code>new HttpClient()</code> yük altında socket\'leri tüketir ve istekler <code>SocketException</code> ile patlamaya başlar.'),
      ],
      logs: {
        nest: {
          broken: [
            '> 10 × POST /ask',
            'i [net] DNS 20 ms + TCP 150 ms + TLS 300 ms (call 1)',
            'i [net] DNS 20 ms + TCP 150 ms + TLS 300 ms (call 2)',
            'i … ×10',
            'w total 6.0 s',
          ],
          fixed: [
            '> 10 × POST /ask',
            'i [net] handshake once (450 ms), then keep-alive',
            'i [net] reused connection ×9',
            'i total 1.95 s',
          ],
        },
        dotnet: {
          broken: [
            '> 2000 requests/min, new HttpClient() each',
            'w netstat: 3900 sockets in TIME_WAIT',
            'e System.Net.Sockets.SocketException: Only one usage of each socket address is normally permitted.',
          ],
          fixed: [
            '> 2000 requests/min via IHttpClientFactory',
            'i 6 pooled connections reused',
          ],
        },
        react: {
          broken: [
            '> Providers re-rendered 5 times',
            'i GET /api/me ×5 (new QueryClient, empty cache each time)',
          ],
          fixed: [
            '> Providers re-rendered 5 times',
            'i GET /api/me ×1 (cached)',
          ],
        },
      },
    },

    pool: {
      whatIf: [
        T('Holding a connection during a slow LLM call empties the pool. New requests wait, then fail with pool timeouts, while the database sits idle.', 'Yavaş bir LLM çağrısı boyunca bağlantı tutmak havuzu boşaltır. Yeni istekler bekler, sonra havuz timeout\'larıyla patlar; veritabanı ise boşta oturur.'),
        T('Scaling out makes it worse: instances × pool size can exceed <code>max_connections</code> and the DB refuses everyone.', 'Ölçeklemek durumu kötüleştirir: instance × havuz boyutu <code>max_connections</code>\'ı aşabilir ve DB herkesi reddeder.'),
      ],
      logs: {
        nest: {
          broken: [
            '> 30 × POST /documents (pool size 10)',
            'i [pool] 10/10 connections held (LLM summarize inside $transaction)',
            'w [pool] 20 requests waiting…',
            'e PrismaClientKnownRequestError: Timed out fetching a new connection from the connection pool. (connection_limit: 10, timeout: 2)',
            'i [db] CPU 4%',
          ],
          fixed: [
            '> 30 × POST /documents (pool size 10)',
            'i [LLM] 30 summaries in parallel (no connection held)',
            'i [pool] each insert holds a connection ~20 ms',
            'i 30 × 201 Created',
          ],
        },
        dotnet: {
          broken: [
            '> 30 concurrent uploads',
            'e Npgsql.NpgsqlException: The connection pool has been exhausted, either raise MaxPoolSize or Timeout',
          ],
          fixed: [
            '> 30 concurrent uploads',
            'i connections held only for SaveChangesAsync',
          ],
        },
        react: {
          broken: [
            '> traffic spike: 150 serverless instances',
            'e FATAL: sorry, too many clients already',
          ],
          fixed: [
            '> traffic spike: 150 serverless instances',
            'i PgBouncer: 150 clients → 20 server connections',
          ],
        },
      },
    },

    'n-plus-one': {
      whatIf: [
        T('N+1 is invisible locally and slow in production: 101 round trips to a remote DB on every page load, plus 101 pool checkouts.', 'N+1 lokalde görünmez, production\'da yavaştır: her sayfa açılışında uzak DB\'ye 101 gidiş-dönüş, artı 101 havuz kullanımı.'),
        T('Sequential independent requests on the frontend make the page as slow as the sum of all of them instead of the slowest one.', 'Frontend\'de sıralı bağımsız istekler sayfayı en yavaşı kadar değil, hepsinin toplamı kadar yavaş yapar.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /posts',
            'i prisma:query SELECT * FROM "Post" LIMIT 100',
            'i prisma:query SELECT * FROM "User" WHERE id = $1   ×100',
            'w 101 queries, 312 ms',
          ],
          fixed: [
            '> GET /posts',
            'i prisma:query SELECT * FROM "Post" LIMIT 100',
            'i prisma:query SELECT id, name FROM "User" WHERE id IN ($1 … $100)',
            'i 2 queries, 7 ms',
          ],
        },
        dotnet: {
          broken: [
            '> GET /posts',
            'info: Executed DbCommand SELECT … FROM Users WHERE Id = @p0   ×100',
          ],
          fixed: [
            '> GET /posts',
            'info: Executed DbCommand SELECT p.Title, u.Name FROM Posts p JOIN Users u …',
          ],
        },
        react: {
          broken: [
            '> render /dashboard',
            'i getUser 0 → 300 ms',
            'i getStats 300 → 600 ms',
            'i getNotifications 600 → 900 ms',
            'w first paint at 900 ms',
          ],
          fixed: [
            '> render /dashboard',
            'i getUser / getStats / getNotifications started together',
            'i first paint at 300 ms',
          ],
        },
      },
    },

    timeouts: {
      whatIf: [
        T('Without a timeout, a hanging dependency keeps every request, socket and DB connection that touches it busy, until the whole service stalls.', 'Timeout yoksa askıda kalan bir bağımlılık ona dokunan her isteği, socket\'i ve DB bağlantısını meşgul eder; sonunda bütün servis durur.'),
        T('On the frontend, the user sees an endless spinner with no way to retry.', 'Frontend\'de kullanıcı tekrar deneme yolu olmayan sonsuz bir spinner görür.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /rates (provider hangs)',
            'i [Rates] fetch(RATES_URL) …',
            'w 300 requests pending after 5 min',
            'e Error: EMFILE: too many open files',
          ],
          fixed: [
            '> GET /rates (provider hangs)',
            'w [Rates] TimeoutError: The operation was aborted due to timeout (2000 ms)',
            'i [Nest] GET /rates 503 Service Unavailable',
          ],
        },
        dotnet: {
          broken: [
            '> GET /rates (provider hangs)',
            'w TaskCanceledException after 100 s (HttpClient.Timeout default)',
          ],
          fixed: [
            '> GET /rates (provider hangs)',
            'warn: Polly attempt timeout 2 s, retry 1/2 …',
            'warn: Circuit breaker opened for 30 s',
            'info: Request finished GET /rates - 503 (6 s)',
          ],
        },
        react: {
          broken: [
            '> open /rates',
            'i [ui] <Spinner /> … (still spinning)',
          ],
          fixed: [
            '> open /rates',
            'w TimeoutError after 5 s, retry 1 … TimeoutError',
            'i [ui] "Rates are unavailable right now." [Retry]',
          ],
        },
      },
    },
  };
})();
