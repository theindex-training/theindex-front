import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { PageHeaderComponent } from '../../components/page-header/page-header.component';
import { SearchFieldComponent } from '../../components/search-field/search-field.component';
import { SkeletonListComponent } from '../../components/skeleton-list/skeleton-list.component';
import { EmptyStateComponent } from '../../components/empty-state/empty-state.component';
import { ListRowComponent } from '../../components/list-row/list-row.component';
import { IconComponent } from '../../components/icon/icon.component';
import { AvatarComponent } from '../../components/avatar/avatar.component';
import {
  TrainerProfile,
  TrainersService,
} from '../../services/trainers.service';
import { TranslocoPipe } from '@jsverse/transloco';
import { UiMessagePipe } from '../../i18n/ui-message.pipe';
import { apiErrorMessage, UiMessage } from '../../i18n/ui-message';
import { LanguageService } from '../../i18n/language.service';

@Component({
  selector: 'app-trainers',
  standalone: true,
  imports: [
    UiMessagePipe,
    TranslocoPipe,
    RouterLink,
    PageHeaderComponent,
    SearchFieldComponent,
    SkeletonListComponent,
    EmptyStateComponent,
    ListRowComponent,
    IconComponent,
    AvatarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './trainers.component.html',
})
export class TrainersComponent implements OnInit {
  private readonly i18n = inject(LanguageService);
  trainers: TrainerProfile[] = [];
  filteredTrainers: TrainerProfile[] = [];
  /** Only admins delete and restore people, so only they see who is deleted. */
  readonly canShowDeleted = inject(AuthService).getUserRole() === 'ADMIN';
  /** The deleted trainers instead of the others (`?deleted=1`, so Back returns to them). */
  showDeleted = false;
  searchTerm = '';
  loading = true;
  errorMessage: UiMessage | null = null;

  constructor(
    private readonly trainersService: TrainersService,
    private readonly changeDetector: ChangeDetectorRef,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {}

  private request?: Subscription;

  ngOnInit(): void {
    this.showDeleted =
      this.canShowDeleted &&
      this.route.snapshot.queryParamMap.get('deleted') === '1';
    this.loadTrainers();
  }

  toggleDeleted(): void {
    this.showDeleted = !this.showDeleted;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { deleted: this.showDeleted ? 1 : null },
      replaceUrl: true,
    });
    this.loadTrainers();
  }

  loadTrainers(): void {
    this.loading = true;
    this.errorMessage = null;

    this.request?.unsubscribe();
    this.request = this.trainersService.list(!this.showDeleted).subscribe({
      next: (trainers) => {
        this.trainers = trainers;
        this.applySearch();
        this.loading = false;
        this.changeDetector.detectChanges();
      },
      error: (error) => {
        this.errorMessage = apiErrorMessage(
          error,
          'trainers.list.loadErrorMessage',
        );
        this.loading = false;
        this.changeDetector.detectChanges();
      },
    });
  }

  applySearch(): void {
    const query = this.searchTerm.trim().toLowerCase();

    if (!query) {
      this.filteredTrainers = [...this.trainers];
      return;
    }

    this.filteredTrainers = this.trainers.filter((trainer) => {
      const name = trainer.name.toLowerCase();
      const nickname = (trainer.nickname || '').toLowerCase();
      return name.includes(query) || nickname.includes(query);
    });
  }

  /** Nickname in the language's quotes (“Gosho” / „Гошо“) for the title suffix. */
  quotedNickname(value: string | null): string {
    return value ? this.i18n.t('common.quoted', { text: value }) : '';
  }

  nicknameLabel(trainer: TrainerProfile): string {
    const nickname = trainer.nickname?.trim();
    return nickname
      ? this.i18n.t('common.quoted', { text: nickname })
      : this.i18n.t('common.noNickname');
  }

  hasLinkedAccount(trainer: TrainerProfile): boolean {
    return Boolean(trainer.accountId);
  }
}
