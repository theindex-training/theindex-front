import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NOT_LAUNCHED_BADGES, specialBadge } from '../../../testing/badges';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { TraineeBadgesComponent } from './trainee-badges.component';

describe('TraineeBadgesComponent (staff view)', () => {
  let http: HttpTestingController;
  let page: PageDriver;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function render(
    answer: (req: ReturnType<HttpTestingController['expectOne']>) => void,
  ) {
    const fixture = TestBed.createComponent(TraineeBadgesComponent);
    fixture.componentRef.setInput('traineeId', 'tr1');
    page = driver(
      () => fixture.nativeElement as HTMLElement,
      () => fixture.whenStable(),
    );
    await page.settle();
    answer(http.expectOne('/api/badges/trainees/tr1'));
    await page.settle();
  }

  it("shows the trainee's month and the highest level of each achievement", async () => {
    await render((req) =>
      req.flush({
        launchDay: '2027-01-01',
        launched: true,
        toClaim: 1,
        month: {
          badgeId: 'jan',
          year: 2027,
          month: 1,
          endsAt: '2027-01-31T22:00:00.000Z',
          imageUrl: null,
          target: 8,
          goal: 'TRAININGS' as const,
          baseline: 6,
          count: 8,
          trainings: 8,
          kept: 0,
          share: null,
          percent: null,
          weeklyTrainings: null,
          weeks: null,
          earned: {
            id: 'm1',
            earnedAt: '2027-01-25T17:00:00Z',
            claimedAt: null,
          },
        },
        months: [],
        grandSlams: [],
        achievements: [
          {
            badgeId: 'grind',
            name: 'The Grind',
            measure: 'TRAININGS',
            isActive: true,
            value: 60,
            current: null,
            imageUrl: null,
            levels: [
              {
                level: 1,
                threshold: 1,
                material: 'CHALK',
                earned: {
                  id: 'a',
                  earnedAt: '2025-01-01T10:00:00Z',
                  claimedAt: null,
                },
                earnedByPercent: 90,
                imageUrl: null,
              },
              {
                level: 2,
                threshold: 50,
                material: 'IRON',
                earned: {
                  id: 'b',
                  earnedAt: '2026-06-01T10:00:00Z',
                  claimedAt: null,
                },
                earnedByPercent: 30,
                imageUrl: null,
              },
              {
                level: 3,
                threshold: 100,
                material: 'BRONZE',
                earned: null,
                earnedByPercent: 10,
                imageUrl: null,
              },
            ],
          },
          {
            badgeId: 'kept',
            name: 'Promise Kept',
            measure: 'BOOKINGS_KEPT',
            isActive: true,
            value: 0,
            current: null,
            imageUrl: null,
            levels: [
              {
                level: 1,
                threshold: 1,
                material: 'CHALK',
                earned: null,
                earnedByPercent: 0,
                imageUrl: null,
              },
            ],
          },
        ],
      }),
    );

    expect(
      page.query('[data-testid="trainee-badges-month"]')!.textContent,
    ).toContain('January 2027 · Trainings: 8 of 8 trainings');
    expect(
      page.query('[data-testid="trainee-badges-month"]')!.textContent,
    ).toContain('won');
    expect(page.text()).toContain('The Grind: Iron');
    expect(page.text()).not.toContain('Promise Kept');
  });

  it('shows nothing before badges start, and says so when they cannot be loaded', async () => {
    await render((req) => req.flush(NOT_LAUNCHED_BADGES));
    expect(page.query('[data-testid="trainee-badges"]')).toBeNull();
    expect(page.text()).toBe('');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    const failed = apiError('Down', 503);
    await render((req) => req.flush(failed.body, failed.options));
    expect(page.alert()).toBe("Couldn't load the badges.");
  });

  it('shows an admin the special badges awarded to the trainee, read-only, also before badges start', async () => {
    await render((req) =>
      req.flush({
        ...NOT_LAUNCHED_BADGES,
        toClaim: 1,
        special: [specialBadge()],
      }),
    );

    const section = page.query('[data-testid="badges-special"]')!;
    expect(section.textContent).toContain('Power for Two');
    expect(section.textContent).toContain('Strong for two.');
    expect(section.textContent).toContain('“So proud of you!”');
    expect(section.textContent).toContain(
      'Awarded on 12 Jan 2027 by Coach Iva',
    );
    expect(section.textContent).toContain('Not claimed yet.');
    expect(section.querySelector('button')).toBeNull();
  });

  it('shows no special badges where the API leaves them out (a trainer)', async () => {
    await render((req) => req.flush({ ...NOT_LAUNCHED_BADGES, special: [] }));

    expect(page.query('[data-testid="badges-special"]')).toBeNull();
  });
});
