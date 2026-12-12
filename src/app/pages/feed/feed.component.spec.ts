import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { answerConfirm } from '../../../testing/confirm';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import {
  actions,
  joinedPost,
  member,
  recordPost,
  settings,
  trainingPost,
} from '../../../testing/feed';
import { signInAs } from '../../../testing/jwt';
import {
  FeedPage,
  FeedService,
  FeedSettings,
} from '../../services/feed.service';
import {
  FEED_PAGE_SIZE,
  FeedComponent,
  NEW_POSTS_POLL_MS,
} from './feed.component';

@Component({ template: '' })
class StubComponent {}

describe('FeedComponent', () => {
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;
  let page: PageDriver;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'feed', component: FeedComponent },
          { path: '**', component: StubComponent },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const everyone = `/api/feed?limit=${FEED_PAGE_SIZE}`;

  async function open(
    feedPage: FeedPage,
    mine: FeedSettings = settings(),
    url = '/feed',
    request = everyone,
    incoming = 0,
  ) {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, FeedComponent);
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    http.expectOne('/api/feed/settings').flush(mine);
    // Members' Friends link says how many requests wait for them.
    if (mine.member) {
      http.expectOne('/api/friends/requests/count').flush({ incoming });
    }
    http.expectOne(request).flush(feedPage);
    await page.settle();
  }

  const posts = () =>
    page
      .queryAll('[data-testid^="feed-post-"]')
      .map((el) => el.dataset['testid']);
  const button = (text: string) =>
    page
      .queryAll<HTMLButtonElement>('button')
      .find(
        (b) =>
          b.getAttribute('aria-label') === text ||
          b.textContent?.trim() === text,
      );
  /** Opens a post's "⋯" menu, where Report and the Remove actions are. */
  const openMenu = async () => {
    button('More actions')!.click();
    await page.settle();
  };

  it('shows each kind of post newest first, with a class named by its coach and counted', async () => {
    signInAs('TRAINEE', { sub: 'account-ana' });
    await open({
      posts: [trainingPost(), recordPost(), joinedPost()],
      nextCursor: null,
    });

    expect(posts()).toEqual([
      'feed-post-post-training',
      'feed-post-post-record',
      'feed-post-post-joined',
    ]);
    const card = page.query('[data-testid="feed-post-post-training"]')!;
    expect(card.textContent).toContain('Training with Petar');
    expect(card.textContent).toContain('Lozenets');
    expect(card.textContent).toContain('Workout: Fran Friday');
    // Ana is the viewer here: "You", then the others counted.
    expect(
      card
        .querySelector('[data-testid="feed-training-count"]')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
    ).toBe('You and 6 others trained');
    const record = page.query('[data-testid="feed-post-post-record"]')!;
    expect(record.textContent).toContain(
      'Ana set a new personal best in Snatch',
    );
    expect(
      record.querySelector('[data-testid="feed-record-score"]')?.textContent,
    ).toBe('102.5 kg');
    expect(record.textContent).toContain('+5 kg');
    expect(page.text()).toContain('Welcome Ivan to The Index!');
    expect(page.text()).toContain("You're all caught up.");
  });

  it('a class nobody shares says only how many trained', async () => {
    signInAs('TRAINEE');
    const post = trainingPost();
    post.training!.participants = [];
    post.training!.othersCount = 9;
    await open({ posts: [post], nextCursor: null });

    expect(
      page.query('[data-testid="feed-training-count"]')?.textContent?.trim(),
    ).toBe('9 people trained');
  });

  it('shows no invitation to a member who shares nothing (the shell’s popup asks)', async () => {
    signInAs('TRAINEE');
    await open({ posts: [], nextCursor: null });

    expect(page.query('[data-testid="feed-invite"]')).toBeNull();
    expect(page.query('[data-testid="feed-invite-reminder"]')).toBeNull();
    expect(button('Share my activity')).toBeUndefined();
    expect(page.text()).toContain('Nothing here yet');
  });

  it('reloads when the sharing popup shares the member’s activity over the open feed', async () => {
    signInAs('TRAINEE');
    await open({ posts: [], nextCursor: null });

    // What the popup in the shell does on "Share my activity".
    TestBed.inject(FeedService)
      .updateSettings({ trainings: 'EVERYONE' })
      .subscribe();
    http.expectOne('/api/feed/settings').flush(
      settings({
        trainings: 'EVERYONE',
        decidedAt: '2026-12-01T10:00:00Z',
      }),
    );
    http.expectOne(everyone).flush({ posts: [joinedPost()], nextCursor: null });
    await page.settle();

    expect(posts()).toEqual(['feed-post-post-joined']);
  });

  it('keeps the list when the popup’s answer is "Not now"', async () => {
    signInAs('TRAINEE');
    await open({ posts: [trainingPost()], nextCursor: null });

    TestBed.inject(FeedService).updateSettings({}).subscribe();
    http
      .expectOne('/api/feed/settings')
      .flush(settings({ decidedAt: '2026-12-01T10:00:00Z' }));
    await page.settle();

    // No new request for the list (verify() in afterEach), and the post stays.
    expect(posts()).toEqual(['feed-post-post-training']);
  });

  it('an admin without a profile reads the feed: no invitation, no tabs', async () => {
    signInAs('ADMIN');
    await open(
      { posts: [trainingPost()], nextCursor: null },
      settings({ member: false, applicable: [] }),
    );

    expect(page.query('[data-testid="feed-invite"]')).toBeNull();
    expect(page.query('app-segmented-control')).toBeNull();
    expect(posts()).toEqual(['feed-post-post-training']);
  });

  it('Mine asks for the member’s own posts, kept in the address', async () => {
    signInAs('TRAINEE');
    await open(
      { posts: [], nextCursor: null },
      settings({ records: 'EVERYONE' }),
    );

    await page.click('app-segmented-control input[value="mine"]');
    http
      .expectOne(`/api/feed?tab=mine&limit=${FEED_PAGE_SIZE}`)
      .flush({ posts: [recordPost()], nextCursor: null });
    await page.settle();

    expect(router.url).toBe('/feed?tab=mine');
    expect(posts()).toEqual(['feed-post-post-record']);
  });

  it('"Show more" asks for the posts after the last one and adds them', async () => {
    signInAs('TRAINEE');
    await open(
      { posts: [trainingPost()], nextCursor: 'next-1' },
      settings({ records: 'EVERYONE' }),
    );

    button('Show more')!.click();
    http
      .expectOne(`/api/feed?before=next-1&limit=${FEED_PAGE_SIZE}`)
      .flush({ posts: [recordPost()], nextCursor: null });
    await page.settle();

    expect(posts()).toEqual([
      'feed-post-post-training',
      'feed-post-post-record',
    ]);
    expect(button('Show more')).toBeUndefined();
  });

  it('says when new posts came in, and shows them from the top', async () => {
    signInAs('TRAINEE');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    await open(
      { posts: [trainingPost()], nextCursor: null },
      settings({ records: 'EVERYONE' }),
    );

    vi.advanceTimersByTime(NEW_POSTS_POLL_MS);
    http
      .expectOne('/api/feed/new-count?after=cursor-training')
      .flush({ count: 2 });
    await page.settle();
    const pill = page.query<HTMLButtonElement>(
      '[data-testid="feed-new-posts"]',
    );
    expect(pill?.textContent?.trim()).toBe('2 new posts');

    pill!.click();
    http
      .expectOne(everyone)
      .flush({ posts: [joinedPost(), trainingPost()], nextCursor: null });
    await page.settle();
    expect(posts()).toEqual([
      'feed-post-post-joined',
      'feed-post-post-training',
    ]);
    expect(page.query('[data-testid="feed-new-posts"]')).toBeNull();
  });

  it('takes a post off the feed and back', async () => {
    signInAs('TRAINEE', { sub: 'account-ana' });
    const mine = recordPost({
      can: actions({ hide: true, show: false, remove: false }),
    });
    await open(
      { posts: [mine], nextCursor: null },
      settings({ records: 'EVERYONE' }),
    );

    expect(button('Remove from feed')).toBeUndefined();
    await openMenu();
    button('Remove from feed')!.click();
    const hide = http.expectOne('/api/feed/posts/post-record/hide');
    expect(hide.request.method).toBe('POST');
    hide.flush({
      ...mine,
      hidden: true,
      can: actions({ hide: false, show: true, remove: false }),
    });
    await page.settle();
    expect(page.text()).toContain("Only you see this: it's off the feed.");

    button('Show again')!.click();
    http
      .expectOne('/api/feed/posts/post-record/show')
      .flush({ ...mine, hidden: false });
    await page.settle();
    expect(page.text()).not.toContain('Only you see this');
  });

  it('an admin removes a post for everyone after confirming; a failure keeps the list', async () => {
    signInAs('ADMIN', { trainerProfileId: 'coach-1' });
    const post = joinedPost({
      actor: member('Ivan'),
      can: actions({ hide: false, show: false, remove: true }),
    });
    await open({ posts: [post, trainingPost()], nextCursor: null });
    await openMenu();
    button('Remove for everyone')!.click();
    expect(await answerConfirm(false)).toEqual({
      title: 'Remove post',
      message: "Remove this post for everyone? This can't be undone.",
      confirm: 'Remove',
      cancel: 'Cancel',
    });
    await page.settle();
    http.expectNone('/api/feed/posts/post-joined');

    await openMenu();
    button('Remove for everyone')!.click();
    await answerConfirm(true);
    const notFound = apiError('Post not found', 404);
    http
      .expectOne('/api/feed/posts/post-joined')
      .flush(notFound.body, notFound.options);
    await page.settle();
    expect(page.alert()).toBe('Post not found');
    expect(posts()).toHaveLength(2);

    await openMenu();
    button('Remove for everyone')!.click();
    await answerConfirm(true);
    const remove = http.expectOne('/api/feed/posts/post-joined');
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ removed: true });
    await page.settle();
    expect(posts()).toEqual(['feed-post-post-training']);
  });

  it('a failed first load offers to try again', async () => {
    signInAs('TRAINEE');
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/feed', FeedComponent);
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    http
      .expectOne('/api/feed/settings')
      .flush(settings({ records: 'EVERYONE' }));
    http.expectOne('/api/friends/requests/count').flush({ incoming: 0 });
    const failed = apiError('Server down', 500);
    http.expectOne(everyone).flush(failed.body, failed.options);
    await page.settle();
    expect(page.text()).toContain("Couldn't load the feed");

    button('Try again')!.click();
    http
      .expectOne(everyone)
      .flush({ posts: [trainingPost()], nextCursor: null });
    await page.settle();
    expect(posts()).toEqual(['feed-post-post-training']);
  });

  it('Friends asks for the friends’ posts, keeps its own new-posts count, and links to finding people when empty', async () => {
    signInAs('TRAINEE');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const friendsTab = `/api/feed?tab=friends&limit=${FEED_PAGE_SIZE}`;
    await open(
      { posts: [joinedPost()], nextCursor: null },
      settings({ records: 'EVERYONE' }),
      '/feed?tab=friends',
      friendsTab,
    );
    expect(
      page.query<HTMLInputElement>(
        'app-segmented-control input[value="friends"]',
      )?.checked,
    ).toBe(true);

    vi.advanceTimersByTime(NEW_POSTS_POLL_MS);
    const poll = http.expectOne((r) => r.url === '/api/feed/new-count');
    expect(poll.request.params.get('after')).toBe('cursor-joined');
    expect(poll.request.params.get('tab')).toBe('friends');
    poll.flush({ count: 0 });

    await page.click('app-segmented-control input[value="everyone"]');
    http.expectOne(everyone).flush({ posts: [], nextCursor: null });
    await page.settle();
    await page.click('app-segmented-control input[value="friends"]');
    http.expectOne(friendsTab).flush({ posts: [], nextCursor: null });
    await page.settle();
    expect(page.text()).toContain('Nothing from your friends yet');
    const find = page
      .queryAll<HTMLAnchorElement>('a')
      .find((a) => a.textContent?.trim() === 'Find people');
    expect(find?.getAttribute('href')).toBe('/feed/friends?tab=find');
  });

  it('the Friends link says how many requests wait, and opens them', async () => {
    signInAs('TRAINEE');
    await open(
      { posts: [], nextCursor: null },
      settings({ records: 'EVERYONE' }),
      '/feed',
      everyone,
      2,
    );
    const link = page.query<HTMLAnchorElement>(
      '[data-testid="feed-friends-link"]',
    )!;
    expect(link.querySelector('.feed__badge')?.textContent?.trim()).toBe('2');
    expect(
      [...link.querySelectorAll('.visually-hidden')].map((e) =>
        e.textContent?.trim(),
      ),
    ).toEqual(['Friends', '2 requests waiting']);
    expect(link.getAttribute('href')).toBe('/feed/friends?tab=requests');
  });
});
