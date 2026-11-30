import { mockTraineeHome } from '../support/data';
import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/**
 * J28: in-app notifications. The shell's bell shows how many are unread; it opens a panel with the
 * latest, and each one leads where it is about and is marked read when opened. "See all" is the
 * Notifications page, with "Mark all as read".
 */
test.describe('J28 notifications', { tag: ['@desktop', '@mobile'] }, () => {
  /** Friday 20 Nov 2026, 19:00 in Sofia. */
  const NOW = '2026-11-20T19:00:00+02:00';

  const attendance = {
    id: 'n-att',
    type: 'ATTENDANCE_REGISTERED',
    subjectId: 'att-1',
    params: {
      trainedAt: '2026-11-20T16:00:00.000Z',
      gymName: 'Lozenets',
      trainerName: 'Velcho Sokolov',
      paymentStatus: 'PAID',
      level: 'LOW',
      subscriptionType: 'PUNCH',
      planTitle: 'Punch 8',
      creditsLeft: 2,
      endsAt: null,
      daysLeft: null,
    },
    createdAt: '2026-11-20T16:50:00.000Z',
    readAt: null,
  };
  const sold = {
    id: 'n-sold',
    type: 'SUBSCRIPTION_SOLD',
    subjectId: 'sub-1',
    params: {
      planTitle: 'Punch 8',
      subscriptionType: 'PUNCH',
      startsAt: '2026-11-02T08:00:00.000Z',
      endsAt: null,
      credits: 8,
      creditsLeft: 8,
      paidTrainings: 0,
    },
    createdAt: '2026-11-02T08:00:00.000Z',
    readAt: '2026-11-02T09:00:00.000Z',
  };
  const page1 = (rows: object[], unread: number) => ({
    body: { total: rows.length, unread, limit: 10, offset: 0, rows },
  });

  test('a trainee opens the bell, reads the attendance notification and lands on their dashboard', async ({
    page,
    api,
    signInAs,
  }) => {
    await page.clock.setFixedTime(NOW);
    await signInAs('TRAINEE');
    mockTraineeHome(api);
    api.on('GET', '/api/notifications/unread-count', { body: { unread: 1 } });
    api.on('GET', '/api/notifications', page1([attendance, sold], 1));
    api.on('POST', '/api/notifications/n-att/read', {
      body: { ...attendance, readAt: '2026-11-20T17:00:00.000Z' },
    });

    await page.goto('/schedule');
    const bell = page.getByRole('button', {
      name: t('notifications.bell', { count: 1 }),
    });
    await expect(bell).toBeVisible();
    await bell.click();

    const panel = page.getByRole('dialog', { name: t('notifications.title') });
    await expect(panel).toBeVisible();
    await expect
      .poll(() => api.last('GET', '/api/notifications')?.query)
      .toEqual({ offset: '0', limit: '10' });

    const item = panel.getByTestId('notification-n-att');
    await expect(item).toContainText(t('notifications.types.attendance.title'));
    await expect(item).toContainText(
      t('notifications.types.attendance.punch', { count: 2 }),
    );
    await expect(item).toContainText(
      t('notifications.time.minutesAgo', { count: 10 }),
    );
    await expect(panel.getByTestId('notification-n-sold')).toContainText(
      t('notifications.types.sold.title', { plan: 'Punch 8' }),
    );

    await item.click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(panel).toBeHidden();
    await expect
      .poll(() => api.calls('POST', '/api/notifications/n-att/read').length)
      .toBe(1);
    await expect(
      page.getByRole('button', {
        name: t('notifications.bell', { count: 0 }),
        exact: true,
      }),
    ).toBeVisible();
    // The one already read is never sent again.
    expect(api.calls('POST', '/api/notifications/n-sold/read')).toEqual([]);
  });

  test('"See all" opens the Notifications page, where an admin marks everything read', async ({
    page,
    api,
    signInAs,
  }) => {
    await page.clock.setFixedTime(NOW);
    await signInAs('ADMIN');
    const report = {
      id: 'n-report',
      type: 'SETTLEMENT_READY',
      subjectId: 's-new',
      params: { periodStart: '2026-11-01', periodEnd: '2026-11-15' },
      createdAt: '2026-11-16T02:00:00.000Z',
      readAt: null,
    };
    api.on('GET', '/api/notifications/unread-count', { body: { unread: 1 } });
    api.on('GET', '/api/notifications', (request) => ({
      body: {
        total: 1,
        unread: 1,
        limit: Number(request.query['limit']),
        offset: 0,
        rows: [report],
      },
    }));
    api.on('POST', '/api/notifications/read-all', { body: { updated: 1 } });

    await page.goto('/home');
    await page
      .getByRole('button', { name: t('notifications.bell', { count: 1 }) })
      .click();
    const panel = page.getByRole('dialog', { name: t('notifications.title') });
    await expect(panel.getByTestId('notification-n-report')).toHaveAttribute(
      'href',
      '/settlements/s-new',
    );
    await panel.getByRole('link', { name: t('notifications.seeAll') }).click();

    await expect(page).toHaveURL(/\/notifications$/);
    await expect(
      page.getByRole('heading', { level: 1, name: t('notifications.title') }),
    ).toBeVisible();
    await expect
      .poll(() => api.last('GET', '/api/notifications')?.query)
      .toEqual({ offset: '0', limit: '20' });
    await expect(page.getByTestId('notifications-count')).toHaveText(
      t('notifications.count', { total: 1, unread: 1 }),
    );

    await page
      .getByRole('main')
      .getByRole('button', { name: t('notifications.markAllRead') })
      .click();
    await expect
      .poll(() => api.calls('POST', '/api/notifications/read-all').length)
      .toBe(1);
    await expect(page.getByTestId('notifications-count')).toHaveText(
      t('notifications.count', { total: 1, unread: 0 }),
    );
    await expect(
      page
        .getByRole('main')
        .getByRole('button', { name: t('notifications.markAllRead') }),
    ).toBeHidden();
  });
});
