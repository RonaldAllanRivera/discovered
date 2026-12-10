import { useMemo, useRef, useState } from 'react';
import { buildReport, countInEmail, toIsoLocal, type IsoDate, type ManagerList } from '@/core';
import { loadManagerEmails, saveManagerEmail } from '@/lib/browser';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SPREADSHEET = /\.(xlsx|xlsm|xls|numbers|ods)$/i;

export interface LoadedFile {
  name: string;
  bytes: Uint8Array;
}
export interface Tab {
  key: string;
  label: string;
  count: number;
  list: ManagerList | null; // null: the Needs a look tab
}

const emailKey = (l: ManagerList) => (l.isUnassigned ? '(no hiring manager)' : l.manager.toLowerCase());

// The page's state: the file, the counting date, the report built from them, which tab is open, and the
// hiring managers' addresses. StuckReportApp only lays it out.
export function useStuckReport() {
  const [file, setFile] = useState<LoadedFile | null>(null);
  const [asOf, setAsOf] = useState<IsoDate>('');
  const [dateText, setDateText] = useState('');
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Counts loads, so a slow file that finishes after a newer one is ignored.
  const loadId = useRef(0);

  // Recomputed only when the file or the counting date changes.
  const report = useMemo(() => (file && asOf ? buildReport(file.bytes, { asOf }) : null), [file, asOf]);

  const start = (name: string) => {
    const id = ++loadId.current;
    setBusy(true);
    setError(null);
    setStatus(`Opening ${name}…`);
    return id;
  };
  const fail = (message: string) => {
    setBusy(false);
    setStatus('');
    setError(message);
  };
  const accept = (name: string, bytes: Uint8Array) => {
    // Read the clock here, in the event, never during render.
    const today = toIsoLocal(new Date());
    setFile({ name, bytes });
    setAsOf(today);
    setDateText(today);
    setEmails(loadManagerEmails());
    setSelected(null);
    setBusy(false);
    setError(null);
    setStatus(`Opened ${name}.`);
  };

  const loadFile = async (f: File) => {
    if (SPREADSHEET.test(f.name)) {
      loadId.current++;
      fail(`${f.name} is a spreadsheet file. In Excel, choose File, then Save As, and pick CSV. Then drop the .csv file here.`);
      return;
    }
    const id = start(f.name);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (id === loadId.current) accept(f.name, bytes);
    } catch {
      if (id === loadId.current) fail(`Couldn't read ${f.name}. Choose it again, or save a fresh export from Discovered.`);
    }
  };

  const loadSample = async (path: string) => {
    const name = path.slice(path.lastIndexOf('/') + 1);
    const id = start(name);
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (id === loadId.current) accept(name, bytes);
    } catch {
      if (id === loadId.current) fail(`Couldn't open ${name}. Reload the page and try again.`);
    }
  };

  const changeDate = (value: string) => {
    setDateText(value);
    if (ISO_DATE.test(value)) setAsOf(value);
  };
  const pickDate = (iso: IsoDate) => {
    setDateText(iso);
    setAsOf(iso);
  };

  const toFor = (list: ManagerList) => emails[emailKey(list)] ?? '';
  const changeTo = (list: ManagerList, value: string) => {
    const key = emailKey(list);
    setEmails((prev) => ({ ...prev, [key]: value }));
    saveManagerEmail(key, value);
  };

  const tabs: Tab[] =
    report && !report.fatal
      ? [
          // The number is everyone the tab's email lists: stuck, and with no status date.
          ...report.managers.map((m, i) => ({ key: `${i}:${m.manager}`, label: m.manager, count: countInEmail(m), list: m })),
          { key: 'needs-look', label: 'Needs a look', count: report.needsLook.length, list: null },
        ]
      : [];
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.key === selected));

  return {
    file, report, dateText, status, busy, error, tabs, activeIndex,
    loadFile, loadSample, changeDate, pickDate, toFor, changeTo, select: setSelected,
  };
}
