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
});
