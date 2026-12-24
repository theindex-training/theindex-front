import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import en from '../../../../public/i18n/en.json';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { feedbackItem } from '../../../testing/feedback';
import { FeedbackItem } from '../../services/feedback.service';
import { FeedbackInboxComponent } from './feedback-inbox.component';
import { FeedbackItemComponent } from './feedback-item.component';

const copy = en.feedback;
const FIRST = '/api/feedback?status=NEW&offset=0&limit=50';

/** The admins' inbox and an item's page. */
describe('Feedback (admin)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let page: PageDriver;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'feedback/inbox', component: FeedbackInboxComponent },
          { path: 'feedback/inbox/:id', component: FeedbackItemComponent },
          { path: '**', children: [] },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
  });

  afterEach(() => http.verify());

  const url = () => TestBed.inject(Router).url;

  async function open(path: string) {
    await harness.navigateByUrl(path);
    await page.settle();
  }

  describe('inbox', () => {
    const answer = async (
      request: string,
      rows: FeedbackItem[],
      total = rows.length,
    ) => {
      http.expectOne(request).flush({ total, limit: 50, offset: 0, rows });
      await page.settle();
    };
    const names = () =>
      page
        .queryAll('.data-table .cell-link')
        .map((link) => link.textContent?.trim());
    const pick = async (label: string) => {
      const option = page
        .queryAll('app-segmented-control label')
        .find((el) => el.textContent?.trim() === label);
      option!.querySelector<HTMLInputElement>('input')!.click();
      await page.settle();
    };

    it('opens on new feedback, saying who sent it, what and when, each leading to its page', async () => {
      await open('/feedback/inbox');
      await answer(FIRST, [feedbackItem()]);

      const row = page.query('.data-table tbody tr')!;
      expect(row.textContent).toContain('Ana Ivanova');
      expect(row.textContent).toContain(en.enums.role.TRAINEE);
      expect(row.textContent).toContain(en.enums.feedbackCategory.DEFECT);
      expect(row.textContent).toContain('is broken');
      expect(row.textContent).toContain('20 Dec 2026');
      expect(row.textContent).toContain(en.enums.feedbackStatus.NEW);
      expect(row.querySelector('.cell-link')?.getAttribute('href')).toBe(
        '/feedback/inbox/fb-1',
      );
      expect(
        page.query('[data-testid="list-count"]')?.textContent?.trim(),
      ).toBe('1–1 of 1');
    });

    it('filters by status through the address, from page 1', async () => {
      await open('/feedback/inbox?page=2');
      await answer('/api/feedback?status=NEW&offset=50&limit=50', [
        feedbackItem(),
      ]);

      await pick(copy.inbox.filter.declined);
      expect(url()).toBe('/feedback/inbox?status=declined');
      // Another filter's rows are gone at once.
      expect(names()).toEqual([]);
      await answer('/api/feedback?status=DECLINED&offset=0&limit=50', []);
      expect(page.text()).toContain(copy.inbox.emptyTitle);

      await page.click('app-empty-state button');
      expect(url()).toBe('/feedback/inbox?status=all');
      await answer('/api/feedback?offset=0&limit=50', [
        feedbackItem({ status: 'ADDRESSED' }),
      ]);
      expect(names()).toEqual(['Ana Ivanova']);
    });

    it('keeps the rows when a page fails, and shows the last page for one past the end', async () => {
      await open('/feedback/inbox');
      await answer(FIRST, [feedbackItem()], 60);
      await page.click(`button[aria-label="${en.common.pagination.next}"]`);
      const second = '/api/feedback?status=NEW&offset=50&limit=50';
      http.expectOne(second).flush(null, { status: 500, statusText: 'Error' });
      await page.settle();
      expect(page.alert()).toBe(copy.inbox.loadError);
      expect(names()).toEqual(['Ana Ivanova']);

      // Meanwhile the others were closed: there is no second page any more.
      await page.click('.notice--retry button');
      http
        .expectOne(second)
        .flush({ total: 1, limit: 50, offset: 50, rows: [] });
      await page.settle();
      await answer(FIRST, [feedbackItem({ id: 'fb-2' })]);
      expect(url()).toBe('/feedback/inbox');
      expect(names()).toEqual(['Ana Ivanova']);
    });
  });

  describe('item', () => {
    const ITEM = '/api/feedback/fb-1';
    const UNREAD = '/api/notifications/unread-count';

    async function render(item: FeedbackItem = feedbackItem()) {
      await open('/feedback/inbox/fb-1');
      http.expectOne(ITEM).flush(item);
      await page.settle();
    }
    const status = () =>
      page.query('[data-testid="feedback-status"]')?.textContent?.trim();
    const patch = () => {
      const req = http.expectOne(ITEM);
      expect(req.request.method).toBe('PATCH');
      return req;
    };

    it('shows the whole text and the sender, linking to their profile', async () => {
      await render();
      expect(page.query('[data-testid="feedback-message"]')?.textContent).toBe(
        'The timer\nis broken',
      );
      const author = page.query('[data-testid="feedback-author"]')!;
      expect(author.querySelector('a')?.getAttribute('href')).toBe(
        '/trainees/trainee-1',
      );
      expect(status()).toBe(en.enums.feedbackStatus.NEW);
    });

    it('says when the sender’s account was deleted, without a link', async () => {
      await render(
        feedbackItem({
          author: {
            accountId: null,
            name: 'Ana Ivanova',
            role: 'TRAINEE',
            profileType: null,
            profileId: null,
            photoUrl: null,
          },
        }),
      );
      const author = page.query('[data-testid="feedback-author"]')!;
      expect(author.textContent).toContain('Ana Ivanova');
      expect(author.textContent).toContain(copy.item.accountDeleted);
      expect(author.querySelector('a')).toBeNull();
    });

    it('marks it as addressed with the reply, then shows it closed and refreshes the bell', async () => {
      await render();
      await page.type('#feedback-reply', '  Fixed today ');
      await page.click('[data-testid="feedback-address"]');
      const req = patch();
      expect(req.request.body).toEqual({
        status: 'ADDRESSED',
        reply: 'Fixed today',
      });
      req.flush(
        feedbackItem({
          status: 'ADDRESSED',
          reply: 'Fixed today',
          closedAt: '2026-12-21T10:00:00.000Z',
        }),
      );
      http.expectOne(UNREAD).flush({ unread: 0 });
      await page.settle();

      expect(status()).toBe(en.enums.feedbackStatus.ADDRESSED);
      expect(page.query('[data-testid="feedback-reply"]')?.textContent).toBe(
        'Fixed today',
      );
      expect(page.query('#feedback-reply')).toBeNull();
      expect(page.query('[data-testid="feedback-address"]')).toBeNull();
    });

    it('declines without a reply, and opens it again with the reply kept to edit', async () => {
      await render();
      await page.click('[data-testid="feedback-decline"]');
      let req = patch();
      expect(req.request.body).toEqual({ status: 'DECLINED', reply: null });
      req.flush(feedbackItem({ status: 'DECLINED', reply: 'Not now' }));
      http.expectOne(UNREAD).flush({ unread: 0 });
      await page.settle();

      await page.click('[data-testid="feedback-reopen"]');
      req = patch();
      expect(req.request.body).toEqual({ status: 'NEW' });
      req.flush(feedbackItem({ reply: 'Not now' }));
      http.expectOne(UNREAD).flush({ unread: 0 });
      await page.settle();
      expect(status()).toBe(en.enums.feedbackStatus.NEW);
      expect(page.query<HTMLTextAreaElement>('#feedback-reply')!.value).toBe(
        'Not now',
      );
    });

    it('when another admin was first, says so and shows what they did', async () => {
      await render();
      await page.click('[data-testid="feedback-address"]');
      const { body, options } = apiError(
        'This feedback is already closed',
        409,
      );
      patch().flush(body, options);
      http
        .expectOne(ITEM)
        .flush(feedbackItem({ status: 'DECLINED', reply: 'Sorry' }));
      await page.settle();
      expect(page.alert()).toBe('This feedback is already closed');
      expect(status()).toBe(en.enums.feedbackStatus.DECLINED);
    });

    it('sends no reply over 1000 characters', async () => {
      await render();
      await page.type('#feedback-reply', 'a'.repeat(1001));
      await page.click('[data-testid="feedback-address"]');
      http.expectNone(ITEM);
      expect(page.text()).toContain('(1001 now)');
    });

    it('shows why an item can’t be loaded', async () => {
      await open('/feedback/inbox/fb-1');
      const { body, options } = apiError('Feedback not found', 404);
      http.expectOne(ITEM).flush(body, options);
      await page.settle();
      expect(page.alert()).toBe('Feedback not found');
    });
  });
});
