import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '@environments/environment';
import { Observable } from 'rxjs';

export type SubscriptionType = 'PUNCH' | 'TIME';

export interface Subscription {
  id: string;
  traineeId: string;
  planId: string;
  type: SubscriptionType;
  status: string;
  paidCents: number;
  startsAt: string;
  endsAt: string | null;
  initialCredits: number | null;
  remainingCredits: number | null;
  createdAt?: string;
}

export interface CreateSubscriptionPayload {
  planId: string;
  startsAt?: string;
  paidCents?: number;
}

/**
 * Why a sale leaves an unpaid training unpaid (theindex-api `sale-coverage.ts`): a time pass covers
 * only the trainings inside its period; a punch card's credits go to the oldest ones first.
 */
export type SaleUncoveredReason =
  'BEFORE_START' | 'AFTER_END' | 'NO_CREDITS_LEFT';

/** One of the trainee's unpaid trainings, as the sale preview lists it. */
export interface SaleTraining {
  id: string;
  trainedAt: string;
  trainer: { id: string; name: string };
  location: { id: string; name: string } | null;
}

/**
 * What selling a subscription would do (`POST /api/trainees/:id/subscriptions/preview`, nothing
 * saved): its terms, and the unpaid trainings it would pay and those that would stay unpaid,
 * oldest first.
 */
export interface SubscriptionSalePreview {
  plan: { id: string; title: string; type: SubscriptionType };
  type: SubscriptionType;
  startsAt: string;
  /** TIME: the end of the pass (exclusive; show `timePassLastDay`). Null for PUNCH. */
  endsAt: string | null;
  paidCents: number;
  /** PUNCH: the card's trainings. Null for TIME. */
  initialCredits: number | null;
  /** PUNCH: trainings left on the card once it paid `covered`. Null for TIME. */
  creditsLeftAfter: number | null;
  covered: SaleTraining[];
  uncovered: (SaleTraining & { reason: SaleUncoveredReason })[];
}

@Injectable({
  providedIn: 'root',
})
export class SubscriptionsService {
  private readonly baseUrl = `${environment.apiUrl}/trainees`;
  private readonly subscriptionsUrl = `${environment.apiUrl}/subscriptions`;

  constructor(private readonly http: HttpClient) {}

  listForTrainee(traineeId: string): Observable<Subscription[]> {
    return this.http.get<Subscription[]>(
      `${this.baseUrl}/${traineeId}/subscriptions`,
    );
  }

  createForTrainee(
    traineeId: string,
    payload: CreateSubscriptionPayload,
  ): Observable<Subscription> {
    return this.http.post<Subscription>(
      `${this.baseUrl}/${traineeId}/subscriptions`,
      payload,
    );
  }

  /** What selling it would do, saving nothing; the body is the sale's. */
  previewForTrainee(
    traineeId: string,
    payload: CreateSubscriptionPayload,
  ): Observable<SubscriptionSalePreview> {
    return this.http.post<SubscriptionSalePreview>(
      `${this.baseUrl}/${traineeId}/subscriptions/preview`,
      payload,
    );
  }

  delete(subscriptionId: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(
      `${this.subscriptionsUrl}/${subscriptionId}`,
    );
  }
}
