import {
  Component,
  EventEmitter,
  Input,
  Output,
  ChangeDetectionStrategy,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

export interface SegmentedOption<T extends string = string> {
  value: T;
  /** Translation key, e.g. 'common.active' (or plain text with `translateLabels` off). */
  label: string;
}

let nextId = 0;

/**
 * Single-choice segmented control, e.g. All / Active / Inactive. Built on native radios, so it is
 * announced as a group and arrow keys move the selection. Use with [(value)].
 */
@Component({
  selector: 'app-segmented-control',
  standalone: true,
  imports: [TranslocoPipe],
  templateUrl: './segmented-control.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './segmented-control.component.scss',
})
export class SegmentedControlComponent<T extends string = string> {
  /** Accessible name of the group (visually hidden, already translated), e.g. "Status". */
  @Input({ required: true }) label = '';
  @Input({ required: true }) options: SegmentedOption<T>[] = [];
  @Input({ required: true }) value!: T;
  /** false when the labels are already text (e.g. gym names), not translation keys. */
  @Input() translateLabels = true;
  /**
   * Phones: each option as wide as its label (the spare width shared out), instead of equal
   * widths, so the control fits beside other controls on one line.
   */
  @Input() fit = false;
  @Output() readonly valueChange = new EventEmitter<T>();

  readonly name = `segmented-${nextId++}`;

  select(value: T): void {
    if (value !== this.value) {
      this.value = value;
      this.valueChange.emit(value);
    }
  }
}
