# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.0.0] - 2026-12-09

### Added

- Web page: drop in a CSV export and get one email draft per hiring manager, plus an **Unassigned** tab and a **Needs a look** tab.
- **Copy email**, **Open in email app** and **Download .eml** for each draft. Each manager's email address is remembered in the browser.
- A **Counting days up to** date, with a warning and a one-click fix when the file looks older than three days.
- A summary line that accounts for every row read.
- The stuck rules from the definition of done, kept in one settings file (`src/core/rules.ts`).
- Messy-data handling: columns found by name, mixed date formats with day/month order worked out from the whole file, duplicate and conflicting rows, unknown statuses, missing or unreadable dates, files saved as Windows-1252, unclosed quote marks, empty files and missing columns.
- Command-line version (`npm run report`) that writes one `.eml` per hiring manager and a `needs-a-look.csv`.
- Sample, messy and 12,000-row test files, all with made-up data.
- Unit tests (Vitest), browser tests (Playwright) and screenshots in `docs/evidence/`.
- Docker image, compose file and a GitHub Actions workflow.
- Definition of done with the customer questions, the build plan, the README, the write-up and the next-steps note.
- `DEPLOYMENT.md`: step-by-step deployment to Vercel or Docker, with a picture of what to check on the live site.
