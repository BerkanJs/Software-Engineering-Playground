/* Software Engineering Playground: rendering, tabs, language, Run button. No build step, no framework. */
(function () {
  'use strict';

  const CASES = (window.PLAYGROUND_CASES || []).slice().sort((a, b) => a.id.localeCompare(b.id));
  const THEORY = window.PLAYGROUND_THEORY || {};
  const EXTRAS = window.PLAYGROUND_EXTRAS || {}; // per case: { topicId: { whatIf: [...], logs: { stack: { broken: [...], fixed: [...] } } } }

  const STACKS = {
    nest: { label: 'NestJS', color: '#e0234e' },
    dotnet: { label: '.NET 10', color: '#7c4dff' },
    react: { label: 'React / Next.js', color: '#149eca' },
    // Field notes use whatever the incident actually involved.
    nginx: { label: 'nginx', color: '#009639' },
    docker: { label: 'Docker / CI', color: '#2496ed' },
    sql: { label: 'PostgreSQL', color: '#336791' },
  };
  /** Stacks a topic actually has, in STACKS order (cases have all three; field notes often one or two). */
  const stacksOf = (topic) => Object.keys(STACKS).filter((s) => topic.stacks[s]);

  // ---------------------------------------------------------------- i18n
  const UI = {
    en: {
      tagline: 'Broken vs fixed, side by side in NestJS, .NET and React',
      cases: 'Robust Engineering',
      fieldNotes: 'Field notes',
      fieldSub: 'Real incidents from my work, one note per problem',
      fieldEyebrow: 'FIELD NOTE {id} · {weeks}',
      weeks: 'week', weeksPl: 'weeks',
      casesSub: 'Broken vs fixed in NestJS, .NET and React',
      dbTitle: 'Database Engineering',
      dbSub: 'PostgreSQL in depth, compared with MySQL, SQL Server, MongoDB and DynamoDB',
      dbEyebrow: 'DATABASE ENGINEERING · DAY {n}',
      menu: 'Topics', closeMenu: 'Close',
      theory: 'Theory',
      playground: 'Playground',
      toPlayground: 'Go to the playground →',
      theoryFallback: 'This theory section is not translated yet; showing the Turkish version.',
      theoryFallbackTr: 'This theory section is not translated yet; showing the English version.',
      run: 'Run scenarios',
      running: 'Running…',
      runHint: 'Sends the same scenarios to the broken and the fixed version in every stack.',
      readOnly: 'This note is a decision / reference note: theory only, no broken-vs-fixed code.',
      broken: 'Broken',
      fixed: 'Fixed',
      expand: 'Expand',
      close: 'Close',
      results: 'Results',
      whatIf: 'If you skip this',
      logs: 'Output',
      scenario: 'Scenario',
      handled: 'handled correctly',
      notRunYet: 'Press "Run scenarios" to see what each version does with the same inputs.',
      waiting: 'Waiting for the other stacks (timings are measured one at a time)…',
      legendGood: 'handled correctly',
      legendBad: 'wrong result / resource unbounded',
      legendCrash: 'crash / unhandled error',
      modes: {
        live: ['● live', 'Live: the code runs in your browser as shown.'],
        sim: ['● simulated', 'Simulated: the server logic runs in your browser against in-memory fakes (database, latency). Same JavaScript semantics as Node; the I/O is simulated.'],
        recorded: ['recorded run', 'Recorded: replay of real requests ({env}). Cells marked "from code" were not timed.'],
        derived: ['expected · from code', 'Expected: outcomes that follow from the code shown and documented framework behaviour. Nothing was executed.'],
      },
      fromCode: 'from code, not timed',
      flowPlay: 'Play', flowStep: 'Step', flowReset: 'Reset', flowStepOf: 'Step {i} / {n}', flowCount: '{n} of them',
      flowIdle: 'Press <strong>Play</strong> to watch it, or <strong>Step</strong> to go one step at a time. First the broken version, then the fixed one.',
      flowHowTo: {
        sequence: 'How to read: each box is a part of the system; each arrow is a request or an answer between them. A number in brackets, like "(100 of them)", means that many identical requests or answers go along that arrow at the same time. The text under a box is its current state. Red/purple = a problem, green = the right behaviour.',
        timeline: 'How to read: time flows left to right. Each row is one line of work. A solid bar = working, a dashed bar = waiting. A vertical line marks an important moment.',
        chart: 'How to read: the line shows how a value changes as you move right. The red dashed line is a limit that must not be crossed.',
        board: 'How to read: each big box is one part of the database (a table page, an index, the log, a step of the plan). Each small cell inside it is one row or one entry. The blue frame shows what the database is looking at right now, and the numbers at the top add up the work done so far. Grey = already read, green = what we wanted, red = wasted work or a problem, blue = just written, crossed out = an old copy nobody needs any more, dashed = an empty slot.',
      },
      runningMode: { live: 'Running live in your browser…', sim: 'Running the simulation…', recorded: 'Replaying the recorded run…', derived: 'Loading expected outcomes…' },
    },
    tr: {
      tagline: 'NestJS, .NET ve React’te hatalı ve düzeltilmiş kod yan yana',
      cases: 'Robust Engineering',
      fieldNotes: 'Sahadan notlar',
      fieldSub: 'İşte gerçekten yaşadığım olaylar, her probleme bir not',
      fieldEyebrow: 'SAHA NOTU {id} · {weeks}',
      weeks: 'hafta', weeksPl: 'hafta',
      casesSub: 'NestJS, .NET ve React’te hatalı ve düzeltilmiş kod',
      dbTitle: 'Database Engineering',
      dbSub: 'PostgreSQL derinlemesine; MySQL, SQL Server, MongoDB ve DynamoDB ile karşılaştırmalı',
      dbEyebrow: 'DATABASE ENGINEERING · GÜN {n}',
      menu: 'Konular', closeMenu: 'Kapat',
      theory: 'Teori',
      playground: 'Playground',
      toPlayground: 'Playground’a geç →',
      theoryFallback: 'Bu teori bölümü henüz çevrilmedi; Türkçe sürüm gösteriliyor.',
      theoryFallbackTr: 'Bu teori bölümü henüz çevrilmedi; İngilizce sürüm gösteriliyor.',
      run: 'Senaryoları çalıştır',
      running: 'Çalışıyor…',
      runHint: 'Aynı senaryoları her stack’te hatalı ve düzeltilmiş sürüme gönderir.',
      readOnly: 'Bu not bir karar / başvuru notu: sadece teori var, hatalı-düzeltilmiş kod yok.',
      broken: 'Hatalı',
      fixed: 'Düzeltilmiş',
      expand: 'Büyüt',
      close: 'Kapat',
      results: 'Sonuçlar',
      whatIf: 'Bunu yapmazsan',
      logs: 'Çıktı',
      scenario: 'Senaryo',
      handled: 'doğru ele alındı',
      notRunYet: 'Her sürümün aynı girdilerle ne yaptığını görmek için "Senaryoları çalıştır"a bas.',
      waiting: 'Diğer stack’ler bekleniyor (süreler tek tek ölçülüyor)…',
      legendGood: 'doğru ele alındı',
      legendBad: 'yanlış sonuç / sınırsız kaynak',
      legendCrash: 'çökme / yakalanmamış hata',
      modes: {
        live: ['● canlı', 'Canlı: kod gösterildiği gibi tarayıcında çalışır.'],
        sim: ['● simülasyon', 'Simülasyon: sunucu mantığı tarayıcında, bellek içi sahte veritabanı ve gecikmeyle çalışır. JavaScript semantiği Node ile aynı; I/O simüle edilir.'],
        recorded: ['kayıtlı çalıştırma', 'Kayıtlı: gerçek isteklerin tekrarı ({env}). "Koddan" işaretli hücreler ölçülmedi.'],
        derived: ['beklenen · koddan', 'Beklenen: gösterilen koddan ve framework’ün belgelenmiş davranışından çıkan sonuçlar. Hiçbir şey çalıştırılmadı.'],
      },
      fromCode: 'koddan, ölçülmedi',
      flowPlay: 'Oynat', flowStep: 'Adım', flowReset: 'Baştan', flowStepOf: 'Adım {i} / {n}', flowCount: '{n} tane',
      flowIdle: 'İzlemek için <strong>Oynat</strong>’a, adım adım ilerlemek için <strong>Adım</strong>’a bas. Önce hatalı sürüm, sonra düzeltilmiş sürüm oynar.',
      flowHowTo: {
        sequence: 'Nasıl okunur: her kutu sistemin bir parçası, her ok aralarındaki bir istek ya da cevap. Parantez içindeki sayı, örneğin "(100 tane)", o oktan aynı anda o kadar aynı istek ya da cevabın geçtiğini gösterir. Kutunun altındaki yazı o parçanın o anki durumu. Kırmızı/mor = sorun, yeşil = doğru davranış.',
        timeline: 'Nasıl okunur: zaman soldan sağa akıyor. Her satır bir iş kolu. Dolu çubuk = çalışıyor, kesikli çubuk = bekliyor. Dikey çizgi önemli bir anı işaretliyor.',
        chart: 'Nasıl okunur: çizgi, sağa doğru gittikçe bir değerin nasıl değiştiğini gösteriyor. Kırmızı kesikli çizgi aşılmaması gereken sınır.',
        board: 'Nasıl okunur: her büyük kutu veritabanının bir parçası (bir tablo sayfası, bir index, günlük, planın bir adımı). İçindeki her küçük hücre bir satır ya da bir kayıt. Mavi çerçeve veritabanının o an neye baktığını gösterir; üstteki sayılar o ana kadar yapılan işi toplar. Gri = okundu, yeşil = aradığımız, kırmızı = boşa iş ya da sorun, mavi = yeni yazıldı, üstü çizili = artık kimsenin görmediği eski kopya, kesikli = boş yer.',
      },
      runningMode: { live: 'Tarayıcında canlı çalışıyor…', sim: 'Simülasyon çalışıyor…', recorded: 'Kayıtlı çalıştırma oynatılıyor…', derived: 'Beklenen sonuçlar yükleniyor…' },
    },
  };

  const state = {
    lang: 'en',
    caseId: null,
    view: 'theory', // 'theory' or a topic id
    stack: {}, // topicKey -> stack id
    animated: {}, // log panes already animated once
    results: {}, // `${topicKey}:${stack}` -> { status, rows, error }
  };

  try {
    const saved = localStorage.getItem('rep-lang');
    state.lang = saved === 'tr' ? 'tr' : 'en';
  } catch { /* ignore */ }

  const t = () => UI[state.lang];
  /** Picks the current language from a { en, tr } value; plain strings pass through. */
  const L = (v) => (v && typeof v === 'object' && !Array.isArray(v) && ('en' in v || 'tr' in v) ? v[state.lang] ?? v.en ?? v.tr : v);

  /**
   * Bilingual code comments without duplicating code:
   *   // English comment ||| Türkçe yorum
   * renders the part for the current language.
   */
  function localizeCode(src) {
    return src.split('\n').map((line) => {
      const i = line.indexOf('|||');
      if (i < 0) return line;
      const left = line.slice(0, i).replace(/\s+$/, '');
      const right = line.slice(i + 3).trim();
      const close = (right.match(/\s*\*\/\}?\s*$/) || [''])[0];
      if (state.lang === 'en') return left + close;
      const m = left.match(/^(.*?(?:\/\/\/?|\{\/\*|\/\*|#)\s?)/);
      return m ? m[1] + right : line;
    }).join('\n');
  }

  // ---------------------------------------------------------------- modes
  const modeOf = (spec) => (spec.recorded ? 'recorded' : 'derived');
  const rowsOf = (spec) => spec.recorded || spec.derived || [];

  // ---------------------------------------------------------------- dom helpers
  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children)) if (c) node.append(c);
    return node;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Animated broken-vs-fixed sequence diagram from assets/flows (see assets/flow.js). */
  const flowFor = (caseId, flowId) => (window.PlaygroundFlow ? PlaygroundFlow.render(caseId, flowId, { L, ui: t() }) : null);

  function codeBlock(src, lang) {
    const code = el('code', { class: `language-${lang}` });
    code.textContent = localizeCode(src.trim());
    if (window.Prism) Prism.highlightElement(code);
    return el('pre', {}, [code]);
  }

  // ---------------------------------------------------------------- theme + language
  const root = document.documentElement;
  try {
    const saved = localStorage.getItem('rep-theme');
    if (saved) root.dataset.theme = saved;
  } catch { /* ignore */ }
  $('.theme-toggle').addEventListener('click', () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('rep-theme', root.dataset.theme); } catch { /* ignore */ }
    renderThemeLabel();
  });
  function renderThemeLabel() {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    $('.theme-toggle').textContent = dark ? 'Light' : 'Dark';
  }
  renderThemeLabel();

  function renderLangSwitch() {
    const box = $('.lang-switch');
    box.replaceChildren(...['en', 'tr'].map((lang) =>
      el('button', {
        type: 'button',
        'aria-pressed': String(state.lang === lang),
        text: lang.toUpperCase(),
        onclick: () => {
          state.lang = lang;
          try { localStorage.setItem('rep-lang', lang); } catch { /* ignore */ }
          render();
        },
      }),
    ));
  }

  // ---------------------------------------------------------------- routing (#01/theory, #01/parse)
  function readHash() {
    const [caseId, view] = location.hash.replace(/^#/, '').split('/');
    const c = CASES.find((x) => x.id === caseId) || CASES[0];
    const hasTheory = !!THEORY[c.id];
    const topic = c.topics.find((x) => x.id === view);
    state.caseId = c.id;
    state.view = topic ? topic.id : hasTheory || !c.topics.length ? 'theory' : c.topics[0].id;
  }
  function go(caseId, view) {
    history.replaceState(null, '', `#${caseId}/${view}`);
    readHash();
    render();
    window.scrollTo({ top: 0 });
  }

  // ---------------------------------------------------------------- code modal
  const modal = $('#code-modal');
  function openModal(title, panes) {
    modal.replaceChildren(
      el('div', { class: 'modal-head' }, [
        el('strong', { text: title }),
        el('button', { class: 'icon-btn', type: 'button', text: '✕ ' + t().close, onclick: () => modal.close() }),
      ]),
      el('div', { class: 'modal-body' }, panes.map((p) =>
        el('section', { class: `code-pane ${p.variant}` }, [
          el('header', { class: 'pane-head' }, [el('span', { class: `pill ${p.variant}`, text: p.label })]),
          codeBlock(p.src, p.lang),
        ]),
      )),
    );
    modal.showModal();
  }
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });

  // ---------------------------------------------------------------- sidebar
  // Groups collapse; a group's state is remembered per viewer. With no saved state,
  // only the group holding the current page is open.
  let navOpen = {};
  try { navOpen = JSON.parse(localStorage.getItem('rep-nav')) || {}; } catch { /* ignore */ }
  function renderNav() {
    const nav = $('.case-nav');
    nav.replaceChildren(el('div', { class: 'drawer-head' }, [
      el('strong', { text: t().menu }),
      el('button', { class: 'drawer-close', type: 'button', text: t().closeMenu, onclick: () => setDrawer(false) }),
    ]));
    const groups = [
      { id: 'robust', title: t().cases, sub: t().casesSub, items: CASES.filter((c) => !c.kind) },
      { id: 'db', title: t().dbTitle, sub: t().dbSub, items: CASES.filter((c) => c.kind === 'db') },
      { id: 'field', title: t().fieldNotes, sub: t().fieldSub, items: CASES.filter((c) => c.kind === 'field') },
    ];
    for (const g of groups) {
      if (!g.items.length) continue;
      const current = g.items.some((c) => c.id === state.caseId);
      const open = g.id in navOpen ? navOpen[g.id] : current;
      const bodyId = `nav-${g.id}`;
      nav.append(el('section', { class: `nav-group${open ? ' open' : ''}${current ? ' current' : ''}` }, [
        el('button', {
          class: 'nav-group-head',
          type: 'button',
          'aria-expanded': String(open),
          'aria-controls': bodyId,
          onclick: () => {
            navOpen[g.id] = !open;
            try { localStorage.setItem('rep-nav', JSON.stringify(navOpen)); } catch { /* ignore */ }
            renderNav();
          },
        }, [
          el('span', { class: 'nav-group-title', text: g.title }),
          el('span', { class: 'nav-count', text: String(g.items.length) }),
          el('span', { class: 'chev', 'aria-hidden': 'true' }),
        ]),
        el('div', { class: 'nav-group-body', id: bodyId, hidden: !open }, [
          g.sub ? el('p', { class: 'nav-sub', text: g.sub }) : null,
          ...g.items.map(navLink),
        ]),
      ]));
    }
  }
  function navLink(c) {
    return el('a', {
      class: 'case-link',
      href: `#${c.id}`,
      'aria-current': state.caseId === c.id ? 'page' : null,
      onclick: (e) => { e.preventDefault(); setDrawer(false); go(c.id, THEORY[c.id] || !c.topics.length ? 'theory' : c.topics[0].id); },
    }, [el('span', { class: 'num', text: c.num || c.id }), el('span', { text: L(c.title) })]);
  }

  // Mobile: the sidebar is a drawer opened from the top bar.
  function setDrawer(open) {
    document.body.classList.toggle('nav-open', open);
    $('.nav-toggle').setAttribute('aria-expanded', String(open));
    $('.nav-backdrop').hidden = !open;
    if (open) $('.case-nav .case-link[aria-current="page"]')?.scrollIntoView({ block: 'center' });
  }
  $('.nav-toggle').addEventListener('click', () => setDrawer(!document.body.classList.contains('nav-open')));
  $('.nav-backdrop').addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) setDrawer(false); });

  // ---------------------------------------------------------------- main
  function render() {
    document.documentElement.lang = state.lang;
    $('.brand-sub').textContent = t().tagline;
    $('.nav-toggle').textContent = t().menu;
    renderLangSwitch();
    renderNav();

    const c = CASES.find((x) => x.id === state.caseId);
    document.title = `${c.id} ${L(c.title)} · Software Engineering Playground`;

    const tabs = [];
    if (THEORY[c.id]) tabs.push({ id: 'theory', label: t().theory });
    const eyebrow = c.kind === 'field'
      ? t().fieldEyebrow.replace('{id}', c.id).replace('{weeks}', `${c.weeks.length > 1 ? t().weeksPl : t().weeks} ${c.weeks.join(' + ')}`).toUpperCase()
      : c.kind === 'db' ? t().dbEyebrow.replace('{n}', c.num)
      : `CASE ${c.id}`;
    c.topics.forEach((tp, i) => tabs.push({ id: tp.id, label: L(tp.title), idx: String(i + 1).padStart(2, '0') }));

    $('#main').replaceChildren(
      el('section', { class: 'case-head' }, [
        el('div', { class: 'eyebrow', text: eyebrow }),
        el('h1', { text: L(c.title) }),
        el('p', { class: 'summary', html: L(c.summary) }),
        el('p', { class: 'rule', html: L(c.rule) }),
      ]),
      el('div', { class: 'topic-tabs', role: 'tablist' }, tabs.map((tab) =>
        el('button', {
          class: `topic-tab ${tab.id === 'theory' ? 'theory-tab' : ''}`,
          role: 'tab',
          'aria-selected': String(tab.id === state.view),
          onclick: () => go(c.id, tab.id),
        }, [tab.idx ? el('span', { class: 'idx', text: tab.idx }) : null, tab.label]),
      )),
      state.view === 'theory' ? renderTheory(c) : renderTopic(c, c.topics.find((x) => x.id === state.view)),
    );
  }

  function renderTheory(c) {
    const th = THEORY[c.id];
    let md = th[state.lang];
    let notice = null;
    if (!md) {
      md = th.en || th.tr;
      notice = state.lang === 'en' ? t().theoryFallback : t().theoryFallbackTr;
    }
    const body = el('article', { class: 'theory' });
    body.innerHTML = window.marked ? marked.parse(md) : '<pre>' + md.replace(/</g, '&lt;') + '</pre>';
    body.querySelectorAll('pre code').forEach((code) => {
      const lang = (code.className.match(/language-(\w+)/) || [])[1];
      if (!lang) code.className = 'language-none';
      if (window.Prism) Prism.highlightElement(code);
    });
    body.querySelectorAll('[data-flow]').forEach((n) => { const f = flowFor(c.id, n.dataset.flow); if (f) n.replaceWith(f); });
    body.querySelectorAll('table').forEach((tbl) => tbl.replaceWith(el('div', { class: 'table-wrap' }, [tbl.cloneNode(true)])));

    return el('section', { class: 'theory-wrap' }, [
      notice ? el('p', { class: 'notice', text: notice }) : null,
      body,
      c.topics.length
        ? el('button', { class: 'run', type: 'button', text: t().toPlayground, onclick: () => go(c.id, c.topics[0].id) })
        : el('p', { class: 'notice', text: t().readOnly }),
    ]);
  }

  function renderTopic(c, topic) {
    const topicKey = `${c.id}/${topic.id}`;
    const own = stacksOf(topic);
    const stackId = own.includes(state.stack[topicKey]) ? state.stack[topicKey] : own[0];
    const spec = topic.stacks[stackId];
    const anyRunning = own.some((s) => ['running', 'queued'].includes(state.results[`${topicKey}:${s}`]?.status));

    const panes = ['broken', 'fixed'].map((variant) => ({
      variant,
      label: (variant === 'broken' ? '✗ ' : '✓ ') + t()[variant],
      src: L(spec[variant]),
      lang: spec.lang,
    }));

    const modes = new Set(Object.values(topic.stacks).map(modeOf));
    const legend = [
      el('span', {}, [el('i', { style: 'background:var(--good)' }), t().legendGood]),
      el('span', {}, [el('i', { style: 'background:var(--bad)' }), t().legendBad]),
      el('span', {}, [el('i', { style: 'background:var(--crash)' }), t().legendCrash]),
      ...[...modes].map((m) => el('span', { text: t().modes[m][1].replace('{env}', c.recordedOn || '') })),
    ];

    return el('section', { class: 'topic', role: 'tabpanel' }, [
      el('h2', { text: L(topic.title) }),
      el('p', { class: 'problem', html: L(topic.problem) }),
      renderWhatIf(c, topic),
      flowFor(c.id, topic.id),

      el('div', { class: 'stack-switch', role: 'tablist' }, own.map((id) => [id, STACKS[id]]).map(([id, meta]) =>
        el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(id === stackId),
          onclick: () => { state.stack[topicKey] = id; render(); },
        }, [el('span', { class: 'stack-dot', style: `background:${meta.color}` }), meta.label, el('span', { class: 'mode-tag', text: t().modes[modeOf(topic.stacks[id])][0] })]),
      )),

      el('div', { class: 'file-line' }, [el('code', { text: spec.file })]),
      el('div', { class: 'code-grid' }, panes.map((p) =>
        el('section', { class: `code-pane ${p.variant}` }, [
          el('header', { class: 'pane-head' }, [
            el('span', { class: `pill ${p.variant}`, text: p.label }),
            el('button', {
              class: 'icon-btn',
              type: 'button',
              title: t().expand,
              text: '⤢ ' + t().expand,
              onclick: () => openModal(`${STACKS[stackId].label} · ${spec.file}`, panes),
            }),
          ]),
          codeBlock(p.src, p.lang),
        ]),
      )),

      el('div', { class: 'toolbar' }, [
        el('button', { class: 'run', type: 'button', disabled: anyRunning, onclick: () => runTopic(c, topic, topicKey) }, [
          el('span', { 'aria-hidden': 'true', text: '▶' }), ' ' + (anyRunning ? t().running : t().run),
        ]),
        el('span', { class: 'hint', text: t().runHint }),
      ]),
      renderLogs(c, topic, topicKey, stackId),
      renderSummary(topic, topicKey, stackId),
      renderResults(c, topic, topicKey, stackId),

      topic.takeaways?.length
        ? el('div', { class: 'takeaways' }, topic.takeaways.map((tk) =>
            el('div', { class: 'takeaway' }, [el('h3', { text: L(tk.title) }), el('p', { html: L(tk.text) })]),
          ))
        : null,
      el('div', { class: 'legend' }, legend),
    ]);
  }

  function renderWhatIf(c, topic) {
    const notes = EXTRAS[c.id]?.[topic.id]?.whatIf;
    if (!notes?.length) return null;
    return el('aside', { class: 'whatif' }, [
      el('h3', { text: t().whatIf }),
      el('ul', {}, notes.map((n) => el('li', { html: L(n) }))),
    ]);
  }

  /**
   * Terminal-style output for the selected stack. Line prefixes:
   *   "> " request/command   "i " info   "w " warning   "e " error   "# " comment (may be "EN ||| TR")
   */
  function renderLogs(c, topic, topicKey, stackId) {
    const logs = EXTRAS[c.id]?.[topic.id]?.logs?.[stackId];
    const r = state.results[`${topicKey}:${stackId}`];
    if (!logs || r?.status !== 'done') return null;
    const animKey = `${topicKey}:${stackId}`;
    const animate = !state.animated[animKey];
    state.animated[animKey] = true;

    const pane = (variant) => {
      const lines = (logs[variant] || []).map((raw, i) => {
        const m = raw.match(/^([>iwe#]) /);
        const kind = m ? { '>': 'req', i: 'info', w: 'warn', e: 'err', '#': 'note' }[m[1]] : /^(fail|crit)/.test(raw) ? 'err' : /^warn/.test(raw) ? 'warn' : 'info';
        let text = m ? raw.slice(2) : raw;
        if (kind === 'note' && text.includes('|||')) {
          const [en, tr] = text.split('|||');
          text = (state.lang === 'tr' ? tr : en).trim();
        }
        return el('div', {
          class: `log-line ${kind}`,
          style: animate ? `animation-delay:${i * 140}ms` : 'animation:none',
        }, [el('span', { class: 'log-prefix', text: { req: '$', info: '›', warn: '!', err: '✗', note: '#' }[kind] }), text]);
      });
      return el('section', { class: `terminal ${variant}` }, [
        el('header', { class: 'term-head' }, [
          el('span', { class: 'dots', html: '<i></i><i></i><i></i>' }),
          el('span', { text: `${STACKS[stackId].label} · ${variant === 'broken' ? '✗ ' + t().broken : '✓ ' + t().fixed}` }),
        ]),
        el('div', { class: 'term-body' }, lines),
      ]);
    };
    return el('div', { class: 'logs' }, [
      el('div', { class: 'results-title', text: t().logs }),
      el('div', { class: 'log-grid' }, [pane('broken'), pane('fixed')]),
    ]);
  }

  /** One chip per stack: broken score → fixed score. Click to switch. */
  function renderSummary(topic, topicKey, current) {
    const chips = stacksOf(topic).map((id) => [id, STACKS[id]]).map(([id, meta]) => {
      const r = state.results[`${topicKey}:${id}`];
      let score = '—';
      if (r?.status === 'done') {
        const b = r.rows.filter((x) => x.broken.tone === 'good').length;
        const f = r.rows.filter((x) => x.fixed.tone === 'good').length;
        score = `${b}/${r.rows.length} → ${f}/${r.rows.length}`;
      } else if (r) score = '…';
      return el('button', {
        type: 'button',
        class: `chip ${id === current ? 'active' : ''}`,
        onclick: () => { state.stack[topicKey] = id; render(); },
      }, [el('span', { class: 'stack-dot', style: `background:${meta.color}` }), meta.label, el('strong', { text: score })]);
    });
    return el('div', { class: 'summary-chips' }, chips);
  }

  function renderResults(c, topic, topicKey, stackId) {
    const spec = topic.stacks[stackId];
    const mode = modeOf(spec);
    const r = state.results[`${topicKey}:${stackId}`];
    const box = el('div', { class: 'results', 'aria-live': 'polite' });

    if (!r) {
      box.append(el('div', { class: 'results-empty', text: t().notRunYet }));
      return box;
    }
    if (r.status === 'running' || r.status === 'queued') {
      box.append(el('div', { class: 'running' }, [el('span', { class: 'spinner' }), r.status === 'queued' ? t().waiting : t().runningMode[mode]]));
      return box;
    }
    if (r.status === 'error') {
      box.append(el('div', { class: 'cell crash', text: r.error }));
      return box;
    }

    const b = r.rows.filter((x) => x.broken.tone === 'good').length;
    const f = r.rows.filter((x) => x.fixed.tone === 'good').length;
    const icon = (tone) => (tone === 'good' ? '✓' : tone === 'crash' ? '✗' : '✗');
    const cell = (o, derivedColumn) => el('td', { class: `cell ${o.tone}` }, [
      el('span', { class: 'cell-icon', text: icon(o.tone) }),
      el('div', {}, [
        el('div', { class: 'cell-text', html: L(o.text) }),
        o.metric ? el('div', { class: 'metric', text: L(o.metric) }) : null,
        o.derived && !derivedColumn ? el('div', { class: 'derived', text: t().fromCode }) : null,
      ]),
    ]);

    box.append(
      el('div', { class: 'results-head' }, [
        el('span', { class: 'results-title', text: `${t().results} · ${STACKS[stackId].label}` }),
        el('span', { class: 'score-line' }, [
          el('span', { class: 'score bad-score', text: `${t().broken}: ${b}/${r.rows.length}` }),
          el('span', { class: 'score good-score', text: `${t().fixed}: ${f}/${r.rows.length}` }),
          el('span', { class: 'provenance', text: t().modes[mode][0] }),
        ]),
      ]),
      el('table', { class: 'rtable' }, [
        el('thead', {}, [el('tr', {}, [
          el('th', { text: t().scenario }),
          el('th', { class: 'th-broken', text: '✗ ' + t().broken }),
          el('th', { class: 'th-fixed', text: '✓ ' + t().fixed }),
        ])]),
        el('tbody', {}, r.rows.map((row, i) =>
          el('tr', { style: `animation-delay:${i * 80}ms` }, [
            el('th', { scope: 'row', html: L(row.title) }),
            cell(row.broken, mode === 'derived'),
            cell(row.fixed, mode === 'derived'),
          ]),
        )),
      ]),
    );
    return box;
  }

  // ---------------------------------------------------------------- run
  // Nothing is executed: the button reveals the pre-written results of each stack.
  async function runTopic(c, topic, topicKey) {
    const refresh = () => { if (state.caseId === c.id && state.view === topic.id) render(); };
    const stacks = stacksOf(topic);
    for (const s of stacks) {
      state.results[`${topicKey}:${s}`] = { status: 'running' };
      delete state.animated[`${topicKey}:${s}`]; // replay the log animation on every run
    }
    render();
    await Promise.all(stacks.map(async (s, i) => {
      await sleep(300 + i * 150);
      state.results[`${topicKey}:${s}`] = { status: 'done', rows: rowsOf(topic.stacks[s]) };
      refresh();
    }));
  }

  // ---------------------------------------------------------------- boot
  if (!CASES.length) {
    $('#main').textContent = 'No cases loaded.';
    return;
  }
  readHash();
  render();
  window.addEventListener('hashchange', () => { readHash(); render(); });
})();
