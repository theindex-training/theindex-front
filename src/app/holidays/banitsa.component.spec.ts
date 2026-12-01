import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HOLIDAY_CLOCK } from './holiday-clock.token';
import { HOLIDAY_STORAGE_KEY } from './holiday.service';
import { BanitsaComponent } from './banitsa.component';

async function render(
  isoTime: string,
): Promise<ComponentFixture<BanitsaComponent>> {
  TestBed.configureTestingModule({
    providers: [{ provide: HOLIDAY_CLOCK, useValue: () => new Date(isoTime) }],
  });
  const fixture = TestBed.createComponent(BanitsaComponent);
  await fixture.whenStable();
  return fixture;
}

const el = (fixture: ComponentFixture<unknown>) =>
  fixture.nativeElement as HTMLElement;
const text = (fixture: ComponentFixture<unknown>, testId: string) =>
  el(fixture)
    .querySelector(`[data-testid="${testId}"]`)
    ?.textContent?.replace(/\s+/g, ' ')
    .trim();

describe('BanitsaComponent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('is out of the oven only Jan 1 – 6', async () => {
    const before = await render('2026-12-31T22:00:00+02:00');
    expect(text(before, 'banitsa')).toBeUndefined();
    TestBed.resetTestingModule();
    const after = await render('2027-01-07T08:00:00+02:00');
    expect(text(after, 'banitsa')).toBeUndefined();
  });

  it('pulls the day’s fortune, keeps it for the day and offers no second one', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.3);
    const fixture = await render('2027-01-03T09:00:00+02:00');
    expect(text(fixture, 'banitsa')).toContain('Banitsa with fortunes');
    expect(text(fixture, 'banitsa-fortune')).toBeUndefined();

    el(fixture)
      .querySelector<HTMLButtonElement>('[data-testid="banitsa-pull"]')!
      .click();
    await fixture.whenStable();

    // 0.3 of 24 fortunes is number 7 (the eighth): Patience.
    expect(text(fixture, 'banitsa-fortune')).toBe(
      'Patience Your double-unders will finally stop hitting your calves.',
    );
    expect(text(fixture, 'banitsa')).toContain(
      'Come back tomorrow for another piece.',
    );
    expect(
      el(fixture).querySelector('[data-testid="banitsa-pull"]'),
    ).toBeNull();
    expect(JSON.parse(localStorage.getItem(HOLIDAY_STORAGE_KEY)!)).toEqual({
      season: 2026,
      fortunes: [7],
      fortune: { day: '2027-01-03', index: 7 },
    });
  });

  it('shows the fortune pulled earlier today', async () => {
    localStorage.setItem(
      HOLIDAY_STORAGE_KEY,
      JSON.stringify({
        season: 2026,
        fortunes: [0],
        fortune: { day: '2027-01-03', index: 0 },
      }),
    );
    const fixture = await render('2027-01-03T20:00:00+02:00');
    expect(text(fixture, 'banitsa-fortune')).toBe(
      'Health Your joints will thank you for every warm-up this year.',
    );
    expect(
      el(fixture).querySelector('[data-testid="banitsa-pull"]'),
    ).toBeNull();
  });
});
