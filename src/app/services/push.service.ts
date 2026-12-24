import { HttpClient } from '@angular/common/http';
import { effect, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '@environments/environment';
import { firstValueFrom, Observable } from 'rxjs';
import { LanguageService } from '../i18n/language.service';
import { AppPlatform, Browser, appPlatform } from '../install/install-platform';
import { InstallService } from '../install/install.service';
import {
  readStoredDevice,
  safeAppPath,
  sameServerKey,
  serverKeyBytes,
  storeDevice,
} from '../push/push-device';
import { AuthService } from './auth.service';
import { NotificationsService } from './notifications.service';

/** What a person turns push on or off for (theindex-api `push/push-groups.ts`). */
export type PushGroup =
  | 'TRAININGS'
  | 'SUBSCRIPTION'
  | 'BADGES'
  | 'CHALLENGE'
  | 'FRIENDS'
  | 'COMMENTS'
  | 'REACTIONS'
  | 'ACCOUNTS'
  | 'SETTLEMENTS'
  | 'REPORTS'
  | 'FEEDBACK';

/** One of the account's devices that gets push. */
export interface PushDevice {
  id: string;
  platform: AppPlatform;
  browser: Browser;
  lang: 'bg' | 'en';
  createdAt: string;
  lastSuccessAt: string | null;
}

/** "HH:mm" on the gym's clock (Europe/Sofia). */
export interface QuietHours {
  enabled: boolean;
  start: string;
  end: string;
}

/** theindex-api `GET /api/push/settings`. */
export interface PushSettings {
  /** Whether the API can send push (its VAPID keys are set). */
  available: boolean;
  publicKey: string | null;
  /** Only the groups that can reach the account, in the page's order. */
  groups: { group: PushGroup; enabled: boolean }[];
  quietHours: QuietHours;
  devices: PushDevice[];
}

export interface PushSettingsChange {
  groups?: { group: PushGroup; enabled: boolean }[];
  quietHours?: QuietHours;
}

/** Why turning push on didn't work. */
export type PushEnableError = 'DENIED' | 'DISMISSED' | 'NO_WORKER' | 'FAILED';

export class PushEnableFailure extends Error {
  constructor(readonly reason: PushEnableError) {
    super(reason);
  }
}

/**
 * Push notifications on this device (theindex-api `/api/push`): the account's choices, turning
 * push on or off here, keeping this device's entry up to date, and the app icon's badge.
 * Created by `AppComponent`, so it hears a tapped notification and a sign-out from the start.
 */
@Injectable({ providedIn: 'root' })
export class PushService {
  private readonly baseUrl = `${environment.apiUrl}/push`;
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly install = inject(InstallService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationsService);

  /** The browser can receive push: a service worker, the Push API and notifications. */
  readonly supported =
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    typeof window !== 'undefined' &&
    'PushManager' in window &&
    'Notification' in window;

  readonly permission = signal<NotificationPermission>(
    this.supported ? Notification.permission : 'default',
  );

  constructor() {
    this.auth.onSignOut(() => this.forgetDevice());
    if (this.supported) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        const data = event.data as { type?: unknown; url?: unknown } | null;
        const url = safeAppPath(data?.url);
        if (data?.type === 'open-notification' && url) {
          void this.router.navigateByUrl(url);
        }
      });
    }
    // The app icon's badge follows the unread count (installed apps that support it).
    effect(() => setAppBadge(this.notifications.unread()));
    // A language switch rewrites this device's pushes.
    let lastLang = this.language.lang();
    effect(() => {
      const lang = this.language.lang();
      if (lang !== lastLang) {
        lastLang = lang;
        void this.sync();
      }
    });
  }

  settings(): Observable<PushSettings> {
    return this.http.get<PushSettings>(`${this.baseUrl}/settings`);
  }

  saveSettings(change: PushSettingsChange): Observable<PushSettings> {
    return this.http.put<PushSettings>(`${this.baseUrl}/settings`, change);
  }

  removeDevice(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/subscriptions/${id}`);
  }

  sendTest(subscriptionId?: string): Observable<{ sent: number }> {
    return this.http.post<{ sent: number }>(
      `${this.baseUrl}/test`,
      subscriptionId ? { subscriptionId } : {},
    );
  }

  /** This device's id at the API, while it is the signed-in account's. */
  thisDeviceId(): string | null {
    const stored = readStoredDevice();
    return stored && stored.accountId === this.auth.getAccountId()
      ? stored.id
      : null;
  }

  /**
   * Turns push on here: asks for permission (call it from a click), subscribes the browser with
   * the API's key and adds this device to the account.
   */
  async enable(publicKey: string): Promise<PushDevice> {
    const answer = await Notification.requestPermission();
    this.permission.set(answer);
    if (answer === 'denied') throw new PushEnableFailure('DENIED');
    if (answer !== 'granted') throw new PushEnableFailure('DISMISSED');
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) throw new PushEnableFailure('NO_WORKER');
    let subscription: PushSubscription;
    try {
      subscription = await this.browserSubscription(registration, publicKey);
    } catch {
      throw new PushEnableFailure('FAILED');
    }
    return this.register(subscription);
  }

  /** Turns push off here: this device leaves the account and the browser's subscription ends. */
  async disable(deviceId: string | null = this.thisDeviceId()): Promise<void> {
    if (deviceId) {
      await firstValueFrom(this.removeDevice(deviceId));
    }
    storeDevice(null);
    const subscription = await this.currentSubscription();
    await subscription?.unsubscribe().catch(() => false);
  }

  /**
   * Keeps this device's entry in step (its keys, the app's language) whenever the app opens with
   * someone signed in and push on here. Someone else signed in on this device: its subscription
   * ends, so the earlier account's notifications stop coming here.
   */
  async sync(): Promise<void> {
    const accountId = this.auth.getAccountId();
    if (!this.supported || !accountId) return;
    this.permission.set(Notification.permission);
    const stored = readStoredDevice();
    const subscription = await this.currentSubscription();
    if (!stored || !subscription) return;
    if (stored.accountId !== accountId) {
      storeDevice(null);
      await subscription.unsubscribe().catch(() => false);
      return;
    }
    if (Notification.permission !== 'granted') return;
    await this.register(subscription).catch(() => undefined);
  }

  /** The browser's subscription with this key (made again when the API's key changed). */
  private async browserSubscription(
    registration: ServiceWorkerRegistration,
    publicKey: string,
  ): Promise<PushSubscription> {
    const existing = await registration.pushManager.getSubscription();
    if (
      existing &&
      sameServerKey(existing.options.applicationServerKey, publicKey)
    ) {
      return existing;
    }
    await existing?.unsubscribe();
    return registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: serverKeyBytes(publicKey),
    });
  }

  private async register(subscription: PushSubscription): Promise<PushDevice> {
    const json = subscription.toJSON();
    const device = await firstValueFrom(
      this.http.post<PushDevice>(`${this.baseUrl}/subscriptions`, {
        endpoint: subscription.endpoint,
        keys: { p256dh: json.keys?.['p256dh'], auth: json.keys?.['auth'] },
        platform: appPlatform(this.install.platform),
        browser: this.install.platform.browser,
        lang: this.language.lang(),
      }),
    );
    const accountId = this.auth.getAccountId();
    if (accountId) storeDevice({ id: device.id, accountId });
    return device;
  }

  private async currentSubscription(): Promise<PushSubscription | null> {
    if (!this.supported) return null;
    const registration = await navigator.serviceWorker
      .getRegistration()
      .catch(() => undefined);
    return (await registration?.pushManager.getSubscription()) ?? null;
  }

  /**
   * Signing out on purpose: this device leaves the account (the request goes out now, while the
   * token still works) and the browser's subscription ends, so nothing more comes here.
   */
  private forgetDevice(): void {
    const deviceId = this.thisDeviceId();
    if (deviceId) {
      this.removeDevice(deviceId).subscribe({ error: () => undefined });
    }
    storeDevice(null);
    setAppBadge(0);
    void this.currentSubscription().then((subscription) =>
      subscription?.unsubscribe().catch(() => false),
    );
  }
}

/** The app icon's badge; browsers without one, or that refuse it, are left alone. */
function setAppBadge(count: number): void {
  const nav = navigator as Navigator & {
    setAppBadge?: (n: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  if (!nav.setAppBadge || !nav.clearAppBadge) return;
  const done = count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge();
  done.catch(() => undefined);
}
