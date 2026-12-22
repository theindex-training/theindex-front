import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  AccountCorrection,
  ProfileType,
} from '../../services/accounts.service';
import { NamedOption } from '../../services/registration.service';
import { ActivityLine, activityLines } from './account-correction';
import { LinkDifferences } from './accounts';
import {
  ProfileFieldsComponent,
  ProfileForm,
} from './profile-fields.component';

/**
 * What correcting a connection does, inside the form that does it: the details the wrong profile
 * gets back (a form, unless connecting the account created the profile), then what happens to what
 * the person did on it and to their sign-in.
 */
@Component({
  selector: 'app-correction-effects',
  standalone: true,
  imports: [TranslocoPipe, ProfileFieldsComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './correction-effects.component.html',
  // Sections of the parent's .panel, spaced by it.
  host: { style: 'display: contents' },
})
export class CorrectionEffectsComponent {
  @Input({ required: true }) correction!: AccountCorrection;
  @Input({ required: true }) form!: ProfileForm;
  /** The type of the profile the account moves to; null when it is disconnected. */
  @Input({ required: true }) to: ProfileType | null = null;
  /** The name the account's person registered with; null when an admin created the account. */
  @Input({ required: true }) person: string | null = null;
  @Input() differences: LinkDifferences = {};
  @Input() gyms: NamedOption[] = [];
  @Input() gymSubscriptions: NamedOption[] = [];

  get activity(): ActivityLine[] {
    return activityLines(this.correction.activity, this.to);
  }
}
