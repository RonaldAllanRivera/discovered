import type { Application, Evaluation, IsoDate, Rules } from './types';
import { daysBetween, formatDateShort } from './dates';

const CHECK = 'Check the record in Discovered';

export function evaluate(app: Application, asOf: IsoDate, rules: Rules): Evaluation {
  if (app.name.trim() === '') return { outcome: 'needs_look', days: null, reason: 'No candidate name', action: CHECK };
  if (app.status === null) {
    return { outcome: 'needs_look', days: null, reason: `Status "${app.statusRaw}" is not one the tool knows`, action: CHECK };
  }
  if (app.status === 'hired' || app.status === 'rejected') {
    return { outcome: 'closed', days: null, reason: 'Final status', action: '' };
  }
  const noDate = (reason: string): Evaluation =>
    ({ outcome: 'no_date', days: null, reason, action: 'Check the status date in Discovered' });
  if (app.date === null) return noDate(app.dateProblem ?? 'No status date');
  if (app.date > asOf) return noDate(`Date ${formatDateShort(app.date)} is after the as-of date`);
  const days = daysBetween(app.date, asOf);
  const rule = rules[app.status];
  if (days >= rule.minDays) return { outcome: 'stuck', days, reason: rule.reason, action: rule.action };
  const flags = app.notes.filter((n) => n.kind === 'flag');
  if (flags.length > 0) {
    return { outcome: 'needs_look', days, reason: flags.map((n) => n.text).join('; '), action: CHECK };
  }
  return { outcome: 'on_track', days, reason: '', action: '' };
}
