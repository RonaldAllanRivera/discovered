import type { Application, DateOrderResult, Field, FileInfo, IsoDate, ManagerList, Report, ReportItem, Rules, Summary } from './types';
import { decodeCsvBytes, readCsv } from './csv';
import { mapColumns } from './columns';
import { daysBetween, detectDateOrder, toIsoLocal } from './dates';
import { toApplications } from './normalize';
import { dedupe } from './dedupe';
import { evaluate } from './evaluate';
import { DEFAULT_RULES, STALE_FILE_DAYS } from './rules';

export const FIELD_LABELS: Record<Field, string> = {
  name: 'Candidate Name', email: 'Email', job: 'Job Title', manager: 'Hiring Manager',
  status: 'Status', statusDate: 'Status Date', score: 'Assessment Score',
};

const zeroSummary = (rowsRead: number): Summary => ({
  rowsRead, duplicatesRemoved: 0, conflictRowsMerged: 0, stuck: 0, noDate: 0, needsLook: 0, onTrack: 0, closed: 0,
});

const squash = (s: string) => s.trim().replace(/\s+/g, ' ');
const byName = (a: ReportItem, b: ReportItem) => a.app.name.localeCompare(b.app.name);

export function buildReport(
  input: string | Uint8Array,
  options: { asOf?: IsoDate; rules?: Rules } = {},
): Report {
  const asOf = options.asOf ?? toIsoLocal(new Date());
  const rules = options.rules ?? DEFAULT_RULES;

  let text: string;
  let encoding: 'utf-8' | 'windows-1252' = 'utf-8';
  if (typeof input === 'string') {
    text = input;
  } else {
    const d = decodeCsvBytes(input);
    text = d.text;
    encoding = d.encoding;
  }
  const table = readCsv(text);
  const columns = mapColumns(table.headers);
  const rowsRead = table.rows.length;

  const hasHeaders = table.headers.length > 0;
  const file = (dateOrder: DateOrderResult | null, newestDate: IsoDate | null): FileInfo | null =>
    hasHeaders
      ? { encoding, columns, dateOrder, blankRowsSkipped: table.blankRowsSkipped, newestDate, warnings: table.warnings }
      : null;
  const fatalReport = (code: 'empty' | 'missing_columns', message: string): Report => ({
    asOf, staleFileDays: null, summary: zeroSummary(rowsRead), file: file(null, null),
    fatal: { code, message }, managers: [], needsLook: [],
  });

  if (rowsRead === 0) return fatalReport('empty', 'This file has no candidates');
  if (columns.missingRequired.length > 0) {
    const missing = columns.missingRequired.map((f) => FIELD_LABELS[f]).join(', ');
    const found = table.headers.join(', ');
    const label = columns.missingRequired.length === 1 ? 'column' : 'columns';
    return fatalReport('missing_columns', `Missing ${label}: ${missing}. Columns found: ${found}`);
  }

  const dateIdx = columns.index.statusDate;
  const dateOrder = dateIdx === undefined ? null : detectDateOrder(table.rows.map((r) => r.cells[dateIdx] ?? ''));
  const parsed = toApplications(table, columns, dateOrder);

  let newestDate: IsoDate | null = null;
  for (const a of parsed) {
    if (a.date !== null && a.date <= asOf && (newestDate === null || a.date > newestDate)) newestDate = a.date;
  }
  let staleFileDays: number | null = null;
  if (newestDate !== null) {
    const d = daysBetween(newestDate, asOf);
    if (d > STALE_FILE_DAYS) staleFileDays = d;
  }

  const { apps, duplicatesRemoved, conflictRowsMerged } = dedupe(parsed);
  const summary = zeroSummary(rowsRead);
  summary.duplicatesRemoved = duplicatesRemoved;
  summary.conflictRowsMerged = conflictRowsMerged;

  const lists = new Map<string, ManagerList>();
  const listFor = (app: Application): ManagerList => {
    const display = squash(app.manager);
    const key = display.toLowerCase();
    let l = lists.get(key);
    if (!l) {
      l = { manager: display === '' ? 'Unassigned' : display, isUnassigned: display === '', stuck: [], noDate: [] };
      lists.set(key, l);
    }
    return l;
  };
  const needsLook: ReportItem[] = [];

  for (const app of apps) {
    const list = listFor(app);
    const item: ReportItem = { app, ...evaluate(app, asOf, rules) };
    switch (item.outcome) {
      case 'stuck': summary.stuck++; list.stuck.push(item); break;
      case 'no_date': summary.noDate++; list.noDate.push(item); break;
      case 'needs_look': summary.needsLook++; needsLook.push(item); break;
      case 'on_track': summary.onTrack++; break;
      case 'closed': summary.closed++; break;
    }
  }

  const managers = [...lists.values()];
  for (const m of managers) {
    m.stuck.sort((a, b) => (b.days ?? 0) - (a.days ?? 0) || byName(a, b));
    m.noDate.sort(byName);
  }
  managers.sort((a, b) =>
    a.isUnassigned === b.isUnassigned ? a.manager.localeCompare(b.manager) : a.isUnassigned ? 1 : -1);
  needsLook.sort((a, b) => a.app.rowNumber - b.app.rowNumber);

  return { asOf, staleFileDays, summary, file: file(dateOrder, newestDate), fatal: null, managers, needsLook };
}

export function formatSummary(s: Summary): string {
  const n = (x: number) => x.toLocaleString('en-US');
  const dup = s.duplicatesRemoved === 1 ? 'duplicate' : 'duplicates';
  const conf = s.conflictRowsMerged === 1 ? 'conflicting row' : 'conflicting rows';
  const look = s.needsLook === 1 ? 'needs a look' : 'need a look';
  return `${n(s.rowsRead)} ${s.rowsRead === 1 ? 'row' : 'rows'} read: ${n(s.duplicatesRemoved)} ${dup} removed, ${n(s.conflictRowsMerged)} ${conf} merged, `
    + `${n(s.stuck)} stuck, ${n(s.noDate)} with no date, ${n(s.needsLook)} ${look}, ${n(s.onTrack)} on track, ${n(s.closed)} closed`;
}
