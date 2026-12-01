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
import { LocaleFormatService } from '../../../i18n/locale-format.service';
import { UiMessage, apiErrorMessage } from '../../../i18n/ui-message';
import { UiMessagePipe } from '../../../i18n/ui-message.pipe';
import {
  AdminMonth,
  AdminYear,
  BadgeCatalogue,
  BadgesService,
} from '../../../services/badges.service';
import { measureKey } from '../badges-view';
import { monthsInOrder, steadyTarget } from './badge-admin';

type Tab = 'achievements' | 'months';

/**
 * The admin's badges (`/badges/catalogue`, ADMIN): the achievements with their levels, and the
 * months' challenges with their target rules and artwork (`?tab=months`, the entry replaced).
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

  loading = true;
  errorMessage: UiMessage | null = null;
  catalogue: BadgeCatalogue | null = null;
  tab: Tab = 'achievements';

  readonly measureKey = measureKey;
  readonly tabOptions: SegmentedOption[] = [
    { value: 'achievements', label: 'badges.admin.tabs.achievements' },
    { value: 'months', label: 'badges.admin.tabs.months' },
  ];

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.tab = params.get('tab') === 'months' ? 'months' : 'achievements';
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

  get months(): AdminMonth[] {
    return this.catalogue ? monthsInOrder(this.catalogue.months) : [];
  }

  setTab(value: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: value === 'months' ? 'months' : null },
      replaceUrl: true,
    });
  }

  monthTitle(m: AdminMonth): string {
    return this.format.monthYear(
      `${m.year}-${String(m.month).padStart(2, '0')}-01T12:00:00`,
    );
  }
}
