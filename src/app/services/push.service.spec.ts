import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { LanguageService } from '../i18n/language.service';
import { PUSH_DEVICE_KEY, serverKeyBytes } from '../push/push-device';
import { signInAs } from '../../testing/jwt';
import { FakePushBrowser, TEST_PUBLIC_KEY } from '../../testing/push';
import { AuthService } from './auth.service';
import { authInterceptor } from './auth.interceptor';
import { NotificationsService } from './notifications.service';
import { PushEnableFailure, PushService } from './push.service';

@Component({ template: '' })
class StubComponent {}

const device = (id: string, lang = 'en') => ({
  id,
  platform: 'DESKTOP',
  browser: 'OTHER',
  lang,
  createdAt: '2026-12-08T10:00:00.000Z',
  lastSuccessAt: null,
});

const flushAsync = () => new Promise<void>((resolve) => setTimeout(resolve));

describe('PushService', () => {
  let browser: FakePushBrowser;
  let http: HttpTestingController;

  function setup(): PushService {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', component: StubComponent }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(PushService);
  }

  beforeEach(() => {
    localStorage.clear();
    signInAs('TRAINEE', { sub: 'account-ana' });
    browser = new FakePushBrowser();
    browser.install();
  });

  afterEach(() => {
    http.verify();
    browser.uninstall();
  });

  /** Turns push on and answers the API, as the settings page's button does. */
  async function enable(push: PushService, id = 'device-1') {
    const done = push.enable(TEST_PUBLIC_KEY);
    await flushAsync();
    const post = http.expectOne('/api/push/subscriptions');
    post.flush(device(id));
    await done;
    return post.request;
  }

  it('turns push on: asks permission, subscribes with the API key and adds this device', async () => {
    const push = setup();

    const request = await enable(push);

    expect(browser.permissionRequests).toBe(1);
    expect(browser.subscribed).toEqual([[...serverKeyBytes(TEST_PUBLIC_KEY)]]);
    expect(request.method).toBe('POST');
    expect(request.body).toEqual({
      endpoint: 'https://fcm.googleapis.com/fcm/send/device-1',
      keys: { p256dh: 'p256dh-1', auth: 'auth-1' },
      platform: 'DESKTOP',
      browser: 'OTHER',
      lang: 'en',
    });
    expect(JSON.parse(localStorage.getItem(PUSH_DEVICE_KEY)!)).toEqual({
      id: 'device-1',
      accountId: 'account-ana',
    });
    expect(push.thisDeviceId()).toBe('device-1');
    expect(push.permission()).toBe('granted');
  });

  it('refuses without permission, and asks nothing of the API', async () => {
    const push = setup();
    browser.answer = 'denied';
    await expect(push.enable(TEST_PUBLIC_KEY)).rejects.toEqual(
      new PushEnableFailure('DENIED'),
    );
    browser.answer = 'default';
    await expect(push.enable(TEST_PUBLIC_KEY)).rejects.toEqual(
      new PushEnableFailure('DISMISSED'),
    );
    browser.answer = 'granted';
    browser.noWorker = true;
    await expect(push.enable(TEST_PUBLIC_KEY)).rejects.toEqual(
      new PushEnableFailure('NO_WORKER'),
    );
    expect(browser.subscribed).toEqual([]);
    expect(push.thisDeviceId()).toBeNull();
  });

  it('keeps a subscription made with the same key, and makes it again for another key', async () => {
    const push = setup();
    browser.existing(serverKeyBytes(TEST_PUBLIC_KEY));
    await enable(push);
    expect(browser.subscribed).toEqual([]);

    browser.existing(new Uint8Array(65).fill(7));
    await enable(push);
    expect(browser.unsubscribed).toBe(1);
    expect(browser.subscribed).toHaveLength(1);
  });

  it('turns push off: the device leaves the account and the subscription ends', async () => {
    const push = setup();
    await enable(push);

    const done = push.disable();
    const remove = http.expectOne('/api/push/subscriptions/device-1');
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
    await done;

    expect(browser.subscription).toBeNull();
    expect(localStorage.getItem(PUSH_DEVICE_KEY)).toBeNull();
    expect(push.thisDeviceId()).toBeNull();
  });

  it('signing out on purpose removes the device with the token it still has', async () => {
    const push = setup();
    const token = localStorage.getItem('accessToken');
    await enable(push);

    TestBed.inject(AuthService).logout();
    const remove = http.expectOne('/api/push/subscriptions/device-1');
    expect(remove.request.method).toBe('DELETE');
    expect(remove.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    remove.flush(null);
    await flushAsync();

    expect(browser.subscription).toBeNull();
    expect(localStorage.getItem(PUSH_DEVICE_KEY)).toBeNull();
    expect(localStorage.getItem('accessToken')).toBeNull();
  });

  it('a session that expired keeps push on for when the same person signs in again', async () => {
    const push = setup();
    await enable(push);

    TestBed.inject(AuthService).logout({ expired: true });
    await flushAsync();

    http.expectNone('/api/push/subscriptions/device-1');
    expect(browser.subscription).not.toBeNull();
    expect(localStorage.getItem(PUSH_DEVICE_KEY)).not.toBeNull();
  });

  it('sync updates this device for the same account, in the current language', async () => {
    const push = setup();
    await enable(push);

    await firstValueFrom(TestBed.inject(LanguageService).use('bg'));
    TestBed.tick();
    await flushAsync();
    const update = http.expectOne('/api/push/subscriptions');
    expect(update.request.body).toMatchObject({
      endpoint: 'https://fcm.googleapis.com/fcm/send/device-1',
      lang: 'bg',
    });
    update.flush(device('device-1', 'bg'));
  });

  it('sync ends the subscription when someone else signed in on this device', async () => {
    const push = setup();
    await enable(push);
    signInAs('TRAINEE', { sub: 'account-ivan' });

    await push.sync();

    http.expectNone('/api/push/subscriptions');
    expect(browser.subscription).toBeNull();
    expect(localStorage.getItem(PUSH_DEVICE_KEY)).toBeNull();
  });

  it('a tapped notification opens its page in the open app, only the app’s own paths', async () => {
    setup();
    const router = TestBed.inject(Router);

    browser.post({ type: 'open-notification', url: '/notifications/n1/open' });
    await flushAsync();
    expect(router.url).toBe('/notifications/n1/open');

    browser.post({ type: 'open-notification', url: '//evil.example/x' });
    browser.post({ type: 'something-else', url: '/home' });
    await flushAsync();
    expect(router.url).toBe('/notifications/n1/open');
  });

  it('keeps the app icon’s badge at the unread count', () => {
    const badges: (number | 'clear')[] = [];
    Object.defineProperty(navigator, 'setAppBadge', {
      configurable: true,
      value: (n: number) => (badges.push(n), Promise.resolve()),
    });
    Object.defineProperty(navigator, 'clearAppBadge', {
      configurable: true,
      value: () => (badges.push('clear'), Promise.resolve()),
    });
    try {
      setup();
      const notifications = TestBed.inject(NotificationsService);
      TestBed.tick();
      notifications.refreshUnread();
      http.expectOne('/api/notifications/unread-count').flush({ unread: 3 });
      TestBed.tick();
      expect(badges).toEqual(['clear', 3]);
    } finally {
      delete (navigator as unknown as Record<string, unknown>)['setAppBadge'];
      delete (navigator as unknown as Record<string, unknown>)['clearAppBadge'];
    }
  });
});

describe('PushService in a browser without push', () => {
  it('says so and does nothing on sync', async () => {
    localStorage.clear();
    signInAs('TRAINEE');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    const push = TestBed.inject(PushService);
    expect(push.supported).toBe(false);
    await push.sync();
    TestBed.inject(HttpTestingController).verify();
  });
});
