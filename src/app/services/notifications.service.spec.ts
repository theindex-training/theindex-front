import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  NotificationsService,
  POLL_INTERVAL_MS,
} from './notifications.service';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(NotificationsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  const page = (unread: number) => ({
    total: 3,
    unread,
    limit: 10,
    offset: 0,
    rows: [],
  });

  it('asks for a page, marks one or all read, and keeps the unread count from every answer', () => {
    service.list(20, 10).subscribe();
    const list = http.expectOne('/api/notifications?offset=20&limit=10');
    expect(list.request.method).toBe('GET');
    list.flush(page(3));
    expect(service.unread()).toBe(3);

    service.markRead('n-1').subscribe();
    const read = http.expectOne('/api/notifications/n-1/read');
    expect([read.request.method, read.request.body]).toEqual(['POST', {}]);
    read.flush({});
    expect(service.unread()).toBe(2);

    service.markAllRead().subscribe();
    const all = http.expectOne('/api/notifications/read-all');
    expect([all.request.method, all.request.body]).toEqual(['POST', {}]);
    all.flush({ updated: 2 });
    expect(service.unread()).toBe(0);
  });

  it('keeps the last count when asking for it fails', () => {
    service.refreshUnread();
    http.expectOne('/api/notifications/unread-count').flush({ unread: 4 });
    expect(service.unread()).toBe(4);

    service.refreshUnread();
    http
      .expectOne('/api/notifications/unread-count')
      .flush(null, { status: 500, statusText: 'Server Error' });
    expect(service.unread()).toBe(4);
  });

  it('polls the unread count every minute while the tab is visible, and stops when destroyed', () => {
    vi.useFakeTimers();
    const callbacks: (() => void)[] = [];
    const destroyRef = {
      onDestroy: (fn: () => void) => callbacks.push(fn),
    } as unknown as DestroyRef;
    const visibility = vi
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('visible');

    service.startPolling(destroyRef);
    http.expectOne('/api/notifications/unread-count').flush({ unread: 1 });
    expect(service.unread()).toBe(1);

    vi.advanceTimersByTime(POLL_INTERVAL_MS);
    http.expectOne('/api/notifications/unread-count').flush({ unread: 2 });
    expect(service.unread()).toBe(2);

    // Hidden: no request; coming back asks at once (once for both events).
    visibility.mockReturnValue('hidden');
    vi.advanceTimersByTime(POLL_INTERVAL_MS);
    http.expectNone('/api/notifications/unread-count');
    visibility.mockReturnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
    expect(http.match('/api/notifications/unread-count')).toHaveLength(1);

    callbacks.forEach((fn) => fn());
    vi.advanceTimersByTime(POLL_INTERVAL_MS * 3);
    window.dispatchEvent(new Event('focus'));
    http.expectNone('/api/notifications/unread-count');
    visibility.mockRestore();
  });
});
