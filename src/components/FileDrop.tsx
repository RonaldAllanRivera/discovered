import { useRef, useState, type DragEvent, type MouseEvent } from 'react';

export const SAMPLE_FILE = '/samples/sample-export.csv';
const OTHER_SAMPLES = [
  { path: '/samples/messy/problems.csv', label: 'messy file', article: 'a' },
  { path: '/samples/large/applicants-12000.csv', label: 'large file (12,000 rows)', article: 'a' },
  { path: '/samples/messy/empty.csv', label: 'empty file', article: 'an' },
];

interface Props {
  compact: boolean;
  status: string;
  busy: boolean;
  error: string | null;
  onFile: (file: File) => void;
  onSample: (path: string) => void;
}

export default function FileDrop({ compact, status, busy, error, onFile, onSample }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');
  const onDragOver = (e: DragEvent<HTMLButtonElement>) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setOver(true);
  };
  const onDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  };
  // A plain left click loads the sample in place; ctrl/cmd-click still opens the CSV itself.
  const sampleClick = (path: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onSample(path);
  };

  return (
    <section aria-label="Choose a file" className={compact ? 'mt-8' : 'mt-10'}>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onFile(file);
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={onDragOver}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={[
          'group flex w-full items-center rounded-xl border-2 border-dashed text-left transition-colors',
          compact ? 'gap-4 px-5 py-4' : 'flex-col justify-center gap-4 px-6 py-14 text-center sm:py-16',
          over
            ? 'border-workwear bg-workwear-tint'
            : 'border-rule-strong bg-sheet hover:border-workwear hover:bg-tray',
        ].join(' ')}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 32 32"
          className={`pointer-events-none shrink-0 text-workwear ${compact ? 'size-7' : 'size-11'}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <path d="M8 3.5h11l6 6v19H8z" />
          <path d="M19 3.5v6h6" />
          <path d="M12 16h9M12 20h9M12 24h6" />
        </svg>
        <span className={`pointer-events-none text-ink ${compact ? 'text-base' : 'text-lg sm:text-xl'}`}>
          Drop your Discovered export (.csv) here, or{' '}
          <span className="font-semibold text-workwear underline decoration-2 underline-offset-4 group-hover:decoration-[3px]">
            choose a file
          </span>
        </span>
      </button>

      <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-2">
        <a
          href={SAMPLE_FILE}
          onClick={sampleClick(SAMPLE_FILE)}
          className="font-semibold text-workwear underline decoration-1 underline-offset-4 hover:decoration-2"
        >
          Try the sample file
        </a>
        <p className="text-[0.95rem] text-steel">
          Also try{' '}
          {OTHER_SAMPLES.map((s, i) => (
            <span key={s.path}>
              {i === OTHER_SAMPLES.length - 1 ? ' or ' : i > 0 ? ', ' : ''}
              {s.article}{' '}
              <a
                href={s.path}
                onClick={sampleClick(s.path)}
                className="text-workwear underline decoration-1 underline-offset-4 hover:decoration-2"
              >
                {s.label}
              </a>
            </span>
          ))}
          .
        </p>
      </div>

      {!compact && (
        <p className="mt-6 max-w-[40rem] border-l-[3px] border-rule-strong pl-4 text-[0.95rem] leading-relaxed text-steel">
          Export all open candidates, not just last week&apos;s applicants, so nobody who has been stuck for
          a few weeks drops off the list.
        </p>
      )}

      <p role="status" className={busy ? 'mt-4 text-steel' : 'sr-only'}>
        {status}
      </p>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-brick-300 bg-brick-50 px-4 py-3 text-brick-800"
        >
          {error}
        </p>
      )}
    </section>
  );
}
