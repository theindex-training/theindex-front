import { AccountReactivateComponent } from '../../components/account-reactivate/account-reactivate.component';
import { SocialLinksComponent } from '../../components/social-links/social-links.component';
import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  OnInit,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  AccountProvisioningService,
  ProvisionedAccount,
} from '../../services/account-provisioning.service';
import {
  TrainerProfile,
  TrainersService,
} from '../../services/trainers.service';

import { displayValue } from '../../utils/display.util';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { StatusDotComponent } from '../../components/status-dot/status-dot.component';
import { TranslocoPipe } from '@jsverse/transloco';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { apiErrorMessage, i18nMessage, UiMessage } from '../../i18n/ui-message';
import { EnumLabelPipe } from '../../i18n/enum-label.pipe';

@Component({
  selector: 'app-trainer-details',
  standalone: true,
  imports: [
    AccountReactivateComponent,
    SocialLinksComponent,
    AvatarComponent,
    EnumLabelPipe,
    UiMessagePipe,
    TranslocoPipe,
    CommonModule,
    RouterLink,
    PageHeaderComponent,
    StatusDotComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './trainer-details.component.html',
  styleUrl: './trainer-details.component.scss',
})
export class TrainerDetailsComponent implements OnInit {
  trainer: TrainerProfile | null = null;
  account: ProvisionedAccount | null = null;
  loading = true;
  errorMessage: UiMessage | null = null;
  activating = false;
  /** Activated on this page just now. */
  activated = false;
  activateError: UiMessage | null = null;

  constructor(
    private readonly trainersService: TrainersService,
    private readonly accountsService: AccountProvisioningService,
    private readonly route: ActivatedRoute,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.errorMessage = i18nMessage('trainers.errors.missingId');
      this.loading = false;
      return;
    }

    this.trainersService.getById(id).subscribe({
      next: (trainer) => {
        this.trainer = trainer;
        this.loading = false;

        if (trainer.accountId) {
          this.loadAccount(trainer.accountId);
        }

        this.changeDetector.detectChanges();
      },
      error: (error) => {
        this.errorMessage = apiErrorMessage(error, 'trainers.errors.load');
        this.loading = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  /** Makes the inactive trainer active again: the way back from the Deactivate page. */
  activate(): void {
    if (!this.trainer || this.activating) {
      return;
    }
    this.activating = true;
    this.activateError = null;
    this.trainersService.activate(this.trainer).subscribe({
      next: () => {
        this.trainer = { ...this.trainer!, isActive: true };
        this.activating = false;
        this.activated = true;
        this.changeDetector.detectChanges();
      },
      error: (error) => {
        this.activateError = apiErrorMessage(
          error,
          'trainers.details.activateError',
        );
        this.activating = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  accountActivated(): void {
    this.account = { ...this.account!, status: 'ACTIVE' };
    this.changeDetector.detectChanges();
  }

  formatNickname(): string {
    return displayValue(this.trainer?.nickname);
  }

  hasLinkedAccount(): boolean {
    return Boolean(this.trainer?.accountId);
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
}
