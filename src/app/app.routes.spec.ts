import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import {
  CanActivateFn,
  Route,
  Router,
  TitleStrategy,
  provideRouter,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import en from '../../public/i18n/en.json';
import { signInAs } from '../testing/jwt';
import { routes } from './app.routes';
import { authGuard } from './guards/auth.guard';
import { loginGuard } from './guards/login.guard';
import { roleGuard } from './guards/role.guard';
import { setupGuard } from './guards/setup.guard';
import { TranslatedTitleStrategy } from './i18n/translated-title.strategy';
import { NotFoundComponent } from './pages/not-found/not-found.component';
import { ArticleCreateComponent } from './pages/content/articles/article-create.component';
import { ArticleEditorComponent } from './pages/content/articles/article-editor.component';
import { leaveEditorGuard } from './pages/content/articles/leave-editor.guard';
import { CategoryCreateComponent } from './pages/content/categories/category-create.component';
import { PlanCreateComponent } from './pages/plans/plan-create.component';
import { PrivacyComponent } from './pages/privacy/privacy.component';

const STAFF = ['ADMIN', 'TRAINER'];
const ADMIN = ['ADMIN'];
const TRAINEE = ['TRAINEE'];
const WITH_PROFILE = ['TRAINEE', 'TRAINER'];
const EVERYONE = ['ADMIN', 'TRAINER', 'TRAINEE'];

/**
 * Who may open each page inside the app shell. `null` = any signed-in user (no roleGuard).
 * Adding a route without a row here fails the test, so access is always decided deliberately.
 */
const SHELL_ACCESS: Record<string, string[] | null> = {
  // Every role's dashboard; HomeComponent picks the role's.
  home: null,
  renewals: STAFF,
  schedule: TRAINEE,
  'schedule/:id': TRAINEE,
  'schedule/:id/booked': TRAINEE,
  exercises: TRAINEE,
  'exercises/:id': TRAINEE,
  stats: TRAINEE,
  badges: TRAINEE,
  'badges/catalogue': ADMIN,
  'badges/catalogue/achievements/new': ADMIN,
  'badges/catalogue/achievements/:id': ADMIN,
  'badges/catalogue/months/:id': ADMIN,
  'badges/catalogue/years/:id': ADMIN,
  'badges/catalogue/special/new': ADMIN,
  'badges/catalogue/special/:id': ADMIN,
  'badges/catalogue/special/:id/award': ADMIN,
  records: EVERYONE,
  'records/:id': EVERYONE,
  'records/:id/log': EVERYONE,
  'records/:id/results/:resultId': EVERYONE,
  'change-password': null,
  // Every role's own notifications (the bell's "See all").
  notifications: null,
  // Push notification settings, and where a tapped push leads: every role.
  'notifications/settings': null,
  'notifications/:id/open': null,
  // The members' feed and what they share in it: every role.
  feed: null,
  'feed/friends': null,
  'feed/settings': null,
  'feed/posts/:postId': null,
  'members/:accountId': null,
  feedback: null,
  'feedback/inbox': ADMIN,
  'feedback/inbox/:id': ADMIN,
  'my-details': WITH_PROFILE,
  accounts: ADMIN,
  'accounts/:id': ADMIN,
  'plans/new': STAFF,
  'plans/:id/edit': STAFF,
  'plans/:id/delete': STAFF,
  'plans/:id': STAFF,
  plans: STAFF,
  'gyms/new': STAFF,
  'gyms/:id/edit': STAFF,
  'gyms/:id/delete': STAFF,
  'gyms/:id/schedule': ADMIN,
  'gyms/:id': STAFF,
  gyms: STAFF,
  'gym-subscriptions/new': STAFF,
  'gym-subscriptions/:id/edit': STAFF,
  'gym-subscriptions/:id/delete': STAFF,
  'gym-subscriptions/:id': STAFF,
  'gym-subscriptions': STAFF,
  'trainers/new': ADMIN,
  'trainers/:id/edit': ADMIN,
  'trainers/:id/delete': ADMIN,
  'trainers/:id/account': ADMIN,
  'trainers/:id': ADMIN,
  trainers: ADMIN,
  'workouts/benchmarks/new': STAFF,
  'workouts/benchmarks/:id/edit': STAFF,
  'workouts/benchmarks': STAFF,
  'workouts/exercises/new': STAFF,
  'workouts/exercises/:id/edit': STAFF,
  'workouts/exercises': STAFF,
  'workouts/schedule': STAFF,
  'workouts/schedule/:id': STAFF,
  'workouts/new': STAFF,
  'workouts/:id/edit': STAFF,
  workouts: STAFF,
  'training-times/new': STAFF,
  'training-times/:id/edit': STAFF,
  'training-times/:id/delete': STAFF,
  'training-times/:id': STAFF,
  'training-times': STAFF,
  'attendance/new': STAFF,
  attendance: STAFF,
  'settlements/:id': STAFF,
  settlements: STAFF,
  'cash-register': ADMIN,
  'trainees/new': STAFF,
  'trainees/:id/edit': STAFF,
  'trainees/:id/delete': STAFF,
  'trainees/:id/subscriptions/new': STAFF,
  'trainees/:id/account': STAFF,
  'trainees/:id': STAFF,
  trainees: STAFF,
  'content/articles/new': ADMIN,
  'content/articles': ADMIN,
  'content/categories/new': ADMIN,
  'content/categories/:id/edit': ADMIN,
  'content/categories/:id/delete': ADMIN,
  'content/categories': ADMIN,
};

const guardsOf = (route: Route) => (route.canActivate ?? []) as CanActivateFn[];
const shell = routes.find((route) => route.path === '' && route.children)!;
const shellPages = shell.children!.filter((route) => !route.redirectTo);

describe('route table', () => {
  it('guards the app shell with authGuard, and the login and register pages with loginGuard', () => {
    expect(guardsOf(shell)).toEqual([authGuard, setupGuard]);
    for (const path of ['login', 'register']) {
      const route = routes.find((entry) => entry.path === path)!;
      expect(guardsOf(route)).toEqual([loginGuard]);
      // Outside the shell: people without an account open it.
      expect(shell.children!.some((child) => child.path === path)).toBe(false);
    }
  });

  it('keeps an account with an unfinished first-login setup out of every shell page', () => {
    expect(shell.canActivateChild).toEqual([setupGuard]);
  });

  it('puts the first-login setup outside the shell, signed in but without the setup guard', () => {
    const route = routes.find((entry) => entry.path === 'account-setup')!;
    expect(guardsOf(route)).toEqual([authGuard]);
    expect(
      shell.children!.some((child) => child.path === 'account-setup'),
    ).toBe(false);
  });

  it('puts the full-screen article editor outside the shell, for admins, with the leave guard', () => {
    const editor = routes.find(
      (route) => route.path === 'content/articles/:id',
    )!;
    expect(guardsOf(editor)).toEqual([authGuard, roleGuard]);
    expect(editor.data?.['roles']).toEqual(ADMIN);
    expect(editor.canDeactivate).toEqual([leaveEditorGuard]);
    // After the shell, so the shell's content/articles/new is matched first.
    expect(routes.indexOf(editor)).toBeGreaterThan(routes.indexOf(shell));
  });

  it('leaves the privacy policy outside the shell and unguarded, for everyone', () => {
    const route = routes.find((entry) => entry.path === 'privacy')!;
    expect(guardsOf(route)).toEqual([]);
    expect(route.title).toBe('privacy.title');
    expect(shell.children!.some((child) => child.path === 'privacy')).toBe(
      false,
    );
  });

  it('leaves the error pages outside the shell and unguarded', () => {
    for (const path of ['unauthorized', '**']) {
      const route = routes.find((entry) => entry.path === path)!;
      expect(guardsOf(route)).toEqual([]);
    }
  });

  it('has an access rule for every page in the shell, and nothing more', () => {
    expect(shellPages.map((route) => route.path).sort()).toEqual(
      Object.keys(SHELL_ACCESS).sort(),
    );
  });

  it.each(Object.entries(SHELL_ACCESS))('%s is open to %j', (path, roles) => {
    const route = shellPages.find((entry) => entry.path === path)!;

    if (roles === null) {
      expect(guardsOf(route)).toEqual([]);
      expect(route.data?.['roles']).toBeUndefined();
    } else {
      expect(guardsOf(route)).toEqual([roleGuard]);
      expect(route.data?.['roles']).toEqual(roles);
    }
  });

  it('gives every page a title key that exists in the language files', () => {
    const titled = [...routes, ...shellPages].filter((route) => route.title);
    const lookup = (key: string) =>
      key
        .split('.')
        .reduce<unknown>(
          (node, part) => (node as Record<string, unknown>)?.[part],
          en,
        );

    for (const route of titled) {
      expect(
        typeof lookup(route.title as string),
        `${route.path} → ${String(route.title)}`,
      ).toBe('string');
    }
  });
});

describe('routing (real routes)', () => {
  let harness: RouterTestingHarness | undefined;
  let router: Router;

  beforeEach(() => {
    harness = undefined;
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TitleStrategy, useClass: TranslatedTitleStrategy },
      ],
    });
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    // Pages fire their own data requests; this suite only checks where navigation lands.
    TestBed.inject(HttpTestingController).match(() => true);
  });

  async function open(url: string) {
    harness ??= await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return router.url;
  }

  /** The page component rendered inside the shell (the deepest activated route). */
  function leafComponent() {
    let route = router.routerState.snapshot.root;
    while (route.firstChild) {
      route = route.firstChild;
    }
    return route.component;
  }

  it('opens the privacy policy signed out and signed in, without redirecting', async () => {
    expect(await open('/privacy')).toBe('/privacy');
    expect(leafComponent()).toBe(PrivacyComponent);

    signInAs('TRAINEE', { setupRequired: true });
    expect(await open('/privacy')).toBe('/privacy');
    expect(leafComponent()).toBe(PrivacyComponent);
  });

  it('sends a signed-out visitor at / to /login', async () => {
    expect(await open('/')).toBe('/login');
  });

  it('sends a signed-out deep link into the shell to /login, remembering it', async () => {
    expect(await open('/trainees/t-1?tab=history')).toBe(
      '/login?returnUrl=%2Ftrainees%2Ft-1%3Ftab%3Dhistory',
    );
  });

  it('sends everyone signed in at / to their dashboard at /home', async () => {
    signInAs('ADMIN');
    expect(await open('/')).toBe('/home');

    signInAs('TRAINEE');
    expect(await open('/')).toBe('/home');
  });

  it("sends a trainee's old start page, /my-profile, to /home", async () => {
    signInAs('TRAINEE');
    expect(await open('/my-profile')).toBe('/home');
  });

  it('keeps a trainee out of staff pages and a trainer out of admin pages', async () => {
    signInAs('TRAINEE');
    expect(await open('/trainees')).toBe('/home');
    expect(await open('/renewals')).toBe('/home');

    signInAs('TRAINER');
    expect(await open('/trainers')).toBe('/unauthorized');
    expect(await open('/cash-register')).toBe('/unauthorized');
    // Reports are created by the API; the old Generate page's address lands on the list.
    expect(await open('/settlements/new')).toBe('/settlements');
    expect(await open('/content')).toBe('/unauthorized');
    expect(await open('/content/categories/new')).toBe('/unauthorized');
    expect(await open('/content/articles/a-1')).toBe('/unauthorized');
    expect(await open('/accounts')).toBe('/unauthorized');
    expect(await open('/settlements')).toBe('/settlements');
    expect(await open('/renewals')).toBe('/renewals');
  });

  it('sends an admin at /content to the articles, and /content/categories/new to the create page', async () => {
    signInAs('ADMIN');
    expect(await open('/content')).toBe('/content/articles');

    await open('/content/categories/new');
    expect(leafComponent()).toBe(CategoryCreateComponent);
  });

  it('opens the new-article page for /content/articles/new and the editor for an id', async () => {
    signInAs('ADMIN');
    await open('/content/articles/new');
    expect(leafComponent()).toBe(ArticleCreateComponent);

    await open('/content/articles/a-1');
    expect(router.url).toBe('/content/articles/a-1');
    expect(leafComponent()).toBe(ArticleEditorComponent);
  });

  it('sends a signed-out visitor at the editor to /login', async () => {
    expect(await open('/content/articles/a-1')).toBe(
      '/login?returnUrl=%2Fcontent%2Farticles%2Fa-1',
    );
  });

  it('lets every role open Change password', async () => {
    for (const role of ['ADMIN', 'TRAINER', 'TRAINEE'] as const) {
      signInAs(role);
      expect(await open('/change-password')).toBe('/change-password');
    }
  });

  it('opens the create page for /plans/new, not the details of a plan called "new"', async () => {
    signInAs('ADMIN');
    await open('/plans/new');

    expect(leafComponent()).toBe(PlanCreateComponent);
  });

  it('shows the not-found page for an unknown URL, signed in or not', async () => {
    await open('/no-such-page');
    expect(leafComponent()).toBe(NotFoundComponent);

    signInAs('ADMIN');
    await open('/trainees/1/nope');
    expect(leafComponent()).toBe(NotFoundComponent);
  });

  it('sets the document title to "<page> · The Index"', async () => {
    signInAs('ADMIN');
    await open('/plans/new');

    expect(TestBed.inject(Title).getTitle()).toBe(
      `${en.plans.create.title} · ${en.common.appName}`,
    );
  });
});
