/* Case 16 flows (rendered by assets/flow.js). Texts { en, tr }. Numbers are illustrative.
 * Every step has a plain-language note: what happens, and why it matters. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['16'] = {
    injection: {
      title: T('Someone searches for \' OR \'1\'=\'1', 'Biri \' OR \'1\'=\'1 diye arama yapıyor'),
      actors: [
        { id: 'att', label: T('Attacker', 'Saldırgan') },
        { id: 'api', label: T('Search API', 'Arama API') },
        { id: 'db', label: T('Database', 'Veritabanı') },
      ],
      broken: {
        steps: [
          { from: 'att', to: 'api', label: "q = ' OR '1'='1 --", note: T('Instead of a name, the attacker types a piece of SQL into the search box.', 'Saldırgan arama kutusuna bir isim yerine bir parça SQL yazıyor.') },
          { from: 'api', to: 'api', label: T('paste q into the SQL text', 'q\'yu SQL metnine yapıştır'), tone: 'bad', note: T('The API builds the query by gluing strings together. The quote in the input closes the SQL string early, and the rest becomes part of the query.', 'API sorguyu string\'leri birbirine yapıştırarak oluşturuyor. Girdideki tırnak SQL string\'ini erken kapatıyor ve gerisi sorgunun parçası oluyor.') },
          { from: 'api', to: 'db', label: "… AND name ILIKE '%' OR '1'='1' --", tone: 'bad', note: T('The database receives a different query than the developer wrote: "… or 1 equals 1", which is true for every row. The -- turns the rest into a comment, including the tenant check.', 'Veritabanı geliştiricinin yazdığından farklı bir sorgu alıyor: "… ya da 1, 1\'e eşit"; bu her satır için doğru. -- geri kalanı yoruma çeviriyor, tenant kontrolü dahil.') },
          { from: 'db', to: 'api', label: T('48,000 rows, all tenants', '48.000 satır, bütün tenant\'lar'), tone: 'crash', state: { db: { text: T('every row', 'her satır'), tone: 'crash' } }, note: T('It returns every customer of every company.', 'Her şirketin her müşterisini döndürüyor.') },
          { from: 'api', to: 'att', label: T('200 + all customers', '200 + bütün müşteriler'), tone: 'crash', note: T('The attacker now has names and emails that belong to other companies.', 'Saldırganın elinde artık başka şirketlere ait isimler ve e-postalar var.') },
        ],
        result: { tone: 'crash', text: T('Result: one search box leaks the whole customer table.', 'Sonuç: tek bir arama kutusu bütün müşteri tablosunu sızdırıyor.') },
      },
      fixed: {
        steps: [
          { from: 'att', to: 'api', label: "q = ' OR '1'='1 --", note: T('The same input.', 'Aynı girdi.') },
          { from: 'api', to: 'db', label: T('query: … ILIKE $2', 'sorgu: … ILIKE $2'), note: T('The query text is fixed and contains placeholders ($1, $2). The text of the query never changes, whatever the user types.', 'Sorgu metni sabit ve yer tutucular ($1, $2) içeriyor. Kullanıcı ne yazarsa yazsın sorgunun metni hiç değişmiyor.') },
          { from: 'api', to: 'db', label: T("$2 = \"%' OR '1'='1 --%\"", "$2 = \"%' OR '1'='1 --%\""), tone: 'good', note: T('The value is sent separately, as data. The database treats the whole thing as one strange name to search for, never as SQL.', 'Değer ayrı olarak, veri olarak gönderiliyor. Veritabanı onu SQL olarak değil, aranacak tuhaf tek bir isim olarak görüyor.') },
          { from: 'db', to: 'api', label: T('0 rows', '0 satır'), tone: 'good', state: { db: { text: T('only tenant 42', 'sadece tenant 42'), tone: 'good' } }, note: T('Nobody is called that, so nothing matches. The tenant filter is still in place.', 'Kimsenin adı bu değil, hiçbir şey eşleşmiyor. Tenant filtresi hâlâ yerinde.') },
          { from: 'api', to: 'att', label: T('200, empty list', '200, boş liste'), tone: 'good', note: T('The attacker just sees "no results".', 'Saldırgan sadece "sonuç yok" görüyor.') },
        ],
        result: { tone: 'good', text: T('Result: the input stays data; the query does what the developer wrote.', 'Sonuç: girdi veri olarak kalıyor; sorgu geliştiricinin yazdığını yapıyor.') },
      },
    },

    xss: {
      title: T('A product description with a hidden script', 'Gizli bir script içeren ürün açıklaması'),
      actors: [
        { id: 'att', label: T('Attacker (editor)', 'Saldırgan (editör)') },
        { id: 'api', label: T('CMS API', 'CMS API') },
        { id: 'db', label: T('Database', 'Veritabanı') },
        { id: 'vis', label: T('Visitor\'s browser', 'Ziyaretçinin tarayıcısı') },
      ],
      broken: {
        steps: [
          { from: 'att', to: 'api', label: '<p>Great!</p><img src=x onerror="…">', note: T('Someone with editor access (or a stolen editor account) saves a description with an image whose "on error" handler contains JavaScript.', 'Editör yetkisi olan biri (ya da çalınmış bir editör hesabı) "hata olursa" işleyicisinde JavaScript olan bir görsel içeren bir açıklama kaydediyor.') },
          { from: 'api', to: 'db', label: T('saved as-is', 'olduğu gibi kaydedildi'), tone: 'bad', state: { db: { text: T('dirty HTML', 'kirli HTML'), tone: 'bad' } }, note: T('The API stores the HTML without cleaning it.', 'API HTML\'i temizlemeden saklıyor.') },
          { from: 'db', to: 'vis', label: T('product page', 'ürün sayfası'), note: T('A visitor opens the product. The page inserts the description with dangerouslySetInnerHTML.', 'Bir ziyaretçi ürünü açıyor. Sayfa açıklamayı dangerouslySetInnerHTML ile ekliyor.') },
          { from: 'vis', to: 'vis', label: T('image fails → onerror runs', 'görsel yüklenemiyor → onerror çalışıyor'), tone: 'crash', state: { vis: { text: T('script running', 'script çalışıyor'), tone: 'crash' } }, note: T('"x" is not a real image, so the error handler runs. It is now the attacker\'s code running inside your site, with this visitor\'s session.', '"x" gerçek bir görsel değil, bu yüzden hata işleyicisi çalışıyor. Artık senin sitende, bu ziyaretçinin oturumuyla çalışan saldırganın kodu.') },
          { from: 'vis', to: 'att', label: T('visitor data → evil.com', 'ziyaretçi verisi → evil.com'), tone: 'crash', note: T('It sends the visitor\'s data to the attacker. This repeats for every visitor, including admins.', 'Ziyaretçinin verisini saldırgana gönderiyor. Bu, adminler dahil her ziyaretçi için tekrarlanıyor.') },
        ],
        result: { tone: 'crash', text: T('Result: written once, runs in thousands of browsers.', 'Sonuç: bir kez yazıldı, binlerce tarayıcıda çalışıyor.') },
      },
      fixed: {
        steps: [
          { from: 'att', to: 'api', label: '<p>Great!</p><img src=x onerror="…">', note: T('The same description.', 'Aynı açıklama.') },
          { from: 'api', to: 'api', label: T('DOMPurify: remove onerror', 'DOMPurify: onerror\'ı sil'), tone: 'good', note: T('The sanitizer keeps allowed tags (&lt;p>, &lt;img src>) and removes everything that can run code: on… handlers, &lt;script>, javascript: links.', 'Sanitizer izin verilen etiketleri (&lt;p>, &lt;img src>) tutuyor ve kod çalıştırabilen her şeyi siliyor: on… işleyicileri, &lt;script>, javascript: linkleri.') },
          { from: 'api', to: 'db', label: '<p>Great!</p><img src="x">', state: { db: { text: T('clean HTML', 'temiz HTML'), tone: 'good' } }, note: T('Only clean HTML reaches the database.', 'Veritabanına sadece temiz HTML ulaşıyor.') },
          { from: 'db', to: 'vis', label: T('product page + CSP header', 'ürün sayfası + CSP header\'ı'), note: T('The page sanitizes once more on display and is served with a Content Security Policy that only allows the site\'s own scripts.', 'Sayfa gösterirken bir kez daha sanitize ediyor ve sadece sitenin kendi script\'lerine izin veren bir Content Security Policy ile sunuluyor.') },
          { from: 'vis', to: 'vis', label: T('broken image, no script', 'bozuk görsel, script yok'), tone: 'good', state: { vis: { text: T('safe', 'güvenli'), tone: 'good' } }, note: T('The visitor sees a broken image icon. Nothing runs, nothing is sent anywhere.', 'Ziyaretçi bozuk bir görsel simgesi görüyor. Hiçbir şey çalışmıyor, hiçbir şey bir yere gönderilmiyor.') },
        ],
        result: { tone: 'good', text: T('Result: the formatting survives, the script doesn\'t.', 'Sonuç: biçimlendirme kalıyor, script kalmıyor.') },
      },
    },

    bola: {
      title: T('A user changes 42 to 43 in the URL', 'Bir kullanıcı URL\'de 42\'yi 43 yapıyor'),
      actors: [
        { id: 'user', label: T('User of tenant 42', 'Tenant 42 kullanıcısı') },
        { id: 'guard', label: T('Auth guard', 'Auth guard') },
        { id: 'api', label: T('Invoices API', 'Fatura API') },
        { id: 'db', label: T('Database', 'Veritabanı') },
      ],
      broken: {
        steps: [
          { from: 'user', to: 'guard', label: 'GET /tenants/43/invoices/inv_9001', note: T('The user edits the URL: 43 is another company\'s tenant id.', 'Kullanıcı URL\'yi düzenliyor: 43 başka bir şirketin tenant id\'si.') },
          { from: 'guard', to: 'api', label: T('token valid ✓', 'token geçerli ✓'), note: T('The guard only checks that the user is logged in. They are, so the request goes through.', 'Guard sadece kullanıcının giriş yapmış olduğunu kontrol ediyor. Yapmış, istek geçiyor.') },
          { from: 'api', to: 'db', label: T('WHERE tenant_id = 43 (from URL)', 'WHERE tenant_id = 43 (URL\'den)'), tone: 'bad', note: T('The API trusts the tenant id in the URL, which the user just typed.', 'API, kullanıcının az önce yazdığı URL\'deki tenant id\'ye güveniyor.') },
          { from: 'db', to: 'user', label: T('200: Rival Ltd.\'s invoice', '200: Rakip Ltd.\'nin faturası'), tone: 'crash', state: { user: { text: T('sees tenant 43', 'tenant 43\'ü görüyor'), tone: 'crash' } }, note: T('Another company\'s invoice comes back. A loop over ids would download all of them.', 'Başka bir şirketin faturası geliyor. Id\'ler üzerinde bir döngü hepsini indirirdi.') },
        ],
        result: { tone: 'crash', text: T('Result: logged in was treated as allowed.', 'Sonuç: giriş yapmış olmak, yetkili olmak sayıldı.') },
      },
      fixed: {
        steps: [
          { from: 'user', to: 'guard', label: 'GET /invoices/inv_9001', note: T('The tenant is no longer in the URL at all; only the invoice id is.', 'Tenant artık URL\'de hiç yok; sadece fatura id\'si var.') },
          { from: 'guard', to: 'api', label: T('token ✓ → tenant = 42', 'token ✓ → tenant = 42'), note: T('The guard verifies the token and passes on the tenant written inside it, which the user can\'t change.', 'Guard token\'ı doğruluyor ve içinde yazan, kullanıcının değiştiremeyeceği tenant\'ı iletiyor.') },
          { from: 'api', to: 'db', label: T('WHERE id = inv_9001 AND tenant_id = 42', 'WHERE id = inv_9001 AND tenant_id = 42'), tone: 'good', note: T('Every query is filtered by the caller\'s own tenant.', 'Her sorgu çağıranın kendi tenant\'ına göre filtreleniyor.') },
          { from: 'db', to: 'api', label: T('0 rows', '0 satır'), note: T('The invoice exists, but not for tenant 42, so nothing matches.', 'Fatura var, ama tenant 42 için değil; hiçbir şey eşleşmiyor.') },
          { from: 'api', to: 'user', label: '404 Not Found', tone: 'good', state: { user: { text: T('only tenant 42', 'sadece tenant 42'), tone: 'good' } }, note: T('A 404 doesn\'t even confirm that the invoice exists.', '404, faturanın var olduğunu bile doğrulamıyor.') },
        ],
        result: { tone: 'good', text: T('Result: users can only ever reach their own tenant\'s data.', 'Sonuç: kullanıcılar sadece kendi tenant\'larının verisine ulaşabiliyor.') },
      },
    },

    massassign: {
      title: T('A profile update with an extra "role" field', 'Fazladan bir "role" alanı olan profil güncellemesi'),
      actors: [
        { id: 'user', label: T('Normal user', 'Normal kullanıcı') },
        { id: 'api', label: T('Profile API', 'Profil API') },
        { id: 'db', label: T('Database', 'Veritabanı') },
      ],
      broken: {
        steps: [
          { from: 'user', to: 'api', label: '{ "name": "Ali", "role": "admin" }', note: T('The form only has a name field, but the user edits the request in the browser\'s dev tools and adds "role".', 'Formda sadece isim alanı var, ama kullanıcı isteği tarayıcının geliştirici araçlarında düzenleyip "role" ekliyor.') },
          { from: 'api', to: 'db', label: T('UPDATE … SET name, role', 'UPDATE … SET name, role'), tone: 'bad', note: T('The API passes the whole body to the database update.', 'API body\'nin tamamını veritabanı güncellemesine veriyor.') },
          { from: 'db', to: 'db', label: T('role = admin', 'role = admin'), tone: 'crash', state: { db: { text: T('u_5: admin', 'u_5: admin'), tone: 'crash' } }, note: T('The user is now an administrator.', 'Kullanıcı artık yönetici.') },
          { from: 'api', to: 'user', label: T('200 + passwordHash', '200 + passwordHash'), tone: 'bad', note: T('The response returns the whole row, including fields that should never leave the server.', 'Cevap, sunucudan asla çıkmaması gereken alanlar dahil satırın tamamını dönüyor.') },
        ],
        result: { tone: 'crash', text: T('Result: anyone can give themselves admin rights with one extra field.', 'Sonuç: herkes tek bir fazladan alanla kendine admin yetkisi verebiliyor.') },
      },
      fixed: {
        steps: [
          { from: 'user', to: 'api', label: '{ "name": "Ali", "role": "admin" }', note: T('The same request.', 'Aynı istek.') },
          { from: 'api', to: 'api', label: T('schema: name, bio only (strict)', 'şema: sadece name, bio (strict)'), tone: 'good', note: T('The request is checked against a strict list of allowed fields. "role" is not on it.', 'İstek, izin verilen alanların sıkı bir listesine göre kontrol ediliyor. "role" listede yok.') },
          { from: 'api', to: 'user', label: T('400 unrecognized key "role"', '400 tanınmayan alan "role"'), tone: 'good', state: { db: { text: T('u_5: member', 'u_5: member'), tone: 'good' } }, note: T('The request is rejected and nothing is written. The attempt is also visible in the logs.', 'İstek reddediliyor, hiçbir şey yazılmıyor. Deneme log\'larda da görünüyor.') },
          { from: 'user', to: 'api', label: '{ "name": "Ali" }', note: T('A normal update with only the allowed field.', 'Sadece izin verilen alanla normal bir güncelleme.') },
          { from: 'api', to: 'db', label: T('UPDATE … SET name', 'UPDATE … SET name'), note: T('Only the listed fields are written.', 'Sadece listelenen alanlar yazılıyor.') },
          { from: 'api', to: 'user', label: '{ id, name, bio }', tone: 'good', note: T('The response uses its own small DTO, so nothing sensitive leaks.', 'Cevap kendi küçük DTO\'sunu kullanıyor; hassas hiçbir şey sızmıyor.') },
        ],
        result: { tone: 'good', text: T('Result: users can change their name, never their role.', 'Sonuç: kullanıcılar isimlerini değiştirebiliyor, rollerini asla.') },
      },
    },

    ssrf: {
      title: T('A link preview for http://169.254.169.254', 'http://169.254.169.254 için bir link önizlemesi'),
      actors: [
        { id: 'att', label: T('Attacker', 'Saldırgan') },
        { id: 'api', label: T('Preview service (EC2)', 'Önizleme servisi (EC2)') },
        { id: 'meta', label: T('AWS metadata 169.254…', 'AWS metadata 169.254…') },
      ],
      broken: {
        steps: [
          { from: 'att', to: 'api', label: T('post link: http://169.254.169.254/…/iam/…', 'link paylaş: http://169.254.169.254/…/iam/…'), note: T('The attacker posts a chat message with a link. The address is special: on AWS it is the server\'s own metadata service, reachable only from inside the machine.', 'Saldırgan link içeren bir sohbet mesajı gönderiyor. Adres özel: AWS\'de sunucunun kendi metadata servisi, sadece makinenin içinden erişilebilir.') },
          { from: 'api', to: 'meta', label: 'GET /latest/meta-data/iam/…', tone: 'bad', note: T('To build the preview, the server fetches the URL. The firewall doesn\'t stop it, because the request starts inside.', 'Önizlemeyi oluşturmak için sunucu URL\'yi çekiyor. Firewall bunu durdurmuyor, çünkü istek içeriden başlıyor.') },
          { from: 'meta', to: 'api', label: T('AccessKeyId, SecretAccessKey', 'AccessKeyId, SecretAccessKey'), tone: 'crash', state: { api: { text: T('holding AWS keys', 'AWS anahtarları elinde'), tone: 'crash' } }, note: T('The metadata service answers with temporary AWS credentials for the server\'s role.', 'Metadata servisi, sunucunun rolü için geçici AWS kimlik bilgileriyle cevap veriyor.') },
          { from: 'api', to: 'att', label: T('preview shows the keys', 'önizleme anahtarları gösteriyor'), tone: 'crash', note: T('The preview text contains the credentials. The attacker can now use your AWS account with that role\'s permissions.', 'Önizleme metni kimlik bilgilerini içeriyor. Saldırgan artık senin AWS hesabını o rolün yetkileriyle kullanabilir.') },
        ],
        result: { tone: 'crash', text: T('Result: a chat message hands out your cloud credentials.', 'Sonuç: bir sohbet mesajı bulut kimlik bilgilerini dağıtıyor.') },
      },
      fixed: {
        steps: [
          { from: 'att', to: 'api', label: T('post link: http://169.254.169.254/…', 'link paylaş: http://169.254.169.254/…'), note: T('The same link.', 'Aynı link.') },
          { from: 'api', to: 'api', label: T('scheme http(s)? ✓  IP 169.254.x → private', 'şema http(s)? ✓  IP 169.254.x → özel'), tone: 'good', note: T('The HTTP client checks the IP it is about to connect to. 169.254.x.x is a link-local address, which is on the blocked list with 10.x, 192.168.x and 127.x.', 'HTTP istemcisi bağlanmak üzere olduğu IP\'yi kontrol ediyor. 169.254.x.x bir link-local adres; 10.x, 192.168.x ve 127.x ile birlikte engelli listesinde.') },
          { from: 'api', to: 'att', label: T('no preview', 'önizleme yok'), tone: 'good', state: { api: { text: T('nothing fetched', 'hiçbir şey çekilmedi'), tone: 'good' } }, note: T('The connection is never made.', 'Bağlantı hiç kurulmuyor.') },
          { from: 'att', to: 'api', label: T('https://evil.com/r (302 → 169.254…)', 'https://evil.com/r (302 → 169.254…)'), note: T('The attacker tries a public URL that redirects to the metadata address.', 'Saldırgan, metadata adresine yönlendiren herkese açık bir URL deniyor.') },
          { from: 'api', to: 'att', label: T('redirect not followed', 'yönlendirme takip edilmedi'), tone: 'good', note: T('Redirects are not followed, so the trick doesn\'t work. On AWS, IMDSv2 adds one more lock: the metadata service won\'t answer a plain GET at all.', 'Yönlendirmeler takip edilmiyor, hile çalışmıyor. AWS\'de IMDSv2 bir kilit daha ekliyor: metadata servisi düz bir GET\'e hiç cevap vermiyor.') },
        ],
        result: { tone: 'good', text: T('Result: the preview service can reach the internet, never your internal network.', 'Sonuç: önizleme servisi internete ulaşabiliyor, iç ağına asla.') },
      },
    },
  };
})();
