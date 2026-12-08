/**
 * What the installable app remembers on the device (localStorage `install`), pure and
 * unit-tested: when the invitations were last dismissed and how often, when the app was
 * installed from a browser's dialog, and the day the app last reported itself installed.
 */
export interface InstallState {
  /** The last "Not now" on an invitation (ISO time). */
  dismissedAt?: string;
  dismissCount?: number;
  /** The browser said the app was installed (`appinstalled`). */
  installedAt?: string;
  /** The local day (YYYY-MM-DD) of the last `POST /api/app-usage`. */
  reportedOn?: string;
}

export const INSTALL_STORAGE_KEY = 'install';
/** An invitation dismissed stays away this long... */
export const DISMISS_DAYS = 30;
/** ...and for good once dismissed this often (the account menu still offers the app). */
export const MAX_DISMISSALS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export function parseInstallState(raw: string | null): InstallState {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as InstallState | null;
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/** Whether the dashboard card and the sign-in page's banner stay hidden. */
export function invitationsHidden(state: InstallState, now: Date): boolean {
  if (state.installedAt) return true;
  if ((state.dismissCount ?? 0) >= MAX_DISMISSALS) return true;
  if (!state.dismissedAt) return false;
  const dismissed = Date.parse(state.dismissedAt);
  return (
    Number.isFinite(dismissed) &&
    now.getTime() - dismissed < DISMISS_DAYS * DAY_MS
  );
}

export function withDismissal(state: InstallState, now: Date): InstallState {
  return {
    ...state,
    dismissedAt: now.toISOString(),
    dismissCount: (state.dismissCount ?? 0) + 1,
  };
}

/** The device's local day, as the daily report counts it. */
export function localDay(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The installed app tells the API at most once a day. */
export function reportDue(state: InstallState, now: Date): boolean {
  return state.reportedOn !== localDay(now);
}
