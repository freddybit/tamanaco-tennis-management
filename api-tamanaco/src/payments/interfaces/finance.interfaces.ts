export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type DelinquencyStatus = 'Al día' | 'Moroso';
export type ChargeStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELLED';
export type ChargeOriginType = 'product' | 'tournament_singles' | 'tournament_doubles';
export type CurrencyBadge = 'USD' | 'VES' | 'EUR';

export interface PlayerBriefDto {
  profileKey: number;
  fullName: string;
  docNumber: string | null;
  docType: string | null;
  clubs: string[];
}

export interface PaymentAllocationSummaryDto {
  paymentAllocationKey: number;
  amountApplied: number;
  payment_paymentKey: number;
  charge_chargeKey: number;
  paymentDate?: Date;
  badge?: string;
  originalAmount?: number;
  bolivarExchange?: number;
  paymentMethodName?: string | null;
  chargeDescription?: string | null;
}

export interface ChargeDetailDto {
  chargeKey: number;
  chargeAmount: number;
  chargeDate: Date;
  chargeStatus: ChargeStatus;
  paidAmount: number;
  balanceRemaining: number;
  currency: string;
  product_productKey: number | null;
  participation_parKey: number | null;
  account_accountKey: number;
  origin: 'product' | 'participation';
  originType: ChargeOriginType;
  originLabel: string;
  isDoublesSplit: boolean;
  description: string;
  productBasePrice?: number | null;
  accountNumber?: number;
  allocations: PaymentAllocationSummaryDto[];
  player?: PlayerBriefDto;
}

export interface PaymentDetailDto {
  paymentKey: number;
  paymentAmount: number;
  originalAmount: number;
  paymentDate: Date;
  bolivarExchange: number;
  vesEquivalent: number | null;
  transmitter: string;
  receptor: string;
  badge: string;
  paymentMethod_payMetKey: number;
  paymentMethodName: string | null;
  account_accountKey: number;
  accountNumber?: number;
  allocatedAmount: number;
  unallocatedAmount: number;
  allocations: PaymentAllocationSummaryDto[];
  player?: PlayerBriefDto;
}

export interface AccountSummaryDto {
  accountKey: number;
  accountNumber: number;
  statusAccount: AccountStatus | string;
  balance: number;
  creditLimit: number;
  availableCredit: number;
  currency: string;
  lastPaymentDate: Date;
  lastChargeDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  player_profileKey: number;
}

export interface FinancesSummaryDto {
  totalReceivable: number;
  totalCreditBalance: number;
  totalCollected: number;
  delinquentPlayersCount: number;
  upToDatePlayersCount: number;
  totalAccountsCount: number;
  openChargesCount: number;
  currency: 'USD';
}

export interface FinanceAccountListItemDto {
  accountKey: number;
  accountNumber: number;
  statusAccount: AccountStatus | string;
  balance: number;
  creditLimit: number;
  availableCredit: number;
  currency: string;
  lastPaymentDate: Date;
  lastChargeDate: Date | null;
  player: PlayerBriefDto;
  delinquencyStatus: DelinquencyStatus;
  openChargesCount: number;
  totalCharged: number;
  totalPaid: number;
}

export interface FinanceAccountDetailDto extends FinanceAccountListItemDto {
  createdAt: Date;
  updatedAt: Date;
  charges: ChargeDetailDto[];
  payments: PaymentDetailDto[];
}

export interface PlayerSelfAccountDto {
  account: AccountSummaryDto;
  player: PlayerBriefDto;
  delinquencyStatus: DelinquencyStatus;
  totalPending: number;
  pendingCharges: ChargeDetailDto[];
  completedCharges: ChargeDetailDto[];
  payments: PaymentDetailDto[];
}

export interface AccountMovementDto {
  date: Date;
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

export interface StatementPeriodSummaryDto {
  fromDate: string | null;
  toDate: string | null;
  openingBalance: number;
  closingBalance: number;
  totalChargesInPeriod: number;
  totalPaymentsInPeriod: number;
  cancelledChargesCount: number;
}

export interface PlayerAccountStatementDto {
  generatedAt: Date;
  account: AccountSummaryDto;
  player: PlayerBriefDto;
  delinquencyStatus: DelinquencyStatus;
  totalPending: number;
  period: StatementPeriodSummaryDto;
  charges: ChargeDetailDto[];
  payments: PaymentDetailDto[];
  movements: AccountMovementDto[];
}

export interface AvailableParticipationDto {
  partKey: number;
  tournamentName: string;
  tournamentAmount: number;
  startDate: Date | null;
}

export interface LedgerMutationResultDto {
  message: string;
  accountBalance: number;
  delinquencyStatus: DelinquencyStatus;
}
