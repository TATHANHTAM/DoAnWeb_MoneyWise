export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: Record<string, string>;

  constructor(status: number, code: string, message: string, details?: Record<string, string>) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let refreshPromise: Promise<boolean> | null = null;

async function tryRefreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then(async (res) => {
        if (res.ok) return true;
        // Another tab may have rotated the refresh cookie concurrently; probe /auth/me once
        if (res.status === 401) {
          try {
            const meRes = await fetch('/api/auth/me', {
              method: 'GET',
              credentials: 'include',
              cache: 'no-store',
            });
            return meRes.ok;
          } catch {
            return false;
          }
        }
        return false;
      })
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  if (res.status === 204) {
    return undefined as T;
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    const err =
      body && typeof body === 'object' && 'error' in body
        ? (body as { error?: { code?: string; message?: string; details?: Record<string, string> } })
            .error
        : undefined;
    throw new ApiClientError(
      res.status,
      err?.code ?? 'REQUEST_FAILED',
      err?.message ?? 'Không thể xử lý yêu cầu',
      err?.details
    );
  }

  if (body && typeof body === 'object' && 'data' in body) {
    return (body as { data: T }).data;
  }
  return body as T;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  allowRetry = true
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`/api${path}`, {
    ...options,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  const isAuthEndpoint =
    path === '/auth/login' || path === '/auth/register' || path === '/auth/refresh';

  if (
    res.status === 401 &&
    allowRetry &&
    !isAuthEndpoint &&
    !options.signal?.aborted
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed && !options.signal?.aborted) {
      return apiFetch<T>(path, options, false);
    }
  }

  return parseApiResponse<T>(res);
}

export async function downloadExcelReport(month: string): Promise<void> {
  const res = await fetch(`/api/reports/excel?month=${encodeURIComponent(month)}`, {
    credentials: 'include',
    cache: 'no-store',
  });

  if (res.status === 401) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return downloadExcelReport(month);
    }
  }

  if (!res.ok) {
    let message = 'Không thể xuất file Excel';
    try {
      const json = await res.json();
      message = json?.error?.message ?? message;
    } catch {
      // Keep fallback message
    }
    throw new ApiClientError(res.status, 'EXPORT_FAILED', message);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `moneywise-${month}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
