'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const [secretKey, setSecretKey] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      // Verify the key by making a test request
      const res = await fetch('/api/v1/analytics/overview', {
        headers: { Authorization: `Bearer ${secretKey}` },
      });

      if (!res.ok) {
        setError('Invalid secret key');
        setLoading(false);
        return;
      }

      // Set the key via server action
      await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secretKey }),
      });

      router.push('/');
    } catch {
      setError('Failed to connect to API');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight">AgentWatch</h1>
        <p className="text-[var(--muted-foreground)] mt-2">
          Enter your project secret key to access the dashboard
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="secretKey" className="block text-sm font-medium mb-1">
            Secret Key
          </label>
          <input
            id="secretKey"
            type="password"
            value={secretKey}
            onChange={(e) => setSecretKey(e.target.value)}
            placeholder="aw_sec_..."
            className="w-full px-3 py-2 rounded-md bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            required
          />
        </div>

        {error && (
          <p className="text-sm text-[var(--destructive)]">{error}</p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2 px-4 rounded-md bg-[var(--accent)] text-white font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
        >
          {loading ? 'Connecting...' : 'Connect'}
        </button>
      </form>

      <p className="text-center text-sm text-[var(--muted-foreground)]">
        Don&apos;t have a project?{' '}
        <a href="/onboarding" className="text-[var(--accent)] hover:underline">
          Create one
        </a>
      </p>
    </div>
  );
}
