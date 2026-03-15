'use client';

import { useState } from 'react';

type Step = 'create' | 'install' | 'track' | 'verify' | 'done';

export default function OnboardingPage() {
  const [step, setStep] = useState<Step>('create');
  const [projectName, setProjectName] = useState('');
  const [keys, setKeys] = useState<{ publishable_key: string; secret_key: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [verified, setVerified] = useState(false);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/v1/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: projectName }),
      });
      const data = await res.json();
      setKeys(data);
      setStep('install');
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  function copyCode(text: string) {
    navigator.clipboard.writeText(text);
  }

  const sdkCode = `from agentwatch import AgentWatch

aw = AgentWatch(
    publishable_key="${keys?.publishable_key || 'aw_pub_xxx'}",
    api_url="http://localhost:4000"
)

with aw.session(agent_type="my_agent") as session:
    session.capture("custom", {"message": "Hello AgentWatch!"})
    session.set_outcome(resolved=True)`;

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
      <div className="w-full max-w-lg px-6 py-12">
        <h1 className="text-2xl font-bold text-center mb-8">Welcome to AgentWatch</h1>

        {/* Progress */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {['create', 'install', 'track', 'verify'].map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                step === s ? 'bg-[var(--accent)] text-white' :
                ['create', 'install', 'track', 'verify'].indexOf(step) > i ? 'bg-green-600 text-white' :
                'bg-[var(--muted)] text-[var(--muted-foreground)]'
              }`}>
                {i + 1}
              </div>
              {i < 3 && <div className="w-8 h-px bg-[var(--border)]" />}
            </div>
          ))}
        </div>

        {/* Step 1: Create Project */}
        {step === 'create' && (
          <form onSubmit={createProject} className="space-y-4">
            <h2 className="text-lg font-semibold">Create your project</h2>
            <input
              placeholder="Project name"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-full px-3 py-2 rounded bg-[var(--card)] border border-[var(--border)] text-sm"
              required
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 rounded bg-[var(--accent)] text-white font-medium hover:opacity-90 disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Project'}
            </button>
          </form>
        )}

        {/* Step 2: Install SDK */}
        {step === 'install' && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Install the SDK</h2>
            <div className="relative">
              <pre className="p-3 bg-[var(--card)] border border-[var(--border)] rounded text-sm font-mono">
                pip install agentwatch
              </pre>
              <button
                onClick={() => copyCode('pip install agentwatch')}
                className="absolute top-2 right-2 px-2 py-1 text-xs bg-[var(--muted)] rounded"
              >
                Copy
              </button>
            </div>
            <button
              onClick={() => setStep('track')}
              className="w-full py-2 rounded bg-[var(--accent)] text-white font-medium"
            >
              Next
            </button>
          </div>
        )}

        {/* Step 3: Add Tracking */}
        {step === 'track' && (
          <div className="space-y-4">
            <h2 className="text-lg font-semibold">Add tracking to your agent</h2>
            <div className="relative">
              <pre className="p-3 bg-[var(--card)] border border-[var(--border)] rounded text-xs font-mono overflow-auto max-h-64">
                {sdkCode}
              </pre>
              <button
                onClick={() => copyCode(sdkCode)}
                className="absolute top-2 right-2 px-2 py-1 text-xs bg-[var(--muted)] rounded"
              >
                Copy
              </button>
            </div>
            <button
              onClick={() => setStep('verify')}
              className="w-full py-2 rounded bg-[var(--accent)] text-white font-medium"
            >
              I&apos;ve added the code
            </button>
          </div>
        )}

        {/* Step 4: Verify */}
        {step === 'verify' && (
          <div className="space-y-4 text-center">
            <h2 className="text-lg font-semibold">Run your agent</h2>
            <p className="text-[var(--muted-foreground)]">
              Run your Python script and we&apos;ll detect the first event.
            </p>
            {!verified ? (
              <div className="py-8">
                <div className="animate-pulse text-[var(--muted-foreground)]">Waiting for first event...</div>
                <button
                  onClick={() => { setVerified(true); setStep('done'); }}
                  className="mt-4 text-sm text-[var(--accent)] hover:underline"
                >
                  Skip verification
                </button>
              </div>
            ) : null}
          </div>
        )}

        {/* Done */}
        {step === 'done' && keys && (
          <div className="space-y-4 text-center">
            <h2 className="text-lg font-semibold">You&apos;re all set!</h2>
            <p className="text-[var(--muted-foreground)]">
              Save your secret key to access the dashboard:
            </p>
            <pre className="p-3 bg-[var(--card)] border border-[var(--border)] rounded text-sm font-mono break-all">
              {keys.secret_key}
            </pre>
            <a
              href="/login"
              className="inline-block w-full py-2 rounded bg-[var(--accent)] text-white font-medium text-center"
            >
              Go to Dashboard
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
