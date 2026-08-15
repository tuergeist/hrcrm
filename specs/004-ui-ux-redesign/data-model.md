# Data model: UI/UX-Überarbeitung (Web-App)

No new Prisma models/fields, no migration — the spec's own Key Entities section says so explicitly ("Keine neuen Entities — diese Spec verändert ausschließlich Bedienung und Darstellung der bereits... definierten Daten"). What follows are the **read shapes** (TypeScript types returned by `src/server/db/*` functions) this feature adds or changes — the equivalent of `specs/003-web-app-crm-kern`'s "no `data-model.md`" note, except this feature *does* introduce new aggregation shapes worth documenting once, so unlike 003 this file exists.

## New: `TodayOverview` (`src/server/db/today.ts`, §2)

```ts
type TodayOverview = {
  dueFollowUps: DueFollowUp[];               // reused type, follow-up.ts, unchanged
  pendingConnectionRequests: PendingConnectionRequest[];
  pendingVideos: PendingVideo[];
  unqualifiedCompanies: UnqualifiedCompany[];
};

type PendingConnectionRequest = {
  sequenceId: string;
  companyId: string;
  companyName: string;
  location: string;
  activeContactName: string | null;
  waitingSince: Date; // sequence.startedAt
};

type PendingVideo = {
  sequenceId: string;
  companyId: string;
  companyName: string;
  location: string;
  activeContactName: string | null;
  acceptedAt: Date; // connectionRequest.acceptedAt
};

type UnqualifiedCompany = {
  companyId: string;
  companyName: string;
  location: string;
  earliestVacancyOnlineSince: Date | null;
};
```

Backs `/today` (FR-001–FR-003, FR-011, FR-012). Each array is independently queried and independently empty-safe (FR-003's "keine Aufgaben fällig" is simply all four arrays having length 0 — no separate "is anything due" flag needed).

## Changed: `PipelineBoardEntry` (`src/server/db/outreach-sequence.ts`, `getActivePipelineBoard`, §4)

```ts
type PipelineBoardEntry = {
  // unchanged
  sequenceId: string;
  companyId: string;
  companyName: string;
  location: string;
  activeContactName: string | null;
  vacancyTitle: string | null;
  // new
  qualified: boolean | null;
  connectionRequestSent: boolean;
  connectionRequestAccepted: boolean;
  videoViewed: boolean;
  responded: boolean;
};
```

Backs the pipeline-card quick-action eligibility check (FR-006/FR-007). Additive only — every existing field/consumer is unaffected.

## New: `NextActionId` (`src/lib/next-action.ts`, §3)

```ts
type NextActionId =
  | "QUALIFY" | "SET_CONTACT" | "SEND_CONNECTION_REQUEST"
  | "ACCEPT_CONNECTION_REQUEST" | "SEND_VIDEO" | "RECORD_VIDEO_VIEW"
  | "AWAIT_RESPONSE" | "RECORD_CLOSURE" | "REOPEN" | "EXCLUDED" | "DONE";
```

Not a DB read shape — a pure UI-logic enum computed from `CompanyDetail` (`company.ts`, unchanged) plus `Company.qualified`/active-contact presence. Backs FR-004/FR-005. Full mapping table in `research.md` §3.

## Unchanged, reused as-is

`CompanyDetail` (`company.ts`), `DueFollowUp` (`follow-up.ts`), `DashboardMetrics` (`dashboard.ts`), `ClosedSequenceEntry` (`outreach-sequence.ts`) — every field this feature's new UI needs already exists on these; only presentation changes.
