import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeCsvBytes, readCsv } from '../../src/core/csv';
import { mapColumns } from '../../src/core/columns';

const headersOf = (p: string) =>
  readCsv(decodeCsvBytes(new Uint8Array(readFileSync(`public/samples/${p}`))).text).headers;

describe('mapColumns', () => {
  it('maps the sample', () => {
    const m = mapColumns(headersOf('sample-export.csv'));
    expect(Object.keys(m.index)).toHaveLength(7);
    expect(m.ignored).toEqual([]);
    expect(m.missingRequired).toEqual([]);
  });
  it('maps reordered and renamed headers', () => {
    const m = mapColumns(headersOf('messy/reordered-and-renamed.csv'));
    expect(m.index.status).toBe(0);
    expect(m.index.statusDate).toBe(1);
    expect(m.index.name).toBe(2);
    expect(m.index.manager).toBe(4);
    expect(m.index.job).toBe(5);
    expect(m.index.email).toBe(6);
    expect(m.ignored).toEqual(['Source']);
    expect(m.missingOptional).toEqual(['score']);
  });
  it('reports missing required', () => {
    expect(mapColumns(['Candidate Name', 'Hiring Manager', 'Status Date']).missingRequired).toEqual(['status']);
  });
  it('first duplicate wins, later ones ignored', () => {
    const m = mapColumns(['Name', 'Status', 'Status']);
    expect(m.index.status).toBe(1);
    expect(m.ignored).toEqual(['Status']);
  });
});
