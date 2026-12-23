import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NavigationSkipped, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subscription, filter } from 'rxjs';
import { ChipComponent } from '../../components/chip/chip.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { SkeletonListComponent } from '../../components/skeleton-list/skeleton-list.component';
import { ENUM_VALUES } from '../../i18n/enum-labels';
import { EnumLabelPipe } from '../../i18n/enum-label.pipe';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import {
  FeedbackCategory,
  FeedbackService,
  MyFeedback,
} from '../../services/feedback.service';
import { trimmedLength } from '../../utils/form-validators.util';
import { FEEDBACK_MESSAGE_MAX, feedbackTone } from './feedback-view';

/**
 * Feedback to the admins, for every role: what it is about and a text. Below the form, what the
 * person sent before, with its status and the admins' reply.
 */
@Component({
  selector: 'app-feedback',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    EnumLabelPipe,
    UiMessagePipe,
    ChipComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    SkeletonListComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './feedback.component.html',
  styleUrl: './feedback.component.scss',
})
export class FeedbackComponent implements OnInit {
  private readonly feedback = inject(FeedbackService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly formBuilder = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly format = inject(LocaleFormatService);

  readonly categories = ENUM_VALUES.feedbackCategory;
  readonly maxLength = FEEDBACK_MESSAGE_MAX;
  readonly tone = feedbackTone;

  readonly form = this.formBuilder.nonNullable.group({
    category: this.formBuilder.nonNullable.control<FeedbackCategory | ''>(
      '',
      Validators.required,
    ),
    message: ['', [Validators.required, trimmedLength(1, this.maxLength)]],
  });

  items: MyFeedback[] = [];
  loading = true;
  loadError: UiMessage | null = null;
  sending = false;
  sent = false;
  sendError: UiMessage | null = null;

  private request?: Subscription;

  ngOnInit(): void {
    this.load();
    // The bell's notification about an outcome leads here; already here, nothing navigates.
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationSkipped),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.load());
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
  }

  /** Asks for the list; the rows already shown stay meanwhile. Only the latest answer counts. */
  load(): void {
    this.request?.unsubscribe();
    this.loading = !this.items.length;
    this.loadError = null;
    this.request = this.feedback.mine().subscribe({
      next: (items) => {
        this.items = items;
        this.loading = false;
        this.changeDetector.detectChanges();
      },
      error: (error: unknown) => {
        this.loadError = apiErrorMessage(error, 'feedback.mine.loadError');
        this.loading = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  get length(): number {
    return this.form.controls.message.value.trim().length;
  }

  invalid(name: 'category' | 'message'): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  send(): void {
    this.sent = false;
    this.sendError = null;
    const { category, message } = this.form.getRawValue();
    if (this.sending) return;
    if (this.form.invalid || !category) {
      this.form.markAllAsTouched();
      return;
    }

    this.sending = true;
    this.feedback.create({ category, message: message.trim() }).subscribe({
      next: (item) => {
        this.sending = false;
        this.sent = true;
        this.form.reset();
        // A list still on its way (or that failed) may lack the new item: ask again.
        const askAgain = !!this.loadError || !this.request?.closed;
        this.items = [item, ...this.items];
        if (askAgain) this.load();
        this.changeDetector.detectChanges();
      },
      error: (error: unknown) => {
        this.sending = false;
        this.sendError = apiErrorMessage(error, 'feedback.form.error');
        this.changeDetector.detectChanges();
      },
    });
  }
}
