import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  ViewChild,
  inject,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BadgeArtComponent } from '../../components/badge-art/badge-art.component';
import { EnumLabelPipe } from '../../i18n/enum-label.pipe';
import { LanguageService } from '../../i18n/language.service';
import { LocaleFormatService } from '../../i18n/locale-format.service';
import { MonthlyChallenge } from '../../services/badges.service';
import { ClaimItem, measureKey } from './badges-view';

/**
 * The reveal of claimed badges: a modal `<dialog>` that shows them one at a time, the badge
 * swinging in with a burst of confetti (none with reduced motion), what it is for and when it was
 * earned. Next goes on, Done (or Escape) closes it.
 */
@Component({
  selector: 'app-badge-reveal',
  standalone: true,
  imports: [TranslocoPipe, EnumLabelPipe, BadgeArtComponent],
  templateUrl: './badge-reveal.component.html',
  styleUrl: './badge-reveal.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class BadgeRevealComponent {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly language = inject(LanguageService);
  private readonly format = inject(LocaleFormatService);

  @ViewChild('dialog') dialog?: ElementRef<HTMLDialogElement>;

  items: ClaimItem[] = [];
  index = 0;
  /** Off for a moment between badges, so the stage is rendered anew and its animation runs again. */
  staged = true;

  readonly confetti = Array.from({ length: 14 }, (_, i) => i);

  get item(): ClaimItem | null {
    return this.items[this.index] ?? null;
  }

  get last(): boolean {
    return this.index >= this.items.length - 1;
  }

  open(items: ClaimItem[]): void {
    if (!items.length) return;
    this.items = items;
    this.index = 0;
    this.restage();
    const dialog = this.dialog?.nativeElement;
    if (dialog && !dialog.open) dialog.showModal();
  }

  next(): void {
    if (this.last) {
      this.close();
      return;
    }
    this.index += 1;
    this.restage();
  }

  private restage(): void {
    this.staged = false;
    this.cdr.detectChanges();
    this.staged = true;
    this.cdr.detectChanges();
  }

  close(): void {
    this.dialog?.nativeElement.close();
  }

  onClosed(): void {
    this.items = [];
    this.index = 0;
    this.cdr.detectChanges();
  }

  title(item: ClaimItem): string {
    if (item.kind === 'month') {
      return this.format.monthYear(
        `${item.challenge.year}-${String(item.challenge.month).padStart(2, '0')}-01T12:00:00`,
      );
    }
    if (item.kind === 'year') return item.grandSlam.name;
    return item.achievement.name;
  }

  /** What it was earned for: "50 trainings", "7 trainings in the month". */
  detail(item: ClaimItem): string {
    if (item.kind === 'month') return this.goalDetail(item.challenge);
    if (item.kind === 'year') {
      return this.language.t('badges.grandSlam.revealDetail', {
        year: item.grandSlam.year,
      });
    }
    return this.language.t(`${measureKey(item.achievement.measure)}.count`, {
      count: item.level.threshold,
    });
  }

  /** The month's challenge as it was won: its target in the goal's words. */
  private goalDetail(c: MonthlyChallenge): string {
    if (c.goal === 'TRAININGS') {
      return this.language.t('badges.reveal.monthDetail', { count: c.target });
    }
    return this.language.t(`badges.goals.${c.goal}.won`, {
      count: c.target,
      percent: c.percent ?? 0,
      weekly: c.weeklyTrainings ?? 0,
      weeks: c.weeks ?? 0,
    });
  }

  earnedOn(item: ClaimItem): string {
    return this.language.t('badges.reveal.earnedOn', {
      date: this.format.date(item.earnedAt),
    });
  }
}
