import {
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  inject,
  ChangeDetectionStrategy,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { filter, map } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { HolidayLightsComponent } from '../../holidays/holiday-lights.component';
import { SurvachkaDialogComponent } from '../../holidays/survachka-dialog.component';
import { FeedInviteDialogComponent } from '../../pages/feed/feed-invite-dialog.component';
import { BrandComponent } from '../brand/brand.component';
import { NavSheetComponent } from '../nav-sheet/nav-sheet.component';
import { AccountMenuComponent } from '../account-menu/account-menu.component';
import { NotificationBellComponent } from '../notifications/notification-bell.component';
import { NotificationsPanelComponent } from '../notifications/notifications-panel.component';
import { PushService } from '../../services/push.service';
import { NotificationsService } from '../../services/notifications.service';
import { InstallService } from '../../install/install.service';
import { buildNavigation, isUrlInItems } from '../navigation/navigation';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TabBarComponent } from '../tab-bar/tab-bar.component';

/** Breakpoint where the sidebar replaces the top bar + tab bar. Keep in sync with main-layout.component.scss. */
const DESKTOP_QUERY = '(min-width: 1024px)';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    TranslocoPipe,
    BrandComponent,
    HolidayLightsComponent,
    SurvachkaDialogComponent,
    FeedInviteDialogComponent,
    SidebarComponent,
    TabBarComponent,
    NavSheetComponent,
    NotificationBellComponent,
    AccountMenuComponent,
    NotificationsPanelComponent,
  ],
  templateUrl: './main-layout.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './main-layout.component.scss',
})
export class MainLayoutComponent {
  private readonly router = inject(Router);

  readonly navigation = buildNavigation(inject(AuthService).getUserRole());
  readonly sheetItems = this.navigation.sheetGroups.flatMap(
    (group) => group.items,
  );
  isSheetOpen = false;

  /** The current URL: the nav marks its item as the current page. */
  readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  @ViewChild(NavSheetComponent) private readonly sheet?: NavSheetComponent;
  @ViewChild(NotificationsPanelComponent)
  private readonly notificationsPanel?: NotificationsPanelComponent;
  @ViewChild('main') private readonly main?: ElementRef<HTMLElement>;

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe(() => {
        this.sheet?.close();
        this.notificationsPanel?.close();
      });

    // The bell's unread count, kept fresh while the shell is shown.
    inject(NotificationsService).startPolling(destroyRef);

    // Opened from the home screen: tell the API once a day (adoption figures).
    inject(InstallService).reportUsage();
    // Push on this device: its entry kept in step, or ended when someone else signed in here.
    void inject(PushService).sync();

    // The sheet is mobile-only; close it if the window grows into the desktop layout.
    const desktop = window.matchMedia?.(DESKTOP_QUERY);
    const closeOnDesktop = (event: MediaQueryListEvent) =>
      event.matches && this.sheet?.close();
    desktop?.addEventListener('change', closeOnDesktop);
    destroyRef.onDestroy(() =>
      desktop?.removeEventListener('change', closeOnDesktop),
    );
  }

  /** Highlights the More/Account tab when the current page is one of the sheet's items. */
  isSheetPageActive(): boolean {
    return isUrlInItems(this.url(), this.sheetItems);
  }

  openNotifications(trigger: HTMLElement): void {
    this.sheet?.close();
    this.notificationsPanel?.open(trigger);
  }

  openSheet(trigger: HTMLElement): void {
    this.sheet?.open(trigger);
  }

  skipToContent(): void {
    this.main?.nativeElement.focus();
  }
}
