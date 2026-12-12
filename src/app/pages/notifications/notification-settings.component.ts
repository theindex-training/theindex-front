import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ChipComponent } from '../../components/chip/chip.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { IconComponent } from '../../components/icon/icon.component';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { SkeletonListComponent } from '../../components/skeleton-list/skeleton-list.component';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { UiMessage, apiErrorMessage, i18nMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { InstallService } from '../../install/install.service';
import { PushDeviceState, pushDeviceState } from '../../push/push-device';
import {
  PushDevice,
  PushEnableFailure,
  PushGroup,
  PushService,
  PushSettings,
} from '../../services/push.service';
import { ConfirmService } from '../../components/confirm-dialog/confirm.service';

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Quiet hours need different start and end times (the API refuses the same). */
function differentTimes(group: AbstractControl): ValidationErrors | null {
  const { enabled, start, end } = group.value as {
    enabled: boolean;
    start: string;
    end: string;
  };
  return enabled && start && start === end ? { sameTimes: true } : null;
}

/**
 * Push notifications (`/notifications/settings`, every role): this device (on, off, or why it
 * can't), what is sent (the groups that reach the account), the quiet hours and the account's
 * devices (theindex-api `/api/push`).
 */
@Component({
  selector: 'app-notification-settings',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    UiMessagePipe,
    ChipComponent,
    EmptyStateComponent,
    IconComponent,
    PageHeaderComponent,
    SkeletonListComponent,
  ],
  templateUrl: './notification-settings.component.html',
  styleUrl: './notification-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class NotificationSettingsComponent implements OnInit {
  private readonly confirmService = inject(ConfirmService);
  readonly push = inject(PushService);
  readonly install = inject(InstallService);
  private readonly language = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);
  private readonly cdr = inject(ChangeDetectorRef);

  loading = true;
  errorMessage: UiMessage | null = null;
  readonly settings = signal<PushSettings | null>(null);

  /** Turning push on or off here, or sending the test. */
  deviceBusy: 'on' | 'off' | 'test' | null = null;
  deviceError: UiMessage | null = null;
  testResult: 'sent' | 'none' | null = null;

  /** The group being saved, and a failed save (the switch goes back). */
  savingGroup: PushGroup | null = null;
  groupsError: UiMessage | null = null;
  groupsSaved = false;

  readonly quietForm = inject(FormBuilder).nonNullable.group(
    {
      enabled: [true],
      start: ['22:00', [Validators.required, Validators.pattern(CLOCK)]],
      end: ['07:00', [Validators.required, Validators.pattern(CLOCK)]],
    },
    { validators: differentTimes },
  );
  savingQuiet = false;
  quietError: UiMessage | null = null;
  quietSaved = false;

  removingDevice: string | null = null;
  devicesError: UiMessage | null = null;

  /** This device's id at the API, while it is one of the account's devices. */
  readonly thisDeviceId = signal<string | null>(null);

  readonly deviceState = computed<PushDeviceState>(() => {
    const settings = this.settings();
    const id = this.thisDeviceId();
    return pushDeviceState(this.install.platform, {
      supported: this.push.supported,
      standalone: this.install.standalone(),
      permission: this.push.permission(),
      available: settings?.available ?? false,
      subscribed: !!id && !!settings?.devices.some((d) => d.id === id),
    });
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.push.settings().subscribe({
      next: (settings) => {
        this.apply(settings);
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(
          error,
          'notifications.settings.loadError',
        );
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  // ---- this device ----

  async turnOn(): Promise<void> {
    const publicKey = this.settings()?.publicKey;
    if (!publicKey || this.deviceBusy) return;
    this.deviceBusy = 'on';
    this.deviceError = null;
    this.testResult = null;
    this.cdr.detectChanges();
    try {
      await this.push.enable(publicKey);
      await this.reloadQuietly();
    } catch (error) {
      this.deviceError =
        error instanceof PushEnableFailure
          ? i18nMessage(`notifications.settings.device.errors.${error.reason}`)
          : apiErrorMessage(
              error,
              'notifications.settings.device.errors.FAILED',
            );
    }
    this.deviceBusy = null;
    this.cdr.detectChanges();
  }

  async turnOff(): Promise<void> {
    if (this.deviceBusy) return;
    this.deviceBusy = 'off';
    this.deviceError = null;
    this.testResult = null;
    this.cdr.detectChanges();
    try {
      await this.push.disable();
      await this.reloadQuietly();
    } catch (error) {
      this.deviceError = apiErrorMessage(
        error,
        'notifications.settings.device.errors.offFailed',
      );
    }
    this.deviceBusy = null;
    this.cdr.detectChanges();
  }

  sendTest(): void {
    const id = this.thisDeviceId();
    if (!id || this.deviceBusy) return;
    this.deviceBusy = 'test';
    this.deviceError = null;
    this.testResult = null;
    this.cdr.detectChanges();
    this.push.sendTest(id).subscribe({
      next: ({ sent }) => {
        this.testResult = sent > 0 ? 'sent' : 'none';
        this.deviceBusy = null;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.deviceError = apiErrorMessage(
          error,
          'notifications.settings.device.errors.testFailed',
        );
        this.deviceBusy = null;
        this.cdr.detectChanges();
      },
    });
  }

  // ---- what is sent ----

  toggleGroup(group: PushGroup, enabled: boolean): void {
    const settings = this.settings();
    if (!settings) return;
    this.savingGroup = group;
    this.groupsError = null;
    this.groupsSaved = false;
    // The switch shows the choice at once; a refused save puts it back.
    this.settings.set({
      ...settings,
      groups: settings.groups.map((g) =>
        g.group === group ? { group, enabled } : g,
      ),
    });
    this.cdr.detectChanges();
    this.push.saveSettings({ groups: [{ group, enabled }] }).subscribe({
      next: (saved) => {
        this.settings.set(saved);
        this.savingGroup = null;
        this.groupsSaved = true;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.settings.set(settings);
        this.groupsError = apiErrorMessage(
          error,
          'notifications.settings.saveError',
        );
        this.savingGroup = null;
        this.cdr.detectChanges();
      },
    });
  }

  // ---- quiet hours ----

  saveQuietHours(): void {
    this.quietForm.markAllAsTouched();
    this.quietSaved = false;
    this.quietError = null;
    if (this.quietForm.invalid || this.savingQuiet) {
      this.cdr.detectChanges();
      return;
    }
    this.savingQuiet = true;
    this.cdr.detectChanges();
    this.push
      .saveSettings({ quietHours: this.quietForm.getRawValue() })
      .subscribe({
        next: (saved) => {
          this.apply(saved);
          this.savingQuiet = false;
          this.quietSaved = true;
          this.cdr.detectChanges();
        },
        error: (error: unknown) => {
          this.quietError = apiErrorMessage(
            error,
            'notifications.settings.saveError',
          );
          this.savingQuiet = false;
          this.cdr.detectChanges();
        },
      });
  }

  clockInvalid(name: 'start' | 'end'): boolean {
    const control = this.quietForm.controls[name];
    return control.touched && control.invalid;
  }

  sameTimes(): boolean {
    return this.quietForm.touched && this.quietForm.hasError('sameTimes');
  }

  // ---- devices ----

  deviceName(device: PushDevice): string {
    const t = (key: string) => this.language.t(key);
    return this.language.t('notifications.settings.devices.name', {
      browser: t(`notifications.settings.browsers.${device.browser}`),
      platform: t(`notifications.settings.platforms.${device.platform}`),
    });
  }

  deviceMeta(device: PushDevice): string {
    const added = this.language.t('notifications.settings.devices.added', {
      date: this.format.date(device.createdAt),
    });
    if (!device.lastSuccessAt) return added;
    return `${added} · ${this.language.t(
      'notifications.settings.devices.lastDelivered',
      { date: this.format.date(device.lastSuccessAt) },
    )}`;
  }

  async removeDevice(device: PushDevice): Promise<void> {
    const name = this.deviceName(device);
    if (this.removingDevice) {
      return;
    }
    const confirmed = await this.confirmService.ask({
      title: this.language.t(
        'notifications.settings.devices.removeConfirmTitle',
      ),
      message: this.language.t('notifications.settings.devices.removeConfirm', {
        name,
      }),
      confirm: this.language.t('common.remove'),
    });
    if (!confirmed || this.removingDevice) {
      return;
    }
    this.removingDevice = device.id;
    this.devicesError = null;
    this.cdr.detectChanges();
    try {
      if (device.id === this.thisDeviceId()) {
        // This device: its browser subscription ends too.
        await this.push.disable(device.id);
      } else {
        await firstValueFrom(this.push.removeDevice(device.id), {
          defaultValue: undefined,
        });
      }
      await this.reloadQuietly();
    } catch (error) {
      this.devicesError = apiErrorMessage(
        error,
        'notifications.settings.devices.removeError',
      );
    }
    this.removingDevice = null;
    this.cdr.detectChanges();
  }

  /** Asks again after a change, keeping the page as it is while it loads. */
  private async reloadQuietly(): Promise<void> {
    try {
      this.apply(await firstValueFrom(this.push.settings()), false);
    } catch {
      // The change itself went through; the page shows it on the next visit.
    }
  }

  private apply(settings: PushSettings, resetQuiet = true): void {
    this.settings.set(settings);
    this.thisDeviceId.set(this.push.thisDeviceId());
    if (resetQuiet) {
      this.quietForm.reset(settings.quietHours);
    }
  }
}
