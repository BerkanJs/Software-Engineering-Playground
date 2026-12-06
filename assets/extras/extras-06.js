/* Case 06 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['06'] = {
    backpressure: {
      whatIf: [
        T('Ignoring backpressure buffers the whole file per slow client. Ten users on mobile downloading a 25 MB report = 250 MB sitting in memory.', 'Backpressure\'ı yok saymak her yavaş client için bütün dosyayı biriktirir. Mobilde 25 MB rapor indiren on kullanıcı = bellekte bekleyen 250 MB.'),
        T('Legacy <code>.pipe()</code> without error handling leaves file handles and sockets open when the client disconnects.', 'Hata yönetimi olmayan eski <code>.pipe()</code>, client bağlantıyı kesince dosya handle\'larını ve socket\'leri açık bırakır.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /reports/r_1/download (client at 1 MB/s)',
            'i [Report] 25 MB produced in 0.4 s',
            'w res.write() returned false ×398 (ignored)',
            'w [mem] writableLength 24.9 MB buffered',
          ],
          fixed: [
            '> GET /reports/r_1/download (client at 1 MB/s)',
            'i res.write() returned false → await drain',
            'i [mem] writableLength ≤ 64 KB',
            'i download finished after 25 s, memory flat',
          ],
        },
        dotnet: {
          broken: [
            '> GET /reports/r_1/download',
            'i StringBuilder 25 MB, string 50 MB (UTF-16)',
            'info: first byte after the whole file was built',
          ],
          fixed: [
            '> GET /reports/r_1/download',
            'i await WriteAsync paused by PipeWriter (pause threshold 64 KB)',
            'info: streaming, memory flat',
          ],
        },
        react: {
          broken: [
            '> GET /api/export (Next.js route, slow client)',
            'i ReadableStream.start enqueued 400 chunks',
            'w queued 25 MB',
          ],
          fixed: [
            '> GET /api/export (Next.js route, slow client)',
            'i pull() called only when desiredSize > 0',
            'i queued ≤ 4 chunks',
          ],
        },
      },
    },

    export: {
      whatIf: [
        T('The bucket approach shows a spinner until the whole file is ready; proxies with a 60 s timeout kill large exports before the first byte.', 'Kova yöntemi bütün dosya hazır olana kadar spinner gösterir; 60 sn timeout\'lu proxy\'ler büyük export\'ları ilk byte\'tan önce öldürür.'),
        T('Loading all rows with change tracking can take more memory than the CSV itself, several times over.', 'Bütün satırları change tracking ile yüklemek, CSV\'nin kendisinden kat kat fazla bellek alabilir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /export/users.csv (100000 users)',
            'i [DB] SELECT * FROM users → 100000 rows',
            'i [Export] building CSV string…',
            'w [mem] heapUsed +210 MB',
            'i first byte sent',
          ],
          fixed: [
            '> GET /export/users.csv (100000 users)',
            'i [DB] SELECT … WHERE id > 0 LIMIT 1000 → first byte sent',
            'i [DB] WHERE id > 1000 LIMIT 1000 … (keyset)',
            'i [mem] heapUsed +2 MB',
            'i 100 pages streamed',
          ],
        },
        dotnet: {
          broken: [
            '> GET /export/users.csv',
            'i ToListAsync → 100000 tracked entities',
            'w Gen2 GC triggered, 380 ms pause',
          ],
          fixed: [
            '> GET /export/users.csv',
            'i AsNoTracking().AsAsyncEnumerable() → streaming rows',
            'i first byte after the first rows',
          ],
        },
        react: {
          broken: [
            '> fetch /api/report',
            'i await res.text() …',
            'i [ui] render after ~1000 ms (all at once)',
          ],
          fixed: [
            '> fetch /api/report',
            'i [ui] section 1 rendered (40 ms)',
            'i [ui] section 2 … section 25 rendered as they arrive',
          ],
        },
      },
    },

    'llm-proxy': {
      whatIf: [
        T('If the proxy awaits the whole body, the user stares at a spinner for the full generation time instead of seeing words immediately.', 'Proxy bütün body\'yi await ederse kullanıcı kelimeleri hemen görmek yerine bütün üretim süresi boyunca spinner\'a bakar.'),
        T('Without cancellation, every closed tab keeps generating tokens you pay for.', 'İptal yoksa kapatılan her sekme, parasını ödediğin token\'ları üretmeye devam eder.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /chat {"question":"…"}',
            'i [LLM] streaming upstream… tok1 tok2 … tok40',
            'i [Chat] await upstream.text() done (1000 ms)',
            'i ← first byte to the browser at 1000 ms',
            '> user closed the tab at 200 ms',
            'w [LLM] 40/40 tokens generated and billed',
          ],
          fixed: [
            '> POST /chat {"question":"…"}',
            'i ← tok1 at 25 ms, tok2 at 50 ms, …',
            '> user closed the tab at 200 ms',
            'i [Chat] req close → controller.abort()',
            'i [LLM] upstream cancelled after 8/40 tokens',
          ],
        },
        dotnet: {
          broken: [
            '> POST /chat',
            'i ReadAsStringAsync … 1000 ms',
            'w client disconnected; upstream kept generating',
          ],
          fixed: [
            '> POST /chat',
            'i CopyToAsync(Response.Body, RequestAborted)',
            'i RequestAborted fired → upstream request cancelled',
          ],
        },
        react: {
          broken: [
            '> open chat, ask question, navigate away at 200 ms',
            'w setText() called 32 times after unmount',
            'i request ran to the end (40 tokens)',
          ],
          fixed: [
            '> open chat, ask question, navigate away at 200 ms',
            'i effect cleanup → controller.abort()',
            'i AbortError swallowed (expected); 0 updates after unmount',
          ],
        },
      },
    },
  };
})();
