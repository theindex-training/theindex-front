import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subscription } from 'rxjs';
import { ChipComponent } from '../../components/chip/chip.component';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { EnumLabelPipe } from '../../i18n/enum-label.pipe';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import {
  FeedbackItem,
  FeedbackService,
  FeedbackStatus,
} from '../../services/feedback.service';
import { NotificationsService } from '../../services/notifications.service';
import { trimmedLength } from '../../utils/form-validators.util';
import { FEEDBACK_REPLY_MAX, feedbackTone } from './feedback-view';

/**
 * One feedback item for the admins: who sent it, when and what. A new one is marked as addressed or
 * declined, with an optional reply the sender gets in a notification; a closed one can be opened
 * again, which tells nobody.
 */
@Component({
  selector: 'app-feedback-item',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    EnumLabelPipe,
    UiMessagePipe,
    AvatarComponent,
    ChipComponent,
    PageHeaderComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './feedback-item.component.html',
  styleUrl: './feedback-item.component.scss',
})
export class FeedbackItemComponent implements OnInit {
  private readonly feedback = inject(FeedbackService);
  private readonly notifications = inject(NotificationsService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly format = inject(LocaleFormatService);
  readonly tone = feedbackTone;
  readonly maxLength = FEEDBACK_REPLY_MAX;

  readonly reply = new FormControl('', {
    nonNullable: true,
    validators: trimmedLength(0, FEEDBACK_REPLY_MAX),
  });

  item: FeedbackItem | null = null;
  loading = true;
  loadError: UiMessage | null = null;
  /** The status being saved. */
  saving: FeedbackStatus | null = null;
  saveError: UiMessage | null = null;

  private id = '';
  private request?: Subscription;

  ngOnInit(): void {
    // The page is reused when a notification opens another item.
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const first = !this.id;
        this.id = params.get('id') ?? '';
        this.item = null;
        this.saving = null;
        this.saveError = null;
        this.load();
        if (!first) this.changeDetector.detectChanges();
      });
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = !this.item;
    this.loadError = null;
    this.request = this.feedback.getById(this.id).subscribe({
      next: (item) => {
        this.show(item);
        this.loading = false;
        this.changeDetector.detectChanges();
      },
      error: (error: unknown) => {
        this.loadError = apiErrorMessage(error, 'feedback.item.loadError');
        this.loading = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  /** The author's own page, while their account and profile exist. */
  get authorLink(): string[] | null {
    const { profileType, profileId } = this.item?.author ?? {};
    if (!profileType || !profileId) return null;
    return [profileType === 'trainer' ? '/trainers' : '/trainees', profileId];
  }

  get replyLength(): number {
    return this.reply.value.trim().length;
  }

  setStatus(status: FeedbackStatus): void {
    if (this.saving || (status !== 'NEW' && this.reply.invalid)) return;
    this.saving = status;
    this.saveError = null;
    const { id } = this;
    const payload =
      status === 'NEW'
        ? { status }
        : { status, reply: this.reply.value.trim() || null };
    this.feedback.update(id, payload).subscribe({
      next: (item) => {
        // Closing it reads the admins' notification of it.
        this.notifications.refreshUnread();
        if (id !== this.id) return;
        this.saving = null;
        this.show(item);
        this.changeDetector.detectChanges();
      },
      error: (error: unknown) => {
        if (id !== this.id) return;
        this.saving = null;
        this.saveError = apiErrorMessage(error, 'feedback.item.saveError');
        // Another admin was first: show what they did.
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.load();
        }
        this.changeDetector.detectChanges();
      },
    });
  }

  private show(item: FeedbackItem): void {
    this.item = item;
    this.reply.setValue(item.reply ?? '');
  }
}
