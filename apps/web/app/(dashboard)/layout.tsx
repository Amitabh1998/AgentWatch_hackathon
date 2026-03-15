import { redirect } from 'next/navigation';
import { getSecretKey } from '@/lib/auth';
import Link from 'next/link';

const navItems = [
  { href: '/', label: 'Dashboard', icon: 'LayoutDashboard' },
  { href: '/safety', label: 'Safety', icon: 'Shield' },
  { href: '/events', label: 'Events', icon: 'Activity' },
  { href: '/replay', label: 'Replay', icon: 'Play' },
  { href: '/flags', label: 'Flags', icon: 'Flag' },
  { href: '/settings', label: 'Settings', icon: 'Settings' },
];

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const secretKey = await getSecretKey();
  if (!secretKey) redirect('/login');

  return (
    <div className="flex h-screen">
      {/* Sidebar */}
      <aside className="w-56 border-r border-[var(--border)] bg-[var(--background)] flex flex-col">
        <div className="p-4 border-b border-[var(--border)]">
          <h1 className="text-lg font-bold tracking-tight">AgentWatch</h1>
          <p className="text-xs text-[var(--muted-foreground)]">PostHog for AI Agents</p>
        </div>
        <nav className="flex-1 p-2 space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-2 px-3 py-2 rounded-md text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--muted)] transition-colors"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        <div className="p-6">{children}</div>
      </main>
    </div>
  );
}
