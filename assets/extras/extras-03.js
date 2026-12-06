/* Case 03 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['03'] = {
    'idempotency-key': {
      whatIf: [
        T('Without idempotency, a double click or a mobile retry creates two orders and charges the card twice. Support tickets and refunds follow.', 'Idempotency yoksa çift tık ya da mobil retry iki sipariş oluşturur ve karttan iki kez çeker. Arkasından destek talepleri ve iadeler gelir.'),
        T('A new key per attempt is the same as no key: the protection resets on every retry.', 'Her denemede yeni key, hiç key olmamasıyla aynıdır: koruma her retry\'da sıfırlanır.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /orders {"sku":"BOOK-1"}   (click 1)',
            '> POST /orders {"sku":"BOOK-1"}   (click 2, 30 ms later)',
            'i [Orders] created o_1, charged 29.90 EUR',
            'i [Orders] created o_2, charged 29.90 EUR',
            'w [Payments] customer c_9 charged twice within 1 s',
          ],
          fixed: [
            '> POST /orders Idempotency-Key: 4f1c…   (click 1)',
            '> POST /orders Idempotency-Key: 4f1c…   (click 2)',
            'i [Idempotency] key 4f1c claimed → processing',
            'i [Idempotency] key 4f1c in progress → 409 Conflict',
            'i [Orders] created o_1, charged 29.90 EUR',
            '> POST /orders Idempotency-Key: 4f1c…   (retry)',
            'i [Idempotency] key 4f1c done → replayed 201 (o_1)',
          ],
        },
        dotnet: {
          broken: [
            '> POST /orders ×10 (flaky network retries)',
            'info: Request finished POST /orders - 201  ×10',
            'w 10 orders created for one checkout',
          ],
          fixed: [
            '> POST /orders ×10, same Idempotency-Key',
            'i INSERT IdempotencyKeys → 1 succeeded, 9 × 23505 unique_violation',
            'info: 1 × 201 Created, 9 × 409 Conflict',
            'i 1 order created',
          ],
        },
        react: {
          broken: [
            '> dblclick "Pay"',
            'i [checkout] onClick → POST /orders key=a1…',
            'i [checkout] onClick → POST /orders key=b7…',
            '# setPending(true) hadn\'t rendered yet. ||| setPending(true) henüz render olmamıştı.',
          ],
          fixed: [
            '> dblclick "Pay"',
            'i [checkout] onClick → POST /orders key=a1…',
            'i [checkout] onClick ignored (inFlight)',
            'w [checkout] timeout → retry with key=a1… → 201 replayed',
          ],
        },
      },
    },

    'check-then-act': {
      whatIf: [
        T('Without a unique constraint, two concurrent sign-ups create duplicate users. Logins, password resets and billing start picking "the wrong one".', 'Unique constraint yoksa aynı anda iki kayıt duplicate kullanıcı oluşturur. Login, şifre sıfırlama ve faturalama "yanlış olanı" seçmeye başlar.'),
        T('Cleaning up duplicates later means merging accounts by hand, often with data already attached to both.', 'Duplicate\'leri sonradan temizlemek, çoğu zaman ikisine de veri bağlanmış hesapları elle birleştirmek demektir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /users {"email":"ada@example.com"}  (tab 1)',
            '> POST /users {"email":"ada@example.com"}  (tab 2)',
            'i [DB] SELECT … WHERE email=ada@ → 0 rows   (tab 1)',
            'i [DB] SELECT … WHERE email=ada@ → 0 rows   (tab 2)',
            'i [DB] INSERT users id=101 / id=102',
            'w 2 users with email ada@example.com',
          ],
          fixed: [
            '> POST /users {"email":"ada@example.com"}  (tab 1)',
            '> POST /users {"email":"ada@example.com"}  (tab 2)',
            'i [DB] INSERT users id=101 → ok',
            'w [DB] INSERT users → 23505 duplicate key value violates unique constraint "users_email_key"',
            'i [Nest] 201 Created / 409 Conflict',
          ],
        },
        dotnet: {
          broken: [
            '> POST /users ×2 at once',
            'i AnyAsync → false, AnyAsync → false',
            'i SaveChanges → 2 rows inserted',
          ],
          fixed: [
            '> POST /users ×2 at once',
            'i SaveChanges → 1 row inserted',
            'w DbUpdateException → PostgresException 23505 → 409 Conflict',
          ],
        },
        react: {
          broken: [
            '> blur email → GET /users/available?email=ada@ → true ✓',
            '> submit → POST /users → 409',
            'i [ui] toast: "Something went wrong"',
          ],
          fixed: [
            '> blur email → GET /users/available?email=ada@ → true ✓',
            '> submit → POST /users → 409',
            'i [ui] email field: "This email was registered a moment ago. Sign in instead?"',
          ],
        },
      },
    },

    'out-of-order': {
      whatIf: [
        T('Without ordering checks, a retried old webhook overwrites newer data; without dedupe, counters and balances are applied twice.', 'Sıra kontrolü yoksa tekrar gönderilen eski bir webhook yeni veriyi ezer; tekrar eleme yoksa sayaçlar ve bakiyeler iki kez uygulanır.'),
        T('Without cancellation, the search box shows results for a query the user already changed. Users stop trusting what they see.', 'İptal yoksa arama kutusu, kullanıcının çoktan değiştirdiği bir sorgunun sonuçlarını gösterir. Kullanıcı gördüğüne güvenmez olur.'),
      ],
      logs: {
        nest: {
          broken: [
            '> webhook evt_2 v2 title="Final title" views+5',
            'i [Posts] p_1 title="Final title" views=5',
            '> webhook evt_1 v1 title="First title" views+10   (retried, late)',
            'i [Posts] p_1 title="First title" views=15',
            '> webhook evt_2 v2 views+5   (duplicate delivery)',
            'w [Posts] p_1 views=20   (expected 15, title stale)',
          ],
          fixed: [
            '> webhook evt_2 v2 title="Final title" views+5',
            'i [Posts] p_1 version 0 → 2, views=5',
            '> webhook evt_1 v1 (late)',
            'i [Posts] v1 < current v2 → title skipped, views=15',
            '> webhook evt_2 (duplicate)',
            'i [Events] evt_2 already processed → ignored',
          ],
        },
        dotnet: {
          broken: [
            '> evt_2 then evt_1 (late) then evt_2 (duplicate)',
            'w Post p_1: Title="First title", Views=20',
          ],
          fixed: [
            '> evt_2 then evt_1 (late) then evt_2 (duplicate)',
            'i ProcessedEvents unique violation for evt_2 → skipped',
            'i Post p_1: Title="Final title", Views=15',
          ],
        },
        react: {
          broken: [
            '> type "a" → GET /search?q=a      (slow: 240 ms)',
            '> type "ab" → GET /search?q=ab    (120 ms)',
            '> type "abc" → GET /search?q=abc  (40 ms)',
            'i ← results for "abc"',
            'i ← results for "ab"',
            'w ← results for "a"   (arrived last, now on screen)',
          ],
          fixed: [
            '> type "a" → GET /search?q=a',
            '> type "ab" → abort q=a, GET /search?q=ab',
            '> type "abc" → abort q=ab, GET /search?q=abc',
            'i ← results for "abc"',
            'i 2 stale requests aborted',
          ],
        },
      },
    },

    'lost-update': {
      whatIf: [
        T('Without a version check, the last save silently overwrites the other editor\'s changes. No error, no log, just missing work.', 'Versiyon kontrolü yoksa son kaydetme diğer editörün değişikliklerini sessizce ezer. Hata yok, log yok, sadece kaybolan iş.'),
        T('These bugs are usually discovered weeks later, when someone asks "who reverted my change?"', 'Bu bug\'lar genelde haftalar sonra, biri "değişikliğimi kim geri aldı?" diye sorduğunda fark edilir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> A: GET /posts/p_1 → version 1',
            '> B: GET /posts/p_1 → version 1',
            '> A: PUT /posts/p_1 {title:"New title (A)"} → 200',
            '> B: PUT /posts/p_1 {title:"Old title", body:"New body (B)"} → 200',
            'w p_1.title = "Old title"   (A\'s change lost)',
          ],
          fixed: [
            '> A: PUT /posts/p_1 If-Match:"1" → 200 (version 2)',
            '> B: PUT /posts/p_1 If-Match:"1"',
            'i [DB] UPDATE … WHERE id=p_1 AND version=1 → 0 rows',
            'i [Nest] 412 Precondition Failed',
            '# B reloads, sees A\'s title, re-applies the body. ||| B yeniler, A\'nın başlığını görür, gövdeyi tekrar uygular.',
          ],
        },
        dotnet: {
          broken: [
            '> PUT /posts/p_1 (A) → 200',
            '> PUT /posts/p_1 (B, stale) → 200',
            'w Title overwritten',
          ],
          fixed: [
            '> PUT /posts/p_1 (B, If-Match "1")',
            'w DbUpdateConcurrencyException: expected to affect 1 row(s), but actually affected 0 row(s)',
            'info: Request finished PUT /posts/p_1 - 412',
          ],
        },
        react: {
          broken: [
            '> B clicks "Save"',
            'i PUT /api/posts/p_1 → 200',
            'i [ui] toast: "Saved"',
            '# A\'s title was reverted. Nobody noticed. ||| A\'nın başlığı geri alındı. Kimse fark etmedi.',
          ],
          fixed: [
            '> B clicks "Save"',
            'i PUT /api/posts/p_1 If-Match:"1" → 412',
            'i GET /api/posts/p_1 → version 2',
            'i [ui] conflict dialog: theirs vs yours',
          ],
        },
      },
    },
  };
})();
