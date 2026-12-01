/**
 * The New Year's banitsa with fortunes (Jan 1 – 6, everyone's dashboard), as Bulgarians bake it
 * for the new year: everyone pulls a fortune (късмет), here one a day, CrossFit flavoured, and none
 * twice in a season. Pure, so the draw is unit-tested; the card is `app-banitsa`.
 */
export type Luck =
  | 'health'
  | 'strength'
  | 'love'
  | 'road'
  | 'money'
  | 'success'
  | 'friendship'
  | 'patience';

export interface Fortune {
  luck: Luck;
  /** Translation key of the fortune's text. */
  text: string;
}

/** The luck words, as on the slips of paper in a real banitsa. */
export const LUCK_LABELS: Record<Luck, string> = {
  health: 'holidays.banitsa.luck.health',
  strength: 'holidays.banitsa.luck.strength',
  love: 'holidays.banitsa.luck.love',
  road: 'holidays.banitsa.luck.road',
  money: 'holidays.banitsa.luck.money',
  success: 'holidays.banitsa.luck.success',
  friendship: 'holidays.banitsa.luck.friendship',
  patience: 'holidays.banitsa.luck.patience',
};

export const FORTUNES: readonly Fortune[] = [
  { luck: 'health', text: 'holidays.banitsa.fortunes.f1' },
  { luck: 'strength', text: 'holidays.banitsa.fortunes.f2' },
  { luck: 'love', text: 'holidays.banitsa.fortunes.f3' },
  { luck: 'road', text: 'holidays.banitsa.fortunes.f4' },
  { luck: 'money', text: 'holidays.banitsa.fortunes.f5' },
  { luck: 'success', text: 'holidays.banitsa.fortunes.f6' },
  { luck: 'friendship', text: 'holidays.banitsa.fortunes.f7' },
  { luck: 'patience', text: 'holidays.banitsa.fortunes.f8' },
  { luck: 'health', text: 'holidays.banitsa.fortunes.f9' },
  { luck: 'strength', text: 'holidays.banitsa.fortunes.f10' },
  { luck: 'success', text: 'holidays.banitsa.fortunes.f11' },
  { luck: 'road', text: 'holidays.banitsa.fortunes.f12' },
  { luck: 'money', text: 'holidays.banitsa.fortunes.f13' },
  { luck: 'love', text: 'holidays.banitsa.fortunes.f14' },
  { luck: 'health', text: 'holidays.banitsa.fortunes.f15' },
  { luck: 'strength', text: 'holidays.banitsa.fortunes.f16' },
  { luck: 'friendship', text: 'holidays.banitsa.fortunes.f17' },
  { luck: 'patience', text: 'holidays.banitsa.fortunes.f18' },
  { luck: 'success', text: 'holidays.banitsa.fortunes.f19' },
  { luck: 'road', text: 'holidays.banitsa.fortunes.f20' },
  { luck: 'money', text: 'holidays.banitsa.fortunes.f21' },
  { luck: 'health', text: 'holidays.banitsa.fortunes.f22' },
  { luck: 'love', text: 'holidays.banitsa.fortunes.f23' },
  { luck: 'strength', text: 'holidays.banitsa.fortunes.f24' },
];

/**
 * The next fortune (its number in FORTUNES): one not drawn yet this season, chosen by `random`
 * (0 ≤ random < 1); any, once all have been drawn.
 */
export function pickFortune(drawn: readonly number[], random: number): number {
  const left = FORTUNES.map((_, index) => index).filter(
    (index) => !drawn.includes(index),
  );
  const pool = left.length ? left : FORTUNES.map((_, index) => index);
  return pool[Math.min(pool.length - 1, Math.floor(random * pool.length))];
}
