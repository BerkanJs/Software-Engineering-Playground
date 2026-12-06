/* Case 12 flows (rendered by assets/flow.js). Texts { en, tr }. Numbers are illustrative. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['12'] = {
    'load-shedding': {
      type: 'chart',
      title: T('p99 latency of accepted requests as load rises (capacity ~1,000 req/s)', 'Yük arttıkça kabul edilen isteklerin p99 gecikmesi (kapasite ~1.000 istek/sn)'),
      xMax: 2000, xUnit: 'req/s', yMax: 6000, yUnit: 'ms',
      xLabel: T('offered load (requests per second)', 'gelen yük (saniyede istek)'),
      limit: { y: 3000, label: T('client timeout 3 s', 'client timeout 3 sn') },
      broken: {
        start: [0, 60],
        steps: [
          { to: [[500, 70], [800, 140]], tone: 'plain', note: T('Below capacity everything is fine; latency barely moves.', 'Kapasitenin altında her şey yolunda; gecikme neredeyse kıpırdamıyor.') },
          { to: [[950, 450], [1050, 1500]], tone: 'bad', label: T('the knee', 'diz noktası'), note: T('Near capacity the queue starts to grow and latency bends upward.', 'Kapasiteye yakın kuyruk büyümeye başlıyor ve gecikme yukarı kıvrılıyor.') },
          { to: [[1200, 4500], [1400, 6000]], tone: 'crash', label: T('everyone times out', 'herkes timeout alıyor'), note: T('Everything is accepted and queued: answers arrive after the client gave up.', 'Her şey kabul edilip sıraya giriyor: cevaplar client vazgeçtikten sonra geliyor.') },
        ],
        result: { tone: 'crash', text: T('Just 20% over capacity and no request is answered in time.', 'Kapasitenin sadece %20 üstünde ve hiçbir istek zamanında cevaplanmıyor.') },
      },
      fixed: {
        start: [0, 60],
        steps: [
          { to: [[500, 70], [800, 140]], tone: 'plain', note: T('Below capacity both versions behave the same: latency barely moves.', 'Kapasitenin altında iki sürüm de aynı davranıyor: gecikme neredeyse kıpırdamıyor.') },
          { to: [[950, 200], [1000, 220]], tone: 'good', note: T('The in-flight limit sits just below the knee found in the load test.', 'Eşzamanlı istek sınırı yük testinde bulunan dizin hemen altında.') },
          { to: [[1500, 230], [2000, 240]], tone: 'good', label: T('extra requests: 503 in ~1 ms', 'fazla istekler: ~1 ms\'de 503'), note: T('Accepted requests stay fast; the rest are told to come back later.', 'Kabul edilen istekler hızlı kalıyor; geri kalanlara sonra gelmeleri söyleniyor.') },
        ],
        result: { tone: 'good', text: T('Even at twice the capacity, ~1,000 requests per second are answered in time.', 'Kapasitenin 2 katında bile saniyede ~1.000 istek zamanında cevaplanıyor.') },
      },
    },

    'queue-leveling': {
      type: 'timeline',
      title: T('50 exports requested at 9:00 (45 s each)', '9:00\'da istenen 50 export (her biri 45 sn)'),
      end: 60000,
      ticks: [0, 15000, 30000, 45000, 60000],
      broken: {
        lanes: [
          { id: 'req', label: T('50 HTTP requests', '50 HTTP isteği') },
          { id: 'api', label: T('API CPU', 'API CPU') },
          { id: 'other', label: T('Other endpoints', 'Diğer endpoint\'ler') },
        ],
        steps: [
          { lane: 'api', start: 0, end: 47000, label: T('50 exports at once: CPU 100%', 'aynı anda 50 export: CPU %100'), tone: 'crash', note: T('All 50 builds run inside the API process.', '50 export\'un hepsi API process\'inin içinde çalışıyor.') },
          { lane: 'other', start: 0, end: 47000, label: T('p95 2.9 s for everyone', 'herkes için p95 2.9 sn'), tone: 'bad', wait: true, note: T('Every other page of the site slows down too, because the CPU is busy with exports.', 'CPU export\'larla meşgul olduğu için sitenin diğer bütün sayfaları da yavaşlıyor.') },
          { lane: 'req', start: 0, end: 30000, label: T('spinner…', 'spinner…'), tone: 'bad', wait: true, marker: { at: 30000, label: T('LB: all 50 get 504', 'LB: 50\'si de 504 alıyor'), tone: 'crash' }, note: T('The 50 users stare at a spinner. At 30 s the load balancer gives up and they all get a 504 error.', '50 kullanıcı bir spinner\'a bakıyor. 30. saniyede load balancer vazgeçiyor ve hepsi 504 hatası alıyor.') },
          { lane: 'api', start: 47000, end: 48000, label: '', tone: 'crash', marker: { at: 47000, label: T('files done, nobody waiting', 'dosyalar hazır, bekleyen yok'), tone: 'bad', row: 1 }, note: T('The exports finish at 47 s, but nobody is waiting for them any more.', 'Export\'lar 47. saniyede bitiyor ama artık onları bekleyen kimse yok.') },
        ],
        result: { tone: 'crash', text: T('Every user got a 504, and the rest of the API was slow for 47 seconds.', 'Her kullanıcı 504 aldı ve API\'nin geri kalanı 47 saniye boyunca yavaştı.') },
      },
      fixed: {
        lanes: [
          { id: 'req', label: T('50 HTTP requests', '50 HTTP isteği') },
          { id: 'queue', label: T('Queue (max 1,000)', 'Kuyruk (en fazla 1.000)') },
          { id: 'w1', label: T('Worker 1', 'Worker 1') },
          { id: 'w2', label: T('Worker 2', 'Worker 2') },
          { id: 'other', label: T('Other endpoints', 'Diğer endpoint\'ler') },
        ],
        steps: [
          { lane: 'req', start: 0, end: 400, label: '', tone: 'good', marker: { at: 400, label: T('all 50 get 202 in ms', '50\'si de ms\'de 202 alıyor'), tone: 'good' }, note: T('Each request only writes a job and returns 202 + a job id.', 'Her istek sadece bir job yazıp 202 + iş numarası dönüyor.') },
          { lane: 'queue', start: 400, end: 60000, label: T('48 waiting → 46 → …', '48 bekliyor → 46 → …'), tone: 'plain', wait: true, note: T('The jobs wait in the queue for their turn. The queue shrinks as workers finish jobs.', 'İşler kuyrukta sıralarını bekliyor. Worker\'lar işleri bitirdikçe kuyruk kısalıyor.') },
          { blocks: [{ lane: 'w1', start: 400, end: 45400, label: T('export 1', 'export 1'), tone: 'plain' }, { lane: 'w2', start: 400, end: 45400, label: T('export 2', 'export 2'), tone: 'plain' }, { lane: 'w1', start: 45400, end: 60000, label: T('export 3 …', 'export 3 …'), tone: 'plain' }, { lane: 'w2', start: 45400, end: 60000, label: T('export 4 …', 'export 4 …'), tone: 'plain' }], note: T('Two workers at a fixed pace; links are emailed as jobs finish.', 'İki worker sabit hızda; iş bittikçe linkler e-postayla gidiyor.') },
          { lane: 'other', start: 0, end: 60000, label: T('p95 85 ms, unchanged', 'p95 85 ms, değişmedi'), tone: 'good', note: T('The rest of the site isn\'t affected: the API isn\'t doing the exports, the workers are.', 'Sitenin geri kalanı etkilenmiyor: export\'ları API değil, worker\'lar yapıyor.') },
        ],
        result: { tone: 'good', text: T('Exports take longer in total, but every click is answered and the API stays fast.', 'Export\'lar toplamda daha uzun sürüyor ama her tıklama cevaplanıyor ve API hızlı kalıyor.') },
      },
    },

    'graceful-shutdown': {
      type: 'timeline',
      title: T('A rolling deploy sends SIGTERM while 40 requests are in progress', '40 istek işlenirken rolling deploy SIGTERM gönderiyor'),
      end: 10000,
      lanes: [
        { id: 'ready', label: T('Readiness', 'Readiness') },
        { id: 'lb', label: T('LB traffic', 'LB trafiği') },
        { id: 'inflight', label: T('40 in-flight', 'Eldeki 40 istek') },
        { id: 'job', label: T('Export job', 'Export job\'ı') },
        { id: 'proc', label: T('Process', 'Process') },
      ],
      broken: {
        steps: [
          { marker: { at: 0, label: 'SIGTERM', tone: 'bad' }, blocks: [{ lane: 'ready', start: 0, end: 10000, label: T('still "ready"', 'hâlâ "hazır"'), tone: 'bad' }], note: T('No handler: Node\'s default on SIGTERM is to exit right away.', 'Handler yok: Node\'un SIGTERM\'deki varsayılanı hemen çıkmak.') },
          { blocks: [{ lane: 'inflight', start: 0, end: 50, label: T('40 requests cut off → 502', '40 istek kesildi → 502'), tone: 'crash' }, { lane: 'job', start: 0, end: 50, label: T('dies half-way', 'yarıda ölüyor'), tone: 'crash' }, { lane: 'proc', start: 0, end: 50, label: T('exit', 'çıkış'), tone: 'crash' }], note: T('The 40 requests in progress are cut off and get a 502 error; the export job dies half-way; the process exits within milliseconds.', 'İşlenmekte olan 40 istek kesiliyor ve 502 hatası alıyor; export job\'ı yarıda ölüyor; process milisaniyeler içinde çıkıyor.') },
          { lane: 'lb', start: 0, end: 3000, label: T('still sending → connection refused', 'hâlâ gönderiyor → bağlantı reddedildi'), tone: 'crash', note: T('The load balancer hasn\'t noticed yet and keeps routing requests to a dead pod.', 'Load balancer henüz fark etmedi ve istekleri ölü bir pod\'a yönlendirmeye devam ediyor.') },
        ],
        result: { tone: 'crash', text: T('Every deploy: dozens of 502s and a job to redo.', 'Her deploy: onlarca 502 ve yeniden yapılacak bir job.') },
      },
      fixed: {
        steps: [
          { marker: { at: 0, label: 'SIGTERM', tone: 'plain' }, blocks: [{ lane: 'ready', start: 0, end: 10000, label: T('503: not ready', '503: hazır değil'), tone: 'good' }], note: T('First, readiness says "no more traffic for me".', 'Önce readiness "bana artık trafik yok" diyor.') },
          { lane: 'lb', start: 0, end: 5000, label: T('draining, then stops', 'boşalıyor, sonra duruyor'), tone: 'plain', wait: true, note: T('Seeing "not ready", the load balancer stops sending new requests to this pod within a few seconds.', '"Hazır değil" yanıtını gören load balancer birkaç saniye içinde bu pod\'a yeni istek göndermeyi bırakıyor.') },
          { blocks: [{ lane: 'inflight', start: 0, end: 2500, label: T('all 40 finish', '40\'ın hepsi bitiyor'), tone: 'good' }, { lane: 'job', start: 0, end: 6500, label: T('current job completes', 'mevcut job tamamlanıyor'), tone: 'good' }], note: T('server.close() after the wait; the worker finishes its job and takes no new one.', 'Beklemeden sonra server.close(); worker job\'ını bitirip yenisini almıyor.') },
          { lane: 'proc', start: 6500, end: 7800, label: T('close DB, Redis', 'DB, Redis kapat'), tone: 'good', marker: { at: 7800, label: T('exit 0 at 7.8 s (grace 30 s)', '7.8 sn\'de exit 0 (grace 30 sn)'), tone: 'good' }, note: T('Only after all work is done are the database and Redis connections closed, and the process exits: at 7.8 s, well within the 30-second limit.', 'Bütün işler bittikten sonra veritabanı ve Redis bağlantıları kapatılıyor ve process çıkıyor: 7.8. saniyede, 30 saniyelik sınırın çok içinde.') },
        ],
        result: { tone: 'good', text: T('Zero errors per deploy: traffic first, work second, exit last.', 'Deploy başına sıfır hata: önce trafik, sonra iş, en son çıkış.') },
      },
    },

    'health-checks': {
      title: T('The database is slow for 10 seconds', 'Veritabanı 10 saniye yavaş'),
      actors: [
        { id: 'k8s', label: 'Kubernetes' },
        { id: 'pods', label: T('6 API pods', '6 API pod\'u'), state: T('serving', 'hizmet veriyor') },
        { id: 'db', label: T('Database', 'Veritabanı'), state: { text: T('slow (10 s)', 'yavaş (10 sn)'), tone: 'bad' } },
      ],
      broken: {
        steps: [
          { from: 'k8s', to: 'pods', n: 6, label: T('liveness: /health', 'liveness: /health'), note: T('Kubernetes asks every pod "are you alive?" (the liveness probe) at /health.', 'Kubernetes her pod\'a /health adresinden "yaşıyor musun?" diye soruyor (liveness probe).') },
          { from: 'pods', to: 'db', n: 6, label: 'SELECT 1', tone: 'bad', note: T('To answer, each pod pings the database, which is slow right now.', 'Cevap vermek için her pod şu an yavaş olan veritabanına soruyor.') },
          { from: 'pods', to: 'k8s', n: 6, label: T('503 (db timeout)', '503 (db timeout)'), tone: 'crash', note: T('The liveness probe checks the database, so the database\'s problem looks like a dead process.', 'Liveness probe veritabanını kontrol ediyor, bu yüzden veritabanının sorunu ölü bir process gibi görünüyor.') },
          { from: 'k8s', to: 'pods', label: T('restart all 6', '6\'sını da yeniden başlat'), tone: 'crash', state: { pods: { text: T('restarting', 'yeniden başlıyor'), tone: 'crash' } }, note: T('Kubernetes concludes all 6 pods are dead and restarts all of them at once.', 'Kubernetes 6 pod\'un hepsinin öldüğüne karar veriyor ve hepsini aynı anda yeniden başlatıyor.') },
          { from: 'pods', to: 'db', n: 90, label: T('reconnect storm', 'yeniden bağlanma fırtınası'), tone: 'crash', state: { db: { text: T('too many connections', 'çok fazla bağlantı'), tone: 'crash' } }, note: T('All the restarting pods try to connect to the database at the same moment, making it even slower.', 'Yeniden başlayan bütün pod\'lar aynı anda veritabanına bağlanmaya çalışıyor ve onu daha da yavaşlatıyor.') },
        ],
        result: { tone: 'crash', text: T('A 10-second blip became minutes of full outage.', '10 saniyelik bir aksaklık dakikalarca süren tam bir kesintiye dönüştü.') },
      },
      fixed: {
        steps: [
          { from: 'k8s', to: 'pods', n: 6, label: T('liveness: /health/live', 'liveness: /health/live'), note: T('Kubernetes asks "are you alive?" at /health/live.', 'Kubernetes /health/live adresinden "yaşıyor musun?" diye soruyor.') },
          { from: 'pods', to: 'k8s', n: 6, label: T('200 (no dependencies)', '200 (bağımlılık yok)'), tone: 'good', note: T('Liveness only asks whether the process answers.', 'Liveness sadece process\'in cevap verip vermediğini soruyor.') },
          { from: 'k8s', to: 'pods', n: 6, label: T('readiness: /health/ready', 'readiness: /health/ready'), note: T('Kubernetes also asks "can you take traffic right now?" (the readiness probe) at /health/ready.', 'Kubernetes ayrıca /health/ready adresinden "şu an trafik alabilir misin?" diye soruyor (readiness probe).') },
          { from: 'pods', to: 'k8s', n: 6, label: T('503 → out of the LB', '503 → LB\'den çık'), tone: 'bad', state: { pods: T('not ready, still running', 'hazır değil, çalışıyor') }, note: T('The pods say "not right now" because the database is slow. They are taken off the load balancer, but not restarted.', 'Pod\'lar veritabanı yavaş olduğu için "şu an değil" diyor. Load balancer\'dan çıkarılıyorlar ama yeniden başlatılmıyorlar.') },
          { from: 'db', to: 'db', label: T('recovers after 10 s', '10 sn sonra toparlanıyor'), tone: 'good', state: { db: { text: T('healthy', 'sağlıklı'), tone: 'good' } }, note: T('After 10 seconds the database recovers.', '10 saniye sonra veritabanı toparlanıyor.') },
          { from: 'pods', to: 'k8s', n: 6, label: T('ready → back in the LB', 'hazır → LB\'ye geri'), tone: 'good', state: { pods: { text: T('serving · 0 restarts', 'hizmet veriyor · 0 restart'), tone: 'good' } }, note: T('The pods say "ready" again and go back into the load balancer. Nothing was restarted.', 'Pod\'lar tekrar "hazırım" diyor ve load balancer\'a geri dönüyor. Hiçbir şey yeniden başlatılmadı.') },
        ],
        result: { tone: 'good', text: T('Traffic paused for ~10 s and resumed on its own; nothing was restarted.', 'Trafik ~10 sn durdu ve kendiliğinden devam etti; hiçbir şey yeniden başlatılmadı.') },
      },
    },

    'big-o': {
      type: 'chart',
      title: T('CPU time per request as the data grows (orders = users = n)', 'Veri büyüdükçe istek başına CPU süresi (sipariş = kullanıcı = n)'),
      xMax: 40, xUnit: 'k', yMax: 2500, yUnit: 'ms',
      xLabel: T('n (thousands of rows)', 'n (bin satır)'),
      limit: { y: 1000, label: T('1 s: the event loop is blocked for everyone', '1 sn: event loop herkes için bloklu') },
      broken: {
        steps: [
          { to: [[1, 2], [5, 40], [10, 150]], tone: 'bad', label: T('10k: ~150 ms', '10k: ~150 ms'), note: T('Nested find: the work grows with n × n. At 100 rows nobody notices.', 'İç içe find: iş n × n ile büyüyor. 100 satırda kimse fark etmiyor.') },
          { to: [[20, 600]], tone: 'bad', label: T('double the data, 4 times the time', 'veri 2 katı, süre 4 katı'), note: T('With twice as many rows, the time is four times longer.', 'Satır sayısı iki katına çıkınca süre dört katına çıkıyor.') },
          { to: [[30, 1350], [40, 2400]], tone: 'crash', label: T('40k: ~2.4 s', '40k: ~2.4 sn'), note: T('Every doubling of the data quadruples the time.', 'Veri her ikiye katlandığında süre dört katına çıkıyor.') },
        ],
        result: { tone: 'crash', text: T('Fine in development, a blocked server in production.', 'Geliştirmede sorunsuz, production\'da bloklanmış bir sunucu.') },
      },
      fixed: {
        steps: [
          { to: [[1, 1], [10, 3], [20, 5]], tone: 'good', label: T('Map: grows with n + n', 'Map: n + n ile büyüyor'), note: T('Build the Map once, then each lookup is O(1).', 'Map\'i bir kez kur, sonra her arama O(1).') },
          { to: [[40, 10]], tone: 'good', label: T('40k: ~10 ms', '40k: ~10 ms'), note: T('Even at 40,000 rows the work takes about 10 ms.', '40.000 satırda bile iş yaklaşık 10 ms sürüyor.') },
        ],
        result: { tone: 'good', text: T('Doubling the data doubles the time: from a few ms to a few more.', 'Verinin ikiye katlanması süreyi ikiye katlıyor: birkaç ms\'den birkaç ms daha.') },
      },
    },
  };
})();
