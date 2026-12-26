import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  FinancesExportService,
  MAX_EXPORT_ROWS,
} from './finances-export.service';
import { ChargeRepository } from '../repositories/charge.repository';
import { PaymentRepository } from '../repositories/payment.repository';

describe('FinancesExportService (SPEC-023)', () => {
  let service: FinancesExportService;
  let chargeRepo: jest.Mocked<ChargeRepository>;
  let paymentRepo: jest.Mocked<PaymentRepository>;

  const sampleCharges = [
    {
      chargeKey: 1,
      chargeAmount: '40.00',
      chargeDate: new Date('2026-12-02T12:00:00Z'),
      chargeStatus: 'PAID',
      paidAmount: '40.00',
      balanceRemaining: '0.00',
      currency: 'USD',
      product_productKey: 10,
      participation_parKey: null,
      account_accountKey: 1,
      product: { productDescription: 'Pelotas Babolat', productPrice: '40.00' },
      account: {
        accountNumber: 100010,
        player: {
          profileKey: 10,
          firstName: 'Carlos',
          firstLastname: 'Mendoza',
          identityDocument: { type: 'V', docNumber: '28100201' },
          playerClubs: [],
        },
      },
      paymentAllocations: [
        {
          paymentAllocationKey: 1,
          amountApplied: '40.00',
          payment_paymentKey: 5,
          charge_chargeKey: 1,
          payment: { paymentMethod: { typeMethod: 'Zelle' } },
        },
      ],
    },
    {
      chargeKey: 2,
      chargeAmount: '20.00',
      chargeDate: new Date('2026-12-05T12:00:00Z'),
      chargeStatus: 'PENDING',
      paidAmount: '0.00',
      balanceRemaining: '20.00',
      currency: 'USD',
      product_productKey: null,
      participation_parKey: 99,
      account_accountKey: 1,
      participation: {
        partKey: 99,
        double_doubleKey: 7,
        tournament: { tourName: 'Copa Dobles' },
      },
      account: {
        accountNumber: 100010,
        player: {
          profileKey: 10,
          firstName: 'Carlos',
          firstLastname: 'Mendoza',
          identityDocument: { type: 'V', docNumber: '28100201' },
          playerClubs: [],
        },
      },
      paymentAllocations: [],
    },
    {
      chargeKey: 3,
      chargeAmount: '50.00',
      chargeDate: new Date('2026-12-06T12:00:00Z'),
      chargeStatus: 'CANCELLED',
      paidAmount: '0.00',
      balanceRemaining: '0.00',
      currency: 'USD',
      product_productKey: 11,
      participation_parKey: null,
      account_accountKey: 1,
      product: { productDescription: '=CMD|calc', productPrice: '50.00' },
      account: {
        accountNumber: 100010,
        player: {
          profileKey: 10,
          firstName: 'Carlos',
          firstLastname: 'Mendoza',
          identityDocument: { type: 'V', docNumber: '28100201' },
          playerClubs: [],
        },
      },
      paymentAllocations: [],
    },
  ];

  const samplePayments = [
    {
      paymentKey: 5,
      paymentAmount: '50.00',
      originalAmount: '2625.00',
      paymentDate: new Date('2026-12-05T12:00:00Z'),
      bolivarExchange: '52.5000',
      transmitter: '=EVIL()',
      receptor: 'Club Tamanaco',
      badge: 'VES',
      paymentMethod_payMetKey: 2,
      paymentMethod: { typeMethod: 'Pago Móvil' },
      account_accountKey: 1,
      account: {
        accountNumber: 100010,
        player: {
          profileKey: 10,
          firstName: 'Carlos',
          firstLastname: 'Mendoza',
          identityDocument: { type: 'V', docNumber: '28100201' },
          playerClubs: [],
        },
      },
      paymentAllocations: [
        {
          paymentAllocationKey: 1,
          amountApplied: '20.00',
          payment_paymentKey: 5,
          charge_chargeKey: 1,
          charge: {
            product_productKey: 10,
            product: { productDescription: 'Cargo A' },
          },
        },
        {
          paymentAllocationKey: 2,
          amountApplied: '30.00',
          payment_paymentKey: 5,
          charge_chargeKey: 2,
          charge: {
            product_productKey: null,
            participation_parKey: 99,
            participation: { tournament: { tourName: 'Copa Dobles' } },
          },
        },
      ],
    },
  ];

  beforeEach(() => {
    chargeRepo = {
      countByFilters: jest.fn().mockResolvedValue(sampleCharges.length),
      findAll: jest.fn().mockResolvedValue(sampleCharges),
    } as unknown as jest.Mocked<ChargeRepository>;

    paymentRepo = {
      countByFilters: jest.fn().mockResolvedValue(samplePayments.length),
      findAll: jest.fn().mockResolvedValue(samplePayments),
    } as unknown as jest.Mocked<PaymentRepository>;

    service = new FinancesExportService(chargeRepo, paymentRepo);
  });

  it('exports charges as CSV with UTF-8 BOM, Doubles 50/50 origin, and formula neutralization', async () => {
    const file = await service.exportCharges({ format: 'csv' });
    const csv = file.buffer.toString('utf8');
    expect(file.contentType).toContain('text/csv');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Torneo Dobles (50/50)');
    expect(csv).toContain("'=CMD|calc");
    expect(csv).toContain('Anulado');
  });

  it('exports charges as XLSX with Cargos + Resumen sheets excluding CANCELLED from net totals', async () => {
    const file = await service.exportCharges({ format: 'xlsx' });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer as any);
    expect(wb.worksheets.map((s) => s.name)).toEqual(['Cargos', 'Resumen']);

    const sheet = wb.getWorksheet('Cargos')!;
    const totalRow = sheet.getRow(5); // 1 header + 3 rows + 1 total
    expect(totalRow.getCell(7).value).toBe('TOTALES (sin anulados)');
    expect(totalRow.getCell(8).value).toBe(60); // 40 + 20 (excludes 50 cancelled)
    expect(totalRow.getCell(9).value).toBe(40);
    expect(totalRow.getCell(10).value).toBe(20);
  });

  it('exports payments as XLSX with originalAmount, 4-dec rate, USD amount, and Detalle de Imputaciones sheet', async () => {
    const file = await service.exportPayments({ format: 'xlsx', badge: 'VES' });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer as any);
    expect(wb.worksheets.map((s) => s.name)).toEqual([
      'Pagos',
      'Detalle de Imputaciones',
    ]);

    const paySheet = wb.getWorksheet('Pagos')!;
    expect(paySheet.getRow(1).getCell(6).value).toBe('Monto Recibido');
    expect(paySheet.getRow(1).getCell(7).value).toBe('Divisa');
    expect(paySheet.getRow(1).getCell(8).value).toBe('Tasa');
    expect(paySheet.getRow(1).getCell(9).value).toBe('Monto Contable (USD)');
    expect(paySheet.getRow(2).getCell(6).value).toBe(2625);
    expect(paySheet.getRow(2).getCell(7).value).toBe('VES');
    expect(paySheet.getRow(2).getCell(8).value).toBe(52.5);
    expect(paySheet.getRow(2).getCell(9).value).toBe(50);

    const allocSheet = wb.getWorksheet('Detalle de Imputaciones')!;
    expect(allocSheet.rowCount).toBe(3); // header + 2 allocations
  });

  it('neutralizes formula injection and preserves 4-decimal rates in payment CSV', async () => {
    paymentRepo.findAll.mockResolvedValue([
      ...samplePayments,
      {
        ...samplePayments[0],
        paymentKey: 6,
        paymentAmount: '54.27',
        originalAmount: '50.00',
        bolivarExchange: '1.0854',
        badge: 'EUR',
        transmitter: 'Carlos',
        paymentAllocations: [],
      },
    ] as any);
    const file = await service.exportPayments({ format: 'csv' });
    const csv = file.buffer.toString('utf8');
    expect(csv).toContain("'=EVIL()");
    expect(csv).toContain('Monto Recibido,Divisa,Tasa,Monto Contable (USD)');
    expect(csv).toContain('2625.00,VES,52.5000,50.00');
    expect(csv).toContain('50.00,EUR,1.0854,54.27');
  });

  it('returns valid file with headers when 0 rows match', async () => {
    chargeRepo.countByFilters.mockResolvedValue(0);
    chargeRepo.findAll.mockResolvedValue([]);
    const file = await service.exportCharges({ format: 'csv' });
    const lines = file.buffer.toString('utf8').replace('\uFEFF', '').trim().split('\r\n');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('ID Cargo,Fecha,Nro. Cuenta');
  });

  it('rejects exports exceeding MAX_EXPORT_ROWS (10,000)', async () => {
    chargeRepo.countByFilters.mockResolvedValue(MAX_EXPORT_ROWS + 1);
    await expect(service.exportCharges({ format: 'csv' })).rejects.toThrow(
      BadRequestException,
    );
    expect(chargeRepo.findAll).not.toHaveBeenCalled();

    paymentRepo.countByFilters.mockResolvedValue(MAX_EXPORT_ROWS + 1);
    await expect(service.exportPayments({ format: 'xlsx' })).rejects.toThrow(
      BadRequestException,
    );
    expect(paymentRepo.findAll).not.toHaveBeenCalled();
  });
});
