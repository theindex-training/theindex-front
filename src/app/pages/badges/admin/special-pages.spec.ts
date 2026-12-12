import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PageDriver, apiError, driver } from '../../../../testing/dom';
import { answerConfirm } from '../../../../testing/confirm';
import { signInAs } from '../../../../testing/jwt';
import {
  AdminSpecialBadgeDetails,
  BadgeCatalogue,
  SpecialAward,
} from '../../../services/badges.service';
import { BadgeCatalogueComponent } from './badge-catalogue.component';
import { SpecialAwardComponent } from './special-award.component';
import { SpecialEditComponent } from './special-edit.component';

const award = (over: Partial<SpecialAward> = {}): SpecialAward => ({
  id: 'a-maria',
  trainee: { id: 'maria', name: 'Maria', isActive: true, photoUrl: null },
  awardedAt: '2027-01-10T10:00:00.000Z',
  awardedBy: { accountId: 'admin-1', name: 'Coach Iva' },
  note: 'So proud of you!',
  claimedAt: null,
  sharedAt: null,
  ...over,
});

const POWER: AdminSpecialBadgeDetails = {
  id: 'power',
  name: 'Power for Two',
  description: 'For training through the whole pregnancy.',
  isActive: true,
  imageUrl: null,
  awardedCount: 2,
  createdAt: '2026-12-03T10:00:00.000Z',
  awards: [
    award(),
    award({
      id: 'a-ana',
      trainee: { id: 'ana', name: 'Ana', isActive: true, photoUrl: null },
      note: null,
      claimedAt: '2027-01-11T10:00:00.000Z',
      sharedAt: '2027-01-11T10:05:00.000Z',
    }),
  ],
};

const CATALOGUE: BadgeCatalogue = {
  achievements: [],
  months: [],
  years: [],
  special: [
    { ...POWER, awardedCount: 2 },
    {
      id: 'heart',
      name: 'Big Heart',
      description: 'For helping everyone.',
      isActive: false,
      imageUrl: null,
      awardedCount: 0,
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ],
};

const trainees = [
  {
    id: 'maria',
    name: 'Maria',
    nickname: null,
    isActive: true,
    photoUrl: null,
  },
  {
    id: 'vera',
    name: 'Vera',
    nickname: 'Veri',
    isActive: true,
    photoUrl: null,
  },
  {
    id: 'boris',
    name: 'Boris',
    nickname: null,
    isActive: true,
    photoUrl: null,
  },
];

describe('Special badge admin pages', () => {
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;
  let page: PageDriver;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'badges/catalogue', component: BadgeCatalogueComponent },
          {
            path: 'badges/catalogue/special/new',
            component: SpecialEditComponent,
          },
          {
            path: 'badges/catalogue/special/:id',
            component: SpecialEditComponent,
          },
          {
            path: 'badges/catalogue/special/:id/award',
            component: SpecialAwardComponent,
          },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    signInAs('ADMIN');
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  async function open(url: string, component: unknown) {
    await harness.navigateByUrl(url, component as never);
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    await page.settle();
  }

  const button = (text: string) =>
    page
      .queryAll<HTMLButtonElement>('button')
      .find((b) => b.textContent.includes(text))!;

  it('lists the special badges on their tab, with how many have each', async () => {
    await open('/badges/catalogue?tab=special', BadgeCatalogueComponent);
    http.expectOne('/api/badges').flush(CATALOGUE);
    await page.settle();

    const power = page.query('[data-testid="catalogue-special-power"]')!;
    expect(power.textContent).toContain('Power for Two');
    expect(power.textContent).toContain('Awarded to 2 trainees');
    expect(power.querySelector('a')!.getAttribute('href')).toBe(
      '/badges/catalogue/special/power',
    );
    expect(
      page.query('[data-testid="catalogue-special-heart"]')!.textContent,
    ).toContain('Not awarded yet');
  });

  it('creates a badge from its name and description, then opens its page for the artwork', async () => {
    await open('/badges/catalogue/special/new', SpecialEditComponent);

    // Nothing is sent while a field is missing.
    await page.submit();
    expect(page.text()).toContain('Enter a name of 1–60 characters.');

    await page.type('#special-name', '  Power for Two ');
    await page.type(
      '#special-description',
      'For training through\r\nthe whole pregnancy. ',
    );
    await page.submit();
    const req = http.expectOne('/api/badges/special');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      name: 'Power for Two',
      description: 'For training through\nthe whole pregnancy.',
      isActive: true,
    });
    req.flush({ ...POWER, awards: [], awardedCount: 0 });
    await page.settle();

    expect(router.url).toBe('/badges/catalogue/special/power');
    http
      .expectOne('/api/badges/special/power')
      .flush({ ...POWER, awards: [], awardedCount: 0 });
    await page.settle();
    expect(page.text()).toContain('Award this badge');
  });

  it('lists who has the badge, and takes back only an unclaimed award, after asking', async () => {
    await open('/badges/catalogue/special/power', SpecialEditComponent);
    http.expectOne('/api/badges/special/power').flush(POWER);
    await page.settle();

    const maria = page.query('[data-testid="special-award-a-maria"]')!;
    expect(maria.textContent).toContain('Awarded on 10 Jan 2027 by Coach Iva');
    expect(maria.textContent).toContain('“So proud of you!”');
    expect(maria.textContent).toContain('Not claimed yet');
    const ana = page.query('[data-testid="special-award-a-ana"]')!;
    expect(ana.textContent).toContain('Shared');
    expect(page.query('[data-testid="special-revoke-a-ana"]')).toBeNull();
    // Awarded: it can't be deleted, only made inactive.
    expect(page.query('[data-testid="special-delete"]')).toBeNull();
    expect(
      page.query('[data-testid="special-award-link"]')!.getAttribute('href'),
    ).toBe('/badges/catalogue/special/power/award');

    await page.click('[data-testid="special-revoke-a-maria"]');
    expect(await answerConfirm(true)).toEqual({
      title: 'Take back the award',
      message:
        'Take back Power for Two from Maria? Their notification goes too.',
      confirm: 'Take back',
      cancel: 'Cancel',
    });
    await page.settle();
    const req = http.expectOne('/api/badges/awards/a-maria');
    expect(req.request.method).toBe('DELETE');
    req.flush({ deleted: true });
    await page.settle();

    expect(page.query('[data-testid="special-award-a-maria"]')).toBeNull();
    expect(page.query('[data-testid="special-award-a-ana"]')).not.toBeNull();
  });

  it('keeps an award the admin chose not to take back, and shows a refusal', async () => {
    await open('/badges/catalogue/special/power', SpecialEditComponent);
    http.expectOne('/api/badges/special/power').flush(POWER);
    await page.settle();

    await page.click('[data-testid="special-revoke-a-maria"]');
    await answerConfirm('close');
    await page.settle();
    http.expectNone('/api/badges/awards/a-maria');

    await page.click('[data-testid="special-revoke-a-maria"]');
    await answerConfirm(true);
    await page.settle();
    const failure = apiError('This award was claimed already', 409);
    http
      .expectOne('/api/badges/awards/a-maria')
      .flush(failure.body, failure.options);
    await page.settle();
    expect(page.alert()).toBe('This award was claimed already');
    expect(page.query('[data-testid="special-award-a-maria"]')).not.toBeNull();
  });

  it('deletes a badge nobody has, after asking', async () => {
    await open('/badges/catalogue/special/power', SpecialEditComponent);
    http
      .expectOne('/api/badges/special/power')
      .flush({ ...POWER, awards: [], awardedCount: 0 });
    await page.settle();

    await page.click('[data-testid="special-delete"]');
    expect(await answerConfirm(true)).toEqual({
      title: 'Delete special badge',
      message: "Delete the special badge Power for Two? This can't be undone.",
      confirm: 'Delete',
      cancel: 'Cancel',
    });
    await page.settle();
    const req = http.expectOne('/api/badges/special/power');
    expect(req.request.method).toBe('DELETE');
    req.flush({ deleted: true });
    await page.settle();
    expect(router.url).toBe('/badges/catalogue?tab=special');
    http.expectOne('/api/badges').flush(CATALOGUE);
  });

  it('awards the badge to the one trainee picked, with the note; who has it can’t be picked', async () => {
    await open('/badges/catalogue/special/power/award', SpecialAwardComponent);
    http.expectOne('/api/badges/special/power').flush(POWER);
    const list = http.expectOne(
      (r) => r.url === '/api/trainees' && r.params.get('active') === 'true',
    );
    list.flush(trainees);
    await page.settle();

    const rows = page.queryAll('[data-testid^="special-award-trainee-"]');
    expect(rows.map((r) => r.getAttribute('data-testid'))).toEqual([
      'special-award-trainee-boris',
      'special-award-trainee-maria',
      'special-award-trainee-vera',
    ]);
    const maria = page.query<HTMLInputElement>(
      '[data-testid="special-award-trainee-maria"] input',
    )!;
    expect(maria.disabled).toBe(true);
    expect(rows[1].textContent).toContain('Has it');

    await page.type('app-search-field input', 'veri');
    expect(
      page.queryAll('[data-testid^="special-award-trainee-"]').length,
    ).toBe(1);

    await page.click('[data-testid="special-award-trainee-vera"] input');
    expect(button('Award to Vera')).toBeTruthy();
    await page.type('#special-award-note', '  Strong for two!  ');
    await page.click('[data-testid="special-award-submit"]');

    const req = http.expectOne('/api/badges/special/power/awards');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      traineeId: 'vera',
      note: 'Strong for two!',
    });
    req.flush(award({ id: 'a-vera' }));
    await page.settle();
    expect(router.url).toBe('/badges/catalogue/special/power');
    http.expectOne('/api/badges/special/power').flush(POWER);
  });

  it('keeps the choice and shows why an award was refused', async () => {
    await open('/badges/catalogue/special/power/award', SpecialAwardComponent);
    http.expectOne('/api/badges/special/power').flush(POWER);
    http.expectOne((r) => r.url === '/api/trainees').flush(trainees);
    await page.settle();

    await page.click('[data-testid="special-award-trainee-boris"] input');
    await page.click('[data-testid="special-award-submit"]');
    const failure = apiError('This trainee already has this badge', 409);
    http
      .expectOne('/api/badges/special/power/awards')
      .flush(failure.body, failure.options);
    await page.settle();

    expect(page.alert()).toBe('This trainee already has this badge');
    expect(router.url).toBe('/badges/catalogue/special/power/award');
    expect(
      page.query<HTMLInputElement>(
        '[data-testid="special-award-trainee-boris"] input',
      )!.checked,
    ).toBe(true);
  });
});
