/* Field note F13: Deploy & image pipeline ("it worked locally because I did it by hand"). Week 35. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F13',
    kind: 'field',
    weeks: ['35'],
    title: T('Dev/Prod Parity & Expand–Contract Migrations', 'Dev/Prod Parity ve Expand–Contract Migration'),
    summary: T(
      'The behaviour app\'s first production release crashed on the first real request: the migration had only ever been run by hand, the health check only asked "is the process up?", and the compose file pulled <code>:latest</code>.',
      'Davranış uygulamasının canlıya ilk çıkışı ilk gerçek istekte çöktü: migration sadece elle çalıştırılmıştı, sağlık kontrolü sadece "süreç ayakta mı?" diye soruyordu ve compose dosyası <code>:latest</code> çekiyordu.',
    ),
    rule: T(
      'Every step production needs is written in the pipeline. Migrations run once, before the app, and are expand-then-contract. Readiness checks the database and the schema version. Images are pinned by digest.',
      'Canlının ihtiyaç duyduğu her adım hatta yazılıdır. Migration\'lar uygulamadan önce bir kez çalışır ve önce genişlet sonra daralt yapılır. Readiness veritabanını ve şema sürümünü kontrol eder. İmajlar digest ile sabitlenir.',
    ),

    topics: [
      {
        id: 'migrate-step',
        title: T('The migration step nobody wrote down', 'Kimsenin yazmadığı migration adımı'),
        problem: T('Locally: <code>npm run migration:run</code> by hand, then start. In production the container just started the app, the health check passed, and the first query hit the old schema.', 'Lokalde: elle <code>npm run migration:run</code>, sonra başlat. Canlıda container sadece uygulamayı başlattı, sağlık kontrolü geçti ve ilk sorgu eski şemaya çarptı.'),
        stacks: {
          docker: {
            file: 'docker-compose.prod.yml',
            lang: 'yaml',
            broken: `
services:
  behaviour-api:
    image: ghcr.io/acme/behaviour-api:latest        # a moving pointer ||| hareket eden bir işaretçi
    command: ["node", "dist/main.js"]                # no migration anywhere ||| hiçbir yerde migration yok
    env_file: .env
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]   # "process is up" only ||| sadece "süreç ayakta"`,
            fixed: `
services:
  migrate:                                           # runs once, before the app ||| bir kez, uygulamadan önce çalışır
    image: ghcr.io/acme/behaviour-api@sha256:4be1…c09
    command: ["node", "dist/migrate.js"]             # runs pending migrations under an advisory lock ||| bekleyen migration'ları advisory lock altında çalıştırır
    env_file: .env
    restart: "no"

  behaviour-api:
    image: ghcr.io/acme/behaviour-api@sha256:4be1…c09   # exactly the image CI tested ||| CI'ın test ettiği imajın ta kendisi
    command: ["node", "dist/main.js"]
    env_file: .env
    depends_on:
      migrate: { condition: service_completed_successfully }   # no migration, no app ||| migration yoksa uygulama yok
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health/ready"]   # DB + schema version ||| DB + şema sürümü
      interval: 10s
      retries: 6`,
            derived: [
              { title: T('First release with a new table', 'Yeni tablolu ilk sürüm'), broken: crash(T('Health check green, first request → <code>relation "events_v2" does not exist</code>', 'Sağlık kontrolü yeşil, ilk istek → <code>relation "events_v2" does not exist</code>')), fixed: good(T('Migrate job runs, then the app starts', 'Migrate işi çalışıyor, sonra uygulama başlıyor')) },
              { title: T('Migration fails halfway', 'Migration yarıda başarısız oluyor'), broken: bad(T('App starts anyway against a half-migrated schema', 'Uygulama yarım kalmış şemaya karşı yine de başlıyor')), fixed: good(T('App never starts; old version keeps serving', 'Uygulama hiç başlamıyor; eski sürüm hizmet vermeye devam ediyor')) },
              { title: T('Scaled to 3 replicas', '3 kopyaya ölçeklendi'), broken: bad(T('(if migrating at start) 3 pods migrate at once', '(başlangıçta migrate ediliyorsa) 3 pod aynı anda migrate ediyor')), fixed: good(T('One migrate job, then 3 app replicas', 'Tek migrate işi, sonra 3 uygulama kopyası')) },
            ],
          },
          nest: {
            file: 'health/health.controller.ts',
            lang: 'typescript',
            broken: `
@Public() @Get('health')
health() {
  return { status: 'ok' };          // true even when the schema is wrong ||| şema yanlışken bile doğru
}`,
            fixed: `
@Public() @Get('health/live')
live() { return { status: 'ok' }; }                 // process alive: restart if not ||| süreç canlı: değilse yeniden başlat

@Public() @Get('health/ready')
async ready() {
  // Ready = can serve real traffic: DB reachable AND expected schema applied. ||| Hazır = gerçek trafiğe hizmet verebilir: DB erişilebilir VE beklenen şema uygulanmış.
  const [{ name }] = await this.db.query('SELECT name FROM migrations ORDER BY id DESC LIMIT 1');
  if (name !== EXPECTED_LATEST_MIGRATION) {
    throw new ServiceUnavailableException({ code: 'SCHEMA_BEHIND', have: name, want: EXPECTED_LATEST_MIGRATION });
  }
  return { status: 'ready', schema: name };
}`,
            derived: [
              { title: T('App started on the old schema', 'Uygulama eski şemayla başladı'), broken: bad(T('200 "ok": orchestrator sends traffic', '200 "ok": orkestratör trafik gönderiyor')), fixed: good(T('503 <code>SCHEMA_BEHIND</code>: no traffic until fixed', '503 <code>SCHEMA_BEHIND</code>: düzelene kadar trafik yok')) },
            ],
          },
        },
        takeaways: [
          { title: T('Manual = forgotten', 'Elle = unutulmuş'), text: T('If you can\'t rebuild production from the written steps alone, a step is missing.', 'Canlıyı sadece yazılı adımlarla yeniden kuramıyorsan bir adım eksiktir.') },
          { title: T('"Deploy succeeded" isn\'t success', '"Deploy başarılı" başarı değildir'), text: T('Readiness must check what real requests need: the database and the schema.', 'Readiness gerçek isteklerin ihtiyacını kontrol etmeli: veritabanı ve şema.') },
          { title: T('One pod today, three tomorrow', 'Bugün bir pod, yarın üç'), text: T('A separate migrate step stays correct when you scale.', 'Ayrı bir migrate adımı ölçeklendiğinde de doğru kalır.') },
        ],
      },

      {
        id: 'expand-contract',
        title: T('Expand, then contract', 'Önce genişlet, sonra daralt'),
        problem: T('A rename (<code>phone</code> → <code>phone_e164</code>) shipped as one migration. During the rolling update the old pods were still selecting <code>phone</code> for about a minute.', 'Bir yeniden adlandırma (<code>phone</code> → <code>phone_e164</code>) tek bir migration olarak çıktı. Kademeli güncelleme sırasında eski pod\'lar yaklaşık bir dakika boyunca hâlâ <code>phone</code> seçiyordu.'),
        stacks: {
          sql: {
            file: 'migrations/*.sql',
            lang: 'sql',
            broken: `
-- One step: breaks every old pod still running during the rollout. ||| Tek adım: dağıtım sırasında hâlâ çalışan her eski pod'u bozar.
ALTER TABLE contacts RENAME COLUMN phone TO phone_e164;
ALTER TABLE contacts ALTER COLUMN phone_e164 SET NOT NULL;`,
            fixed: `
-- Deploy 1 (EXPAND): additive only. Old code keeps working. ||| Deploy 1 (GENİŞLET): sadece ekleme. Eski kod çalışmaya devam eder.
ALTER TABLE contacts ADD COLUMN phone_e164 text;                   -- nullable for now ||| şimdilik null olabilir
UPDATE contacts SET phone_e164 = normalize_phone(phone) WHERE phone_e164 IS NULL;   -- backfill in batches ||| gruplar halinde doldur
-- new code writes BOTH columns and reads phone_e164 ||| yeni kod İKİ kolona da yazar ve phone_e164'ü okur

-- Deploy 2 (CONTRACT), after nothing reads phone any more: ||| Deploy 2 (DARALT), artık hiçbir şey phone okumadığında:
ALTER TABLE contacts ALTER COLUMN phone_e164 SET NOT NULL;
ALTER TABLE contacts DROP COLUMN phone;`,
            derived: [
              { title: T('Rolling update, old and new pods side by side for ≈ 60 s', 'Kademeli güncelleme, eski ve yeni pod\'lar ≈ 60 sn yan yana'), broken: crash(T('Old pods: <code>column "phone" does not exist</code> → wave of 500s', 'Eski pod\'lar: <code>column "phone" does not exist</code> → 500 dalgası')), fixed: good(T('Both versions work against the expanded schema', 'İki sürüm de genişletilmiş şemayla çalışıyor')) },
              { title: T('Need to roll back the code', 'Kodu geri almak gerekiyor'), broken: bad(T('Old code needs <code>phone</code>, which is gone', 'Eski kod artık olmayan <code>phone</code>\'u istiyor')), fixed: good(T('Old code still finds <code>phone</code> until deploy 2', 'Eski kod deploy 2\'ye kadar <code>phone</code>\'u buluyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Two versions run at once', 'İki sürüm aynı anda çalışır'), text: T('Every migration must work with the code that is still running.', 'Her migration hâlâ çalışan kodla da çalışmalı.') },
          { title: T('Rename, drop, NOT NULL: split them', 'Rename, drop, NOT NULL: böl'), text: T('Add first, switch the code, remove in the next deploy.', 'Önce ekle, kodu geçir, sonraki deploy\'da kaldır.') },
          { title: T('Forward, not back', 'Geri değil, ileri'), text: T('Code can be rolled back; data changes usually can\'t. Design forward-compatible.', 'Kod geri alınabilir; veri değişiklikleri genelde alınamaz. İleriye uyumlu tasarla.') },
        ],
      },

      {
        id: 'image-pin',
        title: T('Pin the image, not a tag', 'Etiketi değil, imajı sabitle'),
        problem: T('Two servers pulled <code>behaviour-api:latest</code> an hour apart and behaved differently. It looked like corruption; it was two different images behind the same tag. GHCR pulls also failed because the package was private.', 'İki sunucu bir saat arayla <code>behaviour-api:latest</code> çekti ve farklı davrandı. Bozulma gibi göründü; aynı etiketin arkasında iki farklı imaj vardı. Paket private olduğu için GHCR\'dan çekmeler de başarısız oldu.'),
        stacks: {
          docker: {
            file: '.github/workflows/release.yml',
            lang: 'yaml',
            broken: `
- run: |
    echo "\${{ secrets.MY_GITHUB_PASSWORD }}" | docker login ghcr.io -u me --password-stdin   # a password, not a token ||| token değil, parola
    docker build -t ghcr.io/Acme/Behaviour-API:latest .      # uppercase: rejected ||| büyük harf: reddedilir
    docker push ghcr.io/Acme/Behaviour-API:latest
- run: ssh prod "docker compose pull && docker compose up -d"   # pulls whatever latest is now ||| latest şu an ne ise onu çeker`,
            fixed: `
permissions: { contents: read, packages: write }
steps:
  - uses: docker/login-action@v3
    with: { registry: ghcr.io, username: \${{ github.actor }}, password: \${{ secrets.GITHUB_TOKEN }} }
  - id: build
    uses: docker/build-push-action@v6
    with:
      push: true
      tags: ghcr.io/acme/behaviour-api:\${{ github.sha }}   # lowercase, one tag per commit ||| küçük harf, commit başına bir etiket
  # Deploy the exact bytes that were built and tested. ||| Build edilip test edilen baytların ta kendisini deploy et.
  - run: ssh prod "IMAGE=ghcr.io/acme/behaviour-api@\${{ steps.build.outputs.digest }} ./deploy.sh"
# Production server: docker login ghcr.io with a token that has read:packages ||| Canlı sunucu: read:packages yetkili bir token ile docker login ghcr.io`,
            derived: [
              { title: T('Two servers pull an hour apart', 'İki sunucu bir saat arayla çekiyor'), broken: bad(T('Different images, "same" version', 'Farklı imajlar, "aynı" sürüm')), fixed: good(T('Identical digest on both', 'İkisinde de aynı digest')) },
              { title: T('Roll back to yesterday', 'Düne geri dön'), broken: bad(T('Which image was "latest" yesterday? Unknown', 'Dün "latest" hangi imajdı? Bilinmiyor')), fixed: good(T('Redeploy yesterday\'s digest', 'Dünkü digest\'i yeniden deploy et')) },
              { title: T('Server pulls a private package', 'Sunucu private bir paketi çekiyor'), broken: bad(T('<code>denied</code> / <code>unauthorized</code>', '<code>denied</code> / <code>unauthorized</code>')), fixed: good(T('Pulls with a read:packages token', 'read:packages token ile çekiyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('<code>latest</code> is a pointer', '<code>latest</code> bir işaretçidir'), text: T('It moves without telling you. A digest never does.', 'Sana söylemeden hareket eder. Digest asla etmez.') },
          { title: T('Corruption or wrong image?', 'Bozulma mı, yanlış imaj mı?'), text: T('Compare digests before rebuilding anything.', 'Herhangi bir şeyi yeniden build etmeden önce digest\'leri karşılaştır.') },
          { title: T('GHCR checklist', 'GHCR kontrol listesi'), text: T('Token not password, lowercase names, packages private by default.', 'Parola değil token, küçük harf isimler, paketler varsayılan olarak private.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F13 = {
    'migrate-step': {
      whatIf: [
        T('The outage starts minutes after a "successful" deploy, so nobody connects it to the deploy at first.', 'Kesinti "başarılı" bir deploy\'dan dakikalar sonra başlar, bu yüzden ilk başta kimse onu deploy ile ilişkilendirmez.'),
        T('Every manual step you skip writing down is the next production incident.', 'Yazmayı atladığın her elle yapılan adım, bir sonraki canlı olayıdır.'),
      ],
      logs: {
        docker: { broken: ['> docker compose up -d', 'i behaviour-api healthy', 'e [api] QueryFailedError: relation "events_v2" does not exist'], fixed: ['> docker compose up -d', 'i migrate: 3 pending migrations applied (2.4 s)', 'i migrate exited 0 → starting behaviour-api', 'i behaviour-api ready (schema 20260828_events_v2)'] },
        nest: { broken: ['> GET /health', 'i 200 {"status":"ok"}'], fixed: ['> GET /health/ready', 'w 503 {"code":"SCHEMA_BEHIND","have":"20260801_init","want":"20260828_events_v2"}'] },
      },
    },
    'expand-contract': {
      whatIf: [
        T('Every schema change causes a short burst of 500s that nobody can explain afterwards.', 'Her şema değişikliği, sonradan kimsenin açıklayamadığı kısa bir 500 patlamasına yol açar.'),
        T('Rollbacks become impossible, because the old code no longer fits the database.', 'Geri dönüşler imkânsız hale gelir, çünkü eski kod artık veritabanına uymaz.'),
      ],
      logs: { sql: { broken: ['i 14:00:02 migration rename phone → phone_e164', 'e 14:00:03–14:01:01 old pod: column "phone" does not exist (×312)'], fixed: ['i deploy 1: ADD COLUMN phone_e164 · backfill 48,210 rows', 'i deploy 2 (next week): DROP COLUMN phone'] } },
    },
    'image-pin': {
      whatIf: [
        T('Two servers "on the same version" behave differently and nobody can tell why.', '"Aynı sürümdeki" iki sunucu farklı davranır ve kimse nedenini söyleyemez.'),
        T('A rollback deploys whatever the tag happens to point to today.', 'Bir geri dönüş, etiketin bugün gösterdiği şeyi deploy eder.'),
      ],
      logs: { docker: { broken: ['> docker pull ghcr.io/acme/behaviour-api:latest', 'w server A: sha256:4be1…  server B: sha256:91d7…'], fixed: ['> docker pull ghcr.io/acme/behaviour-api@sha256:4be1…c09', 'i server A: sha256:4be1…  server B: sha256:4be1…'] } },
    },
  };
})();
