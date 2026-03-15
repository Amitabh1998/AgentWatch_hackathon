import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const API_URL = process.env.API_URL || 'http://localhost:4000';

/**
 * Proxy API route that forwards client-side requests to the Express API
 * with the secret key from the httpOnly cookie.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxy(request, await params, 'GET');
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxy(request, await params, 'POST');
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxy(request, await params, 'PATCH');
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxy(request, await params, 'DELETE');
}

async function proxy(request: NextRequest, params: { path: string[] }, method: string) {
  const cookieStore = await cookies();
  const secretKey = cookieStore.get('aw_secret_key')?.value;

  if (!secretKey) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const path = params.path.join('/');
  const url = new URL(`/api/v1/${path}`, API_URL);

  // Forward query params
  request.nextUrl.searchParams.forEach((value, key) => {
    url.searchParams.set(key, value);
  });

  const headers: Record<string, string> = {
    'Authorization': `Bearer ${secretKey}`,
  };

  let body: string | undefined;
  if (method !== 'GET' && method !== 'DELETE') {
    try {
      const json = await request.json();
      body = JSON.stringify(json);
      headers['Content-Type'] = 'application/json';
    } catch {
      // no body
    }
  }

  const res = await fetch(url.toString(), {
    method,
    headers,
    body,
  });

  if (res.status === 204) {
    return new NextResponse(null, { status: 204 });
  }

  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
