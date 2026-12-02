import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AvatarComponent } from '../avatar/avatar.component';

export interface RankedItem {
  label: string;
  value: number;
  /** The person's photo, when the list shows avatars. */
  photoUrl?: string | null;
}

/** Card with a top-N list: rank, label, count and a bar proportional to the largest count. */
@Component({
  selector: 'app-ranked-list',
  standalone: true,
  imports: [AvatarComponent, TranslocoPipe],
  templateUrl: './ranked-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './ranked-list.component.scss',
})
export class RankedListComponent {
  @Input({ required: true }) title = '';
  @Input() subtitle = '';
  @Input({ required: true }) items: RankedItem[] = [];
  /**
   * ICU plural key for each count, called with `{ count }`, e.g. 'stats.trainingsCount' →
   * "{count, plural, one {# training} other {# trainings}}". Omit to show the bare number.
   */
  @Input() countKey = '';
  /** Show each label's person as an avatar (their photo, else initials) after the rank. */
  @Input() showAvatar = false;
  /** Already translated; defaults to "No data available." */
  @Input() emptyMessage = '';

  barWidth(value: number): number {
    const max = Math.max(...this.items.map((item) => item.value), 1);
    return Math.round((value / max) * 100);
  }
}
