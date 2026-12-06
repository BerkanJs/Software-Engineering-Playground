/* Case 17: Supply Chain & Threat Modeling. Static results; texts { en, tr }; comments "EN ||| TR".
 * Texts in problem/title/result/takeaway fields are HTML: write "<" as "&lt;". */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: '17',
    title: T('Supply Chain & Threat Modeling', 'Supply Chain ve Threat Modeling'),
    summary: T(
      'Most of the code in your application was written by strangers: hundreds of npm/NuGet packages, CDN scripts and CI actions, all running with your permissions. And most security holes in your own features could have been spotted in five minutes before writing them.',
      'Uygulamandaki kodun çoğunu yabancılar yazdı: yüzlerce npm/NuGet paketi, CDN script\'i ve CI action\'ı, hepsi senin yetkilerinle çalışıyor. Kendi özelliklerindeki güvenlik açıklarının çoğu da yazmadan önce beş dakikada fark edilebilirdi.',
    ),
    rule: T(
      'Pin every dependency with a lockfile and install only from it. Let a bot track vulnerabilities and updates. Add fewer packages, block install scripts, pin CI actions by SHA. Before building a feature, ask STRIDE\'s six questions.',
      'Her bağımlılığı lockfile ile sabitle ve sadece ondan kur. Açıkları ve güncellemeleri bir bot takip etsin. Daha az paket ekle, kurulum script\'lerini engelle, CI action\'larını SHA ile sabitle. Bir özelliği yazmadan önce STRIDE\'ın altı sorusunu sor.',
    ),

    topics: [
      {
        id: 'lockfile',
        title: T('Lockfiles & reproducible installs', 'Lockfile ve tekrarlanabilir kurulum'),
        problem: T(
          'The Docker build runs "npm install" and the lockfile isn\'t copied into the image. Every build resolves "^" ranges again, so a malicious version published an hour ago goes straight into production without anyone changing the code.',
          'Docker build "npm install" çalıştırıyor ve lockfile image\'a kopyalanmıyor. Her build "^" aralıklarını yeniden çözümlüyor; bir saat önce yayınlanmış zararlı bir sürüm, kimse kodu değiştirmeden doğrudan production\'a giriyor.',
        ),
        stacks: {
          nest: {
            file: 'Dockerfile',
            lang: 'dockerfile',
            broken: `
FROM node:22-alpine
WORKDIR /app
# Only package.json: versions are resolved again on every build. ||| Sadece package.json: sürümler her build'de yeniden çözümleniyor.
COPY package.json ./
RUN npm install
COPY . .
RUN npm run build
CMD ["node", "dist/main.js"]`,
            fixed: `
FROM node:22.11-alpine AS build
WORKDIR /app
# The lockfile pins every package (transitive too) and its hash. ||| Lockfile her paketi (dolaylılar dahil) ve hash'ini sabitliyor.
COPY package.json package-lock.json .npmrc ./
RUN npm ci                       # fails if package.json and the lockfile disagree ||| package.json ile lockfile uyuşmazsa hata verir
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22.11-alpine
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
CMD ["node", "dist/main.js"]`,
            derived: [
              { title: T('A hijacked patch version of a dependency is published at 10:00', 'Bir bağımlılığın ele geçirilmiş patch sürümü 10:00\'da yayınlanıyor'), broken: crash(T('The 10:40 deploy installs it → <strong>malware in production</strong>', '10:40 deploy\'u onu kuruyor → <strong>production\'da zararlı kod</strong>')), fixed: good(T('Lockfile still points to the old version + hash; nothing changes', 'Lockfile hâlâ eski sürümü + hash\'i gösteriyor; hiçbir şey değişmiyor')) },
              { title: T('Build the same commit twice, a month apart', 'Aynı commit\'i bir ay arayla iki kez build et'), broken: bad(T('≈ 37 packages resolve to different versions', '≈ 37 paket farklı sürüme çözümleniyor')), fixed: good(T('Byte-for-byte identical node_modules', 'Bayt bayt aynı node_modules')) },
              { title: T('package.json edited, lockfile forgotten', 'package.json düzenlendi, lockfile unutuldu'), broken: bad(T('Silently installs whatever matches', 'Eşleşen ne varsa sessizce kuruyor')), fixed: good(T('npm ci fails: "lock file out of sync"', 'npm ci hata veriyor: "lock file out of sync"')) },
            ],
          },
          dotnet: {
            file: 'Api.csproj',
            lang: 'xml',
            broken: `
<ItemGroup>
  <!-- Floating version: whatever 13.x is newest at restore time. ||| Kayan sürüm: restore anında en yeni 13.x ne ise. -->
  <PackageReference Include="Newtonsoft.Json" Version="13.*" />
  <PackageReference Include="Serilog.AspNetCore" Version="8.*" />
</ItemGroup>`,
            fixed: `
<PropertyGroup>
  <RestorePackagesWithLockFile>true</RestorePackagesWithLockFile>   <!-- writes packages.lock.json ||| packages.lock.json yazar -->
</PropertyGroup>
<ItemGroup>
  <!-- Exact versions, defined once in Directory.Packages.props. ||| Tam sürümler, Directory.Packages.props'ta tek yerde. -->
  <PackageReference Include="Newtonsoft.Json" />
  <PackageReference Include="Serilog.AspNetCore" />
</ItemGroup>
<!-- CI: dotnet restore --locked-mode   (fails if the lock file would change) ||| CI: dotnet restore --locked-mode   (lock dosyası değişecekse hata verir) -->`,
            derived: [
              { title: T('New 13.x published between two builds', 'İki build arasında yeni bir 13.x yayınlandı'), broken: bad(T('Second build ships a different version', 'İkinci build farklı bir sürüm yayınlıyor')), fixed: good(T('Locked: same version and content hash', 'Kilitli: aynı sürüm ve içerik hash\'i')) },
            ],
          },
          react: {
            file: '.github/workflows/ci.yml',
            lang: 'yaml',
            broken: `
- uses: actions/setup-node@v4
  with: { node-version: 22 }
# May rewrite package-lock.json in CI, and the build uses the rewritten one. ||| CI'da package-lock.json'u yeniden yazabilir ve build yeniden yazılanı kullanır.
- run: npm install
- run: npm run build`,
            fixed: `
- uses: actions/setup-node@v4
  with: { node-version: 22, cache: npm }
- run: npm ci --ignore-scripts      # exactly the lockfile, no install scripts ||| tam olarak lockfile, kurulum script'i yok
- run: npm run build
# .npmrc: save-exact=true, so new deps are added without "^". ||| .npmrc: save-exact=true; yeni bağımlılıklar "^" olmadan eklenir.`,
            derived: [
              { title: T('CI build of a PR', 'Bir PR\'ın CI build\'i'), broken: bad(T('Tests run against versions nobody reviewed', 'Testler kimsenin incelemediği sürümlere karşı çalışıyor')), fixed: good(T('Tests run against the reviewed lockfile', 'Testler incelenmiş lockfile\'a karşı çalışıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Commit the lockfile', 'Lockfile\'ı commit et'), text: T('It pins every package, transitive ones included, with a hash of its contents. Without it, every install is a new set of strangers\' code.', 'Her paketi, dolaylılar dahil, içeriğinin hash\'iyle sabitler. O olmadan her kurulum, yabancıların kodundan yeni bir settir.') },
          { title: T('npm ci, never npm install, in CI', 'CI\'da npm install değil, npm ci'), text: T('npm ci installs exactly the lockfile and fails on drift. The .NET equivalent is restore --locked-mode.', 'npm ci tam olarak lockfile\'ı kurar ve sapma olursa hata verir. .NET karşılığı restore --locked-mode.') },
          { title: T('Review lockfile diffs', 'Lockfile değişikliklerini incele'), text: T('A small PR with a huge lockfile change deserves a question. Nobody reads lockfiles, which is why attackers like them.', 'Lockfile\'ı çok değiştiren küçük bir PR bir soruyu hak eder. Kimse lockfile okumaz; saldırganların onu sevmesinin sebebi bu.') },
        ],
      },

      {
        id: 'audit',
        title: T('Known vulnerabilities & update bots', 'Bilinen açıklar ve güncelleme botları'),
        problem: T(
          'A critical vulnerability is published for a library the API uses in production. Nobody runs audits and dependencies haven\'t been touched for two years, so the fix needs three major upgrades at once and takes a week while the hole stays open.',
          'API\'nin production\'da kullandığı bir kütüphane için kritik bir açık yayınlanıyor. Kimse audit çalıştırmıyor ve bağımlılıklara iki yıldır dokunulmamış; düzeltme aynı anda üç major yükseltme gerektiriyor ve açık açıkken bir hafta sürüyor.',
        ),
        stacks: {
          nest: {
            file: '.github/workflows/ci.yml',
            lang: 'yaml',
            broken: `
jobs:
  test:
    steps:
      - run: npm ci
      - run: npm test
# No audit step. No update bot. ||| Audit adımı yok. Güncelleme botu yok.`,
            fixed: `
jobs:
  test:
    steps:
      - run: npm ci --ignore-scripts
      - run: npm test
      # Break the build only for high/critical issues in PRODUCTION deps. ||| Build'i sadece PRODUCTION bağımlılıklarındaki high/critical açıklarda kır.
      - run: npm audit --omit=dev --audit-level=high

# .github/dependabot.yml ||| .github/dependabot.yml
# version: 2
# updates:
#   - package-ecosystem: npm
#     directory: /
#     schedule: { interval: weekly }
#     cooldown: { default-days: 3 }              # skip versions younger than 3 days ||| 3 günden genç sürümleri atla
#     groups: { minor-and-patch: { update-types: [minor, patch] } }`,
            derived: [
              { title: T('Critical CVE published in a production dependency', 'Bir production bağımlılığında kritik CVE yayınlandı'), broken: crash(T('Noticed ≈ <strong>months</strong> later (or never)', '≈ <strong>aylar</strong> sonra fark ediliyor (ya da hiç)')), fixed: good(T('Dependabot PR within hours; CI shows it red', 'Saatler içinde Dependabot PR\'ı; CI kırmızı gösteriyor')) },
              { title: T('npm audit lists 23 issues', 'npm audit 23 sorun listeliyor'), broken: bad(T('Ignored as noise', 'Gürültü sayılıp yok sayılıyor')), fixed: good(T('--omit=dev: 1 real issue in production code', '--omit=dev: production kodunda 1 gerçek sorun')) },
              { title: T('Weekly updates', 'Haftalık güncellemeler'), broken: bad(T('2-year gap: 3 major upgrades in one go', '2 yıllık boşluk: tek seferde 3 major yükseltme')), fixed: good(T('1 grouped PR a week, small diffs', 'Haftada 1 gruplanmış PR, küçük farklar')) },
            ],
          },
          dotnet: {
            file: 'Directory.Build.props',
            lang: 'xml',
            broken: `
<Project>
  <PropertyGroup>
    <!-- Audit warnings exist but scroll past in the build log. ||| Audit uyarıları var ama build log'unda kayıp gidiyor. -->
    <TreatWarningsAsErrors>false</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>`,
            fixed: `
<Project>
  <PropertyGroup>
    <NuGetAudit>true</NuGetAudit>
    <NuGetAuditMode>all</NuGetAuditMode>               <!-- transitive packages too ||| dolaylı paketler de -->
    <NuGetAuditLevel>moderate</NuGetAuditLevel>
    <!-- NU1903 = high, NU1904 = critical → the build fails. ||| NU1903 = high, NU1904 = critical → build başarısız olur. -->
    <WarningsAsErrors>$(WarningsAsErrors);NU1903;NU1904</WarningsAsErrors>
  </PropertyGroup>
</Project>
<!-- Locally: dotnet list package --vulnerable --include-transitive ||| Yerelde: dotnet list package --vulnerable --include-transitive -->`,
            derived: [
              { title: T('High-severity advisory on a transitive package', 'Dolaylı bir pakette high önemli uyarı'), broken: bad(T('Warning NU1903 lost among 200 lines', 'NU1903 uyarısı 200 satır arasında kayboluyor')), fixed: good(T('Build fails with NU1903 until it\'s upgraded', 'Yükseltilene kadar build NU1903 ile başarısız oluyor')) },
            ],
          },
          react: {
            file: 'renovate.json',
            lang: 'json',
            broken: `
{
  "extends": ["config:recommended"]
}
// One PR per package per release: 40 PRs a week, so they all get ignored. ||| Her sürüm için paket başına bir PR: haftada 40 PR, hepsi yok sayılıyor.`,
            fixed: `
{
  "extends": ["config:recommended"],
  "minimumReleaseAge": "3 days",
  "schedule": ["before 9am on monday"],
  "packageRules": [
    { "matchUpdateTypes": ["minor", "patch"], "groupName": "minor & patch" },
    { "matchUpdateTypes": ["major"], "dependencyDashboardApproval": true }
  ],
  "vulnerabilityAlerts": { "minimumReleaseAge": null, "schedule": ["at any time"] }
}`,
            derived: [
              { title: T('A compromised version is pulled from npm after 6 hours', 'Ele geçirilmiş bir sürüm 6 saat sonra npm\'den kaldırılıyor'), broken: bad(T('Bot opened a PR for it within the hour', 'Bot bir saat içinde onun için PR açtı')), fixed: good(T('Never proposed: younger than 3 days', 'Hiç önerilmedi: 3 günden genç')) },
              { title: T('Security fix released', 'Güvenlik yaması yayınlandı'), broken: bad(T('Lost among 40 open PRs', '40 açık PR arasında kayboldu')), fixed: good(T('Separate PR, immediately', 'Ayrı PR, hemen')) },
            ],
          },
        },
        takeaways: [
          { title: T('Audit what ships', 'Yayınlanan şeyi denetle'), text: T('Filter out dev dependencies and fail the build only on high/critical. A noisy audit that everyone ignores protects nothing.', 'Geliştirme bağımlılıklarını ele ve build\'i sadece high/critical\'da kır. Herkesin görmezden geldiği gürültülü bir audit hiçbir şeyi korumaz.') },
          { title: T('Let a bot do the chasing', 'Takibi bir bot yapsın'), text: T('Dependabot or Renovate, grouped weekly, with security fixes on their own. Small regular updates make the urgent one easy.', 'Dependabot ya da Renovate; haftalık gruplanmış, güvenlik yamaları ayrı. Küçük düzenli güncellemeler acil olanı kolaylaştırır.') },
          { title: T('Wait a few days', 'Birkaç gün bekle'), text: T('Most hijacked versions are removed within hours or days. A short cooldown for new releases avoids them for free.', 'Ele geçirilmiş sürümlerin çoğu saatler ya da günler içinde kaldırılır. Yeni sürümler için kısa bir bekleme, onlardan bedavaya korur.') },
        ],
      },

      {
        id: 'deps',
        title: T('Fewer dependencies, trusted sources', 'Daha az bağımlılık, güvenilir kaynaklar'),
        problem: T(
          'The project pulls in deprecated and one-line packages for things the platform already does, and the storefront loads a polyfill script from a third-party CDN. When that CDN\'s domain changes owners, the new owner can run any code on every page.',
          'Proje, platformun zaten yaptığı işler için deprecated ve tek satırlık paketler çekiyor; mağaza da üçüncü parti bir CDN\'den bir polyfill script\'i yüklüyor. O CDN\'in alan adı el değiştirdiğinde, yeni sahip her sayfada istediği kodu çalıştırabiliyor.',
        ),
        stacks: {
          nest: {
            file: 'package.json',
            lang: 'json',
            broken: `
"dependencies": {
  "request": "^2.88.2",
  "moment": "^2.29.4",
  "lodash": "^4.17.21",
  "uuid": "^9.0.1",
  "left-pad": "^1.3.0",
  "is-number": "^7.0.0"
}
// 6 direct deps, ≈ 60 transitive; request is deprecated since 2020. ||| 6 doğrudan, ≈ 60 dolaylı bağımlılık; request 2020'den beri deprecated.`,
            fixed: `
// All of these are built into Node 22: ||| Bunların hepsi Node 22'de yerleşik:
const res = await fetch(url, { signal: AbortSignal.timeout(3000) });   // request ||| request
const when = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium' }).format(date);   // moment ||| moment
const copy = structuredClone(order);                                    // lodash.cloneDeep ||| lodash.cloneDeep
const id = crypto.randomUUID();                                         // uuid ||| uuid
const code = String(n).padStart(6, '0');                                // left-pad ||| left-pad
const isNum = typeof v === 'number' && Number.isFinite(v);              // is-number ||| is-number`,
            derived: [
              { title: T('Packages installed for these features', 'Bu özellikler için kurulan paketler'), broken: bad(T('≈ 66 packages from ≈ 40 maintainers', '≈ 40 bakımcıdan ≈ 66 paket')), fixed: good(T('0: the platform does it', '0: platform yapıyor')) },
              { title: T('One of those maintainers\' accounts is hijacked', 'O bakımcılardan birinin hesabı ele geçiriliyor'), broken: crash(T('Malicious update reaches the app', 'Zararlı güncelleme uygulamaya ulaşıyor')), fixed: good(T('Nothing to hijack', 'Ele geçirilecek bir şey yok')) },
            ],
          },
          dotnet: {
            file: 'Api.csproj',
            lang: 'xml',
            broken: `
<ItemGroup>
  <!-- Third-party packages for things the framework already ships. ||| Framework'ün zaten sunduğu işler için üçüncü parti paketler. -->
  <PackageReference Include="Newtonsoft.Json" Version="13.0.1" />
  <PackageReference Include="RestSharp" Version="106.15.0" />
  <PackageReference Include="SomeUnmaintained.RateLimiter" Version="1.0.3" />
</ItemGroup>`,
            fixed: `
<!-- System.Text.Json, IHttpClientFactory and Microsoft.AspNetCore.RateLimiting ||| System.Text.Json, IHttpClientFactory ve Microsoft.AspNetCore.RateLimiting -->
<!-- are part of the shared framework: patched with every .NET servicing update. ||| shared framework'ün parçası: her .NET servis güncellemesiyle yamalanıyor. -->
<ItemGroup>
  <!-- Only what the framework truly lacks, from known publishers. ||| Sadece framework'te gerçekten olmayanlar, bilinen yayıncılardan. -->
  <PackageReference Include="Serilog.AspNetCore" />
</ItemGroup>`,
            derived: [
              { title: T('Advisory published for an old RestSharp version', 'Eski bir RestSharp sürümü için uyarı yayınlandı'), broken: bad(T('Upgrade requires a breaking API migration', 'Yükseltme kırıcı bir API geçişi gerektiriyor')), fixed: good(T('Not used; HttpClient patched via the runtime', 'Kullanılmıyor; HttpClient runtime ile yamalanıyor')) },
            ],
          },
          react: {
            file: 'app/layout.tsx',
            lang: 'tsx',
            broken: `
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <head>
        {/* Whoever controls this domain controls every page. ||| Bu alan adını kim kontrol ediyorsa her sayfayı o kontrol ediyor. */}
        <script src="https://cdn.polyfill.io/v3/polyfill.min.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}`,
            fixed: `
// 1) Modern browsers don't need the polyfill: removed. ||| 1) Modern tarayıcıların polyfill'e ihtiyacı yok: kaldırıldı.
// 2) Any third-party script that stays is version-pinned with SRI: ||| 2) Kalan her üçüncü parti script sürümü sabit ve SRI'lı:
<Script
  src="https://cdn.jsdelivr.net/npm/some-widget@2.4.1/dist/widget.min.js"
  integrity="sha384-…"            // hash of exactly that file ||| tam olarak o dosyanın hash'i
  crossOrigin="anonymous"
  strategy="lazyOnload"
/>
// 3) CSP script-src lists the allowed hosts (Case 16). ||| 3) CSP script-src izin verilen host'ları listeliyor (Case 16).`,
            derived: [
              { title: T('The CDN domain is sold and the script now redirects users', 'CDN alan adı satılıyor ve script artık kullanıcıları yönlendiriyor'), broken: crash(T('Every visitor <strong>redirected to a scam site</strong>', 'Her ziyaretçi <strong>dolandırıcılık sitesine yönlendiriliyor</strong>')), fixed: good(T('Polyfill gone; any changed file fails SRI and doesn\'t run', 'Polyfill yok; değişen her dosya SRI\'dan geçemiyor ve çalışmıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('The best dependency is none', 'En iyi bağımlılık hiç olmayanıdır'), text: T('fetch, Intl, structuredClone, randomUUID and padStart replace a lot of old packages, and every package removed is one less stranger with your permissions.', 'fetch, Intl, structuredClone, randomUUID ve padStart birçok eski paketin yerini tutar; çıkarılan her paket, senin yetkilerine sahip bir yabancı eksik demektir.') },
          { title: T('2-minute check before adding', 'Eklemeden önce 2 dakikalık kontrol'), text: T('Maintained? Who publishes it? How many transitive deps? Is the name exactly right (typosquatting, AI-invented names)?', 'Bakılıyor mu? Kim yayınlıyor? Kaç dolaylı bağımlılık? İsim tam olarak doğru mu (typosquatting, AI\'ın uydurduğu isimler)?') },
          { title: T('CDN scripts are dependencies', 'CDN script\'leri de bağımlılıktır'), text: T('Bundle them yourself, or pin the version and add SRI so a changed file is refused by the browser.', 'Kendin bundle\'la ya da sürümü sabitleyip SRI ekle; değişmiş bir dosya tarayıcı tarafından reddedilsin.') },
        ],
      },

      {
        id: 'scripts',
        title: T('Install scripts, CI actions & dependency confusion', 'Kurulum script\'leri, CI action\'ları ve dependency confusion'),
        problem: T(
          'npm runs every package\'s postinstall script during install, with access to the CI environment and its secrets. The workflow also uses actions by moving tags, and the private package @acme/logger can be shadowed by a public package with the same name.',
          'npm kurulum sırasında her paketin postinstall script\'ini, CI ortamına ve secret\'larına erişimle çalıştırıyor. Workflow ayrıca action\'ları taşınabilir etiketlerle kullanıyor ve özel @acme/logger paketi aynı isimli herkese açık bir paketle gölgelenebiliyor.',
        ),
        stacks: {
          nest: {
            file: '.npmrc',
            lang: 'ini',
            broken: `
# (empty) ||| (boş)
# → install scripts of all ≈ 800 packages run in CI, ||| → ≈ 800 paketin hepsinin kurulum script'leri CI'da çalışıyor,
#   with NPM_TOKEN and AWS keys in the environment. ||| ortamda NPM_TOKEN ve AWS anahtarları varken.
# → @acme/* is looked up on the public registry too. ||| → @acme/* herkese açık registry'de de aranıyor.`,
            fixed: `
# No dependency install scripts; the few that need them run explicitly. ||| Bağımlılık kurulum script'i yok; ihtiyacı olan birkaçı açıkça çalıştırılıyor.
ignore-scripts=true
save-exact=true
# Company scope resolves ONLY from the private registry. ||| Şirket scope'u SADECE özel registry'den çözümleniyor.
@acme:registry=https://npm.acme.internal/

# package.json ||| package.json
# "scripts": { "postinstall:allowed": "npm rebuild bcrypt sharp && prisma generate" }`,
            derived: [
              { title: T('A dependency\'s new version has a token-stealing postinstall', 'Bir bağımlılığın yeni sürümünde token çalan bir postinstall var'), broken: crash(T('Runs in CI: <strong>NPM_TOKEN and AWS keys stolen</strong>', 'CI\'da çalışıyor: <strong>NPM_TOKEN ve AWS anahtarları çalındı</strong>')), fixed: good(T('Script never runs', 'Script hiç çalışmıyor')) },
              { title: T('Attacker publishes public @acme/logger 99.0.0', 'Saldırgan herkese açık @acme/logger 99.0.0 yayınlıyor'), broken: crash(T('Public package installed instead of ours', 'Bizimki yerine herkese açık paket kuruldu')), fixed: good(T('@acme only resolves from the private registry', '@acme sadece özel registry\'den çözümleniyor')) },
            ],
          },
          dotnet: {
            file: 'nuget.config',
            lang: 'xml',
            broken: `
<configuration>
  <packageSources>
    <add key="nuget.org" value="https://api.nuget.org/v3/index.json" />
    <add key="acme" value="https://nuget.acme.internal/v3/index.json" />
  </packageSources>
  <!-- Any package can come from either source. ||| Her paket iki kaynaktan da gelebilir. -->
</configuration>`,
            fixed: `
<configuration>
  <packageSources>
    <clear />
    <add key="nuget.org" value="https://api.nuget.org/v3/index.json" />
    <add key="acme" value="https://nuget.acme.internal/v3/index.json" />
  </packageSources>
  <packageSourceMapping>
    <packageSource key="acme"><package pattern="Acme.*" /></packageSource>
    <packageSource key="nuget.org"><package pattern="*" /></packageSource>
  </packageSourceMapping>
</configuration>`,
            derived: [
              { title: T('Public "Acme.Logging" 99.0.0 appears on nuget.org', 'nuget.org\'da herkese açık "Acme.Logging" 99.0.0 çıkıyor'), broken: crash(T('Restore may pick the public one', 'Restore herkese açık olanı seçebilir')), fixed: good(T('Acme.* can only come from the acme feed', 'Acme.* sadece acme feed\'inden gelebilir')) },
            ],
          },
          react: {
            file: '.github/workflows/deploy.yml',
            lang: 'yaml',
            broken: `
# Default token permissions, actions pinned to moving tags. ||| Varsayılan token yetkileri, taşınabilir etiketlere sabitlenmiş action'lar.
jobs:
  deploy:
    steps:
      - uses: actions/checkout@v4
      - uses: tj-actions/changed-files@v45
      - run: npm ci && npm run build
      - run: npx vercel deploy --prod --token \${{ secrets.VERCEL_TOKEN }}`,
            fixed: `
permissions:
  contents: read                     # least privilege by default ||| varsayılan olarak en az yetki
jobs:
  deploy:
    steps:
      - uses: actions/checkout@<full-commit-sha>                          # v4.2.2
      - uses: tj-actions/changed-files@<full-commit-sha>                        # pinned by SHA ||| SHA ile sabitli
      - run: npm ci --ignore-scripts && npm run build
      - run: npx vercel deploy --prod --token \${{ secrets.VERCEL_TOKEN }}`,
            derived: [
              { title: T('An action\'s tag is moved to a malicious commit', 'Bir action\'ın etiketi zararlı bir commit\'e taşınıyor'), broken: crash(T('Next run executes it; secrets printed to the log', 'Sonraki çalışma onu yürütüyor; secret\'lar log\'a yazılıyor')), fixed: good(T('SHA unchanged → same reviewed code runs', 'SHA değişmedi → aynı incelenmiş kod çalışıyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Install time is run time', 'Kurulum anı da çalışma anıdır'), text: T('postinstall scripts run with your user and your CI secrets. Block them by default and allow the few native builds you need.', 'postinstall script\'leri senin kullanıcınla ve CI secret\'larınla çalışır. Varsayılan olarak engelle, ihtiyaç duyduğun birkaç native build\'e izin ver.') },
          { title: T('Pin CI by SHA', 'CI\'ı SHA ile sabitle'), text: T('Tags can be moved; commit SHAs can\'t. Start workflows with read-only permissions.', 'Etiketler taşınabilir, commit SHA\'ları taşınamaz. Workflow\'ları sadece okuma yetkisiyle başlat.') },
          { title: T('Map private names to private feeds', 'Özel isimleri özel feed\'lere eşle'), text: T('An npm scope with its own registry, or NuGet package source mapping, stops a public package from impersonating an internal one.', 'Kendi registry\'si olan bir npm scope\'u ya da NuGet package source mapping, herkese açık bir paketin iç bir paketi taklit etmesini engeller.') },
        ],
      },

      {
        id: 'stride',
        title: T('Threat modeling a "share by link" feature', '"Link ile paylaş" özelliğinin threat modeling\'i'),
        problem: T(
          'A "share this document" button was built straight from the first idea: a public URL with the document\'s numeric id. Five minutes with STRIDE would have shown that anyone can guess every other document\'s link, links never expire, and nobody knows who opened what.',
          '"Bu dokümanı paylaş" butonu doğrudan ilk fikirden yapıldı: dokümanın sayısal id\'siyle herkese açık bir URL. STRIDE ile beş dakika, herkesin diğer her dokümanın linkini tahmin edebileceğini, linklerin hiç sona ermediğini ve kimin neyi açtığını kimsenin bilmediğini gösterirdi.',
        ),
        stacks: {
          nest: {
            file: 'share.controller.ts',
            lang: 'typescript',
            broken: `
// Public, permanent, guessable: https://app.com/share/1042 ||| Herkese açık, kalıcı, tahmin edilebilir: https://app.com/share/1042
@Public()
@All('share/:documentId')                        // GET, PUT, DELETE… all accepted ||| GET, PUT, DELETE… hepsi kabul
async open(@Param('documentId') id: string, @Body() body: any) {
  if (body?.content) await this.docs.update(id, body);
  return this.docs.findWithSiblings(id);          // document + its folder listing ||| doküman + klasör listesi
}`,
            fixed: `
@Post('documents/:id/shares')                    // owner only (authenticated + BOLA check) ||| sadece sahip (giriş + BOLA kontrolü)
async create(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
  await this.docs.assertOwner(u, id);
  const token = randomBytes(32).toString('base64url');            // unguessable ||| tahmin edilemez
  await this.db.share.create({ data: { token: sha256(token), documentId: id, createdBy: u.id,
    expiresAt: addDays(new Date(), 7) } });                         // expires ||| sona eriyor
  return { url: \`https://app.com/s/\${token}\` };
}

@Public() @Throttle({ default: { limit: 30, ttl: 60_000 } })
@Get('s/:token')                                  // GET only, one document only ||| sadece GET, sadece tek doküman
async open(@Param('token') token: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
  const share = await this.db.share.findUnique({ where: { token: sha256(token) } });
  if (!share || share.revokedAt || share.expiresAt < new Date()) throw new NotFoundException();
  await this.audit.log('share.opened', { shareId: share.id, ip: req.ip });   // Repudiation ||| Repudiation
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Robots-Tag', 'noindex');
  return this.docs.presignedView(share.documentId, { expiresIn: 300 });
}`,
            derived: [
              { title: T('I: script tries /share/1 … /share/50000', 'I: script /share/1 … /share/50000 deniyor'), broken: crash(T('Downloads <strong>every document</strong> in the system', 'Sistemdeki <strong>her dokümanı</strong> indiriyor')), fixed: good(T('2²⁵⁶ possible tokens; 30 tries/min → 404s', '2²⁵⁶ olası token; dakikada 30 deneme → 404\'ler')) },
              { title: T('T: PUT /share/1042 with new content', 'T: yeni içerikle PUT /share/1042'), broken: crash(T('Document overwritten by a stranger', 'Doküman bir yabancı tarafından değiştirildi')), fixed: good(T('405 Method Not Allowed', '405 Method Not Allowed')) },
              { title: T('Owner wants to stop sharing', 'Sahip paylaşımı durdurmak istiyor'), broken: bad(T('Impossible: the link works forever', 'İmkânsız: link sonsuza kadar çalışıyor')), fixed: good(T('Revoke → 404 immediately; auto-expires in 7 days', 'İptal → hemen 404; 7 günde otomatik sona eriyor')) },
              { title: T('R: "Who opened the contract?"', 'R: "Sözleşmeyi kim açtı?"'), broken: bad(T('No record', 'Kayıt yok')), fixed: good(T('Audit log: time + IP of every open', 'Audit log: her açılışın zamanı + IP\'si')) },
            ],
          },
          dotnet: {
            file: 'ShareEndpoints.cs',
            lang: 'csharp',
            broken: `
app.MapGet("/share/{documentId:int}", async (int documentId, AppDb db) =>
    await db.Documents.FindAsync(documentId) is { } d ? Results.Ok(d) : Results.NotFound())
   .AllowAnonymous();`,
            fixed: `
// Data Protection: an encrypted, signed payload with a built-in expiry. ||| Data Protection: süresi içinde gömülü, şifreli ve imzalı bir içerik.
var protector = dp.CreateProtector("doc-share").ToTimeLimitedDataProtector();

app.MapPost("/documents/{id:guid}/shares", async (Guid id, ClaimsPrincipal u, AppDb db) =>
{
    var share = new Share(id, u.GetUserId());                 // row: lets the owner revoke ||| satır: sahibin iptal etmesini sağlar
    db.Shares.Add(share); await db.SaveChangesAsync();
    var token = protector.Protect(share.Id.ToString(), lifetime: TimeSpan.FromDays(7));
    return Results.Ok(new { url = $"https://app.com/s/{token}" });
}).RequireAuthorization("DocumentOwner");

app.MapGet("/s/{token}", async (string token, AppDb db, IAuditLog audit, HttpContext http) =>
{
    if (!protector.TryUnprotect(token, out var shareId)) return Results.NotFound();   // tampered or expired ||| değiştirilmiş ya da süresi dolmuş
    var share = await db.Shares.FindAsync(Guid.Parse(shareId));
    if (share is null || share.RevokedAt is not null) return Results.NotFound();
    await audit.Log("share.opened", share.Id, http.Connection.RemoteIpAddress);
    return Results.Ok(await DocumentView.For(share.DocumentId));
}).AllowAnonymous().RequireRateLimiting("share");`,
            derived: [
              { title: T('Guess /share/1043', '/share/1043\'ü tahmin et'), broken: crash(T('Another customer\'s document', 'Başka bir müşterinin dokümanı')), fixed: good(T('Token can\'t be guessed or forged → 404', 'Token tahmin edilemez ya da sahtelenemez → 404')) },
            ],
          },
          react: {
            file: 'components/ShareDialog.tsx',
            lang: 'tsx',
            broken: `
export function ShareDialog({ doc }: { doc: Doc }) {
  const url = \`\${location.origin}/share/\${doc.id}\`;    // built in the browser, permanent ||| tarayıcıda oluşturuluyor, kalıcı
  return <CopyField value={url} />;
}`,
            fixed: `
export function ShareDialog({ doc }: { doc: Doc }) {
  const shares = useQuery({ queryKey: ['shares', doc.id], queryFn: () => api.get<Share[]>(\`/documents/\${doc.id}/shares\`) });
  const create = useMutation({ mutationFn: () => api.post<{ url: string }>(\`/documents/\${doc.id}/shares\`) });
  return (
    <>
      <Button onClick={() => create.mutate()}>Create link (valid 7 days)</Button>
      {create.data && <CopyField value={create.data.url} />}
      {/* Owners see every active link, when it expires, and can revoke it. ||| Sahip her aktif linki, ne zaman sona erdiğini görüyor ve iptal edebiliyor. */}
      <ShareList items={shares.data ?? []} onRevoke={(id) => api.delete(\`/shares/\${id}\`)} />
    </>
  );
}`,
            derived: [
              { title: T('Link was pasted into the wrong Slack channel', 'Link yanlış Slack kanalına yapıştırıldı'), broken: bad(T('Nothing the owner can do', 'Sahibin yapabileceği bir şey yok')), fixed: good(T('Revoke in one click; list shows how often it was opened', 'Tek tıkla iptal; liste kaç kez açıldığını gösteriyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Four questions, five minutes', 'Dört soru, beş dakika'), text: T('What are we building? What can go wrong? What will we do about it? Did we do it? Answered before coding, it\'s the cheapest security work there is.', 'Ne yapıyoruz? Ne ters gidebilir? Bununla ilgili ne yapacağız? Yaptık mı? Kod yazmadan önce cevaplanırsa, var olan en ucuz güvenlik işidir.') },
          { title: T('STRIDE so nothing is forgotten', 'Hiçbir şey unutulmasın diye STRIDE'), text: T('Spoofing, Tampering, Repudiation, Information disclosure, DoS, Elevation of privilege: one question per letter, at every trust boundary.', 'Spoofing, Tampering, Repudiation, Information disclosure, DoS, Elevation of privilege: her güven sınırında, her harf için bir soru.') },
          { title: T('Write the decisions down', 'Kararları yaz'), text: T('A few bullet points in the PR description (threat → measure, or "accepted because…") make the reasoning reviewable and testable.', 'PR açıklamasında birkaç madde (tehdit → önlem ya da "şu yüzden kabul edildi…") gerekçeyi incelenebilir ve test edilebilir yapar.') },
        ],
      },
    ],
  });
})();
