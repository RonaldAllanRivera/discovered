import fc from 'fast-check';
import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';
import { buildReport } from '../../src/core/report';
import type { Report } from '../../src/core/types';

// Property-based tests: instead of a few hand-picked files, fast-check generates hundreds of random ones
// and checks the promises the tool makes hold for every one. On a failure it shrinks the file to the
// smallest one that still fails and prints a seed, so the run can be replayed exactly.

const AS_OF = '2026-11-30';

// Every row read lands in exactly one place, and the numbers add up. A file it can't use (no candidates,
// a required column missing) reports that and lists nobody.
function expectEveryRowAccountedFor(r: Report) {
  const s = r.summary;
  if (r.fatal) {
    expect(r.managers).toEqual([]);
    expect(r.needsLook).toEqual([]);
    expect(s.stuck + s.noDate + s.needsLook + s.onTrack + s.closed + s.duplicatesRemoved + s.conflictRowsMerged).toBe(0);
    return;
  }
  expect(s.duplicatesRemoved + s.conflictRowsMerged + s.stuck + s.noDate + s.needsLook + s.onTrack + s.closed)
    .toBe(s.rowsRead);

  const listed = [
    ...r.managers.flatMap((m) => [...m.stuck, ...m.noDate]),
    ...r.needsLook,
  ];
  expect(listed.length).toBe(s.stuck + s.noDate + s.needsLook);
  expect(r.managers.reduce((n, m) => n + m.stuck.length, 0)).toBe(s.stuck);
  expect(r.managers.reduce((n, m) => n + m.noDate.length, 0)).toBe(s.noDate);
  expect(r.needsLook.length).toBe(s.needsLook);
  // Nobody is listed twice.
  const rows = listed.map((i) => i.app.rowNumber);
  expect(new Set(rows).size).toBe(rows.length);
}

// Values a real export holds, the messy cases from the brief, and random text.
const messyText = fc.string({ maxLength: 12, unit: 'binary' });
const field = {
  'Candidate Name': fc.oneof(fc.constantFrom('Ana Cruz', ' ana  cruz ', 'Ben Ito', ''), messyText),
  'Email': fc.oneof(fc.constantFrom('ana@example.com', ' ANA@example.com', 'ben@example.com', ''), messyText),
  'Job Title': fc.constantFrom('Plumber', 'Electrician', ''),
  'Hiring Manager': fc.oneof(fc.constantFrom('Dana Wu', 'dana  wu', 'Mike Torres', ''), messyText),
  'Status': fc.oneof(
    fc.constantFrom('New candidate', 'Send Assessment', 'Assessment Completed', 'Interview Requested',
      'Interview Scheduled', 'Offer Sent', 'Hired', 'Rejected', 'interview_requested', 'On Hold', ''),
    messyText,
  ),
  'Status Date': fc.oneof(
    fc.constantFrom('2026-11-30', '2026-11-02', '30 Nov 2026', 'Nov 30 2026', '11/25/2026', '25/11/2026',
      '03/04/2026', '30-Nov-26', '11/30/2026 14:05', '2027-01-15', 'not a date', ''),
    messyText,
  ),
  'Assessment Score': fc.constantFrom('', '64', 'n/a'),
  'Notes': messyText,
};
type Header = keyof typeof field;
const HEADERS = Object.keys(field) as Header[];

const exportFile = fc.record({
  headers: fc.shuffledSubarray(HEADERS), // any order; sometimes a required column is missing
  rows: fc.array(fc.record(field), { maxLength: 25 }),
  repeats: fc.array(fc.nat(), { maxLength: 6 }), // rows to copy, to make duplicates
  quoting: fc.constantFrom('csv', 'naive'), // 'naive' joins cells with commas: ragged rows, stray quotes
  lineEnd: fc.constantFrom('\n', '\r\n'),
  asBytes: fc.boolean(),
}).map(({ headers, rows, repeats, quoting, lineEnd, asBytes }) => {
  const all = rows.length === 0 ? rows : [...rows, ...repeats.map((n) => rows[n % rows.length])];
  const data = all.map((row) => headers.map((h) => row[h]));
  const text = quoting === 'csv'
    ? Papa.unparse({ fields: headers, data }, { newline: lineEnd })
    : [headers, ...data].map((cells) => cells.join(',')).join(lineEnd);
  return asBytes ? new TextEncoder().encode(text) : text;
});

describe('buildReport on random files', () => {
  it('accounts for every row of an export-shaped file', () => {
    fc.assert(fc.property(exportFile, (file) => {
      expectEveryRowAccountedFor(buildReport(file, { asOf: AS_OF }));
    }), { numRuns: 500 });
  });

  it('never crashes on any text', () => {
    fc.assert(fc.property(fc.string({ maxLength: 400, unit: 'binary' }), (text) => {
      expectEveryRowAccountedFor(buildReport(text, { asOf: AS_OF }));
    }), { numRuns: 300 });
  });

  it('never crashes on any bytes', () => {
    fc.assert(fc.property(fc.uint8Array({ maxLength: 400 }), (bytes) => {
      expectEveryRowAccountedFor(buildReport(bytes, { asOf: AS_OF }));
    }), { numRuns: 300 });
  });
});
