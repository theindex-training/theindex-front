import {
  FeedBadge,
  FeedComment,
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

const NO_ACTIONS = {
  hide: false,
  show: false,
  remove: false,
  react: true,
  comment: true,
  report: true,
};

/** What the viewer may do with a post: a member's defaults, changed by `over`. */
export function actions(over: Partial<FeedPost['can']> = {}): FeedPost['can'] {
  return { ...NO_ACTIONS, ...over };
}

/** No reactions yet. */
export function noReactions(): FeedPost['reactions'] {
  return {
    counts: {
      LIKE: 0,
      LOVE: 0,
      FIRE: 0,
      STRONG: 0,
      CLAP: 0,
      HAHA: 0,
      SAD: 0,
    },
    total: 0,
    top: [],
    mine: null,
  };
}

/** What every post carries besides its own fields: no reactions, no comments, no reports. */
function quiet() {
  return {
    reactions: noReactions(),
    commentCount: 0,
    latestComment: null,
    reportCount: null,
  };
}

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
    ...quiet(),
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
    ...quiet(),
    can: NO_ACTIONS,
    ...extra,
  };
}

/** A claimed badge on a post: The Grind's first level, changed by `extra`. */
export function feedBadge(extra: Partial<FeedBadge> = {}): FeedBadge {
  return {
    traineeBadgeId: 'tb-grind',
    badgeId: 'badge-grind',
    kind: 'ACHIEVEMENT',
    name: 'The Grind',
    year: null,
    month: null,
    goal: null,
    measure: 'TRAININGS',
    level: 1,
    material: 'CHALK',
    threshold: 10,
    imageUrl: null,
    ...extra,
  };
}

/** A special badge (an admin's award) as a badges post carries it once shared: "Power for Two". */
export function feedSpecialBadge(extra: Partial<FeedBadge> = {}): FeedBadge {
  return feedBadge({
    traineeBadgeId: 'tb-power',
    badgeId: 'badge-power',
    kind: 'SPECIAL',
    name: 'Power for Two',
    description: 'Trained through her pregnancy.\nStrong for two.',
    measure: null,
    material: null,
    threshold: null,
    ...extra,
  });
}

/** Ana's claimed badges: a special badge and The Grind's first level, unless `badges` says else. */
export function badgesPost(extra: Partial<FeedPost> = {}): FeedPost {
  return {
    id: 'post-badges',
    cursor: 'cursor-badges',
    type: 'BADGES',
    postedAt: '2026-12-01T09:00:00.000Z',
    actor: member('Ana'),
    hidden: false,
    training: null,
    badges: [feedSpecialBadge(), feedBadge()],
    record: null,
    ...quiet(),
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
    ...quiet(),
    can: NO_ACTIONS,
    ...extra,
  };
}

export function settings(extra: Partial<FeedSettings> = {}): FeedSettings {
  return {
    member: true,
    applicable: ['trainings', 'badges', 'records', 'joined'],
    trainings: 'NOBODY',
    badges: 'NOBODY',
    records: 'NOBODY',
    joined: 'NOBODY',
    decidedAt: null,
    ...extra,
  };
}

/** A comment on a post's page. */
export function comment(
  id: string,
  author: string,
  body: string,
  extra: Partial<FeedComment> = {},
): FeedComment {
  return {
    id,
    parentId: null,
    author: member(author),
    body,
    createdAt: '2026-12-01T18:00:00.000Z',
    editedAt: null,
    deleted: false,
    removed: false,
    unavailable: false,
    reportCount: null,
    can: { edit: false, delete: false, remove: false, report: true },
    replies: [],
    ...extra,
  };
}
