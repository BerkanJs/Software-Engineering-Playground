/* Case 06 flows (rendered by assets/flow.js). Texts { en, tr }. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['06'] = {
    backpressure: {
      title: T('A fast disk, a slow client', 'Hızlı disk, yavaş client'),
      actors: [
        { id: 'disk', label: T('Disk (500 MB/s)', 'Disk (500 MB/s)') },
        { id: 'server', label: T('Server', 'Sunucu'), state: T('buffer: 0', 'buffer: 0') },
        { id: 'client', label: T('Client (1 MB/s)', 'Client (1 MB/s)') },
      ],
      broken: {
        steps: [
          { from: 'disk', to: 'server', label: T('chunk', 'parça'), note: T('The server reads the first piece of a large file from the disk.', 'Sunucu büyük bir dosyanın ilk parçasını diskten okuyor.') },
          { from: 'server', to: 'client', label: T('write() → false', 'write() → false'), tone: 'bad', note: T('false means "stop, I\'m full". The loop ignores it.', 'false "dur, doldum" demek. Döngü bunu yok sayıyor.') },
          { from: 'disk', to: 'server', n: 100, label: T('keep reading', 'okumaya devam'), tone: 'bad', state: { server: { text: T('buffer: 12 MB', 'buffer: 12 MB'), tone: 'bad' } }, note: T('The loop keeps reading pieces from the fast disk, and they pile up in memory: 12 MB already.', 'Döngü hızlı diskten parça okumaya devam ediyor ve parçalar bellekte birikiyor: şimdiden 12 MB.') },
          { from: 'disk', to: 'server', n: 100, label: T('keep reading', 'okumaya devam'), tone: 'crash', state: { server: { text: T('buffer: 25 MB', 'buffer: 25 MB'), tone: 'crash' } }, note: T('And more: soon the whole 25 MB file is sitting in memory, waiting to be sent.', 'Ve daha fazlası: kısa sürede 25 MB\'lık dosyanın tamamı gönderilmeyi bekleyerek bellekte duruyor.') },
          { from: 'server', to: 'client', label: T('…still 1 MB/s', '…hâlâ 1 MB/s'), note: T('Meanwhile the client still downloads at only 1 MB/s. With ten slow clients, ten whole files are in memory.', 'Bu sırada client hâlâ saniyede sadece 1 MB indiriyor. On yavaş client olsa bellekte on dosyanın tamamı olur.') },
        ],
        result: { tone: 'crash', text: T('The whole file waits in memory. Ten slow clients, ten files.', 'Dosyanın tamamı bellekte bekliyor. On yavaş client, on dosya.') },
      },
      fixed: {
        steps: [
          { from: 'disk', to: 'server', label: T('chunk', 'parça'), note: T('The server reads the first piece from the disk.', 'Sunucu ilk parçayı diskten okuyor.') },
          { from: 'server', to: 'client', label: T('write() → false', 'write() → false'), tone: 'bad', note: T('It sends the piece; write() returns false, meaning "my buffer is full, wait".', 'Parçayı gönderiyor; write() false dönüyor, yani "tamponum dolu, bekle".') },
          { from: 'server', to: 'server', label: T('pause reading', 'okumayı durdur'), tone: 'good', note: T('pipeline() handles this for you: the producer waits for the consumer.', 'pipeline() bunu senin yerine yapıyor: üretici tüketiciyi bekliyor.') },
          { from: 'client', to: 'server', label: "'drain'", tone: 'good', note: T('When the client has caught up, the server gets a "drain" event: "you can continue".', 'Client yetiştiğinde sunucu bir "drain" olayı alıyor: "devam edebilirsin".') },
          { from: 'disk', to: 'server', label: T('next chunk', 'sonraki parça'), state: { server: { text: T('buffer ≤ 64 KB', 'buffer ≤ 64 KB'), tone: 'good' } }, note: T('Only then is the next piece read from the disk.', 'Bir sonraki parça ancak o zaman diskten okunuyor.') },
          { from: 'server', to: 'client', label: T('write() → true', 'write() → true'), tone: 'good', note: T('write() returns true: there\'s room. Memory never holds more than a small buffer, whatever the file size.', 'write() true dönüyor: yer var. Dosya ne kadar büyük olursa olsun bellekte küçük bir tampondan fazlası durmuyor.') },
        ],
        result: { tone: 'good', text: T('Memory stays flat at the buffer size, no matter how big the file is.', 'Dosya ne kadar büyük olursa olsun bellek buffer boyutunda sabit kalıyor.') },
      },
    },

    export: {
      title: T('"Export to CSV" with 100,000 users', '100.000 kullanıcıyla "CSV\'ye aktar"'),
      actors: [
        { id: 'client', label: T('Browser', 'Tarayıcı'), state: T('waiting', 'bekliyor') },
        { id: 'api', label: 'API', state: T('memory: low', 'bellek: düşük') },
        { id: 'db', label: T('Database', 'Veritabanı') },
      ],
      broken: {
        steps: [
          { from: 'client', to: 'api', label: 'GET /users.csv', note: T('The user clicks "Export to CSV".', 'Kullanıcı "CSV\'ye aktar"a tıklıyor.') },
          { from: 'api', to: 'db', label: 'SELECT * (100k)', note: T('The API asks the database for all 100,000 users at once.', 'API veritabanından 100.000 kullanıcının hepsini birden istiyor.') },
          { from: 'db', to: 'api', label: T('all 100k rows', '100k satırın hepsi'), tone: 'bad', state: { api: { text: T('memory: all rows', 'bellek: tüm satırlar'), tone: 'bad' } }, note: T('All rows arrive and sit in the API\'s memory.', 'Bütün satırlar geliyor ve API\'nin belleğinde duruyor.') },
          { from: 'api', to: 'api', label: T('build one huge string', 'tek dev string oluştur'), tone: 'crash', state: { api: { text: T('memory: rows + CSV', 'bellek: satırlar + CSV'), tone: 'crash' } }, note: T('Nothing is sent until everything is built.', 'Her şey hazırlanana kadar hiçbir şey gönderilmiyor.') },
          { from: 'api', to: 'client', label: T('first byte after seconds', 'ilk byte saniyeler sonra'), tone: 'bad', state: { client: { text: T('stared at nothing', 'boş ekrana baktı'), tone: 'bad' } }, note: T('Only when everything is built does the first byte reach the user, who has been looking at nothing for seconds.', 'Her şey hazırlandığında ancak ilk byte kullanıcıya ulaşıyor; kullanıcı saniyelerdir boş bir ekrana bakıyordu.') },
        ],
        result: { tone: 'crash', text: T('The bucket: memory spikes with the data size and the user waits in silence.', 'Kova: bellek veri boyutuyla birlikte fırlıyor, kullanıcı sessizce bekliyor.') },
      },
      fixed: {
        steps: [
          { from: 'client', to: 'api', label: 'GET /users.csv', note: T('The user clicks "Export to CSV".', 'Kullanıcı "CSV\'ye aktar"a tıklıyor.') },
          { from: 'api', to: 'db', label: T('page 1 (1,000)', 'sayfa 1 (1.000)'), note: T('The API asks for the first page: 1,000 users.', 'API ilk sayfayı istiyor: 1.000 kullanıcı.') },
          { from: 'db', to: 'api', label: T('1,000 rows', '1.000 satır'), state: { api: { text: T('memory: one page', 'bellek: bir sayfa'), tone: 'good' } }, note: T('1,000 rows arrive; only these are in memory.', '1.000 satır geliyor; bellekte sadece bunlar var.') },
          { from: 'api', to: 'client', label: T('stream page 1', 'sayfa 1\'i gönder'), tone: 'good', state: { client: { text: T('download started', 'indirme başladı'), tone: 'good' } }, note: T('They are turned into CSV and sent right away. The download starts immediately.', 'CSV\'ye çevrilip hemen gönderiliyorlar. İndirme hemen başlıyor.') },
          { from: 'api', to: 'db', label: T('page 2 …', 'sayfa 2 …'), note: T('Read a page, send it, read the next: the hose, not the bucket.', 'Bir sayfa oku, gönder, sonrakini oku: kova değil hortum.') },
          { from: 'api', to: 'client', n: 99, label: T('pages', 'sayfa'), tone: 'good', note: T('The remaining 99 pages follow one after another; memory never holds more than one page.', 'Kalan 99 sayfa birbiri ardına geliyor; bellekte hiçbir zaman bir sayfadan fazlası olmuyor.') },
        ],
        result: { tone: 'good', text: T('The download starts at once and memory stays at one page.', 'İndirme hemen başlıyor ve bellek bir sayfada kalıyor.') },
      },
    },

    'llm-proxy': {
      title: T('Proxying an LLM answer, and the user leaves', 'LLM cevabını aktarmak ve kullanıcının ayrılması'),
      actors: [
        { id: 'browser', label: T('Browser', 'Tarayıcı') },
        { id: 'backend', label: 'Backend' },
        { id: 'llm', label: 'LLM', state: T('tokens billed: 0', 'ödenen token: 0') },
      ],
      broken: {
        steps: [
          { from: 'browser', to: 'backend', label: T('ask', 'soru'), note: T('The user asks the assistant a question.', 'Kullanıcı asistana bir soru soruyor.') },
          { from: 'backend', to: 'llm', label: 'stream: true', note: T('Our backend asks the LLM, which will send the answer piece by piece (stream).', 'Bizim backend LLM\'e soruyor; LLM cevabı parça parça (stream) gönderecek.') },
          { from: 'llm', to: 'backend', n: 8, label: 'tokens', state: { backend: T('collecting…', 'topluyor…') }, note: T('The backend collects every token before replying.', 'Backend cevap vermeden önce bütün token\'ları topluyor.') },
          { from: 'browser', to: 'browser', label: T('closes the tab', 'sekmeyi kapatıyor'), tone: 'bad', note: T('After a few seconds of seeing nothing, the user closes the tab.', 'Birkaç saniye hiçbir şey görmeyen kullanıcı sekmeyi kapatıyor.') },
          { from: 'llm', to: 'backend', n: 32, label: T('tokens, for nobody', 'token, kimse için'), tone: 'crash', state: { llm: { text: T('tokens billed: 40', 'ödenen token: 40'), tone: 'crash' } }, note: T('Nobody tells the LLM, so it keeps generating the rest of the answer. You pay for every token.', 'Kimse LLM\'e haber vermediği için cevabın geri kalanını üretmeye devam ediyor. Her token\'ın parasını sen ödüyorsun.') },
          { from: 'backend', to: 'browser', label: T('full answer', 'tam cevap'), tone: 'bad', lost: true, note: T('The backend finally sends the full answer to a tab that no longer exists.', 'Backend sonunda tam cevabı artık var olmayan bir sekmeye gönderiyor.') },
        ],
        result: { tone: 'crash', text: T('The user waited for the whole answer, then left; you paid for all of it.', 'Kullanıcı bütün cevabı bekledi, sonra ayrıldı; hepsinin parasını sen ödedin.') },
      },
      fixed: {
        steps: [
          { from: 'browser', to: 'backend', label: T('ask', 'soru'), note: T('The user asks a question.', 'Kullanıcı bir soru soruyor.') },
          { from: 'backend', to: 'llm', label: T('stream: true + signal', 'stream: true + signal'), note: T('The backend asks the LLM, and passes a cancel signal along with the request.', 'Backend LLM\'e soruyor ve isteğin yanında bir iptal sinyali de gönderiyor.') },
          { from: 'llm', to: 'backend', n: 8, label: 'tokens', note: T('The first pieces of the answer arrive.', 'Cevabın ilk parçaları geliyor.') },
          { from: 'backend', to: 'browser', n: 8, label: T('passed through', 'aynen aktarıldı'), tone: 'good', note: T('Each token is forwarded as it arrives; the user reads from the first one.', 'Her token geldiği anda iletiliyor; kullanıcı ilkinden itibaren okuyor.') },
          { from: 'browser', to: 'backend', label: T('closes the tab', 'sekmeyi kapatıyor'), tone: 'bad', note: T('The user closes the tab; the backend notices the connection closing.', 'Kullanıcı sekmeyi kapatıyor; backend bağlantının kapandığını fark ediyor.') },
          { from: 'backend', to: 'llm', label: 'abort()', tone: 'good', state: { llm: { text: T('stopped at 8 tokens', '8 token\'da durdu'), tone: 'good' } }, note: T('It cancels the LLM call right away. Generation stops after 8 tokens, and you pay only for those.', 'LLM çağrısını hemen iptal ediyor. Üretim 8 token\'da duruyor ve sadece onların parasını ödüyorsun.') },
        ],
        result: { tone: 'good', text: T('Tokens flow straight through, and leaving cancels the upstream call.', 'Token\'lar doğrudan akıyor, ayrılmak da upstream çağrısını iptal ediyor.') },
      },
    },
  };
})();
