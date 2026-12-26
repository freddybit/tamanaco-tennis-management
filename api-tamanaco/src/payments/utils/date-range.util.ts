import { BadRequestException } from '@nestjs/common';

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parses a calendar date (YYYY-MM-DD) or ISO-8601 timestamp into a Date boundary.
 * Calendar dates are normalized inclusively: start -> 00:00:00.000Z, end -> 23:59:59.999Z.
 */
export function parseDateBoundary(raw: string, bound: 'start' | 'end'): Date {
  const trimmed = raw.trim();
  const match = DATE_ONLY_REGEX.exec(trimmed);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const candidate = new Date(
      bound === 'start'
        ? Date.UTC(year, month - 1, day, 0, 0, 0, 0)
        : Date.UTC(year, month - 1, day, 23, 59, 59, 999),
    );
    if (
      candidate.getUTCFullYear() !== year ||
      candidate.getUTCMonth() !== month - 1 ||
      candidate.getUTCDate() !== day
    ) {
      throw new BadRequestException(`Fecha de calendario inválida: ${raw}`);
    }
    return candidate;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(
      bound === 'start' ? `fromDate inválida: ${raw}` : `toDate inválida: ${raw}`,
    );
  }
  return parsed;
}

export interface ParsedDateRange {
  fromDate?: Date;
  toDate?: Date;
}

export function parseDateRange(
  fromDateRaw?: string,
  toDateRaw?: string,
): ParsedDateRange {
  const fromDate =
    fromDateRaw !== undefined && fromDateRaw.trim() !== ''
      ? parseDateBoundary(fromDateRaw, 'start')
      : undefined;
  const toDate =
    toDateRaw !== undefined && toDateRaw.trim() !== ''
      ? parseDateBoundary(toDateRaw, 'end')
      : undefined;

  if (fromDate && toDate && fromDate.getTime() > toDate.getTime()) {
    throw new BadRequestException(
      'La fecha inicial (fromDate) no puede ser mayor que la fecha final (toDate).',
    );
  }

  return { fromDate, toDate };
}

export function formatUtcDateIso(date: Date | string | null | undefined): string {
  if (!date) return '';
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function formatUtcDateDisplay(date: Date | string | null | undefined): string {
  const iso = formatUtcDateIso(date);
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
