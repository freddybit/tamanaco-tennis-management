import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import {
  extractBlobErrorMessage,
  parseContentDispositionFilename,
  triggerBlobDownload,
} from './download-blob.util';

describe('download-blob.util (SPEC-025)', () => {
  it('parses quoted and UTF-8 Content-Disposition filenames safely', () => {
    expect(
      parseContentDispositionFilename('attachment; filename="cargos-2026.xlsx"', 'fallback.xlsx'),
    ).toBe('cargos-2026.xlsx');

    expect(
      parseContentDispositionFilename(
        "attachment; filename*=UTF-8''estado%20cuenta%20%231.pdf",
        'fallback.pdf',
      ),
    ).toBe('estado cuenta #1.pdf');

    expect(parseContentDispositionFilename(null, 'default.csv')).toBe('default.csv');
  });

  it('triggers anchor download and revokes object URL', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const res = new HttpResponse<Blob>({
      body: new Blob(['hello'], { type: 'text/csv' }),
      headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="test.csv"' }),
    });

    expect(triggerBlobDownload(res, 'fallback.csv')).toBe(true);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:mock-url');

    createSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });

  it('decodes JSON error messages encapsulated inside Blob responses', async () => {
    const blob = new Blob([JSON.stringify({ message: 'Límite de 10.000 filas excedido.' })], {
      type: 'application/json',
    });
    const err = new HttpErrorResponse({ error: blob, status: 400 });
    expect(await extractBlobErrorMessage(err, 'Fallback')).toBe(
      'Límite de 10.000 filas excedido.',
    );
  });
});
