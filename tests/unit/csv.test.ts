import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeCsvBytes, readCsv } from '../../src/core/csv';

const read = (p: string) => decodeCsvBytes(new Uint8Array(readFileSync(`public/samples/${p}`))).text;

describe('readCsv', () => {
  it('reads the sample export', () => {
    const t = readCsv(read('sample-export.csv'));
    expect(t.headers).toHaveLength(7);
    expect(t.rows).toHaveLength(47);
    expect(t.rows[0].cells[0]).toBe('Kai Lopez');
    expect(t.rows[0].rowNumber).toBe(2);
    expect(t.rows[t.rows.length - 1].rowNumber).toBe(48);
  });
  it('handles BOM, CRLF, quoted commas and a blank line', () => {
    const t = readCsv(read('messy/problems.csv'));
    expect(t.headers[0]).toBe('Candidate Name');
    expect(t.rows).toHaveLength(6);
    expect(t.blankRowsSkipped).toBe(1);
    expect(t.rows[0].cells[0]).toBe('Lopez, Kai');
  });
  it('detects semicolons', () => {
    expect(readCsv(read('messy/semicolon.csv')).headers).toHaveLength(4);
  });
  it('warns about an unclosed quote instead of silently merging rows', () => {
    const t = readCsv('Name,Status\nA,New\n"B,Hired\nC,Rejected\nD,New\n');
    expect(t.warnings).toEqual([
      'Row 3 has a quote mark that is never closed, so the rows after it may have been merged into one. Open the file in a spreadsheet and check that row.',
    ]);
  });
  it('has no warnings for clean fixtures', () => {
    for (const f of ['sample-export.csv', 'messy/problems.csv', 'messy/semicolon.csv', 'messy/name-and-status-only.csv']) {
      expect(readCsv(read(f)).warnings).toEqual([]);
    }
  });
  it('returns an empty table for empty text', () => {
    expect(readCsv('')).toEqual({ headers: [], rows: [], blankRowsSkipped: 0, warnings: [] });
  });
  it('does not count the final newline as a blank row, pads and cuts cells', () => {
    const t = readCsv('a,b\n1\n2,3,4\n \n');
    expect(t.blankRowsSkipped).toBe(1);
    expect(t.rows).toEqual([
      { rowNumber: 2, cells: ['1', ''] },
      { rowNumber: 3, cells: ['2', '3'] },
    ]);
  });
});

describe('decodeCsvBytes', () => {
  it('falls back to windows-1252', () => {
    expect(decodeCsvBytes(new Uint8Array([0x4a, 0x6f, 0x73, 0xe9]))).toEqual({ text: 'José', encoding: 'windows-1252' });
  });
  it('reads utf-8', () => {
    expect(decodeCsvBytes(new TextEncoder().encode('José'))).toEqual({ text: 'José', encoding: 'utf-8' });
  });
});
