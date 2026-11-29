import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import en from '../../../../public/i18n/en.json';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { signInAs } from '../../../testing/jwt';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { Plan } from '../../services/plans.service';
import {
  SaleTraining,
  Subscription,
  SubscriptionSalePreview,
} from '../../services/subscriptions.service';
import { TraineeProfile } from '../../services/trainees.service';
import { SubscriptionSellComponent } from './subscription-sell.component';

const copy = en.trainees.sell;

const TRAINEE: TraineeProfile = {
  id: 'tr1',
  name: 'Ivan Petrov',
  nickname: 'Vanko',
  phone: null,
  accountId: null,
  gymSubscriptionId: null,
  isActive: true,
};

const PLANS: Plan[] = [
  {
    id: 'p1',
    type: 'PUNCH',
    title: '10 visits',
    priceCents: 4550,
    credits: 10,
    durationDays: null,
    durationMonths: null,
    isActive: true,
  },
  {
    id: 'p2',
    type: 'TIME',
    title: 'Monthly',
    priceCents: 6000,
    credits: null,
    durationDays: null,
    durationMonths: 1,
    isActive: true,
  },
];

function subscription(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 's1',
    traineeId: 'tr1',
    planId: 'p1',
    type: 'PUNCH',
    status: 'ACTIVE',
    paidCents: 4550,
    startsAt: '2026-10-01',
    endsAt: null,
    initialCredits: 10,
    remainingCredits: 7,
    ...overrides,
  };
}

function training(id: string, trainedAt: string): SaleTraining {
  return {
    id,
    trainedAt,
    trainer: { id: 'trn1', name: 'Petar Petrov' },
    location: { id: 'g1', name: 'Center' },
  };
}

/** The owner's example: a month pass from Nov 6 with trainings on Nov 1, 4 and 7 unpaid. */
const TIME_PREVIEW: SubscriptionSalePreview = {
  plan: { id: 'p2', title: 'Monthly', type: 'TIME' },
  type: 'TIME',
  startsAt: '2026-11-06T00:00:00.000Z',
  endsAt: '2026-12-05T22:00:00.000Z',
  paidCents: 6000,
  initialCredits: null,
  creditsLeftAfter: null,
  covered: [training('nov7', '2026-11-07T16:00:00.000Z')],
  uncovered: [
    { ...training('nov1', '2026-11-01T16:00:00.000Z'), reason: 'BEFORE_START' },
    { ...training('nov4', '2026-11-04T05:00:00.000Z'), reason: 'BEFORE_START' },
  ],
};

/** The owner's other example: a card for 8 with 10 unpaid trainings. */
function punchPreview(): SubscriptionSalePreview {
  const days = Array.from({ length: 10 }, (_, i) =>
    training(`t${i + 1}`, `2026-10-${String(i + 10)}T16:00:00.000Z`),
  );
  return {
    plan: { id: 'p1', title: '10 visits', type: 'PUNCH' },
    type: 'PUNCH',
    startsAt: '2026-11-02T00:00:00.000Z',
    endsAt: null,
    paidCents: 4550,
    initialCredits: 8,
    creditsLeftAfter: 0,
    covered: days.slice(0, 8),
    uncovered: days
      .slice(8)
      .map((t) => ({ ...t, reason: 'NO_CREDITS_LEFT' as const })),
  };
}

@Component({ template: 'Trainee page' })
class TraineePageStub {}

describe('SubscriptionSellComponent', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let page: PageDriver;
  let format: LocaleFormatService;

  beforeEach(async () => {
    // 00:30 on 2 Nov in Sofia is still 1 Nov in UTC. Only Date is faked; timers stay real.
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2026-11-01T22:30:00Z'),
    });
    localStorage.clear();
    signInAs('TRAINER');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: 'trainees/:id/subscriptions/new',
            component: SubscriptionSellComponent,
          },
          { path: 'trainees/:id', component: TraineePageStub },
          { path: '**', children: [] },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    format = TestBed.inject(LocaleFormatService);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  async function open(
    options: {
      plans?: Plan[];
      subscriptions?: Subscription[] | 'error';
    } = {},
  ) {
    await harness.navigateByUrl(
      '/trainees/tr1/subscriptions/new',
      SubscriptionSellComponent,
    );
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    http.expectOne('/api/trainees/tr1').flush(TRAINEE);
    http.expectOne('/api/plans?active=true').flush(options.plans ?? PLANS);
    const subscriptions = http.expectOne('/api/trainees/tr1/subscriptions');
    if (options.subscriptions === 'error') {
      const error = apiError('Subscriptions are unavailable', 503);
      subscriptions.flush(error.body, error.options);
    } else {
      subscriptions.flush(options.subscriptions ?? []);
    }
    await page.settle();
  }

  const value = (selector: string) =>
    page.query<HTMLInputElement | HTMLSelectElement>(selector)!.value;

  const button = (name: string) =>
    page
      .queryAll<HTMLButtonElement>('button')
      .find((b) => b.textContent?.trim() === name);

  function expectPreview() {
    const req = http.expectOne('/api/trainees/tr1/subscriptions/preview');
    expect(req.request.method).toBe('POST');
    return req;
  }

  /** Reviews the form as it is and answers the preview. */
  async function reviewWith(preview: SubscriptionSalePreview) {
    await page.submit('form');
    expectPreview().flush(preview);
    await page.settle();
  }

  /** Each row of a list as "when, trainer · gym, chip". */
  const listTexts = (testId: string) =>
    page.queryAll(`[data-testid="${testId}"] li`).map((li) =>
      Array.from(li.querySelectorAll('.record__title, .record__meta, app-chip'))
        .map((part) => part.textContent?.trim())
        .join(' '),
    );

  describe('choosing', () => {
    it('loads the trainee, the active plans and their subscriptions, with a way back to the trainee', async () => {
      await open();

      expect(page.text()).toContain(copy.title);
      expect(page.text()).toContain('Ivan Petrov');
      expect(
        page
          .queryAll('#sell-plan option')
          .map((option) => option.textContent?.trim()),
      ).toEqual([
        `10 visits · ${en.enums.planType.PUNCH} · ${format.money(4550)}`,
        `Monthly · ${en.enums.planType.TIME} · ${format.money(6000)}`,
      ]);
      const back = page.query<HTMLAnchorElement>('a[href="/trainees/tr1"]')!;
      expect(back.textContent).toContain('Back to Ivan Petrov');
    });

    it('preselects the first plan for a trainee without subscriptions and prefills its price in euros', async () => {
      await open();

      expect(value('#sell-plan')).toBe('p1');
      expect(value('#sell-paid')).toBe('45.5');
    });

    it("preselects the plan of the trainee's latest active subscription, with its price", async () => {
      await open({
        subscriptions: [
          subscription({
            id: 's3',
            planId: 'p1',
            status: 'EXHAUSTED',
            startsAt: '2026-10-20',
          }),
          subscription({
            id: 's2',
            planId: 'p2',
            type: 'TIME',
            startsAt: '2026-10-05',
          }),
          subscription({ id: 's1', planId: 'p1', startsAt: '2026-09-01' }),
        ],
      });

      expect(value('#sell-plan')).toBe('p2');
      expect(value('#sell-paid')).toBe('60');
    });

    it('preselects the plan of the latest subscription when none is active', async () => {
      await open({
        subscriptions: [
          subscription({
            id: 's2',
            planId: 'p2',
            type: 'TIME',
            status: 'EXPIRED',
            startsAt: '2026-10-05',
          }),
          subscription({
            id: 's1',
            planId: 'p1',
            status: 'EXHAUSTED',
            startsAt: '2026-09-01',
          }),
        ],
      });

      expect(value('#sell-plan')).toBe('p2');
    });

    it('falls back to the first plan when the latest subscription is on a plan no longer offered', async () => {
      await open({
        subscriptions: [subscription({ planId: 'retired-plan-id' })],
      });

      expect(value('#sell-plan')).toBe('p1');
    });

    it("still opens when the trainee's subscriptions can't be loaded, on the first plan", async () => {
      await open({ subscriptions: 'error' });

      expect(value('#sell-plan')).toBe('p1');
      expect(page.alert()).toBeUndefined();
    });

    it("shows the error when the trainee can't be loaded", async () => {
      await harness.navigateByUrl(
        '/trainees/tr1/subscriptions/new',
        SubscriptionSellComponent,
      );
      page = driver(
        () => harness.routeNativeElement!,
        () => harness.fixture.whenStable(),
      );
      http.expectOne('/api/plans?active=true').flush(PLANS);
      http.expectOne('/api/trainees/tr1/subscriptions').flush([]);
      const error = apiError('Trainee not found', 404);
      http.expectOne('/api/trainees/tr1').flush(error.body, error.options);
      await page.settle();

      expect(page.alert()).toBe('Trainee not found');
      expect(page.query('form')).toBeNull();
    });

    it('refills the price when another plan is picked, overwriting a typed amount', async () => {
      await open();
      await page.type('#sell-paid', '30');
      await page.select('#sell-plan', 'p2');

      expect(value('#sell-paid')).toBe('60');
    });

    it("defaults the start date to today's local date", async () => {
      await open();

      expect(value('#sell-starts-at')).toBe('2026-11-02');
    });

    it.each([
      ['empty', ''],
      ['negative', '-1'],
      ['more than two decimals', '45.555'],
    ])('rejects an %s paid amount and asks for nothing', async (_, paid) => {
      await open();
      await page.type('#sell-paid', paid);
      await page.submit('form');

      http.expectNone((req) => req.method === 'POST');
      expect(page.text()).toContain(copy.paidError);
    });

    it('reviews the plan, the start date and the paid amount in cents, saving nothing', async () => {
      await open();
      await page.select('#sell-plan', 'p2');
      await page.type('#sell-starts-at', '2026-11-06');
      await page.type('#sell-paid', '19.99');
      await page.submit('form');

      expect(page.text()).toContain(copy.reviewing);
      const req = expectPreview();
      expect(req.request.body).toEqual({
        planId: 'p2',
        startsAt: '2026-11-06',
        paidCents: 1999,
      });
      req.flush(TIME_PREVIEW);
      await page.settle();
      http.expectNone(
        (r) =>
          r.url === '/api/trainees/tr1/subscriptions' && r.method === 'POST',
      );
    });

    it('reviews a free subscription (paid 0)', async () => {
      await open();
      await page.type('#sell-paid', '0');
      await page.submit('form');

      expect(expectPreview().request.body.paidCents).toBe(0);
    });

    it('shows a failed review on the form and gives the button back', async () => {
      await open();
      await page.submit('form');
      const error = apiError('Plan not found or inactive', 400);
      expectPreview().flush(error.body, error.options);
      await page.settle();

      expect(page.alert()).toBe('Plan not found or inactive');
      expect(page.query('#sell-plan')).not.toBeNull();
      expect(button(copy.review)?.disabled).toBe(false);
    });
  });

  describe('reviewing', () => {
    it('a time pass from Nov 6: Nov 7 is paid, Nov 1 and Nov 4 stay unpaid with a warning', async () => {
      await open();
      await reviewWith(TIME_PREVIEW);

      const terms = page.query('[data-testid="sale-terms"]')!.textContent;
      expect(terms).toContain(`Monthly · ${en.enums.planType.TIME}`);
      expect(terms).toContain(format.date('2026-11-06T00:00:00.000Z'));
      // The pass's last day: Dec 5 (its end, Dec 6 00:00 Sofia, is exclusive).
      expect(terms).toContain(format.date('2026-12-05T12:00:00.000Z'));
      expect(terms).toContain(format.money(6000));

      expect(listTexts('sale-covered')).toEqual([
        `${format.dateTime('2026-11-07T16:00:00.000Z')} Petar Petrov · Center ${copy.coveredChip}`,
      ]);
      expect(page.text()).toContain(
        '1 unpaid training is marked as paid when you confirm.',
      );
      expect(listTexts('sale-uncovered')).toEqual([
        `${format.dateTime('2026-11-01T16:00:00.000Z')} Petar Petrov · Center ${en.enums.saleUncoveredReason.BEFORE_START}`,
        `${format.dateTime('2026-11-04T05:00:00.000Z')} Petar Petrov · Center ${en.enums.saleUncoveredReason.BEFORE_START}`,
      ]);
      const warning = page.query(
        '[data-testid="sale-uncovered"] .notice--warning',
      )!;
      expect(warning.textContent).toContain(
        '2 trainings stay unpaid after this sale.',
      );
      expect(page.query('[data-testid="sale-credits-left"]')).toBeNull();
      expect(page.query('form')).toBeNull();
    });

    it('a card for 8 with 10 unpaid: 8 paid, 2 stay unpaid, none left on the card', async () => {
      await open();
      await reviewWith(punchPreview());

      const terms = page.query('[data-testid="sale-terms"]')!.textContent;
      expect(terms).toContain(copy.credits);
      expect(terms).toContain('8');
      expect(terms).not.toContain(copy.lastDay);
      expect(listTexts('sale-covered')).toHaveLength(8);
      expect(listTexts('sale-uncovered')).toEqual(
        ['t9', 't10'].map(
          (_, i) =>
            `${format.dateTime(`2026-10-${18 + i}T16:00:00.000Z`)} Petar Petrov · Center ${en.enums.saleUncoveredReason.NO_CREDITS_LEFT}`,
        ),
      );
      expect(
        page.query('[data-testid="sale-credits-left"]')?.textContent?.trim(),
      ).toBe('No trainings left on the card after this sale.');
    });

    it('says so when the trainee has no unpaid trainings', async () => {
      await open();
      await reviewWith({
        ...punchPreview(),
        initialCredits: 10,
        creditsLeftAfter: 10,
        covered: [],
        uncovered: [],
      });

      expect(
        page.query('[data-testid="sale-no-unpaid"]')?.textContent?.trim(),
      ).toBe(copy.noUnpaid);
      expect(page.query('[data-testid="sale-covered"]')).toBeNull();
      expect(page.query('[data-testid="sale-uncovered"]')).toBeNull();
      expect(
        page.query('[data-testid="sale-credits-left"]')?.textContent?.trim(),
      ).toBe('10 trainings left on the card after this sale.');
    });

    it('goes back to the form with the choice kept, and reviews again when asked', async () => {
      await open();
      await page.select('#sell-plan', 'p2');
      await page.type('#sell-paid', '40.5');
      await reviewWith(TIME_PREVIEW);

      button(copy.backToChoice)!.click();
      await page.settle();

      expect(value('#sell-plan')).toBe('p2');
      expect(value('#sell-paid')).toBe('40.5');
      await page.submit('form');
      expect(expectPreview().request.body).toEqual({
        planId: 'p2',
        startsAt: '2026-11-02',
        paidCents: 4050,
      });
    });

    it('confirms exactly what was reviewed, then returns to the trainee', async () => {
      await open();
      await page.select('#sell-plan', 'p2');
      await page.type('#sell-starts-at', '2026-11-06');
      await reviewWith(TIME_PREVIEW);
      // A change after the review can't reach the sale: the form is gone.
      expect(page.query('#sell-plan')).toBeNull();

      button(copy.confirm)!.click();
      await page.settle();
      expect(page.text()).toContain(copy.saving);
      // A second click while selling sends nothing more.
      button(copy.saving)!.click();

      const sale = http.expectOne(
        (r) =>
          r.method === 'POST' && r.url === '/api/trainees/tr1/subscriptions',
      );
      expect(sale.request.body).toEqual({
        planId: 'p2',
        startsAt: '2026-11-06',
        paidCents: 6000,
      });
      sale.flush(subscription({ id: 's9', planId: 'p2', type: 'TIME' }));
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/trainees/tr1');
      expect(harness.routeNativeElement!.textContent).toContain('Trainee page');
    });

    it('shows a failed sale, stays on the review and gives the button back', async () => {
      await open();
      await reviewWith(TIME_PREVIEW);

      button(copy.confirm)!.click();
      await page.settle();
      const error = apiError('Trainee not found or inactive', 400);
      http
        .expectOne(
          (r) =>
            r.method === 'POST' && r.url === '/api/trainees/tr1/subscriptions',
        )
        .flush(error.body, error.options);
      await page.settle();

      expect(page.alert()).toBe('Trainee not found or inactive');
      expect(page.query('[data-testid="sale-terms"]')).not.toBeNull();
      expect(button(copy.confirm)?.disabled).toBe(false);
      expect(TestBed.inject(Router).url).toBe(
        '/trainees/tr1/subscriptions/new',
      );
    });
  });
});
