# Stuck Candidates v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A web page (plus a command-line version) that turns a weekly Discovered CSV export into one ready-to-send "stuck candidates" email per hiring manager, and accounts for every row.

**Architecture:** All logic lives in a framework-free TypeScript module (`src/core/`) that the Next.js page, the CLI and the tests all call through one function, `buildReport()`. The page reads the file in the browser; nothing is uploaded. Rules (days and wording) live in one file.

**Tech Stack:** Next.js 16.5 (App Router) + React 19 + TypeScript + Tailwind CSS 4, Papa Parse 5.7, Vitest 5, Playwright 1.65, tsx, Docker (Next.js standalone output), GitHub Actions, Vercel.

**Spec:** [docs/definition-of-done.md](../definition-of-done.md)

## Global Constraints

- `src/core/` imports nothing from React, Next.js or Node (`fs`, `path`, `Buffer`). It uses relative imports only, so the CLI, tests and browser all load it unchanged.
- Dates are plain `YYYY-MM-DD` strings (`IsoDate`); day counts use UTC math. "Today" is the **local** date (`toIsoLocal`).
- "Days stuck" = calendar days from Status Date to the as-of date.
- Stuck limits: Assessment Completed and Interview Requested at **3 days or more**; New candidate, Send Assessment, Interview Scheduled and Offer Sent at **more than 7 days** (`minDays: 8`). Hired and Rejected are never stuck.
- Stale-file warning when the newest date in the file is **more than 3 days** before the as-of date (`STALE_FILE_DAYS = 3`).
- Every data row ends up in exactly one bucket: `rowsRead = duplicatesRemoved + conflictRowsMerged + stuck + noDate + needsLook + onTrack + closed`. Every report test asserts this.
- Only made-up data (`@example.com` emails) in fixtures and samples.
- Each "Checkpoint" below is a commit on `main`, with the message given, made in this folder (Allan's choice). No git worktrees, no second clones.
- Before any code that uses a library, check its current docs with Context7.
- The customer questions in the definition of done went to Discovered once, on 9 Dec 2026. The build doesn't wait for answers: it follows the assumptions written there. If an answer changes a rule, the change goes into the revision round as a CHANGELOG entry.

## Review Focus

1. **A name or job containing HTML** (`<b>Zed</b>`, `<script>`) must show as plain text in the email preview, the copied email and the .eml. Owned by Task 6.
2. **CSV saved from Excel on Windows (Windows-1252)**: "José Peña" must read correctly, not as "Jos� Pe�a". Owned by Task 3 (`decodeCsvBytes`).
3. **Opening the page early in the morning in the Philippines**: "today" must be the local date, not yesterday's UTC date. Owned by Task 2 (`toIsoLocal`).
4. **An export with a title line above the headers, or headers the tool doesn't recognize**: a clear message naming the missing columns and the columns it did find, never a crash. Owned by Task 3/5.
5. **Two columns with the same meaning** (two "Status" columns): the first is used and the second is listed as ignored. Owned by Task 3.

---

## Execution waves

Tasks in the same wave touch different files and can run in parallel.

| Wave | Tasks |
|---|---|
| 1 | Task 1 |
| 2 | Task 2, Task 3, Task 10 |
| 3 | Task 4, Task 6 |
| 4 | Task 5 |
| 5 | Task 7, Task 8 |
| 6 | Task 9 |
| 7 | Task 11 |
| 8 | Task 12 (only after Allan approves publishing) |

---

### Task 1: Project scaffold, shared types, sample files

**Files:**
- Create (via create-next-app in the scratchpad, then copied in): `package.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`, `src/app/*`, `AGENTS.md`
- Create: `CLAUDE.md`, `.gitignore`, `vitest.config.ts`, `playwright.config.ts`, `src/core/types.ts`, `tests/unit/smoke.test.ts`
- Create: `public/samples/sample-export.csv` (exact copy of the sample Discovered sent)
- Create: `public/samples/messy/*.csv` (contents below)

**Interfaces:**
- Produces: every type in `src/core/types.ts` (below); npm scripts `dev build start lint typecheck test test:e2e report samples:large`.

- [ ] **Step 1: Scaffold.** `create-next-app` refuses a non-empty folder, so run it in the scratchpad and copy the result in (not `node_modules`, not `.git`):
  `npx create-next-app@16.5.1 stuck-candidates --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --agents-md --no-agent-feedback --disable-git --yes`
  Then `npm install` here. Add dev deps `vitest @playwright/test tsx @types/papaparse` and dep `papaparse`. Set `output: 'standalone'` in `next.config.ts`.
- [ ] **Step 2: Scripts** in `package.json`: `"typecheck": "tsc --noEmit"`, `"test": "vitest run"`, `"test:e2e": "playwright test"`, `"report": "tsx src/cli/report.ts"`, `"samples:large": "tsx scripts/generate-large-csv.ts"`.
- [ ] **Step 3: Configs.** `vitest.config.ts` includes `tests/unit/**/*.test.ts`. `playwright.config.ts`: `testDir: 'tests/e2e'`, chromium only, `webServer: { command: 'npm run build && npm run start -- -p 3100', url: 'http://localhost:3100', reuseExistingServer: !process.env.CI, timeout: 240_000 }`, `use.baseURL` the same URL.
- [ ] **Step 4: `.gitignore`**: the create-next-app defaults plus `out/`, `test-results/`, `playwright-report/`, `*.log`. Nothing else.
  **`.gitattributes`**: `* text=auto eol=lf`, plus `public/samples/messy/problems.csv -text`. That file's BOM and CRLF endings are the test, so git must keep its bytes exactly on every machine and in CI.
- [ ] **Step 5: `src/core/types.ts`**, exactly:

```ts
export type Field = 'name' | 'email' | 'job' | 'manager' | 'status' | 'statusDate' | 'score';
export type StatusKey = 'new' | 'send_assessment' | 'assessment_completed' | 'interview_requested'
  | 'interview_scheduled' | 'offer_sent' | 'hired' | 'rejected';
export type ActiveStatusKey = Exclude<StatusKey, 'hired' | 'rejected'>;
export type DateOrder = 'MDY' | 'DMY';
export type IsoDate = string; // 'YYYY-MM-DD'

export interface RawRow { rowNumber: number; cells: string[] } // spreadsheet row number; header row is 1
export interface CsvTable { headers: string[]; rows: RawRow[]; blankRowsSkipped: number }
export interface ColumnMap {
  index: Partial<Record<Field, number>>;
  used: { field: Field; header: string }[];
  ignored: string[];
  missingRequired: Field[]; // from ['name', 'status']
  missingOptional: Field[];
}
export interface DateOrderResult { order: DateOrder; reason: string; conflicting: boolean }
export interface Note { kind: 'flag' | 'info'; text: string }
export interface Application {
  rowNumber: number; name: string; email: string; job: string;
  manager: string; // '' when blank
  statusRaw: string; status: StatusKey | null;
  dateRaw: string; date: IsoDate | null; dateProblem: string | null;
  score: string; notes: Note[];
}
export type Outcome = 'stuck' | 'no_date' | 'needs_look' | 'on_track' | 'closed';
export interface Evaluation { outcome: Outcome; days: number | null; reason: string; action: string }
export interface ReportItem extends Evaluation { app: Application }
export interface ManagerList { manager: string; isUnassigned: boolean; stuck: ReportItem[]; noDate: ReportItem[] }
export interface Summary {
  rowsRead: number; duplicatesRemoved: number; conflictRowsMerged: number;
  stuck: number; noDate: number; needsLook: number; onTrack: number; closed: number;
}
export interface FileInfo {
  encoding: 'utf-8' | 'windows-1252'; columns: ColumnMap; dateOrder: DateOrderResult | null;
  blankRowsSkipped: number; newestDate: IsoDate | null;
}
export interface Fatal { code: 'empty' | 'missing_columns'; message: string }
export interface Report {
  asOf: IsoDate; staleFileDays: number | null; summary: Summary; file: FileInfo | null;
  fatal: Fatal | null; managers: ManagerList[]; needsLook: ReportItem[];
}
export interface Rule { minDays: number; reason: string; action: string }
export type Rules = Record<ActiveStatusKey, Rule>;
export interface EmailDraft { to: string; subject: string; text: string; html: string; fileName: string }
```

- [ ] **Step 6: Sample and messy files.** Copy the sample to `public/samples/sample-export.csv`. Create these exactly:
  - `messy/empty.csv`: 0 bytes.
  - `messy/headers-only.csv`: `Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score`
  - `messy/reordered-and-renamed.csv`:
    ```
    Stage,Last Updated,Candidate,Source,Manager,Position,E-mail
    Assessment Completed,2026-11-20,Ada Quill,Indeed,Dana Wu,Office Assistant,ada.quill@example.com
    Interview Requested,2026-11-29,Ben Rook,Referral,Dana Wu,Office Assistant,ben.rook@example.com
    ```
  - `messy/day-first-dates.csv`:
    ```
    Candidate Name,Hiring Manager,Status,Status Date
    Cleo Day,Mike Torres,Offer Sent,25/11/2026
    Dan Moss,Mike Torres,Offer Sent,03/11/2026
    ```
  - `messy/problems.csv`: UTF-8 with BOM and CRLF line endings; line 7 holds a single space:
    ```
    Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score
    "Lopez, Kai",kai.l@example.com,Plumber,Mike Torres,Assessment Completed,2026-11-20,80
    Mia Fox,mia.fox@example.com,Plumber,Mike Torres,On Hold,2026-11-01,
    Noor Vale,noor.vale@example.com,Plumber,Mike Torres,Offer Sent,next tuesday,
    Otis Reed,otis.reed@example.com,Plumber,Mike Torres,Interview Scheduled,2026-12-25,
    ,ghost@example.com,Plumber,Mike Torres,New candidate,2026-11-01,
     
    Pam Grey,PAM.GREY@example.com ,Plumber,mike  torres ,Interview Requested,Nov 20 2026,
    ```
  - `messy/missing-status-column.csv`:
    ```
    Candidate Name,Hiring Manager,Status Date
    Ada Quill,Dana Wu,2026-11-20
    ```
  - `messy/semicolon.csv`:
    ```
    Candidate Name;Hiring Manager;Status;Status Date
    Ada Quill;Dana Wu;Assessment Completed;2026-11-20
    ```
  - `messy/name-and-status-only.csv`:
    ```
    Candidate Name,Status
    Ada Quill,Assessment Completed
    ```
- [ ] **Step 7: `CLAUDE.md`**: under 30 lines, starting with `@AGENTS.md`. Cover: what the tool does (one line); the commands; the `src/core/` rule from Global Constraints; test first; run `npm test` and `npm run typecheck` before saying anything is done; fixtures use made-up data only; the definition of done lives in `docs/definition-of-done.md`.
- [ ] **Step 8: Smoke test** `tests/unit/smoke.test.ts` reads `public/samples/sample-export.csv` and expects 48 lines. Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. All pass.
- [ ] **Checkpoint (Allan commits):** `chore: scaffold Next.js app, shared types and sample files`

---

### Task 2: Dates

**Files:** Create `src/core/dates.ts`; Test `tests/unit/dates.test.ts`

**Interfaces:**
- Produces:
  - `detectDateOrder(values: string[]): DateOrderResult | null`: null when the file has no slash dates.
  - `parseDate(raw: string, order: DateOrder, conflicting?: boolean): { date: IsoDate | null; problem: string | null }`
  - `daysBetween(from: IsoDate, to: IsoDate): number`
  - `toIsoLocal(d: Date): IsoDate`
  - `formatDate(iso: IsoDate): string`, for example `'Mon 30 Nov 2026'` (headings and subjects)
  - `formatDateShort(iso: IsoDate): string`, for example `'30 Nov 2026'` (inside notes and reasons)

- [ ] **Step 1: Write failing tests** (one `it` per line):
  - `parseDate('2026-11-30','MDY').date === '2026-11-30'`; `'2026-11-30T14:05:00Z'` → `'2026-11-30'`; `'2026/11/30'` → `'2026-11-30'`
  - `'12 Nov 2026'`, `'12-Nov-2026'`, `'Nov 12, 2026'`, `'Nov 12 2026'`, `'November 12 2026'` → `'2026-11-12'`
  - `parseDate('11/12/2026','MDY').date === '2026-11-12'`; `parseDate('11/12/2026','DMY').date === '2026-12-11'`; `'11/12/26'` with MDY → `'2026-11-12'`
  - `parseDate('11/12/2026','MDY', true)` → `{ date: null, problem: 'Date "11/12/2026" could be 12 Nov 2026 or 11 Dec 2026' }`
  - `parseDate('', 'MDY')` → `{ date: null, problem: 'No status date' }`; `'next tuesday'` → problem `'Date "next tuesday" could not be read'`; `'2026-02-30'` → problem `'Date "2026-02-30" could not be read'`
  - `detectDateOrder(['11/25/2026','2026-11-01'])` → `{ order: 'MDY', conflicting: false, reason: 'Read slash dates as month/day because "11/25/2026" can only be month/day' }`
  - `detectDateOrder(['25/11/2026'])` → order `'DMY'`, reason `'Read slash dates as day/month because "25/11/2026" can only be day/month'`
  - `detectDateOrder(['11/12/2026'])` → order `'MDY'`, reason `'All slash dates could be read either way; assumed US month/day'`
  - `detectDateOrder(['11/25/2026','25/11/2026'])` → `conflicting: true`
  - `detectDateOrder(['2026-11-30'])` → `null`
  - `daysBetween('2026-11-10','2026-11-30') === 20`; across a month end, `daysBetween('2026-11-28','2026-12-09') === 11`
  - `toIsoLocal(new Date(2026, 10, 30, 0, 30)) === '2026-11-30'` (local midnight, Review Focus 3)
  - `formatDate('2026-11-30') === 'Mon 30 Nov 2026'`; `formatDateShort('2026-11-30') === '30 Nov 2026'`
- [ ] **Step 2:** `npm test -- dates`: FAIL (module missing).
- [ ] **Step 3: Implement** with small regexes per format. Validate real calendar dates by building `Date.UTC(y, m-1, d)` and checking the parts round-trip. Two-digit years mean 20xx.
- [ ] **Step 4:** `npm test -- dates`: PASS. `npm run typecheck`: PASS.
- [ ] **Checkpoint:** `feat(core): read dates in mixed formats and detect day/month order`

---

### Task 3: Read the CSV, match columns and statuses

**Files:** Create `src/core/csv.ts`, `src/core/columns.ts`, `src/core/statuses.ts`; Test `tests/unit/csv.test.ts`, `tests/unit/columns.test.ts`, `tests/unit/statuses.test.ts`

**Interfaces:**
- Produces:
  - `decodeCsvBytes(bytes: Uint8Array): { text: string; encoding: 'utf-8' | 'windows-1252' }`: tries `TextDecoder('utf-8', { fatal: true })`, else falls back to `windows-1252`. Strips the BOM.
  - `readCsv(text: string): CsvTable`: Papa Parse with `header: false`, `skipEmptyLines: false`, delimiter auto-detected. The first non-blank record is the header. Rows whose cells are all blank are counted in `blankRowsSkipped`. `rowNumber` = record index + 1. Cells are padded or cut to the header length.
  - `mapColumns(headers: string[]): ColumnMap`
  - `normalizeStatus(raw: string): StatusKey | null`; `STATUS_LABELS: Record<StatusKey, string>`

- [ ] **Step 1: Write failing tests:**
  - csv: the sample gives 7 headers, 47 rows, row 2 `cells[0] === 'Kai Lopez'`, last row `rowNumber === 48`. `problems.csv` (read as bytes, then decoded): headers[0] is `'Candidate Name'` (BOM gone), 6 rows, `blankRowsSkipped === 1`, the first cell is `'Lopez, Kai'`. `semicolon.csv` gives 4 headers. `''` gives `{ headers: [], rows: [], blankRowsSkipped: 0 }`.
  - Encoding (Review Focus 2): `decodeCsvBytes(new Uint8Array([0x4a,0x6f,0x73,0xe9]))` → `{ text: 'José', encoding: 'windows-1252' }`; UTF-8 bytes for `'José'` → `encoding: 'utf-8'`.
  - columns: the sample headers map all 7 fields, with `ignored: []` and `missingRequired: []`. For `reordered-and-renamed.csv` headers: `index.status === 0`, `index.statusDate === 1`, `index.name === 2`, `index.manager === 4`, `index.job === 5`, `index.email === 6`, `ignored` equals `['Source']`, `missingOptional` equals `['score']`. `['Candidate Name','Hiring Manager','Status Date']` gives `missingRequired` equal to `['status']`. Review Focus 5: `['Name','Status','Status']` maps status to index 1 and has `ignored` equal to `['Status']`.
  - statuses: `normalizeStatus(' interview  REQUESTED ') === 'interview_requested'`; `'Assessment Complete' → 'assessment_completed'`; `'Withdrawn' → 'rejected'`; `'On Hold' → null`; `STATUS_LABELS.new === 'New candidate'`.
- [ ] **Step 2:** Run the tests: FAIL.
- [ ] **Step 3: Implement.** Header and status matching: lowercase, then strip everything that isn't a-z or 0-9, then look up aliases:
  - name: `candidatename candidate name fullname applicantname applicant`
  - email: `email emailaddress candidateemail`
  - job: `jobtitle job position role jobname opening`
  - manager: `hiringmanager manager hiringmanagername`
  - status: `status stage candidatestatus currentstatus pipelinestage`
  - statusDate: `statusdate laststatuschange statuschanged statusupdated lastupdated updated stagedate`
  - score: `assessmentscore score testscore`

  Status aliases:
  - new: `new newcandidate applied newapplicant`
  - send_assessment: `sendassessment assessmentsent`
  - assessment_completed: `assessmentcompleted assessmentcomplete completedassessment`
  - interview_requested: `interviewrequested invitedtointerview interviewinvited`
  - interview_scheduled: `interviewscheduled interviewbooked`
  - offer_sent: `offersent offered offerextended`
  - hired: `hired`
  - rejected: `rejected declined withdrawn notselected disqualified archived`
- [ ] **Step 4:** Run the tests: PASS. `npm run typecheck`: PASS.
- [ ] **Checkpoint:** `feat(core): read CSV safely and match columns and statuses by name`

---

### Task 4: Rules, clean-up, duplicates, the stuck decision

**Files:** Create `src/core/rules.ts`, `src/core/normalize.ts`, `src/core/dedupe.ts`, `src/core/evaluate.ts`; Test `tests/unit/normalize.test.ts`, `tests/unit/dedupe.test.ts`, `tests/unit/evaluate.test.ts`

**Interfaces:**
- Consumes: Task 2 (`parseDate`, `daysBetween`), Task 3 (`normalizeStatus`, `CsvTable`, `ColumnMap`).
- Produces:
  - `DEFAULT_RULES: Rules` and `STALE_FILE_DAYS = 3`, both in `rules.ts`
  - `toApplications(table: CsvTable, columns: ColumnMap, dateOrder: DateOrderResult | null): Application[]`
  - `dedupe(apps: Application[]): { apps: Application[]; duplicatesRemoved: number; conflictRowsMerged: number }`
  - `evaluate(app: Application, asOf: IsoDate, rules: Rules): Evaluation`

- [ ] **Step 1: `DEFAULT_RULES`**, copied word for word from the spec table: `assessment_completed {3, 'Finished the assessment, nobody has called', 'Call to invite them to an interview, or reject'}`, `interview_requested {3, "Invited to interview, hasn't booked", 'Call or text to help them book, or resend the booking link'}`, `new {8, 'Waiting for a first look', 'Review: send the assessment or reject'}`, `send_assessment {8, 'Assessment not finished', 'Check it was sent, remind the candidate, or close'}`, `interview_scheduled {8, 'No interview result recorded', 'Record the result: offer or reject'}`, `offer_sent {8, 'No answer to the offer', 'Call about the offer and agree a deadline'}`.
- [ ] **Step 2: Write failing tests:**
  - normalize: trims every cell and collapses inner spaces in name and manager; lowercases and trims email (`'PAM.GREY@example.com '` → `'pam.grey@example.com'`). A missing column gives `''`. A status of `New candidate` or `Send Assessment` with a non-blank score gets the flag note `'Has an assessment score (72), so the status may be out of date'`.
  - dedupe, on the sample (asOf not needed): `duplicatesRemoved === 1` (rows 5 and 47); `conflictRowsMerged === 2`; the kept rows are 48 (Rosa Lopez, Plumber) and 24 (Tara Reyes, HVAC). Row 24 has the flag `'2 rows for this job: New candidate (30 Nov 2026, row 24) and Offer Sent (24 Nov 2026, row 25). Check which is right in Discovered'`. Row 7 (Rosa Lopez, HVAC) has the info note `'Also applied for: Plumber'`. People are matched by email, or by `name:` + lowercased name when the email is blank. "Same job" compares job titles lowercased with spaces collapsed. The newest date wins, a null date loses, and a tie keeps the earlier row.
  - evaluate:
    - Assessment Completed: 2 days → `on_track`, 3 days → `stuck` with `days: 3`.
    - Offer Sent: 7 days → `on_track`, 8 days → `stuck`.
    - Rejected → `closed`, even with no date.
    - Status `null` → `needs_look` with reason `'Status "On Hold" is not one the tool knows'`.
    - Blank name → `needs_look` with reason `'No candidate name'`.
    - `date: null` with `dateProblem: 'No status date'` → `no_date` with that problem as the reason and action `'Check the status date in Discovered'`.
    - A date after asOf → `no_date` with reason `'Date 25 Dec 2026 is after the as-of date'`.
    - Not stuck but carrying a flag note → `needs_look`, with the flag texts joined by `'; '` as the reason and action `'Check the record in Discovered'`.
- [ ] **Step 3:** Run: FAIL. **Step 4: Implement.** Evaluate in this order: no name / unknown status → closed → no usable date → stuck → flagged → on track. **Step 5:** Run: PASS, plus typecheck.
- [ ] **Checkpoint:** `feat(core): stuck rules, duplicate handling and per-row decision`

---

### Task 5: `buildReport()`, the one entry point

**Files:** Create `src/core/report.ts`, `src/core/index.ts` (re-exports the public API), `scripts/generate-large-csv.ts`, `public/samples/large/applicants-12000.csv` (generated); Test `tests/unit/report.test.ts`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  - `buildReport(input: string | Uint8Array, options?: { asOf?: IsoDate; rules?: Rules }): Report`: `asOf` defaults to `toIsoLocal(new Date())`.
  - `formatSummary(s: Summary): string`
  - `generateLargeCsv(rowCount: number, seed?: number): string`

- [ ] **Step 1: Write failing tests.** On the sample with `asOf: '2026-11-30'` (each number was counted by hand from the 47 rows):
  - `summary` equals `{ rowsRead: 47, duplicatesRemoved: 1, conflictRowsMerged: 2, stuck: 21, noDate: 5, needsLook: 5, onTrack: 9, closed: 4 }`
  - `formatSummary(summary) === '47 rows read: 1 duplicate removed, 2 conflicting rows merged, 21 stuck, 5 with no date, 5 need a look, 9 on track, 4 closed'`. Plurals: `1 conflicting row merged`, `1 needs a look`. Numbers use `toLocaleString('en-US')`, e.g. `12,000 rows read`.
  - `managers.map(m => [m.manager, m.stuck.length, m.noDate.length])` equals `[['Dana Wu',12,2],['Mike Torres',4,2],['Unassigned',5,1]]`
  - Dana Wu's stuck list is ordered by days (high to low), then name: the first three are Kai Lopez 20, Ana Kim 19, Pia Patel 19. Mike Torres starts with Kai Brown 19.
  - `needsLook.map(i => i.app.rowNumber)` equals `[16, 23, 24, 40, 48]` (Needs a look is ordered by row)
  - `file.newestDate === '2026-11-30'`; `file.dateOrder.order === 'MDY'`; `staleFileDays === null`
  - With `asOf: '2026-12-09'`: `staleFileDays === 9`
  - The accounting invariant holds.

  Messy files, all with `asOf: '2026-11-30'`:
  - `empty.csv` and `headers-only.csv` → `fatal` equals `{ code: 'empty', message: 'This file has no candidates' }`
  - `missing-status-column.csv` (Review Focus 4) → `fatal.code === 'missing_columns'` and `message === 'Missing column: Status. Columns found: Candidate Name, Hiring Manager, Status Date'`
  - `reordered-and-renamed.csv` → stuck 1 (Ada Quill, 10 days), onTrack 1
  - `day-first-dates.csv` → order `'DMY'`; Dan Moss stuck at 27 days; Cleo Day on track
  - `problems.csv` → rowsRead 6, stuck 2, noDate 2, needsLook 2. Managers are exactly `['Mike Torres']` ("mike  torres " is grouped with "Mike Torres"). `file.blankRowsSkipped === 1`.
  - `semicolon.csv` → stuck 1
  - `name-and-status-only.csv` → noDate 1, managers `['Unassigned']`, and `file.columns.missingOptional` includes `'manager'` and `'statusDate'`

  Large file: `generateLargeCsv(12000)` builds a report in under 1500 ms, with `rowsRead === 12000`, `fatal === null` and the invariant holding.
- [ ] **Step 2:** Run: FAIL. **Step 3: Implement** `buildReport` as a pipeline: decode → `readCsv` → `mapColumns` → fatal checks → `detectDateOrder` over the status-date column → `toApplications` → `dedupe` → `evaluate` each → group. Manager key = lowercase with spaces collapsed; the display name is the first spelling seen; the blank manager becomes `'Unassigned'`, sorted last, others A–Z. `newestDate` = the max parsed date. `generateLargeCsv` uses a seeded PRNG (mulberry32) and mixes all 8 statuses, 4 managers plus 10% blank, the 3 date formats, 5% blank dates and 2% exact duplicates. Running the script writes `public/samples/large/applicants-12000.csv`.
- [ ] **Step 4:** Run: PASS, plus typecheck. `npm run samples:large` writes the file.
- [ ] **Checkpoint:** `feat(core): buildReport ties it together; every row accounted for`

---

### Task 6: Email drafts

**Files:** Create `src/core/email.ts`; Test `tests/unit/email.test.ts`

**Interfaces:**
- Consumes: `formatDate` (Task 2), the types.
- Produces:
  - `buildEmail(list: ManagerList, asOf: IsoDate, to?: string): EmailDraft`
  - `toEml(d: EmailDraft): string`
  - `toMailto(d: EmailDraft): string | null`: null when the link would be longer than 1800 characters.
  - `escapeHtml(s: string): string`

- [ ] **Step 1: Write failing tests** (build a `ManagerList` by hand in the test):
  - subject `'Stuck candidates: 12 to follow up (as of Mon 30 Nov 2026)'`; with no items `'No stuck candidates this week (as of Mon 30 Nov 2026)'`; for Unassigned `'Candidates with no hiring manager: 5 stuck (as of Mon 30 Nov 2026)'`
  - text starts `'Hi Dana,\n\nThese candidates are stuck as of Mon 30 Nov 2026, longest wait first:\n\n1. Kai Lopez (Office Assistant): Interview Scheduled for 20 days\n   Why: No interview result recorded\n   Next: Record the result: offer or reject'`. Notes add a `'   Note: …'` line. `1 day` is singular.
  - The no-date section header is `'No status date, so we can\'t tell how long. Please check these in Discovered:'`
  - The Unassigned text starts `'Hi,\n\nThese candidates have no hiring manager in Discovered, so they are not on anyone\'s list. Assign a manager, then follow up:'`
  - `fileName` is `'dana-wu.eml'`, and `'unassigned.eml'` for Unassigned.
  - Review Focus 1: for a candidate named `'Zed <b>Bold</b>'`, `html` contains `'Zed &lt;b&gt;Bold&lt;/b&gt;'` and not `'<b>Bold'`. `escapeHtml('<"&\'>')` returns `'&lt;&quot;&amp;&#39;&gt;'`.
  - `toEml` contains `'X-Unsent: 1'`, `'To: dana@example.com'` (no `To:` line when blank), `'Content-Type: multipart/alternative'`, a base64 `text/plain; charset=UTF-8` part and a base64 `text/html; charset=UTF-8` part. A non-ASCII subject is encoded as `=?UTF-8?B?…?=`.
  - `toMailto` returns `null` for a 40-item list, and a `mailto:dana@example.com?subject=…&body=…` link for a 1-item list.
- [ ] **Step 2:** Run: FAIL. **Step 3: Implement.** The HTML is a single email-safe table with inline styles: Candidate, Job, Status, Days, Why, Next action. Every value goes through `escapeHtml`. Base64 encoding uses `TextEncoder` and `btoa` in chunks, wrapped at 76 characters (no `Buffer`). **Step 4:** Run: PASS, plus typecheck.
- [ ] **Checkpoint:** `feat(core): ready-to-send email drafts (text, HTML, .eml, mailto)`

---

### Task 7: Command-line version

**Files:** Create `src/cli/report.ts`; Test `tests/unit/cli.test.ts`

**Interfaces:**
- Consumes: `buildReport`, `formatSummary`, `buildEmail`, `toEml`.
- Produces: `npm run report -- <file.csv> [--as-of YYYY-MM-DD] [--out <dir>]` (default `out/`).

- [ ] **Step 1: Failing test.** It spawns `npx tsx src/cli/report.ts public/samples/sample-export.csv --as-of 2026-11-30 --out <tmpdir>` and expects:
  - exit code 0;
  - stdout contains the exact `formatSummary` line from Task 5;
  - `<tmpdir>` holds `dana-wu.eml`, `mike-torres.eml`, `unassigned.eml` and `needs-a-look.csv` (5 data rows, with columns Row, Candidate, Job, Status, Reason).

  On `messy/empty.csv`: exit code 1 and stderr contains `'This file has no candidates'`. A missing file argument prints usage and exits with 1.
- [ ] **Step 2:** FAIL. **Step 3: Implement.** Read the file as bytes and pass them to `buildReport`. Print the summary, then the file notes: date order reason, ignored columns, missing optional columns, blank rows skipped. Write the files with `Papa.unparse` for the CSV. **Step 4:** PASS.
- [ ] **Checkpoint:** `feat: command-line version writes one .eml per manager`

---

### Task 8: Web page

**Files:** Modify `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`. Create `src/components/StuckReportApp.tsx`, `FileDrop.tsx`, `ReportHeader.tsx`, `EmailPanel.tsx`, `NeedsLookPanel.tsx`, and `src/lib/browser.ts`.

**Interfaces:**
- Consumes: `buildReport`, `formatSummary`, `buildEmail`, `toEml`, `toMailto`, `formatDate`, `toIsoLocal`.
- Produces, in `src/lib/browser.ts`: `downloadFile(name: string, content: string, mime: string): void`, `copyRichText(html: string, text: string): Promise<void>` (a `ClipboardItem` with html and plain text, falling back to `writeText`), `loadManagerEmails(): Record<string,string>` and `saveManagerEmail(manager: string, email: string): void` (localStorage key `stuck-candidates:manager-emails`).

- [ ] **Step 1:** Use the frontend-design skill for the look. It should be calm, office-friendly, readable on a laptop, and accessible (labels, focus states, contrast).
- [ ] **Step 2: Build it** with this exact copy, which the e2e tests in Task 9 rely on:
  - h1 `Stuck candidates`
  - subtitle `Drop in this week's export. Get one ready-to-send email per hiring manager.`
  - privacy line `Your file stays on this computer. Nothing is uploaded.`
  - drop zone `Drop your Discovered export (.csv) here, or choose a file`, with a hidden `<input type="file" accept=".csv,text/csv">`
  - sample links `Try the sample file`, plus smaller `messy file`, `large file (12,000 rows)` and `empty file`, each fetched from `/samples/…`
  - date input labelled `Counting days up to` (`type="date"`). It is set to `toIsoLocal(new Date())` when a file loads, not during render, because Cache Components forbids reading the time during render.
  - stale warning `The newest date in this file is {formatDate(newest)}, {n} days earlier.` with a button `Use {formatDate(newest)}`
  - the `formatSummary` line
  - a "File notes" `<details>` block
  - tabs `{Manager} ({stuck count})`, `Unassigned ({n})`, `Needs a look ({n})`
  - email panel: `To` input (placeholder `manager@company.com`, remembered per manager), the subject, a preview in `<iframe sandbox="" srcDoc={draft.html}>`, and buttons `Copy email`, `Open in email app` (disabled with the title `Too long for this button: use Copy email` when `toMailto` is null) and `Download .eml`
  - a fatal message box showing `fatal.message`
  - the Needs-a-look table: Row, Candidate, Job, Status as written, Reason
- [ ] **Step 3:** `npm run build` and `npm run lint` pass. Click through it with Playwright MCP on the sample, messy, empty and large files, and fix anything that looks wrong.
- [ ] **Checkpoint:** `feat: web page with one email draft per hiring manager`

---

### Task 9: End-to-end tests and evidence

**Files:** Create `tests/e2e/report.spec.ts`; screenshots go to `docs/evidence/`

- [ ] **Step 1: Write the tests.** Each fills `Counting days up to` with `2026-11-30` unless it says otherwise:
  1. Sample: the summary line from Task 5 is visible; the tabs read `Dana Wu (12)`, `Mike Torres (4)`, `Unassigned (5)`, `Needs a look (5)`. Saves `docs/evidence/01-sample-file.png` (full page).
  2. Messy (`setInputFiles` with `problems.csv`): the Needs-a-look tab shows `On Hold` and `No candidate name`. Saves `02-messy-file.png`.
  3. Empty: `This file has no candidates` is visible. Saves `03-empty-file.png`.
  4. Missing column: the message names `Status`. Saves `04-missing-column.png`.
  5. Large: `12,000 rows read` appears within 5 s. Saves `05-large-file.png`.
  6. `Download .eml` on Dana Wu downloads `dana-wu.eml`.
  7. Stale file: leave the date as today, load the sample; the warning is visible; clicking `Use Mon 30 Nov 2026` sets the input to `2026-11-30`.
- [ ] **Step 2:** `npm run test:e2e`: all pass. Save the output to `docs/evidence/e2e-tests.txt`, `npm test` output to `docs/evidence/unit-tests.txt`, and `npm run report -- public/samples/sample-export.csv --as-of 2026-11-30` output to `docs/evidence/cli-sample-output.txt`.
- [ ] **Checkpoint:** `test: end-to-end tests and evidence screenshots`

---

### Task 10: Docker and CI

**Files:** Create `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `.github/workflows/ci.yml`

- [ ] **Step 1: `Dockerfile`:** three stages (deps → builder → runner) on `node:24-slim`, following the official Next.js with-docker example: `npm ci`, `npm run build`, standalone output, non-root `node` user, `CMD ["node","server.js"]`, port 3000.
- [ ] **Step 2: `.dockerignore`** as an allowlist: start with `*`, then `!src !public !scripts !package.json !package-lock.json !next.config.ts !tsconfig.json !postcss.config.mjs !eslint.config.mjs` (one per line). Only the files the build needs reach Docker.
- [ ] **Step 3: `docker-compose.yml`:**
  - service `app`: build `.`, ports `3000:3000`;
  - service `report` (profile `cli`): build target `builder`, entrypoint `["npx","tsx","src/cli/report.ts"]`, volumes `./public/samples:/app/public/samples:ro` and `./out:/app/out`.
- [ ] **Step 4: `ci.yml`:** on push and pull_request, using Node 24: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npx playwright install --with-deps chromium`, `npm run test:e2e`.
- [ ] **Step 5: Verify.** `docker compose up --build -d`, then `curl -s localhost:3000` contains `Stuck candidates`; record the build time. Then `docker compose run --rm report public/samples/sample-export.csv --as-of 2026-11-30` prints the summary line, and `docker compose down`. (Re-run once Task 8 has landed.)
- [ ] **Checkpoint:** `build: Docker image, compose file and CI workflow`

---

### Task 11: README, CHANGELOG, write-up

**Files:** Create `README.md`, `CHANGELOG.md`, `docs/next-steps-and-reuse.md`, `docs/write-up.md`

- [ ] **Step 1: `README.md`**, plain English first:
  1. What it does (2 lines + screenshot `docs/evidence/01-sample-file.png`).
  2. Try it now (live link, filled in at Task 12).
  3. **For the office manager: every Monday** (5 numbered steps, including "export all open candidates").
  4. What "stuck" means (the table, with a link to the definition).
  5. What the tool does with messy files (short list).
  6. Run it yourself: Docker (`docker compose up --build`, open http://localhost:3000) or Node 20+ (`npm ci && npm run build && npm start`), each with its expected time.
  7. Command-line version.
  8. Tests and evidence.
  9. How it's built (5 lines + folder map).
- [ ] **Step 2: `CHANGELOG.md`** in Keep a Changelog format, with `## [1.0.0] - <date>` listing Added items, and an empty `## [Unreleased]` for the feedback round.
- [ ] **Step 3: `docs/next-steps-and-reuse.md`** (half a page):
  - **Next:**
    - a scheduled Monday run that pulls from the Discovered API and emails managers after the office manager approves;
    - a reply-tracking loop.
  - **Reuse across the 200 customers:**
    - the column matcher and date reader for any export;
    - rules as per-customer settings;
    - the "every row accounted for" summary as a pattern;
    - the stuck report as a built-in Discovered feature.
- [ ] **Step 4: `docs/write-up.md`**: the submission page.
  - Links to the definition of done, the evidence and the note.
  - How I worked with the agent: plan first, parallel tasks, reviews, and the mistakes caught, each with the real example from the logs. Write this from what actually happened, at the end.
  - Where the agent logs are, and how they were sent.
- [ ] **Step 5: 10-minute check.** Time `docker compose build --no-cache` plus `docker compose up -d` from this folder, following only the README (target: under 10 minutes). The fresh-checkout proof is the GitHub Actions run: a clean checkout running `npm ci`, the build and every test. Add both to the write-up.
- [ ] **Checkpoint:** `docs: README, changelog, next steps and write-up`

---

### Task 12: Publish (only after Allan says yes)

- [x] Allan created the public repo `RonaldAllanRivera/discovered`; `main` is pushed.
- [ ] Allan imports the repo in the Vercel dashboard (Add New → Project → pick the repo → Deploy). Vercel builds from git, so only committed files go up.
- [ ] Open the live URL, load all four sample links, and take `docs/evidence/06-live-site.png`. Put the URL in the README and the write-up.
- [ ] Allan exports the raw agent logs (`C:\Users\jaero\.claude\projects\e--code-discovered\*.jsonl`), zipped, and sends them **privately** with the submission, never committed: they contain his contact details from the resume.
