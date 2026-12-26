import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Search,
  Briefcase,
  FileText,
  Award,
  BarChart3,
  Star,
  User,
  LogOut,
  Menu,
  X,
  PlusCircle,
  Wrench,
  ShieldCheck,
  ExternalLink,
  Gavel,
} from 'lucide-react';
import BrandLogo from '../components/ui/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useBackendHealth } from '../hooks/useBackendHealth';
import { getInitials } from '../utils/format';

function getNavItems(role) {
  if (role === 'admin') {
    return [
      { to: '/dashboard/admin', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/dashboard/admin/skills', label: 'Skills Catalog', icon: Wrench },
      { to: '/dashboard/admin/gigs', label: 'All Gigs', icon: Briefcase },
      { to: '/dashboard/admin/bids', label: 'All Bids', icon: Gavel },
      { to: '/contracts', label: 'Contracts', icon: FileText },
      { to: '/reports', label: 'Reports & CSV', icon: BarChart3 },
      { to: '/profile', label: 'Profile', icon: User },
    ];
  }

  if (role === 'client') {
    return [
      { to: '/dashboard/client', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/dashboard/client/gigs/new', label: 'Post a Gig', icon: PlusCircle },
      { to: '/dashboard/client/gigs', label: 'My Gigs & Bids', icon: Briefcase, end: true },
      { to: '/contracts', label: 'Contracts', icon: FileText },
      { to: '/reports', label: 'Project Reports', icon: BarChart3 },
      { to: '/gigs', label: 'Marketplace', icon: Search },
      { to: '/profile', label: 'Profile & Reviews', icon: User },
    ];
  }

  return [
    { to: '/dashboard/freelancer', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/gigs', label: 'Find Work', icon: Search },
    { to: '/dashboard/freelancer/bids', label: 'My Bids', icon: Gavel },
    { to: '/contracts', label: 'Contracts', icon: FileText },
    { to: '/dashboard/freelancer/skills', label: 'My Skills', icon: Award },
    { to: '/reports', label: 'Earnings & CSV', icon: BarChart3 },
    { to: '/profile', label: 'Profile & Reviews', icon: Star },
  ];
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const { status: apiStatus } = useBackendHealth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const items = getNavItems(user?.role);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const roleStyle = {
    admin: 'bg-indigo-500/20 text-indigo-300 ring-indigo-500/30',
    client: 'bg-sky-500/20 text-sky-300 ring-sky-500/30',
    freelancer: 'bg-emerald-500/20 text-emerald-300 ring-emerald-500/30',
  }[user?.role] || 'bg-slate-700 text-slate-200';

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-slate-950 text-slate-300">
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
        <BrandLogo dark />
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 py-4">
        <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold text-white">
            {getInitials(user?.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
            <span
              className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ${roleStyle}`}
            >
              {user?.role === 'admin' && <ShieldCheck className="h-3 w-3" />}
              {user?.role}
            </span>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-3 space-y-1">
        <Link
          to="/"
          className="flex items-center gap-3 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-400 hover:bg-slate-900 hover:text-white transition"
        >
          <ExternalLink className="h-4 w-4" />
          Public Marketplace
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-rose-400 hover:bg-rose-950/60 hover:text-rose-300 transition"
        >
          <LogOut className="h-4 w-4" />
          Log out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        <SidebarContent />
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl">
            <SidebarContent />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-4 sm:px-6 lg:px-8 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="text-xs font-semibold text-slate-500 hidden sm:block">
              Connected Backend:{' '}
              <span className="text-slate-900">Phase 1 · SQLite REST API</span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              <span
                className={`h-2 w-2 rounded-full ${
                  apiStatus === 'online'
                    ? 'bg-emerald-500'
                    : apiStatus === 'offline'
                      ? 'bg-rose-500'
                      : 'bg-amber-400 animate-pulse'
                }`}
              />
              {apiStatus === 'online' ? 'API Online' : apiStatus === 'offline' ? 'API Offline' : 'Checking'}
            </span>
            <Link
              to="/profile"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-[10px] font-bold text-white">
                {getInitials(user?.name)}
              </span>
              <span className="hidden sm:inline">{user?.name}</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
