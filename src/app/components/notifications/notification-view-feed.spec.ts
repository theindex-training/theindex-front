import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { AppNotification } from '../../services/notifications.service';
import {
  NotificationTexts,
  notificationLink,
  notificationView,
} from './notification-view';

function notification(
  type: string,
  params: Record<string, unknown>,
  subjectId = 'post-1',
): AppNotification {
  return {
    id: 'n-1',
    type: type as AppNotification['type'],
    subjectId,
    params,
    createdAt: '2026-12-01T18:00:00.000Z',
    readAt: null,
  };
}

describe('notificationView: the feed', () => {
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

  it('reactions: who and how many others, about which post, leading to the post', () => {
    const one = notificationView(
      notification('FEED_REACTIONS', {
        postType: 'RECORD',
        benchmark: 'Snatch',
        count: 1,
        latestName: 'Maria',
      }),
      texts,
    );
    expect(one).toMatchObject({
      icon: 'feed',
      title: 'Maria reacted to your post',
      lines: ['Your personal best in Snatch'],
      link: '/feed/posts/post-1',
    });
    const many = notificationView(
      notification('FEED_REACTIONS', {
        postType: 'TRAINING',
        count: 5,
        latestName: 'Maria',
      }),
      texts,
    );
    expect(many.title).toBe('Maria and 4 others reacted to your post');
    expect(many.lines).toEqual(['Your class']);
  });

  it('comments: worded by why the reader hears of it, with the comment quoted', () => {
    const view = (relation: string, count = 1) =>
      notificationView(
        notification('FEED_COMMENTS', {
          postType: 'JOINED',
          relation,
          count,
          latestName: 'Ivan',
          excerpt: 'Welcome!',
        }),
        texts,
      );
    expect(view('OWNER', 3)).toMatchObject({
      title: 'Ivan and 2 others commented on your post',
      lines: ['“Welcome!”'],
      link: '/feed/posts/post-1',
    });
    expect(view('COACH').title).toBe('Ivan commented on your class');
    expect(view('COMMENTER').title).toBe(
      'Ivan also commented on a post you commented on',
    );
    expect(view('REPLY').title).toBe('Ivan replied to your comment');
  });

  it('reports: what was reported, leading to its post', () => {
    const report = notification(
      'FEED_REPORTED',
      { postId: 'post-9', commentId: 'c-1', kind: 'COMMENT', excerpt: 'Rude' },
      'c-1',
    );
    expect(notificationView(report, texts)).toMatchObject({
      icon: 'alert',
      tone: 'warning',
      title: 'A comment was reported',
      lines: ['“Rude”', 'Open it to remove it or dismiss the report.'],
    });
    expect(notificationLink(report)).toBe('/feed/posts/post-9');
    expect(
      notificationView(
        notification('FEED_REPORTED', { postId: 'post-9', kind: 'POST' }),
        texts,
      ).title,
    ).toBe('A post was reported');
  });

  it('friends: a request leads to the requests, an acceptance to their page', () => {
    const request = notification('FRIEND_REQUEST', { name: 'Maria' }, 'acc-1');
    expect(notificationView(request, texts)).toEqual({
      icon: 'user-plus',
      tone: 'accent',
      title: 'Maria wants to be friends',
      lines: [
        'Accept to see what they share with friends, and the other way round.',
      ],
      link: '/feed/friends',
      query: { tab: 'requests' },
    });
    const accepted = notification('FRIEND_ACCEPTED', { name: 'Ivan' }, 'acc-2');
    expect(notificationView(accepted, texts)).toMatchObject({
      icon: 'users',
      tone: 'success',
      title: 'Ivan accepted your friend request',
      link: '/members/acc-2',
    });
  });

  it('feedback: an admin is led to the item, its sender to their own feedback', () => {
    const sent = notification(
      'FEEDBACK_SUBMITTED',
      { category: 'QUESTION', name: 'Ana', excerpt: 'Is there parking?' },
      'fb-1',
    );
    expect(notificationView(sent, texts)).toMatchObject({
      title: 'New feedback: Question',
      lines: ['From Ana', '“Is there parking?”'],
      link: '/feedback/inbox/fb-1',
    });
    const closed = (params: Record<string, unknown>) =>
      notificationView(notification('FEEDBACK_CLOSED', params, 'fb-1'), texts);
    expect(
      closed({
        status: 'ADDRESSED',
        excerpt: 'Is there parking?',
        reply: 'Behind the gym',
      }),
    ).toMatchObject({
      title: 'Your feedback was addressed',
      lines: ['“Is there parking?”', 'Reply: Behind the gym'],
      link: '/feedback',
    });
    expect(
      closed({ status: 'DECLINED', excerpt: 'A pool', reply: null }),
    ).toMatchObject({
      title: 'Your feedback was declined',
      lines: ['“A pool”'],
    });
  });
});
