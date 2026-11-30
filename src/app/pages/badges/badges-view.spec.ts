import {
  Achievement,
  BadgesOverview,
  MonthlyChallenge,
} from '../../services/badges.service';
import {
  claimQueue,
  levelProgress,
  markClaimed,
  monthProgress,
  topLevel,
} from './badges-view';

const earned = (
  id: string,
  earnedAt: string,
  claimedAt: string | null = null,
) => ({
  id,
  earnedAt,
  claimedAt,
});

const grind = (value: number, earnedUpTo: number): Achievement => ({
  badgeId: 'grind',
  name: 'The Grind',
  measure: 'TRAININGS',
  isActive: true,
  value,
  current: null,
  imageUrl: null,
  levels: [
    [1, 'CHALK'],
    [10, 'ROPE'],
    [25, 'RUBBER'],
  ].map(([threshold, material], i) => ({
    level: i + 1,
    threshold: threshold as number,
    material: material as 'CHALK',
    earned:
      i < earnedUpTo
        ? earned(`g${i + 1}`, `2026-0${i + 1}-01T10:00:00Z`)
        : null,
    earnedByPercent: 10,
    imageUrl: null,
  })),
});

const january = (count: number, won = false): MonthlyChallenge => ({
  badgeId: 'jan',
  year: 2027,
  month: 1,
  endsAt: '2027-01-31T22:00:00.000Z',
  imageUrl: null,
  target: 7,
  baseline: 5,
  count,
  earned: won ? earned('m1', '2027-01-20T17:00:00Z') : null,
});

describe('badges view', () => {
  it('measures progress from the last level earned to the next', () => {
    expect(levelProgress(grind(16, 2))).toMatchObject({
      from: 10,
      value: 16,
      left: 9,
      percent: 40,
      next: { level: 3, threshold: 25 },
    });
    expect(levelProgress(grind(0, 0))).toMatchObject({
      from: 0,
      left: 1,
      percent: 0,
    });
    expect(levelProgress(grind(40, 3))).toBeNull();
    expect(topLevel(grind(16, 2))?.material).toBe('ROPE');
    expect(topLevel(grind(0, 0))).toBeNull();
  });

  it('counts trainings and whole days left in the month', () => {
    expect(monthProgress(january(3), new Date('2027-01-20T10:00:00Z'))).toEqual(
      { left: 4, daysLeft: 12, percent: 43, won: false },
    );
    expect(
      monthProgress(january(9, true), new Date('2027-01-31T21:00:00Z')),
    ).toEqual({ left: 0, daysLeft: 1, percent: 100, won: true });
  });

  it('queues the unclaimed badges oldest first, and marks claimed ones', () => {
    const overview: BadgesOverview = {
      launchDay: '2027-01-01',
      launched: true,
      toClaim: 3,
      month: january(9, true),
      months: [january(9, true)],
      achievements: [grind(16, 2)],
    };
    overview.achievements[0].levels[0].earned!.claimedAt =
      '2026-02-01T10:00:00Z';

    const queue = claimQueue(overview);
    expect(queue.map((q) => q.id)).toEqual(['g2', 'm1']);
    expect(queue[0]).toMatchObject({ kind: 'level', level: { level: 2 } });

    const after = markClaimed(overview, [
      { id: 'm1', claimedAt: '2027-01-21T08:00:00Z' },
    ]);
    expect(after.toClaim).toBe(2);
    expect(after.month?.earned?.claimedAt).toBe('2027-01-21T08:00:00Z');
    expect(claimQueue(after).map((q) => q.id)).toEqual(['g2']);
  });
});
