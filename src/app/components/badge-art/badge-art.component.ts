import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import {
  AchievementMeasure,
  BadgeMaterial,
} from '../../services/badges.service';
import { IconComponent, IconName } from '../icon/icon.component';

/** Each measure's mark on an achievement's shield. */
export const MEASURE_ICONS: Record<AchievementMeasure, IconName> = {
  TRAININGS: 'dumbbell',
  WEEK_STREAK: 'flame',
  BOOKINGS_KEPT: 'calendar-check',
  MONTHLY_WINS: 'award',
};

/**
 * A badge's picture: the uploaded artwork when there is some, else a shield drawn here, in the
 * level's material (an achievement: its mark and level) or the monthly palette (the month's
 * number and year), a Grand Slam's trophy and year, or a special badge's star. Decorative: the page
 * says what the badge is in text. `locked` greys it out.
 */
@Component({
  selector: 'app-badge-art',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './badge-art.component.html',
  styleUrl: './badge-art.component.scss',
  host: {
    'aria-hidden': 'true',
    '[class.badge-art--locked]': 'locked()',
    '[class.badge-art--month]': 'month() !== null',
    '[class.badge-art--special]': 'special()',
    '[attr.data-material]':
      'month() === null && !special() ? material() : null',
  },
})
export class BadgeArtComponent {
  readonly imageUrl = input<string | null>(null);
  readonly material = input<BadgeMaterial>('CHALK');
  readonly measure = input<AchievementMeasure | null>(null);
  readonly level = input<number | null>(null);
  /** A monthly badge: its month (1–12) and year. */
  readonly month = input<number | null>(null);
  readonly year = input<number | null>(null);
  /** A year's Grand Slam: its year, under a trophy (pass `material="GOLD"`). */
  readonly grandSlam = input<number | null>(null);
  /** A special badge an admin awards: drawn in its own palette with a star. */
  readonly special = input(false);
  readonly locked = input(false);

  readonly icon = computed<IconName>(() => {
    const measure = this.measure();
    if (measure) return MEASURE_ICONS[measure];
    if (this.special()) return 'star';
    return this.grandSlam() !== null ? 'trophy' : 'award';
  });

  readonly monthNumber = computed(() =>
    String(this.month() ?? '').padStart(2, '0'),
  );
}
