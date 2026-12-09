import type { Application, Evaluation, IsoDate, Rules } from './types';
import { daysBetween, formatDate, formatDateShort } from './dates';

const CHECK = 'Check the record in Discovered';

export function evaluate(app: Application, asOf: IsoDate, rules: Rules): Evaluation {
  if (app.name.trim() === '') return { outcome: 'needs_look', days: null, reason: 'No candidate name', action: CHECK };
  if (app.status === null) {
    return { outcome: 'needs_look', days: null, reason: `Status "${app.statusRaw}" is not one the tool knows`, action: CHECK };
  }
  // A flag must reach a person: rows that land on no manager's list (closed, on track) go to Needs a look.
  const flags = app.notes.filter((n) => n.kind === 'flag');
  const flagged = (days: number | null): Evaluation | null =>
    flags.length > 0 ? { outcome: 'needs_look', days, reason: flags.map((n) => n.text).join('; '), action: CHECK } : null;
  if (app.status === 'hired' || app.status === 'rejected') {
    return flagged(null) ?? { outcome: 'closed', days: null, reason: 'Final status', action: '' };
  }
  const noDate = (reason: string): Evaluation =>
    ({ outcome: 'no_date', days: null, reason, action: 'Check the status date in Discovered' });
  if (app.date === null) return noDate(app.dateProblem ?? 'No status date');
  if (app.date > asOf) return noDate(`Date ${formatDateShort(app.date)} is after ${formatDate(asOf)}`);
  const days = daysBetween(app.date, asOf);
  const rule = rules[app.status];
  if (days >= rule.minDays) return { outcome: 'stuck', days, reason: rule.reason, action: rule.action };
  return flagged(days) ?? { outcome: 'on_track', days, reason: '', action: '' };
}
