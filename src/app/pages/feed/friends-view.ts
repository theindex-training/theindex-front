import { FriendRelation } from '../../services/feed.service';
import { DirectoryRow } from '../../services/friends.service';

/** The Friends page's tabs (`?tab=`): the friends, the requests, finding people. */
export type FriendsTab = 'friends' | 'requests' | 'find';

export function parseFriendsTab(value: string | null): FriendsTab {
  return value === 'requests' || value === 'find' ? value : 'friends';
}

/** The directory's rows with one member's new standing (after an action on their row). */
export function withRelation(
  rows: DirectoryRow[],
  accountId: string,
  relation: FriendRelation,
): DirectoryRow[] {
  return rows.map((row) =>
    row.member.accountId === accountId ? { ...row, relation } : row,
  );
}

/** The directory asks for this many members at a time ("Show more"). */
export const DIRECTORY_PAGE_SIZE = 20;
/** How long the directory waits after the last keystroke before searching. */
export const DIRECTORY_SEARCH_DELAY_MS = 300;
