/* Field note F15: CDN (a learning note, not an incident). Week 35. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F15',
    kind: 'field',
    weeks: ['35'],
    title: T('CDN & HTTP Caching (Cache-Control)', 'CDN ve HTTP Caching (Cache-Control)'),
    summary: T(
      'Not a wall I hit, a topic I wanted to learn (marked as such in the notebook). At ≈ 1,000 users mostly in one country, a CDN\'s value is offloading static files and absorbing spikes, not latency. Its risk is the F10 leak with the largest blast radius.',
      'Çarptığım bir duvar değil, öğrenmek istediğim bir konu (defterde de böyle işaretli). Çoğu tek ülkede olan ≈ 1.000 kullanıcıda CDN\'in değeri gecikme değil, statik dosyaları sunucudan almak ve ani yükleri emmek. Riski, F10\'daki sızıntının en geniş etki alanlı hali.',
    ),
    rule: T(
      'Headers first, CDN second. Hashed static files: <code>public, max-age=31536000, immutable</code>. Anything personal: <code>private</code> (or <code>no-store</code>). <code>Vary</code> only on headers that really change the response.',
      'Önce başlıklar, sonra CDN. İçerik özetli statik dosyalar: <code>public, max-age=31536000, immutable</code>. Kişiye özel her şey: <code>private</code> (ya da <code>no-store</code>). <code>Vary</code> sadece cevabı gerçekten değiştiren başlıklarda.',
    ),

    topics: [
      {
        id: 'cache-headers',
        title: T('Caching headers per route', 'Route bazında önbellek başlıkları'),
        problem: T('Before putting a CDN in front: nothing set <code>Cache-Control</code>, so every layer would apply its own defaults. Hashed assets were re-downloaded on every visit, and nothing stopped a shared cache from keeping API responses.', 'Önüne bir CDN koymadan önce: hiçbir şey <code>Cache-Control</code> ayarlamıyordu, yani her katman kendi varsayılanını uygulayacaktı. İçerik özetli dosyalar her ziyarette yeniden indiriliyordu ve hiçbir şey ortak bir cache\'in API cevaplarını saklamasını engellemiyordu.'),
        stacks: {
          nginx: {
            file: 'nginx/conf.d/web.conf',
            lang: 'nginx',
            broken: `
server {
    # No caching policy anywhere: browsers and any CDN guess. ||| Hiçbir yerde önbellek politikası yok: tarayıcılar ve herhangi bir CDN tahmin ediyor.
    location /_next/static/ { proxy_pass http://web:3000; }
    location /api/          { proxy_pass http://api:3000; }
    location /              { proxy_pass http://web:3000; }
}`,
            fixed: `
server {
    # Hashed file names never change content: cache for a year at every layer. ||| İçerik özetli dosya adlarının içeriği hiç değişmez: her katmanda bir yıl cache'le.
    location /_next/static/ {
        proxy_pass http://web:3000;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
    }
    # Personal data: never in a shared cache. ||| Kişisel veri: asla ortak bir cache'te değil.
    location /api/ {
        proxy_pass http://api:3000;
        add_header Cache-Control "private, no-store" always;
    }
    # HTML: short, revalidated; personal pages are private. ||| HTML: kısa, yeniden doğrulanan; kişisel sayfalar private.
    location / {
        proxy_pass http://web:3000;
        add_header Cache-Control "private, no-cache" always;
    }
}`,
            derived: [
              { title: T('Returning visitor loads the app', 'Geri gelen ziyaretçi uygulamayı açıyor'), broken: bad(T('JS/CSS revalidated or re-downloaded', 'JS/CSS yeniden doğrulanıyor ya da yeniden indiriliyor'), '≈ 1.2 MB'), fixed: good(T('Served from browser cache', 'Tarayıcı cache\'inden geliyor'), '≈ 0 KB') },
              { title: T('A CDN is added in front later', 'Önüne sonradan bir CDN ekleniyor'), broken: crash(T('CDN defaults may cache <code>/api/customers</code> → <strong>served to other users</strong>', 'CDN varsayılanları <code>/api/customers</code>\'ı cache\'leyebilir → <strong>başka kullanıcılara sunulur</strong>')), fixed: good(T('<code>private, no-store</code>: the edge never keeps it', '<code>private, no-store</code>: kenar asla saklamaz')) },
              { title: T('New deploy', 'Yeni deploy'), broken: bad(T('Needs a manual purge (forgotten sometimes)', 'Elle purge gerekiyor (bazen unutuluyor)')), fixed: good(T('New hashed names: no purge needed', 'Yeni özetli isimler: purge gerekmiyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Private when in doubt', 'Şüphedeysen private'), text: T('A missed cache hit costs milliseconds; a public personal response costs a privacy incident.', 'Kaçan bir cache isabeti milisaniyelere mal olur; public işaretli kişisel bir cevap bir gizlilik olayına.') },
          { title: T('Hash, then cache forever', 'Özetle, sonra sonsuza kadar cache\'le'), text: T('Content-hashed names make long lifetimes safe and purges unnecessary.', 'İçerik özetli isimler uzun süreleri güvenli, purge\'ü gereksiz kılar.') },
          { title: T('Know why you want it', 'Neden istediğini bil'), text: T('At this scale: offload static files and absorb spikes. "Speed" alone won\'t show up.', 'Bu ölçekte: statik dosyaları sunucudan al ve ani yükleri em. Tek başına "hız" görünmez.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F15 = {
    'cache-headers': {
      whatIf: [
        T('The day a CDN is switched on, its defaults decide what\'s shared, and you find out from a user who saw someone else\'s data.', 'CDN\'in açıldığı gün neyin paylaşılacağına onun varsayılanları karar verir ve bunu başkasının verisini gören bir kullanıcıdan öğrenirsin.'),
        T('Without long-lived hashed assets, the CDN keeps asking the origin, and the offloading benefit never shows up.', 'Uzun ömürlü özetli dosyalar olmadan CDN origin\'e sormaya devam eder ve yük alma faydası hiç görünmez.'),
      ],
      logs: { nginx: { broken: ['> curl -I /_next/static/chunks/app-3f9c1.js', 'w (no Cache-Control)', '> curl -I /api/customers', 'w (no Cache-Control)'], fixed: ['> curl -I /_next/static/chunks/app-3f9c1.js', 'i Cache-Control: public, max-age=31536000, immutable', '> curl -I /api/customers', 'i Cache-Control: private, no-store'] } },
    },
  };
})();
