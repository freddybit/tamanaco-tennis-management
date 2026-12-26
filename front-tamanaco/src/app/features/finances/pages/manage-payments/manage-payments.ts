import { Component, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import type {
  CurrencyBadge,
  FinanceAccountListItem,
  PaymentDetail,
  PaymentMethodItem,
} from '../../../../shared/models/finance.model';

@Component({
  selector: 'app-manage-payments',
  imports: [RouterLink, ReactiveFormsModule, CurrencyPipe, DatePipe],
  templateUrl: './manage-payments.html',
  styleUrl: './manage-payments.css',
})
export class ManagePayments implements OnInit {
  private readonly financesService = inject(FinancesService);
  readonly authService = inject(AuthService);

  readonly payments = signal<PaymentDetail[]>([]);
  readonly paymentMethods = signal<PaymentMethodItem[]>([]);
  readonly accounts = signal<FinanceAccountListItem[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly showCreateForm = signal<boolean>(false);

  readonly filterForm = new FormGroup({
    paymentMethodKey: new FormControl('', { nonNullable: true }),
    badge: new FormControl('', { nonNullable: true }),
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
    paymentAmount: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.01)],
    }),
    badge: new FormControl<CurrencyBadge>('USD', { nonNullable: true }),
    bolivarExchange: new FormControl<number>(1, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.01)],
    }),
    transmitter: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    receptor: new FormControl('Club Tamanaco', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    paymentDate: new FormControl(new Date().toISOString().slice(0, 10), {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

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

  applyFilters(): void {
    const f = this.filterForm.getRawValue();
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.financesService
      .getPayments({
        paymentMethodKey: f.paymentMethodKey ? Number(f.paymentMethodKey) : undefined,
        badge: f.badge || undefined,
        fromDate: f.fromDate || undefined,
        toDate: f.toDate || undefined,
      })
      .subscribe({
        next: (payments) => {
          this.payments.set(payments);
          this.isLoading.set(false);
        },
        error: (err) => {
          this.isLoading.set(false);
          this.errorMessage.set(err?.error?.message || 'Error al filtrar pagos.');
        },
      });
  }

  resetFilters(): void {
    this.filterForm.reset({ paymentMethodKey: '', badge: '', fromDate: '', toDate: '' });
    this.applyFilters();
  }

  toggleCreateForm(): void {
    this.showCreateForm.update((v) => !v);
    this.errorMessage.set(null);
    this.successMessage.set(null);
  }

  submitPayment(): void {
    if (this.paymentForm.invalid) {
      this.paymentForm.markAllAsTouched();
      return;
    }
    const raw = this.paymentForm.getRawValue();
    this.errorMessage.set(null);
    this.financesService
      .createPayment({
        account_accountKey: Number(raw.account_accountKey),
        paymentMethod_payMetKey: Number(raw.paymentMethod_payMetKey),
        paymentAmount: Number(raw.paymentAmount),
        badge: raw.badge,
        bolivarExchange: Number(raw.bolivarExchange),
        transmitter: raw.transmitter.trim(),
        receptor: raw.receptor.trim(),
        paymentDate: new Date(`${raw.paymentDate}T12:00:00Z`).toISOString(),
      })
      .subscribe({
        next: () => {
          this.successMessage.set('Pago registrado exitosamente con imputación FIFO.');
          this.showCreateForm.set(false);
          this.paymentForm.patchValue({ paymentAmount: 0, transmitter: '' });
          this.applyFilters();
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.message || 'No se pudo registrar el pago.');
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
