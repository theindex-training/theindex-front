import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LanguageSwitchComponent } from '../../components/language-switch/language-switch.component';
import { inAppNameKey } from '../../install/install-guide';
import { InstallService } from '../../install/install.service';
import { rememberSource } from '../../install/registration-source';
import { AuthService } from '../../services/auth.service';
import { PRIVACY_POLICY_PATH } from '../../utils/privacy-policy';

/**
 * `/get`: where the gyms' QR posters and the promotion lead (public, outside the shell, signed in
 * or not). It says what the app is, then the two steps: an account (Register or Sign in) and the
 * home screen (`InstallService`). Inside Instagram's or Facebook's browser it first says to open
 * the page in the phone's browser. `?from=` (e.g. `lozenets-reception`) is remembered on the
 * device and sent with the registration as its source.
 */
@Component({
  selector: 'app-get',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, LanguageSwitchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './get.component.html',
  styleUrls: ['../login/login.component.scss', './get.component.scss'],
})
export class GetComponent {
  readonly install = inject(InstallService);
  readonly signedIn = inject(AuthService).isAuthenticated();
  readonly privacyPath = PRIVACY_POLICY_PATH;
  readonly inAppName = inAppNameKey(this.install.platform.inApp);

  constructor() {
    const from = inject(ActivatedRoute).snapshot.queryParamMap.get('from');
    try {
      rememberSource(localStorage, from, new Date());
    } catch {
      // No storage: the registration has no source.
    }
  }
}
