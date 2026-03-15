import { apiGet } from '@/lib/api';
import { formatCost, formatLatency, timeAgo } from '@/lib/utils';
import Link from 'next/link';

interface SessionsResponse {
  sessions: Array<{
    id: string;
    agent_id: string;
    agent_type: string | null;
    status: string;
    total_cost_cents: number;
    total_latency_ms: number;
    total_steps: number;
    started_at: string;
    ended_at: string | null;
  }>;
}

export default async function ReplayListPage() {
  let data: SessionsResponse;
  try {
    data = await apiGet<SessionsResponse>('/sessions');
  } catch {
    return <p className="text-[var(--muted-foreground)]">Failed to load sessions.</p>;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Session Replay</h1>

      <div className="border border-[var(--border)] rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[var(--muted)]">
            <tr>
              <th className="text-left px-4 py-2 font-medium">Agent</th>
              <th className="text-left px-4 py-2 font-medium">Type</th>
              <th className="text-left px-4 py-2 font-medium">Status</th>
              <th className="text-right px-4 py-2 font-medium">Steps</th>
              <th className="text-right px-4 py-2 font-medium">Cost</th>
              <th className="text-right px-4 py-2 font-medium">Latency</th>
              <th className="text-left px-4 py-2 font-medium">Started</th>
            </tr>
          </thead>
          <tbody>
            {data.sessions.map((session) => (
              <tr key={session.id} className="border-t border-[var(--border)] hover:bg-[var(--muted)]/50">
                <td className="px-4 py-2">
                  <Link href={`/replay/${session.id}`} className="text-[var(--accent)] hover:underline">
                    {session.agent_id}
                  </Link>
                </td>
                <td className="px-4 py-2 text-[var(--muted-foreground)]">{session.agent_type || '—'}</td>
                <td className="px-4 py-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                    session.status === 'completed' ? 'bg-green-900/30 text-green-400' :
                    session.status === 'error' ? 'bg-red-900/30 text-red-400' :
                    'bg-yellow-900/30 text-yellow-400'
                  }`}>
                    {session.status}
                  </span>
                </td>
                <td className="px-4 py-2 text-right">{session.total_steps}</td>
                <td className="px-4 py-2 text-right text-[var(--muted-foreground)]">
                  {formatCost(session.total_cost_cents)}
                </td>
                <td className="px-4 py-2 text-right text-[var(--muted-foreground)]">
                  {formatLatency(session.total_latency_ms)}
                </td>
                <td className="px-4 py-2 text-[var(--muted-foreground)]">{timeAgo(session.started_at)}</td>
              </tr>
            ))}
            {data.sessions.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[var(--muted-foreground)]">
                  No sessions found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
