import { expect, test } from '../support/fixtures';
import { t } from '../support/i18n';

/** Safari on iOS 26: the system version in the user agent is frozen at 18_6. */
const IPHONE_SAFARI_26 =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';

const OPTIONS = {
  gyms: [{ id: 'gym-1', name: 'Center' }],
  gymSubscriptions: [],
};

/**
 * TEST_PLAN.md J33: the installable app. The gyms' poster has two QR codes, scanned on an
 * iPhone: Register (`/register`), whose done card invites to add The Index to the home screen,
 * and the schedule (`/schedule`), which asks a signed-out person to sign in, on a sign-in page
 * that invites the same way until they say "Not now".
 */
test.describe('J33 installable app', () => {
  test.use({ userAgent: IPHONE_SAFARI_26 });

  test(
    "the poster's Register code: an account, then the home screen guide",
    { tag: '@mobile' },
    async ({ page, api }) => {
      api.on('GET', '/api/auth/register/options', { body: OPTIONS });
      api.on('POST', '/api/auth/register', {
        status: 201,
        body: { id: 'acc-1', email: 'ivan@example.com', role: 'TRAINEE' },
      });

      await page.goto('/register');
      await page
        .getByLabel(t('register.name'), { exact: true })
        .fill('Ivan Petrov');
      await page
        .getByLabel(t('register.email'), { exact: true })
        .fill('ivan@example.com');
      await page
        .getByLabel(t('register.password'), { exact: true })
        .fill('my-pass-123');
      await page
        .getByLabel(t('register.confirmPassword'), { exact: true })
        .fill('my-pass-123');
      await page
        .getByLabel(t('contact.phone'), { exact: true })
        .fill('+359 88 123 4567');
      await page.getByLabel(t('register.consent'), { exact: true }).check();
      await page.getByRole('button', { name: t('register.submit') }).click();

      const done = page.getByTestId('register-done');
      await expect(done).toBeVisible();
      expect(api.last('POST', '/api/auth/register')?.body).toMatchObject({
        email: 'ivan@example.com',
      });

      // While the account waits for an admin, the app goes on the home screen.
      const invite = done.getByRole('region', {
        name: t('install.invite.title'),
      });
      await invite
        .getByRole('button', { name: t('install.invite.howTo') })
        .click();
      // An iPhone has no install dialog: the guide shows iOS 26's steps.
      const guide = page.getByRole('dialog', {
        name: t('install.guide.title'),
      });
      await expect(guide).toBeVisible();
      await expect(guide.getByTestId('install-guide-steps')).toContainText(
        t('install.guide.steps.IOS_MENU.s1'),
      );
      await guide
        .getByRole('button', { name: t('install.guide.done') })
        .click();
      await expect(guide).toBeHidden();
      // "Got it": the steps were followed (an iPhone never says so), so the invitation ends.
      await expect(invite).toBeHidden();
    },
  );

  test(
    "the poster's schedule code asks to sign in and remembers the schedule",
    { tag: '@mobile' },
    async ({ page }) => {
      await page.goto('/schedule');
      await expect(page).toHaveURL(/\/login\?returnUrl=%2Fschedule$/);
      await expect(
        page.getByRole('region', { name: t('install.invite.title') }),
      ).toBeVisible();
    },
  );

  test(
    'the sign-in page invites to install until "Not now"',
    { tag: '@mobile' },
    async ({ page }) => {
      await page.goto('/login');
      const invite = page.getByRole('region', {
        name: t('install.invite.title'),
      });
      await expect(invite).toBeVisible();
      await invite
        .getByRole('button', { name: t('install.invite.notNow') })
        .click();
      await expect(invite).toBeHidden();

      // Remembered on the device.
      await page.reload();
      await expect(
        page.getByRole('heading', { name: t('auth.login.title') }),
      ).toBeVisible();
      await expect(invite).toBeHidden();
    },
  );
});
