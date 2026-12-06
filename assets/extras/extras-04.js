/* Case 04 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['04'] = {
    blocking: {
      whatIf: [
        T('If CPU work runs on the event loop, every user waits for every search. <code>/health</code> times out and Kubernetes restarts a perfectly healthy pod.', 'CPU işi event loop\'ta çalışırsa her kullanıcı her aramayı bekler. <code>/health</code> timeout olur ve Kubernetes tamamen sağlıklı bir pod\'u yeniden başlatır.'),
        T('LLM streams stutter: tokens arrive from the provider but Node can\'t forward them while it computes.', 'LLM stream\'leri takılır: token\'lar sağlayıcıdan gelir ama Node hesap yaparken onları iletemez.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /search {"question":"refund policy"}',
            'i [Search] scoring 80000 vectors on the main thread…',
            '> GET /health   (waiting…)',
            '> GET /me       (waiting…)',
            'w [perf] event loop delay p99 = 612 ms',
            'i [Search] done (608 ms) → then /health 200 (611 ms), /me 200 (604 ms)',
          ],
          fixed: [
            '> POST /search {"question":"refund policy"}',
            'i [Search] pool.run → worker #2',
            '> GET /health → 200 (2 ms)',
            '> GET /me → 200 (5 ms)',
            'i [perf] event loop delay p99 = 4 ms',
            'i [Search] worker #2 done (640 ms)',
          ],
        },
        dotnet: {
          broken: [
            '> 200 × POST /search (embedding takes 300 ms, .Result)',
            'w ThreadPool: 64 threads busy, queue length 180, injecting 1 thread/sec',
            'w GET /health took 4200 ms',
          ],
          fixed: [
            '> 200 × POST /search (await)',
            'i ThreadPool: 8 threads busy, queue length 0',
            'i GET /health took 1 ms',
          ],
        },
        react: {
          broken: [
            '> drop file import.csv (80k rows)',
            'i [import] analyze() on main thread…',
            'w [Violation] \'change\' handler took 2950ms',
            'w Page Unresponsive',
          ],
          fixed: [
            '> drop file import.csv (80k rows)',
            'i [import] posted to analyze.worker',
            'i [ui] progress 25%… 50%… 75%…',
            'i [import] worker done, UI stayed at 60 fps',
          ],
        },
      },
    },

    yield: {
      whatIf: [
        T('If you "yield" with <code>await Promise.resolve()</code>, nothing else gets a turn: the job still blocks everything until it finishes.', '<code>await Promise.resolve()</code> ile "nefes aldırdığını" sanırsan hiçbir şey sıra almaz: iş bitene kadar yine her şeyi bloklar.'),
        T('In the browser, the progress bar never moves and clicks are queued until the end.', 'Tarayıcıda ilerleme çubuğu hiç hareket etmez, tıklamalar sona kadar kuyrukta bekler.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /chunk (2000 documents)',
            'i [Chunk] await Promise.resolve() every 50 docs',
            '> GET /health   (waiting…)',
            'w [perf] event loop delay p99 = 410 ms',
            '# Microtasks run before timers and I/O. ||| Microtask\'lar timer\'lardan ve I/O\'dan önce çalışır.',
          ],
          fixed: [
            '> POST /chunk (2000 documents)',
            'i [Chunk] await setImmediate() every 50 docs',
            '> GET /health → 200 (3 ms)',
            'i [perf] event loop delay p99 = 9 ms',
            'i [Chunk] done (445 ms, +35 ms total)',
          ],
        },
        dotnet: {
          broken: [
            '> POST /reindex (1M documents)',
            'i Task.Run(...) inside the request',
            'w proxy timeout after 60 s → 504',
          ],
          fixed: [
            '> POST /reindex (1M documents)',
            'info: 202 Accepted Location: /jobs/j_17',
            'info: ReindexWorker[0] j_17 progress 10%… 50%… 100%',
          ],
        },
        react: {
          broken: [
            '> click "Process 2000 items"',
            'i [progress] 0%',
            'i [progress] 100%',
            'w 0 frames painted during the job',
          ],
          fixed: [
            '> click "Process 2000 items"',
            'i [progress] 0% → 2% → 5% → … → 100%',
            'i 42 frames painted, input stayed responsive',
          ],
        },
      },
    },

    concurrency: {
      whatIf: [
        T('Without a concurrency limit, the provider rate-limits you: most requests fail with 429, retries make it worse, and ingestion takes longer than doing it slowly.', 'Eşzamanlılık sınırı yoksa sağlayıcı seni rate-limit\'e sokar: isteklerin çoğu 429 ile patlar, retry\'lar durumu kötüleştirir ve ingestion yavaş yapmaktan daha uzun sürer.'),
        T('Thousands of open sockets also eat memory and file descriptors on your own server.', 'Binlerce açık socket kendi sunucunda da bellek ve file descriptor tüketir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> embedAll(1000 chunks)',
            'i [Embeddings] 1000 requests in flight',
            'w [Embeddings] 429 Too Many Requests ×990',
            'e [Ingest] document d_5 failed: 990 chunks without embeddings',
          ],
          fixed: [
            '> embedAll(1000 chunks)',
            'i [Embeddings] 10 batches of 100, limit 5',
            'i [Embeddings] batch 1..5 → 200, batch 6..10 → 200',
            'i [Ingest] document d_5 indexed (1000 chunks)',
          ],
        },
        dotnet: {
          broken: [
            '> EmbedAll(1000 chunks) via Task.WhenAll',
            'w HttpRequestException: 429 (Too Many Requests) ×990',
          ],
          fixed: [
            '> EmbedAll(1000 chunks) via Parallel.ForEachAsync(MaxDegreeOfParallelism = 5)',
            'i 10 requests, 0 failures',
          ],
        },
        react: {
          broken: [
            '> open /dashboard',
            'i 301 requests queued (6 connections per host)',
            'w GET /api/me finished after ~2 s (queued behind row requests)',
          ],
          fixed: [
            '> open /dashboard',
            'i GET /api/me → 40 ms',
            'i POST /api/rows/details (300 ids) → 60 ms',
          ],
        },
      },
    },
  };
})();
