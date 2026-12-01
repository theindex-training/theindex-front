import { treeHasStar, treeOrnaments } from './advent-tree';

describe('the Advent tree', () => {
  it('hangs one ornament per opened door, in the order of the doors', () => {
    const ornaments = treeOrnaments([5, 1, 5, 3]);
    expect(ornaments.map((ornament) => ornament.day)).toEqual([1, 3, 5]);
    expect(ornaments[0]).toEqual({
      day: 1,
      x: 52,
      y: 112,
      shape: 'bauble',
      color: 'red',
    });
    expect(ornaments[1]).toMatchObject({ shape: 'bauble', color: 'snow' });
  });

  it('has a place on the tree for each of doors 1–23, none of them the same', () => {
    const all = treeOrnaments(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(all).toHaveLength(23);
    expect(new Set(all.map((o) => `${o.x},${o.y}`)).size).toBe(23);
    expect(new Set(all.map((o) => o.shape))).toEqual(
      new Set(['bauble', 'kettlebell', 'plate']),
    );
  });

  it('puts the star on top once door 24 is open', () => {
    expect(treeHasStar([1, 2, 23])).toBe(false);
    expect(treeHasStar([24])).toBe(true);
  });
});
