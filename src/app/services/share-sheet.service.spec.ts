import { TestBed } from '@angular/core/testing';
import { recordingContext } from '../../testing/canvas';
import { ShareSheetService } from './share-sheet.service';

/** The browser's share API, as a phone has it (`canShare` true) or refusing with `error`. */
function stubShare(options: { can: boolean; error?: string }) {
  const share = vi.fn(() =>
    options.error
      ? Promise.reject(new DOMException('No', options.error))
      : Promise.resolve(),
  );
  Object.defineProperty(navigator, 'share', {
    value: share,
    configurable: true,
  });
  Object.defineProperty(navigator, 'canShare', {
    value: () => options.can,
    configurable: true,
  });
  return share;
}

describe('ShareSheetService', () => {
  let service: ShareSheetService;
  let downloads: string[];

  beforeEach(() => {
    service = TestBed.inject(ShareSheetService);
    downloads = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    Object.defineProperty(URL, 'createObjectURL', {
      value: () => 'blob:picture',
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: () => undefined,
      configurable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete (navigator as unknown as Record<string, unknown>)['share'];
    delete (navigator as unknown as Record<string, unknown>)['canShare'];
  });

  const file = () =>
    new File(['png'], 'the-index-2026.png', { type: 'image/png' });

  it('opens the share sheet with the picture where the browser shares files', async () => {
    const share = stubShare({ can: true });
    const picture = file();
    await expect(
      service.shareOrSave(picture, 'My 2026', 'My 2026: 96 trainings.'),
    ).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({
      files: [picture],
      title: 'My 2026',
      text: 'My 2026: 96 trainings.',
    });
    expect(downloads).toEqual([]);
  });

  it('saves nothing when the person closes the share sheet', async () => {
    stubShare({ can: true, error: 'AbortError' });
    await expect(service.shareOrSave(file(), 't', 't')).resolves.toBe(
      'cancelled',
    );
    expect(downloads).toEqual([]);
  });

  it('downloads the picture where the browser can’t share it', async () => {
    stubShare({ can: false });
    await expect(service.shareOrSave(file(), 't', 't')).resolves.toBe('saved');
    expect(downloads).toEqual(['the-index-2026.png']);

    // Nor when a share is refused (e.g. the tap's activation ran out).
    stubShare({ can: true, error: 'NotAllowedError' });
    await expect(service.shareOrSave(file(), 't', 't')).resolves.toBe('saved');
    expect(downloads).toEqual(['the-index-2026.png', 'the-index-2026.png']);
  });

  it('draws a PNG file of the asked size, and fails when the browser can’t draw', async () => {
    const { context, drawn } = recordingContext();
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(context);
    let size = '';
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      function (this: HTMLCanvasElement, callback) {
        size = `${this.width}x${this.height}`;
        callback(new Blob(['png'], { type: 'image/png' }));
      },
    );
    const picture = await service.drawPng(1080, 1920, 'badge.png', (c) =>
      c.fillText('Hi', 1, 2),
    );
    expect(picture).toMatchObject({ name: 'badge.png', type: 'image/png' });
    expect(size).toBe('1080x1920');
    expect(drawn.map((d) => d.text)).toEqual(['Hi']);

    getContext.mockReturnValue(null);
    await expect(
      service.drawPng(10, 10, 'x.png', () => undefined),
    ).rejects.toThrow();
  });
});
