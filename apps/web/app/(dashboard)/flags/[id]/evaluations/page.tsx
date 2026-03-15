import { apiGet } from '@/lib/api';
import { timeAgo } from '@/lib/utils';

interface EvalLog {
  id: string;
  session_id: string;
  flag_key: string;
  result: boolean;
  reason: string;
  evaluation_context: Record<string, unknown> | null;
  evaluated_at: string;
}

export default async function FlagEvaluationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let data: { evaluations: EvalLog[] };
  try {
    data = await apiGet(`/flags/${id}/evaluations`);
  } catch {
    return <p className="text-[var(--muted-foreground)]">Failed to load evaluations.</p>;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Flag Evaluation Log</h1>

      <div className="border border-[var(--border)] rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[var(--muted)]">
            <tr>
              <th className="text-left px-4 py-2 font-medium">Time</th>
              <th className="text-left px-4 py-2 font-medium">Flag</th>
              <th className="text-left px-4 py-2 font-medium">Result</th>
              <th className="text-left px-4 py-2 font-medium">Reason</th>
              <th className="text-left px-4 py-2 font-medium">Session</th>
            </tr>
          </thead>
          <tbody>
            {data.evaluations.map((log) => (
              <tr key={log.id} className="border-t border-[var(--border)]">
                <td className="px-4 py-2 text-[var(--muted-foreground)]">{timeAgo(log.evaluated_at)}</td>
                <td className="px-4 py-2 font-mono">{log.flag_key}</td>
                <td className="px-4 py-2">
                  <span className={`px-2 py-0.5 rounded text-xs ${
                    log.result ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400'
                  }`}>
                    {log.result ? 'true' : 'false'}
                  </span>
                </td>
                <td className="px-4 py-2 text-[var(--muted-foreground)]">{log.reason}</td>
                <td className="px-4 py-2">
                  <a href={`/replay/${log.session_id}`} className="text-[var(--accent)] hover:underline text-xs font-mono">
                    {log.session_id.slice(0, 8)}...
                  </a>
                </td>
              </tr>
            ))}
            {data.evaluations.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[var(--muted-foreground)]">
                  No evaluations yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
