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

// Excel shows "12 Nov 2026" as 12-Nov-26 and writes it back that way on Save As CSV; date-times come back as 11/30/2026 14:05.
describe('parseDate: dates as Excel saves them', () => {
  it('reads 12-Nov-26', () => expect(parseDate('12-Nov-26', 'MDY').date).toBe('2026-11-12'));
  it('reads 2-Nov-26', () => expect(parseDate('2-Nov-26', 'MDY').date).toBe('2026-11-02'));
  it('reads 02-Nov-26', () => expect(parseDate('02-Nov-26', 'MDY').date).toBe('2026-11-02'));
  it('reads 2-Nov-2026', () => expect(parseDate('2-Nov-2026', 'MDY').date).toBe('2026-11-02'));
  it('reads month names in any case', () => expect(parseDate('30-NOV-26', 'MDY').date).toBe('2026-11-30'));
  it('reads 12 Nov 26', () => expect(parseDate('12 Nov 26', 'MDY').date).toBe('2026-11-12'));
  it('reads Nov 12, 26', () => expect(parseDate('Nov 12, 26', 'MDY').date).toBe('2026-11-12'));
  it('a d-Mon-yy date is the same in a day/month file', () => expect(parseDate('12-Nov-26', 'DMY').date).toBe('2026-11-12'));
  it('reads a slash date with HH:MM', () => expect(parseDate('11/30/2026 14:05', 'MDY').date).toBe('2026-11-30'));
  it('reads a slash date with HH:MM:SS', () => expect(parseDate('11/30/2026 14:05:59', 'MDY').date).toBe('2026-11-30'));
  it('reads a slash date with PM', () => expect(parseDate('11/30/2026 2:05 PM', 'MDY').date).toBe('2026-11-30'));
  it('reads a two-digit-year slash date with lower-case am', () => expect(parseDate('11/30/26 9:15am', 'MDY').date).toBe('2026-11-30'));
  it('reads a day/month slash date with AM', () => expect(parseDate('30/11/2026 9:00 AM', 'DMY').date).toBe('2026-11-30'));
  it('a time does not change the day/month order', () => {
    expect(parseDate('11/12/2026 14:05', 'MDY').date).toBe('2026-11-12');
    expect(parseDate('11/12/2026 14:05', 'DMY').date).toBe('2026-12-11');
  });
  it('a time does not hide an ambiguous date in a mixed file', () =>
    expect(parseDate('11/12/2026 14:05', 'MDY', true)).toEqual({ date: null, problem: 'Date "11/12/2026 14:05" could be 12 Nov 2026 or 11 Dec 2026' }));
  it('reads an ISO date with a space and a time', () => {
    expect(parseDate('2026-11-30 14:05', 'MDY').date).toBe('2026-11-30');
    expect(parseDate('2026-11-30 2:05 PM', 'MDY').date).toBe('2026-11-30');
  });
  it('still cannot read a date with no year, or a time with no minutes', () => {
    for (const v of ['30-Nov', 'Nov-26', '12-Nov-026', '11/30/2026 14', '11/30/2026 25:00', '11/30/2026 14:60', '11/30/2026 noon', '2/30/2026 10:00']) {
      expect(parseDate(v, 'MDY')).toEqual({ date: null, problem: `Date "${v}" could not be read` });
    }
  });
});

describe('detectDateOrder', () => {
  it('detects MDY', () => expect(detectDateOrder(['11/25/2026', '2026-11-01'])).toEqual({
    order: 'MDY', conflicting: false, reason: 'Read slash dates as month/day because “11/25/2026” can only be month/day' }));
  it('detects DMY', () => expect(detectDateOrder(['25/11/2026'])).toEqual({
    order: 'DMY', conflicting: false, reason: 'Read slash dates as day/month because “25/11/2026” can only be day/month' }));
  it('assumes MDY when ambiguous', () => expect(detectDateOrder(['11/12/2026'])).toEqual({
    order: 'MDY', conflicting: false, reason: 'All slash dates could be read either way; assumed US month/day' }));
  it('flags conflicting', () => expect(detectDateOrder(['11/25/2026', '25/11/2026'])?.conflicting).toBe(true));
  it('pins conflicting reason', () => expect(detectDateOrder(['11/25/2026', '25/11/2026'])).toEqual({
    order: 'MDY', conflicting: true, reason: 'Slash dates are mixed: “11/25/2026” can only be month/day but “25/11/2026” can only be day/month' }));
  it('returns null without slash dates', () => expect(detectDateOrder(['2026-11-30'])).toBeNull());
  it('returns null for d-Mon-yy dates', () => expect(detectDateOrder(['12-Nov-26', '30-Nov-26'])).toBeNull());
  it('uses slash dates with a time as evidence', () => {
    expect(detectDateOrder(['11/12/2026', '25/11/2026 14:05'])).toEqual({
      order: 'DMY', conflicting: false, reason: 'Read slash dates as day/month because “25/11/2026 14:05” can only be day/month' });
    expect(detectDateOrder(['11/25/2026 9:00 AM', '11/12/2026'])).toEqual({
      order: 'MDY', conflicting: false, reason: 'Read slash dates as month/day because “11/25/2026 9:00 AM” can only be month/day' });
    expect(detectDateOrder(['11/25/2026 9:00', '25/11/2026 14:05'])?.conflicting).toBe(true);
  });
});

describe('helpers', () => {
  it('daysBetween', () => expect(daysBetween('2026-11-10', '2026-11-30')).toBe(20));
  it('daysBetween across month end', () => expect(daysBetween('2026-11-28', '2026-12-09')).toBe(11));
  it('toIsoLocal uses local date', () => expect(toIsoLocal(new Date(2026, 10, 30, 0, 30))).toBe('2026-11-30'));
  it('formatDate', () => expect(formatDate('2026-11-30')).toBe('Mon 30 Nov 2026'));
  it('formatDateShort', () => expect(formatDateShort('2026-11-30')).toBe('30 Nov 2026'));
});
