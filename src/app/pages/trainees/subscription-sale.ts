import { AbstractControl, ValidatorFn } from '@angular/forms';
import { CreateSubscriptionPayload } from '../../services/subscriptions.service';

/** An amount in euros: empty (left to `required`), or 0 or more with up to two decimals. */
export const currencyValidator: ValidatorFn = (control: AbstractControl) => {
  const value: unknown = control.value;
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numericValue = Number(value);
  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return { currency: true };
  }

  const cents = Math.round(numericValue * 100);
  const difference = Math.abs(cents - numericValue * 100);
  return difference < 1e-6 ? null : { currency: true };
};

export function toCents(euros: number): number {
  return Math.round(euros * 100);
}

export function toEuros(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

/** Today as YYYY-MM-DD in local time (toISOString() would give the UTC date before 02:00/03:00). */
export function todayString(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/** The sale's body, the same for its preview and the sale itself. */
export function salePayload(raw: {
  planId: string;
  startsAt: string;
  paid: number;
}): CreateSubscriptionPayload {
  return {
    planId: raw.planId,
    startsAt: raw.startsAt || undefined,
    paidCents: toCents(raw.paid),
  };
}
