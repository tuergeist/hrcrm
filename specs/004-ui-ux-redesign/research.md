# Research: UI/UX-Überarbeitung (Web-App)

No `[NEEDS CLARIFICATION]` markers from Technical Context — this feature reuses `specs/003-web-app-crm-kern`'s stack decisions unchanged (Next.js App Router, Server Components + Server Actions, no client-side data-fetching library, no drag-and-drop). What follows resolves the concrete design choices the spec leaves open.

## §1 Landing-page route

**Decision**: New route `/today`, becomes the `/` redirect target (`src/app/page.tsx`: `redirect("/today")` instead of `redirect("/pipeline")`). `/pipeline` stays a normal nav entry, unchanged itself except for the quick-action additions in §4.

**Rationale**: FR-001 asks for a *new* guided view, not a repurposed pipeline board — the board's job (see every company, grouped by stage) and the "Heute" page's job (see what's due, grouped by task type) are different queries over the same data. Keeping them as separate routes keeps `getActivePipelineBoard` and the new `getTodayOverview` (§2) independently simple, and matches the spec's own framing ("eine geführte 'Heute/diese Woche'-Startseite" as one of five distinct stories, not a pipeline variant).

**Alternatives considered**: Rename `/pipeline` itself into the "Heute" view — rejected, it would conflate two different read shapes (per-stage board vs. per-task-type queue) into one page and lose the "board" as a distinct, still-needed view (Story 3 explicitly builds pipeline-card quick actions on top of the board).

## §2 `getTodayOverview` — the new aggregation read

**Decision**: One new file `src/server/db/today.ts`, one function:

```ts
export type TodayOverview = {
  dueFollowUps: DueFollowUp[];              // reused from follow-up.ts, unchanged
  pendingConnectionRequests: PendingConnectionRequest[];
  pendingVideos: PendingVideo[];
  unqualifiedCompanies: UnqualifiedCompany[];
};

export async function getTodayOverview(onDate: Date): Promise<TodayOverview>
```

Four categories, matching FR-001 and the spec's four named groups literally:

1. **Fällige Follow-ups** — `getDueFollowUps(onDate)` (existing, `follow-up.ts`), reused as-is.
2. **Vernetzungsanfragen offen** — active sequences at `currentStage = RECHERCHIERT`, `company.qualified = true`, no `ConnectionRequest` row yet. This is the "send it" case (spec Acceptance Scenario 2 describes exactly this: qualified + no request sent yet), not the "waiting on the other side to accept" case — a sent-but-unaccepted request has already left this user's queue of *things to do* until it's accepted, at which point `acceptConnectionRequest` handles it from the company detail page or the pipeline quick action (§4). Sorted by `sequence.startedAt` ascending (oldest-waiting first — FR-012 dringlichkeit).
3. **Videoblock fällig** — active sequences at `currentStage = VERNETZT`, no `VideoEvent` yet. Sorted by `connectionRequest.acceptedAt` ascending.
4. **Unqualifizierte Recherche-Firmen** — active sequences at `currentStage = RECHERCHIERT`, `company.qualified = null`. Sorted by the earliest `vacancy.onlineSince` ascending (the >45-Tage qualification threshold from `CLAUDE.md` makes "how long has this been sitting unqualified" the natural urgency signal).

All four run as one `Promise.all` (four independent, indexed queries — no new joins beyond what `getActivePipelineBoard` already does), matching this codebase's existing pattern in `getDashboardMetrics`.

**FR-011** (a company in multiple categories at once) falls out for free: each category is its own independent query keyed by `currentStage` + a presence/absence check, so a company can only ever match categories 2–4 mutually exclusively (they partition on `currentStage` and on RECHERCHIERT further partitions on `qualified`) — the one real overlap is category 1 (follow-ups) against 2–4, which *is* possible (e.g. a `VIDEO_RAUS`-adjacent follow-up due while another sequence for a different company sits unqualified) and requires no special-casing since the categories are already independent queries.

**Test plan**: `tests/integration/today-overview.test.ts`, one case per category plus one FR-011 multi-category case and one FR-003 "nothing due" (all four arrays empty) case — same `resetDb()` convention as every other `tests/integration/*.test.ts` file.

## §3 "Next step" highlighting — `getNextAction`

**Decision**: A pure function, no DB access, in `src/lib/next-action.ts`:

```ts
export type NextActionId =
  | "QUALIFY"
  | "SET_CONTACT"
  | "SEND_CONNECTION_REQUEST"
  | "ACCEPT_CONNECTION_REQUEST"
  | "SEND_VIDEO"
  | "RECORD_VIDEO_VIEW"
  | "AWAIT_RESPONSE"
  | "RECORD_CLOSURE"
  | "REOPEN"
  | "EXCLUDED"
  | "DONE";

export type NextActionInput = {
  activeSequence: {
    currentStage: PipelineStage;
    hasConnectionRequest: boolean;
    connectionRequestAccepted: boolean;
    hasVideoEvent: boolean;
    videoViewed: boolean;
    hasClosure: boolean;
  } | null;
  qualified: boolean | null;
  hasActiveContact: boolean;
};

export function getNextAction(input: NextActionInput): NextActionId
```

The input is a deliberately narrow projection of `CompanyDetail` (booleans/enums only, no Prisma types) so the function has no dependency on `@/generated/prisma` beyond the `PipelineStage` enum — fully unit-testable, no DB, no mocking.

**Mapping** (stage-advancing writes already move `currentStage` per `contracts/server-actions.md` from 003 — `sendConnectionRequest`→`ANGEFRAGT`, `acceptConnectionRequest`→`VERNETZT`, `sendVideo`→`VIDEO_RAUS`, `recordResponse`→`IM_GESPRAECH` — so stage alone almost determines the next action; the few remaining branches are the data-presence checks the spec asks for):

| `activeSequence` | stage | condition | → `NextActionId` |
|---|---|---|---|
| `null` | — | — | `REOPEN` |
| present | `RECHERCHIERT` | `qualified === null` | `QUALIFY` |
| present | `RECHERCHIERT` | `qualified === false` | `EXCLUDED` |
| present | `RECHERCHIERT` | `qualified === true`, `!hasActiveContact` | `SET_CONTACT` |
| present | `RECHERCHIERT` | `qualified === true`, `hasActiveContact` | `SEND_CONNECTION_REQUEST` |
| present | `ANGEFRAGT` | `!connectionRequestAccepted` | `ACCEPT_CONNECTION_REQUEST` |
| present | `VERNETZT` | `!hasVideoEvent` | `SEND_VIDEO` |
| present | `VIDEO_RAUS` | `hasVideoEvent && !videoViewed` | `RECORD_VIDEO_VIEW` |
| present | `VIDEO_RAUS` | `videoViewed && !hasClosure` | `AWAIT_RESPONSE` |
| present | `IM_GESPRAECH` | `!hasClosure` | `RECORD_CLOSURE` |
| present | `ANGEBOT` | `!hasClosure` | `RECORD_CLOSURE` |
| present | any | `hasClosure` (defensive — `closeSequence` sets `isActive=false`, so this shouldn't be reachable via `activeSequence`) | `DONE` |

`company-detail-sections.tsx` uses the returned `NextActionId` to render exactly one open form (highlighted, e.g. an accent-bordered card at the top of the page) and collapses every other section into a compact `<details>` summary — extending the `<details>`-based collapse pattern `ContactSection`/`ContactEditForm` already use today, not a new UI mechanism.

**`NextActionId` → section mapping**: verified against the actual current `src/components/company-detail-sections.tsx` (not assumed) — its seven exported sections are `CompanySection`, `VacancySection`, `ContactSection`, `ConnectionRequestSection`, `VideoSection`, `ClosureSection`, `StageHistorySection`. Every `NextActionId` maps to exactly one of these (or to none, see `DONE` below); `VacancySection` and `StageHistorySection` are never a highlight target — they carry no actionable form in the current code, only read-only vacancy listings and stage history, so they always render collapsed/summary regardless of `NextActionId`.

| `NextActionId` | Highlighted section | Why (verified against current code) |
|---|---|---|
| `QUALIFY` | `CompanySection` | Holds the only qualification form (`setCompanyQualification`), which is always rendered regardless of the current `qualified` value. |
| `EXCLUDED` | `CompanySection` | Same form as `QUALIFY` — `qualified === false` is a real, reachable end state, not a defensive case, but the underlying form (editable in case the exclusion should be reconsidered) still lives in `CompanySection`. Highlighting it surfaces *why* the company is excluded (the exclusion-reason fields), not a pending action. |
| `SET_CONTACT` | `ContactSection` | Holds `addContact`. When this is the `NextActionId`, the section's own "Kontakt hinzufügen" `<details>` should render **open by default** (not the collapsed default it has today), since adding a contact is exactly the step being prompted for. |
| `SEND_CONNECTION_REQUEST` | `ConnectionRequestSection` | Holds the `!cr && currentStage === "RECHERCHIERT"` branch — `sendConnectionRequest` form. |
| `ACCEPT_CONNECTION_REQUEST` | `ConnectionRequestSection` | Same section, its `cr && !cr.acceptedAt && currentStage === "ANGEFRAGT"` branch — `acceptConnectionRequest` form. |
| `SEND_VIDEO` | `VideoSection` | Its `canSendVideo` branch (`!video && currentStage === "VERNETZT"`) — `sendVideo` form. |
| `RECORD_VIDEO_VIEW` | `VideoSection` | Its `video && !video.viewed` branch — `recordVideoView` form. |
| `AWAIT_RESPONSE` | `VideoSection` | **Verified against the actual code, not assumed**: `VideoSection`'s `canRecordResponse` block (`!activeSequence.respondedAt`) renders the `recordCompanyResponse` form independently of the video-send/view state above it — at `VIDEO_RAUS` with `videoViewed && !hasClosure`, `canRecordResponse` is still `true`, so this form is already present and visible in `VideoSection` today. No new branch needed; `VideoSection` is the section to highlight — "highlighted" here means the whole card (video info + the already-present response-recording form) renders accent-bordered and open, same as every other row. |
| `RECORD_CLOSURE` | `ClosureSection` | Holds `closeCompanySequence`, the only form for this action (covers both the `IM_GESPRAECH` and `ANGEBOT` rows of §3's stage table). |
| `REOPEN` | `ClosureSection` | Its `!activeSequence` branch already renders the `reopenCompany` form (see current code) — same section as `RECORD_CLOSURE`, distinguished by which of its two branches renders. |
| `DONE` (defensive) | **none** | This row is marked defensive in the stage table above — `closeSequence` sets `isActive=false`, so `activeSequence` becomes `null` and the result is `REOPEN`, not `DONE`, making this branch unreachable via normal use. Concretely: every section renders in its default collapsed/summary state, none accent-bordered — there is deliberately no section to highlight for a state the code path shouldn't produce. If this ever renders in practice it signals a bug in `getNextAction`'s caller, not a UI state to design for. |

"Highlighted" concretely means: the target section's `Card` gets an accent border (e.g. `border-primary`) and renders fully expanded (any internal `<details>` it contains defaults to open); every other section (except `VacancySection`/`StageHistorySection`, which never highlight) renders its already-collapsed "done" summary instead of its input form — e.g. `ConnectionRequestSection` shows only "gesendet am … / angenommen am …" text, no form, when it isn't the current `NextActionId`'s target.

**Test plan**: `tests/unit/next-action.test.ts` — one case per table row, no DB, no `resetDb()`. This is the feature's only `tests/unit/` addition; everything else DB-touching stays an integration test per the existing convention. The section-mapping table above is not independently unit-tested (no `tests/unit/` coverage for React components per §7) — it's verified in T021's manual browser pass instead, which must check it explicitly per company state including `EXCLUDED`.

## §4 Pipeline-card quick actions

**Decision**: Reuse the existing `/companies/[id]/actions.ts` Server Actions unchanged, bound with sensible defaults instead of building a form:

```tsx
<form action={acceptConnectionRequest.bind(null, companyId, sequenceId)}>
  <input type="hidden" name="acceptedAt" value={todayIso()} />
  <button type="submit">Annahme erfassen</button>
</form>
```

Three stages get a one-click quick action — exactly the ones whose action has no field that *needs* a human decision (a date/channel default is fine, a hook/Loom-URL/outcome is not):

| Stage | Condition | Quick action | Calls (unchanged) |
|---|---|---|---|
| `RECHERCHIERT` | qualified, has active contact, no request sent | "Anfrage senden" | `sendConnectionRequest` (today, LinkedIn) |
| `ANGEFRAGT` | request sent, not yet accepted | "Annahme erfassen" | `acceptConnectionRequest` (today) |
| `VIDEO_RAUS` | video viewed, no response recorded yet | "Antwort erhalten" | `recordCompanyResponse` (today, LinkedIn) |

`VERNETZT` (needs hook + Loom URL text), `IM_GESPRAECH`/`ANGEBOT` (needs an outcome decision) get no quick action — the card falls back to its existing "link to detail page" per FR-007 and spec Acceptance Scenario 2. This satisfies SC-002 (fewer clicks for the most common daily action, connection-request acceptance) without adding a single new Server Action or duplicating any write logic.

Submitting a quick action is a normal Server Action `<form>` post: Next.js re-renders the board via the action's existing `revalidatePath("/pipeline")` (already there, `contracts/server-actions.md` from 003) without a full page navigation — satisfying Story 3's "ohne dass eine vollständige Seitenwechsel stattfindet" with zero client-side JS.

**Data needed on the card that isn't there today**: `getActivePipelineBoard` (`outreach-sequence.ts`) currently returns `PipelineBoardEntry` with company/contact/vacancy fields only. Extending it (additive fields, same function, no new query shape — the existing `include` already touches `company`; this adds `company.qualified` (a plain scalar column already on the row) and `connectionRequest`/`videoEvent`/`respondedAt` off the sequence, which the query doesn't currently select) with:

```ts
export type PipelineBoardEntry = {
  // existing fields unchanged
  sequenceId: string;
  companyId: string;
  companyName: string;
  location: string;
  activeContactName: string | null;
  vacancyTitle: string | null;
  // new, §4
  qualified: boolean | null;
  connectionRequestSent: boolean;
  connectionRequestAccepted: boolean;
  videoViewed: boolean;
  responded: boolean;
};
```

This is a **(changed)** function per the 003 contract's terminology — same signature, extended return shape, no migration. `tests/integration/pipeline-board.test.ts` (existing) gets new assertions for the added fields; no new test file.

## §5 Shared visual system

**Decision**: One new module, `src/lib/pipeline-stage.ts`, is the single source for everything currently duplicated per-component:

```ts
export const STAGE_ORDER: PipelineStage[] = [...]; // unchanged order
export const STAGE_LABELS: Record<PipelineStage, string> = {...}; // moved from pipeline-board.tsx / company-detail-sections.tsx, now defined once
export const STAGE_COLORS: Record<PipelineStage, { text: string; bg: string; border: string }> = {...}; // new, §6 palette
```

`pipeline-board.tsx` and `company-detail-sections.tsx` import `STAGE_LABELS`/`STAGE_ORDER` from here instead of redefining them (today they're two independent copies of the same literal object — a silent-drift risk this feature removes as a side effect). `STAGE_COLORS` feeds the pipeline-board column headers/badges, the company-detail stage indicator, and the dashboard funnel (§6) — the same six colors everywhere a `PipelineStage` is shown, which is FR-008's actual requirement ("Farbe je Pipeline-Stufe"). No runtime completeness test is needed: `Record<PipelineStage, ...>` already makes a missing stage a TypeScript compile error.

**Empty/loading/error states** (FR-009), three small additions instead of one:

- `src/components/empty-state.tsx` — `<EmptyState icon? title description action? />`, reused for every "nothing here" case: empty pipeline column, "keine fälligen Follow-ups", "keine abgeschlossenen Sequenzen", and the `/today` all-clear state (Story 1 Acceptance #4 — phrased positively, e.g. "Nichts fällig — gute Arbeit", not a bare "0").
- `loading.tsx` per route (`/today`, `/pipeline`, `/dashboard`, `/follow-ups`, `/companies/closed`) using one shared `src/components/page-skeleton.tsx` built on shadcn's `skeleton` primitive (`npx shadcn add skeleton` — the one new UI primitive this feature needs, no new npm dependency, same mechanism as 003 adding `card`/`badge`/etc.). Next.js App Router renders these automatically as the route's Suspense fallback; no code change to the pages themselves.
- `src/app/error.tsx` — a root error boundary (Next.js convention, must be a Client Component per the framework, `"use client"`) with a plain message + "erneut versuchen" (`reset()`) button, styled with the same `Card`/`Alert` primitives as everywhere else. Catches uncaught throws from both Server Components and Server Actions (e.g. a `zod` parse failure bubbling up) so FR-009's "verständliche Fehlermeldung statt eines stillen Fehlschlags" holds application-wide without touching every individual action.

`src/components/page-header.tsx` — a small `<PageHeader title actions? />` wrapper replacing the `<h1 className="text-xl font-semibold">...</h1>` each page currently hand-rolls, so heading typography/spacing is defined once (FR-008 "einheitliche Abstände und Typografie").

**Narrow-viewport usability (FR-013, spec Edge Case 4)**: most existing grids already stack via Tailwind's mobile-first breakpoints (`pipeline-board.tsx`'s `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6`, unchanged by this feature) and need no further work. Two concrete risk areas remain, both new/changed by this feature and neither covered by the existing grid pattern:

- **Nav bar** (`src/app/layout.tsx`): today's `<ul className="flex gap-4 text-sm">` has no wrap/scroll handling at all, and this feature adds a 6th link (`{ href: "/today", label: "Heute" }`, T014) on top of the existing five — six links plus the "HR CRM" brand span in one unbroken flex row will overflow a 375px viewport. **Decision**: add `overflow-x-auto` (horizontal scroll) to the `<ul>` rather than `flex-wrap` — wrapping would grow the header's height unpredictably as links are added/renamed over time, while a horizontally-scrollable single-row nav keeps header height constant and is a pattern the user can discover by touch/trackpad without a visible affordance being strictly required at 6 short items. Add `flex-nowrap` explicitly (Tailwind's `flex` default) so the scroll, not a wrap, is what triggers.
- **Dashboard SVG charts** (`src/components/dashboard-charts.tsx`, §6 below): a fixed pixel `width`/`height` on the `<svg>` would overflow a narrow viewport instead of shrinking. **Decision**: every `<svg>` this feature adds uses `viewBox="0 0 <intrinsic-w> <intrinsic-h>"` with `width="100%"` (or a Tailwind `w-full` class) and no fixed pixel `width` attribute, so the chart scales down with its container instead of forcing horizontal scroll or clipping. This is the same conclusion §6's "plain `<canvas>` rejected" alternative already points at ("SVG's DOM-based marks... stay crisp/responsive via `viewBox`") — this section makes it an explicit, testable requirement on the `<svg>` markup itself rather than an implied side-benefit.

No other new surface in this feature (`/today`'s four sections, the company-detail highlight/collapse layout) introduces a fixed-width element — both are built from the same `Card`/flex-column primitives the existing grids already use, so they stack automatically the same way. **Verification**: a narrow-viewport pass is folded into the existing manual-verification tasks rather than a separate one — see `tasks.md` Phase 6 (nav) and Phase 7 (dashboard charts).

## §6 Dashboard charts — dataviz skill consulted

The `dataviz` skill was loaded and followed before any chart code/color was written (its form → color → validate → marks → interaction → accessibility order).

**Decision**: Hand-rolled inline SVG, server-rendered inside the existing `async function DashboardPage` Server Component — **no new npm dependency** (no Recharts/visx/Chart.js). New file `src/components/dashboard-charts.tsx`, two exported components. Both use `viewBox` + `width="100%"` (no fixed pixel width) per §5's narrow-viewport decision — this is a requirement on the markup, not an incidental property of choosing SVG:

- `FunnelChart` — Kontakte → Annahmen → Views → Antworten → Termine (FR-010, spec Acceptance #1) as five horizontal bars, width scaled to `count / kontakte` (the funnel's own max), each bar direct-labeled with its stage name and count (no legend needed — five bars, five always-visible text labels, satisfying the "identity is never color-alone" rule without a separate legend box).
- `RatioMeters` — the four quotas (Annahmequote/View Rate/Antwortquote Video/Terminquote, FR-010, spec Acceptance #2) as four aligned horizontal progress meters on one shared 0–100% scale, stacked as small multiples for direct visual comparison — the form the `dataviz` skill's form heuristic calls for when comparing several *proportions of a whole* side by side (a pie/donut per bar would fail the "no dual encoding of the same job" and "hard to compare across facets" anti-patterns for this exact case).

**Color** (`references/palette.md`'s validated default categorical palette, already the basis for `STAGE_COLORS` in §5 — reusing it here is what makes the dashboard and the pipeline board look like one system, FR-008):

- Funnel bars reuse four of the six `STAGE_COLORS` slots plus one more, in the fixed categorical order (never re-cycled per bar/re-derived): Kontakte→orange (`ANGEFRAGT`'s color), Annahmen→aqua (`VERNETZT`), Views→yellow (`VIDEO_RAUS`), Antworten→magenta (`IM_GESPRAECH`), Termine→green (`ANGEBOT`) — literally the same hues the pipeline board already uses for those stages, so "the funnel step for a stage" and "the pipeline column for a stage" read as the same thing at a glance.
- Ratio meters use the single sequential hue (palette slot 1, blue) as the fill against a muted track — one hue, magnitude only, no categorical meaning to encode (all four measure "how far toward 100%", not four different *kinds* of thing).
- Palette validated via `scripts/validate_palette.js` against this project's actual chart surface/ink tokens (`globals.css`'s `--background`/`--foreground` etc., light and the existing `.dark` class variant) before use, both light and dark.

**Interaction**: deliberately **no hover/tooltip layer** for v1, a documented deviation from the skill's "ship hover by default" default. Rationale: every value is already direct-labeled (bar labels, meter percentages) — nothing is hidden behind hover — and this dataset is tiny and changes weekly (five funnel numbers, four ratios), not a dense/zoomable series where hover carries real information. Adding hover would require a `"use client"` boundary purely for `onMouseMove`, which is out of proportion to what it would reveal here (SC-005 only asks the dashboard be understandable "ohne Erklärung", which direct labels already satisfy) and isn't required by any FR/SC. Can be revisited if real usage shows a need.

**Alternatives considered**: Recharts (rejected — pulls in a client-side charting library + forces the dashboard into a Client Component, breaking the "every route is a Server Component reading the DB directly" pattern this whole app follows, for a chart with nine total data points); a plain `<canvas>` (rejected — SVG's DOM-based marks are what let bar labels/colors be plain server-rendered markup, no imperative draw code, and stay crisp/responsive via `viewBox`).

## §7 Testing scope for this feature

Same split 003 established (`research.md` §5 there): **`src/server/db/*` and, new for this feature, pure `src/lib/*` logic are TDD'd** (failing test first); React Server/Client Components, layout, and visual/spacing changes are not independently unit-tested — they're verified in a real browser (Firefox devtools per this project's global instruction never to touch the user's running Chrome). Concretely:

- TDD, failing test first: `getTodayOverview` (§2, new integration test file), the extended `getActivePipelineBoard` (§4, new cases in the existing integration test file), `getNextAction` (§3, new unit test file — this feature's only `tests/unit/` addition).
- Not independently unit-tested, browser-verified instead: `/today` page layout, the highlighted-next-step/collapsed-rest layout on `/companies/[id]`, pipeline quick-action buttons' visual placement, `STAGE_COLORS`/`EmptyState`/`PageHeader`/skeleton/error-boundary components, the dashboard SVG charts' rendering.

The existing 98 tests must keep passing unchanged (no service-layer behavior changes in this feature — every write reuses an existing Server Action/`src/server/db` write function as-is).
