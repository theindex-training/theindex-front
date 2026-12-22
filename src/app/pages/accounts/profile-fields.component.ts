import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ContactFieldsComponent } from '../../components/contact-fields/contact-fields.component';
import {
  ContactForm,
  contactForm,
  contactValues,
  fillContactForm,
} from '../../components/contact-fields/contact-form';
import { FieldDifferenceComponent } from '../../components/field-difference/field-difference.component';
import { ProfileType } from '../../services/accounts.service';
import { NamedOption } from '../../services/registration.service';
import { trimmedLength } from '../../utils/form-validators.util';
import { LinkDifferences, LinkFormValues } from './accounts';

export type ProfileForm = FormGroup<{
  name: FormControl<string>;
  nickname: FormControl<string>;
  contact: ContactForm;
}>;

export function profileForm(): ProfileForm {
  return new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, trimmedLength(2, 100)],
    }),
    nickname: new FormControl('', {
      nonNullable: true,
      validators: [trimmedLength(1, 50)],
    }),
    contact: contactForm({ phoneRequired: false }),
  });
}

export function fillProfileForm(
  form: ProfileForm,
  values: LinkFormValues,
): void {
  form.controls.name.setValue(values.name);
  form.controls.nickname.setValue(values.nickname);
  fillContactForm(form.controls.contact, values.contact);
  form.markAsUntouched();
}

export function profileFormValues(form: ProfileForm): LinkFormValues {
  const { name, nickname } = form.getRawValue();
  return { name, nickname, contact: contactValues(form.controls.contact) };
}

/**
 * The details of a trainee's or trainer's profile the admin decides on an account's page (name,
 * nickname and the contact fields), as `.form-row`s for a `.form-grid`. `differences` are what the
 * profile stores where that differs from what the form starts from: each shows under its field.
 */
@Component({
  selector: 'app-profile-fields',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    ContactFieldsComponent,
    FieldDifferenceComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './profile-fields.component.html',
  // Rows of the parent's .form-grid.
  host: { style: 'display: contents' },
})
export class ProfileFieldsComponent {
  @Input({ required: true }) form!: ProfileForm;
  /** Prefix of the field ids, unique on the page. */
  @Input({ required: true }) idPrefix = '';
  @Input({ required: true }) profileType: ProfileType = 'trainee';
  @Input() gyms: NamedOption[] = [];
  @Input() gymSubscriptions: NamedOption[] = [];
  @Input() differences: LinkDifferences = {};

  invalid(name: 'name' | 'nickname'): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  /** The profile's name, while the name field holds something else; '' otherwise. */
  get nameDifference(): string {
    const name = this.differences.name;
    return name && name.trim() !== this.form.controls.name.value.trim()
      ? name
      : '';
  }

  useProfileName(): void {
    this.form.controls.name.setValue(this.differences.name ?? '');
    this.form.controls.name.markAsDirty();
  }
}
