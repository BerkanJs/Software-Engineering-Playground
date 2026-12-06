/* Case 03: Idempotency, Consistency & Invariants. Static results; texts { en, tr }; comments "EN ||| TR". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });

  const orders = (n) => T(`<strong>${n} order${n === 1 ? '' : 's'}</strong>`, `<strong>${n} sipariş</strong>`);
  const R = {
    double: T('Double click: 2 identical requests at once', 'Çift tık: aynı anda 2 aynı istek'),
    lost: T('Response lost, client retries', 'Cevap kayboldu, client tekrar deniyor'),
    flaky: T('Flaky mobile network: 10 concurrent retries', 'Kararsız mobil ağ: aynı anda 10 retry'),
    diff: T('Client bug: same key, different body', 'Client bug\'ı: aynı key, farklı body'),
  };

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '03',
    title: T('Idempotency, Consistency & Invariants', 'Idempotency, Tutarlılık & Invariant\'lar'),
    summary: T(
      'What happens when the same thing happens twice, when two things happen at once, and when something that "can never happen" happens? Junior code handles the happy path; senior code asks what a double click, a retry, a second tab or a slow network does to the data.',
      'Aynı şey iki kez olursa, iki şey aynı anda olursa, "asla olmaz" dediğimiz şey olursa ne olur? Junior kod mutlu yolu yazar; senior kod çift tık, retry, ikinci sekme ya da yavaş ağın veriye ne yaptığını sorar.',
    ),
    rule: T(
      'Retries must be harmless, so writes must be idempotent. Atomicity comes from the database (unique constraints, versioned updates), never from an <code>if</code> in application code. UI checks are for UX; correctness is enforced on the server.',
      'Retry zararsız olmalı, yani yazma işlemleri idempotent olmalı. Atomiklik veritabanından gelir (unique constraint, versiyonlu update), uygulama kodundaki bir <code>if</code>\'ten değil. UI kontrolleri UX içindir; doğruluk sunucuda garanti edilir.',
    ),

    topics: [
      {
        id: 'idempotency-key',
        title: T('Double submits & retries', 'Çift gönderim & retry'),
        problem: T(
          'A request times out. Did the server process it? You can\'t know. The only safe answer is to make retrying harmless: the client sends one <code>Idempotency-Key</code> per <em>intent</em>, and the server stores the first response under it.',
          'Bir istek timeout oldu. Sunucu işledi mi? Bilemezsin. Tek güvenli cevap retry\'ı zararsız yapmak: client her <em>niyet</em> için bir <code>Idempotency-Key</code> gönderir, sunucu ilk cevabı bu key altında saklar.',
        ),
        stacks: {
          nest: {
            file: 'orders.controller.ts',
            lang: 'typescript',
            broken: `
@Post('orders')
async create(@Body() dto: CreateOrderDto) {
  // Every request that arrives creates an order and charges the card. ||| Gelen her istek yeni sipariş oluşturur ve karttan çeker.
  return this.orders.create(dto);
}`,
            fixed: `
@Post('orders')
async create(@Headers('idempotency-key') key: string, @Body() dto: CreateOrderDto) {
  if (!key) throw new BadRequestException('Idempotency-Key header is required');
  const fingerprint = hash(dto);

  // Atomic: the unique constraint picks exactly one winner. ||| Atomik: unique constraint tam olarak bir kazanan seçer.
  const claimed = await this.db.query(
    \`INSERT INTO idempotency_keys (key, fingerprint, state)
     VALUES ($1, $2, 'in_progress')
     ON CONFLICT (key) DO NOTHING RETURNING key\`, [key, fingerprint]);

  if (claimed.rowCount === 0) {
    const existing = await this.keys.get(key);
    if (existing.fingerprint !== fingerprint) throw new UnprocessableEntityException();
    if (existing.state === 'in_progress') throw new ConflictException('Still processing');
    return existing.response;               // replay, don't redo ||| tekrar oynat, yeniden yapma
  }

  const order = await this.orders.create(dto);
  await this.keys.complete(key, order);
  return order;
}`,
            derived: [
              { title: R.double, broken: bad(T('2× 201 → 2 orders, card charged twice', '2× 201 → 2 sipariş, karttan iki kez çekildi')), fixed: good(T('1× 201, 1× 409 (still processing) → 1 order', '1× 201, 1× 409 (işleniyor) → 1 sipariş')) },
              { title: R.lost, broken: bad(orders(2)), fixed: good(T('Retry replays the stored 201 → 1 order', 'Retry saklanan 201\'i tekrar döner → 1 sipariş')) },
              { title: R.flaky, broken: bad(orders(10)), fixed: good(T('1× 201, 9× 409 → 1 order', '1× 201, 9× 409 → 1 sipariş')) },
              { title: R.diff, broken: bad(T('201, a second order is created', '201, ikinci bir sipariş oluşturuldu')), fixed: good('422 Unprocessable Entity') },
            ],
          },
          dotnet: {
            file: 'OrderEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapPost("/orders", async (CreateOrder cmd, OrderService orders) =>
    Results.Created("/orders", await orders.CreateAsync(cmd)));`,
            fixed: `
// modelBuilder.Entity<IdempotencyKey>().HasKey(k => k.Key);   // unique ||| benzersiz
group.MapPost("/orders", async ([FromHeader(Name = "Idempotency-Key")] string? key,
                                CreateOrder cmd, AppDb db, OrderService orders) =>
{
    if (string.IsNullOrEmpty(key)) return Results.BadRequest("Idempotency-Key required");
    var fingerprint = Hash(cmd);

    db.IdempotencyKeys.Add(new IdempotencyKey { Key = key, Fingerprint = fingerprint });
    try { await db.SaveChangesAsync(); }    // the unique key picks one winner ||| unique key bir kazanan seçer
    catch (DbUpdateException e) when (e.IsUniqueViolation())
    {
        var existing = await db.IdempotencyKeys.AsNoTracking().SingleAsync(k => k.Key == key);
        if (existing.Fingerprint != fingerprint) return Results.UnprocessableEntity();
        if (existing.Response is null) return Results.Conflict("Still processing");
        return Results.Content(existing.Response, "application/json", statusCode: 201);
    }

    var order = await orders.CreateAsync(cmd);
    await db.IdempotencyKeys.Where(k => k.Key == key)
        .ExecuteUpdateAsync(s => s.SetProperty(k => k.Response, JsonSerializer.Serialize(order)));
    return Results.Created($"/orders/{order.Id}", order);
});`,
            derived: [
              { title: R.double, broken: bad(orders(2)), fixed: good(T('1× 201, 1× 409 → 1 order', '1× 201, 1× 409 → 1 sipariş')) },
              { title: R.lost, broken: bad(orders(2)), fixed: good(T('Stored 201 replayed → 1 order', 'Saklanan 201 tekrar döndü → 1 sipariş')) },
              { title: R.flaky, broken: bad(orders(10)), fixed: good(T('1× 201, 9× 409 → 1 order', '1× 201, 9× 409 → 1 sipariş')) },
              { title: R.diff, broken: bad(T('A second order is created', 'İkinci bir sipariş oluşturuldu')), fixed: good('422 Unprocessable Entity') },
            ],
          },
          react: {
            file: 'components/CheckoutButton.tsx',
            lang: 'tsx',
            broken: `
function CheckoutButton({ cart }: { cart: Cart }) {
  const [pending, setPending] = useState(false);

  async function onClick() {
    setPending(true);        // applies on the NEXT render: a fast double ||| bir SONRAKİ render'da uygulanır: hızlı bir çift
    try {                    // click calls onClick twice before that. ||| tık, ondan önce onClick'i iki kez çağırır.
      await withRetry(() =>
        api.post('/orders', cart, {
          // A new key on every attempt resets the protection. ||| Her denemede yeni key, korumayı sıfırlar.
          headers: { 'Idempotency-Key': crypto.randomUUID() },
        }),
      );
    } finally {
      setPending(false);
    }
  }
  return <button disabled={pending} onClick={onClick}>Pay</button>;
}`,
            fixed: `
function CheckoutButton({ cart }: { cart: Cart }) {
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);                 // synchronous, render-independent ||| senkron, render'dan bağımsız
  const intentKey = useRef(crypto.randomUUID());  // one key per intent, not per attempt ||| deneme başına değil, niyet başına bir key

  async function onClick() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);                             // UX feedback only ||| sadece UX geri bildirimi
    try {
      await withRetry(() =>
        api.post('/orders', cart, { headers: { 'Idempotency-Key': intentKey.current } }),
      );
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }
  return <button disabled={pending} onClick={onClick}>Pay</button>;
}`,
            derived: [
              { title: T('Double click before React re-renders', 'React yeniden render etmeden çift tık'), broken: bad(T('2 requests with 2 keys → 2 orders, even against an idempotent server', '2 farklı key ile 2 istek → idempotent sunucuya rağmen 2 sipariş')), fixed: good(T('2nd click ignored by the ref guard → 1 order', '2. tık ref guard ile yok sayıldı → 1 sipariş')) },
              { title: T('Timeout, automatic retry', 'Timeout, otomatik retry'), broken: bad(T('Retry sends a fresh key → 2 orders', 'Retry yeni key gönderiyor → 2 sipariş')), fixed: good(T('Retry reuses the intent key, server replays → 1 order', 'Retry aynı niyet key\'ini kullanıyor, sunucu tekrar oynatıyor → 1 sipariş')) },
            ],
          },
        },
        takeaways: [
          { title: T('Exactly-once doesn\'t exist', 'Exactly-once diye bir şey yok'), text: T('Networks, queues and webhooks deliver <em>at least once</em>. At-least-once delivery + idempotent handler = effectively exactly once.', 'Ağlar, kuyruklar ve webhook\'lar <em>en az bir kez</em> teslim eder. At-least-once teslimat + idempotent işleyici = etkisi exactly-once.') },
          { title: T('Key per intent', 'Niyet başına key'), text: T('The key is created when the user decides ("Pay" pressed) and reused for every retry of that decision.', 'Key, kullanıcı karar verdiğinde ("Öde"ye bastığında) üretilir ve o kararın her retry\'ında aynısı kullanılır.') },
          { title: T('Layers', 'Katmanlar'), text: T('Disabled button (UX) + ref guard (instant) + idempotency key (network) + unique constraint (truth). Only the last one is a guarantee.', 'Disabled buton (UX) + ref guard (anında) + idempotency key (ağ) + unique constraint (gerçek). Sadece sonuncusu garantidir.') },
        ],
      },

      {
        id: 'check-then-act',
        title: T('Check-then-act races', 'Check-then-act yarışları'),
        problem: T(
          '<code>if (!await exists(email)) await insert(email)</code> reads like a rule, but two concurrent requests both see "not there" and both insert (TOCTOU). Only the database can make "check and insert" one atomic step.',
          '<code>if (!await exists(email)) await insert(email)</code> bir kural gibi okunur, ama aynı anda gelen iki istek de "yok" görür ve ikisi de ekler (TOCTOU). "Kontrol et ve ekle"yi tek atomik adım yapabilen sadece veritabanıdır.',
        ),
        stacks: {
          nest: {
            file: 'users.service.ts',
            lang: 'typescript',
            broken: `
async signUp(dto: SignUpDto) {
  const existing = await this.users.findOne({ where: { email: dto.email } });
  if (existing) throw new ConflictException('Email already registered');
  // ⏱ another request can insert the same email right here ||| ⏱ tam burada başka bir istek aynı e-postayı ekleyebilir
  return this.users.save(this.users.create(dto));
}`,
            fixed: `
// Migration: CREATE UNIQUE INDEX users_email_key ON users (lower(email)); ||| Migration: CREATE UNIQUE INDEX users_email_key ON users (lower(email));

async signUp(dto: SignUpDto) {
  try {
    return await this.users.save(this.users.create(dto));
  } catch (error) {
    // The constraint is the rule; the catch turns it into a typed result. ||| Kural constraint'tir; catch onu tipli bir sonuca çevirir.
    if (isUniqueViolation(error, 'users_email_key')) {
      throw new ConflictException('Email already registered');
    }
    throw error;
  }
}`,
            derived: [
              { title: T('One sign-up', 'Tek kayıt'), broken: good(T('201 → 1 user', '201 → 1 kullanıcı')), fixed: good(T('201 → 1 user', '201 → 1 kullanıcı')) },
              { title: T('Double submit: 2 at once', 'Çift gönderim: aynı anda 2'), broken: bad(T('201, 201 → <strong>2 users</strong> with the same email', '201, 201 → aynı e-postayla <strong>2 kullanıcı</strong>')), fixed: good(T('201, 409 → <strong>1 user</strong>', '201, 409 → <strong>1 kullanıcı</strong>')) },
              { title: T('5 tabs / retries at once', 'Aynı anda 5 sekme / retry'), broken: bad(T('Up to <strong>5 users</strong> with the same email', 'Aynı e-postayla <strong>5 kullanıcıya</strong> kadar')), fixed: good(T('1× 201, 4× 409 → <strong>1 user</strong>', '1× 201, 4× 409 → <strong>1 kullanıcı</strong>')) },
            ],
          },
          dotnet: {
            file: 'UserService.cs',
            lang: 'csharp',
            broken: `
public async Task<IResult> SignUp(SignUpRequest req)
{
    if (await db.Users.AnyAsync(u => u.Email == req.Email))
        return Results.Conflict("Email already registered");

    db.Users.Add(new User { Email = req.Email });
    await db.SaveChangesAsync();
    return Results.Created();
}`,
            fixed: `
// modelBuilder.Entity<User>().HasIndex(u => u.Email).IsUnique();

public async Task<IResult> SignUp(SignUpRequest req)
{
    db.Users.Add(new User { Email = req.Email });
    try
    {
        await db.SaveChangesAsync();
        return Results.Created();
    }
    catch (DbUpdateException e)
        when (e.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
    {
        return Results.Conflict("Email already registered");
    }
}`,
            derived: [
              { title: T('One sign-up', 'Tek kayıt'), broken: good(T('201 → 1 user', '201 → 1 kullanıcı')), fixed: good(T('201 → 1 user', '201 → 1 kullanıcı')) },
              { title: T('Double submit: 2 at once', 'Çift gönderim: aynı anda 2'), broken: bad(T('201, 201 → 2 users with the same email', '201, 201 → aynı e-postayla 2 kullanıcı')), fixed: good(T('201, 409 → 1 user', '201, 409 → 1 kullanıcı')) },
              { title: T('5 tabs / retries at once', 'Aynı anda 5 sekme / retry'), broken: bad(T('Up to 5 users with the same email', 'Aynı e-postayla 5 kullanıcıya kadar')), fixed: good(T('1× 201, 4× 409 → 1 user', '1× 201, 4× 409 → 1 kullanıcı')) },
            ],
          },
          react: {
            file: 'components/SignUpForm.tsx',
            lang: 'tsx',
            broken: `
// "Email available ✓" is shown on blur, so the submit assumes success. ||| Blur'da "E-posta uygun ✓" gösteriliyor, submit de başarıyı varsayıyor.
async function onSubmit(form: SignUpForm) {
  try {
    await api.post('/users', form);
    router.push('/welcome');
  } catch {
    toast.error('Something went wrong');
  }
}`,
            fixed: `
// The availability check is UX. The server's 409 is the truth, ||| Uygunluk kontrolü UX'tir. Gerçek, sunucunun 409'udur
// and it is an expected outcome with its own message. ||| ve kendi mesajı olan beklenen bir sonuçtur.
async function onSubmit(form: SignUpForm) {
  const res = await api.post('/users', form, { validateStatus: () => true });
  if (res.status === 201) return router.push('/welcome');
  if (res.status === 409) {
    return setError('email', { message: 'This email was registered a moment ago. Sign in instead?' });
  }
  reportError(res);
  toast.error('Could not create the account. Please try again.');
}`,
            derived: [
              { title: T('Two users, same email, same moment (both saw "available ✓")', 'İki kullanıcı, aynı e-posta, aynı an (ikisi de "uygun ✓" gördü)'), broken: bad(T('The second user gets 409 and sees "Something went wrong", retries, gets it again', 'İkinci kullanıcı 409 alıyor, "Bir şeyler ters gitti" görüyor, tekrar deniyor, yine alıyor')), fixed: good(T('The second user sees "This email was registered a moment ago. Sign in instead?" on the field', 'İkinci kullanıcı alanın altında "Bu e-posta az önce kaydedildi. Giriş yapmak ister misin?" görüyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Truth lives in the database', 'Gerçek veritabanında yaşar'), text: T('Application code changes and gets duplicated into scripts and new services. <code>UNIQUE</code>, <code>CHECK</code>, <code>FOREIGN KEY</code> and <code>EXCLUDE</code> protect the data no matter who writes it.', 'Uygulama kodu değişir, script\'lere ve yeni servislere kopyalanır. <code>UNIQUE</code>, <code>CHECK</code>, <code>FOREIGN KEY</code> ve <code>EXCLUDE</code> veriyi kim yazarsa yazsın korur.') },
          { title: T('Catch the constraint, type the result', 'Constraint\'i yakala, sonucu tiple'), text: T('Postgres reports SQLSTATE <code>23505</code>. Translate it into a 409 where it happens instead of a 500.', 'Postgres SQLSTATE <code>23505</code> döner. Olduğu yerde 500 yerine 409\'a çevir.') },
          { title: T('Same shape everywhere', 'Her yerde aynı kalıp'), text: T('"One like per user" (<code>UNIQUE(user_id, post_id)</code>), "no overlapping bookings" (<code>EXCLUDE</code>), "stock never below zero" (<code>CHECK</code>).', '"Kullanıcı başına bir beğeni" (<code>UNIQUE(user_id, post_id)</code>), "çakışan rezervasyon yok" (<code>EXCLUDE</code>), "stok sıfırın altına inmez" (<code>CHECK</code>).') },
        ],
      },

      {
        id: 'out-of-order',
        title: T('Out-of-order responses & events', 'Sırası bozulan cevaplar & olaylar'),
        problem: T(
          'Networks don\'t preserve order. A slow response to an old search can land after the fresh one; a retried webhook can arrive after a newer event. Last-arrival-wins silently shows or stores stale data. Debounce only makes it rarer.',
          'Ağ sırayı korumaz. Eski bir aramanın yavaş cevabı yenisinden sonra gelebilir; tekrar gönderilen bir webhook daha yeni bir olaydan sonra ulaşabilir. "Son gelen kazanır" sessizce eski veriyi gösterir ya da kaydeder. Debounce sadece daha nadir yapar.',
        ),
        stacks: {
          nest: {
            file: 'post-webhooks.handler.ts',
            lang: 'typescript',
            broken: `
// Webhook: { eventId, postId, version, title, viewsDelta } ||| Webhook: { eventId, postId, version, title, viewsDelta }
async handle(event: PostEvent) {
  // Last arrival wins, and every delivery is applied. ||| Son gelen kazanır ve her teslimat uygulanır.
  await this.db.query(
    'UPDATE posts SET title = $1, views = views + $2 WHERE id = $3',
    [event.title, event.viewsDelta, event.postId]);
}`,
            fixed: `
async handle(event: PostEvent) {
  await this.db.transaction(async (tx) => {
    // 1) Dedupe: at-least-once delivery means duplicates WILL arrive. ||| 1) Tekrarı ele: at-least-once teslimatta kopyalar MUTLAKA gelir.
    const fresh = await tx.query(
      'INSERT INTO processed_events (event_id) VALUES ($1) ON CONFLICT DO NOTHING',
      [event.eventId]);
    if (fresh.rowCount === 0) return;

    // 2) Ordering: only apply an event newer than what we have. ||| 2) Sıra: sadece elimizdekinden yeni olan olayı uygula.
    await tx.query(
      'UPDATE posts SET title = $1, version = $2 WHERE id = $3 AND version < $2',
      [event.title, event.version, event.postId]);
    await tx.query('UPDATE posts SET views = views + $1 WHERE id = $2', [event.viewsDelta, event.postId]);
  });
}`,
            derived: [
              { title: T('In order: v1, v2', 'Sıralı: v1, v2'), broken: good(T('title "Final title", views 15', 'başlık "Final title", views 15')), fixed: good(T('title "Final title", views 15', 'başlık "Final title", views 15')) },
              { title: T('Retried v1 arrives after v2', 'Tekrar gönderilen v1, v2\'den sonra geliyor'), broken: bad(T('title "First title" (stale), views 15', 'başlık "First title" (eski), views 15')), fixed: good(T('title "Final title", views 15', 'başlık "Final title", views 15')) },
              { title: T('v2 delivered twice', 'v2 iki kez teslim edildi'), broken: bad(T('title "Final title", views <strong>20</strong> (counted twice)', 'başlık "Final title", views <strong>20</strong> (iki kez sayıldı)')), fixed: good(T('title "Final title", views 15', 'başlık "Final title", views 15')) },
            ],
          },
          dotnet: {
            file: 'PostEventHandler.cs',
            lang: 'csharp',
            broken: `
public async Task Handle(PostEvent e)
{
    var post = await db.Posts.FindAsync(e.PostId);
    post!.Title = e.Title;
    post.Views += e.ViewsDelta;
    await db.SaveChangesAsync();
}`,
            fixed: `
public async Task Handle(PostEvent e)
{
    await using var tx = await db.Database.BeginTransactionAsync();

    db.ProcessedEvents.Add(new ProcessedEvent { EventId = e.EventId });  // unique key ||| benzersiz key
    try { await db.SaveChangesAsync(); }
    catch (DbUpdateException ex) when (ex.IsUniqueViolation()) { return; } // duplicate ||| kopya

    await db.Posts.Where(p => p.Id == e.PostId && p.Version < e.Version) // newer only ||| sadece daha yeni
        .ExecuteUpdateAsync(s => s.SetProperty(p => p.Title, e.Title).SetProperty(p => p.Version, e.Version));
    await db.Posts.Where(p => p.Id == e.PostId)
        .ExecuteUpdateAsync(s => s.SetProperty(p => p.Views, p => p.Views + e.ViewsDelta));

    await tx.CommitAsync();
}`,
            derived: [
              { title: T('In order: v1, v2', 'Sıralı: v1, v2'), broken: good(T('"Final title", views 15', '"Final title", views 15')), fixed: good(T('"Final title", views 15', '"Final title", views 15')) },
              { title: T('Retried v1 arrives after v2', 'Tekrar gönderilen v1, v2\'den sonra geliyor'), broken: bad(T('"First title" (stale)', '"First title" (eski)')), fixed: good(T('"Final title"', '"Final title"')) },
              { title: T('v2 delivered twice', 'v2 iki kez teslim edildi'), broken: bad(T('views 20 (counted twice)', 'views 20 (iki kez sayıldı)')), fixed: good('views 15') },
            ],
          },
          react: {
            file: 'components/SearchBox.tsx',
            lang: 'tsx',
            broken: `
function SearchBox() {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Result[]>([]);

  useEffect(() => {
    // Whichever response arrives LAST wins, not the newest query. ||| En yeni sorgu değil, EN SON gelen cevap kazanır.
    search(q).then(setResults);
  }, [q]);

  return <input value={q} onChange={(e) => setQ(e.target.value)} />;
}`,
            fixed: `
function SearchBox() {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Result[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    search(q, { signal: controller.signal })
      .then(setResults)
      .catch((e) => { if (e.name !== 'AbortError') throw e; });
    return () => controller.abort();   // a newer query cancels the older request ||| yeni sorgu eski isteği iptal eder
  }, [q]);

  return <input value={q} onChange={(e) => setQ(e.target.value)} />;
}`,
            derived: [
              { title: T('Typing "abc" quickly; the request for "a" is the slowest', '"abc" hızlı yazılıyor; "a" isteği en yavaşı'), broken: bad(T('Input says "abc", list shows <strong>results for "a"</strong>', 'Kutuda "abc" yazıyor, listede <strong>"a"nın sonuçları</strong> var')), fixed: good(T('Shows results for "abc"; 2 stale requests aborted', '"abc" sonuçları gösteriliyor; 2 eski istek iptal edildi')) },
              { title: T('Typing slowly', 'Yavaş yazma'), broken: good(T('Results for "abc"', '"abc" sonuçları')), fixed: good(T('Results for "abc"', '"abc" sonuçları')) },
            ],
          },
        },
        takeaways: [
          { title: T('Debounce is not a fix', 'Debounce çözüm değil'), text: T('Debounce reduces the number of races, it doesn\'t remove them. Cancellation (<code>AbortController</code>), a latest-request token or per-parameter query keys fix them.', 'Debounce yarış sayısını azaltır, ortadan kaldırmaz. İptal (<code>AbortController</code>), "son istek" token\'ı ya da parametre başına query key çözer.') },
          { title: T('Events need two guards', 'Olaylar iki koruma ister'), text: T('Dedupe by event id (duplicates) and compare versions (reordering), in the same transaction as the write.', 'Event id ile tekrarı ele (kopyalar) ve versiyonları karşılaştır (sıra bozulması); ikisi de yazma ile aynı transaction\'da.') },
          { title: T('Prefer absolute values', 'Mutlak değer tercih et'), text: T('<code>SET qty = 3</code> is idempotent; <code>qty = qty + 1</code> is not.', '<code>SET qty = 3</code> idempotent\'tir; <code>qty = qty + 1</code> değildir.') },
        ],
      },

      {
        id: 'lost-update',
        title: T('Lost updates & optimistic locking', 'Lost update & optimistic locking'),
        problem: T(
          'Two editors open the same post. A changes the title and saves. B, still looking at the old version, changes the body and saves the whole object. A\'s change is gone: no error, no log. A version check turns that silent loss into an explicit conflict.',
          'İki editör aynı postu açtı. A başlığı değiştirip kaydetti. Hâlâ eski sürüme bakan B gövdeyi değiştirip bütün nesneyi kaydetti. A\'nın değişikliği gitti: hata yok, log yok. Versiyon kontrolü bu sessiz kaybı açık bir çakışmaya çevirir.',
        ),
        stacks: {
          nest: {
            file: 'posts.controller.ts',
            lang: 'typescript',
            broken: `
@Put('posts/:id')
async update(@Param('id') id: string, @Body() dto: UpdatePostDto) {
  // Overwrites whatever is there: last write wins. ||| Ne varsa üzerine yazar: son yazan kazanır.
  await this.posts.update(id, dto);
  return this.posts.findOneBy({ id });
}`,
            fixed: `
@Put('posts/:id')
async update(@Param('id') id: string, @Headers('if-match') ifMatch: string | undefined,
             @Body() dto: UpdatePostDto) {
  if (!ifMatch) throw new HttpException('If-Match required', 428);
  const seenVersion = Number(ifMatch.replaceAll('"', ''));

  const result = await this.posts.createQueryBuilder().update()
    .set({ ...dto, version: () => 'version + 1' })
    .where('id = :id AND version = :seenVersion', { id, seenVersion })
    .execute();

  // 0 rows: someone else saved first. Say so instead of overwriting. ||| 0 satır: başkası önce kaydetti. Üzerine yazmak yerine bunu söyle.
  if (result.affected === 0) throw new HttpException('Post changed since you loaded it', 412);
  return this.posts.findOneBy({ id });
}`,
            derived: [
              { title: T('A and B edit the same version', 'A ve B aynı sürümü düzenliyor'), broken: bad(T('Both 200. <strong>A\'s title silently lost</strong>', 'İkisi de 200. <strong>A\'nın başlığı sessizce kayboldu</strong>')), fixed: good(T('A: 200. B: <strong>412 Precondition Failed</strong>, B reloads and reapplies', 'A: 200. B: <strong>412 Precondition Failed</strong>, B yenileyip tekrar uygular')) },
              { title: T('B opens the post after A saved', 'B, A kaydettikten sonra açıyor'), broken: good(T('Both changes kept', 'İki değişiklik de duruyor')), fixed: good(T('Both 200, version 3', 'İkisi de 200, versiyon 3')) },
            ],
          },
          dotnet: {
            file: 'PostEndpoints.cs',
            lang: 'csharp',
            broken: `
group.MapPut("/posts/{id}", async (string id, UpdatePost dto, AppDb db) =>
{
    var post = await db.Posts.FindAsync(id);
    post!.Title = dto.Title;
    post.Body = dto.Body;
    await db.SaveChangesAsync();            // last write wins ||| son yazan kazanır
    return Results.Ok(post);
});`,
            fixed: `
// modelBuilder.Entity<Post>().Property(p => p.Version).IsConcurrencyToken();
group.MapPut("/posts/{id}", async (string id, UpdatePost dto, AppDb db,
                                   [FromHeader(Name = "If-Match")] string? ifMatch) =>
{
    if (ifMatch is null) return Results.StatusCode(428);
    var post = await db.Posts.FindAsync(id);
    if (post is null) return Results.NotFound();

    // Tell EF which version the client saw; it adds "WHERE version = @seen". ||| EF'e client'ın gördüğü versiyonu söyle; "WHERE version = @seen" ekler.
    db.Entry(post).Property(p => p.Version).OriginalValue = int.Parse(ifMatch.Trim('"'));
    post.Title = dto.Title;
    post.Body = dto.Body;
    post.Version++;

    try { await db.SaveChangesAsync(); }
    catch (DbUpdateConcurrencyException) { return Results.StatusCode(412); }
    return Results.Ok(post);
});`,
            derived: [
              { title: T('A and B edit the same version', 'A ve B aynı sürümü düzenliyor'), broken: bad(T('Both 200, A\'s title silently overwritten', 'İkisi de 200, A\'nın başlığı sessizce ezildi')), fixed: good(T('A: 200. B: 412 Precondition Failed', 'A: 200. B: 412 Precondition Failed')) },
              { title: T('B opens the post after A saved', 'B, A kaydettikten sonra açıyor'), broken: good(T('Both changes kept', 'İki değişiklik de duruyor')), fixed: good(T('Both 200', 'İkisi de 200')) },
            ],
          },
          react: {
            file: 'components/PostEditor.tsx',
            lang: 'tsx',
            broken: `
async function save(draft: Post) {
  await api.put(\`/posts/\${draft.id}\`, draft);
  toast.success('Saved');
}`,
            fixed: `
async function save(draft: Post) {
  const res = await api.put(\`/posts/\${draft.id}\`, draft, {
    headers: { 'If-Match': \`"\${draft.version}"\` },
    validateStatus: () => true,
  });

  if (res.status === 412) {
    // Never overwrite silently. Show what changed and let the user decide. ||| Asla sessizce üzerine yazma. Neyin değiştiğini göster, kullanıcı karar versin.
    const latest = await api.get(\`/posts/\${draft.id}\`);
    return openConflictDialog({ mine: draft, theirs: latest.data });
  }
  if (res.status !== 200) throw new ApiError(res);
  toast.success('Saved');
}`,
            derived: [
              { title: T('B saves after A changed the title in another tab', 'A başka sekmede başlığı değiştirdikten sonra B kaydediyor'), broken: bad(T('Toast "Saved". The title is back to the old one: A\'s edit reverted and nobody noticed.', '"Kaydedildi" toast\'u. Başlık eskisine döndü: A\'nın düzenlemesi geri alındı, kimse fark etmedi.')), fixed: good(T('412 → conflict dialog: "Someone changed this post. Theirs: … Yours: …"', '412 → çakışma diyaloğu: "Bu postu başkası değiştirdi. Onunki: … Seninki: …"')) },
            ],
          },
        },
        takeaways: [
          { title: T('Optimistic vs pessimistic', 'Optimistic vs pessimistic'), text: T('Rare conflicts: version check. Frequent, costly conflicts (long documents): a lease with TTL and heartbeat, and still a version check underneath.', 'Nadir çakışma: versiyon kontrolü. Sık ve pahalı çakışma (uzun dokümanlar): TTL ve heartbeat\'li lease, altında yine versiyon kontrolü.') },
          { title: T('HTTP has this built in', 'HTTP\'de hazır var'), text: T('<code>ETag</code> on read, <code>If-Match</code> on write, <code>412</code> on mismatch, <code>428</code> when the header is missing.', 'Okurken <code>ETag</code>, yazarken <code>If-Match</code>, uyuşmazlıkta <code>412</code>, header yoksa <code>428</code>.') },
          { title: T('Locks expire', 'Kilitlerin süresi dolar'), text: T('A process paused by GC can wake up still believing it holds a lease. Fencing tokens make the storage, not the client, the judge.', 'GC yüzünden duraklayan bir süreç, hâlâ lease\'i tuttuğunu sanarak uyanabilir. Fencing token, hakemi client değil depolama yapar.') },
        ],
      },
    ],
  });
})();
