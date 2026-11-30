import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { AppNotification } from '../../services/notifications.service';
import {
  NotificationTexts,
  notificationLink,
  notificationView,
  relativeTime,
} from './notification-view';

function notification(
  type: string,
  params: Record<string, unknown>,
  subjectId = 'subject-1',
): AppNotification {
  return {
    id: 'n-1',
    type: type as AppNotification['type'],
    subjectId,
    params,
    createdAt: '2026-11-20T18:00:00.000Z',
    readAt: null,
  };
}

describe('notificationView', () => {
  let texts: NotificationTexts;

  beforeEach(() => {
    const language = TestBed.inject(LanguageService);
    const format = TestBed.inject(LocaleFormatService);
    texts = {
      t: (key, params) => language.t(key, params),
      date: (value) => format.date(value),
      time: (value) => format.time(value),
      monthYear: (value) => format.monthYear(value),
    };
  });

  const training = {
    trainedAt: '2026-11-20T16:30:00.000Z',
    gymName: 'Lozenets',
    trainerName: 'Coach Ivo',
  };

  it('attendance: the training and the trainings left on the card', () => {
    const view = notificationView(
      notification('ATTENDANCE_REGISTERED', {
        ...training,
        paymentStatus: 'PAID',
        level: 'OK',
        subscriptionType: 'PUNCH',
        creditsLeft: 5,
      }),
      texts,
    );
    expect(view).toEqual({
      icon: 'check',
      tone: 'success',
      title: 'Attendance registered',
      lines: [
        '20 Nov 2026, 18:30 · Lozenets · Coach Ivo',
        '5 trainings left on your card.',
      ],
      link: '/home',
    });
  });

  it('attendance: low, last and unpaid warn', () => {
    const low = notificationView(
      notification('ATTENDANCE_REGISTERED', {
        ...training,
        paymentStatus: 'PAID',
        level: 'LOW',
        subscriptionType: 'PUNCH',
        creditsLeft: 1,
      }),
      texts,
    );
    expect([low.tone, low.lines.slice(1)]).toEqual([
      'warning',
      ['1 training left on your card.', 'Time to renew soon.'],
    ]);

    const last = notificationView(
      notification('ATTENDANCE_REGISTERED', {
        ...training,
        paymentStatus: 'PAID',
        level: 'LAST',
        subscriptionType: 'PUNCH',
        creditsLeft: 0,
      }),
      texts,
    );
    expect([last.tone, last.lines[1]]).toEqual([
      'warning',
      'That was the last training on your card. Renew at the gym before your next one.',
    ]);

    const unpaid = notificationView(
      notification('ATTENDANCE_REGISTERED', {
        ...training,
        paymentStatus: 'UNPAID',
        level: 'UNPAID',
      }),
      texts,
    );
    expect([unpaid.tone, unpaid.lines[1]]).toEqual([
      'danger',
      'Not paid: no subscription of yours covers it. Renew at the gym.',
    ]);
  });

  it("attendance on a time pass names the pass's last day, not its exclusive end", () => {
    const view = notificationView(
      notification('ATTENDANCE_REGISTERED', {
        ...training,
        paymentStatus: 'PAID',
        level: 'OK',
        subscriptionType: 'TIME',
        // Dec 23 00:00 Sofia: the last day is Dec 22.
        endsAt: '2026-12-22T22:00:00.000Z',
      }),
      texts,
    );
    expect(view.lines[1]).toBe('Your pass runs until 22 Dec 2026.');
  });

  it('a sale: its terms and the unpaid trainings it paid', () => {
    const punch = notificationView(
      notification('SUBSCRIPTION_SOLD', {
        planTitle: 'Punch 8',
        subscriptionType: 'PUNCH',
        credits: 8,
        creditsLeft: 6,
        paidTrainings: 2,
      }),
      texts,
    );
    expect(punch).toMatchObject({
      icon: 'ticket',
      title: 'New subscription: Punch 8',
      lines: ['8 trainings, 6 left.', 'It paid 2 unpaid trainings.'],
      link: '/home',
    });

    const time = notificationView(
      notification('SUBSCRIPTION_SOLD', {
        planTitle: 'Month',
        subscriptionType: 'TIME',
        startsAt: '2026-11-23T08:00:00.000Z',
        endsAt: '2026-12-22T22:00:00.000Z',
        paidTrainings: 0,
      }),
      texts,
    );
    expect(time.lines).toEqual(['Valid from 23 Nov 2026 to 22 Dec 2026.']);
  });

  it('time pass ending, last day and ended', () => {
    const params = { planTitle: 'Month', endsAt: '2026-12-22T22:00:00.000Z' };
    expect(
      notificationView(notification('SUBSCRIPTION_ENDING', params), texts),
    ).toMatchObject({
      tone: 'warning',
      title: 'Your pass ends soon',
      lines: [
        'Month: the last day is 22 Dec 2026. Renew at the gym to keep training.',
      ],
    });
    expect(
      notificationView(notification('SUBSCRIPTION_LAST_DAY', params), texts)
        .title,
    ).toBe('Your pass is about to end');
    expect(
      notificationView(notification('SUBSCRIPTION_ENDED', params), texts),
    ).toMatchObject({
      tone: 'danger',
      lines: [
        'Month ended on 22 Dec 2026. Renew at the gym before your next training.',
      ],
    });
  });

  it("admins' notifications lead to the report or the account to act on", () => {
    expect(
      notificationView(
        notification(
          'SETTLEMENT_READY',
          { periodStart: '2026-11-01', periodEnd: '2026-11-15' },
          's-9',
        ),
        texts,
      ),
    ).toEqual({
      icon: 'wallet',
      tone: 'accent',
      title: 'Settlement report ready',
      lines: ['The report for 1 Nov 2026 – 15 Nov 2026 waits for your review.'],
      link: '/settlements/s-9',
    });
    expect(
      notificationView(
        notification(
          'ACCOUNT_WAITING',
          { name: 'Ivan Petrov', email: 'ivan@example.com' },
          'a-3',
        ),
        texts,
      ),
    ).toMatchObject({
      lines: ['Ivan Petrov registered and waits to be connected to a profile.'],
      link: '/accounts/a-3',
    });
  });

  it('badges: a new level, a month won, several at once and a new month lead to Badges', () => {
    expect(
      notificationView(
        notification('BADGE_EARNED', {
          kind: 'ACHIEVEMENT',
          name: 'The Grind',
          level: 4,
          material: 'IRON',
          threshold: 50,
          measure: 'TRAININGS',
          year: null,
          month: null,
        }),
        texts,
      ),
    ).toEqual({
      icon: 'award',
      tone: 'success',
      title: 'New badge: The Grind',
      lines: ['Iron · 50 trainings', 'Open Badges to claim it.'],
      link: '/badges',
    });
    expect(
      notificationView(
        notification('BADGE_EARNED', {
          kind: 'MONTHLY',
          year: 2027,
          month: 1,
          level: 1,
        }),
        texts,
      ).title,
    ).toBe('January 2027: challenge won');
    expect(
      notificationView(notification('BADGES_EARNED', { count: 7 }), texts),
    ).toMatchObject({
      title: '7 new badges',
      lines: ['Open Badges to claim them.'],
      link: '/badges',
    });
    expect(
      notificationView(
        notification('MONTHLY_CHALLENGE_STARTED', {
          year: 2027,
          month: 2,
          target: 6,
        }),
        texts,
      ),
    ).toMatchObject({
      icon: 'flame',
      title: 'The February 2027 challenge is on',
      lines: ['Your target: 6 trainings this month.'],
      link: '/badges',
    });
  });

  it('a type this app does not know shows as a plain notification', () => {
    const unknown = notification('SOMETHING_NEW', {});
    expect(notificationView(unknown, texts)).toEqual({
      icon: 'bell',
      tone: 'accent',
      title: 'Notification',
      lines: [],
      link: '/home',
    });
    expect(notificationLink(unknown)).toBe('/home');
  });

  it('follows a language switch', () => {
    TestBed.inject(LanguageService).use('bg').subscribe();
    expect(
      notificationView(
        notification('SUBSCRIPTION_SOLD', {
          planTitle: 'Карта 8',
          subscriptionType: 'PUNCH',
          credits: 8,
          creditsLeft: 1,
        }),
        texts,
      ).lines,
    ).toEqual(['8 тренировки, остава 1.']);
  });
});

describe('relativeTime', () => {
  const now = new Date('2026-11-20T18:00:00.000Z');
  it.each([
    ['2026-11-20T17:59:30.000Z', { key: 'notifications.time.justNow' }],
    [
      '2026-11-20T17:55:00.000Z',
      { key: 'notifications.time.minutesAgo', params: { count: 5 } },
    ],
    [
      '2026-11-20T15:00:00.000Z',
      { key: 'notifications.time.hoursAgo', params: { count: 3 } },
    ],
    ['2026-11-19T17:00:00.000Z', null],
  ])('%s', (createdAt, expected) => {
    expect(relativeTime(createdAt, now)).toEqual(expected);
  });
});
