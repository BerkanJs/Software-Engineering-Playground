/* Case 13 flows (rendered by assets/flow.js). Texts { en, tr }. Numbers are illustrative.
 * Every step has a plain-language note: what happens, and why it matters. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['13'] = {
    'structured-logs': {
      title: T('A payment fails; later you need to find it', 'Bir ödeme başarısız oluyor; sonra onu bulman gerekiyor'),
      actors: [
        { id: 'api', label: T('Our API', 'Bizim API') },
        { id: 'logs', label: T('Log store', 'Log deposu') },
        { id: 'dev', label: T('Developer', 'Geliştirici') },
      ],
      broken: {
        steps: [
          { from: 'api', to: 'logs', label: T('the whole request body', 'isteğin gövdesinin tamamı'), tone: 'crash', state: { logs: { text: T('card numbers inside', 'içinde kart numaraları'), tone: 'crash' } }, note: T('"For debugging", the API logs the whole payment request, including the card number.', 'API "debug için" ödeme isteğinin tamamını, kart numarası dahil logluyor.') },
          { from: 'api', to: 'logs', label: T('"Payment failed for user 42 …"', '"Payment failed for user 42 …"'), tone: 'bad', note: T('The failure is written as a sentence, with the numbers baked into the text.', 'Hata, sayıları metnin içine gömülü bir cümle olarak yazılıyor.') },
          { from: 'dev', to: 'logs', label: T('search: failed after 3 attempts?', 'ara: 3 denemeden sonra başarısız?'), note: T('Later, a developer needs every payment that failed after 3 attempts.', 'Daha sonra bir geliştiricinin 3 denemeden sonra başarısız olan bütün ödemelere ihtiyacı var.') },
          { from: 'logs', to: 'dev', label: T('text guessing, missed lines', 'metin tahmini, kaçan satırlar'), tone: 'bad', note: T('All they can do is search for pieces of text. Lines worded slightly differently are missed.', 'Yapabildikleri tek şey metin parçaları aramak. Biraz farklı yazılmış satırlar kaçıyor.') },
        ],
        result: { tone: 'crash', text: T('Result: slow, unreliable searches, and customers\' card numbers sitting in the logs.', 'Sonuç: yavaş ve güvenilmez aramalar, log\'larda duran müşteri kart numaraları.') },
      },
      fixed: {
        steps: [
          { from: 'api', to: 'logs', label: T('JSON, secrets "[Redacted]"', 'JSON, gizli alanlar "[Redacted]"'), tone: 'good', state: { logs: { text: T('no secrets', 'gizli bilgi yok'), tone: 'good' } }, note: T('Every line is JSON. Sensitive fields like the card number are replaced with "[Redacted]" before they are written.', 'Her satır JSON. Kart numarası gibi hassas alanlar yazılmadan önce "[Redacted]" ile değiştiriliyor.') },
          { from: 'api', to: 'logs', label: T('msg + userId, orderId, attempts', 'msg + userId, orderId, attempts'), tone: 'good', note: T('The failure has a fixed message and separate fields: user, order, attempts, plus the request id and the error with its stack.', 'Hatanın sabit bir mesajı ve ayrı alanları var: kullanıcı, sipariş, deneme sayısı; artı request id ve stack\'iyle birlikte hata.') },
          { from: 'dev', to: 'logs', label: T('msg = "payment failed" AND attempts >= 3', 'msg = "payment failed" AND attempts >= 3'), note: T('The developer filters by fields, like a database query.', 'Geliştirici, bir veritabanı sorgusu gibi alanlara göre filtreliyor.') },
          { from: 'logs', to: 'dev', label: T('exact results', 'tam sonuçlar'), tone: 'good', note: T('Every matching failure comes back, and nothing else.', 'Eşleşen her hata geliyor, başka hiçbir şey gelmiyor.') },
        ],
        result: { tone: 'good', text: T('Result: precise searches in seconds, and nothing secret in the logs.', 'Sonuç: saniyeler içinde kesin aramalar ve log\'larda hiçbir gizli bilgi yok.') },
      },
    },

    'request-id': {
      title: T('A customer reports a failed checkout', 'Bir müşteri başarısız bir ödeme bildiriyor'),
      actors: [
        { id: 'user', label: T('Customer', 'Müşteri') },
        { id: 'api', label: T('Our API', 'Bizim API') },
        { id: 'pay', label: T('Payment service', 'Ödeme servisi') },
        { id: 'logs', label: T('Log store', 'Log deposu') },
      ],
      broken: {
        steps: [
          { from: 'user', to: 'api', label: 'POST /checkout', note: T('The customer pays. At the same minute, thousands of other requests are being handled.', 'Müşteri ödeme yapıyor. Aynı dakikada binlerce başka istek de işleniyor.') },
          { from: 'api', to: 'pay', label: 'charge', note: T('Our API calls the payment service. Nothing connects this call to the customer\'s request.', 'Bizim API ödeme servisini çağırıyor. Bu çağrıyı müşterinin isteğine bağlayan hiçbir şey yok.') },
          { from: 'pay', to: 'api', label: '502', tone: 'bad', note: T('The payment service fails.', 'Ödeme servisi başarısız oluyor.') },
          { from: 'api', to: 'user', label: T('"Something went wrong"', '"Bir şeyler ters gitti"'), tone: 'bad', note: T('The customer sees a generic error, with nothing to quote to support.', 'Müşteri genel bir hata görüyor; desteğe söyleyebileceği hiçbir şey yok.') },
          { from: 'user', to: 'logs', label: T('"it failed around 14:02"', '"14:02 civarı çalışmadı"'), tone: 'bad', note: T('Support searches the logs by time: 12,000 lines from 3 services, impossible to tell which belong to this customer.', 'Destek log\'ları saate göre arıyor: 3 servisten 12.000 satır; hangisinin bu müşteriye ait olduğunu anlamak imkânsız.') },
        ],
        result: { tone: 'crash', text: T('Result: hours of guessing, and maybe never finding the cause.', 'Sonuç: saatlerce tahmin ve belki de sebebi hiç bulamamak.') },
      },
      fixed: {
        steps: [
          { from: 'user', to: 'api', label: 'POST /checkout', state: { api: T('id a1b2c3', 'id a1b2c3') }, note: T('The request arrives and immediately gets a unique id: a1b2c3. Every log line our API writes for it includes this id.', 'İstek geliyor ve hemen benzersiz bir kimlik alıyor: a1b2c3. Bizim API\'nin bu istek için yazdığı her log satırı bu kimliği içeriyor.') },
          { from: 'api', to: 'pay', label: 'charge · x-request-id: a1b2c3', state: { pay: T('id a1b2c3', 'id a1b2c3') }, note: T('The id is passed on in a header. The payment service writes the same id in its own logs.', 'Kimlik bir header ile aktarılıyor. Ödeme servisi de kendi log\'larına aynı kimliği yazıyor.') },
          { from: 'pay', to: 'api', label: '502', tone: 'bad', note: T('The payment service fails.', 'Ödeme servisi başarısız oluyor.') },
          { from: 'api', to: 'user', label: T('"Error code: a1b2c3"', '"Hata kodu: a1b2c3"'), tone: 'good', note: T('The error screen shows the id as an error code.', 'Hata ekranı kimliği bir hata kodu olarak gösteriyor.') },
          { from: 'user', to: 'logs', label: 'requestId = "a1b2c3"', tone: 'good', note: T('Support searches for that one id and gets 9 lines from both services, in order: the 502 came from the payment service after 3 attempts.', 'Destek bu tek kimliği arıyor ve iki servisten 9 satırı sırasıyla alıyor: 502, ödeme servisinden 3 denemeden sonra gelmiş.') },
        ],
        result: { tone: 'good', text: T('Result: the cause is found in minutes, across every service the request touched.', 'Sonuç: sebep, isteğin dokunduğu bütün servislerde dakikalar içinde bulunuyor.') },
      },
    },

    percentiles: {
      type: 'chart',
      title: T('Checkout response time over one hour', 'Bir saat boyunca ödeme cevap süresi'),
      xMax: 60, xUnit: 'min', yMax: 10000, yUnit: 'ms',
      xLabel: T('minutes', 'dakika'),
      limit: { y: 1000, label: T('target: under 1 s', 'hedef: 1 sn altı') },
      broken: {
        intro: T('This chart shows the AVERAGE response time, the number most dashboards show by default.', 'Bu grafik ORTALAMA cevap süresini gösteriyor; çoğu panelin varsayılan olarak gösterdiği sayı.'),
        start: [0, 140],
        steps: [
          { to: [[20, 150], [30, 145]], tone: 'plain', label: T('~150 ms', '~150 ms'), note: T('The average sits calmly around 150 ms, far below the target.', 'Ortalama hedefin çok altında, sakin bir şekilde 150 ms civarında duruyor.') },
          { to: [[45, 155], [60, 150]], tone: 'bad', label: T('"all fine"', '"her şey yolunda"'), note: T('From minute 30, 1 in 100 requests starts taking 10 seconds. The average barely moves, so nobody looks.', '30. dakikadan itibaren her 100 istekten biri 10 saniye sürmeye başlıyor. Ortalama neredeyse kıpırdamıyor, bu yüzden kimse bakmıyor.') },
        ],
        result: { tone: 'crash', text: T('Result: according to the average, nothing happened at all.', 'Sonuç: ortalamaya göre hiçbir şey olmadı.') },
      },
      fixed: {
        intro: T('Same requests, same hour, but this chart shows p99: the time that 99% of requests stay under.', 'Aynı istekler, aynı saat, ama bu grafik p99\'u gösteriyor: isteklerin %99\'unun altında kaldığı süre.'),
        start: [0, 300],
        steps: [
          { to: [[20, 320], [30, 310]], tone: 'plain', label: T('~300 ms', '~300 ms'), note: T('Before minute 30, even the slowest 1% finish in about 300 ms.', '30. dakikadan önce en yavaş %1 bile yaklaşık 300 ms\'de bitiyor.') },
          { to: [[32, 9800], [45, 9700], [60, 9900]], tone: 'crash', label: T('p99 ≈ 10 s', 'p99 ≈ 10 sn'), note: T('From minute 30 the p99 jumps to about 10 seconds and crosses the target line. The problem is impossible to miss, and an alert can fire.', '30. dakikadan itibaren p99 yaklaşık 10 saniyeye fırlıyor ve hedef çizgisini geçiyor. Sorunu kaçırmak imkânsız ve bir alarm çalabilir.') },
        ],
        result: { tone: 'good', text: T('Result: p99 shows the slow tail the average was hiding, at the minute it starts.', 'Sonuç: p99, ortalamanın sakladığı yavaş kuyruğu başladığı dakikada gösteriyor.') },
      },
    },

    tracing: {
      type: 'timeline',
      title: T('Checkout takes 1 second: where does the time go?', 'Ödeme 1 saniye sürüyor: zaman nereye gidiyor?'),
      end: 1100,
      ticks: [0, 250, 500, 750, 1000],
      broken: {
        lanes: [
          { id: 'req', label: 'GET /checkout' },
          { id: 'q', label: T('?', '?') },
        ],
        steps: [
          { lane: 'req', start: 0, end: 1020, label: T('1,020 ms', '1.020 ms'), tone: 'bad', note: T('All we know is the total: the request took about 1 second.', 'Bildiğimiz tek şey toplam süre: istek yaklaşık 1 saniye sürdü.') },
          { lane: 'q', start: 0, end: 1020, label: T('database? rates? payments?', 'veritabanı mı? kur mu? ödeme mi?'), tone: 'bad', wait: true, marker: { at: 1020, label: T('no idea where', 'nerede olduğu belli değil'), tone: 'crash' }, note: T('Which of the three dependencies is slow? Without traces, every team guesses, and every team says "not us".', 'Üç bağımlılıktan hangisi yavaş? Trace olmadan her ekip tahmin yürütüyor ve her ekip "biz değiliz" diyor.') },
        ],
        result: { tone: 'crash', text: T('Result: a number without a location.', 'Sonuç: yeri belli olmayan bir sayı.') },
      },
      fixed: {
        lanes: [
          { id: 'req', label: 'GET /checkout' },
          { id: 'cart', label: 'SELECT cart' },
          { id: 'rates', label: 'rates-service' },
          { id: 'pay', label: 'payment-service' },
          { id: 'ins', label: T('  └ INSERT payment', '  └ INSERT payment') },
        ],
        steps: [
          { lane: 'req', start: 0, end: 1020, label: T('1,020 ms in total', 'toplam 1.020 ms'), tone: 'plain', note: T('The trace shows the whole request as one bar, the "trace".', 'Trace, isteğin tamamını tek bir çubuk olarak gösteriyor.') },
          { lane: 'cart', start: 10, end: 50, label: '40 ms', tone: 'good', note: T('Under it, each step is a "span" with its own duration. Reading the cart: 40 ms.', 'Altında her adım kendi süresiyle bir "span". Sepeti okumak: 40 ms.') },
          { lane: 'rates', start: 50, end: 170, label: '120 ms', tone: 'good', note: T('The rates service: 120 ms. Fine.', 'Kur servisi: 120 ms. Sorun yok.') },
          { lane: 'pay', start: 170, end: 1020, label: '850 ms', tone: 'bad', note: T('The payment service takes 850 ms: most of the time is here.', 'Ödeme servisi 850 ms sürüyor: zamanın çoğu burada.') },
          { lane: 'ins', start: 190, end: 220, label: '30 ms', tone: 'good', marker: { at: 1020, label: T('look inside payment-service', 'payment-service\'in içine bak'), tone: 'bad' }, note: T('Its own database insert is only 30 ms, so the slowness is in the payment service\'s code or something else it calls. You know exactly where to look next.', 'Kendi veritabanı kaydı sadece 30 ms, yani yavaşlık ödeme servisinin kodunda ya da çağırdığı başka bir yerde. Sonra nereye bakacağını tam olarak biliyorsun.') },
        ],
        result: { tone: 'good', text: T('Result: one look at the trace shows where the time goes.', 'Sonuç: trace\'e bir bakış zamanın nereye gittiğini gösteriyor.') },
      },
    },

    alerts: {
      type: 'timeline',
      title: T('One night: what pages the on-call engineer?', 'Bir gece: nöbetçiyi ne uyandırıyor?'),
      end: 24,
      unit: 'h',
      ticks: [0, 6, 12, 18, 24],
      lanes: [
        { id: 'cpu', label: 'CPU > 80%' },
        { id: 'err', label: T('Error rate > 2%', 'Hata oranı > %2') },
        { id: 'pager', label: T('Phone rings', 'Telefon çalıyor') },
      ],
      broken: {
        steps: [
          { lane: 'cpu', start: 2, end: 3, label: '', tone: 'plain', note: T('At 2 a.m. a nightly batch job raises CPU to 85%. Users don\'t notice anything.', 'Gece 2\'de bir batch işi CPU\'yu %85\'e çıkarıyor. Kullanıcılar hiçbir şey fark etmiyor.') },
          { lane: 'pager', start: 2, end: 2.3, label: '', tone: 'bad', note: T('The alert is on CPU, so the on-call engineer is woken up for nothing.', 'Alarm CPU\'ya kurulu, bu yüzden nöbetçi boşuna uyandırılıyor.') },
          { blocks: [{ lane: 'cpu', start: 4, end: 4.5, label: '', tone: 'plain' }, { lane: 'pager', start: 4, end: 4.3, label: '', tone: 'bad' }], note: T('It happens again at 4 a.m. After a few weeks of this, the team starts ignoring CPU alerts.', 'Gece 4\'te yine oluyor. Birkaç hafta böyle geçince ekip CPU alarmlarını görmezden gelmeye başlıyor.') },
          { lane: 'err', start: 14, end: 17, label: T('5% of checkouts fail', 'ödemelerin %5\'i başarısız'), tone: 'crash', marker: { at: 17, label: T('noticed from complaints', 'şikâyetlerden fark edildi'), tone: 'crash' }, note: T('In the afternoon 5% of checkouts start failing, but CPU is normal, so no alert fires. The team learns about it 3 hours later, from customer complaints.', 'Öğleden sonra ödemelerin %5\'i başarısız olmaya başlıyor ama CPU normal, bu yüzden alarm çalmıyor. Ekip bunu 3 saat sonra müşteri şikâyetlerinden öğreniyor.') },
        ],
        result: { tone: 'crash', text: T('Result: woken up twice for nothing, and silent during a real outage.', 'Sonuç: iki kez boşuna uyanıldı ve gerçek bir kesinti sırasında alarm sessiz kaldı.') },
      },
      fixed: {
        steps: [
          { lane: 'cpu', start: 2, end: 3, label: '', tone: 'plain', note: T('The same CPU spike at 2 a.m. CPU is now only shown on a dashboard and creates a ticket for working hours, if it keeps happening.', 'Gece 2\'de aynı CPU yükselişi. CPU artık sadece panelde gösteriliyor; sürekli tekrarlarsa mesai saati için bir bilet oluşturuyor.') },
          { lane: 'cpu', start: 4, end: 4.5, label: '', tone: 'plain', note: T('Again at 4 a.m. Nobody is woken up, because users aren\'t affected.', 'Gece 4\'te yine. Kimse uyandırılmıyor, çünkü kullanıcılar etkilenmiyor.') },
          { lane: 'err', start: 14, end: 14.5, label: T('5% of checkouts fail', 'ödemelerin %5\'i başarısız'), tone: 'crash', note: T('At 14:00 the error rate jumps to 5%: something users feel.', '14:00\'te hata oranı %5\'e çıkıyor: kullanıcıların hissettiği bir şey.') },
          { lane: 'pager', start: 14.1, end: 14.4, label: T('symptom alert + runbook', 'belirti alarmı + runbook'), tone: 'good', marker: { at: 14.5, label: T('fixed within 30 min', '30 dk içinde düzeltildi'), tone: 'good' }, note: T('The alert is on the symptom (error rate), so it fires within minutes, with a short note on what to check first. The problem is fixed in half an hour.', 'Alarm belirtiye (hata oranına) kurulu, bu yüzden dakikalar içinde ve önce neye bakılacağını söyleyen kısa bir notla çalıyor. Sorun yarım saatte çözülüyor.') },
        ],
        result: { tone: 'good', text: T('Result: a quiet night, and a fast reaction when users are actually affected.', 'Sonuç: sakin bir gece ve kullanıcılar gerçekten etkilendiğinde hızlı bir tepki.') },
      },
    },
  };
})();
