import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  HostListener,
  Input,
  OnDestroy,
  ViewChild,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../services/auth.service';
import { MyProfileService } from '../../services/my-profile.service';
import { AvatarComponent } from '../avatar/avatar.component';
import { UserBlockComponent } from '../user-block/user-block.component';

let nextId = 0;

/**
 * The signed-in person's avatar next to the notifications bell (the phone's top bar and the
 * sidebar's brand row), opening their account actions: the user block with My profile, My
 * details, Change password and Log out. A disclosure, like `app-action-menu`: opening focuses the
 * first action; Escape, a click outside, focus leaving, scrolling or resizing closes it, and so
 * does choosing an action. The panel is fixed to the window, so the sidebar's scrolling doesn't
 * clip it.
 */
@Component({
  selector: 'app-account-menu',
  standalone: true,
  imports: [TranslocoPipe, AvatarComponent, UserBlockComponent],
  templateUrl: './account-menu.component.html',
  styleUrl: './account-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AccountMenuComponent implements OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly myProfile = inject(MyProfileService);

  /** `bar`: on the page's top bar (phones). `nav`: on the dark sidebar. */
  @Input() variant: 'nav' | 'bar' = 'bar';

  @ViewChild('trigger') private trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('panel') private panel?: ElementRef<HTMLElement>;

  readonly panelId = `account-menu-${++nextId}`;
  private readonly initials: string;
  open = false;
  /** Where the panel sits in the window, under the avatar. */
  position = { top: 0, left: 0 };

  constructor() {
    const email = inject(AuthService).getUserEmail() ?? '';
    this.initials =
      email
        .replace(/[^a-z0-9]/gi, '')
        .slice(0, 2)
        .toUpperCase() || 'U';
    this.myProfile.loadCurrent();
  }

  /** As in the user block: the profile's name, else the email's two letters. */
  get avatarName(): string {
    return this.myProfile.current()?.name ?? this.initials;
  }

  get photoUrl(): string | null {
    return this.myProfile.current()?.photo?.thumbnailUrl ?? null;
  }

  toggle(): void {
    if (this.open) {
      this.close(true);
      return;
    }
    this.open = true;
    this.cdr.detectChanges();
    this.place();
    window.addEventListener('scroll', this.moved, true);
    window.addEventListener('resize', this.moved);
    // Without scrolling: a scroll would close it again.
    this.panel?.nativeElement
      .querySelector<HTMLElement>('a, button')
      ?.focus({ preventScroll: true });
  }

  close(returnFocus = false): void {
    this.stopWatching();
    if (!this.open) return;
    this.open = false;
    this.cdr.detectChanges();
    if (returnFocus) this.trigger?.nativeElement.focus();
  }

  /** An action in the panel was chosen (a link or Log out): the menu has done its job. */
  @HostListener('click', ['$event'])
  chosen(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (
      target?.closest('.account-menu__panel a, .account-menu__panel button')
    ) {
      this.close();
    }
  }

  @HostListener('keydown.escape')
  escape(): void {
    this.close(true);
  }

  @HostListener('document:click', ['$event'])
  clickOutside(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  @HostListener('focusout', ['$event'])
  focusOut(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && !this.host.nativeElement.contains(next)) this.close();
  }

  ngOnDestroy(): void {
    this.stopWatching();
  }

  /** Any scroll (the page's or the sidebar's) or a resize moves the avatar away. */
  private readonly moved = (): void => this.close();

  private stopWatching(): void {
    window.removeEventListener('scroll', this.moved, true);
    window.removeEventListener('resize', this.moved);
  }

  /** Under the avatar, its right edge on the avatar's, kept inside the window. */
  private place(): void {
    const trigger = this.trigger?.nativeElement;
    const panel = this.panel?.nativeElement;
    if (!trigger || !panel) return;
    const box = trigger.getBoundingClientRect();
    const margin = 8;
    this.position = {
      top: box.bottom + 4,
      left: Math.max(margin, box.right - panel.offsetWidth),
    };
    this.cdr.detectChanges();
  }
}
