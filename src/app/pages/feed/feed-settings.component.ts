import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import {
  FeedService,
  FeedSettingKey,
  FeedSettings,
  FeedSettingsChange,
} from '../../services/feed.service';

/**
 * What a member shares in the feed (`/feed/settings`, every role): one switch per kind of post
 * that applies to them (trainers: their results and that they joined). Nothing is shared until
 * they turn it on; turning a switch off hides what they shared of that kind too.
 */
@Component({
  selector: 'app-feed-settings',
  standalone: true,
  imports: [TranslocoPipe, UiMessagePipe, PageHeaderComponent],
  templateUrl: './feed-settings.component.html',
  styles: `
    .feed-settings__fields {
      margin: 0;
      padding: 0;
      border: 0;
      min-width: 0;
    }

    .feed-settings__fields .form-field__hint {
      display: block;
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FeedSettingsComponent implements OnInit {
  private readonly feed = inject(FeedService);
  private readonly cdr = inject(ChangeDetectorRef);

  settings: FeedSettings | null = null;
  values: FeedSettingsChange = {};
  loading = true;
  saving = false;
  saved = false;
  errorMessage: UiMessage | null = null;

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
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'feed.settings.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  toggle(key: FeedSettingKey, value: boolean): void {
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

  private use(settings: FeedSettings): void {
    this.settings = settings;
    this.values = Object.fromEntries(
      settings.applicable.map((key) => [key, settings[key]]),
    );
  }
}
