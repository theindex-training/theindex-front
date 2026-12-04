import { specialBadge } from '../../../testing/badges';
import { BadgesOverview } from '../../services/badges.service';
import { claimQueue, markClaimed, withSpecial } from './badges-view';

const overview = (special = [specialBadge()]): BadgesOverview => ({
  launchDay: '2027-01-01',
  launched: true,
  toClaim: special.filter((s) => !s.claimedAt).length,
  month: null,
  months: [],
  grandSlams: [],
  achievements: [
    {
      badgeId: 'grind',
      name: 'The Grind',
      measure: 'TRAININGS',
      isActive: true,
      value: 1,
      current: null,
      imageUrl: null,
      levels: [
        {
          level: 1,
          threshold: 1,
          material: 'CHALK',
          earned: {
            id: 'g1',
            earnedAt: '2027-01-02T17:00:00Z',
            claimedAt: null,
          },
          earnedByPercent: 80,
          imageUrl: null,
        },
      ],
    },
  ],
  special,
});

describe('badges view: special badges', () => {
  it('queues an unclaimed special badge with the others, oldest first; a claimed one not', () => {
    const queue = claimQueue(
      overview([
        specialBadge(),
        specialBadge({ id: 'award-0', claimedAt: '2027-01-05T10:00:00Z' }),
      ]),
    );
    expect(queue.map((q) => [q.kind, q.id])).toEqual([
      ['level', 'g1'],
      ['special', 'award-1'],
    ]);
  });

  it('marks a claimed special badge, which then leaves the queue', () => {
    const after = markClaimed(overview(), [
      { id: 'award-1', claimedAt: '2027-01-20T10:00:00Z' },
    ]);
    expect(after.special![0].claimedAt).toBe('2027-01-20T10:00:00Z');
    expect(claimQueue(after).map((q) => q.id)).toEqual(['g1']);
  });

  it('takes the shared badge as the API answered it', () => {
    const shared = specialBadge({
      claimedAt: '2027-01-20T10:00:00Z',
      sharedAt: '2027-01-20T10:01:00Z',
    });
    const after = withSpecial(overview(), shared);
    expect(after.special).toEqual([shared]);
  });

  it('works with an API that sends no special badges', () => {
    const older: BadgesOverview = { ...overview() };
    delete older.special;
    expect(claimQueue(older).map((q) => q.id)).toEqual(['g1']);
  });
});
