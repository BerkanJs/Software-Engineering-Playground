/* Case 12: Load Shedding & Graceful Shutdown. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '12',
    title: T('Load Shedding & Graceful Shutdown', 'Load Shedding & Graceful Shutdown'),
    summary: T(
      'When the problem is you: more work than you can handle, or a deploy that has to stop the process. Accepting everything and exiting abruptly both turn normal days into outages.',
      'Sorun sende olduğunda: kaldırabileceğinden fazla iş ya da process\'i durdurması gereken bir deploy. Her şeyi kabul etmek de aniden çıkmak da sıradan günleri kesintiye çevirir.',
    ),
    rule: T(
      'Know your capacity from a load test. Queue the work above it or reject it at once with <code>503</code> + <code>Retry-After</code>; every queue is bounded. On <code>SIGTERM</code>: stop the traffic, finish the work in hand, close connections, exit. Liveness never checks dependencies.',
      'Kapasiteni yük testiyle bil. Onu aşan işi kuyruğa al ya da hemen <code>503</code> + <code>Retry-After</code> ile reddet; her kuyruk sınırlı olsun. <code>SIGTERM</code>\'de: trafiği kes, eldeki işi bitir, bağlantıları kapat, çık. Liveness asla bağımlılık kontrol etmez.',
    ),

    topics: [
      {
        id: 'load-shedding',
        title: T('Load shedding', 'Load shedding'),
        problem: T(
          'Capacity is ~1,000 requests/s and 1,200 arrive. Accepting all of them builds a queue that grows by 200 every second; soon every answer arrives after the client gave up. The server is at 100% and nobody gets a useful response.',
          'Kapasite saniyede ~1.000 istek ve 1.200 geliyor. Hepsini kabul etmek her saniye 200 büyüyen bir kuyruk oluşturuyor; kısa süre sonra her cevap client vazgeçtikten sonra geliyor. Sunucu %100\'de ve kimse işe yarar bir cevap almıyor.',
        ),
        stacks: {
          nest: {
            file: 'main.ts + load-shedding.ts',
            lang: 'typescript',
            broken: `
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Every request is accepted, however many are already waiting. ||| Kaç istek beklerse beklesin her istek kabul ediliyor.
  await app.listen(3000);
}`,
            fixed: `
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.use(loadShedding({ maxInFlight: 200, maxLoopDelayMs: 100, exempt: ['/health'] }));
  await app.listen(3000);
}

export function loadShedding(o: { maxInFlight: number; maxLoopDelayMs: number; exempt: string[] }) {
  let inFlight = 0;
  const loop = monitorEventLoopDelay({ resolution: 20 });
  loop.enable();
  setInterval(() => loop.reset(), 5_000).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    if (o.exempt.some((p) => req.path.startsWith(p))) return next();   // never shed health checks ||| health check'leri asla reddetme
    if (inFlight >= o.maxInFlight || loop.mean / 1e6 > o.maxLoopDelayMs) {
      res.setHeader('Retry-After', '2');
      return res.status(503).json({ error: 'overloaded' });
    }
    inFlight++;
    res.on('close', () => inFlight--);
    next();
  };
}`,
            derived: [
              { title: T('1,200 req/s against ~1,000 capacity for 60 s (client timeout 3 s)', '60 sn boyunca ~1.000 kapasiteye karşı saniyede 1.200 istek (client timeout 3 sn)'), broken: crash(T('Queue grows by 200/s; after ~15 s every answer arrives after the client gave up', 'Kuyruk saniyede 200 büyüyor; ~15 sn sonra her cevap client vazgeçtikten sonra geliyor'), T('goodput → ~0', 'goodput → ~0')), fixed: good(T('~1,000/s served at normal latency; ~200/s get <code>503</code> in ~1 ms and retry later', 'Saniyede ~1.000 istek normal gecikmeyle; ~200\'ü ~1 ms\'de <code>503</code> alıp sonra tekrar deniyor'), T('goodput ≈ capacity', 'goodput ≈ kapasite')) },
              { title: T('Liveness probe during the spike', 'Yük dalgası sırasında liveness probe'), broken: crash(T('Waits in the same queue → probe times out → pod restarted mid-spike', 'Aynı kuyrukta bekliyor → probe timeout → pod dalganın ortasında yeniden başlatılıyor')), fixed: good(T('Exempt: answered in milliseconds', 'Muaf: milisaniyeler içinde cevaplanıyor')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
var app = builder.Build();
// Kestrel accepts and queues everything; the thread pool and memory absorb the overload. ||| Kestrel her şeyi kabul edip sıraya koyuyor; aşırı yükü thread pool ve bellek emiyor.
app.MapControllers();
app.Run();`,
            fixed: `
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status503ServiceUnavailable;
    o.OnRejected = (ctx, _) =>
    {
        ctx.HttpContext.Response.Headers.RetryAfter = "2";
        return ValueTask.CompletedTask;
    };
    // One global concurrency limit for the service, no queue; health checks exempt. ||| Servis için tek global eşzamanlılık sınırı, kuyruk yok; health check'ler muaf.
    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
        ctx.Request.Path.StartsWithSegments("/health")
            ? RateLimitPartition.GetNoLimiter("health")
            : RateLimitPartition.GetConcurrencyLimiter("global",
                _ => new ConcurrencyLimiterOptions { PermitLimit = 200, QueueLimit = 0 }));
});

var app = builder.Build();
app.UseRateLimiter();
app.MapControllers();
app.Run();`,
            derived: [
              { title: T('1,200 req/s against ~1,000 capacity', '~1.000 kapasiteye karşı saniyede 1.200 istek'), broken: crash(T('Latency climbs for everyone; thread pool starvation, timeouts', 'Herkes için gecikme tırmanıyor; thread pool açlığı, timeout\'lar')), fixed: good(T('Extra requests get 503 + Retry-After at once; the rest stay fast', 'Fazla istekler anında 503 + Retry-After alıyor; geri kalanı hızlı kalıyor')) },
            ],
          },
          react: {
            file: 'hooks/useFeed.ts',
            lang: 'tsx',
            broken: `
export function useFeed() {
  return useQuery({
    queryKey: ['feed'],
    queryFn: getFeed,
    refetchInterval: 1_000,    // every second, overloaded or not ||| her saniye, sunucu dolu olsun olmasın
    retry: 10,
    retryDelay: 0,             // a 503 triggers 10 instant retries ||| bir 503, 10 anlık tekrar tetikliyor
  });
}`,
            fixed: `
export function useFeed() {
  return useQuery({
    queryKey: ['feed'],
    queryFn: getFeed,          // throws HttpError (with retryAfterMs) on 503 ||| 503'te HttpError (retryAfterMs ile) fırlatıyor
    refetchInterval: (q) => (q.state.status === 'error' ? false : 10_000),
    retry: (n, e) => e instanceof HttpError && e.status === 503 && n < 2,
    retryDelay: (n, e) => (e instanceof HttpError && e.retryAfterMs) || 2_000 * 2 ** n,
  });
}
// While the error is a 503: "It's busy, we'll try again in a few seconds." ||| Hata 503 iken: "Yoğunluk var, birkaç saniye içinde tekrar deneyeceğiz."`,
            derived: [
              { title: T('The API sheds load (503) while 10,000 tabs are open', '10.000 sekme açıkken API yük atıyor (503)'), broken: crash(T('~10 instant retries per tab: ~100,000 extra requests during the overload', 'Sekme başına ~10 anlık tekrar: aşırı yük sırasında ~100.000 ek istek')), fixed: good(T('Each tab waits <code>Retry-After</code>, at most 2 retries, polling pauses', 'Her sekme <code>Retry-After</code> kadar bekliyor, en fazla 2 tekrar, polling duruyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Rejecting beats queueing', 'Reddetmek sıraya almaktan iyidir'), text: T('A fast 503 for the extra 20% keeps the other 80% fast. Accepting everything makes everyone wait and can bring goodput to zero.', 'Fazla %20\'ye hızlı bir 503, kalan %80\'i hızlı tutar. Her şeyi kabul etmek herkesi bekletir ve goodput\'u sıfıra indirebilir.') },
          { title: T('Measure the limit', 'Sınırı ölç'), text: T('Set the in-flight limit a bit below the knee you found in a load test, not from a guess.', 'Eşzamanlı istek sınırını tahminle değil, yük testinde bulduğun dizin biraz altına koy.') },
          { title: T('Never shed health checks', 'Health check\'leri asla reddetme'), text: T('A probe stuck behind the overload gets the pod restarted exactly when it\'s needed most.', 'Aşırı yükün arkasında takılan bir probe, pod\'u tam da en çok ihtiyaç duyulduğu anda yeniden başlatır.') },
        ],
      },

      {
        id: 'queue-leveling',
        title: T('Queue-based load leveling', 'Kuyrukla yük dengeleme'),
        problem: T(
          'At 9:00, 50 users press "Export" on a report that takes 45 s to build. The work runs inside the HTTP request: the API\'s CPU is pinned, every other endpoint slows down, and the load balancer answers 504 at 30 s while the exports keep running.',
          'Saat 9:00\'da 50 kullanıcı, oluşturulması 45 sn süren bir raporda "Dışa aktar"a basıyor. İş HTTP isteğinin içinde çalışıyor: API\'nin CPU\'su tavan yapıyor, diğer bütün endpoint\'ler yavaşlıyor ve export\'lar çalışmaya devam ederken load balancer 30. saniyede 504 dönüyor.',
        ),
        stacks: {
          nest: {
            file: 'exports.controller.ts',
            lang: 'typescript',
            broken: `
@Post('exports')
async create(@Body() dto: ExportDto, @CurrentUser() user: User) {
  // 45 s of work inside the request. ||| İsteğin içinde 45 sn'lik iş.
  const file = await this.exports.buildCsv(user.id, dto);
  return { url: await this.storage.upload(file) };
}`,
            fixed: `
@Post('exports')
async create(@Body() dto: ExportDto, @CurrentUser() user: User, @Res({ passthrough: true }) res: Response) {
  // The queue is bounded too. ||| Kuyruk da sınırlı.
  if ((await this.queue.getWaitingCount()) > 1_000) {
    res.setHeader('Retry-After', '60');
    throw new ServiceUnavailableException('export queue full');
  }
  const job = await this.queue.add('csv', { userId: user.id, dto }, {
    jobId: \`export:\${user.id}:\${hash(dto)}\`,   // a double click doesn't queue it twice ||| çift tık iki kez kuyruğa koymuyor
    attempts: 3, backoff: { type: 'exponential', delay: 5_000 },
  });
  res.status(202);
  return { jobId: job.id, statusUrl: \`/exports/\${job.id}\` };
}

// exports.worker.ts (separate process) ||| exports.worker.ts (ayrı process)
new Worker('exports', (job) => buildAndUpload(job.data), { connection, concurrency: 2 });`,
            derived: [
              { title: T('50 users press "Export" at 9:00', '50 kullanıcı 9:00\'da "Dışa aktar"a basıyor'), broken: crash(T('50 heavy jobs inside the API; other endpoints slow down; LB returns 504 at 30 s while the work continues', 'API\'nin içinde 50 ağır iş; diğer endpoint\'ler yavaşlıyor; iş devam ederken LB 30. sn\'de 504 dönüyor')), fixed: good(T('50 × <code>202</code> in milliseconds; 2 workers process them; the API is unaffected', 'Milisaniyelerde 50 × <code>202</code>; 2 worker işliyor; API etkilenmiyor')) },
              { title: T('The same user double-clicks', 'Aynı kullanıcı çift tıklıyor'), broken: bad(T('Two exports built', 'İki export oluşturuluyor')), fixed: good(T('Same <code>jobId</code>: queued once', 'Aynı <code>jobId</code>: bir kez kuyruğa giriyor')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
app.MapPost("/exports", async (ExportRequest req, ExportBuilder builder, ClaimsPrincipal user) =>
{
    // 45 s of work inside the request. ||| İsteğin içinde 45 sn'lik iş.
    var url = await builder.BuildAndUploadAsync(user.GetId(), req);
    return Results.Ok(new { url });
});`,
            fixed: `
// A bounded in-process queue + a BackgroundService worker. ||| Sınırlı, process içi bir kuyruk + BackgroundService worker.
// (In-process jobs are lost on restart; use a durable queue for important work.) ||| (Process içi işler restart'ta kaybolur; önemli işler için kalıcı bir kuyruk kullan.)
builder.Services.AddSingleton(Channel.CreateBounded<ExportJob>(1_000));
builder.Services.AddHostedService<ExportWorker>();

app.MapPost("/exports", (ExportRequest req, Channel<ExportJob> queue, ClaimsPrincipal user) =>
{
    var job = new ExportJob(Guid.NewGuid(), user.GetId(), req);
    // TryWrite never waits: a full queue answers 503 at once. ||| TryWrite asla beklemez: dolu kuyruk anında 503 döner.
    return queue.Writer.TryWrite(job)
        ? Results.Accepted($"/exports/{job.Id}", new { job.Id })
        : Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
});`,
            derived: [
              { title: T('50 users press "Export" at 9:00', '50 kullanıcı 9:00\'da "Dışa aktar"a basıyor'), broken: crash(T('50 long requests tie up threads and CPU; 504s', '50 uzun istek thread\'leri ve CPU\'yu bağlıyor; 504\'ler')), fixed: good(T('50 × 202 Accepted; the worker processes them in order', '50 × 202 Accepted; worker sırayla işliyor')) },
            ],
          },
          react: {
            file: 'components/ExportButton.tsx',
            lang: 'tsx',
            broken: `
export function ExportButton({ filters }: { filters: Filters }) {
  const exportCsv = useMutation({
    // Holds a request open for 45 s behind a spinner; the LB cuts it at 30 s. ||| Bir isteği 45 sn spinner arkasında açık tutuyor; LB 30. sn'de kesiyor.
    mutationFn: () => api.post('/exports', filters).then((r) => (window.location.href = r.url)),
  });
  return <Button loading={exportCsv.isPending} onClick={() => exportCsv.mutate()}>Export</Button>;
}`,
            fixed: `
export function ExportButton({ filters }: { filters: Filters }) {
  const start = useMutation({ mutationFn: () => api.post('/exports', filters) });  // 202 { jobId } ||| 202 { jobId }
  const jobId = start.data?.jobId;

  const status = useQuery({
    queryKey: ['export', jobId],
    queryFn: () => api.get(\`/exports/\${jobId}\`),
    enabled: !!jobId,
    refetchInterval: (q) => (q.state.data?.state === 'done' ? false : 3_000),   // poll until done ||| bitene kadar yokla
  });

  if (status.data?.state === 'done') return <a href={status.data.url}>Download</a>;
  if (jobId) return <p>Preparing your export… we'll also email you the link.</p>;
  return <Button onClick={() => start.mutate()}>Export</Button>;
}`,
            derived: [
              { title: T('Export takes 45 s', 'Export 45 sn sürüyor'), broken: crash(T('Spinner, then a 504 at 30 s; users click again', 'Spinner, sonra 30. sn\'de 504; kullanıcılar tekrar tıklıyor')), fixed: good(T('"Preparing…" at once; a download link when the job is done', 'Hemen "Hazırlanıyor…"; iş bitince indirme linki')) },
            ],
          },
        },
        takeaways: [
          { title: T('Accept now, work later', 'Şimdi kabul et, sonra işle'), text: T('Work that doesn\'t need an immediate answer goes to a queue; <code>202</code> + a job id answers in milliseconds.', 'Anında cevap gerektirmeyen iş kuyruğa gider; <code>202</code> + iş numarası milisaniyelerde cevap verir.') },
          { title: T('Workers set the pace', 'Hızı worker belirler'), text: T('A fixed worker concurrency turns a wave of requests into a steady stream of work.', 'Sabit worker eşzamanlılığı bir istek dalgasını düzenli bir iş akışına çevirir.') },
          { title: T('Bound the queue', 'Kuyruğu sınırla'), text: T('A queue is a resource too: when it\'s full, <code>503</code> + <code>Retry-After</code>, and deduplicate with a job id.', 'Kuyruk da bir kaynaktır: dolunca <code>503</code> + <code>Retry-After</code>; iş numarasıyla tekrarları engelle.') },
        ],
      },

      {
        id: 'graceful-shutdown',
        title: T('Graceful shutdown', 'Graceful shutdown'),
        problem: T(
          'Every deploy sends <code>SIGTERM</code>. With no handler Node exits at once: 40 requests in progress are cut off with a 502 and an export job dies half-way. Started through <code>npm start</code>, the signal never even arrives, and the pod is killed with <code>SIGKILL</code> 30 s later.',
          'Her deploy <code>SIGTERM</code> gönderir. Handler yoksa Node anında çıkar: o an işlenen 40 istek 502 ile kesilir ve bir export job\'ı yarıda ölür. <code>npm start</code> ile başlatıldıysa sinyal hiç ulaşmaz ve pod 30 sn sonra <code>SIGKILL</code> ile öldürülür.',
        ),
        stacks: {
          nest: {
            file: 'main.ts + shutdown.service.ts',
            lang: 'typescript',
            broken: `
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // No shutdown hooks: Node exits the moment SIGTERM arrives. ||| Shutdown hook yok: SIGTERM geldiği an Node çıkıyor.
  await app.listen(3000);
}
// Dockerfile: CMD npm run start:prod   (npm doesn't forward SIGTERM to Node) ||| Dockerfile: CMD npm run start:prod   (npm SIGTERM'i Node'a iletmiyor)`,
            fixed: `
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();                     // listen for SIGTERM / SIGINT ||| SIGTERM / SIGINT'i dinle
  await app.listen(3000);
}

@Injectable()
export class ShutdownService implements BeforeApplicationShutdown, OnApplicationShutdown {
  constructor(private readonly ready: ReadinessState, private readonly worker: ExportsWorker, private readonly ds: DataSource) {}

  async beforeApplicationShutdown() {
    this.ready.markShuttingDown();               // /health/ready → 503
    await sleep(5_000);                          // let the LB take this pod out ||| LB'nin bu pod'u çıkarmasını bekle
  }                                              // then Nest closes the HTTP server and waits for in-flight requests ||| sonra Nest HTTP sunucusunu kapatıp eldeki istekleri bekler

  async onApplicationShutdown() {
    await this.worker.close();                   // finish the current job, take no new one ||| mevcut job'ı bitir, yenisini alma
    await this.ds.destroy();
  }
}
// Dockerfile: CMD ["node", "dist/main.js"]   (exec form: Node receives SIGTERM) ||| Dockerfile: CMD ["node", "dist/main.js"]   (exec formu: Node SIGTERM'i alıyor)`,
            derived: [
              { title: T('Rolling deploy with 40 requests in progress', '40 istek işlenirken rolling deploy'), broken: crash(T('40 requests cut off → 502; an export job dies half-way', '40 istek kesiliyor → 502; bir export job\'ı yarıda ölüyor')), fixed: good(T('LB stops sending, the 40 finish, the job completes, then exit', 'LB göndermeyi bırakıyor, 40 istek bitiyor, job tamamlanıyor, sonra çıkış'), T('0 errors per deploy', 'deploy başına 0 hata')) },
              { title: T('Container started with <code>npm run start:prod</code>', 'Container <code>npm run start:prod</code> ile başlatılmış'), broken: crash(T('SIGTERM never reaches Node → SIGKILL after 30 s, mid-request', 'SIGTERM Node\'a hiç ulaşmıyor → 30 sn sonra, istek ortasında SIGKILL')), fixed: good(T('Exec form: Node gets the signal at once', 'Exec formu: Node sinyali hemen alıyor')) },
            ],
          },
          dotnet: {
            file: 'ExportWorker.cs',
            lang: 'csharp',
            broken: `
public class ExportWorker(Channel<ExportJob> queue) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Ignores stoppingToken: shutdown waits for the timeout, then abandons the job mid-way. ||| stoppingToken'ı yok sayıyor: kapanış timeout'u bekliyor, sonra job'ı yarıda bırakıyor.
        await foreach (var job in queue.Reader.ReadAllAsync())
            await BuildExport(job);
    }
}`,
            fixed: `
// Shorter than Kubernetes' terminationGracePeriodSeconds (30 s) ||| Kubernetes'in terminationGracePeriodSeconds'ından (30 sn) kısa
builder.Services.Configure<HostOptions>(o => o.ShutdownTimeout = TimeSpan.FromSeconds(25));

public class ExportWorker(Channel<ExportJob> queue) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Stops taking new jobs as soon as shutdown starts... ||| Kapanış başladığı an yeni job almayı bırakıyor...
        await foreach (var job in queue.Reader.ReadAllAsync(stoppingToken))
        {
            // ...but lets the current one finish. ||| ...ama mevcut olanın bitmesine izin veriyor.
            await BuildExport(job, CancellationToken.None);
        }
    }
}`,
            derived: [
              { title: T('Deploy while an export is half done', 'Bir export yarıdayken deploy'), broken: crash(T('Host waits, then stops with the job half done; the user never gets the file', 'Host bekliyor, sonra job yarıdayken duruyor; kullanıcı dosyayı hiç almıyor')), fixed: good(T('No new jobs taken; the current one completes within 25 s', 'Yeni job alınmıyor; mevcut olan 25 sn içinde tamamlanıyor')) },
            ],
          },
          react: {
            file: 'Dockerfile (Next.js standalone)',
            lang: 'bash',
            broken: `
FROM node:22-alpine
WORKDIR /app
COPY .next/standalone ./
COPY .next/static ./.next/static
# npm (or a shell) is PID 1 and doesn't pass SIGTERM on: ||| npm (ya da bir shell) PID 1 ve SIGTERM'i iletmiyor:
# every deploy ends with SIGKILL after 30 s. ||| her deploy 30 sn sonra SIGKILL ile bitiyor.
CMD npm start`,
            fixed: `
FROM node:22-alpine
WORKDIR /app
COPY .next/standalone ./
COPY .next/static ./.next/static
# Exec form: node is PID 1 and receives SIGTERM directly. ||| Exec formu: node PID 1 ve SIGTERM'i doğrudan alıyor.
# Need your own cleanup? Set NEXT_MANUAL_SIG_HANDLE=true and handle the signal yourself. ||| Kendi temizliğin mi var? NEXT_MANUAL_SIG_HANDLE=true yap ve sinyali kendin yönet.
CMD ["node", "server.js"]`,
            derived: [
              { title: T('Rolling deploy', 'Rolling deploy'), broken: crash(T('Pod killed with SIGKILL after 30 s; every deploy is 30 s slower and cuts requests', 'Pod 30 sn sonra SIGKILL ile öldürülüyor; her deploy 30 sn daha yavaş ve istekleri kesiyor')), fixed: good(T('Node receives SIGTERM and exits cleanly', 'Node SIGTERM\'i alıyor ve temiz şekilde çıkıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Traffic first, work second, exit last', 'Önce trafik, sonra iş, en son çıkış'), text: T('Readiness off → wait for the LB → stop accepting → finish in-flight work → close connections → exit.', 'Readiness kapat → LB\'yi bekle → kabul etmeyi bırak → eldeki işi bitir → bağlantıları kapat → çık.') },
          { title: T('Make sure the signal arrives', 'Sinyalin ulaştığından emin ol'), text: T('Exec-form <code>CMD</code>, or an init process. <code>npm start</code> and shell forms swallow <code>SIGTERM</code>.', 'Exec formunda <code>CMD</code> ya da bir init process. <code>npm start</code> ve shell formu <code>SIGTERM</code>\'i yutar.') },
          { title: T('Stay inside the grace period', 'Grace period içinde kal'), text: T('A hard upper limit on shutdown, shorter than the orchestrator\'s (30 s by default).', 'Kapanışa, orchestrator\'ınkinden (varsayılan 30 sn) kısa kesin bir üst sınır koy.') },
        ],
      },

      {
        id: 'health-checks',
        title: T('Liveness vs readiness', 'Liveness vs readiness'),
        problem: T(
          'One <code>/health</code> endpoint checks the database and the recommendations service, and it\'s used for both probes. The database slows down for 10 seconds: every pod fails liveness and is restarted at once, and the reconnect storm turns a blip into minutes of outage.',
          'Tek bir <code>/health</code> endpoint\'i veritabanını ve öneri servisini kontrol ediyor ve iki probe için de kullanılıyor. Veritabanı 10 saniyeliğine yavaşlıyor: her pod liveness\'te başarısız olup aynı anda yeniden başlatılıyor ve yeniden bağlanma fırtınası kısa bir aksaklığı dakikalarca süren bir kesintiye çeviriyor.',
        ),
        stacks: {
          nest: {
            file: 'health.controller.ts',
            lang: 'typescript',
            broken: `
@Controller('health')
export class HealthController {
  constructor(private health: HealthCheckService, private db: TypeOrmHealthIndicator, private http: HttpHealthIndicator) {}

  // One endpoint for liveness AND readiness, checking every dependency. ||| Liveness VE readiness için tek endpoint, her bağımlılığı kontrol ediyor.
  @Get() @HealthCheck()
  check() {
    return this.health.check([
      () => this.db.pingCheck('db'),
      () => this.http.pingCheck('recommendations', RECS_URL),
    ]);
  }
}`,
            fixed: `
@Controller('health')
export class HealthController {
  constructor(private health: HealthCheckService, private db: TypeOrmHealthIndicator, private state: ReadinessState) {}

  // Liveness: is the process answering? No dependencies. ||| Liveness: process cevap veriyor mu? Bağımlılık yok.
  @Get('live')
  live() {
    return { status: 'ok' };
  }

  // Readiness: can I take traffic? Only what no request can do without. ||| Readiness: trafik alabilir miyim? Sadece hiçbir isteğin onsuz olamayacağı şeyler.
  @Get('ready') @HealthCheck()
  ready() {
    if (this.state.shuttingDown) throw new ServiceUnavailableException('shutting down');
    return this.health.check([() => this.db.pingCheck('db', { timeout: 1_000 })]);
  }
}`,
            derived: [
              { title: T('Database slow for 10 s', 'Veritabanı 10 sn yavaş'), broken: crash(T('Liveness fails on every pod → all restarted at once → reconnect storm, minutes of outage', 'Her pod\'da liveness başarısız → hepsi aynı anda yeniden başlatılıyor → yeniden bağlanma fırtınası, dakikalarca kesinti')), fixed: good(T('Liveness OK; readiness 503 → pods leave the LB for ~10 s, then return; no restarts', 'Liveness OK; readiness 503 → pod\'lar ~10 sn LB\'den çıkıp geri dönüyor; restart yok')) },
              { title: T('Recommendations service down', 'Öneri servisi çökük'), broken: crash(T('Every pod fails health → restarted / removed: the whole site is down', 'Her pod health\'te başarısız → yeniden başlatılıyor / çıkarılıyor: bütün site kapalı')), fixed: good(T('Not in any probe; only the recommendations section is missing', 'Hiçbir probe\'da yok; sadece öneriler bölümü eksik')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
builder.Services.AddHealthChecks()
    .AddNpgSql(connectionString)
    .AddUrlGroup(new Uri(recommendationsUrl), name: "recommendations");

// Both probes point here. ||| İki probe da buraya bakıyor.
app.MapHealthChecks("/health");`,
            fixed: `
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy(), tags: ["live"])
    .AddNpgSql(connectionString, name: "db", tags: ["ready"], timeout: TimeSpan.FromSeconds(1));
    // recommendations: not a probe; the page degrades without it ||| recommendations: probe değil; sayfa onsuz da çalışıyor

app.MapHealthChecks("/health/live", new() { Predicate = c => c.Tags.Contains("live") });
app.MapHealthChecks("/health/ready", new() { Predicate = c => c.Tags.Contains("ready") });`,
            derived: [
              { title: T('Database slow for 10 s', 'Veritabanı 10 sn yavaş'), broken: crash(T('All pods restarted together', 'Bütün pod\'lar birlikte yeniden başlatılıyor')), fixed: good(T('Pods marked not ready, then ready again; no restarts', 'Pod\'lar hazır değil, sonra tekrar hazır işaretleniyor; restart yok')) },
            ],
          },
          react: {
            file: 'app/api/(health)/… (Next.js)',
            lang: 'typescript',
            broken: `
// app/api/health/route.ts: used as the liveness probe ||| app/api/health/route.ts: liveness probe olarak kullanılıyor
export async function GET() {
  // A slow CMS now restarts the Next.js pods. ||| Yavaş bir CMS artık Next.js pod'larını yeniden başlatıyor.
  await Promise.all([cms.ping(), fetch(\`\${API_URL}/health\`)]);
  return Response.json({ ok: true });
}`,
            fixed: `
// app/api/live/route.ts: liveness, no dependencies ||| app/api/live/route.ts: liveness, bağımlılık yok
export function GET() {
  return Response.json({ ok: true });
}

// app/api/ready/route.ts: readiness ||| app/api/ready/route.ts: readiness
export function GET() {
  // No CMS check: ISR pages keep serving from the cache while the CMS is down. ||| CMS kontrolü yok: CMS çökükken ISR sayfaları cache'ten sunulmaya devam ediyor.
  if (isShuttingDown()) return Response.json({ ok: false }, { status: 503 });
  return Response.json({ ok: true });
}`,
            derived: [
              { title: T('CMS slow for a minute', 'CMS bir dakika yavaş'), broken: crash(T('Next.js pods restarted in a loop; the site is down', 'Next.js pod\'ları döngü halinde yeniden başlatılıyor; site kapalı')), fixed: good(T('Pods stay up; cached pages keep being served', 'Pod\'lar ayakta kalıyor; cache\'teki sayfalar sunulmaya devam ediyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Two questions, two endpoints', 'İki soru, iki endpoint'), text: T('Liveness: "restart me?" Readiness: "send me traffic?" A wrong answer to the first restarts pods that were fine.', 'Liveness: "beni yeniden başlat mı?" Readiness: "bana trafik gönder mi?" İlkine yanlış cevap, sağlam pod\'ları yeniden başlatır.') },
          { title: T('Liveness has no dependencies', 'Liveness\'in bağımlılığı yoktur'), text: T('A shared dependency in liveness restarts every pod at once when that dependency blips.', 'Liveness\'teki ortak bir bağımlılık, o bağımlılık aksadığında bütün pod\'ları aynı anda yeniden başlatır.') },
          { title: T('Readiness only for must-haves', 'Readiness sadece olmazsa olmazlar için'), text: T('Only the dependencies without which no request can succeed, with a short timeout; plus "am I shutting down?".', 'Sadece onsuz hiçbir isteğin başarılı olamayacağı bağımlılıklar, kısa bir timeout ile; artı "kapanıyor muyum?".') },
        ],
      },

      {
        id: 'big-o',
        title: T('Quadratic code that load tests uncover', 'Yük testinin ortaya çıkardığı karesel kod'),
        problem: T(
          'The order list attaches each order\'s user with <code>users.find(...)</code> inside <code>orders.map(...)</code>. With 100 rows in development nobody notices. With 10,000 × 10,000 in production that\'s ~50 million comparisons per request, blocking the event loop.',
          'Sipariş listesi her siparişin kullanıcısını <code>orders.map(...)</code> içinde <code>users.find(...)</code> ile ekliyor. Geliştirmede 100 satırla kimse fark etmiyor. Production\'da 10.000 × 10.000 ile istek başına ~50 milyon karşılaştırma oluyor ve event loop bloklanıyor.',
        ),
        stacks: {
          nest: {
            file: 'orders.service.ts',
            lang: 'typescript',
            broken: `
async listWithUsers(): Promise<OrderRow[]> {
  const [orders, users] = await Promise.all([this.orders.find(), this.users.find()]);
  // O(n × m): scans the whole user list for every order ||| O(n × m): her sipariş için bütün kullanıcı listesini tarıyor
  return orders.map((o) => ({ ...o, user: users.find((u) => u.id === o.userId) }));
}`,
            fixed: `
async listWithUsers(): Promise<OrderRow[]> {
  const [orders, users] = await Promise.all([this.orders.find(), this.users.find()]);
  // O(n + m): build the index once, then O(1) lookups ||| O(n + m): index'i bir kez kur, sonra O(1) arama
  const usersById = new Map(users.map((u) => [u.id, u]));
  return orders.map((o) => ({ ...o, user: usersById.get(o.userId) }));
}
// (Better still: let the database join, and paginate: Case 07, Case 01.) ||| (Daha da iyisi: join'i veritabanına yaptır ve sayfala: Case 07, Case 01.)`,
            derived: [
              { title: T('100 orders × 100 users (development data)', '100 sipariş × 100 kullanıcı (geliştirme verisi)'), broken: good(T('Fast: the bug is invisible here', 'Hızlı: hata burada görünmüyor')), fixed: good(T('Fast', 'Hızlı')) },
              { title: T('10,000 × 10,000, autocannon -c 50', '10.000 × 10.000, autocannon -c 50'), broken: crash(T('~50M comparisons per request; the event loop is blocked, req/s collapses', 'İstek başına ~50M karşılaştırma; event loop bloklanıyor, req/s çöküyor'), T('≈ 100+ ms CPU per request (estimate)', '≈ istek başına 100+ ms CPU (tahmin)')), fixed: good(T('~20k operations per request', 'İstek başına ~20k işlem'), T('≈ a few ms', '≈ birkaç ms')) },
            ],
          },
          dotnet: {
            file: 'OrderService.cs',
            lang: 'csharp',
            broken: `
public List<OrderRow> ListWithUsers(List<Order> orders, List<User> users) =>
    // O(n × m): First() scans the list for every order ||| O(n × m): First() her sipariş için listeyi tarıyor
    orders.Select(o => new OrderRow(o, users.First(u => u.Id == o.UserId))).ToList();`,
            fixed: `
public List<OrderRow> ListWithUsers(List<Order> orders, List<User> users)
{
    // O(n + m) ||| O(n + m)
    var usersById = users.ToDictionary(u => u.Id);
    return orders.Select(o => new OrderRow(o, usersById[o.UserId])).ToList();
}`,
            derived: [
              { title: T('10,000 × 10,000 under load', 'Yük altında 10.000 × 10.000'), broken: crash(T('~50M comparisons per request; CPU-bound, throughput collapses', 'İstek başına ~50M karşılaştırma; CPU\'ya bağlı, throughput çöküyor')), fixed: good(T('~20k operations per request', 'İstek başına ~20k işlem')) },
            ],
          },
          react: {
            file: 'components/OrdersTable.tsx',
            lang: 'tsx',
            broken: `
export function OrdersTable({ orders, users }: Props) {
  return (
    <Table>
      {orders.map((o) => (
        // O(n × m) on every render, including every keystroke in the filter box ||| Her render'da O(n × m), filtre kutusundaki her tuş dahil
        <Row key={o.id} order={o} user={users.find((u) => u.id === o.userId)} />
      ))}
    </Table>
  );
}`,
            fixed: `
export function OrdersTable({ orders, users }: Props) {
  // Built once per users change, not on every render ||| Her render'da değil, users değişince bir kez kuruluyor
  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  return (
    <Table>
      {orders.map((o) => <Row key={o.id} order={o} user={usersById.get(o.userId)} />)}
    </Table>
  );
}`,
            derived: [
              { title: T('5,000 orders × 5,000 users, typing in the filter', '5.000 sipariş × 5.000 kullanıcı, filtreye yazarken'), broken: crash(T('~12M comparisons per render: typing stutters (bad INP)', 'Render başına ~12M karşılaştırma: yazarken takılıyor (kötü INP)')), fixed: good(T('Map lookups: typing stays smooth', 'Map araması: yazmak akıcı kalıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('A search inside a loop is a smell', 'Döngü içinde arama bir kokudur'), text: T('<code>find</code>, <code>filter</code>, <code>includes</code>, <code>indexOf</code> inside <code>map</code>: build a <code>Map</code> / <code>Set</code> first.', '<code>map</code> içinde <code>find</code>, <code>filter</code>, <code>includes</code>, <code>indexOf</code>: önce bir <code>Map</code> / <code>Set</code> kur.') },
          { title: T('Test with production-sized data', 'Production boyutunda veriyle test et'), text: T('Quadratic code is fast on 100 rows. Only realistic volumes in a load test show it.', 'Karesel kod 100 satırda hızlıdır. Onu sadece yük testindeki gerçekçi hacimler gösterir.') },
          { title: T('In Node it blocks everyone', 'Node\'da herkesi bloklar'), text: T('CPU work in a request handler stalls every other request (Case 04); in React it stalls typing (Case 09).', 'Request handler\'daki CPU işi diğer bütün istekleri durdurur (Case 04); React\'te yazmayı durdurur (Case 09).') },
        ],
      },
    ],
  });
})();
