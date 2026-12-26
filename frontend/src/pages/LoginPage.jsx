import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, ShieldCheck } from 'lucide-react';
import BrandLogo from '../components/ui/BrandLogo';
import AlertBanner from '../components/ui/AlertBanner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage, getDashboardPath } from '../utils/format';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login({ email: email.trim(), password });
      toast.success(`Welcome back, ${user.name}!`);
      const redirectTo = location.state?.from || getDashboardPath(user.role);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-slate-950 p-12 text-white relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage: 'radial-gradient(circle at 15% 80%, #10b981 0%, transparent 45%)',
          }}
        />
        <div className="relative">
          <BrandLogo dark />
        </div>
        <div className="relative max-w-md space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
            <ShieldCheck className="h-3.5 w-3.5" />
            Protected with JWT & Bcrypt
          </span>
          <h2 className="text-4xl font-extrabold tracking-tight leading-tight">
            Manage gigs, bids, and milestones in one place.
          </h2>
          <p className="text-sm leading-relaxed text-slate-400">
            Sign in as a Client, Freelancer, or Admin (seeded locally) to access your role-specific
            workspace, secure file uploads, and monthly CSV earnings reports.
          </p>
        </div>
        <p className="relative text-xs text-slate-500">
          LG-7 Freelance Gig Marketplace · Connected to Phase 1 SQLite API
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8">
            <BrandLogo />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Sign in to GigForge
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Don't have an account?{' '}
            <Link to="/register" className="font-semibold text-emerald-700 hover:underline">
              Create one for free
            </Link>
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            {error && <AlertBanner type="error">{error}</AlertBanner>}

            <div>
              <label htmlFor="login-email" className="label-text">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="label-text">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="input-field pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting ? 'Signing in...' : 'Sign In'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-8 rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 leading-relaxed">
            <p className="font-semibold text-slate-800">Admin login tip</p>
            <p className="mt-1">
              Public registration blocks <code className="rounded bg-slate-200 px-1">admin</code>{' '}
              accounts for security. To sign in as Admin locally, set{' '}
              <code className="rounded bg-slate-200 px-1">SEED_DEMO_PASSWORD</code> in{' '}
              <code className="rounded bg-slate-200 px-1">phase-1-sqlite/.env</code>, run{' '}
              <code className="rounded bg-slate-200 px-1">npm run seed</code>, and sign in with{' '}
              <code className="rounded bg-slate-200 px-1">admin@lg7.local</code>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
