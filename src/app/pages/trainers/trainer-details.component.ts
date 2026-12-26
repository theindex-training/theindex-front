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
import { DeletedProfileComponent } from '../../components/deleted-profile/deleted-profile.component';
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
    DeletedProfileComponent,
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

  /** Restored on this page: the account can sign in again, unless staff had deactivated it. */
  profileRestored(): void {
    this.trainer = { ...this.trainer!, isActive: true };
    if (this.trainer.accountId) {
      this.loadAccount(this.trainer.accountId);
    }
    this.changeDetector.detectChanges();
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
