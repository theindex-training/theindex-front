import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { answerConfirm, openConfirm } from '../../../testing/confirm';
import { PageDriver, driver } from '../../../testing/dom';
import { joinedPost, member, recordPost } from '../../../testing/feed';
import { signInAs } from '../../../testing/jwt';
import { MemberPage } from '../../services/feed.service';
import { FEED_PAGE_SIZE } from './feed.component';
import { MemberPageComponent } from './member-page.component';

@Component({ template: '' })
class StubComponent {}

describe('MemberPageComponent', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let page: PageDriver;

  beforeEach(async () => {
    localStorage.clear();
    signInAs('TRAINEE');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'members/:accountId', component: MemberPageComponent },
          { path: '**', component: StubComponent },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  const ana = (over: Partial<MemberPage> = {}): MemberPage => ({
    member: member('Ana'),
    isMe: false,
    memberSince: '2026-03-10T10:00:00Z',
    shares: {
      trainings: 'EVERYONE',
      badges: 'NOBODY',
      records: 'EVERYONE',
      joined: 'EVERYONE',
    },
    relation: 'NONE',
    friendsSince: null,
    trainings: 42,
    badges: null,
    personalBests: [
      {
        benchmark: {
          id: 'snatch',
          kind: 'LIFT',
          name: 'Snatch',
          scoreType: 'LOAD',
          timeCapSeconds: null,
        },
        scaled: false,
        score: {
          timeSeconds: null,
          capped: false,
          rounds: null,
          reps: null,
          loadKg: 60,
        },
        performedOn: '2026-11-20',
      },
    ],
    ...over,
  });

  async function open(answer: MemberPage, nextCursor: string | null = null) {
    await harness.navigateByUrl('/members/account-ana', MemberPageComponent);
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    http.expectOne('/api/members/account-ana').flush(answer);
    http
      .expectOne(`/api/feed?member=account-ana&limit=${FEED_PAGE_SIZE}`)
      .flush({ posts: [recordPost()], nextCursor });
    await page.settle();
  }

  it('shows what the member shares and their posts', async () => {
    await open(ana());
    expect(page.query('h1')?.textContent).toContain('Ana');
    expect(page.text()).toContain('Member since March 2026');
    expect(
      page.query('[data-testid="member-trainings"]')?.textContent?.trim(),
    ).toBe('42');
    expect(page.query('[data-testid="member-badges"]')).toBeNull();
    const bests = page.query('[data-testid="member-bests"]')!;
    expect(bests.textContent).toContain('Snatch');
    expect(bests.textContent).toContain('60 kg');
    expect(page.query('[data-testid="feed-post-post-record"]')).not.toBeNull();
  });

  it('says when they share nothing; "Show more" asks for the next posts', async () => {
    await open(
      ana({ trainings: null, personalBests: null, shares: {} }),
      'next-1',
    );
    expect(
      page.query('[data-testid="member-shares-nothing"]')?.textContent,
    ).toContain("Ana doesn't share their activity yet.");
    const more = Array.from(page.root().querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Show more',
    )!;
    more.click();
    http
      .expectOne(
        `/api/feed?member=account-ana&before=next-1&limit=${FEED_PAGE_SIZE}`,
      )
      .flush({ posts: [joinedPost()], nextCursor: null });
    await page.settle();
    expect(page.query('[data-testid="feed-post-post-joined"]')).not.toBeNull();
  });

  it('a pending "Show more" is dropped when another member\u2019s page opens (Codex review)', async () => {
    await open(ana(), 'next-1');
    Array.from(page.root().querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Show more')!
      .click();
    const pending = http.expectOne(
      `/api/feed?member=account-ana&before=next-1&limit=${FEED_PAGE_SIZE}`,
    );

    await harness.navigateByUrl('/members/account-boris', MemberPageComponent);
    expect(pending.cancelled).toBe(true);
    http
      .expectOne('/api/members/account-boris')
      .flush(ana({ member: member('Boris') }));
    http
      .expectOne(`/api/feed?member=account-boris&limit=${FEED_PAGE_SIZE}`)
      .flush({ posts: [joinedPost()], nextCursor: null });
    await page.settle();
    expect(page.query('[data-testid="feed-post-post-record"]')).toBeNull();
    expect(page.query('[data-testid="feed-post-post-joined"]')).not.toBeNull();
  });

  it('one’s own page links to what one shares', async () => {
    await open(ana({ isMe: true, trainings: null, personalBests: null }));
    expect(page.query('[data-testid="member-shares-nothing"]')).toBeNull();
    expect(page.query('a[href="/feed/settings"]')?.textContent?.trim()).toBe(
      'What I share',
    );
  });

  const buttonNamed = (name: string) =>
    page.query<HTMLButtonElement>(`button[aria-label="${name}"]`);
  // Unfriend and Block are in the "⋯" menu at the top of the page.
  const openMenu = () => {
    buttonNamed('More for Ana')!.click();
    return page
      .queryAll('[data-testid="member-menu"] .action-menu__item')
      .map((item) => item.textContent?.trim());
  };

  it('asks to be friends, then shows the page again with the new standing', async () => {
    await open(ana());
    buttonNamed('Add Ana as a friend')!.click();
    const ask = http.expectOne('/api/friends/requests');
    expect(ask.request.method).toBe('POST');
    expect(ask.request.body).toEqual({ accountId: 'account-ana' });
    ask.flush({ relation: 'REQUEST_SENT' });
    http
      .expectOne('/api/members/account-ana')
      .flush(ana({ relation: 'REQUEST_SENT' }));
    http
      .expectOne(`/api/feed?member=account-ana&limit=${FEED_PAGE_SIZE}`)
      .flush({ posts: [], nextCursor: null });
    await page.settle();
    expect(page.text()).toContain('Request sent');
    expect(buttonNamed('Withdraw your request to Ana')).not.toBeNull();
  });

  it('accepts a request; a friend is unfriended only after confirming', async () => {
    await open(ana({ relation: 'REQUEST_RECEIVED' }));
    buttonNamed('Accept Ana’s request')!.click();
    const accept = http.expectOne('/api/friends/requests/account-ana/accept');
    expect(accept.request.method).toBe('POST');
    accept.flush({ relation: 'FRIENDS' });
    http
      .expectOne('/api/members/account-ana')
      .flush(
        ana({ relation: 'FRIENDS', friendsSince: '2026-12-01T10:00:00Z' }),
      );
    http
      .expectOne(`/api/feed?member=account-ana&limit=${FEED_PAGE_SIZE}`)
      .flush({ posts: [], nextCursor: null });
    await page.settle();
    expect(
      page.query('[data-testid="member-friends-since"]')?.textContent?.trim(),
    ).toBe('Friends since 1 Dec 2026');

    // Friends need no button: "Friends since" says it.
    expect(page.query('[data-testid="member-actions"]')).toBeNull();
    expect(openMenu()).toEqual(['Unfriend', 'Block']);
    page.query<HTMLButtonElement>('[data-testid="member-unfriend"]')!.click();
    expect(await answerConfirm(false)).toEqual({
      title: 'Unfriend',
      message: 'Unfriend Ana? They aren’t told.',
      confirm: 'Unfriend',
      cancel: 'Cancel',
    });
    await page.settle();
    http.expectNone('/api/friends/account-ana');
  });

  it('says when they share only with friends, so asking makes sense', async () => {
    await open(
      ana({
        trainings: null,
        personalBests: null,
        shares: { trainings: 'FRIENDS', records: 'NOBODY' },
      }),
    );
    expect(
      page.query('[data-testid="member-shares-friends"]')?.textContent,
    ).toContain('Ana shares with friends only.');
    expect(page.query('[data-testid="member-shares-nothing"]')).toBeNull();
  });

  it('blocks after confirming and goes back to the feed', async () => {
    await open(ana());
    expect(openMenu()).toEqual(['Block']);
    page.query<HTMLButtonElement>('[data-testid="member-block"]')!.click();
    const asked = await answerConfirm(true);
    expect(asked.title).toBe('Block member');
    expect(asked.message).toContain('Block Ana?');
    expect(asked.confirm).toBe('Block');
    const block = http.expectOne('/api/friends/blocks/account-ana');
    expect(block.request.method).toBe('PUT');
    block.flush({ relation: 'BLOCKED' });
    await page.settle();
    expect(TestBed.inject(Router).url).toBe('/feed');
  });

  it('going to another member while Block is asked blocks nobody', async () => {
    await open(ana());
    openMenu();
    page.query<HTMLButtonElement>('[data-testid="member-block"]')!.click();
    expect(openConfirm()?.message).toContain('Block Ana?');

    // The browser's Back, say: the page is reused for Boris.
    await harness.navigateByUrl('/members/account-boris', MemberPageComponent);
    expect(openConfirm()).toBeNull();
    http
      .expectOne('/api/members/account-boris')
      .flush(ana({ member: member('Boris') }));
    http
      .expectOne(`/api/feed?member=account-boris&limit=${FEED_PAGE_SIZE}`)
      .flush({ posts: [], nextCursor: null });
    await page.settle();
    http.expectNone((req) => req.url.startsWith('/api/friends/blocks'));
  });

  it('a failed action says so and keeps the page', async () => {
    await open(ana());
    buttonNamed('Add Ana as a friend')!.click();
    http
      .expectOne('/api/friends/requests')
      .flush(
        { statusCode: 404, message: 'Member not found' },
        { status: 404, statusText: 'Not Found' },
      );
    await page.settle();
    expect(page.alert()).toBe('Member not found');
    expect(page.query('[data-testid="member-trainings"]')).not.toBeNull();
  });

  it('an admin without a profile gets no friend actions', async () => {
    signInAs('ADMIN');
    await open(ana());
    expect(page.query('[data-testid="member-actions"]')).toBeNull();
    expect(page.query('[data-testid="member-menu"]')).toBeNull();
  });
});
