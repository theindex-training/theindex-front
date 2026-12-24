import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { environment } from '@environments/environment';
import { Observable, tap } from 'rxjs';
import { buildHttpParams } from '../utils/http-params.util';

/** What a notification is about (theindex-api `notifications/notification-type.enum.ts`). */
export type NotificationType =
  | 'ATTENDANCE_REGISTERED'
  | 'SUBSCRIPTION_SOLD'
  | 'SUBSCRIPTION_ENDING'
  | 'SUBSCRIPTION_LAST_DAY'
  | 'SUBSCRIPTION_ENDED'
  | 'SETTLEMENT_READY'
  | 'ACCOUNT_WAITING'
  | 'BADGE_EARNED'
  | 'BADGES_EARNED'
  | 'BADGE_AWARDED'
  | 'MONTHLY_CHALLENGE_STARTED'
  | 'MONTHLY_CHALLENGE_LAST_WEEK'
  | 'FEED_REACTIONS'
  | 'FEED_COMMENTS'
  | 'FEED_REPORTED'
  | 'FRIEND_REQUEST'
  | 'FRIEND_ACCEPTED'
  | 'FEEDBACK_SUBMITTED'
  | 'FEEDBACK_CLOSED';

/**
 * One notification of the signed-in account (theindex-api `GET /api/notifications`). `params`
 * depends on `type` (see `notification-view.ts`); `subjectId` is what it is about (an attendance,
 * a subscription, a settlement report, an account).
 */
export interface AppNotification {
  id: string;
  /** A type this app doesn't know yet (a newer API) still shows, as a plain notification. */
  type: NotificationType;
  subjectId: string;
  params: Record<string, unknown>;
  createdAt: string;
  readAt: string | null;
}

/** A page of notifications, newest first; `total` counts them all, `unread` the unread ones. */
export interface NotificationPage {
  total: number;
  unread: number;
  limit: number;
  offset: number;
  rows: AppNotification[];
}

/** How often the shell asks for the unread count while the tab is visible. */
export const POLL_INTERVAL_MS = 60_000;
/** Coming back to the tab asks again unless it asked this recently. */
const RETURN_THROTTLE_MS = 5_000;

/**
 * The signed-in account's notifications (theindex-api `/api/notifications`, every role), plus the
 * unread count the bell shows (`unread`), which every answer here updates. The shell keeps it
 * fresh with `startPolling()`.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly baseUrl = `${environment.apiUrl}/notifications`;
  private readonly http = inject(HttpClient);

  private readonly unreadCount = signal(0);
  /** How many of the account's notifications are unread, as last heard from the API. */
  readonly unread = this.unreadCount.asReadonly();

  /**
   * What was read here since the lists were loaded: the ones opened, and everything up to the
   * newest one any list has shown when "Mark all as read" was used. Every list asks `isUnread`, so
   * the panel and the page agree whichever of them did it.
   */
  private readonly readHere = signal<{
    ids: ReadonlySet<string>;
    allUpTo: number | null;
  }>({ ids: new Set(), allUpTo: null });
  /** The newest `createdAt` any list answer has had (what "Mark all as read" covers on screen). */
  private newestSeen: number | null = null;

  list(offset = 0, limit = 20): Observable<NotificationPage> {
    return this.http
      .get<NotificationPage>(this.baseUrl, {
        params: buildHttpParams({ offset, limit }),
      })
      .pipe(
        tap((page) => {
          this.unreadCount.set(page.unread);
          for (const row of page.rows) {
            const at = Date.parse(row.createdAt);
            if (this.newestSeen === null || at > this.newestSeen) {
              this.newestSeen = at;
            }
          }
        }),
      );
  }

  /** Whether a listed notification is unread, counting what was read here since it was loaded. */
  isUnread(notification: AppNotification): boolean {
    if (notification.readAt) return false;
    const { ids, allUpTo } = this.readHere();
    if (ids.has(notification.id)) return false;
    return allUpTo === null || Date.parse(notification.createdAt) > allUpTo;
  }

  getUnreadCount(): Observable<{ unread: number }> {
    return this.http
      .get<{ unread: number }>(`${this.baseUrl}/unread-count`)
      .pipe(tap(({ unread }) => this.unreadCount.set(unread)));
  }

  /** Asks for the unread count; a failure keeps the last one (the next poll tries again). */
  refreshUnread(): void {
    this.getUnreadCount().subscribe({ error: () => undefined });
  }

  /** Marks an unread notification as read (the bell's count goes down by one). */
  markRead(id: string): Observable<AppNotification> {
    return this.http
      .post<AppNotification>(`${this.baseUrl}/${id}/read`, {})
      .pipe(
        tap(() => {
          this.unreadCount.update((n) => Math.max(0, n - 1));
          this.readHere.update(({ ids, allUpTo }) => ({
            ids: new Set([...ids, id]),
            allUpTo,
          }));
        }),
      );
  }

  markAllRead(): Observable<{ updated: number }> {
    return this.http
      .post<{ updated: number }>(`${this.baseUrl}/read-all`, {})
      .pipe(
        tap(() => {
          this.unreadCount.set(0);
          const allUpTo = this.newestSeen;
          this.readHere.update(({ ids }) => ({ ids, allUpTo }));
        }),
      );
  }

  /**
   * Keeps `unread` fresh while the shell is shown: now, every `POLL_INTERVAL_MS` while the tab is
   * visible, and whenever the tab comes back (visible again, or the window regains focus). Stops
   * when `destroyRef` is destroyed.
   */
  startPolling(destroyRef: DestroyRef): void {
    this.unreadCount.set(0);
    this.readHere.set({ ids: new Set(), allUpTo: null });
    this.newestSeen = null;
    this.refreshUnread();
    let askedAt = Date.now();
    const ask = () => {
      if (document.visibilityState === 'hidden') return;
      askedAt = Date.now();
      this.refreshUnread();
    };
    const timer = setInterval(ask, POLL_INTERVAL_MS);
    // Coming back fires both `visibilitychange` and `focus`: ask once.
    const onReturn = () => {
      if (Date.now() - askedAt >= RETURN_THROTTLE_MS) ask();
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    destroyRef.onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    });
  }
}
