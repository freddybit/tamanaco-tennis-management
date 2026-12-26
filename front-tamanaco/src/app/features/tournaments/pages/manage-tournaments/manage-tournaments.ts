import { DatePipe, CurrencyPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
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
  imports: [CurrencyPipe, DatePipe, FormsModule, ReactiveFormsModule, RouterLink, FinanceModal],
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
  readonly categoryFilter = signal<string>('');
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly modalOpen = signal<boolean>(false);
  readonly editingTourKey = signal<number | null>(null);
  readonly editingHasParticipants = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly modalError = signal<string | null>(null);

  readonly form = new FormGroup({
    tourName: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    tourDescription: new FormControl<string>('', { nonNullable: true }),
    modality: new FormControl<TournamentModality>('SINGLES', { nonNullable: true }),
    status: new FormControl<TournamentStatus>('DRAFT', { nonNullable: true }),
    defaultFee: new FormControl<string>('0', {
      nonNullable: true,
      validators: [Validators.pattern(/^\d+(\.\d{1,2})?$/)],
    }),
    categoryKey: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    startDate: new FormControl<string>('', { nonNullable: true }),
    endDate: new FormControl<string>('', { nonNullable: true }),
  });

  readonly statusLabels = TOURNAMENT_STATUS_LABELS;
  readonly modalityLabels = MODALITY_LABELS;

  readonly filteredTournaments = computed(() => {
    const q = this.search().trim().toLowerCase();
    const st = this.statusFilter();
    const mod = this.modalityFilter();
    const cat = this.categoryFilter();
    return this.tournaments().filter((t) => {
      if (st && t.status !== st) return false;
      if (mod && t.modality !== mod) return false;
      if (cat && String(t.tennisCategory_catKey ?? t.tennisCategory?.catKey ?? '') !== cat) return false;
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
    this.editingHasParticipants.set(false);
    this.form.controls.modality.enable();
    this.form.reset({
      tourName: '',
      tourDescription: '',
      modality: 'SINGLES',
      status: 'DRAFT',
      defaultFee: '0',
      categoryKey: this.categories()[0]?.catKey ?? null,
      startDate: '',
      endDate: '',
    });
    this.modalError.set(null);
    this.modalOpen.set(true);
  }

  openEditModal(tour: TournamentItem): void {
    this.editingTourKey.set(tour.tourKey);
    const hasParts = (tour.participantsCount ?? 0) > 0;
    this.editingHasParticipants.set(hasParts);
    if (hasParts) this.form.controls.modality.disable();
    else this.form.controls.modality.enable();
    this.form.reset({
      tourName: tour.tourName,
      tourDescription: tour.tourDescription ?? '',
      modality: tour.modality ?? 'SINGLES',
      status: tour.status ?? 'DRAFT',
      defaultFee: String(Number(tour.defaultFee ?? 0)),
      categoryKey: tour.tennisCategory_catKey ?? tour.tennisCategory?.catKey ?? null,
      startDate: tour.startDate ? tour.startDate.slice(0, 10) : '',
      endDate: tour.endDate ? tour.endDate.slice(0, 10) : '',
    });
    this.modalError.set(null);
    this.modalOpen.set(true);
  }

  saveTournament(): void {
    const raw = this.form.getRawValue();
    if (!raw.tourName.trim() || !raw.categoryKey || this.form.invalid) {
      this.modalError.set('Revisa los campos obligatorios, máximo 100 caracteres y cuota >= 0 (máx. 2 decimales).');
      return;
    }
    if (raw.startDate && raw.endDate && raw.endDate < raw.startDate) {
      this.modalError.set('La fecha de cierre no puede ser anterior a la fecha de inicio.');
      return;
    }

    this.isSubmitting.set(true);
    this.modalError.set(null);

    const payload = {
      tourName: raw.tourName.trim(),
      tourDescription: raw.tourDescription.trim() || null,
      modality: raw.modality,
      status: raw.status,
      defaultFee: Number(raw.defaultFee || 0),
      categoryKey: Number(raw.categoryKey),
      startDate: raw.startDate || null,
      endDate: raw.endDate || null,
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
