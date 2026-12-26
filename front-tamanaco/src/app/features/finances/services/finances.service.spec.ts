import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { FinancesService } from './finances.service';

describe('FinancesService (SPEC-018)', () => {
  let service: FinancesService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FinancesService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches summary, accounts, and player self account from /finances endpoints', () => {
    service.getSummary().subscribe();
    httpMock.expectOne(`${environment.apiUrl}/finances/summary`).flush({});

    service.getAccounts({ status: 'Moroso' }).subscribe();
    const accReq = httpMock.expectOne(
      `${environment.apiUrl}/finances/accounts?status=Moroso`,
    );
    expect(accReq.request.method).toBe('GET');
    accReq.flush([]);

    service.getMyAccount().subscribe();
    httpMock.expectOne(`${environment.apiUrl}/finances/my-account`).flush({});
  });

  it('posts charges and payments to /charges and /payments endpoints', () => {
    service.createCharge({ account_accountKey: 1, product_productKey: 2, chargeAmount: 35 }).subscribe();
    const cReq = httpMock.expectOne(`${environment.apiUrl}/charges`);
    expect(cReq.request.method).toBe('POST');
    expect(cReq.request.body.chargeAmount).toBe(35);
    cReq.flush({});

    service
      .createPayment({
        account_accountKey: 1,
        paymentMethod_payMetKey: 1,
        originalAmount: 2625,
        badge: 'VES',
        bolivarExchange: 52.5,
        transmitter: 'Carlos',
        receptor: 'Club',
      })
      .subscribe();
    const pReq = httpMock.expectOne(`${environment.apiUrl}/payments`);
    expect(pReq.request.method).toBe('POST');
    expect(pReq.request.body.originalAmount).toBe(2625);
    expect(pReq.request.body.badge).toBe('VES');
    pReq.flush({});
  });

  it('SPEC-025: requests charges, exports, and self statements with proper params and blob responseType', () => {
    service.getCharges({ origin: 'doubles', chargeStatus: 'PENDING' }).subscribe();
    const chReq = httpMock.expectOne(
      `${environment.apiUrl}/charges?chargeStatus=PENDING&origin=doubles`,
    );
    expect(chReq.request.method).toBe('GET');
    chReq.flush([]);

    service.exportCharges('xlsx', { origin: 'doubles', fromDate: '2026-12-01' }).subscribe();
    const exChReq = httpMock.expectOne(
      `${environment.apiUrl}/charges/export?origin=doubles&fromDate=2026-12-01&format=xlsx`,
    );
    expect(exChReq.request.responseType).toBe('blob');
    exChReq.flush(new Blob());

    service.exportPayments('csv', { accountKey: 5, badge: 'VES' }).subscribe();
    const exPayReq = httpMock.expectOne(
      `${environment.apiUrl}/payments/export?accountKey=5&badge=VES&format=csv`,
    );
    expect(exPayReq.request.responseType).toBe('blob');
    exPayReq.flush(new Blob());

    service.getMyStatement({ fromDate: '2026-12-01', toDate: '2026-12-31' }).subscribe();
    const stmtReq = httpMock.expectOne(
      `${environment.apiUrl}/finances/my-account/statement?fromDate=2026-12-01&toDate=2026-12-31`,
    );
    expect(stmtReq.request.params.has('playerKey')).toBe(false);
    expect(stmtReq.request.params.has('accountKey')).toBe(false);
    stmtReq.flush({});

    service.exportMyStatement('pdf', { fromDate: '2026-12-01' }).subscribe();
    const exSelfReq = httpMock.expectOne(
      `${environment.apiUrl}/finances/my-account/statement/export?fromDate=2026-12-01&format=pdf`,
    );
    expect(exSelfReq.request.responseType).toBe('blob');
    expect(exSelfReq.request.params.has('playerKey')).toBe(false);
    expect(exSelfReq.request.params.has('accountKey')).toBe(false);
    exSelfReq.flush(new Blob());

    service.exportAccountStatement(5, 'pdf').subscribe();
    const exAccReq = httpMock.expectOne(
      `${environment.apiUrl}/finances/accounts/5/statement/export?format=pdf`,
    );
    expect(exAccReq.request.responseType).toBe('blob');
    exAccReq.flush(new Blob());
  });
});
