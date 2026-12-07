import {
  ChangeDetectionStrategy,
  Component,
  Input,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { IconComponent } from '../components/icon/icon.component';
import { InstallService } from './install.service';

/**
 * The invitation to put The Index on the home screen: a card at the top of both dashboards and a
 * banner on the sign-in page, on phones only, while the app isn't installed and the invitation
 * hasn't been dismissed lately (`InstallService.invite`). "Install the app" opens the browser's
 * dialog where there is one, "Show me how" the guide; "Not now" hides it for a while.
 */
@Component({
  selector: 'app-install-invite',
  standalone: true,
  imports: [TranslocoPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './install-invite.component.html',
  styleUrl: './install-invite.component.scss',
})
export class InstallInviteComponent {
  readonly install = inject(InstallService);

  /** `card`: a dashboard section. `banner`: compact, on the sign-in card. */
  @Input() variant: 'card' | 'banner' = 'card';
}
