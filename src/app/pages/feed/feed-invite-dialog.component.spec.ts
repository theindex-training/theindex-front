import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MainLayoutComponent } from '../../components/main-layout/main-layout.component';
import { HOLIDAY_CLOCK } from '../../holidays/holiday-clock.token';
import { FeedSettings } from '../../services/feed.service';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { settings } from '../../../testing/feed';
import { signInAs } from '../../../testing/jwt';

@Component({ template: '' })
class PageComponent {}

const dialogProto = HTMLDialogElement.prototype as unknown as Record<
  string,
  unknown
>;

/** The sharing popup, as the shell opens it when the app is opened. */
describe('FeedInviteDialogComponent', () => {
  let http: HttpTestingController;
  let router: Router;
  let page: PageDriver;

  beforeEach(() => {
    localStorage.clear();
    dialogProto['showModal'] = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    dialogProto['close'] = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  });

  afterEach(() => {
    delete dialogProto['showModal'];
    delete dialogProto['close'];
    document.documentElement.removeAttribute('data-holiday-snow');
  });

  /** Opens the app on `url` and answers the shell's question for the feed settings. */
  async function openApp(
    mine: FeedSettings | null,
    { url = '/home', holidayDay }: { url?: string; holidayDay?: string } = {},
  ) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: '',
            component: MainLayoutComponent,
            children: [{ path: '**', component: PageComponent }],
          },
        ]),
        ...(holidayDay
          ? [{ provide: HOLIDAY_CLOCK, useValue: () => new Date(holidayDay) }]
          : []),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    page = driver(
      () => harness.fixture.nativeElement as HTMLElement,
      () => harness.fixture.whenStable(),
    );
    const request = http.expectOne('/api/feed/settings');
    expect(request.request.method).toBe('GET');
    if (mine) {
      request.flush(mine);
    } else {
      const { body, options } = apiError('Boom', 500);
      request.flush(body, options);
    }
    await page.settle();
  }

  const dialog = () =>
    page.query<HTMLDialogElement>('[data-testid="feed-invite"]')!;
  const isOpen = () => dialog().hasAttribute('open');
  const button = (text: string) =>
    Array.from(dialog().querySelectorAll<HTMLElement>('button, a')).find(
      (b) =>
        b.getAttribute('aria-label') === text || b.textContent?.trim() === text,
    )!;
  const saves = () =>
    http.match(
      (request) =>
        request.method === 'PUT' && request.url === '/api/feed/settings',
    );

  it('asks a member who hasn’t chosen what to share, listing what can be shared', async () => {
    signInAs('TRAINEE');
    await openApp(settings());

    expect(isOpen()).toBe(true);
    expect(dialog().textContent).toContain(
      'Share your activity with the community',
    );
    expect(
      Array.from(dialog().querySelectorAll('li')).map((li) =>
        li.textContent?.trim(),
      ),
    ).toHaveLength(4);
  });

  it('asks a trainer only about what applies to them', async () => {
    signInAs('TRAINER');
    await openApp(settings({ applicable: ['records', 'joined'] }));

    expect(isOpen()).toBe(true);
    expect(dialog().querySelectorAll('li')).toHaveLength(2);
  });

  it('"Share my activity" shares every switch with everyone and closes', async () => {
    signInAs('TRAINEE');
    await openApp(settings());

    button('Share my activity').click();
    await page.settle();
    const [save] = saves();
    expect(save.request.body).toEqual({
      trainings: 'EVERYONE',
      badges: 'EVERYONE',
      records: 'EVERYONE',
      joined: 'EVERYONE',
    });
    expect(button('Saving...')).toBeDefined();
    save.flush(
      settings({
        trainings: 'EVERYONE',
        badges: 'EVERYONE',
        records: 'EVERYONE',
        joined: 'EVERYONE',
        decidedAt: '2026-12-01T10:00:00Z',
      }),
    );
    await page.settle();

    expect(isOpen()).toBe(false);
  });

  it('"Not now" saves only the answer and closes', async () => {
    signInAs('TRAINEE');
    await openApp(settings());

    button('Not now').click();
    await page.settle();
    const [save] = saves();
    expect(save.request.body).toEqual({});
    save.flush(settings({ decidedAt: '2026-12-01T10:00:00Z' }));
    await page.settle();

    expect(isOpen()).toBe(false);
  });

  it('"Choose what to share" opens the settings page, saving nothing', async () => {
    signInAs('TRAINEE');
    await openApp(settings());

    button('Choose what to share').click();
    await page.settle();

    expect(router.url).toBe('/feed/settings');
    expect(isOpen()).toBe(false);
    expect(saves()).toHaveLength(0);
  });

  it('closed without an answer, it saves nothing (it asks again next time)', async () => {
    signInAs('TRAINEE');
    await openApp(settings());

    button('Close').click();
    await page.settle();

    expect(isOpen()).toBe(false);
    expect(saves()).toHaveLength(0);
    // Not on this visit: moving around doesn't bring it back.
    await router.navigateByUrl('/schedule');
    await page.settle();
    expect(isOpen()).toBe(false);
  });

  it('a failed save keeps it open with the error', async () => {
    signInAs('TRAINEE');
    await openApp(settings());

    button('Not now').click();
    await page.settle();
    const { body, options } = apiError('Database down', 500);
    saves()[0].flush(body, options);
    await page.settle();

    expect(isOpen()).toBe(true);
    expect(dialog().querySelector('[role="alert"]')?.textContent).toContain(
      'Database down',
    );
    expect((button('Share my activity') as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('never for a member who already answered, even sharing nothing', async () => {
    signInAs('TRAINEE');
    await openApp(settings({ decidedAt: '2025-06-01T10:00:00Z' }));

    expect(isOpen()).toBe(false);
  });

  it('never for a member who shares something', async () => {
    signInAs('TRAINER');
    await openApp(settings({ records: 'FRIENDS' }));

    expect(isOpen()).toBe(false);
  });

  it('never for an admin without a profile', async () => {
    signInAs('ADMIN');
    await openApp(settings({ member: false, applicable: [] }));

    expect(isOpen()).toBe(false);
  });

  it('not when the app opens on the settings page itself', async () => {
    signInAs('TRAINEE');
    await openApp(settings(), { url: '/feed/settings?x=1' });

    expect(isOpen()).toBe(false);
  });

  it('not when the settings can’t be read', async () => {
    signInAs('TRAINEE');
    await openApp(null);

    expect(isOpen()).toBe(false);
  });

  it('waits for the сурвачка’s New Year wish to be closed', async () => {
    signInAs('TRAINEE');
    await openApp(settings(), { holidayDay: '2027-01-02T09:00:00+02:00' });

    const wish = page.query<HTMLDialogElement>(
      '[data-testid="survachka-dialog"]',
    )!;
    expect(wish.hasAttribute('open')).toBe(true);
    expect(isOpen()).toBe(false);

    wish.close();
    await page.settle();

    expect(isOpen()).toBe(true);
  });
});
