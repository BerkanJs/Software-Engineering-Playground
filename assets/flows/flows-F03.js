/* Field note F03 flows (rendered by assets/flow.js). Texts { en, tr }. Every step has a plain-language note. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {}).F03 = {
    ingest: {
      title: T('The database is down for three minutes while events keep arriving', 'Olaylar gelmeye devam ederken veritabanı üç dakika kapalı'),
      actors: [
        { id: 'br', label: T('Browser', 'Tarayıcı') },
        { id: 'api', label: 'API' },
        { id: 'q', label: T('Queue (Redis)', 'Kuyruk (Redis)') },
        { id: 'db', label: 'TimescaleDB', state: T('up', 'açık') },
      ],
      broken: {
        steps: [
          { from: 'db', to: 'db', label: T('restart / maintenance', 'restart / bakım'), tone: 'bad', state: { db: { text: T('down', 'kapalı'), tone: 'bad' } }, note: T('14:00. The database becomes unreachable for three minutes. This happens: maintenance, a full pool, a restart.', '14:00. Veritabanı üç dakika boyunca erişilemez oluyor. Bu olur: bakım, dolu havuz, yeniden başlatma.') },
          { from: 'br', to: 'api', label: T('POST /events (click)', 'POST /events (tıklama)'), note: T('A user clicks something; the browser sends one event.', 'Bir kullanıcı bir şeye tıklıyor; tarayıcı tek bir olay gönderiyor.') },
          { from: 'api', to: 'db', label: 'INSERT', tone: 'bad', lost: true, note: T('In this version the API has nowhere else to put it: it writes straight to the database, which isn\'t there.', 'Bu sürümde API\'nin olayı koyabileceği başka bir yer yok: doğrudan veritabanına yazıyor, veritabanı ise yok.') },
          { from: 'api', to: 'br', label: '500', tone: 'bad', note: T('The API answers 500.', 'API 500 dönüyor.') },
          { from: 'br', to: 'br', label: T('does not retry', 'tekrar denemiyor'), tone: 'crash', state: { br: { text: T('event gone', 'olay gitti'), tone: 'crash' } }, note: T('A behaviour event is fire-and-forget on the browser side. Nobody retries it. The user is already on another page.', 'Davranış olayı tarayıcı tarafında at-ve-unut\'tur. Kimse tekrar denemez. Kullanıcı zaten başka sayfada.') },
          { from: 'db', to: 'db', label: T('back at 14:03', '14:03\'te döndü'), tone: 'good', state: { db: T('up', 'açık') }, note: T('The database comes back. No alarm fired, nothing looks wrong.', 'Veritabanı geri geliyor. Hiç alarm çalmadı, hiçbir şey yanlış görünmüyor.') },
        ],
        result: { tone: 'crash', text: T('Result: ≈ 9,000 events are gone forever, and three days later the gap is read as "low traffic on Tuesday afternoon".', 'Sonuç: ≈ 9.000 olay sonsuza kadar kayıp ve üç gün sonra bu boşluk "salı öğleden sonra trafik düşükmüş" diye okunuyor.') },
      },
      fixed: {
        steps: [
          { from: 'db', to: 'db', label: T('restart / maintenance', 'restart / bakım'), tone: 'bad', state: { db: { text: T('down', 'kapalı'), tone: 'bad' } }, note: T('Same outage, same three minutes.', 'Aynı kesinti, aynı üç dakika.') },
          { from: 'br', to: 'api', label: T('POST /events (click)', 'POST /events (tıklama)'), note: T('The same click, the same single event.', 'Aynı tıklama, aynı tek olay.') },
          { from: 'api', to: 'q', label: T('add (≈ 2 ms)', 'ekle (≈ 2 ms)'), tone: 'good', state: { q: { text: T('1 waiting', '1 bekliyor'), tone: 'good' } }, note: T('The API first puts the event into a durable queue. That only needs Redis, not the database.', 'API olayı önce kalıcı bir kuyruğa koyuyor. Bunun için veritabanı değil, sadece Redis lazım.') },
          { from: 'api', to: 'br', label: '200', tone: 'good', note: T('The browser gets 200 right away. The user notices nothing.', 'Tarayıcı hemen 200 alıyor. Kullanıcı hiçbir şey fark etmiyor.') },
          { from: 'q', to: 'db', label: T('worker: write', 'işçi: yaz'), tone: 'bad', lost: true, state: { q: { text: T('9,000 waiting', '9.000 bekliyor'), tone: 'bad' } }, note: T('The worker tries to write and fails, waits, tries again. Events pile up in the queue, but they are not lost. A queue-depth alarm tells the team.', 'İşçi yazmayı deniyor, başarısız oluyor, bekliyor, tekrar deniyor. Olaylar kuyrukta birikiyor ama kaybolmuyor. Kuyruk derinliği alarmı ekibe haber veriyor.') },
          { from: 'db', to: 'db', label: T('back at 14:03', '14:03\'te döndü'), tone: 'good', state: { db: T('up', 'açık') }, note: T('The database comes back.', 'Veritabanı geri geliyor.') },
          { from: 'q', to: 'db', label: T('batch INSERT ×500', 'toplu INSERT ×500'), tone: 'good', state: { q: { text: T('0 waiting', '0 bekliyor'), tone: 'good' }, db: { text: T('all events', 'tüm olaylar'), tone: 'good' } }, note: T('The worker drains the backlog in batches of 500, so the returning database isn\'t flooded with 9,000 single inserts.', 'İşçi biriken olayları 500\'lük gruplarla yazıyor; geri dönen veritabanı 9.000 tek tek insert ile boğulmuyor.') },
        ],
        result: { tone: 'good', text: T('Result: 0 events lost, written about three minutes late. Loss became delay.', 'Sonuç: 0 olay kaybı, yaklaşık üç dakika gecikmeyle yazıldı. Kayıp gecikmeye dönüştü.') },
      },
    },
  };
})();
