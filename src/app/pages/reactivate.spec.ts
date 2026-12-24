import { Type } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import en from '../../../public/i18n/en.json';
import { PageDriver, apiError, driver } from '../../testing/dom';
import { signInAs } from '../../testing/jwt';
import { AccountDetailsComponent } from './accounts/account-details.component';
import { TraineeAccountComponent } from './trainees/trainee-account.component';
import { TraineeDetailsComponent } from './trainees/trainee-details.component';
import { TrainerAccountComponent } from './trainers/trainer-account.component';
import { TrainerDetailsComponent } from './trainers/trainer-details.component';

/** Making a deactivated trainee, trainer or account active again, wherever its status shows. */
interface ReactivateCase {
  kind: 'trainee' | 'trainer';
  details: Type<unknown>;
  account: Type<unknown>;
  copy: {
    activate: string;
    deactivate: string;
    activated: string;
    activateError: string;
  };
}

const CASES: [string, ReactivateCase][] = [
  [
    'trainee',
    {
      kind: 'trainee',
      details: TraineeDetailsComponent,
      account: TraineeAccountComponent,
      copy: en.trainees.details,
    },
  ],
  [
    'trainer',
    {
      kind: 'trainer',
      details: TrainerDetailsComponent,
      account: TrainerAccountComponent,
      copy: en.trainers.details,
    },
  ],
];

const DISABLED = {
  id: 'acc1',
  email: 'ivan@gym.test',
  role: 'TRAINEE',
  status: 'DISABLED',
};

let http: HttpTestingController;
let harness: RouterTestingHarness;
let page: PageDriver;

async function setup(routes: { path: string; component: Type<unknown> }[]) {
  localStorage.clear();
  signInAs('ADMIN');
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([...routes, { path: '**', children: [] }]),
    ],
  });
  http = TestBed.inject(HttpTestingController);
  harness = await RouterTestingHarness.create();
  page = driver(
    () => harness.routeNativeElement!,
    () => harness.fixture.whenStable(),
  );
}

const button = (testId: string) =>
  page.query<HTMLButtonElement>(`[data-testid="${testId}"]`);

const labelled = (text: string) =>
  page
    .queryAll('a, button')
    .filter((element) => element.textContent?.trim() === text);

const success = () =>
  page.query('.notice--success[role="status"]')?.textContent?.trim();

/** Activates the account shown: refused first, then accepted. */
async function activateAccount() {
  expect(page.text()).toContain(en.accounts.disabledNotice);
  button('account-activate')!.click();
  await page.settle();
  const { body, options } = apiError(undefined, 500);
  http.expectOne('/api/accounts/acc1').flush(body, options);
  await page.settle();
  expect(page.alert()).toBe(en.accounts.activateError);

  button('account-activate')!.click();
  button('account-activate')!.click();
  await page.settle();
  expect(button('account-activate')!.disabled).toBe(true);
  const request = http.expectOne('/api/accounts/acc1');
  expect(request.request.method).toBe('PATCH');
  expect(request.request.body).toEqual({ status: 'ACTIVE' });
  request.flush({ ...DISABLED, status: 'ACTIVE' });
  await page.settle();

  expect(button('account-activate')).toBeNull();
  expect(page.text()).not.toContain(en.accounts.disabledNotice);
  expect(success()).toBe(en.accounts.activated);
}

describe.each(CASES)('activating a deactivated %s', (_, testCase) => {
  const base = `/${testCase.kind}s`;

  beforeEach(() =>
    setup([
      { path: `${testCase.kind}s/:id`, component: testCase.details },
      { path: `${testCase.kind}s/:id/account`, component: testCase.account },
    ]),
  );

  afterEach(() => http.verify());

  async function open(
    path: '' | '/account',
    options: { isActive: boolean; account?: object },
  ) {
    await harness.navigateByUrl(`${base}/p1${path}`);
    http.expectOne(`/api${base}/p1`).flush({
      id: 'p1',
      name: 'Ivan Petrov',
      nickname: 'Vanko',
      phone: '0888 123 456',
      accountId: options.account ? 'acc1' : null,
      isActive: options.isActive,
      photoUrl: 'https://media.test/p1.webp',
    });
    if (options.account) {
      http.expectOne('/api/accounts/acc1').flush(options.account);
    }
    await page.settle();
    // The rest of a trainee's page has its own specs.
    http
      .match((request) => request.method === 'GET')
      .forEach((request) =>
        request.flush(null, { status: 500, statusText: 'Error' }),
      );
    await page.settle();
  }

  it('offers Activate instead of Deactivate for an inactive profile, and makes it active', async () => {
    await open('', { isActive: false });
    expect(labelled(testCase.copy.deactivate)).toEqual([]);

    const activate = () => button(`${testCase.kind}-activate`);
    expect(activate()!.textContent?.trim()).toBe(testCase.copy.activate);
    activate()!.click();
    activate()!.click();
    await page.settle();

    // The API refuses a PATCH without the name; nothing else is sent, so nothing else changes.
    const request = http.expectOne(`/api${base}/p1`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      name: 'Ivan Petrov',
      isActive: true,
    });
    // The API's answer to a PATCH has no photo.
    request.flush({ id: 'p1', name: 'Ivan Petrov', isActive: true });
    await page.settle();

    expect(activate()).toBeNull();
    expect(labelled(testCase.copy.deactivate)).toHaveLength(1);
    expect(page.query('app-status-dot')!.textContent?.trim()).toBe(
      en.trainees.status.active,
    );
    expect(success()).toBe(testCase.copy.activated);
    expect(
      page.query('[data-testid="avatar-photo"]')!.getAttribute('src'),
    ).toBe('https://media.test/p1.webp');
  });

  it('shows a refused activation and can be tried again', async () => {
    await open('', { isActive: false });
    button(`${testCase.kind}-activate`)!.click();
    await page.settle();
    const { body, options } = apiError(undefined, 500);
    http.expectOne(`/api${base}/p1`).flush(body, options);
    await page.settle();

    expect(
      page.queryAll('[role="alert"]').map((alert) => alert.textContent?.trim()),
    ).toContain(testCase.copy.activateError);
    expect(button(`${testCase.kind}-activate`)!.disabled).toBe(false);
  });

  it('offers nothing to activate while the profile and the account are active', async () => {
    await open('', {
      isActive: true,
      account: { ...DISABLED, status: 'ACTIVE' },
    });
    expect(button(`${testCase.kind}-activate`)).toBeNull();
    expect(button('account-activate')).toBeNull();
    expect(labelled(testCase.copy.deactivate)).toHaveLength(1);
  });

  it('activates a deactivated account from the profile’s page', async () => {
    await open('', { isActive: true, account: DISABLED });
    if (testCase.kind === 'trainer') {
      await activateAccount();
    } else {
      // The trainee page's other sections show their own errors here.
      button('account-activate')!.click();
      await page.settle();
      const request = http.expectOne('/api/accounts/acc1');
      expect(request.request.body).toEqual({ status: 'ACTIVE' });
      request.flush({ ...DISABLED, status: 'ACTIVE' });
      await page.settle();
      expect(success()).toBe(en.accounts.activated);
    }
    expect(
      page
        .queryAll('section[aria-labelledby$="account-title"] dd')
        .map((value) => value.textContent?.trim()),
    ).toContain(en.enums.accountStatus.ACTIVE);
  });

  it('activates it from Manage account, which offers Deactivate only once it is active', async () => {
    await open('/account', { isActive: true, account: DISABLED });
    expect(labelled(en.accounts.deactivate)).toEqual([]);
    await activateAccount();
    expect(labelled(en.accounts.deactivate)).toHaveLength(1);
  });
});

describe('activating a deactivated account on its own page', () => {
  beforeEach(() =>
    setup([{ path: 'accounts/:id', component: AccountDetailsComponent }]),
  );

  afterEach(() => http.verify());

  it('activates a connected account and keeps its profile', async () => {
    await harness.navigateByUrl('/accounts/acc1');
    http
      .expectOne('/api/auth/register/options')
      .flush({ gyms: [], gymSubscriptions: [] });
    http.expectOne('/api/accounts/acc1/details').flush({
      ...DISABLED,
      createdAt: '2026-11-10T08:00:00.000Z',
      consentAt: null,
      registration: null,
      profile: {
        type: 'trainee',
        id: 'p1',
        name: 'Ivan Petrov',
        nickname: null,
        isActive: true,
        photoUrl: null,
      },
    });
    await page.settle();
    expect(page.query('app-status-dot')!.textContent?.trim()).toBe(
      en.enums.accountStatus.DISABLED,
    );

    await activateAccount();
    expect(page.query('app-status-dot')!.textContent?.trim()).toBe(
      en.enums.accountStatus.ACTIVE,
    );
    expect(
      page.query('[data-testid="account-profile"]')!.textContent,
    ).toContain('Ivan Petrov');
  });
});
