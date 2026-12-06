/* Case 09 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['09'] = {
    images: {
      whatIf: [
        T('An oversized, lazy hero image pushes LCP past 4 s on mobile. Google ranks the page lower and visitors leave before it appears.', 'Fazla büyük ve lazy bir hero görseli mobilde LCP\'yi 4 sn\'nin üstüne iter. Google sayfayı daha aşağıda sıralar, ziyaretçi görsel gelmeden çıkar.'),
        T('Images without dimensions shift the layout when they load: users tap the wrong button and CLS fails.', 'Boyutsuz görseller yüklenince layout\'u kaydırır: kullanıcı yanlış butona dokunur ve CLS başarısız olur.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /media/p_1  (mobile, 400 px slot)',
            'i [Media] 200 image/png 4.1 MB',
            'w [Media] no Cache-Control → downloaded again on the next visit',
          ],
          fixed: [
            '> GET /media/p_1?w=800  Accept: image/avif',
            'i [Media] 200 image/avif 38 KB  Cache-Control: public, max-age=31536000, immutable',
            '> GET /media/p_1?w=800  (next visit)',
            'i (from disk cache)',
          ],
        },
        dotnet: {
          broken: [
            '> GET /uploads/hero-original.png',
            'info: 200 image/png 3.8 MB (no Cache-Control)',
          ],
          fixed: [
            '> GET /assets/hero.k3f9a.avif',
            'info: 200 image/avif 120 KB  Cache-Control: public, max-age=31536000, immutable',
          ],
        },
        react: {
          broken: [
            '> Lighthouse (mobile, 4× CPU throttling)',
            'w LCP 4.8 s  element: <img src="/hero-original.png" loading="lazy">',
            'w CLS 0.32  <h1> shifted by 412 px when the image loaded',
            'w "Largest Contentful Paint image was lazily loaded"',
          ],
          fixed: [
            '> Lighthouse (mobile, 4× CPU throttling)',
            'i LCP 1.9 s  element: <img fetchpriority="high" srcset=…>',
            'i CLS 0.01',
          ],
        },
      },
    },

    payload: {
      whatIf: [
        T('Over-fetching makes a list screen download and parse megabytes it never shows; on mobile data that is seconds and real money for the user.', 'Fazla veri çekmek liste ekranının hiç göstermediği megabaytları indirip parse etmesine yol açar; mobil veride bu kullanıcı için saniyeler ve gerçek para demektir.'),
        T('A bloated client bundle keeps the main thread busy during hydration: the page is visible but buttons don\'t respond (bad INP).', 'Şişkin bir client bundle hydration sırasında ana thread\'i meşgul eder: sayfa görünür ama butonlar cevap vermez (kötü INP).'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /products',
            'i [DB] SELECT products + variants + reviews + seller (100 rows)',
            'i [Nest] 200 application/json 1.9 MB',
            'w [browser] JSON.parse 410 ms on Moto G Power',
          ],
          fixed: [
            '> GET /products?limit=20',
            'i [DB] SELECT id, name, price, thumbnail_url … LIMIT 20',
            'i [Nest] 200 application/json 9 KB (br: 3 KB)',
          ],
        },
        dotnet: {
          broken: [
            '> GET /products',
            'info: 200 1.9 MB (entities with navigations)',
          ],
          fixed: [
            '> GET /products?limit=20',
            'info: 200 9 KB, Content-Encoding: br',
          ],
        },
        react: {
          broken: [
            '> next build',
            'w Route /dashboard  First Load JS 612 kB',
            'w bundle-analyzer: lodash 71 kB, moment 68 kB (+ locales 160 kB), chart.js 190 kB',
          ],
          fixed: [
            '> next build',
            'i Route /dashboard  First Load JS 141 kB',
            'i chunk RevenueChart 190 kB (loaded on demand)',
          ],
        },
      },
    },

    're-render': {
      whatIf: [
        T('Pushing every tick and subscribing to the whole store makes the page re-render constantly; clicks queue behind renders and INP fails.', 'Her tick\'i göndermek ve store\'un tamamına abone olmak sayfayı sürekli render ettirir; tıklamalar render\'ların arkasında sıraya girer ve INP başarısız olur.'),
        T('On low-end devices the tab heats up, drains the battery and eventually freezes.', 'Düşük seviye cihazlarda sekme ısınır, pili tüketir ve sonunda donar.'),
      ],
      logs: {
        nest: {
          broken: [
            '> 20 symbols, feed at 100 ticks/s',
            'i [WS] emit "price" ×100/s per client',
            'w [WS] 2,000 clients → 200,000 messages/s',
          ],
          fixed: [
            '> 20 symbols, feed at 100 ticks/s',
            'i [WS] emit "prices" (20 items) ×4/s per client',
            'i [WS] 2,000 clients → 8,000 messages/s',
          ],
        },
        dotnet: {
          broken: [
            '> PriceFeed 100 ticks/s',
            'w SignalR: 100 SendAsync/s per connection, outgoing buffer growing',
          ],
          fixed: [
            '> PriceFeed 100 ticks/s',
            'info: PriceBroadcaster flushed 20 prices (every 250 ms)',
          ],
        },
        react: {
          broken: [
            '> React Profiler, 1 s of live prices',
            'w 100 commits; <Header> rendered 100×, <Watchlist> rendered 100×',
            'w INP 612 ms (click on "Buy" waited behind 7 renders)',
          ],
          fixed: [
            '> React Profiler, 1 s of live prices',
            'i 4 commits; <Header> 0×, changed <PriceRow> only',
            'i INP 78 ms',
          ],
        },
      },
    },

    'long-lists': {
      whatIf: [
        T('Rendering every row makes the first paint take seconds and every filter redraw the whole table; on older devices the tab can crash.', 'Her satırı çizmek ilk çizimin saniyeler sürmesine ve her filtrenin bütün tabloyu yeniden çizmesine yol açar; eski cihazlarda sekme çökebilir.'),
        T('The list only gets longer: what is slow with 10,000 rows is unusable with 100,000.', 'Liste sadece uzar: 10.000 satırda yavaş olan 100.000 satırda kullanılamaz.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /orders',
            'i [DB] SELECT * FROM orders ORDER BY created_at DESC → 10,000 rows',
            'i [Nest] 200 4.0 MB (1.2 s)',
          ],
          fixed: [
            '> GET /orders?limit=50',
            'i [DB] … ORDER BY created_at DESC LIMIT 51',
            'i [Nest] 200 20 KB, nextCursor=2026-11-20T08:14:00Z',
          ],
        },
        dotnet: {
          broken: [
            '> GET /orders',
            'info: 200 10,000 rows (tracked), 4 MB',
          ],
          fixed: [
            '> GET /orders?limit=50&cursor=…',
            'info: 200 50 rows (projection), 20 KB',
          ],
        },
        react: {
          broken: [
            '> open /orders',
            'w render <OrderTable> 2,940 ms, DOM nodes: 61,200',
            'w [Violation] \'scroll\' handler took 180ms',
          ],
          fixed: [
            '> open /orders',
            'i render <OrderTable> 96 ms, DOM nodes: ~900 (20 visible rows)',
            'i near end of list → fetchNextPage (cursor)',
          ],
        },
      },
    },
  };
})();
