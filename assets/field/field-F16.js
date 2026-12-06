/* Field note F16: Writing an API: the checklist from weeks 34 + 35. Theory only (no topics). */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'F16',
    kind: 'field',
    weeks: ['34', '35'],
    title: T('API Robustness Checklist', 'API Sağlamlık Kontrol Listesi'),
    summary: T(
      'The fifteen notes above, turned into one page ordered the way you write code: four questions before you start, then what to check at the controller, the write, Redis, background work, caching, error handling, the browser, the deploy and the tests.',
      'Yukarıdaki on beş not, kod yazma sırasına göre dizilmiş tek bir sayfada: başlamadan önce dört soru, sonra controller\'da, yazmada, Redis\'te, arka plan işinde, cache\'te, hata yönetiminde, tarayıcıda, deploy\'da ve testlerde neye bakılacağı.',
    ),
    rule: T(
      'Two requests at once? Cut off halfway? Who sent it and why do I believe it? Inside my code or at its boundary?',
      'Aynı anda iki istek? Yarıda kalırsa? Kim attı ve neden inanıyorum? Kodumun içinde mi, sınırında mı?',
    ),
    topics: [],
  });
})();
