import {
  ApplicationRef,
  ComponentRef,
  DestroyRef,
  EnvironmentInjector,
  Injectable,
  createComponent,
  inject,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import {
  ConfirmDialogComponent,
  ConfirmRequest,
} from './confirm-dialog.component';

/**
 * Asks the person to confirm an action, in the app's own dialog instead of `window.confirm`:
 * `if (!(await this.confirm.ask({ title, message, confirm }))) return;`. The dialog is added to
 * the page on the first question (so it works on every page, inside the shell or not) and only
 * its buttons answer it. Resolves true only when the action is confirmed.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly appRef = inject(ApplicationRef);
  private readonly injector = inject(EnvironmentInjector);
  private readonly document = inject(DOCUMENT);
  private dialog: ComponentRef<ConfirmDialogComponent> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      const dialog = this.dialog;
      this.dialog = null;
      if (!dialog) return;
      const host = dialog.location.nativeElement as HTMLElement;
      if (!dialog.hostView.destroyed) {
        this.appRef.detachView(dialog.hostView);
        dialog.destroy();
      }
      host.remove();
    });
  }

  ask(request: ConfirmRequest): Promise<boolean> {
    return this.host().instance.open(request);
  }

  private host(): ComponentRef<ConfirmDialogComponent> {
    if (!this.dialog) {
      this.dialog = createComponent(ConfirmDialogComponent, {
        environmentInjector: this.injector,
      });
      this.appRef.attachView(this.dialog.hostView);
      this.document.body.appendChild(
        this.dialog.location.nativeElement as HTMLElement,
      );
    }
    return this.dialog;
  }
}
