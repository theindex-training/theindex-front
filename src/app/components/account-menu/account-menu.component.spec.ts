import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import en from '../../../../public/i18n/en.json';
import { signInAs } from '../../../testing/jwt';
import { AccountMenuComponent } from './account-menu.component';

describe('AccountMenuComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', children: [] }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.match('/api/my-profile');
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(AccountMenuComponent);
    // Attached, so focus and clicks outside behave as in the page.
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector<HTMLButtonElement>(
      '[data-testid="account-menu"]',
    )!;
    const panel = () => el.querySelector<HTMLElement>('.account-menu__panel');
    const actions = () =>
      Array.from(panel()?.querySelectorAll('.user__action') ?? []).map((a) =>
        a.textContent?.trim(),
      );
    return { fixture, el, trigger, panel, actions };
  }

  it("shows the avatar as a named button that opens the account's actions, the first one focused", async () => {
    signInAs('TRAINEE', { email: 'ivan@gym.test' });
    const { trigger, panel, actions } = await render();

    expect(trigger.getAttribute('aria-label')).toBe(en.common.accountMenu);
    expect(trigger.textContent?.trim()).toBe('IV');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(panel()).toBeNull();

    trigger.click();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-controls')).toBe(panel()!.id);
    expect(actions()).toEqual([
      en.common.myProfile,
      en.common.myDetails,
      en.notifications.settingsLink,
      en.common.sendFeedback,
      en.common.changePassword,
      // jsdom passes for a computer's browser that can install the app.
      en.install.menuItem,
      en.common.logOut,
    ]);
    expect(document.activeElement?.textContent?.trim()).toBe(
      en.common.myProfile,
    );
  });

  it('closes on Escape (focus back on the avatar), on a second tap, on a click outside and on a scroll', async () => {
    signInAs('TRAINER');
    const { trigger, panel } = await render();

    trigger.click();
    panel()!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    trigger.click();
    expect(panel()).toBeNull();

    trigger.click();
    document.body.click();
    expect(panel()).toBeNull();

    // A scroll (the page's or the sidebar's) moves the avatar away: it closes too.
    trigger.click();
    document.body.dispatchEvent(new Event('scroll'));
    expect(panel()).toBeNull();
  });

  it('goes to My profile and closes when it is chosen', async () => {
    signInAs('TRAINEE');
    const { fixture, trigger, panel } = await render();

    trigger.click();
    Array.from(panel()!.querySelectorAll<HTMLAnchorElement>('a'))
      .find((a) => a.textContent?.trim() === en.common.myProfile)!
      .click();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/members/account-trainee');
    expect(panel()).toBeNull();
  });

  it('gives an admin without a profile Send feedback, Change password and Log out', async () => {
    signInAs('ADMIN');
    const { trigger, actions } = await render();
    http.expectNone('/api/my-profile');

    trigger.click();
    expect(actions()).toEqual([
      en.notifications.settingsLink,
      en.common.sendFeedback,
      en.common.changePassword,
      en.install.menuItem,
      en.common.logOut,
    ]);
  });
});
