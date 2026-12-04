import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  Input,
  OnChanges,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BadgeArtComponent } from '../../components/badge-art/badge-art.component';
import { EnumLabelPipe } from '../../i18n/enum-label.pipe';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import {
  Achievement,
  AchievementLevel,
  BadgesOverview,
  BadgesService,
  GrandSlam,
  MonthlyChallenge,
} from '../../services/badges.service';
import { goalCount, topLevel } from './badges-view';
import { SpecialBadgesComponent } from './special-badges.component';

/**
 * A trainee's badges as staff see them, on the trainee's page (read-only): this month's
 * challenge, the year's Grand Slam and the highest level of each achievement. Nothing before badges start.
 */
@Component({
  selector: 'app-trainee-badges',
  standalone: true,
  imports: [
    TranslocoPipe,
    EnumLabelPipe,
    BadgeArtComponent,
    SpecialBadgesComponent,
  ],
  templateUrl: './trainee-badges.component.html',
  styleUrl: './trainee-badges.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class TraineeBadgesComponent implements OnChanges {
  private readonly badges = inject(BadgesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly format = inject(LocaleFormatService);
  private readonly language = inject(LanguageService);

  @Input({ required: true }) traineeId!: string;

  overview: BadgesOverview | null = null;
  failed = false;

  ngOnChanges(): void {
    this.failed = false;
    this.badges.forTrainee(this.traineeId).subscribe({
      next: (overview) => {
        this.overview = overview;
        this.cdr.detectChanges();
      },
      error: () => {
        this.overview = null;
        this.failed = true;
        this.cdr.detectChanges();
      },
    });
  }

  /** The achievements with a level earned, each with its highest. */
  get earned(): { achievement: Achievement; level: AchievementLevel }[] {
    return (this.overview?.achievements ?? []).flatMap((achievement) => {
      const level = topLevel(achievement);
      return level ? [{ achievement, level }] : [];
    });
  }

  /** "5 of 8 trainings" in the month's goal's words. */
  result(c: MonthlyChallenge): string {
    return goalCount(c, (key, params) => this.language.t(key, params));
  }

  /** "Grand Slam 2027: 3 of 12 months won", won, or out of reach. */
  slamLine(g: GrandSlam): string {
    const key =
      g.status === 'WON'
        ? 'badges.grandSlam.staffWon'
        : g.status === 'OUT_OF_REACH'
          ? 'badges.grandSlam.staffOut'
          : 'badges.grandSlam.staff';
    return this.language.t(key, { name: g.name, won: g.won, total: g.total });
  }

  monthTitle(c: MonthlyChallenge): string {
    return this.format.monthYear(
      `${c.year}-${String(c.month).padStart(2, '0')}-01T12:00:00`,
    );
  }
}
