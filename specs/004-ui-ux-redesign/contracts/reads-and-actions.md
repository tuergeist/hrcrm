# Contract: routes, reads, and Server Action reuse

This feature adds no REST/tRPC surface, same as `specs/003-web-app-crm-kern`. Every Server Action listed as **(existing)** is called unchanged from a new UI surface — this feature does not modify its behavior, only where/how it's invoked from. **(new)** marks a new `src/server/db`/`src/lib` function. **(changed)** marks an existing function whose return shape is extended (additive, no signature break).

## `/today` (new — the new `/` redirect target)

Read-only. Server Component calls:

- **(new)** `getTodayOverview(onDate: Date): Promise<TodayOverview>` in **(new)** `src/server/db/today.ts` — `data-model.md`. Internally calls the existing `getDueFollowUps` plus three new sibling queries, all four in one `Promise.all`.

No Server Actions on this route — every entry links to `/companies/[id]` (or, for follow-ups, reuses the existing `/follow-ups` recording form pattern inline, same `recordFollowUpDone` action as `/follow-ups` — see below) where the actual write happens. FR-001–FR-003, FR-011, FR-012.

### Inline follow-up recording on `/today`

The "Fällige Follow-ups" section reuses **(existing)** `recordFollowUpDone(sequenceId, formData)` from `src/app/follow-ups/actions.ts` directly (imported, not duplicated) — same action, same `revalidatePath("/follow-ups")`, with one addition: it must also `revalidatePath("/today")` so the entry disappears from both lists after recording. This is the one **(changed)** Server Action in this feature (`revalidatePath` list extended, logic untouched).

## `/pipeline`

Read: **(changed)** `getActivePipelineBoard()` in `outreach-sequence.ts` — extended return shape, `data-model.md`. `tests/integration/pipeline-board.test.ts` gets new cases for the added fields.

Server Actions (new usage, not new actions) — pipeline cards get quick-action buttons calling three **(existing)** actions from `src/app/companies/[id]/actions.ts`, bound with default values instead of an open form (`research.md` §4):

| Card condition | Quick action button | Calls (existing, unchanged) | Also revalidates (existing) |
|---|---|---|---|
| `RECHERCHIERT`, qualified, has active contact, no request | "Anfrage senden" | `sendConnectionRequest(companyId, sequenceId, {requestedAt: today, channel: LINKEDIN})` | `/pipeline` |
| `ANGEFRAGT`, request sent, not accepted | "Annahme erfassen" | `acceptConnectionRequest(companyId, sequenceId, {acceptedAt: today})` | `/pipeline` |
| `VIDEO_RAUS`, video viewed, no response | "Antwort erhalten" | `recordCompanyResponse(companyId, sequenceId, {respondedAt: today, channel: LINKEDIN})` | `/pipeline`, `/follow-ups` |
| any other state | — (no quick action) | — | link to `/companies/[id]` only |

FR-006, FR-007, Story 3 Acceptance #1–#2.

## `/companies/[id]`

Read: **(existing)** `getCompanyDetail(companyId)`, unchanged. New presentation logic layered on top:

- **(new)** `getNextAction(input): NextActionId` in `src/lib/next-action.ts`, called from the page/section component with a projection of the fetched `CompanyDetail` — `data-model.md`, `research.md` §3. Pure, no DB call of its own.
- Every write action on this page (`setCompanyQualification`, `addContact`, `updateContact`, `setActiveContactAction`, `sendConnectionRequest`, `acceptConnectionRequest`, `sendVideo`, `recordVideoView`, `recordCompanyResponse`, `closeCompanySequence`, `reopenCompany`) is **(existing)**, unchanged — only which one renders as an open form (the one matching `getNextAction`'s result) vs. a collapsed `<details>` summary changes. FR-004, FR-005, Story 2.

## `/dashboard`

Read: **(existing)** `getDashboardMetrics(from, to)`, unchanged — only its presentation changes (SVG charts instead of tiles, `research.md` §6). No new/changed `src/server/db` function.

## `/follow-ups`, `/companies/new`, `/companies/closed`

Unchanged reads and actions (`getDueFollowUps`/`recordFollowUpDone`, `createCompanyWithVacancy`/`createCompany`, `listClosedSequences`) — this feature only restructures these pages' layout/visual presentation (`PageHeader`, `EmptyState`, `loading.tsx`, `STAGE_COLORS` where a stage is shown), per FR-008/FR-009.
