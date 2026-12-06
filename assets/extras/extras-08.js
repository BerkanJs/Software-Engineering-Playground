/* Case 08 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['08'] = {
    'cache-control': {
      whatIf: [
        T('If a personal response is marked <code>public</code>, the CDN serves one user\'s orders, invoices or profile to everyone requesting the same URL.', 'Kişisel bir cevap <code>public</code> işaretlenirse CDN bir kullanıcının siparişlerini, faturalarını ya da profilini aynı URL\'i isteyen herkese verir.'),
        T('Cleaning it up means purging every CDN edge and reporting a data breach, not just deploying a fix.', 'Temizlemek sadece bir düzeltme deploy etmek değil; her CDN edge\'ini purge etmek ve bir veri ihlali bildirmek demektir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /me/orders  (Ali)',
            'i [Nest] 200  Cache-Control: public, max-age=300',
            'i [CDN] MISS → stored /me/orders for 300 s',
            '> GET /me/orders  (Ayşe)',
            'w [CDN] HIT /me/orders → Ali\'s orders served to Ayşe',
          ],
          fixed: [
            '> GET /me/orders  (Ali)',
            'i [Nest] 200  Cache-Control: private, no-cache  ETag: "a91f"',
            'i [CDN] BYPASS (private)',
            '> GET /me/orders  (Ali, reload)  If-None-Match: "a91f"',
            'i [Nest] 304 Not Modified (no body)',
          ],
        },
        dotnet: {
          broken: [
            '> GET /me/orders (Ali) → 200, output cache stored',
            '> GET /me/orders (Ayşe)',
            'w OutputCache HIT → Ali\'s response returned',
          ],
          fixed: [
            '> GET /me/orders (Ayşe)',
            'info: Cache-Control: private, no-cache → no shared cache',
            'i Ayşe receives her own orders',
          ],
        },
        react: {
          broken: [
            '> next build: /account/orders rendered as static (user = build session)',
            '> GET /account/orders (user B)',
            'w served prerendered HTML with user A\'s orders',
          ],
          fixed: [
            '> GET /account/orders (user B)',
            'i ƒ dynamic route (cookies() used) → rendered per request',
            'i user B sees own orders',
          ],
        },
      },
    },

    invalidation: {
      whatIf: [
        T('If writes update the cache instead of deleting it, a race can leave the wrong price cached; without a TTL it stays wrong until someone notices.', 'Yazmalar cache\'i silmek yerine güncellerse bir yarış yanlış fiyatı cache\'te bırakabilir; TTL yoksa biri fark edene kadar yanlış kalır.'),
        T('Any write path that bypasses the service (imports, scripts, manual SQL) silently serves old data forever.', 'Servisi atlayan her yazma yolu (import\'lar, script\'ler, elle SQL) sessizce sonsuza kadar eski veri gösterir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> PATCH /products/p_1 price=99  (admin 1)',
            '> PATCH /products/p_1 price=79  (admin 2)',
            'i [DB] UPDATE price=99 → UPDATE price=79   (final: 79)',
            'i [Redis] SET product:p_1 price=79 → SET product:p_1 price=99   (final: 99)',
            'w [Shop] p_1 shown at 99, charged at 79',
          ],
          fixed: [
            '> PATCH /products/p_1 price=99  (admin 1)',
            '> PATCH /products/p_1 price=79  (admin 2)',
            'i [Redis] DEL product:v1:p_1 ×2',
            '> GET /products/p_1',
            'i [Redis] MISS → [DB] price=79 → SET EX 327',
          ],
        },
        dotnet: {
          broken: [
            '> 2 concurrent UpdatePrice calls',
            'w IDistributedCache holds 99 (no expiration), DB holds 79',
          ],
          fixed: [
            '> 2 concurrent UpdatePrice calls',
            'i cache.RemoveAsync product:v1:p_1',
            'i next read: 79 from DB',
          ],
        },
        react: {
          broken: [
            '> PATCH /api/products/p_1 → 200',
            'i [query] [\'products\'] still fresh in cache → old price on screen',
          ],
          fixed: [
            '> PATCH /api/products/p_1 → 200',
            'i [query] invalidate [\'product\',\'p_1\'], [\'products\']',
            'i GET /api/products → new price on screen',
          ],
        },
      },
    },

    stampede: {
      whatIf: [
        T('Without stampede protection, the cache protects the database only until the key expires; then the database gets the whole traffic at once and falls over.', 'Stampede koruması yoksa cache veritabanını sadece key düşene kadar korur; sonra bütün trafik aynı anda veritabanına biner ve onu çökertir.'),
        T('Because the slow query never finishes, the cache never refills: the outage feeds itself.', 'Yavaş sorgu hiç bitmediği için cache hiç dolmaz: kesinti kendi kendini besler.'),
      ],
      logs: {
        nest: {
          broken: [
            'i [Redis] popular:v1 expired',
            '> 500 × GET /home within 1 s',
            'w [Redis] MISS ×500',
            'w [DB] 500 × SELECT … popular products (2 s each)',
            'e [DB] CPU 100%, queries now take 14 s',
            'e [Nest] 503 ×420 (timeouts)',
          ],
          fixed: [
            'i [Redis] popular:v1 expired',
            '> 500 × GET /home within 1 s',
            'i [Home] single-flight: 1 load, 499 waiting',
            'i [DB] 1 × SELECT … popular products (2 s)',
            'i [Redis] SET popular:v1 EX 331',
            'i [Nest] 200 ×500',
          ],
        },
        dotnet: {
          broken: [
            '> 500 concurrent requests after expiry',
            'w IMemoryCache factory invoked 500 times',
          ],
          fixed: [
            '> 500 concurrent requests after expiry',
            'i HybridCache: factory invoked once, 499 callers joined',
          ],
        },
        react: {
          broken: [
            '> 2000 visitors/s on /',
            'w fetch CMS/home no-store ×2000/s',
            'e CMS 429 Too Many Requests → page 500',
          ],
          fixed: [
            '> 2000 visitors/s on /',
            'i ISR cache HIT ×2000/s',
            'i revalidate after 300 s → 1 CMS request in the background',
          ],
        },
      },
    },

    'cache-key': {
      whatIf: [
        T('A key without the tenant serves one company\'s revenue, customers or reports to another company. In B2B products this ends contracts.', 'Tenant içermeyen bir key bir şirketin cirosunu, müşterilerini ya da raporlarını başka bir şirkete verir. B2B ürünlerde bu sözleşme bitiren bir hatadır.'),
        T('On the client, a query key without its filters shows the wrong rows, and a cache not cleared on logout shows the previous user\'s data.', 'Client\'ta filtresiz bir query key yanlış satırları gösterir; logout\'ta temizlenmeyen cache de önceki kullanıcının verisini gösterir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> GET /dashboard/stats  (tenant A)',
            'i [Cache] MISS key="/dashboard/stats" → stored',
            '> GET /dashboard/stats  (tenant B)',
            'w [Cache] HIT key="/dashboard/stats" → tenant A\'s revenue served to tenant B',
          ],
          fixed: [
            '> GET /dashboard/stats  (tenant A)',
            'i [Cache] MISS key="v1:A:tr:/dashboard/stats"',
            '> GET /dashboard/stats  (tenant B)',
            'i [Cache] MISS key="v1:B:en:/dashboard/stats"',
          ],
        },
        dotnet: {
          broken: [
            '> GET /dashboard/stats?range=7d (tenant A), then (tenant B)',
            'w OutputCache HIT for tenant B (varied by range only)',
          ],
          fixed: [
            '> GET /dashboard/stats?range=7d (tenant B)',
            'i OutputCache MISS (vary: range, Accept-Language, tenant=B)',
          ],
        },
        react: {
          broken: [
            '> filter status=shipped',
            'i [query] key [\'orders\'] → cached pending rows shown',
            '> logout A, login B',
            'w [query] [\'orders\'] still holds A\'s data',
          ],
          fixed: [
            '> filter status=shipped',
            'i [query] key [\'orders\',{status:\'shipped\',page:1}] → fetch',
            '> logout A',
            'i [query] queryClient.clear()',
          ],
        },
      },
    },
  };
})();
