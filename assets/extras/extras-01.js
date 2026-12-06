/* Case 01 extras: "if you skip this" notes + terminal output per stack.
 * Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['01'] = {
    parse: {
      whatIf: [
        T('Without runtime validation, <code>title: 123</code> is stored, and the crash happens days later in a report, an email template or a search index, far from the real cause.', 'Runtime doğrulama yoksa <code>title: 123</code> kaydedilir; çökme günler sonra bir raporda, e-posta şablonunda ya da arama indeksinde, asıl sebepten çok uzakta olur.'),
        T('Without parsing backend responses, a renamed field becomes <code>Invalid Date</code> on screen or a blank page, and nobody gets an error.', 'Backend cevapları parse edilmezse, adı değişen bir alan ekranda <code>Invalid Date</code> ya da beyaz sayfa olur ve kimse hata almaz.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /posts {"title":123,"body":null,"tags":"x"}',
            'i [Nest] POST /posts 201 Created (4 ms)',
            'i [DB] INSERT post id=50002 title=123 body=null tags="x"',
            'w [Search] indexing post 50002 failed: title.toLowerCase is not a function',
            '# The error shows up somewhere else, later. ||| Hata başka bir yerde, daha sonra ortaya çıkıyor.',
          ],
          fixed: [
            '> POST /posts {"title":123,"body":null,"tags":"x"}',
            'w [ValidationPipe] title must be a string; body must be a string; tags must be an array',
            'i [Nest] POST /posts 400 Bad Request (1 ms)',
            '# Nothing reached the database. ||| Veritabanına hiçbir şey ulaşmadı.',
          ],
        },
        dotnet: {
          broken: [
            '> POST /posts {"title":"Hi","tags":["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]}',
            'info: Request finished POST /posts - 200 (3 ms)',
            'i [EF] INSERT Posts (Title, Tags) tag length = 48',
            '# Types are checked by System.Text.Json, rules are not. ||| Tipleri System.Text.Json kontrol ediyor, kuralları değil.',
          ],
          fixed: [
            '> POST /posts {"title":"Hi","tags":["aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"]}',
            'w Validation failed: Tags → "Each tag must be 1-30 characters."',
            'info: Request finished POST /posts - 400 ValidationProblem (1 ms)',
          ],
        },
        react: {
          broken: [
            '> GET /api/posts → 200 {"items":[{"id":"p_1","author":null,...}]}',
            'e Uncaught TypeError: Cannot read properties of null (reading \'name\')',
            'e     at PostCard (PostCard.tsx:7)',
            'e The above error occurred in the <PostCard> component. React will unmount the tree.',
            '# The user sees a blank page. ||| Kullanıcı beyaz sayfa görüyor.',
          ],
          fixed: [
            '> GET /api/posts → 200 {"items":[{"id":"p_1","author":null,...}]}',
            'w [api] invalid response: items.0.author: expected object, received null',
            'i [ui] rendered <ErrorState message="Unexpected response from server" />',
            'i [monitoring] reported InvalidResponseShape /api/posts',
          ],
        },
      },
    },

    allowlist: {
      whatIf: [
        T('Without an allowlist of fields, any user can send <code>authorId</code> or <code>isFeatured</code> and publish as someone else or promote their own post.', 'Alan allowlist\'i yoksa her kullanıcı <code>authorId</code> ya da <code>isFeatured</code> gönderip başkası adına yayın yapabilir veya kendi postunu öne çıkarabilir.'),
        T('Without strict enums, values like <code>99</code> or <code>"archived"</code> enter the database and every <code>switch</code> over that field silently falls into the wrong branch.', 'Sıkı enum yoksa <code>99</code> ya da <code>"archived"</code> gibi değerler veritabanına girer ve o alan üzerindeki her <code>switch</code> sessizce yanlış dala düşer.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /posts {"title":"Hi","authorId":"admin","isFeatured":true}',
            'i [Nest] POST /posts 201 Created (3 ms)',
            'i [DB] INSERT post id=50003 authorId="admin" isFeatured=true',
            'w [Audit] post 50003 published as "admin" by user u_42',
            '# Privilege escalation through one JSON field. ||| Tek bir JSON alanıyla yetki yükseltme.',
          ],
          fixed: [
            '> POST /posts {"title":"Hi","authorId":"admin","isFeatured":true}',
            'w [ValidationPipe] property authorId should not exist; property isFeatured should not exist',
            'i [Nest] POST /posts 400 Bad Request (1 ms)',
          ],
        },
        dotnet: {
          broken: [
            '> POST /posts {"title":"Hi","publishState":99}',
            'info: Request finished POST /posts - 200 (2 ms)',
            'i [EF] INSERT Posts PublishState = 99',
            'w [Feed] unknown PublishState 99 for post 50002, skipped',
          ],
          fixed: [
            '> POST /posts {"title":"Hi","publishState":99}',
            'w JsonException: The JSON value could not be converted to PublishState (integers not allowed)',
            'info: Request finished POST /posts - 400 (1 ms)',
          ],
        },
        react: {
          broken: [
            '> GET /api/posts → 200 {"items":[{"publishState":"archived",...}]}',
            'i [render] <StateBadge> label = undefined',
            '# No error anywhere; the badge is just empty. ||| Hiçbir yerde hata yok; badge sadece boş.',
          ],
          fixed: [
            '> GET /api/posts → 200 {"items":[{"publishState":"archived",...}]}',
            'w [api] invalid response: items.0.publishState: Invalid option: expected one of "draft"|"published"|"scheduled"',
            'i [ui] rendered <ErrorState />, reported to monitoring',
          ],
        },
      },
    },

    'page-size': {
      whatIf: [
        T('Without a page-size limit, one request with <code>?limit=1000000</code> serializes the whole table (~18.5 MB here). A script repeating it is a cheap denial of service.', 'Sayfa boyutu sınırı yoksa <code>?limit=1000000</code> içeren tek bir istek bütün tabloyu serialize eder (burada ~18.5 MB). Bunu tekrarlayan bir script ucuz bir denial of service\'tir.'),
        T('As the table grows, the same endpoint gets slower every month until it times out.', 'Tablo büyüdükçe aynı endpoint her ay biraz daha yavaşlar, sonunda timeout olur.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /posts?limit=1000000',
            'i [DB] SELECT * FROM posts OFFSET 0 LIMIT 1000000 → 50000 rows',
            'i [Nest] GET /posts 200 OK 18.5 MB (83 ms)',
            'w [Process] heapUsed 312 MB → 498 MB',
          ],
          fixed: [
            '> GET /posts?limit=1000000',
            'w [ValidationPipe] limit must not be greater than 100',
            'i [Nest] GET /posts 400 Bad Request 89 B (27 ms)',
          ],
        },
        dotnet: {
          broken: [
            '> GET /posts?limit=1000000',
            'i [EF] SELECT ... LIMIT 1000000 → 50000 rows',
            'info: Request finished GET /posts - 200 18.5 MB (141 ms)',
          ],
          fixed: [
            '> GET /posts?limit=1000000',
            'w Validation failed: Limit → "The field Limit must be between 1 and 100."',
            'info: Request finished GET /posts - 400 117 B (2 ms)',
          ],
        },
        react: {
          broken: [
            '> GET /api/posts?limit=20 → 200 (backend ignored limit: 10000 items)',
            'i [render] <PostList> 10000 <PostCard>',
            'w [Violation] \'message\' handler took 1840ms',
            '# The page freezes while it renders every row. ||| Her satırı çizerken sayfa donuyor.',
          ],
          fixed: [
            '> GET /api/posts?limit=20 → 200 (backend ignored limit: 10000 items)',
            'w [api] invalid response: items: Too big: expected array to have <=100 items',
            'i [ui] rendered <ErrorState />',
          ],
        },
      },
    },

    'size-depth': {
      whatIf: [
        T('Without a body size limit, a few 50 MB requests are parsed into memory at once and the process runs out of memory.', 'Body boyut sınırı yoksa birkaç 50 MB\'lık istek aynı anda belleğe parse edilir ve süreç belleği tüketir.'),
        T('Without a depth limit, a 150 KB JSON can overflow the stack. In Node that is a 500; in .NET a stack overflow kills the whole process.', 'Derinlik sınırı yoksa 150 KB\'lık bir JSON stack\'i taşırabilir. Node\'da bu 500\'dür; .NET\'te stack overflow bütün süreci öldürür.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /categories/count (150 KB, 10000 levels deep)',
            'e [Nest] ERROR [ExceptionsHandler] RangeError: Maximum call stack size exceeded',
            'e     at count (broken.controller.js:46:59)',
            'e     at Array.reduce (<anonymous>)  ×10000',
            'i [Nest] POST /categories/count 500 Internal Server Error',
          ],
          fixed: [
            '> POST /categories/count (150 KB, 10000 levels deep)',
            'w [Categories] rejected: Category tree deeper than 32 levels',
            'i [Nest] POST /categories/count 400 Bad Request (2 ms)',
          ],
        },
        dotnet: {
          broken: [
            '> POST /posts (20 MB body)',
            'i Reading request body: 20971520 bytes',
            'info: Request finished POST /posts - 200 (236 ms)',
            '# Accepted because the limit was raised to 50 MB. ||| Limit 50 MB\'a çıkarıldığı için kabul edildi.',
          ],
          fixed: [
            '> POST /posts (20 MB body)',
            'w Microsoft.AspNetCore.Server.Kestrel: Request body too large. The max request body size is 524288 bytes.',
            'info: Request finished POST /posts - 413 (3 ms)',
          ],
        },
        react: {
          broken: [
            '> render <CategoryTree> (100000 levels)',
            'e Uncaught RangeError: Maximum call stack size exceeded',
            'e     at CategoryTree (CategoryTree.tsx:4)',
            '# Blank page. ||| Beyaz sayfa.',
          ],
          fixed: [
            '> render <CategoryTree> (100000 levels)',
            'w [tree] Category tree too deep (> 32 levels)',
            'i [ui] rendered <ErrorState />',
          ],
        },
      },
    },

    external: {
      whatIf: [
        T('Without a streaming limit, a hostile or misconfigured site answering with 2 GB fills your server\'s memory, even though you only keep 64 KB of it.', 'Akışlı limit yoksa 2 GB dönen kötü niyetli ya da yanlış yapılandırılmış bir site, sen sadece 64 KB\'ını tutsan bile sunucunun belleğini doldurur.'),
        T('Without a timeout, a site that never finishes responding keeps the request, the socket and the memory busy indefinitely.', 'Timeout yoksa cevabını hiç bitirmeyen bir site isteği, socket\'i ve belleği süresiz meşgul eder.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /preview?url=https://upstream/huge (100 MB)',
            'i [fetch] downloading… 25 MB… 50 MB… 100 MB',
            'i [Preview] kept 64 KB of 100 MB',
            'w [Process] rss 166 MB → 474 MB (+308 MB)',
          ],
          fixed: [
            '> GET /preview?url=https://upstream/huge (100 MB)',
            'i [fetch] read 64 KB, reader.cancel() → connection closed',
            'i [Preview] kept 64 KB',
            'i [Process] rss 238 MB → 239 MB (+1 MB)',
          ],
        },
        dotnet: {
          broken: [
            '> GET /preview?url=https://upstream/huge (100 MB)',
            'i HttpClient GetStringAsync: buffering 104857600 bytes',
            'w GC: 457 MB allocated, working set 200 MB → 604 MB',
          ],
          fixed: [
            '> GET /preview?url=https://upstream/huge (100 MB)',
            'i HttpClient ResponseHeadersRead; read 65536 bytes; response disposed',
            'i GC: 0 MB allocated, working set unchanged',
          ],
        },
        react: {
          broken: [
            '> GET /api/preview (Next.js route) → upstream 64 MB',
            'i [route] await response.text() … 64 MB downloaded',
            'i [route] returned 64 KB preview',
          ],
          fixed: [
            '> GET /api/preview (Next.js route) → upstream 64 MB',
            'i [route] read 128 KB, reader.cancel()',
            'i [route] returned 64 KB preview',
          ],
        },
      },
    },
  };
})();
