import { InstallPlatform } from '../install/install-platform';

/**
 * Push on this device (pure; CLAUDE.md, "Push notifications"):
 * - `IN_APP`: inside Instagram, Facebook...: no push there; open the app in the phone's browser.
 * - `IOS_HOME_SCREEN`: an iPhone or iPad in a browser tab: only the app on the home screen gets
 *   push (iOS 16.4 and later), so it must be installed first.
 * - `UNSUPPORTED`: this browser can't receive push (or this build has no service worker).
 * - `UNAVAILABLE`: the API isn't set up to send push yet.
 * - `BLOCKED`: the person said no to notifications; only the browser's settings can undo it.
 * - `OFF` / `ON`: whether this device gets them.
 */
export type PushDeviceState =
  | 'IN_APP'
  | 'IOS_HOME_SCREEN'
  | 'UNSUPPORTED'
  | 'UNAVAILABLE'
  | 'BLOCKED'
  | 'OFF'
  | 'ON';

export interface PushEnvironment {
  /** The browser has a service worker, the Push API and notifications. */
  supported: boolean;
  /** Running as the installed app (home screen, Dock). */
  standalone: boolean;
  permission: NotificationPermission;
  /** The API has VAPID keys (`available` in `GET /api/push/settings`). */
  available: boolean;
  /** This device is one of the account's devices. */
  subscribed: boolean;
}

export function pushDeviceState(
  platform: InstallPlatform,
  env: PushEnvironment,
): PushDeviceState {
  if (platform.inApp) return 'IN_APP';
  if (platform.os === 'IOS' && !env.standalone) return 'IOS_HOME_SCREEN';
  if (!env.supported) return 'UNSUPPORTED';
  if (!env.available) return 'UNAVAILABLE';
  if (env.permission === 'denied') return 'BLOCKED';
  return env.subscribed && env.permission === 'granted' ? 'ON' : 'OFF';
}

/** The key the API gives (`publicKey`, base64url) as `applicationServerKey` takes it. */
export function serverKeyBytes(publicKey: string): Uint8Array<ArrayBuffer> {
  const base64 = publicKey.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Whether a browser subscription was made with this key (else it must be made again). */
export function sameServerKey(
  current: ArrayBuffer | null | undefined,
  publicKey: string,
): boolean {
  if (!current) return false;
  const wanted = serverKeyBytes(publicKey);
  const have = new Uint8Array(current);
  return (
    have.length === wanted.length && have.every((byte, i) => byte === wanted[i])
  );
}

/** What this browser remembers: its device id at the API and the account it belongs to. */
export interface StoredPushDevice {
  id: string;
  accountId: string;
}

export const PUSH_DEVICE_KEY = 'pushDevice';

export function readStoredDevice(): StoredPushDevice | null {
  try {
    const value = JSON.parse(
      localStorage.getItem(PUSH_DEVICE_KEY) ?? 'null',
    ) as Partial<StoredPushDevice> | null;
    return typeof value?.id === 'string' && typeof value.accountId === 'string'
      ? { id: value.id, accountId: value.accountId }
      : null;
  } catch {
    return null;
  }
}

export function storeDevice(device: StoredPushDevice | null): void {
  if (device) localStorage.setItem(PUSH_DEVICE_KEY, JSON.stringify(device));
  else localStorage.removeItem(PUSH_DEVICE_KEY);
}

/** A tap on a push leads only to the app's own pages (the service worker checks this too). */
export function safeAppPath(url: unknown): string | null {
  return typeof url === 'string' &&
    url.startsWith('/') &&
    !url.startsWith('//') &&
    !url.startsWith('/\\')
    ? url
    : null;
}

/**
 * The dashboards' one-time invitation to turn push on (`app-push-invite`): only where it can be
 * turned on with one tap (`OFF`), on a device that was never asked (the browser's permission still
 * `default`), and not once it was answered here ("Not now" or turned on).
 */
export function pushInviteWanted(
  platform: InstallPlatform,
  env: Omit<PushEnvironment, 'available' | 'subscribed'> & {
    answered: boolean;
  },
): boolean {
  return (
    !env.answered &&
    env.permission === 'default' &&
    pushDeviceState(platform, {
      ...env,
      available: true,
      subscribed: false,
    }) === 'OFF'
  );
}

/** Whether this device answered the invitation (localStorage `pushInvite`, kept for good). */
export const PUSH_INVITE_KEY = 'pushInvite';

export function pushInviteAnswered(): boolean {
  try {
    return localStorage.getItem(PUSH_INVITE_KEY) !== null;
  } catch {
    return false;
  }
}

export function storePushInviteAnswer(answer: 'NOT_NOW' | 'ON'): void {
  try {
    localStorage.setItem(
      PUSH_INVITE_KEY,
      JSON.stringify({ answer, at: new Date().toISOString() }),
    );
  } catch {
    // Storage full or off: the invitation may come again, which is harmless.
  }
}
