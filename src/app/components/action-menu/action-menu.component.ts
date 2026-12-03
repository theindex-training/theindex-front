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
 */
@Component({
  selector: 'app-action-menu',
  standalone: true,
  imports: [IconComponent],
  templateUrl: './action-menu.component.html',
  styleUrl: './action-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class ActionMenuComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cdr = inject(ChangeDetectorRef);

  /** The button's accessible name (translated). */
  @Input({ required: true }) label!: string;
  @Input({ required: true }) items: ActionMenuItem[] = [];
  @Input() disabled = false;

  /** The chosen action's id. */
  @Output() readonly choose = new EventEmitter<string>();

  @ViewChild('trigger') private trigger?: ElementRef<HTMLButtonElement>;

  readonly menuId = `action-menu-${++nextId}`;
  open = false;

  toggle(): void {
    this.open = !this.open;
    if (this.open) {
      this.cdr.detectChanges();
      this.host.nativeElement
        .querySelector<HTMLButtonElement>('.action-menu__item')
        ?.focus();
    }
  }

  pick(item: ActionMenuItem): void {
    this.open = false;
    this.trigger?.nativeElement.focus();
    this.choose.emit(item.id);
  }

  @HostListener('keydown.escape')
  escape(): void {
    if (!this.open) return;
    this.open = false;
    this.trigger?.nativeElement.focus();
  }

  @HostListener('document:click', ['$event'])
  clickOutside(event: MouseEvent): void {
    if (this.open && !this.host.nativeElement.contains(event.target as Node)) {
      this.open = false;
    }
  }

  @HostListener('focusout', ['$event'])
  focusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (this.open && next && !this.host.nativeElement.contains(next)) {
      this.open = false;
    }
  }
}
