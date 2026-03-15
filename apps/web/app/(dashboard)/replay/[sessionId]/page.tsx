'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { formatCost, formatLatency } from '@/lib/utils';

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
  context_snapshot_hash: string | null;
  context_diff: unknown[] | null;
}

interface ReplayData {
  session: Record<string, unknown>;
  events: ReplayEvent[];
  reasoning: Array<{ event_id: string; reasoning_type: string; content: string; confidence: number }>;
  flag_evaluations: Array<{ flag_key: string; result: boolean; reason: string }>;
  context_snapshots: Array<{ hash: string; context: Record<string, unknown> }>;
  parent_session: Record<string, unknown> | null;
}

export default function ReplayPage() {
  const params = useParams();
  const [data, setData] = useState<ReplayData | null>(null);
  const [selectedStep, setSelectedStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/proxy/replay/${params.sessionId}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load');
        return res.json();
      })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [params.sessionId]);

  // Playback
  useEffect(() => {
    if (!playing || !data) return;
    const interval = setInterval(() => {
      setSelectedStep((prev) => {
        if (prev >= data.events.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1500);
    return () => clearInterval(interval);
  }, [playing, data]);

  if (error) return <p className="text-[var(--destructive)]">{error}</p>;
  if (!data) return <p className="text-[var(--muted-foreground)]">Loading replay...</p>;

  const session = data.session;
  const events = data.events;
  const currentEvent = events[selectedStep];

  return (
    <div>
      {/* Session Header */}
      <div className="mb-4 p-4 bg-[var(--card)] border border-[var(--border)] rounded-lg">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-bold">Session: {(session.agent_id as string)}</h1>
          <span className={`px-2 py-0.5 rounded text-xs font-medium ${
            session.status === 'completed' ? 'bg-green-900/30 text-green-400' :
            session.status === 'error' ? 'bg-red-900/30 text-red-400' :
            'bg-yellow-900/30 text-yellow-400'
          }`}>
            {session.status as string}
          </span>
        </div>
        <div className="flex gap-6 mt-2 text-sm text-[var(--muted-foreground)]">
          <span>Type: {(session.agent_type as string) || '—'}</span>
          <span>Model: {(session.model as string) || '—'}</span>
          <span>Steps: {events.length}</span>
          <span>Cost: {formatCost(session.total_cost_cents as number)}</span>
        </div>
      </div>

      {/* Main Replay Area */}
      <div className="flex gap-4" style={{ height: 'calc(100vh - 250px)' }}>
        {/* Timeline */}
        <div className="w-72 border border-[var(--border)] rounded-lg overflow-auto bg-[var(--card)]">
          <div className="p-2 border-b border-[var(--border)] flex items-center gap-2">
            <button
              onClick={() => setSelectedStep(Math.max(0, selectedStep - 1))}
              className="px-2 py-1 text-xs rounded bg-[var(--muted)] hover:bg-[var(--border)]"
            >
              Prev
            </button>
            <button
              onClick={() => setPlaying(!playing)}
              className="px-2 py-1 text-xs rounded bg-[var(--accent)] text-white"
            >
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              onClick={() => setSelectedStep(Math.min(events.length - 1, selectedStep + 1))}
              className="px-2 py-1 text-xs rounded bg-[var(--muted)] hover:bg-[var(--border)]"
            >
              Next
            </button>
          </div>
          {events.map((event, i) => (
            <button
              key={event.id}
              onClick={() => setSelectedStep(i)}
              className={`w-full text-left px-3 py-2 text-sm border-b border-[var(--border)] transition-colors ${
                i === selectedStep ? 'bg-[var(--accent)]/10 border-l-2 border-l-[var(--accent)]' : 'hover:bg-[var(--muted)]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-medium ${
                  event.event_type === 'error' ? 'text-red-400' :
                  event.event_type === 'llm_call' ? 'text-blue-400' :
                  event.event_type === 'tool_call' ? 'text-green-400' :
                  'text-zinc-400'
                }`}>
                  {event.event_type}
                </span>
                <span className="text-xs text-[var(--muted-foreground)]">#{event.step_number}</span>
              </div>
              <p className="text-xs text-[var(--muted-foreground)] truncate mt-0.5">
                {event.name || event.tool_name || event.model || '—'}
              </p>
              {event.cost_cents && (
                <p className="text-xs text-[var(--muted-foreground)]">{formatCost(event.cost_cents)}</p>
              )}
            </button>
          ))}
        </div>

        {/* Detail Panel */}
        <div className="flex-1 border border-[var(--border)] rounded-lg overflow-auto bg-[var(--card)] p-4">
          {currentEvent ? (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold">
                  Step {currentEvent.step_number}: {currentEvent.event_type}
                  {currentEvent.name && ` — ${currentEvent.name}`}
                </h2>
                <div className="flex gap-4 mt-1 text-sm text-[var(--muted-foreground)]">
                  {currentEvent.model && <span>Model: {currentEvent.model}</span>}
                  {currentEvent.latency_ms && <span>Latency: {formatLatency(currentEvent.latency_ms)}</span>}
                  {currentEvent.cost_cents && <span>Cost: {formatCost(currentEvent.cost_cents)}</span>}
                  {currentEvent.prompt_tokens && (
                    <span>Tokens: {currentEvent.prompt_tokens} + {currentEvent.completion_tokens}</span>
                  )}
                </div>
              </div>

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

              {/* Tool Status */}
              {currentEvent.tool_status && (
                <div>
                  <h3 className="text-sm font-medium mb-1">Tool Status</h3>
                  <span className={`px-2 py-0.5 rounded text-xs ${
                    currentEvent.tool_status === 'success' ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400'
                  }`}>
                    {currentEvent.tool_status}
                  </span>
                </div>
              )}

              {/* Reasoning */}
              {data.reasoning
                .filter((r) => r.event_id === currentEvent.id)
                .map((r, i) => (
                  <div key={i}>
                    <h3 className="text-sm font-medium mb-1">
                      Reasoning ({r.reasoning_type})
                      {r.confidence && <span className="text-[var(--muted-foreground)]"> — confidence: {r.confidence}</span>}
                    </h3>
                    <p className="text-sm text-[var(--muted-foreground)] bg-[var(--background)] p-3 rounded">
                      {r.content}
                    </p>
                  </div>
                ))}
            </div>
          ) : (
            <p className="text-[var(--muted-foreground)]">Select a step from the timeline</p>
          )}
        </div>
      </div>
    </div>
  );
}
