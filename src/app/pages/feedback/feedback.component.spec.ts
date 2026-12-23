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
import { MyFeedback } from '../../services/feedback.service';
import { FeedbackComponent } from './feedback.component';

const copy = en.feedback;

describe('FeedbackComponent', () => {
  let http: HttpTestingController;
  let page: PageDriver;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'feedback', component: FeedbackComponent }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function open() {
    const fixture = TestBed.createComponent(FeedbackComponent);
    page = driver(
      () => fixture.nativeElement as HTMLElement,
      () => fixture.whenStable(),
    );
    await page.settle();
  }

  async function render(items: MyFeedback[] = []) {
    await open();
    http.expectOne('/api/feedback/mine').flush(items);
    await page.settle();
  }

  const rows = () => page.queryAll('[data-testid^="feedback-mine-"]');

  async function fill(category: string, message: string) {
    await page.select('#feedback-category', category);
    await page.type('#feedback-message', message);
  }

  it('sends the category and the trimmed text, clears the form and lists it first', async () => {
    await render([feedbackItem({ id: 'old', message: 'Older' })]);
    await fill('QUESTION', '  Is there\nparking?  ');
    await page.submit();

    const req = http.expectOne('/api/feedback');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      category: 'QUESTION',
      message: 'Is there\nparking?',
    });
    // A second click while it is on its way sends nothing more.
    await page.submit();
    req.flush(
      feedbackItem({
        id: 'new',
        category: 'QUESTION',
        message: 'Is there\nparking?',
      }),
    );
    await page.settle();

    expect(page.query('[data-testid="feedback-sent"]')?.textContent).toContain(
      copy.form.sent,
    );
    expect(page.query<HTMLTextAreaElement>('#feedback-message')!.value).toBe(
      '',
    );
    expect(page.queryAll('.form-field__error')).toEqual([]);
    expect(rows().map((row) => row.dataset['testid'])).toEqual([
      'feedback-mine-new',
      'feedback-mine-old',
    ]);
  });

  it('asks for what it is about and a text of up to 2000 characters, and sends nothing until then', async () => {
    await render();
    await page.submit();
    expect(page.text()).toContain(copy.form.categoryError);
    expect(page.query('#feedback-message-help')?.className).toBe(
      'form-field__error',
    );

    await fill('OTHER', '   ');
    await page.submit();
    await page.type('#feedback-message', 'a'.repeat(2001));
    await page.submit();
    expect(page.text()).toContain('(2001 now)');
    http.expectNone('/api/feedback');

    await page.type('#feedback-message', 'a'.repeat(2000));
    await page.submit();
    http.expectOne('/api/feedback').flush(feedbackItem());
  });

  it('keeps the text and shows the error when it can’t be sent', async () => {
    await render();
    await fill('OTHER', 'Hello');
    await page.submit();
    const { body, options } = apiError(undefined, 500);
    http.expectOne('/api/feedback').flush(body, options);
    await page.settle();
    expect(page.alert()).toBe(copy.form.error);
    expect(page.query<HTMLTextAreaElement>('#feedback-message')!.value).toBe(
      'Hello',
    );
  });

  it('shows each item’s status and the reply', async () => {
    await render([
      feedbackItem({ id: 'a', status: 'ADDRESSED', reply: 'Fixed today' }),
      feedbackItem({ id: 'b', status: 'DECLINED' }),
      feedbackItem({ id: 'c' }),
    ]);
    const [a, b, c] = rows().map((row) => row.textContent);
    expect(a).toContain(en.enums.feedbackStatus.ADDRESSED);
    expect(a).toContain('Fixed today');
    expect(b).toContain(en.enums.feedbackStatus.DECLINED);
    expect(b).not.toContain(copy.mine.reply);
    expect(c).toContain(en.enums.feedbackStatus.NEW);
    expect(c).toContain('The timer\nis broken');
  });

  it('says when nothing was sent, and lets a failed list be asked for again', async () => {
    await open();
    http
      .expectOne('/api/feedback/mine')
      .flush(null, { status: 500, statusText: 'Error' });
    await page.settle();
    expect(page.text()).toContain(copy.mine.loadErrorTitle);
    await page.click('app-empty-state button');
    http.expectOne('/api/feedback/mine').flush([]);
    await page.settle();
    expect(page.text()).toContain(copy.mine.emptyTitle);
  });

  it('keeps what was just sent when the list asked for before it comes late', async () => {
    await open();
    const late = http.expectOne('/api/feedback/mine');
    await fill('OTHER', 'Hello');
    await page.submit();
    http.expectOne('/api/feedback').flush(feedbackItem({ id: 'new' }));
    await page.settle();
    http.expectOne('/api/feedback/mine').flush([feedbackItem({ id: 'new' })]);
    if (!late.cancelled) late.flush([]);
    await page.settle();
    expect(rows().map((row) => row.dataset['testid'])).toEqual([
      'feedback-mine-new',
    ]);
  });

  it('asks for the list again when a notification leads to the page it is on, keeping what is being written', async () => {
    const harness = await RouterTestingHarness.create();
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    await harness.navigateByUrl('/feedback');
    http.expectOne('/api/feedback/mine').flush([feedbackItem()]);
    await page.settle();
    await page.type('#feedback-message', 'One more thing');

    await TestBed.inject(Router).navigateByUrl('/feedback');
    // The rows stay while it is asked for.
    expect(rows()).toHaveLength(1);
    http
      .expectOne('/api/feedback/mine')
      .flush([feedbackItem({ status: 'ADDRESSED', reply: 'Fixed today' })]);
    await page.settle();
    expect(rows()[0].textContent).toContain('Fixed today');
    expect(page.query<HTMLTextAreaElement>('#feedback-message')!.value).toBe(
      'One more thing',
    );
  });
});
