import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { FinancesPlayerTable } from '../../components/finances-player-table/finances-player-table';
import type {
  FinanceAccountListItem,
  FinancesSummary,
} from '../../../../shared/models/finance.model';

type StatusFilter = 'ALL' | 'Moroso' | 'Al día';

@Component({
  selector: 'app-manage-finances',
  imports: [RouterLink, CurrencyPipe, FinancesPlayerTable],
  templateUrl: './manage-finances.html',
  styleUrl: './manage-finances.css',
})
export class ManageFinances implements OnInit {
  private readonly financesService = inject(FinancesService);

  readonly summary = signal<FinancesSummary | null>(null);
  readonly accounts = signal<FinanceAccountListItem[]>([]);
  readonly statusFilter = signal<StatusFilter>('ALL');
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly filteredAccounts = computed(() => {
    const filter = this.statusFilter();
    const list = this.accounts();
    if (filter === 'ALL') return list;
    return list.filter((acc) => acc.delinquencyStatus === filter);
  });

  ngOnInit(): void {
    this.loadData();
  }

  setStatusFilter(filter: StatusFilter): void {
    this.statusFilter.set(filter);
  }

  loadData(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    forkJoin({
      summary: this.financesService.getSummary(),
      accounts: this.financesService.getAccounts(),
    }).subscribe({
      next: ({ summary, accounts }) => {
        this.summary.set(summary);
        this.accounts.set(accounts);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudo cargar el resumen financiero.',
        );
      },
    });
  }
}
