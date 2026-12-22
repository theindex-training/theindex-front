import {
  AccountCorrection,
  AccountView,
  ProfileDetails,
} from '../../services/accounts.service';
import {
  activityLines,
  previousDifferences,
  previousFormValues,
} from './account-correction';

const REGISTRATION: NonNullable<AccountView['registration']> = {
  name: 'Ivan Petrov',
  phone: '+359 88 123 4567',
  gymSubscription: null,
  preferredGym: { id: 'gym-1', name: 'Center' },
  instagram: '@ivan',
  facebook: null,
  tiktok: null,
};

/** Georgi's profile once Ivan's account was connected to it. */
const CURRENT: ProfileDetails = {
  name: 'Ivan Petrov',
  nickname: 'Gosho',
  phone: '0881234567',
  gymSubscriptionId: 'gs-1',
  homeGymId: 'gym-1',
  instagram: 'ivan',
  facebook: null,
  tiktok: '@gosho',
};

const BEFORE: ProfileDetails = {
  ...CURRENT,
  name: 'Georgi Ivanov',
  phone: null,
  homeGymId: 'gym-2',
  instagram: null,
};

function correction(extra: Partial<AccountCorrection> = {}): AccountCorrection {
  return {
    profileId: 't1',
    profileType: 'trainee',
    linkedAt: null,
    createdByLink: false,
    current: CURRENT,
    before: null,
    activity: {
      results: 0,
      upcomingBookings: 0,
      photo: false,
      claimedBadges: 0,
    },
    ...extra,
  };
}

describe('previousFormValues and previousDifferences', () => {
  it('starts from what the profile stored before, with what it stores now where that differs', () => {
    const known = correction({ before: BEFORE });
    const values = previousFormValues(known, REGISTRATION);
    expect(values).toEqual({
      name: 'Georgi Ivanov',
      nickname: 'Gosho',
      contact: {
        phone: null,
        gymSubscriptionId: 'gs-1',
        homeGymId: 'gym-2',
        instagram: null,
        facebook: null,
        tiktok: '@gosho',
      },
    });
    expect(previousDifferences(known, values)).toEqual({
      name: 'Ivan Petrov',
      phone: '0881234567',
      homeGymId: 'gym-1',
      instagram: 'ivan',
    });
  });

  it('without the earlier details, leaves out what the person registered, however it is written', () => {
    const unknown = correction();
    const values = previousFormValues(unknown, REGISTRATION);
    expect(values).toEqual({
      name: '',
      nickname: 'Gosho',
      contact: {
        phone: null,
        gymSubscriptionId: 'gs-1',
        homeGymId: null,
        instagram: null,
        facebook: null,
        tiktok: '@gosho',
      },
    });
    expect(previousDifferences(unknown, values)).toEqual({
      name: 'Ivan Petrov',
      phone: '0881234567',
      homeGymId: 'gym-1',
      instagram: 'ivan',
    });
  });

  it('an account an admin created registered nothing, so the present values stay', () => {
    const values = previousFormValues(correction(), null);
    expect(values.name).toBe('Ivan Petrov');
    expect(values.contact.phone).toBe('0881234567');
    expect(previousDifferences(correction(), values)).toEqual({});
  });
});

describe('activityLines', () => {
  const activity = {
    results: 2,
    upcomingBookings: 1,
    photo: true,
    claimedBadges: 3,
  };

  it('to a trainee everything moves; to a trainer the bookings are cancelled', () => {
    expect(activityLines(activity, 'trainee')).toEqual([
      { key: 'resultsMove', count: 2 },
      { key: 'bookingsMove', count: 1 },
      { key: 'photoMoves', count: 1 },
      { key: 'badgesUnclaimed', count: 3 },
    ]);
    expect(activityLines(activity, 'trainer')[1]).toEqual({
      key: 'bookingsCancelled',
      count: 1,
    });
  });

  it('disconnecting keeps the results and removes the rest; what isn’t there has no line', () => {
    expect(activityLines({ ...activity, claimedBadges: 0 }, null)).toEqual([
      { key: 'resultsStay', count: 2 },
      { key: 'bookingsCancelled', count: 1 },
      { key: 'photoRemoved', count: 1 },
    ]);
    expect(activityLines(correction().activity, null)).toEqual([]);
  });
});
