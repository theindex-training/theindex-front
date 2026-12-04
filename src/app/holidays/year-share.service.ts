import { Injectable, inject } from '@angular/core';
import { ShareSheetService } from '../services/share-sheet.service';
import {
  SHARE_HEIGHT,
  SHARE_WIDTH,
  YearShareContent,
  YearShareStyle,
  drawYearShare,
} from './year-share-image';

/** The confetti tokens, as in the holiday layer. */
const SPARKLE_TOKENS = [
  '--holiday-gold',
  '--holiday-red',
  '--holiday-green',
  '--snow-fill',
];

/**
 * Makes the year in review's picture; `ShareSheetService` hands it on (the share sheet on phones,
 * else a download). Everything happens in the browser.
 */
@Injectable({ providedIn: 'root' })
export class YearShareService {
  private readonly sheet = inject(ShareSheetService);

  /** The picture as a PNG file; rejects when the browser can't draw it. */
  async makeImage(content: YearShareContent, fileName: string): Promise<File> {
    const style = this.style();
    const text = [
      content.kicker,
      content.figure,
      content.figureLabel,
      content.outro,
      content.site,
      ...content.rows.flatMap((row) => [row.label, row.value]),
    ].join(' ');
    await this.sheet.loadFonts(
      [
        `700 100px ${style.headingFont}`,
        `600 100px ${style.headingFont}`,
        `500 100px ${style.bodyFont}`,
        `600 100px ${style.bodyFont}`,
      ],
      text,
    );
    const logo = await this.sheet.loadLogo();
    return this.sheet.drawPng(SHARE_WIDTH, SHARE_HEIGHT, fileName, (context) =>
      drawYearShare(context, content, style, logo),
    );
  }

  private style(): YearShareStyle {
    const token = (name: string) => this.sheet.token(name);
    return {
      background: token('--nav-bg'),
      text: token('--nav-text'),
      strong: token('--nav-text-strong'),
      gold: token('--holiday-gold'),
      border: token('--nav-border'),
      sparkles: SPARKLE_TOKENS.map(token).filter(Boolean),
      headingFont: token('--font-heading') || 'sans-serif',
      bodyFont: token('--font-body') || 'sans-serif',
    };
  }
}
