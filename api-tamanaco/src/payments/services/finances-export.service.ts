import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { ChargeRepository, ChargeFilters } from '../repositories/charge.repository';
import { PaymentRepository, PaymentFilters } from '../repositories/payment.repository';
import { ChargesExportQueryDto } from '../dto/charges-query.dto';
import { PaymentsExportQueryDto } from '../dto/payments-query.dto';
import type {
  ChargeDetailDto,
  PaymentDetailDto,
} from '../interfaces/finance.interfaces';
import { mapChargeDetail, mapPaymentDetail } from '../utils/finance-mapper.util';
import { fromCents, toCents } from '../utils/money.util';
import {
  formatUtcDateDisplay,
  formatUtcDateIso,
  parseDateRange,
} from '../utils/date-range.util';
import {
  buildCsvBuffer,
  CsvColumn,
  sanitizeDownloadFilename,
} from '../utils/csv.util';

export const MAX_EXPORT_ROWS = 10_000;

export interface ExportFileResult {
  buffer: Buffer;
  contentType: string;
  filename: string;
}

const CHARGE_STATUS_LABEL_ES: Record<string, string> = {
  PENDING: 'Pendiente',
  PARTIAL: 'Abonado',
  PAID: 'Pagado',
  CANCELLED: 'Anulado',
};

const HEADER_FILL_COLOR = 'FF041162';
const HEADER_FONT_COLOR = 'FFFFFFFF';
const TOTAL_FILL_COLOR = 'FFEEF2FF';

function formatDocNumber(dto: ChargeDetailDto | PaymentDetailDto): string {
  if (!dto.player?.docNumber) return '';
  return dto.player.docType
    ? `${dto.player.docType}-${dto.player.docNumber}`
    : dto.player.docNumber;
}

function formatChargeAllocationsSummary(charge: ChargeDetailDto): string {
  if (!charge.allocations || charge.allocations.length === 0) return '';
  return charge.allocations
    .map((a) => {
      const method = a.paymentMethodName ? ` (${a.paymentMethodName})` : '';
      return `Pago #${a.payment_paymentKey}${method}: $${a.amountApplied.toFixed(2)}`;
    })
    .join('; ');
}

function formatPaymentAllocationsSummary(payment: PaymentDetailDto): string {
  const parts = (payment.allocations ?? []).map((a) => {
    const desc = a.chargeDescription ? ` (${a.chargeDescription})` : '';
    return `Cargo #${a.charge_chargeKey}${desc}: $${a.amountApplied.toFixed(2)}`;
  });
  if (payment.unallocatedAmount > 0) {
    parts.push(`Saldo a favor: $${payment.unallocatedAmount.toFixed(2)}`);
  }
  return parts.join('; ');
}

function styleHeaderRow(row: ExcelJS.Row): void {
  row.font = { bold: true, color: { argb: HEADER_FONT_COLOR }, size: 11 };
  row.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: HEADER_FILL_COLOR },
  };
  row.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  row.height = 24;
}

@Injectable()
export class FinancesExportService {
  constructor(
    private readonly chargeRepository: ChargeRepository,
    private readonly paymentRepository: PaymentRepository,
  ) {}

  async exportCharges(query: ChargesExportQueryDto): Promise<ExportFileResult> {
    const range = parseDateRange(query.fromDate, query.toDate);
    const filters: ChargeFilters = {
      accountKey: query.accountKey,
      chargeStatus: query.chargeStatus,
      origin: query.origin,
      fromDate: range.fromDate,
      toDate: range.toDate,
    };

    const totalRows = await this.chargeRepository.countByFilters(filters);
    if (totalRows > MAX_EXPORT_ROWS) {
      throw new BadRequestException(
        `La exportación supera el límite máximo de ${MAX_EXPORT_ROWS.toLocaleString('en-US')} filas (${totalRows.toLocaleString('en-US')} encontradas). Acota los filtros e intenta nuevamente.`,
      );
    }

    const entities = await this.chargeRepository.findAll(filters);
    const rows = entities.map((c) => mapChargeDetail(c, true));
    const dateStamp = formatUtcDateIso(new Date());

    if (query.format === 'csv') {
      const columns: CsvColumn<ChargeDetailDto>[] = [
        { header: 'ID Cargo', type: 'number', value: (r) => r.chargeKey },
        { header: 'Fecha', type: 'date', value: (r) => formatUtcDateDisplay(r.chargeDate) },
        { header: 'Nro. Cuenta', type: 'text', value: (r) => r.accountNumber ?? r.account_accountKey },
        { header: 'Jugador', type: 'text', value: (r) => r.player?.fullName ?? '' },
        { header: 'Cédula', type: 'text', value: (r) => formatDocNumber(r) },
        { header: 'Origen', type: 'text', value: (r) => r.originLabel },
        { header: 'Concepto', type: 'text', value: (r) => r.description },
        { header: 'Monto (USD)', type: 'number', value: (r) => r.chargeAmount },
        { header: 'Abonado (USD)', type: 'number', value: (r) => r.paidAmount },
        { header: 'Restante (USD)', type: 'number', value: (r) => r.balanceRemaining },
        { header: 'Estado', type: 'text', value: (r) => CHARGE_STATUS_LABEL_ES[r.chargeStatus] ?? r.chargeStatus },
        { header: 'Imputaciones (Resumen)', type: 'text', value: (r) => formatChargeAllocationsSummary(r) },
      ];
      return {
        buffer: buildCsvBuffer(rows, columns),
        contentType: 'text/csv; charset=utf-8',
        filename: sanitizeDownloadFilename(`cargos-tamanaco-${dateStamp}`, 'csv'),
      };
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Club Tamanaco Tennis Management';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Cargos');
    sheet.columns = [
      { header: 'ID Cargo', key: 'chargeKey', width: 10 },
      { header: 'Fecha', key: 'chargeDate', width: 13 },
      { header: 'Nro. Cuenta', key: 'accountNumber', width: 14 },
      { header: 'Jugador', key: 'playerName', width: 28 },
      { header: 'Cédula', key: 'docNumber', width: 15 },
      { header: 'Origen', key: 'originLabel', width: 24 },
      { header: 'Concepto', key: 'description', width: 32 },
      { header: 'Monto (USD)', key: 'chargeAmount', width: 14 },
      { header: 'Abonado (USD)', key: 'paidAmount', width: 14 },
      { header: 'Restante (USD)', key: 'balanceRemaining', width: 14 },
      { header: 'Estado', key: 'status', width: 13 },
      { header: 'Imputaciones (Resumen)', key: 'allocations', width: 42 },
    ];
    styleHeaderRow(sheet.getRow(1));

    let activeCount = 0;
    let cancelledCount = 0;
    let netAmountCents = 0;
    let netPaidCents = 0;
    let netRemainingCents = 0;

    for (const r of rows) {
      sheet.addRow({
        chargeKey: r.chargeKey,
        chargeDate: formatUtcDateDisplay(r.chargeDate),
        accountNumber: r.accountNumber ?? r.account_accountKey,
        playerName: r.player?.fullName ?? '',
        docNumber: formatDocNumber(r),
        originLabel: r.originLabel,
        description: r.description,
        chargeAmount: r.chargeAmount,
        paidAmount: r.paidAmount,
        balanceRemaining: r.balanceRemaining,
        status: CHARGE_STATUS_LABEL_ES[r.chargeStatus] ?? r.chargeStatus,
        allocations: formatChargeAllocationsSummary(r),
      });

      if (r.chargeStatus === 'CANCELLED') {
        cancelledCount += 1;
      } else {
        activeCount += 1;
        netAmountCents += toCents(r.chargeAmount);
        netPaidCents += toCents(r.paidAmount);
        netRemainingCents += toCents(r.balanceRemaining);
      }
    }

    sheet.getColumn('chargeAmount').numFmt = '#,##0.00';
    sheet.getColumn('paidAmount').numFmt = '#,##0.00';
    sheet.getColumn('balanceRemaining').numFmt = '#,##0.00';

    if (rows.length > 0) {
      const totalRow = sheet.addRow({
        description: 'TOTALES (sin anulados)',
        chargeAmount: fromCents(netAmountCents),
        paidAmount: fromCents(netPaidCents),
        balanceRemaining: fromCents(netRemainingCents),
      });
      totalRow.font = { bold: true };
      totalRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: TOTAL_FILL_COLOR },
      };
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: 12 },
      };
    }

    const summarySheet = workbook.addWorksheet('Resumen');
    summarySheet.columns = [
      { header: 'Indicador', key: 'label', width: 32 },
      { header: 'Valor', key: 'value', width: 40 },
    ];
    styleHeaderRow(summarySheet.getRow(1));
    summarySheet.addRows([
      { label: 'Fecha de emisión (UTC)', value: new Date().toISOString() },
      { label: 'Filtro cuenta (accountKey)', value: query.accountKey ?? 'Todas' },
      { label: 'Filtro estado', value: query.chargeStatus ? (CHARGE_STATUS_LABEL_ES[query.chargeStatus] ?? query.chargeStatus) : 'Todos' },
      { label: 'Filtro origen', value: query.origin ?? 'Todos' },
      { label: 'Desde fecha', value: query.fromDate ?? 'Sin límite' },
      { label: 'Hasta fecha', value: query.toDate ?? 'Sin límite' },
      { label: 'Total de registros exportados', value: rows.length },
      { label: 'Cargos activos', value: activeCount },
      { label: 'Cargos anulados (excluidos del neto)', value: cancelledCount },
      { label: 'Total facturado neto (USD)', value: fromCents(netAmountCents) },
      { label: 'Total abonado neto (USD)', value: fromCents(netPaidCents) },
      { label: 'Total restante neto (USD)', value: fromCents(netRemainingCents) },
    ]);

    const rawBuffer = await workbook.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(rawBuffer),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: sanitizeDownloadFilename(`cargos-tamanaco-${dateStamp}`, 'xlsx'),
    };
  }

  async exportPayments(query: PaymentsExportQueryDto): Promise<ExportFileResult> {
    const range = parseDateRange(query.fromDate, query.toDate);
    const filters: PaymentFilters = {
      accountKey: query.accountKey,
      paymentMethodKey: query.paymentMethodKey,
      badge: query.badge,
      fromDate: range.fromDate,
      toDate: range.toDate,
    };

    const totalRows = await this.paymentRepository.countByFilters(filters);
    if (totalRows > MAX_EXPORT_ROWS) {
      throw new BadRequestException(
        `La exportación supera el límite máximo de ${MAX_EXPORT_ROWS.toLocaleString('en-US')} filas (${totalRows.toLocaleString('en-US')} encontradas). Acota los filtros e intenta nuevamente.`,
      );
    }

    const entities = await this.paymentRepository.findAll(filters);
    const rows = entities.map((p) => mapPaymentDetail(p, true));
    const dateStamp = formatUtcDateIso(new Date());

    if (query.format === 'csv') {
      const columns: CsvColumn<PaymentDetailDto>[] = [
        { header: 'ID Pago', type: 'number', value: (r) => r.paymentKey },
        { header: 'Fecha', type: 'date', value: (r) => formatUtcDateDisplay(r.paymentDate) },
        { header: 'Nro. Cuenta', type: 'text', value: (r) => r.accountNumber ?? r.account_accountKey },
        { header: 'Jugador', type: 'text', value: (r) => r.player?.fullName ?? '' },
        { header: 'Cédula', type: 'text', value: (r) => formatDocNumber(r) },
        { header: 'Monto (USD)', type: 'number', value: (r) => r.paymentAmount },
        { header: 'Divisa (badge)', type: 'text', value: (r) => r.badge },
        { header: 'Tasa (Bs/USD)', type: 'number', value: (r) => r.bolivarExchange },
        { header: 'Equivalente (Bs.)', type: 'number', value: (r) => r.vesEquivalent },
        { header: 'Método de Pago', type: 'text', value: (r) => r.paymentMethodName ?? '' },
        { header: 'Imputado (USD)', type: 'number', value: (r) => r.allocatedAmount },
        { header: 'Saldo a Favor (USD)', type: 'number', value: (r) => r.unallocatedAmount },
        { header: 'Emisor', type: 'text', value: (r) => r.transmitter },
        { header: 'Receptor', type: 'text', value: (r) => r.receptor },
        { header: 'Imputaciones (Resumen)', type: 'text', value: (r) => formatPaymentAllocationsSummary(r) },
      ];
      return {
        buffer: buildCsvBuffer(rows, columns),
        contentType: 'text/csv; charset=utf-8',
        filename: sanitizeDownloadFilename(`pagos-tamanaco-${dateStamp}`, 'csv'),
      };
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Club Tamanaco Tennis Management';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Pagos');
    sheet.columns = [
      { header: 'ID Pago', key: 'paymentKey', width: 10 },
      { header: 'Fecha', key: 'paymentDate', width: 13 },
      { header: 'Nro. Cuenta', key: 'accountNumber', width: 14 },
      { header: 'Jugador', key: 'playerName', width: 28 },
      { header: 'Cédula', key: 'docNumber', width: 15 },
      { header: 'Monto (USD)', key: 'paymentAmount', width: 14 },
      { header: 'Divisa (badge)', key: 'badge', width: 14 },
      { header: 'Tasa (Bs/USD)', key: 'bolivarExchange', width: 14 },
      { header: 'Equivalente (Bs.)', key: 'vesEquivalent', width: 17 },
      { header: 'Método de Pago', key: 'method', width: 22 },
      { header: 'Imputado (USD)', key: 'allocatedAmount', width: 15 },
      { header: 'Saldo a Favor (USD)', key: 'unallocatedAmount', width: 18 },
      { header: 'Emisor', key: 'transmitter', width: 24 },
      { header: 'Receptor', key: 'receptor', width: 24 },
      { header: 'Imputaciones (Resumen)', key: 'allocations', width: 42 },
    ];
    styleHeaderRow(sheet.getRow(1));

    const allocSheet = workbook.addWorksheet('Detalle de Imputaciones');
    allocSheet.columns = [
      { header: 'ID Pago', key: 'paymentKey', width: 10 },
      { header: 'Fecha Pago', key: 'paymentDate', width: 13 },
      { header: 'Jugador', key: 'playerName', width: 28 },
      { header: 'ID Cargo', key: 'chargeKey', width: 10 },
      { header: 'Concepto Cargo', key: 'chargeDescription', width: 34 },
      { header: 'Monto Imputado (USD)', key: 'amountApplied', width: 20 },
    ];
    styleHeaderRow(allocSheet.getRow(1));

    let totalAmountCents = 0;
    let totalAllocatedCents = 0;
    let totalUnallocatedCents = 0;

    for (const r of rows) {
      sheet.addRow({
        paymentKey: r.paymentKey,
        paymentDate: formatUtcDateDisplay(r.paymentDate),
        accountNumber: r.accountNumber ?? r.account_accountKey,
        playerName: r.player?.fullName ?? '',
        docNumber: formatDocNumber(r),
        paymentAmount: r.paymentAmount,
        badge: r.badge,
        bolivarExchange: r.bolivarExchange,
        vesEquivalent: r.vesEquivalent ?? '',
        method: r.paymentMethodName ?? '',
        allocatedAmount: r.allocatedAmount,
        unallocatedAmount: r.unallocatedAmount,
        transmitter: r.transmitter,
        receptor: r.receptor,
        allocations: formatPaymentAllocationsSummary(r),
      });

      totalAmountCents += toCents(r.paymentAmount);
      totalAllocatedCents += toCents(r.allocatedAmount);
      totalUnallocatedCents += toCents(r.unallocatedAmount);

      for (const alloc of r.allocations ?? []) {
        allocSheet.addRow({
          paymentKey: r.paymentKey,
          paymentDate: formatUtcDateDisplay(r.paymentDate),
          playerName: r.player?.fullName ?? '',
          chargeKey: alloc.charge_chargeKey,
          chargeDescription: alloc.chargeDescription ?? `Cargo #${alloc.charge_chargeKey}`,
          amountApplied: alloc.amountApplied,
        });
      }
    }

    sheet.getColumn('paymentAmount').numFmt = '#,##0.00';
    sheet.getColumn('bolivarExchange').numFmt = '#,##0.00';
    sheet.getColumn('vesEquivalent').numFmt = '#,##0.00';
    sheet.getColumn('allocatedAmount').numFmt = '#,##0.00';
    sheet.getColumn('unallocatedAmount').numFmt = '#,##0.00';
    allocSheet.getColumn('amountApplied').numFmt = '#,##0.00';

    if (rows.length > 0) {
      const totalRow = sheet.addRow({
        playerName: 'TOTALES',
        paymentAmount: fromCents(totalAmountCents),
        allocatedAmount: fromCents(totalAllocatedCents),
        unallocatedAmount: fromCents(totalUnallocatedCents),
      });
      totalRow.font = { bold: true };
      totalRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: TOTAL_FILL_COLOR },
      };
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: 15 },
      };
    }

    const rawBuffer = await workbook.xlsx.writeBuffer();
    return {
      buffer: Buffer.from(rawBuffer),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: sanitizeDownloadFilename(`pagos-tamanaco-${dateStamp}`, 'xlsx'),
    };
  }
}
