import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { INSTALL_STORAGE_KEY } from './install-state';
import { InstallService } from './install.service';

const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const WINDOWS_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const WINDOWS_FIREFOX =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0';

/** The browser's install offer, answered with `outcome`. */
function installPrompt(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  const prompt = vi.fn(() => Promise.resolve());
  Object.assign(event, {
    prompt,
    userChoice: Promise.resolve({ outcome }),
  });
  return { event, prompt };
}

/** `(display-mode: standalone)` answered as `standalone` (jsdom has no matchMedia). */
function displayMode(standalone: boolean): void {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: standalone,
    addEventListener: () => undefined,
  });
}

describe('InstallService', () => {
  let http: HttpTestingController;

  function create(userAgent: string): InstallService {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(InstallService);
  }

  beforeEach(() => {
    localStorage.clear();
    displayMode(false);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
    delete (window as Partial<Window>).matchMedia;
  });

  it('invites a phone without an install dialog and opens the guide on "Install"', async () => {
    const install = create(ANDROID_CHROME);
    expect(install.method()).toBe('ANDROID_MENU');
    expect(install.canInstall()).toBe(true);
    expect(install.invite()).toBe(true);

    await install.start();
    expect(install.guideOpen()).toBe(true);
    install.closeGuide();
    expect(install.guideOpen()).toBe(false);
  });

  it('holds the browser\'s own dialog, shows it on "Install" and remembers the install', async () => {
    const install = create(ANDROID_CHROME);
    const { event, prompt } = installPrompt('accepted');
    window.dispatchEvent(event);
    // The browser's own mini-bar is kept away.
    expect(event.defaultPrevented).toBe(true);
    expect(install.method()).toBe('PROMPT');

    await install.start();
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(install.guideOpen()).toBe(false);
    expect(install.canInstall()).toBe(false);
    expect(install.invite()).toBe(false);
    expect(
      JSON.parse(localStorage.getItem(INSTALL_STORAGE_KEY)!),
    ).toHaveProperty('installedAt');
  });

  it('keeps inviting when the dialog is turned down, with the menu until a new offer comes', async () => {
    const install = create(ANDROID_CHROME);
    const { event } = installPrompt('dismissed');
    window.dispatchEvent(event);
    await install.start();
    expect(install.method()).toBe('ANDROID_MENU');
    expect(install.canInstall()).toBe(true);
  });

  it('stops inviting once the browser says it was installed', () => {
    const install = create(ANDROID_CHROME);
    window.dispatchEvent(new Event('appinstalled'));
    expect(install.canInstall()).toBe(false);
  });

  it('"Not now" hides the invitations on this device, the menu still offers it', () => {
    const install = create(ANDROID_CHROME);
    install.dismiss();
    expect(install.invite()).toBe(false);
    expect(install.canInstall()).toBe(true);
    expect(
      JSON.parse(localStorage.getItem(INSTALL_STORAGE_KEY)!),
    ).toMatchObject({ dismissCount: 1 });
  });

  it('invites only on phones; a computer gets the menu entry, Firefox nothing', () => {
    const chrome = create(WINDOWS_CHROME);
    expect(chrome.canInstall()).toBe(true);
    expect(chrome.invite()).toBe(false);
    TestBed.resetTestingModule();
    expect(create(WINDOWS_FIREFOX).canInstall()).toBe(false);
  });

  it('opened from the home screen, it invites nothing and reports itself once a day', () => {
    displayMode(true);
    const install = create(ANDROID_CHROME);
    expect(install.standalone()).toBe(true);
    expect(install.canInstall()).toBe(false);

    install.reportUsage();
    const req = http.expectOne('/api/app-usage');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ platform: 'ANDROID' });
    req.flush(null, { status: 204, statusText: 'No Content' });

    install.reportUsage();
    http.expectNone('/api/app-usage');
  });

  it('reports nothing from a browser tab', () => {
    const install = create(ANDROID_CHROME);
    install.reportUsage();
    http.expectNone('/api/app-usage');
  });
});
