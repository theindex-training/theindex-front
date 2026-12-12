import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { IconComponent } from '../../components/icon/icon.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { NotificationListComponent } from '../../components/notifications/notification-list.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { SkeletonListComponent } from '../../components/skeleton-list/skeleton-list.component';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import {
  AppNotification,
  NotificationsService,
} from '../../services/notifications.service';

/** Notifications per request; "Show more" asks for the next ones. */
export const NOTIFICATIONS_PAGE_SIZE = 20;

/**
 * Every notification of the signed-in account (`/notifications`, every role), newest first,
 * 20 at a time with "Show more" (they are kept 6 months, so the list stays short). Opening one
 * marks it read and goes where it leads; "Mark all as read" reads the rest.
 */
@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    IconComponent,
    EmptyStateComponent,
    NotificationListComponent,
    PageHeaderComponent,
    SkeletonListComponent,
  ],
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class NotificationsComponent implements OnInit {
  readonly notifications = inject(NotificationsService);
  private readonly cdr = inject(ChangeDetectorRef);

  loading = true;
  loadingMore = false;
  errorMessage: UiMessage | null = null;
  /** A failed "Show more" or "Mark all as read": the list stays. */
  actionError: UiMessage | null = null;
  items: AppNotification[] = [];
  total = 0;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.actionError = null;
    this.cdr.detectChanges();
    this.notifications.list(0, NOTIFICATIONS_PAGE_SIZE).subscribe({
      next: (page) => {
        this.items = page.rows;
        this.total = page.total;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'notifications.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  showMore(): void {
    this.loadingMore = true;
    this.actionError = null;
    this.cdr.detectChanges();
    this.notifications
      .list(this.items.length, NOTIFICATIONS_PAGE_SIZE)
      .subscribe({
        next: (page) => {
          const seen = new Set(this.items.map((n) => n.id));
          this.items = [
            ...this.items,
            ...page.rows.filter((n) => !seen.has(n.id)),
          ];
          this.total = page.total;
          this.loadingMore = false;
          this.cdr.detectChanges();
        },
        error: (error: unknown) => {
          this.actionError = apiErrorMessage(error, 'notifications.loadError');
          this.loadingMore = false;
          this.cdr.detectChanges();
        },
      });
  }

  handleOpened(notification: AppNotification): void {
    if (!this.notifications.isUnread(notification)) return;
    this.notifications.markRead(notification.id).subscribe({
      error: () => undefined,
    });
  }

  markAllRead(): void {
    this.actionError = null;
    this.notifications.markAllRead().subscribe({
      next: () => this.cdr.detectChanges(),
      error: (error: unknown) => {
        this.actionError = apiErrorMessage(error, 'notifications.markAllError');
        this.cdr.detectChanges();
      },
    });
  }
}
