import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AgentWatch — PostHog for AI Agents',
  description: 'Observability, testing, and optimization platform for AI agents',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
