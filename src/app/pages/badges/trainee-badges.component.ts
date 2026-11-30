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
import { LocaleFormatService } from '../../i18n/locale-format.service';
import {
  Achievement,
  AchievementLevel,
  BadgesOverview,
  BadgesService,
  MonthlyChallenge,
} from '../../services/badges.service';
import { topLevel } from './badges-view';

/**
 * A trainee's badges as staff see them, on the trainee's page (read-only): this month's
 * challenge and the highest level of each achievement. Nothing before badges start.
 */
@Component({
  selector: 'app-trainee-badges',
  standalone: true,
  imports: [TranslocoPipe, EnumLabelPipe, BadgeArtComponent],
  templateUrl: './trainee-badges.component.html',
  styleUrl: './trainee-badges.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class TraineeBadgesComponent implements OnChanges {
  private readonly badges = inject(BadgesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly format = inject(LocaleFormatService);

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

  monthTitle(c: MonthlyChallenge): string {
    return this.format.monthYear(
      `${c.year}-${String(c.month).padStart(2, '0')}-01T12:00:00`,
    );
  }
}
