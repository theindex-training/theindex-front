import {
  feedActions,
  feedJoinedPost,
  feedReactions,
  feedSettings,
  feedTrainingPost,
  mockTraineeHome,
} from '../support/data';
import { answerConfirmation } from '../support/confirm';
import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/**
 * J31: the members' feed. A trainee opening the app is asked in a popup what to share and shares
 * everything, opens the feed from the navigation, sees the class they trained in with "You",
 * takes themselves off its card and finds their own posts on Mine. An admin without a profile reads it and removes a post for everyone.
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
      let mine = feedSettings();
      api.on('GET', '/api/feed/settings', () => ({ body: mine }));
      api.on('PUT', '/api/feed/settings', (request) => {
        mine = feedSettings({
          ...(request.body as object),
          decidedAt: '2026-12-01T18:00:00.000Z',
        });
        return { body: mine };
      });
      api.on('GET', '/api/feed', {
        body: { posts: [feedTrainingPost()], nextCursor: null },
      });
      api.on('GET', '/api/feed/new-count', { body: { count: 0 } });

      // Opening the app asks what to share, in a popup.
      await page.goto('/home');
      const invite = page.getByRole('dialog', {
        name: t('feed.invite.title'),
      });
      await expect(invite).toBeVisible();
      // Closed without an answer, nothing is saved and it asks again next time.
      await page.keyboard.press('Escape');
      await expect(invite).toBeHidden();
      await page.reload();
      await expect(invite).toBeVisible();
      expect(api.calls('PUT', '/api/feed/settings')).toHaveLength(0);

      // "Share my activity" turns on every switch.
      await invite
        .getByRole('button', { name: t('feed.invite.shareAll') })
        .click();
      await expect
        .poll(() => api.last('PUT', '/api/feed/settings')?.body)
        .toEqual({
          trainings: 'EVERYONE',
          badges: 'EVERYONE',
          records: 'EVERYONE',
          joined: 'EVERYONE',
        });
      await expect(invite).toBeHidden();

      await page
        .getByRole('navigation', { name: t('nav.mainLabel') })
        .getByRole('link', { name: t('nav.feed') })
        .click();
      await expect(page).toHaveURL(/\/feed$/);
      await expect(
        page.getByRole('heading', { level: 1, name: t('feed.title') }),
      ).toBeVisible();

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
          can: feedActions({
            hide: false,
            show: true,
            remove: false,
            report: false,
          }),
          training: {
            ...feedTrainingPost().training,
            participants: [],
            othersCount: 5,
            includesMe: false,
          },
        }),
      });
      // Seldom used actions are in the post's "⋯" menu.
      await card.getByRole('button', { name: t('feed.post.menu') }).click();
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
            feedJoinedPost({
              can: feedActions({
                hide: false,
                show: false,
                remove: true,
                report: false,
              }),
            }),
            feedTrainingPost({
              can: feedActions({
                hide: false,
                show: false,
                remove: true,
                report: false,
              }),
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
      await expect(page.getByTestId('feed-invite')).toBeHidden();
      await expect(
        page.getByRole('group', { name: t('feed.tabs.label') }),
      ).toHaveCount(0);

      await welcome.getByRole('button', { name: t('feed.post.menu') }).click();
      await welcome
        .getByRole('button', { name: t('feed.actions.remove') })
        .click();
      await answerConfirmation(page);
      await expect
        .poll(() => api.calls('DELETE', '/api/feed/posts/post-joined').length)
        .toBe(1);
      await expect(welcome).toHaveCount(0);
      await expect(page.getByTestId('feed-post-post-class')).toBeVisible();
    },
  );

  test(
    "a trainee reacts, comments on a post and opens a member's page",
    { tag: ['@desktop', '@mobile'] },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime(NOW);
      await signInAs('TRAINEE');
      const welcome = feedJoinedPost();
      api.on('GET', '/api/feed/settings', {
        body: feedSettings({
          trainings: 'EVERYONE',
          decidedAt: '2026-11-01T10:00:00Z',
        }),
      });
      api.on('GET', '/api/feed', {
        body: { posts: [welcome], nextCursor: null },
      });
      api.on('GET', '/api/feed/new-count', { body: { count: 0 } });
      api.on('PUT', '/api/feed/posts/post-joined/reaction', (request) => ({
        body: feedReactions({
          counts: { ...feedReactions().counts, FIRE: 1 },
          total: 1,
          top: ['FIRE'],
          mine: (request.body as { type: string }).type,
        }),
      }));

      await page.goto('/feed');
      const card = page.getByTestId('feed-post-post-joined');
      await card
        .getByRole('button', { name: t('feed.reactions.choose') })
        .click();
      await card
        .getByRole('group', { name: t('feed.reactions.picker') })
        .getByRole('button', { name: t('feed.reactions.types.FIRE') })
        .click();
      await expect
        .poll(
          () => api.last('PUT', '/api/feed/posts/post-joined/reaction')?.body,
        )
        .toEqual({ type: 'FIRE' });
      await expect(
        card.getByRole('button', {
          name: t('feed.reactions.who', { count: 1 }),
        }),
      ).toBeVisible();

      // The post's page, its comments and a new one.
      api.on('GET', '/api/feed/posts/post-joined', {
        body: {
          ...welcome,
          reactions: feedReactions({ total: 1, mine: 'FIRE' }),
        },
      });
      api.on('GET', '/api/feed/posts/post-joined/comments', { body: [] });
      api.on('POST', '/api/feed/posts/post-joined/comments', (request) => ({
        status: 201,
        body: {
          id: 'c1',
          parentId: null,
          author: {
            accountId: 'account-trainee',
            name: 'Ana',
            photoUrl: null,
            profileType: 'TRAINEE',
          },
          body: (request.body as { body: string }).body.trim(),
          createdAt: '2026-12-01T18:00:00.000Z',
          editedAt: null,
          deleted: false,
          removed: false,
          unavailable: false,
          reportCount: null,
          can: { edit: true, delete: true, remove: false, report: false },
          replies: [],
        },
      }));
      await card.getByTestId('feed-comments-post-joined').click();
      await expect(page).toHaveURL(/\/feed\/posts\/post-joined$/);
      await page
        .getByLabel(t('feed.comments.label'), { exact: true })
        .fill('Welcome, Ivan!');
      await page.getByRole('button', { name: t('feed.comments.post') }).click();
      await expect
        .poll(
          () => api.last('POST', '/api/feed/posts/post-joined/comments')?.body,
        )
        .toEqual({ body: 'Welcome, Ivan!' });
      await expect(page.getByTestId('feed-comment-c1')).toContainText(
        'Welcome, Ivan!',
      );

      // Ivan's page, from his avatar.
      api.on('GET', '/api/members/account-ivan', {
        body: {
          member: {
            accountId: 'account-ivan',
            name: 'Ivan',
            photoUrl: null,
            profileType: 'TRAINEE',
          },
          isMe: false,
          memberSince: '2026-12-01T09:00:00.000Z',
          shares: {
            trainings: 'NOBODY',
            badges: 'NOBODY',
            records: 'NOBODY',
            joined: 'EVERYONE',
          },
          relation: 'NONE',
          friendsSince: null,
          trainings: null,
          badges: null,
          personalBests: null,
        },
      });
      api.on('GET', '/api/feed', (request) => ({
        body: {
          posts: request.query['member'] === 'account-ivan' ? [welcome] : [],
          nextCursor: null,
        },
      }));
      await page
        .getByTestId('feed-post-post-joined')
        .getByRole('link', {
          name: t('feed.post.openMember', { name: 'Ivan' }),
        })
        .click();
      await expect(page).toHaveURL(/\/members\/account-ivan$/);
      await expect(
        page.getByRole('heading', { level: 1, name: 'Ivan' }),
      ).toBeVisible();
      await expect(page.getByTestId('member-shares-nothing')).toBeVisible();
      await expect(page.getByTestId('feed-post-post-joined')).toBeVisible();
    },
  );
});
