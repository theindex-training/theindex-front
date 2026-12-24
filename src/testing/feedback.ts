import { FeedbackItem } from '../app/services/feedback.service';

/** A feedback item as `GET /api/feedback/:id` gives it (new, from Ana, unless overridden). */
export function feedbackItem(over: Partial<FeedbackItem> = {}): FeedbackItem {
  return {
    id: 'fb-1',
    category: 'DEFECT',
    message: 'The timer\nis broken',
    status: 'NEW',
    reply: null,
    createdAt: '2026-12-20T10:00:00.000Z',
    closedAt: null,
    author: {
      accountId: 'acc-ana',
      name: 'Ana Ivanova',
      role: 'TRAINEE',
      profileType: 'trainee',
      profileId: 'trainee-1',
      photoUrl: null,
    },
    ...over,
  };
}
