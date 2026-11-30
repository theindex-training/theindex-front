import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PageDriver, driver } from '../../../testing/dom';
import { signInAs } from '../../../testing/jwt';
import { AppNotification } from '../../services/notifications.service';
import { NotificationsComponent } from '../../pages/notifications/notifications.component';
import { MainLayoutComponent } from '../main-layout/main-layout.component';

@Component({ template: '' })
class PageComponent {}

const dialogProto = HTMLDialogElement.prototype as unknown as Record<
  string,
  unknown
>;

const waiting: AppNotification = {
  id: 'n-1',
  type: 'ACCOUNT_WAITING',
  subjectId: 'acc-7',
  params: { name: 'Ivan Petrov', email: 'ivan@example.com' },
  createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
  readAt: null,
};

/** The bell in the shell and its panel (the shell owns both and polls the count). */
describe('Notifications bell and panel', () => {
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;
  let page: PageDriver;

  beforeEach(async () => {
    localStorage.clear();
    signInAs('ADMIN');
    dialogProto['showModal'] = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    dialogProto['close'] = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: '',
            component: MainLayoutComponent,
            children: [
              { path: 'notifications', component: NotificationsComponent },
              { path: '**', component: PageComponent },
            ],
          },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/home');
    page = driver(
      () => harness.fixture.nativeElement as HTMLElement,
      () => harness.fixture.whenStable(),
    );
  });

  afterEach(() => {
    delete dialogProto['showModal'];
    delete dialogProto['close'];
  });

  const bells = () =>
    page.queryAll<HTMLButtonElement>('[data-testid="notifications-bell"]');
  const panel = () =>
    page.query<HTMLDialogElement>('[data-testid="notifications-panel"]')!;

  it('the shell asks for the unread count, and both bells show it', async () => {
    http.expectOne('/api/notifications/unread-count').flush({ unread: 3 });
    await page.settle();

    // The sidebar's and the phone top bar's (CSS shows one).
    expect(bells()).toHaveLength(2);
    for (const bell of bells()) {
      expect(bell.getAttribute('aria-label')).toBe('Notifications, 3 unread');
      expect(bell.textContent?.trim()).toBe('3');
    }
  });

  it('the bell opens the panel with the latest ten; opening one marks it read and goes there', async () => {
    http.expectOne('/api/notifications/unread-count').flush({ unread: 1 });
    await page.settle();

    bells()[0].click();
    await page.settle();
    expect(panel().hasAttribute('open')).toBe(true);
    http.expectOne('/api/notifications?offset=0&limit=10').flush({
      total: 1,
      unread: 1,
      limit: 10,
      offset: 0,
      rows: [waiting],
    });
    await page.settle();

    const item = panel().querySelector<HTMLAnchorElement>(
      '[data-testid="notification-n-1"]',
    )!;
    expect(item.textContent).toContain('New account to connect');
    expect(item.textContent).toContain('5 min ago');

    item.click();
    http.expectOne('/api/notifications/n-1/read').flush({});
    await page.settle();

    expect(router.url).toBe('/accounts/acc-7');
    expect(panel().hasAttribute('open')).toBe(false);
    expect(bells()[0].getAttribute('aria-label')).toBe('Notifications');
  });

  it('"Mark all as read" in the panel clears the badge', async () => {
    http.expectOne('/api/notifications/unread-count').flush({ unread: 1 });
    await page.settle();
    bells()[1].click();
    http.expectOne('/api/notifications?offset=0&limit=10').flush({
      total: 1,
      unread: 1,
      limit: 10,
      offset: 0,
      rows: [waiting],
    });
    await page.settle();

    panel()
      .querySelector<HTMLButtonElement>(
        '[data-testid="notifications-mark-all"]',
      )!
      .click();
    http.expectOne('/api/notifications/read-all').flush({ updated: 1 });
    await page.settle();

    expect(panel().querySelector('.is-unread')).toBeNull();
    expect(bells()[1].querySelector('.bell__badge')).toBeNull();
    // "See all" stays.
    expect(
      panel().querySelector('a[href="/notifications"]')?.textContent?.trim(),
    ).toBe('See all notifications');
  });

  it('closes when the notification leads to the page already shown (no navigation happens)', async () => {
    http.expectOne('/api/notifications/unread-count').flush({ unread: 1 });
    const attendance: AppNotification = {
      ...waiting,
      id: 'n-2',
      type: 'ATTENDANCE_REGISTERED',
      params: {},
    };
    bells()[0].click();
    http.expectOne('/api/notifications?offset=0&limit=10').flush({
      total: 1,
      unread: 1,
      limit: 10,
      offset: 0,
      rows: [attendance],
    });
    await page.settle();

    panel()
      .querySelector<HTMLAnchorElement>('[data-testid="notification-n-2"]')!
      .click();
    http.expectOne('/api/notifications/n-2/read').flush({});
    await page.settle();

    expect(router.url).toBe('/home');
    expect(panel().hasAttribute('open')).toBe(false);
  });

  it('"Mark all as read" in the panel also clears the Notifications page behind it', async () => {
    http.expectOne('/api/notifications/unread-count').flush({ unread: 1 });
    await harness.navigateByUrl('/notifications');
    http.expectOne('/api/notifications?offset=0&limit=20').flush({
      total: 1,
      unread: 1,
      limit: 20,
      offset: 0,
      rows: [waiting],
    });
    await page.settle();
    const main = () => page.query('main')!;
    expect(main().querySelectorAll('.is-unread')).toHaveLength(1);

    bells()[0].click();
    http.expectOne('/api/notifications?offset=0&limit=10').flush({
      total: 1,
      unread: 1,
      limit: 10,
      offset: 0,
      rows: [waiting],
    });
    await page.settle();
    panel()
      .querySelector<HTMLButtonElement>(
        '[data-testid="notifications-mark-all"]',
      )!
      .click();
    http.expectOne('/api/notifications/read-all').flush({ updated: 1 });
    panel().querySelector<HTMLButtonElement>('.icon-btn')!.click();
    await page.settle();

    expect(main().querySelectorAll('.is-unread')).toHaveLength(0);
    expect(main().textContent).not.toContain('Unread:');
  });
});
