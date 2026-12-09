// Small browser-only helpers for the page. Call them from event handlers, never during render.

const EMAILS_KEY = 'stuck-candidates:manager-emails';

export function downloadFile(name: string, content: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Copies the email as formatted text (so the table survives a paste into Outlook or Gmail),
// with plain text alongside. Falls back to plain text where rich copy isn't allowed.
export async function copyRichText(html: string, text: string): Promise<void> {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
      ]);
      return;
    } catch {
      // Some browsers refuse rich copy; plain text below still works.
    }
  }
  await navigator.clipboard.writeText(text);
}

export function loadManagerEmails(): Record<string, string> {
  try {
    const raw = localStorage.getItem(EMAILS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) if (typeof v === 'string') out[k] = v;
    return out;
  } catch {
    return {};
  }
}

export function saveManagerEmail(manager: string, email: string): void {
  try {
    const all = loadManagerEmails();
    if (email.trim() === '') delete all[manager];
    else all[manager] = email;
    localStorage.setItem(EMAILS_KEY, JSON.stringify(all));
  } catch {
    // Storage can be full or switched off; the address just won't be remembered.
  }
}
