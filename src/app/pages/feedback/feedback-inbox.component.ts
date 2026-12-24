import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subscription } from 'rxjs';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { ChipComponent } from '../../components/chip/chip.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { IconComponent } from '../../components/icon/icon.component';
import { ListRowComponent } from '../../components/list-row/list-row.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import {
  DEFAULT_PAGE_SIZE,
  clampPage,
  pageOffset,
  pageRange,
  parsePage,
  parsePageSize,
} from '../../components/pagination/pagination';
import { PaginationComponent } from '../../components/pagination/pagination.component';
import {
  SegmentedControlComponent,
  SegmentedOption,
} from '../../components/segmented-control/segmented-control.component';
import { SkeletonListComponent } from '../../components/skeleton-list/skeleton-list.component';
import { EnumLabelPipe } from '../../i18n/enum-label.pipe';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { FeedbackItem, FeedbackService } from '../../services/feedback.service';
import {
  FeedbackFilter,
  feedbackTone,
  filterStatus,
  parseFilter,
} from './feedback-view';

/**
 * The admins' feedback inbox: everyone's feedback, newest first, by status (new by default), paged
 * by the API. The filter, page and page size are kept in the address (`?status=`, `?page=`,
 * `?size=`, the defaults left out, replacing the entry), so going back from an item returns to the
 * same rows.
 */
@Component({
  selector: 'app-feedback-inbox',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    EnumLabelPipe,
    UiMessagePipe,
    AvatarComponent,
    ChipComponent,
    EmptyStateComponent,
    IconComponent,
    ListRowComponent,
    PageHeaderComponent,
    PaginationComponent,
    SegmentedControlComponent,
    SkeletonListComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './feedback-inbox.component.html',
  styleUrl: './feedback-inbox.component.scss',
})
export class FeedbackInboxComponent implements OnInit {
  private readonly feedback = inject(FeedbackService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(LanguageService);
  readonly format = inject(LocaleFormatService);
  readonly tone = feedbackTone;

  readonly filterOptions: SegmentedOption<FeedbackFilter>[] = [
    { value: 'new', label: 'feedback.inbox.filter.new' },
    { value: 'addressed', label: 'feedback.inbox.filter.addressed' },
    { value: 'declined', label: 'feedback.inbox.filter.declined' },
    { value: 'all', label: 'common.all' },
  ];
  filter: FeedbackFilter = 'new';
  page = 1;
  pageSize = DEFAULT_PAGE_SIZE;

  rows: FeedbackItem[] = [];
  total = 0;
  /** The page and page size of the rows shown, which a failed page keeps. */
  private shownPage = 1;
  private shownPageSize = DEFAULT_PAGE_SIZE;
  private shownFilter: FeedbackFilter = 'new';

  /** Nothing to show yet (the first load, another filter): the skeleton. */
  loading = true;
  /** Another page of the same filter on its way: the shown rows stay. */
  updating = false;
  errorMessage: UiMessage | null = null;
  pageErrorMessage: UiMessage | null = null;

  @ViewChild('listTop') private listTop?: ElementRef<HTMLElement>;
  private request?: Subscription;
  private scrollPending = false;
  private paramsApplied = false;

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.applyParams(params));
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
  }

  private applyParams(params: ParamMap): void {
    this.filter = parseFilter(params.get('status'));
    this.page = parsePage(params.get('page'));
    this.pageSize = parsePageSize(params.get('size'));
    this.load();
    // The first call comes from ngOnInit, which the first check follows anyway.
    if (this.paramsApplied) this.changeDetector.detectChanges();
    this.paramsApplied = true;
  }

  load(): void {
    this.request?.unsubscribe();
    const { filter, page, pageSize } = this;
    // Another filter's rows would pass for this one's.
    const keep =
      !this.loading && !this.errorMessage && filter === this.shownFilter;
    this.loading = !keep;
    this.updating = keep;
    this.errorMessage = null;
    this.pageErrorMessage = null;

    this.request = this.feedback
      .list({
        status: filterStatus(filter),
        offset: pageOffset(page, pageSize),
        limit: pageSize,
      })
      .subscribe({
        next: (answer) => {
          // A page past the end (an old link, or items closed since): show the last one instead.
          const last = clampPage(page, answer.total, pageSize);
          if (!answer.rows.length && last < page) {
            this.goTo({ page: last });
            return;
          }
          this.rows = answer.rows;
          this.total = answer.total;
          this.shownPage = page;
          this.shownPageSize = pageSize;
          this.shownFilter = filter;
          this.loading = false;
          this.updating = false;
          this.changeDetector.detectChanges();
          this.scrollToList();
        },
        error: (error: unknown) => {
          const message = apiErrorMessage(error, 'feedback.inbox.loadError');
          if (keep) this.pageErrorMessage = message;
          else this.errorMessage = message;
          this.loading = false;
          this.updating = false;
          this.changeDetector.detectChanges();
        },
      });
  }

  changeFilter(filter: FeedbackFilter): void {
    this.goTo({ filter, page: 1 });
  }

  changePage(page: number): void {
    this.scrollPending = true;
    // After a failed page size, the controls show the size of the rows shown: page in it.
    this.goTo(
      this.pageErrorMessage ? { page, size: this.shownPageSize } : { page },
    );
  }

  changePageSize(size: number): void {
    this.goTo({ size, page: 1 });
  }

  /** The page the controls show: after a failed one, the page whose rows are still shown. */
  get pagerPage(): number {
    return this.pageErrorMessage ? this.shownPage : this.page;
  }

  get pagerPageSize(): number {
    return this.pageErrorMessage ? this.shownPageSize : this.pageSize;
  }

  /** "1–50 of 120", or null while there is nothing to count. */
  get shownRange(): string | null {
    if (this.loading || this.errorMessage || !this.total) return null;
    const range = pageRange(this.shownPage, this.shownPageSize, this.total);
    return this.i18n.t('feedback.inbox.range', {
      from: this.format.number(range.from),
      to: this.format.number(range.to),
      total: this.format.number(this.total),
    });
  }

  private goTo(changes: {
    filter?: FeedbackFilter;
    page?: number;
    size?: number;
  }): void {
    const next = {
      filter: this.filter,
      page: this.page,
      size: this.pageSize,
      ...changes,
    };
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        status: next.filter === 'new' ? null : next.filter,
        page: next.page > 1 ? next.page : null,
        size: next.size === DEFAULT_PAGE_SIZE ? null : next.size,
      },
    });
  }

  /** After a page change, brings the top of the list into view when it is scrolled past. */
  private scrollToList(): void {
    if (!this.scrollPending) return;
    this.scrollPending = false;
    const top = this.listTop?.nativeElement;
    if (top && top.getBoundingClientRect().top < 0) {
      top.scrollIntoView?.({ block: 'start' });
    }
  }
}
