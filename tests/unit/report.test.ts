import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildReport, formatSummary } from '../../src/core/report';
import { countInEmail } from '../../src/core/email';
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
  // The tabs: each manager's and the Unassigned tab's number is everyone its email lists.
  expect(r.managers.reduce((n, m) => n + countInEmail(m), 0)).toBe(s.stuck + s.noDate);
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
    expect(formatSummary({ rowsRead: 1, duplicatesRemoved: 0, conflictRowsMerged: 0, stuck: 1, noDate: 0, needsLook: 0, onTrack: 0, closed: 0 }))
      .toBe('1 row read: 0 duplicates removed, 0 conflicting rows merged, 1 stuck, 0 with no date, 0 need a look, 0 on track, 0 closed');
  });
  it('managers', () => {
    expect(r.managers.map((m) => [m.manager, m.stuck.length, m.noDate.length])).toEqual([['Dana Wu', 12, 2], ['Mike Torres', 4, 2], ['Unassigned', 5, 1]]);
    expect(r.managers[2].isUnassigned).toBe(true);
    // The tab numbers on 30 Nov: Dana Wu (14), Mike Torres (6), Unassigned (6). They add up to 21 stuck + 5 with no date.
    expect(r.managers.map((m) => [m.manager, countInEmail(m)])).toEqual([['Dana Wu', 14], ['Mike Torres', 6], ['Unassigned', 6]]);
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
    // Its only candidate has no status date: the tab must not say (0).
    expect(countInEmail(r.managers[0])).toBe(1);
    expect(r.file?.columns.missingOptional).toEqual(expect.arrayContaining(['manager', 'statusDate']));
    invariant(r);
  });
  it('reads a small file in the forms Excel saves (12-Nov-26, 11/25/2026 9:15)', () => {
    const csv = [
      'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date',
      'Hana Example,hana@example.com,HVAC Technician,Mike Torres,Send Assessment,12-Nov-26',
      'Carla Example,carla@example.com,Office Assistant,Dana Wu,Offer Sent,18-Nov-26',
      'Eli Example,eli@example.com,Office Assistant,Dana Wu,Interview Scheduled,29-Nov-26',
      'Kai Example,kai@example.com,Office Assistant,Dana Wu,Interview Requested,11/25/2026 9:15',
      'Pia Example,pia@example.com,Plumber,Mike Torres,Assessment Completed,11/28/2026 14:05',
      'Ivy Example,ivy@example.com,Plumber,Mike Torres,Hired,11/20/2026 2:05 PM',
      'Lou Example,lou@example.com,Plumber,Mike Torres,New candidate,30-Nov',
    ].join('\r\n');
    const r = buildReport(csv, { asOf: '2026-11-30' });
    expect(r.summary).toEqual({ rowsRead: 7, duplicatesRemoved: 0, conflictRowsMerged: 0, stuck: 3, noDate: 1, needsLook: 0, onTrack: 2, closed: 1 });
    expect(r.file?.dateOrder?.reason).toBe('Read slash dates as month/day because “11/25/2026 9:15” can only be month/day');
    expect(r.managers.map((m) => [m.manager, m.stuck.map((i) => [i.app.name, i.days]), m.noDate.map((i) => [i.app.name, i.reason])])).toEqual([
      ['Dana Wu', [['Carla Example', 12], ['Kai Example', 5]], []],
      ['Mike Torres', [['Hana Example', 18]], [['Lou Example', 'Date "30-Nov" could not be read']]],
    ]);
    invariant(r);
  });
  it('the sample opened and saved again by Excel gives the same result', () => {
    // A real Excel round-trip of sample-export.csv: 12 Nov 2026 became 12-Nov-26 and 2026-11-10 became 11/10/2026.
    const r = messy('sample-saved-by-excel.csv');
    const original = buildReport(sampleBytes(), { asOf: '2026-11-30' });
    const lists = (x: Report) => x.managers.map((m) => [
      m.manager, m.stuck.map((i) => [i.app.name, i.days, i.reason]), m.noDate.map((i) => [i.app.name, i.reason])]);
    expect(r.summary).toEqual(original.summary);
    expect(lists(r)).toEqual(lists(original));
    expect(r.needsLook.map((i) => [i.app.rowNumber, i.reason])).toEqual(original.needsLook.map((i) => [i.app.rowNumber, i.reason]));
    expect(r.file?.dateOrder?.order).toBe('MDY');
    invariant(r);
  });
  it('a conflict whose newest row is Hired or Rejected goes to Needs a look, not closed', () => {
    for (const closed of ['Rejected', 'Hired']) {
      const csv = 'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date\n'
        + 'Ann Example,ann@example.com,Clerk,Dana Wu,Offer Sent,2026-11-01\n'
        + `Ann Example,ann@example.com,Clerk,Dana Wu,${closed},2026-11-25\n`;
      const r = buildReport(csv, { asOf: '2026-11-30' });
      expect(r.summary).toMatchObject({ rowsRead: 2, conflictRowsMerged: 1, needsLook: 1, closed: 0 });
      expect(r.needsLook.map((i) => [i.app.rowNumber, i.reason])).toEqual([[3,
        `2 rows for this job: ${closed} (25 Nov 2026) and Offer Sent (1 Nov 2026). Check which is right in Discovered`]]);
      invariant(r);
    }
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
