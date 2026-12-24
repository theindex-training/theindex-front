# Test notes

Behavior that characterization tests pinned but that looks unintended. Each entry matches a `// CHARACTERIZATION: possibly unintended` comment in a spec. See "Testing" in `CLAUDE.md`.

Entry format: **ID — title**, then:
- **Where:** file and function.
- **Behavior:** what happens today.
- **Why it looks wrong:** the reason.
- **Pinned by:** the spec file and test name.
- **Status:** open, fixed in a PR, or confirmed intended.

IDs match "Suspected unintended behavior" in `TEST_PLAN.md`. Entries are in ID order.

This file records findings only. Fixes are on hold: as in theindex-api, no fixes are proposed here until the owner decides (3 Nov 2026). S1 and S2 were fixed in PR 3, before that decision.

---

## S1 — A failed save shows nothing and leaves the button on "Saving..."
- **Where:** the HTTP `error` handlers of 19 submit methods. They set `errorMessage`/`submitting` but never call `detectChanges()`. Affected:
  - create, edit and delete pages for plans, gyms, gym subscriptions, training times, trainers and trainees;
  - `TraineeDetailsComponent.handleCreateSubscription` (selling moved to `SubscriptionSellComponent` in Nov 2026).
- **Behavior:** the app is zoneless, so nothing re-renders after the callback. The alert never appears and the submit button stays disabled on "Saving..." / "Purchasing...", until some other event (typing, a click) triggers a render.
- **Why it looks wrong:** the user gets no feedback that the save failed, and the page looks stuck. Other pages (cash register, attendance register, accounts) call `detectChanges()` in the same place and work.
- **Pinned by:**
  - `pages/save-errors.spec.ts`: one row per handler (18 of them). Each row fails the save and checks that the API message shows and the button is enabled with its normal label.
  - `subscription-sell.component.spec.ts` › "shows a failed sale, stays on the review and gives the button back" (was `trainee-details.component.spec.ts` › "shows a failed sale and gives the button back").
  - `plan-create` / `plan-edit` specs › "shows a failed save and gives the button back".
- **Status:** **fixed in PR 3.** Each of the 19 error handlers now calls `detectChanges()`, the codebase's convention for async updates. The five create pages that had no `ChangeDetectorRef` now inject one. Before the fix, every test above failed on the missing alert.

## S2 — Subscription start date defaults to the UTC date
- **Where:** `TraineeDetailsComponent.todayString()` (`new Date().toISOString().slice(0, 10)`).
- **Behavior:** between 00:00 and 02:00 (03:00 in summer) Sofia time, the default "Starts" date is yesterday.
- **Why it looks wrong:** Register attendance (and the Generate settlement page, removed in Nov 2026) use the local date. A subscription sold just after midnight would start a day early unless the trainer notices.
- **Pinned by:** `subscription-sell.component.spec.ts` › "defaults the start date to today's local date" (00:30 Sofia time, with a faked Date). Selling moved to its own page in Nov 2026 (`todayString()` in `subscription-sale.ts`); the page opens fresh for every sale, so there is no reset after one.
- **Status:** **fixed in PR 3.** `todayString()` now builds the date from local fields, like Register attendance. Both tests failed before the fix.

## S3 — Subscriptions on a deactivated plan show the plan id
- **Where:** `TraineeDetailsComponent.loadPlans()` loads `GET /api/plans?active=true`; `formatPlanLabel()` falls back to `planId`.
- **Behavior:** a subscription whose plan has since been deactivated is listed under its raw id (e.g. a UUID) instead of the plan title.
- **Why it looks wrong:** deactivating a plan shouldn't make the history of existing subscriptions unreadable. The trainee's own dashboard loads all plans and shows the title.
- **Pinned by:** `trainee-details.component.spec.ts` › "names a subscription on a deactivated plan by its raw plan id".
- **Status:** open.

## S4 — The inactive-trainees report can show stale results
- **Where:** `AttendanceReportComponent.load()` (the report moved from the dashboard to Renewals, `?view=inactive`, Nov 2026): each change of "Inactive for" starts a new request, and older requests are not cancelled.
- **Behavior:** pick 30 days and then 90 days. If the 30-day answer arrives last, it replaces the 90-day report while the selector still says 90 days.
- **Why it looks wrong:** what the report shows no longer matches the selection, and nothing indicates it.
- **Pinned by:** `renewals/attendance-report.component.spec.ts` › "shows the newest answer only if it arrives last".
- **Status:** open.

## S5 — The "password updated" notice is never seen
- **Where:** `ChangePasswordComponent.handleSubmit()` success handler.
- **Behavior:** it sets `successMessage` and then immediately navigates to the home page, which destroys the component.
- **Why it looks wrong:** dead code; the user gets no confirmation that the change worked.
- **Pinned by:** `change-password.component.spec.ts` › "resets the form and navigates away on success, so the success notice is never seen".
- **Status:** open.

## S6 — Expired tokens count as signed in
- **Where:** `AuthService.isAuthenticated()`, used by `authGuard`, `loginGuard` and `roleGuard`.
- **Behavior:** any stored token passes; `exp` is never checked. The first API call then returns 401, and the interceptor logs the user out.
- **Why it looks wrong:** the shell renders briefly for an expired session. Low impact: the API is the real gate.
- **Pinned by:** `auth.service.spec.ts` › "accepts an expired token" (and "accepts any stored string…"); E2E `j2-access-control.e2e.ts` › "an expired token gets in until the first API call is refused".
- **Status:** open.

## S7 — A plan title of only spaces is accepted
- **Where:** `PlanCreateComponent` / `PlanEditComponent` form: `title` has only `Validators.required`.
- **Behavior:** "   " passes validation and is sent as `title: ''`.
- **Why it looks wrong:** every other text field uses `trimmedLength`. A blank title either fails at the API with a raw message or creates a nameless plan.
- **Pinned by:** `plan-create.component.spec.ts` › "accepts a title of only spaces and sends it as an empty string".
- **Status:** open.

## S8 — A failed account load offers to create a second account
- **Where:** `TraineeAccountComponent` / `TrainerAccountComponent.loadExistingAccount()`.
- **Behavior:** the profile has an `accountId`, but `GET /api/accounts/<id>` fails or returns `null`. The page then stays in "Create account" mode, and saving POSTs a new account for the profile. In the `null` case the password validators are already cleared, so even a blank password would be sent.
- **Why it looks wrong:** it can create a second login for one person, or fail at the API with a confusing message, instead of saying the account couldn't be loaded.
- **Pinned by:** `account-pages.spec.ts` › "falls back to "create" when the linked account cannot be loaded" (trainee and trainer, error and `null`).
- **Status:** open.

## S9 — A trainer without a trainer profile sees every trainer's sessions
- **Where:** `AttendanceSessionsComponent.loadSessions()`: `trainerId` is taken from the token's `trainerProfileId`, and the filter is dropped when that is null.
- **Behavior:** such a trainer's attendance history is unfiltered, showing all trainers. They can't delete anything.
- **Why it looks wrong:** trainers otherwise only see their own sessions. Whether the API filters by role is unknown; check theindex-api.
- **Pinned by:** `attendance-sessions.component.spec.ts` › "without a trainer profile, loads every trainer's sessions but can delete nothing".
- **Status:** open.

## S10 — Settlement allocations stop at 500 rows
- **Where:** `SettlementDetailsComponent.loadAllocations()` asks for `offset=0&limit=500` only.
- **Behavior:** a report with more rows shows the first 500 and "Showing 500 of N rows", with no way to see the rest.
- **Why it looks wrong:** part of a payout breakdown is unreachable. It only matters once a single settlement has more than 500 allocations.
- **Pinned by:** `settlement-details.component.spec.ts` › "shows at most 500 allocation rows, with no way to see the rest".
- **Status:** **fixed in Nov 2026.** The page asks for 50 rows a page (`offset`/`limit`) and has page controls (`app-pagination`: First, Previous, the numbered pages, Next, Last and a rows-per-page choice of 25/50/100/200), with the page kept in the address. The test is now "pages through every paid training, 50 at a time by default (TEST_NOTES.md S10)"; the new paging tests all failed against the old page.

## S11 — A settlement period can end before it starts
- **Where:** `SettlementGenerateComponent.generateSettlement()` checked only that both dates were filled.
- **Behavior:** start 31 Oct and end 1 Oct was sent to the API as is.
- **Why it looks wrong:** the user got whatever the API said (or a nonsense report) instead of a clear form error.
- **Pinned by:** `settlement-generate.component.spec.ts` › "sends a period that ends before it starts" (removed with the page).
- **Status:** **fixed in Nov 2026** by automatic settlement reports: the API creates one report per half month, and the Generate page (and its period input) is gone. `/settlements/new` now redirects to the list (`app.routes.spec.ts`).

## S12 — A training time can end before it starts
- **Where:** training time create/edit forms: both times are only `Validators.required`.
- **Behavior:** 19:00 to 18:00 is sent to the API as is.
- **Why it looks wrong:** the user gets whatever the API says instead of a clear form error (as S11 was).
- **Pinned by:** `catalog-pages.spec.ts` › "accepts a training time that ends before it starts".
- **Status:** open.

## S13 — Login can be submitted twice
- **Where:** `login.component.html`: the submit button doesn't use `isSubmitting`.
- **Behavior:** a double click or a double Enter sends two `POST /api/auth/login` requests.
- **Why it looks wrong:** every other form disables its button while saving. It's harmless today (two tokens, the last one wins), but the page gives no "signing in" feedback either.
- **Pinned by:** `login.component.spec.ts` › "sends a second login request when submitted twice before the first answers".
- **Status:** open.

## S14 — A phone number of only spaces silently blocks the first password change
- **Where:** `ChangePasswordComponent.handleSubmit()`.
- **Behavior:** `phone` uses `Validators.required`, which "   " passes, so no error shows. The method then trims the phone to `null`, marks it touched and returns. Nothing is sent and nothing on screen changes.
- **Why it looks wrong:** the user is stuck with no explanation.
- **Pinned by:** `change-password.component.spec.ts` › "silently does nothing when the phone is only spaces".
- **Status:** open.

## S15 — An inactive trainer or trainee can be deactivated again
- **Where:** `trainer-delete` / `trainee-delete` templates. The confirm button is disabled only while saving.
- **Behavior:** for an already-inactive trainer or trainee, "Deactivate" stays enabled and sends `DELETE` again. Plans, gyms and gym subscriptions disable it and say the record is already inactive.
- **Why it looks wrong:** inconsistent with the other three pages. Harmless if the API treats the call as a no-op, but that's unverified.
- **Pinned by:** `catalog-pages.spec.ts` › "an inactive trainer/trainee can still be deactivated again".
- **Status:** open (found in PR 4). Since Dec 2026 their details pages link to it only while they are active (an inactive one gets Activate), so it takes the page's own address.

## S16 — The trainee dashboard never shows its page-level error
- **Where:** `trainee-dashboard.component.html`: the error state renders only `@if (errorMessage && loading)`. But both code paths set `loading = false` together with `errorMessage`.
- **Behavior:**
  - When loading fails, the page-level "Couldn't load your profile" state never appears. The two tables still show the error, so the user does see it.
  - When the token has no `traineeProfileId`, nothing shows the "missing profile" message at all. The trainee reads "No active subscriptions found for your profile" and "No trainings yet", as if their history were empty.
- **Why it looks wrong:** the condition can never be true, and in the missing-profile case it tells a trainee they have no subscriptions when the app just couldn't identify them.
- **Pinned by:** `trainee-dashboard.component.spec.ts` › "shows empty lists, not an explanation, for a token without a trainee profile" and "never shows the page-level error, even when loading fails". Also E2E `j8-trainee-self-service.e2e.ts` › "a token without a trainee profile shows empty lists and loads nothing".
- **Status:** open (found in PR 4).

## S17 — The More/Account tab's "current page" state is visual only
- **Where:** `tab-bar.component.html`: the sheet tab gets `[class.is-active]="sheetActive || sheetOpen"`. The tab links use `ariaCurrentWhenActive="page"`, but this button has no equivalent.
- **Behavior:** on a page that lives in the More sheet (e.g. `/plans`), the More tab is styled as current. Nothing tells assistive technology: there is no `aria-current` and no other state. The open state is announced, through `aria-expanded`.
- **Why it looks wrong:** CLAUDE.md says the More/Account tab "shows as active when the current page lives in the sheet". Screen-reader users don't get that, unlike the other tabs, and E2E tests can't assert it, because the E2E rules forbid CSS selectors.
- **Pinned by:** E2E `j8-trainee-self-service.e2e.ts` › "on a staff phone, the More sheet closes when a page is picked" (a comment on what can't be asserted). The unit test `main-layout.component.spec.ts` › "marks the More tab as current on pages that live in the sheet" covers the logic behind the class.
- **Status:** open (found in PR 5).

## S18 — A failed page of a settlement's paid trainings is a dead end
- **Where:** `settlement-details.component.html`: an `allocationError` replaced the whole paid list, page controls included.
- **Behavior:** when a page of paid trainings (or a new page size, or the admin's trainer filter, or the first page) failed to load, the rows, the count and `app-pagination` all went, leaving only "Unable to load allocation rows right now." with no "Try again". The address kept the failed page, so only a reload, another tab or another trainer got out of it.
- **Why it looks wrong:** CLAUDE.md asks for errors after something is loaded to show above the list, not replace it, and a paged list should never leave the person with no way to page or retry. Found while paging the cash register, whose failed page now keeps its rows.
- **Pinned by:** `settlement-details.component.spec.ts` › "keeps the paid rows when a page fails, and asks for it again on "Try again" (TEST_NOTES.md S18)", "keeps counting the paid rows shown when a new page size fails", "drops the rows when another trainer's fail to load, rather than show them as that trainer's" and "offers "Try again" when the first page of paid trainings fails". All four failed against the old page.
- **Status:** **fixed in Nov 2026.** A failed page keeps the rows shown (unless the trainer filter changed: another trainer's rows would pass for theirs), with the error and "Try again" (which asks for the failed page again); the count and the page controls stay on the page whose rows are shown, and paging from them after a failed page size uses the size shown (Codex review; the cash register had the same slip and is fixed with it).
