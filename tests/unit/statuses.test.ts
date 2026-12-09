import { describe, expect, it } from 'vitest';
import { normalizeStatus, STATUS_LABELS } from '../../src/core/statuses';

describe('normalizeStatus', () => {
  it('normalizes', () => {
    expect(normalizeStatus(' interview  REQUESTED ')).toBe('interview_requested');
    expect(normalizeStatus('Assessment Complete')).toBe('assessment_completed');
    expect(normalizeStatus('Withdrawn')).toBe('rejected');
    expect(normalizeStatus('On Hold')).toBeNull();
  });
  it('has labels', () => {
    expect(STATUS_LABELS).toEqual({
      new: 'New candidate', send_assessment: 'Send Assessment', assessment_completed: 'Assessment Completed',
      interview_requested: 'Interview Requested', interview_scheduled: 'Interview Scheduled',
      offer_sent: 'Offer Sent', hired: 'Hired', rejected: 'Rejected',
    });
  });
});
