'use client';

import { useState, useEffect } from 'react';

interface ProjectInfo {
  id: string;
  name: string;
  publishable_key: string;
  secret_key: string;
}

export default function SettingsPage() {
  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [showSecret, setShowSecret] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    // We need to get the project info — for now, show the keys from a local approach
    // In production, this would fetch from the API
  }, []);

  function copyToClipboard(text: string, label: string) {
    navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Settings</h1>

      <div className="space-y-6 max-w-2xl">
        {/* API Keys */}
        <div className="p-4 bg-[var(--card)] border border-[var(--border)] rounded-lg">
          <h2 className="font-semibold mb-4">API Keys</h2>
          <p className="text-sm text-[var(--muted-foreground)] mb-4">
            Use the publishable key in your SDK. The secret key is for dashboard access.
          </p>

          {project ? (
            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium">Publishable Key</label>
                <div className="flex gap-2 mt-1">
                  <code className="flex-1 px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded text-sm font-mono">
                    {project.publishable_key}
                  </code>
                  <button
                    onClick={() => copyToClipboard(project.publishable_key, 'pub')}
                    className="px-3 py-2 bg-[var(--muted)] rounded text-sm hover:bg-[var(--border)]"
                  >
                    {copied === 'pub' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium">Secret Key</label>
                <div className="flex gap-2 mt-1">
                  <code className="flex-1 px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded text-sm font-mono">
                    {showSecret ? project.secret_key : '••••••••••••••••••••'}
                  </code>
                  <button
                    onClick={() => setShowSecret(!showSecret)}
                    className="px-3 py-2 bg-[var(--muted)] rounded text-sm hover:bg-[var(--border)]"
                  >
                    {showSecret ? 'Hide' : 'Reveal'}
                  </button>
                  <button
                    onClick={() => copyToClipboard(project.secret_key, 'sec')}
                    className="px-3 py-2 bg-[var(--muted)] rounded text-sm hover:bg-[var(--border)]"
                  >
                    {copied === 'sec' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--muted-foreground)]">
              Project info will be loaded after connecting with your secret key.
            </p>
          )}
        </div>

        {/* Navigation to sub-settings */}
        <div className="grid grid-cols-2 gap-4">
          <a
            href="/settings/retention"
            className="p-4 bg-[var(--card)] border border-[var(--border)] rounded-lg hover:border-[var(--accent)] transition-colors"
          >
            <h3 className="font-medium">Data Retention</h3>
            <p className="text-sm text-[var(--muted-foreground)] mt-1">
              Configure how long data is stored
            </p>
          </a>
          <a
            href="/settings/deletion"
            className="p-4 bg-[var(--card)] border border-[var(--border)] rounded-lg hover:border-[var(--accent)] transition-colors"
          >
            <h3 className="font-medium">Deletion Requests</h3>
            <p className="text-sm text-[var(--muted-foreground)] mt-1">
              GDPR right-to-be-forgotten
            </p>
          </a>
        </div>
      </div>
    </div>
  );
}
