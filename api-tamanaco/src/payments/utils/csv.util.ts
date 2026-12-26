export interface CsvColumn<T> {
  header: string;
  type: 'text' | 'number' | 'date';
  decimals?: number;
  value: (row: T) => string | number | null | undefined;
}

const FORMULA_INJECTION_REGEX = /^[=+\-@\t\r]/;
export const UTF8_BOM = '\uFEFF';

/**
 * Neutralizes CSV Formula Injection (CWE-1236) in text fields by prefixing
 * values starting with =, +, -, @, tab, or CR with a single apostrophe.
 */
export function sanitizeCsvText(value: string): string {
  if (FORMULA_INJECTION_REGEX.test(value)) {
    return `'${value}`;
  }
  return value;
}

/**
 * Escapes a CSV field according to RFC-4180.
 */
export function escapeCsvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatCell<T>(row: T, column: CsvColumn<T>): string {
  const raw = column.value(row);
  if (raw === null || raw === undefined || raw === '') {
    return '';
  }

  if (column.type === 'number') {
    const num = Number(raw);
    if (!Number.isFinite(num)) {
      return '';
    }
    return num.toFixed(column.decimals ?? 2);
  }

  const str = String(raw);
  if (column.type === 'date') {
    return escapeCsvField(str);
  }

  return escapeCsvField(sanitizeCsvText(str));
}

export function buildCsvBuffer<T>(
  rows: T[],
  columns: CsvColumn<T>[],
  preambleRows?: string[][],
): Buffer {
  const lines: string[] = [];
  lines.push(columns.map((c) => escapeCsvField(sanitizeCsvText(c.header))).join(','));

  if (preambleRows && preambleRows.length > 0) {
    for (const row of preambleRows) {
      lines.push(
        row
          .map((cell, idx) => {
            const col = columns[idx];
            if (col?.type === 'number' && cell !== '' && Number.isFinite(Number(cell))) {
              return Number(cell).toFixed(col.decimals ?? 2);
            }
            return escapeCsvField(sanitizeCsvText(cell));
          })
          .join(','),
      );
    }
  }

  for (const row of rows) {
    lines.push(columns.map((col) => formatCell(row, col)).join(','));
  }

  return Buffer.from(`${UTF8_BOM}${lines.join('\r\n')}\r\n`, 'utf8');
}

export function sanitizeDownloadFilename(
  base: string,
  ext: 'csv' | 'xlsx' | 'pdf',
): string {
  const safeBase = base
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  return `${safeBase || 'export'}.${ext}`;
}
