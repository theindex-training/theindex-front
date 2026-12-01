import { AdminAchievement, AdminMonth } from '../../../services/badges.service';
import {
  LevelRow,
  RuleValues,
  achievementPayload,
  goalFields,
  imageProblem,
  levelProblems,
  levelRows,
  monthsInOrder,
  newLevel,
  monthPayload,
  previewTarget,
  ruleProblem,
  ruleValid,
  steadyTarget,
} from './badge-admin';

const row = (
  threshold: number | null,
  material: LevelRow['material'] = 'CHALK',
): LevelRow => ({
  threshold,
  material,
  level: null,
  imageUrl: null,
  earnedCount: 0,
});

describe('badge admin model', () => {
  it('needs whole thresholds in range, each above the one before', () => {
    expect(
      levelProblems([
        row(1),
        row(10),
        row(10),
        row(null),
        row(2.5),
        row(0),
        row(100_001),
      ]),
    ).toEqual([null, null, 'order', 'required', 'range', 'range', 'range']);
  });

  it('adds a level with the next material and twice the last threshold', () => {
    expect(newLevel([])).toMatchObject({ threshold: 1, material: 'CHALK' });
    expect(newLevel([row(1), row(25, 'IRON')])).toMatchObject({
      threshold: 50,
      material: 'BRONZE',
    });
    expect(newLevel([row(500, 'DIAMOND')]).material).toBe('DIAMOND');
  });

  it('sends the trimmed name and the levels in order', () => {
    const saved: AdminAchievement = {
      id: 'a',
      name: 'The Grind',
      measure: 'TRAININGS',
      isActive: true,
      position: 1,
      imageUrl: null,
      levels: [
        {
          level: 1,
          threshold: 1,
          material: 'CHALK',
          imageUrl: null,
          earnedCount: 3,
        },
      ],
    };
    const rows = [...levelRows(saved), row(10, 'ROPE')];
    expect(rows[0]).toMatchObject({ level: 1, earnedCount: 3 });
    expect(achievementPayload('  Grind  ', false, rows)).toEqual({
      name: 'Grind',
      isActive: false,
      levels: [
        { threshold: 1, material: 'CHALK' },
        { threshold: 10, material: 'ROPE' },
      ],
    });
  });

  it("previews a month's targets by the API's rule", () => {
    const rule = { floor: 4, step: 2, ceiling: 10 };
    expect([0, 4, 8, 12, 20].map((u) => previewTarget(u, rule))).toEqual([
      4, 6, 10, 10, 10,
    ]);
  });

  it('accepts PNG, WebP and JPEG artwork up to 15 MB', () => {
    expect(
      imageProblem(new File(['x'], 'a.png', { type: 'image/png' })),
    ).toBeNull();
    expect(
      imageProblem(new File(['x'], 'a.svg', { type: 'image/svg+xml' })),
    ).toBe('type');
    const big = new File(['x'], 'a.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 16 * 1024 * 1024 });
    expect(imageProblem(big)).toBe('size');
  });

  it('lists this month first, then the coming months in order, then the past ones', () => {
    const m = (year: number, month: number, started: boolean): AdminMonth => ({
      id: `${year}-${month}`,
      year,
      month,
      goal: 'TRAININGS' as const,
      targetFloor: 4,
      targetStep: 2,
      targetCeiling: 10,
      targetPercent: 80,
      weeklyTrainings: 2,
      weeksOff: 1,
      weeks: 4,
      isActive: true,
      imageUrl: null,
      started,
      targets: 0,
      earnedCount: 0,
    });
    const ids = (list: AdminMonth[]) => monthsInOrder(list).map((x) => x.id);
    expect(
      ids([
        m(2027, 4, false),
        m(2027, 2, false),
        m(2027, 1, true),
        m(2027, 3, false),
        m(2026, 12, true),
      ]),
    ).toEqual(['2027-1', '2027-2', '2027-3', '2027-4', '2026-12']);
    // Before the launch nothing has started: January first.
    expect(ids([m(2027, 2, false), m(2027, 1, false)])).toEqual([
      '2027-1',
      '2027-2',
    ]);
  });

  describe("a month's goal", () => {
    const rule = (over: Partial<RuleValues> = {}): RuleValues => ({
      targetFloor: 4,
      targetStep: 2,
      targetCeiling: 10,
      targetPercent: 80,
      weeklyTrainings: 2,
      weeksOff: 1,
      ...over,
    });

    it('asks for the fields each goal uses, in their ranges', () => {
      expect(goalFields('TRAININGS').map((f) => f.field)).toEqual([
        'targetFloor',
        'targetStep',
        'targetCeiling',
      ]);
      expect(goalFields('BOOKINGS_KEPT').map((f) => f.field)).toEqual([
        'targetFloor',
        'targetStep',
        'targetCeiling',
      ]);
      expect(
        goalFields('BOOKED_SHARE').map((f) => [f.field, f.label, f.min, f.max]),
      ).toEqual([
        ['targetPercent', 'targetPercent', 1, 100],
        ['targetFloor', 'minTrainings', 1, 62],
      ]);
      expect(
        goalFields('STEADY_WEEKS').map((f) => [f.field, f.min, f.max]),
      ).toEqual([
        ['weeklyTrainings', 1, 7],
        ['weeksOff', 0, 4],
      ]);
    });

    it('checks only what the goal uses; the ceiling never below the floor', () => {
      const [floor, , ceiling] = goalFields('TRAININGS');
      expect(ruleProblem(ceiling, rule({ targetCeiling: 3 }))).toBe('order');
      expect(ruleProblem(floor, rule({ targetFloor: 0 }))).toBe('range');
      expect(ruleProblem(floor, rule({ targetFloor: 2.5 }))).toBe('range');
      // A steady-weeks month ignores a broken personal rule.
      const broken = rule({ targetCeiling: 1, targetFloor: null });
      expect(ruleValid('TRAININGS', broken)).toBe(false);
      expect(ruleValid('STEADY_WEEKS', broken)).toBe(true);
      expect(ruleValid('STEADY_WEEKS', rule({ weeksOff: 5 }))).toBe(false);
      expect(ruleValid('BOOKED_SHARE', rule({ targetPercent: 101 }))).toBe(
        false,
      );
    });

    it('sends the goal with only its own fields', () => {
      expect(monthPayload('STEADY_WEEKS', rule(), false)).toEqual({
        goal: 'STEADY_WEEKS',
        weeklyTrainings: 2,
        weeksOff: 1,
        isActive: false,
      });
      expect(monthPayload('BOOKED_SHARE', rule(), true)).toEqual({
        goal: 'BOOKED_SHARE',
        targetPercent: 80,
        targetFloor: 4,
        isActive: true,
      });
    });

    it("gives a steady-weeks month's target: its weeks less those off, at least 1", () => {
      expect(steadyTarget(5, 1)).toBe(4);
      expect(steadyTarget(4, 4)).toBe(1);
    });
  });
});
