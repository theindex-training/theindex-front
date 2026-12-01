# Feed: specification

The members' community feed: what people at The Index train and achieve, with reactions and
comments, then friends. It is built across both repos (theindex-api first, then theindex-front)
in phases, aiming to go live around **Dec 18–20, 2026**, before the badges launch on Jan 1, 2027.

Status: **draft for review** (Dec 1, 2026). The open questions are at the end.

## Decisions so far

| # | Decision |
|---|---|
| Who | Every account takes part: trainees, trainers and admins read, react and comment under their own name and photo, with no special styling. Trainers' own PRs, badges and the classes they lead are posts too. |
| Sharing | **Opt-in.** Nothing anyone did is shown to others until they turn sharing on. The UI encourages it, with one tap to share everything. Sharing can be turned off at any time, which hides past posts too. |
| Not sharing | People who don't share still have a feed: everyone else's shared posts, plus their own activity, visible only to them, e.g. "You trained with Coach Petar and 9 others". They can react and comment. |
| No account | Profiles without an active account (attendance only) never appear, not even in a count. |
| Activities (v1) | Trainings (one card per class, once it has ended, time included), joined (when an admin connects the account), badges (on claim, grouped), personal bests (benchmarks and lifts, PBs only). |
| Not in v1 | User-written posts and photos, coach announcements and WOD posts, mentions, a gym filter (single tenant). |
| Retention | Posts are kept 12 months, then deleted with their reactions and comments. |
| Start | The feed starts empty on launch day: no backfill. |
| Reactions | One per person per post, changeable: Like, Love, Fire, Strong, Respect, Haha, Sad, drawn as emoji (an explicit exception to the "no emoji" UI rule). |
| Comments | On every post type, one level of replies, up to 500 characters, edit and delete your own. Admins remove anything, everyone can report. Trainers don't moderate. |
| Your posts | Anyone can take a post about them off the feed ("Remove from feed"), or take themselves off a training card. |
| Friends | Mutual friend requests (phase 3), a searchable directory of members who share, profile pages. |
| Nav | Staff: "Feed" right after Dashboard. Trainees: "Feed" takes the Exercises tab; Exercises moves to the Account sheet. |

## Concepts

- **Member:** an ACTIVE account. Its name and photo come from its trainee or trainer profile
  (never the nickname). An admin account without a profile needs a name: see open question A.
- **Post** (`feed_posts`): one row per thing that happened, with a type, its subject, its actor
  (the member it is about; none for a training card) and `postedAt`, the moment it entered the
  feed. The feed is newest `postedAt` first.
- **Sharing settings** (`feed_settings`, one row per account, created on first use): one switch
  per kind of activity (`trainings`, `badges`, `records`, `joined`), all off until the person
  chooses, plus `decidedAt`, when they last answered the prompt (null: show it).
- **Visibility is decided when the feed is read**, from the settings as they are then. No copy is
  taken when a post is made. Turning a switch off hides that kind of post at once, including old
  ones; turning it back on shows them again.

## Visibility rules

For a viewer V and a post P (pure `feed-visibility.ts`, unit-tested):

1. Removed posts (by an admin) are never shown. A post hidden by its actor is shown to nobody but
   the actor (on "Mine", marked as hidden, with "Show again").
2. A **personal post** (joined, badges, record): shown when V is the actor, or when the actor is
   an active member who shares that kind and hasn't blocked V (phase 3). "Friends only" sharing
   comes in phase 3.
3. A **training card**: its **participants** are the attendees with an active account (attendance
   at its gym, start and trainer) who haven't taken themselves off it. The card is shown to V
   when V is a participant or the coach, or when at least one participant shares trainings, or
   the coach does. What V sees of it:
   - the coach (name and photo, always: trainees already see who leads a class on the schedule)
   - the participants who share trainings, plus V themselves when V is one ("You")
   - "and N others": every other attendee, account or not, counted only.
4. Comments and reactions are actions a person takes in front of the members, so they are shown
   whether or not that person shares anything, on every post V can see.

## Activities

### Training card (`TRAINING`)
- **What:** a coach's class. The key is gym + start (`trainedAt`) + trainer, as attendance stores
  it, so two coaches at the same hour get a card each. The card shows the day and time, the gym,
  the coach, the workout's title when a scheduled training with a workout matches (gym and start),
  the visible participants and "and N others".
- **When:** saving attendance upserts the card (unique key) with `postedAt` = the later of the
  training's end and now. The card is visible only once `postedAt` ≤ now, so it appears once the
  training is over, never while people are at the gym. No job is needed.
  - The end is the matching week slot's training time, else a training time with that start,
    else the start + 60 min.
  - Attendance saved the next day for a past class gets `postedAt` = now, so late cards still
    reach the top.
- **Undo:** deleting attendance updates the card on read. When none is left for the key, the card
  is deleted with its reactions and comments.

### Joined (`JOINED`)
- **When:** an admin connects an account to a trainee or trainer profile
  (`POST /api/accounts/:id/link`), in the same transaction. Not for accounts connected before
  launch. Subject: the account.
- **Shown** once the person shares `joined`. The prompt asks new members first, so the delay is
  usually short. Text: "Welcome Maria to The Index", or "Welcome Coach Petar" for a trainer.
- **Undo:** deleting the account deletes it (cascade).

### Badges (`BADGES`)
- **When:** on claim (`claim`, `claimAll`), in the claim's transaction. One post lists every badge
  claimed. Claims by the same person within 30 minutes join their latest badges post, which moves
  up (`postedAt` = now), so seven separate claims on Jan 1 make one post: "Maria unlocked 7
  badges".
- **Shows:** each badge's art (`app-badge-art`), name, level and material, or month, or Grand
  Slam. Params snapshot what the text needs; the art is looked up when read.
- **Undo:** claimed badges are never taken back, so nothing to undo. An achievement can't be
  deleted once earned.

### Personal best (`RECORD`)
- **When:** a result is created or updated (`BenchmarkResultsService`) and is now the person's best
  of that benchmark (Rx and scaled apart, `personalBests`), whether it is the first result or a
  better one. Subject: the result.
- **Shows:** the benchmark and its score (`score-format.ts`), Rx or Scaled, the day, the note, and
  the improvement over the previous best when there is one ("+5 kg", "−0:12"). The first result
  reads "First Fran".
- **Undo:**
  - An edit that keeps it the best updates the params.
  - An edit or delete that makes it no longer the best deletes the post.
  - Deleting a result that becomes nobody's best does not post the next best (no old news).

## Reactions
- `feed_reactions` (`postId`, `accountId`) is the primary key, so there is one per person per
  post. `type` is one of `LIKE`, `LOVE`, `FIRE`, `STRONG`, `CLAP`, `HAHA`, `SAD` (text, like
  notification types).
- **On the card:** the 3 most used reactions and the total, then the viewer's own. Tapping the
  total lists who reacted, by reaction (a modal `<dialog>` with tabs).
- **Picking one:** a tap on "Like" toggles Like. A long press (phones) or hover and focus
  (desktop) opens the picker: a row of 7 buttons, each with an accessible name ("React with
  Love"). Keyboard: Enter on the button opens the picker, arrows move.

## Comments
- `feed_comments`: `id`, `postId`, `accountId`, `parentId` (a reply to a top-level comment; replies
  to replies attach to the same top-level comment), `body` (1–500 characters, trimmed, plain text,
  line breaks kept), `createdAt`, `editedAt`, `deletedAt`, `removedAt`.
- Deleting a comment with replies keeps it as "Comment deleted". Without replies it goes.
- **On the card:** the comment count and the latest comment. The post's page (`/feed/:postId`)
  has every comment, oldest first, with their replies and the comment box. Notifications lead
  there.
- Editing shows "edited".

## Moderation
- **Report** (posts and comments, everyone but the author): `feed_reports`, one per reporter and
  item. Every admin gets a `FEED_REPORTED` notification linking to the post. It is resolved (read
  for all admins) when an admin removes the item or dismisses the reports.
- **Remove** (admins): sets `removedAt` on the post or comment. The author isn't told. A removed
  comment shows as "Comment removed" while it has replies.
- **Remove from feed** (the actor, or a participant for a training card): hides the post, or
  takes the person off the card (`feed_post_exclusions`). "Show again" undoes it.

## Notifications
New types in theindex-api `notification-type.enum.ts`, rendered by the front's
`notification-view.ts` and linking to `/feed/:postId`:

| Type | To | Rule |
|---|---|---|
| `FEED_REACTIONS` | the actor of a personal post | One per post (the unique index), updated on each new reaction: unread again and moved up, with the latest reactor and the count ("Maria and 4 others reacted to your Back Squat PR"). Nobody gets one for a training card. |
| `FEED_COMMENTS` | a personal post's actor; on a training card, the coach; and on any post, those who commented before | One per post per recipient, updated likewise ("Ivan and 2 others commented on…"). |
| `FEED_REPLY` | the author of the comment replied to | Folded into `FEED_COMMENTS` for that post. |
| `FEED_REPORTED` | every admin | One per reported item. |

Nobody is notified of their own actions. This needs an "upsert" producer in
`NotificationsService` (insert, or update the params, clear `readAt` and set `createdAt` to now).

## Data model (theindex-api, `feed/`)

| Table | Columns |
|---|---|
| `feed_posts` | `id`, `type` (varchar), `actorAccountId` (null for TRAINING, cascade), `subjectId`, `locationId`, `trainerId`, `trainedAt` (TRAINING key), `params` jsonb, `postedAt`, `hiddenAt`, `removedAt`, `createdAt`. Unique (`type`, `subjectId`) for personal posts and (`locationId`, `trainedAt`, `trainerId`) for TRAINING. Index (`postedAt`, `id`). |
| `feed_settings` | `accountId` PK, `trainings`, `badges`, `records`, `joined` (bool, false), `decidedAt`, `updatedAt`. Phase 3 turns each switch into `NOBODY` / `FRIENDS` / `EVERYONE`; the column type is chosen so that change doesn't drop data. |
| `feed_reactions` | (`postId`, `accountId`) PK, `type`, `createdAt`. |
| `feed_comments` | as above; index (`postId`, `createdAt`). |
| `feed_post_exclusions` | (`postId`, `accountId`) PK. |
| `feed_reports` | `id`, `postId`, `commentId` (null for a post), `reporterAccountId`, `createdAt`, `resolvedAt`. Unique (reporter, post, comment). |
| Phase 3 | `friendships` (`accountA` < `accountB`, `since`), `friend_requests` (`from`, `to`, `createdAt`), `blocks` (`blocker`, `blocked`). |

Everything cascades from accounts and posts. Producers write posts inside their own transaction,
as notifications do.

## API (theindex-api, every role unless marked)

| Route | Answer |
|---|---|
| `GET /api/feed?tab=everyone\|mine&before=<cursor>&limit=20` | `{ posts, nextCursor }`. `everyone` is what V may see; `mine` is posts about V (including hidden ones). The cursor is (`postedAt`, `id`), so pages never repeat or skip a post when new ones arrive. |
| `GET /api/feed/new-count?after=<cursor>` | `{ count }` of visible posts newer than the newest V has (the "N new posts" pill, polled every minute while the tab is visible). |
| `GET /api/feed/posts/:id` | One post (404 when V can't see it). |
| `PUT /api/feed/posts/:id/reaction` `{ type }`, `DELETE` | V's reaction (200, the post's reaction summary). |
| `GET /api/feed/posts/:id/reactions` | Who reacted: `[{ member, type }]`. |
| `GET /api/feed/posts/:id/comments`, `POST` `{ body, parentId? }` | Comments, oldest first, with replies. |
| `PATCH /api/feed/comments/:id` `{ body }`, `DELETE` | The author's own; an admin's `DELETE` removes any comment. |
| `POST /api/feed/posts/:id/hide`, `/show` | The actor's (or participant's) "Remove from feed" and its undo. |
| `DELETE /api/feed/posts/:id` (ADMIN) | Removes a post. |
| `POST /api/feed/posts/:id/report`, `/comments/:id/report` | 200. 409 when it's your own. |
| `POST /api/feed/reports/dismiss` `{ postId, commentId? }` (ADMIN) | Resolves the reports. |
| `GET /api/feed/settings`, `PUT` `{ trainings, badges, records, joined }` | The switches; `PUT` sets `decidedAt`. |
| `GET /api/members/:accountId` (phase 2) | A profile page: name, photo, coach or member, since, and within their sharing: trainings count, badges, PRs. Their posts come from `GET /api/feed?member=:accountId`. |

**A post** looks like `{ id, type, postedAt, actor: Member | null, params, training?, reactions: { top, total, mine }, commentCount, latestComment, hidden, can: { hide, remove, report } }`.
- A `Member` is `{ accountId, name, photoUrl }`.
- `training` is `{ gym: { id, name }, startsAt, endsAt, workoutTitle, coach: Member-like, participants: Member[], othersCount, includesMe }`.

No payment status, subscription or nickname appears anywhere.

## Front (theindex-front)

- **Routes** (every role, inside the shell):
  - `/feed`: the feed page, `pages/feed/`.
  - `/feed/:postId`: a post with its comments.
  - `/feed/settings`: the sharing settings, also linked from My details.
  - `/members/:accountId`: a profile, phase 2.
- **Nav:**
  - Staff: "Feed" (a new `feed` icon) right after Dashboard in the Daily group. On phones it goes
    in the More sheet, since the staff tabs stay as they are (open question B).
  - Trainees: Home, Schedule, **Feed**, Records, Account. Exercises becomes a tile in the Account
    sheet, with Stats and Badges.
- **The feed page:**
  - `app-page-header` and the tab row Everyone / Mine (Friends in phase 3), kept as `?tab=`.
  - **Sharing prompt:** while `decidedAt` is null, or the person shares nothing, the first card is
    the invitation. It shows a preview of how their own latest activity would look, a primary
    **"Share my activity"** (everything on), **"Choose what to share"** (settings) and
    **"Not now"** (sets `decidedAt`; the card comes back as a slimmer reminder after 14 days).
    The copy is warm and short, and the BG text is checked at 320px.
  - **Infinite scroll:** an `IntersectionObserver` loads the next page, with a "Show more" button
    as the keyboard and fallback path. This is a deliberate exception to the numbered paging rule:
    a feed is read, not checked row by row.
  - **New posts:** the "N new posts" pill polls like the bell and scrolls to the top when tapped.
  - The usual four states: skeleton, error with "Try again", empty ("Nothing here yet…" with the
    share prompt), and "You're all caught up" at the end.
- **Cards:** `app-feed-post`, which renders the type's body:
  - `app-feed-training`: avatars, the coach, the gym, the time and the workout title
  - `app-feed-badges`: the badge art row
  - `app-feed-record`: the score and the improvement
  - `app-feed-joined`: the welcome line
  - then `app-feed-reactions`, the latest comment and the actions menu (Report / Remove from feed
    / Remove).
  - `feed-view.ts` is the pure model for the texts, a mirror of `notification-view.ts`.
  - Every avatar gets its `photoUrl`, as the CLAUDE.md rule asks.
- **Texts:** `feed.*` in both language files. Post texts are written from `params` in the
  reader's language. Comments are shown as written.
- **Holidays:** reacting with Fire or Strong to a PR can later call `HolidayService.celebrate`.
  Not in v1.

## Privacy policy (`privacy.*`, `PRIVACY_POLICY_UPDATED`)
Updated in the phase 1 front PR, in both languages:
- **Who sees your data:** members see what you choose to share in the Feed: the trainings you
  attended (day, time, gym, coach), the badges you claim, your personal bests and that you joined.
  Your comments and reactions are seen by the members who can see the post. Nothing is shared
  until you turn it on. Turning it off hides what you shared.
- **Purposes:** the feed under consent (Art. 6(1)(a)), alongside photos and results.
- **Retention:** feed posts 12 months; comments and reactions go with their post or account.

## Tests
- **API:**
  - Unit tests for `feed-visibility.ts`, the post params, the training end, and the PB and
    grouping rules.
  - `*.int-spec.ts` against Postgres for the producers (attendance, link, claim, results), the
    feed query with every visibility case, the cursor, reactions, comments, reports and the
    notification upserts.
  - An e2e suite for the routes and roles.
- **Front:**
  - Unit tests for `feed-view.ts`, the feed page (prompt, tabs, paging, the pill), the post page,
    the reaction picker and settings, all with `HttpTestingController`.
  - E2E journeys:
    - turning sharing on from the prompt
    - reacting and commenting
    - a non-sharer seeing "You trained with … and N others"
    - an admin removing a reported comment.

## Phases

| Phase | API PR | Front PR |
|---|---|---|
| **1. Feed** | `feed` module: posts, settings, the four producers, visibility, `GET /api/feed`, the post, `new-count`, hide/show, admin removal, retention in the daily job | `/feed`, `/feed/settings`, cards, sharing prompt, nav changes, privacy policy, translations |
| **2. Talk** | Reactions, comments, reports, notification upserts and types, `GET /api/members/:id` | Reactions and picker, the post page with comments, report and remove, the new notification texts, `/members/:id` |
| **3. Friends** | Requests, friendships, blocks, `FRIENDS` sharing, `?tab=friends`, directory and suggestions ("You trained together N times", among people who share trainings) | Friends tab, requests (and their notifications), directory, profile actions, block |

Phases 1 and 2 are the target for about Dec 18–20. Phase 3 follows, by Jan 1 if time allows.

## Open questions

- **A. Admins without a profile** have no name or photo today: the app shows their email's
  initials. Proposal: a "Name in the feed" field on Feed settings for admin accounts
  (`accounts.displayName`), required before they react or comment. Their photo comes later
  (photos belong to profiles), so initials until then. Alternatively, admins who want to take part
  get a trainer profile.
- **B. Staff on phones:** keep the tabs (Home, Schedule, Register, Trainees, More) with Feed first
  in the More sheet, or put Feed in place of Trainees (which moves to More)?
- **C. A trainer's classes:** a coach who shares trainings makes their classes' cards visible to
  everyone, even when no attendee shares (the card then shows only the coach and "N trained").
  Is that wanted, or should a card need at least one sharing attendee?
