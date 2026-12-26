import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { AccountDetails } from './account-details';

describe('AccountDetails (SPEC-026)', () => {
  let component: AccountDetails;
  let fixture: ComponentFixture<AccountDetails>;
  let financesServiceMock: {
    getAccountById: ReturnType<typeof vi.fn>;
    getProducts: ReturnType<typeof vi.fn>;
    getPaymentMethods: ReturnType<typeof vi.fn>;
    getAvailableParticipations: ReturnType<typeof vi.fn>;
    createPayment: ReturnType<typeof vi.fn>;
    updatePayment: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    financesServiceMock = {
      getAccountById: vi.fn().mockReturnValue(
        of({
          accountKey: 1,
          accountNumber: 100010,
          statusAccount: 'ACTIVE',
          balance: -100,
          creditLimit: 0,
          availableCredit: 0,
          currency: 'USD',
          lastPaymentDate: '2026-12-05T12:00:00Z',
          lastChargeDate: '2026-12-01T12:00:00Z',
          createdAt: '2026-11-01T12:00:00Z',
          updatedAt: '2026-12-05T12:00:00Z',
          player: {
            profileKey: 10,
            fullName: 'Carlos Mendoza',
            docNumber: '28100201',
            docType: 'V',
            clubs: [],
          },
          delinquencyStatus: 'Moroso',
          openChargesCount: 1,
          totalCharged: 100,
          totalPaid: 0,
          charges: [
            {
              chargeKey: 1,
              chargeAmount: 100,
              chargeDate: '2026-12-01T12:00:00Z',
              chargeStatus: 'PENDING',
              paidAmount: 0,
              balanceRemaining: 100,
              currency: 'USD',
              product_productKey: 1,
              participation_parKey: null,
              account_accountKey: 1,
              origin: 'product',
              originLabel: 'Producto',
              description: 'Mensualidad',
              allocations: [],
            },
          ],
          payments: [
            {
              paymentKey: 5,
              paymentAmount: 54.27,
              originalAmount: 50,
              paymentDate: '2026-12-05T12:00:00Z',
              bolivarExchange: 1.0854,
              vesEquivalent: null,
              transmitter: 'Carlos Mendoza',
              receptor: 'Club Tamanaco',
              badge: 'EUR',
              paymentMethod_payMetKey: 2,
              paymentMethodName: 'Efectivo',
              account_accountKey: 1,
              allocatedAmount: 54.27,
              unallocatedAmount: 0,
              allocations: [],
            },
          ],
        }),
      ),
      getProducts: vi.fn().mockReturnValue(of([])),
      getPaymentMethods: vi.fn().mockReturnValue(
        of([{ payMetKey: 2, typeMethod: 'Pago Móvil' }]),
      ),
      getAvailableParticipations: vi.fn().mockReturnValue(of([])),
      createPayment: vi.fn().mockReturnValue(of({})),
      updatePayment: vi.fn().mockReturnValue(of({})),
    };

    const authMock = {
      hasPermission: (slug: string) =>
        ['payments:read', 'payments:create', 'payments:update', 'payments:delete'].includes(slug),
    };

    await TestBed.configureTestingModule({
      imports: [AccountDetails],
      providers: [
        provideRouter([]),
        { provide: FinancesService, useValue: financesServiceMock },
        { provide: AuthService, useValue: authMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AccountDetails);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('accountKey', '1');
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('locks rate at 1 in USD, unlocks for VES/EUR, and previews converted USD amount', () => {
    component.openPanel('payment');
    expect(component.paymentForm.controls.badge.value).toBe('USD');
    expect(component.paymentForm.controls.bolivarExchange.disabled).toBe(true);
    expect(component.paymentForm.controls.bolivarExchange.value).toBe(1);

    component.paymentForm.controls.badge.setValue('VES');
    component.onBadgeChange();
    expect(component.paymentForm.controls.bolivarExchange.enabled).toBe(true);
    expect(component.paymentForm.controls.bolivarExchange.value).toBe(0);

    component.paymentForm.patchValue({ originalAmount: 2625, bolivarExchange: 52.5 });
    expect(component.convertedUsdPreview).toBe(50);
    expect(component.isConvertedAmountTooLow).toBe(false);
  });

  it('validates manual allocations against converted USD amount, not originalAmount', () => {
    component.openPanel('payment');
    component.paymentForm.patchValue({
      badge: 'VES',
      originalAmount: 2625,
      paymentDate: '2026-12-10',
    });
    component.onBadgeChange();
    component.paymentForm.controls.bolivarExchange.setValue(52.5);

    component.allocationMode.set('MANUAL');
    component.setManualAllocation(1, '60');
    expect(component.manualCreditSurplus).toBe(0);

    component.submitPayment();
    expect(component.modalError()).toContain('$50.00 USD');
    expect(financesServiceMock.createPayment).not.toHaveBeenCalled();

    component.setManualAllocation(1, '40');
    expect(component.manualCreditSurplus).toBe(10);
    component.submitPayment();
    expect(financesServiceMock.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        originalAmount: 2625,
        badge: 'VES',
        bolivarExchange: 52.5,
        allocations: [{ chargeKey: 1, amountApplied: 40 }],
      }),
    );
  });

  it('preloads originalAmount and 4-decimal rate when editing an existing EUR payment', () => {
    const eurPayment = component.account()!.payments[0];
    component.startEditPayment(eurPayment);

    expect(component.paymentForm.controls.badge.value).toBe('EUR');
    expect(component.paymentForm.controls.originalAmount.value).toBe(50);
    expect(component.paymentForm.controls.bolivarExchange.value).toBe(1.0854);
    expect(component.paymentForm.controls.bolivarExchange.enabled).toBe(true);
    expect(component.convertedUsdPreview).toBe(54.27);
  });

  it('renders received amount, 4-dec rate, and accounting USD amount in payments tab', () => {
    component.activeTab.set('payments');
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('€50.00');
    expect(text).toContain('1.0854');
    expect(text).toContain('$54.27');
  });
});
