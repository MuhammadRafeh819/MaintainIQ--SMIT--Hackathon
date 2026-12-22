import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { LayoutDashboard, LogOut, Package, TriangleAlert, ClipboardList, CalendarClock, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

// Internal app frame: deep-navy sidebar + content area.
// Nav grows phase by phase (Assets in Phase 3, Issues in Phase 5, ...).
const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/assets', label: 'Assets', icon: Package },
  { to: '/issues', label: 'Issues', icon: TriangleAlert },
  { to: '/my-work', label: 'My Work', icon: ClipboardList, technicianOnly: true },
  { to: '/schedule', label: 'Schedule', icon: CalendarClock },
  { to: '/users', label: 'Users', icon: Users, adminOnly: true },
];

export default function AppShell() {
  const location = useLocation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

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

  return (
    <div className="flex min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col overflow-y-auto bg-navy-950 text-white md:flex">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-700 to-teal-500 font-bold shadow-lg shadow-brand-700/30">
            M
          </div>
          <div>
            <p className="leading-tight font-semibold">MaintainIQ</p>
            <p className="text-[11px] tracking-widest text-white/50 uppercase">
              Maintenance OS
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV.filter(
          (item) =>
            (!item.adminOnly || user?.role === 'ADMIN') &&
            (!item.technicianOnly || user?.role === 'TECHNICIAN'),
        ).map(({ to, label, icon: Icon }) => (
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
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 px-4 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-bold">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{user?.name}</p>
              <p className="truncate text-xs text-white/50">{user?.email}</p>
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
          <p className="font-semibold">MaintainIQ</p>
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

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-white/10 bg-navy-950 px-1 py-1.5 md:hidden">
        {NAV.filter(
          (item) =>
            (!item.adminOnly || user?.role === 'ADMIN') &&
            (!item.technicianOnly || user?.role === 'TECHNICIAN'),
        ).map(
          ({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[10px] font-medium transition ${
                  isActive ? 'bg-brand-700 text-white' : 'text-white/60'
                }`
              }
            >
              <Icon size={19} />
              {label.replace('Dashboard', 'Home').replace('My Work', 'Work')}
            </NavLink>
          ),
        )}
      </nav>
    </div>
  );
}
