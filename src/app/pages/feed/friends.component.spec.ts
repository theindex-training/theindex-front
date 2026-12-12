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
import { member } from '../../../testing/feed';
import { signInAs } from '../../../testing/jwt';
import { FriendsOverview } from '../../services/friends.service';
import { FriendsComponent } from './friends.component';
import { DIRECTORY_PAGE_SIZE, DIRECTORY_SEARCH_DELAY_MS } from './friends-view';

@Component({ template: '' })
class StubComponent {}

describe('FriendsComponent', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let page: PageDriver;

  const maria = member('Maria', { accountId: 'acc-maria' });
  const ivan = member('Ivan', { accountId: 'acc-ivan' });
  const elena = member('Elena', { accountId: 'acc-elena' });

  const overview = (over: Partial<FriendsOverview> = {}): FriendsOverview => ({
    friends: [{ member: maria, since: '2026-11-20T10:00:00Z' }],
    incoming: [{ member: ivan, createdAt: '2026-12-01T10:00:00Z' }],
    outgoing: [{ member: elena, createdAt: '2026-12-01T09:00:00Z' }],
    ...over,
  });

  beforeEach(async () => {
    localStorage.clear();
    signInAs('TRAINEE');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'feed/friends', component: FriendsComponent },
          { path: '**', component: StubComponent },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function open(url: string, answer = overview()) {
    await harness.navigateByUrl(url, FriendsComponent);
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    http.expectOne('/api/friends').flush(answer);
    await page.settle();
  }

  const directoryUrl = (q = '', offset = 0) =>
    `/api/friends/directory?${q ? `q=${q}&` : ''}offset=${offset}&limit=${DIRECTORY_PAGE_SIZE}`;
  const buttonNamed = (name: string) =>
    page.query<HTMLButtonElement>(`button[aria-label="${name}"]`);
  const tabLabels = () =>
    page
      .queryAll('app-segmented-control label')
      .map((l) => l.textContent?.trim());

  it('lists the friends by name with since when, and counts friends and waiting requests on the tabs', async () => {
    await open('/feed/friends');
    expect(tabLabels()).toEqual(['Friends (1)', 'Requests (1)', 'Find']);
    const list = page.query('[data-testid="friends-list"]')!;
    expect(list.textContent).toContain('Maria');
    expect(list.textContent).toContain('Friends since 20 Nov 2026');
    // No Unfriend button on the row: it waits in the menu.
    expect(buttonNamed('Unfriend Maria')).toBeNull();
    expect(list.querySelector('a')?.getAttribute('href')).toBe(
      '/members/acc-maria',
    );
  });

  it('unfriends after confirming, and asks for the friends again', async () => {
    await open('/feed/friends');
    // Unfriend is in the friend's "⋯" menu.
    buttonNamed('More for Maria')!.click();
    page.query<HTMLButtonElement>('[data-testid="friend-unfriend"]')!.click();
    expect((await answerConfirm(true)).message).toBe(
      'Unfriend Maria? They aren’t told.',
    );
    const unfriend = http.expectOne('/api/friends/acc-maria');
    expect(unfriend.request.method).toBe('DELETE');
    unfriend.flush({ relation: 'NONE' });
    http.expectOne('/api/friends').flush(overview({ friends: [] }));
    await page.settle();
    expect(page.text()).toContain('No friends yet');
  });

  it('Requests: accepting and declining the waiting ones, withdrawing a sent one', async () => {
    await open('/feed/friends?tab=requests');
    expect(
      page.query('[data-testid="friends-incoming"]')?.textContent,
    ).toContain('Ivan');
    expect(page.text()).toContain('Declining is silent');

    buttonNamed('Decline Ivan’s request')!.click();
    const decline = http.expectOne('/api/friends/requests/acc-ivan/decline');
    expect(decline.request.method).toBe('POST');
    decline.flush({ relation: 'NONE' });
    http.expectOne('/api/friends').flush(overview({ incoming: [] }));
    await page.settle();
    expect(page.text()).toContain('No requests waiting.');

    buttonNamed('Withdraw your request to Elena')!.click();
    const withdraw = http.expectOne('/api/friends/requests/acc-elena');
    expect(withdraw.request.method).toBe('DELETE');
    withdraw.flush({ relation: 'NONE' });
    http
      .expectOne('/api/friends')
      .flush(overview({ incoming: [], outgoing: [] }));
    await page.settle();
    expect(page.text()).toContain('You haven’t asked anyone.');
  });

  it('Find: suggestions with how often they trained together, Add friend and Not now', async () => {
    await open('/feed/friends?tab=find');
    http.expectOne(directoryUrl()).flush({
      total: 1,
      offset: 0,
      limit: DIRECTORY_PAGE_SIZE,
      rows: [{ member: elena, relation: 'REQUEST_SENT' }],
    });
    const georgi = member('Georgi', { accountId: 'acc-georgi' });
    const petya = member('Petya', { accountId: 'acc-petya' });
    http.expectOne('/api/friends/suggestions').flush([
      { member: georgi, trainedTogether: 7 },
      { member: petya, trainedTogether: 3 },
    ]);
    await page.settle();

    const suggestions = page.query('[data-testid="friends-suggestions"]')!;
    expect(
      suggestions.querySelector('[data-testid="friends-suggestion-acc-georgi"]')
        ?.textContent,
    ).toContain('You trained together 7 times');
    expect(
      page.query('[data-testid="friends-directory"]')?.textContent,
    ).toContain('Request sent');

    buttonNamed('Add Georgi as a friend')!.click();
    const ask = http.expectOne('/api/friends/requests');
    expect(ask.request.body).toEqual({ accountId: 'acc-georgi' });
    ask.flush({ relation: 'REQUEST_SENT' });
    http.expectOne('/api/friends').flush(overview());
    await page.settle();
    expect(
      page.query('[data-testid="friends-suggestion-acc-georgi"]'),
    ).toBeNull();

    buttonNamed('Don’t suggest Petya again')!.click();
    const dismiss = http.expectOne(
      '/api/friends/suggestions/acc-petya/dismiss',
    );
    expect(dismiss.request.method).toBe('POST');
    dismiss.flush({ dismissed: true });
    await page.settle();
    expect(page.query('[data-testid="friends-suggestions"]')).toBeNull();
  });

  it('Find: searches the directory by name after a pause, and shows more', async () => {
    await open('/feed/friends?tab=find');
    http.expectOne(directoryUrl()).flush({
      total: 2,
      offset: 0,
      limit: DIRECTORY_PAGE_SIZE,
      rows: [{ member: elena, relation: 'NONE' }],
    });
    http.expectOne('/api/friends/suggestions').flush([]);
    await page.settle();
    expect(page.text()).toContain('2 members');

    Array.from(page.root().querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === 'Show more')!
      .click();
    http.expectOne(directoryUrl('', 1)).flush({
      total: 2,
      offset: 1,
      limit: DIRECTORY_PAGE_SIZE,
      rows: [{ member: ivan, relation: 'REQUEST_RECEIVED' }],
    });
    await page.settle();
    const rows = page.query('[data-testid="friends-directory"]')!;
    expect(rows.textContent).toContain('Ivan');
    expect(buttonNamed('Accept Ivan’s request')).not.toBeNull();

    await page.type('app-search-field input', 'zz');
    // Nothing is asked while typing; the search goes once the pause is over.
    http.expectNone(directoryUrl('zz'));
    await new Promise((resolve) =>
      setTimeout(resolve, DIRECTORY_SEARCH_DELAY_MS + 20),
    );
    http.expectOne(directoryUrl('zz')).flush({
      total: 0,
      offset: 0,
      limit: DIRECTORY_PAGE_SIZE,
      rows: [],
    });
    await page.settle();
    expect(page.text()).toContain('No members match');
  });

  it('a search while "Show more" is pending drops it and leaves "Show more" usable (Codex review)', async () => {
    await open('/feed/friends?tab=find');
    http.expectOne(directoryUrl()).flush({
      total: 2,
      offset: 0,
      limit: DIRECTORY_PAGE_SIZE,
      rows: [{ member: elena, relation: 'NONE' }],
    });
    http.expectOne('/api/friends/suggestions').flush([]);
    await page.settle();
    const showMore = () =>
      Array.from(page.root().querySelectorAll('button')).find((b) =>
        ['Show more', 'Loading'].includes(b.textContent?.trim() ?? ''),
      );

    showMore()!.click();
    const pending = http.expectOne(directoryUrl('', 1));
    await page.type('app-search-field input', 'el');
    await new Promise((resolve) =>
      setTimeout(resolve, DIRECTORY_SEARCH_DELAY_MS + 20),
    );
    expect(pending.cancelled).toBe(true);
    http.expectOne(directoryUrl('el')).flush({
      total: 2,
      offset: 0,
      limit: DIRECTORY_PAGE_SIZE,
      rows: [{ member: elena, relation: 'NONE' }],
    });
    await page.settle();

    expect(showMore()?.textContent?.trim()).toBe('Show more');
    expect(showMore()?.disabled).toBe(false);
    showMore()!.click();
    http.expectOne(directoryUrl('el', 1)).flush({
      total: 2,
      offset: 1,
      limit: DIRECTORY_PAGE_SIZE,
      rows: [{ member: ivan, relation: 'NONE' }],
    });
    await page.settle();
    expect(
      page.query('[data-testid="friends-directory"]')?.textContent,
    ).toContain('Ivan');
  });

  it('a failed action says so and keeps the lists', async () => {
    await open('/feed/friends?tab=requests');
    buttonNamed('Accept Ivan’s request')!.click();
    const failed = apiError('There is no request to answer', 404);
    http
      .expectOne('/api/friends/requests/acc-ivan/accept')
      .flush(failed.body, failed.options);
    await page.settle();
    expect(page.alert()).toBe('There is no request to answer');
    expect(page.query('[data-testid="friends-incoming"]')).not.toBeNull();
  });

  it('keeps the tab in the address, replacing the entry', async () => {
    await open('/feed/friends');
    await page.click('app-segmented-control input[value="requests"]');
    expect(TestBed.inject(Router).url).toBe('/feed/friends?tab=requests');
    expect(page.query('[data-testid="friends-incoming"]')).not.toBeNull();
  });
});
