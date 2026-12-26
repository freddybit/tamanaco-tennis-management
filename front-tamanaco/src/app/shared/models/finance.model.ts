export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type DelinquencyStatus = 'Al día' | 'Moroso';
export type ChargeStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELLED';
export type CurrencyBadge = 'USD' | 'VES' | 'EUR';

export interface ProductItem {
  productKey: number;
  productDescription: string;
  productObservation: string | null;
  productDate: string;
  productPrice: number;
}

export interface CreateProductPayload {
  productDescription: string;
  productObservation?: string | null;
  productDate?: string;
  productPrice: number;
}

export type UpdateProductPayload = Partial<CreateProductPayload>;

export interface PaymentMethodItem {
  payMetKey: number;
  typeMethod: string;
}

export interface PlayerBrief {
  profileKey: number;
  fullName: string;
  docNumber: string | null;
  docType: string | null;
  clubs: string[];
}

export interface PaymentAllocationSummary {
  paymentAllocationKey: number;
  amountApplied: number;
  payment_paymentKey: number;
  charge_chargeKey: number;
  paymentDate?: string;
  badge?: string;
  bolivarExchange?: number;
  paymentMethodName?: string | null;
  chargeDescription?: string | null;
}

export interface ChargeDetail {
  chargeKey: number;
  chargeAmount: number;
  chargeDate: string;
  chargeStatus: ChargeStatus;
  paidAmount: number;
  balanceRemaining: number;
  currency: string;
  product_productKey: number | null;
  participation_parKey: number | null;
  account_accountKey: number;
  origin: 'product' | 'participation';
  description: string;
  productBasePrice?: number | null;
  allocations: PaymentAllocationSummary[];
  player?: PlayerBrief;
}

export interface PaymentDetail {
  paymentKey: number;
  paymentAmount: number;
  paymentDate: string;
  bolivarExchange: number;
  transmitter: string;
  receptor: string;
  badge: CurrencyBadge | string;
  paymentMethod_payMetKey: number;
  paymentMethodName: string | null;
  account_accountKey: number;
  allocatedAmount: number;
  unallocatedAmount: number;
  allocations: PaymentAllocationSummary[];
  player?: PlayerBrief;
}

export interface AccountSummary {
  accountKey: number;
  accountNumber: number;
  statusAccount: AccountStatus | string;
  balance: number;
  creditLimit: number;
  availableCredit: number;
  currency: string;
  lastPaymentDate: string;
  lastChargeDate: string | null;
  createdAt: string;
  updatedAt: string;
  player_profileKey: number;
}

export interface FinancesSummary {
  totalReceivable: number;
  totalCreditBalance: number;
  totalCollected: number;
  delinquentPlayersCount: number;
  upToDatePlayersCount: number;
  totalAccountsCount: number;
  openChargesCount: number;
  currency: 'USD';
}

export interface FinanceAccountListItem {
  accountKey: number;
  accountNumber: number;
  statusAccount: AccountStatus | string;
  balance: number;
  creditLimit: number;
  availableCredit: number;
  currency: string;
  lastPaymentDate: string;
  lastChargeDate: string | null;
  player: PlayerBrief;
  delinquencyStatus: DelinquencyStatus;
  openChargesCount: number;
  totalCharged: number;
  totalPaid: number;
}

export interface FinanceAccountDetail extends FinanceAccountListItem {
  createdAt: string;
  updatedAt: string;
  charges: ChargeDetail[];
  payments: PaymentDetail[];
}

export interface PlayerSelfAccount {
  account: AccountSummary;
  player: PlayerBrief;
  delinquencyStatus: DelinquencyStatus;
  totalPending: number;
  pendingCharges: ChargeDetail[];
  completedCharges: ChargeDetail[];
  payments: PaymentDetail[];
}

export interface AvailableParticipation {
  partKey: number;
  tournamentName: string;
  tournamentAmount: number;
  startDate: string | null;
}

export interface CreateChargePayload {
  account_accountKey: number;
  product_productKey?: number;
  participation_parKey?: number;
  chargeAmount?: number;
  chargeDate?: string;
}

export interface UpdateChargePayload {
  chargeAmount?: number;
  chargeDate?: string;
  chargeStatus?: 'CANCELLED';
}

export interface PaymentAllocationInput {
  chargeKey: number;
  amountApplied: number;
}

export interface CreatePaymentPayload {
  account_accountKey: number;
  paymentMethod_payMetKey: number;
  paymentAmount: number;
  bolivarExchange: number;
  badge: CurrencyBadge;
  transmitter: string;
  receptor: string;
  paymentDate?: string;
  allocations?: PaymentAllocationInput[];
}

export type UpdatePaymentPayload = Partial<Omit<CreatePaymentPayload, 'account_accountKey'>>;

export interface UpdateFinanceAccountPayload {
  creditLimit?: number;
  statusAccount?: AccountStatus;
}

export interface LedgerMutationResult {
  message: string;
  accountBalance: number;
  delinquencyStatus: DelinquencyStatus;
}
