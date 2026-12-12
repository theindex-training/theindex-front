import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable, Subscription, forkJoin } from 'rxjs';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { relativeTime } from '../../components/notifications/notification-view';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { UiMessage, apiErrorMessage, i18nMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { AuthService } from '../../services/auth.service';
import {
  FeedComment,
  FeedPost,
  FeedService,
} from '../../services/feed.service';
import { FeedListComponent } from './feed-list.component';
import { COMMENT_MAX_LENGTH, commentValid } from './feed-view';
import { ConfirmService } from '../../components/confirm-dialog/confirm.service';

/**
 * A post's page (`/feed/posts/:postId`, every role; where comment and reaction notifications
 * lead): the post as in the feed, then its comments, top-level oldest first, each with its
 * replies (one level). Members comment, reply, edit and delete their own, and report others';
 * admins remove any comment and dismiss reports.
 */
@Component({
  selector: 'app-feed-post-page',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    AvatarComponent,
    EmptyStateComponent,
    PageHeaderComponent,
    FeedListComponent,
  ],
  templateUrl: './feed-post-page.component.html',
  styleUrl: './feed-post-page.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FeedPostPageComponent implements OnInit {
  private readonly confirmService = inject(ConfirmService);
  private readonly feed = inject(FeedService);
  private readonly language = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly myAccountId = inject(AuthService).getAccountId();
  readonly maxLength = COMMENT_MAX_LENGTH;

  postId = '';
  posts: FeedPost[] = [];
  comments: FeedComment[] = [];
  loading = true;
  errorMessage: UiMessage | null = null;
  /** A failed comment action, or a report's thanks: the thread stays. */
  actionError: UiMessage | null = null;
  actionNotice: UiMessage | null = null;
  busy = false;

  draft = '';
  replyTo: string | null = null;
  replyDraft = '';
  editingId: string | null = null;
  editDraft = '';

  private request?: Subscription;

  get post(): FeedPost | undefined {
    return this.posts[0];
  }

  ngOnInit(): void {
    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        this.postId = params.get('postId') ?? '';
        this.load();
      });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.request = forkJoin([
      this.feed.post(this.postId),
      this.feed.comments(this.postId),
    ]).subscribe({
      next: ([post, comments]) => {
        this.posts = [post];
        this.comments = comments;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'feed.postPage.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  /** The post was removed (by an admin, from this page): back to the feed. */
  postsChanged(posts: FeedPost[]): void {
    this.posts = posts;
    if (!posts.length) void this.router.navigate(['/feed']);
  }

  valid(text: string): boolean {
    return commentValid(text);
  }

  submit(): void {
    if (!commentValid(this.draft)) return;
    this.act(this.feed.addComment(this.postId, this.draft), (added) => {
      this.draft = '';
      this.comments = [...this.comments, added];
      this.countChanged(1);
    });
  }

  startReply(comment: FeedComment): void {
    this.replyTo = comment.id;
    this.replyDraft = '';
    this.editingId = null;
  }

  submitReply(parent: FeedComment): void {
    if (!commentValid(this.replyDraft)) return;
    this.act(
      this.feed.addComment(this.postId, this.replyDraft, parent.id),
      (added) => {
        this.replyTo = null;
        this.replyDraft = '';
        this.comments = this.comments.map((c) =>
          c.id === added.parentId
            ? { ...c, replies: [...c.replies, added] }
            : c,
        );
        this.countChanged(1);
      },
    );
  }

  startEdit(comment: FeedComment): void {
    this.editingId = comment.id;
    this.editDraft = comment.body ?? '';
    this.replyTo = null;
  }

  submitEdit(comment: FeedComment): void {
    if (!commentValid(this.editDraft)) return;
    this.act(this.feed.editComment(comment.id, this.editDraft), (saved) => {
      this.editingId = null;
      this.comments = replaced(this.comments, saved);
    });
  }

  /** The author deletes their comment; an admin removes anyone's. Both reload the thread. */
  async delete(comment: FeedComment): Promise<void> {
    const own = comment.can.delete;
    const confirmed = await this.confirmService.ask({
      title: this.language.t(
        own
          ? 'feed.comments.deleteConfirmTitle'
          : 'feed.comments.removeConfirmTitle',
      ),
      message: this.language.t(
        own ? 'feed.comments.deleteConfirm' : 'feed.comments.removeConfirm',
      ),
      confirm: this.language.t(
        own ? 'feed.comments.delete' : 'feed.comments.remove',
      ),
    });
    if (!confirmed) return;
    this.act(this.feed.deleteComment(comment.id), () => this.reloadThread());
  }

  async report(comment: FeedComment): Promise<void> {
    const confirmed = await this.confirmService.ask({
      title: this.language.t('feed.reports.confirmCommentTitle'),
      message: this.language.t('feed.reports.confirmComment'),
      confirm: this.language.t('feed.reports.report'),
      tone: 'primary',
    });
    if (!confirmed) {
      return;
    }
    this.act(this.feed.reportComment(comment.id), () => {
      this.actionNotice = i18nMessage('feed.reports.thanks');
    });
  }

  dismiss(comment: FeedComment): void {
    this.act(this.feed.dismissReports(this.postId, comment.id), () => {
      this.comments = replaced(this.comments, { ...comment, reportCount: 0 });
    });
  }

  when(value: string): string {
    const relative = relativeTime(value, new Date());
    return relative
      ? this.language.t(relative.key, relative.params)
      : this.format.dateTime(value);
  }

  private reloadThread(): void {
    this.feed.comments(this.postId).subscribe({
      next: (comments) => {
        const before = countOf(this.comments);
        this.comments = comments;
        this.countChanged(countOf(comments) - before);
      },
      error: (error: unknown) => this.failed(error),
    });
  }

  private countChanged(by: number): void {
    const post = this.post;
    if (post) {
      this.posts = [
        { ...post, commentCount: Math.max(0, post.commentCount + by) },
      ];
    }
    this.cdr.detectChanges();
  }

  private act<T>(request: Observable<T>, done: (answer: T) => void): void {
    this.busy = true;
    this.actionError = null;
    this.actionNotice = null;
    this.cdr.detectChanges();
    request.subscribe({
      next: (answer) => {
        this.busy = false;
        done(answer);
        this.cdr.detectChanges();
      },
      error: (error: unknown) => this.failed(error),
    });
  }

  private failed(error: unknown): void {
    this.busy = false;
    this.actionError = apiErrorMessage(error, 'feed.comments.error');
    this.cdr.detectChanges();
  }
}

/** The thread with `saved` in place of the comment (or reply) with its id. */
function replaced(comments: FeedComment[], saved: FeedComment): FeedComment[] {
  return comments.map((c) =>
    c.id === saved.id
      ? { ...saved, replies: c.replies }
      : {
          ...c,
          replies: c.replies.map((r) => (r.id === saved.id ? saved : r)),
        },
  );
}

/** Comments the post's count counts: those not gone (nor hidden by a block), replies included. */
function countOf(comments: FeedComment[]): number {
  return comments.reduce(
    (sum, c) =>
      sum +
      (c.deleted || c.removed || c.unavailable ? 0 : 1) +
      c.replies.filter((r) => !r.deleted && !r.removed && !r.unavailable)
        .length,
    0,
  );
}
