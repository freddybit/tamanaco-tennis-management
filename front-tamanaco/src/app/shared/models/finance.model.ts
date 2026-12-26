export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type DelinquencyStatus = 'Al día' | 'Moroso';
export type ChargeStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELLED';
export type ChargeOriginType = 'product' | 'tournament_singles' | 'tournament_doubles';
export type ChargeOriginFilter = 'product' | 'participation' | 'singles' | 'doubles';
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
  originalAmount?: number;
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
  originType?: ChargeOriginType;
  originLabel?: string;
  isDoublesSplit?: boolean;
  description: string;
  productBasePrice?: number | null;
  accountNumber?: number;
  allocations: PaymentAllocationSummary[];
  player?: PlayerBrief;
}

export interface PaymentDetail {
  paymentKey: number;
  paymentAmount: number;
  originalAmount: number;
  paymentDate: string;
  bolivarExchange: number;
  vesEquivalent?: number | null;
  transmitter: string;
  receptor: string;
  badge: CurrencyBadge | string;
  paymentMethod_payMetKey: number;
  paymentMethodName: string | null;
  account_accountKey: number;
  accountNumber?: number;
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

export interface AccountMovement {
  date: string;
  type: 'CHARGE' | 'PAYMENT' | 'CHARGE_CANCELLED';
  reference: string;
  description: string;
  originLabel: string;
  debitUsd: number;
  creditUsd: number;
  originalChargeAmount?: number;
  runningBalance: number;
  status: string;
}

export interface StatementPeriodSummary {
  fromDate: string | null;
  toDate: string | null;
  openingBalance: number;
  closingBalance: number;
  totalChargesInPeriod: number;
  totalPaymentsInPeriod: number;
  cancelledChargesCount: number;
}

export interface PlayerAccountStatement {
  generatedAt: string;
  account: AccountSummary;
  player: PlayerBrief;
  delinquencyStatus: DelinquencyStatus;
  totalPending: number;
  period: StatementPeriodSummary;
  charges: ChargeDetail[];
  payments: PaymentDetail[];
  movements: AccountMovement[];
}

export interface ChargeFilterParams {
  accountKey?: number;
  chargeStatus?: ChargeStatus | '';
  origin?: ChargeOriginFilter | '';
  fromDate?: string;
  toDate?: string;
}

export interface PaymentFilterParams {
  accountKey?: number;
  paymentMethodKey?: number;
  badge?: CurrencyBadge | '';
  fromDate?: string;
  toDate?: string;
}

export interface StatementFilterParams {
  fromDate?: string;
  toDate?: string;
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
  originalAmount: number;
  bolivarExchange?: number;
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
