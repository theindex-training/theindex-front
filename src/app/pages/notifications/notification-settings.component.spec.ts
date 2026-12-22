import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import en from '../../../../public/i18n/en.json';
import { answerConfirm } from '../../../testing/confirm';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { signInAs } from '../../../testing/jwt';
import { FakePushBrowser, TEST_PUBLIC_KEY } from '../../../testing/push';
import { PUSH_DEVICE_KEY } from '../../push/push-device';
import { PushSettings } from '../../services/push.service';
import { NotificationSettingsComponent } from './notification-settings.component';

@Component({ template: '' })
class StubComponent {}

const texts = en.notifications.settings;

function settings(extra: Partial<PushSettings> = {}): PushSettings {
  return {
    available: true,
    publicKey: TEST_PUBLIC_KEY,
    groups: [
      { group: 'TRAININGS', enabled: true },
      { group: 'BADGES', enabled: true },
      { group: 'REACTIONS', enabled: false },
    ],
    quietHours: { enabled: true, start: '22:00', end: '07:00' },
    devices: [],
    ...extra,
  };
}

const phone = {
  id: 'device-phone',
  platform: 'ANDROID' as const,
  browser: 'CHROME' as const,
  lang: 'bg' as const,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastSuccessAt: '2026-12-07T18:00:00.000Z',
};

describe('NotificationSettingsComponent', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let page: PageDriver;
  let browser: FakePushBrowser | null = null;

  async function create(withPush = false) {
    if (withPush) {
      browser = new FakePushBrowser();
      browser.install();
    }
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: 'notifications/settings',
            component: NotificationSettingsComponent,
          },
          { path: '**', component: StubComponent },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  }

  async function open(answer: PushSettings = settings()) {
    await harness.navigateByUrl(
      '/notifications/settings',
      NotificationSettingsComponent,
    );
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    http.expectOne('/api/push/settings').flush(answer);
    await page.settle();
  }

  const state = () =>
    page.query('[data-testid="push-device-state"]')?.textContent?.trim();
  const groupBox = (group: string) =>
    page.query<HTMLInputElement>(`[data-testid="push-group-${group}"]`)!;

  beforeEach(() => {
    localStorage.clear();
    signInAs('TRAINEE', { sub: 'account-ana' });
  });

  afterEach(() => {
    http.verify();
    browser?.uninstall();
    browser = null;
  });

  it('lists the groups that reach the account, on or off, and says when this browser has no push', async () => {
    await create();
    await open();

    expect(state()).toBe(texts.device.states.UNSUPPORTED);
    expect(page.query('[data-testid="push-turn-on"]')).toBeNull();
    const names = page
      .queryAll('[data-testid="push-groups"] label input')
      .map((input) =>
        input.nextElementSibling?.firstElementChild?.textContent?.trim(),
      );
    expect(names).toEqual([
      texts.groups.TRAININGS.label,
      texts.groups.BADGES.label,
      texts.groups.REACTIONS.label,
    ]);
    // Each switch is described by what its group covers.
    expect(
      page.query(`#${groupBox('REACTIONS').getAttribute('aria-describedby')}`)
        ?.textContent,
    ).toBe(texts.groups.REACTIONS.description);
    expect(groupBox('TRAININGS').checked).toBe(true);
    expect(groupBox('REACTIONS').checked).toBe(false);
  });

  it('saves a group as soon as it is switched, and puts it back when that fails', async () => {
    await create();
    await open();

    await page.check('[data-testid="push-group-BADGES"]', false);
    const save = http.expectOne('/api/push/settings');
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({
      groups: [{ group: 'BADGES', enabled: false }],
    });
    save.flush(
      settings({
        groups: [
          { group: 'TRAININGS', enabled: true },
          { group: 'BADGES', enabled: false },
          { group: 'REACTIONS', enabled: false },
        ],
      }),
    );
    await page.settle();
    expect(groupBox('BADGES').checked).toBe(false);

    await page.check('[data-testid="push-group-REACTIONS"]', true);
    const refused = http.expectOne('/api/push/settings');
    const error = apiError(undefined, 500);
    refused.flush(error.body, error.options);
    await page.settle();
    expect(groupBox('REACTIONS').checked).toBe(false);
    expect(page.alert()).toBe(texts.saveError);
  });

  it('saves quiet hours, and refuses the same start and end without asking the API', async () => {
    await create();
    await open();

    await page.type('#push-quiet-start', '23:00');
    await page.type('#push-quiet-end', '23:00');
    await page.submit('[data-testid="push-quiet"]');
    http.expectNone('/api/push/settings');
    expect(page.text()).toContain(texts.quiet.sameTimes);

    await page.type('#push-quiet-end', '06:30');
    await page.check('[data-testid="push-quiet"] input[type="checkbox"]', true);
    await page.submit('[data-testid="push-quiet"]');
    const save = http.expectOne('/api/push/settings');
    expect(save.request.body).toEqual({
      quietHours: { enabled: true, start: '23:00', end: '06:30' },
    });
    save.flush(
      settings({ quietHours: { enabled: true, start: '23:00', end: '06:30' } }),
    );
    await page.settle();
    expect(page.text()).toContain(texts.saved);
  });

  it('turns push on for this device, then offers the test', async () => {
    await create(true);
    await open();
    expect(state()).toBe(texts.device.states.OFF);

    await page.click('[data-testid="push-turn-on"]');
    await page.settle();
    const subscribe = http.expectOne('/api/push/subscriptions');
    expect(subscribe.request.body).toMatchObject({
      endpoint: 'https://fcm.googleapis.com/fcm/send/device-1',
    });
    subscribe.flush({ ...phone, id: 'device-new' });
    await page.settle();
    http
      .expectOne('/api/push/settings')
      .flush(settings({ devices: [{ ...phone, id: 'device-new' }] }));
    await page.settle();

    expect(state()).toBe(texts.device.states.ON);
    expect(page.text()).toContain(texts.devices.thisDevice);

    await page.click('[data-testid="push-test"]');
    const test = http.expectOne('/api/push/test');
    expect(test.request.body).toEqual({ subscriptionId: 'device-new' });
    test.flush({ sent: 1 });
    await page.settle();
    expect(page.text()).toContain(texts.device.testSent);
  });

  it('explains a refusal of the browser', async () => {
    await create(true);
    browser!.answer = 'denied';
    await open();

    await page.click('[data-testid="push-turn-on"]');
    await page.settle();

    expect(page.alert()).toBe(texts.device.errors.DENIED);
    expect(state()).toBe(texts.device.states.BLOCKED);
  });

  it('lists the devices and removes another one after asking', async () => {
    await create();
    await open(settings({ devices: [phone] }));

    const row = page.query('[data-testid="push-device-device-phone"]')!;
    expect(row.textContent).toContain('Chrome on Android');
    expect(row.textContent).toContain('Added on 1 Dec 2026');
    expect(row.textContent).toContain('last delivered on 7 Dec 2026');
    expect(row.textContent).not.toContain(texts.devices.thisDevice);

    await page.click('[data-testid="push-device-remove-device-phone"]');
    expect(await answerConfirm(true)).toEqual({
      title: texts.devices.removeConfirmTitle,
      message: 'Stop notifications on Chrome on Android?',
      confirm: 'Remove',
      cancel: 'Cancel',
    });
    await page.settle();
    const remove = http.expectOne('/api/push/subscriptions/device-phone');
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
    await page.settle();
    http.expectOne('/api/push/settings').flush(settings());
    await page.settle();

    expect(page.query('[data-testid="push-devices-empty"]')).not.toBeNull();
  });

  it('marks this device in the list from what this browser remembers', async () => {
    localStorage.setItem(
      PUSH_DEVICE_KEY,
      JSON.stringify({ id: 'device-phone', accountId: 'account-ana' }),
    );
    await create();
    await open(settings({ devices: [phone] }));

    expect(
      page.query('[data-testid="push-device-device-phone"]')?.textContent,
    ).toContain(texts.devices.thisDevice);
  });
});
