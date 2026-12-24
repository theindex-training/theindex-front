import { enumLabelKey, isKnownEnum } from '../../i18n/enum-labels';
import { TranslationParams } from '../../i18n/ui-message';
import { AppNotification } from '../../services/notifications.service';
import { timePassLastDay } from '../../utils/time-pass.util';
import { IconName } from '../icon/icon.component';

/** The icon tile's colour. */
export type NotificationTone = 'success' | 'warning' | 'danger' | 'accent';

/** A notification as the list shows it: every text already translated. */
export interface NotificationView {
  icon: IconName;
  tone: NotificationTone;
  title: string;
  lines: string[];
  /** Where opening it goes. */
  link: string;
  /** The link's query parameters, when it has any (a `routerLink` path can't carry them). */
  query?: Record<string, string>;
}

/** What the view needs: the translator and the locale's date formats (LocaleFormatService). */
export interface NotificationTexts {
  t(key: string, params?: TranslationParams): string;
  date(value: string | Date): string;
  time(value: string | Date): string;
  /** "January 2027" (LocaleFormatService.monthYear). */
  monthYear(value: string | Date): string;
}

const str = (value: unknown): string =>
  typeof value === 'string' ? value : '';
const num = (value: unknown): number | null =>
  typeof value === 'number' ? value : null;

/** The day a pass's `endsAt` (exclusive) makes its last day, formatted. */
function lastDay(endsAt: unknown, texts: NotificationTexts): string {
  const day = timePassLastDay(str(endsAt) || null);
  return day ? texts.date(day) : '';
}

/** Where a notification leads: the trainee's dashboard, or the report / account to act on. */
export function notificationLink(notification: AppNotification): string {
  switch (notification.type) {
    case 'SETTLEMENT_READY':
      return `/settlements/${notification.subjectId}`;
    case 'ACCOUNT_WAITING':
      return `/accounts/${notification.subjectId}`;
    case 'BADGE_EARNED':
    case 'BADGES_EARNED':
    case 'BADGE_AWARDED':
    case 'MONTHLY_CHALLENGE_STARTED':
    case 'MONTHLY_CHALLENGE_LAST_WEEK':
      return '/badges';
    case 'FEED_REACTIONS':
    case 'FEED_COMMENTS':
      return `/feed/posts/${notification.subjectId}`;
    case 'FEED_REPORTED': {
      const postId = notification.params?.['postId'];
      return typeof postId === 'string' ? `/feed/posts/${postId}` : '/feed';
    }
    case 'FRIEND_REQUEST':
      return '/feed/friends';
    case 'FRIEND_ACCEPTED':
      return `/members/${notification.subjectId}`;
    case 'FEEDBACK_SUBMITTED':
      return `/feedback/inbox/${notification.subjectId}`;
    case 'FEEDBACK_CLOSED':
      return '/feedback';
    case 'ATTENDANCE_REGISTERED':
    case 'SUBSCRIPTION_SOLD':
    case 'SUBSCRIPTION_ENDING':
    case 'SUBSCRIPTION_LAST_DAY':
    case 'SUBSCRIPTION_ENDED':
    default:
      return '/home';
  }
}

/** The query parameters of where it leads (a friend request opens the Requests tab). */
export function notificationQuery(
  notification: AppNotification,
): Record<string, string> | undefined {
  return notification.type === 'FRIEND_REQUEST'
    ? { tab: 'requests' }
    : undefined;
}

function attendanceView(
  p: Record<string, unknown>,
  texts: NotificationTexts,
): Pick<NotificationView, 'icon' | 'tone' | 'title' | 'lines'> {
  const { t } = texts;
  const trainedAt = str(p['trainedAt']);
  const lines = [
    t('notifications.types.attendance.training', {
      date: trainedAt ? texts.date(trainedAt) : '',
      time: trainedAt ? texts.time(trainedAt) : '',
      gym: str(p['gymName']),
      trainer: str(p['trainerName']),
    }),
  ];
  const level = str(p['level']);
  let tone: NotificationTone = 'success';

  if (level === 'UNPAID' || p['paymentStatus'] === 'UNPAID') {
    lines.push(t('notifications.types.attendance.unpaid'));
    tone = 'danger';
  } else if (p['subscriptionType'] === 'PUNCH') {
    const left = num(p['creditsLeft']) ?? 0;
    if (level === 'LAST' || left === 0) {
      lines.push(t('notifications.types.attendance.punchLast'));
      tone = 'warning';
    } else {
      lines.push(t('notifications.types.attendance.punch', { count: left }));
      if (level === 'LOW') {
        lines.push(t('notifications.types.attendance.renewSoon'));
        tone = 'warning';
      }
    }
  } else if (p['subscriptionType'] === 'TIME') {
    const date = lastDay(p['endsAt'], texts);
    if (level === 'ENDED') {
      lines.push(t('notifications.types.attendance.timeEnded', { date }));
      tone = 'warning';
    } else {
      lines.push(t('notifications.types.attendance.time', { date }));
      if (level === 'LOW' || level === 'LAST') {
        lines.push(t('notifications.types.attendance.renewSoon'));
        tone = 'warning';
      }
    }
  }

  return {
    icon: 'check',
    tone,
    title: t('notifications.types.attendance.title'),
    lines,
  };
}

function soldView(
  p: Record<string, unknown>,
  texts: NotificationTexts,
): Pick<NotificationView, 'icon' | 'tone' | 'title' | 'lines'> {
  const { t } = texts;
  const lines =
    p['subscriptionType'] === 'PUNCH'
      ? [
          t('notifications.types.sold.punch', {
            credits: num(p['credits']) ?? 0,
            left: num(p['creditsLeft']) ?? 0,
          }),
        ]
      : [
          t('notifications.types.sold.time', {
            start: str(p['startsAt']) ? texts.date(str(p['startsAt'])) : '',
            end: lastDay(p['endsAt'], texts),
          }),
        ];
  const paid = num(p['paidTrainings']) ?? 0;
  if (paid > 0) {
    lines.push(t('notifications.types.sold.paid', { count: paid }));
  }
  return {
    icon: 'ticket',
    tone: 'success',
    title: t('notifications.types.sold.title', { plan: str(p['planTitle']) }),
    lines,
  };
}

/** A month's name from a notification's `year` and `month` ("January 2027"). */
function monthName(
  p: Record<string, unknown>,
  texts: NotificationTexts,
): string {
  const year = num(p['year']);
  const month = num(p['month']);
  return year && month
    ? texts.monthYear(`${year}-${String(month).padStart(2, '0')}-01T12:00:00`)
    : '';
}

/** A month's goal from its notification; older ones (before goals) counted trainings. */
function goalOf(p: Record<string, unknown>): string {
  const goal = str(p['goal']);
  return ['BOOKINGS_KEPT', 'BOOKED_SHARE', 'STEADY_WEEKS'].includes(goal)
    ? goal
    : 'TRAININGS';
}

function badgeView(
  p: Record<string, unknown>,
  texts: NotificationTexts,
): Pick<NotificationView, 'icon' | 'tone' | 'title' | 'lines'> {
  const { t } = texts;
  const claim = t('notifications.types.badge.claim');
  if (p['kind'] === 'MONTHLY') {
    return {
      icon: 'award',
      tone: 'success',
      title: t('notifications.types.badge.monthTitle', {
        month: monthName(p, texts),
      }),
      lines: [claim],
    };
  }
  if (p['kind'] === 'YEARLY') {
    return {
      icon: 'trophy',
      tone: 'success',
      title: t('notifications.types.badge.title', { name: str(p['name']) }),
      lines: [
        t('notifications.types.badge.yearLine', { year: num(p['year']) ?? '' }),
        claim,
      ],
    };
  }
  const material = str(p['material']);
  const measure = str(p['measure']);
  const threshold = num(p['threshold']);
  const lines: string[] = [];
  if (material && measure && threshold !== null) {
    lines.push(
      t('notifications.types.badge.level', {
        material: t(`enums.badgeMaterial.${material}`),
        goal: t(`badges.measures.${measure}.count`, { count: threshold }),
      }),
    );
  }
  lines.push(claim);
  return {
    icon: 'award',
    tone: 'success',
    title: t('notifications.types.badge.title', { name: str(p['name']) }),
    lines,
  };
}

/** What a feed notification is about: "Your personal best in Snatch", "Your class"... */
function feedPostLine(
  p: Record<string, unknown>,
  texts: NotificationTexts,
): string {
  const type = str(p['postType']);
  const benchmark = str(p['benchmark']);
  if (type === 'RECORD' && benchmark) {
    return texts.t('notifications.types.feedPost.RECORD', { benchmark });
  }
  return texts.t(
    `notifications.types.feedPost.${
      ['TRAINING', 'JOINED', 'BADGES'].includes(type) ? type : 'OTHER'
    }`,
  );
}

/** The notification's icon, colour, title, text lines and link, in the current language. */
export function notificationView(
  notification: AppNotification,
  texts: NotificationTexts,
): NotificationView {
  const { t } = texts;
  const p = notification.params ?? {};
  const link = notificationLink(notification);
  const passText = (key: string) =>
    t(key, { plan: str(p['planTitle']), date: lastDay(p['endsAt'], texts) });

  switch (notification.type) {
    case 'ATTENDANCE_REGISTERED':
      return { ...attendanceView(p, texts), link };
    case 'SUBSCRIPTION_SOLD':
      return { ...soldView(p, texts), link };
    case 'SUBSCRIPTION_ENDING':
      return {
        icon: 'timer',
        tone: 'warning',
        title: t('notifications.types.ending.title'),
        lines: [passText('notifications.types.ending.text')],
        link,
      };
    case 'SUBSCRIPTION_LAST_DAY':
      return {
        icon: 'timer',
        tone: 'warning',
        title: t('notifications.types.lastDay.title'),
        lines: [passText('notifications.types.lastDay.text')],
        link,
      };
    case 'SUBSCRIPTION_ENDED':
      return {
        icon: 'alert',
        tone: 'danger',
        title: t('notifications.types.ended.title'),
        lines: [passText('notifications.types.ended.text')],
        link,
      };
    case 'SETTLEMENT_READY':
      return {
        icon: 'wallet',
        tone: 'accent',
        title: t('notifications.types.settlement.title'),
        lines: [
          t('notifications.types.settlement.text', {
            from: str(p['periodStart'])
              ? texts.date(str(p['periodStart']))
              : '',
            to: str(p['periodEnd']) ? texts.date(str(p['periodEnd'])) : '',
          }),
        ],
        link,
      };
    case 'ACCOUNT_WAITING': {
      const name = str(p['name']) || str(p['email']);
      return {
        icon: 'user-plus',
        tone: 'accent',
        title: t('notifications.types.account.title'),
        lines: [
          name
            ? t('notifications.types.account.text', { name })
            : t('notifications.types.account.textNoName'),
        ],
        link,
      };
    }
    case 'BADGE_EARNED':
      return { ...badgeView(p, texts), link };
    case 'BADGES_EARNED':
      return {
        icon: 'award',
        tone: 'success',
        title: t('notifications.types.badges.title', {
          count: num(p['count']) ?? 0,
        }),
        lines: [t('notifications.types.badges.text')],
        link,
      };
    case 'BADGE_AWARDED': {
      // A special badge an admin awarded: its name, the admin's note, then who awarded it.
      const note = str(p['note']);
      const by = str(p['awardedByName']);
      return {
        icon: 'star',
        tone: 'success',
        title: t('notifications.types.awarded.title', { name: str(p['name']) }),
        lines: [
          ...(note ? [t('common.quoted', { text: note })] : []),
          by
            ? t('notifications.types.awarded.by', { name: by })
            : t('notifications.types.awarded.text'),
        ],
        link,
      };
    }
    case 'MONTHLY_CHALLENGE_STARTED':
      return {
        icon: 'flame',
        tone: 'accent',
        title: t('notifications.types.challenge.title', {
          month: monthName(p, texts),
        }),
        lines: [
          t(`notifications.types.challenge.goals.${goalOf(p)}`, {
            target: num(p['target']) ?? 0,
            percent: num(p['percent']) ?? 0,
            weekly: num(p['weeklyTrainings']) ?? 0,
          }),
        ],
        link,
      };
    case 'MONTHLY_CHALLENGE_LAST_WEEK': {
      const goal = goalOf(p);
      const lines = [
        t(`notifications.types.lastWeek.${goal}`, {
          left: Math.max(0, (num(p['target']) ?? 0) - (num(p['count']) ?? 0)),
          percent: num(p['percent']) ?? 0,
          weekly: num(p['weeklyTrainings']) ?? 0,
        }),
      ];
      const grandSlam = str(p['grandSlam']);
      if (grandSlam) {
        lines.push(
          t('notifications.types.lastWeek.grandSlam', { name: grandSlam }),
        );
      }
      return {
        icon: 'timer',
        tone: 'warning',
        title: t('notifications.types.lastWeek.title', {
          month: monthName(p, texts),
          days: num(p['daysLeft']) ?? 0,
        }),
        lines,
        link,
      };
    }
    case 'FEED_REACTIONS':
      return {
        icon: 'feed',
        tone: 'accent',
        title: t('notifications.types.feedReactions.title', {
          name: str(p['latestName']),
          others: Math.max(0, (num(p['count']) ?? 1) - 1),
        }),
        lines: [feedPostLine(p, texts)],
        link,
      };
    case 'FEED_COMMENTS': {
      const relation = str(p['relation']);
      const excerpt = str(p['excerpt']);
      return {
        icon: 'feed',
        tone: 'accent',
        title: t(
          `notifications.types.feedComments.${
            ['COACH', 'COMMENTER', 'REPLY'].includes(relation)
              ? relation
              : 'OWNER'
          }`,
          {
            name: str(p['latestName']),
            others: Math.max(0, (num(p['count']) ?? 1) - 1),
          },
        ),
        lines: excerpt ? [t('common.quoted', { text: excerpt })] : [],
        link,
      };
    }
    case 'FEED_REPORTED': {
      const excerpt = str(p['excerpt']);
      return {
        icon: 'alert',
        tone: 'warning',
        title: t(
          p['kind'] === 'COMMENT'
            ? 'notifications.types.feedReported.comment'
            : 'notifications.types.feedReported.post',
        ),
        lines: [
          ...(excerpt ? [t('common.quoted', { text: excerpt })] : []),
          t('notifications.types.feedReported.text'),
        ],
        link,
      };
    }
    case 'FRIEND_REQUEST':
      return {
        icon: 'user-plus',
        tone: 'accent',
        title: t('notifications.types.friendRequest.title', {
          name: str(p['name']),
        }),
        lines: [t('notifications.types.friendRequest.text')],
        link,
        query: notificationQuery(notification),
      };
    case 'FRIEND_ACCEPTED':
      return {
        icon: 'users',
        tone: 'success',
        title: t('notifications.types.friendAccepted.title', {
          name: str(p['name']),
        }),
        lines: [t('notifications.types.friendAccepted.text')],
        link,
      };
    case 'FEEDBACK_SUBMITTED': {
      const category = str(p['category']);
      const name = str(p['name']);
      const excerpt = str(p['excerpt']);
      return {
        icon: 'message-circle',
        tone: 'accent',
        title: isKnownEnum('feedbackCategory', category)
          ? t('notifications.types.feedbackSubmitted.title', {
              category: t(enumLabelKey('feedbackCategory', category)),
            })
          : t('notifications.types.feedbackSubmitted.titlePlain'),
        lines: [
          ...(name
            ? [t('notifications.types.feedbackSubmitted.from', { name })]
            : []),
          ...(excerpt ? [t('common.quoted', { text: excerpt })] : []),
        ],
        link,
      };
    }
    case 'FEEDBACK_CLOSED': {
      const declined = p['status'] === 'DECLINED';
      const excerpt = str(p['excerpt']);
      const reply = str(p['reply']);
      return {
        icon: 'message-circle',
        tone: declined ? 'warning' : 'success',
        title: t(
          declined
            ? 'notifications.types.feedbackClosed.declined'
            : 'notifications.types.feedbackClosed.addressed',
        ),
        lines: [
          ...(excerpt ? [t('common.quoted', { text: excerpt })] : []),
          ...(reply
            ? [t('notifications.types.feedbackClosed.reply', { text: reply })]
            : []),
        ],
        link,
      };
    }
    default:
      return {
        icon: 'bell',
        tone: 'accent',
        title: t('notifications.types.unknown.title'),
        lines: [],
        link,
      };
  }
}

/**
 * When it came, as the list says it: "Just now", "5 min ago", "3 h ago" within the last day,
 * else null (the list shows the date and time).
 */
export function relativeTime(
  createdAt: string,
  now: Date,
): { key: string; params?: TranslationParams } | null {
  const minutes = Math.floor(
    (now.getTime() - new Date(createdAt).getTime()) / 60_000,
  );
  if (Number.isNaN(minutes)) return null;
  if (minutes < 1) return { key: 'notifications.time.justNow' };
  if (minutes < 60) {
    return { key: 'notifications.time.minutesAgo', params: { count: minutes } };
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return { key: 'notifications.time.hoursAgo', params: { count: hours } };
  }
  return null;
}
