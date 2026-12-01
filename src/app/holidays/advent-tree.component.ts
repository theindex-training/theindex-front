import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { treeHasStar, treeOrnaments } from './advent-tree';
import { HolidayService } from './holiday.service';

/**
 * The Advent calendar's Christmas tree (decorative, `aria-hidden`: the calendar says how many doors
 * are open): an ornament for every opened door, the star once door 24 is open. An ornament hung
 * now drops in; with reduced motion it just appears.
 */
@Component({
  selector: 'app-advent-tree',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './advent-tree.component.html',
  styleUrl: './advent-tree.component.scss',
  host: { 'aria-hidden': 'true', 'data-testid': 'advent-tree' },
})
export class AdventTreeComponent {
  private readonly holidays = inject(HolidayService);

  private readonly opened = computed(() =>
    this.holidays
      .openedDoors()
      .filter((day) => day <= this.holidays.state().adventDay),
  );
  readonly ornaments = computed(() => treeOrnaments(this.opened()));
  readonly star = computed(() => treeHasStar(this.opened()));

  /** The doors opened before this tree was drawn: their ornaments are already up. */
  private readonly hungBefore = new Set(this.holidays.openedDoors());

  isNew(day: number): boolean {
    return !this.hungBefore.has(day);
  }
}
