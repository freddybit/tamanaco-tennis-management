export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type DelinquencyStatus = 'Al día' | 'Moroso';
export type ChargeStatus = 'PENDING' | 'PARTIAL' | 'PAID' | 'CANCELLED';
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
  description: string;
  productBasePrice?: number | null;
  allocations: PaymentAllocationSummaryDto[];
  player?: PlayerBriefDto;
}

export interface PaymentDetailDto {
  paymentKey: number;
  paymentAmount: number;
  paymentDate: Date;
  bolivarExchange: number;
  transmitter: string;
  receptor: string;
  badge: string;
  paymentMethod_payMetKey: number;
  paymentMethodName: string | null;
  account_accountKey: number;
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
