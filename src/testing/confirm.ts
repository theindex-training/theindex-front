/**
 * The app's confirmation dialog (`ConfirmService.ask()`, added to document.body) in specs: what it
 * asks, and answering it the way a person would, by clicking one of its buttons. Plain TypeScript
 * (see jwt.ts for why).
 */
export interface AskedConfirm {
  title: string;
  message: string;
  confirm: string;
  cancel: string;
}

const text = (element: Element | null): string =>
  (element?.textContent ?? '').replace(/\s+/g, ' ').trim();

const openDialog = (): HTMLDialogElement | null =>
  document.querySelector<HTMLDialogElement>(
    'dialog[data-testid="confirm-dialog"][open]',
  );

/** Lets promise callbacks run (the page's code after `await confirm.ask(...)`). */
async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
  }
}

/** The open confirmation, or null when none is open. */
export function openConfirm(): AskedConfirm | null {
  const dialog = openDialog();
  if (!dialog) return null;
  const part = (id: string) =>
    text(dialog.querySelector(`[data-testid="confirm-dialog-${id}"]`));
  return {
    title: part('title'),
    message: part('message'),
    confirm: part('confirm'),
    cancel: part('cancel'),
  };
}

/**
 * Answers the open confirmation: `true` clicks the confirming button, `false` Cancel and `'close'`
 * the × in its corner. Returns what it asked, after the page's code that waited for the answer
 * has run. Throws when no confirmation is open.
 */
export async function answerConfirm(
  answer: boolean | 'close',
): Promise<AskedConfirm> {
  // The question may come after an await (e.g. a save first).
  for (let i = 0; i < 5 && !openDialog(); i++) {
    await flushMicrotasks();
  }
  const asked = openConfirm();
  const dialog = openDialog();
  if (!asked || !dialog) {
    throw new Error('No confirmation is open');
  }
  const button = answer === 'close' ? 'close' : answer ? 'confirm' : 'cancel';
  dialog
    .querySelector<HTMLButtonElement>(
      `[data-testid="confirm-dialog-${button}"]`,
    )!
    .click();
  await flushMicrotasks();
  return asked;
}
