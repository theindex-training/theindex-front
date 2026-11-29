import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import {
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ChipComponent } from '../../components/chip/chip.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { SkeletonListComponent } from '../../components/skeleton-list/skeleton-list.component';
import { EnumLabelPipe } from '../../i18n/enum-label.pipe';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { apiErrorMessage, i18nMessage, UiMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { Plan, PlansService } from '../../services/plans.service';
import {
  CreateSubscriptionPayload,
  SaleTraining,
  Subscription,
  SubscriptionSalePreview,
  SubscriptionsService,
} from '../../services/subscriptions.service';
import {
  TraineeProfile,
  TraineesService,
} from '../../services/trainees.service';
import { timePassLastDay } from '../../utils/time-pass.util';
import { defaultPlanId } from './default-plan';
import {
  currencyValidator,
  salePayload,
  todayString,
  toEuros,
} from './subscription-sale';

type Step = 'choose' | 'review';

/**
 * Selling a trainee a subscription, in two steps with nothing saved before the second: choose the
 * plan, start and amount ("Review"), then check which of their unpaid trainings it pays and which
 * stay unpaid (theindex-api's sale preview) before "Confirm sale". Back keeps the choice.
 */
@Component({
  selector: 'app-subscription-sell',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    UiMessagePipe,
    EnumLabelPipe,
    PageHeaderComponent,
    SkeletonListComponent,
    ChipComponent,
  ],
  templateUrl: './subscription-sell.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SubscriptionSellComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly trainees = inject(TraineesService);
  private readonly subscriptions = inject(SubscriptionsService);
  private readonly plansService = inject(PlansService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly i18n = inject(LanguageService);
  readonly format = inject(LocaleFormatService);

  traineeId = '';
  trainee: TraineeProfile | null = null;
  plans: Plan[] = [];
  loading = true;
  errorMessage: UiMessage | null = null;

  step: Step = 'choose';
  /** Asking for the preview. */
  reviewing = false;
  /** Selling. */
  saving = false;
  formError: UiMessage | null = null;
  preview: SubscriptionSalePreview | null = null;
  /** The body the preview was asked for; the sale sends exactly this. */
  private reviewedPayload: CreateSubscriptionPayload | null = null;

  readonly form: FormGroup<{
    planId: FormControl<string>;
    startsAt: FormControl<string>;
    paid: FormControl<number>;
  }> = inject(FormBuilder).nonNullable.group({
    planId: ['', [Validators.required]],
    startsAt: [todayString(), [Validators.required]],
    paid: [0, [Validators.required, currencyValidator]],
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.errorMessage = i18nMessage('trainees.errors.missingId');
      this.loading = false;
      return;
    }
    this.traineeId = id;

    // The price follows the plan; a typed amount is kept until another plan is picked.
    this.form.controls.planId.valueChanges.subscribe((planId) => {
      const plan = this.plans.find((entry) => entry.id === planId);
      if (plan) {
        this.form.controls.paid.setValue(toEuros(plan.priceCents));
      }
    });

    forkJoin({
      trainee: this.trainees.getById(id),
      plans: this.plansService.list(true),
      // Only for the preselected plan: the page works without them.
      subscriptions: this.subscriptions
        .listForTrainee(id)
        .pipe(catchError(() => of([] as Subscription[]))),
    }).subscribe({
      next: ({ trainee, plans, subscriptions }) => {
        this.trainee = trainee;
        this.plans = plans;
        this.loading = false;
        const planId = defaultPlanId(plans, subscriptions);
        if (planId) {
          this.form.controls.planId.setValue(planId);
        }
        this.changeDetector.detectChanges();
      },
      error: (error) => {
        this.errorMessage = apiErrorMessage(error, 'trainees.sell.loadError');
        this.loading = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  get backLink() {
    return {
      label: this.i18n.t('trainees.sell.back', {
        name: this.trainee?.name ?? '',
      }),
      link: `/trainees/${this.traineeId}`,
    };
  }

  /** Step 1 → 2: asks what the sale would do. */
  review(): void {
    if (this.form.invalid || this.reviewing) {
      this.form.markAllAsTouched();
      return;
    }

    const payload = salePayload(this.form.getRawValue());
    this.reviewing = true;
    this.formError = null;
    this.subscriptions.previewForTrainee(this.traineeId, payload).subscribe({
      next: (preview) => {
        this.preview = preview;
        this.reviewedPayload = payload;
        this.reviewing = false;
        this.step = 'review';
        this.changeDetector.detectChanges();
      },
      error: (error) => {
        this.formError = apiErrorMessage(error, 'trainees.sell.previewError');
        this.reviewing = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  /** Step 2 → 1, keeping the choice. */
  back(): void {
    if (this.saving) {
      return;
    }
    this.step = 'choose';
    this.formError = null;
    this.changeDetector.detectChanges();
  }

  /** Sells exactly what was reviewed, then returns to the trainee. */
  confirm(): void {
    if (!this.reviewedPayload || this.saving) {
      return;
    }

    this.saving = true;
    this.formError = null;
    this.subscriptions
      .createForTrainee(this.traineeId, this.reviewedPayload)
      .subscribe({
        next: () => {
          this.saving = false;
          void this.router.navigate(['/trainees', this.traineeId]);
        },
        error: (error) => {
          this.formError = apiErrorMessage(error, 'trainees.sell.saveError');
          this.saving = false;
          this.changeDetector.detectChanges();
        },
      });
  }

  formatPlanOption(plan: Plan): string {
    const type = this.i18n.t(`enums.planType.${plan.type}`);
    return `${plan.title} · ${type} · ${this.format.money(plan.priceCents)}`;
  }

  /** A time pass's last day (its `endsAt` is exclusive). */
  lastDay(preview: SubscriptionSalePreview): string {
    return this.format.date(timePassLastDay(preview.endsAt));
  }

  trainingMeta(training: SaleTraining): string {
    return this.i18n.t('trainees.sell.trainingMeta', {
      trainer: training.trainer.name,
      gym: training.location?.name ?? this.i18n.t('common.dash'),
    });
  }

  hasUnpaid(preview: SubscriptionSalePreview): boolean {
    return preview.covered.length + preview.uncovered.length > 0;
  }
}
