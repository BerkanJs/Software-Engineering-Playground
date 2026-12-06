# Software Engineering Playground

**Broken vs fixed, side by side.** The same bug and the same fix, written in NestJS, .NET and React,
with the results of hitting both versions with the same hostile inputs.

**Live:** _link coming soon_

This is my engineering notebook in a form you can browse. Each topic starts with the theory, then shows
a naive implementation next to a defended one and what actually happens to each: status codes, what
ended up in the database, response sizes, memory, latency. Some of it is planned study, some of it is
problems I ran into at work and wrote up the week they happened.

It is a static site: no build step, no server, no install. Open `index.html` and it works.

## What you'll find on each page

- **Theory**: the concept in plain language, with the terms you'd use in a design review.
- **Playground**: one tab per topic. Broken and fixed code side by side, switchable between
  NestJS, .NET and React. Any block opens full screen.
- **Run scenarios**: a results table, one row per input, showing how each version behaved.
- **If you skip this**: what goes wrong in production, and the log lines you'd see.
- **Animated flows**: step-by-step diagrams for the topics where timing is the whole story
  (races, retries, backpressure, stampedes). You can play them or go one step at a time.
- **English / Türkçe**: every page is available in both. English is the default.

## Tracks

| Track | Status |
|---|---|
| **Robust Engineering**: defensive code, failure handling, performance, security | Complete, 17 cases |
| **Field notes**: real incidents from my work | Ongoing, 16 notes |
| **AWS** | Planned |
| **System Design** | Planned |
| **Database Engineering** | Planned |
| **Test Engineering** | Planned |

## Robust Engineering

| # | Case | Topics |
|---|---|---|
| 01 | **Input Validation & Bounds** | parse don't validate · allowlists & mass assignment · bounded page size · payload size & nesting depth · bounded reads from third parties |
| 02 | **Error Handling & Type Safety** | swallowed errors · floating promises · the last line of defense · lying to the type checker |
| 03 | **Idempotency, Consistency & Invariants** | double submits & retries · check-then-act races · out-of-order events · lost updates |
| 04 | **The Node.js Event Loop** | CPU work blocks everyone · microtasks don't yield · unbounded concurrency |
| 05 | **Memory & Leaks** | unbounded caches · listeners & intervals · request data on a singleton |
| 06 | **Streams & Backpressure** | ignoring backpressure · large exports · proxying an LLM stream |
| 07 | **Network & Connections** | client reuse · pool exhaustion · N+1 & waterfalls · timeouts |
| 08 | **Caching** | Cache-Control on personal data · invalidation · cache stampede · cache keys that leak |
| 09 | **Frontend Performance** | images, LCP & CLS · shipping less to the browser · re-render storms & INP · long lists |
| 10 | **Timeouts & Retries** | timeout budgets · what to retry · backoff & jitter · retry amplification |
| 11 | **Circuit Breakers & Bulkheads** | circuit breaker · honest fallbacks · bulkheads (pools & concurrency) · isolating failures |
| 12 | **Load Shedding & Graceful Shutdown** | load shedding · queue-based load leveling · graceful shutdown · liveness vs readiness · quadratic code under load |
| 13 | **Observability** | structured logs · request ids · p95/p99 instead of averages · tracing · alerting on symptoms |
| 14 | **Distributed System Basics** | the outbox pattern · idempotent consumers · eventual consistency & read-your-writes · sagas |
| 15 | **OWASP Basics & DoS** | unbounded queries (API4) · rate limiting · ReDoS · zip & image bombs · slowloris & slow clients |
| 16 | **Application Security** | SQL/NoSQL/shell injection · XSS & CSP · BOLA (tenant isolation) · mass assignment · SSRF |
| 17 | **Supply Chain & Threat Modeling** | lockfiles & npm ci · audits & update bots · fewer dependencies & SRI · install scripts, CI pinning & dependency confusion · STRIDE |

## Field notes

The cases are planned study. **Field notes** come from my work: each one is a real problem I hit,
written up the week it happened. They use the same format (theory, then broken vs fixed code and
results) but only in the stacks the incident actually involved: NestJS, React/Next.js, nginx,
PostgreSQL, Docker/CI. Notes on related problems from different weeks are merged into one. Each note
is titled with the name the problem goes by in the literature, not by the symptom I saw.

| # | Field note | Weeks | What happened |
|---|---|---|---|
| F01 | **Refresh Token Rotation Race** | 34 | parallel refreshes + a text-comparing guard logged users out · Redis read-modify-write · single-flight refresh |
| F02 | **TOCTOU (Time-of-Check to Time-of-Use)** | 34 | duplicate contacts · double task claims · quota overrun · idempotent delete |
| F03 | **Fire-and-Forget & Transactional Outbox** | 34 + 35 | floating promises · a 3-minute DB outage lost every event · poison messages & DLQ · outbox for audit |
| F04 | **Thundering Herd: Cache Stampede & Request Deduplication** | 34 + 35 | dashboard cache stampede · five components fetching `/auth/me` · debounce vs throttle vs concurrency limit |
| F05 | **Header Spoofing & Broken Access Control** | 34 | tenant from a header · guard forgotten on a controller · spoofed `X-Forwarded-For` · request ids |
| F06 | **Exception Swallowing & Error-Handling Anti-Patterns** | 34 | log-and-rethrow chains · one global exception filter · retryable vs permanent |
| F07 | **Coverage Fallacy (Goodhart's Law)** | 34 | uncounted files · mocks can't race · diff coverage in CI |
| F08 | **Proxy Buffer Limits & Data-Dependent Failure** | 35 | a 9 KB cookie vs nginx's 8 KB header buffer · "unexpected end of form" at 12 MB |
| F09 | **Connection Pool Exhaustion & Bulkhead** | 35 | Timescale chunk exclusion · continuous aggregates · a bulkhead pool |
| F10 | **Cross-Session Data Leakage** | 35 | the previous account's logo · owner-stamped storage · query keys & `Cache-Control` |
| F11 | **Hydration Mismatch & the SSR/CSR Boundary** | 35 | `router.replace` vs `history.replaceState` · double fetching · hydration mismatches |
| F12 | **Silent Divergence & Single Source of Truth** | 35 | grouping by a copied name · propagating deletes · nightly reconciliation |
| F13 | **Dev/Prod Parity & Expand–Contract Migrations** | 35 | missing migration step · expand–contract · images pinned by digest |
| F14 | **YAGNI & Over-Engineering** | 35 | dropping async request-reply · reversible vs irreversible decisions · ADRs |
| F15 | **CDN & HTTP Caching (Cache-Control)** | 35 | caching headers per route before adding a CDN |
| F16 | **API Robustness Checklist** | 34 + 35 | all of the above, ordered the way you write code |

## How the results are produced

Nothing runs in your browser. **Run scenarios** shows results that were written in advance:

- **Case 01, NestJS and .NET:** a **recorded run**. Each scenario was sent as a real HTTP request
  to a `/broken` and a `/fixed` endpoint. The page shows the recorded status codes, sizes, timings
  and memory changes. Cells marked _from code_ were not sent.
- **Everything else:** **expected outcomes**, based on the code shown and the documented behaviour of
  each framework. Figures marked `≈` are estimates from the stated parameters.

### What the recorded run in Case 01 showed

- A NestJS DTO without a `ValidationPipe` validates nothing: `title: 123` and `authorId: "admin"` were stored as sent.
- .NET rejects wrong JSON types by default, but `JsonStringEnumConverter` still accepts `publishState: 99`.
- `?limit=1000000` returned **18.5 MB** from both backends. The bounded version answers in under 120 bytes.
- 10,000 levels of nested JSON (150 KB) crash a recursive walker in Node with a `RangeError`. .NET refuses it before the handler runs (`MaxDepth = 64`).
- `(await res.text()).slice(0, 64 KB)` on a 100 MB upstream response cost **+308 MB RSS** in Node and **+404 MB** in .NET. A streaming read that cancels early cost almost nothing.

## Running it locally

```bash
git clone https://github.com/BerkanJs/Software-Engineering-Playground.git
cd Software-Engineering-Playground
# open index.html in a browser, or serve the folder:
npx serve .
```

The only tooling is for writing content. Node is needed only to rebuild the theory files, and Python
only to update the field-note script tags.

## Project structure

```
index.html                 page shell
assets/style.css           styles (light + dark)
assets/app.js              rendering, tabs, EN/TR switch, Run button
assets/cases/case-NN.js    one file per case: code snippets and results
assets/extras/extras-NN.js "if you skip this" notes and log lines shown on Run
assets/flow.js             animated diagrams: one shell + sequence / timeline / chart renderers
assets/flows/flows-NN.js   the data for each case's animated diagrams
assets/field/field-FNN.js  one file per field note: code, results and logs together
content/theory/{en,tr}/    theory in Markdown, one file per case (NN.md) and field note (FNN.md)
assets/theory/             generated from content/theory by tools/build-theory.mjs
tools/                     content scripts (theory build, field-note script tags)
```

Texts are `{ en, tr }` objects. Code comments are written as `// English ||| Türkçe`, so each
code block is stored once and its comments follow the selected language.

## Adding content

**A new case**
1. Create `assets/cases/case-NN.js`, copying the shape of `case-01.js`.
2. Add the extras and flows files if the case needs them (`assets/extras/`, `assets/flows/`).
3. Write `content/theory/en/NN.md` and `content/theory/tr/NN.md`, then run `node tools/build-theory.mjs`.
4. Add the `<script>` tags to `index.html`.

**A new field note**
1. Create `assets/field/field-FNN.js` with `kind: 'field'`, the `weeks` it covers, and only the stacks involved.
2. Write `content/theory/{en,tr}/FNN.md`.
3. Run `node tools/build-theory.mjs` and `python tools/sync-field-tags.py`.

## Deploying

It's a static folder, so any static host works:

- **Vercel / Netlify:** import the repository, set the framework preset to *Other*, leave the build
  command empty and the output directory as the root. Every push to `main` deploys.
- **GitHub Pages:** Settings → Pages → Deploy from a branch → `main` / `(root)`.
