/* Case 02: Error Handling & Type Safety. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  const S = {
    ok: T('Delete succeeds', 'Silme başarılı'),
    forbidden: T('User may not delete this post (403)', 'Kullanıcının silme yetkisi yok (403)'),
    notFound: T('Post was already deleted (404)', 'Post zaten silinmiş (404)'),
    timeout: T('Database timed out', 'Veritabanı zaman aşımına uğradı'),
  };
  const swallowed = bad(T('200 <code>{ ok: false }</code>. Log: <em>empty</em>', '200 <code>{ ok: false }</code>. Log: <em>boş</em>'));

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '02',
    title: T('Error Handling & Type Safety', 'Hata Yönetimi & Tip Güvenliği'),
    summary: T(
      'Case 01 kept bad data out. This case is about what happens when something goes wrong <em>inside</em>: swallowed errors, promises nobody awaits, crashes that take the whole screen with them, and the ways we lie to the type checker.',
      'Case 01 kötü veriyi dışarıda tuttu. Bu case içeride bir şey <em>ters gittiğinde</em> ne olduğuyla ilgili: yutulan hatalar, kimsenin beklemediği promise\'ler, bütün ekranı götüren çökmeler ve type checker\'a söylediğimiz yalanlar.',
    ),
    rule: T(
      'Separate <em>expected</em> errors (return them, show them) from <em>unexpected</em> ones (fail loudly, log them). A <code>catch</code> may translate, enrich and rethrow, fall back with a reason, or ignore with a comment. Anything else hides a bug.',
      '<em>Beklenen</em> hataları (döndür, göster) <em>beklenmeyenlerden</em> (yüksek sesle patlasın, loglansın) ayır. Bir <code>catch</code> çevirebilir, zenginleştirip tekrar fırlatabilir, gerekçeyle fallback yapabilir ya da yorumla yok sayabilir. Gerisi bug saklar.',
    ),

    topics: [
      {
        id: 'swallowed',
        title: T('Swallowed errors', 'Yutulan hatalar'),
        problem: T(
          'A bare <code>catch {}</code> turns different failures into one useless "failed". The user can\'t tell "no permission" from "already gone", and when the bug report arrives there is nothing in the logs.',
          'Boş bir <code>catch {}</code> farklı hataları tek bir işe yaramaz "başarısız"a çevirir. Kullanıcı "yetkin yok" ile "zaten silinmiş"i ayırt edemez; bug raporu geldiğinde log\'da hiçbir şey yoktur.',
        ),
        stacks: {
          nest: {
            file: 'posts.service.ts',
            lang: 'typescript',
            broken: `
async remove(postId: string, user: User) {
  try {
    await this.repo.delete(postId, user);
    return { ok: true };
  } catch {
    // 403? 404? timeout? a bug? All the same, and nothing is logged. ||| 403 mü? 404 mü? timeout mu? bug mı? Hepsi aynı ve hiçbir şey loglanmıyor.
    return { ok: false };
  }
}`,
            fixed: `
async remove(postId: string, user: User): Promise<void> {
  try {
    await this.repo.delete(postId, user);
  } catch (error) {
    // Translate expected errors into meaningful HTTP results... ||| Beklenen hataları anlamlı HTTP sonuçlarına çevir...
    if (error instanceof NotFoundError) throw new NotFoundException();
    if (error instanceof ForbiddenError) throw new ForbiddenException();
    // ...and enrich + rethrow everything else. The global exception ||| ...geri kalan her şeyi zenginleştirip tekrar fırlat. Global exception
    // filter logs it with the original cause attached. ||| filter onu orijinal sebebiyle birlikte loglar.
    throw new InternalServerErrorException('Deleting post failed', { cause: error });
  }
}`,
            derived: [
              { title: S.ok, broken: good('200 <code>{ ok: true }</code>'), fixed: good('204 No Content') },
              { title: S.forbidden, broken: swallowed, fixed: good('403 Forbidden') },
              { title: S.notFound, broken: swallowed, fixed: good('404 Not Found') },
              { title: S.timeout, broken: swallowed, fixed: good(T('500 with a generic message. Log: <code>Deleting post failed ← cause: TimeoutError</code>', '500, genel mesaj. Log: <code>Deleting post failed ← cause: TimeoutError</code>')) },
            ],
          },
          dotnet: {
            file: 'PostEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapDelete("/posts/{id}", async (string id, PostRepository repo) =>
{
    try
    {
        await repo.DeleteAsync(id);
        return Results.Ok(new { ok = true });
    }
    catch (Exception)
    {
        // Every failure becomes the same 200, and the exception is gone. ||| Her hata aynı 200'e dönüşüyor ve exception kayboluyor.
        return Results.Ok(new { ok = false });
    }
});`,
            fixed: `
builder.Services.AddProblemDetails();   // RFC 9457 error bodies ||| RFC 9457 hata gövdeleri
app.UseExceptionHandler();              // logs unhandled exceptions, returns 500 + traceId ||| yakalanmayanları loglar, 500 + traceId döner

group.MapDelete("/posts/{id}", async (string id, PostRepository repo) =>
{
    try
    {
        await repo.DeleteAsync(id);
        return Results.NoContent();
    }
    // Catch only what you can meaningfully translate. ||| Sadece anlamlı şekilde çevirebileceğini yakala.
    catch (NotFoundException) { return Results.NotFound(); }
    catch (ForbiddenException) { return Results.Forbid(); }
    // Everything else bubbles up to UseExceptionHandler. ||| Geri kalan her şey UseExceptionHandler'a çıkar.
});`,
            derived: [
              { title: S.ok, broken: good('200 <code>{ ok: true }</code>'), fixed: good('204 No Content') },
              { title: S.forbidden, broken: swallowed, fixed: good('403 Forbidden') },
              { title: S.notFound, broken: swallowed, fixed: good('404 Not Found') },
              { title: S.timeout, broken: swallowed, fixed: good(T('500 ProblemDetails with traceId; exception logged', '500 ProblemDetails + traceId; exception loglandı')) },
            ],
          },
          react: {
            file: 'components/DeletePostButton.tsx',
            lang: 'tsx',
            broken: `
function DeletePostButton({ postId }: { postId: string }) {
  const remove = useDeletePost();
  return (
    <button
      disabled={remove.isPending}
      // The rejection is swallowed and the error is never rendered. ||| Reddedilen promise yutuluyor ve hata hiç gösterilmiyor.
      onClick={() => void remove.mutateAsync(postId).catch(() => undefined)}
    >
      Delete
    </button>
  );
}`,
            fixed: `
function DeletePostButton({ postId }: { postId: string }) {
  const remove = useDeletePost({
    onError: (error) => reportError(error), // the cause goes to monitoring ||| sebep monitoring'e gider
  });
  return (
    <>
      <button disabled={remove.isPending} onClick={() => remove.mutate(postId)}>Delete</button>
      {remove.error && <p role="alert">{messageFor(remove.error)}</p>}
    </>
  );
}

// Narrow for the user, not for the log. ||| Bilgiyi kullanıcı için daralt, log için değil.
function messageFor(error: ApiError) {
  switch (error.status) {
    case 403: return "You don't have permission to delete this post.";
    case 404: return 'This post was already deleted.';
    default:  return 'Something went wrong. We have been notified.';
  }
}`,
            derived: [
              { title: S.ok, broken: good(T('Post removed from the list', 'Post listeden kalktı')), fixed: good(T('Post removed from the list', 'Post listeden kalktı')) },
              { title: S.forbidden, broken: bad(T('Spinner stops. No message, nothing reported.', 'Spinner duruyor. Mesaj yok, raporlanan bir şey yok.')), fixed: good(T('Shows "You don\'t have permission…"', '"Yetkin yok…" mesajı gösteriliyor')) },
              { title: S.notFound, broken: bad(T('Spinner stops. No message.', 'Spinner duruyor. Mesaj yok.')), fixed: good(T('Shows "This post was already deleted."', '"Bu post zaten silinmiş." gösteriliyor')) },
              { title: S.timeout, broken: bad(T('Spinner stops. No message.', 'Spinner duruyor. Mesaj yok.')), fixed: good(T('Generic message + error reported to monitoring', 'Genel mesaj + hata monitoring\'e raporlandı')) },
            ],
          },
        },
        takeaways: [
          { title: T('Four legitimate catches', 'Dört meşru catch'), text: T('Translate, enrich and rethrow (<code>{ cause }</code>), fall back with a written reason, or ignore with a comment explaining why it is harmless.', 'Çevir, zenginleştirip tekrar fırlat (<code>{ cause }</code>), gerekçesi yazılı fallback yap ya da neden zararsız olduğunu açıklayan bir yorumla yok say.') },
          { title: T('Narrow only toward the user', 'Sadece kullanıcıya doğru daralt'), text: T('The user needs "you don\'t have permission". The log needs <code>ForbiddenError: user u_42 lacks posts:delete</code>.', 'Kullanıcıya "yetkin yok" yeter. Log\'a ise <code>ForbiddenError: user u_42 lacks posts:delete</code> lazım.') },
          { title: T('Framework support', 'Framework desteği'), text: T('Nest: <code>HttpException</code>s + a global exception filter. .NET: <code>AddProblemDetails()</code> + <code>UseExceptionHandler()</code>. Both only help if unexpected exceptions reach them.', 'Nest: <code>HttpException</code>\'lar + global exception filter. .NET: <code>AddProblemDetails()</code> + <code>UseExceptionHandler()</code>. İkisi de ancak beklenmeyen hatalar onlara ulaşırsa işe yarar.') },
        ],
      },

      {
        id: 'floating',
        title: T('Floating promises', 'Unutulan promise\'ler'),
        problem: T(
          'A promise nobody awaits has nowhere to send its error. The same mistake has three different outcomes: Node kills the process, .NET silently drops the exception, the browser logs it to a console nobody reads.',
          'Kimsenin beklemediği bir promise\'in hatasını gönderecek yeri yoktur. Aynı hatanın üç farklı sonucu var: Node süreci öldürür, .NET exception\'ı sessizce düşürür, tarayıcı kimsenin okumadığı console\'a yazar.',
        ),
        stacks: {
          nest: {
            file: 'orders.controller.ts',
            lang: 'typescript',
            broken: `
@Post('orders')
async create(@Body() dto: CreateOrderDto) {
  const order = await this.orders.create(dto);
  this.audit.record(order);   // not awaited, no .catch() ||| await yok, .catch() yok
  return order;
}`,
            fixed: `
@Post('orders')
async create(@Body() dto: CreateOrderDto) {
  const order = await this.orders.create(dto);

  // Deliberately fire-and-forget, with a home for the error. ||| Bilinçli fire-and-forget, hatanın gideceği bir yerle.
  // (If the audit entry is part of the operation: await it.) ||| (Audit kaydı işlemin parçasıysa: await et.)
  void this.audit.record(order).catch((err) =>
    this.logger.warn({ err, orderId: order.id }, 'audit record failed'),
  );
  return order;
}

// eslint: "@typescript-eslint/no-floating-promises": "error"`,
            derived: [
              { title: T('Audit service is up', 'Audit servisi çalışıyor'), broken: good('201 Created'), fixed: good('201 Created') },
              { title: T('Audit service throws', 'Audit servisi hata fırlatıyor'), broken: crash(T('201 sent, then an <strong>unhandled rejection</strong>. Node 15+ terminates the process: every in-flight request dies.', '201 gönderildi, sonra <strong>unhandled rejection</strong>. Node 15+ süreci sonlandırır: o an işlenen bütün istekler ölür.')), fixed: good(T('201 Created. Log: <code>audit record failed</code>', '201 Created. Log: <code>audit record failed</code>')) },
            ],
          },
          dotnet: {
            file: 'OrderEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapPost("/orders", async (CreateOrder cmd, OrderService orders, AuditService audit) =>
{
    var order = await orders.CreateAsync(cmd);
    _ = audit.RecordAsync(order);   // discarded task ||| atılan (discard) task
    return Results.Created($"/orders/{order.Id}", order);
});`,
            fixed: `
// Hand it to a background worker that owns the errors. ||| Hataları sahiplenen bir arka plan worker'ına ver.
group.MapPost("/orders", async (CreateOrder cmd, OrderService orders,
                                Channel<AuditEntry> auditQueue) =>
{
    var order = await orders.CreateAsync(cmd);
    await auditQueue.Writer.WriteAsync(AuditEntry.For(order));
    return Results.Created($"/orders/{order.Id}", order);
});
// A BackgroundService reads the channel, retries and logs failures. ||| Bir BackgroundService channel'ı okur, tekrar dener, hataları loglar.
// Note: scoped services (DbContext) are disposed after the response, ||| Not: scoped servisler (DbContext) cevaptan sonra dispose edilir,
// so a discarded task that uses them can fail at random. ||| onları kullanan atılmış bir task rastgele patlayabilir.`,
            derived: [
              { title: T('Audit service is up', 'Audit servisi çalışıyor'), broken: good('201 Created'), fixed: good('201 Created') },
              { title: T('Audit service throws', 'Audit servisi hata fırlatıyor'), broken: bad(T('201 Created. The exception is <strong>silently lost</strong>; the process keeps running, the audit entry is missing.', '201 Created. Exception <strong>sessizce kayboluyor</strong>; süreç çalışmaya devam ediyor, audit kaydı eksik.')), fixed: good(T('201 Created. The worker logs and retries.', '201 Created. Worker loglar ve tekrar dener.')) },
            ],
          },
          react: {
            file: 'components/SaveButton.tsx',
            lang: 'tsx',
            broken: `
function SaveButton({ draft }: { draft: Draft }) {
  // save() returns a promise; nobody awaits or catches it. ||| save() bir promise döner; kimse beklemiyor, kimse yakalamıyor.
  return <button onClick={() => save(draft)}>Save</button>;
}`,
            fixed: `
function SaveButton({ draft }: { draft: Draft }) {
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setError(null);
    try {
      await save(draft);
      toast.success('Saved');
    } catch (err) {
      reportError(err);
      setError('Could not save. Your changes are still here, try again.');
    }
  }

  return (
    <>
      <button onClick={() => void onClick()}>Save</button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}`,
            derived: [
              { title: T('Save succeeds', 'Kaydetme başarılı'), broken: good(T('Saved', 'Kaydedildi')), fixed: good(T('Toast: Saved', 'Toast: Kaydedildi')) },
              { title: T('Save fails (500)', 'Kaydetme başarısız (500)'), broken: bad(T('User sees nothing and thinks it was saved. Only <code>unhandledrejection</code> in the console.', 'Kullanıcı hiçbir şey görmüyor, kaydedildi sanıyor. Sadece console\'da <code>unhandledrejection</code>.')), fixed: good(T('Shows "Could not save. Your changes are still here…"', '"Kaydedilemedi. Değişikliklerin duruyor…" gösteriliyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Same bug, three outcomes', 'Aynı bug, üç sonuç'), text: T('Node ≥ 15 treats an unhandled rejection as fatal. .NET ignores a discarded task\'s exception. The browser just logs it. None of them tell the user.', 'Node ≥ 15 unhandled rejection\'ı ölümcül sayar. .NET atılmış task\'ın exception\'ını yok sayar. Tarayıcı sadece loglar. Hiçbiri kullanıcıya söylemez.') },
          { title: T('Make it a lint error', 'Lint hatası yap'), text: T('<code>@typescript-eslint/no-floating-promises</code> catches these at review time. <code>void promise</code> says "deliberately not awaited" and still needs a <code>.catch</code>.', '<code>@typescript-eslint/no-floating-promises</code> bunları review\'da yakalar. <code>void promise</code> "bilinçli olarak beklemiyorum" der, yine de <code>.catch</code> ister.') },
          { title: T('Fire-and-forget needs an owner', 'Fire-and-forget\'in bir sahibi olmalı'), text: T('Work that outlives the request needs a queue with retries (BullMQ, a .NET <code>Channel</code> + <code>BackgroundService</code>).', 'İstekten uzun yaşayan iş, retry\'lı bir kuyruk ister (BullMQ, .NET\'te <code>Channel</code> + <code>BackgroundService</code>).') },
        ],
      },

      {
        id: 'last-line',
        title: T('The last line of defense', 'Son savunma hattı'),
        problem: T(
          'Some errors will always be unexpected. On the server: does the raw error (SQL, hostnames, user names) reach the client? In React: does one broken component unmount the whole app and leave a blank page?',
          'Bazı hatalar her zaman beklenmedik olacak. Sunucuda: ham hata (SQL, host adları, kullanıcı adları) client\'a ulaşıyor mu? React\'te: tek bir bozuk component bütün uygulamayı unmount edip beyaz sayfa mı bırakıyor?',
        ),
        stacks: {
          nest: {
            file: 'all-exceptions.filter.ts',
            lang: 'typescript',
            broken: `
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    // "Helpful" for debugging: the client gets the raw message and stack. ||| Debug için "faydalı": client ham mesajı ve stack'i alıyor.
    res.status(exception.status ?? 500).json({
      error: exception.message,
      stack: exception.stack,
    });
  }
}`,
            fixed: `
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    // Expected HTTP errors pass through as designed. ||| Beklenen HTTP hataları tasarlandığı gibi geçer.
    if (exception instanceof HttpException) {
      return res.status(exception.getStatus()).json(exception.getResponse());
    }

    // Unexpected: full detail to the log, a reference to the client. ||| Beklenmeyen: tüm detay log'a, client'a sadece bir referans.
    const traceId = randomUUID();
    this.logger.error({ traceId, err: exception }, 'Unhandled exception');
    res.status(500).json({ statusCode: 500, message: 'Internal server error', traceId });
  }
}`,
            derived: [
              { title: T('Expected: 404 Not Found', 'Beklenen: 404 Not Found'), broken: good('404 <code>Post not found</code>'), fixed: good('404 <code>Post not found</code>') },
              { title: T('Database refuses the connection', 'Veritabanı bağlantıyı reddediyor'), broken: bad(T('500 to the client: <code>password authentication failed for user "app_admin" (host db-prod-1.internal)</code> + stack trace', 'Client\'a 500: <code>password authentication failed for user "app_admin" (host db-prod-1.internal)</code> + stack trace')), fixed: good(T('500 <code>{ message: "Internal server error", traceId }</code>; full error in the log', '500 <code>{ message: "Internal server error", traceId }</code>; tüm hata log\'da')) },
              { title: T('Unique constraint violation', 'Unique constraint ihlali'), broken: bad(T('500 with the SQL error and the user\'s email in the body', 'Body\'de SQL hatası ve kullanıcının e-postası ile 500')), fixed: good(T('500 with traceId (better: catch it and return 409)', 'traceId ile 500 (daha iyisi: yakala ve 409 dön)')) },
            ],
          },
          dotnet: {
            file: 'Program.cs',
            lang: 'csharp',
            broken: `
var app = builder.Build();

// Left on "temporarily" in production: returns the exception ||| Production'da "geçici olarak" açık bırakılmış: exception mesajını,
// message, stack trace, headers and route values. ||| stack trace'i, header'ları ve route değerlerini döner.
app.UseDeveloperExceptionPage();`,
            fixed: `
builder.Services.AddProblemDetails(o =>
    o.CustomizeProblemDetails = ctx =>
        ctx.ProblemDetails.Extensions["traceId"] =
            Activity.Current?.Id ?? ctx.HttpContext.TraceIdentifier);

var app = builder.Build();

if (app.Environment.IsDevelopment())
    app.UseDeveloperExceptionPage();
else
    app.UseExceptionHandler();   // logs the exception, returns a generic 500 ||| exception'ı loglar, genel bir 500 döner

app.UseStatusCodePages();        // ProblemDetails for 4xx without a body too ||| gövdesiz 4xx'ler için de ProblemDetails`,
            derived: [
              { title: T('Expected: 404 Not Found', 'Beklenen: 404 Not Found'), broken: good('404'), fixed: good('404 ProblemDetails') },
              { title: T('Database refuses the connection', 'Veritabanı bağlantıyı reddediyor'), broken: bad(T('500 page with the message, stack trace and request headers', 'Mesaj, stack trace ve request header\'larıyla 500 sayfası')), fixed: good(T('500 ProblemDetails <code>{ title, status, traceId }</code>; exception in the log', '500 ProblemDetails <code>{ title, status, traceId }</code>; exception log\'da')) },
              { title: T('Unique constraint violation', 'Unique constraint ihlali'), broken: bad(T('500 with the SQL error in the body', 'Body\'de SQL hatasıyla 500')), fixed: good(T('500 ProblemDetails with traceId (better: return 409)', 'traceId ile 500 ProblemDetails (daha iyisi: 409 dön)')) },
            ],
          },
          react: {
            file: 'app/(panel)/error.tsx',
            lang: 'tsx',
            broken: `
// app/(panel)/layout.tsx: no error.tsx anywhere in the tree. ||| app/(panel)/layout.tsx: ağacın hiçbir yerinde error.tsx yok.
export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <div className="panel">
      <Sidebar />
      <main>{children}</main>
    </div>
  );
}
// One component throws during render → React unmounts the whole tree. ||| Bir component render'da patlarsa → React bütün ağacı unmount eder.`,
            fixed: `
// app/(panel)/error.tsx: a boundary for the content area only. ||| app/(panel)/error.tsx: sadece içerik alanı için bir boundary.
'use client';

export default function PanelError({ error, reset }: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => reportError(error), [error]);
  return (
    <div role="alert">
      <h2>This section failed to load.</h2>
      <p>The rest of the panel still works. Reference: {error.digest}</p>
      <button onClick={reset}>Try again</button>
    </div>
  );
}
// Plus app/global-error.tsx for errors in the root layout. ||| Root layout'taki hatalar için ayrıca app/global-error.tsx.`,
            derived: [
              { title: T('Everything renders', 'Her şey çiziliyor'), broken: good(T('Sidebar + editor', 'Sidebar + editör')), fixed: good(T('Sidebar + editor', 'Sidebar + editör')) },
              { title: T('The editor throws (author is null)', 'Editör patlıyor (author null)'), broken: crash(T('Whole tree unmounted: <strong>blank page</strong>, unsaved form state lost', 'Bütün ağaç unmount oldu: <strong>beyaz sayfa</strong>, kaydedilmemiş form verisi kayboldu')), fixed: good(T('Content area shows "This section failed to load" + Try again; sidebar keeps working', 'İçerik alanında "Bu bölüm yüklenemedi" + Tekrar dene; sidebar çalışmaya devam ediyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Two audiences', 'İki kitle'), text: T('The client gets a stable, generic shape and a reference. The log gets everything under the same reference. Leaking SQL, hostnames or emails is an information-disclosure bug.', 'Client sabit, genel bir yapı ve bir referans alır. Log aynı referans altında her şeyi alır. SQL, host adı ya da e-posta sızdırmak bir bilgi ifşası bug\'ıdır.') },
          { title: T('Boundaries are insurance', 'Boundary bir sigortadır'), text: T('"My component never throws" is an assumption. An <code>error.tsx</code> per segment and a <code>global-error.tsx</code> work on the day it turns out wrong.', '"Benim component\'im patlamaz" bir varsayımdır. Segment başına bir <code>error.tsx</code> ve bir <code>global-error.tsx</code>, varsayımın yanlış çıktığı gün devreye girer.') },
          { title: T('Prefer a better status', 'Daha doğru bir status seç'), text: T('A unique-constraint violation is usually an <em>expected</em> error: catch it where it happens and return 409.', 'Unique constraint ihlali genelde <em>beklenen</em> bir hatadır: olduğu yerde yakala ve 409 dön.') },
        ],
      },

      {
        id: 'type-lies',
        title: T('Lying to the type checker', 'Type checker\'a yalan söylemek'),
        problem: T(
          '<code>as</code>, <code>!</code>, <code>any</code> and <code>@ts-ignore</code> each tell TypeScript to stop checking. A classic: looking up an external key with <code>in</code>. <code>\'constructor\' in {}</code> is <code>true</code>, because objects inherit from <code>Object.prototype</code>.',
          '<code>as</code>, <code>!</code>, <code>any</code> ve <code>@ts-ignore</code> TypeScript\'e "kontrol etme" der. Klasik örnek: dışarıdan gelen bir key\'i <code>in</code> ile aramak. <code>\'constructor\' in {}</code> <code>true</code> döner, çünkü nesneler <code>Object.prototype</code>\'tan miras alır.',
        ),
        stacks: {
          nest: {
            file: 'validation-error.mapper.ts',
            lang: 'typescript',
            broken: `
const FIELD_LABEL: Record<string, string> = { title: 'Title', body: 'Content' };

// \`field\` comes from another service's error payload. ||| \`field\` başka bir servisin hata payload'ından geliyor.
export function labelFor(field: string): string {
  return field in FIELD_LABEL ? (FIELD_LABEL[field] as string) : field;
}`,
            fixed: `
const FIELD_LABEL = new Map<string, string>([['title', 'Title'], ['body', 'Content']]);

// No prototype, no cast: the type is string | undefined and we handle it. ||| Prototype yok, cast yok: tip string | undefined ve onu ele alıyoruz.
export function labelFor(field: string): string {
  return FIELD_LABEL.get(field) ?? field;
}
// With a plain object: Object.hasOwn(FIELD_LABEL, field) instead of \`in\`. ||| Düz nesneyle: \`in\` yerine Object.hasOwn(FIELD_LABEL, field).`,
            derived: [
              { title: 'field = <code>"title"</code>', broken: good('<code>"Title"</code>'), fixed: good('<code>"Title"</code>') },
              { title: 'field = <code>"slug"</code>', broken: good('<code>"slug"</code>'), fixed: good('<code>"slug"</code>') },
              { title: 'field = <code>"constructor"</code>', broken: bad(T('Returns <strong>the Object function</strong>, typed as string', '<strong>Object fonksiyonunu</strong> döndürüyor, tipi string')), fixed: good('<code>"constructor"</code>') },
              { title: 'field = <code>"__proto__"</code>', broken: bad(T('Returns <strong>Object.prototype</strong>, typed as string', '<strong>Object.prototype</strong> döndürüyor, tipi string')), fixed: good('<code>"__proto__"</code>') },
            ],
          },
          dotnet: {
            file: 'ValidationErrorMapper.cs',
            lang: 'csharp',
            broken: `
static readonly Dictionary<string, string> FieldLabel = new()
{
    ["title"] = "Title",
    ["body"] = "Content",
};

// The indexer assumes the key exists. It throws for anything else. ||| Indexer key'in var olduğunu varsayar. Diğer her şeyde exception fırlatır.
public static string LabelFor(string field) => FieldLabel[field];`,
            fixed: `
static readonly FrozenDictionary<string, string> FieldLabel =
    new Dictionary<string, string> { ["title"] = "Title", ["body"] = "Content" }
        .ToFrozenDictionary();

// No prototype chain; the only lie is assuming the key exists. ||| Prototype zinciri yok; tek yalan key'in var olduğunu varsaymak.
public static string LabelFor(string field) => FieldLabel.GetValueOrDefault(field, field);`,
            derived: [
              { title: 'field = <code>"title"</code>', broken: good('<code>"Title"</code>'), fixed: good('<code>"Title"</code>') },
              { title: 'field = <code>"slug"</code>', broken: crash('<code>KeyNotFoundException</code> → 500'), fixed: good('<code>"slug"</code>') },
              { title: 'field = <code>"constructor"</code>', broken: crash(T('<code>KeyNotFoundException</code> → 500 (no prototype trap, still a crash)', '<code>KeyNotFoundException</code> → 500 (prototype tuzağı yok ama yine çökme)')), fixed: good('<code>"constructor"</code>') },
              { title: 'field = <code>"__proto__"</code>', broken: crash('<code>KeyNotFoundException</code> → 500'), fixed: good('<code>"__proto__"</code>') },
            ],
          },
          react: {
            file: 'components/FieldError.tsx',
            lang: 'tsx',
            broken: `
const FIELD_LABEL: Record<string, LabelKey> = { title: 'field.title', body: 'field.body' };

function FieldError({ field, message }: ApiFieldError) {
  // noUncheckedIndexedAccess said "may be undefined"; the cast silenced it. ||| noUncheckedIndexedAccess "undefined olabilir" dedi; cast onu susturdu.
  const label = field in FIELD_LABEL ? t(FIELD_LABEL[field] as LabelKey) : field;
  return <p role="alert">{label}: {message}</p>;
}`,
            fixed: `
const FIELD_LABEL: Record<string, LabelKey> = { title: 'field.title', body: 'field.body' };

function FieldError({ field, message }: ApiFieldError) {
  // Own-property check, no cast: the undefined case stays visible. ||| Kendi property kontrolü, cast yok: undefined durumu görünür kalıyor.
  const key = Object.hasOwn(FIELD_LABEL, field) ? FIELD_LABEL[field] : undefined;
  const label = key ? t(key) : field;
  return <p role="alert">{label}: {message}</p>;
}`,
            derived: [
              { title: 'field = <code>"title"</code>', broken: good('<code>Title: is required</code>'), fixed: good('<code>Title: is required</code>') },
              { title: 'field = <code>"constructor"</code>', broken: bad(T('Empty label ("Functions are not valid as a React child" in the console)', 'Boş etiket (console\'da "Functions are not valid as a React child")')), fixed: good('<code>constructor: is required</code>') },
              { title: 'field = <code>"__proto__"</code>', broken: crash(T('Render throws: <code>Objects are not valid as a React child</code>', 'Render patlıyor: <code>Objects are not valid as a React child</code>')), fixed: good('<code>__proto__: is required</code>') },
            ],
          },
        },
        takeaways: [
          { title: T('A cast is a signal', 'Cast bir sinyaldir'), text: T('An <code>as</code> in the UI usually means the schema at the boundary is too loose. Fix the schema and the cast disappears.', 'UI\'da <code>as</code> görüyorsan, sorun büyük ihtimalle sınırdaki şemadadır. Şemayı düzelt, cast kendiliğinden kaybolur.') },
          { title: T('Map beats object for lookups', 'Lookup için Map, nesneden iyidir'), text: T('External keys + plain objects = prototype traps (and prototype pollution on the write side). Use <code>Map</code> or <code>Object.hasOwn</code>.', 'Dış key + düz nesne = prototype tuzağı (yazma tarafında da prototype pollution). <code>Map</code> ya da <code>Object.hasOwn</code> kullan.') },
          { title: T('Exhaustiveness', 'Eksiksizlik'), text: T('End a <code>switch</code> over a union with <code>const _: never = value</code> (TS) or a default that throws (C#), so a new member is a compile error, not a silent default.', 'Union üzerindeki <code>switch</code>\'i <code>const _: never = value</code> (TS) ya da exception fırlatan bir default (C#) ile bitir; yeni bir değer sessiz bir default değil, derleme hatası olsun.') },
        ],
      },
    ],
  });
})();
