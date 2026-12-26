import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { FinanceModal } from '../../components/finance-modal/finance-modal';
import {
  accountStatusLabel,
  chargeOriginLabel,
  chargeProgressPercent,
  chargeStatusLabel,
  getInitials,
} from '../../utils/finance-labels.util';
import {
  extractBlobErrorMessage,
  triggerBlobDownload,
} from '../../utils/download-blob.util';
import type {
  AccountStatus,
  AvailableParticipation,
  ChargeDetail,
  CurrencyBadge,
  FinanceAccountDetail,
  PaymentAllocationInput,
  PaymentDetail,
  PaymentMethodItem,
  ProductItem,
} from '../../../../shared/models/finance.model';

@Component({
  selector: 'app-account-details',
  imports: [RouterLink, ReactiveFormsModule, FormsModule, CurrencyPipe, DatePipe, DecimalPipe, FinanceModal],
  templateUrl: './account-details.html',
  styleUrl: './account-details.css',
})
export class AccountDetails implements OnInit {
  private readonly financesService = inject(FinancesService);
  readonly authService = inject(AuthService);

  readonly accountKey = input.required<string>();
  readonly account = signal<FinanceAccountDetail | null>(null);
  readonly products = signal<ProductItem[]>([]);
  readonly paymentMethods = signal<PaymentMethodItem[]>([]);
  readonly availableParticipations = signal<AvailableParticipation[]>([]);

  readonly activeTab = signal<'charges' | 'payments'>('charges');
  readonly activePanel = signal<'none' | 'charge' | 'payment' | 'settings'>('none');
  readonly editingPayment = signal<PaymentDetail | null>(null);
  readonly allocationMode = signal<'FIFO' | 'MANUAL'>('FIFO');
  readonly manualAllocations = signal<Record<number, number>>({});

  readonly isLoading = signal<boolean>(true);
  readonly isSubmitting = signal<boolean>(false);
  readonly isExporting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly modalError = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  readonly chargeStatusLabel = chargeStatusLabel;
  readonly chargeOriginLabel = chargeOriginLabel;
  readonly accountStatusLabel = accountStatusLabel;
  readonly getInitials = getInitials;
  readonly chargeProgressPercent = chargeProgressPercent;

  readonly openCharges = computed(() =>
    (this.account()?.charges ?? []).filter(
      (c) => c.chargeStatus === 'PENDING' || c.chargeStatus === 'PARTIAL',
    ),
  );

  readonly manualAllocatedTotal = computed(() =>
    Object.values(this.manualAllocations()).reduce((sum, v) => sum + (Number.isFinite(v) ? v : 0), 0),
  );

  readonly accountSettingsForm = new FormGroup({
    creditLimit: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0), Validators.pattern(/^\d+(\.\d{1,2})?$/)],
    }),
    statusAccount: new FormControl<AccountStatus>('ACTIVE', { nonNullable: true }),
  });

  readonly chargeForm = new FormGroup({
    origin: new FormControl<'product' | 'participation'>('product', { nonNullable: true }),
    product_productKey: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.min(0)],
    }),
    participation_parKey: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.min(0)],
    }),
    chargeAmount: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.01), Validators.pattern(/^\d+(\.\d{1,2})?$/)],
    }),
    chargeDate: new FormControl(new Date().toISOString().slice(0, 10), {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  readonly paymentForm = new FormGroup({
    paymentMethod_payMetKey: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1)],
    }),
    paymentAmount: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.01), Validators.pattern(/^\d+(\.\d{1,2})?$/)],
    }),
    badge: new FormControl<CurrencyBadge>('USD', { nonNullable: true }),
    bolivarExchange: new FormControl<number>(1, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.01), Validators.pattern(/^\d+(\.\d{1,2})?$/)],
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

  get vesEquivalent(): number | null {
    const raw = this.paymentForm.getRawValue();
    if (raw.badge !== 'VES') return null;
    const amount = Number(raw.paymentAmount);
    const rate = Number(raw.bolivarExchange);
    if (!Number.isFinite(amount) || !Number.isFinite(rate) || amount <= 0 || rate <= 0) return null;
    return Number((amount * rate).toFixed(2));
  }

  get manualCreditSurplus(): number {
    const amount = Number(this.paymentForm.controls.paymentAmount.value) || 0;
    return Math.max(0, Number((amount - this.manualAllocatedTotal()).toFixed(2)));
  }

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    const id = Number(this.accountKey());
    if (!Number.isInteger(id) || id <= 0) {
      this.isLoading.set(false);
      this.errorMessage.set('El identificador de la cuenta no es válido.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    forkJoin({
      account: this.financesService.getAccountById(id),
      products: this.financesService.getProducts(),
      paymentMethods: this.financesService.getPaymentMethods(),
      participations: this.financesService.getAvailableParticipations(id),
    }).subscribe({
      next: ({ account, products, paymentMethods, participations }) => {
        this.account.set(account);
        this.products.set(products);
        this.paymentMethods.set(paymentMethods);
        this.availableParticipations.set(participations);

        this.accountSettingsForm.patchValue({
          creditLimit: account.creditLimit,
          statusAccount: account.statusAccount as AccountStatus,
        });

        if (products.length > 0 && this.chargeForm.controls.product_productKey.value === 0) {
          this.chargeForm.patchValue({
            product_productKey: products[0].productKey,
            chargeAmount: products[0].productPrice,
          });
        }
        if (paymentMethods.length > 0 && this.paymentForm.controls.paymentMethod_payMetKey.value === 0) {
          this.paymentForm.patchValue({ paymentMethod_payMetKey: paymentMethods[0].payMetKey });
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || 'Error al cargar el estado de cuenta.');
      },
    });
  }

  openPanel(panel: 'charge' | 'payment' | 'settings'): void {
    this.errorMessage.set(null);
    this.modalError.set(null);
    this.successMessage.set(null);
    this.editingPayment.set(null);

    if (panel === 'charge') {
      const firstProduct = this.products()[0];
      this.chargeForm.reset({
        origin: 'product',
        product_productKey: firstProduct?.productKey ?? 0,
        participation_parKey: 0,
        chargeAmount: firstProduct?.productPrice ?? 0,
        chargeDate: new Date().toISOString().slice(0, 10),
      });
    }
    if (panel === 'payment') {
      this.allocationMode.set('FIFO');
      this.manualAllocations.set({});
      this.paymentForm.reset({
        paymentMethod_payMetKey: this.paymentMethods()[0]?.payMetKey ?? 0,
        paymentAmount: 0,
        badge: 'USD',
        bolivarExchange: 1,
        transmitter: this.account()?.player.fullName ?? '',
        receptor: 'Club Tamanaco',
        paymentDate: new Date().toISOString().slice(0, 10),
      });
    }
    if (panel === 'settings' && this.account()) {
      this.accountSettingsForm.reset({
        creditLimit: this.account()!.creditLimit,
        statusAccount: this.account()!.statusAccount as AccountStatus,
      });
    }
    this.activePanel.set(panel);
  }

  closePanel(): void {
    if (this.isSubmitting()) return;
    this.activePanel.set('none');
    this.editingPayment.set(null);
    this.modalError.set(null);
  }

  onOriginChange(): void {
    const origin = this.chargeForm.controls.origin.value;
    if (origin === 'product') {
      const firstProduct = this.products()[0];
      this.chargeForm.patchValue({
        product_productKey: firstProduct?.productKey ?? 0,
        participation_parKey: 0,
        chargeAmount: firstProduct?.productPrice ?? 0,
      });
    } else {
      this.chargeForm.patchValue({
        product_productKey: 0,
        participation_parKey: 0,
        chargeAmount: 0,
      });
    }
    this.modalError.set(null);
  }

  onProductChange(): void {
    const productKey = Number(this.chargeForm.controls.product_productKey.value);
    const product = this.products().find((p) => p.productKey === productKey);
    if (product) {
      this.chargeForm.controls.chargeAmount.setValue(product.productPrice);
    }
  }

  onParticipationChange(): void {
    const partKey = Number(this.chargeForm.controls.participation_parKey.value);
    const part = this.availableParticipations().find((p) => p.partKey === partKey);
    if (part) {
      this.chargeForm.controls.chargeAmount.setValue(part.tournamentAmount);
    }
  }

  setManualAllocation(chargeKey: number, value: string): void {
    const parsed = Number(value);
    this.manualAllocations.update((map) => ({
      ...map,
      [chargeKey]: Number.isFinite(parsed) && parsed > 0 ? parsed : 0,
    }));
  }

  submitAccountSettings(): void {
    const acc = this.account();
    if (!acc || this.isSubmitting()) return;
    if (this.accountSettingsForm.invalid) {
      this.accountSettingsForm.markAllAsTouched();
      this.modalError.set('Revisa el límite de crédito (mayor o igual a 0, máx. 2 decimales).');
      return;
    }

    const raw = this.accountSettingsForm.getRawValue();
    this.modalError.set(null);
    this.isSubmitting.set(true);
    this.financesService
      .updateAccount(acc.accountKey, {
        creditLimit: Number(raw.creditLimit),
        statusAccount: raw.statusAccount,
      })
      .subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.successMessage.set('Configuración de cuenta actualizada.');
          this.closePanel();
          this.loadAll();
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.modalError.set(err?.error?.message || 'Error al actualizar la cuenta.');
        },
      });
  }

  submitCharge(): void {
    const acc = this.account();
    if (!acc || this.isSubmitting()) return;

    this.modalError.set(null);
    const raw = this.chargeForm.getRawValue();

    if (raw.origin === 'product') {
      const productKey = Number(raw.product_productKey);
      if (!Number.isInteger(productKey) || productKey <= 0) {
        this.chargeForm.controls.product_productKey.markAsTouched();
        this.modalError.set('Debes seleccionar un producto válido para emitir el cargo.');
        return;
      }
    } else {
      const partKey = Number(raw.participation_parKey);
      if (!Number.isInteger(partKey) || partKey <= 0) {
        this.chargeForm.controls.participation_parKey.markAsTouched();
        this.modalError.set('Debes seleccionar una inscripción válida para emitir el cargo.');
        return;
      }
    }

    if (this.chargeForm.invalid || Number(raw.chargeAmount) <= 0) {
      this.chargeForm.markAllAsTouched();
      this.modalError.set('Ingresa un monto válido (mayor a 0, máx. 2 decimales) y una fecha.');
      return;
    }

    const payload =
      raw.origin === 'product'
        ? {
            account_accountKey: acc.accountKey,
            product_productKey: Number(raw.product_productKey),
            chargeAmount: Number(raw.chargeAmount),
            chargeDate: new Date(`${raw.chargeDate}T12:00:00Z`).toISOString(),
          }
        : {
            account_accountKey: acc.accountKey,
            participation_parKey: Number(raw.participation_parKey),
            chargeAmount: Number(raw.chargeAmount),
            chargeDate: new Date(`${raw.chargeDate}T12:00:00Z`).toISOString(),
          };

    this.isSubmitting.set(true);
    this.financesService.createCharge(payload).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.successMessage.set('Cargo generado correctamente.');
        this.closePanel();
        this.loadAll();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.modalError.set(err?.error?.message || 'Error al generar el cargo.');
      },
    });
  }

  startEditPayment(payment: PaymentDetail): void {
    this.modalError.set(null);
    this.editingPayment.set(payment);
    this.allocationMode.set('FIFO');
    this.manualAllocations.set({});
    this.paymentForm.patchValue({
      paymentMethod_payMetKey: payment.paymentMethod_payMetKey,
      paymentAmount: payment.paymentAmount,
      badge: payment.badge as CurrencyBadge,
      bolivarExchange: payment.bolivarExchange,
      transmitter: payment.transmitter,
      receptor: payment.receptor,
      paymentDate: payment.paymentDate.slice(0, 10),
    });
    this.activePanel.set('payment');
  }

  submitPayment(): void {
    const acc = this.account();
    if (!acc || this.isSubmitting()) return;

    this.modalError.set(null);
    if (this.paymentForm.invalid) {
      this.paymentForm.markAllAsTouched();
      this.modalError.set('Verifica los campos obligatorios del pago (monto, tasa, método, emisor y receptor).');
      return;
    }

    const raw = this.paymentForm.getRawValue();
    let allocations: PaymentAllocationInput[] | undefined;

    if (this.allocationMode() === 'MANUAL') {
      const map = this.manualAllocations();
      allocations = Object.entries(map)
        .filter(([, amount]) => amount > 0)
        .map(([key, amountApplied]) => ({
          chargeKey: Number(key),
          amountApplied: Number(amountApplied),
        }));

      const totalAlloc = allocations.reduce((sum, a) => sum + a.amountApplied, 0);
      if (totalAlloc > Number(raw.paymentAmount) + 0.0001) {
        this.modalError.set('La suma de las imputaciones manuales no puede exceder el monto total del pago.');
        return;
      }

      for (const a of allocations) {
        const ch = this.openCharges().find((c) => c.chargeKey === a.chargeKey);
        if (ch && a.amountApplied > ch.balanceRemaining + 0.0001) {
          this.modalError.set(
            `El monto imputado al cargo #${a.chargeKey} supera su saldo pendiente ($${ch.balanceRemaining.toFixed(2)}).`,
          );
          return;
        }
      }
    }

    const editing = this.editingPayment();
    const request$ = editing
      ? this.financesService.updatePayment(editing.paymentKey, {
          paymentMethod_payMetKey: Number(raw.paymentMethod_payMetKey),
          paymentAmount: Number(raw.paymentAmount),
          badge: raw.badge,
          bolivarExchange: Number(raw.bolivarExchange),
          transmitter: raw.transmitter.trim(),
          receptor: raw.receptor.trim(),
          paymentDate: new Date(`${raw.paymentDate}T12:00:00Z`).toISOString(),
          ...(allocations && allocations.length > 0 ? { allocations } : {}),
        })
      : this.financesService.createPayment({
          account_accountKey: acc.accountKey,
          paymentMethod_payMetKey: Number(raw.paymentMethod_payMetKey),
          paymentAmount: Number(raw.paymentAmount),
          badge: raw.badge,
          bolivarExchange: Number(raw.bolivarExchange),
          transmitter: raw.transmitter.trim(),
          receptor: raw.receptor.trim(),
          paymentDate: new Date(`${raw.paymentDate}T12:00:00Z`).toISOString(),
          ...(allocations && allocations.length > 0 ? { allocations } : {}),
        });

    this.isSubmitting.set(true);
    request$.subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.successMessage.set(
          editing ? 'Pago actualizado e imputaciones recalculadas.' : 'Pago registrado correctamente.',
        );
        this.closePanel();
        this.loadAll();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.modalError.set(err?.error?.message || 'Error al guardar el pago.');
      },
    });
  }

  onCancelCharge(charge: ChargeDetail): void {
    if (!confirm(`¿Anular el cargo #${charge.chargeKey} (${charge.description})?`)) return;
    this.financesService.updateCharge(charge.chargeKey, { chargeStatus: 'CANCELLED' }).subscribe({
      next: () => {
        this.successMessage.set(`Cargo #${charge.chargeKey} anulado y saldo recalculado.`);
        this.loadAll();
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'Error al anular el cargo.');
      },
    });
  }

  onDeleteCharge(charge: ChargeDetail): void {
    if (!confirm(`¿Eliminar definitivamente el cargo #${charge.chargeKey}?`)) return;
    this.financesService.deleteCharge(charge.chargeKey).subscribe({
      next: (res) => {
        this.successMessage.set(res.message);
        this.loadAll();
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'Error al eliminar el cargo.');
      },
    });
  }

  onDeletePayment(payment: PaymentDetail): void {
    if (!confirm(`¿Eliminar el pago #${payment.paymentKey}? Sus imputaciones serán revertidas.`)) return;
    this.financesService.deletePayment(payment.paymentKey).subscribe({
      next: (res) => {
        this.successMessage.set(res.message);
        this.loadAll();
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'Error al eliminar el pago.');
      },
    });
  }

  exportStatement(format: 'pdf' | 'csv'): void {
    const acc = this.account();
    if (!acc || this.isExporting()) return;
    this.isExporting.set(true);
    this.errorMessage.set(null);

    this.financesService
      .exportAccountStatement(acc.accountKey, format)
      .pipe(finalize(() => this.isExporting.set(false)))
      .subscribe({
        next: (res) => {
          triggerBlobDownload(res, `estado-cuenta-${acc.accountNumber}.${format}`);
        },
        error: async (err) => {
          this.errorMessage.set(
            await extractBlobErrorMessage(err, 'No se pudo descargar el estado de cuenta.'),
          );
        },
      });
  }

  exportAccountCharges(format: 'csv' | 'xlsx'): void {
    const acc = this.account();
    if (!acc || this.isExporting()) return;
    this.isExporting.set(true);
    this.errorMessage.set(null);

    this.financesService
      .exportCharges(format, { accountKey: acc.accountKey })
      .pipe(finalize(() => this.isExporting.set(false)))
      .subscribe({
        next: (res) => {
          triggerBlobDownload(res, `cargos-cuenta-${acc.accountNumber}.${format}`);
        },
        error: async (err) => {
          this.errorMessage.set(
            await extractBlobErrorMessage(err, 'No se pudieron exportar los cargos de la cuenta.'),
          );
        },
      });
  }

  exportAccountPayments(format: 'csv' | 'xlsx'): void {
    const acc = this.account();
    if (!acc || this.isExporting()) return;
    this.isExporting.set(true);
    this.errorMessage.set(null);

    this.financesService
      .exportPayments(format, { accountKey: acc.accountKey })
      .pipe(finalize(() => this.isExporting.set(false)))
      .subscribe({
        next: (res) => {
          triggerBlobDownload(res, `pagos-cuenta-${acc.accountNumber}.${format}`);
        },
        error: async (err) => {
          this.errorMessage.set(
            await extractBlobErrorMessage(err, 'No se pudieron exportar los pagos de la cuenta.'),
          );
        },
      });
  }
}
