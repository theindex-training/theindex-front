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
import { actions, comment, recordPost } from '../../../testing/feed';
import { signInAs } from '../../../testing/jwt';
import { FeedComment, FeedPost } from '../../services/feed.service';
import { FeedPostPageComponent } from './feed-post-page.component';

@Component({ template: '' })
class StubComponent {}

describe('FeedPostPageComponent', () => {
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;
  let page: PageDriver;

  beforeEach(async () => {
    localStorage.clear();
    signInAs('TRAINEE', { sub: 'account-ana' });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'feed/posts/:postId', component: FeedPostPageComponent },
          { path: '**', component: StubComponent },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  async function open(post: FeedPost, comments: FeedComment[]) {
    await harness.navigateByUrl(
      `/feed/posts/${post.id}`,
      FeedPostPageComponent,
    );
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    http.expectOne(`/api/feed/posts/${post.id}`).flush(post);
    http.expectOne(`/api/feed/posts/${post.id}/comments`).flush(comments);
    await page.settle();
  }

  const button = (name: string, within?: Element) =>
    Array.from((within ?? page.root()).querySelectorAll('button')).find(
      (b) => b.textContent?.replace(/\s+/g, ' ').trim() === name,
    );
  const ofComment = (id: string) =>
    page.query(`[data-testid="feed-comment-${id}"]`)!;

  it('shows the post and its comments with their replies, and no comment link', async () => {
    const first = comment('c1', 'Boris', 'Strong!', {
      replies: [comment('c2', 'Ana', 'Thanks!', { parentId: 'c1' })],
    });
    await open(recordPost({ commentCount: 2 }), [first]);
    expect(page.text()).toContain('Ana set a new personal best in Snatch');
    expect(page.query('[data-testid="feed-comments-post-record"]')).toBeNull();
    expect(page.query('#feed-comments-title')?.textContent?.trim()).toBe(
      '2 comments',
    );
    expect(ofComment('c1').textContent).toContain('Strong!');
    expect(ofComment('c2').textContent).toContain('Thanks!');
    // Only top-level comments take replies.
    expect(button('Reply', ofComment('c1'))).toBeDefined();
    expect(button('Reply', ofComment('c2'))).toBeUndefined();
  });

  it('posts a comment (trimmed by the API), and the count goes up', async () => {
    await open(recordPost(), []);
    expect(page.text()).toContain('No comments yet');
    const send = button('Post comment')!;
    expect(send.disabled).toBe(true);

    await page.type('#feed-comment', '  Great lift!  ');
    expect(page.text()).toContain('11 of 500 characters.');
    await page.submit('form.feed-comments__form');
    const post = http.expectOne('/api/feed/posts/post-record/comments');
    expect(post.request.body).toEqual({ body: '  Great lift!  ' });
    post.flush(comment('c9', 'Ana', 'Great lift!'));
    await page.settle();
    expect(ofComment('c9').textContent).toContain('Great lift!');
    expect(page.query('#feed-comments-title')?.textContent?.trim()).toBe(
      '1 comment',
    );
    expect(page.query<HTMLTextAreaElement>('#feed-comment')!.value).toBe('');
  });

  it('replies to a comment under it', async () => {
    await open(recordPost(), [comment('c1', 'Boris', 'Strong!')]);
    button('Reply', ofComment('c1'))!.click();
    await page.settle();
    await page.type('#reply-c1', 'Thanks!');
    await page.submit('form.feed-comments__replies');
    const post = http.expectOne('/api/feed/posts/post-record/comments');
    expect(post.request.body).toEqual({ body: 'Thanks!', parentId: 'c1' });
    post.flush(comment('c2', 'Ana', 'Thanks!', { parentId: 'c1' }));
    await page.settle();
    expect(
      page.query('.feed-comments__replies [data-testid="feed-comment-c2"]'),
    ).not.toBeNull();
  });

  it('edits and deletes the author’s own comment, then shows the thread as the API has it', async () => {
    const mine = comment('c1', 'Ana', 'Strng!', {
      can: { edit: true, delete: true, remove: false, report: false },
    });
    await open(recordPost({ commentCount: 1 }), [mine]);

    button('Edit', ofComment('c1'))!.click();
    await page.settle();
    await page.type('#edit-c1', 'Strong!');
    button('Save', ofComment('c1'))!.click();
    const patch = http.expectOne('/api/feed/comments/c1');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ body: 'Strong!' });
    patch.flush({ ...mine, body: 'Strong!', editedAt: '2026-12-01T19:00:00Z' });
    await page.settle();
    expect(ofComment('c1').textContent).toContain('Strong!');
    expect(ofComment('c1').textContent).toContain('edited');

    button('Delete', ofComment('c1'))!.click();
    expect(await answerConfirm(true)).toEqual({
      title: 'Delete comment',
      message: 'Delete your comment?',
      confirm: 'Delete',
      cancel: 'Cancel',
    });
    http.expectOne('/api/feed/comments/c1').flush({ deleted: true });
    http.expectOne('/api/feed/posts/post-record/comments').flush([]);
    await page.settle();
    expect(page.query('[data-testid="feed-comment-c1"]')).toBeNull();
    expect(page.query('#feed-comments-title')?.textContent?.trim()).toBe(
      'Comments',
    );
  });

  it('a deleted comment with replies stays as a placeholder; others’ comments can be reported', async () => {
    const gone = comment('c1', 'Boris', '', {
      author: null,
      body: null,
      deleted: true,
      can: { edit: false, delete: false, remove: false, report: false },
      replies: [comment('c2', 'Chris', 'Me too', { parentId: 'c1' })],
    });
    await open(recordPost(), [gone]);
    expect(ofComment('c1').textContent?.trim()).toBe('Comment deleted');

    button('Report', ofComment('c2'))!.click();
    expect(await answerConfirm(true)).toEqual({
      title: 'Report comment',
      message: 'Report this comment to the admins?',
      confirm: 'Report',
      cancel: 'Cancel',
    });
    http.expectOne('/api/feed/comments/c2/report').flush({ reported: true });
    await page.settle();
    expect(page.text()).toContain('Thanks. The admins will have a look.');
  });

  it('an admin removes a reported comment or dismisses its report', async () => {
    signInAs('ADMIN');
    const reported = comment('c1', 'Boris', 'Rude', {
      reportCount: 1,
      can: { edit: false, delete: false, remove: true, report: false },
    });
    await open(
      recordPost({
        can: actions({ react: false, comment: false, report: false }),
      }),
      [reported],
    );
    expect(page.query('#feed-comment')).toBeNull();

    button('Dismiss reports', ofComment('c1'))!.click();
    const dismiss = http.expectOne('/api/feed/reports/dismiss');
    expect(dismiss.request.body).toEqual({
      postId: 'post-record',
      commentId: 'c1',
    });
    dismiss.flush({ dismissed: true });
    await page.settle();
    expect(ofComment('c1').textContent).not.toContain('report');

    button('Remove', ofComment('c1'))!.click();
    expect(await answerConfirm(true)).toEqual({
      title: 'Remove comment',
      message: 'Remove this comment for everyone?',
      confirm: 'Remove',
      cancel: 'Cancel',
    });
    const del = http.expectOne('/api/feed/comments/c1');
    expect(del.request.method).toBe('DELETE');
    del.flush({ deleted: true });
    http.expectOne('/api/feed/posts/post-record/comments').flush([]);
    await page.settle();
    expect(page.query('[data-testid="feed-comment-c1"]')).toBeNull();
  });

  it('a post the viewer can’t see says so and links back to the feed', async () => {
    await harness.navigateByUrl('/feed/posts/gone', FeedPostPageComponent);
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    const failed = apiError('Post not found', 404);
    http.expectOne('/api/feed/posts/gone').flush(failed.body, failed.options);
    // The comments' request is cancelled with the failed post (forkJoin).
    expect(http.expectOne('/api/feed/posts/gone/comments').cancelled).toBe(
      true,
    );
    await page.settle();
    expect(page.text()).toContain("Couldn't load the post");
    expect(page.text()).toContain('Post not found');
    expect(router.url).toBe('/feed/posts/gone');
  });
});
