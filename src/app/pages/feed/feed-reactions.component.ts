import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { IconComponent } from '../../components/icon/icon.component';
import {
  REACTION_TYPES,
  ReactionSummary,
  ReactionType,
} from '../../services/feed.service';
import { REACTION_EMOJI } from './feed-view';

/** How long a press on the reaction button opens the picker (phones). */
export const LONG_PRESS_MS = 500;

/**
 * A post's action bar, icons only: for members the reaction button (an outlined thumb, or the
 * viewer's emoji once they reacted; a tap gives Like or takes one's reaction back, a long press
 * opens the picker) and a button that opens the picker of the seven reactions, then what the post
 * projects (its comments' link), and at the end the three most given reactions and the total (a
 * button listing who reacted).
 */
@Component({
  selector: 'app-feed-reactions',
  standalone: true,
  imports: [TranslocoPipe, IconComponent],
  templateUrl: './feed-reactions.component.html',
  styleUrl: './feed-reactions.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FeedReactionsComponent implements OnDestroy {
  private readonly cdr = inject(ChangeDetectorRef);

  @Input({ required: true }) summary!: ReactionSummary;
  @Input() canReact = false;
  @Input() busy = false;
  /** For the controls' ids. */
  @Input({ required: true }) postId!: string;

  /** The viewer's new reaction, or null to take theirs back. */
  @Output() readonly react = new EventEmitter<ReactionType | null>();
  @Output() readonly showWho = new EventEmitter<void>();

  readonly types = REACTION_TYPES;
  readonly emoji = REACTION_EMOJI;
  open = false;

  private pressTimer: ReturnType<typeof setTimeout> | null = null;
  private pressed = false;

  /** The reaction button's reaction: the viewer's, else Like. */
  get shown(): ReactionType {
    return this.summary.mine ?? 'LIKE';
  }

  toggle(): void {
    if (this.pressed) {
      this.pressed = false;
      return;
    }
    this.react.emit(this.summary.mine ? null : 'LIKE');
  }

  pick(type: ReactionType): void {
    this.open = false;
    this.react.emit(this.summary.mine === type ? null : type);
  }

  togglePicker(): void {
    this.open = !this.open;
  }

  close(): void {
    this.open = false;
  }

  pressStart(event: PointerEvent): void {
    if (event.pointerType === 'mouse') return;
    this.pressEnd();
    this.pressTimer = setTimeout(() => {
      this.pressed = true;
      this.open = true;
      this.cdr.detectChanges();
    }, LONG_PRESS_MS);
  }

  pressEnd(): void {
    if (this.pressTimer) clearTimeout(this.pressTimer);
    this.pressTimer = null;
  }

  ngOnDestroy(): void {
    this.pressEnd();
  }
}
