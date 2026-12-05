import { TranslationParams } from '../../i18n/ui-message';
import {
  FeedBadge,
  FeedPost,
  FeedRecord,
  FeedSettings,
  FeedSettingsChange,
  MemberPage,
  ReactionSummary,
  ReactionType,
} from '../../services/feed.service';
import { clock, ScoreFormat, scoreText } from '../records/score-format';

/** What the feed's texts need: translations and the locale's formats. */
export interface FeedTexts extends ScoreFormat {
  t: (key: string, params?: TranslationParams) => string;
  number: (value: number) => string;
  /** "December 2026". */
  monthYear: (value: Date) => string;
}

/** Whether the member shares any kind of post, with friends or with everyone. */
export function sharesAnything(settings: FeedSettings): boolean {
  return settings.applicable.some((key) => settings[key] !== 'NOBODY');
}

/**
 * Whether the sharing popup (`app-feed-invite-dialog`, opened by the shell) asks the member what
 * to share: a member who hasn't answered it yet (`decidedAt`, set by every save of the settings,
 * "Not now" included) and shares nothing. Never for someone who isn't a member (an admin without
 * a profile).
 */
export function needsSharingChoice(settings: FeedSettings | null): boolean {
  return !!settings?.member && !settings.decidedAt && !sharesAnything(settings);
}

/** "Share my activity": every switch that applies to the member, with everyone. */
export function shareAllChange(settings: FeedSettings): FeedSettingsChange {
  return Object.fromEntries(
    settings.applicable.map((key) => [key, 'EVERYONE' as const]),
  );
}

/**
 * What a member's page says about how they share: nothing beyond their name (`nothing`), only
 * with friends while the viewer isn't one (`friendsOnly`, so asking makes sense), or null when
 * something shows (and always on one's own page).
 */
export function memberSharing(
  page: MemberPage,
): 'nothing' | 'friendsOnly' | null {
  if (
    page.isMe ||
    page.trainings !== null ||
    page.badges !== null ||
    page.personalBests !== null
  ) {
    return null;
  }
  const audiences = Object.values(page.shares);
  return page.relation !== 'FRIENDS' && audiences.includes('FRIENDS')
    ? 'friendsOnly'
    : 'nothing';
}

/** A badge as a post names it: the month's challenge, the Grand Slam, or an achievement's level. */
export function badgeTitle(badge: FeedBadge, texts: FeedTexts): string {
  if (badge.kind === 'MONTHLY' && badge.year && badge.month) {
    return texts.t('feed.post.badges.month', {
      month: texts.monthYear(new Date(badge.year, badge.month - 1, 1)),
    });
  }
  if (badge.kind === 'YEARLY') {
    return badge.name ?? texts.t('feed.post.badges.grandSlam');
  }
  return badge.material
    ? texts.t('feed.post.badges.level', {
        name: badge.name ?? '',
        material: texts.t(`enums.badgeMaterial.${badge.material}`),
      })
    : (badge.name ?? '');
}

/**
 * How much a personal best beat the previous one, where it reads as a figure: "+5 kg", "−0:12",
 * "+3 reps"; null for the first, for rounds and reps, a capped time, or no improvement.
 */
export function recordImprovement(
  record: FeedRecord,
  texts: FeedTexts,
): string | null {
  const before = record.previousBest;
  if (!before || !record.personalBest) return null;
  const now = record.score;
  switch (record.benchmark.scoreType) {
    case 'LOAD': {
      const delta = (now.loadKg ?? 0) - (before.loadKg ?? 0);
      return delta > 0
        ? `+${texts.t('records.score.load', { kg: texts.number(delta) })}`
        : null;
    }
    case 'REPS': {
      const delta = (now.reps ?? 0) - (before.reps ?? 0);
      return delta > 0
        ? `+${texts.t('records.score.reps', { reps: delta })}`
        : null;
    }
    case 'TIME': {
      if (now.capped || before.capped) return null;
      const delta = (before.timeSeconds ?? 0) - (now.timeSeconds ?? 0);
      return delta > 0 ? `−${clock(delta)}` : null;
    }
    default:
      return null;
  }
}

/**
 * A class's headline around its coach's name ("Training with " and ""), so the name can be a link
 * to their page; null when the post isn't a class.
 */
export function trainingTitleParts(
  post: FeedPost,
  texts: FeedTexts,
): { before: string; after: string } | null {
  if (post.type !== 'TRAINING' || !post.training) return null;
  const marker = '\uE000';
  const [before, after = ''] = texts
    .t('feed.post.training.title', { coach: marker })
    .split(marker);
  return { before, after };
}

/** The post's headline, in the reader's language. */
export function postTitle(post: FeedPost, texts: FeedTexts): string {
  const name = post.actor?.name ?? '';
  switch (post.type) {
    case 'TRAINING':
      return texts.t('feed.post.training.title', {
        coach: post.training?.coach.name ?? '',
      });
    case 'JOINED':
      return texts.t(
        post.actor?.profileType === 'TRAINER'
          ? 'feed.post.joined.coachTitle'
          : 'feed.post.joined.title',
        { name },
      );
    case 'BADGES':
      return badgesTitle(post, name, texts);
    case 'RECORD': {
      const record = post.record;
      if (!record) return name;
      const benchmark = record.benchmark.name;
      if (!record.personalBest) {
        return texts.t('feed.post.record.logged', { name, benchmark });
      }
      return texts.t(
        record.previousBest
          ? 'feed.post.record.title'
          : 'feed.post.record.first',
        { name, benchmark },
      );
    }
  }
}

/** A badges post's special badges (an admin's awards), shown first in their own panel. */
export function specialBadges(post: FeedPost): FeedBadge[] {
  return (post.badges ?? []).filter((b) => b.kind === 'SPECIAL');
}

/** A badges post's other badges (levels, months, Grand Slams), in a row under the special ones. */
export function earnedBadges(post: FeedPost): FeedBadge[] {
  return (post.badges ?? []).filter((b) => b.kind !== 'SPECIAL');
}

/**
 * "Ana unlocked 3 badges"; with a special badge it names it ("Ana was awarded “Strong for Two”"),
 * or counts them when there are several, then the others ("… and unlocked 2 badges").
 */
function badgesTitle(post: FeedPost, name: string, texts: FeedTexts): string {
  const special = specialBadges(post);
  const count = earnedBadges(post).length;
  if (!special.length) {
    return texts.t('feed.post.badges.title', { name, count });
  }
  if (special.length === 1) {
    const params = { name, badge: special[0].name ?? '', count };
    return count
      ? texts.t('feed.post.badges.awardedAndUnlocked', params)
      : texts.t('feed.post.badges.awarded', params);
  }
  const params = { name, special: special.length, count };
  return count
    ? texts.t('feed.post.badges.awardedManyAndUnlocked', params)
    : texts.t('feed.post.badges.awardedMany', params);
}

/** A record's score as text ("102.5 kg", "4:26"). */
export function recordScore(record: FeedRecord, texts: FeedTexts): string {
  return scoreText(record.score, record.benchmark.scoreType, texts);
}

/** The previous best as text, for scores whose improvement isn't a figure. */
export function previousBestText(
  record: FeedRecord,
  texts: FeedTexts,
): string | null {
  if (!record.previousBest || !record.personalBest) return null;
  return texts.t('feed.post.record.previous', {
    score: scoreText(record.previousBest, record.benchmark.scoreType, texts),
  });
}

/** How many trained in a class (the named and the counted). */
export function trainedCount(post: FeedPost): number {
  const t = post.training;
  return t ? t.participants.length + t.othersCount : 0;
}

/** A name on a class's card, with the member account their page is at (none: plain text). */
export interface ParticipantEntry {
  name: string;
  accountId: string | null;
}

/** The people named on a class's card, the viewer (their account) first as "You". */
export function participantEntries(
  post: FeedPost,
  myAccountId: string | null,
  texts: FeedTexts,
): ParticipantEntry[] {
  const people = post.training?.participants ?? [];
  const mine = people.filter(
    (p) => !!myAccountId && p.accountId === myAccountId,
  );
  const others = people.filter((p) => !mine.includes(p));
  return [
    ...(mine.length
      ? [{ name: texts.t('feed.post.you'), accountId: myAccountId }]
      : []),
    ...others.map((p) => ({ name: p.name, accountId: p.accountId })),
  ];
}

/** The names on a class's card, the viewer (their account) first as "You". */
export function participantNames(
  post: FeedPost,
  myAccountId: string | null,
  texts: FeedTexts,
): string {
  return participantEntries(post, myAccountId, texts)
    .map((p) => p.name)
    .join(', ');
}

/** Each reaction's emoji (content, not UI icons: an agreed exception to the icon rule). */
export const REACTION_EMOJI: Record<ReactionType, string> = {
  LIKE: '👍',
  LOVE: '❤️',
  FIRE: '🔥',
  STRONG: '💪',
  CLAP: '👏',
  HAHA: '😂',
  SAD: '😢',
};

/**
 * The summary after the viewer's reaction changed to `mine` (null: taken back), as the API will
 * count it, so the post shows it at once.
 */
export function withMyReaction(
  summary: ReactionSummary,
  mine: ReactionType | null,
): ReactionSummary {
  const counts = { ...summary.counts };
  if (summary.mine)
    counts[summary.mine] = Math.max(0, counts[summary.mine] - 1);
  if (mine) counts[mine] += 1;
  const types = Object.keys(counts) as ReactionType[];
  return {
    counts,
    total: types.reduce((sum, t) => sum + counts[t], 0),
    top: types
      .filter((t) => counts[t] > 0)
      .sort((a, b) => counts[b] - counts[a])
      .slice(0, 3),
    mine,
  };
}

/** The length a comment may have, after trimming (theindex-api's limit). */
export const COMMENT_MAX_LENGTH = 500;

/** Whether a comment's text can be sent: 1–500 characters once trimmed. */
export function commentValid(body: string): boolean {
  const length = body.trim().length;
  return length > 0 && length <= COMMENT_MAX_LENGTH;
}
