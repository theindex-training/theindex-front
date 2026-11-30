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
} from '../../../services/badges.service';
import {
  PREVIEW_USUAL,
  TARGET_MAX,
  TARGET_STEP_MAX,
  previewTarget,
} from './badge-admin';
import { BadgeImageFieldComponent } from './badge-image-field.component';

type RuleField = 'targetFloor' | 'targetStep' | 'targetCeiling';

/**
 * A month's challenge (`/badges/catalogue/months/:id`, ADMIN): its artwork, whether it runs and,
 * before the month starts, its target rule, with a preview of the targets it gives.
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

  readonly fields: RuleField[] = ['targetFloor', 'targetStep', 'targetCeiling'];
  readonly previewUsual = PREVIEW_USUAL;
  readonly targetMax = TARGET_MAX;
  readonly stepMax = TARGET_STEP_MAX;

  month: AdminMonth | null = null;
  loading = true;
  loadError: UiMessage | null = null;
  errorMessage: UiMessage | null = null;
  saving = false;
  imageBusy = false;
  submitted = false;

  rule: Record<RuleField, number | null> = {
    targetFloor: null,
    targetStep: null,
    targetCeiling: null,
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
    this.rule = {
      targetFloor: m.targetFloor,
      targetStep: m.targetStep,
      targetCeiling: m.targetCeiling,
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

  /** Why a rule field is wrong, or null. */
  problem(field: RuleField): 'range' | 'order' | null {
    const value = this.rule[field];
    const [min, max] =
      field === 'targetStep' ? [0, TARGET_STEP_MAX] : [1, TARGET_MAX];
    if (
      value === null ||
      !Number.isInteger(value) ||
      value < min ||
      value > max
    ) {
      return 'range';
    }
    if (
      field === 'targetCeiling' &&
      this.rule.targetFloor !== null &&
      value < this.rule.targetFloor
    ) {
      return 'order';
    }
    return null;
  }

  get valid(): boolean {
    return (
      ['targetFloor', 'targetStep', 'targetCeiling'] as RuleField[]
    ).every((f) => !this.problem(f));
  }

  /** The targets the rule gives, for the usual months of the preview. */
  get preview(): { usual: number; target: number }[] {
    if (!this.valid) return [];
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
      : {
          targetFloor: this.rule.targetFloor!,
          targetStep: this.rule.targetStep!,
          targetCeiling: this.rule.targetCeiling!,
          isActive: this.isActive,
        };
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
