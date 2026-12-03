import {
  AchievementPayload,
  AdminAchievement,
  AdminMonth,
  BadgeMaterial,
  MonthPayload,
  MonthlyGoal,
  SpecialAward,
  SpecialBadgePayload,
} from '../../../services/badges.service';
import { TraineeProfile } from '../../../services/trainees.service';
import { MATERIALS } from '../badges-view';

/** The API's limits (theindex-api `badges/dto/badge-admin.dto.ts`). */
export const BADGE_NAME_MAX = 60;
export const BADGE_LEVELS_MAX = 12;
export const BADGE_THRESHOLD_MAX = 100_000;
export const TARGET_MAX = 62;
export const TARGET_STEP_MAX = 20;
export const TARGET_PERCENT_MAX = 100;
export const WEEKLY_TRAININGS_MAX = 7;
export const WEEKS_OFF_MAX = 4;
/** The goals in the order the month form offers them. */
export const MONTHLY_GOALS: MonthlyGoal[] = [
  'TRAININGS',
  'BOOKINGS_KEPT',
  'BOOKED_SHARE',
  'STEADY_WEEKS',
];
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

/** The numbers of a month's rule, as the form holds them (null: empty or not a number). */
export type RuleField =
  | 'targetFloor'
  | 'targetStep'
  | 'targetCeiling'
  | 'targetPercent'
  | 'weeklyTrainings'
  | 'weeksOff';
export type RuleValues = Record<RuleField, number | null>;

/** A rule field as a goal uses it: its label key (`badges.admin.fields.<label>`) and range. */
export interface RuleFieldSpec {
  field: RuleField;
  label: string;
  min: number;
  max: number;
}

/** The fields a goal's rule uses, in the form's order (the API's `goalRule`). */
export function goalFields(goal: MonthlyGoal): RuleFieldSpec[] {
  switch (goal) {
    case 'BOOKED_SHARE':
      return [
        {
          field: 'targetPercent',
          label: 'targetPercent',
          min: 1,
          max: TARGET_PERCENT_MAX,
        },
        {
          field: 'targetFloor',
          label: 'minTrainings',
          min: 1,
          max: TARGET_MAX,
        },
      ];
    case 'STEADY_WEEKS':
      return [
        {
          field: 'weeklyTrainings',
          label: 'weeklyTrainings',
          min: 1,
          max: WEEKLY_TRAININGS_MAX,
        },
        { field: 'weeksOff', label: 'weeksOff', min: 0, max: WEEKS_OFF_MAX },
      ];
    default:
      return [
        { field: 'targetFloor', label: 'targetFloor', min: 1, max: TARGET_MAX },
        {
          field: 'targetStep',
          label: 'targetStep',
          min: 0,
          max: TARGET_STEP_MAX,
        },
        {
          field: 'targetCeiling',
          label: 'targetCeiling',
          min: 1,
          max: TARGET_MAX,
        },
      ];
  }
}

/** A personal goal: each trainee's target comes from their usual month. */
export function personalGoal(goal: MonthlyGoal): boolean {
  return goal === 'TRAININGS' || goal === 'BOOKINGS_KEPT';
}

/** Why a field of the rule is wrong, or null: a whole number in range, the ceiling not below the floor. */
export function ruleProblem(
  spec: RuleFieldSpec,
  rule: RuleValues,
): 'range' | 'order' | null {
  const value = rule[spec.field];
  if (
    value === null ||
    !Number.isInteger(value) ||
    value < spec.min ||
    value > spec.max
  ) {
    return 'range';
  }
  if (
    spec.field === 'targetCeiling' &&
    rule.targetFloor !== null &&
    value < rule.targetFloor
  ) {
    return 'order';
  }
  return null;
}

/** Whether every field the goal uses is right. */
export function ruleValid(goal: MonthlyGoal, rule: RuleValues): boolean {
  return goalFields(goal).every((spec) => !ruleProblem(spec, rule));
}

/** What Save sends before the month starts: the goal, the fields it uses and whether it runs. */
export function monthPayload(
  goal: MonthlyGoal,
  rule: RuleValues,
  isActive: boolean,
): MonthPayload {
  const payload: MonthPayload = { goal, isActive };
  for (const { field } of goalFields(goal)) payload[field] = rule[field]!;
  return payload;
}

/** A Steady weeks month's target: its weeks less those that may be missed, at least 1. */
export function steadyTarget(weeks: number, weeksOff: number): number {
  return Math.max(1, weeks - weeksOff);
}

// ---- special badges ----

/** A special badge's description and an award's note (theindex-api DTO limits). */
export const SPECIAL_DESCRIPTION_MAX = 1000;
export const AWARD_NOTE_MAX = 300;

/** The text the API keeps: Windows line breaks as `\n`, trimmed (line breaks inside kept). */
export function cleanText(value: string): string {
  return value.replace(/\r\n?/g, '\n').trim();
}

/** What is wrong with a special badge's form: each field's problem, or none. */
export function specialProblems(
  name: string,
  description: string,
): { name: boolean; description: boolean } {
  const n = name.trim();
  const d = cleanText(description);
  return {
    name: !n || n.length > BADGE_NAME_MAX,
    description: !d || d.length > SPECIAL_DESCRIPTION_MAX,
  };
}

export function specialPayload(
  name: string,
  description: string,
  isActive: boolean,
): SpecialBadgePayload {
  return { name: name.trim(), description: cleanText(description), isActive };
}

/** The award's body: the trainee and the note, an empty note sent as null. */
export function awardPayload(
  traineeId: string,
  note: string,
): { traineeId: string; note: string | null } {
  return { traineeId, note: cleanText(note) || null };
}

/** A trainee the admin can pick, and whether they already have the badge. */
export interface AwardCandidate {
  trainee: TraineeProfile;
  /** They already have it (awarded once per trainee). */
  has: boolean;
}

/**
 * The active trainees matching the search (name or nickname, ignoring case), by name, each marked
 * when they already have the badge.
 */
export function awardCandidates(
  trainees: TraineeProfile[],
  awards: SpecialAward[],
  term: string,
): AwardCandidate[] {
  const query = term.trim().toLocaleLowerCase();
  const has = new Set(awards.map((a) => a.trainee.id));
  return trainees
    .filter((t) => t.isActive)
    .filter(
      (t) =>
        !query ||
        t.name.toLocaleLowerCase().includes(query) ||
        (t.nickname ?? '').toLocaleLowerCase().includes(query),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((trainee) => ({ trainee, has: has.has(trainee.id) }));
}
