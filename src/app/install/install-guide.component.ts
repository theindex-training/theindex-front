import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { IconComponent } from '../components/icon/icon.component';
import { guideStepKeys, inAppNameKey } from './install-guide';
import { InstallService } from './install.service';

/**
 * How to put The Index on the home screen where the browser has no install dialog (iPhones,
 * Instagram's and Facebook's browsers, a browser menu): a modal dialog in the app root, opened by
 * `InstallService.start()`, with the steps for this device. Inside another app's browser it
 * offers to copy the link, to paste in the phone's own browser.
 */
@Component({
  selector: 'app-install-guide',
  standalone: true,
  imports: [TranslocoPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './install-guide.component.html',
  styleUrl: './install-guide.component.scss',
})
export class InstallGuideComponent {
  readonly install = inject(InstallService);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  /** The outcome of "Copy the link", announced under the button. */
  readonly copied = signal<'copied' | 'failed' | null>(null);

  constructor() {
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) return;
      if (this.install.guideOpen() && !dialog.open) {
        this.copied.set(null);
        dialog.showModal();
      } else if (!this.install.guideOpen() && dialog.open) {
        dialog.close();
      }
    });
  }

  steps(): string[] {
    return guideStepKeys(this.install.method());
  }

  appName(): string {
    return inAppNameKey(this.install.platform.inApp);
  }

  close(): void {
    this.install.closeGuide();
  }

  /** "Got it": the steps were followed, so the invitations end here. */
  done(): void {
    this.install.finishGuide();
  }

  /** Closed by Escape or the button: the service follows. */
  handleClose(): void {
    this.install.closeGuide();
  }

  installNow(): void {
    void this.install.start().then(() => this.install.closeGuide());
  }

  /** The page's address, for the phone's own browser. */
  async copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(location.href);
      this.copied.set('copied');
    } catch {
      this.copied.set('failed');
    }
  }
}
