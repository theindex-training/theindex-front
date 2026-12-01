import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NOT_LAUNCHED_BADGES } from '../../../testing/badges';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { BadgesOverview } from '../../services/badges.service';
import { BadgesCardComponent } from './badges-card.component';

const january = {
  badgeId: 'jan',
  year: 2027,
  month: 1,
  endsAt: '2027-01-31T22:00:00.000Z',
  imageUrl: null,
  target: 6,
  goal: 'TRAININGS' as const,
  baseline: 4,
  count: 2,
  trainings: 2,
  kept: 0,
  share: null,
  percent: null,
  weeklyTrainings: null,
  weeks: null,
  earned: null,
};

const launched = (over: Partial<BadgesOverview> = {}): BadgesOverview => ({
  launchDay: '2027-01-01',
  launched: true,
  toClaim: 0,
  month: january,
  months: [january],
  grandSlams: [],
  achievements: [],
  ...over,
});

describe('BadgesCardComponent', () => {
  let http: HttpTestingController;
  let page: PageDriver;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function render(
    answer: (req: ReturnType<HttpTestingController['expectOne']>) => void,
  ) {
    const fixture = TestBed.createComponent(BadgesCardComponent);
    page = driver(
      () => fixture.nativeElement as HTMLElement,
      () => fixture.whenStable(),
    );
    await page.settle();
    answer(http.expectOne('/api/badges/me'));
    await page.settle();
  }

  const card = () =>
    page.query<HTMLAnchorElement>('[data-testid="dashboard-badges"]');

  it("shows this month's challenge and links the Badges page", async () => {
    await render((req) => req.flush(launched()));

    expect(card()!.getAttribute('href')).toBe('/badges');
    expect(card()!.textContent).toContain('January 2027: 2 of 6 trainings');
  });

  it('puts badges waiting to be claimed first', async () => {
    await render((req) =>
      req.flush(
        launched({
          toClaim: 1,
          grandSlams: [],
          achievements: [
            {
              badgeId: 'grind',
              name: 'The Grind',
              measure: 'TRAININGS',
              isActive: true,
              value: 1,
              current: null,
              imageUrl: null,
              levels: [
                {
                  level: 1,
                  threshold: 1,
                  material: 'CHALK',
                  earned: {
                    id: 'g1',
                    earnedAt: '2027-01-02T17:00:00Z',
                    claimedAt: null,
                  },
                  earnedByPercent: 50,
                  imageUrl: null,
                },
              ],
            },
          ],
        }),
      ),
    );

    expect(card()!.textContent).toContain('You have 1 new badge');
    expect(card()!.textContent).not.toContain('2 of 6');
  });

  it('shows nothing before badges start, or when they cannot be loaded', async () => {
    await render((req) => req.flush(NOT_LAUNCHED_BADGES));
    expect(card()).toBeNull();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const failed = apiError('Down', 503);
    await render((req) => req.flush(failed.body, failed.options));
    expect(card()).toBeNull();
  });
});
