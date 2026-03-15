import { apiGet } from '@/lib/api';
import { formatCost, formatLatency, timeAgo } from '@/lib/utils';

interface EventsResponse {
  events: Array<{
    id: string;
    event_type: string;
    name: string | null;
    session_id: string;
    model: string | null;
    latency_ms: number | null;
    cost_cents: number | null;
    timestamp: string;
  }>;
  total: number;
}

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ event_type?: string; limit?: string; offset?: string }>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  if (params.event_type) query.set('event_type', params.event_type);
  query.set('limit', params.limit || '50');
  query.set('offset', params.offset || '0');

  let data: EventsResponse;
  try {
    data = await apiGet<EventsResponse>(`/analytics/events?${query}`);
  } catch {
    return <p className="text-[var(--muted-foreground)]">Failed to load events.</p>;
  }

  const eventTypes = ['llm_call', 'tool_call', 'decision', 'retrieval', 'error', 'human_handoff', 'output', 'custom'];

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Events</h1>

      {/* Filters */}
      <div className="flex gap-2 mb-4">
        <a
          href="/events"
          className={`px-3 py-1 rounded-full text-sm border ${!params.event_type ? 'bg-[var(--accent)] text-white border-[var(--accent)]' : 'border-[var(--border)] text-[var(--muted-foreground)]'}`}
        >
          All
        </a>
        {eventTypes.map((type) => (
          <a
            key={type}
            href={`/events?event_type=${type}`}
            className={`px-3 py-1 rounded-full text-sm border ${params.event_type === type ? 'bg-[var(--accent)] text-white border-[var(--accent)]' : 'border-[var(--border)] text-[var(--muted-foreground)]'}`}
          >
            {type}
          </a>
        ))}
      </div>

      {/* Table */}
      <div className="border border-[var(--border)] rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[var(--muted)]">
            <tr>
              <th className="text-left px-4 py-2 font-medium">Time</th>
              <th className="text-left px-4 py-2 font-medium">Type</th>
              <th className="text-left px-4 py-2 font-medium">Name</th>
              <th className="text-left px-4 py-2 font-medium">Model</th>
              <th className="text-right px-4 py-2 font-medium">Latency</th>
              <th className="text-right px-4 py-2 font-medium">Cost</th>
            </tr>
          </thead>
          <tbody>
            {data.events.map((event) => (
              <tr key={event.id} className="border-t border-[var(--border)] hover:bg-[var(--muted)]/50">
                <td className="px-4 py-2 text-[var(--muted-foreground)]">{timeAgo(event.timestamp)}</td>
                <td className="px-4 py-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                    event.event_type === 'error' ? 'bg-red-900/30 text-red-400' :
                    event.event_type === 'llm_call' ? 'bg-blue-900/30 text-blue-400' :
                    event.event_type === 'tool_call' ? 'bg-green-900/30 text-green-400' :
                    'bg-zinc-800 text-zinc-400'
                  }`}>
                    {event.event_type}
                  </span>
                </td>
                <td className="px-4 py-2">{event.name || '—'}</td>
                <td className="px-4 py-2 text-[var(--muted-foreground)]">{event.model || '—'}</td>
                <td className="px-4 py-2 text-right text-[var(--muted-foreground)]">
                  {event.latency_ms ? formatLatency(event.latency_ms) : '—'}
                </td>
                <td className="px-4 py-2 text-right text-[var(--muted-foreground)]">
                  {event.cost_cents ? formatCost(event.cost_cents) : '—'}
                </td>
              </tr>
            ))}
            {data.events.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[var(--muted-foreground)]">
                  No events found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-sm text-[var(--muted-foreground)] mt-2">{data.total} total events</p>
    </div>
  );
}
