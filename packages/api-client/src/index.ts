export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export class CampusConnectClient {
  constructor(
    private readonly baseUrl: string = (typeof globalThis !== 'undefined' &&
      (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
        ?.NEXT_PUBLIC_API_URL) ||
      'http://localhost:4000/api/v1',
    private token?: string,
  ) {}

  setToken(token?: string) {
    this.token = token;
  }

  async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string>),
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new ApiError(
        res.status,
        errBody.code ?? 'API_ERROR',
        errBody.message ?? res.statusText,
        errBody.details,
      );
    }

    return res.json() as Promise<T>;
  }
}
