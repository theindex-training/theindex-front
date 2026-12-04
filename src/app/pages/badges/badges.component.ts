import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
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
  GrandSlam,
  MonthlyChallenge,
  SpecialBadge,
} from '../../services/badges.service';
import { BadgeRevealComponent } from './badge-reveal.component';
import { SpecialBadgesComponent } from './special-badges.component';
import {
  ClaimItem,
  GoalTexts,
  claimQueue,
  earnedHighestFirst,
  goalCount,
  goalTexts,
  grandSlamCurrent,
  grandSlamMissed,
  levelProgress,
  markClaimed,
  measureKey,
  monthProgress,
  topLevel,
  withSpecial,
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
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    EnumLabelPipe,
    BadgeArtComponent,
    BadgeRevealComponent,
    SpecialBadgesComponent,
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
  /** The special badge being shared on the feed, if any. */
  sharingId: string | null = null;
  /** Why the last share failed: the trainee shares badges with nobody, or the API's error. */
  shareProblem: 'notShared' | UiMessage | null = null;

  readonly measureKey = measureKey;
  readonly levelProgress = levelProgress;
  readonly topLevel = topLevel;
  readonly earnedHighestFirst = earnedHighestFirst;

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

  goalTexts(c: MonthlyChallenge): GoalTexts {
    return goalTexts(c, this.t, new Date());
  }

  goalCount(c: MonthlyChallenge): string {
    return goalCount(c, this.t);
  }

  /** "March" for a Grand Slam's month. */
  monthName(year: number, month: number): string {
    return this.format.custom(this.monthDay(year, month), 'LLLL');
  }

  /** "Mar" for a Grand Slam's month slot. */
  shortMonth(year: number, month: number): string {
    return this.format.custom(this.monthDay(year, month), 'LLL');
  }

  /** Where a Grand Slam stands: won, on track (this month keeps it alive) or out of reach. */
  slamStatus(g: GrandSlam): string {
    if (g.status === 'WON' && g.earned) {
      return this.t('badges.grandSlam.won', {
        date: this.date(g.earned.earnedAt),
      });
    }
    if (g.status === 'OUT_OF_REACH') {
      const missed = grandSlamMissed(g);
      return this.t('badges.grandSlam.outOfReach', {
        year: g.year,
        month: missed ? this.monthName(g.year, missed) : '',
      });
    }
    const current = grandSlamCurrent(g);
    return current
      ? this.t('badges.grandSlam.onTrack', {
          won: g.won,
          total: g.total,
          month: this.monthName(g.year, current),
        })
      : this.t('badges.grandSlam.onTrackNoCurrent', {
          won: g.won,
          total: g.total,
        });
  }

  private monthDay(year: number, month: number): string {
    return `${year}-${String(month).padStart(2, '0')}-01T12:00:00`;
  }

  private readonly t = (key: string, params?: Record<string, unknown>) =>
    this.language.t(key, params);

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

  claimSpecial(special: SpecialBadge): void {
    const item = this.itemFor(special.id);
    if (item) this.claimOne(item);
  }

  /** Shares a claimed special badge on the feed (claiming never does). */
  share(special: SpecialBadge): void {
    if (this.sharingId) return;
    this.sharingId = special.id;
    this.shareProblem = null;
    this.cdr.detectChanges();
    this.badges.share(special.id).subscribe({
      next: (changed) => {
        this.sharingId = null;
        this.onShared(changed);
      },
      error: (error: unknown) => {
        const code = (error as { error?: { error?: unknown } })?.error?.error;
        this.shareProblem =
          code === 'BADGES_NOT_SHARED'
            ? 'notShared'
            : apiErrorMessage(error, 'badges.special.shareError');
        this.sharingId = null;
        this.cdr.detectChanges();
      },
    });
  }

  /** A special badge shared here or from the reveal. */
  onShared(changed: SpecialBadge): void {
    if (this.overview) this.overview = withSpecial(this.overview, changed);
    this.cdr.detectChanges();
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
