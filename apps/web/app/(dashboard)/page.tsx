import { apiGet } from '@/lib/api';
import type { OverviewMetrics } from '@agentwatch/shared';
import { formatCost, formatLatency, formatNumber } from '@/lib/utils';

export default async function DashboardPage() {
  let metrics: OverviewMetrics;
  try {
    metrics = await apiGet<OverviewMetrics>('/analytics/overview');
  } catch {
    return (
      <div className="text-center py-20 text-[var(--muted-foreground)]">
        <h2 className="text-xl font-semibold mb-2">No data yet</h2>
        <p>Start sending events with the AgentWatch SDK to see your dashboard.</p>
        <a href="/onboarding" className="text-[var(--accent)] hover:underline mt-2 inline-block">
          Get started
        </a>
      </div>
    );
  }

  const cards = [
    { label: 'Total Sessions', value: formatNumber(metrics.total_sessions) },
    { label: 'Total Events', value: formatNumber(metrics.total_events) },
    { label: 'Total Cost', value: formatCost(metrics.total_cost_cents) },
    { label: 'Avg Latency', value: formatLatency(metrics.avg_latency_ms) },
    { label: 'Error Rate', value: `${(metrics.error_rate * 100).toFixed(1)}%` },
    { label: 'Active Agents (24h)', value: formatNumber(metrics.active_agents_24h) },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Dashboard</h1>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
        {cards.map((card) => (
          <div
            key={card.label}
            className="p-4 rounded-lg bg-[var(--card)] border border-[var(--border)]"
          >
            <p className="text-sm text-[var(--muted-foreground)]">{card.label}</p>
            <p className="text-2xl font-bold mt-1">{card.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
