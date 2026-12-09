import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { IconComponent } from '../components/icon/icon.component';
import { UiMessage, apiErrorMessage, i18nMessage } from '../i18n/ui-message';
import { UiMessagePipe } from '../i18n/ui-message.pipe';
import { InstallService } from '../install/install.service';
import { PushEnableFailure, PushService } from '../services/push.service';
import {
  pushInviteAnswered,
  pushInviteWanted,
  storePushInviteAnswer,
} from './push-device';

/**
 * The invitation to get notifications on this device, once, at the top of both dashboards: only
 * where one tap turns push on (an iPhone's home-screen app, Android, a computer; never while the
 * install invitation shows), on a device never asked before, and only when the API sends push.
 * "Turn on" asks the browser at once; "Not now" ends it on this device for good.
 */
@Component({
  selector: 'app-push-invite',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, UiMessagePipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './push-invite.component.html',
  // The install invitation's card: the two never show together.
  styleUrl: '../install/install-invite.component.scss',
})
export class PushInviteComponent {
  private readonly push = inject(PushService);
  private readonly install = inject(InstallService);

  readonly shown = signal(false);
  readonly busy = signal(false);
  readonly done = signal(false);
  readonly error = signal<UiMessage | null>(null);
  private publicKey: string | null = null;

  constructor() {
    void this.check();
  }

  /** Asks the API only when this device could be invited. */
  private async check(): Promise<void> {
    if (
      this.install.invite() ||
      !pushInviteWanted(this.install.platform, {
        supported: this.push.supported,
        standalone: this.install.standalone(),
        permission: this.push.permission(),
        answered: pushInviteAnswered(),
      })
    ) {
      return;
    }
    // A build without the service worker (`ng serve`) can't get push.
    const registration = await navigator.serviceWorker
      .getRegistration()
      .catch(() => undefined);
    if (!registration) return;
    const settings = await firstValueFrom(this.push.settings()).catch(
      () => null,
    );
    if (!settings?.available || !settings.publicKey) return;
    this.publicKey = settings.publicKey;
    this.shown.set(true);
  }

  async turnOn(): Promise<void> {
    if (!this.publicKey || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.push.enable(this.publicKey);
      storePushInviteAnswer('ON');
      this.done.set(true);
    } catch (error) {
      this.error.set(
        error instanceof PushEnableFailure
          ? i18nMessage(`notifications.settings.device.errors.${error.reason}`)
          : apiErrorMessage(
              error,
              'notifications.settings.device.errors.FAILED',
            ),
      );
    }
    this.busy.set(false);
  }

  notNow(): void {
    storePushInviteAnswer('NOT_NOW');
    this.shown.set(false);
  }

  close(): void {
    this.shown.set(false);
  }
}
