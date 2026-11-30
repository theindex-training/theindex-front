import {
  AchievementPayload,
  AdminAchievement,
  AdminMonth,
  BadgeMaterial,
} from '../../../services/badges.service';
import { MATERIALS } from '../badges-view';

/** The API's limits (theindex-api `badges/dto/badge-admin.dto.ts`). */
export const BADGE_NAME_MAX = 60;
export const BADGE_LEVELS_MAX = 12;
export const BADGE_THRESHOLD_MAX = 100_000;
export const TARGET_MAX = 62;
export const TARGET_STEP_MAX = 20;
/** Largest artwork upload (the API's MEDIA_MAX_UPLOAD_MB default). */
export const BADGE_IMAGE_MAX_BYTES = 15 * 1024 * 1024;
export const BADGE_IMAGE_TYPES = ['image/png', 'image/webp', 'image/jpeg'];

/** A level row of the achievement form; `level`, `imageUrl` and `earnedCount` once saved. */
export interface LevelRow {
  threshold: number | null;
  material: BadgeMaterial;
  level: number | null;
  imageUrl: string | null;
  earnedCount: number;
}

export type LevelProblem = 'required' | 'range' | 'order';

/** What is wrong with each row, or null: a whole number in range, above the row before. */
export function levelProblems(rows: LevelRow[]): (LevelProblem | null)[] {
  return rows.map((row, i) => {
    const t = row.threshold;
    if (t === null || Number.isNaN(t)) return 'required';
    if (!Number.isInteger(t) || t < 1 || t > BADGE_THRESHOLD_MAX) {
      return 'range';
    }
    const before = rows[i - 1]?.threshold;
    if (i > 0 && typeof before === 'number' && t <= before) return 'order';
    return null;
  });
}

/** A new level after the rows: the next material, twice the last threshold (or 1). */
export function newLevel(rows: LevelRow[]): LevelRow {
  const last = rows[rows.length - 1];
  const index = last ? MATERIALS.indexOf(last.material) : -1;
  return {
    threshold: last?.threshold ? last.threshold * 2 : 1,
    material: MATERIALS[Math.min(index + 1, MATERIALS.length - 1)],
    level: null,
    imageUrl: null,
    earnedCount: 0,
  };
}

/** The rows of a saved achievement. */
export function levelRows(a: AdminAchievement): LevelRow[] {
  return a.levels.map((l) => ({
    threshold: l.threshold,
    material: l.material,
    level: l.level,
    imageUrl: l.imageUrl,
    earnedCount: l.earnedCount,
  }));
}

/** What Save sends: the trimmed name, whether it runs, the levels in order. */
export function achievementPayload(
  name: string,
  isActive: boolean,
  rows: LevelRow[],
): AchievementPayload {
  return {
    name: name.trim(),
    isActive,
    levels: rows.map((r) => ({
      threshold: Number(r.threshold),
      material: r.material,
    })),
  };
}

/**
 * A month's target for a trainee whose usual month had `usual` trainings, by the API's rule
 * (`monthly-target.ts`): usual + step, between floor and ceiling. For the month form's preview.
 */
export function previewTarget(
  usual: number,
  rule: { floor: number; step: number; ceiling: number },
): number {
  return Math.max(
    1,
    Math.min(rule.ceiling, Math.max(rule.floor, usual + rule.step)),
  );
}

/** The usual months the preview shows: new, 1, 2, 3 and 5 trainings a week. */
export const PREVIEW_USUAL = [0, 4, 8, 12, 20];

/** Why a picked artwork file can't be sent, or null. */
export function imageProblem(file: File): 'type' | 'size' | null {
  if (!BADGE_IMAGE_TYPES.includes(file.type)) return 'type';
  if (file.size > BADGE_IMAGE_MAX_BYTES) return 'size';
  return null;
}

/**
 * The months as the Months tab lists them: this month first (the latest one started), then the
 * coming months in order (what the admin prepares next), then the past ones, newest first.
 */
export function monthsInOrder(months: AdminMonth[]): AdminMonth[] {
  const key = (m: AdminMonth) => m.year * 12 + m.month;
  const started = months
    .filter((m) => m.started)
    .sort((a, b) => key(b) - key(a));
  const coming = months
    .filter((m) => !m.started)
    .sort((a, b) => key(a) - key(b));
  return [...started.slice(0, 1), ...coming, ...started.slice(1)];
}
