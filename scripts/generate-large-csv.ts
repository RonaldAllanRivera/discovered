import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ['Ana', 'Ben', 'Cleo', 'Dan', 'Eva', 'Finn', 'Gia', 'Hugo', 'Ida', 'Jon', 'Kai', 'Lena', 'Mo', 'Nia', 'Omar', 'Pia'];
const LAST = ['Adams', 'Brown', 'Chen', 'Diaz', 'Evans', 'Fox', 'Gray', 'Hart', 'Ivey', 'Jones', 'Kim', 'Lopez', 'Moss', 'Nash', 'Ortiz', 'Patel'];
const JOBS = ['Plumber', 'HVAC Technician', 'Office Assistant', 'Electrician', 'Welder'];
const MANAGERS = ['Dana Wu', 'Mike Torres', 'Priya Shah', 'Sam Okafor'];
const STATUSES = ['New', 'Send Assessment', 'Assessment Completed', 'Interview Requested', 'Interview Scheduled', 'Offer Sent', 'Hired', 'Rejected'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad = (n: number) => String(n).padStart(2, '0');

export function generateLargeCsv(rowCount: number, seed = 42): string {
  const rnd = mulberry32(seed);
  const pick = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
  const lines = ['Candidate Name,Email,Job Title,Hiring Manager,Status,Status Date,Assessment Score'];
  let prev = '';
  for (let i = 0; i < rowCount; i++) {
    if (prev !== '' && rnd() < 0.02) {
      lines.push(prev);
      continue;
    }
    const first = pick(FIRST);
    const last = pick(LAST);
    const email = `${first}.${last}.${i}@example.com`.toLowerCase();
    const manager = rnd() < 0.1 ? '' : pick(MANAGERS);
    const status = pick(STATUSES);
    let date = '';
    if (rnd() >= 0.05) {
      const d = new Date(Date.UTC(2026, 10, 30 - Math.floor(rnd() * 30)));
      const y = d.getUTCFullYear(), m = d.getUTCMonth(), day = d.getUTCDate();
      const f = Math.floor(rnd() * 3);
      date = f === 0 ? `${y}-${pad(m + 1)}-${pad(day)}` : f === 1 ? `${m + 1}/${day}/${y}` : `${day} ${MONTHS[m]} ${y}`;
    }
    const score = rnd() < 0.3 ? String(40 + Math.floor(rnd() * 60)) : '';
    const row = [`${first} ${last}`, email, pick(JOBS), manager, status, date, score].join(',');
    lines.push(row);
    prev = row;
  }
  return lines.join('\n') + '\n';
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const out = resolve(dirname(fileURLToPath(import.meta.url)), '../public/samples/large/applicants-12000.csv');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, generateLargeCsv(12000));
  console.log(`Wrote ${out}`);
}
