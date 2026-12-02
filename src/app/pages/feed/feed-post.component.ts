import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  Output,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { BadgeArtComponent } from '../../components/badge-art/badge-art.component';
import { ChipComponent } from '../../components/chip/chip.component';
import { relativeTime } from '../../components/notifications/notification-view';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { FeedBadge, FeedPost, ReactionType } from '../../services/feed.service';
import { FeedReactionsComponent } from './feed-reactions.component';
import {
  FeedTexts,
  badgeTitle,
  participantNames,
  postTitle,
  previousBestText,
  recordImprovement,
  recordScore,
  trainedCount,
} from './feed-view';

/** How many attendees' avatars a class's card stacks. */
export const CARD_AVATARS = 6;

/**
 * One post of the feed: who or what it is about, when, and its body by type (a class with its
 * coach and who trained, a welcome, claimed badges, a personal best), then the viewer's actions:
 * Remove from feed / Show again (their own post, or themselves off a class's card), Report and, for
 * admins, Remove (for everyone) and Dismiss reports. Then its reactions and, in a list, the newest
 * comment and a link to the post's page with its comments. The list does the requests.
 */
@Component({
  selector: 'app-feed-post',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    AvatarComponent,
    BadgeArtComponent,
    ChipComponent,
    FeedReactionsComponent,
  ],
  templateUrl: './feed-post.component.html',
  styleUrl: './feed-post.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FeedPostComponent {
  private readonly language = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);

  @Input({ required: true }) post!: FeedPost;
  /** The signed-in account, shown as "You" on a class's card. */
  @Input() myAccountId: string | null = null;
  /** An action of this post is in progress. */
  @Input() busy = false;

  @Output() readonly hide = new EventEmitter<FeedPost>();
  @Output() readonly show = new EventEmitter<FeedPost>();
  @Output() readonly remove = new EventEmitter<FeedPost>();
  /** The viewer's new reaction, or null to take theirs back. */
  @Output() readonly react = new EventEmitter<ReactionType | null>();
  @Output() readonly showReactions = new EventEmitter<FeedPost>();
  @Output() readonly report = new EventEmitter<FeedPost>();
  @Output() readonly dismiss = new EventEmitter<FeedPost>();
  /** On the post's own page: no comment preview or link (its comments follow). */
  @Input() detail = false;

  readonly avatarLimit = CARD_AVATARS;

  private readonly texts: FeedTexts = {
    t: (key, params) => this.language.t(key, params),
    number: (value) => this.format.number(value),
    monthYear: (value) => this.format.monthYear(value),
  };

  title(): string {
    return postTitle(this.post, this.texts);
  }

  when(): string {
    const relative = relativeTime(this.post.postedAt, new Date());
    return relative
      ? this.language.t(relative.key, relative.params)
      : this.format.dateTime(this.post.postedAt);
  }

  /** "Tue, 1 Dec · 18:30–19:30" for a class. */
  classTime(): string {
    const t = this.post.training!;
    return this.language.t('feed.post.training.when', {
      day: this.format.custom(t.startsAt, 'EEE, d MMM'),
      start: this.format.clock(t.startsAt),
      end: this.format.clock(t.endsAt),
    });
  }

  names(): string {
    return participantNames(this.post, this.myAccountId, this.texts);
  }

  trained(): number {
    return trainedCount(this.post);
  }

  badgeName(badge: FeedBadge): string {
    return badgeTitle(badge, this.texts);
  }

  score(): string {
    return this.post.record ? recordScore(this.post.record, this.texts) : '';
  }

  improvement(): string | null {
    return this.post.record
      ? recordImprovement(this.post.record, this.texts)
      : null;
  }

  previousBest(): string | null {
    return this.improvement() || !this.post.record
      ? null
      : previousBestText(this.post.record, this.texts);
  }

  performedOn(): string {
    return this.format.date(`${this.post.record!.performedOn}T12:00:00`);
  }
}
