import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, Subject, tap } from 'rxjs';
import { environment } from '@environments/environment';
import { buildHttpParams } from '../utils/http-params.util';
import {
  AchievementMeasure,
  BadgeMaterial,
  MonthlyGoal,
} from './badges.service';
import { BenchmarkKind, BenchmarkScoreType, Score } from './benchmarks.service';

export type FeedTab = 'everyone' | 'friends' | 'mine';
export type FeedPostType = 'TRAINING' | 'JOINED' | 'BADGES' | 'RECORD';
export type FeedSettingKey = 'trainings' | 'badges' | 'records' | 'joined';

/** Who a member shares a kind of post with (theindex-api `FeedAudience`); opt-in: `NOBODY` first. */
export const FEED_AUDIENCES = ['NOBODY', 'FRIENDS', 'EVERYONE'] as const;
export type FeedAudience = (typeof FEED_AUDIENCES)[number];

/**
 * How the viewer stands with another member (theindex-api `FriendRelation`). A request the other
 * declined still reads `REQUEST_SENT`: nobody is told of a decline.
 */
export type FriendRelation =
  'SELF' | 'FRIENDS' | 'REQUEST_SENT' | 'REQUEST_RECEIVED' | 'BLOCKED' | 'NONE';

/** The reactions, in the picker's order (theindex-api `REACTION_TYPES`). */
export const REACTION_TYPES = [
  'LIKE',
  'LOVE',
  'FIRE',
  'STRONG',
  'CLAP',
  'HAHA',
  'SAD',
] as const;
export type ReactionType = (typeof REACTION_TYPES)[number];

/** A post's reactions: every type's count, the total, the three most given, the viewer's. */
export interface ReactionSummary {
  counts: Record<ReactionType, number>;
  total: number;
  top: ReactionType[];
  mine: ReactionType | null;
}

export interface FeedReaction {
  member: FeedMember;
  type: ReactionType;
  createdAt: string;
}

export interface FeedCommentPreview {
  id: string;
  author: FeedMember;
  body: string;
  createdAt: string;
}

/** A comment on a post's page (replies are one level deep). */
export interface FeedComment {
  id: string;
  parentId: string | null;
  /** Null once the comment is gone (deleted or removed). */
  author: FeedMember | null;
  body: string | null;
  createdAt: string;
  editedAt: string | null;
  deleted: boolean;
  removed: boolean;
  /** From a member the viewer has a block with: a placeholder, kept for its replies. */
  unavailable: boolean;
  /** Admins: reports waiting on it; null for everyone else. */
  reportCount: number | null;
  can: { edit: boolean; delete: boolean; remove: boolean; report: boolean };
  replies: FeedComment[];
}

/** A member's best of a benchmark, on their page. */
export interface MemberPersonalBest {
  benchmark: FeedRecord['benchmark'];
  scaled: boolean;
  score: Score;
  performedOn: string;
}

/** A member's page (theindex-api `GET /api/members/:accountId`). */
export interface MemberPage {
  member: FeedMember;
  isMe: boolean;
  memberSince: string;
  /** Who they share each kind with (the switches that apply to them). */
  shares: Partial<Record<FeedSettingKey, FeedAudience>>;
  relation: FriendRelation;
  /** Since when the viewer and they are friends; null otherwise. */
  friendsSince: string | null;
  /** Null unless they share it with the viewer (everything on one's own page). */
  trainings: number | null;
  badges: number | null;
  personalBests: MemberPersonalBest[] | null;
}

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
  kind: 'MONTHLY' | 'ACHIEVEMENT' | 'YEARLY' | 'SPECIAL';
  name: string | null;
  /** A special badge's description (an admin's award); absent or null for the others. */
  description?: string | null;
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
  reactions: ReactionSummary;
  /** Comments on the post's page. */
  commentCount: number;
  latestComment: FeedCommentPreview | null;
  /** Admins: reports waiting on the post and its comments; null for everyone else. */
  reportCount: number | null;
  can: {
    hide: boolean;
    show: boolean;
    remove: boolean;
    react: boolean;
    comment: boolean;
    report: boolean;
  };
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
  trainings: FeedAudience;
  badges: FeedAudience;
  records: FeedAudience;
  joined: FeedAudience;
  /** When they last answered the invitation; null: not yet. */
  decidedAt: string | null;
}

export type FeedSettingsChange = Partial<Record<FeedSettingKey, FeedAudience>>;

/** The members' feed (theindex-api `feed`), always as the signed-in account sees it. */
@Injectable({ providedIn: 'root' })
export class FeedService {
  private readonly baseUrl = `${environment.apiUrl}/feed`;
  private readonly http = inject(HttpClient);
  private readonly saved = new Subject<FeedSettings>();

  /**
   * The settings as every save answers them, wherever they were saved (the sharing popup in the
   * shell, the settings page), so an open feed follows a choice made over it.
   */
  readonly settingsSaved: Observable<FeedSettings> = this.saved.asObservable();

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

  /** A member's posts as the viewer sees them (their page). */
  memberPosts(
    accountId: string,
    before?: string | null,
    limit?: number,
  ): Observable<FeedPage> {
    return this.http.get<FeedPage>(this.baseUrl, {
      params: buildHttpParams({ member: accountId, before, limit }),
    });
  }

  post(id: string): Observable<FeedPost> {
    return this.http.get<FeedPost>(`${this.baseUrl}/posts/${id}`);
  }

  react(id: string, type: ReactionType): Observable<ReactionSummary> {
    return this.http.put<ReactionSummary>(
      `${this.baseUrl}/posts/${id}/reaction`,
      { type },
    );
  }

  unreact(id: string): Observable<ReactionSummary> {
    return this.http.delete<ReactionSummary>(
      `${this.baseUrl}/posts/${id}/reaction`,
    );
  }

  reactions(id: string): Observable<FeedReaction[]> {
    return this.http.get<FeedReaction[]>(
      `${this.baseUrl}/posts/${id}/reactions`,
    );
  }

  comments(id: string): Observable<FeedComment[]> {
    return this.http.get<FeedComment[]>(`${this.baseUrl}/posts/${id}/comments`);
  }

  addComment(
    id: string,
    body: string,
    parentId?: string | null,
  ): Observable<FeedComment> {
    return this.http.post<FeedComment>(`${this.baseUrl}/posts/${id}/comments`, {
      body,
      ...(parentId ? { parentId } : {}),
    });
  }

  editComment(commentId: string, body: string): Observable<FeedComment> {
    return this.http.patch<FeedComment>(
      `${this.baseUrl}/comments/${commentId}`,
      { body },
    );
  }

  /** The author deletes their comment; an admin removes anyone's. */
  deleteComment(commentId: string): Observable<{ deleted: true }> {
    return this.http.delete<{ deleted: true }>(
      `${this.baseUrl}/comments/${commentId}`,
    );
  }

  reportPost(id: string): Observable<{ reported: true }> {
    return this.http.post<{ reported: true }>(
      `${this.baseUrl}/posts/${id}/report`,
      {},
    );
  }

  reportComment(commentId: string): Observable<{ reported: true }> {
    return this.http.post<{ reported: true }>(
      `${this.baseUrl}/comments/${commentId}/report`,
      {},
    );
  }

  /** An admin leaves a reported post (or one of its comments) as it is. */
  dismissReports(
    postId: string,
    commentId?: string | null,
  ): Observable<{ dismissed: true }> {
    return this.http.post<{ dismissed: true }>(
      `${this.baseUrl}/reports/dismiss`,
      { postId, ...(commentId ? { commentId } : {}) },
    );
  }

  member(accountId: string): Observable<MemberPage> {
    return this.http.get<MemberPage>(
      `${environment.apiUrl}/members/${accountId}`,
    );
  }

  /** Posts of a tab newer than the one at `after` (its `cursor`). */
  newCount(
    after: string,
    tab: 'everyone' | 'friends' = 'everyone',
  ): Observable<{ count: number }> {
    return this.http.get<{ count: number }>(`${this.baseUrl}/new-count`, {
      params: buildHttpParams({
        after,
        tab: tab === 'everyone' ? undefined : tab,
      }),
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
    return this.http
      .put<FeedSettings>(`${this.baseUrl}/settings`, change)
      .pipe(tap((settings) => this.saved.next(settings)));
  }
}
