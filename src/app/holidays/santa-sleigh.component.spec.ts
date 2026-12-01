import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HOLIDAY_CLOCK } from './holiday-clock.token';
import { HOLIDAY_STORAGE_KEY } from './holiday.service';
import { SLEIGH_DELAY, SantaSleighComponent } from './santa-sleigh.component';

async function render(
  isoTime: string,
): Promise<ComponentFixture<SantaSleighComponent>> {
  TestBed.configureTestingModule({
    providers: [
      { provide: HOLIDAY_CLOCK, useValue: () => new Date(isoTime) },
      { provide: SLEIGH_DELAY, useValue: 0 },
    ],
  });
  const fixture = TestBed.createComponent(SantaSleighComponent);
  await fixture.whenStable();
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
  return fixture;
}

const sleigh = (fixture: ComponentFixture<unknown>) =>
  (fixture.nativeElement as HTMLElement).querySelector(
    '[data-testid="santa-sleigh"]',
  );

describe('SantaSleighComponent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>)['matchMedia'];
  });

  it('flies across once a day over Christmas, and is gone once it has flown', async () => {
    const fixture = await render('2026-12-22T10:00:00+02:00');
    expect(sleigh(fixture)).not.toBeNull();
    expect(
      JSON.parse(localStorage.getItem(HOLIDAY_STORAGE_KEY)!),
    ).toMatchObject({ sleigh: '2026-12-22' });

    sleigh(fixture)!.dispatchEvent(new Event('animationend'));
    await fixture.whenStable();
    expect(sleigh(fixture)).toBeNull();

    // Opened again the same day: it has flown already.
    TestBed.resetTestingModule();
    expect(sleigh(await render('2026-12-22T18:00:00+02:00'))).toBeNull();
  });

  it('stays home before Christmas and when the OS asks for less motion', async () => {
    expect(sleigh(await render('2026-12-19T10:00:00+02:00'))).toBeNull();
    TestBed.resetTestingModule();
    localStorage.clear();
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) =>
        ({
          matches: query.includes('reduce'),
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    });
    expect(sleigh(await render('2026-12-22T10:00:00+02:00'))).toBeNull();
    expect(localStorage.getItem(HOLIDAY_STORAGE_KEY)).toBeNull();
  });
});
