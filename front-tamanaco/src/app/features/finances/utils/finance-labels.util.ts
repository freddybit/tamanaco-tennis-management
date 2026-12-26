import type { ChargeDetail, ChargeStatus } from '../../../shared/models/finance.model';

export function chargeStatusLabel(status: ChargeStatus | string): string {
  switch (status) {
    case 'PENDING':
      return 'Pendiente';
    case 'PARTIAL':
      return 'Abonado';
    case 'PAID':
      return 'Pagado';
    case 'CANCELLED':
      return 'Anulado';
    default:
      return status;
  }
}

export function accountStatusLabel(status: string): string {
  switch (status) {
    case 'ACTIVE':
      return 'Activa';
    case 'SUSPENDED':
      return 'Suspendida';
    case 'CLOSED':
      return 'Cerrada';
    default:
      return status;
  }
}

export function getInitials(fullName: string | null | undefined): string {
  if (!fullName?.trim()) return 'CT';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function chargeProgressPercent(charge: Pick<ChargeDetail, 'chargeAmount' | 'paidAmount'>): number {
  const total = Number(charge.chargeAmount ?? 0);
  if (!Number.isFinite(total) || total <= 0) return 0;
  const pct = (Number(charge.paidAmount ?? 0) / total) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}
