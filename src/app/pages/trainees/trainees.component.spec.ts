import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import en from '../../../../public/i18n/en.json';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { signInAs } from '../../../testing/jwt';
import { TraineeProfile } from '../../services/trainees.service';
import { TraineesComponent } from './trainees.component';

const trainee = (overrides: Partial<TraineeProfile> = {}): TraineeProfile => ({
  id: 't1',
  name: 'Georgi Ivanov',
  nickname: 'Gosho',
  phone: '+359 888 214 503',
  accountId: null,
  gymSubscriptionId: null,
  isActive: true,
  ...overrides,
});

describe('TraineesComponent display helpers', () => {
  let component: TraineesComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    component = TestBed.createComponent(TraineesComponent).componentInstance;
    component.gymSubscriptions = [
      { id: 'gs1', name: 'Multisport', isActive: true },
    ];
  });

  it('formats nicknames in quotes, with a fallback', () => {
    expect(component.nicknameLabel(trainee())).toBe('“Gosho”');
    expect(component.nicknameLabel(trainee({ nickname: '  ' }))).toBe(
      'No nickname',
    );
  });

  it('resolves the gym card name, or null when missing/unknown', () => {
    expect(component.gymCardName(trainee({ gymSubscriptionId: 'gs1' }))).toBe(
      'Multisport',
    );
    expect(
      component.gymCardName(trainee({ gymSubscriptionId: 'unknown' })),
    ).toBeNull();
    expect(component.gymCardName(trainee())).toBeNull();
  });
});

describe('TraineesComponent list', () => {
  let http: HttpTestingController;
  let page: PageDriver;

  const trainees = [
    trainee(),
    trainee({
      id: 't2',
      name: 'Ivan Petrov',
      nickname: null,
      gymSubscriptionId: 'gs1',
      accountId: 'acc2',
    }),
    trainee({ id: 't3', name: 'Maria Koleva', nickname: 'Mimi' }),
  ];

  beforeEach(() => {
    localStorage.clear();
    signInAs('ADMIN');
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function render(gymCards: 'ok' | 'error' = 'ok', active = true) {
    const fixture = TestBed.createComponent(TraineesComponent);
    page = driver(
      () => fixture.nativeElement,
      () => fixture.whenStable(),
    );
    await page.settle();
    const cards = http.expectOne('/api/gym-subscriptions?includeInactive=true');
    if (gymCards === 'error') {
      const error = apiError(undefined, 500);
      cards.flush(error.body, error.options);
    } else {
      cards.flush([{ id: 'gs1', name: 'Multisport', isActive: true }]);
    }
    await flush(`/api/trainees?active=${active}`, trainees);
    return fixture.componentInstance;
  }

  async function flush(url: string, body: TraineeProfile[]) {
    http
      .expectOne((req) => req.method === 'GET' && req.urlWithParams === url)
      .flush(body);
    await page.settle();
  }

  const count = () =>
    page
      .query('[aria-live="polite"]')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim();

  it('loads the trainees who are not deleted, and every gym card', async () => {
    await render();

    expect(count()).toBe('3 of 3 trainees');
    expect(page.text()).toContain('Multisport');
  });

  it("shows a trainee's photo on the table and the phone list, and initials without one", async () => {
    const photo = 'https://media.test/profile-photos/p2/s128.webp';
    const fixture = TestBed.createComponent(TraineesComponent);
    page = driver(
      () => fixture.nativeElement,
      () => fixture.whenStable(),
    );
    await page.settle();
    http
      .expectOne('/api/gym-subscriptions?includeInactive=true')
      .flush([{ id: 'gs1', name: 'Multisport', isActive: true }]);
    await flush('/api/trainees?active=true', [
      trainees[0],
      { ...trainees[1], photoUrl: photo },
    ]);

    const photos = page
      .queryAll('[data-testid="avatar-photo"]')
      .map((img) => img.getAttribute('src'));
    // Ivan's photo, once in the table and once in the phone list.
    expect(photos).toEqual([photo, photo]);
    const table = page.query('table')!;
    const rows = Array.from(table.querySelectorAll('tbody tr'));
    expect(rows[1].querySelector('img')?.getAttribute('src')).toBe(photo);
    expect(rows[0].querySelector('img')).toBeNull();
  });

  it('shows the deleted trainees to an admin, and keeps that in the address', async () => {
    await render();

    await page.click('[data-testid="show-deleted"]');
    await flush('/api/trainees?active=false', [
      { ...trainees[2], isActive: false },
    ]);

    expect(count()).toBe('1 of 1 deleted trainee');
    expect(
      page.query('[data-testid="show-deleted"]')!.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(TestBed.inject(Router).url).toBe('/?deleted=1');

    await page.click('[data-testid="show-deleted"]');
    await flush('/api/trainees?active=true', trainees);
    expect(count()).toBe('3 of 3 trainees');
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it.each([
    ['ADMIN', false, '3 of 3 deleted trainees'],
    ['TRAINER', true, '3 of 3 trainees'],
  ] as const)(
    'opened at ?deleted=1, shows the deleted ones to admins only (%s)',
    async (role, active, expected) => {
      signInAs(role);
      await TestBed.inject(Router).navigateByUrl('/?deleted=1');
      await render('ok', active);

      expect(count()).toBe(expected);
      expect(page.query('[data-testid="show-deleted"]') !== null).toBe(
        role === 'ADMIN',
      );
    },
  );

  it('shows only the last list asked for', async () => {
    await render();
    await page.click('[data-testid="show-deleted"]');
    const deleted = http.expectOne('/api/trainees?active=false');
    await page.click('[data-testid="show-deleted"]');
    expect(deleted.cancelled).toBe(true);
    await flush('/api/trainees?active=true', trainees);
    expect(count()).toBe('3 of 3 trainees');
  });

  it('searches names and nicknames on the page, without asking the API', async () => {
    await render();

    await page.type('input[type="search"]', ' mimi ');
    expect(count()).toBe('1 of 3 trainees');

    await page.type('input[type="search"]', 'PETROV');
    expect(count()).toBe('1 of 3 trainees');
    expect(page.text()).toContain('Ivan Petrov');

    await page.type('input[type="search"]', 'zzz');
    expect(page.text()).toContain('No trainee matches “zzz”.');
    const clear = page.queryAll('app-empty-state button')[0];
    clear.click();
    await page.settle();
    expect(count()).toBe('3 of 3 trainees');
  });

  it('keeps the search applied among the deleted', async () => {
    await render();
    await page.type('input[type="search"]', 'petrov');

    await page.click('[data-testid="show-deleted"]');
    await flush('/api/trainees?active=false', trainees.slice(0, 2));

    expect(count()).toBe('1 of 2 deleted trainees');
  });

  it('still lists trainees when the gym cards fail to load', async () => {
    const component = await render('error');

    expect(count()).toBe('3 of 3 trainees');
    expect(component.gymCardName(trainees[1])).toBeNull();
  });

  it('shows the error state and reloads on "Try again"', async () => {
    const fixture = TestBed.createComponent(TraineesComponent);
    page = driver(
      () => fixture.nativeElement,
      () => fixture.whenStable(),
    );
    await page.settle();
    http.expectOne('/api/gym-subscriptions?includeInactive=true').flush([]);
    const error = apiError('Database unavailable', 503);
    http
      .expectOne('/api/trainees?active=true')
      .flush(error.body, error.options);
    await page.settle();
    expect(page.text()).toContain('Database unavailable');

    await page.click('app-empty-state button');
    await flush('/api/trainees?active=true', []);
    expect(page.text()).toContain(en.trainees.list.emptyTitle);
  });
});
