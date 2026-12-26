import { Component, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { FinancesNav } from '../../components/finances-nav/finances-nav';
import { FinanceModal } from '../../components/finance-modal/finance-modal';
import {
  exchangeRateLabel,
  formatExchangeRate,
  formatOriginalCurrency,
  originalAmountLabel,
  previewUsdConversion,
} from '../../utils/currency-conversion.util';
import {
  extractBlobErrorMessage,
  triggerBlobDownload,
} from '../../utils/download-blob.util';
import type {
  CurrencyBadge,
  FinanceAccountListItem,
  PaymentDetail,
  PaymentFilterParams,
  PaymentMethodItem,
} from '../../../../shared/models/finance.model';

@Component({
  selector: 'app-manage-payments',
  imports: [RouterLink, ReactiveFormsModule, CurrencyPipe, DatePipe, FinancesNav, FinanceModal],
  templateUrl: './manage-payments.html',
  styleUrl: './manage-payments.css',
})
export class ManagePayments implements OnInit {
  private readonly financesService = inject(FinancesService);
  readonly authService = inject(AuthService);

  readonly payments = signal<PaymentDetail[]>([]);
  readonly paymentMethods = signal<PaymentMethodItem[]>([]);
  readonly accounts = signal<FinanceAccountListItem[]>([]);
  readonly appliedFilters = signal<PaymentFilterParams>({});
  readonly isLoading = signal<boolean>(true);
  readonly isSubmitting = signal<boolean>(false);
  readonly isExporting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly modalError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly showCreateModal = signal<boolean>(false);
  readonly formatOriginalCurrency = formatOriginalCurrency;
  readonly formatExchangeRate = formatExchangeRate;
  readonly originalAmountLabel = originalAmountLabel;
  readonly exchangeRateLabel = exchangeRateLabel;

  readonly filterForm = new FormGroup({
    accountKey: new FormControl('', { nonNullable: true }),
    paymentMethodKey: new FormControl('', { nonNullable: true }),
    badge: new FormControl<CurrencyBadge | ''>('', { nonNullable: true }),
    fromDate: new FormControl('', { nonNullable: true }),
    toDate: new FormControl('', { nonNullable: true }),
  });

  readonly paymentForm = new FormGroup({
    account_accountKey: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1)],
    }),
    paymentMethod_payMetKey: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1)],
    }),
    badge: new FormControl<CurrencyBadge>('USD', { nonNullable: true }),
    originalAmount: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.01), Validators.pattern(/^\d+(\.\d{1,2})?$/)],
    }),
    bolivarExchange: new FormControl<number>({ value: 1, disabled: true }, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.0001), Validators.pattern(/^\d+(\.\d{1,4})?$/)],
    }),
    transmitter: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S+/), Validators.maxLength(100)],
    }),
    receptor: new FormControl('Club Tamanaco', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S+/), Validators.maxLength(100)],
    }),
    paymentDate: new FormControl(new Date().toISOString().slice(0, 10), {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  get selectedBadge(): CurrencyBadge {
    return this.paymentForm.controls.badge.value;
  }

  get convertedUsdPreview(): number | null {
    const raw = this.paymentForm.getRawValue();
    return previewUsdConversion(
      raw.originalAmount,
      raw.badge,
      raw.badge === 'USD' ? 1 : raw.bolivarExchange,
    );
  }

  get isConvertedAmountTooLow(): boolean {
    const preview = this.convertedUsdPreview;
    return preview !== null && preview < 0.01;
  }

  private syncRateControlState(
    badge: CurrencyBadge,
    rate?: number,
    clearIfUnitRate = false,
  ): void {
    const rateControl = this.paymentForm.controls.bolivarExchange;
    if (badge === 'USD') {
      rateControl.setValue(1, { emitEvent: false });
      rateControl.disable({ emitEvent: false });
    } else {
      rateControl.enable({ emitEvent: false });
      const nextRate = rate !== undefined ? rate : rateControl.value;
      rateControl.setValue(clearIfUnitRate && nextRate === 1 ? 0 : nextRate, {
        emitEvent: false,
      });
    }
  }

  onBadgeChange(): void {
    this.syncRateControlState(this.paymentForm.controls.badge.value, undefined, true);
    this.modalError.set(null);
  }

  ngOnInit(): void {
    this.loadInitial();
  }

  loadInitial(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    forkJoin({
      payments: this.financesService.getPayments(),
      paymentMethods: this.financesService.getPaymentMethods(),
      accounts: this.financesService.getAccounts(),
    }).subscribe({
      next: ({ payments, paymentMethods, accounts }) => {
        this.payments.set(payments);
        this.paymentMethods.set(paymentMethods);
        this.accounts.set(accounts);
        if (paymentMethods.length > 0 && this.paymentForm.controls.paymentMethod_payMetKey.value === 0) {
          this.paymentForm.controls.paymentMethod_payMetKey.setValue(paymentMethods[0].payMetKey);
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || 'Error al cargar el historial de pagos.');
      },
    });
  }

  private readFilters(): PaymentFilterParams {
    const f = this.filterForm.getRawValue();
    return {
      accountKey: f.accountKey ? Number(f.accountKey) : undefined,
      paymentMethodKey: f.paymentMethodKey ? Number(f.paymentMethodKey) : undefined,
      badge: f.badge || undefined,
      fromDate: f.fromDate || undefined,
      toDate: f.toDate || undefined,
    };
  }

  applyFilters(): void {
    const filters = this.readFilters();
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.financesService.getPayments(filters).subscribe({
      next: (payments) => {
        this.payments.set(payments);
        this.appliedFilters.set(filters);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || 'Error al filtrar pagos.');
      },
    });
  }

  resetFilters(): void {
    this.filterForm.reset({
      accountKey: '',
      paymentMethodKey: '',
      badge: '',
      fromDate: '',
      toDate: '',
    });
    this.applyFilters();
  }

  exportFile(format: 'csv' | 'xlsx'): void {
    if (this.isExporting()) return;
    this.isExporting.set(true);
    this.errorMessage.set(null);

    this.financesService
      .exportPayments(format, this.appliedFilters())
      .pipe(finalize(() => this.isExporting.set(false)))
      .subscribe({
        next: (response) => {
          triggerBlobDownload(response, `pagos-tamanaco.${format}`);
        },
        error: async (err) => {
          this.errorMessage.set(
            await extractBlobErrorMessage(err, 'No se pudo exportar el historial de pagos.'),
          );
        },
      });
  }

  openCreateModal(): void {
    this.modalError.set(null);
    this.successMessage.set(null);
    this.paymentForm.reset({
      account_accountKey: 0,
      paymentMethod_payMetKey: this.paymentMethods()[0]?.payMetKey ?? 0,
      badge: 'USD',
      originalAmount: 0,
      bolivarExchange: 1,
      transmitter: '',
      receptor: 'Club Tamanaco',
      paymentDate: new Date().toISOString().slice(0, 10),
    });
    this.syncRateControlState('USD', 1);
    this.showCreateModal.set(true);
  }

  closeCreateModal(): void {
    if (this.isSubmitting()) return;
    this.showCreateModal.set(false);
    this.modalError.set(null);
  }

  submitPayment(): void {
    if (this.isSubmitting()) return;
    this.modalError.set(null);

    if (this.paymentForm.invalid) {
      this.paymentForm.markAllAsTouched();
      this.modalError.set('Completa todos los campos obligatorios con montos válidos (máx. 2 dec. y tasa máx. 4 dec.).');
      return;
    }

    const raw = this.paymentForm.getRawValue();
    const convertedUsd = this.convertedUsdPreview;
    if (convertedUsd === null || convertedUsd < 0.01) {
      this.modalError.set('El monto convertido a USD debe ser al menos $0.01.');
      return;
    }

    this.isSubmitting.set(true);
    this.financesService
      .createPayment({
        account_accountKey: Number(raw.account_accountKey),
        paymentMethod_payMetKey: Number(raw.paymentMethod_payMetKey),
        originalAmount: Number(raw.originalAmount),
        badge: raw.badge,
        bolivarExchange: raw.badge === 'USD' ? 1 : Number(raw.bolivarExchange),
        transmitter: raw.transmitter.trim(),
        receptor: raw.receptor.trim(),
        paymentDate: new Date(`${raw.paymentDate}T12:00:00Z`).toISOString(),
      })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.successMessage.set('Pago registrado exitosamente con imputación FIFO.');
          this.showCreateModal.set(false);
          this.applyFilters();
        },
        error: (err) => {
          this.modalError.set(err?.error?.message || 'No se pudo registrar el pago.');
        },
      });
  }

  onDeletePayment(payment: PaymentDetail): void {
    if (!confirm(`¿Eliminar el pago #${payment.paymentKey}? Se revertirán sus imputaciones.`)) return;
    this.errorMessage.set(null);
    this.financesService.deletePayment(payment.paymentKey).subscribe({
      next: (res) => {
        this.successMessage.set(res.message);
        this.applyFilters();
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'No se pudo eliminar el pago.');
      },
    });
  }
}
