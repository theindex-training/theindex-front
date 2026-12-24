import { feedbackItem } from '../../src/testing/feedback';
import { FeedbackItem } from '../../src/app/services/feedback.service';
import { mockTraineeHome } from '../support/data';
import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/**
 * TEST_PLAN.md J35: feedback to the admins. A trainee sends it from the account menu; an admin is
 * told, reads it and marks it as addressed with a reply; the trainee is told and reads the reply.
 */
test.describe('J35 feedback', { tag: ['@desktop', '@mobile'] }, () => {
  test('a trainee sends feedback from the account menu', async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs('TRAINEE');
    mockTraineeHome(api);
    api.on('GET', '/api/feedback/mine', { body: [] });
    api.on('POST', '/api/feedback', (request) => ({
      status: 201,
      body: feedbackItem(request.body as Partial<FeedbackItem>),
    }));

    await page.goto('/home');
    await page.getByRole('button', { name: t('common.accountMenu') }).click();
    await page
      .getByRole('link', { name: t('common.sendFeedback') })
      .filter({ visible: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/feedback$/);
    await expect(page.getByText(t('feedback.mine.emptyTitle'))).toBeVisible();

    await page
      .getByLabel(t('feedback.form.category'))
      .selectOption('FEATURE_REQUEST');
    await page
      .getByLabel(t('feedback.form.message'))
      .fill('A waiting list\nfor full trainings');
    await page.getByRole('button', { name: t('feedback.form.send') }).click();

    await expect(page.getByTestId('feedback-sent')).toBeVisible();
    expect(api.last('POST', '/api/feedback')?.body).toEqual({
      category: 'FEATURE_REQUEST',
      message: 'A waiting list\nfor full trainings',
    });
    const item = page.getByTestId('feedback-mine-fb-1');
    await expect(item).toContainText('A waiting list');
    await expect(item).toContainText(t('enums.feedbackStatus.NEW'));
  });

  test('an admin opens the notification and marks the feedback as addressed', async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs('ADMIN');
    let item = feedbackItem();
    api.on('GET', '/api/notifications', {
      body: {
        total: 1,
        unread: 1,
        limit: 20,
        offset: 0,
        rows: [
          {
            id: 'n1',
            type: 'FEEDBACK_SUBMITTED',
            subjectId: 'fb-1',
            params: {
              category: 'DEFECT',
              name: 'Ana Ivanova',
              excerpt: 'The timer is broken',
            },
            createdAt: '2026-12-20T10:00:00.000Z',
            readAt: null,
          },
        ],
      },
    });
    api.on('POST', '/api/notifications/n1/read', { body: {} });
    api.on('GET', '/api/feedback', () => ({
      body: { total: 1, limit: 50, offset: 0, rows: [item] },
    }));
    api.on('GET', '/api/feedback/fb-1', () => ({ body: item }));
    api.on('PATCH', '/api/feedback/fb-1', (request) => {
      item = {
        ...item,
        ...(request.body as Partial<FeedbackItem>),
        closedAt: '2026-12-21T10:00:00.000Z',
      };
      return { body: item };
    });

    await page.goto('/notifications');
    await page.getByTestId('notification-n1').click();
    await expect(page).toHaveURL(/\/feedback\/inbox\/fb-1$/);
    await expect(page.getByTestId('feedback-message')).toContainText(
      'The timer',
    );

    await page.getByLabel(t('feedback.fields.reply')).fill('Fixed today');
    await page
      .getByRole('button', { name: t('feedback.item.address') })
      .click();
    await expect(page.getByTestId('feedback-status')).toContainText(
      t('enums.feedbackStatus.ADDRESSED'),
    );
    expect(api.last('PATCH', '/api/feedback/fb-1')?.body).toEqual({
      status: 'ADDRESSED',
      reply: 'Fixed today',
    });

    await page.getByRole('link', { name: t('feedback.item.back') }).click();
    await expect(page).toHaveURL(/\/feedback\/inbox$/);
    await expect(
      page.getByRole('link', { name: 'Ana Ivanova' }).first(),
    ).toBeVisible();
    await expect
      .poll(() => api.last('GET', '/api/feedback')?.query)
      .toEqual({ status: 'NEW', offset: '0', limit: '50' });
  });

  test('the sender reads the reply from the notification', async ({
    page,
    api,
    signInAs,
  }) => {
    await signInAs('TRAINEE');
    api.on('GET', '/api/notifications', {
      body: {
        total: 1,
        unread: 1,
        limit: 20,
        offset: 0,
        rows: [
          {
            id: 'n2',
            type: 'FEEDBACK_CLOSED',
            subjectId: 'fb-1',
            params: {
              status: 'ADDRESSED',
              excerpt: 'The timer is broken',
              reply: 'Fixed today',
            },
            createdAt: '2026-12-21T10:00:00.000Z',
            readAt: null,
          },
        ],
      },
    });
    api.on('POST', '/api/notifications/n2/read', { body: {} });
    api.on('GET', '/api/feedback/mine', {
      body: [feedbackItem({ status: 'ADDRESSED', reply: 'Fixed today' })],
    });

    await page.goto('/notifications');
    await page.getByTestId('notification-n2').click();
    await expect(page).toHaveURL(/\/feedback$/);
    const item = page.getByTestId('feedback-mine-fb-1');
    await expect(item).toContainText(t('enums.feedbackStatus.ADDRESSED'));
    await expect(item).toContainText('Fixed today');
  });
});
