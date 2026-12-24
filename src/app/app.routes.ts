import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { loginGuard } from './guards/login.guard';
import { roleGuard } from './guards/role.guard';
import { setupGuard } from './guards/setup.guard';
import { leaveEditorGuard } from './pages/content/articles/leave-editor.guard';

// Route titles are translation keys; TranslatedTitleStrategy turns them into "<page> · The Index".
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: 'login',
    title: 'auth.login.title',
    loadComponent: () =>
      import('./pages/login/login.component').then((m) => m.LoginComponent),
    canActivate: [loginGuard],
  },
  {
    path: 'register',
    title: 'register.title',
    loadComponent: () =>
      import('./pages/register/register.component').then(
        (m) => m.RegisterComponent,
      ),
    canActivate: [loginGuard],
  },
  {
    // The first-login form of an account an admin created; outside the shell, like Register.
    path: 'account-setup',
    title: 'accountSetup.title',
    loadComponent: () =>
      import('./pages/account-setup/account-setup.component').then(
        (m) => m.AccountSetupComponent,
      ),
    canActivate: [authGuard],
  },
  {
    // Public: where the gyms' QR posters lead (what the app is, an account, the home screen).
    path: 'get',
    title: 'get.pageTitle',
    loadComponent: () =>
      import('./pages/get/get.component').then((m) => m.GetComponent),
  },
  {
    // Public, for anyone signed in or not (Register's consent and Google's consent screen link here).
    path: 'privacy',
    title: 'privacy.title',
    loadComponent: () =>
      import('./pages/privacy/privacy.component').then(
        (m) => m.PrivacyComponent,
      ),
  },
  {
    path: 'unauthorized',
    title: 'system.unauthorized.title',
    loadComponent: () =>
      import('./pages/unauthorized/unauthorized.component').then(
        (m) => m.UnauthorizedComponent,
      ),
  },
  {
    path: '',
    loadComponent: () =>
      import('./components/main-layout/main-layout.component').then(
        (m) => m.MainLayoutComponent,
      ),
    canActivate: [authGuard, setupGuard],
    canActivateChild: [setupGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'home',
      },
      {
        // Every role's dashboard: staff get theirs, trainees theirs (once "My profile").
        path: 'home',
        title: 'nav.home',
        loadComponent: () =>
          import('./pages/home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'renewals',
        title: 'nav.renewals',
        loadComponent: () =>
          import('./pages/renewals/renewals.component').then(
            (m) => m.RenewalsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },

      {
        // The trainees' start page until it became their dashboard; kept for bookmarks.
        path: 'my-profile',
        pathMatch: 'full',
        redirectTo: 'home',
      },
      {
        path: 'schedule',
        title: 'traineeSchedule.title',
        loadComponent: () =>
          import('./pages/trainee-schedule/trainee-schedule.component').then(
            (m) => m.TraineeScheduleComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['TRAINEE'] },
      },
      {
        path: 'schedule/:id',
        title: 'traineeTraining.title',
        loadComponent: () =>
          import('./pages/trainee-schedule/trainee-training.component').then(
            (m) => m.TraineeTrainingComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['TRAINEE'] },
      },
      {
        // The booking confirmation: the training's page, saying it is booked.
        path: 'schedule/:id/booked',
        title: 'traineeBooked.title',
        loadComponent: () =>
          import('./pages/trainee-schedule/trainee-training.component').then(
            (m) => m.TraineeTrainingComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['TRAINEE'], confirmation: true },
      },
      {
        path: 'exercises',
        title: 'exerciseLibrary.list.title',
        loadComponent: () =>
          import('./pages/exercise-library/exercise-library.component').then(
            (m) => m.ExerciseLibraryComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['TRAINEE'] },
      },
      {
        path: 'exercises/:id',
        title: 'exerciseLibrary.detail.title',
        loadComponent: () =>
          import('./pages/exercise-library/exercise-detail.component').then(
            (m) => m.ExerciseDetailComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['TRAINEE'] },
      },
      {
        path: 'stats',
        title: 'nav.stats',
        loadComponent: () =>
          import('./pages/stats/stats.component').then((m) => m.StatsComponent),
        canActivate: [roleGuard],
        data: { roles: ['TRAINEE'] },
      },
      {
        path: 'badges/catalogue',
        title: 'badges.admin.title',
        loadComponent: () =>
          import('./pages/badges/admin/badge-catalogue.component').then(
            (m) => m.BadgeCatalogueComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'badges/catalogue/achievements/new',
        title: 'badges.admin.newAchievement',
        loadComponent: () =>
          import('./pages/badges/admin/achievement-edit.component').then(
            (m) => m.AchievementEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'badges/catalogue/achievements/:id',
        title: 'badges.admin.editTitle',
        loadComponent: () =>
          import('./pages/badges/admin/achievement-edit.component').then(
            (m) => m.AchievementEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'badges/catalogue/years/:id',
        title: 'badges.admin.years.editTitle',
        loadComponent: () =>
          import('./pages/badges/admin/year-edit.component').then(
            (m) => m.YearEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'badges/catalogue/special/new',
        title: 'badges.admin.special.newTitle',
        loadComponent: () =>
          import('./pages/badges/admin/special-edit.component').then(
            (m) => m.SpecialEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'badges/catalogue/special/:id',
        title: 'badges.admin.special.editTitle',
        loadComponent: () =>
          import('./pages/badges/admin/special-edit.component').then(
            (m) => m.SpecialEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'badges/catalogue/special/:id/award',
        title: 'badges.admin.special.award.title',
        loadComponent: () =>
          import('./pages/badges/admin/special-award.component').then(
            (m) => m.SpecialAwardComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'badges/catalogue/months/:id',
        title: 'badges.admin.monthTitle',
        loadComponent: () =>
          import('./pages/badges/admin/month-edit.component').then(
            (m) => m.MonthEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'badges',
        title: 'badges.title',
        loadComponent: () =>
          import('./pages/badges/badges.component').then(
            (m) => m.BadgesComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['TRAINEE'] },
      },
      {
        path: 'records',
        title: 'nav.records',
        loadComponent: () =>
          import('./pages/records/records.component').then(
            (m) => m.RecordsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER', 'TRAINEE'] },
      },
      {
        path: 'records/:id',
        title: 'records.detail.title',
        loadComponent: () =>
          import('./pages/records/benchmark-detail.component').then(
            (m) => m.BenchmarkDetailComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER', 'TRAINEE'] },
      },
      {
        path: 'records/:id/log',
        title: 'records.form.logRouteTitle',
        loadComponent: () =>
          import('./pages/records/result-edit.component').then(
            (m) => m.ResultEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER', 'TRAINEE'] },
      },
      {
        path: 'records/:id/results/:resultId',
        title: 'records.form.editRouteTitle',
        loadComponent: () =>
          import('./pages/records/result-edit.component').then(
            (m) => m.ResultEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER', 'TRAINEE'] },
      },
      {
        path: 'feed',
        title: 'nav.feed',
        loadComponent: () =>
          import('./pages/feed/feed.component').then((m) => m.FeedComponent),
      },
      {
        path: 'feed/friends',
        title: 'feed.friends.title',
        loadComponent: () =>
          import('./pages/feed/friends.component').then(
            (m) => m.FriendsComponent,
          ),
      },
      {
        path: 'feed/settings',
        title: 'feed.settings.title',
        loadComponent: () =>
          import('./pages/feed/feed-settings.component').then(
            (m) => m.FeedSettingsComponent,
          ),
      },
      {
        path: 'feed/posts/:postId',
        title: 'feed.postPage.title',
        loadComponent: () =>
          import('./pages/feed/feed-post-page.component').then(
            (m) => m.FeedPostPageComponent,
          ),
      },
      {
        path: 'members/:accountId',
        title: 'feed.member.title',
        loadComponent: () =>
          import('./pages/feed/member-page.component').then(
            (m) => m.MemberPageComponent,
          ),
      },
      {
        path: 'notifications',
        title: 'notifications.title',
        loadComponent: () =>
          import('./pages/notifications/notifications.component').then(
            (m) => m.NotificationsComponent,
          ),
      },
      {
        path: 'notifications/settings',
        title: 'notifications.settings.title',
        loadComponent: () =>
          import('./pages/notifications/notification-settings.component').then(
            (m) => m.NotificationSettingsComponent,
          ),
      },
      {
        path: 'notifications/:id/open',
        title: 'notifications.title',
        loadComponent: () =>
          import('./pages/notifications/notification-open.component').then(
            (m) => m.NotificationOpenComponent,
          ),
      },
      {
        path: 'feedback',
        title: 'feedback.title',
        loadComponent: () =>
          import('./pages/feedback/feedback.component').then(
            (m) => m.FeedbackComponent,
          ),
      },
      {
        path: 'feedback/inbox',
        title: 'nav.feedback',
        loadComponent: () =>
          import('./pages/feedback/feedback-inbox.component').then(
            (m) => m.FeedbackInboxComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'feedback/inbox/:id',
        title: 'nav.feedback',
        loadComponent: () =>
          import('./pages/feedback/feedback-item.component').then(
            (m) => m.FeedbackItemComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'my-details',
        title: 'myDetails.title',
        loadComponent: () =>
          import('./pages/my-details/my-details.component').then(
            (m) => m.MyDetailsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['TRAINEE', 'TRAINER'] },
      },
      {
        path: 'accounts/:id',
        title: 'accountsAdmin.details.title',
        loadComponent: () =>
          import('./pages/accounts/account-details.component').then(
            (m) => m.AccountDetailsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'accounts',
        title: 'nav.accounts',
        loadComponent: () =>
          import('./pages/accounts/accounts.component').then(
            (m) => m.AccountsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'change-password',
        title: 'auth.changePassword.title',
        loadComponent: () =>
          import('./pages/change-password/change-password.component').then(
            (m) => m.ChangePasswordComponent,
          ),
      },
      {
        path: 'plans/new',
        title: 'plans.create.title',
        loadComponent: () =>
          import('./pages/plans/plan-create.component').then(
            (m) => m.PlanCreateComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'plans/:id/edit',
        title: 'plans.edit.title',
        loadComponent: () =>
          import('./pages/plans/plan-edit.component').then(
            (m) => m.PlanEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'plans/:id/delete',
        title: 'plans.delete.title',
        loadComponent: () =>
          import('./pages/plans/plan-delete.component').then(
            (m) => m.PlanDeleteComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'plans/:id',
        title: 'plans.details.title',
        loadComponent: () =>
          import('./pages/plans/plan-details.component').then(
            (m) => m.PlanDetailsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'plans',
        title: 'nav.plans',
        loadComponent: () =>
          import('./pages/plans/plans.component').then((m) => m.PlansComponent),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'gyms/new',
        title: 'gyms.create.title',
        loadComponent: () =>
          import('./pages/gyms/gym-create.component').then(
            (m) => m.GymCreateComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'gyms/:id/edit',
        title: 'gyms.edit.title',
        loadComponent: () =>
          import('./pages/gyms/gym-edit.component').then(
            (m) => m.GymEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'gyms/:id/delete',
        title: 'gyms.delete.title',
        loadComponent: () =>
          import('./pages/gyms/gym-delete.component').then(
            (m) => m.GymDeleteComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'gyms/:id/schedule',
        title: 'schedules.template.title',
        loadComponent: () =>
          import('./pages/schedules/schedule-template.component').then(
            (m) => m.ScheduleTemplateComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'gyms/:id',
        title: 'gyms.details.title',
        loadComponent: () =>
          import('./pages/gyms/gym-details.component').then(
            (m) => m.GymDetailsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'gyms',
        title: 'nav.gyms',
        loadComponent: () =>
          import('./pages/gyms/gyms.component').then((m) => m.GymsComponent),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'gym-subscriptions/new',
        title: 'gymSubscriptions.create.title',
        loadComponent: () =>
          import('./pages/gym-subscriptions/gym-subscription-create.component').then(
            (m) => m.GymSubscriptionCreateComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'gym-subscriptions/:id/edit',
        title: 'gymSubscriptions.edit.title',
        loadComponent: () =>
          import('./pages/gym-subscriptions/gym-subscription-edit.component').then(
            (m) => m.GymSubscriptionEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'gym-subscriptions/:id/delete',
        title: 'gymSubscriptions.delete.title',
        loadComponent: () =>
          import('./pages/gym-subscriptions/gym-subscription-delete.component').then(
            (m) => m.GymSubscriptionDeleteComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'gym-subscriptions/:id',
        title: 'gymSubscriptions.details.title',
        loadComponent: () =>
          import('./pages/gym-subscriptions/gym-subscription-details.component').then(
            (m) => m.GymSubscriptionDetailsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'gym-subscriptions',
        title: 'nav.gymSubscriptions',
        loadComponent: () =>
          import('./pages/gym-subscriptions/gym-subscriptions.component').then(
            (m) => m.GymSubscriptionsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'trainers/new',
        title: 'trainers.create.title',
        loadComponent: () =>
          import('./pages/trainers/trainer-create.component').then(
            (m) => m.TrainerCreateComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'trainers/:id/edit',
        title: 'trainers.edit.title',
        loadComponent: () =>
          import('./pages/trainers/trainer-edit.component').then(
            (m) => m.TrainerEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'trainers/:id/delete',
        title: 'trainers.delete.title',
        loadComponent: () =>
          import('./pages/trainers/trainer-delete.component').then(
            (m) => m.TrainerDeleteComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'trainers/:id/account',
        title: 'trainers.account.pageTitle',
        loadComponent: () =>
          import('./pages/trainers/trainer-account.component').then(
            (m) => m.TrainerAccountComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'trainers/:id',
        title: 'trainers.details.title',
        loadComponent: () =>
          import('./pages/trainers/trainer-details.component').then(
            (m) => m.TrainerDetailsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'trainers',
        title: 'nav.trainers',
        loadComponent: () =>
          import('./pages/trainers/trainers.component').then(
            (m) => m.TrainersComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'training-times/new',
        title: 'trainingTimes.create.title',
        loadComponent: () =>
          import('./pages/training-times/training-time-create.component').then(
            (m) => m.TrainingTimeCreateComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'training-times/:id/edit',
        title: 'trainingTimes.edit.title',
        loadComponent: () =>
          import('./pages/training-times/training-time-edit.component').then(
            (m) => m.TrainingTimeEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'training-times/:id/delete',
        title: 'trainingTimes.delete.title',
        loadComponent: () =>
          import('./pages/training-times/training-time-delete.component').then(
            (m) => m.TrainingTimeDeleteComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'training-times/:id',
        title: 'trainingTimes.details.title',
        loadComponent: () =>
          import('./pages/training-times/training-time-details.component').then(
            (m) => m.TrainingTimeDetailsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'training-times',
        title: 'nav.trainingTimes',
        loadComponent: () =>
          import('./pages/training-times/training-times.component').then(
            (m) => m.TrainingTimesComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'attendance/new',
        title: 'nav.registerAttendance',
        loadComponent: () =>
          import('./pages/attendance/attendance-register.component').then(
            (m) => m.AttendanceRegisterComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'attendance',
        title: 'attendance.sessions.title',
        loadComponent: () =>
          import('./pages/attendance/attendance-sessions.component').then(
            (m) => m.AttendanceSessionsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },

      // Reports are created by the API now; an old link to the Generate page lands on the list.
      { path: 'settlements/new', redirectTo: 'settlements', pathMatch: 'full' },
      {
        path: 'settlements/:id',
        title: 'settlements.details.title',
        loadComponent: () =>
          import('./pages/settlements/settlement-details.component').then(
            (m) => m.SettlementDetailsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'settlements',
        title: 'nav.settlements',
        loadComponent: () =>
          import('./pages/settlements/settlements.component').then(
            (m) => m.SettlementsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'cash-register',
        title: 'nav.cashRegister',
        loadComponent: () =>
          import('./pages/cash-register/cash-register.component').then(
            (m) => m.CashRegisterComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'workouts/benchmarks/new',
        title: 'workouts.benchmarks.create.title',
        loadComponent: () =>
          import('./pages/workouts/benchmarks/benchmark-edit.component').then(
            (m) => m.BenchmarkEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'workouts/benchmarks/:id/edit',
        title: 'workouts.benchmarks.edit.title',
        loadComponent: () =>
          import('./pages/workouts/benchmarks/benchmark-edit.component').then(
            (m) => m.BenchmarkEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'workouts/benchmarks',
        title: 'workouts.benchmarks.list.title',
        loadComponent: () =>
          import('./pages/workouts/benchmarks/benchmarks.component').then(
            (m) => m.BenchmarksComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'workouts/exercises/new',
        title: 'workouts.exercises.create.title',
        loadComponent: () =>
          import('./pages/workouts/exercises/exercise-edit.component').then(
            (m) => m.ExerciseEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'workouts/exercises/:id/edit',
        title: 'workouts.exercises.edit.title',
        loadComponent: () =>
          import('./pages/workouts/exercises/exercise-edit.component').then(
            (m) => m.ExerciseEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'workouts/exercises',
        title: 'workouts.exercises.list.title',
        loadComponent: () =>
          import('./pages/workouts/exercises/exercises.component').then(
            (m) => m.ExercisesComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'workouts/schedule',
        title: 'schedules.week.title',
        loadComponent: () =>
          import('./pages/schedules/schedules.component').then(
            (m) => m.SchedulesComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'workouts/schedule/:id',
        title: 'schedules.training.title',
        loadComponent: () =>
          import('./pages/schedules/schedule-training.component').then(
            (m) => m.ScheduleTrainingComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'workouts/new',
        title: 'workouts.form.createTitle',
        loadComponent: () =>
          import('./pages/workouts/workout-edit.component').then(
            (m) => m.WorkoutEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'workouts/:id/edit',
        title: 'workouts.form.editTitle',
        loadComponent: () =>
          import('./pages/workouts/workout-edit.component').then(
            (m) => m.WorkoutEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'workouts',
        title: 'workouts.list.title',
        loadComponent: () =>
          import('./pages/workouts/workouts.component').then(
            (m) => m.WorkoutsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'content',
        pathMatch: 'full',
        redirectTo: 'content/articles',
      },
      {
        path: 'content/articles/new',
        title: 'content.articles.create.title',
        loadComponent: () =>
          import('./pages/content/articles/article-create.component').then(
            (m) => m.ArticleCreateComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'content/articles',
        title: 'content.articles.list.title',
        loadComponent: () =>
          import('./pages/content/articles/articles.component').then(
            (m) => m.ArticlesComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'content/categories/new',
        title: 'content.categories.create.title',
        loadComponent: () =>
          import('./pages/content/categories/category-create.component').then(
            (m) => m.CategoryCreateComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'content/categories/:id/edit',
        title: 'content.categories.edit.title',
        loadComponent: () =>
          import('./pages/content/categories/category-edit.component').then(
            (m) => m.CategoryEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'content/categories/:id/delete',
        title: 'content.categories.delete.title',
        loadComponent: () =>
          import('./pages/content/categories/category-delete.component').then(
            (m) => m.CategoryDeleteComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'content/categories',
        title: 'content.categories.list.title',
        loadComponent: () =>
          import('./pages/content/categories/categories.component').then(
            (m) => m.CategoriesComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN'] },
      },
      {
        path: 'trainees/new',
        title: 'trainees.create.title',
        loadComponent: () =>
          import('./pages/trainees/trainee-create.component').then(
            (m) => m.TraineeCreateComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'trainees/:id/edit',
        title: 'trainees.edit.title',
        loadComponent: () =>
          import('./pages/trainees/trainee-edit.component').then(
            (m) => m.TraineeEditComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'trainees/:id/delete',
        title: 'trainees.delete.title',
        loadComponent: () =>
          import('./pages/trainees/trainee-delete.component').then(
            (m) => m.TraineeDeleteComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'trainees/:id/subscriptions/new',
        title: 'trainees.sell.title',
        loadComponent: () =>
          import('./pages/trainees/subscription-sell.component').then(
            (m) => m.SubscriptionSellComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'trainees/:id/account',
        title: 'trainees.account.pageTitle',
        loadComponent: () =>
          import('./pages/trainees/trainee-account.component').then(
            (m) => m.TraineeAccountComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'trainees/:id',
        title: 'trainees.details.title',
        loadComponent: () =>
          import('./pages/trainees/trainee-details.component').then(
            (m) => m.TraineeDetailsComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
      {
        path: 'trainees',
        title: 'nav.trainees',
        loadComponent: () =>
          import('./pages/trainees/trainees.component').then(
            (m) => m.TraineesComponent,
          ),
        canActivate: [roleGuard],
        data: { roles: ['ADMIN', 'TRAINER'] },
      },
    ],
  },
  {
    // The article editor is full screen, outside the shell (theindex-web decision record, section
    // 9). It comes after the shell, so the shell's content/articles/new matches first.
    path: 'content/articles/:id',
    title: 'content.articles.editor.title',
    loadComponent: () =>
      import('./pages/content/articles/article-editor.component').then(
        (m) => m.ArticleEditorComponent,
      ),
    canActivate: [authGuard, roleGuard],
    canDeactivate: [leaveEditorGuard],
    data: { roles: ['ADMIN'] },
  },
  {
    path: '**',
    title: 'system.notFound.title',
    loadComponent: () =>
      import('./pages/not-found/not-found.component').then(
        (m) => m.NotFoundComponent,
      ),
  },
];
