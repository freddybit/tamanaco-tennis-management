import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { ManageCharges } from './manage-charges';

describe('ManageCharges (SPEC-025)', () => {
  let component: ManageCharges;
  let fixture: ComponentFixture<ManageCharges>;
  let financesServiceMock: {
    getCharges: ReturnType<typeof vi.fn>;
    getAccounts: ReturnType<typeof vi.fn>;
    exportCharges: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    financesServiceMock = {
      getCharges: vi.fn().mockReturnValue(
        of([
          {
            chargeKey: 1,
            chargeAmount: 25,
            chargeDate: '2026-12-05T12:00:00Z',
            chargeStatus: 'PENDING',
            paidAmount: 0,
            balanceRemaining: 25,
            currency: 'USD',
            product_productKey: null,
            participation_parKey: 9,
            account_accountKey: 1,
            origin: 'participation',
            originType: 'tournament_doubles',
            originLabel: 'Torneo Dobles (50/50)',
            isDoublesSplit: true,
            description: 'Inscripción Copa Dobles',
            allocations: [],
            player: { profileKey: 10, fullName: 'Carlos Mendoza', docNumber: '28100201', docType: 'V', clubs: [] },
          },
          {
            chargeKey: 2,
            chargeAmount: 50,
            chargeDate: '2026-12-06T12:00:00Z',
            chargeStatus: 'CANCELLED',
            paidAmount: 0,
            balanceRemaining: 0,
            currency: 'USD',
            product_productKey: 1,
            participation_parKey: null,
            account_accountKey: 1,
            origin: 'product',
            originLabel: 'Producto',
            description: 'Cargo anulado',
            allocations: [],
            player: { profileKey: 10, fullName: 'Carlos Mendoza', docNumber: '28100201', docType: 'V', clubs: [] },
          },
        ]),
      ),
      getAccounts: vi.fn().mockReturnValue(of([])),
      exportCharges: vi.fn().mockReturnValue(
        of(
          new HttpResponse({
            body: new Blob(['csv'], { type: 'text/csv' }),
            headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="cargos.csv"' }),
          }),
        ),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [ManageCharges],
      providers: [
        provideRouter([]),
        { provide: FinancesService, useValue: financesServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ManageCharges);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('computes net summary excluding cancelled charges and displays Doubles 50/50 badge', () => {
    expect(component.summary().totalCount).toBe(2);
    expect(component.summary().cancelledCount).toBe(1);
    expect(component.summary().activeAmount).toBe(25);
    expect(fixture.nativeElement.textContent).toContain('Torneo Dobles (50/50)');
  });

  it('exports using the currently applied filters', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    component.filterForm.patchValue({ origin: 'doubles' });
    component.applyFilters();
    component.exportFile('xlsx');

    expect(financesServiceMock.getCharges).toHaveBeenLastCalledWith(
      expect.objectContaining({ origin: 'doubles' }),
    );
    expect(financesServiceMock.exportCharges).toHaveBeenCalledWith(
      'xlsx',
      expect.objectContaining({ origin: 'doubles' }),
    );
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock');

    createSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it('decodes Blob error message when export fails', async () => {
    const errBlob = new Blob([JSON.stringify({ message: 'Supera 10.000 filas' })], {
      type: 'application/json',
    });
    financesServiceMock.exportCharges.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ error: errBlob, status: 400 })),
    );
    component.exportFile('csv');
    await new Promise((r) => setTimeout(r, 20));
    fixture.detectChanges();
    expect(component.exportError()).toBe('Supera 10.000 filas');
    expect(component.isExporting()).toBe(false);
  });
});
