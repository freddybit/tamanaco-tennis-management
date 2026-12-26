import { BadRequestException, Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import type {
  AccountMovementDto,
  PlayerAccountStatementDto,
} from '../interfaces/finance.interfaces';
import {
  buildCsvBuffer,
  CsvColumn,
  sanitizeDownloadFilename,
} from '../utils/csv.util';
import { formatUtcDateDisplay, formatUtcDateIso } from '../utils/date-range.util';
import { ExportFileResult, MAX_EXPORT_ROWS } from './finances-export.service';

const MOVEMENT_TYPE_LABELS: Record<AccountMovementDto['type'], string> = {
  CHARGE: 'Cargo',
  PAYMENT: 'Pago',
  CHARGE_CANCELLED: 'Cargo Anulado',
};

const ACCOUNT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Activa',
  SUSPENDED: 'Suspendida',
  CLOSED: 'Cerrada',
};

const CHARGE_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pendiente',
  PARTIAL: 'Abonado',
  PAID: 'Pagado',
  CANCELLED: 'Anulado',
};

function formatUsd(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toFixed(2)}`;
}

@Injectable()
export class StatementExportService {
  async exportStatement(
    statement: PlayerAccountStatementDto,
    format: 'pdf' | 'csv',
  ): Promise<ExportFileResult> {
    if (statement.movements.length > MAX_EXPORT_ROWS) {
      throw new BadRequestException(
        `El estado de cuenta supera el límite máximo de ${MAX_EXPORT_ROWS.toLocaleString('en-US')} movimientos (${statement.movements.length.toLocaleString('en-US')}). Acota el rango de fechas e intenta nuevamente.`,
      );
    }

    const dateStamp = formatUtcDateIso(new Date());
    const baseName = `estado-cuenta-${statement.account.accountNumber}-${dateStamp}`;

    if (format === 'csv') {
      const columns: CsvColumn<AccountMovementDto>[] = [
        { header: 'Fecha', type: 'date', value: (r) => formatUtcDateDisplay(r.date) },
        { header: 'Tipo', type: 'text', value: (r) => MOVEMENT_TYPE_LABELS[r.type] },
        { header: 'Referencia', type: 'text', value: (r) => r.reference },
        { header: 'Concepto', type: 'text', value: (r) => r.description },
        { header: 'Origen / Método', type: 'text', value: (r) => r.originLabel },
        { header: 'Débito (USD)', type: 'number', value: (r) => r.debitUsd },
        { header: 'Crédito (USD)', type: 'number', value: (r) => r.creditUsd },
        { header: 'Monto Anulado Ref. (USD)', type: 'number', value: (r) => r.originalChargeAmount ?? '' },
        { header: 'Saldo Corrido (USD)', type: 'number', value: (r) => r.runningBalance },
        { header: 'Estado', type: 'text', value: (r) => r.status },
      ];

      const preambleRows: string[][] = statement.period.fromDate
        ? [
            [
              formatUtcDateDisplay(statement.period.fromDate),
              'Saldo Inicial',
              '',
              'Saldo inicial del período',
              '',
              '',
              '',
              '',
              String(statement.period.openingBalance),
              '',
            ],
          ]
        : [];

      return {
        buffer: buildCsvBuffer(statement.movements, columns, preambleRows),
        contentType: 'text/csv; charset=utf-8',
        filename: sanitizeDownloadFilename(baseName, 'csv'),
      };
    }

    const buffer = await this.buildPdfBuffer(statement);
    return {
      buffer,
      contentType: 'application/pdf',
      filename: sanitizeDownloadFilename(baseName, 'pdf'),
    };
  }

  private buildPdfBuffer(statement: PlayerAccountStatementDto): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'LETTER',
        margin: 40,
        bufferPages: true,
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width;
      const contentWidth = pageWidth - 80;
      const navy = '#041162';
      const muted = '#4B5563';
      const border = '#CBD5E1';
      const okGreen = '#15803D';
      const dangerRed = '#B91C1C';

      // Header band
      doc.rect(0, 0, pageWidth, 82).fill(navy);
      doc
        .fillColor('#FFFFFF')
        .fontSize(18)
        .font('Helvetica-Bold')
        .text('Club Tamanaco — Estado de Cuenta', 40, 22);
      const periodText =
        statement.period.fromDate || statement.period.toDate
          ? `Período: ${statement.period.fromDate ? formatUtcDateDisplay(statement.period.fromDate) : 'Inicio'} — ${statement.period.toDate ? formatUtcDateDisplay(statement.period.toDate) : 'Actualidad'}`
          : 'Período: Histórico completo';
      doc
        .fontSize(9.5)
        .font('Helvetica')
        .text(
          `${periodText}   |   Emitido: ${formatUtcDateDisplay(statement.generatedAt)}`,
          40,
          50,
        );

      // Account holder block
      let y = 100;
      doc.fillColor('#111827').fontSize(12).font('Helvetica-Bold').text(statement.player.fullName, 40, y);
      const statusColor = statement.delinquencyStatus === 'Moroso' ? dangerRed : okGreen;
      doc
        .fillColor(statusColor)
        .fontSize(10.5)
        .font('Helvetica-Bold')
        .text(statement.delinquencyStatus.toUpperCase(), pageWidth - 150, y, {
          width: 110,
          align: 'right',
        });

      y += 17;
      const docLabel = statement.player.docNumber
        ? `${statement.player.docType ?? ''}${statement.player.docType ? '-' : ''}${statement.player.docNumber}`
        : 'Sin documento';
      const clubsLabel =
        statement.player.clubs.length > 0 ? statement.player.clubs.join(', ') : 'Club Tamanaco';
      doc
        .fillColor(muted)
        .fontSize(9)
        .font('Helvetica')
        .text(
          `Cuenta #${statement.account.accountNumber} (${ACCOUNT_STATUS_LABELS[statement.account.statusAccount] ?? statement.account.statusAccount})  ·  Cédula: ${docLabel}  ·  ${clubsLabel}`,
          40,
          y,
          { width: contentWidth },
        );

      // KPI Summary grid (2 rows x 4 cols)
      y += 22;
      const kpis: Array<{ label: string; value: string; color?: string }> = [
        {
          label: 'Saldo Actual (USD)',
          value: formatUsd(statement.account.balance),
          color: statement.account.balance < 0 ? dangerRed : okGreen,
        },
        { label: 'Total Pendiente', value: formatUsd(statement.totalPending) },
        { label: 'Límite de Crédito', value: formatUsd(statement.account.creditLimit) },
        { label: 'Crédito Disponible', value: formatUsd(statement.account.availableCredit) },
        { label: 'Saldo Inicial Período', value: formatUsd(statement.period.openingBalance) },
        { label: 'Cargos Período (activos)', value: formatUsd(statement.period.totalChargesInPeriod) },
        { label: 'Pagos del Período', value: formatUsd(statement.period.totalPaymentsInPeriod) },
        {
          label: 'Saldo de Cierre',
          value: formatUsd(statement.period.closingBalance),
          color: statement.period.closingBalance < 0 ? dangerRed : okGreen,
        },
      ];

      const cardWidth = (contentWidth - 18) / 4;
      const cardHeight = 40;
      kpis.forEach((kpi, index) => {
        const col = index % 4;
        const row = Math.floor(index / 4);
        const x = 40 + col * (cardWidth + 6);
        const cy = y + row * (cardHeight + 6);
        doc.roundedRect(x, cy, cardWidth, cardHeight, 4).fillAndStroke('#F8FAFC', border);
        doc.fillColor(muted).fontSize(7.5).font('Helvetica').text(kpi.label, x + 7, cy + 7, { width: cardWidth - 14 });
        doc
          .fillColor(kpi.color ?? '#111827')
          .fontSize(10.5)
          .font('Helvetica-Bold')
          .text(kpi.value, x + 7, cy + 20, { width: cardWidth - 14 });
      });

      y += cardHeight * 2 + 24;

      const ensureSpace = (needed: number, onNewPage?: () => void) => {
        if (y + needed > doc.page.height - 55) {
          doc.addPage();
          y = 42;
          onNewPage?.();
        }
      };

      // Movements table
      const movCols = [56, 62, 160, 74, 58, 58, 64]; // sum = 532 == contentWidth (612-80)
      const movHeaders = ['Fecha', 'Tipo / Ref', 'Concepto', 'Origen/Mét.', 'Débito', 'Crédito', 'Saldo'];

      const drawMovHeader = () => {
        doc.rect(40, y, contentWidth, 20).fill(navy);
        let cx = 40;
        doc.fillColor('#FFFFFF').fontSize(7.5).font('Helvetica-Bold');
        movHeaders.forEach((h, i) => {
          doc.text(h, cx + 3, y + 6, {
            width: movCols[i] - 6,
            align: i >= 4 ? 'right' : 'left',
          });
          cx += movCols[i];
        });
        y += 22;
      };

      doc.fillColor(navy).fontSize(11).font('Helvetica-Bold').text('Movimientos Cronológicos', 40, y);
      y += 16;
      drawMovHeader();

      if (statement.movements.length === 0) {
        doc
          .fillColor(muted)
          .fontSize(9)
          .font('Helvetica-Oblique')
          .text('No se registran movimientos en el período seleccionado.', 40, y + 4);
        y += 24;
      } else {
        statement.movements.forEach((m, idx) => {
          ensureSpace(22, drawMovHeader);
          if (idx % 2 === 1) {
            doc.rect(40, y - 2, contentWidth, 18).fill('#F8FAFC');
          }
          const isCancelled = m.type === 'CHARGE_CANCELLED';
          doc.fillColor(isCancelled ? muted : '#111827').fontSize(7.3).font('Helvetica');
          const concept = isCancelled
            ? `${m.description} (Anulado — no afecta saldo)`
            : m.description;
          const cells = [
            formatUtcDateDisplay(m.date),
            `${MOVEMENT_TYPE_LABELS[m.type]} ${m.reference}`,
            concept,
            m.originLabel,
            m.debitUsd > 0 ? formatUsd(m.debitUsd) : '-',
            m.creditUsd > 0 ? formatUsd(m.creditUsd) : '-',
            formatUsd(m.runningBalance),
          ];
          let cx = 40;
          cells.forEach((val, i) => {
            doc.text(val, cx + 3, y + 2, {
              width: movCols[i] - 6,
              height: 15,
              ellipsis: true,
              align: i >= 4 ? 'right' : 'left',
            });
            cx += movCols[i];
          });
          y += 18;
        });
      }

      // Charges summary section
      y += 14;
      ensureSpace(45);
      doc.fillColor(navy).fontSize(11).font('Helvetica-Bold').text('Detalle de Cargos del Período', 40, y);
      y += 16;
      if (statement.charges.length === 0) {
        doc.fillColor(muted).fontSize(8.5).font('Helvetica-Oblique').text('Sin cargos en el período.', 40, y);
        y += 16;
      } else {
        statement.charges.forEach((ch) => {
          const statusEs = CHARGE_STATUS_LABELS[ch.chargeStatus] ?? ch.chargeStatus;
          const line = `${formatUtcDateDisplay(ch.chargeDate)}  ·  #${ch.chargeKey} ${ch.description} [${ch.originLabel}]  —  Monto: ${formatUsd(ch.chargeAmount)} | Abonado: ${formatUsd(ch.paidAmount)} | Restante: ${formatUsd(ch.balanceRemaining)}  (${statusEs})`;
          doc.fontSize(8).font('Helvetica');
          const lineHeight = Math.max(14, doc.heightOfString(line, { width: contentWidth }) + 4);
          ensureSpace(lineHeight);
          doc
            .fillColor(ch.chargeStatus === 'CANCELLED' ? muted : '#111827')
            .text(line, 40, y, { width: contentWidth });
          y += lineHeight;
        });
      }

      // Payments summary section
      y += 12;
      ensureSpace(45);
      doc.fillColor(navy).fontSize(11).font('Helvetica-Bold').text('Pagos Aplicados del Período', 40, y);
      y += 16;
      if (statement.payments.length === 0) {
        doc.fillColor(muted).fontSize(8.5).font('Helvetica-Oblique').text('Sin pagos en el período.', 40, y);
        y += 16;
      } else {
        statement.payments.forEach((p) => {
          const upperBadge = (p.badge ?? '').toUpperCase();
          const receivedText =
            upperBadge === 'VES'
              ? `Recibido: Bs. ${p.originalAmount.toFixed(2)} (VES · tasa ${p.bolivarExchange.toFixed(4)})`
              : upperBadge === 'EUR'
                ? `Recibido: €${p.originalAmount.toFixed(2)} (EUR · tasa ${p.bolivarExchange.toFixed(4)})`
                : `Recibido: $${p.originalAmount.toFixed(2)} (USD)`;
          const creditNote =
            p.unallocatedAmount > 0 ? ` · Saldo a favor: ${formatUsd(p.unallocatedAmount)}` : '';
          const line = `${formatUtcDateDisplay(p.paymentDate)}  ·  Pago #${p.paymentKey} (${p.paymentMethodName ?? 'Método'})  —  ${receivedText} → Abonado: ${formatUsd(p.paymentAmount)} USD${creditNote}`;
          doc.fontSize(8).font('Helvetica');
          const lineHeight = Math.max(14, doc.heightOfString(line, { width: contentWidth }) + 4);
          ensureSpace(lineHeight);
          doc.fillColor('#111827').text(line, 40, y, { width: contentWidth });
          y += lineHeight;
        });
      }

      // Footer page numbering
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc
          .fillColor(muted)
          .fontSize(8)
          .font('Helvetica')
          .text(
            `Club Tamanaco Tennis Management  ·  Página ${i - range.start + 1} de ${range.count}`,
            40,
            doc.page.height - 30,
            { width: contentWidth, align: 'center' },
          );
      }

      doc.end();
    });
  }
}
