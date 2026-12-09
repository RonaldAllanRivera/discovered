import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildReport, formatSummary } from '../../src/core/report';
import { generateLargeCsv } from '../../scripts/generate-large-csv';
import type { Report } from '../../src/core/types';

const load = (p: string) => new Uint8Array(readFileSync(p));
const sampleBytes = () => load('public/samples/sample-export.csv');
const messy = (n: string, asOf = '2026-11-30') => buildReport(load(`public/samples/messy/${n}`), { asOf });
const names = (r: Report) => r.managers.map((m) => m.manager);

function invariant(r: Report) {
  const s = r.summary;
  expect(s.stuck + s.noDate + s.needsLook + s.onTrack + s.closed)
    .toBe(s.rowsRead - s.duplicatesRemoved - s.conflictRowsMerged);
  expect(r.managers.reduce((n, m) => n + m.stuck.length, 0)).toBe(s.stuck);
  expect(r.managers.reduce((n, m) => n + m.noDate.length, 0)).toBe(s.noDate);
  expect(r.needsLook.length).toBe(s.needsLook);
}

describe('buildReport on the sample', () => {
  const r = buildReport(sampleBytes(), { asOf: '2026-11-30' });
  it('summary', () => {
    expect(r.summary).toEqual({ rowsRead: 47, duplicatesRemoved: 1, conflictRowsMerged: 2, stuck: 21, noDate: 5, needsLook: 5, onTrack: 9, closed: 4 });
    invariant(r);
  });
  it('formatSummary', () => {
    expect(formatSummary(r.summary)).toBe('47 rows read: 1 duplicate removed, 2 conflicting rows merged, 21 stuck, 5 with no date, 5 need a look, 9 on track, 4 closed');
    expect(formatSummary({ rowsRead: 12000, duplicatesRemoved: 0, conflictRowsMerged: 1, stuck: 1, noDate: 1, needsLook: 1, onTrack: 1, closed: 1 }))
      .toBe('12,000 rows read: 0 duplicates removed, 1 conflicting row merged, 1 stuck, 1 with no date, 1 needs a look, 1 on track, 1 closed');
  });
  it('managers', () => {
    expect(r.managers.map((m) => [m.manager, m.stuck.length, m.noDate.length])).toEqual([['Dana Wu', 12, 2], ['Mike Torres', 4, 2], ['Unassigned', 5, 1]]);
    expect(r.managers[2].isUnassigned).toBe(true);
    expect(r.managers[0].stuck.slice(0, 3).map((i) => [i.app.name, i.days])).toEqual([['Kai Lopez', 20], ['Ana Kim', 19], ['Pia Patel', 19]]);
    expect(r.managers[1].stuck[0]).toMatchObject({ days: 19 });
    expect(r.managers[1].stuck[0].app.name).toBe('Kai Brown');
  });
  it('needs a look by row', () => {
    expect(r.needsLook.map((i) => i.app.rowNumber)).toEqual([16, 23, 24, 40, 48]);
  });
  it('file info', () => {
    expect(r.file?.newestDate).toBe('2026-11-30');
    expect(r.file?.dateOrder?.order).toBe('MDY');
    expect(r.staleFileDays).toBeNull();
    expect(r.fatal).toBeNull();
  });
  it('stale file', () => {
    const s = buildReport(sampleBytes(), { asOf: '2026-12-09' });
    expect(s.staleFileDays).toBe(9);
    invariant(s);
  });
  it('accepts a string', () => {
    expect(buildReport(readFileSync('public/samples/sample-export.csv', 'utf8'), { asOf: '2026-11-30' }).summary.rowsRead).toBe(47);
  });
});

describe('messy files', () => {
  it('empty and headers-only', () => {
    for (const f of ['empty.csv', 'headers-only.csv']) {
      const r = messy(f);
      expect(r.fatal).toEqual({ code: 'empty', message: 'This file has no candidates' });
      expect(r.managers).toEqual([]);
      expect(r.summary.stuck).toBe(0);
    }
    expect(messy('empty.csv').file).toBeNull();
    expect(messy('headers-only.csv').file).not.toBeNull();
  });
  it('missing status column', () => {
    const r = messy('missing-status-column.csv');
    expect(r.fatal?.code).toBe('missing_columns');
    expect(r.fatal?.message).toBe('Missing column: Status. Columns found: Candidate Name, Hiring Manager, Status Date');
    expect(r.summary.rowsRead).toBeGreaterThan(0);
  });
  it('several missing columns', () => {
    const r = buildReport('Foo,Bar\n1,2\n', { asOf: '2026-11-30' });
    expect(r.fatal?.message).toBe('Missing columns: Candidate Name, Status. Columns found: Foo, Bar');
  });
  it('reordered-and-renamed', () => {
    const r = messy('reordered-and-renamed.csv');
    expect(r.summary.stuck).toBe(1);
    expect(r.summary.onTrack).toBe(1);
    expect(r.managers[0].stuck[0]).toMatchObject({ days: 10 });
    expect(r.managers[0].stuck[0].app.name).toBe('Ada Quill');
    invariant(r);
  });
  it('day-first-dates', () => {
    const r = messy('day-first-dates.csv');
    expect(r.file?.dateOrder?.order).toBe('DMY');
    const stuck = r.managers.flatMap((m) => m.stuck);
    expect(stuck.map((i) => [i.app.name, i.days])).toContainEqual(['Dan Moss', 27]);
    expect(stuck.map((i) => i.app.name)).not.toContain('Cleo Day');
    expect(r.summary.onTrack).toBeGreaterThanOrEqual(1);
    invariant(r);
  });
  it('problems', () => {
    const r = messy('problems.csv');
    expect(r.summary).toMatchObject({ rowsRead: 6, stuck: 2, noDate: 2, needsLook: 2 });
    expect(names(r)).toEqual(['Mike Torres']);
    expect(r.file?.blankRowsSkipped).toBe(1);
    invariant(r);
  });
  it('semicolon', () => {
    expect(messy('semicolon.csv').summary.stuck).toBe(1);
  });
  it('name-and-status-only', () => {
    const r = messy('name-and-status-only.csv');
    expect(r.summary.noDate).toBe(1);
    expect(names(r)).toEqual(['Unassigned']);
    expect(r.file?.columns.missingOptional).toEqual(expect.arrayContaining(['manager', 'statusDate']));
    invariant(r);
  });
  it('a future typo date does not hide a stale file', () => {
    const csv = 'Candidate Name,Status,Status Date\nA,New,2026-11-01\nB,New,2027-01-01\n';
    const r = buildReport(csv, { asOf: '2026-11-30' });
    expect(r.file?.newestDate).toBe('2026-11-01');
    expect(r.staleFileDays).toBe(29);
  });
});

describe('large file', () => {
  // A wall-clock limit has to survive slow CI runners and a busy PC (measured 1.8-2.5 s with six test runs at once).
  // 10 s still fails if the work becomes quadratic (that takes minutes); the test's own timeout is raised to match.
  it('12,000 rows are read in a sensible time', { timeout: 30_000 }, () => {
    const csv = generateLargeCsv(12000);
    const t = performance.now();
    const r = buildReport(csv, { asOf: '2026-11-30' });
    const ms = performance.now() - t;
    console.log(`12000-row buildReport: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(10_000);
    expect(r.summary.rowsRead).toBe(12000);
    expect(r.fatal).toBeNull();
    invariant(r);
  });
  it('is deterministic', () => {
    expect(generateLargeCsv(50)).toBe(generateLargeCsv(50));
  });
});
