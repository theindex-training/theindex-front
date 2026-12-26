import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/** J36 — an admin deletes a trainee who left and restores them, and can't delete a busy trainer. */

const gym = { id: 'g1', name: 'Center' };

test.describe('J36 — deleting and restoring people', () => {
  test(
    'deletes a trainee, finds them under "Show deleted" and restores them',
    { tag: ['@desktop', '@mobile'] },
    async ({ page, api, signInAs }) => {
      const ivan = {
        id: 't1',
        name: 'Ivan Petrov',
        nickname: null,
        phone: '+359 888 214 503',
        accountId: 'acc1',
        gymSubscriptionId: null,
        isActive: true,
      };
      const account = {
        id: 'acc1',
        email: 'ivan@gym.test',
        role: 'TRAINEE',
        status: 'ACTIVE',
      };
      await signInAs('ADMIN');
      api.on('GET', '/api/gym-subscriptions', { body: [] });
      api.on('GET', '/api/plans', { body: [] });
      api.on('GET', '/api/trainees', (request) => ({
        body: request.query['active'] === String(ivan.isActive) ? [ivan] : [],
      }));
      api.on('GET', '/api/trainees/t1', () => ({ body: ivan }));
      api.on('GET', '/api/accounts/acc1', () => ({ body: account }));
      api.on('GET', '/api/trainees/t1/subscriptions', { body: [] });
      api.on('GET', '/api/attendance/trainees/t1', { body: [] });
      api.on('DELETE', '/api/trainees/t1', () => {
        ivan.isActive = false;
        account.status = 'DISABLED';
        return { body: ivan };
      });
      api.on('POST', '/api/trainees/t1/restore', () => {
        ivan.isActive = true;
        account.status = 'ACTIVE';
        return { status: 200, body: ivan };
      });

      await page.goto('/trainees/t1');
      await page.getByTestId('trainee-delete').click();
      await expect(page).toHaveURL(/\/trainees\/t1\/delete$/);
      await page
        .getByRole('button', { name: t('trainees.delete.submit') })
        .click();

      await expect(page).toHaveURL(/\/trainees$/);
      await expect(page.getByText(t('trainees.list.emptyTitle'))).toBeVisible();

      await page.getByTestId('show-deleted').click();
      await expect(page).toHaveURL(/\/trainees\?deleted=1$/);
      await page.getByRole('link', { name: /Ivan Petrov/ }).click();
      await expect(page.getByTestId('profile-deleted')).toBeVisible();
      await expect(page.getByTestId('trainee-delete')).toHaveCount(0);
      await expect(page.getByTestId('trainee-sell-subscription')).toHaveCount(
        0,
      );

      await page.getByTestId('profile-restore').click();
      await expect(
        page.getByText(t('trainees.deleted.restored')),
      ).toBeVisible();
      await expect(page.getByTestId('trainee-delete')).toBeVisible();
    },
  );

  test(
    'a trainer with trainings ahead has to hand them over first',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await signInAs('ADMIN');
      api.on('GET', '/api/trainers/tr1', {
        body: { id: 'tr1', name: 'Velcho', nickname: null, isActive: true },
      });
      const time = { startTime: '07:10:00', endTime: '08:10:00' };
      api.on('GET', '/api/trainers/tr1/assignments', {
        body: {
          trainings: [
            {
              id: 's1',
              date: '2026-12-30',
              weekStart: '2026-12-28',
              editable: true,
              gym,
              ...time,
            },
          ],
          template: [{ id: 'x1', weekday: 3, gym, ...time }],
        },
      });

      await page.goto('/trainers/tr1/delete');
      await expect(
        page.getByText(t('trainers.delete.handOver', { name: 'Velcho' })),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: t('trainers.delete.submit') }),
      ).toHaveCount(0);
      await expect(
        page.getByTestId('hand-over-trainings').getByRole('link'),
      ).toHaveAttribute('href', '/workouts/schedule?gym=g1&week=2026-12-28');
      await expect(
        page.getByTestId('hand-over-template').getByRole('link'),
      ).toHaveAttribute('href', '/gyms/g1/schedule');
    },
  );
});
