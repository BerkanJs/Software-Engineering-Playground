<div align="center">

# Software Engineering Playground

**The same bug and the same fix, side by side in NestJS, .NET and React,<br>with what actually happens when hostile input hits each version.**

<br>

<a href="https://softwareengineeringplayground.netlify.app/"><img alt="Open the playground" src="https://img.shields.io/badge/Open_the_playground-live_demo-3b5bdb?style=for-the-badge"></a>
<br><sub><a href="https://softwareengineeringplayground.netlify.app/">softwareengineeringplayground.netlify.app</a></sub>

<br><br>

![NestJS](https://img.shields.io/badge/NestJS-E0234E?style=flat-square&logo=nestjs&logoColor=white)
![.NET](https://img.shields.io/badge/.NET_10-512BD4?style=flat-square&logo=dotnet&logoColor=white)
![React](https://img.shields.io/badge/React_/_Next.js-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![C#](https://img.shields.io/badge/C%23-512BD4?style=flat-square&logo=csharp&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=flat-square&logo=redis&logoColor=white)
![nginx](https://img.shields.io/badge/nginx-009639?style=flat-square&logo=nginx&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)

<br>

| **17** | **16** | **110** | **73** | **3** |
|:---:|:---:|:---:|:---:|:---:|
| case studies | field notes from production | topics, each broken vs fixed | animated diagrams | stacks per topic |

<br>

<img src="docs/overview.png" alt="Case 03: Idempotency, Consistency & Invariants" width="100%">

</div>

<br>

## Why this exists

Most bugs that take a system down are not exotic. A retry charges a card twice. A missing limit returns
18 MB. A cache expires under load and 500 requests hit the database at once. A tenant id is read from
a header the client controls.

This repository is where I take those failure modes apart. For each one I write the **theory**, a
**naive implementation**, a **defended implementation** in three stacks, and the **results** of sending
both the same scenarios. Some topics come from planned study; the **field notes** come from real
incidents I worked on, written up the week they happened.

It is also a plain static site: no framework, no build step, no server. Open `index.html` and it works.

<br>

## What a topic looks like

```mermaid
flowchart LR
    A["Theory<br/><sub>the concept and its name<br/>in the literature</sub>"] --> B["Broken code<br/><sub>the version that<br/>ships by accident</sub>"]
    B --> C["Fixed code<br/><sub>NestJS · .NET · React</sub>"]
    C --> D["Run scenarios<br/><sub>same inputs,<br/>both versions</sub>"]
    D --> E["Results<br/><sub>status, stored data,<br/>size, memory, latency</sub>"]
    E --> F["If you skip this<br/><sub>what production<br/>logs would show</sub>"]

    style B fill:#3b1715,stroke:#f97066,color:#fff
    style C fill:#0f2519,stroke:#47cd89,color:#fff
```

<table>
<tr>
<td width="50%" valign="top">

**Broken and fixed, side by side**<br>
<sub>Switch between NestJS, .NET and React. Every block opens full screen.</sub>

<img src="docs/broken-vs-fixed.png" alt="Broken vs fixed code for an idempotent order endpoint">

</td>
<td width="50%" valign="top">

**Measured results, not claims**<br>
<sub>One row per scenario. Case 01 is a recorded run against real endpoints.</sub>

<img src="docs/results.png" alt="Results table: the broken version stores wrong types, the fixed one returns 400">

</td>
</tr>
</table>

<div align="center">

**Animated sequence diagrams for the problems where timing is the whole story**<br>
<sub>Races, retries, backpressure, stampedes. Play them or step through one arrow at a time.</sub>

<img src="docs/flow.png" alt="Cache stampede: 500 requests time out against the database; with single-flight one query serves all 500" width="85%">

</div>

<br>

## Coverage

```mermaid
pie showData
    title Robust Engineering: topics by area
    "Correctness & data integrity (01-03, 14)" : 17
    "Runtime & performance (04-09)" : 21
    "Resilience & operations (10-13)" : 17
    "Security (15-17)" : 15
```

```mermaid
pie showData
    title Code examples per stack (cases + field notes)
    "NestJS" : 96
    "React / Next.js" : 78
    ".NET" : 70
    "nginx, Docker, SQL" : 11
```

<br>

## Tracks

```mermaid
timeline
    title Learning tracks
    Robust Engineering : 17 cases : complete
    Field notes : 16 notes from production : ongoing
    AWS : planned
    System Design : planned
    Database Engineering : day 3 of 10 : in progress
    Test Engineering : planned
```

<br>

## Robust Engineering

<details open>
<summary><b>17 cases</b>: from input validation to supply-chain security</summary>
<br>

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

</details>

## Database Engineering

PostgreSQL from the inside, one day at a time, and every day the same questions answered for
**MySQL, SQL Server, MongoDB and DynamoDB**: where each one puts the same cost, and what that means
when you pick one. Every topic has an animated board: pages, rows and index entries on screen, a frame
that shows what the database is reading, and counters for the work done, first for the slow way and
then for the fast one (a sequential scan visiting every row, a B-tree search going root → branch → leaf,
a page split caused by random UUIDs, and so on).

| Day | Topic | Compared across databases |
|---|---|---|
| 01 | **How a Database Works Inside** | MVCC · cleanup and bloat · index cost · large values · WAL · replication · backups and PITR |
| 02 | **Why Is a Query Slow?** | the planner · EXPLAIN · read routes · joins · statistics · finding the query worth fixing |
| 03 | **Designing the Right Index** | B-trees · heap vs clustered · column order · covering, partial and expression indexes · foreign keys · index cost |

## Field notes

Real problems from my work, written up the week they happened. Same format as the cases, but only in
the stacks the incident actually involved, and titled with the name the problem has in the literature
rather than the symptom. Company and project names are removed.

<details>
<summary><b>16 notes</b>: race conditions, caching, access control, migrations, proxies</summary>
<br>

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

</details>

## Selected findings

From the recorded run in Case 01 (real HTTP requests to a `/broken` and a `/fixed` endpoint):

| Scenario | What happened |
|---|---|
| NestJS DTO without a `ValidationPipe` | `title: 123` and `authorId: "admin"` were **stored as sent** |
| .NET with `JsonStringEnumConverter` | wrong JSON types rejected by default, but `publishState: 99` **still accepted** |
| `GET /posts?limit=1000000` on 50,000 rows | **18.5 MB** from both backends; the bounded version answers in **89 bytes** |
| 10,000 levels of nested JSON (150 KB) | a recursive walker **crashes Node** with `RangeError`; .NET refuses it before the handler (`MaxDepth = 64`) |
| `(await res.text()).slice(0, 64 KB)` on a 100 MB upstream | **+308 MB RSS** in Node, **+404 MB** in .NET; a streaming read that cancels early: ~0 |

<details>
<summary><b>How the results are produced</b></summary>
<br>

Nothing runs in your browser. **Run scenarios** shows results that were written in advance:

- **Case 01, NestJS and .NET:** a **recorded run**. Each scenario was sent as a real HTTP request to a
  `/broken` and a `/fixed` endpoint, and the page shows the recorded status codes, sizes, timings and
  memory changes. Cells marked _from code_ were not sent.
- **Everything else:** **expected outcomes**, based on the code shown and the documented behaviour of
  each framework. Figures marked `≈` are estimates from the stated parameters.

</details>

## Running it locally

```bash
git clone https://github.com/BerkanJs/Software-Engineering-Playground.git
cd Software-Engineering-Playground
npx serve .        # or just open index.html
```

<details>
<summary><b>Project structure and adding content</b></summary>
<br>

```
index.html                 page shell
assets/style.css           styles (light + dark)
assets/app.js              rendering, tabs, EN/TR switch, Run button
assets/cases/case-NN.js    one file per case: code snippets and results
assets/extras/extras-NN.js "if you skip this" notes and log lines
assets/flow.js             animated diagrams: sequence / timeline / chart / board renderers
assets/flows/flows-NN.js   diagram data per case (flows-DNN.js for database days)
assets/field/field-FNN.js  one file per field note
content/theory/{en,tr}/    theory in Markdown (NN.md, FNN.md)
assets/theory/             generated by tools/build-theory.mjs
tools/                     content scripts
```

Texts are `{ en, tr }` objects. Code comments are written as `// English ||| Türkçe`, so each code
block is stored once and its comments follow the selected language.

**New case:** add `assets/cases/case-NN.js` (shape of `case-01.js`), optional extras and flows files,
`content/theory/{en,tr}/NN.md`, run `node tools/build-theory.mjs`, and add the `<script>` tags to `index.html`.

**New database day:** write the Turkish note in LearnCruve with `<!-- flow: id -->` markers, run
`python tools/db-note-to-theory.py <note> DNN` for `content/theory/tr/DNN.md`, write `content/theory/en/DNN.md`
with `<div data-flow="id"></div>`, add `assets/db/db-DNN.js` and `assets/flows/flows-DNN.js` (mostly `type: 'board'`),
run `node tools/build-theory.mjs`, and add the `<script>` tags under `<!-- DB-DAYS -->` in `index.html`.

**New field note:** add `assets/field/field-FNN.js` (`kind: 'field'`, `weeks`, only the stacks involved)
and `content/theory/{en,tr}/FNN.md`, then run `node tools/build-theory.mjs` and `python tools/sync-field-tags.py`.

</details>

<br>

<div align="center">
<sub>Available in English and Turkish · light and dark theme · no build, no tracking</sub>
</div>
