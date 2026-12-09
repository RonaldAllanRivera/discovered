import { describe, expect, it } from 'vitest';
import { evaluate } from '../../src/core/evaluate';
import { DEFAULT_RULES } from '../../src/core/rules';
import type { Application } from '../../src/core/types';

const ASOF = '2026-12-10';
const app = (o: Partial<Application>): Application => ({
  rowNumber: 2, name: 'Pam', email: '', job: 'Plumber', manager: '', statusRaw: 'New', status: 'new',
  dateRaw: '', date: '2026-12-10', dateProblem: null, score: '', notes: [], ...o,
});
const ev = (o: Partial<Application>) => evaluate(app(o), ASOF, DEFAULT_RULES);

describe('evaluate', () => {
  it('assessment completed threshold 3', () => {
    expect(ev({ status: 'assessment_completed', date: '2026-12-08' }).outcome).toBe('on_track');
    const s = ev({ status: 'assessment_completed', date: '2026-12-07' });
    expect(s.outcome).toBe('stuck');
    expect(s.days).toBe(3);
    expect(s.reason).toBe('Finished the assessment, nobody has called');
  });
  it('offer sent threshold 8', () => {
    expect(ev({ status: 'offer_sent', date: '2026-12-03' }).outcome).toBe('on_track');
    expect(ev({ status: 'offer_sent', date: '2026-12-02' }).outcome).toBe('stuck');
  });
  it('rejected is closed even with no date', () => {
    expect(ev({ status: 'rejected', date: null, dateProblem: 'No status date' })).toEqual(
      { outcome: 'closed', days: null, reason: 'Final status', action: '' });
  });
  it('unknown status', () => {
    const r = ev({ status: null, statusRaw: 'On Hold' });
    expect(r.outcome).toBe('needs_look');
    expect(r.reason).toBe('Status "On Hold" is not one the tool knows');
    expect(r.action).toBe('Check the record in Discovered');
  });
  it('blank name', () => {
    expect(ev({ name: '' }).reason).toBe('No candidate name');
  });
  it('no date', () => {
    expect(ev({ date: null, dateProblem: 'No status date' })).toEqual(
      { outcome: 'no_date', days: null, reason: 'No status date', action: 'Check the status date in Discovered' });
  });
  it('future date', () => {
    expect(ev({ date: '2026-12-25' }).reason).toBe('Date 25 Dec 2026 is after the as-of date');
    expect(ev({ date: '2026-12-25' }).outcome).toBe('no_date');
  });
  it('flag note gives needs_look when not stuck, stuck wins otherwise', () => {
    const notes = [{ kind: 'flag' as const, text: 'A' }, { kind: 'info' as const, text: 'I' }, { kind: 'flag' as const, text: 'B' }];
    const r = ev({ notes, date: '2026-12-09' });
    expect(r).toEqual({ outcome: 'needs_look', days: 1, reason: 'A; B', action: 'Check the record in Discovered' });
    expect(ev({ notes, date: '2026-11-01' }).outcome).toBe('stuck');
  });
});
