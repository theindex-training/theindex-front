import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  ViewChild,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import {
  AppNotification,
  NotificationsService,
} from '../../services/notifications.service';
import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { IconComponent } from '../icon/icon.component';
import { SkeletonListComponent } from '../skeleton-list/skeleton-list.component';
import { NotificationListComponent } from './notification-list.component';

/** How many the panel shows; the rest are on the Notifications page. */
export const PANEL_SIZE = 10;

/**
 * The bell's panel: a modal <dialog> with the latest notifications, "Mark all as read" and a link
 * to the Notifications page. Opening a notification marks it read and goes where it leads (the
 * shell closes the panel on navigation).
 */
@Component({
  selector: 'app-notifications-panel',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    EmptyStateComponent,
    IconComponent,
    NotificationListComponent,
    SkeletonListComponent,
  ],
  templateUrl: './notifications-panel.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './notifications-panel.component.scss',
})
export class NotificationsPanelComponent {
  readonly notifications = inject(NotificationsService);
  private readonly cdr = inject(ChangeDetectorRef);

  @ViewChild('dialog', { static: true })
  private readonly dialog!: ElementRef<HTMLDialogElement>;
  private returnFocusTo: HTMLElement | null = null;

  loading = false;
  errorMessage: UiMessage | null = null;
  items: AppNotification[] = [];
  total = 0;

  get isOpen(): boolean {
    return this.dialog.nativeElement.open;
  }

  open(trigger?: HTMLElement): void {
    if (this.isOpen) return;
    this.returnFocusTo =
      trigger ?? (document.activeElement as HTMLElement | null);
    this.dialog.nativeElement.showModal();
    this.load();
  }

  close(): void {
    if (this.isOpen) this.dialog.nativeElement.close();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.notifications.list(0, PANEL_SIZE).subscribe({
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

  handleOpened(notification: AppNotification): void {
    if (notification.readAt) return;
    this.notifications.markRead(notification.id).subscribe({
      error: () => undefined,
    });
  }

  markAllRead(): void {
    this.notifications.markAllRead().subscribe({
      next: () => {
        const now = new Date().toISOString();
        this.items = this.items.map((n) =>
          n.readAt ? n : { ...n, readAt: now },
        );
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(
          error,
          'notifications.markAllError',
        );
        this.cdr.detectChanges();
      },
    });
  }

  // Fires for every close: the close button, Escape, a backdrop tap or a navigation.
  handleClose(): void {
    this.returnFocusTo?.focus();
    this.returnFocusTo = null;
  }

  // A click whose target is the <dialog> itself landed on the backdrop, outside the panel.
  handleDialogClick(event: MouseEvent): void {
    if (event.target === this.dialog.nativeElement) this.close();
  }
}
