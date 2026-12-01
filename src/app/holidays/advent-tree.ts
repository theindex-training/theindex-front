/**
 * The Christmas tree beside the Advent calendar's doors: every opened door hangs an ornament on it
 * (a bauble, a kettlebell or a weight plate), and door 24 puts the star on top. Pure, so where each
 * door's ornament hangs is unit-tested; the drawing is `app-advent-tree`.
 */
export type OrnamentShape = 'bauble' | 'kettlebell' | 'plate';
export type OrnamentColor = 'red' | 'gold' | 'snow';

export interface Ornament {
  /** The door (1–24) that hung it. */
  day: number;
  x: number;
  y: number;
  shape: OrnamentShape;
  color: OrnamentColor;
}

/**
 * Where the ornaments hang on the 120 × 160 tree, by door: the first days' spread over the whole
 * tree, so it looks decorated from the start; door 24's (the star) isn't here.
 */
const SLOTS: readonly (readonly [number, number])[] = [
  [52, 112], // 1
  [62, 70],
  [84, 122],
  [58, 46],
  [36, 120],
  [74, 94],
  [46, 88],
  [66, 52],
  [94, 126],
  [28, 128],
  [52, 64],
  [70, 114],
  [42, 104],
  [80, 104],
  [62, 86],
  [58, 128],
  [54, 99],
  [86, 88],
  [72, 76],
  [44, 76],
  [64, 38],
  [76, 130],
  [40, 130], // 23
];

const SHAPES: readonly OrnamentShape[] = [
  'bauble',
  'kettlebell',
  'bauble',
  'plate',
];
const COLORS: readonly OrnamentColor[] = ['red', 'gold', 'snow'];

/** The ornaments of the opened doors (1–23), in the order of the doors. */
export function treeOrnaments(openedDoors: readonly number[]): Ornament[] {
  return [...new Set(openedDoors)]
    .filter((day) => day >= 1 && day <= SLOTS.length)
    .sort((a, b) => a - b)
    .map((day) => {
      const [x, y] = SLOTS[day - 1];
      return {
        day,
        x,
        y,
        shape: SHAPES[(day - 1) % SHAPES.length],
        color: COLORS[(day - 1) % COLORS.length],
      };
    });
}

/** Door 24, opened from Christmas Eve, puts the star on top. */
export function treeHasStar(openedDoors: readonly number[]): boolean {
  return openedDoors.includes(24);
}
