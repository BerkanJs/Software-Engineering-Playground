/* Case 15 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['15'] = {
    unbounded: {
      whatIf: [
        T('Anyone who opens the browser\'s network tab can see the "limit" parameter and change it. A few requests with limit=1000000 are enough to run the server out of memory, with no special tools.', 'Tarayıcının network sekmesini açan herkes "limit" parametresini görüp değiştirebilir. limit=1000000 ile birkaç istek, hiçbir özel araç olmadan sunucunun belleğini bitirmeye yeter.'),
        T('Scrapers love unbounded endpoints: they pull your whole catalogue or customer list in one call, which costs you database time and leaks data you only meant to show page by page.', 'Scraper\'lar sınırsız endpoint\'lere bayılır: bütün kataloğunu ya da müşteri listeni tek çağrıda çekerler; bu sana veritabanı süresine mal olur ve sadece sayfa sayfa göstermek istediğin veriyi sızdırır.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /orders?limit=1000000',
            'i [DB] SELECT … LIMIT 1000000 → 1,000,000 rows (5.8 s)',
            'w [heap] 310 MB → 1.2 GB',
            '> GET /orders?limit=1000000  ×3 in parallel',
            'e FATAL ERROR: Reached heap limit. JavaScript heap out of memory',
          ],
          fixed: [
            '> GET /orders?limit=1000000',
            'w [validation] limit: Number must be less than or equal to 100',
            'i 400 Bad Request (2 ms)',
            '> GET /orders?limit=100&cursor=o_19980',
            'i [DB] WHERE id > … LIMIT 100 → 100 rows (3 ms)',
          ],
        },
        dotnet: {
          broken: [
            '> GET /orders?limit=1000000&offset=0',
            'info: Executed DbCommand (7,912ms) SELECT … OFFSET 0 LIMIT 1000000',
            'warn: GC heap 1.2 GB',
          ],
          fixed: [
            '> GET /orders?limit=1000000',
            'info: limit clamped to 100',
            'info: Executed DbCommand (4ms) SELECT … WHERE "Id" > @after LIMIT 100',
          ],
        },
        react: {
          broken: [
            '> GET /api/orders?limit=100000 → 200 (40.2 MB)',
            'w [Long task] 9,140 ms rendering 100,000 rows',
          ],
          fixed: [
            '> GET /api/orders?limit=50 → 200 (21 KB)',
            'i 18 rows in the DOM (virtual list)',
            '> GET /api/orders?limit=50&cursor=o_50 (on scroll)',
          ],
        },
      },
    },

    ratelimit: {
      whatIf: [
        T('Without a limit, a single script can try thousands of passwords per minute against one account (brute force) or one password against thousands of accounts (credential stuffing with leaked lists).', 'Limit olmadan tek bir script bir hesaba dakikada binlerce şifre deneyebilir (brute force) ya da sızdırılmış listelerle tek bir şifreyi binlerce hesapta deneyebilir (credential stuffing).'),
        T('Endpoints that send SMS or email, or call an LLM, turn every request into money. Without a limit, the attack shows up on your invoice, not in your monitoring.', 'SMS ya da e-posta gönderen veya LLM çağıran endpoint\'ler her isteği paraya dönüştürür. Limit yoksa saldırı monitoring\'de değil faturanda görünür.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /login  ×10,000 from 203.0.113.7 (1 min)',
            'i [auth] bcrypt.compare ×10,000 (≈ 250 ms CPU each)',
            'w [event loop] thread pool queue 3,800',
            'w [p95] GET /products 4,100 ms',
            '# Real users can\'t log in while the CPU hashes passwords. ||| CPU şifre hash\'lerken gerçek kullanıcılar giriş yapamıyor.',
          ],
          fixed: [
            '> POST /login  ×10,000 from 203.0.113.7 (1 min)',
            'i [throttler] 5 allowed',
            'w [throttler] 9,995 → 429 Too Many Requests (Retry-After: 60)',
            'i [p95] GET /products 42 ms (unchanged)',
          ],
        },
        dotnet: {
          broken: [
            '> POST /login ×10,000',
            'warn: ThreadPool starvation detected',
          ],
          fixed: [
            '> POST /login ×10,000',
            'info: RateLimiter "login": 5 permitted, 9,995 rejected (429)',
          ],
        },
        react: {
          broken: [
            '> POST /api/login → 429',
            'i retry in 500 ms → 429',
            'i retry in 500 ms → 429',
            '# …120 times a minute, the button just spins. ||| …dakikada 120 kez, buton sadece dönüyor.',
          ],
          fixed: [
            '> POST /api/login → 429 (Retry-After: 60)',
            'i [ui] "Too many attempts. Try again in 60 seconds." (button disabled)',
          ],
        },
      },
    },

    redos: {
      whatIf: [
        T('One request with a 40-character string can freeze a Node server for tens of seconds. A handful of them, sent every few seconds, keeps it frozen permanently: a DoS from a single laptop.', '40 karakterlik bir metin içeren tek bir istek, bir Node sunucusunu onlarca saniye dondurabilir. Birkaç saniyede bir gönderilen birkaç tane, onu kalıcı olarak donuk tutar: tek bir dizüstünden DoS.'),
        T('Vulnerable regexes often live inside libraries (validators, user-agent parsers, markdown parsers). npm audit regularly reports ReDoS fixes; keeping dependencies updated matters (Case 17).', 'Açığı olan regex\'ler çoğu zaman kütüphanelerin içinde yaşar (doğrulayıcılar, user-agent parser\'ları, markdown parser\'ları). npm audit düzenli olarak ReDoS düzeltmeleri raporlar; bağımlılıkları güncel tutmak önemlidir (Case 17).'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /signup {"email":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!"}',
            'w [event loop] blocked 40,212 ms',
            'e [health] /healthz timed out → pod restarted',
            '# All requests on this instance waited 40 s. ||| Bu instance\'taki bütün istekler 40 sn bekledi.',
          ],
          fixed: [
            '> POST /signup {"email":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa!"}',
            'i [validation] email: Invalid email (0.3 ms)',
            '> POST /signup {"email":"aaaa…(10,000 chars)"}',
            'i [validation] email: String must contain at most 254 character(s)',
          ],
        },
        dotnet: {
          broken: [
            '> POST /signup',
            'warn: Request took 40,180 ms (Regex.IsMatch)',
          ],
          fixed: [
            '> POST /signup',
            'info: Regex (NonBacktracking) no match in 0.02 ms → 400',
          ],
        },
        react: {
          broken: [
            'i paste 5,000 characters into "email"',
            'e [browser] Page Unresponsive',
          ],
          fixed: [
            'i paste 5,000 characters into "email" → trimmed to 254',
            'i "Enter a valid email" shown instantly',
          ],
        },
      },
    },

    bombs: {
      whatIf: [
        T('A single avatar upload can kill the API process. If uploads are retried or several users hit it, every instance restarts in a loop.', 'Tek bir avatar yüklemesi API sürecini öldürebilir. Yüklemeler tekrar denenirse ya da birkaç kullanıcı aynı anda denerse, her instance döngü halinde yeniden başlar.'),
        T('A zip bomb that fills the disk also breaks everything else on that machine: logs stop, the database (if on the same disk) stops writing, and temporary files can\'t be created.', 'Diski dolduran bir zip bombası o makinedeki her şeyi bozar: log\'lar durur, veritabanı (aynı diskteyse) yazamaz, geçici dosyalar oluşturulamaz.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /me/avatar (312 KB, image/png)',
            'i [sharp] input 30000×30000, decoding…',
            'w [memory] RSS 3.9 GB',
            'e [kernel] Out of memory: Killed process 1 (node)',
          ],
          fixed: [
            '> POST /me/avatar (312 KB, image/png)',
            'i [sharp] metadata: 30000×30000 (header only, 0.8 ms)',
            'w 400 Image dimensions too large (900 MP > 40 MP)',
          ],
        },
        dotnet: {
          broken: [
            '> POST /import (42 KB zip)',
            'info: Extracting 16 entries…',
            'fail: IOException: There is not enough space on the disk',
          ],
          fixed: [
            '> POST /import (42 KB zip)',
            'warn: Extracted 200 MB, limit reached → 400 Archive too large',
            'info: temp directory cleaned up',
          ],
        },
        react: {
          broken: [
            'i pick photo 30000×30000 (312 KB)',
            'w [browser] tab memory 3.7 GB',
            'e [browser] Aw, Snap! Out of memory',
          ],
          fixed: [
            'i pick photo 30000×30000 (312 KB)',
            'i [ui] "Image is too large (max 40 megapixels)." Nothing uploaded.',
          ],
        },
      },
    },

    slowloris: {
      whatIf: [
        T('Slowloris needs almost no bandwidth, so it doesn\'t look like an attack in traffic graphs: CPU is idle, requests per second are low, and yet nobody can connect.', 'Slowloris neredeyse hiç bant genişliği kullanmaz, bu yüzden trafik grafiklerinde saldırı gibi görünmez: CPU boşta, saniyedeki istek sayısı düşük, yine de kimse bağlanamıyor.'),
        T('Even without an attacker, slow mobile uploads that go through the API hold connections and memory for minutes, so a busy day looks like an outage.', 'Saldırgan olmasa bile API\'den geçen yavaş mobil yüklemeler bağlantıları ve belleği dakikalarca tutar; yoğun bir gün kesinti gibi görünür.'),
      ],
      logs: {
        nest: {
          broken: [
            'i [server] 1,000 open connections, 0 completed requests in 5 min',
            'i [cpu] 3%',
            '> GET / from a real user',
            'e connection refused (maxConnections reached)',
          ],
          fixed: [
            'i [server] slow connection closed: headers not received within 10,000 ms  ×1,000',
            '> GET / from a real user',
            'i 200 OK (18 ms)',
          ],
        },
        dotnet: {
          broken: [
            'info: 5,000 connections open, request bodies at 10 B/s',
            'warn: new connections queued',
          ],
          fixed: [
            'info: Connection id "0HN…" closed: request body data rate below 240 B/s',
            'info: Kestrel: 12 active connections',
          ],
        },
        react: {
          broken: [
            '> POST /api/videos (50 MB over 3G)',
            'i upload in progress… 7 min 54 s',
          ],
          fixed: [
            '> POST /api/videos/upload-url → 200 (35 ms)',
            '> PUT https://bucket.s3…/videos/v_81 (50 MB, direct)',
            '> POST /api/videos {"key":"videos/v_81"} → 201 (22 ms)',
          ],
        },
      },
    },
  };
})();
