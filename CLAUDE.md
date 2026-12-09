@AGENTS.md

# Stuck candidates

Turns a weekly applicant CSV export into one "stuck candidates" email per hiring manager, through a Next.js page and a CLI.

## Commands

- `npm run dev` / `npm run build` / `npm run start`: run the web page
- `npm test`: unit tests (Vitest)
- `npm run test:e2e`: browser tests (Playwright)
- `npm run typecheck` and `npm run lint`
- `npm run report -- <file.csv>`: CLI report
- `npm run samples:large`: generate a large CSV for testing

## Rules

- `src/core/` holds all logic. It stays pure TypeScript: no Next.js, React, or Node-only imports, so the page and the CLI share it.
- Write the test first, then the code.
- Run `npm test` and `npm run typecheck` before saying anything is done.
- Fixtures and samples use made-up data only.
- The definition of done lives in `docs/definition-of-done.md`.
