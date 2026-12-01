import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { BadgeArtComponent } from '../../components/badge-art/badge-art.component';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import {
  BadgesOverview,
  BadgesService,
  MonthlyChallenge,
} from '../../services/badges.service';
import { claimQueue, goalCount, monthProgress } from './badges-view';

/**
 * The trainee dashboard's badges card: the badges waiting to be claimed, else this month's
 * challenge, linking to `/badges`. Nothing before badges start, nor when they can't be loaded
 * (the dashboard goes on without it).
 */
@Component({
  selector: 'app-badges-card',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, BadgeArtComponent],
  templateUrl: './badges-card.component.html',
  styleUrl: './badges-card.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class BadgesCardComponent implements OnInit {
  private readonly badges = inject(BadgesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly format = inject(LocaleFormatService);
  private readonly language = inject(LanguageService);

  overview: BadgesOverview | null = null;

  ngOnInit(): void {
    this.badges.mine().subscribe({
      next: (overview) => {
        this.overview = overview.launched ? overview : null;
        this.cdr.detectChanges();
      },
      error: () => {
        this.overview = null;
        this.cdr.detectChanges();
      },
    });
  }

  get toClaim(): number {
    return this.overview ? claimQueue(this.overview).length : 0;
  }

  monthTitle(c: MonthlyChallenge): string {
    return this.format.monthYear(
      `${c.year}-${String(c.month).padStart(2, '0')}-01T12:00:00`,
    );
  }

  /** "5 of 8 trainings" in the month's goal's words. */
  result(c: MonthlyChallenge): string {
    return goalCount(c, (key, params) => this.language.t(key, params));
  }

  percent(c: MonthlyChallenge): number {
    return monthProgress(c, new Date()).percent;
  }
}
