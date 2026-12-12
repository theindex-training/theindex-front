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
import { Observable, Subscription, forkJoin } from 'rxjs';
import {
  ActionMenuComponent,
  ActionMenuItem,
} from '../../components/action-menu/action-menu.component';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { ChipComponent } from '../../components/chip/chip.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { SkeletonListComponent } from '../../components/skeleton-list/skeleton-list.component';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { UiMessage, apiErrorMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { AuthService } from '../../services/auth.service';
import {
  FeedPost,
  FeedService,
  MemberPage,
  MemberPersonalBest,
} from '../../services/feed.service';
import { FriendsService, RelationChange } from '../../services/friends.service';
import { canLogResults } from '../records/records-access';
import { scoreText } from '../records/score-format';
import { FeedListComponent } from './feed-list.component';
import { memberSharing } from './feed-view';
import { FEED_PAGE_SIZE } from './feed.component';
import { FriendAction, FriendButtonComponent } from './friend-button.component';
import { ConfirmService } from '../../components/confirm-dialog/confirm.service';

/**
 * A member's page (`/members/:accountId`, every role; their name in the feed links here): who
 * they are, the trainings and badges they share with the viewer, their personal bests (best of
 * each benchmark), and their posts as the viewer sees them, with "Show more". Members get the
 * friendship actions (Add friend, Withdraw, Accept / Decline, Unfriend) and Block, which leaves
 * for the feed (the two stop seeing each other). On one's own page everything shows, with a link
 * to what one shares.
 */
@Component({
  selector: 'app-member-page',
  standalone: true,
  imports: [
    ActionMenuComponent,
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    AvatarComponent,
    ChipComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    SkeletonListComponent,
    FeedListComponent,
    FriendButtonComponent,
  ],
  templateUrl: './member-page.component.html',
  styleUrl: './member-page.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class MemberPageComponent implements OnInit {
  private readonly confirmService = inject(ConfirmService);
  private readonly feed = inject(FeedService);
  private readonly friends = inject(FriendsService);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  private readonly auth = inject(AuthService);
  readonly myAccountId = this.auth.getAccountId();
  /** Members (a trainee or trainer profile) befriend and block; an admin without one doesn't. */
  readonly canBefriend = canLogResults(this.auth);
  acting = false;
  actionError: UiMessage | null = null;

  accountId = '';
  page: MemberPage | null = null;
  posts: FeedPost[] = [];
  nextCursor: string | null = null;
  loading = true;
  loadingMore = false;
  errorMessage: UiMessage | null = null;
  moreError: UiMessage | null = null;
  private request?: Subscription;
  /** A pending "Show more": dropped when another member's page opens (the page is reused). */
  private more?: Subscription;

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.accountId = params.get('accountId') ?? '';
        this.load();
      });
  }

  load(): void {
    this.request?.unsubscribe();
    this.more?.unsubscribe();
    this.loadingMore = false;
    this.moreError = null;
    this.actionError = null;
    this.loading = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.request = forkJoin([
      this.feed.member(this.accountId),
      this.feed.memberPosts(this.accountId, null, FEED_PAGE_SIZE),
    ]).subscribe({
      next: ([page, posts]) => {
        this.page = page;
        this.posts = posts.posts;
        this.nextCursor = posts.nextCursor;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'feed.member.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  showMore(): void {
    if (!this.nextCursor || this.loadingMore) return;
    this.loadingMore = true;
    this.moreError = null;
    this.cdr.detectChanges();
    this.more = this.feed
      .memberPosts(this.accountId, this.nextCursor, FEED_PAGE_SIZE)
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
          this.moreError = apiErrorMessage(error, 'feed.loadErrorMessage');
          this.loadingMore = false;
          this.cdr.detectChanges();
        },
      });
  }

  /** What to say when nothing shows: they share nothing, or only with their friends. */
  sharing(page: MemberPage): 'nothing' | 'friendsOnly' | null {
    return memberSharing(page);
  }

  friendsSince(since: string): string {
    return this.format.date(since);
  }

  /** The "⋯" menu: Unfriend while friends, and Block. */
  memberActions(page: MemberPage): ActionMenuItem[] {
    const items: ActionMenuItem[] = [];
    if (page.relation === 'FRIENDS') {
      items.push({
        id: 'unfriend',
        label: this.language.t('feed.friends.unfriend'),
        icon: 'user-minus',
        danger: true,
        testId: 'member-unfriend',
      });
    }
    items.push({
      id: 'block',
      label: this.language.t('feed.member.block'),
      icon: 'ban',
      danger: true,
      testId: 'member-block',
    });
    return items;
  }

  memberAction(id: string): void {
    if (id === 'unfriend') void this.act('unfriend');
    else if (id === 'block') void this.block();
  }

  async act(action: FriendAction): Promise<void> {
    const page = this.page;
    if (!page) return;
    // Read before the question: the page is reused for another member.
    const id = this.accountId;
    if (
      action === 'unfriend' &&
      !(await this.confirmService.ask({
        title: this.language.t('feed.friends.unfriendConfirmTitle'),
        message: this.language.t('feed.friends.unfriendConfirm', {
          name: page.member.name,
        }),
        confirm: this.language.t('feed.friends.unfriend'),
      }))
    ) {
      return;
    }
    if (id !== this.accountId) return;
    const requests: Record<FriendAction, () => Observable<RelationChange>> = {
      request: () => this.friends.request(id),
      withdraw: () => this.friends.withdraw(id),
      accept: () => this.friends.accept(id),
      decline: () => this.friends.decline(id),
      unfriend: () => this.friends.unfriend(id),
    };
    this.acting = true;
    this.actionError = null;
    this.cdr.detectChanges();
    requests[action]().subscribe({
      // Friendship changes what they share with the viewer: the page is asked for again.
      next: () => {
        this.acting = false;
        this.load();
      },
      error: (error: unknown) => {
        this.acting = false;
        this.actionError = apiErrorMessage(error, 'feed.friends.error');
        this.cdr.detectChanges();
      },
    });
  }

  /** Blocks them (after confirming); the two stop seeing each other, so back to the feed. */
  async block(): Promise<void> {
    const page = this.page;
    if (!page) return;
    // Read before the question: the page is reused for another member.
    const id = this.accountId;
    const confirmed = await this.confirmService.ask({
      title: this.language.t('feed.member.blockConfirmTitle'),
      message: this.language.t('feed.member.blockConfirm', {
        name: page.member.name,
      }),
      confirm: this.language.t('feed.member.block'),
    });
    if (!confirmed || id !== this.accountId) {
      return;
    }
    this.acting = true;
    this.actionError = null;
    this.cdr.detectChanges();
    this.friends.block(id).subscribe({
      next: () => {
        this.acting = false;
        void this.router.navigateByUrl('/feed');
      },
      error: (error: unknown) => {
        this.acting = false;
        this.actionError = apiErrorMessage(error, 'feed.friends.error');
        this.cdr.detectChanges();
      },
    });
  }

  since(page: MemberPage): string {
    return this.format.monthYear(page.memberSince);
  }

  score(best: MemberPersonalBest): string {
    return scoreText(best.score, best.benchmark.scoreType, {
      t: (key, params) => this.language.t(key, params),
      number: (value) => this.format.number(value),
    });
  }

  day(best: MemberPersonalBest): string {
    return this.format.date(`${best.performedOn}T12:00:00`);
  }
}
