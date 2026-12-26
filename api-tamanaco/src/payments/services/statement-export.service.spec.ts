import { BadRequestException } from '@nestjs/common';
import { StatementExportService } from './statement-export.service';
import type { PlayerAccountStatementDto } from '../interfaces/finance.interfaces';
import { MAX_EXPORT_ROWS } from './finances-export.service';

describe('StatementExportService (SPEC-024)', () => {
  let service: StatementExportService;

  const baseStatement = (overrides: Partial<PlayerAccountStatementDto> = {}): PlayerAccountStatementDto => ({
    generatedAt: new Date('2026-12-26T12:00:00Z'),
    account: {
      accountKey: 1,
      accountNumber: 100010,
      statusAccount: 'ACTIVE',
      balance: -10,
      creditLimit: 50,
      availableCredit: 40,
      currency: 'USD',
      lastPaymentDate: new Date('2026-12-05T12:00:00Z'),
      lastChargeDate: new Date('2026-12-06T12:00:00Z'),
      createdAt: new Date('2026-11-01T12:00:00Z'),
      updatedAt: new Date('2026-12-06T12:00:00Z'),
      player_profileKey: 10,
    },
    player: {
      profileKey: 10,
      fullName: 'Carlos Mendoza',
      docType: 'V',
      docNumber: '28100201',
      clubs: ['Club Tamanaco'],
    },
    delinquencyStatus: 'Al día',
    totalPending: 10,
    period: {
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
      openingBalance: 40,
      closingBalance: 20,
      totalChargesInPeriod: 20,
      totalPaymentsInPeriod: 0,
      cancelledChargesCount: 1,
    },
    charges: [],
    payments: [],
    movements: [
      {
        date: new Date('2026-12-02T12:00:00Z'),
        type: 'CHARGE',
        reference: 'Cargo #1',
        description: '=SUM(1,2) Cancha',
        originLabel: 'Torneo Dobles (50/50)',
        debitUsd: 20,
        creditUsd: 0,
        runningBalance: 20,
        status: 'Pendiente',
      },
      {
        date: new Date('2026-12-06T12:00:00Z'),
        type: 'CHARGE_CANCELLED',
        reference: 'Cargo #2',
        description: 'Cargo anulado',
        originLabel: 'Producto',
        debitUsd: 0,
        creditUsd: 0,
        originalChargeAmount: 40,
        runningBalance: 20,
        status: 'Anulado',
      },
    ],
    ...overrides,
  });

  beforeEach(() => {
    service = new StatementExportService();
  });

  it('generates a valid PDF buffer starting with %PDF- including EUR/VES/USD payments', async () => {
    const file = await service.exportStatement(
      baseStatement({
        payments: [
          {
            paymentKey: 10,
            paymentAmount: 54.27,
            originalAmount: 50,
            paymentDate: new Date('2026-12-03T12:00:00Z'),
            bolivarExchange: 1.0854,
            vesEquivalent: null,
            transmitter: 'Carlos',
            receptor: 'Club',
            badge: 'EUR',
            paymentMethod_payMetKey: 3,
            paymentMethodName: 'Efectivo',
            account_accountKey: 1,
            allocatedAmount: 54.27,
            unallocatedAmount: 0,
            allocations: [],
          },
        ],
      }),
      'pdf',
    );
    expect(file.contentType).toBe('application/pdf');
    expect(file.filename).toMatch(/^estado-cuenta-100010-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(file.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('generates a valid CSV buffer with UTF-8 BOM, opening balance row, and formula neutralization', async () => {
    const file = await service.exportStatement(baseStatement(), 'csv');
    const text = file.buffer.toString('utf8');
    expect(file.contentType).toContain('text/csv');
    expect(text.startsWith('\uFEFF')).toBe(true);
    expect(text).toContain('Saldo Inicial');
    expect(text).toContain("'=SUM(1,2) Cancha");
    expect(text).toContain('Torneo Dobles (50/50)');
    expect(text).toContain('Cargo Anulado');
  });

  it('generates valid empty PDF and CSV when 0 movements exist', async () => {
    const empty = baseStatement({
      movements: [],
      period: {
        fromDate: null,
        toDate: null,
        openingBalance: 0,
        closingBalance: 0,
        totalChargesInPeriod: 0,
        totalPaymentsInPeriod: 0,
        cancelledChargesCount: 0,
      },
    });
    const pdf = await service.exportStatement(empty, 'pdf');
    expect(pdf.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const csv = await service.exportStatement(empty, 'csv');
    const lines = csv.buffer.toString('utf8').replace('\uFEFF', '').trim().split('\r\n');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('Saldo Corrido (USD)');
  });

  it('rejects statements exceeding MAX_EXPORT_ROWS (10,000)', async () => {
    const tooMany = Array.from({ length: MAX_EXPORT_ROWS + 1 }, (_, i) => ({
      date: new Date('2026-12-01T12:00:00Z'),
      type: 'CHARGE' as const,
      reference: `Cargo #${i}`,
      description: 'Test',
      originLabel: 'Producto',
      debitUsd: 1,
      creditUsd: 0,
      runningBalance: -(i + 1),
      status: 'Pendiente',
    }));
    await expect(
      service.exportStatement(baseStatement({ movements: tooMany }), 'csv'),
    ).rejects.toThrow(BadRequestException);
  });
});
