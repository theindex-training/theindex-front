/**
 * The installable app's pure model (CLAUDE.md, "Installable app"): which device and browser the
 * page runs in, and how The Index gets on its home screen there. Unit-tested from user agents.
 */

export type DeviceOs = 'IOS' | 'ANDROID' | 'DESKTOP';

/** The app a link was opened in, whose own browser can't add the app to the home screen. */
export type InAppBrowser =
  'INSTAGRAM' | 'FACEBOOK' | 'MESSENGER' | 'TIKTOK' | 'VIBER' | 'OTHER';

export type Browser =
  'SAFARI' | 'CHROME' | 'SAMSUNG' | 'EDGE' | 'FIREFOX' | 'OTHER';

export interface InstallPlatform {
  os: DeviceOs;
  browser: Browser;
  /** Set when the page is open inside another app (Instagram, Facebook...). */
  inApp: InAppBrowser | null;
  /** Safari's own version (`Version/26.0`): iOS 26 froze the system version in the user agent. */
  safariVersion: number | null;
}

/**
 * How the app gets on the home screen:
 * - `PROMPT`: the browser offers its own install dialog (Chrome, Edge, Samsung Internet).
 * - `IOS_SHARE`: Safari before iOS 26: Share, then Add to Home Screen.
 * - `IOS_MENU`: Safari on iOS 26 and later: ⋯ by the address bar, Share, Add to Home Screen.
 * - `IOS_BROWSER`: another browser on an iPhone (Chrome, Firefox, Edge): its Share, else Safari.
 * - `IN_APP`: inside Instagram, Facebook...: open the page in the phone's browser first.
 * - `ANDROID_MENU`: an Android browser that offers no dialog right now: its menu.
 * - `MAC_SAFARI`: Safari on a Mac: File, Add to Dock.
 * - `DESKTOP_MENU`: a desktop browser that offers no dialog right now: the address bar's icon.
 * - `UNSUPPORTED`: a browser that can't install web apps (Firefox on a computer).
 */
export type InstallMethod =
  | 'PROMPT'
  | 'IOS_SHARE'
  | 'IOS_MENU'
  | 'IOS_BROWSER'
  | 'IN_APP'
  | 'ANDROID_MENU'
  | 'MAC_SAFARI'
  | 'DESKTOP_MENU'
  | 'UNSUPPORTED';

/** What theindex-api's `POST /api/app-usage` takes. */
export type AppPlatform = 'ANDROID' | 'IOS' | 'DESKTOP' | 'OTHER';

const IN_APP_MARKERS: [RegExp, InAppBrowser][] = [
  [/Instagram/i, 'INSTAGRAM'],
  [/FBAN\/Messenger|MessengerForiOS|FB_IAB\/MESSENGER/i, 'MESSENGER'],
  [/FBAN|FBAV|FB_IAB|FBIOS/i, 'FACEBOOK'],
  [/musical_ly|BytedanceWebview|TikTok/i, 'TIKTOK'],
  [/Viber/i, 'VIBER'],
  [/LinkedInApp|Snapchat|Line\/|Twitter|GSA\//i, 'OTHER'],
];

/**
 * Reads the device and browser from the user agent. An iPad asks for the desktop site and
 * passes for a Mac, so a "Macintosh" with a touch screen is an iPad.
 */
export function detectPlatform(
  userAgent: string,
  maxTouchPoints = 0,
): InstallPlatform {
  const ua = userAgent;
  const ios =
    /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const os: DeviceOs = ios ? 'IOS' : android ? 'ANDROID' : 'DESKTOP';

  let inApp = IN_APP_MARKERS.find(([marker]) => marker.test(ua))?.[1] ?? null;
  if (!inApp && ios && !/Safari\//.test(ua)) {
    // An app's own web view on an iPhone leaves "Safari/" out of the user agent.
    inApp = 'OTHER';
  }
  if (!inApp && android && /; wv\)/.test(ua)) {
    inApp = 'OTHER';
  }

  let browser: Browser = 'OTHER';
  if (/EdgiOS|EdgA|Edg\//.test(ua)) browser = 'EDGE';
  else if (/FxiOS|Firefox\//.test(ua)) browser = 'FIREFOX';
  else if (/SamsungBrowser/.test(ua)) browser = 'SAMSUNG';
  else if (/CriOS|Chrome\//.test(ua) && !/OPR\//.test(ua)) browser = 'CHROME';
  else if (/Safari\//.test(ua) && /Version\//.test(ua)) browser = 'SAFARI';

  const version = /Version\/(\d+)/.exec(ua);
  const safariVersion =
    browser === 'SAFARI' && version ? Number(version[1]) : null;

  return { os, browser, inApp, safariVersion };
}

/** How the app gets on the home screen here (see `InstallMethod`). */
export function installMethod(
  platform: InstallPlatform,
  promptAvailable: boolean,
): InstallMethod {
  if (platform.inApp) return 'IN_APP';
  if (promptAvailable) return 'PROMPT';
  if (platform.os === 'IOS') {
    if (platform.browser !== 'SAFARI') return 'IOS_BROWSER';
    return (platform.safariVersion ?? 0) >= 26 ? 'IOS_MENU' : 'IOS_SHARE';
  }
  if (platform.os === 'ANDROID') return 'ANDROID_MENU';
  if (platform.browser === 'SAFARI') {
    // Safari on a Mac adds web apps to the Dock from version 17.
    return (platform.safariVersion ?? 0) >= 17 ? 'MAC_SAFARI' : 'UNSUPPORTED';
  }
  if (platform.browser === 'FIREFOX') return 'UNSUPPORTED';
  return 'DESKTOP_MENU';
}

/** A phone or tablet: where the dashboard and the sign-in page invite people to install. */
export function isMobile(platform: InstallPlatform): boolean {
  return platform.os !== 'DESKTOP';
}

export function appPlatform(platform: InstallPlatform): AppPlatform {
  return platform.os;
}
