import { Locator, Page, expect } from '@playwright/test';

/** The app's confirmation dialog (`ConfirmService`, instead of the browser's `confirm`). */
export function confirmation(page: Page): Locator {
  return page.getByRole('alertdialog');
}

/**
 * Answers the open confirmation the way a person does: `true` clicks the confirming button,
 * `false` Cancel and `'close'` the × in its corner. Waits for it to close and returns its title
 * and question.
 */
export async function answerConfirmation(
  page: Page,
  answer: boolean | 'close' = true,
): Promise<{ title: string; message: string }> {
  const dialog = confirmation(page);
  await expect(dialog).toBeVisible();
  // textContent, not innerText: the title is shown in uppercase by CSS.
  const text = async (id: string) =>
    ((await dialog.getByTestId(`confirm-dialog-${id}`).textContent()) ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  const title = await text('title');
  const message = await text('message');
  const button = answer === 'close' ? 'close' : answer ? 'confirm' : 'cancel';
  await dialog.getByTestId(`confirm-dialog-${button}`).click();
  await expect(dialog).toBeHidden();
  return { title, message };
}
