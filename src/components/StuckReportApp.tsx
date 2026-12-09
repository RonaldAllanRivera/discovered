'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { buildReport, countInEmail, toIsoLocal, type IsoDate, type ManagerList } from '@/core';
import { loadManagerEmails, saveManagerEmail } from '@/lib/browser';
import FileDrop from './FileDrop';
import ReportHeader from './ReportHeader';
import EmailPanel from './EmailPanel';
import NeedsLookPanel from './NeedsLookPanel';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SPREADSHEET = /\.(xlsx|xlsm|xls|numbers|ods)$/i;

interface Loaded {
  name: string;
  bytes: Uint8Array;
}
interface Tab {
  key: string;
  label: string;
  count: number;
  list: ManagerList | null; // null: the Needs a look tab
}

const emailKey = (l: ManagerList) => (l.isUnassigned ? '(no hiring manager)' : l.manager.toLowerCase());

// The width of the fade at each end of the tab strip. A tab brought into view clears it.
const FADE = 32;

// Scrolls the tab strip sideways, never the page, so the whole tab shows, clear of the fades.
function revealTab(tab: HTMLElement) {
  const strip = tab.parentElement;
  if (!strip) return;
  const start = tab.offsetLeft - FADE;
  const end = tab.offsetLeft + tab.offsetWidth + FADE - strip.clientWidth;
  if (start < strip.scrollLeft) strip.scrollLeft = start;
  else if (end > strip.scrollLeft) strip.scrollLeft = end;
}

export default function StuckReportApp() {
  const [file, setFile] = useState<Loaded | null>(null);
  const [asOf, setAsOf] = useState<IsoDate>('');
  const [dateText, setDateText] = useState('');
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadId = useRef(0);
  const ids = useId();
  const stripRef = useRef<HTMLDivElement>(null);
  // Whether there are more tabs out of sight to the left or right of the strip.
  const [more, setMore] = useState({ left: false, right: false });

  // A file dropped beside the drop zone would otherwise open in the tab and replace the page.
  useEffect(() => {
    const block = (e: DragEvent) => {
      if (e.defaultPrevented || !e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'none';
    };
    window.addEventListener('dragover', block);
    window.addEventListener('drop', block);
    return () => {
      window.removeEventListener('dragover', block);
      window.removeEventListener('drop', block);
    };
  }, []);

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
  const active = tabs[activeIndex];
  const activeList = active?.list ?? null;
  const tabId = (i: number) => `${ids}-tab-${i}`;
  const panelId = `${ids}-panel`;
  // Changes when tabs come or go, or their numbers change, so the fades are worked out again.
  const tabText = tabs.map((t) => `${t.label} (${t.count})`).join(', ');

  // The tab strip stays one row. When the tabs don't fit, it scrolls sideways and fades at each end with more tabs.
  const measureStrip = useCallback(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const left = strip.scrollLeft > 1;
    const right = strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  }, []);
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || typeof ResizeObserver === 'undefined') return;
    // Fires once on observing, then whenever the strip or a tab changes size.
    const observer = new ResizeObserver(measureStrip);
    observer.observe(strip);
    for (const tab of strip.children) observer.observe(tab);
    return () => observer.disconnect();
  }, [measureStrip, tabText]);
  // A new file starts with its first tab selected, so show the start of the strip.
  useEffect(() => {
    stripRef.current?.scrollTo({ left: 0 });
  }, [file]);

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const last = tabs.length - 1;
    const moves: Record<string, number> = {
      ArrowRight: i === last ? 0 : i + 1,
      ArrowLeft: i === 0 ? last : i - 1,
      Home: 0,
      End: last,
    };
    const next = moves[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setSelected(tabs[next].key);
    document.getElementById(tabId(next))?.focus();
  };

  return (
    <>
      <FileDrop
        compact={file !== null}
        status={status}
        busy={busy}
        error={error}
        onFile={loadFile}
        onSample={loadSample}
      />

      {file && report && (
        <ReportHeader
          fileName={file.name}
          report={report}
          dateText={dateText}
          onDateText={changeDate}
          onUseDate={pickDate}
        />
      )}

      {report && active && (
        <section aria-label="Emails by hiring manager" className="mt-8">
          <div className="relative z-10 -mb-px">
            {/* No scrollbar: it would sit between the tabs and the panel. Arrow keys, a click on a part-hidden tab,
                a swipe or Shift+wheel scroll the strip. */}
            <div
              ref={stripRef}
              role="tablist"
              aria-label="Hiring managers"
              onScroll={measureStrip}
              className="relative flex items-end gap-x-1 overflow-x-auto overflow-y-hidden px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {tabs.map((t, i) => {
                const on = i === activeIndex;
                const isLook = t.list === null;
                return (
                  <button
                    key={t.key}
                    id={tabId(i)}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    aria-controls={on ? panelId : undefined}
                    tabIndex={on ? 0 : -1}
                    // Focus from a click, the arrow keys, Home and End, or Tab brings the tab fully into view.
                    // The click reveals it too: Safari and Firefox on a Mac don't focus a clicked button.
                    onFocus={(e) => revealTab(e.currentTarget)}
                    onClick={(e) => {
                      setSelected(t.key);
                      revealTab(e.currentTarget);
                    }}
                    onKeyDown={(e) => onTabKey(e, i)}
                    className={[
                      'flex shrink-0 items-center gap-2 rounded-t-lg border px-4 font-semibold whitespace-nowrap focus-visible:-outline-offset-4',
                      isLook ? 'sm:ml-auto' : '',
                      on
                        ? 'border-rule border-b-sheet bg-sheet pt-3 pb-3 text-ink'
                        : 'mb-px border-transparent bg-desk-deep pt-2.5 pb-2.5 text-steel hover:bg-[#e2e8ee] hover:text-ink',
                    ].join(' ')}
                  >
                    {isLook && t.count > 0 && <span aria-hidden="true" className="size-2.5 rounded-full bg-hivis-400" />}
                    <span>
                      {t.label} <span className="font-normal tabular-nums">({t.count.toLocaleString('en-US')})</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {/* Fades over the strip's ends while more tabs are out of sight. They stop 1 px short of the bottom,
                where the strip overlaps the panel's top border. */}
            {more.left && (
              <div aria-hidden="true" className="pointer-events-none absolute top-0 bottom-px left-0 w-8 bg-linear-to-r from-desk" />
            )}
            {more.right && (
              <div aria-hidden="true" className="pointer-events-none absolute top-0 right-0 bottom-px w-8 bg-linear-to-l from-desk" />
            )}
          </div>
          <div
            role="tabpanel"
            id={panelId}
            aria-labelledby={tabId(activeIndex)}
            tabIndex={0}
            className="rounded-lg border border-rule bg-sheet"
          >
            {activeList ? (
              <EmailPanel
                key={active.key}
                list={activeList}
                asOf={report.asOf}
                to={emails[emailKey(activeList)] ?? ''}
                onToChange={(v) => changeTo(activeList, v)}
              />
            ) : (
              <NeedsLookPanel items={report.needsLook} />
            )}
          </div>
        </section>
      )}
    </>
  );
}
