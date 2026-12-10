# Stuck candidates

[![CI](https://github.com/RonaldAllanRivera/discovered/actions/workflows/ci.yml/badge.svg)](https://github.com/RonaldAllanRivera/discovered/actions/workflows/ci.yml)

**Every Monday an office manager spends about two hours in a spreadsheet, working out which candidates are stuck, then emails each hiring manager their list. This tool turns that into: drop in the file, read, send.**

Drop in the weekly applicant export from Discovered and get one ready-to-send email per hiring manager. Each email lists every stuck candidate: why they are stuck, for how many days, and what to do next.

Every row in the file is accounted for, so nothing goes missing without a word. Your file stays on your computer. Nothing is uploaded.

**Live: [stuck-candidates.vercel.app](https://stuck-candidates.vercel.app/)**. No login, nothing to install.

![The page after opening the sample file](docs/evidence/01-sample-file.png)

## Try it now

Open **[stuck-candidates.vercel.app](https://stuck-candidates.vercel.app/)**. There is no login and nothing to install.

On the page, click **Try the sample file**. The sample's newest date is Mon 30 Nov 2026. If that is more than three days ago, the page says so: click **Use Mon 30 Nov 2026** to count days up to that date.

## For the Discovered team: where to find each part

Built with Claude Code, starting from a definition of done written before any code. Each row points to the proof.

| What you're checking | Where to look | What you'll find |
|---|---|---|
| **Problem framing** | [Definition of done](docs/definition-of-done.md) | Written before the first line of code (commit `4870ba0`). It finds a second problem in the request: exporting only last week's applicants misses anyone who has been stuck for longer. Nine questions for the customer, each with the assumption the build follows until they answer. The [write-up](docs/write-up.md#assumptions) lists every assumption, and what changes if an answer is different. |
| **Agent fluency** | [How I worked with the agent](docs/write-up.md#how-i-worked-with-the-agent), and the raw session logs sent with the submission email | A 12-task plan, then one implementer agent and a separate reviewer agent per task, run in parallel where the files didn't overlap. A final review of the whole branch on the most capable model. Eleven bugs caught before submission, each listed with who caught it and the commit that fixed it. |
| **Self-verification** | [Tests and evidence](#tests-and-evidence) and the [CI runs](https://github.com/RonaldAllanRivera/discovered/actions/workflows/ci.yml) | 174 unit tests and 15 browser tests, run on a clean machine on every push. The sample's totals were counted by hand before the build, and a test checks that the tool gets the same numbers. Screenshots of the normal, messy, empty, missing-column and 12,000-row files, of a downloaded email as it arrives, and of the live site. |
| **Robustness** | [What it does with messy files](#what-it-does-with-messy-files) | Every messy case in the brief is covered by a sample file and tests. The summary line says where every row went, and the numbers always add up. |
| **Runs in under 10 minutes** | [Run it yourself](#run-it-yourself) | One Docker command: about 2 minutes from a cold build. On GitHub's clean machine, install, build and every test take about a minute. |
| **Plain English** | [For the office manager](#for-the-office-manager-every-monday), below | Five steps for Monday morning, written for her, not for a developer. |
| **Reuse** | [Next steps and reuse](docs/next-steps-and-reuse.md) | Next: a scheduled Monday run straight from the Discovered API. Reusable for every customer: the file reader, the date reader, and the rules as per-customer settings. |

## For the office manager: every Monday

1. **Export all open candidates from Discovered** as a CSV file. Not only last week's applicants: someone who applied three weeks ago and is still stuck would not be in last week's file.
2. **Open the page and drop the file in**, or click **choose a file**.
3. **Check the date** next to **Counting days up to**. It starts as today. If the newest date in the file is more than three days old, the page tells you and offers to count up to that date instead.
4. **Read the summary line, then the Needs a look and Unassigned tabs.** The summary says how many rows were read and where each one went, and the numbers always add up. Needs a look and Unassigned are for you, not for a hiring manager.
5. **Send one email per hiring manager.** Click a manager's tab, type their email address once (the page remembers it on this computer), read the draft, then click **Copy email**, **Open in email app** or **Download .eml** (a file that opens in Outlook or Apple Mail). The draft ends after the list, with no sign-off: add your name or signature if your email app doesn't, then send it.

## What "stuck" means

Days are calendar days, counted from the **Status Date** up to the date in **Counting days up to**.

| Status | Stuck when | Why (shown in the email) | Next action |
|---|---|---|---|
| Assessment Completed | 3 days or more | Finished the assessment, nobody has called | Call to invite them to an interview, or reject |
| Interview Requested | 3 days or more | Invited to interview, hasn't booked | Call or text to help them book, or resend the booking link |
| New candidate | more than 7 days | Waiting for a first look | Review: send the assessment or reject |
| Send Assessment | more than 7 days | Assessment not finished | Check it was sent, remind the candidate, or close |
| Interview Scheduled | more than 7 days | No interview result recorded | Record the result: offer or reject |
| Offer Sent | more than 7 days | No answer to the offer | Call about the offer and agree a deadline |
| Rejected, Hired | never | Final status | None |

The reasons behind these limits are in the [definition of done](docs/definition-of-done.md#what-stuck-means).

## What it does with messy files

Nothing is dropped without telling you.

- **No hiring manager:** the candidate goes on the **Unassigned** list, for you.
- **No status date, a date it can't read, or a date in the future:** listed separately in the manager's email with the reason, so it can be checked in Discovered.
- **Dates in different formats** (2026-11-30, 30 Nov 2026, Nov 30 2026, 11/30/2026), including the way Excel saves them (30-Nov-26, 11/30/2026 14:05): all read. A time after the date is ignored. For dates like 11/12/2026 it works out day/month order from the whole file and says which order it used.
- **The same row twice:** counted once.
- **The same person and job with two different statuses:** keeps the newest and asks you to check which is right.
- **A status it doesn't know:** listed under **Needs a look**.
- **An assessment score on a candidate whose status is from before the assessment:** a note says the status may be out of date.
- **Columns renamed or in another order:** found by name ("Stage" for Status, "Manager" for Hiring Manager). Extra columns are ignored and listed.
- **A file saved from Excel on Windows:** names like "José Peña" read correctly.
- **No Candidate Name or Status column, an empty file, or an Excel file instead of CSV:** a clear message saying what to do. No crash.
- **A very large file:** 12,000 rows open in a few seconds.

The full list is in the [definition of done](docs/definition-of-done.md#how-messy-data-is-handled).

## Why it works this way

- **Email drafts, not automatic sending.** She already finishes this job by email. A draft she reads before sending lets her catch anything odd, and lets her trust the tool before anything runs on its own.
- **It runs in the browser.** Candidate data is personal, so the file is read on her computer and never uploaded. There is nothing to install and no login.
- **Every row is accounted for.** The summary line says where each row went, so she can trust the emails without checking the spreadsheet again.
- **No AI model inside.** Deciding who is stuck is a rules problem, so the tool uses fixed rules: free, predictable and easy to check by hand. AI built the tool; it doesn't run it.
- **Export all open candidates, not last week's.** Someone stuck for three weeks is not in last week's file. The tool reads either, but step 1 above asks for all open candidates.

## Run it yourself

Both ways serve the page at http://localhost:3000. To put it online, on Vercel or your own server, follow [DEPLOYMENT.md](DEPLOYMENT.md).

### With Docker

```sh
docker compose up --build
```

Open http://localhost:3000. Stop it with Ctrl+C.

Expected time: about 2 minutes for the first build and start. That was one timed run on the author's Windows PC, with the `node:24-slim` base image already downloaded. On a new machine Docker downloads that image first, so allow a little longer, depending on the connection.

### With Node

Use Node 24, the version Docker and CI use. Next.js alone needs Node 20.9 or newer, but the test tools need Node 22.13 or newer.

```sh
npm ci && npm run build && npm start
```

Open http://localhost:3000. For development with live reload, use `npm run dev`.

Expected time: on GitHub's clean machine, `npm ci` took 12 seconds, and the build plus all browser tests took 13 seconds. On a laptop, allow a minute or two, mostly for downloading the packages.

## Command-line version

The same rules and the same emails, written as files. It is the starting point for a scheduled run.

```sh
npm run report -- <file.csv> [--as-of YYYY-MM-DD] [--out <dir>]
```

- `--as-of`: the date to count days up to. Default: today.
- `--out`: the folder to write to. Default: `out/`.

It writes one `.eml` file per hiring manager, an `unassigned.eml` when some candidates have no manager, and a `needs-a-look.csv`. In that file, a cell that starts with `=`, `+`, `-` or `@` gets a `'` in front, so Excel shows it as text instead of running it as a formula. On the sample file:

```text
$ npm run report -- public/samples/sample-export.csv --as-of 2026-11-30
47 rows read: 1 duplicate removed, 2 conflicting rows merged, 21 stuck, 5 with no date, 5 need a look, 9 on track, 4 closed
- Read slash dates as month/day because “11/18/2026” can only be month/day
Wrote 4 files to out
```

An empty file or a missing column prints a message and exits with code 1. A wrong argument prints the usage line and exits with code 1.

With Docker instead of Node:

```sh
docker compose run --rm report public/samples/sample-export.csv --as-of 2026-11-30
```

This reads files from `public/samples/` and writes to `out/`.

## Tests and evidence

| Command | What it checks |
|---|---|
| `npm test` | Unit tests (Vitest): the 3-day and more-than-7-day limits, the hand-counted totals for the sample, every messy sample file, the row accounting, the emails, the command-line version, and a 12,000-row file read correctly in under 10 seconds (a guard against a slowdown, not a speed benchmark). Property-based tests (fast-check) feed in hundreds of random files, tidy and messy, and check that every row is still accounted for and nothing crashes. A last test checks that the lint rule keeping `src/core/` plain TypeScript still fires |
| `npm run test:e2e` | Browser tests (Playwright): builds the app, then opens the sample, messy, empty, missing-column and 12,000-row files, downloads an `.eml`, and checks the stale-file warning, **Open in email app**, the preview's focus ring, the tabs on a phone-width screen, that a CSV cell can never run script, and that the preview holds still on a screen scaled to 125%. Also checks what the page remembers and resets: a spreadsheet file is refused, a manager's address is remembered after a reload, and a new file opens on its first tab, counting up to today. Saves the screenshots below. |
| `npm run typecheck` | TypeScript types |
| `npm run lint` | ESLint, including the rule that keeps `src/core/` free of React, Next.js, Node and browser APIs |

On Windows, if every test file fails at once with "Vitest failed to find the runner", the terminal is in `e:\` instead of `E:\`. Run `cd E:\code\discovered` (with a capital drive letter) and try again. This is a Vitest issue ([vitest#5251](https://github.com/vitest-dev/vitest/issues/5251)); PowerShell and CI are not affected.

GitHub Actions runs all four on a clean machine on every push: [CI runs](https://github.com/RonaldAllanRivera/discovered/actions/workflows/ci.yml).

Evidence, in [`docs/evidence/`](docs/evidence/):

| File | Shows |
|---|---|
| [01-sample-file.png](docs/evidence/01-sample-file.png) | The sample export: summary line and one tab per hiring manager |
| [02-messy-file.png](docs/evidence/02-messy-file.png) | A messy file: Needs a look explains each problem row |
| [03-empty-file.png](docs/evidence/03-empty-file.png) | An empty file: "This file has no candidates" |
| [04-missing-column.png](docs/evidence/04-missing-column.png) | A file with no Status column: the message names it |
| [05-large-file.png](docs/evidence/05-large-file.png) | The 12,000-row file |
| [06-eml-as-received.png](docs/evidence/06-eml-as-received.png) | Dana Wu's email as she would see it, read back from the downloaded .eml file |
| [dana-wu.eml](docs/evidence/dana-wu.eml) | That .eml file, as **Download .eml** saves it |
| [07-live-site.png](docs/evidence/07-live-site.png) | The live site after **Try the sample file** and **Use Mon 30 Nov 2026**: the same summary line and tabs as 01. Taken by hand in a browser, not by the tests |
| [unit-tests.txt](docs/evidence/unit-tests.txt) | `npm test` output |
| [e2e-tests.txt](docs/evidence/e2e-tests.txt) | `npm run test:e2e` output |
| [cli-sample-output.txt](docs/evidence/cli-sample-output.txt) | The command-line version on the sample |

## How it's built

- All the logic lives in `src/core/`: plain TypeScript with no React, Next.js or Node imports. The page, the command-line version and the tests all call the same `buildReport()`.
- `npm run lint` enforces that. A file in `src/core/` that imports React, Next.js, Node or the page's own code, or uses `window`, `localStorage` or `process`, fails the lint. [`tests/unit/architecture.test.ts`](tests/unit/architecture.test.ts) checks the rule still fires.
- The page uses Next.js 16.5 and React 19. It reads the file in the browser. Nothing is uploaded or stored, except the managers' email addresses, which the browser remembers.
- The page's state (the file, the counting date, the open tab, the managers' addresses) lives in one hook, [`useStuckReport`](src/components/useStuckReport.ts). The components only lay it out.
- The stuck limits, reasons and next actions live in one file, [`src/core/rules.ts`](src/core/rules.ts). Changing a limit is a one-line edit.
- Docker builds a standalone Next.js server. GitHub Actions runs lint, typecheck and all tests on every push.

How a file becomes the emails. The arrows only point down: `src/core/` never imports from the page or the command line.

```text
 The page (src/components/)               The command line (src/cli/)
 drop a file, pick a date                 report.ts file.csv --as-of
              │                                        │
              └──────────────────┬─────────────────────┘
                                 ▼
 src/core/   buildReport(file, { asOf, rules })
             1. csv.ts        decode the bytes, read the rows
             2. columns.ts    find each column by name
             3. dates.ts      read the dates, work out day/month order
             4. normalize.ts  one clean record per row
             5. dedupe.ts     remove duplicates, flag conflicting rows
             6. evaluate.ts   stuck, no date, needs a look, on track or closed
                              (limits, reasons and actions from rules.ts)
             7. report.ts     group by hiring manager, count every row
                                 │
                                 ▼
             Report ──► email.ts: text, HTML, .eml and mailto for each manager
                                 │
              ┌──────────────────┴─────────────────────┐
              ▼                                        ▼
 a tab and a ready email per manager        one .eml per manager, needs-a-look.csv
```

```text
src/core/        all the logic: CSV reader, column and status matching, dates, rules,
                 duplicates, the report and the email drafts
src/app/         the Next.js page
src/components/  parts of the page: file drop, report header, email panel, Needs a look table,
                 and useStuckReport, which holds the page's state
src/lib/         browser helpers: download, copy, remembered email addresses
src/cli/         the command-line version
scripts/         generates the 12,000-row test file
public/samples/  the sample export, messy files and the large file (made-up data)
tests/unit/      unit tests (Vitest)
tests/e2e/       browser tests (Playwright)
docs/            definition of done, plan, evidence, write-up, next steps
```

More: [definition of done](docs/definition-of-done.md) · [build plan](docs/plans/2026-12-09-stuck-candidates-v1.md) · [write-up](docs/write-up.md) · [next steps and reuse](docs/next-steps-and-reuse.md) · [deployment](DEPLOYMENT.md) · [changelog](CHANGELOG.md)
