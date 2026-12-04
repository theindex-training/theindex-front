import { BadgeMaterial } from '../../services/badges.service';
import { CanvasPicture } from '../../services/share-sheet.service';
import { MEASURE_ICONS } from '../../components/badge-art/badge-art.component';
import { ClaimItem } from './badges-view';

/**
 * A badge's share picture: a 1080×1920 story picture (Instagram's size) drawn on a canvas in the
 * browser, in the navigation's dark look: the logo, the badge (its artwork, else the shield
 * `app-badge-art` draws), its name, what it was for, when it was earned and how many have it.
 * Nothing is uploaded: the trainee shares or saves it themselves.
 */
export const BADGE_SHARE_WIDTH = 1080;
export const BADGE_SHARE_HEIGHT = 1920;

/** The shield's outline, face and marks, in `app-badge-art`'s 100 × 112 viewBox. */
export const SHIELD_PATHS = {
  rim: 'M50 2 L93 17.5 L93 73 L89 84 L83 94.5 L50 110.5 L17 94.5 L11 84 L7 73 L7 17.5 Z',
  face: 'M50 9 L86.5 22 L86.5 71.5 L83 81 L78 90 L50 103.5 L22 90 L17 81 L13.5 71.5 L13.5 22 Z',
  band: 'M20 70 H80 L77 79 H23 Z',
  shine: 'M13.5 22 L50 9 L60 12.6 L13.5 45 Z',
};

/** The marks a drawn shield carries. */
export type BadgeMark =
  'dumbbell' | 'flame' | 'calendar-check' | 'award' | 'trophy' | 'star';

/**
 * The marks' strokes on `app-icon`'s 24 × 24 grid, as path data (its circles and rects written
 * as paths, since a canvas strokes paths). Keep them in step with `icon.component.html`.
 */
export const MARK_PATHS: Record<BadgeMark, string[]> = {
  dumbbell: ['M6.5 6v12M17.5 6v12M3 9.5v5M21 9.5v5M6.5 12h11'],
  flame: [
    'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z',
  ],
  'calendar-check': [
    'M8 2v4',
    'M16 2v4',
    'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
    'M3 10h18',
    'm9 16 2 2 4-4',
  ],
  award: [
    'm15.48 12.89 1.51 8.53a.5.5 0 0 1-.81.47l-3.58-2.69a1 1 0 0 0-1.2 0l-3.59 2.69a.5.5 0 0 1-.81-.47l1.51-8.53',
    'M18 8a6 6 0 1 1-12 0a6 6 0 1 1 12 0z',
  ],
  trophy: [
    'M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16',
    'M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22',
    'M18 2H6v7a6 6 0 0 0 12 0z',
  ],
  star: [
    'm12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z',
  ],
};

/** Which `--badge-<palette>-*` tokens a drawn shield is in. */
export type ShieldPalette = Lowercase<BadgeMaterial> | 'month' | 'special';

/** A shield drawn as `app-badge-art` draws a badge without artwork. */
export type ShieldSpec =
  | { kind: 'month'; palette: 'month'; number: string; year: string }
  | {
      kind: 'mark';
      palette: ShieldPalette;
      mark: BadgeMark;
      /** A level's number (large) or a Grand Slam's year (small); none for a special badge. */
      label: string | null;
      labelSize: 'level' | 'year';
    };

/** The shield of a claimed badge, as `app-badge-art` draws it in the reveal. */
export function shieldFor(item: ClaimItem): ShieldSpec {
  switch (item.kind) {
    case 'month':
      return {
        kind: 'month',
        palette: 'month',
        number: String(item.challenge.month).padStart(2, '0'),
        year: String(item.challenge.year),
      };
    case 'year':
      return {
        kind: 'mark',
        palette: 'gold',
        mark: 'trophy',
        label: String(item.grandSlam.year),
        labelSize: 'year',
      };
    case 'special':
      return {
        kind: 'mark',
        palette: 'special',
        mark: 'star',
        label: null,
        labelSize: 'level',
      };
    case 'level':
      return {
        kind: 'mark',
        palette: item.level.material.toLowerCase() as ShieldPalette,
        mark: MEASURE_ICONS[item.achievement.measure] as BadgeMark,
        label: String(item.level.level),
        labelSize: 'level',
      };
  }
}

/** The artwork a claimed badge has (null: the shield is drawn). */
export function artworkUrl(item: ClaimItem): string | null {
  switch (item.kind) {
    case 'month':
      return item.challenge.imageUrl;
    case 'year':
      return item.grandSlam.imageUrl;
    case 'special':
      return item.special.imageUrl;
    case 'level':
      return item.level.imageUrl;
  }
}

/** A shield's colors, read from its palette's tokens. */
export interface ShieldColors {
  face: string;
  rim: string;
  ink: string;
  /** The month's band. */
  accent: string;
  sheen: string;
}

/** The badge on the picture: its artwork, or a drawn shield. */
export type BadgeShareArt =
  | { kind: 'picture'; picture: CanvasPicture }
  | { kind: 'drawn'; shield: ShieldSpec; colors: ShieldColors };

/** The picture's text, already translated. */
export interface BadgeShareContent {
  /** "BADGE UNLOCKED" / "SPECIAL BADGE". */
  kicker: string;
  /** The badge's name (a month by its date), upper case. */
  title: string;
  /** A level's material (upper case); null for other badges. */
  subtitle: string | null;
  /** What it was for, or a special badge's description (wrapped, up to three lines). */
  detail: string;
  /** "Earned on 12 January 2027". */
  earned: string;
  /** "12% of trainees have it"; null where the badge doesn't say. */
  rarity: string | null;
  site: string;
}

/** The design tokens it is drawn in (read from the page, so it matches the app). */
export interface BadgeShareStyle {
  background: string;
  text: string;
  strong: string;
  gold: string;
  sparkles: string[];
  headingFont: string;
  bodyFont: string;
}

/** Makes a canvas path from SVG path data (null where the browser has no `Path2D`). */
export type PathMaker = (d: string) => Path2D | null;

export function badgeShareFileName(item: ClaimItem): string {
  if (item.kind === 'month') {
    const month = String(item.challenge.month).padStart(2, '0');
    return `the-index-badge-${item.challenge.year}-${month}.png`;
  }
  if (item.kind === 'year') {
    return `the-index-grand-slam-${item.grandSlam.year}.png`;
  }
  return 'the-index-badge.png';
}

const MARGIN = 96;
const ART = { x: 240, y: 420, width: 600, height: 672 };
const MAX_DETAIL_LINES = 3;

/**
 * Sets the largest font size (down to `min`) at which the text fits `maxWidth`, and answers the
 * text to draw: cut with "…" when it doesn't fit even at `min`.
 */
function fit(
  context: CanvasRenderingContext2D,
  text: string,
  font: (size: number) => string,
  size: number,
  maxWidth: number,
  min = 28,
): string {
  let current = size;
  context.font = font(current);
  while (current > min && context.measureText(text).width > maxWidth) {
    current -= 2;
    context.font = font(current);
  }
  return cut(context, text, maxWidth);
}

function cut(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  let shown = text;
  while (shown.length > 1 && context.measureText(shown).width > maxWidth) {
    shown = `${shown.slice(0, -2).trimEnd()}…`;
  }
  return shown;
}

/**
 * The text in lines that fit `maxWidth` in the context's font, keeping its own line breaks; at
 * most `maxLines`, the last one ending with "…" when text is left over.
 */
export function wrapLines(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const lines: string[] = [];
  let leftOver = false;
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && context.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
  }
  if (lines.length > maxLines) {
    lines.length = maxLines;
    leftOver = true;
  }
  return lines.map((line, i) =>
    leftOver && i === lines.length - 1
      ? cut(context, `${line}…`, maxWidth)
      : cut(context, line, maxWidth),
  );
}

/** Sparkles around the badge, the same every time (no randomness in the picture). */
function sparkles(context: CanvasRenderingContext2D, colors: string[]): void {
  if (!colors.length) {
    return;
  }
  let seed = 11;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 44; i++) {
    const x = next() * BADGE_SHARE_WIDTH;
    const y = 300 + next() * 900;
    const r = 3 + next() * 8;
    context.globalAlpha = 0.3 + next() * 0.5;
    context.fillStyle = colors[i % colors.length];
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;
}

/** The badge's artwork, as large as fits the art's box, centred in it. */
function drawPicture(
  context: CanvasRenderingContext2D,
  picture: CanvasPicture,
): void {
  const scale = Math.min(
    ART.width / picture.width,
    ART.height / picture.height,
  );
  const width = picture.width * scale;
  const height = picture.height * scale;
  context.drawImage(
    picture.image,
    ART.x + (ART.width - width) / 2,
    ART.y + (ART.height - height) / 2,
    width,
    height,
  );
}

/** The shield `app-badge-art` draws, at the art's box (its 100 × 112 viewBox scaled up). */
function drawShield(
  context: CanvasRenderingContext2D,
  shield: ShieldSpec,
  colors: ShieldColors,
  headingFont: string,
  path: PathMaker,
): void {
  const { x, y, width: w, height: h } = ART;
  const fill = (d: string, color: string, alpha = 1) => {
    const shape = path(d);
    if (!shape) return;
    context.globalAlpha = alpha;
    context.fillStyle = color;
    context.fill(shape);
    context.globalAlpha = 1;
  };

  context.save();
  context.translate(x, y);
  context.scale(w / 100, w / 100);
  fill(SHIELD_PATHS.rim, colors.rim);
  fill(SHIELD_PATHS.face, colors.face);
  if (shield.kind === 'month') {
    fill(SHIELD_PATHS.band, colors.accent);
  } else {
    fill(SHIELD_PATHS.shine, colors.sheen, 0.35);
  }
  context.restore();

  const center = x + w / 2;
  context.fillStyle = colors.ink;
  context.textAlign = 'center';
  context.textBaseline = 'top';
  const heading = (size: number) => `700 ${size}px ${headingFont}`;

  if (shield.kind === 'month') {
    context.font = heading(Math.round(w * 0.36));
    context.fillText(shield.number, center, y + h * 0.26);
    context.letterSpacing = `${Math.round(w * 0.008)}px`;
    context.font = heading(Math.round(w * 0.1));
    context.fillText(shield.year, center, y + h * 0.645);
  } else {
    // The mark: `app-icon`'s 24-unit grid in a box 40% of the shield wide.
    const box = w * 0.4;
    context.save();
    context.translate(x + w * 0.3, y + h * 0.24);
    context.scale(box / 24, box / 24);
    context.strokeStyle = colors.ink;
    context.lineWidth = 2;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    for (const d of MARK_PATHS[shield.mark]) {
      const shape = path(d);
      if (shape) context.stroke(shape);
    }
    context.restore();
    if (shield.label !== null) {
      const year = shield.labelSize === 'year';
      if (year) context.letterSpacing = `${Math.round(w * 0.01)}px`;
      context.font = heading(Math.round(w * (year ? 0.12 : 0.18)));
      context.fillText(shield.label, center, y + h * 0.64);
    }
  }
  context.letterSpacing = '0px';
  context.textBaseline = 'alphabetic';
}

/** Draws the whole picture. */
export function drawBadgeShare(
  context: CanvasRenderingContext2D,
  content: BadgeShareContent,
  style: BadgeShareStyle,
  art: BadgeShareArt,
  logo: CanvasPicture | null,
  path: PathMaker,
): void {
  const heading = (weight: number) => (size: number) =>
    `${weight} ${size}px ${style.headingFont}`;
  const body = (weight: number) => (size: number) =>
    `${weight} ${size}px ${style.bodyFont}`;
  const inner = BADGE_SHARE_WIDTH - 2 * MARGIN;
  const center = BADGE_SHARE_WIDTH / 2;

  context.fillStyle = style.background;
  context.fillRect(0, 0, BADGE_SHARE_WIDTH, BADGE_SHARE_HEIGHT);

  // A soft halo behind the badge, then the sparkles.
  context.globalAlpha = 0.1;
  context.fillStyle = style.gold;
  context.beginPath();
  context.arc(center, ART.y + ART.height / 2, 420, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;
  sparkles(context, style.sparkles);

  context.textBaseline = 'alphabetic';
  context.textAlign = 'center';

  if (logo) {
    const height = 130;
    const width = (logo.width / logo.height) * height;
    context.drawImage(logo.image, center - width / 2, 110, width, height);
  }

  context.fillStyle = style.text;
  context.letterSpacing = '6px';
  context.fillText(
    fit(context, content.kicker, heading(600), 52, inner),
    center,
    360,
  );
  context.letterSpacing = '0px';

  if (art.kind === 'picture') {
    drawPicture(context, art.picture);
  } else {
    drawShield(context, art.shield, art.colors, style.headingFont, path);
  }

  context.textAlign = 'center';
  context.fillStyle = style.strong;
  context.letterSpacing = '2px';
  context.fillText(
    fit(context, content.title, heading(700), 96, inner, 48),
    center,
    1210,
  );

  let y = 1210;
  if (content.subtitle) {
    y += 76;
    context.fillStyle = style.gold;
    context.letterSpacing = '4px';
    context.fillText(
      fit(context, content.subtitle, heading(600), 46, inner),
      center,
      y,
    );
  }
  context.letterSpacing = '0px';

  y += 96;
  context.fillStyle = style.strong;
  context.font = body(500)(46);
  for (const line of wrapLines(
    context,
    content.detail,
    inner,
    MAX_DETAIL_LINES,
  )) {
    context.fillText(line, center, y);
    y += 60;
  }

  context.fillStyle = style.text;
  context.fillText(
    fit(context, content.earned, body(500), 38, inner),
    center,
    1650,
  );
  if (content.rarity) {
    context.fillText(
      fit(context, content.rarity, body(500), 38, inner),
      center,
      1706,
    );
  }

  context.fillStyle = style.gold;
  context.letterSpacing = '4px';
  context.fillText(
    fit(context, content.site, heading(700), 44, inner),
    center,
    1830,
  );
  context.letterSpacing = '0px';
}
