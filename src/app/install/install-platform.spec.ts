import {
  appPlatform,
  detectPlatform,
  installMethod,
  isMobile,
} from './install-platform';

const UA = {
  iphoneSafari17:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  // iOS 26 froze the system version at 18_6; only Safari's own version says 26.
  iphoneSafari26:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1',
  iphoneInstagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.3.12.235 (iPhone14,5; iOS 17_4; en_US)',
  iphoneFacebook:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/460.0.0.38.108;FBBV/123]',
  iphoneWebView:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  ipadAsMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
  androidSamsung:
    'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
  androidWebView:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36',
  androidTikTok:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36 musical_ly_2023405020',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  macSafari16:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Safari/605.1.15',
  windowsChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  windowsEdge:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.2478.67',
  windowsFirefox:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
};

describe('detectPlatform and installMethod', () => {
  const method = (ua: string, prompt = false, touch = 0) =>
    installMethod(detectPlatform(ua, touch), prompt);

  it('sends Safari before iOS 26 to Share, and iOS 26 to the ⋯ menu by its own version', () => {
    expect(method(UA.iphoneSafari17)).toBe('IOS_SHARE');
    expect(detectPlatform(UA.iphoneSafari26).safariVersion).toBe(26);
    expect(method(UA.iphoneSafari26)).toBe('IOS_MENU');
  });

  it('tells other iPhone browsers apart from Safari', () => {
    expect(detectPlatform(UA.iphoneChrome)).toMatchObject({
      os: 'IOS',
      browser: 'CHROME',
      inApp: null,
    });
    expect(method(UA.iphoneChrome)).toBe('IOS_BROWSER');
  });

  it('recognizes the browsers inside other apps, which must open the page elsewhere first', () => {
    expect(detectPlatform(UA.iphoneInstagram).inApp).toBe('INSTAGRAM');
    expect(detectPlatform(UA.iphoneFacebook).inApp).toBe('FACEBOOK');
    expect(detectPlatform(UA.iphoneWebView).inApp).toBe('OTHER');
    expect(detectPlatform(UA.androidTikTok).inApp).toBe('TIKTOK');
    expect(detectPlatform(UA.androidWebView).inApp).toBe('OTHER');
    // Even when a dialog would be offered, the in-app browser can't install.
    expect(method(UA.iphoneInstagram, true)).toBe('IN_APP');
    expect(method(UA.androidWebView, true)).toBe('IN_APP');
  });

  it('takes an iPad that asks for the desktop site for an iPad, not a Mac', () => {
    expect(detectPlatform(UA.ipadAsMac, 5).os).toBe('IOS');
    expect(method(UA.ipadAsMac, false, 5)).toBe('IOS_SHARE');
    expect(detectPlatform(UA.ipadAsMac, 0).os).toBe('DESKTOP');
  });

  it("uses the browser's own dialog when it offers one, else its menu", () => {
    expect(method(UA.androidChrome, true)).toBe('PROMPT');
    expect(method(UA.androidChrome)).toBe('ANDROID_MENU');
    expect(detectPlatform(UA.androidSamsung).browser).toBe('SAMSUNG');
    expect(method(UA.androidSamsung)).toBe('ANDROID_MENU');
    expect(method(UA.windowsChrome, true)).toBe('PROMPT');
    expect(method(UA.windowsChrome)).toBe('DESKTOP_MENU');
    expect(detectPlatform(UA.windowsEdge).browser).toBe('EDGE');
  });

  it('adds to the Dock from Safari 17 on a Mac, and knows where it cannot install', () => {
    expect(method(UA.macSafari)).toBe('MAC_SAFARI');
    expect(method(UA.macSafari16)).toBe('UNSUPPORTED');
    expect(method(UA.windowsFirefox)).toBe('UNSUPPORTED');
  });

  it('invites on phones and tablets only, and reports the device kind to the API', () => {
    expect(isMobile(detectPlatform(UA.iphoneSafari17))).toBe(true);
    expect(isMobile(detectPlatform(UA.androidChrome))).toBe(true);
    expect(isMobile(detectPlatform(UA.windowsChrome))).toBe(false);
    expect(appPlatform(detectPlatform(UA.iphoneSafari26))).toBe('IOS');
    expect(appPlatform(detectPlatform(UA.androidChrome))).toBe('ANDROID');
    expect(appPlatform(detectPlatform(UA.macSafari))).toBe('DESKTOP');
  });
});
