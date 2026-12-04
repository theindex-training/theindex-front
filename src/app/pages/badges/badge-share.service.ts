import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { BadgesService } from '../../services/badges.service';
import {
  CanvasPicture,
  ShareSheetService,
} from '../../services/share-sheet.service';
import {
  BADGE_SHARE_HEIGHT,
  BADGE_SHARE_WIDTH,
  BadgeShareArt,
  BadgeShareContent,
  BadgeShareStyle,
  artworkUrl,
  badgeShareFileName,
  drawBadgeShare,
  shieldFor,
} from './badge-share-image';
import { ClaimItem } from './badges-view';

/** The sparkles' tokens: the medals' colors and the nav's accent. */
const SPARKLE_TOKENS = [
  '--badge-gold-face',
  '--badge-silver-face',
  '--badge-bronze-face',
  '--nav-accent',
];

/**
 * Makes a claimed badge's share picture (`badge-share-image.ts`). Uploaded artwork comes from the
 * API's own address (`BadgesService.artwork`), since a canvas drawn with a picture from the media
 * host (another origin) can't be saved; without artwork, or when it can't be had, the shield is
 * drawn as `app-badge-art` draws it.
 */
@Injectable({ providedIn: 'root' })
export class BadgeShareService {
  private readonly badges = inject(BadgesService);
  private readonly sheet = inject(ShareSheetService);

  /** The picture as a PNG file; rejects when the browser can't draw it. */
  async makeImage(item: ClaimItem, content: BadgeShareContent): Promise<File> {
    const style = this.style();
    const [art, logo] = await Promise.all([
      this.art(item),
      this.sheet.loadLogo(),
      this.sheet.loadFonts(
        [
          `700 100px ${style.headingFont}`,
          `600 100px ${style.headingFont}`,
          `500 100px ${style.bodyFont}`,
        ],
        Object.values(content).filter(Boolean).join(' '),
      ),
    ]);
    const path = (d: string) =>
      typeof Path2D === 'function' ? new Path2D(d) : null;
    return this.sheet.drawPng(
      BADGE_SHARE_WIDTH,
      BADGE_SHARE_HEIGHT,
      badgeShareFileName(item),
      (context) => drawBadgeShare(context, content, style, art, logo, path),
    );
  }

  private async art(item: ClaimItem): Promise<BadgeShareArt> {
    if (artworkUrl(item)) {
      const picture = await this.artwork(item.id);
      if (picture) {
        return { kind: 'picture', picture };
      }
    }
    const shield = shieldFor(item);
    const token = (part: string) =>
      this.sheet.token(`--badge-${shield.palette}-${part}`);
    return {
      kind: 'drawn',
      shield,
      colors: {
        face: token('face'),
        rim: token('rim'),
        ink: token('ink'),
        accent: this.sheet.token('--badge-month-accent'),
        sheen: this.sheet.token('--badge-sheen'),
      },
    };
  }

  /** The badge's artwork, or null when it can't be had (the shield is drawn then). */
  private async artwork(id: string): Promise<CanvasPicture | null> {
    try {
      return await this.sheet.picture(
        await firstValueFrom(this.badges.artwork(id)),
      );
    } catch {
      return null;
    }
  }

  private style(): BadgeShareStyle {
    const token = (name: string) => this.sheet.token(name);
    return {
      background: token('--nav-bg'),
      text: token('--nav-text'),
      strong: token('--nav-text-strong'),
      gold: token('--holiday-gold'),
      sparkles: SPARKLE_TOKENS.map(token).filter(Boolean),
      headingFont: token('--font-heading') || 'sans-serif',
      bodyFont: token('--font-body') || 'sans-serif',
    };
  }
}
