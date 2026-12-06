/* Field note F01: Refresh token race & Redis atomicity. Static results; texts { en, tr }; comments "EN ||| TR".
 * Texts in problem/title/result/takeaway fields are HTML: write "<" as "&lt;". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F01',
    kind: 'field',
    weeks: ['34'],
    title: T('Refresh Token Rotation Race', 'Refresh Token Rotation Race (Yenileme Yarışı)'),
    summary: T(
      'Users were logged out at random. Three requests got a 401 at the same moment, all three called refresh with the same token, Redis said "valid" to each, and the guard decided one of the two new tokens was stolen.',
      'Kullanıcılar rastgele logout oluyordu. Üç istek aynı anda 401 aldı, üçü de aynı token\'la refresh çağırdı, Redis hepsine "geçerli" dedi ve guard iki yeni token\'dan birinin çalındığına karar verdi.',
    ),
    rule: T(
      'Make "check + cancel + write" one atomic step (a Lua script or a single command). Inside a short grace window, give the loser the winner\'s answer. Compare session revocation, never token text. Single-flight refresh on the client.',
      '"Kontrol et + iptal et + yaz" işlemini tek atomik adım yap (Lua script ya da tek komut). Kısa bir tolerans penceresinde kaybedene kazananın cevabını ver. Token metnini değil, oturumun iptal edilip edilmediğini kontrol et. İstemcide refresh\'i tek uçuşa indir.',
    ),

    topics: [
      {
        id: 'rotate',
        title: T('Atomic rotation & grace window', 'Atomik döndürme ve tolerans penceresi'),
        problem: T(
          'Refresh reads the token from Redis, then writes the new pair a few milliseconds later. Two parallel refreshes both pass the read, both issue a pair, the last write wins, and the guard (which compares token text) logs out the user holding the other pair.',
          'Refresh, token\'ı Redis\'ten okuyor, yeni çifti birkaç milisaniye sonra yazıyor. Paralel iki refresh de okumayı geçiyor, ikisi de bir çift üretiyor, son yazan kazanıyor ve guard (token metnini karşılaştırıyor) diğer çifti tutan kullanıcıyı logout ediyor.',
        ),
        stacks: {
          nest: {
            file: 'auth/auth.service.ts',
            lang: 'typescript',
            broken: `
async refresh(oldToken: string) {
  // 1) CHECK ||| 1) KONTROL
  const raw = await this.redis.get(\`rt:\${oldToken}\`);
  if (!raw) throw new UnauthorizedException('TOKEN_REUSE_DETECTED');
  const session = JSON.parse(raw);

  // ---- GAP: a parallel request can run the GET above right now ---- ||| ---- BOŞLUK: paralel bir istek tam şu anda yukarıdaki GET'i çalıştırabilir ----

  // 2) WRITE: every caller creates its own pair ||| 2) YAZ: her çağıran kendi çiftini üretiyor
  const accessToken = this.jwt.sign({ sub: session.userId }, { expiresIn: '15m' });
  const refreshToken = this.jwt.sign({ sub: session.userId }, { expiresIn: '7d' });
  await this.redis.del(\`rt:\${oldToken}\`);
  await this.redis.set(\`rt:\${refreshToken}\`, raw, 'EX', 604800);
  // The guard compares the request's token with this exact text. ||| Guard isteğin token'ını tam olarak bu metinle karşılaştırıyor.
  await this.redis.set(\`session:\${session.userId}\`, accessToken);
  return { accessToken, refreshToken };
}`,
            fixed: `
// Runs inside Redis: nothing else can execute between these lines. ||| Redis'in içinde çalışır: bu satırların arasına başka hiçbir şey giremez.
const ROTATE_LUA = \`
local raw = redis.call('GET', KEYS[1])
if not raw then return cjson.encode({ ok = false }) end
local rec = cjson.decode(raw)
if rec.status == 'rotated' then
  -- lost the race, still inside the grace window: same answer as the winner ||| yarışı kaybetti, hâlâ pencerede: kazananla aynı cevap
  return cjson.encode({ ok = true, replayed = true, issued = rec.issued })
end
rec.status = 'rotated'
rec.issued = cjson.decode(ARGV[1])
redis.call('SET', KEYS[1], cjson.encode(rec), 'EX', tonumber(ARGV[2]))  -- grace: 20 s ||| pencere: 20 sn
return cjson.encode({ ok = true, replayed = false })\`;

async refresh(presented: string): Promise<IssuedPair> {
  const p = await this.jwt.verifyAsync(presented, { secret: REFRESH_SECRET });
  const candidate = this.issuePair(p.sub, p.fid);            // thrown away if we lose ||| kaybedersek çöpe gider
  const r = await this.redis.rotateRefresh(\`rt:\${p.jti}\`, JSON.stringify(candidate), '20');

  if (!r.ok) {                                                // old token outside the window ||| pencere dışında eski token
    await this.sessions.revokeFamily(p.fid);                  // real suspicion: kill the whole chain ||| gerçek şüphe: tüm zinciri kapat
    throw new UnauthorizedException('SESSION_EXPIRED');
  }
  if (r.replayed) return r.issued;                            // both callers get the SAME pair ||| iki çağıran da AYNI çifti alır
  await this.tokens.store(candidate.refreshJti, { userId: p.sub, familyId: p.fid });
  return candidate;
}

// Guard: verify the signature, then ask only "is this family revoked?" ||| Guard: imzayı doğrula, sonra sadece "bu aile iptal mi?" diye sor
if (await this.sessions.isFamilyRevoked(payload.fid)) throw new UnauthorizedException();`,
            derived: [
              { title: T('Page load: 3 requests get 401 at once, 3 parallel refreshes with RT1', 'Sayfa yüklenirken 3 istek aynı anda 401 alıyor, RT1 ile 3 paralel refresh'), broken: bad(T('3 different pairs issued, Redis keeps only the last', '3 farklı çift üretiliyor, Redis sadece sonuncuyu tutuyor')), fixed: good(T('1 pair issued; the other 2 calls get the <strong>same</strong> pair', '1 çift üretiliyor; diğer 2 çağrı <strong>aynı</strong> çifti alıyor')) },
              { title: T('Next request with the pair the browser happened to keep', 'Tarayıcının sakladığı çiftle gelen sonraki istek'), broken: crash(T('Guard: "text doesn\'t match, stolen" → <strong>logout</strong>', 'Guard: "metin tutmuyor, çalınmış" → <strong>logout</strong>'), T('≈ 2 of 3 races end in logout', '≈ 3 yarışın 2\'si logout ile bitiyor')), fixed: good(T('Signature valid, family not revoked → 200', 'İmza geçerli, aile iptal değil → 200')) },
              { title: T('Same user on web and mobile', 'Aynı kullanıcı web ve mobilde'), broken: bad(T('One session per user: logging in on mobile kills web', 'Kullanıcı başına tek oturum: mobilde giriş web\'i düşürüyor')), fixed: good(T('Each login is its own family; both work', 'Her giriş ayrı bir aile; ikisi de çalışıyor')) },
              { title: T('Old RT1 used again 5 minutes later (a real copy)', 'Eski RT1 5 dakika sonra tekrar kullanılıyor (gerçek kopya)'), broken: bad(T('Rejected, but only that request; the thief\'s new pair keeps working', 'Reddediliyor ama sadece o istek; hırsızın yeni çifti çalışmaya devam ediyor')), fixed: good(T('Outside the window → whole family revoked, warning logged', 'Pencere dışında → tüm aile iptal, uyarı log\'lanıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('The race was in the gap', 'Yarış boşluktaydı'), text: T('Each Redis command was correct. The bug lived between <code>GET</code> and <code>SET</code>, where another request could look at the same record.', 'Her Redis komutu doğruydu. Bug, başka bir isteğin aynı kayda bakabildiği <code>GET</code> ile <code>SET</code> arasındaki boşluktaydı.') },
          { title: T('Keep reuse detection, teach it timing', 'Reuse detection kalsın, zamanlamayı öğret'), text: T('Within 20 s, a second use is the same user\'s parallel request: answer it. After that, it\'s suspicious: revoke the family.', '20 saniye içinde ikinci kullanım aynı kullanıcının paralel isteğidir: cevap ver. Sonrasında şüphelidir: aileyi iptal et.') },
          { title: T('Signed tokens don\'t need text comparison', 'İmzalı token metin karşılaştırması istemez'), text: T('A valid signature already proves "we issued it". Redis only needs a revocation list.', 'Geçerli imza zaten "bunu biz ürettik" der. Redis\'e sadece iptal listesi lazım.') },
        ],
      },

      {
        id: 'redis-rmw',
        title: T('Read-modify-write in Redis', 'Redis\'te oku-değiştir-yaz'),
        problem: T(
          '"Redis is single-threaded, so there are no races." Each command is atomic, but three commands in a row are not. OTP checks, rate-limit counters and lock releases all had a read, a decision and a write as separate commands.',
          '"Redis tek iş parçacıklı, yarış olmaz." Her komut atomik, ama arka arkaya üç komut değil. OTP kontrolü, rate limit sayacı ve kilit bırakma; hepsinde okuma, karar ve yazma ayrı komutlardı.',
        ),
        stacks: {
          nest: {
            file: 'common/redis-patterns.ts',
            lang: 'typescript',
            broken: `
// OTP: two requests with the same code can both pass. ||| OTP: aynı kodla gelen iki istek de geçebilir.
async consumeOtp(userId: string, code: string) {
  const stored = await this.redis.get(\`otp:\${userId}\`);
  if (stored !== code) return false;
  await this.redis.del(\`otp:\${userId}\`);          // gap ||| boşluk
  return true;
}

// Rate limit: if the process dies between the two, the key never expires. ||| Rate limit: süreç ikisinin arasında ölürse anahtar hiç sona ermez.
const n = await this.redis.incr(\`rl:\${key}\`);
if (n === 1) await this.redis.expire(\`rl:\${key}\`, 60);

// "Transaction": the GET runs OUTSIDE the MULTI, the decision isn't protected. ||| "Transaction": GET, MULTI'nin DIŞINDA çalışıyor, karar korunmuyor.
const value = await this.redis.get(key);
if (value === 'active') await this.redis.multi().set(key, 'used').exec();

// Lock release: deletes whoever holds the lock now, maybe not us. ||| Kilit bırakma: kilidi şu an kim tutuyorsa onu siler, belki biz değiliz.
await this.redis.del(\`lock:\${name}\`);`,
            fixed: `
// OTP: one command reads and deletes. Only one caller can get the value. ||| OTP: tek komut okur ve siler. Değeri sadece bir çağıran alabilir.
async consumeOtp(userId: string, code: string) {
  return (await this.redis.getdel(\`otp:\${userId}\`)) === code;
}

// Rate limit: INCR + EXPIRE inside one Lua script. ||| Rate limit: INCR + EXPIRE tek Lua script içinde.
const RATE_LUA = \`
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n\`;

// A decision based on a value: Lua, not MULTI. ||| Bir değere bakarak karar: MULTI değil, Lua.
const USE_LUA = \`
if redis.call('GET', KEYS[1]) == 'active' then return redis.call('SET', KEYS[1], 'used') end
return nil\`;

// Lock: random owner value, delete only if it's still ours. ||| Kilit: rastgele sahiplik değeri, sadece hâlâ bizimse sil.
const token = randomUUID();
if ((await this.redis.set(\`lock:\${name}\`, token, 'PX', 30_000, 'NX')) !== 'OK') return null; // busy: fail fast ||| meşgul: hızlı hata
try { return await fn(); }
finally { await this.redis.releaseLock(\`lock:\${name}\`, token); } // GET == token ? DEL : 0`,
            derived: [
              { title: T('Same OTP sent twice within 5 ms', 'Aynı OTP 5 ms içinde iki kez gönderiliyor'), broken: bad(T('Both return <code>true</code>: one code, two logins', 'İkisi de <code>true</code> dönüyor: bir kod, iki giriş')), fixed: good(T('First gets the code, second gets <code>null</code>', 'İlki kodu alıyor, ikincisi <code>null</code>')) },
              { title: T('Process killed right after INCR', 'Süreç INCR\'den hemen sonra öldürülüyor'), broken: crash(T('Counter without TTL: user is <strong>rate-limited forever</strong>', 'TTL\'siz sayaç: kullanıcı <strong>sonsuza kadar limitte</strong>')), fixed: good(T('Both commands or neither: key expires after 60 s', 'İki komut da ya da hiçbiri: anahtar 60 sn sonra siliniyor')) },
              { title: T('Job outlives its 30 s lock, another worker takes the lock', 'İş 30 sn\'lik kilidinden uzun sürüyor, başka bir worker kilidi alıyor'), broken: bad(T('First worker finishes and deletes the second worker\'s lock', 'İlk worker bitince ikinci worker\'ın kilidini siliyor')), fixed: good(T('Owner check fails, the other lock stays', 'Sahiplik kontrolü tutmuyor, diğer kilit kalıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('First ask: is one command enough?', 'Önce sor: tek komut yeter mi?'), text: T('<code>GETDEL</code>, <code>SET NX</code>, <code>INCR</code> cover most cases with a one-line change.', '<code>GETDEL</code>, <code>SET NX</code>, <code>INCR</code> çoğu durumu tek satırlık değişiklikle çözer.') },
          { title: T('A decision needs Lua', 'Karar varsa Lua'), text: T('<code>MULTI</code> can\'t read a value and decide in the middle. Keep scripts short; Redis runs one at a time.', '<code>MULTI</code> ortada bir değer okuyup karar veremez. Script\'leri kısa tut; Redis tek tek çalıştırır.') },
          { title: T('A Redis lock is for efficiency', 'Redis kilidi verimlilik içindir'), text: T('Use it to avoid doing work twice. If doing it twice loses money, the guarantee must come from the database.', 'İşi iki kez yapmamak için kullan. İki kez yapmak para kaybettiriyorsa garanti veritabanından gelmeli.') },
        ],
      },

      {
        id: 'single-flight',
        title: T('Single-flight refresh on the client', 'İstemcide tek uçuşlu refresh'),
        problem: T(
          'The axios interceptor called refresh on every 401. A page with five parallel requests sent five refreshes with the same token, which is exactly the input that triggers the race on the server.',
          'Axios interceptor her 401\'de refresh çağırıyordu. Beş paralel isteği olan bir sayfa aynı token\'la beş refresh gönderiyordu; bu da sunucudaki yarışı tetikleyen girdinin ta kendisi.',
        ),
        stacks: {
          react: {
            file: 'lib/api-client.ts',
            lang: 'typescript',
            broken: `
api.interceptors.response.use(undefined, async (error) => {
  if (error.response?.status === 401) {
    // Every failed request starts its own refresh. ||| Her başarısız istek kendi refresh'ini başlatıyor.
    const r = await api.post('/auth/refresh', { refreshToken: store.refreshToken });
    store.setTokens(r.data);
    error.config.headers.Authorization = \`Bearer \${r.data.accessToken}\`;
    return api(error.config);   // and a 401 here loops forever ||| ve burada 401 gelirse sonsuz döngü
  }
  return Promise.reject(error);
});`,
            fixed: `
let refreshInFlight: Promise<string> | null = null;

function refreshOnce(): Promise<string> {
  // If a refresh is already flying, wait for it instead of starting another. ||| Zaten bir refresh uçuyorsa yenisini başlatma, onu bekle.
  refreshInFlight ??= api
    .post('/auth/refresh', { refreshToken: store.refreshToken })
    .then((r) => { store.setTokens(r.data); return r.data.accessToken; })
    .finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

api.interceptors.response.use(undefined, async (error) => {
  const cfg = error.config;
  if (error.response?.status === 401 && !cfg._retried) {
    cfg._retried = true;                     // retry once, never loop ||| bir kez dene, asla döngüye girme
    cfg.headers.Authorization = \`Bearer \${await refreshOnce()}\`;
    return api(cfg);
  }
  return Promise.reject(error);
});
// Two tabs still refresh separately: the server fix (atomic + grace) is what makes that safe. ||| İki sekme yine ayrı refresh eder: bunu güvenli yapan sunucudaki düzeltme (atomik + pencere).`,
            derived: [
              { title: T('5 parallel requests hit 401', '5 paralel istek 401 alıyor'), broken: bad(T('5 refresh calls with the same token', 'Aynı token\'la 5 refresh çağrısı')), fixed: good(T('1 refresh call; 4 requests wait for its promise', '1 refresh çağrısı; 4 istek onun promise\'ini bekliyor')) },
              { title: T('Refresh itself returns 401 (session really expired)', 'Refresh\'in kendisi 401 dönüyor (oturum gerçekten bitmiş)'), broken: crash(T('Interceptor retries forever', 'Interceptor sonsuza kadar tekrar deniyor')), fixed: good(T('One retry, then a clean redirect to login', 'Bir deneme, sonra temiz bir login yönlendirmesi')) },
              { title: T('Two tabs open', 'İki sekme açık'), broken: bad(T('2+ refreshes per tab', 'Sekme başına 2+ refresh')), fixed: good(T('1 per tab; the server\'s grace window makes the 2 safe', 'Sekme başına 1; sunucunun penceresi bu 2\'yi güvenli kılıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Share the promise, not the result', 'Sonucu değil, promise\'i paylaş'), text: T('Store the in-flight promise; everyone who arrives during the flight awaits the same one.', 'Uçuştaki promise\'i sakla; uçuş sırasında gelen herkes aynısını bekler.') },
          { title: T('The client fix reduces traffic', 'İstemci düzeltmesi trafiği azaltır'), text: T('It can\'t see other tabs or devices, so it can\'t be the correctness fix.', 'Diğer sekmeleri ve cihazları göremez, bu yüzden doğruluk düzeltmesi olamaz.') },
          { title: T('Write the guard test', 'Nöbetçi testi yaz'), text: T('<code>Promise.all([refresh(rt), refresh(rt)])</code>: both must succeed with the same pair.', '<code>Promise.all([refresh(rt), refresh(rt)])</code>: ikisi de başarılı olmalı ve aynı çifti almalı.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F01 = {
    rotate: {
      whatIf: [
        T('Logouts look random, so they get blamed on "the network" or "the user\'s browser". The only log line, <code>TOKEN_REUSE_DETECTED</code>, sends you hunting for a thief who doesn\'t exist.', 'Logout\'lar rastgele görünür, "ağ" ya da "kullanıcının tarayıcısı" suçlanır. Tek log satırı olan <code>TOKEN_REUSE_DETECTED</code> seni var olmayan bir hırsızı aramaya gönderir.'),
        T('Turning reuse detection off "to fix it" removes your only defence against a real stolen refresh token.', 'Reuse detection\'ı "düzeltmek için" kapatmak, gerçekten çalınmış bir refresh token\'a karşı tek savunmanı kaldırır.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /auth/refresh  (rt=…9f3)  ×3 in 4 ms',
            'i issued pair a (jti 71c…)',
            'i issued pair b (jti 0de…)',
            'i issued pair c (jti b42…)',
            '> GET /customers  Bearer <pair a>',
            'w TOKEN_REUSE_DETECTED user=184',
            'e 401 → client logged out',
          ],
          fixed: [
            '> POST /auth/refresh  (rt=…9f3)  ×3 in 4 ms',
            'i rotate: won, issued pair a',
            'i rotate: replayed pair a (grace 20 s)',
            'i rotate: replayed pair a (grace 20 s)',
            '> GET /customers  Bearer <pair a>',
            'i 200',
          ],
        },
      },
    },
    'redis-rmw': {
      whatIf: [
        T('A one-time code can be used twice, which defeats the point of a one-time code.', 'Tek kullanımlık bir kod iki kez kullanılabilir; bu da tek kullanımlık kodun amacını boşa çıkarır.'),
        T('A counter with no expiry blocks one user forever, and nobody notices until they write to support.', 'Süresi olmayan bir sayaç bir kullanıcıyı sonsuza kadar engeller ve o kişi destek ekibine yazana kadar kimse fark etmez.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /otp/verify  code=482913  ×2',
            'i verified (req 1)',
            'i verified (req 2)',
            '> redis TTL rl:user:77',
            'e (integer) -1   # no expiry, counter stuck at 10/10 ||| süre yok, sayaç 10/10\'da takılı',
          ],
          fixed: [
            '> POST /otp/verify  code=482913  ×2',
            'i verified (req 1)',
            'w invalid or used code (req 2)',
            '> redis TTL rl:user:77',
            'i (integer) 41',
          ],
        },
      },
    },
    'single-flight': {
      whatIf: [
        T('Every page load after expiry fires several refreshes at once, which is the exact input that breaks a non-atomic server.', 'Süre dolduktan sonraki her sayfa yüklemesi aynı anda birkaç refresh atar; atomik olmayan bir sunucuyu bozan girdi tam olarak budur.'),
        T('Without a "retried once" flag, an expired session turns into an endless 401 → refresh → 401 loop.', '"Bir kez denendi" işareti olmadan, bitmiş bir oturum sonsuz bir 401 → refresh → 401 döngüsüne dönüşür.'),
      ],
      logs: {
        react: {
          broken: [
            '> GET /customers 401 · GET /notifications 401 · GET /me 401',
            'i POST /auth/refresh ×3',
          ],
          fixed: [
            '> GET /customers 401 · GET /notifications 401 · GET /me 401',
            'i POST /auth/refresh ×1 (2 waiting on the same promise)',
            'i retried 3 requests → 200',
          ],
        },
      },
    },
  };
})();
