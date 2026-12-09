import fs from 'node:fs';
import path from 'node:path';
import Papa from 'papaparse';
import { FIELD_LABELS, buildEmail, buildReport, formatDate, formatSummary, toEml } from '../core';

const USAGE = 'Usage: npm run report -- <file.csv> [--as-of YYYY-MM-DD] [--out <dir>]';

function usageExit(): never {
  console.error(USAGE);
  process.exit(1);
}

function parseArgs(argv: string[]) {
  let file: string | undefined;
  let asOf: string | undefined;
  let out = 'out';
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--as-of' || a === '--out') {
      const v = argv[++i];
      if (v === undefined) usageExit();
      if (a === '--out') out = v;
      else {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) usageExit();
        const d = new Date(v + 'T00:00:00Z');
        if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) usageExit();
        asOf = v;
      }
    } else if (a.startsWith('--') || file !== undefined) usageExit();
    else file = a;
  }
  if (file === undefined) usageExit();
  return { file, asOf, out };
}

function main() {
  const { file, asOf, out } = parseArgs(process.argv.slice(2));
  let bytes: Uint8Array;
  try {
    bytes = fs.readFileSync(file);
  } catch {
    console.error(`Could not read ${file}`);
    process.exit(1);
  }
  const report = buildReport(bytes, asOf ? { asOf } : {});
  if (report.fatal) {
    console.error(report.fatal.message);
    process.exit(1);
  }

  console.log(formatSummary(report.summary));
  const info = report.file;
  const notes: string[] = [];
  if (info) {
    if (info.dateOrder) notes.push(info.dateOrder.reason);
    if (info.columns.ignored.length) notes.push(`Ignored columns: ${info.columns.ignored.join(', ')}`);
    if (info.columns.missingOptional.length) {
      notes.push(`Missing columns (optional): ${info.columns.missingOptional.map((f) => FIELD_LABELS[f]).join(', ')}`);
    }
    if (info.blankRowsSkipped > 0) notes.push(`Blank rows skipped: ${info.blankRowsSkipped}`);
    if (info.encoding === 'windows-1252') notes.push('Read as Windows-1252');
    notes.push(...info.warnings);
  }
  for (const n of notes) console.log(`- ${n}`);
  if (report.staleFileDays !== null && info?.newestDate) {
    console.log(
      `Note: the newest date in this file is ${formatDate(info.newestDate)}, ${report.staleFileDays} days before ${formatDate(report.asOf)}. Use --as-of ${info.newestDate} to count up to that date.`,
    );
  }

  fs.mkdirSync(out, { recursive: true });
  let count = 0;
  const used = new Set<string>();
  for (const list of report.managers) {
    const draft = buildEmail(list, report.asOf, '');
    const base = draft.fileName.replace(/\.eml$/, '');
    let name = `${base}.eml`;
    for (let n = 2; used.has(name); n++) name = `${base}-${n}.eml`;
    used.add(name);
    fs.writeFileSync(path.join(out, name), toEml(draft));
    count++;
  }
  const rows = report.needsLook.map((i) => ({
    Row: i.app.rowNumber, Candidate: i.app.name, Job: i.app.job, Status: i.app.statusRaw, Reason: i.reason,
  }));
  // Candidates type their own names, so a cell starting with = + - @ (tab, CR) would run as a formula in Excel.
  // Papa Parse prefixes such cells with '. Its default pattern ends in .*$, which misses a cell with a line
  // break in it, so this one checks the first character only.
  fs.writeFileSync(
    path.join(out, 'needs-a-look.csv'),
    Papa.unparse(
      { fields: ['Row', 'Candidate', 'Job', 'Status', 'Reason'], data: rows.map((r) => [r.Row, r.Candidate, r.Job, r.Status, r.Reason]) },
      { escapeFormulae: /^[=+\-@\t\r]/ },
    ) + '\r\n',
  );
  count++;
  console.log(`Wrote ${count} files to ${out}`);
}

main();
