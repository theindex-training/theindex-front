import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Observable } from 'rxjs';
import { PageHeaderComponent } from '../../../components/page-header/page-header.component';
import {
  UiMessage,
  apiErrorMessage,
  i18nMessage,
} from '../../../i18n/ui-message';
import { UiMessagePipe } from '../../../i18n/ui-message.pipe';
import { AdminYear, BadgesService } from '../../../services/badges.service';
import { BADGE_NAME_MAX } from './badge-admin';
import { BadgeImageFieldComponent } from './badge-image-field.component';

/**
 * A year's Grand Slam (`/badges/catalogue/years/:id`, ADMIN): its artwork, its name (English, as
 * the artwork names it) and whether it runs. It is won with every active month of its year.
 */
@Component({
  selector: 'app-year-edit',
  standalone: true,
  imports: [
    TranslocoPipe,
    UiMessagePipe,
    PageHeaderComponent,
    BadgeImageFieldComponent,
  ],
  templateUrl: './year-edit.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class YearEditComponent implements OnInit {
  private readonly badges = inject(BadgesService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly nameMax = BADGE_NAME_MAX;

  year: AdminYear | null = null;
  loading = true;
  loadError: UiMessage | null = null;
  errorMessage: UiMessage | null = null;
  saving = false;
  imageBusy = false;
  submitted = false;

  name = '';
  isActive = true;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    this.badges.catalogue().subscribe({
      next: (catalogue) => {
        const found = catalogue.years.find((y) => y.id === id) ?? null;
        if (found) {
          this.year = found;
          this.name = found.name;
          this.isActive = found.isActive;
        } else {
          this.loadError = i18nMessage('badges.admin.notFound');
        }
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.loadError = apiErrorMessage(error, 'badges.admin.loadError');
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  /** The name, trimmed, is required and up to the API's limit. */
  get nameInvalid(): boolean {
    const name = this.name.trim();
    return !name || name.length > BADGE_NAME_MAX;
  }

  save(): void {
    if (!this.year || this.saving) return;
    this.submitted = true;
    if (this.nameInvalid) {
      this.cdr.detectChanges();
      return;
    }
    this.saving = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    this.badges
      .updateYear(this.year.id, {
        name: this.name.trim(),
        isActive: this.isActive,
      })
      .subscribe({
        next: () => {
          this.saving = false;
          void this.router.navigate(['/badges/catalogue'], {
            queryParams: { tab: 'months' },
          });
        },
        error: (error: unknown) => {
          this.errorMessage = apiErrorMessage(error, 'badges.admin.saveError');
          this.saving = false;
          this.cdr.detectChanges();
        },
      });
  }

  upload(file: File): void {
    this.image(this.badges.setImage<AdminYear>(this.year!.id, null, file));
  }

  removeImage(): void {
    this.image(this.badges.removeImage<AdminYear>(this.year!.id, null));
  }

  private image(request: Observable<AdminYear>): void {
    this.imageBusy = true;
    this.errorMessage = null;
    this.cdr.detectChanges();
    request.subscribe({
      next: (y) => {
        this.year = { ...this.year!, imageUrl: y.imageUrl };
        this.imageBusy = false;
        this.cdr.detectChanges();
      },
      error: (error: unknown) => {
        this.errorMessage = apiErrorMessage(error, 'badges.admin.imageError');
        this.imageBusy = false;
        this.cdr.detectChanges();
      },
    });
  }
}
