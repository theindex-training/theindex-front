import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  badgesPost,
  feedBadge,
  feedSpecialBadge,
  member,
  trainingPost,
} from '../../../testing/feed';
import { FeedPost } from '../../services/feed.service';
import { FeedPostComponent } from './feed-post.component';

async function render(
  post: FeedPost,
  myAccountId: string | null = null,
): Promise<HTMLElement> {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(FeedPostComponent);
  fixture.componentInstance.post = post;
  fixture.componentInstance.myAccountId = myAccountId;
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

const text = (el: Element | null | undefined): string =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('FeedPostComponent: a badges post with a special badge', () => {
  it('names it in the title and shows it in its own panel, before the others', async () => {
    const root = await render(badgesPost());

    expect(text(root.querySelector('.feed-post__title'))).toBe(
      'Ana was awarded “Power for Two” and unlocked a badge',
    );

    const panel = root.querySelector<HTMLElement>(
      '[data-testid="feed-special-badge-tb-power"]',
    );
    expect(text(panel?.querySelector('.special__label'))).toBe('Special badge');
    expect(text(panel?.querySelector('.special__name'))).toBe('Power for Two');
    // Line breaks are kept for `white-space: pre-line`.
    expect(panel?.querySelector('.special__description')?.textContent).toBe(
      'Trained through her pregnancy.\nStrong for two.',
    );

    // The other badges keep their row, after the panel, without the special one.
    const row = root.querySelector('.feed-post__badges');
    expect(
      [...(row?.querySelectorAll('li > span') ?? [])].map((li) => text(li)),
    ).toEqual(['The Grind · Chalk']);
    expect(
      panel!.compareDocumentPosition(row!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shows only the panel when the post holds just the special badge', async () => {
    const root = await render(badgesPost({ badges: [feedSpecialBadge()] }));

    expect(
      root.querySelector('[data-testid="feed-special-badge-tb-power"]'),
    ).not.toBeNull();
    expect(root.querySelector('.feed-post__badges')).toBeNull();
  });

  it('leaves out the description when there is none', async () => {
    const root = await render(
      badgesPost({ badges: [feedSpecialBadge({ description: null })] }),
    );

    expect(root.querySelector('.special__description')).toBeNull();
    expect(text(root.querySelector('.special__name'))).toBe('Power for Two');
  });

  it('has no panel without a special badge', async () => {
    const root = await render(badgesPost({ badges: [feedBadge()] }));

    expect(root.querySelector('app-feed-special-badge')).toBeNull();
    expect(text(root.querySelector('.feed-post__title'))).toBe(
      'Ana unlocked a badge',
    );
    expect(text(root.querySelector('.feed-post__badges li > span'))).toBe(
      'The Grind · Chalk',
    );
  });
});

describe("FeedPostComponent: a class's card links its people", () => {
  const links = (el: Element | null): [string, string | null][] =>
    [...(el?.querySelectorAll('a') ?? [])].map((a) => [
      text(a),
      a.getAttribute('href'),
    ]);

  it('links the coach in the title to their page', async () => {
    const post = trainingPost();
    post.training!.coach = member('Petar', { profileType: 'TRAINER' });
    const root = await render(post);

    const title = root.querySelector('.feed-post__title');
    expect(text(title)).toBe('Training with Petar');
    expect(links(title)).toEqual([['Petar', '/members/account-petar']]);
  });

  it('keeps the title plain text for a coach without an account', async () => {
    const root = await render(trainingPost());

    const title = root.querySelector('.feed-post__title');
    expect(text(title)).toBe('Training with Petar');
    expect(title?.querySelector('a')).toBeNull();
  });

  it('links each participant to their page, the viewer as "You"', async () => {
    const post = trainingPost();
    post.training!.participants.push(
      member('Boris'),
      member('Vera', { accountId: null }),
    );
    const root = await render(post, 'account-boris');

    const line = root.querySelector('[data-testid="feed-training-count"]');
    expect(text(line)).toBe('You, Ana, Vera and 6 others trained');
    expect(links(line)).toEqual([
      ['You', '/members/account-boris'],
      ['Ana', '/members/account-ana'],
    ]);
  });
});
