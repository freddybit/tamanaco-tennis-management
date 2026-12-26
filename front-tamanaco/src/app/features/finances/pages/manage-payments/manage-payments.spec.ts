import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { ManagePayments } from './manage-payments';

describe('ManagePayments (SPEC-025)', () => {
  let component: ManagePayments;
  let fixture: ComponentFixture<ManagePayments>;
  let financesServiceMock: {
    getPayments: ReturnType<typeof vi.fn>;
    getPaymentMethods: ReturnType<typeof vi.fn>;
    getAccounts: ReturnType<typeof vi.fn>;
    exportPayments: ReturnType<typeof vi.fn>;
    createPayment: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    financesServiceMock = {
      getPayments: vi.fn().mockReturnValue(
        of([
          {
            paymentKey: 1,
            paymentAmount: 50,
            originalAmount: 2625,
            paymentDate: '2026-12-05T12:00:00Z',
            bolivarExchange: 52.5,
            vesEquivalent: 2625,
            transmitter: 'Carlos',
            receptor: 'Club',
            badge: 'VES',
            paymentMethod_payMetKey: 2,
            paymentMethodName: 'Pago Móvil',
            account_accountKey: 1,
            allocatedAmount: 50,
            unallocatedAmount: 0,
            allocations: [],
          },
        ]),
      ),
      getPaymentMethods: vi.fn().mockReturnValue(of([{ payMetKey: 2, typeMethod: 'Pago Móvil' }])),
      getAccounts: vi.fn().mockReturnValue(
        of([
          {
            accountKey: 1,
            accountNumber: 100010,
            statusAccount: 'ACTIVE',
            balance: 0,
            creditLimit: 0,
            availableCredit: 0,
            currency: 'USD',
            lastPaymentDate: '2026-12-05T12:00:00Z',
            lastChargeDate: null,
            player: { profileKey: 10, fullName: 'Carlos Mendoza', docNumber: '28100201', docType: 'V', clubs: [] },
            delinquencyStatus: 'Al día',
            openChargesCount: 0,
            totalCharged: 50,
            totalPaid: 50,
          },
        ]),
      ),
      exportPayments: vi.fn().mockReturnValue(
        of(
          new HttpResponse({
            body: new Blob(['csv'], { type: 'text/csv' }),
            headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="pagos.csv"' }),
          }),
        ),
      ),
      createPayment: vi.fn().mockReturnValue(of({})),
    };

    const authMock = {
      hasPermission: (slug: string) =>
        slug === 'payments:read' || slug === 'payments:create',
    };

    await TestBed.configureTestingModule({
      imports: [ManagePayments],
      providers: [
        provideRouter([]),
        { provide: FinancesService, useValue: financesServiceMock },
        { provide: AuthService, useValue: authMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ManagePayments);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('SPEC-026: displays received amount, 4-dec rate, USD amount, and exports with filters', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Bs. 2,625.00');
    expect(text).toContain('52.5000');
    expect(text).toContain('$50.00');

    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    component.filterForm.patchValue({ accountKey: '1', badge: 'VES' });
    component.applyFilters();
    component.exportFile('csv');

    expect(financesServiceMock.getPayments).toHaveBeenLastCalledWith(
      expect.objectContaining({ accountKey: 1, badge: 'VES' }),
    );
    expect(financesServiceMock.exportPayments).toHaveBeenCalledWith(
      'csv',
      expect.objectContaining({ accountKey: 1, badge: 'VES' }),
    );
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock');

    createSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it('SPEC-026: blocks submission below $0.01 USD and submits EUR payment with 4-decimal rate', () => {
    component.openCreateModal();
    expect(component.paymentForm.controls.bolivarExchange.disabled).toBe(true);

    component.paymentForm.patchValue({
      account_accountKey: 1,
      paymentMethod_payMetKey: 2,
      badge: 'VES',
      originalAmount: 0.1,
      transmitter: 'Carlos',
      receptor: 'Club Tamanaco',
      paymentDate: '2026-12-10',
    });
    component.onBadgeChange();
    component.paymentForm.controls.bolivarExchange.setValue(50);
    expect(component.isConvertedAmountTooLow).toBe(true);
    component.submitPayment();
    expect(financesServiceMock.createPayment).not.toHaveBeenCalled();

    component.paymentForm.patchValue({ badge: 'EUR', originalAmount: 50 });
    component.onBadgeChange();
    component.paymentForm.controls.bolivarExchange.setValue(1.0854);
    expect(component.convertedUsdPreview).toBe(54.27);
    component.submitPayment();
    expect(financesServiceMock.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        originalAmount: 50,
        badge: 'EUR',
        bolivarExchange: 1.0854,
      }),
    );
  });
});
