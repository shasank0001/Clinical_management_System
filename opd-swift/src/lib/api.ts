const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const API_BASE_URL = metaEnv.VITE_API_URL ?? "http://localhost:8000";

interface ApiRequestOptions extends RequestInit {
  token?: string;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { token, headers, ...rest } = options;
  const requestHeaders = new Headers(headers ?? {});

  const method = (rest.method ?? "GET").toUpperCase();
  const isBodyJson = rest.body && !(rest.body instanceof FormData);
  if (isBodyJson && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  if (token) {
    requestHeaders.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    method,
    headers: requestHeaders,
  });

  if (!response.ok) {
    let message: string;
    const contentType = response.headers.get("Content-Type") ?? "";
    if (contentType.includes("application/json")) {
      const data = await response.json();
      message = data?.detail ?? data?.message ?? response.statusText;
    } else {
      message = await response.text();
    }
    throw new Error(message || "Request failed");
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("Content-Type") ?? "";
  if (contentType.includes("application/json")) {
    return (await response.json()) as T;
  }

  return (await response.text()) as T;
}

export async function apiRequestBlob(path: string, options: ApiRequestOptions = {}): Promise<Blob> {
  const { token, headers, ...rest } = options;
  const requestHeaders = new Headers(headers ?? {});
  if (token) {
    requestHeaders.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: requestHeaders,
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return await response.blob();
}

export { API_BASE_URL };
