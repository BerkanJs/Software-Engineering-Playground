/* Case 14 extras. Log prefixes: "> " request, "i " info, "w " warning, "e " error, "# " comment ("EN ||| TR"). */
(function () {
  const T = (en, tr) => ({ en, tr });
  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {})['14'] = {
    outbox: {
      whatIf: [
        T('Every deploy or crash that happens between "save" and "publish" silently creates orders that no other service ever hears about: no confirmation email, no shipment, and no error in the logs.', '"Kaydet" ile "yayınla" arasında olan her deploy ya da çökme, sessizce başka hiçbir servisin duymadığı siparişler yaratır: onay e-postası yok, kargo yok ve log\'da hata da yok.'),
        T('These "ghost orders" are usually found days later, by customers asking where their parcel is, and have to be fixed by hand.', 'Bu "hayalet siparişler" genelde günler sonra, kargosunun nerede olduğunu soran müşteriler sayesinde bulunur ve elle düzeltilmesi gerekir.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /orders',
            'i [DB] INSERT order o_812 → committed',
            'e [process] SIGTERM (deploy) before queue.publish()',
            'w [warehouse] no message for o_812',
            '# Three days later: "Where is my parcel?" ||| Üç gün sonra: "Kargom nerede?"',
          ],
          fixed: [
            '> POST /orders',
            'i [DB] BEGIN; INSERT order o_812; INSERT outbox m_77; COMMIT',
            'e [process] SIGTERM (deploy)',
            'i [relay] after restart: 1 pending message',
            'i [relay] published order.created m_77 → warehouse picks o_812',
          ],
        },
        dotnet: {
          broken: [
            '> CreateOrder',
            'info: SaveChanges committed Order 812',
            'fail: RabbitMQ BrokerUnreachableException on Publish',
          ],
          fixed: [
            '> CreateOrder',
            'info: SaveChanges committed Order 812 + OutboxMessage',
            'warn: BusOutboxDeliveryService: broker unreachable, will retry',
            'info: BusOutboxDeliveryService: delivered OrderCreated (attempt 3)',
          ],
        },
        react: {
          broken: [
            '> POST /api/orders → 201 o_812',
            'w tab closed before POST /api/loyalty/points',
            '# Points never granted. ||| Puanlar hiç verilmedi.',
          ],
          fixed: [
            '> POST /api/orders (Idempotency-Key) → 201 o_812',
            'i tab closed',
            'i [backend] outbox: loyalty.grant for o_812 delivered',
          ],
        },
      },
    },

    delivery: {
      whatIf: [
        T('A consumer that isn\'t idempotent applies every redelivered message again: double points, double emails, double refunds. Redeliveries happen on every deploy, crash and network hiccup.', 'İdempotent olmayan bir tüketici tekrar teslim edilen her mesajı yeniden uygular: çift puan, çift e-posta, çift iade. Tekrar teslimler her deploy\'da, her çökmede ve her ağ aksamasında olur.'),
        T('Duplicates are hard to spot: totals are slightly off, and the cause only shows up when someone reconciles the numbers.', 'Kopyaları fark etmek zordur: toplamlar biraz yanlış çıkar ve sebep ancak biri rakamları mutabık ettiğinde ortaya çıkar.'),
      ],
      logs: {
        nest: {
          broken: [
            '> job order.created m_77 (customer c_9)',
            'i [loyalty] c_9 points 0 → 50',
            'e [worker] restarted before completing job',
            '> job order.created m_77 (redelivered)',
            'w [loyalty] c_9 points 50 → 100',
          ],
          fixed: [
            '> job order.created m_77 (customer c_9)',
            'i [loyalty] processed_messages + m_77; c_9 points 0 → 50',
            'e [worker] restarted before completing job',
            '> job order.created m_77 (redelivered)',
            'i [loyalty] m_77 already processed → skipped',
          ],
        },
        dotnet: {
          broken: [
            '> OrderCreated 812 (delivery 2)',
            'warn: Customer 9 points 50 → 100',
          ],
          fixed: [
            '> OrderCreated 812 (delivery 2)',
            'info: PointsEntry for order 812 already exists → no-op',
          ],
        },
        react: {
          broken: [
            '> SSE reconnect (Last-Event-ID: e_40)',
            'i server replays e_39, e_40, e_41',
            'w toast "Your order shipped" ×2',
          ],
          fixed: [
            '> SSE reconnect (Last-Event-ID: e_40)',
            'i e_39, e_40 already shown → ignored; e_41 shown',
          ],
        },
      },
    },

    eventual: {
      whatIf: [
        T('If users can\'t see their own change right after saving, they assume it failed: they save again, open support tickets, or lose trust in the product.', 'Kullanıcı kaydettikten hemen sonra kendi değişikliğini göremezse başarısız olduğunu düşünür: tekrar kaydeder, destek talebi açar ya da ürüne güveni azalır.'),
        T('Code that assumes every copy is instantly up to date makes wrong decisions, like checking a replica to see whether a just-created order exists.', 'Her kopyanın anında güncel olduğunu varsayan kod yanlış kararlar verir; örneğin az önce oluşturulan bir siparişin var olup olmadığını replica\'ya bakarak kontrol etmek.'),
      ],
      logs: {
        nest: {
          broken: [
            '> PATCH /me {"displayName":"Ada L."}',
            'i [primary] UPDATE users SET display_name = Ada L.',
            '> GET /me  (80 ms later)',
            'w [replica] lag 1.1 s → display_name = Ada',
            '# The user sees the old name and saves again. ||| Kullanıcı eski ismi görüp tekrar kaydediyor.',
          ],
          fixed: [
            '> PATCH /me {"displayName":"Ada L."}',
            'i [primary] UPDATE … RETURNING *  → 200 {"displayName":"Ada L."}',
            '> GET /me  (80 ms later, rw_until cookie set)',
            'i [primary] display_name = Ada L.',
          ],
        },
        dotnet: {
          broken: [
            '> PATCH /me → 204',
            '> GET /me → ReplicaDb (lag 1.1 s) → old name',
          ],
          fixed: [
            '> PATCH /me → 200 ProfileDto { DisplayName = "Ada L." }',
          ],
        },
        react: {
          broken: [
            '> click "Save" → PATCH /me 204',
            'i invalidate [\'me\'] → GET /me → old name (replica)',
            'w name on screen flips back to "Ada"',
          ],
          fixed: [
            '> click "Save" → PATCH /me 200',
            'i setQueryData([\'me\'], response) → "Ada L."',
          ],
        },
      },
    },

    saga: {
      whatIf: [
        T('Without compensations, a failure in the middle leaves the work half done: the customer is charged for an order that will never ship, and someone has to refund by hand.', 'Telafi adımları yoksa ortadaki bir hata işi yarım bırakır: müşteri hiç gönderilmeyecek bir sipariş için ücretlendirilir ve birinin elle iade yapması gerekir.'),
        T('Without the saga\'s state in the database, a crash halfway leaves orders stuck between steps that nothing will ever finish or cancel.', 'Saga\'nın durumu veritabanında yoksa yarıdaki bir çökme, adımlar arasında takılı kalan ve hiçbir şeyin tamamlamayacağı ya da iptal etmeyeceği siparişler bırakır.'),
      ],
      logs: {
        nest: {
          broken: [
            '> POST /checkout o_900',
            'i [orders] o_900 status CONFIRMED',
            'i [payments] charged 1,250 TL',
            'e [stock] reserve failed: SKU-7 out of stock',
            'w o_900: paid, CONFIRMED, nothing reserved. No compensation ran.',
          ],
          fixed: [
            '> POST /checkout o_900',
            'i [orders] o_900 PENDING',
            'e [stock] reserve failed: SKU-7 out of stock',
            'i [orders] o_900 CANCELLED (card never charged)',
            '> POST /checkout o_901 (payment declined)',
            'i [stock] reserved → [payments] declined → [stock] released → o_901 CANCELLED',
          ],
        },
        dotnet: {
          broken: [
            '> PlaceOrder 900',
            'info: Charged 1250',
            'fail: OutOfStockException SKU-7',
          ],
          fixed: [
            '> PlaceOrder 900',
            'warn: Reserve failed (OutOfStock) → status Cancelled, no charge',
          ],
        },
        react: {
          broken: [
            '> POST /api/orders → 202',
            'i [ui] "🎉 Your order is confirmed!"',
            'w 2 s later: cancellation email (out of stock)',
          ],
          fixed: [
            '> POST /api/orders → 202',
            'i [ui] "Confirming your order…" (polling status)',
            'i status CANCELLED → "Out of stock. You were not charged."',
          ],
        },
      },
    },
  };
})();
