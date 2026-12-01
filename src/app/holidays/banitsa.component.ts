import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FORTUNES, LUCK_LABELS } from './banitsa';
import { HolidayService } from './holiday.service';

/**
 * The New Year's banitsa with fortunes (Jan 1 – 6, at the top of everyone's dashboard, effects on
 * or off): "Pull a fortune" pulls the day's slip out of the banitsa and shows it; tomorrow brings
 * another. Kept on the device for the season (HolidayService), like the Advent doors.
 */
@Component({
  selector: 'app-banitsa',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './banitsa.component.html',
  styleUrl: './banitsa.component.scss',
})
export class BanitsaComponent {
  readonly holidays = inject(HolidayService);
  readonly luckLabels = LUCK_LABELS;

  readonly fortune = computed(() => {
    const index = this.holidays.todaysFortune();
    return index === null ? null : FORTUNES[index];
  });
  /** The slip was pulled just now (it slides out), not on an earlier visit today. */
  readonly pulledNow = signal(false);

  pull(): void {
    if (this.holidays.drawFortune() !== null) {
      this.pulledNow.set(!this.holidays.reducedMotion());
    }
  }
}
