import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PageDriver, driver } from '../../../testing/dom';
import { ActionMenuComponent, ActionMenuItem } from './action-menu.component';

describe('ActionMenuComponent', () => {
  let fixture: ComponentFixture<ActionMenuComponent>;
  let page: PageDriver;
  let chosen: string[];

  const items: ActionMenuItem[] = [
    { id: 'report', label: 'Report', icon: 'flag' },
    { id: 'remove', label: 'Remove', icon: 'trash', danger: true },
  ];

  beforeEach(async () => {
    fixture = TestBed.createComponent(ActionMenuComponent);
    fixture.componentRef.setInput('label', 'More actions');
    fixture.componentRef.setInput('items', items);
    chosen = [];
    fixture.componentInstance.choose.subscribe((id) => chosen.push(id));
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    page = driver(
      () => fixture.nativeElement as HTMLElement,
      () => fixture.whenStable(),
    );
    fixture.detectChanges();
    await page.settle();
  });

  afterEach(() => {
    (fixture.nativeElement as HTMLElement).remove();
    vi.restoreAllMocks();
  });

  const trigger = () =>
    page.query<HTMLButtonElement>('button[aria-label="More actions"]')!;
  const actions = () =>
    page
      .queryAll<HTMLButtonElement>('.action-menu__item')
      .map((b) => b.textContent?.trim());

  async function openMenu() {
    trigger().click();
    await page.settle();
  }

  it('shows its actions only once opened, and focuses the first', async () => {
    expect(actions()).toEqual([]);
    expect(trigger().getAttribute('aria-expanded')).toBe('false');

    await openMenu();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(actions()).toEqual(['Report', 'Remove']);
    expect(document.activeElement?.textContent?.trim()).toBe('Report');
    expect(page.query('.action-menu__item--danger')?.textContent?.trim()).toBe(
      'Remove',
    );
  });

  it('choosing an action emits it, closes and returns focus to the button', async () => {
    await openMenu();
    page.queryAll<HTMLButtonElement>('.action-menu__item')[1].click();
    await page.settle();
    expect(chosen).toEqual(['remove']);
    expect(actions()).toEqual([]);
    expect(document.activeElement).toBe(trigger());
  });

  it('Escape closes it and returns focus to the button', async () => {
    await openMenu();
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await page.settle();
    expect(actions()).toEqual([]);
    expect(document.activeElement).toBe(trigger());
    expect(chosen).toEqual([]);
  });

  it('a click outside closes it without choosing', async () => {
    await openMenu();
    document.body.click();
    await page.settle();
    expect(actions()).toEqual([]);
    expect(chosen).toEqual([]);
  });

  // jsdom lays nothing out: the button's box and the list's size are given.
  function layout(button: Partial<DOMRect>, list = { width: 192, height: 96 }) {
    vi.spyOn(trigger(), 'getBoundingClientRect').mockReturnValue({
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
      ...button,
    } as DOMRect);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(
      list.width,
    );
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(
      list.height,
    );
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(844);
  }
  const listStyle = () => {
    const list = page.query<HTMLElement>('.action-menu__list')!;
    return { top: list.style.top, left: list.style.left };
  };

  // A list card clips its rows (overflow: hidden): the list is fixed to the window instead.
  it("opens under the button, its right edge on the button's, kept inside the window", async () => {
    layout({ top: 300, bottom: 344, left: 320, right: 364 });
    await openMenu();
    expect(listStyle()).toEqual({ top: '348px', left: '172px' });

    trigger().click();
    await page.settle();
    // A button near the left edge: the list starts 8px in.
    layout({ top: 300, bottom: 344, left: 16, right: 60 });
    await openMenu();
    expect(listStyle()).toEqual({ top: '348px', left: '8px' });
  });

  it('opens above the button when the window has no room under it', async () => {
    layout({ top: 760, bottom: 804, left: 320, right: 364 });
    await openMenu();
    expect(listStyle()).toEqual({ top: '660px', left: '172px' });
  });

  it('closes when anything scrolls (the page or a list), since it would stay behind', async () => {
    await openMenu();
    document.body.dispatchEvent(new Event('scroll'));
    await page.settle();
    expect(actions()).toEqual([]);
    expect(chosen).toEqual([]);
  });
});
