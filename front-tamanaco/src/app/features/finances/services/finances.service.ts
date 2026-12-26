import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type {
  AvailableParticipation,
  ChargeDetail,
  CreateChargePayload,
  CreatePaymentPayload,
  CreateProductPayload,
  FinanceAccountDetail,
  FinanceAccountListItem,
  FinancesSummary,
  LedgerMutationResult,
  PaymentDetail,
  PaymentMethodItem,
  PlayerSelfAccount,
  ProductItem,
  UpdateChargePayload,
  UpdateFinanceAccountPayload,
  UpdatePaymentPayload,
  UpdateProductPayload,
} from '../../../shared/models/finance.model';

@Injectable({
  providedIn: 'root',
})
export class FinancesService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  // --- Summary & Accounts ---
  getSummary(): Observable<FinancesSummary> {
    return this.http.get<FinancesSummary>(`${this.apiUrl}/finances/summary`);
  }

  getAccounts(filters?: { status?: string; search?: string }): Observable<FinanceAccountListItem[]> {
    let params = new HttpParams();
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.search) params = params.set('search', filters.search);
    return this.http.get<FinanceAccountListItem[]>(`${this.apiUrl}/finances/accounts`, { params });
  }

  getAccountById(accountKey: number): Observable<FinanceAccountDetail> {
    return this.http.get<FinanceAccountDetail>(`${this.apiUrl}/finances/accounts/${accountKey}`);
  }

  getMyAccount(): Observable<PlayerSelfAccount> {
    return this.http.get<PlayerSelfAccount>(`${this.apiUrl}/finances/my-account`);
  }

  getAvailableParticipations(accountKey: number): Observable<AvailableParticipation[]> {
    return this.http.get<AvailableParticipation[]>(
      `${this.apiUrl}/finances/accounts/${accountKey}/available-participations`,
    );
  }

  updateAccount(
    accountKey: number,
    payload: UpdateFinanceAccountPayload,
  ): Observable<FinanceAccountDetail> {
    return this.http.patch<FinanceAccountDetail>(
      `${this.apiUrl}/finances/accounts/${accountKey}`,
      payload,
    );
  }

  // --- Products ---
  getProducts(): Observable<ProductItem[]> {
    return this.http.get<ProductItem[]>(`${this.apiUrl}/products`);
  }

  getProductById(productKey: number): Observable<ProductItem> {
    return this.http.get<ProductItem>(`${this.apiUrl}/products/${productKey}`);
  }

  createProduct(payload: CreateProductPayload): Observable<ProductItem> {
    return this.http.post<ProductItem>(`${this.apiUrl}/products`, payload);
  }

  updateProduct(productKey: number, payload: UpdateProductPayload): Observable<ProductItem> {
    return this.http.patch<ProductItem>(`${this.apiUrl}/products/${productKey}`, payload);
  }

  deleteProduct(productKey: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(`${this.apiUrl}/products/${productKey}`);
  }

  // --- Payment Methods ---
  getPaymentMethods(): Observable<PaymentMethodItem[]> {
    return this.http.get<PaymentMethodItem[]>(`${this.apiUrl}/payment-methods`);
  }

  // --- Charges ---
  createCharge(payload: CreateChargePayload): Observable<ChargeDetail> {
    return this.http.post<ChargeDetail>(`${this.apiUrl}/charges`, payload);
  }

  updateCharge(chargeKey: number, payload: UpdateChargePayload): Observable<ChargeDetail> {
    return this.http.patch<ChargeDetail>(`${this.apiUrl}/charges/${chargeKey}`, payload);
  }

  deleteCharge(chargeKey: number): Observable<LedgerMutationResult> {
    return this.http.delete<LedgerMutationResult>(`${this.apiUrl}/charges/${chargeKey}`);
  }

  // --- Payments ---
  getPayments(filters?: {
    accountKey?: number;
    paymentMethodKey?: number;
    badge?: string;
    fromDate?: string;
    toDate?: string;
  }): Observable<PaymentDetail[]> {
    let params = new HttpParams();
    if (filters?.accountKey) params = params.set('accountKey', String(filters.accountKey));
    if (filters?.paymentMethodKey) {
      params = params.set('paymentMethodKey', String(filters.paymentMethodKey));
    }
    if (filters?.badge) params = params.set('badge', filters.badge);
    if (filters?.fromDate) params = params.set('fromDate', filters.fromDate);
    if (filters?.toDate) params = params.set('toDate', filters.toDate);
    return this.http.get<PaymentDetail[]>(`${this.apiUrl}/payments`, { params });
  }

  createPayment(payload: CreatePaymentPayload): Observable<PaymentDetail> {
    return this.http.post<PaymentDetail>(`${this.apiUrl}/payments`, payload);
  }

  updatePayment(paymentKey: number, payload: UpdatePaymentPayload): Observable<PaymentDetail> {
    return this.http.patch<PaymentDetail>(`${this.apiUrl}/payments/${paymentKey}`, payload);
  }

  deletePayment(paymentKey: number): Observable<LedgerMutationResult> {
    return this.http.delete<LedgerMutationResult>(`${this.apiUrl}/payments/${paymentKey}`);
  }
}
