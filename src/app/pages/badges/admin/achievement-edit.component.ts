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
import { IconComponent } from '../../../components/icon/icon.component';
import { PageHeaderComponent } from '../../../components/page-header/page-header.component';
import { EnumLabelPipe } from '../../../i18n/enum-label.pipe';
import { LanguageService } from '../../../i18n/language.service';
import {
  UiMessage,
  apiErrorMessage,
  i18nMessage,
} from '../../../i18n/ui-message';
import { UiMessagePipe } from '../../../i18n/ui-message.pipe';
import {
  AchievementMeasure,
  AdminAchievement,
  BadgeMaterial,
  BadgesService,
} from '../../../services/badges.service';
import { MATERIALS, measureKey } from '../badges-view';
import {
  BADGE_LEVELS_MAX,
  BADGE_NAME_MAX,
  LevelRow,
  achievementPayload,
  levelProblems,
  levelRows,
  newLevel,
} from './badge-admin';
import { BadgeImageFieldComponent } from './badge-image-field.component';
import { ConfirmService } from '../../../components/confirm-dialog/confirm.service';

const MEASURES: AchievementMeasure[] = [
  'TRAININGS',
  'WEEK_STREAK',
  'BOOKINGS_KEPT',
  'MONTHLY_WINS',
];

/**
 * An achievement (`/badges/catalogue/achievements/new` and `/:id`, ADMIN): name, what it counts
 * (fixed once created), active, and its levels in order (threshold and material), each with its
 * artwork once saved. Delete (after a confirmation) while nobody has earned it.
 */
@Component({
  selector: 'app-achievement-edit',
  standalone: true,
  imports: [
    TranslocoPipe,
    UiMessagePipe,
    EnumLabelPipe,
    IconComponent,
    PageHeaderComponent,
    BadgeImageFieldComponent,
  ],
  templateUrl: './achievement-edit.component.html',
  styleUrl: './achievement-edit.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AchievementEditComponent implements OnInit {
  private readonly confirmService = inject(ConfirmService);
  private readonly badges = inject(BadgesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);

  readonly measures = MEASURES;
  readonly materials = MATERIALS;
  readonly measureKey = measureKey;
  readonly nameMax = BADGE_NAME_MAX;
  readonly levelsMax = BADGE_LEVELS_MAX;

  id: string | null = null;
  saved: AdminAchievement | null = null;
  loading = false;
  loadError: UiMessage | null = null;
  errorMessage: UiMessage | null = null;
  saving = false;
  imageBusy = false;
  submitted = false;

  name = '';
  measure: AchievementMeasure = 'TRAININGS';
  isActive = true;
  rows: LevelRow[] = [newLevel([])];

  ngOnInit(): void {
    this.id = this.route.snapshot.paramMap.get('id');
    if (this.id) this.load(this.id);
  }

  private load(id: string): void {
    this.loading = true;
    this.cdr.detectChanges();
    this.badges.catalogue().subscribe({
      next: (catalogue) => {
        const found = catalogue.achievements.find((a) => a.id === id) ?? null;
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

  private fill(a: AdminAchievement): void {
    this.saved = a;
    this.name = a.name;
    this.measure = a.measure;
    this.isActive = a.isActive;
    this.rows = levelRows(a);
  }

  /** Someone earned it: it can't be deleted, only made inactive. */
  get hasEarners(): boolean {
    return !!this.saved?.levels.some((l) => l.earnedCount > 0);
  }

  get nameProblem(): 'required' | 'length' | null {
    const name = this.name.trim();
    if (!name) return 'required';
    return name.length > BADGE_NAME_MAX ? 'length' : null;
  }

  get problems() {
    return levelProblems(this.rows);
  }

  get invalid(): boolean {
    return !!this.nameProblem || this.problems.some((p) => p !== null);
  }

  setThreshold(row: LevelRow, value: string): void {
    row.threshold = value === '' ? null : Number(value);
  }

  setMaterial(row: LevelRow, value: string): void {
    row.material = value as BadgeMaterial;
  }

  addLevel(): void {
    if (this.rows.length < BADGE_LEVELS_MAX) {
      this.rows = [...this.rows, newLevel(this.rows)];
    }
  }

  removeLevel(index: number): void {
    this.rows = this.rows.filter((_, i) => i !== index);
  }

  /** A level that someone earned can't be removed (only from the end, and only unearned ones). */
  canRemove(index: number): boolean {
    return (
      this.rows.length > 1 &&
      index === this.rows.length - 1 &&
      this.rows[index].earnedCount === 0
    );
  }

  save(): void {
    this.submitted = true;
    if (this.invalid || this.saving) {
      this.cdr.detectChanges();
      return;
    }
    const payload = achievementPayload(this.name, this.isActive, this.rows);
    this.saving = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    const request: Observable<AdminAchievement> = this.saved
      ? this.badges.updateAchievement(this.saved.id, payload)
      : this.badges.createAchievement({ ...payload, measure: this.measure });
    request.subscribe({
      next: (a) => {
        this.saving = false;
        if (this.saved) {
          this.fill(a);
          this.cdr.detectChanges();
          void this.router.navigate(['/badges/catalogue']);
        } else {
          // Created: its page, where the artwork can be added.
          void this.router.navigate(['/badges/catalogue/achievements', a.id], {
            replaceUrl: true,
          });
        }
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'badges.admin.saveError');
        this.saving = false;
        this.cdr.detectChanges();
      },
    });
  }

  async remove(): Promise<void> {
    const saved = this.saved;
    if (!saved) return;
    const confirmed = await this.confirmService.ask({
      title: this.language.t('badges.admin.confirmDeleteTitle'),
      message: this.language.t('badges.admin.confirmDelete', {
        name: saved.name,
      }),
      confirm: this.language.t('common.delete'),
    });
    if (!confirmed) {
      return;
    }
    this.saving = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.badges.deleteAchievement(saved.id).subscribe({
      next: () => {
        this.saving = false;
        void this.router.navigate(['/badges/catalogue']);
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'badges.admin.deleteError');
        this.saving = false;
        this.cdr.detectChanges();
      },
    });
  }

  upload(level: number | null, file: File): void {
    this.image(
      this.badges.setImage<AdminAchievement>(this.saved!.id, level, file),
    );
  }

  removeImage(level: number | null): void {
    this.image(
      this.badges.removeImage<AdminAchievement>(this.saved!.id, level),
    );
  }

  private image(request: Observable<AdminAchievement>): void {
    this.imageBusy = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    request.subscribe({
      next: (a) => {
        // Keep unsaved edits of the levels; take only the artwork.
        this.saved = a;
        for (const row of this.rows) {
          row.imageUrl =
            a.levels.find((l) => l.level === row.level)?.imageUrl ?? null;
        }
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

  levelLabel(row: LevelRow, index: number): string {
    return this.language.t('badges.admin.levelLabel', {
      name: this.name.trim() || this.saved?.name || '',
      level: index + 1,
    });
  }
}
