'use client';

import { useEffect, useState } from 'react';

interface RetentionPolicy {
  event_retention_days: number;
  session_retention_days: number;
  context_retention_days: number;
  auto_scrub_pii: boolean;
}

export default function RetentionPage() {
  const [policy, setPolicy] = useState<RetentionPolicy>({
    event_retention_days: 90,
    session_retention_days: 365,
    context_retention_days: 30,
    auto_scrub_pii: false,
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch('/api/proxy/retention')
      .then((res) => res.json())
      .then((data) => { if (data) setPolicy(data); })
      .catch(() => {});
  }, []);

  async function handleSave() {
    setSaving(true);
    await fetch('/api/proxy/retention', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(policy),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Data Retention</h1>

      <div className="max-w-lg space-y-6">
        <div className="p-4 bg-[var(--card)] border border-[var(--border)] rounded-lg space-y-4">
          <div>
            <label className="text-sm font-medium">Event Retention: {policy.event_retention_days} days</label>
            <input
              type="range" min={1} max={365}
              value={policy.event_retention_days}
              onChange={(e) => setPolicy({ ...policy, event_retention_days: parseInt(e.target.value) })}
              className="w-full mt-1"
            />
          </div>

          <div>
            <label className="text-sm font-medium">Session Retention: {policy.session_retention_days} days</label>
            <input
              type="range" min={1} max={730}
              value={policy.session_retention_days}
              onChange={(e) => setPolicy({ ...policy, session_retention_days: parseInt(e.target.value) })}
              className="w-full mt-1"
            />
          </div>

          <div>
            <label className="text-sm font-medium">Context Retention: {policy.context_retention_days} days</label>
            <input
              type="range" min={1} max={365}
              value={policy.context_retention_days}
              onChange={(e) => setPolicy({ ...policy, context_retention_days: parseInt(e.target.value) })}
              className="w-full mt-1"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={policy.auto_scrub_pii}
              onChange={(e) => setPolicy({ ...policy, auto_scrub_pii: e.target.checked })}
              className="rounded"
            />
            <label className="text-sm">Auto-scrub PII from stored data</label>
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-md bg-[var(--accent)] text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
        >
          {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}
