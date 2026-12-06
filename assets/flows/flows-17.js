/* Case 17 flows (rendered by assets/flow.js). Texts { en, tr }. Numbers are illustrative.
 * Every step has a plain-language note: what happens, and why it matters.
 * Notes and results are HTML: write "<" as "&lt;". Labels are plain text. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['17'] = {
    lockfile: {
      title: T('A hijacked version is published 25 minutes before a deploy', 'Bir deploy\'dan 25 dakika önce ele geçirilmiş bir sürüm yayınlanıyor'),
      actors: [
        { id: 'att', label: T('Attacker', 'Saldırgan') },
        { id: 'npm', label: T('npm registry', 'npm registry') },
        { id: 'ci', label: T('Docker build', 'Docker build') },
        { id: 'prod', label: T('Production', 'Production') },
      ],
      broken: {
        steps: [
          { from: 'att', to: 'npm', label: T('publish ua-parser 0.7.29 (stolen account)', 'ua-parser 0.7.29 yayınla (çalınmış hesap)'), tone: 'bad', state: { npm: { text: T('0.7.29 = malware', '0.7.29 = zararlı'), tone: 'bad' } }, note: T('The attacker has stolen a maintainer\'s npm password and publishes a new patch version with malware inside.', 'Saldırgan bir bakımcının npm şifresini çalmış ve içinde zararlı kod olan yeni bir patch sürümü yayınlıyor.') },
          { from: 'ci', to: 'npm', label: T('npm install ("^0.7.28")', 'npm install ("^0.7.28")'), note: T('25 minutes later a normal deploy starts. Without a lockfile, "^0.7.28" means "the newest 0.7.x".', '25 dakika sonra normal bir deploy başlıyor. Lockfile olmadan "^0.7.28", "en yeni 0.7.x" demek.') },
          { from: 'npm', to: 'ci', label: '0.7.29', tone: 'bad', note: T('The newest 0.7.x is the malicious one, so that\'s what gets installed. Nobody changed any code.', 'En yeni 0.7.x zararlı olan, bu yüzden kurulan o. Kimse hiçbir kodu değiştirmedi.') },
          { from: 'ci', to: 'prod', label: T('deploy', 'deploy'), tone: 'crash', state: { prod: { text: T('miner running', 'madenci çalışıyor'), tone: 'crash' } }, note: T('The image goes to production with the malware inside it.', 'Image, içindeki zararlı kodla production\'a gidiyor.') },
        ],
        result: { tone: 'crash', text: T('Result: a few hours of malware on npm became malware in your production.', 'Sonuç: npm\'deki birkaç saatlik zararlı kod, senin production\'ında zararlı koda dönüştü.') },
      },
      fixed: {
        steps: [
          { from: 'att', to: 'npm', label: T('publish ua-parser 0.7.29', 'ua-parser 0.7.29 yayınla'), tone: 'bad', state: { npm: { text: T('0.7.29 = malware', '0.7.29 = zararlı'), tone: 'bad' } }, note: T('The same malicious release.', 'Aynı zararlı sürüm.') },
          { from: 'ci', to: 'npm', label: T('npm ci → 0.7.28 + hash', 'npm ci → 0.7.28 + hash'), tone: 'good', note: T('The build uses npm ci, which asks for exactly the version written in package-lock.json, together with its hash.', 'Build npm ci kullanıyor; package-lock.json\'da yazan tam sürümü, hash\'iyle birlikte istiyor.') },
          { from: 'npm', to: 'ci', label: T('0.7.28 (hash ✓)', '0.7.28 (hash ✓)'), tone: 'good', note: T('The old, reviewed version arrives, and its contents match the recorded hash.', 'Eski, incelenmiş sürüm geliyor ve içeriği kayıtlı hash\'le eşleşiyor.') },
          { from: 'ci', to: 'prod', label: T('deploy', 'deploy'), tone: 'good', state: { prod: { text: T('unchanged', 'değişmedi'), tone: 'good' } }, note: T('Production gets exactly what was tested. The malicious version would only come in through a reviewed lockfile change, and by then it has usually been removed.', 'Production tam olarak test edilen şeyi alıyor. Zararlı sürüm ancak incelenen bir lockfile değişikliğiyle gelebilirdi; o zamana kadar da genelde kaldırılmış oluyor.') },
        ],
        result: { tone: 'good', text: T('Result: new versions only enter through a reviewed change, never by surprise.', 'Sonuç: yeni sürümler sürprizle değil, sadece incelenen bir değişiklikle giriyor.') },
      },
    },

    audit: {
      title: T('A critical vulnerability is published for a library you use', 'Kullandığın bir kütüphane için kritik bir açık yayınlanıyor'),
      actors: [
        { id: 'db', label: T('Advisory database', 'Açık veritabanı') },
        { id: 'bot', label: T('Dependabot / CI', 'Dependabot / CI') },
        { id: 'team', label: T('Team', 'Ekip') },
        { id: 'att', label: T('Attackers', 'Saldırganlar') },
      ],
      broken: {
        steps: [
          { from: 'db', to: 'db', label: T('CVE published: critical', 'CVE yayınlandı: kritik'), note: T('Security researchers publish a critical hole in a library your API uses in production.', 'Güvenlik araştırmacıları, API\'nin production\'da kullandığı bir kütüphanede kritik bir açık yayınlıyor.') },
          { from: 'db', to: 'att', label: T('public details', 'herkese açık ayrıntılar'), tone: 'bad', note: T('The advisory is public. Attackers start scanning for apps still running the old version.', 'Uyarı herkese açık. Saldırganlar hâlâ eski sürümü çalıştıran uygulamaları taramaya başlıyor.') },
          { from: 'bot', to: 'bot', label: T('no audit, no bot', 'audit yok, bot yok'), tone: 'bad', note: T('Nothing in your pipeline checks for known vulnerabilities, so the team doesn\'t find out.', 'Hattında bilinen açıkları kontrol eden hiçbir şey yok, bu yüzden ekip haberdar olmuyor.') },
          { from: 'team', to: 'team', label: T('4 months later: 3 major upgrades', '4 ay sonra: 3 major yükseltme'), tone: 'crash', state: { team: { text: T('exposed for months', 'aylarca açık'), tone: 'crash' } }, note: T('A pentest finally reports it. The fix needs three years-old major upgrades at once, which takes another week.', 'Sonunda bir pentest bunu raporluyor. Düzeltme yıllardır yapılmamış üç major yükseltmeyi aynı anda gerektiriyor; bu da bir hafta daha sürüyor.') },
        ],
        result: { tone: 'crash', text: T('Result: a public hole stays open for months.', 'Sonuç: herkese açık bir açık aylarca açık kalıyor.') },
      },
      fixed: {
        steps: [
          { from: 'db', to: 'db', label: T('CVE published: critical', 'CVE yayınlandı: kritik'), note: T('The same advisory.', 'Aynı uyarı.') },
          { from: 'db', to: 'bot', label: T('affects some-lib 4.17.2', 'some-lib 4.17.2\'yi etkiliyor'), note: T('Dependabot compares your lockfile with the advisory database and sees the match.', 'Dependabot lockfile\'ını açık veritabanıyla karşılaştırıyor ve eşleşmeyi görüyor.') },
          { from: 'bot', to: 'team', label: T('PR: bump to 4.17.3 (security)', 'PR: 4.17.3\'e yükselt (güvenlik)'), tone: 'good', note: T('It opens a pull request with the patched version, separately from the weekly batch. CI\'s audit step also turns red.', 'Yamalı sürümle bir pull request açıyor, haftalık toplu PR\'dan ayrı olarak. CI\'daki audit adımı da kırmızıya dönüyor.') },
          { from: 'team', to: 'team', label: T('tests green → merge (3 h)', 'testler yeşil → birleştir (3 sa)'), tone: 'good', state: { team: { text: T('patched same day', 'aynı gün yamalandı'), tone: 'good' } }, note: T('Because dependencies are updated every week, it\'s a small patch upgrade. Tests pass and it\'s deployed the same day.', 'Bağımlılıklar her hafta güncellendiği için bu küçük bir patch yükseltmesi. Testler geçiyor ve aynı gün deploy ediliyor.') },
        ],
        result: { tone: 'good', text: T('Result: patched within hours, before most scanning even starts.', 'Sonuç: taramaların çoğu başlamadan, saatler içinde yamalandı.') },
      },
    },

    deps: {
      title: T('The domain behind a CDN script is sold', 'Bir CDN script\'inin arkasındaki alan adı satılıyor'),
      actors: [
        { id: 'owner', label: T('New domain owner', 'Yeni alan adı sahibi') },
        { id: 'cdn', label: T('cdn.polyfill.io', 'cdn.polyfill.io') },
        { id: 'page', label: T('Your storefront', 'Mağazan') },
        { id: 'user', label: T('Visitor', 'Ziyaretçi') },
      ],
      broken: {
        steps: [
          { from: 'owner', to: 'cdn', label: T('buys the domain, changes the script', 'alan adını alıyor, script\'i değiştiriyor'), tone: 'bad', note: T('The polyfill service\'s domain is sold. The new owner changes the script to send some mobile visitors to scam sites.', 'Polyfill servisinin alan adı satılıyor. Yeni sahip script\'i, bazı mobil ziyaretçileri dolandırıcılık sitelerine gönderecek şekilde değiştiriyor.') },
          { from: 'user', to: 'page', label: T('opens the shop', 'mağazayı açıyor'), note: T('A visitor opens your shop. Nothing in your code changed.', 'Bir ziyaretçi mağazanı açıyor. Senin kodunda hiçbir şey değişmedi.') },
          { from: 'page', to: 'cdn', label: T('load polyfill.min.js', 'polyfill.min.js yükle'), note: T('The page loads the script from the CDN, as it always has.', 'Sayfa script\'i, her zaman olduğu gibi CDN\'den yüklüyor.') },
          { from: 'cdn', to: 'page', label: T('changed script', 'değişmiş script'), tone: 'bad', note: T('The browser has no way to know the file is different, so it runs it with full access to the page.', 'Tarayıcının dosyanın farklı olduğunu bilmesinin hiçbir yolu yok; dosyayı sayfaya tam erişimle çalıştırıyor.') },
          { from: 'page', to: 'user', label: T('redirect to a scam site', 'dolandırıcılık sitesine yönlendir'), tone: 'crash', state: { user: { text: T('on a scam site', 'dolandırıcılık sitesinde'), tone: 'crash' } }, note: T('The visitor ends up on a scam site, coming from your shop.', 'Ziyaretçi, senin mağazandan gelerek bir dolandırıcılık sitesine düşüyor.') },
        ],
        result: { tone: 'crash', text: T('Result: someone you never chose controls your page.', 'Sonuç: hiç seçmediğin biri sayfanı kontrol ediyor.') },
      },
      fixed: {
        steps: [
          { from: 'owner', to: 'cdn', label: T('changes a widget script', 'bir widget script\'ini değiştiriyor'), tone: 'bad', note: T('The polyfill was removed (modern browsers don\'t need it). Suppose a widget script that remains is changed the same way.', 'Polyfill kaldırıldı (modern tarayıcıların ihtiyacı yok). Kalan bir widget script\'inin aynı şekilde değiştirildiğini varsayalım.') },
          { from: 'user', to: 'page', label: T('opens the shop', 'mağazayı açıyor'), note: T('A visitor opens the shop.', 'Bir ziyaretçi mağazayı açıyor.') },
          { from: 'page', to: 'cdn', label: T('load widget@2.4.1 (integrity=sha384-…)', 'widget@2.4.1 yükle (integrity=sha384-…)'), note: T('The script tag pins the exact version and carries the expected hash of the file (SRI).', 'Script etiketi tam sürümü sabitliyor ve dosyanın beklenen hash\'ini taşıyor (SRI).') },
          { from: 'cdn', to: 'page', label: T('changed file', 'değişmiş dosya'), note: T('The CDN returns the modified file.', 'CDN değiştirilmiş dosyayı dönüyor.') },
          { from: 'page', to: 'page', label: T('hash mismatch → blocked', 'hash uyuşmuyor → engellendi'), tone: 'good', state: { user: { text: T('shop works', 'mağaza çalışıyor'), tone: 'good' } }, note: T('The browser computes the hash, sees it doesn\'t match, and refuses to run the script. The widget is missing, but the shop works and the visitor is safe.', 'Tarayıcı hash\'i hesaplıyor, eşleşmediğini görüyor ve script\'i çalıştırmayı reddediyor. Widget görünmüyor, ama mağaza çalışıyor ve ziyaretçi güvende.') },
        ],
        result: { tone: 'good', text: T('Result: a changed third-party file is refused instead of trusted.', 'Sonuç: değiştirilmiş bir üçüncü parti dosyaya güvenilmiyor, reddediliyor.') },
      },
    },

    scripts: {
      title: T('A postinstall script runs in CI', 'CI\'da bir postinstall script\'i çalışıyor'),
      actors: [
        { id: 'npm', label: T('npm registry', 'npm registry') },
        { id: 'ci', label: T('CI runner (secrets in env)', 'CI runner (ortamda secret\'lar)') },
        { id: 'att', label: T('Attacker server', 'Saldırgan sunucusu') },
      ],
      broken: {
        steps: [
          { from: 'ci', to: 'npm', label: T('npm ci', 'npm ci'), note: T('CI installs dependencies. NPM_TOKEN and AWS keys are in its environment for later deploy steps.', 'CI bağımlılıkları kuruyor. Sonraki deploy adımları için ortamında NPM_TOKEN ve AWS anahtarları var.') },
          { from: 'npm', to: 'ci', label: T('some-dep 2.3.1 (+ postinstall)', 'some-dep 2.3.1 (+ postinstall)'), tone: 'bad', note: T('One of 800 packages declares a postinstall script. npm runs it automatically during the install.', '800 paketten biri bir postinstall script\'i tanımlıyor. npm onu kurulum sırasında otomatik olarak çalıştırıyor.') },
          { from: 'ci', to: 'ci', label: T('read process.env', 'process.env oku'), tone: 'bad', note: T('The script reads every environment variable, before a single test has run.', 'Script, daha tek bir test çalışmadan her ortam değişkenini okuyor.') },
          { from: 'ci', to: 'att', label: T('NPM_TOKEN, AWS_*', 'NPM_TOKEN, AWS_*'), tone: 'crash', state: { att: { text: T('has your tokens', 'token\'ların elinde'), tone: 'crash' } }, note: T('It sends them to the attacker. With your npm token, the attacker can publish infected versions of your own packages: that\'s how worms like Shai-Hulud spread.', 'Onları saldırgana gönderiyor. Senin npm token\'ınla saldırgan kendi paketlerinin enfekte sürümlerini yayınlayabilir: Shai-Hulud gibi solucanlar böyle yayıldı.') },
        ],
        result: { tone: 'crash', text: T('Result: secrets stolen at install time, before your code even runs.', 'Sonuç: secret\'lar daha kodun çalışmadan, kurulum anında çalındı.') },
      },
      fixed: {
        steps: [
          { from: 'ci', to: 'npm', label: T('npm ci (ignore-scripts)', 'npm ci (ignore-scripts)'), note: T('The same install, with ignore-scripts=true in .npmrc.', '.npmrc\'de ignore-scripts=true ile aynı kurulum.') },
          { from: 'npm', to: 'ci', label: T('some-dep 2.3.1 (+ postinstall)', 'some-dep 2.3.1 (+ postinstall)'), note: T('The package with the script arrives as before.', 'Script\'li paket daha önceki gibi geliyor.') },
          { from: 'ci', to: 'ci', label: T('script skipped', 'script atlandı'), tone: 'good', note: T('npm unpacks the files but doesn\'t run any install script.', 'npm dosyaları açıyor ama hiçbir kurulum script\'ini çalıştırmıyor.') },
          { from: 'ci', to: 'ci', label: T('npm rebuild bcrypt sharp', 'npm rebuild bcrypt sharp'), tone: 'good', state: { att: { text: T('nothing received', 'hiçbir şey almadı'), tone: 'good' } }, note: T('Only the few native packages you listed get their build step, explicitly. Pinned actions and read-only CI permissions limit the damage of anything else.', 'Sadece listelediğin birkaç native paketin build adımı açıkça çalıştırılıyor. SHA ile sabitlenmiş action\'lar ve salt okunur CI yetkileri, geri kalan her şeyin zararını sınırlıyor.') },
        ],
        result: { tone: 'good', text: T('Result: installing a package no longer means running its code.', 'Sonuç: bir paketi kurmak artık onun kodunu çalıştırmak demek değil.') },
      },
    },

    stride: {
      title: T('Five minutes of STRIDE on "share by link"', '"Link ile paylaş" için beş dakikalık STRIDE'),
      actors: [
        { id: 'dev', label: T('Developer', 'Geliştirici') },
        { id: 'design', label: T('Design / PR', 'Tasarım / PR') },
        { id: 'att', label: T('Stranger with a link', 'Linki olan bir yabancı') },
        { id: 'api', label: T('Share API', 'Paylaşım API') },
      ],
      broken: {
        steps: [
          { from: 'dev', to: 'api', label: T('ship GET /share/:documentId', 'GET /share/:documentId yayınla'), note: T('The feature is built straight from the first idea: the document\'s numeric id in a public URL.', 'Özellik doğrudan ilk fikirden yapılıyor: herkese açık bir URL\'de dokümanın sayısal id\'si.') },
          { from: 'att', to: 'api', label: T('/share/1042 → 1041, 1040, …', '/share/1042 → 1041, 1040, …'), tone: 'bad', note: T('Someone who received one link changes the number. (I: information disclosure.)', 'Bir link almış biri sayıyı değiştiriyor. (I: bilgi sızması.)') },
          { from: 'api', to: 'att', label: T('41,872 documents', '41.872 doküman'), tone: 'crash', state: { api: { text: T('everything public', 'her şey açık'), tone: 'crash' } }, note: T('Every document in the system opens. Links also never expire and can\'t be revoked.', 'Sistemdeki her doküman açılıyor. Linkler ayrıca hiç sona ermiyor ve iptal edilemiyor.') },
          { from: 'dev', to: 'dev', label: T('"who opened what?" → no log', '"kim neyi açtı?" → log yok'), tone: 'crash', note: T('After the leak, nobody can say which documents were opened or by whom. (R: repudiation.)', 'Sızıntıdan sonra kimse hangi dokümanların, kim tarafından açıldığını söyleyemiyor. (R: inkâr.)') },
        ],
        result: { tone: 'crash', text: T('Result: every hole STRIDE would have named shipped to production.', 'Sonuç: STRIDE\'ın adını koyacağı her açık production\'a çıktı.') },
      },
      fixed: {
        steps: [
          { from: 'dev', to: 'design', label: T('S·T·R·I·D·E, 5 minutes', 'S·T·R·I·D·E, 5 dakika'), note: T('Before coding, the developer walks through the six letters at the new trust boundary: an unauthenticated stranger reaching a private document.', 'Kod yazmadan önce geliştirici, yeni güven sınırında altı harfi tek tek geçiyor: kimliği doğrulanmamış bir yabancı özel bir dokümana erişiyor.') },
          { from: 'design', to: 'dev', label: T('random token · 7-day expiry · revoke · GET only · audit · rate limit', 'rastgele token · 7 gün süre · iptal · sadece GET · audit · rate limit'), tone: 'good', note: T('Each threat gets a measure: an unguessable token (I), expiry and revoke (S), GET only (T), an audit log (R), a rate limit (D), one document only (E). They go into the PR description.', 'Her tehdide bir önlem: tahmin edilemez token (I), süre ve iptal (S), sadece GET (T), audit log (R), rate limit (D), sadece tek doküman (E). Hepsi PR açıklamasına giriyor.') },
          { from: 'att', to: 'api', label: T('/s/AAAA…, /s/AAAB…', '/s/AAAA…, /s/AAAB…'), note: T('The stranger tries to guess other tokens.', 'Yabancı başka token\'ları tahmin etmeye çalışıyor.') },
          { from: 'api', to: 'att', label: T('404 × 30 → 429', '404 × 30 → 429'), tone: 'good', state: { api: { text: T('only shared docs', 'sadece paylaşılanlar'), tone: 'good' } }, note: T('There are 2²⁵⁶ possible tokens, and after 30 tries the rate limit stops them. Every real open is in the audit log.', '2²⁵⁶ olası token var ve 30 denemeden sonra rate limit onları durduruyor. Her gerçek açılış audit log\'da.') },
        ],
        result: { tone: 'good', text: T('Result: five minutes of questions turned into six concrete, testable measures.', 'Sonuç: beş dakikalık sorular altı somut, test edilebilir önleme dönüştü.') },
      },
    },
  };
})();
