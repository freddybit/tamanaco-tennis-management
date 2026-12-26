import { HttpErrorResponse, HttpResponse } from '@angular/common/http';

export function parseContentDispositionFilename(
  header: string | null,
  fallback: string,
): string {
  if (!header) return fallback;

  const utf8Match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      const decoded = decodeURIComponent(utf8Match[1].trim());
      return sanitizeClientFilename(decoded) || fallback;
    } catch {
      // fall through to filename=
    }
  }

  const plainMatch = /filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(header);
  const candidate = (plainMatch?.[1] ?? plainMatch?.[2] ?? '').trim();
  return sanitizeClientFilename(candidate) || fallback;
}

function sanitizeClientFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '-').trim();
}

export function triggerBlobDownload(
  response: HttpResponse<Blob>,
  fallbackFilename: string,
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  const blob = response.body;
  if (!blob) return false;

  const filename = parseContentDispositionFilename(
    response.headers.get('Content-Disposition'),
    fallbackFilename,
  );
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
  return true;
}

async function readBlobAsText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return await blob.text();
  }
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
    reader.readAsText(blob);
  });
}

export async function extractBlobErrorMessage(
  err: unknown,
  fallback: string,
): Promise<string> {
  if (err instanceof HttpErrorResponse) {
    if (err.error instanceof Blob) {
      try {
        const text = await readBlobAsText(err.error);
        const parsed = JSON.parse(text) as { message?: string | string[] };
        if (Array.isArray(parsed.message)) {
          return parsed.message.join(' ');
        }
        if (typeof parsed.message === 'string' && parsed.message.trim()) {
          return parsed.message;
        }
      } catch {
        return fallback;
      }
    }
    const msg = err.error?.message;
    if (Array.isArray(msg)) return msg.join(' ');
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}
