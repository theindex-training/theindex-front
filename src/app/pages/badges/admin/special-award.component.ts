import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { forkJoin } from 'rxjs';
import { AvatarComponent } from '../../../components/avatar/avatar.component';
import { BadgeArtComponent } from '../../../components/badge-art/badge-art.component';
import { ChipComponent } from '../../../components/chip/chip.component';
import { EmptyStateComponent } from '../../../components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../../components/page-header/page-header.component';
import { SearchFieldComponent } from '../../../components/search-field/search-field.component';
import { SkeletonListComponent } from '../../../components/skeleton-list/skeleton-list.component';
import {
  UiMessage,
  apiErrorMessage,
  i18nMessage,
} from '../../../i18n/ui-message';
import { UiMessagePipe } from '../../../i18n/ui-message.pipe';
import {
  AdminSpecialBadgeDetails,
  BadgesService,
} from '../../../services/badges.service';
import {
  TraineeProfile,
  TraineesService,
} from '../../../services/trainees.service';
import {
  AWARD_NOTE_MAX,
  AwardCandidate,
  awardCandidates,
  awardPayload,
  cleanText,
} from './badge-admin';

/**
 * Awarding a special badge (`/badges/catalogue/special/:id/award`, ADMIN): the active trainees,
 * searched by name, one picked (those who have it already can't be), an optional note to them,
 * then Award. Back to the badge's page once awarded.
 */
@Component({
  selector: 'app-special-award',
  standalone: true,
  imports: [
    TranslocoPipe,
    UiMessagePipe,
    AvatarComponent,
    BadgeArtComponent,
    ChipComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    SearchFieldComponent,
    SkeletonListComponent,
  ],
  templateUrl: './special-award.component.html',
  styleUrl: './special-award.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SpecialAwardComponent implements OnInit {
  private readonly badges = inject(BadgesService);
  private readonly trainees = inject(TraineesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly noteMax = AWARD_NOTE_MAX;

  badge: AdminSpecialBadgeDetails | null = null;
  people: TraineeProfile[] = [];
  loading = true;
  loadError: UiMessage | null = null;
  errorMessage: UiMessage | null = null;
  saving = false;

  term = '';
  selectedId: string | null = null;
  note = '';

  get badgeLink(): string[] {
    return [
      '/badges/catalogue/special',
      this.route.snapshot.paramMap.get('id') ?? '',
    ];
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.loading = true;
    this.loadError = null;
    this.cdr.detectChanges();
    forkJoin({
      badge: this.badges.getSpecial(id),
      people: this.trainees.list(true),
    }).subscribe({
      next: ({ badge, people }) => {
        this.badge = badge;
        this.people = people;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.loadError =
          (error as { status?: number })?.status === 404
            ? i18nMessage('badges.admin.notFound')
            : apiErrorMessage(error, 'badges.admin.special.award.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  get candidates(): AwardCandidate[] {
    return awardCandidates(this.people, this.badge?.awards ?? [], this.term);
  }

  get selected(): TraineeProfile | null {
    return this.people.find((p) => p.id === this.selectedId) ?? null;
  }

  get noteLength(): number {
    return cleanText(this.note).length;
  }

  get noteTooLong(): boolean {
    return this.noteLength > AWARD_NOTE_MAX;
  }

  pick(id: string): void {
    this.selectedId = id;
    this.errorMessage = null;
    this.cdr.detectChanges();
  }

  award(): void {
    const badge = this.badge;
    const trainee = this.selected;
    if (!badge || !trainee || this.saving || this.noteTooLong) return;
    this.saving = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.badges.award(badge.id, awardPayload(trainee.id, this.note)).subscribe({
      next: () => {
        this.saving = false;
        void this.router.navigate(['/badges/catalogue/special', badge.id]);
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(
          error,
          'badges.admin.special.award.error',
        );
        this.saving = false;
        this.cdr.detectChanges();
      },
    });
  }
}
