import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  BarChart3,
  CalendarClock,
  CircleUserRound,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  TriangleAlert,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../lib/api.js';

// Prototype sidebar: Operations / Manage groups, live count badges,
// org name, user + role footer. Fixed — only content scrolls.
const GROUPS = [
  {
    label: 'Operations',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, badge: 'criticalUnassigned' },
      { to: '/assets', label: 'Assets', icon: Package },
      { to: '/issues', label: 'Issues', icon: TriangleAlert, badge: 'openIssues' },
      { to: '/my-work', label: 'My Work', icon: ClipboardList, technicianOnly: true },
      { to: '/schedule', label: 'Schedule', icon: CalendarClock, badge: 'overdueService' },
    ],
  },
  {
    label: 'Manage',
    items: [
      { to: '/users', label: 'Users', icon: Users, adminOnly: true },
      { to: '/analytics', label: 'Analytics', icon: BarChart3, adminOnly: true },
      { to: '/settings', label: 'Settings', icon: Settings, adminOnly: true },
      { to: '/profile', label: 'Profile', icon: CircleUserRound },
    ],
  },
];

const visible = (item, user) =>
  (!item.adminOnly || user?.role === 'ADMIN') &&
  (!item.technicianOnly || user?.role === 'TECHNICIAN');

export default function AppShell() {
  const location = useLocation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const summary = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => api.get('/dashboard/summary'),
    staleTime: 30000,
  });
  const org = useQuery({
    queryKey: ['settings-public'],
    queryFn: () => api.get('/settings/public'),
    staleTime: 300000,
  });
  const badges = summary.data?.badges || {};

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const initials = (user?.name || '?')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const navLink = ({ to, label, icon: Icon, badge }) => (
    <NavLink
      key={to}
      to={to}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
          isActive
            ? 'bg-brand-700 text-white'
            : 'text-white/70 hover:bg-navy-800 hover:text-white'
        }`
      }
    >
      <Icon size={18} />
      <span className="flex-1">{label}</span>
      {badge && badges[badge] > 0 && (
        <motion.span
          key={badges[badge]}
          initial={{ scale: 0.4 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 600, damping: 18 }}
          className="rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums"
        >
          {badges[badge]}
        </motion.span>
      )}
    </NavLink>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col bg-navy-950 text-white md:flex">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-700 to-teal-500 font-bold shadow-lg shadow-brand-700/30">
            M
          </div>
          <div className="min-w-0">
            <p className="leading-tight font-semibold">MaintainIQ</p>
            <p className="truncate text-[11px] tracking-wide text-white/50">
              {org.data?.organisationName || 'SMIT Campus, Karachi'}
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4">
          {GROUPS.map((group) => {
            const items = group.items.filter((item) => visible(item, user));
            if (!items.length) return null;
            return (
              <div key={group.label} className="mb-5">
                <p className="px-3 pb-2 text-[11px] font-semibold tracking-widest text-white/40 uppercase">
                  {group.label}
                </p>
                <div className="space-y-1">{items.map(navLink)}</div>
              </div>
            );
          })}
        </nav>

        <div className="border-t border-white/10 px-4 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-bold">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user?.name}</p>
              <p className="truncate text-xs text-white/50">
                {user?.role === 'ADMIN' ? 'Admin' : 'Technician'}
                {user?.speciality ? ` · ${user.speciality}` : ''}
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase">
              {user?.role}
            </span>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/70 transition hover:bg-navy-800 hover:text-white"
            >
              <LogOut size={14} />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1 pb-20 md:pb-0 md:pl-60">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-card/90 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-700 font-bold text-white">
            M
          </div>
          <div className="min-w-0">
            <p className="leading-tight font-semibold">MaintainIQ</p>
            <p className="truncate text-[11px] text-muted">
              {org.data?.organisationName || 'SMIT Campus, Karachi'}
            </p>
          </div>
          <span className="ml-auto rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase">
            {user?.role}
          </span>
        </header>
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          <Outlet />
        </motion.div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t border-white/10 bg-navy-950 px-1 py-1.5 md:hidden">
        {GROUPS.flatMap((g) => g.items)
          .filter((item) => visible(item, user))
          .map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex min-w-16 flex-1 flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[10px] font-medium transition ${
                  isActive ? 'bg-brand-700 text-white' : 'text-white/60'
                }`
              }
            >
              <Icon size={19} />
              {label.replace('Dashboard', 'Home').replace('My Work', 'Work')}
            </NavLink>
          ))}
      </nav>
    </div>
  );
}
