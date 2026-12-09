import type { Rules } from './types';

export const STALE_FILE_DAYS = 3;

export const DEFAULT_RULES: Rules = {
  assessment_completed: { minDays: 3, reason: 'Finished the assessment, nobody has called', action: 'Call to invite them to an interview, or reject' },
  interview_requested: { minDays: 3, reason: "Invited to interview, hasn't booked", action: 'Call or text to help them book, or resend the booking link' },
  new: { minDays: 8, reason: 'Waiting for a first look', action: 'Review: send the assessment or reject' },
  send_assessment: { minDays: 8, reason: 'Assessment not finished', action: 'Check it was sent, remind the candidate, or close' },
  interview_scheduled: { minDays: 8, reason: 'No interview result recorded', action: 'Record the result: offer or reject' },
  offer_sent: { minDays: 8, reason: 'No answer to the offer', action: 'Call about the offer and agree a deadline' },
};
