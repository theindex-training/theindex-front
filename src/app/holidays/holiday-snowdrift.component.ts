import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { HolidayService } from './holiday.service';

/**
 * A low snowdrift on the navigation shell while it snows (effects on): along the top of the
 * phone's tab bar and at the foot of the desktop sidebar. It grows through December with the snow
 * on the titles (--holiday-snow-depth). Decorative: `aria-hidden`, ignores the pointer.
 */
@Component({
  selector: 'app-holiday-snowdrift',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (holidays.effects()) {
      <svg
        class="drift"
        viewBox="0 0 300 30"
        preserveAspectRatio="none"
        role="presentation"
        focusable="false"
        data-testid="holiday-snowdrift"
      >
        <path
          class="drift__snow"
          d="M0 30V20C14 13 26 12 38 16S58 22 70 17 92 8 108 12 126 21 142 19 164 10 182 11 204 18 222 19 242 12 262 11 284 17 300 19V30Z"
        />
      </svg>
    }
  `,
  styles: `
    :host {
      display: block;
      pointer-events: none;
    }

    .drift {
      display: block;
      width: 100%;
      height: calc(0.5rem + 0.75rem * var(--holiday-snow-depth, 0));
    }

    .drift__snow {
      fill: var(--snow-fill);
      stroke: var(--snow-edge);
      stroke-width: 1.5;
      vector-effect: non-scaling-stroke;
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class HolidaySnowdriftComponent {
  readonly holidays = inject(HolidayService);
}
