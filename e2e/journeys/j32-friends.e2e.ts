import { feedMember, feedSettings, mockTraineeHome } from '../support/data';
import { answerConfirmation } from '../support/confirm';
import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/**
 * J32: friends in the feed. A trainee follows the Friends link to a waiting request and accepts
 * it, asks someone they train with from the suggestions, blocks a member from their page, and
 * shares their trainings with friends only.
 */
test.describe('J32 friends', () => {
  /** Tuesday 1 Dec 2026, 20:00 in Sofia. */
  const NOW = '2026-12-01T20:00:00+02:00';
  const ivan = feedMember('Ivan', 'account-ivan');
  const maria = feedMember('Maria', 'account-maria');
  const elena = feedMember('Elena', 'account-elena');

  test(
    'a trainee accepts a request, asks someone they train with and blocks a member',
    { tag: ['@desktop', '@mobile'] },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime(NOW);
      await signInAs('TRAINEE');
      mockTraineeHome(api);
      api.on('GET', '/api/feed/settings', {
        body: feedSettings({
          joined: 'EVERYONE',
          decidedAt: '2026-11-01T10:00:00Z',
        }),
      });
      api.on('GET', '/api/feed', { body: { posts: [], nextCursor: null } });
      api.on('GET', '/api/feed/new-count', { body: { count: 0 } });
      api.on('GET', '/api/friends/requests/count', { body: { incoming: 1 } });
      let friends: unknown[] = [];
      let incoming: unknown[] = [
        { member: ivan, createdAt: '2026-12-01T10:00:00.000Z' },
      ];
      api.on('GET', '/api/friends', () => ({
        body: { friends, incoming, outgoing: [] },
      }));
      api.on('POST', '/api/friends/requests/account-ivan/accept', () => {
        friends = [{ member: ivan, since: '2026-12-01T18:00:00.000Z' }];
        incoming = [];
        return { body: { relation: 'FRIENDS' } };
      });

      // The Friends link says a request waits, and opens the requests.
      await page.goto('/feed');
      await page.getByTestId('feed-friends-link').click();
      await expect(page).toHaveURL(/\/feed\/friends\?tab=requests$/);
      await expect(
        page.getByRole('heading', { level: 1, name: t('feed.friends.title') }),
      ).toBeVisible();
      await page
        .getByRole('button', {
          name: t('feed.friends.acceptLabel', { name: 'Ivan' }),
        })
        .click();
      await expect
        .poll(
          () =>
            api.calls('POST', '/api/friends/requests/account-ivan/accept')
              .length,
        )
        .toBe(1);
      await expect(
        page.getByText(t('feed.friends.requests.noIncoming')),
      ).toBeVisible();

      // Find: someone they train with, from the suggestions.
      api.on('GET', '/api/friends/suggestions', {
        body: [{ member: maria, trainedTogether: 6 }],
      });
      api.on('GET', '/api/friends/directory', {
        body: {
          total: 1,
          offset: 0,
          limit: 20,
          rows: [{ member: elena, relation: 'NONE' }],
        },
      });
      api.on('POST', '/api/friends/requests', {
        body: { relation: 'REQUEST_SENT' },
      });
      const tabs = page.getByRole('group', {
        name: t('feed.friends.tabs.label'),
      });
      await tabs.getByText(t('feed.friends.tabs.find')).click();
      await expect(
        page.getByRole('radio', { name: t('feed.friends.tabs.find') }),
      ).toBeChecked();
      await expect(
        page.getByText(t('feed.friends.find.together', { count: 6 })),
      ).toBeVisible();
      await page
        .getByRole('button', {
          name: t('feed.friends.addLabel', { name: 'Maria' }),
        })
        .click();
      await expect
        .poll(() => api.last('POST', '/api/friends/requests')?.body)
        .toEqual({ accountId: 'account-maria' });
      await expect(
        page.getByRole('heading', { name: t('feed.friends.find.suggestions') }),
      ).toHaveCount(0);

      // Elena's page, from the directory, and a block.
      api.on('GET', '/api/members/account-elena', {
        body: {
          member: elena,
          isMe: false,
          memberSince: '2026-10-01T09:00:00.000Z',
          shares: {
            trainings: 'FRIENDS',
            badges: 'NOBODY',
            records: 'NOBODY',
            joined: 'NOBODY',
          },
          relation: 'NONE',
          friendsSince: null,
          trainings: null,
          badges: null,
          personalBests: null,
        },
      });
      api.on('PUT', '/api/friends/blocks/account-elena', {
        body: { relation: 'BLOCKED' },
      });
      await page
        .getByTestId('friends-directory')
        .getByRole('link', { name: 'Elena' })
        .click();
      await expect(page).toHaveURL(/\/members\/account-elena$/);
      await expect(page.getByTestId('member-shares-friends')).toBeVisible();
      // Block is in the member's "⋯" menu.
      await page
        .getByRole('button', {
          name: t('feed.friends.menu', { name: 'Elena' }),
        })
        .click();
      await page
        .getByRole('button', { name: t('feed.member.block'), exact: true })
        .click();
      await answerConfirmation(page);
      await expect(page).toHaveURL(/\/feed$/);
      expect(
        api.calls('PUT', '/api/friends/blocks/account-elena'),
      ).toHaveLength(1);
    },
  );

  test(
    'a trainee shares their trainings with friends only and unblocks a member',
    { tag: '@desktop' },
    async ({ page, api, signInAs }) => {
      await page.clock.setFixedTime(NOW);
      await signInAs('TRAINEE');
      api.on('GET', '/api/feed/settings', { body: feedSettings() });
      api.on('PUT', '/api/feed/settings', (request) => ({
        body: feedSettings({
          ...(request.body as object),
          decidedAt: '2026-12-01T18:00:00.000Z',
        }),
      }));
      api.on('GET', '/api/friends/blocks', {
        body: [{ member: elena, blockedAt: '2026-12-01T10:00:00.000Z' }],
      });
      api.on('DELETE', '/api/friends/blocks/account-elena', {
        body: { relation: 'NONE' },
      });

      await page.goto('/feed/settings');
      const trainings = page.getByRole('group', {
        name: t('feed.settings.trainings.label'),
      });
      await trainings.getByText(t('feed.audience.FRIENDS')).click();
      await expect(
        trainings.getByRole('radio', { name: t('feed.audience.FRIENDS') }),
      ).toBeChecked();
      await page.getByRole('button', { name: t('feed.settings.save') }).click();
      await expect
        .poll(() => api.last('PUT', '/api/feed/settings')?.body)
        .toEqual({
          trainings: 'FRIENDS',
          badges: 'NOBODY',
          records: 'NOBODY',
          joined: 'NOBODY',
        });
      await expect(page.getByText(t('feed.settings.saved'))).toBeVisible();

      await page
        .getByRole('button', {
          name: t('feed.settings.blocked.unblockLabel', { name: 'Elena' }),
        })
        .click();
      await expect(
        page.getByText(t('feed.settings.blocked.none')),
      ).toBeVisible();
      expect(
        api.calls('DELETE', '/api/friends/blocks/account-elena'),
      ).toHaveLength(1);
    },
  );
});
