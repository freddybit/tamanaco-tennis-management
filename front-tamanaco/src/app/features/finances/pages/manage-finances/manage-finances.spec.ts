import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { ManageFinances } from './manage-finances';

describe('ManageFinances (SPEC-018)', () => {
  let component: ManageFinances;
  let fixture: ComponentFixture<ManageFinances>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ManageFinances],
      providers: [
        provideRouter([]),
        {
          provide: FinancesService,
          useValue: {
            getSummary: vi.fn().mockReturnValue(
              of({
                totalReceivable: 45,
                totalCreditBalance: 10,
                totalCollected: 120,
                delinquentPlayersCount: 1,
                upToDatePlayersCount: 4,
                totalAccountsCount: 5,
                openChargesCount: 2,
                currency: 'USD',
              }),
            ),
            getAccounts: vi.fn().mockReturnValue(of([])),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ManageFinances);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create and render KPI cards', () => {
    expect(component).toBeTruthy();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Total por cobrar');
  });
});
