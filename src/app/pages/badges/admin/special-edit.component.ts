import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { AvatarComponent } from '../../../components/avatar/avatar.component';
import { ChipComponent } from '../../../components/chip/chip.component';
import { IconComponent } from '../../../components/icon/icon.component';
import { PageHeaderComponent } from '../../../components/page-header/page-header.component';
import { LanguageService } from '../../../i18n/language.service';
import { LocaleFormatService } from '../../../i18n/locale-format.service';
import {
  UiMessage,
  apiErrorMessage,
  i18nMessage,
} from '../../../i18n/ui-message';
import { UiMessagePipe } from '../../../i18n/ui-message.pipe';
import {
  AdminSpecialBadgeDetails,
  BadgesService,
  SpecialAward,
} from '../../../services/badges.service';
import {
  BADGE_NAME_MAX,
  SPECIAL_DESCRIPTION_MAX,
  specialPayload,
  specialProblems,
} from './badge-admin';
import { BadgeImageFieldComponent } from './badge-image-field.component';
import { ConfirmService } from '../../../components/confirm-dialog/confirm.service';

/**
 * A special badge (`/badges/catalogue/special/new`, `/:id`, ADMIN): its name, description and
 * whether it can be awarded; once saved, its artwork and who it was awarded to, with "Award this
 * badge" and taking back an award nobody claimed yet. Delete only while never awarded.
 */
@Component({
  selector: 'app-special-edit',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    AvatarComponent,
    ChipComponent,
    IconComponent,
    PageHeaderComponent,
    BadgeImageFieldComponent,
  ],
  templateUrl: './special-edit.component.html',
  styleUrl: './special-edit.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SpecialEditComponent implements OnInit {
  private readonly confirmService = inject(ConfirmService);
  private readonly badges = inject(BadgesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);

  readonly nameMax = BADGE_NAME_MAX;
  readonly descriptionMax = SPECIAL_DESCRIPTION_MAX;

  badge: AdminSpecialBadgeDetails | null = null;
  isNew = true;
  loading = false;
  loadError: UiMessage | null = null;
  errorMessage: UiMessage | null = null;
  /** A failed take-back or delete, shown above the awards. */
  awardsError: UiMessage | null = null;
  saving = false;
  imageBusy = false;
  revoking: string | null = null;
  submitted = false;

  name = '';
  description = '';
  isActive = true;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.isNew = false;
    this.loading = true;
    this.badges.getSpecial(id).subscribe({
      next: (badge) => {
        this.fill(badge);
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.loadError =
          (error as { status?: number })?.status === 404
            ? i18nMessage('badges.admin.notFound')
            : apiErrorMessage(error, 'badges.admin.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  private fill(badge: AdminSpecialBadgeDetails): void {
    this.badge = badge;
    this.name = badge.name;
    this.description = badge.description;
    this.isActive = badge.isActive;
  }

  get problems(): { name: boolean; description: boolean } {
    return specialProblems(this.name, this.description);
  }

  save(): void {
    if (this.saving) return;
    this.submitted = true;
    const problems = this.problems;
    if (problems.name || problems.description) {
      this.cdr.detectChanges();
      return;
    }
    this.saving = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    const payload = specialPayload(this.name, this.description, this.isActive);
    const request = this.badge
      ? this.badges.updateSpecial(this.badge.id, payload)
      : this.badges.createSpecial(payload);
    request.subscribe({
      next: (badge) => {
        this.saving = false;
        if (this.isNew) {
          // Its page, where the artwork is added and the badge awarded.
          void this.router.navigate(['/badges/catalogue/special', badge.id], {
            replaceUrl: true,
          });
          return;
        }
        void this.router.navigate(['/badges/catalogue'], {
          queryParams: { tab: 'special' },
        });
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'badges.admin.saveError');
        this.saving = false;
        this.cdr.detectChanges();
      },
    });
  }

  async delete(): Promise<void> {
    const badge = this.badge;
    if (!badge || badge.awardedCount || this.saving) return;
    const confirmed = await this.confirmService.ask({
      title: this.language.t('badges.admin.special.deleteConfirmTitle'),
      message: this.language.t('badges.admin.special.deleteConfirm', {
        name: badge.name,
      }),
      confirm: this.language.t('common.delete'),
    });
    if (!confirmed || this.saving) {
      return;
    }
    this.saving = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.badges.deleteSpecial(badge.id).subscribe({
      next: () => {
        this.saving = false;
        void this.router.navigate(['/badges/catalogue'], {
          queryParams: { tab: 'special' },
        });
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(
          error,
          'badges.admin.special.deleteError',
        );
        this.saving = false;
        this.cdr.detectChanges();
      },
    });
  }

  /** Takes back an award the trainee hasn't claimed yet, after asking. */
  async revoke(award: SpecialAward): Promise<void> {
    const badge = this.badge;
    if (!badge || award.claimedAt || this.revoking) return;
    const confirmed = await this.confirmService.ask({
      title: this.language.t('badges.admin.special.revokeConfirmTitle'),
      message: this.language.t('badges.admin.special.revokeConfirm', {
        name: badge.name,
        trainee: award.trainee.name,
      }),
      confirm: this.language.t('badges.admin.special.revokeConfirmAction'),
    });
    if (!confirmed || this.revoking) {
      return;
    }
    this.revoking = award.id;
    this.awardsError = null;
    this.cdr.detectChanges();
    this.badges.revokeAward(award.id).subscribe({
      next: () => {
        const awards = badge.awards.filter((a) => a.id !== award.id);
        this.badge = { ...badge, awards, awardedCount: awards.length };
        this.revoking = null;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.awardsError = apiErrorMessage(
          error,
          'badges.admin.special.revokeError',
        );
        this.revoking = null;
        this.cdr.detectChanges();
      },
    });
  }

  /** "Awarded on 3 Dec 2026 by Coach Iva" (the giver left out when unknown). */
  awardedLine(award: SpecialAward): string {
    const date = this.format.date(award.awardedAt);
    const by = award.awardedBy?.name;
    return by
      ? this.language.t('badges.admin.special.awardedOnBy', { date, name: by })
      : this.language.t('badges.admin.special.awardedOn', { date });
  }

  upload(file: File): void {
    this.image(
      this.badges.setImage<AdminSpecialBadgeDetails>(
        this.badge!.id,
        null,
        file,
      ),
    );
  }

  removeImage(): void {
    this.image(
      this.badges.removeImage<AdminSpecialBadgeDetails>(this.badge!.id, null),
    );
  }

  private image(request: Observable<AdminSpecialBadgeDetails>): void {
    this.imageBusy = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    request.subscribe({
      next: (b) => {
        this.badge = { ...this.badge!, imageUrl: b.imageUrl };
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
