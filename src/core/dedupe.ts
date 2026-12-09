import type { Application } from './types';
import { formatDateShort } from './dates';
import { STATUS_LABELS } from './statuses';

const personKey = (a: Application) =>
  a.email !== '' ? a.email : a.name !== '' ? `name:${a.name.toLowerCase()}` : `row:${a.rowNumber}`;
const jobKey = (a: Application) => a.job.toLowerCase().replace(/\s+/g, ' ').trim();
const statusKey = (a: Application) => a.status ?? a.statusRaw.toLowerCase();

// No spreadsheet row numbers: this note can go into a hiring manager's email, and managers don't have the file.
function describe(a: Application): string {
  const label = a.status ? STATUS_LABELS[a.status] : a.statusRaw;
  // An unreadable date is named by its text, so two undated rows for one job can still be told apart.
  const raw = a.dateRaw.trim();
  const d = a.date ? formatDateShort(a.date) : raw ? `date "${raw}"` : 'no date';
  return `${label} (${d})`;
}

export function dedupe(apps: Application[]): { apps: Application[]; duplicatesRemoved: number; conflictRowsMerged: number } {
  // 1. exact duplicates
  const seen = new Set<string>();
  const afterExact: Application[] = [];
  for (const a of apps) {
    const k = [personKey(a), jobKey(a), statusKey(a), a.date ?? a.dateRaw].join('\u0001');
    if (seen.has(k)) continue;
    seen.add(k);
    afterExact.push(a);
  }
  const duplicatesRemoved = apps.length - afterExact.length;

  // 2. conflicts: same person + same job
  const groups = new Map<string, Application[]>();
  for (const a of afterExact) {
    const k = personKey(a) + '\u0001' + jobKey(a);
    const g = groups.get(k);
    if (g) g.push(a); else groups.set(k, [a]);
  }
  const removed = new Set<Application>();
  const flagged = new Map<Application, string>();
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    // newest first; null date last; ties keep earlier row (stable sort on input order)
    const sorted = [...g].sort((x, y) => {
      if (x.date === y.date) return 0;
      if (x.date === null) return 1;
      if (y.date === null) return -1;
      return x.date > y.date ? -1 : 1;
    });
    const parts = sorted.map(describe);
    const list = parts.length === 2
      ? `${parts[0]} and ${parts[1]}`
      : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
    flagged.set(sorted[0], `${g.length} rows for this job: ${list}. Check which is right in Discovered`);
    for (const a of sorted.slice(1)) removed.add(a);
  }
  const kept = afterExact.filter((a) => !removed.has(a));

  // 3. other jobs per person
  const jobsByPerson = new Map<string, Map<string, string>>();
  for (const a of afterExact) {
    if (jobKey(a) === '') continue;
    const m = jobsByPerson.get(personKey(a)) ?? new Map<string, string>();
    if (!m.has(jobKey(a))) m.set(jobKey(a), a.job);
    jobsByPerson.set(personKey(a), m);
  }
  const out = kept.map((a) => {
    const notes = [...a.notes];
    const f = flagged.get(a);
    if (f) notes.push({ kind: 'flag', text: f });
    const others = [...(jobsByPerson.get(personKey(a))?.entries() ?? [])]
      .filter(([k]) => k !== jobKey(a)).map(([, v]) => v);
    if (others.length > 0) notes.push({ kind: 'info', text: `Also applied for: ${others.join(', ')}` });
    return { ...a, notes };
  });
  return { apps: out, duplicatesRemoved, conflictRowsMerged: removed.size };
}
