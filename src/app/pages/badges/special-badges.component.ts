import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BadgeArtComponent } from '../../components/badge-art/badge-art.component';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { SpecialBadge } from '../../services/badges.service';

/**
 * The special badges awarded to a trainee (an admin's awards): each with its art, name,
 * description, who awarded it and when, and the admin's note. On the trainee's own page
 * (`actions`) an unclaimed one has Claim and a claimed one "Share on the feed" until shared:
 * claiming never posts it. Presentational; the page does the requests.
 */
@Component({
  selector: 'app-special-badges',
  standalone: true,
  imports: [TranslocoPipe, BadgeArtComponent],
  templateUrl: './special-badges.component.html',
  styleUrl: './special-badges.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SpecialBadgesComponent {
  private readonly language = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);

  readonly badges = input.required<SpecialBadge[]>();
  /** The trainee's own page: Claim and Share. */
  readonly actions = input(false);
  readonly claiming = input(false);
  /** The award being shared, if any. */
  readonly sharingId = input<string | null>(null);

  readonly claim = output<SpecialBadge>();
  readonly share = output<SpecialBadge>();

  /** "Awarded on 3 Dec 2026 by Coach Iva" (the giver left out when unknown). */
  awardedLine(badge: SpecialBadge): string {
    const date = this.format.date(badge.earnedAt);
    const by = badge.awardedBy?.name;
    return by
      ? this.language.t('badges.special.awardedOnBy', { date, name: by })
      : this.language.t('badges.special.awardedOn', { date });
  }
}
