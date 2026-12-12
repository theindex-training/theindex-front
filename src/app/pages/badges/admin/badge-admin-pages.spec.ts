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
  AdminAchievement,
  AdminMonth,
  AdminYear,
  BadgeCatalogue,
} from '../../../services/badges.service';
import { AchievementEditComponent } from './achievement-edit.component';
import { BadgeCatalogueComponent } from './badge-catalogue.component';
import { MonthEditComponent } from './month-edit.component';
import { YearEditComponent } from './year-edit.component';

const GRIND: AdminAchievement = {
  id: 'grind',
  name: 'The Grind',
  measure: 'TRAININGS',
  isActive: true,
  position: 1,
  imageUrl: null,
  levels: [
    {
      level: 1,
      threshold: 1,
      material: 'CHALK',
      imageUrl: null,
      earnedCount: 4,
    },
    {
      level: 2,
      threshold: 10,
      material: 'ROPE',
      imageUrl: null,
      earnedCount: 0,
    },
  ],
};

const month = (over: Partial<AdminMonth> = {}): AdminMonth => ({
  id: 'feb',
  year: 2027,
  month: 2,
  goal: 'TRAININGS' as const,
  targetFloor: 4,
  targetStep: 2,
  targetCeiling: 10,
  targetPercent: 80,
  weeklyTrainings: 2,
  weeksOff: 1,
  weeks: 4,
  isActive: true,
  imageUrl: null,
  started: false,
  targets: 0,
  earnedCount: 0,
  ...over,
});

const SLAM: AdminYear = {
  id: 'y2027',
  year: 2027,
  name: 'Grand Slam 2027',
  isActive: true,
  imageUrl: null,
  months: 12,
  earnedCount: 0,
};

const CATALOGUE: BadgeCatalogue = {
  achievements: [GRIND],
  years: [] as AdminYear[],
  months: [
    month(),
    month({
      id: 'jan',
      month: 1,
      started: true,
      targets: 40,
      earnedCount: 12,
      imageUrl: 'https://media.test/badge-images/x/w512.webp',
    }),
  ],
};

describe('Badge admin pages', () => {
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
            path: 'badges/catalogue/achievements/new',
            component: AchievementEditComponent,
          },
          {
            path: 'badges/catalogue/achievements/:id',
            component: AchievementEditComponent,
          },
          {
            path: 'badges/catalogue/months/:id',
            component: MonthEditComponent,
          },
          {
            path: 'badges/catalogue/years/:id',
            component: YearEditComponent,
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

  async function open(url: string, component: unknown, catalogue = true) {
    await harness.navigateByUrl(url, component as never);
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    await page.settle();
    if (catalogue) {
      http.expectOne('/api/badges').flush(CATALOGUE);
      await page.settle();
    }
  }

  const input = (selector: string) => page.query<HTMLInputElement>(selector)!;

  describe('the catalogue', () => {
    it('lists the achievements with their levels, and the months on their tab', async () => {
      await open('/badges/catalogue', BadgeCatalogueComponent);

      const grind = page.query('[data-testid="catalogue-achievement-grind"]')!;
      expect(grind.textContent).toContain('The Grind');
      const levels = Array.from(
        grind.querySelectorAll(
          '[data-testid^="catalogue-achievement-grind-level-"]',
        ),
      );
      expect(levels).toHaveLength(2);
      expect(levels[0].textContent).toContain('Chalk');
      expect(levels[0].textContent).toContain('1 training');
      expect(levels[1].textContent).toContain('Rope');
      expect(levels[1].textContent).toContain('10 trainings');
      expect(levels[1].textContent).toContain('No artwork');
      expect(grind.querySelector('a')!.getAttribute('href')).toBe(
        '/badges/catalogue/achievements/grind',
      );

      await router.navigateByUrl('/badges/catalogue?tab=months');
      await page.settle();
      const january = page.query('[data-testid="catalogue-month-2027-1"]')!;
      expect(january.textContent).toContain('January 2027');
      expect(january.textContent).toContain(
        'Trainings: usual + 2, between 4 and 10',
      );
      expect(january.textContent).toContain(
        '40 trainees with a target, 12 won',
      );
      expect(january.querySelector('img')!.getAttribute('src')).toContain(
        'w512.webp',
      );
      const february = page.query('[data-testid="catalogue-month-2027-2"]')!;
      expect(february.textContent).toContain('No artwork');
    });

    it('shows a year at a time on the Months tab: its Grand Slam first, then its months from January', async () => {
      await harness.navigateByUrl(
        '/badges/catalogue?tab=months',
        BadgeCatalogueComponent,
      );
      page = driver(
        () => harness.routeNativeElement!,
        () => harness.fixture.whenStable(),
      );
      await page.settle();
      http.expectOne('/api/badges').flush({
        ...CATALOGUE,
        years: [
          { ...SLAM, id: 'y2028', year: 2028, name: 'Grand Slam 2028' },
          SLAM,
        ],
        months: [
          month({ id: 'jan28', year: 2028, month: 1 }),
          ...CATALOGUE.months,
        ],
      });
      await page.settle();

      const shown = () =>
        page
          .queryAll(
            '[data-testid^="catalogue-year-"], [data-testid^="catalogue-month-2"]',
          )
          .map((el) => el.getAttribute('data-testid'));
      const radio = (year: string) =>
        page.query<HTMLInputElement>(`input[type="radio"][value="${year}"]`)!;

      // This month's year first.
      expect(radio('2027').checked).toBe(true);
      expect(radio('2028').checked).toBe(false);
      expect(shown()).toEqual([
        'catalogue-year-2027',
        'catalogue-month-2027-1',
        'catalogue-month-2027-2',
      ]);
      expect(
        page.query('[data-testid="catalogue-year-2027"]')!.textContent,
      ).toContain('Grand Slam 2027');
      expect(
        page.query('[data-testid="catalogue-month-2027-1"]')!.textContent,
      ).toContain('This month');
      expect(
        page.query('[data-testid="catalogue-month-2027-2"]')!.textContent,
      ).not.toContain('This month');

      await page.click('input[type="radio"][value="2028"]');
      expect(router.url).toBe('/badges/catalogue?tab=months&year=2028');
      expect(shown()).toEqual([
        'catalogue-year-2028',
        'catalogue-month-2028-1',
      ]);

      // The default year is left out of the address.
      await page.click('input[type="radio"][value="2027"]');
      expect(router.url).toBe('/badges/catalogue?tab=months');
      expect(shown()).toEqual([
        'catalogue-year-2027',
        'catalogue-month-2027-1',
        'catalogue-month-2027-2',
      ]);
    });
  });

  describe('an achievement', () => {
    it('creates one with its levels in order, then opens its page', async () => {
      await open(
        '/badges/catalogue/achievements/new',
        AchievementEditComponent,
        false,
      );

      await page.type('#achievement-name', '  Early Bird  ');
      await page.select('#achievement-measure', 'WEEK_STREAK');
      await page.type('#level-threshold-0', '2');
      await page.click('.levels > .btn--secondary');
      expect(input('#level-threshold-1').value).toBe('4');
      expect(page.query<HTMLSelectElement>('#level-material-1')!.value).toBe(
        'ROPE',
      );
      await page.select('#level-material-1', 'IRON');
      await page.submit();

      const req = http.expectOne('/api/badges/achievements');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        name: 'Early Bird',
        isActive: true,
        measure: 'WEEK_STREAK',
        levels: [
          { threshold: 2, material: 'CHALK' },
          { threshold: 4, material: 'IRON' },
        ],
      });
      req.flush({ ...GRIND, id: 'new-1', name: 'Early Bird' });
      await page.settle();
      expect(router.url).toBe('/badges/catalogue/achievements/new-1');
      // Its own page, where the artwork can be added.
      http.expectOne('/api/badges').flush({
        ...CATALOGUE,
        achievements: [{ ...GRIND, id: 'new-1', name: 'Early Bird' }],
      });
      await page.settle();
      expect(page.queryAll('input[type="file"]')).toHaveLength(2);
    });

    it('sends nothing while a level is not above the one before, and says so', async () => {
      await open(
        '/badges/catalogue/achievements/new',
        AchievementEditComponent,
        false,
      );
      await page.type('#achievement-name', 'X');
      await page.type('#level-threshold-0', '5');
      await page.click('.levels > .btn--secondary');
      await page.type('#level-threshold-1', '5');
      await page.submit();

      http.expectNone('/api/badges/achievements');
      expect(page.text()).toContain('Needs more than the level before.');
      expect(input('#level-threshold-1').getAttribute('aria-invalid')).toBe(
        'true',
      );
    });

    it('changes an achievement: the measure is fixed, an earned level stays, then back to the list', async () => {
      await open(
        '/badges/catalogue/achievements/grind',
        AchievementEditComponent,
      );

      expect(input('#achievement-name').value).toBe('The Grind');
      expect(
        page.query<HTMLSelectElement>('#achievement-measure')!.disabled,
      ).toBe(true);
      expect(page.text()).toContain('Earned by 4 trainees');
      // Someone earned it: no Delete, and only the last, unearned level can go.
      expect(page.text()).not.toContain('Delete achievement');
      expect(
        page
          .queryAll('[aria-label^="Remove level"]')
          .map((b) => b.getAttribute('aria-label')),
      ).toEqual(['Remove level 2']);

      await page.type('#level-threshold-1', '15');
      await page.check('.form-field--check input', false);
      await page.submit();
      const req = http.expectOne('/api/badges/achievements/grind');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({
        name: 'The Grind',
        isActive: false,
        levels: [
          { threshold: 1, material: 'CHALK' },
          { threshold: 15, material: 'ROPE' },
        ],
      });
      req.flush(GRIND);
      await page.settle();
      expect(router.url).toBe('/badges/catalogue');
      http.expectOne('/api/badges').flush(CATALOGUE);
    });

    it("uploads a level's artwork, and shows why a file can't be used", async () => {
      await open(
        '/badges/catalogue/achievements/grind',
        AchievementEditComponent,
      );

      const files = page.queryAll<HTMLInputElement>('input[type="file"]');
      expect(files).toHaveLength(2);
      const pick = async (file: File) => {
        Object.defineProperty(files[1], 'files', {
          value: [file],
          configurable: true,
        });
        files[1].dispatchEvent(new Event('change'));
        await page.settle();
      };

      await pick(new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }));
      http.expectNone('/api/badges/grind/levels/2/image');
      expect(page.alert()).toBe('Choose a PNG, WebP or JPEG image.');

      await pick(new File(['png'], 'rope.png', { type: 'image/png' }));
      const req = http.expectOne('/api/badges/grind/levels/2/image');
      expect(req.request.method).toBe('PUT');
      expect((req.request.body as FormData).get('file')).toBeInstanceOf(File);
      req.flush({
        ...GRIND,
        levels: [
          GRIND.levels[0],
          { ...GRIND.levels[1], imageUrl: 'https://media.test/rope.webp' },
        ],
      });
      await page.settle();
      expect(
        page.query('[data-testid="level-row-2"] img')!.getAttribute('src'),
      ).toBe('https://media.test/rope.webp');
      expect(
        page.query('[aria-label="Remove artwork of The Grind, level 2"]'),
      ).not.toBeNull();
    });

    it('deletes an achievement nobody earned after asking, and shows a refusal', async () => {
      const unused = {
        ...GRIND,
        levels: GRIND.levels.map((l) => ({ ...l, earnedCount: 0 })),
      };
      await harness.navigateByUrl(
        '/badges/catalogue/achievements/grind',
        AchievementEditComponent,
      );
      page = driver(
        () => harness.routeNativeElement!,
        () => harness.fixture.whenStable(),
      );
      await page.settle();
      http
        .expectOne('/api/badges')
        .flush({ ...CATALOGUE, achievements: [unused] });
      await page.settle();

      await page.click('.btn--danger');
      expect(await answerConfirm(false)).toEqual({
        title: 'Delete achievement',
        message: "Delete the achievement “The Grind”? This can't be undone.",
        confirm: 'Delete',
        cancel: 'Cancel',
      });
      await page.settle();
      http.expectNone('/api/badges/achievements/grind');

      await page.click('.btn--danger');
      await answerConfirm(true);
      await page.settle();
      const refused = apiError('Trainees have earned this achievement', 409);
      http
        .expectOne(
          (r) =>
            r.method === 'DELETE' && r.url === '/api/badges/achievements/grind',
        )
        .flush(refused.body, refused.options);
      await page.settle();
      expect(page.alert()).toBe('Trainees have earned this achievement');
    });
  });

  describe("a month's challenge", () => {
    it('previews the targets of the rule and saves it before the month starts', async () => {
      await open('/badges/catalogue/months/feb', MonthEditComponent);

      const preview = () =>
        page
          .queryAll('[data-testid="month-preview"] tbody tr')
          .map((tr) => tr.textContent.replace(/\s+/g, ' ').trim());
      expect(preview()).toEqual([
        'New, or back after a break 4',
        '4 trainings 6',
        '8 trainings 10',
        '12 trainings 10',
        '20 trainings 10',
      ]);

      await page.type('#month-targetCeiling', '12');
      expect(preview()[3]).toBe('12 trainings 12');
      await page.type('#month-targetFloor', '13');
      await page.submit();
      http.expectNone('/api/badges/months/feb');
      expect(page.text()).toContain("Can't be below the lowest target.");

      await page.type('#month-targetFloor', '5');
      await page.submit();
      const req = http.expectOne('/api/badges/months/feb');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({
        goal: 'TRAININGS',
        targetFloor: 5,
        targetStep: 2,
        targetCeiling: 12,
        isActive: true,
      });
      req.flush(month({ targetFloor: 5, targetCeiling: 12 }));
      await page.settle();
      expect(router.url).toBe('/badges/catalogue?tab=months');
      http.expectOne('/api/badges').flush(CATALOGUE);
    });

    it('keeps a started month’s rule and sends only whether it runs', async () => {
      await open('/badges/catalogue/months/jan', MonthEditComponent);

      expect(page.query('[data-testid="month-started"]')).not.toBeNull();
      expect(input('#month-targetFloor').disabled).toBe(true);
      expect(page.query('img')!.getAttribute('src')).toContain('w512.webp');
      await page.check('.form-field--check input', false);
      await page.submit();
      const req = http.expectOne('/api/badges/months/jan');
      expect(req.request.body).toEqual({ isActive: false });
      req.flush(month({ id: 'jan', month: 1, started: true, isActive: false }));
      await page.settle();
      http.expectOne('/api/badges').flush(CATALOGUE);
    });

    it('switches the goal before the month starts and sends only its fields', async () => {
      await open('/badges/catalogue/months/feb', MonthEditComponent);

      await page.select('#month-goal', 'STEADY_WEEKS');
      expect(page.query('#month-targetFloor')).toBeNull();
      expect(page.query('[data-testid="month-preview"]')).toBeNull();
      expect(
        page.query('[data-testid="month-goal-target"]')!.textContent,
      ).toContain(
        'Everyone’s target: 3 weeks of 4, each with at least 2 trainings.',
      );
      await page.type('#month-weeksOff', '5');
      await page.submit();
      http.expectNone('/api/badges/months/feb');
      expect(page.text()).toContain('Enter a whole number from 0 to 4.');

      await page.type('#month-weeksOff', '0');
      await page.type('#month-weeklyTrainings', '3');
      expect(
        page.query('[data-testid="month-goal-target"]')!.textContent,
      ).toContain('4 weeks of 4, each with at least 3 trainings');
      await page.submit();
      const req = http.expectOne('/api/badges/months/feb');
      expect(req.request.body).toEqual({
        goal: 'STEADY_WEEKS',
        weeklyTrainings: 3,
        weeksOff: 0,
        isActive: true,
      });
      req.flush(
        month({ goal: 'STEADY_WEEKS', weeklyTrainings: 3, weeksOff: 0 }),
      );
      await page.settle();
      http.expectOne('/api/badges').flush(CATALOGUE);
    });
  });

  describe("a year's Grand Slam", () => {
    const withSlam = { ...CATALOGUE, years: [SLAM] };

    it('is listed on the Months tab and opens its page', async () => {
      await harness.navigateByUrl(
        '/badges/catalogue?tab=months',
        BadgeCatalogueComponent,
      );
      page = driver(
        () => harness.routeNativeElement!,
        () => harness.fixture.whenStable(),
      );
      await page.settle();
      http.expectOne('/api/badges').flush(withSlam);
      await page.settle();
      const card = page.query('[data-testid="catalogue-year-2027"]')!;
      expect(card.textContent).toContain('Grand Slam 2027');
      expect(card.textContent).toContain('12 months count · 0 won');
      expect(card.textContent).toContain('No artwork');
      expect(card.querySelector('a')!.getAttribute('href')).toBe(
        '/badges/catalogue/years/y2027',
      );
    });

    it('renames it and turns it off, then back to the months', async () => {
      await harness.navigateByUrl(
        '/badges/catalogue/years/y2027',
        YearEditComponent,
      );
      page = driver(
        () => harness.routeNativeElement!,
        () => harness.fixture.whenStable(),
      );
      await page.settle();
      http.expectOne('/api/badges').flush(withSlam);
      await page.settle();

      expect(input('#year-name').value).toBe('Grand Slam 2027');
      await page.type('#year-name', '   ');
      await page.submit();
      http.expectNone('/api/badges/years/y2027');
      expect(page.text()).toContain('Enter a name of up to 60 characters.');

      await page.type('#year-name', ' Perfect Year 2027 ');
      await page.check('.form-field--check input', false);
      await page.submit();
      const req = http.expectOne('/api/badges/years/y2027');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({
        name: 'Perfect Year 2027',
        isActive: false,
      });
      req.flush({ ...SLAM, name: 'Perfect Year 2027', isActive: false });
      await page.settle();
      expect(router.url).toBe('/badges/catalogue?tab=months');
      http.expectOne('/api/badges').flush(withSlam);
    });
  });
});
