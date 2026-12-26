import { gym, mockStaffHome, plan, trainee } from '../support/data';
import { answerConfirmation } from '../support/confirm';
import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/** TEST_PLAN.md J5: a new trainee gets a profile, a subscription and an app account. */
test(
  'J5 new trainee: profile, subscription, app account',
  { tag: '@desktop' },
  async ({ page, api, signInAs }) => {
    await page.clock.setFixedTime(new Date('2026-11-02T10:00:00+02:00'));
    await signInAs('ADMIN');
    mockStaffHome(api);

    // State the fake API keeps across the flow.
    const existing = [
      trainee('t-georgi', 'Georgi Ivanov', 'Gosho'),
      trainee('t-maria', 'Maria Koleva'),
    ];
    let created: ReturnType<typeof trainee> | null = null;
    let subscriptions: object[] = [];
    api.on('GET', '/api/gym-subscriptions', {
      body: [{ id: 'gs1', name: 'Multisport', isActive: true }],
    });
    api.on('GET', '/api/gym-locations', {
      body: [gym('g1', 'Center'), gym('g2', 'North')],
    });
    api.on('GET', '/api/trainees', () => ({
      body: created ? [...existing, created] : existing,
    }));
    api.on('POST', '/api/trainees', (request) => {
      created = trainee('t-new', 'Ivan Petrov', null, {
        gymSubscriptionId: 'gs1',
      });
      return { status: 201, body: { ...created, ...(request.body as object) } };
    });
    api.on('GET', '/api/trainees/t-new', () => ({ body: created }));
    api.on('GET', '/api/trainees/t-new/subscriptions', () => ({
      body: subscriptions,
    }));
    api.on('GET', '/api/attendance/trainees/t-new', { body: [] });
    api.on('GET', '/api/plans', {
      body: [
        plan('p1', '10 visits'),
        plan('p2', 'Monthly', {
          type: 'TIME',
          priceCents: 6000,
          credits: null,
          durationDays: 30,
          durationMonths: null,
        }),
      ],
    });
    // Two trainings before the pass starts stay unpaid; the one on its first day is paid.
    const saleTraining = (id: string, trainedAt: string) => ({
      id,
      trainedAt,
      trainer: { id: 'trn1', name: 'Petar Petrov' },
      location: { id: 'g1', name: 'Center' },
    });
    api.on('POST', '/api/trainees/t-new/subscriptions/preview', (request) => ({
      body: {
        plan: { id: 'p2', title: 'Monthly', type: 'TIME' },
        type: 'TIME',
        startsAt: '2026-11-02T00:00:00.000Z',
        endsAt: '2026-12-02T00:00:00.000Z',
        paidCents: (request.body as { paidCents: number }).paidCents,
        initialCredits: null,
        creditsLeftAfter: null,
        covered: [saleTraining('a3', '2026-11-02T06:00:00.000Z')],
        uncovered: [
          {
            ...saleTraining('a1', '2026-10-27T16:00:00.000Z'),
            reason: 'BEFORE_START',
          },
          {
            ...saleTraining('a2', '2026-10-30T16:00:00.000Z'),
            reason: 'BEFORE_START',
          },
        ],
      },
    }));
    api.on('POST', '/api/trainees/t-new/subscriptions', (request) => {
      subscriptions = [
        {
          id: 's-new',
          traineeId: 't-new',
          planId: 'p2',
          type: 'TIME',
          status: 'ACTIVE',
          paidCents: (request.body as { paidCents: number }).paidCents,
          startsAt: '2026-11-02',
          endsAt: '2026-12-02',
          initialCredits: null,
          remainingCredits: null,
        },
      ];
      return { status: 201, body: subscriptions[0] };
    });
    api.on('DELETE', '/api/subscriptions/s-new', () => {
      subscriptions = [];
      return { body: { deleted: true } };
    });
    api.on('POST', '/api/accounts/trainee/t-new', (request) => {
      created = { ...created!, accountId: 'acc-new' };
      return {
        status: 201,
        body: { id: 'acc-new', ...(request.body as object) },
      };
    });
    api.on('GET', '/api/accounts/acc-new', {
      body: {
        id: 'acc-new',
        email: 'ivan@gym.test',
        role: 'TRAINEE',
        status: 'ACTIVE',
      },
    });

    // 1. The list, then a new trainee.
    await page.goto('/trainees');
    await expect(page.getByTestId('list-count')).toHaveText(
      t('trainees.list.count', { shown: 2, total: 2 }),
    );
    expect(api.last('GET', '/api/trainees')?.query).toEqual({
      active: 'true',
    });
    expect(
      api
        .calls('GET', '/api/gym-subscriptions')
        .map((request) => request.query),
    ).toContainEqual({ includeInactive: 'true' });

    await page.getByRole('link', { name: t('trainees.list.new') }).click();
    await expect(page).toHaveURL(/\/trainees\/new$/);
    await page
      .getByRole('button', { name: t('trainees.create.submit') })
      .click();
    await expect(page.getByText(t('trainees.fields.nameError'))).toBeVisible();
    expect(api.calls('POST', '/api/trainees')).toHaveLength(0);

    await page
      .getByRole('textbox', { name: t('trainees.fields.name'), exact: true })
      .fill('  Ivan Petrov ');
    await page
      .getByLabel(t('trainees.fields.gymSubscription'))
      .selectOption({ label: 'Multisport' });
    await page
      .getByLabel(t('trainees.fields.preferredGym'))
      .selectOption({ label: 'North' });
    await page
      .getByRole('button', { name: t('trainees.create.submit') })
      .click();

    await expect(page).toHaveURL(/\/trainees$/);
    expect(api.last('POST', '/api/trainees')?.body).toEqual({
      name: 'Ivan Petrov',
      nickname: null,
      phone: null,
      gymSubscriptionId: 'gs1',
      preferredGymId: 'g2',
    });

    // 2. Find them and open the profile.
    await page
      .getByRole('searchbox', { name: t('trainees.list.searchLabel') })
      .fill('petrov');
    await expect(page.getByTestId('list-count')).toHaveText(
      t('trainees.list.count', { shown: 1, total: 3 }),
    );
    await page.getByRole('link', { name: 'Ivan Petrov' }).click();
    await expect(page).toHaveURL(/\/trainees\/t-new$/);
    await expect
      .poll(() => api.last('GET', '/api/plans')?.query)
      .toEqual({ active: 'true' });

    // 3. Sell a subscription on its own page: the price follows the plan until it is changed.
    await page.getByTestId('trainee-sell-subscription').click();
    await expect(page).toHaveURL(/\/trainees\/t-new\/subscriptions\/new$/);
    const planSelect = page.getByLabel(t('trainees.sell.plan'), {
      exact: true,
    });
    const paid = page.getByLabel(t('trainees.sell.paid'));
    await expect(planSelect).toHaveValue('p1');
    await expect(paid).toHaveValue('45.5');
    await planSelect.selectOption('p2');
    await expect(paid).toHaveValue('60');
    await expect(page.getByLabel(t('trainees.sell.startsAt'))).toHaveValue(
      '2026-11-02',
    );
    await paid.fill('40.5');
    await page.getByRole('button', { name: t('trainees.sell.review') }).click();

    // 4. The review shows what the pass pays and what stays unpaid; nothing is sold yet.
    const covered = page.getByRole('list', {
      name: t('trainees.sell.coveredTitle'),
    });
    const uncovered = page.getByRole('list', {
      name: t('trainees.sell.uncoveredTitle'),
    });
    await expect(covered.getByRole('listitem')).toHaveCount(1);
    await expect(uncovered.getByRole('listitem')).toHaveCount(2);
    await expect(
      uncovered.getByText(t('enums.saleUncoveredReason.BEFORE_START')),
    ).toHaveCount(2);
    await expect(
      page.getByText(t('trainees.sell.uncoveredNotice', { count: 2 })),
    ).toBeVisible();
    const reviewed = {
      planId: 'p2',
      startsAt: '2026-11-02',
      paidCents: 4050,
    };
    expect(
      api.last('POST', '/api/trainees/t-new/subscriptions/preview')?.body,
    ).toEqual(reviewed);
    expect(api.calls('POST', '/api/trainees/t-new/subscriptions')).toHaveLength(
      0,
    );

    await page
      .getByRole('button', { name: t('trainees.sell.confirm') })
      .click();
    await expect(page).toHaveURL(/\/trainees\/t-new$/);
    await expect(
      page.getByRole('button', {
        name: t('subscriptions.deleteLabel', { plan: 'Monthly' }),
      }),
    ).toBeVisible();
    expect(api.last('POST', '/api/trainees/t-new/subscriptions')?.body).toEqual(
      reviewed,
    );

    // 5. Delete it again.
    await page
      .getByRole('button', {
        name: t('subscriptions.deleteLabel', { plan: 'Monthly' }),
      })
      .click();
    expect((await answerConfirmation(page)).message).toContain('Monthly');
    await expect(
      page.getByText(t('trainees.details.noActiveSubscriptions')),
    ).toBeVisible();
    expect(api.calls('DELETE', '/api/subscriptions/s-new')).toHaveLength(1);

    // 6. Give them an app account.
    await page
      .getByRole('link', { name: t('trainees.details.createAccount') })
      .click();
    await expect(page).toHaveURL(/\/trainees\/t-new\/account$/);
    const email = page.getByLabel(t('accounts.email'), { exact: true });
    const password = page.getByLabel(t('accounts.password'), { exact: true });
    const confirm = page.getByLabel(t('accounts.confirmPassword'), {
      exact: true,
    });

    await email.fill('ivan@gym.test');
    await password.fill('short');
    await confirm.fill('short');
    await page.getByRole('button', { name: t('accounts.create') }).click();
    await expect(page.getByText(t('accounts.passwordLength'))).toBeVisible();

    await password.fill('long-enough-1');
    await confirm.fill('long-enough-2');
    await page.getByRole('button', { name: t('accounts.create') }).click();
    await expect(page.getByText(t('accounts.passwordsMismatch'))).toBeVisible();
    expect(api.calls('POST', '/api/accounts/trainee/t-new')).toHaveLength(0);

    await confirm.fill('long-enough-1');
    await page.getByRole('button', { name: t('accounts.create') }).click();

    await expect(page).toHaveURL(/\/trainees\/t-new$/);
    expect(api.last('POST', '/api/accounts/trainee/t-new')?.body).toEqual({
      email: 'ivan@gym.test',
      role: 'TRAINEE',
      status: 'ACTIVE',
      password: 'long-enough-1',
      confirmPassword: 'long-enough-1',
    });
    await expect(page.getByText('ivan@gym.test')).toBeVisible();
    await expect(
      page.getByRole('link', { name: t('trainees.details.manageAccount') }),
    ).toBeVisible();
  },
);
