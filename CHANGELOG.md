# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.0.0] - 2026-12-09

### Added

- Web page: drop in a CSV export and get one email draft per hiring manager, plus an **Unassigned** tab and a **Needs a look** tab.
- **Copy email**, **Open in email app** and **Download .eml** for each draft. Each manager's email address is remembered in the browser.
- Drafts end right after the list, with no empty "Thanks," sign-off.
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
