/* Field note F08: Invisible limits between layers (nginx header buffer 502 + body limits). Week 35. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F08',
    kind: 'field',
    weeks: ['35'],
    title: T('Proxy Buffer Limits & Data-Dependent Failure', 'Proxy Buffer Limitleri ve Veriye Bağımlı Hata'),
    summary: T(
      'A 502 for only <code>customer</code>/<code>provider</code> users with "remember me", only in production: the token carried a company list, the cookie hit 9 KB, nginx\'s 8 KB header buffer refused it. Then a 12 MB upload failed with "unexpected end of form". Neither request ever reached the app.',
      'Sadece "beni hatırla" işaretleyen <code>customer</code>/<code>provider</code> kullanıcılarına, sadece canlıda 502: token bir firma listesi taşıyordu, çerez 9 KB\'a çıktı, nginx\'in 8 KB\'lık başlık tamponu reddetti. Sonra 12 MB\'lık bir yükleme "unexpected end of form" ile düştü. İki istek de uygulamaya hiç ulaşmadı.',
    ),
    rule: T(
      'No line in the app log means the request never arrived: check the proxy logs and the status code. Keep tokens fixed-size (identity, not data). Big files go straight to storage with a presigned URL. Know the limits of every layer; the smallest one wins.',
      'Uygulama log\'unda satır yoksa istek hiç gelmemiştir: proxy log\'larına ve durum koduna bak. Token\'ı sabit boyutlu tut (kimlik, veri değil). Büyük dosyalar imzalı URL ile doğrudan depolamaya gider. Her katmanın sınırını bil; en küçüğü kazanır.',
    ),

    topics: [
      {
        id: 'header-size',
        title: T('A cookie too big for nginx', 'nginx\'e sığmayan çerez'),
        problem: T('The access token embedded every company a customer could access. With "remember me" adding a second long-lived cookie, the <code>Cookie</code> header reached ≈ 9 KB, over nginx\'s 8 KB per-header buffer.', 'Access token, müşterinin erişebildiği her firmayı içine gömüyordu. "Beni hatırla" ikinci bir uzun ömürlü çerez ekleyince <code>Cookie</code> başlığı ≈ 9 KB\'a çıktı; nginx\'in başlık başına 8 KB\'lık tamponunu aştı.'),
        stacks: {
          nest: {
            file: 'auth/token.service.ts',
            lang: 'typescript',
            broken: `
issueAccessToken(user: User) {
  return this.jwt.sign({
    sub: user.id,
    role: user.role,
    // Grows with the data: 40 companies today, 60 next quarter. ||| Veriyle büyüyor: bugün 40 firma, gelecek çeyrek 60.
    companies: user.companies.map((c) => ({ id: c.id, name: c.name, perms: c.permissions })),
    profile: { fullName: user.fullName, avatarUrl: user.avatarUrl, theme: user.theme },
  }, { expiresIn: '15m' });
}`,
            fixed: `
issueAccessToken(user: User, familyId: string) {
  // Fixed size: identity only. ≈ 300 bytes for every role. ||| Sabit boyut: sadece kimlik. Her rol için ≈ 300 bayt.
  return this.jwt.sign({ sub: user.id, fid: familyId, role: user.role }, { expiresIn: '15m' });
}

// The guard loads the list from the server side when a route needs it. ||| Bir route ihtiyaç duyunca guard listeyi sunucu tarafından yükler.
async companiesOf(userId: string): Promise<string[]> {
  const cached = await this.redis.smembers(\`user:\${userId}:companies\`);
  if (cached.length) return cached;
  const ids = (await this.repo.companyIdsFor(userId));
  if (ids.length) await this.redis.multi().sadd(\`user:\${userId}:companies\`, ...ids).expire(\`user:\${userId}:companies\`, 300).exec();
  return ids;
}`,
            derived: [
              { title: T('<code>customer</code> with 40 companies + "remember me"', '40 firmalı <code>customer</code> + "beni hatırla"'), broken: crash(T('Cookie ≈ 9 KB → nginx 400/502, app log empty', 'Çerez ≈ 9 KB → nginx 400/502, uygulama log\'u boş')), fixed: good(T('Cookie ≈ 1.1 KB → 200', 'Çerez ≈ 1,1 KB → 200')) },
              { title: T('Same customer adds 20 more companies next quarter', 'Aynı müşteri gelecek çeyrek 20 firma daha ekliyor'), broken: crash(T('Breaks again even after raising the buffer to 16 KB', 'Tampon 16 KB\'a çıkarılsa bile yeniden kırılıyor')), fixed: good(T('Token size unchanged', 'Token boyutu değişmiyor')) },
              { title: T('<code>admin</code> ("all")', '<code>admin</code> ("hepsi")'), broken: good(T('Small token, works (that\'s why it was confusing)', 'Küçük token, çalışıyor (kafa karıştıran da buydu)')), fixed: good(T('Small token, works', 'Küçük token, çalışıyor')) },
            ],
          },
          nginx: {
            file: 'nginx/nginx.conf',
            lang: 'nginx',
            broken: `
http {
    # Defaults: 4 buffers of 8 KB. One header must fit in ONE buffer. ||| Varsayılanlar: 4 × 8 KB. Tek bir başlık TEK bir tampona sığmalı.
    large_client_header_buffers 4 8k;
    # proxy_buffer_size left at 4k/8k: big Set-Cookie responses also fail ||| proxy_buffer_size 4k/8k bırakılmış: büyük Set-Cookie cevapları da düşer
}`,
            fixed: `
http {
    # Incoming REQUEST headers (cookies). A safety margin, not the fix. ||| Gelen İSTEK başlıkları (çerezler). Bir güvenlik payı, çözüm değil.
    large_client_header_buffers 4 16k;

    # Headers of the APP'S RESPONSE (Set-Cookie). A different setting! ||| UYGULAMANIN CEVABININ başlıkları (Set-Cookie). Farklı bir ayar!
    proxy_buffer_size 16k;
    proxy_buffers     8 16k;

    # Know where the evidence lives. ||| Kanıtın nerede durduğunu bil.
    error_log /var/log/nginx/error.log warn;
}`,
            derived: [
              { title: T('9 KB cookie header', '9 KB çerez başlığı'), broken: crash(T('Rejected before the app; only nginx\'s error log knows', 'Uygulamadan önce reddediliyor; sadece nginx error log\'u biliyor')), fixed: good(T('Accepted (and the token fix keeps it far from the limit)', 'Kabul ediliyor (token düzeltmesi de sınırdan uzak tutuyor)')) },
            ],
          },
        },
        takeaways: [
          { title: T('"Only some users" → look at their data', '"Sadece bazı kullanıcılar" → verilerine bak'), text: T('Same code for everyone means the difference is in the data: a longer list, a bigger field.', 'Herkes için aynı kod, farkın veride olduğu demektir: daha uzun bir liste, daha büyük bir alan.') },
          { title: T('A token is an ID card', 'Token bir kimlik kartıdır'), text: T('Nothing in it should grow with the data. Lists live on the server.', 'İçinde veriyle büyüyen hiçbir şey olmamalı. Listeler sunucuda yaşar.') },
          { title: T('Buffer = postpone, token = fix', 'Tampon = ertele, token = düzelt'), text: T('Do both: the buffer saves production today, the small token stops the bug from coming back.', 'İkisini de yap: tampon bugün canlıyı kurtarır, küçük token bug\'ın geri gelmesini durdurur.') },
        ],
      },

      {
        id: 'body-size',
        title: T('"unexpected end of form"', '"unexpected end of form"'),
        problem: T('Uploads went through the API: browser → nginx → Next.js → API → S3. A 12 MB file was cut off by a 10 MB limit in the chain, and the parser reported the half body as a broken form.', 'Yüklemeler API üzerinden gidiyordu: tarayıcı → nginx → Next.js → API → S3. 12 MB\'lık bir dosya zincirdeki 10 MB\'lık bir sınırda kesildi ve parser yarım gövdeyi bozuk form olarak raporladı.'),
        stacks: {
          nest: {
            file: 'files/files.controller.ts',
            lang: 'typescript',
            broken: `
@Post('upload')
@UseInterceptors(FileInterceptor('file'))          // whole file buffered in memory ||| tüm dosya bellekte
async upload(@UploadedFile() file: Express.Multer.File, @CurrentUser() user: AuthUser) {
  // Every layer in front has its own body limit; the smallest one decides. ||| Öndeki her katmanın kendi gövde sınırı var; en küçüğü karar verir.
  await this.s3.putObject({ Key: \`\${user.tenantId}/\${file.originalname}\`, Body: file.buffer });
  return { ok: true };
}`,
            fixed: `
const MAX_BYTES = 50 * 1024 * 1024;
const ALLOWED = ['application/pdf', 'image/png', 'image/jpeg'];

// The server only grants permission; the file goes straight to storage. ||| Sunucu sadece izin veriyor; dosya doğrudan depolamaya gidiyor.
@Post('upload-url')
async uploadUrl(@Body() dto: { name: string; size: number; type: string }, @CurrentUser() user: AuthUser) {
  if (dto.size > MAX_BYTES) throw new BadRequestException({ code: 'FILE_TOO_LARGE', max: MAX_BYTES });
  if (!ALLOWED.includes(dto.type)) throw new BadRequestException({ code: 'FILE_TYPE_NOT_ALLOWED' });
  const key = \`\${user.tenantId}/\${randomUUID()}\`;
  const url = await getSignedUrl(this.s3, new PutObjectCommand({
    Bucket: BUCKET, Key: key, ContentType: dto.type, ContentLength: dto.size,   // storage enforces these ||| depolama bunları zorlar
  }), { expiresIn: 300 });
  return { url, key };                     // browser PUTs the file to url ||| tarayıcı dosyayı url'ye PUT eder
}`,
            derived: [
              { title: T('12 MB PDF', '12 MB PDF'), broken: crash(T('"unexpected end of form" (blames the form)', '"unexpected end of form" (formu suçluyor)')), fixed: good(T('Uploaded directly to S3', 'Doğrudan S3\'e yüklendi')) },
              { title: T('10 people upload 12 MB at once', '10 kişi aynı anda 12 MB yüklüyor'), broken: bad(T('≈ 120 MB in API memory, workers tied up', 'API belleğinde ≈ 120 MB, işçiler meşgul')), fixed: good(T('≈ 0 in API memory; only 10 tiny JSON requests', 'API belleğinde ≈ 0; sadece 10 küçük JSON isteği')) },
              { title: T('60 MB file', '60 MB dosya'), broken: bad(T('Cut somewhere in the chain, confusing error', 'Zincirde bir yerde kesiliyor, kafa karıştırıcı hata')), fixed: good(T('400 <code>FILE_TOO_LARGE</code> before anything is sent', 'Hiçbir şey gönderilmeden 400 <code>FILE_TOO_LARGE</code>')) },
            ],
          },
          nginx: {
            file: 'nginx/conf.d/app.conf',
            lang: 'nginx',
            broken: `
server {
    # client_max_body_size not set: default 1 MB on this server, ||| client_max_body_size yok: bu sunucuda varsayılan 1 MB,
    # 10m set in another file for /api only, nobody remembers which. ||| başka bir dosyada sadece /api için 10m, kimse hangisi olduğunu hatırlamıyor.
    location /api/ { client_max_body_size 10m; proxy_pass http://api:3000; }
    location /      { proxy_pass http://web:3000; }
}`,
            fixed: `
server {
    # One documented, explicit value per location. ||| Konum başına tek, belgelenmiş, açık bir değer.
    client_max_body_size 2m;                       # JSON, forms ||| JSON, formlar
    location /api/ {
        proxy_pass http://api:3000;
        proxy_read_timeout 30s;                    # long reports go to a queue, not a longer timeout ||| uzun raporlar kuyruğa, daha uzun timeout'a değil
    }
    location / { proxy_pass http://web:3000; }
    # Files never pass through here: presigned URL → S3. ||| Dosyalar buradan hiç geçmez: imzalı URL → S3.
}`,
            derived: [
              { title: T('A 3 MB JSON import', '3 MB\'lık bir JSON içe aktarma'), broken: bad(T('413 on / but fine on /api: depends on the path', '/\'da 413 ama /api\'de sorunsuz: yola bağlı')), fixed: good(T('413 with a documented 2 MB limit everywhere', 'Her yerde belgelenmiş 2 MB sınırıyla 413')) },
            ],
          },
        },
        takeaways: [
          { title: T('The message describes the result', 'Mesaj sonucu anlatır'), text: T('"End of form" meant "something cut the body", not "your form is wrong".', '"End of form", "formun yanlış" değil "bir şey gövdeyi kesti" demekti.') },
          { title: T('Change the condition', 'Koşulu değiştir'), text: T('Trying a 5 MB file found the cause faster than reading the code again.', '5 MB\'lık bir dosyayla denemek, kodu yeniden okumaktan daha hızlı sebebi buldu.') },
          { title: T('Don\'t carry big files', 'Büyük dosyaları taşıma'), text: T('Presigned URLs keep files out of your server\'s memory and out of every proxy limit.', 'İmzalı URL\'ler dosyaları sunucunun belleğinden ve her proxy sınırından uzak tutar.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F08 = {
    'header-size': {
      whatIf: [
        T('Hours go into reading correct code, because the only evidence is in a log nobody opens.', 'Saatler doğru kodu okumaya gider, çünkü tek kanıt kimsenin açmadığı bir log\'dadır.'),
        T('Raising the buffer alone schedules the same incident for the day the biggest customer adds a few more companies.', 'Sadece tamponu büyütmek, aynı olayı en büyük müşterinin birkaç firma daha eklediği güne planlar.'),
      ],
      logs: {
        nest: { broken: ['> GET /customers (customer role, remember me)', '# app log: (nothing) ||| uygulama log\'u: (hiçbir şey)', 'e nginx error.log: client sent too long header line … while reading client request headers'], fixed: ['> GET /customers (customer role, remember me)', 'i Cookie: 1,094 bytes', 'i 200 (companies loaded from Redis, 0.4 ms)'] },
        nginx: { broken: ['e [info] client sent too long header line: "Cookie: at=eyJhbGciOi…" while reading client request headers'], fixed: ['i "GET /api/customers HTTP/1.1" 200'] },
      },
    },
    'body-size': {
      whatIf: [
        T('Every new layer (a CDN, a load balancer) adds one more limit, and the smallest one silently becomes the real one.', 'Her yeni katman (CDN, yük dengeleyici) bir sınır daha ekler ve en küçüğü sessizce gerçek sınır olur.'),
        T('A few simultaneous large uploads can push the API out of memory.', 'Aynı anda birkaç büyük yükleme API\'nin belleğini taşırabilir.'),
      ],
      logs: {
        nest: { broken: ['> POST /api/files/upload (12.4 MB)', 'e Error: Unexpected end of form', 'e nginx: client intended to send too large body: 13002113 bytes'], fixed: ['> POST /api/files/upload-url {size: 13002113, type: "application/pdf"}', 'i 200 {url: "https://bucket.s3…X-Amz-Signature=…", expires: 300}', 'i browser PUT → S3 200 (API not involved)'] },
      },
    },
  };
})();
