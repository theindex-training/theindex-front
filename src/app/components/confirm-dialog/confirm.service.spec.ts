import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { answerConfirm, openConfirm } from '../../../testing/confirm';
import { ConfirmService } from './confirm.service';

@Component({ template: '' })
class StubComponent {}

/** The app's confirmation (instead of `window.confirm`), through the real service and dialog. */
describe('ConfirmService and its dialog', () => {
  let confirm: ConfirmService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: '**', component: StubComponent }])],
    });
    confirm = TestBed.inject(ConfirmService);
  });

  const dialog = () =>
    document.querySelector<HTMLDialogElement>(
      'dialog[data-testid="confirm-dialog"]',
    );
  const part = (id: string) =>
    dialog()!.querySelector<HTMLButtonElement>(
      `[data-testid="confirm-dialog-${id}"]`,
    )!;

  const ask = () =>
    confirm.ask({
      title: 'Delete workout',
      message: "Delete this workout? This can't be undone.",
      confirm: 'Delete',
    });

  it('adds nothing to the page until it asks', () => {
    expect(dialog()).toBeNull();
  });

  it('shows the title, the question, Cancel and the confirming button, as a modal alert dialog', async () => {
    const answer = ask();

    expect(openConfirm()).toEqual({
      title: 'Delete workout',
      message: "Delete this workout? This can't be undone.",
      confirm: 'Delete',
      cancel: 'Cancel',
    });
    const shown = dialog()!;
    expect(shown.getAttribute('role')).toBe('alertdialog');
    expect(shown.getAttribute('closedby')).toBe('none');
    expect(
      document.getElementById(shown.getAttribute('aria-labelledby')!)
        ?.textContent,
    ).toContain('Delete workout');
    expect(
      document.getElementById(shown.getAttribute('aria-describedby')!)
        ?.textContent,
    ).toContain("Delete this workout? This can't be undone.");
    // The close button in the corner is named, since it shows only an ×.
    expect(part('close').getAttribute('aria-label')).toBe('Close');
    // A destructive action by default.
    expect(part('confirm').classList).toContain('btn--danger-solid');

    await answerConfirm(false);
    expect(await answer).toBe(false);
  });

  it('focuses Cancel, so Enter right away is the safe choice, and gives the focus back when answered', async () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();

    const answer = ask();
    expect(document.activeElement).toBe(part('cancel'));

    await answerConfirm(true);
    expect(await answer).toBe(true);
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it.each([
    ['the confirming button', true, true],
    ['Cancel', false, false],
    ['the close button (×)', 'close', false],
  ] as const)('%s answers %s and closes it', async (_, click, expected) => {
    const answer = ask();

    await answerConfirm(click);

    expect(await answer).toBe(expected);
    expect(dialog()!.hasAttribute('open')).toBe(false);
    expect(openConfirm()).toBeNull();
  });

  it('stays open on Escape and on a click outside it', async () => {
    let answered = false;
    void ask().then(() => (answered = true));

    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
    });
    part('cancel').dispatchEvent(escape);
    // What the browser fires for Escape (a "close request").
    const cancel = new Event('cancel', { cancelable: true });
    dialog()!.dispatchEvent(cancel);
    // A click on the backdrop lands on the dialog itself.
    dialog()!.click();
    await Promise.resolve();

    expect(escape.defaultPrevented).toBe(true);
    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog()!.hasAttribute('open')).toBe(true);
    expect(answered).toBe(false);
    await answerConfirm(false);
  });

  it('opens again when the browser closes it without an answer', async () => {
    let answered = false;
    void ask().then(() => (answered = true));

    dialog()!.removeAttribute('open');
    dialog()!.dispatchEvent(new Event('close'));
    await Promise.resolve();

    expect(dialog()!.hasAttribute('open')).toBe(true);
    expect(answered).toBe(false);
    await answerConfirm(false);
  });

  it('takes its own cancel label and a primary button for an action that destroys nothing', async () => {
    const answer = confirm.ask({
      title: 'Publish the week',
      message: 'Publish it?',
      confirm: 'Publish week',
      cancel: 'Not yet',
      tone: 'primary',
    });

    expect(openConfirm()?.cancel).toBe('Not yet');
    expect(part('confirm').classList).toContain('btn--primary');
    expect(part('confirm').classList).not.toContain('btn--danger-solid');
    await answerConfirm(true);
    expect(await answer).toBe(true);
  });

  it('a new question replaces one still open, which counts as cancelled', async () => {
    const first = ask();
    const second = confirm.ask({
      title: 'Remove photo',
      message: 'Remove your profile photo?',
      confirm: 'Remove',
    });

    expect(await first).toBe(false);
    expect(openConfirm()?.title).toBe('Remove photo');
    await answerConfirm(true);
    expect(await second).toBe(true);
    // One dialog in the page, reused.
    expect(
      document.querySelectorAll('dialog[data-testid="confirm-dialog"]'),
    ).toHaveLength(1);
  });

  it("a navigation (the browser's Back, a link) answers an open question no and closes it", async () => {
    const answer = ask();

    await TestBed.inject(Router).navigateByUrl('/members/someone-else');

    expect(await answer).toBe(false);
    expect(openConfirm()).toBeNull();
  });

  it('leaves the page, answering no, when the app is torn down', async () => {
    const answer = ask();

    TestBed.resetTestingModule();

    expect(await answer).toBe(false);
    expect(dialog()).toBeNull();
  });
});
