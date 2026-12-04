import {
  Achievement,
  AchievementLevel,
  AchievementMeasure,
  BadgeMaterial,
  BadgesOverview,
  GrandSlam,
  MonthlyChallenge,
  SpecialBadge,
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
    }
  | {
      kind: 'year';
      id: string;
      earnedAt: string;
      grandSlam: GrandSlam;
    }
  | {
      kind: 'special';
      id: string;
      earnedAt: string;
      special: SpecialBadge;
    };

/** Translates a key with its parameters (`LanguageService.t`). */
export type Translate = (
  key: string,
  params?: Record<string, unknown>,
) => string;

/** A month's challenge in words: its target, how far the trainee is and what is left. */
export interface GoalTexts {
  target: string;
  count: string;
  /** What is left and the days left; null once won or over. */
  toGo: string | null;
  /** How the target was set (personal goals), else what the goal is about. */
  hint: string;
}

const MS_PER_DAY = 86_400_000;

/** The levels earned so far (highest last). */
export function earnedLevels(a: Achievement): AchievementLevel[] {
  return a.levels.filter((l) => l.earned);
}

/**
 * The levels the trainee's page lists: only the earned ones, highest first. The levels not earned
 * yet stay hidden; the next one shows beside the progress, so a goal appears once the one before
 * it is reached.
 */
export function earnedHighestFirst(a: Achievement): AchievementLevel[] {
  return earnedLevels(a).reverse();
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
  const daysLeft = Math.max(
    0,
    Math.ceil((new Date(c.endsAt).getTime() - now.getTime()) / MS_PER_DAY),
  );
  const ratio = (done: number, of: number) =>
    Math.min(1, Math.max(0, done) / Math.max(1, of));
  // Book ahead: enough trainings, and enough of them booked.
  const share =
    c.goal === 'BOOKED_SHARE'
      ? Math.min(
          ratio(c.trainings, c.target),
          ratio(c.share ?? 0, c.percent ?? 100),
        )
      : ratio(c.count, c.target);
  return {
    left:
      c.goal === 'BOOKED_SHARE'
        ? Math.max(0, c.target - c.trainings)
        : Math.max(0, c.target - c.count),
    daysLeft,
    percent: c.earned ? 100 : Math.round(100 * share),
    won: !!c.earned,
  };
}

/** A month's challenge in the reader's language (`badges.goals.<GOAL>.*`). */
export function goalTexts(
  c: MonthlyChallenge,
  t: Translate,
  now: Date,
): GoalTexts {
  const key = `badges.goals.${c.goal}`;
  const p = monthProgress(c, now);
  const params = {
    count: c.target,
    target: c.target,
    percent: c.percent ?? 0,
    weekly: c.weeklyTrainings ?? 0,
    weeks: c.weeks ?? 0,
  };
  const over = p.daysLeft === 0;
  const count = goalCount(c, t);
  const toGo =
    c.earned || over
      ? null
      : t(`${key}.toGo`, { count: p.left, days: p.daysLeft });
  const personal = c.goal === 'TRAININGS' || c.goal === 'BOOKINGS_KEPT';
  const hint = personal
    ? c.baseline > 0
      ? t(`${key}.hintUsual`, { count: c.baseline })
      : t('badges.month.hintNew')
    : t(`${key}.description`, params);
  return { target: t(`${key}.target`, params), count, toGo, hint };
}

/** How far a month's challenge got, in its goal's words: "5 of 8 trainings", "6 of 8 booked (75%)". */
export function goalCount(c: MonthlyChallenge, t: Translate): string {
  const key = `badges.goals.${c.goal}`;
  if (c.goal === 'BOOKED_SHARE') {
    return c.trainings
      ? t(`${key}.count`, {
          kept: c.kept,
          trainings: c.trainings,
          share: c.share ?? 0,
        })
      : t(`${key}.countNone`);
  }
  return t(`${key}.count`, { count: c.count, target: c.target });
}

/** The current month's name in a Grand Slam (the one that keeps it alive), or null. */
export function grandSlamCurrent(g: GrandSlam): number | null {
  return g.months.find((m) => m.state === 'CURRENT')?.month ?? null;
}

/** The first month a Grand Slam missed, or null. */
export function grandSlamMissed(g: GrandSlam): number | null {
  return g.months.find((m) => m.state === 'MISSED')?.month ?? null;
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
  for (const grandSlam of overview.grandSlams ?? []) {
    if (grandSlam.earned && !grandSlam.earned.claimedAt) {
      items.push({
        kind: 'year',
        id: grandSlam.earned.id,
        earnedAt: grandSlam.earned.earnedAt,
        grandSlam,
      });
    }
  }
  for (const special of overview.special ?? []) {
    if (!special.claimedAt) {
      items.push({
        kind: 'special',
        id: special.id,
        earnedAt: special.earnedAt,
        special,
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
    grandSlams: (overview.grandSlams ?? []).map(fix),
    special: (overview.special ?? []).map((sp) =>
      at.has(sp.id)
        ? { ...sp, claimedAt: at.get(sp.id) ?? new Date().toISOString() }
        : sp,
    ),
    toClaim: Math.max(
      0,
      overview.toClaim - claimed.filter((c) => at.has(c.id)).length,
    ),
  };
}

/** The overview with a special badge as the API answered it after sharing it. */
export function withSpecial(
  overview: BadgesOverview,
  changed: SpecialBadge,
): BadgesOverview {
  return {
    ...overview,
    special: (overview.special ?? []).map((sp) =>
      sp.id === changed.id ? changed : sp,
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
