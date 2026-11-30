import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { signInAs } from '../../../testing/jwt';
import {
  AppNotification,
  NotificationsService,
} from '../../services/notifications.service';
import { NotificationsComponent } from './notifications.component';

@Component({ template: '' })
class StubComponent {}

function notification(
  id: string,
  extra: Partial<AppNotification> = {},
): AppNotification {
  return {
    id,
    type: 'SUBSCRIPTION_ENDING',
    subjectId: `sub-${id}`,
    params: { planTitle: `Plan ${id}`, endsAt: '2026-12-22T22:00:00.000Z' },
    createdAt: '2026-11-20T08:00:00.000Z',
    readAt: null,
    ...extra,
  };
}

describe('NotificationsComponent', () => {
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;
  let page: PageDriver;

  beforeEach(async () => {
    localStorage.clear();
    signInAs('TRAINEE');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'notifications', component: NotificationsComponent },
          { path: '**', component: StubComponent },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  async function open(rows: AppNotification[], total = rows.length) {
    await harness.navigateByUrl('/notifications', NotificationsComponent);
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    http.expectOne('/api/notifications?offset=0&limit=20').flush({
      total,
      unread: rows.filter((n) => !n.readAt).length,
      limit: 20,
      offset: 0,
      rows,
    });
    await page.settle();
  }

  const unreadIds = () =>
    page
      .queryAll('a.notification.is-unread')
      .map((a) => a.getAttribute('data-testid'));

  it('lists the notifications newest first with the count, unread ones marked', async () => {
    await open([
      notification('a'),
      notification('b', { readAt: '2026-11-20T09:00:00.000Z' }),
    ]);

    expect(
      page.query('[data-testid="notifications-count"]')?.textContent?.trim(),
    ).toBe('2 notifications · 1 unread');
    const items = page.queryAll('a.notification');
    expect(items.map((a) => a.getAttribute('href'))).toEqual([
      '/home',
      '/home',
    ]);
    expect(items[0].textContent).toContain('Unread:');
    expect(items[0].textContent).toContain(
      'Plan a: the last day is 22 Dec 2026.',
    );
    expect(items[1].textContent).not.toContain('Unread:');
    expect(unreadIds()).toEqual(['notification-a']);
    expect(TestBed.inject(NotificationsService).unread()).toBe(1);
  });

  it('opening an unread one marks it read and goes where it leads', async () => {
    await open([
      notification('s', {
        type: 'SETTLEMENT_READY',
        subjectId: 'report-1',
        params: { periodStart: '2026-11-01', periodEnd: '2026-11-15' },
      }),
    ]);

    await page.click('[data-testid="notification-s"]');
    const read = http.expectOne('/api/notifications/s/read');
    expect(read.request.method).toBe('POST');
    read.flush({});
    await page.settle();

    expect(router.url).toBe('/settlements/report-1');
    expect(TestBed.inject(NotificationsService).unread()).toBe(0);
  });

  it('opening a read one asks nothing', async () => {
    await open([notification('r', { readAt: '2026-11-20T09:00:00.000Z' })]);
    await page.click('[data-testid="notification-r"]');
    http.expectNone('/api/notifications/r/read');
    expect(router.url).toBe('/home');
  });

  it('marks all as read', async () => {
    await open([notification('a'), notification('b')]);

    await page.click('[data-testid="notifications-mark-all"]');
    const all = http.expectOne('/api/notifications/read-all');
    expect(all.request.method).toBe('POST');
    all.flush({ updated: 2 });
    await page.settle();

    expect(unreadIds()).toEqual([]);
    expect(page.query('[data-testid="notifications-mark-all"]')).toBeNull();
    expect(page.text()).toContain('2 notifications · 0 unread');
  });

  it('a failed "mark all" keeps the list and says so', async () => {
    await open([notification('a')]);
    await page.click('[data-testid="notifications-mark-all"]');
    const failed = apiError();
    http
      .expectOne('/api/notifications/read-all')
      .flush(failed.body, failed.options);
    await page.settle();

    expect(page.alert()).toBe(
      "Couldn't mark your notifications as read. Try again.",
    );
    expect(unreadIds()).toEqual(['notification-a']);
  });

  it('shows more from where the list ends', async () => {
    const first = Array.from({ length: 20 }, (_, i) => notification(`n${i}`));
    await open(first, 21);

    const more = Array.from(page.queryAll('button')).find(
      (b) => b.textContent?.trim() === 'Show more',
    );
    more!.click();
    const next = http.expectOne('/api/notifications?offset=20&limit=20');
    next.flush({
      total: 21,
      unread: 21,
      limit: 20,
      offset: 20,
      rows: [notification('last')],
    });
    await page.settle();

    expect(page.queryAll('a.notification')).toHaveLength(21);
    expect(
      Array.from(page.queryAll('button')).some(
        (b) => b.textContent?.trim() === 'Show more',
      ),
    ).toBe(false);
  });

  it('empty and failed states', async () => {
    await open([]);
    expect(page.text()).toContain('No notifications yet');
    expect(page.query('[data-testid="notifications-count"]')).toBeNull();

    await harness.navigateByUrl('/elsewhere');
    await harness.navigateByUrl('/notifications', NotificationsComponent);
    const failed = apiError('Database down', 500);
    http
      .expectOne('/api/notifications?offset=0&limit=20')
      .flush(failed.body, failed.options);
    await page.settle();
    expect(page.alert()).toContain("Couldn't load your notifications");
    expect(page.alert()).toContain('Database down');
  });
});
