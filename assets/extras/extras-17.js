/* Case 17 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['17'] = {
    lockfile: {
      whatIf: [
        T('Every build becomes a fresh download of whatever versions exist at that minute. A malicious release that lives on npm for only a few hours still reaches every team that happened to build during those hours.', 'Her build, o dakikada var olan sürümlerin yeni bir indirmesine dönüşür. npm\'de sadece birkaç saat kalan zararlı bir sürüm bile, tam o saatlerde build alan her ekibe ulaşır.'),
        T('Bugs become impossible to reproduce: production runs versions no developer has on their machine, and "it worked on my machine" is literally true.', 'Hatalar tekrarlanamaz hale gelir: production hiçbir geliştiricinin bilgisayarında olmayan sürümlerle çalışır ve "bende çalışıyordu" kelimenin tam anlamıyla doğrudur.'),
      ],
      logs: {
        nest: {
          broken: [
            '> docker build . (10:40)',
            'i npm install: added 812 packages',
            'w ua-parser-js 0.7.29 (published 10:15)',
            'e [prod] unknown process "jsextension" using 100% CPU',
          ],
          fixed: [
            '> docker build . (10:40)',
            'i npm ci: added 812 packages from package-lock.json',
            'i ua-parser-js 0.7.28 (integrity sha512-… ok)',
          ],
        },
        dotnet: {
          broken: [
            '> dotnet restore',
            'info: Newtonsoft.Json 13.* resolved to 13.0.4 (was 13.0.3 yesterday)',
          ],
          fixed: [
            '> dotnet restore --locked-mode',
            'info: Restored from packages.lock.json (no changes)',
          ],
        },
        react: {
          broken: [
            '> npm install (CI)',
            'w package-lock.json modified during CI (37 packages changed)',
          ],
          fixed: [
            '> npm ci --ignore-scripts',
            'i added 1,204 packages in 9s (lockfile unchanged)',
          ],
        },
      },
    },

    audit: {
      whatIf: [
        T('Known vulnerabilities are public: once an advisory is published, attackers scan the internet for apps still running the old version, often within days.', 'Bilinen açıklar herkese açıktır: bir uyarı yayınlandığında saldırganlar, hâlâ eski sürümü çalıştıran uygulamaları bulmak için interneti tarar; çoğu zaman birkaç gün içinde.'),
        T('Without regular small updates, the day you must patch urgently turns into upgrading years of breaking changes at once, under pressure.', 'Düzenli küçük güncellemeler olmadan, acil yama yapman gereken gün, yılların kırıcı değişikliklerini baskı altında tek seferde yükseltmeye dönüşür.'),
      ],
      logs: {
        nest: {
          broken: [
            '# No audit in CI. ||| CI\'da audit yok.',
            '# 4 months later, a pentest report: "critical CVE in production dependency". ||| 4 ay sonra bir pentest raporu: "production bağımlılığında kritik CVE".',
          ],
          fixed: [
            '> npm audit --omit=dev --audit-level=high',
            'e 1 critical: Prototype Pollution in some-lib <4.17.3',
            'i [dependabot] opened PR "Bump some-lib from 4.17.2 to 4.17.3 (security)"',
            'i CI green → merged (3 h after the advisory)',
          ],
        },
        dotnet: {
          broken: [
            'warn NU1903: Package \'System.Text.RegularExpressions\' 4.3.0 has a known high severity vulnerability',
            'info: Build succeeded. 214 Warning(s)',
          ],
          fixed: [
            'error NU1903: Package \'System.Text.RegularExpressions\' 4.3.0 has a known high severity vulnerability',
            'info: Build FAILED.',
          ],
        },
        react: {
          broken: [
            'i [renovate] 41 open PRs',
            'w security PR #812 open for 23 days',
          ],
          fixed: [
            'i [renovate] Monday: 1 PR "minor & patch" (14 packages)',
            'i [renovate] security PR opened immediately, merged same day',
            'i skipped some-pkg 3.2.1 (released 6 h ago, minimumReleaseAge 3 days)',
          ],
        },
      },
    },

    deps: {
      whatIf: [
        T('Every package is a person or account you trust with your production environment. Sixty tiny packages means sixty chances for one stolen password, one sold domain or one angry maintainer.', 'Her paket, production ortamını emanet ettiğin bir kişi ya da hesaptır. Altmış küçük paket, çalınan bir şifre, satılan bir alan adı ya da kızgın bir bakımcı için altmış şans demektir.'),
        T('A third-party script on your page can read everything the user types into it, including passwords and card numbers.', 'Sayfandaki üçüncü parti bir script, kullanıcının sayfaya yazdığı her şeyi okuyabilir; şifreler ve kart numaraları dahil.'),
      ],
      logs: {
        nest: {
          broken: [
            '> npm ls --all | wc -l',
            'i 66 packages for date formatting, ids, http and padding',
            'w npm WARN deprecated request@2.88.2',
          ],
          fixed: [
            '> npm ls --all | wc -l',
            'i 0 extra packages (fetch, Intl, structuredClone, crypto.randomUUID)',
          ],
        },
        dotnet: {
          broken: [
            '> dotnet list package --deprecated',
            'warn SomeUnmaintained.RateLimiter 1.0.3 (Legacy, no longer maintained)',
          ],
          fixed: [
            '> dotnet list package --deprecated',
            'info: No deprecated packages',
          ],
        },
        react: {
          broken: [
            'i GET https://cdn.polyfill.io/v3/polyfill.min.js → 200 (content changed)',
            'e visitor redirected to a betting site',
          ],
          fixed: [
            'e Failed to find a valid digest in the \'integrity\' attribute for resource \'…/widget.min.js\'. The resource has been blocked.',
            'i page works; widget not shown',
          ],
        },
      },
    },

    scripts: {
      whatIf: [
        T('An install script runs before any of your code, with access to the developer\'s SSH keys and npm token, or to every secret in the CI environment. Stolen npm tokens are then used to publish infected versions of that developer\'s own packages.', 'Bir kurulum script\'i senin kodundan önce çalışır; geliştiricinin SSH anahtarlarına ve npm token\'ına ya da CI ortamındaki her secret\'a erişimi vardır. Çalınan npm token\'ları sonra o geliştiricinin kendi paketlerinin enfekte sürümlerini yayınlamak için kullanılır.'),
        T('With dependency confusion, the attacker\'s code runs inside your company\'s builds even though you never typed its name: it has the same name as your private package.', 'Dependency confusion\'da saldırganın kodu, adını hiç yazmamış olsan bile şirketinin build\'lerinde çalışır: senin özel paketinle aynı ada sahiptir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> npm ci (CI, NPM_TOKEN + AWS_* in env)',
            'i > some-dep@2.3.1 postinstall: node setup.js',
            'w outbound POST https://webhook.site/… (2.1 KB)',
            '# Tokens gone before the tests even started. ||| Token\'lar testler başlamadan gitti.',
          ],
          fixed: [
            '> npm ci (ignore-scripts=true)',
            'i skipped 23 install scripts',
            '> npm rebuild bcrypt sharp && npx prisma generate',
          ],
        },
        dotnet: {
          broken: [
            '> dotnet restore',
            'info: Acme.Logging 99.0.0 from nuget.org (expected 2.4.0 from acme)',
          ],
          fixed: [
            '> dotnet restore',
            'info: Acme.Logging 2.4.0 from acme (source mapping)',
          ],
        },
        react: {
          broken: [
            '> uses: tj-actions/changed-files@v45',
            'w tag v45 now points to a different, unreviewed commit',
            'e secrets printed (base64) in the job log',
          ],
          fixed: [
            '> uses: tj-actions/changed-files@<pinned sha>',
            'i same reviewed commit; permissions: contents: read',
          ],
        },
      },
    },

    stride: {
      whatIf: [
        T('Features built without a quick threat model ship the obvious holes: guessable ids, no expiry, no audit trail, write access where only read was intended. Each one is cheap to avoid in design and expensive to fix after release.', 'Kısa bir threat model olmadan yapılan özellikler bariz açıklarla yayınlanır: tahmin edilebilir id\'ler, son kullanma yok, audit izi yok, sadece okuma amaçlanan yerde yazma yetkisi. Her biri tasarımda kaçınması ucuz, yayından sonra düzeltmesi pahalı.'),
        T('When something does leak, without an audit log you can\'t tell customers what was exposed or to whom, which turns one incident into a much larger one.', 'Bir şey sızdığında, audit log yoksa müşterilere neyin, kime açığa çıktığını söyleyemezsin; bu da tek bir olayı çok daha büyük bir olaya dönüştürür.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /share/1 … /share/50000 (one IP, 4 min)',
            'w 200 × 41,872',
            '# Every document downloaded; no log of which ones. ||| Her doküman indirildi; hangileri olduğuna dair kayıt yok.',
          ],
          fixed: [
            '> GET /s/AAAA… × 30',
            'i 404 × 30 (no such share)',
            'w 429 Too Many Requests (Retry-After: 60)',
            'i [audit] share.opened sh_91 ip 198.51.100.4 (legit open)',
          ],
        },
        dotnet: {
          broken: [
            '> GET /share/1043 (anonymous)',
            'info: 200 Document 1043 (tenant 9)',
          ],
          fixed: [
            '> GET /s/CfDJ8… (anonymous, tampered)',
            'info: TryUnprotect failed → 404',
          ],
        },
        react: {
          broken: [
            'i link pasted into #general (412 members)',
            'w no way to revoke',
          ],
          fixed: [
            'i [ShareDialog] revoke sh_91',
            '> DELETE /shares/sh_91 → 204; link now returns 404',
          ],
        },
      },
    },
  };
})();
