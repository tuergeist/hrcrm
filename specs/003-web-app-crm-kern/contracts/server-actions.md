# Contract: routes, Server Actions, and the `src/server/db` functions behind them

This feature has no REST/tRPC surface (`research.md` §4) — the "interface" is the set of routes and the Server Actions each one exposes. Every Server Action is thin: validate input (`zod`), call the listed `src/server/db` function(s) — reusing `specs/001-crm-datenmodell/contracts/service-layer.md` wherever a function already exists there — then `revalidatePath`/`redirect`. TDD targets the `src/server/db` functions, not the actions themselves (`research.md` §5).

Functions marked **(existing)** are reused unchanged from `src/server/db/company.ts` / `outreach-sequence.ts` per the 001 contract. Functions marked **(new)** are added by this feature. Functions marked **(changed)** modify existing code (with a new failing test first).

## `/pipeline` (also the `/` redirect target)

Read-only. Server Component calls:

- **(new)** `getActivePipelineBoard(): Promise<Record<PipelineStage, PipelineBoardEntry[]>>` in `outreach-sequence.ts` — one query for all `OutreachSequence` where `isActive = true`, including `company`, the company's active `Contact` (if any), and its most recent `Vacancy` (if any); grouped by `currentStage` in application code (six fixed buckets, `RECHERCHIERT..ANGEBOT`, so empty stages still render as empty columns — FR-001). `PipelineBoardEntry` carries whatever the board card needs to show a "kein Ansprechpartner"/"keine Vakanz" hint (spec Edge Cases) without a second query per card.

No Server Actions on this route.

## `/companies/new`

- **(new)** `createCompanyWithVacancy(input): Promise<Company>` in `company.ts` — one nested `prisma.company.create({ data: { ..., vacancies: { create: [...] }, sequences: { create: { sequenceNumber: 1, currentStage: "RECHERCHIERT", isActive: true, startedAt, stageChanges: { create: { stage: "RECHERCHIERT", changedAt: startedAt } } } } } })`. This is exactly the path `specs/001-crm-datenmodell/contracts/service-layer.md` "Out of scope" already documents as sufficient (no invariant beyond FK integrity, `currentStage` written once) — not a call to `startOutreachSequence`.
- Server Action `createCompany(formData)`: validates Firma+Vakanz fields, calls `createCompanyWithVacancy`, `redirect(`/companies/${company.id}`)`.

FR-003 (Firma erfassen), Story 2 Acceptance #1.

## `/companies/[id]`

Read: **(new)** `getCompanyDetail(companyId): Promise<CompanyDetail>` in `company.ts` — one company with `vacancies`, `contacts`, and its (at most one) active `sequence` including `stageChanges`, `connectionRequest`, `videoEvent`, `followUps`, `closure`; plus, separately, prior closed sequences for that company (for FR-017's "vorherige Sequenz-Historie bleibt sichtbar"). FR-002.

Server Actions on this page, each thin and each `revalidatePath("/companies/" + companyId)` plus any other route listed:

| Action | Calls | Also revalidates | Requirement |
|---|---|---|---|
| `setCompanyQualification(companyId, qualified, exclusionReason?, note?)` | `setQualification` **(existing)**, `company.ts` | `/pipeline` | FR-005 |
| `addContact(companyId, data)` | **(new)** `createContact(companyId, data): Promise<Contact>` in **(new)** `contact.ts` — plain `prisma.contact.create` (no cross-row invariant; `isActive` defaults `false`) | — | FR-004 |
| `updateContact(companyId, contactId, data)` | **(new)** `updateContact(contactId, data): Promise<Contact>` in `contact.ts` — plain `prisma.contact.update` (same field set/validation as `createContact`: `name`, `position`, `linkedinUrl`, `email`, `phone`, `isManagingDirector`; no cross-row invariant. `isActive` is not part of this action's payload — it stays controlled exclusively by `setActiveContactAction`) | — | FR-004 |
| `setActiveContactAction(companyId, contactId)` | `setActiveContact` **(existing)**, `outreach-sequence.ts` | `/pipeline` | FR-004 |
| `sendConnectionRequest(sequenceId, requestedAt, channel)` | **(new)** `recordConnectionRequestSent(sequenceId, requestedAt, channel): Promise<OutreachSequence>` in **(new)** `connection-request.ts` — creates `ConnectionRequest` + `advancePipelineStage(sequenceId, "ANGEFRAGT", requestedAt)` **(existing)**, one transaction | `/pipeline` | FR-006, Story 2 Acceptance #3 |
| `acceptConnectionRequest(sequenceId, acceptedAt)` | **(new)** `recordConnectionRequestAccepted(sequenceId, acceptedAt): Promise<OutreachSequence>` in `connection-request.ts` — updates `ConnectionRequest.acceptedAt` + `advancePipelineStage(sequenceId, "VERNETZT", acceptedAt)`, one transaction | `/pipeline` | FR-006, Story 2 Acceptance #3 |
| `sendVideo(sequenceId, hook, loomUrl, sentAt, channel)` | **(new)** `recordVideoSent(sequenceId, hook, loomUrl, sentAt, channel): Promise<OutreachSequence>` in **(new)** `video-event.ts` — creates `VideoEvent` + `advancePipelineStage(sequenceId, "VIDEO_RAUS", sentAt)`, one transaction | `/pipeline` | FR-007, Story 3 Acceptance #1 |
| `recordVideoView(sequenceId, viewDurationSeconds)` | **(new)** `recordVideoViewed(sequenceId, viewDurationSeconds): Promise<VideoEvent>` in `video-event.ts` — updates `viewed: true, viewDurationSeconds`; no stage change | — | FR-008, Story 3 Acceptance #2 |
| `recordCompanyResponse(sequenceId, respondedAt, channel)` | `recordResponse` **(existing)**, `outreach-sequence.ts` | `/pipeline`, `/follow-ups` | FR-011, Story 3 Acceptance #3 |
| `closeCompanySequence(sequenceId, result, closedAt, appointmentScheduledAt?)` | if `result === "TERMIN"`: **(new)** `scheduleAppointmentAndAdvanceToAngebot(sequenceId, appointmentScheduledAt): Promise<OutreachSequence>` in `outreach-sequence.ts` (sets `appointmentScheduledAt` + `advancePipelineStage(sequenceId, "ANGEBOT", appointmentScheduledAt)`, one transaction), *then* `closeSequence` **(existing)**; otherwise calls `closeSequence` **(existing)** directly | `/pipeline`, `/follow-ups`, `/companies/closed` | FR-012, research.md §7 |
| `reopenCompany(companyId)` | `startOutreachSequence` **(changed)**, `outreach-sequence.ts` — see below | `/pipeline`, `/companies/closed` | FR-017 |

### `startOutreachSequence` **(changed)** — `outreach-sequence.ts`

Signature unchanged: `startOutreachSequence(companyId: string): Promise<OutreachSequenceModel>`. Behavior change: `sequenceNumber` is computed as `(prisma.outreachSequence.aggregate({ where: { companyId }, _max: { sequenceNumber: true } })._max.sequenceNumber ?? 0) + 1` instead of the hard-coded `1` (`research.md` §6). The "rejects if an active sequence already exists" check is unchanged. New failing integration test added to `tests/integration/outreach-sequence.test.ts` first: reopening a company whose only sequence is closed (`sequenceNumber: 1`, has a `Closure`) produces a new sequence with `sequenceNumber: 2`.

## `/follow-ups?date=YYYY-MM-DD` (default: today)

- **(new)** `getDueFollowUps(onDate: Date): Promise<DueFollowUp[]>` in **(new)** `follow-up.ts` — active sequences (`isActive = true`, `respondedAt IS NULL`) with a `VideoEvent` where `onDate - sentAt >= 4 days` and no `FollowUp(FU1)` row yet → due `FU1`; or `onDate - sentAt >= 10 days`, `FollowUp(FU1)` exists, no `FollowUp(FU2)` yet → due `FU2`. FR-009, Story 4 Acceptance #1.
- Server Action `recordFollowUpDone(sequenceId, followUpNumber, sentAt, channel)` → **(new)** `recordFollowUp(sequenceId, followUpNumber, sentAt, channel): Promise<FollowUp>` in `follow-up.ts` — plain `prisma.followUp.create` (`(sequenceId, followUpNumber)` unique constraint is the only invariant, already enforced by Postgres; matches 001 contract's "out of scope, single-row create" note). No stage change (FR-010, Story 4 Acceptance #2). `revalidatePath("/follow-ups")`.
- No standalone "keine Reaktion" action here — that flow is `closeCompanySequence` on `/companies/[id]`, linked from each row (avoids duplicating the Abschluss form).

## `/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD` (default: current week)

Plain `<form method="get">` for the range picker — no Server Action, a GET navigation is enough (`research.md` §4).

- **(new)** `getDashboardMetrics(from: Date, to: Date): Promise<DashboardMetrics>` in **(new)** `dashboard.ts` — implements the field mapping in `research.md` §8 (Kontakte/Annahmen/Views/Antworten/Termine counts, four ratios, `<60 Kontakte` flag). FR-014, FR-015.

## `/companies/closed`

- **(new)** `listClosedSequences(): Promise<ClosedSequenceEntry[]>` in `outreach-sequence.ts` — sequences with `isActive = false` (i.e. has a `Closure`), including `company`, `closure`. FR-013. Each row links to `/companies/[id]`, where `reopenCompany` (FR-017) is available.

## Summary of new files under `src/server/db/`

`contact.ts`, `connection-request.ts`, `video-event.ts`, `follow-up.ts`, `dashboard.ts` — new, one per entity/concern, matching the existing one-file-per-entity convention (`company.ts`, `outreach-sequence.ts`, `deletion-policy.ts`, `scraper-run.ts`). Reads and writes for `company.ts`/`outreach-sequence.ts` are added to the existing files alongside the functions those files already contain.
