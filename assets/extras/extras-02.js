/* Case 02 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['02'] = {
    swallowed: {
      whatIf: [
        T('If every failure becomes <code>{ ok: false }</code>, the user can\'t tell "no permission" from "already deleted" and keeps retrying something that will never work.', 'Her hata <code>{ ok: false }</code> olursa kullanıcı "yetkin yok" ile "zaten silinmiş"i ayırt edemez ve hiç çalışmayacak bir şeyi tekrar tekrar dener.'),
        T('If the cause isn\'t logged, the bug report "delete doesn\'t work" arrives with nothing to investigate.', 'Sebep loglanmazsa "silme çalışmıyor" bug raporu, incelenecek hiçbir iz olmadan gelir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> DELETE /posts/p_7 (user u_42, no permission)',
            'i [Nest] DELETE /posts/p_7 200 OK {"ok":false}',
            '> DELETE /posts/p_8 (database timeout)',
            'i [Nest] DELETE /posts/p_8 200 OK {"ok":false}',
            '# Two different problems, identical output, empty log. ||| İki farklı sorun, aynı çıktı, boş log.',
          ],
          fixed: [
            '> DELETE /posts/p_7 (user u_42, no permission)',
            'i [Nest] DELETE /posts/p_7 403 Forbidden',
            '> DELETE /posts/p_8 (database timeout)',
            'e [ExceptionsFilter] Deleting post failed',
            'e   cause: TimeoutError: query timed out after 5000 ms',
            'i [Nest] DELETE /posts/p_8 500 {"message":"Internal server error","traceId":"7f3a"}',
          ],
        },
        dotnet: {
          broken: [
            '> DELETE /posts/p_8 (database timeout)',
            'info: Request finished DELETE /posts/p_8 - 200 {"ok":false}',
            '# The exception object is gone. ||| Exception nesnesi kayboldu.',
          ],
          fixed: [
            '> DELETE /posts/p_8 (database timeout)',
            'fail: Microsoft.AspNetCore.Diagnostics.ExceptionHandlerMiddleware[1]',
            'fail:   An unhandled exception has occurred. Npgsql.NpgsqlException: Exception while reading from stream ---> TimeoutException',
            'info: Request finished DELETE /posts/p_8 - 500 application/problem+json traceId=00-7f3a…',
          ],
        },
        react: {
          broken: [
            '> click "Delete" → DELETE /api/posts/p_7 → 403',
            'i [ui] spinner stopped',
            '# No message, nothing reported. The user clicks again. ||| Mesaj yok, raporlanan bir şey yok. Kullanıcı tekrar tıklıyor.',
          ],
          fixed: [
            '> click "Delete" → DELETE /api/posts/p_7 → 403',
            'i [ui] alert: "You don\'t have permission to delete this post."',
            'i [monitoring] ApiError 403 DELETE /api/posts/p_7 reported',
          ],
        },
      },
    },

    floating: {
      whatIf: [
        T('In Node 15+, one unawaited promise that rejects terminates the process: every request being handled at that moment fails.', 'Node 15+\'ta await edilmemiş ve reddedilen tek bir promise süreci sonlandırır: o an işlenen bütün istekler başarısız olur.'),
        T('In .NET the same mistake is silent: the audit entry is simply missing and nobody knows.', '.NET\'te aynı hata sessizdir: audit kaydı basitçe eksik olur ve kimse bilmez.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /orders {"sku":"BOOK-1"}',
            'i [Nest] POST /orders 201 Created',
            'e Unhandled promise rejection: Error: audit DB unavailable',
            'e     at AuditService.record (audit.service.ts:18)',
            'e [process] exited with code 1 (--unhandled-rejections=throw)',
            'w [k8s] pod orders-7c9 restarted; 37 in-flight requests failed',
          ],
          fixed: [
            '> POST /orders {"sku":"BOOK-1"}',
            'i [Nest] POST /orders 201 Created',
            'w [Orders] audit record failed {"orderId":"o_1","err":"audit DB unavailable"}',
            '# The process keeps running. ||| Süreç çalışmaya devam ediyor.',
          ],
        },
        dotnet: {
          broken: [
            '> POST /orders {"sku":"BOOK-1"}',
            'info: Request finished POST /orders - 201',
            '# Nothing at all: the exception from the discarded task is lost. ||| Hiçbir şey yok: atılan task\'ın exception\'ı kayboldu.',
          ],
          fixed: [
            '> POST /orders {"sku":"BOOK-1"}',
            'info: Request finished POST /orders - 201',
            'warn: AuditWorker[0] Audit write failed for o_1, retry 1/5 in 2s',
            'info: AuditWorker[0] Audit write succeeded for o_1 (attempt 2)',
          ],
        },
        react: {
          broken: [
            '> click "Save" → PUT /api/drafts/d_1 → 500',
            'e Uncaught (in promise) Error: HTTP 500',
            '# Only in the console. The user thinks it was saved. ||| Sadece console\'da. Kullanıcı kaydedildi sanıyor.',
          ],
          fixed: [
            '> click "Save" → PUT /api/drafts/d_1 → 500',
            'i [ui] alert: "Could not save. Your changes are still here, try again."',
            'i [monitoring] reported Error: HTTP 500',
          ],
        },
      },
    },

    'last-line': {
      whatIf: [
        T('If raw errors reach the client, attackers learn your DB user, hostnames and table names from a single failing request.', 'Ham hatalar client\'a ulaşırsa saldırgan tek bir başarısız istekten DB kullanıcını, host adlarını ve tablo adlarını öğrenir.'),
        T('Without an error boundary, one component throwing during render unmounts the whole app: blank page, unsaved work lost.', 'Error boundary yoksa render sırasında patlayan tek bir component bütün uygulamayı unmount eder: beyaz sayfa, kaydedilmemiş iş kaybolur.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /reports/42',
            'e [DB] password authentication failed for user "app_admin"',
            'i [Nest] GET /reports/42 500',
            'w ← response body: {"error":"password authentication failed for user \\"app_admin\\" (host db-prod-1.internal:5432)","stack":"Error: …"}',
          ],
          fixed: [
            '> GET /reports/42',
            'e [Exceptions] Unhandled exception traceId=9c1e err="password authentication failed for user app_admin"',
            'i [Nest] GET /reports/42 500',
            'i ← response body: {"statusCode":500,"message":"Internal server error","traceId":"9c1e"}',
          ],
        },
        dotnet: {
          broken: [
            '> GET /reports/42',
            'i ← 500 text/html: Developer Exception Page',
            'w ← includes: NpgsqlException message, stack trace, headers, cookies',
          ],
          fixed: [
            '> GET /reports/42',
            'fail: An unhandled exception has occurred while executing the request. (full exception logged)',
            'i ← 500 application/problem+json {"title":"An error occurred","status":500,"traceId":"00-9c1e…"}',
          ],
        },
        react: {
          broken: [
            '> navigate /posts/p_1/edit',
            'e Uncaught TypeError: Cannot read properties of null (reading \'name\')',
            'e The above error occurred in the <PostEditor> component.',
            'e React unmounted the entire root.',
            '# Blank page; the sidebar is gone too. ||| Beyaz sayfa; sidebar da gitti.',
          ],
          fixed: [
            '> navigate /posts/p_1/edit',
            'e TypeError caught by app/(panel)/error.tsx',
            'i [ui] content area: "This section failed to load." [Try again]',
            'i [ui] sidebar and navigation still mounted',
          ],
        },
      },
    },

    'type-lies': {
      whatIf: [
        T('If you look up external keys with <code>in</code>, <code>"constructor"</code> or <code>"__proto__"</code> return functions and prototypes while the type says <code>string</code>.', 'Dış key\'leri <code>in</code> ile ararsan <code>"constructor"</code> ya da <code>"__proto__"</code>, tip <code>string</code> derken fonksiyon ve prototype döndürür.'),
        T('Every <code>as</code> silences a warning the compiler gave you for a reason; the bug moves from compile time to production.', 'Her <code>as</code>, derleyicinin bir sebeple verdiği uyarıyı susturur; bug derleme anından production\'a taşınır.'),
      ],
      logs: {
        nest: {
          broken: [
            '> labelFor("constructor")',
            'i → [Function: Object] (typed as string)',
            '> labelFor("__proto__")',
            'i → [Object: null prototype] {} (typed as string)',
            'w [Mailer] subject = "function Object() { [native code] } is required"',
          ],
          fixed: [
            '> labelFor("constructor")',
            'i → "constructor"',
            '> labelFor("__proto__")',
            'i → "__proto__"',
          ],
        },
        dotnet: {
          broken: [
            '> LabelFor("slug")',
            'e System.Collections.Generic.KeyNotFoundException: The given key \'slug\' was not present in the dictionary.',
            'info: Request finished POST /validate - 500',
          ],
          fixed: [
            '> LabelFor("slug")',
            'i → "slug"',
            'info: Request finished POST /validate - 422',
          ],
        },
        react: {
          broken: [
            '> render <FieldError field="__proto__" />',
            'e Uncaught Error: Objects are not valid as a React child (found: object with keys {})',
            '> render <FieldError field="constructor" />',
            'w Warning: Functions are not valid as a React child.',
          ],
          fixed: [
            '> render <FieldError field="__proto__" />',
            'i [ui] "__proto__: is required"',
            '> render <FieldError field="constructor" />',
            'i [ui] "constructor: is required"',
          ],
        },
      },
    },
  };
})();
