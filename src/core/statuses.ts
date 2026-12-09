import type { StatusKey } from './types';

const ALIASES: Record<StatusKey, string[]> = {
  new: ['new', 'newcandidate', 'applied', 'newapplicant'],
  send_assessment: ['sendassessment', 'assessmentsent'],
  assessment_completed: ['assessmentcompleted', 'assessmentcomplete', 'completedassessment'],
  interview_requested: ['interviewrequested', 'invitedtointerview', 'interviewinvited'],
  interview_scheduled: ['interviewscheduled', 'interviewbooked'],
  offer_sent: ['offersent', 'offered', 'offerextended'],
  hired: ['hired'],
  rejected: ['rejected', 'declined', 'withdrawn', 'notselected', 'disqualified', 'archived'],
};

export const STATUS_LABELS: Record<StatusKey, string> = {
  new: 'New candidate',
  send_assessment: 'Send Assessment',
  assessment_completed: 'Assessment Completed',
  interview_requested: 'Interview Requested',
  interview_scheduled: 'Interview Scheduled',
  offer_sent: 'Offer Sent',
  hired: 'Hired',
  rejected: 'Rejected',
};

const LOOKUP = new Map<string, StatusKey>();
for (const [status, list] of Object.entries(ALIASES) as [StatusKey, string[]][]) {
  for (const a of list) LOOKUP.set(a, status);
}

export function normalizeStatus(raw: string): StatusKey | null {
  return LOOKUP.get(raw.toLowerCase().replace(/[^a-z0-9]/g, '')) ?? null;
}
