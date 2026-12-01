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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subscription } from 'rxjs';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import {
  SegmentedControlComponent,
  SegmentedOption,
} from '../../components/segmented-control/segmented-control.component';
import { SkeletonListComponent } from '../../components/skeleton-list/skeleton-list.component';
import { LanguageService } from '../../i18n/language.service';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { AuthService } from '../../services/auth.service';
import {
  FeedPost,
  FeedService,
  FeedSettings,
  FeedTab,
} from '../../services/feed.service';
import { FeedPostComponent } from './feed-post.component';
import { inviteState, shareAllChange } from './feed-view';

/** Posts per request; the next ones load as the end of the list comes into view. */
export const FEED_PAGE_SIZE = 20;
/** How often the feed asks whether new posts came in (while the tab is visible). */
export const NEW_POSTS_POLL_MS = 60_000;

/**
 * The members' feed (`/feed`, every role): what the community trains and achieves, newest first,
 * on the Everyone tab, and the member's own posts and classes on Mine (`?tab=mine`). Members who
 * share nothing get an invitation to share at the top ("Share my activity" turns every switch on);
 * "Not now" brings a slim reminder back after two weeks. The list grows as its end comes into
 * view (an IntersectionObserver), with "Show more" for keyboards and browsers without one; a pill
 * says when new posts came in.
 */
@Component({
  selector: 'app-feed',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    EmptyStateComponent,
    PageHeaderComponent,
    SegmentedControlComponent,
    SkeletonListComponent,
    FeedPostComponent,
  ],
  templateUrl: './feed.component.html',
  styleUrl: './feed.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FeedComponent implements OnInit {
  private readonly feed = inject(FeedService);
  private readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly myAccountId = inject(AuthService).getAccountId();

  tab: FeedTab = 'everyone';
  posts: FeedPost[] = [];
  nextCursor: string | null = null;
  loading = true;
  loadingMore = false;
  errorMessage: UiMessage | null = null;
  /** A failed "Show more" or action: the list stays. */
  actionError: UiMessage | null = null;
  busyId: string | null = null;

  settings: FeedSettings | null = null;
  invite: 'full' | 'reminder' | null = null;
  savingInvite = false;
  newCount = 0;

  private request?: Subscription;
  private observer?: IntersectionObserver;

  @ViewChild('sentinel')
  set sentinel(element: ElementRef<HTMLElement> | undefined) {
    this.observer?.disconnect();
    if (!element || typeof IntersectionObserver === 'undefined') return;
    this.observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) this.showMore();
    });
    this.observer.observe(element.nativeElement);
  }

  get member(): boolean {
    return !!this.settings?.member;
  }

  get tabOptions(): SegmentedOption<FeedTab>[] {
    return [
      { value: 'everyone', label: 'feed.tabs.everyone' },
      { value: 'mine', label: 'feed.tabs.mine' },
    ];
  }

  ngOnInit(): void {
    this.feed.settings().subscribe({
      next: (settings) => this.useSettings(settings),
      // Without settings the feed still reads; there is just no invitation.
      error: () => undefined,
    });
    // The page is reused when only `?tab=` changes.
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.tab = params.get('tab') === 'mine' ? 'mine' : 'everyone';
        this.load();
      });
    const timer = setInterval(() => this.checkNew(), NEW_POSTS_POLL_MS);
    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
      this.observer?.disconnect();
      this.request?.unsubscribe();
    });
  }

  selectTab(tab: FeedTab): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'everyone' ? null : tab },
      replaceUrl: true,
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.loadingMore = false;
    this.errorMessage = null;
    this.actionError = null;
    this.newCount = 0;
    this.cdr.detectChanges();
    this.request = this.feed.list(this.tab, null, FEED_PAGE_SIZE).subscribe({
      next: (page) => {
        this.posts = page.posts;
        this.nextCursor = page.nextCursor;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'feed.loadErrorMessage');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  showMore(): void {
    if (!this.nextCursor || this.loading || this.loadingMore) return;
    this.loadingMore = true;
    this.actionError = null;
    this.cdr.detectChanges();
    this.request = this.feed
      .list(this.tab, this.nextCursor, FEED_PAGE_SIZE)
      .subscribe({
        next: (page) => {
          const seen = new Set(this.posts.map((p) => p.id));
          this.posts = [
            ...this.posts,
            ...page.posts.filter((p) => !seen.has(p.id)),
          ];
          this.nextCursor = page.nextCursor;
          this.loadingMore = false;
          this.cdr.detectChanges();
        },
        error: (error: unknown) => {
          this.actionError = apiErrorMessage(error, 'feed.loadErrorMessage');
          this.loadingMore = false;
          this.cdr.detectChanges();
        },
      });
  }

  /** Asks how many posts came in above the newest one shown (Everyone only). */
  checkNew(): void {
    const newest = this.posts[0];
    if (
      this.tab !== 'everyone' ||
      this.loading ||
      !newest ||
      document.visibilityState === 'hidden'
    ) {
      return;
    }
    this.feed.newCount(newest.cursor).subscribe({
      next: ({ count }) => {
        this.newCount = count;
        this.cdr.detectChanges();
      },
      error: () => undefined,
    });
  }

  showNew(): void {
    this.load();
    window.scrollTo({ top: 0 });
  }

  shareAll(): void {
    if (!this.settings) return;
    this.saveInvite(shareAllChange(this.settings), true);
  }

  notNow(): void {
    this.saveInvite({}, false);
  }

  hidePost(post: FeedPost): void {
    this.act(post, this.feed.hide(post.id));
  }

  showPost(post: FeedPost): void {
    this.act(post, this.feed.show(post.id));
  }

  removePost(post: FeedPost): void {
    if (!window.confirm(this.language.t('feed.actions.removeConfirm'))) return;
    this.busyId = post.id;
    this.actionError = null;
    this.feed.remove(post.id).subscribe({
      next: () => {
        this.posts = this.posts.filter((p) => p.id !== post.id);
        this.busyId = null;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => this.failed(error),
    });
  }

  private act(post: FeedPost, request: ReturnType<FeedService['hide']>): void {
    this.busyId = post.id;
    this.actionError = null;
    this.cdr.detectChanges();
    request.subscribe({
      next: (updated) => {
        this.posts = this.posts.map((p) => (p.id === updated.id ? updated : p));
        this.busyId = null;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => this.failed(error),
    });
  }

  private failed(error: unknown): void {
    this.actionError = apiErrorMessage(error, 'feed.actions.error');
    this.busyId = null;
    this.cdr.detectChanges();
  }

  private saveInvite(
    change: Parameters<FeedService['updateSettings']>[0],
    reload: boolean,
  ): void {
    this.savingInvite = true;
    this.actionError = null;
    this.cdr.detectChanges();
    this.feed.updateSettings(change).subscribe({
      next: (settings) => {
        this.savingInvite = false;
        this.useSettings(settings);
        // Their own name now shows on the cards of the classes they trained in.
        if (reload) this.load();
      },
      error: (error: unknown) => {
        this.savingInvite = false;
        this.actionError = apiErrorMessage(error, 'feed.invite.error');
        this.cdr.detectChanges();
      },
    });
  }

  private useSettings(settings: FeedSettings): void {
    this.settings = settings;
    this.invite = inviteState(settings, new Date());
    this.cdr.detectChanges();
  }
}
