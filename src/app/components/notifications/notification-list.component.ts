import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import {
  AppNotification,
  NotificationsService,
} from '../../services/notifications.service';
import { IconComponent } from '../icon/icon.component';
import {
  NotificationTexts,
  NotificationView,
  notificationView,
  relativeTime,
} from './notification-view';

/**
 * The notifications as a list (the bell's panel and the Notifications page): each one a link to
 * where it leads, unread ones marked (`NotificationsService.isUnread`, so every list agrees).
 * Opening one emits `opened`; the panel or page marks it read.
 */
@Component({
  selector: 'app-notification-list',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, IconComponent],
  templateUrl: './notification-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './notification-list.component.scss',
})
export class NotificationListComponent {
  private readonly language = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);
  readonly readState = inject(NotificationsService);

  @Input({ required: true }) notifications: AppNotification[] = [];
  /** The list's accessible name. */
  @Input({ required: true }) label = '';
  @Output() readonly opened = new EventEmitter<AppNotification>();

  private readonly texts: NotificationTexts = {
    t: (key, params) => this.language.t(key, params),
    date: (value) => this.format.date(value),
    time: (value) => this.format.time(value),
    monthYear: (value) => this.format.monthYear(value),
  };

  view(notification: AppNotification): NotificationView {
    return notificationView(notification, this.texts);
  }

  when(notification: AppNotification): string {
    const relative = relativeTime(notification.createdAt, new Date());
    return relative
      ? this.language.t(relative.key, relative.params)
      : this.format.dateTime(notification.createdAt);
  }
}
