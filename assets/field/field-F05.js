/* Field note F05: Who sent this request? (anonymous requests & trusting headers). Week 34. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F05',
    kind: 'field',
    weeks: ['34'],
    title: T('Header Spoofing & Broken Access Control', 'Header Spoofing ve Broken Access Control'),
    summary: T(
      'Audit and marketing records were only as honest as the client. Some endpoints read the tenant from a header, the IP came from a client-controlled <code>X-Forwarded-For</code>, guards were added by hand per controller, and anonymous errors had no id to search for.',
      'Audit ve pazarlama kayıtları ancak istemci kadar dürüsttü. Bazı uçlar tenant\'ı header\'dan okuyordu, IP istemcinin kontrol ettiği <code>X-Forwarded-For</code>\'dan geliyordu, guard\'lar her controller\'a elle ekleniyordu ve anonim hataların aranacak bir id\'si yoktu.',
    ),
    rule: T(
      'Identity and tenant come only from the verified token. Guard global, <code>@Public()</code> explicit. nginx overwrites <code>X-Forwarded-For</code>, the app uses <code>req.ip</code> with <code>trust proxy</code>. Every request gets an id that shows up in logs, jobs and the error message.',
      'Kimlik ve tenant sadece doğrulanmış token\'dan gelir. Guard global, <code>@Public()</code> açıkça yazılı. nginx <code>X-Forwarded-For</code>\'u ezer, uygulama <code>trust proxy</code> ile <code>req.ip</code> kullanır. Her isteğin log\'larda, işlerde ve hata mesajında görünen bir id\'si olur.',
    ),

    topics: [
      {
        id: 'identity',
        title: T('Identity from the token, not a header', 'Kimlik header\'dan değil, token\'dan'),
        problem: T('The customer list took the tenant from <code>X-Tenant-Id</code>. A logged-in user could change one header and read another company\'s customers.', 'Müşteri listesi tenant\'ı <code>X-Tenant-Id</code>\'den alıyordu. Giriş yapmış bir kullanıcı tek bir header\'ı değiştirip başka bir şirketin müşterilerini okuyabiliyordu.'),
        stacks: {
          nest: {
            file: 'customers/customers.controller.ts',
            lang: 'typescript',
            broken: `
@UseGuards(JwtAuthGuard)              // proves "someone is logged in", nothing more ||| sadece "biri giriş yapmış"ı kanıtlar
@Controller('customers')
export class CustomersController {
  @Get()
  list(@Headers('x-tenant-id') tenantId: string, @Query('page') page = 1) {
    // The client chooses which company's data it gets. ||| Hangi şirketin verisini alacağını istemci seçiyor.
    return this.customers.listForTenant(tenantId, page);
  }
}`,
            fixed: `
// decorators/current-user.ts: the ONLY way to get identity in a handler ||| decorators/current-user.ts: handler'da kimliği almanın TEK yolu
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().user as AuthUser,
);

@Controller('customers')               // guard is global (see next tab) ||| guard global (sonraki sekme)
export class CustomersController {
  @Get()
  list(@CurrentUser() user: AuthUser, @Query('page') page = 1) {
    // tenantId was put into the signed token at login. ||| tenantId girişte imzalı token'a kondu.
    return this.customers.listForTenant(user.tenantId, page);
  }
}`,
            derived: [
              { title: T('Logged in as company A, header says company B', 'A şirketiyle girişli, header B şirketini söylüyor'), broken: crash(T('200 with <strong>company B\'s customers</strong>', '<strong>B şirketinin müşterileriyle</strong> 200')), fixed: good(T('Header ignored; company A\'s list', 'Header yok sayılıyor; A şirketinin listesi')) },
              { title: T('<code>X-User-Id: 1</code> on /profile', '/profile\'da <code>X-User-Id: 1</code>'), broken: crash(T('Admin\'s profile returned', 'Admin\'in profili dönüyor')), fixed: good(T('Own profile (from token)', 'Kendi profili (token\'dan)')) },
            ],
          },
        },
        takeaways: [
          { title: T('A header is a self-written badge', 'Header kendi yazdığın yaka kartıdır'), text: T('Anything the client sends is a claim. Only a verified signature turns it into a fact.', 'İstemcinin gönderdiği her şey bir iddiadır. Onu gerçeğe çeviren sadece doğrulanmış bir imzadır.') },
          { title: T('Tenant id is identity', 'Tenant id kimliktir'), text: T('Treat it like the user id: it comes from the token, never from input.', 'Kullanıcı id\'si gibi davran: token\'dan gelir, asla girdiden değil.') },
          { title: T('One way in', 'Tek giriş yolu'), text: T('If handlers can only get identity through <code>@CurrentUser()</code>, reviews only have to check one place.', 'Handler\'lar kimliği sadece <code>@CurrentUser()</code> ile alabiliyorsa, incelemede tek bir yere bakmak yeter.') },
        ],
      },

      {
        id: 'global-guard',
        title: T('Guard on by default', 'Varsayılan olarak açık guard'),
        problem: T('Each controller had to remember <code>@UseGuards(JwtAuthGuard)</code>. A new export controller forgot it and was public for weeks; the tests didn\'t notice because they always send a token.', 'Her controller\'ın <code>@UseGuards(JwtAuthGuard)</code> yazmayı hatırlaması gerekiyordu. Yeni bir export controller\'ı bunu unuttu ve haftalarca herkese açık kaldı; testler fark etmedi çünkü hep token gönderiyorlar.'),
        stacks: {
          nest: {
            file: 'app.module.ts',
            lang: 'typescript',
            broken: `
@UseGuards(JwtAuthGuard)
@Controller('customers') export class CustomersController { … }

@UseGuards(JwtAuthGuard)
@Controller('tasks') export class TasksController { … }

// New controller, guard forgotten: silently public. ||| Yeni controller, guard unutulmuş: sessizce herkese açık.
@Controller('exports') export class ExportsController {
  @Get('customers.csv') exportAll() { … }
}`,
            fixed: `
export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

@Module({ providers: [{ provide: APP_GUARD, useClass: JwtAuthGuard }] })  // every route ||| her route
export class AppModule {}

// In the guard: public routes still resolve a token if present, else mark anonymous. ||| Guard'da: açık route'lar token varsa çözer, yoksa anonim işaretler.
if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) {
  req.user = (await this.tryResolve(req)) ?? { id: null, anonymous: true };
  return true;
}

@Controller('auth') export class AuthController {
  @Public() @Post('login') login(@Body() dto: LoginDto) { … }   // open, and it says so ||| açık ve bunu söylüyor
}
@Controller('exports') export class ExportsController { … }     // forgot nothing: closed ||| hiçbir şey unutulmadı: kapalı`,
            derived: [
              { title: T('New controller without any decorator', 'Hiçbir decorator\'ı olmayan yeni controller'), broken: crash(T('Public: <code>GET /exports/customers.csv</code> without a token → 200', 'Herkese açık: token\'sız <code>GET /exports/customers.csv</code> → 200')), fixed: good(T('401 until someone adds <code>@Public()</code> on purpose', 'Biri bilerek <code>@Public()</code> ekleyene kadar 401')) },
              { title: T('Reviewing what is public', 'Neyin herkese açık olduğunu incelemek'), broken: bad(T('Search every controller for a missing line', 'Her controller\'da eksik satırı ara')), fixed: good(T('<code>grep @Public</code>: the full list', '<code>grep @Public</code>: tam liste')) },
            ],
          },
        },
        takeaways: [
          { title: T('Fail safe', 'Güvenli tarafa düş'), text: T('A forgotten line should close a door, not open one. Closed doors get reported the same day.', 'Unutulan bir satır kapı açmamalı, kapatmalı. Kapalı kapılar aynı gün bildirilir.') },
          { title: T('Tests send tokens', 'Testler token gönderir'), text: T('Add one test that calls every route without a token and expects 401 unless it\'s marked public.', 'Her route\'u token\'sız çağırıp, açık işaretli değilse 401 bekleyen tek bir test ekle.') },
          { title: T('Anonymous is a state, not a gap', 'Anonim bir durumdur, boşluk değil'), text: T('<code>{ id: null, anonymous: true }</code> keeps downstream code honest.', '<code>{ id: null, anonymous: true }</code> sonraki kodu dürüst tutar.') },
        ],
      },

      {
        id: 'client-ip',
        title: T('A client IP you can trust', 'Güvenilebilir istemci IP\'si'),
        problem: T('Rate limiting and audit used the first value of <code>X-Forwarded-For</code>. The client writes that value. A script that changed it on every request was never limited.', 'Rate limit ve audit <code>X-Forwarded-For</code>\'un ilk değerini kullanıyordu. O değeri istemci yazıyor. Her istekte bunu değiştiren bir script hiç sınırlanmadı.'),
        stacks: {
          nginx: {
            file: 'nginx/conf.d/app.conf',
            lang: 'nginx',
            broken: `
location / {
    # Keeps whatever the client sent and appends the real IP at the end. ||| İstemcinin gönderdiğini korur, gerçek IP'yi sona ekler.
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_pass http://app:3000;
}`,
            fixed: `
location / {
    # Drop the client's value; write the address nginx actually saw. ||| İstemcinin değerini at; nginx'in gerçekten gördüğü adresi yaz.
    proxy_set_header X-Forwarded-For   $remote_addr;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    # One id per request, end to end. ||| İstek başına tek id, uçtan uca.
    proxy_set_header X-Request-Id      $request_id;
    proxy_pass http://app:3000;
}`,
            derived: [
              { title: T('Client sends <code>X-Forwarded-For: 1.2.3.4</code>', 'İstemci <code>X-Forwarded-For: 1.2.3.4</code> gönderiyor'), broken: bad(T('App sees "1.2.3.4, 85.10.x.x"', 'Uygulama "1.2.3.4, 85.10.x.x" görüyor')), fixed: good(T('App sees "85.10.x.x"', 'Uygulama "85.10.x.x" görüyor')) },
            ],
          },
          nest: {
            file: 'main.ts + throttler.guard.ts',
            lang: 'typescript',
            broken: `
// Parsing the header by hand, taking the leftmost (client-controlled) value. ||| Header'ı elle parse edip en soldaki (istemcinin kontrolündeki) değeri almak.
const ip = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
await this.rateLimit.check(\`ip:\${ip}\`);

// Same limit for everyone, by IP: one office NAT = one shared bucket. ||| Herkese IP'ye göre aynı limit: tek ofis NAT'ı = tek ortak kova.`,
            fixed: `
app.set('trust proxy', 1);                 // "exactly one trusted proxy in front of me" ||| "önümde tam bir güvenilir proxy var"

@Injectable()
export class SmartThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>) {
    // Logged in: count per user (an office behind one IP doesn't share a bucket). ||| Girişli: kullanıcı başına say (tek IP arkasındaki ofis kovayı paylaşmaz).
    if (req.user?.id) return \`user:\${req.user.id}\`;
    return \`ip:\${req.ip}\`;               // anonymous: per IP, computed by Express ||| anonim: IP başına, Express hesaplar
  }
}
// ThrottlerModule: anon 20/min, user 300/min ||| ThrottlerModule: anonim 20/dk, girişli 300/dk`,
            derived: [
              { title: T('Script rotates the header on 1,000 login attempts', 'Script 1.000 giriş denemesinde header\'ı değiştiriyor'), broken: crash(T('1,000 different "IPs": <strong>never limited</strong>', '1.000 farklı "IP": <strong>hiç sınırlanmıyor</strong>')), fixed: good(T('One real IP: blocked after 20 / min', 'Tek gerçek IP: dakikada 20\'den sonra engelleniyor')) },
              { title: T('50 colleagues behind one office IP', 'Tek ofis IP\'si arkasında 50 çalışan'), broken: bad(T('They exhaust one shared quota', 'Tek ortak kotayı tüketiyorlar')), fixed: good(T('Each user has their own 300 / min', 'Her kullanıcının kendi 300 / dk\'sı var')) },
            ],
          },
        },
        takeaways: [
          { title: T('Overwrite, don\'t append', 'Ekleme, ez'), text: T('With one proxy in front, <code>$remote_addr</code> is the only value worth passing on.', 'Önde tek proxy varken iletilmeye değer tek değer <code>$remote_addr</code>.') },
          { title: T('Never parse it by hand', 'Asla elle parse etme'), text: T('<code>trust proxy</code> + <code>req.ip</code> does it right; hand-written splits pick the wrong end.', '<code>trust proxy</code> + <code>req.ip</code> doğru yapar; elle yazılan split yanlış ucu seçer.') },
          { title: T('User or IP, not both', 'Kullanıcı ya da IP, ikisi birden değil'), text: T('Count logged-in users by id and anonymous ones by IP.', 'Girişlileri id\'ye, anonimleri IP\'ye göre say.') },
        ],
      },

      {
        id: 'request-id',
        title: T('Traceable anonymous requests', 'İzlenebilir anonim istekler'),
        problem: T('"I couldn\'t submit the form at 10." The only log line was <code>ERROR Validation failed</code>. No request id, no actor type, raw IPs in the audit table.', '"Saat 10\'da formu gönderemedim." Tek log satırı <code>ERROR Validation failed</code> idi. Request id yok, aktör tipi yok, audit tablosunda ham IP\'ler.'),
        stacks: {
          nest: {
            file: 'audit/audit.service.ts',
            lang: 'typescript',
            broken: `
this.logger.error('Validation failed');

await this.audit.insert({
  userId: req.user?.id,             // undefined for anonymous: indistinguishable from a bug ||| anonimde undefined: bir bug'dan ayırt edilemez
  action: 'FORM_SUBMIT',
  ip: req.headers['x-forwarded-for'],   // raw and client-controlled ||| ham ve istemci kontrolünde
  at: new Date(),
});`,
            fixed: `
// nestjs-cls: one id per request, available everywhere without passing it around. ||| nestjs-cls: istek başına tek id, taşımadan her yerde erişilebilir.
ClsModule.forRoot({ global: true, middleware: { mount: true, generateId: true,
  idGenerator: (req) => (req.headers['x-request-id'] as string) ?? randomUUID() } });
// interceptor: res.setHeader('x-request-id', cls.getId())  → shown in the UI error ||| arayüzdeki hatada görünür

this.logger.error({ msg: 'Validation failed', requestId: this.cls.getId(), fields: errors.map((e) => e.property) });

await this.audit.insert({
  requestId: this.cls.getId(),
  actorType: user?.id ? 'user' : 'anonymous',      // 'user' | 'anonymous' | 'system' | 'api-key'
  actorId: user?.id ?? null,
  action: 'FORM_SUBMIT',
  ipHash: createHmac('sha256', IP_SALT).update(req.ip).digest('hex'),  // same person? yes. which IP? no. ||| aynı kişi mi? evet. hangi IP? hayır.
  at: new Date(),
});`,
            derived: [
              { title: T('User sends a screenshot of the error', 'Kullanıcı hatanın ekran görüntüsünü gönderiyor'), broken: bad(T('Search ≈ 40,000 lines around 10:00', '10:00 civarındaki ≈ 40.000 satırda arama')), fixed: good(T('Screenshot shows <code>req 7f3c…</code> → 1 request, all its log lines', 'Ekran görüntüsünde <code>req 7f3c…</code> → 1 istek, tüm log satırları')) },
              { title: T('Audit query: "actions by anonymous visitors"', 'Audit sorgusu: "anonim ziyaretçilerin işlemleri"'), broken: bad(T('<code>userId IS NULL</code> also matches bugs and system jobs', '<code>userId IS NULL</code> bug\'ları ve sistem işlerini de yakalıyor')), fixed: good(T('<code>actorType = \'anonymous\'</code>', '<code>actorType = \'anonymous\'</code>')) },
              { title: T('Data-protection request: delete stored IPs', 'Veri koruma talebi: saklanan IP\'leri sil'), broken: bad(T('Raw IPs in years of audit rows', 'Yıllarca audit satırında ham IP')), fixed: good(T('Only salted hashes kept long term', 'Uzun vadede sadece tuzlanmış hash')) },
            ],
          },
        },
        takeaways: [
          { title: T('Show the id to the user', 'Id\'yi kullanıcıya göster'), text: T('"Error, reference 7f3c" turns a vague complaint into one log query.', '"Hata, referans 7f3c" belirsiz bir şikâyeti tek bir log sorgusuna çevirir.') },
          { title: T('Name the actor type', 'Aktör tipini adlandır'), text: T('Anonymous, user, system and API key are different stories; <code>null</code> can\'t tell them apart.', 'Anonim, kullanıcı, sistem ve API anahtarı farklı hikâyeler; <code>null</code> bunları ayıramaz.') },
          { title: T('Hash for the long run', 'Uzun vade için hash'), text: T('Raw IP for 30–90 days for abuse work, a salted hash after that.', 'Kötüye kullanım incelemesi için 30-90 gün ham IP, sonrasında tuzlanmış hash.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F05 = {
    identity: {
      whatIf: [
        T('One changed header leaks a whole company\'s customer list; in a multi-tenant product that\'s the worst incident you can have.', 'Değiştirilen tek bir header bir şirketin tüm müşteri listesini sızdırır; çok kiracılı bir üründe yaşanabilecek en kötü olay budur.'),
        T('Audit records written with client-supplied ids prove nothing in a dispute.', 'İstemcinin verdiği id\'lerle yazılan audit kayıtları bir anlaşmazlıkta hiçbir şey kanıtlamaz.'),
      ],
      logs: { nest: { broken: ['> GET /customers  Bearer <tenant A>  X-Tenant-Id: B', 'i 200 (48 customers of tenant B)'], fixed: ['> GET /customers  Bearer <tenant A>  X-Tenant-Id: B', 'i 200 (31 customers of tenant A; header ignored)'] } },
    },
    'global-guard': {
      whatIf: [
        T('The first person to find the forgotten endpoint is usually not on your team.', 'Unutulan ucu ilk bulan kişi genellikle senin ekibinden olmaz.'),
        T('You can\'t answer "which endpoints are public?" without reading every controller.', '"Hangi uçlar herkese açık?" sorusunu her controller\'ı okumadan cevaplayamazsın.'),
      ],
      logs: { nest: { broken: ['> curl /exports/customers.csv   (no token)', 'i 200 text/csv 2.3 MB'], fixed: ['> curl /exports/customers.csv   (no token)', 'w 401 Unauthorized'] } },
    },
    'client-ip': {
      whatIf: [
        T('Login rate limiting does nothing against a script; password guessing runs at full speed.', 'Giriş rate limit\'i bir script\'e karşı hiçbir şey yapmaz; şifre tahmini tam hızda çalışır.'),
        T('Abuse investigations follow fake IPs that the attacker chose.', 'Kötüye kullanım incelemeleri saldırganın seçtiği sahte IP\'lerin peşine düşer.'),
      ],
      logs: { nest: { broken: ['> POST /auth/login ×1000 (XFF rotating)', 'i tracker ip:10.0.0.1 … ip:10.0.3.231 (1000 buckets, 1 hit each)'], fixed: ['> POST /auth/login ×1000 (XFF rotating)', 'i tracker ip:85.10.x.x', 'w 429 after 20 requests'] } },
    },
    'request-id': {
      whatIf: [
        T('Anonymous users\' problems never get fixed, because they can never be found.', 'Anonim kullanıcıların sorunları hiç düzeltilmez, çünkü hiç bulunamazlar.'),
        T('Years of raw IPs turn the audit table into a data-protection liability.', 'Yıllarca biriken ham IP\'ler audit tablosunu bir veri koruma yüküne çevirir.'),
      ],
      logs: { nest: { broken: ['e [10:03:11] ERROR Validation failed'], fixed: ['e {"level":"error","msg":"Validation failed","requestId":"7f3c…","fields":["phone"]}', 'i audit {requestId:"7f3c…", actorType:"anonymous", ipHash:"a91e…"}'] } },
    },
  };
})();
