import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { PageHeaderComponent } from '../../../components/page-header/page-header.component';
import { LocaleFormatService } from '../../../i18n/locale-format.service';
import {
  UiMessage,
  apiErrorMessage,
  i18nMessage,
} from '../../../i18n/ui-message';
import { UiMessagePipe } from '../../../i18n/ui-message.pipe';
import {
  AdminMonth,
  BadgesService,
  MonthPayload,
  MonthlyGoal,
} from '../../../services/badges.service';
import {
  MONTHLY_GOALS,
  PREVIEW_USUAL,
  RuleField,
  RuleFieldSpec,
  RuleValues,
  goalFields,
  monthPayload,
  personalGoal,
  previewTarget,
  ruleProblem,
  ruleValid,
  steadyTarget,
} from './badge-admin';
import { BadgeImageFieldComponent } from './badge-image-field.component';

/**
 * A month's challenge (`/badges/catalogue/months/:id`, ADMIN): its artwork, whether it runs and,
 * before the month starts, its goal and rule: a personal target (Trainings, Booked and came) with a
 * preview of the targets it gives, Book ahead's share, or Steady weeks' trainings a week.
 */
@Component({
  selector: 'app-month-edit',
  standalone: true,
  imports: [
    TranslocoPipe,
    UiMessagePipe,
    PageHeaderComponent,
    BadgeImageFieldComponent,
  ],
  templateUrl: './month-edit.component.html',
  styleUrl: './month-edit.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class MonthEditComponent implements OnInit {
  private readonly badges = inject(BadgesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly format = inject(LocaleFormatService);

  readonly goals = MONTHLY_GOALS;
  readonly personalGoal = personalGoal;

  month: AdminMonth | null = null;
  loading = true;
  loadError: UiMessage | null = null;
  errorMessage: UiMessage | null = null;
  saving = false;
  imageBusy = false;
  submitted = false;

  goal: MonthlyGoal = 'TRAININGS';
  rule: RuleValues = {
    targetFloor: null,
    targetStep: null,
    targetCeiling: null,
    targetPercent: null,
    weeklyTrainings: null,
    weeksOff: null,
  };
  isActive = true;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    this.badges.catalogue().subscribe({
      next: (catalogue) => {
        const found = catalogue.months.find((m) => m.id === id) ?? null;
        if (found) this.fill(found);
        else this.loadError = i18nMessage('badges.admin.notFound');
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.loadError = apiErrorMessage(error, 'badges.admin.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  private fill(m: AdminMonth): void {
    this.month = m;
    this.goal = m.goal;
    this.rule = {
      targetFloor: m.targetFloor,
      targetStep: m.targetStep,
      targetCeiling: m.targetCeiling,
      targetPercent: m.targetPercent,
      weeklyTrainings: m.weeklyTrainings,
      weeksOff: m.weeksOff,
    };
    this.isActive = m.isActive;
  }

  get title(): string {
    const m = this.month;
    return m
      ? this.format.monthYear(
          `${m.year}-${String(m.month).padStart(2, '0')}-01T12:00:00`,
        )
      : '';
  }

  set(field: RuleField, value: string): void {
    this.rule = { ...this.rule, [field]: value === '' ? null : Number(value) };
  }

  /** The fields the chosen goal uses. */
  get fields(): RuleFieldSpec[] {
    return goalFields(this.goal);
  }

  /** Why a rule field is wrong, or null. */
  problem(spec: RuleFieldSpec): 'range' | 'order' | null {
    return ruleProblem(spec, this.rule);
  }

  get valid(): boolean {
    return ruleValid(this.goal, this.rule);
  }

  /** Steady weeks: everyone's target out of the month's weeks. */
  get steadyTarget(): number {
    return steadyTarget(this.month?.weeks ?? 0, this.rule.weeksOff ?? 0);
  }

  /** The targets the rule gives, for the usual months of the preview. */
  get preview(): { usual: number; target: number }[] {
    if (!personalGoal(this.goal) || !this.valid) return [];
    const rule = {
      floor: this.rule.targetFloor!,
      step: this.rule.targetStep!,
      ceiling: this.rule.targetCeiling!,
    };
    return PREVIEW_USUAL.map((usual) => ({
      usual,
      target: previewTarget(usual, rule),
    }));
  }

  save(): void {
    if (!this.month || this.saving) return;
    this.submitted = true;
    const started = this.month.started;
    if (!started && !this.valid) {
      this.cdr.detectChanges();
      return;
    }
    const payload: MonthPayload = started
      ? { isActive: this.isActive }
      : monthPayload(this.goal, this.rule, this.isActive);
    this.saving = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.badges.updateMonth(this.month.id, payload).subscribe({
      next: () => {
        this.saving = false;
        void this.router.navigate(['/badges/catalogue'], {
          queryParams: { tab: 'months' },
        });
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'badges.admin.saveError');
        this.saving = false;
        this.cdr.detectChanges();
      },
    });
  }

  upload(file: File): void {
    this.image(this.badges.setImage<AdminMonth>(this.month!.id, null, file));
  }

  removeImage(): void {
    this.image(this.badges.removeImage<AdminMonth>(this.month!.id, null));
  }

  private image(request: Observable<AdminMonth>): void {
    this.imageBusy = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    request.subscribe({
      next: (m) => {
        this.month = { ...this.month!, imageUrl: m.imageUrl };
        this.imageBusy = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'badges.admin.imageError');
        this.imageBusy = false;
        this.cdr.detectChanges();
      },
    });
  }
}
