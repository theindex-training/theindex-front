import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { BadgeArtComponent } from '../../components/badge-art/badge-art.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { SkeletonListComponent } from '../../components/skeleton-list/skeleton-list.component';
import { EnumLabelPipe } from '../../i18n/enum-label.pipe';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import {
  Achievement,
  AchievementLevel,
  BadgesOverview,
  BadgesService,
  MonthlyChallenge,
} from '../../services/badges.service';
import { BadgeRevealComponent } from './badge-reveal.component';
import {
  ClaimItem,
  claimQueue,
  levelProgress,
  markClaimed,
  measureKey,
  monthProgress,
  topLevel,
} from './badges-view';

/**
 * A trainee's badges (`/badges`, TRAINEE): what waits to be claimed, this month's challenge with
 * its personal target, the achievements with their levels and the months won. Claiming opens the
 * reveal (`app-badge-reveal`); "Claim all" reveals them one after another.
 */
@Component({
  selector: 'app-badges',
  standalone: true,
  imports: [
    TranslocoPipe,
    UiMessagePipe,
    EnumLabelPipe,
    BadgeArtComponent,
    BadgeRevealComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    SkeletonListComponent,
  ],
  templateUrl: './badges.component.html',
  styleUrl: './badges.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class BadgesComponent implements OnInit {
  private readonly badges = inject(BadgesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly language = inject(LanguageService);
  readonly format = inject(LocaleFormatService);

  @ViewChild(BadgeRevealComponent) reveal?: BadgeRevealComponent;

  loading = true;
  errorMessage: UiMessage | null = null;
  /** A failed claim: the page stays. */
  claimError: UiMessage | null = null;
  claiming = false;
  overview: BadgesOverview | null = null;

  readonly measureKey = measureKey;
  readonly levelProgress = levelProgress;
  readonly topLevel = topLevel;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.badges.mine().subscribe({
      next: (overview) => {
        this.overview = overview;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'badges.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  get queue(): ClaimItem[] {
    return this.overview ? claimQueue(this.overview) : [];
  }

  /** The months before this one (this month has its own card). */
  get pastMonths(): MonthlyChallenge[] {
    const current = this.overview?.month?.badgeId;
    return (this.overview?.months ?? []).filter((m) => m.badgeId !== current);
  }

  monthTitle(c: MonthlyChallenge): string {
    return this.format.monthYear(
      `${c.year}-${String(c.month).padStart(2, '0')}-01T12:00:00`,
    );
  }

  progress(c: MonthlyChallenge) {
    return monthProgress(c, new Date());
  }

  date(value: string): string {
    return this.format.date(value);
  }

  /** "50 trainings" / "8 weeks in a row" for a level. */
  levelText(a: Achievement, level: AchievementLevel): string {
    return this.language.t(`${measureKey(a.measure)}.count`, {
      count: level.threshold,
    });
  }

  /** Claims one badge (an unclaimed level or month), then reveals it. */
  claimOne(item: ClaimItem): void {
    this.claim(
      [item],
      () => this.badges.claim(item.id),
      (r) => [r],
    );
  }

  claimAll(): void {
    const items = this.queue;
    if (!items.length) return;
    this.claim(
      items,
      () => this.badges.claimAll(),
      (r) => r.claimed,
    );
  }

  /** The claim item of an earned, unclaimed level or month, for its own button. */
  itemFor(id: string | undefined): ClaimItem | null {
    return this.queue.find((q) => q.id === id) ?? null;
  }

  private claim<R>(
    items: ClaimItem[],
    request: () => Observable<R>,
    claimed: (response: R) => { id: string; claimedAt: string | null }[],
  ): void {
    if (this.claiming) return;
    this.claiming = true;
    this.claimError = null;
    this.cdr.detectChanges();
    request().subscribe({
      next: (response) => {
        this.overview = markClaimed(this.overview!, claimed(response));
        this.claiming = false;
        this.cdr.detectChanges();
        this.reveal?.open(items);
      },
      error: (error: unknown) => {
        this.claimError = apiErrorMessage(error, 'badges.claimError');
        this.claiming = false;
        this.cdr.detectChanges();
      },
    });
  }
}
