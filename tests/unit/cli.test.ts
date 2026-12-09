import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Papa from 'papaparse';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const tsx = path.join(root, 'node_modules/tsx/dist/cli.mjs');
let tmp: string;

function run(...args: string[]) {
  return spawnSync(process.execPath, [tsx, 'src/cli/report.ts', ...args], { cwd: root, encoding: 'utf8' });
}

beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'stuck-cli-')); });
afterEach(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

// Each test starts the CLI in a child process (tsx), about 1 s each when idle and several times that on a busy machine.
// The last test starts six. So these tests get their own timeout; the global 5 s default stays.
describe('cli', { timeout: 60_000 }, () => {
  it('writes one .eml per manager and needs-a-look.csv', () => {
    const out = path.join(tmp, 'nested', 'out');
    const r = run('public/samples/sample-export.csv', '--as-of', '2026-11-30', '--out', out);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('47 rows read: 1 duplicate removed, 2 conflicting rows merged, 21 stuck, 5 with no date, 5 need a look, 9 on track, 4 closed');
    expect(r.stdout).toContain('Wrote 4 files to');
    expect(fs.readdirSync(out).sort()).toEqual(['dana-wu.eml', 'mike-torres.eml', 'needs-a-look.csv', 'unassigned.eml']);
    const parsed = Papa.parse<string[]>(fs.readFileSync(path.join(out, 'needs-a-look.csv'), 'utf8').trim(), { header: true });
    expect(parsed.meta.fields).toEqual(['Row', 'Candidate', 'Job', 'Status', 'Reason']);
    expect(parsed.data).toHaveLength(5);
  });

  it('notes when the file is older than the as-of date', () => {
    const r = run('public/samples/sample-export.csv', '--as-of', '2026-12-09', '--out', path.join(tmp, 'out'));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Use --as-of 2026-11-30');
  });

  it('gives managers whose file names clash distinct files', () => {
    const csv = [
      'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date',
      'Ann One,ann@example.com,Clerk,José Peña,Send Assessment,2026-10-01',
      'Bob Two,bob@example.com,Clerk,Jose Pena,Send Assessment,2026-10-01',
    ].join('\n');
    const file = path.join(tmp, 'clash.csv');
    fs.writeFileSync(file, csv);
    const out = path.join(tmp, 'out');
    const r = run(file, '--as-of', '2026-11-30', '--out', out);
    expect(r.status).toBe(0);
    const emls = fs.readdirSync(out).filter((f) => f.endsWith('.eml'));
    expect(emls).toHaveLength(2);
    expect(new Set(emls).size).toBe(2);
    expect(r.stdout).toContain(`Wrote ${fs.readdirSync(out).length} files to`);
  });

  it('needs-a-look.csv escapes cells that Excel would run as formulas', () => {
    const csv = [
      'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date',
      '"=HYPERLINK(""http://example.com"",""Click"")",ann@example.com,Clerk,Dana Wu,On Hold,2026-11-01',
      '+Bea Example,bea@example.com,-2+3,Dana Wu,@SUM(1+1),2026-11-01',
      'Cy Example,cy@example.com,"=1+1\nPlumber",Dana Wu,On Hold,2026-11-01',
    ].join('\n');
    const file = path.join(tmp, 'formulas.csv');
    fs.writeFileSync(file, csv);
    const out = path.join(tmp, 'out');
    const r = run(file, '--as-of', '2026-11-30', '--out', out);
    expect(r.status).toBe(0);
    const parsed = Papa.parse<Record<string, string>>(fs.readFileSync(path.join(out, 'needs-a-look.csv'), 'utf8'), { header: true, skipEmptyLines: true });
    expect(parsed.data).toEqual([
      { Row: '2', Candidate: `'=HYPERLINK("http://example.com","Click")`, Job: 'Clerk', Status: 'On Hold', Reason: 'Status "On Hold" is not one the tool knows' },
      { Row: '3', Candidate: "'+Bea Example", Job: "'-2+3", Status: "'@SUM(1+1)", Reason: 'Status "@SUM(1+1)" is not one the tool knows' },
      // A line break inside the cell must not let it through.
      { Row: '4', Candidate: 'Cy Example', Job: "'=1+1\nPlumber", Status: 'On Hold', Reason: 'Status "On Hold" is not one the tool knows' },
    ]);
  });

  it('fails on an empty file and writes nothing', () => {
    const out = path.join(tmp, 'out');
    const r = run('public/samples/messy/empty.csv', '--out', out);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('This file has no candidates');
    expect(fs.existsSync(out)).toBe(false);
  });

  it('prints usage for a missing file argument, bad date or unknown flag', () => {
    for (const args of [[], ['x.csv', '--as-of', '30-11-2026'], ['x.csv', '--nope'], ['x.csv', '--as-of', '2026-02-31'], ['x.csv', '--as-of', '2026-13-01'], ['x.csv', '--as-of', '2026-00-10']]) {
      const r = run(...args);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('Usage');
      expect(r.stderr).not.toContain('RangeError');
    }
  });
});
