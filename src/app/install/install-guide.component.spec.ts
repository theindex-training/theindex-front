import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import en from '../../../public/i18n/en.json';
import { PageDriver, driver } from '../../testing/dom';
import { InstallGuideComponent } from './install-guide.component';
import { InstallInviteComponent } from './install-invite.component';
import { InstallService } from './install.service';

const IPHONE_SAFARI_26 =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const IPHONE_SAFARI_17 =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const IPHONE_INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.3.12.235 (iPhone14,5; iOS 17_4; en_US)';
const WINDOWS_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const dialogProto = HTMLDialogElement.prototype as unknown as Record<
  string,
  unknown
>;

/** A dashboard with the invitation, and the app root's guide. */
@Component({
  standalone: true,
  imports: [InstallInviteComponent, InstallGuideComponent],
  template: '<app-install-invite /><app-install-guide />',
})
class HostComponent {}

describe('The install invitation and guide', () => {
  let page: PageDriver;

  async function render(userAgent: string): Promise<void> {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(HostComponent);
    page = driver(
      () => fixture.nativeElement as HTMLElement,
      () => fixture.whenStable(),
    );
    await page.settle();
  }

  const guide = () =>
    page.query<HTMLDialogElement>('[data-testid="install-guide"]')!;
  const steps = () =>
    page
      .queryAll('[data-testid="install-guide-steps"] li')
      .map((li) => li.textContent?.trim());

  beforeEach(() => {
    localStorage.clear();
    dialogProto['showModal'] = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    dialogProto['close'] = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  });

  afterEach(() => {
    delete dialogProto['showModal'];
    delete dialogProto['close'];
    vi.restoreAllMocks();
  });

  it('on an iPhone with iOS 26, "Show me how" opens the ⋯ menu steps', async () => {
    await render(IPHONE_SAFARI_26);
    expect(page.query('[data-testid="install-invite"]')).not.toBeNull();
    const start = page.query('[data-testid="install-invite-start"]')!;
    expect(start.textContent?.trim()).toBe(en.install.invite.howTo);
    expect(guide().open).toBe(false);

    await page.click('[data-testid="install-invite-start"]');
    expect(guide().open).toBe(true);
    expect(steps()).toEqual([
      en.install.guide.steps.IOS_MENU.s1,
      en.install.guide.steps.IOS_MENU.s2,
      en.install.guide.steps.IOS_MENU.s3,
      en.install.guide.steps.IOS_MENU.s4,
    ]);

    expect(guide().textContent).toContain(en.install.guide.later);
    await page.click('[data-testid="install-guide-done"]');
    expect(guide().open).toBe(false);
    expect(TestBed.inject(InstallService).guideOpen()).toBe(false);
  });

  it('"Got it" ends the invitation in this browser, and it stays away', async () => {
    await render(IPHONE_SAFARI_26);
    await page.click('[data-testid="install-invite-start"]');
    await page.click('[data-testid="install-guide-done"]');

    expect(page.query('[data-testid="install-invite"]')).toBeNull();
    expect(JSON.parse(localStorage.getItem('install') ?? '{}')).toHaveProperty(
      'guidedAt',
    );
    // The account menu still offers the steps.
    expect(TestBed.inject(InstallService).canInstall()).toBe(true);

    TestBed.resetTestingModule();
    await render(IPHONE_SAFARI_26);
    expect(page.query('[data-testid="install-invite"]')).toBeNull();
  });

  it('closing the guide without "Got it" keeps the invitation', async () => {
    await render(IPHONE_SAFARI_26);
    await page.click('[data-testid="install-invite-start"]');
    await page.click(
      `[data-testid="install-guide"] [aria-label="${en.common.close}"]`,
    );
    expect(guide().open).toBe(false);
    expect(page.query('[data-testid="install-invite"]')).not.toBeNull();
    expect(localStorage.getItem('install')).toBeNull();
  });

  it('before iOS 26, it shows the Share button steps', async () => {
    await render(IPHONE_SAFARI_17);
    await page.click('[data-testid="install-invite-start"]');
    expect(steps()).toEqual([
      en.install.guide.steps.IOS_SHARE.s1,
      en.install.guide.steps.IOS_SHARE.s2,
      en.install.guide.steps.IOS_SHARE.s3,
    ]);
  });

  it("inside Instagram, it says to open the phone's browser and copies the link", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    await render(IPHONE_INSTAGRAM);
    await page.click('[data-testid="install-invite-start"]');

    expect(guide().textContent).toContain(
      en.install.guide.inApp.text.replace('{app}', 'Instagram'),
    );
    await page.click('[data-testid="install-guide-copy"]');
    expect(writeText).toHaveBeenCalledWith(location.href);
    expect(guide().querySelector('[role="status"]')?.textContent?.trim()).toBe(
      en.install.guide.inApp.copied,
    );
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('"Not now" hides the invitation', async () => {
    await render(IPHONE_SAFARI_26);
    await page.click('[data-testid="install-invite-dismiss"]');
    expect(page.query('[data-testid="install-invite"]')).toBeNull();
  });

  it('a computer gets no invitation', async () => {
    await render(WINDOWS_CHROME);
    expect(page.query('[data-testid="install-invite"]')).toBeNull();
  });
});
