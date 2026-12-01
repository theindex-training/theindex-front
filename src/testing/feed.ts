import {
  FeedMember,
  FeedPost,
  FeedSettings,
} from '../app/services/feed.service';

/**
 * Feed answers shaped like theindex-api's, for the feed's specs. Plain TypeScript (the app build
 * type-checks every non-spec file), never imported by the app.
 */
export function member(
  name: string,
  extra: Partial<FeedMember> = {},
): FeedMember {
  return {
    accountId: `account-${name.toLowerCase()}`,
    name,
    photoUrl: null,
    profileType: 'TRAINEE',
    ...extra,
  };
}

const NO_ACTIONS = { hide: false, show: false, remove: false };

export function trainingPost(extra: Partial<FeedPost> = {}): FeedPost {
  return {
    id: 'post-training',
    cursor: 'cursor-training',
    type: 'TRAINING',
    postedAt: '2026-12-01T17:30:00.000Z',
    actor: null,
    hidden: false,
    training: {
      gym: { id: 'gym-1', name: 'Lozenets' },
      startsAt: '2026-12-01T16:30:00.000Z',
      endsAt: '2026-12-01T17:30:00.000Z',
      workoutTitle: 'Fran Friday',
      coach: member('Petar', { profileType: 'TRAINER', accountId: null }),
      participants: [member('Ana')],
      othersCount: 6,
      includesMe: false,
    },
    badges: null,
    record: null,
    can: NO_ACTIONS,
    ...extra,
  };
}

export function recordPost(extra: Partial<FeedPost> = {}): FeedPost {
  return {
    id: 'post-record',
    cursor: 'cursor-record',
    type: 'RECORD',
    postedAt: '2026-12-01T10:00:00.000Z',
    actor: member('Ana'),
    hidden: false,
    training: null,
    badges: null,
    record: {
      resultId: 'result-1',
      benchmark: {
        id: 'snatch',
        kind: 'LIFT',
        name: 'Snatch',
        scoreType: 'LOAD',
        timeCapSeconds: null,
      },
      performedOn: '2026-12-01',
      scaled: false,
      score: {
        timeSeconds: null,
        capped: false,
        rounds: null,
        reps: null,
        loadKg: 102.5,
      },
      note: 'Felt light',
      personalBest: true,
      previousBest: {
        timeSeconds: null,
        capped: false,
        rounds: null,
        reps: null,
        loadKg: 97.5,
      },
    },
    can: NO_ACTIONS,
    ...extra,
  };
}

export function joinedPost(extra: Partial<FeedPost> = {}): FeedPost {
  return {
    id: 'post-joined',
    cursor: 'cursor-joined',
    type: 'JOINED',
    postedAt: '2026-12-01T09:00:00.000Z',
    actor: member('Ivan'),
    hidden: false,
    training: null,
    badges: null,
    record: null,
    can: NO_ACTIONS,
    ...extra,
  };
}

export function settings(extra: Partial<FeedSettings> = {}): FeedSettings {
  return {
    member: true,
    applicable: ['trainings', 'badges', 'records', 'joined'],
    trainings: false,
    badges: false,
    records: false,
    joined: false,
    decidedAt: null,
    ...extra,
  };
}
