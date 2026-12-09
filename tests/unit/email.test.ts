import { describe, it, expect } from 'vitest';
import { buildEmail, toEml, toMailto, escapeHtml } from '../../src/core/email';
import type { Application, ManagerList, ReportItem } from '../../src/core/types';

const ASOF = '2026-11-30';
function item(over: Partial<Application> = {}, ev: Partial<ReportItem> = {}): ReportItem {
  const app: Application = {
    rowNumber: 2, name: 'Kai Lopez', email: 'kai@example.com', job: 'Office Assistant', manager: 'Dana Wu',
    statusRaw: 'Interview Scheduled', status: 'interview_scheduled', dateRaw: '', date: '2026-11-10',
    dateProblem: null, score: '', notes: [], ...over,
  };
  return { outcome: 'stuck', days: 20, reason: 'No interview result recorded', action: 'Record the result: offer or reject', app, ...ev };
}
function list(stuck: ReportItem[], noDate: ReportItem[] = [], manager = 'Dana Wu', isUnassigned = false): ManagerList {
  return { manager, isUnassigned, stuck, noDate };
}
const noDateItem = (over: Partial<Application> = {}) =>
  item({ date: null, ...over }, { outcome: 'no_date', days: null, reason: 'Status date is blank', action: 'Add a date' });

describe('buildEmail subject', () => {
  it('stuck count', () => {
    const many = Array.from({ length: 12 }, () => item());
    expect(buildEmail(list(many), ASOF).subject).toBe('Stuck candidates: 12 to follow up (as of Mon 30 Nov 2026)');
  });
  it('none', () => expect(buildEmail(list([]), ASOF).subject).toBe('No stuck candidates this week (as of Mon 30 Nov 2026)'));
  it('only no-date', () =>
    expect(buildEmail(list([], [noDateItem()]), ASOF).subject).toBe('Candidates to check: 1 with no status date (as of Mon 30 Nov 2026)'));
  it('unassigned', () => {
    const five = Array.from({ length: 5 }, () => item());
    expect(buildEmail(list(five, [], 'Unassigned', true), ASOF).subject)
      .toBe('Candidates with no hiring manager: 5 stuck (as of Mon 30 Nov 2026)');
  });
  // The tabs say "Dana Wu (1,529)", so the subject writes the number the same way.
  it('counts of 1,000 or more get a comma, like the tabs', () => {
    const many = Array.from({ length: 1529 }, () => item());
    expect(buildEmail(list(many), ASOF).subject).toBe('Stuck candidates: 1,529 to follow up (as of Mon 30 Nov 2026)');
    expect(buildEmail(list(many, [], 'Unassigned', true), ASOF).subject)
      .toBe('Candidates with no hiring manager: 1,529 stuck (as of Mon 30 Nov 2026)');
    expect(buildEmail(list([], many.map(() => noDateItem())), ASOF).subject)
      .toBe('Candidates to check: 1,529 with no status date (as of Mon 30 Nov 2026)');
  });
});

describe('buildEmail text', () => {
  it('starts with greeting and first line', () => {
    const t = buildEmail(list([item()]), ASOF).text;
    expect(t.startsWith(
      'Hi Dana,\n\nThese candidates are stuck as of Mon 30 Nov 2026, longest wait first:\n\n' +
      '1. Kai Lopez (Office Assistant): Interview Scheduled for 20 days\n   Why: No interview result recorded\n   Next: Record the result: offer or reject',
    )).toBe(true);
  });
  // No sign-off: the sender's email app adds their own signature after the content.
  it('ends right after the last candidate, with no sign-off', () => {
    const t = buildEmail(list([item()]), ASOF).text;
    expect(t.endsWith('   Next: Record the result: offer or reject\n')).toBe(true);
    expect(t).not.toContain('Thanks,');
  });
  it('ends right after the no-date list, with no sign-off', () => {
    const t = buildEmail(list([item()], [noDateItem({ name: 'Bo', job: '' })]), ASOF).text;
    expect(t.endsWith('- Bo: Interview Scheduled. Status date is blank\n')).toBe(true);
    expect(t).not.toContain('Thanks,');
  });
  it('ends right after "nothing stuck", with no sign-off', () =>
    expect(buildEmail(list([]), ASOF).text.endsWith('No candidates are stuck as of Mon 30 Nov 2026.\n')).toBe(true));
  it('singular day', () => expect(buildEmail(list([item({}, { days: 1 })]), ASOF).text).toContain('for 1 day\n'));
  it('notes add lines, all kinds', () => {
    const t = buildEmail(list([item({ notes: [{ kind: 'flag', text: 'Score is low' }, { kind: 'info', text: 'FYI' }] })]), ASOF).text;
    expect(t).toContain('   Note: Score is low\n   Note: FYI');
  });
  it('omits blank job; falls back to raw status', () => {
    const t = buildEmail(list([item({ job: '', status: null, statusRaw: 'Weird' })]), ASOF).text;
    expect(t).toContain('1. Kai Lopez: Weird for 20 days');
  });
  it('no-date section', () => {
    const t = buildEmail(list([item()], [noDateItem(), noDateItem({ name: 'Bo', job: '' })]), ASOF).text;
    expect(t).toContain("No status date, so we can't tell how long. Please check these in Discovered:\n\n- Kai Lopez (Office Assistant): Interview Scheduled. Status date is blank\n- Bo: Interview Scheduled. Status date is blank");
  });
  it('unassigned greeting', () => {
    const t = buildEmail(list([item()], [], 'Unassigned', true), ASOF).text;
    expect(t.startsWith("Hi,\n\nThese candidates have no hiring manager in Discovered, so they are not on anyone's list. Assign a manager, then follow up:")).toBe(true);
  });
  it('empty list says nothing stuck', () => expect(buildEmail(list([]), ASOF).text).toContain('No candidates are stuck'));
});

describe('buildEmail misc', () => {
  it('fileName', () => {
    expect(buildEmail(list([]), ASOF).fileName).toBe('dana-wu.eml');
    expect(buildEmail(list([], [], 'Unassigned', true), ASOF).fileName).toBe('unassigned.eml');
  });
  it('to defaults blank', () => {
    expect(buildEmail(list([]), ASOF).to).toBe('');
    expect(buildEmail(list([]), ASOF, 'dana@example.com').to).toBe('dana@example.com');
  });
  it('html escapes', () => {
    const h = buildEmail(list([item({ name: 'Zed <b>Bold</b>' })]), ASOF).html;
    expect(h).toContain('Zed &lt;b&gt;Bold&lt;/b&gt;');
    expect(h).not.toContain('<b>Bold');
    expect(h).toContain('<table');
  });
  it('escapeHtml', () => expect(escapeHtml('<"&\'>')).toBe('&lt;&quot;&amp;&#39;&gt;'));
  it('html ends right after its content, with no sign-off', () => {
    const withTable = buildEmail(list([item()]), ASOF).html;
    expect(withTable.endsWith('</table></div>')).toBe(true);
    expect(withTable).not.toContain('Thanks,');
    const empty = buildEmail(list([]), ASOF).html;
    expect(empty.endsWith('No candidates are stuck as of Mon 30 Nov 2026.</p></div>')).toBe(true);
    expect(empty).not.toContain('Thanks,');
  });
});

describe('toEml', () => {
  const d = buildEmail(list([item()]), ASOF, 'dana@example.com');
  const eml = toEml(d);
  it('headers', () => {
    expect(eml).toContain('X-Unsent: 1');
    expect(eml).toContain('To: dana@example.com');
    expect(eml).toContain('Content-Type: multipart/alternative');
    expect(eml).toContain('Content-Type: text/plain; charset=UTF-8');
    expect(eml).toContain('Content-Type: text/html; charset=UTF-8');
    expect(eml.match(/Content-Transfer-Encoding: base64/g)).toHaveLength(2);
  });
  it('CRLF throughout', () => expect(eml.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/));
  it('no To line when blank', () => expect(toEml(buildEmail(list([]), ASOF))).not.toContain('To:'));
  it('encodes non-ASCII subject', () => {
    const e = toEml({ ...d, subject: 'Café' });
    expect(e).toContain(`Subject: =?UTF-8?B?${btoa('Caf\xc3\xa9')}?=`);
  });
  it('plain subject stays plain', () => expect(eml).toContain(`Subject: ${d.subject}`));
  it('base64 lines wrapped at 76', () => {
    for (const l of eml.split('\r\n')) if (/^[A-Za-z0-9+/=]{60,}$/.test(l)) expect(l.length).toBeLessThanOrEqual(76);
  });
  it('no sign-off in either part', () => {
    const parts = [...eml.matchAll(/base64\r\n\r\n([A-Za-z0-9+/=\r\n]+?)\r\n--/g)].map((m) =>
      new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/\r\n/g, '')), (c) => c.charCodeAt(0))),
    );
    expect(parts).toHaveLength(2);
    expect(parts[0]).toContain('Next: Record the result: offer or reject');
    expect(parts[1]).toContain('<table');
    for (const p of parts) expect(p).not.toContain('Thanks,');
  });
});

describe('toMailto', () => {
  it('null for long list', () => {
    const d = buildEmail(list(Array.from({ length: 40 }, () => item())), ASOF, 'dana@example.com');
    expect(toMailto(d)).toBeNull();
  });
  it('link for short list', () => {
    const d = buildEmail(list([item()]), ASOF, 'dana@example.com');
    const m = toMailto(d)!;
    expect(m.startsWith('mailto:dana%40example.com?subject=')).toBe(false);
    expect(m.startsWith('mailto:dana@example.com?subject=')).toBe(true);
    expect(m).toContain('&body=');
  });
  it('body has no sign-off', () => {
    const m = toMailto(buildEmail(list([item()]), ASOF, 'dana@example.com'))!;
    const body = decodeURIComponent(m.slice(m.indexOf('&body=') + 6));
    expect(body.endsWith('Next: Record the result: offer or reject\n')).toBe(true);
    expect(body).not.toContain('Thanks,');
  });
});
