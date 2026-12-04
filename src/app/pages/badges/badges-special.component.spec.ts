import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { specialBadge } from '../../../testing/badges';
import { PageDriver, apiError, driver } from '../../../testing/dom';
import { signInAs } from '../../../testing/jwt';
import { BadgesOverview } from '../../services/badges.service';
import { BadgesComponent } from './badges.component';

const dialogProto = HTMLDialogElement.prototype as unknown as Record<
  string,
  unknown
>;

const overview = (special = [specialBadge()]): BadgesOverview => ({
  launchDay: '2027-01-01',
  launched: true,
  toClaim: special.filter((s) => !s.claimedAt).length,
  month: null,
  months: [],
  grandSlams: [],
  achievements: [],
  special,
});

const claimed = {
  claimedAt: '2027-01-20T10:00:00.000Z',
};

describe('BadgesComponent: special badges', () => {
  let http: HttpTestingController;
  let page: PageDriver;

  beforeEach(() => {
    dialogProto['showModal'] = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    dialogProto['close'] = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-20T10:00:00Z'));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    delete dialogProto['showModal'];
    delete dialogProto['close'];
  });

  async function render(answer: BadgesOverview) {
    signInAs('TRAINEE', { traineeProfileId: 'trainee-1' });
    const fixture = TestBed.createComponent(BadgesComponent);
    page = driver(
      () => fixture.nativeElement as HTMLElement,
      () => fixture.whenStable(),
    );
    await page.settle();
    http.expectOne('/api/badges/me').flush(answer);
    await page.settle();
  }

  const section = () => page.query('[data-testid="badges-special"]')!;
  const reveal = () => page.query('[data-testid="badge-reveal"]')!;
  const buttonIn = (root: Element, text: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent.includes(text),
    )!;

  it('lists an awarded badge to claim, then reveals it with the note and offers to share it', async () => {
    await render(overview());

    expect(
      page.query('[data-testid="badges-to-claim"]')!.textContent,
    ).toContain('1 badge to claim');
    expect(section().textContent).toContain('Power for Two');
    expect(section().textContent).toContain('“So proud of you!”');
    expect(section().textContent).toContain(
      'Awarded on 12 Jan 2027 by Coach Iva',
    );

    buttonIn(section(), 'Claim').click();
    await page.settle();
    const req = http.expectOne('/api/badges/me/award-1/claim');
    expect(req.request.method).toBe('POST');
    req.flush({
      id: 'award-1',
      badgeId: 'power',
      level: 1,
      earnedAt: '2027-01-12T09:00:00.000Z',
      ...claimed,
    });
    await page.settle();

    // Claiming posts nothing: the reveal offers sharing instead.
    expect(reveal().hasAttribute('open')).toBe(true);
    expect(reveal().textContent).toContain('A special badge for you');
    expect(reveal().textContent).toContain('Power for Two');
    expect(reveal().textContent).toContain('Strong for two.');
    expect(
      page.query('[data-testid="badge-reveal-note"]')!.textContent,
    ).toContain('So proud of you!');
    expect(reveal().textContent).toContain("Claiming doesn't post it");
    expect(page.query('[data-testid="badges-to-claim"]')).toBeNull();

    buttonIn(reveal(), 'Share on the feed').click();
    await page.settle();
    const share = http.expectOne('/api/badges/me/award-1/share');
    expect(share.request.method).toBe('POST');
    share.flush(
      specialBadge({ ...claimed, sharedAt: '2027-01-20T10:01:00.000Z' }),
    );
    await page.settle();

    expect(
      page.query('[data-testid="badge-reveal-share"]')!.textContent,
    ).toContain('Shared on the feed');
    expect(
      page.query('[data-testid="badges-special-shared-award-1"]'),
    ).not.toBeNull();
    expect(
      page.query('[data-testid="badges-special-share-award-1"]'),
    ).toBeNull();
  });

  it('shares a claimed badge from the page later', async () => {
    await render(overview([specialBadge(claimed)]));

    page
      .query<HTMLButtonElement>('[data-testid="badges-special-share-award-1"]')!
      .click();
    await page.settle();
    http
      .expectOne('/api/badges/me/award-1/share')
      .flush(
        specialBadge({ ...claimed, sharedAt: '2027-01-20T10:01:00.000Z' }),
      );
    await page.settle();

    expect(section().textContent).toContain('Shared on the feed.');
    expect(
      page.query('[data-testid="badges-special-share-award-1"]'),
    ).toBeNull();
  });

  it('sends a trainee who shares badges with nobody to their settings first', async () => {
    await render(overview([specialBadge(claimed)]));

    page
      .query<HTMLButtonElement>('[data-testid="badges-special-share-award-1"]')!
      .click();
    await page.settle();
    http.expectOne('/api/badges/me/award-1/share').flush(
      {
        statusCode: 409,
        error: 'BADGES_NOT_SHARED',
        message: 'You share your badges with nobody',
      },
      { status: 409, statusText: 'Conflict' },
    );
    await page.settle();

    expect(page.alert()).toContain('You share your badges with nobody');
    const link = page.query('[role="alert"] a')!;
    expect(link.getAttribute('href')).toBe('/feed/settings');
    // Still not shared: the button stays for after the settings.
    expect(
      page.query('[data-testid="badges-special-share-award-1"]'),
    ).not.toBeNull();
  });

  it("shows the API's message when sharing fails otherwise", async () => {
    await render(overview([specialBadge(claimed)]));

    page
      .query<HTMLButtonElement>('[data-testid="badges-special-share-award-1"]')!
      .click();
    await page.settle();
    const failure = apiError('Badge not found', 404);
    http
      .expectOne('/api/badges/me/award-1/share')
      .flush(failure.body, failure.options);
    await page.settle();

    expect(page.alert()).toBe('Badge not found');
  });

  it('shows no special section without special badges', async () => {
    await render(overview([]));

    expect(page.query('[data-testid="badges-special"]')).toBeNull();
  });
});
