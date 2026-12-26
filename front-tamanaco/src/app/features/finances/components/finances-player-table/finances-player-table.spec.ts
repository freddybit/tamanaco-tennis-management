import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { FinancesPlayerTable } from './finances-player-table';
import type { FinanceAccountListItem } from '../../../../shared/models/finance.model';

describe('FinancesPlayerTable (SPEC-018)', () => {
  let component: FinancesPlayerTable;
  let fixture: ComponentFixture<FinancesPlayerTable>;
  let router: Router;

  const sampleAccounts: FinanceAccountListItem[] = [
    {
      accountKey: 7,
      accountNumber: 100007,
      statusAccount: 'ACTIVE',
      balance: -45,
      creditLimit: 0,
      availableCredit: 0,
      currency: 'USD',
      lastPaymentDate: '2026-12-01T00:00:00Z',
      lastChargeDate: '2026-12-10T00:00:00Z',
      player: {
        profileKey: 7,
        fullName: 'Alejandro Torres',
        docNumber: '26880109',
        docType: 'V',
        clubs: ['Club Tamanaco'],
      },
      delinquencyStatus: 'Moroso',
      openChargesCount: 2,
      totalCharged: 45,
      totalPaid: 0,
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FinancesPlayerTable],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(FinancesPlayerTable);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    fixture.componentRef.setInput('accounts', sampleAccounts);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('renders financial account columns and delinquency badge without errors', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Alejandro Torres');
    expect(text).toContain('#100007');
    expect(text).toContain('Moroso');
    expect(text).toContain('-$45.00');
  });

  it('navigates to account details page using Angular Router', () => {
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    component.viewAccount(7);
    expect(navSpy).toHaveBeenCalledWith(['/backoffice/finances/accounts', 7]);
  });
});
