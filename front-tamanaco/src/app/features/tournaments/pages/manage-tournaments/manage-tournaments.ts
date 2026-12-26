import { DatePipe, CurrencyPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../auth/services/auth.service';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import type {
  CategoryOption,
  TournamentItem,
  TournamentModality,
  TournamentStatus,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import { MODALITY_LABELS, TOURNAMENT_STATUS_LABELS } from '../../utils/tournament-labels.util';

@Component({
  selector: 'manage-tournaments',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, FinanceModal],
  templateUrl: './manage-tournaments.html',
  styleUrl: './manage-tournaments.css',
})
export class ManageTournaments implements OnInit {
  private readonly tournamentsService = inject(TournamentsService);
  readonly authService = inject(AuthService);

  readonly tournaments = signal<TournamentItem[]>([]);
  readonly categories = signal<CategoryOption[]>([]);
  readonly search = signal<string>('');
  readonly statusFilter = signal<string>('');
  readonly modalityFilter = signal<string>('');
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly modalOpen = signal<boolean>(false);
  readonly editingTourKey = signal<number | null>(null);
  readonly isSubmitting = signal<boolean>(false);
  readonly modalError = signal<string | null>(null);

  readonly formName = signal<string>('');
  readonly formDesc = signal<string>('');
  readonly formModality = signal<TournamentModality>('SINGLES');
  readonly formStatus = signal<TournamentStatus>('DRAFT');
  readonly formFee = signal<number>(0);
  readonly formCategoryKey = signal<number | null>(null);
  readonly formStart = signal<string>('');
  readonly formEnd = signal<string>('');

  readonly statusLabels = TOURNAMENT_STATUS_LABELS;
  readonly modalityLabels = MODALITY_LABELS;

  readonly filteredTournaments = computed(() => {
    const q = this.search().trim().toLowerCase();
    const st = this.statusFilter();
    const mod = this.modalityFilter();
    return this.tournaments().filter((t) => {
      if (st && t.status !== st) return false;
      if (mod && t.modality !== mod) return false;
      if (
        q &&
        !t.tourName.toLowerCase().includes(q) &&
        !(t.tourDescription ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  });

  ngOnInit(): void {
    this.loadTournaments();
    this.tournamentsService.getCategories().subscribe({
      next: (cats) => this.categories.set(cats ?? []),
      error: () => {},
    });
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  loadTournaments(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.tournamentsService.findAll().subscribe({
      next: (items) => {
        this.tournaments.set(items);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudieron cargar los torneos registrados.',
        );
      },
    });
  }

  openCreateModal(): void {
    this.editingTourKey.set(null);
    this.formName.set('');
    this.formDesc.set('');
    this.formModality.set('SINGLES');
    this.formStatus.set('DRAFT');
    this.formFee.set(0);
    this.formCategoryKey.set(this.categories()[0]?.catKey ?? null);
    this.formStart.set('');
    this.formEnd.set('');
    this.modalError.set(null);
    this.modalOpen.set(true);
  }

  openEditModal(tour: TournamentItem): void {
    this.editingTourKey.set(tour.tourKey);
    this.formName.set(tour.tourName);
    this.formDesc.set(tour.tourDescription ?? '');
    this.formModality.set(tour.modality ?? 'SINGLES');
    this.formStatus.set(tour.status ?? 'DRAFT');
    this.formFee.set(Number(tour.defaultFee ?? 0));
    this.formCategoryKey.set(tour.tennisCategory_catKey ?? tour.tennisCategory?.catKey ?? null);
    this.formStart.set(tour.startDate ? tour.startDate.slice(0, 10) : '');
    this.formEnd.set(tour.endDate ? tour.endDate.slice(0, 10) : '');
    this.modalError.set(null);
    this.modalOpen.set(true);
  }

  saveTournament(): void {
    if (!this.formName().trim() || !this.formCategoryKey()) {
      this.modalError.set('Nombre y categoría son obligatorios.');
      return;
    }
    this.isSubmitting.set(true);
    this.modalError.set(null);

    const payload = {
      tourName: this.formName().trim(),
      tourDescription: this.formDesc().trim() || null,
      modality: this.formModality(),
      status: this.formStatus(),
      defaultFee: Number(this.formFee() || 0),
      categoryKey: this.formCategoryKey()!,
      startDate: this.formStart() || null,
      endDate: this.formEnd() || null,
    };

    const editingId = this.editingTourKey();
    const req$ = editingId
      ? this.tournamentsService.update(editingId, payload)
      : this.tournamentsService.create(payload);

    req$.subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.modalOpen.set(false);
        this.loadTournaments();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.modalError.set(err?.error?.message || 'No se pudo guardar el torneo.');
      },
    });
  }
}
