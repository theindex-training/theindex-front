/**
 * The browser's push APIs for specs (jsdom has none): `Notification`, `PushManager` and a
 * service worker registration whose push manager hands out subscriptions. Plain TypeScript with
 * no test-framework globals (the app build type-checks it); it records what the page asked.
 */

/** A key shaped like the API's `publicKey` (65 bytes, base64url). */
export const TEST_PUBLIC_KEY =
  'BCv6JNA4rtQZN0uTtT-j4xz56RMoDX906jPRVjqMN4_xt3senINQjNtA7ywPUpPd0-GXu5jT8fHX4ugARAssL6M';

export interface FakeSubscription {
  endpoint: string;
  options: { applicationServerKey: ArrayBuffer | null };
  toJSON(): { endpoint: string; keys: { p256dh: string; auth: string } };
  unsubscribe(): Promise<boolean>;
}

export class FakePushBrowser {
  /** What `Notification.requestPermission()` answers next. */
  answer: NotificationPermission = 'granted';
  permission: NotificationPermission = 'default';
  subscription: FakeSubscription | null = null;
  /** The `applicationServerKey`s `subscribe()` was given, as bytes. */
  readonly subscribed: number[][] = [];
  unsubscribed = 0;
  permissionRequests = 0;
  /** No registration: a build without the service worker (`ng serve`). */
  noWorker = false;
  private readonly listeners: ((event: MessageEvent) => void)[] = [];
  private count = 0;

  /** Puts the fakes on `window` and `navigator`; `uninstall()` takes them away. */
  install(): void {
    const notification = {
      requestPermission: () => {
        this.permissionRequests += 1;
        this.permission = this.answer;
        return Promise.resolve(this.answer);
      },
    };
    Object.defineProperty(notification, 'permission', {
      get: () => this.permission,
    });
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: notification,
    });
    Object.defineProperty(window, 'PushManager', {
      configurable: true,
      value: function PushManager() {
        return undefined;
      },
    });
    const pushManager = {
      getSubscription: () => Promise.resolve(this.subscription),
      subscribe: (options: { applicationServerKey: Uint8Array }) => {
        this.subscribed.push([...options.applicationServerKey]);
        this.subscription = this.makeSubscription(options.applicationServerKey);
        return Promise.resolve(this.subscription);
      },
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: () =>
          Promise.resolve(this.noWorker ? undefined : { pushManager }),
        addEventListener: (
          type: string,
          listener: (event: MessageEvent) => void,
        ) => {
          if (type === 'message') this.listeners.push(listener);
        },
      },
    });
  }

  uninstall(): void {
    delete (window as unknown as Record<string, unknown>)['Notification'];
    delete (window as unknown as Record<string, unknown>)['PushManager'];
    delete (navigator as unknown as Record<string, unknown>)['serviceWorker'];
  }

  /** A subscription the browser already has (made earlier, with `key`). */
  existing(key: Uint8Array): FakeSubscription {
    this.subscription = this.makeSubscription(key);
    return this.subscription;
  }

  /** The service worker posts a message to the page (a tapped notification). */
  post(data: unknown): void {
    for (const listener of this.listeners) {
      listener(new MessageEvent('message', { data }));
    }
  }

  private makeSubscription(key: Uint8Array): FakeSubscription {
    this.count += 1;
    const n = this.count;
    const endpoint = `https://fcm.googleapis.com/fcm/send/device-${n}`;
    const subscription: FakeSubscription = {
      endpoint,
      options: { applicationServerKey: new Uint8Array(key).buffer },
      toJSON: () => ({
        endpoint,
        keys: { p256dh: `p256dh-${n}`, auth: `auth-${n}` },
      }),
      unsubscribe: () => {
        this.unsubscribed += 1;
        if (this.subscription === subscription) this.subscription = null;
        return Promise.resolve(true);
      },
    };
    return subscription;
  }
}
