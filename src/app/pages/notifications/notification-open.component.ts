import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  notificationLink,
  notificationQuery,
} from '../../components/notifications/notification-view';
import { NotificationsService } from '../../services/notifications.service';

/**
 * Where a tapped push notification leads (`/notifications/:id/open`): it is marked read, as
 * opening it in the app does, then the page goes where the notification leads, replacing this
 * address so Back doesn't come here. One that is gone (deleted, or another account's) opens the
 * notifications.
 */
@Component({
  selector: 'app-notification-open',
  standalone: true,
  imports: [TranslocoPipe],
  template: `
    <section class="page-stack">
      <p class="notice" role="status" data-testid="notification-opening">
        {{ 'notifications.opening' | transloco }}
      </p>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class NotificationOpenComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationsService);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.notifications.markRead(id).subscribe({
      next: (notification) => {
        // A notification read before (on another device) doesn't lower the count: ask again.
        this.notifications.refreshUnread();
        void this.router.navigate([notificationLink(notification)], {
          queryParams: notificationQuery(notification),
          replaceUrl: true,
        });
      },
      error: () => {
        void this.router.navigate(['/notifications'], { replaceUrl: true });
      },
    });
  }
}
