/* Database Engineering, Day 01: MVCC, cleanup, index cost, large values, WAL, replication,
   backups/PITR; each topic compared across SQL and NoSQL. Theory only for now (no topics). */
(function () {
  'use strict';
  const T = (en, tr) => ({ en, tr });

  (window.PLAYGROUND_CASES = window.PLAYGROUND_CASES || []).push({
    id: 'D01',
    num: '01',
    kind: 'db',
    title: T('How a Database Works Inside: MVCC, VACUUM, WAL, Replication & Backups', 'Veritabanı İçeride Nasıl Çalışır: MVCC, VACUUM, WAL, Replikasyon ve Yedek'),
    summary: T(
      'Seven basics, each explained from scratch and then compared: what happens in SQL (PostgreSQL, MySQL, SQL Server) and what happens in NoSQL (MongoDB, DynamoDB).',
      'Yedi temel konu, her biri sıfırdan anlatılıp karşılaştırılıyor: SQL\'de (PostgreSQL, MySQL, SQL Server) ne oluyor, NoSQL\'de (MongoDB, DynamoDB) ne oluyor.',
    ),
    rule: T(
      'Every database keeps old copies and writes to a log first. They differ only in where they put that cost.',
      'Her veritabanı eski kopyaları saklar ve önce günlüğe yazar. Aralarındaki fark, bu bedeli nereye koydukları.',
    ),
    topics: [],
  });
})();
