import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { IconComponent } from '../../components/icon/icon.component';
import { HolidayService } from '../../holidays/holiday.service';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import {
  FeedService,
  FeedSettings,
  FeedSettingsChange,
} from '../../services/feed.service';
import { needsSharingChoice, shareAllChange } from './feed-view';

/** The feed's settings page: the popup's "Choose what to share", where it never opens. */
const SETTINGS_PAGE = '/feed/settings';

/**
 * The invitation to share in the feed: a modal dialog the shell (`app-main-layout`) opens by
 * itself when the app is opened (or right after signing in) by a member who hasn't chosen what to
 * share yet (`needsSharingChoice`). "Share my activity" shares every switch that applies with
 * everyone, "Choose what to share" opens the settings page and "Not now" saves only the answer;
 * any of them, or a save on the settings page, ends it for good. Closed without an answer (its
 * close button or Escape), nothing is saved and it asks again the next time the app is opened.
 * It waits for the сурвачка's New Year wish to be closed, so two dialogs never stack.
 */
@Component({
  selector: 'app-feed-invite-dialog',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, UiMessagePipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './feed-invite-dialog.component.html',
  styleUrl: './feed-invite-dialog.component.scss',
})
export class FeedInviteDialogComponent {
  private readonly feed = inject(FeedService);
  private readonly holidays = inject(HolidayService);
  private readonly router = inject(Router);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  readonly settings = signal<FeedSettings | null>(null);
  readonly saving = signal(false);
  readonly error = signal<UiMessage | null>(null);
  /** Asked for on this visit and not closed yet. */
  private readonly pending = signal(false);

  constructor() {
    this.feed
      .settings()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (settings) => {
          this.settings.set(settings);
          const path = this.router.url.split(/[?#]/)[0];
          this.pending.set(
            needsSharingChoice(settings) && path !== SETTINGS_PAGE,
          );
        },
        // Without the settings there is nothing to ask; the feed's own link still leads there.
        error: () => undefined,
      });

    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (
        dialog &&
        this.pending() &&
        !this.holidays.survachkaOpen() &&
        !dialog.open
      ) {
        dialog.showModal();
      }
    });
  }

  shareAll(): void {
    const settings = this.settings();
    if (settings) this.save(shareAllChange(settings));
  }

  notNow(): void {
    this.save({});
  }

  close(): void {
    this.dialog()?.nativeElement.close();
  }

  /** Closed in any way: it isn't asked again on this visit. */
  handleClose(): void {
    this.pending.set(false);
  }

  private save(change: FeedSettingsChange): void {
    this.saving.set(true);
    this.error.set(null);
    this.feed.updateSettings(change).subscribe({
      next: () => {
        this.saving.set(false);
        this.close();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(apiErrorMessage(error, 'feed.invite.error'));
      },
    });
  }
}
