'use client';

import { useEffect, useState } from 'react';

interface Flag {
  id: string;
  key: string;
  name: string | null;
  description: string | null;
  enabled: boolean;
  rollout_percentage: number;
  filters: Record<string, unknown>;
  payload: Record<string, unknown>;
  evaluation_count_24h: number;
}

export default function FlagsPage() {
  const [flags, setFlags] = useState<Flag[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newFlag, setNewFlag] = useState({ key: '', name: '', description: '', rollout_percentage: 100 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchFlags();
  }, []);

  async function fetchFlags() {
    try {
      const res = await fetch('/api/proxy/flags');
      const data = await res.json();
      setFlags(data.flags || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  async function toggleFlag(id: string, enabled: boolean) {
    await fetch(`/api/proxy/flags/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    fetchFlags();
  }

  async function createFlag(e: React.FormEvent) {
    e.preventDefault();
    await fetch('/api/proxy/flags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newFlag),
    });
    setShowCreate(false);
    setNewFlag({ key: '', name: '', description: '', rollout_percentage: 100 });
    fetchFlags();
  }

  async function deleteFlag(id: string) {
    await fetch(`/api/proxy/flags/${id}`, { method: 'DELETE' });
    fetchFlags();
  }

  if (loading) return <p className="text-[var(--muted-foreground)]">Loading flags...</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Feature Flags</h1>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-md bg-[var(--accent)] text-white text-sm font-medium hover:opacity-90"
        >
          + New Flag
        </button>
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="mb-6 p-4 bg-[var(--card)] border border-[var(--border)] rounded-lg">
          <h2 className="font-semibold mb-3">Create Flag</h2>
          <form onSubmit={createFlag} className="space-y-3">
            <input
              placeholder="flag_key (lowercase, underscores)"
              value={newFlag.key}
              onChange={(e) => setNewFlag({ ...newFlag, key: e.target.value })}
              className="w-full px-3 py-2 rounded bg-[var(--background)] border border-[var(--border)] text-sm"
              required
            />
            <input
              placeholder="Display name"
              value={newFlag.name}
              onChange={(e) => setNewFlag({ ...newFlag, name: e.target.value })}
              className="w-full px-3 py-2 rounded bg-[var(--background)] border border-[var(--border)] text-sm"
            />
            <div>
              <label className="text-sm text-[var(--muted-foreground)]">
                Rollout: {newFlag.rollout_percentage}%
              </label>
              <input
                type="range"
                min={0}
                max={100}
                value={newFlag.rollout_percentage}
                onChange={(e) => setNewFlag({ ...newFlag, rollout_percentage: parseInt(e.target.value) })}
                className="w-full"
              />
            </div>
            <div className="flex gap-2">
              <button type="submit" className="px-4 py-2 rounded bg-[var(--accent)] text-white text-sm">
                Create
              </button>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded bg-[var(--muted)] text-sm"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Flag List */}
      <div className="space-y-3">
        {flags.map((flag) => (
          <div key={flag.id} className="p-4 bg-[var(--card)] border border-[var(--border)] rounded-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => toggleFlag(flag.id, !flag.enabled)}
                  className={`w-10 h-5 rounded-full relative transition-colors ${
                    flag.enabled ? 'bg-green-500' : 'bg-zinc-600'
                  }`}
                >
                  <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    flag.enabled ? 'left-5' : 'left-0.5'
                  }`} />
                </button>
                <div>
                  <span className="font-mono text-sm font-medium">{flag.key}</span>
                  {flag.name && <span className="text-[var(--muted-foreground)] ml-2 text-sm">{flag.name}</span>}
                </div>
              </div>
              <div className="flex items-center gap-4 text-sm text-[var(--muted-foreground)]">
                <span>Rollout: {flag.rollout_percentage}%</span>
                <span>Evals (24h): {flag.evaluation_count_24h}</span>
                <a href={`/flags/${flag.id}/evaluations`} className="text-[var(--accent)] hover:underline">
                  Logs
                </a>
                <button onClick={() => deleteFlag(flag.id)} className="text-red-400 hover:text-red-300">
                  Delete
                </button>
              </div>
            </div>
            {flag.description && (
              <p className="text-sm text-[var(--muted-foreground)] mt-1 ml-13">{flag.description}</p>
            )}
          </div>
        ))}
        {flags.length === 0 && (
          <p className="text-center text-[var(--muted-foreground)] py-8">No flags created yet</p>
        )}
      </div>
    </div>
  );
}
