import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import en from '../../../public/i18n/en.json';
import { signInAs } from '../../testing/jwt';
import { FakePushBrowser, TEST_PUBLIC_KEY } from '../../testing/push';
import { PushSettings } from '../services/push.service';
import { PUSH_DEVICE_KEY, PUSH_INVITE_KEY } from './push-device';
import { PushInviteComponent } from './push-invite.component';

@Component({ template: '' })
class StubComponent {}

const texts = en.notifications.invite;
const errors = en.notifications.settings.device.errors;

function settings(extra: Partial<PushSettings> = {}): PushSettings {
  return {
    available: true,
    publicKey: TEST_PUBLIC_KEY,
    groups: [{ group: 'TRAININGS', enabled: true }],
    quietHours: { enabled: true, start: '22:00', end: '07:00' },
    devices: [],
    ...extra,
  };
}

const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

const flushAsync = () => new Promise<void>((resolve) => setTimeout(resolve));

describe('PushInviteComponent', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<PushInviteComponent>;
  let browser: FakePushBrowser | null;

  beforeEach(() => {
    localStorage.clear();
    signInAs('TRAINEE', { sub: 'account-ana' });
    browser = new FakePushBrowser();
    browser.install();
  });

  afterEach(() => {
    http.verify();
    browser?.uninstall();
    vi.restoreAllMocks();
  });

  async function create() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', component: StubComponent }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PushInviteComponent);
    await settle();
  }

  async function settle() {
    await flushAsync();
    await fixture.whenStable();
  }

  /** The dashboard asked whether the API sends push, and it answers. */
  async function answer(body: PushSettings = settings()) {
    http.expectOne('/api/push/settings').flush(body);
    await settle();
  }

  const card = () =>
    fixture.nativeElement.querySelector(
      '[data-testid="push-invite"]',
    ) as HTMLElement | null;
  const button = (id: string) =>
    fixture.nativeElement.querySelector(
      `[data-testid="push-invite-${id}"]`,
    ) as HTMLElement;

  it('invites a device never asked, and Turn on asks the browser and adds the device', async () => {
    await create();
    await answer();
    expect(card()?.textContent).toContain(texts.title);
    expect(card()?.textContent).toContain(texts.text);

    button('turn-on').click();
    await flushAsync();
    expect(browser!.permissionRequests).toBe(1);
    const post = http.expectOne('/api/push/subscriptions');
    expect(post.request.method).toBe('POST');
    post.flush({
      id: 'device-1',
      platform: 'DESKTOP',
      browser: 'OTHER',
      lang: 'en',
      createdAt: '2026-12-09T10:00:00.000Z',
      lastSuccessAt: null,
    });
    await settle();

    expect(button('done').textContent).toContain(texts.done);
    expect(button('settings').getAttribute('href')).toBe(
      '/notifications/settings',
    );
    expect(JSON.parse(localStorage.getItem(PUSH_INVITE_KEY)!)).toMatchObject({
      answer: 'ON',
    });
    expect(JSON.parse(localStorage.getItem(PUSH_DEVICE_KEY)!)).toEqual({
      id: 'device-1',
      accountId: 'account-ana',
    });

    button('close').click();
    await settle();
    expect(card()).toBeNull();
  });

  it('Not now hides it on this device for good: nothing is asked next time', async () => {
    await create();
    await answer();
    button('dismiss').click();
    await settle();
    expect(card()).toBeNull();
    expect(browser!.permissionRequests).toBe(0);
    expect(JSON.parse(localStorage.getItem(PUSH_INVITE_KEY)!)).toMatchObject({
      answer: 'NOT_NOW',
    });

    TestBed.resetTestingModule();
    await create();
    http.expectNone('/api/push/settings');
    expect(card()).toBeNull();
  });

  it('a refusal at the browser says so, and a closed prompt leaves Turn on to try again', async () => {
    await create();
    await answer();
    browser!.answer = 'default';
    button('turn-on').click();
    await settle();
    expect(card()?.textContent).toContain(errors.DISMISSED);
    expect(button('turn-on')).not.toBeNull();

    browser!.answer = 'denied';
    button('turn-on').click();
    await settle();
    expect(card()?.textContent).toContain(errors.DENIED);
    http.expectNone('/api/push/subscriptions');
  });

  it('shows nothing while the API sends no push', async () => {
    await create();
    await answer(settings({ available: false, publicKey: null }));
    expect(card()).toBeNull();
  });

  it('asks nothing once the browser was asked about notifications', async () => {
    browser!.permission = 'denied';
    await create();
    http.expectNone('/api/push/settings');
    expect(card()).toBeNull();
  });

  it('asks nothing without the service worker (a development build)', async () => {
    browser!.noWorker = true;
    await create();
    http.expectNone('/api/push/settings');
    expect(card()).toBeNull();
  });

  it('asks nothing in a browser without push', async () => {
    browser!.uninstall();
    browser = null;
    await create();
    http.expectNone('/api/push/settings');
    expect(card()).toBeNull();
  });

  it('waits while the install invitation shows (a phone’s browser tab)', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ANDROID);
    await create();
    http.expectNone('/api/push/settings');
    expect(card()).toBeNull();
  });
});
