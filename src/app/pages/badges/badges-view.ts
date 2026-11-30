import {
  Achievement,
  AchievementLevel,
  AchievementMeasure,
  BadgeMaterial,
  BadgesOverview,
  MonthlyChallenge,
} from '../../services/badges.service';

/** How far an achievement is toward its next level (null once every level is earned). */
export interface LevelProgress {
  next: AchievementLevel;
  /** The count it starts from: the last earned level's threshold, else 0. */
  from: number;
  value: number;
  /** 0–100, from `from` to the next threshold. */
  percent: number;
  left: number;
}

/** A badge waiting to be claimed, as the reveal shows it, oldest first. */
export type ClaimItem =
  | {
      kind: 'month';
      id: string;
      earnedAt: string;
      challenge: MonthlyChallenge;
    }
  | {
      kind: 'level';
      id: string;
      earnedAt: string;
      achievement: Achievement;
      level: AchievementLevel;
    };

const MS_PER_DAY = 86_400_000;

/** The levels earned so far (highest last). */
export function earnedLevels(a: Achievement): AchievementLevel[] {
  return a.levels.filter((l) => l.earned);
}

/** The highest level earned, or null. */
export function topLevel(a: Achievement): AchievementLevel | null {
  const earned = earnedLevels(a);
  return earned.length ? earned[earned.length - 1] : null;
}

/** Progress toward the first level not earned yet. */
export function levelProgress(a: Achievement): LevelProgress | null {
  const next = a.levels.find((l) => !l.earned);
  if (!next) return null;
  const before = [...a.levels]
    .filter((l) => l.earned && l.threshold < next.threshold)
    .pop();
  const from = before?.threshold ?? 0;
  const span = Math.max(1, next.threshold - from);
  const done = Math.min(Math.max(a.value - from, 0), span);
  return {
    next,
    from,
    value: a.value,
    percent: Math.round((100 * done) / span),
    left: Math.max(0, next.threshold - a.value),
  };
}

/** How the month is going: trainings left to the target and whole days left in it. */
export function monthProgress(
  c: MonthlyChallenge,
  now: Date,
): { left: number; daysLeft: number; percent: number; won: boolean } {
  const left = Math.max(0, c.target - c.count);
  const daysLeft = Math.max(
    0,
    Math.ceil((new Date(c.endsAt).getTime() - now.getTime()) / MS_PER_DAY),
  );
  return {
    left,
    daysLeft,
    percent: Math.min(100, Math.round((100 * c.count) / Math.max(1, c.target))),
    won: !!c.earned,
  };
}

/** Everything earned and not claimed yet, oldest first (the order the reveal shows them). */
export function claimQueue(overview: BadgesOverview): ClaimItem[] {
  const items: ClaimItem[] = [];
  for (const challenge of overview.months) {
    if (challenge.earned && !challenge.earned.claimedAt) {
      items.push({
        kind: 'month',
        id: challenge.earned.id,
        earnedAt: challenge.earned.earnedAt,
        challenge,
      });
    }
  }
  for (const achievement of overview.achievements) {
    for (const level of achievement.levels) {
      if (level.earned && !level.earned.claimedAt) {
        items.push({
          kind: 'level',
          id: level.earned.id,
          earnedAt: level.earned.earnedAt,
          achievement,
          level,
        });
      }
    }
  }
  return items.sort(
    (a, b) =>
      new Date(a.earnedAt).getTime() - new Date(b.earnedAt).getTime() ||
      a.id.localeCompare(b.id),
  );
}

/** Marks badges as claimed in the overview the page shows (after the API said so). */
export function markClaimed(
  overview: BadgesOverview,
  claimed: { id: string; claimedAt: string | null }[],
): BadgesOverview {
  const at = new Map(claimed.map((c) => [c.id, c.claimedAt]));
  const fix = <
    T extends { earned: { id: string; claimedAt: string | null } | null },
  >(
    item: T,
  ): T =>
    item.earned && at.has(item.earned.id)
      ? {
          ...item,
          earned: {
            ...item.earned,
            claimedAt: at.get(item.earned.id) ?? new Date().toISOString(),
          },
        }
      : item;
  const months = overview.months.map(fix);
  const achievements = overview.achievements.map((a) => ({
    ...a,
    levels: a.levels.map(fix),
  }));
  return {
    ...overview,
    months,
    month: overview.month
      ? (months.find((m) => m.badgeId === overview.month!.badgeId) ?? null)
      : null,
    achievements,
    toClaim: Math.max(
      0,
      overview.toClaim - claimed.filter((c) => at.has(c.id)).length,
    ),
  };
}

/** Translation keys of what a measure counts (`badges.measures.*`). */
export function measureKey(measure: AchievementMeasure): string {
  return `badges.measures.${measure}`;
}

/** The materials in order, lowest first (for legends and colours). */
export const MATERIALS: BadgeMaterial[] = [
  'CHALK',
  'ROPE',
  'RUBBER',
  'IRON',
  'BRONZE',
  'SILVER',
  'GOLD',
  'DIAMOND',
];
