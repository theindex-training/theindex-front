import { detectPlatform } from '../install/install-platform';
import {
  PUSH_INVITE_KEY,
  pushInviteAnswered,
  pushInviteWanted,
  storePushInviteAnswer,
  PushEnvironment,
  pushDeviceState,
  safeAppPath,
  sameServerKey,
  serverKeyBytes,
} from './push-device';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const INSTAGRAM = `${IPHONE} Instagram 350.0.0`;

const env = (extra: Partial<PushEnvironment> = {}): PushEnvironment => ({
  supported: true,
  standalone: false,
  permission: 'default',
  available: true,
  subscribed: false,
  ...extra,
});

describe('pushDeviceState', () => {
  const android = detectPlatform(ANDROID);
  const iphone = detectPlatform(IPHONE);

  it('is off until this device is subscribed with permission, then on', () => {
    expect(pushDeviceState(android, env())).toBe('OFF');
    expect(pushDeviceState(android, env({ subscribed: true }))).toBe('OFF');
    expect(
      pushDeviceState(
        android,
        env({ subscribed: true, permission: 'granted' }),
      ),
    ).toBe('ON');
  });

  it('says notifications are blocked once the person said no', () => {
    expect(pushDeviceState(android, env({ permission: 'denied' }))).toBe(
      'BLOCKED',
    );
  });

  it('sends an iPhone in a browser tab to the home screen app, which can have push', () => {
    expect(pushDeviceState(iphone, env({ supported: false }))).toBe(
      'IOS_HOME_SCREEN',
    );
    expect(pushDeviceState(iphone, env({ standalone: true }))).toBe('OFF');
  });

  it('explains an app’s own browser, an unsupported browser and an API without keys', () => {
    expect(pushDeviceState(detectPlatform(INSTAGRAM), env())).toBe('IN_APP');
    expect(pushDeviceState(android, env({ supported: false }))).toBe(
      'UNSUPPORTED',
    );
    expect(pushDeviceState(android, env({ available: false }))).toBe(
      'UNAVAILABLE',
    );
  });
});

describe('server keys', () => {
  const key =
    'BCv6JNA4rtQZN0uTtT-j4xz56RMoDX906jPRVjqMN4_xt3senINQjNtA7ywPUpPd0-GXu5jT8fHX4ugARAssL6M';

  it('decodes the base64url public key into its 65 bytes', () => {
    const bytes = serverKeyBytes(key);
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(4);
  });

  it('tells whether a subscription was made with that key', () => {
    expect(sameServerKey(serverKeyBytes(key).buffer, key)).toBe(true);
    expect(sameServerKey(new Uint8Array(65).buffer, key)).toBe(false);
    expect(sameServerKey(null, key)).toBe(false);
  });
});

describe('safeAppPath', () => {
  it('keeps only the app’s own paths', () => {
    expect(safeAppPath('/notifications/n1/open')).toBe(
      '/notifications/n1/open',
    );
    expect(safeAppPath('//evil.example')).toBeNull();
    expect(safeAppPath('/\\evil.example')).toBeNull();
    expect(safeAppPath('https://evil.example')).toBeNull();
    expect(safeAppPath(42)).toBeNull();
  });
});

describe('pushInviteWanted', () => {
  const asked = {
    supported: true,
    standalone: false,
    permission: 'default' as NotificationPermission,
    answered: false,
  };

  it('invites where one tap turns push on and the browser was never asked', () => {
    expect(pushInviteWanted(detectPlatform(ANDROID), asked)).toBe(true);
    expect(
      pushInviteWanted(detectPlatform(IPHONE), { ...asked, standalone: true }),
    ).toBe(true);
  });

  it('not on an iPhone outside the home screen app, inside another app or without push', () => {
    expect(pushInviteWanted(detectPlatform(IPHONE), asked)).toBe(false);
    expect(
      pushInviteWanted(detectPlatform(INSTAGRAM), {
        ...asked,
        standalone: true,
      }),
    ).toBe(false);
    expect(
      pushInviteWanted(detectPlatform(ANDROID), { ...asked, supported: false }),
    ).toBe(false);
  });

  it('never again once answered here, or once the browser was asked', () => {
    const android = detectPlatform(ANDROID);
    expect(pushInviteWanted(android, { ...asked, answered: true })).toBe(false);
    expect(pushInviteWanted(android, { ...asked, permission: 'granted' })).toBe(
      false,
    );
    expect(pushInviteWanted(android, { ...asked, permission: 'denied' })).toBe(
      false,
    );
  });

  it('remembers the answer on this device', () => {
    localStorage.clear();
    expect(pushInviteAnswered()).toBe(false);
    storePushInviteAnswer('NOT_NOW');
    expect(pushInviteAnswered()).toBe(true);
    expect(
      JSON.parse(localStorage.getItem(PUSH_INVITE_KEY) ?? '{}'),
    ).toMatchObject({ answer: 'NOT_NOW' });
    localStorage.clear();
  });
});
