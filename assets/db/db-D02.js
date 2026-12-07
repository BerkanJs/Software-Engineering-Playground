/* Database Engineering, Day 02: why is a query slow? Query plans and EXPLAIN,
   each topic compared across SQL and NoSQL. Theory only for now (no topics). */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'D02',
    num: '02',
    kind: 'db',
    title: T('Why Is a Query Slow? Query Plans & EXPLAIN', 'Bir Sorgu Neden Yavaş? Sorgu Planı ve EXPLAIN'),
    summary: T(
      'Six topics, each explained from scratch and then compared across SQL and NoSQL: the planner, reading a plan, read routes, joins, statistics, and finding the query worth fixing.',
      'Altı konu, her biri sıfırdan anlatılıp SQL ve NoSQL arasında karşılaştırılıyor: planlayıcı, planı okumak, okuma yolları, join\'ler, istatistikler ve iyileştirmeye değer sorguyu bulmak.',
    ),
    rule: T(
      'Add indexes by reading the plan, not by guessing; pick the query to fix by total time, not by how slow it feels.',
      'Index\'i tahminle değil plana bakarak ekle; iyileştireceğin sorguyu ne kadar yavaş hissettirdiğine göre değil, toplam süreye göre seç.',
    ),
    topics: [],
  });
})();
