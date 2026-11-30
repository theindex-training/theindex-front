# theindex-front

Angular SPA for The Index, a CrossFit gym app (admin/trainer management screens plus a trainee dashboard). The backend lives in the sibling repo `theindex-training/theindex-api`.

## Stack
- Angular 22 with standalone components, lazy `loadComponent` routes, functional guards/interceptor, and the new control flow (`@if`/`@for`)
- Angular 22 changed three defaults; the v22 migration pinned the old behavior, so keep it that way unless you mean to change it:
  - Components default to OnPush. Every existing component sets `changeDetection: ChangeDetectionStrategy.Eager`, because the pages mutate plain fields and call `detectChanges()` themselves. Give new components `Eager` too, unless they are built on signals.
  - `HttpClient` defaults to `fetch`. `app.config.ts` keeps the XHR backend with `withXhr()`.
  - A template `?.` on a missing value now yields `undefined` instead of `null`, as in plain JavaScript. The migration wrapped such reads in `$safeNavigationMigration(...)` to keep `null`; those wrappers were reviewed and removed, because no template here depends on the difference. Don't add the wrapper to new code; make the consumer handle both (e.g. a truthiness check).
- TypeScript ~6.0 (Angular 22 needs `>=6.0 <6.1`; strict, `strictTemplates`), SCSS, RxJS 7, `@angular/build` (esbuild) builder
- Tests: Vitest 5 + jsdom through `ng test` (`@angular/build:unit-test`); `src/test-providers.ts` gives every spec Transloco with the real language files (English)
- i18n: Transloco (`@jsverse/transloco`) + `@jsverse/transloco-messageformat` (ICU plurals), runtime switching between Bulgarian (default) and English. See "Internationalization".
- Editor.js 2.31 (`@editorjs/editorjs` with the header, list, quote and delimiter tools) for article bodies, only in the editor's lazy chunk. See "Content area".
- ngx-image-cropper 9 for profile photos, only in the My details chunk. See "Profile photos".
- Node 24 LTS (`.nvmrc`, Docker `node:24-alpine`; CI reads `.nvmrc`); production image is `nginx:alpine` serving `dist/theindex-front/browser`
- Lint and format, set up like theindex-api:
  - ESLint 10 flat config (`eslint.config.mjs`): `@eslint/js`, type-checked typescript-eslint, angular-eslint (TS, templates, template accessibility) and eslint-plugin-prettier. The comments in the config say why each rule is relaxed; keep the API's relaxations in step with it.
  - Prettier 3 (`.prettierrc`): the API's settings (single quotes, trailing commas, default printWidth 80) plus the `angular` parser for HTML. `.prettierignore` leaves Markdown, `docs/` and `.github/` alone.
  - `e2e/` and `playwright.config.ts` are type-checked by `tsconfig.e2e.json` (referenced from `tsconfig.json`, so ESLint's project service finds them).

## Commands
```bash
npm ci                       # install
npm start                    # ng serve on :4200, proxies /api -> http://localhost:3000
npm run build                # production build -> dist/theindex-front/browser
npm run watch                # dev build in watch mode
npx ng test --watch=false    # run unit tests once (`npm test` starts watch mode)
npm run e2e                  # Playwright E2E journeys (starts `ng serve` itself; API is mocked)
npm run lint:check           # ESLint (TS + templates, Prettier included) without fixing; fails on any error or warning (CI gate)
npm run lint                 # NOTE: runs eslint --fix and rewrites files
npm run format:check         # Prettier check of everything it formats, SCSS and JSON included (CI gate)
npm run format               # prettier --write .
npm run typecheck:e2e        # tsc over e2e/ and playwright.config.ts (CI gate)
```
For a working UI locally, also run theindex-api (`npm run start:dev` there, with Postgres) and log in as the seeded admin (`admin`/`admin` with the API's `.env.example`).

Known baseline (as of Nov 2026): build passes with no warnings, all `ng test` specs and E2E journeys pass, and `npm run lint:check`, `npm run format:check` and `npm run typecheck:e2e` are clean (0 errors, 0 warnings). Keep it that way; a failing spec or a new lint warning is a regression.

The whole repo was reformatted once in a reformat-only commit, listed in `.git-blame-ignore-revs` (`git config blame.ignoreRevsFile .git-blame-ignore-revs` to skip it locally; GitHub's blame skips it already).

## Testing (characterization tests)
We are adding characterization tests to a production app. The plan and its progress live in `TEST_PLAN.md`; anything a test reveals that looks wrong goes in `TEST_NOTES.md`.

**The spec is current production behavior.** Tests describe what the app does today, not what it should do.
- **Never change production code to make a test pass.** The one exception: adding `data-testid` attributes to templates.
- **If behavior looks like a bug,** test the current behavior anyway. Put a `// CHARACTERIZATION: possibly unintended` comment on the assertion and add an entry to `TEST_NOTES.md` (what happens, where, why it looks wrong, the spec that pins it). Fixing it is a separate, deliberate change.
- **When fixing a bug later,** first add (or flip) a test that reproduces it and fails, then fix the code, then update the `TEST_NOTES.md` entry.

**What to unit-test** (Vitest via `npx ng test --watch=false`, specs next to the code as `*.spec.ts`):
- Logic: services, guards, the interceptor, pipes, utils, i18n helpers, and components with real logic (payload building, validation, filtering, role checks, state after success/error).
- Not purely presentational components (chip, icon, status-dot, skeleton, empty-state, page-header, brand, list-row…). Their output is covered through the pages that use them and by E2E.
- Don't test Angular or libraries themselves (e.g. that `Validators.required` works); test our use of them.

**Mock only at boundaries:**
- HTTP: `provideHttpClient()` + `provideHttpClientTesting()` and `HttpTestingController`. Assert method, URL, query params and body; `verify()` in `afterEach`. Use the real services, interceptor, router and Transloco (already provided by `src/test-providers.ts`).
- Time: `vi.useFakeTimers()` / `vi.setSystemTime()` for anything that depends on "today" or the timezone.
- Storage: jsdom's real `localStorage`, cleared in `beforeEach`. Build JWTs with a helper that base64url-encodes a payload; never paste real tokens.
- Browser dialogs and media queries (`window.confirm`, `matchMedia`) may be stubbed with `vi.spyOn`.
- Don't mock our own services, guards or components to test another unit of ours. Navigation is checked through the real router (`provideRouter` with stub routes, then `router.url`), not a spied `navigate`.

**Every test must fail if the behavior it covers is broken.**
- "should create" and "renders without error" don't count on their own.
- Assert the observable outcome: the request sent, the URL navigated to, the value stored, the text or state shown.
- For P0/P1 items in the plan, break the code locally once (flip a condition, drop a field) and watch the test fail before committing.

**Shared test helpers** live in `src/testing/`:
- `jwt.ts`: `makeToken`, `signInAs`.
- `dom.ts`: `driver(...)` to type, select, submit and settle; `apiError(...)` for NestJS-shaped errors.
- `badges.ts`: `NOT_LAUNCHED_BADGES`, the answer of `GET /api/badges/me` before badges start (for specs of pages that show the badges card or section).
- `canvas.ts`: `recordingContext()`, a 2D context for specs (jsdom has none) that records the text drawn with its font and place.

They are plain TypeScript with no Vitest globals, because the app build type-checks them. Every spec runs in `Europe/Sofia` (set in `src/test-providers.ts`); for "today" logic, fake only `Date` at a time near midnight, so local and UTC dates differ.

**The app is zoneless.** Nothing re-renders after an async callback unless the code calls `detectChanges()`/`markForCheck()` or a signal changes. In component specs, `await fixture.whenStable()` after flushing HTTP, and assert on what the user would actually see. Where the component state and the DOM disagree, that is behavior to characterize (see `TEST_NOTES.md`).

**Pages that navigate away** (after a save, a generate, a delete) must be rendered through `RouterTestingHarness` with the page on its own route, as in `plan-edit.component.spec.ts`, not with `TestBed.createComponent`. Since Angular 21.2, `RouterLink` reads router-state signals that change on `NavigationEnd`, which schedules a tick. A page created outside the outlet is still alive at that tick, and the dev-mode check throws NG0100 for any field set without `markForCheck()`. In the app, the outlet destroys the page first.

**E2E selectors** (Playwright, see `TEST_PLAN.md`):
- Use only roles (`getByRole`), accessible names and labels (`getByLabel`), or `data-testid` (`getByTestId`).
- Never CSS classes, tag structure (`div > span:nth-child(2)`), or visible copy that is likely to change in a redesign.
- Accessible names come from the translation files. Resolve them with a helper that reads `public/i18n/en.json` by key, so a copy change doesn't break the test but a missing label does.
- Need a hook that has no role or label (a balance figure, a count)? Add a `data-testid` in the template. That is the only allowed production change; name it `<feature>-<thing>`, e.g. `cash-register-balance`.
- Mock the API at the network boundary (`page.route('**/api/**')`) with fixtures shaped like theindex-api responses, and assert the requests the page sends.

**E2E layout** (`e2e/`, Playwright, files named `*.e2e.ts` so `ng test` never picks them up):
- `e2e/support/fixtures.ts` gives every test:
  - `api`, an `ApiMock`: `api.on(method, path, response)` answers requests, and `api.calls()` / `api.last()` return what was sent. Any `/api` request without a rule fails the test. `GET /api/my-profile` (the navigation's avatar for trainees and trainers) is answered by default with `myProfile()` from `data.ts`, `GET /api/notifications/unread-count` (the shell's bell) with nothing unread, `GET /api/auth/google/config` with no client id (no Google button), and the dashboards' requests (`dashboardDefaults`: today's and tomorrow's trainings, the trainee's gyms, the renewals count, an admin's accounts and reports, badges not started yet) with nothing to show; a test's own rule wins.
  - `signInAs(role, claims?)` / `seedToken(token)`, which seed `localStorage` once per tab, so a reload or logout behaves as in real use.
  - `holidayGreeting` (an option, off by default): from Jan 1 to Jan 6 the сурвачка's modal wish is stored as seen unless a test turns it on (see "Holidays").
- The UI starts in English. `t(key, params)` and `tBg(...)` in `e2e/support/i18n.ts` give the shown text for a translation key.
- Response fixtures shaped like the API's DTOs live in `e2e/support/data.ts`.
- Pick viewports with tags: `{ tag: '@desktop' }` (1280×800), `'@mobile'` (390×844), or both. The browser runs in `Europe/Sofia` time.
- Locally, Playwright uses the Chromium in `PLAYWRIGHT_BROWSERS_PATH`; `@playwright/test` is pinned to match it. CI installs its own Chromium.
- Lessons from writing J1–J9:
  - **Requests:** `api.calls()` / `api.last()` read what has been sent so far. Right after a navigation, wrap them in `expect.poll(...)`.
  - **Lists render twice** (a desktop table and a phone list, one hidden by CSS). For text, use `getByText(...).filter({ visible: true })`; roles already skip hidden elements.
  - **Segmented controls** (filters, theme, language) use visually hidden radios. Click the option's text inside `getByRole('group', { name: <legend> })`, then assert `getByRole('radio', { name })`.
  - **Translated names:** landmark and dialog names are translated too. After switching to Bulgarian, find them with `tBg(...)` (or by role alone).
  - **Ambiguous labels:** `getByLabel` matches substrings and `aria-label`s ("Password" vs "Show password", "Trainer" vs "Trainer totals table"). Use `{ exact: true }`, or a role with a name.

## Folder structure
```
src/
  main.ts, index.html (fonts + pre-boot theme/language script), styles.scss (design tokens + base styles)
  environments/           # environment.ts / environment.development.ts (apiUrl: '/api'), imported as '@environments/environment'
  app/
    app.config.ts         # provideHttpClient(withInterceptors([authInterceptor])), provideRouter, provideI18n()
    app.routes.ts         # all routes; role restrictions via data: { roles: [...] } + roleGuard; title = translation key
    i18n/                 # LanguageService, Transloco setup, LocaleFormatService, UiMessage, enum labels, key tests
    pages/<feature>/      # one folder per feature: list, -create, -edit, -details, -delete components
    holidays/             # December, Christmas and New Year: the date windows, snow, the Advent calendar; see "Holidays"
    pages/notifications/  # /notifications, every role's notifications (the bell's "See all"); see "Notifications (in-app)"
    pages/home/           # /home: every role's dashboard (staff-dashboard; trainees get pages/trainee-dashboard); see "Dashboards"
    pages/workouts/       # workouts of the day (ADMIN, TRAINER): week list, workout form with PDF import, exercises/, benchmarks/ (the records catalogue); see "Workouts area"
    pages/exercise-library/ # the trainees' exercise library: the active exercises and an exercise's page; see "Exercise library"
    pages/badges/         # the trainees' badges (monthly challenges, achievements), the dashboard card, staff's view; see "Badges"
    pages/records/        # benchmarks and heavy lifts: leaderboards, a benchmark's page, the result form (everyone); see "Records"
    pages/schedules/      # weekly schedules: the Schedule tab (ADMIN, TRAINER) and a gym's weekly template (ADMIN); see "Schedules"
    pages/content/        # the public site's back office (ADMIN): articles/ (list, editor), categories/, media/ (picker); see "Content area"
    components/           # shared UI: navigation shell (main-layout, sidebar, tab-bar, nav-sheet, brand, theme-switch, language-switch, user-block, icon, navigation.ts), list page pieces (page-header, search-field, segmented-control, chip, avatar, status-dot, list-row, empty-state, skeleton-list), ui-button/input, trainee tables, ranked-list
    services/             # one service per API resource + auth.service, auth.interceptor, theme.service
    guards/               # authGuard, loginGuard, roleGuard
    utils/                # buildHttpParams, display/time formatting helpers
public/                   # static assets; brand/ holds the official logo PNGs; i18n/bg.json + en.json (bundled, not copied; see Internationalization)
```

## API conventions (how the app calls theindex-api)
- All HTTP goes through `HttpClient` in `src/app/services/*.service.ts`, built on `${environment.apiUrl}/<resource>` (e.g. `PlansService.baseUrl = '/api/plans'`). Components never build URLs themselves.
- Each service declares its own TypeScript interfaces for entities and payloads (`Plan`, `CreatePlanPayload`, `UpdatePlanPayload`). These mirror the API DTOs/entities by hand; nothing generates them.
- Methods follow the REST shape `list` / `getById` / `create` (POST) / `update` (PATCH) / `delete`/`deactivate` (DELETE). Build query strings with `buildHttpParams()` from `utils/http-params.util.ts`; it drops undefined/null/empty values.
- Auth: `AuthService.login()` posts to `/api/auth/login` and stores `accessToken` in `localStorage`. `authInterceptor` adds `Authorization: Bearer <token>` and on 401 logs out and redirects to `/login` (only the first 401 of the stored token, remembering the page; see "Return to the page after signing in"). Role, email and profile ids are decoded client-side from the JWT payload (`role`, `email`, `sub`, `trainerProfileId`, `traineeProfileId`, `setupRequired`).
- Roles are the strings `ADMIN`, `TRAINER`, `TRAINEE`. The API enforces them; `roleGuard` only gates navigation (trainees get redirected to `/my-profile`).
- Components subscribe directly, track `loading`/`errorMessage` fields, show `error?.error?.message` from API errors, and call `ChangeDetectorRef.detectChanges()` after async updates. Money arrives as integer cents (`priceCents`), formatted as EUR.

## Dashboards (`/home`)
Every role's start page (`AuthService.defaultRoute()`, `loginGuard`, and where `roleGuard` sends a trainee). `/home` has no role guard: `pages/home/home.component` renders the signed-in role's dashboard. `/my-profile`, the trainees' old start page, redirects to it.
- **Staff** (`pages/home/staff-dashboard.component`, ADMIN and TRAINER; the model is `staff-dashboard.ts`):
  - **Trainings today and tomorrow** (`SchedulesService.trainings`, theindex-api `GET /api/schedules/slots?from&to`): every active gym's trainings, drafts included (with a Draft chip), each with its status: Upcoming before its start, **Not registered** once started without attendance (warning bar), **Registered: N** once any attendance is saved for it (its gym, at its start; plus "N booked trainees not registered"). From the training's day on, **Register attendance** opens `/attendance/new` filled in with it (day, start, trainer, gym and `unregisteredTraineeIds`, as from the training's page), primary while not registered; **Details** opens `/workouts/schedule/:id`.
  - **Full schedule** (`dashboard-full-schedule`) in the section's heading row links `/workouts/schedule`, as the trainees' links `/schedule`.
  - A **Mine / All** switch when the token has a `trainerProfileId` (an admin's account can have one): Mine by default, kept in localStorage `dashboardTrainings`. Without one, all trainings and no switch.
  - **Admins only**, as warning notices above: accounts waiting to be connected (`GET /api/accounts?link=unlinked`, linking `/accounts`) and the report to finalize (`settlementToFinalize`: the oldest draft, once its period is over, linking to it).
  - **Shortcuts**: Schedule, Renewals (with "N to renew": used up + expired from `GET /api/subscription-renewals`), Register attendance (a training that isn't on the schedule), Settlements.
- **Trainees** (`pages/trainee-dashboard/`, "Home" in their nav):
  - **Your subscription** (`subscription-summary.ts`, the API's thresholds): trainings left on the active punch cards and/or days left on the latest time pass, coloured by level (OK; LOW: up to 2 trainings or 7 days; LAST: 1 training or ends today; NONE: no active subscription) with advice on renewing; with several, the one that lasts best decides.
  - **Your bookings** (`my-bookings`, `myBookings` in the component), between the subscription and the trainings, only while there are any: the trainee's own bookings of today and tomorrow in any gym (from the same answer as the trainings below), until each training ends (its start plus its training time's length), each with its day, time, gym · trainer, workout title once out, a Booked chip ("On now" once it started) and Details. Most people book a day at a time, so a booking made for later today stands out.
  - **Trainings today and tomorrow** (`BookingsService.trainings`, theindex-api `GET /api/bookings/trainings?from&to`): the chosen gym's (the gym control and `initialGymId` as on Schedule, kept in `scheduleGym`), plus the trainee's own bookings in other gyms (named with their gym). Book, Cancel booking and Details under the Schedule's rules (Book opens the confirmation; Cancel asks); "Full schedule" (`dashboard-full-schedule`, in the section's heading row) links `/schedule`.
  - Then the subscriptions table and the trainings calendar/list, as before.
  - Over the holidays the year in review (Dec 27 – Jan 10) and the Advent calendar (December) come first (see "Holidays").
- The training lists of both share `pages/home/dashboard-trainings.scss` (each component lists it in `styleUrls`).

## Badges (`/badges`, TRAINEE)
Monthly challenges and achievements in levels (theindex-api `badges`, `BadgesService`): earned from the trainee's attendance and bookings by the API, then **claimed** here (a reveal; nothing else changes). Nothing is earned before the API's launch day (2027-01-01); until then the page says when badges start and the dashboard card and staff section show nothing.
- **Page** (`pages/badges/badges.component`, "Badges" in the trainees' Account sheet with Stats, `award` icon): the badges **to claim** (Claim all), **this month's challenge** (the month's art, the personal target, a progress bar, what is left and the days left, the usual month it was set from), the **achievements** (each with its highest level, the count, progress to the next level and every level with its material, goal, share of trainees and a Claim button while unclaimed) and the **months** before this one (won or not). `badges-view.ts` is its pure model (`levelProgress`, `monthProgress`, `claimQueue`, `markClaimed`).
- **Claiming** (`POST /api/badges/me/:id/claim`, `/me/claim-all`) opens `app-badge-reveal`: a modal `<dialog>` in the nav's dark look showing the claimed badges one at a time (oldest first) with a swing-in and confetti (a fade with reduced motion), the material, what it was for, when it was earned and how many have it; Next / Done.
- **`app-badge-art`** (`components/badge-art`): a badge's picture. Uploaded art when the badge has some (`imageUrl`, coming with the admin PR), else a shield drawn in the level's material (`--badge-<material>-face|rim|ink`, the measure's icon and the level number) or the monthly palette (the month's number and year). Decorative; `locked` greys it out. Size with `--badge-size`.
- **Elsewhere:** the trainee dashboard's `app-badges-card` (`dashboard-badges`: badges to claim, else this month's challenge, linking `/badges`), staff's read-only `app-trainee-badges` on a trainee's page (`GET /api/badges/trainees/:id`: the month and each achievement's highest level), and the notifications `BADGE_EARNED`, `BADGES_EARNED` and `MONTHLY_CHALLENGE_STARTED`, which lead to `/badges`.
- Achievement names are English only (the admin's); what a measure counts is translated (`badges.measures.<MEASURE>.description|count`), materials are the `badgeMaterial` enum labels. Texts are `badges.*`. The E2E fixtures answer `GET /api/badges/me` and a trainee's badges with "not started" by default.

## Notifications (in-app)
Every role's in-app notifications (theindex-api `notifications`, `/api/notifications`, always the signed-in account's own). No email or push yet: Web Push (a service worker, VAPID keys, a manifest; on iOS only once added to the Home Screen) is a possible later channel.
- **What comes:** trainees: badges earned (one, or several at once) and a month's challenge with their target (see "Badges"), attendance registered (the training and what is left: trainings on the card, the pass's last day, or unpaid), a subscription sold to them, their time pass ending in up to 7 days, about to end (its last day, or the day before for a pass ending at 02:00), ended. Admins: a settlement report created and waiting, an account registered and waiting to be connected; both are marked read for every admin once the report is finalized or the account connected (the API does it). Trainers: none yet. The API stores a type and its `params`; the front writes the text in the reader's language.
- **`NotificationsService`** (root): `list(offset, limit)`, `markRead(id)`, `markAllRead()`, and `unread`, a signal every answer updates. `startPolling(destroyRef)` (called by `MainLayoutComponent`): asks `GET /api/notifications/unread-count` at once, every minute while the tab is visible, and once when the tab comes back (`visibilitychange` / `focus`, throttled to one).
- **`components/notifications/`:** `notification-view.ts` is the pure model: each type's icon, tone, title, text lines and link (`/home` for a trainee's, `/settlements/:id`, `/accounts/:id` for an admin's; an unknown type shows as a plain "Notification"), and `relativeTime` ("Just now", "5 min ago", "3 hours ago", then the date). `app-notification-list` renders them as links (unread ones with an accent bar, a dot and a hidden "Unread:"), testids `notification-<id>`. `app-notification-bell` (`notifications-bell`, its name says how many are unread, a badge up to "99+") sits in the sidebar's brand row (`variant="nav"`) and the phone's top bar. `app-notifications-panel` (`notifications-panel`, in the shell): a modal `<dialog>` with the latest 10, "Mark all as read" and "See all notifications"; the shell closes it on navigation.
- **Read:** a notification is read when it is opened (clicked: `POST /:id/read`, then it goes where it leads) or with "Mark all as read". Opening the panel or the page marks nothing. The service remembers what was read here (`isUnread`: the ones opened, and everything a list has shown when "Mark all as read" was used), so the panel and the page agree. Opening a notification or "See all" closes the panel itself, since a link to the current page doesn't navigate.
- **Page** (`/notifications`, every role, no nav item: the bell's "See all"): `pages/notifications/`, 20 at a time with "Show more" (kept 6 months by the API, so a short list), the count, "Mark all as read", the usual states. Texts are `notifications.*`.
- The E2E fixtures answer the unread count with 0 by default (every shell page asks).

## Holidays (`holidays/`)
The app dresses up for December, Christmas and New Year **by itself, from the date**: nothing is deployed or switched on for an occasion, and it comes back every year. Everything works from the gym's calendar day (Europe/Sofia, `sofiaDayKey`), read again every minute, so an open tab changes at midnight.
- **Windows** (`holiday-calendar.ts`, pure, unit-tested): December (snow) Dec 1 – Jan 6, Advent calendar Dec 1 – 31 (door N opens on Dec N; all 24 from Christmas Eve), Christmas Dec 20 – 27, year in review Dec 27 – Jan 10, New Year Dec 31 – Jan 2, сурвачка Jan 1 – 6. `active` (Dec 1 – Jan 10) is the season; `snowDepth` (0–1) grows to Christmas Eve and melts Jan 1 – 6.
- **`HolidayService`** (root): `state()`, `effectsOn()` / `setEffects()`, `effects()` (December and the effects on), `christmas()` (Christmas and the effects on), `snowIntensity()` (harder over Christmas), the opened Advent doors (`openDoor`, `canOpenDoor`), the day's gift (`giftDay`, `giftPage(role)`, `giftFound`, `openGift`), New Year's `newYear()`, `takeFireworksShow()` (once a day) and the сурвачка (`survachka()`, `survachkaOpen()`, `openSurvachka`, `closeSurvachka`), `reducedMotion()` (the OS setting) and `celebrate('book' | 'personalBest')`, which the three Book actions (dashboard, Schedule, the training's page) and the result form (a saved personal best) call: December's line with a puff of snow, Christmas's with confetti, New Year's with fireworks. While the effects are on it sets `data-holiday-snow` and `--holiday-snow-depth` on `<html>`.
- **Storage:** one localStorage key, `holidays` (`{ season, effects?: false, doors?, gifts?, show?, survachka? }`). It is deleted on the first visit outside Dec 1 – Jan 10, and a value from another season is never read: nothing is kept past the holidays, and next December starts with the effects on and every door closed. The privacy policy's browser storage paragraph says so.
- **Preview:** `?holidayDate=YYYY-MM-DD` in the address the app is opened with shows that day for the rest of the visit (any page, production too) and stores nothing.
- **What shows:**
  - `app-holiday-layer` (in the app root, so the sign-in page has it too): falling snow on a full-window canvas (`snowfall.ts`; ignores the pointer, `aria-hidden`, a few dozen flakes, stops while the tab is hidden), none with reduced motion; and a celebration's line (`aria-live`), with a puff of snow.
  - The **snow cap** on every page title (`app-page-header`, CSS only, from the `<html>` attribute), in `--snow-fill` / `--snow-edge`.
  - `app-holiday-switch` ("Holiday effects", a `role="switch"` checkbox on the nav shell): the sidebar footer and the phone sheet's Holidays section, Dec 1 – Jan 6 only. Off stops the snow, the caps, the celebrations and the Christmas decorations and gifts, not the Advent calendar.
  - **Christmas** (Dec 20 – 27): a Santa hat on the logo (`app-brand`), a string of lights along the top of the sidebar and the phone's top bar (`app-holiday-lights`), heavier snow, confetti for the celebrations, and a **hidden gift** a day (`app-holiday-gift`, next to every page title in `app-page-header`, shown only on the day's page: `GIFT_PAGES` by role, trainees' and staff's own pages). Opening it throws confetti and shows the day's greeting (`holidays.gift.greetings.d20`…`d27`); found, it is gone until the next day's. The Advent card says a gift hides every day. Colors: `--holiday-red`, `--holiday-red-dark`, `--holiday-green`, `--holiday-gold`.
  - **New Year** (Dec 31 – Jan 2): a short fireworks show once a day (`Snowfall.show`, rockets bursting in the `--holiday-*` colors; after the сурвачка's wish is closed; no rocket is queued while the tab is hidden, so none piles up for its return), a rocket now and then on the dashboard, gold sparkles on the logo and fireworks for the celebrations. **Сурвачка** (Jan 1 – 6): `app-survachka-dialog` (in the shell) opens by itself the first time the app is opened in the new year, effects on or off: the сурвачка taps the logo seven times, then the wish (`holidays.newYear.wish`, the gym's rhyme) and a line about the custom; closing it remembers it for the season. With the effects on, `app-survachka` stands by the logo in the shell (`app-brand [inShell]`), a still 44px button whose branch sways, and opens the wish again. Colors: `--survachka-wood`, `--survachka-popcorn`.
  - **Year in review** (Dec 27 – Jan 10, trainees only): `app-year-in-review` at the top of their dashboard, before the Advent calendar, effects on or off. It asks `TraineesService.getMyYearInReview(season)` (theindex-api `GET /api/trainees/me/year-in-review?year=`) and shows a card ("Your 2026", Play your year) only when the year had a training; a failed request leaves it out. Play opens a full-screen story (a modal `<dialog>` on phones, a card from 768px) in the navigation's dark look with the figures in `--holiday-gold`: trainings (and the first one), favourite hour, longest streak of weeks (from 2), coach of the year (their photo), strongest month, then the year in numbers. `year-in-review.ts` is its pure model (`yearSlides`, which leaves out what the year lacks, and the lines by count, time of day and streak). Next / Back, the arrow keys, and a tap on the left third (back) or elsewhere (forward); Done closes it. **Share your year** on the summary makes a 1080×1920 PNG in the browser (`year-share-image.ts`, pure drawing on a canvas in the nav tokens and `--holiday-gold`: the logo, "My 2026 at The Index", the trainings, the summary's rows (a long value gets its own line, shrinks, then is cut with "…"), the outro and the site's host) and hands it to the share sheet where the browser shares files (`navigator.share`, phones), else downloads it (`YearShareService`; closing the sheet is no error, a refused share downloads). The picture is made as soon as the summary shows (per year and language), because a phone opens the share sheet only shortly after the tap. Nothing is uploaded. Texts are `holidays.yearInReview.*`; nothing is stored. The E2E fixtures answer it with an empty year by default.
  - `app-advent-calendar`: everyone's dashboard (trainees at the top, staff after the trainings). 24 doors in a mixed-up order (`advent-doors.ts`: the door's kind, its `holidays.advent.doors.*` text and an optional link for the roles that can open it), today's highlighted, later ones locked ("Opens on…"), missed ones still open. A door swings open, then a modal `<dialog>` shows what is behind it.
- **Tests:** `src/test-providers.ts` gives every spec `HOLIDAY_CLOCK` (`holiday-clock.token.ts`) on a day outside the season, so no spec changes in December; holiday specs provide their own day. E2E journeys fix their own clock (J27). The E2E fixtures store the сурвачка's wish as seen from Jan 1 to Jan 6 (its modal dialog would cover every journey run on those days in CI); J27 opts out with `test.use({ holidayGreeting: true })`.

## Plans: TIME durations
A TIME plan lasts `durationDays` or `durationMonths` (calendar months), exactly one (theindex-api). The plan forms have Duration plus "Counted in" (Calendar months, the default, or Days); `pages/plans/plan-duration.ts` is its pure model (`durationOf`, `durationFields`, `planIncludes` for "1 month" / "30 days"). Create sends only the chosen field; edit sends both, the other as null. A month pass from Apr 14 ends May 14 at 00:00 Sofia (the API works out `endsAt` once, when it is sold); `endsAt` is exclusive, so every page shows a pass's **last day** instead (`utils/time-pass.util.ts` `timePassLastDay`: `endsAt` − 1 ms, Dec 22 for that pass): the subscriptions table, Register attendance's summary, Renewals and its reports, a settlement's waiting trainings and the trainee dashboard, whose days left count to it (0 = today is the last day), as the API's `daysLeft` does. Day passes sold from the form end at 02:00, so they keep their day.

## Renewals (`/renewals`)
ADMIN and TRAINER, in the People group after Trainees (the More sheet's People group on phones), and a dashboard shortcut. `pages/renewals/` shows `GET /api/subscription-renewals` (`SubscriptionRenewalsService`): active trainees who have had a subscription, in a Punch or Time tab (an `app-segmented-control`), each with a used up/expired section and an active one. The API decides the tab, the sections and the order (theindex-api `subscriptions/subscription-renewals.ts`); the page only formats them.
- A tab row of views (`?view=`, the entry replaced; scrolls sideways on phones): Renewals (default), **Not training** (`inactive`) and **No subscription** (`without`). The two are the attendance reports that were on the dashboard, now `app-attendance-report` (`attendance-report.component`, `kind` input): inactive trainees for the last 7/30/90 days (`GET /api/attendance/reports/inactive-trainees?skipDays=`) with their active subscription, and trainees without an active subscription (`GET …/reports/without-active-subscription`) with their last one. Texts are `renewals.reports.*`.

## Selling a subscription (`/trainees/:id/subscriptions/new`)
ADMIN and TRAINER, from **Sell a subscription** (`trainee-sell-subscription`) on a trainee's page, which has no sell form of its own. `pages/trainees/subscription-sell.component`, two steps on one page with nothing sold before the second (like Register attendance):
- **Choose:** plan (the active plans; `default-plan.ts` preselects the trainee's latest plan), start (today's local date) and paid amount (the plan's price, re-filled when the plan changes). `subscription-sale.ts` is its pure model (`currencyValidator`, `salePayload`, `todayString`).
- **Review** (`POST /api/trainees/:id/subscriptions/preview`, `SubscriptionsService.previewForTrainee`; theindex-api's `sale-coverage.ts` rule): the terms (a pass's last day, a card's trainings), the unpaid trainings it pays (`sale-covered`) and those that stay unpaid (`sale-uncovered`, a warning notice and a `saleUncoveredReason` chip: before the pass starts, after it ends, no trainings left on the card), or that there are none (`sale-no-unpaid`), and a card's trainings left (`sale-credits-left`). A punch card pays the oldest, whatever their day; a time pass only those inside its dates.
- **Confirm sale** sends exactly the reviewed body to `POST /api/trainees/:id/subscriptions`, then opens the trainee's page. **Back** keeps the choice.

## Settlements (`/settlements`)
The trainers' payout reports, ADMIN and TRAINER (`pages/settlements/`, `SettlementsService`). They are **automatic** (theindex-api `settlements`): the API creates one per half month (1st–15th, 16th–last day, Sofia dates) at 04:00 the day after, as a DRAFT; nobody creates or deletes one, so the list has no create or delete action and `/settlements/new` redirects to the list.
- **List** (`settlements.component`): every report, latest period first, with its period, when it was created and its status (Draft / Final chip). The empty state explains when reports appear.
- **A report** (`settlement-details.component`): status, period, created and finalized times; a notice while it is a draft (it is worked out from the attendance as it is now; for admins, what finalizing does). Then the trainer totals (`GET /api/settlements/:id` lines: total, trainings, the part **carried over** from earlier periods, punch / time, waiting), and two tabs (an `app-segmented-control`, each option with its count): the **paid trainings** (`/:id/allocations`; a carried-over one has an "Earlier period" chip) and the period's trainings **waiting** for a later report, with why (`waiting`: not paid yet, a time-based pass that ends after the period (with its end date), or in a later report). The admin's trainer filter (above the tabs) re-requests the allocations and filters the waiting list.
  - **Paging** (`app-pagination`, see "Paging long lists"): paid trainings a page at a time from the API (`offset`/`limit`, 50 by default; production reports have thousands), waiting ones cut in the browser (`pageSlice`; the report gives them all). `?tab=waiting`, `?page=`, `?size=` and `?trainer=` are in the address (defaults left out, the entry replaced), so going back from a trainee returns to the same rows. Another tab, size or trainer starts on page 1; a page past the end shows the last one. While the next page loads, the shown rows stay (`aria-busy`). A page of paid trainings that fails keeps the rows shown (dropped when it was another trainer's), with "Try again"; the count and the controls stay on the page shown.
- **Finalize** (ADMIN, a DRAFT): `window.confirm` names the period and the total paid out of the cash register, and says attendance in the period then can't be added or deleted; then `POST /:id/finalize` and the report reloads as stored. The API refuses (409, shown as it comes) before the period is over and while an older report is a draft; trainers see drafts too, without the button.
- What a report pays is the API's business (each training once, to its trainer, once its value is known: PUNCH from the purchase, TIME when the pass ends; unpaid trainings wait); the page only shows it.

## Cash register (`/cash-register`)
ADMIN only (`pages/cash-register/`, `CashRegisterService`, theindex-api `cash-register`). The balance (`cash-register-balance`), a manual IN / OUT form (amount in euros sent as cents, optional notes) and the transactions, newest first, with what each was (a trainee's purchase with a link to them, a settlement's period) and the balance after it.
- **Paged** by the API (`GET /api/cash-register?offset&limit`, 50 by default; every transaction ever made would otherwise come at once) with `app-pagination`, as on a settlement's paid trainings (see "Paging long lists"): `?page=` / `?size=` in the address (defaults left out, the entry replaced), the shown rows kept while the next page loads (`aria-busy`), a page past the end shows the last one, the range as the count ("51–100 of 4,812 transactions"). Every answer carries the balance too. A failed later page keeps the rows with a danger notice and "Try again"; only a failed first load replaces the page.
- After a manual transaction is saved the page shows the first page again (the new one is the newest), with the new balance.
- **Deleted subscriptions:** deleting a subscription (a trainee's details page, ADMIN and TRAINER) takes its sale back out (theindex-api `SUBSCRIPTION_REVERSAL`; 409 when the register holds less, shown as it comes), so the confirmation names the amount when it was paid for (`confirmDeletePaidSubscription`). The sale stays in the list with "Deleted on …" (`sourceDetails.deletedAt`), and the reversal shows the same buyer and plan.

## Paging long lists
Lists that can grow without bound are paged with **numbered page controls**, not infinite scrolling: people page through records to check them (a settlement's payouts), go back from a row's link to where they were, and see the total. `components/pagination/`:
- `app-pagination` (presentational): First, Previous, the numbered pages with gaps (`pageItems`: first, last, the current page and one on each side, always 7 items once there are more than 7 pages), Next, Last, and "Per page" (25 / 50 / 100 / 200, **50 by default**). Inputs `label` (the nav's translated name, e.g. "Paid trainings pages"), `total`, `page` (from 1), `pageSize`; outputs `pageChange`, `pageSizeChange` (the page then goes back to page 1). Phones show "3 / 97" between the arrows instead of the numbers. Nothing shows while the whole list fits on 25 rows. Texts are `common.pagination.*`.
- `pagination.ts` is its pure, unit-tested model: `pageCount`, `clampPage`, `pageOffset` (the API's `offset`), `pageRange` (for "51–100 of 4,812 rows"), `pageSlice` (a page of a list the browser has), `pageItems`, and `parsePage` / `parsePageSize` for `?page=` / `?size=`.
- How a page uses it (reference: `settlement-details.component`; `cash-register.component` is the same with one list): keep `page` and `size` (and the list's filters) in the query, replacing the entry (`replaceUrl`) so Back leaves the page rather than stepping through pages; subscribe to `queryParamMap` (the page is reused); ask the API with `offset`/`limit` where it pages (cancel the previous request), else `pageSlice`; keep the shown rows while the next page loads; show the range as the list count. When a page fails, keep the rows shown (unless a filter changed: they would pass for the new filter's), show the error with "Try again" (`.notice--retry`), and keep the count and the controls on the page whose rows are shown (`shown…Page` / `shown…PageSize`; paging from them uses that size), while the address and "Try again" keep the page asked for.
- The API pages with `offset`/`limit` and answers `{ total, limit, offset, rows }` (settlement allocations, up to 500), or, for the cash register, `{ balanceCents, total, limit, offset, transactions }`. Articles and media use `page`/`pageSize` with "Show more", which suits a picker and a short back-office list.

## Accounts and self-registration
People create their own accounts; an admin connects each one to a trainee or trainer profile (theindex-api `POST /api/auth/register`, `/api/accounts`, `/api/my-profile`).
- **Register** (`/register`, `pages/register/`, public, `loginGuard`, outside the shell; linked from the sign-in card): the login layout (it reuses `login.component.scss`) with a wider card. Full name, email, password + confirmation, phone (required), gym subscription, preferred gym (the active ones from the public `GET /api/auth/register/options`, `RegistrationService`), Instagram / Facebook / TikTok (a handle or a link) and a **required consent** checkbox (personal data and emails: `acceptTerms`), with a link to the privacy policy under it (`/privacy`, in a new tab so the form stays; first-login setup has it too). On success the card says the account waits for an admin; no token is stored. Never a nickname.
- **Privacy policy** (`/privacy`, `pages/privacy/`, public: no guard, outside the shell, signed in or not): the GDPR policy of the app (the controller В.С. Груп ЕООД, the data, purposes and legal bases, who sees what, processors, retention, browser storage, rights), text in `privacy.*` of both language files, with a dark top bar (logo and language switch) and a reading column. Linked from the sign-in page, the consent checkboxes of Register and the first-login setup, and Google sign-in's consent screen (`https://app.theindex.training/privacy`). When the text changes, update `PRIVACY_POLICY_UPDATED` in `utils/privacy-policy.ts` (shown as "Last updated"). When a feature starts storing or sharing new personal data, update the policy in the same PR.
- **Sign in**: the API answers 403 while an account isn't connected; the login page shows `auth.login.notLinked` for any 403 (translated, not the API's English). After a sign-in, trainees and trainers whose token has `setupRequired` go to `/account-setup`, the others to their start page (`AuthService.defaultRoute()`); only admins still get the old `password-status` check (→ `/change-password` while the seeded password is in place).
- **Sign in with Google** (theindex-api `POST /api/auth/google`): a shortcut into the account whose email is the Google account's (Gmail or Google Workspace only), never a new account; every role, and the password keeps working. `app-google-sign-in-button` (`components/google-sign-in-button`, under the login form) asks `GET /api/auth/google/config` for the client id (`GoogleSignInService`); with none (the API has no `GOOGLE_CLIENT_ID`) or when Google's script can't load, nothing shows. Otherwise it loads Google Identity Services (`accounts.google.com/gsi/client`) once, initializes it in popup mode (no One Tap) and lets Google draw its own button (the page's language and theme, redrawn on a switch) after an "or" divider, with a hint. The credential goes to `AuthService.loginWithGoogle`, and from there it is the password login (setup, `returnUrl`, the admin's seeded password). The API's `error` codes are translated (`auth.login.google.*`: `GOOGLE_NO_ACCOUNT`, `GOOGLE_EMAIL_NOT_ACCEPTED`, `GOOGLE_TOKEN_INVALID`, 503 unavailable), a 403 is `notLinked` as for the password, anything else is shown as it comes. Unit specs stub `window.google` (`login-google.component.spec.ts`); E2E (J25) serves a fake script in its place, and the fixtures answer the config with no client id by default.
- **Return to the page after signing in** (`utils/return-url.util.ts`): whatever sends a signed-out person to the login page remembers where they were going as `/login?returnUrl=<path>`: `authGuard` and `roleGuard` (the address being opened, e.g. a shared link or a bookmark) and `authInterceptor` on a 401 (the current page, e.g. an expired session). Once signed in, the login goes there instead of the start page (`AuthService.defaultRoute()`); `loginGuard` does the same for someone already signed in. A token with `setupRequired` goes to `/account-setup?returnUrl=…` first, and the saved setup goes on there; an admin with the seeded password still changes it first (then the dashboard). `safeReturnUrl` keeps only this app's paths (`/…`, never `//host` or `/\host`) and never the sign-in pages (`/`, `/login`, `/register`, `/account-setup`, `/unauthorized`), so nothing loops or leaves the site. Register never carries it: the "Create an account" link drops it, and a new account waits for an admin anyway. Signing out on purpose (the user block, Unauthorized, account setup's Sign out) goes to the plain `/login`.
- **First-login setup** (`/account-setup`, `pages/account-setup/`, `AccountSetupService`, theindex-api `/api/account-setup`): an account an admin created (via a trainee's or trainer's "Manage account"), or an older one that never gave consent, fills in the Register form before anything else, prefilled with what the admin entered (`GET`): name, email, a new password + confirmation (only while `passwordChangeRequired`: the admin's password is still in place), the contact fields (gym subscription for trainees only) and the required consent. It is outside the shell with the login layout (it reuses `login.component.scss` and `register.component.scss`), `authGuard` only, with Sign out. Saving (`POST`) answers a token without the claim; the service stores it (`AuthService.useToken`) and the page goes to the start page. The shell has `setupGuard` as `canActivate` and `canActivateChild` (the token's `setupRequired` claim), and `authInterceptor` sends any 403 with `error: 'ACCOUNT_SETUP_REQUIRED'` to `/account-setup` (a token issued before the claim existed). Never a nickname.
- **Accounts** (`/accounts`, ADMIN, "Accounts" in the Manage group, `pages/accounts/`, `AccountsService`): a list page with the Not connected (default) / Connected / All filter (`?link=` on the API) and a client-side search (name, email, phone, profile name; `accounts.ts`). `/accounts/:id` shows the account, its consent and what they registered (social profiles linked through `socialProfileUrl`), then, while it isn't connected (and isn't an admin): **Connect to a profile** (Trainee / Trainer, then **Existing profile** (the default, loaded with the page: most people have a profile before they register) or New profile; existing ones are the active profiles without an account, with `suggestProfiles` (same phone, or a shared name word) in a "Suggested" group first). With Existing profile, only the list shows until a profile is picked (`showFields`); then the fields, the differences and Connect appear. The form starts from what the person registered and fills the gaps from the picked profile (`linkFormValues`). Where both have a value and they differ (`profileDifferences`: case and spaces in a name, phone separators and "@" before a handle don't count), a warning notice counts the fields and each field shows the profile's value under it (`app-field-difference`, "In the profile: …" with **Use it**, which puts it in the field; the note goes once the field holds it). It sends every field as the admin left it (`linkPayload`; trainers never get `gymSubscriptionId`). After connecting it shows the profile with a link to it. **Delete permanently** (behind `window.confirm`) only while not connected, then back to the list.
- **My details** (`/my-details`, TRAINEE and TRAINER, linked from `app-user-block` before Change password; admins have no link; the user block lists its actions one per line with an icon, in the sidebar and the sheet): name and email shown fixed ("ask an admin"), then phone (required), gym subscription (trainees only), preferred / primary gym and social profiles; `PATCH /api/my-profile`. The consent date is shown when there is one.
- **Profile photos** (theindex-api `/api/my-profile/photo`; nobody is asked for one at registration): the first panel of My details is `app-profile-photo` (`pages/my-details/profile-photo.component`): the photo (or initials), then Upload a photo / Choose another photo, Adjust the crop and Remove photo (`window.confirm`). A picked file is checked first (JPEG, PNG or WebP, up to 15 MB: `profile-photo.ts`), then opens in **ngx-image-cropper** (a square, quarter turns with Rotate left/right, keyboard: arrows move, Shift + arrows resize). Save sends the picture with the square (`PUT`, multipart: `file` plus `x`, `y`, `width`, `height`, `rotation`); Adjust fetches the kept picture with the token (`GET .../original`, a blob), draws the saved square on it once the cropper is ready (`cornersFromCrop`) and sends only the square (`PATCH`). The square is sent as **fractions of the turned picture** (`cropFromImagePosition`: the cropper's `imagePosition` over the turned picture's size from `imageLoaded`), and the API cuts the photo itself; the API answers `{ url (512 px), thumbnailUrl (128 px), crop, updatedAt }`. The cropper box takes the picture's proportions (`--photo-aspect`) under a max height, since the cropper only fits a picture into a box of definite height. Its frame uses the `--nav-text-strong` / `--nav-accent` tokens, light in both themes, because it sits on any photo.
  - **Where photos show:** `app-avatar` takes `photoUrl` and shows the photo instead of the initials (and the initials again if the image fails to load). The navigation's `app-user-block` shows the signed-in trainee's or trainer's photo, else their **name's** initials, from `MyProfileService.current` (a signal loaded once per account by `loadCurrent()` and updated by every photo change, so the new photo shows at once); admins (no profile), and everyone until it loads, get the email's initials. **Every** `app-avatar` gets a `photoUrl`, and every `app-list-row` with an `avatarName` an `avatarPhotoUrl`, so a person with a photo never shows as initials anywhere:
    - Leaderboard rows (`app-leaderboard-list`, so every Records list), the Trainees and Trainers lists (table and phone rows), a trainee's details page, Register attendance (the trainee list, and the summary, which looks the photo up in that list by `traineeId`), Attendance history (`entities.trainees`), Renewals, a training's booked trainees (`/workouts/schedule/:id`), the Accounts list (`profile.photoUrl` of the connected profile) and a settlement's trainer lines (looked up in the trainers list).
    - `TraineeProfile.photoUrl` and `TrainerProfile.photoUrl` are optional: only the list and `/:id` answers carry them. The other types have it as `string | null`.
    - A new avatar must get its photo too: take it from the API's `photoUrl` (ask theindex-api to add it where it's missing), or look it up in a trainees/trainers list the page already loads.
- **The nickname is internal to staff.** Trainees never see or set it: not on Register, not on My details. Only the admin's connect form (and the existing staff pages) has it.
- Shared pieces: `components/contact-fields/` (`app-contact-fields`: phone, gym subscription, home gym and social profiles as `.form-row`s; `contact-form.ts` is its pure model, '' = none, empty sent as null; a stored value missing from the options stays selectable as "no longer offered"; `differences` shows a profile's other values; each social profile is on its own line with the network's logo (`app-social-icon`, monochrome Simple Icons glyphs), a **warning, never an error**, when it doesn't look like a profile on that network, else its address with an "Open" link (new tab) so the person can check it; the existence of a profile can't be checked), `utils/social-profile.util.ts` (each network's handle rules and profile links: `checkSocialProfile`; `normalizeSocialProfile` turns a profile link into "@handle" on blur and in `contactValues`, keeps Facebook id / share and TikTok short links without their query, and only trims anything else), `components/field-difference/`, `utils/contact.util.ts` (the API's phone rule, `socialProfileUrl`) and `components/social-links/` (social profiles as `.detail-list` rows, used on the trainee and trainer details pages).

## Workouts area (`/workouts`)
The workouts of the day, for ADMIN and TRAINER (every `workouts/...` route has `roleGuard` + `data: { roles: ['ADMIN', 'TRAINER'] }`). Trainees see the workout of a training they open from their Schedule (see "Bookings"), never these pages. One nav item ("Workouts", Training group, in the More sheet on phones; Schedule has its own item, see "Schedules"); `app-workouts-nav` (`pages/workouts/workouts-nav.component.ts`) is the Schedule / Workouts / Exercises / Benchmarks tab row under the header of the list pages (Schedule: see "Schedules"; Benchmarks: see "Records"). Deliberately simple (theindex-api's model): a workout is a day, an optional name, a required plain-text summary (line breaks kept) and an ordered list of exercises. Several workouts may share a day (regular, competitors, skills...); only their name tells them apart.
- **Week list** (`/workouts`, `WorkoutsService` → `/api/workouts?from&to`): Monday to Sunday, a day at a time; each workout shows its summary (`[textContent]` with `white-space: pre-line`, so its line breaks show) and its exercises as chips, linked to their YouTube video when they have one. An empty day links to `/workouts/new?date=`, and a day that has workouts ends with "Add another workout" (the same link), since a day can have several. The Workouts tab matches `/workouts` with any query (`IsActiveMatchOptions` with `queryParams: 'ignored'`), so it stays current with `?week=`. `?week=YYYY-MM-DD` (any day of the week) picks the week, and the page follows the parameter when only it changes (the page is reused, so it subscribes to `queryParamMap`).
- **Workout form** (`/workouts/new`, `/workouts/:id/edit`, one component, `workout-edit.component`): day, name, summary (a textarea), then the exercises: an ordered list (move up/down, remove) and "Add an exercise" (a select of the active exercises not listed yet, plus Add). An inactive exercise a saved workout uses stays, marked Inactive. Delete is a button on the edit page behind `window.confirm`.
  - `workout-form.ts` is the form's model, pure and unit-tested: the controls, `normalizeSummary` (the API's normalization, so the length check matches), `fillFromWorkout` / `fillFromDraft` and `workoutPayload`. The list (`ListedExercise[]`) lives in the page, not in the FormGroup.
  - **From a PDF**: "Choose a PDF" posts the file to `/api/workouts/import-pdf` (which reads only the RX column) and fills the day, name, summary and list; no workout is saved until the form is submitted, and Save and Delete are off while the PDF is being read. A movement the catalogue lacks is listed as "from the PDF" with **Create** (`ExercisesService.create`) or **Same as… + Link** (`ExercisesService.addAlias`: the PDF's spelling becomes one of that exercise's other names, so the next PDF finds it); saving waits until none is left or they are removed. The API's warnings are shown as they come (English).
  - **Source PDF**: the API keeps the imported PDF (private: CrossFit's lesson plans are never public) and answers its `sourcePdf`; the page sends its id as `sourcePdfId` with the workout. The import panel shows the workout's source PDF (the saved one, or the last one imported, "kept once you save it"), and "Open the PDF" fetches it with the token (`WorkoutsService.sourcePdf`, a blob from `/api/workouts/source-pdfs/:id`) into a tab opened in the click, like the article Preview; the object URL is freed on the next open and when the page is left. A new import replaces the source; one the API could not keep (its warning says so) clears it. Headless Chromium has no PDF viewer, so in E2E the tab gets the PDF as a download.
- **Exercises** (`/workouts/exercises`, `ExercisesService` → `/api/exercises`): a list plus one create/edit page (`exercise-edit`; the id in the route decides), with delete on the edit page behind `window.confirm`. Fields: name, other names (comma-separated), optional description and YouTube link, active. The list filters on the client (name or alias, status) and links each exercise's video (new tab). `utils/youtube.util.ts` checks the link with the API's rules, and the API stores it as `https://www.youtube.com/watch?v=<id>`. The starter catalogue (the API's) has crossfit.com's movements with their videos and no descriptions, plus the gym's own.

## Schedules (`/workouts/schedule`, `/gyms/:id/schedule`)
The gyms' weekly training schedules (theindex-api `schedules`). A training ("slot") is a day, a training time (`/api/training-times`) and a trainer, so attendance can later start from it. `SchedulesService` covers both parts.
- **Weekly template** (`/gyms/:id/schedule`, ADMIN only; "Open the weekly template" on the gym details page, shown to admins): the gym's usual week, Monday to Sunday, no dates. `pages/schedules/schedule-template.component`.
- **Schedule** (`/workouts/schedule`, ADMIN and TRAINER): its own nav item (Daily group) and phone tab, and the first tab of `app-workouts-nav` (Schedule, Workouts, Exercises, Benchmarks). The Workouts item `excludes` it, so only Schedule is current there. `pages/schedules/schedules.component`.
  - A gym control (`app-segmented-control` with `[translateLabels]="false"`, since the labels are gym names; hidden with one gym) and the week bar of the Workouts page. `?gym=` and `?week=` (any day) are in the address; without `?gym=`, the gym picked last on this device (localStorage `scheduleGym`, `schedule-gym.ts`), else the first active gym.
  - A week the API hasn't got (`week: null`) is never created automatically: the page shows the template's size and "Create a draft from the template" (`POST /api/schedules`). A gym without a template, or a week that is over, gets an explanation instead (admins get a link to the template).
  - A new week is a **draft** (`week.status: 'DRAFT'`) that trainees don't see: the page says so in a warning notice (`schedule-draft`) and is edited as usual (add, edit, remove). A sticky bar after the days (`publish-bar`, like Register attendance's save bar, above the tab bar on phones) holds **Discard draft** (`DELETE /api/schedules/:weekId`, then the template offer again) and **Publish week** (`POST /api/schedules/:weekId/publish`; trainees see the week and can book from then on, for good). Both ask with `window.confirm`; Publish is off while a training's form is open. A published week shows a one-line "Published" hint (`schedule-published`) instead.
  - Days before `editableFrom` (today and earlier, gym-local, from the API) are read-only: no Edit, Remove or Add.
  - Each training shows "N booked" and, once attendance is saved for it, an "N attended" chip (`schedule-attended-slot-<id>`; the API's `attendanceCount`: its gym and start, whoever the trainer). A day with attendance shows its total next to its title (`schedule-attended-day-<date>`, "N attendances": the trainings' counts added up, so someone who trained twice counts twice; trainings sharing a start share their attendance, so each start counts once: `dayAttendance` in `schedule-days.component`).
- **A training's page** (`/workouts/schedule/:id`, ADMIN and TRAINER, `schedule-training.component`, `GET /api/schedules/slots/:id`): every training of a created week, today and past days included, has a Details icon link (`users`) before Edit / Remove (`app-schedule-days` `[showDetails]`; a template has none). The page shows the day, time, gym and trainer, then the trainees in two tabs (an `app-segmented-control`, each option with its count; `?tab=attended|booked`, the entry replaced): **Attended** (the API's `attendees`: attendance saved at the training's gym and start, whoever the trainer, as the dashboard counts it; walk-ins get a "Didn't book" chip; what is left now) and **Booked** (who booked it). It opens on Attended once anyone's attendance is saved, else on Booked. Both in the API's order (unpaid, last, low, then by name), each an `app-list-row` linking to `/trainees/:id` with its plan and a chip of what is left: on the second line on phones, at the end of the row from 768px. On Booked, the figures are **projected** ("If they come", "N left after it", explained in a notice) until attendance is saved for the training (same trainee, gym and start), then "Attendance saved" and what is left now; while anyone's attendance is saved, the others get a "Not registered" chip (they may have skipped it). Last comes the training's workout exactly as trainees see it (`app-training-workout`, see "Bookings"), with its own empty state when none is chosen. "Back to the schedule" returns to the training's gym and week.
- **Register attendance from a training:** from the training's day on, the page links to `/attendance/new?date&time&trainer&gym&trainees` (the start as HH:mm; the booked trainees who are active and not saved yet). Register attendance uses each value only when it offers it (active trainer, gym and trainees, a listed training time; the gym then stays when the trainer changes), ticks the trainees, says so in a notice, and saves nothing before the usual review. Saved that way, the attendance's `trainedAt` is the training's start, which is how the API recognizes it.
- Both pages render `app-schedule-days` (`schedule-days.component`, presentational: days with their trainings in the API's order, Edit / Remove icon buttons and "Add a training"; the page keeps which form is open and saves) and the inline `app-schedule-slot-form`: training time (the list, or "New training time…" with start and end; hours that already exist reuse that training time, new ones are created by the API on save, and the form says which), trainer (active ones, plus the slot's own if inactive) and, in a real week, the day's workout (optional). `schedule-slot-form.ts` is its pure model; a change sends only the fields that changed (`changedSlotFields`), so a slot keeps an inactive trainer. Remove asks with `window.confirm`. After a save the page reloads the schedule (and the training times when one may have been created).

## Exercise library (`/exercises`, TRAINEE)
The exercise catalogue as trainees read it (theindex-api `GET /api/exercises`, `/:id`: trainees get the active exercises only, an inactive one is 404). "Exercises" is a trainee nav item and tab right after Schedule (`dumbbell` icon). `pages/exercise-library/`:
- **List** (`exercise-library.component`): `GET /api/exercises?active=true`, the staff Exercises page's search and count, no status filter and no create action. The table and phone list are `app-exercises-table` (`components/exercises-table`), shared with the staff page (`/workouts/exercises`), which passes `[showStatus]="true"` for its Status column and the dimmed rows with an Inactive chip. Rows open `/exercises/:id`.
- **An exercise** (`exercise-detail.component`): the name as the title, its other names, the video (`app-exercise-video`: the thumbnail, then the youtube-nocookie player in the page) and the description (`white-space: pre-line`), or a note that the coaches haven't written one. "Back to the exercises" returns to the list.

## Records (`/records`, everyone)
Benchmark workouts (Fran, Murph, Cindy...) and heavy lifts (1RM), on which trainees and trainers log their own results, with leaderboards everyone sees (theindex-api `benchmarks`, `BenchmarksService`). Unrelated to the workouts of the day. Nobody validates results. "Records" is a trainee tab and a staff nav item (after Workouts; in the More sheet on phones). `pages/records/`:
- **Records page** (`records.component`): an `app-segmented-control` with Benchmarks / Heavy lifts / Mine (`?tab=lifts|mine`; Mine only for people with results of their own: `canLogResults` in `records-access.ts`, a trainee's or trainer's profile in the token, an admin only when linked). Each benchmark or lift is an `app-benchmark-card` (`GET /api/leaderboards?kind=`): how it is scored, its movements, the top 5 of the Rx and Scaled lists (one list for a lift, which is never scaled), the person's own best and place, See all and Log a result. A card nobody is on is one line. A client-side search by name or movement. Mine lists the person's results, newest first, with Scaled / Personal best chips, each with Edit (the result form with `?from=mine`) and Delete (`window.confirm` naming the benchmark and day; the row goes at once and the list is asked for again without the skeleton, since another result may become the personal best). On phones the two buttons sit on their own line under the score.
- **A benchmark's page** (`/records/:id`, `benchmark-detail.component`): for beginners, its description (`white-space: pre-line`) and its movements with their descriptions and videos (`app-exercise-video`); then the whole Rx and Scaled leaderboards (`GET /api/benchmarks/:id/leaderboard`) and the person's own results with Edit and Delete (`window.confirm`). Admins get a delete button on every leaderboard row (the person's next best takes its place). An inactive one says so and offers no logging.
- **Result form** (`/records/:id/log`, `/records/:id/results/:resultId`, `result-edit.component`; `result-form.ts` is its pure model): the day (today by default, never later), the score in the benchmark's terms (minutes + seconds for time, or "Not finished within the time cap" + reps done; rounds + extra reps; reps; kg in steps of 0.5), Scaled (benchmarks only) and an optional note, whose hint asks how it was scaled when Scaled is ticked. It sends every score field, the other types' as null, so an edit replaces the whole score. Saving (and the back link) goes to the benchmark's page, or to the Mine tab when the form was opened from it (`?from=mine`).
- `app-leaderboard-list` (`leaderboard-list.component`) is the ranked list both pages use: rank, name (never a nickname) with You / Coach chips, day, note, score; the own row tinted. In a narrow list the score moves under the name (container query).
- `score-format.ts`: scores as text ("4:26", "Time cap + 80 reps", "12 rounds + 5 reps", "102.5 kg") and how something is scored ("For time · Time cap 10:00"), translated, with the locale's numbers. Score types and kinds are the `scoreType` and `benchmarkKind` enum labels.
- **The catalogue** (ADMIN and TRAINER): the Benchmarks tab of `app-workouts-nav` (`/workouts/benchmarks`, `pages/workouts/benchmarks/`): a list (kind filter, search, results count) and one create/edit page (`benchmark-edit`, `benchmark-form.ts`). The kind is chosen once: a benchmark has a score type (for time, AMRAP, max reps), an optional time cap in whole minutes (for time only), a required description and an ordered list of movements (add, move, remove, like the workout form); a heavy lift has one movement and an optional description. With results, the score type is fixed and Delete is refused (the page says so; make it inactive instead). The API seeds the classics (the Girls, a few Hero workouts, the usual lifts) into an empty catalogue.

## Bookings (`/schedule`, TRAINEE)
Trainees book trainings of the weeks staff created (theindex-api `/api/bookings`, `BookingsService`; always their own). "Schedule" is a trainee nav item and tab (Home, Schedule, Exercises, Records, then Account, which holds Stats). `pages/trainee-schedule/`:
- The gym control (from `GET /api/bookings/gyms`, since trainees can't list gyms) and the week bar, with `?gym=` / `?week=` and the remembered gym as on the staff Schedule. A week not created yet says it isn't out.
- Each training shows its time, trainer, workout title, how many booked (never who), a green bar and "Booked" chip when it is the trainee's, and **Details**, a link to its page. While the API's `canBook` says so it also has **Book** (primary), which books it in one click and opens the confirmation. A booked training also has **Cancel booking** in the list while `canCancel` says so (booking closes 30 minutes before, cancelling 1 hour before); otherwise "Booking closed" / "Too late to cancel", and no note once it started. Cancel asks with `window.confirm`. A failed action shows the API's message and reloads the week.
- **Training page** (`/schedule/:id`, `trainee-training.component`, `GET /api/bookings/trainings/:id`): the workout's title as the page title (else "Training"), a Booking panel (day, time, gym with its address, trainer, count, the trainee's booking, then Book or Cancel booking under the same rules, and Add to Google Calendar once booked; Book opens the confirmation, Cancel's answer only updates the booking fields) and the workout: its summary (`white-space: pre-line`) and its exercises in order with their descriptions and videos, or "isn't out yet" when the training has none. Trainees get a day's workout from 20:00 the day before (the API's rule: until then it answers `workout: null` and gives `workoutReleasesAt`), so before that moment the empty state says when it comes out. The workout section is `app-training-workout` (`pages/trainee-schedule/training-workout.component`, testids `training-workout`, `training-workout-summary`, `training-exercise-<id>`), shared with the staff's training page, which passes its own empty-state text. "Back to the schedule" returns to the training's gym and week. `app-exercise-video` shows a video as its YouTube thumbnail and a play button, replaced by a youtube-nocookie.com player when played (so no players load up front), plus "Open on YouTube".
- **Booking confirmation** (`/schedule/:id/booked`): where both Books lead. It is the training's page itself (`trainee-training.component`, route data `confirmation: true`), so it shows everything the training's page does and links to nothing that shows the same: "You're booked" as the title and a success notice while the trainee is booked; after a Cancel there it is the plain training page (Book again stays on it); opened when the trainee isn't booked, a notice says so. The training's page shows the gym's `address` under its name (the API's `GET /api/bookings/trainings/:id` gives it, with `endsAt`).
- **Add to Google Calendar** is on the training's page (the confirmation included) while the trainee is booked and it hasn't started: `app-google-calendar-button` (`components/google-calendar-button`), in **Google's own button style** (the `--google-button-*` tokens, Google's colors for light and dark, mixed-case label, the Google Calendar mark from `public/brand/google-calendar.svg`), not a `.btn`, because people know it from other sites. Its link (`training-calendar.ts`, built on the pure `google-calendar.ts`) opens Google Calendar's event template in a new tab: "CrossFit training" in the page's language, the start and end in UTC, the gym's address (else its name) as the place, and "Group instructor: <trainer>", the workout's name once it is out and a link to the training's page as the description. The template can't set reminders: the calendar's own default notifications apply (the hint under the details says so).
- **Add to Apple Calendar** sits after it under the same conditions, when the training has a `calendarToken` (the API gives one while booked): `app-apple-calendar-button` (`components/apple-calendar-button`), in Apple's button style (the `--apple-*` tokens: black in light mode, white in dark, the system font, mixed case) with a tile showing the training's weekday and day, as Apple's Calendar icon shows the date (decorative, `aria-hidden`). Apple Calendar has no web template like Google's: the link is the API's `.ics` file (`BookingsService.calendarFileUrl`: `/api/bookings/calendar.ics?token=<calendarToken>&lang=<page language>`), which an iPhone or iPad offers to add to Calendar and a Mac opens in Calendar; it carries a reminder 30 minutes before. A plain link in the same tab, followed without the login, so the token is its key (theindex-api `calendar-token.ts`). Booking again on the confirmation reloads the training, for the new token. The hint under the details (`traineeTraining.calendarHint`) explains both buttons.
- Staff: week slots show "N booked" when there are bookings. Remove refuses a booked training with a notice (no request; the API refuses too), and the API refuses a new training time for one (shown in the form).

## Home gyms
A trainee's optional **preferred gym** and a trainer's optional **primary gym** (theindex-api `preferredGymId` / `primaryGymId`) are set on the trainee and trainer create/edit forms with `app-home-gym-field` (`components/home-gym-field`: loads the gyms itself, offers the active ones plus the profile's own if inactive, '' is none and is sent as `null`). They are the default gym everywhere a page picks one:
- Schedule pages (`schedule-gym.ts` `initialGymId`): `?gym=` first, then the home gym (a trainer's from the active trainers list and the token's `trainerProfileId`; a trainee's from `preferred` in `GET /api/bookings/gyms`), then the gym picked last on the device, then the first.
- Register attendance: the selected trainer's primary gym (when active), else the first gym; until a gym is picked by hand it follows the trainer select.

## Content area (`/content`)
The back office of the public site `theindex.training` (the sibling repo `theindex-training/theindex-web`; its `docs/decision-record.md` is the reference for the content features and their backlog).
- ADMIN only: every `content/...` route has `roleGuard` + `data: { roles: ['ADMIN'] }`, and the "Content" nav item (Manage group) has `roles: ['ADMIN']`.
- `/content` redirects to `/content/articles`. `app-content-nav` (`pages/content/content-nav.component.ts`) is the Articles / Categories tab row under the header of both list pages.
- **Articles** (`pages/content/articles/`, `ArticlesService` → `/api/articles`):
  - The list asks the API for everything: the status filter (`Live`/`Offline`… labels are `content.articles.list.filter.*`, shorter than the enum labels so four fit at 320px), the search (draft title, debounced 300 ms) and 20 rows a page with "Show more". Rows show the draft title and open the editor.
  - "New article" (`/content/articles/new`) asks for a title, because the API creates a draft with one, then opens the editor with `replaceUrl`.
  - The editor (`/content/articles/:id`) is **full screen, outside the shell**: a top-level route after the shell (so the shell's `content/articles/new` matches first) with `authGuard` + `roleGuard` and `canDeactivate: [leaveEditorGuard]`. It lives in its own lazy chunk with Editor.js; keep anything that imports Editor.js out of the route table (that is why the guard is in `leave-editor.guard.ts`).
  - Layout: a top bar (back, save status, Preview, Publish), the title and the body, and a settings panel (status, address, last saved, slug before the first publish, excerpt, categories, featured image, SEO title and description, then the Publishing section) on the right from 1024px, below the text on phones.
  - **Lifecycle** (backlog item 11, `ArticlesService` `publish` / `unpublish` / `discardDraft` / `delete` / `createPreviewToken`):
    - The main button reads Publish (draft), Publish again (unpublished) or Update (published; disabled while the site already shows the draft). It saves what is left first (`autosave.save()`), then publishes that revision; a field with an error or a failed save publishes nothing. A 400's `message` array is listed under the top bar; other errors show as they come. `applyLifecycle()` keeps "unpublished changes" when the draft moved on while publishing.
    - Preview saves first, then opens `${environment.publicSiteUrl}/preview?token=…`. The tab is opened in the click (`window.open('', '_blank')`, `opener` cleared) so it isn't blocked as a pop-up; it gets its address when the token arrives, and is closed on an error.
    - Discard changes (when the draft differs from the site), Unpublish (while published) and Delete permanently (otherwise) sit at the end of the settings panel, each behind `app-confirm-dialog` (`pages/content/confirm-dialog.component.ts`: a modal `<dialog>`, Cancel first and focused; Escape and the backdrop answer no). Discard rebuilds the form and Editor.js from the answer; delete goes back to the list without the leave guard asking.
    - `environment.publicSiteUrl` is `https://theindex.training` in production and `http://localhost:4321` (theindex-web's dev server) in development; it also builds the "View on site" links.
  - **Autosave** (`editor/draft-autosave.ts`): about 2 s after the last change (`AUTOSAVE_DELAY` token), only the changed fields (the body only when `blocksKey()` differs from the last saved blocks: Editor.js also reports changes that leave the text as it was), one request at a time, each with the `baseRevision` the last answer gave. Text is trimmed, empty optional fields go as `null`, and a field over its limit waits with its error (`article-form.ts` has the API's limits) while the rest is saved. A 409 stops it until "Reload the article"; other errors keep the changes for "Try again". Leaving saves first and asks (`window.confirm`) when that fails; `beforeunload` asks while anything is unsaved.
  - **Editor.js** (`editor/block-editor.component.ts`): only the blocks the API accepts. `editor-tools.ts` trims the list tool (no checklists, start numbers or counter types) and the quote tool (no alignment), and has our own image and video tools, which store `{ mediaId, caption }` and `{ service: 'youtube', videoId, caption }` directly (the image comes from the media picker; a video from a pasted YouTube link or the toolbox's link field, with its thumbnail from `i.ytimg.com`). `article-content.ts` maps stored content to the editor's data (the list `meta`) and back; the round trip is lossless. Editor.js's own UI text comes from `content.articles.blocks.*`, and a language switch rebuilds the editor around the current content. Its light-only styles are mapped onto the tokens in `block-editor.component.scss` (`ViewEncapsulation.None`, every rule under `.block-editor`).
  - In unit tests the real Editor.js runs in jsdom once `window.matchMedia` exists (stub it); it watches a new block for edits only after an idle callback and batches its change events for 400 ms. Wait for `requestIdleCallback` before editing, then poll for the save (`HttpTestingController.match()` takes what it returns, so keep it); fixed sleeps fail under the full suite's load. In E2E, wait for `requestIdleCallback` before typing "/" in a new block.
- **Media picker** (`pages/content/media/media-picker.component.ts`, `MediaService` → `/api/media`): a modal `<dialog>` whose `open()` resolves with the chosen image or null. Library (newest first, "Show more", select then "Use this image") or upload (JPEG, PNG or WebP; alt text required, 1–250 characters; the new image is used at once). Used by the featured image and the image block. jsdom has no `showModal()`, so specs stub it.
- **Categories** (`pages/content/categories/`, `ArticleCategoriesService` → `/api/article-categories`): list, create, edit and delete pages. There is no details page: a row opens the edit page, which links to the delete page. Create and edit share `category-form.ts` (validators with the API DTO limits, payload building) and `app-category-fields`.
  - Name 1–60 characters. The slug ("page address", `/articles/category/<slug>` on the site) is optional on create (the API makes it from the name) and required on edit. The order is optional on create (the API puts it last).
  - The API answers 409 for a taken name or slug, and for a slug change while published articles use the category; those messages are shown as they come.

## How this repo relates to theindex-api
- The API serves everything under `/api` (Swagger at `/api/docs` when running locally). Dev: `proxy.conf.json` forwards `/api` to `localhost:3000`. Prod: the nginx image only serves static files plus the SPA fallback; `/api` routing to the API container comes from the `docker compose` setup on the VPS (`/opt/theindex`), which is in neither repo.
- If you need an endpoint or field that doesn't exist, the change belongs in theindex-api first. Keep service interfaces in sync with the API's DTOs/entities, and flag cross-repo changes to the user.

## Design system ("Chalk & Iron")
The app is being redesigned in phases. Phase 1 added tokens, fonts and theming. Phase 2 replaced the header with the navigation shell (sidebar on desktop, tab bar + sheet on mobile). Phase 3 redesigned the Trainees list and extracted the list page pattern below. Phase 4a applied it to the other list pages, 4b covered create/edit/details/delete pages and Register attendance, and 4c covered the trainee-facing pages, auth pages and dashboard. Phase 5 was a consistency pass over the whole app. Every page now uses the design system.

**Direction:** bold and athletic, fitting a CrossFit gym. Condensed uppercase headings, chalk-white (light) or near-black (dark) backgrounds, one red accent taken from the logo, flat surfaces (no gradients), generous touch targets (44px minimum).

### Tokens
All tokens are CSS custom properties defined in `src/styles.scss` (global, so they don't count toward component style budgets). Color tokens have a light and a dark value; the theme is selected by `data-theme="light|dark"` on `<html>`.

| Token | Use for | Light | Dark |
|---|---|---|---|
| `--bg` | page background | `#F2F1EE` | `#0E0E0D` |
| `--surface` | cards, inputs, header | `#FFFFFF` | `#191917` |
| `--surface-2` | subtle fills: table headers, chips, hovers | `#E9E7E1` | `#26261F` |
| `--text` | primary text | `#121211` | `#F2F1EE` |
| `--muted` | secondary text, labels | `#5A5954` | `#A3A19A` |
| `--border` | decorative dividers and card outlines | `#DCD9D2` | `#2D2C29` |
| `--border-strong` | form-control borders (≥3:1 against surface) | `#8A8880` | `#6E6C66` |
| `--accent` | primary buttons, focus rings, active indicators (fills, not text) | `#800000` | `#EE4238` |
| `--on-accent` | text/icons on `--accent` | `#FFFFFF` | `#0E0E0D` |
| `--accent-soft` | tinted backgrounds (selected nav, secondary buttons, badges) | `#F3E3E1` | `#331412` |
| `--accent-text` | accent-colored text and links | `#800000` | `#FF7A70` |
| `--accent-border` | borders on `--accent-soft` elements | `#DCAAA6` | `#6B2420` |
| `--success` / `--success-soft` / `--success-border` | paid, active, linked | `#256B3A` / `#E2F0E5` / `#A9D3B3` | `#7BD69A` / `#16301F` / `#2C5A3A` |
| `--warning` / `--warning-soft` / `--warning-border` | caution notices | `#8A4A00` / `#FBEFD5` / `#EDCB8A` | `#F2BE5C` / `#33270F` / `#5E4718` |
| `--danger` / `--danger-soft` / `--danger-border` | errors, unpaid, destructive actions | `#B42318` / `#FCE8E6` / `#F1B4AC` | `#FF8F84` / `#3A1714` / `#6B2A24` |
| `--on-danger` | text on a solid `--danger` fill | `#FFFFFF` | `#1A0D0B` |
| `--nav-bg` / `--nav-text` / `--nav-text-strong` | the dark "iron" navigation shell (same feel in both themes) | `#121211` / `#B5B3AC` / `#F2F1EE` | `#070707` / `#A3A19A` / `#F2F1EE` |
| `--nav-surface` | hover/active items, tiles and the theme switch track on the nav shell | `#262622` | `#1C1C1A` |
| `--nav-border` | dividers on the nav shell (decorative) | `#3A3934` | `#2D2C29` |
| `--nav-accent` | accent marks on the nav shell: active marker, focus outline. `--accent` is too dark on `--nav-bg` in light mode | `#FF4A3D` | `#FF4A3D` |
| `--scrim` | backdrop behind modal sheets/dialogs | `rgba(18,18,17,.55)` | `rgba(0,0,0,.65)` |
| `--google-button-bg` / `--google-button-hover` / `--google-button-border` / `--google-button-text` | Google's own button colors, only for `app-google-calendar-button` (people recognise it) | `#FFFFFF` / `#EEEEEE` / `#747775` / `#1F1F1F` | `#131314` / `#262627` / `#8E918F` / `#E3E3E3` |
| `--apple-button-bg` / `--apple-button-hover` / `--apple-button-text` | Apple's button colors, only for `app-apple-calendar-button` | `#000000` / `#333336` / `#FFFFFF` | `#FFFFFF` / `#E8E8ED` / `#000000` |
| `--apple-tile-bg` / `--apple-tile-border` / `--apple-tile-red` / `--apple-tile-text` | the Calendar date tile on that button (decorative) | `#FFFFFF` / `#FFFFFF` / `#FF3B30` / `#1D1D1F` | `#FFFFFF` / `#D2D2D7` / `#FF3B30` / `#1D1D1F` |
| `--snow-fill` / `--snow-edge` | the holidays' snow: title caps and flakes (decorative; the edge outlines the snow on light pages) | `#FFFFFF` / `#A9B6C3` | `#EEF1F4` / `#7D8A97` |
| `--holiday-red` / `--holiday-red-dark` / `--holiday-green` / `--holiday-gold` | Christmas and New Year, decorative: the hat on the logo, the lights, the gift, the confetti and the fireworks | `#D93A2F` / `#9E1B13` / `#2F8F57` / `#E3A92B` | the same |
| `--survachka-wood` / `--survachka-popcorn` | New Year, decorative: the сурвачка's branch and popcorn | `#7A4A24` / `#FFF8E6` | the same |
| `--badge-<material>-face` / `-rim` / `-ink` (chalk, rope, rubber, iron, bronze, silver, gold, diamond) | an achievement level's shield drawn by `app-badge-art` (decorative; ink is the icon and number on the face) | the same in both themes | |
| `--badge-month-face` / `-rim` / `-ink` / `-accent`, `--badge-sheen` | a monthly badge drawn without its art (the 2027 artwork's palette) and the shield's highlight | `#131416` / `#F1ECE2` / `#F1ECE2` / `#C61F2D`, `rgba(255,255,255,.55)` | the same |
| `--shadow-sm` / `--shadow-md` | card lift / popovers and menus | | |

Pairing rules (all checked at ≥4.5:1 for text):
- Text colors: `--text`, `--muted`, `--accent-text`, `--success`, `--warning`, `--danger` on `--bg`, `--surface`, `--surface-2` or their own `-soft` token.
- Don't use `--accent` for text; it fails 4.5:1 on `--surface-2` in light mode. Use `--accent-text`.
- On a solid `--accent` fill use `--on-accent`; on solid `--danger` use `--on-danger`. Never hard-code `#fff`.
- `--border` is decorative (about 1.4:1). Inputs, selects and other control outlines use `--border-strong`.

Other scales:
- **Spacing** (4px base): `--space-1` 4px, `-2` 8, `-3` 12, `-4` 16, `-5` 20, `-6` 24, `-8` 32, `-10` 40, `-12` 48, `-16` 64.
- **Radii:** `--radius-sm` 8px, `--radius-md` 10px (inputs), `--radius-lg` 12px (buttons), `--radius-xl` 16px (cards), `--radius-pill` 999px.
- **Type:** `--text-xs` 12px, `--text-sm` 14, `--text-base` 16, `--text-lg` 18, `--text-xl` 22, `--text-2xl` 28, `--text-3xl` 36, `--text-4xl` fluid 40–56px for page titles. `--heading-tracking` (0.02em) for headings, `--label-tracking` (0.08em) for uppercase labels and buttons.
- **Interaction:** `--touch-target` (44px), `--focus-ring` (box-shadow ring for fields), `--transition-fast`.
- **Control heights:** `--control-height` (3rem) for inputs, selects and form buttons, including `ui-input` and `ui-button`. `--control-height-lg` (3.25rem) for search fields and the page header action.

### Brand
- **Logos** (official artwork, transparent PNG, cropped to the badge, 640×270, about 10 kB each) in `public/brand/`, served at `/brand/…`:
  - `the-index-logo-red.png`: red badge, black lettering. This is the one the app uses, in both themes and on the nav shell. `app-brand` (sidebar, mobile top bar, Not found / Unauthorized) and the Login panel show it.
  - `the-index-logo-grey.png`: grey badge with red speckles. Not used in the UI yet; keep it for places where the red one clashes.
  - `google-calendar.svg`: Google's Google Calendar mark, for `app-google-calendar-button` only. Third-party artwork: keep it as Google draws it.
- **Icons:** `public/favicon.ico` (16/32/48) and `public/apple-touch-icon.png` (180, logo on the nav black) are generated from the red logo. There is no square version of the mark yet, so at 16px it reads as the red badge; replace both if one arrives.
- Show the logo as an `<img>` with `width="640" height="270"` (so the space is reserved before it loads) and size it with CSS `height`. Give it an accessible name: `alt="The Index"`, or `alt=""` when the surrounding link already has an `aria-label`, as in `app-brand`.
- **Logo colors:** red `#800000`, lettering black `#000000`, grey `#999999`. The light-theme `--accent` and `--accent-text` are the logo red; the other theme colors are tuned for contrast. Don't redraw the logo in CSS or use these values directly; use the image and the tokens.

### Fonts
- **Sofia Sans Condensed** 600/700 (`--font-heading`): headings, buttons, uppercase labels. Always uppercase with `--heading-tracking` or `--label-tracking`.
- **Sofia Sans** 400/500/600 (`--font-body`): everything else.
- Both need full Cyrillic. The app used Barlow / Barlow Condensed until the i18n work, but Google Fonts serves them without Cyrillic, so Bulgarian fell back to a system serif. Sofia Sans keeps the condensed, DIN-like look (its Latin is very close to Barlow) and was designed in Sofia: its lowercase Cyrillic uses the Bulgarian letterforms (in both UI languages, so Bulgarian names look the same everywhere). Any replacement font must have Cyrillic; check the `cyrillic` subset on Google Fonts.
- Loaded from Google Fonts in `src/index.html` with `display=swap`. The production build inlines the font CSS (`optimization.fonts`), so `npm run build` needs network access to fonts.googleapis.com.

### Base styles (in `src/styles.scss`)
- `h1`–`h6` use the heading font, uppercase, 700/600 weight. `a` uses `--accent-text`.
- `input`, `select` and `textarea` get surface background, `--border-strong` border, `--radius-md` and a 44px min height. Checkboxes and radios use `accent-color: var(--accent)`.
- Every `button` has a 44px min height. Style buttons and button-like links with `.btn` variants; the old per-page `.button` classes are gone.
- Focus: `:focus-visible` gets a 2px `--accent` outline with a 2px offset. Fields use `border-color: var(--accent)` plus `box-shadow: var(--focus-ring)`. Don't remove focus styles without replacing them.
- Shared form components `components/ui-button` and `ui-input` are already built on the tokens. Prefer them to one-off styles. Checkboxes use the `.form-field--check` pattern; there is no checkbox component.

### Theming
- `ThemeService` (`services/theme.service.ts`) has three modes: `light`, `dark`, `system`. The default is `system`, which follows `prefers-color-scheme` and reacts live to OS changes. It exposes `mode()` and `resolvedTheme()` signals plus `setMode()` and `cycleMode()`. Explicit choices are stored in `localStorage` under `theme`; choosing `system` clears the key.
- An inline script in `src/index.html` applies the theme before Angular boots, so the wrong theme never flashes. If you change the storage key or mode values, update both places.
- Because the theme depends on an attribute set at runtime, critical-CSS inlining is turned off in `angular.json` (`optimization.styles.inlineCritical: false`). With it on, only the light tokens would be inlined, and dark mode would flash light. Keep `styles.scss` small, since it is render-blocking.
- `ThemeSwitchComponent` (`components/theme-switch`) is the Light / Dark / Auto segmented control, built from native radios so arrow keys work. It lives in the sidebar footer and the mobile sheet, and is styled for the nav shell.
- `LanguageSwitchComponent` (`components/language-switch`) is the БГ / EN control built the same way. It sits under the theme switch in the sidebar footer, in its own "Language" section of the mobile sheet, and (with `[compact]="true"`) in the top-right corner of the Login brand panel.

### Navigation shell (`components/main-layout`)
- **Data:** `components/navigation/navigation.ts`. Item labels are translation keys (`nav.*`). `buildNavigation(role)` returns the sidebar's `groups` (`NavGroup`: an id, a heading key and items), the mobile `tabs`, the sheet's groups (`sheetGroups`: the groups' items that aren't tabs) and the sheet's label. To add a page to the nav, add a `NavItem` to the group it belongs to (with `roles` if it is restricted) and an `icon`. It is covered by `navigation.spec.ts`. Role filtering only shapes the UI; routes still need `roleGuard` + `data.roles`.
- **Staff groups**, by what people do: **Daily** (Dashboard, Schedule, Register attendance, Attendance history), **People** (Trainees, Renewals), **Training** (Workouts, Records), **Money** (Settlements, Cash register) and **Manage** (`nav.groups.*`, `nav.manage`). Trainees have one group without a heading (Home, Schedule, Exercises, Stats, Records, Badges).
- **The current page** is worked out from the URL (`isItemActive`, the layout passes `url` to the sidebar, tab bar and sheet): an `exact` item matches its own page only, any other its pages too except those it `excludes` (Workouts excludes `/workouts/schedule`). Not `routerLinkActive`, which can't exclude.
- **Desktop (≥ 1024px):** `app-sidebar`, a sticky `--nav-bg` column with brand, the groups with their headings, theme and language switches and `app-user-block`. The active item gets `--nav-surface` plus a small `--nav-accent` marker, and `aria-current="page"`.
- **Mobile (< 1024px):** a compact sticky top bar with `app-brand`, plus `app-tab-bar`, fixed to the bottom and padded for `env(safe-area-inset-*)` (`viewport-fit=cover` is set in `index.html`).
  - Staff tabs: Home, Schedule, Register (accent square, the primary action), Trainees, More (what staff use daily; Settlements, used twice a month, is in the sheet).
  - Trainees: Home, Schedule, Exercises, Records, Account. Stats and Badges are tiles in the Account sheet, so the Account tab shows as active on them. They have no primary action, so no accent tab.
  - The last tab opens `app-nav-sheet`, a native `<dialog>` opened with `showModal()`. It contains the remaining items as tiles, the theme and language switches and account actions. It gets focus containment and Escape for free, closes on backdrop tap, on navigation and when the window grows to desktop, and returns focus to the tab. The More/Account tab shows as active when the current page lives in the sheet.
  - Page content gets bottom padding for the tab bar, so it never ends up underneath it.
- The breakpoint is in two places: `main-layout.component.scss` and `DESKTOP_QUERY` in `main-layout.component.ts`.
- **Icons:** `app-icon` renders inline Lucide-style SVG strokes (24px grid, 2px round strokes, `currentColor`, `aria-hidden`). Size them with `--icon-size`. To add an icon, add a name to `IconName` and an `@case` with the path data. Don't use icon fonts or emoji.
- **Accessibility:**
  - A "Skip to content" button is the first tab stop and focuses `<main>`. It is a button because `href="#…"` would navigate with `<base href="/">`.
  - Nav landmarks are labelled "Main"; only one is rendered per breakpoint.
  - Focus outlines on the nav shell use `--nav-accent`.
- **Global helpers in `styles.scss`:**
  - `.visually-hidden` hides content visually but keeps it for screen readers.
  - `html:has(dialog[open])` locks page scroll while a modal dialog is open.

### List page pattern (reference: `pages/trainees/trainees.component.*`)
Every list page follows the Trainees page; phase 4a applied it to Plans, Gyms, Gym subscriptions, Trainers, Training times, Attendance history, Settlements and Cash register. Copy its template structure:

```html
<section class="page-stack">
  <app-page-header title="Plans" subtitle="One line about the page." [action]="{ label: 'New plan', link: '/plans/new' }" />

  <div class="list-toolbar">
    <app-search-field class="list-toolbar__search" label="Search plans" [value]="term" (valueChange)="term = $event; applySearch()" />
    <app-segmented-control label="Status" [options]="statusOptions" [value]="filter" (valueChange)="filter = $event; load()" />
    <p class="list-toolbar__count" aria-live="polite">{{ shown }} of {{ total }} plans</p>
  </div>

  @if (loading) { <app-skeleton-list label="Loading plans" /> }
  @else if (errorMessage) { <app-empty-state tone="danger" title="Couldn't load plans" [message]="errorMessage"> <button class="btn btn--secondary" (click)="load()">Try again</button> </app-empty-state> }
  @else if (!items.length) { <app-empty-state icon="…" title="No plans yet" message="…"> <a class="btn btn--primary" routerLink="/plans/new">New plan</a> </app-empty-state> }
  @else if (!filtered.length) { <app-empty-state title="No matches" …> <button class="btn btn--secondary" …>Clear search</button> </app-empty-state> }
  @else {
    <div class="data-table-wrap responsive-table" tabindex="0" role="region" aria-label="Plans table"> <table class="data-table">…</table> </div>
    <ul class="list-card responsive-list" aria-label="Plans"> <li><app-list-row …/></li> </ul>
  }
</section>
```
- **Breakpoints:** at 768px and up, show the table. Below 768px, show the `list-card` of `app-list-row`s. The global `.responsive-table` / `.responsive-list` classes do the toggling, so list pages usually need no SCSS of their own. The create action is a header button at 1024px and up, and a floating "+" below that, where the tab bar shows.
- **Data:** keep loading and filtering in the page component; these pieces are presentational only. A segmented filter that maps to an API param keeps calling the existing load method.
- **Only the controls a page already has:** don't add search or filters while restyling. Plans has a status filter but no search, and Training times has neither.
- **Rows with their own actions** (delete, an inline link) can't be an `app-list-row`, which is a single link:
  - A link row plus one button: `li.row-with-action` holding the `app-list-row` and an `.icon-btn` (no page uses it at the moment; settlements did until their reports became automatic).
  - Anything richer: `li.record` with `.record__main` and `.record__aside`. Examples: attendees and transactions.
- **Destructive row actions:** an `.icon-btn.icon-btn--danger` with an `aria-label` that names the item, e.g. "Delete the result of 12 Nov 2026".
- **Errors after something is already loaded** (e.g. a failed delete): show a `.notice.notice--danger` above the list instead of replacing it.
- **States:** there are always four:
  - loading → `app-skeleton-list`
  - error → `app-empty-state tone="danger"` with "Try again"
  - empty → `app-empty-state` with the create action, or "Show all" when a filter caused it
  - no search matches → `app-empty-state` with "Clear search"
  - Hide the count when nothing is loaded.

**Components** (all standalone in `components/`, presentational, built on tokens):

| Component | Use |
|---|---|
| `app-page-header` | `title`, `subtitle`, optional `back: { label, link }` (a "← Back to …" link above the title) and optional `action: { label, link }`. It renders the desktop button and the mobile FAB. With a FAB, `<main>` gets `--fab-clearance` bottom room via a global rule, so the last row isn't covered. |
| `app-search-field` | Search input with icon and its own 44px clear button (the native one is hidden). Takes `label` (visually hidden, required) and `placeholder`; use `[value]` + `(valueChange)`. |
| `app-segmented-control` | Single choice built on native radios (announced as a group, arrow keys work). Takes `label` (legend, required), `options: SegmentedOption[]`, `[value]` + `(valueChange)`. |
| `app-chip` | Uppercase label. `tone`: `accent` (e.g. gym card), `neutral` (e.g. Inactive), `success`, `warning`, `danger`. |
| `app-avatar` | The person's photo (`photoUrl`), else their initials (first + last word) in a rounded square. Takes `name`, `photoUrl` and `muted`; size and look with `--avatar-size`, `--avatar-radius`, `--avatar-bg`, `--avatar-color`, `--avatar-font-size`. It is decorative, so always show the name as text. |
| `app-status-dot` | Dot + text label. `tone`: `success`, `warning`, `danger`, `neutral`. The text carries the meaning. |
| `app-list-row` | Mobile row; the whole row is one link. Inputs: `link`, `title`, `titleSuffix` (muted), `avatarName`, `avatarPhotoUrl` (the avatar's photo), `dimmed`. Slots: `[listRowMeta]` for the second line and `[listRowTrailing]` for a chip. Dimmed rows use `--muted` text instead of opacity, so contrast stays ≥4.5:1. |
| `app-empty-state` | Icon, title, message, and actions in the default slot. `tone="danger"` uses the alert icon and `role="alert"`. |
| `app-exercises-table` | The exercise catalogue's table (from 768px) and phone list: `exercises`, `link` (a row's route), `label` (caption), `linkLabel` (the chevron column's hidden name) and `showStatus` (Status column, Inactive chips). Used by the staff Exercises page and the trainees' library. |
| `app-pagination` | Page controls under a long list (First, Previous, numbers, Next, Last, Per page). `label`, `total`, `page`, `pageSize`, `(pageChange)`, `(pageSizeChange)`. See "Paging long lists". |
| `app-ranked-list` | Top-N card (Stats): `title`, `subtitle`, `items: { label, value }[]`, `unit`. It shows rank, label and count, plus a proportional bar that is `aria-hidden`. |
| `app-google-calendar-button` | "Add to Google Calendar" in Google's button style (`--google-button-*` tokens, Google Calendar mark), a link to `href` (an event template) in a new tab. Not a `.btn`: it follows Google's look on purpose. |
| `app-apple-calendar-button` | "Add to Apple Calendar" in Apple's button style (`--apple-*` tokens) with a date tile (`weekday`, `day`), a same-tab link to `href` (an `.ics` file). Not a `.btn`: it follows Apple's look on purpose. |
| `app-skeleton-list` | Loading placeholder rows (`rows`, `label`). Announces `label` through `role="status"`; the blocks are `aria-hidden`. |
| `app-trainee-trainings` | A trainee's trainings section (My profile and trainee details): heading (`heading`, `subheading`, `headingId`), a Calendar / List switch and the chosen view. Calendar is the default; an explicit choice is stored in `localStorage` under `trainingsView`. |
| `app-trainings-calendar` | Home-made month grid of trainings (no calendar library): weeks Monday first, days keyed by local date (`utils/calendar.util.ts`). From 768px a cell lists time, trainer and gym; below that, a marker per training. Paid = green dot (`--success`), unpaid = red diamond (`--danger`), explained in a legend. Selecting a day lists it below the grid; with none selected, phones list the whole month there. The day buttons are one tab stop with arrow/Home/End/PageUp/PageDown keys. |

**Global classes** (in `styles.scss`, shared without per-component budget):
- **Page layout:** `.page-stack` stacks a page vertically. `.list-toolbar` and its `__search`/`__count` children form the toolbar row.
- **`.data-table-wrap` + `.data-table`:**
  - The wrap is a card that scrolls horizontally inside itself. Give it `tabindex="0"`, `role="region"` and an `aria-label`.
  - It is `position: relative` on purpose. Without that, `.visually-hidden` header text escapes the scroll clip and widens the whole page.
  - Use `th scope="col"`, a visually-hidden `<caption>`, and `.cell-fit` for shrink-to-fit columns.
  - Row link pattern: the name cell holds the real link. A trailing chevron link may duplicate it for the mouse with `tabindex="-1"` and `aria-hidden="true"`, so keyboard and screen-reader users get one link per row.
- **`.list-card`:** the bordered `<ul>` for `app-list-row`s.
- **Tables:**
  - `.responsive-table` / `.responsive-list` switch between table and list at 768px.
  - `.data-table .cell-link` is the row's primary link.
  - `.row-chevron` is the mouse-only duplicate link.
  - `.row-actions` groups trailing buttons.
  - `.cell-right` right-aligns numeric columns; put it on both the `th` and the `td`.
  - `.person-cell` (with `__text` and `__sub`) is the avatar + name + nickname cell.
  - `.linked-mark` is the success-colored "Linked" / "✓ App".
- **Mobile rows that aren't one link:** `.record` (with `__main`, `__title`, `__meta`, `__aside`) and `li.row-with-action`. An `a.record__title` is styled as a title link, so don't add per-page link classes.
- **`.panel` + `.panel__title`:** card section for forms, summaries and grouped content.
- **`.stats` > `.stat`** (with `__label` and `__value`): key-figure tiles. A `<dl>` with `dt`/`dd` works too.
- **Forms:**
  - `.form-grid` stacks rows. A `.form-row` holds the 1–3 fields that belong together (Name + Nickname, Start + End, Plan type + Credits + Price) and splits the width evenly from 768px up; on phones every field gets its own line. Pick rows deliberately, in reading order; don't rely on auto-wrapping. A checkbox (`.form-field--check`) gets its own row, placed directly in `.form-grid`.
  - A field is `div.form-field` with `label.form-field__label[for]`, the control (`id`, `aria-describedby="<id>-help"`, `[attr.aria-invalid]`), then **either** `.form-field__error` (when touched and invalid) **or** `.form-field__hint` (otherwise), both with `id="<id>-help"`. Use `@if … } @else {` so the hint never shows next to an error that says the same thing.
  - Required is the default and is not marked. Optional fields end the label with `<span class="form-field__optional">(optional)</span>`.
  - Any rule beyond "required" (length, number range, decimals, format) gets a hint stating the expected format, e.g. "2–100 characters.", "Whole number, 1 or more.", "0 or more, up to two decimals, e.g. 45.50." Take the limits from the API DTOs and enforce the same ones client-side; `utils/form-validators.util.ts` has `trimmedLength(min, max)` for text that gets trimmed before sending.
  - Invalid fields (`[aria-invalid='true']`) get a `--danger` border automatically. `app-ui-input` takes `describedBy` and `invalid` for the same wiring.
  - `.form-actions` holds the buttons, least important first and primary last. Below 768px they stack full width with the primary on top.
- **Form and detail layout:**
  - Form pages use the full content width. `.page-narrow` caps detail and delete pages at 60rem.
  - `.detail-list` holds label/value pairs.
  - `.form-field--check` is a checkbox row.
  - `.password-field` + `.password-toggle` is a password input with a show/hide button.
  - `.form-stack` is a vertical form layout.
  - `.panel-section` is a titled section inside a panel.
  - `.section-header` is a page section's heading row.
- **`.solo-page` + `.solo-card`** (with `__code`, `__title` and `__text`): a full-page centered card for routes outside the app shell, such as Not found and Unauthorized. Wrap it in `<main>`, as Login does, so the page has a landmark.
- **`.notice`** with `--success` / `--warning` / `--danger`: inline banners. Use `role="status"` for success and `role="alert"` for errors. `.notice--retry` lays out a notice with its own button (a failed page's "Try again"); the `role` then goes on the message, not the notice.
- **`.toggle-chip`:** multi-select chip on a `<button aria-pressed>`, e.g. picking attendance sessions.
- **`.icon-btn`** (and `--danger`): 44px icon-only button. It always needs an `aria-label`.
- **Text helpers:** `.num` (tabular numbers, no wrap), `.text-muted`, `.text-success`, `.text-danger`.
- **`.skeleton`:** pulsing placeholder block.
- **`.btn`** + `.btn--primary` / `.btn--secondary` / `.btn--ghost` (low emphasis) / `.btn--danger` (soft) / `.btn--danger-solid` (confirming a destructive action): link or button actions in page content. `ui-button` stays the full-width form button.

**Icons** available in `app-icon`: home, rotate-ccw, rotate-cw, image, users, user-plus, check, history, wallet, banknote, clipboard, dumbbell, ticket, trainer, clock, user, chart, trophy, more, settings, key, log-out, close, search, chevron-left, chevron-right, chevrons-left, chevrons-right, plus, alert, trash, arrow-left, eye, eye-off, file-text, renew, chevron-up, chevron-down, timer, pencil, calendar, play, snowflake, lock, smile, lightbulb, star, info, share, bell, award, flame, calendar-check.

### Form and detail page pattern (reference: `pages/plans/plan-*.component.html`)
Create, edit, details and delete pages share one structure. They need no page SCSS. Create/edit pages drop `page-narrow` and use the full width:

```html
<section class="page-stack">
  <app-page-header title="Edit plan" subtitle="…" [back]="{ label: 'Back to plans', link: '/plans' }" />
  @if (loading) { <p class="notice" role="status">Loading plan...</p> }
  @else if (errorMessage && !plan) { <p class="notice notice--danger" role="alert">{{ errorMessage }}</p> }
  @else {
    <form class="panel" [formGroup]="form" (ngSubmit)="handleSubmit()">
      <div class="form-grid">
        <div class="form-row">
          <div class="form-field">
            <label class="form-field__label" for="plan-price">Price (EUR)</label>
            <input id="plan-price" type="number" formControlName="price" aria-describedby="plan-price-help" [attr.aria-invalid]="…invalid" />
            @if (…invalid) { <span class="form-field__error" id="plan-price-help">Enter a price of 0 or more, with up to two decimals.</span> }
            @else { <span class="form-field__hint" id="plan-price-help">0 or more, up to two decimals, e.g. 45.50.</span> }
          </div>
          <div class="form-field">
            <label class="form-field__label" for="plan-notes">Notes <span class="form-field__optional">(optional)</span></label>
            <input id="plan-notes" formControlName="notes" />
          </div>
        </div>
        <label class="form-field form-field--check"><input type="checkbox" formControlName="isActive" /><span>Active plan</span></label>
      </div>
      @if (errorMessage) { <p class="notice notice--danger" role="alert">{{ errorMessage }}</p> }
      <div class="form-actions"><button class="btn btn--primary" type="submit">Save plan</button></div>
    </form>
  }
</section>
```
- **Details pages:**
  - Use a `.panel` containing a `<dl class="detail-list">`, with `<div><dt>Label</dt><dd>Value</dd></div>` pairs. Status uses `app-status-dot`.
  - Extra sections inside the panel go in `section.panel-section` with an `h2.panel__title`.
  - Actions sit in `.form-actions`: least important first and primary last.
  - With only edit and deactivate: Deactivate (`btn--ghost`), then Edit (`btn--primary`).
  - With an account: Deactivate (`btn--ghost`), Edit (`btn--secondary`), then Manage account (`btn--primary`).
- **Delete/deactivate pages:**
  - The panel holds a `detail-list`, a `.notice.notice--warning` explaining the consequence, and a `btn--danger-solid` confirm button.
  - Secondary destructive actions on other pages (e.g. "Deactivate account" next to Save) use the soft `btn--danger`.
- **Password inputs:**
  - Use `app-ui-input type="password"` (Login, Change password), or `.password-field` with an icon `button.password-toggle` in plain reactive forms.
  - The button shows the `eye` / `eye-off` icon, has an `aria-label` of "Show password" or "Hide password", and must stay keyboard reachable, so no `tabindex="-1"`.
- **Detail pages with tables** (e.g. trainee details):
  - Put each table in its own `section.page-stack` with a `.section-header` (title, muted line and an optional control such as a segmented filter), instead of nesting the table card inside a panel.
- **Register attendance** (`pages/attendance/attendance-register`) is the phone-first exception:
  - Two steps on one page, with nothing saved before the second: pick the session and who trained ("Review"), then a summary ("Save attendance", or "Back" to the selection, which is kept).
  - The summary shows `POST /api/attendance/batch/preview` (`AttendanceService.previewBatch`, the same payload as the save): the session, then per trainee what is left **after** this training. Punch: trainings left ("Last paid training" at 0). Time: the end date and days left. No subscription: "Unpaid". The API decides the order (unpaid, last, low, then the rest) and the `level` that colours the chip (theindex-api `attendance/attendance-preview.ts`); the page only formats them. The save sends exactly the reviewed payload; a changed selection is previewed again.
  - Compact session fields.
  - Full-width tappable trainee rows (a `label` around a real checkbox; `.is-selected` adds the accent tint and a left bar).
  - A sticky save bar that sits above the tab bar on mobile and at the bottom of the viewport on desktop.
  - Keep it usable one-handed when changing it.
- **Behaviour:** when restyling a form, keep `formControlName`s, validators, button labels' meaning and submit flow exactly as they were. The phase 4 PRs verified this by diffing every API request body against the previous build.

### Rules for components
- **Text length:** Bulgarian runs about 20–40% longer than English and the condensed uppercase style makes it wider still. Check new UI in both languages at 320px and 1280px. Tab labels shrink fluidly (`clamp`) and the segmented control's options shrink on phones; table headers and nav labels must stay short (`nav.*` labels can differ from the page titles, e.g. "Присъствия" vs "История на присъствията").
- **Use tokens, never hard-coded colors.** No hex, `rgb()`, named colors or gradients in component SCSS. If a token is missing, add it to both themes in `src/styles.scss` and document it here; don't inline a value.
- Check a new pairing in both themes, at 4.5:1 for text and 3:1 for UI component boundaries.
- Use the spacing, radius, type and control-height tokens for new styles instead of new magic numbers.
- Only the system breakpoints: 768px (table ↔ list, form actions) and 1024px (sidebar ↔ tab bar).
- Interactive elements must be at least 44px tall or wide.
- On the nav shell (`--nav-bg`), use the `--nav-*` tokens, not the page tokens.
- Component styles budget is 4kB warn / 8kB error per component. Share patterns through global styles or shared components rather than copying them.

## Internationalization
Bulgarian is the default language; English is the second. Users switch at runtime (БГ / EN), with no reload and no per-locale build. **All user-facing text goes through translation keys; add every key to both `public/i18n/bg.json` and `public/i18n/en.json`.** That covers headings, labels, buttons, placeholders, hints, validation messages, empty/loading/error states, confirm dialogs, `aria-label`s, table captions and route titles.

- **Library:** Transloco (`@jsverse/transloco`), configured in `i18n/i18n.providers.ts` (`provideI18n()`), plus `@jsverse/transloco-messageformat` for ICU syntax. Don't use `@angular/localize`; it needs a build per locale.
- **Files:** `public/i18n/<lang>.json`, nested by feature: `common`, `nav`, `enums`, `accounts`, `subscriptions`, `trainings`, then one namespace per page folder (`trainees`, `plans`, `attendance`, `settlements`, `cashRegister`, …), each split into `list` / `create` / `edit` / `details` / `delete` / `fields` / `errors`. Reuse `common.*` for generic words (Status, Try again, Saving..., (optional)).
- **Loading and cache-busting:** `BundledTranslationLoader` imports the JSON through the bundler, so each file becomes a content-hashed lazy chunk and a deploy can never serve stale text. That is why `angular.json` excludes `public/i18n` from the copied assets. The app initializer waits for the active language, so the first render is already translated.
- **LanguageService** (`i18n/language.service.ts`) mirrors ThemeService: `lang()` signal, `setLanguage()`, `toggle()`, `use()` (switch without saving), `t(key, params)`. Default `bg` whatever the browser language; an explicit choice is stored in `localStorage` under `lang`. It loads a language before switching, then updates Transloco, the signal and `<html lang>` together. The inline script in `src/index.html` sets `<html lang>` before boot; keep the key and values in sync with it.
- **Templates:** `{{ 'trainees.list.loading' | transloco }}`, `[title]="'nav.trainees' | transloco"`, params `'trainees.list.noMatches' | transloco: { term }`. Inputs of shared components take translated text, except `SegmentedOption.label`, `NavItem.label`/`tabLabel`, the trainee tables' `emptyKey` and `app-ranked-list`'s `countKey`, which take keys.
- **Component code:** use `LanguageService.t()` for text that a template helper returns (it reads the language signal, so the view updates on a switch) and for `window.confirm`. Don't store translated strings for later display: store a `UiMessage` (`i18nMessage(key)` or `apiErrorMessage(error, fallbackKey)`) and render it with `| uiMessage`, so it follows a language switch.
- **Plurals:** ICU, e.g. `"{count, plural, one {# трениращ} other {# трениращи}}"`. Bulgarian needs only `one`/`other`; counted masculine nouns take the counted form ("5 плана", "3 реда"). Use typographic quotes: „…“ in Bulgarian (`common.quoted`), “…” in English. Literal `{`, `}` must be quoted per ICU rules.
- **Enums:** never show raw API values (ACTIVE, PUNCH, PAID…). Add the value to `ENUM_VALUES` in `i18n/enum-labels.ts` and to `enums.<group>` in both files, then use `{{ value | enumLabel: 'planType' }}`.
- **Dates, numbers, money:** use `LocaleFormatService` (`date`, `dateTime`, `shortDate`, `time`, `clock`, `weekday`, `number`, `money` from cents). It uses Angular locale data for `bg` and `en-GB` (registered in `provideI18n()`) and re-renders on a switch. Don't use `Intl.*`, `toLocaleString()` or the `date`/`currency` pipes with a fixed locale.
- **API messages** come from theindex-api in English and are shown as is; only the frontend fallbacks are translated.
- **Glossary (Bulgarian):** trainee трениращ, trainer треньор, plan план, subscription абонамент, gym зала, gym subscription спортна карта, training time час за тренировка, training тренировка, attendance присъствие, register attendance отбележи присъствие, settlement разчет, cash register каса, nickname прякор, account акаунт, profile профил, dashboard табло, credits (punch plans) посещения, badge значка, achievement постижение, challenge предизвикателство. Keep these consistent.
- **Tests:** `i18n/i18n-keys.spec.ts` fails if the two files' keys differ, a key used in `src/app` (any quoted `namespace.key` string) is missing, an enum label is missing, an ICU message doesn't compile, or placeholders differ between languages. Build keys with `${}` only where unavoidable (enums); those can't be checked statically.

## Rules
- **Don't modify `.github/workflows/` (deploy pipeline), `Dockerfile` (nginx config) or `proxy.conf.json` without asking first.** `docker-ghcr.yml` runs, on every PR and push to `main`, a `lint` job (`lint:check`, `format:check`, `typecheck:e2e`), a `test-and-build` job (unit tests and the production build) and an `e2e` job (the journeys). On `main` only, once all three pass, it builds the image, pushes it to GHCR and redeploys the production VPS over SSH (same layout as theindex-api, whose `lint` job gates its deploy the same way).
- Don't push to `main`; work on a branch and open a PR.
- Follow the existing patterns: standalone components, lazy routes in `app.routes.ts` with `roleGuard` + `data.roles`, one service per resource, `@if`/`@for` in templates, SCSS per component.
- Stay within the production budgets in `angular.json` (initial 500kB warn / 1MB error; component styles 4kB warn / 8kB error).
- Never hardcode API hosts. Always go through `environment.apiUrl`.
- Never hardcode colors. Use the design tokens (see "Design system").
- Never hardcode user-facing text. Use translation keys in both language files (see "Internationalization").
- Run `npm run build`, `npm run lint:check`, `npm run format:check` and `npx ng test --watch=false` before pushing (plus `npm run typecheck:e2e` when `e2e/` changed). Keep reformat-only changes out of unrelated PRs.
- Tests follow "Testing (characterization tests)" above: current behavior is the spec, and production code changes only for `data-testid`s.
- Use the new control flow (`@if`, `@for`) in templates, not `*ngIf` / `*ngFor`.
