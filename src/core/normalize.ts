import type { Application, ColumnMap, CsvTable, DateOrderResult, Field, Note } from './types';
import { parseDate } from './dates';
import { normalizeStatus } from './statuses';

const squash = (s: string) => s.trim().replace(/\s+/g, ' ');

export function toApplications(table: CsvTable, columns: ColumnMap, dateOrder: DateOrderResult | null): Application[] {
  const idx = columns.index;
  return table.rows.map((row) => {
    const cell = (f: Field): string => {
      const i = idx[f];
      return i === undefined ? '' : (row.cells[i] ?? '').trim();
    };
    const statusRaw = cell('status');
    const status = normalizeStatus(statusRaw);
    const dateRaw = cell('statusDate');
    let date: string | null = null;
    let dateProblem: string | null = null;
    if (idx.statusDate === undefined) {
      dateProblem = 'No status date';
    } else {
      const p = parseDate(dateRaw, dateOrder?.order ?? 'MDY', dateOrder?.conflicting ?? false);
      date = p.date;
      dateProblem = p.problem;
    }
    const score = cell('score');
    const notes: Note[] = [];
    if ((status === 'new' || status === 'send_assessment') && score !== '') {
      notes.push({ kind: 'flag', text: `Has an assessment score (${score}), so the status may be out of date` });
    }
    return {
      rowNumber: row.rowNumber,
      name: squash(cell('name')),
      email: cell('email').toLowerCase(),
      job: cell('job'),
      manager: squash(cell('manager')),
      statusRaw, status, dateRaw, date, dateProblem, score, notes,
    };
  });
}
