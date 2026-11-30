import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { NotificationsService } from '../../services/notifications.service';
import { IconComponent } from '../icon/icon.component';

/**
 * The bell with the unread count (the sidebar and the phone's top bar). It only asks to open the
 * panel; the shell owns the panel and keeps the count fresh.
 */
@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [TranslocoPipe, IconComponent],
  templateUrl: './notification-bell.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './notification-bell.component.scss',
})
export class NotificationBellComponent {
  readonly notifications = inject(NotificationsService);

  /** `nav`: on the dark sidebar; `bar`: on the phone's top bar (page colours). */
  @Input() variant: 'nav' | 'bar' = 'bar';
  @Output() readonly open = new EventEmitter<HTMLElement>();

  /** The badge's text: up to 99, then "99+". */
  badge(): string {
    const count = this.notifications.unread();
    return count > 99 ? '99+' : String(count);
  }
}
