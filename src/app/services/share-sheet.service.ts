import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

/** The logo drawn on the share pictures (same origin, so the canvas stays exportable). */
const LOGO_PATH = 'brand/the-index-logo-red.png';

export type ShareOutcome = 'shared' | 'saved' | 'cancelled';

/** A picture to draw on a canvas, with its size. */
export interface CanvasPicture {
  image: CanvasImageSource;
  width: number;
  height: number;
}

/**
 * What the pictures people share are made with (the year in review, a badge): a canvas drawn in
 * the browser, the page's tokens and fonts, the logo, and the hand-off to the device's share
 * sheet where the browser can share files (phones, where Instagram is one of the targets), else
 * a download. Nothing is uploaded.
 */
@Injectable({ providedIn: 'root' })
export class ShareSheetService {
  private readonly document = inject(DOCUMENT);

  /**
   * Draws a picture of the size with `draw` and answers it as a PNG file; rejects when the
   * browser can't draw it.
   */
  async drawPng(
    width: number,
    height: number,
    fileName: string,
    draw: (context: CanvasRenderingContext2D) => void,
  ): Promise<File> {
    const canvas = this.document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('No canvas');
    }
    draw(context);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png'),
    );
    if (!blob) {
      throw new Error('No image');
    }
    return new File([blob], fileName, { type: 'image/png' });
  }

  /**
   * Shares the file where the browser can share files, else saves it. Closing the share sheet
   * is no error; a share the browser refuses (e.g. the tap's activation ran out) saves instead.
   */
  async shareOrSave(
    file: File,
    title: string,
    text: string,
  ): Promise<ShareOutcome> {
    const navigator = this.document.defaultView?.navigator;
    const data: ShareData = { files: [file], title, text };
    if (navigator?.share && navigator.canShare?.(data)) {
      try {
        await navigator.share(data);
        return 'shared';
      } catch (error) {
        if ((error as DOMException | null)?.name === 'AbortError') {
          return 'cancelled';
        }
      }
    }
    this.save(file);
    return 'saved';
  }

  /** A design token's value on the page ('' when it has none). */
  token(name: string): string {
    const view = this.document.defaultView;
    const computed = view?.getComputedStyle(this.document.documentElement);
    return computed?.getPropertyValue(name).trim() ?? '';
  }

  /** The fonts with the subsets the text needs (Cyrillic for Bulgarian); fallbacks otherwise. */
  async loadFonts(fonts: string[], text: string): Promise<void> {
    const faces = this.document.fonts as FontFaceSet | undefined;
    if (!faces?.load) {
      return;
    }
    try {
      await Promise.all(fonts.map((font) => faces.load(font, text)));
    } catch {
      // The fallback fonts draw it too.
    }
  }

  /** The logo, or null when it can't be loaded (the picture has no logo then). */
  async loadLogo(): Promise<CanvasPicture | null> {
    try {
      const response = await fetch(LOGO_PATH);
      if (!response.ok) {
        return null;
      }
      return await this.picture(await response.blob());
    } catch {
      return null;
    }
  }

  /** A picture from an image file (decoded off the page, so a canvas can draw it). */
  async picture(blob: Blob): Promise<CanvasPicture> {
    const image = await createImageBitmap(blob);
    return { image, width: image.width, height: image.height };
  }

  private save(file: File): void {
    const view = this.document.defaultView;
    const url = URL.createObjectURL(file);
    const link = this.document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.rel = 'noopener';
    this.document.body.appendChild(link);
    link.click();
    link.remove();
    // Some browsers read the address after the click returns.
    view?.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
