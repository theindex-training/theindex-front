import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';

/** What an achievement counts (theindex-api `badges/badge-enums.ts`). */
export type AchievementMeasure =
  'TRAININGS' | 'WEEK_STREAK' | 'BOOKINGS_KEPT' | 'MONTHLY_WINS';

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
  target: number;
  /** Their usual trainings a month when the target was set. */
  baseline: number;
  count: number;
  earned: EarnedBadge | null;
}

export interface AchievementLevel {
  level: number;
  threshold: number;
  material: BadgeMaterial;
  earned: EarnedBadge | null;
  /** Share of active trainees who have it, 0–100. */
  earnedByPercent: number;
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
  levels: AchievementLevel[];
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
}

export interface ClaimedBadge extends EarnedBadge {
  badgeId: string;
  level: number;
}

/** Badges: the trainee's own (read and claim), and staff's view of a trainee's. */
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
}
