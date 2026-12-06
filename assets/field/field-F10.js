/* Field note F10: Data left in the browser (cross-session leakage). Week 35. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });
  const good = (text, metric) => ({ tone: 'good', text, metric });
  const bad = (text, metric) => ({ tone: 'bad', text, metric });
  const crash = (text, metric) => ({ tone: 'crash', text, metric });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F10',
    kind: 'field',
    weeks: ['35'],
    title: T('Cross-Session Data Leakage', 'Cross-Session Data Leakage (Oturumlar Arası Sızıntı)'),
    summary: T(
      'Theme and logo were persisted in <code>localStorage</code> without an owner, logout removed only the token, and the next user saw the previous company\'s branding until their own profile loaded. Not a glitch: a leak with a small payload.',
      'Tema ve logo <code>localStorage</code>\'da sahipsiz saklanıyordu, logout sadece token\'ı siliyordu ve sonraki kullanıcı kendi profili yüklenene kadar önceki firmanın markasını görüyordu. Bir tuhaflık değil: küçük yüklü bir sızıntı.',
    ),
    rule: T(
      'Everything stored in the browser carries its owner and is ignored if the owner differs. Logout clears all storage and the query cache. Query keys include tenant and user. Personal responses are <code>Cache-Control: private</code>.',
      'Tarayıcıda saklanan her şey sahibini taşır ve sahibi farklıysa yok sayılır. Logout bütün depoyu ve sorgu cache\'ini temizler. Sorgu anahtarları tenant ve kullanıcıyı içerir. Kişiye özel cevaplar <code>Cache-Control: private</code>\'tır.',
    ),

    topics: [
      {
        id: 'storage',
        title: T('Owner-stamped storage & full logout', 'Sahip damgalı depo ve tam logout'),
        problem: T('The theme store was persisted as-is and logout called <code>removeItem(\'token\')</code>. The next account in the same browser started with the previous account\'s theme, tenant and logo.', 'Tema store\'u olduğu gibi kalıcı hale getiriliyordu ve logout <code>removeItem(\'token\')</code> çağırıyordu. Aynı tarayıcıdaki sonraki hesap, önceki hesabın teması, tenant\'ı ve logosuyla başlıyordu.'),
        stacks: {
          react: {
            file: 'store/theme.ts + auth/logout.ts',
            lang: 'typescript',
            broken: `
// Whose theme? The key doesn't say. ||| Kimin teması? Anahtar söylemiyor.
export const useTheme = create(persist<ThemeState>(
  (set) => ({ logo: null, color: '#0a5', tenant: null, set: (t) => set(t) }),
  { name: 'theme' },                       // → localStorage["theme"]
));

export function logout() {
  localStorage.removeItem('token');        // "token gone = session over" ||| "token gitti = oturum bitti"
  router.push('/login');
}`,
            fixed: `
type Owned<T> = { ownerId: string; value: T };

export function saveTheme(userId: string, theme: Theme) {
  localStorage.setItem('theme', JSON.stringify({ ownerId: userId, value: theme } satisfies Owned<Theme>));
}

export function loadTheme(userId: string): Theme | null {
  try {
    const rec = JSON.parse(localStorage.getItem('theme') ?? 'null') as Owned<Theme> | null;
    return rec?.ownerId === userId ? rec.value : null;   // not yours → ignore ||| senin değil → yok say
  } catch { return null; }
}

export function logout() {
  localStorage.clear();       // no list of "session keys" to keep up to date ||| güncel tutulacak "oturum anahtarları" listesi yok
  sessionStorage.clear();
  queryClient.clear();        // in-memory cache too ||| bellekteki cache de
  router.push('/login');
}`,
            derived: [
              { title: T('A logs out, B logs in on the same browser', 'A çıkış yapıyor, B aynı tarayıcıda giriyor'), broken: bad(T('B sees A\'s logo/colour until B\'s profile loads', 'B, kendi profili yüklenene kadar A\'nın logo/rengini görüyor'), T('≈ 0.3 s fast network, several s on slow', 'hızlı ağda ≈ 0,3 sn, yavaşta birkaç sn')), fixed: good(T('Neutral theme, then B\'s', 'Nötr tema, sonra B\'ninki')) },
              { title: T('A closes the tab without logging out, B logs in', 'A çıkış yapmadan sekmeyi kapatıyor, B giriyor'), broken: bad(T('Same leak', 'Aynı sızıntı')), fixed: good(T('Owner check: A\'s record ignored', 'Sahiplik kontrolü: A\'nın kaydı yok sayılıyor')) },
              { title: T('A new feature persists "recent customers"', 'Yeni bir özellik "son müşteriler"i kalıcı yapıyor'), broken: crash(T('Not in the logout list → <strong>A\'s customers shown to B</strong>', 'Logout listesinde yok → <strong>A\'nın müşterileri B\'ye gösteriliyor</strong>')), fixed: good(T('<code>clear()</code> removes it anyway', '<code>clear()</code> onu da siliyor')) },
            ],
          },
        },
        takeaways: [
          { title: T('Self-fixing bugs are races', 'Kendiliğinden düzelen bug\'lar yarıştır'), text: T('"It fixes itself after a second" means it depends on network speed.', '"Bir saniye sonra düzeliyor", ağ hızına bağlı demektir.') },
          { title: T('Clear all, not a list', 'Liste değil, hepsini temizle'), text: T('A list of session keys is out of date the day someone adds a feature.', 'Oturum anahtarları listesi, biri bir özellik eklediği gün eskir.') },
          { title: T('Check the owner on read', 'Okurken sahibi kontrol et'), text: T('It makes forgetting fail safe, even when logout never ran.', 'Logout hiç çalışmasa bile unutmayı güvenli tarafa düşürür.') },
        ],
      },

      {
        id: 'cache-keys',
        title: T('Query keys & HTTP caching', 'Sorgu anahtarları ve HTTP cache'),
        problem: T('React Query keys were <code>[\'customers\', page]</code>, and the customers endpoint sent no <code>Cache-Control</code>. After switching accounts the old list flashed from memory, and any shared cache in between was free to store it.', 'React Query anahtarları <code>[\'customers\', page]</code> idi ve customers ucu hiç <code>Cache-Control</code> göndermiyordu. Hesap değişince eski liste bellekten bir anlığına göründü ve aradaki herhangi bir ortak cache onu saklamakta serbestti.'),
        stacks: {
          react: {
            file: 'features/customers/useCustomers.ts',
            lang: 'typescript',
            broken: `
export function useCustomers(page: number) {
  return useQuery({
    queryKey: ['customers', page],          // same key for every account ||| her hesap için aynı anahtar
    queryFn: () => api.get('/customers', { params: { page } }).then((r) => r.data),
    staleTime: 60_000,
  });
}`,
            fixed: `
export function useCustomers(page: number) {
  const { tenantId, userId } = useSession();
  return useQuery({
    queryKey: ['customers', tenantId, userId, page],   // a different owner is a different entry ||| farklı sahip farklı kayıt
    queryFn: () => api.get('/customers', { params: { page } }).then((r) => r.data),
    staleTime: 60_000,
    enabled: !!tenantId,
  });
}`,
            derived: [
              { title: T('Switch account, open Customers', 'Hesap değiştir, Müşteriler\'i aç'), broken: bad(T('Previous tenant\'s page 1 shown from cache for up to 60 s', 'Önceki tenant\'ın 1. sayfası 60 sn\'ye kadar cache\'ten gösteriliyor')), fixed: good(T('Cache miss → fetches the new tenant\'s list', 'Cache\'te yok → yeni tenant\'ın listesi çekiliyor')) },
            ],
          },
          nest: {
            file: 'customers/customers.controller.ts',
            lang: 'typescript',
            broken: `
@Get()
list(@CurrentUser() user: AuthUser, @Query('page') page = 1) {
  // No Cache-Control: a proxy or CDN may store and reuse this response. ||| Cache-Control yok: bir proxy ya da CDN bu cevabı saklayıp tekrar kullanabilir.
  return this.customers.listForTenant(user.tenantId, page);
}`,
            fixed: `
@Get()
@Header('Cache-Control', 'private, no-store')   // only the end user's browser, and not even there ||| sadece son kullanıcının tarayıcısı, orada bile değil
@Header('Vary', 'Authorization, Cookie')
list(@CurrentUser() user: AuthUser, @Query('page') page = 1) {
  return this.customers.listForTenant(user.tenantId, page);
}`,
            derived: [
              { title: T('A CDN is put in front of the API later', 'API\'nin önüne sonradan bir CDN konuyor'), broken: crash(T('Personal responses may be cached and <strong>served to other users</strong>', 'Kişiye özel cevaplar cache\'lenip <strong>başka kullanıcılara sunulabilir</strong>')), fixed: good(T('<code>private, no-store</code>: never stored by shared caches', '<code>private, no-store</code>: ortak cache\'ler asla saklamaz')) },
            ],
          },
        },
        takeaways: [
          { title: T('Key = everything that changes the answer', 'Anahtar = cevabı değiştiren her şey'), text: T('If tenant or user change the response, they belong in the key.', 'Tenant ya da kullanıcı cevabı değiştiriyorsa anahtarda olmalılar.') },
          { title: T('Blast radius grows with the layer', 'Etki alanı katmanla büyür'), text: T('Browser: one machine. Server cache: every user. CDN: everyone.', 'Tarayıcı: tek makine. Sunucu cache\'i: bütün kullanıcılar. CDN: herkes.') },
          { title: T('Say it explicitly', 'Açıkça söyle'), text: T('Missing <code>Cache-Control</code> is permission, not protection.', 'Eksik <code>Cache-Control</code> koruma değil, izindir.') },
        ],
      },
    ],
  });

  (window.PLAYGROUND_EXTRAS = window.PLAYGROUND_EXTRAS || {}).F10 = {
    storage: {
      whatIf: [
        T('On shared CRM machines, one company\'s data shows up for another company\'s rep: a privacy incident, not a UI bug.', 'Ortak CRM makinelerinde bir firmanın verisi başka bir firmanın temsilcisine görünür: bir arayüz bug\'ı değil, bir gizlilik olayı.'),
        T('Every new persisted store is a new leak, because nothing forces anyone to update the logout code.', 'Her yeni kalıcı store yeni bir sızıntıdır, çünkü kimseyi logout kodunu güncellemeye zorlayan bir şey yoktur.'),
      ],
      logs: { react: { broken: ['> logout (user A)', 'i localStorage: theme={"logo":"a.png","tenant":"company-1"}', '> login (user B)', 'w first paint: logo a.png (company-1)'], fixed: ['> logout (user A)', 'i localStorage: (empty) · query cache: (empty)', '> login (user B)', 'i first paint: neutral theme → logo b.png'] } },
    },
    'cache-keys': {
      whatIf: [
        T('The leak gets worse silently when infrastructure changes, for example when someone adds a CDN.', 'Altyapı değişince sızıntı sessizce büyür, örneğin biri bir CDN eklediğinde.'),
        T('Users report "I saw someone else\'s list for a second", and nobody can reproduce it.', 'Kullanıcılar "bir saniyeliğine başkasının listesini gördüm" diye bildirir ve kimse bunu yeniden üretemez.'),
      ],
      logs: { nest: { broken: ['> GET /customers?page=1', 'i 200 (no Cache-Control)'], fixed: ['> GET /customers?page=1', 'i 200 Cache-Control: private, no-store · Vary: Authorization, Cookie'] } },
    },
  };
})();
