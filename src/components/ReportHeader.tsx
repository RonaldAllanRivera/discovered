import { useRef } from 'react';
import { formatDate, formatSummary, type Field, type FileInfo, type Report } from '@/core';

const FIELD_LABELS: Record<Field, string> = {
  name: 'Candidate name',
  email: 'Email',
  job: 'Job',
  manager: 'Hiring manager',
  status: 'Status',
  statusDate: 'Status date',
  score: 'Assessment score',
};

const FATAL_HINTS = {
  empty: 'Export the applicant list from Discovered again, and check it has at least one candidate in it.',
  missing_columns: 'Check that this is the applicant export from Discovered, then export it again with all its columns.',
} as const;

interface Props {
  fileName: string;
  report: Report;
  dateText: string;
  onDateText: (value: string) => void;
  onUseDate: (iso: string) => void;
}

export default function ReportHeader({ fileName, report, dateText, onDateText, onUseDate }: Props) {
  const newest = report.file?.newestDate ?? null;
  const warnings = report.file?.warnings ?? [];
  const dateRef = useRef<HTMLInputElement>(null);

  return (
    <section aria-label="Summary" className="mt-8 rounded-lg border border-rule bg-sheet">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-rule px-5 py-3.5 sm:px-6">
        <p className="flex min-w-0 items-center gap-2.5 font-semibold text-ink">
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="size-5 shrink-0 text-steel"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          >
            <path d="M5 2.5h7l3.5 3.5v11.5H5z" />
            <path d="M12 2.5V6h3.5" />
          </svg>
          <span className="truncate">{fileName}</span>
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <label htmlFor="as-of" className="text-[0.95rem] font-semibold text-ink">
            Counting days up to
          </label>
          <input
            ref={dateRef}
            id="as-of"
            type="date"
            value={dateText}
            onChange={(e) => onDateText(e.target.value)}
            className="h-11 rounded-md border border-rule-strong bg-sheet px-3 text-base text-ink tabular-nums"
          />
        </div>
      </div>

      <div className="px-5 py-5 sm:px-6">
        {report.fatal ? (
          <div role="alert" className="rounded-lg border border-brick-300 bg-brick-50 px-4 py-4 sm:px-5">
            <p className="text-lg font-semibold text-brick-800">{report.fatal.message}</p>
            <p className="mt-1.5 text-brick-800">{FATAL_HINTS[report.fatal.code]}</p>
          </div>
        ) : (
          <>
            <p aria-live="polite" className="max-w-[60rem] text-xl leading-snug text-ink tabular-nums">
              {formatSummary(report.summary)}
            </p>

            {report.staleFileDays !== null && newest && (
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-lg border border-hivis-400 bg-hivis-50 px-4 py-3">
                <p className="text-hivis-800">
                  The newest date in this file is {formatDate(newest)}, {report.staleFileDays} days earlier.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onUseDate(newest);
                    // This button goes away with the warning, so keyboard focus goes to the date it just set.
                    dateRef.current?.focus();
                  }}
                  className="rounded-md border border-hivis-800/40 bg-sheet px-3.5 py-2 font-semibold text-hivis-800 hover:bg-hivis-50 hover:border-hivis-800"
                >
                  Use {formatDate(newest)}
                </button>
              </div>
            )}

            {warnings.length > 0 && (
              <div className="mt-4 rounded-lg border border-hivis-400 bg-hivis-50 px-4 py-3 text-hivis-800">
                <p className="font-semibold">Check the file before sending:</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {report.file && <FileNotes file={report.file} />}
          </>
        )}
      </div>
    </section>
  );
}

function FileNotes({ file }: { file: FileInfo }) {
  const { columns, dateOrder, blankRowsSkipped, encoding } = file;
  const ignored = columns.ignored.map((h) => (h.trim() === '' ? '(a column with no header)' : h));

  return (
    <details className="group mt-5 border-t border-rule pt-4">
      <summary className="inline-flex items-center gap-2 rounded font-semibold text-workwear marker:content-none [&::-webkit-details-marker]:hidden">
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 3.5 10.5 8 6 12.5" />
        </svg>
        File notes
      </summary>
      <dl className="mt-4 grid gap-x-8 gap-y-4 text-[0.95rem] sm:grid-cols-[12rem_1fr]">
        {dateOrder && (
          <>
            <dt className="font-semibold text-ink">Dates</dt>
            <dd className="text-steel">{dateOrder.reason}</dd>
          </>
        )}
        <dt className="font-semibold text-ink">Columns used</dt>
        <dd>
          <ul className="grid gap-x-6 gap-y-1 text-steel sm:grid-cols-2">
            {columns.used.map((u) => (
              <li key={u.field}>
                <span className="text-ink">{FIELD_LABELS[u.field]}</span> from &ldquo;{u.header}&rdquo;
              </li>
            ))}
          </ul>
        </dd>
        {ignored.length > 0 && (
          <>
            <dt className="font-semibold text-ink">Ignored columns</dt>
            <dd className="text-steel">{ignored.join(', ')}</dd>
          </>
        )}
        {columns.missingOptional.length > 0 && (
          <>
            <dt className="font-semibold text-ink">Not in this file</dt>
            <dd className="text-steel">{columns.missingOptional.map((f) => FIELD_LABELS[f]).join(', ')}</dd>
          </>
        )}
        {blankRowsSkipped > 0 && (
          <>
            <dt className="font-semibold text-ink">Blank rows skipped</dt>
            <dd className="text-steel">{blankRowsSkipped.toLocaleString('en-US')}</dd>
          </>
        )}
        {encoding === 'windows-1252' && (
          <>
            <dt className="font-semibold text-ink">Text encoding</dt>
            <dd className="text-steel">Windows-1252, the older Excel format. Accented letters were read correctly.</dd>
          </>
        )}
      </dl>
    </details>
  );
}
