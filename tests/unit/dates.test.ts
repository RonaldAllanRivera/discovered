import { describe, it, expect } from 'vitest';
import { detectDateOrder, parseDate, daysBetween, toIsoLocal, formatDate, formatDateShort } from '../../src/core/dates';

describe('parseDate', () => {
  it('reads ISO', () => expect(parseDate('2026-11-30', 'MDY').date).toBe('2026-11-30'));
  it('reads ISO with time', () => expect(parseDate('2026-11-30T14:05:00Z', 'MDY').date).toBe('2026-11-30'));
  it('reads yyyy/mm/dd', () => expect(parseDate('2026/11/30', 'MDY').date).toBe('2026-11-30'));
  it('reads 12 Nov 2026', () => expect(parseDate('12 Nov 2026', 'MDY').date).toBe('2026-11-12'));
  it('reads 12-Nov-2026', () => expect(parseDate('12-Nov-2026', 'MDY').date).toBe('2026-11-12'));
  it('reads Nov 12, 2026', () => expect(parseDate('Nov 12, 2026', 'MDY').date).toBe('2026-11-12'));
  it('reads Nov 12 2026', () => expect(parseDate('Nov 12 2026', 'MDY').date).toBe('2026-11-12'));
  it('reads November 12 2026', () => expect(parseDate('November 12 2026', 'MDY').date).toBe('2026-11-12'));
  it('reads slash MDY', () => expect(parseDate('11/12/2026', 'MDY').date).toBe('2026-11-12'));
  it('reads slash DMY', () => expect(parseDate('11/12/2026', 'DMY').date).toBe('2026-12-11'));
  it('reads two-digit year', () => expect(parseDate('11/12/26', 'MDY').date).toBe('2026-11-12'));
  it('flags ambiguous date when conflicting', () =>
    expect(parseDate('11/12/2026', 'MDY', true)).toEqual({ date: null, problem: 'Date "11/12/2026" could be 12 Nov 2026 or 11 Dec 2026' }));
  it('conflicting: day/month-only date still reads', () => expect(parseDate('25/11/2026', 'MDY', true).date).toBe('2026-11-25'));
  it('conflicting: month/day-only date still reads', () => expect(parseDate('11/25/2026', 'MDY', true).date).toBe('2026-11-25'));
  it('conflicting: same date both ways reads', () => expect(parseDate('11/11/2026', 'MDY', true).date).toBe('2026-11-11'));
  it('reports empty', () => expect(parseDate('', 'MDY')).toEqual({ date: null, problem: 'No status date' }));
  it('reports unreadable text', () => expect(parseDate('next tuesday', 'MDY').problem).toBe('Date "next tuesday" could not be read'));
  it('rejects impossible date', () => expect(parseDate('2026-02-30', 'MDY').problem).toBe('Date "2026-02-30" could not be read'));
});

describe('detectDateOrder', () => {
  it('detects MDY', () => expect(detectDateOrder(['11/25/2026', '2026-11-01'])).toEqual({
    order: 'MDY', conflicting: false, reason: 'Read slash dates as month/day because "11/25/2026" can only be month/day' }));
  it('detects DMY', () => expect(detectDateOrder(['25/11/2026'])).toEqual({
    order: 'DMY', conflicting: false, reason: 'Read slash dates as day/month because "25/11/2026" can only be day/month' }));
  it('assumes MDY when ambiguous', () => expect(detectDateOrder(['11/12/2026'])).toEqual({
    order: 'MDY', conflicting: false, reason: 'All slash dates could be read either way; assumed US month/day' }));
  it('flags conflicting', () => expect(detectDateOrder(['11/25/2026', '25/11/2026'])?.conflicting).toBe(true));
  it('pins conflicting reason', () => expect(detectDateOrder(['11/25/2026', '25/11/2026'])).toEqual({
    order: 'MDY', conflicting: true, reason: 'Slash dates are mixed: "11/25/2026" can only be month/day but "25/11/2026" can only be day/month' }));
  it('returns null without slash dates', () => expect(detectDateOrder(['2026-11-30'])).toBeNull());
});

describe('helpers', () => {
  it('daysBetween', () => expect(daysBetween('2026-11-10', '2026-11-30')).toBe(20));
  it('daysBetween across month end', () => expect(daysBetween('2026-11-28', '2026-12-09')).toBe(11));
  it('toIsoLocal uses local date', () => expect(toIsoLocal(new Date(2026, 10, 30, 0, 30))).toBe('2026-11-30'));
  it('formatDate', () => expect(formatDate('2026-11-30')).toBe('Mon 30 Nov 2026'));
  it('formatDateShort', () => expect(formatDateShort('2026-11-30')).toBe('30 Nov 2026'));
});
