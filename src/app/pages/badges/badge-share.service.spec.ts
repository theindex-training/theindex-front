import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { recordingContext } from '../../../testing/canvas';
import {
  Achievement,
  AchievementLevel,
  MonthlyChallenge,
} from '../../services/badges.service';
import { BadgeShareContent } from './badge-share-image';
import { BadgeShareService } from './badge-share.service';
import { ClaimItem } from './badges-view';

const level: AchievementLevel = {
  level: 2,
  threshold: 10,
  material: 'ROPE',
  earned: { id: 'lvl-2', earnedAt: '2027-01-12T17:00:00Z', claimedAt: null },
  earnedByPercent: 40,
  imageUrl: null,
};
const LEVEL: ClaimItem = {
  kind: 'level',
  id: 'lvl-2',
  earnedAt: '2027-01-12T17:00:00Z',
  achievement: {
    badgeId: 'grind',
    name: 'The Grind',
    measure: 'TRAININGS',
    imageUrl: null,
    levels: [level],
  } as unknown as Achievement,
  level,
};
const MONTH: ClaimItem = {
  kind: 'month',
  id: 'month-1',
  earnedAt: '2027-01-28T17:00:00Z',
  challenge: {
    badgeId: 'jan',
    year: 2027,
    month: 1,
    imageUrl: 'https://media.theindex.training/badge-images/jan/w512.webp',
  } as MonthlyChallenge,
};

const CONTENT: BadgeShareContent = {
  kicker: 'BADGE UNLOCKED',
  title: 'JANUARY 2027',
  subtitle: null,
  detail: '12 trainings',
  earned: 'Earned on 28 January 2027',
  rarity: null,
  site: 'theindex.training',
};

describe('BadgeShareService', () => {
  let service: BadgeShareService;
  let http: HttpTestingController;
  let drawn: string[];
  let images: unknown[];
  let bitmaps: Blob[];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BadgeShareService);
    http = TestBed.inject(HttpTestingController);

    // jsdom has no canvas, no image decoding and no logo to fetch.
    const recording = recordingContext();
    drawn = [];
    images = [];
    bitmaps = [];
    const context = new Proxy(recording.context, {
      get: (target, name) =>
        name === 'drawImage'
          ? (image: unknown) => images.push(image)
          : target[name as keyof CanvasRenderingContext2D],
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      (callback) => {
        drawn = recording.drawn.map((d) => d.text);
        callback(new Blob(['png'], { type: 'image/png' }));
      },
    );
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn((blob: Blob) => {
        bitmaps.push(blob);
        return Promise.resolve({ width: 512, height: 573, blob });
      }),
    );
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('draws uploaded artwork it asks the API for, not the media host', async () => {
    const made = service.makeImage(MONTH, CONTENT);
    const request = http.expectOne('/api/badges/me/month-1/image');
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    const artwork = new Blob(['webp'], { type: 'image/webp' });
    request.flush(artwork);

    const picture = await made;
    expect(picture).toMatchObject({
      name: 'the-index-badge-2027-01.png',
      type: 'image/png',
    });
    expect(bitmaps).toEqual([artwork]);
    expect(images).toEqual([{ width: 512, height: 573, blob: artwork }]);
    // The drawn month's number and year are not on it: the artwork is.
    expect(drawn).toEqual([
      'BADGE UNLOCKED',
      'JANUARY 2027',
      '12 trainings',
      'Earned on 28 January 2027',
      'theindex.training',
    ]);
  });

  it('draws the shield when the artwork can’t be had', async () => {
    const made = service.makeImage(MONTH, CONTENT);
    http
      .expectOne('/api/badges/me/month-1/image')
      .flush(new Blob(['{"message":"This badge has no artwork"}']), {
        status: 404,
        statusText: 'Not Found',
      });

    await made;
    expect(images).toEqual([]);
    expect(drawn.slice(0, 3)).toEqual(['BADGE UNLOCKED', '01', '2027']);
  });

  it('asks for nothing when the badge has no artwork, and draws its level on the shield', async () => {
    const picture = await service.makeImage(LEVEL, {
      ...CONTENT,
      title: 'THE GRIND',
      subtitle: 'ROPE',
    });
    http.expectNone(() => true);
    expect(picture.name).toBe('the-index-badge.png');
    expect(images).toEqual([]);
    expect(drawn.slice(0, 4)).toEqual([
      'BADGE UNLOCKED',
      '2',
      'THE GRIND',
      'ROPE',
    ]);
  });
});
