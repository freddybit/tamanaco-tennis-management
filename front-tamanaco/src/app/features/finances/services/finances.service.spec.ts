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
        paymentAmount: 50,
        badge: 'VES',
        bolivarExchange: 52.5,
        transmitter: 'Carlos',
        receptor: 'Club',
      })
      .subscribe();
    const pReq = httpMock.expectOne(`${environment.apiUrl}/payments`);
    expect(pReq.request.method).toBe('POST');
    expect(pReq.request.body.badge).toBe('VES');
    pReq.flush({});
  });
});
