# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- `npm run lint` now fails if a file in `src/core/` imports React, Next.js, Node or the page's own code, or uses a browser or Node global such as `window`, `localStorage` or `process`. A unit test checks the rule fires.
- Property-based tests (fast-check): hundreds of random files, tidy and messy, each checked for "every row is accounted for" and "never crashes".
- Browser tests for what the page remembers and resets: a spreadsheet file is refused, a manager's address is remembered after a reload, and a new file opens on its first tab, counting up to today.
- A diagram in the README of how a file becomes the emails.

### Changed

- The page's state moved out of `StuckReportApp` into a `useStuckReport` hook. The page works the same; all 15 browser tests pass.

### Fixed

- On a screen scaled to 125%, as many Windows laptops are, the email preview no longer changes height on every frame.

## [1.0.0] - 2026-12-09

### Added

- Web page: drop in a CSV export and get one email draft per hiring manager, plus an **Unassigned** tab and a **Needs a look** tab.
- **Copy email**, **Open in email app** and **Download .eml** for each draft. Each manager's email address is remembered in the browser.
- **Open in email app** works for any list. When the email is too long to pass to the email app, it copies the email first, then opens a new email with To and Subject filled in, ready to paste. A short line under the buttons says what happened.
- Each tab's number counts everyone in its email, including candidates with no status date. When an email has both kinds, the subject names both: "12 to follow up, 2 to check".
- Tabs that don't fit stay in one row and scroll sideways.
- Drafts end right after the list, with no empty "Thanks," sign-off.
- In the email, both tables are full width, and the "No status date" table has no Days column.
- Emails to managers don't mention spreadsheet row numbers. A date after the counting date reads "Date 25 Dec 2026 is after Mon 30 Nov 2026".
- Keyboard: after **Use** in the old-file warning, focus moves to the date it set. The email preview shows a focus ring.
- The email preview is as tall as the email; very long lists scroll inside it.
- The page font is IBM Plex Sans: its zero has no slash, and 1, l and I still look different.
- A **Counting days up to** date, with a warning and a one-click fix when the file looks older than three days.
- A summary line that accounts for every row read.
- The stuck rules from the definition of done, kept in one settings file (`src/core/rules.ts`).
- Messy-data handling: columns found by name, mixed date formats with day/month order worked out from the whole file, duplicate and conflicting rows, unknown statuses, missing or unreadable dates, files saved as Windows-1252, unclosed quote marks, empty files and missing columns.
- Dates as Excel saves them: `30-Nov-26`, and a date with a time such as `11/30/2026 14:05` (the time is ignored). A conflict whose newest row is Hired or Rejected goes to **Needs a look**, so the flag is always seen.
- Command-line version (`npm run report`) that writes one `.eml` per hiring manager and a `needs-a-look.csv`, with cells that Excel would run as formulas escaped.
- Sample, messy and 12,000-row test files, all with made-up data.
- Unit tests (Vitest), browser tests (Playwright) and screenshots in `docs/evidence/`.
- Docker image, compose file and a GitHub Actions workflow.
- Definition of done with the customer questions, the build plan, the README, the write-up and the next-steps note.
- `DEPLOYMENT.md`: step-by-step deployment to Vercel or Docker, with a picture of what to check on the live site.
