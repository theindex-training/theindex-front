import { mockTraineeHome } from '../support/data';
import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/**
 * J29: badges. A trainee sees on their dashboard that badges wait, opens the Badges page, sees
 * this month's personal target and the year's Grand Slam, and claims everything at once, which
 * reveals the badges one after another.
 */
test.describe('J29 badges', { tag: ['@desktop', '@mobile'] }, () => {
  /** Wednesday 20 Jan 2027, 12:00 in Sofia. */
  const NOW = '2027-01-20T12:00:00+02:00';

  const january = {
    badgeId: 'jan',
    year: 2027,
    month: 1,
    endsAt: '2027-01-31T22:00:00.000Z',
    target: 7,
    goal: 'TRAININGS',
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
  const level = (
    n: number,
    threshold: number,
    material: string,
    earned: string | null,
  ) => ({
    level: n,
    threshold,
    material,
    earned: earned
      ? {
          id: earned,
          earnedAt: '2026-12-0' + n + 'T17:00:00.000Z',
          claimedAt: null,
        }
      : null,
    earnedByPercent: 40 / n,
  });
  const overview = {
    launchDay: '2027-01-01',
    launched: true,
    toClaim: 2,
    month: january,
    months: [january],
    grandSlams: [
      {
        badgeId: 'gs',
        year: 2027,
        name: 'Grand Slam 2027',
        status: 'ON_TRACK',
        won: 0,
        total: 12,
        months: Array.from({ length: 12 }, (_, i) => ({
          month: i + 1,
          state: i === 0 ? 'CURRENT' : 'UPCOMING',
          imageUrl: null,
        })),
        earned: null,
        earnedByPercent: 0,
        imageUrl: null,
      },
    ],
    achievements: [
      {
        badgeId: 'grind',
        name: 'The Grind',
        measure: 'TRAININGS',
        isActive: true,
        value: 16,
        current: null,
        levels: [
          level(1, 1, 'CHALK', 'g1'),
          level(2, 10, 'ROPE', 'g2'),
          level(3, 25, 'RUBBER', null),
        ],
      },
    ],
  };

  test('a trainee claims the badges their history earned', async ({
    page,
    api,
    signInAs,
  }) => {
    await page.clock.setFixedTime(NOW);
    await signInAs('TRAINEE');
    mockTraineeHome(api);
    api.on('GET', '/api/badges/me', { body: overview });
    api.on('POST', '/api/badges/me/claim-all', {
      body: {
        claimed: ['g1', 'g2'].map((id, i) => ({
          id,
          badgeId: 'grind',
          level: i + 1,
          earnedAt: `2026-12-0${i + 1}T17:00:00.000Z`,
          claimedAt: '2027-01-20T10:00:00.000Z',
        })),
      },
    });

    await page.goto('/home');
    const card = page.getByTestId('dashboard-badges');
    await expect(card).toContainText(
      t('badges.dashboard.toClaim', { count: 2 }),
    );
    await card.click();
    await expect(page).toHaveURL(/\/badges$/);

    await expect(page.getByTestId('badges-month')).toContainText(
      t('badges.goals.TRAININGS.target', { count: 7 }),
    );
    await expect(
      page.getByRole('progressbar', {
        name: t('badges.goals.TRAININGS.name'),
      }),
    ).toHaveAttribute(
      'aria-valuetext',
      t('badges.goals.TRAININGS.count', { count: 3, target: 7 }),
    );
    await expect(page.getByTestId('badges-grand-slam-status-2027')).toHaveText(
      t('badges.grandSlam.onTrack', { won: 0, total: 12, month: 'January' }),
    );
    await expect(
      page.getByRole('progressbar', {
        name: t('badges.grandSlam.progressLabel', { year: 2027 }),
      }),
    ).toHaveAttribute('aria-valuenow', '0');

    await page
      .getByTestId('badges-to-claim')
      .getByRole('button', { name: t('badges.toClaim.claimAll') })
      .click();
    await expect
      .poll(() => api.calls('POST', '/api/badges/me/claim-all').length)
      .toBe(1);

    const reveal = page.getByRole('dialog', { name: 'The Grind' });
    await expect(reveal).toBeVisible();
    await expect(reveal).toContainText(
      t('badges.reveal.position', { index: 1, total: 2 }),
    );
    await expect(reveal).toContainText(t('enums.badgeMaterial.CHALK'));
    await reveal.getByRole('button', { name: t('badges.reveal.next') }).click();
    await expect(reveal).toContainText(t('enums.badgeMaterial.ROPE'));
    await reveal.getByRole('button', { name: t('badges.reveal.done') }).click();
    await expect(reveal).toBeHidden();

    await expect(page.getByTestId('badges-to-claim')).toHaveCount(0);
    await expect(page.getByTestId('badges-level-TRAININGS-2')).toBeVisible();
    await expect(page.getByTestId('badges-level-TRAININGS-3')).toHaveCount(0);
    await expect(page.getByTestId('badges-next-level-TRAININGS')).toContainText(
      t('badges.achievements.nextLevel', {
        level: t('enums.badgeMaterial.RUBBER'),
      }),
    );
  });
});
