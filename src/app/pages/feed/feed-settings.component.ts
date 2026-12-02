import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import {
  SegmentedControlComponent,
  SegmentedOption,
} from '../../components/segmented-control/segmented-control.component';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import {
  FEED_AUDIENCES,
  FeedAudience,
  FeedService,
  FeedSettingKey,
  FeedSettings,
  FeedSettingsChange,
} from '../../services/feed.service';
import { BlockedMember, FriendsService } from '../../services/friends.service';

/**
 * What a member shares in the feed (`/feed/settings`, every role): for each kind of post that
 * applies to them (trainers: their results and that they joined), nobody, their friends or
 * everyone. Nothing is shared until they choose; sharing with fewer hides what they shared of that
 * kind from the others too. Below, the members they blocked, with Unblock.
 */
@Component({
  selector: 'app-feed-settings',
  standalone: true,
  imports: [
    TranslocoPipe,
    UiMessagePipe,
    AvatarComponent,
    PageHeaderComponent,
    SegmentedControlComponent,
  ],
  templateUrl: './feed-settings.component.html',
  styles: `
    .feed-settings__row .form-field__hint {
      margin-top: var(--space-1);
    }

    .record {
      flex-wrap: wrap;
    }

    .feed-settings__person {
      display: flex;
      flex: 1 1 10rem;
      flex-direction: row;
      align-items: center;
      gap: var(--space-3);
      --avatar-size: 2.5rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FeedSettingsComponent implements OnInit {
  private readonly feed = inject(FeedService);
  private readonly friends = inject(FriendsService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly audienceOptions: SegmentedOption<FeedAudience>[] =
    FEED_AUDIENCES.map((value) => ({
      value,
      label: `feed.audience.${value}`,
    }));

  settings: FeedSettings | null = null;
  values: FeedSettingsChange = {};
  loading = true;
  saving = false;
  saved = false;
  errorMessage: UiMessage | null = null;

  /** The members the viewer blocked; null while loading. */
  blocked: BlockedMember[] | null = null;
  blockedError: UiMessage | null = null;
  unblocking = false;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.feed.settings().subscribe({
      next: (settings) => {
        this.use(settings);
        this.loading = false;
        this.cdr.detectChanges();
        if (settings.member) this.loadBlocked();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'feed.settings.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  choose(key: FeedSettingKey, value: FeedAudience): void {
    this.values = { ...this.values, [key]: value };
    this.saved = false;
  }

  save(): void {
    this.saving = true;
    this.saved = false;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.feed.updateSettings(this.values).subscribe({
      next: (settings) => {
        this.use(settings);
        this.saving = false;
        this.saved = true;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'feed.settings.saveError');
        this.saving = false;
        this.cdr.detectChanges();
      },
    });
  }

  unblock(row: BlockedMember): void {
    const id = row.member.accountId;
    if (!id) return;
    this.unblocking = true;
    this.blockedError = null;
    this.cdr.detectChanges();
    this.friends.unblock(id).subscribe({
      next: () => {
        this.unblocking = false;
        this.blocked = (this.blocked ?? []).filter(
          (b) => b.member.accountId !== id,
        );
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.unblocking = false;
        this.blockedError = apiErrorMessage(error, 'feed.friends.error');
        this.cdr.detectChanges();
      },
    });
  }

  private loadBlocked(): void {
    this.friends.blocks().subscribe({
      next: (rows) => {
        this.blocked = rows;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.blocked = [];
        this.blockedError = apiErrorMessage(
          error,
          'feed.settings.blocked.loadError',
        );
        this.cdr.detectChanges();
      },
    });
  }

  private use(settings: FeedSettings): void {
    this.settings = settings;
    this.values = Object.fromEntries(
      settings.applicable.map((key) => [key, settings[key]]),
    );
  }
}
