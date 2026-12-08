import {
  DISMISS_DAYS,
  MAX_DISMISSALS,
  invitationsHidden,
  localDay,
  parseInstallState,
  reportDue,
  withDismissal,
} from './install-state';

const DAY = 24 * 60 * 60 * 1000;

describe('install state', () => {
  const now = new Date('2026-12-07T10:00:00Z');

  it('reads nothing from a missing or broken value', () => {
    expect(parseInstallState(null)).toEqual({});
    expect(parseInstallState('not json')).toEqual({});
    expect(parseInstallState('"text"')).toEqual({});
    expect(parseInstallState('{"dismissCount":2}')).toEqual({
      dismissCount: 2,
    });
  });

  it(`hides the invitations for ${DISMISS_DAYS} days after "Not now"`, () => {
    const dismissed = withDismissal({}, now);
    expect(dismissed).toEqual({
      dismissedAt: now.toISOString(),
      dismissCount: 1,
    });
    expect(invitationsHidden({}, now)).toBe(false);
    expect(
      invitationsHidden(dismissed, new Date(now.getTime() + 29 * DAY)),
    ).toBe(true);
    expect(
      invitationsHidden(dismissed, new Date(now.getTime() + 31 * DAY)),
    ).toBe(false);
  });

  it(`hides them for good after ${MAX_DISMISSALS} times, and once installed`, () => {
    let state = {};
    for (let i = 0; i < MAX_DISMISSALS; i++) state = withDismissal(state, now);
    expect(invitationsHidden(state, new Date(now.getTime() + 400 * DAY))).toBe(
      true,
    );
    expect(invitationsHidden({ installedAt: now.toISOString() }, now)).toBe(
      true,
    );
  });

  it('hides them for good once the guide was followed ("Got it")', () => {
    expect(
      invitationsHidden(
        { guidedAt: now.toISOString() },
        new Date(now.getTime() + 400 * DAY),
      ),
    ).toBe(true);
  });

  it('reports at most once a local day', () => {
    // 00:30 in Sofia is still the day before in UTC: the device's own day counts.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T22:30:00Z'));
    const today = new Date();
    expect(localDay(today)).toBe('2026-12-08');
    expect(reportDue({}, today)).toBe(true);
    expect(reportDue({ reportedOn: '2026-12-08' }, today)).toBe(false);
    expect(reportDue({ reportedOn: '2026-12-07' }, today)).toBe(true);
    vi.useRealTimers();
  });
});
