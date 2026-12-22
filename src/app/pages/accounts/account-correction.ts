import {
  AccountCorrection,
  AccountView,
  ProfileType,
} from '../../services/accounts.service';
import {
  hasValue,
  LinkDifferences,
  LinkField,
  LinkFormValues,
  registeredFields,
  sameLinkValue,
} from './accounts';

/**
 * What the form with the details of the profile an account leaves starts from: what the profile
 * stored before the connection. When that wasn't kept (older connections), its present values,
 * without those that are what the person registered: they came with the wrong connection, so the
 * admin enters the profile's own.
 */
export function previousFormValues(
  correction: AccountCorrection,
  registration: AccountView['registration'],
): LinkFormValues {
  const { before, current, profileType } = correction;
  const registered = registeredFields(profileType, registration);
  const pick = (field: LinkField): string | null => {
    if (before) {
      return before[field];
    }
    const value = current[field];
    return hasValue(registered[field]) &&
      sameLinkValue(field, value, registered[field])
      ? null
      : value;
  };
  return {
    name: pick('name') ?? '',
    nickname: (before ?? current).nickname ?? '',
    contact: {
      phone: pick('phone'),
      gymSubscriptionId: pick('gymSubscriptionId'),
      homeGymId: pick('homeGymId'),
      instagram: pick('instagram'),
      facebook: pick('facebook'),
      tiktok: pick('tiktok'),
    },
  };
}

/** Per field, what the profile stores now where the form starts from something else. */
export function previousDifferences(
  correction: AccountCorrection,
  values: LinkFormValues,
): LinkDifferences {
  const start = { name: values.name, ...values.contact };
  const differences: LinkDifferences = {};
  for (const field of Object.keys(start) as LinkField[]) {
    const now = correction.current[field];
    if (hasValue(now) && !sameLinkValue(field, now, start[field])) {
      differences[field] = now;
    }
  }
  return differences;
}

/** A line about what happens to the person's activity: a key of the correction's activity texts. */
export interface ActivityLine {
  key: string;
  count: number;
}

/**
 * What happens to what the person did on the wrong profile: changing the profile takes it along
 * (a trainer has no bookings, so those are cancelled), disconnecting has nowhere to take it.
 */
export function activityLines(
  activity: AccountCorrection['activity'],
  to: ProfileType | null,
): ActivityLine[] {
  const { results, upcomingBookings, photo, claimedBadges } = activity;
  return [
    { key: to ? 'resultsMove' : 'resultsStay', count: results },
    {
      key: to === 'trainee' ? 'bookingsMove' : 'bookingsCancelled',
      count: upcomingBookings,
    },
    { key: to ? 'photoMoves' : 'photoRemoved', count: photo ? 1 : 0 },
    { key: 'badgesUnclaimed', count: claimedBadges },
  ].filter((line) => line.count > 0);
}
