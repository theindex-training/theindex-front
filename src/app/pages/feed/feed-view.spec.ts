import en from '../../../../public/i18n/en.json';
import { FeedBadge, MemberPage } from '../../services/feed.service';
import {
  badgesPost,
  feedBadge,
  feedSpecialBadge,
  recordPost,
  settings,
  trainingPost,
} from '../../../testing/feed';
import {
  FeedTexts,
  badgeTitle,
  commentValid,
  earnedBadges,
  specialBadges,
  needsSharingChoice,
  participantEntries,
  participantNames,
  postTitle,
  trainingTitleParts,
  previousBestText,
  recordImprovement,
  shareAllChange,
  memberSharing,
  withMyReaction,
} from './feed-view';
import { member, noReactions } from '../../../testing/feed';

/** English texts with `{param}` filled in and ICU plurals picked by `count`. */
function translate(key: string, params: Record<string, unknown> = {}): string {
  const text = key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown>)?.[part],
      en,
    );
  if (typeof text !== 'string') return key;
  const plural = text.replace(
    /\{(\w+), plural, one \{([^}]*)\} other \{([^}]*)\}\}/g,
    (_m, name: string, one: string, other: string) =>
      (params[name] === 1 ? one : other).replace('#', String(params[name])),
  );
  return plural.replace(/\{(\w+)\}/g, (_m, name: string) => {
    const value = params[name];
    return typeof value === 'string' || typeof value === 'number'
      ? String(value)
      : '';
  });
}

const texts: FeedTexts = {
  t: translate,
  number: (value) => String(value),
  monthYear: (value) =>
    value.toLocaleString('en-GB', { month: 'long', year: 'numeric' }),
};

describe('needsSharingChoice', () => {
  it('asks a member who shares nothing and has not answered', () => {
    expect(needsSharingChoice(settings())).toBe(true);
  });

  it('never again once they answered, "Not now" included', () => {
    expect(
      needsSharingChoice(settings({ decidedAt: '2026-12-10T10:00:00Z' })),
    ).toBe(false);
    // Long after "Not now" too: there is no reminder any more.
    expect(
      needsSharingChoice(settings({ decidedAt: '2025-01-01T10:00:00Z' })),
    ).toBe(false);
  });

  it('never for someone who shares, or who is not a member', () => {
    expect(needsSharingChoice(settings({ records: 'EVERYONE' }))).toBe(false);
    // Sharing with friends only is sharing too.
    expect(needsSharingChoice(settings({ joined: 'FRIENDS' }))).toBe(false);
    expect(
      needsSharingChoice(settings({ member: false, applicable: [] })),
    ).toBe(false);
    expect(needsSharingChoice(null)).toBe(false);
  });

  it('a switch that does not apply (a trainer’s trainings) is no sharing', () => {
    const coach = settings({
      applicable: ['records', 'joined'],
      trainings: 'EVERYONE',
    });
    expect(needsSharingChoice(coach)).toBe(true);
  });
});

describe('shareAllChange', () => {
  it('shares every switch that applies with everyone', () => {
    expect(shareAllChange(settings())).toEqual({
      trainings: 'EVERYONE',
      badges: 'EVERYONE',
      records: 'EVERYONE',
      joined: 'EVERYONE',
    });
    expect(
      shareAllChange(settings({ applicable: ['records', 'joined'] })),
    ).toEqual({ records: 'EVERYONE', joined: 'EVERYONE' });
  });
});

describe('memberSharing', () => {
  const page = (extra: Partial<MemberPage> = {}): MemberPage => ({
    member: member('Maria'),
    isMe: false,
    memberSince: '2026-01-01T00:00:00.000Z',
    shares: {
      trainings: 'NOBODY',
      badges: 'NOBODY',
      records: 'NOBODY',
      joined: 'NOBODY',
    },
    relation: 'NONE',
    friendsSince: null,
    trainings: null,
    badges: null,
    personalBests: null,
    ...extra,
  });

  it('says when nothing shows, and when asking to be friends would show more', () => {
    expect(memberSharing(page())).toBe('nothing');
    expect(
      memberSharing(
        page({ shares: { trainings: 'FRIENDS', joined: 'NOBODY' } }),
      ),
    ).toBe('friendsOnly');
    // Friends already: what they share with friends would show; nothing does.
    expect(
      memberSharing(
        page({ relation: 'FRIENDS', shares: { joined: 'FRIENDS' } }),
      ),
    ).toBe('nothing');
  });

  it('nothing to say once something shows, or on one’s own page', () => {
    expect(memberSharing(page({ trainings: 4 }))).toBeNull();
    expect(memberSharing(page({ isMe: true }))).toBeNull();
  });
});

describe('post texts', () => {
  it('names a class by its coach, and the viewer first as "You"', () => {
    const post = trainingPost();
    post.training!.participants.push({
      accountId: 'me',
      name: 'Boris',
      photoUrl: null,
      profileType: 'TRAINEE',
    });
    expect(postTitle(post, texts)).toBe('Training with Petar');
    expect(participantNames(post, 'me', texts)).toBe('You, Ana');
    expect(participantNames(post, 'someone-else', texts)).toBe('Ana, Boris');
  });

  it("splits a class's headline around its coach, so the name can be a link", () => {
    expect(trainingTitleParts(trainingPost(), texts)).toEqual({
      before: 'Training with ',
      after: '',
    });
    expect(trainingTitleParts(recordPost(), texts)).toBeNull();
  });

  it('gives each named person their account, the viewer\'s for "You"', () => {
    const post = trainingPost();
    post.training!.participants.push(
      member('Boris'),
      member('Vera', { accountId: null }),
    );
    expect(participantEntries(post, 'account-boris', texts)).toEqual([
      { name: 'You', accountId: 'account-boris' },
      { name: 'Ana', accountId: 'account-ana' },
      { name: 'Vera', accountId: null },
    ]);
  });

  it('a personal best gives the improvement as a figure, or the previous best', () => {
    const post = recordPost();
    expect(postTitle(post, texts)).toBe(
      'Ana set a new personal best in Snatch',
    );
    expect(recordImprovement(post.record!, texts)).toBe('+5 kg');

    const first = recordPost();
    first.record!.previousBest = null;
    expect(postTitle(first, texts)).toBe('Ana logged their first Snatch');
    expect(recordImprovement(first.record!, texts)).toBeNull();

    const fran = recordPost();
    fran.record!.benchmark.scoreType = 'TIME';
    fran.record!.score = {
      ...fran.record!.score,
      loadKg: null,
      timeSeconds: 266,
    };
    fran.record!.previousBest = {
      ...fran.record!.previousBest!,
      loadKg: null,
      timeSeconds: 290,
    };
    expect(recordImprovement(fran.record!, texts)).toBe('−0:24');

    const cindy = recordPost();
    cindy.record!.benchmark.scoreType = 'ROUNDS_REPS';
    cindy.record!.score = { ...cindy.record!.score, rounds: 12, reps: 5 };
    cindy.record!.previousBest = {
      ...cindy.record!.score,
      rounds: 11,
      reps: 0,
    };
    expect(recordImprovement(cindy.record!, texts)).toBeNull();
    expect(previousBestText(cindy.record!, texts)).toBe(
      'Previous best: 11 rounds',
    );
  });

  it('an edited result that no longer beat the earlier ones makes no PR claim', () => {
    const post = recordPost();
    post.record!.personalBest = false;
    expect(postTitle(post, texts)).toBe('Ana logged Snatch');
    expect(recordImprovement(post.record!, texts)).toBeNull();
    expect(previousBestText(post.record!, texts)).toBeNull();
  });

  it('names badges by kind', () => {
    const badge = (extra: Partial<FeedBadge>): FeedBadge => ({
      traineeBadgeId: 'tb',
      badgeId: 'b',
      kind: 'ACHIEVEMENT',
      name: 'The Grind',
      year: null,
      month: null,
      goal: null,
      measure: 'TRAININGS',
      level: 3,
      material: 'RUBBER',
      threshold: 50,
      imageUrl: null,
      ...extra,
    });
    expect(badgeTitle(badge({}), texts)).toBe('The Grind · Rubber');
    expect(
      badgeTitle(badge({ kind: 'MONTHLY', year: 2027, month: 1 }), texts),
    ).toBe('January 2027 challenge');
    expect(
      badgeTitle(badge({ kind: 'YEARLY', name: 'Grand Slam 2027' }), texts),
    ).toBe('Grand Slam 2027');
  });
});

describe('special badges in a badges post', () => {
  it('names the special badge in the title, then counts the others', () => {
    expect(postTitle(badgesPost(), texts)).toBe(
      'Ana was awarded “Power for Two” and unlocked a badge',
    );
    expect(postTitle(badgesPost({ badges: [feedSpecialBadge()] }), texts)).toBe(
      'Ana was awarded “Power for Two”',
    );
    expect(
      postTitle(
        badgesPost({
          badges: [
            feedSpecialBadge(),
            feedBadge(),
            feedBadge({ traineeBadgeId: 'tb-unbroken', name: 'Unbroken' }),
          ],
        }),
        texts,
      ),
    ).toBe('Ana was awarded “Power for Two” and unlocked 2 badges');
  });

  it('counts several special badges instead of naming them', () => {
    const second = feedSpecialBadge({
      traineeBadgeId: 'tb-heart',
      name: 'Big Heart',
    });
    expect(
      postTitle(badgesPost({ badges: [feedSpecialBadge(), second] }), texts),
    ).toBe('Ana was awarded 2 special badges');
    expect(
      postTitle(
        badgesPost({ badges: [feedSpecialBadge(), second, feedBadge()] }),
        texts,
      ),
    ).toBe('Ana was awarded 2 special badges and unlocked a badge');
  });

  it('keeps the usual title without a special badge', () => {
    expect(postTitle(badgesPost({ badges: [feedBadge()] }), texts)).toBe(
      'Ana unlocked a badge',
    );
  });

  it('puts the special badges apart from the others, each list in order', () => {
    const post = badgesPost({
      badges: [
        feedBadge(),
        feedSpecialBadge(),
        feedBadge({ traineeBadgeId: 'tb-unbroken', name: 'Unbroken' }),
      ],
    });
    expect(specialBadges(post).map((b) => b.traineeBadgeId)).toEqual([
      'tb-power',
    ]);
    expect(earnedBadges(post).map((b) => b.traineeBadgeId)).toEqual([
      'tb-grind',
      'tb-unbroken',
    ]);
  });
});

describe('withMyReaction', () => {
  it("counts the viewer's new reaction, moves a changed one and takes one back", () => {
    const start = {
      ...noReactions(),
      counts: { ...noReactions().counts, FIRE: 2 },
      total: 2,
      top: ['FIRE' as const],
    };
    const liked = withMyReaction(start, 'LIKE');
    expect(liked).toMatchObject({
      total: 3,
      mine: 'LIKE',
      top: ['FIRE', 'LIKE'],
    });
    const changed = withMyReaction(liked, 'FIRE');
    expect(changed).toMatchObject({ total: 3, mine: 'FIRE', top: ['FIRE'] });
    expect(changed.counts.FIRE).toBe(3);
    const back = withMyReaction(changed, null);
    expect(back).toMatchObject({ total: 2, mine: null });
  });
});

describe('commentValid', () => {
  it('takes 1–500 characters once trimmed', () => {
    expect(commentValid('   ')).toBe(false);
    expect(commentValid(' x ')).toBe(true);
    expect(commentValid(` ${'x'.repeat(500)} `)).toBe(true);
    expect(commentValid('x'.repeat(501))).toBe(false);
  });
});
