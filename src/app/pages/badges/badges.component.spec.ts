import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { recordingContext } from '../../../testing/canvas';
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

  it('shows each achievement with its progress to the next level and the earned levels, highest first', async () => {
    await render();

    const card = page.query('[data-testid="badges-achievement-TRAININGS"]')!;
    expect(card.textContent).toContain('The Grind');
    expect(card.textContent).toContain('16 trainings');
    expect(card.textContent).toContain('9 to go for Rubber: 25 trainings');
    expect(
      page.query('[data-testid="badges-next-level-TRAININGS"]')!.textContent,
    ).toContain('Next: Rubber');

    const levels = Array.from(
      card.querySelectorAll('[data-testid^="badges-level-TRAININGS-"]'),
    );
    expect(levels.map((l) => l.getAttribute('data-testid'))).toEqual([
      'badges-level-TRAININGS-2',
      'badges-level-TRAININGS-1',
    ]);
    expect(levels[0].textContent).toContain('Rope');
    expect(levels[0].textContent).toContain('Earned on 2 Dec 2026');
    expect(levels[0].textContent).toContain('35% have it');
  });

  it('shows only the next level of an achievement with no level earned', async () => {
    await render({
      ...OVERVIEW,
      toClaim: 0,
      achievements: [grind(0, [])],
    });

    const card = page.query('[data-testid="badges-achievement-TRAININGS"]')!;
    expect(card.textContent).toContain('1 to go for Chalk: 1 training');
    expect(
      page.query('[data-testid="badges-next-level-TRAININGS"]')!.textContent,
    ).toContain('Next: Chalk');
    expect(card.querySelectorAll('app-badge-art')).toHaveLength(1);
    expect(card.querySelector('ol')).toBeNull();
  });

  it('shows no next level once every level is earned', async () => {
    await render({
      ...OVERVIEW,
      toClaim: 0,
      achievements: [
        grind(30, [
          ['g1', '2026-12-05T10:00:00Z'],
          ['g2', '2026-12-05T10:00:00Z'],
          ['g3', '2026-12-05T10:00:00Z'],
        ]),
      ],
    });

    const card = page.query('[data-testid="badges-achievement-TRAININGS"]')!;
    expect(card.textContent).toContain('Every level earned. Legend.');
    expect(
      page.query('[data-testid="badges-next-level-TRAININGS"]'),
    ).toBeNull();
    expect(
      card.querySelectorAll('[data-testid^="badges-level-TRAININGS-"]'),
    ).toHaveLength(3);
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

  describe('sharing a claimed badge', () => {
    let drawn: string[];
    let downloads: string[];

    beforeEach(() => {
      // jsdom has no canvas: the picture is drawn on a recording context.
      const recording = recordingContext();
      drawn = [];
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
        recording.context,
      );
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
        (callback) => {
          drawn = recording.drawn.map((d) => d.text);
          callback(new Blob(['png'], { type: 'image/png' }));
        },
      );
      vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
      downloads = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
        function (this: HTMLAnchorElement) {
          downloads.push(this.download);
        },
      );
      vi.stubGlobal(
        'URL',
        Object.assign(URL, {
          createObjectURL: () => 'blob:picture',
          revokeObjectURL: () => undefined,
        }),
      );
    });

    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      delete (navigator as unknown as Record<string, unknown>)['share'];
      delete (navigator as unknown as Record<string, unknown>)['canShare'];
    });

    function stubShare(can: boolean) {
      const share = vi.fn((data: ShareData) => {
        void data;
        return Promise.resolve();
      });
      Object.defineProperty(navigator, 'share', {
        value: share,
        configurable: true,
      });
      Object.defineProperty(navigator, 'canShare', {
        value: () => can,
        configurable: true,
      });
      return share;
    }

    async function claimRope() {
      await render();
      await page.click('[data-testid="badges-level-TRAININGS-2"] button');
      http.expectOne('/api/badges/me/g2/claim').flush({
        id: 'g2',
        badgeId: 'grind',
        level: 2,
        earnedAt: '2026-12-02T17:00:00Z',
        claimedAt: '2027-01-20T10:00:00Z',
      });
      await page.settle();
      expect(reveal().hasAttribute('open')).toBe(true);
    }

    const shareButton = () =>
      page.query<HTMLButtonElement>('[data-testid="badge-reveal-picture"]')!;

    it('hands the badge’s picture to the share sheet, for Instagram', async () => {
      const share = stubShare(true);
      await claimRope();
      expect(shareButton().textContent).toContain('Share to Instagram');

      await page.click('[data-testid="badge-reveal-picture"]');
      await vi.waitFor(() => expect(share).toHaveBeenCalled());
      await page.settle();

      const data = share.mock.calls[0][0];
      expect(data.title).toBe('The Grind');
      expect(data.text).toBe('My new badge at The Index: The Grind');
      expect(data.files).toHaveLength(1);
      expect(data.files![0]).toMatchObject({
        name: 'the-index-badge.png',
        type: 'image/png',
      });
      // The picture says what was won, at which level, for what, and how rare it is.
      expect(drawn).toEqual([
        'BADGE UNLOCKED',
        '2',
        'THE GRIND',
        'ROPE',
        '10 trainings',
        'Earned on 2 Dec 2026',
        '35% have it',
        // The public site's host (theindex-web's dev server in specs).
        'localhost:4321',
      ]);
      expect(downloads).toEqual([]);
      expect(shareButton().disabled).toBe(false);
      expect(reveal().querySelector('[role="status"]')).toBeNull();
    });

    it('downloads the picture where the browser can’t share it, and says where it went', async () => {
      stubShare(false);
      await claimRope();

      await page.click('[data-testid="badge-reveal-picture"]');
      await vi.waitFor(() =>
        expect(downloads).toEqual(['the-index-badge.png']),
      );
      await page.settle();
      expect(reveal().querySelector('[role="status"]')!.textContent).toContain(
        'The picture is in your downloads.',
      );
    });

    it('says so when the picture can’t be made, and tries again on the next tap', async () => {
      const share = stubShare(true);
      vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
      await claimRope();

      await page.click('[data-testid="badge-reveal-picture"]');
      await vi.waitFor(() =>
        expect(reveal().querySelector('[role="alert"]')).not.toBeNull(),
      );
      expect(reveal().querySelector('[role="alert"]')!.textContent).toContain(
        'Couldn’t make the picture.',
      );
      expect(share).not.toHaveBeenCalled();

      vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(
        recordingContext().context,
      );
      await page.click('[data-testid="badge-reveal-picture"]');
      await vi.waitFor(() => expect(share).toHaveBeenCalled());
    });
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
