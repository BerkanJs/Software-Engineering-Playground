/* Case 05 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['05'] = {
    'unbounded-cache': {
      whatIf: [
        T('An unbounded cache grows with traffic until the container is <code>OOMKilled</code> (exit 137), often with no error in the logs. It restarts and starts climbing again.', 'Sınırsız cache trafikle büyür, sonunda container <code>OOMKilled</code> olur (exit 137), çoğu zaman log\'da hata bile yoktur. Yeniden başlar ve tekrar tırmanmaya başlar.'),
        T('Before it crashes, the GC runs longer and more often, so everything gets slower first.', 'Çökmeden önce GC daha uzun ve daha sık çalışır, yani önce her şey yavaşlar.'),
      ],
      logs: {
        nest: {
          broken: [
            '> crawler: GET /users/u_1 … /users/u_100000',
            'i [mem] heapUsed 180 MB → 420 MB → 760 MB',
            'w [mem] GC pause 340 ms',
            'e FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory',
            'w [k8s] pod users-5d2 OOMKilled (exit 137)',
          ],
          fixed: [
            '> crawler: GET /users/u_1 … /users/u_100000',
            'i [cache] size 5000/5000, evicting least recently used',
            'i [mem] heapUsed stable around 190 MB',
          ],
        },
        dotnet: {
          broken: [
            '> 100000 distinct ids',
            'w GC: Gen2 heap 1.2 GB and growing',
          ],
          fixed: [
            '> 100000 distinct ids',
            'i MemoryCache: 5000 entries (SizeLimit), expirations every 5 min',
          ],
        },
        react: {
          broken: [
            '> 8 h dashboard session, 5760 posts opened',
            'i [store] postStore.byId: 5760 entries',
            'w [perf] JS heap 1.1 GB, INP 900 ms',
          ],
          fixed: [
            '> 8 h dashboard session, 5760 posts opened',
            'i [query] cache: ~60 entries (gcTime 5 min)',
            'i [perf] JS heap 120 MB',
          ],
        },
      },
    },

    cleanup: {
      whatIf: [
        T('Every unmount without cleanup leaves an interval and a listener behind. After 30 navigations, 30 timers poll the API for a page nobody sees.', 'Cleanup\'sız her unmount geride bir interval ve bir listener bırakır. 30 gezinmeden sonra 30 timer, kimsenin görmediği bir sayfa için API\'yi yoklar.'),
        T('Silencing <code>MaxListenersExceededWarning</code> hides the leak; memory keeps growing per request.', '<code>MaxListenersExceededWarning</code>\'ı susturmak sızıntıyı gizler; bellek istek başına büyümeye devam eder.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /preview/1 … /preview/1000',
            'w (node:4120) MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 changed listeners added to [ConfigWatcher].',
            'i [mem] ConfigWatcher listeners: 1000',
          ],
          fixed: [
            '> GET /preview/1 … /preview/1000',
            'i [mem] ConfigWatcher listeners: 0',
          ],
        },
        dotnet: {
          broken: [
            '> 1000 × GET /preview',
            'w dotnet-gcdump: 1000 PreviewService, 1000 AppDb retained by ConfigWatcher.Changed',
          ],
          fixed: [
            '> 1000 × GET /preview',
            'i dotnet-gcdump: 0 PreviewService retained',
          ],
        },
        react: {
          broken: [
            '> navigate /prices ↔ /home ×30',
            'i [net] GET /api/price ×30 per second',
            'w Warning: Can\'t perform a React state update on an unmounted component',
          ],
          fixed: [
            '> navigate /prices ↔ /home ×30',
            'i [net] GET /api/price ×1 per second (only while /prices is open)',
          ],
        },
      },
    },

    'singleton-state': {
      whatIf: [
        T('Request data on a singleton leaks one user\'s data to another under concurrency. It passes every single-user test and shows up in production.', 'Singleton üzerinde istek verisi, eşzamanlılık altında bir kullanıcının verisini diğerine sızdırır. Tek kullanıcılı her testi geçer, production\'da ortaya çıkar.'),
        T('It is a data breach, not just a bug: invoices, profiles or orders shown to the wrong customer.', 'Bu sadece bir bug değil, veri ihlalidir: faturalar, profiller ya da siparişler yanlış müşteriye gösterilir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /invoices (Alice)',
            '> GET /invoices (Bob)',
            'i [Invoices] this.currentUser = alice … await audit',
            'i [Invoices] this.currentUser = bob   … await audit',
            'w ← Alice receives INV-B1 (Bob\'s invoice)',
          ],
          fixed: [
            '> GET /invoices (Alice)',
            '> GET /invoices (Bob)',
            'i ← Alice receives INV-A1, INV-A2',
            'i ← Bob receives INV-B1',
          ],
        },
        dotnet: {
          broken: [
            '> concurrent GET /invoices (Alice, Bob)',
            'w ← Alice receives Bob\'s invoices',
            'e InvalidOperationException: A second operation was started on this context instance before a previous operation completed.',
          ],
          fixed: [
            '> concurrent GET /invoices (Alice, Bob)',
            'i Scoped InvoiceService per request; each user sees own invoices',
          ],
        },
        react: {
          broken: [
            '> SSR /dashboard (Alice) and /dashboard (Bob) at the same time',
            'w ← Alice\'s HTML: "Hello, Bob"',
          ],
          fixed: [
            '> SSR /dashboard (Alice) and /dashboard (Bob) at the same time',
            'i ← "Hello, Alice" / "Hello, Bob"',
          ],
        },
      },
    },
  };
})();
