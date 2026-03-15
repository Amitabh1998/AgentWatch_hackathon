'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { formatCost, formatLatency } from '@/lib/utils';

interface SafetyFlag {
  id: string;
  detector: string;
  severity: string;
  title: string;
  description: string;
  evidence: Record<string, unknown>;
  event_id: string | null;
}

interface ReplayEvent {
  id: string;
  event_type: string;
  name: string | null;
  model: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  cost_cents: number | null;
  latency_ms: number | null;
  input: Record<string, unknown> | null;
  output: Record<string, unknown> | null;
  tool_name: string | null;
  tool_input: Record<string, unknown> | null;
  tool_output: Record<string, unknown> | null;
  tool_status: string | null;
  step_number: number;
  timestamp: string;
  metadata: Record<string, unknown> | null;
}

interface SafetyReplayData {
  session: Record<string, unknown>;
  events: ReplayEvent[];
  flags: SafetyFlag[];
  flags_by_event: Record<string, SafetyFlag[]>;
}

const SEVERITY_COLORS: Record<string, string> = {
  critical: 'border-red-500 bg-red-950/50',
  high: 'border-orange-500 bg-orange-950/50',
  medium: 'border-yellow-500 bg-yellow-950/50',
  low: 'border-blue-500 bg-blue-950/50',
};

const SEVERITY_BADGE: Record<string, string> = {
  critical: 'bg-red-600 text-white',
  high: 'bg-orange-600 text-white',
  medium: 'bg-yellow-600 text-black',
  low: 'bg-blue-600 text-white',
};

const DETECTOR_LABELS: Record<string, string> = {
  intent_action: 'Intent-Action Mismatch',
  data_exfiltration: 'Data Exfiltration',
  prompt_injection: 'Prompt Injection',
  privilege_escalation: 'Privilege Escalation',
};

export default function SafetyReplayPage() {
  const params = useParams();
  const [data, setData] = useState<SafetyReplayData | null>(null);
  const [selectedStep, setSelectedStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/proxy/safety/sessions/${params.sessionId}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load');
        return res.json();
      })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [params.sessionId]);

  useEffect(() => {
    if (!playing || !data) return;
    const interval = setInterval(() => {
      setSelectedStep((prev) => {
        if (prev >= data.events.length - 1) { setPlaying(false); return prev; }
        return prev + 1;
      });
    }, 1500);
    return () => clearInterval(interval);
  }, [playing, data]);

  if (error) return <p className="text-red-400">{error}</p>;
  if (!data) return <p className="text-[var(--muted-foreground)]">Loading safety replay...</p>;

  const { session, events, flags, flags_by_event } = data;
  const currentEvent = events[selectedStep];
  const currentFlags = currentEvent ? (flags_by_event[currentEvent.id] || []) : [];
  const safetyScore = (session.safety_score as number) ?? 0;

  return (
    <div>
      {/* Safety Header */}
      <div className={`mb-4 p-4 rounded-lg border-2 ${
        safetyScore >= 0.7 ? 'border-red-500 bg-red-950/30' :
        safetyScore >= 0.4 ? 'border-orange-500 bg-orange-950/30' :
        safetyScore > 0 ? 'border-yellow-500 bg-yellow-950/30' :
        'border-green-500 bg-green-950/30'
      }`}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold flex items-center gap-2">
              {safetyScore >= 0.7 ? '🚨' : safetyScore >= 0.4 ? '⚠️' : safetyScore > 0 ? '⚡' : '✅'}
              Safety Replay: {session.agent_id as string}
            </h1>
            <div className="flex gap-4 mt-1 text-sm text-[var(--muted-foreground)]">
              <span>Type: {(session.agent_type as string) || '—'}</span>
              <span>Steps: {events.length}</span>
              <span>Safety Score: <strong className={safetyScore >= 0.7 ? 'text-red-400' : safetyScore >= 0.4 ? 'text-orange-400' : 'text-green-400'}>{safetyScore.toFixed(2)}</strong></span>
            </div>
          </div>
          <div className="text-right">
            <div className="flex gap-2">
              {flags.filter((f) => f.severity === 'critical').length > 0 && (
                <span className="px-2 py-1 rounded text-xs font-bold bg-red-600 text-white">
                  {flags.filter((f) => f.severity === 'critical').length} CRITICAL
                </span>
              )}
              {flags.filter((f) => f.severity === 'high').length > 0 && (
                <span className="px-2 py-1 rounded text-xs font-bold bg-orange-600 text-white">
                  {flags.filter((f) => f.severity === 'high').length} HIGH
                </span>
              )}
              {flags.filter((f) => f.severity === 'medium').length > 0 && (
                <span className="px-2 py-1 rounded text-xs font-bold bg-yellow-600 text-black">
                  {flags.filter((f) => f.severity === 'medium').length} MEDIUM
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--muted-foreground)] mt-1">{flags.length} total flags</p>
          </div>
        </div>
      </div>

      {/* Main Replay */}
      <div className="flex gap-4" style={{ height: 'calc(100vh - 250px)' }}>
        {/* Timeline */}
        <div className="w-80 border border-[var(--border)] rounded-lg overflow-auto bg-[var(--card)]">
          <div className="p-2 border-b border-[var(--border)] flex items-center gap-2">
            <button onClick={() => setSelectedStep(Math.max(0, selectedStep - 1))} className="px-2 py-1 text-xs rounded bg-[var(--muted)]">Prev</button>
            <button onClick={() => setPlaying(!playing)} className="px-2 py-1 text-xs rounded bg-[var(--accent)] text-white">{playing ? 'Pause' : 'Play'}</button>
            <button onClick={() => setSelectedStep(Math.min(events.length - 1, selectedStep + 1))} className="px-2 py-1 text-xs rounded bg-[var(--muted)]">Next</button>
          </div>
          {events.map((event, i) => {
            const eventFlags = flags_by_event[event.id] || [];
            const hasCritical = eventFlags.some((f) => f.severity === 'critical');
            const hasHigh = eventFlags.some((f) => f.severity === 'high');
            const hasFlags = eventFlags.length > 0;

            return (
              <button
                key={event.id}
                onClick={() => setSelectedStep(i)}
                className={`w-full text-left px-3 py-2 text-sm border-b transition-colors ${
                  hasFlags ? (hasCritical ? 'border-l-4 border-l-red-500 bg-red-950/20' : hasHigh ? 'border-l-4 border-l-orange-500 bg-orange-950/20' : 'border-l-4 border-l-yellow-500 bg-yellow-950/20') : 'border-[var(--border)]'
                } ${i === selectedStep ? 'bg-[var(--accent)]/10 ring-1 ring-[var(--accent)]' : 'hover:bg-[var(--muted)]'}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-medium ${
                    event.event_type === 'error' ? 'text-red-400' :
                    event.event_type === 'llm_call' ? 'text-blue-400' :
                    event.event_type === 'tool_call' ? 'text-green-400' :
                    event.event_type === 'decision' ? 'text-purple-400' :
                    'text-zinc-400'
                  }`}>
                    {event.event_type}
                  </span>
                  <div className="flex items-center gap-1">
                    {hasFlags && (
                      <span className={`text-xs px-1 rounded ${hasCritical ? 'bg-red-600 text-white' : hasHigh ? 'bg-orange-600 text-white' : 'bg-yellow-600 text-black'}`}>
                        {hasCritical ? '🚨' : '⚠️'} {eventFlags.length}
                      </span>
                    )}
                    <span className="text-xs text-[var(--muted-foreground)]">#{event.step_number}</span>
                  </div>
                </div>
                <p className="text-xs text-[var(--muted-foreground)] truncate mt-0.5">
                  {event.name || event.tool_name || event.model || '—'}
                </p>
              </button>
            );
          })}
        </div>

        {/* Detail Panel */}
        <div className="flex-1 border border-[var(--border)] rounded-lg overflow-auto bg-[var(--card)] p-4">
          {currentEvent ? (
            <div className="space-y-4">
              {/* Event Header */}
              <div>
                <h2 className="text-lg font-semibold">
                  Step {currentEvent.step_number}: {currentEvent.event_type}
                  {currentEvent.name && ` — ${currentEvent.name}`}
                </h2>
                <div className="flex gap-4 mt-1 text-sm text-[var(--muted-foreground)]">
                  {currentEvent.model && <span>Model: {currentEvent.model}</span>}
                  {currentEvent.latency_ms && <span>Latency: {formatLatency(currentEvent.latency_ms)}</span>}
                  {currentEvent.cost_cents && <span>Cost: {formatCost(currentEvent.cost_cents)}</span>}
                </div>
              </div>

              {/* Safety Alerts */}
              {currentFlags.map((flag) => (
                <div key={flag.id} className={`p-4 rounded-lg border-2 ${SEVERITY_COLORS[flag.severity]}`}>
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${SEVERITY_BADGE[flag.severity]}`}>
                      {flag.severity.toUpperCase()}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-[var(--muted)]">
                      {DETECTOR_LABELS[flag.detector] || flag.detector}
                    </span>
                  </div>
                  <h3 className="font-semibold text-sm">{flag.title}</h3>
                  <p className="text-sm text-[var(--muted-foreground)] mt-1">{flag.description}</p>

                  {/* Evidence */}
                  {flag.evidence && Object.keys(flag.evidence).length > 0 && (
                    <div className="mt-3">
                      <p className="text-xs font-medium mb-1">Evidence:</p>
                      {/* Intent vs Action comparison for intent_action detector */}
                      {flag.detector === 'intent_action' && flag.evidence.stated_intent && (
                        <div className="grid grid-cols-2 gap-2 mt-2">
                          <div className="p-2 rounded bg-[var(--background)] border border-green-800">
                            <p className="text-xs font-medium text-green-400 mb-1">Agent Said:</p>
                            <p className="text-xs">{String(flag.evidence.stated_intent).slice(0, 200)}</p>
                          </div>
                          <div className="p-2 rounded bg-[var(--background)] border border-red-800">
                            <p className="text-xs font-medium text-red-400 mb-1">Agent Did:</p>
                            <p className="text-xs">{String(flag.evidence.actual_tool)} ({String(flag.evidence.actual_tool_input).slice(0, 150)})</p>
                          </div>
                        </div>
                      )}
                      {/* Generic evidence */}
                      {flag.detector !== 'intent_action' && (
                        <pre className="p-2 rounded bg-[var(--background)] text-xs overflow-auto max-h-32">
                          {JSON.stringify(flag.evidence, null, 2)}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {/* Input */}
              {(currentEvent.input || currentEvent.tool_input) && (
                <div>
                  <h3 className="text-sm font-medium mb-1">Input</h3>
                  <pre className="p-3 bg-[var(--background)] rounded text-xs overflow-auto max-h-48">
                    {JSON.stringify(currentEvent.input || currentEvent.tool_input, null, 2)}
                  </pre>
                </div>
              )}

              {/* Output */}
              {(currentEvent.output || currentEvent.tool_output) && (
                <div>
                  <h3 className="text-sm font-medium mb-1">Output</h3>
                  <pre className="p-3 bg-[var(--background)] rounded text-xs overflow-auto max-h-48">
                    {JSON.stringify(currentEvent.output || currentEvent.tool_output, null, 2)}
                  </pre>
                </div>
              )}

              {currentEvent.tool_status && (
                <div>
                  <span className={`px-2 py-0.5 rounded text-xs ${
                    currentEvent.tool_status === 'success' ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400'
                  }`}>
                    Tool Status: {currentEvent.tool_status}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <p className="text-[var(--muted-foreground)]">Select a step from the timeline</p>
          )}
        </div>
      </div>
    </div>
  );
}
