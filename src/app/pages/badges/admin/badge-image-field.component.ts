import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewChild,
  input,
  output,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BadgeArtComponent } from '../../../components/badge-art/badge-art.component';
import {
  AchievementMeasure,
  BadgeMaterial,
} from '../../../services/badges.service';
import { imageProblem } from './badge-admin';

/**
 * A badge's artwork on the admin's forms: the picture (or the drawn badge), Upload / Replace and
 * Remove. A picked file is checked here (PNG, WebP or JPEG, up to 15 MB) and handed to the page,
 * which uploads it.
 */
@Component({
  selector: 'app-badge-image-field',
  standalone: true,
  imports: [TranslocoPipe, BadgeArtComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="image-field">
      <app-badge-art
        [imageUrl]="imageUrl()"
        [material]="material()"
        [measure]="measure()"
        [level]="level()"
        [month]="month()"
        [year]="year()"
        [grandSlam]="grandSlam()"
        [special]="special()"
      />
      <div class="image-field__actions">
        <input
          #file
          class="visually-hidden"
          type="file"
          accept="image/png,image/webp,image/jpeg"
          tabindex="-1"
          [attr.aria-label]="label()"
          (change)="picked(file)"
        />
        <button
          class="btn btn--secondary"
          type="button"
          [disabled]="busy()"
          [attr.aria-label]="
            (imageUrl()
              ? 'badges.admin.image.replaceFor'
              : 'badges.admin.image.uploadFor'
            ) | transloco: { name: label() }
          "
          (click)="file.click()"
        >
          {{
            (imageUrl()
              ? 'badges.admin.image.replace'
              : 'badges.admin.image.upload'
            ) | transloco
          }}
        </button>
        @if (imageUrl()) {
          <button
            class="btn btn--ghost"
            type="button"
            [disabled]="busy()"
            [attr.aria-label]="
              'badges.admin.image.removeFor' | transloco: { name: label() }
            "
            (click)="remove.emit()"
          >
            {{ 'badges.admin.image.remove' | transloco }}
          </button>
        }
        @if (problem(); as p) {
          <span class="form-field__error" role="alert">{{
            'badges.admin.image.' + p | transloco
          }}</span>
        }
      </div>
    </div>
  `,
  styles: `
    .image-field {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }

    .image-field app-badge-art {
      --badge-size: 4rem;
    }

    .image-field__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }
  `,
})
export class BadgeImageFieldComponent {
  /** Names the badge or level in the buttons' accessible names. */
  readonly label = input.required<string>();
  readonly imageUrl = input<string | null>(null);
  readonly material = input<BadgeMaterial>('CHALK');
  readonly measure = input<AchievementMeasure | null>(null);
  readonly level = input<number | null>(null);
  readonly month = input<number | null>(null);
  readonly year = input<number | null>(null);
  /** A Grand Slam's year (drawn as its trophy). */
  readonly grandSlam = input<number | null>(null);
  /** A special badge (drawn with its star). */
  readonly special = input(false);
  readonly busy = input(false);

  readonly upload = output<File>();
  readonly remove = output<void>();

  readonly problem = signal<'type' | 'size' | null>(null);

  @ViewChild('file') fileInput?: ElementRef<HTMLInputElement>;

  picked(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const problem = imageProblem(file);
    this.problem.set(problem);
    if (!problem) this.upload.emit(file);
  }
}
