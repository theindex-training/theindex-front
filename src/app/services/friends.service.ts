import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@environments/environment';
import { buildHttpParams } from '../utils/http-params.util';
import { FeedMember, FriendRelation } from './feed.service';

export interface Friend {
  member: FeedMember;
  since: string;
}

export interface FriendRequest {
  member: FeedMember;
  createdAt: string;
}

/** The viewer's friends and the requests waiting either way (theindex-api `GET /api/friends`). */
export interface FriendsOverview {
  /** By name. */
  friends: Friend[];
  /** Waiting for the viewer's answer, newest first. */
  incoming: FriendRequest[];
  /** The viewer's requests that show as sent, newest first. */
  outgoing: FriendRequest[];
}

export interface DirectoryRow {
  member: FeedMember;
  relation: FriendRelation;
}

/** A page of the members who share, by name. */
export interface DirectoryPage {
  total: number;
  offset: number;
  limit: number;
  rows: DirectoryRow[];
}

/** Someone the viewer trained with: "You trained together N times". */
export interface FriendSuggestion {
  member: FeedMember;
  trainedTogether: number;
}

export interface BlockedMember {
  member: FeedMember;
  blockedAt: string;
}

/** The answer of every change: how the viewer now stands with the member. */
export interface RelationChange {
  relation: FriendRelation;
}

/** Friends in the feed (theindex-api `/api/friends`), always the signed-in member's own. */
@Injectable({ providedIn: 'root' })
export class FriendsService {
  private readonly baseUrl = `${environment.apiUrl}/friends`;
  private readonly http = inject(HttpClient);

  overview(): Observable<FriendsOverview> {
    return this.http.get<FriendsOverview>(this.baseUrl);
  }

  /** How many requests wait for an answer (0 for someone who isn't a member). */
  incomingCount(): Observable<{ incoming: number }> {
    return this.http.get<{ incoming: number }>(
      `${this.baseUrl}/requests/count`,
    );
  }

  directory(
    q?: string | null,
    offset?: number,
    limit?: number,
  ): Observable<DirectoryPage> {
    return this.http.get<DirectoryPage>(`${this.baseUrl}/directory`, {
      params: buildHttpParams({ q: q?.trim() || undefined, offset, limit }),
    });
  }

  suggestions(): Observable<FriendSuggestion[]> {
    return this.http.get<FriendSuggestion[]>(`${this.baseUrl}/suggestions`);
  }

  dismissSuggestion(accountId: string): Observable<{ dismissed: true }> {
    return this.http.post<{ dismissed: true }>(
      `${this.baseUrl}/suggestions/${accountId}/dismiss`,
      {},
    );
  }

  /** Asks a member to be friends (`FRIENDS` at once when they had asked first). */
  request(accountId: string): Observable<RelationChange> {
    return this.http.post<RelationChange>(`${this.baseUrl}/requests`, {
      accountId,
    });
  }

  withdraw(accountId: string): Observable<RelationChange> {
    return this.http.delete<RelationChange>(
      `${this.baseUrl}/requests/${accountId}`,
    );
  }

  accept(accountId: string): Observable<RelationChange> {
    return this.http.post<RelationChange>(
      `${this.baseUrl}/requests/${accountId}/accept`,
      {},
    );
  }

  decline(accountId: string): Observable<RelationChange> {
    return this.http.post<RelationChange>(
      `${this.baseUrl}/requests/${accountId}/decline`,
      {},
    );
  }

  unfriend(accountId: string): Observable<RelationChange> {
    return this.http.delete<RelationChange>(`${this.baseUrl}/${accountId}`);
  }

  blocks(): Observable<BlockedMember[]> {
    return this.http.get<BlockedMember[]>(`${this.baseUrl}/blocks`);
  }

  block(accountId: string): Observable<RelationChange> {
    return this.http.put<RelationChange>(
      `${this.baseUrl}/blocks/${accountId}`,
      {},
    );
  }

  unblock(accountId: string): Observable<RelationChange> {
    return this.http.delete<RelationChange>(
      `${this.baseUrl}/blocks/${accountId}`,
    );
  }
}
