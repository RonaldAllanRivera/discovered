import type { DateOrder, DateOrderResult, IsoDate } from './types';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const RE_ISO = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ].*)?$/;
// An optional time after a slash date, as Excel writes date-times: 14:05, 14:05:59, 2:05 PM.
// The time is ignored (days are calendar days), so the date part reads exactly as it would alone.
const TIME = String.raw`(?:\s+(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?:\s*[AaPp][Mm])?)?`;
const RE_SLASH = new RegExp(String.raw`^(\d{1,2})/(\d{1,2})/(\d{2}|\d{4})` + TIME + '$');
// Two-digit years too: Excel shows "12 Nov 2026" as 12-Nov-26 and saves it that way as CSV.
const RE_DAY_MON = /^(\d{1,2})[\s-]+([A-Za-z]{3,9})\.?[\s-]+(\d{2}|\d{4})$/;
const RE_MON_DAY = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{2}|\d{4})$/;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function build(y: number, m: number, d: number): IsoDate | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${pad(m)}-${pad(d)}`;
}

function monthIndex(name: string): number {
  const i = MONTHS.indexOf(name.slice(0, 3).toLowerCase());
  return i < 0 ? -1 : i + 1;
}

function fullYear(s: string): number {
  return s.length === 2 ? 2000 + Number(s) : Number(s);
}

function toUtc(iso: IsoDate): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function formatDateShort(iso: IsoDate): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTH_LABELS[m - 1]} ${y}`;
}

export function formatDate(iso: IsoDate): string {
  return `${DAY_LABELS[new Date(toUtc(iso)).getUTCDay()]} ${formatDateShort(iso)}`;
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to) - toUtc(from)) / 86400000);
}

export function toIsoLocal(d: Date): IsoDate {
  return `${String(d.getFullYear()).padStart(4, '0')}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function detectDateOrder(values: string[]): DateOrderResult | null {
  let sawSlash = false;
  let mdy: string | null = null;
  let dmy: string | null = null;
  for (const raw of values) {
    const v = raw.trim();
    const m = RE_SLASH.exec(v);
    if (!m) continue;
    sawSlash = true;
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > 12 && b <= 12 && dmy === null) dmy = v;
    else if (b > 12 && a <= 12 && mdy === null) mdy = v;
  }
  if (!sawSlash) return null;
  if (mdy !== null && dmy !== null) {
    return { order: 'MDY', conflicting: true, reason: `Slash dates are mixed: "${mdy}" can only be month/day but "${dmy}" can only be day/month` };
  }
  if (mdy !== null) {
    return { order: 'MDY', conflicting: false, reason: `Read slash dates as month/day because "${mdy}" can only be month/day` };
  }
  if (dmy !== null) {
    return { order: 'DMY', conflicting: false, reason: `Read slash dates as day/month because "${dmy}" can only be day/month` };
  }
  return { order: 'MDY', conflicting: false, reason: 'All slash dates could be read either way; assumed US month/day' };
}

export function parseDate(raw: string, order: DateOrder, conflicting = false): { date: IsoDate | null; problem: string | null } {
  const v = (raw ?? '').trim();
  if (v === '') return { date: null, problem: 'No status date' };
  const bad = { date: null, problem: `Date "${v}" could not be read` };
  const ok = (date: IsoDate | null) => (date ? { date, problem: null } : bad);

  let m = RE_ISO.exec(v);
  if (m) return ok(build(Number(m[1]), Number(m[2]), Number(m[3])));

  m = RE_SLASH.exec(v);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = fullYear(m[3]);
    if (conflicting) {
      const first = build(y, a, b); // month/day
      const second = build(y, b, a); // day/month
      if (first && second && first !== second) {
        return { date: null, problem: `Date "${v}" could be ${formatDateShort(first)} or ${formatDateShort(second)}` };
      }
      return ok(first ?? second);
    }
    return ok(order === 'MDY' ? build(y, a, b) : build(y, b, a));
  }

  m = RE_DAY_MON.exec(v);
  if (m) {
    const mo = monthIndex(m[2]);
    return mo < 0 ? bad : ok(build(fullYear(m[3]), mo, Number(m[1])));
  }

  m = RE_MON_DAY.exec(v);
  if (m) {
    const mo = monthIndex(m[1]);
    return mo < 0 ? bad : ok(build(fullYear(m[3]), mo, Number(m[2])));
  }

  return bad;
}
