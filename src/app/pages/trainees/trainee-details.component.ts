import { AccountReactivateComponent } from '../../components/account-reactivate/account-reactivate.component';
import { SocialLinksComponent } from '../../components/social-links/social-links.component';
import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TraineeSubscriptionsTableComponent } from '../../components/trainee-subscriptions-table/trainee-subscriptions-table.component';
import { TraineeTrainingsComponent } from '../../components/trainee-trainings/trainee-trainings.component';
import { TraineeBadgesComponent } from '../badges/trainee-badges.component';
import { AuthService } from '../../services/auth.service';
import {
  AttendanceService,
  AttendanceTraineeTrainingItem,
} from '../../services/attendance.service';
import { Plan, PlansService } from '../../services/plans.service';
import {
  SubscriptionsService,
  Subscription,
} from '../../services/subscriptions.service';
import {
  TraineeProfile,
  TraineesService,
} from '../../services/trainees.service';
import {
  AccountProvisioningService,
  ProvisionedAccount,
} from '../../services/account-provisioning.service';

type SubscriptionFilter = 'ACTIVE' | 'EXHAUSTED' | 'ALL';

import { displayValue } from '../../utils/display.util';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { SkeletonListComponent } from '../../components/skeleton-list/skeleton-list.component';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { DeletedProfileComponent } from '../../components/deleted-profile/deleted-profile.component';
import {
  SegmentedControlComponent,
  SegmentedOption,
} from '../../components/segmented-control/segmented-control.component';
import { TranslocoPipe } from '@jsverse/transloco';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { apiErrorMessage, i18nMessage, UiMessage } from '../../i18n/ui-message';
import { EnumLabelPipe } from '../../i18n/enum-label.pipe';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { ConfirmService } from '../../components/confirm-dialog/confirm.service';

@Component({
  selector: 'app-trainee-details',
  standalone: true,
  imports: [
    AccountReactivateComponent,
    SocialLinksComponent,
    UiMessagePipe,
    TranslocoPipe,
    EnumLabelPipe,
    CommonModule,
    RouterLink,
    TraineeSubscriptionsTableComponent,
    TraineeTrainingsComponent,
    TraineeBadgesComponent,
    PageHeaderComponent,
    SkeletonListComponent,
    AvatarComponent,
    DeletedProfileComponent,
    SegmentedControlComponent,
  ],
  templateUrl: './trainee-details.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './trainee-details.component.scss',
})
export class TraineeDetailsComponent implements OnInit {
  private readonly confirmService = inject(ConfirmService);
  subscriptionFilter: SubscriptionFilter = 'ACTIVE';
  readonly subscriptionFilterOptions: SegmentedOption<SubscriptionFilter>[] = [
    { value: 'ACTIVE', label: 'subscriptions.filter.active' },
    { value: 'EXHAUSTED', label: 'subscriptions.filter.exhausted' },
    { value: 'ALL', label: 'common.all' },
  ];

  trainee: TraineeProfile | null = null;
  account: ProvisionedAccount | null = null;
  subscriptions: Subscription[] = [];
  trainings: AttendanceTraineeTrainingItem[] = [];
  plans: Plan[] = [];
  loading = true;
  plansLoading = true;
  subscriptionsLoading = true;
  errorMessage: UiMessage | null = null;
  subscriptionErrorMessage: UiMessage | null = null;
  trainingErrorMessage: UiMessage | null = null;
  private readonly i18n = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);
  trainingsLoading = true;
  deletingSubscriptionId: string | null = null;
  canDeleteSubscriptions = false;
  /** Only admins delete trainees. */
  canDelete = false;

  constructor(
    private readonly traineesService: TraineesService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly attendanceService: AttendanceService,
    private readonly plansService: PlansService,
    private readonly accountsService: AccountProvisioningService,
    private readonly authService: AuthService,
    private readonly route: ActivatedRoute,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const role = this.authService.getUserRole();
    this.canDeleteSubscriptions = role === 'ADMIN' || role === 'TRAINER';
    this.canDelete = role === 'ADMIN';

    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.errorMessage = i18nMessage('trainees.errors.missingId');
      this.loading = false;
      return;
    }

    this.loadTrainee(id);
    this.loadSubscriptions(id);
    this.loadTrainings(id);
    this.loadPlans();
  }

  /** Restored on this page: the account can sign in again, unless staff had deactivated it. */
  profileRestored(): void {
    this.trainee = { ...this.trainee!, isActive: true };
    if (this.trainee.accountId) {
      this.loadAccount(this.trainee.accountId);
    }
    this.changeDetector.detectChanges();
  }

  accountActivated(): void {
    this.account = { ...this.account!, status: 'ACTIVE' };
    this.changeDetector.detectChanges();
  }

  formatNickname(): string {
    return displayValue(this.trainee?.nickname);
  }

  formatPhone(): string {
    return displayValue(this.trainee?.phone);
  }

  hasLinkedAccount(): boolean {
    return Boolean(this.trainee?.accountId);
  }

  formatPlanLabel(subscription: Subscription): string {
    const plan = this.plans.find((entry) => entry.id === subscription.planId);
    return plan ? plan.title : subscription.planId;
  }

  get filteredSubscriptions(): Subscription[] {
    if (this.subscriptionFilter === 'ALL') {
      return this.subscriptions;
    }

    return this.subscriptions.filter(
      (subscription) =>
        subscription.status.toUpperCase() === this.subscriptionFilter,
    );
  }

  get filteredSubscriptionsEmptyKey(): string {
    if (this.subscriptionFilter === 'ACTIVE') {
      return 'trainees.details.noActiveSubscriptions';
    }

    if (this.subscriptionFilter === 'EXHAUSTED') {
      return 'trainees.details.noExhaustedSubscriptions';
    }

    return 'trainees.details.noSubscriptions';
  }

  async deleteSubscription(subscription: Subscription): Promise<void> {
    if (
      !this.canDeleteSubscriptions ||
      this.deletingSubscriptionId ||
      !this.trainee
    ) {
      return;
    }

    // Deleting takes a paid subscription's sale back out of the cash register.
    const confirmed = await this.confirmService.ask({
      title: this.i18n.t('trainees.details.confirmDeleteSubscriptionTitle'),
      message: this.i18n.t(
        subscription.paidCents > 0
          ? 'trainees.details.confirmDeletePaidSubscription'
          : 'trainees.details.confirmDeleteSubscription',
        {
          plan: this.formatPlanLabel(subscription),
          date: this.format.date(subscription.startsAt),
          amount: this.format.money(subscription.paidCents),
        },
      ),
      confirm: this.i18n.t('common.delete'),
    });

    if (!confirmed || this.deletingSubscriptionId) {
      return;
    }

    this.deletingSubscriptionId = subscription.id;
    this.subscriptionErrorMessage = null;

    this.changeDetector.detectChanges();
    this.subscriptionsService.delete(subscription.id).subscribe({
      next: () => {
        this.subscriptions = this.subscriptions.filter(
          (entry) => entry.id !== subscription.id,
        );
        this.deletingSubscriptionId = null;
        this.changeDetector.detectChanges();
      },
      error: (error) => {
        this.subscriptionErrorMessage = apiErrorMessage(
          error,
          'trainees.details.deleteSubscriptionError',
        );
        this.deletingSubscriptionId = null;
        this.changeDetector.detectChanges();
      },
    });
  }

  private loadTrainee(id: string): void {
    this.traineesService.getById(id).subscribe({
      next: (trainee) => {
        this.trainee = trainee;
        this.loading = false;

        if (trainee.accountId) {
          this.loadAccount(trainee.accountId);
        }

        this.changeDetector.detectChanges();
      },
      error: (error) => {
        this.errorMessage = apiErrorMessage(error, 'trainees.errors.load');
        this.loading = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  private loadAccount(accountId: string): void {
    this.accountsService.getById(accountId).subscribe({
      next: (account) => {
        this.account = account;
        this.changeDetector.detectChanges();
      },
      error: () => {
        this.account = null;
        this.changeDetector.detectChanges();
      },
    });
  }

  private loadSubscriptions(id: string): void {
    this.subscriptionsLoading = true;
    this.subscriptionsService.listForTrainee(id).subscribe({
      next: (subscriptions) => {
        this.subscriptions = subscriptions;
        this.subscriptionsLoading = false;
        this.changeDetector.detectChanges();
      },
      error: (error) => {
        this.subscriptionErrorMessage = apiErrorMessage(
          error,
          'trainees.details.loadSubscriptionsError',
        );
        this.subscriptionsLoading = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  private loadPlans(): void {
    this.plansLoading = true;
    this.plansService.list(true).subscribe({
      next: (plans) => {
        this.plans = plans;
        this.plansLoading = false;
        this.changeDetector.detectChanges();
      },
      error: (error) => {
        this.subscriptionErrorMessage = apiErrorMessage(
          error,
          'trainees.details.loadPlansError',
        );
        this.plansLoading = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  private loadTrainings(id: string): void {
    this.trainingsLoading = true;
    this.trainingErrorMessage = null;

    this.attendanceService.listForTrainee(id).subscribe({
      next: (trainings) => {
        this.trainings = trainings;
        this.trainingsLoading = false;
        this.changeDetector.detectChanges();
      },
      error: (error) => {
        this.trainingErrorMessage = apiErrorMessage(
          error,
          'trainees.details.loadTrainingsError',
        );
        this.trainingsLoading = false;
        this.changeDetector.detectChanges();
      },
    });
  }
}
