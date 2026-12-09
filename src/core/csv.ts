import Papa from 'papaparse';
import type { CsvTable, RawRow } from './types';

export function decodeCsvBytes(bytes: Uint8Array): { text: string; encoding: 'utf-8' | 'windows-1252' } {
  let text: string;
  let encoding: 'utf-8' | 'windows-1252';
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    encoding = 'utf-8';
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
    encoding = 'windows-1252';
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return { text, encoding };
}

const isBlank = (cells: string[]) => cells.every((c) => c.trim() === '');

export function readCsv(text: string): CsvTable {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const parsed = Papa.parse<string[]>(clean, { header: false, skipEmptyLines: false });
  const records = parsed.data;
  const warnings: string[] = [];
  for (const e of parsed.errors) {
    if (e.type === 'Quotes') {
      warnings.push(`Row ${(e.row ?? 0) + 1} has a quote mark that is never closed, so the rows after it may have been merged into one. Open the file in a spreadsheet and check that row.`);
    } else if (e.code !== 'UndetectableDelimiter') {
      warnings.push(`Row ${(e.row ?? 0) + 1}: ${e.message}`);
    }
  }
  // The file's final newline yields one trailing empty record: not a row.
  const last = records[records.length - 1];
  if (last && last.length === 1 && last[0] === '') records.pop();

  let blankRowsSkipped = 0;
  let headerAt = -1;
  const rows: RawRow[] = [];
  let width = 0;
  let headers: string[] = [];

  records.forEach((cells, i) => {
    if (headerAt === -1) {
      if (isBlank(cells)) {
        blankRowsSkipped++;
        return;
      }
      headerAt = i;
      headers = cells.map((c) => c.trim());
      width = headers.length;
      return;
    }
    if (isBlank(cells)) {
      blankRowsSkipped++;
      return;
    }
    const fixed = cells.slice(0, width);
    while (fixed.length < width) fixed.push('');
    rows.push({ rowNumber: i + 1, cells: fixed });
  });

  return { headers, rows, blankRowsSkipped, warnings };
}
