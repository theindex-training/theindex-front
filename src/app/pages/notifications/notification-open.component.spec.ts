import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { apiError } from '../../../testing/dom';
import { signInAs } from '../../../testing/jwt';
import { NotificationOpenComponent } from './notification-open.component';

@Component({ template: '' })
class StubComponent {}

describe('NotificationOpenComponent', () => {
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    signInAs('TRAINEE');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: 'notifications/:id/open',
            component: NotificationOpenComponent,
          },
          { path: '**', component: StubComponent },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/home');
  });

  afterEach(() => http.verify());

  async function open(id: string) {
    await harness.navigateByUrl(`/notifications/${id}/open`);
    const read = http.expectOne(`/api/notifications/${id}/read`);
    expect(read.request.method).toBe('POST');
    return read;
  }

  it('marks the tapped notification read and goes where it leads, in place of this page', async () => {
    const read = await open('n1');
    read.flush({
      id: 'n1',
      type: 'FRIEND_REQUEST',
      subjectId: 'account-maria',
      params: { name: 'Maria' },
      createdAt: '2026-12-08T09:00:00.000Z',
      readAt: '2026-12-08T10:00:00.000Z',
    });
    // The count is asked again: it may have been read on another device.
    http.expectOne('/api/notifications/unread-count').flush({ unread: 0 });
    await harness.fixture.whenStable();

    expect(router.url).toBe('/feed/friends?tab=requests');
    // Back leaves for the page before, not the opening page.
    expect(router.lastSuccessfulNavigation()?.extras.replaceUrl).toBe(true);
  });

  it('goes to a report an admin is told about', async () => {
    const read = await open('n2');
    read.flush({
      id: 'n2',
      type: 'SETTLEMENT_READY',
      subjectId: 'report-1',
      params: {},
      createdAt: '2026-12-08T09:00:00.000Z',
      readAt: null,
    });
    http.expectOne('/api/notifications/unread-count').flush({ unread: 0 });
    await harness.fixture.whenStable();

    expect(router.url).toBe('/settlements/report-1');
  });

  it('opens the notifications when this one is gone', async () => {
    const read = await open('gone');
    const error = apiError('Notification not found', 404);
    read.flush(error.body, error.options);
    await harness.fixture.whenStable();

    expect(router.url).toBe('/notifications');
  });
});
