import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import {
  TrainerAssignments,
  TrainerProfile,
  TrainersService,
} from '../../services/trainers.service';

import { displayValue } from '../../utils/display.util';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { TranslocoPipe } from '@jsverse/transloco';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { apiErrorMessage, i18nMessage, UiMessage } from '../../i18n/ui-message';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { dayKeyToDate } from '../../utils/calendar.util';
import { timeRange } from '../schedules/schedule-slot-form.component';

@Component({
  selector: 'app-trainer-delete',
  standalone: true,
  imports: [
    UiMessagePipe,
    TranslocoPipe,
    CommonModule,
    PageHeaderComponent,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './trainer-delete.component.html',
})
export class TrainerDeleteComponent implements OnInit {
  private readonly i18n = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);
  readonly range = timeRange;
  trainer: TrainerProfile | null = null;
  /** What someone else must take over first; the trainer can't be deleted while there is any. */
  assignments: TrainerAssignments = { trainings: [], template: [] };
  loading = true;
  submitting = false;
  errorMessage: UiMessage | null = null;

  constructor(
    private readonly trainersService: TrainersService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.errorMessage = i18nMessage('trainers.errors.missingId');
      this.loading = false;
      return;
    }

    forkJoin({
      trainer: this.trainersService.getById(id),
      assignments: this.trainersService.assignments(id),
    }).subscribe({
      next: ({ trainer, assignments }) => {
        this.trainer = trainer;
        this.assignments = assignments;
        this.loading = false;
        this.changeDetector.detectChanges();
      },
      error: (error) => {
        this.errorMessage = apiErrorMessage(error, 'trainers.errors.load');
        this.loading = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  confirmDelete(): void {
    if (!this.trainer) {
      return;
    }

    this.submitting = true;
    this.errorMessage = null;

    this.trainersService.delete(this.trainer.id).subscribe({
      next: () => {
        this.submitting = false;
        this.router.navigate(['/trainers']);
      },
      error: (error) => {
        this.errorMessage = apiErrorMessage(error, 'trainers.delete.error');
        this.submitting = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  get mustHandOver(): boolean {
    return (
      this.assignments.trainings.length > 0 ||
      this.assignments.template.length > 0
    );
  }

  /** Trainings that start today can't be given to anyone else any more. */
  get hasTodaysTrainings(): boolean {
    return this.assignments.trainings.some((training) => !training.editable);
  }

  dayLabel(day: string): string {
    return this.format.custom(dayKeyToDate(day), 'EEEE, d MMMM');
  }

  weekday(day: number): string {
    return this.format.weekday(day);
  }

  formatNickname(): string {
    return displayValue(this.trainer?.nickname);
  }

  formatAccount(): string {
    return this.i18n.t(
      this.trainer?.accountId ? 'common.linked' : 'common.notLinked',
    );
  }
}
