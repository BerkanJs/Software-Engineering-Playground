/* Database Engineering, Day 03: designing the right B-tree index, each topic
   compared across SQL and NoSQL. Theory only for now (no topics). */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'D03',
    num: '03',
    kind: 'db',
    title: T('Designing the Right Index (B-tree)', 'Doğru Index\'i Tasarlamak (B-tree)'),
    summary: T(
      'Seven topics, each explained from scratch and then compared across SQL and NoSQL: how a B-tree works, heap vs clustered tables, column order, covering, partial and expression indexes, foreign keys, and what every index costs.',
      'Yedi konu, her biri sıfırdan anlatılıp SQL ve NoSQL arasında karşılaştırılıyor: B-tree nasıl çalışır, heap ve clustered tablolar, kolon sırası, covering, kısmi ve ifade index\'leri, foreign key\'ler ve her index\'in bedeli.',
    ),
    rule: T(
      'Equality column first, then the range or sort column. Index for a query that really runs; every index pays on every write.',
      'Önce eşitlik kolonu, sonra aralık ya da sıralama kolonu. Gerçekten çalışan bir sorgu için index aç; her index her yazmada bedel öder.',
    ),
    topics: [],
  });
})();
