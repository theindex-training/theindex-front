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
import {
  ActionMenuComponent,
  ActionMenuItem,
} from '../../components/action-menu/action-menu.component';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import { BadgeArtComponent } from '../../components/badge-art/badge-art.component';
import { ChipComponent } from '../../components/chip/chip.component';
import { IconComponent } from '../../components/icon/icon.component';
import { relativeTime } from '../../components/notifications/notification-view';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { FeedBadge, FeedPost, ReactionType } from '../../services/feed.service';
import { FeedReactionsComponent } from './feed-reactions.component';
import { FeedSpecialBadgeComponent } from './feed-special-badge.component';
import {
  FeedTexts,
  ParticipantEntry,
  badgeTitle,
  earnedBadges,
  participantEntries,
  participantNames,
  postTitle,
  previousBestText,
  recordImprovement,
  recordScore,
  specialBadges,
  trainedCount,
  trainingTitleParts,
} from './feed-view';

/** How many attendees' avatars a class's card stacks. */
export const CARD_AVATARS = 6;

/**
 * One post of the feed: who or what it is about, when, and its body by type (a class with its
 * coach and who trained, a welcome, claimed badges, a personal best). The seldom used actions are
 * in the "⋯" menu by the title: Report, Remove from feed (their own post, or themselves off a
 * class's card) and, for admins, Remove for everyone. A hidden post says so with Show again. Then
 * one bar of icons (react, choose a reaction, in a list the comments' link with their count; who
 * reacted at its end), in a list the newest comment, and for admins the waiting reports with
 * Dismiss reports. The list does the requests.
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
    FeedSpecialBadgeComponent,
    IconComponent,
    ActionMenuComponent,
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

  /** A class's headline around its coach's name, which links to their page. */
  titleParts(): { before: string; after: string } | null {
    return trainingTitleParts(this.post, this.texts);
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

  /** The names on a class's card, each linking to the member's page when they have one. */
  participants(): ParticipantEntry[] {
    return participantEntries(this.post, this.myAccountId, this.texts);
  }

  trained(): number {
    return trainedCount(this.post);
  }

  /** A badges post's special badges, each in its own panel first. */
  specialBadges(): FeedBadge[] {
    return specialBadges(this.post);
  }

  /** A badges post's other badges, in a row under the special ones. */
  earnedBadges(): FeedBadge[] {
    return earnedBadges(this.post);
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

  /** The "⋯" menu's actions this viewer has (none: no menu). */
  menuItems(): ActionMenuItem[] {
    const can = this.post.can;
    const items: ActionMenuItem[] = [];
    if (can.report) {
      items.push({
        id: 'report',
        label: this.language.t('feed.reports.report'),
        icon: 'flag',
      });
    }
    if (can.hide) {
      items.push({
        id: 'hide',
        label: this.language.t(
          this.post.training ? 'feed.actions.hideCard' : 'feed.actions.hide',
        ),
        icon: 'eye-off',
      });
    }
    if (can.remove) {
      items.push({
        id: 'remove',
        label: this.language.t('feed.actions.remove'),
        icon: 'trash',
        danger: true,
      });
    }
    return items;
  }

  choose(id: string): void {
    if (id === 'report') this.report.emit(this.post);
    else if (id === 'hide') this.hide.emit(this.post);
    else if (id === 'remove') this.remove.emit(this.post);
  }

  performedOn(): string {
    return this.format.date(`${this.post.record!.performedOn}T12:00:00`);
  }
}
