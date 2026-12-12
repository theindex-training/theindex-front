import { mockTraineeHome } from '../support/data';
import { answerConfirmation } from '../support/confirm';
import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/**
 * J34: push notifications. A trainee opens the notification settings from the account menu,
 * turns reactions on, moves the quiet hours and removes a phone; a tapped push opens its
 * notification (marked read) where it leads, without leaving the opening page in the history.
 */
test.describe('J34 push notifications', () => {
  const settings = (extra: object = {}) => ({
    available: true,
    publicKey:
      'BCv6JNA4rtQZN0uTtT-j4xz56RMoDX906jPRVjqMN4_xt3senINQjNtA7ywPUpPd0-GXu5jT8fHX4ugARAssL6M',
    groups: [
      { group: 'TRAININGS', enabled: true },
      { group: 'SUBSCRIPTION', enabled: true },
      { group: 'BADGES', enabled: true },
      { group: 'CHALLENGE', enabled: true },
      { group: 'FRIENDS', enabled: true },
      { group: 'COMMENTS', enabled: true },
      { group: 'REACTIONS', enabled: false },
    ],
    quietHours: { enabled: true, start: '22:00', end: '07:00' },
    devices: [
      {
        id: 'device-phone',
        platform: 'ANDROID',
        browser: 'CHROME',
        lang: 'bg',
        createdAt: '2026-12-01T10:00:00.000Z',
        lastSuccessAt: '2026-12-07T18:00:00.000Z',
      },
    ],
    ...extra,
  });

  test(
    'chooses what is sent, the quiet hours and the devices',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await signInAs('TRAINEE');
      mockTraineeHome(api);
      let current: object = settings();
      api.on('GET', '/api/push/settings', () => ({ body: current }));
      api.on('PUT', '/api/push/settings', (request) => {
        const change = request.body as {
          groups?: { group: string; enabled: boolean }[];
          quietHours?: object;
        };
        const was = current as ReturnType<typeof settings>;
        current = {
          ...was,
          groups: was.groups.map(
            (g) => change.groups?.find((c) => c.group === g.group) ?? g,
          ),
          quietHours: change.quietHours ?? was.quietHours,
        };
        return { body: current };
      });
      api.on('DELETE', '/api/push/subscriptions/device-phone', () => {
        current = { ...(current as ReturnType<typeof settings>), devices: [] };
        return { status: 204 };
      });

      await page.goto('/home');
      await page
        .getByTestId('user-avatar')
        .filter({ visible: true })
        .first()
        .click();
      await page
        .getByRole('link', { name: t('notifications.settingsLink') })
        .filter({ visible: true })
        .click();
      await expect(page).toHaveURL(/\/notifications\/settings$/);
      await expect(
        page.getByRole('heading', {
          level: 1,
          name: t('notifications.settings.title'),
        }),
      ).toBeVisible();

      // Reactions start off; switching them on saves at once.
      const reactions = page.getByRole('switch', {
        name: t('notifications.settings.groups.REACTIONS.label'),
      });
      await expect(reactions).not.toBeChecked();
      await reactions.check();
      await expect
        .poll(() => api.last('PUT', '/api/push/settings')?.body)
        .toEqual({ groups: [{ group: 'REACTIONS', enabled: true }] });

      // Quiet hours from 23:00.
      await page
        .getByLabel(t('notifications.settings.quiet.start'), { exact: true })
        .fill('23:00');
      await page
        .getByRole('button', { name: t('notifications.settings.quiet.save') })
        .click();
      await expect
        .poll(() => api.last('PUT', '/api/push/settings')?.body)
        .toEqual({
          quietHours: { enabled: true, start: '23:00', end: '07:00' },
        });

      // The phone stops getting them.
      const phone = page.getByTestId('push-device-device-phone');
      await expect(phone).toContainText('Chrome on Android');
      await phone
        .getByRole('button', {
          name: t('notifications.settings.devices.removeLabel', {
            name: 'Chrome on Android',
          }),
        })
        .click();
      await answerConfirmation(page);
      await expect(phone).toBeHidden();
      await expect(
        page.getByText(t('notifications.settings.devices.empty')),
      ).toBeVisible();
      expect(
        api.calls('DELETE', '/api/push/subscriptions/device-phone'),
      ).toHaveLength(1);
    },
  );

  test(
    'a tapped push opens its notification where it leads',
    { tag: ['@desktop', '@mobile'] },
    async ({ page, api, signInAs }) => {
      await signInAs('TRAINEE');
      mockTraineeHome(api);
      api.on('POST', '/api/notifications/n1/read', {
        body: {
          id: 'n1',
          type: 'BADGE_EARNED',
          subjectId: '11111111-1111-1111-1111-111111111111',
          params: { kind: 'ACHIEVEMENT', name: 'The Grind' },
          createdAt: '2026-12-08T09:00:00.000Z',
          readAt: '2026-12-08T10:00:00.000Z',
        },
      });

      await page.goto('/home');
      await page.goto('/notifications/n1/open');
      await expect(page).toHaveURL(/\/badges$/);
      expect(api.calls('POST', '/api/notifications/n1/read')).toHaveLength(1);

      // Back returns to the page before, not to the opening page.
      await page.goBack();
      await expect(page).toHaveURL(/\/home$/);
    },
  );
});
