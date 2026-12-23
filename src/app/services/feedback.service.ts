import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '@environments/environment';
import { buildHttpParams } from '../utils/http-params.util';

/** What feedback is about (theindex-api `feedback/feedback-enums.ts`). */
export type FeedbackCategory =
  'DEFECT' | 'QUESTION' | 'FEATURE_REQUEST' | 'OTHER';

export type FeedbackStatus = 'NEW' | 'ADDRESSED' | 'DECLINED';

/** A feedback item as its sender gets it. */
export interface MyFeedback {
  id: string;
  category: FeedbackCategory;
  message: string;
  status: FeedbackStatus;
  /** What the admin answered; the sender gets it only while the item is closed. */
  reply: string | null;
  createdAt: string;
  closedAt: string | null;
}

export interface FeedbackAuthor {
  /** Null once the account was deleted. */
  accountId: string | null;
  name: string;
  role: string;
  profileType: 'trainee' | 'trainer' | null;
  profileId: string | null;
  photoUrl: string | null;
}

/** A feedback item as the admins get it. */
export interface FeedbackItem extends MyFeedback {
  author: FeedbackAuthor;
}

export interface FeedbackPage {
  total: number;
  limit: number;
  offset: number;
  rows: FeedbackItem[];
}

export interface CreateFeedbackPayload {
  category: FeedbackCategory;
  message: string;
}

/** `ADDRESSED` / `DECLINED` closes an item (with an optional reply), `NEW` opens it again. */
export interface UpdateFeedbackPayload {
  status: FeedbackStatus;
  reply?: string | null;
}

export interface FeedbackQuery {
  status?: FeedbackStatus;
  offset?: number;
  limit?: number;
}

/** Feedback to the admins (`/api/feedback`): every role sends it, admins read and close it. */
@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly baseUrl = `${environment.apiUrl}/feedback`;
  private readonly http = inject(HttpClient);

  create(payload: CreateFeedbackPayload): Observable<MyFeedback> {
    return this.http.post<MyFeedback>(this.baseUrl, payload);
  }

  /** The signed-in account's own, newest first. */
  mine(): Observable<MyFeedback[]> {
    return this.http.get<MyFeedback[]>(`${this.baseUrl}/mine`);
  }

  /** Everyone's, newest first, a page at a time (ADMIN). */
  list(query: FeedbackQuery): Observable<FeedbackPage> {
    const params = buildHttpParams({ ...query });
    return this.http.get<FeedbackPage>(this.baseUrl, { params });
  }

  getById(id: string): Observable<FeedbackItem> {
    return this.http.get<FeedbackItem>(`${this.baseUrl}/${id}`);
  }

  update(id: string, payload: UpdateFeedbackPayload): Observable<FeedbackItem> {
    return this.http.patch<FeedbackItem>(`${this.baseUrl}/${id}`, payload);
  }
}
