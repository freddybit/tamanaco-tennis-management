import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { TournamentsService } from '../../../tournaments/services/tournaments.service';
import { BracketTreeSvg } from '../../../tournaments/components/bracket-tree-svg/bracket-tree-svg';
import {
  chargeOriginLabel,
  chargeProgressPercent,
  chargeStatusLabel,
  getInitials,
  movementTypeLabel,
} from '../../utils/finance-labels.util';
import {
  formatExchangeRate,
  formatOriginalCurrency,
} from '../../utils/currency-conversion.util';
import {
  extractBlobErrorMessage,
  triggerBlobDownload,
} from '../../utils/download-blob.util';
import type {
  PlayerAccountStatement,
  StatementFilterParams,
} from '../../../../shared/models/finance.model';
import type {
  PlayerTournamentView,
  TournamentStageNode,
} from '../../../tournaments/models/tournament.model';

@Component({
  selector: 'app-player-self-profile',
  imports: [CurrencyPipe, DatePipe, ReactiveFormsModule, BracketTreeSvg],
  templateUrl: './player-self-profile.html',
  styleUrl: './player-self-profile.css',
})
export class PlayerSelfProfile implements OnInit {
  private readonly financesService = inject(FinancesService);
  private readonly tournamentsService = inject(TournamentsService);
  readonly authService = inject(AuthService);

  readonly statement = signal<PlayerAccountStatement | null>(null);
  readonly appliedFilters = signal<StatementFilterParams>({});
  readonly activeTab = signal<'movements' | 'charges' | 'payments' | 'tournaments'>('movements');
  readonly chargeFilter = signal<'ALL' | 'PENDING' | 'PAID' | 'CANCELLED'>('ALL');
  readonly isLoading = signal<boolean>(true);
  readonly isExporting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly myTournaments = signal<PlayerTournamentView[]>([]);
  readonly tournamentsLoaded = signal<boolean>(false);
  readonly tournamentsLoading = signal<boolean>(false);

  readonly chargeStatusLabel = chargeStatusLabel;
  readonly chargeOriginLabel = chargeOriginLabel;
  readonly movementTypeLabel = movementTypeLabel;
  readonly getInitials = getInitials;
  readonly chargeProgressPercent = chargeProgressPercent;
  readonly formatOriginalCurrency = formatOriginalCurrency;
  readonly formatExchangeRate = formatExchangeRate;

  readonly dateFilterForm = new FormGroup({
    fromDate: new FormControl('', { nonNullable: true }),
    toDate: new FormControl('', { nonNullable: true }),
  });

  readonly hasDateFilter = computed(() => {
    const f = this.appliedFilters();
    return Boolean(f.fromDate || f.toDate);
  });

  readonly filteredCharges = computed(() => {
    const list = this.statement()?.charges ?? [];
    const filter = this.chargeFilter();
    if (filter === 'ALL') return list;
    if (filter === 'PENDING') {
      return list.filter((c) => c.chargeStatus === 'PENDING' || c.chargeStatus === 'PARTIAL');
    }
    return list.filter((c) => c.chargeStatus === filter);
  });

  ngOnInit(): void {
    this.loadStatement();
  }

  loadStatement(filters?: StatementFilterParams): void {
    const effective = filters ?? this.appliedFilters();
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.financesService.getMyStatement(effective).subscribe({
      next: (data) => {
        this.statement.set(data);
        this.appliedFilters.set(effective);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudo cargar tu estado de cuenta.',
        );
      },
    });
  }

  applyDateFilters(): void {
    const raw = this.dateFilterForm.getRawValue();
    this.loadStatement({
      fromDate: raw.fromDate || undefined,
      toDate: raw.toDate || undefined,
    });
  }

  clearDateFilters(): void {
    this.dateFilterForm.reset({ fromDate: '', toDate: '' });
    this.loadStatement({});
  }

  downloadStatement(format: 'pdf' | 'csv'): void {
    if (this.isExporting()) return;
    this.isExporting.set(true);
    this.errorMessage.set(null);

    const accNum = this.statement()?.account.accountNumber ?? 'mi-cuenta';
    this.financesService
      .exportMyStatement(format, this.appliedFilters())
      .pipe(finalize(() => this.isExporting.set(false)))
      .subscribe({
        next: (response) => {
          triggerBlobDownload(response, `estado-cuenta-${accNum}.${format}`);
        },
        error: async (err) => {
          this.errorMessage.set(
            await extractBlobErrorMessage(err, 'No se pudo descargar tu estado de cuenta.'),
          );
        },
      });
  }

  openTournamentsTab(): void {
    this.activeTab.set('tournaments');
    if (this.tournamentsLoaded()) return;
    this.tournamentsLoading.set(true);
    this.tournamentsService.getMyTournaments().subscribe({
      next: (list) => {
        this.myTournaments.set(list ?? []);
        this.tournamentsLoaded.set(true);
        this.tournamentsLoading.set(false);
      },
      error: (err) => {
        this.tournamentsLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudieron cargar tus torneos.',
        );
      },
    });
  }

  bracketStagesFor(tour: PlayerTournamentView): TournamentStageNode[] {
    return (tour.stages ?? []).filter(
      (s) =>
        s.parentStageKey == null &&
        (s.format === 'SINGLE_ELIMINATION' ||
          s.format === 'DOUBLE_ELIMINATION' ||
          s.format === 'CUSTOM'),
    );
  }

  onLogout(): void {
    this.authService.logout();
  }
}
