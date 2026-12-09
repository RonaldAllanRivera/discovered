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
  const records = Papa.parse<string[]>(clean, { header: false, skipEmptyLines: false }).data;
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

  return { headers, rows, blankRowsSkipped };
}
