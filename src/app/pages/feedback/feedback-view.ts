import { ChipTone } from '../../components/chip/chip.component';
import { FeedbackStatus } from '../../services/feedback.service';

/** The API's limits (theindex-api `feedback/dto/feedback.dto.ts`). */
export const FEEDBACK_MESSAGE_MAX = 2000;
export const FEEDBACK_REPLY_MAX = 1000;

export function feedbackTone(status: FeedbackStatus): ChipTone {
  switch (status) {
    case 'ADDRESSED':
      return 'success';
    case 'DECLINED':
      return 'neutral';
    default:
      return 'warning';
  }
}

/** The inbox's filter, in `?status=`; new feedback, the default, is left out of the address. */
export type FeedbackFilter = 'new' | 'addressed' | 'declined' | 'all';

const FILTERS: FeedbackFilter[] = ['new', 'addressed', 'declined', 'all'];

export function parseFilter(value: string | null): FeedbackFilter {
  return FILTERS.find((filter) => filter === value) ?? 'new';
}

/** The status the API filters by; undefined for all. */
export function filterStatus(
  filter: FeedbackFilter,
): FeedbackStatus | undefined {
  return filter === 'all'
    ? undefined
    : (filter.toUpperCase() as FeedbackStatus);
}
