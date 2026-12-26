import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { FinancesNav } from '../../components/finances-nav/finances-nav';
import { chargeOriginLabel, chargeStatusLabel } from '../../utils/finance-labels.util';
import {
  extractBlobErrorMessage,
  triggerBlobDownload,
} from '../../utils/download-blob.util';
import type {
  ChargeDetail,
  ChargeFilterParams,
  ChargeOriginFilter,
  ChargeStatus,
  FinanceAccountListItem,
} from '../../../../shared/models/finance.model';

@Component({
  selector: 'app-manage-charges',
  imports: [RouterLink, ReactiveFormsModule, CurrencyPipe, DatePipe, FinancesNav],
  templateUrl: './manage-charges.html',
  styleUrl: './manage-charges.css',
})
export class ManageCharges implements OnInit {
  private readonly financesService = inject(FinancesService);

  readonly charges = signal<ChargeDetail[]>([]);
  readonly accounts = signal<FinanceAccountListItem[]>([]);
  readonly appliedFilters = signal<ChargeFilterParams>({});
  readonly isLoading = signal<boolean>(true);
  readonly isExporting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly exportError = signal<string | null>(null);

  readonly chargeStatusLabel = chargeStatusLabel;
  readonly chargeOriginLabel = chargeOriginLabel;

  readonly filterForm = new FormGroup({
    accountKey: new FormControl('', { nonNullable: true }),
    chargeStatus: new FormControl<ChargeStatus | ''>('', { nonNullable: true }),
    origin: new FormControl<ChargeOriginFilter | ''>('', { nonNullable: true }),
    fromDate: new FormControl('', { nonNullable: true }),
    toDate: new FormControl('', { nonNullable: true }),
  });

  readonly summary = computed(() => {
    const list = this.charges();
    let activeAmount = 0;
    let activePaid = 0;
    let activeRemaining = 0;
    let cancelledCount = 0;

    for (const c of list) {
      if (c.chargeStatus === 'CANCELLED') {
        cancelledCount += 1;
        continue;
      }
      activeAmount += Number(c.chargeAmount ?? 0);
      activePaid += Number(c.paidAmount ?? 0);
      activeRemaining += Number(c.balanceRemaining ?? 0);
    }

    return {
      totalCount: list.length,
      cancelledCount,
      activeAmount: Number(activeAmount.toFixed(2)),
      activePaid: Number(activePaid.toFixed(2)),
      activeRemaining: Number(activeRemaining.toFixed(2)),
    };
  });

  ngOnInit(): void {
    this.loadInitial();
  }

  private readFilters(): ChargeFilterParams {
    const raw = this.filterForm.getRawValue();
    return {
      accountKey: raw.accountKey ? Number(raw.accountKey) : undefined,
      chargeStatus: raw.chargeStatus || undefined,
      origin: raw.origin || undefined,
      fromDate: raw.fromDate || undefined,
      toDate: raw.toDate || undefined,
    };
  }

  loadInitial(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    forkJoin({
      charges: this.financesService.getCharges(),
      accounts: this.financesService.getAccounts(),
    }).subscribe({
      next: ({ charges, accounts }) => {
        this.charges.set(charges);
        this.accounts.set(accounts);
        this.appliedFilters.set({});
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || 'Error al cargar el historial de cargos.');
      },
    });
  }

  applyFilters(): void {
    const filters = this.readFilters();
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.exportError.set(null);

    this.financesService.getCharges(filters).subscribe({
      next: (charges) => {
        this.charges.set(charges);
        this.appliedFilters.set(filters);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || 'Error al filtrar los cargos.');
      },
    });
  }

  resetFilters(): void {
    this.filterForm.reset({
      accountKey: '',
      chargeStatus: '',
      origin: '',
      fromDate: '',
      toDate: '',
    });
    this.applyFilters();
  }

  exportFile(format: 'csv' | 'xlsx'): void {
    if (this.isExporting()) return;
    this.isExporting.set(true);
    this.exportError.set(null);

    this.financesService
      .exportCharges(format, this.appliedFilters())
      .pipe(finalize(() => this.isExporting.set(false)))
      .subscribe({
        next: (response) => {
          triggerBlobDownload(response, `cargos-tamanaco.${format}`);
        },
        error: async (err) => {
          this.exportError.set(
            await extractBlobErrorMessage(err, 'No se pudo exportar el listado de cargos.'),
          );
        },
      });
  }
}
