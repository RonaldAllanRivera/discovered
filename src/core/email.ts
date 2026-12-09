import type { EmailDraft, IsoDate, ManagerList, ReportItem } from './types';
import { formatDate } from './dates';
import { STATUS_LABELS } from './statuses';

const NO_DATE_HEADER = "No status date, so we can't tell how long. Please check these in Discovered:";
const UNASSIGNED_HEADER = "These candidates have no hiring manager in Discovered, so they are not on anyone's list. Assign a manager, then follow up:";
const MAILTO_LIMIT = 1800;
// The whole body of the short mailto link, used when the email is too long for one. The page copies the email first.
// Pasting over the line replaces it, so it never ends up in the sent email.
const PASTE_LINE = 'Select this line and paste the list over it.';

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function statusText(it: ReportItem): string {
  return it.app.status ? STATUS_LABELS[it.app.status] : it.app.statusRaw;
}
function jobSuffix(it: ReportItem): string {
  return it.app.job.trim() ? ` (${it.app.job.trim()})` : '';
}
function daysText(n: number | null): string {
  return n === null ? '' : `${n} ${n === 1 ? 'day' : 'days'}`;
}

// The number on this email's tab: everyone the email lists, stuck or with no status date.
export function countInEmail(l: ManagerList): number {
  return l.stuck.length + l.noDate.length;
}

function buildSubject(l: ManagerList, asOf: string): string {
  // 1,529, written the same way as the page's tabs and summary line.
  const s = l.stuck.length.toLocaleString('en-US');
  const noDate = l.noDate.length.toLocaleString('en-US');
  if (l.stuck.length > 0) {
    // The tab counts both kinds, so the subject names both.
    const check = l.noDate.length > 0 ? `, ${noDate} to check` : '';
    return l.isUnassigned
      ? `Candidates with no hiring manager: ${s} stuck${check} (as of ${asOf})`
      : `Stuck candidates: ${s} to follow up${check} (as of ${asOf})`;
  }
  if (l.noDate.length > 0) return `Candidates to check: ${noDate} with no status date (as of ${asOf})`;
  return `No stuck candidates this week (as of ${asOf})`;
}

function slug(name: string): string {
  const s = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return (s || 'manager') + '.eml';
}

function buildText(l: ManagerList, asOf: string): string {
  const parts: string[] = [];
  const first = l.manager.trim().split(/\s+/)[0] ?? '';
  parts.push(l.isUnassigned || !first ? 'Hi,' : `Hi ${first},`);
  if (l.stuck.length > 0) {
    parts.push(l.isUnassigned ? UNASSIGNED_HEADER : `These candidates are stuck as of ${asOf}, longest wait first:`);
    l.stuck.forEach((it, i) => {
      const lines = [
        `${i + 1}. ${it.app.name}${jobSuffix(it)}: ${statusText(it)} for ${daysText(it.days)}`,
        `   Why: ${it.reason}`,
        `   Next: ${it.action}`,
        ...it.app.notes.map((n) => `   Note: ${n.text}`),
      ];
      parts.push(lines.join('\n'));
    });
  } else if (!l.isUnassigned) {
    parts.push(`No candidates are stuck as of ${asOf}.`);
  }
  if (l.noDate.length > 0) {
    parts.push(NO_DATE_HEADER);
    parts.push(
      l.noDate
        .map((it) => [`- ${it.app.name}${jobSuffix(it)}: ${statusText(it)}. ${it.reason}`, ...it.app.notes.map((n) => `   Note: ${n.text}`)].join('\n'))
        .join('\n'),
    );
  }
  // No sign-off: the sender's email app adds their own signature.
  return parts.join('\n\n') + '\n';
}

const P = 'margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#222222;';
const TH = 'border:1px solid #cccccc;background-color:#f0f0f0;padding:6px 8px;text-align:left;font-family:Arial,Helvetica,sans-serif;font-size:13px;';
const TD = 'border:1px solid #cccccc;padding:6px 8px;vertical-align:top;font-family:Arial,Helvetica,sans-serif;font-size:13px;';

// Every table is full width, so the stuck and no-date tables line up. The no-date table has no Days column:
// it would always be blank.
function htmlTable(items: ReportItem[], withDays: boolean): string {
  const heads = withDays ? ['Candidate', 'Job', 'Status', 'Days', 'Why', 'Next action'] : ['Candidate', 'Job', 'Status', 'Why', 'Next action'];
  const head = heads.map((h) => `<th style="${TH}">${escapeHtml(h)}</th>`).join('');
  const rows = items
    .map((it) => {
      const why = [it.reason, ...it.app.notes.map((n) => `Note: ${n.text}`)].map(escapeHtml).join('<br>');
      const cells = [
        escapeHtml(it.app.name), escapeHtml(it.app.job), escapeHtml(statusText(it)),
        ...(withDays ? [it.days === null ? '' : String(it.days)] : []), why, escapeHtml(it.action),
      ];
      return `<tr>${cells.map((c) => `<td style="${TD}">${c}</td>`).join('')}</tr>`;
    })
    .join('');
  return `<table width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:0 0 16px 0;"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function buildHtml(l: ManagerList, asOf: string): string {
  const p = (s: string) => `<p style="${P}">${escapeHtml(s)}</p>`;
  const first = l.manager.trim().split(/\s+/)[0] ?? '';
  const out: string[] = [p(l.isUnassigned || !first ? 'Hi,' : `Hi ${first},`)];
  if (l.stuck.length > 0) {
    out.push(p(l.isUnassigned ? UNASSIGNED_HEADER : `These candidates are stuck as of ${asOf}, longest wait first:`), htmlTable(l.stuck, true));
  } else if (!l.isUnassigned) {
    out.push(p(`No candidates are stuck as of ${asOf}.`));
  }
  if (l.noDate.length > 0) out.push(p(NO_DATE_HEADER), htmlTable(l.noDate, false));
  return `<div>${out.join('')}</div>`;
}

export function buildEmail(list: ManagerList, asOf: IsoDate, to = ''): EmailDraft {
  const d = formatDate(asOf);
  return {
    to,
    subject: buildSubject(list, d),
    text: buildText(list, d),
    html: buildHtml(list, d),
    fileName: list.isUnassigned ? 'unassigned.eml' : slug(list.manager),
  };
}

function toBase64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
function wrap76(b64: string): string {
  return (b64.match(/.{1,76}/g) ?? []).join('\r\n');
}
function crlf(s: string): string {
  return s.replace(/\r\n|\r|\n/g, '\r\n');
}

export function toEml(d: EmailDraft): string {
  const boundary = '----=_discovered_stuck_candidates';
  const subject = /^[\x20-\x7e]*$/.test(d.subject) ? d.subject : `=?UTF-8?B?${toBase64(d.subject)}?=`;
  const lines = [
    ...(d.to.trim() ? [`To: ${d.to.trim()}`] : []),
    `Subject: ${subject}`,
    'X-Unsent: 1',
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(toBase64(crlf(d.text))),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(toBase64(crlf(d.html))),
    `--${boundary}--`,
    '',
  ];
  return lines.join('\r\n');
}

function mailto(d: EmailDraft, body: string): string {
  const to = encodeURIComponent(d.to).replace(/%40/g, '@');
  return `mailto:${to}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(body)}`;
}

// The whole email as a mailto link, or null when it is too long for email apps to accept.
export function toMailto(d: EmailDraft): string | null {
  const url = mailto(d, d.text);
  return url.length > MAILTO_LIMIT ? null : url;
}

// For an email too long for toMailto: To and Subject filled in, and one line asking to paste the list.
export function toShortMailto(d: EmailDraft): string {
  return mailto(d, PASTE_LINE);
}
