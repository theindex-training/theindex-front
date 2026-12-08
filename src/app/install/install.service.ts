import { Injectable, computed, inject, signal } from '@angular/core';
import { AppUsageService } from '../services/app-usage.service';
import {
  InstallMethod,
  InstallPlatform,
  appPlatform,
  detectPlatform,
  installMethod,
  isMobile,
} from './install-platform';
import {
  INSTALL_STORAGE_KEY,
  InstallState,
  invitationsHidden,
  localDay,
  parseInstallState,
  reportDue,
  withDismissal,
} from './install-state';

/** Chrome's, Edge's and Samsung Internet's install dialog, held until the person asks for it. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * The installable app (CLAUDE.md, "Installable app"): whether the page runs installed, how it
 * gets on the home screen here (`method`), the invitations' "Not now", and the guide dialog
 * (`app-install-guide` in the app root) for the browsers that have no install dialog. Created
 * with the app (`AppComponent`), so it catches the browser's `beforeinstallprompt`, which comes
 * once, early.
 */
@Injectable({ providedIn: 'root' })
export class InstallService {
  private readonly usage = inject(AppUsageService);

  readonly platform: InstallPlatform = detectPlatform(
    navigator.userAgent,
    navigator.maxTouchPoints ?? 0,
  );

  /** Opened from the home screen: no invitations, and it reports itself daily. */
  readonly standalone = signal(isStandalone());
  private readonly promptEvent = signal<BeforeInstallPromptEvent | null>(null);
  private readonly state = signal<InstallState>(readState());
  /** Whether the guide dialog is open. */
  readonly guideOpen = signal(false);

  readonly method = computed<InstallMethod>(() =>
    installMethod(this.platform, !!this.promptEvent()),
  );

  /** The account menu's "Install the app": anywhere the app can be installed and isn't. */
  readonly canInstall = computed(
    () =>
      !this.standalone() &&
      !this.state().installedAt &&
      this.method() !== 'UNSUPPORTED',
  );

  /** The dashboard card and the sign-in page's banner: phones only, until dismissed. */
  readonly invite = computed(
    () =>
      this.canInstall() &&
      isMobile(this.platform) &&
      !invitationsHidden(this.state(), new Date()),
  );

  constructor() {
    window.addEventListener('beforeinstallprompt', (event) => {
      // Keep the browser's mini-bar away: the app's own invitations offer it.
      event.preventDefault();
      this.promptEvent.set(event as BeforeInstallPromptEvent);
    });
    window.addEventListener('appinstalled', () => {
      this.promptEvent.set(null);
      this.update({ ...this.state(), installedAt: new Date().toISOString() });
    });
    window
      .matchMedia?.('(display-mode: standalone)')
      ?.addEventListener?.('change', () => this.standalone.set(isStandalone()));
  }

  /**
   * "Install": the browser's own dialog where it has one, else the guide with the steps for
   * this device. Resolves when the dialog is answered (or the guide opened).
   */
  async start(): Promise<void> {
    const event = this.promptEvent();
    if (!event) {
      this.guideOpen.set(true);
      return;
    }
    // The event can be used once: a new one comes if the person says no.
    this.promptEvent.set(null);
    try {
      await event.prompt();
      const choice = await event.userChoice;
      if (choice.outcome === 'accepted') {
        this.update({ ...this.state(), installedAt: new Date().toISOString() });
      }
    } catch {
      this.guideOpen.set(true);
    }
  }

  closeGuide(): void {
    this.guideOpen.set(false);
  }

  /**
   * "Got it" in the guide: the steps were followed, so the invitations end in this browser (an
   * iPhone never says the app was added). The account menu's "Install the app" stays.
   */
  finishGuide(): void {
    this.update({ ...this.state(), guidedAt: new Date().toISOString() });
    this.guideOpen.set(false);
  }

  /** "Not now" on an invitation: it stays away for a while (see `invitationsHidden`). */
  dismiss(): void {
    this.update(withDismissal(this.state(), new Date()));
  }

  /** Called by the shell: the installed app tells the API once a day, to measure adoption. */
  reportUsage(): void {
    const now = new Date();
    if (!this.standalone() || !reportDue(this.state(), now)) return;
    this.update({ ...this.state(), reportedOn: localDay(now) });
    this.usage.report(appPlatform(this.platform)).subscribe({
      // A failed report is tried again tomorrow; nobody needs to know.
      error: () => undefined,
    });
  }

  private update(state: InstallState): void {
    this.state.set(state);
    try {
      localStorage.setItem(INSTALL_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Without storage the invitations come back on the next visit.
    }
  }
}

function isStandalone(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean })
    .standalone;
  return (
    iosStandalone === true ||
    !!window.matchMedia?.('(display-mode: standalone)')?.matches
  );
}

function readState(): InstallState {
  try {
    return parseInstallState(localStorage.getItem(INSTALL_STORAGE_KEY));
  } catch {
    return {};
  }
}
