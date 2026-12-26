import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Briefcase,
  Gavel,
  FileText,
  DollarSign,
  Download,
  Wrench,
  Star,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { authApi, reportsApi } from '../../services/endpoints';
import { useToast } from '../../context/ToastContext';
import StatCard from '../../components/ui/StatCard';
import { PageLoader } from '../../components/ui/Loader';
import AlertBanner from '../../components/ui/AlertBanner';
import { formatCurrency, getApiErrorMessage, MONTH_NAMES } from '../../utils/format';

const PIE_COLORS = ['#10b981', '#0ea5e9', '#6366f1', '#94a3b8'];

export default function AdminDashboard() {
  const toast = useToast();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [counts, setCounts] = useState(null);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statusRes, overviewRes] = await Promise.all([
        authApi.adminStatus(),
        reportsApi.adminOverview({ year, month }),
      ]);
      setCounts(statusRes.data.counts);
      setOverview(overviewRes.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDownloadCsv = async () => {
    try {
      const name = await reportsApi.downloadAdminOverviewCsv({ year, month });
      toast.success(`Downloaded ${name}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  if (loading) return <PageLoader label="Loading platform analytics..." />;

  const activityData = [
    { name: 'Users', value: overview?.new_users?.total || 0 },
    { name: 'Gigs', value: overview?.gigs_created?.total || 0 },
    { name: 'Bids', value: overview?.bids_submitted?.total || 0 },
    { name: 'Contracts', value: overview?.contracts?.started || 0 },
  ];

  const gigStatusPie = [
    { name: 'Open', value: overview?.gigs_created?.open || 0 },
    { name: 'In Progress', value: overview?.gigs_created?.in_progress || 0 },
    { name: 'Completed', value: overview?.gigs_created?.completed || 0 },
    { name: 'Cancelled', value: overview?.gigs_created?.cancelled || 0 },
  ].filter((item) => item.value > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
            Admin Control Center
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Platform Overview & Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live SQLite table totals and monthly platform metrics for {MONTH_NAMES[month - 1]} {year}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="input-field w-36"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="input-field w-28"
          >
            {[2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button type="button" onClick={handleDownloadCsv} className="btn-primary">
            <Download className="h-4 w-4" />
            Top Freelancers CSV
          </button>
        </div>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      <AlertBanner type="info" title="User Management API Note">
        Platform user counts below are live from <code>GET /api/v1/auth/admin/status</code>.
        Standalone user list/edit/delete routes exist in the <strong>Phase 2 MongoDB</strong>{' '}
        backend, not in the Phase 1 SQLite API.
      </AlertBanner>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Total Users" value={counts?.users ?? 0} icon={Users} accent="indigo" />
        <StatCard label="Total Gigs" value={counts?.gigs ?? 0} icon={Briefcase} accent="emerald" />
        <StatCard label="Total Bids" value={counts?.bids ?? 0} icon={Gavel} accent="amber" />
        <StatCard label="Contracts" value={counts?.contracts ?? 0} icon={FileText} accent="sky" />
        <StatCard
          label="Monthly Payouts"
          value={formatCurrency(overview?.payouts?.total_payout || 0)}
          hint={`${overview?.payouts?.approved_milestones || 0} milestone(s)`}
          icon={DollarSign}
          accent="emerald"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 card p-6">
          <h2 className="text-base font-bold text-slate-900">
            Monthly Activity ({MONTH_NAMES[month - 1]} {year})
          </h2>
          <p className="text-xs text-slate-500 mb-4">New records created in selected period</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="value" fill="#059669" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 card p-6">
          <h2 className="text-base font-bold text-slate-900">Monthly Gig Status Mix</h2>
          <p className="text-xs text-slate-500 mb-4">Breakdown of gigs created this month</p>
          {gigStatusPie.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              No gigs created in {MONTH_NAMES[month - 1]} {year}.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={gigStatusPie}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {gigStatusPie.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 card overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Top Freelancers ({MONTH_NAMES[month - 1]} {year})
            </h2>
            <span className="text-xs text-slate-500 inline-flex items-center gap-1">
              <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
              Ranked by approved payouts
            </span>
          </div>
          {!overview?.top_freelancers?.length ? (
            <p className="p-6 text-sm text-slate-500">
              No approved payouts in {MONTH_NAMES[month - 1]} {year}.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Freelancer</th>
                  <th className="px-5 py-3">Approved Milestones</th>
                  <th className="px-5 py-3 text-right">Total Earned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.top_freelancers.map((f) => (
                  <tr key={f.freelancer_id}>
                    <td className="px-5 py-3 font-semibold text-slate-900">
                      <Link
                        to={`/users/${f.freelancer_id}/reviews`}
                        className="hover:text-emerald-700"
                      >
                        {f.freelancer_name}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-slate-600 tabular-nums">
                      {f.approved_milestones}
                    </td>
                    <td className="px-5 py-3 text-right font-bold text-emerald-700 tabular-nums">
                      {formatCurrency(f.total_earned)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="lg:col-span-4 card p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Quick Admin Actions</h2>
          <Link to="/dashboard/admin/skills" className="btn-secondary w-full justify-start">
            <Wrench className="h-4 w-4 text-emerald-600" />
            Manage Skills Catalog
          </Link>
          <Link to="/dashboard/admin/gigs" className="btn-secondary w-full justify-start">
            <Briefcase className="h-4 w-4 text-sky-600" />
            Moderate All Gigs
          </Link>
          <Link to="/dashboard/admin/bids" className="btn-secondary w-full justify-start">
            <Gavel className="h-4 w-4 text-amber-600" />
            Inspect All Bids
          </Link>
          <Link to="/contracts" className="btn-secondary w-full justify-start">
            <FileText className="h-4 w-4 text-indigo-600" />
            View All Contracts
          </Link>
        </div>
      </div>
    </div>
  );
}
