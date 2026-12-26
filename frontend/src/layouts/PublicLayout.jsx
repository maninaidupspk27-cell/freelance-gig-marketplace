import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Menu, X, LogOut, LayoutDashboard, User } from 'lucide-react';
import BrandLogo from '../components/ui/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { useBackendHealth } from '../hooks/useBackendHealth';
import { getDashboardPath, getInitials } from '../utils/format';

export default function PublicLayout() {
  const { isAuthenticated, user, logout } = useAuth();
  const { status: apiStatus } = useBackendHealth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `text-sm font-semibold transition ${
      isActive ? 'text-emerald-700' : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <BrandLogo />
            <nav className="hidden md:flex items-center gap-6">
              <NavLink to="/" end className={navLinkClass}>
                Home
              </NavLink>
              <NavLink to="/gigs" className={navLinkClass}>
                Find Work
              </NavLink>
              <a href="/#how-it-works" className="text-sm font-semibold text-slate-600 hover:text-slate-900 transition">
                How It Works
              </a>
              <a href="/#categories" className="text-sm font-semibold text-slate-600 hover:text-slate-900 transition">
                Categories
              </a>
            </nav>
          </div>

          <div className="hidden md:flex items-center gap-3">
            <span
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600"
              title="Phase 1 SQLite API connection status"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  apiStatus === 'online'
                    ? 'bg-emerald-500'
                    : apiStatus === 'offline'
                      ? 'bg-rose-500'
                      : 'bg-amber-400 animate-pulse'
                }`}
              />
              {apiStatus === 'online' ? 'API Online' : apiStatus === 'offline' ? 'API Offline' : 'Connecting'}
            </span>

            {isAuthenticated ? (
              <>
                <Link to={getDashboardPath(user.role)} className="btn-secondary py-2 px-3.5">
                  <LayoutDashboard className="h-4 w-4" />
                  Dashboard
                </Link>
                <Link
                  to="/profile"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white hover:bg-emerald-600 transition"
                  title={user.name}
                >
                  {getInitials(user.name)}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-ghost p-2"
                  title="Log out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn-ghost">
                  Log in
                </Link>
                <Link to="/register" className="btn-primary">
                  Join Free
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            aria-label="Toggle navigation menu"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {menuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            <div className="flex flex-col gap-2">
              <NavLink to="/" end className={navLinkClass} onClick={() => setMenuOpen(false)}>
                Home
              </NavLink>
              <NavLink to="/gigs" className={navLinkClass} onClick={() => setMenuOpen(false)}>
                Find Work
              </NavLink>
              <a
                href="/#how-it-works"
                onClick={() => setMenuOpen(false)}
                className="text-sm font-semibold text-slate-600"
              >
                How It Works
              </a>
              <a
                href="/#categories"
                onClick={() => setMenuOpen(false)}
                className="text-sm font-semibold text-slate-600"
              >
                Categories
              </a>
            </div>
            <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
              {isAuthenticated ? (
                <>
                  <Link
                    to={getDashboardPath(user.role)}
                    className="btn-primary w-full"
                    onClick={() => setMenuOpen(false)}
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    Go to Dashboard
                  </Link>
                  <Link
                    to="/profile"
                    className="btn-secondary w-full"
                    onClick={() => setMenuOpen(false)}
                  >
                    <User className="h-4 w-4" />
                    Profile
                  </Link>
                  <button type="button" onClick={handleLogout} className="btn-ghost w-full">
                    <LogOut className="h-4 w-4" />
                    Log out
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="btn-secondary w-full"
                    onClick={() => setMenuOpen(false)}
                  >
                    Log in
                  </Link>
                  <Link
                    to="/register"
                    className="btn-primary w-full"
                    onClick={() => setMenuOpen(false)}
                  >
                    Join Free
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-16 bg-slate-950 text-slate-400">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-4">
            <div className="md:col-span-2">
              <BrandLogo dark />
              <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
                LG-7 Freelance Gig Marketplace connects clients and skilled developers through
                transparent bidding, atomic contract creation, milestone deliverables, verified
                ratings, and streamed CSV earnings reports.
              </p>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Platform</h4>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>
                  <Link to="/gigs" className="hover:text-emerald-400 transition">
                    Browse Gigs
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-emerald-400 transition">
                    Create Account
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="hover:text-emerald-400 transition">
                    Sign In
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">Architecture</h4>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li>React 18 + Vite + Tailwind</li>
                <li>Node.js & Express 5 REST API</li>
                <li>Phase 1: SQLite (v1-sqlite)</li>
                <li>Phase 2: MongoDB (v2-mongodb)</li>
              </ul>
            </div>
          </div>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-800 pt-6 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} GigForge · LG-7 College Backend & Full-Stack Group Project</p>
            <p>Built with real REST API integration · Zero mock responses</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
