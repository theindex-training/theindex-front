import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { signInAs } from '../../../testing/jwt';
import { NOT_LAUNCHED_BADGES } from '../../../testing/badges';
import { BadgesOverview, GrandSlam } from '../../services/badges.service';
import { BadgesComponent } from './badges.component';

const dialogProto = HTMLDialogElement.prototype as unknown as Record<
  string,
  unknown
>;

const grind = (value: number, earned: [string, string | null][]) => ({
  badgeId: 'grind',
  name: 'The Grind',
  measure: 'TRAININGS' as const,
  isActive: true,
  value,
  current: null,
  imageUrl: null,
  levels: [
    [1, 'CHALK'],
    [10, 'ROPE'],
    [25, 'RUBBER'],
  ].map(([threshold, material], i) => ({
    level: i + 1,
    threshold: threshold as number,
    material: material as 'CHALK',
    earned: earned[i]
      ? {
          id: earned[i][0],
          earnedAt: '2026-12-0' + (i + 1) + 'T17:00:00Z',
          claimedAt: earned[i][1],
        }
      : null,
    earnedByPercent: [80, 35, 9][i],
    imageUrl: null,
  })),
});

const january = {
  badgeId: 'jan',
  year: 2027,
  month: 1,
  endsAt: '2027-01-31T22:00:00.000Z',
  imageUrl: null,
  target: 7,
  goal: 'TRAININGS' as const,
  baseline: 5,
  count: 3,
  trainings: 3,
  kept: 0,
  share: null,
  percent: null,
  weeklyTrainings: null,
  weeks: null,
  earned: null,
};

const OVERVIEW: BadgesOverview = {
  launchDay: '2027-01-01',
  launched: true,
  toClaim: 2,
  month: january,
  months: [january],
  grandSlams: [],
  achievements: [
    grind(16, [
      ['g1', null],
      ['g2', null],
    ]),
  ],
};

describe('BadgesComponent', () => {
  let http: HttpTestingController;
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
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-20T10:00:00Z'));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    delete dialogProto['showModal'];
    delete dialogProto['close'];
  });

  async function render(overview: BadgesOverview = OVERVIEW) {
    signInAs('TRAINEE', { traineeProfileId: 'trainee-1' });
    const fixture = TestBed.createComponent(BadgesComponent);
    page = driver(
      () => fixture.nativeElement as HTMLElement,
      () => fixture.whenStable(),
    );
    await page.settle();
    http.expectOne('/api/badges/me').flush(overview);
    await page.settle();
  }

  const reveal = () =>
    page.query<HTMLDialogElement>('[data-testid="badge-reveal"]')!;

  it("shows this month's personal target and how far the trainee is", async () => {
    await render();

    const month = page.query('[data-testid="badges-month"]')!;
    expect(month.textContent).toContain('January 2027');
    expect(month.textContent).toContain('Your target: 7 trainings');
    expect(
      page.query('[data-testid="badges-month-count"]')!.textContent,
    ).toContain('3 of 7 trainings');
    expect(
      page.query('[data-testid="badges-month-goal"]')!.textContent,
    ).toContain('Trainings');
    expect(month.textContent).toContain('4 more to go, 12 days left');
    expect(month.textContent).toContain('usual month (5 trainings)');
    const bar = month.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-valuenow')).toBe('43');
    expect(bar.getAttribute('aria-valuetext')).toBe('3 of 7 trainings');
  });

  it('shows each achievement with its progress to the next level and how rare each level is', async () => {
    await render();

    const card = page.query('[data-testid="badges-achievement-TRAININGS"]')!;
    expect(card.textContent).toContain('The Grind');
    expect(card.textContent).toContain('16 trainings');
    expect(card.textContent).toContain('9 to go for Rubber: 25 trainings');
    const level3 = page.query('[data-testid="badges-level-TRAININGS-3"]')!;
    expect(level3.textContent).toContain('Not earned yet');
    expect(level3.textContent).toContain('9% have it');
    expect(level3.querySelector('button')).toBeNull();
  });

  it('claims everything at once and reveals the badges one after another, oldest first', async () => {
    await render();

    expect(
      page.query('[data-testid="badges-to-claim"]')!.textContent,
    ).toContain('2 badges to claim');
    const claimAll = Array.from(
      page.queryAll<HTMLButtonElement>(
        '[data-testid="badges-to-claim"] button',
      ),
    )[0];
    claimAll.click();
    await page.settle();

    const req = http.expectOne('/api/badges/me/claim-all');
    expect(req.request.method).toBe('POST');
    req.flush({
      claimed: [
        {
          id: 'g1',
          badgeId: 'grind',
          level: 1,
          earnedAt: '2026-12-01T17:00:00Z',
          claimedAt: '2027-01-20T10:00:00Z',
        },
        {
          id: 'g2',
          badgeId: 'grind',
          level: 2,
          earnedAt: '2026-12-02T17:00:00Z',
          claimedAt: '2027-01-20T10:00:00Z',
        },
      ],
    });
    await page.settle();

    expect(reveal().hasAttribute('open')).toBe(true);
    expect(reveal().textContent).toContain('1 of 2');
    expect(reveal().textContent).toContain('Chalk');
    expect(reveal().textContent).toContain('1 training');
    expect(page.query('[data-testid="badges-to-claim"]')).toBeNull();

    await page.click('[data-testid="badge-reveal"] .btn--primary');
    expect(reveal().textContent).toContain('2 of 2');
    expect(reveal().textContent).toContain('Rope');
    expect(reveal().textContent).toContain('10 trainings');

    await page.click('[data-testid="badge-reveal"] .btn--primary');
    expect(reveal().hasAttribute('open')).toBe(false);
  });

  it('claims one badge from its level, and keeps the page when claiming fails', async () => {
    await render();

    await page.click('[data-testid="badges-level-TRAININGS-2"] button');
    const failed = apiError('Nope', 500);
    http
      .expectOne('/api/badges/me/g2/claim')
      .flush(failed.body, failed.options);
    await page.settle();
    expect(page.alert()).toBe('Nope');
    expect(reveal().hasAttribute('open')).toBe(false);

    await page.click('[data-testid="badges-level-TRAININGS-2"] button');
    http.expectOne('/api/badges/me/g2/claim').flush({
      id: 'g2',
      badgeId: 'grind',
      level: 2,
      earnedAt: '2026-12-02T17:00:00Z',
      claimedAt: '2027-01-20T10:00:00Z',
    });
    await page.settle();
    expect(reveal().textContent).toContain('Rope');
    expect(
      page.query('[data-testid="badges-level-TRAININGS-2"] button'),
    ).toBeNull();
    expect(
      page.query('[data-testid="badges-to-claim"]')!.textContent,
    ).toContain('1 badge to claim');
  });

  describe('the Grand Slam', () => {
    const slam = (
      status: GrandSlam['status'],
      states: GrandSlam['months'][number]['state'][],
      earned: GrandSlam['earned'] = null,
    ): GrandSlam => ({
      badgeId: 'gs',
      year: 2027,
      name: 'Grand Slam 2027',
      status,
      won: states.filter((s) => s === 'WON').length,
      total: 12,
      months: states.map((state, i) => ({
        month: i + 1,
        state,
        imageUrl: null,
      })),
      earned,
      earnedByPercent: 0,
      imageUrl: null,
    });
    const rest = Array<'UPCOMING'>(9).fill('UPCOMING');

    it('shows the months won, the one that keeps it alive and every month', async () => {
      await render({
        ...OVERVIEW,
        grandSlams: [slam('ON_TRACK', ['WON', 'WON', 'CURRENT', ...rest])],
      });

      const card = page.query('[data-testid="badges-grand-slam-2027"]')!;
      expect(card.textContent).toContain('Grand Slam 2027');
      expect(
        page.query('[data-testid="badges-grand-slam-status-2027"]')!
          .textContent,
      ).toContain('2 of 12 months won · win March to keep it alive');
      const bar = card.querySelector('[role="progressbar"]')!;
      expect(bar.getAttribute('aria-valuenow')).toBe('2');
      expect(bar.getAttribute('aria-valuemax')).toBe('12');
      expect(
        page.query('[data-testid="badges-grand-slam-month-3"]')!.textContent,
      ).toContain('March: this month');
      expect(
        page
          .query('[data-testid="badges-grand-slam-month-1"]')!
          .getAttribute('data-state'),
      ).toBe('WON');
    });

    it('names the month that put it out of reach', async () => {
      await render({
        ...OVERVIEW,
        grandSlams: [
          slam('OUT_OF_REACH', ['WON', 'MISSED', 'CURRENT', ...rest]),
        ],
      });

      expect(
        page.query('[data-testid="badges-grand-slam-status-2027"]')!
          .textContent,
      ).toContain('Out of reach for 2027: February was missed');
      expect(
        page.query('[data-testid="badges-grand-slam-month-2"]')!.textContent,
      ).toContain('February: missed');
    });

    it('claims a Grand Slam won and reveals it', async () => {
      const won = slam('WON', Array<'WON'>(12).fill('WON'), {
        id: 'y1',
        earnedAt: '2027-12-20T17:00:00Z',
        claimedAt: null,
      });
      await render({ ...OVERVIEW, grandSlams: [won] });

      expect(
        page.query('[data-testid="badges-grand-slam-status-2027"]')!
          .textContent,
      ).toContain('Won on 20 Dec 2027');
      await page.click('[data-testid="badges-grand-slam-2027"] button');
      http.expectOne('/api/badges/me/y1/claim').flush({
        id: 'y1',
        badgeId: 'gs',
        level: 1,
        earnedAt: '2027-12-20T17:00:00Z',
        claimedAt: '2027-12-21T08:00:00Z',
      });
      await page.settle();
      expect(reveal().hasAttribute('open')).toBe(true);
      expect(reveal().textContent).toContain('Grand Slam 2027');
      expect(reveal().textContent).toContain(
        'Every monthly challenge of 2027 won',
      );
      expect(
        page.query('[data-testid="badges-grand-slam-2027"] button'),
      ).toBeNull();
    });
  });

  it('says when badges start, before the launch day', async () => {
    await render(NOT_LAUNCHED_BADGES);

    expect(
      page.query('[data-testid="badges-not-launched"]')!.textContent,
    ).toContain('Badges start on 1 Jan 2027');
    expect(page.query('[data-testid="badges-month"]')).toBeNull();
  });

  it('shows a load error with Try again', async () => {
    signInAs('TRAINEE', { traineeProfileId: 'trainee-1' });
    const fixture = TestBed.createComponent(BadgesComponent);
    page = driver(
      () => fixture.nativeElement as HTMLElement,
      () => fixture.whenStable(),
    );
    await page.settle();
    const failed = apiError('Down', 503);
    http.expectOne('/api/badges/me').flush(failed.body, failed.options);
    await page.settle();
    expect(page.alert()).toContain('Down');

    await page.click('app-empty-state button');
    http.expectOne('/api/badges/me').flush(OVERVIEW);
    await page.settle();
    expect(page.query('[data-testid="badges-month"]')).not.toBeNull();
  });
});
