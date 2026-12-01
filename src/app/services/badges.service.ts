import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';

/** What an achievement counts (theindex-api `badges/badge-enums.ts`). */
export type AchievementMeasure =
  'TRAININGS' | 'WEEK_STREAK' | 'BOOKINGS_KEPT' | 'MONTHLY_WINS';

/** What a month's challenge asks for (theindex-api `badges/monthly-goals.ts`). */
export type MonthlyGoal =
  'TRAININGS' | 'BOOKINGS_KEPT' | 'BOOKED_SHARE' | 'STEADY_WEEKS';

/** An achievement level's material, lowest first. */
export type BadgeMaterial =
  | 'CHALK'
  | 'ROPE'
  | 'RUBBER'
  | 'IRON'
  | 'BRONZE'
  | 'SILVER'
  | 'GOLD'
  | 'DIAMOND';

/** A badge the trainee has: when it was earned, and when they opened it (null: still to claim). */
export interface EarnedBadge {
  id: string;
  earnedAt: string;
  claimedAt: string | null;
}

/** A month's challenge for the trainee: their target and how far they are. */
export interface MonthlyChallenge {
  badgeId: string;
  year: number;
  month: number;
  /** When the month ends (exclusive). */
  endsAt: string;
  goal: MonthlyGoal;
  /** Trainings, kept bookings, the fewest trainings (BOOKED_SHARE) or weeks. */
  target: number;
  /** Their usual month when the target was set (trainings or kept bookings); 0 for other goals. */
  baseline: number;
  /** What the goal counts so far: trainings, kept bookings (also BOOKED_SHARE) or weeks. */
  count: number;
  /** All trainings of the month, and those that kept a booking. */
  trainings: number;
  kept: number;
  /** BOOKED_SHARE: the share booked so far (null without trainings), and the one to reach. */
  share: number | null;
  percent: number | null;
  /** STEADY_WEEKS: trainings that make a week count, and the month's weeks. */
  weeklyTrainings: number | null;
  weeks: number | null;
  earned: EarnedBadge | null;
  /** The month's artwork; null: drawn by `app-badge-art`. */
  imageUrl: string | null;
}

export interface AchievementLevel {
  level: number;
  threshold: number;
  material: BadgeMaterial;
  earned: EarnedBadge | null;
  /** Share of active trainees who have it, 0–100. */
  earnedByPercent: number;
  /** The level's artwork, else the achievement's, else null. */
  imageUrl: string | null;
}

export interface Achievement {
  badgeId: string;
  name: string;
  measure: AchievementMeasure;
  isActive: boolean;
  /** The count the levels compare with (the longest run, for weeks in a row). */
  value: number;
  /** Weeks in a row only: the run still going. */
  current: number | null;
  imageUrl: string | null;
  levels: AchievementLevel[];
}

/** Where a month stands in a year's Grand Slam. */
export type GrandSlamMonthState =
  'WON' | 'CURRENT' | 'MISSED' | 'UPCOMING' | 'OFF';

/** A year's Grand Slam: every active monthly challenge of the year won. */
export interface GrandSlam {
  badgeId: string;
  year: number;
  name: string;
  status: 'WON' | 'ON_TRACK' | 'OUT_OF_REACH';
  /** Months won, and the months that count (the year's active challenges). */
  won: number;
  total: number;
  months: {
    month: number;
    state: GrandSlamMonthState;
    imageUrl: string | null;
  }[];
  earned: EarnedBadge | null;
  earnedByPercent: number;
  imageUrl: string | null;
}

/** A trainee's badges (theindex-api `GET /api/badges/me`, `/api/badges/trainees/:id`). */
export interface BadgesOverview {
  launchDay: string;
  launched: boolean;
  toClaim: number;
  month: MonthlyChallenge | null;
  /** Every month the trainee had a target for, newest first (this month included). */
  months: MonthlyChallenge[];
  achievements: Achievement[];
  /** This year's Grand Slam, then earlier years' that were won, newest first. */
  grandSlams: GrandSlam[];
}

export interface ClaimedBadge extends EarnedBadge {
  badgeId: string;
  level: number;
}

/** An achievement's level as the admin manages it. */
export interface AdminBadgeLevel {
  level: number;
  threshold: number;
  material: BadgeMaterial;
  imageUrl: string | null;
  earnedCount: number;
}

/** An achievement as the admin manages it (theindex-api `GET /api/badges`). */
export interface AdminAchievement {
  id: string;
  name: string;
  measure: AchievementMeasure;
  isActive: boolean;
  position: number;
  imageUrl: string | null;
  levels: AdminBadgeLevel[];
}

/** A month's challenge as the admin manages it. */
export interface AdminMonth {
  id: string;
  year: number;
  month: number;
  goal: MonthlyGoal;
  /** BOOKED_SHARE: the share to book; STEADY_WEEKS: trainings a week and weeks that may be missed. */
  targetPercent: number;
  weeklyTrainings: number;
  weeksOff: number;
  /** The month's weeks (Thursday in the month). */
  weeks: number;
  targetFloor: number;
  targetStep: number;
  targetCeiling: number;
  isActive: boolean;
  imageUrl: string | null;
  /** This month or earlier: its targets are set, so its rule is fixed. */
  started: boolean;
  targets: number;
  earnedCount: number;
}

/** A year's Grand Slam as the admin manages it. */
export interface AdminYear {
  id: string;
  year: number;
  name: string;
  isActive: boolean;
  imageUrl: string | null;
  /** The year's active months (all must be won). */
  months: number;
  earnedCount: number;
}

export interface BadgeCatalogue {
  achievements: AdminAchievement[];
  months: AdminMonth[];
  years: AdminYear[];
}

export interface AchievementPayload {
  name: string;
  measure?: AchievementMeasure;
  isActive: boolean;
  levels: { threshold: number; material: BadgeMaterial }[];
}

export interface MonthPayload {
  goal?: MonthlyGoal;
  targetPercent?: number;
  weeklyTrainings?: number;
  weeksOff?: number;
  targetFloor?: number;
  targetStep?: number;
  targetCeiling?: number;
  isActive?: boolean;
}

/** Badges: the trainee's own (read and claim), staff's view of a trainee's, the admin's catalogue. */
@Injectable({ providedIn: 'root' })
export class BadgesService {
  private readonly http = inject(HttpClient);
  readonly baseUrl = `${environment.apiUrl}/badges`;

  mine(): Observable<BadgesOverview> {
    return this.http.get<BadgesOverview>(`${this.baseUrl}/me`);
  }

  claim(id: string): Observable<ClaimedBadge> {
    return this.http.post<ClaimedBadge>(`${this.baseUrl}/me/${id}/claim`, {});
  }

  claimAll(): Observable<{ claimed: ClaimedBadge[] }> {
    return this.http.post<{ claimed: ClaimedBadge[] }>(
      `${this.baseUrl}/me/claim-all`,
      {},
    );
  }

  forTrainee(traineeId: string): Observable<BadgesOverview> {
    return this.http.get<BadgesOverview>(
      `${this.baseUrl}/trainees/${traineeId}`,
    );
  }

  // ---- the admin's ----

  catalogue(): Observable<BadgeCatalogue> {
    return this.http.get<BadgeCatalogue>(this.baseUrl);
  }

  createAchievement(payload: AchievementPayload): Observable<AdminAchievement> {
    return this.http.post<AdminAchievement>(
      `${this.baseUrl}/achievements`,
      payload,
    );
  }

  updateAchievement(
    id: string,
    payload: Omit<AchievementPayload, 'measure'>,
  ): Observable<AdminAchievement> {
    return this.http.patch<AdminAchievement>(
      `${this.baseUrl}/achievements/${id}`,
      payload,
    );
  }

  deleteAchievement(id: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(
      `${this.baseUrl}/achievements/${id}`,
    );
  }

  updateMonth(id: string, payload: MonthPayload): Observable<AdminMonth> {
    return this.http.patch<AdminMonth>(`${this.baseUrl}/months/${id}`, payload);
  }

  updateYear(
    id: string,
    payload: { name?: string; isActive?: boolean },
  ): Observable<AdminYear> {
    return this.http.patch<AdminYear>(`${this.baseUrl}/years/${id}`, payload);
  }

  /** Uploads a badge's artwork (`level` for an achievement's level); answers the badge. */
  setImage<T extends AdminAchievement | AdminMonth | AdminYear>(
    id: string,
    level: number | null,
    file: File,
  ): Observable<T> {
    const body = new FormData();
    body.append('file', file);
    return this.http.put<T>(this.imageUrl(id, level), body);
  }

  removeImage<T extends AdminAchievement | AdminMonth | AdminYear>(
    id: string,
    level: number | null,
  ): Observable<T> {
    return this.http.delete<T>(this.imageUrl(id, level));
  }

  private imageUrl(id: string, level: number | null): string {
    return level === null
      ? `${this.baseUrl}/${id}/image`
      : `${this.baseUrl}/${id}/levels/${level}/image`;
  }
}
