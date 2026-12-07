import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import en from '../../../../public/i18n/en.json';
import { PageDriver, driver } from '../../../testing/dom';
import { signInAs } from '../../../testing/jwt';
import { storedSource } from '../../install/registration-source';
import { GetComponent } from './get.component';

const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const IPHONE_INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.3.12.235 (iPhone14,5; iOS 17_4; en_US)';

describe('GetComponent (/get)', () => {
  let page: PageDriver;

  async function open(url: string, userAgent = ANDROID_CHROME): Promise<void> {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'get', component: GetComponent }]),
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    page = driver(
      () => harness.routeNativeElement!,
      () => harness.fixture.whenStable(),
    );
    await page.settle();
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('remembers the poster it was opened from, for the registration', async () => {
    await open('/get?from=Lozenets-Reception');
    expect(storedSource(localStorage, new Date())).toBe('lozenets-reception');
  });

  it('remembers nothing without a valid `from`', async () => {
    await open('/get?from=%3Cscript%3E');
    expect(storedSource(localStorage, new Date())).toBeNull();
  });

  it('leads a new person to Register or Sign in, then to the home screen', async () => {
    await open('/get');
    const account = page.query('[data-testid="get-step-account"]')!;
    expect(
      page
        .query<HTMLAnchorElement>('[data-testid="get-register"]')!
        .getAttribute('href'),
    ).toBe('/register');
    expect(account.textContent).toContain(en.get.account.signIn);
    expect(page.query('[data-testid="get-install"]')?.textContent?.trim()).toBe(
      en.install.invite.howTo,
    );
    expect(page.query('[data-testid="get-in-app"]')).toBeNull();
  });

  it('someone signed in opens the app instead', async () => {
    signInAs('TRAINEE');
    await open('/get');
    expect(page.query('[data-testid="get-register"]')).toBeNull();
    const link = page.query<HTMLAnchorElement>(
      '[data-testid="get-step-account"] a',
    )!;
    expect(link.getAttribute('href')).toBe('/home');
    expect(link.textContent?.trim()).toBe(en.get.account.open);
  });

  it("inside Instagram, it first says to open the phone's browser", async () => {
    await open('/get?from=instagram', IPHONE_INSTAGRAM);
    expect(page.query('[data-testid="get-in-app"]')?.textContent).toContain(
      en.get.inApp.replace('{app}', 'Instagram'),
    );
  });
});
