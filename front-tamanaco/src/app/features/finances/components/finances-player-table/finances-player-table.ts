import { Component, computed, inject, input, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { Router } from '@angular/router';
import {
  ColumnDef,
  createAngularTable,
  FlexRenderDirective,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  SortingState,
} from '@tanstack/angular-table';
import { getInitials } from '../../utils/finance-labels.util';
import type { FinanceAccountListItem } from '../../../../shared/models/finance.model';

interface FinanceAccountTableRow {
  accountKey: number;
  accountNumber: number;
  playerName: string;
  initials: string;
  docNumber: string;
  balance: number;
  creditLimit: number;
  openChargesCount: number;
  delinquencyStatus: 'Al día' | 'Moroso';
  statusAccount: string;
}

@Component({
  selector: 'app-finances-player-table',
  imports: [FlexRenderDirective, CurrencyPipe],
  templateUrl: './finances-player-table.html',
  styleUrl: './finances-player-table.css',
})
export class FinancesPlayerTable {
  private readonly router = inject(Router);

  readonly accounts = input.required<FinanceAccountListItem[]>();

  readonly rows = computed<FinanceAccountTableRow[]>(() =>
    this.accounts().map((item) => ({
      accountKey: item.accountKey,
      accountNumber: item.accountNumber,
      playerName: item.player.fullName,
      initials: getInitials(item.player.fullName),
      docNumber: item.player.docNumber
        ? `${item.player.docType ? item.player.docType + '-' : ''}${item.player.docNumber}`
        : 'N/A',
      balance: item.balance,
      creditLimit: item.creditLimit,
      openChargesCount: item.openChargesCount,
      delinquencyStatus: item.delinquencyStatus,
      statusAccount: item.statusAccount,
    })),
  );

  readonly sorting = signal<SortingState>([]);
  readonly globalFilter = signal<string>('');
  readonly pagination = signal({ pageIndex: 0, pageSize: 10 });

  readonly columns: ColumnDef<FinanceAccountTableRow>[] = [
    { accessorKey: 'playerName', header: 'Jugador' },
    { accessorKey: 'docNumber', header: 'Cédula' },
    { accessorKey: 'accountNumber', header: 'Nro. Cuenta' },
    { accessorKey: 'balance', header: 'Saldo (USD)' },
    { accessorKey: 'creditLimit', header: 'Límite Crédito' },
    { accessorKey: 'openChargesCount', header: 'Cargos Abiertos' },
    { accessorKey: 'delinquencyStatus', header: 'Estado' },
    { id: 'actions', header: 'Acciones', enableSorting: false },
  ];

  readonly table = createAngularTable(() => ({
    data: this.rows(),
    columns: this.columns,
    state: {
      sorting: this.sorting(),
      globalFilter: this.globalFilter(),
      pagination: this.pagination(),
    },
    onSortingChange: (updater) => {
      typeof updater === 'function' ? this.sorting.update(updater) : this.sorting.set(updater);
    },
    onGlobalFilterChange: (updater) => {
      typeof updater === 'function'
        ? this.globalFilter.update(updater)
        : this.globalFilter.set(updater);
    },
    onPaginationChange: (updater) => {
      typeof updater === 'function'
        ? this.pagination.update(updater)
        : this.pagination.set(updater);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  }));

  onSearch(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    this.table.setGlobalFilter(inputEl.value);
  }

  sortIndicator(sortDirection: false | 'asc' | 'desc'): string | null {
    if (sortDirection === 'asc') return ' ▲';
    if (sortDirection === 'desc') return ' ▼';
    return null;
  }

  viewAccount(accountKey: number): void {
    void this.router.navigate(['/backoffice/finances/accounts', accountKey]);
  }
}
