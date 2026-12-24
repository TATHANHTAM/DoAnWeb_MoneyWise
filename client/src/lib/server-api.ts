import { cookies } from 'next/headers';

export interface ServerFetchResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  needsRefresh: boolean;
  errorMessage?: string;
}

const API_ORIGIN = (process.env.API_ORIGIN || 'http://localhost:5000').replace(/\/$/, '');

export async function serverApiFetch<T>(path: string): Promise<ServerFetchResult<T>> {
  const cookieStore = await cookies();
  const accessCookie = cookieStore.get('mw_access')?.value;
  const refreshCookie = cookieStore.get('mw_refresh')?.value;

  const cookieParts: string[] = [];
  if (accessCookie) cookieParts.push(`mw_access=${encodeURIComponent(accessCookie)}`);
  if (refreshCookie) cookieParts.push(`mw_refresh=${encodeURIComponent(refreshCookie)}`);

  try {
    const res = await fetch(`${API_ORIGIN}/api${path}`, {
      headers: cookieParts.length > 0 ? { Cookie: cookieParts.join('; ') } : undefined,
      cache: 'no-store',
    });

    if (res.status === 401) {
      return {
        ok: false,
        status: 401,
        data: null,
        needsRefresh: Boolean(refreshCookie),
      };
    }

    if (!res.ok) {
      let errorMessage = 'Không thể tải dữ liệu';
      try {
        const json = await res.json();
        errorMessage = json?.error?.message ?? errorMessage;
      } catch {
        // Ignore parse failure
      }
      return {
        ok: false,
        status: res.status,
        data: null,
        needsRefresh: false,
        errorMessage,
      };
    }

    const json = (await res.json()) as { data: T };
    return {
      ok: true,
      status: res.status,
      data: json.data,
      needsRefresh: false,
    };
  } catch {
    return {
      ok: false,
      status: 503,
      data: null,
      needsRefresh: false,
      errorMessage: 'Không kết nối được máy chủ API',
    };
  }
}
