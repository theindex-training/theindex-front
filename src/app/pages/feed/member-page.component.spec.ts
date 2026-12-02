import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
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

  afterEach(() => http.verify());

  const ana = (over: Partial<MemberPage> = {}): MemberPage => ({
    member: member('Ana'),
    isMe: false,
    memberSince: '2026-03-10T10:00:00Z',
    shares: { trainings: true, badges: false, records: true, joined: true },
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
});
