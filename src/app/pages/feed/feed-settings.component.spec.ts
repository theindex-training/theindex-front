import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { member, settings } from '../../../testing/feed';
import { signInAs } from '../../../testing/jwt';
import { FeedSettings } from '../../services/feed.service';
import { BlockedMember } from '../../services/friends.service';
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

  async function open(answer: FeedSettings, blocked: BlockedMember[] = []) {
    const fixture = TestBed.createComponent(FeedSettingsComponent);
    page = driver(
      () => fixture.nativeElement as HTMLElement,
      () => fixture.whenStable(),
    );
    fixture.detectChanges();
    http.expectOne('/api/feed/settings').flush(answer);
    await page.settle();
    if (answer.member) {
      http.expectOne('/api/friends/blocks').flush(blocked);
      await page.settle();
    }
  }

  /** The chosen audience of each switch shown, by its visible label. */
  const choices = () =>
    page
      .queryAll('.feed-settings__row')
      .map((row) => [
        row.querySelector('.form-field__label')?.textContent?.trim(),
        row
          .querySelector('input[type="radio"]:checked')
          ?.parentElement?.textContent?.trim(),
      ]);
  const choose = (key: string, audience: string) =>
    page.check(
      `[data-testid="feed-setting-${key}"] input[value="${audience}"]`,
      true,
    );

  it('shows who each kind is shared with, nobody until the member chooses, and saves them all', async () => {
    await open(settings({ joined: 'EVERYONE', records: 'FRIENDS' }));
    expect(choices()).toEqual([
      ['The trainings I attend', 'Nobody'],
      ['The badges I claim', 'Nobody'],
      ['My personal bests', 'Friends'],
      ['That I joined', 'Everyone'],
    ]);

    await choose('trainings', 'FRIENDS');
    await page.submit('form');
    const save = http.expectOne('/api/feed/settings');
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({
      trainings: 'FRIENDS',
      badges: 'NOBODY',
      records: 'FRIENDS',
      joined: 'EVERYONE',
    });
    save.flush(
      settings({
        trainings: 'FRIENDS',
        records: 'FRIENDS',
        joined: 'EVERYONE',
        decidedAt: '2026-12-01T10:00:00Z',
      }),
    );
    await page.settle();
    expect(page.text()).toContain('Saved.');
  });

  it('a trainer gets only results and joining', async () => {
    signInAs('TRAINER');
    await open(settings({ applicable: ['records', 'joined'] }));
    expect(choices().map(([label]) => label)).toEqual([
      'My personal bests',
      'That I joined',
    ]);
  });

  it('an admin without a profile is told they only read (and has nobody blocked)', async () => {
    signInAs('ADMIN');
    await open(settings({ member: false, applicable: [] }));
    expect(
      page.query('[data-testid="feed-settings-not-member"]'),
    ).not.toBeNull();
    expect(choices()).toEqual([]);
  });

  it('a failed save says so and keeps the choice', async () => {
    await open(settings());
    await choose('badges', 'EVERYONE');
    await page.submit('form');
    const failed = apiError();
    http.expectOne('/api/feed/settings').flush(failed.body, failed.options);
    await page.settle();
    expect(page.alert()).toBe("Couldn't save your choices. Please try again.");
    expect(choices()[1]).toEqual(['The badges I claim', 'Everyone']);
  });

  it('lists the blocked members and unblocks one', async () => {
    const ivan = member('Ivan Petrov', { accountId: 'acc-ivan' });
    await open(settings(), [
      { member: ivan, blockedAt: '2026-12-01T10:00:00Z' },
    ]);
    expect(page.query('[data-testid="feed-blocked"]')?.textContent).toContain(
      'Ivan Petrov',
    );
    await page.click('button[aria-label="Unblock Ivan Petrov"]');
    const unblock = http.expectOne('/api/friends/blocks/acc-ivan');
    expect(unblock.request.method).toBe('DELETE');
    unblock.flush({ relation: 'NONE' });
    await page.settle();
    expect(page.query('[data-testid="feed-blocked"]')).toBeNull();
    expect(page.query('[data-testid="feed-blocked-none"]')).not.toBeNull();
  });
});
