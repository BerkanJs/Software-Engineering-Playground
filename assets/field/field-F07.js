/* Field note F07: What does "we passed 80%" mean? (coverage thresholds). Week 34. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F07',
    kind: 'field',
    weeks: ['34'],
    title: T("Coverage Fallacy (Goodhart's Law)", 'Coverage Yanılgısı (Goodhart Yasası)'),
    summary: T(
      'CI was green with a coverage threshold, yet none of this week\'s concurrency and error-handling bugs would have been caught. Untested files weren\'t counted, tests without expectations raised the number, and mocked databases can\'t race.',
      'CI coverage eşiğiyle yeşildi, ama bu haftanın eşzamanlılık ve hata yönetimi bug\'larının hiçbiri yakalanmazdı. Test edilmemiş dosyalar sayılmıyordu, beklentisiz testler sayıyı artırıyordu ve mock\'lanmış veritabanları yarışamaz.',
    ),
    rule: T(
      'Count every source file. Watch branches, not lines. Per-layer thresholds that only ratchet up, plus diff coverage on new code. Database-backed rules are tested against a real database.',
      'Her kaynak dosyayı say. Satırlara değil dallara bak. Sadece yukarı giden katmanlı eşikler ve yeni kod için diff coverage. Veritabanına dayanan kurallar gerçek bir veritabanıyla test edilir.',
    ),

    topics: [
      {
        id: 'counting',
        title: T('What gets counted', 'Ne sayılıyor'),
        problem: T('The report said 95%. It only counted files that some test imported; 16 of 20 service files had no tests at all and didn\'t appear in the report.', 'Rapor %95 diyordu. Sadece bir testin import ettiği dosyaları sayıyordu; 20 servis dosyasının 16\'sının hiç testi yoktu ve raporda görünmüyordu.'),
        stacks: {
          nest: {
            file: 'jest.config.js',
            lang: 'javascript',
            broken: `
module.exports = {
  rootDir: 'src',
  testRegex: '.*\\\\.spec\\\\.ts$',
  transform: { '^.+\\\\.(t|j)s$': 'ts-jest' },
  // No collectCoverageFrom: untested files are invisible. ||| collectCoverageFrom yok: test edilmemiş dosyalar görünmez.
  coverageThreshold: {
    global: { lines: 80 },        // one number, lines only ||| tek sayı, sadece satır
  },
};`,
            fixed: `
module.exports = {
  rootDir: 'src',
  testRegex: '.*\\\\.spec\\\\.ts$',
  transform: { '^.+\\\\.(t|j)s$': 'ts-jest' },
  // Count EVERY source file; exclude only files without logic. ||| HER kaynak dosyayı say; sadece mantıksız dosyaları hariç tut.
  collectCoverageFrom: [
    '**/*.(t|j)s',
    '!**/*.module.ts', '!**/*.dto.ts', '!**/*.entity.ts',
    '!**/main.ts', '!**/migrations/**', '!**/*.spec.ts',
  ],
  coverageThreshold: {
    global:                  { statements: 70, branches: 60, lines: 70 },   // ratchet: only goes up ||| cırcır: sadece yükselir
    './**/*.service.ts':     { statements: 85, branches: 80, lines: 85 },   // where the bugs live ||| bug'ların yaşadığı yer
    './**/*.guard.ts':       { statements: 90, branches: 85, lines: 90 },
    './**/*.controller.ts':  { statements: 50, branches: 40, lines: 50 },   // verified by e2e ||| e2e ile doğrulanır
  },
};
// .eslintrc: "jest/expect-expect": "error"  → a test without expect fails lint ||| expect'siz test lint'ten geçmez`,
            derived: [
              { title: T('4 of 20 services tested, those 4 at 95%', '20 servisin 4\'ü test edilmiş, o 4\'ü %95'), broken: bad(T('Report: <strong>95%</strong> ✓', 'Rapor: <strong>%95</strong> ✓')), fixed: good(T('Report: 19% → CI fails, gap is visible', 'Rapor: %19 → CI kırmızı, boşluk görünür')) },
              { title: T('<code>discount()</code> tested only for premium + total > 100', '<code>discount()</code> sadece premium + toplam > 100 için test edilmiş'), broken: bad(T('Lines 100% ✓', 'Satır %100 ✓')), fixed: good(T('Branches 50%: two untested scenarios reported', 'Dal %50: test edilmemiş iki senaryo raporlanıyor')) },
              { title: T('A test that only calls <code>service.create()</code>', 'Sadece <code>service.create()</code> çağıran bir test'), broken: bad(T('+15% coverage, +0 safety', '+%15 coverage, +0 güvence')), fixed: good(T('Lint error: test has no assertion', 'Lint hatası: testte beklenti yok')) },
            ],
          },
        },
        takeaways: [
          { title: T('Invisible files lie loudest', 'Görünmeyen dosyalar en yüksek sesle yalan söyler'), text: T('Without <code>collectCoverageFrom</code>, every number you see is meaningless.', '<code>collectCoverageFrom</code> olmadan gördüğün her sayı anlamsızdır.') },
          { title: T('Branches, not lines', 'Satır değil, dal'), text: T('Untested <code>else</code> and <code>catch</code> branches are where coverage still tells the truth.', 'Test edilmemiş <code>else</code> ve <code>catch</code> dalları coverage\'ın hâlâ doğruyu söylediği yerdir.') },
          { title: T('Use it to find the low', 'Düşük olanı bulmak için kullan'), text: T('A warning, never a trophy.', 'Bir uyarı, asla bir ödül değil.') },
        ],
      },

      {
        id: 'real-db',
        title: T('Mocks can\'t race', 'Mock\'lar yarışamaz'),
        problem: T('"Rejects a duplicate email" passed with a mocked repository, 100% covered. The real duplicate (two concurrent inserts) was never exercised, because the database that produces it was mocked away.', '"Aynı e-postayı reddeder" testi mock\'lanmış repository ile geçiyordu, %100 kapsanmıştı. Gerçek çift kayıt (iki eşzamanlı insert) hiç denenmedi, çünkü onu üreten veritabanı mock\'lanıp atılmıştı.'),
        stacks: {
          nest: {
            file: 'contacts/contacts.spec.ts',
            lang: 'typescript',
            broken: `
const repo = { findOne: jest.fn(), save: jest.fn() };

it('rejects a duplicate email', async () => {
  repo.findOne.mockResolvedValue({ id: '1', email: 'a@b.com' });
  await expect(service.create(tenantId, dto)).rejects.toThrow(ConflictError);
  // Verifies the mock answers "exists". The race never happens here. ||| Mock'un "var" dediğini doğruluyor. Yarış burada hiç olmuyor.
});`,
            fixed: `
// contacts.integration.spec.ts: a real Postgres with the real migrations. ||| contacts.integration.spec.ts: gerçek migration'larla gerçek bir Postgres.
let pg: StartedPostgreSqlContainer;
beforeAll(async () => {
  pg = await new PostgreSqlContainer('postgres:16').start();
  await runMigrations(pg.getConnectionUri());     // the unique index really exists ||| unique index gerçekten var
}, 60_000);
afterAll(() => pg.stop());

it('two concurrent signups with the same email: exactly one wins', async () => {
  const results = await Promise.allSettled([
    service.create(tenantId, { email: 'a@b.com', name: 'A' }),
    service.create(tenantId, { email: 'a@b.com', name: 'B' }),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(results.filter((r) => r.status === 'rejected' && r.reason instanceof ConflictError)).toHaveLength(1);
  expect(await repo.count({ where: { email: 'a@b.com' } })).toBe(1);
});`,
            derived: [
              { title: T('Code checks first, then inserts (no unique index)', 'Kod önce kontrol ediyor, sonra ekliyor (unique index yok)'), broken: bad(T('Mocked test passes', 'Mock\'lu test geçiyor')), fixed: good(T('Integration test fails: 2 rows', 'Entegrasyon testi kırmızı: 2 satır')) },
              { title: T('Unique index + 23505 translation in place', 'Unique index + 23505 çevirisi yerinde'), broken: good(T('Passes (for the wrong reason)', 'Geçiyor (yanlış sebeple)')), fixed: good(T('Passes: 1 × 201, 1 × ConflictError', 'Geçiyor: 1 × 201, 1 × ConflictError')) },
            ],
          },
        },
        takeaways: [
          { title: T('The database is the subject', 'Test edilen veritabanıdır'), text: T('When correctness comes from a constraint, mocking it removes the thing under test.', 'Doğruluk bir kısıttan geliyorsa onu mock\'lamak test edilen şeyi ortadan kaldırır.') },
          { title: T('Concurrency needs <code>Promise.all</code>', 'Eşzamanlılık <code>Promise.all</code> ister'), text: T('A single sequential call never reproduces a race.', 'Tek bir sıralı çağrı asla bir yarışı yeniden üretmez.') },
          { title: T('Containers are cheap now', 'Container\'lar artık ucuz'), text: T('Testcontainers starts Postgres in seconds, locally and in CI.', 'Testcontainers Postgres\'i saniyeler içinde başlatır, lokalde ve CI\'da.') },
        ],
      },

      {
        id: 'diff-coverage',
        title: T('Ratchet & diff coverage in CI', 'CI\'da cırcır ve diff coverage'),
        problem: T('The global threshold was stuck at 70%. A PR with 400 untested new lines moved it by 0.4% and passed.', 'Global eşik %70\'te takılıydı. 400 satır test edilmemiş yeni kod içeren bir PR sayıyı %0,4 oynattı ve geçti.'),
        stacks: {
          docker: {
            file: '.github/workflows/ci.yml',
            lang: 'yaml',
            broken: `
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      # Unit tests with mocks only; one global number. ||| Sadece mock'lu unit testler; tek global sayı.
      - run: npm run test:cov`,
            fixed: `
jobs:
  test:
    runs-on: ubuntu-latest
    services:                                   # real dependencies for integration tests ||| entegrasyon testleri için gerçek bağımlılıklar
      postgres: { image: postgres:16, env: { POSTGRES_PASSWORD: test }, ports: ['5432:5432'] }
      redis:    { image: redis:7, ports: ['6379:6379'] }
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }                # history for the diff ||| diff için geçmiş
      - run: npm ci
      - run: npm run test:cov                   # per-layer thresholds from jest.config ||| jest.config'deki katmanlı eşikler
      # Lines changed in THIS PR must be ≥ 85% covered. ||| BU PR'da değişen satırların ≥ %85'i kapsanmalı.
      - run: npx diff-test-coverage -c coverage/lcov.info -t lcov -b origin/\${{ github.base_ref }} -l 85 -- --exit-code
      - run: npm run test:integration           # Testcontainers / services above ||| Testcontainers / yukarıdaki servisler
        env: { DATABASE_URL: postgres://postgres:test@localhost:5432/postgres }`,
            derived: [
              { title: T('PR adds 400 lines, 0 tests', 'PR 400 satır ekliyor, 0 test'), broken: bad(T('Global 70.4% → 70.0%: passes', 'Global %70,4 → %70,0: geçiyor')), fixed: good(T('Diff coverage 0% &lt; 85%: fails', 'Diff coverage %0 &lt; %85: kırmızı')) },
              { title: T('Old untested module, small fix in it', 'Eski test edilmemiş modül, içinde küçük bir düzeltme'), broken: good(T('Passes', 'Geçiyor')), fixed: good(T('Only the changed lines need tests', 'Sadece değişen satırlar test istiyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Don\'t pay old debt, stop new debt', 'Eski borcu ödeme, yeni borcu durdur'), text: T('Diff coverage is fair to the team and strict on what\'s new.', 'Diff coverage ekibe adil, yeniye karşı katıdır.') },
          { title: T('Ratchet, never a big push', 'Cırcır, asla büyük hamle'), text: T('Raise the floor a little whenever the real number passes it.', 'Gerçek sayı tabanı geçtikçe tabanı biraz yükselt.') },
          { title: T('Mutation tests for the core', 'Çekirdek için mutasyon testi'), text: T('They answer "would the tests notice a bug?", which coverage can\'t.', '"Testler bir bug\'ı fark eder mi?" sorusunu cevaplarlar; coverage cevaplayamaz.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F07 = {
    counting: {
      whatIf: [
        T('The team relaxes because of a number that measures the easy part of the code.', 'Ekip, kodun kolay kısmını ölçen bir sayı yüzünden rahatlar.'),
        T('People write tests to move the number, not to catch bugs.', 'İnsanlar bug yakalamak için değil, sayıyı oynatmak için test yazar.'),
      ],
      logs: { nest: { broken: ['> npm run test:cov', 'i Lines: 95.12% (412/433)', 'i ✓ coverage threshold met'], fixed: ['> npm run test:cov', 'w Lines: 19.40% (412/2124) · Branches: 11.8%', 'e coverage threshold for ./**/*.service.ts not met'] } },
    },
    'real-db': {
      whatIf: [
        T('Race-condition fixes ship without any test that could ever fail.', 'Yarış düzeltmeleri, hiç kırılamayacak testlerle yayına çıkar.'),
        T('A removed unique index in a migration goes unnoticed, because every test mocks the repository.', 'Bir migration\'da kaldırılan unique index fark edilmez, çünkü her test repository\'yi mock\'lar.'),
      ],
      logs: { nest: { broken: ['> jest contacts.spec.ts', 'i ✓ rejects a duplicate email (3 ms)'], fixed: ['> jest contacts.integration.spec.ts', 'i postgres:16 started in 2.1 s', 'i ✓ two concurrent signups: exactly one wins (41 ms)'] } },
    },
    'diff-coverage': {
      whatIf: [
        T('Coverage slowly decays one "small" PR at a time, and nobody can say when it happened.', 'Coverage her seferinde "küçük" bir PR ile yavaşça erir ve kimse bunun ne zaman olduğunu söyleyemez.'),
        T('A big "raise coverage to 80%" project gets scheduled, then cancelled.', '"Coverage\'ı %80\'e çıkar" diye büyük bir proje planlanır, sonra iptal edilir.'),
      ],
      logs: { docker: { broken: ['> npm run test:cov', 'i global lines 70.0% ≥ 70% ✓'], fixed: ['> diff-test-coverage -l 85', 'e src/exports/exports.service.ts: 0/212 changed lines covered', 'e diff coverage 0.0% < 85%'] } },
    },
  };
})();
