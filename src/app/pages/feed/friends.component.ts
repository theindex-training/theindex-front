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
import { Observable, Subject, Subscription, debounceTime } from 'rxjs';
import {
  ActionMenuComponent,
  ActionMenuItem,
} from '../../components/action-menu/action-menu.component';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { SearchFieldComponent } from '../../components/search-field/search-field.component';
import {
  SegmentedControlComponent,
  SegmentedOption,
} from '../../components/segmented-control/segmented-control.component';
import { SkeletonListComponent } from '../../components/skeleton-list/skeleton-list.component';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { FeedMember } from '../../services/feed.service';
import {
  DirectoryRow,
  FriendSuggestion,
  FriendsOverview,
  FriendsService,
  RelationChange,
} from '../../services/friends.service';
import { FriendAction, FriendButtonComponent } from './friend-button.component';
import {
  DIRECTORY_PAGE_SIZE,
  DIRECTORY_SEARCH_DELAY_MS,
  FriendsTab,
  parseFriendsTab,
  withRelation,
} from './friends-view';
import { ConfirmService } from '../../components/confirm-dialog/confirm.service';

/**
 * Friends in the feed (`/feed/friends`, members): three tabs (`?tab=`, the entry replaced). Friends
 * lists them by name, with Unfriend; Requests has the requests waiting for an answer (Accept,
 * Decline: silent) and those sent (Withdraw); Find has the suggestions ("You trained together N
 * times", Add friend or Not now) and the directory of members who share, searched by name, with
 * "Show more".
 */
@Component({
  selector: 'app-friends',
  standalone: true,
  imports: [
    ActionMenuComponent,
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    AvatarComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    SearchFieldComponent,
    SegmentedControlComponent,
    SkeletonListComponent,
    FriendButtonComponent,
  ],
  templateUrl: './friends.component.html',
  styleUrl: './friends.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FriendsComponent implements OnInit {
  private readonly confirmService = inject(ConfirmService);
  private readonly friends = inject(FriendsService);
  private readonly language = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  tab: FriendsTab = 'friends';
  overview: FriendsOverview | null = null;
  loading = true;
  errorMessage: UiMessage | null = null;
  /** A failed action: the lists stay. */
  actionError: UiMessage | null = null;
  /** The member an action is being sent for. */
  busyId: string | null = null;

  suggestions: FriendSuggestion[] = [];
  term = '';
  directory: DirectoryRow[] = [];
  directoryTotal = 0;
  directoryLoading = false;
  directoryLoaded = false;
  directoryError: UiMessage | null = null;
  loadingMore = false;

  private readonly search$ = new Subject<void>();
  private directoryRequest?: Subscription;
  private tabOptionsKey = '';
  private tabOptionsCache: SegmentedOption<FriendsTab>[] = [];

  /** Friends / Requests / Find, with how many friends and waiting requests (cached). */
  get tabOptions(): SegmentedOption<FriendsTab>[] {
    const friends = this.overview?.friends.length ?? null;
    const waiting = this.overview?.incoming.length ?? null;
    const key = `${this.language.lang()}|${friends}|${waiting}`;
    if (key !== this.tabOptionsKey) {
      this.tabOptionsKey = key;
      this.tabOptionsCache = [
        {
          value: 'friends',
          label: this.label('feed.friends.tabs.friends', friends),
        },
        {
          value: 'requests',
          label: this.label('feed.friends.tabs.requests', waiting),
        },
        { value: 'find', label: this.language.t('feed.friends.tabs.find') },
      ];
    }
    return this.tabOptionsCache;
  }

  ngOnInit(): void {
    this.search$
      .pipe(
        debounceTime(DIRECTORY_SEARCH_DELAY_MS),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.loadDirectory());
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.tab = parseFriendsTab(params.get('tab'));
        this.actionError = null;
        if (this.tab === 'find' && !this.directoryLoaded) this.openFind();
        this.cdr.detectChanges();
      });
    this.load();
    this.destroyRef.onDestroy(() => this.directoryRequest?.unsubscribe());
  }

  selectTab(tab: FriendsTab): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'friends' ? null : tab },
      replaceUrl: true,
    });
  }

  load(): void {
    this.loading = !this.overview;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.friends.overview().subscribe({
      next: (overview) => {
        this.overview = overview;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'feed.friends.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  search(term: string): void {
    this.term = term;
    this.search$.next();
  }

  loadDirectory(): void {
    // A pending "Show more" is dropped with it, so it must not stay "loading".
    this.directoryRequest?.unsubscribe();
    this.loadingMore = false;
    this.directoryLoading = true;
    this.directoryError = null;
    this.cdr.detectChanges();
    this.directoryRequest = this.friends
      .directory(this.term, 0, DIRECTORY_PAGE_SIZE)
      .subscribe({
        next: (page) => {
          this.directory = page.rows;
          this.directoryTotal = page.total;
          this.directoryLoading = false;
          this.directoryLoaded = true;
          this.cdr.detectChanges();
        },
        error: (error: unknown) => {
          this.directoryError = apiErrorMessage(
            error,
            'feed.friends.find.loadError',
          );
          this.directoryLoading = false;
          this.cdr.detectChanges();
        },
      });
  }

  showMore(): void {
    if (this.loadingMore || this.directory.length >= this.directoryTotal) {
      return;
    }
    this.loadingMore = true;
    this.directoryError = null;
    this.cdr.detectChanges();
    this.directoryRequest = this.friends
      .directory(this.term, this.directory.length, DIRECTORY_PAGE_SIZE)
      .subscribe({
        next: (page) => {
          const seen = new Set(this.directory.map((r) => r.member.accountId));
          this.directory = [
            ...this.directory,
            ...page.rows.filter((r) => !seen.has(r.member.accountId)),
          ];
          this.directoryTotal = page.total;
          this.loadingMore = false;
          this.cdr.detectChanges();
        },
        error: (error: unknown) => {
          this.directoryError = apiErrorMessage(
            error,
            'feed.friends.find.loadError',
          );
          this.loadingMore = false;
          this.cdr.detectChanges();
        },
      });
  }

  /** A friend's "⋯" menu: Unfriend, which people seldom need. */
  friendActions(): ActionMenuItem[] {
    return [
      {
        id: 'unfriend',
        label: this.language.t('feed.friends.unfriend'),
        icon: 'user-minus',
        danger: true,
        testId: 'friend-unfriend',
      },
    ];
  }

  /** An action from a row's friend button or a friend's menu. */
  async act(person: FeedMember, action: FriendAction): Promise<void> {
    const id = person.accountId;
    if (!id) return;
    if (
      action === 'unfriend' &&
      !(await this.confirmService.ask({
        title: this.language.t('feed.friends.unfriendConfirmTitle'),
        message: this.language.t('feed.friends.unfriendConfirm', {
          name: person.name,
        }),
        confirm: this.language.t('feed.friends.unfriend'),
      }))
    ) {
      return;
    }
    this.send(id, this.request(id, action));
  }

  /** "Not now" on a suggestion: it isn't suggested again. */
  dismiss(suggestion: FriendSuggestion): void {
    const id = suggestion.member.accountId;
    if (!id) return;
    this.busyId = id;
    this.actionError = null;
    this.cdr.detectChanges();
    this.friends.dismissSuggestion(id).subscribe({
      next: () => {
        this.busyId = null;
        this.suggestions = this.suggestions.filter(
          (s) => s.member.accountId !== id,
        );
        this.cdr.detectChanges();
      },
      error: (error: unknown) => this.failed(error),
    });
  }

  trainedTogether(suggestion: FriendSuggestion): string {
    return this.language.t('feed.friends.find.together', {
      count: suggestion.trainedTogether,
    });
  }

  friendsSince(since: string): string {
    return this.language.t('feed.friends.since', {
      date: this.format.date(since),
    });
  }

  private openFind(): void {
    this.loadDirectory();
    this.friends.suggestions().subscribe({
      next: (suggestions) => {
        this.suggestions = suggestions;
        this.cdr.detectChanges();
      },
      // Suggestions are a nicety: without them the directory still finds people.
      error: () => undefined,
    });
  }

  private request(
    id: string,
    action: FriendAction,
  ): Observable<RelationChange> {
    switch (action) {
      case 'request':
        return this.friends.request(id);
      case 'withdraw':
        return this.friends.withdraw(id);
      case 'accept':
        return this.friends.accept(id);
      case 'decline':
        return this.friends.decline(id);
      case 'unfriend':
        return this.friends.unfriend(id);
    }
  }

  private send(id: string, request: Observable<RelationChange>): void {
    this.busyId = id;
    this.actionError = null;
    this.cdr.detectChanges();
    request.subscribe({
      next: ({ relation }) => {
        this.busyId = null;
        this.directory = withRelation(this.directory, id, relation);
        this.suggestions = this.suggestions.filter(
          (s) => s.member.accountId !== id,
        );
        this.cdr.detectChanges();
        this.load();
      },
      error: (error: unknown) => this.failed(error),
    });
  }

  private failed(error: unknown): void {
    this.busyId = null;
    this.actionError = apiErrorMessage(error, 'feed.friends.error');
    this.cdr.detectChanges();
  }

  private label(key: string, count: number | null): string {
    return count === null
      ? this.language.t(`${key}Plain`)
      : this.language.t(key, { count });
  }
}
