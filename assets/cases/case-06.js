/* Case 06: Streams & Backpressure. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '06',
    title: T('Streams & Backpressure', 'Streams & Backpressure'),
    summary: T(
      'Case 05 said "don\'t load everything into memory". This case is <em>how</em>: move data in chunks (streams), and when the receiving end is slow, slow the sending end down (backpressure).',
      'Case 05 "her şeyi belleğe alma" dedi. Bu case bunun <em>nasıl</em> yapılacağı: veriyi parça parça taşı (stream) ve alan taraf yavaşsa gönderen tarafı yavaşlat (backpressure).',
    ),
    rule: T(
      'Carry big data with a hose, not a bucket, and turn the tap down when the other end can\'t keep up. <code>pipeline()</code> / <code>pipeTo()</code> / <code>await WriteAsync</code> handle backpressure for you; hand-written loops must respect it.',
      'Büyük veriyi kovayla değil hortumla taşı; öbür uç yetişemiyorsa musluğu kıs. <code>pipeline()</code> / <code>pipeTo()</code> / <code>await WriteAsync</code> backpressure\'ı senin yerine yönetir; elle yazılan döngüler ona uymak zorundadır.',
    ),

    topics: [
      {
        id: 'backpressure',
        title: T('Ignoring backpressure', 'Backpressure\'ı yok saymak'),
        problem: T(
          'Disk reads at 500 MB/s, the user downloads at 1 MB/s. Data that was produced but can\'t be sent yet waits in memory. <code>write()</code> returning <code>false</code> means "stop"; a loop that ignores it buffers the whole file.',
          'Disk saniyede 500 MB okuyor, kullanıcı saniyede 1 MB indiriyor. Üretilmiş ama henüz gönderilemeyen veri bellekte bekler. <code>write()</code>\'ın <code>false</code> dönmesi "dur" demektir; bunu yok sayan döngü bütün dosyayı belleğe biriktirir.',
        ),
        stacks: {
          nest: {
            file: 'reports.controller.ts',
            lang: 'typescript',
            broken: `
@Get('reports/:id/download')
async download(@Param('id') id: string, @Res() res: Response) {
  for await (const row of this.reports.rows(id)) {
    res.write(toCsv(row));     // return value ignored: if the client is slow, ||| dönüş değeri yok sayılıyor: client yavaşsa
  }                            // everything piles up in memory ||| her şey bellekte birikir
  res.end();
}`,
            fixed: `
import { once } from 'node:events';

@Get('reports/:id/download')
async download(@Param('id') id: string, @Res() res: Response) {
  for await (const row of this.reports.rows(id)) {
    if (!res.write(toCsv(row))) await once(res, 'drain');  // wait until it drains ||| boşalana kadar bekle
  }
  res.end();
}

// Cleaner: let pipeline() do it (and close everything on error): ||| Daha temizi: pipeline() yapsın (hata olursa her şeyi de kapatır):
//   await pipeline(Readable.from(csvRows(id)), res);`,
            derived: [
              { title: T('Send a 25 MB report to a slow client', 'Yavaş bir client\'a 25 MB rapor gönder'), broken: bad(T('Peak buffered in memory: <strong>~25 MB</strong>, i.e. the whole file (×N concurrent downloads)', 'Bellekte biriken tepe değer: <strong>~25 MB</strong>, yani dosyanın tamamı (×N eşzamanlı indirme)')), fixed: good(T('Peak buffered: <strong>~64 KB</strong>, the stream buffer (highWaterMark)', 'Biriken tepe değer: <strong>~64 KB</strong>, stream tamponu (highWaterMark)')) },
            ],
          },
          dotnet: {
            file: 'ReportEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapGet("/reports/{id}/download", async (string id, ReportService reports) =>
{
    // Build the whole file first, then send it. ||| Önce bütün dosyayı oluştur, sonra gönder.
    var sb = new StringBuilder();
    await foreach (var row in reports.Rows(id)) sb.AppendLine(ToCsv(row));
    return Results.Text(sb.ToString(), "text/csv");
});`,
            fixed: `
group.MapGet("/reports/{id}/download", async (string id, ReportService reports,
                                              HttpResponse res, CancellationToken ct) =>
{
    res.ContentType = "text/csv";
    await foreach (var row in reports.Rows(id).WithCancellation(ct))
    {
        // Awaiting the write IS the backpressure: when Kestrel's buffer is ||| Yazmayı await etmek backpressure'ın TA KENDİSİ: Kestrel'in tamponu
        // full, this await doesn't complete until it drains. ||| doluysa bu await, boşalana kadar tamamlanmaz.
        await res.WriteAsync(ToCsv(row) + "\\n", ct);
    }
});`,
            derived: [
              { title: T('Send a 25 MB report to a slow client', 'Yavaş bir client\'a 25 MB rapor gönder'), broken: bad(T('The whole 25 MB (×2 as a UTF-16 string) in memory before the first byte is sent', 'İlk byte gönderilmeden önce 25 MB\'ın tamamı (UTF-16 string olarak ×2) bellekte')), fixed: good(T('Bounded by Kestrel\'s output buffer (~64 KB)', 'Kestrel\'in çıkış tamponuyla sınırlı (~64 KB)')) },
            ],
          },
          react: {
            file: 'app/api/export/route.ts (Next.js)',
            lang: 'tsx',
            broken: `
export async function GET() {
  const stream = new ReadableStream({
    async start(controller) {
      // Pushes everything immediately, whether or not anyone is reading. ||| Okuyan olsun olmasın her şeyi hemen içeri itiyor.
      for await (const row of rows()) controller.enqueue(encode(toCsv(row)));
      controller.close();
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/csv' } });
}`,
            fixed: `
export async function GET() {
  const it = rows()[Symbol.asyncIterator]();
  const stream = new ReadableStream({
    // pull() is only called when the consumer has room: built-in backpressure. ||| pull() sadece tüketicide yer varken çağrılır: hazır backpressure.
    async pull(controller) {
      const { value, done } = await it.next();
      if (done) controller.close();
      else controller.enqueue(encode(toCsv(value)));
    },
    async cancel() { await it.return?.(); },   // client went away: stop reading the DB ||| client gitti: DB'yi okumayı bırak
  });
  return new Response(stream, { headers: { 'Content-Type': 'text/csv' } });
}`,
            derived: [
              { title: T('Stream a 25 MB export to a slow client', 'Yavaş bir client\'a 25 MB export stream et'), broken: bad(T('Peak queued: <strong>~25 MB</strong>', 'Kuyrukta biriken tepe değer: <strong>~25 MB</strong>')), fixed: good(T('Peak queued: <strong>a few chunks</strong>; the DB is read as fast as the client downloads', 'Biriken tepe değer: <strong>birkaç parça</strong>; DB, client\'ın indirdiği hızda okunuyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Let the library do it', 'Bırak kütüphane yapsın'), text: T('<code>pipeline()</code> (Node), <code>pipeTo()</code> / <code>pull()</code> (Web Streams), <code>await WriteAsync</code> (.NET) handle backpressure, errors and cancellation.', '<code>pipeline()</code> (Node), <code>pipeTo()</code> / <code>pull()</code> (Web Streams), <code>await WriteAsync</code> (.NET) backpressure\'ı, hataları ve iptali yönetir.') },
          { title: '.pipe() vs pipeline()', text: T('Legacy <code>.pipe()</code> doesn\'t propagate errors or close the source when the destination fails. Use <code>pipeline()</code> in new code.', 'Eski <code>.pipe()</code> hataları iletmez ve hedef patlarsa kaynağı kapatmaz. Yeni kodda <code>pipeline()</code> kullan.') },
          { title: T('Uploads too', 'Upload\'lar da'), text: T('Nest <code>FileInterceptor</code> buffers to <code>file.buffer</code> by default; Next.js Server Actions cap bodies at 1 MB. Large files: presigned URLs straight to S3.', 'Nest <code>FileInterceptor</code> varsayılan olarak <code>file.buffer</code>\'a alır; Next.js Server Action\'ları body\'yi 1 MB ile sınırlar. Büyük dosyalar: presigned URL ile doğrudan S3.') },
        ],
      },

      {
        id: 'export',
        title: T('Bucket vs hose: large exports', 'Kova vs hortum: büyük export\'lar'),
        problem: T(
          'The "Export to CSV" button. The bucket version loads every row, builds one huge string and only then starts sending: memory spikes and the user stares at nothing. The hose version reads a page, sends it, reads the next.',
          '"CSV\'ye aktar" butonu. Kova yöntemi her satırı yükler, tek dev bir string oluşturur ve ancak sonra göndermeye başlar: bellek fırlar, kullanıcı boş ekrana bakar. Hortum yöntemi bir sayfa okur, gönderir, sonrakini okur.',
        ),
        stacks: {
          nest: {
            file: 'export.controller.ts',
            lang: 'typescript',
            broken: `
@Get('export/users.csv')
async export(@Res() res: Response) {
  const users = await this.users.find();                 // every row at once ||| bütün satırlar tek seferde
  const csv = users.map((u) => \`\${u.id},\${u.email}\`).join('\\n');
  res.type('text/csv').send(csv);                        // first byte after all of it ||| ilk byte hepsinden sonra
}`,
            fixed: `
async function* csvRows(users: Repository<User>) {
  yield 'id,email\\n';
  let lastId = 0;
  for (;;) {
    // Keyset pagination: fast even at row 1,000,000 (OFFSET is not). ||| Keyset pagination: 1.000.000. satırda bile hızlı (OFFSET değil).
    const batch = await users.find({ where: { id: MoreThan(lastId) }, order: { id: 'ASC' }, take: 1000 });
    if (batch.length === 0) return;
    for (const u of batch) yield \`\${u.id},\${u.email}\\n\`;
    lastId = batch.at(-1)!.id;
  }
}

@Get('export/users.csv')
async export(@Res() res: Response) {
  res.type('text/csv').attachment('users.csv');
  await pipeline(Readable.from(csvRows(this.users)), res);
}`,
            derived: [
              { title: T('Export 100,000 users', '100.000 kullanıcıyı dışa aktar'), broken: bad(T('First byte only after every row is loaded and joined', 'İlk byte ancak bütün satırlar yüklenip birleştirildikten sonra'), T('all rows + the whole CSV string in memory at once', 'bütün satırlar + bütün CSV string\'i aynı anda bellekte')), fixed: good(T('First byte after the first page (1,000 rows)', 'İlk byte ilk sayfadan (1.000 satır) sonra'), T('one page in memory at a time', 'bellekte aynı anda tek sayfa')) },
            ],
          },
          dotnet: {
            file: 'ExportEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapGet("/export/users.csv", async (AppDb db) =>
{
    var users = await db.Users.ToListAsync();          // every row, every entity tracked ||| her satır, her entity takip ediliyor
    var csv = string.Join('\\n', users.Select(u => $"{u.Id},{u.Email}"));
    return Results.Text(csv, "text/csv");
});`,
            fixed: `
group.MapGet("/export/users.csv", async (AppDb db, HttpResponse res, CancellationToken ct) =>
{
    res.ContentType = "text/csv";
    res.Headers.ContentDisposition = "attachment; filename=users.csv";
    await res.WriteAsync("id,email\\n", ct);

    // Streams rows from the DB reader one at a time, no change tracking. ||| Satırları DB reader'dan tek tek akıtır, change tracking yok.
    await foreach (var u in db.Users.AsNoTracking().OrderBy(u => u.Id)
                               .Select(u => new { u.Id, u.Email })
                               .AsAsyncEnumerable().WithCancellation(ct))
    {
        await res.WriteAsync($"{u.Id},{u.Email}\\n", ct);
    }
});`,
            derived: [
              { title: T('Export 100,000 users', '100.000 kullanıcıyı dışa aktar'), broken: bad(T('100k tracked entities + one large string before the first byte', 'İlk byte\'tan önce 100 bin takip edilen entity + tek büyük string')), fixed: good(T('First byte after the first rows; memory bounded by the reader and output buffer', 'İlk byte ilk satırlardan sonra; bellek reader ve çıkış tamponuyla sınırlı')) },
            ],
          },
          react: {
            file: 'hooks/useStreamingText.ts',
            lang: 'tsx',
            broken: `
async function loadReport(url: string, onText: (t: string) => void) {
  const res = await fetch(url);
  onText(await res.text());   // nothing on screen until the very last byte ||| son byte\'a kadar ekranda hiçbir şey yok
}`,
            fixed: `
async function loadReport(url: string, onText: (t: string) => void, signal: AbortSignal) {
  const res = await fetch(url, { signal });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    text += value;
    onText(text);              // render as it arrives ||| geldikçe ekrana çiz
  }
}`,
            derived: [
              { title: T('A report that streams 25 sections over ~1 s', '~1 sn içinde 25 bölüm halinde akan bir rapor'), broken: bad(T('First content on screen after <strong>~1 s</strong> (the whole response)', 'Ekrandaki ilk içerik <strong>~1 sn</strong> sonra (cevabın tamamı)')), fixed: good(T('First content after <strong>the first chunk (~40 ms)</strong>', 'İlk içerik <strong>ilk parçadan sonra (~40 ms)</strong>')) },
            ],
          },
        },
        takeaways: [
          { title: T('Time to first byte is UX', 'İlk byte süresi UX\'tir'), text: T('Streaming shows progress immediately; buffering shows a spinner the whole time, and proxies may time out before the first byte.', 'Stream ilerlemeyi hemen gösterir; biriktirme baştan sona spinner gösterir ve proxy\'ler ilk byte\'tan önce timeout olabilir.') },
          { title: T('Keyset, not OFFSET', 'OFFSET değil, keyset'), text: T('<code>WHERE id &gt; :lastId ORDER BY id LIMIT 1000</code> costs the same on every page. <code>OFFSET 900000</code> scans 900k rows to skip them.', '<code>WHERE id &gt; :lastId ORDER BY id LIMIT 1000</code> her sayfada aynı maliyettedir. <code>OFFSET 900000</code> atlamak için 900 bin satır tarar.') },
          { title: T('Very large exports', 'Çok büyük export\'lar'), text: T('If it takes minutes, make it a background job and notify a download link. Streaming is for "big", jobs are for "huge".', 'Dakikalar sürüyorsa arka plan job\'ı yap ve indirme linkiyle bildir. Stream "büyük" için, job "devasa" için.') },
        ],
      },

      {
        id: 'llm-proxy',
        title: T('Proxying an LLM stream', 'LLM stream\'ini proxy\'lemek'),
        problem: T(
          'Browser → your backend → LLM provider. The backend\'s job is to pass tokens through <em>without collecting them</em>, and to cancel the upstream call when the user leaves. Otherwise the user waits for the whole answer, and you pay for tokens nobody reads.',
          'Tarayıcı → backend\'in → LLM sağlayıcısı. Backend\'in görevi token\'ları <em>biriktirmeden</em> aktarmak ve kullanıcı ayrılınca upstream çağrısını iptal etmek. Yoksa kullanıcı bütün cevabı bekler, sen de kimsenin okumadığı token\'lara para ödersin.',
        ),
        stacks: {
          nest: {
            file: 'chat.controller.ts',
            lang: 'typescript',
            broken: `
@Post('chat')
async chat(@Body() dto: ChatDto, @Res() res: Response) {
  const upstream = await fetch(LLM_URL, {
    method: 'POST',
    body: JSON.stringify({ stream: true, messages: dto.messages }),
  });
  // Collects the entire stream, then sends it: the stream is dead. ||| Bütün stream'i topluyor, sonra gönderiyor: stream ölü.
  res.type('text/event-stream').send(await upstream.text());
}`,
            fixed: `
@Post('chat')
async chat(@Body() dto: ChatDto, @Req() req: Request, @Res() res: Response) {
  const controller = new AbortController();
  req.on('close', () => controller.abort());        // user left → stop paying ||| kullanıcı gitti → ödemeyi durdur

  const upstream = await fetch(LLM_URL, {
    method: 'POST',
    body: JSON.stringify({ stream: true, messages: dto.messages }),
    signal: controller.signal,
  });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('X-Accel-Buffering', 'no');          // stop nginx from buffering ||| nginx'in biriktirmesini kapat
  await pipeline(Readable.fromWeb(upstream.body!), res);   // pass through as it comes ||| geldiği gibi aktar
}`,
            derived: [
              { title: T('Answer of 40 tokens (25 ms each)', '40 token\'lık cevap (her biri 25 ms)'), broken: bad(T('First token reaches the user after <strong>~1,000 ms</strong>', 'İlk token kullanıcıya <strong>~1.000 ms</strong> sonra ulaşıyor')), fixed: good(T('First token after <strong>~25 ms</strong>', 'İlk token <strong>~25 ms</strong> sonra')) },
              { title: T('User closes the tab after 200 ms', 'Kullanıcı 200 ms sonra sekmeyi kapatıyor'), broken: bad(T('LLM generates all <strong>40/40 tokens</strong> for nobody', 'LLM kimse için <strong>40/40 token</strong>\'ın hepsini üretiyor')), fixed: good(T('Upstream cancelled after <strong>~8/40 tokens</strong>', 'Upstream <strong>~8/40 token</strong> sonra iptal edildi')) },
            ],
          },
          dotnet: {
            file: 'ChatEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapPost("/chat", async (ChatRequest req, HttpClient llm) =>
{
    var upstream = await llm.PostAsJsonAsync("v1/chat", req with { Stream = true });
    var all = await upstream.Content.ReadAsStringAsync();   // waits for the full answer ||| bütün cevabı bekliyor
    return Results.Text(all, "text/event-stream");
});`,
            fixed: `
group.MapPost("/chat", async (ChatRequest req, HttpClient llm, HttpContext ctx) =>
{
    var ct = ctx.RequestAborted;                       // fires when the client disconnects ||| client bağlantıyı kesince tetiklenir
    using var msg = new HttpRequestMessage(HttpMethod.Post, "v1/chat")
    {
        Content = JsonContent.Create(req with { Stream = true }),
    };
    using var upstream = await llm.SendAsync(msg, HttpCompletionOption.ResponseHeadersRead, ct);

    ctx.Response.ContentType = "text/event-stream";
    ctx.Features.Get<IHttpResponseBodyFeature>()?.DisableBuffering();
    await using var body = await upstream.Content.ReadAsStreamAsync(ct);
    await body.CopyToAsync(ctx.Response.Body, ct);     // pass through; cancelled with the client ||| aktar; client ile birlikte iptal olur
});`,
            derived: [
              { title: T('Answer of 40 tokens (25 ms each)', '40 token\'lık cevap (her biri 25 ms)'), broken: bad(T('First token after ~1,000 ms', 'İlk token ~1.000 ms sonra')), fixed: good(T('First token after ~25 ms', 'İlk token ~25 ms sonra')) },
              { title: T('User closes the tab after 200 ms', 'Kullanıcı 200 ms sonra sekmeyi kapatıyor'), broken: bad(T('All 40 tokens generated and billed', '40 token\'ın hepsi üretilip faturalandı')), fixed: good(T('RequestAborted cancels the upstream call after ~8 tokens', 'RequestAborted upstream çağrısını ~8 token sonra iptal ediyor')) },
            ],
          },
          react: {
            file: 'components/ChatAnswer.tsx',
            lang: 'tsx',
            broken: `
function ChatAnswer({ question }: { question: string }) {
  const [text, setText] = useState('');
  useEffect(() => {
    (async () => {
      const res = await fetch('/api/chat', { method: 'POST', body: JSON.stringify({ question }) });
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        setText((t) => t + value);   // keeps going after the user navigated away ||| kullanıcı sayfadan çıktıktan sonra da devam ediyor
      }
    })();
  }, [question]);
  return <p>{text}</p>;
}`,
            fixed: `
function ChatAnswer({ question }: { question: string }) {
  const [text, setText] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      const res = await fetch('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ question }),
        signal: controller.signal,          // aborts the request and the body stream ||| isteği ve body stream'ini iptal eder
      });
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        setText((t) => t + value);
      }
    })().catch((e) => { if (e.name !== 'AbortError') reportError(e); });
    return () => controller.abort();         // unmount / new question → stop ||| unmount / yeni soru → dur
  }, [question]);
  return <p>{text}</p>;
}`,
            derived: [
              { title: T('User navigates away 200 ms into the answer', 'Kullanıcı cevabın 200. ms\'sinde sayfadan çıkıyor'), broken: bad(T('~32 state updates after unmount; the request runs to the end (40 tokens)', 'Unmount sonrası ~32 state güncellemesi; istek sonuna kadar çalışıyor (40 token)')), fixed: good(T('0 updates after unmount; request aborted at ~8 tokens', 'Unmount sonrası 0 güncelleme; istek ~8 token\'da iptal edildi')) },
            ],
          },
        },
        takeaways: [
          { title: T('Never await the body in a proxy', 'Proxy\'de body\'yi asla await etme'), text: T('<code>await upstream.text()</code> / <code>ReadAsStringAsync()</code> turns a stream into a long wait. Pass <code>response.body</code> through as-is.', '<code>await upstream.text()</code> / <code>ReadAsStringAsync()</code> stream\'i uzun bir beklemeye çevirir. <code>response.body</code>\'yi olduğu gibi aktar.') },
          { title: T('Cancellation end to end', 'Uçtan uca iptal'), text: T('Client unmount → <code>AbortController</code> → server sees the closed request (<code>req.signal</code>, <code>RequestAborted</code>) → cancels the LLM call. Every hop must forward it.', 'Client unmount → <code>AbortController</code> → sunucu kapanan isteği görür (<code>req.signal</code>, <code>RequestAborted</code>) → LLM çağrısını iptal eder. Her halka bunu iletmeli.') },
          { title: T('Buffers in between', 'Aradaki tamponlar'), text: T('Tokens arriving in one lump? Look for a buffering layer: nginx (<code>X-Accel-Buffering: no</code>), compression middleware, or a global interceptor.', 'Token\'lar tek parça mı geliyor? Biriktiren bir katman ara: nginx (<code>X-Accel-Buffering: no</code>), sıkıştırma middleware\'i ya da global bir interceptor.') },
        ],
      },
    ],
  });
})();
