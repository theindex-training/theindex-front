import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { answerConfirm } from '../../../testing/confirm';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import {
  actions,
  member,
  noReactions,
  recordPost,
} from '../../../testing/feed';
import { signInAs } from '../../../testing/jwt';
import { FeedPost, ReactionSummary } from '../../services/feed.service';
import { FeedListComponent } from './feed-list.component';

describe('FeedListComponent', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<FeedListComponent>;
  let page: PageDriver;
  let changes: FeedPost[][];

  beforeEach(() => {
    localStorage.clear();
    signInAs('TRAINEE');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = vi.fn(function (
      this: HTMLDialogElement,
    ) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (
      this: HTMLDialogElement,
    ) {
      this.removeAttribute('open');
    });
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  async function render(posts: FeedPost[]) {
    fixture = TestBed.createComponent(FeedListComponent);
    fixture.componentRef.setInput('posts', posts);
    changes = [];
    fixture.componentInstance.postsChange.subscribe((p) => changes.push(p));
    page = driver(
      () => fixture.nativeElement as HTMLElement,
      () => fixture.whenStable(),
    );
    fixture.detectChanges();
    await page.settle();
  }

  const button = (name: string) =>
    page
      .queryAll<HTMLButtonElement>('button')
      .find(
        (b) =>
          b.getAttribute('aria-label') === name ||
          b.textContent?.replace(/\s+/g, ' ').trim() === name,
      );
  const summary = (over: Partial<ReactionSummary> = {}): ReactionSummary => ({
    ...noReactions(),
    ...over,
  });

  it('a tap gives Like at once and keeps the API’s count; another takes it back', async () => {
    await render([recordPost()]);
    const like = button('Like')!;
    expect(like.getAttribute('aria-pressed')).toBe('false');

    like.click();
    await page.settle();
    expect(button('1 reaction: see who')).toBeDefined();
    const put = http.expectOne('/api/feed/posts/post-record/reaction');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ type: 'LIKE' });
    put.flush(
      summary({
        counts: { ...noReactions().counts, LIKE: 3 },
        total: 3,
        top: ['LIKE'],
        mine: 'LIKE',
      }),
    );
    await page.settle();
    expect(button('3 reactions: see who')).toBeDefined();
    expect(changes.at(-1)?.[0].reactions.total).toBe(3);

    button('Like')!.click();
    const del = http.expectOne('/api/feed/posts/post-record/reaction');
    expect(del.request.method).toBe('DELETE');
    del.flush(
      summary({
        counts: { ...noReactions().counts, LIKE: 2 },
        total: 2,
        top: ['LIKE'],
      }),
    );
    await page.settle();
    expect(button('2 reactions: see who')).toBeDefined();
  });

  it('one reaction change at a time per post: a second tap waits for the first (Codex review)', async () => {
    await render([recordPost()]);
    button('Like')!.click();
    await page.settle();
    expect(button('Like')!.disabled).toBe(true);
    button('Like')!.click();
    const [put] = http.match('/api/feed/posts/post-record/reaction');
    expect(http.match('/api/feed/posts/post-record/reaction')).toEqual([]);
    put.flush(
      summary({
        counts: { ...noReactions().counts, LIKE: 1 },
        total: 1,
        top: ['LIKE'],
        mine: 'LIKE',
      }),
    );
    await page.settle();
    expect(button('Like')!.disabled).toBe(false);
  });

  it('the picker gives another reaction; a refused one is set back and says so', async () => {
    await render([recordPost()]);
    button('Choose a reaction')!.click();
    await page.settle();
    button('Fire')!.click();
    const put = http.expectOne('/api/feed/posts/post-record/reaction');
    expect(put.request.body).toEqual({ type: 'FIRE' });
    const failed = apiError('Post not found', 404);
    put.flush(failed.body, failed.options);
    await page.settle();
    expect(page.alert()).toBe('Post not found');
    expect(button('1 reaction: see who')).toBeUndefined();
  });

  it('lists who reacted in a dialog', async () => {
    await render([
      recordPost({
        reactions: summary({
          counts: { ...noReactions().counts, FIRE: 1 },
          total: 1,
          top: ['FIRE'],
        }),
      }),
    ]);
    button('1 reaction: see who')!.click();
    http.expectOne('/api/feed/posts/post-record/reactions').flush([
      {
        member: member('Boris'),
        type: 'FIRE',
        createdAt: '2026-12-01T10:00:00Z',
      },
    ]);
    await page.settle();
    const list = page.query('[data-testid="feed-who"]')!;
    expect(list.textContent).toContain('Boris');
    expect(list.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      'Fire',
    );
  });

  it('reports a post after confirming, and thanks', async () => {
    await render([recordPost()]);
    // Report is in the post's "⋯" menu, which closes once an action is chosen.
    expect(button('Report')).toBeUndefined();
    button('More actions')!.click();
    await page.settle();
    expect(button('More actions')!.getAttribute('aria-expanded')).toBe('true');
    button('Report')!.click();
    await page.settle();
    expect(button('Report')).toBeUndefined();
    expect(await answerConfirm(true)).toEqual({
      title: 'Report post',
      message: 'Report this post to the admins?',
      confirm: 'Report',
      cancel: 'Cancel',
    });
    await page.settle();
    const post = http.expectOne('/api/feed/posts/post-record/report');
    expect(post.request.method).toBe('POST');
    post.flush({ reported: true });
    await page.settle();
    expect(page.text()).toContain('Thanks. The admins will have a look.');
  });

  it('an admin sees the waiting reports and dismisses them', async () => {
    signInAs('ADMIN');
    await render([
      recordPost({
        reportCount: 2,
        can: actions({
          report: false,
          react: false,
          comment: false,
          remove: true,
        }),
      }),
    ]);
    expect(page.text()).toContain('2 reports waiting');
    expect(button('Like')).toBeUndefined();
    button('Dismiss reports')!.click();
    const dismiss = http.expectOne('/api/feed/reports/dismiss');
    expect(dismiss.request.body).toEqual({ postId: 'post-record' });
    dismiss.flush({ dismissed: true });
    await page.settle();
    expect(page.text()).not.toContain('reports waiting');
  });

  it('shows the newest comment and links to the post’s page', async () => {
    await render([
      recordPost({
        commentCount: 2,
        latestComment: {
          id: 'c2',
          author: member('Boris'),
          body: 'Strong!',
          createdAt: '2026-12-01T11:00:00Z',
        },
      }),
    ]);
    const link = page.query<HTMLAnchorElement>(
      '[data-testid="feed-comments-post-record"]',
    )!;
    expect(link.getAttribute('aria-label')).toBe('2 comments');
    expect(link.textContent?.trim()).toBe('2');
    expect(link.getAttribute('href')).toBe('/feed/posts/post-record');
    expect(page.text()).toContain('Boris Strong!');
  });
});
