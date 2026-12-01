import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  InjectionToken,
  effect,
  inject,
  signal,
} from '@angular/core';
import { HolidayService } from './holiday.service';

/** How long after the app opens the sleigh sets off (specs use 0). */
export const SLEIGH_DELAY = new InjectionToken<number>('SLEIGH_DELAY', {
  providedIn: 'root',
  factory: () => 2500,
});

/**
 * Santa's sleigh: once a day over Christmas (Dec 20 – 27, effects on, motion allowed) it flies
 * across the top of the window, pulled by two reindeer (the lead one with a red nose, the other
 * carrying a barbell on its antlers). In the holiday layer; decorative (`aria-hidden`), it never
 * takes a click and is gone once it has flown.
 */
@Component({
  selector: 'app-santa-sleigh',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './santa-sleigh.component.html',
  styleUrl: './santa-sleigh.component.scss',
  host: { 'aria-hidden': 'true' },
})
export class SantaSleighComponent {
  private readonly holidays = inject(HolidayService);
  private readonly delay = inject(SLEIGH_DELAY);
  readonly flying = signal(false);
  /** Where the reindeer run, in the drawing: the near one, then the lead. */
  readonly reindeer = [
    { x: 150, y: 56, lead: false },
    { x: 210, y: 50, lead: true },
  ];
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      if (
        this.holidays.christmas() &&
        !this.holidays.reducedMotion() &&
        this.holidays.takeSleighFlight()
      ) {
        this.timer = setTimeout(() => this.flying.set(true), this.delay);
      }
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  landed(): void {
    this.flying.set(false);
  }
}
