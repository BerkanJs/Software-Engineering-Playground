/* Animated sequence diagrams: who calls whom, what gets stored where. Broken vs fixed side by side.
 * One engine for every case; each case only adds data in assets/flows/flows-NN.js:
 *
 *   window.PLAYGROUND_FLOWS['08'] = {
 *     stampede: {
 *       title,                                   // optional
 *       actors: [{ id, label, state? }],         // columns, left to right; state = badge under the name
 *       broken: { intro?, steps: [...], result?: { tone, text } },
 *       fixed:  { ... },
 *     },
 *   };
 *   step: { from, to, label, n?, tone?: 'good' | 'bad' | 'crash', note?, state?: { actorId: text | { text, tone } } }
 *     from === to draws a box on that actor's lifeline (an internal action, e.g. "acquire lock").
 *     n shows "(n of them)" after the label: that many identical requests / answers at once.
 *     lost: true stops the arrow halfway with a ✗ (a response that never arrives, a cancelled request).
 *   All texts are plain strings or { en, tr }.
 *
 * Other drawing types: set `type: 'timeline'` or `type: 'chart'` on a flow (see buildTimeline / buildChart).
 *
 * Usage: in theory markdown <div data-flow="stampede"></div>; in a topic tab it shows up when flowId === topic id. */
(function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const COL = 160;      // width of one actor column (SVG units)
  const HEAD = 74;      // actor boxes + state badges
  const ROW = 44;       // height of one step
  const MOVE_MS = 650;  // arrow draw / dot travel time
  const TONES = ['plain', 'good', 'bad', 'crash'];
  let uid = 0;

  const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const escapeHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function svgEl(tag, attrs = {}, text) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) n.setAttribute(k, v);
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function htmlEl(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  /** Sequence diagram for one variant. Every step starts hidden; show(i) reveals step i. */
  function buildSequence(flow, variant, L, ui = {}) {
    // "100" alone on an arrow was unclear; say it in words: "GET /checkout (100 of them)".
    const countText = (n) => (n ? ` (${(ui.flowCount || '{n}×').replace('{n}', n.toLocaleString(document.documentElement.lang || 'en'))})` : '');
    const spec = flow[variant];
    const actors = flow.actors;
    const W = actors.length * COL;
    const H = HEAD + spec.steps.length * ROW + 14;
    const id = `flow${++uid}`;
    const xOf = (actorId) => {
      const i = actors.findIndex((a) => a.id === actorId);
      if (i < 0) throw new Error(`flow: unknown actor "${actorId}"`);
      return i * COL + COL / 2;
    };

    const root = svgEl('svg', { class: 'flow-svg seq', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': actors.map((a) => L(a.label)).join(' · ') });
    root.style.maxWidth = `${Math.round(W * 1.15)}px`; // few actors: don't blow the text up
    const defs = svgEl('defs');
    for (const tone of TONES) {
      const m = svgEl('marker', { id: `${id}-${tone}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
      m.append(svgEl('path', { d: 'M0,0 L10,5 L0,10 z', class: `fs-fill-${tone}` }));
      defs.append(m);
    }
    root.append(defs);

    const states = {};
    for (const a of actors) {
      const x = xOf(a.id);
      root.append(
        svgEl('line', { class: 'fs-life', x1: x, y1: HEAD - 4, x2: x, y2: H - 4 }),
        svgEl('rect', { class: 'fs-actor', x: x - COL / 2 + 8, y: 4, width: COL - 16, height: 32, rx: 8 }),
        svgEl('text', { class: 'fs-actor-label', x, y: 26 }, L(a.label)),
      );
      states[a.id] = svgEl('text', { class: 'fs-state', x, y: 58, 'data-x': x });
      root.append(states[a.id]);
    }

    const steps = spec.steps.map((st, i) => {
      const y = HEAD + i * ROW + ROW / 2 + 6;
      const tone = TONES.includes(st.tone) ? st.tone : 'plain';
      const label = L(st.label) || '';
      const g = svgEl('g', { class: `fs-step fs-${tone}` });
      const x1 = xOf(st.from);
      const x2 = xOf(st.to);
      const step = { st, g, line: null, dot: null, dx: 0, marker: `url(#${id}-${tone})` };

      if (x1 === x2) {
        const w = Math.min(W - 4, 20 + label.length * 8.2);
        const cx = Math.min(Math.max(x1, w / 2 + 2), W - w / 2 - 2); // keep boxes on the edge columns inside
        g.append(
          svgEl('rect', { class: 'fs-self', x: cx - w / 2, y: y - 14, width: w, height: 24, rx: 6 }),
          svgEl('text', { class: 'fs-self-label', x: cx, y: y + 2 }, label),
        );
      } else {
        const dir = Math.sign(x2 - x1);
        const a = x1 + dir * 6;
        const b = st.lost ? x1 + (x2 - x1) * 0.55 : x2 - dir * 8;
        const len = Math.abs(b - a);
        step.line = svgEl('line', { class: 'fs-arrow', x1: a, y1: y, x2: b, y2: y });
        step.line.style.strokeDasharray = len;
        step.line.style.strokeDashoffset = len;
        const half = ((label.length + countText(st.n).length) * 8.1) / 2 + 2; // keep long labels inside
        const lx = Math.min(Math.max(st.lost ? (a + b) / 2 : (x1 + x2) / 2, half), W - half);
        const text = svgEl('text', { class: 'fs-label', x: lx, y: y - 7 });
        text.append(document.createTextNode(label));
        if (st.n) text.append(svgEl('tspan', { class: 'fs-n' }, countText(st.n)));
        step.dot = svgEl('circle', { class: 'fs-dot', cx: a, cy: y, r: st.n > 1 ? 6 : 4.5 });
        step.dx = b - a;
        g.append(step.line, text, step.dot);
        if (st.lost) {
          step.marker = null;
          g.append(svgEl('text', { class: 'fs-x', x: b + dir * 9, y: y + 5 }, '✗'));
        }
      }
      root.append(g);
      return step;
    });

    const setState = (actorId, v) => {
      const node = states[actorId];
      if (!node) return;
      const obj = v && typeof v === 'object' && 'text' in v ? v : { text: v };
      const text = L(obj.text) || '';
      const half = (text.length * 7.9) / 2 + 2; // keep long badges on the edge columns inside
      node.textContent = text;
      node.setAttribute('x', Math.min(Math.max(+node.dataset.x, half), W - half));
      node.setAttribute('class', `fs-state ${obj.tone || ''}`);
    };

    function reset() {
      for (const { g, line, dot } of steps) {
        g.classList.remove('on', 'arrived', 'current');
        if (line) {
          line.style.transition = 'none';
          line.style.strokeDashoffset = line.style.strokeDasharray;
          line.removeAttribute('marker-end');
        }
        dot?.getAnimations?.().forEach((an) => an.cancel());
      }
      for (const a of actors) setState(a.id, a.state || '');
    }

    const nameOf = (id) => L(actors.find((a) => a.id === id)?.label) || id;
    const autoCaption = (st) => (st.from === st.to
      ? `${nameOf(st.from)}: ${L(st.label)}`
      : `${nameOf(st.from)} → ${nameOf(st.to)}: ${L(st.label)}${countText(st.n)}`);

    async function show(i) {
      const { st, g, line, dot, dx, marker } = steps[i];
      steps.forEach((s) => s.g.classList.remove('current'));   // earlier steps fade, this one stands out
      g.classList.add('current');
      const ms = reduced() ? 0 : MOVE_MS;
      g.classList.add('on');
      if (line) {
        line.style.transition = `stroke-dashoffset ${ms}ms ease`;
        line.style.strokeDashoffset = '0';
        if (ms && dot.animate) {
          await dot.animate(
            [
              { transform: 'translateX(0)', opacity: 1 },
              { transform: `translateX(${dx}px)`, opacity: 1, offset: 0.85 },
              { transform: `translateX(${dx}px)`, opacity: 0 },
            ],
            { duration: ms, easing: 'ease-in-out', fill: 'forwards' },
          ).finished.catch(() => {});
        }
        if (marker) line.setAttribute('marker-end', marker);
        g.classList.add('arrived');
      }
      if (st.state) for (const [actorId, v] of Object.entries(st.state)) setState(actorId, v);
      return { ...st, auto: autoCaption(st) };
    }

    return { root, count: steps.length, reset, show };
  }

  const estW = (text, px = 8) => String(text).length * px; // rough text width in SVG units (monospace-ish)
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

  /**
   * Timeline: lanes over time (event loop, network waterfall, renders).
   *   flow: { type: 'timeline', lanes: [{ id, label }], end, unit?: 'ms', ticks? }   (a variant may override lanes / end / ticks)
   *   step: a block { lane, start, end, label, tone, wait? }  or  { blocks: [ ...blocks ] },
   *         optionally with marker: { at, label, tone, row?: 0 | 1 }, and note.
   *   wait: true draws a dashed "waiting" block.
   */
  function buildTimeline(flow, variant, L) {
    const spec = flow[variant];
    const lanes = spec.lanes || flow.lanes;
    const end = spec.end || flow.end;
    const unit = flow.unit || 'ms';
    const LABEL_W = 150, PLOT_W = 560, LANE_H = 38, TOP = 30;
    const plotBottom = TOP + lanes.length * LANE_H;
    const W = LABEL_W + PLOT_W + 16;
    const H = plotBottom + 46;
    const xOf = (t) => LABEL_W + (clamp(t, 0, end) / end) * PLOT_W;
    const laneTop = (id) => {
      const i = lanes.findIndex((l) => l.id === id);
      if (i < 0) throw new Error(`flow: unknown lane "${id}"`);
      return TOP + i * LANE_H;
    };
    const fmt = (t) => (unit === 'ms' && t >= 1000 ? `${+(t / 1000).toFixed(1)} s` : `${t} ${unit}`);

    const root = svgEl('svg', { class: 'flow-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': lanes.map((l) => L(l.label)).join(' · ') });
    root.style.maxWidth = '860px';
    lanes.forEach((l, i) => {
      root.append(
        svgEl('rect', { class: `fs-lane ${i % 2 ? 'odd' : ''}`, x: LABEL_W, y: TOP + i * LANE_H, width: PLOT_W, height: LANE_H }),
        svgEl('text', { class: 'fs-lane-label', x: LABEL_W - 10, y: TOP + i * LANE_H + LANE_H / 2 + 4 }, L(l.label)),
      );
    });
    for (const t of spec.ticks || flow.ticks || [0, end / 2, end]) {
      const x = xOf(t);
      root.append(
        svgEl('line', { class: 'fs-grid', x1: x, y1: TOP - 4, x2: x, y2: plotBottom }),
        svgEl('text', { class: 'fs-tick', x: clamp(x, LABEL_W + 20, W - 30), y: TOP - 10 }, fmt(t)),
      );
    }

    const steps = spec.steps.map((st) => {
      const g = svgEl('g', { class: 'fs-step' });
      const rects = [];
      for (const b of st.blocks || (st.lane ? [st] : [])) {
        const tone = TONES.includes(b.tone) ? b.tone : 'plain';
        const x = xOf(b.start);
        const w = Math.max(3, xOf(b.end) - x);
        const y = laneTop(b.lane) + 7;
        const rect = svgEl('rect', { class: `fs-block fs-${tone}${b.wait ? ' fs-wait' : ''}`, x, y, width: w, height: LANE_H - 14, rx: 4 });
        g.append(rect);
        rects.push(rect);
        const label = L(b.label);
        if (label) {
          const lw = estW(label, 7.2);
          const inside = lw + 12 < w;
          const lx = inside ? x + 6 : x + w + 6 + lw > W ? x - 6 : x + w + 6;
          const anchor = !inside && lx < x ? 'end' : 'start';
          g.append(svgEl('text', { class: `fs-block-label${inside ? '' : ` out fs-${tone}`}`, x: lx, y: y + (LANE_H - 14) / 2 + 4, 'text-anchor': anchor }, label));
        }
      }
      if (st.marker) {
        const m = st.marker;
        const tone = TONES.includes(m.tone) ? m.tone : 'plain';
        const x = xOf(m.at);
        const label = L(m.label) || '';
        const half = estW(label, 7.6) / 2;
        g.append(
          svgEl('line', { class: `fs-marker fs-${tone}`, x1: x, y1: TOP - 4, x2: x, y2: plotBottom + 6 }),
          svgEl('text', { class: `fs-marker-label fs-${tone}`, x: clamp(x, LABEL_W + half, W - half - 2), y: plotBottom + 22 + (m.row ? 16 : 0) }, label),
        );
      }
      root.append(g);
      return { st, g, rects };
    });

    return {
      root,
      count: steps.length,
      reset() {
        for (const { g, rects } of steps) {
          g.classList.remove('on');
          rects.forEach((r) => r.getAnimations?.().forEach((an) => an.cancel()));
        }
      },
      async show(i) {
        const { st, g, rects } = steps[i];
        g.classList.add('on');
        const ms = reduced() ? 0 : MOVE_MS;
        if (ms && rects.length && rects[0].animate) {
          await Promise.all(rects.map((r) => r.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms, easing: 'ease-out' }).finished.catch(() => {})));
        }
        const parts = (st.blocks || (st.lane ? [st] : [])).map((b) => L(b.label)).concat(st.marker ? [L(st.marker.label)] : []);
        return { ...st, auto: parts.filter(Boolean).join(' · ') };
      },
    };
  }

  /**
   * Line chart that grows step by step (memory over time, listener count, frame times).
   *   flow: { type: 'chart', xMax, yMax, xUnit, yUnit, xLabel?, limit?: { y, label } }
   *   step: { to: [[x, y], ...], tone?, label?, note? }: the line continues from the previous point
   *         (or the variant's start, default [0, 0]) through `to`; label is written at the last point.
   */
  function buildChart(flow, variant, L) {
    const spec = flow[variant];
    const W = 726, H = 290, PL = 74, PR = 20, PT = 22, PB = 46;
    const sx = (x) => PL + (x / flow.xMax) * (W - PL - PR);
    const sy = (y) => PT + (1 - clamp(y, 0, flow.yMax) / flow.yMax) * (H - PT - PB);

    const root = svgEl('svg', { class: 'flow-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': L(flow.xLabel) || '' });
    root.style.maxWidth = '820px';
    for (const v of [0, flow.yMax / 2, flow.yMax]) {
      root.append(
        svgEl('line', { class: 'fs-grid', x1: PL, y1: sy(v), x2: W - PR, y2: sy(v) }),
        svgEl('text', { class: 'fs-tick end', x: PL - 8, y: sy(v) + 4 }, `${v} ${flow.yUnit || ''}`.trim()),
      );
    }
    for (const v of [0, flow.xMax / 2, flow.xMax]) {
      root.append(svgEl('text', { class: 'fs-tick', x: clamp(sx(v), PL + 10, W - PR - 24), y: H - PB + 18 }, `${v} ${flow.xUnit || ''}`.trim()));
    }
    if (flow.xLabel) root.append(svgEl('text', { class: 'fs-axis-title', x: (PL + W - PR) / 2, y: H - 6 }, L(flow.xLabel)));
    if (flow.limit) {
      const y = sy(flow.limit.y);
      root.append(
        svgEl('line', { class: 'fs-limit', x1: PL, y1: y, x2: W - PR, y2: y }),
        svgEl('text', { class: 'fs-limit-label', x: PL + 6, y: y - 6 }, L(flow.limit.label)),
      );
    }

    let prev = spec.start || [0, 0];
    const steps = spec.steps.map((st) => {
      const tone = TONES.includes(st.tone) ? st.tone : 'plain';
      const pts = [prev, ...st.to].map(([x, y]) => [sx(x), sy(y)]);
      prev = st.to[st.to.length - 1];
      let len = 0;
      for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      const g = svgEl('g', { class: `fs-step fs-${tone}` });
      const line = svgEl('polyline', { class: 'fs-line', points: pts.map((p) => p.join(',')).join(' ') });
      line.style.strokeDasharray = len;
      line.style.strokeDashoffset = len;
      const [ex, ey] = pts[pts.length - 1];
      g.append(line, svgEl('circle', { class: 'fs-end', cx: ex, cy: ey, r: 4 }));
      const label = L(st.label);
      if (label) {
        const half = estW(label, 7.6) / 2;
        g.append(svgEl('text', { class: 'fs-point-label', x: clamp(ex, PL + half, W - PR - half), y: ey < PT + 24 ? ey + 20 : ey - 10 }, label));
      }
      root.append(g);
      return { st, g, line };
    });

    return {
      root,
      count: steps.length,
      reset() {
        for (const { g, line } of steps) {
          g.classList.remove('on');
          line.style.transition = 'none';
          line.style.strokeDashoffset = line.style.strokeDasharray;
        }
      },
      async show(i) {
        const { st, g, line } = steps[i];
        const ms = reduced() ? 0 : MOVE_MS * 1.4;
        g.classList.add('on');
        line.style.transition = `stroke-dashoffset ${ms}ms ease-in-out`;
        line.style.strokeDashoffset = '0';
        if (ms) await wait(ms);
        return { ...st, auto: L(st.label) || '' };
      },
    };
  }

  const RENDERERS = { sequence: buildSequence, timeline: buildTimeline, chart: buildChart };
  const isWide = (flow) => (flow.type || 'sequence') !== 'sequence' || flow.actors.length >= 4;

  /**
   * One side (broken or fixed): caption (step counter + explanation) above the drawing, and a step player.
   * Same for every drawing type. next() resolves to the text now shown, or null when there are no steps left.
   */
  function buildPane(flow, variant, L, ui) {
    const spec = flow[variant];
    const r = RENDERERS[flow.type || 'sequence'](flow, variant, L, ui);
    const counter = htmlEl('span', 'flow-counter');
    const note = htmlEl('p', 'flow-note');
    const caption = htmlEl('div', 'flow-caption');
    caption.append(counter, note);
    const head = htmlEl('header', 'pane-head');
    head.append(htmlEl('span', `pill ${variant}`, (variant === 'broken' ? '✗ ' : '✓ ') + ui[variant]));
    const el = htmlEl('section', `flow-pane ${variant}`);
    el.append(head, caption, r.root);

    let i = 0;
    const setNote = (html, tone) => {
      note.className = `flow-note${tone ? ` result ${tone}` : ''}`;
      note.innerHTML = html || '';
      counter.textContent = i ? ui.flowStepOf.replace('{i}', i).replace('{n}', r.count) : '';
    };
    function reset() {
      i = 0;
      r.reset();
      el.classList.add('idle');
      el.classList.remove('done');
      setNote(L(spec.intro) || ui.flowIdle);
    }
    async function next() {
      if (i >= r.count) return null;
      el.classList.remove('idle');
      const st = await r.show(i++);
      const last = i === r.count;
      // The last step shows its own note first; the result follows after a reading pause (see render).
      // Every step gets a caption: its own note, or an automatic one built from the drawing ("A → B: label").
      if (st?.note) setNote(L(st.note));
      else if (st?.auto) setNote(escapeHtml(st.auto));
      else setNote(i === 1 ? '' : note.innerHTML);
      if (last) el.classList.add('done');
      return note.textContent;
    }
    function showResult() {
      if (spec.result) setNote(L(spec.result.text), spec.result.tone);
      return note.textContent;
    }

    reset();
    return { el, reset, next, showResult, finished: () => i >= r.count };
  }

  /** How long to leave a caption on screen: about a quarter second per word, 1.6–6 s. */
  const dwell = (text) => (reduced() ? 300 : Math.max(1_600, Math.min(6_000, String(text || '').split(/\s+/).length * 280)));

  /**
   * @param {string} caseId  e.g. '08'
   * @param {string} flowId  e.g. 'stampede'
   * @param {{ L: (v:any)=>string, ui: { broken, fixed, flowPlay, flowStep, flowReset, flowIdle } }} ctx
   * @returns {HTMLElement|null}
   */
  function render(caseId, flowId, { L, ui }) {
    const flow = window.PLAYGROUND_FLOWS?.[caseId]?.[flowId];
    if (!flow) return null;
    const panes = ['broken', 'fixed'].filter((v) => flow[v]).map((v) => buildPane(flow, v, L, ui));
    const fig = htmlEl('figure', isWide(flow) ? 'flow flow-wide' : 'flow');
    let run = 0; // bumping it cancels a running play()

    // One side at a time: the broken story to the end, then the fixed one, with time to read each caption.
    async function play() {
      const mine = ++run;
      panes.forEach((p) => p.reset());
      await wait(300);
      for (const p of panes) {
        while (mine === run && fig.isConnected) {
          const text = await p.next();
          if (text === null) break;
          await wait(dwell(text));
        }
        if (mine !== run || !fig.isConnected) return;
        await wait(dwell(p.showResult()));
      }
    }
    // Step: advance the first side that isn't finished; when a side ends, its result is shown.
    async function step() {
      run++;
      const p = panes.find((x) => !x.finished());
      if (!p) return;
      await p.next();
      if (p.finished()) setTimeout(() => p.showResult(), dwell(''));
    }
    const btn = (text, onclick, cls) => {
      const b = htmlEl('button', cls, text);
      b.type = 'button';
      b.addEventListener('click', onclick);
      return b;
    };

    const ctrls = htmlEl('div', 'flow-ctrls');
    ctrls.append(
      btn('▶ ' + ui.flowPlay, play, 'primary'),
      btn('⏭ ' + ui.flowStep, step),
      btn('↺ ' + ui.flowReset, () => { run++; panes.forEach((p) => p.reset()); }),
    );
    const head = htmlEl('figcaption', 'flow-head');
    head.append(htmlEl('span', 'flow-title', L(flow.title) || ''), ctrls);
    const howTo = htmlEl('p', 'flow-howto', 'ⓘ ' + (ui.flowHowTo?.[flow.type || 'sequence'] || ''));
    const grid = htmlEl('div', 'flow-grid');
    grid.append(...panes.map((p) => p.el));
    fig.append(head, howTo, grid);
    // No autoplay: the reader starts it (Play) or walks through it (Step) when ready.
    return fig;
  }

  window.PlaygroundFlow = {
    has: (caseId, flowId) => !!window.PLAYGROUND_FLOWS?.[caseId]?.[flowId],
    render,
  };
})();
