# Phase 1 Data Model: CRM-Datenmodell

Prisma model names are English; enum *values* for the pipeline stage stay German (see `research.md` §4). All models get `id String @id @default(cuid())`, and `createdAt`/`updatedAt` timestamps unless noted otherwise.

## Overview

```
Company 1───N Vacancy
Company 1───N Contact               (exactly one isActive=true per company)
Company 1───N OutreachSequence      (exactly one isActive=true per company)
OutreachSequence 1───N PipelineStageChange
OutreachSequence 1───1 ConnectionRequest?
OutreachSequence 1───1 VideoEvent?
OutreachSequence 1───N FollowUp     (at most one per followUpNumber: FU1, FU2)
OutreachSequence 1───1 Closure?
```

## Entities

### Company (Firma)

| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| name | String | required |
| website | String? | |
| location | String | "Ort", required (FR-001) |
| employeeCountEstimate | Int? | geschätzte Mitarbeiterzahl |
| source | `CompanySource` enum | BA / KARRIERESEITE / SONSTIGE (FR-001) |
| sourceNote | String? | free text when source = SONSTIGE |
| qualified | Boolean? | null = not yet decided; FR-004 |
| exclusionReason | `ExclusionReason` enum? | set only when qualified = false |
| exclusionReasonNote | String? | free text when exclusionReason = SONSTIGES |
| createdAt / updatedAt | DateTime | |

Relations: `vacancies Vacancy[]`, `contacts Contact[]`, `sequences OutreachSequence[]`.

Constraint: `qualified = false` requires `exclusionReason` set (enforced in the service layer that writes the qualification decision — Prisma has no cross-column CHECK expressiveness worth the complexity here; covered by a unit test, not a DB constraint).

### Vacancy (Vakanz)

| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| companyId | String | FK → Company, required |
| title | String | Stellentitel (FR-002) |
| onlineSince | DateTime | "Anzeige online seit" |
| listingUrl | String | Anzeigen-URL |
| screenshotUrl | String? | path/URL to stored screenshot/PDF — file storage itself is out of scope of this data model, only the reference is kept |
| createdAt | DateTime | |

No `updatedAt` — a vacancy record is written once at research time and not edited afterward per the spec's process.

### Contact (Ansprechpartner)

| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| companyId | String | FK → Company, required |
| name | String | required |
| position | String | required |
| linkedinUrl | String | required (LinkedIn is how the contact is found — FR-003) |
| email | String? | optional |
| phone | String? | optional |
| isManagingDirector | Boolean | default false — "kann als Geschäftsführung markiert werden" (FR-003 acceptance #1) |
| isActive | Boolean | default false; exactly one true per company (research.md §10) |
| createdAt | DateTime | earlier contacts are kept, never deleted, per FR-015 |

Index: partial unique `UNIQUE (companyId) WHERE isActive` (hand-added to the migration, see research.md §6/§10 for the same mechanism applied here).

### OutreachSequence (Durchlauf)

| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| companyId | String | FK → Company, required |
| sequenceNumber | Int | 1, 2, 3… per company; unique `(companyId, sequenceNumber)` |
| currentStage | `PipelineStage` enum | denormalized, see research.md §7 |
| isActive | Boolean | default true; set false when a Closure is written; partial unique `UNIQUE (companyId) WHERE isActive` (research.md §6) |
| respondedAt | DateTime? | FR-014 — set the moment the contact responds, regardless of which attempt triggered it |
| respondedVia | `Channel` enum? | LINKEDIN / EMAIL |
| appointmentScheduledAt | DateTime? | FR-010 |
| startedAt | DateTime | when the sequence entered RECHERCHIERT |
| createdAt / updatedAt | DateTime | |

Relations: `stageChanges PipelineStageChange[]`, `connectionRequest ConnectionRequest?`, `videoEvent VideoEvent?`, `followUps FollowUp[]`, `closure Closure?`.

### PipelineStage (enum)

`RECHERCHIERT | ANGEFRAGT | VERNETZT | VIDEO_RAUS | IM_GESPRAECH | ANGEBOT` — fixed order per `readme.md`; enforcement of "no skipping stages backward" (if desired) is a service-layer rule, not encoded in the enum itself.

### PipelineStageChange (Stufenwechsel-Historie)

| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| sequenceId | String | FK → OutreachSequence, required |
| stage | `PipelineStage` enum | the stage entered |
| changedAt | DateTime | FR-005 — timestamp of the transition |

No `updatedAt` — append-only log.

### ConnectionRequest (Vernetzungsanfrage)

| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| sequenceId | String | FK → OutreachSequence, unique (1:1) |
| requestedAt | DateTime | FR-006 |
| acceptedAt | DateTime? | FR-006 |
| channel | `Channel` enum | default LINKEDIN; kept explicit per FR-013 ("nie zwei Kanäle parallel" needs every attempt to record its channel) |

### VideoEvent (Video-Event)

| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| sequenceId | String | FK → OutreachSequence, unique (1:1) |
| hook | String | Beobachtung/Aufhänger (FR-007) |
| loomUrl | String | FR-007 |
| sentAt | DateTime | FR-007 |
| channel | `Channel` enum | FR-007 |
| viewed | Boolean | default false; FR-008 |
| viewDurationSeconds | Int? | FR-008 |

### FollowUp

| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| sequenceId | String | FK → OutreachSequence, required |
| followUpNumber | `FollowUpNumber` enum | FU1 \| FU2; unique `(sequenceId, followUpNumber)` |
| sentAt | DateTime | FR-009 |
| channel | `Channel` enum | FR-013 |

No response fields here — response lives on `OutreachSequence` (research.md §8).

### Closure (Abschluss)

| Field | Type | Notes |
|---|---|---|
| id | String (cuid) | PK |
| sequenceId | String | FK → OutreachSequence, unique (1:1) |
| result | `ClosureResult` enum | TERMIN \| ABSAGE \| KEINE_REAKTION (FR-011) |
| closedAt | DateTime | |
| followUpDate | DateTime? | Wiedervorlage — auto-set to closedAt + 3 months when result ∈ {ABSAGE, KEINE_REAKTION} (FR-012) |
| deletionDate | DateTime? | Löschdatum — auto-set per the (currently unconfirmed) retention constant when result ∈ {ABSAGE, KEINE_REAKTION} (research.md §9); stays null for TERMIN (Acceptance Scenario 2, Story 4) |

Writing a `Closure` sets `OutreachSequence.isActive = false` in the same transaction.

## Shared enums

- `CompanySource`: `BA | KARRIERESEITE | SONSTIGE`
- `ExclusionReason`: `EIGENES_RECRUITING | KONZERN | VERMITTLER_BEAUFTRAGT | FUENF_PLUS_VAKANZEN | SONSTIGES`
- `Channel`: `LINKEDIN | EMAIL`
- `FollowUpNumber`: `FU1 | FU2`
- `ClosureResult`: `TERMIN | ABSAGE | KEINE_REAKTION`

## Requirements traceability

| Requirement | Covered by |
|---|---|
| FR-001 | Company (name, website, location, employeeCountEstimate, source) |
| FR-002 | Vacancy |
| FR-003 | Contact (+ partial unique active index) |
| FR-004 | Company.qualified / exclusionReason |
| FR-005 | OutreachSequence.currentStage + PipelineStageChange |
| FR-006 | ConnectionRequest |
| FR-007 | VideoEvent (send fields) |
| FR-008 | VideoEvent (viewed, viewDurationSeconds) |
| FR-009 | FollowUp |
| FR-010 | OutreachSequence.appointmentScheduledAt |
| FR-011 | Closure.result |
| FR-012 | Closure.followUpDate / deletionDate (auto-suggestion is service-layer logic, tested against the retention constant) |
| FR-013 | ConnectionRequest.channel + VideoEvent.channel + FollowUp.channel, each individually queryable per sequence (max 4 rows total) |
| FR-014 | OutreachSequence.respondedAt/respondedVia; resetting Closure is a service-layer operation (delete/null the Closure row, set isActive back to true) — the model doesn't forbid it |
| FR-015 | Contact rows are never deleted, only isActive toggled |

## Non-goals of this data model

- No REST/API contract — this feature is the persistence layer only; the "Web-App (CRM-Kern)" spec (see `todo.md`) will define the routes that use it.
- No file storage for screenshots/PDFs — only a URL/path reference field.
- No hard-delete job implementing the Löschkonzept — only the proposed `deletionDate` field; actual deletion enforcement is a future scheduled job (per `todo.md`'s "Offen/später" and the spec's own Assumption that deletion always needs manual confirmation).
