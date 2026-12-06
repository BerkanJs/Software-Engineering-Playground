/* Case 09 flows (rendered by assets/flow.js, type 'timeline'). Texts { en, tr }. Times are illustrative. */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_FLOWS = window.PLAYGROUND_FLOWS || {})['09'] = {
    images: {
      type: 'timeline',
      title: T('Loading the home page on a phone (4G)', 'Ana sayfanın telefonda yüklenmesi (4G)'),
      end: 5000,
      ticks: [0, 1000, 2000, 3000, 4000, 5000],
      lanes: [
        { id: 'html', label: 'HTML' },
        { id: 'js', label: 'CSS / JS' },
        { id: 'hero', label: T('Hero image', 'Hero görseli') },
        { id: 'screen', label: T('Screen', 'Ekran') },
      ],
      broken: {
        steps: [
          { lane: 'html', start: 0, end: 600, label: 'HTML', tone: 'plain', note: T('The phone downloads the page\'s HTML.', 'Telefon sayfanın HTML\'ini indiriyor.') },
          { blocks: [{ lane: 'js', start: 600, end: 1700, label: 'CSS + JS', tone: 'plain' }, { lane: 'screen', start: 1100, end: 4800, label: T('text visible, no space for the image', 'yazı görünüyor, görsele yer yok'), tone: 'plain' }], note: T('Then the CSS and JavaScript. At 1.1 s the text appears, but no space has been kept for the main image.', 'Sonra CSS ve JavaScript. 1.1. saniyede yazılar görünüyor ama ana görsel için hiç yer ayrılmamış.') },
          { lane: 'hero', start: 600, end: 1800, label: T('lazy: waits', 'lazy: bekliyor'), tone: 'bad', wait: true, note: T('loading="lazy" on the hero: the browser waits for layout before even asking for it.', 'Hero\'da loading="lazy": tarayıcı görseli istemek için bile layout\'u bekliyor.') },
          { lane: 'hero', start: 1800, end: 4700, label: T('4 MB PNG original', '4 MB orijinal PNG'), tone: 'crash', marker: { at: 4800, label: 'LCP 4.8 s', tone: 'crash' }, note: T('A 4 MB original image downloads slowly on 4G. The main content (LCP) appears only at 4.8 s.', '4 MB\'lık orijinal görsel 4G\'de yavaşça iniyor. Ana içerik (LCP) ancak 4.8. saniyede görünüyor.') },
          { lane: 'screen', start: 4800, end: 5000, label: '', tone: 'crash', marker: { at: 4850, label: T('CLS 0.32: text jumps down', 'CLS 0.32: yazı aşağı kayıyor'), tone: 'crash', row: 1 }, note: T('No width/height: the image takes its space only when it arrives.', 'Genişlik/yükseklik yok: görsel yerini ancak geldiğinde alıyor.') },
        ],
        result: { tone: 'crash', text: T('One tag, two bad metrics: the main content is late and the page jumps.', 'Tek etiket, iki kötü metrik: ana içerik geç geliyor ve sayfa zıplıyor.') },
      },
      fixed: {
        steps: [
          { lane: 'html', start: 0, end: 600, label: 'HTML', tone: 'plain', note: T('The phone downloads the HTML.', 'Telefon HTML\'i indiriyor.') },
          { blocks: [{ lane: 'js', start: 600, end: 1700, label: 'CSS + JS', tone: 'plain' }, { lane: 'hero', start: 600, end: 1700, label: T('priority · ~38 KB AVIF', 'priority · ~38 KB AVIF'), tone: 'good' }], note: T('priority (preload) starts the download with the HTML; next/image serves a sized AVIF.', 'priority (preload) indirmeyi HTML ile başlatıyor; next/image boyutlandırılmış AVIF veriyor.') },
          { lane: 'screen', start: 1100, end: 5000, label: T('space reserved (width/height)', 'yer ayrılmış (width/height)'), tone: 'good', marker: { at: 1900, label: 'LCP 1.9 s', tone: 'good' }, note: T('The image\'s space is reserved from the start, so the text never moves. The main image is visible at 1.9 s.', 'Görselin yeri baştan ayrıldığı için yazılar hiç kaymıyor. Ana görsel 1.9. saniyede görünüyor.') },
          { marker: { at: 1950, label: 'CLS 0.01', tone: 'good', row: 1 }, note: T('Layout shift stays at 0.01: practically nothing moved.', 'Sayfa kayması 0.01\'de kalıyor: neredeyse hiçbir şey yerinden oynamadı.') },
        ],
        result: { tone: 'good', text: T('The image is found early, is small, and doesn\'t move anything when it lands.', 'Görsel erken bulunuyor, küçük ve geldiğinde hiçbir şeyi kaydırmıyor.') },
      },
    },

    payload: {
      type: 'timeline',
      title: T('First load of the dashboard on a mid-range phone', 'Dashboard\'un orta seviye telefonda ilk yüklenmesi'),
      end: 4000,
      ticks: [0, 1000, 2000, 3000, 4000],
      lanes: [
        { id: 'net', label: T('Network', 'Ağ') },
        { id: 'main', label: T('Main thread', 'Main thread') },
      ],
      broken: {
        steps: [
          { lane: 'net', start: 0, end: 1500, label: T('610 KB JS (gzip)', '610 KB JS (gzip)'), tone: 'bad', note: T('Whole libraries in the bundle: paid on the network, then again on the CPU.', 'Bundle\'da koca kütüphaneler: önce ağda, sonra CPU\'da ödeniyor.') },
          { lane: 'main', start: 1500, end: 2700, label: T('parse + execute + hydrate', 'parse + execute + hydrate'), tone: 'crash', note: T('The phone\'s CPU now has to read and run all that JavaScript before the page responds.', 'Telefonun işlemcisi, sayfa tepki vermeden önce bütün bu JavaScript\'i okuyup çalıştırmak zorunda.') },
          { lane: 'net', start: 2700, end: 3300, label: T('1.9 MB JSON (100 rows, 40 fields each)', '1.9 MB JSON (100 satır, her biri 40 alan)'), tone: 'bad', note: T('Then the product list arrives: 1.9 MB, because every row carries 40 fields the page doesn\'t use.', 'Sonra ürün listesi geliyor: 1.9 MB, çünkü her satır sayfanın kullanmadığı 40 alan taşıyor.') },
          { lane: 'main', start: 3300, end: 3700, label: 'JSON.parse ~400 ms', tone: 'crash', marker: { at: 3700, label: T('usable at ~3.7 s', '~3.7 sn\'de kullanılabilir'), tone: 'crash' }, note: T('Turning that JSON into objects takes another ~400 ms. The page is usable only at about 3.7 s.', 'Bu JSON\'u nesnelere çevirmek ~400 ms daha sürüyor. Sayfa ancak ~3.7. saniyede kullanılabilir oluyor.') },
        ],
        result: { tone: 'crash', text: T('Every extra byte is paid twice: downloading it and parsing it.', 'Her fazla byte iki kez ödeniyor: indirirken ve parse ederken.') },
      },
      fixed: {
        steps: [
          { lane: 'net', start: 0, end: 400, label: '140 KB JS', tone: 'good', note: T('Only what the page uses; the chart chunk is loaded later.', 'Sadece sayfanın kullandığı; grafik chunk\'ı sonra yükleniyor.') },
          { lane: 'main', start: 400, end: 750, label: T('parse + hydrate', 'parse + hydrate'), tone: 'good', note: T('Reading and running it takes about a third of a second.', 'Onu okuyup çalıştırmak yaklaşık üçte bir saniye sürüyor.') },
          { blocks: [{ lane: 'net', start: 750, end: 800, label: T('9 KB JSON (20 rows)', '9 KB JSON (20 satır)'), tone: 'good' }, { lane: 'main', start: 800, end: 820, label: '', tone: 'good' }], marker: { at: 820, label: T('usable at ~0.8 s', '~0.8 sn\'de kullanılabilir'), tone: 'good' }, note: T('The list arrives as 9 KB: only 20 rows and only the fields the page shows. The page is usable at about 0.8 s.', 'Liste 9 KB olarak geliyor: sadece 20 satır ve sadece sayfanın gösterdiği alanlar. Sayfa ~0.8. saniyede kullanılabilir.') },
          { lane: 'net', start: 900, end: 1400, label: T('chart chunk (lazy)', 'grafik chunk\'ı (lazy)'), tone: 'plain', note: T('The chart\'s code is downloaded afterwards, without holding up the rest of the page.', 'Grafiğin kodu sonradan, sayfanın geri kalanını bekletmeden indiriliyor.') },
        ],
        result: { tone: 'good', text: T('Less to download, less to parse: the page is usable much earlier.', 'Daha az indirme, daha az parse: sayfa çok daha erken kullanılabilir.') },
      },
    },

    're-render': {
      type: 'timeline',
      title: T('Live prices (100 ticks/s) while the user clicks a button', 'Canlı fiyatlar (saniyede 100 tick) varken kullanıcı bir butona tıklıyor'),
      end: 1000,
      lanes: [
        { id: 'ticks', label: T('Price updates', 'Fiyat güncellemeleri') },
        { id: 'main', label: T('Main thread', 'Main thread') },
        { id: 'click', label: T('User click', 'Kullanıcı tıklaması') },
      ],
      broken: {
        steps: [
          { lane: 'ticks', start: 0, end: 1000, label: T('100 messages/s', 'saniyede 100 mesaj'), tone: 'bad', note: T('A live price feed sends 100 updates every second.', 'Canlı fiyat akışı her saniye 100 güncelleme gönderiyor.') },
          { lane: 'main', start: 0, end: 1000, label: T('whole page re-renders ~100 times a second', 'bütün sayfa saniyede ~100 kez yeniden çiziliyor'), tone: 'crash', note: T('Every component subscribed to the whole store renders on every tick.', 'Store\'un tamamına abone olan her component her tick\'te render ediliyor.') },
          { lane: 'click', start: 250, end: 850, label: T('click waits behind renders', 'tıklama render\'ların arkasında bekliyor'), tone: 'bad', wait: true, note: T('The user clicks a button, but the click has to wait until the main thread is free of rendering.', 'Kullanıcı bir butona tıklıyor ama tıklama, main thread\'in çizim işinden kurtulmasını beklemek zorunda.') },
          { lane: 'click', start: 850, end: 870, label: '', tone: 'crash', marker: { at: 850, label: 'INP ~600 ms', tone: 'crash' }, note: T('The click is handled only after about 600 ms. That delay is what INP measures; anything over 500 ms counts as poor.', 'Tıklama ancak ~600 ms sonra işleniyor. INP tam olarak bu gecikmeyi ölçer; 500 ms\'nin üstü kötü sayılır.') },
        ],
        result: { tone: 'crash', text: T('The UI looks live but feels broken: clicks answer after half a second.', 'Arayüz canlı görünüyor ama bozuk hissettiriyor: tıklamalar yarım saniye sonra cevap veriyor.') },
      },
      fixed: {
        steps: [
          { blocks: [0, 250, 500, 750].map((t) => ({ lane: 'ticks', start: t, end: t + 12, label: '', tone: 'good' })), note: T('The server batches: 4 messages/s, each with the latest 20 prices.', 'Sunucu birleştiriyor: saniyede 4 mesaj, her biri son 20 fiyatla.') },
          { blocks: [0, 250, 500, 750].map((t) => ({ lane: 'main', start: t + 12, end: t + 40, label: '', tone: 'good' })), note: T('Rows subscribe with selectors: only changed rows re-render.', 'Satırlar selector ile abone: sadece değişen satırlar render ediliyor.') },
          { lane: 'click', start: 300, end: 380, label: T('handled', 'işlendi'), tone: 'good', marker: { at: 380, label: 'INP ~80 ms', tone: 'good' }, note: T('The click is handled right away: INP about 80 ms, which feels instant.', 'Tıklama hemen işleniyor: INP ~80 ms, anında gibi hissettiriyor.') },
        ],
        result: { tone: 'good', text: T('Same live data, a mostly idle main thread, and instant clicks.', 'Aynı canlı veri, çoğunlukla boş bir main thread ve anında tepki veren tıklamalar.') },
      },
    },

    'long-lists': {
      type: 'timeline',
      title: T('Opening the orders table and scrolling', 'Sipariş tablosunu açıp kaydırmak'),
      end: 4000,
      ticks: [0, 1000, 2000, 3000, 4000],
      lanes: [
        { id: 'main', label: T('Main thread', 'Main thread') },
        { id: 'frames', label: T('Scroll frames', 'Kaydırma kareleri') },
      ],
      broken: {
        steps: [
          { lane: 'main', start: 0, end: 3000, label: T('render 10,000 rows · ~60,000 DOM nodes', '10.000 satır render · ~60.000 DOM node'), tone: 'crash', marker: { at: 3000, label: T('first render ~3 s', 'ilk render ~3 sn'), tone: 'crash' }, note: T('All 10,000 rows are drawn at once: about 60,000 elements in the page. Nothing is visible for about 3 seconds.', '10.000 satırın hepsi aynı anda çiziliyor: sayfada ~60.000 öğe. Yaklaşık 3 saniye boyunca hiçbir şey görünmüyor.') },
          { blocks: [3000, 3250, 3520, 3780].map((t) => ({ lane: 'frames', start: t, end: t + 200, label: '', tone: 'bad' })), note: T('Every frame touches tens of thousands of nodes: long frames, janky scrolling.', 'Her kare on binlerce node\'a dokunuyor: uzun kareler, takılan kaydırma.') },
        ],
        result: { tone: 'crash', text: T('Seconds to the first row, and scrolling stutters afterwards.', 'İlk satıra kadar saniyeler ve sonrasında takılan kaydırma.') },
      },
      fixed: {
        steps: [
          { lane: 'main', start: 0, end: 100, label: '', tone: 'good', marker: { at: 100, label: T('first render ~100 ms', 'ilk render ~100 ms'), tone: 'good' }, note: T('Virtualized: only the ~20 visible rows are in the DOM (and the API sends 50 + a cursor).', 'Sanallaştırılmış: DOM\'da sadece görünen ~20 satır var (API de 50 + cursor gönderiyor).') },
          { blocks: Array.from({ length: 16 }, (_, k) => ({ lane: 'frames', start: 200 + k * 230, end: 200 + k * 230 + 12, label: '', tone: 'good' })), note: T('Each frame recycles a few rows: short, even frames.', 'Her kare birkaç satırı yeniden kullanıyor: kısa ve düzenli kareler.') },
        ],
        result: { tone: 'good', text: T('A constant ~20 rows in the DOM, no matter how many orders exist.', 'Kaç sipariş olursa olsun DOM\'da sabit ~20 satır.') },
      },
    },
  };
})();
