import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { apiErrorMessage, UiMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import {
  AccountProvisioningService,
  AccountStatus,
} from '../../services/account-provisioning.service';

/**
 * Says that an account is deactivated (nobody can sign in with it) and activates it again. Nothing
 * shows for an active account, except the confirmation right after it was activated here. The page
 * keeps the account and takes its new status from `activated`.
 */
@Component({
  selector: 'app-account-reactivate',
  standalone: true,
  imports: [TranslocoPipe, UiMessagePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './account-reactivate.component.html',
  styles: ':host { display: contents; }',
})
export class AccountReactivateComponent {
  @Input({ required: true }) account!: { id: string; status: AccountStatus };
  @Output() readonly activated = new EventEmitter<void>();

  submitting = false;
  done = false;
  errorMessage: UiMessage | null = null;

  private readonly accounts = inject(AccountProvisioningService);
  private readonly changeDetector = inject(ChangeDetectorRef);

  activate(): void {
    if (this.submitting) {
      return;
    }
    this.submitting = true;
    this.errorMessage = null;
    this.accounts.update(this.account.id, { status: 'ACTIVE' }).subscribe({
      next: () => {
        this.submitting = false;
        this.done = true;
        this.activated.emit();
        this.changeDetector.detectChanges();
      },
      error: (error: unknown) => {
        this.submitting = false;
        this.errorMessage = apiErrorMessage(error, 'accounts.activateError');
        this.changeDetector.detectChanges();
      },
    });
  }
}
