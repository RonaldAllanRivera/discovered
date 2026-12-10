# Write-up: stuck candidates

The exercise: take a weekly applicant CSV export and produce each hiring manager's "stuck candidates" list (why stuck, days stuck, next action), ready to send. The result is a web page and a command-line version that share one rules engine. This page points to everything in the submission and explains how I worked with the coding agent.

Live version: **[stuck-candidates.vercel.app](https://stuck-candidates.vercel.app/)**. No login. Click **Try the sample file** to see it work.

## What to read

| What | Where |
|---|---|
| What the tool does and how to run it | [README](../README.md) |
| The definition of done: the rules, how messy data is handled, what's not in v1, and the nine customer questions | [definition-of-done.md](definition-of-done.md) |
| Every assumption the build follows, and what changes if an answer is different | [Assumptions](#assumptions), below |
| Evidence: screenshots of the sample, messy, empty, missing-column and 12,000-row files, a downloaded email as it arrives and the live site, plus test and command-line output | [evidence/](evidence/) |
| What I would build next, and what could be reused across the 200 customers | [next-steps-and-reuse.md](next-steps-and-reuse.md) |
| The build plan: 12 tasks in waves | [plans/2026-12-09-stuck-candidates-v1.md](plans/2026-12-09-stuck-candidates-v1.md) |
| What changed, by version | [CHANGELOG](../CHANGELOG.md) |

## Assumptions

The definition of done ends with nine questions I would ask the customer. On 9 Dec 2026 I emailed eight of them to Discovered, combined into six, with the assumption I would build on after each one. Discovered replied: keep building on the stated assumptions, document each one in the write-up, and they will be covered in the feedback round. This section is that list.

If an answer changes an assumption, the change goes into the revision round as a CHANGELOG entry. Most changes are small: every stuck limit, reason and next action lives in one settings file, [`src/core/rules.ts`](../src/core/rules.ts).

### The nine customer questions

| # | Question | What the build assumes | If the answer is different |
|---|---|---|---|
| 1 | Could she export **all open candidates** instead of last week's applicants? | The tool works with either file. The README tells her to export all open candidates, because last week's applicants can't include someone who applied three weeks ago and is still stuck. | Nothing changes in the tool. If she can only export last week's applicants, long-stuck candidates stay out of sight until the tool reads open candidates straight from Discovered (the first item in [next steps](next-steps-and-reuse.md)). |
| 2 | Is **Status Date** the day the candidate moved into their current status? | Yes. Days stuck are counted from it. | Days stuck would measure something else, such as days since the record was last edited. The fix depends on which date the export can give. |
| 3 | Who should get candidates with **no hiring manager**? Every Electrician row has none. | The office manager. They go on an **Unassigned** tab, and are never dropped. | If one person owns them (for example, whoever hires electricians), add a setting that sends a job title's unassigned candidates to that person. Not built yet; a small change in the report step. |
| 4 | When a person has **two rows for the same job with different statuses**, is that a re-application or an export glitch? | An export glitch. The tool keeps the row with the newest date and flags the pair: "Check which is right". | If it's a re-application, the newest row still counts and only the flag goes. One change in the duplicate step ([`src/core/dedupe.ts`](../src/core/dedupe.ts)). |
| 5 | How soon after a finished assessment should someone call, and how long should a candidate get to book an interview? | **3 days** for both. Every other open status is stuck after **more than 7 days**. | One line per status in `src/core/rules.ts`. |
| 6 | Does **Send Assessment** mean the assessment was sent, or that it still needs sending? | Either. The next action, "Check it was sent, remind the candidate, or close", covers both. | The next action can then say one thing. One line in `src/core/rules.ts`. |
| 7 | For **Interview Scheduled**, is the Status Date the day the interview was booked or the day of the interview? | The day it was booked, like every other status. The candidate is stuck after more than 7 days with no result recorded. | Today a future interview date would show under **No status date** ("Date … is after …"), because a date after the counting date is treated as missing. The rule would become: on track until the interview day, then stuck if no result is recorded within a set number of days. A small change in the rules step, with tests. |
| 8 | Are **slash dates** always US month/day? | Yes, when the file doesn't show otherwise. If any slash date in the file can only be read one way (25/11/2026 can only be day/month), the tool reads the whole file that way and says so. If a file has both kinds, each such date is read the only way it can be, and a date that could be either is listed to check, with both readings. | Change the fallback order: one line in [`src/core/dates.ts`](../src/core/dates.ts). This one wasn't in the email; the tool already reports which order it used. |
| 9 | Should **weekends** count towards days stuck? | Yes: calendar days, because the customer says "more than a week". | Count working days instead (`daysBetween` in `src/core/dates.ts`) and restate the limits in working days. A small change, with tests. |

### Other assumptions made during the build

Where the brief was silent and a reasonable default was cheap to change, I chose one and didn't ask:

- **The counting date starts as today**, because she runs the tool on the day she exports. If the newest date in the file is more than 3 days older, the page says the file looks old and offers to count up to that date instead (`STALE_FILE_DAYS` in `src/core/rules.ts`).
- **A person is their email address.** Rows are matched by email, ignoring case and spaces, or by name when the email is blank. A row with neither is never matched to another row.
- **The same person on two jobs is two applications**, each judged on its own, with "Also applied for: …" in the email.
- **An unknown status is never guessed.** The row goes to **Needs a look**, with the status as written.
- **An assessment score next to an earlier status (New or Send Assessment) means the status may be out of date.** The tool keeps the status and flags the row for a person to check. It doesn't move the candidate on by itself.
- **Hiring managers' email addresses aren't in the export**, so she types each one once and her browser remembers it.
- **Her email app adds her signature**, so each draft ends right after the list.
- **A date with a time (11/30/2026 14:05) keeps only the date**, because days are calendar days.
- **She works on a computer, not a phone.** On a phone-width screen the email preview hides two columns (see [Honest limits](#honest-limits)).

## How I worked with the agent

I used Claude Code. I set the definition of done, made the decisions, and directed and checked the agents. The agents wrote the code, the tests and the reviews.

### The process

1. **Definition of done first.** Before any code: the real problem, what "done" means, the stuck table, how each kind of messy data is handled, what's not in v1, and the customer questions (`4870ba0`).
2. **A written plan.** Twelve tasks, each with its files, its interfaces, the tests to write first and its commit message. The plan also sets global constraints (for example, `src/core/` stays free of React, Next.js and Node, and every report test checks that the row counts add up) and five review focus points, such as a name containing HTML and a file saved from Excel on Windows.
3. **One implementer agent per task**, started fresh for that task and resumed only for its own fix rounds. Tasks ran in parallel where they touched separate files. For example, the date reader, the CSV reader and the Docker setup were built at the same time.
4. **Tests before code.** For every core and command-line task, the implementer wrote the tests first and recorded the failing first run in its report. Every fix to the core or the command-line version comes with a test that pins the bug.
5. **A separate reviewer agent per task**, checking the work against the plan (spec compliance) and for code quality. Findings went back for a fix round, then a re-review, until the review was clean. The main agent committed each task.
6. **Decisions written down.** When a review raised something the plan didn't settle, the decision went into an execution log, with what it would cost if wrong, before the fix. For example, when the command-line version overwrote email files whose names clashed, the fix went where the overwrite happens (unique file names in the command-line version), not into the shared core that the page also uses. Some decisions were set before the build: one project folder with no git worktrees or second clones (my working rules), tasks in parallel where the plan allows, and one commit per task.
7. **A final whole-branch review** at the end, on the most capable model, reading the whole branch against the definition of done instead of one task against the plan. Its findings went into one fix wave, tests first, followed by one scoped re-review.

### Mistakes caught during the build

| What went wrong | Caught by | Fix |
|---|---|---|
| The scaffold kept two generator settings, `cacheComponents` and `partialPrefetching`. Cache Components forbids reading the current time during render, which a page that counts days would trip over. | Reviewer, scaffold task | `2d0f726` |
| In a file that mixes date orders, a date that can only be read one way (25/11/2026) was reported as unreadable. | Reviewer, dates task | `50662ce` |
| A quote mark that is never closed made the CSV parser merge the rows after it into one, with no warning. It is now a plain-English warning that names the row. | Reviewer, CSV task | `9b738a9` |
| Statuses showed in sentence case ("Interview scheduled") instead of Discovered's spelling ("Interview Scheduled"). | The email task's agent: the plan's example email didn't match the labels | `8113d02` |
| The command-line version overwrote an email file when two managers' names gave the same file name (José Peña and Jose Pena), and still reported the wrong file count. It also accepted impossible dates such as 2026-02-31. | Reviewer, command-line task | `eb3419e` |
| That fix's own regression: `--as-of 2026-13-01` crashed with a stack trace instead of printing the usage line. | Re-review of the fix | `a256f4a` |
| Rows with neither a name nor an email were treated as the same person and merged, which hid the "No candidate name" rows. | Reviewer, duplicates task | `ab9fe5d` |
| When two rows for the same person and job conflicted and the newest was Hired or Rejected, the "check which is right" flag appeared nowhere. The plan had put the closed check before the flag check. Such rows now go to Needs a look. | Final whole-branch review | `89ec099` |
| Dates as Excel saves them (30-Nov-26, 11/30/2026 14:05) were reported as unreadable, although the page tells users to save from Excel. Checked against the sample re-saved by Excel: 6 stuck candidates had moved to "no status date". | Final whole-branch review | `89ec099` |
| `needs-a-look.csv` wrote cells as they were, so a candidate name starting with `=` would run as a formula when opened in Excel. Such cells are now escaped, including one with a line break, which Papa Parse's default pattern misses. | Final whole-branch review | `89ec099` |
| On a screen scaled to 125%, as many Windows laptops are, the email preview changed height on every frame, so the table at the bottom flickered. The browser tests ran at 100% and passed. A new test starts Chrome as if on a 125% screen. | Me, on the live site. The agent had seen a 1 px version of it a few hours earlier and wrongly judged it invisible. | `7b432c7` |

Process problems caught on the way:

- **Typecheck failed on a fresh clone.** The page layout uses types that Next.js generates during a build. The scaffold agent reported it, and `npm run typecheck` now runs `next typegen` first. This was fixed before the scaffold was committed (`f1d4932`).
- **A review package bloated by test data.** The review diff for `buildReport` (`88be25e`) was about 1 MB, almost all of it the generated 12,000-row test file (12,001 lines with the header). The reviewer got a code-only diff instead.
- **Warnings in the evidence.** The browser-test agent read its own output and flagged two warnings. Next.js said `next start` does not work with standalone output. It had also hidden a real Vite warning (the Vitest config loaded as CommonJS) with an environment variable while saving the unit-test output, and said so in its report. Both were fixed at the root, not suppressed: the standalone server is now built only inside Docker, and the Vitest config became an `.mts` file. The evidence was then regenerated (`66804a6`).
- **Unit tests that failed on a busy machine.** With six test runs at once, all six failed. The command-line tests start a child process each (one test starts six) and hit Vitest's 5-second timeout. The 12,000-row test missed its 1.5-second limit, taking 1.8 to 2.5 seconds under load. The command-line tests now get a 60-second timeout, and the 12,000-row limit is 10 seconds, still low enough to catch a quadratic slowdown. After the fix, 24 of 24 loaded runs passed (`454a4a5`). Another error, "Vitest failed to find the runner", hit 6 of 14 runs in one agent's session, then not in later runs, including those 24. It came back on 9 Dec while the submission was being prepared: more than half of the local runs that day failed this way, every test file at once, and each time a later run passed with no change to the code. CI, on a clean machine, has never shown it. The cause, found on 10 Dec: Vitest fails this way when the terminal's path starts with a lowercase drive letter (`e:\` instead of `E:\`), and passes from `E:\` ([vitest#5251](https://github.com/vitest-dev/vitest/issues/5251)). The README says what to do.

### Honest limits

- Git shows each task's tests and code in one commit. The failing-then-passing order is in the implementers' reports and the agent logs, not in the git history.
- The web page was built before its browser tests. The tests passed on their first run, so they confirm the page works but didn't shape it.
- Most minor review findings were written down and deferred, not fixed in v1. One that a user could meet, a tab that counted only the stuck candidates (so a manager whose candidates all lacked a status date showed "(0)"), was found again by the UI acceptance check and fixed: each tab now counts everyone its email lists (`c546851`).
- Still deferred, and a user could meet them: on a phone-width screen the email preview hides the Why and Next action columns; the date field shows dates in the browser's own format (11/30/2026); and the summary says a duplicate was removed without naming it.

## Where the agent logs are

The raw, unedited Claude Code session logs (`.jsonl` files) are in a Google Drive folder linked from the submission email. They are not committed, because this repository is public. They are the full record of the work described above.

## Ten-minute check

The definition of done says a developer can run the tool from the README in under 10 minutes.

- **Docker, from this folder: about 2 minutes.** On the final Dockerfile (`66804a6`), `docker compose build --no-cache` took 111 seconds. `docker compose up -d` then answered at http://localhost:3000 within 5 seconds, with HTTP 200 and the page title "Stuck candidates". That is 116 seconds in total, from one run on my Windows PC. The `node:24-slim` base image was already on disk. On a new machine Docker downloads it first, which adds time depending on the connection.
- **A fresh checkout.** I didn't time a second clone on my machine: my working rules keep one folder per project. The fresh-checkout proof is the [GitHub Actions workflow](https://github.com/RonaldAllanRivera/discovered/actions/workflows/ci.yml) ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)). On every push it checks out the repository on a clean machine, runs `npm ci`, lint, typecheck and the unit tests, then builds the app and runs the browser tests. The [passing run](https://github.com/RonaldAllanRivera/discovered/actions/runs/48297155196) on `71aac6e`, the commit this write-up describes, took 67 seconds in total: install 12 s, unit tests 3 s, and the build plus the browser tests 13 s.
