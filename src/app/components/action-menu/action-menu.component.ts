import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  ViewChild,
  OnDestroy,
  inject,
} from '@angular/core';
import { IconComponent, IconName } from '../icon/icon.component';

/** One action of an `app-action-menu`. */
export interface ActionMenuItem {
  /** Emitted by `choose`. */
  id: string;
  /** Translated text. */
  label: string;
  icon?: IconName;
  /** A destructive action, in the danger colour. */
  danger?: boolean;
  /** The action's `data-testid`. */
  testId?: string;
}

let nextId = 0;

/**
 * A "⋯" button that opens a short list of the actions people seldom need (a post's Report,
 * Remove…). A disclosure, not an ARIA menu: the button says whether it is open and the actions
 * are plain buttons in tab order. Opening focuses the first action; Escape, a click outside or
 * focus leaving it closes it, and choosing an action closes it and returns focus to the button.
 *
 * The list is fixed to the window under the button (above it when the window has no room
 * below), so a card that clips its rows (`.list-card`'s `overflow: hidden`) can't cut it off or
 * scroll to show it. Scrolling or resizing closes it, since it would no longer sit by its button.
 */
@Component({
  selector: 'app-action-menu',
  standalone: true,
  imports: [IconComponent],
  templateUrl: './action-menu.component.html',
  styleUrl: './action-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class ActionMenuComponent implements OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cdr = inject(ChangeDetectorRef);

  /** The button's accessible name (translated). */
  @Input({ required: true }) label!: string;
  @Input({ required: true }) items: ActionMenuItem[] = [];
  @Input() disabled = false;

  /** The chosen action's id. */
  @Output() readonly choose = new EventEmitter<string>();

  @ViewChild('trigger') private trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('list') private list?: ElementRef<HTMLElement>;

  readonly menuId = `action-menu-${++nextId}`;
  open = false;
  /** Where the list sits in the window. */
  position = { top: 0, left: 0 };

  /** Any scroll (the page's or a container's) or a resize moves the button away. */
  private readonly moved = (): void => this.close();

  toggle(): void {
    if (this.open) {
      this.close();
      return;
    }
    this.open = true;
    this.cdr.detectChanges();
    this.place();
    window.addEventListener('scroll', this.moved, true);
    window.addEventListener('resize', this.moved);
    // Without scrolling: a scroll would close it again.
    this.host.nativeElement
      .querySelector<HTMLButtonElement>('.action-menu__item')
      ?.focus({ preventScroll: true });
  }

  pick(item: ActionMenuItem): void {
    this.close();
    this.trigger?.nativeElement.focus();
    this.choose.emit(item.id);
  }

  @HostListener('keydown.escape')
  escape(): void {
    if (!this.open) return;
    this.close();
    this.trigger?.nativeElement.focus();
  }

  @HostListener('document:click', ['$event'])
  clickOutside(event: MouseEvent): void {
    if (this.open && !this.host.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }

  @HostListener('focusout', ['$event'])
  focusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (this.open && next && !this.host.nativeElement.contains(next)) {
      this.close();
    }
  }

  ngOnDestroy(): void {
    this.stopWatching();
  }

  private close(): void {
    this.stopWatching();
    if (!this.open) return;
    this.open = false;
    this.cdr.detectChanges();
  }

  private stopWatching(): void {
    window.removeEventListener('scroll', this.moved, true);
    window.removeEventListener('resize', this.moved);
  }

  /** Under the button, its right edge on the button's, kept inside the window. */
  private place(): void {
    const trigger = this.trigger?.nativeElement;
    const list = this.list?.nativeElement;
    if (!trigger || !list) return;
    const box = trigger.getBoundingClientRect();
    const margin = 8;
    const gap = 4;
    const width = list.offsetWidth;
    const height = list.offsetHeight;
    const below = box.bottom + gap;
    const above = box.top - gap - height;
    this.position = {
      top:
        below + height > window.innerHeight - margin && above >= margin
          ? above
          : below,
      left: Math.max(
        margin,
        Math.min(box.right - width, window.innerWidth - margin - width),
      ),
    };
    this.cdr.detectChanges();
  }
}
