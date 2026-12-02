import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { settings } from '../../../testing/feed';
import { signInAs } from '../../../testing/jwt';
import { FeedSettings } from '../../services/feed.service';
import { FeedSettingsComponent } from './feed-settings.component';

describe('FeedSettingsComponent', () => {
  let http: HttpTestingController;
  let page: PageDriver;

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
  });

  afterEach(() => http.verify());

  async function open(answer: FeedSettings) {
    const fixture = TestBed.createComponent(FeedSettingsComponent);
    page = driver(
      () => fixture.nativeElement as HTMLElement,
      () => fixture.whenStable(),
    );
    fixture.detectChanges();
    http.expectOne('/api/feed/settings').flush(answer);
    await page.settle();
  }

  const boxes = () => page.queryAll<HTMLInputElement>('input[type="checkbox"]');
  const labels = () =>
    page
      .queryAll('label.form-field--check')
      .map((l) => l.textContent?.replace(/\s+/g, ' ').trim());

  it('shows the switches that apply, off until the member turns them on, and saves them all', async () => {
    await open(settings({ joined: true }));
    expect(boxes().map((b) => b.checked)).toEqual([false, false, false, true]);
    expect(labels()[0]).toContain('The trainings I attend');

    await page.check(
      'input[aria-describedby="feed-setting-records-help"]',
      true,
    );
    await page.submit('form');
    const save = http.expectOne('/api/feed/settings');
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({
      trainings: false,
      badges: false,
      records: true,
      joined: true,
    });
    save.flush(
      settings({
        records: true,
        joined: true,
        decidedAt: '2026-12-01T10:00:00Z',
      }),
    );
    await page.settle();
    expect(page.text()).toContain('Saved.');
  });

  it('a trainer gets only results and joining', async () => {
    signInAs('TRAINER');
    await open(settings({ applicable: ['records', 'joined'] }));
    expect(labels().map((l) => l?.split(' ').slice(0, 3).join(' '))).toEqual([
      'My personal bests',
      'That I joined',
    ]);
  });

  it('an admin without a profile is told they only read', async () => {
    signInAs('ADMIN');
    await open(settings({ member: false, applicable: [] }));
    expect(
      page.query('[data-testid="feed-settings-not-member"]'),
    ).not.toBeNull();
    expect(boxes()).toEqual([]);
  });

  it('a failed save says so and keeps the choice', async () => {
    await open(settings());
    await page.check(
      'input[aria-describedby="feed-setting-badges-help"]',
      true,
    );
    await page.submit('form');
    const failed = apiError();
    http.expectOne('/api/feed/settings').flush(failed.body, failed.options);
    await page.settle();
    expect(page.alert()).toBe("Couldn't save your choices. Please try again.");
    expect(boxes()[1].checked).toBe(true);
  });
});
