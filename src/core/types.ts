export type Field = 'name' | 'email' | 'job' | 'manager' | 'status' | 'statusDate' | 'score';
export type StatusKey = 'new' | 'send_assessment' | 'assessment_completed' | 'interview_requested'
  | 'interview_scheduled' | 'offer_sent' | 'hired' | 'rejected';
export type ActiveStatusKey = Exclude<StatusKey, 'hired' | 'rejected'>;
export type DateOrder = 'MDY' | 'DMY';
export type IsoDate = string; // 'YYYY-MM-DD'

export interface RawRow { rowNumber: number; cells: string[] } // spreadsheet row number; header row is 1
export interface CsvTable { headers: string[]; rows: RawRow[]; blankRowsSkipped: number; warnings: string[] }
export interface ColumnMap {
  index: Partial<Record<Field, number>>;
  used: { field: Field; header: string }[];
  ignored: string[];
  missingRequired: Field[]; // from ['name', 'status']
  missingOptional: Field[];
}
export interface DateOrderResult { order: DateOrder; reason: string; conflicting: boolean }
export interface Note { kind: 'flag' | 'info'; text: string }
export interface Application {
  rowNumber: number; name: string; email: string; job: string;
  manager: string; // '' when blank
  statusRaw: string; status: StatusKey | null;
  dateRaw: string; date: IsoDate | null; dateProblem: string | null;
  score: string; notes: Note[];
}
export type Outcome = 'stuck' | 'no_date' | 'needs_look' | 'on_track' | 'closed';
export interface Evaluation { outcome: Outcome; days: number | null; reason: string; action: string }
export interface ReportItem extends Evaluation { app: Application }
export interface ManagerList { manager: string; isUnassigned: boolean; stuck: ReportItem[]; noDate: ReportItem[] }
export interface Summary {
  rowsRead: number; duplicatesRemoved: number; conflictRowsMerged: number;
  stuck: number; noDate: number; needsLook: number; onTrack: number; closed: number;
}
export interface FileInfo {
  encoding: 'utf-8' | 'windows-1252'; columns: ColumnMap; dateOrder: DateOrderResult | null;
  blankRowsSkipped: number; newestDate: IsoDate | null; warnings: string[];
}
export interface Fatal { code: 'empty' | 'missing_columns'; message: string }
export interface Report {
  asOf: IsoDate; staleFileDays: number | null; summary: Summary; file: FileInfo | null;
  fatal: Fatal | null; managers: ManagerList[]; needsLook: ReportItem[];
}
export interface Rule { minDays: number; reason: string; action: string }
export type Rules = Record<ActiveStatusKey, Rule>;
export interface EmailDraft { to: string; subject: string; text: string; html: string; fileName: string }
