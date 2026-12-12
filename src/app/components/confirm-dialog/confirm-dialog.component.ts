import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { IconComponent } from '../icon/icon.component';

/** What to ask; every text is already translated (the dialog is modal, so the language can't change under it). */
export interface ConfirmRequest {
  /** The dialog's heading, e.g. "Delete workout". */
  title: string;
  /** The question and its consequence. */
  message: string;
  /** The confirming button's label, e.g. "Delete". */
  confirm: string;
  /** The dismissing button's label; "Cancel" by default. */
  cancel?: string;
  /** `danger` (the default) for destructive actions, `primary` for the others. */
  tone?: 'danger' | 'primary';
}

/**
 * The app's confirmation, instead of the browser's `window.confirm`: a modal <dialog> with a
 * title, the question, Cancel (first, and focused) and the confirming button, plus a close button
 * (×) in its corner that cancels. Only those three answer it: Escape and a click outside do
 * nothing. Opened through `ConfirmService.ask()`, which adds one to the page.
 */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [TranslocoPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './confirm-dialog.component.html',
  styleUrl: './confirm-dialog.component.scss',
})
export class ConfirmDialogComponent implements OnDestroy {
  readonly request = signal<ConfirmRequest | null>(null);

  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly cancelButton =
    viewChild<ElementRef<HTMLButtonElement>>('cancel');
  private resolveAsk: ((confirmed: boolean) => void) | null = null;
  private returnFocusTo: HTMLElement | null = null;

  /** Shows the question; resolves true only for the confirming button. */
  open(request: ConfirmRequest): Promise<boolean> {
    // A new question replaces one still open, which counts as cancelled.
    this.settle(false);
    if (!this.returnFocusTo) {
      this.returnFocusTo = document.activeElement as HTMLElement | null;
    }
    this.request.set(request);
    this.changeDetector.detectChanges();
    this.show();
    // The safe choice has the focus, so Enter right away cancels.
    this.cancelButton()?.nativeElement.focus();
    return new Promise((resolve) => {
      this.resolveAsk = resolve;
    });
  }

  answer(confirmed: boolean): void {
    if (!this.request()) return;
    this.settle(confirmed);
    this.request.set(null);
    const dialog = this.dialog().nativeElement;
    if (dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
    const focus = this.returnFocusTo;
    this.returnFocusTo = null;
    if (focus?.isConnected) focus.focus();
  }

  /** Escape asks the dialog to close (`cancel`); it stays open. */
  preventCancel(event: Event): void {
    event.preventDefault();
  }

  /**
   * Chrome closes a dialog on a second Escape even when `cancel` is prevented; a keydown whose
   * default is prevented never asks to close it.
   */
  handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
    }
  }

  /** Closed by anything but an answer (the browser): it opens again until answered. */
  handleClose(): void {
    if (this.request()) {
      this.show();
    }
  }

  ngOnDestroy(): void {
    this.settle(false);
  }

  private show(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) return;
    // jsdom (the unit tests) has no showModal().
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  private settle(confirmed: boolean): void {
    const resolve = this.resolveAsk;
    this.resolveAsk = null;
    resolve?.(confirmed);
  }
}
