import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { buildEmail, toEml, toMailto, toShortMailto, type IsoDate, type ManagerList } from '@/core';
import { copyRichText, downloadFile } from '@/lib/browser';

const COPY_FAILED = "This browser wouldn't copy. Use Download .eml instead.";

interface Props {
  list: ManagerList;
  asOf: IsoDate;
  to: string;
  onToChange: (value: string) => void;
}

// Line breaks in the To address would let someone add extra headers to the .eml file.
const cleanAddress = (s: string) => s.replace(/[\r\n]+/g, '').trim();

// The preview's height before the email has loaded, and the least it will ever be.
// The shortest email ("Hi Dana," and "No candidates are stuck") is taller, so it still fits exactly.
const MIN_PREVIEW = 80;
// The most it will ever be (about 30 candidates). A longer email, such as the 12,000-row sample's,
// scrolls inside the preview instead of making the page tens of thousands of pixels long.
const MAX_PREVIEW = 1600;

// The preview may not run scripts, but allow-same-origin lets the page read its document,
// so the frame is made exactly as tall as the email, up to MAX_PREVIEW: no gap below it.
function fittedHeight(frame: HTMLIFrameElement): number | null {
  const doc = frame.contentDocument;
  const root = doc?.documentElement;
  const view = frame.contentWindow;
  // Only the fully loaded email (standards mode, from its doctype), not the blank page shown while it loads.
  if (!doc || !root || !view || doc.readyState !== 'complete' || doc.compatMode !== 'CSS1Compat') return null;
  // In standards mode the html box is exactly the email's height, body margins included.
  const email = root.getBoundingClientRect().height;
  // The frame's padding and border, as exact fractions. On a 125% screen its 1 px border is drawn as 0.8 px,
  // and whole-pixel sizes (offsetHeight, clientHeight) are then off by up to 1 px, differently at each height:
  // the frame never settled, and changed height on every frame.
  const s = getComputedStyle(frame);
  const box = [s.paddingTop, s.paddingBottom, s.borderTopWidth, s.borderBottomWidth].reduce((sum, v) => sum + parseFloat(v), 0);
  // On a narrow screen a wide email gets a sideways scrollbar, which takes height from the frame's view.
  const bar = root.scrollWidth > root.clientWidth ? view.innerHeight - root.clientHeight : 0;
  return Math.min(MAX_PREVIEW, Math.max(MIN_PREVIEW, Math.ceil(email + box + bar)));
}

export default function EmailPanel({ list, asOf, to, onToChange }: Props) {
  const toId = useId();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(MIN_PREVIEW);

  // Runs when each draft loads into the preview, and when the preview's width changes and the email rewraps.
  const fit = useCallback(() => {
    const h = frameRef.current && fittedHeight(frameRef.current);
    if (h) setHeight(h);
  }, []);
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof ResizeObserver === 'undefined') return;
    let raf = 0;
    // Measure on the next frame, so the new height doesn't change the size being observed mid-callback.
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(fit);
    });
    observer.observe(frame);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [fit]);

  // The preview takes keyboard focus, so a long email can scroll inside it. Chrome gives a focused iframe
  // neither :focus nor :focus-visible, so its focus ring follows the email's own focus events instead:
  // shown when the preview is reached with the keyboard, not when it is clicked.
  const [ring, setRing] = useState(false);
  const listening = useRef<AbortController | null>(null);
  const watchFocus = useCallback(() => {
    listening.current?.abort();
    const frame = frameRef.current;
    const win = frame?.contentWindow;
    const doc = frame?.contentDocument;
    if (!frame || !win || !doc) return;
    const ac = new AbortController();
    listening.current = ac;
    // Set by a click on the email, or on the preview's own padding, just before the focus it causes.
    let clicked = false;
    const click = () => {
      clicked = true;
    };
    frame.addEventListener('pointerdown', click, { signal: ac.signal });
    doc.addEventListener('pointerdown', click, { capture: true, signal: ac.signal });
    win.addEventListener('focus', () => {
      setRing(!clicked);
      clicked = false;
    }, { signal: ac.signal });
    // A click while the preview already has focus causes no focus event, so leaving clears it too.
    win.addEventListener('blur', () => {
      clicked = false;
      setRing(false);
    }, { signal: ac.signal });
  }, []);
  useEffect(() => () => listening.current?.abort(), []);

  const base = useMemo(() => buildEmail(list, asOf), [list, asOf]);
  const address = cleanAddress(to);
  const draft = useMemo(() => ({ ...base, to: address }), [base, address]);
  const who = list.isUnassigned ? 'candidates with no hiring manager' : list.manager;

  const copy = async () => {
    try {
      await copyRichText(draft.html, draft.text);
      setNote({ ok: true, text: 'Copied. Paste it into a new email.' });
    } catch {
      setNote({ ok: false, text: COPY_FAILED });
    }
  };
  const download = () => {
    downloadFile(draft.fileName, toEml(draft), 'message/rfc822');
    setNote({ ok: true, text: `Saved ${draft.fileName}. Open it to send from your email app.` });
  };
  const open = async () => {
    // The whole email, when it fits in a mailto link.
    const full = toMailto(draft);
    if (full) {
      window.location.assign(full);
      setNote({ ok: true, text: "Opening your email app. If it doesn't open, use Download .eml." });
      return;
    }
    // Too long: copy the whole email first (as Copy email does), then open a new email with To and Subject
    // and one line to paste the list over. If the browser won't copy, don't open a draft that says to paste.
    try {
      await copyRichText(draft.html, draft.text);
    } catch {
      setNote({ ok: false, text: COPY_FAILED });
      return;
    }
    window.location.assign(toShortMailto(draft));
    setNote({ ok: true, text: "Copied. Paste it into the new email. If your email app doesn't open, use Download .eml." });
  };

  const secondary =
    'rounded-md border border-rule-strong bg-sheet px-4 py-2.5 font-semibold text-ink hover:border-workwear hover:bg-workwear-tint';

  return (
    <div>
      <div className="border-b border-rule px-5 py-5 sm:px-6">
        {list.isUnassigned && (
          <p className="mb-4 max-w-[46rem] text-steel">
            Nobody is named as hiring manager for these candidates, so this email is for you, or whoever assigns
            managers.
          </p>
        )}
        <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-3">
          <label htmlFor={toId} className="pt-2.5 font-semibold text-steel">
            To
          </label>
          <div>
            <input
              id={toId}
              type="text"
              inputMode="email"
              autoComplete="email"
              spellCheck={false}
              placeholder="manager@example.com"
              value={to}
              onChange={(e) => {
                onToChange(e.target.value.replace(/[\r\n]+/g, ''));
                setNote(null);
              }}
              className="h-11 w-full max-w-[28rem] rounded-md border border-rule-strong bg-sheet px-3 text-ink placeholder:text-steel"
            />
            <p className="mt-1.5 text-sm text-steel">Remembered on this computer for next time.</p>
          </div>
          <span className="font-semibold text-steel">Subject</span>
          <p className="font-semibold text-ink">{draft.subject}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-b border-rule px-5 py-4 sm:px-6">
        <button
          type="button"
          onClick={copy}
          className="rounded-md border border-workwear bg-workwear px-4 py-2.5 font-semibold text-white hover:border-workwear-dark hover:bg-workwear-dark"
        >
          Copy email
        </button>
        <button type="button" onClick={open} className={secondary}>
          Open in email app
        </button>
        <button type="button" onClick={download} className={secondary}>
          Download .eml
        </button>
        <p
          role="status"
          className={`flex items-center gap-1.5 text-[0.95rem] ${note?.ok === false ? 'text-brick-800' : 'text-ink'}`}
        >
          {note?.ok && (
            <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 text-workwear" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m3 8.5 3.25 3L13 4.5" />
            </svg>
          )}
          {note?.text}
        </p>
      </div>

      <div className="rounded-b-lg bg-tray px-3 py-4 sm:px-6 sm:py-6">
        <iframe
          ref={frameRef}
          sandbox="allow-same-origin"
          srcDoc={`<!DOCTYPE html>${draft.html}`}
          onLoad={() => {
            fit();
            watchFocus();
          }}
          title={`Email preview for ${who}`}
          style={{ height }}
          className={`block w-full rounded-md border border-rule bg-white p-3 shadow-[0_1px_2px_rgba(21,34,46,0.06),0_10px_28px_-14px_rgba(21,34,46,0.25)] sm:p-5${ring ? ' outline-3 outline-offset-2 outline-workwear' : ''}`}
        />
      </div>
    </div>
  );
}
