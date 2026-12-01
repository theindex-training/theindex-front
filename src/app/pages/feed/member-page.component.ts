import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subscription, forkJoin } from 'rxjs';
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
import { scoreText } from '../records/score-format';
import { FeedListComponent } from './feed-list.component';
import { FEED_PAGE_SIZE } from './feed.component';

/**
 * A member's page (`/members/:accountId`, every role; their name in the feed links here): who
 * they are, the trainings and badges they share, their personal bests (best of each benchmark),
 * and their posts as the viewer sees them, with "Show more". On one's own page everything shows,
 * with a link to what one shares.
 */
@Component({
  selector: 'app-member-page',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    AvatarComponent,
    ChipComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    SkeletonListComponent,
    FeedListComponent,
  ],
  templateUrl: './member-page.component.html',
  styleUrl: './member-page.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class MemberPageComponent implements OnInit {
  private readonly feed = inject(FeedService);
  private readonly language = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly myAccountId = inject(AuthService).getAccountId();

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

  /** Nothing to show beyond the name: they share none of it (never on one's own page). */
  sharesNothing(page: MemberPage): boolean {
    return (
      !page.isMe &&
      page.trainings === null &&
      page.badges === null &&
      page.personalBests === null
    );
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
