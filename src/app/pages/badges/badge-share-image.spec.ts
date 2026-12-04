import { recordingContext } from '../../../testing/canvas';
import { specialBadge } from '../../../testing/badges';
import {
  Achievement,
  AchievementLevel,
  GrandSlam,
  MonthlyChallenge,
} from '../../services/badges.service';
import {
  BadgeShareArt,
  BadgeShareContent,
  BadgeShareStyle,
  MARK_PATHS,
  SHIELD_PATHS,
  artworkUrl,
  badgeShareFileName,
  drawBadgeShare,
  shieldFor,
  wrapLines,
} from './badge-share-image';
import { ClaimItem } from './badges-view';

const level: AchievementLevel = {
  level: 3,
  threshold: 25,
  material: 'GOLD',
  earned: { id: 'g3', earnedAt: '2027-01-12T17:00:00Z', claimedAt: null },
  earnedByPercent: 9,
  imageUrl: null,
};
const achievement = {
  badgeId: 'streak',
  name: 'Unbroken',
  measure: 'WEEK_STREAK',
  isActive: true,
  value: 25,
  current: 3,
  imageUrl: null,
  levels: [level],
} as Achievement;
const month = {
  badgeId: 'jan',
  year: 2027,
  month: 1,
  imageUrl: 'https://media.test/badge-images/jan/w512.webp',
} as MonthlyChallenge;
const grandSlam = {
  badgeId: 'gs',
  year: 2027,
  name: 'Grand Slam 2027',
  imageUrl: null,
} as GrandSlam;

const LEVEL: ClaimItem = {
  kind: 'level',
  id: 'g3',
  earnedAt: '2027-01-12T17:00:00Z',
  achievement,
  level,
};
const MONTH: ClaimItem = {
  kind: 'month',
  id: 'm1',
  earnedAt: '2027-01-28T17:00:00Z',
  challenge: month,
};
const YEAR: ClaimItem = {
  kind: 'year',
  id: 'y1',
  earnedAt: '2027-12-30T17:00:00Z',
  grandSlam,
};
const SPECIAL: ClaimItem = {
  kind: 'special',
  id: 'award-1',
  earnedAt: '2027-01-12T09:00:00Z',
  special: specialBadge({ id: 'award-1' }),
};

const STYLE: BadgeShareStyle = {
  background: 'black',
  text: 'grey',
  strong: 'white',
  gold: 'gold',
  sparkles: ['gold'],
  headingFont: 'Heading',
  bodyFont: 'Body',
};

const CONTENT: BadgeShareContent = {
  kicker: 'BADGE UNLOCKED',
  title: 'UNBROKEN',
  subtitle: 'GOLD',
  detail: '25 weeks in a row',
  earned: 'Earned on 12 January 2027',
  rarity: '9% have it',
  site: 'theindex.training',
};

const COLORS = {
  face: 'gold',
  rim: 'brown',
  ink: 'black',
  accent: 'red',
  sheen: 'white',
};

/** The recording context, plus the pictures, fills and strokes it was asked for. */
function canvas() {
  const { context, drawn } = recordingContext();
  const images: { image: unknown; box: number[] }[] = [];
  const shapes: { op: 'fill' | 'stroke'; d: string; style: unknown }[] = [];
  const recorded = new Proxy(context, {
    get: (target, name) => {
      if (name === 'drawImage') {
        return (image: unknown, ...box: number[]) =>
          images.push({ image, box });
      }
      if (name === 'fill' || name === 'stroke') {
        return (shape?: { d: string }) => {
          if (shape)
            shapes.push({
              op: name,
              d: shape.d,
              style: target[name === 'fill' ? 'fillStyle' : 'strokeStyle'],
            });
        };
      }
      return target[name as keyof CanvasRenderingContext2D];
    },
    set: (target, name, value) => {
      (target as unknown as Record<string | symbol, unknown>)[name] = value;
      return true;
    },
  });
  return { context: recorded, drawn, images, shapes };
}

/** Path data stands in for a Path2D, so the spec sees which shapes were drawn. */
const path = (d: string) => ({ d }) as unknown as Path2D;

describe('the badge share picture', () => {
  it('draws each badge as the reveal does when it has no artwork', () => {
    expect(shieldFor(LEVEL)).toEqual({
      kind: 'mark',
      palette: 'gold',
      mark: 'flame',
      label: '3',
      labelSize: 'level',
    });
    expect(shieldFor(MONTH)).toEqual({
      kind: 'month',
      palette: 'month',
      number: '01',
      year: '2027',
    });
    expect(shieldFor(YEAR)).toEqual({
      kind: 'mark',
      palette: 'gold',
      mark: 'trophy',
      label: '2027',
      labelSize: 'year',
    });
    expect(shieldFor(SPECIAL)).toMatchObject({
      palette: 'special',
      mark: 'star',
      label: null,
    });
  });

  it('knows which badges have artwork and names the file after the badge', () => {
    expect(artworkUrl(MONTH)).toBe(month.imageUrl);
    expect(artworkUrl(LEVEL)).toBeNull();
    expect(
      artworkUrl({
        ...LEVEL,
        level: { ...level, imageUrl: 'https://media.test/l.webp' },
      }),
    ).toBe('https://media.test/l.webp');
    expect(artworkUrl(YEAR)).toBeNull();
    expect(artworkUrl(SPECIAL)).toBeNull();

    expect(badgeShareFileName(MONTH)).toBe('the-index-badge-2027-01.png');
    expect(badgeShareFileName(YEAR)).toBe('the-index-grand-slam-2027.png');
    expect(badgeShareFileName(LEVEL)).toBe('the-index-badge.png');
  });

  it('wraps a long text into lines, keeping its own breaks and cutting what is left over', () => {
    // 0.55 em a character at 10px: 5.5px each, so 112px holds 20 characters.
    const { context } = recordingContext();
    context.font = '10px Body';
    expect(
      wrapLines(context, 'Strong for two.\nTrained right to the end.', 112, 3),
    ).toEqual(['Strong for two.', 'Trained right to the', 'end.']);
    const cut = wrapLines(
      context,
      'one two three four five six seven eight nine ten eleven twelve',
      112,
      2,
    );
    expect(cut).toHaveLength(2);
    expect(cut[1].endsWith('…')).toBe(true);
  });

  it('draws the texts in their places: kicker, name, material, what it was for, when, how rare, the site', () => {
    const { context, drawn } = canvas();
    const art: BadgeShareArt = {
      kind: 'drawn',
      shield: shieldFor(LEVEL),
      colors: COLORS,
    };
    drawBadgeShare(context, CONTENT, STYLE, art, null, path);

    const texts = drawn.map((d) => d.text);
    expect(texts).toEqual([
      // The kicker above the badge, the shield's level number, then the lines under it.
      'BADGE UNLOCKED',
      '3',
      'UNBROKEN',
      'GOLD',
      '25 weeks in a row',
      'Earned on 12 January 2027',
      '9% have it',
      'theindex.training',
    ]);
    const at = (text: string) => drawn.find((d) => d.text === text)!;
    expect(at('BADGE UNLOCKED').y).toBeLessThan(at('3').y);
    expect(at('UNBROKEN').y).toBeGreaterThan(at('3').y);
    expect(at('UNBROKEN').font).toContain('700 96px Heading');
    expect(at('theindex.training').y).toBe(1830);
  });

  it('leaves out a material and a share that the badge has none of', () => {
    const { context, drawn } = canvas();
    drawBadgeShare(
      context,
      { ...CONTENT, subtitle: null, rarity: null, title: 'JANUARY 2027' },
      STYLE,
      { kind: 'drawn', shield: shieldFor(MONTH), colors: COLORS },
      null,
      path,
    );
    expect(drawn.map((d) => d.text)).toEqual([
      'BADGE UNLOCKED',
      '01',
      '2027',
      'JANUARY 2027',
      '25 weeks in a row',
      'Earned on 12 January 2027',
      'theindex.training',
    ]);
  });

  it('draws the shield in its palette: rim, face and shine, then the mark in ink; a month gets its band', () => {
    const level3 = canvas();
    drawBadgeShare(
      level3.context,
      CONTENT,
      STYLE,
      { kind: 'drawn', shield: shieldFor(LEVEL), colors: COLORS },
      null,
      path,
    );
    expect(level3.shapes).toEqual([
      { op: 'fill', d: SHIELD_PATHS.rim, style: 'brown' },
      { op: 'fill', d: SHIELD_PATHS.face, style: 'gold' },
      { op: 'fill', d: SHIELD_PATHS.shine, style: 'white' },
      ...MARK_PATHS.flame.map((d) => ({ op: 'stroke', d, style: 'black' })),
    ]);
    expect(level3.images).toEqual([]);

    const january = canvas();
    drawBadgeShare(
      january.context,
      CONTENT,
      STYLE,
      { kind: 'drawn', shield: shieldFor(MONTH), colors: COLORS },
      null,
      path,
    );
    expect(january.shapes.map((s) => s.d)).toEqual([
      SHIELD_PATHS.rim,
      SHIELD_PATHS.face,
      SHIELD_PATHS.band,
    ]);
  });

  it('draws uploaded artwork whole in the badge’s box, and the logo at the top', () => {
    const { context, images, shapes } = canvas();
    const artwork = { name: 'artwork' };
    const logo = { name: 'logo' };
    drawBadgeShare(
      context,
      CONTENT,
      STYLE,
      {
        kind: 'picture',
        picture: {
          image: artwork as unknown as CanvasImageSource,
          width: 512,
          height: 573,
        },
      },
      {
        image: logo as unknown as CanvasImageSource,
        width: 640,
        height: 270,
      },
      path,
    );
    expect(shapes).toEqual([]);
    expect(images[0].image).toBe(logo);
    expect(images[1].image).toBe(artwork);
    const [x, y, width, height] = images[1].box;
    // The 600 × 672 box at (240, 420): the artwork's width fills it, centred in it.
    expect(width).toBeCloseTo(600, 3);
    expect(height).toBeCloseTo((573 / 512) * 600, 3);
    expect(x).toBeCloseTo(240, 3);
    expect(y + height / 2).toBeCloseTo(420 + 672 / 2, 3);
  });
});
