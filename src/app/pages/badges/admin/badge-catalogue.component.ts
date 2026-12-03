import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { BadgeArtComponent } from '../../../components/badge-art/badge-art.component';
import { ChipComponent } from '../../../components/chip/chip.component';
import { EmptyStateComponent } from '../../../components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../../components/page-header/page-header.component';
import {
  SegmentedControlComponent,
  SegmentedOption,
} from '../../../components/segmented-control/segmented-control.component';
import { SkeletonListComponent } from '../../../components/skeleton-list/skeleton-list.component';
import { EnumLabelPipe } from '../../../i18n/enum-label.pipe';
import { LanguageService } from '../../../i18n/language.service';
import { LocaleFormatService } from '../../../i18n/locale-format.service';
import { UiMessage, apiErrorMessage } from '../../../i18n/ui-message';
import { UiMessagePipe } from '../../../i18n/ui-message.pipe';
import {
  AdminMonth,
  AdminSpecialBadge,
  AdminYear,
  BadgeCatalogue,
  BadgesService,
} from '../../../services/badges.service';
import { measureKey } from '../badges-view';
import { monthsInOrder, steadyTarget } from './badge-admin';

type Tab = 'achievements' | 'months' | 'special';

/**
 * The admin's badges (`/badges/catalogue`, ADMIN): the achievements with their levels, the months'
 * challenges with their target rules and artwork (`?tab=months`), and the special badges admins
 * award (`?tab=special`); the tab replaces the entry.
 */
@Component({
  selector: 'app-badge-catalogue',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    EnumLabelPipe,
    BadgeArtComponent,
    ChipComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    SegmentedControlComponent,
    SkeletonListComponent,
  ],
  templateUrl: './badge-catalogue.component.html',
  styleUrl: './badge-catalogue.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class BadgeCatalogueComponent implements OnInit {
  private readonly badges = inject(BadgesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly format = inject(LocaleFormatService);
  private readonly language = inject(LanguageService);

  loading = true;
  errorMessage: UiMessage | null = null;
  catalogue: BadgeCatalogue | null = null;
  tab: Tab = 'achievements';

  readonly measureKey = measureKey;
  readonly tabOptions: SegmentedOption[] = [
    { value: 'achievements', label: 'badges.admin.tabs.achievements' },
    { value: 'months', label: 'badges.admin.tabs.months' },
    { value: 'special', label: 'badges.admin.tabs.special' },
  ];

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const tab = params.get('tab');
        this.tab = tab === 'months' || tab === 'special' ? tab : 'achievements';
        this.cdr.detectChanges();
      });
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.badges.catalogue().subscribe({
      next: (catalogue) => {
        this.catalogue = catalogue;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'badges.admin.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  /** This month, then the coming ones in order, then the past ones. */
  readonly steadyTarget = steadyTarget;

  /** The Grand Slams, latest year first. */
  get years(): AdminYear[] {
    return [...(this.catalogue?.years ?? [])].sort((a, b) => b.year - a.year);
  }

  get special(): AdminSpecialBadge[] {
    return this.catalogue?.special ?? [];
  }

  /** The header's create action: a new achievement or special badge. */
  get action(): { label: string; link: string } | undefined {
    if (this.tab === 'achievements') {
      return {
        label: this.language.t('badges.admin.newAchievement'),
        link: '/badges/catalogue/achievements/new',
      };
    }
    if (this.tab === 'special') {
      return {
        label: this.language.t('badges.admin.special.new'),
        link: '/badges/catalogue/special/new',
      };
    }
    return undefined;
  }

  get months(): AdminMonth[] {
    return this.catalogue ? monthsInOrder(this.catalogue.months) : [];
  }

  setTab(value: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        tab: value === 'months' || value === 'special' ? value : null,
      },
      replaceUrl: true,
    });
  }

  monthTitle(m: AdminMonth): string {
    return this.format.monthYear(
      `${m.year}-${String(m.month).padStart(2, '0')}-01T12:00:00`,
    );
  }
}
