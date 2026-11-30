import { AdminAchievement, AdminMonth } from '../../../services/badges.service';
import {
  LevelRow,
  achievementPayload,
  imageProblem,
  levelProblems,
  levelRows,
  monthsInOrder,
  newLevel,
  previewTarget,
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
      targetFloor: 4,
      targetStep: 2,
      targetCeiling: 10,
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
});
