import { getSecretKey } from './auth';

const API_URL = process.env.API_URL || 'http://localhost:4000';

export async function apiGet<T>(path: string): Promise<T> {
  const secretKey = await getSecretKey();
  if (!secretKey) throw new Error('Not authenticated');

  const res = await fetch(`${API_URL}/api/v1${path}`, {
    headers: { Authorization: `Bearer ${secretKey}` },
    cache: 'no-store',
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: { message: res.statusText } }));
    throw new Error(error.error?.message || `API error: ${res.status}`);
  }

  return res.json();
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const secretKey = await getSecretKey();

  const res = await fetch(`${API_URL}/api/v1${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(secretKey ? { Authorization: `Bearer ${secretKey}` } : {}),
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: { message: res.statusText } }));
    throw new Error(error.error?.message || `API error: ${res.status}`);
  }

  return res.json();
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const secretKey = await getSecretKey();
  if (!secretKey) throw new Error('Not authenticated');

  const res = await fetch(`${API_URL}/api/v1${path}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secretKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: { message: res.statusText } }));
    throw new Error(error.error?.message || `API error: ${res.status}`);
  }

  return res.json();
}

export async function apiDelete(path: string): Promise<void> {
  const secretKey = await getSecretKey();
  if (!secretKey) throw new Error('Not authenticated');

  const res = await fetch(`${API_URL}/api/v1${path}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${secretKey}` },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: { message: res.statusText } }));
    throw new Error(error.error?.message || `API error: ${res.status}`);
  }
}
