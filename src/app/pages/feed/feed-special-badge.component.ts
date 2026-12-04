import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BadgeArtComponent } from '../../components/badge-art/badge-art.component';
import { IconComponent } from '../../components/icon/icon.component';
import { FeedBadge } from '../../services/feed.service';

/**
 * A special badge (an admin's award) in a badges post: its own panel at the top of the post, in the
 * special badges' purple and gold, with a larger picture, a "Special badge" label, the name and the
 * description (line breaks kept). The picture sits beside the text from 768px, above it on phones.
 */
@Component({
  selector: 'app-feed-special-badge',
  standalone: true,
  imports: [TranslocoPipe, BadgeArtComponent, IconComponent],
  templateUrl: './feed-special-badge.component.html',
  styleUrl: './feed-special-badge.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FeedSpecialBadgeComponent {
  @Input({ required: true }) badge!: FeedBadge;
}
