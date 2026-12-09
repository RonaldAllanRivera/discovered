import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeCsvBytes, readCsv } from '../../src/core/csv';
import { mapColumns } from '../../src/core/columns';
import { detectDateOrder } from '../../src/core/dates';
import { toApplications } from '../../src/core/normalize';
import { dedupe } from '../../src/core/dedupe';
import type { Application } from '../../src/core/types';

const sample = () => {
  const t = readCsv(decodeCsvBytes(new Uint8Array(readFileSync('public/samples/sample-export.csv'))).text);
  const c = mapColumns(t.headers);
  const order = detectDateOrder(t.rows.map((r) => r.cells[c.index.statusDate!]));
  return dedupe(toApplications(t, c, order));
};
const app = (o: Partial<Application>): Application => ({
  rowNumber: 2, name: 'A', email: 'a@example.com', job: 'Plumber', manager: '', statusRaw: 'New', status: 'new',
  dateRaw: '', date: null, dateProblem: null, score: '', notes: [], ...o,
});

describe('dedupe on the sample', () => {
  const r = sample();
  const row = (n: number) => r.apps.find((a) => a.rowNumber === n);
  it('counts', () => {
    expect(r.duplicatesRemoved).toBe(1);
    expect(r.conflictRowsMerged).toBe(2);
  });
  it('keeps the right rows', () => {
    expect(row(5)).toBeDefined();
    expect(row(47)).toBeUndefined();
    expect(row(48)?.job).toBe('Plumber');
    expect(row(6)).toBeUndefined();
    expect(row(24)).toBeDefined();
    expect(row(25)).toBeUndefined();
  });
  it('flags row 24', () => {
    expect(row(24)!.notes).toContainEqual({
      kind: 'flag',
      text: '2 rows for this job: New candidate (30 Nov 2026) and Offer Sent (24 Nov 2026). Check which is right in Discovered',
    });
  });
  // The note can end up in a hiring manager's email, and managers don't have the spreadsheet.
  it('notes never cite spreadsheet row numbers', () => {
    for (const a of r.apps) for (const n of a.notes) expect(n.text).not.toMatch(/\brows? \d/);
  });
  it('notes other jobs', () => {
    expect(row(7)!.notes).toContainEqual({ kind: 'info', text: 'Also applied for: Plumber' });
  });
  it('keeps original order', () => {
    const nums = r.apps.map((a) => a.rowNumber);
    expect(nums).toEqual([...nums].sort((a, b) => a - b));
  });
});

describe('dedupe rules', () => {
  it('null date loses, tie keeps earlier', () => {
    const r = dedupe([
      app({ rowNumber: 2, statusRaw: 'New', date: null }),
      app({ rowNumber: 3, statusRaw: 'Hired', status: 'hired', date: '2026-11-01' }),
    ]);
    expect(r.apps.map((a) => a.rowNumber)).toEqual([3]);
    expect(r.apps[0].notes[0].text).toBe('2 rows for this job: Hired (1 Nov 2026) and New candidate (no date). Check which is right in Discovered');
    const t = dedupe([
      app({ rowNumber: 2, status: 'hired', statusRaw: 'Hired', date: '2026-11-01' }),
      app({ rowNumber: 3, status: 'rejected', statusRaw: 'Rejected', date: '2026-11-01' }),
    ]);
    expect(t.apps.map((a) => a.rowNumber)).toEqual([2]);
  });
  it('three rows and name matching when email blank', () => {
    const r = dedupe([
      app({ rowNumber: 2, email: '', name: 'Pam', date: '2026-11-01' }),
      app({ rowNumber: 3, email: '', name: 'PAM', status: 'hired', statusRaw: 'Hired', date: '2026-11-03' }),
      app({ rowNumber: 4, email: '', name: 'pam', status: 'offer_sent', statusRaw: 'Offer Sent', date: '2026-11-02' }),
    ]);
    expect(r.conflictRowsMerged).toBe(2);
    expect(r.apps[0].notes[0].text).toBe(
      '3 rows for this job: Hired (3 Nov 2026), Offer Sent (2 Nov 2026) and New candidate (1 Nov 2026). Check which is right in Discovered');
  });
  // With no row numbers in the note, an unreadable date is named by its text, so two undated rows stay told apart.
  it('an unreadable date is described by its text, a blank one as "no date"', () => {
    const r = dedupe([
      app({ rowNumber: 2, status: 'offer_sent', statusRaw: 'Offer Sent', date: null, dateRaw: '' }),
      app({ rowNumber: 3, status: 'offer_sent', statusRaw: 'Offer Sent', date: null, dateRaw: ' TBD ' }),
    ]);
    expect(r.duplicatesRemoved).toBe(0);
    expect(r.conflictRowsMerged).toBe(1);
    expect(r.apps[0].notes[0].text).toBe(
      '2 rows for this job: Offer Sent (no date) and Offer Sent (date "TBD"). Check which is right in Discovered');
  });
});

describe('dedupe blank name and email', () => {
  it('never groups such rows', () => {
    const blank = { email: '', name: '' };
    const a = dedupe([
      app({ ...blank, rowNumber: 2, date: '2026-11-01' }),
      app({ ...blank, rowNumber: 3, status: 'hired', statusRaw: 'Hired', date: '2026-11-02' }),
    ]);
    expect(a.apps).toHaveLength(2);
    expect(a.conflictRowsMerged).toBe(0);
    expect(a.duplicatesRemoved).toBe(0);
    expect(a.apps.every((x) => x.notes.length === 0)).toBe(true);
    const b = dedupe([app({ ...blank, rowNumber: 2 }), app({ ...blank, rowNumber: 3 })]);
    expect(b.apps).toHaveLength(2);
    expect(b.duplicatesRemoved).toBe(0);
  });
});
