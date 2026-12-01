import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@environments/environment';
import { buildHttpParams } from '../utils/http-params.util';
import {
  AchievementMeasure,
  BadgeMaterial,
  MonthlyGoal,
} from './badges.service';
import { BenchmarkKind, BenchmarkScoreType, Score } from './benchmarks.service';

export type FeedTab = 'everyone' | 'mine';
export type FeedPostType = 'TRAINING' | 'JOINED' | 'BADGES' | 'RECORD';
export type FeedSettingKey = 'trainings' | 'badges' | 'records' | 'joined';

/** Someone in the feed: their name (never a nickname) and photo. */
export interface FeedMember {
  /** Their member account; null for a coach without one. */
  accountId: string | null;
  name: string;
  photoUrl: string | null;
  profileType: 'TRAINEE' | 'TRAINER';
}

export interface FeedTraining {
  gym: { id: string; name: string };
  startsAt: string;
  endsAt: string;
  workoutTitle: string | null;
  coach: FeedMember;
  /** Attendees who share their trainings, plus the viewer when they trained in it. */
  participants: FeedMember[];
  /** Everyone else who trained in it, counted only. */
  othersCount: number;
  includesMe: boolean;
}

export interface FeedBadge {
  traineeBadgeId: string;
  badgeId: string;
  kind: 'MONTHLY' | 'ACHIEVEMENT' | 'YEARLY';
  name: string | null;
  year: number | null;
  month: number | null;
  goal: MonthlyGoal | null;
  measure: AchievementMeasure | null;
  level: number;
  material: BadgeMaterial | null;
  threshold: number | null;
  imageUrl: string | null;
}

export interface FeedRecord {
  resultId: string;
  benchmark: {
    id: string;
    kind: BenchmarkKind;
    name: string;
    scoreType: BenchmarkScoreType;
    timeCapSeconds: number | null;
  };
  performedOn: string;
  scaled: boolean;
  score: Score;
  note: string | null;
  /** It beat every result of theirs logged before it (false once an edit undid that). */
  personalBest: boolean;
  /** Their best before it; null for their first. */
  previousBest: Score | null;
}

/** A post of the feed, as theindex-api `GET /api/feed` gives it. */
export interface FeedPost {
  id: string;
  /** For `newCount`: the feed's place at this post. */
  cursor: string;
  type: FeedPostType;
  postedAt: string;
  actor: FeedMember | null;
  /** Taken off the feed by its actor, or the viewer took themselves off the class's card. */
  hidden: boolean;
  training: FeedTraining | null;
  badges: FeedBadge[] | null;
  record: FeedRecord | null;
  can: { hide: boolean; show: boolean; remove: boolean };
}

export interface FeedPage {
  posts: FeedPost[];
  nextCursor: string | null;
}

/** What a member shares with the others (opt-in: all off until they choose). */
export interface FeedSettings {
  /** Only members (a trainee or trainer profile) take part; others only read. */
  member: boolean;
  /** The switches that apply (trainers: records and joined). */
  applicable: FeedSettingKey[];
  trainings: boolean;
  badges: boolean;
  records: boolean;
  joined: boolean;
  /** When they last answered the invitation; null: not yet. */
  decidedAt: string | null;
}

export type FeedSettingsChange = Partial<Record<FeedSettingKey, boolean>>;

/** The members' feed (theindex-api `feed`), always as the signed-in account sees it. */
@Injectable({ providedIn: 'root' })
export class FeedService {
  private readonly baseUrl = `${environment.apiUrl}/feed`;
  private readonly http = inject(HttpClient);

  list(
    tab: FeedTab = 'everyone',
    before?: string | null,
    limit?: number,
  ): Observable<FeedPage> {
    return this.http.get<FeedPage>(this.baseUrl, {
      params: buildHttpParams({
        tab: tab === 'everyone' ? undefined : tab,
        before,
        limit,
      }),
    });
  }

  /** Posts newer than the one at `after` (its `cursor`). */
  newCount(after: string): Observable<{ count: number }> {
    return this.http.get<{ count: number }>(`${this.baseUrl}/new-count`, {
      params: buildHttpParams({ after }),
    });
  }

  hide(id: string): Observable<FeedPost> {
    return this.http.post<FeedPost>(`${this.baseUrl}/posts/${id}/hide`, {});
  }

  show(id: string): Observable<FeedPost> {
    return this.http.post<FeedPost>(`${this.baseUrl}/posts/${id}/show`, {});
  }

  /** An admin removes a post for everyone. */
  remove(id: string): Observable<{ removed: true }> {
    return this.http.delete<{ removed: true }>(`${this.baseUrl}/posts/${id}`);
  }

  settings(): Observable<FeedSettings> {
    return this.http.get<FeedSettings>(`${this.baseUrl}/settings`);
  }

  /** Saves the switches sent; an empty change is "Not now". */
  updateSettings(change: FeedSettingsChange): Observable<FeedSettings> {
    return this.http.put<FeedSettings>(`${this.baseUrl}/settings`, change);
  }
}
