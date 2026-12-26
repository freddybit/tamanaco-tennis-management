import { BadRequestException } from '@nestjs/common';
import {
  formatUtcDateDisplay,
  formatUtcDateIso,
  parseDateBoundary,
  parseDateRange,
} from './date-range.util';

describe('date-range.util (SPEC-023)', () => {
  it('normalizes YYYY-MM-DD inclusively for start and end boundaries', () => {
    const start = parseDateBoundary('2026-12-01', 'start');
    const end = parseDateBoundary('2026-12-31', 'end');
    expect(start.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-31T23:59:59.999Z');
  });

  it('rejects impossible calendar dates such as 2026-02-31', () => {
    expect(() => parseDateBoundary('2026-02-31', 'start')).toThrow(
      BadRequestException,
    );
  });

  it('rejects invalid date strings and inverted ranges', () => {
    expect(() => parseDateRange('not-a-date', undefined)).toThrow(
      BadRequestException,
    );
    expect(() => parseDateRange('2026-12-31', '2026-12-01')).toThrow(
      BadRequestException,
    );
  });

  it('formats dates for ISO and display consistently in UTC', () => {
    const d = new Date('2026-12-05T23:30:00.000Z');
    expect(formatUtcDateIso(d)).toBe('2026-12-05');
    expect(formatUtcDateDisplay(d)).toBe('05/12/2026');
  });
});
