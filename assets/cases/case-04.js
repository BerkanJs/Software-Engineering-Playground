/* Case 04: The Node.js Event Loop. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '04',
    title: T('The Node.js Event Loop', 'Node.js Event Loop'),
    summary: T(
      'Node runs your JavaScript on <em>one</em> thread. While that thread computes, it answers nobody: not other users, not health checks, not the LLM stream. The browser main thread works the same way.',
      'Node JavaScript kodunu <em>tek</em> bir thread\'de çalıştırır. O thread hesap yaparken kimseye cevap vermez: diğer kullanıcılara, health check\'lere, LLM stream\'ine. Tarayıcının ana thread\'i de aynı şekilde çalışır.',
    ),
    rule: T(
      'Waiting (DB, HTTP, LLM APIs) is cheap for Node. Computing is not, and <code>async</code> does not change that. Move heavy computation out (vector DB, worker, job queue), split what can be split, and bound how much runs at once.',
      'Beklemek (DB, HTTP, LLM API) Node için ucuzdur. Hesaplamak değildir ve <code>async</code> bunu değiştirmez. Ağır hesabı dışarı taşı (vector DB, worker, job kuyruğu), bölünebileni böl ve aynı anda ne kadar iş çalıştığını sınırla.',
    ),

    topics: [
      {
        id: 'blocking',
        title: T('CPU work blocks everyone', 'CPU işi herkesi bekletir'),
        problem: T(
          'A RAG endpoint scores 80,000 vectors (768 dims) in JavaScript. The handler is <code>async</code>, but the loop is synchronous: while it runs, every other request, timer and health check waits.',
          'Bir RAG endpoint\'i 80.000 vektörü (768 boyut) JavaScript içinde puanlıyor. Handler <code>async</code>, ama döngü senkron: o çalışırken diğer her istek, timer ve health check bekler.',
        ),
        stacks: {
          nest: {
            file: 'search.controller.ts',
            lang: 'typescript',
            broken: `
@Post('search')
async search(@Body() { question }: SearchDto) {
  const queryVec = await this.embeddings.embed(question);   // I/O: fine ||| I/O: sorun yok

  // CPU: 80,000 × 768 multiplications on the event loop thread. ||| CPU: event loop thread'inde 80.000 × 768 çarpma.
  // "async" on the method changes nothing about this part. ||| Metodun "async" olması bu kısımda hiçbir şeyi değiştirmez.
  const scored = this.chunks.map((c) => ({ ...c, score: cosine(queryVec, c.vector) }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 5);
}`,
            fixed: `
// Best: let the vector DB do it (pgvector: ORDER BY embedding <=> $1 LIMIT 5). ||| En iyisi: vector DB yapsın (pgvector: ORDER BY embedding <=> $1 LIMIT 5).
// If it must run in Node, run it on a bounded worker pool: ||| Node'da çalışması şartsa sınırlı bir worker havuzunda çalıştır:
const pool = new Piscina({
  filename: resolve(__dirname, 'search.worker.js'),
  maxThreads: 4,
  maxQueue: 50,           // bounded: reject instead of piling up ||| sınırlı: yığılmak yerine reddet
});

@Post('search')
async search(@Body() { question }: SearchDto) {
  const queryVec = await this.embeddings.embed(question);
  return pool.run({ queryVec });   // the event loop stays free ||| event loop serbest kalır
}`,
            derived: [
              { title: T('A search runs while other requests arrive', 'Bir arama çalışırken başka istekler geliyor'), broken: bad(T('Every other request (and /health) waits for the <strong>entire</strong> computation', 'Diğer bütün istekler (ve /health) hesabın <strong>tamamını</strong> bekliyor')), fixed: good(T('Other requests are served immediately; the search runs on a worker thread', 'Diğer istekler hemen cevaplanıyor; arama bir worker thread\'de çalışıyor')) },
              { title: T('10 users search at the same time', '10 kullanıcı aynı anda arıyor'), broken: bad(T('Searches run one after another; the 10th user waits for all 10', 'Aramalar sırayla çalışıyor; 10. kullanıcı 10\'unun hepsini bekliyor')), fixed: good(T('4 run in parallel, the rest queue (max 50), the API stays responsive', '4\'ü paralel çalışıyor, gerisi kuyrukta (en fazla 50), API cevap vermeye devam ediyor')) },
            ],
          },
          dotnet: {
            file: 'SearchEndpoints.cs',
            lang: 'csharp',
            broken: `
// ASP.NET Core is multi-threaded: one CPU-heavy request occupies ONE ||| ASP.NET Core çok thread'lidir: CPU'ya yüklenen bir istek BİR
// thread-pool thread. The .NET way to block everyone is sync-over-async: ||| thread-pool thread'ini tutar. .NET'te herkesi bekletmenin yolu sync-over-async'tir:
group.MapPost("/search", (SearchRequest req, EmbeddingClient embeddings) =>
{
    var queryVec = embeddings.EmbedAsync(req.Question).Result;   // blocks a pool thread on I/O ||| I/O beklerken pool thread'ini bloklar
    return Results.Ok(Score(queryVec));
});
// Under load, threads park on .Result, the pool runs dry and new threads ||| Yük altında thread'ler .Result'ta bekler, havuz tükenir ve yeni
// are injected slowly: latency climbs for every endpoint. ||| thread'ler yavaş eklenir: her endpoint'in gecikmesi artar.`,
            fixed: `
group.MapPost("/search", async (SearchRequest req, EmbeddingClient embeddings,
                                VectorStore store, CancellationToken ct) =>
{
    var queryVec = await embeddings.EmbedAsync(req.Question, ct);   // async all the way ||| baştan sona async
    return Results.Ok(await store.SearchAsync(queryVec, top: 5, ct)); // let the DB do the math ||| hesabı DB yapsın
});
// Long CPU jobs belong in a BackgroundService fed by a Channel<T>. ||| Uzun CPU işleri, Channel<T> ile beslenen bir BackgroundService'e aittir.`,
            derived: [
              { title: T('One CPU-heavy search request', 'CPU\'ya yüklenen tek arama isteği'), broken: good(T('Other requests run on other thread-pool threads', 'Diğer istekler başka thread-pool thread\'lerinde çalışıyor')), fixed: good(T('Other requests unaffected', 'Diğer istekler etkilenmiyor')) },
              { title: T('200 concurrent searches, embedding call takes 300 ms', 'Aynı anda 200 arama, embedding çağrısı 300 ms'), broken: bad(T('Thread-pool starvation: /health and every endpoint slow down for seconds', 'Thread-pool açlığı: /health ve bütün endpoint\'ler saniyelerce yavaşlıyor')), fixed: good(T('Threads are released while awaiting; latency ≈ the embedding call', 'Beklerken thread\'ler serbest kalıyor; gecikme ≈ embedding çağrısı kadar')) },
            ],
          },
          react: {
            file: 'components/CsvImport.tsx',
            lang: 'tsx',
            broken: `
function CsvImport() {
  async function onFile(file: File) {
    const text = await file.text();
    // Parsing + scoring 80k rows on the main thread: ||| 80 bin satırı ana thread'de parse edip puanlamak:
    // the page freezes, typing and animations stop. ||| sayfa donar, yazma ve animasyonlar durur.
    setResult(analyze(text));
  }
  return <input type="file" onChange={(e) => onFile(e.target.files![0])} />;
}`,
            fixed: `
// analyze.worker.ts: the same function, in a Web Worker. ||| analyze.worker.ts: aynı fonksiyon, bir Web Worker içinde.
const worker = new Worker(new URL('./analyze.worker.ts', import.meta.url), { type: 'module' });

function CsvImport() {
  async function onFile(file: File) {
    const text = await file.text();
    setResult(await runOnWorker(worker, text));   // UI stays responsive ||| UI cevap vermeye devam eder
  }
  return <input type="file" onChange={(e) => onFile(e.target.files![0])} />;
}`,
            derived: [
              { title: T('Analyze a large import while the user keeps typing', 'Kullanıcı yazmaya devam ederken büyük bir import\'u analiz et'), broken: bad(T('UI frozen for the whole analysis: no typing, no animation, "Page unresponsive"', 'Analiz boyunca UI donuk: yazı yok, animasyon yok, "Sayfa yanıt vermiyor"')), fixed: good(T('UI stays responsive; a progress indicator keeps moving', 'UI cevap vermeye devam ediyor; ilerleme göstergesi hareket ediyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Waiting vs computing', 'Beklemek vs hesaplamak'), text: T('If you are <em>waiting</em> for data (DB, HTTP, LLM), it is I/O and Node is great at it. If you are <em>processing</em> data (parse, score, hash, resize), it blocks the thread.', 'Veri <em>bekliyorsan</em> (DB, HTTP, LLM) bu I/O\'dur ve Node bunda çok iyidir. Veriyi <em>işliyorsan</em> (parse, puanlama, hash, boyutlandırma) thread\'i bloklar.') },
          { title: T('Different runtimes, different failure', 'Farklı runtime, farklı hata'), text: T('Node: one heavy request stalls all requests. .NET: one heavy request costs one thread; the shared failure is thread-pool starvation from blocking on async code.', 'Node: tek ağır istek bütün istekleri durdurur. .NET: tek ağır istek bir thread\'e mal olur; ortak hata, async kodu bloklamaktan gelen thread-pool açlığıdır.') },
          { title: T('Measure it', 'Ölç'), text: T('<code>monitorEventLoopDelay()</code> p99: a few ms is healthy; sustained 50–100 ms means something computes on the loop. Low delay but slow requests? The problem is downstream.', '<code>monitorEventLoopDelay()</code> p99: birkaç ms sağlıklı; sürekli 50–100 ms, loop\'ta biri hesap yapıyor demek. Gecikme düşük ama istekler yavaşsa sorun dışarıdadır.') },
        ],
      },

      {
        id: 'yield',
        title: T('Splitting work: microtasks don\'t yield', 'İşi bölmek: microtask nefes aldırmaz'),
        problem: T(
          'When work can be split, give the loop a chance to breathe between chunks. But <code>await Promise.resolve()</code> is a <em>microtask</em>: it runs before any timer, I/O or render, so it doesn\'t breathe at all. Only a macrotask (<code>setImmediate</code>, <code>setTimeout</code>) does.',
          'İş bölünebiliyorsa parçalar arasında loop\'a nefes aldır. Ama <code>await Promise.resolve()</code> bir <em>microtask</em>tır: her timer\'dan, I/O\'dan ve render\'dan önce çalışır, yani hiç nefes aldırmaz. Sadece macrotask (<code>setImmediate</code>, <code>setTimeout</code>) aldırır.',
        ),
        stacks: {
          nest: {
            file: 'chunking.service.ts',
            lang: 'typescript',
            broken: `
async chunkAll(docs: Doc[]) {
  const result: Chunk[] = [];
  for (let i = 0; i < docs.length; i++) {
    result.push(...splitIntoChunks(docs[i]));
    // Looks like a yield. It isn't: microtasks run before the ||| Nefes gibi görünüyor ama değil: microtask'lar event loop
    // event loop moves on to timers or I/O. ||| timer'lara ya da I/O'ya geçmeden önce çalışır.
    if (i % 50 === 0) await Promise.resolve();
  }
  return result;
}`,
            fixed: `
import { setImmediate as yieldToLoop } from 'node:timers/promises';

async chunkAll(docs: Doc[]) {
  const result: Chunk[] = [];
  for (let i = 0; i < docs.length; i++) {
    result.push(...splitIntoChunks(docs[i]));
    // A macrotask: pending I/O and other requests run here. ||| Bir macrotask: bekleyen I/O ve diğer istekler burada çalışır.
    if (i % 50 === 0) await yieldToLoop();
  }
  return result;
}`,
            derived: [
              { title: T('Chunk 2,000 documents, yielding every 50', '2.000 dokümanı böl, her 50\'de bir nefes'), broken: bad(T('Other requests wait for the whole job, as if it never yielded', 'Diğer istekler işin tamamını bekliyor, hiç nefes almamış gibi')), fixed: good(T('Other requests get a turn every 50 documents; total time slightly longer, never frozen', 'Diğer istekler her 50 dokümanda sıra alıyor; toplam süre biraz uzun ama hiç donmuyor')) },
            ],
          },
          dotnet: {
            file: 'ChunkingService.cs',
            lang: 'csharp',
            broken: `
// "Fake async": Task.Run inside a request only moves the CPU work to ||| "Sahte async": istek içinde Task.Run, CPU işini sadece başka bir
// another pool thread and adds a context switch. Nothing is freed. ||| pool thread'ine taşır ve context switch ekler. Hiçbir şey serbest kalmaz.
group.MapPost("/chunk", async (List<Doc> docs) =>
    Results.Ok(await Task.Run(() => docs.SelectMany(SplitIntoChunks).ToList())));`,
            fixed: `
// Short CPU work: just run it in the handler; other requests use other threads. ||| Kısa CPU işi: handler'da çalıştır; diğer istekler başka thread kullanır.
group.MapPost("/chunk", (List<Doc> docs) =>
    Results.Ok(docs.SelectMany(SplitIntoChunks).ToList()));

// Long CPU work: enqueue it and return 202 Accepted with a status URL. ||| Uzun CPU işi: kuyruğa at, durum URL'iyle 202 Accepted dön.
group.MapPost("/reindex", async (ReindexRequest req, Channel<ReindexJob> jobs) =>
{
    var job = ReindexJob.From(req);
    await jobs.Writer.WriteAsync(job);
    return Results.Accepted($"/jobs/{job.Id}");
});`,
            derived: [
              { title: T('Chunk 2,000 documents in a request', 'Bir istekte 2.000 doküman böl'), broken: bad(T('Same CPU time plus a thread hop; doubles thread usage per request under load', 'Aynı CPU süresi + thread atlaması; yük altında istek başına thread kullanımı iki katına çıkıyor')), fixed: good(T('Runs on the request thread; others are unaffected', 'İstek thread\'inde çalışıyor; diğerleri etkilenmiyor')) },
              { title: T('Re-index 1M documents', '1M dokümanı yeniden indexle'), broken: bad(T('Request holds a thread for minutes and times out at the proxy', 'İstek dakikalarca thread tutuyor ve proxy\'de timeout oluyor')), fixed: good(T('202 Accepted immediately; a BackgroundService does the work', 'Hemen 202 Accepted; işi bir BackgroundService yapıyor')) },
            ],
          },
          react: {
            file: 'hooks/useBatchProcess.ts',
            lang: 'tsx',
            broken: `
async function processAll(items: Item[], onProgress: (p: number) => void) {
  for (let i = 0; i < items.length; i++) {
    process(items[i]);
    if (i % 50 === 0) {
      onProgress(i / items.length);   // setState… ||| setState…
      await Promise.resolve();        // …but the browser never gets to paint ||| …ama tarayıcı hiç ekran çizemiyor
    }
  }
}`,
            fixed: `
const yieldToBrowser = () =>
  'scheduler' in window && 'yield' in scheduler
    ? scheduler.yield()
    : new Promise((r) => setTimeout(r, 0));

async function processAll(items: Item[], onProgress: (p: number) => void) {
  for (let i = 0; i < items.length; i++) {
    process(items[i]);
    if (i % 50 === 0) {
      onProgress(i / items.length);
      await yieldToBrowser();          // paint, handle input, continue ||| çiz, input'u işle, devam et
    }
  }
}`,
            derived: [
              { title: T('Process 2,000 items with a progress bar', 'İlerleme çubuğuyla 2.000 kayıt işle'), broken: bad(T('0 frames painted during the job: the bar jumps from 0% to 100%', 'İş boyunca 0 frame çiziliyor: çubuk %0\'dan %100\'e atlıyor')), fixed: good(T('The bar moves smoothly and clicks still work', 'Çubuk akıcı ilerliyor, tıklamalar çalışmaya devam ediyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Order of execution', 'Çalışma sırası'), text: T('Synchronous code → all microtasks (<code>await</code>, <code>.then</code>) → the next macrotask (timers, I/O, rendering). Microtasks can starve everything else.', 'Senkron kod → bütün microtask\'lar (<code>await</code>, <code>.then</code>) → sıradaki macrotask (timer, I/O, render). Microtask\'lar diğer her şeyi aç bırakabilir.') },
          { title: T('Splitting costs time', 'Bölmenin bedeli var'), text: T('Yielding makes the job a little slower overall, and the server (or page) never freezes. Usually the right trade-off.', 'Nefes aldırmak toplam işi biraz yavaşlatır ama sunucu (ya da sayfa) hiç donmaz. Genelde doğru takas budur.') },
          { title: T('Bound the input too', 'Girdiyi de sınırla'), text: T('The longer the input, the longer the block. Case 01\'s limits are also event-loop protection.', 'Girdi ne kadar uzunsa blok o kadar uzun sürer. Case 01\'deki limitler aynı zamanda event loop korumasıdır.') },
        ],
      },

      {
        id: 'concurrency',
        title: T('Unbounded concurrency', 'Sınırsız eşzamanlılık'),
        problem: T(
          '<code>Promise.all(chunks.map(embed))</code> with 1,000 chunks fires 1,000 requests at once. The provider answers with 429s, sockets and memory pile up, and the work takes longer, not shorter. Concurrency needs an upper bound like every other input.',
          '1.000 chunk ile <code>Promise.all(chunks.map(embed))</code> aynı anda 1.000 istek atar. Sağlayıcı 429 döner, socket\'ler ve bellek birikir, iş kısalmak yerine uzar. Eşzamanlılığın da her girdi gibi bir üst sınırı olmalı.',
        ),
        stacks: {
          nest: {
            file: 'ingest.service.ts',
            lang: 'typescript',
            broken: `
async embedAll(chunks: Chunk[]) {
  // 1,000 chunks → 1,000 simultaneous HTTP requests to the provider. ||| 1.000 chunk → sağlayıcıya aynı anda 1.000 HTTP isteği.
  return Promise.all(chunks.map((c) => this.embeddings.embed(c.text)));
}`,
            fixed: `
import pLimit from 'p-limit';

async embedAll(chunks: Chunk[]) {
  // 1) Batch: most embedding APIs accept many inputs per request. ||| 1) Batch: çoğu embedding API'si tek istekte çok girdi kabul eder.
  const batches = chunk(chunks, 100);
  // 2) Bound: at most 5 requests in flight. ||| 2) Sınırla: aynı anda en fazla 5 istek.
  const limit = pLimit(5);
  const results = await Promise.all(
    batches.map((batch) => limit(() => this.embeddings.embedMany(batch.map((c) => c.text)))),
  );
  return results.flat();
}`,
            derived: [
              { title: T('Embed 1,000 chunks (provider allows 10 concurrent requests)', '1.000 chunk embed et (sağlayıcı aynı anda 10 isteğe izin veriyor)'), broken: bad(T('1,000 requests at once, peak 1,000 in flight, <strong>~990 rejected with 429</strong> and need retrying', 'Aynı anda 1.000 istek, <strong>~990\'ı 429 ile reddediliyor</strong> ve tekrar denenmesi gerekiyor')), fixed: good(T('10 batched requests, at most 5 in flight, <strong>0 rejected</strong>', '10 batch isteği, aynı anda en fazla 5, <strong>0 ret</strong>')) },
            ],
          },
          dotnet: {
            file: 'IngestService.cs',
            lang: 'csharp',
            broken: `
public async Task<float[][]> EmbedAll(IReadOnlyList<Chunk> chunks) =>
    await Task.WhenAll(chunks.Select(c => embeddings.EmbedAsync(c.Text)));
// 1,000 tasks start at once. ||| 1.000 task aynı anda başlıyor.`,
            fixed: `
public async Task<float[][]> EmbedAll(IReadOnlyList<Chunk> chunks, CancellationToken ct)
{
    var batches = chunks.Chunk(100).ToArray();
    var results = new float[batches.Length][][];

    await Parallel.ForEachAsync(
        Enumerable.Range(0, batches.Length),
        new ParallelOptions { MaxDegreeOfParallelism = 5, CancellationToken = ct },
        async (i, token) =>
            results[i] = await embeddings.EmbedManyAsync(batches[i].Select(c => c.Text), token));

    return results.SelectMany(r => r).ToArray();
}
// Plus a resilience handler that honours Retry-After on 429. ||| Ayrıca 429'da Retry-After'a uyan bir resilience handler.`,
            derived: [
              { title: T('Embed 1,000 chunks (provider allows 10 concurrent requests)', '1.000 chunk embed et (sağlayıcı aynı anda 10 isteğe izin veriyor)'), broken: bad(T('1,000 requests at once, most rejected with 429', 'Aynı anda 1.000 istek, çoğu 429 ile reddediliyor')), fixed: good(T('10 batched requests, at most 5 in flight, no 429s', '10 batch isteği, en fazla 5 paralel, 429 yok')) },
            ],
          },
          react: {
            file: 'app/dashboard/page.tsx',
            lang: 'tsx',
            broken: `
function Dashboard({ rows }: { rows: Row[] }) {
  return (
    <>
      <UserMenu />   {/* needs /api/me ||| /api/me'ye ihtiyaç duyar */}
      {/* Each of 300 rows fetches its own details on mount. ||| 300 satırın her biri mount olunca kendi detayını çekiyor. */}
      {rows.map((r) => <RowWithOwnFetch key={r.id} row={r} />)}
    </>
  );
}`,
            fixed: `
function Dashboard({ rows }: { rows: Row[] }) {
  // One request for the whole table's extra data. ||| Bütün tablonun ek verisi için tek istek.
  const details = useQuery({
    queryKey: ['row-details', rows.map((r) => r.id)],
    queryFn: () => api.post('/rows/details', { ids: rows.map((r) => r.id) }),
  });
  return (
    <>
      <UserMenu />
      {rows.map((r) => <Row key={r.id} row={r} details={details.data?.[r.id]} />)}
    </>
  );
}`,
            derived: [
              { title: T('300-row table + user menu (HTTP/1.1: 6 connections per host, 40 ms per request)', '300 satırlık tablo + kullanıcı menüsü (HTTP/1.1: host başına 6 bağlantı, istek başına 40 ms)'), broken: bad(T('301 requests; the user menu waits behind the queue', '301 istek; kullanıcı menüsü kuyruğun arkasında bekliyor'), T('≈ 300 / 6 × 40 ms = ~2 s', '≈ 300 / 6 × 40 ms = ~2 sn')), fixed: good(T('2 requests; the user menu appears right away', '2 istek; kullanıcı menüsü hemen geliyor'), '≈ 40 ms') },
            ],
          },
        },
        takeaways: [
          { title: T('Batch first, then bound', 'Önce batch, sonra sınır'), text: T('Batching cuts requests by 100×; a limit (p-limit, <code>Parallel.ForEachAsync</code>) keeps the rest within what the other side accepts.', 'Batch istek sayısını 100 kat azaltır; limit (p-limit, <code>Parallel.ForEachAsync</code>) gerisini karşı tarafın kabul ettiği seviyede tutar.') },
          { title: T('Respect 429', '429\'a saygı göster'), text: T('Retry with backoff and honour <code>Retry-After</code>. Retrying a burst immediately makes it worse.', 'Backoff ile tekrar dene ve <code>Retry-After</code>\'a uy. Bir patlamayı hemen tekrar denemek durumu kötüleştirir.') },
          { title: T('Browsers have limits too', 'Tarayıcının da sınırı var'), text: T('HTTP/1.1 allows ~6 connections per host. HTTP/2 multiplexes, but 300 requests are still 300 server round-trips: aggregate on the server.', 'HTTP/1.1 host başına ~6 bağlantıya izin verir. HTTP/2 çoğullar ama 300 istek yine 300 sunucu gidiş-dönüşüdür: sunucuda birleştir.') },
        ],
      },
    ],
  });
})();
