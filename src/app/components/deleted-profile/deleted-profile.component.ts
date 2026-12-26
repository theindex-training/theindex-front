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
import { Observable } from 'rxjs';
import { apiErrorMessage, UiMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { AuthService } from '../../services/auth.service';
import { TraineesService } from '../../services/trainees.service';
import { TrainersService } from '../../services/trainers.service';

/**
 * Says that a trainee or trainer is deleted and lets an admin restore them. Nothing shows for
 * anyone else, except the confirmation right after they were restored here. The page keeps the
 * person and loads what changed (their account can sign in again) on `restored`.
 */
@Component({
  selector: 'app-deleted-profile',
  standalone: true,
  imports: [TranslocoPipe, UiMessagePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './deleted-profile.component.html',
  styles: ':host { display: contents; }',
})
export class DeletedProfileComponent {
  @Input({ required: true }) kind!: 'trainee' | 'trainer';
  @Input({ required: true }) profile!: { id: string; isActive: boolean };
  @Output() readonly restored = new EventEmitter<void>();

  readonly canRestore = inject(AuthService).getUserRole() === 'ADMIN';
  submitting = false;
  done = false;
  errorMessage: UiMessage | null = null;

  private readonly trainees = inject(TraineesService);
  private readonly trainers = inject(TrainersService);
  private readonly changeDetector = inject(ChangeDetectorRef);

  restore(): void {
    if (this.submitting) {
      return;
    }
    this.submitting = true;
    this.errorMessage = null;
    const request: Observable<unknown> =
      this.kind === 'trainee'
        ? this.trainees.restore(this.profile.id)
        : this.trainers.restore(this.profile.id);
    request.subscribe({
      next: () => {
        this.submitting = false;
        this.done = true;
        this.restored.emit();
        this.changeDetector.detectChanges();
      },
      error: (error: unknown) => {
        this.submitting = false;
        this.errorMessage = apiErrorMessage(
          error,
          this.kind === 'trainee'
            ? 'trainees.deleted.error'
            : 'trainers.deleted.error',
        );
        this.changeDetector.detectChanges();
      },
    });
  }
}
