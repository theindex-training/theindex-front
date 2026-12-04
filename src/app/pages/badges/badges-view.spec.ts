import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../i18n/language.service';
import {
  Achievement,
  BadgesOverview,
  GrandSlam,
  MonthlyChallenge,
} from '../../services/badges.service';
import {
  Translate,
  claimQueue,
  earnedHighestFirst,
  goalTexts,
  grandSlamCurrent,
  grandSlamMissed,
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
  goal: 'TRAININGS' as const,
  baseline: 5,
  count,
  trainings: count,
  kept: 0,
  share: null,
  percent: null,
  weeklyTrainings: null,
  weeks: null,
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

  it('lists only the earned levels, highest first', () => {
    expect(earnedHighestFirst(grind(16, 2)).map((l) => l.material)).toEqual([
      'ROPE',
      'CHALK',
    ]);
    expect(earnedHighestFirst(grind(0, 0))).toEqual([]);
    expect(earnedHighestFirst(grind(40, 3))).toHaveLength(3);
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
      grandSlams: [],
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

  describe('goals', () => {
    let t: Translate;
    beforeEach(() => {
      const language = TestBed.inject(LanguageService);
      t = (key, params) => language.t(key, params);
    });
    /** Wednesday 20 Jan 2027, 12:00 in Sofia: 12 days left, today included. */
    const now = new Date('2027-01-20T10:00:00Z');

    it('Booked and came: the personal target counted in kept bookings', () => {
      const c: MonthlyChallenge = {
        ...january(3),
        goal: 'BOOKINGS_KEPT',
        trainings: 5,
        kept: 3,
      };
      expect(goalTexts(c, t, now)).toEqual({
        target: 'Your target: book and come to 7 trainings',
        count: '3 of 7 booked trainings attended',
        toGo: '4 more to go, 12 days left',
        hint: 'Set from your usual month (5 booked trainings attended): a little more.',
      });
    });

    it('Book ahead: the share booked, decided when the month ends', () => {
      const c: MonthlyChallenge = {
        ...january(3),
        goal: 'BOOKED_SHARE',
        target: 4,
        baseline: 0,
        trainings: 4,
        kept: 3,
        share: 75,
        percent: 80,
      };
      expect(goalTexts(c, t, now)).toEqual({
        target:
          'Your target: book at least 80% of your trainings, with at least 4 trainings',
        count: '3 of 4 trainings booked (75%)',
        toGo: 'Decided when the month ends · 12 days left',
        hint: 'Book in the app before you come: trainings without a booking lower your share.',
      });
      // Enough trainings, but 75% of 80% booked: the bar shows the smaller part.
      expect(monthProgress(c, now)).toMatchObject({ left: 0, percent: 94 });
      expect(
        goalTexts({ ...c, trainings: 0, kept: 0, share: null }, t, now).count,
      ).toBe('No trainings yet this month');
    });

    it('Steady weeks: weeks out of the month with enough trainings', () => {
      const c: MonthlyChallenge = {
        ...january(1),
        goal: 'STEADY_WEEKS',
        target: 3,
        baseline: 0,
        weeklyTrainings: 2,
        weeks: 4,
      };
      expect(goalTexts(c, t, now)).toEqual({
        target: 'Your target: 3 weeks of 4 with at least 2 trainings',
        count: '1 of 3 weeks',
        toGo: '2 more weeks to go, 12 days left',
        hint: 'Train at least 2 times in most weeks of the month.',
      });
      expect(monthProgress(c, now).percent).toBe(33);
    });

    it('says nothing is left once the month is won', () => {
      expect(goalTexts(january(7, true), t, now).toGo).toBeNull();
    });
  });

  describe('Grand Slam', () => {
    const slam = (over: Partial<GrandSlam> = {}): GrandSlam => ({
      badgeId: 'gs',
      year: 2027,
      name: 'Grand Slam 2027',
      status: 'ON_TRACK',
      won: 2,
      total: 12,
      months: Array.from({ length: 12 }, (_, i) => ({
        month: i + 1,
        state: i < 2 ? 'WON' : i === 2 ? 'CURRENT' : 'UPCOMING',
        imageUrl: null,
      })),
      earned: null,
      earnedByPercent: 0,
      imageUrl: null,
      ...over,
    });

    it('names the month that keeps it alive, or the first one missed', () => {
      expect(grandSlamCurrent(slam())).toBe(3);
      expect(grandSlamMissed(slam())).toBeNull();
      const out = slam({
        status: 'OUT_OF_REACH',
        months: slam().months.map((m) =>
          m.month === 2 ? { ...m, state: 'MISSED' } : m,
        ),
      });
      expect(grandSlamMissed(out)).toBe(2);
    });

    it('queues a won Grand Slam with the rest, and marks it claimed', () => {
      const won = slam({
        status: 'WON',
        won: 12,
        earned: earned('y1', '2027-12-20T17:00:00Z'),
      });
      const overview: BadgesOverview = {
        launchDay: '2027-01-01',
        launched: true,
        toClaim: 2,
        month: null,
        months: [january(7, true)],
        achievements: [],
        grandSlams: [won],
      };
      const queue = claimQueue(overview);
      expect(queue.map((q) => [q.kind, q.id])).toEqual([
        ['month', 'm1'],
        ['year', 'y1'],
      ]);
      const after = markClaimed(overview, [
        { id: 'y1', claimedAt: '2027-12-21T08:00:00Z' },
      ]);
      expect(after.grandSlams[0].earned?.claimedAt).toBe(
        '2027-12-21T08:00:00Z',
      );
      expect(after.toClaim).toBe(1);
      expect(claimQueue(after).map((q) => q.id)).toEqual(['m1']);
    });
  });
});
