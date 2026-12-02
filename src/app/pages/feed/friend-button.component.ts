import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  Output,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { FriendRelation } from '../../services/feed.service';

/** What a friend button asks its page to do. */
export type FriendAction =
  'request' | 'withdraw' | 'accept' | 'decline' | 'unfriend';

/**
 * The friendship actions for one member, by how the viewer stands with them: Add friend;
 * Request sent with Withdraw; Accept and Decline; or Friends with Unfriend. Presentational: the
 * page sends the request (and confirms an unfriend).
 */
@Component({
  selector: 'app-friend-button',
  standalone: true,
  imports: [TranslocoPipe],
  template: `
    <div class="friend-button">
      @switch (relation) {
        @case ('NONE') {
          <button
            class="btn btn--primary"
            type="button"
            [disabled]="busy"
            [attr.aria-label]="'feed.friends.addLabel' | transloco: { name }"
            (click)="action.emit('request')"
          >
            {{ 'feed.friends.add' | transloco }}
          </button>
        }
        @case ('REQUEST_SENT') {
          <span class="friend-button__state">{{
            'feed.friends.sent' | transloco
          }}</span>
          <button
            class="btn btn--ghost"
            type="button"
            [disabled]="busy"
            [attr.aria-label]="
              'feed.friends.withdrawLabel' | transloco: { name }
            "
            (click)="action.emit('withdraw')"
          >
            {{ 'feed.friends.withdraw' | transloco }}
          </button>
        }
        @case ('REQUEST_RECEIVED') {
          <button
            class="btn btn--ghost"
            type="button"
            [disabled]="busy"
            [attr.aria-label]="
              'feed.friends.declineLabel' | transloco: { name }
            "
            (click)="action.emit('decline')"
          >
            {{ 'feed.friends.decline' | transloco }}
          </button>
          <button
            class="btn btn--primary"
            type="button"
            [disabled]="busy"
            [attr.aria-label]="'feed.friends.acceptLabel' | transloco: { name }"
            (click)="action.emit('accept')"
          >
            {{ 'feed.friends.accept' | transloco }}
          </button>
        }
        @case ('FRIENDS') {
          <span class="friend-button__state friend-button__state--friends">{{
            'feed.friends.friends' | transloco
          }}</span>
          @if (canUnfriend) {
            <button
              class="btn btn--ghost"
              type="button"
              [disabled]="busy"
              [attr.aria-label]="
                'feed.friends.unfriendLabel' | transloco: { name }
              "
              (click)="action.emit('unfriend')"
            >
              {{ 'feed.friends.unfriend' | transloco }}
            </button>
          }
        }
      }
    </div>
  `,
  styles: `
    .friend-button {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }

    .friend-button__state {
      color: var(--muted);
      font-size: var(--text-sm);
    }

    .friend-button__state--friends {
      color: var(--success);
      font-weight: 600;
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FriendButtonComponent {
  @Input({ required: true }) relation!: FriendRelation;
  /** The member's name, for the buttons' accessible names. */
  @Input({ required: true }) name = '';
  @Input() busy = false;
  /** Offer Unfriend next to "Friends" (the Friends list does; elsewhere it is quieter). */
  @Input() canUnfriend = true;
  @Output() readonly action = new EventEmitter<FriendAction>();
}
