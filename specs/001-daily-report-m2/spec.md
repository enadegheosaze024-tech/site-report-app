# Feature Specification: Daily Report Milestone 2

**Feature Branch**: `feat/m2-daily-report`

**Created**: 2027-01-01

**Status**: Draft

**Input**: User description: Daily Report CRUD with all 6 sections (header, materials, equipment, stockpile, work, sign-off), offline draft persistence via IndexedDB, HTS/total calculations, sync status UI, and E2E tests covering create-report-offline → reconnect → sync → verify totals. Scope only the missing deliverables: useDailyReport hook, useReportCalculations hook, ReportView page, and daily-report E2E spec. Everything else in Milestone 2 is already implemented.

## User Scenarios & Testing *(mandatory)*

<!--
  IMPORTANT: User stories should be PRIORITIZED as user journeys ordered by importance.
  Each user story/journey must be INDEPENDENTLY TESTABLE - meaning if you implement just ONE of them,
  you should still have a viable MVP (Minimum Viable Product) that delivers value.

  Assign priorities (P1, P2, P3, etc.) to each story, where P1 is the most critical.
  Think of each story as a standalone slice of functionality that can be:
  - Developed independently
  - Tested independently
  - Deployed independently
  - Demonstrated to users independently
-->

### User Story 1 - Create a daily report and view its saved sections (Priority: P1)

[Describe this user journey in plain language]

A site reporter opens the report editor, fills in the report header (project, location, report number, date, weather) and at least one entry in each section (materials, equipment, stockpile, work), adds sign-off fields, and saves. The saved report then appears in the saved reports list.

**Why this priority**: Core value of Milestone 2 — without report creation and persistence there is no daily report feature.

**Independent Test**: Can be fully tested by filling the editor, saving, and confirming the report appears in /report/list.

**Acceptance Scenarios**:

1. **Given** an authenticated user on /report/new, **When** they complete header, one material, one equipment row, one stockpile item, one work item, and sign-off, then save, **Then** the report appears in /report/list with the correct project name and report number.

### User Story 2 - Create a report offline, reconnect, sync, and verify totals (Priority: P2)

[Describe this user journey in plain language]

A reporter creates a report while offline (draft persisted to IndexedDB), then reconnects to the network. The draft syncs to Supabase in the background, the sync status updates to synced, and the calculated totals (HTS, material qty, equipment count, etc.) match what was entered.

**Why this priority**: Offline-first is a core non-functional requirement of the project; sync verifies data integrity end-to-end.

**Independent Test**: Can be fully tested by going offline, creating a report, going back online, and confirming sync status and totals.

**Acceptance Scenarios**:

1. **Given** an authenticated user offline on /report/new, **When** they create a report and save it as a draft, **Then** the draft persists locally and totals display correctly.
2. **Given** a saved offline draft, **When** the user reconnects and reloads /report/list, **Then** the draft syncs to Supabase and sync status becomes synced.
3. **Given** a synced report, **When** the user opens it, **Then** the displayed totals match the entered values (HTS sum, material qty, equipment count).

### User Story 3 - Open and view a saved report in read-only mode (Priority: P2)

[Describe this user journey in plain language]

A user clicks a saved report from /report/list and views it read-only, including all sections, calculations, sign-off fields, and print/export affordances.

**Why this priority**: Report review/read-only access is required before export (Milestone 4) and completes the CRUD read path.

**Independent Test**: Can be fully tested by clicking an existing report in /report/list and confirming read-only display of all sections.

**Acceptance Scenarios**:

1. **Given** an existing saved report, **When** the user selects it from /report/list, **Then** a read-only view shows header, all sections with totals, and sign-off fields.
2. **Given** an empty report (no sections), **When** viewed, **Then** all sections show zero totals (not null or blank).

## Edge Cases

- What happens when a report has no entries in any section? → All section totals render as 0, not null or blank.
- How does the system handle going offline mid-edit? → The draft persists to IndexedDB and syncs on reconnect.
- What happens when a local draft is newer than the remote report? → The local draft is preserved with an unsaved-changes indicator, not silently overwritten.
- What happens when the same report is saved on two devices while offline? → A conflict sync status is shown and the user is prompted (last-write-wins default).

## Requirements *(mandatory)*

<!--
  ACTION REQUIRED: The content in this section represents placeholders.
  Fill them out with the right functional requirements.
-->

### Functional Requirements

- **FR-001**: Users MUST be able to create a daily report with header, materials, equipment, stockpile, work, and sign-off sections.
- **FR-002**: Users MUST be able to save a report as a local draft when offline.
- **FR-003**: Users MUST be able to reconnect and sync pending drafts to the server.
- **FR-004**: Users MUST be able to view a saved report in read-only mode.
- **FR-005**: Section totals MUST calculate automatically: materials qty, equipment count and HTS sum, stockpile qty, work qty.
- **FR-006**: Empty sections MUST total to 0, never null or blank.
- **FR-007**: Sync status MUST be shown per record (synced / pending / conflict) plus a global banner.
- **FR-008**: A saved report MUST appear in the saved reports list.

## Key Entities *(include if feature involves data)*

- **Daily Report**: report header fields (project, location, report number, date, weather, remark), sign-off fields, and calculated totals.
- **Material Delivery**: material name, unit, quantity (contributes to total materials qty and distinct material count).
- **Equipment Entry**: equipment id, category, unit number, HTS operating hours (contributes to equipment count and total HTS).
- **Stockpile Entry**: material name, unit, quantity (contributes to total stockpile qty and distinct material count).
- **Work Entry**: item number, work description, unit, quantity (contributes to total work qty and distinct work item count).
- **Draft Record**: locally persisted report with sync status and last-synced timestamp for offline-first behavior.

## Success Criteria *(mandatory)*

<!--
  ACTION REQUIRED: Define measurable success criteria.
  These must be technology-agnostic and measurable.
-->

### Measurable Outcomes

- **SC-001**: A reporter can create and save a complete daily report (all 6 sections) and see it in the saved reports list.
- **SC-002**: A report created offline syncs to the server on reconnect and its sync status becomes synced.
- **SC-003**: All section totals display correctly and sum to 0 for an empty report (never null or blank).
- **SC-004**: E2E tests cover offline create → reconnect → sync → verify totals end to end.

## Assumptions

<!--
  ACTION REQUIRED: The content in this section represents placeholders.
  Fill them out with the right assumptions based on reasonable defaults
  chosen when the feature description did not specify certain details.
-->

- Authentication (Milestone 1) is already complete and available for report creation.
- Supabase tables (daily_reports, material_deliveries, equipment_entries, stockpile_entries, work_entries) and RLS policies from Milestone 1 are already in place.
- The report editor page, all six section components, ReportHeader, SignOff, SyncBadge, SyncBanner, reportDraftStore, and reportSnapshotStore already exist; only useDailyReport, useReportCalculations, ReportView, and daily-report E2E spec are missing.
- Existing report data and state shape from Milestone 2 implementation is preserved; no existing working code is removed.
