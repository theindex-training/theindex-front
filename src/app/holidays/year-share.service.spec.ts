import { TestBed } from '@angular/core/testing';
import { recordingContext } from '../../testing/canvas';
import { YearShareContent } from './year-share-image';
import { YearShareService } from './year-share.service';

const CONTENT: YearShareContent = {
  kicker: 'MY 2026 AT THE INDEX',
  figure: '96',
  figureLabel: 'trainings',
  rows: [],
  outro: 'See you at the gym in 2027.',
  site: 'theindex.training',
};

/** Sharing and saving the picture is `ShareSheetService`'s (share-sheet.service.spec.ts). */
describe('YearShareService', () => {
  let service: YearShareService;

  beforeEach(() => {
    service = TestBed.inject(YearShareService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('makes a PNG file of the drawn picture, without a logo it can’t load', async () => {
    const { context, drawn } = recordingContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      (callback) => callback(new Blob(['png'], { type: 'image/png' })),
    );
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));

    const picture = await service.makeImage(CONTENT, 'the-index-2026.png');
    expect(picture.name).toBe('the-index-2026.png');
    expect(picture.type).toBe('image/png');
    expect(drawn.map((item) => item.text)).toContain('96');
  });

  it('fails when the browser can’t draw', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await expect(service.makeImage(CONTENT, 'x.png')).rejects.toThrow();
  });
});
