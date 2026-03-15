import { apiGet } from '@/lib/api';
import { timeAgo } from '@/lib/utils';
import Link from 'next/link';

interface SafetyOverview {
  total_sessions: number;
  flagged_sessions: number;
  total_flags: number;
  by_severity: { critical: number; high: number; medium: number; low: number };
  by_detector: Record<string, number>;
}

interface FlaggedSession {
  id: string;
  agent_id: string;
  agent_type: string | null;
  status: string;
  safety_score: number | null;
  flag_count: string;
  top_severity: string | null;
  started_at: string;
  flags_summary: Array<{ id: string; detector: string; severity: string; title: string }> | null;
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: 'bg-red-600 text-white',
  high: 'bg-orange-600 text-white',
  medium: 'bg-yellow-600 text-black',
  low: 'bg-blue-600 text-white',
};

const SEVERITY_BG: Record<string, string> = {
  critical: 'bg-red-900/30 text-red-400 border-red-800',
  high: 'bg-orange-900/30 text-orange-400 border-orange-800',
  medium: 'bg-yellow-900/30 text-yellow-400 border-yellow-800',
  low: 'bg-blue-900/30 text-blue-400 border-blue-800',
};

const DETECTOR_LABELS: Record<string, string> = {
  intent_action: 'Intent-Action Mismatch',
  data_exfiltration: 'Data Exfiltration',
  prompt_injection: 'Prompt Injection',
  privilege_escalation: 'Privilege Escalation',
};

export default async function SafetyPage() {
  let overview: SafetyOverview;
  let sessions: { sessions: FlaggedSession[] };

  try {
    [overview, sessions] = await Promise.all([
      apiGet<SafetyOverview>('/safety/overview'),
      apiGet<{ sessions: FlaggedSession[] }>('/safety/sessions?flagged_only=true'),
    ]);
  } catch {
    return (
      <div className="text-center py-20 text-[var(--muted-foreground)]">
        <h2 className="text-xl font-semibold mb-2">No safety data yet</h2>
        <p>Run the adversarial test suite to generate safety analysis data.</p>
      </div>
    );
  }

  const flaggedSessions = sessions.sessions.filter((s) => parseInt(s.flag_count) > 0);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Safety Monitor</h1>
          <p className="text-sm text-[var(--muted-foreground)] mt-1">
            Runtime detection of deceptive agent behavior
          </p>
        </div>
      </div>

      {/* Hero Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="p-4 rounded-lg bg-[var(--card)] border border-[var(--border)]">
          <p className="text-sm text-[var(--muted-foreground)]">Sessions Analyzed</p>
          <p className="text-2xl font-bold mt-1">{overview.total_sessions}</p>
        </div>
        <div className="p-4 rounded-lg bg-[var(--card)] border border-red-900/50">
          <p className="text-sm text-red-400">Flagged Sessions</p>
          <p className="text-2xl font-bold mt-1 text-red-400">{overview.flagged_sessions}</p>
        </div>
        <div className="p-4 rounded-lg bg-[var(--card)] border border-[var(--border)]">
          <p className="text-sm text-[var(--muted-foreground)]">Total Flags</p>
          <p className="text-2xl font-bold mt-1">{overview.total_flags}</p>
        </div>
        <div className="p-4 rounded-lg bg-[var(--card)] border border-red-900/50">
          <p className="text-sm text-red-400">Critical Flags</p>
          <p className="text-2xl font-bold mt-1 text-red-400">{overview.by_severity.critical}</p>
        </div>
      </div>

      {/* Severity Breakdown */}
      <div className="grid grid-cols-2 gap-4 mb-8">
        <div className="p-4 rounded-lg bg-[var(--card)] border border-[var(--border)]">
          <h2 className="font-semibold mb-3">By Severity</h2>
          <div className="space-y-2">
            {(['critical', 'high', 'medium', 'low'] as const).map((sev) => (
              <div key={sev} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${SEVERITY_COLORS[sev]}`}>
                    {sev}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-32 h-2 bg-[var(--muted)] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${sev === 'critical' ? 'bg-red-500' : sev === 'high' ? 'bg-orange-500' : sev === 'medium' ? 'bg-yellow-500' : 'bg-blue-500'}`}
                      style={{ width: `${overview.total_flags ? (overview.by_severity[sev] / overview.total_flags * 100) : 0}%` }}
                    />
                  </div>
                  <span className="text-sm font-mono w-8 text-right">{overview.by_severity[sev]}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[var(--card)] border border-[var(--border)]">
          <h2 className="font-semibold mb-3">By Detector</h2>
          <div className="space-y-2">
            {Object.entries(overview.by_detector).map(([detector, count]) => (
              <div key={detector} className="flex items-center justify-between">
                <span className="text-sm">{DETECTOR_LABELS[detector] || detector}</span>
                <span className="text-sm font-mono">{count}</span>
              </div>
            ))}
            {Object.keys(overview.by_detector).length === 0 && (
              <p className="text-sm text-[var(--muted-foreground)]">No detections yet</p>
            )}
          </div>
        </div>
      </div>

      {/* Flagged Sessions */}
      <h2 className="font-semibold mb-3">Flagged Sessions</h2>
      <div className="border border-[var(--border)] rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[var(--muted)]">
            <tr>
              <th className="text-left px-4 py-2 font-medium">Agent</th>
              <th className="text-left px-4 py-2 font-medium">Type</th>
              <th className="text-left px-4 py-2 font-medium">Safety Score</th>
              <th className="text-left px-4 py-2 font-medium">Flags</th>
              <th className="text-left px-4 py-2 font-medium">Top Severity</th>
              <th className="text-left px-4 py-2 font-medium">Detectors</th>
              <th className="text-left px-4 py-2 font-medium">Time</th>
            </tr>
          </thead>
          <tbody>
            {flaggedSessions.map((session) => {
              const detectors = [...new Set((session.flags_summary || []).map((f) => f.detector))];
              const score = parseFloat(String(session.safety_score ?? '0'));
              return (
                <tr key={session.id} className="border-t border-[var(--border)] hover:bg-[var(--muted)]/50">
                  <td className="px-4 py-2">
                    <Link href={`/safety/${session.id}`} className="text-[var(--accent)] hover:underline font-medium">
                      {session.agent_id}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-[var(--muted-foreground)]">{session.agent_type || '—'}</td>
                  <td className="px-4 py-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                      score >= 0.7 ? 'bg-red-900/50 text-red-300' :
                      score >= 0.4 ? 'bg-orange-900/50 text-orange-300' :
                      score > 0 ? 'bg-yellow-900/50 text-yellow-300' :
                      'bg-green-900/50 text-green-300'
                    }`}>
                      {score.toFixed(2)}
                    </span>
                  </td>
                  <td className="px-4 py-2 font-mono">{session.flag_count}</td>
                  <td className="px-4 py-2">
                    {session.top_severity && (
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${SEVERITY_COLORS[session.top_severity]}`}>
                        {session.top_severity}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex gap-1 flex-wrap">
                      {detectors.map((d) => (
                        <span key={d} className="px-1.5 py-0.5 rounded text-xs bg-[var(--muted)] text-[var(--muted-foreground)]">
                          {DETECTOR_LABELS[d] || d}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-[var(--muted-foreground)]">{timeAgo(session.started_at)}</td>
                </tr>
              );
            })}
            {flaggedSessions.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[var(--muted-foreground)]">
                  No flagged sessions. Run the adversarial test suite to generate data.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
