/* Case 04 flows (rendered by assets/flow.js, type 'timeline'). Texts { en, tr }. Times are illustrative. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['04'] = {
    blocking: {
      type: 'timeline',
      title: T('A vector search runs while other requests arrive', 'Diğer istekler gelirken bir vektör araması çalışıyor'),
      end: 1000,
      lanes: [
        { id: 'main', label: T('Event loop', 'Event loop') },
        { id: 'worker', label: T('Worker thread', 'Worker thread') },
        { id: 'req', label: T('Other request', 'Diğer istek') },
        { id: 'health', label: '/health' },
      ],
      broken: {
        steps: [
          { lane: 'main', start: 0, end: 750, label: T('search: 80k cosines (sync)', 'arama: 80k cosine (sync)'), tone: 'crash', note: T('The handler is async, but the loop inside is synchronous: the event loop is busy.', 'Handler async ama içindeki döngü senkron: event loop meşgul.') },
          { lane: 'req', start: 80, end: 750, label: T('waiting', 'bekliyor'), tone: 'bad', wait: true, note: T('Another user\'s request arrives at 80 ms. Node runs JavaScript on a single thread, and that thread is busy with the search, so the request has to wait.', 'Başka bir kullanıcının isteği 80. ms\'de geliyor. Node JavaScript\'i tek bir thread\'de çalıştırır ve o thread aramayla meşgul, bu yüzden istek beklemek zorunda.') },
          { lane: 'health', start: 200, end: 750, label: T('waiting', 'bekliyor'), tone: 'bad', wait: true, note: T('Even the health check waits: the orchestrator may think the pod is dead.', 'Health check bile bekliyor: orchestrator pod\'un öldüğünü sanabilir.') },
          { blocks: [{ lane: 'main', start: 750, end: 790, label: '', tone: 'plain' }, { lane: 'req', start: 750, end: 790, label: T('served late', 'geç cevaplandı'), tone: 'bad' }, { lane: 'health', start: 790, end: 800, label: '', tone: 'bad' }], marker: { at: 750, label: T('loop free again', 'loop yeniden boş'), tone: 'bad' }, note: T('Only when the search finishes, at 750 ms, are the waiting requests answered: far too late.', 'Bekleyen istekler ancak arama 750. ms\'de bitince cevaplanıyor: çok geç.') },
        ],
        result: { tone: 'crash', text: T('One search froze everything else for its whole duration.', 'Tek bir arama, sürdüğü boyunca her şeyi dondurdu.') },
      },
      fixed: {
        steps: [
          { lane: 'main', start: 0, end: 20, label: '', tone: 'good', note: T('The handler posts the job to a worker thread and returns to the loop.', 'Handler işi bir worker thread\'e gönderip loop\'a geri dönüyor.') },
          { lane: 'worker', start: 20, end: 770, label: T('search: 80k cosines', 'arama: 80k cosine'), tone: 'plain', note: T('The search runs on a separate worker thread, so the main thread stays free.', 'Arama ayrı bir worker thread\'de çalışıyor, böylece ana thread boş kalıyor.') },
          { lane: 'req', start: 80, end: 110, label: T('served at once', 'hemen cevaplandı'), tone: 'good', note: T('The other user\'s request is answered right away.', 'Diğer kullanıcının isteği hemen cevaplanıyor.') },
          { lane: 'health', start: 200, end: 210, label: T('200 OK', '200 OK'), tone: 'good', note: T('The health check gets its answer at once.', 'Health check cevabını hemen alıyor.') },
          { lane: 'main', start: 770, end: 790, label: '', tone: 'good', marker: { at: 790, label: T('search result', 'arama sonucu'), tone: 'good' }, note: T('When the worker finishes, the main thread just sends the result: a few milliseconds of work.', 'Worker bitirince ana thread sadece sonucu gönderiyor: birkaç milisaniyelik iş.') },
        ],
        result: { tone: 'good', text: T('Same work, but on another thread: the event loop stays free for everyone else.', 'Aynı iş ama başka bir thread\'de: event loop herkes için boş kalıyor.') },
      },
    },

    yield: {
      type: 'timeline',
      title: T('Chunking 2,000 documents, yielding every 50', '2.000 dokümanı 50\'şerli parçalamak'),
      end: 1000,
      lanes: [
        { id: 'main', label: T('Main thread', 'Main thread') },
        { id: 'req', label: T('Other request', 'Diğer istek') },
      ],
      broken: {
        steps: [
          { blocks: [0, 1, 2, 3].map((k) => ({ lane: 'main', start: k * 200, end: k * 200 + 198, label: `${k * 500}–${k * 500 + 500}`, tone: 'bad' })), note: T('await Promise.resolve() is a microtask: it runs before any I/O, so the chunks are glued together.', 'await Promise.resolve() bir microtask: her I/O\'dan önce çalışır, bu yüzden parçalar birbirine yapışık.') },
          { lane: 'req', start: 100, end: 800, label: T('waiting for the whole job', 'bütün işi bekliyor'), tone: 'bad', wait: true, note: T('Another request arrives at 100 ms and waits for the entire job.', 'Başka bir istek 100. ms\'de geliyor ve bütün işin bitmesini bekliyor.') },
          { blocks: [{ lane: 'main', start: 800, end: 830, label: '', tone: 'bad' }, { lane: 'req', start: 800, end: 830, label: '', tone: 'bad' }], marker: { at: 830, label: T('served after 700 ms', '700 ms sonra cevaplandı'), tone: 'crash' }, note: T('It is answered only after 700 ms, as if the job had never paused at all.', 'Ancak 700 ms sonra cevaplanıyor; sanki iş hiç ara vermemiş gibi.') },
        ],
        result: { tone: 'crash', text: T('It "yielded" 40 times, and nobody else got a single turn.', '40 kez "yol verdi" ve kimse tek bir sıra alamadı.') },
      },
      fixed: {
        steps: [
          { lane: 'main', start: 0, end: 190, label: T('chunk 1', 'parça 1'), tone: 'plain', note: T('setImmediate is a macrotask: pending I/O runs before the next chunk.', 'setImmediate bir macrotask: bekleyen I/O bir sonraki parçadan önce çalışıyor.') },
          { lane: 'req', start: 100, end: 190, label: T('waits', 'bekliyor'), tone: 'plain', wait: true, note: T('Another request arrives during the first chunk and waits only until the chunk ends.', 'Başka bir istek ilk parça sırasında geliyor ve sadece o parça bitene kadar bekliyor.') },
          { blocks: [{ lane: 'main', start: 190, end: 220, label: '', tone: 'good' }, { lane: 'req', start: 190, end: 220, label: T('served', 'cevaplandı'), tone: 'good' }], marker: { at: 220, label: T('served after 120 ms', '120 ms sonra cevaplandı'), tone: 'good' }, note: T('Between chunks, the waiting request gets its turn: answered after 120 ms.', 'Parçaların arasında bekleyen istek sırasını alıyor: 120 ms sonra cevaplanıyor.') },
          { blocks: [1, 2, 3].map((k) => ({ lane: 'main', start: 220 + (k - 1) * 200, end: 220 + (k - 1) * 200 + 190, label: T(`chunk ${k + 1}`, `parça ${k + 1}`), tone: 'plain' })), note: T('The job continues with the next chunks. In total it takes a little longer, but nobody waits for all of it.', 'İş sonraki parçalarla devam ediyor. Toplamda biraz daha uzun sürüyor ama kimse işin tamamını beklemiyor.') },
        ],
        result: { tone: 'good', text: T('Slightly longer in total, but other requests get a turn between every chunk.', 'Toplamda biraz daha uzun ama diğer istekler her parçanın arasında sıra alıyor.') },
      },
    },

    concurrency: {
      type: 'timeline',
      title: T('Embedding 1,000 chunks (the provider allows 10 at a time)', '1.000 chunk\'ı embed etmek (sağlayıcı aynı anda 10\'a izin veriyor)'),
      end: 3000,
      broken: {
        lanes: [
          { id: 'sent', label: T('Requests', 'İstekler') },
          { id: 'ok', label: T('Accepted', 'Kabul edilen') },
          { id: 'rej', label: T('Rejected', 'Reddedilen') },
        ],
        steps: [
          { lane: 'sent', start: 0, end: 60, label: T('1,000 at once', '1.000 tane aynı anda'), tone: 'crash', note: T('Promise.all(chunks.map(embed)) fires every request immediately.', 'Promise.all(chunks.map(embed)) bütün istekleri hemen gönderiyor.') },
          { blocks: [{ lane: 'ok', start: 60, end: 700, label: T('10 accepted', '10 tane kabul edildi'), tone: 'plain' }, { lane: 'rej', start: 60, end: 200, label: T('~990 rejected (429)', '~990 tane reddedildi (429)'), tone: 'crash' }], note: T('The provider accepts only 10 at a time and rejects about 990 with "429 Too Many Requests".', 'Sağlayıcı aynı anda sadece 10 isteği kabul ediyor ve ~990\'ını "429 Too Many Requests" ile reddediyor.') },
          { blocks: [{ lane: 'sent', start: 700, end: 760, label: T('~990 retried', '~990 tane tekrar deneniyor'), tone: 'bad' }, { lane: 'rej', start: 760, end: 900, label: T('rejected again', 'yine reddedildi'), tone: 'crash' }], note: T('Sockets and memory pile up; the retries hit the same limit.', 'Socket\'ler ve bellek birikiyor; tekrarlar aynı sınıra çarpıyor.') },
          { lane: 'ok', start: 700, end: 3000, label: T('…10 at a time, with retry storms', '…10\'ar 10\'ar, tekrar fırtınalarıyla'), tone: 'bad', marker: { at: 3000, label: T('not done yet', 'hâlâ bitmedi'), tone: 'crash' }, note: T('The job crawls along, 10 at a time, with storms of retries in between, and still isn\'t finished at 3 seconds.', 'İş, aralarda tekrar fırtınalarıyla, 10\'ar 10\'ar sürünüyor ve 3. saniyede hâlâ bitmemiş.') },
        ],
        result: { tone: 'crash', text: T('~990 rejections, and the job takes longer, not shorter.', '~990 ret ve iş kısalmıyor, uzuyor.') },
      },
      fixed: {
        lanes: [1, 2, 3, 4, 5].map((k) => ({ id: `s${k}`, label: T(`Slot ${k}`, `Slot ${k}`) })),
        steps: [
          { blocks: [1, 2, 3, 4, 5].map((k) => ({ lane: `s${k}`, start: 0, end: 600, label: T(`batch ${k}`, `batch ${k}`), tone: 'good' })), note: T('Chunks are sent in batches of 100, and p-limit(5) keeps at most 5 in flight.', 'Chunk\'lar 100\'lük batch\'lerle gidiyor, p-limit(5) en fazla 5 isteği yolda tutuyor.') },
          { blocks: [1, 2, 3, 4, 5].map((k) => ({ lane: `s${k}`, start: 600, end: 1200, label: T(`batch ${k + 5}`, `batch ${k + 5}`), tone: 'good' })), marker: { at: 1200, label: T('done · 0 rejected', 'bitti · 0 ret'), tone: 'good' }, note: T('When a slot frees up, the next batch takes it. All 10 batches are done, with nothing rejected.', 'Bir slot boşalınca sıradaki batch onu alıyor. 10 batch\'in hepsi bitiyor, hiçbiri reddedilmiyor.') },
        ],
        result: { tone: 'good', text: T('10 requests in total, at most 5 in flight, nothing rejected.', 'Toplam 10 istek, en fazla 5\'i yolda, hiçbiri reddedilmedi.') },
      },
    },
  };
})();
