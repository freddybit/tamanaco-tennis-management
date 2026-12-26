import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { TournamentsService } from '../../../tournaments/services/tournaments.service';
import { PlayerSelfProfile } from './player-self-profile';

describe('PlayerSelfProfile (SPEC-018)', () => {
  let component: PlayerSelfProfile;
  let fixture: ComponentFixture<PlayerSelfProfile>;
  let logoutSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    logoutSpy = vi.fn();
    const mockFinancesService = {
      getMyAccount: vi.fn().mockReturnValue(
        of({
          account: {
            accountKey: 1,
            accountNumber: 100010,
            statusAccount: 'ACTIVE',
            balance: -15,
            creditLimit: 0,
            availableCredit: 0,
            currency: 'USD',
            lastPaymentDate: '2026-12-01T00:00:00Z',
            lastChargeDate: '2026-12-05T00:00:00Z',
            createdAt: '2026-11-01T00:00:00Z',
            updatedAt: '2026-12-05T00:00:00Z',
            player_profileKey: 10,
          },
          player: {
            profileKey: 10,
            fullName: 'Carlos Mendoza',
            docNumber: '28100201',
            docType: 'V',
            clubs: ['Club Tamanaco'],
          },
          delinquencyStatus: 'Moroso',
          totalPending: 15,
          pendingCharges: [
            {
              chargeKey: 2,
              chargeAmount: 15,
              chargeDate: '2026-12-05T00:00:00Z',
              chargeStatus: 'PENDING',
              paidAmount: 0,
              balanceRemaining: 15,
              currency: 'USD',
              product_productKey: 1,
              participation_parKey: null,
              account_accountKey: 1,
              origin: 'product',
              description: 'Pelotas Babolat',
              allocations: [],
            },
          ],
          completedCharges: [
            {
              chargeKey: 1,
              chargeAmount: 30,
              chargeDate: '2026-12-01T00:00:00Z',
              chargeStatus: 'PAID',
              paidAmount: 30,
              balanceRemaining: 0,
              currency: 'USD',
              product_productKey: 2,
              participation_parKey: null,
              account_accountKey: 1,
              origin: 'product',
              description: 'Alquiler de cancha',
              allocations: [
                {
                  paymentAllocationKey: 1,
                  amountApplied: 30,
                  payment_paymentKey: 1,
                  charge_chargeKey: 1,
                  badge: 'VES',
                  bolivarExchange: 52.5,
                  paymentMethodName: 'Pago Móvil',
                },
              ],
            },
          ],
          payments: [],
        }),
      ),
    };

    const mockAuthService = {
      displayName: signal('Carlos Mendoza'),
      logout: logoutSpy,
    };

    const mockTournamentsService = {
      getMyTournaments: vi.fn().mockReturnValue(
        of([
          {
            tourKey: 10,
            tourName: 'Copa Tamanaco',
            tourDescription: null,
            status: 'IN_PROGRESS',
            modality: 'SINGLES',
            startDate: null,
            endDate: null,
            categoryName: '1ra',
            myParticipationKey: 5,
            myLabel: 'Carlos Mendoza',
            stages: [],
            links: [],
            standings: [],
          },
        ]),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [PlayerSelfProfile],
      providers: [
        { provide: FinancesService, useValue: mockFinancesService },
        { provide: TournamentsService, useValue: mockTournamentsService },
        { provide: AuthService, useValue: mockAuthService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PlayerSelfProfile);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('displays player pending charges and switches to completed charges tab', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Carlos Mendoza');
    expect(el.textContent).toContain('Pelotas Babolat');
    expect(el.textContent).not.toContain('Alquiler de cancha');

    component.activeTab.set('completed');
    fixture.detectChanges();
    expect(el.textContent).toContain('Alquiler de cancha');
    expect(el.textContent).toContain('Pago Móvil');
  });

  it('invokes logout when clicking Cerrar sesión', () => {
    const btn = (fixture.nativeElement as HTMLElement).querySelector('.btn-logout') as HTMLButtonElement;
    btn.click();
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });

  it('loads and displays Mis Torneos in read-only tab', () => {
    component.openTournamentsTab();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Copa Tamanaco');
    expect(el.textContent).not.toContain('Guardar resultado');
  });
});
