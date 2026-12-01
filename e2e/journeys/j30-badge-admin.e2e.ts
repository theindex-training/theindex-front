import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/**
 * J30: an admin prepares February's challenge: from Manage → Badges, the Months tab, the month's
 * page; uploads its artwork, raises the highest target (the preview follows), then switches the
 * month to Book ahead and saves; and renames the year's Grand Slam.
 */
test.describe('J30 badge admin', { tag: ['@desktop', '@mobile'] }, () => {
  /** Friday 15 Jan 2027, 12:00 in Sofia. */
  const NOW = '2027-01-15T12:00:00+02:00';

  const february = {
    id: 'feb',
    year: 2027,
    month: 2,
    goal: 'TRAININGS',
    targetFloor: 4,
    targetStep: 2,
    targetCeiling: 10,
    targetPercent: 80,
    weeklyTrainings: 2,
    weeksOff: 1,
    weeks: 4,
    isActive: true,
    imageUrl: null as string | null,
    started: false,
    targets: 0,
    earnedCount: 0,
  };
  const catalogue = {
    achievements: [
      {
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
            earnedCount: 3,
          },
        ],
      },
    ],
    months: [february],
    years: [
      {
        id: 'y2027',
        year: 2027,
        name: 'Grand Slam 2027',
        isActive: true,
        imageUrl: null,
        months: 12,
        earnedCount: 0,
      },
    ],
  };
  // A 1×1 transparent PNG.
  const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  );

  test('an admin uploads a month’s artwork and changes its rule', async ({
    page,
    api,
    signInAs,
  }) => {
    await page.clock.setFixedTime(NOW);
    await signInAs('ADMIN');
    api.on('GET', '/api/badges', { body: catalogue });
    api.on('PUT', '/api/badges/feb/image', {
      body: { ...february, imageUrl: 'https://media.example.test/feb.webp' },
    });
    api.on('PATCH', '/api/badges/months/feb', {
      body: { ...february, targetCeiling: 12 },
    });
    await page.route('https://media.example.test/**', (route) =>
      route.fulfill({ contentType: 'image/png', body: PNG }),
    );

    await page.goto('/badges/catalogue');
    await page
      .getByRole('group', { name: t('badges.admin.tabs.label') })
      .getByText(t('badges.admin.tabs.months'))
      .click();
    await expect(page).toHaveURL(/tab=months/);
    await page.getByRole('link', { name: 'February 2027' }).click();
    await expect(page).toHaveURL(/\/badges\/catalogue\/months\/feb$/);

    const chooser = page.waitForEvent('filechooser');
    await page
      .getByRole('button', {
        name: t('badges.admin.image.uploadFor', { name: 'February 2027' }),
      })
      .click();
    await (
      await chooser
    ).setFiles({
      name: 'badge-2027-02.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await expect
      .poll(() => api.calls('PUT', '/api/badges/feb/image').length)
      .toBe(1);
    await expect(
      page.getByRole('button', {
        name: t('badges.admin.image.replaceFor', { name: 'February 2027' }),
      }),
    ).toBeVisible();

    const preview = page.getByTestId('month-preview');
    await expect(preview.getByRole('row').nth(4)).toContainText('10');
    await page.getByLabel(t('badges.admin.fields.targetCeiling')).fill('12');
    await expect(preview.getByRole('row').nth(4)).toContainText('12');

    // February asks to book ahead instead: its own fields, no preview.
    await page
      .getByLabel(t('badges.admin.fields.goal'))
      .selectOption({ label: t('badges.goals.BOOKED_SHARE.name') });
    await expect(preview).toHaveCount(0);
    await page.getByLabel(t('badges.admin.fields.targetPercent')).fill('75');
    await expect(page.getByTestId('month-goal-target')).toHaveText(
      t('badges.admin.shareTarget', { percent: 75, count: 4 }),
    );
    await page.getByRole('button', { name: t('badges.admin.save') }).click();

    await expect
      .poll(() => api.last('PATCH', '/api/badges/months/feb')?.body)
      .toEqual({
        goal: 'BOOKED_SHARE',
        targetPercent: 75,
        targetFloor: 4,
        isActive: true,
      });
    await expect(page).toHaveURL(/\/badges\/catalogue\?tab=months$/);
  });

  test('an admin renames the year’s Grand Slam', async ({
    page,
    api,
    signInAs,
  }) => {
    await page.clock.setFixedTime(NOW);
    await signInAs('ADMIN');
    api.on('GET', '/api/badges', { body: catalogue });
    api.on('PATCH', '/api/badges/years/y2027', {
      body: { ...catalogue.years[0], name: 'Perfect Year 2027' },
    });

    await page.goto('/badges/catalogue?tab=months');
    await page.getByRole('link', { name: 'Grand Slam 2027' }).click();
    await expect(page).toHaveURL(/\/badges\/catalogue\/years\/y2027$/);
    await page
      .getByLabel(t('badges.admin.years.name'), { exact: true })
      .fill('Perfect Year 2027');
    await page.getByRole('button', { name: t('badges.admin.save') }).click();

    await expect
      .poll(() => api.last('PATCH', '/api/badges/years/y2027')?.body)
      .toEqual({ name: 'Perfect Year 2027', isActive: true });
    await expect(page).toHaveURL(/\/badges\/catalogue\?tab=months$/);
  });
});
