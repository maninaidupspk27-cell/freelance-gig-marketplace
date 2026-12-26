import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Briefcase, Code2, Eye, EyeOff, ArrowRight, ShieldAlert } from 'lucide-react';
import BrandLogo from '../components/ui/BrandLogo';
import AlertBanner from '../components/ui/AlertBanner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage, getDashboardPath } from '../utils/format';

export default function RegisterPage() {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get('role') === 'client' ? 'client' : 'freelancer';

  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: initialRole,
    bio: '',
    hourly_rate: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.name.trim().length < 2) {
      setError('Name must be at least 2 characters long.');
      return;
    }
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) {
      setError('Password must be 8+ characters and include at least one letter and one number.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      password: form.password,
      role: form.role,
      bio: form.bio.trim(),
    };
    if (form.role === 'freelancer' && form.hourly_rate !== '') {
      payload.hourly_rate = Number(form.hourly_rate);
    }

    setSubmitting(true);
    try {
      const user = await register(payload);
      toast.success('Account created! Welcome to GigForge.');
      navigate(getDashboardPath(user.role), { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      <div className="hidden lg:flex flex-col justify-between bg-slate-950 p-12 text-white relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage: 'radial-gradient(circle at 80% 20%, #10b981 0%, transparent 45%)',
          }}
        />
        <div className="relative">
          <BrandLogo dark />
        </div>
        <div className="relative max-w-md space-y-5">
          <h2 className="text-4xl font-extrabold tracking-tight leading-tight">
            Build your freelance career or hire top engineers.
          </h2>
          <p className="text-sm leading-relaxed text-slate-400">
            Every account receives a signed JWT token backed by bcrypt password hashing and
            server-side role-based access control.
          </p>
        </div>
        <p className="relative text-xs text-slate-500">
          LG-7 Freelance Gig Marketplace · Node.js + Express + SQLite
        </p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-lg">
          <div className="lg:hidden mb-6">
            <BrandLogo />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Create your account
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-emerald-700 hover:underline">
              Sign in here
            </Link>
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && <AlertBanner type="error">{error}</AlertBanner>}

            {/* Role Cards */}
            <div>
              <span className="label-text">I want to join as</span>
              <div className="grid grid-cols-2 gap-3">
                {[
                  {
                    value: 'freelancer',
                    title: 'Freelancer',
                    desc: 'Bid on gigs & get paid',
                    icon: Code2,
                  },
                  {
                    value: 'client',
                    title: 'Client',
                    desc: 'Post gigs & hire talent',
                    icon: Briefcase,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = form.role === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, role: opt.value }))}
                      className={`rounded-2xl border p-4 text-left transition ${
                        active
                          ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <Icon className={`h-5 w-5 ${active ? 'text-emerald-600' : 'text-slate-500'}`} />
                      <p className="mt-2 text-sm font-bold text-slate-900">{opt.title}</p>
                      <p className="text-xs text-slate-500">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                Admin accounts cannot be self-registered (enforced by backend RBAC).
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label-text">Full Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Asha Patel"
                  className="input-field"
                />
              </div>
              <div>
                <label className="label-text">Email</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="asha@example.com"
                  className="input-field"
                />
              </div>
            </div>

            <div>
              <label className="label-text">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="8+ characters with letters & numbers"
                  className="input-field pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {form.role === 'freelancer' && (
              <div>
                <label className="label-text">Hourly Rate ($ USD, optional)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.hourly_rate}
                  onChange={(e) => setForm((p) => ({ ...p, hourly_rate: e.target.value }))}
                  placeholder="e.g. 35"
                  className="input-field"
                />
              </div>
            )}

            <div>
              <label className="label-text">Short Bio (optional)</label>
              <textarea
                rows={2}
                value={form.bio}
                onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                placeholder="Tell clients or freelancers about your focus areas..."
                className="input-field"
              />
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting ? 'Creating account...' : `Create ${form.role === 'client' ? 'Client' : 'Freelancer'} Account`}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
