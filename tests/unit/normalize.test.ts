import { describe, expect, it } from 'vitest';
import { toApplications } from '../../src/core/normalize';
import { mapColumns } from '../../src/core/columns';
import { readCsv } from '../../src/core/csv';

const build = (csv: string, order: 'MDY' | 'DMY' = 'DMY') => {
  const t = readCsv(csv);
  return toApplications(t, mapColumns(t.headers), { order, reason: '', conflicting: false });
};
const H = 'Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score\n';

describe('toApplications', () => {
  it('trims, collapses spaces, lowercases email', () => {
    const [a] = build(H + ' Pam   Grey ,PAM.GREY@example.com ,Plumber, Mike   Torres ,New candidate,2026-11-10,\n');
    expect(a.name).toBe('Pam Grey');
    expect(a.email).toBe('pam.grey@example.com');
    expect(a.manager).toBe('Mike Torres');
    expect(a.date).toBe('2026-11-10');
    expect(a.status).toBe('new');
  });
  it('missing column gives empty strings', () => {
    const [a] = build('Candidate Name,Status\nPam,Hired\n');
    expect(a.email).toBe('');
    expect(a.manager).toBe('');
    expect(a.date).toBeNull();
    expect(a.dateProblem).toBe('No status date');
  });
  it('flags score on new and send_assessment', () => {
    for (const s of ['New candidate', 'Send Assessment']) {
      const [a] = build(H + `Pam,p@example.com,Plumber,M,${s},2026-11-10,72\n`);
      expect(a.notes).toEqual([{ kind: 'flag', text: 'Has an assessment score (72), so the status may be out of date' }]);
    }
    expect(build(H + 'Pam,p@example.com,Plumber,M,Offer Sent,2026-11-10,72\n')[0].notes).toEqual([]);
    expect(build(H + 'Pam,p@example.com,Plumber,M,New candidate,2026-11-10,\n')[0].notes).toEqual([]);
  });
});
