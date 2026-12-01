import {
  feedJoinedPost,
  feedSettings,
  feedTrainingPost,
  mockTraineeHome,
} from '../support/data';
import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/**
 * J31: the members' feed. A trainee opens it from the navigation, is invited to share and shares
 * everything, sees the class they trained in with "You", takes themselves off its card and finds
 * their own posts on Mine. An admin without a profile reads it and removes a post for everyone.
 */
test.describe('J31 feed', () => {
  /** Tuesday 1 Dec 2026, 20:00 in Sofia: the 18:30 class is over. */
  const NOW = '2026-12-01T20:00:00+02:00';

  test(
    'a trainee shares their activity and takes themselves off a class',
    { tag: ['@desktop', '@mobile'] },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime(NOW);
      await signInAs('TRAINEE');
      mockTraineeHome(api);
      api.on('GET', '/api/feed/settings', { body: feedSettings() });
      api.on('PUT', '/api/feed/settings', (request) => ({
        body: feedSettings({
          ...(request.body as object),
          decidedAt: '2026-12-01T18:00:00.000Z',
        }),
      }));
      api.on('GET', '/api/feed', {
        body: { posts: [feedTrainingPost()], nextCursor: null },
      });
      api.on('GET', '/api/feed/new-count', { body: { count: 0 } });

      await page.goto('/home');
      await page
        .getByRole('navigation', { name: t('nav.mainLabel') })
        .getByRole('link', { name: t('nav.feed') })
        .click();
      await expect(page).toHaveURL(/\/feed$/);
      await expect(
        page.getByRole('heading', { level: 1, name: t('feed.title') }),
      ).toBeVisible();

      // The invitation: "Share my activity" turns on every switch.
      const invite = page.getByTestId('feed-invite');
      await expect(
        invite.getByRole('heading', { name: t('feed.invite.title') }),
      ).toBeVisible();
      await invite
        .getByRole('button', { name: t('feed.invite.shareAll') })
        .click();
      await expect
        .poll(() => api.last('PUT', '/api/feed/settings')?.body)
        .toEqual({
          trainings: true,
          badges: true,
          records: true,
          joined: true,
        });
      await expect(invite).toHaveCount(0);
      await expect.poll(() => api.calls('GET', '/api/feed').length).toBe(2);

      // The class: its coach, gym and workout, and the viewer as "You".
      const card = page.getByTestId('feed-post-post-class');
      await expect(
        card.getByRole('heading', {
          name: t('feed.post.training.title', { coach: 'Petar' }),
        }),
      ).toBeVisible();
      await expect(card).toContainText('Lozenets');
      await expect(card).toContainText(
        t('feed.post.training.workout', { title: 'Fran Friday' }),
      );
      await expect(card.getByTestId('feed-training-count')).toHaveText(
        `${t('feed.post.you')} ${t('feed.post.training.andOthers', { count: 4 })}`,
      );

      // Off the card, and back.
      api.on('POST', '/api/feed/posts/post-class/hide', {
        body: feedTrainingPost({
          hidden: true,
          can: { hide: false, show: true, remove: false },
          training: {
            ...feedTrainingPost().training,
            participants: [],
            othersCount: 5,
            includesMe: false,
          },
        }),
      });
      await card
        .getByRole('button', { name: t('feed.actions.hideCard') })
        .click();
      await expect(card).toContainText(t('feed.post.hiddenCard'));
      await expect(
        card.getByRole('button', { name: t('feed.actions.show') }),
      ).toBeVisible();

      // Mine: the member's own posts and classes.
      api.on('GET', '/api/feed', (request) => ({
        body: {
          posts: request.query['tab'] === 'mine' ? [feedTrainingPost()] : [],
          nextCursor: null,
        },
      }));
      await page
        .getByRole('group', { name: t('feed.tabs.label') })
        .getByText(t('feed.tabs.mine'), { exact: true })
        .click();
      await expect(
        page.getByRole('radio', { name: t('feed.tabs.mine') }),
      ).toBeChecked();
      await expect(page).toHaveURL(/\/feed\?tab=mine$/);
      await expect
        .poll(() => api.last('GET', '/api/feed')?.query)
        .toEqual({ tab: 'mine', limit: '20' });
      await expect(page.getByTestId('feed-post-post-class')).toBeVisible();
    },
  );

  test(
    'an admin without a profile reads the feed and removes a post for everyone',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime(NOW);
      await signInAs('ADMIN');
      api.on('GET', '/api/feed/settings', {
        body: feedSettings({ member: false, applicable: [] }),
      });
      api.on('GET', '/api/feed', {
        body: {
          posts: [
            feedJoinedPost({ can: { hide: false, show: false, remove: true } }),
            feedTrainingPost({
              can: { hide: false, show: false, remove: true },
            }),
          ],
          nextCursor: null,
        },
      });
      api.on('GET', '/api/feed/new-count', { body: { count: 0 } });
      api.on('DELETE', '/api/feed/posts/post-joined', {
        body: { removed: true },
      });

      await page.goto('/feed');
      const welcome = page.getByTestId('feed-post-post-joined');
      await expect(
        welcome.getByRole('heading', {
          name: t('feed.post.joined.title', { name: 'Ivan' }),
        }),
      ).toBeVisible();
      // Not a member: no invitation, no tabs.
      await expect(page.getByTestId('feed-invite')).toHaveCount(0);
      await expect(
        page.getByRole('group', { name: t('feed.tabs.label') }),
      ).toHaveCount(0);

      page.once('dialog', (dialog) => void dialog.accept());
      await welcome
        .getByRole('button', { name: t('feed.actions.remove') })
        .click();
      await expect
        .poll(() => api.calls('DELETE', '/api/feed/posts/post-joined').length)
        .toBe(1);
      await expect(welcome).toHaveCount(0);
      await expect(page.getByTestId('feed-post-post-class')).toBeVisible();
    },
  );
});
