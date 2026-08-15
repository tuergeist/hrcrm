# Contract: outreach-sequence service layer

This feature has no HTTP/REST surface — it is the persistence layer only (see `data-model.md` "Non-goals"). The contract other code (and the future "Web-App (CRM-Kern)" feature) can rely on is a small set of service functions in `src/server/db/outreach-sequence.ts` that are the *only* sanctioned write path for the invariants documented in `research.md`. Direct `prisma.outreachSequence.update(...)` calls that bypass these functions are not part of the contract and must not be used to change `currentStage`, `isActive`, or `Closure`.

Each function signature below is the unit the TDD cycle targets: a failing test against this signature comes first, then the implementation.

## `setQualification(companyId: string, qualified: boolean, exclusionReason?: ExclusionReason, exclusionReasonNote?: string): Promise<Company>`

- Lives in `src/server/db/company.ts` (the other functions in this contract live in `src/server/db/outreach-sequence.ts`).
- Rejects (throws) when `qualified` is `false` and no `exclusionReason` is given — Prisma's schema DSL can't express this cross-column constraint as a DB CHECK, so it's enforced here (data-model.md "Company").
- When `qualified` is `true`, clears any prior `exclusionReason`/`exclusionReasonNote` (a requalified company carries no exclusion reason).

## `startOutreachSequence(companyId: string, startedAt?: Date): Promise<OutreachSequence>`

- Creates the first `OutreachSequence` for `companyId` (`sequenceNumber: 1`, `currentStage: RECHERCHIERT`, `isActive: true`, `startedAt`) and inserts the matching initial `PipelineStageChange` row (`stage: RECHERCHIERT`) in the same transaction — same pattern as `advancePipelineStage`, so the initial stage is written through a sanctioned path too, not a bare `prisma.outreachSequence.create` (research.md §7: "all stage transitions go through one service function" is read to include the sequence's first stage, not only later transitions).
- Rejects (throws) if `companyId` already has an active sequence (`isActive = true`) — matches the partial unique index `UNIQUE (companyId) WHERE isActive`; starting a second concurrent sequence for the same company is a `sequenceNumber` increment, which is out of scope of this contract (no feature currently re-opens a closed company for a second outreach round).
- Added for `specs/002-bfa-scraper`: the scraper creates `Company` rows outside of a single nested `prisma.company.create` write (via `findOrCreateCompany`, which first needs the new row's id), so it cannot rely on the plain-nested-create path that the "Out of scope" section below still covers for a manually-researched company. Any future caller that also creates a company standalone (not nested under one `company.create` call) should use this function too, for the same reason.

## `advancePipelineStage(sequenceId: string, stage: PipelineStage, changedAt?: Date): Promise<OutreachSequence>`

- Inserts a `PipelineStageChange` row and updates `OutreachSequence.currentStage` in one transaction.
- Rejects (throws) if `sequenceId` does not resolve to an active sequence (`isActive = false`).
- Does not enforce forward-only stage order — a correction (moving a stage back) is allowed; the history log is the audit trail.

## `setActiveContact(companyId: string, contactId: string): Promise<Contact>`

- Sets `Contact.isActive = true` for `contactId` and `false` for any other contact of the same company, in one transaction.
- Rejects if `contactId` does not belong to `companyId`.
- Does not touch `OutreachSequence` or `currentStage` (FR-003/Assumptions: pipeline status survives a contact change).

## `recordResponse(sequenceId: string, respondedAt: Date, channel: Channel): Promise<OutreachSequence>`

- Sets `respondedAt`/`respondedVia` on the sequence.
- If the sequence already has a `Closure`, deletes it and sets `isActive = true` again (FR-014's "Antwort... muss... die Löschfrist zurücksetzen können").
- Advances `currentStage` to `IM_GESPRAECH` via `advancePipelineStage` in the same transaction.

## `closeSequence(sequenceId: string, result: ClosureResult, closedAt?: Date): Promise<Closure>`

- Creates the `Closure` row and sets `OutreachSequence.isActive = false`, in one transaction.
- When `result` is `ABSAGE` or `KEINE_REAKTION`: sets `followUpDate = closedAt + 3 months` and `deletionDate = closedAt + DELETION_RETENTION_MONTHS` (constant — see `research.md` §9, value pending Löschkonzept sign-off).
- When `result` is `TERMIN`: leaves `followUpDate`/`deletionDate` null (Acceptance Scenario 2, Story 4).
- Rejects if the sequence already has a `Closure` (use `recordResponse` first to reopen before closing again).

## `countContactAttempts(sequenceId: string): Promise<number>`

- Returns how many of {ConnectionRequest, VideoEvent, FollowUp×2} exist for the sequence (0–4).
- Read-only helper backing the "4 Kontakte" rule (FR-013/SC-004) and the channel-per-attempt audit — does not enforce the limit itself, callers decide what to do at 4.

## Out of scope for this contract

- Creating `Company`, `Vacancy`, and the first `Contact`/`OutreachSequence` for a newly researched company as one atomic nested `prisma.company.create({ data: { ..., sequences: { create: { ... } } } })` call — still sufficient as-is (no invariant beyond normal FK integrity, and `currentStage` is only ever written once by that single call, so research.md §7's drift concern doesn't apply to it).
- `startOutreachSequence` above exists for the narrower case where the `Company` row is already created by a separate, earlier call and the `OutreachSequence` has to be added afterward against a known `companyId` — nested create isn't available in that shape. `specs/002-bfa-scraper` is the first caller in this situation (`findOrCreateCompany` needs the new company's id before it knows whether an `OutreachSequence` still needs to be started, since an existing company may already have one).
- Recording a `ConnectionRequest`/`VideoEvent`/`FollowUp` itself — each is a single-row create scoped to one sequence with a uniqueness constraint Postgres already enforces (`sequenceId` unique for the first two, `(sequenceId, followUpNumber)` unique for the third); no cross-table invariant requires a wrapper.
