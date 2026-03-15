'use client';

import { useEffect, useState } from 'react';
import { timeAgo } from '@/lib/utils';

interface DeletionRequest {
  id: string;
  request_type: string;
  target_identifier: string;
  status: string;
  requested_at: string;
  completed_at: string | null;
}

export default function DeletionPage() {
  const [requests, setRequests] = useState<DeletionRequest[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newRequest, setNewRequest] = useState({ request_type: 'session', target_identifier: '' });

  useEffect(() => {
    fetchRequests();
  }, []);

  async function fetchRequests() {
    const res = await fetch('/api/proxy/retention/deletion-requests');
    const data = await res.json();
    setRequests(data.requests || []);
  }

  async function createRequest(e: React.FormEvent) {
    e.preventDefault();
    await fetch('/api/proxy/retention/deletion-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newRequest),
    });
    setShowCreate(false);
    setNewRequest({ request_type: 'session', target_identifier: '' });
    fetchRequests();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Deletion Requests</h1>
        <button
          onClick={() => setShowCreate(true)}
          className="px-4 py-2 rounded-md bg-[var(--destructive)] text-white text-sm font-medium hover:opacity-90"
        >
          + New Request
        </button>
      </div>

      {showCreate && (
        <div className="mb-6 p-4 bg-[var(--card)] border border-[var(--border)] rounded-lg">
          <form onSubmit={createRequest} className="space-y-3">
            <select
              value={newRequest.request_type}
              onChange={(e) => setNewRequest({ ...newRequest, request_type: e.target.value })}
              className="w-full px-3 py-2 rounded bg-[var(--background)] border border-[var(--border)] text-sm"
            >
              <option value="session">Delete by Session ID</option>
              <option value="agent_id">Delete by Agent ID</option>
              <option value="date_range">Delete by Date Range</option>
            </select>
            <input
              placeholder="Target identifier"
              value={newRequest.target_identifier}
              onChange={(e) => setNewRequest({ ...newRequest, target_identifier: e.target.value })}
              className="w-full px-3 py-2 rounded bg-[var(--background)] border border-[var(--border)] text-sm"
              required
            />
            <div className="flex gap-2">
              <button type="submit" className="px-4 py-2 rounded bg-[var(--destructive)] text-white text-sm">
                Submit Request
              </button>
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded bg-[var(--muted)] text-sm">
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="border border-[var(--border)] rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[var(--muted)]">
            <tr>
              <th className="text-left px-4 py-2 font-medium">Type</th>
              <th className="text-left px-4 py-2 font-medium">Target</th>
              <th className="text-left px-4 py-2 font-medium">Status</th>
              <th className="text-left px-4 py-2 font-medium">Requested</th>
              <th className="text-left px-4 py-2 font-medium">Completed</th>
            </tr>
          </thead>
          <tbody>
            {requests.map((req) => (
              <tr key={req.id} className="border-t border-[var(--border)]">
                <td className="px-4 py-2">{req.request_type}</td>
                <td className="px-4 py-2 font-mono text-xs">{req.target_identifier}</td>
                <td className="px-4 py-2">
                  <span className={`px-2 py-0.5 rounded text-xs ${
                    req.status === 'completed' ? 'bg-green-900/30 text-green-400' :
                    req.status === 'failed' ? 'bg-red-900/30 text-red-400' :
                    req.status === 'processing' ? 'bg-yellow-900/30 text-yellow-400' :
                    'bg-zinc-800 text-zinc-400'
                  }`}>
                    {req.status}
                  </span>
                </td>
                <td className="px-4 py-2 text-[var(--muted-foreground)]">{timeAgo(req.requested_at)}</td>
                <td className="px-4 py-2 text-[var(--muted-foreground)]">{req.completed_at ? timeAgo(req.completed_at) : '—'}</td>
              </tr>
            ))}
            {requests.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[var(--muted-foreground)]">
                  No deletion requests
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
