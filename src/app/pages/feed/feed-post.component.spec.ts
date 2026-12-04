import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { badgesPost, feedBadge, feedSpecialBadge } from '../../../testing/feed';
import { FeedPost } from '../../services/feed.service';
import { FeedPostComponent } from './feed-post.component';

async function render(post: FeedPost): Promise<HTMLElement> {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(FeedPostComponent);
  fixture.componentInstance.post = post;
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
