/**
 * Where a person came from (`/get?from=lozenets-reception` on a gym's QR poster), remembered on
 * the device until they register, then sent as `source` (theindex-api `registrationSource`
 * keeps the same rule and drops anything else).
 */
export const REGISTRATION_SOURCE_KEY = 'registrationSource';
/** A source is kept this long: people scan the poster and may register days later. */
export const SOURCE_DAYS = 30;

const SOURCE_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The source as the API keeps it, or null: trimmed, lower case letters, digits and hyphens. */
export function cleanSource(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const source = value.trim().toLowerCase();
  return SOURCE_PATTERN.test(source) ? source : null;
}

interface StoredSource {
  source: string;
  at: string;
}

export function rememberSource(
  storage: Storage,
  value: unknown,
  now: Date,
): void {
  const source = cleanSource(value);
  if (!source) return;
  try {
    const stored: StoredSource = { source, at: now.toISOString() };
    storage.setItem(REGISTRATION_SOURCE_KEY, JSON.stringify(stored));
  } catch {
    // No storage (private mode): the registration simply has no source.
  }
}

/** The source remembered in the last `SOURCE_DAYS`, else null (an older one is dropped). */
export function storedSource(storage: Storage, now: Date): string | null {
  let stored: Partial<StoredSource> | null;
  try {
    stored = JSON.parse(
      storage.getItem(REGISTRATION_SOURCE_KEY) ?? 'null',
    ) as Partial<StoredSource> | null;
  } catch {
    stored = null;
  }
  const at = Date.parse(stored?.at ?? '');
  const source = cleanSource(stored?.source);
  if (
    !source ||
    !Number.isFinite(at) ||
    now.getTime() - at > SOURCE_DAYS * DAY_MS
  ) {
    forgetSource(storage);
    return null;
  }
  return source;
}

export function forgetSource(storage: Storage): void {
  try {
    storage.removeItem(REGISTRATION_SOURCE_KEY);
  } catch {
    // Nothing to forget without storage.
  }
}
