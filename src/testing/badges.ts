/** Badges before they start (theindex-api `GET /api/badges/me`): nothing to show. */
export const NOT_LAUNCHED_BADGES = {
  launchDay: '2027-01-01',
  launched: false,
  toClaim: 0,
  month: null,
  months: [],
  achievements: [],
  grandSlams: [],
};

/** A special badge awarded to the trainee ("Power for Two"), unclaimed unless said otherwise. */
export function specialBadge(
  over: Partial<{
    id: string;
    claimedAt: string | null;
    sharedAt: string | null;
    note: string | null;
    awardedBy: { accountId: string; name: string | null } | null;
  }> = {},
) {
  return {
    id: 'award-1',
    badgeId: 'power',
    name: 'Power for Two',
    description: 'For training through the whole pregnancy.\nStrong for two.',
    imageUrl: null,
    note: 'So proud of you!',
    awardedBy: { accountId: 'admin-1', name: 'Coach Iva' },
    earnedAt: '2027-01-12T09:00:00.000Z',
    claimedAt: null,
    sharedAt: null,
    ...over,
  };
}
