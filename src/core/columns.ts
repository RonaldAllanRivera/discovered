import type { ColumnMap, Field } from './types';

const ALIASES: Record<Field, string[]> = {
  name: ['candidatename', 'candidate', 'name', 'fullname', 'applicantname', 'applicant'],
  email: ['email', 'emailaddress', 'candidateemail'],
  job: ['jobtitle', 'job', 'position', 'role', 'jobname', 'opening'],
  manager: ['hiringmanager', 'manager', 'hiringmanagername'],
  status: ['status', 'stage', 'candidatestatus', 'currentstatus', 'pipelinestage'],
  statusDate: ['statusdate', 'laststatuschange', 'statuschanged', 'statusupdated', 'lastupdated', 'updated', 'stagedate'],
  score: ['assessmentscore', 'score', 'testscore'],
};
const FIELDS = Object.keys(ALIASES) as Field[];
const REQUIRED: Field[] = ['name', 'status'];

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function mapColumns(headers: string[]): ColumnMap {
  const index: ColumnMap['index'] = {};
  const used: ColumnMap['used'] = [];
  const ignored: string[] = [];
  headers.forEach((header, i) => {
    const k = key(header);
    const field = FIELDS.find((f) => ALIASES[f].includes(k));
    if (field && index[field] === undefined) {
      index[field] = i;
      used.push({ field, header });
    } else {
      ignored.push(header);
    }
  });
  return {
    index,
    used,
    ignored,
    missingRequired: REQUIRED.filter((f) => index[f] === undefined),
    missingOptional: FIELDS.filter((f) => !REQUIRED.includes(f) && index[f] === undefined),
  };
}
