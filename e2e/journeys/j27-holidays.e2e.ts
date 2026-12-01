import { readFileSync } from 'node:fs';
import { Page } from '@playwright/test';
import { ApiMock } from '../support/api-mock';
import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/**
 * J27: the holidays. From Dec 1 it snows (unless the person switches the effects off), everyone's
 * dashboard has an Advent calendar with a door a day, and a booking gets a small celebration.
 * What the holidays keep in the browser is deleted after Jan 10 without anyone doing anything, and
 * `?holidayDate=` previews a day without storing anything.
 */
test.describe('J27 holidays', () => {
  /** Saturday 5 Dec 2026, 10:00 in Sofia. */
  const DEC_5 = '2026-12-05T10:00:00+02:00';
  const TODAY = '2026-12-05';

  /** What a trainee's dashboard loads: no subscription, one training to book on `day` (today). */
  function traineeHome(api: ApiMock, day = TODAY): void {
    api.on('GET', '/api/attendance/trainees/trainee-1', { body: [] });
    api.on('GET', '/api/trainees/trainee-1/subscriptions', { body: [] });
    api.on('GET', '/api/plans', { body: [] });
    api.on('GET', '/api/bookings/gyms', {
      body: [{ id: 'gym-c', name: 'Center', preferred: true }],
    });
    const evening = {
      id: 's-evening',
      date: day,
      weekday: 6,
      trainingTime: { startTime: '18:00:00', endTime: '19:00:00' },
      trainer: { name: 'Velcho Sokolov', nickname: null },
      workout: null,
      workoutReleasesAt: `${day}T00:00:00.000Z`,
      startsAt: `${day}T16:00:00.000Z`,
      bookedCount: 4,
      bookedByMe: false,
      bookingClosesAt: `${day}T15:30:00.000Z`,
      cancelUntil: `${day}T15:00:00.000Z`,
      canBook: true,
      canCancel: false,
      gym: { id: 'gym-c', name: 'Center' },
    };
    api.on('GET', '/api/bookings/trainings', (request) => ({
      body: {
        from: request.query['from'],
        to: request.query['to'],
        slots: [evening],
      },
    }));
    const booked = {
      ...evening,
      bookedCount: 5,
      bookedByMe: true,
      canBook: false,
      canCancel: true,
    };
    api.on('POST', '/api/bookings', { body: booked });
    api.on('GET', '/api/bookings/trainings/s-evening', {
      body: {
        ...booked,
        endsAt: `${day}T17:00:00.000Z`,
        calendarToken: null,
        gym: { id: 'gym-c', name: 'Center', address: null },
      },
    });
  }

  const advent = (page: Page) => page.getByTestId('advent-calendar');
  const door = (page: Page, day: number) =>
    advent(page).getByTestId(`advent-door-${day}`);
  const stored = (page: Page) =>
    page.evaluate(() => localStorage.getItem('holidays'));

  test(
    'a trainee opens today’s Advent door, and it stays open',
    { tag: ['@desktop', '@mobile'] },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime(DEC_5);
      await signInAs('TRAINEE');
      traineeHome(api);
      await page.goto('/home');

      await expect(page.getByTestId('holiday-snow')).toBeAttached();
      await expect(advent(page).getByTestId('advent-count')).toHaveText(
        t('holidays.advent.count', { opened: 0, available: 5 }),
      );
      await expect(door(page, 6)).toHaveAccessibleName(
        t('holidays.advent.locked', { day: '6 December' }),
      );

      const today = door(page, 5);
      await expect(today).toHaveAccessibleName(
        t('holidays.advent.doorToday', { day: '5 December' }),
      );
      await today.click();
      const dialog = page.getByRole('dialog', { name: /5 December/ });
      await expect(dialog.getByTestId('advent-door-text')).toHaveText(
        t('holidays.advent.doors.d5'),
      );
      await dialog.getByRole('button', { name: t('common.close') }).click();
      await expect(dialog).toBeHidden();

      await page.reload();
      await expect(door(page, 5)).toHaveAccessibleName(
        t('holidays.advent.doorOpened', { day: '5 December' }),
      );
      await expect(advent(page).getByTestId('advent-count')).toHaveText(
        t('holidays.advent.count', { opened: 1, available: 5 }),
      );
    },
  );

  test(
    'booking a training in December is celebrated',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime(DEC_5);
      await signInAs('TRAINEE');
      traineeHome(api);
      await page.goto('/home');

      await page
        .getByRole('button', { name: /^Book / })
        .filter({ visible: true })
        .first()
        .click();
      await expect(page).toHaveURL(/\/schedule\/s-evening\/booked$/);
      await expect(page.getByTestId('holiday-celebration')).toHaveText(
        t('holidays.celebrate.bookDecember'),
      );
    },
  );

  test(
    'the holiday effects can be switched off, and stay off',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime(DEC_5);
      await signInAs('TRAINEE');
      traineeHome(api);
      await page.goto('/home');

      const effects = page.getByRole('switch', {
        name: t('holidays.effects'),
      });
      await expect(effects).toBeChecked();
      await expect(page.getByTestId('holiday-snow')).toBeAttached();
      await effects.uncheck();
      await expect(page.getByTestId('holiday-snow')).toHaveCount(0);

      await page.reload();
      await expect(effects).not.toBeChecked();
      await expect(page.getByTestId('holiday-snow')).toHaveCount(0);
      // The Advent calendar isn't an effect: it stays.
      await expect(advent(page)).toBeVisible();
    },
  );

  test(
    'on a phone the switch is in the Account sheet',
    { tag: '@mobile' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime(DEC_5);
      await signInAs('TRAINEE');
      traineeHome(api);
      await page.goto('/home');

      await page
        .getByRole('navigation', { name: t('nav.mainLabel') })
        .getByRole('button', { name: t('nav.account') })
        .click();
      const sheet = page.getByRole('dialog', { name: t('nav.account') });
      const effects = sheet.getByRole('switch', {
        name: t('holidays.effects'),
      });
      await effects.uncheck();
      await expect(page.getByTestId('holiday-snow')).toHaveCount(0);
    },
  );

  test(
    'staff get the Advent calendar at the top, with the countdown and the tree',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime(DEC_5);
      await signInAs('TRAINER');
      await page.goto('/home');
      await expect
        .poll(() => api.calls('GET', '/api/schedules/slots').length)
        .toBe(1);
      await expect(advent(page)).toBeVisible();
      // Above the trainings: it is the holidays.
      const calendarTop = (await advent(page).boundingBox())!.y;
      const trainingsTop = (await page
        .getByRole('heading', { name: t('dashboard.trainings.title') })
        .boundingBox())!.y;
      expect(calendarTop).toBeLessThan(trainingsTop);

      await expect(advent(page).getByTestId('advent-countdown')).toHaveText(
        t('holidays.advent.countdown.days', { count: 20 }),
      );
      const tree = advent(page).getByTestId('advent-tree');
      await expect(tree.locator('[data-day]')).toHaveCount(0);
      await door(page, 5).click();
      await page.getByRole('button', { name: t('common.close') }).click();
      // The opened door hangs an ornament on the tree.
      await expect(tree.locator('[data-day="5"]')).toHaveCount(1);
    },
  );

  test(
    'a snowdrift lies on the phone’s tab bar while it snows',
    { tag: '@mobile' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime(DEC_5);
      await signInAs('TRAINEE');
      traineeHome(api);
      await page.goto('/home');
      await expect(
        page
          .getByRole('navigation', { name: t('nav.mainLabel') })
          .getByTestId('holiday-snowdrift'),
      ).toBeVisible();
    },
  );

  test(
    'nothing shows in November, and the holidays’ storage is gone after Jan 10',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime('2027-01-11T09:00:00+02:00');
      await page.addInitScript(() => {
        if (!sessionStorage.getItem('e2e-seeded-holidays')) {
          localStorage.setItem(
            'holidays',
            JSON.stringify({ season: 2026, effects: false, doors: [1, 2] }),
          );
          sessionStorage.setItem('e2e-seeded-holidays', '1');
        }
      });
      await signInAs('TRAINEE');
      traineeHome(api);
      await page.goto('/home');

      await expect(
        page.getByRole('heading', { name: t('traineeDashboard.title') }),
      ).toBeVisible();
      await expect(advent(page)).toHaveCount(0);
      await expect(page.getByTestId('holiday-snow')).toHaveCount(0);
      await expect(
        page.getByRole('switch', { name: t('holidays.effects') }),
      ).toHaveCount(0);
      await expect.poll(() => stored(page)).toBeNull();
    },
  );

  test(
    '?holidayDate= previews a day and stores nothing',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime('2026-11-25T10:00:00+02:00');
      await signInAs('TRAINEE');
      traineeHome(api);
      await page.goto('/home?holidayDate=2026-12-24');

      await expect(advent(page).getByTestId('advent-count')).toHaveText(
        t('holidays.advent.count', { opened: 0, available: 24 }),
      );
      await door(page, 24).click();
      await expect(
        page
          .getByRole('dialog', { name: /24 December/ })
          .getByTestId('advent-door-text'),
      ).toHaveText(t('holidays.advent.doors.d24'));
      expect(await stored(page)).toBeNull();
    },
  );

  test(
    'over Christmas the logo wears a hat and a gift hides on the dashboard',
    { tag: ['@desktop', '@mobile'] },
    async ({ page, api, signInAs }) => {
      // Dec 20: the first gift is on everyone's dashboard.
      await page.clock.setFixedTime('2026-12-20T10:00:00+02:00');
      await signInAs('TRAINEE');
      traineeHome(api);
      await page.goto('/home');

      await expect(
        page.getByTestId('brand-santa-hat').filter({ visible: true }),
      ).toHaveCount(1);
      await expect(
        page.getByTestId('holiday-lights').filter({ visible: true }),
      ).toHaveCount(1);
      await expect(advent(page).getByTestId('advent-gift-hint')).toHaveText(
        t('holidays.advent.giftHint'),
      );

      await page
        .getByRole('button', { name: t('holidays.gift.label') })
        .click();
      const dialog = page.getByRole('dialog', {
        name: t('holidays.gift.title'),
      });
      await expect(dialog.getByTestId('holiday-gift-text')).toHaveText(
        t('holidays.gift.greetings.d20'),
      );
      await dialog
        .getByRole('button', { name: t('holidays.gift.thanks') })
        .click();
      await expect(dialog).toBeHidden();
      await expect(page.getByTestId('holiday-gift')).toHaveCount(0);

      // Found for the day: not there after a reload either.
      await page.reload();
      await expect(advent(page)).toBeVisible();
      await expect(page.getByTestId('holiday-gift')).toHaveCount(0);
    },
  );

  test(
    'a booking over Christmas gets a Christmas line',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime('2026-12-22T10:00:00+02:00');
      await signInAs('TRAINEE');
      traineeHome(api, '2026-12-22');
      await page.goto('/home');

      await page
        .getByRole('button', { name: /^Book / })
        .filter({ visible: true })
        .first()
        .click();
      await expect(page.getByTestId('holiday-celebration')).toHaveText(
        t('holidays.celebrate.bookChristmas'),
      );
    },
  );

  test.describe('the сурвачка’s wish', () => {
    test.use({ holidayGreeting: true });

    test(
      'on Jan 1 the сурвачка greets with its wish once, and its logo button opens it again',
      { tag: ['@desktop', '@mobile'] },
      async ({ page, api, signInAs }) => {
        await page.clock.setFixedTime('2027-01-01T11:00:00+02:00');
        await signInAs('TRAINEE');
        traineeHome(api, '2027-01-01');
        await page.goto('/home');

        const wish = page.getByRole('dialog', {
          name: t('holidays.newYear.title'),
        });
        await expect(wish.getByTestId('survachka-wish')).toContainText(
          'Surva, surva, happy year,',
        );
        await wish
          .getByRole('button', { name: t('holidays.newYear.thanks') })
          .click();
        await expect(wish).toBeHidden();

        // Seen: not again by itself after a reload.
        await page.reload();
        await expect(
          page.getByRole('heading', { name: t('traineeDashboard.title') }),
        ).toBeVisible();
        await expect(wish).toBeHidden();

        await page
          .getByRole('button', { name: t('holidays.newYear.open') })
          .filter({ visible: true })
          .click();
        await expect(wish).toBeVisible();
      },
    );
  });

  test(
    'a booking on New Year’s Eve gets a New Year line',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime('2026-12-31T10:00:00+02:00');
      await signInAs('TRAINEE');
      traineeHome(api, '2026-12-31');
      await page.goto('/home');

      await page
        .getByRole('button', { name: /^Book / })
        .filter({ visible: true })
        .first()
        .click();
      await expect(page.getByTestId('holiday-celebration')).toHaveText(
        t('holidays.celebrate.bookNewYear'),
      );
    },
  );

  test(
    'a trainee plays their year in review',
    { tag: ['@desktop', '@mobile'] },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime('2026-12-28T10:00:00+02:00');
      await signInAs('TRAINEE');
      traineeHome(api, '2026-12-28');
      api.on('GET', '/api/trainees/me/year-in-review', {
        body: {
          year: 2026,
          trainings: 96,
          firstTrainingOn: '2026-01-05',
          favouriteTime: { time: '07:00', count: 41 },
          longestStreakWeeks: 12,
          topTrainer: {
            id: 'trainer-1',
            name: 'Velcho Sokolov',
            count: 50,
            photoUrl: null,
          },
          busiestMonth: { month: 10, count: 14 },
        },
      });
      await page.goto('/home');

      const card = page.getByRole('region', {
        name: t('holidays.yearInReview.card.title', { year: '2026' }),
      });
      await card
        .getByRole('button', { name: t('holidays.yearInReview.card.play') })
        .click();
      await expect
        .poll(() => api.last('GET', '/api/trainees/me/year-in-review')?.query)
        .toEqual({ year: '2026' });

      const story = page.getByRole('dialog', {
        name: t('holidays.yearInReview.storyLabel', { year: '2026' }),
      });
      const figure = story.getByTestId('year-in-review-figure');
      const next = story.getByRole('button', {
        name: t('holidays.yearInReview.next'),
      });
      await expect(figure).toHaveText('96');
      await expect(story).toContainText(
        t('holidays.yearInReview.trainings.strong'),
      );
      await next.click();
      await expect(figure).toHaveText('07:00');
      await next.click();
      await expect(figure).toHaveText('12');
      await next.click();
      await expect(figure).toHaveText('Velcho Sokolov');
      // A tap on the left of the slide goes back, like the Back button.
      await story
        .getByTestId('year-in-review-slide')
        .click({ position: { x: 10, y: 10 } });
      await expect(figure).toHaveText('12');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await expect(figure).toHaveText('October');
      await next.click();
      await expect(story.getByTestId('year-in-review-summary')).toBeVisible();
      await expect(story).toContainText(
        t('holidays.yearInReview.summary.outro', { year: '2027' }),
      );

      // Sharing makes a 1080×1920 picture; a browser that can't share files (as here) downloads it.
      const downloading = page.waitForEvent('download');
      await story
        .getByRole('button', { name: t('holidays.yearInReview.share.button') })
        .click();
      const download = await downloading;
      expect(download.suggestedFilename()).toBe('the-index-2026.png');
      const picture = readFileSync(await download.path());
      expect(picture.subarray(1, 4).toString()).toBe('PNG');
      expect([picture.readUInt32BE(16), picture.readUInt32BE(20)]).toEqual([
        1080, 1920,
      ]);
      await expect(story.getByRole('status')).toHaveText(
        t('holidays.yearInReview.share.saved'),
      );

      await story
        .getByRole('button', { name: t('holidays.yearInReview.done') })
        .click();
      await expect(story).toBeHidden();
    },
  );

  test(
    'Santa’s sleigh flies across once a day over Christmas',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime('2026-12-22T10:00:00+02:00');
      await signInAs('TRAINEE');
      traineeHome(api, '2026-12-22');
      await page.goto('/home');
      await expect(page.getByTestId('santa-sleigh')).toBeAttached({
        timeout: 8000,
      });
      expect(JSON.parse((await stored(page))!)).toMatchObject({
        sleigh: '2026-12-22',
      });

      // Back later the same day: it has flown already.
      await page.reload();
      await page.waitForTimeout(3500);
      await expect(page.getByTestId('santa-sleigh')).toHaveCount(0);
    },
  );

  test.describe('the new year', () => {
    /** The сурвачка's wish was seen (the fixture's seeding goes by the real date). */
    async function wishSeen(page: Page): Promise<void> {
      await page.addInitScript(() => {
        if (!sessionStorage.getItem('e2e-seeded-wish')) {
          localStorage.setItem(
            'holidays',
            JSON.stringify({
              season: 2026,
              survachka: true,
              show: '2027-01-02',
            }),
          );
          sessionStorage.setItem('e2e-seeded-wish', '1');
        }
      });
    }

    test(
      'the banitsa gives everyone a fortune a day',
      { tag: ['@desktop', '@mobile'] },
      async ({ page, api, signInAs }) => {
        await page.clock.setFixedTime('2027-01-02T10:00:00+02:00');
        await wishSeen(page);
        await signInAs('TRAINEE');
        traineeHome(api, '2027-01-02');
        await page.goto('/home');

        const banitsa = page.getByTestId('banitsa');
        await expect(banitsa).toContainText(t('holidays.banitsa.title'));
        await banitsa
          .getByRole('button', { name: t('holidays.banitsa.pull') })
          .click();
        const fortune = banitsa.getByTestId('banitsa-fortune');
        await expect(fortune).toBeVisible();
        const pulled = await fortune.textContent();

        // The same slip all day; no second one.
        await page.reload();
        await expect(fortune).toHaveText(pulled!);
        await expect(
          banitsa.getByRole('button', { name: t('holidays.banitsa.pull') }),
        ).toHaveCount(0);
      },
    );

    test(
      'the first training booked in the new year gets champagne',
      { tag: '@desktop' },
      async ({ page, api, signInAs }) => {
        await page.clock.setFixedTime('2027-01-02T10:00:00+02:00');
        await wishSeen(page);
        await signInAs('TRAINEE');
        traineeHome(api, '2027-01-02');
        await page.goto('/home');

        await page
          .getByRole('button', { name: /^Book / })
          .filter({ visible: true })
          .first()
          .click();
        await expect(page.getByTestId('holiday-celebration')).toHaveText(
          t('holidays.celebrate.firstBookingNewYear', { year: '2027' }),
        );
        expect(JSON.parse((await stored(page))!)).toMatchObject({
          cheers: true,
        });
      },
    );
  });
});
