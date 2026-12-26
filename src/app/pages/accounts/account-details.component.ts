import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { AccountReactivateComponent } from '../../components/account-reactivate/account-reactivate.component';
import { ConfirmService } from '../../components/confirm-dialog/confirm.service';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import {
  SegmentedControlComponent,
  SegmentedOption,
} from '../../components/segmented-control/segmented-control.component';
import { StatusDotComponent } from '../../components/status-dot/status-dot.component';
import { EnumLabelPipe } from '../../i18n/enum-label.pipe';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { apiErrorMessage, i18nMessage, UiMessage } from '../../i18n/ui-message';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import {
  AccountCorrection,
  AccountsService,
  AccountView,
  ProfileType,
} from '../../services/accounts.service';
import {
  NamedOption,
  RegistrationService,
} from '../../services/registration.service';
import { TraineesService } from '../../services/trainees.service';
import { TrainersService } from '../../services/trainers.service';
import {
  SOCIAL_NETWORKS,
  SocialNetwork,
  socialProfileUrl,
} from '../../utils/contact.util';
import { displayValue } from '../../utils/display.util';
import { previousDifferences, previousFormValues } from './account-correction';
import {
  accountName,
  detailsPayload,
  LinkableProfile,
  LinkDifferences,
  linkFormValues,
  linkPayload,
  looksLike,
  profileDifferences,
  suggestProfiles,
} from './accounts';
import { CorrectionEffectsComponent } from './correction-effects.component';
import {
  fillProfileForm,
  profileForm,
  profileFormValues,
  ProfileFieldsComponent,
} from './profile-fields.component';

type ProfileMode = 'new' | 'existing';
type Correcting = 'change' | 'disconnect';

/**
 * One account (ADMIN): what the person registered and, while it isn't connected, connecting it to
 * a trainee or trainer profile (a new one or an existing one) with the values the admin decides,
 * or deleting it for good. A wrong connection is corrected here too: the account is connected to
 * another profile in one step, or disconnected, and the wrong profile gets its details back.
 */
@Component({
  selector: 'app-account-details',
  standalone: true,
  imports: [
    AccountReactivateComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslocoPipe,
    UiMessagePipe,
    EnumLabelPipe,
    CorrectionEffectsComponent,
    PageHeaderComponent,
    ProfileFieldsComponent,
    SegmentedControlComponent,
    StatusDotComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './account-details.component.html',
})
export class AccountDetailsComponent implements OnInit {
  private readonly confirmService = inject(ConfirmService);
  readonly typeOptions: SegmentedOption<ProfileType>[] = [
    { value: 'trainee', label: 'accountsAdmin.connect.trainee' },
    { value: 'trainer', label: 'accountsAdmin.connect.trainer' },
  ];
  // Most people already have a profile when they register, so connecting to one comes first.
  readonly modeOptions: SegmentedOption<ProfileMode>[] = [
    { value: 'existing', label: 'accountsAdmin.connect.existingProfile' },
    { value: 'new', label: 'accountsAdmin.connect.newProfile' },
  ];
  readonly networks = SOCIAL_NETWORKS;

  readonly form = new FormGroup({
    profileId: new FormControl('', { nonNullable: true }),
    details: profileForm(),
  });
  /** The details the wrong profile gets back, while its connection is corrected. */
  readonly previousForm = profileForm();

  account: AccountView | null = null;
  loading = true;
  loadError: UiMessage | null = null;

  profileType: ProfileType = 'trainee';
  mode: ProfileMode = 'existing';
  /** Where the picked profile stores something other than what the person registered. */
  differences: LinkDifferences = {};
  /** Active profiles of the chosen type without an account, once loaded. */
  candidates: LinkableProfile[] | null = null;
  candidatesError: UiMessage | null = null;
  suggested: LinkableProfile[] = [];
  others: LinkableProfile[] = [];

  gyms: NamedOption[] = [];
  gymSubscriptions: NamedOption[] = [];

  /** Which correction of the connection is open; its data once loaded. */
  correcting: Correcting | null = null;
  correction: AccountCorrection | null = null;
  correctionError: UiMessage | null = null;
  previousDifferences: LinkDifferences = {};

  connecting = false;
  deleting = false;
  errorMessage: UiMessage | null = null;
  successMessage: UiMessage | null = null;

  private readonly candidateCache = new Map<ProfileType, LinkableProfile[]>();
  private readonly i18n = inject(LanguageService);
  readonly format = inject(LocaleFormatService);

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly accountsService: AccountsService,
    private readonly registration: RegistrationService,
    private readonly trainees: TraineesService,
    private readonly trainers: TrainersService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.loading = false;
      this.loadError = i18nMessage('common.missingId');
      return;
    }

    this.registration.options().subscribe({
      next: (options) => {
        this.gyms = options.gyms;
        this.gymSubscriptions = options.gymSubscriptions;
        this.changeDetector.detectChanges();
      },
      error: () => undefined,
    });

    this.accountsService.details(id).subscribe({
      next: (account) => {
        this.account = account;
        this.loading = false;
        this.fillForm();
        if (this.canConnect) {
          this.loadCandidates();
        }
        this.changeDetector.detectChanges();
      },
      error: (error: unknown) => {
        this.loading = false;
        this.loadError = apiErrorMessage(
          error,
          'accountsAdmin.details.loadError',
        );
        this.changeDetector.detectChanges();
      },
    });
  }

  get canConnect(): boolean {
    return (
      !!this.account && !this.account.profile && this.account.role !== 'ADMIN'
    );
  }

  /** The connect form: for an account that waits, and for changing a wrong profile. */
  get showConnect(): boolean {
    return (
      this.canConnect || (this.correcting === 'change' && !!this.correction)
    );
  }

  /** Only a trainee's or trainer's connection can be corrected. */
  get canCorrect(): boolean {
    return !!this.account?.profile && this.account.role !== 'ADMIN';
  }

  get title(): string {
    return this.account ? accountName(this.account) : '';
  }

  /** Deactivated because the profile was deleted: restoring the profile brings it back. */
  get blockedWithProfile(): boolean {
    return (
      this.account?.status === 'DISABLED' &&
      this.account.profile?.isActive === false
    );
  }

  get profileLink(): string[] {
    const profile = this.account?.profile;
    return profile
      ? [profile.type === 'trainee' ? '/trainees' : '/trainers', profile.id]
      : [];
  }

  value(text: string | null | undefined): string {
    return displayValue(text);
  }

  socialUrl(network: SocialNetwork, value: string | null): string | null {
    return socialProfileUrl(network, value);
  }

  get profileIdInvalid(): boolean {
    const control = this.form.controls.profileId;
    return control.touched && control.invalid;
  }

  candidateLabel(profile: LinkableProfile): string {
    return profile.nickname
      ? `${profile.name} ${this.i18n.t('common.quoted', { text: profile.nickname })}`
      : profile.name;
  }

  setType(type: ProfileType): void {
    this.profileType = type;
    this.form.controls.profileId.setValue('');
    this.prepareMode();
  }

  setMode(mode: ProfileMode): void {
    this.mode = mode;
    this.form.controls.profileId.setValue('');
    this.prepareMode();
  }

  /**
   * Whether the fields and Connect show: always for a new profile; for an existing one only once
   * it is picked, so the admin chooses who it is before reading values and differences.
   */
  get showFields(): boolean {
    return this.mode === 'new' || !!this.form.controls.profileId.value;
  }

  /** How many fields the picked profile stores differently from what the person registered. */
  get differenceCount(): number {
    return Object.keys(this.differences).length;
  }

  /** A profile was picked: the form starts from its values (and the registration's). */
  pickProfile(): void {
    this.fillForm();
  }

  async connect(): Promise<void> {
    this.errorMessage = null;
    this.successMessage = null;
    const profileId = this.form.controls.profileId.value;
    if (this.mode === 'existing' && !profileId) {
      this.form.controls.profileId.setErrors({ required: true });
    }
    const previousOk = this.previousValid();
    if (
      !previousOk ||
      this.form.invalid ||
      (this.mode === 'existing' && !profileId)
    ) {
      this.form.markAllAsTouched();
      return;
    }
    if (!(await this.confirmPerson(profileId)) || this.connecting) {
      return;
    }

    const payload = linkPayload(
      this.profileType,
      this.mode === 'existing' ? profileId : null,
      profileFormValues(this.form.controls.details),
    );
    const { id } = this.account!;
    if (this.correction) {
      this.save(
        this.accountsService.relink(id, {
          ...payload,
          ...this.previousPayload(this.correction),
        }),
        (account) =>
          i18nMessage('accountsAdmin.correct.changed', {
            name: account.profile?.name ?? '',
          }),
        'accountsAdmin.correct.changeError',
      );
    } else {
      this.save(
        this.accountsService.link(id, payload),
        (account) =>
          i18nMessage('accountsAdmin.connect.success', {
            name: account.profile?.name ?? '',
          }),
        'accountsAdmin.connect.error',
      );
    }
  }

  /** Opens "Change profile" or "Disconnect": both start from what the profile stored before. */
  startCorrection(kind: Correcting): void {
    this.correcting = kind;
    this.correction = null;
    this.correctionError = null;
    this.errorMessage = null;
    this.successMessage = null;
    this.accountsService.correction(this.account!.id).subscribe({
      next: (correction) => {
        this.correction = correction;
        const values = previousFormValues(
          correction,
          this.account!.registration,
        );
        fillProfileForm(this.previousForm, values);
        this.previousDifferences = previousDifferences(correction, values);
        if (kind === 'change') {
          this.resetConnect();
        }
        this.changeDetector.detectChanges();
      },
      error: (error: unknown) => {
        this.correcting = null;
        this.correctionError = apiErrorMessage(
          error,
          'accountsAdmin.correct.loadError',
        );
        this.changeDetector.detectChanges();
      },
    });
  }

  cancelCorrection(): void {
    this.correcting = null;
    this.correction = null;
    this.errorMessage = null;
  }

  disconnect(): void {
    this.errorMessage = null;
    if (!this.correction || !this.previousValid()) {
      return;
    }
    const name = this.correction.before?.name ?? this.account!.profile!.name;
    this.save(
      this.accountsService.unlink(
        this.account!.id,
        this.previousPayload(this.correction),
      ),
      () => i18nMessage('accountsAdmin.correct.disconnected', { name }),
      'accountsAdmin.correct.disconnectError',
    );
  }

  accountActivated(): void {
    this.account = { ...this.account!, status: 'ACTIVE' };
    this.changeDetector.detectChanges();
  }

  async deletePermanently(): Promise<void> {
    if (!this.account) {
      return;
    }
    const confirmed = await this.confirmService.ask({
      title: this.i18n.t('accountsAdmin.delete.title'),
      message: this.i18n.t('accountsAdmin.delete.confirm', {
        email: this.account.email ?? '',
      }),
      confirm: this.i18n.t('accountsAdmin.delete.submit'),
    });
    if (!confirmed || !this.account) {
      return;
    }
    this.errorMessage = null;
    this.deleting = true;
    this.changeDetector.detectChanges();
    this.accountsService.deletePermanently(this.account.id).subscribe({
      next: () => {
        this.deleting = false;
        void this.router.navigate(['/accounts']);
      },
      error: (error: unknown) => {
        this.deleting = false;
        this.errorMessage = apiErrorMessage(
          error,
          'accountsAdmin.delete.error',
        );
        this.changeDetector.detectChanges();
      },
    });
  }

  private save(
    request: Observable<AccountView>,
    success: (account: AccountView) => UiMessage,
    fallback: string,
  ): void {
    this.connecting = true;
    this.changeDetector.detectChanges();
    request.subscribe({
      next: (account) => {
        this.connecting = false;
        this.account = account;
        const disconnected = this.correcting === 'disconnect';
        this.correcting = null;
        this.correction = null;
        this.candidateCache.clear();
        this.successMessage = success(account);
        if (disconnected) {
          this.resetConnect();
        }
        this.changeDetector.detectChanges();
      },
      error: (error: unknown) => {
        this.connecting = false;
        this.errorMessage = apiErrorMessage(error, fallback);
        this.changeDetector.detectChanges();
      },
    });
  }

  /**
   * Connecting to someone whose name and phone both differ from what the person registered is
   * most likely a wrong pick, so it is asked about; false when the admin says no.
   */
  private async confirmPerson(profileId: string): Promise<boolean> {
    const registration = this.account?.registration;
    const profile =
      this.mode === 'existing'
        ? this.candidates?.find((c) => c.id === profileId)
        : undefined;
    if (!registration || !profile || looksLike(registration, profile)) {
      return true;
    }
    return this.confirmService.ask({
      title: this.i18n.t('accountsAdmin.connect.confirmDifferentTitle'),
      message: this.i18n.t('accountsAdmin.connect.confirmDifferent', {
        person: registration.name,
        personPhone: registration.phone,
        profile: profile.name,
        profilePhone: profile.phone
          ? profile.phone
          : this.i18n.t('common.dash'),
      }),
      confirm: this.i18n.t(
        this.correction
          ? 'accountsAdmin.correct.change'
          : 'accountsAdmin.connect.submit',
      ),
      tone: 'primary',
    });
  }

  /** Whether the wrong profile's details can be sent (there are none for one just created). */
  private previousValid(): boolean {
    if (!this.correction || this.correction.createdByLink) {
      return true;
    }
    this.previousForm.markAllAsTouched();
    return this.previousForm.valid;
  }

  private previousPayload(correction: AccountCorrection) {
    return {
      currentProfileId: correction.profileId,
      ...(correction.createdByLink
        ? {}
        : {
            previous: detailsPayload(
              correction.profileType,
              profileFormValues(this.previousForm),
            ),
          }),
    };
  }

  /** The connect form from the start: an existing trainee, none picked. */
  private resetConnect(): void {
    this.mode = 'existing';
    this.setType('trainee');
  }

  private prepareMode(): void {
    this.fillForm();
    if (this.mode === 'existing') {
      this.loadCandidates();
    }
  }

  private fillForm(): void {
    if (!this.account) {
      return;
    }
    const profileId = this.form.controls.profileId.value;
    const profile =
      this.mode === 'existing' && profileId
        ? (this.candidates?.find((c) => c.id === profileId) ?? null)
        : null;
    const values = linkFormValues(
      this.account.registration,
      this.profileType,
      profile,
    );
    this.differences = profileDifferences(
      this.account.registration,
      this.profileType,
      profile,
    );
    fillProfileForm(this.form.controls.details, values);
  }

  private loadCandidates(): void {
    const type = this.profileType;
    const cached = this.candidateCache.get(type);
    if (cached) {
      this.setCandidates(cached);
      return;
    }
    this.candidates = null;
    this.candidatesError = null;
    const request: Observable<
      (LinkableProfile & { isActive: boolean; accountId: string | null })[]
    > =
      type === 'trainee' ? this.trainees.list(true) : this.trainers.list(true);
    request.subscribe({
      next: (profiles) => {
        const free = profiles.filter(
          (p) =>
            p.isActive && !p.accountId && p.id !== this.account?.profile?.id,
        );
        this.candidateCache.set(type, free);
        if (this.profileType === type) {
          this.setCandidates(free);
        }
        this.changeDetector.detectChanges();
      },
      error: (error: unknown) => {
        this.candidates = [];
        this.candidatesError = apiErrorMessage(
          error,
          'accountsAdmin.connect.profilesError',
        );
        this.changeDetector.detectChanges();
      },
    });
  }

  private setCandidates(profiles: LinkableProfile[]): void {
    this.candidates = profiles;
    const { suggested, others } = suggestProfiles(
      this.account?.registration ?? null,
      profiles,
    );
    this.suggested = suggested;
    this.others = others;
  }
}
