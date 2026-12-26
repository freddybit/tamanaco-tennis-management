import {
  buildCsvBuffer,
  escapeCsvField,
  sanitizeCsvText,
  sanitizeDownloadFilename,
  UTF8_BOM,
} from './csv.util';

describe('csv.util (SPEC-023)', () => {
  it('neutralizes CSV formula injection prefixes in text values', () => {
    expect(sanitizeCsvText('=CMD|"/C calc"!A0')).toBe("'=CMD|\"/C calc\"!A0");
    expect(sanitizeCsvText('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvText('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvText('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(sanitizeCsvText('\tmalicious')).toBe("'\tmalicious");
    expect(sanitizeCsvText('\rmalicious')).toBe("'\rmalicious");
    expect(sanitizeCsvText('Texto normal')).toBe('Texto normal');
  });

  it('escapes RFC-4180 special characters properly', () => {
    expect(escapeCsvField('Club, "Tamanaco"')).toBe('"Club, ""Tamanaco"""');
    expect(escapeCsvField('line1\nline2')).toBe('"line1\nline2"');
  });

  it('prepends UTF-8 BOM and preserves negative numeric values without apostrophe', () => {
    const buffer = buildCsvBuffer(
      [{ name: '=SUM(1,2)', balance: -15.5, note: 'A, B' }],
      [
        { header: 'Nombre', type: 'text', value: (r) => r.name },
        { header: 'Saldo', type: 'number', value: (r) => r.balance },
        { header: 'Nota', type: 'text', value: (r) => r.note },
      ],
    );
    const text = buffer.toString('utf8');
    expect(text.startsWith(UTF8_BOM)).toBe(true);
    expect(text).toContain('"\'=SUM(1,2)",-15.50,"A, B"');
  });

  it('sanitizes download filenames safely', () => {
    expect(sanitizeDownloadFilename('Estado Cuenta #1 / Málaga', 'pdf')).toBe(
      'Estado-Cuenta-1-Malaga.pdf',
    );
  });
});
