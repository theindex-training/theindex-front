import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { IconComponent } from '../../components/icon/icon.component';
import { LanguageService } from '../../i18n/language.service';
import { UiMessage, apiErrorMessage, i18nMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import {
  FeedPost,
  FeedReaction,
  FeedService,
  ReactionType,
} from '../../services/feed.service';
import { FeedPostComponent } from './feed-post.component';
import { REACTION_EMOJI, withMyReaction } from './feed-view';
import { ConfirmService } from '../../components/confirm-dialog/confirm.service';

/**
 * A list of feed posts and everything one can do with them: react (shown at once, set back if the
 * API refuses), see who reacted (a modal dialog), report (after confirming), take one's own post
 * or oneself off the feed and back, and, for admins, remove a post for everyone or dismiss its
 * reports. The feed page, a post's page and members' pages use it; it hands the changed list back
 * through `postsChange`.
 */
@Component({
  selector: 'app-feed-list',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    AvatarComponent,
    IconComponent,
    FeedPostComponent,
  ],
  templateUrl: './feed-list.component.html',
  styleUrl: './feed-list.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FeedListComponent {
  private readonly confirmService = inject(ConfirmService);
  private readonly feed = inject(FeedService);
  private readonly language = inject(LanguageService);
  private readonly cdr = inject(ChangeDetectorRef);

  @Input({ required: true }) posts: FeedPost[] = [];
  @Input() myAccountId: string | null = null;
  /** On a post's own page. */
  @Input() detail = false;
  /** The list's accessible name. */
  @Input() label = '';
  @Output() readonly postsChange = new EventEmitter<FeedPost[]>();

  @ViewChild('whoDialog') whoDialog?: ElementRef<HTMLDialogElement>;

  readonly emoji = REACTION_EMOJI;
  busyId: string | null = null;
  /** Posts whose reaction is being saved: one change at a time, so answers can't cross. */
  readonly reacting = new Set<string>();
  actionError: UiMessage | null = null;
  actionNotice: UiMessage | null = null;
  who: FeedReaction[] | null = null;
  whoError: UiMessage | null = null;

  react(post: FeedPost, type: ReactionType | null): void {
    if (this.reacting.has(post.id)) return;
    this.reacting.add(post.id);
    const before = post.reactions;
    this.replace({ ...post, reactions: withMyReaction(before, type) });
    this.clearMessages();
    const request = type
      ? this.feed.react(post.id, type)
      : this.feed.unreact(post.id);
    request.subscribe({
      next: (reactions) => {
        this.reacting.delete(post.id);
        this.patch(post.id, { reactions });
      },
      error: (error: unknown) => {
        this.reacting.delete(post.id);
        this.patch(post.id, { reactions: before });
        this.failed(error);
      },
    });
  }

  async report(post: FeedPost): Promise<void> {
    const confirmed = await this.confirmService.ask({
      title: this.language.t('feed.reports.confirmPostTitle'),
      message: this.language.t('feed.reports.confirmPost'),
      confirm: this.language.t('feed.reports.report'),
      tone: 'primary',
    });
    if (!confirmed) return;
    this.run(post, this.feed.reportPost(post.id), () => {
      this.actionNotice = i18nMessage('feed.reports.thanks');
    });
  }

  dismiss(post: FeedPost): void {
    this.run(post, this.feed.dismissReports(post.id), () =>
      this.patch(post.id, { reportCount: 0 }),
    );
  }

  hide(post: FeedPost): void {
    this.run(post, this.feed.hide(post.id), (updated) => this.replace(updated));
  }

  show(post: FeedPost): void {
    this.run(post, this.feed.show(post.id), (updated) => this.replace(updated));
  }

  async remove(post: FeedPost): Promise<void> {
    const confirmed = await this.confirmService.ask({
      title: this.language.t('feed.actions.removeConfirmTitle'),
      message: this.language.t('feed.actions.removeConfirm'),
      confirm: this.language.t('common.remove'),
    });
    if (!confirmed) return;
    this.run(post, this.feed.remove(post.id), () => {
      this.posts = this.posts.filter((p) => p.id !== post.id);
      this.postsChange.emit(this.posts);
    });
  }

  openReactions(post: FeedPost): void {
    this.who = null;
    this.whoError = null;
    this.whoDialog?.nativeElement.showModal();
    this.cdr.detectChanges();
    this.feed.reactions(post.id).subscribe({
      next: (rows) => {
        this.who = rows;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.whoError = apiErrorMessage(error, 'feed.reactions.loadError');
        this.cdr.detectChanges();
      },
    });
  }

  closeReactions(): void {
    this.whoDialog?.nativeElement.close();
  }

  private run<T>(
    post: FeedPost,
    request: Observable<T>,
    done: (answer: T) => void,
  ): void {
    this.busyId = post.id;
    this.clearMessages();
    this.cdr.detectChanges();
    request.subscribe({
      next: (answer) => {
        this.busyId = null;
        done(answer);
        this.cdr.detectChanges();
      },
      error: (error: unknown) => this.failed(error),
    });
  }

  private clearMessages(): void {
    this.actionError = null;
    this.actionNotice = null;
  }

  private failed(error: unknown): void {
    this.actionError = apiErrorMessage(error, 'feed.actions.error');
    this.busyId = null;
    this.cdr.detectChanges();
  }

  private patch(id: string, changes: Partial<FeedPost>): void {
    const post = this.posts.find((p) => p.id === id);
    if (post) this.replace({ ...post, ...changes });
  }

  private replace(updated: FeedPost): void {
    this.posts = this.posts.map((p) => (p.id === updated.id ? updated : p));
    this.postsChange.emit(this.posts);
    this.cdr.detectChanges();
  }
}
